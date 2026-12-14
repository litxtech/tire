-- Sigo mobil admin: arkadaşlık yönetimi ve bildirim yönetimi sunucu uçları.
-- Tüm fonksiyonlar security definer + admin_require ile korunur; yazma işlemleri denetim kaydına yazılır.

begin;

-- ---------------------------------------------------------------------------
-- Yetkiler
-- ---------------------------------------------------------------------------

insert into public.admin_permissions_catalog (permission, description)
values
  ('friends.view', 'Arkadaşlık kayıtlarını görüntüleme'),
  ('friends.manage', 'Arkadaşlık kayıtlarını kaldırma'),
  ('notifications.view', 'Bildirim cihazlarını ve kuyruğu görüntüleme'),
  ('notifications.manage', 'Bildirim cihazlarını yönetme')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
values
  ('super_admin', 'friends.view'),
  ('super_admin', 'friends.manage'),
  ('super_admin', 'notifications.view'),
  ('super_admin', 'notifications.manage'),
  ('admin', 'friends.view'),
  ('admin', 'friends.manage'),
  ('admin', 'notifications.view'),
  ('admin', 'notifications.manage'),
  ('moderator', 'friends.view'),
  ('moderator', 'friends.manage'),
  ('support', 'notifications.view')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Arkadaşlık yönetimi
-- ---------------------------------------------------------------------------

create or replace function public.admin_friendships_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_counts jsonb;
begin
  perform public.admin_require('friends.view');

  select jsonb_build_object(
    'total', (select count(*) from public.friendships),
    'accepted', (select count(*) from public.friendships where status = 'accepted'),
    'pending', (select count(*) from public.friendships where status = 'pending'),
    'declined', (select count(*) from public.friendships where status = 'declined'),
    'cancelled', (select count(*) from public.friendships where status = 'cancelled'),
    'removed', (select count(*) from public.friendships where status = 'removed'),
    'pending_7d', (select count(*) from public.friendships where status = 'pending' and created_at > now() - interval '7 days'),
    'blocks_total', (select count(*) from public.blocks)
  )
  into v_counts;

  return jsonb_build_object('counts', v_counts);
end;
$$;

revoke all on function public.admin_friendships_overview() from public, anon;
grant execute on function public.admin_friendships_overview() to authenticated;

create or replace function public.admin_list_friendships(
  p_status text default null,
  p_search text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('friends.view');
  if p_status is not null and p_status not in ('pending', 'accepted', 'declined', 'cancelled', 'removed') then
    raise exception 'invalid_status';
  end if;

  select count(*)
  into v_total
  from public.friendships f
  join public.profiles rq on rq.id = f.requester_id
  join public.profiles ad on ad.id = f.addressee_id
  where (p_status is null or f.status::text = p_status)
    and (v_search is null
         or rq.username ilike '%' || v_search || '%'
         or ad.username ilike '%' || v_search || '%'
         or f.id::text ilike '%' || v_search || '%');

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      f.id,
      f.requester_id,
      rq.username as requester_username,
      rq.avatar_url as requester_avatar_url,
      f.addressee_id,
      ad.username as addressee_username,
      ad.avatar_url as addressee_avatar_url,
      f.status,
      f.created_at,
      f.responded_at,
      f.updated_at
    from public.friendships f
    join public.profiles rq on rq.id = f.requester_id
    join public.profiles ad on ad.id = f.addressee_id
    where (p_status is null or f.status::text = p_status)
      and (v_search is null
           or rq.username ilike '%' || v_search || '%'
           or ad.username ilike '%' || v_search || '%'
           or f.id::text ilike '%' || v_search || '%')
    order by f.created_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_friendships(text, text, integer, integer) from public, anon;
grant execute on function public.admin_list_friendships(text, text, integer, integer) to authenticated;

create or replace function public.admin_remove_friendship(
  p_friendship_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before jsonb;
  v_after jsonb;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.admin_require('friends.manage');
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select to_jsonb(f) into v_before from public.friendships f where f.id = p_friendship_id;
  if v_before is null then
    raise exception 'friendship_not_found';
  end if;
  if v_before ->> 'status' not in ('pending', 'accepted') then
    raise exception 'friendship_not_active';
  end if;

  update public.friendships
     set status = 'removed',
         responded_at = now(),
         updated_at = now()
   where id = p_friendship_id;

  select to_jsonb(f) into v_after from public.friendships f where f.id = p_friendship_id;

  perform public.admin_log(
    'friendship.remove',
    'friendships',
    p_friendship_id::text,
    v_before,
    v_after,
    v_reason
  );

  return v_after;
end;
$$;

revoke all on function public.admin_remove_friendship(uuid, text) from public, anon;
grant execute on function public.admin_remove_friendship(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Bildirim yönetimi
-- ---------------------------------------------------------------------------

create or replace function public.admin_notifications_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_counts jsonb;
  v_queue jsonb;
begin
  perform public.admin_require('notifications.view');

  select jsonb_build_object(
    'devices_total', (select count(*) from public.push_devices),
    'devices_active', (select count(*) from public.push_devices where not disabled),
    'devices_disabled', (select count(*) from public.push_devices where disabled),
    'devices_ios', (select count(*) from public.push_devices where platform = 'ios' and not disabled),
    'devices_android', (select count(*) from public.push_devices where platform = 'android' and not disabled),
    'users_with_devices', (select count(distinct user_id) from public.push_devices where not disabled)
  )
  into v_counts;

  select jsonb_build_object(
    'queued', (select count(*) from public.push_queue where status = 'queued'),
    'sending', (select count(*) from public.push_queue where status = 'sending'),
    'sent_24h', (select count(*) from public.push_queue where status = 'sent' and sent_at > now() - interval '24 hours'),
    'failed_24h', (select count(*) from public.push_queue where status = 'failed' and created_at > now() - interval '24 hours'),
    'last_sent_at', (select max(sent_at) from public.push_queue where status = 'sent')
  )
  into v_queue;

  return jsonb_build_object('devices', v_counts, 'queue', v_queue);
end;
$$;

revoke all on function public.admin_notifications_overview() from public, anon;
grant execute on function public.admin_notifications_overview() to authenticated;

create or replace function public.admin_list_push_devices(
  p_search text default null,
  p_platform text default null,
  p_active boolean default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('notifications.view');
  if p_platform is not null and p_platform not in ('ios', 'android') then
    raise exception 'invalid_platform';
  end if;

  select count(*)
  into v_total
  from public.push_devices d
  join public.profiles pr on pr.id = d.user_id
  where (p_platform is null or d.platform = p_platform)
    and (p_active is null or (not d.disabled) = p_active)
    and (v_search is null
         or pr.username ilike '%' || v_search || '%'
         or d.user_id::text ilike '%' || v_search || '%'
         or right(d.token, 8) = v_search);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.last_seen_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      d.id,
      d.user_id,
      pr.username,
      d.platform,
      d.environment,
      d.disabled,
      right(d.token, 6) as token_tail,
      d.created_at,
      d.last_seen_at
    from public.push_devices d
    join public.profiles pr on pr.id = d.user_id
    where (p_platform is null or d.platform = p_platform)
      and (p_active is null or (not d.disabled) = p_active)
      and (v_search is null
           or pr.username ilike '%' || v_search || '%'
           or d.user_id::text ilike '%' || v_search || '%'
           or right(d.token, 8) = v_search)
    order by d.last_seen_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_list_push_devices(text, text, boolean, integer, integer) from public, anon;
grant execute on function public.admin_list_push_devices(text, text, boolean, integer, integer) to authenticated;

create or replace function public.admin_set_push_device_disabled(
  p_device_id uuid,
  p_disabled boolean,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_before jsonb;
  v_after jsonb;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.admin_require('notifications.manage');
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select to_jsonb(d) into v_before from public.push_devices d where d.id = p_device_id;
  if v_before is null then
    raise exception 'device_not_found';
  end if;

  update public.push_devices
     set disabled = coalesce(p_disabled, true)
   where id = p_device_id;

  select to_jsonb(d) into v_after from public.push_devices d where d.id = p_device_id;

  perform public.admin_log(
    case when p_disabled then 'notification.device.disable' else 'notification.device.enable' end,
    'push_devices',
    p_device_id::text,
    v_before,
    v_after,
    v_reason
  );

  return v_after;
end;
$$;

revoke all on function public.admin_set_push_device_disabled(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_push_device_disabled(uuid, boolean, text) to authenticated;

notify pgrst, 'reload schema';

commit;
