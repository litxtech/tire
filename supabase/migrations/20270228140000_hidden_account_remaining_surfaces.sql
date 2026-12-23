begin;

-- ---------------------------------------------------------------------------
-- Gizli hesap kalan okuma yüzeyleri.
--
-- 1) Sohbet: `conversation_participants` RLS'i yalnızca kullanıcının kendi
--    satırını gösterdiği için `messages` politikasındaki "diğer katılımcı gizli
--    mi" alt sorgusu hiçbir zaman satır bulamıyordu. Gizli katılımcı tespiti
--    SECURITY DEFINER yardımcıya taşındı; mesaj, sohbet ve katılımcı
--    politikaları bu yardımcıyı kullanır.
-- 2) Arkadaşlık ve varlık: friend_list / friend_state / get_users_presence
--    gizli hesapları döndürmez.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 1) Gizli katılımcı tespiti (RLS'i atlar)
-- ---------------------------------------------------------------------------
create or replace function public.conversation_has_hidden_participant(
  p_conversation_id uuid,
  p_viewer uuid
)
returns boolean
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $$
  select p_conversation_id is not null and exists (
    select 1
    from public.conversation_participants p
    where p.conversation_id = p_conversation_id
      and p.user_id is distinct from p_viewer
      and public.account_is_hidden(p.user_id)
  );
$$;

revoke all on function public.conversation_has_hidden_participant(uuid, uuid) from public, anon;
grant execute on function public.conversation_has_hidden_participant(uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2) Sohbet politikaları
-- ---------------------------------------------------------------------------
drop policy if exists messages_select_participant on public.messages;
create policy messages_select_participant
  on public.messages
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.conversation_participants p
      where p.conversation_id = messages.conversation_id
        and p.user_id = (select auth.uid())
    )
    and not public.account_is_hidden(messages.sender_id)
    and not public.conversation_has_hidden_participant(messages.conversation_id, (select auth.uid()))
  );

drop policy if exists conversations_select_participant on public.conversations;
create policy conversations_select_participant
  on public.conversations
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.conversation_participants p
      where p.conversation_id = conversations.id
        and p.user_id = (select auth.uid())
    )
    and not public.conversation_has_hidden_participant(conversations.id, (select auth.uid()))
  );

drop policy if exists conversation_participants_select_own on public.conversation_participants;
create policy conversation_participants_select_own
  on public.conversation_participants
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    and not public.conversation_has_hidden_participant(conversation_id, (select auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- 3) Arkadaş listesi: gizli hesaplar listede görünmez
-- ---------------------------------------------------------------------------
create or replace function public.friend_list(p_kind text default 'friends'::text)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_items jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_kind not in ('friends', 'incoming', 'outgoing') then
    raise exception 'invalid_kind';
  end if;

  if p_kind = 'friends' then
    select coalesce(jsonb_agg(item order by created_at desc), '[]'::jsonb) into v_items
    from (
      select f.responded_at as created_at,
        jsonb_build_object(
          'request_id', f.id,
          'user_id', pr.id,
          'username', pr.username,
          'avatar_url', pr.avatar_url,
          'since', f.responded_at,
          'state', 'friends'
        ) as item
      from public.friendships f
      join public.profiles pr
        on pr.id = case when f.requester_id = v_uid then f.addressee_id else f.requester_id end
      where f.status = 'accepted'
        and (f.requester_id = v_uid or f.addressee_id = v_uid)
        and not public.account_is_hidden(pr.id)
    ) s;
  elsif p_kind = 'incoming' then
    select coalesce(jsonb_agg(item order by created_at desc), '[]'::jsonb) into v_items
    from (
      select f.created_at,
        jsonb_build_object(
          'request_id', f.id,
          'user_id', pr.id,
          'username', pr.username,
          'avatar_url', pr.avatar_url,
          'created_at', f.created_at,
          'state', 'incoming'
        ) as item
      from public.friendships f
      join public.profiles pr on pr.id = f.requester_id
      where f.status = 'pending' and f.addressee_id = v_uid
        and not public.account_is_hidden(pr.id)
    ) s;
  else
    select coalesce(jsonb_agg(item order by created_at desc), '[]'::jsonb) into v_items
    from (
      select f.created_at,
        jsonb_build_object(
          'request_id', f.id,
          'user_id', pr.id,
          'username', pr.username,
          'avatar_url', pr.avatar_url,
          'created_at', f.created_at,
          'state', 'outgoing'
        ) as item
      from public.friendships f
      join public.profiles pr on pr.id = f.addressee_id
      where f.status = 'pending' and f.requester_id = v_uid
        and not public.account_is_hidden(pr.id)
    ) s;
  end if;

  return jsonb_build_object('items', coalesce(v_items, '[]'::jsonb));
end;
$function$;

-- ---------------------------------------------------------------------------
-- 4) Arkadaşlık durumu: gizli hesap için ilişki gösterilmez
-- ---------------------------------------------------------------------------
create or replace function public.friend_state(p_other_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_row public.friendships;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_other_id is null then
    raise exception 'invalid_user';
  end if;
  if p_other_id = v_uid then
    return jsonb_build_object('state', 'self');
  end if;
  -- Yasaklı / kapatılmış / silinmiş hesapla ilişki durumu gösterilmez.
  if public.account_is_hidden(p_other_id) then
    return jsonb_build_object('state', 'none');
  end if;
  if public.feed_blocked(v_uid, p_other_id) then
    return jsonb_build_object('state', 'blocked');
  end if;
  select * into v_row from public.friendships
  where status in ('pending', 'accepted')
    and (
      (requester_id = v_uid and addressee_id = p_other_id)
      or (requester_id = p_other_id and addressee_id = v_uid)
    )
  limit 1;
  if not found then
    return jsonb_build_object('state', 'none');
  end if;
  if v_row.status = 'accepted' then
    return jsonb_build_object('state', 'friends', 'request_id', v_row.id);
  end if;
  if v_row.requester_id = v_uid then
    return jsonb_build_object('state', 'outgoing', 'request_id', v_row.id);
  end if;
  return jsonb_build_object('state', 'incoming', 'request_id', v_row.id);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 5) Varlık: gizli hesaplar için çağrı durumu döndürülmez
-- ---------------------------------------------------------------------------
create or replace function public.get_users_presence(p_user_ids uuid[])
returns table(user_id uuid, in_call boolean)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  with viewer as (
    select (select auth.uid()) as uid
  ),
  ids as (
    select distinct t.user_id
    from unnest((coalesce(p_user_ids, '{}'::uuid[]))[1:100]) as t(user_id)
  )
  select
    i.user_id,
    exists (
      select 1
      from public.calls c
      where c.status = 'accepted'
        and (c.caller_id = i.user_id or c.callee_id = i.user_id)
        and (case when c.caller_id = i.user_id then c.callee_id else c.caller_id end)
            <> (select uid from viewer)
    ) as in_call
  from ids i
  where (select uid from viewer) is not null
    and not public.account_is_hidden(i.user_id)
    and not exists (
      select 1
      from public.blocks b
      where (b.blocker_id = (select uid from viewer) and b.blocked_id = i.user_id)
         or (b.blocker_id = i.user_id and b.blocked_id = (select uid from viewer))
    );
$function$;

notify pgrst, 'reload schema';

commit;
