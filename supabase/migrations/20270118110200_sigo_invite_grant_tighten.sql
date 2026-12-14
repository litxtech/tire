-- İç görev yardımcıları istemci rollerine kapalıdır; yalnızca security
-- definer sarmalayıcıları çağırabilir.
begin;

revoke all on function public.get_my_invite_code() from public, anon, authenticated;
grant execute on function public.get_my_invite_code() to authenticated;

revoke all on function public.task_refresh_invites(uuid) from public, anon, authenticated;
revoke all on function public.task_progress_count(public.tasks, uuid, timestamptz, timestamptz)
  from public, anon, authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270118110200', 'sigo_invite_grant_tighten')
on conflict (version) do nothing;

commit;
