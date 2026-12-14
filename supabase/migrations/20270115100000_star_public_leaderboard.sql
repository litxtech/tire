begin;

-- ---------------------------------------------------------------------------
-- SIGO STAR — herkese açık haftalık sıralama
--
-- Yarışma yönetimi admin panelinden yapılmaya devam eder. Bu migration yalnızca
-- "haftanın STAR listesi" ekranının ihtiyaç duyduğu canlı sıralamayı ve haftalık
-- yarışmanın kendiliğinden açılmasını sağlar. Resmi sonuç/finalizasyon hâlâ
-- star_finalize_contest içinde sunucuda üretilir.
-- ---------------------------------------------------------------------------

-- Otomatik açılan haftalık yarışmanın ödül varsayılanları.
alter table public.star_settings
  add column if not exists weekly_gold_coins bigint not null default 5000
    check (weekly_gold_coins between 0 and 10000000),
  add column if not exists weekly_silver_coins bigint not null default 2500
    check (weekly_silver_coins between 0 and 10000000),
  add column if not exists weekly_bronze_coins bigint not null default 1000
    check (weekly_bronze_coins between 0 and 10000000),
  add column if not exists weekly_winners_count smallint not null default 3
    check (weekly_winners_count between 1 and 10),
  add column if not exists weekly_featured_days integer not null default 7
    check (weekly_featured_days between 0 and 90);

-- ---------------------------------------------------------------------------
-- Haftalık yarışma yoksa aç (İstanbul, Pazartesi 00:00)
-- ---------------------------------------------------------------------------

create or replace function public.star_ensure_weekly_contest()
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
    configuration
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
$$;

revoke all on function public.star_ensure_weekly_contest() from public, anon, authenticated;
grant execute on function public.star_ensure_weekly_contest() to service_role;

-- ---------------------------------------------------------------------------
-- Herkese açık sıralama: yarışma + canlı ilk N + kendi sıram + son kazananlar
-- ---------------------------------------------------------------------------

create or replace function public.star_public_leaderboard(p_limit integer default 50)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_settings public.star_settings;
  v_contest_id uuid;
  v_contest public.star_weekly_contests;
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_entries jsonb := '[]'::jsonb;
  v_me jsonb;
  v_latest public.star_weekly_contests;
  v_winners jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_settings from public.star_settings where id = 1;
  if not coalesce(v_settings.enabled, false) then
    return jsonb_build_object(
      'enabled', false,
      'contest', null,
      'entries', '[]'::jsonb,
      'me', null,
      'latest_contest', null,
      'winners', '[]'::jsonb
    );
  end if;

  -- Süresi dolmuş yarışma açık kaldıysa önce resmî olarak kapatılır; aksi
  -- hâlde yeni haftanın listesi açılmaz ve eski yarışma "canlı" görünürdü.
  perform public.star_maintain();

  v_contest_id := public.star_ensure_weekly_contest();

  if v_contest_id is not null then
    select * into v_contest
    from public.star_weekly_contests
    where id = v_contest_id;

    select
      coalesce(
        jsonb_agg(x.item order by x.rank_position)
          filter (where x.rank_position <= v_limit),
        '[]'::jsonb
      ),
      (jsonb_agg(x.item order by x.rank_position)
        filter (where x.user_id = v_uid)) -> 0
    into v_entries, v_me
    from (
      select
        r.rank_position,
        r.user_id,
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
        ) as item
      from public.star_contest_rank_rows(v_contest_id) r
      join public.profiles pr on pr.id = r.user_id
      where not public.feed_blocked(v_uid, r.user_id)
    ) x;
  end if;

  select * into v_latest
  from public.star_weekly_contests
  where status = 'finalized'
  order by finalized_at desc
  limit 1;

  if v_latest.id is not null then
    select coalesce(
      jsonb_agg(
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
      ),
      '[]'::jsonb
    )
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
    'enabled', true,
    'contest', case when v_contest.id is null then null else jsonb_build_object(
      'id', v_contest.id,
      'title', v_contest.title,
      'starts_at', v_contest.starts_at,
      'ends_at', v_contest.ends_at,
      'timezone', v_contest.timezone,
      'status', v_contest.status,
      'minimum_ratings', v_contest.minimum_ratings,
      'minimum_account_age_days', v_contest.minimum_account_age_days,
      'minimum_content_age_hours', v_contest.minimum_content_age_hours,
      'winners_count', v_contest.winners_count,
      'gold_coins', v_contest.gold_coins,
      'silver_coins', v_contest.silver_coins,
      'bronze_coins', v_contest.bronze_coins,
      'featured_days', v_contest.featured_days,
      'finalized_at', v_contest.finalized_at
    ) end,
    'entries', v_entries,
    'me', v_me,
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
    'winners', v_winners
  );
end;
$$;

revoke all on function public.star_public_leaderboard(integer) from public, anon;
grant execute on function public.star_public_leaderboard(integer) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Hafta sonu işi: süresi dolanı kapat, yeni haftayı aç.
-- ---------------------------------------------------------------------------

create or replace function public.star_run_jobs()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_maintain jsonb;
  v_contest uuid;
begin
  v_maintain := public.star_maintain();
  v_contest := public.star_ensure_weekly_contest();
  return jsonb_build_object(
    'maintain', v_maintain,
    'weekly_contest', v_contest
  );
end;
$$;

revoke all on function public.star_run_jobs() from public, anon, authenticated;
grant execute on function public.star_run_jobs() to service_role;

notify pgrst, 'reload schema';

commit;
