begin;

-- ---------------------------------------------------------------------------
-- SIGO STAR — çekirdek fonksiyonlar (2/3)
--
-- Oylama, toplu istatistik, haftalık sıralama, finalizasyon, öne çıkarma ve
-- profil özeti. Tüm resmi hesaplar burada, sunucuda yapılır; istemci yalnızca
-- görüntüler. Ödül dağıtımı yönetim migration'ındadır.
-- ---------------------------------------------------------------------------

-- Enum değeri önceki migration'da commit edildi; kısıt burada güncellenir.
alter table public.coin_ledger drop constraint coin_ledger_relation;
alter table public.coin_ledger add constraint coin_ledger_relation check (
  payment_id is not null
  or call_charge_id is not null
  or task_reward_id is not null
  or frame_id is not null
  or entry_type = 'admin_adjustment'
  or entry_type = 'frame_purchase'
  or entry_type = 'star_reward'
);

-- Haftalık pencere taraması için: yarışma sıralaması yalnızca geçerli oyları
-- tarih aralığında okur; post bazlı kısmi indeks bu taramayı karşılamaz.
create index if not exists star_ratings_valid_updated_idx
  on public.star_ratings (updated_at)
  where status = 'valid';

-- ---------------------------------------------------------------------------
-- Toplu istatistik
-- ---------------------------------------------------------------------------

create or replace function public.star_refresh_stats(p_post_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
  v_sum integer;
  v_avg numeric(4,3);
  v_weighted numeric(6,4);
  v_m integer := 20;
  v_fallback numeric(4,3) := 3.000;
  v_other_count bigint := 0;
  v_other_sum bigint := 0;
  v_c numeric(6,4);
begin
  if p_post_id is null then
    return;
  end if;

  -- Gönderi silinmişse istatistik satırı da kalmaz.
  if not exists (select 1 from public.feed_posts where id = p_post_id) then
    delete from public.star_rating_stats where post_id = p_post_id;
    return;
  end if;

  -- Aynı gönderi için eşzamanlı oylar tek sıraya girer.
  perform pg_advisory_xact_lock(hashtextextended('star:stats:' || p_post_id::text, 0));

  select coalesce(bayesian_m, 20), coalesce(platform_average_fallback, 3.000)
    into v_m, v_fallback
  from public.star_settings
  where id = 1;

  -- Ayar satırı teoride tekildir; yoksa güvenli varsayılanlarla devam et.
  v_m := coalesce(v_m, 20);
  v_fallback := coalesce(v_fallback, 3.000);

  select count(*)::int, coalesce(sum(rating), 0)::int
    into v_count, v_sum
  from public.star_ratings
  where post_id = p_post_id
    and status = 'valid';

  select coalesce(sum(s.rating_count), 0), coalesce(sum(s.rating_sum), 0)
    into v_other_count, v_other_sum
  from public.star_rating_stats s
  where s.post_id <> p_post_id;

  -- Platform ortalaması C: geçerli tüm oyların ortalaması.
  if (v_other_count + v_count) > 0 then
    v_c := round(
      (v_other_sum + v_sum)::numeric / (v_other_count + v_count),
      4
    );
  else
    v_c := v_fallback;
  end if;

  if v_count > 0 then
    v_avg := round(v_sum::numeric / v_count, 3);
    v_weighted := round(
      (v_count::numeric / (v_count + v_m)) * v_avg
      + (v_m::numeric / (v_count + v_m)) * v_c,
      4
    );
  else
    v_avg := null;
    v_weighted := null;
  end if;

  insert into public.star_rating_stats (
    post_id, rating_count, rating_sum, average_rating, weighted_score, updated_at
  )
  values (p_post_id, v_count, v_sum, v_avg, v_weighted, now())
  on conflict (post_id) do update
    set rating_count = excluded.rating_count,
        rating_sum = excluded.rating_sum,
        average_rating = excluded.average_rating,
        weighted_score = excluded.weighted_score,
        updated_at = now();
end;
$$;

revoke all on function public.star_refresh_stats(uuid) from public, anon, authenticated;
grant execute on function public.star_refresh_stats(uuid) to service_role;

create or replace function public.star_ratings_after_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    perform public.star_refresh_stats(old.post_id);
    return old;
  end if;

  if tg_op = 'UPDATE' and new.post_id is distinct from old.post_id then
    perform public.star_refresh_stats(old.post_id);
  end if;

  perform public.star_refresh_stats(new.post_id);
  return new;
end;
$$;

revoke all on function public.star_ratings_after_change() from public, anon, authenticated;

drop trigger if exists star_ratings_refresh_stats on public.star_ratings;
create trigger star_ratings_refresh_stats
after insert or delete or update of rating, status, post_id on public.star_ratings
for each row execute function public.star_ratings_after_change();

-- ---------------------------------------------------------------------------
-- Oylama ve gönderi özeti
-- ---------------------------------------------------------------------------

-- Volatile: star_submit_rating aynı çağrıda yazdıktan sonra özeti okur;
-- stable bir fonksiyon yeni satırı görmeyebilir.
create or replace function public.star_post_summary(p_post_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_settings public.star_settings;
  v_post public.feed_posts;
  v_row public.star_ratings;
  v_has_rating boolean := false;
  v_viewer_created timestamptz;
  v_can_rate boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_settings from public.star_settings where id = 1;
  select * into v_post from public.feed_posts where id = p_post_id;
  if not found or v_post.status in ('removed', 'deleted') then
    raise exception 'post_not_found';
  end if;
  if v_post.status = 'under_review' and v_post.user_id <> v_uid then
    raise exception 'post_not_found';
  end if;
  if v_post.user_id <> v_uid and public.feed_blocked(v_uid, v_post.user_id) then
    raise exception 'post_not_found';
  end if;

  select * into v_row
  from public.star_ratings
  where post_id = p_post_id and user_id = v_uid;
  v_has_rating := found;

  select created_at into v_viewer_created from public.profiles where id = v_uid;

  v_can_rate := coalesce(v_settings.enabled, false)
    and v_post.status = 'visible'
    and v_post.user_id <> v_uid
    and not public.feed_blocked(v_uid, v_post.user_id)
    and (not v_has_rating or v_row.status = 'valid')
    and v_viewer_created is not null
    and v_viewer_created <= now() - make_interval(hours => v_settings.min_rater_account_age_hours);

  return jsonb_build_object(
    'post_id', p_post_id,
    'enabled', coalesce(v_settings.enabled, false),
    'rating_count', coalesce((
      select rating_count from public.star_rating_stats where post_id = p_post_id
    ), 0),
    'average', (
      select average_rating from public.star_rating_stats where post_id = p_post_id
    ),
    'weighted', (
      select weighted_score from public.star_rating_stats where post_id = p_post_id
    ),
    'my_rating', case when v_has_rating and v_row.status = 'valid' then v_row.rating else null end,
    'my_rating_status', case when v_has_rating then v_row.status::text else null end,
    'my_rating_id', case when v_has_rating then v_row.id else null end,
    'can_rate', v_can_rate
  );
end;
$$;

revoke all on function public.star_post_summary(uuid) from public, anon;
grant execute on function public.star_post_summary(uuid) to authenticated, service_role;

create or replace function public.star_submit_rating(p_post_id uuid, p_rating integer)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_settings public.star_settings;
  v_post public.feed_posts;
  v_viewer_created timestamptz;
  v_existing public.star_ratings;
  v_minute integer := 0;
  v_hour integer := 0;
  v_recent integer := 0;
begin
  select * into v_settings from public.star_settings where id = 1;
  if not coalesce(v_settings.enabled, false) then
    raise exception 'star_disabled';
  end if;
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'invalid_rating';
  end if;

  select * into v_post from public.feed_posts where id = p_post_id;
  if not found or v_post.status <> 'visible' then
    raise exception 'post_not_found';
  end if;
  if v_post.user_id = v_uid then
    raise exception 'cannot_rate_self';
  end if;
  if public.feed_blocked(v_uid, v_post.user_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select created_at into v_viewer_created from public.profiles where id = v_uid;
  if v_viewer_created is not null
     and v_viewer_created > now() - make_interval(hours => v_settings.min_rater_account_age_hours) then
    raise exception 'account_too_new';
  end if;

  select * into v_existing
  from public.star_ratings
  where post_id = p_post_id and user_id = v_uid
  for update;

  if found and v_existing.status = 'invalid' then
    raise exception 'rating_invalidated' using errcode = '42501';
  end if;

  -- Hız sınırı yalnızca yeni oy satırı için; güncelleme yeni satır açmaz.
  if not found then
    select count(*)::int into v_minute
    from public.star_ratings
    where user_id = v_uid and created_at > now() - interval '1 minute';
    if v_minute >= v_settings.rating_max_per_minute then
      raise exception 'rate_limited';
    end if;

    select count(*)::int into v_hour
    from public.star_ratings
    where user_id = v_uid and created_at > now() - interval '1 hour';
    if v_hour >= v_settings.rating_max_per_hour then
      raise exception 'rate_limited';
    end if;
  end if;

  insert into public.star_ratings (
    post_id, user_id, rating, status, created_at, updated_at
  )
  values (p_post_id, v_uid, p_rating, 'valid', now(), now())
  on conflict (post_id, user_id) do update
    set rating = excluded.rating,
        status = 'valid',
        invalid_reason = null,
        updated_at = now();

  -- Yoğunluk yalnızca inceleme sinyalidir; otomatik ceza uygulanmaz.
  select count(*)::int into v_recent
  from public.star_ratings
  where post_id = p_post_id
    and status = 'valid'
    and updated_at > now() - make_interval(mins => v_settings.cluster_window_minutes);

  if v_recent >= v_settings.cluster_min_count then
    insert into public.star_moderation_events (
      post_id, event_type, severity, reason, details
    )
    select
      p_post_id,
      'rating_burst',
      'warn',
      'Kısa sürede yoğun oy',
      jsonb_build_object(
        'count', v_recent,
        'window_minutes', v_settings.cluster_window_minutes
      )
    where not exists (
      select 1 from public.star_moderation_events e
      where e.post_id = p_post_id
        and e.event_type = 'rating_burst'
        and e.created_at > now() - interval '24 hours'
    );
  end if;

  return public.star_post_summary(p_post_id);
end;
$$;

revoke all on function public.star_submit_rating(uuid, integer) from public, anon;
grant execute on function public.star_submit_rating(uuid, integer) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Haftalık sıralama
--
-- Sıralama yalnızca yarışma penceresinde oluşan/güncellenen oyları sayar.
-- Ağırlıklı skor: S = (v/(v+m))·R + (m/(v+m))·C
-- ---------------------------------------------------------------------------

create or replace function public.star_contest_rank_rows(p_contest_id uuid)
returns table (
  post_id uuid,
  user_id uuid,
  rating_count integer,
  rating_sum integer,
  final_score numeric,
  rank_position integer
)
language sql
security definer
set search_path = public, pg_temp
as $$
  with c as (
    select * from public.star_weekly_contests where id = p_contest_id
  ),
  settings as (
    select
      coalesce(bayesian_m, 20) as m,
      coalesce(platform_average_fallback, 3.000) as fallback
    from public.star_settings
    where id = 1
  ),
  window_ratings as (
    select r.post_id, r.user_id, r.rating::numeric as rating
    from public.star_ratings r
    join public.feed_posts p on p.id = r.post_id
    join c on true
    join public.profiles_private rpp
      on rpp.user_id = r.user_id and rpp.status = 'active'
    where r.status = 'valid'
      and r.updated_at >= c.starts_at
      and r.updated_at <= c.ends_at
      and not public.feed_blocked(p.user_id, r.user_id)
  ),
  platform as (
    select coalesce(
      sum(rating) / nullif(count(*), 0),
      (select fallback from settings)
    ) as c_avg
    from window_ratings
  ),
  aggregated as (
    select post_id, count(*)::int as cnt, sum(rating)::int as sm
    from window_ratings
    group by post_id
  ),
  eligible as (
    select
      p.id as post_id,
      p.user_id,
      a.cnt,
      a.sm,
      round(
        (a.cnt::numeric / (a.cnt + s.m)) * (a.sm::numeric / a.cnt)
        + (s.m::numeric / (a.cnt + s.m)) * pl.c_avg,
        4
      ) as final_score,
      p.created_at
    from aggregated a
    join public.feed_posts p on p.id = a.post_id
    join public.profiles pr on pr.id = p.user_id
    join public.profiles_private pp
      on pp.user_id = p.user_id and pp.status = 'active'
    join c on true
    cross join settings s
    cross join platform pl
    where p.status = 'visible'
      and a.cnt >= c.minimum_ratings
      and p.created_at <= c.ends_at - make_interval(hours => c.minimum_content_age_hours)
      and pr.created_at <= c.ends_at - make_interval(days => c.minimum_account_age_days)
      and not exists (
        select 1 from public.star_moderation_events e
        where e.post_id = p.id
          and e.event_type in ('disqualification', 'manipulation_confirmed')
          and (e.contest_id is null or e.contest_id = c.id)
      )
  )
  select
    e.post_id,
    e.user_id,
    e.cnt,
    e.sm,
    e.final_score,
    (row_number() over (
      order by e.final_score desc, e.cnt desc, e.created_at asc, e.post_id asc
    ))::int as rank_position
  from eligible e
  order by rank_position;
$$;

revoke all on function public.star_contest_rank_rows(uuid) from public, anon, authenticated;
grant execute on function public.star_contest_rank_rows(uuid) to service_role;

create or replace function public.star_finalize_contest(p_contest_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_contest public.star_weekly_contests;
  v_ends timestamptz;
  v_result record;
  v_coins bigint;
  v_placement public.star_placement_type;
  v_badge_id uuid;
  v_inserted integer := 0;
  v_results integer := 0;
  v_coin_rewards integer := 0;
  v_badge_rewards integer := 0;
  v_featured integer := 0;
  v_feature_rewards integer := 0;
begin
  select * into v_contest
  from public.star_weekly_contests
  where id = p_contest_id
  for update;

  if not found then
    raise exception 'contest_not_found';
  end if;
  if v_contest.status not in ('active', 'paused') then
    return jsonb_build_object(
      'finalized', false,
      'status', v_contest.status
    );
  end if;

  v_ends := least(v_contest.ends_at, now());

  update public.star_weekly_contests
     set ends_at = v_ends,
         status = 'finalized',
         finalized_at = now()
   where id = p_contest_id;

  insert into public.star_weekly_results (
    contest_id, post_id, user_id, rank_position,
    final_score, rating_count, rating_sum, finalized_at
  )
  select
    p_contest_id,
    r.post_id,
    r.user_id,
    r.rank_position,
    r.final_score,
    r.rating_count,
    r.rating_sum,
    now()
  from public.star_contest_rank_rows(p_contest_id) r
  where r.rank_position <= v_contest.winners_count
  on conflict (contest_id, post_id) do nothing;
  get diagnostics v_results = row_count;

  for v_result in
    select * from public.star_weekly_results
    where contest_id = p_contest_id
    order by rank_position
  loop
    -- Madalya kaydı: coin defterine yazılmaz, finalizasyonda verilir.
    if v_result.rank_position <= 3 then
      select id into v_badge_id
      from public.star_badges
      where badge_type = case v_result.rank_position
        when 1 then 'gold'::public.star_badge_type
        when 2 then 'silver'::public.star_badge_type
        else 'bronze'::public.star_badge_type
      end;

      insert into public.star_rewards (
        contest_id, post_id, user_id, reward_type, reward_rank,
        coin_amount, badge_id, status, idempotency_key, distributed_at
      )
      values (
        p_contest_id, v_result.post_id, v_result.user_id, 'badge',
        v_result.rank_position, 0, v_badge_id, 'distributed',
        'star:' || p_contest_id::text || ':' || v_result.post_id::text || ':badge',
        now()
      )
      on conflict do nothing;
      get diagnostics v_inserted = row_count;
      v_badge_rewards := v_badge_rewards + v_inserted;
    end if;

    v_coins := case v_result.rank_position
      when 1 then v_contest.gold_coins
      when 2 then v_contest.silver_coins
      when 3 then v_contest.bronze_coins
      else 0
    end;

    if v_coins > 0 then
      insert into public.star_rewards (
        contest_id, post_id, user_id, reward_type, reward_rank,
        coin_amount, status, idempotency_key
      )
      values (
        p_contest_id, v_result.post_id, v_result.user_id, 'coins',
        v_result.rank_position, v_coins, 'pending',
        'star:' || p_contest_id::text || ':' || v_result.post_id::text || ':coins'
      )
      on conflict do nothing;
      get diagnostics v_inserted = row_count;
      v_coin_rewards := v_coin_rewards + v_inserted;
    end if;

    if v_contest.featured_days > 0 then
      v_placement := case v_result.rank_position
        when 1 then 'gold'::public.star_placement_type
        when 2 then 'silver'::public.star_placement_type
        when 3 then 'bronze'::public.star_placement_type
        else 'top_rated'::public.star_placement_type
      end;

      insert into public.star_featured_posts (
        post_id, contest_id, placement_type, status, starts_at, ends_at, created_by
      )
      select
        v_result.post_id, p_contest_id, v_placement, 'active',
        now(), now() + make_interval(days => v_contest.featured_days),
        v_contest.created_by
      where not exists (
        select 1 from public.star_featured_posts fp
        where fp.post_id = v_result.post_id
          and fp.placement_type = v_placement
          and fp.status = 'active'
      );
      get diagnostics v_inserted = row_count;
      v_featured := v_featured + v_inserted;

      -- Öne çıkarma kaydı denetim/rozet paneli için ayrı satırdır.
      insert into public.star_rewards (
        contest_id, post_id, user_id, reward_type, reward_rank,
        coin_amount, status, idempotency_key, distributed_at
      )
      values (
        p_contest_id, v_result.post_id, v_result.user_id, 'featured',
        v_result.rank_position, 0, 'distributed',
        'star:' || p_contest_id::text || ':' || v_result.post_id::text || ':featured',
        now()
      )
      on conflict do nothing;
      get diagnostics v_inserted = row_count;
      v_feature_rewards := v_feature_rewards + v_inserted;
    end if;
  end loop;

  return jsonb_build_object(
    'finalized', true,
    'contest_id', p_contest_id,
    'results', v_results,
    'coin_rewards', v_coin_rewards,
    'badge_rewards', v_badge_rewards,
    'featured', v_featured,
    'featured_rewards', v_feature_rewards
  );
end;
$$;

revoke all on function public.star_finalize_contest(uuid) from public, anon, authenticated;
grant execute on function public.star_finalize_contest(uuid) to service_role;

create or replace function public.star_maintain()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_contest record;
  v_finalized integer := 0;
  v_expired integer := 0;
begin
  for v_contest in
    select id
    from public.star_weekly_contests
    where status = 'active' and ends_at <= now()
    order by ends_at
    for update skip locked
  loop
    perform public.star_finalize_contest(v_contest.id);
    v_finalized := v_finalized + 1;
  end loop;

  update public.star_featured_posts
     set status = 'expired'
   where status = 'active' and ends_at <= now();
  get diagnostics v_expired = row_count;

  return jsonb_build_object(
    'finalized_contests', v_finalized,
    'expired_featured', v_expired
  );
end;
$$;

revoke all on function public.star_maintain() from public, anon;
grant execute on function public.star_maintain() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Genel okuma RPC'leri
-- ---------------------------------------------------------------------------

create or replace function public.star_current()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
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
$$;

revoke all on function public.star_current() from public, anon;
grant execute on function public.star_current() to authenticated, service_role;

create or replace function public.star_contest_results(
  p_contest_id uuid default null,
  p_limit integer default 20
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_contest public.star_weekly_contests;
  v_items jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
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
$$;

revoke all on function public.star_contest_results(uuid, integer) from public, anon;
grant execute on function public.star_contest_results(uuid, integer) to authenticated, service_role;

create or replace function public.feed_star_featured(
  p_section text default null,
  p_limit integer default 12
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := least(greatest(coalesce(p_limit, 12), 1), 30);
  v_section text := nullif(btrim(coalesce(p_section, '')), '');
  v_settings public.star_settings;
  v_items jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_section is not null
     and v_section not in ('weekly_winners', 'gold', 'silver', 'bronze', 'top_rated') then
    raise exception 'invalid_section';
  end if;

  -- Süresi dolan yarışmaları kapat, süresi dolan yerleşimleri kaldır.
  perform public.star_maintain();
  select * into v_settings from public.star_settings where id = 1;
  if not coalesce(v_settings.enabled, false) then
    return '[]'::jsonb;
  end if;

  with static_placements as (
    select
      fp.post_id,
      fp.placement_type,
      fp.starts_at,
      fp.ends_at,
      fp.contest_id,
      case fp.placement_type
        when 'gold' then 1
        when 'silver' then 2
        when 'bronze' then 3
        when 'top_rated' then 4
        else 5
      end as priority
    from public.star_featured_posts fp
    join public.feed_posts p on p.id = fp.post_id
    join public.profiles_private pp
      on pp.user_id = p.user_id and pp.status = 'active'
    where fp.status = 'active'
      and fp.ends_at > now()
      and p.status = 'visible'
      and not public.feed_blocked(p.user_id, v_uid)
      and (
        v_section is null
        or (v_section = 'weekly_winners'
            and fp.placement_type in ('gold', 'silver', 'bronze'))
        or fp.placement_type::text = v_section
      )
      and not exists (
        select 1 from public.star_moderation_events e
        where e.post_id = p.id
          and e.event_type in ('disqualification', 'manipulation_confirmed')
          and (e.contest_id is null or e.contest_id = fp.contest_id)
      )
  ),
  ranked_static as (
    select distinct on (post_id)
      post_id, placement_type, starts_at, ends_at, contest_id, priority
    from static_placements
    order by post_id, priority, starts_at desc
  ),
  dynamic_top as (
    select
      p.id as post_id,
      'top_rated'::public.star_placement_type as placement_type,
      s.updated_at as starts_at,
      null::timestamptz as ends_at,
      null::uuid as contest_id,
      4 as priority
    from public.star_rating_stats s
    join public.feed_posts p on p.id = s.post_id
    join public.profiles_private pp
      on pp.user_id = p.user_id and pp.status = 'active'
    where (v_section is null or v_section = 'top_rated')
      and s.rating_count >= greatest(1, coalesce(v_settings.top_rated_min_ratings, 5))
      and p.status = 'visible'
      and not public.feed_blocked(p.user_id, v_uid)
      and not exists (select 1 from ranked_static r where r.post_id = s.post_id)
      and not exists (
        select 1 from public.star_moderation_events e
        where e.post_id = p.id
          and e.event_type in ('disqualification', 'manipulation_confirmed')
      )
    order by s.weighted_score desc nulls last, s.rating_count desc, s.post_id
    limit v_limit
  ),
  combined as (
    select * from ranked_static
    union all
    select * from dynamic_top
  ),
  page as (
    select *
    from combined
    order by priority asc, starts_at desc
    limit v_limit
  )
  select coalesce(jsonb_agg(x.item order by x.priority, x.starts_at desc), '[]'::jsonb)
  into v_items
  from (
    select
      page.priority,
      page.starts_at,
      jsonb_build_object(
        'placement_type', page.placement_type,
        'starts_at', page.starts_at,
        'ends_at', page.ends_at,
        'contest_id', page.contest_id,
        'post', public.feed_post_json(page.post_id, v_uid)
      ) as item
    from page
  ) x
  where (x.item -> 'post') is distinct from 'null'::jsonb;

  return v_items;
end;
$$;

revoke all on function public.feed_star_featured(text, integer) from public, anon;
grant execute on function public.feed_star_featured(text, integer) to authenticated, service_role;

create or replace function public.star_profile_summary(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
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
$$;

revoke all on function public.star_profile_summary(uuid) from public, anon;
grant execute on function public.star_profile_summary(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Akış payload'ı: STAR alanları tek sorguda gelir; kart başına RPC yok.
-- Canlı tanım (block_enforcement) temel alınmıştır.
-- ---------------------------------------------------------------------------

create or replace function public.feed_post_json(p_post_id uuid, p_viewer uuid)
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
    'report_count', p.report_count,
    'created_at', p.created_at,
    'like_count', (select count(*) from public.feed_likes l where l.post_id = p.id),
    'comment_count', (select count(*) from public.feed_comments c where c.post_id = p.id),
    'liked_by_me', coalesce((
      select exists (
        select 1 from public.feed_likes l
        where l.post_id = p.id and l.user_id = p_viewer
      )
    ), false),
    'is_owner', p.user_id = p_viewer,
    'removal_reason', p.removal_reason,
    'star_rating_count', coalesce(s.rating_count, 0),
    'star_average', s.average_rating,
    'star_weighted', s.weighted_score,
    'star_my_rating', (
      select r.rating
      from public.star_ratings r
      where r.post_id = p.id
        and r.user_id = p_viewer
        and r.status = 'valid'
      limit 1
    ),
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
  where p.id = p_post_id
    -- Engelli çiftlerde gönderi nesnesi hiç üretilmez.
    and not public.feed_blocked(p.user_id, p_viewer);
$$;

revoke all on function public.feed_post_json(uuid, uuid) from public, anon;
grant execute on function public.feed_post_json(uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Worker/cron giriş noktası
-- ---------------------------------------------------------------------------

create or replace function public.star_run_jobs()
returns jsonb
language sql
security definer
set search_path = public, pg_temp
as $$
  select public.star_maintain();
$$;

revoke all on function public.star_run_jobs() from public, anon, authenticated;
grant execute on function public.star_run_jobs() to service_role;

notify pgrst, 'reload schema';

commit;
