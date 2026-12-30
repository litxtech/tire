-- =============================================================================
-- 20270230490000_live_people_rail_toggle.sql
--
-- Kişi listesinde canlı yayın rayı: yönetici panelindeki "Canlı yayın"
-- grubundan ("Kişiler listesinde canlı yayın rayı") istendiği zaman açılıp
-- kapatılır. Ray yalnızca profil resmi, yayıncı adı ve izleyici sayısı
-- gösterir; video önizlemesi bağlanmaz, token istenmez, ek trafik oluşmaz.
--
-- Varsayılan kapalıdır: yönetici anahtarı açana dek kişi listesinde ray
-- çizilmez. Kayıt yoksa uygulama özelliği açık saydığı için başlangıç
-- durumu burada açıkça `false` olarak yazılır.
-- =============================================================================

begin;

insert into public.feature_controls (feature_key, enabled)
values ('live.people_rail', false)
on conflict (feature_key) do nothing;

select pg_notify('pgrst', 'reload schema');

commit;
