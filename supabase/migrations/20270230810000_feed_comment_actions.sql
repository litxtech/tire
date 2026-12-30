begin;

-- ---------------------------------------------------------------------------
-- Gönderi yorumları: düzenleme ve beğenme (2026-12-27)
--
-- Yorumlara düzenleme ve beğenme eklenir; silme ve yanıtlama zaten vardı.
--   * feed_comments.edited_at: düzenlenen yorumun zaman damgası (null = hiç
--     düzenlenmedi).
--   * feed_comment_likes: yorum başına kullanıcı beğenileri; feed_likes ile
--     aynı model (RLS açık, istemciye tamamen kapalı, yalnız RPC erişir).
--   * feed_edit_comment: yalnız yorum sahibi düzenler; boş/uzunluk ve gönderi
--     görünürlük/engel denetimi feed_add_comment ile aynıdır.
--   * feed_like_comment: beğen/geri al; gizli hesap, engel ve gönderi durumu
--     denetlenir; yanıt { liked, like_count } döner.
--   * feed_list_comments: her yoruma `edited_at`, `like_count`,
--     `liked_by_me` ve `can_delete` (yorum sahibi ya da gönderi sahibi)
--     eklenir; mevcut alanlar, sıralama ve görünürlük kapısı aynen korunur.
--   * feed_cleanup_user ve erase_personal_data: yeni tablo da temizlenir.
-- ---------------------------------------------------------------------------

alter table public.feed_comments
  add column if not exists edited_at timestamptz;

create table if not exists public.feed_comment_likes (
  comment_id uuid not null references public.feed_comments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

create index if not exists feed_comment_likes_user_idx
  on public.feed_comment_likes (user_id, created_at desc);

alter table public.feed_comment_likes enable row level security;
revoke all on table public.feed_comment_likes from public, anon, authenticated;

-- Yorum düzenleme
create or replace function public.feed_edit_comment(p_comment_id uuid, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_settings public.feed_settings;
  v_comment public.feed_comments;
  v_body text := btrim(coalesce(p_body, ''));
  v_post_author uuid;
  v_edited_at timestamptz;
begin
  select * into v_settings from public.feed_settings where id = 1;
  if char_length(v_body) = 0 then
    raise exception 'comment_empty';
  end if;
  if char_length(v_body) > v_settings.max_comment_length then
    raise exception 'comment_too_long';
  end if;

  select * into v_comment from public.feed_comments where id = p_comment_id;
  if not found then
    raise exception 'comment_not_found';
  end if;
  if v_comment.user_id <> v_uid then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select user_id into v_post_author
  from public.feed_posts
  where id = v_comment.post_id and status = 'visible' and archived_at is null;
  if not found then
    raise exception 'post_not_found';
  end if;
  if v_post_author <> v_uid and public.feed_blocked(v_uid, v_post_author) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.feed_comments
     set body = v_body,
         edited_at = now()
   where id = p_comment_id
   returning edited_at into v_edited_at;

  return jsonb_build_object(
    'ok', true,
    'id', p_comment_id,
    'body', v_body,
    'edited_at', v_edited_at
  );
end;
$$;

revoke all on function public.feed_edit_comment(uuid, text) from public, anon;
grant execute on function public.feed_edit_comment(uuid, text) to authenticated, service_role;

-- Yorum beğenme
create or replace function public.feed_like_comment(p_comment_id uuid, p_like boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := public.feed_active_user();
  v_comment public.feed_comments;
  v_post_author uuid;
  v_liked boolean;
  v_count integer;
begin
  select * into v_comment from public.feed_comments where id = p_comment_id;
  if not found or public.account_is_hidden(v_comment.user_id) then
    raise exception 'comment_not_found';
  end if;

  select user_id into v_post_author
  from public.feed_posts
  where id = v_comment.post_id and status = 'visible' and archived_at is null;
  if not found then
    raise exception 'comment_not_found';
  end if;
  if v_comment.user_id <> v_uid and public.feed_blocked(v_uid, v_comment.user_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_post_author <> v_uid and public.feed_blocked(v_uid, v_post_author) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if coalesce(p_like, true) then
    insert into public.feed_comment_likes (comment_id, user_id)
    values (p_comment_id, v_uid)
    on conflict (comment_id, user_id) do nothing;
  else
    delete from public.feed_comment_likes
    where comment_id = p_comment_id and user_id = v_uid;
  end if;

  select exists (
    select 1 from public.feed_comment_likes
    where comment_id = p_comment_id and user_id = v_uid
  ) into v_liked;
  select count(*)::int into v_count
  from public.feed_comment_likes where comment_id = p_comment_id;

  return jsonb_build_object('liked', v_liked, 'like_count', v_count);
end;
$$;

revoke all on function public.feed_like_comment(uuid, boolean) from public, anon;
grant execute on function public.feed_like_comment(uuid, boolean) to authenticated, service_role;

-- Yorum listesi: düzenleme ve beğeni alanları eklenir.
create or replace function public.feed_list_comments(p_post_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_author uuid;
  v_status public.feed_post_status;
  v_archived timestamptz;
  v_items jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select user_id, status, archived_at into v_author, v_status, v_archived
  from public.feed_posts where id = p_post_id;
  if not found then
    raise exception 'post_not_found';
  end if;
  if public.account_is_hidden(v_author) then
    raise exception 'post_not_found';
  end if;
  if v_status <> 'visible' and v_author <> v_uid then
    raise exception 'post_not_found';
  end if;
  if v_archived is not null and v_author <> v_uid then
    raise exception 'post_not_found';
  end if;
  if v_author <> v_uid and public.feed_blocked(v_uid, v_author) then
    raise exception 'post_not_found';
  end if;

  select coalesce(jsonb_agg(item order by created_at asc, id asc), '[]'::jsonb)
  into v_items
  from (
    select c.created_at, c.id,
      jsonb_build_object(
        'id', c.id,
        'user_id', c.user_id,
        'username', pr.username,
        'avatar_url', pr.avatar_url,
        'body', c.body,
        'parent_id', c.parent_id,
        'is_owner', c.user_id = v_uid,
        'can_delete', (c.user_id = v_uid or v_author = v_uid),
        'edited_at', c.edited_at,
        'like_count', (
          select count(*)::int
          from public.feed_comment_likes l
          where l.comment_id = c.id
        ),
        'liked_by_me', exists (
          select 1
          from public.feed_comment_likes l
          where l.comment_id = c.id and l.user_id = v_uid
        ),
        'created_at', c.created_at
      ) as item
    from public.feed_comments c
    join public.profiles pr on pr.id = c.user_id
    where c.post_id = p_post_id
      and not public.account_is_hidden(c.user_id)
      and (
        c.user_id = v_uid
        or not public.feed_blocked(v_uid, c.user_id)
      )
  ) s;

  return jsonb_build_object('items', v_items);
end;
$$;

revoke all on function public.feed_list_comments(uuid) from public, anon;
grant execute on function public.feed_list_comments(uuid) to authenticated, service_role;

-- Profil satırı kaldırılırken yorum beğenileri de temizlenir.
create or replace function public.feed_cleanup_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from public.feed_comments where user_id = old.id;
  delete from public.feed_likes where user_id = old.id;
  delete from public.feed_comment_likes where user_id = old.id;
  delete from public.friendships where requester_id = old.id or addressee_id = old.id;
  delete from public.feed_posts where user_id = old.id;
  return old;
end;
$$;

-- ---------------------------------------------------------------------------
-- erase_personal_data: canlı tanımın aynen kopyası; yorum beğenileri de silinir.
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
  delete from public.feed_comment_likes where user_id = p_uid;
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

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230810000', 'feed_comment_actions')
on conflict (version) do nothing;

commit;
