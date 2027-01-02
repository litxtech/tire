-- 20270625000000_publishers_room_suggestion_avatar_controls.sql
-- Sigo Yayıncılar grubundaki "yükleme yapan erkekler" avatarları için yönetici kontrolü:
-- 1) Yönetici (platform yöneticisi ya da oda moderatörü/sahibi) avatarları modern
--    şeritte görür; dilediği kişiyi tek tek gizleyebilir, dilediğinde tüm şeridi
--    kapatıp açabilir. Gizlenenler `conversations.settings.publisher_suggestions_hidden`
--    (uuid metin dizisi) içinde tutulur; yalnız kadın yayıncılara dönük normal
--    listeden çıkarılır, yöneticiye soluk "gizli" olarak gösterilir.
-- 2) `publishers_room_suggestions` dönüşüne `is_hidden` kolonu eklenir; yönetici
--    görünümü kişisel sohbet/engel/geç filtrelerinden bağımsızdır ve şerit
--    kapalıyken de adayları döner (yeniden açma kontrolü için).
-- 3) Yeni RPC'ler:
--      publishers_room_set_suggestion_hidden(p_user_id uuid, p_hidden boolean)
--      publishers_room_set_suggestions_enabled(p_enabled boolean)
--    Yetki: platform `publishers.view`/`chats.view` izni ya da odada rütbe >= 3
--    (moderatör/sahip). Her değişiklik `group_audit`'e yazılır.
-- Kadın yayıncıya özel görünürlük ve odanın kadınlara özel üyelik kuralı aynen korunur.

create or replace function public.publishers_room_manager_room()
returns uuid
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_uid uuid := public.feed_active_user();
  v_room uuid;
  v_role text;
  v_left timestamptz;
  v_banned timestamptz;
begin
  if v_uid is null then
    return null;
  end if;

  select c.id, cp.role, cp.left_at, cp.banned_at
    into v_room, v_role, v_left, v_banned
  from public.conversations c
  left join public.conversation_participants cp
    on cp.conversation_id = c.id and cp.user_id = v_uid
  where coalesce(c.settings ->> 'system_room', '') = 'publishers'
  order by (cp.conversation_id is not null and cp.left_at is null and cp.banned_at is null) desc,
           c.created_at
  limit 1;

  if v_room is null then
    return null;
  end if;

  -- Platform yöneticisi (yayıncı grubu / sohbet görüntüleme izniyle) veya
  -- odanın aktif moderatörü/sahibi yönetebilir.
  if public.admin_has_permission('publishers.view')
     or public.admin_has_permission('chats.view') then
    return v_room;
  end if;

  if v_role is not null
     and v_left is null
     and v_banned is null
     and public.messaging_role_rank(v_role) >= 3 then
    return v_room;
  end if;

  return null;
end;
$function$;

revoke all on function public.publishers_room_manager_room() from public;
revoke all on function public.publishers_room_manager_room() from anon;
revoke all on function public.publishers_room_manager_room() from authenticated;

drop function if exists public.publishers_room_suggestions(integer);

CREATE FUNCTION public.publishers_room_suggestions(p_limit integer DEFAULT 8)
 RETURNS TABLE(id uuid, username text, first_name text, last_name text, avatar_url text, country_code text, gender text, identity_verified boolean, price_per_minute integer, is_online boolean, last_seen_at timestamp with time zone, mutual boolean, is_hidden boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := public.feed_active_user();
  v_limit integer := least(greatest(coalesce(p_limit, 8), 1), 10);
  v_viewer_gender text;
  v_viewer_publisher boolean := false;
  v_room_id uuid;
  v_room_role text;
  v_room_left boolean := false;
  v_room_banned boolean := false;
  v_room_settings jsonb := '{}'::jsonb;
  v_enabled boolean := false;
  v_is_admin boolean := false;
  v_is_manager boolean := false;
  v_hidden jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    return;
  end if;

  select public.discovery_gender(vp.gender), coalesce(vp.is_publisher, false)
    into v_viewer_gender, v_viewer_publisher
  from public.profiles vp
  where vp.id = v_uid;

  v_is_admin := public.admin_has_permission('publishers.view')
    or public.admin_has_permission('chats.view');

  select c.id,
         coalesce(c.settings, '{}'::jsonb),
         cp.role,
         (cp.left_at is not null),
         (cp.banned_at is not null)
    into v_room_id, v_room_settings, v_room_role, v_room_left, v_room_banned
  from public.conversations c
  left join public.conversation_participants cp
    on cp.conversation_id = c.id and cp.user_id = v_uid
  where coalesce(c.settings ->> 'system_room', '') = 'publishers'
  order by (cp.conversation_id is not null and cp.left_at is null and cp.banned_at is null) desc,
           c.created_at
  limit 1;

  if v_room_id is null then
    return;
  end if;

  -- Yönetici: platform izni ya da odada aktif moderatör/sahip rütbesi.
  v_is_manager := v_is_admin
    or (v_room_role is not null
        and not v_room_left
        and not v_room_banned
        and public.messaging_role_rank(v_room_role) >= 3);

  v_enabled := coalesce(v_room_settings ->> 'publisher_suggestions', 'true') <> 'false';
  v_hidden := case
    when jsonb_typeof(v_room_settings -> 'publisher_suggestions_hidden') = 'array'
      then v_room_settings -> 'publisher_suggestions_hidden'
    else '[]'::jsonb
  end;

  -- Normal kullanıcı: yalnız gruptaki kadın yayıncılar ve şerit açıkken.
  if not v_is_manager then
    if v_viewer_gender is distinct from 'female' or not v_viewer_publisher then
      return;
    end if;
    if not exists (
      select 1
      from public.conversation_participants cp
      where cp.conversation_id = v_room_id
        and cp.user_id = v_uid
        and cp.left_at is null
        and cp.banned_at is null
    ) then
      return;
    end if;
    if not v_enabled then
      return;
    end if;
  end if;

  return query
  with uploaders as (
    -- Coin yükleyen erkekler (satın alma tamamlandı).
    select cl.user_id, 0 as kind_rank, max(cl.created_at) as last_at
    from public.coin_ledger cl
    where cl.entry_type = 'purchase'
      and cl.status = 'completed'
      and cl.delta > 0
      and cl.created_at > now() - interval '30 days'
    group by cl.user_id
    union all
    -- Akışa gönderi yükleyenler (görünür ve kaldırılmamış).
    select fp.user_id, 1, max(fp.created_at)
    from public.feed_posts fp
    where fp.status = 'visible'
      and fp.removed_at is null
      and coalesce(fp.feed_hidden, false) = false
      and fp.archived_at is null
      and fp.created_at > now() - interval '30 days'
    group by fp.user_id
    union all
    -- Son 7 günde hikâye yükleyenler.
    select s.user_id, 2, max(s.created_at)
    from public.stories s
    where s.status = 'visible'
      and s.removed_at is null
      and s.created_at > now() - interval '7 days'
    group by s.user_id
  ),
  signals as (
    select u.user_id, min(u.kind_rank) as kind_rank, max(u.last_at) as last_at
    from uploaders u
    group by u.user_id
  ),
  candidates as (
    select
      p.id,
      p.username,
      p.first_name,
      p.last_name,
      p.avatar_url,
      p.country_code::text as country_code,
      p.gender,
      p.identity_verified,
      coalesce(p.price_per_minute, 20)::integer as price_per_minute,
      coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
      case when coalesce(pp.show_last_seen, true) then up.last_seen_at else null end as last_seen_at,
      (nullif(btrim(coalesce(p.avatar_url, '')), '') is not null) as has_avatar,
      sig.kind_rank,
      sig.last_at,
      -- Hesabındaki kalan coin (satın alınan + bonus); sıralamada en çok coin
      -- önce gelir.
      coalesce(cw.total_coins, 0)::bigint as coin_balance,
      exists (
        select 1
        from public.friend_suggestion_state o
        where o.user_id = p.id
          and o.target_id = v_uid
          and o.served_at > now() - interval '14 days'
          and (o.dismissed_at is null or o.dismissed_at < o.served_at)
      ) as mutual,
      exists (
        select 1
        from jsonb_array_elements_text(v_hidden) h(id)
        where h.id = p.id::text
      ) as is_hidden
    from signals sig
    join public.profiles p on p.id = sig.user_id
    join public.profiles_private pp on pp.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.coin_wallets cw on cw.user_id = p.id
    where p.id <> v_uid
      -- Yalnız erkek hesaplar önerilir.
      and public.discovery_gender(p.gender) = 'male'
      and pp.status = 'active'
      and p.discoverable
      -- Ajans, yönetici ve resmî hesaplar önerilmez.
      and pp.role::text not in ('admin', 'superadmin', 'agency')
      and not exists (
        select 1 from public.admin_members am where am.user_id = p.id
      )
      and not exists (
        select 1 from public.official_accounts oa where oa.user_id = p.id
      )
      and pp.birth_date <= (current_date - interval '18 years')::date
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      -- Engel (iki yön) olanlar önerilmez (yönetici görünümünde muaf).
      and (v_is_manager or not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = v_uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = v_uid)
      ))
      -- Mevcut sohbeti olanlar önerilmez (yönetici görünümünde muaf).
      and (v_is_manager or not exists (
        select 1
        from public.conversations c
        where c.pair_key =
          least(v_uid::text, p.id::text) || ':' || greatest(v_uid::text, p.id::text)
      ))
      -- "Geç" denilen kişi 30 gün boyunca gösterilmez (yönetici görünümünde muaf).
      and (v_is_manager or not exists (
        select 1
        from public.friend_suggestion_state st
        where st.user_id = v_uid
          and st.target_id = p.id
          and st.dismissed_at is not null
          and st.dismissed_at > now() - interval '30 days'
          and (st.served_at is null or st.dismissed_at >= st.served_at)
      ))
  )
  select
    c.id,
    c.username,
    c.first_name,
    c.last_name,
    c.avatar_url,
    c.country_code,
    c.gender,
    c.identity_verified,
    c.price_per_minute,
    c.is_online,
    c.last_seen_at,
    c.mutual,
    c.is_hidden
  from candidates c
  -- Gizlenenler normal kullanıcıya hiç dönmez; yöneticide listenin başında
  -- soluk gösterilir ki tek dokunuşla gizden çıkarılabilsin.
  where (v_is_manager or not c.is_hidden)
  order by
    c.is_hidden desc,
    -- "Hesabında en çok coin olan" yükleme yapan erkekler önce gelir.
    c.coin_balance desc,
    c.last_at desc,
    c.is_online desc,
    c.has_avatar desc,
    md5(v_uid::text || ':' || c.id::text || ':' || current_date::text) asc,
    c.id asc
  limit v_limit;
end;
$function$;

revoke all on function public.publishers_room_suggestions(integer) from public;
revoke all on function public.publishers_room_suggestions(integer) from anon;
grant execute on function public.publishers_room_suggestions(integer) to authenticated;
grant execute on function public.publishers_room_suggestions(integer) to service_role;

comment on function public.publishers_room_suggestions(integer) is
  'Sigo Yayıncılar grubundaki kadın yayıncılar için "yükleme yapan erkek" avatarları; yönetici tüm adayları (gizliler dahil, is_hidden ile) görür ve yönetir.';

-- -----------------------------------------------------------------------------
-- Yönetici: tek bir erkek yükleyen avatarını gizle / gizden çıkar.
-- -----------------------------------------------------------------------------
create or replace function public.publishers_room_set_suggestion_hidden(
  p_user_id uuid,
  p_hidden boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_uid uuid := public.feed_active_user();
  v_room uuid;
  v_settings jsonb;
  v_arr text[];
  v_list jsonb;
  v_next jsonb;
  v_hide boolean := coalesce(p_hidden, true);
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_user_id is null then
    raise exception 'invalid_user' using errcode = '22023';
  end if;

  v_room := public.publishers_room_manager_room();
  if v_room is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if not exists (select 1 from public.profiles p where p.id = p_user_id) then
    raise exception 'invalid_user' using errcode = '22023';
  end if;

  select coalesce(settings, '{}'::jsonb)
    into v_settings
  from public.conversations
  where id = v_room
  for update;

  select coalesce(array_agg(distinct t.x), array[]::text[])
    into v_arr
  from jsonb_array_elements_text(
         case
           when jsonb_typeof(v_settings -> 'publisher_suggestions_hidden') = 'array'
             then v_settings -> 'publisher_suggestions_hidden'
           else '[]'::jsonb
         end
       ) as t(x);

  if v_hide then
    if not (p_user_id::text = any(v_arr)) then
      if coalesce(array_length(v_arr, 1), 0) >= 500 then
        raise exception 'too_many_hidden' using errcode = '54000';
      end if;
      v_arr := array_append(v_arr, p_user_id::text);
    end if;
  else
    v_arr := array_remove(v_arr, p_user_id::text);
  end if;

  select coalesce(jsonb_agg(x order by x), '[]'::jsonb)
    into v_list
  from unnest(v_arr) as x;

  update public.conversations
  set settings = coalesce(settings, '{}'::jsonb)
    || jsonb_build_object('publisher_suggestions_hidden', v_list)
  where id = v_room
  returning settings into v_next;

  perform public.messaging_room_audit(v_room, v_uid, 'settings', p_user_id, null, null, v_next);

  return jsonb_build_object('ok', true, 'hidden', v_list, 'settings', v_next);
end;
$function$;

revoke all on function public.publishers_room_set_suggestion_hidden(uuid, boolean) from public;
revoke all on function public.publishers_room_set_suggestion_hidden(uuid, boolean) from anon;
grant execute on function public.publishers_room_set_suggestion_hidden(uuid, boolean) to authenticated;
grant execute on function public.publishers_room_set_suggestion_hidden(uuid, boolean) to service_role;

-- -----------------------------------------------------------------------------
-- Yönetici: tüm şeridi kapat / yeniden aç.
-- -----------------------------------------------------------------------------
create or replace function public.publishers_room_set_suggestions_enabled(p_enabled boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_uid uuid := public.feed_active_user();
  v_room uuid;
  v_enabled boolean := coalesce(p_enabled, true);
  v_next jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  v_room := public.publishers_room_manager_room();
  if v_room is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update public.conversations
  set settings = coalesce(settings, '{}'::jsonb)
    || jsonb_build_object('publisher_suggestions', v_enabled)
  where id = v_room
  returning settings into v_next;

  perform public.messaging_room_audit(v_room, v_uid, 'settings', null, null, null, v_next);

  return jsonb_build_object('ok', true, 'enabled', v_enabled, 'settings', v_next);
end;
$function$;

revoke all on function public.publishers_room_set_suggestions_enabled(boolean) from public;
revoke all on function public.publishers_room_set_suggestions_enabled(boolean) from anon;
grant execute on function public.publishers_room_set_suggestions_enabled(boolean) to authenticated;
grant execute on function public.publishers_room_set_suggestions_enabled(boolean) to service_role;

comment on function public.publishers_room_set_suggestion_hidden(uuid, boolean) is
  'Sigo Yayıncılar: yönetici bir erkek yükleyen avatarını şeritten gizler/gizden çıkarır (settings.publisher_suggestions_hidden).';
comment on function public.publishers_room_set_suggestions_enabled(boolean) is
  'Sigo Yayıncılar: yönetici erkek yükleme avatarları şeridini tamamen kapatır/açar (settings.publisher_suggestions).';

notify pgrst, 'reload schema';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270625000000', 'publishers_room_suggestion_avatar_controls')
on conflict (version) do update set name = excluded.name;

commit;
