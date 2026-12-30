-- ---------------------------------------------------------------------------
-- MODERATÖR YALNIZCA UYARI ATABİLSİN (2026-12-29)
--
-- Tespit: admin_warn_user ve admin_ban_user aynı kapıyı çağırıyordu
-- (admin_require('users.manage')), bu yüzden moderatör rolü süresiz ban
-- atabiliyordu; "yalnızca uyarı" diye bir rol yoktu.
--
-- Bu migration uyarıyı ayrı bir yetkiye taşır:
--   users.warn   → kullanıcıya yönetici uyarısı gönderme
--   users.manage → hesap durumu/kısıtlama işlemleri (ban, askı, kural)
-- users.warn, bugün users.manage'a sahip rollere aynen verilir; ardından
-- moderatör rolünden users.manage alınır. Yetkisi kalan rollerin davranışı
-- değişmez.
-- ---------------------------------------------------------------------------
begin;

-- Yetki kataloğu
insert into public.admin_permissions_catalog (permission, description)
values ('users.warn', 'Kullanıcıya yönetici uyarısı gönderme (hesap durumunu değiştirmeden)')
on conflict (permission) do update set description = excluded.description;

-- Uyarı yetkisi, şu anda kullanıcı yönetebilen rollere verilir.
insert into public.admin_role_permissions (role, permission)
select rp.role, 'users.warn'
  from public.admin_role_permissions rp
 where rp.permission = 'users.manage'
on conflict do nothing;

-- Moderatör artık hesap durumunu değiştiremez, yalnızca uyarabilir.
delete from public.admin_role_permissions
 where role = 'moderator' and permission = 'users.manage';

-- ─── Uyarı fonksiyonu: kapı users.warn'a taşındı ───────────────────────────
-- Gövde canlı veritabanındaki tanımdan alınmıştır; tek değişiklik kapıdır.
CREATE OR REPLACE FUNCTION public.admin_warn_user(p_user_id uuid, p_message text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $$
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
  perform public.admin_require('users.warn');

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
$$;

-- ─── Bildirim ayarı da askıdaki hesabı dinlemiyordu ────────────────────────
-- Bu fonksiyon 2026-12-29 denetiminde askıdaki hesaba açık çıktı; ortak
-- assert_account_active (20270505000000) buradan da zorunlu kılınıyor.
CREATE OR REPLACE FUNCTION public.set_notification_settings(p_patch jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- Askıya alınmış hesap kendi bildirim ayarını bile değiştiremesin.
  perform public.assert_account_active(v_uid);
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
    live_starts = coalesce(case when jsonb_typeof(p_patch -> 'live_starts') = 'boolean'
      then (p_patch ->> 'live_starts')::boolean end, live_starts),
    updated_at = now()
  where user_id = v_uid;

  return public.get_notification_settings();
end;
$$;

alter function public.admin_warn_user(uuid, text) owner to postgres;
alter function public.set_notification_settings(jsonb) owner to postgres;

revoke all on function public.admin_warn_user(uuid, text) from anon;
revoke all on function public.set_notification_settings(jsonb) from anon;
grant execute on function public.admin_warn_user(uuid, text) to authenticated, service_role;
grant execute on function public.set_notification_settings(jsonb) to authenticated, service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270506000000', 'moderator_warn_only')
on conflict (version) do nothing;

commit;
