-- Requested behaviour: the content-rights/consent declaration is a one-time
-- acceptance per account, not a per-upload checkbox. The share card and the
-- private-photo listing form must therefore be able to READ the state they
-- already stored.
--
-- Why a new function is required: public.content_consent_acceptances has RLS
-- enabled and is revoked from public/anon/authenticated (20270223100000), and
-- both public.content_consent_required_version() and public.enforce_content_consent()
-- are revoked from client roles as well. Nothing readable by an app session
-- exposes the acceptance row, so the client had no choice but to re-ask.
--
-- Additive fix only: no table, trigger, policy or existing RPC is touched.
-- get_content_consent_status() is a SECURITY DEFINER read that answers a single
-- question — does this user have an acceptance row at or above the required
-- version? — and returns a stable jsonb shape. It writes nothing.
--
-- Privileges: readable by signed-in app sessions only. anon stays revoked so
-- unauthenticated callers get a PostgREST 401 rather than a guessable payload,
-- and service_role keeps execute for the admin back office.

create or replace function public.get_content_consent_status()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'accepted', exists (
      select 1
      from public.content_consent_acceptances c
      where c.user_id = (select auth.uid())
        and c.version >= public.content_consent_required_version()
    ),
    'required_version', public.content_consent_required_version()
  );
$$;

revoke all on function public.get_content_consent_status() from public, anon;
grant execute on function public.get_content_consent_status() to authenticated, service_role;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228520000', 'content_consent_status')
on conflict (version) do nothing;
