begin;

-- ---------------------------------------------------------------------------
-- Profil gönderi sekmeleri: profilden gizleme ve arşivleme
-- * profile_hidden_at: gönderi yalnızca sahibinin profilindeki "Gizlenenler"
--   sekmesinde görünür; genel akış ve ülke galerisindeki görünürlüğü sürer.
-- * archived_at: gönderi tüm herkese açık yüzeylerden kalkar (akış, ülke
--   galerisi, profil, keşif, arama, etkileşimler); sahibi "Arşiv" sekmesinden
--   geri yükleyebilir veya silebilir.
-- * Mevcut moderasyon durumları (visible/under_review/removed/deleted)
--   değişmez; böylece arşivden geri yükleme moderasyon incelemesini atlatmaz.
-- ---------------------------------------------------------------------------

alter table public.feed_posts
  add column if not exists profile_hidden_at timestamptz,
  add column if not exists archived_at timestamptz;

create index if not exists feed_posts_profile_hidden_idx
  on public.feed_posts (user_id, created_at desc, id desc)
  where profile_hidden_at is not null
    and archived_at is null
    and status in ('visible', 'under_review');

create index if not exists feed_posts_archived_idx
  on public.feed_posts (user_id, created_at desc, id desc)
  where archived_at is not null
    and status in ('visible', 'under_review');

create index if not exists feed_posts_public_active_idx
  on public.feed_posts (created_at desc, id desc)
  where status = 'visible' and archived_at is null;

comment on column public.feed_posts.profile_hidden_at is
  'Sahibi gönderiyi profilinden gizlediyse dolu; genel akış görünürlüğü değişmez.';
comment on column public.feed_posts.archived_at is
  'Sahibi gönderiyi arşivlediyse dolu; herkese açık tüm listelerden ve etkileşimlerden çıkar.';

-- ---------------------------------------------------------------------------
-- Akış payload'ı (ülke galerisi tanımı) — arşivlenen medya sahibi dışına
-- dönmez; yardımcı fonksiyon istemciye açık değildir.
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
      when p.user_id <> p_viewer
        and (p.status = 'removed' or p.archived_at is not null) then '[]'::jsonb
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

revoke all on function public.feed_post_json(uuid, uuid) from public, anon, authenticated;
grant execute on function public.feed_post_json(uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Akış listesi (ülke galerisi tanımı): arşivlenen her yerde listeden çıkar;
-- gizlenen yalnızca profil listesinden (p_user_id dolu) çıkar.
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
      and p.archived_at is null
      and (p_user_id is null or p.profile_hidden_at is null)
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

-- ---------------------------------------------------------------------------
-- Ülke galerisi listesi: arşivlenen gönderiler galeriden çıkar.
-- ---------------------------------------------------------------------------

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
      and p.archived_at is null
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

create or replace function public.feed_country_new_count(
  p_since timestamptz default null
)
returns integer
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_since is null then
    return 0;
  end if;

  select count(*)::integer
    into v_count
  from public.feed_posts p
  join public.profiles pr on pr.id = p.user_id
  join public.profiles_private pp
    on pp.user_id = p.user_id and pp.status = 'active'
  where p.status = 'visible'
    and p.archived_at is null
    and p.country_code is not null
    and p.user_id <> v_uid
    and p.created_at > p_since
    and p.created_at <= now()
    and not public.feed_blocked(v_uid, p.user_id);

  return coalesce(v_count, 0);
end;
$$;

revoke all on function public.feed_country_new_count(timestamptz) from public, anon;
grant execute on function public.feed_country_new_count(timestamptz) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Profil özeti: genel sayı gizlenen/arşivlenenleri dışarıda bırakır; sahibine
-- sekme sayıları da döner, başka kullanıcıya gizli sayılar sızmaz.
-- ---------------------------------------------------------------------------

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
  v_hidden integer := 0;
  v_archived integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_user_id is null then
    raise exception 'invalid_user';
  end if;
  if not public.feed_blocked(v_uid, p_user_id) then
    select
      count(*) filter (
        where p.archived_at is null
          and p.profile_hidden_at is null
          and (
            p.status = 'visible'
            or (p.status = 'under_review' and p.user_id = v_uid)
          )
      )::int,
      count(*) filter (
        where p.user_id = v_uid
          and p.archived_at is null
          and p.profile_hidden_at is not null
          and p.status in ('visible', 'under_review')
      )::int,
      count(*) filter (
        where p.user_id = v_uid
          and p.archived_at is not null
          and p.status in ('visible', 'under_review')
      )::int
    into v_count, v_hidden, v_archived
    from public.feed_posts p
    where p.user_id = p_user_id;
  end if;
  return jsonb_build_object(
    'post_count', v_count,
    'hidden_count', v_hidden,
    'archived_count', v_archived
  );
end;
$$;

revoke all on function public.feed_user_summary(uuid) from public, anon;
grant execute on function public.feed_user_summary(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Sahibinin gizlenen/arşivlenen sekme listesi
-- ---------------------------------------------------------------------------

create or replace function public.feed_profile_tab_list(
  p_tab text,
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
  v_tab text := lower(btrim(coalesce(p_tab, '')));
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 50);
  v_items jsonb;
  v_next jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_tab not in ('hidden', 'archived') then
    raise exception 'invalid_tab';
  end if;
  if (p_cursor is null) <> (p_cursor_id is null) then
    raise exception 'invalid_cursor';
  end if;

  with candidates as (
    select p.id, p.created_at
    from public.feed_posts p
    where p.user_id = v_uid
      and p.status in ('visible', 'under_review')
      and (
        (v_tab = 'hidden' and p.profile_hidden_at is not null and p.archived_at is null)
        or (v_tab = 'archived' and p.archived_at is not null)
      )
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

revoke all on function public.feed_profile_tab_list(text, timestamptz, uuid, integer) from public, anon;
grant execute on function public.feed_profile_tab_list(text, timestamptz, uuid, integer) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Sahip işlemleri: görünür / profilden gizli / arşivli
-- ---------------------------------------------------------------------------

create or replace function public.feed_set_post_state(p_post_id uuid, p_state text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_state text := lower(btrim(coalesce(p_state, '')));
begin
  if v_state not in ('visible', 'hidden', 'archived') then
    raise exception 'invalid_state';
  end if;

  update public.feed_posts
     set profile_hidden_at = case
           when v_state = 'hidden' then coalesce(profile_hidden_at, now())
           else null
         end,
         archived_at = case
           when v_state = 'archived' then coalesce(archived_at, now())
           else null
         end,
         updated_at = now()
   where id = p_post_id
     and user_id = v_uid
     and status in ('visible', 'under_review');

  if not found then
    if not exists (
      select 1 from public.feed_posts where id = p_post_id and user_id = v_uid
    ) then
      raise exception 'post_not_found';
    end if;
    raise exception 'post_not_editable';
  end if;

  return jsonb_build_object('ok', true, 'state', v_state);
end;
$$;

revoke all on function public.feed_set_post_state(uuid, text) from public, anon;
grant execute on function public.feed_set_post_state(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Gönderi detayı: arşivlenen gönderi sahibi dışındakilere kapalıdır.
-- ---------------------------------------------------------------------------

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
  if v_post.status = 'deleted' then
    raise exception 'post_not_found';
  end if;
  if v_post.archived_at is not null and v_post.user_id <> v_uid then
    raise exception 'post_not_found';
  end if;
  if v_post.status in ('removed', 'under_review')
     and v_post.user_id <> v_uid
     and not exists (
       select 1 from public.reports r
       where r.reporter_id = v_uid
         and r.content_type = 'feed_post'
         and r.content_id = p_post_id
     ) then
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

-- ---------------------------------------------------------------------------
-- Etkileşimler: arşivlenen gönderi görüntülenme/beğeni/yorum/şikâyet almaz.
-- ---------------------------------------------------------------------------

create or replace function public.feed_record_view(p_post_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_post public.feed_posts;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_post from public.feed_posts where id = p_post_id;
  if not found or v_post.status <> 'visible' or v_post.archived_at is not null then
    raise exception 'post_not_found';
  end if;

  if v_post.user_id <> v_uid and public.feed_blocked(v_uid, v_post.user_id) then
    raise exception 'post_not_found';
  end if;

  if v_post.user_id <> v_uid then
    insert into public.feed_post_views (post_id, viewer_id)
    values (p_post_id, v_uid)
    on conflict (post_id, viewer_id) do nothing;
  end if;

  select count(*)::int into v_count
  from public.feed_post_views v
  where v.post_id = p_post_id;

  return jsonb_build_object('view_count', v_count);
end;
$$;

revoke all on function public.feed_record_view(uuid) from public, anon;
grant execute on function public.feed_record_view(uuid) to authenticated, service_role;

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
  where id = p_post_id and status = 'visible' and archived_at is null;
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
  v_archived timestamptz;
  v_items jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select user_id, status, archived_at into v_author, v_status, v_archived
  from public.feed_posts where id = p_post_id;
  if not found then
    raise exception 'post_not_found';
  end if;
  if v_status <> 'visible' and v_author <> v_uid then
    raise exception 'post_not_found';
  end if;
  if v_archived is not null and v_author <> v_uid then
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
  from public.feed_posts where id = p_post_id and status = 'visible' and archived_at is null;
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
  v_archived timestamptz;
  v_details text := nullif(btrim(coalesce(p_details, '')), '');
  v_report_id uuid;
begin
  if p_content_type not in ('feed_post', 'feed_comment') then
    raise exception 'invalid_content_type';
  end if;

  if p_content_type = 'feed_post' then
    select user_id, status, archived_at into v_author, v_status, v_archived
    from public.feed_posts where id = p_content_id;
    v_post_id := p_content_id;
  else
    select c.user_id, p.status, p.archived_at, c.post_id
      into v_author, v_status, v_archived, v_post_id
    from public.feed_comments c
    join public.feed_posts p on p.id = c.post_id
    where c.id = p_content_id;
  end if;

  if v_author is null then
    raise exception 'content_not_found';
  end if;
  if v_status <> 'visible' or v_archived is not null then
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
     set report_count = report_count + 1
   where id = v_post_id;

  return jsonb_build_object('status', 'received', 'under_review', false);
end;
$$;

revoke all on function public.report_feed_content(text, uuid, public.report_reason, text) from public, anon;
grant execute on function public.report_feed_content(text, uuid, public.report_reason, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Hediye ve STAR etkileşimleri arşivlenen gönderide çalışmaz (tetikleyici
-- koruması büyük mevcut gönderim fonksiyonunu tekrar yazmadan engeller).
-- ---------------------------------------------------------------------------

create or replace function public.guard_archived_feed_post_gift()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.post_id is not null and exists (
    select 1 from public.feed_posts
    where id = new.post_id and archived_at is not null
  ) then
    raise exception 'invalid_post';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_archived_feed_post_gift() from public, anon, authenticated;

drop trigger if exists gift_transactions_guard_archived_post on public.gift_transactions;
create trigger gift_transactions_guard_archived_post
before insert on public.gift_transactions
for each row execute function public.guard_archived_feed_post_gift();

create or replace function public.guard_archived_post_star_rating()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'valid' and exists (
    select 1 from public.feed_posts
    where id = new.post_id and archived_at is not null
  ) then
    raise exception 'post_not_found';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_archived_post_star_rating() from public, anon, authenticated;

drop trigger if exists star_ratings_guard_archived_post on public.star_ratings;
create trigger star_ratings_guard_archived_post
before insert or update on public.star_ratings
for each row execute function public.guard_archived_post_star_rating();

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
  if v_post.archived_at is not null and v_post.user_id <> v_uid then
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
    and v_post.archived_at is null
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
      and p.archived_at is null
      and p.profile_hidden_at is null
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
      and p.archived_at is null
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
      and p.archived_at is null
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

notify pgrst, 'reload schema';

commit;
