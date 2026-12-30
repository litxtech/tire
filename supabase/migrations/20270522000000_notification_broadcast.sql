-- 20270522000000_notification_broadcast.sql
-- Sigo Hesabı > Bildirimler > Toplu Bildirim:
--   * Yönetici başlık + açıklama + isteğe bağlı bağlantı + isteğe bağlı görselle
--     tüm kullanıcılara / kadınlara / erkeklere toplu bildirim gönderir.
--   * Her alıcıya notifications (kind='system', kaynak 'broadcast') satırı,
--     cihazı olanlara push_queue satırı yazılır. Gönderen: resmî @sigo hesabı.
--   * Okuyanlar notifications.read_at üzerinden raporlanır.
--   * Görseller için herkese açık 'notification-media' kovası açılır.

-- ---------------------------------------------------------------------------
-- 1) Tablo: gönderim kayıtları
-- ---------------------------------------------------------------------------
create table if not exists public.notification_broadcasts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  link text,
  image_url text,
  audience text not null default 'all',
  recipient_count integer not null default 0,
  push_count integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint notification_broadcasts_title_len check (char_length(title) between 1 and 100),
  constraint notification_broadcasts_body_len check (char_length(body) between 1 and 1000),
  constraint notification_broadcasts_audience_check check (audience in ('all', 'female', 'male')),
  constraint notification_broadcasts_link_len check (link is null or char_length(link) <= 500),
  constraint notification_broadcasts_image_len check (image_url is null or char_length(image_url) <= 1000)
);

create index if not exists notification_broadcasts_created_idx
  on public.notification_broadcasts (created_at desc);

create index if not exists notifications_broadcast_idx
  on public.notifications (entity_id, read_at)
  where entity_type = 'notification_broadcast';

alter table public.notification_broadcasts enable row level security;
revoke all on table public.notification_broadcasts from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) Hedef kitle: resmî toplu mesajla aynı uygunluk kuralı
--    (etkin kullanıcı, yönetici olmayan, @sigo hesabı hariç)
-- ---------------------------------------------------------------------------
create or replace function public.notification_broadcast_targets(p_audience text default 'all')
returns table (user_id uuid)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with params as (
    select lower(coalesce(nullif(btrim(p_audience), ''), 'all')) as audience,
           public.official_account_user('sigo') as official_id
  )
  select p.id as user_id
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  cross join params x
  where pp.status::text = 'active'
    and pp.role::text = 'user'
    and not exists (select 1 from public.admin_members am where am.user_id = p.id)
    and (x.official_id is null or p.id <> x.official_id)
    and (
      x.audience = 'all'
      or (x.audience in ('female', 'male') and lower(btrim(coalesce(p.gender, ''))) = x.audience)
    );
$$;

revoke all on function public.notification_broadcast_targets(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) Kitle sayıları (Tümü / Kadın / Erkek)
-- ---------------------------------------------------------------------------
create or replace function public.admin_notification_broadcast_audiences()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_all integer;
  v_female integer;
  v_male integer;
begin
  if not (public.admin_has_permission('official_messages.view')
          or public.admin_has_permission('notifications.view')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select count(*)::int,
         count(*) filter (where lower(btrim(coalesce(p.gender, ''))) = 'female')::int,
         count(*) filter (where lower(btrim(coalesce(p.gender, ''))) = 'male')::int
  into v_all, v_female, v_male
  from public.notification_broadcast_targets('all') t
  join public.profiles p on p.id = t.user_id;

  return jsonb_build_object('all', v_all, 'female', v_female, 'male', v_male);
end;
$$;

revoke all on function public.admin_notification_broadcast_audiences() from public, anon;
grant execute on function public.admin_notification_broadcast_audiences() to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Gönderim
-- ---------------------------------------------------------------------------
create or replace function public.admin_notification_broadcast_send(
  p_title text,
  p_body text,
  p_audience text default 'all',
  p_link text default null,
  p_image_url text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := btrim(coalesce(p_body, ''));
  v_audience text := lower(coalesce(nullif(btrim(p_audience), ''), 'all'));
  v_link text := nullif(btrim(coalesce(p_link, '')), '');
  v_image text := nullif(btrim(coalesce(p_image_url, '')), '');
  v_official uuid := public.official_account_user('sigo');
  v_id uuid;
  v_targets integer;
  v_sent integer := 0;
  v_pushed integer := 0;
  v_push_link text;
begin
  if not (public.admin_has_permission('official_messages.send')
          or public.admin_has_permission('notifications.manage')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if char_length(v_title) < 1 or char_length(v_title) > 100 then
    raise exception 'invalid_title' using errcode = '22023';
  end if;
  if char_length(v_body) < 1 or char_length(v_body) > 1000 then
    raise exception 'invalid_body' using errcode = '22023';
  end if;
  if v_audience not in ('all', 'female', 'male') then
    raise exception 'invalid_audience' using errcode = '22023';
  end if;
  if v_link is not null then
    if v_link like '//%' or not (v_link like '/%' or v_link ~* '^https?://') then
      raise exception 'invalid_link' using errcode = '22023';
    end if;
    if v_link ~ '[[:space:]]' then
      raise exception 'invalid_link' using errcode = '22023';
    end if;
  end if;
  if v_image is not null then
    if v_image !~* '^https://[^[:space:]]+$' then
      raise exception 'invalid_image' using errcode = '22023';
    end if;
  end if;

  select count(*)::int into v_targets
  from public.notification_broadcast_targets(v_audience);
  if v_targets = 0 then
    raise exception 'no_targets' using errcode = '22023';
  end if;

  insert into public.notification_broadcasts (title, body, link, image_url, audience, created_by)
  values (v_title, v_body, v_link, v_image, v_audience, (select auth.uid()))
  returning id into v_id;

  with inserted as (
    insert into public.notifications (user_id, kind, actor_id, entity_type, entity_id, preview_url, data)
    select
      t.user_id,
      'system',
      v_official,
      'notification_broadcast',
      v_id,
      v_image,
      jsonb_strip_nulls(jsonb_build_object(
        'source', 'broadcast',
        'broadcast_id', v_id,
        'title', v_title,
        'body', v_body,
        'deep_link', coalesce(v_link, '/notifications'),
        'link', v_link,
        'image_url', v_image
      ))
    from public.notification_broadcast_targets(v_audience) t
    where coalesce((select pp.announcements from public.push_preferences pp where pp.user_id = t.user_id), true)
    returning 1
  )
  select count(*)::int into v_sent from inserted;

  v_push_link := case when v_link is not null and v_link like '/%' then v_link else '/notifications' end;

  with inserted as (
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    select
      dv.user_id,
      'broadcast',
      'nbc:' || v_id::text || ':' || dv.user_id::text,
      jsonb_strip_nulls(jsonb_build_object(
        'title', v_title,
        'body', v_body,
        'data', jsonb_strip_nulls(jsonb_build_object(
          'deep_link', v_push_link,
          'type', 'broadcast',
          'source', 'notification_broadcast',
          'broadcast_id', v_id,
          'link', v_link,
          'image_url', v_image
        ))
      ))
    from (
      select distinct d.user_id
      from public.push_devices d
      join public.notification_broadcast_targets(v_audience) t on t.user_id = d.user_id
      where not d.disabled
    ) dv
    where coalesce((select pp.announcements from public.push_preferences pp where pp.user_id = dv.user_id), true)
    on conflict (dedupe_key) do nothing
    returning 1
  )
  select count(*)::int into v_pushed from inserted;

  update public.notification_broadcasts
     set recipient_count = v_sent,
         push_count = v_pushed
   where id = v_id;

  perform public.admin_log(
    'notification_broadcast.send',
    'notification_broadcasts',
    v_id::text,
    null,
    jsonb_build_object(
      'title', v_title,
      'audience', v_audience,
      'has_link', v_link is not null,
      'has_image', v_image is not null,
      'sent', v_sent,
      'pushed', v_pushed
    ),
    null
  );

  return jsonb_build_object(
    'id', v_id,
    'audience', v_audience,
    'sent', v_sent,
    'pushed', v_pushed,
    'targets', v_targets
  );
end;
$$;

revoke all on function public.admin_notification_broadcast_send(text, text, text, text, text) from public, anon;
grant execute on function public.admin_notification_broadcast_send(text, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Geçmiş gönderimler + okunma sayıları
-- ---------------------------------------------------------------------------
create or replace function public.admin_notification_broadcasts(
  p_limit integer default 30,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total integer;
  v_rows jsonb;
begin
  if not (public.admin_has_permission('official_messages.view')
          or public.admin_has_permission('notifications.view')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select count(*)::int into v_total from public.notification_broadcasts;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', b.id,
    'title', b.title,
    'body', b.body,
    'link', b.link,
    'image_url', b.image_url,
    'audience', b.audience,
    'recipient_count', b.recipient_count,
    'push_count', b.push_count,
    'created_at', b.created_at,
    'created_by', b.created_by,
    'created_by_username', pr.username,
    'total_recipients', coalesce(s.total, 0),
    'read_count', coalesce(s.read_count, 0)
  ) order by b.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select *
    from public.notification_broadcasts
    order by created_at desc
    limit v_limit offset v_offset
  ) b
  left join public.profiles pr on pr.id = b.created_by
  left join lateral (
    select count(*)::int as total,
           count(*) filter (where n.read_at is not null)::int as read_count
    from public.notifications n
    where n.entity_type = 'notification_broadcast'
      and n.entity_id = b.id
  ) s on true;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$$;

revoke all on function public.admin_notification_broadcasts(integer, integer) from public, anon;
grant execute on function public.admin_notification_broadcasts(integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Okuyanlar / okumayanlar (arama + sayfalama)
-- ---------------------------------------------------------------------------
create or replace function public.admin_notification_broadcast_readers(
  p_broadcast_id uuid,
  p_filter text default 'all',
  p_search text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_filter text := lower(coalesce(nullif(btrim(p_filter), ''), 'all'));
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_read integer := 0;
  v_unread integer := 0;
  v_total integer := 0;
  v_rows jsonb;
begin
  if not (public.admin_has_permission('official_messages.view')
          or public.admin_has_permission('notifications.view')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_filter not in ('all', 'read', 'unread') then
    v_filter := 'all';
  end if;
  if p_broadcast_id is null or not exists (
    select 1 from public.notification_broadcasts b where b.id = p_broadcast_id
  ) then
    raise exception 'broadcast_not_found' using errcode = 'P0002';
  end if;

  select count(*) filter (where n.read_at is not null)::int,
         count(*) filter (where n.read_at is null)::int
  into v_read, v_unread
  from public.notifications n
  where n.entity_type = 'notification_broadcast'
    and n.entity_id = p_broadcast_id;

  select count(*)::int into v_total
  from public.notifications n
  left join public.profiles p on p.id = n.user_id
  where n.entity_type = 'notification_broadcast'
    and n.entity_id = p_broadcast_id
    and (v_filter = 'all'
         or (v_filter = 'read' and n.read_at is not null)
         or (v_filter = 'unread' and n.read_at is null))
    and (v_search is null
         or coalesce(p.username, '') ilike '%' || v_search || '%'
         or coalesce(p.first_name, '') ilike '%' || v_search || '%'
         or coalesce(p.last_name, '') ilike '%' || v_search || '%');

  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', s.user_id,
    'username', s.username,
    'first_name', s.first_name,
    'last_name', s.last_name,
    'avatar_url', s.avatar_url,
    'gender', s.gender,
    'read_at', s.read_at,
    'created_at', s.created_at
  ) order by s.read_at desc nulls last, s.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      n.user_id,
      p.username,
      p.first_name,
      p.last_name,
      p.avatar_url,
      p.gender,
      n.read_at,
      n.created_at
    from public.notifications n
    left join public.profiles p on p.id = n.user_id
    where n.entity_type = 'notification_broadcast'
      and n.entity_id = p_broadcast_id
      and (v_filter = 'all'
           or (v_filter = 'read' and n.read_at is not null)
           or (v_filter = 'unread' and n.read_at is null))
      and (v_search is null
           or coalesce(p.username, '') ilike '%' || v_search || '%'
           or coalesce(p.first_name, '') ilike '%' || v_search || '%'
           or coalesce(p.last_name, '') ilike '%' || v_search || '%')
    order by n.read_at desc nulls last, n.created_at desc
    limit v_limit offset v_offset
  ) s;

  return jsonb_build_object(
    'total', v_total,
    'read_count', v_read,
    'unread_count', v_unread,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$$;

revoke all on function public.admin_notification_broadcast_readers(uuid, text, text, integer, integer) from public, anon;
grant execute on function public.admin_notification_broadcast_readers(uuid, text, text, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 7) Görsel kovası: notification-media (herkese açık okuma, yönetici yazması)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'notification-media',
  'notification-media',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists notification_media_storage_read on storage.objects;
create policy notification_media_storage_read on storage.objects
  for select to public
  using (bucket_id = 'notification-media');

drop policy if exists notification_media_storage_insert on storage.objects;
create policy notification_media_storage_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'notification-media' and public.is_admin());

drop policy if exists notification_media_storage_update on storage.objects;
create policy notification_media_storage_update on storage.objects
  for update to authenticated
  using (bucket_id = 'notification-media' and public.is_admin())
  with check (bucket_id = 'notification-media' and public.is_admin());

drop policy if exists notification_media_storage_delete on storage.objects;
create policy notification_media_storage_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'notification-media' and public.is_admin());

notify pgrst, 'reload schema';
