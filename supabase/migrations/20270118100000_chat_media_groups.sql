-- Sohbette tek mesaj içinde birden fazla fotoğraf/video (medya grubu).
--
-- * message_attachments.position, seçimin gönderim sırasını korur; mevcut
--   kayıtlar 0 alır ve eski mesajlar bozulmaz.
-- * send_media_message, ilk eki mevcut send_message akışıyla yazar (orada
--   idempotency, engel, hız sınırı ve makbuz kuralları uygulanır); kalan
--   ekleri aynı mesaja sırayla ekler. Eski send_message değişmeden kalır.
-- * En fazla 20 medya; yalnızca https görsel/video adresleri kabul edilir.

begin;

alter table public.message_attachments
  add column if not exists position integer not null default 0;

create or replace function public.send_media_message(
  p_conversation_id uuid,
  p_client_id uuid,
  p_body text default null,
  p_kind text default 'image',
  p_reply_to uuid default null,
  p_attachments jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
  v_message jsonb;
  v_id uuid;
  v_first jsonb;
begin
  if jsonb_typeof(p_attachments) is distinct from 'array' then
    raise exception 'invalid_attachments' using errcode = '22023';
  end if;
  v_count := jsonb_array_length(p_attachments);
  if v_count < 1 or v_count > 20 then
    raise exception 'invalid_attachments' using errcode = '22023';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_attachments) as item
    where jsonb_typeof(item) is distinct from 'object'
      or coalesce(item ->> 'kind', '') not in ('image', 'video')
      or coalesce(item ->> 'url', '') not like 'https://%'
  ) then
    raise exception 'invalid_attachments' using errcode = '22023';
  end if;
  if p_kind not in ('image', 'video', 'file') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;

  v_first := p_attachments -> 0;
  v_message := public.send_message(
    p_conversation_id,
    p_client_id,
    p_body,
    p_kind,
    p_reply_to,
    v_first
  );
  v_id := nullif(v_message ->> 'id', '')::uuid;
  if v_id is null then
    raise exception 'send_failed' using errcode = '22023';
  end if;

  insert into public.message_attachments (
    message_id, kind, url, storage_key, file_name,
    content_type, size_bytes, duration_ms, width, height, position
  )
  select
    v_id,
    item ->> 'kind',
    item ->> 'url',
    nullif(item ->> 'storage_key', ''),
    nullif(item ->> 'file_name', ''),
    nullif(item ->> 'content_type', ''),
    nullif(item ->> 'size_bytes', '')::bigint,
    nullif(item ->> 'duration_ms', '')::integer,
    nullif(item ->> 'width', '')::integer,
    nullif(item ->> 'height', '')::integer,
    (ordinality - 1)::integer
  from jsonb_array_elements(p_attachments) with ordinality as entries(item, ordinality)
  where ordinality > 1
  on conflict do nothing;

  return public.messaging_message_json(v_id);
end;
$$;

revoke all on function public.send_media_message(uuid, uuid, text, text, uuid, jsonb) from public;
grant execute on function public.send_media_message(uuid, uuid, text, text, uuid, jsonb) to authenticated;

-- Ekler seçim sırasıyla dönsün.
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
  where m.id = p_message_id;
$function$;

revoke all on function public.messaging_message_json(uuid) from public;
grant execute on function public.messaging_message_json(uuid) to authenticated;

commit;
