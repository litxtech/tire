begin;

-- ---------------------------------------------------------------------------
-- SIGO STAR — yönetim, ödül dağıtımı ve moderasyon (3/3)
--
-- Tüm fonksiyonlar admin_require ile korunur; her yazma işlemi admin_log'a
-- denetim kaydı bırakır. Ödül dağıtımı yalnızca sunucudaki reward satırlarını
-- kullanır; istemciden tutar, sıra veya bakiye kabul edilmez.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Yönetim yardımcıları
-- ---------------------------------------------------------------------------

create or replace function public.star_admin_post_json(p_post_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'id', p.id,
    'user_id', p.user_id,
    'username', pr.username,
    'avatar_url', pr.avatar_url,
    'caption', p.caption,
    'status', p.status,
    'created_at', p.created_at,
    'removal_reason', p.removal_reason,
    'like_count', (select count(*) from public.feed_likes l where l.post_id = p.id),
    'comment_count', (select count(*) from public.feed_comments c where c.post_id = p.id),
    'star_rating_count', coalesce(s.rating_count, 0),
    'star_average', s.average_rating,
    'star_weighted', s.weighted_score,
    'media', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', m.id,
          'kind', m.kind,
          'url', m.url,
          'thumb_url', m.thumb_url,
          'width', m.width,
          'height', m.height,
          'duration_ms', m.duration_ms,
          'position', m.position
        )
        order by m.position
      )
      from public.feed_media m
      where m.post_id = p.id
    ), '[]'::jsonb)
  )
  from public.feed_posts p
  join public.profiles pr on pr.id = p.user_id
  left join public.star_rating_stats s on s.post_id = p.id
  where p.id = p_post_id;
$$;

revoke all on function public.star_admin_post_json(uuid) from public, anon, authenticated;
grant execute on function public.star_admin_post_json(uuid) to service_role;

create or replace function public.star_validate_timezone(p_timezone text)
returns text
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_timezone text := nullif(btrim(coalesce(p_timezone, '')), '');
begin
  if v_timezone is null
     or not exists (select 1 from pg_timezone_names where name = v_timezone) then
    raise exception 'invalid_timezone';
  end if;
  return v_timezone;
end;
$$;

revoke all on function public.star_validate_timezone(text) from public, anon, authenticated;
grant execute on function public.star_validate_timezone(text) to service_role;

-- ---------------------------------------------------------------------------
-- Panel özeti
-- ---------------------------------------------------------------------------

create or replace function public.admin_star_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.star_settings;
  v_active public.star_weekly_contests;
begin
  perform public.admin_require('star.view');

  select * into v_settings from public.star_settings where id = 1;
  select * into v_active
  from public.star_weekly_contests
  where status = 'active'
  order by starts_at desc
  limit 1;

  return jsonb_build_object(
    'settings', to_jsonb(v_settings),
    'totals', jsonb_build_object(
      'ratings_total', (select count(*) from public.star_ratings),
      'ratings_valid', (
        select count(*) from public.star_ratings where status = 'valid'
      ),
      'ratings_invalid', (
        select count(*) from public.star_ratings where status = 'invalid'
      ),
      'ratings_24h', (
        select count(*) from public.star_ratings
        where created_at > now() - interval '24 hours'
      ),
      'winners_total', (select count(*) from public.star_weekly_results),
      'finalized_contests', (
        select count(*) from public.star_weekly_contests
        where status = 'finalized'
      ),
      'pending_rewards', (
        select count(*) from public.star_rewards
        where reward_type = 'coins' and status = 'pending'
      ),
      'pending_coins', (
        select coalesce(sum(coin_amount), 0) from public.star_rewards
        where reward_type = 'coins' and status = 'pending'
      ),
      'distributed_coins', (
        select coalesce(sum(amount), 0) from public.star_reward_transactions
      ),
      'active_featured', (
        select count(*) from public.star_featured_posts
        where status = 'active' and ends_at > now()
      ),
      'open_moderation', (
        select count(*) from public.star_moderation_events
        where resolved_at is null
      )
    ),
    'active_contest', case when v_active.id is null then null else to_jsonb(v_active) end,
    'top_posts', (
      select coalesce(jsonb_agg(x.item order by x.weighted desc nulls last), '[]'::jsonb)
      from (
        select
          s.weighted_score as weighted,
          jsonb_build_object(
            'post_id', p.id,
            'username', pr.username,
            'avatar_url', pr.avatar_url,
            'average', s.average_rating,
            'rating_count', s.rating_count,
            'weighted', s.weighted_score
          ) as item
        from public.star_rating_stats s
        join public.feed_posts p on p.id = s.post_id
        join public.profiles pr on pr.id = p.user_id
        where s.rating_count > 0
        order by s.weighted_score desc nulls last, s.rating_count desc
        limit 5
      ) x
    ),
    'recent_moderation', (
      select coalesce(jsonb_agg(x.item order by x.created_at desc), '[]'::jsonb)
      from (
        select
          e.created_at,
          jsonb_build_object(
            'id', e.id,
            'event_type', e.event_type,
            'severity', e.severity,
            'reason', e.reason,
            'post_id', e.post_id,
            'created_at', e.created_at
          ) as item
        from public.star_moderation_events e
        where e.resolved_at is null
        order by e.created_at desc
        limit 5
      ) x
    )
  );
end;
$$;

revoke all on function public.admin_star_overview() from public, anon;
grant execute on function public.admin_star_overview() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Yarışma listesi ve detayı
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_star_contests(
  p_status text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_status public.star_contest_status;
begin
  perform public.admin_require('star.view');

  if p_status is not null and btrim(p_status) <> '' then
    begin
      v_status := p_status::public.star_contest_status;
    exception when invalid_text_representation then
      raise exception 'invalid_status';
    end;
  end if;

  return jsonb_build_object(
    'total', (
      select count(*) from public.star_weekly_contests c
      where v_status is null or c.status = v_status
    ),
    'items', (
      select coalesce(jsonb_agg(x.item order by x.starts_at desc), '[]'::jsonb)
      from (
        select
          c.starts_at,
          jsonb_build_object(
            'id', c.id,
            'title', c.title,
            'status', c.status,
            'starts_at', c.starts_at,
            'ends_at', c.ends_at,
            'timezone', c.timezone,
            'minimum_ratings', c.minimum_ratings,
            'minimum_account_age_days', c.minimum_account_age_days,
            'minimum_content_age_hours', c.minimum_content_age_hours,
            'winners_count', c.winners_count,
            'gold_coins', c.gold_coins,
            'silver_coins', c.silver_coins,
            'bronze_coins', c.bronze_coins,
            'featured_days', c.featured_days,
            'finalized_at', c.finalized_at,
            'cancelled_at', c.cancelled_at,
            'results_count', (
              select count(*) from public.star_weekly_results r
              where r.contest_id = c.id
            ),
            'pending_rewards', (
              select count(*) from public.star_rewards rw
              where rw.contest_id = c.id
                and rw.reward_type = 'coins'
                and rw.status = 'pending'
            ),
            'distributed_coins', (
              select coalesce(sum(t.amount), 0)
              from public.star_reward_transactions t
              where t.contest_id = c.id
            ),
            'created_at', c.created_at
          ) as item
        from public.star_weekly_contests c
        where v_status is null or c.status = v_status
        order by c.starts_at desc
        limit v_limit offset v_offset
      ) x
    )
  );
end;
$$;

revoke all on function public.admin_list_star_contests(text, integer, integer) from public, anon;
grant execute on function public.admin_list_star_contests(text, integer, integer) to authenticated, service_role;

create or replace function public.admin_star_contest_get(p_contest_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_contest public.star_weekly_contests;
begin
  perform public.admin_require('star.view');

  select * into v_contest
  from public.star_weekly_contests
  where id = p_contest_id;

  if not found then
    raise exception 'contest_not_found';
  end if;

  return jsonb_build_object(
    'contest', to_jsonb(v_contest),
    'results', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'rank', r.rank_position,
        'post_id', r.post_id,
        'user_id', r.user_id,
        'final_score', r.final_score,
        'rating_count', r.rating_count,
        'rating_sum', r.rating_sum,
        'finalized_at', r.finalized_at,
        'badge_type', case r.rank_position
          when 1 then 'gold'
          when 2 then 'silver'
          when 3 then 'bronze'
          else null
        end,
        'disqualified', exists (
          select 1 from public.star_moderation_events e
          where e.post_id = r.post_id
            and e.event_type in ('disqualification', 'manipulation_confirmed')
            and (e.contest_id is null or e.contest_id = v_contest.id)
        ),
        'post', public.star_admin_post_json(r.post_id)
      ) order by r.rank_position), '[]'::jsonb)
      from public.star_weekly_results r
      where r.contest_id = v_contest.id
    ),
    'rewards', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', rw.id,
        'post_id', rw.post_id,
        'user_id', rw.user_id,
        'username', pr.username,
        'reward_type', rw.reward_type,
        'reward_rank', rw.reward_rank,
        'coin_amount', rw.coin_amount,
        'badge_id', rw.badge_id,
        'status', rw.status,
        'idempotency_key', rw.idempotency_key,
        'created_at', rw.created_at,
        'distributed_at', rw.distributed_at,
        'cancelled_at', rw.cancelled_at,
        'cancel_reason', rw.cancel_reason,
        'post', public.star_admin_post_json(rw.post_id)
      ) order by rw.reward_rank, rw.reward_type), '[]'::jsonb)
      from public.star_rewards rw
      join public.profiles pr on pr.id = rw.user_id
      where rw.contest_id = v_contest.id
    ),
    'featured', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', fp.id,
        'post_id', fp.post_id,
        'placement_type', fp.placement_type,
        'status', fp.status,
        'starts_at', fp.starts_at,
        'ends_at', fp.ends_at,
        'post', public.star_admin_post_json(fp.post_id)
      ) order by fp.created_at desc), '[]'::jsonb)
      from public.star_featured_posts fp
      where fp.contest_id = v_contest.id
    ),
    'moderation', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', e.id,
        'event_type', e.event_type,
        'severity', e.severity,
        'reason', e.reason,
        'post_id', e.post_id,
        'rating_id', e.rating_id,
        'resolved_at', e.resolved_at,
        'created_at', e.created_at
      ) order by e.created_at desc), '[]'::jsonb)
      from public.star_moderation_events e
      where e.contest_id = v_contest.id
    ),
    'stats', jsonb_build_object(
      'results_count', (
        select count(*) from public.star_weekly_results r
        where r.contest_id = v_contest.id
      ),
      'pending_rewards', (
        select count(*) from public.star_rewards rw
        where rw.contest_id = v_contest.id
          and rw.reward_type = 'coins'
          and rw.status = 'pending'
      ),
      'pending_coins', (
        select coalesce(sum(coin_amount), 0) from public.star_rewards
        where contest_id = v_contest.id
          and reward_type = 'coins'
          and status = 'pending'
      ),
      'distributed_coins', (
        select coalesce(sum(t.amount), 0)
        from public.star_reward_transactions t
        where t.contest_id = v_contest.id
      )
    )
  );
end;
$$;

revoke all on function public.admin_star_contest_get(uuid) from public, anon;
grant execute on function public.admin_star_contest_get(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Yarışma oluşturma / düzenleme / durum
-- ---------------------------------------------------------------------------

create or replace function public.admin_create_star_contest(
  p_title text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_timezone text default 'UTC',
  p_minimum_ratings integer default 20,
  p_minimum_account_age_days integer default 7,
  p_minimum_content_age_hours integer default 0,
  p_winners_count integer default 3,
  p_gold_coins bigint default 0,
  p_silver_coins bigint default 0,
  p_bronze_coins bigint default 0,
  p_featured_days integer default 7,
  p_configuration jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_contest public.star_weekly_contests;
  v_title text := btrim(coalesce(p_title, ''));
  v_timezone text := coalesce(nullif(btrim(coalesce(p_timezone, '')), ''), 'UTC');
  v_config jsonb := coalesce(p_configuration, '{}'::jsonb);
begin
  perform public.admin_require('star.manage');

  if char_length(v_title) not between 1 and 120 then
    raise exception 'invalid_title';
  end if;
  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    raise exception 'invalid_period';
  end if;
  perform public.star_validate_timezone(v_timezone);

  if p_minimum_ratings is null or p_minimum_ratings not between 1 and 100000 then
    raise exception 'invalid_minimum_ratings';
  end if;
  if p_minimum_account_age_days is null
     or p_minimum_account_age_days not between 0 and 3650 then
    raise exception 'invalid_minimum_account_age';
  end if;
  if p_minimum_content_age_hours is null
     or p_minimum_content_age_hours not between 0 and 8760 then
    raise exception 'invalid_minimum_content_age';
  end if;
  if p_winners_count is null or p_winners_count not between 1 and 10 then
    raise exception 'invalid_winners_count';
  end if;
  if p_gold_coins is null or p_gold_coins not between 0 and 10000000
     or p_silver_coins is null or p_silver_coins not between 0 and 10000000
     or p_bronze_coins is null or p_bronze_coins not between 0 and 10000000 then
    raise exception 'invalid_coins';
  end if;
  if p_featured_days is null or p_featured_days not between 0 and 90 then
    raise exception 'invalid_featured_days';
  end if;
  if v_config is null
     or jsonb_typeof(v_config) <> 'object'
     or pg_column_size(v_config) > 16384 then
    raise exception 'invalid_configuration';
  end if;

  insert into public.star_weekly_contests (
    title, starts_at, ends_at, timezone, status,
    minimum_ratings, minimum_account_age_days, minimum_content_age_hours,
    winners_count, gold_coins, silver_coins, bronze_coins,
    featured_days, configuration, created_by
  )
  values (
    v_title, p_starts_at, p_ends_at, v_timezone, 'draft',
    p_minimum_ratings, p_minimum_account_age_days, p_minimum_content_age_hours,
    p_winners_count::smallint, p_gold_coins, p_silver_coins, p_bronze_coins,
    p_featured_days, v_config, (select auth.uid())
  )
  returning * into v_contest;

  perform public.admin_log(
    'star.contest.create',
    'star_contest',
    v_contest.id::text,
    null,
    to_jsonb(v_contest),
    null
  );

  return to_jsonb(v_contest);
end;
$$;

revoke all on function public.admin_create_star_contest(
  text, timestamptz, timestamptz, text, integer, integer, integer,
  integer, bigint, bigint, bigint, integer, jsonb
) from public, anon;
grant execute on function public.admin_create_star_contest(
  text, timestamptz, timestamptz, text, integer, integer, integer,
  integer, bigint, bigint, bigint, integer, jsonb
) to authenticated, service_role;

create or replace function public.admin_update_star_contest(
  p_contest_id uuid,
  p_patch jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_contest public.star_weekly_contests;
  v_before jsonb;
  v_title text;
  v_starts timestamptz;
  v_ends timestamptz;
  v_timezone text;
  v_min_ratings integer;
  v_min_account integer;
  v_min_content integer;
  v_winners integer;
  v_gold bigint;
  v_silver bigint;
  v_bronze bigint;
  v_featured integer;
  v_config jsonb;
begin
  perform public.admin_require('star.manage');

  select * into v_contest
  from public.star_weekly_contests
  where id = p_contest_id
  for update;

  if not found then
    raise exception 'contest_not_found';
  end if;
  if v_contest.status not in ('draft', 'paused') then
    raise exception 'contest_locked';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'invalid_patch';
  end if;
  if exists (
    select 1 from jsonb_object_keys(p_patch) as k(key)
    where k.key not in (
      'title', 'starts_at', 'ends_at', 'timezone',
      'minimum_ratings', 'minimum_account_age_days', 'minimum_content_age_hours',
      'winners_count', 'gold_coins', 'silver_coins', 'bronze_coins',
      'featured_days', 'configuration'
    )
  ) then
    raise exception 'invalid_patch';
  end if;
  if exists (
    select 1 from jsonb_each(p_patch) as e(key, value)
    where e.value = 'null'::jsonb
  ) then
    raise exception 'invalid_patch';
  end if;

  v_before := to_jsonb(v_contest);
  v_title := v_contest.title;
  v_starts := v_contest.starts_at;
  v_ends := v_contest.ends_at;
  v_timezone := v_contest.timezone;
  v_min_ratings := v_contest.minimum_ratings;
  v_min_account := v_contest.minimum_account_age_days;
  v_min_content := v_contest.minimum_content_age_hours;
  v_winners := v_contest.winners_count;
  v_gold := v_contest.gold_coins;
  v_silver := v_contest.silver_coins;
  v_bronze := v_contest.bronze_coins;
  v_featured := v_contest.featured_days;
  v_config := v_contest.configuration;

  if p_patch ? 'title' then
    v_title := btrim(coalesce(p_patch ->> 'title', ''));
  end if;
  if p_patch ? 'starts_at' then
    v_starts := (p_patch ->> 'starts_at')::timestamptz;
  end if;
  if p_patch ? 'ends_at' then
    v_ends := (p_patch ->> 'ends_at')::timestamptz;
  end if;
  if p_patch ? 'timezone' then
    v_timezone := btrim(coalesce(p_patch ->> 'timezone', ''));
  end if;
  if p_patch ? 'minimum_ratings' then
    v_min_ratings := (p_patch ->> 'minimum_ratings')::integer;
  end if;
  if p_patch ? 'minimum_account_age_days' then
    v_min_account := (p_patch ->> 'minimum_account_age_days')::integer;
  end if;
  if p_patch ? 'minimum_content_age_hours' then
    v_min_content := (p_patch ->> 'minimum_content_age_hours')::integer;
  end if;
  if p_patch ? 'winners_count' then
    v_winners := (p_patch ->> 'winners_count')::integer;
  end if;
  if p_patch ? 'gold_coins' then
    v_gold := (p_patch ->> 'gold_coins')::bigint;
  end if;
  if p_patch ? 'silver_coins' then
    v_silver := (p_patch ->> 'silver_coins')::bigint;
  end if;
  if p_patch ? 'bronze_coins' then
    v_bronze := (p_patch ->> 'bronze_coins')::bigint;
  end if;
  if p_patch ? 'featured_days' then
    v_featured := (p_patch ->> 'featured_days')::integer;
  end if;
  if p_patch ? 'configuration' then
    v_config := p_patch -> 'configuration';
  end if;

  if v_title is null or char_length(v_title) not between 1 and 120 then
    raise exception 'invalid_title';
  end if;
  if v_starts is null or v_ends is null or v_ends <= v_starts then
    raise exception 'invalid_period';
  end if;
  perform public.star_validate_timezone(v_timezone);
  if v_min_ratings is null or v_min_ratings not between 1 and 100000 then
    raise exception 'invalid_minimum_ratings';
  end if;
  if v_min_account is null or v_min_account not between 0 and 3650 then
    raise exception 'invalid_minimum_account_age';
  end if;
  if v_min_content is null or v_min_content not between 0 and 8760 then
    raise exception 'invalid_minimum_content_age';
  end if;
  if v_winners is null or v_winners not between 1 and 10 then
    raise exception 'invalid_winners_count';
  end if;
  if v_gold is null or v_gold not between 0 and 10000000
     or v_silver is null or v_silver not between 0 and 10000000
     or v_bronze is null or v_bronze not between 0 and 10000000 then
    raise exception 'invalid_coins';
  end if;
  if v_featured is null or v_featured not between 0 and 90 then
    raise exception 'invalid_featured_days';
  end if;
  if v_config is null
     or jsonb_typeof(v_config) <> 'object'
     or pg_column_size(v_config) > 16384 then
    raise exception 'invalid_configuration';
  end if;

  update public.star_weekly_contests
     set title = v_title,
         starts_at = v_starts,
         ends_at = v_ends,
         timezone = v_timezone,
         minimum_ratings = v_min_ratings,
         minimum_account_age_days = v_min_account,
         minimum_content_age_hours = v_min_content,
         winners_count = v_winners::smallint,
         gold_coins = v_gold,
         silver_coins = v_silver,
         bronze_coins = v_bronze,
         featured_days = v_featured,
         configuration = v_config
   where id = p_contest_id
  returning * into v_contest;

  perform public.admin_log(
    'star.contest.update',
    'star_contest',
    p_contest_id::text,
    v_before,
    to_jsonb(v_contest),
    null
  );

  return to_jsonb(v_contest);
end;
$$;

revoke all on function public.admin_update_star_contest(uuid, jsonb) from public, anon;
grant execute on function public.admin_update_star_contest(uuid, jsonb) to authenticated, service_role;

create or replace function public.admin_set_star_contest_status(
  p_contest_id uuid,
  p_action text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_contest public.star_weekly_contests;
  v_after public.star_weekly_contests;
  v_before jsonb;
  v_action text := lower(btrim(coalesce(p_action, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_result jsonb := null;
  v_other uuid;
begin
  perform public.admin_require('star.manage');

  select * into v_contest
  from public.star_weekly_contests
  where id = p_contest_id
  for update;

  if not found then
    raise exception 'contest_not_found';
  end if;
  if v_reason is not null and char_length(v_reason) > 300 then
    raise exception 'invalid_reason';
  end if;

  v_before := to_jsonb(v_contest);

  if v_action in ('start', 'resume') then
    if v_contest.status = 'active' then
      null;
    elsif v_contest.status in ('draft', 'paused') then
      if v_contest.ends_at <= now() then
        raise exception 'contest_expired';
      end if;
      select c.id into v_other
      from public.star_weekly_contests c
      where c.status = 'active' and c.id <> v_contest.id
      limit 1;
      if v_other is not null then
        raise exception 'contest_active_exists';
      end if;
      update public.star_weekly_contests
         set status = 'active'
       where id = v_contest.id;
    else
      raise exception 'invalid_status';
    end if;
  elsif v_action = 'pause' then
    if v_contest.status = 'paused' then
      null;
    elsif v_contest.status <> 'active' then
      raise exception 'invalid_status';
    else
      update public.star_weekly_contests
         set status = 'paused'
       where id = v_contest.id;
    end if;
  elsif v_action = 'cancel' then
    if v_contest.status = 'cancelled' then
      null;
    elsif v_contest.status in ('draft', 'paused', 'active') then
      update public.star_weekly_contests
         set status = 'cancelled',
             cancelled_at = now(),
             cancel_reason = v_reason
       where id = v_contest.id;
    else
      raise exception 'contest_finalized';
    end if;
  elsif v_action = 'finalize' then
    if v_contest.status = 'finalized' then
      v_result := jsonb_build_object('finalized', false, 'status', 'finalized');
    elsif v_contest.status in ('active', 'paused') then
      if v_contest.ends_at > now() and v_reason is null then
        raise exception 'reason_required';
      end if;
      v_result := public.star_finalize_contest(v_contest.id);
    else
      raise exception 'invalid_status';
    end if;
  else
    raise exception 'invalid_action';
  end if;

  select * into v_after
  from public.star_weekly_contests
  where id = p_contest_id;

  perform public.admin_log(
    'star.contest.' || v_action,
    'star_contest',
    p_contest_id::text,
    v_before,
    jsonb_build_object(
      'contest', to_jsonb(v_after),
      'finalize', v_result
    ),
    v_reason
  );

  return jsonb_build_object(
    'contest', to_jsonb(v_after),
    'finalize', v_result
  );
end;
$$;

revoke all on function public.admin_set_star_contest_status(uuid, text, text) from public, anon;
grant execute on function public.admin_set_star_contest_status(uuid, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Ödül dağıtımı
-- ---------------------------------------------------------------------------

create or replace function public.admin_distribute_star_rewards(
  p_contest_id uuid,
  p_reward_ids uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_contest public.star_weekly_contests;
  v_reward public.star_rewards;
  v_wallet public.coin_wallets;
  v_ledger_id uuid;
  v_idem text;
  v_distributed integer := 0;
  v_reconciled integer := 0;
  v_coins bigint := 0;
  v_remaining_count integer := 0;
  v_remaining_coins bigint := 0;
begin
  perform public.admin_require('star.manage');

  select * into v_contest
  from public.star_weekly_contests
  where id = p_contest_id;

  if not found then
    raise exception 'contest_not_found';
  end if;
  if v_contest.status <> 'finalized' then
    raise exception 'contest_not_finalized';
  end if;

  for v_reward in
    select *
    from public.star_rewards
    where contest_id = p_contest_id
      and reward_type = 'coins'
      and status = 'pending'
      and (p_reward_ids is null or id = any(p_reward_ids))
    order by reward_rank, created_at
    for update
  loop
    if v_reward.coin_amount <= 0 then
      update public.star_rewards
         set status = 'cancelled',
             cancelled_at = now(),
             cancel_reason = 'invalid_amount'
       where id = v_reward.id;
      continue;
    end if;

    if exists (
      select 1 from public.star_reward_transactions t
      where t.reward_id = v_reward.id
    ) then
      update public.star_rewards
         set status = 'distributed',
             distributed_at = coalesce(distributed_at, now())
       where id = v_reward.id;
      v_reconciled := v_reconciled + 1;
      continue;
    end if;

    v_idem := 'star_reward:' || v_reward.id::text;

    -- Finansal tutarlılık: defterde anahtar varsa işlem yarıda kalmıştır.
    if exists (
      select 1 from public.coin_ledger l
      where l.idempotency_key = v_idem
    ) then
      raise exception 'reward_inconsistent';
    end if;

    perform public.ensure_finance_accounts(v_reward.user_id);
    select * into v_wallet
    from public.coin_wallets
    where user_id = v_reward.user_id
    for update;

    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta,
      balance_before, balance_after, status, idempotency_key
    )
    values (
      v_reward.user_id, 'star_reward', 'bonus', v_reward.coin_amount,
      v_wallet.bonus_coins, v_wallet.bonus_coins + v_reward.coin_amount,
      'completed', v_idem
    )
    returning id into v_ledger_id;

    update public.coin_wallets
       set bonus_coins = bonus_coins + v_reward.coin_amount,
           updated_at = now()
     where user_id = v_reward.user_id;

    insert into public.star_reward_transactions (
      user_id, reward_id, contest_id, reward_type, amount, coin_kind, ledger_id
    )
    values (
      v_reward.user_id, v_reward.id, p_contest_id, 'coins',
      v_reward.coin_amount, 'bonus', v_ledger_id
    );

    update public.star_rewards
       set status = 'distributed',
           distributed_at = now()
     where id = v_reward.id;

    if public.notifications_enabled(v_reward.user_id, 'system') then
      insert into public.notifications (
        user_id, kind, entity_type, entity_id, group_key, data
      )
      values (
        v_reward.user_id,
        'system',
        'star_reward',
        v_reward.id,
        'star_contest:' || p_contest_id::text,
        jsonb_build_object(
          'star', true,
          'reward_type', 'coins',
          'contest_id', p_contest_id,
          'contest_title', v_contest.title,
          'post_id', v_reward.post_id,
          'rank', v_reward.reward_rank,
          'coins', v_reward.coin_amount,
          'ledger_id', v_ledger_id
        )
      );
    end if;

    v_distributed := v_distributed + 1;
    v_coins := v_coins + v_reward.coin_amount;
  end loop;

  select count(*), coalesce(sum(coin_amount), 0)
    into v_remaining_count, v_remaining_coins
  from public.star_rewards
  where contest_id = p_contest_id
    and reward_type = 'coins'
    and status = 'pending';

  perform public.admin_log(
    'star.rewards.distribute',
    'star_contest',
    p_contest_id::text,
    jsonb_build_object('reward_ids', p_reward_ids),
    jsonb_build_object(
      'distributed', v_distributed,
      'reconciled', v_reconciled,
      'coins', v_coins,
      'remaining_count', v_remaining_count,
      'remaining_coins', v_remaining_coins
    ),
    null
  );

  return jsonb_build_object(
    'distributed', v_distributed,
    'reconciled', v_reconciled,
    'coins', v_coins,
    'remaining_count', v_remaining_count,
    'remaining_coins', v_remaining_coins
  );
end;
$$;

revoke all on function public.admin_distribute_star_rewards(uuid, uuid[]) from public, anon;
grant execute on function public.admin_distribute_star_rewards(uuid, uuid[]) to authenticated, service_role;

create or replace function public.admin_cancel_star_reward(
  p_reward_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reward public.star_rewards;
  v_before jsonb;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.admin_require('star.manage');

  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;
  if char_length(v_reason) > 300 then
    raise exception 'invalid_reason';
  end if;

  select * into v_reward
  from public.star_rewards
  where id = p_reward_id
  for update;

  if not found then
    raise exception 'reward_not_found';
  end if;
  if v_reward.status = 'distributed' then
    raise exception 'reward_already_distributed';
  end if;
  if v_reward.status = 'cancelled' then
    return to_jsonb(v_reward);
  end if;

  v_before := to_jsonb(v_reward);

  update public.star_rewards
     set status = 'cancelled',
         cancelled_at = now(),
         cancel_reason = v_reason
   where id = p_reward_id
  returning * into v_reward;

  perform public.admin_log(
    'star.reward.cancel',
    'star_reward',
    p_reward_id::text,
    v_before,
    to_jsonb(v_reward),
    v_reason
  );

  return to_jsonb(v_reward);
end;
$$;

revoke all on function public.admin_cancel_star_reward(uuid, text) from public, anon;
grant execute on function public.admin_cancel_star_reward(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Öne çıkarma yönetimi
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_star_featured(
  p_status text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_status public.star_placement_status;
begin
  perform public.admin_require('star.view');

  if p_status is not null and btrim(p_status) <> '' then
    begin
      v_status := p_status::public.star_placement_status;
    exception when invalid_text_representation then
      raise exception 'invalid_status';
    end;
  end if;

  return jsonb_build_object(
    'total', (
      select count(*) from public.star_featured_posts fp
      where v_status is null or fp.status = v_status
    ),
    'items', (
      select coalesce(jsonb_agg(x.item order by x.starts_at desc), '[]'::jsonb)
      from (
        select
          fp.starts_at,
          jsonb_build_object(
            'id', fp.id,
            'post_id', fp.post_id,
            'contest_id', fp.contest_id,
            'placement_type', fp.placement_type,
            'status', fp.status,
            'starts_at', fp.starts_at,
            'ends_at', fp.ends_at,
            'post', public.star_admin_post_json(fp.post_id)
          ) as item
        from public.star_featured_posts fp
        where v_status is null or fp.status = v_status
        order by fp.starts_at desc
        limit v_limit offset v_offset
      ) x
    )
  );
end;
$$;

revoke all on function public.admin_list_star_featured(text, integer, integer) from public, anon;
grant execute on function public.admin_list_star_featured(text, integer, integer) to authenticated, service_role;

create or replace function public.admin_remove_star_featured(
  p_placement_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_placement public.star_featured_posts;
  v_before jsonb;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.admin_require('star.manage');

  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;
  if char_length(v_reason) > 300 then
    raise exception 'invalid_reason';
  end if;

  select * into v_placement
  from public.star_featured_posts
  where id = p_placement_id
  for update;

  if not found then
    raise exception 'placement_not_found';
  end if;
  if v_placement.status <> 'active' then
    raise exception 'placement_not_active';
  end if;

  v_before := to_jsonb(v_placement);

  update public.star_featured_posts
     set status = 'removed'
   where id = p_placement_id
  returning * into v_placement;

  perform public.admin_log(
    'star.featured.remove',
    'star_featured',
    p_placement_id::text,
    v_before,
    to_jsonb(v_placement),
    v_reason
  );

  return to_jsonb(v_placement);
end;
$$;

revoke all on function public.admin_remove_star_featured(uuid, text) from public, anon;
grant execute on function public.admin_remove_star_featured(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Moderasyon, diskalifiye ve geçersiz oy
-- ---------------------------------------------------------------------------

create or replace function public.admin_disqualify_star_post(
  p_post_id uuid,
  p_contest_id uuid,
  p_reason text,
  p_remove_featured boolean default true,
  p_invalidate_ratings boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event_id uuid;
  v_event public.star_moderation_events;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_removed_featured integer := 0;
  v_invalidated integer := 0;
  v_cancelled_rewards integer := 0;
  v_resolved_events integer := 0;
begin
  perform public.admin_require('star.manage');

  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;
  if char_length(v_reason) > 300 then
    raise exception 'invalid_reason';
  end if;
  if not exists (select 1 from public.feed_posts where id = p_post_id) then
    raise exception 'post_not_found';
  end if;
  if p_contest_id is not null
     and not exists (select 1 from public.star_weekly_contests where id = p_contest_id) then
    raise exception 'contest_not_found';
  end if;
  if exists (
    select 1 from public.star_moderation_events e
    where e.post_id = p_post_id
      and e.event_type = 'disqualification'
      and (p_contest_id is null or e.contest_id = p_contest_id)
  ) then
    raise exception 'already_disqualified';
  end if;

  insert into public.star_moderation_events (
    post_id, user_id, contest_id, event_type, severity, reason, details,
    actor_id, resolved_at, resolved_by, resolution_note
  )
  select
    p_post_id, p.user_id, p_contest_id, 'disqualification', 'critical', v_reason,
    jsonb_build_object(
      'source', 'admin',
      'remove_featured', coalesce(p_remove_featured, true),
      'invalidate_ratings', coalesce(p_invalidate_ratings, false)
    ),
    (select auth.uid()), now(), (select auth.uid()), v_reason
  from public.feed_posts p
  where p.id = p_post_id
  returning id into v_event_id;

  if coalesce(p_remove_featured, true) then
    update public.star_featured_posts
       set status = 'removed'
     where post_id = p_post_id
       and status = 'active';
    get diagnostics v_removed_featured = row_count;
  end if;

  if coalesce(p_invalidate_ratings, false) then
    update public.star_ratings
       set status = 'invalid',
           invalid_reason = 'disqualified'
     where post_id = p_post_id
       and status = 'valid';
    get diagnostics v_invalidated = row_count;
  end if;

  update public.star_rewards
     set status = 'cancelled',
         cancelled_at = now(),
         cancel_reason = 'disqualified'
   where post_id = p_post_id
     and status = 'pending'
     and (p_contest_id is null or contest_id = p_contest_id);
  get diagnostics v_cancelled_rewards = row_count;

  update public.star_moderation_events
     set resolved_at = now(),
         resolved_by = (select auth.uid()),
         resolution_note = coalesce(resolution_note, v_reason)
   where post_id = p_post_id
     and resolved_at is null
     and id <> v_event_id;
  get diagnostics v_resolved_events = row_count;

  select * into v_event
  from public.star_moderation_events
  where id = v_event_id;

  perform public.admin_log(
    'star.post.disqualify',
    'star_post',
    p_post_id::text,
    null,
    jsonb_build_object(
      'event', to_jsonb(v_event),
      'removed_featured', v_removed_featured,
      'invalidated_ratings', v_invalidated,
      'cancelled_rewards', v_cancelled_rewards,
      'resolved_events', v_resolved_events
    ),
    v_reason
  );

  return jsonb_build_object(
    'event', to_jsonb(v_event),
    'removed_featured', v_removed_featured,
    'invalidated_ratings', v_invalidated,
    'cancelled_rewards', v_cancelled_rewards,
    'resolved_events', v_resolved_events
  );
end;
$$;

revoke all on function public.admin_disqualify_star_post(uuid, uuid, text, boolean, boolean) from public, anon;
grant execute on function public.admin_disqualify_star_post(uuid, uuid, text, boolean, boolean) to authenticated, service_role;

create or replace function public.admin_list_star_moderation(
  p_resolved boolean default null,
  p_severity text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_severity text := nullif(btrim(coalesce(p_severity, '')), '');
begin
  perform public.admin_require('star.view');

  if v_severity is not null and v_severity not in ('info', 'warn', 'critical') then
    raise exception 'invalid_severity';
  end if;

  return jsonb_build_object(
    'total', (
      select count(*) from public.star_moderation_events e
      where (p_resolved is null
             or (p_resolved and e.resolved_at is not null)
             or (not p_resolved and e.resolved_at is null))
        and (v_severity is null or e.severity = v_severity)
    ),
    'items', (
      select coalesce(jsonb_agg(x.item order by x.created_at desc), '[]'::jsonb)
      from (
        select
          e.created_at,
          jsonb_build_object(
            'id', e.id,
            'event_type', e.event_type,
            'severity', e.severity,
            'reason', e.reason,
            'details', e.details,
            'post_id', e.post_id,
            'user_id', e.user_id,
            'contest_id', e.contest_id,
            'rating_id', e.rating_id,
            'actor_id', e.actor_id,
            'resolved_at', e.resolved_at,
            'resolved_by', e.resolved_by,
            'resolution_note', e.resolution_note,
            'created_at', e.created_at,
            'post', case when e.post_id is null
              then null else public.star_admin_post_json(e.post_id) end
          ) as item
        from public.star_moderation_events e
        where (p_resolved is null
               or (p_resolved and e.resolved_at is not null)
               or (not p_resolved and e.resolved_at is null))
          and (v_severity is null or e.severity = v_severity)
        order by e.created_at desc
        limit v_limit offset v_offset
      ) x
    )
  );
end;
$$;

revoke all on function public.admin_list_star_moderation(boolean, text, integer, integer) from public, anon;
grant execute on function public.admin_list_star_moderation(boolean, text, integer, integer) to authenticated, service_role;

create or replace function public.admin_resolve_star_moderation(
  p_event_id uuid,
  p_action text,
  p_note text default null,
  p_rating_id uuid default null,
  p_invalidate_ratings boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_event public.star_moderation_events;
  v_before jsonb;
  v_action text := lower(btrim(coalesce(p_action, '')));
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_rating_id uuid;
  v_invalidated integer := 0;
  v_removed_featured integer := 0;
  v_cancelled_rewards integer := 0;
begin
  perform public.admin_require('star.manage');

  select * into v_event
  from public.star_moderation_events
  where id = p_event_id
  for update;

  if not found then
    raise exception 'event_not_found';
  end if;
  if v_event.resolved_at is not null then
    raise exception 'event_already_resolved';
  end if;
  if v_note is not null and char_length(v_note) > 300 then
    raise exception 'invalid_reason';
  end if;
  if v_action in ('invalidate_rating', 'disqualify_post')
     and (v_note is null or char_length(v_note) < 3) then
    raise exception 'reason_required';
  end if;

  v_before := to_jsonb(v_event);

  if v_action = 'dismiss' then
    update public.star_moderation_events
       set resolved_at = now(),
           resolved_by = (select auth.uid()),
           resolution_note = v_note
     where id = p_event_id;
  elsif v_action = 'invalidate_rating' then
    v_rating_id := coalesce(p_rating_id, v_event.rating_id);
    if v_rating_id is null then
      raise exception 'rating_required';
    end if;

    update public.star_ratings
       set status = 'invalid',
           invalid_reason = coalesce(v_note, 'moderation')
     where id = v_rating_id
       and status = 'valid';
    get diagnostics v_invalidated = row_count;

    update public.star_moderation_events
       set resolved_at = now(),
           resolved_by = (select auth.uid()),
           resolution_note = v_note,
           details = details || jsonb_build_object(
             'resolution_action', 'invalidate_rating',
             'rating_id', v_rating_id
           )
     where id = p_event_id;
  elsif v_action = 'disqualify_post' then
    if v_event.post_id is null then
      raise exception 'post_required';
    end if;

    update public.star_featured_posts
       set status = 'removed'
     where post_id = v_event.post_id
       and status = 'active';
    get diagnostics v_removed_featured = row_count;

    if coalesce(p_invalidate_ratings, false) then
      update public.star_ratings
         set status = 'invalid',
             invalid_reason = 'disqualified'
       where post_id = v_event.post_id
         and status = 'valid';
      get diagnostics v_invalidated = row_count;
    end if;

    update public.star_rewards
       set status = 'cancelled',
           cancelled_at = now(),
           cancel_reason = 'disqualified'
     where post_id = v_event.post_id
       and status = 'pending'
       and (v_event.contest_id is null or contest_id = v_event.contest_id);
    get diagnostics v_cancelled_rewards = row_count;

    update public.star_moderation_events
       set event_type = 'disqualification',
           severity = 'critical',
           resolved_at = now(),
           resolved_by = (select auth.uid()),
           resolution_note = v_note,
           details = details || jsonb_build_object(
             'resolution_action', 'disqualify_post'
           )
     where id = p_event_id;
  else
    raise exception 'invalid_action';
  end if;

  select * into v_event
  from public.star_moderation_events
  where id = p_event_id;

  perform public.admin_log(
    'star.moderation.resolve',
    'star_moderation',
    p_event_id::text,
    v_before,
    jsonb_build_object(
      'event', to_jsonb(v_event),
      'invalidated_ratings', v_invalidated,
      'removed_featured', v_removed_featured,
      'cancelled_rewards', v_cancelled_rewards
    ),
    v_note
  );

  return jsonb_build_object(
    'event', to_jsonb(v_event),
    'invalidated_ratings', v_invalidated,
    'removed_featured', v_removed_featured,
    'cancelled_rewards', v_cancelled_rewards
  );
end;
$$;

revoke all on function public.admin_resolve_star_moderation(uuid, text, text, uuid, boolean) from public, anon;
grant execute on function public.admin_resolve_star_moderation(uuid, text, text, uuid, boolean) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Ayar ve rozet kataloğu
-- ---------------------------------------------------------------------------

create or replace function public.admin_update_star_settings(p_patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.star_settings;
  v_before jsonb;
begin
  perform public.admin_require('star.manage');

  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'invalid_patch';
  end if;
  if exists (
    select 1 from jsonb_object_keys(p_patch) as k(key)
    where k.key not in (
      'enabled', 'bayesian_m', 'default_min_ratings', 'top_rated_min_ratings',
      'default_timezone', 'platform_average_fallback',
      'min_rater_account_age_hours', 'rating_max_per_minute',
      'rating_max_per_hour', 'cluster_window_minutes', 'cluster_min_count',
      'default_featured_days'
    )
  ) then
    raise exception 'invalid_patch';
  end if;
  if exists (
    select 1 from jsonb_each(p_patch) as e(key, value)
    where e.value = 'null'::jsonb
  ) then
    raise exception 'invalid_patch';
  end if;

  select * into v_settings
  from public.star_settings
  where id = 1
  for update;

  if not found then
    raise exception 'settings_not_found';
  end if;

  if p_patch ? 'default_timezone' then
    perform public.star_validate_timezone(p_patch ->> 'default_timezone');
  end if;

  v_before := to_jsonb(v_settings);

  begin
    update public.star_settings
       set enabled = coalesce((p_patch ->> 'enabled')::boolean, enabled),
           bayesian_m = coalesce((p_patch ->> 'bayesian_m')::integer, bayesian_m),
           default_min_ratings = coalesce((p_patch ->> 'default_min_ratings')::integer, default_min_ratings),
           top_rated_min_ratings = coalesce((p_patch ->> 'top_rated_min_ratings')::integer, top_rated_min_ratings),
           default_timezone = coalesce(p_patch ->> 'default_timezone', default_timezone),
           platform_average_fallback = coalesce((p_patch ->> 'platform_average_fallback')::numeric, platform_average_fallback),
           min_rater_account_age_hours = coalesce((p_patch ->> 'min_rater_account_age_hours')::integer, min_rater_account_age_hours),
           rating_max_per_minute = coalesce((p_patch ->> 'rating_max_per_minute')::integer, rating_max_per_minute),
           rating_max_per_hour = coalesce((p_patch ->> 'rating_max_per_hour')::integer, rating_max_per_hour),
           cluster_window_minutes = coalesce((p_patch ->> 'cluster_window_minutes')::integer, cluster_window_minutes),
           cluster_min_count = coalesce((p_patch ->> 'cluster_min_count')::integer, cluster_min_count),
           default_featured_days = coalesce((p_patch ->> 'default_featured_days')::integer, default_featured_days),
           updated_at = now(),
           updated_by = (select auth.uid())
     where id = 1
    returning * into v_settings;
  exception when check_violation or invalid_text_representation then
    raise exception 'invalid_settings';
  end;

  perform public.admin_log(
    'star.settings.update',
    'star_settings',
    '1',
    v_before,
    to_jsonb(v_settings),
    null
  );

  return to_jsonb(v_settings);
end;
$$;

revoke all on function public.admin_update_star_settings(jsonb) from public, anon;
grant execute on function public.admin_update_star_settings(jsonb) to authenticated, service_role;

create or replace function public.admin_list_star_badges()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.admin_require('star.view');

  return coalesce((
    select jsonb_agg(
      to_jsonb(b)
      order by case b.badge_type
        when 'gold' then 1
        when 'silver' then 2
        else 3
      end
    )
    from public.star_badges b
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_list_star_badges() from public, anon;
grant execute on function public.admin_list_star_badges() to authenticated, service_role;

create or replace function public.admin_update_star_badge(
  p_badge_type text,
  p_patch jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_badge public.star_badges;
  v_before jsonb;
  v_name text;
  v_description text;
  v_image_url text;
  v_accent text;
  v_active boolean;
begin
  perform public.admin_require('star.manage');

  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'invalid_patch';
  end if;
  if exists (
    select 1 from jsonb_object_keys(p_patch) as k(key)
    where k.key not in ('name', 'description', 'image_url', 'accent_color', 'is_active')
  ) then
    raise exception 'invalid_patch';
  end if;
  if exists (
    select 1 from jsonb_each(p_patch) as e(key, value)
    where e.value = 'null'::jsonb
  ) then
    raise exception 'invalid_patch';
  end if;

  select * into v_badge
  from public.star_badges
  where badge_type = p_badge_type::public.star_badge_type
  for update;

  if not found then
    raise exception 'badge_not_found';
  end if;

  v_before := to_jsonb(v_badge);
  v_name := v_badge.name;
  v_description := v_badge.description;
  v_image_url := v_badge.image_url;
  v_accent := v_badge.accent_color;
  v_active := v_badge.is_active;

  if p_patch ? 'name' then
    v_name := btrim(coalesce(p_patch ->> 'name', ''));
  end if;
  if p_patch ? 'description' then
    v_description := nullif(btrim(coalesce(p_patch ->> 'description', '')), '');
  end if;
  if p_patch ? 'image_url' then
    v_image_url := nullif(btrim(coalesce(p_patch ->> 'image_url', '')), '');
  end if;
  if p_patch ? 'accent_color' then
    v_accent := btrim(coalesce(p_patch ->> 'accent_color', ''));
  end if;
  if p_patch ? 'is_active' then
    v_active := (p_patch ->> 'is_active')::boolean;
  end if;

  if v_name is null or char_length(v_name) not between 1 and 60 then
    raise exception 'invalid_name';
  end if;
  if v_description is not null and char_length(v_description) > 300 then
    raise exception 'invalid_description';
  end if;
  if v_image_url is not null and v_image_url !~ '^https?://' then
    raise exception 'invalid_image_url';
  end if;
  if v_accent is null or v_accent !~ '^#[0-9A-Fa-f]{6}$' then
    raise exception 'invalid_accent_color';
  end if;
  if v_active is null then
    raise exception 'invalid_active';
  end if;

  begin
    update public.star_badges
       set name = v_name,
           description = v_description,
           image_url = v_image_url,
           accent_color = v_accent,
           is_active = v_active
     where badge_type = p_badge_type::public.star_badge_type
    returning * into v_badge;
  exception when check_violation or invalid_text_representation then
    raise exception 'invalid_badge';
  end;

  perform public.admin_log(
    'star.badge.update',
    'star_badges',
    p_badge_type,
    v_before,
    to_jsonb(v_badge),
    null
  );

  return to_jsonb(v_badge);
end;
$$;

revoke all on function public.admin_update_star_badge(text, jsonb) from public, anon;
grant execute on function public.admin_update_star_badge(text, jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Gönderi inceleme detayı
-- ---------------------------------------------------------------------------

create or replace function public.admin_star_post_detail(p_post_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_post jsonb;
  v_stats jsonb;
begin
  perform public.admin_require('star.view');

  v_post := public.star_admin_post_json(p_post_id);
  if v_post is null then
    raise exception 'post_not_found';
  end if;

  select to_jsonb(s) into v_stats
  from public.star_rating_stats s
  where s.post_id = p_post_id;

  return jsonb_build_object(
    'post', v_post,
    'stats', v_stats,
    'ratings', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', r.id,
        'user_id', r.user_id,
        'username', pr.username,
        'avatar_url', pr.avatar_url,
        'rating', r.rating,
        'status', r.status,
        'invalid_reason', r.invalid_reason,
        'created_at', r.created_at,
        'updated_at', r.updated_at
      ) order by r.updated_at desc), '[]'::jsonb)
      from public.star_ratings r
      join public.profiles pr on pr.id = r.user_id
      where r.post_id = p_post_id
      limit 50
    ),
    'moderation', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', e.id,
        'event_type', e.event_type,
        'severity', e.severity,
        'reason', e.reason,
        'details', e.details,
        'contest_id', e.contest_id,
        'rating_id', e.rating_id,
        'resolved_at', e.resolved_at,
        'created_at', e.created_at
      ) order by e.created_at desc), '[]'::jsonb)
      from public.star_moderation_events e
      where e.post_id = p_post_id
      limit 50
    ),
    'rewards', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', rw.id,
        'contest_id', rw.contest_id,
        'reward_type', rw.reward_type,
        'reward_rank', rw.reward_rank,
        'coin_amount', rw.coin_amount,
        'status', rw.status,
        'created_at', rw.created_at,
        'distributed_at', rw.distributed_at,
        'cancelled_at', rw.cancelled_at
      ) order by rw.created_at desc), '[]'::jsonb)
      from public.star_rewards rw
      where rw.post_id = p_post_id
    ),
    'featured', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', fp.id,
        'contest_id', fp.contest_id,
        'placement_type', fp.placement_type,
        'status', fp.status,
        'starts_at', fp.starts_at,
        'ends_at', fp.ends_at
      ) order by fp.created_at desc), '[]'::jsonb)
      from public.star_featured_posts fp
      where fp.post_id = p_post_id
    )
  );
end;
$$;

revoke all on function public.admin_star_post_detail(uuid) from public, anon;
grant execute on function public.admin_star_post_detail(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
