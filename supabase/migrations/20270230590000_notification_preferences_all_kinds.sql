-- Tüm platform bildirim türleri için tercih anahtarları.
--
-- 1) push_preferences tablosuna daha önce anahtarı olmayan türler için
--    sütunlar eklenir (varsayılan açık; eski kullanıcılar etkilenmez).
-- 2) notifications_enabled, get_notification_settings ve
--    set_notification_settings yeni tür eşlemeleriyle yeniden tanımlanır.
-- 3) Bildirim üreten sunucu fonksiyonları, ilgili anahtarı
--    notifications_enabled ile kontrol edecek şekilde güncellenir.
--
-- Yeni anahtarlar:
--   auto_match       -> otomatik eşleşme bildirimleri
--   referral         -> davet ödülü bildirimleri (görev anahtarından ayrıldı)
--   agency           -> ajans bildirimleri
--   publisher        -> yayıncılık bildirimleri
--   reengagement     -> geri dönüş hatırlatmaları (duyurulardan ayrıldı)
--   account_notices  -> hesap durumu bildirimleri
--   admin_warnings   -> yönetici uyarıları
--   admin_alerts     -> yönetim içi bildirimler (yönetici + resmî mesaj)

begin;

alter table public.push_preferences
  add column if not exists auto_match boolean default true,
  add column if not exists referral boolean default true,
  add column if not exists publisher boolean default true,
  add column if not exists agency boolean default true,
  add column if not exists reengagement boolean default true,
  add column if not exists account_notices boolean default true,
  add column if not exists admin_warnings boolean default true,
  add column if not exists admin_alerts boolean default true;

create or replace function public.notifications_enabled(p_uid uuid, p_kind text)
 returns boolean
 language sql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
  select coalesce((
    select case p_kind
      when 'like' then likes
      when 'comment' then comments
      when 'friend_request' then friend_requests
      when 'friend_accept' then friend_requests
      when 'message' then messages
      when 'missed_call' then calls
      when 'incoming_call' then calls
      when 'reservation' then reservations
      when 'profile_view' then profile_views
      when 'task' then tasks
      when 'finance' then finance
      when 'private_photo_sale' then private_photo_sales
      when 'gift' then gifts
      when 'weekly_wealth' then weekly_wealth
      when 'story_like' then stories
      when 'story_reply' then stories
      when 'new_story' then stories
      when 'auto_match' then auto_match
      when 'referral' then referral
      when 'publisher' then publisher
      when 'agency' then agency
      when 'reengagement' then reengagement
      when 'account_notice' then account_notices
      when 'admin_warning' then admin_warnings
      when 'admin_alert' then admin_alerts
      when 'official_message' then admin_alerts
      when 'announcement' then announcements
      when 'broadcast' then announcements
      when 'system' then announcements
      else true
    end
    from public.push_preferences
    where user_id = p_uid
  ), true);
$function$;

create or replace function public.get_notification_settings()
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public', 'pg_temp'
as $function$
  select jsonb_build_object(
    'likes', coalesce(pp.likes, true),
    'comments', coalesce(pp.comments, true),
    'friend_requests', coalesce(pp.friend_requests, true),
    'profile_views', coalesce(pp.profile_views, true),
    'messages', coalesce(pp.messages, true),
    'calls', coalesce(pp.calls, true),
    'tasks', coalesce(pp.tasks, true),
    'finance', coalesce(pp.finance, true),
    'private_photo_sales', coalesce(pp.private_photo_sales, true),
    'gifts', coalesce(pp.gifts, true),
    'weekly_wealth', coalesce(pp.weekly_wealth, true),
    'announcements', coalesce(pp.announcements, true),
    'stories', coalesce(pp.stories, true),
    'reservations', coalesce(pp.reservations, true),
    'auto_match', coalesce(pp.auto_match, true),
    'referral', coalesce(pp.referral, true),
    'publisher', coalesce(pp.publisher, true),
    'agency', coalesce(pp.agency, true),
    'reengagement', coalesce(pp.reengagement, true),
    'account_notices', coalesce(pp.account_notices, true),
    'admin_warnings', coalesce(pp.admin_warnings, true),
    'admin_alerts', coalesce(pp.admin_alerts, true)
  )
  from (select 1) one
  left join public.push_preferences pp
    on pp.user_id = (select auth.uid());
$function$;

create or replace function public.set_notification_settings(p_patch jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'invalid_patch' using errcode = '22023';
  end if;

  insert into public.push_preferences (user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  update public.push_preferences
  set
    likes = coalesce(case when jsonb_typeof(p_patch -> 'likes') = 'boolean'
      then (p_patch ->> 'likes')::boolean end, likes),
    comments = coalesce(case when jsonb_typeof(p_patch -> 'comments') = 'boolean'
      then (p_patch ->> 'comments')::boolean end, comments),
    friend_requests = coalesce(case when jsonb_typeof(p_patch -> 'friend_requests') = 'boolean'
      then (p_patch ->> 'friend_requests')::boolean end, friend_requests),
    profile_views = coalesce(case when jsonb_typeof(p_patch -> 'profile_views') = 'boolean'
      then (p_patch ->> 'profile_views')::boolean end, profile_views),
    messages = coalesce(case when jsonb_typeof(p_patch -> 'messages') = 'boolean'
      then (p_patch ->> 'messages')::boolean end, messages),
    calls = coalesce(case when jsonb_typeof(p_patch -> 'calls') = 'boolean'
      then (p_patch ->> 'calls')::boolean end, calls),
    tasks = coalesce(case when jsonb_typeof(p_patch -> 'tasks') = 'boolean'
      then (p_patch ->> 'tasks')::boolean end, tasks),
    finance = coalesce(case when jsonb_typeof(p_patch -> 'finance') = 'boolean'
      then (p_patch ->> 'finance')::boolean end, finance),
    private_photo_sales = coalesce(case when jsonb_typeof(p_patch -> 'private_photo_sales') = 'boolean'
      then (p_patch ->> 'private_photo_sales')::boolean end, private_photo_sales),
    gifts = coalesce(case when jsonb_typeof(p_patch -> 'gifts') = 'boolean'
      then (p_patch ->> 'gifts')::boolean end, gifts),
    weekly_wealth = coalesce(case when jsonb_typeof(p_patch -> 'weekly_wealth') = 'boolean'
      then (p_patch ->> 'weekly_wealth')::boolean end, weekly_wealth),
    announcements = coalesce(case when jsonb_typeof(p_patch -> 'announcements') = 'boolean'
      then (p_patch ->> 'announcements')::boolean end, announcements),
    stories = coalesce(case when jsonb_typeof(p_patch -> 'stories') = 'boolean'
      then (p_patch ->> 'stories')::boolean end, stories),
    reservations = coalesce(case when jsonb_typeof(p_patch -> 'reservations') = 'boolean'
      then (p_patch ->> 'reservations')::boolean end, reservations),
    auto_match = coalesce(case when jsonb_typeof(p_patch -> 'auto_match') = 'boolean'
      then (p_patch ->> 'auto_match')::boolean end, auto_match),
    referral = coalesce(case when jsonb_typeof(p_patch -> 'referral') = 'boolean'
      then (p_patch ->> 'referral')::boolean end, referral),
    publisher = coalesce(case when jsonb_typeof(p_patch -> 'publisher') = 'boolean'
      then (p_patch ->> 'publisher')::boolean end, publisher),
    agency = coalesce(case when jsonb_typeof(p_patch -> 'agency') = 'boolean'
      then (p_patch ->> 'agency')::boolean end, agency),
    reengagement = coalesce(case when jsonb_typeof(p_patch -> 'reengagement') = 'boolean'
      then (p_patch ->> 'reengagement')::boolean end, reengagement),
    account_notices = coalesce(case when jsonb_typeof(p_patch -> 'account_notices') = 'boolean'
      then (p_patch ->> 'account_notices')::boolean end, account_notices),
    admin_warnings = coalesce(case when jsonb_typeof(p_patch -> 'admin_warnings') = 'boolean'
      then (p_patch ->> 'admin_warnings')::boolean end, admin_warnings),
    admin_alerts = coalesce(case when jsonb_typeof(p_patch -> 'admin_alerts') = 'boolean'
      then (p_patch ->> 'admin_alerts')::boolean end, admin_alerts),
    updated_at = now()
  where user_id = v_uid;

  return public.get_notification_settings();
end;
$function$;

-- account_notify
CREATE OR REPLACE FUNCTION public.account_notify(p_user_id uuid, p_kind text, p_until timestamp with time zone DEFAULT NULL::timestamp with time zone, p_reason text DEFAULT NULL::text, p_language text DEFAULT NULL::text, p_direct_devices jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_language text := p_language;
  v_text jsonb;
  v_body text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_devices jsonb := p_direct_devices;
  v_pushed boolean := false;
begin
  if p_user_id is null then
    return jsonb_build_object('pushed', false);
  end if;

  if v_language is null then
    select pp.language into v_language
    from public.profiles_private pp
    where pp.user_id = p_user_id;
  end if;

  v_text := public.account_notice_text(p_kind, v_language, p_until);
  v_body := v_text ->> 'body';

  if v_reason is not null then
    v_body := v_body || E'\n' || replace(case coalesce(v_language, 'en')
      when 'tr' then 'Gerekçe: {reason}'
      when 'ar' then 'السبب: {reason}'
      when 'de' then 'Grund: {reason}'
      when 'es' then 'Motivo: {reason}'
      when 'fa' then 'دلیل: {reason}'
      when 'fil' then 'Dahilan: {reason}'
      when 'fr' then 'Motif : {reason}'
      when 'hi' then 'कारण: {reason}'
      when 'id' then 'Alasan: {reason}'
      when 'ja' then '理由: {reason}'
      when 'ko' then '사유: {reason}'
      when 'ms' then 'Sebab: {reason}'
      when 'pt' then 'Motivo: {reason}'
      when 'ru' then 'Причина: {reason}'
      when 'th' then 'เหตุผล: {reason}'
      when 'zh' then '原因：{reason}'
      else 'Reason: {reason}'
    end, '{reason}', v_reason);
  end if;

  if v_devices is null then
    select coalesce(jsonb_agg(jsonb_build_object(
      'token', d.token,
      'platform', d.platform,
      'environment', d.environment
    )), '[]'::jsonb)
    into v_devices
    from public.push_devices d
    where d.user_id = p_user_id
      and not d.disabled;
  end if;

  if public.notifications_enabled(p_user_id, 'account_notice')
     and v_devices is not null and jsonb_array_length(v_devices) > 0 then
    insert into public.push_queue (user_id, kind, dedupe_key, payload, direct_devices)
    values (
      p_user_id,
      'account_notice',
      'account_notice:' || p_kind || ':' || gen_random_uuid()::text,
      jsonb_build_object(
        'title', v_text ->> 'title',
        'body', v_body,
        'data', jsonb_build_object(
          'type', 'account_notice',
          'kind', p_kind,
          'until', p_until
        )
      ),
      case when p_direct_devices is null then null else v_devices end
    );
    v_pushed := true;
  end if;

  return jsonb_build_object(
    'pushed', v_pushed,
    'title', v_text ->> 'title',
    'body', v_body
  );
end;
$function$;

-- admin_official_reply
CREATE OR REPLACE FUNCTION public.admin_official_reply(p_conversation_id uuid, p_body text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_official uuid := public.official_account_user('sigo');
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_peer uuid;
  v_username text;
  v_status public.account_status;
  v_delivered record;
  v_admin record;
  v_title text;
  v_text text;
  v_link text;
begin
  perform public.admin_require('official_messages.send');

  if p_conversation_id is null or v_official is null then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  if v_body is null or char_length(v_body) > 4000 then
    raise exception 'invalid_message' using errcode = '22023';
  end if;

  select cp.user_id
    into v_peer
    from public.conversation_participants cp
   where cp.conversation_id = p_conversation_id
     and cp.user_id <> v_official
   order by cp.joined_at
   limit 1;

  if v_peer is null then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  -- Sohbet gerçekten resmî hesabın olmalı.
  if not exists (
    select 1
    from public.conversation_participants cp
    where cp.conversation_id = p_conversation_id
      and cp.user_id = v_official
  ) then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  select pr.username, pp.status
    into v_username, v_status
    from public.profiles pr
    join public.profiles_private pp on pp.user_id = pr.id
   where pr.id = v_peer;

  if not found then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  if v_status <> 'active' then
    raise exception 'account_not_active' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.blocks b
    where (b.blocker_id = v_peer and b.blocked_id = v_official)
       or (b.blocker_id = v_official and b.blocked_id = v_peer)
  ) then
    raise exception 'blocked' using errcode = '42501';
  end if;

  select *
    into v_delivered
    from public.official_deliver(v_peer, 'manual', v_body, 'reply', v_uid);

  if v_delivered.delivered_message_id is null then
    raise exception 'message_not_delivered' using errcode = 'P0001';
  end if;

  -- Yanıt verildiğine göre bekleyen iletiler okunmuş sayılır. Resmî hesabın
  -- kendi makbuzlarına dokunulur; kullanıcının okundu durumu değişmez.
  -- Makbuzu olmayan iletiler de burada okundu olarak üretilir.
  insert into public.message_receipts (message_id, user_id, delivered_at, read_at)
  select m.id, v_official, now(), now()
    from public.messages m
   where m.conversation_id = v_delivered.delivered_conversation_id
     and m.sender_id <> v_official
   on conflict do nothing;

  update public.message_receipts mr
     set delivered_at = coalesce(mr.delivered_at, now()),
         read_at = coalesce(mr.read_at, now())
    from public.messages answered
   where mr.message_id = answered.id
     and answered.conversation_id = v_delivered.delivered_conversation_id
     and mr.user_id = v_official
     and answered.sender_id <> v_official
     and mr.read_at is null;

  v_link := '/admin/official?conversation=' || v_delivered.delivered_conversation_id::text
    || '&user=' || v_peer::text;

  -- Gönderen hariç diğer yetkilileri bilgilendir (kendi kendine bildirim yok).
  for v_admin in
    select r.user_id, r.language
      from public.admin_queue_recipients('official_messages.view') r
     where r.user_id <> v_uid
     order by r.user_id
  loop
    if not public.notifications_enabled(v_admin.user_id, 'admin_alert') then
      continue;
    end if;

    if coalesce(v_admin.language, 'tr') = 'tr' then
      v_title := 'Sigo hesabı yanıt verdi';
      v_text := '@' || coalesce(v_username, 'üye') || ': ' || left(v_body, 120);
    else
      v_title := 'The Sigo account replied';
      v_text := '@' || coalesce(v_username, 'member') || ': ' || left(v_body, 120);
    end if;

    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, data
    )
    values (
      v_admin.user_id,
      'system',
      v_official,
      'message',
      v_delivered.delivered_message_id,
      jsonb_build_object(
        'source', 'admin_alert',
        'event', 'official_inbox_reply',
        'title', v_title,
        'body', v_text,
        'deep_link', v_link,
        'dedupe_key', 'official_inbox_reply:' || v_delivered.delivered_message_id::text,
        'conversation_id', v_delivered.delivered_conversation_id::text,
        'target_user_id', v_peer::text,
        'message_id', v_delivered.delivered_message_id::text,
        'sent_by', v_uid::text,
        'user_id', v_peer::text,
        'entity_id', v_delivered.delivered_message_id::text
      )
    );

    if exists (
      select 1 from public.push_devices d
       where d.user_id = v_admin.user_id and not d.disabled
    ) then
      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_admin.user_id,
        'admin_alert',
        'admin_alert:official_inbox_reply:' || v_delivered.delivered_message_id::text
          || ':' || v_admin.user_id::text,
        jsonb_build_object(
          'title', v_title,
          'body', v_text,
          'data', jsonb_build_object(
            'deep_link', v_link,
            'type', 'admin_alert',
            'event', 'official_inbox_reply',
            'user_id', v_peer::text,
            'conversation_id', v_delivered.delivered_conversation_id::text
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end loop;

  perform public.admin_log(
    'official_message.reply',
    'official_message',
    v_delivered.delivered_message_id::text,
    null,
    jsonb_build_object(
      'conversation_id', v_delivered.delivered_conversation_id::text,
      'target_user_id', v_peer::text,
      'target_username', v_username,
      'body_preview', left(v_body, 160)
    ),
    'Resmî Sigo hesabından gelen kutusu yanıtı'
  );

  return jsonb_build_object(
    'message_id', v_delivered.delivered_message_id,
    'conversation_id', v_delivered.delivered_conversation_id,
    'target_user_id', v_peer,
    'target_username', v_username
  );
end;
$function$;

-- admin_send_official_message
CREATE OR REPLACE FUNCTION public.admin_send_official_message(p_target_user_id uuid, p_body text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_official uuid := public.official_account_user('sigo');
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_status public.account_status;
  v_username text;
  v_delivered record;
  v_admin record;
  v_sender text;
  v_title text;
  v_body_push text;
  v_link text;
begin
  perform public.admin_require('official_messages.send');

  if p_target_user_id is null or v_official is null then
    raise exception 'invalid_target' using errcode = '22023';
  end if;

  if p_target_user_id = v_official then
    raise exception 'invalid_target' using errcode = '22023';
  end if;

  if v_body is null or char_length(v_body) > 4000 then
    raise exception 'invalid_message' using errcode = '22023';
  end if;

  select p.username, pp.status
    into v_username, v_status
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
   where p.id = p_target_user_id;

  if not found then
    raise exception 'user_not_found' using errcode = 'P0002';
  end if;

  if v_status <> 'active' then
    raise exception 'account_not_active' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.blocks b
    where (b.blocker_id = p_target_user_id and b.blocked_id = v_official)
       or (b.blocker_id = v_official and b.blocked_id = p_target_user_id)
  ) then
    raise exception 'blocked' using errcode = '42501';
  end if;

  select *
    into v_delivered
    from public.official_deliver(
      p_target_user_id, 'manual', v_body, 'manual', v_uid
    );

  if v_delivered.delivered_message_id is null then
    raise exception 'message_not_delivered' using errcode = 'P0001';
  end if;

  select pr.username into v_sender
  from public.profiles pr
  where pr.id = v_uid;

  -- Gönderimi yapan dışındaki yetkili yöneticilere bilgi.
  for v_admin in
    select am.user_id, pp.language
      from public.admin_members am
      join public.profiles_private pp on pp.user_id = am.user_id
     where am.active
       and pp.status = 'active'
       and am.user_id <> v_uid
       and (
         am.role = 'super_admin'
         or exists (
           select 1 from public.admin_role_permissions rp
            where rp.role = am.role
              and rp.permission = 'official_messages.send'
         )
         or exists (
           select 1 from public.admin_member_permissions mp
            where mp.user_id = am.user_id
              and mp.permission = 'official_messages.send'
         )
       )
     order by am.user_id
  loop
    if not public.notifications_enabled(v_admin.user_id, 'official_message') then
      continue;
    end if;

    if v_admin.language = 'tr' then
      v_title := 'Sigo hesabından mesaj gönderildi';
      v_body_push := '@' || coalesce(v_sender, 'admin')
        || ' → @' || coalesce(v_username, 'kullanıcı')
        || ': ' || left(v_body, 100);
    else
      v_title := 'Message sent from the Sigo account';
      v_body_push := '@' || coalesce(v_sender, 'admin')
        || ' → @' || coalesce(v_username, 'user')
        || ': ' || left(v_body, 100);
    end if;

    v_link := '/admin/users/' || p_target_user_id::text;

    insert into public.notifications (
      user_id, kind, entity_type, entity_id, data
    )
    values (
      v_admin.user_id,
      'system',
      'official_message',
      v_delivered.delivered_message_id,
      jsonb_build_object(
        'source', 'official_message',
        'title', v_title,
        'body', v_body_push,
        'deep_link', v_link,
        'target_user_id', p_target_user_id::text,
        'message_id', v_delivered.delivered_message_id::text,
        'sent_by', v_uid::text
      )
    );

    if exists (
      select 1 from public.push_devices d
       where d.user_id = v_admin.user_id and not d.disabled
    ) then
      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_admin.user_id,
        'official_message',
        'official_message:' || v_delivered.delivered_message_id::text
          || ':' || v_admin.user_id::text,
        jsonb_build_object(
          'title', v_title,
          'body', v_body_push,
          'data', jsonb_build_object(
            'deep_link', v_link,
            'type', 'official_message',
            'target_user_id', p_target_user_id::text,
            'message_id', v_delivered.delivered_message_id::text
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end loop;

  perform public.admin_log(
    'official_message.send',
    'official_message',
    v_delivered.delivered_message_id::text,
    null,
    jsonb_build_object(
      'target_user_id', p_target_user_id::text,
      'target_username', v_username,
      'conversation_id', v_delivered.delivered_conversation_id::text,
      'body_preview', left(v_body, 160)
    ),
    'Resmî Sigo hesabından manuel mesaj'
  );

  return jsonb_build_object(
    'message_id', v_delivered.delivered_message_id,
    'conversation_id', v_delivered.delivered_conversation_id,
    'target_user_id', p_target_user_id,
    'target_username', v_username
  );
end;
$function$;

-- admin_warn_user
CREATE OR REPLACE FUNCTION public.admin_warn_user(p_user_id uuid, p_message text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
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

  if public.notifications_enabled(p_user_id, 'admin_warning') then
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
  end if;

  if public.notifications_enabled(p_user_id, 'admin_warning') and exists (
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
$function$;

-- agency_notify
CREATE OR REPLACE FUNCTION public.agency_notify(p_user_id uuid, p_agency_id uuid, p_kind text, p_title text, p_body text, p_data jsonb DEFAULT '{}'::jsonb, p_dedupe text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_data jsonb;
begin
  if p_user_id is null then
    return;
  end if;
  if not public.notifications_enabled(p_user_id, 'agency') then
    return;
  end if;

  v_data := coalesce(p_data, '{}'::jsonb) || jsonb_build_object(
    'agency', true,
    'agency_kind', p_kind,
    'agency_id', p_agency_id,
    'title', left(coalesce(p_title, ''), 160),
    'body', left(coalesce(p_body, ''), 600)
  );

  insert into public.notifications (user_id, kind, data)
  values (p_user_id, 'system', v_data);

  begin
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      p_user_id,
      'agency',
      coalesce(p_dedupe, 'agency:' || gen_random_uuid()::text),
      jsonb_build_object(
        'title', p_title,
        'body', p_body,
        'data', jsonb_build_object(
          'kind', p_kind,
          'agency_id', p_agency_id,
          'url', 'sigo://agency'
        )
      )
    );
  exception when unique_violation then
    null;
  end;
end;
$function$;

-- app_announcement_notify_publish
CREATE OR REPLACE FUNCTION public.app_announcement_notify_publish(p_announcement_id uuid, p_status text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_a public.app_announcements%rowtype;
  v_notified integer := 0;
  v_queued integer := 0;
  v_targets integer := 0;
  v_link text;
  v_push_link text;
begin
  if coalesce(p_status, '') <> 'live' then
    return jsonb_build_object('queued', 0, 'notified', 0, 'reason', 'not_live');
  end if;

  select * into v_a from public.app_announcements a where a.id = p_announcement_id;
  if not found then
    return jsonb_build_object('queued', 0, 'notified', 0, 'reason', 'announcement_missing');
  end if;
  -- 8. bölüm: yönetici istemedikçe hiç kimseye push gitmez.
  if not v_a.push_enabled then
    return jsonb_build_object('queued', 0, 'notified', 0, 'reason', 'push_disabled');
  end if;

  v_link := '/announcements/' || p_announcement_id::text;
  -- Push TIKLAMA kaynağı yalnızca bildirim çubuğundan gelir; zil kutusundan açılan
  -- aynı duyuru 'detail' sayılır. Bu yüzden kuyruk payload'ına from=push yazılır,
  -- zil satırındaki temiz bağlantı korunur (11. bölüm: push-opened okuma ayrımı).
  v_push_link := v_link || '?from=push';

  -- Tek deyim: hedefler çözülür, zil satırları açılır, yalnızca zil satırı açılan
  -- kullanıcılar kuyruğa girer. Yeniden yayın (duraklat -> canlı) ikinci bir bildirim
  -- veya push üretmez: hem not exists hem dedupe_key bunun güvencesidir.
  with targets as (
    select
      r.user_id,
      r.locale,
      r.country,
      -- İstemci yön/yazı tipini gerçekten gösterilen dilden seçer: istenen dil ile
      -- çözülen dil farklı olabilir (Türkçe kaynak, Arapça hesap → İngilizçe metin).
      coalesce(x.pl ->> 'locale_used', r.locale) as locale_used,
      coalesce(x.pl ->> 'title', v_a.title) as title,
      left(coalesce(
        public.app_announcement_strip_tokens(x.pl ->> 'excerpt'),
        public.app_announcement_plain_text(x.pl -> 'blocks', 160)
      ), 160) as body
    from public.app_announcement_push_recipients(p_announcement_id) r
    cross join lateral (
      select public.app_announcement_locale_payload(p_announcement_id, r.locale) as pl
    ) x
    -- Dil zinciri çözümlenemiyorsa (çeviri yok, İngilizce yok) kullanıcıya hiçbir şey
    -- gitmez: boş ya da yanlış dilli bildirim göndermek, göstermemekten kötüdür.
    where x.pl is not null
      and public.notifications_enabled(r.user_id, 'announcement')
  ),
  notif as (
    insert into public.notifications (user_id, kind, entity_type, entity_id, data)
    select
      t.user_id,
      'system',
      'announcement',
      p_announcement_id,
      jsonb_build_object(
        'source', 'announcement',
        'event', 'announcement_published',
        'announcement_id', p_announcement_id::text,
        'category', v_a.category,
        'urgency', v_a.urgency,
        'locale', t.locale,
        'locale_used', t.locale_used,
        'title', t.title,
        'body', t.body,
        'deep_link', v_link,
        'dedupe_key', 'announcement:' || p_announcement_id::text || ':' || t.user_id::text
      )
    from targets t
    where not exists (
      select 1 from public.notifications n
      where n.user_id = t.user_id
        and n.kind = 'system'
        and n.entity_type = 'announcement'
        and n.entity_id = p_announcement_id
    )
    returning user_id
  ),
  queued as (
    insert into public.push_queue (user_id, kind, dedupe_key, payload, next_attempt_at)
    select
      n.user_id,
      'announcement',
      'announcement:' || p_announcement_id::text || ':' || n.user_id::text,
      jsonb_build_object(
        'title', t.title,
        'body', t.body,
        'announcement_id', p_announcement_id::text,
        'data', jsonb_build_object(
          'type', 'announcement',
          'source', 'announcement',
          'event', 'announcement_published',
          'announcement_id', p_announcement_id::text,
          'deep_link', v_push_link
        )
      ),
      -- Yayınlama anında tüm cihazlara aynı anda yüklenmek yerine kuyruk 20 saniyelik
      -- dilimlere bölünür: işçi her turda limiti kadar çeker; tek ani yük hem SMTP hem
      -- Expo tarafını zorluyor.
      now() + make_interval(secs => ((row_number() over (order by n.user_id)::integer / 250) * 20)::double precision)
    from notif n
    join targets t on t.user_id = n.user_id
    on conflict (dedupe_key) do nothing
    returning 1
  ),
  counted as (
    select count(*)::integer as n from targets
  )
  select (select n from counted),
         (select count(*)::integer from notif),
         (select count(*)::integer from queued)
  into v_targets, v_notified, v_queued;

  return jsonb_build_object(
    'queued', v_queued,
    'notified', v_notified,
    'targets', v_targets,
    'reason', case when v_targets = 0 then 'no_eligible_recipients' end
  );
end;
$function$;

-- auto_match_commit_pair
CREATE OR REPLACE FUNCTION public.auto_match_commit_pair(p_man uuid, p_woman uuid, p_score numeric DEFAULT NULL::numeric, p_reason text DEFAULT NULL::text, p_opening_tr text DEFAULT NULL::text, p_opening_en text DEFAULT NULL::text, p_source text DEFAULT 'ai'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_settings public.auto_match_settings%rowtype;
  v_man record;
  v_woman record;
  v_key text;
  v_conv uuid;
  v_msg uuid;
  v_pair uuid;
  v_sender uuid;
  v_official uuid;
  v_tr text;
  v_en text;
  v_opening text;
  v_man_tr boolean;
  v_woman_tr boolean;
  v_rec record;
  v_actor_name text;
  v_lang text;
  v_is_tr boolean;
  v_title text;
  v_body text;
  v_notif uuid;
  v_source text := case when p_source in ('ai', 'fallback') then p_source else 'fallback' end;
  v_default_tr text := 'En uygun çiftsiniz! Tanışın, birbirinizle görüşün.';
  v_default_en text := 'You two are a perfect match! Meet and get to know each other.';
begin
  if p_man is null or p_woman is null or p_man = p_woman then
    return jsonb_build_object('ok', false, 'reason', 'invalid_pair');
  end if;

  select * into v_settings
  from public.auto_match_settings
  where id
  for update;

  if not found or not v_settings.enabled then
    return jsonb_build_object('ok', false, 'reason', 'disabled');
  end if;

  -- Yönetici panelindeki "Otomatik eşleşme odaları" anahtarı (feature_controls).
  -- Kayıt yoksa açık sayılır; kapatılınca yeni oda, mesaj ve bildirim oluşmaz.
  if not public.feature_enabled('messages.auto_match') then
    return jsonb_build_object('ok', false, 'reason', 'disabled');
  end if;

  if (
    select count(*)::int
    from public.auto_match_pairs
    where created_at > now() - interval '24 hours'
  ) >= v_settings.max_rooms_per_day then
    return jsonb_build_object('ok', false, 'reason', 'daily_limit');
  end if;

  select
    p.id, p.username, p.first_name, p.avatar_url, p.bio,
    pp.language,
    public.discovery_gender(p.gender) as side
  into v_man
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  where p.id = p_man;

  select
    p.id, p.username, p.first_name, p.avatar_url, p.bio,
    pp.language,
    public.discovery_gender(p.gender) as side
  into v_woman
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  where p.id = p_woman;

  if v_man.id is null or v_woman.id is null then
    return jsonb_build_object('ok', false, 'reason', 'user_not_found');
  end if;

  if v_man.side is distinct from 'male' or v_woman.side is distinct from 'female' then
    return jsonb_build_object('ok', false, 'reason', 'invalid_gender');
  end if;

  if not public.auto_match_profile_ok(p_man) or not public.auto_match_profile_ok(p_woman) then
    return jsonb_build_object('ok', false, 'reason', 'not_eligible');
  end if;

  if exists (
    select 1
    from public.blocks b
    where (b.blocker_id = p_man and b.blocked_id = p_woman)
       or (b.blocker_id = p_woman and b.blocked_id = p_man)
  ) then
    return jsonb_build_object('ok', false, 'reason', 'blocked');
  end if;

  if exists (
    select 1
    from public.auto_match_pairs amp
    where (amp.man_id in (p_man, p_woman) or amp.woman_id in (p_man, p_woman))
      and amp.created_at > now() - make_interval(hours => v_settings.user_cooldown_hours)
  ) then
    return jsonb_build_object('ok', false, 'reason', 'user_cooldown');
  end if;

  if exists (
    select 1
    from public.auto_match_pairs amp
    where least(amp.man_id, amp.woman_id) = least(p_man, p_woman)
      and greatest(amp.man_id, amp.woman_id) = greatest(p_man, p_woman)
      and amp.created_at > now() - make_interval(days => v_settings.pair_cooldown_days)
  ) then
    return jsonb_build_object('ok', false, 'reason', 'pair_cooldown');
  end if;

  v_key := least(p_man::text, p_woman::text) || ':' || greatest(p_man::text, p_woman::text);

  if exists (select 1 from public.conversations c where c.pair_key = v_key) then
    return jsonb_build_object('ok', false, 'reason', 'existing_conversation');
  end if;

  -- Açılış metni: modelin iki dilli metni doğrulanır, yoksa varsayılan kullanılır.
  v_tr := btrim(regexp_replace(coalesce(p_opening_tr, ''), '\s+', ' ', 'g'));
  v_en := btrim(regexp_replace(coalesce(p_opening_en, ''), '\s+', ' ', 'g'));
  if char_length(v_tr) < 12 or char_length(v_tr) > 320 then
    v_tr := v_default_tr;
  end if;
  if char_length(v_en) < 12 or char_length(v_en) > 320 then
    v_en := v_default_en;
  end if;

  v_man_tr := lower(coalesce(v_man.language, 'en')) like 'tr%';
  v_woman_tr := lower(coalesce(v_woman.language, 'en')) like 'tr%';
  if v_man_tr and v_woman_tr then
    v_opening := v_tr;
  elsif not v_man_tr and not v_woman_tr then
    v_opening := v_en;
  else
    v_opening := v_tr || E'\n' || v_en;
  end if;

  -- DM odası (pair_key tekildir; yarışta ikinci kez açılmaz).
  insert into public.conversations (pair_key, created_by)
  values (v_key, p_man)
  returning id into v_conv;

  insert into public.conversation_participants (conversation_id, user_id)
  values (v_conv, p_man), (v_conv, p_woman)
  on conflict do nothing;

  -- Açılış sistem mesajı: gönderen resmî Sigo hesabıdır (iki tarafın da
  -- okunmamış sayacına düşer); hesap yoksa yedek olarak erkek taraf kullanılır.
  v_official := public.official_account_user('sigo');
  v_sender := coalesce(v_official, p_man);

  insert into public.messages (conversation_id, sender_id, client_id, body, kind, created_at)
  values (v_conv, v_sender, gen_random_uuid(), v_opening, 'system', now())
  returning id into v_msg;

  insert into public.message_receipts (message_id, user_id, delivered_at, read_at)
  values
    (v_msg, p_man, null, null),
    (v_msg, p_woman, null, null),
    (v_msg, v_sender, now(), now())
  on conflict do nothing;

  update public.conversations
  set last_message_at = now(),
      last_message_preview = left(v_opening, 140),
      last_message_kind = 'system'
  where id = v_conv;

  insert into public.auto_match_pairs (
    man_id, woman_id, conversation_id, message_id, score, reason, opening, source
  )
  values (
    p_man,
    p_woman,
    v_conv,
    v_msg,
    greatest(0, least(100, coalesce(p_score, 0)))::numeric(6, 2),
    left(nullif(btrim(coalesce(p_reason, '')), ''), 240),
    v_opening,
    v_source
  )
  returning id into v_pair;

  -- İki tarafa da uygulama içi bildirim + cihaz bildirimi.
  for v_rec in
    select t.recipient, t.actor
    from (
      values (p_man::uuid, p_woman::uuid), (p_woman::uuid, p_man::uuid)
    ) as t(recipient, actor)
  loop
    if not public.notifications_enabled(v_rec.recipient, 'auto_match') then
      continue;
    end if;

    select coalesce(nullif(btrim(p.first_name), ''), '@' || p.username)
    into v_actor_name
    from public.profiles p
    where p.id = v_rec.actor;

    select lower(coalesce(pp.language, 'en'))
    into v_lang
    from public.profiles_private pp
    where pp.user_id = v_rec.recipient;

    v_is_tr := v_lang like 'tr%';
    v_title := case
      when v_is_tr then 'En uygun çift sizsiniz'
      else 'You two are a perfect match'
    end;
    v_body := case
      when v_is_tr then
        coalesce(v_actor_name, 'Karşı taraf')
        || ' ile en uygun çiftsiniz. Tanışın, birbirinizle görüşün.'
      else
        'You and ' || coalesce(v_actor_name, 'your match')
        || ' are a great match. Meet and get to know each other.'
    end;

    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, group_key, data
    )
    values (
      v_rec.recipient,
      'auto_match',
      v_rec.actor,
      'conversation',
      v_conv,
      'auto_match:' || v_pair::text,
      jsonb_build_object(
        'conversation_id', v_conv::text,
        'match_id', v_pair::text,
        'deep_link', '/chat/' || v_conv::text,
        'source', 'auto_match'
      )
    )
    returning id into v_notif;

    if exists (
      select 1
      from public.push_devices d
      where d.user_id = v_rec.recipient and not d.disabled
    ) then
      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_rec.recipient,
        'auto_match',
        'auto_match:' || v_pair::text || ':' || v_rec.recipient::text,
        jsonb_build_object(
          'title', v_title,
          'body', v_body,
          'data', jsonb_build_object(
            'deep_link', '/chat/' || v_conv::text,
            'type', 'auto_match',
            'conversation_id', v_conv::text,
            'match_id', v_pair::text,
            'notification_id', v_notif::text
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end loop;

  return jsonb_build_object(
    'ok', true,
    'pair_id', v_pair,
    'conversation_id', v_conv,
    'message_id', v_msg,
    'opening', v_opening,
    'source', v_source
  );
exception
  when unique_violation then
    -- pair_key yarışı: aynı çift için ikinci oda açılmaz.
    return jsonb_build_object('ok', false, 'reason', 'existing_conversation');
end;
$function$;

-- enqueue_inactive_reengagement
CREATE OR REPLACE FUNCTION public.enqueue_inactive_reengagement(p_limit integer DEFAULT 24)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 100);
  v_cutoff timestamptz := now() - interval '2 days';
  v_row record;
  v_title text;
  v_body text;
  v_key text;
  v_rows integer;
  v_queued integer := 0;
begin
  perform pg_advisory_xact_lock(hashtext('reengagement_push:enqueue')::bigint);

  for v_row in
    with device_users as (
      select pd.user_id, max(pd.last_seen_at) as last_device_seen
      from public.push_devices pd
      where not pd.disabled
      group by pd.user_id
    ),
    days as (
      select d.user_id, max(d.last_seen_at) as last_day_seen
      from public.user_activity_days d
      where d.user_id in (select user_id from device_users)
      group by d.user_id
    ),
    sessions as (
      select s.user_id, max(s.last_seen_at) as last_session_seen
      from public.visitor_sessions s
      where s.source = 'app'
        and s.user_id in (select user_id from device_users)
      group by s.user_id
    ),
    candidates as (
      select
        du.user_id,
        coalesce(nullif(pp.language, ''), 'en') as language,
        greatest(
          coalesce(up.last_seen_at, 'epoch'::timestamptz),
          coalesce(u.last_sign_in_at, 'epoch'::timestamptz),
          coalesce(d.last_day_seen, 'epoch'::timestamptz),
          coalesce(s.last_session_seen, 'epoch'::timestamptz),
          coalesce(du.last_device_seen, 'epoch'::timestamptz),
          coalesce(pp.created_at, 'epoch'::timestamptz)
        ) as last_active_at
      from device_users du
      join public.profiles_private pp on pp.user_id = du.user_id
      join public.profiles pr on pr.id = du.user_id
      join auth.users u on u.id = du.user_id
      left join public.user_presence up on up.user_id = du.user_id
      left join days d on d.user_id = du.user_id
      left join sessions s on s.user_id = du.user_id
      where pp.status = 'active'
        and coalesce(pp.onboarding_completed, false)
        and not exists (
          select 1 from public.official_accounts oa
          where oa.user_id = du.user_id
        )
        and public.notifications_enabled(du.user_id, 'reengagement')
    )
    select c.user_id, c.language, c.last_active_at
    from candidates c
    where c.last_active_at <= v_cutoff
      and not exists (
        select 1 from public.push_queue q
        where q.dedupe_key = 'reengage_2d:' || c.user_id::text || ':'
          || to_char(c.last_active_at at time zone 'UTC', 'YYYYMMDDHH24MISS')
      )
    order by c.last_active_at desc
    limit v_limit
  loop
    v_key := 'reengage_2d:' || v_row.user_id::text || ':'
      || to_char(v_row.last_active_at at time zone 'UTC', 'YYYYMMDDHH24MISS');

    case v_row.language
      when 'tr' then
        v_title := 'Nerdesin sen?';
        v_body := 'Sen yokken yeni insanlar geldi, ortam efsane! Hadi gel, seni bekliyoruz.';
      when 'es' then
        v_title := '¿Dónde estás?';
        v_body := '¡Mientras no estabas llegaron personas nuevas y el ambiente está increíble! Vuelve, te estamos esperando.';
      when 'fr' then
        v_title := 'Où es-tu ?';
        v_body := 'De nouvelles personnes sont arrivées pendant ton absence et l''ambiance est géniale ! Reviens, on t''attend.';
      when 'de' then
        v_title := 'Wo bist du?';
        v_body := 'Während du weg warst, sind neue Leute gekommen – die Stimmung ist der Wahnsinn! Komm zurück, wir warten auf dich.';
      when 'pt' then
        v_title := 'Cadê você?';
        v_body := 'Chegaram pessoas novas enquanto você não estava e o clima está incrível! Volta, estamos te esperando.';
      when 'ru' then
        v_title := 'Ты где?';
        v_body := 'Пока тебя не было, пришли новые люди, и атмосфера просто супер! Возвращайся, мы тебя ждём.';
      when 'ar' then
        v_title := 'أين أنت؟';
        v_body := 'وصل أشخاص جدد أثناء غيابك والأجواء رائعة! تعال، نحن بانتظارك.';
      when 'fa' then
        v_title := 'کجایی؟';
        v_body := 'وقتی نبودی آدم‌های جدید اومدن و فضا فوق‌العاده‌ست! بیا، منتظرت هستیم.';
      when 'hi' then
        v_title := 'तुम कहाँ हो?';
        v_body := 'तुम्हारे बिना नए लोग आए और माहौल कमाल का है! आओ, हम तुम्हारा इंतज़ार कर रहे हैं।';
      when 'id' then
        v_title := 'Kamu di mana?';
        v_body := 'Ada orang-orang baru berdatangan saat kamu pergi dan suasananya seru banget! Ayo balik, kami menunggumu.';
      when 'ms' then
        v_title := 'Awak pergi mana?';
        v_body := 'Ada orang baharu datang semasa awak tiada dan suasananya memang hebat! Ayuh kembali, kami menunggu awak.';
      when 'fil' then
        v_title := 'Nasaan ka?';
        v_body := 'May mga bagong tao na dumating habang wala ka at sobrang saya ng vibe! Halika na, hinihintay ka namin.';
      when 'ja' then
        v_title := 'どこにいるの？';
        v_body := 'あなたがいない間に新しい人がたくさん来て、雰囲気が最高だよ！早く戻ってきてね、みんな待ってるよ。';
      when 'ko' then
        v_title := '어디 있어?';
        v_body := '너 없는 사이에 새로운 사람들이 많이 왔어, 분위기 진짜 좋아! 얼른 돌아와, 다들 기다리고 있어.';
      when 'zh' then
        v_title := '你在哪里？';
        v_body := '你不在的时候来了好多新朋友，气氛超棒！快回来吧，大家都在等你。';
      when 'th' then
        v_title := 'คุณอยู่ไหน?';
        v_body := 'ช่วงที่คุณไม่อยู่มีคนใหม่เข้ามาเพียบ บรรยากาศปังมาก! กลับมาเถอะ เรารอคุณอยู่';
      else
        v_title := 'Where are you?';
        v_body := 'New people arrived while you were gone — the atmosphere is amazing! Come on back, we''re waiting for you.';
    end case;

    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      v_row.user_id,
      'reengagement',
      v_key,
      jsonb_build_object(
        'title', v_title,
        'body', v_body,
        'data', jsonb_build_object(
          'deep_link', '/',
          'type', 'reengagement'
        )
      )
    )
    on conflict (dedupe_key) do nothing;

    get diagnostics v_rows = row_count;
    v_queued := v_queued + v_rows;
  end loop;

  return jsonb_build_object('ok', true, 'queued', v_queued);
end;
$function$;

-- notify_admins_account_event
CREATE OR REPLACE FUNCTION public.notify_admins_account_event(p_event text, p_user_id uuid, p_actor text DEFAULT 'self'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_admin record;
  v_username text;
  v_title text;
  v_body text;
  v_link text;
  v_kind_event text := case when p_event = 'registered' then 'registered' else 'deleted' end;
begin
  if p_user_id is null then
    return;
  end if;
  if p_event not in ('registered', 'deleted') then
    return;
  end if;

  select pr.username into v_username
  from public.profiles pr
  where pr.id = p_user_id;

  -- Silinen hesabın kayıt bildirimleri kişisel veri taşımasın; silme olayı
  -- aşağıda ayrı bir bildirim olarak yöneticilere iletilir.
  if p_event = 'deleted' then
    delete from public.notifications n
     where n.kind = 'system'
       and n.data ->> 'source' = 'admin_alert'
       and n.data ->> 'event' = 'registered'
       and n.data ->> 'user_id' = p_user_id::text;
  end if;

  -- Yönetici panelinden silinen hesaplar için ayrıca bildirim üretilmez;
  -- yalnızca kullanıcının kendi silme işlemi bildirilir.
  if p_event = 'deleted' and p_actor is distinct from 'self' then
    return;
  end if;

  for v_admin in
    select am.user_id, pp.language
      from public.admin_members am
      join public.profiles_private pp on pp.user_id = am.user_id
     where am.active
       and pp.status = 'active'
       and (
         am.role = 'super_admin'
         or exists (
           select 1 from public.admin_role_permissions rp
            where rp.role = am.role and rp.permission = 'users.view'
         )
         or exists (
           select 1 from public.admin_member_permissions mp
            where mp.user_id = am.user_id and mp.permission = 'users.view'
         )
       )
     order by am.user_id
  loop
    if not public.notifications_enabled(v_admin.user_id, 'admin_alert') then
      continue;
    end if;

    -- Aynı olay aynı yöneticiye iki kez yazılmasın (tekrar denemeler,
    -- ilerideki faz güncellemeleri).
    if exists (
      select 1 from public.notifications n
       where n.user_id = v_admin.user_id
         and n.kind = 'system'
         and n.data ->> 'source' = 'admin_alert'
         and n.data ->> 'event' = v_kind_event
         and n.data ->> 'user_id' = p_user_id::text
    ) then
      continue;
    end if;

    if v_admin.language = 'tr' then
      if p_event = 'registered' then
        v_title := 'Yeni kullanıcı kaydı';
        v_body := '@' || coalesce(v_username, 'Bir kullanıcı') || ' kayıt oldu';
      else
        v_title := 'Hesap silindi';
        v_body := '@' || coalesce(v_username, 'Bir kullanıcı') || ' hesabını sildi';
      end if;
    else
      if p_event = 'registered' then
        v_title := 'New user registration';
        v_body := '@' || coalesce(v_username, 'A user') || ' signed up';
      else
        v_title := 'Account deleted';
        v_body := '@' || coalesce(v_username, 'A user') || ' deleted their account';
      end if;
    end if;

    v_link := case
      when p_event = 'registered' then '/admin/users/' || p_user_id::text
      else '/admin/dashboard'
    end;

    insert into public.notifications (
      user_id, kind, entity_type, entity_id, data
    )
    values (
      v_admin.user_id,
      'system',
      'account',
      p_user_id,
      jsonb_build_object(
        'source', 'admin_alert',
        'event', v_kind_event,
        'title', v_title,
        'body', v_body,
        'deep_link', v_link,
        'user_id', p_user_id::text
      )
    );

    -- Kayıtlı ve etkin cihazı olan yöneticiye push da kuyruklanır.
    if exists (
      select 1 from public.push_devices d
       where d.user_id = v_admin.user_id and not d.disabled
    ) then
      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_admin.user_id,
        'admin_alert',
        'admin_alert:' || v_kind_event || ':' || p_user_id::text
          || ':' || v_admin.user_id::text,
        jsonb_build_object(
          'title', v_title,
          'body', v_body,
          'data', jsonb_build_object(
            'deep_link', v_link,
            'type', 'admin_alert',
            'event', v_kind_event,
            'user_id', p_user_id::text
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end loop;
end;
$function$;

-- notify_admins_queue_event
CREATE OR REPLACE FUNCTION public.notify_admins_queue_event(p_event text, p_permission text, p_title_tr text, p_title_en text, p_body_tr text, p_body_en text, p_deep_link text, p_entity_type text, p_entity_id uuid, p_subject_id uuid, p_extra jsonb DEFAULT '{}'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_admin record;
  v_title text;
  v_body text;
  v_dedupe text;
begin
  if p_deep_link is null or p_deep_link not like '/admin%' then
    return;
  end if;

  v_dedupe := p_event || ':' || coalesce(p_entity_id::text, p_subject_id::text, '');

  for v_admin in
    select r.user_id, r.language
    from public.admin_queue_recipients(p_permission) r
    order by r.user_id
  loop
    if not public.notifications_enabled(v_admin.user_id, 'admin_alert') then
      continue;
    end if;

    if exists (
      select 1 from public.notifications n
       where n.user_id = v_admin.user_id
         and n.kind = 'system'
         and n.data ->> 'source' = 'admin_alert'
         and n.data ->> 'dedupe_key' = v_dedupe
    ) then
      continue;
    end if;

    if coalesce(v_admin.language, 'tr') = 'tr' then
      v_title := p_title_tr;
      v_body := p_body_tr;
    else
      v_title := p_title_en;
      v_body := p_body_en;
    end if;

    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, data
    )
    values (
      v_admin.user_id,
      'system',
      p_subject_id,
      p_entity_type,
      p_entity_id,
      jsonb_build_object(
        'source', 'admin_alert',
        'event', p_event,
        'title', v_title,
        'body', v_body,
        'deep_link', p_deep_link,
        'dedupe_key', v_dedupe,
        'user_id', p_subject_id::text,
        'entity_id', p_entity_id::text
      ) || coalesce(p_extra, '{}'::jsonb)
    );

    if exists (
      select 1 from public.push_devices d
       where d.user_id = v_admin.user_id and not d.disabled
    ) then
      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_admin.user_id,
        'admin_alert',
        'admin_alert:' || v_dedupe || ':' || v_admin.user_id::text,
        jsonb_build_object(
          'title', v_title,
          'body', v_body,
          'data', jsonb_build_object(
            'deep_link', p_deep_link,
            'type', 'admin_alert',
            'event', p_event,
            'user_id', p_subject_id::text
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end loop;
end;
$function$;

-- publisher_notify
CREATE OR REPLACE FUNCTION public.publisher_notify(p_user_id uuid, p_kind text, p_title text, p_body text, p_data jsonb DEFAULT '{}'::jsonb, p_dedupe text DEFAULT NULL::text, p_title_en text DEFAULT NULL::text, p_body_en text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_lang text;
  v_title text;
  v_body text;
begin
  if p_user_id is null then
    return;
  end if;
  if not public.notifications_enabled(p_user_id, 'publisher') then
    return;
  end if;

  select pp.language into v_lang from public.profiles_private pp where pp.user_id = p_user_id;
  v_lang := coalesce(nullif(v_lang, ''), 'en');

  if left(v_lang, 2) = 'tr' then
    v_title := p_title;
    v_body := p_body;
  else
    v_title := coalesce(p_title_en, p_title);
    v_body := coalesce(p_body_en, p_body);
  end if;

  insert into public.notifications (user_id, kind, data)
  values (
    p_user_id,
    'system',
    jsonb_build_object(
      'source', 'publisher',
      'publisher_kind', p_kind,
      'title', v_title,
      'body', v_body
    ) || coalesce(p_data, '{}'::jsonb)
  );

  begin
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      p_user_id,
      'publisher',
      coalesce(p_dedupe, 'publisher:' || gen_random_uuid()::text),
      jsonb_build_object(
        'title', v_title,
        'body', v_body,
        'data', jsonb_build_object('kind', p_kind) || coalesce(p_data, '{}'::jsonb)
      )
    );
  exception when unique_violation then
    null;
  end;
end;
$function$;

-- referral_notify
CREATE OR REPLACE FUNCTION public.referral_notify(p_user_id uuid, p_actor_id uuid, p_entity_id uuid, p_username text, p_kind text, p_coins integer DEFAULT 0, p_dedupe text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_lang text;
  v_title text;
  v_body text;
  v_dedupe text;
  v_data jsonb;
  v_friend text;
begin
  if p_user_id is null then
    return;
  end if;

  select coalesce(nullif(language, ''), 'en')
  into v_lang
  from public.profiles_private
  where user_id = p_user_id;

  v_lang := case when v_lang = 'tr' then 'tr' else 'en' end;
  v_friend := coalesce(nullif(btrim(p_username), ''), 'SIGO');
  v_dedupe := coalesce(
    nullif(btrim(p_dedupe), ''),
    'referral:' || coalesce(p_entity_id::text, p_user_id::text) || ':' || p_kind
  );

  v_title := case p_kind
    when 'link_opened' then
      case when v_lang = 'tr' then 'Davet linkin açıldı' else 'Your invite link was opened' end
    when 'joined' then
      case when v_lang = 'tr' then 'Yeni davet kaydı' else 'New referral signup' end
    when 'registration_reward' then
      case when v_lang = 'tr' then 'Davet ödülü kazandın' else 'Referral reward earned' end
    when 'call_completed' then
      case when v_lang = 'tr' then 'İlk görüntülü görüşme tamamlandı' else 'First video call completed' end
    when 'call_reward' then
      case when v_lang = 'tr' then 'Görüşme ödülü kazandın' else 'Call reward earned' end
    when 'spending_completed' then
      case when v_lang = 'tr' then 'Coin harcaması tamamlandı' else 'Coin spending completed' end
    when 'spending_reward' then
      case when v_lang = 'tr' then 'Harcama ödülü kazandın' else 'Spending reward earned' end
    when 'referral_completed' then
      case when v_lang = 'tr' then 'Davetin tamamlandı' else 'Your referral is complete' end
    when 'final_reward' then
      case when v_lang = 'tr' then 'Final ödülü kazandın' else 'Final reward earned' end
    when 'expiring' then
      case when v_lang = 'tr' then 'Davetin sona eriyor' else 'Your referral is expiring' end
    when 'expired' then
      case when v_lang = 'tr' then 'Davet süresi doldu' else 'Referral expired' end
    when 'under_review' then
      case when v_lang = 'tr' then 'Davet incelemede' else 'Referral under review' end
    else
      case when v_lang = 'tr' then 'SIGO INVITE' else 'SIGO INVITE' end
  end;

  v_body := case p_kind
    when 'link_opened' then
      case when v_lang = 'tr'
        then 'Biri davet linkini açtı. Yeni bir arkadaşın yolda olabilir.'
        else 'Someone opened your invite link. A new friend may be on the way.'
      end
    when 'joined' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' davetini kullandı.'
        else '@' || v_friend || ' used your invite.'
      end
    when 'registration_reward' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' kaydını tamamladı. +' || p_coins || ' bonus coin hesabına eklendi.'
        else '@' || v_friend || ' completed registration. +' || p_coins || ' bonus coins were added to your wallet.'
      end
    when 'call_completed' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' ilk görüntülü görüşmesini tamamladı.'
        else '@' || v_friend || ' completed their first video call.'
      end
    when 'call_reward' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' için +' || p_coins || ' bonus coin kazandın.'
        else 'You earned +' || p_coins || ' bonus coins for @' || v_friend || '.'
      end
    when 'spending_completed' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' ilk uygun coin harcamasını yaptı.'
        else '@' || v_friend || ' made their first eligible coin spend.'
      end
    when 'spending_reward' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' için +' || p_coins || ' bonus coin kazandın.'
        else 'You earned +' || p_coins || ' bonus coins for @' || v_friend || '.'
      end
    when 'referral_completed' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' tüm davet aşamalarını tamamladı.'
        else '@' || v_friend || ' completed every referral stage.'
      end
    when 'final_reward' then
      case when v_lang = 'tr'
        then 'Final bonusu +' || p_coins || ' coin hesabına eklendi.'
        else 'The final bonus of +' || p_coins || ' coins was added to your wallet.'
      end
    when 'expiring' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' davetini tamamlamak için 3 gün kaldı.'
        else 'Only 3 days left to complete the referral for @' || v_friend || '.'
      end
    when 'expired' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' daveti süresinde tamamlanmadı. Kazanılan aşama ödülleri korunur.'
        else 'The referral for @' || v_friend || ' was not completed in time. Earned stage rewards are kept.'
      end
    when 'under_review' then
      case when v_lang = 'tr'
        then '@' || v_friend || ' daveti güvenlik incelemesinde. Ödüller onay sonrası verilecek.'
        else 'The referral for @' || v_friend || ' is under security review. Rewards will be released after approval.'
      end
    else
      case when v_lang = 'tr' then 'SIGO INVITE güncellemesi.' else 'SIGO INVITE update.' end
  end;

  v_data := jsonb_build_object(
    'task_kind', 'referral_' || p_kind,
    'referral_kind', p_kind,
    'dedupe_key', v_dedupe,
    'deep_link', '/invite',
    'friend_username', p_username,
    'coins', p_coins,
    'entity_id', p_entity_id
  );

  if public.notifications_enabled(p_user_id, 'referral') then
    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, data
    )
    values (
      p_user_id, 'task', p_actor_id, 'referral', p_entity_id, v_data
    )
    on conflict do nothing;
  end if;

  if public.notifications_enabled(p_user_id, 'referral') then
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      p_user_id,
      'referral',
      'referral_push:' || v_dedupe,
      jsonb_build_object(
        'title', v_title,
        'body', v_body,
        'data', v_data || jsonb_build_object('type', 'referral')
      )
    )
    on conflict (dedupe_key) do nothing;
  end if;
end;
$function$;

-- delete_message
CREATE OR REPLACE FUNCTION public.delete_message(p_message_id uuid, p_for_all boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_row public.messages;
  v_room jsonb;
  v_is_room boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_row from public.messages where id = p_message_id;
  if not found then
    raise exception 'not_found' using errcode = '02000';
  end if;
  perform public.messaging_assert_participant(v_row.conversation_id, v_uid);

  select c.kind <> 'direct' into v_is_room
  from public.conversations c
  where c.id = v_row.conversation_id;

  if not p_for_all then
    insert into public.message_deletions (message_id, user_id)
    values (p_message_id, v_uid)
    on conflict do nothing;
    return jsonb_build_object('ok', true, 'for_all', false);
  end if;

  if v_row.sender_id <> v_uid then
    -- Kendi mesajı değilse yalnız odada yönetici (owner/admin) silebilir; DM'de yasak.
    if coalesce(v_is_room, false) then
      v_room := public.messaging_room_of(v_row.conversation_id, v_uid);
      if v_room is null or public.messaging_role_rank(v_room ->> 'role') < 3 then
        raise exception 'forbidden' using errcode = '42501';
      end if;
    else
      raise exception 'forbidden' using errcode = '42501';
    end if;
  end if;

  update public.messages
  set deleted_at = now(),
      deleted_for_all = true,
      deleted_by_moderator = deleted_by_moderator or (v_row.sender_id <> v_uid)
  where id = p_message_id;

  update public.conversations
  set last_message_preview = null
  where id = v_row.conversation_id
    and last_message_at = v_row.created_at;

  if coalesce(v_is_room, false) and v_row.sender_id <> v_uid then
    perform public.messaging_room_audit(
      v_row.conversation_id, v_uid, 'delete_message', v_row.sender_id, p_message_id, null,
      jsonb_build_object('preview', left(coalesce(v_row.body, ''), 80))
    );
    if v_row.sender_id is not null
       and public.notifications_enabled(v_row.sender_id, 'system') then
      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_row.sender_id,
        'system',
        'room_msg_deleted:' || p_message_id::text,
        jsonb_build_object(
          'title', coalesce(v_room ->> 'title', 'Sigo'),
          'body', case
            when (select pp.language = 'tr' from public.profiles_private pp where pp.user_id = v_row.sender_id)
              then 'Mesajın bir oda yöneticisi tarafından silindi.'
            else 'Your message was removed by a room moderator.'
          end,
          'data', jsonb_build_object(
            'deep_link', '/chat/' || v_row.conversation_id::text,
            'type', 'room_message_removed',
            'conversation_id', v_row.conversation_id::text,
            'message_id', p_message_id::text
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end if;

  return jsonb_build_object('ok', true, 'for_all', true);
end;
$function$;

-- group_decide_join
CREATE OR REPLACE FUNCTION public.group_decide_join(p_request_id uuid, p_approve boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_req public.group_join_requests;
  v_state text;
begin
  select * into v_req from public.group_join_requests where id = p_request_id;
  if not found then
    raise exception 'not_found' using errcode = '02000';
  end if;
  perform public.messaging_room_assert(v_req.conversation_id, v_uid, 'admin');

  update public.group_join_requests
  set status = case when coalesce(p_approve, false) then 'approved' else 'rejected' end,
      decided_by = v_uid,
      decided_at = now(),
      updated_at = now()
  where id = p_request_id and status = 'pending';

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'already_decided');
  end if;

  if coalesce(p_approve, false) then
    v_state := public.messaging_room_add(v_req.conversation_id, v_req.requester_id, 'member', 'mentions', 'request');
  else
    v_state := 'rejected';
  end if;

  perform public.messaging_room_audit(v_req.conversation_id, v_uid, 'join_request',
    v_req.requester_id, null, v_state, jsonb_build_object('request_id', p_request_id));

  if public.notifications_enabled(v_req.requester_id, 'system') then
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      v_req.requester_id,
      'system',
      'room_join_decision:' || p_request_id::text,
      jsonb_build_object(
        'title', (select c.title from public.conversations c where c.id = v_req.conversation_id),
        'body', case when coalesce(p_approve, false) then 'Katılma isteğin onaylandı.'
                     else 'Katılma isteğin reddedildi.' end,
        'data', jsonb_build_object(
          'deep_link', '/chat/' || v_req.conversation_id::text,
          'type', 'room_join_decision',
          'conversation_id', v_req.conversation_id::text,
          'approved', coalesce(p_approve, false)
        )
      )
    )
    on conflict (dedupe_key) do nothing;
  end if;

  return jsonb_build_object('ok', true, 'state', v_state);
end;
$function$;

-- group_request_join
CREATE OR REPLACE FUNCTION public.group_request_join(p_conversation_id uuid, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_conv uuid;
  v_room jsonb;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select c.id into v_conv
  from public.conversations c
  where c.id = p_conversation_id and c.kind <> 'direct' and c.archived_at is null;
  if v_conv is null then
    raise exception 'invalid_conversation' using errcode = '22023';
  end if;

  v_room := public.messaging_room_of(p_conversation_id, v_uid);
  if v_room is not null and (v_room ->> 'banned') = 'true' then
    raise exception 'room_banned' using errcode = '42501';
  end if;

  insert into public.group_join_requests (conversation_id, requester_id, note)
  values (p_conversation_id, v_uid, left(nullif(btrim(coalesce(p_note, '')), ''), 400))
  on conflict (conversation_id, requester_id) where status = 'pending'
  do update set note = excluded.note, updated_at = now()
  returning id into v_id;

  -- Yöneticilere push (tekilleştirilmiş: oda + isteği yapan).
  insert into public.push_queue (user_id, kind, dedupe_key, payload)
  select cp.user_id,
         'system',
         'room_join_request:' || p_conversation_id::text || ':' || v_uid::text,
         jsonb_build_object(
           'title', (select c.title from public.conversations c where c.id = p_conversation_id),
           'body', 'Odaya katılma isteği var',
           'data', jsonb_build_object(
             'deep_link', '/chat/' || p_conversation_id::text,
             'type', 'room_join_request',
             'conversation_id', p_conversation_id::text,
             'requester_id', v_uid::text
           )
         )
  from public.conversation_participants cp
  where cp.conversation_id = p_conversation_id
    and cp.role in ('owner', 'admin')
    and cp.left_at is null and cp.banned_at is null
    and cp.user_id <> v_uid
    and public.notifications_enabled(cp.user_id, 'system')
    and exists (
      select 1 from public.push_devices d where d.user_id = cp.user_id and not d.disabled
    )
  on conflict (dedupe_key) do nothing;

  return jsonb_build_object('ok', true, 'request_id', v_id);
end;
$function$;

-- info_request_notify_user
CREATE OR REPLACE FUNCTION public.info_request_notify_user(p_request admin_info_requests, p_event text, p_title_tr text, p_title_en text, p_body_tr text, p_body_en text, p_extra jsonb DEFAULT '{}'::jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_lang text;
  v_title text;
  v_body text;
  v_link text;
  v_dedupe text;
begin
  select pp.language into v_lang from public.profiles_private pp where pp.user_id = p_request.user_id;
  v_lang := coalesce(nullif(v_lang, ''), 'en');

  if v_lang = 'tr' then
    v_title := p_title_tr;
    v_body := p_body_tr;
  else
    v_title := p_title_en;
    v_body := p_body_en;
  end if;

  v_link := case
    when p_request.kind = 'identity' and p_request.require_documents and not exists (
      select 1 from jsonb_array_elements(coalesce(p_request.field_catalog, '[]'::jsonb)) f
      where coalesce(nullif(f.value ->> 'field_type', ''), 'text') = 'image'
    ) then '/earnings/kyc'
    else '/info-requests'
  end;
  v_dedupe := 'info_request:' || p_event || ':' || p_request.id::text
    || ':' || coalesce(p_request.revision, 1)::text;

  insert into public.notifications (user_id, kind, entity_type, entity_id, data)
  values (
    p_request.user_id,
    'system',
    'info_request',
    p_request.id,
    jsonb_build_object(
      'source', 'info_request',
      'event', p_event,
      'kind', p_request.kind::text,
      'request_id', p_request.id::text,
      'revision', coalesce(p_request.revision, 1),
      'title', v_title,
      'body', v_body,
      'deep_link', v_link,
      'dedupe_key', v_dedupe
    ) || coalesce(p_extra, '{}'::jsonb)
  );

  if public.notifications_enabled(p_request.user_id, 'system') and exists (
    select 1 from public.push_devices d
     where d.user_id = p_request.user_id and not d.disabled
  ) then
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      p_request.user_id,
      'system',
      v_dedupe,
      jsonb_build_object(
        'title', v_title,
        'body', v_body,
        'data', jsonb_build_object(
          'deep_link', v_link,
          'type', 'info_request',
          'event', p_event,
          'request_id', p_request.id::text,
          'revision', coalesce(p_request.revision, 1)
        )
      )
    )
    on conflict (dedupe_key) do nothing;
  end if;
end;
$function$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270230590000', 'notification_preferences_all_kinds')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
