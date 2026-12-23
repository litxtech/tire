-- Aşama 1 / madde 6 — yayıncı kazancının otomatik salınması (earnings release cron).
--
-- Durum (2026-12-23 ölçümü): finance_settings.earnings_hold_hours = 72 ve
-- release_matured_earnings_internal() bekleme süresi dolan satırları doğru şekilde
-- earnings_releases'e yazıp earnings_wallets üzerinde pending → available taşıyor.
-- Fakat release_all_matured_earnings() hiçbir yerden çağrılmıyor (waker yalnızca push
-- kuyruğunu işliyor), bu yüzden earnings_releases = 0 ve 56 bekleyen kazanç satırının
-- 30'u (5 kullanıcı, net 4,01 USD) olgunlaşmasına rağmen çekilebilir değil.
--
-- Bu migration yalnızca zamanlayıcı ekler; hiçbir fonksiyon/görüş/mantık değişmez:
--   * Yeni tablo, sütun, politika, yetki yok.
--   * release_all_matured_earnings() zaten service_role'e grant'li ve idempotent
--     (earnings_releases üzerinde not-exists kontrolü + cüzdan kilidi), tekrar çalıştırma çift kayıt üretmez.
--   * Ajans creator_revenue komisyonu, earnings_releases tetikleyicisi
--     (agency_earnings_release_qualified → agency_on_earnings_release) üzerinden akmaya devam eder.
--
-- Canlıya alınmadan önce ölçülen finansal etki: 30 satır / 5 kullanıcı / 4,01 USD.
-- Bu 5 kullanıcının hiçbirinde etkin ajans yayıncı ortaklığı yok (agency_creator_memberships
-- etkin kayıt = 0), dolayısıyla ilk çalıştırma ajans komisyon defterine satır EKLEMEZ.
-- min_withdrawal_minor = 7500 (75 USD) olduğu için ödeme talebi eşiği de değişmez.

-- Zamanlayıcı adı sabit; yeniden çalıştırma eski işi siler (çift cron birikmez).
select cron.unschedule(jobid) from cron.job where jobname = 'earnings_release';

select cron.schedule('earnings_release', '*/30 * * * *',
  $cmd$select public.release_all_matured_earnings()$cmd$);

-- Göç kaydı.
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228470000', 'agency_earnings_release_cron')
on conflict (version) do update set name = excluded.name;
