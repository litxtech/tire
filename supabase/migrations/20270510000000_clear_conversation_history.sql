-- =============================================================================
-- 20270510000000_clear_conversation_history.sql
--
-- "Grup sohbetini temizle": kullanıcı, bir gruptaki (veya DM'deki) geçmişi
-- yalnız kendisi için temizler. Odadan ayrılmaz, oda listede kalır; diğer
-- üyelerin geçmişi ve okundu bilgileri değişmez.
--
-- Yöntem mevcut `message_deletions` defterine yaslanır: `get_messages`,
-- `search_messages` ve `list_conversations` okunmadı sayımı bu satırları
-- zaten dışarıda bırakıyor. Böylece paylaşılan RPC gövdelerine dokunmadan
-- eski mesajlar görünümden düşer, temizlikten sonra gelen yeni mesajlar
-- normal çalışır. Temizlik anında `last_read_at = now()` yapılır; eski
-- mesajlar okunmadı sayılmaz.
-- =============================================================================

begin;

create or replace function public.clear_conversation_history(p_conversation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_count integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_conversation_id is null then
    raise exception 'invalid_conversation' using errcode = '22023';
  end if;

  perform public.messaging_assert_participant(p_conversation_id, v_uid);

  insert into public.message_deletions (message_id, user_id)
  select m.id, v_uid
    from public.messages m
   where m.conversation_id = p_conversation_id
  on conflict (message_id, user_id) do nothing;
  get diagnostics v_count = row_count;

  update public.conversation_participants
     set last_read_at = now()
   where conversation_id = p_conversation_id
     and user_id = v_uid
     and (last_read_at is null or last_read_at < now());

  return jsonb_build_object('cleared', v_count);
end;
$$;

revoke all on function public.clear_conversation_history(uuid) from public, anon;
grant execute on function public.clear_conversation_history(uuid) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270510000000', 'clear_conversation_history')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
