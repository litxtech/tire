-- Keşfet listesi yönetici moderasyonu: bir profili yalnızca yöneticinin
-- kendi görünümünden gizlemek istemci tarafında (cihaz/hesap bazlı) tutulur;
-- "herkesten gizle" ise profiles.discoverable = false yapar ve denetim kaydı
-- bırakır. Hesap durumu (status) değiştirilmez; kullanıcı uygulamayı normal
-- kullanmaya devam eder, yalnızca keşfet listelerinde görünmez.

begin;

create or replace function public.admin_set_user_discoverable(
  p_user_id uuid,
  p_discoverable boolean,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before boolean;
  v_is_admin boolean;
begin
  perform public.admin_require('users.manage');
  if p_user_id is null or p_discoverable is null then
    raise exception 'invalid_user_update';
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

  select discoverable into v_before
  from public.profiles
  where id = p_user_id;
  if not found then
    raise exception 'user_not_found';
  end if;

  if not p_discoverable and (v_reason is null or char_length(v_reason) < 3) then
    raise exception 'reason_required';
  end if;
  if v_before = p_discoverable then
    return jsonb_build_object('user_id', p_user_id, 'discoverable', p_discoverable);
  end if;

  update public.profiles
  set discoverable = p_discoverable
  where id = p_user_id;

  perform public.admin_log(
    case when p_discoverable then 'user.discover.enable' else 'user.discover.hide' end,
    'profiles',
    p_user_id::text,
    jsonb_build_object('discoverable', v_before),
    jsonb_build_object('discoverable', p_discoverable),
    v_reason
  );

  return jsonb_build_object('user_id', p_user_id, 'discoverable', p_discoverable);
end;
$$;

revoke all on function public.admin_set_user_discoverable(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_user_discoverable(uuid, boolean, text) to authenticated;

commit;
