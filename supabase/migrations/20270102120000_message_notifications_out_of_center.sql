-- Ürün kuralı: sohbet mesajları Bildirimler sayfasında listelenmez.
--
-- Mesajlar Mesajlar sekmesinde yaşar. Bu yüzden mesaj trigger'ı artık
-- public.notifications tablosuna satır yazmaz; yalnızca cihaz bildirimi
-- (push) kuyruğuna satır ekler. Böylece Bildirimler sayfası ve sekme rozeti
-- yalnızca beğeni, yorum, arkadaşlık, çağrı, görev, finans ve sistem
-- bildirimlerini sayar.
--
-- Geçmişte oluşmuş mesaj satırları da temizlenir; aksi halde sayfa ve rozet
-- yeni kurala rağmen mesajları göstermeye devam ederdi. Sohbetin son mesajı
-- ve okunmamış durumu messages/conversation_participants tablolarında kalır.

begin;

delete from public.notifications where kind = 'message';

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
