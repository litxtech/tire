-- SIGOCHAT Financial Control Center — core helpers, overview, live feed, series
-- Definitions:
--  A Gross payment revenue = successfully collected payments (status paid, by paid_at)
--  B Refunds = payment_refunds rows in period
--  C Payment fees = actual fee entries when present, otherwise active fee schedule estimate, otherwise missing
--  D Net payment revenue = A - B - C (realized only when every paid payment in scope has an actual fee entry)
--  E Call commission = commission_ledger accrued commission_minor (realized platform share of billed calls)
--  F Agency commission = agency_commission_ledger rows excluding reversed/rejected
--  G Platform net earnings = realized consumption revenue (E + gift/frame/photo platform shares + other) + subscription revenue - F - C
-- Coin sale cash (A) is NEVER added on top of consumption revenue (E + gifts...) in G.

create or replace function public.finance_valid_tz(p_tz text)
returns text language sql stable as $$
  select case
    when p_tz is not null and exists (select 1 from pg_timezone_names where name = p_tz) then p_tz
    else 'Europe/Istanbul'
  end;
$$;

create or replace function public.finance_try_uuid(p_text text)
returns uuid language plpgsql immutable as $$
begin
  if p_text is null then return null; end if;
  begin
    return p_text::uuid;
  exception when others then
    return null;
  end;
end;
$$;

create or replace function public.finance_in_window(
  p_ts timestamptz, p_from date, p_to date, p_tz text,
  p_hour_from integer default null, p_hour_to integer default null
) returns boolean language sql stable as $$
  select p_ts is not null
    and p_ts >= (p_from::timestamp at time zone p_tz)
    and p_ts < ((p_to + 1)::timestamp at time zone p_tz)
    and (
      case
        when p_hour_from is null and p_hour_to is null then true
        when coalesce(p_hour_from, 0) <= coalesce(p_hour_to, 23)
          then extract(hour from (p_ts at time zone p_tz))::int between coalesce(p_hour_from, 0) and coalesce(p_hour_to, 23)
        else extract(hour from (p_ts at time zone p_tz))::int >= p_hour_from
          or extract(hour from (p_ts at time zone p_tz))::int <= p_hour_to
      end
    );
$$;

create or replace function public.finance_profile_match(p_profile_id uuid, p_filters jsonb)
returns boolean language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_f jsonb := coalesce(p_filters, '{}'::jsonb);
  v_search text := lower(nullif(trim(coalesce(v_f->>'search', '')), ''));
  v_user_raw text := nullif(trim(coalesce(v_f->>'user_id', '')), '');
  v_user uuid := public.finance_try_uuid(v_user_raw);
  v_country text := nullif(trim(coalesce(v_f->>'country', '')), '');
  v_agency_raw text := nullif(trim(coalesce(v_f->>'agency_id', '')), '');
  v_agency uuid := public.finance_try_uuid(v_agency_raw);
begin
  if v_user_raw is not null and v_user is null then
    return false;
  end if;
  if v_user is not null and p_profile_id is distinct from v_user then
    return false;
  end if;
  if p_profile_id is null then
    return v_search is null and v_user is null and v_country is null and v_agency_raw is null;
  end if;
  if v_search is not null then
    if not exists (
      select 1 from public.profiles p
      where p.id = p_profile_id
        and (lower(coalesce(p.username, '')) like '%' || v_search || '%'
          or lower(coalesce(p.public_id, '')) like '%' || v_search || '%'
          or p.id::text = v_search)
    ) then
      return false;
    end if;
  end if;
  if v_country is not null then
    if not exists (
      select 1 from public.profiles p
      where p.id = p_profile_id
        and upper(coalesce(p.country_code, '')) = upper(v_country)
    ) then
      return false;
    end if;
  end if;
  if v_agency_raw is not null then
    if v_agency is null then
      return false;
    end if;
    if not exists (
      select 1 from public.agency_creator_memberships m
      where m.creator_user_id = p_profile_id and m.agency_id = v_agency
    ) and not exists (
      select 1 from public.agency_commission_ledger l
      where l.creator_user_id = p_profile_id and l.agency_id = v_agency
    ) and not exists (
      select 1 from public.agency_referral_attributions a
      where a.referred_user_id = p_profile_id and a.agency_id = v_agency
    ) then
      return false;
    end if;
  end if;
  return true;
end;
$$;

-- Resolve fee for a payment: actual/manual entry first, then active schedule (estimate), else missing.
create or replace function public.finance_fee_lookup(
  p_payment_id uuid, p_provider text, p_platform text, p_amount_minor bigint, p_currency text
) returns table (fee_minor bigint, fee_source text)
language sql stable security definer set search_path = public, pg_temp as $$
  select
    case
      when act.fee_minor is not null then act.fee_minor
      when sch.fee_minor is not null then sch.fee_minor
      else null
    end as fee_minor,
    case
      when act.fee_minor is not null then coalesce(act.source, 'actual')
      when sch.fee_minor is not null then 'schedule'
      else 'missing'
    end as fee_source
  from (select 1) as one
  left join lateral (
    select fe.fee_minor, fe.source
    from public.payment_fee_entries fe
    where fe.payment_id = p_payment_id
    order by fe.created_at desc
    limit 1
  ) act on true
  left join lateral (
    select greatest(0, least(coalesce(p_amount_minor, 0),
      fs.fixed_fee_minor + round(coalesce(p_amount_minor, 0) * fs.fee_bps / 10000.0)::bigint)) as fee_minor
    from public.payment_fee_schedules fs
    where fs.active
      and p_provider is not null
      and lower(fs.provider) = lower(p_provider)
      and fs.platform = coalesce(p_platform, public.finance_platform_from_provider(p_provider))
      and upper(fs.currency) = upper(coalesce(p_currency, 'USD'))
    order by fs.updated_at desc
    limit 1
  ) sch on true;
$$;

create or replace function public.finance_card(
  p_key text, p_label text, p_value numeric, p_prev numeric, p_unit text,
  p_status text default 'ok', p_note text default null,
  p_drill jsonb default '{}'::jsonb, p_estimated numeric default null
) returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'key', p_key,
    'label', p_label,
    'value', p_value,
    'previous_value', p_prev,
    'estimated_value', p_estimated,
    'change_pct', case
      when p_prev is null or p_value is null then null
      when p_prev = 0 then null
      else round(((p_value - p_prev) * 100.0 / abs(p_prev))::numeric, 2)
    end,
    'unit', p_unit,
    'status', coalesce(p_status, 'ok'),
    'note', p_note,
    'drill', coalesce(p_drill, '{}'::jsonb)
  );
$$;

-- ---------------------------------------------------------------------------
-- Core metric aggregation for a date/time window (single source of truth)
-- ---------------------------------------------------------------------------
create or replace function public.finance_revenue_metrics(
  p_from date, p_to date, p_tz text,
  p_hour_from integer default null, p_hour_to integer default null,
  p_filters jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_tz text := public.finance_valid_tz(p_tz);
  v_f jsonb := coalesce(p_filters, '{}'::jsonb);
  v_cur text := nullif(trim(coalesce(v_f->>'currency', '')), '');
  v_plat text := lower(nullif(trim(coalesce(v_f->>'platform', '')), ''));
  v_prov text := nullif(trim(coalesce(v_f->>'provider', '')), '');
  v_txn text := nullif(trim(coalesce(v_f->>'txn_id', '')), '');
  v_micros bigint;
  v_gross bigint := 0; v_paid_count int := 0; v_active_users int := 0;
  v_coin_sales bigint := 0; v_pay_base_coins bigint := 0; v_pay_bonus_coins bigint := 0; v_pay_total_coins bigint := 0;
  v_refund bigint := 0; v_refund_count int := 0;
  v_fees_known bigint := 0; v_fees_est bigint := 0; v_fees_missing int := 0;
  v_fees_actual_count int := 0; v_fees_schedule_count int := 0;
  v_cost_status text; v_fee_complete boolean;
  v_net_payment bigint; v_net_payment_est bigint;
  v_call_comm bigint := 0; v_call_gross bigint := 0; v_call_comm_coins bigint := 0; v_call_gross_coins bigint := 0;
  v_call_comm_pending_coins bigint := 0; v_call_comm_count int := 0;
  v_call_charged_coins bigint := 0; v_call_settle_count int := 0;
  v_creator_net bigint := 0; v_creator_pending bigint := 0; v_creator_available bigint := 0; v_creator_paid bigint := 0;
  v_creator_gross bigint := 0; v_creator_count int := 0; v_creator_pending_config int := 0;
  v_gift_coins bigint := 0; v_gift_value bigint := 0; v_gift_count int := 0;
  v_frame_coins bigint := 0; v_frame_value bigint := 0; v_frame_count int := 0;
  v_photo_comm_coins bigint := 0; v_photo_seller_coins bigint := 0; v_photo_price_coins bigint := 0;
  v_photo_comm_value bigint := 0; v_photo_seller_value bigint := 0; v_photo_count int := 0;
  v_other_coin_revenue bigint := 0;
  v_agency_comm bigint := 0; v_agency_reversed bigint := 0; v_agency_count int := 0;
  v_sub_rev bigint := 0; v_sub_count int := 0;
  v_platform_coin_rev bigint;
  v_platform_net bigint; v_platform_net_est bigint; v_net_status text;
  v_coins_purchased bigint := 0; v_coins_bonus bigint := 0; v_coins_spent bigint := 0;
  v_call_spend_coins bigint := 0; v_gift_spend_coins bigint := 0; v_frame_spend_coins bigint := 0; v_photo_spend_coins bigint := 0;
  v_coin_bonus_entry bigint := 0; v_coin_admin_net bigint := 0;
  v_tx_count bigint := 0;
begin
  select coalesce(usd_per_coin_micros, 10000) into v_micros from public.finance_settings order by id limit 1;
  v_micros := coalesce(v_micros, 10000);

  -- Payments (paid) and fees
  select
    coalesce(sum(p.amount_minor), 0),
    count(*),
    count(distinct p.user_id),
    coalesce(sum(p.base_coins), 0),
    coalesce(sum(p.bonus_coins), 0),
    coalesce(sum(p.total_coins), 0),
    coalesce(sum(case when fl.fee_source in ('actual', 'manual') then fl.fee_minor end), 0),
    coalesce(sum(case when fl.fee_source = 'schedule' then fl.fee_minor end), 0),
    count(*) filter (where fl.fee_source = 'missing'),
    count(*) filter (where fl.fee_source in ('actual', 'manual')),
    count(*) filter (where fl.fee_source = 'schedule')
  into
    v_gross, v_paid_count, v_active_users, v_pay_base_coins, v_pay_bonus_coins, v_pay_total_coins,
    v_fees_known, v_fees_est, v_fees_missing, v_fees_actual_count, v_fees_schedule_count
  from public.payments p
  cross join lateral public.finance_fee_lookup(p.id, p.provider, p.platform, p.amount_minor, p.currency::text) fl
  where p.status = 'paid'
    and public.finance_in_window(coalesce(p.paid_at, p.created_at), p_from, p_to, v_tz, p_hour_from, p_hour_to)
    and public.finance_profile_match(p.user_id, v_f)
    and (v_cur is null or upper(p.currency::text) = upper(v_cur))
    and (v_plat is null or p.platform = v_plat)
    and (v_prov is null or p.provider = v_prov)
    and (v_txn is null or p.id::text = v_txn or coalesce(p.provider_payment_id, '') = v_txn);

  v_coin_sales := v_gross;

  -- Refunds
  select coalesce(sum(r.amount_minor), 0), count(*)
  into v_refund, v_refund_count
  from public.payment_refunds r
  join public.payments p on p.id = r.payment_id
  where public.finance_in_window(r.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
    and public.finance_profile_match(p.user_id, v_f)
    and (v_cur is null or upper(p.currency::text) = upper(v_cur))
    and (v_plat is null or p.platform = v_plat)
    and (v_prov is null or p.provider = v_prov)
    and (v_txn is null or p.id::text = v_txn or coalesce(p.provider_payment_id, '') = v_txn);

  v_fee_complete := (v_fees_missing = 0 and v_fees_schedule_count = 0);
  v_cost_status := case
    when v_fees_missing > 0 then 'missing_cost'
    when v_fees_schedule_count > 0 then 'estimated_cost'
    else 'complete'
  end;
  v_net_payment := case when v_fee_complete then v_gross - v_refund - v_fees_known else null end;
  v_net_payment_est := v_gross - v_refund - v_fees_known - v_fees_est;

  -- Call platform commission (realized = accrued)
  select
    coalesce(sum(cm.commission_minor) filter (where cm.status::text = 'accrued'), 0),
    coalesce(sum(cm.gross_minor) filter (where cm.status::text = 'accrued'), 0),
    coalesce(sum(cm.commission_coins) filter (where cm.status::text = 'accrued'), 0),
    coalesce(sum(cm.gross_coins) filter (where cm.status::text = 'accrued'), 0),
    coalesce(sum(cm.gross_coins) filter (where cm.status::text = 'pending_configuration'), 0),
    count(*) filter (where cm.status::text = 'accrued')
  into v_call_comm, v_call_gross, v_call_comm_coins, v_call_gross_coins, v_call_comm_pending_coins, v_call_comm_count
  from public.commission_ledger cm
  where public.finance_in_window(cm.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
    and public.finance_profile_match(cm.callee_id, v_f)
    and (v_cur is null or upper(cm.currency::text) = upper(v_cur));

  -- Call charges actual settlement counts
  select coalesce(sum(cc.charged_coins), 0), count(*)
  into v_call_charged_coins, v_call_settle_count
  from public.call_charges cc
  where public.finance_in_window(cc.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
    and public.finance_profile_match(cc.callee_id, v_f)
    and (v_cur is null or upper(v_cur) = 'USD');

  -- Creator earnings (accrued liability, excluding reversed / pending_configuration)
  select
    coalesce(sum(e.net_minor) filter (where e.status::text in ('pending', 'available', 'paid')), 0),
    coalesce(sum(e.net_minor) filter (where e.status::text = 'pending'), 0),
    coalesce(sum(e.net_minor) filter (where e.status::text = 'available'), 0),
    coalesce(sum(e.net_minor) filter (where e.status::text = 'paid'), 0),
    coalesce(sum(e.gross_minor) filter (where e.status::text in ('pending', 'available', 'paid')), 0),
    count(*) filter (where e.status::text in ('pending', 'available', 'paid')),
    count(*) filter (where e.status::text = 'pending_configuration')
  into v_creator_net, v_creator_pending, v_creator_available, v_creator_paid, v_creator_gross, v_creator_count, v_creator_pending_config
  from public.earnings_ledger e
  where public.finance_in_window(e.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
    and public.finance_profile_match(e.user_id, v_f)
    and (v_cur is null or upper(e.currency::text) = upper(v_cur));

  -- Gifts (100% retained by platform)
  select coalesce(sum(g.total_coins), 0), count(*)
  into v_gift_coins, v_gift_count
  from public.gift_transactions g
  where g.status = 'sent'
    and public.finance_in_window(g.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
    and public.finance_profile_match(g.sender_id, v_f);
  v_gift_value := round(v_gift_coins * v_micros / 10000.0)::bigint;

  -- Frame purchases (100% retained by platform)
  select coalesce(sum(-cl.delta), 0), count(*)
  into v_frame_coins, v_frame_count
  from public.coin_ledger cl
  where cl.entry_type::text = 'frame_purchase' and cl.delta < 0 and cl.status::text = 'completed'
    and public.finance_in_window(cl.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
    and public.finance_profile_match(cl.user_id, v_f);
  v_frame_value := round(v_frame_coins * v_micros / 10000.0)::bigint;

  -- Private photo purchases (platform commission + creator share)
  select
    coalesce(sum(pp.commission_coins), 0), coalesce(sum(pp.seller_coins), 0), coalesce(sum(pp.price_coins), 0), count(*)
  into v_photo_comm_coins, v_photo_seller_coins, v_photo_price_coins, v_photo_count
  from public.private_photo_purchases pp
  where public.finance_in_window(pp.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
    and public.finance_profile_match(pp.buyer_id, v_f);
  v_photo_comm_value := round(v_photo_comm_coins * v_micros / 10000.0)::bigint;
  v_photo_seller_value := round(v_photo_seller_coins * v_micros / 10000.0)::bigint;

  -- Agency commissions (F): realized/payable excluding reversed/rejected
  select
    coalesce(sum(a.commission_amount_minor) filter (where a.ledger_status::text not in ('reversed', 'rejected')), 0),
    coalesce(sum(a.commission_amount_minor) filter (where a.ledger_status::text in ('reversed', 'rejected')), 0),
    count(*) filter (where a.ledger_status::text not in ('reversed', 'rejected'))
  into v_agency_comm, v_agency_reversed, v_agency_count
  from public.agency_commission_ledger a
  where public.finance_in_window(a.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
    and public.finance_profile_match(a.creator_user_id, v_f)
    and (v_cur is null or upper(a.currency_code::text) = upper(v_cur));

  -- VIP subscriptions
  select coalesce(sum(vs.price_minor) filter (where vs.status in ('active', 'grace_period', 'billing_retry', 'cancelled')), 0),
         count(*) filter (where vs.status in ('active', 'grace_period', 'billing_retry', 'cancelled'))
  into v_sub_rev, v_sub_count
  from public.vip_subscriptions vs
  where public.finance_in_window(coalesce(vs.started_at, vs.created_at), p_from, p_to, v_tz, p_hour_from, p_hour_to)
    and public.finance_profile_match(vs.user_id, v_f)
    and (v_cur is null or vs.currency is null or upper(vs.currency) = upper(v_cur))
    and (v_plat is null or vs.platform = case v_plat when 'ios' then 'apple' when 'android' then 'google' else v_plat end);

  -- Coin ledger movements
  select
    coalesce(sum(case when cl.entry_type::text = 'purchase' then cl.delta end), 0),
    coalesce(sum(case when cl.entry_type::text = 'bonus' then cl.delta end), 0),
    coalesce(sum(case when cl.entry_type::text = 'call_spend' and cl.delta < 0 then -cl.delta end), 0),
    coalesce(sum(case when cl.entry_type::text = 'gift_spend' and cl.delta < 0 then -cl.delta end), 0),
    coalesce(sum(case when cl.entry_type::text = 'frame_purchase' and cl.delta < 0 then -cl.delta end), 0),
    coalesce(sum(case when cl.entry_type::text = 'private_photo_purchase' and cl.delta < 0 then -cl.delta end), 0),
    coalesce(sum(case when cl.entry_type::text in ('welcome_bonus', 'task_reward', 'referral_reward', 'identity_reward', 'star_reward') then cl.delta end), 0),
    coalesce(sum(case when cl.entry_type::text = 'admin_adjustment' then cl.delta end), 0),
    count(*)
  into v_coins_purchased, v_coins_bonus, v_call_spend_coins, v_gift_spend_coins, v_frame_spend_coins,
       v_photo_spend_coins, v_coin_bonus_entry, v_coin_admin_net, v_tx_count
  from public.coin_ledger cl
  where cl.status::text = 'completed'
    and public.finance_in_window(cl.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
    and public.finance_profile_match(cl.user_id, v_f);

  v_coins_spent := v_call_spend_coins + v_gift_spend_coins + v_frame_spend_coins + v_photo_spend_coins;
  v_other_coin_revenue := 0;

  v_platform_coin_rev := v_call_comm + v_gift_value + v_frame_value + v_photo_comm_value + v_other_coin_revenue;
  v_platform_net := case when v_fee_complete then v_platform_coin_rev + v_sub_rev - v_agency_comm - v_fees_known else null end;
  v_platform_net_est := v_platform_coin_rev + v_sub_rev - v_agency_comm - v_fees_known - v_fees_est;
  v_net_status := case
    when v_fees_missing > 0 then 'missing_cost'
    when v_fees_schedule_count > 0 then 'estimated_cost'
    else 'realized'
  end;

  -- tx_count: payments created + refunds + coin ledger entries + call charges + withdrawals + agency ledger
  v_tx_count := v_tx_count
    + (select count(*) from public.payments p where public.finance_in_window(p.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to) and public.finance_profile_match(p.user_id, v_f))
    + v_refund_count
    + v_call_settle_count
    + (select count(*) from public.withdrawal_requests w where public.finance_in_window(w.requested_at, p_from, p_to, v_tz, p_hour_from, p_hour_to) and public.finance_profile_match(w.user_id, v_f))
    + (select count(*) from public.agency_commission_ledger a2 where public.finance_in_window(a2.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to) and public.finance_profile_match(a2.creator_user_id, v_f));

  return jsonb_build_object(
    'from_date', p_from,
    'to_date', p_to,
    'timezone', v_tz,
    'gross_payments_minor', v_gross,
    'paid_payment_count', v_paid_count,
    'active_paying_users', v_active_users,
    'avg_user_spend_minor', case when v_active_users > 0 then round(v_gross::numeric / v_active_users)::bigint else 0 end,
    'coin_sales_minor', v_coin_sales,
    'payment_base_coins', v_pay_base_coins,
    'payment_bonus_coins', v_pay_bonus_coins,
    'payment_total_coins', v_pay_total_coins,
    'refunds_minor', v_refund,
    'refund_count', v_refund_count,
    'fees_known_minor', v_fees_known,
    'fees_estimated_minor', v_fees_est,
    'fees_missing_count', v_fees_missing,
    'fees_actual_count', v_fees_actual_count,
    'fees_schedule_count', v_fees_schedule_count,
    'cost_status', v_cost_status,
    'net_payment_revenue_minor', v_net_payment,
    'estimated_net_payment_revenue_minor', v_net_payment_est,
    'call_commission_minor', v_call_comm,
    'call_gross_minor', v_call_gross,
    'call_commission_coins', v_call_comm_coins,
    'call_gross_coins', v_call_gross_coins,
    'call_commission_pending_coins', v_call_comm_pending_coins,
    'call_commission_count', v_call_comm_count
  ) || jsonb_build_object(
    'call_charged_coins', v_call_charged_coins,
    'call_settle_count', v_call_settle_count,
    'creator_net_earnings_minor', v_creator_net,
    'creator_pending_earnings_minor', v_creator_pending,
    'creator_available_earnings_minor', v_creator_available,
    'creator_paid_earnings_minor', v_creator_paid,
    'creator_gross_earnings_minor', v_creator_gross,
    'creator_earning_count', v_creator_count,
    'creator_pending_configuration_count', v_creator_pending_config,
    'gift_coins', v_gift_coins,
    'gift_value_minor', v_gift_value,
    'gift_count', v_gift_count,
    'frame_coins', v_frame_coins,
    'frame_value_minor', v_frame_value,
    'frame_count', v_frame_count,
    'private_photo_commission_coins', v_photo_comm_coins,
    'private_photo_seller_coins', v_photo_seller_coins,
    'private_photo_price_coins', v_photo_price_coins,
    'private_photo_commission_value_minor', v_photo_comm_value,
    'private_photo_seller_value_minor', v_photo_seller_value,
    'private_photo_count', v_photo_count,
    'other_coin_revenue_minor', v_other_coin_revenue,
    'platform_coin_revenue_minor', v_platform_coin_rev,
    'agency_commission_minor', v_agency_comm,
    'agency_commission_reversed_minor', v_agency_reversed,
    'agency_commission_count', v_agency_count
  ) || jsonb_build_object(
    'subscription_revenue_minor', v_sub_rev,
    'subscription_count', v_sub_count,
    'platform_net_earnings_minor', v_platform_net,
    'estimated_platform_net_earnings_minor', v_platform_net_est,
    'platform_net_status', v_net_status,
    'usd_per_coin_micros', v_micros,
    'valuation_basis', jsonb_build_object(
      'gift_frame_photo', 'current usd_per_coin_micros (coin-rate based; consumption tables do not store per-row USD snapshot)',
      'call_commission', 'snapshot stored on commission_ledger / earnings_ledger at settlement',
      'usd_per_coin_micros', v_micros
    ),
    'coins_purchased', v_coins_purchased,
    'coins_bonus', v_coins_bonus,
    'coins_bonus_promotional', v_coin_bonus_entry,
    'coins_admin_adjustment_net', v_coin_admin_net,
    'coins_spent', v_coins_spent,
    'call_spend_coins', v_call_spend_coins,
    'gift_spend_coins', v_gift_spend_coins,
    'frame_spend_coins', v_frame_spend_coins,
    'private_photo_spend_coins', v_photo_spend_coins,
    'tx_count', v_tx_count
  );
end;
$$;

revoke all on function public.finance_revenue_metrics(date, date, text, integer, integer, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Timezones
-- ---------------------------------------------------------------------------
create or replace function public.finance_timezones()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select to_jsonb(array[
    'UTC', 'Europe/Istanbul', 'Europe/London', 'Europe/Berlin', 'Europe/Paris', 'Europe/Madrid', 'Europe/Rome',
    'Europe/Moscow', 'Europe/Amsterdam', 'Europe/Stockholm', 'America/New_York', 'America/Chicago',
    'America/Denver', 'America/Los_Angeles', 'America/Toronto', 'America/Mexico_City', 'America/Sao_Paulo',
    'America/Buenos_Aires', 'America/Bogota', 'Africa/Cairo', 'Africa/Casablanca', 'Africa/Lagos',
    'Africa/Johannesburg', 'Asia/Dubai', 'Asia/Riyadh', 'Asia/Kuwait', 'Asia/Qatar', 'Asia/Baghdad',
    'Asia/Tehran', 'Asia/Karachi', 'Asia/Kolkata', 'Asia/Dhaka', 'Asia/Bangkok', 'Asia/Jakarta',
    'Asia/Kuala_Lumpur', 'Asia/Singapore', 'Asia/Manila', 'Asia/Hong_Kong', 'Asia/Shanghai', 'Asia/Seoul',
    'Asia/Tokyo', 'Australia/Sydney', 'Australia/Melbourne', 'Pacific/Auckland'
  ]::text[]);
$$;
revoke all on function public.finance_timezones() from public, anon;
grant execute on function public.finance_timezones() to authenticated;

-- ---------------------------------------------------------------------------
-- 1) Overview (15 cards + breakdown + breakdowns)
-- ---------------------------------------------------------------------------
create or replace function public.finance_control_overview(
  p_from date default null,
  p_to date default null,
  p_timezone text default 'Europe/Istanbul',
  p_hour_from integer default null,
  p_hour_to integer default null,
  p_filters jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_tz text := public.finance_valid_tz(p_timezone);
  v_today date := (now() at time zone public.finance_valid_tz(p_timezone))::date;
  v_from date; v_to date; v_f jsonb := coalesce(p_filters, '{}'::jsonb);
  v_days int; v_prev_from date; v_prev_to date;
  v_cur jsonb; v_prev jsonb;
  v_today_m jsonb; v_yest_m jsonb; v_daybefore_m jsonb;
  v_week_m jsonb; v_pweek_m jsonb; v_month_m jsonb; v_pmonth_m jsonb;
  v_week_start date; v_pweek_from date; v_pweek_to date;
  v_month_start date; v_pmonth_start date; v_pmonth_from date; v_pmonth_to date;
  v_prev_day date;
  v_cur_str text := nullif(trim(coalesce(p_filters->>'currency','')), '');
  v_prov text := nullif(trim(coalesce(p_filters->>'provider','')), '');
  v_plat text := lower(nullif(trim(coalesce(p_filters->>'platform','')), ''));
  v_pending_withdrawals jsonb; v_completed_withdrawals jsonb; v_completed_withdrawals_prev jsonb;
  v_pending_review jsonb;
  v_countries jsonb; v_platforms jsonb; v_sources jsonb;
  v_pending_amount bigint; v_pending_count int;
  v_cards jsonb;
  v_settings jsonb;
begin
  perform public.admin_require('finance.center.view');
  v_from := coalesce(p_from, v_today);
  v_to := greatest(v_from, coalesce(p_to, v_from));
  if v_to - v_from > 3700 then v_from := v_to - 3700; end if;
  v_days := (v_to - v_from) + 1;
  v_prev_to := v_from - 1;
  v_prev_from := v_prev_to - (v_days - 1);

  v_cur := public.finance_revenue_metrics(v_from, v_to, v_tz, p_hour_from, p_hour_to, v_f);
  v_prev := public.finance_revenue_metrics(v_prev_from, v_prev_to, v_tz, p_hour_from, p_hour_to, v_f);

  v_yest_m := public.finance_revenue_metrics(v_today - 1, v_today - 1, v_tz, null, null, v_f);
  v_today_m := public.finance_revenue_metrics(v_today, v_today, v_tz, null, null, v_f);
  v_daybefore_m := public.finance_revenue_metrics(v_today - 2, v_today - 2, v_tz, null, null, v_f);

  v_week_start := date_trunc('week', v_today)::date;
  v_pweek_from := v_week_start - 7;
  v_pweek_to := v_pweek_from + (v_today - v_week_start);
  v_week_m := public.finance_revenue_metrics(v_week_start, v_today, v_tz, null, null, v_f);
  v_pweek_m := public.finance_revenue_metrics(v_pweek_from, v_pweek_to, v_tz, null, null, v_f);

  v_month_start := date_trunc('month', v_today)::date;
  v_pmonth_start := (date_trunc('month', v_month_start::timestamp) - interval '1 month')::date;
  v_pmonth_from := v_pmonth_start;
  v_pmonth_to := least(v_pmonth_start + (v_today - v_month_start), (v_month_start - 1));
  v_month_m := public.finance_revenue_metrics(v_month_start, v_today, v_tz, null, null, v_f);
  v_pmonth_m := public.finance_revenue_metrics(v_pmonth_from, v_pmonth_to, v_tz, null, null, v_f);

  -- Withdrawals: pending (current outstanding) and completed in period
  select coalesce(jsonb_build_object('amount_minor', coalesce(sum(w.amount_minor), 0), 'count', count(*)), '{}'::jsonb)
  into v_pending_withdrawals
  from public.withdrawal_requests w
  where w.status::text in ('pending', 'under_review', 'approved', 'processing')
    and public.finance_profile_match(w.user_id, v_f)
    and (v_cur_str is null or upper(w.currency::text) = upper(v_cur_str))
    and (v_prov is null or w.provider = v_prov);

  select coalesce(jsonb_build_object('amount_minor', coalesce(sum(w.amount_minor), 0), 'count', count(*)), '{}'::jsonb)
  into v_completed_withdrawals
  from public.withdrawal_requests w
  where w.status::text = 'completed'
    and public.finance_in_window(coalesce(w.resolved_at, w.updated_at, w.requested_at), v_from, v_to, v_tz, p_hour_from, p_hour_to)
    and public.finance_profile_match(w.user_id, v_f)
    and (v_cur_str is null or upper(w.currency::text) = upper(v_cur_str))
    and (v_prov is null or w.provider = v_prov);

  select coalesce(jsonb_build_object('amount_minor', coalesce(sum(w.amount_minor), 0), 'count', count(*)), '{}'::jsonb)
  into v_completed_withdrawals_prev
  from public.withdrawal_requests w
  where w.status::text = 'completed'
    and public.finance_in_window(coalesce(w.resolved_at, w.updated_at, w.requested_at), v_prev_from, v_prev_to, v_tz, p_hour_from, p_hour_to)
    and public.finance_profile_match(w.user_id, v_f)
    and (v_cur_str is null or upper(w.currency::text) = upper(v_cur_str))
    and (v_prov is null or w.provider = v_prov);

  v_pending_amount := coalesce((v_pending_withdrawals->>'amount_minor')::bigint, 0);
  v_pending_count := coalesce((v_pending_withdrawals->>'count')::int, 0);

  -- Pending review counters
  select jsonb_build_object(
    'pending_withdrawals_count', (select count(*) from public.withdrawal_requests where status::text in ('pending', 'under_review', 'approved', 'processing')),
    'pending_withdrawals_amount_minor', (select coalesce(sum(amount_minor), 0) from public.withdrawal_requests where status::text in ('pending', 'under_review', 'approved', 'processing')),
    'pending_payments_count', (select count(*) from public.payments where status::text in ('pending', 'requires_action')),
    'pending_creator_earnings_minor', (select coalesce(sum(net_minor), 0) from public.earnings_ledger where status::text = 'pending'),
    'pending_creator_earnings_count', (select count(*) from public.earnings_ledger where status::text = 'pending'),
    'pending_configuration_commissions_count', (select count(*) from public.commission_ledger where status::text = 'pending_configuration'),
    'paid_without_coin_credit_count', (
      select count(*) from public.payments p
      where p.status = 'paid' and not exists (
        select 1 from public.coin_ledger cl where cl.payment_id = p.id and cl.entry_type::text = 'purchase' and cl.status::text = 'completed'
      )
    )
  ) into v_pending_review;

  -- Country breakdown
  with pay as (
    select coalesce(nullif(upper(trim(pr.country_code)), ''), 'UNKNOWN') as country_code,
           sum(p.amount_minor) as gross, count(*) as cnt, count(distinct p.user_id) as users
    from public.payments p
    left join public.profiles pr on pr.id = p.user_id
    cross join lateral public.finance_fee_lookup(p.id, p.provider, p.platform, p.amount_minor, p.currency::text) fl
    where p.status = 'paid'
      and public.finance_in_window(coalesce(p.paid_at, p.created_at), v_from, v_to, v_tz, p_hour_from, p_hour_to)
      and public.finance_profile_match(p.user_id, v_f)
      and (v_cur_str is null or upper(p.currency::text) = upper(v_cur_str))
      and (v_plat is null or p.platform = v_plat)
      and (v_prov is null or p.provider = v_prov)
    group by 1
  ),
  ref as (
    select coalesce(nullif(upper(trim(pr.country_code)), ''), 'UNKNOWN') as country_code,
           sum(r.amount_minor) as refunds, count(*) as cnt
    from public.payment_refunds r
    join public.payments p on p.id = r.payment_id
    left join public.profiles pr on pr.id = p.user_id
    where public.finance_in_window(r.created_at, v_from, v_to, v_tz, p_hour_from, p_hour_to)
      and public.finance_profile_match(p.user_id, v_f)
      and (v_cur_str is null or upper(p.currency::text) = upper(v_cur_str))
      and (v_plat is null or p.platform = v_plat)
      and (v_prov is null or p.provider = v_prov)
    group by 1
  ),
  comm as (
    select coalesce(nullif(upper(trim(pr.country_code)), ''), 'UNKNOWN') as country_code,
           sum(cm.commission_minor) as commission
    from public.commission_ledger cm
    left join public.profiles pr on pr.id = cm.callee_id
    where cm.status::text = 'accrued'
      and public.finance_in_window(cm.created_at, v_from, v_to, v_tz, p_hour_from, p_hour_to)
      and public.finance_profile_match(cm.callee_id, v_f)
      and (v_cur_str is null or upper(cm.currency::text) = upper(v_cur_str))
    group by 1
  ),
  keys as (
    select country_code from pay
    union select country_code from ref
    union select country_code from comm
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'country_code', k.country_code,
    'gross_payments_minor', coalesce(pa.gross, 0),
    'payment_count', coalesce(pa.cnt, 0),
    'paying_users', coalesce(pa.users, 0),
    'refunds_minor', coalesce(rf.refunds, 0),
    'refund_count', coalesce(rf.cnt, 0),
    'call_commission_minor', coalesce(cm.commission, 0)
  ) order by coalesce(pa.gross, 0) + coalesce(cm.commission, 0) desc), '[]'::jsonb)
  into v_countries
  from keys k
  left join pay pa on pa.country_code = k.country_code
  left join ref rf on rf.country_code = k.country_code
  left join comm cm on cm.country_code = k.country_code;

  -- Platform breakdown
  with pay as (
    select coalesce(p.platform, 'unknown') as platform,
           sum(p.amount_minor) as gross, count(*) as cnt, count(distinct p.user_id) as users
    from public.payments p
    where p.status = 'paid'
      and public.finance_in_window(coalesce(p.paid_at, p.created_at), v_from, v_to, v_tz, p_hour_from, p_hour_to)
      and public.finance_profile_match(p.user_id, v_f)
      and (v_cur_str is null or upper(p.currency::text) = upper(v_cur_str))
      and (v_plat is null or p.platform = v_plat)
      and (v_prov is null or p.provider = v_prov)
    group by 1
  ),
  ref as (
    select coalesce(p.platform, 'unknown') as platform, sum(r.amount_minor) as refunds
    from public.payment_refunds r
    join public.payments p on p.id = r.payment_id
    where public.finance_in_window(r.created_at, v_from, v_to, v_tz, p_hour_from, p_hour_to)
      and public.finance_profile_match(p.user_id, v_f)
      and (v_cur_str is null or upper(p.currency::text) = upper(v_cur_str))
      and (v_plat is null or p.platform = v_plat)
      and (v_prov is null or p.provider = v_prov)
    group by 1
  ),
  sub as (
    select case vs.platform when 'apple' then 'ios' when 'google' then 'android' else coalesce(vs.platform, 'unknown') end as platform,
           sum(vs.price_minor) as subscriptions
    from public.vip_subscriptions vs
    where vs.status in ('active', 'grace_period', 'billing_retry', 'cancelled')
      and public.finance_in_window(coalesce(vs.started_at, vs.created_at), v_from, v_to, v_tz, p_hour_from, p_hour_to)
      and public.finance_profile_match(vs.user_id, v_f)
    group by 1
  ),
  keys as (select platform from pay union select platform from ref union select platform from sub)
  select coalesce(jsonb_agg(jsonb_build_object(
    'platform', k.platform,
    'gross_payments_minor', coalesce(pa.gross, 0),
    'payment_count', coalesce(pa.cnt, 0),
    'paying_users', coalesce(pa.users, 0),
    'refunds_minor', coalesce(rf.refunds, 0),
    'subscription_revenue_minor', coalesce(sb.subscriptions, 0)
  ) order by coalesce(pa.gross, 0) desc), '[]'::jsonb)
  into v_platforms
  from keys k
  left join pay pa on pa.platform = k.platform
  left join ref rf on rf.platform = k.platform
  left join sub sb on sb.platform = k.platform;

  -- Revenue sources (no double counting: cash vs consumption clearly separated)
  v_sources := jsonb_build_array(
    jsonb_build_object(
      'key', 'coin_sales', 'label', 'Coin satışları (tahsil edilen nakit)', 'kind', 'cash',
      'amount_minor', (v_cur->>'gross_payments_minor')::bigint, 'txn_count', (v_cur->>'paid_payment_count')::int,
      'status', 'realized', 'note', 'A — Ödeme sağlayıcıdan tahsil edilen gerçek para. Aynı coinin harcanması ayrıca nakit gelir değildir.',
      'drill', jsonb_build_object('section', 'purchases')
    ),
    jsonb_build_object(
      'key', 'call_commissions', 'label', 'Görüşme platform komisyonu', 'kind', 'consumption',
      'amount_minor', (v_cur->>'call_commission_minor')::bigint, 'txn_count', (v_cur->>'call_commission_count')::int,
      'status', 'realized', 'note', 'E — Tahakkuk eden platform komisyonu (commission_ledger accrued).',
      'drill', jsonb_build_object('section', 'calls')
    ),
    jsonb_build_object(
      'key', 'gifts', 'label', 'Hediyeler (platform payı %100)', 'kind', 'consumption',
      'amount_minor', (v_cur->>'gift_value_minor')::bigint, 'txn_count', (v_cur->>'gift_count')::int,
      'status', 'realized', 'valuation', 'current_coin_rate',
      'note', 'Hediye coinleri alıcıya kazanç yazılmaz; platform payı güncel coin kuru ile değerlenir.',
      'drill', jsonb_build_object('section', 'coin_spending', 'txn_type', 'gift_spend')
    ),
    jsonb_build_object(
      'key', 'frames', 'label', 'Avatar çerçeveleri', 'kind', 'consumption',
      'amount_minor', (v_cur->>'frame_value_minor')::bigint, 'txn_count', (v_cur->>'frame_count')::int,
      'status', 'realized', 'valuation', 'current_coin_rate',
      'note', 'Tamamı platform geliri; güncel coin kuru ile değerlenir.',
      'drill', jsonb_build_object('section', 'coin_spending', 'txn_type', 'frame_purchase')
    ),
    jsonb_build_object(
      'key', 'private_photos', 'label', 'Özel fotoğraf platform komisyonu', 'kind', 'consumption',
      'amount_minor', (v_cur->>'private_photo_commission_value_minor')::bigint,
      'txn_count', (v_cur->>'private_photo_count')::int,
      'status', 'realized', 'valuation', 'current_coin_rate',
      'note', 'Satıcı payı hariç platform komisyonu; güncel coin kuru ile değerlenir.',
      'drill', jsonb_build_object('section', 'coin_spending', 'txn_type', 'private_photo_purchase')
    ),
    jsonb_build_object(
      'key', 'subscriptions', 'label', 'VIP abonelikler', 'kind', 'cash',
      'amount_minor', (v_cur->>'subscription_revenue_minor')::bigint, 'txn_count', (v_cur->>'subscription_count')::int,
      'status', 'realized', 'note', 'Mağaza abonelik kayıtları (varsa).',
      'drill', jsonb_build_object('section', 'purchases')
    ),
    jsonb_build_object(
      'key', 'other', 'label', 'Diğer coin harcama gelirleri', 'kind', 'consumption',
      'amount_minor', (v_cur->>'other_coin_revenue_minor')::bigint, 'txn_count', 0,
      'status', 'realized', 'note', 'Sınıflandırılmamış platform coin geliri (varsa).',
      'drill', jsonb_build_object('section', 'coin_spending')
    )
  );

  -- 15 main cards
  v_cards := jsonb_build_array(
    public.finance_card('total_gross_revenue', 'Toplam Brüt Gelir',
      (v_cur->>'gross_payments_minor')::numeric, (v_prev->>'gross_payments_minor')::numeric, 'money', 'ok',
      'A — Başarıyla tahsil edilen gerçek ödemeler (paid).', jsonb_build_object('section', 'purchases', 'status', 'paid')),
    public.finance_card('total_net_platform_revenue', 'Toplam Net Platform Geliri',
      (v_cur->>'platform_net_earnings_minor')::numeric, (v_prev->>'platform_net_earnings_minor')::numeric, 'money',
      (v_cur->>'platform_net_status'),
      'G — Tüketim geliri + abonelik − ajans komisyonu − ödeme maliyetleri. Coin satış nakdi tekrar eklenmez.',
      jsonb_build_object('section', 'revenue'),
      (v_cur->>'estimated_platform_net_earnings_minor')::numeric),
    public.finance_card('today_revenue', 'Bugünkü Gelir',
      (v_today_m->>'gross_payments_minor')::numeric, (v_yest_m->>'gross_payments_minor')::numeric, 'money', 'ok',
      'Bugün tahsil edilen brüt ödeme geliri (yerel gün).', jsonb_build_object('section', 'purchases', 'preset', 'today')),
    public.finance_card('yesterday_revenue', 'Dünkü Gelir',
      (v_yest_m->>'gross_payments_minor')::numeric, (v_daybefore_m->>'gross_payments_minor')::numeric, 'money', 'ok',
      'Dün tahsil edilen brüt ödeme geliri.', jsonb_build_object('section', 'purchases', 'preset', 'yesterday')),
    public.finance_card('week_revenue', 'Bu Haftaki Gelir',
      (v_week_m->>'gross_payments_minor')::numeric, (v_pweek_m->>'gross_payments_minor')::numeric, 'money', 'ok',
      'Pazartesiden bugüne; önceki haftanın aynı gün aralığı ile karşılaştırılır.', jsonb_build_object('section', 'purchases', 'preset', 'this_week')),
    public.finance_card('month_revenue', 'Bu Aylık Gelir',
      (v_month_m->>'gross_payments_minor')::numeric, (v_pmonth_m->>'gross_payments_minor')::numeric, 'money', 'ok',
      'Ay başından bugüne; önceki ayın aynı gün aralığı ile karşılaştırılır.', jsonb_build_object('section', 'purchases', 'preset', 'this_month')),
    public.finance_card('coin_sales_revenue', 'Toplam Coin Satış Geliri',
      (v_cur->>'coin_sales_minor')::numeric, (v_prev->>'coin_sales_minor')::numeric, 'money', 'ok',
      'Coin paketi satışlarından tahsil edilen nakit (A).', jsonb_build_object('section', 'purchases')),
    public.finance_card('call_commission_revenue', 'Görüşmelerden Kazanılan Platform Komisyonu',
      (v_cur->>'call_commission_minor')::numeric, (v_prev->>'call_commission_minor')::numeric, 'money', 'ok',
      'E — Tahakkuk eden görüşme komisyonu (pending_configuration hariç).', jsonb_build_object('section', 'calls')),
    public.finance_card('total_refunds', 'Toplam İade Tutarı',
      (v_cur->>'refunds_minor')::numeric, (v_prev->>'refunds_minor')::numeric, 'money', 'ok',
      'B — Dönemde kaydedilen ödeme iadeleri.', jsonb_build_object('section', 'refunds')),
    public.finance_card('payment_provider_fees', 'Ödeme Sağlayıcı Kesintileri',
      ((v_cur->>'fees_known_minor')::numeric + (v_cur->>'fees_estimated_minor')::numeric),
      ((v_prev->>'fees_known_minor')::numeric + (v_prev->>'fees_estimated_minor')::numeric), 'money',
      (v_cur->>'cost_status'),
      'C — Gerçek kesinti kayıtları + maliyet şeması tahminleri. Eksik kayıt varsa net kazanç kesinleşmez.',
      jsonb_build_object('section', 'refunds'),
      (v_cur->>'fees_estimated_minor')::numeric),
    public.finance_card('agency_commissions', 'Ajans Komisyonları',
      (v_cur->>'agency_commission_minor')::numeric, (v_prev->>'agency_commission_minor')::numeric, 'money', 'ok',
      'F — Ajans komisyon defteri (reversed/rejected hariç).', jsonb_build_object('section', 'agencies')),
    public.finance_card('pending_payments', 'Bekleyen Ödemeler',
      v_pending_amount, null, 'money', case when v_pending_count > 0 then 'pending' else 'ok' end,
      'Şu anda bekleyen/incelenen/onaylı/işlemdeki para çekme talepleri (' || v_pending_count::text || ' adet).',
      jsonb_build_object('section', 'refunds', 'withdrawal_status', 'pending')),
    public.finance_card('completed_payments', 'Tamamlanan Ödemeler',
      (v_completed_withdrawals->>'amount_minor')::numeric, (v_completed_withdrawals_prev->>'amount_minor')::numeric, 'money', 'ok',
      'Dönemde tamamlanan para çekme ödemeleri (' || coalesce((v_completed_withdrawals->>'count')::text, '0') || ' adet).',
      jsonb_build_object('section', 'refunds', 'withdrawal_status', 'completed')),
    public.finance_card('active_paying_users', 'Toplam Aktif Ödeme Yapan Kullanıcı',
      (v_cur->>'active_paying_users')::numeric, (v_prev->>'active_paying_users')::numeric, 'number', 'ok',
      'Dönemde en az bir başarılı ödeme yapan tekil kullanıcı.', jsonb_build_object('section', 'users', 'sort', 'spend_cash')),
    public.finance_card('avg_user_spend', 'Ortalama Kullanıcı Harcaması',
      (v_cur->>'avg_user_spend_minor')::numeric, (v_prev->>'avg_user_spend_minor')::numeric, 'money', 'ok',
      'Brüt ödeme geliri / aktif ödeme yapan kullanıcı sayısı.', jsonb_build_object('section', 'users', 'sort', 'spend_cash'))
  );

  select jsonb_build_object(
    'commission_rate_bps', fs.commission_rate_bps,
    'usd_per_coin_micros', fs.usd_per_coin_micros,
    'bonus_spend_first', fs.bonus_spend_first,
    'min_withdrawal_minor', fs.min_withdrawal_minor,
    'max_withdrawal_minor', fs.max_withdrawal_minor,
    'payout_provider', fs.payout_provider,
    'reporting_timezone', to_jsonb(fs.reporting_timezone)
  ) into v_settings
  from public.finance_settings fs order by fs.id limit 1;

  return jsonb_build_object(
    'range', jsonb_build_object(
      'from_date', v_from, 'to_date', v_to, 'timezone', v_tz,
      'hour_from', p_hour_from, 'hour_to', p_hour_to,
      'prev_from_date', v_prev_from, 'prev_to_date', v_prev_to,
      'days', v_days, 'filters', v_f, 'generated_at', now()
    ),
    'cards', v_cards,
    'breakdown', v_cur || jsonb_build_object('previous', v_prev),
    'revenue_sources', v_sources,
    'country_breakdown', v_countries,
    'platform_breakdown', v_platforms,
    'withdrawals', jsonb_build_object('pending', v_pending_withdrawals, 'completed', v_completed_withdrawals, 'completed_previous', v_completed_withdrawals_prev),
    'pending_review', v_pending_review,
    'settings', coalesce(v_settings, '{}'::jsonb),
    'definitions', jsonb_build_object(
      'A', 'Brüt ödeme geliri: başarıyla tahsil edilen gerçek ödemeler (paid).',
      'B', 'İade ve iptaller: dönemde kaydedilen payment_refunds.',
      'C', 'Ödeme maliyetleri: gerçek ücret kaydı varsa o, yoksa aktif ücret şeması tahmini, o da yoksa eksik.',
      'D', 'Net ödeme geliri = A − B − C (yalnızca tüm ödemelerde gerçek maliyet kaydı varsa kesinleşir).',
      'E', 'Görüşme komisyonu: commission_ledger üzerinde accrued durumdaki komisyon_minor.',
      'F', 'Ajans komisyonu: agency_commission_ledger (reversed/rejected hariç).',
      'G', 'Platform net kazancı = gerçekleşen coin tüketim geliri (E + hediye + çerçeve + özel fotoğraf komisyonu + diğer) + abonelik geliri − F − C. Coin satış nakdi bu toplama ikinci kez eklenmez.',
      'coin_measures', 'Coin satışı (nakit), coin bakiyesi, kazanılan coin ve harcanan coin farklı ölçülerdir; birbirine eklenmez.',
      'cost_warning', 'C eksik veya şema tahminiyse D ve G gerçekleşmiş net olarak gösterilmez; tahmini değer ayrı alanda sunulur.'
    )
  );
end;
$$;

revoke all on function public.finance_control_overview(date, date, text, integer, integer, jsonb) from public, anon;
grant execute on function public.finance_control_overview(date, date, text, integer, integer, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 2) Live snapshot + event feed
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
  v_user uuid := public.finance_try_uuid(v_f->>'user_id');
  v_platform text := lower(nullif(trim(coalesce(v_f->>'platform', '')), ''));
  v_currency text := nullif(trim(coalesce(v_f->>'currency', '')), '');
  v_has_more boolean := false;
begin
  perform public.admin_require('finance.center.view');

  if v_f ? 'event_types' and jsonb_typeof(v_f->'event_types') = 'array' then
    select array_agg(value #>> '{}') into v_evt_types from jsonb_array_elements(v_f->'event_types');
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
    (select max(created_at) from public.withdrawal_requests)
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

  if p_after_id is not null then
    with picked as (
      select fe.*, pr.username as user_name, cpr.username as counterparty_name
      from public.finance_events fe
      left join public.profiles pr on pr.id = fe.user_id
      left join public.profiles cpr on cpr.id = fe.counterparty_user_id
      where fe.id > p_after_id
        and (v_evt_type is null or fe.event_type = v_evt_type)
        and (v_evt_types is null or fe.event_type = any(v_evt_types))
        and (v_sev is null or fe.severity = v_sev)
        and (v_user is null or fe.user_id = v_user or fe.counterparty_user_id = v_user)
        and (v_currency is null or upper(coalesce(fe.currency, '')) = upper(v_currency))
        and (v_platform is null or lower(coalesce(fe.payload->>'platform', '')) = v_platform)
        and (v_search is null or lower(coalesce(pr.username, '')) like '%' || v_search || '%'
             or lower(coalesce(cpr.username, '')) like '%' || v_search || '%'
             or lower(coalesce(fe.title, '')) like '%' || v_search || '%'
             or lower(coalesce(fe.ref_id, '')) like '%' || v_search || '%'
             or fe.ref_id = v_search)
      order by fe.id asc
      limit v_lim + 1
    )
    select
      coalesce(jsonb_agg(to_jsonb(p) - 'user_name' - 'counterparty_name' || jsonb_build_object('user_name', p.user_name, 'counterparty_name', p.counterparty_name) order by p.id asc) filter (where rn <= v_lim), '[]'::jsonb),
      bool_or(rn > v_lim) is true
    into v_events, v_has_more
    from (
      select picked.*, row_number() over (order by id asc) as rn from picked
    ) p;
  else
    with picked as (
      select fe.*, pr.username as user_name, cpr.username as counterparty_name
      from public.finance_events fe
      left join public.profiles pr on pr.id = fe.user_id
      left join public.profiles cpr on cpr.id = fe.counterparty_user_id
      where (v_evt_type is null or fe.event_type = v_evt_type)
        and (v_evt_types is null or fe.event_type = any(v_evt_types))
        and (v_sev is null or fe.severity = v_sev)
        and (v_user is null or fe.user_id = v_user or fe.counterparty_user_id = v_user)
        and (v_currency is null or upper(coalesce(fe.currency, '')) = upper(v_currency))
        and (v_platform is null or lower(coalesce(fe.payload->>'platform', '')) = v_platform)
        and (v_search is null or lower(coalesce(pr.username, '')) like '%' || v_search || '%'
             or lower(coalesce(cpr.username, '')) like '%' || v_search || '%'
             or lower(coalesce(fe.title, '')) like '%' || v_search || '%'
             or lower(coalesce(fe.ref_id, '')) like '%' || v_search || '%'
             or fe.ref_id = v_search)
      order by fe.id desc
      limit v_lim + 1
    )
    select
      coalesce(jsonb_agg(to_jsonb(p) - 'user_name' - 'counterparty_name' || jsonb_build_object('user_name', p.user_name, 'counterparty_name', p.counterparty_name) order by p.id desc) filter (where rn <= v_lim), '[]'::jsonb),
      bool_or(rn > v_lim) is true
    into v_events, v_has_more
    from (
      select picked.*, row_number() over (order by id desc) as rn from picked
    ) p;
  end if;

  v_has_more := coalesce(v_has_more, false);

  return jsonb_build_object(
    'server_now', now(),
    'timezone', v_tz,
    'today_date', v_today,
    'today_event_count', v_today_event_count,
    'today_revenue_minor', (v_today_m->>'gross_payments_minor')::bigint,
    'today_platform_coin_revenue_minor', (v_today_m->>'platform_coin_revenue_minor')::bigint,
    'today_net_payment_revenue_minor', (v_today_m->>'net_payment_revenue_minor')::bigint,
    'today_platform_net_earnings_minor', (v_today_m->>'platform_net_earnings_minor')::bigint,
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
-- 3) Income series (hour / day / week / month / year buckets with gap filling)
-- ---------------------------------------------------------------------------
create or replace function public.finance_income_series(
  p_from date default null,
  p_to date default null,
  p_granularity text default 'day',
  p_timezone text default 'Europe/Istanbul',
  p_hour_from integer default null,
  p_hour_to integer default null,
  p_filters jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_tz text := public.finance_valid_tz(p_timezone);
  v_today date := (now() at time zone finance_valid_tz(p_timezone))::date;
  v_from date; v_to date; v_f jsonb := coalesce(p_filters, '{}'::jsonb);
  v_gran text := lower(coalesce(p_granularity, 'day'));
  v_step interval;
  v_first timestamp; v_last timestamp;
  v_bucket_count int;
  v_cur text := nullif(trim(coalesce(p_filters->>'currency', '')), '');
  v_plat text := lower(nullif(trim(coalesce(p_filters->>'platform', '')), ''));
  v_prov text := nullif(trim(coalesce(p_filters->>'provider', '')), '');
  v_txn text := nullif(trim(coalesce(p_filters->>'txn_id', '')), '');
  v_micros bigint;
  v_buckets jsonb;
  v_totals jsonb;
begin
  perform public.admin_require('finance.center.view');
  if v_gran not in ('hour', 'day', 'week', 'month', 'year') then
    raise exception 'invalid_granularity';
  end if;
  v_from := coalesce(p_from, v_today);
  v_to := greatest(v_from, coalesce(p_to, v_from));
  if v_gran = 'hour' and (v_to - v_from) > 62 then
    raise exception 'range_too_large_for_hourly';
  end if;
  if v_gran = 'day' and (v_to - v_from) > 1100 then
    raise exception 'range_too_large_for_daily';
  end if;
  if v_gran = 'week' and (v_to - v_from) > 3650 then
    raise exception 'range_too_large_for_weekly';
  end if;

  v_step := case v_gran when 'hour' then interval '1 hour' when 'day' then interval '1 day'
    when 'week' then interval '1 week' when 'month' then interval '1 month' else interval '1 year' end;
  v_first := date_trunc(v_gran, v_from::timestamp);
  v_last := date_trunc(v_gran, v_to::timestamp);
  v_bucket_count := (select count(*) from generate_series(v_first, v_last, v_step));
  if v_bucket_count > 1500 then
    raise exception 'too_many_buckets';
  end if;

  select coalesce(usd_per_coin_micros, 10000) into v_micros from public.finance_settings order by id limit 1;
  v_micros := coalesce(v_micros, 10000);

  with b as (
    select gs as bucket_start,
      case v_gran
        when 'hour' then to_char(gs, 'YYYY-MM-DD HH24:00')
        when 'day' then to_char(gs, 'YYYY-MM-DD')
        when 'week' then to_char(gs, 'YYYY-MM-DD')
        when 'month' then to_char(gs, 'YYYY-MM')
        else to_char(gs, 'YYYY')
      end as bucket_label,
      case v_gran
        when 'hour' then to_char(gs, 'DD.MM HH24:00')
        when 'day' then to_char(gs, 'DD.MM')
        when 'week' then to_char(gs, 'DD.MM')
        when 'month' then to_char(gs, 'MM.YYYY')
        else to_char(gs, 'YYYY')
      end as bucket_short,
      to_char(gs, 'YYYY-MM-DD"T"HH24:MI:SS') as bucket_key
    from generate_series(v_first, v_last, v_step) gs
  ),
  pay as (
    select date_trunc(v_gran, (coalesce(p.paid_at, p.created_at) at time zone v_tz)) as bucket_start,
      coalesce(sum(p.amount_minor), 0) as gross,
      count(*) as pay_count,
      count(distinct p.user_id) as users,
      coalesce(sum(p.base_coins), 0) as base_coins,
      coalesce(sum(p.bonus_coins), 0) as bonus_coins,
      coalesce(sum(case when fl.fee_source in ('actual', 'manual') then fl.fee_minor end), 0) as fees_known,
      coalesce(sum(case when fl.fee_source = 'schedule' then fl.fee_minor end), 0) as fees_est,
      count(*) filter (where fl.fee_source = 'missing') as fees_missing,
      count(*) filter (where fl.fee_source = 'schedule') as fees_sched_cnt
    from public.payments p
    cross join lateral public.finance_fee_lookup(p.id, p.provider, p.platform, p.amount_minor, p.currency::text) fl
    where p.status = 'paid'
      and public.finance_in_window(coalesce(p.paid_at, p.created_at), v_from, v_to, v_tz, p_hour_from, p_hour_to)
      and public.finance_profile_match(p.user_id, v_f)
      and (v_cur is null or upper(p.currency::text) = upper(v_cur))
      and (v_plat is null or p.platform = v_plat)
      and (v_prov is null or p.provider = v_prov)
      and (v_txn is null or p.id::text = v_txn or coalesce(p.provider_payment_id, '') = v_txn)
    group by 1
  ),
  ref as (
    select date_trunc(v_gran, (r.created_at at time zone v_tz)) as bucket_start,
      coalesce(sum(r.amount_minor), 0) as refunds, count(*) as cnt
    from public.payment_refunds r
    join public.payments p on p.id = r.payment_id
    where public.finance_in_window(r.created_at, v_from, v_to, v_tz, p_hour_from, p_hour_to)
      and public.finance_profile_match(p.user_id, v_f)
      and (v_cur is null or upper(p.currency::text) = upper(v_cur))
      and (v_plat is null or p.platform = v_plat)
      and (v_prov is null or p.provider = v_prov)
      and (v_txn is null or p.id::text = v_txn or coalesce(p.provider_payment_id, '') = v_txn)
    group by 1
  ),
  comm as (
    select date_trunc(v_gran, (cm.created_at at time zone v_tz)) as bucket_start,
      coalesce(sum(cm.commission_minor) filter (where cm.status::text = 'accrued'), 0) as commission,
      coalesce(sum(cm.gross_minor) filter (where cm.status::text = 'accrued'), 0) as gross_minor,
      count(*) filter (where cm.status::text = 'accrued') as cnt
    from public.commission_ledger cm
    where public.finance_in_window(cm.created_at, v_from, v_to, v_tz, p_hour_from, p_hour_to)
      and public.finance_profile_match(cm.callee_id, v_f)
      and (v_cur is null or upper(cm.currency::text) = upper(v_cur))
    group by 1
  ),
  callc as (
    select date_trunc(v_gran, (cc.created_at at time zone v_tz)) as bucket_start,
      count(*) as cnt, coalesce(sum(cc.billed_seconds), 0) as seconds, coalesce(sum(cc.charged_coins), 0) as coins
    from public.call_charges cc
    where public.finance_in_window(cc.created_at, v_from, v_to, v_tz, p_hour_from, p_hour_to)
      and public.finance_profile_match(cc.callee_id, v_f)
      and (v_cur is null or upper(v_cur) = 'USD')
    group by 1
  ),
  earn as (
    select date_trunc(v_gran, (e.created_at at time zone v_tz)) as bucket_start,
      coalesce(sum(e.net_minor) filter (where e.status::text in ('pending', 'available', 'paid')), 0) as net_minor,
      coalesce(sum(e.gross_minor) filter (where e.status::text in ('pending', 'available', 'paid')), 0) as gross_minor,
      count(*) filter (where e.status::text in ('pending', 'available', 'paid')) as cnt
    from public.earnings_ledger e
    where public.finance_in_window(e.created_at, v_from, v_to, v_tz, p_hour_from, p_hour_to)
      and public.finance_profile_match(e.user_id, v_f)
      and (v_cur is null or upper(e.currency::text) = upper(v_cur))
    group by 1
  ),
  gift as (
    select date_trunc(v_gran, (g.created_at at time zone v_tz)) as bucket_start,
      coalesce(sum(g.total_coins), 0) as coins, count(*) as cnt
    from public.gift_transactions g
    where g.status = 'sent'
      and public.finance_in_window(g.created_at, v_from, v_to, v_tz, p_hour_from, p_hour_to)
      and public.finance_profile_match(g.sender_id, v_f)
    group by 1
  ),
  frame as (
    select date_trunc(v_gran, (cl.created_at at time zone v_tz)) as bucket_start,
      coalesce(sum(-cl.delta), 0) as coins, count(*) as cnt
    from public.coin_ledger cl
    where cl.entry_type::text = 'frame_purchase' and cl.delta < 0 and cl.status::text = 'completed'
      and public.finance_in_window(cl.created_at, v_from, v_to, v_tz, p_hour_from, p_hour_to)
      and public.finance_profile_match(cl.user_id, v_f)
    group by 1
  ),
  photo as (
    select date_trunc(v_gran, (pp.created_at at time zone v_tz)) as bucket_start,
      coalesce(sum(pp.commission_coins), 0) as comm_coins,
      coalesce(sum(pp.seller_coins), 0) as seller_coins,
      count(*) as cnt
    from public.private_photo_purchases pp
    where public.finance_in_window(pp.created_at, v_from, v_to, v_tz, p_hour_from, p_hour_to)
      and public.finance_profile_match(pp.buyer_id, v_f)
    group by 1
  ),
  ag as (
    select date_trunc(v_gran, (a.created_at at time zone v_tz)) as bucket_start,
      coalesce(sum(a.commission_amount_minor) filter (where a.ledger_status::text not in ('reversed', 'rejected')), 0) as commission,
      count(*) filter (where a.ledger_status::text not in ('reversed', 'rejected')) as cnt
    from public.agency_commission_ledger a
    where public.finance_in_window(a.created_at, v_from, v_to, v_tz, p_hour_from, p_hour_to)
      and public.finance_profile_match(a.creator_user_id, v_f)
      and (v_cur is null or upper(a.currency_code::text) = upper(v_cur))
    group by 1
  ),
  sub as (
    select date_trunc(v_gran, (coalesce(vs.started_at, vs.created_at) at time zone v_tz)) as bucket_start,
      coalesce(sum(vs.price_minor), 0) as revenue, count(*) as cnt
    from public.vip_subscriptions vs
    where vs.status in ('active', 'grace_period', 'billing_retry', 'cancelled')
      and public.finance_in_window(coalesce(vs.started_at, vs.created_at), v_from, v_to, v_tz, p_hour_from, p_hour_to)
      and public.finance_profile_match(vs.user_id, v_f)
      and (v_cur is null or vs.currency is null or upper(vs.currency) = upper(v_cur))
      and (v_plat is null or vs.platform = case v_plat when 'ios' then 'apple' when 'android' then 'google' else v_plat end)
    group by 1
  ),
  coin as (
    select date_trunc(v_gran, (cl.created_at at time zone v_tz)) as bucket_start,
      coalesce(sum(case when cl.entry_type::text = 'purchase' then cl.delta end), 0) as purchased,
      coalesce(sum(case when cl.entry_type::text in ('bonus', 'welcome_bonus', 'task_reward', 'referral_reward', 'identity_reward', 'star_reward') then cl.delta end), 0) as bonus,
      coalesce(sum(case when cl.entry_type::text = 'call_spend' and cl.delta < 0 then -cl.delta end), 0) as call_spend,
      coalesce(sum(case when cl.entry_type::text = 'gift_spend' and cl.delta < 0 then -cl.delta end), 0) as gift_spend,
      coalesce(sum(case when cl.entry_type::text = 'frame_purchase' and cl.delta < 0 then -cl.delta end), 0) as frame_spend,
      coalesce(sum(case when cl.entry_type::text = 'private_photo_purchase' and cl.delta < 0 then -cl.delta end), 0) as photo_spend,
      count(*) as cnt
    from public.coin_ledger cl
    where cl.status::text = 'completed'
      and public.finance_in_window(cl.created_at, v_from, v_to, v_tz, p_hour_from, p_hour_to)
      and public.finance_profile_match(cl.user_id, v_f)
    group by 1
  ),
  merged as (
    select
      b.bucket_start, b.bucket_key, b.bucket_label, b.bucket_short,
      coalesce(pay.gross, 0)::bigint as gross_payments_minor,
      coalesce(pay.pay_count, 0) as payments_count,
      coalesce(pay.users, 0) as active_users,
      coalesce(ref.refunds, 0)::bigint as refunds_minor,
      coalesce(ref.cnt, 0) as refunds_count,
      coalesce(pay.fees_known, 0)::bigint as fees_known_minor,
      coalesce(pay.fees_est, 0)::bigint as fees_estimated_minor,
      coalesce(pay.fees_missing, 0) as fees_missing_count,
      coalesce(pay.fees_sched_cnt, 0) as fees_schedule_count,
      coalesce(comm.commission, 0)::bigint as call_commission_minor,
      coalesce(comm.gross_minor, 0)::bigint as call_gross_minor,
      coalesce(comm.cnt, 0) as call_commission_count,
      coalesce(callc.cnt, 0) as call_count,
      coalesce(callc.seconds, 0)::bigint as call_seconds,
      coalesce(callc.coins, 0)::bigint as call_charged_coins,
      coalesce(earn.net_minor, 0)::bigint as creator_earnings_minor,
      coalesce(earn.gross_minor, 0)::bigint as creator_gross_minor,
      coalesce(earn.cnt, 0) as creator_earning_count,
      coalesce(gift.coins, 0)::bigint as gift_coins,
      round(coalesce(gift.coins, 0) * v_micros / 10000.0)::bigint as gift_value_minor,
      coalesce(gift.cnt, 0) as gift_count,
      coalesce(frame.coins, 0)::bigint as frame_coins,
      round(coalesce(frame.coins, 0) * v_micros / 10000.0)::bigint as frame_value_minor,
      coalesce(photo.comm_coins, 0) as photo_commission_coins,
      round(coalesce(photo.comm_coins, 0) * v_micros / 10000.0)::bigint as photo_commission_value_minor,
      round(coalesce(photo.seller_coins, 0) * v_micros / 10000.0)::bigint as photo_seller_value_minor,
      coalesce(photo.cnt, 0) as photo_count,
      coalesce(ag.commission, 0)::bigint as agency_commission_minor,
      coalesce(ag.cnt, 0) as agency_commission_count,
      coalesce(sub.revenue, 0)::bigint as subscription_revenue_minor,
      coalesce(sub.cnt, 0) as subscription_count,
      coalesce(coin.purchased, 0)::bigint as coins_purchased,
      coalesce(coin.bonus, 0)::bigint as coins_bonus,
      (coalesce(coin.call_spend, 0) + coalesce(coin.gift_spend, 0) + coalesce(coin.frame_spend, 0) + coalesce(coin.photo_spend, 0))::bigint as coins_spent,
      coalesce(coin.cnt, 0) as coin_ledger_count,
      (coalesce(pay.base_coins, 0) + coalesce(pay.bonus_coins, 0))::bigint as coins_sold
    from b
    left join pay on pay.bucket_start = b.bucket_start
    left join ref on ref.bucket_start = b.bucket_start
    left join comm on comm.bucket_start = b.bucket_start
    left join callc on callc.bucket_start = b.bucket_start
    left join earn on earn.bucket_start = b.bucket_start
    left join gift on gift.bucket_start = b.bucket_start
    left join frame on frame.bucket_start = b.bucket_start
    left join photo on photo.bucket_start = b.bucket_start
    left join ag on ag.bucket_start = b.bucket_start
    left join sub on sub.bucket_start = b.bucket_start
    left join coin on coin.bucket_start = b.bucket_start
  ),
  final as (
    select merged.*,
      (gross_payments_minor - refunds_minor - fees_known_minor - fees_estimated_minor)::bigint as estimated_net_payment_revenue_minor,
      case when fees_missing_count = 0 and fees_schedule_count = 0 then (gross_payments_minor - refunds_minor - fees_known_minor)::bigint else null end as net_payment_revenue_minor,
      (call_commission_minor + gift_value_minor + frame_value_minor + photo_commission_value_minor)::bigint as platform_coin_revenue_minor,
      (call_commission_minor + gift_value_minor + frame_value_minor + photo_commission_value_minor
        + subscription_revenue_minor - agency_commission_minor - fees_known_minor - fees_estimated_minor)::bigint as estimated_platform_net_earnings_minor,
      case when fees_missing_count = 0 and fees_schedule_count = 0
        then (call_commission_minor + gift_value_minor + frame_value_minor + photo_commission_value_minor
          + subscription_revenue_minor - agency_commission_minor - fees_known_minor)::bigint
        else null end as platform_net_earnings_minor,
      case when fees_missing_count > 0 then 'missing_cost' when fees_schedule_count > 0 then 'estimated_cost' else 'realized' end as cost_status
    from merged
  )
  select jsonb_agg(jsonb_build_object(
    'bucket', f.bucket_key,
    'date', to_char(f.bucket_start, 'YYYY-MM-DD'),
    'timestamp', to_char(f.bucket_start, 'YYYY-MM-DD"T"HH24:MI:SS'),
    'label', f.bucket_label,
    'short_label', f.bucket_short,
    'gross_payments_minor', f.gross_payments_minor,
    'coin_sales_minor', f.gross_payments_minor,
    'payments_count', f.payments_count,
    'active_users', f.active_users,
    'refunds_minor', f.refunds_minor,
    'refunds_count', f.refunds_count,
    'fees_known_minor', f.fees_known_minor,
    'fees_estimated_minor', f.fees_estimated_minor,
    'fees_missing_count', f.fees_missing_count,
    'cost_status', f.cost_status,
    'net_payment_revenue_minor', f.net_payment_revenue_minor,
    'estimated_net_payment_revenue_minor', f.estimated_net_payment_revenue_minor,
    'call_commission_minor', f.call_commission_minor,
    'call_gross_minor', f.call_gross_minor,
    'call_commission_count', f.call_commission_count,
    'call_count', f.call_count,
    'call_seconds', f.call_seconds,
    'call_charged_coins', f.call_charged_coins,
    'creator_earnings_minor', f.creator_earnings_minor,
    'creator_gross_minor', f.creator_gross_minor,
    'creator_earning_count', f.creator_earning_count,
    'gift_coins', f.gift_coins,
    'gift_value_minor', f.gift_value_minor,
    'gift_count', f.gift_count,
    'frame_coins', f.frame_coins,
    'frame_value_minor', f.frame_value_minor,
    'photo_commission_coins', f.photo_commission_coins,
    'photo_commission_value_minor', f.photo_commission_value_minor,
    'photo_seller_value_minor', f.photo_seller_value_minor,
    'photo_count', f.photo_count,
    'agency_commission_minor', f.agency_commission_minor,
    'agency_commission_count', f.agency_commission_count,
    'subscription_revenue_minor', f.subscription_revenue_minor,
    'subscription_count', f.subscription_count,
    'platform_coin_revenue_minor', f.platform_coin_revenue_minor,
    'platform_net_earnings_minor', f.platform_net_earnings_minor,
    'estimated_platform_net_earnings_minor', f.estimated_platform_net_earnings_minor,
    'coins_purchased', f.coins_purchased,
    'coins_bonus', f.coins_bonus,
    'coins_sold', f.coins_sold,
    'coins_spent', f.coins_spent,
    'coin_ledger_count', f.coin_ledger_count
  ) order by f.bucket_start)
  into v_buckets
  from final f;

  v_totals := public.finance_revenue_metrics(v_from, v_to, v_tz, p_hour_from, p_hour_to, v_f);

  return jsonb_build_object(
    'range', jsonb_build_object(
      'from_date', v_from, 'to_date', v_to, 'timezone', v_tz, 'granularity', v_gran,
      'hour_from', p_hour_from, 'hour_to', p_hour_to, 'generated_at', now()
    ),
    'buckets', coalesce(v_buckets, '[]'::jsonb),
    'totals', v_totals
  );
end;
$$;

revoke all on function public.finance_income_series(date, date, text, text, integer, integer, jsonb) from public, anon;
grant execute on function public.finance_income_series(date, date, text, text, integer, integer, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Daily revenue report (Tarih | Coin Satışı | Görüşme Geliri | Diğer Gelir | Net Platform Geliri)
-- ---------------------------------------------------------------------------
create or replace function public.finance_daily_report(
  p_from date default null,
  p_to date default null,
  p_timezone text default 'Europe/Istanbul',
  p_hour_from integer default null,
  p_hour_to integer default null,
  p_filters jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_series jsonb;
  v_rows jsonb;
  v_tz text := public.finance_valid_tz(p_timezone);
begin
  perform public.admin_require('finance.center.view');
  v_series := public.finance_income_series(p_from, p_to, 'day', v_tz, p_hour_from, p_hour_to, p_filters);
  select coalesce(jsonb_agg(jsonb_build_object(
    'date', b->>'date',
    'coin_sales_minor', (b->>'gross_payments_minor')::bigint,
    'payments_count', (b->>'payments_count')::int,
    'call_commission_minor', (b->>'call_commission_minor')::bigint,
    'call_gross_minor', (b->>'call_gross_minor')::bigint,
    'call_count', (b->>'call_count')::int,
    'other_revenue_minor', ((b->>'gift_value_minor')::bigint + (b->>'frame_value_minor')::bigint + (b->>'photo_commission_value_minor')::bigint),
    'other_breakdown', jsonb_build_object(
      'gifts_minor', (b->>'gift_value_minor')::bigint,
      'frames_minor', (b->>'frame_value_minor')::bigint,
      'private_photos_minor', (b->>'photo_commission_value_minor')::bigint
    ),
    'platform_coin_revenue_minor', (b->>'platform_coin_revenue_minor')::bigint,
    'refunds_minor', (b->>'refunds_minor')::bigint,
    'fees_known_minor', (b->>'fees_known_minor')::bigint,
    'fees_estimated_minor', (b->>'fees_estimated_minor')::bigint,
    'fees_missing_count', (b->>'fees_missing_count')::int,
    'cost_status', b->>'cost_status',
    'net_payment_revenue_minor', (b->'net_payment_revenue_minor'),
    'estimated_net_payment_revenue_minor', (b->>'estimated_net_payment_revenue_minor')::bigint,
    'creator_earnings_minor', (b->>'creator_earnings_minor')::bigint,
    'agency_commission_minor', (b->>'agency_commission_minor')::bigint,
    'subscription_revenue_minor', (b->>'subscription_revenue_minor')::bigint,
    'platform_net_earnings_minor', (b->'platform_net_earnings_minor'),
    'estimated_platform_net_earnings_minor', (b->>'estimated_platform_net_earnings_minor')::bigint,
    'active_users', (b->>'active_users')::int,
    'coins_purchased', (b->>'coins_purchased')::bigint,
    'coins_bonus', (b->>'coins_bonus')::bigint,
    'coins_spent', (b->>'coins_spent')::bigint
  ) order by b->>'date'), '[]'::jsonb)
  into v_rows
  from jsonb_array_elements(v_series->'buckets') b;
  return jsonb_build_object(
    'range', v_series->'range',
    'rows', v_rows,
    'totals', v_series->'totals',
    'definitions', jsonb_build_object(
      'coin_sales', 'Coin satışı: o gün tahsil edilen ödeme (nakit, A).',
      'call_revenue', 'Görüşme geliri: o gün tahakkuk eden platform komisyonu (E).',
      'other_revenue', 'Diğer gelir: hediye + çerçeve + özel fotoğraf platform payı (güncel coin kuru ile değerlenir).',
      'net_platform', 'Net platform geliri: tüketim geliri + abonelik − ajans komisyonu − bilinen ödeme maliyetleri; maliyet eksikse kesinleşmez.'
    )
  );
end;
$$;

revoke all on function public.finance_daily_report(date, date, text, integer, integer, jsonb) from public, anon;
grant execute on function public.finance_daily_report(date, date, text, integer, integer, jsonb) to authenticated;
