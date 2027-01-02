-- =============================================================================
-- 20270627000000_conversation_delete_direct_only.sql
--
-- "Tümünü sil" / sohbet silme yalnızca bire bir (direct) sohbetleri kullanıcı
-- için gizler. Grup ve ajans odaları `delete_conversations` ile silinmez;
-- bir gruptan ayrılmak ayrı bir onay akışıyla `group_leave` üzerinden yapılır.
--
-- Canlıdaki `delete_conversations` tanımı pg_get_functiondef ile doğrulandı;
-- imza, yetkiler ve dönüş biçimi birebir korunmuştur.
-- =============================================================================

begin;

create or replace function public.delete_conversations(p_conversation_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
  v_count integer := 0;
  v_now timestamptz := now();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_conversation_ids is null
     or cardinality(p_conversation_ids) = 0
     or cardinality(p_conversation_ids) > 100 then
    raise exception 'invalid_conversations' using errcode = '22023';
  end if;

  foreach v_id in array p_conversation_ids loop
    perform public.messaging_assert_participant(v_id, v_uid);

    -- Yalnız bire bir sohbetler kullanıcı için silinebilir. Grup/ajans odası
    -- kimliği gönderilse bile katılımcı satırına deleted_at yazılmaz.
    update public.conversation_participants cp
    set deleted_at = v_now,
        pinned = false,
        archived = false,
        last_read_at = v_now
    where cp.conversation_id = v_id
      and cp.user_id = v_uid
      and (cp.deleted_at is null or cp.deleted_at < v_now)
      and exists (
        select 1
        from public.conversations c
        where c.id = v_id
          and c.kind = 'direct'
      );

    if found then
      v_count := v_count + 1;
    end if;
  end loop;

  return jsonb_build_object('deleted', v_count);
end;
$$;

revoke all on function public.delete_conversations(uuid[]) from public, anon;
grant execute on function public.delete_conversations(uuid[]) to authenticated;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270627000000', 'conversation_delete_direct_only')
on conflict (version) do update set name = excluded.name;

commit;
