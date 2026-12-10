-- FAZ 9.1: harita, yakındaki kullanıcılar ve sohbette konum paylaşımı.
-- Koordinatlar yalnızca sahibinde tutulur; yakınlık sorgusu yaklaşık konum
-- ve yuvarlanmış mesafe döndürür. Yazma sadece SECURITY DEFINER RPC'lerden.
begin;

-- ---------------------------------------------------------------------------
-- Gizli konum alanları (profiles_private zaten yalnızca sahibine açık)
-- ---------------------------------------------------------------------------
alter table public.profiles_private
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists location_label text,
  add column if not exists share_location boolean not null default false,
  add column if not exists location_updated_at timestamptz;

alter table public.profiles_private
  drop constraint if exists profiles_private_coordinates_pair,
  drop constraint if exists profiles_private_latitude_range,
  drop constraint if exists profiles_private_longitude_range,
  drop constraint if exists profiles_private_location_label_length;

alter table public.profiles_private
  add constraint profiles_private_coordinates_pair
    check ((latitude is null) = (longitude is null)),
  add constraint profiles_private_latitude_range
    check (latitude is null or latitude between -90 and 90),
  add constraint profiles_private_longitude_range
    check (longitude is null or longitude between -180 and 180),
  add constraint profiles_private_location_label_length
    check (location_label is null or char_length(location_label) <= 80);

grant select (latitude, longitude, location_label, share_location, location_updated_at)
  on public.profiles_private to authenticated;

create or replace function public.set_my_location(
  p_latitude double precision,
  p_longitude double precision,
  p_label text default null,
  p_share boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_label text := nullif(btrim(coalesce(p_label, '')), '');
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_latitude is null or p_longitude is null
     or p_latitude < -90 or p_latitude > 90
     or p_longitude < -180 or p_longitude > 180 then
    raise exception 'invalid_location' using errcode = '22023';
  end if;
  if v_label is not null and char_length(v_label) > 80 then
    raise exception 'invalid_label' using errcode = '22023';
  end if;

  update public.profiles_private
  set latitude = p_latitude,
      longitude = p_longitude,
      location_label = v_label,
      share_location = coalesce(p_share, false),
      location_updated_at = now()
  where user_id = v_uid;

  if not found then
    raise exception 'profile_missing' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'latitude', p_latitude,
    'longitude', p_longitude,
    'label', v_label,
    'share_location', coalesce(p_share, false)
  );
end;
$$;

revoke all on function public.set_my_location(double precision, double precision, text, boolean) from public;
grant execute on function public.set_my_location(double precision, double precision, text, boolean) to authenticated;

create or replace function public.clear_my_location()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  update public.profiles_private
  set latitude = null,
      longitude = null,
      location_label = null,
      share_location = false,
      location_updated_at = now()
  where user_id = v_uid;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.clear_my_location() from public;
grant execute on function public.clear_my_location() to authenticated;

-- Yakındaki kullanıcılar: engel, gizlilik ve keşfet kuralları sunucuda.
-- Dönen koordinatlar ~1 km hassasiyete yuvarlanır; mesafe tam km'ye yuvarlanır.
create or replace function public.nearby_users(
  p_radius_km integer default 50,
  p_limit integer default 50
)
returns table (
  id uuid,
  username text,
  first_name text,
  last_name text,
  bio text,
  avatar_url text,
  country_code text,
  price_per_minute smallint,
  created_at timestamptz,
  is_online boolean,
  last_seen_at timestamptz,
  distance_km integer,
  approximate_latitude double precision,
  approximate_longitude double precision
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with viewer as (
    select (select auth.uid()) as uid
  ),
  me as (
    select pp.latitude, pp.longitude
    from public.profiles_private pp
    cross join viewer v
    where pp.user_id = v.uid
      and pp.latitude is not null
      and pp.longitude is not null
  ),
  candidates as (
    select
      p.id,
      p.username,
      p.first_name,
      p.last_name,
      p.bio,
      p.avatar_url,
      p.country_code::text as country_code,
      p.price_per_minute,
      p.created_at,
      pp.latitude as raw_latitude,
      pp.longitude as raw_longitude,
      coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
      case when pp.show_last_seen then up.last_seen_at else null end as last_seen_at,
      up.last_seen_at as raw_last_seen,
      (
        2 * 6371 * asin(
          sqrt(
            power(sin(radians(pp.latitude - me.latitude) / 2), 2)
            + cos(radians(me.latitude))
              * cos(radians(pp.latitude))
              * power(sin(radians(pp.longitude - me.longitude) / 2), 2)
          )
        )
      ) as distance
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    cross join viewer v
    cross join me
    where v.uid is not null
      and p.id <> v.uid
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and p.discoverable
      and pp.share_location
      and pp.latitude is not null
      and pp.longitude is not null
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = v.uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = v.uid)
      )
  )
  select
    c.id,
    c.username,
    c.first_name,
    c.last_name,
    c.bio,
    c.avatar_url,
    c.country_code,
    c.price_per_minute,
    c.created_at,
    c.is_online,
    c.last_seen_at,
    greatest(1, ceil(c.distance)::integer) as distance_km,
    round(c.raw_latitude::numeric, 2)::double precision as approximate_latitude,
    round(c.raw_longitude::numeric, 2)::double precision as approximate_longitude
  from candidates c
  where c.distance <= least(greatest(coalesce(p_radius_km, 50), 1), 500)
  order by c.distance asc, c.is_online desc, c.raw_last_seen desc nulls last, c.id
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

revoke all on function public.nearby_users(integer, integer) from public;
grant execute on function public.nearby_users(integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Sohbette konum mesajı: mevcut tablo yapısı genişletilir, yenisi açılmaz
-- ---------------------------------------------------------------------------
alter table public.messages
  drop constraint if exists messages_kind_check;
alter table public.messages
  add constraint messages_kind_check
  check (kind in ('text', 'image', 'video', 'audio', 'file', 'system', 'location'));

alter table public.message_attachments
  drop constraint if exists message_attachments_kind_check;
alter table public.message_attachments
  add constraint message_attachments_kind_check
  check (kind in ('image', 'video', 'audio', 'file', 'location'));

alter table public.message_attachments
  add column if not exists metadata jsonb;
alter table public.message_attachments
  drop constraint if exists message_attachments_metadata_size;
alter table public.message_attachments
  add constraint message_attachments_metadata_size
  check (metadata is null or pg_column_size(metadata) <= 4096);

create or replace function public.messaging_message_json(p_message_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'id', m.id,
    'conversation_id', m.conversation_id,
    'sender_id', m.sender_id,
    'client_id', m.client_id,
    'body', case when m.deleted_for_all then null else m.body end,
    'kind', m.kind,
    'reply_to_id', m.reply_to_id,
    'edited_at', m.edited_at,
    'deleted_at', m.deleted_at,
    'deleted_for_all', m.deleted_for_all,
    'created_at', m.created_at,
    'sender', jsonb_build_object(
      'id', p.id,
      'username', p.username,
      'first_name', p.first_name,
      'last_name', p.last_name,
      'avatar_url', p.avatar_url,
      'country_code', p.country_code
    ),
    'attachments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id,
        'kind', a.kind,
        'url', a.url,
        'file_name', a.file_name,
        'content_type', a.content_type,
        'size_bytes', a.size_bytes,
        'duration_ms', a.duration_ms,
        'width', a.width,
        'height', a.height,
        'metadata', a.metadata
      ) order by a.created_at)
      from public.message_attachments a
      where a.message_id = m.id
    ), '[]'::jsonb),
    'reactions', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', r.user_id, 'emoji', r.emoji))
      from public.message_reactions r
      where r.message_id = m.id
    ), '[]'::jsonb),
    'receipts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', rc.user_id,
        'delivered_at', rc.delivered_at,
        'read_at', rc.read_at
      ))
      from public.message_receipts rc
      where rc.message_id = m.id
    ), '[]'::jsonb),
    'translations', coalesce((
      select jsonb_object_agg(t.language, t.body)
      from public.message_translations t
      where t.message_id = m.id
        and t.user_id = (select auth.uid())
    ), '{}'::jsonb)
  )
  from public.messages m
  join public.profiles p on p.id = m.sender_id
  where m.id = p_message_id;
$$;

revoke all on function public.messaging_message_json(uuid) from public;

create or replace function public.send_message(
  p_conversation_id uuid,
  p_client_id uuid,
  p_body text default null,
  p_kind text default 'text',
  p_reply_to uuid default null,
  p_attachment jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_peer uuid;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_id uuid;
  v_recent integer;
  v_attachment_kind text;
  v_attachment_url text;
  v_metadata jsonb;
  v_latitude double precision;
  v_longitude double precision;
begin
  perform public.messaging_assert_participant(p_conversation_id, v_uid);
  v_peer := public.messaging_peer_of(p_conversation_id, v_uid);
  if v_peer is null then
    raise exception 'invalid_conversation' using errcode = '22023';
  end if;
  perform public.messaging_assert_not_blocked(v_uid, v_peer);

  if p_client_id is null then
    raise exception 'client_id_required' using errcode = '22023';
  end if;
  if p_kind not in ('text', 'image', 'video', 'audio', 'file', 'location') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if p_kind = 'text' and (v_body is null or char_length(v_body) < 1) then
    raise exception 'empty_message' using errcode = '22023';
  end if;

  if p_kind = 'location' then
    if p_attachment is null
       or jsonb_typeof(p_attachment) <> 'object'
       or p_attachment ->> 'kind' is distinct from 'location' then
      raise exception 'location_required' using errcode = '22023';
    end if;
    begin
      v_latitude := (p_attachment ->> 'latitude')::double precision;
      v_longitude := (p_attachment ->> 'longitude')::double precision;
    exception when others then
      raise exception 'invalid_location' using errcode = '22023';
    end;
    if v_latitude is null or v_longitude is null
       or v_latitude < -90 or v_latitude > 90
       or v_longitude < -180 or v_longitude > 180 then
      raise exception 'invalid_location' using errcode = '22023';
    end if;
    v_metadata := jsonb_build_object(
      'latitude', v_latitude,
      'longitude', v_longitude,
      'label', nullif(btrim(coalesce(p_attachment ->> 'label', '')), '')
    );
  end if;

  select count(*) into v_recent
  from public.messages
  where sender_id = v_uid
    and conversation_id = p_conversation_id
    and created_at > now() - interval '10 seconds';
  if v_recent >= 20 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;

  if p_reply_to is not null and not exists (
    select 1 from public.messages
    where id = p_reply_to and conversation_id = p_conversation_id
  ) then
    raise exception 'invalid_reply' using errcode = '22023';
  end if;

  insert into public.messages (
    conversation_id, sender_id, client_id, body, kind, reply_to_id
  )
  values (p_conversation_id, v_uid, p_client_id, v_body, p_kind, p_reply_to)
  on conflict (conversation_id, sender_id, client_id) do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_id
    from public.messages
    where conversation_id = p_conversation_id
      and sender_id = v_uid
      and client_id = p_client_id;
  end if;

  if p_attachment is not null and jsonb_typeof(p_attachment) = 'object' then
    v_attachment_kind := p_attachment ->> 'kind';
    v_attachment_url := p_attachment ->> 'url';
    if v_attachment_kind in ('image', 'video', 'audio', 'file', 'location')
       and v_attachment_url like 'https://%' then
      insert into public.message_attachments (
        message_id, kind, url, storage_key, file_name,
        content_type, size_bytes, duration_ms, width, height, metadata
      )
      values (
        v_id,
        v_attachment_kind,
        v_attachment_url,
        nullif(p_attachment ->> 'storage_key', ''),
        nullif(p_attachment ->> 'file_name', ''),
        nullif(p_attachment ->> 'content_type', ''),
        nullif(p_attachment ->> 'size_bytes', '')::bigint,
        nullif(p_attachment ->> 'duration_ms', '')::integer,
        nullif(p_attachment ->> 'width', '')::integer,
        nullif(p_attachment ->> 'height', '')::integer,
        v_metadata
      )
      on conflict do nothing;
    end if;
  end if;

  insert into public.message_receipts (message_id, user_id)
  select v_id, user_id
  from public.conversation_participants
  where conversation_id = p_conversation_id
  on conflict do nothing;

  update public.message_receipts
  set delivered_at = coalesce(delivered_at, now()),
      read_at = coalesce(read_at, now())
  where message_id = v_id and user_id = v_uid;

  update public.conversations
  set last_message_at = (select created_at from public.messages where id = v_id),
      last_message_preview = left(
        coalesce(v_body, nullif(p_attachment ->> 'label', ''), '[' || p_kind || ']'),
        140
      ),
      last_message_kind = p_kind
  where id = p_conversation_id;

  return public.messaging_message_json(v_id);
end;
$$;

revoke all on function public.send_message(uuid, uuid, text, text, uuid, jsonb) from public;
grant execute on function public.send_message(uuid, uuid, text, text, uuid, jsonb) to authenticated;

commit;
