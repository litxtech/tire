-- 2026-12-31 — Ajans davet kodu atıflarının kendiliğinden tamamlanması.
--
-- Neden: Ajans kodu uygulamaya ulaşıyor (`user_acquisition.agency_code` dolu), ama
-- `agency_apply_code` yalnızca bağlantı uygulama içinde açıldığında çağrılıyor. Play
-- kurulum yönlendirmesiyle (install referrer) veya eski istemciyle gelen kullanıcılarda
-- çağrı hiç yapılmıyor; 11 yakalanan kodun sadece 3'ü atıfa dönüşmüştü. Sunucuda bu
-- boşluk için yazılmış `agency_backfill_attribution()` zaten var ama hiç zamanlanmamıştı.
--
-- Bu migration tek bir iş ekler: her 10 dakikada bir bekleyen kodları, mevcut
-- `agency_apply_code` kapılarından (geçerlilik penceresi, ülke kilidi, kendi kendine
-- yönlendirme, first_touch) geçirerek bağlar. Yeni bir atıf mantığı kopyalanmaz.
--
-- Not: `agency_backfill_attribution` kural olarak yalnız service_role'e açıktır; pg_cron
-- işleri postgres sahibiyle çalıştığı için (mevcut tüm işler gibi) çağrı yetkilidir.
-- Komisyon/cüzdan tablolarına dokunmaz, yalnız atıf + `registered` olayı + denetim yazar.

do $$
begin
  if exists (select 1 from cron.job where jobname = 'agency_attribution_backfill') then
    perform cron.unschedule('agency_attribution_backfill');
  end if;
end $$;

select cron.schedule(
  'agency_attribution_backfill',
  '*/10 * * * *',
  $$select public.agency_backfill_attribution(false, 100, 45)$$
);

insert into supabase_migrations.schema_migrations (version, name)
values ('20270611000000', 'agency_attribution_backfill_job')
on conflict (version) do update set name = excluded.name;
