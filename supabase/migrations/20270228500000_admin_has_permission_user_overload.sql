-- Fix: 20270219000000_partner_applications.sql built the five partner-application
-- admin RPCs on top of public.admin_has_permission(p_user_id uuid, p_permission text),
-- but only the single-argument public.admin_has_permission(p_permission text) has ever
-- existed. Postgres resolves the call at execution time, so every partner tab read failed
-- with: 42883 function public.admin_has_permission(uuid, unknown) does not exist.
--
-- Additive fix only: the existing one-argument function, its ACL, the five admin RPCs and
-- every financial/commission object stay untouched. The overload mirrors the original
-- logic exactly, but for an explicitly supplied admin user id.
--
-- Privileges: these calls only ever happen inside SECURITY DEFINER functions owned by
-- postgres, so the overload is not exposed to client roles. service_role keeps execute for
-- server-side (Worker) checks that validate a specific admin user.

create or replace function public.admin_has_permission(p_user_id uuid, p_permission text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.admin_members am
    join public.profiles_private pp on pp.user_id = am.user_id
    where am.user_id = p_user_id
      and am.active
      and pp.status = 'active'
      and (
        -- Same MFA rule as the single-argument version: an admin flagged as
        -- MFA-required only counts while the current session carries aal2.
        not am.mfa_required
        or coalesce(
          nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal',
          'aal1'
        ) = 'aal2'
      )
      and (
        am.role = 'super_admin'
        or exists (
          select 1 from public.admin_role_permissions rp
          where rp.role = am.role and rp.permission = p_permission
        )
        or exists (
          select 1 from public.admin_member_permissions mp
          where mp.user_id = am.user_id and mp.permission = p_permission
        )
      )
  );
$$;

comment on function public.admin_has_permission(uuid, text) is
  'Permission check for an explicit admin user id. Mirrors admin_has_permission(text), '
  'which always uses auth.uid(). Internal/admin use only; not exposed to anon or authenticated clients.';

revoke all on function public.admin_has_permission(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_has_permission(uuid, text) to service_role;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228500000', 'admin_has_permission_user_overload')
on conflict (version) do nothing;
