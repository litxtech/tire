begin;

-- FAZ 8: yönetim paneli salt-okunur sorguları. Tüm fonksiyonlar izin kontrollü
-- SECURITY DEFINER'dır; hassas alanlar (e-posta, banka) role göre maskelenir.

create or replace function public.admin_dashboard(
  p_from timestamptz default null,
  p_to timestamptz default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_from timestamptz := coalesce(p_from, now() - interval '7 days');
  v_to timestamptz := coalesce(p_to, now());
  v_total_users bigint;
  v_new_users bigint;
  v_active_users bigint;
  v_online_users bigint;
  v_completed_calls bigint;
  v_call_seconds bigint;
  v_daily_calls bigint;
  v_paid_sales_minor bigint;
  v_purchased_coins bigint;
  v_bonus_coins bigint;
  v_spent_coins bigint;
  v_refunded_coins bigint;
  v_commission_minor bigint;
  v_commission_coins bigint;
  v_pending_earnings_minor bigint;
  v_available_earnings_minor bigint;
  v_pending_withdrawals bigint;
  v_pending_withdrawal_minor bigint;
  v_failed_payments bigint;
  v_pending_kyc bigint;
  v_open_reports bigint;
  v_series jsonb;
begin
  perform public.admin_require('dashboard.view');

  if v_to < v_from then
    raise exception 'invalid_date_range';
  end if;

  select count(*) into v_total_users from public.profiles;
  select count(*) into v_new_users from public.profiles where created_at between v_from and v_to;
  select count(*) into v_active_users
  from public.user_presence where last_seen_at >= now() - interval '24 hours';
  select count(*) into v_online_users
  from public.user_presence where last_seen_at >= now() - interval '5 minutes';

  select count(*), coalesce(sum(duration_seconds), 0)
  into v_completed_calls, v_call_seconds
  from public.calls
  where status = 'ended'
    and answered_at is not null
    and coalesce(ended_at, created_at) between v_from and v_to;

  select count(*) into v_daily_calls
  from public.calls
  where created_at between v_from and v_to;

  select
    coalesce(sum(amount_minor), 0),
    coalesce(sum(base_coins), 0),
    coalesce(sum(bonus_coins), 0)
  into v_paid_sales_minor, v_purchased_coins, v_bonus_coins
  from public.payments
  where status = 'paid' and paid_at between v_from and v_to;

  select
    coalesce(sum(delta) filter (where entry_type = 'call_spend'), 0) * -1,
    coalesce(sum(delta) filter (where entry_type = 'refund'), 0)
  into v_spent_coins, v_refunded_coins
  from public.coin_ledger
  where created_at between v_from and v_to;

  select
    coalesce(sum(commission_minor), 0),
    coalesce(sum(commission_coins), 0)
  into v_commission_minor, v_commission_coins
  from public.commission_ledger
  where status = 'accrued' and created_at between v_from and v_to;

  select coalesce(sum(pending_minor), 0), coalesce(sum(available_minor), 0)
  into v_pending_earnings_minor, v_available_earnings_minor
  from public.earnings_wallets;

  select count(*), coalesce(sum(amount_minor), 0)
  into v_pending_withdrawals, v_pending_withdrawal_minor
  from public.withdrawal_requests
  where status in ('pending', 'under_review', 'approved', 'processing');

  select count(*) into v_failed_payments
  from public.payments
  where status = 'failed' and created_at between v_from and v_to;

  select count(*) into v_pending_kyc
  from public.kyc_verifications where status = 'pending';

  select count(*) into v_open_reports
  from public.reports where status in ('open', 'reviewing');

  with days as (
    select generate_series(
      date_trunc('day', v_from),
      date_trunc('day', v_to),
      interval '1 day'
    ) as d
  ),
  signups as (
    select date_trunc('day', created_at) as d, count(*) as c
    from public.profiles
    where created_at between v_from and v_to
    group by 1
  ),
  calls_d as (
    select date_trunc('day', created_at) as d, count(*) as c
    from public.calls
    where created_at between v_from and v_to
    group by 1
  ),
  sales_d as (
    select date_trunc('day', paid_at) as d, coalesce(sum(amount_minor), 0) as s
    from public.payments
    where status = 'paid' and paid_at between v_from and v_to
    group by 1
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'date', to_char(days.d, 'YYYY-MM-DD'),
        'signups', coalesce(signups.c, 0),
        'calls', coalesce(calls_d.c, 0),
        'sales_minor', coalesce(sales_d.s, 0)
      )
      order by days.d
    ),
    '[]'::jsonb
  )
  into v_series
  from days
  left join signups on signups.d = days.d
  left join calls_d on calls_d.d = days.d
  left join sales_d on sales_d.d = days.d;

  return jsonb_build_object(
    'generated_at', now(),
    'range', jsonb_build_object('from', v_from, 'to', v_to),
    'users', jsonb_build_object(
      'total', v_total_users,
      'new_in_range', v_new_users,
      'active_24h', v_active_users,
      'online_now', v_online_users
    ),
    'calls', jsonb_build_object(
      'completed_in_range', v_completed_calls,
      'total_minutes_in_range', round(v_call_seconds::numeric / 60, 1),
      'started_in_range', v_daily_calls
    ),
    'coins', jsonb_build_object(
      'paid_sales_minor', v_paid_sales_minor,
      'purchased_coins_sold_in_range', v_purchased_coins,
      'bonus_coins_distributed_in_range', v_bonus_coins,
      'spent_in_range', v_spent_coins,
      'refunded_in_range', v_refunded_coins
    ),
    'commission', jsonb_build_object(
      'accrued_minor_in_range', v_commission_minor,
      'accrued_coins_in_range', v_commission_coins
    ),
    'earnings', jsonb_build_object(
      'pending_minor_current', v_pending_earnings_minor,
      'available_minor_current', v_available_earnings_minor
    ),
    'queues', jsonb_build_object(
      'pending_withdrawals', v_pending_withdrawals,
      'pending_withdrawal_minor', v_pending_withdrawal_minor,
      'failed_payments_in_range', v_failed_payments,
      'pending_kyc', v_pending_kyc,
      'open_reports', v_open_reports
    ),
    'series', v_series
  );
end;
$$;

revoke all on function public.admin_dashboard(timestamptz, timestamptz) from public;
grant execute on function public.admin_dashboard(timestamptz, timestamptz) to authenticated;

create or replace function public.admin_list_users(
  p_search text default null,
  p_country text default null,
  p_status text default null,
  p_age_status text default null,
  p_email_verified boolean default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_country text := nullif(upper(btrim(coalesce(p_country, ''))), '');
  v_email_ok boolean := public.admin_has_permission('users.email.view');
  v_total bigint;
  v_rows jsonb;
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  perform public.admin_require('users.view');

  select count(*)
  into v_total
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  join auth.users u on u.id = p.id
  left join public.age_verifications av on av.user_id = p.id
  where (v_search is null
         or p.username ilike '%' || v_search || '%'
         or p.id::text ilike '%' || v_search || '%'
         or (v_email_ok and u.email ilike '%' || v_search || '%'))
    and (v_country is null or p.country_code = v_country)
    and (nullif(p_status, '') is null or pp.status = p_status::public.account_status)
    and (nullif(p_age_status, '') is null or av.status = p_age_status::public.age_verification_status)
    and (p_email_verified is null
         or (p_email_verified and u.email_confirmed_at is not null)
         or (not p_email_verified and u.email_confirmed_at is null))
    and (p_from is null or p.created_at >= p_from)
    and (p_to is null or p.created_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      p.id,
      p.username,
      case when v_email_ok then u.email else null end as email,
      p.country_code,
      p.avatar_url,
      p.created_at,
      pp.status,
      pp.language,
      u.email_confirmed_at,
      av.status as age_status,
      kv.status as kyc_status,
      coalesce(up.last_seen_at >= now() - interval '5 minutes', false) as online,
      up.last_seen_at,
      am.role as admin_role
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    join auth.users u on u.id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.kyc_verifications kv on kv.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    left join public.admin_members am on am.user_id = p.id
    where (v_search is null
           or p.username ilike '%' || v_search || '%'
           or p.id::text ilike '%' || v_search || '%'
           or (v_email_ok and u.email ilike '%' || v_search || '%'))
      and (v_country is null or p.country_code = v_country)
      and (nullif(p_status, '') is null or pp.status = p_status::public.account_status)
      and (nullif(p_age_status, '') is null or av.status = p_age_status::public.age_verification_status)
      and (p_email_verified is null
           or (p_email_verified and u.email_confirmed_at is not null)
           or (not p_email_verified and u.email_confirmed_at is null))
      and (p_from is null or p.created_at >= p_from)
      and (p_to is null or p.created_at <= p_to)
    order by p.created_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$$;

revoke all on function public.admin_list_users(text, text, text, text, boolean, timestamptz, timestamptz, integer, integer) from public;
grant execute on function public.admin_list_users(text, text, text, text, boolean, timestamptz, timestamptz, integer, integer) to authenticated;

create or replace function public.admin_get_user(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_email_ok boolean := public.admin_has_permission('users.email.view');
  v_finance_ok boolean := public.admin_has_permission('finance.view');
  v_profile public.profiles;
  v_private public.profiles_private;
  v_email text;
  v_confirmed timestamptz;
  v_presence timestamptz;
  v_wallet jsonb;
  v_earnings jsonb;
  v_methods jsonb := '[]'::jsonb;
  v_counts jsonb;
begin
  perform public.admin_require('users.view');

  select * into v_profile from public.profiles where id = p_user_id;
  if not found then
    raise exception 'user_not_found';
  end if;
  select * into v_private from public.profiles_private where user_id = p_user_id;

  begin
    select email, email_confirmed_at into v_email, v_confirmed
    from auth.users where id = p_user_id;
  exception when others then
    v_email := null;
    v_confirmed := null;
  end;

  select last_seen_at into v_presence from public.user_presence where user_id = p_user_id;

  select jsonb_build_object(
    'purchased_coins', cw.purchased_coins,
    'bonus_coins', cw.bonus_coins,
    'spent_coins', cw.spent_coins,
    'total_coins', cw.purchased_coins + cw.bonus_coins
  )
  into v_wallet
  from public.coin_wallets cw where cw.user_id = p_user_id;

  select jsonb_build_object(
    'pending_minor', ew.pending_minor,
    'available_minor', ew.available_minor,
    'in_transaction_minor', ew.in_transaction_minor,
    'withdrawn_minor', ew.withdrawn_minor
  )
  into v_earnings
  from public.earnings_wallets ew where ew.user_id = p_user_id;

  if v_finance_ok then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', pm.id,
      'method', pm.method,
      'account_holder', pm.account_holder,
      'bank_name', pm.bank_name,
      'bank_country', pm.bank_country,
      'iban_last4', case when pm.iban is not null then right(pm.iban, 4) else null end,
      'account_last4', case when pm.account_number is not null then right(pm.account_number, 4) else null end,
      'is_default', pm.is_default,
      'active', pm.active
    ) order by pm.created_at desc), '[]'::jsonb)
    into v_methods
    from public.payout_methods pm
    where pm.user_id = p_user_id;
  end if;

  select jsonb_build_object(
    'calls_total', (select count(*) from public.calls c where c.caller_id = p_user_id or c.callee_id = p_user_id),
    'reports_against', (select count(*) from public.reports r where r.reported_user_id = p_user_id),
    'open_reports_against', (select count(*) from public.reports r where r.reported_user_id = p_user_id and r.status in ('open', 'reviewing')),
    'blocks_made', (select count(*) from public.blocks b where b.blocker_id = p_user_id),
    'withdrawals_total', (select count(*) from public.withdrawal_requests w where w.user_id = p_user_id),
    'pending_withdrawals', (select count(*) from public.withdrawal_requests w where w.user_id = p_user_id and w.status in ('pending', 'under_review', 'approved', 'processing')),
    'support_tickets_open', (select count(*) from public.support_tickets s where s.user_id = p_user_id and s.status in ('open', 'in_progress', 'waiting_user'))
  )
  into v_counts;

  return jsonb_build_object(
    'user_id', v_profile.id,
    'username', v_profile.username,
    'first_name', v_profile.first_name,
    'last_name', v_profile.last_name,
    'bio', v_profile.bio,
    'avatar_url', v_profile.avatar_url,
    'country_code', v_profile.country_code,
    'created_at', v_profile.created_at,
    'updated_at', v_profile.updated_at,
    'price_per_minute', v_profile.price_per_minute,
    'discoverable', v_profile.discoverable,
    'email', case when v_email_ok then v_email else null end,
    'email_confirmed_at', case when v_email_ok then v_confirmed else null end,
    'birth_date', v_private.birth_date,
    'language', v_private.language,
    'status', v_private.status,
    'legacy_role', v_private.role,
    'show_last_seen', v_private.show_last_seen,
    'age_verification', (
      select jsonb_build_object('status', av.status, 'provider', av.provider, 'reviewed_at', av.reviewed_at)
      from public.age_verifications av where av.user_id = p_user_id
    ),
    'kyc', (
      select jsonb_build_object(
        'status', kv.status,
        'provider', kv.provider,
        'provider_reference', kv.provider_reference,
        'decision_reason', kv.decision_reason,
        'submitted_at', kv.submitted_at,
        'reviewed_at', kv.reviewed_at
      )
      from public.kyc_verifications kv where kv.user_id = p_user_id
    ),
    'admin_member', (
      select jsonb_build_object(
        'role', am.role, 'active', am.active, 'mfa_required', am.mfa_required,
        'display_name', am.display_name, 'created_at', am.created_at
      )
      from public.admin_members am where am.user_id = p_user_id
    ),
    'last_seen_at', v_presence,
    'online', coalesce(v_presence >= now() - interval '5 minutes', false),
    'coin_wallet', coalesce(v_wallet, jsonb_build_object(
      'purchased_coins', 0, 'bonus_coins', 0, 'spent_coins', 0, 'total_coins', 0
    )),
    'earnings_wallet', coalesce(v_earnings, jsonb_build_object(
      'pending_minor', 0, 'available_minor', 0, 'in_transaction_minor', 0, 'withdrawn_minor', 0
    )),
    'payout_methods', v_methods,
    'counts', v_counts
  );
end;
$$;

revoke all on function public.admin_get_user(uuid) from public;
grant execute on function public.admin_get_user(uuid) to authenticated;

create or replace function public.admin_list_calls(
  p_search text default null,
  p_status text default null,
  p_user_id uuid default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('calls.view');

  select count(*)
  into v_total
  from public.calls c
  join public.profiles cp on cp.id = c.caller_id
  join public.profiles ce on ce.id = c.callee_id
  where (v_search is null
         or c.id::text ilike '%' || v_search || '%'
         or c.room_name ilike '%' || v_search || '%'
         or cp.username ilike '%' || v_search || '%'
         or ce.username ilike '%' || v_search || '%')
    and (nullif(p_status, '') is null or c.status = p_status::public.call_status)
    and (p_user_id is null or c.caller_id = p_user_id or c.callee_id = p_user_id)
    and (p_from is null or c.created_at >= p_from)
    and (p_to is null or c.created_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      c.id,
      c.room_name,
      c.status,
      c.price_per_minute,
      c.created_at,
      c.answered_at,
      c.ended_at,
      c.duration_seconds,
      c.end_reason,
      c.billing_status,
      c.billed_seconds,
      c.charged_coins,
      c.caller_id,
      cp.username as caller_username,
      cp.country_code as caller_country,
      c.callee_id,
      ce.username as callee_username,
      ce.country_code as callee_country,
      cc.computed_coins,
      cc.shortfall_coins,
      cc.bonus_coins_spent,
      cc.purchased_coins_spent,
      el.net_minor as earnings_net_minor,
      el.net_coins as earnings_net_coins,
      cm.commission_minor,
      cm.commission_coins
    from public.calls c
    join public.profiles cp on cp.id = c.caller_id
    join public.profiles ce on ce.id = c.callee_id
    left join public.call_charges cc on cc.call_id = c.id
    left join public.earnings_ledger el on el.call_charge_id = cc.id
    left join public.commission_ledger cm on cm.call_charge_id = cc.id
    where (v_search is null
           or c.id::text ilike '%' || v_search || '%'
           or c.room_name ilike '%' || v_search || '%'
           or cp.username ilike '%' || v_search || '%'
           or ce.username ilike '%' || v_search || '%')
      and (nullif(p_status, '') is null or c.status = p_status::public.call_status)
      and (p_user_id is null or c.caller_id = p_user_id or c.callee_id = p_user_id)
      and (p_from is null or c.created_at >= p_from)
      and (p_to is null or c.created_at <= p_to)
    order by c.created_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_calls(text, text, uuid, timestamptz, timestamptz, integer, integer) from public;
grant execute on function public.admin_list_calls(text, text, uuid, timestamptz, timestamptz, integer, integer) to authenticated;

create or replace function public.admin_get_call(p_call_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_row jsonb;
begin
  perform public.admin_require('calls.view');

  select to_jsonb(t) into v_row
  from (
    select
      c.id, c.room_name, c.status, c.price_per_minute,
      c.created_at, c.answered_at, c.ended_at, c.duration_seconds, c.end_reason,
      c.billing_status, c.billing_started_at, c.billing_last_verified_at,
      c.billed_seconds, c.charged_coins,
      c.caller_id, cp.username as caller_username, cp.country_code as caller_country,
      c.callee_id, ce.username as callee_username, ce.country_code as callee_country,
      cc.id as call_charge_id, cc.computed_coins, cc.shortfall_coins,
      cc.bonus_coins_spent, cc.purchased_coins_spent,
      cc.commission_rate_bps, cc.usd_per_coin_micros,
      el.gross_coins, el.commission_coins, el.net_coins,
      el.gross_minor, el.commission_minor, el.net_minor, el.status as earnings_status,
      cm.commission_minor, cm.commission_coins
    from public.calls c
    join public.profiles cp on cp.id = c.caller_id
    join public.profiles ce on ce.id = c.callee_id
    left join public.call_charges cc on cc.call_id = c.id
    left join public.earnings_ledger el on el.call_charge_id = cc.id
    left join public.commission_ledger cm on cm.call_charge_id = cc.id
    where c.id = p_call_id
  ) t;

  if v_row is null then
    raise exception 'call_not_found';
  end if;

  return v_row;
end;
$$;

revoke all on function public.admin_get_call(uuid) from public;
grant execute on function public.admin_get_call(uuid) to authenticated;

create or replace function public.admin_finance_overview(
  p_from timestamptz default null,
  p_to timestamptz default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_from timestamptz := coalesce(p_from, now() - interval '30 days');
  v_to timestamptz := coalesce(p_to, now());
  v_settings jsonb;
  v_payments jsonb;
  v_refunds jsonb;
  v_coins jsonb;
  v_calls jsonb;
  v_earnings jsonb;
  v_withdrawals jsonb;
  v_rates jsonb;
  v_series jsonb;
begin
  perform public.admin_require('finance.view');

  if v_to < v_from then
    raise exception 'invalid_date_range';
  end if;

  select jsonb_build_object(
    'commission_rate_bps', public.commission_rate_at(now()),
    'configured', (public.commission_rate_at(now()) is not null and fs.usd_per_coin_micros is not null),
    'usd_per_coin_micros', fs.usd_per_coin_micros,
    'bonus_spend_first', fs.bonus_spend_first,
    'min_withdrawal_minor', fs.min_withdrawal_minor,
    'max_withdrawal_minor', fs.max_withdrawal_minor,
    'payout_provider', fs.payout_provider
  )
  into v_settings
  from public.finance_settings fs where fs.id = 1;

  select jsonb_build_object(
    'paid_count', count(*) filter (where p.status = 'paid'),
    'gross_sales_minor', coalesce(sum(p.amount_minor) filter (where p.status = 'paid'), 0),
    'purchased_coins_sold', coalesce(sum(p.base_coins) filter (where p.status = 'paid'), 0),
    'bonus_coins_distributed', coalesce(sum(p.bonus_coins) filter (where p.status = 'paid'), 0),
    'pending_count', count(*) filter (where p.status in ('pending', 'requires_action')),
    'failed_count', count(*) filter (where p.status = 'failed'),
    'refunded_count', count(*) filter (where p.status = 'refunded')
  )
  into v_payments
  from public.payments p
  where p.created_at between v_from and v_to;

  select jsonb_build_object(
    'refund_count', count(*),
    'refunded_minor', coalesce(sum(pr.amount_minor), 0)
  )
  into v_refunds
  from public.payment_refunds pr
  where pr.created_at between v_from and v_to;

  select jsonb_build_object(
    'spent_coins', coalesce(sum(cl.delta) filter (where cl.entry_type = 'call_spend'), 0) * -1,
    'refunded_coins', coalesce(sum(cl.delta) filter (where cl.entry_type = 'refund'), 0),
    'admin_adjustments', coalesce(sum(cl.delta) filter (where cl.entry_type = 'admin_adjustment'), 0),
    'purchased_balance_total', (select coalesce(sum(cw.purchased_coins), 0) from public.coin_wallets cw),
    'bonus_balance_total', (select coalesce(sum(cw.bonus_coins), 0) from public.coin_wallets cw)
  )
  into v_coins
  from public.coin_ledger cl
  where cl.created_at between v_from and v_to;

  select jsonb_build_object(
    'billed_seconds', coalesce(sum(cc.billed_seconds), 0),
    'charged_coins', coalesce(sum(cc.charged_coins), 0),
    'shortfall_coins', coalesce(sum(cc.shortfall_coins), 0),
    'charged_calls', count(*) filter (where cc.charged_coins > 0)
  )
  into v_calls
  from public.call_charges cc
  where cc.created_at between v_from and v_to;

  select jsonb_build_object(
    'net_minor', coalesce(sum(el.net_minor), 0),
    'net_coins', coalesce(sum(el.net_coins), 0),
    'pending_configuration_entries', count(*) filter (where el.status = 'pending_configuration'),
    'pending_minor_current', (select coalesce(sum(ew.pending_minor), 0) from public.earnings_wallets ew),
    'available_minor_current', (select coalesce(sum(ew.available_minor), 0) from public.earnings_wallets ew),
    'in_transaction_minor_current', (select coalesce(sum(ew.in_transaction_minor), 0) from public.earnings_wallets ew),
    'withdrawn_minor_current', (select coalesce(sum(ew.withdrawn_minor), 0) from public.earnings_wallets ew)
  )
  into v_earnings
  from public.earnings_ledger el
  where el.created_at between v_from and v_to;

  select coalesce(jsonb_object_agg(s.status::text, jsonb_build_object(
    'count', s.c,
    'amount_minor', s.amount
  )), '{}'::jsonb)
  into v_withdrawals
  from (
    select status, count(*) as c, coalesce(sum(amount_minor), 0) as amount
    from public.withdrawal_requests
    group by status
  ) s;

  select coalesce(jsonb_agg(jsonb_build_object(
    'base', er.base, 'quote', er.quote, 'rate_micros', er.rate_micros,
    'source', er.source, 'fetched_at', er.fetched_at
  ) order by er.quote), '[]'::jsonb)
  into v_rates
  from public.exchange_rates er;

  select coalesce(jsonb_agg(jsonb_build_object(
    'date', to_char(days.d, 'YYYY-MM-DD'),
    'sales_minor', coalesce(sales.s, 0),
    'spent_coins', coalesce(spend.c, 0),
    'commission_minor', coalesce(comm.c, 0)
  ) order by days.d), '[]'::jsonb)
  into v_series
  from (
    select generate_series(date_trunc('day', v_from), date_trunc('day', v_to), interval '1 day') as d
  ) days
  left join (
    select date_trunc('day', paid_at) as d, coalesce(sum(amount_minor), 0) as s
    from public.payments
    where status = 'paid' and paid_at between v_from and v_to
    group by 1
  ) sales on sales.d = days.d
  left join (
    select date_trunc('day', created_at) as d, coalesce(sum(delta), 0) * -1 as c
    from public.coin_ledger
    where entry_type = 'call_spend' and created_at between v_from and v_to
    group by 1
  ) spend on spend.d = days.d
  left join (
    select date_trunc('day', created_at) as d, coalesce(sum(commission_minor), 0) as c
    from public.commission_ledger
    where status = 'accrued' and created_at between v_from and v_to
    group by 1
  ) comm on comm.d = days.d;

  return jsonb_build_object(
    'generated_at', now(),
    'range', jsonb_build_object('from', v_from, 'to', v_to),
    'settings', v_settings,
    'payments', v_payments,
    'refunds', v_refunds,
    'coins', v_coins,
    'calls', v_calls,
    'earnings', v_earnings,
    'withdrawals', v_withdrawals,
    'exchange_rates', v_rates,
    'series', v_series
  );
end;
$$;

revoke all on function public.admin_finance_overview(timestamptz, timestamptz) from public;
grant execute on function public.admin_finance_overview(timestamptz, timestamptz) to authenticated;

create or replace function public.admin_list_payments(
  p_search text default null,
  p_status text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_email_ok boolean := public.admin_has_permission('users.email.view');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('finance.view');

  select count(*)
  into v_total
  from public.payments p
  join public.profiles pr on pr.id = p.user_id
  join auth.users u on u.id = p.user_id
  where (v_search is null
         or p.id::text ilike '%' || v_search || '%'
         or pr.username ilike '%' || v_search || '%'
         or p.provider_payment_id ilike '%' || v_search || '%'
         or (v_email_ok and u.email ilike '%' || v_search || '%'))
    and (nullif(p_status, '') is null or p.status = p_status::public.payment_status)
    and (p_from is null or p.created_at >= p_from)
    and (p_to is null or p.created_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      p.id, p.user_id, pr.username, case when v_email_ok then u.email else null end as email,
      p.package_id, pk.code as package_code,
      p.amount_minor, p.currency, p.base_coins, p.bonus_coins, p.total_coins,
      p.provider, p.status, p.provider_payment_id, p.failure_code,
      p.created_at, p.paid_at, p.refunded_at
    from public.payments p
    join public.profiles pr on pr.id = p.user_id
    join auth.users u on u.id = p.user_id
    left join public.coin_packages pk on pk.id = p.package_id
    where (v_search is null
           or p.id::text ilike '%' || v_search || '%'
           or pr.username ilike '%' || v_search || '%'
           or p.provider_payment_id ilike '%' || v_search || '%'
           or (v_email_ok and u.email ilike '%' || v_search || '%'))
      and (nullif(p_status, '') is null or p.status = p_status::public.payment_status)
      and (p_from is null or p.created_at >= p_from)
      and (p_to is null or p.created_at <= p_to)
    order by p.created_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_payments(text, text, timestamptz, timestamptz, integer, integer) from public;
grant execute on function public.admin_list_payments(text, text, timestamptz, timestamptz, integer, integer) to authenticated;

create or replace function public.admin_list_coin_ledger(
  p_user_id uuid default null,
  p_entry_type text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('finance.view');

  select count(*)
  into v_total
  from public.coin_ledger cl
  where (p_user_id is null or cl.user_id = p_user_id)
    and (nullif(p_entry_type, '') is null or cl.entry_type = p_entry_type::public.coin_entry_type)
    and (p_from is null or cl.created_at >= p_from)
    and (p_to is null or cl.created_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      cl.id, cl.user_id, pr.username, cl.entry_type, cl.coin_kind, cl.delta,
      cl.balance_before, cl.balance_after, cl.status,
      cl.payment_id, cl.call_charge_id, cl.created_at
    from public.coin_ledger cl
    left join public.profiles pr on pr.id = cl.user_id
    where (p_user_id is null or cl.user_id = p_user_id)
      and (nullif(p_entry_type, '') is null or cl.entry_type = p_entry_type::public.coin_entry_type)
      and (p_from is null or cl.created_at >= p_from)
      and (p_to is null or cl.created_at <= p_to)
    order by cl.created_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_coin_ledger(uuid, text, timestamptz, timestamptz, integer, integer) from public;
grant execute on function public.admin_list_coin_ledger(uuid, text, timestamptz, timestamptz, integer, integer) to authenticated;

create or replace function public.admin_list_earnings(
  p_user_id uuid default null,
  p_status text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('earnings.view');

  select count(*)
  into v_total
  from public.earnings_ledger el
  where (p_user_id is null or el.user_id = p_user_id)
    and (nullif(p_status, '') is null or el.status = p_status::public.earnings_status)
    and (p_from is null or el.created_at >= p_from)
    and (p_to is null or el.created_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      el.id, el.user_id, pr.username, el.call_charge_id, el.entry_type,
      el.gross_coins, el.commission_coins, el.net_coins,
      el.gross_minor, el.commission_minor, el.net_minor,
      el.commission_rate_bps, el.usd_per_coin_micros, el.status, el.created_at
    from public.earnings_ledger el
    left join public.profiles pr on pr.id = el.user_id
    where (p_user_id is null or el.user_id = p_user_id)
      and (nullif(p_status, '') is null or el.status = p_status::public.earnings_status)
      and (p_from is null or el.created_at >= p_from)
      and (p_to is null or el.created_at <= p_to)
    order by el.created_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_earnings(uuid, text, timestamptz, timestamptz, integer, integer) from public;
grant execute on function public.admin_list_earnings(uuid, text, timestamptz, timestamptz, integer, integer) to authenticated;

create or replace function public.admin_list_commissions(
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('finance.view');

  select count(*) into v_total
  from public.commission_ledger cm
  where (p_from is null or cm.created_at >= p_from)
    and (p_to is null or cm.created_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      cm.id, cm.callee_id, pr.username as callee_username, cm.call_charge_id,
      cm.gross_coins, cm.commission_coins, cm.commission_rate_bps,
      cm.gross_minor, cm.commission_minor, cm.status, cm.created_at
    from public.commission_ledger cm
    left join public.profiles pr on pr.id = cm.callee_id
    where (p_from is null or cm.created_at >= p_from)
      and (p_to is null or cm.created_at <= p_to)
    order by cm.created_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_commissions(timestamptz, timestamptz, integer, integer) from public;
grant execute on function public.admin_list_commissions(timestamptz, timestamptz, integer, integer) to authenticated;

create or replace function public.admin_list_withdrawals(
  p_search text default null,
  p_status text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_email_ok boolean := public.admin_has_permission('users.email.view');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('withdrawals.view');

  select count(*)
  into v_total
  from public.withdrawal_requests w
  join public.profiles pr on pr.id = w.user_id
  join auth.users u on u.id = w.user_id
  where (v_search is null
         or w.id::text ilike '%' || v_search || '%'
         or pr.username ilike '%' || v_search || '%'
         or w.provider_reference ilike '%' || v_search || '%'
         or (v_email_ok and u.email ilike '%' || v_search || '%'))
    and (nullif(p_status, '') is null or w.status = p_status::public.withdrawal_status)
    and (p_from is null or w.requested_at >= p_from)
    and (p_to is null or w.requested_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.requested_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      w.id, w.user_id, pr.username, case when v_email_ok then u.email else null end as email,
      w.amount_minor, w.currency, w.status, w.payout_snapshot,
      w.provider, w.provider_reference, w.failure_reason,
      w.requested_at, w.resolved_at,
      kv.status as kyc_status
    from public.withdrawal_requests w
    join public.profiles pr on pr.id = w.user_id
    join auth.users u on u.id = w.user_id
    left join public.kyc_verifications kv on kv.user_id = w.user_id
    where (v_search is null
           or w.id::text ilike '%' || v_search || '%'
           or pr.username ilike '%' || v_search || '%'
           or w.provider_reference ilike '%' || v_search || '%'
           or (v_email_ok and u.email ilike '%' || v_search || '%'))
      and (nullif(p_status, '') is null or w.status = p_status::public.withdrawal_status)
      and (p_from is null or w.requested_at >= p_from)
      and (p_to is null or w.requested_at <= p_to)
    order by w.requested_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_withdrawals(text, text, timestamptz, timestamptz, integer, integer) from public;
grant execute on function public.admin_list_withdrawals(text, text, timestamptz, timestamptz, integer, integer) to authenticated;

create or replace function public.admin_get_withdrawal(p_withdrawal_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_req jsonb;
  v_events jsonb;
begin
  perform public.admin_require('withdrawals.view');

  select to_jsonb(t) into v_req
  from (
    select
      w.id, w.user_id, pr.username, w.amount_minor, w.currency, w.status,
      w.payout_snapshot, w.provider, w.provider_reference, w.failure_reason,
      w.requested_at, w.resolved_at, w.updated_at,
      kv.status as kyc_status, kv.decision_reason as kyc_reason,
      ew.available_minor, ew.pending_minor, ew.in_transaction_minor, ew.withdrawn_minor
    from public.withdrawal_requests w
    join public.profiles pr on pr.id = w.user_id
    left join public.kyc_verifications kv on kv.user_id = w.user_id
    left join public.earnings_wallets ew on ew.user_id = w.user_id
    where w.id = p_withdrawal_id
  ) t;

  if v_req is null then
    raise exception 'withdrawal_not_found';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id,
    'event_type', e.event_type,
    'status', e.status,
    'actor_id', e.actor_id,
    'provider_reference', e.provider_reference,
    'reason', e.reason,
    'created_at', e.created_at
  ) order by e.created_at), '[]'::jsonb)
  into v_events
  from public.withdrawal_events e
  where e.withdrawal_id = p_withdrawal_id;

  return jsonb_build_object('request', v_req, 'events', v_events);
end;
$$;

revoke all on function public.admin_get_withdrawal(uuid) from public;
grant execute on function public.admin_get_withdrawal(uuid) to authenticated;

create or replace function public.admin_list_kyc(
  p_status text default null,
  p_search text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('kyc.view');

  select count(*)
  into v_total
  from public.kyc_verifications kv
  join public.profiles pr on pr.id = kv.user_id
  where (nullif(p_status, '') is null or kv.status = p_status::public.kyc_status)
    and (v_search is null
         or pr.username ilike '%' || v_search || '%'
         or kv.user_id::text ilike '%' || v_search || '%')
    and (p_from is null or kv.submitted_at >= p_from)
    and (p_to is null or kv.submitted_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.submitted_at desc nulls last), '[]'::jsonb)
  into v_rows
  from (
    select
      kv.user_id, pr.username, pr.country_code,
      kv.status, kv.provider, kv.provider_reference, kv.decision_reason,
      kv.submitted_at, kv.reviewed_at, kv.created_at,
      (select count(*) from public.kyc_documents d where d.user_id = kv.user_id) as document_count
    from public.kyc_verifications kv
    join public.profiles pr on pr.id = kv.user_id
    where (nullif(p_status, '') is null or kv.status = p_status::public.kyc_status)
      and (v_search is null
           or pr.username ilike '%' || v_search || '%'
           or kv.user_id::text ilike '%' || v_search || '%')
      and (p_from is null or kv.submitted_at >= p_from)
      and (p_to is null or kv.submitted_at <= p_to)
    order by kv.submitted_at desc nulls last
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_kyc(text, text, timestamptz, timestamptz, integer, integer) from public;
grant execute on function public.admin_list_kyc(text, text, timestamptz, timestamptz, integer, integer) to authenticated;

create or replace function public.admin_get_kyc(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_row jsonb;
  v_docs jsonb;
begin
  perform public.admin_require('kyc.view');

  select jsonb_build_object(
    'user_id', p.id,
    'username', p.username,
    'country_code', p.country_code,
    'created_at', p.created_at,
    'status', kv.status,
    'provider', kv.provider,
    'provider_reference', kv.provider_reference,
    'decision_reason', kv.decision_reason,
    'submitted_at', kv.submitted_at,
    'reviewed_at', kv.reviewed_at,
    'age_status', (select av.status from public.age_verifications av where av.user_id = p.id),
    'email', case when public.admin_has_permission('users.email.view')
      then (select u.email from auth.users u where u.id = p.id) else null end
  )
  into v_row
  from public.profiles p
  left join public.kyc_verifications kv on kv.user_id = p.id
  where p.id = p_user_id;

  if v_row is null then
    raise exception 'user_not_found';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id,
    'kind', d.kind,
    'storage_path', d.storage_path,
    'mime_type', d.mime_type,
    'size_bytes', d.size_bytes,
    'uploaded_at', d.uploaded_at
  ) order by d.uploaded_at), '[]'::jsonb)
  into v_docs
  from public.kyc_documents d
  where d.user_id = p_user_id;

  return jsonb_build_object(
    'review', v_row,
    'documents', v_docs
  );
end;
$$;

revoke all on function public.admin_get_kyc(uuid) from public;
grant execute on function public.admin_get_kyc(uuid) to authenticated;

create or replace function public.admin_list_reports(
  p_status text default null,
  p_reason text default null,
  p_search text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('reports.view');

  select count(*)
  into v_total
  from public.reports r
  join public.profiles rp on rp.id = r.reporter_id
  join public.profiles tp on tp.id = r.reported_user_id
  where (nullif(p_status, '') is null or r.status = p_status::public.report_status)
    and (nullif(p_reason, '') is null or r.reason = p_reason::public.report_reason)
    and (v_search is null
         or r.id::text ilike '%' || v_search || '%'
         or rp.username ilike '%' || v_search || '%'
         or tp.username ilike '%' || v_search || '%')
    and (p_from is null or r.created_at >= p_from)
    and (p_to is null or r.created_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      r.id, r.status, r.reason, r.details, r.created_at, r.updated_at,
      r.reporter_id, rp.username as reporter_username,
      r.reported_user_id, tp.username as reported_username,
      r.admin_note, r.resolution, r.handled_by, r.resolved_at,
      (select p.username from public.profiles p where p.id = r.handled_by) as handled_by_username
    from public.reports r
    join public.profiles rp on rp.id = r.reporter_id
    join public.profiles tp on tp.id = r.reported_user_id
    where (nullif(p_status, '') is null or r.status = p_status::public.report_status)
      and (nullif(p_reason, '') is null or r.reason = p_reason::public.report_reason)
      and (v_search is null
           or r.id::text ilike '%' || v_search || '%'
           or rp.username ilike '%' || v_search || '%'
           or tp.username ilike '%' || v_search || '%')
      and (p_from is null or r.created_at >= p_from)
      and (p_to is null or r.created_at <= p_to)
    order by r.created_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_reports(text, text, text, timestamptz, timestamptz, integer, integer) from public;
grant execute on function public.admin_list_reports(text, text, text, timestamptz, timestamptz, integer, integer) to authenticated;

create or replace function public.admin_get_report(p_report_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_row jsonb;
begin
  perform public.admin_require('reports.view');

  select to_jsonb(t) into v_row
  from (
    select
      r.*,
      rp.username as reporter_username,
      tp.username as reported_username,
      rpp.country_code as reporter_country,
      tpp.country_code as reported_country,
      (select p.username from public.profiles p where p.id = r.handled_by) as handled_by_username
    from public.reports r
    join public.profiles rp on rp.id = r.reporter_id
    join public.profiles tp on tp.id = r.reported_user_id
    left join public.profiles rpp on rpp.id = r.reporter_id
    left join public.profiles tpp on tpp.id = r.reported_user_id
    where r.id = p_report_id
  ) t;

  if v_row is null then
    raise exception 'report_not_found';
  end if;

  return v_row;
end;
$$;

revoke all on function public.admin_get_report(uuid) from public;
grant execute on function public.admin_get_report(uuid) to authenticated;

create or replace function public.admin_list_support_tickets(
  p_status text default null,
  p_search text default null,
  p_assigned_to_me boolean default false,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('support.view');

  select count(*)
  into v_total
  from public.support_tickets s
  join public.profiles pr on pr.id = s.user_id
  where (nullif(p_status, '') is null or s.status = p_status::public.support_ticket_status)
    and (not coalesce(p_assigned_to_me, false) or s.assigned_to = (select auth.uid()))
    and (v_search is null
         or s.id::text ilike '%' || v_search || '%'
         or s.subject ilike '%' || v_search || '%'
         or pr.username ilike '%' || v_search || '%');

  select coalesce(jsonb_agg(to_jsonb(t) order by t.last_message_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      s.id, s.user_id, pr.username, s.category, s.subject, s.status,
      s.assigned_to, ap.username as assigned_username,
      s.last_message_at, s.created_at, s.updated_at, s.closed_at,
      (select count(*) from public.support_ticket_messages m where m.ticket_id = s.id) as message_count
    from public.support_tickets s
    join public.profiles pr on pr.id = s.user_id
    left join public.profiles ap on ap.id = s.assigned_to
    where (nullif(p_status, '') is null or s.status = p_status::public.support_ticket_status)
      and (not coalesce(p_assigned_to_me, false) or s.assigned_to = (select auth.uid()))
      and (v_search is null
           or s.id::text ilike '%' || v_search || '%'
           or s.subject ilike '%' || v_search || '%'
           or pr.username ilike '%' || v_search || '%')
    order by s.last_message_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_support_tickets(text, text, boolean, integer, integer) from public;
grant execute on function public.admin_list_support_tickets(text, text, boolean, integer, integer) to authenticated;

create or replace function public.admin_get_support_ticket(p_ticket_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_ticket jsonb;
  v_messages jsonb;
begin
  perform public.admin_require('support.view');

  select to_jsonb(t) into v_ticket
  from (
    select
      s.*, pr.username, pr.country_code,
      ap.username as assigned_username,
      case when public.admin_has_permission('users.email.view')
        then (select u.email from auth.users u where u.id = s.user_id) else null end as email
    from public.support_tickets s
    join public.profiles pr on pr.id = s.user_id
    left join public.profiles ap on ap.id = s.assigned_to
    where s.id = p_ticket_id
  ) t;

  if v_ticket is null then
    raise exception 'ticket_not_found';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id,
    'author_id', m.author_id,
    'author_role', m.author_role,
    'author_username', (select p.username from public.profiles p where p.id = m.author_id),
    'body', m.body,
    'created_at', m.created_at
  ) order by m.created_at), '[]'::jsonb)
  into v_messages
  from public.support_ticket_messages m
  where m.ticket_id = p_ticket_id;

  return jsonb_build_object('ticket', v_ticket, 'messages', v_messages);
end;
$$;

revoke all on function public.admin_get_support_ticket(uuid) from public;
grant execute on function public.admin_get_support_ticket(uuid) to authenticated;

create or replace function public.admin_list_audit(
  p_actor_id uuid default null,
  p_action text default null,
  p_entity text default null,
  p_entity_id text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 200));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('audit.view');

  select count(*)
  into v_total
  from public.admin_audit_log a
  where (p_actor_id is null or a.actor_id = p_actor_id)
    and (nullif(p_action, '') is null or a.action = p_action)
    and (nullif(p_entity, '') is null or a.entity = p_entity)
    and (nullif(p_entity_id, '') is null or a.entity_id = p_entity_id)
    and (p_from is null or a.created_at >= p_from)
    and (p_to is null or a.created_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      a.id, a.actor_id, pr.username as actor_username, a.actor_role,
      a.action, a.entity, a.entity_id, a.before_data, a.after_data,
      a.reason, a.ip::text as ip, a.user_agent, a.created_at
    from public.admin_audit_log a
    left join public.profiles pr on pr.id = a.actor_id
    where (p_actor_id is null or a.actor_id = p_actor_id)
      and (nullif(p_action, '') is null or a.action = p_action)
      and (nullif(p_entity, '') is null or a.entity = p_entity)
      and (nullif(p_entity_id, '') is null or a.entity_id = p_entity_id)
      and (p_from is null or a.created_at >= p_from)
      and (p_to is null or a.created_at <= p_to)
    order by a.created_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_audit(uuid, text, text, text, timestamptz, timestamptz, integer, integer) from public;
grant execute on function public.admin_list_audit(uuid, text, text, text, timestamptz, timestamptz, integer, integer) to authenticated;

create or replace function public.admin_list_finance_audit(
  p_action text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 200));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  if not (public.admin_has_permission('audit.view') or public.admin_has_permission('finance.view')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select count(*)
  into v_total
  from public.finance_audit_log f
  where (nullif(p_action, '') is null or f.action = p_action)
    and (p_from is null or f.created_at >= p_from)
    and (p_to is null or f.created_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      f.id, f.actor_id, pr.username as actor_username, f.action,
      f.target_user_id, tp.username as target_username,
      f.entity, f.entity_id, f.details, f.created_at
    from public.finance_audit_log f
    left join public.profiles pr on pr.id = f.actor_id
    left join public.profiles tp on tp.id = f.target_user_id
    where (nullif(p_action, '') is null or f.action = p_action)
      and (p_from is null or f.created_at >= p_from)
      and (p_to is null or f.created_at <= p_to)
    order by f.created_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_finance_audit(text, timestamptz, timestamptz, integer, integer) from public;
grant execute on function public.admin_list_finance_audit(text, timestamptz, timestamptz, integer, integer) to authenticated;

create or replace function public.admin_list_members(
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('admins.manage');

  select count(*) into v_total from public.admin_members;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at), '[]'::jsonb)
  into v_rows
  from (
    select
      am.user_id, pr.username, u.email, am.role, am.active, am.mfa_required,
      am.display_name, am.created_at, am.updated_at,
      coalesce((
        select jsonb_agg(distinct permission order by permission)
        from (
          select rp.permission from public.admin_role_permissions rp where rp.role = am.role
          union
          select mp.permission from public.admin_member_permissions mp where mp.user_id = am.user_id
        ) p
      ), '[]'::jsonb) as permissions
    from public.admin_members am
    join public.profiles pr on pr.id = am.user_id
    join auth.users u on u.id = am.user_id
    order by am.created_at
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_members(integer, integer) from public;
grant execute on function public.admin_list_members(integer, integer) to authenticated;

create or replace function public.admin_list_admin_candidates(
  p_search text default null,
  p_limit integer default 10
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 10), 25));
  v_rows jsonb;
begin
  perform public.admin_require('admins.manage');

  select coalesce(jsonb_agg(to_jsonb(t) order by t.username), '[]'::jsonb)
  into v_rows
  from (
    select p.id, p.username, u.email, p.country_code
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.admin_members am on am.user_id = p.id
    where am.user_id is null
      and (v_search is null
           or p.username ilike '%' || v_search || '%'
           or p.id::text ilike '%' || v_search || '%'
           or u.email ilike '%' || v_search || '%')
    order by p.username
    limit v_limit
  ) t;

  return v_rows;
end;
$$;

revoke all on function public.admin_list_admin_candidates(text, integer) from public;
grant execute on function public.admin_list_admin_candidates(text, integer) to authenticated;

create or replace function public.admin_list_commission_history(
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  if not (public.admin_has_permission('finance.view') or public.admin_has_permission('commission.manage')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select count(*) into v_total from public.commission_rate_history;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.effective_from desc), '[]'::jsonb)
  into v_rows
  from (
    select h.id, h.rate_bps, h.effective_from, h.reason, h.created_by,
      pr.username as created_by_username, h.created_at
    from public.commission_rate_history h
    left join public.profiles pr on pr.id = h.created_by
    order by h.effective_from desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_commission_history(integer, integer) from public;
grant execute on function public.admin_list_commission_history(integer, integer) to authenticated;

commit;
