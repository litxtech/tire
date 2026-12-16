-- Profil ziyareti bildirimleri için küresel açma/kapama anahtarı.
--
-- Yönetici panelindeki "Profil ziyaret bildirimleri" özellik kontrolü kapalıyken:
--   * profil ziyaretleri (profile_views) görev/ziyaret kaydı olarak yazılmaya
--     devam eder,
--   * yeni profile_view bildirimi ve push kuyruğu satırı üretilmez,
--   * mevcut profile_view bildirimleri liste, okunmamış sayacı ve ikon
--     rozetinden gizlenir (silinmez; özellik yeniden açılınca görünür).
--
-- Kayıt yoksa veya enabled=true ise özellik açık kabul edilir. Bu migration
-- özelliği başlangıçta kapalı olarak kaydeder.

begin;

insert into public.feature_controls (feature_key, enabled, updated_at)
values ('notifications.profile_views', false, now())
on conflict (feature_key) do update
  set enabled = false,
      updated_at = now();

-- ---------------------------------------------------------------------------
-- Ziyaret kaydı: kayıt her zaman yazılır; bildirim/push küresel anahtara bağlı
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
  v_notify boolean := false;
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

  select coalesce(fc.enabled, true)
  into v_notify
  from (select 1) one
  left join public.feature_controls fc
    on fc.feature_key = 'notifications.profile_views';

  if not v_notify then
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
-- Okuma RPC'leri: kapalıyken mevcut profile_view satırları gizlenir
-- ---------------------------------------------------------------------------

create or replace function public.notifications_list(
  p_limit integer default 40,
  p_before timestamptz default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_profile_views_enabled boolean;
  v_items jsonb;
  v_unread integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select coalesce(fc.enabled, true)
  into v_profile_views_enabled
  from (select 1) one
  left join public.feature_controls fc
    on fc.feature_key = 'notifications.profile_views';

  select coalesce(jsonb_agg(item order by created_at desc), '[]'::jsonb)
  into v_items
  from (
    select n.created_at, jsonb_build_object(
      'id', n.id,
      'kind', n.kind,
      'created_at', n.created_at,
      'read_at', n.read_at,
      'group_key', n.group_key,
      'preview_url', n.preview_url,
      'actor_id', n.actor_id,
      'actor_username', pr.username,
      'actor_first_name', pr.first_name,
      'actor_last_name', pr.last_name,
      'actor_avatar_url', pr.avatar_url,
      'data', n.data
    ) as item
    from public.notifications n
    left join public.profiles pr on pr.id = n.actor_id
    where n.user_id = v_uid
      and (p_before is null or n.created_at < p_before)
      and (v_profile_views_enabled or n.kind <> 'profile_view')
    order by n.created_at desc
    limit greatest(1, least(coalesce(p_limit, 40), 100))
  ) s;

  select count(*)::int into v_unread
  from public.notifications n
  where n.user_id = v_uid
    and n.read_at is null
    and (v_profile_views_enabled or n.kind <> 'profile_view');

  return jsonb_build_object('items', v_items, 'unread', v_unread);
end;
$$;

revoke all on function public.notifications_list(integer, timestamptz) from public, anon;
grant execute on function public.notifications_list(integer, timestamptz) to authenticated;

create or replace function public.notifications_unread_count()
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select count(*)::int
  from public.notifications n
  where n.user_id = (select auth.uid())
    and n.read_at is null
    and (
      n.kind <> 'profile_view'
      or coalesce((
        select fc.enabled
        from public.feature_controls fc
        where fc.feature_key = 'notifications.profile_views'
      ), true)
    );
$$;

revoke all on function public.notifications_unread_count() from public, anon;
grant execute on function public.notifications_unread_count() to authenticated;

create or replace function public.notifications_mark_read(p_ids uuid[] default null)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_unread integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  update public.notifications
  set read_at = now()
  where user_id = v_uid
    and read_at is null
    and (p_ids is null or id = any(p_ids));

  select count(*)::int into v_unread
  from public.notifications n
  where n.user_id = v_uid
    and n.read_at is null
    and (
      n.kind <> 'profile_view'
      or coalesce((
        select fc.enabled
        from public.feature_controls fc
        where fc.feature_key = 'notifications.profile_views'
      ), true)
    );

  return v_unread;
end;
$$;

revoke all on function public.notifications_mark_read(uuid[]) from public, anon;
grant execute on function public.notifications_mark_read(uuid[]) to authenticated;

create or replace function public.notifications_delete(p_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_deleted integer;
  v_unread integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_ids is null or cardinality(p_ids) = 0 then
    return jsonb_build_object('deleted', 0, 'unread', public.notifications_unread_count());
  end if;
  if cardinality(p_ids) > 500 then
    raise exception 'too_many_ids' using errcode = '22023';
  end if;

  delete from public.notifications
  where user_id = v_uid and id = any(p_ids);
  get diagnostics v_deleted = row_count;

  select count(*)::int into v_unread
  from public.notifications n
  where n.user_id = v_uid
    and n.read_at is null
    and (
      n.kind <> 'profile_view'
      or coalesce((
        select fc.enabled
        from public.feature_controls fc
        where fc.feature_key = 'notifications.profile_views'
      ), true)
    );

  return jsonb_build_object('deleted', v_deleted, 'unread', v_unread);
end;
$$;

revoke all on function public.notifications_delete(uuid[]) from public, anon;
grant execute on function public.notifications_delete(uuid[]) to authenticated;

create or replace function public.unread_badge_total(p_user_id uuid default null)
returns integer
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_caller uuid := (select auth.uid());
  v_uid uuid := coalesce(p_user_id, (select auth.uid()));
  v_profile_views_enabled boolean;
  v_notifications integer;
  v_messages integer;
begin
  if v_uid is null then
    return 0;
  end if;
  -- Oturum sahibi yalnızca kendi sayısını okuyabilir; servis rolü her kullanıcıyı.
  if v_caller is not null and v_caller <> v_uid then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select coalesce(fc.enabled, true)
  into v_profile_views_enabled
  from (select 1) one
  left join public.feature_controls fc
    on fc.feature_key = 'notifications.profile_views';

  select count(*)::int into v_notifications
  from public.notifications n
  where n.user_id = v_uid
    and n.read_at is null
    and (v_profile_views_enabled or n.kind <> 'profile_view');

  select count(*)::int into v_messages
  from public.conversation_participants cp
  join public.messages m
    on m.conversation_id = cp.conversation_id
  where cp.user_id = v_uid
    and m.sender_id <> v_uid
    and m.deleted_at is null
    and m.created_at > coalesce(cp.last_read_at, 'epoch'::timestamptz)
    and m.created_at > coalesce(cp.deleted_at, 'epoch'::timestamptz)
    and not exists (
      select 1
      from public.message_deletions md
      where md.message_id = m.id and md.user_id = v_uid
    );

  return coalesce(v_notifications, 0) + coalesce(v_messages, 0);
end;
$$;

revoke all on function public.unread_badge_total(uuid) from public, anon;
grant execute on function public.unread_badge_total(uuid) to authenticated, service_role;

commit;
