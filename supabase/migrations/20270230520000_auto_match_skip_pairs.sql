-- =============================================================================
-- 20270230520000_auto_match_skip_pairs.sql
--
-- auto_match_start_run: aday havuzuna "skip_pairs" ekler.
--
-- Neden
--   En aktif adaylar sıklıkla birbirleriyle zaten sohbet ediyordur; model
--   (DeepSeek) bunu bilmediği için mevcut sohbeti olan çiftleri öneriyor ve
--   commit "existing_conversation" ile reddediliyordu. Fonksiyon artık havuz
--   içindeki mevcut sohbetli veya engelli erkek-kadın çiftlerini `skip_pairs`
--   olarak döndürür; Worker bu listeyi hem prompt'a koyar hem de öneri/yedek
--   eşleştirmede atlar.
--
-- Dönüş sütunları değişmediği için create or replace yeterlidir; yetkiler
-- (public/anon/authenticated kapalı, service_role açık) korunur.
-- =============================================================================

begin;

create or replace function public.auto_match_start_run(p_force boolean default false)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.auto_match_settings%rowtype;
  v_settings_json jsonb;
  v_rooms_24h integer := 0;
  v_men jsonb := '[]'::jsonb;
  v_women jsonb := '[]'::jsonb;
  v_skip_pairs jsonb := '[]'::jsonb;
begin
  select * into v_settings
  from public.auto_match_settings
  where id
  for update;

  if not found or not v_settings.enabled then
    return jsonb_build_object('ok', false, 'reason', 'disabled');
  end if;

  if not coalesce(p_force, false)
     and v_settings.last_run_at is not null
     and v_settings.last_run_at > now() - make_interval(mins => v_settings.interval_minutes) then
    return jsonb_build_object(
      'ok', false,
      'reason', 'cooldown',
      'next_at', v_settings.last_run_at + make_interval(mins => v_settings.interval_minutes)
    );
  end if;

  select count(*)::int into v_rooms_24h
  from public.auto_match_pairs
  where created_at > now() - interval '24 hours';

  if v_rooms_24h >= v_settings.max_rooms_per_day then
    return jsonb_build_object('ok', false, 'reason', 'daily_limit', 'rooms_24h', v_rooms_24h);
  end if;

  update public.auto_match_settings
  set last_run_at = now(), updated_at = now()
  where id;

  v_settings_json := jsonb_build_object(
    'interval_minutes', v_settings.interval_minutes,
    'pairs_per_run', v_settings.pairs_per_run,
    'pool_size', v_settings.pool_size,
    'active_window_hours', v_settings.active_window_hours,
    'user_cooldown_hours', v_settings.user_cooldown_hours,
    'pair_cooldown_days', v_settings.pair_cooldown_days,
    'max_rooms_per_day', v_settings.max_rooms_per_day
  );

  -- En aktif uygun adaylar: aktivite puanı mesaj, arama, gönderi, hikâye,
  -- canlı yayın ve aktif gün sayısından; tazelik (çevrimiçi/son 1 saat/son 1
  -- gün) ve profil doluluğu ek puan verir. Havuz her iki cinsiyetten en iyi
  -- `pool_size` kişiyi içerir.
  with active_users as (
    select
      p.id,
      p.username,
      p.first_name,
      p.bio,
      p.country_code,
      p.identity_verified,
      public.discovery_gender(p.gender) as side,
      pp.language,
      extract(year from age(current_date, pp.birth_date))::int as age_years,
      up.last_seen_at,
      (up.last_seen_at > now() - interval '2 minutes') as is_online,
      case
        when up.last_seen_at > now() - interval '1 hour' then 'hour'
        when up.last_seen_at > now() - interval '1 day' then 'day'
        else 'week'
      end as last_seen_bucket
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    join public.user_presence up on up.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    where pp.status = 'active'
      and p.discoverable
      and pp.role::text not in ('admin', 'superadmin', 'agency')
      and not exists (
        select 1 from public.admin_members am where am.user_id = p.id
      )
      and not exists (
        select 1 from public.official_accounts oa where oa.user_id = p.id
      )
      and pp.birth_date is not null
      and pp.birth_date <= (current_date - interval '18 years')::date
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and public.discovery_gender(p.gender) in ('male', 'female')
      and up.last_seen_at > now() - make_interval(hours => v_settings.active_window_hours)
      and not exists (
        select 1
        from public.auto_match_pairs amp
        where (amp.man_id = p.id or amp.woman_id = p.id)
          and amp.created_at > now() - make_interval(hours => v_settings.user_cooldown_hours)
      )
  ),
  enriched as (
    select
      au.*,
      coalesce(msg.c, 0) as messages_30d,
      coalesce(cal.c, 0) as calls_30d,
      coalesce(pst.c, 0) as posts_30d,
      coalesce(sto.c, 0) as stories_30d,
      coalesce(liv.c, 0) as lives_30d,
      coalesce(act.c, 0) as active_days_14d
    from active_users au
    left join lateral (
      select count(*)::int as c
      from public.messages m
      where m.sender_id = au.id
        and m.kind <> 'system'
        and m.created_at > now() - interval '30 days'
    ) msg on true
    left join lateral (
      select count(*)::int as c
      from public.calls c
      where c.caller_id = au.id
        and c.created_at > now() - interval '30 days'
    ) cal on true
    left join lateral (
      select count(*)::int as c
      from public.feed_posts f
      where f.user_id = au.id
        and f.status = 'visible'
        and f.archived_at is null
        and f.created_at > now() - interval '30 days'
    ) pst on true
    left join lateral (
      select count(*)::int as c
      from public.stories s
      where s.user_id = au.id
        and s.status <> 'deleted'
        and s.created_at > now() - interval '30 days'
    ) sto on true
    left join lateral (
      select count(*)::int as c
      from public.live_rooms lr
      where lr.host_id = au.id
        and lr.started_at > now() - interval '30 days'
    ) liv on true
    left join lateral (
      select count(*)::int as c
      from public.user_activity_days uad
      where uad.user_id = au.id
        and uad.day > current_date - 14
        and uad.day <= current_date
    ) act on true
  ),
  scored as (
    select
      e.*,
      round((
        least(e.messages_30d, 300) * 1.0
        + least(e.calls_30d, 60) * 4.0
        + least(e.posts_30d, 30) * 3.0
        + least(e.stories_30d, 30) * 2.0
        + least(e.lives_30d, 10) * 5.0
        + least(e.active_days_14d, 14) * 6.0
        + case
            when e.is_online then 30
            when e.last_seen_bucket = 'hour' then 18
            when e.last_seen_bucket = 'day' then 8
            else 0
          end
        + case when e.identity_verified then 6 else 0 end
        + case
            when nullif(btrim(coalesce(e.bio, '')), '') is not null then 4
            else 0
          end
      )::numeric, 2) as activity_score
    from enriched e
  ),
  ranked as (
    select
      s.*,
      row_number() over (
        partition by s.side
        order by
          s.activity_score desc,
          s.last_seen_at desc,
          md5(s.id::text || current_date::text) asc
      ) as rn
    from scored s
  ),
  picked as (
    select * from ranked where rn <= v_settings.pool_size
  )
  select
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pk.id,
        'username', pk.username,
        'first_name', pk.first_name,
        'bio', left(btrim(coalesce(pk.bio, '')), 280),
        'country_code', pk.country_code::text,
        'language', pk.language,
        'age', pk.age_years,
        'identity_verified', pk.identity_verified,
        'activity_score', pk.activity_score,
        'is_online', pk.is_online,
        'last_seen_bucket', pk.last_seen_bucket,
        'stats', jsonb_build_object(
          'messages_30d', pk.messages_30d,
          'calls_30d', pk.calls_30d,
          'posts_30d', pk.posts_30d,
          'stories_30d', pk.stories_30d,
          'lives_30d', pk.lives_30d,
          'active_days_14d', pk.active_days_14d
        )
      ) order by pk.rn)
      from picked pk
      where pk.side = 'male'
    ), '[]'::jsonb),
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pk.id,
        'username', pk.username,
        'first_name', pk.first_name,
        'bio', left(btrim(coalesce(pk.bio, '')), 280),
        'country_code', pk.country_code::text,
        'language', pk.language,
        'age', pk.age_years,
        'identity_verified', pk.identity_verified,
        'activity_score', pk.activity_score,
        'is_online', pk.is_online,
        'last_seen_bucket', pk.last_seen_bucket,
        'stats', jsonb_build_object(
          'messages_30d', pk.messages_30d,
          'calls_30d', pk.calls_30d,
          'posts_30d', pk.posts_30d,
          'stories_30d', pk.stories_30d,
          'lives_30d', pk.lives_30d,
          'active_days_14d', pk.active_days_14d
        )
      ) order by pk.rn)
      from picked pk
      where pk.side = 'female'
    ), '[]'::jsonb),
    coalesce((
      select jsonb_agg(jsonb_build_object('man_id', pm.id, 'woman_id', pw.id))
      from picked pm
      join picked pw on pm.side = 'male' and pw.side = 'female'
      where exists (
          select 1
          from public.conversations c
          where c.pair_key =
            least(pm.id::text, pw.id::text) || ':' || greatest(pm.id::text, pw.id::text)
        )
        or exists (
          select 1
          from public.blocks b
          where (b.blocker_id = pm.id and b.blocked_id = pw.id)
             or (b.blocker_id = pw.id and b.blocked_id = pm.id)
        )
    ), '[]'::jsonb)
  into v_men, v_women, v_skip_pairs;

  if jsonb_array_length(v_men) = 0 or jsonb_array_length(v_women) = 0 then
    return jsonb_build_object(
      'ok', false,
      'reason', 'insufficient_pool',
      'settings', v_settings_json,
      'rooms_24h', v_rooms_24h
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'settings', v_settings_json,
    'rooms_24h', v_rooms_24h,
    'men', v_men,
    'women', v_women,
    'skip_pairs', v_skip_pairs
  );
end;
$$;

revoke all on function public.auto_match_start_run(boolean) from public, anon, authenticated;
grant execute on function public.auto_match_start_run(boolean) to service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270230520000', 'auto_match_skip_pairs')
on conflict (version) do update set name = excluded.name;

select pg_notify('pgrst', 'reload schema');

commit;
