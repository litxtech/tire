-- ---------------------------------------------------------------------------
-- 2 gündür uygulamaya girmeyen kullanıcılara geri kazanım push'u: zamanlama.
--
-- Önceki sürümde Worker 10 dakikalık iş döngüsünde Supabase RPC'sini HTTP ile
-- çağırıyordu. Bunun yerine iş tamamen veritabanı içinde pg_cron ile saatlik
-- olarak çalıştırılır; böylece ek HTTP trafiği ve Worker turu oluşmaz.
--
-- Akış:
--   * pg_cron saat başı enqueue_inactive_reengagement(100) çağırır.
--   * Fonksiyon uygun kullanıcıları push_queue'ya 'reengagement' türüyle yazar.
--   * push_queue INSERT tetikleyicisi tek transaction için Worker'ı bir kez
--     uyandırır (/push/wake); dağıtım dakikada 12 satır işlediğinden 100 satır
--     ~9 dakikada gönderilir (20 dakikalık bayatlama sınırının altında).
--   * Mevcut dakikalık Worker cron'u yedek dağıtım olarak kalır.
-- ---------------------------------------------------------------------------

begin;

create extension if not exists pg_cron;

-- Aynı isimli eski bir zamanlama varsa kaldır (yeniden uygulamada güvenli).
do $$
begin
  perform cron.unschedule('reengagement_inactive_2d');
exception
  when others then null;
end;
$$;

select cron.schedule(
  'reengagement_inactive_2d',
  '0 * * * *',
  $$select public.enqueue_inactive_reengagement(100)$$
);

commit;
