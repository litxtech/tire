-- SIGOCHAT Financial Control Center — user, call, coin purchase/spend queries

-- ---------------------------------------------------------------------------
-- Per-user financial aggregation (internal)
-- ---------------------------------------------------------------------------
create or replace function public.finance_user_financials(
  p_from date, p_to date, p_tz text,
  p_hour_from integer default null, p_hour_to integer default null,
  p_filters jsonb default '{}'::jsonb
) returns table (
  user_id uuid,
  username text,
  public_id text,
  country_code text,
  registered_at timestamptz,
  gross_payments_minor bigint,
  payment_count integer,
  refunds_minor bigint,
  refund_count integer,
  fees_known_minor bigint,
  fees_estimated_minor bigint,
  fees_missing_count integer,
  net_payment_contribution_minor bigint,
  net_payment_status text,
  coins_purchased bigint,
  coins_bonus bigint,
  coins_rewards bigint,
  coins_earned_sales bigint,
  coins_admin_adjustment_net bigint,
  coins_spent bigint,
  call_spend_coins bigint,
  gift_spend_coins bigint,
  frame_spend_coins bigint,
  photo_spend_coins bigint,
  wallet_purchased_coins bigint,
  wallet_bonus_coins bigint,
  wallet_total_coins bigint,
  call_count_caller integer,
  call_count_callee integer,
  call_count_total integer,
  call_duration_seconds bigint,
  call_charged_coins_spent bigint,
  call_charged_coins_earned bigint,
  creator_gross_minor bigint,
  creator_platform_commission_minor bigint,
  creator_net_minor bigint,
  creator_pending_minor bigint,
  creator_available_minor bigint,
  creator_paid_minor bigint,
  creator_reversed_minor bigint,
  caller_call_platform_commission_minor bigint,
  gift_value_minor bigint,
  frame_value_minor bigint,
  photo_commission_value_minor bigint,
  photo_seller_coins bigint,
  photo_seller_value_minor bigint,
  agency_commission_minor bigint,
  verified_net_contribution_minor bigint,
  verified_net_contribution_status text,
  ltv_gross_paid_minor bigint,
  ltv_refunds_minor bigint,
  ltv_net_paid_minor bigint,
  ltv_payment_count integer,
  ltv_first_paid_at timestamptz,
  ltv_last_paid_at timestamptz,
  ltv_status text,
  agency_id uuid,
  agency_name text,
  last_transaction_at timestamptz
)
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_tz text := public.finance_valid_tz(p_tz);
  v_f jsonb := coalesce(p_filters, '{}'::jsonb);
  v_cur text := nullif(trim(coalesce(p_filters->>'currency', '')), '');
  v_plat text := lower(nullif(trim(coalesce(p_filters->>'platform', '')), ''));
  v_prov text := nullif(trim(coalesce(p_filters->>'provider', '')), '');
  v_micros bigint;
begin
  select coalesce(usd_per_coin_micros, 10000) into v_micros from public.finance_settings order by id limit 1;
  v_micros := coalesce(v_micros, 10000);

  return query
  with pay as (
    select p.user_id,
      coalesce(sum(p.amount_minor), 0)::bigint as gross,
      count(*)::int as cnt,
      coalesce(sum(case when fl.fee_source in ('actual', 'manual') then fl.fee_minor else 0 end), 0)::bigint as fees_known,
      coalesce(sum(case when fl.fee_source = 'schedule' then fl.fee_minor else 0 end), 0)::bigint as fees_est,
      (count(*) filter (where fl.fee_source = 'missing'))::int as fees_missing,
      (count(*) filter (where fl.fee_source = 'schedule'))::int as fees_sched
    from public.payments p
    cross join lateral public.finance_fee_lookup(p.id, p.provider, p.platform, p.amount_minor, p.currency::text) fl
    where p.status = 'paid'
      and public.finance_in_window(coalesce(p.paid_at, p.created_at), p_from, p_to, v_tz, p_hour_from, p_hour_to)
      and (v_cur is null or upper(p.currency::text) = upper(v_cur))
      and (v_plat is null or p.platform = v_plat)
      and (v_prov is null or p.provider = v_prov)
    group by p.user_id
  ),
  ref as (
    select p.user_id,
      coalesce(sum(r.amount_minor), 0)::bigint as refunds,
      count(*)::int as cnt
    from public.payment_refunds r
    join public.payments p on p.id = r.payment_id
    where public.finance_in_window(r.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
      and (v_cur is null or upper(p.currency::text) = upper(v_cur))
      and (v_plat is null or p.platform = v_plat)
      and (v_prov is null or p.provider = v_prov)
    group by p.user_id
  ),
  coin as (
    select cl.user_id,
      coalesce(sum(case when cl.entry_type::text = 'purchase' then cl.delta end), 0)::bigint as coins_purchased,
      coalesce(sum(case when cl.entry_type::text in ('bonus', 'welcome_bonus') then cl.delta end), 0)::bigint as coins_bonus,
      coalesce(sum(case when cl.entry_type::text in ('task_reward', 'referral_reward', 'identity_reward', 'star_reward') then cl.delta end), 0)::bigint as coins_rewards,
      coalesce(sum(case when cl.entry_type::text = 'private_photo_sale' then cl.delta end), 0)::bigint as coins_sales,
      coalesce(sum(case when cl.entry_type::text = 'admin_adjustment' then cl.delta end), 0)::bigint as coins_admin,
      coalesce(sum(case when cl.entry_type::text = 'call_spend' and cl.delta < 0 then -cl.delta end), 0)::bigint as call_spend,
      coalesce(sum(case when cl.entry_type::text = 'gift_spend' and cl.delta < 0 then -cl.delta end), 0)::bigint as gift_spend,
      coalesce(sum(case when cl.entry_type::text = 'frame_purchase' and cl.delta < 0 then -cl.delta end), 0)::bigint as frame_spend,
      coalesce(sum(case when cl.entry_type::text = 'private_photo_purchase' and cl.delta < 0 then -cl.delta end), 0)::bigint as photo_spend
    from public.coin_ledger cl
    where cl.status::text = 'completed'
      and public.finance_in_window(cl.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
    group by cl.user_id
  ),
  caller_charge as (
    select cc.caller_id as user_id,
      count(*)::int as cnt,
      coalesce(sum(cc.charged_coins), 0)::bigint as coins,
      coalesce(sum(cm.commission_minor), 0)::bigint as platform_comm
    from public.call_charges cc
    left join public.commission_ledger cm on cm.call_charge_id = cc.id and cm.status::text = 'accrued'
    where public.finance_in_window(cc.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
      and (v_cur is null or upper(v_cur) = 'USD')
    group by cc.caller_id
  ),
  callee_charge as (
    select cc.callee_id as user_id,
      count(*)::int as cnt,
      coalesce(sum(cc.charged_coins), 0)::bigint as coins
    from public.call_charges cc
    where public.finance_in_window(cc.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
      and (v_cur is null or upper(v_cur) = 'USD')
    group by cc.callee_id
  ),
  earn as (
    select e.user_id,
      coalesce(sum(e.gross_minor) filter (where e.status::text in ('pending', 'available', 'paid')), 0)::bigint as gross_minor,
      coalesce(sum(e.commission_minor) filter (where e.status::text in ('pending', 'available', 'paid')), 0)::bigint as commission_minor,
      coalesce(sum(e.net_minor) filter (where e.status::text in ('pending', 'available', 'paid')), 0)::bigint as net_minor,
      coalesce(sum(e.net_minor) filter (where e.status::text = 'pending'), 0)::bigint as pending_minor,
      coalesce(sum(e.net_minor) filter (where e.status::text = 'available'), 0)::bigint as available_minor,
      coalesce(sum(e.net_minor) filter (where e.status::text = 'paid'), 0)::bigint as paid_minor,
      coalesce(sum(e.net_minor) filter (where e.status::text = 'reversed'), 0)::bigint as reversed_minor
    from public.earnings_ledger e
    where public.finance_in_window(e.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
      and (v_cur is null or upper(e.currency::text) = upper(v_cur))
    group by e.user_id
  ),
  comm as (
    select cm.callee_id as user_id,
      coalesce(sum(cm.commission_minor) filter (where cm.status::text = 'accrued'), 0)::bigint as platform_comm
    from public.commission_ledger cm
    where public.finance_in_window(cm.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
      and (v_cur is null or upper(cm.currency::text) = upper(v_cur))
    group by cm.callee_id
  ),
  cp_caller as (
    select c.caller_id as user_id, 1 as cnt, coalesce(c.duration_seconds, 0)::bigint as dur
    from public.calls c
    where c.answered_at is not null
      and public.finance_in_window(c.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
  ),
  cp_callee as (
    select c.callee_id as user_id, 1 as cnt, coalesce(c.duration_seconds, 0)::bigint as dur
    from public.calls c
    where c.answered_at is not null
      and public.finance_in_window(c.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
  ),
  cp_caller_agg as (select user_id, sum(cnt)::int as cnt, sum(dur)::bigint as dur from cp_caller group by user_id),
  cp_callee_agg as (select user_id, sum(cnt)::int as cnt, sum(dur)::bigint as dur from cp_callee group by user_id),
  gift as (
    select g.sender_id as user_id, coalesce(sum(g.total_coins), 0)::bigint as coins, count(*)::int as cnt
    from public.gift_transactions g
    where g.status = 'sent'
      and public.finance_in_window(g.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
    group by g.sender_id
  ),
  photo_buy as (
    select pp.buyer_id as user_id,
      coalesce(sum(pp.commission_coins), 0)::bigint as comm_coins,
      coalesce(sum(pp.price_coins), 0)::bigint as price_coins,
      count(*)::int as cnt
    from public.private_photo_purchases pp
    where public.finance_in_window(pp.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
    group by pp.buyer_id
  ),
  photo_sell as (
    select pp.seller_id as user_id,
      coalesce(sum(pp.seller_coins), 0)::bigint as seller_coins,
      count(*)::int as cnt
    from public.private_photo_purchases pp
    where public.finance_in_window(pp.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
    group by pp.seller_id
  ),
  ag as (
    select a.creator_user_id as user_id,
      coalesce(sum(a.commission_amount_minor), 0)::bigint as commission
    from public.agency_commission_ledger a
    where a.ledger_status::text not in ('reversed', 'rejected')
      and public.finance_in_window(a.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
      and (v_cur is null or upper(a.currency_code::text) = upper(v_cur))
    group by a.creator_user_id
  ),
  ltv_pay as (
    select p.user_id,
      coalesce(sum(p.amount_minor), 0)::bigint as gross,
      count(*)::int as cnt,
      min(coalesce(p.paid_at, p.created_at)) as first_paid_at,
      max(coalesce(p.paid_at, p.created_at)) as last_paid_at,
      coalesce(sum(case when fl.fee_source in ('actual', 'manual') then fl.fee_minor else 0 end), 0)::bigint as fees_known,
      coalesce(sum(case when fl.fee_source = 'schedule' then fl.fee_minor else 0 end), 0)::bigint as fees_est,
      (count(*) filter (where fl.fee_source = 'missing'))::int as fees_missing,
      (count(*) filter (where fl.fee_source = 'schedule'))::int as fees_sched
    from public.payments p
    cross join lateral public.finance_fee_lookup(p.id, p.provider, p.platform, p.amount_minor, p.currency::text) fl
    where p.status = 'paid'
      and (v_cur is null or upper(p.currency::text) = upper(v_cur))
      and (v_plat is null or p.platform = v_plat)
      and (v_prov is null or p.provider = v_prov)
    group by p.user_id
  ),
  ltv_ref as (
    select p.user_id, coalesce(sum(r.amount_minor), 0)::bigint as refunds
    from public.payment_refunds r
    join public.payments p on p.id = r.payment_id
    where (v_cur is null or upper(p.currency::text) = upper(v_cur))
      and (v_plat is null or p.platform = v_plat)
      and (v_prov is null or p.provider = v_prov)
    group by p.user_id
  ),
  activity as (
    select user_id, max(ts) as last_tx from (
      select p.user_id, coalesce(p.paid_at, p.updated_at, p.created_at) as ts
      from public.payments p
      where public.finance_in_window(coalesce(p.paid_at, p.created_at), p_from, p_to, v_tz, p_hour_from, p_hour_to)
      union all
      select cl.user_id, cl.created_at
      from public.coin_ledger cl
      where cl.status::text = 'completed'
        and public.finance_in_window(cl.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
      union all
      select c.caller_id, coalesce(c.ended_at, c.answered_at, c.created_at)
      from public.calls c
      where c.answered_at is not null
        and public.finance_in_window(c.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
      union all
      select c.callee_id, coalesce(c.ended_at, c.answered_at, c.created_at)
      from public.calls c
      where c.answered_at is not null
        and public.finance_in_window(c.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
      union all
      select g.sender_id, g.created_at
      from public.gift_transactions g
      where g.status = 'sent'
        and public.finance_in_window(g.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
      union all
      select pp.buyer_id, pp.created_at
      from public.private_photo_purchases pp
      where public.finance_in_window(pp.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
      union all
      select pp.seller_id, pp.created_at
      from public.private_photo_purchases pp
      where public.finance_in_window(pp.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
    ) a
    group by user_id
  ),
  agency_info as (
    select distinct on (m.creator_user_id)
      m.creator_user_id as user_id, m.agency_id, agn.name as agency_name
    from public.agency_creator_memberships m
    join public.agencies agn on agn.id = m.agency_id
    order by m.creator_user_id, m.created_at desc
  ),
  keys as (
    select user_id from pay
    union select user_id from ref
    union select user_id from coin
    union select user_id from caller_charge
    union select user_id from callee_charge
    union select user_id from earn
    union select user_id from comm
    union select user_id from cp_caller_agg
    union select user_id from cp_callee_agg
    union select user_id from gift
    union select user_id from photo_buy
    union select user_id from photo_sell
    union select user_id from ag
  ),
  merged as (
    select
      k.user_id,
      pr.username::text as username,
      pr.public_id::text as public_id,
      pr.country_code::text as country_code,
      pr.created_at as registered_at,
      coalesce(pay.gross, 0)::bigint as gross_payments_minor,
      coalesce(pay.cnt, 0)::int as payment_count,
      coalesce(ref.refunds, 0)::bigint as refunds_minor,
      coalesce(ref.cnt, 0)::int as refund_count,
      coalesce(pay.fees_known, 0)::bigint as fees_known_minor,
      coalesce(pay.fees_est, 0)::bigint as fees_estimated_minor,
      coalesce(pay.fees_missing, 0)::int as fees_missing_count,
      (coalesce(pay.gross, 0) - coalesce(ref.refunds, 0) - coalesce(pay.fees_known, 0) - coalesce(pay.fees_est, 0))::bigint as net_payment,
      case when coalesce(pay.fees_missing, 0) > 0 then 'missing_cost'
           when coalesce(pay.fees_sched, 0) > 0 then 'estimated_cost'
           else 'complete' end as net_status,
      coalesce(coin.coins_purchased, 0)::bigint as coins_purchased,
      coalesce(coin.coins_bonus, 0)::bigint as coins_bonus,
      coalesce(coin.coins_rewards, 0)::bigint as coins_rewards,
      coalesce(coin.coins_sales, 0)::bigint as coins_earned_sales,
      coalesce(coin.coins_admin, 0)::bigint as coins_admin_adjustment_net,
      (coalesce(coin.call_spend, 0) + coalesce(coin.gift_spend, 0) + coalesce(coin.frame_spend, 0) + coalesce(coin.photo_spend, 0))::bigint as coins_spent,
      coalesce(coin.call_spend, 0)::bigint as call_spend_coins,
      coalesce(coin.gift_spend, 0)::bigint as gift_spend_coins,
      coalesce(coin.frame_spend, 0)::bigint as frame_spend_coins,
      coalesce(coin.photo_spend, 0)::bigint as photo_spend_coins,
      coalesce(cw.purchased_coins, 0)::bigint as wallet_purchased_coins,
      coalesce(cw.bonus_coins, 0)::bigint as wallet_bonus_coins,
      coalesce(cw.total_coins, 0)::bigint as wallet_total_coins,
      coalesce(cpa.cnt, 0)::int as call_count_caller,
      coalesce(cpe.cnt, 0)::int as call_count_callee,
      (coalesce(cpa.cnt, 0) + coalesce(cpe.cnt, 0))::int as call_count_total,
      (coalesce(cpa.dur, 0) + coalesce(cpe.dur, 0))::bigint as call_duration_seconds,
      coalesce(caller_charge.coins, 0)::bigint as call_charged_coins_spent,
      coalesce(callee_charge.coins, 0)::bigint as call_charged_coins_earned,
      coalesce(earn.gross_minor, 0)::bigint as creator_gross_minor,
      coalesce(comm.platform_comm, 0)::bigint as creator_platform_commission_minor,
      coalesce(earn.net_minor, 0)::bigint as creator_net_minor,
      coalesce(earn.pending_minor, 0)::bigint as creator_pending_minor,
      coalesce(earn.available_minor, 0)::bigint as creator_available_minor,
      coalesce(earn.paid_minor, 0)::bigint as creator_paid_minor,
      coalesce(earn.reversed_minor, 0)::bigint as creator_reversed_minor,
      coalesce(caller_charge.platform_comm, 0)::bigint as caller_call_platform_commission_minor,
      round(coalesce(gift.coins, 0) * v_micros / 10000.0)::bigint as gift_value_minor,
      round(coalesce(coin.frame_spend, 0) * v_micros / 10000.0)::bigint as frame_value_minor,
      round(coalesce(photo_buy.comm_coins, 0) * v_micros / 10000.0)::bigint as photo_commission_value_minor,
      coalesce(photo_sell.seller_coins, 0)::bigint as photo_seller_coins,
      round(coalesce(photo_sell.seller_coins, 0) * v_micros / 10000.0)::bigint as photo_seller_value_minor,
      coalesce(ag.commission, 0)::bigint as agency_commission_minor,
      coalesce(lp.gross, 0)::bigint as ltv_gross,
      coalesce(lr.refunds, 0)::bigint as ltv_refunds,
      (coalesce(lp.gross, 0) - coalesce(lr.refunds, 0) - coalesce(lp.fees_known, 0) - coalesce(lp.fees_est, 0))::bigint as ltv_net,
      coalesce(lp.cnt, 0)::int as ltv_cnt,
      lp.first_paid_at,
      lp.last_paid_at,
      case when coalesce(lp.fees_missing, 0) > 0 then 'missing_cost'
           when coalesce(lp.fees_sched, 0) > 0 then 'estimated_cost'
           else 'complete' end as ltv_status,
      ai.agency_id,
      ai.agency_name::text as agency_name,
      act.last_tx
    from keys k
    join public.profiles pr on pr.id = k.user_id
    left join pay on pay.user_id = k.user_id
    left join ref on ref.user_id = k.user_id
    left join coin on coin.user_id = k.user_id
    left join caller_charge on caller_charge.user_id = k.user_id
    left join callee_charge on callee_charge.user_id = k.user_id
    left join earn on earn.user_id = k.user_id
    left join comm on comm.user_id = k.user_id
    left join cp_caller_agg cpa on cpa.user_id = k.user_id
    left join cp_callee_agg cpe on cpe.user_id = k.user_id
    left join gift on gift.user_id = k.user_id
    left join photo_buy on photo_buy.user_id = k.user_id
    left join photo_sell on photo_sell.user_id = k.user_id
    left join ag on ag.user_id = k.user_id
    left join ltv_pay lp on lp.user_id = k.user_id
    left join ltv_ref lr on lr.user_id = k.user_id
    left join public.coin_wallets cw on cw.user_id = k.user_id
    left join agency_info ai on ai.user_id = k.user_id
    left join activity act on act.user_id = k.user_id
    where k.user_id is not null
      and public.finance_profile_match(k.user_id, v_f)
  )
  select
    m.user_id,
    m.username,
    m.public_id,
    m.country_code,
    m.registered_at,
    m.gross_payments_minor,
    m.payment_count,
    m.refunds_minor,
    m.refund_count,
    m.fees_known_minor,
    m.fees_estimated_minor,
    m.fees_missing_count,
    m.net_payment,
    m.net_status,
    m.coins_purchased,
    m.coins_bonus,
    m.coins_rewards,
    m.coins_earned_sales,
    m.coins_admin_adjustment_net,
    m.coins_spent,
    m.call_spend_coins,
    m.gift_spend_coins,
    m.frame_spend_coins,
    m.photo_spend_coins,
    m.wallet_purchased_coins,
    m.wallet_bonus_coins,
    m.wallet_total_coins,
    m.call_count_caller,
    m.call_count_callee,
    m.call_count_total,
    m.call_duration_seconds,
    m.call_charged_coins_spent,
    m.call_charged_coins_earned,
    m.creator_gross_minor,
    m.creator_platform_commission_minor,
    m.creator_net_minor,
    m.creator_pending_minor,
    m.creator_available_minor,
    m.creator_paid_minor,
    m.creator_reversed_minor,
    m.caller_call_platform_commission_minor,
    m.gift_value_minor,
    m.frame_value_minor,
    m.photo_commission_value_minor,
    m.photo_seller_coins,
    m.photo_seller_value_minor,
    m.agency_commission_minor,
    (m.net_payment + m.caller_call_platform_commission_minor + m.gift_value_minor + m.frame_value_minor
      + m.photo_commission_value_minor - m.creator_net_minor - m.agency_commission_minor)::bigint as verified_net_contribution_minor,
    case when m.net_status = 'complete' then 'verified' else m.net_status end as verified_net_contribution_status,
    m.ltv_gross as ltv_gross_paid_minor,
    m.ltv_refunds as ltv_refunds_minor,
    m.ltv_net as ltv_net_paid_minor,
    m.ltv_cnt as ltv_payment_count,
    m.first_paid_at as ltv_first_paid_at,
    m.last_paid_at as ltv_last_paid_at,
    m.ltv_status,
    m.agency_id,
    m.agency_name,
    m.last_tx as last_transaction_at
  from merged m;
end;
$$;

revoke all on function public.finance_user_financials(date, date, text, integer, integer, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4) Users list (searchable, sortable, paged)
-- ---------------------------------------------------------------------------
create or replace function public.finance_users(
  p_from date default null,
  p_to date default null,
  p_timezone text default 'Europe/Istanbul',
  p_hour_from integer default null,
  p_hour_to integer default null,
  p_filters jsonb default '{}'::jsonb,
  p_sort text default 'net_contribution',
  p_limit integer default 25,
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
  v_sort text := lower(coalesce(nullif(trim(p_sort), ''), 'net_contribution'));
  v_order text;
  v_lim int := greatest(1, least(coalesce(p_limit, 25), 200));
  v_off int := greatest(coalesce(p_offset, 0), 0);
  v_result jsonb;
begin
  perform public.admin_require('finance.center.view');
  v_to := greatest(v_from, coalesce(p_to, v_from));
  if v_to - v_from > 3700 then v_from := v_to - 3700; end if;

  v_order := case v_sort
    when 'coins_spent' then 'coins_spent desc, user_id'
    when 'spend' then 'coins_spent desc, user_id'
    when 'spend_cash' then 'gross_payments_minor desc, user_id'
    when 'purchases' then 'payment_count desc, gross_payments_minor desc, user_id'
    when 'calls' then 'call_count_total desc, user_id'
    when 'duration' then 'call_duration_seconds desc, user_id'
    when 'refunds' then 'refunds_minor desc, user_id'
    when 'earnings' then 'creator_net_minor desc, user_id'
    when 'ltv' then 'ltv_gross_paid_minor desc, user_id'
    when 'recent' then 'last_transaction_at desc nulls last, user_id'
    when 'coins_bought' then 'coins_purchased desc, user_id'
    when 'net_contribution' then 'verified_net_contribution_minor desc, user_id'
    else 'verified_net_contribution_minor desc, user_id'
  end;

  execute format(
    'with base as (select * from public.finance_user_financials($1, $2, $3, $4, $5, $6)),
      paged as (
        select b.*, row_number() over () as rn, count(*) over () as total_count
        from (select * from base order by %s limit $7 offset $8) b
      )
     select jsonb_build_object(
       ''range'', jsonb_build_object(''from_date'', $1, ''to_date'', $2, ''timezone'', $3, ''hour_from'', $4, ''hour_to'', $5, ''generated_at'', now()),
       ''rows'', coalesce((select jsonb_agg(to_jsonb(p) - ''rn'' - ''total_count'' order by p.rn) from paged p), ''[]''::jsonb),
       ''total_count'', (select count(*) from base),
       ''sort'', $9,
       ''definitions'', jsonb_build_object(
         ''verified_net_contribution'', ''Doğrulanmış net katkı = (tahsilat − iade − ödeme maliyetleri) + kullanıcının aradığı görüşmelerden platform komisyonu + hediye/çerçeve/özel fotoğraf platform payı − kullanıcıya tahakkuk eden içerik üretici net kazancı − kullanıcıya atfedilen ajans komisyonu. Maliyet eksikse kesinleşmez.'',
         ''net_payment_contribution'', ''Net ödeme katkısı = brüt ödemeler − iadeler − bilinen/tahmini ödeme maliyetleri.'',
         ''coins'', ''Coin satışı (nakit), coin bakiyesi ve harcanan coin farklı ölçülerdir; toplanmaz.'',
         ''cost_warning'', ''Eksik maliyet varsa doğrulanmış katkı tahmini olarak işaretlenir.''
       )
     )', v_order
  )
  into v_result
  using v_from, v_to, v_tz, p_hour_from, p_hour_to, v_f, v_lim, v_off, v_sort;

  return v_result;
end;
$$;

revoke all on function public.finance_users(date, date, text, integer, integer, jsonb, text, integer, integer) from public, anon;
grant execute on function public.finance_users(date, date, text, integer, integer, jsonb, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) User detail (with audit log) and recent ledger
-- ---------------------------------------------------------------------------
create or replace function public.finance_user_detail(
  p_user_id uuid,
  p_from date default null,
  p_to date default null,
  p_timezone text default 'Europe/Istanbul',
  p_hour_from integer default null,
  p_hour_to integer default null,
  p_filters jsonb default '{}'::jsonb,
  p_limit integer default 25
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_tz text := public.finance_valid_tz(p_timezone);
  v_today date := (now() at time zone finance_valid_tz(p_timezone))::date;
  v_from date := coalesce(p_from, v_today);
  v_to date;
  v_f jsonb;
  v_lim int := greatest(1, least(coalesce(p_limit, 25), 100));
  v_fin jsonb;
  v_profile jsonb;
  v_wallets jsonb;
  v_earnings_wallet jsonb;
  v_agency jsonb;
  v_trend jsonb;
  v_recent jsonb;
  v_calls jsonb;
  v_role text;
  v_actor_name text;
begin
  perform public.admin_require('finance.center.view');
  v_to := greatest(v_from, coalesce(p_to, v_from));
  if v_to - v_from > 3700 then v_from := v_to - 3700; end if;
  if p_user_id is null then raise exception 'invalid_user'; end if;
  v_f := (coalesce(p_filters, '{}'::jsonb) - 'search') || jsonb_build_object('user_id', p_user_id::text);

  select to_jsonb(f) into v_fin
  from public.finance_user_financials(v_from, v_to, v_tz, p_hour_from, p_hour_to, v_f) f
  limit 1;

  select jsonb_build_object(
    'id', p.id, 'username', p.username, 'public_id', p.public_id, 'country_code', p.country_code,
    'created_at', p.created_at, 'identity_verified', p.identity_verified,
    'first_name', p.first_name, 'last_name', p.last_name, 'price_per_minute', p.price_per_minute
  ) into v_profile
  from public.profiles p where p.id = p_user_id;
  if v_profile is null then raise exception 'user_not_found'; end if;

  select jsonb_build_object('purchased_coins', purchased_coins, 'bonus_coins', bonus_coins, 'spent_coins', spent_coins,
    'total_coins', total_coins, 'updated_at', updated_at)
  into v_wallets from public.coin_wallets where user_id = p_user_id;

  select jsonb_build_object('currency', currency, 'pending_minor', pending_minor, 'available_minor', available_minor,
    'withdrawn_minor', withdrawn_minor, 'in_transaction_minor', in_transaction_minor, 'updated_at', updated_at)
  into v_earnings_wallet from public.earnings_wallets where user_id = p_user_id;

  select jsonb_build_object('agency_id', m.agency_id, 'agency_name', ag.name, 'membership_id', m.id,
    'creator_status', m.creator_status, 'contract_status', m.contract_status, 'start_date', m.start_date, 'end_date', m.end_date)
  into v_agency
  from public.agency_creator_memberships m
  join public.agencies ag on ag.id = m.agency_id
  where m.creator_user_id = p_user_id
  order by m.created_at desc limit 1;

  v_trend := public.finance_income_series(
    (date_trunc('month', v_today)::date - interval '11 months')::date, v_today, 'month', v_tz, null, null, v_f
  );

  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v_recent
  from (
    select * from public.finance_ledger_entries e
    where e.user_id = p_user_id
      and public.finance_in_window(e.occurred_at, v_from, v_to, v_tz, p_hour_from, p_hour_to)
    order by e.occurred_at desc, e.entry_id desc
    limit v_lim
  ) x;

  select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) into v_calls
  from (
    select c.id as call_id, c.caller_id, c.callee_id, cp.username as caller_username, cq.username as callee_username,
      c.status::text as status, c.end_reason::text as end_reason, c.created_at, c.answered_at, c.ended_at,
      c.duration_seconds, cc.charged_coins, cc.computed_coins, cc.shortfall_coins,
      cm.commission_minor, el.net_minor as creator_net_minor
    from public.calls c
    left join public.call_charges cc on cc.call_id = c.id
    left join public.commission_ledger cm on cm.call_charge_id = cc.id
    left join public.earnings_ledger el on el.call_charge_id = cc.id
    left join public.profiles cp on cp.id = c.caller_id
    left join public.profiles cq on cq.id = c.callee_id
    where (c.caller_id = p_user_id or c.callee_id = p_user_id)
      and public.finance_in_window(c.created_at, v_from, v_to, v_tz, p_hour_from, p_hour_to)
    order by c.created_at desc
    limit 10
  ) c;

  select am.role::text, coalesce(nullif(am.display_name, ''), pr.username) into v_role, v_actor_name
  from public.admin_members am left join public.profiles pr on pr.id = am.user_id
  where am.user_id = (select auth.uid());

  insert into public.finance_audit_log (actor_id, action, target_user_id, entity, entity_id, details)
  values (
    (select auth.uid()), 'view_user_finance', p_user_id, 'profiles', p_user_id,
    jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz,
      'actor_role', v_role, 'actor_name', v_actor_name)
  );

  return jsonb_build_object(
    'range', jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz, 'generated_at', now()),
    'profile', v_profile,
    'financials', coalesce(v_fin, jsonb_build_object(
      'user_id', p_user_id, 'gross_payments_minor', 0, 'payment_count', 0, 'refunds_minor', 0,
      'net_payment_contribution_minor', 0, 'net_payment_status', 'complete',
      'coins_purchased', 0, 'coins_bonus', 0, 'coins_rewards', 0, 'coins_earned_sales', 0,
      'coins_admin_adjustment_net', 0, 'coins_spent', 0, 'call_count_total', 0, 'call_duration_seconds', 0,
      'creator_gross_minor', 0, 'creator_platform_commission_minor', 0, 'creator_net_minor', 0,
      'gift_value_minor', 0, 'frame_value_minor', 0, 'photo_commission_value_minor', 0,
      'agency_commission_minor', 0, 'verified_net_contribution_minor', 0,
      'verified_net_contribution_status', 'complete', 'ltv_gross_paid_minor', 0, 'ltv_refunds_minor', 0,
      'ltv_net_paid_minor', 0, 'ltv_payment_count', 0
    )),
    'coin_wallet', v_wallets,
    'earnings_wallet', v_earnings_wallet,
    'agency', v_agency,
    'monthly_trend', coalesce(v_trend->'buckets', '[]'::jsonb),
    'recent_transactions', v_recent,
    'recent_calls', v_calls,
    'definitions', jsonb_build_object(
      'verified_net_contribution', 'Doğrulanmış net katkı = net ödeme katkısı + aradığı görüşmelerin platform komisyonu + hediye/çerçeve/özel fotoğraf platform payı − üretici net kazancı − ajans komisyonu.',
      'privacy', 'Yalnızca finansal hareketler ve görüşme metadata bilgileri döner; ses/görüntü/mesaj içeriği bu sistemde tutulmaz.'
    )
  );
end;
$$;

revoke all on function public.finance_user_detail(uuid, date, date, text, integer, integer, jsonb, integer) from public, anon;
grant execute on function public.finance_user_detail(uuid, date, date, text, integer, integer, jsonb, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Calls — filtered metadata (privacy: metadata only, never media/messages)
-- ---------------------------------------------------------------------------
create or replace function public.finance_calls_filtered(
  p_from date, p_to date, p_tz text,
  p_hour_from integer default null, p_hour_to integer default null,
  p_filters jsonb default '{}'::jsonb
) returns table (
  call_id uuid,
  room_name text,
  call_status text,
  end_reason text,
  created_at timestamptz,
  answered_at timestamptz,
  ended_at timestamptz,
  duration_seconds integer,
  billed_seconds integer,
  price_per_minute integer,
  caller_id uuid,
  caller_username text,
  caller_public_id text,
  caller_country text,
  callee_id uuid,
  callee_username text,
  callee_public_id text,
  callee_country text,
  charge_id uuid,
  computed_coins bigint,
  charged_coins bigint,
  shortfall_coins bigint,
  bonus_coins_spent bigint,
  purchased_coins_spent bigint,
  gross_minor bigint,
  commission_minor bigint,
  commission_coins bigint,
  creator_net_minor bigint,
  creator_net_coins bigint,
  creator_gross_minor bigint,
  earnings_status text,
  commission_status text,
  currency text,
  billing_status text,
  agency_id uuid,
  agency_name text,
  agency_commission_minor bigint,
  has_charge boolean,
  uncharged_coins bigint,
  refund_info jsonb
)
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_tz text := public.finance_valid_tz(p_tz);
  v_f jsonb := coalesce(p_filters, '{}'::jsonb) - 'search';
  v_search text := lower(nullif(trim(coalesce(p_filters->>'search', '')), ''));
  v_user uuid := public.finance_try_uuid(p_filters->>'user_id');
  v_user_raw text := nullif(trim(coalesce(p_filters->>'user_id', '')), '');
  v_user_a uuid := public.finance_try_uuid(p_filters->>'user_a');
  v_user_b uuid := public.finance_try_uuid(p_filters->>'user_b');
  v_call_id_raw text := nullif(trim(coalesce(p_filters->>'call_id', '')), '');
  v_call_id uuid := public.finance_try_uuid(p_filters->>'call_id');
  v_txn_raw text := nullif(trim(coalesce(p_filters->>'txn_id', '')), '');
  v_txn uuid := public.finance_try_uuid(p_filters->>'txn_id');
  v_status text := nullif(trim(coalesce(p_filters->>'status', '')), '');
  v_country text := nullif(trim(coalesce(p_filters->>'country', '')), '');
  v_currency text := nullif(trim(coalesce(p_filters->>'currency', '')), '');
  v_agency uuid := public.finance_try_uuid(p_filters->>'agency_id');
  v_agency_raw text := nullif(trim(coalesce(p_filters->>'agency_id', '')), '');
  v_min_minor bigint := nullif(trim(coalesce(p_filters->>'min_commission_minor', '')), '')::bigint;
  v_max_minor bigint := nullif(trim(coalesce(p_filters->>'max_commission_minor', '')), '')::bigint;
begin
  if (v_user_raw is not null and v_user is null) or (v_agency_raw is not null and v_agency is null) then
    return;
  end if;
  return query
  select
    c.id,
    c.room_name::text,
    c.status::text,
    c.end_reason::text,
    c.created_at,
    c.answered_at,
    c.ended_at,
    c.duration_seconds,
    coalesce(cc.billed_seconds, c.billed_seconds) as billed_seconds,
    c.price_per_minute::int,
    c.caller_id,
    pc.username::text,
    pc.public_id::text,
    pc.country_code::text,
    c.callee_id,
    pq.username::text,
    pq.public_id::text,
    pq.country_code::text,
    cc.id,
    coalesce(cc.computed_coins, 0)::bigint,
    coalesce(cc.charged_coins, 0)::bigint,
    coalesce(cc.shortfall_coins, 0)::bigint,
    coalesce(cc.bonus_coins_spent, 0)::bigint,
    coalesce(cc.purchased_coins_spent, 0)::bigint,
    coalesce(el.gross_minor, 0)::bigint,
    coalesce(cm.commission_minor, 0)::bigint,
    coalesce(cm.commission_coins, 0)::bigint,
    coalesce(el.net_minor, 0)::bigint,
    coalesce(el.net_coins, 0)::bigint,
    coalesce(el.gross_minor, 0)::bigint,
    cc.earnings_status::text,
    cm.status::text,
    coalesce(el.currency::text, cm.currency::text, 'USD'),
    c.billing_status::text,
    agx.agency_id,
    agx.agency_name,
    agx.commission_minor,
    (cc.id is not null) as has_charge,
    greatest(0, coalesce(cc.computed_coins, 0) - coalesce(cc.charged_coins, 0))::bigint as uncharged_coins,
    jsonb_build_object(
      'refundable', false,
      'note', 'Görüşme ücretlendirmesi coin bakiyesinden tahsil edilir; ayrı ödeme iadesi kaydı yoktur. Eksik tahsil (shortfall) ve iptal nedeni yukarıda gösterilir.'
    ) as refund_info
  from public.calls c
  left join public.call_charges cc on cc.call_id = c.id
  left join public.earnings_ledger el on el.call_charge_id = cc.id
  left join public.commission_ledger cm on cm.call_charge_id = cc.id
  left join public.profiles pc on pc.id = c.caller_id
  left join public.profiles pq on pq.id = c.callee_id
  left join lateral (
    select a.agency_id, agn.name::text as agency_name,
      coalesce(sum(a.commission_amount_minor), 0)::bigint as commission_minor
    from public.agency_commission_ledger a
    left join public.agencies agn on agn.id = a.agency_id
    where a.ledger_status::text not in ('reversed', 'rejected')
      and a.creator_user_id = c.callee_id
      and (a.source_transaction_id = cc.id::text or a.source_transaction_id = c.id::text)
    group by a.agency_id, agn.name
    order by 3 desc
    limit 1
  ) agx on true
  where public.finance_in_window(c.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
    and (v_user is null or c.caller_id = v_user or c.callee_id = v_user)
    and (v_user_a is null or v_user_b is null or
         ((c.caller_id = v_user_a and c.callee_id = v_user_b) or (c.caller_id = v_user_b and c.callee_id = v_user_a)))
    and (v_user_a is null or v_user_b is not null or c.caller_id = v_user_a or c.callee_id = v_user_a)
    and (v_user_b is null or v_user_a is not null or c.caller_id = v_user_b or c.callee_id = v_user_b)
    and (v_call_id is null or c.id = v_call_id or c.room_name = coalesce(v_call_id_raw, ''))
    and (v_txn_raw is null or c.id::text = v_txn_raw or cc.id::text = v_txn_raw or c.call_charge_id::text = v_txn_raw or c.room_name = v_txn_raw)
    and (v_status is null or c.status::text = v_status or c.billing_status::text = v_status)
    and (v_currency is null or upper(coalesce(el.currency::text, cm.currency::text, 'USD')) = upper(v_currency))
    and (v_country is null or upper(coalesce(pc.country_code, '')) = upper(v_country) or upper(coalesce(pq.country_code, '')) = upper(v_country))
    and (v_agency is null or agx.agency_id = v_agency
         or exists (select 1 from public.agency_creator_memberships m where m.creator_user_id = c.callee_id and m.agency_id = v_agency)
         or exists (select 1 from public.agency_creator_memberships m where m.creator_user_id = c.caller_id and m.agency_id = v_agency))
    and (v_search is null or lower(coalesce(pc.username, '')) like '%' || v_search || '%'
         or lower(coalesce(pq.username, '')) like '%' || v_search || '%'
         or lower(coalesce(pc.public_id, '')) like '%' || v_search || '%'
         or lower(coalesce(pq.public_id, '')) like '%' || v_search || '%'
         or lower(coalesce(c.room_name, '')) like '%' || v_search || '%'
         or c.id::text = v_search)
    and (v_min_minor is null or coalesce(cm.commission_minor, 0) >= v_min_minor)
    and (v_max_minor is null or coalesce(cm.commission_minor, 0) <= v_max_minor);
end;
$$;

revoke all on function public.finance_calls_filtered(date, date, text, integer, integer, jsonb) from public, anon, authenticated;

create or replace function public.finance_calls(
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
  v_pair_log boolean := false;
  v_actor_role text;
  v_actor_name text;
begin
  perform public.admin_require('finance.center.view');
  v_to := greatest(v_from, coalesce(p_to, v_from));
  if v_to - v_from > 3700 then v_from := v_to - 3700; end if;

  if public.finance_try_uuid(v_f->>'user_a') is not null and public.finance_try_uuid(v_f->>'user_b') is not null then
    v_pair_log := true;
  end if;

  select count(*),
    jsonb_build_object(
      'call_count', count(*),
      'answered_count', count(*) filter (where answered_at is not null),
      'total_duration_seconds', coalesce(sum(duration_seconds), 0),
      'total_billed_seconds', coalesce(sum(billed_seconds), 0),
      'total_charged_coins', coalesce(sum(charged_coins), 0),
      'total_computed_coins', coalesce(sum(computed_coins), 0),
      'total_shortfall_coins', coalesce(sum(shortfall_coins), 0),
      'total_gross_minor', coalesce(sum(gross_minor), 0),
      'total_commission_minor', coalesce(sum(commission_minor), 0),
      'total_commission_coins', coalesce(sum(commission_coins), 0),
      'total_creator_net_minor', coalesce(sum(creator_net_minor), 0),
      'total_agency_commission_minor', coalesce(sum(agency_commission_minor), 0),
      'charged_call_count', count(*) filter (where charged_coins > 0),
      'uncharged_answered_count', count(*) filter (where answered_at is not null and charged_coins = 0 and duration_seconds > 0)
    )
  into v_total, v_totals
  from public.finance_calls_filtered(v_from, v_to, v_tz, p_hour_from, p_hour_to, v_f);

  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v_rows
  from (
    select * from public.finance_calls_filtered(v_from, v_to, v_tz, p_hour_from, p_hour_to, v_f)
    order by created_at desc, call_id
    limit v_lim offset v_off
  ) x;

  if v_pair_log then
    select am.role::text, coalesce(nullif(am.display_name, ''), pr.username) into v_actor_role, v_actor_name
    from public.admin_members am left join public.profiles pr on pr.id = am.user_id
    where am.user_id = (select auth.uid());
    insert into public.finance_audit_log (actor_id, action, target_user_id, entity, entity_id, details)
    values (
      (select auth.uid()), 'view_call_pair', null, 'calls', null,
      jsonb_build_object('user_a', v_f->>'user_a', 'user_b', v_f->>'user_b',
        'from_date', v_from, 'to_date', v_to, 'timezone', v_tz,
        'actor_role', v_actor_role, 'actor_name', v_actor_name)
    );
  end if;

  return jsonb_build_object(
    'range', jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz, 'hour_from', p_hour_from, 'hour_to', p_hour_to, 'generated_at', now()),
    'rows', v_rows,
    'total_count', v_total,
    'totals', v_totals,
    'privacy_note', 'Bu merkez yalnızca görüşme metadata ve finansal hareketleri gösterir; ses, görüntü veya mesaj içeriği kaydedilmez/gösterilmez. Erişimler denetim kaydına yazılır.'
  );
end;
$$;

revoke all on function public.finance_calls(date, date, text, integer, integer, jsonb, integer, integer) from public, anon;
grant execute on function public.finance_calls(date, date, text, integer, integer, jsonb, integer, integer) to authenticated;

create or replace function public.finance_call_detail(p_call_id uuid)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_result jsonb;
  v_row jsonb;
  v_charge jsonb;
  v_earnings jsonb;
  v_commission jsonb;
  v_agency jsonb;
  v_ledger jsonb;
  v_events jsonb;
  v_actor_role text;
  v_actor_name text;
begin
  perform public.admin_require('finance.center.view');
  if p_call_id is null then raise exception 'invalid_call'; end if;

  select jsonb_build_object(
    'call_id', c.id, 'room_name', c.room_name, 'status', c.status, 'end_reason', c.end_reason,
    'created_at', c.created_at, 'answered_at', c.answered_at, 'ended_at', c.ended_at,
    'duration_seconds', c.duration_seconds, 'billing_status', c.billing_status,
    'billed_seconds', c.billed_seconds, 'charged_coins', c.charged_coins, 'price_per_minute', c.price_per_minute,
    'caller', jsonb_build_object('id', c.caller_id, 'username', pc.username, 'public_id', pc.public_id, 'country_code', pc.country_code),
    'callee', jsonb_build_object('id', c.callee_id, 'username', pq.username, 'public_id', pq.public_id, 'country_code', pq.country_code)
  ) into v_row
  from public.calls c
  left join public.profiles pc on pc.id = c.caller_id
  left join public.profiles pq on pq.id = c.callee_id
  where c.id = p_call_id;
  if v_row is null then raise exception 'call_not_found'; end if;

  select to_jsonb(cc) into v_charge from public.call_charges cc where cc.call_id = p_call_id;
  select to_jsonb(el) into v_earnings from public.earnings_ledger el where el.call_charge_id = (v_charge->>'id')::uuid;
  select to_jsonb(cm) into v_commission from public.commission_ledger cm where cm.call_charge_id = (v_charge->>'id')::uuid;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'agency_id', a.agency_id, 'agency_name', ag.name, 'commission_type', a.commission_type,
    'source_type', a.source_type, 'source_transaction_id', a.source_transaction_id,
    'commission_rate_bps', a.commission_rate_bps, 'commission_amount_minor', a.commission_amount_minor,
    'currency_code', a.currency_code, 'ledger_status', a.ledger_status, 'reference_period', a.reference_period,
    'created_at', a.created_at
  )), '[]'::jsonb) into v_agency
  from public.agency_commission_ledger a
  left join public.agencies ag on ag.id = a.agency_id
  where a.source_transaction_id in (p_call_id::text, coalesce(v_charge->>'id', ''));

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', cl.id, 'user_id', cl.user_id, 'entry_type', cl.entry_type, 'coin_kind', cl.coin_kind,
    'delta', cl.delta, 'balance_before', cl.balance_before, 'balance_after', cl.balance_after,
    'status', cl.status, 'created_at', cl.created_at
  ) order by cl.created_at), '[]'::jsonb) into v_ledger
  from public.coin_ledger cl
  where cl.call_charge_id = (v_charge->>'id')::uuid;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', fe.id, 'event_type', fe.event_type, 'severity', fe.severity, 'amount_minor', fe.amount_minor,
    'currency', fe.currency, 'coin_delta', fe.coin_delta, 'status', fe.status, 'created_at', fe.created_at,
    'payload', fe.payload
  ) order by fe.id desc), '[]'::jsonb) into v_events
  from public.finance_events fe
  where fe.ref_type in ('calls', 'call_charges')
    and fe.ref_id in (p_call_id::text, coalesce(v_charge->>'id', ''));

  select am.role::text, coalesce(nullif(am.display_name, ''), pr.username) into v_actor_role, v_actor_name
  from public.admin_members am left join public.profiles pr on pr.id = am.user_id
  where am.user_id = (select auth.uid());

  insert into public.finance_audit_log (actor_id, action, target_user_id, entity, entity_id, details)
  values (
    (select auth.uid()), 'view_call_detail', null, 'calls', p_call_id,
    jsonb_build_object('room_name', v_row->>'room_name', 'actor_role', v_actor_role, 'actor_name', v_actor_name)
  );

  return jsonb_build_object(
    'call', v_row,
    'charge', v_charge,
    'earnings', v_earnings,
    'commission', v_commission,
    'agency_commissions', v_agency,
    'coin_ledger', v_ledger,
    'events', v_events,
    'privacy_note', 'Yalnızca görüşme metadata ve finansal hareketler gösterilir; ses/görüntü/mesaj içeriği yoktur. Bu görüntüleme denetim kaydına işlendi.'
  );
end;
$$;

revoke all on function public.finance_call_detail(uuid) from public, anon;
grant execute on function public.finance_call_detail(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 7) Coin purchases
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
  v_f_nosearch jsonb := (coalesce(p_filters, '{}'::jsonb) - 'search' - 'txn_id' - 'status' - 'platform' - 'provider' - 'currency' - 'package_id');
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
  v_user_ok boolean := true;
begin
  if v_user_raw is not null then
    v_user_ok := v_user is not null;
    if v_user_ok then
      v_f_nosearch := v_f_nosearch || jsonb_build_object('user_id', v_user::text);
    end if;
  end if;
  if not v_user_ok then return; end if;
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

create or replace function public.finance_coin_purchases(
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
      'payment_count', count(*),
      'paid_count', count(*) filter (where payment_status = 'paid'),
      'refunded_count', count(*) filter (where payment_status = 'refunded'),
      'failed_count', count(*) filter (where payment_status in ('failed', 'cancelled')),
      'pending_count', count(*) filter (where payment_status in ('pending', 'requires_action')),
      'paid_amount_minor', coalesce(sum(amount_minor) filter (where payment_status = 'paid'), 0),
      'paid_coins_base', coalesce(sum(base_coins) filter (where payment_status = 'paid'), 0),
      'paid_coins_bonus', coalesce(sum(bonus_coins) filter (where payment_status = 'paid'), 0),
      'paid_coins_total', coalesce(sum(total_coins) filter (where payment_status = 'paid'), 0),
      'refunds_minor', coalesce(sum(refunds_minor), 0),
      'credited_coins', coalesce(sum(coin_credited_coins) filter (where payment_status = 'paid'), 0),
      'payments_missing_coin_credit', count(*) filter (where payment_status = 'paid' and coin_credited_coins = 0),
      'fees_known_minor', coalesce(sum(fee_minor) filter (where payment_status = 'paid' and fee_source in ('actual', 'manual')), 0),
      'fees_estimated_minor', coalesce(sum(fee_minor) filter (where payment_status = 'paid' and fee_source = 'schedule'), 0),
      'fees_missing_count', count(*) filter (where payment_status = 'paid' and fee_source = 'missing')
    )
  into v_total, v_totals
  from public.finance_purchases_filtered(v_from, v_to, v_tz, p_hour_from, p_hour_to, v_f);

  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v_rows
  from (
    select * from public.finance_purchases_filtered(v_from, v_to, v_tz, p_hour_from, p_hour_to, v_f)
    order by created_at desc, payment_id
    limit v_lim offset v_off
  ) x;

  return jsonb_build_object(
    'range', jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz, 'hour_from', p_hour_from, 'hour_to', p_hour_to, 'generated_at', now()),
    'rows', v_rows,
    'total_count', v_total,
    'totals', v_totals,
    'privacy_note', 'Kart/ödeme kimliği gibi hassas ödeme aracı verileri saklanmaz; yalnızca işlem referansı ve tutar gösterilir.'
  );
end;
$$;

revoke all on function public.finance_coin_purchases(date, date, text, integer, integer, jsonb, integer, integer) from public, anon;
grant execute on function public.finance_coin_purchases(date, date, text, integer, integer, jsonb, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 8) Coin spending (calls, gifts, frames, private photos, other spends)
-- ---------------------------------------------------------------------------
create or replace function public.finance_spending_filtered(
  p_from date, p_to date, p_tz text,
  p_hour_from integer default null, p_hour_to integer default null,
  p_filters jsonb default '{}'::jsonb
) returns table (
  spend_id text,
  spend_type text,
  occurred_at timestamptz,
  spender_id uuid,
  spender_username text,
  spender_public_id text,
  spender_country text,
  earner_id uuid,
  earner_username text,
  earner_country text,
  coin_amount bigint,
  coins_value_minor bigint,
  platform_commission_minor bigint,
  earner_net_minor bigint,
  earner_gross_minor bigint,
  agency_commission_minor bigint,
  agency_id uuid,
  agency_name text,
  bonus_coins_spent bigint,
  purchased_coins_spent bigint,
  related_call_id uuid,
  reference_id text,
  spend_status text,
  payload jsonb
)
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_tz text := public.finance_valid_tz(p_tz);
  v_f jsonb := coalesce(p_filters, '{}'::jsonb);
  v_f_nosearch jsonb := (coalesce(p_filters, '{}'::jsonb) - 'search' - 'txn_id' - 'call_id' - 'txn_type' - 'status' - 'currency');
  v_search text := lower(nullif(trim(coalesce(p_filters->>'search', '')), ''));
  v_txn text := nullif(trim(coalesce(p_filters->>'txn_id', '')), '');
  v_call_raw text := nullif(trim(coalesce(p_filters->>'call_id', '')), '');
  v_call_id uuid := public.finance_try_uuid(p_filters->>'call_id');
  v_type text := nullif(trim(coalesce(p_filters->>'txn_type', '')), '');
  v_status text := nullif(trim(coalesce(p_filters->>'status', '')), '');
  v_currency text := nullif(trim(coalesce(p_filters->>'currency', '')), '');
  v_micros bigint;
  v_user_raw text := nullif(trim(coalesce(p_filters->>'user_id', '')), '');
  v_user uuid := public.finance_try_uuid(p_filters->>'user_id');
  v_agency_raw text := nullif(trim(coalesce(p_filters->>'agency_id', '')), '');
  v_agency uuid := public.finance_try_uuid(p_filters->>'agency_id');
begin
  if (v_user_raw is not null and v_user is null) or (v_agency_raw is not null and v_agency is null) then
    return;
  end if;
  if v_currency is not null and upper(v_currency) <> 'USD' then
    return;
  end if;
  if v_call_raw is not null and v_call_id is null then
    return;
  end if;
  select coalesce(usd_per_coin_micros, 10000) into v_micros from public.finance_settings order by id limit 1;
  v_micros := coalesce(v_micros, 10000);

  return query
  with spend as (
    -- Call spending
    select
      ('call_charge:' || cc.id::text)::text as spend_id,
      'call_spend'::text as spend_type,
      cc.created_at as occurred_at,
      cc.caller_id as spender_id,
      pc.username::text as spender_username,
      pc.public_id::text as spender_public_id,
      pc.country_code::text as spender_country,
      cc.callee_id as earner_id,
      pq.username::text as earner_username,
      pq.country_code::text as earner_country,
      cc.charged_coins::bigint as coin_amount,
      coalesce(el.gross_minor, round(cc.charged_coins * cc.usd_per_coin_micros / 10000.0)::bigint)::bigint as coins_value_minor,
      coalesce(cm.commission_minor, 0)::bigint as platform_commission_minor,
      coalesce(el.net_minor, 0)::bigint as earner_net_minor,
      coalesce(el.gross_minor, 0)::bigint as earner_gross_minor,
      agx.commission_minor as agency_commission_minor,
      agx.agency_id,
      agx.agency_name,
      cc.bonus_coins_spent::bigint as bonus_coins_spent,
      cc.purchased_coins_spent::bigint as purchased_coins_spent,
      c.id as related_call_id,
      cc.id::text as reference_id,
      cc.earnings_status::text as spend_status,
      jsonb_build_object(
        'call_id', c.id, 'room_name', c.room_name, 'billed_seconds', cc.billed_seconds,
        'computed_coins', cc.computed_coins, 'charged_coins', cc.charged_coins, 'shortfall_coins', cc.shortfall_coins,
        'price_per_minute', cc.price_per_minute, 'commission_coins', cm.commission_coins,
        'earner_net_coins', el.net_coins, 'commission_rate_bps', cc.commission_rate_bps,
        'usd_per_coin_micros', cc.usd_per_coin_micros, 'earnings_status', cc.earnings_status::text
      ) as payload
    from public.call_charges cc
    join public.calls c on c.id = cc.call_id
    left join public.commission_ledger cm on cm.call_charge_id = cc.id
    left join public.earnings_ledger el on el.call_charge_id = cc.id
    left join public.profiles pc on pc.id = cc.caller_id
    left join public.profiles pq on pq.id = cc.callee_id
    left join lateral (
      select a.agency_id, agn.name::text as agency_name, coalesce(sum(a.commission_amount_minor), 0)::bigint as commission_minor
      from public.agency_commission_ledger a
      left join public.agencies agn on agn.id = a.agency_id
      where a.ledger_status::text not in ('reversed', 'rejected')
        and a.creator_user_id = cc.callee_id
        and (a.source_transaction_id = cc.id::text or a.source_transaction_id = c.id::text)
      group by a.agency_id, agn.name
      order by 3 desc
      limit 1
    ) agx on true
    where public.finance_in_window(cc.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)

    union all
    -- Gifts (platform retains 100%; recipient receives no coin earnings)
    select
      ('gift:' || g.id::text)::text,
      'gift_spend'::text,
      g.created_at,
      g.sender_id,
      ps.username::text,
      ps.public_id::text,
      ps.country_code::text,
      g.recipient_id,
      pr.username::text,
      pr.country_code::text,
      g.total_coins::bigint,
      round(g.total_coins * v_micros / 10000.0)::bigint,
      round(g.total_coins * v_micros / 10000.0)::bigint,
      0::bigint,
      0::bigint,
      0::bigint,
      null::uuid,
      null::text,
      g.bonus_coins_spent::bigint,
      g.purchased_coins_spent::bigint,
      g.call_id,
      g.idempotency_key::text,
      g.status::text,
      jsonb_build_object(
        'gift_id', g.gift_id, 'quantity', g.quantity, 'unit_price', g.unit_price, 'rarity', g.rarity,
        'call_id', g.call_id, 'post_id', g.post_id, 'recipient_id', g.recipient_id,
        'platform_share', '100% (recipient earns no coins)', 'valuation', 'current coin rate'
      )
    from public.gift_transactions g
    left join public.profiles ps on ps.id = g.sender_id
    left join public.profiles pr on pr.id = g.recipient_id
    where public.finance_in_window(g.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)

    union all
    -- Private photo purchases
    select
      ('private_photo:' || pp.id::text)::text,
      'private_photo_purchase'::text,
      pp.created_at,
      pp.buyer_id,
      pb.username::text,
      pb.public_id::text,
      pb.country_code::text,
      pp.seller_id,
      ps2.username::text,
      ps2.country_code::text,
      pp.price_coins::bigint,
      round(pp.price_coins * v_micros / 10000.0)::bigint,
      round(pp.commission_coins * v_micros / 10000.0)::bigint,
      round(pp.seller_coins * v_micros / 10000.0)::bigint,
      round(pp.seller_coins * v_micros / 10000.0)::bigint,
      0::bigint,
      null::uuid,
      null::text,
      pp.bonus_coins_spent::bigint,
      pp.purchased_coins_spent::bigint,
      null::uuid,
      pp.idempotency_key::text,
      'completed'::text,
      jsonb_build_object(
        'photo_id', pp.photo_id, 'price_coins', pp.price_coins, 'seller_coins', pp.seller_coins,
        'commission_coins', pp.commission_coins, 'seller_share_bps', pp.seller_share_bps,
        'valuation', 'current coin rate'
      )
    from public.private_photo_purchases pp
    left join public.profiles pb on pb.id = pp.buyer_id
    left join public.profiles ps2 on ps2.id = pp.seller_id
    where public.finance_in_window(pp.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)

    union all
    -- Frame and other generic coin spends from ledger
    select
      ('coin:' || cl.id::text)::text,
      case when cl.entry_type::text = 'frame_purchase' then 'frame_purchase' else 'other' end,
      cl.created_at,
      cl.user_id,
      pcl.username::text,
      pcl.public_id::text,
      pcl.country_code::text,
      null::uuid,
      null::text,
      null::text,
      (-cl.delta)::bigint,
      round((-cl.delta) * v_micros / 10000.0)::bigint,
      round((-cl.delta) * v_micros / 10000.0)::bigint,
      0::bigint,
      0::bigint,
      0::bigint,
      null::uuid,
      null::text,
      case when cl.coin_kind::text = 'bonus' then (-cl.delta)::bigint else 0 end,
      case when cl.coin_kind::text = 'purchased' then (-cl.delta)::bigint else 0 end,
      null::uuid,
      cl.idempotency_key::text,
      cl.status::text,
      jsonb_build_object('entry_type', cl.entry_type::text, 'coin_kind', cl.coin_kind::text, 'frame_id', cl.frame_id,
        'ledger_id', cl.id, 'valuation', 'current coin rate')
    from public.coin_ledger cl
    left join public.profiles pcl on pcl.id = cl.user_id
    where cl.delta < 0
      and cl.status::text = 'completed'
      and cl.entry_type::text not in ('call_spend', 'gift_spend', 'private_photo_purchase', 'refund', 'admin_adjustment')
      and public.finance_in_window(cl.created_at, p_from, p_to, v_tz, p_hour_from, p_hour_to)
  )
  select s.*
  from spend s
  where public.finance_profile_match(s.spender_id, v_f_nosearch)
    and (v_type is null or s.spend_type = v_type
         or (v_type = 'gift_spend' and s.spend_type = 'gift_spend')
         or (v_type = 'frame_purchase' and s.spend_type = 'frame_purchase'))
    and (v_status is null or s.spend_status = v_status)
    and (v_txn is null or s.spend_id = v_txn or s.reference_id = v_txn or s.spend_id like '%' || v_txn)
    and (v_call_id is null or s.related_call_id = v_call_id or s.reference_id = v_call_id::text)
    and (v_search is null
         or lower(coalesce(s.spender_username, '')) like '%' || v_search || '%'
         or lower(coalesce(s.spender_public_id, '')) like '%' || v_search || '%'
         or lower(coalesce(s.earner_username, '')) like '%' || v_search || '%'
         or lower(coalesce(s.reference_id, '')) like '%' || v_search || '%'
         or lower(s.spend_id) like '%' || v_search || '%'
         or s.related_call_id::text = v_search)
  order by s.occurred_at desc, s.spend_id;
end;
$$;

revoke all on function public.finance_spending_filtered(date, date, text, integer, integer, jsonb) from public, anon, authenticated;

create or replace function public.finance_coin_spending(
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
  v_by_type jsonb;
begin
  perform public.admin_require('finance.center.view');
  v_to := greatest(v_from, coalesce(p_to, v_from));
  if v_to - v_from > 3700 then v_from := v_to - 3700; end if;

  select count(*),
    jsonb_build_object(
      'spend_count', count(*),
      'total_coins_spent', coalesce(sum(coin_amount), 0),
      'total_value_minor', coalesce(sum(coins_value_minor), 0),
      'platform_commission_minor', coalesce(sum(platform_commission_minor), 0),
      'creator_net_minor', coalesce(sum(earner_net_minor), 0),
      'creator_gross_minor', coalesce(sum(earner_gross_minor), 0),
      'agency_commission_minor', coalesce(sum(agency_commission_minor), 0),
      'call_spend_coins', coalesce(sum(coin_amount) filter (where spend_type = 'call_spend'), 0),
      'gift_spend_coins', coalesce(sum(coin_amount) filter (where spend_type = 'gift_spend'), 0),
      'frame_spend_coins', coalesce(sum(coin_amount) filter (where spend_type = 'frame_purchase'), 0),
      'private_photo_spend_coins', coalesce(sum(coin_amount) filter (where spend_type = 'private_photo_purchase'), 0),
      'other_spend_coins', coalesce(sum(coin_amount) filter (where spend_type = 'other'), 0)
    )
  into v_total, v_totals
  from public.finance_spending_filtered(v_from, v_to, v_tz, p_hour_from, p_hour_to, v_f);

  select coalesce(jsonb_agg(jsonb_build_object(
    'spend_type', x.spend_type, 'count', x.cnt, 'coins', x.coins, 'value_minor', x.value_minor,
    'platform_commission_minor', x.comm, 'creator_net_minor', x.net
  )), '[]'::jsonb) into v_by_type
  from (
    select spend_type, count(*) as cnt, coalesce(sum(coin_amount), 0) as coins,
      coalesce(sum(coins_value_minor), 0) as value_minor,
      coalesce(sum(platform_commission_minor), 0) as comm,
      coalesce(sum(earner_net_minor), 0) as net
    from public.finance_spending_filtered(v_from, v_to, v_tz, p_hour_from, p_hour_to, v_f)
    group by spend_type order by coins desc
  ) x;

  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v_rows
  from (
    select * from public.finance_spending_filtered(v_from, v_to, v_tz, p_hour_from, p_hour_to, v_f)
    order by occurred_at desc, spend_id
    limit v_lim offset v_off
  ) x;

  return jsonb_build_object(
    'range', jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz, 'hour_from', p_hour_from, 'hour_to', p_hour_to, 'generated_at', now()),
    'rows', v_rows,
    'total_count', v_total,
    'totals', v_totals,
    'by_type', v_by_type,
    'note', 'Coin harcaması nakit tahsilat değildir; harcanan coinin platform payı gerçekleşen tüketim geliridir. Hediye ve çerçevede platform payı %100''dür. Özel fotoğrafta satıcı payı hariç komisyon platform geliridir. Hediye/çerçeve/fotoğraf değerlemesi güncel coin kuru ile yapılır.'
  );
end;
$$;

revoke all on function public.finance_coin_spending(date, date, text, integer, integer, jsonb, integer, integer) from public, anon;
grant execute on function public.finance_coin_spending(date, date, text, integer, integer, jsonb, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- ---------------------------------------------------------------------------
-- 9) Other coin movements (bonus, promos, rewards, admin adjustments, refunds)
-- ---------------------------------------------------------------------------
create or replace function public.finance_other_coin_movements_filtered(
  p_from date, p_to date, p_tz text,
  p_hour_from integer default null, p_hour_to integer default null,
  p_filters jsonb default '{}'::jsonb
) returns table (
  id uuid,
  user_id uuid,
  username text,
  public_id text,
  country_code text,
  entry_type text,
  coin_kind text,
  delta bigint,
  balance_after bigint,
  status text,
  created_at timestamptz,
  idempotency_key text,
  payment_id uuid,
  task_reward_id uuid,
  referral_reward_id uuid,
  private_photo_id uuid
)
language sql security definer set search_path = public, pg_temp as $$
  with mv as (
    select cl.id, cl.user_id, pr.username::text as username, pr.public_id::text as public_id,
      pr.country_code::text as country_code, cl.entry_type::text as entry_type, cl.coin_kind::text as coin_kind,
      cl.delta, cl.balance_after, cl.status::text as status, cl.created_at,
      cl.idempotency_key::text as idempotency_key, cl.payment_id, cl.task_reward_id, cl.referral_reward_id, cl.private_photo_id
    from public.coin_ledger cl
    left join public.profiles pr on pr.id = cl.user_id
    where cl.entry_type::text in ('bonus', 'welcome_bonus', 'task_reward', 'referral_reward', 'identity_reward',
        'star_reward', 'refund', 'admin_adjustment', 'private_photo_sale')
      and public.finance_in_window(cl.created_at, p_from, p_to, public.finance_valid_tz(p_tz), p_hour_from, p_hour_to)
      and public.finance_profile_match(cl.user_id, coalesce(p_filters, '{}'::jsonb) - 'search' - 'txn_id' - 'txn_type' - 'status')
  )
  select m.id, m.user_id, m.username, m.public_id, m.country_code, m.entry_type, m.coin_kind,
    m.delta, m.balance_after, m.status, m.created_at, m.idempotency_key, m.payment_id,
    m.task_reward_id, m.referral_reward_id, m.private_photo_id
  from mv m
  where (nullif(trim(coalesce(p_filters->>'txn_type', '')), '') is null or m.entry_type = trim(p_filters->>'txn_type'))
    and (nullif(trim(coalesce(p_filters->>'status', '')), '') is null or m.status = trim(p_filters->>'status'))
    and (nullif(trim(coalesce(p_filters->>'txn_id', '')), '') is null
         or m.idempotency_key = trim(p_filters->>'txn_id') or m.id::text = trim(p_filters->>'txn_id')
         or m.payment_id::text = trim(p_filters->>'txn_id'))
    and (nullif(lower(trim(coalesce(p_filters->>'search', ''))), '') is null
         or lower(coalesce(m.username, '')) like '%' || lower(trim(p_filters->>'search')) || '%'
         or lower(coalesce(m.public_id, '')) like '%' || lower(trim(p_filters->>'search')) || '%'
         or lower(coalesce(m.idempotency_key, '')) like '%' || lower(trim(p_filters->>'search')) || '%'
         or m.id::text = lower(trim(p_filters->>'search')))
  order by m.created_at desc, m.id desc;
$$;

revoke all on function public.finance_other_coin_movements_filtered(date, date, text, integer, integer, jsonb) from public, anon, authenticated;

create or replace function public.finance_coin_other_movements(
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
  v_categories jsonb;
begin
  perform public.admin_require('finance.center.view');
  v_to := greatest(v_from, coalesce(p_to, v_from));
  if v_to - v_from > 3700 then v_from := v_to - 3700; end if;

  select count(*),
    jsonb_build_object(
      'movement_count', count(*),
      'net_coins', coalesce(sum(delta), 0),
      'positive_coins', coalesce(sum(delta) filter (where delta > 0), 0),
      'negative_coins', coalesce(sum(-delta) filter (where delta < 0), 0),
      'promo_bonus_coins', coalesce(sum(delta) filter (where entry_type in ('bonus', 'welcome_bonus')), 0),
      'task_reward_coins', coalesce(sum(delta) filter (where entry_type = 'task_reward'), 0),
      'referral_reward_coins', coalesce(sum(delta) filter (where entry_type = 'referral_reward'), 0),
      'identity_reward_coins', coalesce(sum(delta) filter (where entry_type = 'identity_reward'), 0),
      'star_reward_coins', coalesce(sum(delta) filter (where entry_type = 'star_reward'), 0),
      'private_photo_sale_coins', coalesce(sum(delta) filter (where entry_type = 'private_photo_sale'), 0),
      'admin_adjustment_coins', coalesce(sum(delta) filter (where entry_type = 'admin_adjustment'), 0),
      'refund_coins', coalesce(sum(delta) filter (where entry_type = 'refund'), 0)
    )
  into v_total, v_totals
  from public.finance_other_coin_movements_filtered(v_from, v_to, v_tz, p_hour_from, p_hour_to, v_f);

  select coalesce(jsonb_agg(jsonb_build_object('entry_type', x.entry_type, 'count', x.cnt, 'coins', x.coins,
    'positive_coins', x.pos, 'negative_coins', x.neg)), '[]'::jsonb) into v_categories
  from (
    select entry_type, count(*) as cnt, coalesce(sum(delta), 0) as coins,
      coalesce(sum(delta) filter (where delta > 0), 0) as pos,
      coalesce(sum(-delta) filter (where delta < 0), 0) as neg
    from public.finance_other_coin_movements_filtered(v_from, v_to, v_tz, p_hour_from, p_hour_to, v_f)
    group by entry_type order by 3 desc
  ) x;

  select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v_rows
  from (
    select * from public.finance_other_coin_movements_filtered(v_from, v_to, v_tz, p_hour_from, p_hour_to, v_f)
    limit v_lim offset v_off
  ) x;

  return jsonb_build_object(
    'range', jsonb_build_object('from_date', v_from, 'to_date', v_to, 'timezone', v_tz, 'hour_from', p_hour_from, 'hour_to', p_hour_to, 'generated_at', now()),
    'rows', v_rows,
    'total_count', v_total,
    'totals', v_totals,
    'by_category', v_categories,
    'note', 'Coin yükleme, promosyon/bonus, görev/davet ödülleri, yönetici düzeltmeleri ve iadeler ayrı kategorilerdir; bunlar nakit gelir olarak sayılmaz.'
  );
end;
$$;

revoke all on function public.finance_coin_other_movements(date, date, text, integer, integer, jsonb, integer, integer) from public, anon;
grant execute on function public.finance_coin_other_movements(date, date, text, integer, integer, jsonb, integer, integer) to authenticated;
