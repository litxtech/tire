-- 2026-12-22 01:15 UTC — Disk IO bütçesi tükendi (Supabase ücretsiz plan uyarısı:
-- "Your project is about to deplete its Disk IO Budget ... baseline of 5 MB/s").
-- Instance ~10 dk boyunca RESTARTING durumunda kaldı; bu sırada `select 1` bile
-- 8-12 s sürdü, PostgREST/Auth/Realtime sıraya girdi ve uygulamada
-- "Ağ bağlantısı kurulamadı" bandı göründü.
--
-- Ölçülen süre dağılımı (pg_stat_statements, ~6 saatlik pencere):
--   * Realtime CDC yoklaması : 348.519 çağrı / 3.583 s  (%17 çekirdek, 16 sorgu/s)
--   * publication-candidates :  16.461 çağrı /   682 s  (abone kurulum başına 41 ms)
--   * RPC'ler (vip/badge/discover/feed): ~2.4 s/çağrı toplam 2.000 s
--   * push_queue UPDATE      :   6.037 çağrı /   223 s
-- Bu migration kalıcı yükü azaltır; hiçbir kullanıcı akışı silinmez, geri alınabilir.

-- 1) Yayında OLMAYAN tabloları Realtime yayınından çıkar.
-- Uygulama/admin/web kodunda bu iki tabloya abone olan hiçbir kanal yok
-- (repo taraması: calls, conversation_participants, earnings_wallets, feature_controls,
-- finance_events, friendships, gift_broadcasts, message_reactions, message_receipts,
-- message_translations, messages, notifications, support_channels).
-- Yayından çıkmak, hem abone kurulumundaki publication-candidates taramasını hem de
-- mantıksal çözme (WAL decode) başına satır sayısını azaltır.
do $$
begin
  if exists (select 1 from pg_publication_tables
             where pubname = 'supabase_realtime' and tablename = 'conversations') then
    alter publication supabase_realtime drop table public.conversations;
  end if;
  if exists (select 1 from pg_publication_tables
             where pubname = 'supabase_realtime' and tablename = 'message_attachments') then
    alter publication supabase_realtime drop table public.message_attachments;
  end if;
end;
$$;

-- 2) pg_cron işlerini yeniden aç ama daha seyrek (kriz anında tümü durduruldu).
-- Güvenlik/e-posta/VIP süresi işleri ucuz (indeksli, küçük tablolar) → normal ritimde.
select cron.alter_job(job_id := 9,  schedule := '*/5 * * * *',  active := true);  -- admin_expire_user_bans
select cron.alter_job(job_id := 11, schedule := '*/5 * * * *',  active := true);  -- user_email_scheduled_dispatch
select cron.alter_job(job_id := 12, schedule := '*/10 * * * *', active := true);  -- vip_expirations
select cron.alter_job(job_id := 17, schedule := '0 * * * *',    active := true);  -- push_queue_purge

-- 3) Ödül/ajans/yıldız süpürmeleri IO toparlanana dek kapalı; ödemler olay anında
-- transaction içinde yapılıyor, bu işler yalnızca geciken/kuyruktaki kayıtları süpürür.
-- Geri açmak: cron.alter_job(job_id := 13/14/15/16, active := true)
select cron.alter_job(job_id := 13, active := false); -- star_jobs
select cron.alter_job(job_id := 14, active := false); -- referral_jobs
select cron.alter_job(job_id := 15, active := false); -- agency_jobs
select cron.alter_job(job_id := 16, active := false); -- wealth_jobs

-- 4) read-path'te yazma yapma: get_my_vip_status her çağrıda kendi süresi dolan
-- kaydını 'expired' yapıyordu (6 saatte ~3.100 gereksiz UPDATE → WAL + IO).
-- Süresi dolmuşluk zaten return edilirken expires_at/vip_grace_until üzerinden
-- hesaplanıyor; durum normalizasyonunu 12 numaralı pg_cron işi (*/10) üstlenir.
create or replace function public.get_my_vip_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_sub public.vip_subscriptions;
  v_effective text := 'none';
  v_is_vip boolean := false;
  v_grace_until timestamptz;
  v_cover_url text;
  v_products jsonb;
  v_entitlements jsonb;
  v_history jsonb;
  v_theme text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- NOT: buradaki "expired" UPDATE'i kaldırıldı (read-path yazması = WAL/IO).
  -- Durum normalizasyonu pg_cron iş 12 (vip_expirations, */10) tarafından yapılır.
  -- is_vip/status aşağıda expires_at üzerinden canlı hesaplandığı için sonuç değişmez.

  select * into v_sub
  from public.vip_subscriptions s
  where s.user_id = v_uid
  order by
    (
      (s.status in ('trialing', 'active', 'grace_period', 'cancelled')
        and public.vip_grace_until(s.expires_at) > now())
      or (s.status = 'billing_retry' and s.expires_at > now())
    ) desc,
    s.expires_at desc
  limit 1;

  if v_sub.id is not null then
    v_effective := v_sub.status;
    v_is_vip := v_sub.status in ('trialing', 'active', 'grace_period', 'cancelled')
      and public.vip_grace_until(v_sub.expires_at) > now();
    if v_is_vip then
      v_grace_until := public.vip_grace_until(v_sub.expires_at);
      if v_sub.expires_at <= now() then
        v_effective := 'grace_period';
      end if;
    end if;
  end if;

  select p.profile_theme into v_theme from public.profiles p where p.id = v_uid;

  if v_is_vip and public.vip_entitled(v_uid, 'vip_themes') then
    select c.cover_url into v_cover_url
    from public.vip_profile_covers c
    where c.user_id = v_uid;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'code', pr.code,
    'display_name', pr.display_name,
    'billing_period', pr.billing_period,
    'apple_product_id', pr.apple_product_id,
    'google_product_id', pr.google_product_id,
    'web_product_id', pr.web_product_id,
    'sort_order', pr.sort_order,
    'prices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'country_code', pri.country_code,
        'currency', pri.currency,
        'price_minor', pri.price_minor
      ) order by (pri.country_code = '*'), pri.country_code)
      from public.vip_prices pri
      where pri.product_id = pr.id and pri.is_active
    ), '[]'::jsonb)
  ) order by pr.sort_order), '[]'::jsonb)
  into v_products
  from public.vip_products pr
  where pr.is_active;

  select coalesce(jsonb_agg(e.code order by e.code), '[]'::jsonb)
  into v_entitlements
  from public.vip_entitlements e
  where e.is_enabled and v_is_vip;

  select coalesce(jsonb_agg(jsonb_build_object(
    'event_type', h.event_type,
    'created_at', h.created_at,
    'product_code', h.product_code,
    'platform', h.platform
  ) order by h.created_at desc), '[]'::jsonb)
  into v_history
  from (
    select * from public.vip_events
    where user_id = v_uid
    order by created_at desc
    limit 20
  ) h;

  return jsonb_build_object(
    'is_vip', v_is_vip,
    'status', v_effective,
    'server_now', now(),
    'profile_theme', v_theme,
    'cover_url', v_cover_url,
    'grace_until', v_grace_until,
    'subscription', case when v_sub.id is null then null else jsonb_build_object(
      'id', v_sub.id,
      'product_code', (select pr.code from public.vip_products pr where pr.id = v_sub.product_id),
      'product_name', (select pr.display_name from public.vip_products pr where pr.id = v_sub.product_id),
      'billing_period', (select pr.billing_period from public.vip_products pr where pr.id = v_sub.product_id),
      'platform', v_sub.platform,
      'status', v_effective,
      'started_at', v_sub.started_at,
      'expires_at', v_sub.expires_at,
      'grace_until', case
        when v_sub.status in ('trialing', 'active', 'grace_period', 'cancelled')
          then public.vip_grace_until(v_sub.expires_at)
        else null
      end,
      'auto_renew', v_sub.auto_renew,
      'cancelled_at', v_sub.cancelled_at,
      'price_minor', v_sub.price_minor,
      'currency', v_sub.currency,
      'country_code', v_sub.country_code
    ) end,
    'entitlements', v_entitlements,
    'products', v_products,
    'history', v_history
  );
end;
$$;

revoke all on function public.get_my_vip_status() from public;
grant execute on function public.get_my_vip_status() to authenticated, service_role;
