-- =============================================================================
-- 20270230530000_mark_messages_read_auto_match.sql
--
-- mark_messages_read: oda okunduğunda otomatik eşleştirme bildirimi de okundu
-- sayılır. Böylece kullanıcı sohbeti listeden açtığında zil üzerinde
-- "auto_match" bildirimi okunmamış olarak kalmaz; davranış `message`
-- bildirimleriyle aynıdır.
--
-- Canlı tanım birebir korunup yalnız bildirim filtresine `auto_match` eklendi.
-- =============================================================================

begin;

create or replace function public.mark_messages_read(
  p_conversation_id uuid,
  p_up_to timestamp with time zone default now()
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_show_receipts boolean := true;
  v_is_room boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform public.messaging_assert_participant(p_conversation_id, v_uid);

  select coalesce(show_read_receipts, true) into v_show_receipts
  from public.profiles_private where user_id = v_uid;

  select c.kind <> 'direct' into v_is_room
  from public.conversations c
  where c.id = p_conversation_id;

  update public.conversation_participants
  set last_read_at = greatest(coalesce(last_read_at, 'epoch'::timestamptz), p_up_to),
      last_delivered_at = greatest(coalesce(last_delivered_at, 'epoch'::timestamptz), p_up_to)
  where conversation_id = p_conversation_id and user_id = v_uid;

  if v_show_receipts then
    update public.message_receipts rc
    set delivered_at = coalesce(rc.delivered_at, now()),
        read_at = coalesce(rc.read_at, now())
    where rc.user_id = v_uid
      and rc.read_at is null
      and rc.message_id in (
        select m.id from public.messages m
        where m.conversation_id = p_conversation_id
          and m.sender_id <> v_uid
          and m.created_at <= p_up_to
      );
  end if;

  if coalesce(v_is_room, false) then
    -- "Nerede kalmıştım": son okunan mesajın kimliği (istemci ayraç için kullanır).
    update public.conversation_participants cp
    set last_seen_message_id = (
      select m.id
      from public.messages m
      where m.conversation_id = p_conversation_id
        and m.created_at <= p_up_to
      order by m.created_at desc
      limit 1
    )
    where cp.conversation_id = p_conversation_id and cp.user_id = v_uid;

    -- Odada okuyan kişi sayısını üsten yuvarlak tut: katılımcı sayısı kadar olabilir.
    update public.messages m
    set read_count = (
      select count(*)::int
      from public.message_receipts rc
      where rc.message_id = m.id and rc.read_at is not null
    )
    where m.conversation_id = p_conversation_id
      and m.created_at <= p_up_to
      and m.sender_id <> v_uid
      and m.read_count < (
        select count(*)::int
        from public.message_receipts rc
        where rc.message_id = m.id and rc.read_at is not null
      );
  end if;

  -- Sohbet bildirimi gibi otomatik eşleştirme bildirimi de oda okununca kapanır.
  update public.notifications
  set read_at = coalesce(read_at, now())
  where user_id = v_uid
    and kind in ('message', 'auto_match')
    and entity_id = p_conversation_id
    and read_at is null;

  return jsonb_build_object('ok', true);
end;
$function$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270230530000', 'mark_messages_read_auto_match')
on conflict (version) do update set name = excluded.name;

select pg_notify('pgrst', 'reload schema');

commit;
