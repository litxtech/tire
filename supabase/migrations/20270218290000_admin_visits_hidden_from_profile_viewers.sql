-- Yönetici hesapları profil ziyaretlerinde (Görüntüleyenler / Ziyaretçiler)
-- görünmez. Yalnızca yönetici hesapları (profiles_private.role admin/superadmin
-- veya admin_members kaydı bulunanlar) dışarıda kalır; normal kullanıcıların
-- ziyaretleri görünmeye devam eder.
--
-- * record_profile_view: ziyaretçi bir yönetici hesabıysa profile_views kaydı
--   yazılmaz; bildirim ve push kuyruğu da üretilmez. Engelleme/temizlik gibi
--   diğer akışlar etkilenmez.
-- * profile_viewers: daha önce yönetici hesaplarınca bırakılmış mevcut
--   ziyaretler silinmeden listeden dışlanır (geriye dönük gizleme).
--
-- Keşfet/arama tarafındaki "yönetici hesabı" tanımıyla aynı ölçüt kullanılır.

begin;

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

  -- Yönetici hesapları profil ziyaretçisi olarak kaydedilmez.
  if exists (
    select 1
    from public.profiles_private ppv
    where ppv.user_id = v_uid
      and ppv.role::text in ('admin', 'superadmin')
  ) or exists (
    select 1
    from public.admin_members am
    where am.user_id = v_uid
  ) then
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

revoke all on function public.record_profile_view(uuid) from public, anon;
grant execute on function public.record_profile_view(uuid) to authenticated;

create or replace function public.profile_viewers(p_limit integer default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  return jsonb_build_object(
    'items',
    coalesce((
      select jsonb_agg(item order by viewed_at desc)
      from (
        select
          jsonb_build_object(
            'user_id', p.id,
            'username', p.username,
            'avatar_url', p.avatar_url,
            'viewed_at', max(pv.created_at)
          ) as item,
          max(pv.created_at) as viewed_at
        from public.profile_views pv
        join public.profiles p on p.id = pv.viewer_id
        join public.profiles_private pp on pp.user_id = pv.viewer_id
        where pv.viewed_id = v_uid
          and pp.status = 'active'
          and pp.onboarding_completed
          -- Yönetici hesapları ziyaretçi listesinde görünmez.
          and pp.role::text not in ('admin', 'superadmin')
          and not exists (
            select 1 from public.admin_members am where am.user_id = pv.viewer_id
          )
          and not exists (
            select 1 from public.blocks b
            where (b.blocker_id = v_uid and b.blocked_id = pv.viewer_id)
               or (b.blocker_id = pv.viewer_id and b.blocked_id = v_uid)
          )
        group by p.id, p.username, p.avatar_url
        order by max(pv.created_at) desc
        limit v_limit
      ) s
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.profile_viewers(integer) from public, anon;
grant execute on function public.profile_viewers(integer) to authenticated;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270218290000', 'admin_visits_hidden_from_profile_viewers')
on conflict (version) do nothing;

commit;
