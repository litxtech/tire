-- Keşfet akışı (fotoğraf/video gönderileri), etkileşim, arkadaşlık,
-- içerik moderasyonu ve yönetim RPC'leri.
-- Mevcut profiles / profiles_private / blocks / reports / admin altyapısı kullanılır.

begin;

-- ---------------------------------------------------------------------------
-- Tipler
-- ---------------------------------------------------------------------------

do $$ begin
  create type public.feed_media_kind as enum ('photo', 'video');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.feed_post_status as enum ('visible', 'under_review', 'removed', 'deleted');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.friendship_status as enum ('pending', 'accepted', 'declined', 'cancelled', 'removed');
exception when duplicate_object then null; end $$;

alter type public.report_reason add value if not exists 'non_consensual';
alter type public.report_reason add value if not exists 'sexual_content';
alter type public.report_reason add value if not exists 'threats';

-- ---------------------------------------------------------------------------
-- Tablolar
-- ---------------------------------------------------------------------------

create table public.feed_settings (
  id smallint primary key default 1 check (id = 1),
  enabled boolean not null default true,
  max_photos smallint not null default 10 check (max_photos between 1 and 20),
  max_image_bytes integer not null default 5242880,
  max_video_bytes integer not null default 52428800,
  max_video_seconds integer not null default 180,
  max_caption_length integer not null default 2200,
  max_comment_length integer not null default 1000,
  preview_seconds smallint not null default 3 check (preview_seconds between 1 and 10),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

insert into public.feed_settings (id) values (1) on conflict (id) do nothing;

alter table public.feed_settings enable row level security;
revoke all on table public.feed_settings from public, anon, authenticated;

create table public.feed_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  caption text check (caption is null or char_length(caption) <= 4000),
  status public.feed_post_status not null default 'visible',
  report_count integer not null default 0 check (report_count >= 0),
  removed_at timestamptz,
  removed_by uuid references auth.users (id) on delete set null,
  removal_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index feed_posts_created_idx on public.feed_posts (created_at desc, id desc)
  where status = 'visible';
create index feed_posts_user_idx on public.feed_posts (user_id, created_at desc);
create index feed_posts_status_idx on public.feed_posts (status, created_at desc);

create trigger feed_posts_set_updated_at
before update on public.feed_posts
for each row execute function public.set_updated_at();

alter table public.feed_posts enable row level security;
revoke all on table public.feed_posts from public, anon, authenticated;

create table public.feed_media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  position smallint not null default 0 check (position >= 0 and position < 32),
  kind public.feed_media_kind not null,
  url text not null check (url ~ '^https?://'),
  thumb_url text check (thumb_url is null or thumb_url ~ '^https?://'),
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  duration_ms integer check (duration_ms is null or duration_ms > 0),
  size_bytes bigint check (size_bytes is null or size_bytes > 0),
  created_at timestamptz not null default now(),
  unique (post_id, position)
);

create index feed_media_post_idx on public.feed_media (post_id, position);

alter table public.feed_media enable row level security;
revoke all on table public.feed_media from public, anon, authenticated;

create table public.feed_likes (
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create index feed_likes_user_idx on public.feed_likes (user_id, created_at desc);

alter table public.feed_likes enable row level security;
revoke all on table public.feed_likes from public, anon, authenticated;

create table public.feed_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  parent_id uuid references public.feed_comments (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  client_key uuid,
  created_at timestamptz not null default now()
);

create index feed_comments_post_idx on public.feed_comments (post_id, created_at);
create index feed_comments_user_idx on public.feed_comments (user_id, created_at desc);
create unique index feed_comments_client_key_uidx
  on public.feed_comments (user_id, client_key)
  where client_key is not null;

alter table public.feed_comments enable row level security;
revoke all on table public.feed_comments from public, anon, authenticated;

create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users (id) on delete cascade,
  addressee_id uuid not null references auth.users (id) on delete cascade,
  status public.friendship_status not null default 'pending',
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint friendships_not_self check (requester_id <> addressee_id)
);

create unique index friendships_active_pair_uidx
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id))
  where status in ('pending', 'accepted');

create index friendships_requester_idx on public.friendships (requester_id, status, created_at desc);
create index friendships_addressee_idx on public.friendships (addressee_id, status, created_at desc);

create trigger friendships_set_updated_at
before update on public.friendships
for each row execute function public.set_updated_at();

alter table public.friendships enable row level security;
revoke all on table public.friendships from public, anon, authenticated;
grant select on public.friendships to authenticated;

create policy friendships_select_own
  on public.friendships for select to authenticated
  using (
    requester_id = (select auth.uid())
    or addressee_id = (select auth.uid())
  );

-- İçerik şikâyetleri mevcut reports tablosuna bağlanır (profil şikâyeti bozulmaz)
alter table public.reports
  add column if not exists content_type text
    check (content_type is null or content_type in ('feed_post', 'feed_comment')),
  add column if not exists content_id uuid;

create unique index if not exists reports_reporter_content_uidx
  on public.reports (reporter_id, content_type, content_id)
  where content_id is not null;

-- Arkadaşlık isteği bildirimi tercihi
alter table public.push_preferences
  add column if not exists friend_requests boolean not null default true;

-- ---------------------------------------------------------------------------
-- Yardımcılar
-- ---------------------------------------------------------------------------

create or replace function public.feed_blocked(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.blocks b
    where (b.blocker_id = p_a and b.blocked_id = p_b)
       or (b.blocker_id = p_b and b.blocked_id = p_a)
  );
$$;

revoke all on function public.feed_blocked(uuid, uuid) from public, anon;
grant execute on function public.feed_blocked(uuid, uuid) to authenticated, service_role;

create or replace function public.feed_active_user()
returns uuid
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_status public.account_status;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select status into v_status from public.profiles_private where user_id = v_uid;
  if v_status is null then
    raise exception 'profile_not_found';
  end if;
  if v_status <> 'active' then
    raise exception 'account_not_active' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;

revoke all on function public.feed_active_user() from public, anon;
grant execute on function public.feed_active_user() to authenticated, service_role;

-- Yalnızca kendi Worker klasörüne yüklenmiş medya referans edilebilir
create or replace function public.feed_media_owned(p_url text, p_uid uuid)
returns boolean
language sql
immutable
as $$
  select coalesce(p_url ~ (
    '^https://(tire\.litxtech\.com|[a-z0-9-]+\.workers\.dev)/media/avatars/'
    || p_uid::text || '/[A-Za-z0-9._%\-]+$'
  ), false);
$$;

-- AI tabanlı tam moderasyonun önünde çalışan hızlı ön filtre
create or replace function public.feed_text_flag(p_text text)
returns boolean
language sql
immutable
as $$
  select coalesce(p_text, '') ~* (
    'child\s*(porn|sexual)|csam|minor\s*nude|underage\s*nude|sextortion'
    || '|intimate\s*images?\s*without\s*consent|r[ıi]za\s*d[ıi][şs][ıi]\s*mahrem'
    || '|şantaj|santaj'
  );
$$;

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
  where p.id = p_post_id;
$$;

revoke all on function public.feed_post_json(uuid, uuid) from public, anon;
grant execute on function public.feed_post_json(uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Akış
-- ---------------------------------------------------------------------------

create or replace function public.feed_list(
  p_cursor timestamptz default null,
  p_cursor_id uuid default null,
  p_limit integer default 24,
  p_user_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 50);
  v_items jsonb;
  v_next jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if (p_cursor is null) <> (p_cursor_id is null) then
    raise exception 'invalid_cursor';
  end if;

  with candidates as (
    select p.id, p.created_at
    from public.feed_posts p
    join public.profiles pr on pr.id = p.user_id
    join public.profiles_private pp
      on pp.user_id = p.user_id and pp.status = 'active'
    where (
        p.status = 'visible'
        or (p.status = 'under_review' and p_user_id = v_uid and p.user_id = v_uid)
      )
      and (p_user_id is null or p.user_id = p_user_id)
      and (p_cursor is null or (p.created_at, p.id) < (p_cursor, p_cursor_id))
      and not public.feed_blocked(v_uid, p.user_id)
    order by p.created_at desc, p.id desc
    limit v_limit + 1
  ),
  page as (
    select id, created_at from candidates
    order by created_at desc, id desc
    limit v_limit
  )
  select
    coalesce((
      select jsonb_agg(
        public.feed_post_json(page.id, v_uid)
        order by page.created_at desc, page.id desc
      )
      from page
    ), '[]'::jsonb),
    case
      when (select count(*) from candidates) > v_limit then
        (
          select jsonb_build_object('created_at', page.created_at, 'id', page.id)
          from page
          order by page.created_at asc, page.id asc
          limit 1
        )
      else null
    end
  into v_items, v_next;

  return jsonb_build_object('items', v_items, 'next_cursor', v_next);
end;
$$;

revoke all on function public.feed_list(timestamptz, uuid, integer, uuid) from public, anon;
grant execute on function public.feed_list(timestamptz, uuid, integer, uuid) to authenticated, service_role;

create or replace function public.feed_user_summary(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_count integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_user_id is null then
    raise exception 'invalid_user';
  end if;
  if not public.feed_blocked(v_uid, p_user_id) then
    select count(*)::int into v_count
    from public.feed_posts p
    where p.user_id = p_user_id
      and (p.status = 'visible'
           or (p.status = 'under_review' and p.user_id = v_uid));
  end if;
  return jsonb_build_object('post_count', v_count);
end;
$$;

revoke all on function public.feed_user_summary(uuid) from public, anon;
grant execute on function public.feed_user_summary(uuid) to authenticated, service_role;

create or replace function public.feed_post_get(p_post_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_post public.feed_posts;
  v_json jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_post from public.feed_posts where id = p_post_id;
  if not found then
    raise exception 'post_not_found';
  end if;
  if v_post.status in ('removed', 'deleted')
     or (v_post.status = 'under_review' and v_post.user_id <> v_uid) then
    raise exception 'post_not_found';
  end if;
  if v_post.user_id <> v_uid and public.feed_blocked(v_uid, v_post.user_id) then
    raise exception 'post_not_found';
  end if;
  v_json := public.feed_post_json(p_post_id, v_uid);
  if v_json is null then
    raise exception 'post_not_found';
  end if;
  return v_json;
end;
$$;

revoke all on function public.feed_post_get(uuid) from public, anon;
grant execute on function public.feed_post_get(uuid) to authenticated, service_role;

create or replace function public.feed_create_post(p_caption text, p_media jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_settings public.feed_settings;
  v_caption text := nullif(btrim(coalesce(p_caption, '')), '');
  v_item jsonb;
  v_kind text;
  v_url text;
  v_thumb text;
  v_size bigint;
  v_duration integer;
  v_position integer := 0;
  v_photos integer := 0;
  v_videos integer := 0;
  v_status public.feed_post_status := 'visible';
  v_post_id uuid;
begin
  select * into v_settings from public.feed_settings where id = 1;
  if v_settings.id is null or not v_settings.enabled then
    raise exception 'feed_disabled';
  end if;
  if p_media is null or jsonb_typeof(p_media) <> 'array' then
    raise exception 'invalid_media';
  end if;
  if jsonb_array_length(p_media) = 0 then
    raise exception 'media_required';
  end if;
  if jsonb_array_length(p_media) > v_settings.max_photos + 1 then
    raise exception 'too_many_media';
  end if;
  if v_caption is not null and char_length(v_caption) > v_settings.max_caption_length then
    raise exception 'caption_too_long';
  end if;

  for v_item in select * from jsonb_array_elements(p_media)
  loop
    begin
      v_kind := v_item ->> 'kind';
      v_url := v_item ->> 'url';
      v_thumb := nullif(v_item ->> 'thumb_url', '');
      v_size := nullif(v_item ->> 'size_bytes', '')::bigint;
      v_duration := nullif(v_item ->> 'duration_ms', '')::integer;
    exception when others then
      raise exception 'invalid_media';
    end;

    if v_kind is null or v_kind not in ('photo', 'video') then
      raise exception 'invalid_media';
    end if;
    if v_url is null or not public.feed_media_owned(v_url, v_uid) then
      raise exception 'media_not_owned';
    end if;
    if v_thumb is not null and not public.feed_media_owned(v_thumb, v_uid) then
      raise exception 'media_not_owned';
    end if;

    if v_kind = 'photo' then
      v_photos := v_photos + 1;
      if v_photos > v_settings.max_photos then
        raise exception 'too_many_photos';
      end if;
      if v_size is not null and v_size > v_settings.max_image_bytes then
        raise exception 'image_too_large';
      end if;
    else
      v_videos := v_videos + 1;
      if v_size is not null and v_size > v_settings.max_video_bytes then
        raise exception 'video_too_large';
      end if;
      if v_duration is not null and v_duration > v_settings.max_video_seconds * 1000 then
        raise exception 'video_too_long';
      end if;
    end if;
    v_position := v_position + 1;
  end loop;

  if v_videos > 1 or (v_videos = 1 and v_photos > 0) then
    raise exception 'invalid_media_mix';
  end if;
  if v_videos = 1 and v_duration is null then
    raise exception 'video_duration_required';
  end if;

  if v_caption is not null and public.feed_text_flag(v_caption) then
    v_status := 'under_review';
  end if;

  insert into public.feed_posts (user_id, caption, status)
  values (v_uid, v_caption, v_status)
  returning id into v_post_id;

  v_position := 0;
  for v_item in select * from jsonb_array_elements(p_media)
  loop
    insert into public.feed_media (
      post_id, position, kind, url, thumb_url, width, height, duration_ms, size_bytes
    )
    values (
      v_post_id,
      v_position,
      (v_item ->> 'kind')::public.feed_media_kind,
      v_item ->> 'url',
      nullif(v_item ->> 'thumb_url', ''),
      nullif(v_item ->> 'width', '')::integer,
      nullif(v_item ->> 'height', '')::integer,
      nullif(v_item ->> 'duration_ms', '')::integer,
      nullif(v_item ->> 'size_bytes', '')::bigint
    );
    v_position := v_position + 1;
  end loop;

  return jsonb_build_object('id', v_post_id, 'status', v_status);
end;
$$;

revoke all on function public.feed_create_post(text, jsonb) from public, anon;
grant execute on function public.feed_create_post(text, jsonb) to authenticated, service_role;

create or replace function public.feed_edit_caption(p_post_id uuid, p_caption text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_settings public.feed_settings;
  v_caption text := nullif(btrim(coalesce(p_caption, '')), '');
  v_status public.feed_post_status;
begin
  select * into v_settings from public.feed_settings where id = 1;
  if v_caption is not null and char_length(v_caption) > v_settings.max_caption_length then
    raise exception 'caption_too_long';
  end if;
  select status into v_status from public.feed_posts
  where id = p_post_id and user_id = v_uid;
  if not found then
    raise exception 'post_not_found';
  end if;
  if v_status not in ('visible', 'under_review') then
    raise exception 'post_not_editable';
  end if;
  update public.feed_posts
     set caption = v_caption,
         status = case
           when v_status = 'visible' and v_caption is not null
                and public.feed_text_flag(v_caption) then 'under_review'::public.feed_post_status
           else status
         end
   where id = p_post_id;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.feed_edit_caption(uuid, text) from public, anon;
grant execute on function public.feed_edit_caption(uuid, text) to authenticated, service_role;

create or replace function public.feed_delete_post(p_post_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
begin
  update public.feed_posts
     set status = 'deleted',
         removed_at = now(),
         updated_at = now()
   where id = p_post_id and user_id = v_uid and status <> 'deleted';
  if not found then
    raise exception 'post_not_found';
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.feed_delete_post(uuid) from public, anon;
grant execute on function public.feed_delete_post(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Beğeni ve yorum
-- ---------------------------------------------------------------------------

create or replace function public.feed_like(p_post_id uuid, p_like boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_author uuid;
  v_liked boolean;
  v_count integer;
begin
  select user_id into v_author
  from public.feed_posts
  where id = p_post_id and status = 'visible';
  if not found then
    raise exception 'post_not_found';
  end if;
  if v_author <> v_uid and public.feed_blocked(v_uid, v_author) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if coalesce(p_like, true) then
    insert into public.feed_likes (post_id, user_id)
    values (p_post_id, v_uid)
    on conflict (post_id, user_id) do nothing;
  else
    delete from public.feed_likes
    where post_id = p_post_id and user_id = v_uid;
  end if;

  select exists (
    select 1 from public.feed_likes
    where post_id = p_post_id and user_id = v_uid
  ) into v_liked;
  select count(*)::int into v_count
  from public.feed_likes where post_id = p_post_id;

  return jsonb_build_object('liked', v_liked, 'like_count', v_count);
end;
$$;

revoke all on function public.feed_like(uuid, boolean) from public, anon;
grant execute on function public.feed_like(uuid, boolean) to authenticated, service_role;

create or replace function public.feed_list_comments(p_post_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_author uuid;
  v_status public.feed_post_status;
  v_items jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select user_id, status into v_author, v_status
  from public.feed_posts where id = p_post_id;
  if not found then
    raise exception 'post_not_found';
  end if;
  if v_status <> 'visible' and v_author <> v_uid then
    raise exception 'post_not_found';
  end if;
  if v_author <> v_uid and public.feed_blocked(v_uid, v_author) then
    raise exception 'post_not_found';
  end if;

  select coalesce(jsonb_agg(item order by created_at asc, id asc), '[]'::jsonb)
  into v_items
  from (
    select c.created_at, c.id,
      jsonb_build_object(
        'id', c.id,
        'user_id', c.user_id,
        'username', pr.username,
        'avatar_url', pr.avatar_url,
        'body', c.body,
        'parent_id', c.parent_id,
        'is_owner', c.user_id = v_uid,
        'created_at', c.created_at
      ) as item
    from public.feed_comments c
    join public.profiles pr on pr.id = c.user_id
    where c.post_id = p_post_id
      and (
        c.user_id = v_uid
        or not public.feed_blocked(v_uid, c.user_id)
      )
  ) s;

  return jsonb_build_object('items', v_items);
end;
$$;

revoke all on function public.feed_list_comments(uuid) from public, anon;
grant execute on function public.feed_list_comments(uuid) to authenticated, service_role;

create or replace function public.feed_add_comment(
  p_post_id uuid,
  p_body text,
  p_parent_id uuid default null,
  p_client_key uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_settings public.feed_settings;
  v_author uuid;
  v_body text := btrim(coalesce(p_body, ''));
  v_existing uuid;
  v_id uuid;
  v_count integer;
  v_parent public.feed_comments;
begin
  select * into v_settings from public.feed_settings where id = 1;
  if char_length(v_body) = 0 then
    raise exception 'comment_empty';
  end if;
  if char_length(v_body) > v_settings.max_comment_length then
    raise exception 'comment_too_long';
  end if;

  select user_id into v_author
  from public.feed_posts where id = p_post_id and status = 'visible';
  if not found then
    raise exception 'post_not_found';
  end if;
  if v_author <> v_uid and public.feed_blocked(v_uid, v_author) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_parent_id is not null then
    select * into v_parent from public.feed_comments where id = p_parent_id;
    if not found or v_parent.post_id <> p_post_id then
      raise exception 'invalid_parent';
    end if;
    if v_parent.parent_id is not null then
      raise exception 'invalid_parent';
    end if;
  end if;

  if p_client_key is not null then
    select id into v_existing from public.feed_comments
    where user_id = v_uid and client_key = p_client_key;
    if found then
      select count(*)::int into v_count from public.feed_comments where post_id = p_post_id;
      return jsonb_build_object('id', v_existing, 'comment_count', v_count, 'duplicate', true);
    end if;
  end if;

  select id into v_existing from public.feed_comments
  where user_id = v_uid and post_id = p_post_id and body = v_body
    and created_at > now() - interval '10 seconds'
  limit 1;
  if found then
    select count(*)::int into v_count from public.feed_comments where post_id = p_post_id;
    return jsonb_build_object('id', v_existing, 'comment_count', v_count, 'duplicate', true);
  end if;

  insert into public.feed_comments (post_id, user_id, parent_id, body, client_key)
  values (p_post_id, v_uid, p_parent_id, v_body, p_client_key)
  returning id into v_id;

  select count(*)::int into v_count from public.feed_comments where post_id = p_post_id;
  return jsonb_build_object('id', v_id, 'comment_count', v_count);
end;
$$;

revoke all on function public.feed_add_comment(uuid, text, uuid, uuid) from public, anon;
grant execute on function public.feed_add_comment(uuid, text, uuid, uuid) to authenticated, service_role;

create or replace function public.feed_delete_comment(p_comment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_comment public.feed_comments;
  v_post_author uuid;
begin
  select * into v_comment from public.feed_comments where id = p_comment_id;
  if not found then
    raise exception 'comment_not_found';
  end if;
  select user_id into v_post_author from public.feed_posts where id = v_comment.post_id;
  if v_comment.user_id <> v_uid and v_post_author <> v_uid then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.feed_comments where id = p_comment_id;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.feed_delete_comment(uuid) from public, anon;
grant execute on function public.feed_delete_comment(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- İçerik şikâyeti (mevcut reports tablosu + içerik bağı)
-- ---------------------------------------------------------------------------

create or replace function public.report_feed_content(
  p_content_type text,
  p_content_id uuid,
  p_reason public.report_reason,
  p_details text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_author uuid;
  v_post_id uuid;
  v_status public.feed_post_status;
  v_details text := nullif(btrim(coalesce(p_details, '')), '');
  v_report_id uuid;
  v_severe boolean := p_reason::text in (
    'child_safety', 'non_consensual', 'sexual_content', 'threats', 'minor_suspicion'
  );
begin
  if p_content_type not in ('feed_post', 'feed_comment') then
    raise exception 'invalid_content_type';
  end if;

  if p_content_type = 'feed_post' then
    select user_id, status into v_author, v_status
    from public.feed_posts where id = p_content_id;
    v_post_id := p_content_id;
  else
    select c.user_id, p.status, c.post_id into v_author, v_status, v_post_id
    from public.feed_comments c
    join public.feed_posts p on p.id = c.post_id
    where c.id = p_content_id;
  end if;

  if v_author is null then
    raise exception 'content_not_found';
  end if;
  if v_status <> 'visible' then
    raise exception 'content_not_available';
  end if;
  if v_author = v_uid then
    raise exception 'cannot_report_self';
  end if;
  if public.feed_blocked(v_uid, v_author) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_details is not null and char_length(v_details) > 1000 then
    raise exception 'details_too_long';
  end if;

  insert into public.reports (
    reporter_id, reported_user_id, reason, details, content_type, content_id
  )
  values (v_uid, v_author, p_reason, v_details, p_content_type, p_content_id)
  on conflict do nothing
  returning id into v_report_id;

  if v_report_id is null then
    return jsonb_build_object('status', 'duplicate');
  end if;

  update public.feed_posts
     set report_count = report_count + 1,
         status = case
           when v_severe and status = 'visible' then 'under_review'::public.feed_post_status
           else status
         end
   where id = v_post_id;

  return jsonb_build_object('status', 'received', 'under_review', v_severe);
end;
$$;

revoke all on function public.report_feed_content(text, uuid, public.report_reason, text) from public, anon;
grant execute on function public.report_feed_content(text, uuid, public.report_reason, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Arkadaşlık
-- ---------------------------------------------------------------------------

create or replace function public.friend_state(p_other_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.friendships;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_other_id is null then
    raise exception 'invalid_user';
  end if;
  if p_other_id = v_uid then
    return jsonb_build_object('state', 'self');
  end if;
  if public.feed_blocked(v_uid, p_other_id) then
    return jsonb_build_object('state', 'blocked');
  end if;
  select * into v_row from public.friendships
  where status in ('pending', 'accepted')
    and (
      (requester_id = v_uid and addressee_id = p_other_id)
      or (requester_id = p_other_id and addressee_id = v_uid)
    )
  limit 1;
  if not found then
    return jsonb_build_object('state', 'none');
  end if;
  if v_row.status = 'accepted' then
    return jsonb_build_object('state', 'friends', 'request_id', v_row.id);
  end if;
  if v_row.requester_id = v_uid then
    return jsonb_build_object('state', 'outgoing', 'request_id', v_row.id);
  end if;
  return jsonb_build_object('state', 'incoming', 'request_id', v_row.id);
end;
$$;

revoke all on function public.friend_state(uuid) from public, anon;
grant execute on function public.friend_state(uuid) to authenticated, service_role;

create or replace function public.friend_send_request(p_target_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_target_status public.account_status;
  v_username text;
  v_request public.friendships;
  v_lang text;
  v_state jsonb;
begin
  if p_target_id is null then
    raise exception 'invalid_user';
  end if;
  if p_target_id = v_uid then
    raise exception 'cannot_friend_self';
  end if;
  select status into v_target_status from public.profiles_private where user_id = p_target_id;
  if v_target_status is null then
    raise exception 'user_not_found';
  end if;
  if v_target_status <> 'active' then
    raise exception 'user_not_available';
  end if;
  if public.feed_blocked(v_uid, p_target_id) then
    raise exception 'blocked' using errcode = '42501';
  end if;

  insert into public.friendships (requester_id, addressee_id, status)
  values (v_uid, p_target_id, 'pending')
  on conflict do nothing
  returning * into v_request;

  if v_request.id is null then
    return public.friend_state(p_target_id);
  end if;

  select username into v_username from public.profiles where id = v_uid;
  select language into v_lang from public.profiles_private where user_id = p_target_id;

  if coalesce((select friend_requests from public.push_preferences where user_id = p_target_id), true)
     and exists (
       select 1 from public.push_devices
       where user_id = p_target_id and not disabled
     ) then
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      p_target_id,
      'friend_request',
      'friend_request:' || v_request.id::text,
      jsonb_build_object(
        'title', case when v_lang = 'tr' then 'Yeni arkadaşlık isteği' else 'New friend request' end,
        'body', case
          when v_lang = 'tr' then '@' || coalesce(v_username, 'Sigo') || ' sana arkadaşlık isteği gönderdi.'
          else '@' || coalesce(v_username, 'Sigo') || ' sent you a friend request.'
        end,
        'data', jsonb_build_object(
          'deep_link', '/friends',
          'type', 'friend_request',
          'request_id', v_request.id::text,
          'user_id', v_uid::text
        )
      )
    )
    on conflict (dedupe_key) do nothing;
  end if;

  return jsonb_build_object('state', 'outgoing', 'request_id', v_request.id);
end;
$$;

revoke all on function public.friend_send_request(uuid) from public, anon;
grant execute on function public.friend_send_request(uuid) to authenticated, service_role;

create or replace function public.friend_respond(p_request_id uuid, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_row public.friendships;
begin
  select * into v_row from public.friendships
  where id = p_request_id and addressee_id = v_uid and status = 'pending';
  if not found then
    raise exception 'request_not_found';
  end if;
  if public.feed_blocked(v_uid, v_row.requester_id) then
    raise exception 'blocked' using errcode = '42501';
  end if;

  update public.friendships
     set status = case
           when coalesce(p_accept, false) then 'accepted'::public.friendship_status
           else 'declined'::public.friendship_status
         end,
         responded_at = now(),
         updated_at = now()
   where id = p_request_id;

  return jsonb_build_object(
    'state', case when coalesce(p_accept, false) then 'friends' else 'none' end,
    'request_id', p_request_id
  );
end;
$$;

revoke all on function public.friend_respond(uuid, boolean) from public, anon;
grant execute on function public.friend_respond(uuid, boolean) to authenticated, service_role;

create or replace function public.friend_cancel(p_target_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
begin
  update public.friendships
     set status = 'cancelled',
         responded_at = now(),
         updated_at = now()
   where requester_id = v_uid and addressee_id = p_target_id and status = 'pending';
  if not found then
    raise exception 'request_not_found';
  end if;
  return jsonb_build_object('state', 'none');
end;
$$;

revoke all on function public.friend_cancel(uuid) from public, anon;
grant execute on function public.friend_cancel(uuid) to authenticated, service_role;

create or replace function public.friend_remove(p_target_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
begin
  update public.friendships
     set status = 'removed',
         responded_at = now(),
         updated_at = now()
   where status = 'accepted'
     and (
       (requester_id = v_uid and addressee_id = p_target_id)
       or (requester_id = p_target_id and addressee_id = v_uid)
     );
  if not found then
    raise exception 'friendship_not_found';
  end if;
  return jsonb_build_object('state', 'none');
end;
$$;

revoke all on function public.friend_remove(uuid) from public, anon;
grant execute on function public.friend_remove(uuid) to authenticated, service_role;

create or replace function public.friend_list(p_kind text default 'friends')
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
  if p_kind not in ('friends', 'incoming', 'outgoing') then
    raise exception 'invalid_kind';
  end if;

  if p_kind = 'friends' then
    select coalesce(jsonb_agg(item order by created_at desc), '[]'::jsonb) into v_items
    from (
      select f.responded_at as created_at,
        jsonb_build_object(
          'request_id', f.id,
          'user_id', pr.id,
          'username', pr.username,
          'avatar_url', pr.avatar_url,
          'since', f.responded_at,
          'state', 'friends'
        ) as item
      from public.friendships f
      join public.profiles pr
        on pr.id = case when f.requester_id = v_uid then f.addressee_id else f.requester_id end
      where f.status = 'accepted'
        and (f.requester_id = v_uid or f.addressee_id = v_uid)
    ) s;
  elsif p_kind = 'incoming' then
    select coalesce(jsonb_agg(item order by created_at desc), '[]'::jsonb) into v_items
    from (
      select f.created_at,
        jsonb_build_object(
          'request_id', f.id,
          'user_id', pr.id,
          'username', pr.username,
          'avatar_url', pr.avatar_url,
          'created_at', f.created_at,
          'state', 'incoming'
        ) as item
      from public.friendships f
      join public.profiles pr on pr.id = f.requester_id
      where f.status = 'pending' and f.addressee_id = v_uid
    ) s;
  else
    select coalesce(jsonb_agg(item order by created_at desc), '[]'::jsonb) into v_items
    from (
      select f.created_at,
        jsonb_build_object(
          'request_id', f.id,
          'user_id', pr.id,
          'username', pr.username,
          'avatar_url', pr.avatar_url,
          'created_at', f.created_at,
          'state', 'outgoing'
        ) as item
      from public.friendships f
      join public.profiles pr on pr.id = f.addressee_id
      where f.status = 'pending' and f.requester_id = v_uid
    ) s;
  end if;

  return jsonb_build_object('items', coalesce(v_items, '[]'::jsonb));
end;
$$;

revoke all on function public.friend_list(text) from public, anon;
grant execute on function public.friend_list(text) to authenticated, service_role;

-- Engel eklendiğinde bekleyen/kurulu arkadaşlık kaldırılır
create or replace function public.friendships_after_block()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.friendships
     set status = 'removed',
         responded_at = now(),
         updated_at = now()
   where status in ('pending', 'accepted')
     and (
       (requester_id = new.blocker_id and addressee_id = new.blocked_id)
       or (requester_id = new.blocked_id and addressee_id = new.blocker_id)
     );
  return new;
end;
$$;

drop trigger if exists blocks_friendship_cleanup on public.blocks;
create trigger blocks_friendship_cleanup
after insert on public.blocks
for each row execute function public.friendships_after_block();

-- Hesap silindiğinde (profil satırı kaldırılırken) içerik ve arkadaşlık temizliği
create or replace function public.feed_cleanup_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from public.feed_comments where user_id = old.id;
  delete from public.feed_likes where user_id = old.id;
  delete from public.friendships where requester_id = old.id or addressee_id = old.id;
  delete from public.feed_posts where user_id = old.id;
  return old;
end;
$$;

drop trigger if exists profiles_feed_cleanup on public.profiles;
create trigger profiles_feed_cleanup
before delete on public.profiles
for each row execute function public.feed_cleanup_user();

-- ---------------------------------------------------------------------------
-- Bildirim tercihleri (arkadaşlık isteği dahil)
-- ---------------------------------------------------------------------------

create or replace function public.get_push_preferences()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_weekly boolean;
  v_friend boolean;
  v_devices int;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select weekly_wealth, friend_requests into v_weekly, v_friend
  from public.push_preferences
  where user_id = v_uid;

  select count(*)::int into v_devices
  from public.push_devices
  where user_id = v_uid and not disabled;

  return jsonb_build_object(
    'weekly_wealth', coalesce(v_weekly, true),
    'friend_requests', coalesce(v_friend, true),
    'active_devices', v_devices
  );
end;
$$;

revoke all on function public.get_push_preferences() from public, anon;
grant execute on function public.get_push_preferences() to authenticated, service_role;

create or replace function public.set_friend_request_push(p_enabled boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  insert into public.push_preferences (user_id, friend_requests, updated_at)
  values (v_uid, coalesce(p_enabled, true), now())
  on conflict (user_id) do update
    set friend_requests = coalesce(excluded.friend_requests, true),
        updated_at = now();
  return jsonb_build_object('ok', true, 'friend_requests', coalesce(p_enabled, true));
end;
$$;

revoke all on function public.set_friend_request_push(boolean) from public, anon;
grant execute on function public.set_friend_request_push(boolean) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Yönetim
-- ---------------------------------------------------------------------------

create or replace function public.get_feed_settings()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'enabled', enabled,
    'max_photos', max_photos,
    'max_image_bytes', max_image_bytes,
    'max_video_bytes', max_video_bytes,
    'max_video_seconds', max_video_seconds,
    'max_caption_length', max_caption_length,
    'max_comment_length', max_comment_length,
    'preview_seconds', preview_seconds
  )
  from public.feed_settings
  where id = 1;
$$;

revoke all on function public.get_feed_settings() from public, anon;
grant execute on function public.get_feed_settings() to authenticated, service_role;

create or replace function public.admin_feed_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.feed_settings;
  v_visible bigint;
  v_review bigint;
  v_removed bigint;
  v_posts_7d bigint;
  v_reports_open bigint;
  v_reports_total bigint;
  v_pending_friends bigint;
begin
  perform public.admin_require('feed.view');

  select * into v_settings from public.feed_settings where id = 1;
  select count(*) into v_visible from public.feed_posts where status = 'visible';
  select count(*) into v_review from public.feed_posts where status = 'under_review';
  select count(*) into v_removed from public.feed_posts where status = 'removed';
  select count(*) into v_posts_7d
  from public.feed_posts where created_at > now() - interval '7 days';
  select count(*) into v_reports_open
  from public.reports where content_id is not null and status in ('open', 'reviewing');
  select count(*) into v_reports_total
  from public.reports where content_id is not null;
  select count(*) into v_pending_friends
  from public.friendships where status = 'pending';

  return jsonb_build_object(
    'settings', to_jsonb(v_settings),
    'counts', jsonb_build_object(
      'visible', v_visible,
      'under_review', v_review,
      'removed', v_removed,
      'posts_7d', v_posts_7d,
      'reports_open', v_reports_open,
      'reports_total', v_reports_total,
      'pending_friend_requests', v_pending_friends
    )
  );
end;
$$;

revoke all on function public.admin_feed_overview() from public, anon;
grant execute on function public.admin_feed_overview() to authenticated;

create or replace function public.admin_list_feed_posts(
  p_status text default null,
  p_search text default null,
  p_cursor timestamptz default null,
  p_cursor_id uuid default null,
  p_limit integer default 30
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 30), 1), 100);
  v_items jsonb;
  v_next jsonb;
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
begin
  perform public.admin_require('feed.view');
  if p_status is not null and p_status not in ('visible', 'under_review', 'removed', 'deleted') then
    raise exception 'invalid_status';
  end if;
  if (p_cursor is null) <> (p_cursor_id is null) then
    raise exception 'invalid_cursor';
  end if;

  with candidates as (
    select p.id, p.created_at
    from public.feed_posts p
    join public.profiles pr on pr.id = p.user_id
    where (p_status is null or p.status::text = p_status)
      and (v_search is null
           or pr.username ilike '%' || v_search || '%'
           or coalesce(p.caption, '') ilike '%' || v_search || '%')
      and (p_cursor is null or (p.created_at, p.id) < (p_cursor, p_cursor_id))
    order by p.created_at desc, p.id desc
    limit v_limit + 1
  ),
  page as (
    select id, created_at from candidates
    order by created_at desc, id desc
    limit v_limit
  )
  select
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'user_id', p.user_id,
          'username', pr.username,
          'avatar_url', pr.avatar_url,
          'caption', p.caption,
          'status', p.status,
          'report_count', p.report_count,
          'created_at', p.created_at,
          'removed_at', p.removed_at,
          'removal_reason', p.removal_reason,
          'like_count', (select count(*) from public.feed_likes l where l.post_id = p.id),
          'comment_count', (select count(*) from public.feed_comments c where c.post_id = p.id),
          'media_count', (select count(*) from public.feed_media m where m.post_id = p.id),
          'media', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'kind', m.kind,
                'url', m.url,
                'thumb_url', m.thumb_url,
                'duration_ms', m.duration_ms
              )
              order by m.position
            )
            from public.feed_media m where m.post_id = p.id
          ), '[]'::jsonb)
        )
        order by p.created_at desc, p.id desc
      )
      from page
      join public.feed_posts p on p.id = page.id
      join public.profiles pr on pr.id = p.user_id
    ), '[]'::jsonb),
    case
      when (select count(*) from candidates) > v_limit then
        (
          select jsonb_build_object('created_at', page.created_at, 'id', page.id)
          from page
          order by page.created_at asc, page.id asc
          limit 1
        )
      else null
    end
  into v_items, v_next;

  return jsonb_build_object('items', v_items, 'next_cursor', v_next);
end;
$$;

revoke all on function public.admin_list_feed_posts(text, text, timestamptz, uuid, integer) from public, anon;
grant execute on function public.admin_list_feed_posts(text, text, timestamptz, uuid, integer) to authenticated;

create or replace function public.admin_feed_post_detail(p_post_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_post jsonb;
  v_reports jsonb;
begin
  perform public.admin_require('feed.view');

  select jsonb_build_object(
    'id', p.id,
    'user_id', p.user_id,
    'username', pr.username,
    'avatar_url', pr.avatar_url,
    'caption', p.caption,
    'status', p.status,
    'report_count', p.report_count,
    'created_at', p.created_at,
    'removed_at', p.removed_at,
    'removal_reason', p.removal_reason,
    'account_status', pp.status,
    'like_count', (select count(*) from public.feed_likes l where l.post_id = p.id),
    'comment_count', (select count(*) from public.feed_comments c where c.post_id = p.id),
    'media', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'kind', m.kind,
          'url', m.url,
          'thumb_url', m.thumb_url,
          'width', m.width,
          'height', m.height,
          'duration_ms', m.duration_ms
        )
        order by m.position
      )
      from public.feed_media m where m.post_id = p.id
    ), '[]'::jsonb)
  ) into v_post
  from public.feed_posts p
  join public.profiles pr on pr.id = p.user_id
  left join public.profiles_private pp on pp.user_id = p.user_id
  where p.id = p_post_id;

  if v_post is null then
    raise exception 'post_not_found';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', r.id,
      'reporter_id', r.reporter_id,
      'reporter_username', rp.username,
      'reason', r.reason,
      'details', r.details,
      'status', r.status,
      'content_type', r.content_type,
      'created_at', r.created_at
    )
    order by r.created_at desc
  ), '[]'::jsonb) into v_reports
  from public.reports r
  left join public.profiles rp on rp.id = r.reporter_id
  where r.content_id = p_post_id;

  return v_post || jsonb_build_object('reports', v_reports);
end;
$$;

revoke all on function public.admin_feed_post_detail(uuid) from public, anon;
grant execute on function public.admin_feed_post_detail(uuid) to authenticated;

create or replace function public.admin_set_feed_post_status(
  p_post_id uuid,
  p_action text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before jsonb;
  v_after jsonb;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_new public.feed_post_status;
  v_current public.feed_post_status;
begin
  perform public.admin_require('feed.moderate');
  if p_action not in ('remove', 'restore', 'review') then
    raise exception 'invalid_action';
  end if;
  if p_action = 'remove' and (v_reason is null or char_length(v_reason) < 3) then
    raise exception 'reason_required';
  end if;

  select to_jsonb(p), p.status into v_before, v_current
  from public.feed_posts p where p.id = p_post_id;
  if v_before is null then
    raise exception 'post_not_found';
  end if;
  if v_current = 'deleted' then
    raise exception 'post_deleted';
  end if;

  v_new := case p_action
    when 'remove' then 'removed'
    when 'restore' then 'visible'
    else 'under_review'
  end;

  update public.feed_posts
     set status = v_new,
         removed_at = case when v_new in ('removed', 'deleted') then now() else null end,
         removed_by = case when v_new in ('removed', 'deleted') then (select auth.uid()) else null end,
         removal_reason = case when v_new = 'removed' then v_reason else null end,
         updated_at = now()
   where id = p_post_id;

  select to_jsonb(p) into v_after from public.feed_posts p where p.id = p_post_id;

  perform public.admin_log(
    'feed.post.' || p_action,
    'feed_posts',
    p_post_id::text,
    v_before,
    v_after,
    v_reason
  );

  return v_after;
end;
$$;

revoke all on function public.admin_set_feed_post_status(uuid, text, text) from public, anon;
grant execute on function public.admin_set_feed_post_status(uuid, text, text) to authenticated;

create or replace function public.admin_update_feed_settings(
  p_enabled boolean,
  p_max_photos integer,
  p_max_image_bytes integer,
  p_max_video_bytes integer,
  p_max_video_seconds integer,
  p_max_caption_length integer,
  p_max_comment_length integer,
  p_preview_seconds integer,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before jsonb;
  v_after jsonb;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.admin_require('feed.manage');
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;
  if p_max_photos is null or p_max_photos not between 1 and 20 then
    raise exception 'invalid_limits';
  end if;
  if p_max_image_bytes is null or p_max_image_bytes not between 102400 and 20971520 then
    raise exception 'invalid_limits';
  end if;
  if p_max_video_bytes is null or p_max_video_bytes not between 1048576 and 209715200 then
    raise exception 'invalid_limits';
  end if;
  if p_max_video_seconds is null or p_max_video_seconds not between 5 and 600 then
    raise exception 'invalid_limits';
  end if;
  if p_max_caption_length is null or p_max_caption_length not between 10 and 4000 then
    raise exception 'invalid_limits';
  end if;
  if p_max_comment_length is null or p_max_comment_length not between 1 and 2000 then
    raise exception 'invalid_limits';
  end if;
  if p_preview_seconds is null or p_preview_seconds not between 1 and 10 then
    raise exception 'invalid_limits';
  end if;

  select to_jsonb(s) into v_before from public.feed_settings s where s.id = 1;

  update public.feed_settings
     set enabled = coalesce(p_enabled, true),
         max_photos = p_max_photos,
         max_image_bytes = p_max_image_bytes,
         max_video_bytes = p_max_video_bytes,
         max_video_seconds = p_max_video_seconds,
         max_caption_length = p_max_caption_length,
         max_comment_length = p_max_comment_length,
         preview_seconds = p_preview_seconds,
         updated_at = now(),
         updated_by = (select auth.uid())
   where id = 1;

  select to_jsonb(s) into v_after from public.feed_settings s where s.id = 1;

  perform public.admin_log(
    'feed.settings',
    'feed_settings',
    '1',
    v_before,
    v_after,
    v_reason
  );

  return v_after;
end;
$$;

revoke all on function public.admin_update_feed_settings(boolean, integer, integer, integer, integer, integer, integer, integer, text) from public, anon;
grant execute on function public.admin_update_feed_settings(boolean, integer, integer, integer, integer, integer, integer, integer, text) to authenticated;

create or replace function public.admin_list_feed_reports(
  p_status text default null,
  p_cursor timestamptz default null,
  p_cursor_id uuid default null,
  p_limit integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_items jsonb;
  v_next jsonb;
begin
  perform public.admin_require('feed.view');
  if p_status is not null and p_status not in ('open', 'reviewing', 'resolved', 'dismissed', 'closed') then
    raise exception 'invalid_status';
  end if;

  with candidates as (
    select r.id, r.created_at
    from public.reports r
    where r.content_id is not null
      and (p_status is null or r.status::text = p_status)
      and (p_cursor is null or (r.created_at, r.id) < (p_cursor, p_cursor_id))
    order by r.created_at desc, r.id desc
    limit v_limit + 1
  ),
  page as (
    select id, created_at from candidates
    order by created_at desc, id desc
    limit v_limit
  )
  select
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', r.id,
          'content_type', r.content_type,
          'content_id', r.content_id,
          'reason', r.reason,
          'details', r.details,
          'status', r.status,
          'created_at', r.created_at,
          'reporter_id', r.reporter_id,
          'reporter_username', rp.username,
          'reported_user_id', r.reported_user_id,
          'reported_username', up.username,
          'content_text', case
            when r.content_type = 'feed_post' then fp.caption
            else fc.body
          end,
          'content_status', fp.status,
          'content_media', case
            when r.content_type = 'feed_post' then (
              select coalesce(jsonb_agg(
                jsonb_build_object('kind', m.kind, 'url', m.url, 'thumb_url', m.thumb_url)
                order by m.position
              ), '[]'::jsonb)
              from public.feed_media m where m.post_id = fp.id
            )
            else '[]'::jsonb
          end
        )
        order by r.created_at desc, r.id desc
      )
      from page
      join public.reports r on r.id = page.id
      left join public.profiles rp on rp.id = r.reporter_id
      left join public.profiles up on up.id = r.reported_user_id
      left join public.feed_posts fp
        on r.content_type = 'feed_post' and fp.id = r.content_id
      left join public.feed_comments fc
        on r.content_type = 'feed_comment' and fc.id = r.content_id
    ), '[]'::jsonb),
    case
      when (select count(*) from candidates) > v_limit then
        (
          select jsonb_build_object('created_at', page.created_at, 'id', page.id)
          from page
          order by page.created_at asc, page.id asc
          limit 1
        )
      else null
    end
  into v_items, v_next;

  return jsonb_build_object('items', v_items, 'next_cursor', v_next);
end;
$$;

revoke all on function public.admin_list_feed_reports(text, timestamptz, uuid, integer) from public, anon;
grant execute on function public.admin_list_feed_reports(text, timestamptz, uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Yetkiler
-- ---------------------------------------------------------------------------

insert into public.admin_permissions_catalog (permission, description)
values
  ('feed.view', 'Keşfet gönderilerini ve şikâyetlerini görüntüleme'),
  ('feed.moderate', 'Keşfet gönderilerini kaldırma/onaylama'),
  ('feed.manage', 'Keşfet içerik limitlerini ve ayarlarını yönetme')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
values
  ('super_admin', 'feed.view'),
  ('super_admin', 'feed.moderate'),
  ('super_admin', 'feed.manage'),
  ('admin', 'feed.view'),
  ('admin', 'feed.moderate'),
  ('admin', 'feed.manage'),
  ('moderator', 'feed.view'),
  ('moderator', 'feed.moderate'),
  ('support', 'feed.view')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Realtime (arkadaşlık durumu)
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'friendships'
    ) then
      alter publication supabase_realtime add table public.friendships;
    end if;
  end if;
end $$;

notify pgrst, 'reload schema';

commit;
