-- Aylık toplu ödeme döngüsü.
-- Ödemeler ayda bir kez, ayın belirli bir gününde toplu gönderilir.
-- Ödeme gününden önce oluşturulan talepler o ayın ödemesine dahildir;
-- ödeme günü ve sonrasındaki talepler bir sonraki aya kalır.

begin;

alter table public.finance_settings
  add column if not exists payout_batch_day smallint not null default 5;

do $$ begin
  alter table public.finance_settings
    add constraint finance_settings_payout_batch_day
    check (payout_batch_day between 1 and 28);
exception when duplicate_object then null; end $$;

-- Bir sonraki toplu ödeme günü (Europe/Istanbul takvimi).
-- Bugün ödeme günü ise bir sonraki ay döner; çünkü ödeme gününde
-- oluşturulan talepler o günün listesine yetişmez.
create or replace function public.next_payout_date(p_day smallint)
returns date
language plpgsql
stable
as $$
declare
  v_today date;
  v_month_start date;
  v_candidate date;
begin
  if p_day is null or p_day < 1 or p_day > 28 then
    raise exception 'invalid_payout_batch_day';
  end if;

  v_today := (now() at time zone 'Europe/Istanbul')::date;
  v_month_start := date_trunc('month', v_today)::date;
  v_candidate := v_month_start + (p_day - 1);

  if v_candidate > v_today then
    return v_candidate;
  end if;
  return (v_month_start + interval '1 month')::date + (p_day - 1);
end;
$$;

revoke all on function public.next_payout_date(smallint) from public, anon, authenticated;
grant execute on function public.next_payout_date(smallint) to service_role;

-- Ayar değişikliği denetim kaydına ödeme günü de yazılır.
create or replace function public.audit_finance_settings_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.finance_audit_log (actor_id, action, entity, entity_id, details)
  values (
    (select auth.uid()),
    'finance_settings_updated',
    'finance_settings',
    null,
    jsonb_build_object(
      'settings_id', new.id,
      'commission_rate_bps', new.commission_rate_bps,
      'usd_per_coin_micros', new.usd_per_coin_micros,
      'bonus_spend_first', new.bonus_spend_first,
      'min_withdrawal_minor', new.min_withdrawal_minor,
      'max_withdrawal_minor', new.max_withdrawal_minor,
      'earnings_hold_hours', new.earnings_hold_hours,
      'payout_provider', new.payout_provider,
      'payout_batch_day', new.payout_batch_day
    )
  );
  return new;
end;
$$;

-- Aylık toplu ödeme düzeninde kullanıcının aynı anda birden fazla açık
-- talebi olamaz; aksi halde tek ödeme gününde çoklu transfer oluşur.
create or replace function public.create_withdrawal_request(
  p_amount_minor integer,
  p_payout_method_id uuid,
  p_client_reference text
)
returns public.withdrawal_requests
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_ref text := btrim(coalesce(p_client_reference, ''));
  v_settings public.finance_settings;
  v_wallet public.earnings_wallets;
  v_method public.payout_methods;
  v_req public.withdrawal_requests;
  v_payload jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if char_length(v_ref) not between 8 and 120 then
    raise exception 'invalid_client_reference';
  end if;

  -- Aynı istemci referansı ikinci kez para bloke etmez.
  select * into v_req
  from public.withdrawal_requests
  where user_id = v_uid and client_reference = v_ref;
  if found then
    return v_req;
  end if;

  if exists (
    select 1 from public.withdrawal_requests
    where user_id = v_uid
      and status in ('pending', 'under_review', 'approved', 'processing')
  ) then
    raise exception 'withdrawal_already_open';
  end if;

  perform public.ensure_finance_accounts(v_uid);

  select * into v_settings from public.finance_settings where id = 1;

  if not exists (
    select 1 from public.kyc_verifications
    where user_id = v_uid and status = 'verified'
  ) then
    raise exception 'kyc_required';
  end if;
  if v_settings.payout_provider is null then
    raise exception 'payout_provider_not_configured';
  end if;
  if p_amount_minor is null or p_amount_minor < v_settings.min_withdrawal_minor then
    raise exception 'below_minimum_withdrawal';
  end if;
  if v_settings.max_withdrawal_minor is not null
     and p_amount_minor > v_settings.max_withdrawal_minor then
    raise exception 'above_maximum_withdrawal';
  end if;

  select * into v_wallet
  from public.earnings_wallets
  where user_id = v_uid
  for update;

  if not found or v_wallet.available_minor < p_amount_minor then
    raise exception 'insufficient_earnings';
  end if;

  select * into v_method
  from public.payout_methods
  where id = p_payout_method_id and user_id = v_uid and active
  for update;

  if not found then
    raise exception 'payout_method_not_found';
  end if;

  v_payload := jsonb_build_object(
    'method', v_method.method,
    'account_holder', v_method.account_holder,
    'bank_name', v_method.bank_name,
    'bank_country', v_method.bank_country,
    'currency', v_method.currency,
    'iban_masked', case when v_method.iban is not null
      then repeat('*', greatest(char_length(v_method.iban) - 4, 0)) || right(v_method.iban, 4)
      else null end,
    'account_last4', case when v_method.account_number is not null
      then right(v_method.account_number, 4) else null end
  );

  update public.earnings_wallets
  set available_minor = available_minor - p_amount_minor,
      in_transaction_minor = in_transaction_minor + p_amount_minor
  where user_id = v_uid;

  insert into public.withdrawal_requests (
    user_id, amount_minor, status, payout_method_id, payout_snapshot,
    client_reference, provider, provider_reference, failure_reason, requested_at
  )
  values (
    v_uid, p_amount_minor, 'pending', v_method.id, v_payload,
    v_ref, v_settings.payout_provider, null, null, now()
  )
  returning * into v_req;

  insert into public.withdrawal_events (
    withdrawal_id, user_id, event_type, status, actor_id
  )
  values (v_req.id, v_uid, 'requested', 'pending', v_uid);

  perform public.notify_finance(
    v_uid, 'withdrawal_requested',
    jsonb_build_object('withdrawal_id', v_req.id, 'amount_minor', v_req.amount_minor)
  );

  return v_req;
end;
$$;

-- Kazanç ekranı özetine ödeme takvimi eklenir.
create or replace function public.get_earnings_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_overview jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select jsonb_build_object(
    'wallet', jsonb_build_object(
      'pending_minor', coalesce(w.pending_minor, 0),
      'available_minor', coalesce(w.available_minor, 0),
      'in_transaction_minor', coalesce(w.in_transaction_minor, 0),
      'withdrawn_minor', coalesce(w.withdrawn_minor, 0),
      'currency', 'USD'
    ),
    'totals', jsonb_build_object(
      'gross_minor', coalesce((
        select sum(el.gross_minor) from public.earnings_ledger el
        where el.user_id = v_uid and el.status in ('pending', 'available', 'paid')
      ), 0),
      'commission_minor', coalesce((
        select sum(el.commission_minor) from public.earnings_ledger el
        where el.user_id = v_uid and el.status in ('pending', 'available', 'paid')
      ), 0),
      'net_minor', coalesce((
        select sum(el.net_minor) from public.earnings_ledger el
        where el.user_id = v_uid and el.status in ('pending', 'available', 'paid')
      ), 0),
      'entry_count', (
        select count(*) from public.earnings_ledger el
        where el.user_id = v_uid and el.status in ('pending', 'available', 'paid')
      ),
      'pending_configuration_entries', (
        select count(*) from public.earnings_ledger el
        where el.user_id = v_uid and el.status = 'pending_configuration'
      )
    ),
    'calls', (
      select jsonb_build_object(
        'charged_calls', count(*) filter (where cc.charged_coins > 0),
        'total_billed_seconds', coalesce(sum(cc.billed_seconds) filter (where cc.charged_coins > 0), 0),
        'avg_billed_seconds', coalesce(
          round(avg(cc.billed_seconds) filter (where cc.charged_coins > 0))::integer, 0)
      )
      from public.call_charges cc
      where cc.callee_id = v_uid
    ),
    'stats', jsonb_build_object(
      'today_minor', coalesce((
        select sum(el.net_minor) from public.earnings_ledger el
        where el.user_id = v_uid and el.net_minor is not null
          and el.status in ('pending', 'available', 'paid')
          and el.created_at >= date_trunc('day', now())
      ), 0),
      'week_minor', coalesce((
        select sum(el.net_minor) from public.earnings_ledger el
        where el.user_id = v_uid and el.net_minor is not null
          and el.status in ('pending', 'available', 'paid')
          and el.created_at >= now() - interval '7 days'
      ), 0),
      'month_minor', coalesce((
        select sum(el.net_minor) from public.earnings_ledger el
        where el.user_id = v_uid and el.net_minor is not null
          and el.status in ('pending', 'available', 'paid')
          and el.created_at >= date_trunc('month', now())
      ), 0)
    ),
    'withdrawal', jsonb_build_object(
      'min_minor', fs.min_withdrawal_minor,
      'max_minor', fs.max_withdrawal_minor,
      'hold_hours', fs.earnings_hold_hours,
      'payout_provider_configured', fs.payout_provider is not null,
      'payout_batch_day', fs.payout_batch_day,
      'next_payout_date', to_char(public.next_payout_date(fs.payout_batch_day), 'YYYY-MM-DD')
    ),
    'kyc_status', coalesce(
      (select kv.status from public.kyc_verifications kv where kv.user_id = v_uid),
      'required'
    ),
    'country_code', (
      select p.country_code from public.profiles p where p.id = v_uid
    ),
    'unread_notifications', (
      select count(*) from public.finance_notifications fn
      where fn.user_id = v_uid and fn.read_at is null
    )
  )
  into v_overview
  from public.finance_settings fs
  left join public.earnings_wallets w on w.user_id = v_uid
  where fs.id = 1;

  return v_overview;
end;
$$;

-- Admin platform ayarları özetine ödeme günü eklenir.
create or replace function public.admin_get_platform_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_row jsonb;
  v_finance jsonb;
begin
  perform public.admin_require('settings.view');

  select to_jsonb(ps) into v_row from public.platform_settings ps where ps.id = 1;

  select jsonb_build_object(
    'commission_rate_bps', public.commission_rate_at(now()),
    'usd_per_coin_micros', fs.usd_per_coin_micros,
    'bonus_spend_first', fs.bonus_spend_first,
    'min_withdrawal_minor', fs.min_withdrawal_minor,
    'max_withdrawal_minor', fs.max_withdrawal_minor,
    'earnings_hold_hours', fs.earnings_hold_hours,
    'payout_provider', fs.payout_provider,
    'payout_batch_day', fs.payout_batch_day,
    'distribution_ready', (
      public.commission_rate_at(now()) is not null and fs.usd_per_coin_micros is not null
    )
  )
  into v_finance
  from public.finance_settings fs where fs.id = 1;

  return jsonb_build_object('platform', v_row, 'finance', v_finance);
end;
$$;

revoke all on function public.admin_get_platform_settings() from public;
grant execute on function public.admin_get_platform_settings() to authenticated;

-- Aylık ödeme günü ayarı; gerekçe zorunlu ve denetim kaydı tutulur.
create or replace function public.admin_set_payout_batch_day(
  p_day integer,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before smallint;
  v_after smallint;
begin
  perform public.admin_require('finance.settings');

  if p_day is null or p_day < 1 or p_day > 28 then
    raise exception 'invalid_payout_batch_day';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select fs.payout_batch_day into v_before
  from public.finance_settings fs where fs.id = 1;

  update public.finance_settings
  set payout_batch_day = p_day::smallint
  where id = 1
  returning payout_batch_day into v_after;

  insert into public.finance_audit_log (actor_id, action, entity, entity_id, details)
  values (
    (select auth.uid()), 'payout_batch_day_updated', 'finance_settings', '1',
    jsonb_build_object('before', v_before, 'after', v_after, 'reason', v_reason)
  );

  perform public.admin_log(
    'payout_batch_day_updated', 'finance_settings', '1',
    jsonb_build_object('payout_batch_day', v_before),
    jsonb_build_object('payout_batch_day', v_after),
    v_reason
  );

  return jsonb_build_object(
    'payout_batch_day', v_after,
    'next_payout_date', to_char(public.next_payout_date(v_after), 'YYYY-MM-DD')
  );
end;
$$;

revoke all on function public.admin_set_payout_batch_day(integer, text) from public;
grant execute on function public.admin_set_payout_batch_day(integer, text) to authenticated;

-- Çekim yönetimi ekranı için ödeme takvimi; ödeme günü dışında
-- "completed" uyarısı istemcide bu veriyle gösterilir.
create or replace function public.admin_get_payout_schedule()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_day smallint;
begin
  perform public.admin_require('withdrawals.view');

  select fs.payout_batch_day into v_day
  from public.finance_settings fs where fs.id = 1;

  return jsonb_build_object(
    'batch_day', v_day,
    'next_payout_date', to_char(public.next_payout_date(v_day), 'YYYY-MM-DD'),
    'is_batch_day', extract(day from (now() at time zone 'Europe/Istanbul'))::int = v_day
  );
end;
$$;

revoke all on function public.admin_get_payout_schedule() from public;
grant execute on function public.admin_get_payout_schedule() to authenticated;

-- Para platformdan çıktığında gönderilen push, banka sürelerinin
-- kullanıcının bankasına ait olduğunu açıkça söyler.
create or replace function public.notifications_enqueue_push()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_lang text;
  v_username text;
  v_title text;
  v_body text;
  v_link text;
  v_post_id text;
  v_preview text;
  v_task_kind text;
  v_finance_kind text;
  v_title_json jsonb;
  v_coins text;
  v_amount text;
begin
  -- Push'u başka bir tetikleyici/RPC tarafından üretilen türleri atla.
  if new.kind not in ('like', 'comment', 'friend_accept', 'task', 'finance') then
    return new;
  end if;

  -- Tercih ve cihaz yoksa kuyruk şişirilmez.
  if not public.notifications_enabled(new.user_id, new.kind) then
    return new;
  end if;
  if not exists (
    select 1 from public.push_devices d
    where d.user_id = new.user_id and not d.disabled
  ) then
    return new;
  end if;

  select pp.language into v_lang
  from public.profiles_private pp
  where pp.user_id = new.user_id;
  v_lang := coalesce(nullif(v_lang, ''), 'en');

  if new.actor_id is not null then
    select pr.username into v_username
    from public.profiles pr
    where pr.id = new.actor_id;
  end if;
  v_username := coalesce(nullif(v_username, ''), 'Sigo');

  if new.kind = 'like' then
    v_post_id := new.data ->> 'post_id';
    v_title := case when v_lang = 'tr' then 'Yeni beğeni' else 'New like' end;
    v_body := case
      when v_lang = 'tr' then '@' || v_username || ' gönderini beğendi.'
      else '@' || v_username || ' liked your post.'
    end;
    v_link := case
      when v_post_id is not null then '/post/' || v_post_id
      else '/notifications'
    end;

  elsif new.kind = 'comment' then
    v_post_id := new.data ->> 'post_id';
    v_preview := left(coalesce(new.data ->> 'body', ''), 120);
    v_title := case when v_lang = 'tr' then 'Yeni yorum' else 'New comment' end;
    if v_preview <> '' then
      v_body := '@' || v_username || ': ' || v_preview;
    elsif coalesce((new.data ->> 'reply')::boolean, false) then
      v_body := case
        when v_lang = 'tr' then '@' || v_username || ' yorumuna yanıt verdi.'
        else '@' || v_username || ' replied to your comment.'
      end;
    else
      v_body := case
        when v_lang = 'tr' then '@' || v_username || ' gönderine yorum yaptı.'
        else '@' || v_username || ' commented on your post.'
      end;
    end if;
    v_link := case
      when v_post_id is not null then '/post/' || v_post_id
      else '/notifications'
    end;

  elsif new.kind = 'friend_accept' then
    v_title := case
      when v_lang = 'tr' then 'Arkadaşlık isteğin kabul edildi'
      else 'Friend request accepted'
    end;
    v_body := case
      when v_lang = 'tr' then '@' || v_username || ' arkadaşlık isteğini kabul etti.'
      else '@' || v_username || ' accepted your friend request.'
    end;
    v_link := '/friends';

  elsif new.kind = 'task' then
    v_task_kind := new.data ->> 'task_kind';
    v_title_json := new.data -> 'title';
    if jsonb_typeof(v_title_json) = 'object' then
      v_title := coalesce(
        v_title_json ->> v_lang,
        v_title_json ->> 'en',
        v_title_json ->> 'tr'
      );
    elsif jsonb_typeof(v_title_json) = 'string' then
      v_title := v_title_json #>> '{}';
    end if;

    if v_title is null or v_title = '' then
      v_title := case v_task_kind
        when 'daily_tasks' then
          case when v_lang = 'tr' then 'Günlük görevlerin hazır' else 'Your daily tasks are ready' end
        when 'task_completed' then
          case when v_lang = 'tr' then 'Görev tamamlandı' else 'Task completed' end
        when 'reward_credited' then
          case when v_lang = 'tr' then 'Ödül cüzdanına eklendi' else 'Reward added to your wallet' end
        when 'weekly_expiring' then
          case when v_lang = 'tr' then 'Haftalık görevin süresi doluyor' else 'Weekly task is expiring' end
        when 'campaign_started' then
          case when v_lang = 'tr' then 'Yeni kampanya başladı' else 'A new campaign started' end
        else
          case when v_lang = 'tr' then 'Yeni görev bildirimi' else 'New task notification' end
      end;
    end if;

    v_coins := new.data ->> 'coins';
    if v_task_kind = 'reward_credited' and v_coins is not null then
      v_body := case
        when v_lang = 'tr' then v_coins || ' coin cüzdanına eklendi.'
        else v_coins || ' coins added to your wallet.'
      end;
    elsif v_task_kind = 'task_available' and v_coins is not null then
      v_body := case
        when v_lang = 'tr' then v_coins || ' coin kazanmak için göreve dokun.'
        else 'Tap the task to earn ' || v_coins || ' coins.'
      end;
    else
      v_body := case
        when v_lang = 'tr' then 'Görevlerine göz at.'
        else 'Open your tasks to see the details.'
      end;
    end if;
    v_link := coalesce(nullif(new.data ->> 'deep_link', ''), '/tasks');

  elsif new.kind = 'finance' then
    v_finance_kind := new.data ->> 'finance_kind';
    v_title := case v_finance_kind
      when 'earning_created' then
        case when v_lang = 'tr' then 'Yeni kazanç eklendi' else 'New earnings added' end
      when 'earnings_available' then
        case when v_lang = 'tr' then 'Kazancın çekilebilir durumda' else 'Your earnings are available' end
      when 'coin_purchase' then
        case when v_lang = 'tr' then 'Coinler hesabına yüklendi' else 'Coins added to your account' end
      when 'coin_payment_refunded' then
        case when v_lang = 'tr' then 'Coin yüklemen iade edildi' else 'Coin purchase refunded' end
      when 'refund_clawback' then
        case when v_lang = 'tr' then 'Kazancın geri alındı' else 'Your earnings were reversed' end
      when 'withdrawal_requested' then
        case when v_lang = 'tr' then 'Para çekme talebin alındı' else 'Withdrawal request received' end
      when 'withdrawal_review' then
        case when v_lang = 'tr' then 'Para çekme talebin inceleniyor' else 'Withdrawal under review' end
      when 'withdrawal_approved' then
        case when v_lang = 'tr' then 'Para çekme talebin onaylandı' else 'Withdrawal approved' end
      when 'withdrawal_processing' then
        case when v_lang = 'tr' then 'Ödemen işleniyor' else 'Your payout is processing' end
      when 'withdrawal_completed' then
        case when v_lang = 'tr' then 'Ödemen gönderildi' else 'Your payout was sent' end
      when 'withdrawal_failed' then
        case when v_lang = 'tr' then 'Ödeme tamamlanamadı' else 'Payout could not be completed' end
      when 'withdrawal_rejected' then
        case when v_lang = 'tr' then 'Para çekme talebin reddedildi' else 'Withdrawal rejected' end
      when 'withdrawal_cancelled' then
        case when v_lang = 'tr' then 'Para çekme talebin iptal edildi' else 'Withdrawal cancelled' end
      when 'kyc_pending' then
        case when v_lang = 'tr' then 'Kimlik doğrulaman inceleniyor' else 'Your identity check is under review' end
      when 'kyc_verified' then
        case when v_lang = 'tr' then 'Kimlik doğrulaman tamamlandı' else 'Your identity is verified' end
      when 'kyc_rejected' then
        case when v_lang = 'tr' then 'Kimlik doğrulaman reddedildi' else 'Your identity check was rejected' end
      when 'kyc_resubmission' then
        case when v_lang = 'tr' then 'Kimlik belgeni yeniden yükle' else 'Please upload your ID again' end
      else
        case when v_lang = 'tr' then 'Kazanç bildirimi' else 'Earnings notification' end
    end;

    v_amount := case
      when new.data ->> 'net_minor' is not null
        then to_char((new.data ->> 'net_minor')::numeric / 100, 'FM999999990.00')
      when new.data ->> 'amount_minor' is not null
        then to_char((new.data ->> 'amount_minor')::numeric / 100, 'FM999999990.00')
      else null
    end;

    v_coins := new.data ->> 'coins';
    if v_finance_kind = 'coin_purchase' and v_coins is not null then
      v_body := case
        when v_lang = 'tr' then v_coins || ' coin cüzdanına yüklendi.'
        else v_coins || ' coins were added to your wallet.'
      end;
    elsif v_finance_kind = 'coin_payment_refunded' then
      v_body := case
        when v_lang = 'tr' then 'Coin yüklemen için yapılan ödeme iade edildi.'
        else 'The payment for your coin purchase was refunded.'
      end;
    elsif v_finance_kind = 'earning_created' and v_amount is not null then
      v_body := case
        when v_lang = 'tr' then 'Kazancın cüzdanına eklendi: $' || v_amount
        else 'Earnings added to your wallet: $' || v_amount
      end;
    elsif v_finance_kind = 'withdrawal_completed' then
      v_body := case
        when v_lang = 'tr' then
          case when v_amount is not null
            then 'Platform kazancınızı hesabınıza gönderdi: $' || v_amount
              || '. Havale/EFT süreleri bankanıza aittir.'
            else 'Platform kazancınızı hesabınıza gönderdi. Havale/EFT süreleri bankanıza aittir.'
          end
        else
          case when v_amount is not null
            then 'Sigo sent your creator earnings: $' || v_amount
              || '. Bank transfer times depend on your bank.'
            else 'Sigo sent your creator earnings to your account. Bank transfer times depend on your bank.'
          end
      end;
    else
      v_body := case
        when v_lang = 'tr' then 'Cüzdanındaki son hareketi görmek için dokun.'
        else 'Tap to see the latest wallet activity.'
      end;
    end if;

    v_link := case
      when v_finance_kind = 'coin_purchase' then '/wallet'
      when v_finance_kind like 'withdrawal%' then '/earnings/withdrawals'
      when v_finance_kind like 'kyc%' then '/earnings/kyc'
      else '/earnings/history'
    end;
  end if;

  if v_title is null or v_title = '' or v_body is null or v_body = '' then
    return new;
  end if;
  if v_link is null or v_link !~ '^/' then
    v_link := '/notifications';
  end if;

  insert into public.push_queue (user_id, kind, dedupe_key, payload)
  values (
    new.user_id,
    new.kind,
    'notification:' || new.id::text,
    jsonb_build_object(
      'title', v_title,
      'body', v_body,
      'data', jsonb_build_object(
        'deep_link', v_link,
        'type', new.kind,
        'notification_id', new.id::text
      )
    )
  )
  on conflict (dedupe_key) do nothing;

  return new;
end;
$$;

revoke all on function public.notifications_enqueue_push() from public, anon, authenticated;

commit;
