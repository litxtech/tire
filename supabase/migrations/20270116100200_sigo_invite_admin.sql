-- SIGO INVITE yönetici RPC'leri.
--
-- Tüm fonksiyonlar mevcut admin izin sistemini (admin_require) kullanır.
-- İstemci bu fonksiyonlar dışında davet durumu, ödül veya bakiye yazamaz.
-- Her karar hem admin_audit_log hem referral_audit_logs tablosuna yazılır.

begin;

-- ---------------------------------------------------------------------------
-- 1) Denetim yardımcısı
-- ---------------------------------------------------------------------------

create or replace function public.admin_referral_audit(
  p_action text,
  p_invite uuid,
  p_target uuid,
  p_before jsonb,
  p_after jsonb,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.referral_audit_logs (
    admin_id, action, invite_id, target_user_id,
    before_data, after_data, reason
  )
  values (
    (select auth.uid()),
    left(p_action, 80),
    p_invite,
    p_target,
    p_before,
    p_after,
    nullif(left(coalesce(p_reason, ''), 500), '')
  );

  perform public.admin_log(
    'referral.' || left(p_action, 70),
    'referral',
    coalesce(p_invite, p_target)::text,
    p_before,
    p_after,
    p_reason
  );
end;
$$;

revoke all on function public.admin_referral_audit(text, uuid, uuid, jsonb, jsonb, text)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) Panel özeti
-- ---------------------------------------------------------------------------

create or replace function public.admin_referral_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_camp public.referral_campaigns;
  v_status jsonb := '{}'::jsonb;
  v_totals jsonb;
  v_rewards jsonb;
  v_review jsonb;
  v_clicks bigint := 0;
  v_top jsonb := '[]'::jsonb;
begin
  perform public.admin_require('invite.view');

  select * into v_camp
  from public.referral_campaigns
  order by (status = 'active') desc, created_at desc
  limit 1;

  if v_camp.id is null then
    return jsonb_build_object(
      'campaign', null,
      'status_counts', '{}'::jsonb,
      'totals', jsonb_build_object(
        'invites', 0, 'completed', 0, 'review_pending', 0,
        'suspicious', 0, 'expired', 0, 'inviters', 0,
        'new_30d', 0, 'completed_30d', 'coins_awarded', 0
      ),
      'rewards', '{}'::jsonb,
      'clicks_30d', 0,
      'top_inviters', '[]'::jsonb
    );
  end if;

  select coalesce(jsonb_object_agg(s.status, s.c), '{}'::jsonb)
  into v_status
  from (
    select i.status, count(*)::int as c
    from public.invites i
    where i.campaign_id = v_camp.id
    group by i.status
  ) s;

  select jsonb_build_object(
    'invites', count(*),
    'completed', count(*) filter (
      where i.status in ('COMPLETED', 'REWARD_DISTRIBUTED')
    ),
    'review_pending', count(*) filter (
      where i.review_status in ('pending', 'hold')
    ),
    'suspicious', count(*) filter (where i.status = 'SUSPICIOUS'),
    'expired', count(*) filter (where i.status = 'EXPIRED'),
    'rejected', count(*) filter (where i.status = 'REJECTED'),
    'inviters', count(distinct i.inviter_id),
    'new_30d', count(*) filter (where i.created_at >= now() - interval '30 days'),
    'completed_30d', count(*) filter (
      where i.completed_at >= now() - interval '30 days'
    ),
    'coins_awarded', coalesce(sum(i.total_reward_coins), 0)
  )
  into v_totals
  from public.invites i
  where i.campaign_id = v_camp.id;

  select jsonb_build_object(
    'credited_coins', coalesce(sum(r.coins) filter (where r.status = 'credited'), 0),
    'held_coins', coalesce(sum(r.coins) filter (where r.status = 'held'), 0),
    'failed_count', count(*) filter (where r.status = 'failed'),
    'pending_count', count(*) filter (where r.status = 'pending'),
    'reversed_coins', coalesce(sum(r.coins) filter (where r.status = 'reversed'), 0),
    'by_kind', coalesce((
      select jsonb_object_agg(k.kind, k.c)
      from (
        select r2.kind, count(*)::int as c
        from public.referral_rewards r2
        where r2.campaign_id = v_camp.id and r2.status = 'credited'
        group by r2.kind
      ) k
    ), '{}'::jsonb)
  )
  into v_rewards
  from public.referral_rewards r
  where r.campaign_id = v_camp.id;

  select jsonb_build_object(
    'pending', count(*) filter (where i.review_status = 'pending'),
    'hold', count(*) filter (where i.review_status = 'hold'),
    'approved', count(*) filter (where i.review_status = 'approved'),
    'rejected', count(*) filter (where i.review_status = 'rejected')
  )
  into v_review
  from public.invites i
  where i.campaign_id = v_camp.id;

  select count(*) into v_clicks
  from public.referral_clicks c
  where c.campaign_id = v_camp.id
    and c.created_at >= now() - interval '30 days';

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'inviter_id', t.inviter_id,
      'username', p.username,
      'avatar_url', p.avatar_url,
      'completed', t.completed,
      'coins', t.coins
    )
    order by t.completed desc, t.coins desc
  ), '[]'::jsonb)
  into v_top
  from (
    select
      i.inviter_id,
      count(*)::int as completed,
      coalesce(sum(i.total_reward_coins), 0)::bigint as coins
    from public.invites i
    where i.campaign_id = v_camp.id
      and i.status in ('COMPLETED', 'REWARD_DISTRIBUTED')
      and not i.flagged
    group by i.inviter_id
    order by completed desc, coins desc
    limit 5
  ) t
  join public.profiles p on p.id = t.inviter_id;

  return jsonb_build_object(
    'campaign', public.referral_public_campaign(v_camp)
      || jsonb_build_object(
        'eligible_account_types', v_camp.eligible_account_types,
        'risk_review_threshold', v_camp.risk_review_threshold,
        'risk_hold_threshold', v_camp.risk_hold_threshold,
        'updated_at', v_camp.updated_at
      ),
    'status_counts', v_status,
    'totals', v_totals,
    'review', v_review,
    'rewards', v_rewards,
    'clicks_30d', v_clicks,
    'top_inviters', v_top
  );
end;
$$;

revoke all on function public.admin_referral_summary() from public, anon, authenticated;
grant execute on function public.admin_referral_summary() to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Kampanya görüntüleme ve düzenleme
-- ---------------------------------------------------------------------------

create or replace function public.admin_get_referral_campaign(p_campaign_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_camp public.referral_campaigns;
begin
  perform public.admin_require('invite.view');

  if p_campaign_id is null then
    select * into v_camp
    from public.referral_campaigns
    order by (status = 'active') desc, created_at desc
    limit 1;
  else
    select * into v_camp
    from public.referral_campaigns
    where id = p_campaign_id;
  end if;

  if v_camp.id is null then
    return null;
  end if;

  return to_jsonb(v_camp);
end;
$$;

revoke all on function public.admin_get_referral_campaign(uuid) from public, anon, authenticated;
grant execute on function public.admin_get_referral_campaign(uuid) to authenticated;

create or replace function public.admin_update_referral_campaign(
  p_patch jsonb,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_camp public.referral_campaigns;
  v_before jsonb;
  v_step jsonb;
  v_kind text;
begin
  perform public.admin_require('invite.manage');

  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'invalid_campaign_patch' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 10 then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  select * into v_camp
  from public.referral_campaigns
  order by (status = 'active') desc, created_at desc
  limit 1
  for update;

  if v_camp.id is null then
    raise exception 'referral_campaign_not_found' using errcode = '22023';
  end if;

  v_before := to_jsonb(v_camp);

  if p_patch ? 'name' then
    v_camp.name := btrim(p_patch ->> 'name');
  end if;
  if p_patch ? 'status' then
    v_camp.status := lower(btrim(p_patch ->> 'status'));
  end if;
  if p_patch ? 'starts_at' then
    v_camp.starts_at := (p_patch ->> 'starts_at')::timestamptz;
  end if;
  if p_patch ? 'ends_at' then
    v_camp.ends_at := nullif(p_patch ->> 'ends_at', '')::timestamptz;
  end if;
  if p_patch ? 'expiration_days' then
    v_camp.expiration_days := (p_patch ->> 'expiration_days')::smallint;
  end if;
  if p_patch ? 'registration_reward_coins' then
    v_camp.registration_reward_coins := (p_patch ->> 'registration_reward_coins')::integer;
  end if;
  if p_patch ? 'first_call_reward_coins' then
    v_camp.first_call_reward_coins := (p_patch ->> 'first_call_reward_coins')::integer;
  end if;
  if p_patch ? 'spending_reward_coins' then
    v_camp.spending_reward_coins := (p_patch ->> 'spending_reward_coins')::integer;
  end if;
  if p_patch ? 'final_bonus_coins' then
    v_camp.final_bonus_coins := (p_patch ->> 'final_bonus_coins')::integer;
  end if;
  if p_patch ? 'min_call_seconds' then
    v_camp.min_call_seconds := (p_patch ->> 'min_call_seconds')::integer;
  end if;
  if p_patch ? 'min_spend_coins' then
    v_camp.min_spend_coins := (p_patch ->> 'min_spend_coins')::integer;
  end if;
  if p_patch ? 'max_referral_age_days' then
    v_camp.max_referral_age_days := (p_patch ->> 'max_referral_age_days')::smallint;
  end if;
  if p_patch ? 'eligible_countries' then
    v_camp.eligible_countries := case
      when jsonb_typeof(p_patch -> 'eligible_countries') = 'array'
        then array(select upper(btrim(x))
                   from jsonb_array_elements_text(p_patch -> 'eligible_countries') x)
      else null
    end;
  end if;
  if p_patch ? 'eligible_account_types' then
    v_camp.eligible_account_types := case
      when jsonb_typeof(p_patch -> 'eligible_account_types') = 'array'
        then array(select btrim(x)
                   from jsonb_array_elements_text(p_patch -> 'eligible_account_types') x)
      else array['user']::text[]
    end;
  end if;
  if p_patch ? 'leaderboard_enabled' then
    v_camp.leaderboard_enabled := (p_patch ->> 'leaderboard_enabled')::boolean;
  end if;
  if p_patch ? 'leaderboard_prize_coins' then
    v_camp.leaderboard_prize_coins := (p_patch ->> 'leaderboard_prize_coins')::integer;
  end if;
  if p_patch ? 'risk_review_threshold' then
    v_camp.risk_review_threshold := (p_patch ->> 'risk_review_threshold')::smallint;
  end if;
  if p_patch ? 'risk_hold_threshold' then
    v_camp.risk_hold_threshold := (p_patch ->> 'risk_hold_threshold')::smallint;
  end if;
  if p_patch ? 'share_base_url' then
    v_camp.share_base_url := btrim(p_patch ->> 'share_base_url');
  end if;

  v_camp.updated_by := (select auth.uid());

  update public.referral_campaigns
  set
    name = v_camp.name,
    status = v_camp.status,
    starts_at = v_camp.starts_at,
    ends_at = v_camp.ends_at,
    expiration_days = v_camp.expiration_days,
    registration_reward_coins = v_camp.registration_reward_coins,
    first_call_reward_coins = v_camp.first_call_reward_coins,
    spending_reward_coins = v_camp.spending_reward_coins,
    final_bonus_coins = v_camp.final_bonus_coins,
    min_call_seconds = v_camp.min_call_seconds,
    min_spend_coins = v_camp.min_spend_coins,
    max_referral_age_days = v_camp.max_referral_age_days,
    eligible_countries = v_camp.eligible_countries,
    eligible_account_types = v_camp.eligible_account_types,
    leaderboard_enabled = v_camp.leaderboard_enabled,
    leaderboard_prize_coins = v_camp.leaderboard_prize_coins,
    risk_review_threshold = v_camp.risk_review_threshold,
    risk_hold_threshold = v_camp.risk_hold_threshold,
    share_base_url = v_camp.share_base_url,
    updated_by = v_camp.updated_by
  where id = v_camp.id
  returning * into v_camp;

  -- Aşama kartlarındaki tutarlar kampanya ile aynı kalır; geçmiş
  -- ödüller kampanya değişiminden etkilenmez (referral_rewards snapshot).
  update public.referral_steps s
  set reward_coins = case s.kind
    when 'registration' then v_camp.registration_reward_coins
    when 'first_call' then v_camp.first_call_reward_coins
    when 'spending' then v_camp.spending_reward_coins
    else v_camp.final_bonus_coins
  end
  where s.campaign_id = v_camp.id;

  if p_patch ? 'steps' and jsonb_typeof(p_patch -> 'steps') = 'array' then
    for v_step in select * from jsonb_array_elements(p_patch -> 'steps') loop
      v_kind := v_step ->> 'kind';
      if v_kind in ('registration', 'first_call', 'spending', 'final') then
        update public.referral_steps s
        set
          title = case
            when jsonb_typeof(v_step -> 'title') = 'object'
              then v_step -> 'title'
            else s.title
          end,
          description = case
            when jsonb_typeof(v_step -> 'description') = 'object'
              then v_step -> 'description'
            else s.description
          end
        where s.campaign_id = v_camp.id and s.kind = v_kind;
      end if;
    end loop;
  end if;

  perform public.admin_referral_audit(
    'campaign_update',
    null,
    null,
    v_before,
    to_jsonb(v_camp),
    p_reason
  );

  return public.admin_get_referral_campaign(v_camp.id);
end;
$$;

revoke all on function public.admin_update_referral_campaign(jsonb, text)
  from public, anon, authenticated;
grant execute on function public.admin_update_referral_campaign(jsonb, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Davet listesi, detay ve inceleme
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_referrals(
  p_search text default null,
  p_status text default null,
  p_review text default null,
  p_campaign_id uuid default null,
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
  v_status text := nullif(upper(btrim(coalesce(p_status, ''))), '');
  v_review text := nullif(lower(btrim(coalesce(p_review, ''))), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_campaign uuid := p_campaign_id;
  v_total bigint := 0;
  v_rows jsonb := '[]'::jsonb;
begin
  perform public.admin_require('invite.view');

  if v_status is not null and v_status not in (
    'LINK_OPENED', 'REGISTRATION_PENDING', 'REGISTERED', 'CONTACT_VERIFIED',
    'PROFILE_COMPLETED', 'FIRST_CALL_PENDING', 'FIRST_CALL_COMPLETED',
    'SPENDING_PENDING', 'SPENDING_COMPLETED', 'FINAL_REVIEW', 'COMPLETED',
    'REWARD_DISTRIBUTED', 'EXPIRED', 'REJECTED', 'SUSPICIOUS'
  ) then
    raise exception 'invalid_referral_status' using errcode = '22023';
  end if;

  if v_review is not null and v_review not in (
    'none', 'pending', 'hold', 'approved', 'rejected'
  ) then
    raise exception 'invalid_review_status' using errcode = '22023';
  end if;

  if v_campaign is null then
    select id into v_campaign
    from public.referral_campaigns
    order by (status = 'active') desc, created_at desc
    limit 1;
  end if;

  select count(*) into v_total
  from public.invites i
  join public.profiles ip on ip.id = i.invitee_id
  join public.profiles rp on rp.id = i.inviter_id
  where (v_campaign is null or i.campaign_id = v_campaign)
    and (v_status is null or i.status = v_status)
    and (v_review is null or i.review_status = v_review)
    and (
      v_search is null
      or ip.username ilike '%' || v_search || '%'
      or rp.username ilike '%' || v_search || '%'
      or i.code ilike '%' || v_search || '%'
    );

  select coalesce(jsonb_agg(row_data order by created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      i.created_at,
      jsonb_build_object(
        'invitee_id', i.invitee_id,
        'invitee_username', ip.username,
        'invitee_avatar_url', ip.avatar_url,
        'inviter_id', i.inviter_id,
        'inviter_username', rp.username,
        'inviter_avatar_url', rp.avatar_url,
        'code', i.code,
        'campaign_id', i.campaign_id,
        'status', i.status,
        'attribution_source', i.attribution_source,
        'registered_at', i.registered_at,
        'expires_at', i.expires_at,
        'completed_at', i.completed_at,
        'risk_score', i.risk_score,
        'risk_flags', i.risk_flags,
        'review_status', i.review_status,
        'reward_hold', i.reward_hold,
        'flagged', i.flagged,
        'total_reward_coins', i.total_reward_coins,
        'progress', least(100, 25 * (
          select count(*)
          from public.referral_milestones m
          where m.invite_id = i.invitee_id
        )),
        'stages', coalesce((
          select jsonb_object_agg(m2.kind, m2.status)
          from public.referral_milestones m2
          where m2.invite_id = i.invitee_id
        ), '{}'::jsonb),
        'rewards', coalesce((
          select jsonb_object_agg(
            r.kind,
            jsonb_build_object('status', r.status, 'coins', r.coins)
          )
          from public.referral_rewards r
          where r.invite_id = i.invitee_id
        ), '{}'::jsonb)
      ) as row_data
    from public.invites i
    join public.profiles ip on ip.id = i.invitee_id
    join public.profiles rp on rp.id = i.inviter_id
    where (v_campaign is null or i.campaign_id = v_campaign)
      and (v_status is null or i.status = v_status)
      and (v_review is null or i.review_status = v_review)
      and (
        v_search is null
        or ip.username ilike '%' || v_search || '%'
        or rp.username ilike '%' || v_search || '%'
        or i.code ilike '%' || v_search || '%'
      )
    order by i.created_at desc
    limit v_limit
    offset v_offset
  ) rws;

  return jsonb_build_object(
    'rows', v_rows,
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'campaign_id', v_campaign
  );
end;
$$;

revoke all on function public.admin_list_referrals(text, text, text, uuid, integer, integer)
  from public, anon, authenticated;
grant execute on function public.admin_list_referrals(text, text, text, uuid, integer, integer)
  to authenticated;

create or replace function public.admin_get_referral(p_invitee uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_inv public.invites;
  v_invitee jsonb;
  v_inviter jsonb;
  v_milestones jsonb := '[]'::jsonb;
  v_rewards jsonb := '[]'::jsonb;
  v_risk jsonb := '[]'::jsonb;
  v_audit jsonb := '[]'::jsonb;
  v_clicks jsonb := '[]'::jsonb;
  v_email_ok boolean := public.admin_has_permission('users.email.view');
begin
  perform public.admin_require('invite.view');

  select * into v_inv
  from public.invites
  where invitee_id = p_invitee;

  if not found then
    raise exception 'referral_not_found' using errcode = '22023';
  end if;

  select jsonb_build_object(
    'id', p.id,
    'username', p.username,
    'first_name', p.first_name,
    'last_name', p.last_name,
    'avatar_url', p.avatar_url,
    'country_code', p.country_code,
    'created_at', p.created_at,
    'email', case when v_email_ok then u.email else null end,
    'status', pp.status,
    'role', pp.role,
    'onboarding_completed', pp.onboarding_completed,
    'birth_date', pp.birth_date
  )
  into v_invitee
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  left join auth.users u on u.id = p.id
  where p.id = p_invitee;

  select jsonb_build_object(
    'id', p.id,
    'username', p.username,
    'avatar_url', p.avatar_url,
    'country_code', p.country_code,
    'created_at', p.created_at,
    'email', case when v_email_ok then u.email else null end
  )
  into v_inviter
  from public.profiles p
  left join auth.users u on u.id = p.id
  where p.id = v_inv.inviter_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id,
    'kind', m.kind,
    'status', m.status,
    'completed_at', m.completed_at,
    'awarded_at', m.awarded_at,
    'evidence', m.evidence
  ) order by m.completed_at), '[]'::jsonb)
  into v_milestones
  from public.referral_milestones m
  where m.invite_id = p_invitee;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id,
    'kind', r.kind,
    'coins', r.coins,
    'status', r.status,
    'attempts', r.attempts,
    'last_error', r.last_error,
    'ledger_id', r.ledger_id,
    'created_at', r.created_at,
    'credited_at', r.credited_at
  ) order by r.created_at), '[]'::jsonb)
  into v_rewards
  from public.referral_rewards r
  where r.invite_id = p_invitee;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id,
    'event_type', e.event_type,
    'severity', e.severity,
    'details', e.details,
    'resolved_at', e.resolved_at,
    'created_at', e.created_at
  ) order by e.created_at desc), '[]'::jsonb)
  into v_risk
  from public.referral_risk_events e
  where e.invite_id = p_invitee;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id,
    'admin_id', a.admin_id,
    'action', a.action,
    'before', a.before_data,
    'after', a.after_data,
    'reason', a.reason,
    'created_at', a.created_at
  ) order by a.created_at desc), '[]'::jsonb)
  into v_audit
  from public.referral_audit_logs a
  where a.invite_id = p_invitee;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id,
    'platform', c.platform,
    'status', c.status,
    'created_at', c.created_at,
    'expires_at', c.expires_at
  ) order by c.created_at desc), '[]'::jsonb)
  into v_clicks
  from public.referral_clicks c
  where c.attributed_user_id = p_invitee
     or c.id = v_inv.click_id;

  return jsonb_build_object(
    'invite', to_jsonb(v_inv),
    'invitee', v_invitee,
    'inviter', v_inviter,
    'milestones', v_milestones,
    'rewards', v_rewards,
    'risk_events', v_risk,
    'audit', v_audit,
    'clicks', v_clicks
  );
end;
$$;

revoke all on function public.admin_get_referral(uuid) from public, anon, authenticated;
grant execute on function public.admin_get_referral(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) İnceleme: onay, bekleme, ret, süre uzatma, yenileme
-- ---------------------------------------------------------------------------

create or replace function public.admin_review_referral(
  p_invitee uuid,
  p_action text,
  p_reason text,
  p_extend_days integer default null,
  p_clawback boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_inv public.invites;
  v_before jsonb;
  v_action text := lower(btrim(coalesce(p_action, '')));
  v_reward public.referral_rewards;
  v_wallet public.coin_wallets;
  v_sum integer := 0;
  v_after jsonb;
begin
  perform public.admin_require('invite.manage');

  if p_invitee is null then
    raise exception 'referral_not_found' using errcode = '22023';
  end if;
  if v_action not in ('approve', 'release', 'hold', 'reject', 'extend', 'refresh') then
    raise exception 'invalid_review_action' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 10 then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  select * into v_inv
  from public.invites
  where invitee_id = p_invitee
  for update;

  if not found then
    raise exception 'referral_not_found' using errcode = '22023';
  end if;

  v_before := to_jsonb(v_inv);
  v_action := case when v_action = 'release' then 'approve' else v_action end;

  if v_action = 'approve' then
    update public.invites
    set
      review_status = 'approved',
      review_reason = left(btrim(p_reason), 500),
      reviewed_by = (select auth.uid()),
      reviewed_at = now(),
      reward_hold = false,
      flagged = false,
      flag_reason = null,
      updated_at = now()
    where invitee_id = p_invitee;

  elsif v_action = 'hold' then
    update public.invites
    set
      review_status = 'hold',
      review_reason = left(btrim(p_reason), 500),
      reviewed_by = (select auth.uid()),
      reviewed_at = now(),
      reward_hold = true,
      flagged = true,
      flag_reason = coalesce(flag_reason, 'admin_hold'),
      status = 'SUSPICIOUS',
      updated_at = now()
    where invitee_id = p_invitee;

  elsif v_action = 'reject' then
    update public.invites
    set
      review_status = 'rejected',
      review_reason = left(btrim(p_reason), 500),
      reviewed_by = (select auth.uid()),
      reviewed_at = now(),
      reward_hold = true,
      flagged = true,
      flag_reason = coalesce(flag_reason, 'admin_reject'),
      status = 'REJECTED',
      updated_at = now()
    where invitee_id = p_invitee;

    if coalesce(p_clawback, false) then
      -- Yalnızca gerçekten dağıtılmış promosyon bakiyesi geri alınır.
      -- Bonus bakiye yetersizse işlem tümüyle geri alınır; yönetici
      -- cüzdan aracıyla ayrıca düzeltme yapabilir.
      for v_reward in
        select * from public.referral_rewards
        where invite_id = p_invitee and status = 'credited'
        for update
      loop
        perform public.ensure_finance_accounts(v_inv.inviter_id);
        select * into v_wallet
        from public.coin_wallets
        where user_id = v_inv.inviter_id
        for update;

        if v_wallet.bonus_coins < v_reward.coins then
          raise exception 'insufficient_bonus_for_clawback' using errcode = '22023';
        end if;

        insert into public.coin_ledger (
          user_id, entry_type, coin_kind, delta, balance_before, balance_after,
          status, referral_reward_id, idempotency_key
        )
        values (
          v_inv.inviter_id,
          'referral_reward',
          'bonus',
          -v_reward.coins,
          v_wallet.bonus_coins,
          v_wallet.bonus_coins - v_reward.coins,
          'completed',
          v_reward.id,
          'referral:clawback:' || v_reward.id::text
        )
        on conflict (idempotency_key) do nothing;

        if found then
          update public.coin_wallets
          set bonus_coins = bonus_coins - v_reward.coins,
              updated_at = now()
          where user_id = v_inv.inviter_id;
        end if;

        update public.referral_rewards
        set
          status = 'reversed',
          metadata = metadata || jsonb_build_object(
            'clawed_back_at', now(),
            'clawback_reason', left(btrim(p_reason), 500)
          )
        where id = v_reward.id;

        update public.referral_milestones
        set status = 'rejected'
        where invite_id = p_invitee and kind = v_reward.kind;

        v_sum := v_sum + v_reward.coins;
      end loop;

      update public.invites
      set total_reward_coins = greatest(total_reward_coins - v_sum, 0)
      where invitee_id = p_invitee;
    end if;

  elsif v_action = 'extend' then
    if coalesce(p_extend_days, 0) < 1 or coalesce(p_extend_days, 0) > 90 then
      raise exception 'invalid_extension' using errcode = '22023';
    end if;

    update public.invites
    set
      expires_at = greatest(expires_at, now())
        + make_interval(days => p_extend_days),
      review_reason = left(btrim(p_reason), 500),
      reviewed_by = (select auth.uid()),
      reviewed_at = now(),
      updated_at = now()
    where invitee_id = p_invitee;

  else
    update public.invites
    set
      reviewed_by = (select auth.uid()),
      reviewed_at = now(),
      review_reason = left(btrim(p_reason), 500)
    where invitee_id = p_invitee;
  end if;

  if v_action in ('approve', 'extend', 'refresh') then
    perform public.referral_refresh_invite(p_invitee, true);
  end if;

  select * into v_inv
  from public.invites
  where invitee_id = p_invitee;
  v_after := to_jsonb(v_inv);

  perform public.admin_referral_audit(
    'referral_' || v_action,
    p_invitee,
    v_inv.invitee_id,
    v_before,
    v_after,
    p_reason
  );

  return jsonb_build_object(
    'invitee_id', p_invitee,
    'action', v_action,
    'status', v_inv.status,
    'review_status', v_inv.review_status,
    'reward_hold', v_inv.reward_hold,
    'expires_at', v_inv.expires_at,
    'clawback_coins', case when v_action = 'reject' then v_sum else 0 end,
    'total_reward_coins', v_inv.total_reward_coins
  );
end;
$$;

revoke all on function public.admin_review_referral(uuid, text, text, integer, boolean)
  from public, anon, authenticated;
grant execute on function public.admin_review_referral(uuid, text, text, integer, boolean)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Ödül yönetimi
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_referral_rewards(
  p_search text default null,
  p_status text default null,
  p_kind text default null,
  p_campaign_id uuid default null,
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
  v_status text := nullif(lower(btrim(coalesce(p_status, ''))), '');
  v_kind text := nullif(lower(btrim(coalesce(p_kind, ''))), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint := 0;
  v_rows jsonb := '[]'::jsonb;
begin
  perform public.admin_require('invite.view');

  if v_status is not null and v_status not in (
    'pending', 'credited', 'held', 'failed', 'reversed', 'rejected'
  ) then
    raise exception 'invalid_reward_status' using errcode = '22023';
  end if;
  if v_kind is not null and v_kind not in (
    'registration', 'first_call', 'spending', 'final'
  ) then
    raise exception 'invalid_reward_kind' using errcode = '22023';
  end if;

  select count(*) into v_total
  from public.referral_rewards r
  join public.profiles p on p.id = r.inviter_user_id
  left join public.profiles ip on ip.id = r.invite_id
  where (p_campaign_id is null or r.campaign_id = p_campaign_id)
    and (v_status is null or r.status = v_status)
    and (v_kind is null or r.kind = v_kind)
    and (
      v_search is null
      or p.username ilike '%' || v_search || '%'
      or ip.username ilike '%' || v_search || '%'
    );

  select coalesce(jsonb_agg(row_data order by created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      r.created_at,
      jsonb_build_object(
        'id', r.id,
        'invite_id', r.invite_id,
        'campaign_id', r.campaign_id,
        'inviter_id', r.inviter_user_id,
        'inviter_username', p.username,
        'invitee_id', r.invite_id,
        'invitee_username', ip.username,
        'kind', r.kind,
        'coins', r.coins,
        'status', r.status,
        'attempts', r.attempts,
        'last_error', r.last_error,
        'ledger_id', r.ledger_id,
        'created_at', r.created_at,
        'credited_at', r.credited_at
      ) as row_data
    from public.referral_rewards r
    join public.profiles p on p.id = r.inviter_user_id
    left join public.profiles ip on ip.id = r.invite_id
    where (p_campaign_id is null or r.campaign_id = p_campaign_id)
      and (v_status is null or r.status = v_status)
      and (v_kind is null or r.kind = v_kind)
      and (
        v_search is null
        or p.username ilike '%' || v_search || '%'
        or ip.username ilike '%' || v_search || '%'
      )
    order by r.created_at desc
    limit v_limit
    offset v_offset
  ) rws;

  return jsonb_build_object(
    'rows', v_rows,
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset
  );
end;
$$;

revoke all on function public.admin_list_referral_rewards(text, text, text, uuid, integer, integer)
  from public, anon, authenticated;
grant execute on function public.admin_list_referral_rewards(text, text, text, uuid, integer, integer)
  to authenticated;

create or replace function public.admin_retry_referral_reward(
  p_reward_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reward public.referral_rewards;
  v_before jsonb;
begin
  perform public.admin_require('invite.manage');

  if p_reward_id is null then
    raise exception 'referral_reward_not_found' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 10 then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  select * into v_reward
  from public.referral_rewards
  where id = p_reward_id
  for update;

  if not found then
    raise exception 'referral_reward_not_found' using errcode = '22023';
  end if;
  if v_reward.status not in ('pending', 'held', 'failed') then
    raise exception 'referral_reward_not_retryable' using errcode = '22023';
  end if;

  v_before := to_jsonb(v_reward);

  perform public.referral_credit_reward(p_reward_id);

  select * into v_reward
  from public.referral_rewards
  where id = p_reward_id;

  perform public.admin_referral_audit(
    'reward_retry',
    v_reward.invite_id,
    v_reward.inviter_user_id,
    v_before,
    to_jsonb(v_reward),
    p_reason
  );

  return to_jsonb(v_reward);
end;
$$;

revoke all on function public.admin_retry_referral_reward(uuid, text)
  from public, anon, authenticated;
grant execute on function public.admin_retry_referral_reward(uuid, text)
  to authenticated;

commit;
