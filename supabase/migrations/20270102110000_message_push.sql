-- Mesaj bildirimleri yalnızca uygulama içi merkeze yazılıyordu; push kuyruğuna
-- hiç satır girmiyordu. Bu yüzden sohbet mesajı için cihaza bildirim
-- gitmiyordu. Aşağıdaki fonksiyon, mevcut uygulama içi bildirime ek olarak
-- alıcının cihazı varsa push kuyruğuna da satır ekler.
--
-- Kuyruk satırı her mesaj için tekildir (mesaj kimliği ile); aynı sohbete
-- art arda gelen mesajlar birbirini ezmez. Alıcı sohbeti sessize almışsa,
-- taraflar engelliyse veya mesaj bildirim tercihi kapalıysa push da girmez.
--
-- Push gönderimini Worker yapar (cloudflare/src/push.ts); bu migration yalnızca
-- kuyruğu doldurur. APNs/FCM anahtarları Worker secret'ı olarak tanımlı
-- değilse satırlar "queued" kalır.

begin;

create or replace function public.notifications_on_message()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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

    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, group_key, data
    )
    values (
      v_rec.user_id, 'message', new.sender_id, 'conversation', new.conversation_id,
      'message:' || new.conversation_id::text,
      jsonb_build_object(
        'conversation_id', new.conversation_id,
        'message_id', new.id,
        'preview', v_preview,
        'message_kind', new.kind
      )
    )
    on conflict (user_id, entity_id, actor_id)
      where kind = 'message' and entity_id is not null and actor_id is not null
    do update set
      created_at = now(),
      read_at = null,
      data = excluded.data;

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
$$;

revoke all on function public.notifications_on_message() from public, anon, authenticated;

commit;
