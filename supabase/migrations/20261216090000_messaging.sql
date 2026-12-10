-- FAZ 9: birebir gerçek zamanlı mesajlaşma.
-- Yazma yalnızca SECURITY DEFINER RPC'lerden yapılır; tablolar Realtime için
-- katılımcıya salt-okunur açılır. Mevcut tablolar yeniden oluşturulmaz.
begin;

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  pair_key text unique,
  created_by uuid references auth.users (id) on delete set null,
  last_message_at timestamptz,
  last_message_preview text check (
    last_message_preview is null or char_length(last_message_preview) <= 140
  ),
  last_message_kind text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index conversations_last_message_idx
  on public.conversations (last_message_at desc nulls last);

create trigger conversations_set_updated_at
before update on public.conversations
for each row execute function public.set_updated_at();

create table public.conversation_participants (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  last_delivered_at timestamptz,
  archived boolean not null default false,
  muted boolean not null default false,
  pinned boolean not null default false,
  primary key (conversation_id, user_id)
);

create index conversation_participants_user_idx
  on public.conversation_participants (user_id, conversation_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  client_id uuid not null,
  body text check (body is null or char_length(body) <= 4000),
  kind text not null default 'text' check (
    kind in ('text', 'image', 'video', 'audio', 'file', 'system')
  ),
  reply_to_id uuid references public.messages (id) on delete set null,
  edited_at timestamptz,
  deleted_at timestamptz,
  deleted_for_all boolean not null default false,
  created_at timestamptz not null default now(),
  constraint messages_text_body_required check (
    deleted_at is not null
    or kind <> 'text'
    or (body is not null and char_length(btrim(body)) between 1 and 4000)
  ),
  constraint messages_sender_client_unique unique (conversation_id, sender_id, client_id)
);

create index messages_conversation_created_idx
  on public.messages (conversation_id, created_at desc);
create index messages_sender_idx on public.messages (sender_id, created_at desc);

create table public.message_attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages (id) on delete cascade,
  kind text not null check (kind in ('image', 'video', 'audio', 'file')),
  url text not null check (char_length(url) between 8 and 2048),
  storage_key text,
  file_name text check (file_name is null or char_length(file_name) <= 255),
  content_type text check (content_type is null or char_length(content_type) <= 120),
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  width integer,
  height integer,
  created_at timestamptz not null default now()
);

create index message_attachments_message_idx
  on public.message_attachments (message_id);
create unique index message_attachments_unique
  on public.message_attachments (message_id, kind, url);

create table public.message_receipts (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  delivered_at timestamptz,
  read_at timestamptz,
  primary key (message_id, user_id)
);

create index message_receipts_user_idx
  on public.message_receipts (user_id, read_at);

create table public.message_reactions (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

create table public.message_deletions (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create table public.message_translations (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  language text not null check (language ~ '^[a-z]{2,3}(-[A-Za-z0-9]+)*$'),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, language)
);

create table public.translation_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  used integer not null default 0,
  primary key (user_id, day)
);

alter table public.profiles_private
  add column if not exists show_read_receipts boolean not null default true;
alter table public.profiles_private
  add column if not exists show_last_seen boolean not null default true;

-- ---------------------------------------------------------------------------
-- İç yardımcılar (istemciye açılmaz)
-- ---------------------------------------------------------------------------

create or replace function public.messaging_assert_participant(
  p_conversation_id uuid,
  p_user_id uuid
)
returns void
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if p_user_id is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.conversation_participants
    where conversation_id = p_conversation_id and user_id = p_user_id
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.messaging_assert_participant(uuid, uuid) from public;

create or replace function public.messaging_peer_of(
  p_conversation_id uuid,
  p_user_id uuid
)
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select user_id
  from public.conversation_participants
  where conversation_id = p_conversation_id and user_id <> p_user_id
  limit 1;
$$;

revoke all on function public.messaging_peer_of(uuid, uuid) from public;

create or replace function public.messaging_assert_not_blocked(p_a uuid, p_b uuid)
returns void
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if exists (
    select 1 from public.blocks
    where (blocker_id = p_a and blocked_id = p_b)
       or (blocker_id = p_b and blocked_id = p_a)
  ) then
    raise exception 'blocked' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.messaging_assert_not_blocked(uuid, uuid) from public;

create or replace function public.messaging_message_json(p_message_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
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
      'id', p.id,
      'username', p.username,
      'first_name', p.first_name,
      'last_name', p.last_name,
      'avatar_url', p.avatar_url,
      'country_code', p.country_code
    ),
    'attachments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', a.id,
        'kind', a.kind,
        'url', a.url,
        'file_name', a.file_name,
        'content_type', a.content_type,
        'size_bytes', a.size_bytes,
        'duration_ms', a.duration_ms,
        'width', a.width,
        'height', a.height
      ) order by a.created_at)
      from public.message_attachments a
      where a.message_id = m.id
    ), '[]'::jsonb),
    'reactions', coalesce((
      select jsonb_agg(jsonb_build_object('user_id', r.user_id, 'emoji', r.emoji))
      from public.message_reactions r
      where r.message_id = m.id
    ), '[]'::jsonb),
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
  join public.profiles p on p.id = m.sender_id
  where m.id = p_message_id;
$$;

revoke all on function public.messaging_message_json(uuid) from public;

-- ---------------------------------------------------------------------------
-- İstemci RPC'leri
-- ---------------------------------------------------------------------------

create or replace function public.start_direct_conversation(p_peer uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_key text;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_peer is null or p_peer = v_uid then
    raise exception 'invalid_peer' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.profiles_private
    where user_id = p_peer and status = 'active'
  ) then
    raise exception 'peer_unavailable' using errcode = '22023';
  end if;

  perform public.messaging_assert_not_blocked(v_uid, p_peer);

  v_key := least(v_uid::text, p_peer::text) || ':' || greatest(v_uid::text, p_peer::text);

  insert into public.conversations (pair_key, created_by)
  values (v_key, v_uid)
  on conflict (pair_key) do update set updated_at = now()
  returning id into v_id;

  insert into public.conversation_participants (conversation_id, user_id)
  values (v_id, v_uid), (v_id, p_peer)
  on conflict do nothing;

  return jsonb_build_object('conversation_id', v_id);
end;
$$;

revoke all on function public.start_direct_conversation(uuid) from public;
grant execute on function public.start_direct_conversation(uuid) to authenticated;

create or replace function public.list_conversations(p_conversation_id uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with me as (
    select (select auth.uid()) as uid
  ),
  rows as (
    select
      jsonb_build_object(
        'id', c.id,
        'peer', jsonb_build_object(
          'id', p.id,
          'username', p.username,
          'first_name', p.first_name,
          'last_name', p.last_name,
          'avatar_url', p.avatar_url,
          'country_code', p.country_code
        ),
        'online', (up.last_seen_at is not null
          and up.last_seen_at > now() - interval '90 seconds'),
        'last_seen_at', case
          when coalesce(pv.show_last_seen, true) then up.last_seen_at
          else null
        end,
        'unread_count', (
          select count(*)
          from public.messages m
          where m.conversation_id = c.id
            and m.sender_id <> me.uid
            and m.deleted_at is null
            and (cp.last_read_at is null or m.created_at > cp.last_read_at)
            and not exists (
              select 1 from public.message_deletions md
              where md.message_id = m.id and md.user_id = me.uid
            )
        ),
        'pinned', cp.pinned,
        'archived', cp.archived,
        'muted', cp.muted,
        'last_read_at', cp.last_read_at,
        'last_message_at', c.last_message_at,
        'last_message_preview', c.last_message_preview,
        'last_message_kind', c.last_message_kind
      ) as item,
      c.last_message_at
    from public.conversation_participants cp
    cross join me
    join public.conversations c on c.id = cp.conversation_id
    join public.conversation_participants other
      on other.conversation_id = c.id and other.user_id <> me.uid
    join public.profiles p on p.id = other.user_id
    left join public.profiles_private pv on pv.user_id = other.user_id
    left join public.user_presence up on up.user_id = other.user_id
    where cp.user_id = me.uid
      and (p_conversation_id is null or c.id = p_conversation_id)
  )
  select coalesce(jsonb_agg(item order by last_message_at desc nulls last), '[]'::jsonb)
  from rows;
$$;

revoke all on function public.list_conversations(uuid) from public;
grant execute on function public.list_conversations(uuid) to authenticated;

create or replace function public.get_messages(
  p_conversation_id uuid,
  p_before timestamptz default null,
  p_limit integer default 30
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 50));
begin
  perform public.messaging_assert_participant(p_conversation_id, v_uid);

  return (
    with picked as (
      select m.id, m.created_at
      from public.messages m
      where m.conversation_id = p_conversation_id
        and (p_before is null or m.created_at < p_before)
        and not exists (
          select 1 from public.message_deletions md
          where md.message_id = m.id and md.user_id = v_uid
        )
      order by m.created_at desc
      limit v_limit + 1
    ),
    trimmed as (
      select id, created_at from picked order by created_at desc limit v_limit
    )
    select jsonb_build_object(
      'messages', coalesce((
        select jsonb_agg(public.messaging_message_json(id) order by created_at desc)
        from trimmed
      ), '[]'::jsonb),
      'has_more', (select count(*) > v_limit from picked)
    )
  );
end;
$$;

revoke all on function public.get_messages(uuid, timestamptz, integer) from public;
grant execute on function public.get_messages(uuid, timestamptz, integer) to authenticated;

create or replace function public.get_message(p_message_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_conversation uuid;
begin
  select conversation_id into v_conversation
  from public.messages where id = p_message_id;
  if v_conversation is null then
    raise exception 'not_found' using errcode = '02000';
  end if;
  perform public.messaging_assert_participant(v_conversation, v_uid);
  return public.messaging_message_json(p_message_id);
end;
$$;

revoke all on function public.get_message(uuid) from public;
grant execute on function public.get_message(uuid) to authenticated;

create or replace function public.send_message(
  p_conversation_id uuid,
  p_client_id uuid,
  p_body text default null,
  p_kind text default 'text',
  p_reply_to uuid default null,
  p_attachment jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_peer uuid;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_id uuid;
  v_recent integer;
  v_attachment_kind text;
  v_attachment_url text;
begin
  perform public.messaging_assert_participant(p_conversation_id, v_uid);
  v_peer := public.messaging_peer_of(p_conversation_id, v_uid);
  if v_peer is null then
    raise exception 'invalid_conversation' using errcode = '22023';
  end if;
  perform public.messaging_assert_not_blocked(v_uid, v_peer);

  if p_client_id is null then
    raise exception 'client_id_required' using errcode = '22023';
  end if;
  if p_kind not in ('text', 'image', 'video', 'audio', 'file') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if p_kind = 'text' and (v_body is null or char_length(v_body) < 1) then
    raise exception 'empty_message' using errcode = '22023';
  end if;

  select count(*) into v_recent
  from public.messages
  where sender_id = v_uid
    and conversation_id = p_conversation_id
    and created_at > now() - interval '10 seconds';
  if v_recent >= 20 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;

  if p_reply_to is not null and not exists (
    select 1 from public.messages
    where id = p_reply_to and conversation_id = p_conversation_id
  ) then
    raise exception 'invalid_reply' using errcode = '22023';
  end if;

  insert into public.messages (
    conversation_id, sender_id, client_id, body, kind, reply_to_id
  )
  values (p_conversation_id, v_uid, p_client_id, v_body, p_kind, p_reply_to)
  on conflict (conversation_id, sender_id, client_id) do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_id
    from public.messages
    where conversation_id = p_conversation_id
      and sender_id = v_uid
      and client_id = p_client_id;
  end if;

  if p_attachment is not null and jsonb_typeof(p_attachment) = 'object' then
    v_attachment_kind := p_attachment ->> 'kind';
    v_attachment_url := p_attachment ->> 'url';
    if v_attachment_kind in ('image', 'video', 'audio', 'file')
       and v_attachment_url like 'https://%' then
      insert into public.message_attachments (
        message_id, kind, url, storage_key, file_name,
        content_type, size_bytes, duration_ms, width, height
      )
      values (
        v_id,
        v_attachment_kind,
        v_attachment_url,
        nullif(p_attachment ->> 'storage_key', ''),
        nullif(p_attachment ->> 'file_name', ''),
        nullif(p_attachment ->> 'content_type', ''),
        nullif(p_attachment ->> 'size_bytes', '')::bigint,
        nullif(p_attachment ->> 'duration_ms', '')::integer,
        nullif(p_attachment ->> 'width', '')::integer,
        nullif(p_attachment ->> 'height', '')::integer
      )
      on conflict do nothing;
    end if;
  end if;

  insert into public.message_receipts (message_id, user_id)
  select v_id, user_id
  from public.conversation_participants
  where conversation_id = p_conversation_id
  on conflict do nothing;

  update public.message_receipts
  set delivered_at = coalesce(delivered_at, now()),
      read_at = coalesce(read_at, now())
  where message_id = v_id and user_id = v_uid;

  update public.conversations
  set last_message_at = (select created_at from public.messages where id = v_id),
      last_message_preview = left(
        coalesce(v_body, '[' || p_kind || ']'),
        140
      ),
      last_message_kind = p_kind
  where id = p_conversation_id;

  return public.messaging_message_json(v_id);
end;
$$;

revoke all on function public.send_message(uuid, uuid, text, text, uuid, jsonb) from public;
grant execute on function public.send_message(uuid, uuid, text, text, uuid, jsonb) to authenticated;

create or replace function public.mark_messages_delivered(
  p_conversation_id uuid,
  p_up_to timestamptz default now()
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  perform public.messaging_assert_participant(p_conversation_id, v_uid);

  update public.message_receipts rc
  set delivered_at = coalesce(rc.delivered_at, now())
  where rc.user_id = v_uid
    and rc.delivered_at is null
    and rc.message_id in (
      select m.id from public.messages m
      where m.conversation_id = p_conversation_id
        and m.sender_id <> v_uid
        and m.created_at <= p_up_to
    );

  update public.conversation_participants
  set last_delivered_at = greatest(coalesce(last_delivered_at, 'epoch'::timestamptz), p_up_to)
  where conversation_id = p_conversation_id and user_id = v_uid;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.mark_messages_delivered(uuid, timestamptz) from public;
grant execute on function public.mark_messages_delivered(uuid, timestamptz) to authenticated;

create or replace function public.mark_messages_read(
  p_conversation_id uuid,
  p_up_to timestamptz default now()
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_show_receipts boolean := true;
begin
  perform public.messaging_assert_participant(p_conversation_id, v_uid);

  select coalesce(show_read_receipts, true) into v_show_receipts
  from public.profiles_private where user_id = v_uid;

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

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.mark_messages_read(uuid, timestamptz) from public;
grant execute on function public.mark_messages_read(uuid, timestamptz) to authenticated;

create or replace function public.edit_message(p_message_id uuid, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.messages;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
begin
  select * into v_row from public.messages where id = p_message_id;
  if not found then
    raise exception 'not_found' using errcode = '02000';
  end if;
  perform public.messaging_assert_participant(v_row.conversation_id, v_uid);
  if v_row.sender_id <> v_uid then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_row.deleted_at is not null or v_row.kind <> 'text' then
    raise exception 'not_editable' using errcode = '22023';
  end if;
  if v_body is null then
    raise exception 'empty_message' using errcode = '22023';
  end if;

  update public.messages
  set body = v_body, edited_at = now()
  where id = p_message_id;

  update public.conversations
  set last_message_preview = left(v_body, 140)
  where id = v_row.conversation_id
    and last_message_at = v_row.created_at;

  return public.messaging_message_json(p_message_id);
end;
$$;

revoke all on function public.edit_message(uuid, text) from public;
grant execute on function public.edit_message(uuid, text) to authenticated;

create or replace function public.delete_message(
  p_message_id uuid,
  p_for_all boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.messages;
begin
  select * into v_row from public.messages where id = p_message_id;
  if not found then
    raise exception 'not_found' using errcode = '02000';
  end if;
  perform public.messaging_assert_participant(v_row.conversation_id, v_uid);

  if not p_for_all then
    insert into public.message_deletions (message_id, user_id)
    values (p_message_id, v_uid)
    on conflict do nothing;
    return jsonb_build_object('ok', true, 'for_all', false);
  end if;

  if v_row.sender_id <> v_uid then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.messages
  set body = null,
      deleted_at = now(),
      deleted_for_all = true
  where id = p_message_id;

  delete from public.message_attachments where message_id = p_message_id;
  delete from public.message_reactions where message_id = p_message_id;

  update public.conversations
  set last_message_preview = null
  where id = v_row.conversation_id
    and last_message_at = v_row.created_at;

  return jsonb_build_object('ok', true, 'for_all', true);
end;
$$;

revoke all on function public.delete_message(uuid, boolean) from public;
grant execute on function public.delete_message(uuid, boolean) to authenticated;

create or replace function public.toggle_message_reaction(p_message_id uuid, p_emoji text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.messages;
  v_emoji text := btrim(coalesce(p_emoji, ''));
begin
  select * into v_row from public.messages where id = p_message_id;
  if not found then
    raise exception 'not_found' using errcode = '02000';
  end if;
  perform public.messaging_assert_participant(v_row.conversation_id, v_uid);
  if char_length(v_emoji) < 1 or char_length(v_emoji) > 16 then
    raise exception 'invalid_emoji' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.message_reactions
    where message_id = p_message_id and user_id = v_uid and emoji = v_emoji
  ) then
    delete from public.message_reactions
    where message_id = p_message_id and user_id = v_uid and emoji = v_emoji;
    return jsonb_build_object('active', false);
  end if;

  insert into public.message_reactions (message_id, user_id, emoji)
  values (p_message_id, v_uid, v_emoji)
  on conflict do nothing;
  return jsonb_build_object('active', true);
end;
$$;

revoke all on function public.toggle_message_reaction(uuid, text) from public;
grant execute on function public.toggle_message_reaction(uuid, text) to authenticated;

create or replace function public.set_conversation_flags(
  p_conversation_id uuid,
  p_pinned boolean default null,
  p_archived boolean default null,
  p_muted boolean default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  perform public.messaging_assert_participant(p_conversation_id, v_uid);

  update public.conversation_participants
  set pinned = coalesce(p_pinned, pinned),
      archived = coalesce(p_archived, archived),
      muted = coalesce(p_muted, muted)
  where conversation_id = p_conversation_id and user_id = v_uid;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.set_conversation_flags(uuid, boolean, boolean, boolean) from public;
grant execute on function public.set_conversation_flags(uuid, boolean, boolean, boolean) to authenticated;

create or replace function public.mark_conversation_unread(p_conversation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_last timestamptz;
begin
  perform public.messaging_assert_participant(p_conversation_id, v_uid);

  select max(created_at) into v_last
  from public.messages
  where conversation_id = p_conversation_id
    and sender_id <> v_uid
    and deleted_at is null;

  if v_last is not null then
    update public.conversation_participants
    set last_read_at = v_last - interval '1 microsecond'
    where conversation_id = p_conversation_id and user_id = v_uid;
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.mark_conversation_unread(uuid) from public;
grant execute on function public.mark_conversation_unread(uuid) to authenticated;

create or replace function public.search_messages(
  p_query text,
  p_conversation_id uuid default null,
  p_limit integer default 30
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_query text := btrim(coalesce(p_query, ''));
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 50));
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if char_length(v_query) < 2 then
    raise exception 'query_too_short' using errcode = '22023';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'conversation_id', m.conversation_id,
      'message', public.messaging_message_json(m.id)
    ) order by m.created_at desc)
    from (
      select m.id, m.conversation_id, m.created_at
      from public.messages m
      join public.conversation_participants cp
        on cp.conversation_id = m.conversation_id and cp.user_id = v_uid
      where m.deleted_at is null
        and m.body is not null
        and position(lower(v_query) in lower(m.body)) > 0
        and (p_conversation_id is null or m.conversation_id = p_conversation_id)
        and not exists (
          select 1 from public.message_deletions md
          where md.message_id = m.id and md.user_id = v_uid
        )
      order by m.created_at desc
      limit v_limit
    ) m
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.search_messages(text, uuid, integer) from public;
grant execute on function public.search_messages(text, uuid, integer) to authenticated;

create or replace function public.put_message_translation(
  p_message_id uuid,
  p_language text,
  p_body text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.messages;
  v_lang text := lower(btrim(coalesce(p_language, '')));
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
begin
  select * into v_row from public.messages where id = p_message_id;
  if not found then
    raise exception 'not_found' using errcode = '02000';
  end if;
  perform public.messaging_assert_participant(v_row.conversation_id, v_uid);
  if v_lang !~ '^[a-z]{2,3}(-[a-z0-9]+)*$' then
    raise exception 'invalid_language' using errcode = '22023';
  end if;
  if v_body is null then
    raise exception 'empty_translation' using errcode = '22023';
  end if;

  insert into public.message_translations (message_id, user_id, language, body)
  values (p_message_id, v_uid, v_lang, v_body)
  on conflict (message_id, user_id, language) do update set body = excluded.body;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.put_message_translation(uuid, text, text) from public;
grant execute on function public.put_message_translation(uuid, text, text) to authenticated;

create or replace function public.consume_translation_quota()
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_day date := current_date;
  v_ok boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  insert into public.translation_usage (user_id, day, used)
  values (v_uid, v_day, 1)
  on conflict (user_id, day) do update
    set used = public.translation_usage.used + 1
    where public.translation_usage.used < 300
  returning true into v_ok;

  return coalesce(v_ok, false);
end;
$$;

revoke all on function public.consume_translation_quota() from public;
grant execute on function public.consume_translation_quota() to authenticated;

-- ---------------------------------------------------------------------------
-- RLS: yalnızca katılımcı okur; yazma RPC'lerde.
-- ---------------------------------------------------------------------------

alter table public.conversations enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages enable row level security;
alter table public.message_attachments enable row level security;
alter table public.message_receipts enable row level security;
alter table public.message_reactions enable row level security;
alter table public.message_deletions enable row level security;
alter table public.message_translations enable row level security;
alter table public.translation_usage enable row level security;

revoke all on public.conversations from anon, authenticated;
revoke all on public.conversation_participants from anon, authenticated;
revoke all on public.messages from anon, authenticated;
revoke all on public.message_attachments from anon, authenticated;
revoke all on public.message_receipts from anon, authenticated;
revoke all on public.message_reactions from anon, authenticated;
revoke all on public.message_deletions from anon, authenticated;
revoke all on public.message_translations from anon, authenticated;
revoke all on public.translation_usage from anon, authenticated;

grant select on public.conversations to authenticated;
grant select on public.conversation_participants to authenticated;
grant select on public.messages to authenticated;
grant select on public.message_attachments to authenticated;
grant select on public.message_receipts to authenticated;
grant select on public.message_reactions to authenticated;
grant select on public.message_deletions to authenticated;
grant select on public.message_translations to authenticated;

create policy conversations_select_participant
  on public.conversations for select to authenticated
  using (exists (
    select 1 from public.conversation_participants p
    where p.conversation_id = conversations.id
      and p.user_id = (select auth.uid())
  ));

create policy conversation_participants_select_own
  on public.conversation_participants for select to authenticated
  using (user_id = (select auth.uid()));

create policy messages_select_participant
  on public.messages for select to authenticated
  using (exists (
    select 1 from public.conversation_participants p
    where p.conversation_id = messages.conversation_id
      and p.user_id = (select auth.uid())
  ));

create policy message_attachments_select_participant
  on public.message_attachments for select to authenticated
  using (exists (
    select 1 from public.messages m
    join public.conversation_participants p
      on p.conversation_id = m.conversation_id
    where m.id = message_attachments.message_id
      and p.user_id = (select auth.uid())
  ));

create policy message_receipts_select_participant
  on public.message_receipts for select to authenticated
  using (exists (
    select 1 from public.messages m
    join public.conversation_participants p
      on p.conversation_id = m.conversation_id
    where m.id = message_receipts.message_id
      and p.user_id = (select auth.uid())
  ));

create policy message_reactions_select_participant
  on public.message_reactions for select to authenticated
  using (exists (
    select 1 from public.messages m
    join public.conversation_participants p
      on p.conversation_id = m.conversation_id
    where m.id = message_reactions.message_id
      and p.user_id = (select auth.uid())
  ));

create policy message_deletions_select_own
  on public.message_deletions for select to authenticated
  using (user_id = (select auth.uid()));

create policy message_translations_select_participant
  on public.message_translations for select to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.messages m
      join public.conversation_participants p
        on p.conversation_id = m.conversation_id
      where m.id = message_translations.message_id
        and p.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------

do $$
declare
  v_table text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach v_table in array array[
      'conversations',
      'conversation_participants',
      'messages',
      'message_attachments',
      'message_receipts',
      'message_reactions',
      'message_translations'
    ]
    loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = v_table
      ) then
        execute format('alter publication supabase_realtime add table public.%I', v_table);
      end if;
    end loop;
  end if;
end $$;

commit;
