-- 20270229630000_creator_agreement_link_fix.sql
-- 20270119100400_agency_policy_seed.sql tohumundaki eksik bağlantıyı onarır.
--
-- Kanıt (canlı doğrulama, 2026-12-26): public.creator_agreements içinde tek satır
-- var (agency_id null, title 'Sigo Creator Agency Agreement') ve current_version_id
-- NULL; o sözleşmenin kanonik gövdeli sürüm satırı (version 1) duruyor ama bağlı
-- değil. ajans sözleşmelerinde 6 satırın 6'sı bağlı, yani yalnız üretici tarafı
-- tohumlanmamış. 100400'daki `with ... update` üst düzey UPDATE'i sürüm CTE'siyle
-- eşleşmediği için bağlantı hiç kurulmamış.
--
-- Etki: agency_agreements_for creator_agreement alanını hep null döndürüyor, bu
-- yüzden içerik üreticisi sözleşmesi ne ajans panelinde ne uygulamada görünüyor ve
-- agency_accept_agreement(..., 'creator') kabul kaydı üretemiyor. Türkçe çeviri
-- satırı 20270229620000 ile hazır; yalnız bağlantı eksik.
--
-- Kapsam: tek veri onarımı, şema değişmez, kanonik gövde ve terms_hash değişmez.
-- Yalnız current_version_id boş olan sözleşmelere, en düşük sürüm numarası bağlanır;
-- ikinci çalıştırmada dokunacak satır kalmaz.

update public.creator_agreements a
set current_version_id = (
  select v.id from public.creator_agreement_versions v
  where v.agreement_id = a.id
  order by v.version, v.created_at
  limit 1
)
where a.current_version_id is null
  and exists (
    select 1 from public.creator_agreement_versions v where v.agreement_id = a.id
  );

-- Aynı boşluk ajans tarafında oluşursa diye eşdeğer koruma; canlıda 6/6 bağlı
-- olduğu için şu an hiçbir satırı etkilemez.
update public.agency_agreements a
set current_version_id = (
  select v.id from public.agency_agreement_versions v
  where v.agreement_id = a.id
  order by v.version, v.created_at
  limit 1
)
where a.current_version_id is null
  and exists (
    select 1 from public.agency_agreement_versions v where v.agreement_id = a.id
  );

-- ---------------------------------------------------------------------------
-- Göç kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270229630000', 'creator_agreement_link_fix')
on conflict (version) do update set name = excluded.name;
