-- Fix: public.admin_upsert_admin_member declares "p_mfa_required boolean default true"
-- and writes coalesce(p_mfa_required, true), while neither admin client ever sends that
-- parameter (admin/src/pages/Settings.tsx MembersTab, app/src/app/admin/permissions.tsx).
-- Consequence: saving any admin through the panel silently switched admin_members.mfa_required
-- back on.
--
-- That flag is not cosmetic. public.admin_has_permission() denies a permission unless
-- "not am.mfa_required or current jwt claim aal = 'aal2'". Supabase TOTP was replaced by the
-- client-side 6-digit gate code in 20270220100000_admin_mfa_to_custom_gate.sql (which set
-- mfa_required = false precisely because no issued JWT can carry aal2 any more), so an admin
-- row with mfa_required = true fails *every* admin RPC with mfa_required/forbidden while
-- admin_me() still succeeds - the panel shell renders and each data screen errors.
--
-- Reproduced live 2026-12-24 for sonertoprak97@gmail.com (super_admin, active, 69 explicit
-- grants, mfa_required = true after an admin_member_upserted at 01:21): impersonated with
-- request.jwt.claims without "aal" -> admin_has_permission('dashboard.view') = false;
-- identical claims plus "aal":"aal2" -> true. Permissions and role were never the problem.
--
-- Scope of this migration: only the MFA parameter changes. Signature, validation order,
-- super_admin guards, permission sync and the admin_log call stay byte-identical, so
-- CREATE OR REPLACE keeps the existing owner and EXECUTE grants (re-asserted below anyway).
-- The data half frees the admins that previous saves already locked.

create or replace function public.admin_upsert_admin_member(
  p_user_id uuid,
  p_role public.admin_role,
  p_active boolean default true,
  p_mfa_required boolean default false,
  p_display_name text default null,
  p_permissions text[] default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $function$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_name text := nullif(btrim(coalesce(p_display_name, '')), '');
  v_before jsonb;
  v_after jsonb;
  v_member public.admin_members;
begin
  perform public.admin_require('admins.manage');
  if public.admin_current_role() <> 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_user_id is null or p_role is null then
    raise exception 'invalid_admin_member';
  end if;
  if v_name is not null and char_length(v_name) > 80 then
    raise exception 'invalid_display_name';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'user_not_found';
  end if;
  if p_permissions is not null and exists (
    select 1 from unnest(p_permissions) perm
    where not exists (
      select 1 from public.admin_permissions_catalog c where c.permission = perm
    )
  ) then
    raise exception 'unknown_permission';
  end if;

  if p_user_id = (select auth.uid()) and not coalesce(p_active, true) then
    raise exception 'cannot_deactivate_self';
  end if;

  if exists (
    select 1 from public.admin_members
    where user_id = p_user_id and role = 'super_admin' and active
  ) and (p_role <> 'super_admin' or not coalesce(p_active, true))
     and not exists (
       select 1 from public.admin_members
       where role = 'super_admin' and active and user_id <> p_user_id
     ) then
    raise exception 'last_super_admin';
  end if;

  select jsonb_build_object(
    'member', to_jsonb(am),
    'permissions', coalesce((
      select jsonb_agg(mp.permission order by mp.permission)
      from public.admin_member_permissions mp where mp.user_id = p_user_id
    ), '[]'::jsonb)
  )
  into v_before
  from public.admin_members am where am.user_id = p_user_id;

  -- An omitted p_mfa_required now means "no aal2 requirement", which is the only reachable
  -- state while MFA is a client-side gate code. Callers that genuinely need the flag still
  -- pass it explicitly.
  insert into public.admin_members (
    user_id, role, active, mfa_required, display_name, created_by
  )
  values (
    p_user_id, p_role, coalesce(p_active, true), coalesce(p_mfa_required, false), v_name,
    (select auth.uid())
  )
  on conflict (user_id) do update
  set role = excluded.role,
      active = excluded.active,
      mfa_required = excluded.mfa_required,
      display_name = excluded.display_name
  returning * into v_member;

  if p_permissions is not null then
    delete from public.admin_member_permissions where user_id = p_user_id;
    insert into public.admin_member_permissions (user_id, permission, granted_by)
    select p_user_id, perm, (select auth.uid())
    from unnest(p_permissions) as perm
    where perm is not null
    group by perm
    on conflict do nothing;
  end if;

  v_after := jsonb_build_object(
    'member', to_jsonb(v_member),
    'permissions', coalesce((
      select jsonb_agg(mp.permission order by mp.permission)
      from public.admin_member_permissions mp where mp.user_id = p_user_id
    ), '[]'::jsonb)
  );

  perform public.admin_log(
    'admin_member_upserted', 'admin_members', p_user_id::text,
    v_before, v_after, v_reason
  );

  return v_after;
end;
$function$;

comment on function public.admin_upsert_admin_member(
  uuid, public.admin_role, boolean, boolean, text, text[], text
) is
  'Create or update an admin member and its per-user permission grants. p_mfa_required '
  'defaults to false: no client session can reach aal2 while MFA is the client-side gate '
  'code, so an omitted value must not lock the admin out of every admin RPC.';

revoke all on function public.admin_upsert_admin_member(uuid, public.admin_role, boolean, boolean, text, text[], text) from public, anon;
grant execute on function public.admin_upsert_admin_member(uuid, public.admin_role, boolean, boolean, text, text[], text) to authenticated;

-- Free the admins that earlier saves already locked (1 active + 2 inactive rows on 2026-12-24).
update public.admin_members
set mfa_required = false, updated_at = now()
where mfa_required;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228560000', 'admin_upsert_mfa_default_off')
on conflict (version) do nothing;
