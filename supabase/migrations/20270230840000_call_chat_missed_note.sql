begin;

-- ---------------------------------------------------------------------------
-- Cevapsız/yanıtsız arama notu (2026-12-27)
--
-- Karşı tarafa ulaşılamayan aramalarda sohbet kaydı "Arama kaydı" yerine
-- "Seni aradım, yoktun. Geri gelince yaz, arayacağım." metnini taşır.
-- Yeni istemci bu notu kendi dilindeki `messages.callMissedText` anahtarıyla
-- çizer; eski 1.3.0 istemcileri için gövde ve liste özeti bu metinle yazılır.
--
-- Not: Açıkça reddedilen (callee_rejected), engellenen veya bakiye yetersizliği
-- nedeniyle sonlanan aramalar bu nota dahil değildir; onlarda yedek metin
-- "Arama kaydı" olarak kalır.
-- ---------------------------------------------------------------------------

update public.messages m
set body = case
  when m.call->>'status' in ('timeout', 'cancelled')
    or (
      m.call->>'status' = 'rejected'
      and (m.call->>'end_reason' is null or m.call->>'end_reason' = 'unavailable')
    )
    or (
      m.call->>'status' = 'failed'
      and m.call->>'end_reason' = 'unavailable'
    )
  then 'Seni aradım, yoktun. Geri gelince yaz, arayacağım.'
  else 'Arama kaydı'
end
where m.kind = 'call'
  and m.call is not null;

update public.conversations c
set last_message_preview = coalesce(
  (
    select m.body
    from public.messages m
    where m.conversation_id = c.id
      and m.kind = 'call'
      and m.created_at = c.last_message_at
    order by m.created_at desc
    limit 1
  ),
  c.last_message_preview
)
where c.last_message_kind = 'call';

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
  v_body text;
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
    v_body := case
      when new.status in ('timeout', 'cancelled')
        or (
          new.status = 'rejected'
          and (new.end_reason is null or new.end_reason = 'unavailable')
        )
        or (
          new.status = 'failed'
          and new.end_reason = 'unavailable'
        )
      then 'Seni aradım, yoktun. Geri gelince yaz, arayacağım.'
      else 'Arama kaydı'
    end;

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
      v_conversation_id, new.caller_id, new.id, v_body, 'call', v_call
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
          last_message_preview = v_body,
          last_message_kind = 'call'
      where id = v_conversation_id
        and (last_message_at is null or last_message_at <= v_message_created_at);
    else
      update public.conversations
      set last_message_preview = v_body
      where id = v_conversation_id
        and last_message_kind = 'call'
        and last_message_at = v_message_created_at;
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
values ('20270230840000', 'call_chat_missed_note')
on conflict (version) do nothing;

commit;
