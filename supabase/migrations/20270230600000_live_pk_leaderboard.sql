-- =============================================================================
-- 20270230600000_live_pk_leaderboard.sql
--
-- 1) PK galibiyet sıralaması: biten maçların kazananları yayıncı bazında
--    toplanır (galibiyet sayısı, kazanılan hediye puanı, son galibiyet).
--    Sıralama önce galibiyete, eşitlikte kazanılan puana bakar. Askıya alınmış
--    hesaplar listede görünmez. İstek sahibinin kendi sırası `me` alanında
--    ilk N dışında da döner.
-- 2) build_live_pk_battle paketine iki yayıncının doğrulama işareti eklenir;
--    PK kartı isim yanında onay rozetini gösterebilsin.
-- =============================================================================

create index if not exists live_pk_battles_winner_idx
  on public.live_pk_battles (winner_host_id, ended_at desc)
  where status = 'ended' and winner_host_id is not null;

create or replace function public.build_live_pk_battle(p_battle_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'v', 1,
    'battle_id', b.id,
    'status', b.status,
    'initiated_by', b.initiated_by,
    'room_a', b.room_a,
    'room_b', b.room_b,
    'host_a', b.host_a,
    'host_a_name', public.live_display_name(b.host_a),
    'host_a_avatar', (select p.avatar_url from public.profiles p where p.id = b.host_a),
    'host_a_verified', coalesce(
      (select p.identity_verified from public.profiles p where p.id = b.host_a), false
    ),
    'host_b', b.host_b,
    'host_b_name', public.live_display_name(b.host_b),
    'host_b_avatar', (select p.avatar_url from public.profiles p where p.id = b.host_b),
    'host_b_verified', coalesce(
      (select p.identity_verified from public.profiles p where p.id = b.host_b), false
    ),
    'viewer_count_a', coalesce(
      (select lr.viewer_count from public.live_rooms lr where lr.id = b.room_a), 0
    ),
    'viewer_count_b', coalesce(
      (select lr.viewer_count from public.live_rooms lr where lr.id = b.room_b), 0
    ),
    'score_a', b.score_a,
    'score_b', b.score_b,
    'winner_host_id', b.winner_host_id,
    'end_reason', b.end_reason,
    'created_at', b.created_at,
    'expires_at', b.expires_at,
    'started_at', b.started_at,
    'ends_at', b.ends_at,
    'ended_at', b.ended_at
  )
  from public.live_pk_battles b
  where b.id = p_battle_id;
$$;

create or replace function public.get_live_pk_leaderboard(p_limit integer default 20)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 20), 50));
  v_uid uuid := (select auth.uid());
  v_entries jsonb;
  v_me jsonb;
  v_hosts integer;
  v_battles integer;
begin
  with winners as (
    select
      b.winner_host_id as user_id,
      count(*)::int as wins,
      coalesce(
        sum(case when b.winner_host_id = b.host_a then b.score_a else b.score_b end),
        0
      )::bigint as coins,
      max(coalesce(b.ended_at, b.decided_at)) as last_win_at
    from public.live_pk_battles b
    join public.profiles_private pp
      on pp.user_id = b.winner_host_id
     and pp.status = 'active'
    where b.status = 'ended'
      and b.winner_host_id is not null
    group by b.winner_host_id
  ),
  ranked as (
    select
      w.*,
      row_number() over (
        order by w.wins desc, w.coins desc, w.last_win_at asc nulls last, w.user_id asc
      ) as rn
    from winners w
  )
  select
    (select count(*)::int from ranked),
    (select coalesce(sum(wins), 0)::int from ranked),
    coalesce(
      (
        select jsonb_agg(limited.entry order by limited.rank_no)
        from (
          select
            r.rn as rank_no,
            jsonb_build_object(
              'rank', r.rn::int,
              'user_id', r.user_id,
              'display_name', coalesce(public.live_display_name(r.user_id), 'SIGO'),
              'avatar_url', p.avatar_url,
              'verified', coalesce(p.identity_verified, false),
              'wins', r.wins,
              'coins', r.coins,
              'last_win_at', r.last_win_at
            ) as entry
          from ranked r
          left join public.profiles p on p.id = r.user_id
          where r.rn <= v_limit
        ) limited
      ),
      '[]'::jsonb
    ),
    (
      select jsonb_build_object(
        'rank', r.rn::int,
        'user_id', r.user_id,
        'display_name', coalesce(public.live_display_name(r.user_id), 'SIGO'),
        'avatar_url', p.avatar_url,
        'verified', coalesce(p.identity_verified, false),
        'wins', r.wins,
        'coins', r.coins,
        'last_win_at', r.last_win_at
      )
      from ranked r
      left join public.profiles p on p.id = r.user_id
      where v_uid is not null
        and r.user_id = v_uid
    )
  into v_hosts, v_battles, v_entries, v_me;

  return jsonb_build_object(
    'v', 1,
    'total_hosts', coalesce(v_hosts, 0),
    'total_battles', coalesce(v_battles, 0),
    'entries', v_entries,
    'me', v_me
  );
end;
$$;

revoke all on function public.get_live_pk_leaderboard(integer) from public, anon;
grant execute on function public.get_live_pk_leaderboard(integer) to authenticated, service_role;
