-- ============================================================================
-- Güvenlik sıkılaştırması: depolama politikası ve RPC yetkileri
-- ============================================================================
--
-- 1) `storage.objects` üzerindeki "Service role full access" politikası
--    yanlışlıkla `public` rollerine (anon + authenticated) verilmişti. Bu
--    politika partner başvuru belgeleri kovasına Supabase anon anahtarıyla
--    sahip olan herkesin listeleme/okuma/yazma/silme yapmasına izin
--    veriyordu. Service role RLS'i zaten baypas ettiği için politika yalnızca
--    service_role rolüne daraltılır; kova erişimi değişmeden sürer.
-- 2) `task_notify`, `consume_translation_quota`, `messaging_peer_of`,
--    `user_total_purchased_coins` yalnızca sunucu içi/veritabanı içi
--    yardımcılardır; istemci rollerinden (anon/authenticated) yürütme
--    yetkisi kaldırılır, yalnızca service_role bırakılır.
-- 3) `get_profile_stats` uygulama içinde yalnızca oturumlu kullanıcı
--    tarafından çağrılır; anon yürütme yetkisi kaldırılır.
-- 4) RLS açık ve hiç politikası olmayan (yani istemciye tamamen kapalı)
--    yönetim/başvuru tablolarından anon ve authenticated tablo yetkileri
--    geri alınır (savunma derinliği; davranış değişmez).
-- ============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Storage politikası: partner-application-documents yalnızca service_role
-- ---------------------------------------------------------------------------
drop policy if exists "Service role full access" on storage.objects;

create policy "Service role full access"
  on storage.objects
  for all
  to service_role
  using (bucket_id = 'partner-application-documents')
  with check (bucket_id = 'partner-application-documents');

-- ---------------------------------------------------------------------------
-- 2) Yalnızca sunucu içi RPC'ler
-- ---------------------------------------------------------------------------
revoke all on function public.task_notify(uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.task_notify(uuid, text, text, jsonb) to service_role;

revoke all on function public.consume_translation_quota() from public, anon, authenticated;
grant execute on function public.consume_translation_quota() to service_role;

revoke all on function public.messaging_peer_of(uuid, uuid) from public, anon, authenticated;
grant execute on function public.messaging_peer_of(uuid, uuid) to service_role;

revoke all on function public.user_total_purchased_coins(uuid) from public, anon, authenticated;
grant execute on function public.user_total_purchased_coins(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 3) Profil istatistikleri: yalnızca oturumlu kullanıcı
-- ---------------------------------------------------------------------------
revoke all on function public.get_profile_stats(uuid) from public, anon;
grant execute on function public.get_profile_stats(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4) RLS ile kapalı tablolarda gereksiz istemci yetkileri
-- ---------------------------------------------------------------------------
revoke all on table public.admin_official_message_translations from anon, authenticated;
revoke all on table public.admin_ticket_message_translations from anon, authenticated;
revoke all on table public.name_badges from anon, authenticated;
revoke all on table public.user_name_badges from anon, authenticated;
revoke all on table public.partner_applications from anon, authenticated;
revoke all on table public.partner_application_emails from anon, authenticated;
revoke all on table public.partner_application_events from anon, authenticated;

grant all on table public.admin_official_message_translations to service_role;
grant all on table public.admin_ticket_message_translations to service_role;
grant all on table public.name_badges to service_role;
grant all on table public.user_name_badges to service_role;
grant all on table public.partner_applications to service_role;
grant all on table public.partner_application_emails to service_role;
grant all on table public.partner_application_events to service_role;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270301000000', 'security_hardening')
on conflict (version) do nothing;

commit;
