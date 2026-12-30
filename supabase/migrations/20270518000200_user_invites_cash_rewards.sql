-- 20270518000200_user_invites_cash_rewards.sql
-- Kullanıcı davet raporu (admin_user_invites_report / admin_user_invites_by_inviter)
-- USD davet ödüllerini de döndürür: satırlarda reward_minor, davet eden
-- özetlerinde reward_minor, totals içinde total_reward_minor.
-- Eski coin alanları (reward_coins / total_reward_coins) korunur.

begin;

CREATE OR REPLACE FUNCTION public.admin_user_invites_report(p_search text DEFAULT NULL::text, p_state text DEFAULT NULL::text, p_source text DEFAULT NULL::text, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_state text := nullif(lower(btrim(coalesce(p_state, ''))), '');
  v_source text := nullif(lower(btrim(coalesce(p_source, ''))), '');
  v_from timestamptz;
  v_to timestamptz;
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 1000));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_result jsonb;
begin
  perform public.admin_require('invite.view');

  if v_state is not null and v_state not in ('active', 'suspended', 'deleted') then
    raise exception 'invalid_state' using errcode = '22023';
  end if;
  if v_source is not null and v_source not in ('link', 'deeplink', 'code', 'manual', 'store', 'legacy') then
    raise exception 'invalid_source' using errcode = '22023';
  end if;
  if p_from is not null and p_to is not null and p_from > p_to then
    raise exception 'invalid_range' using errcode = '22023';
  end if;

  v_from := case
    when p_from is null then null
    else (p_from::timestamp at time zone 'Europe/Istanbul')
  end;
  v_to := case
    when p_to is null then null
    else ((p_to + 1)::timestamp at time zone 'Europe/Istanbul')
  end;

  with base as materialized (
    select
      i.invitee_id,
      i.inviter_id,
      i.code,
      i.status::text as invite_status,
      i.attribution_source,
      i.campaign_id,
      i.click_id,
      i.flagged,
      i.review_status,
      i.total_reward_coins,
      i.total_reward_minor,
      i.created_at as invited_at,
      i.attributed_at,
      i.registered_at,
      i.verified_at,
      i.expires_at,
      i.completed_at,
      -- davet edilen
      p.id as invitee_profile_id,
      p.username as invitee_username,
      p.first_name as invitee_first_name,
      p.last_name as invitee_last_name,
      p.avatar_url as invitee_avatar_url,
      p.public_id as invitee_public_id,
      p.country_code as invitee_country_code,
      p.gender::text as invitee_gender,
      p.created_at as invitee_profile_created_at,
      au.email as invitee_email,
      au.created_at as invitee_account_created_at,
      au.last_sign_in_at as invitee_last_sign_in_at,
      pp.status::text as invitee_profile_status,
      pp.onboarding_completed as invitee_onboarding_completed,
      pp.suspended_until as invitee_suspended_until,
      ua.signup_country,
      ua.signup_city,
      ua.signup_region,
      ua.channel as signup_channel,
      ua.platform as signup_platform,
      sd.deleted_at as self_deleted_at,
      ad.created_at as admin_deleted_at,
      acd.requested_at as deletion_requested_at,
      acd.actor::text as deletion_actor,
      case
        when sd.user_id is not null or ad.user_id is not null or acd.user_id is not null or p.id is null then 'deleted'
        else coalesce(pp.status::text, 'active')
      end as account_state,
      case
        when sd.user_id is not null then 'self'
        when ad.user_id is not null then 'admin'
        when acd.user_id is not null then coalesce(acd.actor::text, 'system')
        when p.id is null then 'unknown'
        else null
      end as deleted_kind,
      case
        when sd.user_id is not null then sd.deleted_at
        when ad.user_id is not null then ad.created_at
        when acd.user_id is not null then coalesce(acd.requested_at, acd.personal_erased_at, acd.financial_erased_at)
        when p.id is null then au.deleted_at
        else null
      end as deleted_at,
      -- davet eden
      ip.id as inviter_profile_id,
      ip.username as inviter_username,
      ip.first_name as inviter_first_name,
      ip.last_name as inviter_last_name,
      ip.avatar_url as inviter_avatar_url,
      ip.public_id as inviter_public_id,
      ip.country_code as inviter_country_code,
      ipp.location_label as inviter_location_label,
      ipp.share_location as inviter_share_location,
      uci.platform as inviter_platform,
      ic.created_at as code_created_at,
      case
        when isd.user_id is not null or iad.user_id is not null or ip.id is null then 'deleted'
        else coalesce(ipp.status::text, 'active')
      end as inviter_account_state
    from public.invites i
    left join public.profiles p on p.id = i.invitee_id
    left join public.profiles_private pp on pp.user_id = i.invitee_id
    left join auth.users au on au.id = i.invitee_id
    left join public.self_deleted_users sd on sd.user_id = i.invitee_id
    left join public.admin_deleted_users ad on ad.user_id = i.invitee_id
    left join public.account_deletions acd on acd.user_id = i.invitee_id
    left join public.user_acquisition ua on ua.user_id = i.invitee_id
    left join public.profiles ip on ip.id = i.inviter_id
    left join public.profiles_private ipp on ipp.user_id = i.inviter_id
    left join public.self_deleted_users isd on isd.user_id = i.inviter_id
    left join public.admin_deleted_users iad on iad.user_id = i.inviter_id
    left join public.invite_codes ic on ic.user_id = i.inviter_id and ic.code = i.code
    left join public.user_client_info uci on uci.user_id = i.inviter_id
    where (v_search is null
        or i.invitee_id::text = lower(v_search)
        or coalesce(p.username, '') ilike '%' || v_search || '%'
        or coalesce(btrim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), '') ilike '%' || v_search || '%'
        or coalesce(p.public_id, '') ilike '%' || v_search || '%'
        or coalesce(au.email, '') ilike '%' || v_search || '%'
        or coalesce(ip.username, '') ilike '%' || v_search || '%'
        or coalesce(btrim(coalesce(ip.first_name, '') || ' ' || coalesce(ip.last_name, '')), '') ilike '%' || v_search || '%'
        or coalesce(i.code, '') ilike '%' || v_search || '%')
      and (v_source is null or i.attribution_source = v_source)
      and (v_from is null or i.created_at >= v_from)
      and (v_to is null or i.created_at < v_to)
  ),
  scoped as materialized (
    select *
    from base
    where v_state is null
       or (v_state = 'active' and account_state = 'active')
       or (v_state = 'suspended' and account_state in ('restricted', 'suspended', 'closed'))
       or (v_state = 'deleted' and account_state = 'deleted')
  ),
  enriched as materialized (
    select
      sc.*,
      coalesce(act.active_days, 0) as active_days,
      coalesce(sess.sessions_count, 0) as app_sessions,
      coalesce(sess.app_minutes, 0) as app_minutes,
      coalesce(msg.messages_sent, 0) as messages_sent,
      coalesce(cl.calls_total, 0) as calls_total,
      coalesce(cl.calls_ended, 0) as calls_ended,
      coalesce(cl.call_minutes, 0) as call_minutes,
      coalesce(ct.contacts_count, 0) as contacts_count,
      coalesce(cw.purchased_coins, 0) as wallet_purchased_coins,
      coalesce(cw.bonus_coins, 0) as wallet_bonus_coins,
      coalesce(cw.spent_coins, 0) as wallet_spent_coins,
      coalesce(cw.total_coins, 0) as wallet_total_coins,
      coalesce(pay.paid_count, 0) as paid_count,
      coalesce(pay.paid_coins, 0) as paid_coins,
      coalesce(pay.paid_amount_minor, 0) as paid_amount_minor,
      pay.paid_currency,
      coalesce(shr.share_count, 0) as inviter_share_count,
      shr.last_shared_at as inviter_last_shared_at,
      shr.last_share_channel as inviter_last_share_channel,
      shr.last_share_platform as inviter_last_share_platform,
      shr.last_share_country as inviter_last_share_country,
      coalesce(clk.click_count, 0) as inviter_click_count,
      clk.last_click_at as inviter_last_click_at,
      clk.last_click_platform as inviter_last_click_platform,
      clk.last_click_country as inviter_last_click_country,
      rc.platform as click_platform,
      rc.country_code as click_country,
      rc.created_at as click_at,
      greatest(
        up.last_seen_at,
        sess.last_session_at,
        act.last_active_day_at,
        msg.last_message_at,
        cl.last_call_at,
        uls.last_login_at,
        uci2.last_seen_at,
        sc.invitee_last_sign_in_at
      ) as last_active_at
    from scoped sc
    left join lateral (
      select count(*)::int as active_days,
             max(ad.last_seen_at) as last_active_day_at
      from public.user_activity_days ad
      where ad.user_id = sc.invitee_id
    ) act on true
    left join lateral (
      select count(*)::int as sessions_count,
             round(coalesce(sum(greatest(0,
               extract(epoch from (
                 coalesce(vs.ended_at, vs.last_seen_at, vs.started_at) - vs.started_at
               )) / 60.0)), 0)::numeric, 1) as app_minutes,
             max(coalesce(vs.ended_at, vs.last_seen_at, vs.started_at)) as last_session_at
      from public.visitor_sessions vs
      where vs.user_id = sc.invitee_id
        and vs.source = 'app'
        and vs.started_at is not null
    ) sess on true
    left join lateral (
      select count(*)::int as messages_sent,
             max(m.created_at) as last_message_at
      from public.messages m
      where m.sender_id = sc.invitee_id
        and m.deleted_at is null
    ) msg on true
    left join lateral (
      select count(*)::int as calls_total,
             count(*) filter (where c.status::text = 'ended')::int as calls_ended,
             round(coalesce(sum(case when c.status::text = 'ended' then coalesce(c.duration_seconds, 0) else 0 end), 0)::numeric / 60.0, 1) as call_minutes,
             max(c.created_at) as last_call_at
      from public.calls c
      where c.caller_id = sc.invitee_id or c.callee_id = sc.invitee_id
    ) cl on true
    left join lateral (
      select count(distinct x.other_id)::int as contacts_count
      from (
        select cp2.user_id as other_id
        from public.conversation_participants cp1
        join public.conversation_participants cp2
          on cp2.conversation_id = cp1.conversation_id
         and cp2.user_id <> cp1.user_id
        where cp1.user_id = sc.invitee_id
          and cp1.deleted_at is null
        union
        select case when c2.caller_id = sc.invitee_id then c2.callee_id else c2.caller_id end as other_id
        from public.calls c2
        where c2.caller_id = sc.invitee_id or c2.callee_id = sc.invitee_id
      ) x
      where x.other_id is not null
    ) ct on true
    left join public.coin_wallets cw on cw.user_id = sc.invitee_id
    left join lateral (
      select count(*)::int as paid_count,
             coalesce(sum(pay.total_coins), 0)::bigint as paid_coins,
             coalesce(sum(pay.amount_minor), 0)::bigint as paid_amount_minor,
             max(pay.currency)::text as paid_currency
      from public.payments pay
      where pay.user_id = sc.invitee_id
        and pay.status::text = 'paid'
        and pay.provider::text <> 'qa_test'
    ) pay on true
    left join lateral (
      select count(*)::int as share_count,
             max(e.created_at) as last_shared_at,
             (array_agg(e.channel order by e.created_at desc))[1] as last_share_channel,
             (array_agg(e.platform order by e.created_at desc))[1] as last_share_platform,
             (array_agg(e.country_code order by e.created_at desc))[1] as last_share_country
      from public.referral_share_events e
      where e.user_id = sc.inviter_id
    ) shr on true
    left join lateral (
      select count(*)::int as click_count,
             max(cl2.created_at) as last_click_at,
             (array_agg(cl2.platform order by cl2.created_at desc))[1] as last_click_platform,
             (array_agg(cl2.country_code order by cl2.created_at desc))[1] as last_click_country
      from public.referral_clicks cl2
      where cl2.inviter_user_id = sc.inviter_id
    ) clk on true
    left join public.referral_clicks rc on rc.id = sc.click_id
    left join public.user_presence up on up.user_id = sc.invitee_id
    left join public.user_login_stats uls on uls.user_id = sc.invitee_id
    left join public.user_client_info uci2 on uci2.user_id = sc.invitee_id
  ),
  paged as materialized (
    select *
    from enriched
    order by invited_at desc, invitee_id
    limit v_limit offset v_offset
  )
  select jsonb_build_object(
    'generated_at', now(),
    'timezone', 'Europe/Istanbul',
    'filters', jsonb_build_object(
      'search', v_search,
      'state', v_state,
      'source', v_source,
      'from', p_from,
      'to', p_to
    ),
    'limit', v_limit,
    'offset', v_offset,
    'total', (select count(*) from enriched),
    'totals', (
      select jsonb_build_object(
        'invites', count(*),
        'inviters', count(distinct inviter_id),
        'active', count(*) filter (where account_state = 'active'),
        'suspended', count(*) filter (where account_state in ('restricted', 'suspended', 'closed')),
        'deleted', count(*) filter (where account_state = 'deleted'),
        'with_coins', count(*) filter (where wallet_total_coins > 0 or wallet_purchased_coins > 0 or wallet_bonus_coins > 0 or wallet_spent_coins > 0),
        'with_purchases', count(*) filter (where paid_count > 0),
        'total_purchased_coins', coalesce(sum(wallet_purchased_coins), 0),
        'total_bonus_coins', coalesce(sum(wallet_bonus_coins), 0),
        'total_spent_coins', coalesce(sum(wallet_spent_coins), 0),
        'total_balance_coins', coalesce(sum(wallet_total_coins), 0),
        'total_paid_coins', coalesce(sum(paid_coins), 0),
        'total_paid_amount_minor', coalesce(sum(paid_amount_minor), 0),
        'total_minutes', round(coalesce(sum(app_minutes), 0)::numeric, 1),
        'total_sessions', coalesce(sum(app_sessions), 0),
        'total_active_days', coalesce(sum(active_days), 0),
        'total_messages', coalesce(sum(messages_sent), 0),
        'total_calls', coalesce(sum(calls_ended), 0),
        'total_call_minutes', round(coalesce(sum(call_minutes), 0)::numeric, 1),
        'total_contacts', coalesce(sum(contacts_count), 0),
        'total_reward_coins', coalesce(sum(total_reward_coins), 0),
        'total_reward_minor', coalesce(sum(total_reward_minor), 0)
      )
      from enriched
    ),
    'by_source', (
      select coalesce(jsonb_object_agg(t.k, t.n), '{}'::jsonb)
      from (
        select coalesce(attribution_source, 'unknown') as k, count(*)::int as n
        from enriched
        group by 1
      ) t
    ),
    'by_state', (
      select coalesce(jsonb_object_agg(t.k, t.n), '{}'::jsonb)
      from (
        select account_state as k, count(*)::int as n
        from enriched
        group by 1
      ) t
    ),
    'by_invite_status', (
      select coalesce(jsonb_object_agg(t.k, t.n), '{}'::jsonb)
      from (
        select coalesce(invite_status, 'unknown') as k, count(*)::int as n
        from enriched
        group by 1
      ) t
    ),
    'by_deleted_kind', (
      select coalesce(jsonb_object_agg(t.k, t.n), '{}'::jsonb)
      from (
        select coalesce(deleted_kind, 'none') as k, count(*)::int as n
        from enriched
        group by 1
      ) t
    ),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'invitee_id', r.invitee_id,
        'invitee_username', r.invitee_username,
        'invitee_first_name', r.invitee_first_name,
        'invitee_last_name', r.invitee_last_name,
        'invitee_avatar_url', r.invitee_avatar_url,
        'invitee_public_id', r.invitee_public_id,
        'invitee_country_code', r.invitee_country_code,
        'invitee_gender', r.invitee_gender,
        'invitee_email', r.invitee_email,
        'account_created_at', coalesce(r.invitee_account_created_at, r.invitee_profile_created_at),
        'account_state', r.account_state,
        'is_active', (r.account_state = 'active'),
        'deleted', (r.account_state = 'deleted'),
        'deleted_kind', r.deleted_kind,
        'deleted_at', r.deleted_at,
        'profile_status', r.invitee_profile_status,
        'onboarding_completed', coalesce(r.invitee_onboarding_completed, false),
        'invite_status', r.invite_status,
        'attribution_source', r.attribution_source,
        'invited_at', r.invited_at,
        'attributed_at', r.attributed_at,
        'registered_at', r.registered_at,
        'verified_at', r.verified_at,
        'completed_at', r.completed_at,
        'expires_at', r.expires_at,
        'code', r.code,
        'flagged', r.flagged,
        'review_status', r.review_status,
        'reward_coins', r.total_reward_coins,
        'reward_minor', r.total_reward_minor,
        'last_active_at', r.last_active_at,
        'active_days', r.active_days,
        'app_minutes', r.app_minutes,
        'app_sessions', r.app_sessions,
        'messages_sent', r.messages_sent,
        'calls_total', r.calls_total,
        'calls_ended', r.calls_ended,
        'call_minutes', r.call_minutes,
        'contacts_count', r.contacts_count,
        'coin_balance', r.wallet_total_coins,
        'purchased_coins', r.wallet_purchased_coins,
        'bonus_coins', r.wallet_bonus_coins,
        'spent_coins', r.wallet_spent_coins,
        'paid_count', r.paid_count,
        'paid_coins', r.paid_coins,
        'paid_amount_minor', r.paid_amount_minor,
        'paid_currency', r.paid_currency,
        'signup_country', r.signup_country,
        'signup_city', r.signup_city
      ) || jsonb_build_object(
        'signup_region', r.signup_region,
        'signup_channel', r.signup_channel,
        'signup_platform', r.signup_platform,
        'click', case
          when r.click_id is not null then jsonb_build_object(
            'platform', r.click_platform,
            'country_code', r.click_country,
            'created_at', r.click_at
          )
          else null
        end,
        'inviter', jsonb_build_object(
          'id', r.inviter_id,
          'username', r.inviter_username,
          'first_name', r.inviter_first_name,
          'last_name', r.inviter_last_name,
          'avatar_url', r.inviter_avatar_url,
          'public_id', r.inviter_public_id,
          'country_code', r.inviter_country_code,
          'platform', r.inviter_platform,
          'location_label', case when coalesce(r.inviter_share_location, false) then r.inviter_location_label else null end,
          'account_state', r.inviter_account_state,
          'code_created_at', r.code_created_at,
          'share_count', r.inviter_share_count,
          'last_shared_at', r.inviter_last_shared_at,
          'last_share_channel', r.inviter_last_share_channel,
          'last_share_platform', r.inviter_last_share_platform,
          'last_share_country', r.inviter_last_share_country,
          'click_count', r.inviter_click_count,
          'last_click_at', r.inviter_last_click_at,
          'last_click_platform', r.inviter_last_click_platform,
          'last_click_country', r.inviter_last_click_country
        )
      ) order by r.invited_at desc, r.invitee_id)
      from paged r
    ), '[]'::jsonb),
    'inviters', coalesce((
      select jsonb_agg(jsonb_build_object(
        'inviter_id', g.inviter_id,
        'username', g.username,
        'first_name', g.first_name,
        'last_name', g.last_name,
        'avatar_url', g.avatar_url,
        'public_id', g.public_id,
        'country_code', g.country_code,
        'platform', g.platform,
        'location_label', g.location_label,
        'account_state', g.account_state,
        'code', g.code,
        'code_created_at', g.code_created_at,
        'invited', g.invited,
        'active', g.active,
        'suspended', g.suspended,
        'deleted', g.deleted,
        'minutes', g.minutes,
        'messages_sent', g.messages_sent,
        'contacts', g.contacts,
        'purchased_coins', g.purchased_coins,
        'bonus_coins', g.bonus_coins,
        'spent_coins', g.spent_coins,
        'balance_coins', g.balance_coins,
        'paid_coins', g.paid_coins,
        'paid_amount_minor', g.paid_amount_minor,
        'reward_coins', g.reward_coins,
        'reward_minor', g.reward_minor,
        'share_count', g.share_count,
        'last_shared_at', g.last_shared_at,
        'last_share_channel', g.last_share_channel,
        'last_share_platform', g.last_share_platform,
        'last_share_country', g.last_share_country,
        'click_count', g.click_count,
        'last_click_at', g.last_click_at,
        'last_click_platform', g.last_click_platform,
        'last_click_country', g.last_click_country
      ) order by g.invited desc, g.inviter_id)
      from (
        select
          inviter_id,
          max(inviter_username) as username,
          max(inviter_first_name) as first_name,
          max(inviter_last_name) as last_name,
          max(inviter_avatar_url) as avatar_url,
          max(inviter_public_id) as public_id,
          max(inviter_country_code) as country_code,
          max(inviter_platform) as platform,
          max(case when coalesce(inviter_share_location, false) then inviter_location_label else null end) as location_label,
          max(inviter_account_state) as account_state,
          max(code) as code,
          max(code_created_at) as code_created_at,
          count(*)::int as invited,
          count(*) filter (where account_state = 'active')::int as active,
          count(*) filter (where account_state in ('restricted', 'suspended', 'closed'))::int as suspended,
          count(*) filter (where account_state = 'deleted')::int as deleted,
          round(sum(app_minutes), 1) as minutes,
          sum(messages_sent)::int as messages_sent,
          sum(contacts_count)::int as contacts,
          sum(wallet_purchased_coins)::bigint as purchased_coins,
          sum(wallet_bonus_coins)::bigint as bonus_coins,
          sum(wallet_spent_coins)::bigint as spent_coins,
          sum(wallet_total_coins)::bigint as balance_coins,
          sum(paid_coins)::bigint as paid_coins,
          sum(paid_amount_minor)::bigint as paid_amount_minor,
          sum(total_reward_coins)::bigint as reward_coins,
          sum(total_reward_minor)::bigint as reward_minor,
          max(inviter_share_count)::int as share_count,
          max(inviter_last_shared_at) as last_shared_at,
          max(inviter_last_share_channel) as last_share_channel,
          max(inviter_last_share_platform) as last_share_platform,
          max(inviter_last_share_country) as last_share_country,
          max(inviter_click_count)::int as click_count,
          max(inviter_last_click_at) as last_click_at,
          max(inviter_last_click_platform) as last_click_platform,
          max(inviter_last_click_country) as last_click_country
        from enriched
        group by inviter_id
      ) g
    ), '[]'::jsonb)
  )
  into v_result;

  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_user_invites_by_inviter(p_search text DEFAULT NULL::text, p_state text DEFAULT NULL::text, p_source text DEFAULT NULL::text, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date, p_limit integer DEFAULT 10, p_offset integer DEFAULT 0, p_inviter_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 10), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_focus text := nullif(btrim(coalesce(p_inviter_id::text, '')), '');
  v_chunk constant integer := 1000;
  v_first jsonb;
  v_chunk_result jsonb;
  v_rows jsonb := '[]'::jsonb;
  v_inviters jsonb := '[]'::jsonb;
  v_focus_inviters jsonb := '[]'::jsonb;
  v_total integer := 0;
  v_total_invitees integer := 0;
  v_totals jsonb := '{}'::jsonb;
  v_fetched integer := 0;
  v_next_offset integer := 0;
  v_groups jsonb := '[]'::jsonb;
begin
  perform public.admin_require('invite.view');

  -- İlk çağrı: tüm özetler, davet eden listesi ve ilk 1000 davetli.
  v_first := public.admin_user_invites_report(
    p_search, p_state, p_source, p_from, p_to, v_chunk, 0
  );
  v_inviters := coalesce(v_first->'inviters', '[]'::jsonb);
  v_rows := coalesce(v_first->'rows', '[]'::jsonb);
  v_fetched := jsonb_array_length(v_rows);

  -- 1000'den fazla davetli varsa grupların tam olması için kalan sayfaları topla.
  while v_fetched < coalesce((v_first->>'total')::integer, 0) loop
    v_next_offset := v_next_offset + v_chunk;
    v_chunk_result := public.admin_user_invites_report(
      p_search, p_state, p_source, p_from, p_to, v_chunk, v_next_offset
    );
    exit when coalesce(jsonb_array_length(coalesce(v_chunk_result->'rows', '[]'::jsonb)), 0) = 0;
    v_rows := v_rows || coalesce(v_chunk_result->'rows', '[]'::jsonb);
    v_fetched := jsonb_array_length(v_rows);
  end loop;

  -- Odak: tek davet eden seçiliyse liste (ve sayfalama) yalnız onun grubuna daralır.
  if v_focus is not null then
    select coalesce(jsonb_agg(t.elem order by t.ord), '[]'::jsonb)
    into v_focus_inviters
    from jsonb_array_elements(v_inviters) with ordinality as t(elem, ord)
    where t.elem->>'inviter_id' = v_focus;
  else
    v_focus_inviters := v_inviters;
  end if;

  v_total := jsonb_array_length(v_focus_inviters);
  v_total_invitees := coalesce((
    select sum(coalesce((t.elem->>'invited')::integer, 0))
    from jsonb_array_elements(v_focus_inviters) as t(elem)
  ), 0)::integer;

  -- Sayfadaki davet edenler (rapor sırası: en çok davetli önce) ve davetlileri.
  -- Davetliler, raporun sırasını (davet tarihi yeniden eskiye) korur.
  select coalesce(jsonb_agg(
    g.inviter || jsonb_build_object(
      'invitees',
      coalesce((
        select jsonb_agg(r.elem order by r.ord)
        from jsonb_array_elements(v_rows) with ordinality as r(elem, ord)
        where r.elem->'inviter'->>'id' = g.inviter->>'inviter_id'
      ), '[]'::jsonb)
    ) order by g.ord
  ), '[]'::jsonb)
  into v_groups
  from (
    select t.elem as inviter, t.ord
    from jsonb_array_elements(v_focus_inviters) with ordinality as t(elem, ord)
    where t.ord > v_offset and t.ord <= v_offset + v_limit
  ) g;

  -- Toplamlar: odak yoksa raporun toplamları; odak varsa yalnız o davet edenin
  -- davetlileri üzerinden aynı alanlarla yeniden hesaplanır.
  if v_focus is not null then
    select jsonb_build_object(
      'invites', count(*),
      'inviters', case when count(*) > 0 then 1 else 0 end,
      'active', count(*) filter (where x->>'account_state' = 'active'),
      'suspended', count(*) filter (where x->>'account_state' in ('restricted', 'suspended', 'closed')),
      'deleted', count(*) filter (where x->>'account_state' = 'deleted'),
      'with_coins', count(*) filter (
        where coalesce((x->>'coin_balance')::numeric, 0) > 0
           or coalesce((x->>'purchased_coins')::numeric, 0) > 0
           or coalesce((x->>'bonus_coins')::numeric, 0) > 0
           or coalesce((x->>'spent_coins')::numeric, 0) > 0
      ),
      'with_purchases', count(*) filter (where coalesce((x->>'paid_count')::integer, 0) > 0),
      'total_purchased_coins', coalesce(sum(coalesce((x->>'purchased_coins')::numeric, 0)), 0),
      'total_bonus_coins', coalesce(sum(coalesce((x->>'bonus_coins')::numeric, 0)), 0),
      'total_spent_coins', coalesce(sum(coalesce((x->>'spent_coins')::numeric, 0)), 0),
      'total_balance_coins', coalesce(sum(coalesce((x->>'coin_balance')::numeric, 0)), 0),
      'total_paid_coins', coalesce(sum(coalesce((x->>'paid_coins')::numeric, 0)), 0),
      'total_paid_amount_minor', coalesce(sum(coalesce((x->>'paid_amount_minor')::numeric, 0)), 0),
      'total_minutes', round(coalesce(sum(coalesce((x->>'app_minutes')::numeric, 0)), 0), 1),
      'total_sessions', coalesce(sum(coalesce((x->>'app_sessions')::numeric, 0)), 0),
      'total_active_days', coalesce(sum(coalesce((x->>'active_days')::numeric, 0)), 0),
      'total_messages', coalesce(sum(coalesce((x->>'messages_sent')::numeric, 0)), 0),
      'total_calls', coalesce(sum(coalesce((x->>'calls_ended')::numeric, 0)), 0),
      'total_call_minutes', round(coalesce(sum(coalesce((x->>'call_minutes')::numeric, 0)), 0), 1),
      'total_contacts', coalesce(sum(coalesce((x->>'contacts_count')::numeric, 0)), 0),
      'total_reward_coins', coalesce(sum(coalesce((x->>'reward_coins')::numeric, 0)), 0),
      'total_reward_minor', coalesce(sum(coalesce((x->>'reward_minor')::numeric, 0)), 0)
    )
    into v_totals
    from jsonb_array_elements(v_rows) x
    where x->'inviter'->>'id' = v_focus;
  else
    v_totals := coalesce(v_first->'totals', '{}'::jsonb);
  end if;

  return jsonb_build_object(
    'generated_at', coalesce(v_first->'generated_at', to_jsonb(now())),
    'timezone', coalesce(v_first->'timezone', to_jsonb('Europe/Istanbul'::text)),
    'filters', coalesce(v_first->'filters', '{}'::jsonb),
    'limit', v_limit,
    'offset', v_offset,
    'focus_inviter_id', v_focus,
    -- Odakta 1 (ya da 0), normalde filtrelere uyan davet eden sayısı.
    'total', v_total,
    'total_invitees', v_total_invitees,
    'totals', v_totals,
    -- Filtrelere uyan tüm davet edenlerin özeti (avatar şeridi için).
    'inviters', v_inviters,
    'groups', v_groups
  );
end;
$function$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270518000200', 'user_invites_cash_rewards')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
