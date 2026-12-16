begin;

-- ---------------------------------------------------------------------------
-- Ülke galerileri (Dünya Saati):
-- * feed_posts.country_code dolu olan gönderiler yalnızca ilgili ülkenin
--   galerisinde listelenir; genel Keşfet akışına karışmaz (profil listesi
--   kullanıcı filtreli olduğu için gönderilerini göstermeye devam eder).
-- * Ülke galerisi gönderileri mevcut feed beğeni/yorum/izlenme/şikâyet
--   altyapısını aynen kullanır; yeni bir sosyal tablo açılmaz.
-- * Eski iki parametreli feed_create_post imzası geriye dönük uyumluluk için
--   korunur; yeni istemci üç parametreli sürümü kullanır.
-- ---------------------------------------------------------------------------

alter table public.feed_posts
  add column if not exists country_code text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'feed_posts_country_code_check'
      and conrelid = 'public.feed_posts'::regclass
  ) then
    alter table public.feed_posts
      add constraint feed_posts_country_code_check
      check (country_code is null or country_code ~ '^[A-Z]{2}$');
  end if;
end;
$$;

create index if not exists feed_posts_country_idx
  on public.feed_posts (country_code, created_at desc, id desc)
  where status = 'visible' and country_code is not null;

comment on column public.feed_posts.country_code is
  'Ülke galerisine ait ISO 3166-1 alpha-2 kodu; genel akış gönderilerinde NULL.';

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
    'country_code', p.country_code,
    'created_at', p.created_at,
    'like_count', (select count(*) from public.feed_likes l where l.post_id = p.id),
    'comment_count', (select count(*) from public.feed_comments c where c.post_id = p.id),
    'view_count', (select count(*) from public.feed_post_views v where v.post_id = p.id),
    'liked_by_me', coalesce((
      select exists (
        select 1 from public.feed_likes l
        where l.post_id = p.id and l.user_id = p_viewer
      )
    ), false),
    'is_owner', p.user_id = p_viewer,
    'removal_reason', p.removal_reason,
    'my_report', (
      select jsonb_build_object(
        'status', r.status,
        'reason', r.reason,
        'created_at', r.created_at,
        'resolution', r.resolution,
        'resolved_at', r.resolved_at
      )
      from public.reports r
      where r.reporter_id = p_viewer
        and r.content_type = 'feed_post'
        and r.content_id = p.id
      order by r.created_at desc
      limit 1
    ),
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
    'media', case
      when p.status = 'removed' and p.user_id <> p_viewer then '[]'::jsonb
      else coalesce((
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
    end
  )
  from public.feed_posts p
  join public.profiles pr on pr.id = p.user_id
  left join public.star_rating_stats s on s.post_id = p.id
  where p.id = p_post_id
    and not public.feed_blocked(p.user_id, p_viewer);
$$;

revoke all on function public.feed_post_json(uuid, uuid) from public, anon;
grant execute on function public.feed_post_json(uuid, uuid) to authenticated, service_role;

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
        or (
          p.status = 'under_review'
          and (
            (p_user_id = v_uid and p.user_id = v_uid)
            or exists (
              select 1 from public.reports r
              where r.reporter_id = v_uid
                and r.content_type = 'feed_post'
                and r.content_id = p.id
            )
          )
        )
      )
      and (p_user_id is not null or p.country_code is null)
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

create or replace function public.feed_country_list(
  p_country_code text,
  p_cursor timestamptz default null,
  p_cursor_id uuid default null,
  p_limit integer default 24
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_country text := upper(btrim(coalesce(p_country_code, '')));
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 50);
  v_items jsonb;
  v_next jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_country !~ '^[A-Z]{2}$' then
    raise exception 'invalid_country';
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
        or (
          p.status = 'under_review'
          and (
            p.user_id = v_uid
            or exists (
              select 1 from public.reports r
              where r.reporter_id = v_uid
                and r.content_type = 'feed_post'
                and r.content_id = p.id
            )
          )
        )
      )
      and p.country_code = v_country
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

revoke all on function public.feed_country_list(text, timestamptz, uuid, integer) from public, anon;
grant execute on function public.feed_country_list(text, timestamptz, uuid, integer) to authenticated, service_role;

create or replace function public.feed_create_post(
  p_caption text,
  p_media jsonb,
  p_country_code text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_settings public.feed_settings;
  v_caption text := nullif(btrim(coalesce(p_caption, '')), '');
  v_country text := upper(btrim(coalesce(p_country_code, '')));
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
  if v_country = '' then
    v_country := null;
  end if;
  if v_country is not null and v_country !~ '^[A-Z]{2}$' then
    raise exception 'invalid_country';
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

  insert into public.feed_posts (user_id, caption, status, country_code)
  values (v_uid, v_caption, v_status, v_country)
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

revoke all on function public.feed_create_post(text, jsonb, text) from public, anon;
grant execute on function public.feed_create_post(text, jsonb, text) to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
