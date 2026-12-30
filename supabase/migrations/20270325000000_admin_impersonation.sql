-- Yönetici hesap takası (impersonation).
--
-- Yönetici, seçtiği kullanıcı hesabına AYRI bir Supabase oturumuyla girer;
-- kullanıcının kendi cihazındaki oturumu bundan hiç etkilenmez (projede
-- sessions_single_per_user kapalı). Yönetici işini bitirince yalnızca kendi
-- takas oturumunu yerel kapsamda kapatır (scope=local), kullanıcı asla atılmaz.
--
-- Yetki kararı bu RPC'lerde verilir; Worker service_role ile çağırır ve hedef
-- için GoTrue generate_link + verify akışıyla taze oturum üretir. İstemci bu
-- RPC'leri doğrudan çağıramaz (yalnız service_role yetkili).
--
-- İzin: users.impersonate. Varsayılan olarak yalnızca super_admin'e açıktır
-- (super_admin katalogdaki tüm izinlere otomatik sahiptir); admin/moderatör
-- gibi diğer rollere üye bazlı izinle (admin_member_permissions) verilebilir.
begin;

insert into public.admin_permissions_catalog (permission, description)
values (
  'users.impersonate',
  'Kullanıcı hesabına yönetici olarak geçiş yapma (ayrı oturum; kullanıcı oturumu etkilenmez)'
)
on conflict (permission) do update set description = excluded.description;

create or replace function public.admin_impersonate_begin(
  p_actor_id uuid,
  p_target_user_id uuid,
  p_ip text default null,
  p_user_agent text default null
) returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_role public.admin_role;
  v_target record;
  v_ip inet;
begin
  if p_actor_id is null or p_target_user_id is null then
    raise exception 'invalid_request' using errcode = '22023';
  end if;
  if p_actor_id = p_target_user_id then
    raise exception 'cannot_impersonate_self' using errcode = '22023';
  end if;

  -- Aktör: aktif yönetici + users.impersonate (tek argümanlı helper aal
  -- kuralını da uygular; burada p_actor_id ile çağrılan iki argümanlı sürüm
  -- request.jwt.claims varsa onu, yoksa aal1 varsayar).
  if not public.admin_has_permission(p_actor_id, 'users.impersonate') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select am.role into v_role
  from public.admin_members am
  where am.user_id = p_actor_id and am.active;
  if v_role is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select u.id, u.email into v_target
  from auth.users u
  where u.id = p_target_user_id
    and u.deleted_at is null
    and coalesce(u.email, '') not like 'deleted+%@deleted.invalid';
  if v_target.id is null then
    raise exception 'target_not_found' using errcode = 'P0002';
  end if;

  -- Başka bir aktif yönetici hesabına geçiş yalnızca süper yöneticiye açıktır.
  if v_role <> 'super_admin' and exists (
    select 1 from public.admin_members am2
    where am2.user_id = p_target_user_id and am2.active
  ) then
    raise exception 'target_is_admin' using errcode = '42501';
  end if;

  begin
    if p_ip ~ '^[0-9a-fA-F:\.]+$' then
      v_ip := p_ip::inet;
    end if;
  exception when others then
    v_ip := null;
  end;

  insert into public.admin_audit_log (
    actor_id, actor_role, action, entity, entity_id,
    after_data, ip, user_agent
  )
  values (
    p_actor_id,
    v_role,
    'admin_impersonate.start',
    'user',
    p_target_user_id::text,
    jsonb_build_object(
      'target_user_id', v_target.id,
      'target_username', (select p.username from public.profiles p where p.id = v_target.id)
    ),
    v_ip,
    nullif(left(coalesce(p_user_agent, ''), 400), '')
  );

  return jsonb_build_object(
    'target_user_id', v_target.id,
    'target_email', v_target.email,
    'target_username', (select p.username from public.profiles p where p.id = v_target.id)
  );
end;
$function$;

create or replace function public.admin_impersonate_end(
  p_actor_id uuid,
  p_target_user_id uuid,
  p_outcome text default null,
  p_ip text default null,
  p_user_agent text default null
) returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_role public.admin_role;
  v_ip inet;
  v_outcome text;
begin
  if p_actor_id is null or p_target_user_id is null then
    raise exception 'invalid_request' using errcode = '22023';
  end if;

  select am.role into v_role
  from public.admin_members am
  where am.user_id = p_actor_id and am.active;
  if v_role is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_outcome := case
    when p_outcome ~ '^[a-z_]{1,40}$' then p_outcome
    else null
  end;

  begin
    if p_ip ~ '^[0-9a-fA-F:\.]+$' then
      v_ip := p_ip::inet;
    end if;
  exception when others then
    v_ip := null;
  end;

  insert into public.admin_audit_log (
    actor_id, actor_role, action, entity, entity_id,
    after_data, ip, user_agent
  )
  values (
    p_actor_id,
    v_role,
    'admin_impersonate.end',
    'user',
    p_target_user_id::text,
    jsonb_build_object(
      'target_user_id', p_target_user_id,
      'outcome', v_outcome
    ),
    v_ip,
    nullif(left(coalesce(p_user_agent, ''), 400), '')
  );

  return jsonb_build_object('ok', true);
end;
$function$;

revoke all on function public.admin_impersonate_begin(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.admin_impersonate_begin(uuid, uuid, text, text)
  to service_role;

revoke all on function public.admin_impersonate_end(uuid, uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.admin_impersonate_end(uuid, uuid, text, text, text)
  to service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270325000000', 'admin_impersonation')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';
commit;
