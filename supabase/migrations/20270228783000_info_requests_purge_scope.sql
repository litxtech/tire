-- Kimlik/banka talebi belgeleri (info-request-docs kovası) ve kullanıcının
-- kaydettiği varsayılan beyan değerleri hesap silmede görünmez kalıyordu:
-- media_purge_queue kapsam kısıtında bu kova yoktu, erase_personal_data ise
-- 20270228781000'de eklenen iki yeni tabloyu hiç temizlemiyordu.
--
-- 1) scope kısıtı genişler: 'storage-info'
-- 2) queue_media_purge kişisel fazda <uid>/info-requests/ önekini kuyruğa yazar
-- 3) erase_personal_data (canlı tanımın aynen kopyası + yeni bloklar) belge
--    satırlarını ve user_info_defaults'u siler, sayıları özete ekler
--
-- İşçi tarafı: cloudflare/src/security.ts -> INFO_BUCKET / "storage-info".

begin;

alter table public.media_purge_queue
  drop constraint if exists media_purge_queue_scope_check;

alter table public.media_purge_queue
  add constraint media_purge_queue_scope_check
  check (scope in ('r2-avatars', 'r2-chat', 'r2-private', 'storage-kyc', 'storage-info'));

create or replace function public.queue_media_purge(p_uid uuid, p_phase text)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows integer := 0;
begin
  if p_uid is null then
    return 0;
  end if;

  insert into public.media_purge_queue (user_id, scope, prefix, phase)
  values
    -- Kişisel faz: avatar, gönderi önizlemeleri ve özel fotoğraf orijinalleri.
    (p_uid, 'r2-avatars', 'avatars/' || p_uid::text || '/', 'personal'),
    (p_uid, 'r2-private', 'private/' || p_uid::text || '/', 'personal'),
    (p_uid, 'storage-kyc', p_uid::text || '/', 'personal'),
    -- Kimlik/banka talebinde yüklenen görseller ayrı kovada durur; önek
    -- '<uid>/info-requests/' olduğundan storage-kyc önekiyle çakışmaz.
    (p_uid, 'storage-info', p_uid::text || '/info-requests/', 'personal'),
    -- Mali faz: sohbet medyası 30 gün bekler; karşı tarafın görüntüleme
    -- hakkı var ve yönetici iptal edebilir.
    (p_uid, 'r2-chat', 'chat/' || p_uid::text || '/', 'financial')
  on conflict (prefix) do update
    set phase = excluded.phase,
        status = 'queued',
        next_attempt_at = least(public.media_purge_queue.next_attempt_at, now());

  get diagnostics v_rows = row_count;
  return v_rows;
end;
$$;

revoke all on function public.queue_media_purge(uuid, text) from public, anon;
grant execute on function public.queue_media_purge(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- erase_personal_data: canlı sürümün tamamı, yalnız bilgi talebi bloğu genişledi.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.erase_personal_data(p_uid uuid, p_actor text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'storage', 'pg_temp'
AS $function$
declare
  v_posts integer;
  v_comments integer;
  v_notifications integer;
  v_messages integer;
  v_friends integer;
  v_private_photos integer := 0;
  v_screenshot_attempts integer := 0;
  v_info_requests integer := 0;
  v_info_submissions integer := 0;
  v_info_documents integer := 0;
  v_info_defaults integer := 0;
begin
  if p_uid is null then
    raise exception 'invalid_user';
  end if;

  -- Sayaçlar silmeden önce alınır: özet raporda anlamı olan değerler bunlar.
  select count(*) into v_posts from public.feed_posts where user_id = p_uid;
  select count(*) into v_comments from public.feed_comments where user_id = p_uid;
  select count(*) into v_notifications
    from public.notifications where user_id = p_uid or actor_id = p_uid;
  select count(*) into v_messages from public.messages where sender_id = p_uid;
  select count(*) into v_friends
    from public.friendships
   where (requester_id = p_uid or addressee_id = p_uid)
     and status = 'accepted';
  select count(*) into v_private_photos
    from public.private_photos where seller_id = p_uid;
  select count(*) into v_screenshot_attempts
    from public.screenshot_attempts where user_id = p_uid;
  select count(*) into v_info_submissions
    from public.user_info_submissions where user_id = p_uid;
  select count(*) into v_info_requests
    from public.admin_info_requests where user_id = p_uid;
  select count(*) into v_info_documents
    from public.info_request_documents where user_id = p_uid;
  select count(*) into v_info_defaults
    from public.user_info_defaults where user_id = p_uid;

  -- Nesne önekleri satırlar silinmeden kuyruğa alınmalı.
  perform public.queue_media_purge(p_uid, 'personal');

  -- Mesajlaşma: gövdeler kalır (ürün kararı), kişiye özel yan veriler silinir.
  delete from public.message_receipts where user_id = p_uid;
  delete from public.message_reactions where user_id = p_uid;
  delete from public.message_deletions where user_id = p_uid;
  delete from public.message_translations where user_id = p_uid;
  delete from public.translation_usage where user_id = p_uid;

  -- İçerik: profil satırı silinmediği için profiles_feed_cleanup tetiklenmez;
  -- çocuk -> ebeveyn sırasıyla açıkça temizlenir.
  delete from public.feed_post_views where viewer_id = p_uid;
  delete from public.feed_comments where user_id = p_uid;
  delete from public.feed_likes where user_id = p_uid;
  delete from public.friendships where requester_id = p_uid or addressee_id = p_uid;
  delete from public.feed_posts where user_id = p_uid;

  -- Özel fotoğraflar: satılmamış ilanlar silinir; satılanların aslı, önizlemesi
  -- ve açıklaması temizlenir, durum 'removed' olur. Satın alma kayıtları mali
  -- fazda (erase_financial_records) temizlenir; alıcının koleksiyonunda içerik
  -- "kullanılamıyor" olarak görünür.
  delete from public.private_photos ph
   where ph.seller_id = p_uid
     and ph.status in ('active', 'withdrawn')
     and not exists (
       select 1 from public.private_photo_purchases pu where pu.photo_id = ph.id
     );
  update public.private_photos
     set status = 'removed',
         removed_at = coalesce(removed_at, now()),
         removal_reason = coalesce(removal_reason, 'account_erased'),
         original_key = '',
         preview_url = '',
         caption = null,
         updated_at = now()
   where seller_id = p_uid;

  -- Sosyal ve kişisel kayıtlar
  delete from public.blocks where blocker_id = p_uid or blocked_id = p_uid;
  delete from public.reports where reporter_id = p_uid or reported_user_id = p_uid;
  delete from public.profile_views where viewer_id = p_uid or viewed_id = p_uid;
  delete from public.notifications where user_id = p_uid or actor_id = p_uid;
  delete from public.invites where inviter_id = p_uid or invitee_id = p_uid;
  delete from public.invite_codes where user_id = p_uid;
  delete from public.user_presence where user_id = p_uid;
  delete from public.user_devices where user_id = p_uid;
  delete from public.user_activity_days where user_id = p_uid;
  delete from public.task_notifications where user_id = p_uid;
  delete from public.finance_notifications where user_id = p_uid;
  delete from public.user_avatar_frames where user_id = p_uid;
  delete from public.support_ticket_messages where author_id = p_uid;
  delete from public.support_tickets where user_id = p_uid;
  delete from public.kyc_documents where user_id = p_uid;
  delete from public.kyc_verifications where user_id = p_uid;

  -- Yöneticinin sonradan istediği kimlik/banka beyanları da kişisel veridir.
  -- user_info_submissions değiştirilemez tetiğiyle korunur; tetik silmeye yalnız
  -- imha modunda (app.erasure = on ve postgres/supabase_admin) izin verir, bu
  -- yüzden işlem açıkça o bayrakla sarılır. Böylece "kullanıcı ne beyan etti"
  -- kanıtı hesapla birlikte yok olur, ama talep/hareket geçmişte denetim
  -- kaydında (admin_audit_log) kalmaya devam eder.
  perform set_config('app.erasure', 'on', true);
  -- Belgeler request_id FK üzerinden cascade düşse de satır sayısını
  -- raporlayabilmek ve tablonun ileride FK dışına taşınmasına karşın
  -- garanti olmak için açıkça silinir.
  delete from public.info_request_documents where user_id = p_uid;
  delete from public.user_info_submissions where user_id = p_uid;
  delete from public.admin_info_requests where user_id = p_uid;
  -- Kullanıcının "bir dahakine otomatik doldur" değerleri (IBAN, hesap,
  -- adres, telefon) auth satırı anonim kaldığı için cascade ile düşmez;
  -- kişisel fazda açıkça temizlenir.
  delete from public.user_info_defaults where user_id = p_uid;
  perform set_config('app.erasure', 'off', true);
  delete from public.age_verifications where user_id = p_uid;
  delete from public.admin_members where user_id = p_uid;

  -- Ekran görüntüsü denemeleri: kullanıcının kendi satırları silinir; başka
  -- kullanıcıların bu hesabı hedef alan kayıtlarındaki hedef bağı koparılır.
  delete from public.screenshot_attempts where user_id = p_uid;
  update public.screenshot_attempts
     set target_user_id = null,
         target_username = null
   where target_user_id = p_uid;

  -- Push ve haftalık servet üyeliği
  delete from public.push_queue where user_id = p_uid;
  delete from public.push_devices where user_id = p_uid;
  delete from public.push_preferences where user_id = p_uid;
  delete from public.weekly_wealth_membership where user_id = p_uid;

  -- Arşivdeki satır toplamı koruyarak anonimleştirilir (sıralama bozulmaz).
  update public.weekly_wealth_archives a
     set entries = (
       select jsonb_agg(
                case
                  when e.value ->> 'user_id' = p_uid::text then
                    (e.value - 'user_id' - 'avatar_url')
                    || jsonb_build_object('username', 'Silinmiş kullanıcı')
                  else e.value
                end
                order by e.ordinality)
       from jsonb_array_elements(a.entries) with ordinality as e(value, ordinality)
     )
   where exists (
     select 1
       from jsonb_array_elements(a.entries) as x(value)
      where x.value ->> 'user_id' = p_uid::text
   );

  -- Çığıran tarafın call_charge bağları kesilir ki Faz B o kaydı silebilsin;
  -- çağrı satırının kendisi karşı tarafın geçmişi için kalır.
  update public.calls
     set call_charge_id = null
   where (caller_id = p_uid or callee_id = p_uid)
     and call_charge_id is not null;

  update public.calls
     set status = 'cancelled',
         end_reason = coalesce(end_reason, 'unavailable'),
         ended_at = coalesce(ended_at, now())
   where status in ('ringing', 'accepted')
     and (caller_id = p_uid or callee_id = p_uid);

  -- Profil tombstone: kimlik alanları temizlenir, satır karşı tarafın akışını
  -- çökertmemek için var kalır. username_lower GENERATED kolondur, username
  -- değişince kendisi yeniden üretilir (elle yazmak 428C9 verir).
  -- discoverable kapanır ki arama/keşfet tombstone'u hiç geri getirmesin.
  update public.profiles
     set username = 'deleted_' || left(replace(p_uid::text, '-', ''), 10),
         first_name = null,
         last_name = null,
         bio = null,
         gender = null,
         avatar_url = null,
         avatar_key = null,
         country_code = null,
         equipped_frame_id = null,
         discoverable = false,
         updated_at = now()
   where id = p_uid;

  -- Doğum tarihi, rol, konum: tamamen silinir.
  delete from public.profiles_private where user_id = p_uid;

  -- Oturumlar, yenileme tokenları (user_id burada text), ikinci faktorler.
  delete from auth.sessions where user_id = p_uid;
  delete from auth.refresh_tokens where user_id = p_uid::text;
  delete from auth.mfa_factors where user_id = p_uid;
  delete from auth.one_time_tokens where user_id = p_uid;

  update auth.identities
     set provider_id = p_uid::text,
         identity_data = jsonb_build_object('sub', p_uid::text),
         updated_at = now()
   where user_id = p_uid;

  -- E-posta boşaltılır: aynı adres yeniden kullanılabilir, kabuk anonim kalır.
  -- auth.users'ta email_confirm yok; doğrulama alanları *_confirmed_at
  -- şeklinde ve confirmed_at bunlardan türetilen GENERATED kolondur.
  -- deleted_at GoTrue'nun kendi işareti: admin kullanıcı listesi bu satırı
  -- düşürür, yani kabuk panelde de görünmez olur.
  update auth.users
     set email = 'deleted+' || replace(p_uid::text, '-', '') || '@deleted.invalid',
         phone = null,
         encrypted_password = '',
         email_confirmed_at = null,
         phone_confirmed_at = null,
         invited_at = null,
         confirmation_token = '',
         confirmation_sent_at = null,
         recovery_token = '',
         recovery_sent_at = null,
         email_change = '',
         email_change_token_new = '',
         email_change_token_current = '',
         email_change_sent_at = null,
         email_change_confirm_status = 0,
         phone_change = '',
         phone_change_token = '',
         phone_change_sent_at = null,
         reauthentication_token = '',
         reauthentication_sent_at = null,
         last_sign_in_at = null,
         raw_user_meta_data = '{}'::jsonb,
         raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
                             - 'role' - 'provider_role',
         is_sso_user = false,
         deleted_at = now(),
         banned_until = now() + interval '100 years',
         updated_at = now()
   where id = p_uid;

  return jsonb_build_object(
    'feed_posts_deleted', v_posts,
    'feed_comments_deleted', v_comments,
    'notifications_deleted', v_notifications,
    'friends_removed', v_friends,
    'messages_kept', v_messages,
    'private_photos_processed', v_private_photos,
    'screenshot_attempts_deleted', v_screenshot_attempts,
    'info_requests_deleted', v_info_requests,
    'info_submissions_deleted', v_info_submissions,
    'info_documents_deleted', v_info_documents,
    'info_defaults_deleted', v_info_defaults,
    'actor', p_actor
  );
end;
$function$;

revoke all on function public.erase_personal_data(uuid, text) from public, anon, authenticated;
grant execute on function public.erase_personal_data(uuid, text) to service_role;

notify pgrst, 'reload schema';

commit;
