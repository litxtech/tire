begin;

-- ---------------------------------------------------------------------------
-- SIGO STAR — kazanç ödüllerinin (1./2./3. sıra coin) canlı düzenlenebilmesi
--
-- 1) admin_update_star_settings: haftalık coin hediyeleri (altın/gümüş/bronz)
--    değiştiğinde bu hafta otomatik açılmış AKTİF yarışmanın coin ödülleri de
--    anında güncellenir; finalizasyonda kazananlara yeni tutarlar yüklenir.
--    Elle hazırlanmış (auto olmayan) yarışmalara dokunulmaz.
-- 2) admin_update_star_contest: aktif yarışmada da gold_coins / silver_coins /
--    bronze_coins (ve 1. sıra ödül modu) düzenlenebilir; diğer alanlar aktif
--    yarışmada kilitli kalır.
-- ---------------------------------------------------------------------------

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
  v_active public.star_weekly_contests;
  v_active_before jsonb;
  v_gold_changed boolean;
  v_silver_changed boolean;
  v_bronze_changed boolean;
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

  -- Haftalık coin hediyeleri değiştiyse bu hafta otomatik açılmış aktif
  -- yarışmanın coin ödülleri de anında güncellenir; finalizasyonda kazananlara
  -- yeni tutarlar yazılır. Elle hazırlanmış yarışmalara dokunulmaz.
  v_gold_changed := (v_before ->> 'weekly_gold_coins')::bigint
    is distinct from v_settings.weekly_gold_coins;
  v_silver_changed := (v_before ->> 'weekly_silver_coins')::bigint
    is distinct from v_settings.weekly_silver_coins;
  v_bronze_changed := (v_before ->> 'weekly_bronze_coins')::bigint
    is distinct from v_settings.weekly_bronze_coins;

  if v_gold_changed or v_silver_changed or v_bronze_changed then
    for v_active in
      select *
      from public.star_weekly_contests
      where status = 'active'
        and coalesce(configuration ->> 'auto', '') = 'true'
      order by starts_at desc
      for update
    loop
      v_active_before := jsonb_build_object(
        'gold_coins', v_active.gold_coins,
        'silver_coins', v_active.silver_coins,
        'bronze_coins', v_active.bronze_coins
      );

      update public.star_weekly_contests
         set gold_coins = case when v_gold_changed then v_settings.weekly_gold_coins else gold_coins end,
             silver_coins = case when v_silver_changed then v_settings.weekly_silver_coins else silver_coins end,
             bronze_coins = case when v_bronze_changed then v_settings.weekly_bronze_coins else bronze_coins end
       where id = v_active.id
      returning * into v_active;

      perform public.admin_log(
        'star.contest.rewards_sync',
        'star_contest',
        v_active.id::text,
        v_active_before,
        jsonb_build_object(
          'gold_coins', v_active.gold_coins,
          'silver_coins', v_active.silver_coins,
          'bronze_coins', v_active.bronze_coins
        ),
        null
      );
    end loop;
  end if;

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
    -- Aktif yarışmada coin ödülleri (1./2./3. sıra) ve 1. sıra ödül modu
    -- değiştirilebilir; değişen tutarlar finalizasyonda kazananlara yansır.
    if exists (
      select 1 from jsonb_object_keys(p_patch) as k(key)
      where k.key not in ('gold_coins', 'silver_coins', 'bronze_coins', 'first_place_credit_mode')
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

revoke all on function public.admin_update_star_settings(jsonb) from public, anon;
grant execute on function public.admin_update_star_settings(jsonb) to authenticated, service_role;

revoke all on function public.admin_update_star_contest(uuid, jsonb) from public, anon;
grant execute on function public.admin_update_star_contest(uuid, jsonb) to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
