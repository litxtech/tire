-- Profil karakter avatarı (şeffaf tam boy karakter) ve Dostlar (ilişki türü)
-- altyapısı. Mevcut arkadaşlık RPC'leri genişletilir; eski istemciler yeni
-- alanları yok sayar, imzalar değişmez.

begin;

-- ---------------------------------------------------------------------------
-- 1) profiles.avatar_character (karakter yapılandırması)
--    { "v": 1, "gender": "female"|"male", "outfit": "casual"|"hoodie"|"jacket" }
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists avatar_character jsonb;

alter table public.profiles
  drop constraint if exists profiles_avatar_character_shape;

alter table public.profiles
  add constraint profiles_avatar_character_shape check (
    avatar_character is null or (
      jsonb_typeof(avatar_character) = 'object'
      and jsonb_typeof(avatar_character -> 'v') = 'number'
      and jsonb_typeof(avatar_character -> 'gender') = 'string'
      and (avatar_character ->> 'gender') in ('female', 'male')
      and jsonb_typeof(avatar_character -> 'outfit') = 'string'
      and char_length(avatar_character ->> 'outfit') between 1 and 40
    )
  );

grant select (avatar_character), update (avatar_character) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- 2) friendships.relation_kind (arkadaş / dost / sevgili)
-- ---------------------------------------------------------------------------

alter table public.friendships
  add column if not exists relation_kind text not null default 'friend';

alter table public.friendships
  drop constraint if exists friendships_relation_kind_check;

alter table public.friendships
  add constraint friendships_relation_kind_check
  check (relation_kind in ('friend', 'dost', 'partner'));

-- ---------------------------------------------------------------------------
-- 3) friend_state (canlı tanıma göre: yanıt ilişki türünü de taşır)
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
    return jsonb_build_object('state', 'friends', 'request_id', v_row.id, 'kind', v_row.relation_kind);
  end if;
  if v_row.requester_id = v_uid then
    return jsonb_build_object('state', 'outgoing', 'request_id', v_row.id, 'kind', v_row.relation_kind);
  end if;
  return jsonb_build_object('state', 'incoming', 'request_id', v_row.id, 'kind', v_row.relation_kind);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 4) friend_respond (canlı tanıma göre: yanıt ilişki türünü de taşır)
-- ---------------------------------------------------------------------------

create or replace function public.friend_respond(p_request_id uuid, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := public.feed_active_user();
  v_row public.friendships;
begin
  select * into v_row from public.friendships
  where id = p_request_id and addressee_id = v_uid and status = 'pending';
  if not found then
    raise exception 'request_not_found';
  end if;
  if public.feed_blocked(v_uid, v_row.requester_id) then
    raise exception 'blocked' using errcode = '42501';
  end if;

  update public.friendships
     set status = case
           when coalesce(p_accept, false) then 'accepted'::public.friendship_status
           else 'declined'::public.friendship_status
         end,
         responded_at = now(),
         updated_at = now()
   where id = p_request_id;

  if coalesce(p_accept, false) then
    begin
      perform public.friendship_auto_greet(v_row.requester_id, v_uid);
    exception when others then
      -- Karşılama mesajı gönderilemese bile arkadaşlık kabulü tamamlanır.
      raise warning 'friendship_auto_greet failed: %', sqlerrm;
    end;
  end if;

  return jsonb_build_object(
    'state', case when coalesce(p_accept, false) then 'friends' else 'none' end,
    'request_id', p_request_id,
    'kind', v_row.relation_kind
  );
end;
$function$;

-- ---------------------------------------------------------------------------
-- 5) friend_list (canlı tanıma göre: ilişki türü + karakter alanı eklenir)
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
          'avatar_character', pr.avatar_character,
          'relation_kind', f.relation_kind,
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
          'avatar_character', pr.avatar_character,
          'relation_kind', f.relation_kind,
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
          'avatar_character', pr.avatar_character,
          'relation_kind', f.relation_kind,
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
-- 6) friend_send_request_kind: ilişki türü seçilerek istek gönderir.
--    (friend_send_request eski istemciler için 'friend' türüyle aynen kalır.)
-- ---------------------------------------------------------------------------

create or replace function public.friend_send_request_kind(p_target_id uuid, p_kind text default 'friend'::text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := public.feed_active_user();
  v_kind text := coalesce(nullif(btrim(coalesce(p_kind, '')), ''), 'friend');
  v_target_status public.account_status;
  v_username text;
  v_request public.friendships;
  v_lang text;
begin
  if v_kind not in ('friend', 'dost', 'partner') then
    raise exception 'invalid_kind';
  end if;
  if p_target_id is null then
    raise exception 'invalid_user';
  end if;
  if p_target_id = v_uid then
    raise exception 'cannot_friend_self';
  end if;
  select status into v_target_status from public.profiles_private where user_id = p_target_id;
  if v_target_status is null then
    raise exception 'user_not_found';
  end if;
  if v_target_status <> 'active' then
    raise exception 'user_not_available';
  end if;
  if public.feed_blocked(v_uid, p_target_id) then
    raise exception 'blocked' using errcode = '42501';
  end if;

  insert into public.friendships (requester_id, addressee_id, status, relation_kind)
  values (v_uid, p_target_id, 'pending', v_kind)
  on conflict do nothing
  returning * into v_request;

  if v_request.id is null then
    -- Bekleyen kendi isteğimiz varsa türünü güncelle; kabul edilmiş ilişkide
    -- tür değişikliği friend_set_kind ile yapılır.
    update public.friendships
       set relation_kind = v_kind,
           updated_at = now()
     where requester_id = v_uid
       and addressee_id = p_target_id
       and status = 'pending';
    return public.friend_state(p_target_id);
  end if;

  select username into v_username from public.profiles where id = v_uid;
  select language into v_lang from public.profiles_private where user_id = p_target_id;

  if coalesce((select friend_requests from public.push_preferences where user_id = p_target_id), true)
     and exists (
       select 1 from public.push_devices
       where user_id = p_target_id and not disabled
     ) then
    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      p_target_id,
      'friend_request',
      'friend_request:' || v_request.id::text,
      jsonb_build_object(
        'title', case
          when v_lang = 'tr' then
            case v_kind
              when 'dost' then 'Yeni dostluk isteği'
              when 'partner' then 'Yeni sevgili isteği'
              else 'Yeni arkadaşlık isteği'
            end
          else
            case v_kind
              when 'dost' then 'New close friend request'
              when 'partner' then 'New partner request'
              else 'New friend request'
            end
        end,
        'body', case
          when v_lang = 'tr' then '@' || coalesce(v_username, 'Sigo') || case v_kind
            when 'dost' then ' sana dostluk isteği gönderdi.'
            when 'partner' then ' sana sevgili isteği gönderdi.'
            else ' sana arkadaşlık isteği gönderdi.'
          end
          else '@' || coalesce(v_username, 'Sigo') || case v_kind
            when 'dost' then ' sent you a close friend request.'
            when 'partner' then ' sent you a partner request.'
            else ' sent you a friend request.'
          end
        end,
        'data', jsonb_build_object(
          'deep_link', '/friends',
          'type', 'friend_request',
          'request_id', v_request.id::text,
          'user_id', v_uid::text,
          'relation_kind', v_kind
        )
      )
    )
    on conflict (dedupe_key) do nothing;
  end if;

  return jsonb_build_object('state', 'outgoing', 'request_id', v_request.id, 'kind', v_kind);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 7) friend_set_kind: kabul edilmiş ilişkinin türünü değiştirir (iki taraftan biri).
-- ---------------------------------------------------------------------------

create or replace function public.friend_set_kind(p_other_id uuid, p_kind text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := public.feed_active_user();
  v_kind text := btrim(coalesce(p_kind, ''));
  v_row public.friendships;
begin
  if p_other_id is null or p_other_id = v_uid then
    raise exception 'invalid_user';
  end if;
  if v_kind not in ('friend', 'dost', 'partner') then
    raise exception 'invalid_kind';
  end if;
  select * into v_row from public.friendships
  where status = 'accepted'
    and (
      (requester_id = v_uid and addressee_id = p_other_id)
      or (requester_id = p_other_id and addressee_id = v_uid)
    )
  limit 1;
  if not found then
    raise exception 'friendship_not_found';
  end if;
  if v_row.relation_kind <> v_kind then
    update public.friendships
       set relation_kind = v_kind,
           updated_at = now()
     where id = v_row.id;
  end if;
  return jsonb_build_object('state', 'friends', 'kind', v_kind);
end;
$function$;

-- ---------------------------------------------------------------------------
-- 8) profile_relations: bir profilin kabul edilmiş ilişkileri (Dostlar kartı).
-- ---------------------------------------------------------------------------

create or replace function public.profile_relations(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  with viewer as (select (select auth.uid()) as uid)
  select jsonb_build_object('items', coalesce(jsonb_agg(item order by created_at desc), '[]'::jsonb))
  from (
    select coalesce(f.responded_at, f.updated_at) as created_at,
      jsonb_build_object(
        'user_id', pr.id,
        'username', pr.username,
        'avatar_url', pr.avatar_url,
        'avatar_character', pr.avatar_character,
        'kind', f.relation_kind,
        'since', f.responded_at
      ) as item
    from public.friendships f
    join public.profiles pr
      on pr.id = case when f.requester_id = p_user_id then f.addressee_id else f.requester_id end
    cross join viewer v
    where p_user_id is not null
      and f.status = 'accepted'
      and (f.requester_id = p_user_id or f.addressee_id = p_user_id)
      and pr.id <> p_user_id
      and v.uid is not null
      and not public.account_is_hidden(pr.id)
      and not public.feed_blocked(v.uid, pr.id)
  ) s;
$function$;

-- ---------------------------------------------------------------------------
-- Yetkiler
-- ---------------------------------------------------------------------------

revoke all on function public.friend_state(uuid) from public, anon;
grant execute on function public.friend_state(uuid) to authenticated, service_role;

revoke all on function public.friend_respond(uuid, boolean) from public, anon;
grant execute on function public.friend_respond(uuid, boolean) to authenticated, service_role;

revoke all on function public.friend_list(text) from public, anon;
grant execute on function public.friend_list(text) to authenticated, service_role;

revoke all on function public.friend_send_request_kind(uuid, text) from public, anon;
grant execute on function public.friend_send_request_kind(uuid, text) to authenticated, service_role;

revoke all on function public.friend_set_kind(uuid, text) from public, anon;
grant execute on function public.friend_set_kind(uuid, text) to authenticated, service_role;

revoke all on function public.profile_relations(uuid) from public, anon;
grant execute on function public.profile_relations(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
