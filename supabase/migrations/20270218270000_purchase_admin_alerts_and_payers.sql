-- 20270218270000_purchase_admin_alerts_and_payers.sql
-- 1) finance_purchases_filtered: add avatar_url column (paying user avatars in coin purchase lists)
-- 2) finance_coin_payers: payer-level aggregation RPC (who paid, how many purchases, totals, avatar)
-- 3) payments admin alert trigger: notify admins (in-app + push) when a coin payment becomes paid
--
-- Applied manually (Management API / SQL file). The schema_migrations row is inserted at the end.
-- All helper functions stay internal: only finance_coin_payers is granted to authenticated.

begin;

-- ---------------------------------------------------------------------------
-- 1) finance_purchases_filtered + avatar_url
--    RETURNS TABLE changes require DROP + CREATE. Live ACL is postgres/service_role only.
-- ---------------------------------------------------------------------------
drop function if exists public.finance_purchases_filtered(date, date, text, integer, integer, jsonb);

create function public.finance_purchases_filtered(
  p_from date,
  p_to date,
  p_tz text,
  p_hour_from integer default null,
  p_hour_to integer default null,
  p_filters jsonb default '{}'::jsonb
)
returns table(
  payment_id uuid,
  user_id uuid,
  username text,
  public_id text,
  country_code text,
  package_id uuid,
  package_name text,
  package_code text,
  provider text,
  platform text,
  payment_status text,
  amount_minor bigint,
  currency text,
  base_coins integer,
  bonus_coins integer,
  total_coins integer,
  provider_payment_id text,
  idempotency_key text,
  failure_code text,
  created_at timestamptz,
  paid_at timestamptz,
  refunded_at timestamptz,
  refunds_minor bigint,
  refund_count integer,
  provider_refund_ids text,
  refund_status text,
  fee_minor bigint,
  fee_source text,
  coin_credited_coins bigint,
  avatar_url text
)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
#variable_conflict use_column
declare
  v_tz text := public.finance_valid_tz(p_tz);
  v_f jsonb := coalesce(p_filters, '{}'::jsonb);
  v_f_nosearch jsonb := (coalesce(p_filters, '{}'::jsonb) - 'search' - 'txn_id' - 'status' - 'platform' - 'provider' - 'currency' - 'package_id' - 'txn_type' - 'call_id' - 'withdrawal_status');
  v_search text := lower(nullif(trim(coalesce(p_filters->>'search', '')), ''));
  v_txn text := nullif(trim(coalesce(p_filters->>'txn_id', '')), '');
  v_status text := nullif(trim(coalesce(p_filters->>'status', '')), '');
  v_platform text := lower(nullif(trim(coalesce(p_filters->>'platform', '')), ''));
  v_provider text := nullif(trim(coalesce(p_filters->>'provider', '')), '');
  v_currency text := nullif(trim(coalesce(p_filters->>'currency', '')), '');
  v_package text := nullif(trim(coalesce(p_filters->>'package_id', '')), '');
  v_package_id uuid := public.finance_try_uuid(p_filters->>'package_id');
  v_user_raw text := nullif(trim(coalesce(p_filters->>'user_id', '')), '');
  v_user uuid := public.finance_try_uuid(p_filters->>'user_id');
  v_txn_id uuid := public.finance_try_uuid(p_filters->>'txn_id');
  v_type text := lower(nullif(trim(coalesce(p_filters->>'txn_type', '')), ''));
  v_call_raw text := nullif(trim(coalesce(p_filters->>'call_id', '')), '');
  v_withdrawal_status text := nullif(trim(coalesce(p_filters->>'withdrawal_status', '')), '');
  v_user_ok boolean := true;
begin
  if v_user_raw is not null then
    v_user_ok := v_user is not null;
    if v_user_ok then
      v_f_nosearch := v_f_nosearch || jsonb_build_object('user_id', v_user::text);
    end if;
  end if;
  if not v_user_ok then return; end if;
  if v_call_raw is not null or v_withdrawal_status is not null then return; end if;
  return query
  select
    p.id,
    p.user_id,
    pr.username::text,
    pr.public_id::text,
    pr.country_code::text,
    p.package_id,
    cp.name::text,
    cp.code::text,
    p.provider::text,
    p.platform::text,
    p.status::text,
    p.amount_minor::bigint,
    p.currency::text,
    p.base_coins,
    p.bonus_coins,
    p.total_coins,
    p.provider_payment_id::text,
    p.idempotency_key::text,
    p.failure_code::text,
    p.created_at,
    p.paid_at,
    p.refunded_at,
    coalesce(rf.refunds, 0)::bigint,
    coalesce(rf.cnt, 0)::int,
    rf.refund_ids,
    case
      when coalesce(rf.refunds, 0) <= 0 then 'none'
      when p.status::text = 'refunded' or coalesce(rf.refunds, 0) >= p.amount_minor then 'refunded'
      else 'partial'
    end,
    fl.fee_minor,
    fl.fee_source,
    coalesce(coin.credited, 0)::bigint,
    pr.avatar_url::text
  from public.payments p
  left join public.profiles pr on pr.id = p.user_id
  left join public.coin_packages cp on cp.id = p.package_id
  left join lateral public.finance_fee_lookup(p.id, p.provider, p.platform, p.amount_minor, p.currency::text) fl on true
  left join lateral (
    select sum(r.amount_minor)::bigint as refunds, count(*)::int as cnt,
      string_agg(coalesce(r.provider_refund_id, r.id::text), ',') as refund_ids
    from public.payment_refunds r where r.payment_id = p.id
  ) rf on true
  left join lateral (
    select sum(cl.delta)::bigint as credited
    from public.coin_ledger cl
    where cl.payment_id = p.id and cl.entry_type::text = 'purchase' and cl.status::text = 'completed'
  ) coin on true
  where public.finance_in_window(coalesce(p.paid_at, p.created_at), p_from, p_to, v_tz, p_hour_from, p_hour_to)
    and public.finance_profile_match(p.user_id, v_f_nosearch)
    and (v_status is null or p.status::text = v_status)
    and (v_platform is null or p.platform = v_platform)
    and (v_provider is null or p.provider = v_provider)
    and (v_currency is null or upper(p.currency::text) = upper(v_currency))
    and (v_package is null or (v_package_id is not null and p.package_id = v_package_id) or cp.code::text = v_package)
    and (v_txn is null or p.id::text = v_txn or coalesce(p.provider_payment_id, '') = v_txn
         or (v_txn_id is not null and p.id = v_txn_id))
    and (v_type is null
         or lower(v_type) in ('payment', 'coin_purchase', 'purchase', 'coin')
         or 'coin_purchase' like lower(v_type) || '%'
         or (lower(v_type) in ('payment_paid', 'payment_success') and p.status::text = 'paid')
         or (lower(v_type) in ('payment_failed', 'payment_cancelled') and p.status::text in ('failed', 'cancelled'))
         or (lower(v_type) in ('payment_refunded', 'refund', 'refund_recorded', 'coin_refund')
             and (p.status::text = 'refunded' or coalesce(rf.refunds, 0) > 0)))
    and (v_search is null
         or lower(coalesce(pr.username, '')) like '%' || v_search || '%'
         or lower(coalesce(pr.public_id, '')) like '%' || v_search || '%'
         or lower(coalesce(cp.name, '')) like '%' || v_search || '%'
         or lower(p.id::text) like '%' || v_search || '%'
         or lower(coalesce(p.provider_payment_id, '')) like '%' || v_search || '%')
  order by p.created_at desc, p.id;
end;
$function$;

revoke all on function public.finance_purchases_filtered(date, date, text, integer, integer, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) finance_coin_payers: paid coin purchases grouped per payer
-- ---------------------------------------------------------------------------
create or replace function public.finance_coin_payers(
  p_from date default null,
  p_to date default null,
  p_timezone text default 'Europe/Istanbul',
  p_hour_from integer default null,
  p_hour_to integer default null,
  p_filters jsonb default '{}'::jsonb,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
#variable_conflict use_column
declare
  v_tz text := public.finance_valid_tz(p_timezone);
  v_today date := (now() at time zone public.finance_valid_tz(p_timezone))::date;
  v_from date := coalesce(p_from, v_today);
  v_to date;
  v_f jsonb := coalesce(p_filters, '{}'::jsonb);
  v_lim int := greatest(1, least(coalesce(p_limit, 50), 200));
  v_off int := greatest(coalesce(p_offset, 0), 0);
  v_platform text := lower(nullif(trim(coalesce(p_filters->>'platform', '')), ''));
  v_provider text := nullif(trim(coalesce(p_filters->>'provider', '')), '');
  v_currency text := upper(nullif(trim(coalesce(p_filters->>'currency', '')), ''));
  v_f_profile jsonb := (coalesce(p_filters, '{}'::jsonb) - 'status' - 'provider' - 'currency' - 'platform' - 'txn_id' - 'package_id' - 'txn_type' - 'call_id' - 'withdrawal_status');
  v_result jsonb;
begin
  perform public.admin_require('finance.center.view');
  v_to := greatest(v_from, coalesce(p_to, v_from));
  if v_to - v_from > 3700 then v_from := v_to - 3700; end if;

  with base as (
    select
      p.user_id,
      p.amount_minor,
      p.currency::text as currency,
      coalesce(p.total_coins, coalesce(p.base_coins, 0) + coalesce(p.bonus_coins, 0)) as coins,
      p.provider::text as provider,
      p.platform::text as platform,
      coalesce(p.paid_at, p.created_at) as paid_ts
    from public.payments p
    where p.status::text = 'paid'
      and public.finance_in_window(coalesce(p.paid_at, p.created_at), v_from, v_to, v_tz, p_hour_from, p_hour_to)
      and public.finance_profile_match(p.user_id, v_f_profile)
      and (v_platform is null or p.platform = v_platform)
      and (v_provider is null or p.provider::text = v_provider)
      and (v_currency is null or upper(p.currency::text) = v_currency)
  ), grouped as (
    select
      b.user_id,
      max(pr.username::text) as username,
      max(pr.public_id::text) as public_id,
      max(pr.country_code::text) as country_code,
      max(pr.avatar_url::text) as avatar_url,
      count(*)::int as paid_count,
      coalesce(sum(b.amount_minor), 0)::bigint as paid_amount_minor,
      string_agg(distinct b.currency, ', ') as currency,
      coalesce(sum(b.coins), 0)::bigint as coins_total,
      string_agg(distinct b.provider, ', ') as providers,
      string_agg(distinct b.platform, ', ') as platforms,
      min(b.paid_ts) as first_paid_at,
      max(b.paid_ts) as last_paid_at
    from base b
    left join public.profiles pr on pr.id = b.user_id
    group by b.user_id
  ), tot as (
    select
      count(*)::bigint as payer_count,
      coalesce(sum(paid_count), 0)::bigint as paid_count,
      coalesce(sum(paid_amount_minor), 0)::bigint as paid_amount_minor,
      coalesce(sum(coins_total), 0)::bigint as paid_coins_total
    from grouped
  ), page as (
    select coalesce(jsonb_agg(to_jsonb(g)), '[]'::jsonb) as rows
    from (
      select * from grouped
      order by last_paid_at desc, user_id
      limit v_lim offset v_off
    ) g
  )
  select jsonb_build_object(
    'range', jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz, 'hour_from', p_hour_from, 'hour_to', p_hour_to, 'generated_at', now()),
    'rows', pg.rows,
    'total_count', t.payer_count,
    'totals', jsonb_build_object(
      'payer_count', t.payer_count,
      'paid_count', t.paid_count,
      'paid_amount_minor', t.paid_amount_minor,
      'paid_coins_total', t.paid_coins_total
    )
  )
  into v_result
  from tot t cross join page pg;

  return v_result;
end;
$function$;

revoke all on function public.finance_coin_payers(date, date, text, integer, integer, jsonb, integer, integer) from public, anon;
grant execute on function public.finance_coin_payers(date, date, text, integer, integer, jsonb, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Admin alert on new paid coin purchase
-- ---------------------------------------------------------------------------
create or replace function public.notify_admin_coin_purchase()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_username text;
  v_package text;
  v_coins integer;
  v_amount text;
  v_who_tr text;
  v_who_en text;
  v_link text;
begin
  begin
    if new.provider::text = 'qa_test' then
      return new;
    end if;

    select pr.username::text into v_username from public.profiles pr where pr.id = new.user_id;
    select coalesce(cp.name, cp.code)::text into v_package from public.coin_packages cp where cp.id = new.package_id;
    v_package := coalesce(nullif(v_package, ''), 'Coin paketi');
    v_coins := coalesce(new.total_coins, coalesce(new.base_coins, 0) + coalesce(new.bonus_coins, 0), 0);
    v_amount := coalesce(new.currency::text, 'USD') || ' ' || to_char(coalesce(new.amount_minor, 0) / 100.0, 'FM999999990.00');
    v_who_tr := case when coalesce(v_username, '') <> '' then '@' || v_username else 'Bir kullanıcı' end;
    v_who_en := case when coalesce(v_username, '') <> '' then '@' || v_username else 'A user' end;
    v_link := '/admin/finance-center?section=purchases&payment_id=' || new.id::text;

    perform public.notify_admins_queue_event(
      'coin_purchase_paid',
      'finance.center.view',
      'Yeni satın alım',
      'New purchase',
      v_who_tr || ' · ' || v_package || ' · ' || v_amount || ' · ' || v_coins::text || ' coin',
      v_who_en || ' · ' || v_package || ' · ' || v_amount || ' · ' || v_coins::text || ' coins',
      v_link,
      'payment',
      new.id,
      new.user_id,
      jsonb_build_object(
        'payment_id', new.id::text,
        'package_name', v_package,
        'amount_minor', new.amount_minor,
        'currency', new.currency::text,
        'coins', v_coins,
        'provider', new.provider::text,
        'platform', new.platform::text
      )
    );
  exception when others then
    raise warning 'notify_admin_coin_purchase failed: %', sqlerrm;
  end;
  return new;
end;
$function$;

revoke all on function public.notify_admin_coin_purchase() from public, anon, authenticated;

drop trigger if exists payments_admin_coin_purchase_alert on public.payments;
create trigger payments_admin_coin_purchase_alert
  after update of status on public.payments
  for each row
  when (new.status = 'paid'::payment_status and old.status is distinct from 'paid'::payment_status)
  execute function public.notify_admin_coin_purchase();

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270218270000', 'purchase_admin_alerts_and_payers')
on conflict (version) do nothing;

commit;
