-- Sohbet içi hediye gönderimi (istemcide hazır olan "gift" mesaj balonu için
-- sunucu tarafı). İstemci MessageBubble/ConversationRow kind='gift' mesajını
-- zaten çiziyor; sunucuda ne mesaj türü ne de hediye yükü vardı, bu yüzden
-- sohbette hediye butonu yoktu.
--
-- Para hareketi yeniden yazılmıyor: send_chat_gift, mevcut ve doğrulanmış
-- send_profile_gift'i çağırır (fiyat, bakiye, bonus/satınalınan dağıtımı,
-- coin defteri, idempotency, bildirim hepsi orada). Bu fonksiyon yalnızca
-- konuşma katılımcısını çözer, hediyeyi konuşmaya bağlar ve balonu yazar.
-- Böylece tek bir coin düşüş yolu kalır ve ikinci bir muhasebe dalı oluşmaz.
--
-- Katmanlı değişiklik: messages.gift sütunu + kind listesine 'gift',
-- gift_transactions.conversation_id + hedef kısıtının genişletilmesi,
-- messaging_message_json'a 'gift' anahtarı (realtime ve RPC aynı gövdeyi
-- döndürsün diye), push metnine hediye dalı, ve yeni send_chat_gift RPC'si.
-- Mevcut mesajların hiçbirinin davranışı değişmez; yeni sütunlar NULL gelir.
--
-- messaging_message_json ve notifications_on_message CANLI şemadan aynen
-- kopyalanıp yalnızca gereken satırlar eklenerek yeniden tanımlanır
-- (20270218110000 ve 20270102120000 sürümleri, doğrulandı 2026-12-24).

-- ============================================================================
-- 1) Mesaj tarafı: hediye yükü ve türü
-- ============================================================================

alter table public.messages
  add column if not exists gift jsonb;

alter table public.messages
  drop constraint if exists messages_kind_check;

alter table public.messages
  add constraint messages_kind_check
  check (kind in ('text', 'image', 'video', 'audio', 'file', 'system', 'location', 'gift'));

create index if not exists messages_gift_transaction_idx
  on public.messages (((gift ->> 'transaction_id')::uuid))
  where gift is not null;

-- ============================================================================
-- 2) Hediye tarafı: konuşma hedefi
-- ============================================================================

alter table public.gift_transactions
  add column if not exists conversation_id uuid
    references public.conversations (id) on delete set null;

-- gift_transactions üzerinde BEFORE UPDATE "immutable_financial_record"
-- tetiği var: satır insert'ten sonra hiçbir şekilde güncellenemez. Bu yüzden
-- konuşma bağı sonradan yazılmaz, insert anında kolon varsayılanıyla gelir.
-- Yalnızca send_chat_gift bu transaction-local ayarı açar; açık değilse
-- varsayılan NULL'dur ve profil/gönderi/arama hediyeleri etkilenmez.
alter table public.gift_transactions
  alter column conversation_id
  set default (nullif(current_setting('app.chat_gift_conversation', true), '')::uuid);

alter table public.gift_transactions
  drop constraint if exists gift_transactions_target_check;

alter table public.gift_transactions
  add constraint gift_transactions_target_check
  check (
    (call_id is not null)::int
    + (post_id is not null)::int
    + (conversation_id is not null)::int <= 1
  );

create unique index if not exists gift_transactions_conversation_sequence_idx
  on public.gift_transactions (conversation_id, server_sequence)
  where conversation_id is not null;

-- ============================================================================
-- 3) Mesaj gövdesi artık hediye yükünü de taşıyor
-- ============================================================================

create or replace function public.messaging_message_json(p_message_id uuid)
returns jsonb
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
  select jsonb_build_object(
    'id', m.id,
    'conversation_id', m.conversation_id,
    'sender_id', m.sender_id,
    'client_id', m.client_id,
    'body', case when m.deleted_for_all then null else m.body end,
    'kind', m.kind,
    'reply_to_id', m.reply_to_id,
    'edited_at', m.edited_at,
    'deleted_at', m.deleted_at,
    'deleted_for_all', m.deleted_for_all,
    'created_at', m.created_at,
    'gift', case when m.deleted_for_all then null else m.gift end,
    'sender', jsonb_build_object(
      'id', m.sender_id,
      'username', coalesce(p.username, 'deleted-user'),
      'first_name', p.first_name,
      'last_name', p.last_name,
      'avatar_url', p.avatar_url,
      'country_code', p.country_code
    ),
    'attachments', case when m.deleted_for_all then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id,
        'kind', a.kind,
        'url', a.url,
        'file_name', a.file_name,
        'content_type', a.content_type,
        'size_bytes', a.size_bytes,
        'duration_ms', a.duration_ms,
        'width', a.width,
        'height', a.height,
        'position', a.position,
        'metadata', a.metadata
      ) order by a.position, a.created_at)
      from public.message_attachments a
      where a.message_id = m.id
    ), '[]'::jsonb) end,
    'reactions', case when m.deleted_for_all then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('user_id', r.user_id, 'emoji', r.emoji))
      from public.message_reactions r
      where r.message_id = m.id
    ), '[]'::jsonb) end,
    'receipts', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', rc.user_id,
        'delivered_at', rc.delivered_at,
        'read_at', rc.read_at
      ))
      from public.message_receipts rc
      where rc.message_id = m.id
    ), '[]'::jsonb),
    'translations', coalesce((
      select jsonb_object_agg(t.language, t.body)
      from public.message_translations t
      where t.message_id = m.id
        and t.user_id = (select auth.uid())
    ), '{}'::jsonb)
  )
  from public.messages m
  left join public.profiles p on p.id = m.sender_id
  where m.id = p_message_id
    and (
      (select auth.uid()) is null
      or exists (
        select 1
        from public.conversation_participants cp
        where cp.conversation_id = m.conversation_id
          and cp.user_id = (select auth.uid())
      )
    );
$function$;

revoke all on function public.messaging_message_json(uuid) from public;
grant execute on function public.messaging_message_json(uuid) to authenticated;

-- ============================================================================
-- 4) Bildirim: hediye mesajı genel "mesaj" metniyle değil hediye olarak düşer
-- ============================================================================

create or replace function public.notifications_on_message()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_rec record;
  v_preview text := left(coalesce(new.body, ''), 140);
  v_username text;
  v_lang text;
  v_title text;
  v_body text;
begin
  if new.kind = 'system' or new.deleted_at is not null then
    return new;
  end if;

  select pr.username into v_username
  from public.profiles pr
  where pr.id = new.sender_id;

  for v_rec in
    select cp.user_id, cp.muted
    from public.conversation_participants cp
    where cp.conversation_id = new.conversation_id
      and cp.user_id <> new.sender_id
  loop
    if coalesce(v_rec.muted, false) then
      continue;
    end if;
    if public.feed_blocked(v_rec.user_id, new.sender_id) then
      continue;
    end if;
    if not public.notifications_enabled(v_rec.user_id, 'message') then
      continue;
    end if;

    -- Kayıtlı ve etkin cihazı olmayan kullanıcı için kuyruk şişirilmez.
    if not exists (
      select 1 from public.push_devices d
      where d.user_id = v_rec.user_id and not d.disabled
    ) then
      continue;
    end if;

    select pp.language into v_lang
    from public.profiles_private pp
    where pp.user_id = v_rec.user_id;

    v_title := case
      when v_username is not null and v_username <> '' then '@' || v_username
      when v_lang = 'tr' then 'Yeni mesaj'
      else 'New message'
    end;

    v_body := case
      when char_length(v_preview) > 0 then v_preview
      when new.kind = 'image' then
        case when v_lang = 'tr' then 'Sana bir fotoğraf gönderdi.' else 'Sent you a photo.' end
      when new.kind = 'video' then
        case when v_lang = 'tr' then 'Sana bir video gönderdi.' else 'Sent you a video.' end
      when new.kind = 'audio' then
        case when v_lang = 'tr' then 'Sana bir ses kaydı gönderdi.' else 'Sent you a voice message.' end
      when new.kind = 'file' then
        case when v_lang = 'tr' then 'Sana bir dosya gönderdi.' else 'Sent you a file.' end
      when new.kind = 'gift' then
        case when v_lang = 'tr' then 'Sana bir hediye gönderdi.' else 'Sent you a gift.' end
      else
        case when v_lang = 'tr' then 'Sana bir mesaj gönderdi.' else 'Sent you a message.' end
    end;

    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      v_rec.user_id,
      'message',
      'message:' || new.id::text || ':' || v_rec.user_id::text,
      jsonb_build_object(
        'title', v_title,
        'body', v_body,
        'data', jsonb_build_object(
          'deep_link', '/chat/' || new.conversation_id::text,
          'type', 'message',
          'conversation_id', new.conversation_id::text,
          'message_id', new.id::text,
          'sender_id', new.sender_id::text
        )
      )
    )
    on conflict (dedupe_key) do nothing;
  end loop;

  return new;
end;
$function$;

revoke all on function public.notifications_on_message() from public, anon, authenticated;

-- ============================================================================
-- 5) Sohbet hediyesi: para hareketi send_profile_gift'te, balon burada
-- ============================================================================

create or replace function public.send_chat_gift(
  p_conversation_id uuid,
  p_gift_id text,
  p_quantity integer default 1,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_peer uuid;
  v_key text;
  v_receipt jsonb;
  v_tx uuid;
  v_message uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_conversation_id is null then
    raise exception 'invalid_conversation' using errcode = '22023';
  end if;

  perform public.messaging_assert_participant(p_conversation_id, v_uid);
  v_peer := public.messaging_peer_of(p_conversation_id, v_uid);
  if v_peer is null or v_peer = v_uid then
    raise exception 'invalid_conversation' using errcode = '22023';
  end if;
  perform public.messaging_assert_not_blocked(v_uid, v_peer);

  v_key := left(
    coalesce(nullif(btrim(p_idempotency_key), ''), gen_random_uuid()::text),
    120
  );

  -- Aynı anahtar ikinci kez coin düşürmez: gönderilmişse yalnızca balon
  -- eksikse tamamlanır (istemci retry yolu).
  select id into v_tx
  from public.gift_transactions
  where idempotency_key = v_key
    and sender_id = v_uid
    and recipient_id = v_peer
    and call_id is null
    and post_id is null;

  if v_tx is not null then
    select id into v_message
    from public.messages
    where conversation_id = p_conversation_id
      and gift is not null
      and (gift ->> 'transaction_id')::uuid = v_tx;

    if v_message is not null then
      return jsonb_build_object(
        'event', public.build_profile_gift_receipt(v_tx),
        'message', public.messaging_message_json(v_message)
      );
    end if;
  else
    -- Konuşma bağı yalnızca insert anında yazılabilir (satır dokunulmaz),
    -- bu yüzden send_profile_gift'in insert'i görür.
    execute 'set local app.chat_gift_conversation = '
      || quote_literal(p_conversation_id::text);

    v_receipt := public.send_profile_gift(v_peer, p_gift_id, p_quantity, v_key);

    execute 'reset app.chat_gift_conversation';

    if v_receipt is null or (v_receipt ->> 'event_id') is null then
      raise exception 'gift_failed' using errcode = 'P0001';
    end if;
    v_tx := (v_receipt ->> 'event_id')::uuid;
  end if;

  v_receipt := public.build_profile_gift_receipt(v_tx);

  insert into public.messages (conversation_id, sender_id, client_id, body, kind, gift)
  values (
    p_conversation_id,
    v_uid,
    gen_random_uuid(),
    null,
    'gift',
    jsonb_build_object(
      'transaction_id', v_tx,
      'gift_id', v_receipt ->> 'gift_id',
      'quantity', coalesce((v_receipt ->> 'quantity')::integer, 1),
      'total_coins', coalesce((v_receipt ->> 'total_coins')::integer, 0),
      'rarity', v_receipt ->> 'rarity',
      'asset_key', v_receipt ->> 'gift_asset_key'
    )
  )
  returning id into v_message;

  insert into public.message_receipts (message_id, user_id)
  select v_message, user_id
  from public.conversation_participants
  where conversation_id = p_conversation_id
  on conflict do nothing;

  update public.message_receipts
  set delivered_at = coalesce(delivered_at, now()),
      read_at = coalesce(read_at, now())
  where message_id = v_message and user_id = v_uid;

  update public.conversations
  set last_message_at = (select created_at from public.messages where id = v_message),
      last_message_preview = '[gift]',
      last_message_kind = 'gift'
  where id = p_conversation_id;

  return jsonb_build_object(
    'event', v_receipt,
    'message', public.messaging_message_json(v_message)
  );
end;
$function$;

revoke all on function public.send_chat_gift(uuid, text, integer, text) from public, anon;
grant execute on function public.send_chat_gift(uuid, text, integer, text) to authenticated;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228550000', 'chat_gifts')
on conflict (version) do nothing;
