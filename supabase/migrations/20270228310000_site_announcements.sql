-- 2026-12-22 — Web Duyurular / Haberler modülü (sigochat.com).
-- Admin panelinden yazılan duyurular 17 dile çevrilerek sigochat.com'da
-- /{dil}/{yerel-slug}/{slug}/ adresinde yayınlanır; ülke/şehir/konu sayfalarına
-- "Yeni duyurular" bağlantı modülü düşer. İçerik blokları (paragraf, başlık,
-- resim, video, liste, alıntı, CTA) jsonb dizisidir; sıralama sürükle-bırak ile
-- admin tarafında belirlenir. Uzunluk sınırı yok (yalnızca 2 MB güvenlik tavanı).
--
-- Güvenlik: tablolarda RLS açık, public/anon/authenticated için hiçbir yetki
-- yok. Okuma sigo-web Worker'ının service_role anahtarıyla çağırdığı
-- get_public_* RPC'lerinden; yazma yalnızca announcements.manage yetkili
-- admin RPC'lerinden yapılır ve admin_log'a işlenir.

-- ---------------------------------------------------------------------------
-- Tablolar
-- ---------------------------------------------------------------------------

create table if not exists public.site_announcements (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
  category text not null default 'announcement'
    check (category in ('announcement', 'news', 'update', 'guide')),
  status text not null default 'draft'
    check (status in ('draft', 'ready', 'published')),
  source_lang text not null default 'tr'
    check (source_lang in ('en','tr','es','ar','fil','pt','fr','de','ru','hi','id','th','ja','ko','zh','ms','fa')),
  cover_image_url text check (cover_image_url is null or cover_image_url ~ '^https://'),
  cover_image_alt text check (cover_image_alt is null or char_length(cover_image_alt) <= 300),
  seo_score integer check (seo_score is null or seo_score between 0 and 100),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null
);

create table if not exists public.site_announcement_translations (
  announcement_id uuid not null references public.site_announcements (id) on delete cascade,
  locale text not null
    check (locale in ('en','tr','es','ar','fil','pt','fr','de','ru','hi','id','th','ja','ko','zh','ms','fa')),
  title text not null check (char_length(btrim(title)) between 2 and 200),
  excerpt text check (excerpt is null or char_length(excerpt) <= 600),
  meta_title text check (meta_title is null or char_length(meta_title) <= 200),
  meta_description text check (meta_description is null or char_length(meta_description) <= 600),
  blocks jsonb not null default '[]'::jsonb,
  translation_status text not null default 'pending'
    check (translation_status in ('pending', 'source', 'ai', 'edited')),
  translated_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  primary key (announcement_id, locale)
);

alter table public.site_announcements enable row level security;
alter table public.site_announcement_translations enable row level security;

revoke all on public.site_announcements from public, anon, authenticated;
revoke all on public.site_announcement_translations from public, anon, authenticated;

create index if not exists site_announcements_status_published_idx
  on public.site_announcements (status, published_at desc);

-- ---------------------------------------------------------------------------
-- Blok doğrulayıcı (iç yardımcı)
-- ---------------------------------------------------------------------------

create or replace function public.site_announcement_blocks_valid(p_blocks jsonb)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select case
    when p_blocks is null or jsonb_typeof(p_blocks) <> 'array' then false
    when char_length(p_blocks::text) > 2000000 then false
    else not exists (
      select 1
      from jsonb_array_elements(p_blocks) b
      where jsonb_typeof(b) <> 'object'
         or coalesce(b->>'type', '') not in
            ('paragraph','heading','image','video','list','quote','cta','divider')
    )
  end;
$$;

revoke all on function public.site_announcement_blocks_valid(jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Public okuma (sigo-web Worker; anon da çağırabilir, gizli veri döndürmez)
-- ---------------------------------------------------------------------------

create or replace function public.get_public_site_announcement_index()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', a.slug,
    'category', a.category,
    'cover_image_url', a.cover_image_url,
    'published_at', a.published_at,
    'updated_at', a.updated_at,
    'locales', coalesce((
      select jsonb_agg(t.locale order by t.locale)
      from public.site_announcement_translations t
      where t.announcement_id = a.id
        and t.translation_status in ('source', 'ai', 'edited')
    ), '[]'::jsonb)
  ) order by a.published_at desc nulls last), '[]'::jsonb)
  from public.site_announcements a
  where a.status = 'published';
$$;

create or replace function public.get_public_site_announcements(p_locale text default 'en')
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_locale text := lower(btrim(coalesce(p_locale, 'en')));
  v_result jsonb;
begin
  if v_locale not in ('en','tr','es','ar','fil','pt','fr','de','ru','hi','id','th','ja','ko','zh','ms','fa') then
    v_locale := 'en';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', a.slug,
    'category', a.category,
    'source_lang', a.source_lang,
    'locale', coalesce(t.locale, s.locale, a.source_lang),
    'fallback', t.locale is null,
    'published_at', a.published_at,
    'updated_at', a.updated_at,
    'cover_image_url', a.cover_image_url,
    'cover_image_alt', a.cover_image_alt,
    'title', coalesce(t.title, s.title),
    'excerpt', coalesce(t.excerpt, s.excerpt),
    'meta_title', coalesce(t.meta_title, s.meta_title),
    'meta_description', coalesce(t.meta_description, s.meta_description),
    'blocks', coalesce(t.blocks, s.blocks, '[]'::jsonb)
  ) order by a.published_at desc nulls last), '[]'::jsonb)
  into v_result
  from public.site_announcements a
  left join public.site_announcement_translations t
    on t.announcement_id = a.id
   and t.locale = v_locale
   and t.translation_status in ('source', 'ai', 'edited')
  left join public.site_announcement_translations s
    on s.announcement_id = a.id
   and s.locale = a.source_lang
   and s.translation_status in ('source', 'ai', 'edited')
  where a.status = 'published';
  return v_result;
end;
$$;

create or replace function public.get_public_site_announcement(p_slug text, p_locale text default 'en')
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_locale text := lower(btrim(coalesce(p_locale, 'en')));
  v_result jsonb;
begin
  if v_locale not in ('en','tr','es','ar','fil','pt','fr','de','ru','hi','id','th','ja','ko','zh','ms','fa') then
    v_locale := 'en';
  end if;
  select jsonb_build_object(
    'slug', a.slug,
    'category', a.category,
    'source_lang', a.source_lang,
    'locale', coalesce(t.locale, s.locale, a.source_lang),
    'fallback', t.locale is null,
    'published_at', a.published_at,
    'updated_at', a.updated_at,
    'cover_image_url', a.cover_image_url,
    'cover_image_alt', a.cover_image_alt,
    'title', coalesce(t.title, s.title),
    'excerpt', coalesce(t.excerpt, s.excerpt),
    'meta_title', coalesce(t.meta_title, s.meta_title),
    'meta_description', coalesce(t.meta_description, s.meta_description),
    'blocks', coalesce(t.blocks, s.blocks, '[]'::jsonb)
  )
  into v_result
  from public.site_announcements a
  left join public.site_announcement_translations t
    on t.announcement_id = a.id
   and t.locale = v_locale
   and t.translation_status in ('source', 'ai', 'edited')
  left join public.site_announcement_translations s
    on s.announcement_id = a.id
   and s.locale = a.source_lang
   and s.translation_status in ('source', 'ai', 'edited')
  where a.status = 'published' and a.slug = v_slug;
  return v_result;
end;
$$;

revoke all on function public.get_public_site_announcement_index() from public;
revoke all on function public.get_public_site_announcements(text) from public;
revoke all on function public.get_public_site_announcement(text, text) from public;
grant execute on function public.get_public_site_announcement_index() to anon, authenticated, service_role;
grant execute on function public.get_public_site_announcements(text) to anon, authenticated, service_role;
grant execute on function public.get_public_site_announcement(text, text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Admin okuma
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_site_announcements()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_items jsonb;
begin
  perform public.admin_require('announcements.view');
  select coalesce(jsonb_agg(row_obj order by updated_at desc), '[]'::jsonb)
  into v_items
  from (
    select
      a.updated_at,
      jsonb_build_object(
        'id', a.id,
        'slug', a.slug,
        'category', a.category,
        'status', a.status,
        'source_lang', a.source_lang,
        'cover_image_url', a.cover_image_url,
        'seo_score', a.seo_score,
        'published_at', a.published_at,
        'created_at', a.created_at,
        'updated_at', a.updated_at,
        'title', coalesce(src.title, a.slug),
        'translation_count', (
          select count(*) from public.site_announcement_translations t
          where t.announcement_id = a.id and t.translation_status in ('source', 'ai', 'edited')
        ),
        'translations', coalesce((
          select jsonb_agg(jsonb_build_object(
            'locale', t.locale,
            'title', t.title,
            'translation_status', t.translation_status,
            'updated_at', t.updated_at
          ) order by t.locale)
          from public.site_announcement_translations t
          where t.announcement_id = a.id
        ), '[]'::jsonb)
      ) as row_obj
    from public.site_announcements a
    left join public.site_announcement_translations src
      on src.announcement_id = a.id and src.locale = a.source_lang
  ) s;
  return v_items;
end;
$$;

create or replace function public.admin_get_site_announcement(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_a public.site_announcements%rowtype;
  v_result jsonb;
begin
  perform public.admin_require('announcements.view');
  select * into v_a from public.site_announcements a where a.id = p_id;
  if not found then
    raise exception 'announcement_not_found' using errcode = 'P0002';
  end if;
  select jsonb_build_object(
    'id', v_a.id,
    'slug', v_a.slug,
    'category', v_a.category,
    'status', v_a.status,
    'source_lang', v_a.source_lang,
    'cover_image_url', v_a.cover_image_url,
    'cover_image_alt', v_a.cover_image_alt,
    'seo_score', v_a.seo_score,
    'published_at', v_a.published_at,
    'created_at', v_a.created_at,
    'updated_at', v_a.updated_at,
    'translations', coalesce((
      select jsonb_agg(jsonb_build_object(
        'locale', t.locale,
        'title', t.title,
        'excerpt', t.excerpt,
        'meta_title', t.meta_title,
        'meta_description', t.meta_description,
        'blocks', t.blocks,
        'translation_status', t.translation_status,
        'translated_at', t.translated_at,
        'updated_at', t.updated_at
      ) order by t.locale)
      from public.site_announcement_translations t
      where t.announcement_id = v_a.id
    ), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;

revoke all on function public.admin_list_site_announcements() from public, anon;
revoke all on function public.admin_get_site_announcement(uuid) from public, anon;
grant execute on function public.admin_list_site_announcements() to authenticated;
grant execute on function public.admin_get_site_announcement(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin yazma
-- ---------------------------------------------------------------------------

create or replace function public.admin_upsert_site_announcement(
  p_id uuid,
  p_slug text,
  p_category text,
  p_source_lang text,
  p_cover_image_url text default null,
  p_cover_image_alt text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_category text := lower(btrim(coalesce(p_category, 'announcement')));
  v_source text := lower(btrim(coalesce(p_source_lang, 'tr')));
  v_cover text := nullif(btrim(coalesce(p_cover_image_url, '')), '');
  v_alt text := nullif(btrim(coalesce(p_cover_image_alt, '')), '');
  v_a public.site_announcements%rowtype;
begin
  perform public.admin_require('announcements.manage');
  if v_slug !~ '^[a-z0-9][a-z0-9-]{1,79}$' then
    raise exception 'invalid_slug' using errcode = '22023';
  end if;
  if v_category not in ('announcement', 'news', 'update', 'guide') then
    raise exception 'invalid_category' using errcode = '22023';
  end if;
  if v_source not in ('en','tr','es','ar','fil','pt','fr','de','ru','hi','id','th','ja','ko','zh','ms','fa') then
    raise exception 'invalid_language' using errcode = '22023';
  end if;
  if v_cover is not null and v_cover !~ '^https://' then
    raise exception 'invalid_cover_url' using errcode = '22023';
  end if;
  if v_alt is not null and char_length(v_alt) > 300 then
    raise exception 'invalid_cover_alt' using errcode = '22023';
  end if;
  if exists (select 1 from public.site_announcements x where x.slug = v_slug and (p_id is null or x.id <> p_id)) then
    raise exception 'slug_taken' using errcode = '23505';
  end if;

  if p_id is null then
    insert into public.site_announcements (slug, category, source_lang, cover_image_url, cover_image_alt, created_by, updated_by)
    values (v_slug, v_category, v_source, v_cover, v_alt, (select auth.uid()), (select auth.uid()))
    returning * into v_a;
    perform public.admin_log('site_announcement.create', 'site_announcements', v_a.id::text, null,
      jsonb_build_object('slug', v_a.slug, 'category', v_a.category, 'source_lang', v_a.source_lang), null);
  else
    select * into v_a from public.site_announcements a where a.id = p_id for update;
    if not found then
      raise exception 'announcement_not_found' using errcode = 'P0002';
    end if;
    update public.site_announcements
       set slug = v_slug,
           category = v_category,
           source_lang = v_source,
           cover_image_url = v_cover,
           cover_image_alt = v_alt,
           updated_at = now(),
           updated_by = (select auth.uid())
     where id = p_id
    returning * into v_a;
    perform public.admin_log('site_announcement.update', 'site_announcements', v_a.id::text,
      jsonb_build_object('slug', v_a.slug, 'category', v_a.category),
      jsonb_build_object('slug', v_a.slug, 'category', v_a.category, 'cover_image_url', v_a.cover_image_url), null);
  end if;

  return jsonb_build_object(
    'id', v_a.id,
    'slug', v_a.slug,
    'category', v_a.category,
    'status', v_a.status,
    'source_lang', v_a.source_lang,
    'cover_image_url', v_a.cover_image_url,
    'cover_image_alt', v_a.cover_image_alt
  );
end;
$$;

create or replace function public.admin_upsert_site_announcement_translation(
  p_id uuid,
  p_locale text,
  p_title text,
  p_excerpt text default null,
  p_meta_title text default null,
  p_meta_description text default null,
  p_blocks jsonb default '[]'::jsonb,
  p_translation_status text default null,
  p_seo_score integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_a public.site_announcements%rowtype;
  v_locale text := lower(btrim(coalesce(p_locale, '')));
  v_title text := btrim(coalesce(p_title, ''));
  v_excerpt text := nullif(btrim(coalesce(p_excerpt, '')), '');
  v_meta_title text := nullif(btrim(coalesce(p_meta_title, '')), '');
  v_meta_desc text := nullif(btrim(coalesce(p_meta_description, '')), '');
  v_status text;
  v_score integer;
begin
  perform public.admin_require('announcements.manage');
  select * into v_a from public.site_announcements a where a.id = p_id for update;
  if not found then
    raise exception 'announcement_not_found' using errcode = 'P0002';
  end if;
  if v_locale not in ('en','tr','es','ar','fil','pt','fr','de','ru','hi','id','th','ja','ko','zh','ms','fa') then
    raise exception 'invalid_language' using errcode = '22023';
  end if;
  if char_length(v_title) < 2 or char_length(v_title) > 200 then
    raise exception 'invalid_title' using errcode = '22023';
  end if;
  if v_excerpt is not null and char_length(v_excerpt) > 600 then
    raise exception 'invalid_excerpt' using errcode = '22023';
  end if;
  if v_meta_title is not null and char_length(v_meta_title) > 200 then
    raise exception 'invalid_meta_title' using errcode = '22023';
  end if;
  if v_meta_desc is not null and char_length(v_meta_desc) > 600 then
    raise exception 'invalid_meta_description' using errcode = '22023';
  end if;
  if not public.site_announcement_blocks_valid(coalesce(p_blocks, '[]'::jsonb)) then
    raise exception 'invalid_blocks' using errcode = '22023';
  end if;

  if v_locale = v_a.source_lang then
    v_status := 'source';
  else
    v_status := coalesce(p_translation_status, 'edited');
    if v_status not in ('ai', 'edited') then
      raise exception 'invalid_translation_status' using errcode = '22023';
    end if;
  end if;

  insert into public.site_announcement_translations
    (announcement_id, locale, title, excerpt, meta_title, meta_description, blocks, translation_status, translated_at, updated_at, updated_by)
  values
    (p_id, v_locale, v_title, v_excerpt, v_meta_title, v_meta_desc, coalesce(p_blocks, '[]'::jsonb), v_status,
     case when v_status = 'source' then null else now() end, now(), (select auth.uid()))
  on conflict (announcement_id, locale) do update
     set title = excluded.title,
         excerpt = excluded.excerpt,
         meta_title = excluded.meta_title,
         meta_description = excluded.meta_description,
         blocks = excluded.blocks,
         translation_status = excluded.translation_status,
         translated_at = case when excluded.translation_status = 'ai' then now()
                              else public.site_announcement_translations.translated_at end,
         updated_at = now(),
         updated_by = (select auth.uid());

  v_score := case when p_seo_score is null then null else greatest(0, least(100, p_seo_score)) end;
  update public.site_announcements
     set updated_at = now(),
         updated_by = (select auth.uid()),
         seo_score = case when v_locale = v_a.source_lang and v_score is not null then v_score else seo_score end
   where id = p_id;

  perform public.admin_log('site_announcement.translation.save', 'site_announcements', p_id::text, null,
    jsonb_build_object('locale', v_locale, 'translation_status', v_status, 'title', v_title), null);

  return jsonb_build_object(
    'announcement_id', p_id,
    'locale', v_locale,
    'translation_status', v_status,
    'title', v_title
  );
end;
$$;

create or replace function public.admin_set_site_announcement_status(
  p_id uuid,
  p_status text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_status text := lower(btrim(coalesce(p_status, '')));
  v_a public.site_announcements%rowtype;
  v_done integer;
begin
  perform public.admin_require('announcements.manage');
  if v_status not in ('draft', 'ready', 'published') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  select * into v_a from public.site_announcements a where a.id = p_id for update;
  if not found then
    raise exception 'announcement_not_found' using errcode = 'P0002';
  end if;

  if v_status = 'published' then
    select count(distinct t.locale) into v_done
    from public.site_announcement_translations t
    where t.announcement_id = p_id
      and t.translation_status in ('source', 'ai', 'edited')
      and (t.locale = v_a.source_lang
           or (coalesce(btrim(t.title), '') <> '' and jsonb_array_length(t.blocks) > 0));
    if v_done < 17 then
      raise exception 'translations_incomplete' using errcode = '22023';
    end if;
    if v_a.cover_image_url is null then
      raise exception 'cover_required' using errcode = '22023';
    end if;
  end if;

  update public.site_announcements
     set status = v_status,
         published_at = case when v_status = 'published' then coalesce(published_at, now()) else published_at end,
         updated_at = now(),
         updated_by = (select auth.uid())
   where id = p_id
  returning * into v_a;

  perform public.admin_log('site_announcement.status', 'site_announcements', p_id::text,
    jsonb_build_object('status', v_a.status), jsonb_build_object('status', v_status, 'published_at', v_a.published_at), null);

  return jsonb_build_object('id', v_a.id, 'status', v_a.status, 'published_at', v_a.published_at);
end;
$$;

create or replace function public.admin_delete_site_announcement(p_id uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_a public.site_announcements%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.admin_require('announcements.manage');
  select * into v_a from public.site_announcements a where a.id = p_id;
  if not found then
    raise exception 'announcement_not_found' using errcode = 'P0002';
  end if;
  delete from public.site_announcements a where a.id = p_id;
  perform public.admin_log('site_announcement.delete', 'site_announcements', p_id::text,
    jsonb_build_object('slug', v_a.slug, 'status', v_a.status, 'title', (
      select t.title from public.site_announcement_translations t
      where t.announcement_id = p_id and t.locale = v_a.source_lang
    )), null, v_reason);
  return jsonb_build_object('id', p_id, 'deleted', true);
end;
$$;

revoke all on function public.admin_upsert_site_announcement(uuid, text, text, text, text, text) from public, anon;
revoke all on function public.admin_upsert_site_announcement_translation(uuid, text, text, text, text, text, jsonb, text, integer) from public, anon;
revoke all on function public.admin_set_site_announcement_status(uuid, text) from public, anon;
revoke all on function public.admin_delete_site_announcement(uuid, text) from public, anon;
grant execute on function public.admin_upsert_site_announcement(uuid, text, text, text, text, text) to authenticated;
grant execute on function public.admin_upsert_site_announcement_translation(uuid, text, text, text, text, text, jsonb, text, integer) to authenticated;
grant execute on function public.admin_set_site_announcement_status(uuid, text) to authenticated;
grant execute on function public.admin_delete_site_announcement(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Görsel yükleme kovası (public okuma, yönetici yazma)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-announcements', 'site-announcements', true, 10485760,
        array['image/png', 'image/webp', 'image/jpeg', 'image/gif'])
on conflict (id) do nothing;

drop policy if exists site_announcements_storage_read on storage.objects;
create policy site_announcements_storage_read
  on storage.objects for select
  using (bucket_id = 'site-announcements');

drop policy if exists site_announcements_storage_insert on storage.objects;
create policy site_announcements_storage_insert
  on storage.objects for insert to authenticated
  with check (bucket_id = 'site-announcements' and public.is_admin());

drop policy if exists site_announcements_storage_update on storage.objects;
create policy site_announcements_storage_update
  on storage.objects for update to authenticated
  using (bucket_id = 'site-announcements' and public.is_admin())
  with check (bucket_id = 'site-announcements' and public.is_admin());

drop policy if exists site_announcements_storage_delete on storage.objects;
create policy site_announcements_storage_delete
  on storage.objects for delete to authenticated
  using (bucket_id = 'site-announcements' and public.is_admin());

-- ---------------------------------------------------------------------------
-- Yetkiler
-- ---------------------------------------------------------------------------

insert into public.admin_permissions_catalog (permission, description) values
  ('announcements.view', 'Web duyurularını listede görüntüleme'),
  ('announcements.manage', 'Web duyurusu oluşturma, düzenleme, çeviri ve yayınlama')
on conflict do nothing;

insert into public.admin_role_permissions (role, permission) values
  ('super_admin', 'announcements.view'),
  ('super_admin', 'announcements.manage'),
  ('admin', 'announcements.view'),
  ('admin', 'announcements.manage')
on conflict do nothing;
