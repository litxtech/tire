-- Haftalık toplu ödeme döngüsü ve $20 minimum çekim eşiği.
--
-- Ödemeler haftada bir kez, seçilen hafta gününde (Europe/Istanbul) tek
-- seferde gönderilir. Ödeme gününden önce oluşturulan talepler o haftanın
-- ödemesine dahildir; ödeme günü ve sonrasındaki talepler bir sonraki haftaya
-- kalır. Aylık toplu ödeme (payout_batch_day + next_payout_date) geriye dönük
-- uyumluluk için korunur; payout_cadence = 'monthly' seçilirse eski davranış
-- aynen çalışır.
--
-- Canlı ayar: payout_cadence='weekly', payout_weekday=1 (Pazartesi),
-- min_withdrawal_minor=2000 ($20).

begin;

alter table public.finance_settings
  add column if not exists payout_weekday smallint not null default 1,
  add column if not exists payout_cadence text not null default 'weekly';

do $$ begin
  alter table public.finance_settings
    add constraint finance_settings_payout_weekday
    check (payout_weekday between 1 and 7);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.finance_settings
    add constraint finance_settings_payout_cadence
    check (payout_cadence in ('weekly', 'monthly'));
exception when duplicate_object then null; end $$;

-- Bir sonraki haftalık toplu ödeme günü (Europe/Istanbul takvimi).
-- p_weekday ISO hafta günü: 1=Pazartesi ... 7=Pazar.
-- Bugün ödeme günü ise bir sonraki hafta döner; çünkü ödeme gününde
-- oluşturulan talepler o günün listesine yetişmez.
create or replace function public.next_payout_date_weekly(p_weekday smallint)
returns date
language plpgsql
stable
as $$
declare
  v_today date;
  v_isodow integer;
  v_delta integer;
begin
  if p_weekday is null or p_weekday < 1 or p_weekday > 7 then
    raise exception 'invalid_payout_weekday';
  end if;

  v_today := (now() at time zone 'Europe/Istanbul')::date;
  v_isodow := extract(isodow from v_today)::integer;
  v_delta := p_weekday - v_isodow;
  if v_delta <= 0 then
    v_delta := v_delta + 7;
  end if;
  return v_today + v_delta;
end;
$$;

revoke all on function public.next_payout_date_weekly(smallint) from public, anon, authenticated;
grant execute on function public.next_payout_date_weekly(smallint) to service_role;

-- Etkin ödeme döngüsüne göre bir sonraki toplu ödeme günü.
create or replace function public.finance_next_payout_date()
returns date
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case fs.payout_cadence
    when 'weekly' then public.next_payout_date_weekly(fs.payout_weekday)
    else public.next_payout_date(fs.payout_batch_day)
  end
  from public.finance_settings fs
  where fs.id = 1;
$$;

revoke all on function public.finance_next_payout_date() from public, anon, authenticated;
grant execute on function public.finance_next_payout_date() to service_role;

-- Ayar değişikliği denetim kaydına ödeme döngüsü ve hafta günü de yazılır.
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
      'payout_batch_day', new.payout_batch_day,
      'payout_weekday', new.payout_weekday,
      'payout_cadence', new.payout_cadence
    )
  );
  return new;
end;
$$;

-- Kazanç ekranı özetine ödeme döngüsü ve hafta günü eklenir; sonraki ödeme
-- tarihi etkin döngüye göre hesaplanır. payout_batch_day eski istemciler için
-- yanıtta kalmaya devam eder.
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
      'payout_cadence', fs.payout_cadence,
      'payout_weekday', fs.payout_weekday,
      'payout_batch_day', fs.payout_batch_day,
      'next_payout_date', to_char(public.finance_next_payout_date(), 'YYYY-MM-DD')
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

-- Admin platform ayarları özetine ödeme döngüsü ve hafta günü eklenir.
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
    'payout_cadence', fs.payout_cadence,
    'payout_weekday', fs.payout_weekday,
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

-- Haftalık ödeme günü ayarı; gerekçe zorunlu ve denetim kaydı tutulur.
-- Çağrı aynı zamanda döngüyü 'weekly' yapar.
create or replace function public.admin_set_payout_weekday(
  p_weekday integer,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before_weekday smallint;
  v_before_cadence text;
  v_after_weekday smallint;
  v_after_cadence text;
begin
  perform public.admin_require('finance.settings');

  if p_weekday is null or p_weekday < 1 or p_weekday > 7 then
    raise exception 'invalid_payout_weekday';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select fs.payout_weekday, fs.payout_cadence
    into v_before_weekday, v_before_cadence
  from public.finance_settings fs where fs.id = 1;

  update public.finance_settings
  set payout_weekday = p_weekday::smallint,
      payout_cadence = 'weekly'
  where id = 1
  returning payout_weekday, payout_cadence into v_after_weekday, v_after_cadence;

  insert into public.finance_audit_log (actor_id, action, entity, entity_id, details)
  values (
    (select auth.uid()), 'payout_weekday_updated', 'finance_settings', null,
    jsonb_build_object(
      'settings_id', 1,
      'before', v_before_weekday,
      'after', v_after_weekday,
      'cadence_before', v_before_cadence,
      'cadence_after', v_after_cadence,
      'reason', v_reason
    )
  );

  perform public.admin_log(
    'payout_weekday_updated', 'finance_settings', '1',
    jsonb_build_object('payout_weekday', v_before_weekday, 'payout_cadence', v_before_cadence),
    jsonb_build_object('payout_weekday', v_after_weekday, 'payout_cadence', v_after_cadence),
    v_reason
  );

  return jsonb_build_object(
    'payout_cadence', v_after_cadence,
    'payout_weekday', v_after_weekday,
    'next_payout_date', to_char(public.finance_next_payout_date(), 'YYYY-MM-DD')
  );
end;
$$;

revoke all on function public.admin_set_payout_weekday(integer, text) from public;
grant execute on function public.admin_set_payout_weekday(integer, text) to authenticated;

-- Çekim yönetimi ekranı için ödeme takvimi; etkin döngüye (haftalık/aylık)
-- göre döner. Ödeme günü dışında "completed" uyarısı istemcide bu veriyle
-- gösterilir.
create or replace function public.admin_get_payout_schedule()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_day smallint;
  v_weekday smallint;
  v_cadence text;
begin
  perform public.admin_require('withdrawals.view');

  select fs.payout_batch_day, fs.payout_weekday, fs.payout_cadence
    into v_day, v_weekday, v_cadence
  from public.finance_settings fs where fs.id = 1;

  return jsonb_build_object(
    'cadence', v_cadence,
    'weekday', v_weekday,
    'batch_day', v_day,
    'next_payout_date', to_char(public.finance_next_payout_date(), 'YYYY-MM-DD'),
    'is_batch_day', case when v_cadence = 'weekly'
      then extract(isodow from (now() at time zone 'Europe/Istanbul'))::int = v_weekday
      else extract(day from (now() at time zone 'Europe/Istanbul'))::int = v_day
    end
  );
end;
$$;

revoke all on function public.admin_get_payout_schedule() from public;
grant execute on function public.admin_get_payout_schedule() to authenticated;

-- Yönetici eşik bildirimi artık sabit $50 yerine canlı minimum çekim
-- eşiğini (min_withdrawal_minor) kullanır: yaratıcı gerçekten çekim
-- yapabilir hale geldiğinde haber verilir. Dedupe anahtarı
-- ('earnings_ready_50') geriye dönük uyumluluk için korunur; böylece daha
-- önce bildirim almış yaratıcılar tekrar bildirilmez.
create or replace function public.notify_admins_creator_earnings_ready()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_min integer;
  v_threshold bigint;
  v_threshold_text text;
  v_username text;
  v_amount text;
begin
  select fs.min_withdrawal_minor into v_min
  from public.finance_settings fs
  where fs.id = 1;

  v_threshold := coalesce(v_min, 5000)::bigint;
  v_threshold_text := to_char(v_threshold / 100.0, 'FM999999990');

  if new.available_minor is null or new.available_minor < v_threshold then
    return new;
  end if;
  -- Eşik geçişi yalnızca bir kez: önce eşiğin altındaysa ya da yeni satırsa.
  if tg_op = 'UPDATE' and old.available_minor >= v_threshold then
    return new;
  end if;

  select pr.username into v_username
  from public.profiles pr
  where pr.id = new.user_id;

  v_amount := to_char(new.available_minor / 100.0, 'FM9999999990.00');

  perform public.notify_admins_queue_event(
    'earnings_ready_50',
    'withdrawals.view',
    'Yaratıcı kazancı $' || v_threshold_text || ' eşiğinde',
    'Creator earnings reached $' || v_threshold_text,
    '@' || coalesce(v_username, 'Bir kullanıcı')
      || ' için çekilebilir kazanç $' || v_threshold_text || ' eşiğine ulaştı: $' || v_amount
      || '. Ödeme hazırlığı için kazancı inceleyin.',
    '@' || coalesce(v_username, 'A user')
      || ' now has $' || v_amount
      || ' withdrawable earnings and crossed the $' || v_threshold_text
      || ' mark. Review the account for payout readiness.',
    '/admin/earnings?user_id=' || new.user_id::text,
    'earnings_wallet',
    new.user_id,
    new.user_id,
    jsonb_build_object(
      'available_minor', new.available_minor,
      'threshold_minor', v_threshold,
      'min_withdrawal_minor', v_min
    )
  );

  return new;
exception when others then
  -- Bildirim hatası kazanç hareketini asla geri almaz.
  return new;
end;
$$;

revoke all on function public.notify_admins_creator_earnings_ready() from public;

-- Yönetici canlı kazanç monitörü: özet ödeme döngüsünü, hafta gününü ve
-- etkin döngüye göre sonraki ödeme tarihini döner. "Yakın" eşiği minimum
-- çekimin yarısıdır ($20 minimumda $10).
create or replace function public.admin_list_creator_earnings(
  p_search text default null,
  p_filter text default 'all',
  p_limit integer default 30,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_filter text := lower(coalesce(nullif(btrim(p_filter), ''), 'all'));
  v_min integer;
  v_threshold bigint;
  v_summary jsonb;
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('withdrawals.view');

  select fs.min_withdrawal_minor into v_min
  from public.finance_settings fs
  where fs.id = 1;

  v_threshold := greatest(1, coalesce(v_min, 2000)::bigint / 2);

  -- Özet: tüm yaratıcıların bakiyeleri ve eşik sayaçları.
  select jsonb_build_object(
    'threshold_minor', v_threshold,
    'min_withdrawal_minor', v_min,
    'payout_cadence', fs.payout_cadence,
    'payout_weekday', fs.payout_weekday,
    'payout_batch_day', fs.payout_batch_day,
    'next_payout_date', to_char(public.finance_next_payout_date(), 'YYYY-MM-DD'),
    'creators', (
      select count(*) from public.earnings_wallets w
      where w.pending_minor + w.available_minor + w.in_transaction_minor + w.withdrawn_minor > 0
    ),
    'available_minor', (
      select coalesce(sum(w.available_minor), 0) from public.earnings_wallets w
    ),
    'pending_minor', (
      select coalesce(sum(w.pending_minor), 0) from public.earnings_wallets w
    ),
    'in_transaction_minor', (
      select coalesce(sum(w.in_transaction_minor), 0) from public.earnings_wallets w
    ),
    'withdrawn_minor', (
      select coalesce(sum(w.withdrawn_minor), 0) from public.earnings_wallets w
    ),
    'ready_count', (
      select count(*) from public.earnings_wallets w
      where w.available_minor >= v_min
    ),
    'near_count', (
      select count(*) from public.earnings_wallets w
      where w.available_minor >= v_threshold and w.available_minor < v_min
    ),
    'pending_count', (
      select count(*) from public.earnings_wallets w
      where w.pending_minor > 0
    ),
    'open_requests', (
      select count(*) from public.withdrawal_requests wr
      where wr.status in ('pending', 'under_review', 'approved', 'processing')
    ),
    'open_request_minor', (
      select coalesce(sum(wr.amount_minor), 0) from public.withdrawal_requests wr
      where wr.status in ('pending', 'under_review', 'approved', 'processing')
    )
  )
  into v_summary
  from public.finance_settings fs
  where fs.id = 1;

  -- Filtreli toplam.
  select count(*)
  into v_total
  from public.earnings_wallets w
  left join public.profiles pr on pr.id = w.user_id
  where (v_search is null or pr.username ilike '%' || v_search || '%')
    and (
      v_search is not null
      or w.pending_minor + w.available_minor + w.in_transaction_minor + w.withdrawn_minor > 0
    )
    and (
      v_filter = 'all'
      or (v_filter = 'ready' and w.available_minor >= v_min)
      or (v_filter = 'near' and w.available_minor >= v_threshold and w.available_minor < v_min)
      or (v_filter = 'pending' and w.pending_minor > 0)
      or (v_filter = 'request' and exists (
        select 1 from public.withdrawal_requests wr
        where wr.user_id = w.user_id
          and wr.status in ('pending', 'under_review', 'approved', 'processing')
      ))
    );

  select coalesce(jsonb_agg(t.row order by t.ready desc, t.updated_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      w.updated_at,
      (w.available_minor >= v_min) as ready,
      jsonb_build_object(
        'user_id', w.user_id,
        'username', pr.username,
        'avatar_url', pr.avatar_url,
        'country_code', pr.country_code,
        'account_status', pp.status,
        'pending_minor', w.pending_minor,
        'available_minor', w.available_minor,
        'in_transaction_minor', w.in_transaction_minor,
        'withdrawn_minor', w.withdrawn_minor,
        'updated_at', w.updated_at,
        'kyc_status', coalesce(kv.status::text, 'required'),
        'lifetime_net_minor', coalesce(led.net_minor, 0),
        'lifetime_entries', coalesce(led.entries, 0),
        'last_earning_at', led.last_earning_at,
        'open_withdrawal', case when req.id is null then null else jsonb_build_object(
          'id', req.id,
          'amount_minor', req.amount_minor,
          'status', req.status::text,
          'requested_at', req.requested_at
        ) end
      ) as row
    from public.earnings_wallets w
    left join public.profiles pr on pr.id = w.user_id
    left join public.profiles_private pp on pp.user_id = w.user_id
    left join public.kyc_verifications kv on kv.user_id = w.user_id
    left join lateral (
      select
        coalesce(sum(el.net_minor), 0) as net_minor,
        count(*) as entries,
        max(el.created_at) as last_earning_at
      from public.earnings_ledger el
      where el.user_id = w.user_id
        and el.status in ('pending', 'available', 'paid')
    ) led on true
    left join lateral (
      select wr.id, wr.amount_minor, wr.status, wr.requested_at
      from public.withdrawal_requests wr
      where wr.user_id = w.user_id
        and wr.status in ('pending', 'under_review', 'approved', 'processing')
      order by wr.requested_at desc
      limit 1
    ) req on true
    where (v_search is null or pr.username ilike '%' || v_search || '%')
      and (
        v_search is not null
        or w.pending_minor + w.available_minor + w.in_transaction_minor + w.withdrawn_minor > 0
      )
      and (
        v_filter = 'all'
        or (v_filter = 'ready' and w.available_minor >= v_min)
        or (v_filter = 'near' and w.available_minor >= v_threshold and w.available_minor < v_min)
        or (v_filter = 'pending' and w.pending_minor > 0)
        or (v_filter = 'request' and req.id is not null)
      )
    order by (w.available_minor >= v_min) desc, w.updated_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object(
    'summary', v_summary,
    'filter', v_filter,
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$$;

revoke all on function public.admin_list_creator_earnings(text, text, integer, integer) from public;
grant execute on function public.admin_list_creator_earnings(text, text, integer, integer) to authenticated;

-- Canlı ayar geçişi: haftalık döngü (Pazartesi) + $20 minimum çekim eşiği.
-- Bu güncelleme finance_settings_audit tetikleyicisiyle denetim kaydına düşer.
update public.finance_settings
set payout_cadence = 'weekly',
    payout_weekday = 1,
    min_withdrawal_minor = 2000
where id = 1;

commit;
