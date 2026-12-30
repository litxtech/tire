-- ---------------------------------------------------------------------------
-- SIGO Canlı Yayın — PK davet tercihi, izleyici listesi ve davet kartı verisi
--
-- 1) profiles_private.allow_live_pk: yayıncı PK daveti almak istemiyorsa
--    yayın ayarlarından kapatır; invite_live_pk hedefi kapalıysa 'pk_disabled'
--    yükseltir (istemci bunu anlaşılır mesaja çevirir).
-- 2) build_live_pk_battle: iki odanın anlık izleyici sayısı da pakete eklenir;
--    davet onay kartı "avatar, ad, izleyici sayısı" ile çizilir.
-- 3) list_live_viewers: live_viewers dışarıya tamamen kapalı olduğundan
--    izleyici listesi yalnızca bu definer RPC ile, varlık penceresi içindeki
--    satırlardan okunur. Engel ilişkileri iki yönde de süzülür.
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- 1) PK davet tercihi (varsayılan: açık)
-- ---------------------------------------------------------------------------

alter table public.profiles_private
  add column if not exists allow_live_pk boolean not null default true;

grant select (allow_live_pk) on public.profiles_private to authenticated;
grant update (allow_live_pk) on public.profiles_private to authenticated;

-- ---------------------------------------------------------------------------
-- 2) PK paketine izleyici sayıları
-- ---------------------------------------------------------------------------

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
    'host_b', b.host_b,
    'host_b_name', public.live_display_name(b.host_b),
    'host_b_avatar', (select p.avatar_url from public.profiles p where p.id = b.host_b),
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

revoke all on function public.build_live_pk_battle(uuid) from public, anon;

-- ---------------------------------------------------------------------------
-- 3) Davet: hedef PK davetlerini kapattıysa satır hiç açılmaz.
--    Gövde, ortak yayın (20270230080200) sürümü üzerine kuruludur; o
--    sürümdeki cobroadcast kilit kontrolleri aynen korunur.
-- ---------------------------------------------------------------------------

create or replace function public.invite_live_pk(
  p_live_id uuid,
  p_target_host_id uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_live public.live_rooms;
  v_target public.live_rooms;
  v_battle public.live_pk_battles;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_target_host_id is null or p_target_host_id = v_uid then
    raise exception 'self_invite';
  end if;

  select * into v_live from public.live_rooms where id = p_live_id for update;
  if not found then
    raise exception 'live_not_found';
  end if;
  if v_live.host_id <> v_uid then
    raise exception 'not_live_host';
  end if;
  if v_live.status <> 'live' then
    raise exception 'live_not_active';
  end if;
  if v_live.pk_battle_id is not null then
    perform public.settle_live_pk_battle(v_live.pk_battle_id);
    select * into v_battle from public.live_pk_battles where id = v_live.pk_battle_id;
    if found and v_battle.status in ('invited', 'active') then
      raise exception 'pk_busy';
    end if;
  end if;
  -- Ortak yayın vardıysa önce o kapanır; kullanıcı iki yapıyı birden
  -- ekrana itemez.
  perform public.settle_live_cobroadcast(v_live.cobroadcast_id);
  if exists (
    select 1 from public.live_cobroadcasts
    where live_room_id = v_live.id and status in ('invited', 'active')
  ) then
    raise exception 'cobroadcast_busy';
  end if;

  -- Davet edilen de yayında olmalı: PK iki yayıncı arasındadır.
  select * into v_target from public.live_rooms
  where host_id = p_target_host_id and status = 'live'
  for update;
  if not found then
    raise exception 'target_not_live';
  end if;
  if v_target.pk_battle_id is not null then
    perform public.settle_live_pk_battle(v_target.pk_battle_id);
    select * into v_battle from public.live_pk_battles where id = v_target.pk_battle_id;
    if found and v_battle.status in ('invited', 'active') then
      raise exception 'pk_busy';
    end if;
  end if;
  perform public.settle_live_cobroadcast(v_target.cobroadcast_id);
  if exists (
    select 1 from public.live_cobroadcasts
    where live_room_id = v_target.id and status in ('invited', 'active')
  ) then
    raise exception 'cobroadcast_busy';
  end if;

  -- Hedef yayıncı PK davetlerini kapattıysa davet ekranına hiç düşmez.
  if exists (
    select 1 from public.profiles_private pp
    where pp.user_id = p_target_host_id
      and pp.allow_live_pk = false
  ) then
    raise exception 'pk_disabled';
  end if;

  if exists (
    select 1 from public.blocks b
    where (b.blocker_id = v_uid and b.blocked_id = p_target_host_id)
       or (b.blocker_id = p_target_host_id and b.blocked_id = v_uid)
  ) then
    raise exception 'blocked';
  end if;

  insert into public.live_pk_battles (
    room_a, room_b, host_a, host_b, initiated_by, status, expires_at
  )
  values (
    v_live.id, v_target.id, v_uid, p_target_host_id, v_uid, 'invited',
    now() + public.live_pk_invite_ttl()
  )
  returning * into v_battle;

  update public.live_rooms
  set pk_battle_id = v_battle.id
  where id = v_live.id;

  return public.build_live_pk_battle(v_battle.id);
end;
$$;

revoke all on function public.invite_live_pk(uuid, uuid) from public, anon;
grant execute on function public.invite_live_pk(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Davet kutusu: tercihi kapalı yayıncıya davet listesi dönmez
-- ---------------------------------------------------------------------------

create or replace function public.list_live_pk_invites()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if exists (
    select 1 from public.profiles_private pp
    where pp.user_id = v_uid
      and pp.allow_live_pk = false
  ) then
    return jsonb_build_object('v', 1, 'items', '[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(public.build_live_pk_battle(b.id)), '[]'::jsonb)
  into v_result
  from (
    select id
    from public.live_pk_battles
    where host_b = v_uid
      and status = 'invited'
      and expires_at > now()
    order by created_at desc
    limit 5
  ) b;

  return jsonb_build_object('v', 1, 'items', v_result);
end;
$$;

revoke all on function public.list_live_pk_invites() from public, anon;
grant execute on function public.list_live_pk_invites() to authenticated;

-- ---------------------------------------------------------------------------
-- 5) İzleyici listesi
--
-- Sayım penceresiyle (75 sn) aynı kural: solmuş ya da ayrılmış satırlar
-- listeye girmez. İstek sahibi ile arasında engel bulunan hesaplar gizlenir.
-- ---------------------------------------------------------------------------

create or replace function public.list_live_viewers(p_live_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_items jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if not exists (
    select 1 from public.live_rooms lr
    where lr.id = p_live_id
      and (lr.status = 'live' or lr.host_id = v_uid)
  ) then
    raise exception 'live_not_found';
  end if;

  select coalesce(jsonb_agg(row_item.item order by row_item.seen_at desc), '[]'::jsonb)
  into v_items
  from (
    select
      lv.last_seen_at as seen_at,
      jsonb_build_object(
        'user_id', p.id,
        'username', p.username,
        'display_name', public.live_display_name(p.id),
        'avatar_url', p.avatar_url,
        'verified', coalesce(p.identity_verified, false),
        'joined_at', lv.joined_at
      ) as item
    from public.live_viewers lv
    join public.profiles p on p.id = lv.user_id
    where lv.live_room_id = p_live_id
      and lv.left_at is null
      and lv.last_seen_at > now() - public.live_presence_window()
      and not exists (
        select 1 from public.blocks b
        where (b.blocker_id = v_uid and b.blocked_id = lv.user_id)
           or (b.blocker_id = lv.user_id and b.blocked_id = v_uid)
      )
    order by lv.last_seen_at desc
    limit 200
  ) row_item;

  return jsonb_build_object('v', 1, 'items', v_items);
end;
$$;

revoke all on function public.list_live_viewers(uuid) from public, anon;
grant execute on function public.list_live_viewers(uuid) to authenticated;

select pg_notify('pgrst', 'reload schema');

commit;
