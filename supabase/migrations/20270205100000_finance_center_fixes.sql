-- Finance center fixes:
-- 1) finance_live_snapshot: fix withdrawal_requests.requested_at crash, apply all
--    shared filters/date-hour window, expose estimated net values.
-- 2) finance_purchases_filtered: honor txn_type and call/withdrawal filters.
-- 3) finance_refunds_filtered / finance_refunds: honor txn_type/call/withdrawal filters.
-- 4) finance_withdrawals + finance_withdrawals_filtered: list withdrawal requests
--    with shared filters and status aliases for overview drill-downs.
-- 5) finance_ledger: status aliases for withdrawal groups.

-- ---------------------------------------------------------------------------
-- 1) Live snapshot
-- ---------------------------------------------------------------------------
create or replace function public.finance_live_snapshot(
  p_timezone text default 'Europe/Istanbul',
  p_after_id bigint default null,
  p_limit integer default 50,
  p_filters jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_tz text := public.finance_valid_tz(p_timezone);
  v_f jsonb := coalesce(p_filters, '{}'::jsonb);
  v_today date := (now() at time zone finance_valid_tz(p_timezone))::date;
  v_today_m jsonb;
  v_lim int := greatest(1, least(coalesce(p_limit, 50), 200));
  v_events jsonb;
  v_max_id bigint;
  v_last_event_at timestamptz;
  v_last_transaction_at timestamptz;
  v_today_event_count bigint;
  v_pending_review_count bigint;
  v_evt_type text := nullif(trim(coalesce(v_f->>'event_type', '')), '');
  v_evt_types text[];
  v_sev text := nullif(trim(coalesce(v_f->>'severity', '')), '');
  v_search text := lower(nullif(trim(coalesce(v_f->>'search', '')), ''));
  v_user_raw text := nullif(trim(coalesce(v_f->>'user_id', '')), '');
  v_user uuid := public.finance_try_uuid(v_f->>'user_id');
  v_platform text := lower(nullif(trim(coalesce(v_f->>'platform', '')), ''));
  v_provider text := nullif(trim(coalesce(v_f->>'provider', '')), '');
  v_currency text := nullif(trim(coalesce(v_f->>'currency', '')), '');
  v_type text := nullif(trim(coalesce(v_f->>'txn_type', '')), '');
  v_status text := nullif(trim(coalesce(v_f->>'status', '')), '');
  v_withdrawal_status text := nullif(trim(coalesce(v_f->>'withdrawal_status', '')), '');
  v_txn text := nullif(trim(coalesce(v_f->>'txn_id', '')), '');
  v_call_raw text := nullif(trim(coalesce(v_f->>'call_id', '')), '');
  v_call uuid := public.finance_try_uuid(v_f->>'call_id');
  v_country text := nullif(trim(coalesce(v_f->>'country', '')), '');
  v_agency_raw text := nullif(trim(coalesce(v_f->>'agency_id', '')), '');
  v_agency uuid := public.finance_try_uuid(v_f->>'agency_id');
  v_from_raw text := nullif(trim(coalesce(v_f->>'from', '')), '');
  v_to_raw text := nullif(trim(coalesce(v_f->>'to', '')), '');
  v_from date;
  v_to date;
  v_hour_from integer;
  v_hour_to integer;
  v_has_more boolean := false;
begin
  perform public.admin_require('finance.center.view');

  if v_f ? 'event_types' and jsonb_typeof(v_f->'event_types') = 'array' then
    select array_agg(value #>> '{}') into v_evt_types from jsonb_array_elements(v_f->'event_types');
  end if;

  if v_from_raw ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    begin
      v_from := v_from_raw::date;
    exception when others then
      v_from := null;
    end;
  end if;
  if v_to_raw ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    begin
      v_to := v_to_raw::date;
    exception when others then
      v_to := null;
    end;
  end if;
  if trim(coalesce(v_f->>'hour_from', '')) ~ '^[0-9]{1,2}$' then
    v_hour_from := greatest(0, least(23, (v_f->>'hour_from')::int));
  end if;
  if trim(coalesce(v_f->>'hour_to', '')) ~ '^[0-9]{1,2}$' then
    v_hour_to := greatest(0, least(23, (v_f->>'hour_to')::int));
  end if;
  if v_from is null and v_to is not null then
    v_from := v_to;
  end if;
  if v_to is null and v_from is not null then
    v_to := v_today;
  end if;
  if v_from is not null and v_to < v_from then
    v_to := v_from;
  end if;
  if v_from is null and (v_hour_from is not null or v_hour_to is not null) then
    v_from := '2000-01-01'::date;
    v_to := v_today;
  end if;

  v_today_m := public.finance_revenue_metrics(v_today, v_today, v_tz, null, null, v_f);

  select max(created_at) into v_last_event_at from public.finance_events;
  select max(id) into v_max_id from public.finance_events;
  select greatest(
    (select max(greatest(coalesce(paid_at, created_at), created_at)) from public.payments),
    (select max(created_at) from public.payment_refunds),
    (select max(created_at) from public.coin_ledger),
    (select max(coalesce(ended_at, answered_at, created_at)) from public.calls),
    (select max(created_at) from public.call_charges),
    (select max(created_at) from public.gift_transactions),
    (select max(requested_at) from public.withdrawal_requests)
  ) into v_last_transaction_at;

  select count(*) into v_today_event_count
  from public.finance_events fe
  where (fe.created_at at time zone v_tz)::date = v_today;

  select
    (select count(*) from public.withdrawal_requests where status::text in ('pending', 'under_review', 'approved', 'processing'))
    + (select count(*) from public.payments p where p.status = 'paid' and not exists (
        select 1 from public.coin_ledger cl where cl.payment_id = p.id and cl.entry_type::text = 'purchase' and cl.status::text = 'completed'))
    + (select count(*) from public.commission_ledger where status::text = 'pending_configuration')
  into v_pending_review_count;

  with base as (
    select fe.*, pr.username as user_name, cpr.username as counterparty_name
    from public.finance_events fe
    left join public.profiles pr on pr.id = fe.user_id
    left join public.profiles cpr on cpr.id = fe.counterparty_user_id
    where (p_after_id is null or fe.id > p_after_id)
      and (v_from is null or public.finance_in_window(fe.created_at, v_from, v_to, v_tz, v_hour_from, v_hour_to))
      and (v_evt_type is null or fe.event_type = v_evt_type)
      and (v_evt_types is null or fe.event_type = any(v_evt_types))
      and (v_sev is null or fe.severity = v_sev)
      and (v_user_raw is null or v_user is not null)
      and (v_user is null or fe.user_id = v_user or fe.counterparty_user_id = v_user)
      and (v_call_raw is null or v_call is not null)
      and (v_call is null
           or public.finance_try_uuid(fe.payload->>'call_id') = v_call
           or public.finance_try_uuid(fe.ref_id) = v_call)
      and (v_agency_raw is null or v_agency is not null)
      and (v_agency is null
           or fe.agency_id = v_agency
           or public.finance_try_uuid(fe.payload->>'agency_id') = v_agency
           or exists (
             select 1 from public.agency_creator_memberships m
             where m.agency_id = v_agency and m.creator_user_id in (fe.user_id, fe.counterparty_user_id)
           ))
      and (v_country is null or exists (
        select 1 from public.profiles p
        where p.id in (fe.user_id, fe.counterparty_user_id)
          and upper(coalesce(p.country_code, '')) = upper(v_country)
      ))
      and (v_currency is null
           or upper(coalesce(fe.currency, fe.payload->>'currency', '')) = upper(v_currency))
      and (v_platform is null
           or lower(coalesce(fe.payload->>'platform', '')) = v_platform
           or public.finance_platform_from_provider(fe.payload->>'provider') = v_platform
           or public.finance_platform_from_provider(fe.payload->>'payout_provider') = v_platform)
      and (v_provider is null
           or lower(coalesce(fe.payload->>'provider', '')) = lower(v_provider)
           or lower(coalesce(fe.payload->>'payout_provider', '')) = lower(v_provider))
      and (v_type is null
           or lower(fe.event_type) = lower(v_type)
           or lower(fe.event_type) like lower(v_type) || '%'
           or lower(coalesce(fe.payload->>'entry_type', '')) = lower(v_type)
           or lower(coalesce(fe.payload->>'entry_type', '')) like lower(v_type) || '%'
           or lower(coalesce(fe.payload->>'commission_type', '')) = lower(v_type)
           or lower(coalesce(fe.payload->>'source_type', '')) = lower(v_type))
      and (v_status is null
           or lower(coalesce(fe.status, '')) = lower(v_status)
           or lower(coalesce(fe.payload->>'status', '')) = lower(v_status)
           or (lower(v_status) = 'pending' and lower(coalesce(fe.status, '')) in ('pending', 'under_review', 'approved', 'processing'))
           or (lower(v_status) = 'completed' and lower(coalesce(fe.status, '')) = 'completed')
           or (lower(v_status) in ('failed', 'rejected', 'cancelled')
               and lower(coalesce(fe.status, '')) in ('failed', 'rejected', 'cancelled')))
      and (v_withdrawal_status is null
           or (fe.ref_type = 'withdrawal_requests'
               and (lower(coalesce(fe.status, '')) = lower(v_withdrawal_status)
                    or (lower(v_withdrawal_status) = 'pending' and lower(coalesce(fe.status, '')) in ('pending', 'under_review', 'approved', 'processing'))
                    or (lower(v_withdrawal_status) = 'completed' and lower(coalesce(fe.status, '')) = 'completed')
                    or (lower(v_withdrawal_status) = 'failed' and lower(coalesce(fe.status, '')) in ('failed', 'rejected', 'cancelled')))))
      and (v_txn is null
           or fe.ref_id = v_txn
           or fe.id::text = v_txn
           or lower(coalesce(fe.payload->>'payment_id', '')) = lower(v_txn)
           or lower(coalesce(fe.payload->>'provider_payment_id', '')) = lower(v_txn)
           or lower(coalesce(fe.payload->>'provider_refund_id', '')) = lower(v_txn)
           or lower(coalesce(fe.payload->>'call_charge_id', '')) = lower(v_txn)
           or lower(coalesce(fe.payload->>'call_id', '')) = lower(v_txn)
           or lower(coalesce(fe.payload->>'idempotency_key', '')) = lower(v_txn))
      and (v_search is null
           or lower(coalesce(pr.username, '')) like '%' || v_search || '%'
           or lower(coalesce(cpr.username, '')) like '%' || v_search || '%'
           or lower(coalesce(fe.title, '')) like '%' || v_search || '%'
           or lower(coalesce(fe.ref_id, '')) like '%' || v_search || '%'
           or fe.ref_id = v_search
           or lower(fe.event_type) like '%' || v_search || '%'
           or lower(coalesce(fe.payload->>'provider_payment_id', '')) like '%' || v_search || '%'
           or lower(coalesce(fe.payload->>'provider_refund_id', '')) like '%' || v_search || '%')
  ),
  picked as (
    select b.*
    from base b
    order by case when p_after_id is null then -b.id else b.id end asc
    limit v_lim + 1
  ),
  ranked as (
    select p.*, row_number() over (order by case when p_after_id is null then -p.id else p.id end asc) as rn
    from picked p
  )
  select
    coalesce(
      jsonb_agg(
        (to_jsonb(r) - 'rn' - 'user_name' - 'counterparty_name')
        || jsonb_build_object('user_name', r.user_name, 'counterparty_name', r.counterparty_name)
        order by case when p_after_id is null then -r.id else r.id end asc
      ) filter (where r.rn <= v_lim),
      '[]'::jsonb
    ),
    coalesce(bool_or(r.rn > v_lim), false)
  into v_events, v_has_more
  from ranked r;

  return jsonb_build_object(
    'server_now', now(),
    'timezone', v_tz,
    'today_date', v_today,
    'today_event_count', v_today_event_count,
    'today_revenue_minor', (v_today_m->>'gross_payments_minor')::bigint,
    'today_platform_coin_revenue_minor', (v_today_m->>'platform_coin_revenue_minor')::bigint,
    'today_net_payment_revenue_minor', (v_today_m->>'net_payment_revenue_minor')::bigint,
    'today_platform_net_earnings_minor', (v_today_m->>'platform_net_earnings_minor')::bigint,
    'today_estimated_net_payment_revenue_minor', (v_today_m->>'estimated_net_payment_revenue_minor')::bigint,
    'today_estimated_platform_net_earnings_minor', (v_today_m->>'estimated_platform_net_earnings_minor')::bigint,
    'today_cost_status', (v_today_m->>'platform_net_status'),
    'today_paid_payment_count', (v_today_m->>'paid_payment_count')::int,
    'pending_review_count', v_pending_review_count,
    'last_event_at', v_last_event_at,
    'last_transaction_at', v_last_transaction_at,
    'max_event_id', v_max_id,
    'events', coalesce(v_events, '[]'::jsonb),
    'has_more', v_has_more
  );
end;
$$;

revoke all on function public.finance_live_snapshot(text, bigint, integer, jsonb) from public, anon;
grant execute on function public.finance_live_snapshot(text, bigint, integer, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 2) Purchases filtered (txn_type + call_id support)
-- ---------------------------------------------------------------------------
create or replace function public.finance_purchases_filtered(
  p_from date, p_to date, p_tz text,
  p_hour_from integer default null, p_hour_to integer default null,
  p_filters jsonb default '{}'::jsonb
) returns table (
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
  coin_credited_coins bigint
)
language plpgsql security definer set search_path = public, pg_temp as $$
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
    coalesce(coin.credited, 0)::bigint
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
$$;

revoke all on function public.finance_purchases_filtered(date, date, text, integer, integer, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) Refunds filtered + wrapper (txn_type / call_id / withdrawal_status)
-- ---------------------------------------------------------------------------
create or replace function public.finance_refunds_filtered(
  p_from date, p_to date, p_tz text,
  p_hour_from integer default null, p_hour_to integer default null,
  p_filters jsonb default '{}'::jsonb
) returns table (
  refund_id uuid,
  payment_id uuid,
  user_id uuid,
  username text,
  public_id text,
  country_code text,
  package_name text,
  package_code text,
  provider text,
  platform text,
  payment_status text,
  currency text,
  payment_amount_minor bigint,
  refund_amount_minor bigint,
  provider_refund_id text,
  provider_payment_id text,
  payment_created_at timestamptz,
  payment_paid_at timestamptz,
  refunded_at timestamptz,
  refund_type text,
  fee_minor bigint,
  fee_source text
)
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_tz text := public.finance_valid_tz(p_tz);
  v_f jsonb := coalesce(p_filters, '{}'::jsonb);
  v_f_profile jsonb := (coalesce(p_filters, '{}'::jsonb) - 'search' - 'txn_id' - 'status' - 'platform' - 'provider' - 'currency' - 'package_id' - 'txn_type' - 'call_id' - 'withdrawal_status');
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
  v_type text := lower(nullif(trim(coalesce(p_filters->>'txn_type', '')), ''));
  v_call_raw text := nullif(trim(coalesce(p_filters->>'call_id', '')), '');
  v_withdrawal_status text := nullif(trim(coalesce(p_filters->>'withdrawal_status', '')), '');
begin
  if (v_user_raw is not null and v_user is null)
     or (v_package is not null and v_package_id is null and v_package !~* '^[a-z0-9_]+$')
     or v_call_raw is not null
     or v_withdrawal_status is not null then
    return;
  end if;
  return query
  select
    r.id,
    p.id,
    p.user_id,
    pr.username::text,
    pr.public_id::text,
    pr.country_code::text,
    cp.name::text,
    cp.code::text,
    p.provider::text,
    p.platform::text,
    p.status::text,
    p.currency::text,
    p.amount_minor::bigint,
    r.amount_minor::bigint,
    r.provider_refund_id::text,
    p.provider_payment_id::text,
    p.created_at,
    p.paid_at,
    r.created_at,
    case when r.amount_minor >= p.amount_minor then 'full' else 'partial' end,
    fl.fee_minor,
    fl.fee_source
  from public.payment_refunds r
  join public.payments p on p.id = r.payment_id
  left join public.profiles pr on pr.id = p.user_id
  left join public.coin_packages cp on cp.id = p.package_id
  left join lateral public.finance_fee_lookup(p.id, p.provider, p.platform, p.amount_minor, p.currency::text) fl on true
  where public.finance_in_window(r.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
    and public.finance_profile_match(p.user_id, v_f_profile)
    and (v_status is null or p.status::text = v_status)
    and (v_platform is null or p.platform = v_platform)
    and (v_provider is null or p.provider = v_provider)
    and (v_currency is null or upper(p.currency::text) = upper(v_currency))
    and (v_package is null or (v_package_id is not null and p.package_id = v_package_id) or cp.code::text = v_package)
    and (v_txn is null or r.id::text = v_txn or p.id::text = v_txn or coalesce(r.provider_refund_id, '') = v_txn
         or coalesce(p.provider_payment_id, '') = v_txn)
    and (v_type is null
         or lower(v_type) in ('refund', 'refund_recorded', 'payment_refunded', 'coin_refund')
         or 'refund_recorded' like lower(v_type) || '%'
         or (lower(v_type) in ('payment', 'payment_paid', 'payment_success') and p.status::text in ('paid', 'refunded'))
         or (lower(v_type) in ('payment_failed', 'payment_cancelled') and p.status::text in ('failed', 'cancelled')))
    and (v_search is null
         or lower(coalesce(pr.username, '')) like '%' || v_search || '%'
         or lower(coalesce(pr.public_id, '')) like '%' || v_search || '%'
         or lower(coalesce(r.id::text, '')) like '%' || v_search || '%'
         or lower(coalesce(p.id::text, '')) like '%' || v_search || '%'
         or lower(coalesce(r.provider_refund_id, '')) like '%' || v_search || '%'
         or lower(coalesce(p.provider_payment_id, '')) like '%' || v_search || '%')
  order by r.created_at desc, r.id;
end;
$$;

revoke all on function public.finance_refunds_filtered(date, date, text, integer, integer, jsonb) from public, anon, authenticated;

create or replace function public.finance_refunds(
  p_from date default null,
  p_to date default null,
  p_timezone text default 'Europe/Istanbul',
  p_hour_from integer default null,
  p_hour_to integer default null,
  p_filters jsonb default '{}'::jsonb,
  p_limit integer default 50,
  p_offset integer default 0
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_tz text := public.finance_valid_tz(p_timezone);
  v_today date := (now() at time zone finance_valid_tz(p_timezone))::date;
  v_from date := coalesce(p_from, v_today);
  v_to date;
  v_f jsonb := coalesce(p_filters, '{}'::jsonb);
  v_f_profile jsonb := (coalesce(p_filters, '{}'::jsonb) - 'search' - 'txn_id' - 'status' - 'platform' - 'provider' - 'currency' - 'package_id' - 'txn_type' - 'call_id' - 'withdrawal_status');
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
  v_type text := lower(nullif(trim(coalesce(p_filters->>'txn_type', '')), ''));
  v_call_raw text := nullif(trim(coalesce(p_filters->>'call_id', '')), '');
  v_withdrawal_status text := nullif(trim(coalesce(p_filters->>'withdrawal_status', '')), '');
  v_lim int := greatest(1, least(coalesce(p_limit, 50), 200));
  v_off int := greatest(coalesce(p_offset, 0), 0);
  v_rows jsonb;
  v_total bigint;
  v_totals jsonb;
  v_pay_summary jsonb;
begin
  perform public.admin_require('finance.center.view');
  v_to := greatest(v_from, coalesce(p_to, v_from));
  if v_to - v_from > 3700 then v_from := v_to - 3700; end if;

  if not (v_user_raw is not null and v_user is null)
     and v_call_raw is null
     and v_withdrawal_status is null then
    select count(*),
      jsonb_build_object(
        'refund_count', count(*),
        'refunds_minor', coalesce(sum(refund_amount_minor), 0),
        'full_refund_count', count(*) filter (where refund_type = 'full'),
        'partial_refund_count', count(*) filter (where refund_type = 'partial'),
        'refunded_payments_count', count(distinct payment_id),
        'refunded_currencies', coalesce(array_agg(distinct currency), '{}'::text[])
      )
    into v_total, v_totals
    from public.finance_refunds_filtered(v_from, v_to, v_tz, p_hour_from, p_hour_to, v_f);

    select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v_rows
    from (
      select * from public.finance_refunds_filtered(v_from, v_to, v_tz, p_hour_from, p_hour_to, v_f)
      order by refunded_at desc, refund_id
      limit v_lim offset v_off
    ) x;
  else
    v_total := 0; v_totals := jsonb_build_object('refund_count', 0, 'refunds_minor', 0);
    v_rows := '[]'::jsonb;
  end if;

  select jsonb_build_object(
    'payment_count', count(*),
    'paid_count', count(*) filter (where p.status::text = 'paid'),
    'paid_minor', coalesce(sum(p.amount_minor) filter (where p.status::text = 'paid'), 0),
    'failed_count', count(*) filter (where p.status::text in ('failed', 'cancelled')),
    'failed_minor', coalesce(sum(p.amount_minor) filter (where p.status::text in ('failed', 'cancelled')), 0),
    'pending_count', count(*) filter (where p.status::text in ('pending', 'requires_action')),
    'pending_minor', coalesce(sum(p.amount_minor) filter (where p.status::text in ('pending', 'requires_action')), 0),
    'refunded_payment_count', count(*) filter (where p.status::text = 'refunded'),
    'refunded_payment_minor', coalesce(sum(p.amount_minor) filter (where p.status::text = 'refunded'), 0)
  ) into v_pay_summary
  from public.payments p
  left join public.profiles pr on pr.id = p.user_id
  left join public.coin_packages cp on cp.id = p.package_id
  where public.finance_in_window(coalesce(p.paid_at, p.created_at), v_from, v_to, v_tz, p_hour_from, p_hour_to)
    and not (v_user_raw is not null and v_user is null)
    and v_call_raw is null
    and v_withdrawal_status is null
    and public.finance_profile_match(p.user_id, v_f_profile)
    and (v_status is null or p.status::text = v_status)
    and (v_platform is null or p.platform = v_platform)
    and (v_provider is null or p.provider = v_provider)
    and (v_currency is null or upper(p.currency::text) = upper(v_currency))
    and (v_package is null or (v_package_id is not null and p.package_id = v_package_id) or cp.code::text = v_package)
    and (v_txn is null or p.id::text = v_txn or coalesce(p.provider_payment_id, '') = v_txn)
    and (v_type is null
         or lower(v_type) in ('payment', 'payment_created', 'payment_updated', 'coin_purchase')
         or 'coin_purchase' like lower(v_type) || '%'
         or (lower(v_type) in ('payment_paid', 'payment_success') and p.status::text = 'paid')
         or (lower(v_type) in ('payment_failed', 'payment_cancelled') and p.status::text in ('failed', 'cancelled'))
         or (lower(v_type) in ('payment_refunded', 'coin_refund', 'refund', 'refund_recorded') and p.status::text = 'refunded'))
    and (v_search is null
         or lower(coalesce(pr.username, '')) like '%' || v_search || '%'
         or lower(coalesce(pr.public_id, '')) like '%' || v_search || '%'
         or lower(coalesce(p.id::text, '')) like '%' || v_search || '%'
         or lower(coalesce(p.provider_payment_id, '')) like '%' || v_search || '%');

  return jsonb_build_object(
    'range', jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz, 'hour_from', p_hour_from, 'hour_to', p_hour_to, 'generated_at', now()),
    'rows', v_rows,
    'total_count', v_total,
    'totals', v_totals,
    'payments_summary', v_pay_summary,
    'note', 'İade kayıtları payment_refunds tablosundan gerçek tutarlarla okunur; ödeme durumu özeti aynı filtre ve tarih aralığındaki payments kayıtlarını gösterir.'
  );
end;
$$;

revoke all on function public.finance_refunds(date, date, text, integer, integer, jsonb, integer, integer) from public, anon;
grant execute on function public.finance_refunds(date, date, text, integer, integer, jsonb, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Withdrawals listing for payments/refunds tab
-- ---------------------------------------------------------------------------
create or replace function public.finance_withdrawals_filtered(
  p_from date, p_to date, p_tz text,
  p_hour_from integer default null, p_hour_to integer default null,
  p_filters jsonb default '{}'::jsonb
) returns table (
  withdrawal_id uuid,
  user_id uuid,
  username text,
  public_id text,
  country_code text,
  amount_minor bigint,
  currency text,
  status text,
  provider text,
  provider_reference text,
  client_reference text,
  failure_reason text,
  payout_snapshot jsonb,
  requested_at timestamptz,
  resolved_at timestamptz,
  updated_at timestamptz
)
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_tz text := public.finance_valid_tz(p_tz);
  v_f jsonb := coalesce(p_filters, '{}'::jsonb);
  v_f_profile jsonb := (coalesce(p_filters, '{}'::jsonb) - 'search' - 'txn_id' - 'status' - 'withdrawal_status' - 'provider' - 'currency' - 'call_id');
  v_search text := lower(nullif(trim(coalesce(p_filters->>'search', '')), ''));
  v_txn text := nullif(trim(coalesce(p_filters->>'txn_id', '')), '');
  v_status text := lower(nullif(trim(coalesce(p_filters->>'withdrawal_status', p_filters->>'status', '')), ''));
  v_provider text := nullif(trim(coalesce(p_filters->>'provider', '')), '');
  v_currency text := nullif(trim(coalesce(p_filters->>'currency', '')), '');
  v_call_raw text := nullif(trim(coalesce(p_filters->>'call_id', '')), '');
  v_user_raw text := nullif(trim(coalesce(p_filters->>'user_id', '')), '');
  v_user uuid := public.finance_try_uuid(p_filters->>'user_id');
  v_agency_raw text := nullif(trim(coalesce(p_filters->>'agency_id', '')), '');
  v_agency uuid := public.finance_try_uuid(p_filters->>'agency_id');
begin
  if (v_user_raw is not null and v_user is null)
     or (v_agency_raw is not null and v_agency is null)
     or v_call_raw is not null then
    return;
  end if;
  return query
  select
    w.id,
    w.user_id,
    pr.username::text,
    pr.public_id::text,
    pr.country_code::text,
    w.amount_minor::bigint,
    w.currency::text,
    w.status::text,
    w.provider::text,
    w.provider_reference::text,
    w.client_reference::text,
    w.failure_reason::text,
    w.payout_snapshot,
    w.requested_at,
    w.resolved_at,
    w.updated_at
  from public.withdrawal_requests w
  left join public.profiles pr on pr.id = w.user_id
  where public.finance_in_window(w.requested_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
    and public.finance_profile_match(w.user_id, v_f_profile)
    and (v_status is null
         or lower(w.status::text) = v_status
         or (v_status in ('pending', 'open') and w.status::text in ('pending', 'under_review', 'approved', 'processing'))
         or (v_status = 'completed' and w.status::text = 'completed')
         or (v_status in ('failed', 'rejected', 'cancelled')
             and w.status::text in ('failed', 'rejected', 'cancelled')))
    and (v_provider is null
         or lower(coalesce(w.provider, '')) = lower(v_provider)
         or lower(coalesce(w.provider_reference, '')) = lower(v_provider))
    and (v_currency is null or upper(w.currency::text) = upper(v_currency))
    and (v_txn is null
         or w.id::text = v_txn
         or coalesce(w.provider_reference, '') = v_txn
         or coalesce(w.client_reference, '') = v_txn)
    and (v_search is null
         or lower(coalesce(pr.username, '')) like '%' || v_search || '%'
         or lower(coalesce(pr.public_id, '')) like '%' || v_search || '%'
         or lower(w.id::text) like '%' || v_search || '%'
         or lower(coalesce(w.provider, '')) like '%' || v_search || '%'
         or lower(coalesce(w.provider_reference, '')) like '%' || v_search || '%'
         or lower(coalesce(w.client_reference, '')) like '%' || v_search || '%'
         or lower(coalesce(w.failure_reason, '')) like '%' || v_search || '%')
  order by w.requested_at desc, w.id desc;
end;
$$;

revoke all on function public.finance_withdrawals_filtered(date, date, text, integer, integer, jsonb) from public, anon, authenticated;

create or replace function public.finance_withdrawals(
  p_from date default null,
  p_to date default null,
  p_timezone text default 'Europe/Istanbul',
  p_hour_from integer default null,
  p_hour_to integer default null,
  p_filters jsonb default '{}'::jsonb,
  p_limit integer default 50,
  p_offset integer default 0
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_tz text := public.finance_valid_tz(p_timezone);
  v_today date := (now() at time zone finance_valid_tz(p_timezone))::date;
  v_from date := coalesce(p_from, v_today);
  v_to date;
  v_f jsonb := coalesce(p_filters, '{}'::jsonb);
  v_lim int := greatest(1, least(coalesce(p_limit, 50), 200));
  v_off int := greatest(coalesce(p_offset, 0), 0);
  v_rows jsonb;
  v_total bigint;
  v_totals jsonb;
begin
  perform public.admin_require('finance.center.view');
  v_to := greatest(v_from, coalesce(p_to, v_from));
  if v_to - v_from > 3700 then v_from := v_to - 3700; end if;

  select count(*),
    jsonb_build_object(
      'count', count(*),
      'amount_minor', coalesce(sum(amount_minor), 0),
      'pending_count', count(*) filter (where status in ('pending', 'under_review', 'approved', 'processing')),
      'pending_minor', coalesce(sum(amount_minor) filter (where status in ('pending', 'under_review', 'approved', 'processing')), 0),
      'completed_count', count(*) filter (where status = 'completed'),
      'completed_minor', coalesce(sum(amount_minor) filter (where status = 'completed'), 0),
      'failed_count', count(*) filter (where status in ('failed', 'rejected', 'cancelled')),
      'failed_minor', coalesce(sum(amount_minor) filter (where status in ('failed', 'rejected', 'cancelled')), 0)
    )
  into v_total, v_totals
  from public.finance_withdrawals_filtered(v_from, v_to, v_tz, p_hour_from, p_hour_to, v_f);

  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v_rows
  from (
    select * from public.finance_withdrawals_filtered(v_from, v_to, v_tz, p_hour_from, p_hour_to, v_f)
    order by requested_at desc, withdrawal_id desc
    limit v_lim offset v_off
  ) x;

  return jsonb_build_object(
    'range', jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz, 'hour_from', p_hour_from, 'hour_to', p_hour_to, 'generated_at', now()),
    'rows', v_rows,
    'total_count', v_total,
    'totals', v_totals,
    'note', 'Para çekme talepleri requested_at üzerinden tarih aralığına göre listelenir; bekleyen durumlar pending, under_review, approved ve processing statülerini kapsar.'
  );
end;
$$;

revoke all on function public.finance_withdrawals(date, date, text, integer, integer, jsonb, integer, integer) from public, anon;
grant execute on function public.finance_withdrawals(date, date, text, integer, integer, jsonb, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Ledger: withdrawal status aliases
-- ---------------------------------------------------------------------------
create or replace function public.finance_ledger(
  p_from date default null,
  p_to date default null,
  p_timezone text default 'Europe/Istanbul',
  p_hour_from integer default null,
  p_hour_to integer default null,
  p_filters jsonb default '{}'::jsonb,
  p_limit integer default 50,
  p_offset integer default 0
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_tz text := public.finance_valid_tz(p_timezone);
  v_today date := (now() at time zone finance_valid_tz(p_timezone))::date;
  v_from date := coalesce(p_from, v_today);
  v_to date;
  v_f jsonb := coalesce(p_filters, '{}'::jsonb);
  v_f_profile jsonb := (coalesce(p_filters, '{}'::jsonb) - 'search' - 'txn_id' - 'call_id' - 'entry_group' - 'group' - 'txn_type' - 'status' - 'withdrawal_status' - 'platform' - 'provider' - 'currency' - 'min_amount_minor' - 'max_amount_minor');
  v_group text := nullif(trim(coalesce(p_filters->>'entry_group', p_filters->>'group', '')), '');
  v_type text := nullif(trim(coalesce(p_filters->>'txn_type', '')), '');
  v_txn text := nullif(trim(coalesce(p_filters->>'txn_id', p_filters->>'entry_id', '')), '');
  v_call_raw text := nullif(trim(coalesce(p_filters->>'call_id', '')), '');
  v_call uuid := public.finance_try_uuid(p_filters->>'call_id');
  v_platform text := lower(nullif(trim(coalesce(p_filters->>'platform', '')), ''));
  v_provider text := nullif(trim(coalesce(p_filters->>'provider', '')), '');
  v_status text := lower(nullif(trim(coalesce(p_filters->>'withdrawal_status', p_filters->>'status', '')), ''));
  v_currency text := nullif(trim(coalesce(p_filters->>'currency', '')), '');
  v_min bigint := nullif(trim(coalesce(p_filters->>'min_amount_minor', '')), '')::bigint;
  v_max bigint := nullif(trim(coalesce(p_filters->>'max_amount_minor', '')), '')::bigint;
  v_search text := lower(nullif(trim(coalesce(p_filters->>'search', '')), ''));
  v_user_raw text := nullif(trim(coalesce(p_filters->>'user_id', '')), '');
  v_user uuid := public.finance_try_uuid(p_filters->>'user_id');
  v_country text := nullif(trim(coalesce(p_filters->>'country', '')), '');
  v_agency_raw text := nullif(trim(coalesce(p_filters->>'agency_id', '')), '');
  v_agency uuid := public.finance_try_uuid(p_filters->>'agency_id');
  v_profile_filter boolean;
  v_lim int := greatest(1, least(coalesce(p_limit, 50), 200));
  v_off int := greatest(coalesce(p_offset, 0), 0);
  v_actor record;
  v_result jsonb;
begin
  perform public.admin_require('finance.center.view');
  v_to := greatest(v_from, coalesce(p_to, v_from));
  if v_to - v_from > 3700 then v_from := v_to - 3700; end if;
  if (v_user_raw is not null and v_user is null) or (v_agency_raw is not null and v_agency is null)
     or (v_call_raw is not null and v_call is null) then
    return jsonb_build_object(
      'range', jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz, 'generated_at', now()),
      'rows', '[]'::jsonb, 'total_count', 0,
      'totals', jsonb_build_object('entry_count', 0, 'sum_amount_minor', 0, 'by_group', '{}'::jsonb)
    );
  end if;
  v_profile_filter := (v_user is not null or v_country is not null or v_agency is not null);
  if v_profile_filter and v_f_profile ? 'user_id' and v_user is not null then
    v_f_profile := v_f_profile || jsonb_build_object('user_id', v_user::text);
  end if;

  with entries as (
    select e.*
    from public.finance_ledger_entries e
    where public.finance_in_window(e.occurred_at, v_from, v_to, v_tz, p_hour_from, p_hour_to)
      and (v_group is null or e.entry_group = v_group)
      and (v_type is null or e.txn_type = v_type or e.txn_type like v_type || '%')
      and (v_txn is null or e.entry_id = v_txn or e.reference_id = v_txn or e.entry_row_id::text = v_txn)
      and (v_call is null or e.related_call_id = v_call or e.reference_id = v_call::text)
      and (v_platform is null or e.platform = v_platform)
      and (v_provider is null or e.provider = v_provider)
      and (v_status is null
           or lower(coalesce(e.status, '')) = v_status
           or lower(e.txn_type) = v_status
           or (v_status in ('pending', 'open') and e.entry_group = 'withdrawal'
               and e.status in ('pending', 'under_review', 'approved', 'processing'))
           or (v_status = 'completed' and e.entry_group = 'withdrawal' and e.status = 'completed')
           or (v_status in ('failed', 'rejected', 'cancelled') and e.entry_group = 'withdrawal'
               and e.status in ('failed', 'rejected', 'cancelled')))
      and (v_currency is null or upper(coalesce(e.currency, '')) = upper(v_currency))
      and (v_min is null or abs(coalesce(e.amount_minor, 0)) >= v_min)
      and (v_max is null or abs(coalesce(e.amount_minor, 0)) <= v_max)
      and (not v_profile_filter or (e.user_id is not null and public.finance_profile_match(e.user_id, v_f_profile)))
      and (v_search is null
           or lower(coalesce(e.user_name, '')) like '%' || v_search || '%'
           or lower(coalesce(e.user_public_id, '')) like '%' || v_search || '%'
           or lower(coalesce(e.entry_id, '')) like '%' || v_search || '%'
           or lower(coalesce(e.reference_id, '')) like '%' || v_search || '%'
           or lower(coalesce(e.description, '')) like '%' || v_search || '%'
           or lower(coalesce(e.agency_name, '')) like '%' || v_search || '%')
  ),
  paged as (
    select x.*, row_number() over () as rn
    from (
      select * from entries order by occurred_at desc, entry_id desc limit v_lim offset v_off
    ) x
  )
  select jsonb_build_object(
    'range', jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz, 'hour_from', p_hour_from, 'hour_to', p_hour_to, 'generated_at', now()),
    'rows', coalesce((select jsonb_agg(to_jsonb(p) - 'rn' order by p.rn) from paged p), '[]'::jsonb),
    'total_count', (select count(*) from entries),
    'totals', (
      select jsonb_build_object(
        'entry_count', count(*),
        'sum_amount_minor', coalesce(sum(amount_minor), 0),
        'sum_coin_amount', coalesce(sum(coin_amount), 0),
        'by_group', coalesce((
          select jsonb_object_agg(g.entry_group, jsonb_build_object('count', g.cnt, 'amount_minor', g.amt, 'coin_amount', g.coin_amt))
          from (
            select entry_group, count(*) as cnt, coalesce(sum(amount_minor), 0) as amt, coalesce(sum(coin_amount), 0) as coin_amt
            from entries group by entry_group
          ) g
        ), '{}'::jsonb)
      ) from entries
    ),
    'definitions', jsonb_build_object(
      'ledger', 'Merkezi finansal işlem defteri; ödeme, iade, coin, görüşme tahsilatı, komisyon, kazanç, çekim, ajans komisyonu, ajans ödemesi, hediye, özel fotoğraf ve abonelik hareketlerinin değiştirilemez salt-okunur birleşimidir.',
      'corrections', 'Kayıtlar silinmez/değiştirilmez; düzeltmeler yeni ters kayıt veya düzeltme hareketleriyle yapılır.'
    )
  ) into v_result;

  select * into v_actor from public.finance_actor();
  insert into public.finance_audit_log (actor_id, action, entity, entity_id, details)
  values (v_actor.actor_id, 'view_ledger', 'finance_ledger', null,
    jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz,
      'entry_group', v_group, 'txn_type', v_type, 'user_id', v_user, 'call_id', v_call,
      'actor_role', v_actor.actor_role, 'actor_name', v_actor.actor_name));

  return v_result;
end;
$$;

revoke all on function public.finance_ledger(date, date, text, integer, integer, jsonb, integer, integer) from public, anon;
grant execute on function public.finance_ledger(date, date, text, integer, integer, jsonb, integer, integer) to authenticated;
