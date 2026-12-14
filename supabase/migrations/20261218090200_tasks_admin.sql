begin;

-- Görev yönetimi izinleri
insert into public.admin_permissions_catalog (permission, description)
values
  ('tasks.view', 'Görev tanımları, ödül istatistikleri ve şüpheli kayıtlar'),
  ('tasks.manage', 'Görev oluşturma, düzenleme, arşivleme ve ödül bütçesi')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
select 'super_admin'::public.admin_role, permission
from public.admin_permissions_catalog
where permission like 'tasks.%'
on conflict do nothing;

insert into public.admin_role_permissions (role, permission)
values
  ('admin', 'tasks.view'),
  ('admin', 'tasks.manage'),
  ('finance', 'tasks.view'),
  ('moderator', 'tasks.view'),
  ('support', 'tasks.view')
on conflict do nothing;

create or replace function public.admin_list_tasks(
  p_search text default null,
  p_type text default null,
  p_active boolean default null,
  p_include_archived boolean default false,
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
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('tasks.view');

  select count(*) into v_total
  from public.tasks t
  where (coalesce(p_include_archived, false) or t.archived_at is null)
    and (p_active is null or t.active = p_active)
    and (nullif(p_type, '') is null or t.task_type = p_type::public.task_type)
    and (
      v_search is null
      or t.code ilike '%' || v_search || '%'
      or t.title ->> 'en' ilike '%' || v_search || '%'
      or t.title ->> 'tr' ilike '%' || v_search || '%'
    );

  select coalesce(jsonb_agg(to_jsonb(x) order by x.sort_order, x.created_at), '[]'::jsonb)
  into v_rows
  from (
    select
      t.id, t.code, t.task_type, t.condition_type, t.title, t.description,
      t.target_count, t.reward_coins, t.auto_claim, t.active,
      t.starts_at, t.ends_at, t.country_codes, t.signup_after, t.signup_before,
      t.segment, t.max_claims_total, t.daily_budget_coins, t.sort_order,
      t.archived_at, t.created_at, t.updated_at,
      (select count(*) from public.task_rewards r where r.task_id = t.id) as total_completions,
      (select coalesce(sum(r.coins), 0) from public.task_rewards r where r.task_id = t.id) as total_coins,
      (select count(*) from public.task_rewards r
        where r.task_id = t.id
          and r.created_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC') as completions_today,
      (select coalesce(sum(r.coins), 0) from public.task_rewards r
        where r.task_id = t.id
          and r.created_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC') as coins_today,
      (select max(r.created_at) from public.task_rewards r where r.task_id = t.id) as last_completion_at,
      (select count(*) from public.task_rewards r where r.task_id = t.id and r.flagged) as flagged_completions
    from public.tasks t
    where (coalesce(p_include_archived, false) or t.archived_at is null)
      and (p_active is null or t.active = p_active)
      and (nullif(p_type, '') is null or t.task_type = p_type::public.task_type)
      and (
        v_search is null
        or t.code ilike '%' || v_search || '%'
        or t.title ->> 'en' ilike '%' || v_search || '%'
        or t.title ->> 'tr' ilike '%' || v_search || '%'
      )
    order by t.sort_order, t.created_at
    limit v_limit offset v_offset
  ) x;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_tasks(text, text, boolean, boolean, integer, integer) from public;
grant execute on function public.admin_list_tasks(text, text, boolean, boolean, integer, integer) to authenticated;

create or replace function public.admin_task_stats(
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
  v_completions bigint;
  v_coins bigint;
  v_unique_users bigint;
  v_flagged bigint;
  v_flagged_invites bigint;
  v_active_users bigint;
  v_active_task_users bigint;
  v_new_users bigint;
  v_week_new_users bigint;
  v_per_task jsonb;
begin
  perform public.admin_require('tasks.view');

  if v_to < v_from then
    raise exception 'invalid_date_range';
  end if;

  select
    count(*),
    coalesce(sum(r.coins), 0),
    count(distinct r.user_id),
    count(*) filter (where r.flagged)
  into v_completions, v_coins, v_unique_users, v_flagged
  from public.task_rewards r
  where r.created_at between v_from and v_to;

  select count(*) into v_flagged_invites
  from public.invites i
  where i.flagged and i.created_at between v_from and v_to;

  select count(distinct d.user_id) into v_active_users
  from public.user_activity_days d
  where d.day between (v_from at time zone 'UTC')::date and (v_to at time zone 'UTC')::date;

  select count(distinct d.user_id) into v_active_task_users
  from public.user_activity_days d
  where d.day = (now() at time zone 'UTC')::date;

  select count(*) into v_new_users
  from public.invites i
  join public.profiles p on p.id = i.invitee_id
  where i.verified_at between v_from and v_to
    and p.created_at between v_from and v_to;

  select count(*) into v_week_new_users
  from public.invites i
  join public.profiles p on p.id = i.invitee_id
  where i.verified_at >= date_trunc('week', now() at time zone 'UTC') at time zone 'UTC'
    and p.created_at >= date_trunc('week', now() at time zone 'UTC') at time zone 'UTC';

  select coalesce(jsonb_agg(jsonb_build_object(
    'task_id', t.id,
    'code', t.code,
    'title', t.title,
    'task_type', t.task_type,
    'active', t.active,
    'completions', s.completions,
    'coins', s.coins,
    'unique_users', s.unique_users,
    'flagged', s.flagged
  ) order by t.sort_order), '[]'::jsonb)
  into v_per_task
  from public.tasks t
  join (
    select task_id,
      count(*) as completions,
      coalesce(sum(coins), 0) as coins,
      count(distinct user_id) as unique_users,
      count(*) filter (where flagged) as flagged
    from public.task_rewards
    where created_at between v_from and v_to
    group by task_id
  ) s on s.task_id = t.id;

  return jsonb_build_object(
    'range', jsonb_build_object('from', v_from, 'to', v_to),
    'totals', jsonb_build_object(
      'completions', v_completions,
      'coins_distributed', v_coins,
      'unique_users', v_unique_users,
      'avg_coins_per_user', case when v_unique_users > 0 then round(v_coins::numeric / v_unique_users, 2) else 0 end,
      'completion_rate', case when v_active_users > 0 then round(v_unique_users::numeric * 100 / v_active_users, 1) else 0 end,
      'active_task_users_today', v_active_task_users,
      'active_users_in_range', v_active_users,
      'suspicious_rewards', v_flagged,
      'flagged_invites', v_flagged_invites,
      'task_driven_new_users', v_new_users,
      'task_driven_new_users_this_week', v_week_new_users
    ),
    'per_task', v_per_task
  );
end;
$$;

revoke all on function public.admin_task_stats(timestamptz, timestamptz) from public;
grant execute on function public.admin_task_stats(timestamptz, timestamptz) to authenticated;

create or replace function public.admin_list_task_rewards(
  p_task_id uuid default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_flagged_only boolean default false,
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
  perform public.admin_require('tasks.view');

  select count(*) into v_total
  from public.task_rewards r
  where (p_task_id is null or r.task_id = p_task_id)
    and (not coalesce(p_flagged_only, false) or r.flagged)
    and (p_from is null or r.created_at >= p_from)
    and (p_to is null or r.created_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      r.id, r.user_id, p.username, r.task_id, t.code as task_code, t.title,
      r.coins, r.period_start, r.period_end, r.flagged, r.risk_flags,
      r.ledger_id, r.created_at
    from public.task_rewards r
    join public.tasks t on t.id = r.task_id
    left join public.profiles p on p.id = r.user_id
    where (p_task_id is null or r.task_id = p_task_id)
      and (not coalesce(p_flagged_only, false) or r.flagged)
      and (p_from is null or r.created_at >= p_from)
      and (p_to is null or r.created_at <= p_to)
    order by r.created_at desc
    limit v_limit offset v_offset
  ) x;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_task_rewards(uuid, timestamptz, timestamptz, boolean, integer, integer) from public;
grant execute on function public.admin_list_task_rewards(uuid, timestamptz, timestamptz, boolean, integer, integer) to authenticated;

create or replace function public.admin_list_flagged_invites(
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
  perform public.admin_require('tasks.view');

  select count(*) into v_total from public.invites where flagged;

  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      i.invitee_id, ip.username as invitee_username,
      i.inviter_id, rp.username as inviter_username,
      i.code, i.flag_reason, i.verified_at, i.created_at
    from public.invites i
    left join public.profiles ip on ip.id = i.invitee_id
    left join public.profiles rp on rp.id = i.inviter_id
    where i.flagged
    order by i.created_at desc
    limit v_limit offset v_offset
  ) x;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_flagged_invites(integer, integer) from public;
grant execute on function public.admin_list_flagged_invites(integer, integer) to authenticated;

create or replace function public.admin_upsert_task(
  p_id uuid,
  p_code text,
  p_task_type text,
  p_condition_type text,
  p_title jsonb,
  p_description jsonb,
  p_target_count integer,
  p_reward_coins integer,
  p_auto_claim boolean,
  p_active boolean,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_country_codes text[],
  p_signup_after timestamptz,
  p_signup_before timestamptz,
  p_segment text,
  p_max_claims_total integer,
  p_daily_budget_coins integer,
  p_sort_order smallint,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before jsonb;
  v_task public.tasks;
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_segment text := lower(btrim(coalesce(p_segment, 'all')));
  v_country text[];
  v_element text;
begin
  perform public.admin_require('tasks.manage');

  if p_reason is null or char_length(btrim(p_reason)) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;
  if v_code !~ '^[a-z0-9_]{3,40}$' then
    raise exception 'invalid_task_code' using errcode = '22023';
  end if;
  if p_title is null or jsonb_typeof(p_title) <> 'object'
     or char_length(btrim(coalesce(p_title ->> 'en', ''))) not between 1 and 120 then
    raise exception 'invalid_task_title' using errcode = '22023';
  end if;
  if p_description is not null
     and (jsonb_typeof(p_description) <> 'object'
          or char_length(coalesce(p_description ->> 'en', '')) > 500) then
    raise exception 'invalid_task_description' using errcode = '22023';
  end if;
  if p_target_count is null or p_target_count not between 1 and 100 then
    raise exception 'invalid_task_target' using errcode = '22023';
  end if;
  if p_reward_coins is null or p_reward_coins not between 1 and 100000 then
    raise exception 'invalid_task_reward' using errcode = '22023';
  end if;
  if p_max_claims_total is not null and p_max_claims_total <= 0 then
    raise exception 'invalid_task_limits' using errcode = '22023';
  end if;
  if p_daily_budget_coins is not null and p_daily_budget_coins <= 0 then
    raise exception 'invalid_task_limits' using errcode = '22023';
  end if;
  if p_sort_order is null or p_sort_order not between 1 and 1000 then
    raise exception 'invalid_task_sort' using errcode = '22023';
  end if;
  if v_segment not in ('all', 'new_users', 'has_call', 'no_purchase') then
    raise exception 'invalid_task_segment' using errcode = '22023';
  end if;

  if p_task_type not in ('daily', 'weekly', 'special') then
    raise exception 'invalid_task_type' using errcode = '22023';
  end if;
  if p_condition_type not in (
    'login_day', 'login_days', 'login_streak', 'profile_complete',
    'email_verified', 'first_call', 'profile_views', 'invite_verified'
  ) then
    raise exception 'invalid_task_condition' using errcode = '22023';
  end if;

  if p_starts_at is null then
    raise exception 'invalid_task_dates' using errcode = '22023';
  end if;
  if p_ends_at is not null and p_ends_at <= p_starts_at then
    raise exception 'invalid_task_dates' using errcode = '22023';
  end if;
  if p_task_type = 'special' and p_ends_at is null then
    raise exception 'invalid_task_dates' using errcode = '22023';
  end if;
  if p_signup_after is not null and p_signup_before is not null
     and p_signup_before <= p_signup_after then
    raise exception 'invalid_task_dates' using errcode = '22023';
  end if;

  if p_country_codes is not null then
    if cardinality(p_country_codes) > 0 then
      foreach v_element in array p_country_codes loop
        if upper(btrim(v_element)) !~ '^[A-Z]{2}$' then
          raise exception 'invalid_country_code' using errcode = '22023';
        end if;
        v_country := array_append(v_country, upper(btrim(v_element)));
      end loop;
    else
      v_country := '{}'::text[];
    end if;
  end if;

  if p_id is not null then
    select to_jsonb(t) into v_before from public.tasks t where t.id = p_id;
    if v_before is null then
      raise exception 'task_not_found' using errcode = '22023';
    end if;
  end if;

  if p_id is null then
    insert into public.tasks (
      code, task_type, condition_type, title, description, target_count,
      reward_coins, auto_claim, active, starts_at, ends_at, country_codes,
      signup_after, signup_before, segment, max_claims_total,
      daily_budget_coins, sort_order, created_by
    )
    values (
      v_code, p_task_type::public.task_type, p_condition_type::public.task_condition,
      p_title, coalesce(p_description, '{}'::jsonb), p_target_count,
      p_reward_coins, coalesce(p_auto_claim, false), coalesce(p_active, true),
      p_starts_at, p_ends_at, v_country, p_signup_after, p_signup_before,
      v_segment, p_max_claims_total, p_daily_budget_coins, p_sort_order,
      (select auth.uid())
    )
    returning * into v_task;
  else
    update public.tasks
    set code = v_code,
        task_type = p_task_type::public.task_type,
        condition_type = p_condition_type::public.task_condition,
        title = p_title,
        description = coalesce(p_description, description),
        target_count = p_target_count,
        reward_coins = p_reward_coins,
        auto_claim = coalesce(p_auto_claim, auto_claim),
        active = coalesce(p_active, active),
        starts_at = p_starts_at,
        ends_at = p_ends_at,
        country_codes = v_country,
        signup_after = p_signup_after,
        signup_before = p_signup_before,
        segment = v_segment,
        max_claims_total = p_max_claims_total,
        daily_budget_coins = p_daily_budget_coins,
        sort_order = p_sort_order
    where id = p_id
    returning * into v_task;
  end if;

  perform public.admin_log(
    case when p_id is null then 'task_created' else 'task_updated' end,
    'tasks',
    v_task.id::text,
    v_before,
    to_jsonb(v_task),
    btrim(p_reason)
  );

  return to_jsonb(v_task);
end;
$$;

revoke all on function public.admin_upsert_task(
  uuid, text, text, text, jsonb, jsonb, integer, integer, boolean, boolean,
  timestamptz, timestamptz, text[], timestamptz, timestamptz, text,
  integer, integer, smallint, text
) from public;
grant execute on function public.admin_upsert_task(
  uuid, text, text, text, jsonb, jsonb, integer, integer, boolean, boolean,
  timestamptz, timestamptz, text[], timestamptz, timestamptz, text,
  integer, integer, smallint, text
) to authenticated;

create or replace function public.admin_archive_task(
  p_task_id uuid,
  p_archive boolean,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before jsonb;
  v_after jsonb;
begin
  perform public.admin_require('tasks.manage');

  if p_reason is null or char_length(btrim(p_reason)) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  select to_jsonb(t) into v_before from public.tasks t where t.id = p_task_id;
  if v_before is null then
    raise exception 'task_not_found' using errcode = '22023';
  end if;

  update public.tasks
  set archived_at = case when p_archive then now() else null end,
      active = case when p_archive then false else active end
  where id = p_task_id
  returning to_jsonb(tasks) into v_after;

  perform public.admin_log(
    case when p_archive then 'task_archived' else 'task_unarchived' end,
    'tasks',
    p_task_id::text,
    v_before,
    v_after,
    btrim(p_reason)
  );

  return v_after;
end;
$$;

revoke all on function public.admin_archive_task(uuid, boolean, text) from public;
grant execute on function public.admin_archive_task(uuid, boolean, text) to authenticated;

commit;
