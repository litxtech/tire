-- In-call coin package commission for the publisher (host) of the call.
-- Eligible packages (mini, starter, standard, popular, premium) pay the host a
-- fixed cent commission when a coin package is bought during an answered call.
-- micro / small / vip are excluded on purpose (not present in the tier table).
-- The commission is a normal pending earnings entry (wallet pending_minor +
-- earnings_ledger row of entry_type 'adjustment', so shipped app builds label
-- it without a new build) and is clawed back automatically on payment refund.

begin;

create table if not exists public.call_package_commission_tiers (
  package_code text primary key
    references public.coin_packages(code) on update cascade on delete cascade,
  commission_minor integer not null
    check (commission_minor > 0 and commission_minor <= 100000),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.call_package_commission_tiers enable row level security;
revoke all on public.call_package_commission_tiers from public, anon, authenticated;

insert into public.call_package_commission_tiers (package_code, commission_minor, active)
values
  ('mini', 20, true),
  ('starter', 40, true),
  ('standard', 65, true),
  ('popular', 150, true),
  ('premium', 300, true)
on conflict (package_code) do update
  set commission_minor = excluded.commission_minor,
      active = excluded.active,
      updated_at = now();

create table if not exists public.call_package_commissions (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references public.payments(id) on delete cascade,
  call_id uuid not null references public.calls(id) on delete cascade,
  buyer_id uuid not null references auth.users(id) on delete cascade,
  host_id uuid not null references auth.users(id) on delete cascade,
  package_id uuid references public.coin_packages(id) on delete set null,
  package_code text not null,
  package_name text not null,
  package_amount_minor integer not null check (package_amount_minor > 0),
  commission_minor integer not null check (commission_minor > 0),
  earnings_ledger_id uuid not null unique
    references public.earnings_ledger(id) on delete restrict
    deferrable initially deferred,
  status text not null default 'credited' check (status in ('credited', 'reversed')),
  reversed_minor bigint not null default 0 check (reversed_minor >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists call_package_commissions_host_idx
  on public.call_package_commissions (host_id, created_at desc);

alter table public.call_package_commissions enable row level security;
revoke all on public.call_package_commissions from public, anon, authenticated;

-- clawback rows for package commission have no call_charge
alter table public.earnings_clawbacks alter column call_charge_id drop not null;

create or replace function public.credit_call_package_commission()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_tier integer;
  v_ledger uuid := gen_random_uuid();
  v_claimed uuid;
begin
  if new.status <> 'paid' then
    return new;
  end if;
  if new.environment is distinct from 'live' then
    return new;
  end if;

  select t.commission_minor into v_tier
  from public.call_package_commission_tiers t
  where t.package_code = new.package_code and t.active;
  if v_tier is null or v_tier <= 0 then
    return new;
  end if;

  -- Idempotent claim: one commission per payment.
  insert into public.call_package_commissions (
    payment_id, call_id, buyer_id, host_id, package_id, package_code, package_name,
    package_amount_minor, commission_minor, earnings_ledger_id, status
  ) values (
    new.payment_id, new.call_id, new.buyer_id, new.host_id, new.package_id,
    new.package_code, new.package_name,
    new.amount_minor, v_tier, v_ledger, 'credited'
  )
  on conflict (payment_id) do nothing
  returning id into v_claimed;
  if v_claimed is null then
    return new;
  end if;

  perform public.ensure_finance_accounts(new.host_id);

  -- Ledger row: entry_type 'adjustment' (existing enum value) keeps shipped
  -- app builds working; net_minor carries the commission in cents.
  insert into public.earnings_ledger (
    id, user_id, call_charge_id, entry_type,
    gross_coins, commission_coins, net_coins,
    commission_rate_bps, usd_per_coin_micros,
    gross_minor, commission_minor, net_minor,
    currency, status, created_at
  ) values (
    v_ledger, new.host_id, null, 'adjustment',
    0, 0, 0,
    null, null,
    v_tier, 0, v_tier,
    'USD', 'pending', now()
  );

  update public.earnings_wallets
     set pending_minor = pending_minor + v_tier,
         updated_at = now()
   where user_id = new.host_id;

  return new;
end;
$function$;

drop trigger if exists call_package_sales_commission on public.call_package_sales;
create trigger call_package_sales_commission
  after insert or update of status on public.call_package_sales
  for each row execute function public.credit_call_package_commission();

create or replace function public.reverse_call_package_commission_on_refund()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_c public.call_package_commissions;
  v_refund uuid;
  v_pending bigint := 0;
  v_avail bigint := 0;
  v_from_p bigint := 0;
  v_from_a bigint := 0;
  v_collected bigint := 0;
begin
  select * into v_c
  from public.call_package_commissions
  where payment_id = new.id and status = 'credited'
  for update;
  if not found then
    return new;
  end if;

  select r.id into v_refund
  from public.payment_refunds r
  where r.payment_id = new.id
  order by r.created_at desc
  limit 1;

  perform public.ensure_finance_accounts(v_c.host_id);
  select coalesce(pending_minor, 0), coalesce(available_minor, 0)
    into v_pending, v_avail
  from public.earnings_wallets
  where user_id = v_c.host_id
  for update;

  if exists (
    select 1 from public.earnings_releases er
    where er.earnings_ledger_id = v_c.earnings_ledger_id
  ) then
    v_from_p := 0;
    v_from_a := least(v_c.commission_minor, greatest(v_avail, 0));
  else
    v_from_p := least(v_c.commission_minor, greatest(v_pending, 0));
    v_from_a := least(v_c.commission_minor - v_from_p, greatest(v_avail, 0));
  end if;
  v_collected := v_from_p + v_from_a;

  if v_collected > 0 then
    insert into public.earnings_clawbacks (
      payment_id, refund_id, caller_id, earner_id, call_charge_id,
      earnings_ledger_id, coins_clawed, minor_clawed,
      applied_pending, applied_available, applied_receivable,
      applied_buyer_minor, recovered_coins, buyer_absorbed_coins,
      commission_absorbed_minor
    ) values (
      new.id, v_refund, v_c.buyer_id, v_c.host_id, null,
      v_c.earnings_ledger_id, 0, v_collected,
      v_from_p, v_from_a, 0,
      0, 0, 0,
      0
    );

    update public.earnings_wallets
       set pending_minor = pending_minor - v_from_p,
           available_minor = available_minor - v_from_a,
           updated_at = now()
     where user_id = v_c.host_id;
  end if;

  update public.call_package_commissions
     set status = 'reversed', reversed_minor = v_collected, updated_at = now()
   where id = v_c.id;

  if v_collected > 0 then
    perform public.notify_finance(
      v_c.host_id, 'refund_clawback',
      jsonb_build_object(
        'coins', 0,
        'amount_minor', v_collected,
        'currency', 'USD',
        'payment_id', new.id,
        'receivable_minor', 0,
        'source', 'call_package_commission',
        'deep_link', '/earnings'
      )
    );
  end if;

  return new;
end;
$function$;

drop trigger if exists payments_call_package_commission_refund on public.payments;
create trigger payments_call_package_commission_refund
  after update on public.payments
  for each row
  when (new.status = 'refunded' and old.status is distinct from 'refunded')
  execute function public.reverse_call_package_commission_on_refund();

-- Attach buyer/package context to the standard 'earning_created' finance
-- notification when the ledger row is a call package commission.
create or replace function public.handle_earning_notification()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_comm jsonb;
begin
  select jsonb_build_object(
    'commission_kind', 'call_package',
    'buyer_id', c.buyer_id,
    'buyer_username', pr.username,
    'package_code', c.package_code,
    'package_name', c.package_name,
    'payment_id', c.payment_id,
    'call_id', c.call_id
  )
    into v_comm
  from public.call_package_commissions c
  left join public.profiles pr on pr.id = c.buyer_id
  where c.earnings_ledger_id = new.id;

  perform public.notify_finance(
    new.user_id,
    'earning_created',
    jsonb_build_object(
      'earnings_ledger_id', new.id,
      'call_charge_id', new.call_charge_id,
      'net_minor', new.net_minor,
      'gross_minor', new.gross_minor,
      'status', new.status::text
    ) || coalesce(v_comm, '{}'::jsonb)
  );
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.notifications_enqueue_push()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
  v_relation_kind text;
  v_buyer text;
  v_pkg_name text;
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
    v_relation_kind := new.data ->> 'relation_kind';
    if coalesce(new.data ->> 'mode', '') = 'downgrade' then
      v_title := case
        when v_lang = 'tr' then 'İlişki türü güncellendi'
        else 'Relationship updated'
      end;
      v_body := case
        when v_lang = 'tr' then
          '@' || v_username || case
            when v_relation_kind = 'dost' then ' ilişkinizi dost olarak güncelledi.'
            else ' ilişkinizi arkadaş olarak güncelledi.'
          end
        else
          '@' || v_username || case
            when v_relation_kind = 'dost' then ' changed your relationship to close friends.'
            else ' changed your relationship to friends.'
          end
      end;
      v_link := '/u/' || v_username;
    elsif v_relation_kind = 'partner' then
      v_title := case
        when v_lang = 'tr' then 'Sevgili isteğin kabul edildi'
        else 'Partner request accepted'
      end;
      v_body := case
        when v_lang = 'tr' then '@' || v_username || ' sevgili isteğini kabul etti.'
        else '@' || v_username || ' accepted your partner request.'
      end;
      v_link := '/u/' || v_username;
    elsif v_relation_kind = 'dost' then
      v_title := case
        when v_lang = 'tr' then 'Dostluk isteğin kabul edildi'
        else 'Close friend request accepted'
      end;
      v_body := case
        when v_lang = 'tr' then '@' || v_username || ' dostluk isteğini kabul etti.'
        else '@' || v_username || ' accepted your close friend request.'
      end;
      v_link := '/u/' || v_username;
    else
      v_title := case
        when v_lang = 'tr' then 'Arkadaşlık isteğin kabul edildi'
        else 'Friend request accepted'
      end;
      v_body := case
        when v_lang = 'tr' then '@' || v_username || ' arkadaşlık isteğini kabul etti.'
        else '@' || v_username || ' accepted your friend request.'
      end;
      v_link := '/friends';
    end if;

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
        case when coalesce(new.data ->> 'commission_kind', '') = 'call_package'
          then case when v_lang = 'tr' then 'Komisyon kazandın' else 'You earned commission' end
          else case when v_lang = 'tr' then 'Yeni kazanç eklendi' else 'New earnings added' end
        end
      when 'earnings_available' then
        case when v_lang = 'tr' then 'Kazancın çekilebilir durumda' else 'Your earnings are available' end
      when 'wallet_document' then
        case when v_lang = 'tr' then 'Cüzdanına belge eklendi' else 'A document was added to your wallet' end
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
    if v_finance_kind = 'wallet_document' then
      v_body := case
        when v_lang = 'tr' then
          case when coalesce(new.data ->> 'title', '') <> ''
            then 'Cüzdanına yeni bir belge eklendi: ' || (new.data ->> 'title') || '. Görmek için dokun.'
            else 'Cüzdanına yeni bir belge eklendi. Görmek için dokun.'
          end
        else
          case when coalesce(new.data ->> 'title', '') <> ''
            then 'A new document was added to your wallet: ' || (new.data ->> 'title') || '. Tap to view.'
            else 'A new document was added to your wallet. Tap to view.'
          end
      end;
    elsif v_finance_kind = 'coin_purchase' and v_coins is not null then
      v_body := case
        when v_lang = 'tr' then v_coins || ' coin cüzdanına yüklendi.'
        else v_coins || ' coins were added to your wallet.'
      end;
    elsif v_finance_kind = 'coin_payment_refunded' then
      v_body := case
        when v_lang = 'tr' then 'Coin yüklemen için yapılan ödeme iade edildi.'
        else 'The payment for your coin purchase was refunded.'
      end;
    elsif v_finance_kind = 'earning_created' and coalesce(new.data ->> 'commission_kind', '') = 'call_package' then
      v_buyer := coalesce(nullif(new.data ->> 'buyer_username', ''), 'kullanıcı');
      v_pkg_name := coalesce(nullif(new.data ->> 'package_name', ''), 'paket');
      v_body := case
        when v_lang = 'tr' then 'Görüştüğün @' || v_buyer || ' ' || v_pkg_name
          || ' satın aldı, cüzdanına $' || coalesce(v_amount, '0.00') || ' komisyon yatırdık.'
        else 'The person you were talking to, @' || v_buyer || ', bought the '
          || coalesce(nullif(new.data ->> 'package_name', ''), 'package') || '. $'
          || coalesce(v_amount, '0.00') || ' commission was added to your wallet.'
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
            then 'Paranız gönderildi: $' || v_amount
              || '. Bankanın işlem süresine göre hesabınıza iletilecektir.'
            else 'Paranız gönderildi. Bankanın işlem süresine göre hesabınıza iletilecektir.'
          end
        else
          case when v_amount is not null
            then 'Your payment of $' || v_amount
              || ' has been sent. It will reach your account according to your bank''s processing time.'
            else 'Your payment has been sent. It will reach your account according to your bank''s processing time.'
          end
      end;
    else
      v_body := case
        when v_lang = 'tr' then 'Cüzdanındaki son hareketi görmek için dokun.'
        else 'Tap to see the latest wallet activity.'
      end;
    end if;

    v_link := case
      when v_finance_kind = 'wallet_document' then
        case when coalesce(new.data ->> 'document_id', '') <> ''
          then '/wallet?tab=documents&doc=' || (new.data ->> 'document_id')
          else '/wallet?tab=documents'
        end
      when v_finance_kind = 'withdrawal_completed'
        and coalesce(new.data ->> 'document_id', '') <> '' then
        '/wallet?tab=documents&doc=' || (new.data ->> 'document_id')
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
$function$;

commit;
