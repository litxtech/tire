begin;

-- ---------------------------------------------------------------------------
-- Sohbet silme (yalnızca isteyen kullanıcı için)
-- Bir sohbeti silmek ortak satırı silmez; katılımcı satırına `deleted_at`
-- yazılır. Liste bu sohbeti yeni bir mesaj gelene kadar gizler. `deleted_at`
-- öncesindeki mesajlar da kullanıcının geçmişine gösterilmez.
-- ---------------------------------------------------------------------------

alter table public.conversation_participants
  add column if not exists deleted_at timestamptz;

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
          'country_code', p.country_code,
          'language', pv.language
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
            and m.created_at > coalesce(cp.last_read_at, 'epoch'::timestamptz)
            and m.created_at > coalesce(cp.deleted_at, 'epoch'::timestamptz)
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
      -- Silinen sohbet, karşı taraf yeni bir mesaj gönderene kadar gizli kalır.
      and (
        p_conversation_id is not null
        or cp.deleted_at is null
        or (c.last_message_at is not null and c.last_message_at > cp.deleted_at)
      )
  )
  select coalesce(jsonb_agg(item order by last_message_at desc nulls last), '[]'::jsonb)
  from rows;
$$;

revoke all on function public.list_conversations(uuid) from public;
grant execute on function public.list_conversations(uuid) to authenticated;

-- Sohbet geçmişi: silme anından eski mesajlar istenmez.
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
  v_hidden_from timestamptz;
begin
  perform public.messaging_assert_participant(p_conversation_id, v_uid);

  select coalesce(deleted_at, 'epoch'::timestamptz) into v_hidden_from
  from public.conversation_participants
  where conversation_id = p_conversation_id and user_id = v_uid;

  return (
    with picked as (
      select m.id, m.created_at
      from public.messages m
      where m.conversation_id = p_conversation_id
        and m.created_at > coalesce(v_hidden_from, 'epoch'::timestamptz)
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
        and m.created_at > coalesce(cp.deleted_at, 'epoch'::timestamptz)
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

-- Sohbetleri kullanıcı için siler; ortak geçmiş karşı tarafta korunur.
create or replace function public.delete_conversations(p_conversation_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
  v_count integer := 0;
  v_now timestamptz := now();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_conversation_ids is null
     or cardinality(p_conversation_ids) = 0
     or cardinality(p_conversation_ids) > 100 then
    raise exception 'invalid_conversations' using errcode = '22023';
  end if;

  foreach v_id in array p_conversation_ids loop
    perform public.messaging_assert_participant(v_id, v_uid);

    update public.conversation_participants
    set deleted_at = v_now,
        pinned = false,
        archived = false,
        last_read_at = v_now
    where conversation_id = v_id
      and user_id = v_uid
      and (deleted_at is null or deleted_at < v_now);

    if found then
      v_count := v_count + 1;
    end if;
  end loop;

  return jsonb_build_object('deleted', v_count);
end;
$$;

revoke all on function public.delete_conversations(uuid[]) from public;
grant execute on function public.delete_conversations(uuid[]) to authenticated;

-- "Geri al": sohbeti yeniden görünür yapar, geçmişi geri getirir.
create or replace function public.restore_conversations(p_conversation_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
  v_count integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_conversation_ids is null
     or cardinality(p_conversation_ids) = 0
     or cardinality(p_conversation_ids) > 100 then
    raise exception 'invalid_conversations' using errcode = '22023';
  end if;

  foreach v_id in array p_conversation_ids loop
    perform public.messaging_assert_participant(v_id, v_uid);

    update public.conversation_participants
    set deleted_at = null
    where conversation_id = v_id
      and user_id = v_uid
      and deleted_at is not null;

    if found then
      v_count := v_count + 1;
    end if;
  end loop;

  return jsonb_build_object('restored', v_count);
end;
$$;

revoke all on function public.restore_conversations(uuid[]) from public;
grant execute on function public.restore_conversations(uuid[]) to authenticated;

insert into supabase_migrations.schema_migrations (version, name, statements)
values (
  '20270111100000',
  'conversation_delete',
  array['select 1']
)
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
