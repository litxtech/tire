begin;

-- ---------------------------------------------------------------------------
-- Ekran görüntüsü denemesi kaydı ve yönetici moderasyonu.
--
-- * screenshot_attempts: uygulama ekran görüntüsü olayını yakaladığında
--   sunucuya yazılan deneme kaydı. İstemci yalnızca bağlamı bildirir; kullanıcı
--   adı ve hedef kullanıcı adı sunucuda profil tablosundan çözülür.
-- * report_screenshot_attempt: oturum açmış cihazın tek yazma yolu.
-- * admin_list_screenshot_attempts: yönetici paneli listeleme/arama ucu.
-- * admin_warn_user: hedef kullanıcıya bildirim + push ile yönetici uyarısı.
-- * delete_my_account: admin ve superadmin rollerinin ikisini de korur.
-- * erase_personal_data: ekran görüntüsü denemelerini de kişisel veri
--   silme kapsamına alır (kendi satırları silinir, hedef bağlantıları kopar).
-- ---------------------------------------------------------------------------

create table if not exists public.screenshot_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  username text,
  target_user_id uuid references auth.users (id) on delete set null,
  target_username text,
  surface text not null default 'app' check (surface in (
    'call', 'chat', 'messages_inbox', 'messages_compose', 'notifications',
    'private_photo_collection', 'private_photo_detail', 'private_photo_viewer',
    'app'
  )),
  entity_type text check (entity_type is null or entity_type in (
    'call', 'conversation', 'private_photo'
  )),
  entity_id text check (entity_id is null or char_length(entity_id) <= 120),
  platform text not null default 'unknown' check (platform in (
    'ios', 'android', 'web', 'unknown'
  )),
  protection_state text not null default 'unknown' check (protection_state in (
    'protected', 'suspended_ios_call', 'unprotected', 'unknown'
  )),
  live_call boolean not null default false,
  app_version text check (app_version is null or char_length(app_version) <= 40),
  created_at timestamptz not null default now()
);

create index if not exists screenshot_attempts_created_idx
  on public.screenshot_attempts (created_at desc);

create index if not exists screenshot_attempts_user_created_idx
  on public.screenshot_attempts (user_id, created_at desc);

create index if not exists screenshot_attempts_target_created_idx
  on public.screenshot_attempts (target_user_id, created_at desc)
  where target_user_id is not null;

alter table public.screenshot_attempts enable row level security;
revoke all on table public.screenshot_attempts from public, anon, authenticated;

comment on table public.screenshot_attempts is
  'Ekran görüntüsü alma denemeleri; yalnızca security definer RPC ve yönetici paneli erişir.';

create or replace function public.report_screenshot_attempt(
  p_surface text,
  p_platform text default 'unknown',
  p_protection_state text default 'unknown',
  p_live_call boolean default false,
  p_entity_type text default null,
  p_entity_id text default null,
  p_target_user_id uuid default null,
  p_app_version text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_username text;
  v_target uuid := null;
  v_target_username text;
  v_surface text := case
    when p_surface in (
      'call', 'chat', 'messages_inbox', 'messages_compose', 'notifications',
      'private_photo_collection', 'private_photo_detail', 'private_photo_viewer',
      'app'
    ) then p_surface
    else 'app'
  end;
  v_platform text := case
    when p_platform in ('ios', 'android', 'web', 'unknown') then p_platform
    else 'unknown'
  end;
  v_protection text := case
    when p_protection_state in ('protected', 'suspended_ios_call', 'unprotected', 'unknown')
      then p_protection_state
    else 'unknown'
  end;
  v_entity_type text := case
    when p_entity_type in ('call', 'conversation', 'private_photo') then p_entity_type
    else null
  end;
  v_entity_id text := nullif(left(btrim(coalesce(p_entity_id, '')), 120), '');
  v_app_version text := nullif(left(btrim(coalesce(p_app_version, '')), 40), '');
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select pr.username into v_username
    from public.profiles pr
   where pr.id = v_uid;

  if p_target_user_id is not null then
    select pr.id, pr.username into v_target, v_target_username
      from public.profiles pr
     where pr.id = p_target_user_id;
  end if;

  insert into public.screenshot_attempts (
    user_id, username, target_user_id, target_username,
    surface, entity_type, entity_id, platform, protection_state,
    live_call, app_version
  )
  values (
    v_uid, v_username, v_target, v_target_username,
    v_surface, v_entity_type, v_entity_id, v_platform, v_protection,
    coalesce(p_live_call, false), v_app_version
  )
  returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

revoke all on function public.report_screenshot_attempt(
  text, text, text, boolean, text, text, uuid, text
) from public, anon;
grant execute on function public.report_screenshot_attempt(
  text, text, text, boolean, text, text, uuid, text
) to authenticated;

create or replace function public.admin_list_screenshot_attempts(
  p_search text default null,
  p_surface text default null,
  p_user_id uuid default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_surface text := nullif(btrim(coalesce(p_surface, '')), '');
  v_total integer;
  v_rows jsonb;
begin
  perform public.admin_require('users.view');

  select count(*)::int into v_total
    from public.screenshot_attempts sa
    left join public.profiles pr on pr.id = sa.user_id
    left join public.profiles tp on tp.id = sa.target_user_id
   where (p_user_id is null or sa.user_id = p_user_id)
     and (v_surface is null or sa.surface = v_surface)
     and (
       v_search is null
       or coalesce(pr.username, sa.username, '') ilike '%' || v_search || '%'
       or coalesce(tp.username, sa.target_username, '') ilike '%' || v_search || '%'
       or coalesce(sa.entity_id, '') ilike '%' || v_search || '%'
       or sa.id::text ilike '%' || v_search || '%'
       or sa.user_id::text ilike '%' || v_search || '%'
       or coalesce(sa.target_user_id::text, '') ilike '%' || v_search || '%'
     );

  select coalesce(jsonb_agg(listed.row_obj order by listed.created_at desc, listed.id desc), '[]'::jsonb)
    into v_rows
    from (
      select sa.created_at, sa.id,
             jsonb_build_object(
               'id', sa.id,
               'created_at', sa.created_at,
               'user_id', sa.user_id,
               'username', coalesce(pr.username, sa.username),
               'target_user_id', sa.target_user_id,
               'target_username', coalesce(tp.username, sa.target_username),
               'surface', sa.surface,
               'entity_type', sa.entity_type,
               'entity_id', sa.entity_id,
               'platform', sa.platform,
               'protection_state', sa.protection_state,
               'live_call', sa.live_call,
               'app_version', sa.app_version
             ) as row_obj
        from public.screenshot_attempts sa
        left join public.profiles pr on pr.id = sa.user_id
        left join public.profiles tp on tp.id = sa.target_user_id
       where (p_user_id is null or sa.user_id = p_user_id)
         and (v_surface is null or sa.surface = v_surface)
         and (
           v_search is null
           or coalesce(pr.username, sa.username, '') ilike '%' || v_search || '%'
           or coalesce(tp.username, sa.target_username, '') ilike '%' || v_search || '%'
           or coalesce(sa.entity_id, '') ilike '%' || v_search || '%'
           or sa.id::text ilike '%' || v_search || '%'
           or sa.user_id::text ilike '%' || v_search || '%'
           or coalesce(sa.target_user_id::text, '') ilike '%' || v_search || '%'
         )
       order by sa.created_at desc, sa.id desc
       limit v_limit offset v_offset
    ) listed;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$$;

revoke all on function public.admin_list_screenshot_attempts(
  text, text, uuid, integer, integer
) from public, anon;
grant execute on function public.admin_list_screenshot_attempts(
  text, text, uuid, integer, integer
) to authenticated;

create or replace function public.admin_warn_user(
  p_user_id uuid,
  p_message text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_message text := btrim(coalesce(p_message, ''));
  v_target_status public.account_status;
  v_language text;
  v_is_admin boolean;
  v_title text;
  v_notification_id uuid;
  v_pushed boolean := false;
begin
  perform public.admin_require('users.manage');

  if p_user_id is null then
    raise exception 'invalid_user_id';
  end if;
  if p_user_id = v_uid then
    raise exception 'cannot_modify_self';
  end if;

  select exists (
    select 1 from public.admin_members where user_id = p_user_id
  ) into v_is_admin;
  if v_is_admin and public.admin_current_role() <> 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'user_not_found';
  end if;

  select pp.status, pp.language into v_target_status, v_language
    from public.profiles_private pp
   where pp.user_id = p_user_id;
  if v_target_status = 'closed' then
    raise exception 'invalid_user_status';
  end if;

  if char_length(v_message) < 3 then
    raise exception 'reason_required';
  end if;
  if char_length(v_message) > 500 then
    v_message := left(v_message, 500);
  end if;

  v_title := case coalesce(v_language, 'en')
    when 'tr' then 'Yönetici uyarısı'
    when 'ar' then 'تحذير من الإدارة'
    when 'de' then 'Verwarnung durch die Administration'
    when 'es' then 'Advertencia de la administración'
    when 'fa' then 'هشدار مدیر'
    when 'fil' then 'Babala mula sa admin'
    when 'fr' then 'Avertissement de l’administration'
    when 'hi' then 'प्रशासन की चेतावनी'
    when 'id' then 'Peringatan admin'
    when 'ja' then '管理者からの警告'
    when 'ko' then '관리자 경고'
    when 'ms' then 'Amaran pentadbir'
    when 'pt' then 'Aviso da administração'
    when 'ru' then 'Предупреждение администратора'
    when 'th' then 'คำเตือนจากผู้ดูแลระบบ'
    when 'zh' then '管理员警告'
    else 'Admin warning'
  end;

  insert into public.notifications (
    user_id, kind, entity_type, entity_id, data
  )
  values (
    p_user_id,
    'system',
    'account',
    p_user_id,
    jsonb_build_object(
      'source', 'admin_warning',
      'title', v_title,
      'body', v_message,
      'deep_link', '/notifications',
      'admin_id', v_uid::text,
      'warning_message', v_message
    )
  )
  returning id into v_notification_id;

  if exists (
    select 1 from public.push_devices d
     where d.user_id = p_user_id and not d.disabled
  ) then
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      p_user_id,
      'admin_warning',
      'admin_warning:' || v_notification_id::text || ':' || p_user_id::text,
      jsonb_build_object(
        'title', v_title,
        'body', v_message,
        'data', jsonb_build_object(
          'deep_link', '/notifications',
          'type', 'admin_warning',
          'user_id', p_user_id::text
        )
      )
    )
    on conflict (dedupe_key) do nothing;
    v_pushed := true;
  end if;

  perform public.admin_log(
    'user_warned',
    'account',
    p_user_id::text,
    null,
    jsonb_build_object(
      'notification_id', v_notification_id,
      'message', v_message,
      'pushed', v_pushed
    ),
    v_message
  );

  return jsonb_build_object(
    'ok', true,
    'user_id', p_user_id,
    'notification_id', v_notification_id,
    'pushed', v_pushed
  );
end;
$$;

revoke all on function public.admin_warn_user(uuid, text) from public, anon;
grant execute on function public.admin_warn_user(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Kendi hesabını silme: superadmin de korunmalıydı (admin_erase_account iki
-- rolü korurken burada yalnızca 'admin' kontrol ediliyordu).
-- ---------------------------------------------------------------------------

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = 'public', 'auth', 'storage', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_role text;
  v_summary jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select pp.role::text into v_role
    from public.profiles_private pp
   where pp.user_id = v_uid;

  if v_role in ('admin', 'superadmin')
     or exists (
       select 1 from public.admin_members am
        where am.user_id = v_uid and am.active
     ) then
    raise exception 'account_protected' using errcode = '42501';
  end if;

  -- Çözümü bekleyen ödeme talebi varsa para kaybı olmaması için durdur.
  if exists (
    select 1 from public.withdrawal_requests wr
     where wr.user_id = v_uid and wr.resolved_at is null
  ) then
    raise exception 'withdrawal_pending' using errcode = 'P0001';
  end if;

  -- Satır önce yazılır: yarıda kalan bir işlem bile takvimi kaydetmesin.
  insert into public.account_deletions (user_id, actor, phase)
  values (v_uid, 'self', 'personal_erased')
  on conflict (user_id) do nothing;

  v_summary := public.erase_personal_data(v_uid, 'self');

  update public.account_deletions
     set phase = 'personal_erased',
         personal_summary = coalesce(v_summary, '{}'::jsonb),
         personal_erased_at = now()
   where user_id = v_uid;
end;
$function$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------------
-- Kişisel veri silme: ekran görüntüsü denemeleri.
-- (20270131100100_private_photos_schema.sql sürümüyle birebir aynı, yalnızca
--  screenshot_attempts temizliği eklendi.)
-- ---------------------------------------------------------------------------

create or replace function public.erase_personal_data(p_uid uuid, p_actor text)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'auth', 'storage', 'pg_temp'
as $$
declare
  v_posts integer;
  v_comments integer;
  v_notifications integer;
  v_messages integer;
  v_friends integer;
  v_private_photos integer := 0;
  v_screenshot_attempts integer := 0;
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
    'actor', p_actor
  );
end;
$$;

revoke all on function public.erase_personal_data(uuid, text) from public, anon, authenticated;
grant execute on function public.erase_personal_data(uuid, text) to service_role;

commit;
