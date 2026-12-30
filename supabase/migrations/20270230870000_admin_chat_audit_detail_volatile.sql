begin;

-- admin_get_chat_conversation opens a chat and writes a chat_audit.view row via
-- admin_log(), so it cannot be STABLE (PostgREST runs STABLE RPCs in a read-only
-- transaction, which makes the audit INSERT fail). Mark it VOLATILE so the detail
-- RPC and its audit log write always execute in a read-write transaction.
alter function public.admin_get_chat_conversation(uuid, timestamptz, integer, uuid) volatile;

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230870000', 'admin_chat_audit_detail_volatile')
on conflict (version) do nothing;

commit;
