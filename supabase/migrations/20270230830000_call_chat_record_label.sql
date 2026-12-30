begin;

-- ---------------------------------------------------------------------------
-- Arama kaydı etiketi (2026-12-27)
--
-- 1.3.0 istemcileri `kind = 'call'` türünü tanımadığı için gövdesi boş arama
-- mesajlarında yedek tür adını ("Dosya" / "File") gösteriyordu. Eski
-- istemcilerde de doğru etiket görünsün diye arama mesajlarının gövdesine ve
-- sohbet özetine "Arama kaydı" yedek metni yazılır.
--
-- Yeni istemci bu yedek metni gövde olarak çizmez; arama kartını ve liste
-- özetini kendi dilindeki `messages.callRecord` anahtarıyla gösterir.
-- ---------------------------------------------------------------------------

update public.messages
set body = 'Arama kaydı'
where kind = 'call'
  and (body is null or body = '');

update public.conversations
set last_message_preview = 'Arama kaydı'
where last_message_kind = 'call';

create or replace function public.sync_call_chat_message()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_conversation_id uuid;
  v_message_id uuid;
  v_message_created_at timestamptz;
  v_call jsonb;
begin
  if tg_op = 'UPDATE' then
    if new.status is not distinct from old.status
       and new.end_reason is not distinct from old.end_reason
       and new.duration_seconds is not distinct from old.duration_seconds
       and new.answered_at is not distinct from old.answered_at
       and new.ended_at is not distinct from old.ended_at then
      return new;
    end if;
  end if;

  begin
    v_call := jsonb_build_object(
      'call_id', new.id,
      'caller_id', new.caller_id,
      'callee_id', new.callee_id,
      'status', new.status,
      'end_reason', new.end_reason,
      'duration_seconds', new.duration_seconds,
      'answered_at', new.answered_at,
      'ended_at', new.ended_at
    );

    v_conversation_id := public.ensure_direct_conversation(new.caller_id, new.callee_id);
    if v_conversation_id is null then
      return new;
    end if;

    insert into public.messages (
      conversation_id, sender_id, client_id, body, kind, call
    )
    values (
      v_conversation_id, new.caller_id, new.id, 'Arama kaydı', 'call', v_call
    )
    on conflict (conversation_id, sender_id, client_id) do update
      set call = excluded.call,
          body = excluded.body
    returning id, created_at into v_message_id, v_message_created_at;

    insert into public.message_receipts (message_id, user_id)
    select v_message_id, cp.user_id
    from public.conversation_participants cp
    where cp.conversation_id = v_conversation_id
    on conflict do nothing;

    update public.message_receipts
    set delivered_at = coalesce(delivered_at, now()),
        read_at = coalesce(read_at, now())
    where message_id = v_message_id
      and user_id = new.caller_id;

    if tg_op = 'INSERT' then
      update public.conversations
      set last_message_at = v_message_created_at,
          last_message_preview = 'Arama kaydı',
          last_message_kind = 'call'
      where id = v_conversation_id
        and (last_message_at is null or last_message_at <= v_message_created_at);
    end if;
  exception when others then
    -- Sohbet senkronu hiçbir koşulda arama/fatura akışını düşürmez.
    raise warning 'call chat sync failed for call %: %', new.id, sqlerrm;
  end;

  return new;
end;
$function$;

revoke all on function public.sync_call_chat_message() from public, anon, authenticated;

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230830000', 'call_chat_record_label')
on conflict (version) do nothing;

commit;
