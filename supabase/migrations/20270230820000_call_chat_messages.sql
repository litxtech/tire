begin;

-- ---------------------------------------------------------------------------
-- Arama kayıtları sohbet odasında (2026-12-27)
--
-- Bir arama başladığında/bittiğinde iki tarafın doğrudan sohbeti yoksa
-- oluşturulur; varsa aynı oda kullanılır. Arama kaydı `kind = 'call'` ve
-- `messages.call` jsonb yüküyle sohbete düşer. Böylece kullanıcı görüşme
-- sonrası sohbeti hemen açar ve yazabilir; kimse "önce sohbeti başlat"
-- adımında kaybolmaz.
--
--   * messages.call: arama özeti (call_id, taraflar, durum, neden, süre,
--     yanıt/bitiş zamanları). Yalnız sunucu trigger'ı yazar.
--   * messages_kind_check: 'call' türü eklenir; istemci send_message bu türü
--     gönderemez (DM beyaz listesi değişmez).
--   * ensure_direct_conversation: çift anahtarıyla DM odasını bulur/oluşturur;
--     katılımcı satırlarını garanti eder. İç kullanım içindir, istemciye kapalı.
--   * sync_call_chat_message: calls AFTER INSERT/UPDATE trigger'ı. Kaydı
--     ekler, durum değiştikçe aynı mesajı günceller; sohbet özetini yalnız
--     ilk eklemede (daha yeni mesajı ezmeden) günceller. Hata olsa bile arama
--     akışını asla bozmaz.
--   * messaging_message_json: call yükü eklenir; mevcut alanlar korunur.
--   * notifications_on_message: call mesajları için ikinci bir "yeni mesaj"
--     push'u üretilmez (arama bildirimleri zaten ayrı kanaldan gider).
-- ---------------------------------------------------------------------------

alter table public.messages
  add column if not exists call jsonb;

alter table public.messages
  drop constraint if exists messages_call_shape_check;
alter table public.messages
  add constraint messages_call_shape_check
  check (call is null or jsonb_typeof(call) = 'object');

alter table public.messages
  drop constraint if exists messages_kind_check;
alter table public.messages
  add constraint messages_kind_check
  check (kind in ('text', 'image', 'video', 'audio', 'file', 'system', 'location', 'gift', 'call'));

create unique index if not exists messages_call_id_unique
  on public.messages ((call ->> 'call_id'))
  where kind = 'call';

-- Çift anahtarından doğrudan sohbeti bulur/oluşturur. Katılımcılar silinmiş
-- olsa bile satır yeniden açılmaz; yeni arama mesajı listenin görünürlük
-- kuralını (last_message_at > deleted_at) doğal yoldan tetikler.
create or replace function public.ensure_direct_conversation(
  p_user_a uuid,
  p_user_b uuid
)
returns uuid
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_key text;
  v_id uuid;
begin
  if p_user_a is null or p_user_b is null or p_user_a = p_user_b then
    return null;
  end if;

  v_key := least(p_user_a::text, p_user_b::text) || ':' || greatest(p_user_a::text, p_user_b::text);

  select c.id into v_id
  from public.conversations c
  where c.pair_key = v_key;

  if v_id is null then
    insert into public.conversations (pair_key, created_by)
    values (v_key, p_user_a)
    on conflict (pair_key) do update set updated_at = now()
    returning id into v_id;
  end if;

  insert into public.conversation_participants (conversation_id, user_id)
  values (v_id, p_user_a), (v_id, p_user_b)
  on conflict do nothing;

  return v_id;
end;
$function$;

revoke all on function public.ensure_direct_conversation(uuid, uuid) from public, anon, authenticated;

-- Arama satırı her değiştiğinde (durum, neden, süre, yanıt/bitiş) sohbetteki
-- arama kartını senkronlar. Mesajı gönderen taraf arayan kişidir; aranan
-- tarafta okunmamış sayacı bu mesaj üzerinden doğal olarak oluşur.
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
      v_conversation_id, new.caller_id, new.id, null, 'call', v_call
    )
    on conflict (conversation_id, sender_id, client_id) do update
      set call = excluded.call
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
          last_message_preview = '[call]',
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

drop trigger if exists calls_chat_sync on public.calls;
create trigger calls_chat_sync
  after insert or update of status, end_reason, duration_seconds, answered_at, ended_at
  on public.calls
  for each row
  execute function public.sync_call_chat_message();

-- Canlı tanımın aynısı + call yükü (gift satırının hemen altında).
CREATE OR REPLACE FUNCTION public.messaging_message_json(p_message_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
    'call', case when m.deleted_for_all then null else m.call end,
    -- Oda alanları (DM'de null/boş gelir; istemci dalı buna göre açılır).
    'mentions', case when m.deleted_for_all then null else m.mentions end,
    'read_count', m.read_count,
    'pinned_at', m.pinned_at,
    'forwarded_from', m.forwarded_from,
    'sent_as_agency', m.sent_as_agency,
    'sent_by_person', m.sent_by_person,
    'as_agency', case
      when m.sent_as_agency is null then null
      else jsonb_build_object(
        'id', ag.id,
        'name', ag.name,
        'slug', ag.slug,
        'logo_url', case when ag.logo_url like 'https://%' then ag.logo_url else null end,
        'username', ap.username,
        'by_person', case
          when pp.id is null then null
          else jsonb_build_object('id', pp.id, 'username', pp.username, 'first_name', pp.first_name)
        end
      )
    end,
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
  left join public.agencies ag on ag.id = m.sent_as_agency
  left join public.profiles ap on ap.id = ag.agency_user_id
  left join public.profiles pp on pp.id = m.sent_by_person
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

-- Canlı tanımın aynısı; call mesajları erken çıkar (ayrı arama bildirimi var).
CREATE OR REPLACE FUNCTION public.notifications_on_message()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_rec record;
  v_preview text := left(coalesce(new.body, ''), 140);
  v_username text;
  v_lang text;
  v_title text;
  v_body text;
  v_kind text := 'direct';
begin
  if new.kind in ('system', 'call') or new.deleted_at is not null then
    return new;
  end if;

  select c.kind into v_kind
  from public.conversations c
  where c.id = new.conversation_id;

  if v_kind is distinct from 'direct' and v_kind is not null then
    perform public.notifications_room_fanout(new.id);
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

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230820000', 'call_chat_messages')
on conflict (version) do nothing;

commit;
