-- Profil ziyareti bildirimi.
--
-- Bir kullanıcı başka birinin profilini ilk kez görüntülediğinde (günlük
-- profile_views kaydı yeni oluştuğunda) profil sahibine uygulama içi bildirim
-- yazılır ve cihazı varsa push kuyruğuna satır eklenir. Aynı kişinin aynı gün
-- tekrar ziyaretleri mükerrer bildirim üretmez; farklı günlerdeki ziyaretler
-- aynı bildirim satırını güncelleyip yeniden okunmamış yapar.
--
-- Görünür metin istemcide i18n anahtarıyla üretilir; push metni alıcının
-- diline göre burada hazırlanır. Engellenen çiftler ve pasif hesaplar
-- record_profile_view içinde zaten dışlanıyor.

begin;

-- ---------------------------------------------------------------------------
-- Tercih: profil ziyareti bildirimi
-- ---------------------------------------------------------------------------

alter table public.push_preferences
  add column if not exists profile_views boolean not null default true;

-- ---------------------------------------------------------------------------
-- Yeni bildirim türü
-- ---------------------------------------------------------------------------

alter table public.notifications
  drop constraint if exists notifications_kind_check;

alter table public.notifications
  add constraint notifications_kind_check check (kind in (
    'like', 'comment', 'friend_request', 'friend_accept',
    'message', 'missed_call', 'task', 'finance', 'system', 'profile_view'
  ));

-- Aynı ziyaretçi için tek satır: her yeni ziyaret satırı günceller.
create unique index if not exists notifications_profile_view_uidx
  on public.notifications (user_id, actor_id)
  where kind = 'profile_view' and actor_id is not null;

-- ---------------------------------------------------------------------------
-- Tercih kontrolüne yeni türü ekle
-- ---------------------------------------------------------------------------

create or replace function public.notifications_enabled(p_uid uuid, p_kind text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((
    select case p_kind
      when 'like' then likes
      when 'comment' then comments
      when 'friend_request' then friend_requests
      when 'friend_accept' then friend_requests
      when 'message' then messages
      when 'missed_call' then calls
      when 'profile_view' then profile_views
      when 'task' then tasks
      when 'finance' then finance
      when 'system' then announcements
      else true
    end
    from public.push_preferences
    where user_id = p_uid
  ), true);
$$;

revoke all on function public.notifications_enabled(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Ziyaret kaydı + bildirim + push
-- ---------------------------------------------------------------------------

create or replace function public.record_profile_view(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_day date := (now() at time zone 'UTC')::date;
  v_inserted integer := 0;
  v_username text;
  v_lang text;
  v_title text;
  v_body text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_user_id is null or p_user_id = v_uid then
    return;
  end if;

  if not exists (
    select 1
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    where p.id = p_user_id
      and pp.status = 'active'
      and pp.onboarding_completed
  ) then
    return;
  end if;

  if exists (
    select 1 from public.blocks b
    where (b.blocker_id = v_uid and b.blocked_id = p_user_id)
       or (b.blocker_id = p_user_id and b.blocked_id = v_uid)
  ) then
    return;
  end if;

  insert into public.profile_views (viewer_id, viewed_id, day)
  values (v_uid, p_user_id, v_day)
  on conflict (viewer_id, viewed_id, day) do nothing;

  get diagnostics v_inserted = row_count;
  -- Günün ilk ziyareti değilse bildirim/push tekrar üretilmez.
  if v_inserted = 0 then
    return;
  end if;

  if public.notifications_enabled(p_user_id, 'profile_view') then
    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, data
    )
    values (
      p_user_id, 'profile_view', v_uid, 'profile', v_uid,
      jsonb_build_object('user_id', v_uid)
    )
    on conflict (user_id, actor_id)
      where kind = 'profile_view' and actor_id is not null
    do update set
      created_at = now(),
      read_at = null,
      data = excluded.data;

    -- Kayıtlı ve etkin cihazı olmayan kullanıcı için kuyruk şişirilmez.
    if exists (
      select 1 from public.push_devices d
      where d.user_id = p_user_id and not d.disabled
    ) then
      select pr.username into v_username
      from public.profiles pr
      where pr.id = v_uid;

      select pp.language into v_lang
      from public.profiles_private pp
      where pp.user_id = p_user_id;

      v_title := case
        when v_lang = 'tr' then 'Profil ziyareti'
        else 'Profile visit'
      end;

      v_body := case
        when v_lang = 'tr' then
          '@' || coalesce(v_username, 'Bir kullanıcı') || ' profilini ziyaret etti.'
        else
          '@' || coalesce(v_username, 'Someone') || ' visited your profile.'
      end;

      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        p_user_id,
        'profile_view',
        'profile_view:' || v_uid::text || ':' || p_user_id::text || ':' || v_day::text,
        jsonb_build_object(
          'title', v_title,
          'body', v_body,
          'data', jsonb_build_object(
            'deep_link', case
              when v_username is not null and v_username <> '' then '/u/' || v_username
              else '/notifications'
            end,
            'type', 'profile_view',
            'user_id', v_uid::text
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end if;
end;
$$;

revoke all on function public.record_profile_view(uuid) from public;
grant execute on function public.record_profile_view(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Ayar RPC'leri: profile_views alanı
-- ---------------------------------------------------------------------------

create or replace function public.get_notification_settings()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'likes', coalesce(pp.likes, true),
    'comments', coalesce(pp.comments, true),
    'friend_requests', coalesce(pp.friend_requests, true),
    'profile_views', coalesce(pp.profile_views, true),
    'messages', coalesce(pp.messages, true),
    'calls', coalesce(pp.calls, true),
    'tasks', coalesce(pp.tasks, true),
    'finance', coalesce(pp.finance, true),
    'weekly_wealth', coalesce(pp.weekly_wealth, true),
    'announcements', coalesce(pp.announcements, true)
  )
  from (select 1) one
  left join public.push_preferences pp
    on pp.user_id = (select auth.uid());
$$;

revoke all on function public.get_notification_settings() from public, anon;
grant execute on function public.get_notification_settings() to authenticated, service_role;

create or replace function public.set_notification_settings(p_patch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
    weekly_wealth = coalesce(case when jsonb_typeof(p_patch -> 'weekly_wealth') = 'boolean'
      then (p_patch ->> 'weekly_wealth')::boolean end, weekly_wealth),
    announcements = coalesce(case when jsonb_typeof(p_patch -> 'announcements') = 'boolean'
      then (p_patch ->> 'announcements')::boolean end, announcements),
    updated_at = now()
  where user_id = v_uid;

  return public.get_notification_settings();
end;
$$;

revoke all on function public.set_notification_settings(jsonb) from public, anon;
grant execute on function public.set_notification_settings(jsonb) to authenticated, service_role;

commit;
