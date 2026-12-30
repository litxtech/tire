-- =============================================================================
-- 20270230560000_discover_new_tab_toggle.sql
--
-- Keşfet listesindeki (Kişiler) yüzey rayında duran "Yeni" kısayolu artık
-- yönetici anahtarına bağlı: feature_controls 'discover.new_tab'.
-- Başlangıçta kapalıdır; yönetici Özellik Kontrolü > Keşfet > "Yeni kısayolu
-- (Kişiler)" anahtarıyla istediği zaman açabilir.
--
-- Kapsam yalnızca kısayoldur: başlığın üstünde beliren "+N yeni üye"
-- bilgilendirme butonu (discover.new_members_alert) ve Yeni ekranı
-- (NewMembersPane) bu anahtardan etkilenmez.
-- =============================================================================

begin;

insert into public.feature_controls (feature_key, enabled, updated_at)
values ('discover.new_tab', false, now())
on conflict (feature_key) do nothing;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270230560000', 'discover_new_tab_toggle')
on conflict (version) do update set name = excluded.name;

select pg_notify('pgrst', 'reload schema');

commit;
