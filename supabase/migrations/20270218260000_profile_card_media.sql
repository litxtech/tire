-- ---------------------------------------------------------------------------
-- Profil önizleme kartı medyası (fotoğraf + video)
--
-- Kullanıcı gönderi paylaşmadan yalnızca önizleme kartına fotoğraf/video
-- ekleyebilir, kaldırabilir ve sıralayabilir. Kart ilk kez düzenlendiğinde
-- eski otomatik slaytlar (avatar + görünür gönderi medyaları) karta kopyalanır
-- ve profiles_private.preview_card_custom = true yapılır; bundan sonra kart
-- yalnızca profile_card_media satırlarından beslenir.
-- ---------------------------------------------------------------------------

begin;

alter table public.profiles_private
  add column if not exists preview_card_custom boolean not null default false;

create table if not exists public.profile_card_media (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.feed_media_kind not null,
  source text not null default 'upload' check (source in ('avatar', 'feed', 'upload')),
  feed_media_id uuid references public.feed_media (id) on delete set null,
  url text not null check (url ~ '^https?://'),
  thumb_url text check (thumb_url is null or thumb_url ~ '^https?://'),
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  duration_ms integer check (duration_ms is null or duration_ms > 0),
  size_bytes bigint check (size_bytes is null or size_bytes > 0),
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now()
);

create index if not exists profile_card_media_user_pos_idx
  on public.profile_card_media (user_id, position, created_at);

alter table public.profile_card_media enable row level security;
revoke all on table public.profile_card_media from public, anon, authenticated;

-- Eski otomatik slaytları (avatar + görünür gönderi medyaları) karta kopyalar.
create or replace function public.profile_card_media_seed(p_uid uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_avatar text;
  v_pos integer := 0;
  v_seen text[] := '{}';
  v_row record;
begin
  select nullif(btrim(coalesce(p.avatar_url, '')), '')
    into v_avatar
  from public.profiles p
  where p.id = p_uid;

  if v_avatar is not null and v_avatar ~ '^https?://' then
    insert into public.profile_card_media (
      user_id, kind, source, url, thumb_url, position
    )
    values (p_uid, 'photo', 'avatar', v_avatar, v_avatar, v_pos);
    v_seen := array_append(v_seen, v_avatar);
    v_pos := v_pos + 1;
  end if;

  for v_row in
    select
      fm.id,
      fm.kind,
      fm.url,
      fm.thumb_url,
      fm.width,
      fm.height,
      fm.duration_ms,
      fm.size_bytes
    from public.feed_posts fp
    join public.feed_media fm on fm.post_id = fp.id
    where fp.user_id = p_uid
      and (
        fp.status = 'visible'
        or (fp.status = 'under_review' and p_uid = (select auth.uid()))
      )
    order by fp.created_at desc, fp.id desc, fm.position asc
  loop
    exit when v_pos >= 30;
    if v_row.url is null
      or btrim(v_row.url) = ''
      or v_row.url !~ '^https?://'
      or v_row.url = any (v_seen) then
      continue;
    end if;

    insert into public.profile_card_media (
      user_id, kind, source, feed_media_id, url, thumb_url,
      width, height, duration_ms, size_bytes, position
    )
    values (
      p_uid,
      v_row.kind,
      'feed',
      v_row.id,
      v_row.url,
      v_row.thumb_url,
      case when v_row.width > 0 then v_row.width else null end,
      case when v_row.height > 0 then v_row.height else null end,
      case when v_row.duration_ms > 0 then v_row.duration_ms else null end,
      case when v_row.size_bytes > 0 then v_row.size_bytes else null end,
      v_pos
    );
    v_seen := array_append(v_seen, v_row.url);
    v_pos := v_pos + 1;
  end loop;
end;
$$;

revoke all on function public.profile_card_media_seed(uuid) from public, anon, authenticated;

create or replace function public.profile_card_media_items(p_uid uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'kind', m.kind,
        'source', m.source,
        'feed_media_id', m.feed_media_id,
        'url', m.url,
        'thumb_url', m.thumb_url,
        'width', m.width,
        'height', m.height,
        'duration_ms', m.duration_ms,
        'position', m.position
      )
      order by m.position, m.created_at, m.id
    ),
    '[]'::jsonb
  )
  from public.profile_card_media m
  where m.user_id = p_uid;
$$;

revoke all on function public.profile_card_media_items(uuid) from public, anon, authenticated;

-- Bir kullanıcının kart medyasını döner. Özel kart değilse boş liste döner.
create or replace function public.get_profile_card_media(p_user_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_viewer uuid := (select auth.uid());
  v_owner uuid := coalesce(p_user_id, (select auth.uid()));
  v_custom boolean := false;
begin
  if v_viewer is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_owner is null then
    return jsonb_build_object('customized', false, 'items', '[]'::jsonb);
  end if;

  if v_owner <> v_viewer and public.feed_blocked(v_viewer, v_owner) then
    return jsonb_build_object('customized', false, 'items', '[]'::jsonb);
  end if;

  select coalesce(pp.preview_card_custom, false)
    into v_custom
  from public.profiles_private pp
  where pp.user_id = v_owner;

  if not found then
    return jsonb_build_object('customized', false, 'items', '[]'::jsonb);
  end if;

  return jsonb_build_object(
    'customized', v_custom,
    'items',
    case
      when v_custom then public.profile_card_media_items(v_owner)
      else '[]'::jsonb
    end
  );
end;
$$;

revoke all on function public.get_profile_card_media(uuid) from public, anon;
grant execute on function public.get_profile_card_media(uuid) to authenticated, service_role;

-- Kartı düzenlemeye açar: özel değilse mevcut otomatik slaytları karta kopyalar.
create or replace function public.profile_card_media_ensure()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_custom boolean;
begin
  select coalesce(pp.preview_card_custom, false)
    into v_custom
  from public.profiles_private pp
  where pp.user_id = v_uid
  for update;

  if not found then
    raise exception 'profile_not_found' using errcode = 'P0002';
  end if;

  if not v_custom then
    perform public.profile_card_media_seed(v_uid);
    update public.profiles_private
       set preview_card_custom = true
     where user_id = v_uid;
  end if;

  return jsonb_build_object(
    'customized', true,
    'items', public.profile_card_media_items(v_uid)
  );
end;
$$;

revoke all on function public.profile_card_media_ensure() from public, anon;
grant execute on function public.profile_card_media_ensure() to authenticated, service_role;

create or replace function public.profile_card_media_add(
  p_kind text,
  p_url text,
  p_thumb_url text default null,
  p_width integer default null,
  p_height integer default null,
  p_duration_ms integer default null,
  p_size_bytes bigint default null,
  p_place_first boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_kind public.feed_media_kind;
  v_thumb text := nullif(btrim(coalesce(p_thumb_url, '')), '');
  v_width integer := case when p_width is not null and p_width > 0 then p_width else null end;
  v_height integer := case when p_height is not null and p_height > 0 then p_height else null end;
  v_duration integer := case when p_duration_ms is not null and p_duration_ms > 0 then p_duration_ms else null end;
  v_size bigint := case when p_size_bytes is not null and p_size_bytes > 0 then p_size_bytes else null end;
  v_custom boolean;
  v_count integer;
  v_max_image bigint;
  v_max_video bigint;
  v_max_video_seconds integer;
  v_pos integer;
  v_row public.profile_card_media%rowtype;
begin
  if p_kind is null or p_kind not in ('photo', 'video') then
    raise exception 'invalid_media' using errcode = '22023';
  end if;
  v_kind := p_kind::public.feed_media_kind;

  if p_url is null or not public.feed_media_owned(p_url, v_uid) then
    raise exception 'media_not_owned' using errcode = '42501';
  end if;
  if v_thumb is not null and not public.feed_media_owned(v_thumb, v_uid) then
    raise exception 'media_not_owned' using errcode = '42501';
  end if;

  select coalesce(pp.preview_card_custom, false)
    into v_custom
  from public.profiles_private pp
  where pp.user_id = v_uid
  for update;

  if not found then
    raise exception 'profile_not_found' using errcode = 'P0002';
  end if;

  if not v_custom then
    perform public.profile_card_media_seed(v_uid);
    update public.profiles_private
       set preview_card_custom = true
     where user_id = v_uid;
  end if;

  select count(*) into v_count
  from public.profile_card_media
  where user_id = v_uid;
  if v_count >= 30 then
    raise exception 'too_many_media' using errcode = '23514';
  end if;

  select fs.max_image_bytes, fs.max_video_bytes, fs.max_video_seconds
    into v_max_image, v_max_video, v_max_video_seconds
  from public.feed_settings fs
  where fs.id = 1;
  v_max_image := coalesce(v_max_image, 5242880);
  v_max_video := coalesce(v_max_video, 52428800);
  v_max_video_seconds := coalesce(v_max_video_seconds, 180);

  if v_kind = 'photo' then
    if v_size is not null and v_size > v_max_image then
      raise exception 'image_too_large' using errcode = '23514';
    end if;
  else
    if v_size is not null and v_size > v_max_video then
      raise exception 'video_too_large' using errcode = '23514';
    end if;
    if v_duration is null then
      raise exception 'video_duration_required' using errcode = '22023';
    end if;
    if v_duration > v_max_video_seconds * 1000 then
      raise exception 'video_too_long' using errcode = '23514';
    end if;
  end if;

  if coalesce(p_place_first, false) then
    update public.profile_card_media
       set position = position + 1
     where user_id = v_uid;
    v_pos := 0;
  else
    select coalesce(max(position), -1) + 1
      into v_pos
    from public.profile_card_media
    where user_id = v_uid;
  end if;

  insert into public.profile_card_media (
    user_id, kind, source, url, thumb_url,
    width, height, duration_ms, size_bytes, position
  )
  values (
    v_uid, v_kind, 'upload', p_url, v_thumb,
    v_width, v_height, v_duration, v_size, v_pos
  )
  returning * into v_row;

  return jsonb_build_object(
    'id', v_row.id,
    'kind', v_row.kind,
    'source', v_row.source,
    'feed_media_id', v_row.feed_media_id,
    'url', v_row.url,
    'thumb_url', v_row.thumb_url,
    'width', v_row.width,
    'height', v_row.height,
    'duration_ms', v_row.duration_ms,
    'position', v_row.position
  );
end;
$$;

revoke all on function public.profile_card_media_add(text, text, text, integer, integer, integer, bigint, boolean) from public, anon;
grant execute on function public.profile_card_media_add(text, text, text, integer, integer, integer, bigint, boolean) to authenticated, service_role;

create or replace function public.profile_card_media_remove(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_deleted uuid;
begin
  delete from public.profile_card_media
   where id = p_id and user_id = v_uid
  returning id into v_deleted;

  if v_deleted is null then
    raise exception 'media_not_found' using errcode = 'P0002';
  end if;

  with ranked as (
    select
      id,
      row_number() over (order by position, created_at, id) - 1 as rn
    from public.profile_card_media
    where user_id = v_uid
  )
  update public.profile_card_media m
     set position = r.rn
    from ranked r
   where m.id = r.id and m.position <> r.rn;

  return jsonb_build_object('id', v_deleted);
end;
$$;

revoke all on function public.profile_card_media_remove(uuid) from public, anon;
grant execute on function public.profile_card_media_remove(uuid) to authenticated, service_role;

create or replace function public.profile_card_media_reorder(p_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_len integer := coalesce(cardinality(p_ids), 0);
  v_distinct integer;
  v_count integer;
begin
  if p_ids is null then
    raise exception 'invalid_order' using errcode = '22023';
  end if;

  select count(distinct x) into v_distinct from unnest(p_ids) as x;
  if v_distinct <> v_len then
    raise exception 'invalid_order' using errcode = '22023';
  end if;

  select count(*) into v_count
  from public.profile_card_media
  where user_id = v_uid;
  if v_len <> v_count then
    raise exception 'invalid_order' using errcode = '22023';
  end if;

  if exists (
    select 1
    from unnest(p_ids) as x
    where not exists (
      select 1 from public.profile_card_media m
      where m.id = x and m.user_id = v_uid
    )
  ) then
    raise exception 'invalid_order' using errcode = '22023';
  end if;

  update public.profile_card_media m
     set position = o.ord - 1
    from unnest(p_ids) with ordinality as o(id, ord)
   where m.id = o.id and m.user_id = v_uid;

  return jsonb_build_object(
    'customized', true,
    'items', public.profile_card_media_items(v_uid)
  );
end;
$$;

revoke all on function public.profile_card_media_reorder(uuid[]) from public, anon;
grant execute on function public.profile_card_media_reorder(uuid[]) to authenticated, service_role;

commit;
