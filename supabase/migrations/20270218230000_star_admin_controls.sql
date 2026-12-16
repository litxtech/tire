-- SIGO STAR yönetici kontrolleri:
-- 1) Ana şalter kapanınca dört STAR giriş noktası feature_controls üzerinden
--    anında gizlenir; açılınca geri gelir. Sunucu RPC'leri de gizliyken
--    yarışma/sonuç/ödül verisi döndürmez.
-- 2) Haftalık varsayılan coin hediyeleri ve 1. sıra ödülü modu
--    (auto = otomatik, manual = admin onayıyla) ayarlanabilir.
-- 3) Her yarışma kendi 1. sıra ödül modunu taşır; manuel modda 1. sıra
--    coin ödülü finalizasyonda otomatik yüklenmez.
-- 4) Admin aktif yarışmanın canlı sıralamasını görür ve istediği gönderiyi
--    sıralamadan kaldırabilir (admin_disqualify_star_post).

alter table public.star_settings
  add column if not exists first_place_credit_mode text not null default 'auto'
    check (first_place_credit_mode in ('auto', 'manual'));

alter table public.star_weekly_contests
  add column if not exists first_place_credit_mode text not null default 'auto'
    check (first_place_credit_mode in ('auto', 'manual'));

CREATE OR REPLACE FUNCTION public.star_current()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_settings public.star_settings;
  v_active public.star_weekly_contests;
  v_latest public.star_weekly_contests;
  v_winners jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_settings from public.star_settings where id = 1;

  -- Gizlenen STAR hiçbir yarışma/ödül bilgisi döndürmez; admin açtığında
  -- mevcut yarışma ve sonuçlar yeniden görünür.
  if not coalesce(v_settings.enabled, false) then
    return jsonb_build_object(
      'enabled', false,
      'bayesian_m', v_settings.bayesian_m,
      'default_min_ratings', v_settings.default_min_ratings,
      'top_rated_min_ratings', v_settings.top_rated_min_ratings,
      'active_contest', null,
      'latest_contest', null,
      'winners', '[]'::jsonb
    );
  end if;

  select * into v_active
  from public.star_weekly_contests
  where status = 'active'
  order by starts_at desc
  limit 1;
  select * into v_latest
  from public.star_weekly_contests
  where status = 'finalized'
  order by finalized_at desc
  limit 1;

  if v_latest.id is not null then
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'rank', r.rank_position,
        'post_id', r.post_id,
        'user_id', r.user_id,
        'username', pr.username,
        'avatar_url', pr.avatar_url,
        'final_score', r.final_score,
        'rating_count', r.rating_count,
        'badge_type', case r.rank_position
          when 1 then 'gold'
          when 2 then 'silver'
          when 3 then 'bronze'
          else null
        end
      )
      order by r.rank_position
    ), '[]'::jsonb)
    into v_winners
    from public.star_weekly_results r
    join public.profiles pr on pr.id = r.user_id
    where r.contest_id = v_latest.id
      and not public.feed_blocked(v_uid, r.user_id)
      and not exists (
        select 1 from public.star_moderation_events e
        where e.post_id = r.post_id
          and e.event_type in ('disqualification', 'manipulation_confirmed')
          and (e.contest_id is null or e.contest_id = v_latest.id)
      );
  end if;

  return jsonb_build_object(
    'enabled', coalesce(v_settings.enabled, false),
    'bayesian_m', v_settings.bayesian_m,
    'default_min_ratings', v_settings.default_min_ratings,
    'top_rated_min_ratings', v_settings.top_rated_min_ratings,
    'active_contest', case when v_active.id is null then null else jsonb_build_object(
      'id', v_active.id,
      'title', v_active.title,
      'starts_at', v_active.starts_at,
      'ends_at', v_active.ends_at,
      'timezone', v_active.timezone,
      'status', v_active.status,
      'minimum_ratings', v_active.minimum_ratings,
      'minimum_account_age_days', v_active.minimum_account_age_days,
      'minimum_content_age_hours', v_active.minimum_content_age_hours,
      'winners_count', v_active.winners_count,
      'gold_coins', v_active.gold_coins,
      'silver_coins', v_active.silver_coins,
      'bronze_coins', v_active.bronze_coins,
      'featured_days', v_active.featured_days
    ) end,
    'latest_contest', case when v_latest.id is null then null else jsonb_build_object(
      'id', v_latest.id,
      'title', v_latest.title,
      'starts_at', v_latest.starts_at,
      'ends_at', v_latest.ends_at,
      'timezone', v_latest.timezone,
      'status', v_latest.status,
      'winners_count', v_latest.winners_count,
      'finalized_at', v_latest.finalized_at
    ) end,
    'winners', coalesce(v_winners, '[]'::jsonb)
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.star_profile_summary(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_gold integer := 0;
  v_silver integer := 0;
  v_bronze integer := 0;
  v_finalist integer := 0;
  v_best_rank integer;
  v_last_award timestamptz;
  v_badge jsonb;
  v_best_posts jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_user_id is null then
    raise exception 'invalid_user';
  end if;

  if not coalesce((select enabled from public.star_settings where id = 1), false) then
    return jsonb_build_object(
      'hidden', true,
      'gold', 0,
      'silver', 0,
      'bronze', 0,
      'finalist_count', 0,
      'best_rank', null,
      'last_award_at', null,
      'badge', null,
      'best_posts', '[]'::jsonb
    );
  end if;

  if p_user_id <> v_uid and public.feed_blocked(v_uid, p_user_id) then
    return jsonb_build_object(
      'hidden', true,
      'gold', 0,
      'silver', 0,
      'bronze', 0,
      'finalist_count', 0,
      'best_rank', null,
      'last_award_at', null,
      'badge', null,
      'best_posts', '[]'::jsonb
    );
  end if;

  select
    (count(*) filter (where r.rank_position = 1))::int,
    (count(*) filter (where r.rank_position = 2))::int,
    (count(*) filter (where r.rank_position = 3))::int,
    count(*)::int,
    min(r.rank_position)::int,
    max(r.finalized_at)
  into v_gold, v_silver, v_bronze, v_finalist, v_best_rank, v_last_award
  from public.star_weekly_results r
  where r.user_id = p_user_id
    and not exists (
      select 1 from public.star_moderation_events e
      where e.post_id = r.post_id
        and e.event_type in ('disqualification', 'manipulation_confirmed')
        and (e.contest_id is null or e.contest_id = r.contest_id)
    );

  if v_gold > 0 then
    select to_jsonb(b) into v_badge from public.star_badges b
    where b.badge_type = 'gold' and b.is_active;
  elsif v_silver > 0 then
    select to_jsonb(b) into v_badge from public.star_badges b
    where b.badge_type = 'silver' and b.is_active;
  elsif v_bronze > 0 then
    select to_jsonb(b) into v_badge from public.star_badges b
    where b.badge_type = 'bronze' and b.is_active;
  end if;

  select coalesce(jsonb_agg(x.item order by x.weighted desc nulls last), '[]'::jsonb)
  into v_best_posts
  from (
    select
      s.weighted_score as weighted,
      jsonb_build_object(
        'average', s.average_rating,
        'rating_count', s.rating_count,
        'weighted', s.weighted_score,
        'post', public.feed_post_json(p.id, v_uid)
      ) as item
    from public.feed_posts p
    join public.star_rating_stats s on s.post_id = p.id
    where p.user_id = p_user_id
      and p.status = 'visible'
      and p.archived_at is null
      and p.profile_hidden_at is null
      and s.rating_count > 0
    order by s.weighted_score desc nulls last, s.rating_count desc
    limit 3
  ) x
  where (x.item -> 'post') is distinct from 'null'::jsonb;

  return jsonb_build_object(
    'hidden', false,
    'gold', v_gold,
    'silver', v_silver,
    'bronze', v_bronze,
    'finalist_count', v_finalist,
    'best_rank', v_best_rank,
    'last_award_at', v_last_award,
    'badge', v_badge,
    'best_posts', v_best_posts
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.star_contest_results(p_contest_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_contest public.star_weekly_contests;
  v_items jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if not coalesce((select enabled from public.star_settings where id = 1), false) then
    return jsonb_build_object('contest', null, 'items', '[]'::jsonb);
  end if;

  if p_contest_id is null then
    select * into v_contest
    from public.star_weekly_contests
    where status = 'finalized'
    order by finalized_at desc
    limit 1;
  else
    select * into v_contest
    from public.star_weekly_contests
    where id = p_contest_id and status = 'finalized';
  end if;

  if v_contest.id is null then
    return jsonb_build_object('contest', null, 'items', '[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(x.item order by x.rank_position), '[]'::jsonb)
  into v_items
  from (
    select
      r.rank_position,
      jsonb_build_object(
        'rank', r.rank_position,
        'final_score', r.final_score,
        'rating_count', r.rating_count,
        'badge_type', case r.rank_position
          when 1 then 'gold'
          when 2 then 'silver'
          when 3 then 'bronze'
          else null
        end,
        'post', public.feed_post_json(r.post_id, v_uid)
      ) as item
    from public.star_weekly_results r
    join public.feed_posts p on p.id = r.post_id
    where r.contest_id = v_contest.id
      and p.status = 'visible'
      and not public.feed_blocked(v_uid, r.user_id)
      and not exists (
        select 1 from public.star_moderation_events e
        where e.post_id = r.post_id
          and e.event_type in ('disqualification', 'manipulation_confirmed')
          and (e.contest_id is null or e.contest_id = v_contest.id)
      )
    order by r.rank_position
    limit v_limit
  ) x
  where (x.item -> 'post') is distinct from 'null'::jsonb;

  return jsonb_build_object(
    'contest', jsonb_build_object(
      'id', v_contest.id,
      'title', v_contest.title,
      'starts_at', v_contest.starts_at,
      'ends_at', v_contest.ends_at,
      'timezone', v_contest.timezone,
      'winners_count', v_contest.winners_count,
      'finalized_at', v_contest.finalized_at
    ),
    'items', v_items
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.star_ensure_weekly_contest()
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_week date := (date_trunc('week', timezone('Europe/Istanbul', now())))::date;
  v_start timestamptz := (date_trunc('week', timezone('Europe/Istanbul', now())))
    at time zone 'Europe/Istanbul';
  v_active uuid;
  v_settings public.star_settings;
  v_id uuid;
begin
  select id into v_active
  from public.star_weekly_contests
  where status = 'active'
  order by starts_at desc
  limit 1;
  if v_active is not null then
    return v_active;
  end if;

  -- Aynı hafta için eşzamanlı okumalar tek yarışma açar.
  perform pg_advisory_xact_lock(hashtext('star_weekly:' || v_week::text)::bigint);

  select id into v_active
  from public.star_weekly_contests
  where status = 'active'
  order by starts_at desc
  limit 1;
  if v_active is not null then
    return v_active;
  end if;

  select * into v_settings from public.star_settings where id = 1;
  if not coalesce(v_settings.enabled, false) then
    return null;
  end if;

  -- Admin bu hafta için taslak/duraklatılmış bir yarışma hazırladıysa
  -- otomatik yarışma açıp onun yerini almayız.
  if exists (
    select 1 from public.star_weekly_contests c where c.starts_at = v_start
  ) then
    return null;
  end if;

  insert into public.star_weekly_contests (
    title, starts_at, ends_at, timezone, status,
    minimum_ratings, minimum_account_age_days, minimum_content_age_hours,
    winners_count, gold_coins, silver_coins, bronze_coins, featured_days,
    first_place_credit_mode, configuration
  )
  values (
    'SIGO STAR · ' || to_char(v_week, 'DD.MM.YYYY'),
    v_start,
    v_start + interval '7 days',
    'Europe/Istanbul',
    'active',
    greatest(coalesce(v_settings.default_min_ratings, 20), 1),
    0,
    0,
    coalesce(v_settings.weekly_winners_count, 3),
    coalesce(v_settings.weekly_gold_coins, 5000),
    coalesce(v_settings.weekly_silver_coins, 2500),
    coalesce(v_settings.weekly_bronze_coins, 1000),
    coalesce(v_settings.weekly_featured_days, 7),
    coalesce(v_settings.first_place_credit_mode, 'auto'),
    jsonb_build_object('auto', true, 'week_start', v_week)
  )
  returning id into v_id;

  return v_id;
exception when unique_violation then
  select id into v_active
  from public.star_weekly_contests
  where status = 'active'
  order by starts_at desc
  limit 1;
  return v_active;
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_update_star_settings(p_patch jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_settings public.star_settings;
  v_before jsonb;
  v_was_enabled boolean;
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
      'default_featured_days',
      'weekly_gold_coins', 'weekly_silver_coins', 'weekly_bronze_coins',
      'weekly_winners_count', 'weekly_featured_days',
      'first_place_credit_mode'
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
  v_was_enabled := coalesce(v_settings.enabled, false);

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
           weekly_gold_coins = coalesce((p_patch ->> 'weekly_gold_coins')::bigint, weekly_gold_coins),
           weekly_silver_coins = coalesce((p_patch ->> 'weekly_silver_coins')::bigint, weekly_silver_coins),
           weekly_bronze_coins = coalesce((p_patch ->> 'weekly_bronze_coins')::bigint, weekly_bronze_coins),
           weekly_winners_count = coalesce((p_patch ->> 'weekly_winners_count')::smallint, weekly_winners_count),
           weekly_featured_days = coalesce((p_patch ->> 'weekly_featured_days')::integer, weekly_featured_days),
           first_place_credit_mode = coalesce(p_patch ->> 'first_place_credit_mode', first_place_credit_mode),
           updated_at = now(),
           updated_by = (select auth.uid())
     where id = 1
    returning * into v_settings;
  exception
    when check_violation
      or invalid_text_representation
      or numeric_value_out_of_range then
    raise exception 'invalid_settings';
  end;

  -- Ana şalter kapatılınca dört STAR giriş noktası da kapanır; yeniden
  -- açılınca hepsi birden açılır. Şalter açıkken bireysel kapatmalar korunur.
  if not v_settings.enabled or not v_was_enabled then
    insert into public.feature_controls (feature_key, enabled, updated_by, updated_at)
    select k, v_settings.enabled, (select auth.uid()), now()
    from unnest(array['discover.star', 'post.star', 'profile.star_section', 'star.screen']) as k
    on conflict (feature_key) do update
      set enabled = excluded.enabled,
          updated_by = excluded.updated_by,
          updated_at = now();
  end if;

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
$function$;

CREATE OR REPLACE FUNCTION public.admin_set_feature_control(p_feature_key text, p_enabled boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_key text := lower(btrim(coalesce(p_feature_key, '')));
  v_before public.feature_controls;
  v_after public.feature_controls;
begin
  perform public.admin_require('features.manage');

  if v_key = ''
     or char_length(v_key) > 80
     or v_key !~ '^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$' then
    raise exception 'invalid_feature_key' using errcode = '22023';
  end if;

  if p_enabled is null then
    raise exception 'invalid_feature_state' using errcode = '22023';
  end if;

  -- SIGO STAR ana şalteri kapalıyken tek tek STAR düğmeleri açılamaz.
  if p_enabled
     and v_key in ('discover.star', 'post.star', 'profile.star_section', 'star.screen')
     and not coalesce((select enabled from public.star_settings where id = 1), false) then
    raise exception 'star_disabled' using errcode = '22023';
  end if;

  select * into v_before
  from public.feature_controls
  where feature_key = v_key
  for update;

  insert into public.feature_controls (feature_key, enabled, updated_by, updated_at)
  values (v_key, p_enabled, (select auth.uid()), now())
  on conflict (feature_key) do update
    set enabled = excluded.enabled,
        updated_by = excluded.updated_by,
        updated_at = now()
  returning * into v_after;

  perform public.admin_log(
    'feature_control.set',
    'feature_control',
    v_key,
    case when v_before.feature_key is null then null
         else jsonb_build_object('enabled', v_before.enabled) end,
    jsonb_build_object('enabled', v_after.enabled),
    null
  );

  return jsonb_build_object(
    'feature_key', v_after.feature_key,
    'enabled', v_after.enabled,
    'updated_at', v_after.updated_at,
    'updated_by', v_after.updated_by
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.admin_create_star_contest(p_title text, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone, p_timezone text DEFAULT 'UTC'::text, p_minimum_ratings integer DEFAULT 20, p_minimum_account_age_days integer DEFAULT 7, p_minimum_content_age_hours integer DEFAULT 0, p_winners_count integer DEFAULT 3, p_gold_coins bigint DEFAULT 0, p_silver_coins bigint DEFAULT 0, p_bronze_coins bigint DEFAULT 0, p_featured_days integer DEFAULT 7, p_configuration jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_contest public.star_weekly_contests;
  v_title text := btrim(coalesce(p_title, ''));
  v_timezone text := coalesce(nullif(btrim(coalesce(p_timezone, '')), ''), 'UTC');
  v_config jsonb := coalesce(p_configuration, '{}'::jsonb);
  v_mode text;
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

  v_mode := coalesce(
    nullif(btrim(coalesce(v_config ->> 'first_place_credit_mode', '')), ''),
    (select first_place_credit_mode from public.star_settings where id = 1),
    'auto'
  );
  if v_mode not in ('auto', 'manual') then
    raise exception 'invalid_credit_mode';
  end if;

  insert into public.star_weekly_contests (
    title, starts_at, ends_at, timezone, status,
    minimum_ratings, minimum_account_age_days, minimum_content_age_hours,
    winners_count, gold_coins, silver_coins, bronze_coins,
    featured_days, first_place_credit_mode, configuration, created_by
  )
  values (
    v_title, p_starts_at, p_ends_at, v_timezone, 'draft',
    p_minimum_ratings, p_minimum_account_age_days, p_minimum_content_age_hours,
    p_winners_count::smallint, p_gold_coins, p_silver_coins, p_bronze_coins,
    p_featured_days, v_mode, v_config, (select auth.uid())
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
$function$;

CREATE OR REPLACE FUNCTION public.admin_update_star_contest(p_contest_id uuid, p_patch jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
  v_mode text;
begin
  perform public.admin_require('star.manage');

  select * into v_contest
  from public.star_weekly_contests
  where id = p_contest_id
  for update;

  if not found then
    raise exception 'contest_not_found';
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
      'featured_days', 'configuration', 'first_place_credit_mode'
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
  if v_contest.status = 'active' then
    -- Aktif yarışmada yalnızca 1. sıra ödül modu değiştirilebilir.
    if exists (
      select 1 from jsonb_object_keys(p_patch) as k(key)
      where k.key <> 'first_place_credit_mode'
    ) then
      raise exception 'contest_locked';
    end if;
  elsif v_contest.status not in ('draft', 'paused') then
    raise exception 'contest_locked';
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
  v_mode := v_contest.first_place_credit_mode;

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
  if p_patch ? 'first_place_credit_mode' then
    v_mode := btrim(coalesce(p_patch ->> 'first_place_credit_mode', ''));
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
  if v_mode is null or v_mode not in ('auto', 'manual') then
    raise exception 'invalid_credit_mode';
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
         first_place_credit_mode = v_mode,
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
$function$;

CREATE OR REPLACE FUNCTION public.admin_list_star_contests(p_status text DEFAULT NULL::text, p_limit integer DEFAULT 20, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
            'first_place_credit_mode', c.first_place_credit_mode,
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
$function$;

CREATE OR REPLACE FUNCTION public.admin_star_contest_get(p_contest_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
    'ranking', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'rank', r.rank_position,
        'post_id', r.post_id,
        'user_id', r.user_id,
        'final_score', r.final_score,
        'rating_count', r.rating_count,
        'rating_sum', r.rating_sum,
        'post', public.star_admin_post_json(r.post_id)
      ) order by r.rank_position), '[]'::jsonb)
      from public.star_contest_rank_rows(v_contest.id) r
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
$function$;

CREATE OR REPLACE FUNCTION public.star_rewards_auto_credit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_mode text;
begin
  -- 1. sıra ödülü manuel moddaysa otomatik yüklenmez; yalnızca admin
  -- admin_distribute_star_rewards ile açıkça dağıttığında yüklenir.
  if new.reward_rank = 1 then
    select coalesce(c.first_place_credit_mode, 'auto')
      into v_mode
      from public.star_weekly_contests c
     where c.id = new.contest_id;
    if coalesce(v_mode, 'auto') = 'manual' then
      return new;
    end if;
  end if;

  -- Yükleme başarısız olursa finalizasyon geri alınmaz; ödül "pending"
  -- kalır ve admin panelinden yeniden denenebilir.
  begin
    perform public.star_credit_reward(new.id);
  exception when others then
    raise warning 'star_reward_credit_failed reward=% error=%', new.id, sqlerrm;
  end;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.star_credit_pending_rewards(p_contest_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_reward record;
  v_credited integer := 0;
  v_coins bigint := 0;
begin
  for v_reward in
    select rw.id, rw.coin_amount
    from public.star_rewards rw
    join public.star_weekly_contests c on c.id = rw.contest_id
    where rw.reward_type = 'coins'
      and rw.status = 'pending'
      and (p_contest_id is null or rw.contest_id = p_contest_id)
      -- 1. sıra manuel modda bekler; yalnızca admin dağıtımı yükler.
      and not (rw.reward_rank = 1 and c.first_place_credit_mode = 'manual')
    order by rw.created_at
    for update of rw skip locked
  loop
    if public.star_credit_reward(v_reward.id) is not null then
      v_credited := v_credited + 1;
      v_coins := v_coins + v_reward.coin_amount;
    end if;
  end loop;

  return jsonb_build_object('credited', v_credited, 'coins', v_coins);
end;
$function$;
