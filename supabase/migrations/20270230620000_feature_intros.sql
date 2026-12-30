-- 2026-12-26 — Özellik tanıtım pencereleri (bağımsız duyuru sistemi).
-- Yönetici resim/video yükler ya da isteğe bağlı YouTube linki ekler, metin
-- yazar; pencereler Keşfet'te "Akış" ızgarasında ve "Kişiler" listesinde
-- seçilen yatay genişlikte (1/2/3 pencere) görünür. Kullanıcı pencereye
-- dokununca temiz, tam ekran izleyici açılır; pencere içi video önizlemesi
-- üzerine gelince / ilk pencerede otomatik oynar.
--
-- Mevcut sistemlerden tamamen ayrıdır: web duyuruları (site_announcements),
-- uygulama duyuru merkezi (app_announcements) ve kampanya bannerları
-- (campaign_banners) tablolarına/RPC'lerine dokunmaz.
--
-- Güvenlik: tabloda RLS açık, public/anon/authenticated için hiçbir yetki
-- yok. Uygulama yalnızca get_feature_intros() RPC'sinden yayındaki satırları
-- okur; yazma admin_require('feature_intros.manage') isteyen admin
-- RPC'lerinden yapılır ve admin_log'a işlenir.

-- ---------------------------------------------------------------------------
-- Tablo
-- ---------------------------------------------------------------------------

create table if not exists public.feature_intros (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text check (body is null or char_length(body) <= 2000),
  surface text not null default 'both'
    check (surface in ('feed', 'people', 'both')),
  media_kind text not null default 'none'
    check (media_kind in ('none', 'image', 'video', 'youtube')),
  media_url text check (
    media_url is null
    or (char_length(media_url) <= 1000 and media_url ~ '^https://')
  ),
  youtube_id text check (youtube_id is null or youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  width_columns smallint not null default 1 check (width_columns between 1 and 3),
  status text not null default 'draft'
    check (status in ('draft', 'published', 'hidden')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  constraint feature_intros_media_consistent check (
    (media_kind = 'none' and media_url is null and youtube_id is null)
    or (media_kind in ('image', 'video') and media_url is not null and youtube_id is null)
    or (media_kind = 'youtube' and youtube_id is not null)
  )
);

alter table public.feature_intros enable row level security;

revoke all on public.feature_intros from public, anon, authenticated;

create index if not exists feature_intros_status_order_idx
  on public.feature_intros (status, sort_order, created_at);

-- ---------------------------------------------------------------------------
-- Uygulama okuma RPC'si (yalnızca yayındaki pencereler)
-- ---------------------------------------------------------------------------

create or replace function public.get_feature_intros()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', f.id,
        'title', f.title,
        'body', f.body,
        'surface', f.surface,
        'media_kind', f.media_kind,
        'media_url', f.media_url,
        'youtube_id', f.youtube_id,
        'width_columns', f.width_columns,
        'sort_order', f.sort_order
      )
      order by f.sort_order asc, f.created_at asc, f.id asc
    ),
    '[]'::jsonb
  )
  from public.feature_intros f
  where f.status = 'published';
$$;

revoke all on function public.get_feature_intros() from public, anon;
grant execute on function public.get_feature_intros() to authenticated;

-- ---------------------------------------------------------------------------
-- Admin okuma
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_feature_intros()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_items jsonb;
begin
  perform public.admin_require('feature_intros.view');
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', f.id,
        'title', f.title,
        'body', f.body,
        'surface', f.surface,
        'media_kind', f.media_kind,
        'media_url', f.media_url,
        'youtube_id', f.youtube_id,
        'width_columns', f.width_columns,
        'status', f.status,
        'sort_order', f.sort_order,
        'created_at', f.created_at,
        'updated_at', f.updated_at
      )
      order by f.sort_order asc, f.created_at asc, f.id asc
    ),
    '[]'::jsonb
  ) into v_items
  from public.feature_intros f;
  return v_items;
end;
$$;

revoke all on function public.admin_list_feature_intros() from public, anon;
grant execute on function public.admin_list_feature_intros() to authenticated;

-- ---------------------------------------------------------------------------
-- Admin yazma
-- ---------------------------------------------------------------------------

create or replace function public.admin_save_feature_intro(
  p_id uuid,
  p_title text,
  p_body text default null,
  p_surface text default 'both',
  p_media_kind text default 'none',
  p_media_url text default null,
  p_youtube_id text default null,
  p_width_columns integer default 1,
  p_status text default 'draft',
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_title text := btrim(coalesce(p_title, ''));
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_surface text := lower(btrim(coalesce(p_surface, 'both')));
  v_kind text := lower(btrim(coalesce(p_media_kind, 'none')));
  v_url text := nullif(btrim(coalesce(p_media_url, '')), '');
  v_youtube text := nullif(btrim(coalesce(p_youtube_id, '')), '');
  v_width integer := coalesce(p_width_columns, 1);
  v_status text := lower(btrim(coalesce(p_status, 'draft')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_row public.feature_intros%rowtype;
  v_before jsonb;
begin
  perform public.admin_require('feature_intros.manage');

  if char_length(v_title) < 1 or char_length(v_title) > 120 then
    raise exception 'invalid_title' using errcode = '22023';
  end if;
  if v_body is not null and char_length(v_body) > 2000 then
    raise exception 'invalid_body' using errcode = '22023';
  end if;
  if v_surface not in ('feed', 'people', 'both') then
    raise exception 'invalid_surface' using errcode = '22023';
  end if;
  if v_kind not in ('none', 'image', 'video', 'youtube') then
    raise exception 'invalid_media_kind' using errcode = '22023';
  end if;
  if v_width not between 1 and 3 then
    raise exception 'invalid_width' using errcode = '22023';
  end if;
  if v_status not in ('draft', 'published', 'hidden') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;

  if v_kind = 'youtube' then
    if v_youtube is null and v_url is not null then
      v_youtube := substring(v_url from '(?:youtu\.be/|v=|embed/|shorts/|live/)([A-Za-z0-9_-]{11})');
    end if;
    if v_youtube is null or v_youtube !~ '^[A-Za-z0-9_-]{11}$' then
      raise exception 'invalid_youtube_url' using errcode = '22023';
    end if;
    v_url := null;
  elsif v_kind in ('image', 'video') then
    if v_url is null or v_url !~ '^https://' or char_length(v_url) > 1000 then
      raise exception 'invalid_media_url' using errcode = '22023';
    end if;
    v_youtube := null;
  else
    v_url := null;
    v_youtube := null;
  end if;

  if p_id is null then
    insert into public.feature_intros (
      title, body, surface, media_kind, media_url, youtube_id,
      width_columns, status, sort_order, created_by, updated_by
    )
    values (
      v_title, v_body, v_surface, v_kind, v_url, v_youtube,
      coalesce(p_width_columns, 1), v_status,
      (select coalesce(max(sort_order), 0) + 1 from public.feature_intros),
      (select auth.uid()), (select auth.uid())
    )
    returning * into v_row;
    perform public.admin_log('feature_intro.create', 'feature_intros', v_row.id::text, null,
      jsonb_build_object(
        'title', v_row.title, 'status', v_row.status, 'surface', v_row.surface,
        'media_kind', v_row.media_kind, 'width_columns', v_row.width_columns
      ), v_reason);
  else
    select * into v_row from public.feature_intros f where f.id = p_id for update;
    if not found then
      raise exception 'feature_intro_not_found' using errcode = 'P0002';
    end if;
    v_before := jsonb_build_object(
      'title', v_row.title, 'status', v_row.status, 'surface', v_row.surface,
      'media_kind', v_row.media_kind, 'width_columns', v_row.width_columns
    );
    update public.feature_intros
       set title = v_title,
           body = v_body,
           surface = v_surface,
           media_kind = v_kind,
           media_url = v_url,
           youtube_id = v_youtube,
           width_columns = coalesce(p_width_columns, 1),
           status = v_status,
           updated_at = now(),
           updated_by = (select auth.uid())
     where id = p_id
     returning * into v_row;
    perform public.admin_log('feature_intro.update', 'feature_intros', v_row.id::text, v_before,
      jsonb_build_object(
        'title', v_row.title, 'status', v_row.status, 'surface', v_row.surface,
        'media_kind', v_row.media_kind, 'width_columns', v_row.width_columns
      ), v_reason);
  end if;

  return jsonb_build_object(
    'id', v_row.id,
    'title', v_row.title,
    'body', v_row.body,
    'surface', v_row.surface,
    'media_kind', v_row.media_kind,
    'media_url', v_row.media_url,
    'youtube_id', v_row.youtube_id,
    'width_columns', v_row.width_columns,
    'status', v_row.status,
    'sort_order', v_row.sort_order,
    'created_at', v_row.created_at,
    'updated_at', v_row.updated_at
  );
end;
$$;

create or replace function public.admin_set_feature_intro_status(
  p_id uuid,
  p_status text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_status text := lower(btrim(coalesce(p_status, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_row public.feature_intros%rowtype;
begin
  perform public.admin_require('feature_intros.manage');
  if v_status not in ('draft', 'published', 'hidden') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  select * into v_row from public.feature_intros f where f.id = p_id for update;
  if not found then
    raise exception 'feature_intro_not_found' using errcode = 'P0002';
  end if;
  update public.feature_intros
     set status = v_status,
         updated_at = now(),
         updated_by = (select auth.uid())
   where id = p_id
   returning * into v_row;
  perform public.admin_log('feature_intro.status', 'feature_intros', v_row.id::text,
    jsonb_build_object('title', v_row.title, 'status', v_status),
    jsonb_build_object('title', v_row.title, 'status', v_row.status), v_reason);
  return jsonb_build_object('id', v_row.id, 'status', v_row.status);
end;
$$;

create or replace function public.admin_reorder_feature_intros(
  p_ids uuid[],
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_id uuid;
  i integer;
  v_count integer := 0;
begin
  perform public.admin_require('feature_intros.manage');
  if p_ids is null then
    raise exception 'invalid_order' using errcode = '22023';
  end if;
  for i in 1..coalesce(array_length(p_ids, 1), 0) loop
    v_id := p_ids[i];
    update public.feature_intros
       set sort_order = i,
           updated_at = now(),
           updated_by = (select auth.uid())
     where id = v_id;
    if not found then
      raise exception 'feature_intro_not_found' using errcode = 'P0002';
    end if;
    v_count := v_count + 1;
  end loop;
  perform public.admin_log('feature_intro.reorder', 'feature_intros', 'order',
    null, jsonb_build_object('ids', to_jsonb(p_ids), 'count', v_count), v_reason);
  return jsonb_build_object('ok', true, 'count', v_count);
end;
$$;

create or replace function public.admin_delete_feature_intro(
  p_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_row public.feature_intros%rowtype;
begin
  perform public.admin_require('feature_intros.manage');
  select * into v_row from public.feature_intros f where f.id = p_id;
  if not found then
    raise exception 'feature_intro_not_found' using errcode = 'P0002';
  end if;
  delete from public.feature_intros f where f.id = p_id;
  perform public.admin_log('feature_intro.delete', 'feature_intros', p_id::text,
    jsonb_build_object('title', v_row.title, 'status', v_row.status), null, v_reason);
  return jsonb_build_object('id', p_id, 'deleted', true);
end;
$$;

revoke all on function public.admin_save_feature_intro(uuid, text, text, text, text, text, text, integer, text, text) from public, anon;
revoke all on function public.admin_set_feature_intro_status(uuid, text, text) from public, anon;
revoke all on function public.admin_reorder_feature_intros(uuid[], text) from public, anon;
revoke all on function public.admin_delete_feature_intro(uuid, text) from public, anon;

grant execute on function public.admin_save_feature_intro(uuid, text, text, text, text, text, text, integer, text, text) to authenticated;
grant execute on function public.admin_set_feature_intro_status(uuid, text, text) to authenticated;
grant execute on function public.admin_reorder_feature_intros(uuid[], text) to authenticated;
grant execute on function public.admin_delete_feature_intro(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Medya kovası (public okuma, yönetici yazma)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('feature-intros', 'feature-intros', true, 52428800,
        array[
          'image/png', 'image/webp', 'image/jpeg', 'image/gif',
          'video/mp4', 'video/webm', 'video/quicktime'
        ])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists feature_intros_storage_read on storage.objects;
create policy feature_intros_storage_read
  on storage.objects for select
  using (bucket_id = 'feature-intros');

drop policy if exists feature_intros_storage_insert on storage.objects;
create policy feature_intros_storage_insert
  on storage.objects for insert to authenticated
  with check (bucket_id = 'feature-intros' and public.is_admin());

drop policy if exists feature_intros_storage_update on storage.objects;
create policy feature_intros_storage_update
  on storage.objects for update to authenticated
  using (bucket_id = 'feature-intros' and public.is_admin())
  with check (bucket_id = 'feature-intros' and public.is_admin());

drop policy if exists feature_intros_storage_delete on storage.objects;
create policy feature_intros_storage_delete
  on storage.objects for delete to authenticated
  using (bucket_id = 'feature-intros' and public.is_admin());

-- ---------------------------------------------------------------------------
-- Yetkiler
-- ---------------------------------------------------------------------------

insert into public.admin_permissions_catalog (permission, description) values
  ('feature_intros.view', 'Özellik tanıtım pencerelerini listeleme ve önizleme'),
  ('feature_intros.manage', 'Özellik tanıtım penceresi oluşturma, düzenleme, sıralama ve yayınlama')
on conflict do nothing;

insert into public.admin_role_permissions (role, permission) values
  ('super_admin', 'feature_intros.view'),
  ('super_admin', 'feature_intros.manage'),
  ('admin', 'feature_intros.view'),
  ('admin', 'feature_intros.manage')
on conflict do nothing;
