begin;

-- ---------------------------------------------------------------------------
-- İç yardımcılar (istemciye açılmaz)
-- ---------------------------------------------------------------------------

create or replace function public.task_period_bounds(
  p_task public.tasks,
  p_at timestamptz default now()
)
returns table (starts_at timestamptz, ends_at timestamptz, period_start date)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_start timestamptz;
  v_end timestamptz;
begin
  if p_task.task_type = 'daily' then
    v_start := date_trunc('day', p_at at time zone 'UTC') at time zone 'UTC';
    v_end := v_start + interval '1 day';
  elsif p_task.task_type = 'weekly' then
    v_start := date_trunc('week', p_at at time zone 'UTC') at time zone 'UTC';
    v_end := v_start + interval '7 days';
  else
    v_start := p_task.starts_at;
    v_end := coalesce(p_task.ends_at, p_task.starts_at + interval '365 days');
  end if;

  if v_start < p_task.starts_at then
    v_start := p_task.starts_at;
  end if;
  if p_task.ends_at is not null and v_end > p_task.ends_at then
    v_end := p_task.ends_at;
  end if;

  return query
    select v_start, v_end, (v_start at time zone 'UTC')::date;
end;
$$;

revoke all on function public.task_period_bounds(public.tasks, timestamptz) from public;

create or replace function public.task_targets_user(
  p_task public.tasks,
  p_uid uuid,
  p_at timestamptz default now()
)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_created_at timestamptz;
  v_country text;
begin
  if p_uid is null or not p_task.active or p_task.archived_at is not null then
    return false;
  end if;

  if p_at < p_task.starts_at or (p_task.ends_at is not null and p_at >= p_task.ends_at) then
    return false;
  end if;

  select p.created_at, p.country_code
  into v_created_at, v_country
  from public.profiles p
  where p.id = p_uid;

  if v_created_at is null then
    return false;
  end if;

  if p_task.country_codes is not null
     and cardinality(p_task.country_codes) > 0
     and (v_country is null or not (v_country = any (p_task.country_codes))) then
    return false;
  end if;

  if p_task.signup_after is not null and v_created_at < p_task.signup_after then
    return false;
  end if;
  if p_task.signup_before is not null and v_created_at >= p_task.signup_before then
    return false;
  end if;

  if p_task.segment = 'new_users'
     and v_created_at < now() - interval '14 days' then
    return false;
  end if;

  if p_task.segment = 'has_call'
     and not exists (
       select 1 from public.calls c
       where (c.caller_id = p_uid or c.callee_id = p_uid)
         and c.status = 'ended'
         and c.answered_at is not null
     ) then
    return false;
  end if;

  if p_task.segment = 'no_purchase'
     and exists (
       select 1 from public.payments pay
       where pay.user_id = p_uid and pay.status = 'paid'
     ) then
    return false;
  end if;

  return true;
end;
$$;

revoke all on function public.task_targets_user(public.tasks, uuid, timestamptz) from public;

create or replace function public.task_progress_count(
  p_task public.tasks,
  p_uid uuid,
  p_start timestamptz,
  p_end timestamptz
)
returns integer
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_today date := (now() at time zone 'UTC')::date;
  v_start_date date := (p_start at time zone 'UTC')::date;
  v_end_date date := (p_end at time zone 'UTC')::date;
  v_count integer := 0;
begin
  if p_task.condition_type = 'login_day' then
    select count(*)::int into v_count
    from public.user_activity_days
    where user_id = p_uid and day = v_today;

  elsif p_task.condition_type = 'login_days' then
    select count(*)::int into v_count
    from public.user_activity_days
    where user_id = p_uid and day >= v_start_date and day < v_end_date;

  elsif p_task.condition_type = 'login_streak' then
    select count(*)::int into v_count
    from (
      select day, row_number() over (order by day desc) as rn
      from public.user_activity_days
      where user_id = p_uid and day <= v_today
    ) d
    where d.day = v_today - (d.rn - 1)::int;

  elsif p_task.condition_type = 'profile_complete' then
    select case when
      btrim(coalesce(p.first_name, '')) <> ''
      and btrim(coalesce(p.last_name, '')) <> ''
      and btrim(coalesce(p.bio, '')) <> ''
      and btrim(coalesce(p.avatar_url, '')) <> ''
    then 1 else 0 end
    into v_count
    from public.profiles p
    where p.id = p_uid;

  elsif p_task.condition_type = 'email_verified' then
    select case when u.email_confirmed_at is not null then 1 else 0 end
    into v_count
    from auth.users u
    where u.id = p_uid;

  elsif p_task.condition_type = 'first_call' then
    select case when
      exists (
        select 1 from public.calls c
        where (c.caller_id = p_uid or c.callee_id = p_uid)
          and c.status = 'ended'
          and c.answered_at is not null
          and c.answered_at >= p_start
          and c.answered_at < p_end
      )
      and not exists (
        select 1 from public.calls c
        where (c.caller_id = p_uid or c.callee_id = p_uid)
          and c.answered_at is not null
          and c.answered_at < p_start
      )
    then 1 else 0 end
    into v_count;

  elsif p_task.condition_type = 'profile_views' then
    select count(distinct viewed_id)::int into v_count
    from public.profile_views
    where viewer_id = p_uid
      and created_at >= p_start
      and created_at < p_end;

  elsif p_task.condition_type = 'invite_verified' then
    select count(*)::int into v_count
    from public.invites
    where inviter_id = p_uid
      and not flagged
      and verified_at is not null
      and verified_at >= p_start
      and verified_at < p_end;
  end if;

  return greatest(coalesce(v_count, 0), 0);
end;
$$;

revoke all on function public.task_progress_count(public.tasks, uuid, timestamptz, timestamptz) from public;

create or replace function public.task_refresh_invites(p_uid uuid)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  update public.invites i
  set verified_at = now()
  where i.inviter_id = p_uid
    and i.verified_at is null
    and not i.flagged
    and exists (
      select 1
      from auth.users u
      join public.profiles_private pp on pp.user_id = u.id
      where u.id = i.invitee_id
        and u.email_confirmed_at is not null
        and pp.onboarding_completed
        and pp.status = 'active'
    );
$$;

revoke all on function public.task_refresh_invites(uuid) from public;

create or replace function public.task_notify(
  p_uid uuid,
  p_kind text,
  p_dedupe_key text,
  p_payload jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  insert into public.task_notifications (user_id, kind, payload, dedupe_key)
  values (p_uid, p_kind, coalesce(p_payload, '{}'::jsonb), p_dedupe_key)
  on conflict (dedupe_key) do nothing;
$$;

revoke all on function public.task_notify(uuid, text, text, jsonb) from public;

-- ---------------------------------------------------------------------------
-- İstemci RPC'leri
-- ---------------------------------------------------------------------------

create or replace function public.record_daily_activity()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_day date := (now() at time zone 'UTC')::date;
  v_streak integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  insert into public.user_activity_days (user_id, day)
  values (v_uid, v_day)
  on conflict (user_id, day) do update set last_seen_at = now();

  select count(*)::int into v_streak
  from (
    select day, row_number() over (order by day desc) as rn
    from public.user_activity_days
    where user_id = v_uid and day <= v_day
  ) d
  where d.day = v_day - (d.rn - 1)::int;

  return jsonb_build_object('day', v_day, 'streak', v_streak);
end;
$$;

revoke all on function public.record_daily_activity() from public;
grant execute on function public.record_daily_activity() to authenticated;

create or replace function public.register_device(p_device_hash text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_hash text := lower(btrim(coalesce(p_device_hash, '')));
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid_device' using errcode = '22023';
  end if;

  insert into public.user_devices (user_id, device_hash)
  values (v_uid, v_hash)
  on conflict (user_id, device_hash) do update set last_seen_at = now();
end;
$$;

revoke all on function public.register_device(text) from public;
grant execute on function public.register_device(text) to authenticated;

create or replace function public.record_profile_view(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_day date := (now() at time zone 'UTC')::date;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_user_id is null or p_user_id = v_uid then
    return;
  end if;

  if not exists (
    select 1
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    where p.id = p_user_id
      and pp.status = 'active'
      and pp.onboarding_completed
  ) then
    return;
  end if;

  if exists (
    select 1 from public.blocks b
    where (b.blocker_id = v_uid and b.blocked_id = p_user_id)
       or (b.blocker_id = p_user_id and b.blocked_id = v_uid)
  ) then
    return;
  end if;

  insert into public.profile_views (viewer_id, viewed_id, day)
  values (v_uid, p_user_id, v_day)
  on conflict (viewer_id, viewed_id, day) do nothing;
end;
$$;

revoke all on function public.record_profile_view(uuid) from public;
grant execute on function public.record_profile_view(uuid) to authenticated;

create or replace function public.get_my_invite_code()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text;
  v_try integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select code into v_code from public.invite_codes where user_id = v_uid;
  if v_code is not null then
    return jsonb_build_object('code', v_code);
  end if;

  while v_code is null and v_try < 6 loop
    v_try := v_try + 1;
    insert into public.invite_codes (user_id, code)
    values (v_uid, upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)))
    on conflict (code) do nothing
    returning code into v_code;
  end loop;

  if v_code is null then
    raise exception 'invite_code_unavailable' using errcode = '54000';
  end if;

  return jsonb_build_object('code', v_code);
end;
$$;

revoke all on function public.get_my_invite_code() from public;
grant execute on function public.get_my_invite_code() to authenticated;

create or replace function public.apply_invite_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_inviter uuid;
  v_existing public.invites;
  v_created_at timestamptz;
  v_onboarding boolean;
  v_email_confirmed timestamptz;
  v_shared_device boolean := false;
  v_flagged boolean := false;
  v_verified timestamptz;
  v_username text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_code !~ '^[A-Z0-9]{6,12}$' then
    raise exception 'invalid_invite_code' using errcode = '22023';
  end if;

  select * into v_existing from public.invites where invitee_id = v_uid;
  if found then
    select username into v_username from public.profiles where id = v_existing.inviter_id;
    return jsonb_build_object(
      'inviter_username', v_username,
      'flagged', v_existing.flagged,
      'verified', (v_existing.verified_at is not null),
      'already_applied', true
    );
  end if;

  select ic.user_id into v_inviter
  from public.invite_codes ic
  where ic.code = v_code;

  if v_inviter is null then
    raise exception 'invalid_invite_code' using errcode = '22023';
  end if;
  if v_inviter = v_uid then
    raise exception 'invite_not_eligible' using errcode = '22023';
  end if;

  select p.created_at, pp.onboarding_completed
  into v_created_at, v_onboarding
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  where p.id = v_uid;

  if v_created_at is null or not coalesce(v_onboarding, false) then
    raise exception 'onboarding_required' using errcode = '22023';
  end if;
  if v_created_at < now() - interval '7 days' then
    raise exception 'invite_not_eligible' using errcode = '22023';
  end if;

  select email_confirmed_at into v_email_confirmed
  from auth.users where id = v_uid;

  v_shared_device := exists (
    select 1
    from public.user_devices mine
    join public.user_devices theirs on theirs.device_hash = mine.device_hash
    where mine.user_id = v_uid and theirs.user_id = v_inviter
  );

  v_flagged := v_shared_device;
  v_verified := case
    when not v_flagged and v_email_confirmed is not null then now()
    else null
  end;

  insert into public.invites (
    invitee_id, inviter_id, code, verified_at, flagged, flag_reason
  )
  values (
    v_uid, v_inviter, v_code, v_verified, v_flagged,
    case when v_flagged then 'shared_device' else null end
  );

  select username into v_username from public.profiles where id = v_inviter;

  return jsonb_build_object(
    'inviter_username', v_username,
    'flagged', v_flagged,
    'verified', (v_verified is not null),
    'already_applied', false
  );
end;
$$;

revoke all on function public.apply_invite_code(text) from public;
grant execute on function public.apply_invite_code(text) to authenticated;

create or replace function public.get_my_tasks()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_now timestamptz := now();
  v_today date := (now() at time zone 'UTC')::date;
  v_day_start timestamptz := date_trunc('day', v_now at time zone 'UTC') at time zone 'UTC';
  v_day_end timestamptz := v_day_start + interval '1 day';
  v_week_start timestamptz := date_trunc('week', v_now at time zone 'UTC') at time zone 'UTC';
  v_week_end timestamptz := v_week_start + interval '7 days';
  v_task public.tasks;
  v_start timestamptz;
  v_end timestamptz;
  v_period_start date;
  v_progress integer;
  v_reward_id uuid;
  v_ledger_id uuid;
  v_claimed_at timestamptz;
  v_tasks jsonb := '[]'::jsonb;
  v_history jsonb;
  v_wallet public.coin_wallets;
  v_total_earned bigint := 0;
  v_unread integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  perform public.task_refresh_invites(v_uid);

  select * into v_wallet from public.coin_wallets where user_id = v_uid;

  select coalesce(sum(coins), 0) into v_total_earned
  from public.task_rewards where user_id = v_uid;

  for v_task in
    select * from public.tasks
    where archived_at is null and active
    order by sort_order, created_at
  loop
    if not public.task_targets_user(v_task, v_uid, v_now) then
      continue;
    end if;

    select b.starts_at, b.ends_at, b.period_start
    into v_start, v_end, v_period_start
    from public.task_period_bounds(v_task, v_now) b;

    if v_now < v_start or v_now >= v_end then
      continue;
    end if;

    v_progress := least(
      public.task_progress_count(v_task, v_uid, v_start, v_end),
      v_task.target_count
    );

    select id, ledger_id, created_at
    into v_reward_id, v_ledger_id, v_claimed_at
    from public.task_rewards
    where user_id = v_uid
      and task_id = v_task.id
      and period_start = v_period_start;

    v_tasks := v_tasks || jsonb_build_array(jsonb_build_object(
      'id', v_task.id,
      'code', v_task.code,
      'task_type', v_task.task_type,
      'condition_type', v_task.condition_type,
      'title', v_task.title,
      'description', v_task.description,
      'reward_coins', v_task.reward_coins,
      'target_count', v_task.target_count,
      'progress', v_progress,
      'completed', (v_progress >= v_task.target_count),
      'claimed', (v_reward_id is not null),
      'claimable', (v_reward_id is null and v_progress >= v_task.target_count),
      'auto_claim', v_task.auto_claim,
      'claimed_at', v_claimed_at,
      'period_start', v_period_start,
      'ends_at', v_end
    ));

    if v_task.task_type = 'special' and v_task.starts_at >= v_now - interval '24 hours' then
      perform public.task_notify(
        v_uid, 'campaign_started',
        'campaign_started:' || v_uid::text || ':' || v_task.id::text,
        jsonb_build_object('task_id', v_task.id, 'title', v_task.title)
      );
    end if;
  end loop;

  if v_week_end - v_now <= interval '24 hours' then
    perform public.task_notify(
      v_uid, 'weekly_expiring',
      'weekly_expiring:' || v_uid::text || ':' || (v_week_start at time zone 'UTC')::date::text,
      jsonb_build_object('ends_at', v_week_end)
    );
  end if;

  perform public.task_notify(
    v_uid, 'daily_tasks',
    'daily_tasks:' || v_uid::text || ':' || v_today::text,
    jsonb_build_object('day', v_today)
  );

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', tr.id,
    'task_id', t.id,
    'task_code', t.code,
    'task_type', t.task_type,
    'title', t.title,
    'coins', tr.coins,
    'period_start', tr.period_start,
    'ledger_id', tr.ledger_id,
    'flagged', tr.flagged,
    'created_at', tr.created_at
  ) order by tr.created_at desc), '[]'::jsonb)
  into v_history
  from (
    select * from public.task_rewards
    where user_id = v_uid
    order by created_at desc
    limit 20
  ) tr
  join public.tasks t on t.id = tr.task_id;

  select count(*)::int into v_unread
  from public.task_notifications
  where user_id = v_uid and read_at is null;

  return jsonb_build_object(
    'server_now', v_now,
    'daily_starts_at', v_day_start,
    'daily_ends_at', v_day_end,
    'weekly_starts_at', v_week_start,
    'weekly_ends_at', v_week_end,
    'wallet', jsonb_build_object(
      'purchased_coins', coalesce(v_wallet.purchased_coins, 0),
      'bonus_coins', coalesce(v_wallet.bonus_coins, 0),
      'total_coins', coalesce(v_wallet.purchased_coins, 0) + coalesce(v_wallet.bonus_coins, 0)
    ),
    'total_earned', v_total_earned,
    'unread_notifications', v_unread,
    'tasks', v_tasks,
    'history', v_history
  );
end;
$$;

revoke all on function public.get_my_tasks() from public;
grant execute on function public.get_my_tasks() to authenticated;

create or replace function public.claim_task_reward(p_task_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_now timestamptz := now();
  v_task public.tasks;
  v_start timestamptz;
  v_end timestamptz;
  v_period_start date;
  v_period_end date;
  v_progress integer;
  v_reward public.task_rewards;
  v_wallet public.coin_wallets;
  v_ledger_id uuid;
  v_reward_id uuid;
  v_idem text;
  v_today_coins bigint;
  v_total_claims bigint;
  v_flagged boolean := false;
  v_flags jsonb := '{}'::jsonb;
  v_fast_invites integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_task from public.tasks where id = p_task_id;
  if not found or v_task.archived_at is not null then
    raise exception 'task_not_found' using errcode = '22023';
  end if;

  if not public.task_targets_user(v_task, v_uid, v_now) then
    raise exception 'task_not_available' using errcode = '22023';
  end if;

  select b.starts_at, b.ends_at, b.period_start
  into v_start, v_end, v_period_start
  from public.task_period_bounds(v_task, v_now) b;

  if v_now < v_start or v_now >= v_end then
    raise exception 'task_not_available' using errcode = '22023';
  end if;
  v_period_end := (v_end at time zone 'UTC')::date;

  perform public.task_refresh_invites(v_uid);

  v_progress := public.task_progress_count(v_task, v_uid, v_start, v_end);
  if v_progress < v_task.target_count then
    raise exception 'task_not_completed' using errcode = '22023';
  end if;

  select * into v_reward
  from public.task_rewards
  where user_id = v_uid
    and task_id = v_task.id
    and period_start = v_period_start;

  if found then
    return jsonb_build_object(
      'credited', false,
      'already_claimed', true,
      'coins', v_reward.coins,
      'ledger_id', v_reward.ledger_id,
      'period_start', v_reward.period_start
    );
  end if;

  perform pg_advisory_xact_lock(hashtextextended('task_wallet:' || v_uid::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('task_budget:' || v_task.id::text, 0));

  if v_task.daily_budget_coins is not null then
    select coalesce(sum(coins), 0) into v_today_coins
    from public.task_rewards
    where task_id = v_task.id
      and created_at >= date_trunc('day', v_now at time zone 'UTC') at time zone 'UTC';

    if v_today_coins + v_task.reward_coins > v_task.daily_budget_coins then
      raise exception 'task_budget_exhausted' using errcode = '54000';
    end if;
  end if;

  if v_task.max_claims_total is not null then
    select count(*) into v_total_claims
    from public.task_rewards
    where task_id = v_task.id;

    if v_total_claims >= v_task.max_claims_total then
      raise exception 'task_limit_reached' using errcode = '54000';
    end if;
  end if;

  if v_task.condition_type = 'invite_verified' then
    select count(*)::int into v_fast_invites
    from public.invites i
    join public.profiles p on p.id = i.invitee_id
    where i.inviter_id = v_uid
      and not i.flagged
      and i.verified_at is not null
      and i.verified_at >= v_start
      and i.verified_at < v_end
      and p.created_at > now() - interval '10 minutes';

    if v_fast_invites > 0 then
      v_flagged := true;
      v_flags := jsonb_build_object('instant_invite_verification', v_fast_invites);
    end if;
  end if;

  v_reward_id := gen_random_uuid();
  v_idem := 'task:' || v_uid::text || ':' || v_task.id::text || ':' || v_period_start::text;

  insert into public.task_rewards (
    id, user_id, task_id, period_start, period_end, coins,
    flagged, risk_flags, idempotency_key
  )
  values (
    v_reward_id, v_uid, v_task.id, v_period_start, v_period_end, v_task.reward_coins,
    v_flagged, v_flags, v_idem
  )
  on conflict (user_id, task_id, period_start) do nothing;

  if not found then
    select * into v_reward
    from public.task_rewards
    where user_id = v_uid
      and task_id = v_task.id
      and period_start = v_period_start;

    return jsonb_build_object(
      'credited', false,
      'already_claimed', true,
      'coins', v_reward.coins,
      'ledger_id', v_reward.ledger_id,
      'period_start', v_reward.period_start
    );
  end if;

  perform public.ensure_finance_accounts(v_uid);
  select * into v_wallet
  from public.coin_wallets
  where user_id = v_uid
  for update;

  insert into public.coin_ledger (
    user_id, entry_type, coin_kind, delta, balance_before, balance_after,
    status, task_reward_id, idempotency_key
  )
  values (
    v_uid, 'task_reward', 'bonus', v_task.reward_coins,
    v_wallet.bonus_coins, v_wallet.bonus_coins + v_task.reward_coins,
    'completed', v_reward_id, v_idem
  )
  returning id into v_ledger_id;

  update public.coin_wallets
  set bonus_coins = bonus_coins + v_task.reward_coins,
      updated_at = now()
  where user_id = v_uid;

  update public.task_rewards
  set ledger_id = v_ledger_id
  where id = v_reward_id;

  perform public.task_notify(
    v_uid, 'reward_credited',
    'reward:' || v_reward_id::text,
    jsonb_build_object(
      'task_id', v_task.id,
      'title', v_task.title,
      'coins', v_task.reward_coins,
      'ledger_id', v_ledger_id
    )
  );

  return jsonb_build_object(
    'credited', true,
    'already_claimed', false,
    'coins', v_task.reward_coins,
    'ledger_id', v_ledger_id,
    'bonus_balance', v_wallet.bonus_coins + v_task.reward_coins,
    'period_start', v_period_start
  );
end;
$$;

revoke all on function public.claim_task_reward(uuid) from public;
grant execute on function public.claim_task_reward(uuid) to authenticated;

create or replace function public.get_my_task_notifications(p_limit integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 100));
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  return jsonb_build_object(
    'unread', (
      select count(*)::int from public.task_notifications
      where user_id = v_uid and read_at is null
    ),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', n.id,
        'kind', n.kind,
        'payload', n.payload,
        'read_at', n.read_at,
        'created_at', n.created_at
      ) order by n.created_at desc)
      from (
        select * from public.task_notifications
        where user_id = v_uid
        order by created_at desc
        limit v_limit
      ) n
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.get_my_task_notifications(integer) from public;
grant execute on function public.get_my_task_notifications(integer) to authenticated;

create or replace function public.mark_task_notifications_read()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  update public.task_notifications
  set read_at = now()
  where user_id = v_uid and read_at is null;
end;
$$;

revoke all on function public.mark_task_notifications_read() from public;
grant execute on function public.mark_task_notifications_read() to authenticated;

commit;
