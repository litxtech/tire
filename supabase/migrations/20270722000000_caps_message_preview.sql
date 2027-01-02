-- Caps mesajı özeti ve bildirimi.
--
-- Caps (çıkartma) gönderimi send_message'ı kind='image' ile çağırdığı için
-- sohbet listesi özeti "[image]" (istemcide "Fotoğraf") oluyor ve anlık
-- bildirim "Sana bir fotoğraf gönderdi." diyordu. Bu migration canlıdaki
-- send_sticker_message tanımını (20270716000000_caps_usage_stats) temel alır
-- ve gönderim sonrası:
--   * son mesaj bu caps ise conversations.last_message_preview = '[caps]'
--     yazar (istemci "sana caps gönderdi" olarak gösterir),
--   * kuyruktaki mesaj bildiriminin gövdesini "Sana caps gönderdi." /
--     "Sent you a caps." olarak günceller.
-- Diğer tüm doğrulamalar, paket görünürlüğü, kullanım sayaçları korunur.
begin;

CREATE OR REPLACE FUNCTION public.send_sticker_message(p_conversation_id uuid, p_client_id uuid, p_sticker_id uuid, p_reply_to uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_sticker public.stickers%rowtype;
  v_pack public.sticker_packs%rowtype;
  v_creator_username text;
  v_creator_name text;
  v_attachment jsonb;
  v_message jsonb;
  v_id uuid;
  v_snapshot jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_sticker_id is null then
    raise exception 'sticker_not_found' using errcode = '22023';
  end if;

  select * into v_sticker
  from public.stickers
  where id = p_sticker_id;
  if not found then
    raise exception 'sticker_not_found' using errcode = '22023';
  end if;

  select * into v_pack
  from public.sticker_packs
  where id = v_sticker.pack_id;
  if not found then
    raise exception 'sticker_not_found' using errcode = '22023';
  end if;

  -- Başkasının paylaşıma kapalı paketinden (ya da gizli hesabından) çıkartma
  -- gönderilemez.
  if v_pack.owner_id <> v_uid then
    if v_pack.is_shared is not true or public.account_is_hidden(v_pack.owner_id) then
      raise exception 'sticker_not_found' using errcode = '22023';
    end if;
  end if;

  select pr.username, nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), '')
    into v_creator_username, v_creator_name
  from public.profiles pr
  where pr.id = v_pack.owner_id;

  v_attachment := jsonb_build_object(
    'kind', 'image',
    'url', v_sticker.url,
    'storage_key', v_sticker.storage_key,
    'file_name', 'caps.' || case v_sticker.content_type
      when 'image/png' then 'png'
      when 'image/webp' then 'webp'
      else 'jpg'
    end,
    'content_type', v_sticker.content_type,
    'size_bytes', v_sticker.size_bytes,
    'width', v_sticker.width,
    'height', v_sticker.height
  );

  v_message := public.send_message(
    p_conversation_id,
    p_client_id,
    null,
    'image',
    p_reply_to,
    v_attachment
  );

  v_id := nullif(v_message ->> 'id', '')::uuid;
  if v_id is null then
    raise exception 'send_failed' using errcode = '22023';
  end if;

  v_snapshot := jsonb_build_object(
    'id', v_sticker.id,
    'packId', v_pack.id,
    'packTitle', v_pack.title,
    'name', v_sticker.name,
    'creatorId', v_pack.owner_id,
    'creatorUsername', v_creator_username,
    'creatorName', v_creator_name,
    'url', v_sticker.url
  );

  update public.message_attachments a
  set metadata = jsonb_build_object('sticker', v_snapshot)
  where a.id = (
    select a2.id
    from public.message_attachments a2
    where a2.message_id = v_id
      and a2.kind = 'image'
    order by a2.position asc, a2.created_at asc
    limit 1
  );

  insert into public.sticker_recent_uses (user_id, sticker_id, used_at)
  values (v_uid, v_sticker.id, now())
  on conflict (user_id, sticker_id)
  do update set used_at = excluded.used_at;

  insert into public.sticker_usage (sticker_id, user_id, use_count, first_used_at, last_used_at)
  values (v_sticker.id, v_uid, 1, now(), now())
  on conflict (sticker_id, user_id)
  do update
    set use_count = public.sticker_usage.use_count + 1,
        last_used_at = now();

  -- Sohbet listesi özeti: caps gönderildiğinde son mesaj "sana caps
  -- gönderdi" görünsün diye özet alanına işaret yazılır. İstemci bu işareti
  -- kendi diline çevirir; send_message'ın yazdığı "[image]" özeti ezilir.
  update public.conversations c
  set last_message_preview = '[caps]'
  where c.id = p_conversation_id
    and exists (
      select 1
      from public.messages m
      where m.id = v_id
        and m.conversation_id = c.id
        and m.created_at = c.last_message_at
    );

  -- Anlık bildirim metni: tetikleyici mesajı "image" türüyle gördüğü için
  -- "fotoğraf gönderdi" yazar; caps gönderiminde bunu düzeltir. Satır aynı
  -- işlem içinde kuyruğa yazıldığı ve henüz gönderilmediği için güncellenir.
  update public.push_queue q
  set payload = jsonb_set(
    q.payload,
    '{body}',
    to_jsonb(
      case
        when (
          select pp.language
          from public.profiles_private pp
          where pp.user_id = q.user_id
        ) = 'tr'
          then 'Sana caps gönderdi.'
        else 'Sent you a caps.'
      end
    )
  )
  where q.kind = 'message'
    and q.status = 'queued'
    and q.payload -> 'data' ->> 'message_id' = v_id::text;

  return public.messaging_message_json(v_id);
end;
$function$;

revoke all on function public.send_sticker_message(uuid, uuid, uuid, uuid) from public, anon;
grant execute on function public.send_sticker_message(uuid, uuid, uuid, uuid) to authenticated;

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270722000000', 'caps_message_preview')
on conflict (version) do update set name = excluded.name;

commit;
