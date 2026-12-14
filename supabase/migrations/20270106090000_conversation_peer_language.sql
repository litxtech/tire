-- ---------------------------------------------------------------------------
-- Sohbet özeti, karşı tarafın uygulama dilini de döndürür.
--
-- Amaç: çağrı içi sohbette yazan kişi, kendi giden mesajının karşı tarafta
-- hangi dile çevrildiğini balonun altında görebilsin. Çeviri hedef dili
-- profiles_private.language alanıdır ve yalnızca aynı konuşmanın katılımcısına
-- (SECURITY DEFINER fonksiyon üzerinden) açılır; tablo RLS'i değişmez.
-- ---------------------------------------------------------------------------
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
