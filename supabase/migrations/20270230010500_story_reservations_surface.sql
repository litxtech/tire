-- Hikâye rezervasyonu — okuma yüzeyleri ve yönetici ayarları.
--
-- Gövdeler canlı şemadan alınmıştır (`.tmp/resv/live_*.sql`); yalnızca
-- rezervasyon alanları eklenir, mevcut anahtarların anlamı değişmez.

begin;

-- ---------------------------------------------------------------------------
-- 1) story_json: hikâye kartında rezervasyon bilgisi
-- ---------------------------------------------------------------------------

create or replace function public.story_json(p_story_id uuid, p_viewer uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'id', s.id,
    'user_id', s.user_id,
    'username', pr.username,
    'avatar_url', pr.avatar_url,
    'caption', s.caption,
    'status', s.status,
    'created_at', s.created_at,
    'expires_at', s.expires_at,
    'country_code', s.country_code,
    'location_label', s.location_label,
    'location_lat', s.location_lat,
    'location_lng', s.location_lng,
    'is_owner', s.user_id = p_viewer,
    'like_count', (select count(*) from public.story_likes l where l.story_id = s.id),
    'reply_count', (select count(*) from public.story_replies r where r.story_id = s.id),
    'view_count', (select count(*) from public.story_views v where v.story_id = s.id),
    'viewed_by_me', exists (
      select 1 from public.story_views v
      where v.story_id = s.id and v.viewer_id = p_viewer
    ),
    'liked_by_me', exists (
      select 1 from public.story_likes l
      where l.story_id = s.id and l.user_id = p_viewer
    ),
    'reservation_price_coins', s.reservation_price_coins,
    'reservation_tz', s.reservation_tz,
    -- İzleyicinin bu hikâye için açık seansı: oyuncuda "iptal" köprüsü olur.
    'my_reservation', (
      select public.story_reservation_receipt(r, p_viewer)
      from public.story_reservations r
      where r.story_id = s.id
        and r.reserver_id = p_viewer
        and r.status in ('scheduled', 'dialing', 'connected')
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
          'position', m.position,
          'overlays', m.overlays
        )
        order by m.position
      )
      from public.story_media m
      where m.story_id = s.id
    ), '[]'::jsonb)
  )
  from public.stories s
  join public.profiles pr on pr.id = s.user_id
  where s.id = p_story_id
    and s.status <> 'deleted'
    and (
      s.user_id = p_viewer
      or (
        s.status = 'visible'
        and s.expires_at > now()
        and public.story_visible_to(s.user_id, p_viewer)
      )
    );
$$;

revoke all on function public.story_json(uuid, uuid) from public, anon;
grant execute on function public.story_json(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 2) Tek rezervasyon görünümü (bildirim derin bağlantısından açılır)
-- ---------------------------------------------------------------------------

create or replace function public.story_reservation_get(p_reservation_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_res public.story_reservations;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_reservation_id is null then
    raise exception 'reservation_not_found';
  end if;

  select * into v_res from public.story_reservations where id = p_reservation_id;
  if not found then
    raise exception 'reservation_not_found';
  end if;
  if v_res.author_id <> v_uid and v_res.reserver_id <> v_uid then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'reservation', public.story_reservation_receipt(v_res, v_uid),
    'author', (
      select jsonb_build_object('user_id', p.id, 'username', p.username, 'avatar_url', p.avatar_url)
      from public.profiles p where p.id = v_res.author_id
    ),
    'reserver', (
      select jsonb_build_object('user_id', p.id, 'username', p.username, 'avatar_url', p.avatar_url)
      from public.profiles p where p.id = v_res.reserver_id
    ),
    'call', (
      select jsonb_build_object('id', c.id, 'status', c.status, 'room_name', c.room_name)
      from public.calls c where c.id = v_res.call_id
    ),
    'server_time', now()
  );
end;
$$;

revoke all on function public.story_reservation_get(uuid) from public, anon;
grant execute on function public.story_reservation_get(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3) İstemci ayarları
-- ---------------------------------------------------------------------------

create or replace function public.story_client_settings()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'enabled', enabled,
    'max_segments', max_segments,
    'image_ms', image_ms,
    'max_video_seconds', max_video_seconds,
    'max_image_bytes', max_image_bytes,
    'max_video_bytes', max_video_bytes,
    'daily_limit', daily_limit,
    'link_allowed', link_allowed,
    'location_allowed', location_allowed,
    'ttl_hours', ttl_hours,
    'reservation_allowed', reservation_allowed,
    'reservation_min_coins', reservation_min_coins,
    'reservation_max_coins', reservation_max_coins,
    'reservation_max_hours', reservation_max_hours,
    'reservation_offsets', reservation_offsets,
    'reservation_reminder_minutes', reservation_reminder_minutes
  )
  from public.story_settings
  where id = 1;
$$;

revoke all on function public.story_client_settings() from public, anon;
grant execute on function public.story_client_settings() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4) Yönetici ayarları
-- ---------------------------------------------------------------------------

create or replace function public.admin_update_story_settings(
  p_patch jsonb,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.admin_require('story.manage');
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'invalid_patch';
  end if;

  update public.story_settings set
    enabled = coalesce((p_patch ->> 'enabled')::boolean, enabled),
    max_segments = coalesce((p_patch ->> 'max_segments')::smallint, max_segments),
    image_ms = coalesce((p_patch ->> 'image_ms')::integer, image_ms),
    max_video_seconds = coalesce((p_patch ->> 'max_video_seconds')::integer, max_video_seconds),
    max_image_bytes = coalesce((p_patch ->> 'max_image_bytes')::bigint, max_image_bytes),
    max_video_bytes = coalesce((p_patch ->> 'max_video_bytes')::bigint, max_video_bytes),
    daily_limit = coalesce((p_patch ->> 'daily_limit')::smallint, daily_limit),
    link_allowed = coalesce((p_patch ->> 'link_allowed')::boolean, link_allowed),
    location_allowed = coalesce((p_patch ->> 'location_allowed')::boolean, location_allowed),
    ttl_hours = coalesce((p_patch ->> 'ttl_hours')::integer, ttl_hours),
    reservation_allowed = coalesce((p_patch ->> 'reservation_allowed')::boolean, reservation_allowed),
    reservation_min_coins = coalesce((p_patch ->> 'reservation_min_coins')::smallint, reservation_min_coins),
    reservation_max_coins = coalesce((p_patch ->> 'reservation_max_coins')::smallint, reservation_max_coins),
    reservation_max_hours = coalesce((p_patch ->> 'reservation_max_hours')::integer, reservation_max_hours),
    reservation_offsets = coalesce(
      case when jsonb_typeof(p_patch -> 'reservation_offsets') = 'array'
        then p_patch -> 'reservation_offsets' end,
      reservation_offsets
    ),
    reservation_reminder_minutes = coalesce(
      (p_patch ->> 'reservation_reminder_minutes')::smallint, reservation_reminder_minutes
    ),
    updated_at = now()
  where id = 1;

  perform public.admin_log(
    'story.settings', 'story_settings', '1', null, p_patch, p_reason
  );

  return public.story_client_settings();
end;
$$;

revoke all on function public.admin_update_story_settings(jsonb, text) from public, anon;
grant execute on function public.admin_update_story_settings(jsonb, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Özellik anahtarı ve tablo özetleri
-- ---------------------------------------------------------------------------

insert into public.feature_controls (feature_key, enabled)
values ('stories.reservations', true)
on conflict (feature_key) do nothing;

-- Rezervasyon tablosu PostgREST'a açılmaz (RLS + revoke zaten yeterli);
-- yalnızca schema önbelleğinin yeni RPC'leri görmesi için bildirilir.
notify pgrst, 'reload schema';

commit;
