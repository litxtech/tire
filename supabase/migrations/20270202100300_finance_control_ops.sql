-- SIGOCHAT Financial Control Center — ops: agencies, refunds, ledger, rankings,
-- anomalies, reconciliation, fee schedules, alert settings, daily closures, report archive, audit, self-test

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------
create or replace function public.finance_actor()
returns table (actor_id uuid, actor_role text, actor_name text, actor_username text)
language sql stable security definer set search_path = public, pg_temp as $$
  select au.uid as actor_id,
    am.role::text as actor_role,
    coalesce(nullif(am.display_name, ''), pr.username, '')::text as actor_name,
    coalesce(pr.username, '')::text as actor_username
  from (select auth.uid() as uid) au
  left join public.admin_members am on am.user_id = au.uid
  left join public.profiles pr on pr.id = au.uid;
$$;
revoke all on function public.finance_actor() from public, anon, authenticated;

create or replace function public.finance_admin_audit(
  p_action text, p_entity text, p_entity_id text,
  p_before jsonb default null, p_after jsonb default null, p_reason text default null
) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_actor record;
begin
  select * into v_actor from public.finance_actor();
  if v_actor.actor_id is null then return; end if;
  begin
    insert into public.admin_audit_log (actor_id, actor_role, action, entity, entity_id, before_data, after_data, reason)
    values (v_actor.actor_id,
      (select am.role from public.admin_members am where am.user_id = v_actor.actor_id),
      p_action, p_entity, p_entity_id, p_before, p_after, p_reason);
  exception when others then
    raise warning 'finance_admin_audit skipped: %', sqlerrm;
  end;
end;
$$;
revoke all on function public.finance_admin_audit(text, text, text, jsonb, jsonb, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 10) Agencies (revenue / performance)
-- ---------------------------------------------------------------------------
create or replace function public.finance_agencies(
  p_from date default null,
  p_to date default null,
  p_timezone text default 'Europe/Istanbul',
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
  v_search text := nullif(lower(trim(coalesce(p_filters->>'search', ''))), '');
  v_status text := nullif(trim(coalesce(p_filters->>'status', '')), '');
  v_country text := nullif(trim(coalesce(p_filters->>'country', '')), '');
  v_currency text := nullif(trim(coalesce(p_filters->>'currency', '')), '');
  v_agency_raw text := nullif(trim(coalesce(p_filters->>'agency_id', '')), '');
  v_agency uuid := public.finance_try_uuid(p_filters->>'agency_id');
  v_lim int := greatest(1, least(coalesce(p_limit, 50), 200));
  v_off int := greatest(coalesce(p_offset, 0), 0);
  v_result jsonb;
begin
  perform public.admin_require('finance.center.view');
  v_to := greatest(v_from, coalesce(p_to, v_from));
  if v_to - v_from > 3700 then v_from := v_to - 3700; end if;
  if v_agency_raw is not null and v_agency is null then
    return jsonb_build_object(
      'range', jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz, 'generated_at', now()),
      'rows', '[]'::jsonb, 'total_count', 0, 'totals', jsonb_build_object('agency_count', 0), 'generated_at', now()
    );
  end if;

  with ledger as (
    select a.agency_id,
      coalesce(sum(a.gross_amount_minor) filter (where a.ledger_status::text not in ('reversed', 'rejected')), 0)::bigint as gross_minor,
      coalesce(sum(a.eligible_base_minor) filter (where a.ledger_status::text not in ('reversed', 'rejected')), 0)::bigint as eligible_minor,
      coalesce(sum(a.commission_amount_minor) filter (where a.ledger_status::text not in ('reversed', 'rejected')), 0)::bigint as accrued_minor,
      coalesce(sum(a.commission_amount_minor) filter (where a.ledger_status::text in ('pending', 'approved', 'available', 'on_hold')), 0)::bigint as pending_minor,
      coalesce(sum(a.commission_amount_minor) filter (where a.ledger_status::text = 'paid'), 0)::bigint as paid_minor,
      coalesce(sum(a.commission_amount_minor) filter (where a.ledger_status::text in ('reversed', 'rejected')), 0)::bigint as reversed_minor,
      count(*)::int as entry_count
    from public.agency_commission_ledger a
    where public.finance_in_window(a.created_at, v_from, v_to, v_tz, null, null)
      and (v_currency is null or upper(a.currency_code::text) = upper(v_currency))
    group by a.agency_id
  ),
  payouts as (
    select p.agency_id,
      coalesce(sum(p.amount_minor) filter (where p.payout_status::text = 'paid'), 0)::bigint as paid_payouts_minor,
      coalesce(sum(p.amount_minor) filter (where p.payout_status::text in ('requested', 'under_review', 'approved', 'processing')), 0)::bigint as pending_payouts_minor,
      count(*)::int as payout_count
    from public.agency_payouts p
    where public.finance_in_window(coalesce(p.processed_at, p.requested_at, p.updated_at), v_from, v_to, v_tz, null, null)
    group by p.agency_id
  ),
  members as (
    select m.agency_id,
      count(*) filter (where m.creator_status::text = 'active')::int as active_members,
      count(*)::int as total_members
    from public.agency_creator_memberships m
    group by m.agency_id
  ),
  creator_sums as (
    select a.agency_id, a.creator_user_id,
      sum(a.commission_amount_minor)::bigint as commission_minor,
      row_number() over (partition by a.agency_id order by sum(a.commission_amount_minor) desc) as rn
    from public.agency_commission_ledger a
    where a.ledger_status::text not in ('reversed', 'rejected')
      and public.finance_in_window(a.created_at, v_from, v_to, v_tz, null, null)
      and (v_currency is null or upper(a.currency_code::text) = upper(v_currency))
    group by a.agency_id, a.creator_user_id
  ),
  top_creators as (
    select c.agency_id,
      jsonb_agg(jsonb_build_object('creator_user_id', c.creator_user_id, 'username', pr.username::text,
        'commission_minor', c.commission_minor) order by c.commission_minor desc) as creators
    from creator_sums c
    left join public.profiles pr on pr.id = c.creator_user_id
    where c.rn <= 5
    group by c.agency_id
  ),
  wallets as (
    select w.agency_id,
      coalesce(sum(w.available_balance_minor), 0)::bigint as available_balance_minor,
      coalesce(sum(w.pending_balance_minor), 0)::bigint as pending_balance_minor,
      coalesce(sum(w.on_hold_balance_minor), 0)::bigint as on_hold_balance_minor,
      coalesce(sum(w.lifetime_paid_minor), 0)::bigint as lifetime_paid_minor
    from public.agency_wallets w
    group by w.agency_id
  ),
  base as (
    select
      ag.id as agency_id,
      ag.name::text as name,
      ag.slug::text as slug,
      ag.legal_name::text as legal_name,
      ag.status::text as status,
      ag.verification_status::text as verification_status,
      ag.country_code::text as country_code,
      ag.operating_countries,
      ag.agency_level,
      ag.owner_user_id,
      ag.commission_plan_id,
      ag.created_at,
      coalesce(mb.active_members, 0)::int as active_members,
      coalesce(mb.total_members, 0)::int as total_members,
      coalesce(l.gross_minor, 0)::bigint as ledger_gross_minor,
      coalesce(l.eligible_minor, 0)::bigint as eligible_base_minor,
      coalesce(l.accrued_minor, 0)::bigint as accrued_commission_minor,
      coalesce(l.pending_minor, 0)::bigint as pending_commission_minor,
      coalesce(l.paid_minor, 0)::bigint as paid_commission_minor,
      coalesce(l.reversed_minor, 0)::bigint as reversed_commission_minor,
      coalesce(l.entry_count, 0)::int as ledger_entry_count,
      coalesce(py.paid_payouts_minor, 0)::bigint as paid_payouts_minor,
      coalesce(py.pending_payouts_minor, 0)::bigint as pending_payouts_minor,
      coalesce(py.payout_count, 0)::int as payout_count,
      coalesce(w.available_balance_minor, 0)::bigint as wallet_available_minor,
      coalesce(w.pending_balance_minor, 0)::bigint as wallet_pending_minor,
      coalesce(w.on_hold_balance_minor, 0)::bigint as wallet_on_hold_minor,
      coalesce(w.lifetime_paid_minor, 0)::bigint as wallet_lifetime_paid_minor,
      coalesce(tc.creators, '[]'::jsonb) as top_creators
    from public.agencies ag
    left join ledger l on l.agency_id = ag.id
    left join payouts py on py.agency_id = ag.id
    left join members mb on mb.agency_id = ag.id
    left join top_creators tc on tc.agency_id = ag.id
    left join wallets w on w.agency_id = ag.id
    where (v_agency is null or ag.id = v_agency)
      and (v_status is null or ag.status::text = v_status or ag.verification_status::text = v_status)
      and (v_country is null or upper(coalesce(ag.country_code::text, '')) = upper(v_country)
           or exists (select 1 from unnest(coalesce(ag.operating_countries, '{}'::text[])) oc where upper(oc) = upper(v_country)))
      and (v_search is null or lower(coalesce(ag.name, '')) like '%' || v_search || '%'
           or lower(coalesce(ag.slug, '')) like '%' || v_search || '%'
           or lower(coalesce(ag.legal_name, '')) like '%' || v_search || '%')
  ),
  paged as (
    select b.*, row_number() over () as rn
    from (select * from base order by accrued_commission_minor desc, name limit v_lim offset v_off) b
  )
  select jsonb_build_object(
    'range', jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz, 'generated_at', now()),
    'rows', coalesce((select jsonb_agg(to_jsonb(p) - 'rn' order by p.rn) from paged p), '[]'::jsonb),
    'total_count', (select count(*) from base),
    'totals', (select jsonb_build_object(
      'agency_count', count(*),
      'total_members', coalesce(sum(total_members), 0),
      'active_members', coalesce(sum(active_members), 0),
      'accrued_commission_minor', coalesce(sum(accrued_commission_minor), 0),
      'pending_commission_minor', coalesce(sum(pending_commission_minor), 0),
      'paid_commission_minor', coalesce(sum(paid_commission_minor), 0),
      'reversed_commission_minor', coalesce(sum(reversed_commission_minor), 0),
      'paid_payouts_minor', coalesce(sum(paid_payouts_minor), 0),
      'pending_payouts_minor', coalesce(sum(pending_payouts_minor), 0),
      'wallet_available_minor', coalesce(sum(wallet_available_minor), 0)
    ) from base),
    'definitions', jsonb_build_object(
      'accrued_commission', 'Tahakkuk eden ajans komisyonu = ters kayıt ve reddedilenler hariç ajans komisyon defteri toplamı.',
      'pending_commission', 'Ödenmemiş ajans komisyonu = ledger durumu pending/approved/available/on_hold.',
      'scope', 'Ajanslar yalnızca kendi yetkili gelirlerini görebilir; bu ekran admin yetkisiyle tüm ajansları listeler.'
    )
  ) into v_result;
  return v_result;
end;
$$;

revoke all on function public.finance_agencies(date, date, text, jsonb, integer, integer) from public, anon;
grant execute on function public.finance_agencies(date, date, text, jsonb, integer, integer) to authenticated;


-- ---------------------------------------------------------------------------
-- Agency detail
-- ---------------------------------------------------------------------------
create or replace function public.finance_agency_detail(
  p_agency_id uuid,
  p_from date default null,
  p_to date default null,
  p_timezone text default 'Europe/Istanbul'
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_tz text := public.finance_valid_tz(p_timezone);
  v_today date := (now() at time zone finance_valid_tz(p_timezone))::date;
  v_from date := coalesce(p_from, v_today);
  v_to date;
  v_actor record;
  v_summary jsonb;
  v_agency jsonb;
  v_wallets jsonb;
  v_trend jsonb;
  v_ledger jsonb;
  v_payouts jsonb;
  v_members jsonb;
begin
  perform public.admin_require('finance.center.view');
  if p_agency_id is null then raise exception 'invalid_agency'; end if;
  v_to := greatest(v_from, coalesce(p_to, v_from));
  if v_to - v_from > 3700 then v_from := v_to - 3700; end if;
  if not exists (select 1 from public.agencies where id = p_agency_id) then raise exception 'agency_not_found'; end if;

  select * into v_actor from public.finance_actor();
  v_summary := public.finance_agencies(v_from, v_to, v_tz, jsonb_build_object('agency_id', p_agency_id::text), 1, 0);
  v_agency := v_summary->'rows'->0;

  select coalesce(jsonb_agg(jsonb_build_object(
    'agency_id', w.agency_id, 'currency_code', w.currency_code::text, 'available_balance_minor', w.available_balance_minor,
    'pending_balance_minor', w.pending_balance_minor, 'on_hold_balance_minor', w.on_hold_balance_minor,
    'lifetime_paid_minor', w.lifetime_paid_minor
  )), '[]'::jsonb) into v_wallets
  from public.agency_wallets w where w.agency_id = p_agency_id;

  with months as (
    select generate_series(
      (date_trunc('month', v_today)::date - interval '11 months')::date,
      date_trunc('month', v_today)::date,
      interval '1 month'
    )::date as m
  ),
  sums as (
    select date_trunc('month', (a.created_at at time zone v_tz))::date as m,
      coalesce(sum(a.commission_amount_minor) filter (where a.ledger_status::text not in ('reversed', 'rejected')), 0)::bigint as accrued,
      coalesce(sum(a.commission_amount_minor) filter (where a.ledger_status::text = 'paid'), 0)::bigint as paid,
      count(*)::int as cnt
    from public.agency_commission_ledger a
    where a.agency_id = p_agency_id
      and a.created_at >= ((date_trunc('month', v_today)::date - interval '11 months')::timestamp at time zone v_tz)
    group by 1
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'month', to_char(mo.m, 'YYYY-MM'), 'accrued_minor', coalesce(s.accrued, 0),
    'paid_minor', coalesce(s.paid, 0), 'entry_count', coalesce(s.cnt, 0)
  ) order by mo.m), '[]'::jsonb) into v_trend
  from months mo left join sums s on s.m = mo.m;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', x.id, 'creator_user_id', x.creator_user_id, 'creator_username', x.creator_username,
    'commission_type', x.commission_type, 'source_type', x.source_type, 'source_transaction_id', x.source_transaction_id,
    'gross_amount_minor', x.gross_amount_minor, 'eligible_base_minor', x.eligible_base_minor,
    'commission_rate_bps', x.commission_rate_bps, 'commission_amount_minor', x.commission_amount_minor,
    'currency_code', x.currency_code, 'ledger_status', x.ledger_status, 'reference_period', x.reference_period,
    'note', x.note, 'created_at', x.created_at, 'approved_at', x.approved_at, 'settled_at', x.settled_at
  )), '[]'::jsonb) into v_ledger
  from (
    select a.id, a.creator_user_id, pr.username::text as creator_username, a.commission_type::text as commission_type,
      a.source_type, a.source_transaction_id, a.gross_amount_minor, a.eligible_base_minor, a.commission_rate_bps,
      a.commission_amount_minor, a.currency_code::text as currency_code, a.ledger_status::text as ledger_status,
      a.reference_period, a.note, a.created_at, a.approved_at, a.settled_at
    from public.agency_commission_ledger a
    left join public.profiles pr on pr.id = a.creator_user_id
    where a.agency_id = p_agency_id
      and public.finance_in_window(a.created_at, v_from, v_to, v_tz, null, null)
    order by a.created_at desc limit 25
  ) x;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'amount_minor', p.amount_minor, 'currency_code', p.currency_code::text, 'payout_status', p.payout_status::text,
    'payout_method', p.payout_method, 'payout_provider', p.payout_provider, 'payout_reference', p.payout_reference,
    'requested_at', p.requested_at, 'approved_at', p.approved_at, 'processed_at', p.processed_at,
    'failure_reason', p.failure_reason
  )), '[]'::jsonb) into v_payouts
  from (
    select * from public.agency_payouts p
    where p.agency_id = p_agency_id
    order by coalesce(p.requested_at, p.updated_at) desc limit 20
  ) p;

  select coalesce(jsonb_agg(jsonb_build_object(
    'membership_id', x.id, 'creator_user_id', x.creator_user_id, 'username', x.username,
    'creator_status', x.creator_status, 'contract_status', x.contract_status, 'exclusive', x.exclusive,
    'start_date', x.start_date, 'end_date', x.end_date, 'created_at', x.created_at
  )), '[]'::jsonb) into v_members
  from (
    select m.id, m.creator_user_id, pr.username::text as username, m.creator_status::text as creator_status,
      m.contract_status::text as contract_status, m.exclusive, m.start_date, m.end_date, m.created_at
    from public.agency_creator_memberships m
    left join public.profiles pr on pr.id = m.creator_user_id
    where m.agency_id = p_agency_id
    order by m.created_at desc limit 50
  ) x;

  insert into public.finance_audit_log (actor_id, action, entity, entity_id, details)
  values (v_actor.actor_id, 'view_agency_finance', 'agencies', p_agency_id,
    jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz,
      'actor_role', v_actor.actor_role, 'actor_name', v_actor.actor_name));

  return jsonb_build_object(
    'range', jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz, 'generated_at', now()),
    'agency', v_agency,
    'wallets', v_wallets,
    'monthly_trend', v_trend,
    'recent_ledger', v_ledger,
    'recent_payouts', v_payouts,
    'members', v_members,
    'definitions', jsonb_build_object(
      'commission', 'Ajans komisyonu = ters/red hariç ajans komisyon defterindeki gerçekleşen ajans payı; komisyon oranları mevcut sistemden değiştirilmeden okunur.',
      'privacy', 'Yalnızca ajans üyeleri ve finansal hareket metadata bilgileri gösterilir.'
    )
  );
end;
$$;

revoke all on function public.finance_agency_detail(uuid, date, date, text) from public, anon;
grant execute on function public.finance_agency_detail(uuid, date, date, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 11) Refunds & payments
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
  v_f_profile jsonb := (coalesce(p_filters, '{}'::jsonb) - 'search' - 'txn_id' - 'status' - 'platform' - 'provider' - 'currency' - 'package_id');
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
begin
  if (v_user_raw is not null and v_user is null)
     or (v_package is not null and v_package_id is null and v_package !~* '^[a-z0-9_]+$') then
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
  v_f_profile jsonb := (coalesce(p_filters, '{}'::jsonb) - 'search' - 'txn_id' - 'status' - 'platform' - 'provider' - 'currency' - 'package_id');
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

  if not (v_user_raw is not null and v_user is null) then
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
    and public.finance_profile_match(p.user_id, v_f_profile)
    and (v_status is null or p.status::text = v_status)
    and (v_platform is null or p.platform = v_platform)
    and (v_provider is null or p.provider = v_provider)
    and (v_currency is null or upper(p.currency::text) = upper(v_currency))
    and (v_package is null or (v_package_id is not null and p.package_id = v_package_id) or cp.code::text = v_package)
    and (v_txn is null or p.id::text = v_txn or coalesce(p.provider_payment_id, '') = v_txn)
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
-- 12) Central financial transaction ledger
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
  v_f_profile jsonb := (coalesce(p_filters, '{}'::jsonb) - 'search' - 'txn_id' - 'call_id' - 'entry_group' - 'txn_type' - 'status' - 'platform' - 'provider' - 'currency' - 'min_amount_minor' - 'max_amount_minor');
  v_group text := nullif(trim(coalesce(p_filters->>'entry_group', p_filters->>'group', '')), '');
  v_type text := nullif(trim(coalesce(p_filters->>'txn_type', '')), '');
  v_txn text := nullif(trim(coalesce(p_filters->>'txn_id', p_filters->>'entry_id', '')), '');
  v_call_raw text := nullif(trim(coalesce(p_filters->>'call_id', '')), '');
  v_call uuid := public.finance_try_uuid(p_filters->>'call_id');
  v_platform text := lower(nullif(trim(coalesce(p_filters->>'platform', '')), ''));
  v_provider text := nullif(trim(coalesce(p_filters->>'provider', '')), '');
  v_status text := nullif(trim(coalesce(p_filters->>'status', '')), '');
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
      and (v_status is null or e.status = v_status or e.txn_type = v_status)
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

-- ---------------------------------------------------------------------------
-- 13) Rankings
-- ---------------------------------------------------------------------------
create or replace function public.finance_rankings(
  p_from date default null,
  p_to date default null,
  p_timezone text default 'Europe/Istanbul',
  p_hour_from integer default null,
  p_hour_to integer default null,
  p_filters jsonb default '{}'::jsonb,
  p_limit integer default 10
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_tz text := public.finance_valid_tz(p_timezone);
  v_today date := (now() at time zone finance_valid_tz(p_timezone))::date;
  v_from date := coalesce(p_from, v_today);
  v_to date;
  v_f jsonb := coalesce(p_filters, '{}'::jsonb);
  v_lim int := greatest(1, least(coalesce(p_limit, 10), 50));
  v_cur text := nullif(trim(coalesce(p_filters->>'currency', '')), '');
  v_result jsonb;
begin
  perform public.admin_require('finance.center.view');
  v_to := greatest(v_from, coalesce(p_to, v_from));
  if v_to - v_from > 3700 then v_from := v_to - 3700; end if;

  with base as materialized (
    select * from public.finance_user_financials(v_from, v_to, v_tz, p_hour_from, p_hour_to, v_f)
  ),
  calls as materialized (
    select * from public.finance_calls_filtered(v_from, v_to, v_tz, p_hour_from, p_hour_to, v_f)
  ),
  l_buyers as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'rank', rn, 'user_id', user_id, 'username', username, 'country_code', country_code,
      'value', coins_purchased, 'coins_bonus', coins_bonus, 'payment_count', payment_count,
      'gross_payments_minor', gross_payments_minor, 'status', net_payment_status
    ) order by rn), '[]'::jsonb) as rows
    from (
      select row_number() over () as rn, t.* from (
        select * from base where coins_purchased > 0 order by coins_purchased desc, user_id limit v_lim
      ) t
    ) s
  ),
  l_spenders as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'rank', rn, 'user_id', user_id, 'username', username, 'country_code', country_code,
      'value', coins_spent, 'call_spend_coins', call_spend_coins, 'gift_spend_coins', gift_spend_coins,
      'frame_spend_coins', frame_spend_coins, 'photo_spend_coins', photo_spend_coins
    ) order by rn), '[]'::jsonb) as rows
    from (
      select row_number() over () as rn, t.* from (
        select * from base where coins_spent > 0 order by coins_spent desc, user_id limit v_lim
      ) t
    ) s
  ),
  l_net as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'rank', rn, 'user_id', user_id, 'username', username, 'country_code', country_code,
      'value', verified_net_contribution_minor, 'status', verified_net_contribution_status,
      'gross_payments_minor', gross_payments_minor, 'refunds_minor', refunds_minor,
      'net_payment_contribution_minor', net_payment_contribution_minor,
      'caller_platform_commission_minor', caller_call_platform_commission_minor,
      'gift_value_minor', gift_value_minor, 'frame_value_minor', frame_value_minor,
      'photo_commission_value_minor', photo_commission_value_minor,
      'creator_net_minor', creator_net_minor, 'agency_commission_minor', agency_commission_minor
    ) order by rn), '[]'::jsonb) as rows
    from (
      select row_number() over () as rn, t.* from (
        select * from base
        where (gross_payments_minor > 0 or call_count_total > 0 or coins_spent > 0 or creator_net_minor > 0)
        order by verified_net_contribution_minor desc, user_id limit v_lim
      ) t
    ) s
  ),
  l_call_users as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'rank', rn, 'user_id', user_id, 'username', username, 'country_code', country_code,
      'value', call_count_total, 'call_count_caller', call_count_caller, 'call_count_callee', call_count_callee,
      'duration_seconds', call_duration_seconds, 'call_charged_coins_spent', call_charged_coins_spent,
      'call_charged_coins_earned', call_charged_coins_earned
    ) order by rn), '[]'::jsonb) as rows
    from (
      select row_number() over () as rn, t.* from (
        select * from base where call_count_total > 0 order by call_count_total desc, call_duration_seconds desc, user_id limit v_lim
      ) t
    ) s
  ),
  l_duration as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'rank', rn, 'user_id', user_id, 'username', username, 'country_code', country_code,
      'value', call_duration_seconds, 'call_count_total', call_count_total,
      'call_charged_coins_spent', call_charged_coins_spent, 'call_charged_coins_earned', call_charged_coins_earned
    ) order by rn), '[]'::jsonb) as rows
    from (
      select row_number() over () as rn, t.* from (
        select * from base where call_duration_seconds > 0 order by call_duration_seconds desc, user_id limit v_lim
      ) t
    ) s
  ),
  l_creators as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'rank', rn, 'user_id', user_id, 'username', username, 'country_code', country_code,
      'value', creator_net_minor, 'creator_gross_minor', creator_gross_minor,
      'creator_platform_commission_minor', creator_platform_commission_minor,
      'creator_pending_minor', creator_pending_minor, 'call_charged_coins_earned', call_charged_coins_earned
    ) order by rn), '[]'::jsonb) as rows
    from (
      select row_number() over () as rn, t.* from (
        select * from base where creator_net_minor > 0 order by creator_net_minor desc, user_id limit v_lim
      ) t
    ) s
  ),
  l_refunded as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'rank', rn, 'user_id', user_id, 'username', username, 'country_code', country_code,
      'value', refunds_minor, 'refund_count', refund_count, 'gross_payments_minor', gross_payments_minor
    ) order by rn), '[]'::jsonb) as rows
    from (
      select row_number() over () as rn, t.* from (
        select * from base where refunds_minor > 0 order by refunds_minor desc, user_id limit v_lim
      ) t
    ) s
  ),
  l_comm_calls as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'rank', rn, 'call_id', call_id, 'caller_id', caller_id, 'caller_username', caller_username,
      'callee_id', callee_id, 'callee_username', callee_username, 'created_at', created_at,
      'duration_seconds', duration_seconds, 'value', commission_minor, 'gross_minor', gross_minor,
      'creator_net_minor', creator_net_minor, 'charged_coins', charged_coins
    ) order by rn), '[]'::jsonb) as rows
    from (
      select row_number() over () as rn, t.* from (
        select * from calls where commission_minor > 0 order by commission_minor desc, created_at desc limit v_lim
      ) t
    ) s
  ),
  l_agencies as (
    select coalesce(jsonb_agg(jsonb_build_object(
      'rank', rn, 'agency_id', agency_id, 'name', name, 'value', accrued_minor,
      'paid_minor', paid_minor, 'pending_minor', pending_minor, 'entry_count', entry_count
    ) order by rn), '[]'::jsonb) as rows
    from (
      select row_number() over () as rn, t.* from (
        select a.agency_id, ag.name::text as name,
          coalesce(sum(a.commission_amount_minor) filter (where a.ledger_status::text not in ('reversed', 'rejected')), 0)::bigint as accrued_minor,
          coalesce(sum(a.commission_amount_minor) filter (where a.ledger_status::text = 'paid'), 0)::bigint as paid_minor,
          coalesce(sum(a.commission_amount_minor) filter (where a.ledger_status::text in ('pending', 'approved', 'available', 'on_hold')), 0)::bigint as pending_minor,
          count(*)::int as entry_count
        from public.agency_commission_ledger a
        join public.agencies ag on ag.id = a.agency_id
        where public.finance_in_window(a.created_at, v_from, v_to, v_tz, p_hour_from, p_hour_to)
          and (v_cur is null or upper(a.currency_code::text) = upper(v_cur))
        group by a.agency_id, ag.name
        having coalesce(sum(a.commission_amount_minor) filter (where a.ledger_status::text not in ('reversed', 'rejected')), 0) > 0
        order by accrued_minor desc, name limit v_lim
      ) t
    ) s
  )
  select jsonb_build_object(
    'range', jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz, 'hour_from', p_hour_from, 'hour_to', p_hour_to, 'generated_at', now()),
    'limit', v_lim,
    'lists', jsonb_build_object(
      'top_coin_buyers', jsonb_build_object('title', 'En çok coin satın alan kullanıcılar', 'metric', 'Satın alınan coin (base coin)', 'unit', 'coins',
        'definition', 'Kullanıcının dönem içinde satın aldığı paketlerden yüklenen temel coin toplamı (coin_ledger purchase). Nakit harcama ile karıştırılmaz; bonus coinler ayrı gösterilir.',
        'rows', (select rows from l_buyers)),
      'top_coin_spenders', jsonb_build_object('title', 'En çok coin harcayan kullanıcılar', 'metric', 'Harcanan coin', 'unit', 'coins',
        'definition', 'Dönem içinde görüşme, hediye, çerçeve ve özel fotoğraf harcamalarının toplamı (tamamlanmış coin_ledger çıkışları).',
        'rows', (select rows from l_spenders)),
      'top_net_contributors', jsonb_build_object('title', 'Doğrulanmış net gelire en çok katkı sağlayan kullanıcılar', 'metric', 'Doğrulanmış net katkı (USD cent)', 'unit', 'minor',
        'definition', 'Net ödeme katkısı (tahsilat − iade − ödeme maliyetleri) + kullanıcının aradığı görüşmelerden platform komisyonu + hediye/çerçeve/özel fotoğraf platform payı − kullanıcıya tahakkuk eden üretici net kazancı − ajans komisyonu. Ödeme maliyeti eksikse durum missing_cost/estimated_cost olarak işaretlenir ve kesinleşmiş sayılmaz.',
        'rows', (select rows from l_net)),
      'top_call_users', jsonb_build_object('title', 'En çok görüşme yapan kullanıcılar', 'metric', 'Cevap verilen görüşme sayısı', 'unit', 'count',
        'definition', 'Dönem içinde başlatılan ve cevaplanan görüşmelerde kullanıcının arayan veya aranan olarak katılım sayısı.',
        'rows', (select rows from l_call_users)),
      'top_call_duration_users', jsonb_build_object('title', 'En çok görüşme süresi biriktiren kullanıcılar', 'metric', 'Toplam görüşme süresi (saniye)', 'unit', 'seconds',
        'definition', 'Cevap verilen görüşmelerin calls.duration_seconds toplamı (arayan + aranan).',
        'rows', (select rows from l_duration)),
      'top_earning_creators', jsonb_build_object('title', 'En çok kazanan içerik üreticileri (arananlar)', 'metric', 'Net kazanç (USD cent)', 'unit', 'minor',
        'definition', 'earnings_ledger net_minor toplamı (pending/available/paid; reversed hariç). Bu tutarlar platform komisyonu ve varsa ajans komisyonu sonrası üretici payıdır.',
        'rows', (select rows from l_creators)),
      'highest_commission_calls', jsonb_build_object('title', 'Platform komisyonu en yüksek görüşmeler', 'metric', 'Platform komisyonu (USD cent)', 'unit', 'minor',
        'definition', 'commission_ledger accrued commission_minor değerine göre sıralanmış görüşme tahsilatları.',
        'rows', (select rows from l_comm_calls)),
      'most_refunded_users', jsonb_build_object('title', 'En çok iade alan kullanıcılar', 'metric', 'İade tutarı (USD cent)', 'unit', 'minor',
        'definition', 'Dönem içinde oluşturulan payment_refunds kayıtlarının kullanıcı bazında toplamı.',
        'rows', (select rows from l_refunded)),
      'top_agencies', jsonb_build_object('title', 'En yüksek gelirli ajanslar', 'metric', 'Tahakkuk eden ajans komisyonu (USD cent)', 'unit', 'minor',
        'definition', 'Ajans komisyon defterinde ters/red hariç komisyon toplamı; ajans geliri performansı.',
        'rows', (select rows from l_agencies))
    ),
    'notes', jsonb_build_object(
      'currency', 'Tutarlar ilgili kayıtların para birimindedir; USD ağırlıklıdır. Farklı para birimleri karıştırılmaz.',
      'mixing_warning', 'Coin harcaması sıralaması ile nakit gelir sıralaması ayrı hesaplanır ve birbirine eklenmez.'
    )
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.finance_rankings(date, date, text, integer, integer, jsonb, integer) from public, anon;
grant execute on function public.finance_rankings(date, date, text, integer, integer, jsonb, integer) to authenticated;


-- ---------------------------------------------------------------------------
-- 14) Financial anomaly alerts
-- ---------------------------------------------------------------------------
create or replace function public.finance_anomalies(
  p_from date default null,
  p_to date default null,
  p_timezone text default 'Europe/Istanbul',
  p_filters jsonb default '{}'::jsonb,
  p_limit integer default 100
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_tz text := public.finance_valid_tz(p_timezone);
  v_today date := (now() at time zone finance_valid_tz(p_timezone))::date;
  v_from date := coalesce(p_from, v_today);
  v_to date;
  v_f jsonb := coalesce(p_filters, '{}'::jsonb);
  v_cur text := nullif(trim(coalesce(p_filters->>'currency', '')), '');
  v_plat text := lower(nullif(trim(coalesce(p_filters->>'platform', '')), ''));
  v_prov text := nullif(trim(coalesce(p_filters->>'provider', '')), '');
  v_lim int := greatest(1, least(coalesce(p_limit, 100), 500));
  v_s record;
  v_part jsonb;
  v_alerts jsonb := '[]'::jsonb;
  v_final int;
begin
  perform public.admin_require('finance.center.view');
  v_to := greatest(v_from, coalesce(p_to, v_from));
  if v_to - v_from > 3700 then v_from := v_to - 3700; end if;

  select * into v_s from public.finance_alert_settings where id = 1;
  if not found then
    v_s.large_payment_minor := 10000; v_s.failed_payment_count_threshold := 3; v_s.failed_payment_window_minutes := 60;
    v_s.revenue_drop_pct := 50; v_s.refund_spike_minor := 5000; v_s.refund_spike_count := 3;
    v_s.large_coin_delta := 5000; v_s.velocity_count := 8; v_s.velocity_window_minutes := 10;
  end if;

  -- 1) large payments
  select coalesce(jsonb_agg(jsonb_build_object(
    'alert_type', 'large_payment', 'severity', 'warning', 'occurred_at', t.ts,
    'user_id', t.user_id, 'username', t.username, 'ref_type', 'payment', 'ref_id', t.id::text,
    'amount_minor', t.amount_minor, 'currency', t.currency, 'coin_amount', null,
    'message', 'Eşiğin üzerinde büyük ödeme: ' || t.amount_minor || ' ' || t.currency || ' (' || coalesce(t.provider, '') || '/' || coalesce(t.platform, '') || ')',
    'metrics', jsonb_build_object('threshold_minor', v_s.large_payment_minor, 'provider', t.provider, 'platform', t.platform, 'status', t.status)
  ) order by t.ts desc), '[]'::jsonb) into v_part
  from (
    select p.id, p.user_id, pr.username::text as username, p.amount_minor::bigint as amount_minor,
      p.currency::text as currency, p.provider::text as provider, p.platform, p.status::text as status,
      coalesce(p.paid_at, p.created_at) as ts
    from public.payments p left join public.profiles pr on pr.id = p.user_id
    where p.status::text = 'paid' and p.amount_minor >= v_s.large_payment_minor
      and public.finance_in_window(coalesce(p.paid_at, p.created_at), v_from, v_to, v_tz, null, null)
      and public.finance_profile_match(p.user_id, v_f)
      and (v_cur is null or upper(p.currency::text) = upper(v_cur))
      and (v_plat is null or p.platform = v_plat)
      and (v_prov is null or p.provider = v_prov)
    order by ts desc limit v_lim
  ) t;
  v_alerts := v_alerts || v_part;

  -- 2) failed payment spike per user within window
  select coalesce(jsonb_agg(jsonb_build_object(
    'alert_type', 'failed_payment_spike', 'severity', 'warning', 'occurred_at', t.last_at,
    'user_id', t.user_id, 'username', t.username, 'ref_type', 'user', 'ref_id', t.user_id::text,
    'amount_minor', t.total_minor, 'currency', v_cur, 'coin_amount', null,
    'message', 'Aynı kullanıcıda ' || v_s.failed_payment_window_minutes || ' dk içinde ' || t.cnt || ' başarısız/iptal ödeme denemesi',
    'metrics', jsonb_build_object('failed_count', t.cnt, 'threshold_count', v_s.failed_payment_count_threshold,
      'window_minutes', v_s.failed_payment_window_minutes, 'total_minor', t.total_minor)
  ) order by t.last_at desc), '[]'::jsonb) into v_part
  from (
    with f as (
      select p.id, p.user_id, p.created_at, p.amount_minor,
        count(*) over (partition by p.user_id order by p.created_at
          range between (v_s.failed_payment_window_minutes * interval '1 minute') preceding and current row) as cnt,
        sum(p.amount_minor::bigint) over (partition by p.user_id order by p.created_at
          range between (v_s.failed_payment_window_minutes * interval '1 minute') preceding and current row) as total_minor
      from public.payments p
      where p.status::text in ('failed', 'cancelled')
        and public.finance_in_window(p.created_at, v_from, v_to, v_tz, null, null)
        and public.finance_profile_match(p.user_id, v_f)
        and (v_cur is null or upper(p.currency::text) = upper(v_cur))
        and (v_plat is null or p.platform = v_plat)
        and (v_prov is null or p.provider = v_prov)
    )
    select distinct on (f.user_id) f.user_id, pr.username::text as username, f.created_at as last_at,
      f.cnt::int as cnt, f.total_minor::bigint as total_minor
    from f left join public.profiles pr on pr.id = f.user_id
    where f.cnt >= v_s.failed_payment_count_threshold
    order by f.user_id, f.created_at desc
    limit v_lim
  ) t;
  v_alerts := v_alerts || v_part;

  -- 3) sudden revenue drop (day over day)
  select coalesce(jsonb_agg(jsonb_build_object(
    'alert_type', 'revenue_drop', 'severity', 'critical', 'occurred_at', (t.day::timestamp at time zone v_tz),
    'user_id', null, 'username', null, 'ref_type', 'day', 'ref_id', t.day::text,
    'amount_minor', t.total_minor, 'currency', v_cur, 'coin_amount', null,
    'message', 'Günlük brüt ödeme geliri önceki güne göre %' || t.drop_pct || ' düştü (' || t.prev_minor || ' → ' || t.total_minor || ')',
    'metrics', jsonb_build_object('day_minor', t.total_minor, 'prev_day_minor', t.prev_minor,
      'drop_pct', t.drop_pct, 'threshold_pct', v_s.revenue_drop_pct)
  ) order by t.day desc), '[]'::jsonb) into v_part
  from (
    with d as (select generate_series(v_from - 1, v_to, interval '1 day')::date as day),
    rev as (
      select (coalesce(p.paid_at, p.created_at) at time zone v_tz)::date as day,
        coalesce(sum(p.amount_minor), 0)::bigint as total_minor
      from public.payments p
      where p.status::text = 'paid'
        and (coalesce(p.paid_at, p.created_at) at time zone v_tz)::date between v_from - 1 and v_to
        and public.finance_profile_match(p.user_id, v_f)
        and (v_cur is null or upper(p.currency::text) = upper(v_cur))
        and (v_plat is null or p.platform = v_plat)
        and (v_prov is null or p.provider = v_prov)
      group by 1
    ),
    x as (
      select d.day, coalesce(rev.total_minor, 0) as total_minor,
        lag(coalesce(rev.total_minor, 0)) over (order by d.day) as prev_minor
      from d left join rev on rev.day = d.day
    )
    select x.day, x.total_minor, x.prev_minor,
      round((x.prev_minor - x.total_minor) * 100.0 / x.prev_minor, 2) as drop_pct
    from x
    where x.day >= v_from and x.prev_minor > 0
      and x.total_minor <= x.prev_minor * (1 - v_s.revenue_drop_pct / 100.0)
    order by x.day desc limit v_lim
  ) t;
  v_alerts := v_alerts || v_part;

  -- 4) refund spike
  select coalesce(jsonb_agg(jsonb_build_object(
    'alert_type', 'refund_spike', 'severity', 'critical', 'occurred_at', (t.day::timestamp at time zone v_tz),
    'user_id', null, 'username', null, 'ref_type', 'day', 'ref_id', t.day::text,
    'amount_minor', t.refunds_minor, 'currency', v_cur, 'coin_amount', null,
    'message', 'İade artışı: ' || t.day || ' günü ' || t.cnt || ' iade, toplam ' || t.refunds_minor || ' minor',
    'metrics', jsonb_build_object('refund_count', t.cnt, 'refunds_minor', t.refunds_minor,
      'threshold_minor', v_s.refund_spike_minor, 'threshold_count', v_s.refund_spike_count)
  ) order by t.day desc), '[]'::jsonb) into v_part
  from (
    select (r.created_at at time zone v_tz)::date as day, count(*)::int as cnt,
      coalesce(sum(r.amount_minor), 0)::bigint as refunds_minor
    from public.payment_refunds r
    join public.payments p on p.id = r.payment_id
    where public.finance_in_window(r.created_at, v_from, v_to, v_tz, null, null)
      and public.finance_profile_match(p.user_id, v_f)
      and (v_cur is null or upper(p.currency::text) = upper(v_cur))
      and (v_plat is null or p.platform = v_plat)
      and (v_prov is null or p.provider = v_prov)
    group by 1
    having sum(r.amount_minor) >= v_s.refund_spike_minor or count(*) >= v_s.refund_spike_count
    order by 1 desc limit v_lim
  ) t;
  v_alerts := v_alerts || v_part;

  -- 5) suspicious coin movements (large delta or admin adjustments)
  if v_cur is null or upper(v_cur) = 'USD' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'alert_type', 'suspicious_coin_movement', 'severity', 'warning', 'occurred_at', t.created_at,
      'user_id', t.user_id, 'username', t.username, 'ref_type', 'coin_ledger', 'ref_id', t.id::text,
      'amount_minor', null, 'currency', null, 'coin_amount', t.delta,
      'message', 'Şüpheli coin hareketi: ' || t.entry_type || ' ' || t.delta || ' coin',
      'metrics', jsonb_build_object('entry_type', t.entry_type, 'delta', t.delta, 'threshold_delta', v_s.large_coin_delta,
        'status', t.status, 'idempotency_key', t.idempotency_key)
    ) order by t.created_at desc), '[]'::jsonb) into v_part
    from (
      select cl.id, cl.user_id, pr.username::text as username, cl.created_at, cl.entry_type::text as entry_type,
        cl.delta, cl.status::text as status, cl.idempotency_key
      from public.coin_ledger cl left join public.profiles pr on pr.id = cl.user_id
      where cl.status::text = 'completed'
        and public.finance_in_window(cl.created_at, v_from, v_to, v_tz, null, null)
        and public.finance_profile_match(cl.user_id, v_f)
        and (abs(cl.delta) >= v_s.large_coin_delta or cl.entry_type::text = 'admin_adjustment')
      order by cl.created_at desc limit v_lim
    ) t;
    v_alerts := v_alerts || v_part;

    -- 5b) abnormal transaction velocity per user
    select coalesce(jsonb_agg(jsonb_build_object(
      'alert_type', 'abnormal_coin_velocity', 'severity', 'warning', 'occurred_at', t.last_at,
      'user_id', t.user_id, 'username', t.username, 'ref_type', 'user', 'ref_id', t.user_id::text,
      'amount_minor', null, 'currency', null, 'coin_amount', null,
      'message', 'Olağandışı işlem hızı: ' || v_s.velocity_window_minutes || ' dk içinde ' || t.max_cnt || ' coin hareketi',
      'metrics', jsonb_build_object('max_count_in_window', t.max_cnt, 'threshold_count', v_s.velocity_count,
        'window_minutes', v_s.velocity_window_minutes)
    ) order by t.last_at desc), '[]'::jsonb) into v_part
    from (
      with cl as (
        select cl.user_id, cl.created_at,
          count(*) over (partition by cl.user_id order by cl.created_at
            range between (v_s.velocity_window_minutes * interval '1 minute') preceding and current row) as cnt
        from public.coin_ledger cl
        where cl.status::text = 'completed'
          and public.finance_in_window(cl.created_at, v_from, v_to, v_tz, null, null)
          and public.finance_profile_match(cl.user_id, v_f)
      )
      select cl.user_id, pr.username::text as username, max(cl.created_at) as last_at, max(cl.cnt)::int as max_cnt
      from cl left join public.profiles pr on pr.id = cl.user_id
      where cl.cnt >= v_s.velocity_count
      group by cl.user_id, pr.username
      order by max(cl.cnt) desc limit v_lim
    ) t;
    v_alerts := v_alerts || v_part;
  end if;

  -- 6) call vs coin inconsistency
  select coalesce(jsonb_agg(jsonb_build_object(
    'alert_type', 'call_coin_inconsistency', 'severity', 'warning', 'occurred_at', t.created_at,
    'user_id', t.caller_id, 'username', t.caller_username, 'ref_type', 'call', 'ref_id', t.id::text,
    'amount_minor', null, 'currency', null, 'coin_amount', coalesce(t.charged_coins, 0) - t.ledger_coins,
    'message', case
      when t.charge_id is null then 'Cevaplanan görüşme (süre ' || t.duration_seconds || ' sn) için tahsilat kaydı yok'
      when coalesce(t.charged_coins, 0) = 0 then 'Cevaplanan görüşmede tahsil edilen coin 0'
      else 'Görüşme tahsilatı (' || t.charged_coins || ') ile coin defteri (' || t.ledger_coins || ') uyuşmuyor veya eksik tahsil var'
    end,
    'metrics', jsonb_build_object('duration_seconds', t.duration_seconds, 'charged_coins', t.charged_coins,
      'computed_coins', t.computed_coins, 'shortfall_coins', t.shortfall_coins, 'ledger_coins', t.ledger_coins,
      'call_status', t.call_status, 'billing_status', t.billing_status, 'callee_id', t.callee_id,
      'callee_username', t.callee_username, 'charge_id', t.charge_id)
  ) order by t.created_at desc), '[]'::jsonb) into v_part
  from (
    select c.id, c.caller_id, c.callee_id, pc.username::text as caller_username, pq.username::text as callee_username,
      c.created_at, c.duration_seconds, cc.id::text as charge_id, cc.charged_coins, cc.computed_coins, cc.shortfall_coins,
      coalesce(clp.ledger_coins, 0)::bigint as ledger_coins, c.status::text as call_status, c.billing_status::text as billing_status
    from public.calls c
    left join public.call_charges cc on cc.call_id = c.id
    left join public.profiles pc on pc.id = c.caller_id
    left join public.profiles pq on pq.id = c.callee_id
    left join lateral (
      select sum(-cl.delta)::bigint as ledger_coins
      from public.coin_ledger cl
      where cl.call_charge_id = cc.id and cl.status::text = 'completed' and cl.entry_type::text = 'call_spend' and cl.delta < 0
    ) clp on true
    where c.answered_at is not null and coalesce(c.duration_seconds, 0) > 0
      and public.finance_in_window(c.created_at, v_from, v_to, v_tz, null, null)
      and (public.finance_profile_match(c.caller_id, v_f) or public.finance_profile_match(c.callee_id, v_f))
      and (cc.id is null or coalesce(cc.charged_coins, 0) = 0
           or coalesce(cc.charged_coins, 0) <> coalesce(clp.ledger_coins, 0)
           or coalesce(cc.shortfall_coins, 0) > 0)
    order by c.created_at desc limit v_lim
  ) t;
  v_alerts := v_alerts || v_part;

  -- 7) coin spent on call but call/charge record missing
  if v_cur is null or upper(v_cur) = 'USD' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'alert_type', 'spend_without_call', 'severity', 'warning', 'occurred_at', t.created_at,
      'user_id', t.user_id, 'username', t.username, 'ref_type', 'coin_ledger', 'ref_id', t.id::text,
      'amount_minor', null, 'currency', null, 'coin_amount', t.delta,
      'message', 'Coin harcaması var ancak bağlı görüşme/tahsilat kaydı bulunamadı',
      'metrics', jsonb_build_object('entry_type', t.entry_type, 'call_charge_id', t.call_charge_id, 'call_id_missing', t.call_id_missing)
    ) order by t.created_at desc), '[]'::jsonb) into v_part
    from (
      select cl.id, cl.user_id, pr.username::text as username, cl.created_at, cl.delta, cl.entry_type::text as entry_type,
        cl.call_charge_id::text as call_charge_id, (cc.id is null) as call_id_missing
      from public.coin_ledger cl
      left join public.profiles pr on pr.id = cl.user_id
      left join public.call_charges cc on cc.id = cl.call_charge_id
      where cl.entry_type::text = 'call_spend' and cl.status::text = 'completed'
        and public.finance_in_window(cl.created_at, v_from, v_to, v_tz, null, null)
        and public.finance_profile_match(cl.user_id, v_f)
        and (cl.call_charge_id is null or cc.id is null)
      order by cl.created_at desc limit v_lim
    ) t;
    v_alerts := v_alerts || v_part;
  end if;

  -- 8) payment succeeded but coins not loaded / mismatched
  select coalesce(jsonb_agg(jsonb_build_object(
    'alert_type', case when coalesce(t.credited, 0) = 0 then 'paid_without_coins' else 'coin_credit_mismatch' end,
    'severity', 'critical', 'occurred_at', t.ts,
    'user_id', t.user_id, 'username', t.username, 'ref_type', 'payment', 'ref_id', t.id::text,
    'amount_minor', t.amount_minor, 'currency', t.currency, 'coin_amount', coalesce(t.credited, 0),
    'message', case when coalesce(t.credited, 0) = 0
      then 'Ödeme başarılı ancak coin yüklenmemiş (' || coalesce(t.total_coins, 0) || ' coin bekleniyor)'
      else 'Yüklenen coin (' || t.credited || ') beklenen (' || coalesce(t.total_coins, 0) || ') ile uyuşmuyor' end,
    'metrics', jsonb_build_object('expected_coins', coalesce(t.total_coins, 0), 'credited_coins', coalesce(t.credited, 0),
      'provider', t.provider, 'platform', t.platform, 'status', t.status)
  ) order by t.ts desc), '[]'::jsonb) into v_part
  from (
    select p.id, p.user_id, pr.username::text as username, coalesce(p.paid_at, p.created_at) as ts,
      p.amount_minor::bigint as amount_minor, p.currency::text as currency, p.total_coins,
      p.provider::text as provider, p.platform, p.status::text as status, coalesce(cl.credited, 0)::bigint as credited
    from public.payments p
    left join public.profiles pr on pr.id = p.user_id
    left join lateral (
      select sum(c.delta)::bigint as credited from public.coin_ledger c
      where c.payment_id = p.id and c.entry_type::text = 'purchase' and c.status::text = 'completed'
    ) cl on true
    where p.status::text = 'paid'
      and public.finance_in_window(coalesce(p.paid_at, p.created_at), v_from, v_to, v_tz, null, null)
      and public.finance_profile_match(p.user_id, v_f)
      and (v_cur is null or upper(p.currency::text) = upper(v_cur))
      and (v_plat is null or p.platform = v_plat)
      and (v_prov is null or p.provider = v_prov)
      and coalesce(cl.credited, 0) <> coalesce(p.total_coins, 0)
    order by ts desc limit v_lim
  ) t;
  v_alerts := v_alerts || v_part;

  -- 9) coin purchase credits without a valid payment
  if v_cur is null or upper(v_cur) = 'USD' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'alert_type', 'orphan_coin_credit', 'severity', 'critical', 'occurred_at', t.created_at,
      'user_id', t.user_id, 'username', t.username, 'ref_type', 'coin_ledger', 'ref_id', t.id::text,
      'amount_minor', null, 'currency', null, 'coin_amount', t.delta,
      'message', 'Ödeme kaydı olmayan veya başarısız ödemeye bağlı coin yüklemesi',
      'metrics', jsonb_build_object('payment_id', t.payment_id, 'payment_status', t.payment_status, 'entry_type', t.entry_type)
    ) order by t.created_at desc), '[]'::jsonb) into v_part
    from (
      select cl.id, cl.user_id, pr.username::text as username, cl.created_at, cl.delta, cl.entry_type::text as entry_type,
        cl.payment_id::text as payment_id, coalesce(p.status::text, 'missing') as payment_status
      from public.coin_ledger cl
      left join public.profiles pr on pr.id = cl.user_id
      left join public.payments p on p.id = cl.payment_id
      where cl.entry_type::text = 'purchase' and cl.status::text = 'completed'
        and public.finance_in_window(cl.created_at, v_from, v_to, v_tz, null, null)
        and public.finance_profile_match(cl.user_id, v_f)
        and (cl.payment_id is null or p.id is null
             or p.status::text in ('failed', 'cancelled', 'pending', 'requires_action'))
      order by cl.created_at desc limit v_lim
    ) t;
    v_alerts := v_alerts || v_part;
  end if;

  select coalesce(jsonb_agg(a order by (a->>'occurred_at') desc nulls last), '[]'::jsonb)
  into v_alerts
  from (
    select value as a from jsonb_array_elements(v_alerts) limit v_lim
  ) q;
  v_final := jsonb_array_length(v_alerts);

  return jsonb_build_object(
    'range', jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz, 'generated_at', now()),
    'settings', jsonb_build_object(
      'large_payment_minor', v_s.large_payment_minor,
      'failed_payment_count_threshold', v_s.failed_payment_count_threshold,
      'failed_payment_window_minutes', v_s.failed_payment_window_minutes,
      'revenue_drop_pct', v_s.revenue_drop_pct,
      'refund_spike_minor', v_s.refund_spike_minor,
      'refund_spike_count', v_s.refund_spike_count,
      'large_coin_delta', v_s.large_coin_delta,
      'velocity_count', v_s.velocity_count,
      'velocity_window_minutes', v_s.velocity_window_minutes
    ),
    'alert_count', coalesce(v_final, 0),
    'alerts', v_alerts,
    'definitions', jsonb_build_object(
      'large_payment', 'Tutar büyük ödeme eşiğini aşan başarılı ödeme.',
      'failed_payment_spike', 'Aynı kullanıcıda kısa sürede eşik üstü başarısız/iptal ödeme.',
      'revenue_drop', 'Günlük brüt ödeme gelirinin önceki güne göre eşik üstü düşüşü.',
      'refund_spike', 'Günlük iade tutarı veya adedi eşiği aşması.',
      'suspicious_coin_movement', 'Büyük coin hareketi veya yönetici coin düzeltmesi.',
      'abnormal_coin_velocity', 'Aynı kullanıcıda pencere içinde anormal coin hareketi yoğunluğu.',
      'call_coin_inconsistency', 'Cevaplanan görüşme ile tahsilat/coin defteri uyuşmazlığı.',
      'spend_without_call', 'Görüşme coin harcaması bağlı tahsilat kaydı olmadan bulunmuş.',
      'paid_without_coins', 'Ödeme başarılı ancak beklenen coin yüklenmemiş.',
      'orphan_coin_credit', 'Geçerli ödemeye bağlanmayan coin yüklemesi.'
    )
  );
end;
$$;

revoke all on function public.finance_anomalies(date, date, text, jsonb, integer) from public, anon;
grant execute on function public.finance_anomalies(date, date, text, jsonb, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 15) Provider reconciliation
-- ---------------------------------------------------------------------------
create or replace function public.finance_reconciliation(
  p_from date default null,
  p_to date default null,
  p_timezone text default 'Europe/Istanbul',
  p_filters jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_tz text := public.finance_valid_tz(p_timezone);
  v_today date := (now() at time zone finance_valid_tz(p_timezone))::date;
  v_from date := coalesce(p_from, v_today);
  v_to date;
  v_f jsonb := coalesce(p_filters, '{}'::jsonb);
  v_f_profile jsonb := (coalesce(p_filters, '{}'::jsonb) - 'search' - 'txn_id' - 'status' - 'platform' - 'provider' - 'currency' - 'package_id');
  v_cur text := nullif(trim(coalesce(p_filters->>'currency', '')), '');
  v_plat text := lower(nullif(trim(coalesce(p_filters->>'platform', '')), ''));
  v_prov text := nullif(trim(coalesce(p_filters->>'provider', '')), '');
  v_user_raw text := nullif(trim(coalesce(p_filters->>'user_id', '')), '');
  v_user uuid := public.finance_try_uuid(p_filters->>'user_id');
  v_summary jsonb;
  v_missing jsonb;
  v_mismatch jsonb;
  v_orphans jsonb;
  v_refund_issues jsonb;
  v_failed_credit jsonb;
  v_counts jsonb;
begin
  perform public.admin_require('finance.center.view');
  v_to := greatest(v_from, coalesce(p_to, v_from));
  if v_to - v_from > 3700 then v_from := v_to - 3700; end if;
  if v_user_raw is not null and v_user is null then
    return jsonb_build_object('range', jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz, 'generated_at', now()),
      'provider_summary', '[]'::jsonb, 'missing_coin_credits', '[]'::jsonb, 'mismatched_coin_credits', '[]'::jsonb,
      'orphan_credits', '[]'::jsonb, 'refund_issues', '[]'::jsonb, 'failed_with_credit', '[]'::jsonb, 'counts', jsonb_build_object());
  end if;

  with pays as (
    select p.id, p.user_id, pr.username::text as username, pr.public_id::text as public_id,
      p.provider::text as provider, p.platform, p.currency::text as currency, p.status::text as status,
      p.amount_minor::bigint as amount_minor, p.total_coins, p.base_coins, p.bonus_coins,
      coalesce(p.paid_at, p.created_at) as paid_ts, p.created_at, p.provider_payment_id::text as provider_payment_id,
      fl.fee_minor, fl.fee_source
    from public.payments p
    left join public.profiles pr on pr.id = p.user_id
    cross join lateral public.finance_fee_lookup(p.id, p.provider, p.platform, p.amount_minor, p.currency::text) fl
    where public.finance_in_window(coalesce(p.paid_at, p.created_at), v_from, v_to, v_tz, null, null)
      and public.finance_profile_match(p.user_id, v_f_profile)
      and (v_cur is null or upper(p.currency::text) = upper(v_cur))
      and (v_plat is null or p.platform = v_plat)
      and (v_prov is null or p.provider = v_prov)
  ),
  credits as (
    select cl.payment_id, coalesce(sum(cl.delta), 0)::bigint as credited, count(*)::int as entry_count
    from public.coin_ledger cl
    where cl.entry_type::text = 'purchase' and cl.status::text = 'completed'
    group by cl.payment_id
  ),
  refunds as (
    select r.payment_id, coalesce(sum(r.amount_minor), 0)::bigint as refunds_minor, count(*)::int as refund_count
    from public.payment_refunds r
    group by r.payment_id
  ),
  grouped as (
    select pays.provider, coalesce(pays.platform, 'unknown') as platform, pays.currency,
      count(*) filter (where pays.status = 'paid')::int as paid_count,
      coalesce(sum(pays.amount_minor) filter (where pays.status = 'paid'), 0)::bigint as paid_gross_minor,
      count(*) filter (where pays.status in ('failed', 'cancelled'))::int as failed_count,
      coalesce(sum(pays.amount_minor) filter (where pays.status in ('failed', 'cancelled')), 0)::bigint as failed_minor,
      count(*) filter (where pays.status in ('pending', 'requires_action'))::int as pending_count,
      count(*) filter (where pays.status = 'refunded')::int as refunded_payment_count,
      coalesce(sum(refunds.refunds_minor), 0)::bigint as refunds_minor,
      coalesce(sum(refunds.refund_count), 0)::int as refund_count,
      coalesce(sum(pays.fee_minor) filter (where pays.status = 'paid' and pays.fee_source in ('actual', 'manual')), 0)::bigint as fees_known_minor,
      coalesce(sum(pays.fee_minor) filter (where pays.status = 'paid' and pays.fee_source = 'schedule'), 0)::bigint as fees_estimated_minor,
      count(*) filter (where pays.status = 'paid' and pays.fee_source = 'missing')::int as fees_missing_count,
      coalesce(sum(pays.total_coins) filter (where pays.status = 'paid'), 0)::bigint as expected_coins,
      coalesce(sum(credits.credited) filter (where pays.status = 'paid'), 0)::bigint as credited_coins,
      count(*) filter (where pays.status = 'paid' and coalesce(credits.credited, 0) = 0)::int as missing_coin_count,
      count(*) filter (where pays.status = 'paid' and coalesce(credits.credited, 0) <> 0 and coalesce(credits.credited, 0) <> coalesce(pays.total_coins, 0))::int as mismatch_coin_count
    from pays
    left join credits on credits.payment_id = pays.id
    left join refunds on refunds.payment_id = pays.id
    group by pays.provider, coalesce(pays.platform, 'unknown'), pays.currency
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'provider', g.provider, 'platform', g.platform, 'currency', g.currency,
    'paid_count', g.paid_count, 'paid_gross_minor', g.paid_gross_minor,
    'failed_count', g.failed_count, 'failed_minor', g.failed_minor,
    'pending_count', g.pending_count, 'refunded_payment_count', g.refunded_payment_count,
    'refunds_minor', g.refunds_minor, 'refund_count', g.refund_count,
    'fees_known_minor', g.fees_known_minor, 'fees_estimated_minor', g.fees_estimated_minor,
    'fees_missing_count', g.fees_missing_count,
    'expected_coins', g.expected_coins, 'credited_coins', g.credited_coins,
    'coin_diff', g.credited_coins - g.expected_coins,
    'missing_coin_count', g.missing_coin_count, 'mismatch_coin_count', g.mismatch_coin_count,
    'reconciled', (g.missing_coin_count = 0 and g.mismatch_coin_count = 0)
  ) order by g.provider, g.platform, g.currency), '[]'::jsonb) into v_summary
  from grouped g;

  select coalesce(jsonb_agg(x.obj order by x.sort_at desc), '[]'::jsonb) into v_missing
  from (
    select jsonb_build_object(
      'payment_id', p.id, 'user_id', p.user_id, 'username', pr.username::text,
      'provider', p.provider::text, 'platform', p.platform, 'status', p.status::text,
      'amount_minor', p.amount_minor::bigint, 'currency', p.currency::text,
      'total_coins', p.total_coins, 'credited_coins', coalesce(c.credited, 0)::bigint,
      'provider_payment_id', p.provider_payment_id::text, 'paid_at', p.paid_at
    ) as obj,
    coalesce(p.paid_at, p.created_at) as sort_at
    from public.payments p
    left join public.profiles pr on pr.id = p.user_id
    left join lateral (
      select coalesce(sum(c2.delta), 0)::bigint as credited from public.coin_ledger c2
      where c2.payment_id = p.id and c2.entry_type::text = 'purchase' and c2.status::text = 'completed'
    ) c on true
    where p.status::text = 'paid'
      and public.finance_in_window(coalesce(p.paid_at, p.created_at), v_from, v_to, v_tz, null, null)
      and public.finance_profile_match(p.user_id, v_f_profile)
      and (v_cur is null or upper(p.currency::text) = upper(v_cur))
      and (v_plat is null or p.platform = v_plat)
      and (v_prov is null or p.provider = v_prov)
      and coalesce(c.credited, 0) = 0
    order by coalesce(p.paid_at, p.created_at) desc
    limit 100
  ) x;

  select coalesce(jsonb_agg(x.obj order by x.sort_at desc), '[]'::jsonb) into v_mismatch
  from (
    select jsonb_build_object(
      'payment_id', p.id, 'user_id', p.user_id, 'username', pr.username::text,
      'provider', p.provider::text, 'platform', p.platform, 'status', p.status::text,
      'amount_minor', p.amount_minor::bigint, 'currency', p.currency::text,
      'total_coins', p.total_coins, 'credited_coins', coalesce(c.credited, 0)::bigint,
      'coin_diff', coalesce(c.credited, 0) - coalesce(p.total_coins, 0),
      'provider_payment_id', p.provider_payment_id::text, 'paid_at', p.paid_at
    ) as obj,
    coalesce(p.paid_at, p.created_at) as sort_at
    from public.payments p
    left join public.profiles pr on pr.id = p.user_id
    left join lateral (
      select coalesce(sum(c2.delta), 0)::bigint as credited from public.coin_ledger c2
      where c2.payment_id = p.id and c2.entry_type::text = 'purchase' and c2.status::text = 'completed'
    ) c on true
    where p.status::text = 'paid'
      and public.finance_in_window(coalesce(p.paid_at, p.created_at), v_from, v_to, v_tz, null, null)
      and public.finance_profile_match(p.user_id, v_f_profile)
      and (v_cur is null or upper(p.currency::text) = upper(v_cur))
      and (v_plat is null or p.platform = v_plat)
      and (v_prov is null or p.provider = v_prov)
      and coalesce(c.credited, 0) > 0 and coalesce(c.credited, 0) <> coalesce(p.total_coins, 0)
    order by coalesce(p.paid_at, p.created_at) desc
    limit 100
  ) x;

  select coalesce(jsonb_agg(x.obj order by x.sort_at desc), '[]'::jsonb) into v_orphans
  from (
    select jsonb_build_object(
      'ledger_id', cl.id, 'user_id', cl.user_id, 'username', pr.username::text, 'delta', cl.delta,
      'payment_id', cl.payment_id, 'payment_status', coalesce(p.status::text, 'missing'),
      'entry_type', cl.entry_type::text, 'status', cl.status::text, 'created_at', cl.created_at,
      'idempotency_key', cl.idempotency_key
    ) as obj,
    cl.created_at as sort_at
    from public.coin_ledger cl
    left join public.profiles pr on pr.id = cl.user_id
    left join public.payments p on p.id = cl.payment_id
    where cl.entry_type::text = 'purchase' and cl.status::text = 'completed'
      and public.finance_in_window(cl.created_at, v_from, v_to, v_tz, null, null)
      and public.finance_profile_match(cl.user_id, v_f_profile)
      and (cl.payment_id is null or p.id is null
           or p.status::text in ('failed', 'cancelled', 'pending', 'requires_action'))
    order by cl.created_at desc
    limit 100
  ) x;

  select coalesce(jsonb_agg(jsonb_build_object(
    'issue_type', x.issue_type, 'refund_id', x.refund_id, 'payment_id', x.payment_id,
    'user_id', x.user_id, 'username', x.username, 'amount_minor', x.amount_minor, 'currency', x.currency,
    'payment_status', x.payment_status, 'created_at', x.created_at, 'provider_refund_id', x.provider_refund_id
  ) order by x.created_at desc), '[]'::jsonb) into v_refund_issues
  from (
    -- refunds recorded but payment status is not refunded
    select 'refund_without_refunded_payment'::text as issue_type, r.id as refund_id, p.id as payment_id,
      p.user_id, pr.username::text as username, r.amount_minor::bigint as amount_minor, p.currency::text as currency,
      p.status::text as payment_status, r.created_at, r.provider_refund_id::text as provider_refund_id
    from public.payment_refunds r
    join public.payments p on p.id = r.payment_id
    left join public.profiles pr on pr.id = p.user_id
    where public.finance_in_window(r.created_at, v_from, v_to, v_tz, null, null)
      and public.finance_profile_match(p.user_id, v_f_profile)
      and (v_cur is null or upper(p.currency::text) = upper(v_cur))
      and (v_plat is null or p.platform = v_plat)
      and (v_prov is null or p.provider = v_prov)
      and p.status::text <> 'refunded'
    union all
    -- payment marked refunded but no refund row exists
    select 'refunded_payment_without_refund_row'::text, null::uuid, p.id, p.user_id, pr.username::text,
      p.amount_minor::bigint, p.currency::text, p.status::text, coalesce(p.refunded_at, p.updated_at, p.created_at),
      p.provider_payment_id::text
    from public.payments p
    left join public.profiles pr on pr.id = p.user_id
    where p.status::text = 'refunded'
      and public.finance_in_window(coalesce(p.paid_at, p.created_at), v_from, v_to, v_tz, null, null)
      and public.finance_profile_match(p.user_id, v_f_profile)
      and (v_cur is null or upper(p.currency::text) = upper(v_cur))
      and (v_plat is null or p.platform = v_plat)
      and (v_prov is null or p.provider = v_prov)
      and not exists (select 1 from public.payment_refunds r where r.payment_id = p.id)
  ) x
  limit 100;

  select coalesce(jsonb_agg(x.obj order by x.sort_at desc), '[]'::jsonb) into v_failed_credit
  from (
    select jsonb_build_object(
      'payment_id', p.id, 'user_id', p.user_id, 'username', pr.username::text, 'status', p.status::text,
      'amount_minor', p.amount_minor::bigint, 'currency', p.currency::text, 'credited_coins', c.credited,
      'provider', p.provider::text, 'platform', p.platform, 'created_at', p.created_at, 'failure_code', p.failure_code
    ) as obj,
    p.created_at as sort_at
    from public.payments p
    left join public.profiles pr on pr.id = p.user_id
    cross join lateral (
      select coalesce(sum(c2.delta), 0)::bigint as credited from public.coin_ledger c2
      where c2.payment_id = p.id and c2.entry_type::text = 'purchase' and c2.status::text = 'completed'
    ) c
    where p.status::text in ('failed', 'cancelled')
      and public.finance_in_window(coalesce(p.paid_at, p.created_at), v_from, v_to, v_tz, null, null)
      and public.finance_profile_match(p.user_id, v_f_profile)
      and (v_cur is null or upper(p.currency::text) = upper(v_cur))
      and (v_plat is null or p.platform = v_plat)
      and (v_prov is null or p.provider = v_prov)
      and c.credited > 0
    order by p.created_at desc
    limit 100
  ) x;

  v_counts := jsonb_build_object(
    'provider_groups', jsonb_array_length(v_summary),
    'missing_coin_credits', jsonb_array_length(v_missing),
    'mismatched_coin_credits', jsonb_array_length(v_mismatch),
    'orphan_credits', jsonb_array_length(v_orphans),
    'refund_issues', jsonb_array_length(v_refund_issues),
    'failed_with_credit', jsonb_array_length(v_failed_credit),
    'is_clean', (jsonb_array_length(v_missing) = 0 and jsonb_array_length(v_mismatch) = 0
      and jsonb_array_length(v_orphans) = 0 and jsonb_array_length(v_refund_issues) = 0
      and jsonb_array_length(v_failed_credit) = 0)
  );

  return jsonb_build_object(
    'range', jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz, 'generated_at', now()),
    'provider_summary', v_summary,
    'missing_coin_credits', v_missing,
    'mismatched_coin_credits', v_mismatch,
    'orphan_credits', v_orphans,
    'refund_issues', v_refund_issues,
    'failed_with_credit', v_failed_credit,
    'counts', v_counts,
    'note', 'Sağlayıcı kayıtları ödeme tablosundaki gerçek sağlayıcı sonuçlarıdır; banka/mağaza ekstresi içe aktarımı yoktur. Karşılaştırma sağlayıcı ödeme durumu ile dahili coin yükleme ve iade kayıtları arasındadır.'
  );
end;
$$;

revoke all on function public.finance_reconciliation(date, date, text, jsonb) from public, anon;
grant execute on function public.finance_reconciliation(date, date, text, jsonb) to authenticated;


-- ---------------------------------------------------------------------------
-- 16) Fee schedules & actual fee entries
-- ---------------------------------------------------------------------------
create or replace function public.finance_list_fee_schedules()
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_result jsonb;
begin
  perform public.admin_require('finance.center.view');
  select jsonb_build_object(
    'fee_schedules', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'provider', f.provider, 'platform', f.platform, 'currency', f.currency,
        'fee_bps', f.fee_bps, 'fixed_fee_minor', f.fixed_fee_minor, 'active', f.active,
        'note', f.note, 'updated_by', f.updated_by, 'updated_at', f.updated_at
      ) order by f.provider, f.platform, f.currency) from public.payment_fee_schedules f
    ), '[]'::jsonb),
    'recent_entries', coalesce((
      select jsonb_agg(to_jsonb(x)) from (
        select e.id, e.payment_id, e.provider, e.platform, e.fee_minor, e.fee_bps, e.fixed_fee_minor,
          e.currency, e.source, e.note, e.recorded_by, e.created_at,
          p.amount_minor as payment_amount_minor, p.status::text as payment_status,
          p.currency::text as payment_currency, p.platform as payment_platform, pr.username::text as username
        from public.payment_fee_entries e
        join public.payments p on p.id = e.payment_id
        left join public.profiles pr on pr.id = p.user_id
        order by e.created_at desc limit 50
      ) x
    ), '[]'::jsonb),
    'providers', coalesce((
      select jsonb_agg(jsonb_build_object('provider', x.provider, 'platform', x.platform, 'currency', x.currency, 'count', x.cnt) order by x.cnt desc)
      from (
        select p.provider::text as provider, coalesce(p.platform, 'unknown') as platform,
          p.currency::text as currency, count(*)::int as cnt
        from public.payments p group by 1, 2, 3
      ) x
    ), '[]'::jsonb),
    'settings', (select to_jsonb(s) from public.finance_settings s order by s.id limit 1),
    'note', 'Maliyet kaydı (payment_fee_entries) gerçek kesinti tutarıdır ve değiştirilemez. Şema (finance_fee_schedules) yalnızca tahmini maliyet hesaplar; tahmini tutarlar gerçekleşmiş net kazanç olarak gösterilmez. Gerçek kesinti kaydı varsa şema yerine geçer.'
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.finance_list_fee_schedules() from public, anon;
grant execute on function public.finance_list_fee_schedules() to authenticated;

create or replace function public.finance_save_fee_schedule(
  p_provider text,
  p_platform text,
  p_currency text default 'USD',
  p_fee_bps integer default 0,
  p_fixed_fee_minor bigint default 0,
  p_active boolean default true,
  p_note text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_provider text := lower(nullif(trim(coalesce(p_provider, '')), ''));
  v_platform text := lower(nullif(trim(coalesce(p_platform, '')), ''));
  v_currency text := upper(nullif(trim(coalesce(p_currency, '')), ''));
  v_bps int := coalesce(p_fee_bps, 0);
  v_fixed bigint := coalesce(p_fixed_fee_minor, 0);
  v_before jsonb;
  v_row public.payment_fee_schedules;
  v_actor record;
begin
  perform public.admin_require('finance.center.manage');
  if v_provider is null then raise exception 'provider_required'; end if;
  if v_platform is null or v_platform not in ('ios', 'android', 'web') then raise exception 'invalid_platform'; end if;
  if v_bps < 0 or v_bps > 10000 then raise exception 'invalid_fee_bps'; end if;
  if v_fixed < 0 then raise exception 'invalid_fixed_fee_minor'; end if;
  v_currency := coalesce(v_currency, 'USD');
  if length(v_currency) <> 3 then raise exception 'invalid_currency'; end if;

  select to_jsonb(f) into v_before from public.payment_fee_schedules f
  where f.provider = v_provider and f.platform = v_platform and f.currency = v_currency;

  insert into public.payment_fee_schedules (provider, platform, currency, fee_bps, fixed_fee_minor, active, note, updated_by)
  values (v_provider, v_platform, v_currency, v_bps, v_fixed, coalesce(p_active, true), p_note, (select auth.uid()))
  on conflict (provider, platform, currency) do update
    set fee_bps = excluded.fee_bps, fixed_fee_minor = excluded.fixed_fee_minor,
        active = excluded.active, note = excluded.note, updated_by = excluded.updated_by, updated_at = now()
  returning * into v_row;

  select * into v_actor from public.finance_actor();
  insert into public.finance_audit_log (actor_id, action, entity, entity_id, details)
  values (v_actor.actor_id, 'save_fee_schedule', 'finance_fee_schedules', v_row.id,
    jsonb_build_object('provider', v_row.provider, 'platform', v_row.platform, 'currency', v_row.currency,
      'fee_bps', v_row.fee_bps, 'fixed_fee_minor', v_row.fixed_fee_minor, 'active', v_row.active,
      'before', v_before, 'after', to_jsonb(v_row),
      'actor_role', v_actor.actor_role, 'actor_name', v_actor.actor_name));
  perform public.finance_admin_audit('finance.save_fee_schedule', 'finance_fee_schedules', v_row.id::text, v_before, to_jsonb(v_row), p_note);

  return jsonb_build_object('schedule', to_jsonb(v_row));
end;
$$;
revoke all on function public.finance_save_fee_schedule(text, text, text, integer, bigint, boolean, text) from public, anon;
grant execute on function public.finance_save_fee_schedule(text, text, text, integer, bigint, boolean, text) to authenticated;

create or replace function public.finance_delete_fee_schedule(p_id uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_before jsonb;
  v_actor record;
begin
  perform public.admin_require('finance.center.manage');
  if p_id is null then raise exception 'invalid_schedule'; end if;
  select to_jsonb(f) into v_before from public.payment_fee_schedules f where f.id = p_id;
  if v_before is null then raise exception 'fee_schedule_not_found'; end if;
  delete from public.payment_fee_schedules where id = p_id;
  select * into v_actor from public.finance_actor();
  insert into public.finance_audit_log (actor_id, action, entity, entity_id, details)
  values (v_actor.actor_id, 'delete_fee_schedule', 'finance_fee_schedules', p_id,
    jsonb_build_object('before', v_before, 'actor_role', v_actor.actor_role, 'actor_name', v_actor.actor_name));
  perform public.finance_admin_audit('finance.delete_fee_schedule', 'finance_fee_schedules', p_id::text, v_before, null, null);
  return jsonb_build_object('deleted', true, 'id', p_id);
end;
$$;
revoke all on function public.finance_delete_fee_schedule(uuid) from public, anon;
grant execute on function public.finance_delete_fee_schedule(uuid) to authenticated;

create or replace function public.finance_record_payment_fee(
  p_payment_id uuid,
  p_fee_minor bigint,
  p_note text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_pay public.payments;
  v_row public.payment_fee_entries;
  v_actor record;
begin
  perform public.admin_require('finance.center.manage');
  if p_payment_id is null then raise exception 'invalid_payment'; end if;
  if p_fee_minor is null or p_fee_minor < 0 or p_fee_minor > 1000000000 then raise exception 'invalid_fee_minor'; end if;
  select * into v_pay from public.payments where id = p_payment_id;
  if not found then raise exception 'payment_not_found'; end if;
  if v_pay.status::text not in ('paid', 'refunded') then raise exception 'payment_not_paid'; end if;
  if exists (select 1 from public.payment_fee_entries where payment_id = p_payment_id) then
    raise exception 'fee_already_recorded';
  end if;
  insert into public.payment_fee_entries (payment_id, provider, platform, fee_minor, currency, source, note, recorded_by)
  values (p_payment_id, v_pay.provider, v_pay.platform, p_fee_minor,
    coalesce(v_pay.currency::text, 'USD'), 'actual', p_note, (select auth.uid()))
  returning * into v_row;

  select * into v_actor from public.finance_actor();
  insert into public.finance_audit_log (actor_id, action, entity, entity_id, details)
  values (v_actor.actor_id, 'record_payment_fee', 'payment_fee_entries', v_row.id,
    jsonb_build_object('payment_id', p_payment_id, 'fee_minor', p_fee_minor, 'currency', v_row.currency,
      'provider', v_row.provider, 'platform', v_row.platform, 'note', p_note,
      'actor_role', v_actor.actor_role, 'actor_name', v_actor.actor_name));
  perform public.finance_admin_audit('finance.record_payment_fee', 'payment_fee_entries', p_payment_id::text, null,
    jsonb_build_object('payment_id', p_payment_id, 'fee_minor', p_fee_minor, 'currency', v_row.currency), p_note);

  return jsonb_build_object('fee_entry', to_jsonb(v_row));
end;
$$;
revoke all on function public.finance_record_payment_fee(uuid, bigint, text) from public, anon;
grant execute on function public.finance_record_payment_fee(uuid, bigint, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 17) Alert settings
-- ---------------------------------------------------------------------------
create or replace function public.finance_get_alert_settings()
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.admin_require('finance.center.view');
  return jsonb_build_object('settings', (select to_jsonb(s) from public.finance_alert_settings s where s.id = 1));
end;
$$;
revoke all on function public.finance_get_alert_settings() from public, anon;
grant execute on function public.finance_get_alert_settings() to authenticated;

create or replace function public.finance_set_alert_settings(p_settings jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_before jsonb;
  v_new public.finance_alert_settings;
  v_actor record;
  v_i int;
  v_key text;
  v_val numeric;
begin
  perform public.admin_require('finance.center.manage');
  if p_settings is null or jsonb_typeof(p_settings) <> 'object' then raise exception 'invalid_settings'; end if;
  v_before := (select to_jsonb(s) from public.finance_alert_settings s where s.id = 1);
  select * into v_new from public.finance_alert_settings where id = 1;
  if not found then raise exception 'alert_settings_missing'; end if;

  foreach v_key in array array['large_payment_minor', 'failed_payment_count_threshold', 'failed_payment_window_minutes',
      'revenue_drop_pct', 'refund_spike_minor', 'refund_spike_count', 'large_coin_delta',
      'velocity_count', 'velocity_window_minutes'] loop
    if p_settings ? v_key then
      if jsonb_typeof(p_settings->v_key) = 'null' then continue; end if;
      begin
        v_val := (p_settings->>v_key)::numeric;
      exception when others then
        raise exception 'invalid_setting_value:%', v_key;
      end;
      if v_val < 0 then raise exception 'invalid_setting_value:%', v_key; end if;
      if v_key = 'revenue_drop_pct' and v_val > 100 then raise exception 'invalid_setting_value:%', v_key; end if;
      v_new := jsonb_populate_record(v_new, jsonb_build_object(v_key, v_val));
    end if;
  end loop;

  update public.finance_alert_settings set
    large_payment_minor = v_new.large_payment_minor,
    failed_payment_count_threshold = v_new.failed_payment_count_threshold,
    failed_payment_window_minutes = v_new.failed_payment_window_minutes,
    revenue_drop_pct = v_new.revenue_drop_pct,
    refund_spike_minor = v_new.refund_spike_minor,
    refund_spike_count = v_new.refund_spike_count,
    large_coin_delta = v_new.large_coin_delta,
    velocity_count = v_new.velocity_count,
    velocity_window_minutes = v_new.velocity_window_minutes,
    updated_by = (select auth.uid()),
    updated_at = now()
  where id = 1
  returning * into v_new;

  select * into v_actor from public.finance_actor();
  insert into public.finance_audit_log (actor_id, action, entity, entity_id, details)
  values (v_actor.actor_id, 'set_alert_settings', 'finance_alert_settings', null,
    jsonb_build_object('before', v_before, 'after', to_jsonb(v_new),
      'actor_role', v_actor.actor_role, 'actor_name', v_actor.actor_name));
  perform public.finance_admin_audit('finance.set_alert_settings', 'finance_alert_settings', '1', v_before, to_jsonb(v_new), null);
  return jsonb_build_object('settings', to_jsonb(v_new));
end;
$$;
revoke all on function public.finance_set_alert_settings(jsonb) from public, anon;
grant execute on function public.finance_set_alert_settings(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 18) Daily automatic financial closure
-- ---------------------------------------------------------------------------
create or replace function public.finance_compute_daily_closure_internal(
  p_date date, p_tz text, p_closed_by uuid
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_tz text := public.finance_valid_tz(coalesce(nullif(trim(coalesce(p_tz, '')), ''),
    (select reporting_timezone from public.finance_settings order by id limit 1), 'Europe/Istanbul'));
  v_m jsonb;
  v_existing jsonb;
  v_currency text;
  v_other_coin_rev bigint;
  v_gift bigint;
  v_frame bigint;
  v_photo bigint;
  v_other bigint;
  v_closure jsonb;
begin
  if p_date is null then raise exception 'closure_date_required'; end if;
  select to_jsonb(c) into v_existing from public.finance_daily_closures c where c.summary_date = p_date;
  if v_existing is not null then
    return jsonb_build_object('already_closed', true, 'closure', v_existing);
  end if;

  v_m := public.finance_revenue_metrics(p_date, p_date, v_tz, null, null, '{}'::jsonb);
  v_gift := coalesce((v_m->>'gift_value_minor')::bigint, 0);
  v_frame := coalesce((v_m->>'frame_value_minor')::bigint, 0);
  v_photo := coalesce((v_m->>'private_photo_commission_value_minor')::bigint, 0);
  v_other := coalesce((v_m->>'other_coin_revenue_minor')::bigint, 0);
  v_other_coin_rev := v_gift + v_frame + v_photo + v_other;

  select case
      when count(distinct p.currency::text) = 1 then min(p.currency::text)
      when count(distinct p.currency::text) > 1 then 'MIXED'
      else 'USD' end
  into v_currency
  from public.payments p
  where p.status::text = 'paid'
    and (coalesce(p.paid_at, p.created_at) at time zone v_tz)::date = p_date;

  insert into public.finance_daily_closures (
    summary_date, timezone, currency, gross_payments_minor, refunds_minor, fees_known_minor,
    fees_estimated_minor, fees_missing_count, net_payment_revenue_minor, call_commission_minor,
    call_gross_minor, creator_earnings_minor, agency_commission_minor, other_coin_revenue_minor,
    platform_coin_revenue_minor, platform_net_earnings_minor, coins_purchased, coins_bonus,
    coins_spent, payment_count, refund_count, call_count, active_paying_users, tx_count,
    breakdown, closed_by
  )
  values (
    p_date, v_tz, v_currency,
    coalesce((v_m->>'gross_payments_minor')::bigint, 0),
    coalesce((v_m->>'refunds_minor')::bigint, 0),
    coalesce((v_m->>'fees_known_minor')::bigint, 0),
    coalesce((v_m->>'fees_estimated_minor')::bigint, 0),
    coalesce((v_m->>'fees_missing_count')::int, 0),
    nullif(v_m->>'net_payment_revenue_minor', '')::bigint,
    coalesce((v_m->>'call_commission_minor')::bigint, 0),
    coalesce((v_m->>'call_gross_minor')::bigint, 0),
    coalesce((v_m->>'creator_net_earnings_minor')::bigint, 0),
    coalesce((v_m->>'agency_commission_minor')::bigint, 0),
    v_other_coin_rev,
    coalesce((v_m->>'platform_coin_revenue_minor')::bigint, 0),
    nullif(v_m->>'platform_net_earnings_minor', '')::bigint,
    coalesce((v_m->>'coins_purchased')::bigint, 0),
    coalesce((v_m->>'coins_bonus')::bigint, 0),
    coalesce((v_m->>'coins_spent')::bigint, 0),
    coalesce((v_m->>'paid_payment_count')::int, 0),
    coalesce((v_m->>'refund_count')::int, 0),
    coalesce((v_m->>'call_commission_count')::int, 0),
    coalesce((v_m->>'active_paying_users')::int, 0),
    coalesce((v_m->>'tx_count')::int, 0),
    jsonb_build_object('metrics', v_m, 'source', 'finance_revenue_metrics', 'immutable', true),
    p_closed_by
  )
  on conflict (summary_date) do nothing;

  select to_jsonb(c) into v_closure from public.finance_daily_closures c where c.summary_date = p_date;
  return jsonb_build_object('already_closed', false, 'closure', v_closure);
end;
$$;
revoke all on function public.finance_compute_daily_closure_internal(date, text, uuid) from public, anon, authenticated;

create or replace function public.finance_run_daily_closure(
  p_date date default null,
  p_timezone text default null
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_tz text := public.finance_valid_tz(coalesce(nullif(trim(coalesce(p_timezone, '')), ''),
    (select reporting_timezone from public.finance_settings order by id limit 1), 'Europe/Istanbul'));
  v_today date := (now() at time zone v_tz)::date;
  v_date date := coalesce(p_date, v_today - 1);
  v_result jsonb;
  v_actor record;
begin
  perform public.admin_require('finance.center.manage');
  if v_date > v_today then raise exception 'closure_date_in_future'; end if;
  if v_date < date '2020-01-01' then raise exception 'closure_date_too_old'; end if;

  v_result := public.finance_compute_daily_closure_internal(v_date, v_tz, (select auth.uid()));
  select * into v_actor from public.finance_actor();
  insert into public.finance_audit_log (actor_id, action, entity, entity_id, details)
  values (v_actor.actor_id, 'run_daily_closure', 'finance_daily_closures', null,
    jsonb_build_object('summary_date', v_date, 'timezone', v_tz, 'already_closed', v_result->>'already_closed',
      'actor_role', v_actor.actor_role, 'actor_name', v_actor.actor_name));
  return jsonb_build_object('summary_date', v_date, 'timezone', v_tz, 'already_closed', v_result->>'already_closed',
    'closure', v_result->'closure');
end;
$$;
revoke all on function public.finance_run_daily_closure(date, text) from public, anon;
grant execute on function public.finance_run_daily_closure(date, text) to authenticated;

create or replace function public.finance_cron_daily_closure()
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_tz text;
  v_today date;
  v_date date;
begin
  select coalesce(nullif(trim(reporting_timezone), ''), 'Europe/Istanbul') into v_tz
  from public.finance_settings order by id limit 1;
  v_tz := public.finance_valid_tz(coalesce(v_tz, 'Europe/Istanbul'));
  v_today := (now() at time zone v_tz)::date;
  v_date := v_today - 1;
  return public.finance_compute_daily_closure_internal(v_date, v_tz, null);
end;
$$;
revoke all on function public.finance_cron_daily_closure() from public, anon, authenticated;

create or replace function public.finance_ensure_daily_closures(p_days integer default 90)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_tz text := public.finance_valid_tz(coalesce(
    (select reporting_timezone from public.finance_settings order by id limit 1), 'Europe/Istanbul'));
  v_today date := (now() at time zone v_tz)::date;
  v_days int := greatest(1, least(coalesce(p_days, 90), 365));
  v_d date;
  v_created int := 0;
  v_skipped int := 0;
  v_res jsonb;
  v_actor record;
begin
  perform public.admin_require('finance.center.manage');
  for v_d in select generate_series(v_today - v_days, v_today - 1, interval '1 day')::date loop
    if exists (select 1 from public.finance_daily_closures c where c.summary_date = v_d) then
      v_skipped := v_skipped + 1;
    else
      v_res := public.finance_compute_daily_closure_internal(v_d, v_tz, (select auth.uid()));
      if coalesce((v_res->>'already_closed')::boolean, false) then
        v_skipped := v_skipped + 1;
      else
        v_created := v_created + 1;
      end if;
    end if;
  end loop;
  select * into v_actor from public.finance_actor();
  insert into public.finance_audit_log (actor_id, action, entity, entity_id, details)
  values (v_actor.actor_id, 'ensure_daily_closures', 'finance_daily_closures', null,
    jsonb_build_object('days', v_days, 'created', v_created, 'skipped', v_skipped, 'timezone', v_tz,
      'actor_role', v_actor.actor_role, 'actor_name', v_actor.actor_name));
  return jsonb_build_object('timezone', v_tz, 'days', v_days, 'created', v_created, 'skipped', v_skipped,
    'from_date', v_today - v_days, 'to_date', v_today - 1);
end;
$$;
revoke all on function public.finance_ensure_daily_closures(integer) from public, anon;
grant execute on function public.finance_ensure_daily_closures(integer) to authenticated;

create or replace function public.finance_daily_closures_list(
  p_from date default null,
  p_to date default null,
  p_limit integer default 100,
  p_offset integer default 0
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_tz text := public.finance_valid_tz(coalesce(
    (select reporting_timezone from public.finance_settings order by id limit 1), 'Europe/Istanbul'));
  v_today date := (now() at time zone finance_valid_tz(coalesce(
    (select reporting_timezone from public.finance_settings order by id limit 1), 'Europe/Istanbul')))::date;
  v_from date := coalesce(p_from, v_today - 30);
  v_to date := greatest(v_from, coalesce(p_to, v_today));
  v_lim int := greatest(1, least(coalesce(p_limit, 100), 400));
  v_off int := greatest(coalesce(p_offset, 0), 0);
  v_result jsonb;
begin
  perform public.admin_require('finance.center.view');
  with base as (
    select * from public.finance_daily_closures c where c.summary_date between v_from and v_to
  ),
  paged as (
    select b.*, row_number() over () as rn
    from (select * from base order by summary_date desc limit v_lim offset v_off) b
  )
  select jsonb_build_object(
    'range', jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz, 'generated_at', now()),
    'rows', coalesce((select jsonb_agg(to_jsonb(p) - 'rn' order by p.rn) from paged p), '[]'::jsonb),
    'total_count', (select count(*) from base),
    'totals', (select jsonb_build_object(
      'days', count(*),
      'gross_payments_minor', coalesce(sum(gross_payments_minor), 0),
      'refunds_minor', coalesce(sum(refunds_minor), 0),
      'fees_known_minor', coalesce(sum(fees_known_minor), 0),
      'fees_estimated_minor', coalesce(sum(fees_estimated_minor), 0),
      'fees_missing_count', coalesce(sum(fees_missing_count), 0),
      'net_payment_revenue_minor', coalesce(sum(net_payment_revenue_minor), 0),
      'call_commission_minor', coalesce(sum(call_commission_minor), 0),
      'agency_commission_minor', coalesce(sum(agency_commission_minor), 0),
      'other_coin_revenue_minor', coalesce(sum(other_coin_revenue_minor), 0),
      'platform_coin_revenue_minor', coalesce(sum(platform_coin_revenue_minor), 0),
      'platform_net_earnings_minor', coalesce(sum(platform_net_earnings_minor), 0),
      'coins_purchased', coalesce(sum(coins_purchased), 0),
      'coins_bonus', coalesce(sum(coins_bonus), 0),
      'coins_spent', coalesce(sum(coins_spent), 0),
      'active_paying_users', coalesce(sum(active_paying_users), 0)
    ) from base),
    'cron_job', coalesce((select jsonb_agg(jsonb_build_object('jobname', j.jobname, 'schedule', j.schedule, 'active', j.active) )
      from cron.job j where j.jobname = 'finance_daily_closure'), '[]'::jsonb),
    'reporting_timezone', v_tz,
    'notes', jsonb_build_object(
      'immutable', 'Kapanmış günlük raporlar değiştirilemez/silinemez. Sonradan gelen iadeler veya düzeltmeler ayrı hareket olarak gerçekleştiği günün raporuna yansır.',
      'net_status', 'Fees_missing_count > 0 ise net_payment_revenue_minor ve platform_net_earnings_minor null kalır (eksik maliyet bilgisi); estimated değerler breakdown alanındaki metriklerdedir.'
    )
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.finance_daily_closures_list(date, date, integer, integer) from public, anon;
grant execute on function public.finance_daily_closures_list(date, date, integer, integer) to authenticated;

do $$
declare
  v_job bigint;
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    select jobid into v_job from cron.job where jobname = 'finance_daily_closure' limit 1;
    if v_job is not null then
      perform cron.unschedule(v_job);
    end if;
    perform cron.schedule('finance_daily_closure', '5 * * * *', 'select public.finance_cron_daily_closure();');
  end if;
exception when others then
  raise warning 'finance cron schedule skipped: %', sqlerrm;
end;
$$;

-- ---------------------------------------------------------------------------
-- 19) Report archive + audit trail + action logging
-- ---------------------------------------------------------------------------
create or replace function public.finance_save_report(
  p_report_kind text,
  p_title text,
  p_format text,
  p_from_date date,
  p_to_date date,
  p_timezone text,
  p_parameters jsonb,
  p_summary jsonb,
  p_filename text,
  p_content_base64 text
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_kind text := lower(nullif(trim(coalesce(p_report_kind, '')), ''));
  v_format text := lower(nullif(trim(coalesce(p_format, '')), ''));
  v_tz text := public.finance_valid_tz(p_timezone);
  v_title text := coalesce(nullif(trim(coalesce(p_title, '')), ''), 'SigoChat Finansal Rapor');
  v_b64 text;
  v_content bytea;
  v_size int;
  v_sha text;
  v_filename text;
  v_id uuid;
  v_created_at timestamptz;
  v_actor record;
  v_meta jsonb;
begin
  perform public.admin_require('finance.center.export');
  if v_kind is null or v_kind not in ('overview', 'income_analysis', 'daily', 'monthly', 'yearly', 'user', 'calls',
      'user_pair_calls', 'coin_purchases', 'coin_spending', 'coin_other', 'agency_commissions',
      'refunds_payments', 'platform_net', 'ledger', 'custom') then
    raise exception 'invalid_report_kind';
  end if;
  if v_format is null or v_format not in ('pdf', 'csv', 'xlsx') then raise exception 'invalid_report_format'; end if;

  v_b64 := regexp_replace(coalesce(p_content_base64, ''), '^data:[^;]+;base64,', '');
  if length(trim(v_b64)) = 0 then raise exception 'empty_report_content'; end if;
  begin
    v_content := decode(v_b64, 'base64');
  exception when others then
    raise exception 'invalid_base64_content';
  end;
  v_size := octet_length(v_content);
  if v_size <= 0 then raise exception 'empty_report_content'; end if;
  if v_size > 15728640 then raise exception 'report_too_large'; end if;
  v_sha := encode(extensions.digest(v_content, 'sha256'), 'hex');
  v_filename := regexp_replace(coalesce(nullif(trim(coalesce(p_filename, '')), ''),
    'sigo-finans-' || v_kind || '-' || to_char(now() at time zone v_tz, 'YYYYMMDD-HH24MISS') || '.' || v_format),
    '[\\/:*?"<>|]+', '_', 'g');
  v_filename := left(v_filename, 180);

  select * into v_actor from public.finance_actor();
  insert into public.finance_reports (
    report_kind, title, format, from_date, to_date, timezone, parameters, summary,
    filename, content, size_bytes, sha256, created_by, created_by_role, created_by_name
  ) values (
    v_kind, left(v_title, 200), v_format, p_from_date, p_to_date, v_tz,
    coalesce(p_parameters, '{}'::jsonb), coalesce(p_summary, '{}'::jsonb),
    v_filename, v_content, v_size, v_sha,
    v_actor.actor_id, v_actor.actor_role, v_actor.actor_name
  )
  returning id, created_at into v_id, v_created_at;

  v_meta := jsonb_build_object(
    'id', v_id, 'report_kind', v_kind, 'title', v_title, 'format', v_format,
    'from_date', p_from_date, 'to_date', p_to_date, 'timezone', v_tz,
    'filename', v_filename, 'size_bytes', v_size, 'sha256', v_sha,
    'created_by', v_actor.actor_id, 'created_by_role', v_actor.actor_role,
    'created_by_name', v_actor.actor_name, 'created_at', v_created_at
  );

  insert into public.finance_audit_log (actor_id, action, entity, entity_id, details)
  values (v_actor.actor_id, 'generate_report', 'finance_reports', v_id,
    jsonb_build_object('report_kind', v_kind, 'format', v_format, 'title', v_title,
      'from_date', p_from_date, 'to_date', p_to_date, 'timezone', v_tz,
      'filename', v_filename, 'size_bytes', v_size, 'sha256', v_sha,
      'actor_role', v_actor.actor_role, 'actor_name', v_actor.actor_name));
  perform public.finance_admin_audit('finance.generate_report', 'finance_reports', v_id::text, null,
    jsonb_build_object('report_kind', v_kind, 'format', v_format, 'filename', v_filename, 'size_bytes', v_size, 'sha256', v_sha), null);

  return jsonb_build_object('report', v_meta);
end;
$$;
revoke all on function public.finance_save_report(text, text, text, date, date, text, jsonb, jsonb, text, text) from public, anon;
grant execute on function public.finance_save_report(text, text, text, date, date, text, jsonb, jsonb, text, text) to authenticated;

create or replace function public.finance_list_reports(
  p_from date default null,
  p_to date default null,
  p_kind text default null,
  p_limit integer default 50,
  p_offset integer default 0
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_kind text := nullif(trim(coalesce(p_kind, '')), '');
  v_lim int := greatest(1, least(coalesce(p_limit, 50), 200));
  v_off int := greatest(coalesce(p_offset, 0), 0);
  v_result jsonb;
begin
  perform public.admin_require('finance.center.view');
  with base as (
    select r.id, r.report_kind, r.title, r.format, r.from_date, r.to_date, r.timezone,
      r.parameters, r.summary, r.filename, r.size_bytes, r.sha256,
      r.created_by, r.created_by_role, r.created_by_name, r.created_at
    from public.finance_reports r
    where (p_from is null or r.to_date is null or r.to_date >= p_from)
      and (p_to is null or r.from_date is null or r.from_date <= p_to)
      and (v_kind is null or r.report_kind = v_kind)
  ),
  paged as (
    select b.*, row_number() over () as rn
    from (select * from base order by created_at desc limit v_lim offset v_off) b
  )
  select jsonb_build_object(
    'rows', coalesce((select jsonb_agg(to_jsonb(p) - 'rn' order by p.rn) from paged p), '[]'::jsonb),
    'total_count', (select count(*) from base),
    'generated_at', now(),
    'note', 'Arşivlenen raporlar değiştirilemez/silinemez. İçerik yalnızca finance.center.export yetkisiyle indirilebilir; her indirme denetim kaydına yazılır.'
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.finance_list_reports(date, date, text, integer, integer) from public, anon;
grant execute on function public.finance_list_reports(date, date, text, integer, integer) to authenticated;

create or replace function public.finance_get_report(p_id uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_row public.finance_reports;
  v_actor record;
  v_result jsonb;
begin
  perform public.admin_require('finance.center.export');
  if p_id is null then raise exception 'invalid_report'; end if;
  select * into v_row from public.finance_reports where id = p_id;
  if not found then raise exception 'report_not_found'; end if;

  select * into v_actor from public.finance_actor();
  insert into public.finance_audit_log (actor_id, action, entity, entity_id, details)
  values (v_actor.actor_id, 'download_report', 'finance_reports', p_id,
    jsonb_build_object('report_kind', v_row.report_kind, 'format', v_row.format, 'filename', v_row.filename,
      'size_bytes', v_row.size_bytes, 'sha256', v_row.sha256,
      'actor_role', v_actor.actor_role, 'actor_name', v_actor.actor_name));
  perform public.finance_admin_audit('finance.download_report', 'finance_reports', p_id::text, null,
    jsonb_build_object('report_kind', v_row.report_kind, 'format', v_row.format, 'filename', v_row.filename), null);

  v_result := jsonb_build_object(
    'report', jsonb_build_object(
      'id', v_row.id, 'report_kind', v_row.report_kind, 'title', v_row.title, 'format', v_row.format,
      'from_date', v_row.from_date, 'to_date', v_row.to_date, 'timezone', v_row.timezone,
      'parameters', v_row.parameters, 'summary', v_row.summary, 'filename', v_row.filename,
      'size_bytes', v_row.size_bytes, 'sha256', v_row.sha256, 'created_by', v_row.created_by,
      'created_by_role', v_row.created_by_role, 'created_by_name', v_row.created_by_name, 'created_at', v_row.created_at
    ),
    'content_base64', encode(v_row.content, 'base64')
  );
  return v_result;
end;
$$;
revoke all on function public.finance_get_report(uuid) from public, anon;
grant execute on function public.finance_get_report(uuid) to authenticated;

create or replace function public.finance_log_action(
  p_action text,
  p_entity text default null,
  p_entity_id uuid default null,
  p_details jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_action text := lower(nullif(trim(coalesce(p_action, '')), ''));
  v_allowed text[] := array['view_report', 'generate_report', 'download_report', 'print_report', 'share_report',
    'export_csv', 'export_xlsx', 'view_call_detail', 'view_call_pair', 'view_user_finance', 'view_agency_finance',
    'view_finance_center', 'view_section', 'view_audit', 'view_report_archive', 'view_ledger', 'view_anomalies',
    'view_reconciliation', 'view_rankings', 'view_closure'];
  v_export text[] := array['generate_report', 'download_report', 'print_report', 'share_report', 'export_csv', 'export_xlsx'];
  v_actor record;
  v_id uuid;
begin
  if v_action is null or not (v_action = any(v_allowed)) then raise exception 'invalid_action'; end if;
  if v_action = any(v_export) then
    perform public.admin_require('finance.center.export');
  else
    perform public.admin_require('finance.center.view');
  end if;
  select * into v_actor from public.finance_actor();
  insert into public.finance_audit_log (actor_id, action, entity, entity_id, details)
  values (v_actor.actor_id, v_action, left(coalesce(p_entity, ''), 80), p_entity_id,
    coalesce(p_details, '{}'::jsonb) || jsonb_build_object('actor_role', v_actor.actor_role, 'actor_name', v_actor.actor_name))
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'action', v_action);
end;
$$;
revoke all on function public.finance_log_action(text, text, uuid, jsonb) from public, anon;
grant execute on function public.finance_log_action(text, text, uuid, jsonb) to authenticated;

create or replace function public.finance_audit_list(
  p_from date default null,
  p_to date default null,
  p_timezone text default 'Europe/Istanbul',
  p_search text default null,
  p_action text default null,
  p_actor_id uuid default null,
  p_entity text default null,
  p_limit integer default 50,
  p_offset integer default 0
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_tz text := public.finance_valid_tz(p_timezone);
  v_today date := (now() at time zone finance_valid_tz(p_timezone))::date;
  v_from date := coalesce(p_from, v_today - 30);
  v_to date;
  v_search text := lower(nullif(trim(coalesce(p_search, '')), ''));
  v_action text := nullif(trim(coalesce(p_action, '')), '');
  v_entity text := nullif(trim(coalesce(p_entity, '')), '');
  v_lim int := greatest(1, least(coalesce(p_limit, 50), 200));
  v_off int := greatest(coalesce(p_offset, 0), 0);
  v_actor record;
  v_result jsonb;
begin
  perform public.admin_require('finance.center.view');
  v_to := greatest(v_from, coalesce(p_to, v_today));
  if v_to - v_from > 3700 then v_from := v_to - 3700; end if;

  select * into v_actor from public.finance_actor();
  insert into public.finance_audit_log (actor_id, action, entity, entity_id, details)
  values (v_actor.actor_id, 'view_audit', 'finance_audit_log', null,
    jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz,
      'filter_action', v_action, 'filter_actor_id', p_actor_id,
      'actor_role', v_actor.actor_role, 'actor_name', v_actor.actor_name));

  with base as (
    select l.id, l.actor_id, pr.username::text as actor_username,
      coalesce(l.details->>'actor_role', am.role::text) as actor_role,
      coalesce(l.details->>'actor_name', am.display_name, pr.username)::text as actor_name,
      l.action, l.target_user_id, tp.username::text as target_username,
      l.entity, l.entity_id, l.details, l.created_at
    from public.finance_audit_log l
    left join public.profiles pr on pr.id = l.actor_id
    left join public.admin_members am on am.user_id = l.actor_id
    left join public.profiles tp on tp.id = l.target_user_id
    where public.finance_in_window(l.created_at, v_from, v_to, v_tz, null, null)
      and (v_action is null or l.action = v_action)
      and (p_actor_id is null or l.actor_id = p_actor_id)
      and (v_entity is null or l.entity = v_entity)
      and (v_search is null
           or lower(coalesce(l.action, '')) like '%' || v_search || '%'
           or lower(coalesce(l.entity, '')) like '%' || v_search || '%'
           or lower(coalesce(pr.username, '')) like '%' || v_search || '%'
           or lower(coalesce(tp.username, '')) like '%' || v_search || '%'
           or lower(coalesce(l.details::text, '')) like '%' || v_search || '%')
  ),
  paged as (
    select b.*, row_number() over () as rn
    from (select * from base order by created_at desc, id desc limit v_lim offset v_off) b
  )
  select jsonb_build_object(
    'range', jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz, 'generated_at', now()),
    'rows', coalesce((select jsonb_agg(to_jsonb(p) - 'rn' order by p.rn) from paged p), '[]'::jsonb),
    'total_count', (select count(*) from base),
    'actions', coalesce((
      select jsonb_agg(distinct x.action) from (
        select l.action from public.finance_audit_log l
        where public.finance_in_window(l.created_at, v_from, v_to, v_tz, null, null)
      ) x
    ), '[]'::jsonb),
    'note', 'Finansal rapor görüntüleme, dışa aktarma, PDF oluşturma/indirme/yazdırma/paylaşma ve hassas kullanıcı/görüşme/ajans incelemeleri bu denetim kaydına yazılır.'
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.finance_audit_list(date, date, text, text, text, uuid, text, integer, integer) from public, anon;
grant execute on function public.finance_audit_list(date, date, text, text, text, uuid, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 20) Automated correctness self-test
-- ---------------------------------------------------------------------------
create or replace function public.finance_self_test()
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_today_utc date := (now() at time zone 'UTC')::date;
  v_from_all date := date '2000-01-01';
  v_to_all date := (now() at time zone 'UTC')::date + 1;
  v_from_30 date := (now() at time zone 'UTC')::date - 29;
  v_m jsonb;
  v_m30 jsonb;
  v_series jsonb;
  v_tests jsonb := '[]'::jsonb;
  v_gross bigint; v_cnt bigint; v_ref bigint; v_comm bigint; v_earn bigint; v_agency bigint;
  v_gift bigint; v_fee_missing int; v_paid_cnt int;
  v_expected bigint; v_actual bigint;
  v_exp_net bigint; v_exp_platform bigint; v_comp bigint;
  v_lc bigint; v_ok boolean;
  v_support_bad boolean; v_catalog int; v_fin_perms int; v_trig int;
  v_user_sum bigint; v_series_sum bigint;
begin
  perform public.admin_require('finance.center.view');
  v_m := public.finance_revenue_metrics(v_from_all, v_to_all, 'UTC', null, null, '{}'::jsonb);

  select coalesce(sum(amount_minor), 0), count(*) into v_gross, v_cnt from public.payments where status::text = 'paid';
  v_tests := v_tests || jsonb_build_array(jsonb_build_object('name', 'gross_payments_match_raw', 'ok',
    coalesce((v_m->>'gross_payments_minor')::bigint, -1) = v_gross,
    'expected', v_gross, 'actual', coalesce((v_m->>'gross_payments_minor')::bigint, -1)));
  v_tests := v_tests || jsonb_build_array(jsonb_build_object('name', 'paid_payment_count_match_raw', 'ok',
    coalesce((v_m->>'paid_payment_count')::int, -1) = v_cnt,
    'expected', v_cnt, 'actual', coalesce((v_m->>'paid_payment_count')::int, -1)));

  select coalesce(sum(amount_minor), 0) into v_ref from public.payment_refunds;
  v_tests := v_tests || jsonb_build_array(jsonb_build_object('name', 'refunds_match_raw', 'ok',
    coalesce((v_m->>'refunds_minor')::bigint, -1) = v_ref,
    'expected', v_ref, 'actual', coalesce((v_m->>'refunds_minor')::bigint, -1)));

  select coalesce(sum(commission_minor), 0) into v_comm from public.commission_ledger where status::text = 'accrued';
  v_tests := v_tests || jsonb_build_array(jsonb_build_object('name', 'call_commission_match_raw', 'ok',
    coalesce((v_m->>'call_commission_minor')::bigint, -1) = v_comm,
    'expected', v_comm, 'actual', coalesce((v_m->>'call_commission_minor')::bigint, -1)));

  select coalesce(sum(net_minor), 0) into v_earn from public.earnings_ledger where status::text in ('pending', 'available', 'paid');
  v_tests := v_tests || jsonb_build_array(jsonb_build_object('name', 'creator_earnings_match_raw', 'ok',
    coalesce((v_m->>'creator_net_earnings_minor')::bigint, -1) = v_earn,
    'expected', v_earn, 'actual', coalesce((v_m->>'creator_net_earnings_minor')::bigint, -1)));

  select coalesce(sum(commission_amount_minor), 0) into v_agency from public.agency_commission_ledger
  where ledger_status::text not in ('reversed', 'rejected');
  v_tests := v_tests || jsonb_build_array(jsonb_build_object('name', 'agency_commission_match_raw', 'ok',
    coalesce((v_m->>'agency_commission_minor')::bigint, -1) = v_agency,
    'expected', v_agency, 'actual', coalesce((v_m->>'agency_commission_minor')::bigint, -1)));

  select coalesce(sum(total_coins), 0) into v_gift from public.gift_transactions where status = 'sent';
  v_tests := v_tests || jsonb_build_array(jsonb_build_object('name', 'gift_coins_match_raw', 'ok',
    coalesce((v_m->>'gift_coins')::bigint, -1) = v_gift,
    'expected', v_gift, 'actual', coalesce((v_m->>'gift_coins')::bigint, -1)));

  select count(*) into v_fee_missing
  from public.payments p
  cross join lateral public.finance_fee_lookup(p.id, p.provider, p.platform, p.amount_minor, p.currency::text) fl
  where p.status::text = 'paid' and fl.fee_source = 'missing';
  v_tests := v_tests || jsonb_build_array(jsonb_build_object('name', 'fees_missing_count_matches_raw', 'ok',
    coalesce((v_m->>'fees_missing_count')::int, -1) = v_fee_missing,
    'expected', v_fee_missing, 'actual', coalesce((v_m->>'fees_missing_count')::int, -1)));

  v_exp_net := coalesce((v_m->>'gross_payments_minor')::bigint, 0) - coalesce((v_m->>'refunds_minor')::bigint, 0)
    - coalesce((v_m->>'fees_known_minor')::bigint, 0) - coalesce((v_m->>'fees_estimated_minor')::bigint, 0);
  v_tests := v_tests || jsonb_build_array(jsonb_build_object('name', 'estimated_net_payment_formula_A_minus_B_minus_C',
    'ok', coalesce((v_m->>'estimated_net_payment_revenue_minor')::bigint, -999999) = v_exp_net,
    'expected', v_exp_net, 'actual', coalesce((v_m->>'estimated_net_payment_revenue_minor')::bigint, -999999)));

  v_tests := v_tests || jsonb_build_array(jsonb_build_object('name', 'realized_net_null_when_cost_incomplete', 'ok',
    case when coalesce((v_m->>'fees_missing_count')::int, 0) > 0 or coalesce((v_m->>'fees_schedule_count')::int, 0) > 0
      then (v_m->'net_payment_revenue_minor') = 'null'::jsonb and (v_m->'platform_net_earnings_minor') = 'null'::jsonb
      else true end,
    'expected', 'null unless all fees actual', 'actual', v_m->'net_payment_revenue_minor'));

  v_comp := coalesce((v_m->>'call_commission_minor')::bigint, 0) + coalesce((v_m->>'gift_value_minor')::bigint, 0)
    + coalesce((v_m->>'frame_value_minor')::bigint, 0) + coalesce((v_m->>'private_photo_commission_value_minor')::bigint, 0)
    + coalesce((v_m->>'other_coin_revenue_minor')::bigint, 0);
  v_tests := v_tests || jsonb_build_array(jsonb_build_object('name', 'platform_coin_revenue_components_do_not_include_coin_sales_cash', 'ok',
    coalesce((v_m->>'platform_coin_revenue_minor')::bigint, -1) = v_comp,
    'expected', v_comp, 'actual', coalesce((v_m->>'platform_coin_revenue_minor')::bigint, -1)));

  v_exp_platform := coalesce((v_m->>'platform_coin_revenue_minor')::bigint, 0)
    + coalesce((v_m->>'subscription_revenue_minor')::bigint, 0)
    - coalesce((v_m->>'agency_commission_minor')::bigint, 0)
    - coalesce((v_m->>'fees_known_minor')::bigint, 0)
    - coalesce((v_m->>'fees_estimated_minor')::bigint, 0);
  v_tests := v_tests || jsonb_build_array(jsonb_build_object('name', 'estimated_platform_net_formula_G', 'ok',
    coalesce((v_m->>'estimated_platform_net_earnings_minor')::bigint, -999999) = v_exp_platform,
    'expected', v_exp_platform, 'actual', coalesce((v_m->>'estimated_platform_net_earnings_minor')::bigint, -999999)));

  select count(*) into v_lc from public.finance_ledger_entries where entry_group = 'payment';
  select count(*) into v_actual from public.payments;
  select count(*) into v_expected from public.coin_ledger;
  select count(*) into v_cnt from public.finance_ledger_entries where entry_group = 'coin';
  select count(*) into v_gross from public.call_charges;
  select count(*) into v_ref from public.finance_ledger_entries where entry_group = 'call_charge';
  select count(*) into v_comm from public.commission_ledger;
  select count(*) into v_earn from public.finance_ledger_entries where entry_group = 'commission';
  select count(*) into v_agency from public.earnings_ledger;
  v_ok := (v_lc = v_actual) and (v_cnt = v_expected) and (v_ref = v_gross)
    and (v_earn = v_comm) and ((select count(*) from public.finance_ledger_entries where entry_group = 'earning') = v_agency);
  v_tests := v_tests || jsonb_build_array(jsonb_build_object('name', 'ledger_view_counts_match_source_tables', 'ok', v_ok,
    'expected', jsonb_build_object('payments', v_actual, 'coin_ledger', v_expected, 'call_charges', v_gross, 'commission', v_comm, 'earnings', v_agency),
    'actual', jsonb_build_object('payments', v_lc, 'coin_ledger', v_cnt, 'call_charge', v_ref, 'commission', v_earn)));

  v_series := public.finance_income_series(v_from_30, (now() at time zone 'UTC')::date, 'day', 'UTC', null, null, '{}'::jsonb);
  v_m30 := public.finance_revenue_metrics(v_from_30, (now() at time zone 'UTC')::date, 'UTC', null, null, '{}'::jsonb);
  select coalesce(sum((b->>'gross_payments_minor')::bigint), 0) into v_series_sum from jsonb_array_elements(v_series->'buckets') b;
  v_tests := v_tests || jsonb_build_array(jsonb_build_object('name', 'daily_series_sum_matches_metrics_30d', 'ok',
    v_series_sum = coalesce((v_m30->>'gross_payments_minor')::bigint, -1),
    'expected', coalesce((v_m30->>'gross_payments_minor')::bigint, -1), 'actual', v_series_sum));

  select coalesce(sum(gross_payments_minor), 0) into v_user_sum
  from public.finance_user_financials(v_from_30, (now() at time zone 'UTC')::date, 'UTC', null, null, '{}'::jsonb);
  v_tests := v_tests || jsonb_build_array(jsonb_build_object('name', 'user_financials_sum_matches_metrics_gross_30d', 'ok',
    v_user_sum = coalesce((v_m30->>'gross_payments_minor')::bigint, -1),
    'expected', coalesce((v_m30->>'gross_payments_minor')::bigint, -1), 'actual', v_user_sum));

  select exists(
    select 1 from public.admin_role_permissions rp where rp.role::text = 'support' and rp.permission in ('finance.center.view', 'finance.view')
  ) or exists(
    select 1 from public.admin_member_permissions amp join public.admin_members am on am.user_id = amp.user_id
    where am.role::text = 'support' and amp.permission in ('finance.center.view', 'finance.view')
  ) into v_support_bad;
  v_tests := v_tests || jsonb_build_array(jsonb_build_object('name', 'support_role_has_no_finance_center_or_finance_view_permission', 'ok', not v_support_bad,
    'expected', false, 'actual', v_support_bad));

  select count(*) into v_catalog from public.admin_permissions_catalog
  where permission in ('finance.center.view', 'finance.center.export', 'finance.center.manage');
  select count(*) into v_fin_perms from public.admin_role_permissions
  where role::text = 'finance' and permission in ('finance.center.view', 'finance.center.export', 'finance.center.manage');
  v_tests := v_tests || jsonb_build_array(jsonb_build_object('name', 'finance_center_permissions_configured', 'ok',
    v_catalog = 3 and v_fin_perms = 3, 'expected', jsonb_build_object('catalog', 3, 'finance_role', 3),
    'actual', jsonb_build_object('catalog', v_catalog, 'finance_role', v_fin_perms)));

  select count(distinct t.tgrelid::regclass::text) into v_trig
  from pg_trigger t join pg_proc p on p.oid = t.tgfoid
  where not t.tgisinternal and p.proname = 'prevent_financial_mutation'
    and t.tgrelid::regclass::text in ('finance_events', 'payment_fee_entries', 'finance_daily_closures', 'finance_reports');
  v_tests := v_tests || jsonb_build_array(jsonb_build_object('name', 'immutability_triggers_present_on_new_financial_tables', 'ok', v_trig >= 4,
    'expected', 4, 'actual', v_trig));

  v_tests := v_tests || jsonb_build_array(jsonb_build_object('name', 'timezone_fallback_is_istanbul', 'ok',
    public.finance_valid_tz('Invalid/Zone') = 'Europe/Istanbul', 'expected', 'Europe/Istanbul', 'actual', public.finance_valid_tz('Invalid/Zone')));

  return jsonb_build_object(
    'passed', not exists (select 1 from jsonb_array_elements(v_tests) t where not coalesce((t->>'ok')::boolean, false)),
    'tests', v_tests,
    'test_count', jsonb_array_length(v_tests),
    'checked_at', now(),
    'actor_id', (select auth.uid())
  );
end;
$$;
revoke all on function public.finance_self_test() from public, anon;
grant execute on function public.finance_self_test() to authenticated;
