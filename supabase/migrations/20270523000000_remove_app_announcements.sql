-- 20270523000000_remove_app_announcements.sql
-- Uygulama içi "Duyuru Merkezi" sistemini tamamen kaldırır:
--   * uygulama duyurusu tabloları, fonksiyonları, zamanlanmış işi
--   * app_announcements.* izin satırları
--   * düzenlenmiş keşfet düzenindeki duyuru şeridi düğümü
-- Web sitesi duyuruları (site_announcements / /duyurular) KORUNUR; onlara dokunulmaz.

-- 1) Zamanlanmış süresi dolan duyuru işi
do $$
declare r record;
begin
  for r in select jobid from cron.job where jobname = 'expire_app_announcements' loop
    perform cron.unschedule(r.jobid);
  end loop;
end $$;

-- 2) Uygulama duyurusu izinleri
delete from public.admin_permissions_catalog
where permission in ('app_announcements.view', 'app_announcements.manage');

-- 3) Taslak düzen belgesindeki duyuru düğümleri
update public.app_layout_draft d
set doc = jsonb_set(
  d.doc,
  '{nodes}',
  coalesce(
    (select jsonb_agg(n order by ord)
     from jsonb_array_elements(d.doc->'nodes') with ordinality as t(n, ord)
     where coalesce(n->>'key', '') not in ('discover.announcement_banner', 'discover.announcement_center')),
    '[]'::jsonb
  )
)
where jsonb_typeof(d.doc->'nodes') = 'array'
  and exists (
    select 1 from jsonb_array_elements(d.doc->'nodes') n
    where n->>'key' in ('discover.announcement_banner', 'discover.announcement_center')
  );

-- 4) Duyuru fonksiyonlarına bağlı tetikleyiciler, fonksiyonlar
-- (kalan set_updated_at tetikleyicileri tablolarla birlikte düşer)
drop trigger if exists app_announcements_push_withdraw on public.app_announcements;
drop trigger if exists app_announcements_push_purge on public.app_announcements;

do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname ilike '%app_announcement%'
  loop
    execute 'drop function if exists ' || r.sig;
  end loop;
end $$;

-- 5) Tablolar
drop table if exists public.app_announcement_events;
drop table if exists public.app_announcement_links;
drop table if exists public.app_announcement_media;
drop table if exists public.app_announcement_reads;
drop table if exists public.app_announcement_settings;
drop table if exists public.app_announcement_translations;
drop table if exists public.app_announcements;
