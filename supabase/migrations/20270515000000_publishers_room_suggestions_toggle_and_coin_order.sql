-- 20270515000000_publishers_room_suggestions_toggle_and_coin_order.sql
-- Sigo Yayıncılar grubundaki erkek yükleme önerileri:
-- 1) Öneri şeridi artık gruptaki yönetici/oda sahibi tarafından oda ayarlarından
--    kapatılıp açılabilir. Durum conversations.settings.publisher_suggestions
--    (boolean, varsayılan açık) olarak saklanır; group_update_settings bu
--    anahtarı kabul eder, publishers_room_suggestions kapalıyken boş döner.
-- 2) Öneri sırası değişti: önce hesabındaki coin miktarı (coin_wallets.total_coins)
--    en yüksek olanlar, sonra en yeni yükleme. Aday havuzu aynıdır (son 30 günde
--    coin yüklemesi / gönderi veya son 7 günde hikâye yüklemesi; erkek, aktif,
--    keşfedilebilir, engelsiz, mevcut sohbeti olmayan, 30 günde "geç" denilmemiş).
-- Yeni bir kolon dönmez; istemci sözleşmesi değişmez.

begin;

-- -----------------------------------------------------------------------------
-- 1) group_update_settings: publisher_suggestions anahtarı beyaz listeye eklenir.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.group_update_settings(p_conversation_id uuid, p_patch jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_next jsonb;
  v_can_send text;
  v_slow integer;
  v_limit integer;
  v_bubble text;
begin
  -- messaging_room_assert 'admin' zaten rütbe >= 3 (moderatör ve sahip) ister.
  v_room := public.messaging_room_assert(p_conversation_id, v_uid, 'admin');
  if jsonb_typeof(p_patch) is distinct from 'object' then
    raise exception 'invalid_patch' using errcode = '22023';
  end if;

  v_can_send := nullif(btrim(coalesce(p_patch ->> 'can_send', '')), '');
  if v_can_send is not null and v_can_send not in ('all', 'members', 'admins') then
    raise exception 'invalid_can_send' using errcode = '22023';
  end if;

  v_slow := nullif(coalesce(p_patch ->> 'slow_mode_seconds', ''), '')::int;
  if v_slow is not null and (v_slow < 0 or v_slow > 3600) then
    raise exception 'invalid_slow_mode' using errcode = '22023';
  end if;

  -- Palet anahtarları: istemcideki `ROOM_BUBBLE_COLORS` ile aynı liste.
  -- Bilinmeyen değer sessizce yutulmaz; arayüz hatayı `rooms.settingsFailed`
  -- olarak gösterir. Sıfırlama 'default' anahtarıyla yapılır (jsonb_strip_nulls
  -- null'ı tamamen düşürdüğü için "anahtarı sil" anlamına gelirdi).
  v_bubble := nullif(btrim(coalesce(p_patch ->> 'bubble_color', '')), '');
  if v_bubble is not null and v_bubble not in (
    'default', 'violet', 'azure', 'teal', 'green', 'amber', 'rose', 'graphite'
  ) then
    raise exception 'invalid_bubble_color' using errcode = '22023';
  end if;

  v_limit := nullif(coalesce(p_patch ->> 'member_limit', ''), '')::int;
  if v_limit is not null and (v_limit < 1 or v_limit > 5000) then
    raise exception 'invalid_member_limit' using errcode = '22023';
  end if;

  update public.conversations c
  set settings = coalesce(c.settings, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object(
        'can_send', v_can_send,
        'slow_mode_seconds', v_slow,
        'allow_media', case when p_patch ? 'allow_media'
                            then coalesce((p_patch ->> 'allow_media')::boolean, true) end,
        'allow_member_list', case when p_patch ? 'allow_member_list'
                            then coalesce((p_patch ->> 'allow_member_list')::boolean, true) end,
        'announcement_only', case when p_patch ? 'announcement_only'
                            then coalesce((p_patch ->> 'announcement_only')::boolean, false) end,
        'publisher_suggestions', case when p_patch ? 'publisher_suggestions'
                            then coalesce((p_patch ->> 'publisher_suggestions')::boolean, true) end,
        'bubble_color', v_bubble
      ))
  where c.id = p_conversation_id;

  if v_limit is not null then
    update public.conversations set member_limit = v_limit where id = p_conversation_id;
  end if;

  select coalesce(settings, '{}'::jsonb) into v_next
  from public.conversations where id = p_conversation_id;

  perform public.messaging_room_audit(p_conversation_id, v_uid, 'settings', null, null, null, v_next);
  return jsonb_build_object('ok', true, 'settings', v_next,
    'room', public.messaging_room_of(p_conversation_id, v_uid));
end;
$function$;

-- -----------------------------------------------------------------------------
-- 2) publishers_room_suggestions: kapatma kontrolü + coin bakiyesine göre sıra.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.publishers_room_suggestions(p_limit integer DEFAULT 8)
 RETURNS TABLE(id uuid, username text, first_name text, last_name text, avatar_url text, country_code text, gender text, identity_verified boolean, price_per_minute integer, is_online boolean, last_seen_at timestamp with time zone, mutual boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := public.feed_active_user();
  v_limit integer := least(greatest(coalesce(p_limit, 8), 1), 10);
  v_viewer_gender text;
  v_viewer_publisher boolean := false;
begin
  if v_uid is null then
    return;
  end if;

  select public.discovery_gender(vp.gender), coalesce(vp.is_publisher, false)
    into v_viewer_gender, v_viewer_publisher
  from public.profiles vp
  where vp.id = v_uid;

  -- Yalnız kadın yayıncılar görür; erkek yayıncılar dahil herkese boş döner.
  if v_viewer_gender is distinct from 'female' or not v_viewer_publisher then
    return;
  end if;

  -- Yalnız "Sigo Yayıncılar" odasının etkin üyeleri çağırabilir. Öneri şeridi
  -- yönetici/oda sahibi tarafından kapatıldıysa (`publisher_suggestions=false`)
  -- öneri dönmez.
  if not exists (
    select 1
    from public.conversations c
    join public.conversation_participants cp
      on cp.conversation_id = c.id and cp.user_id = v_uid
    where coalesce(c.settings ->> 'system_room', '') = 'publishers'
      and coalesce(c.settings ->> 'publisher_suggestions', 'true') <> 'false'
      and cp.left_at is null
      and cp.banned_at is null
  ) then
    return;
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
      ) as mutual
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
      -- Engel (iki yön) olanlar önerilmez.
      and not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = v_uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = v_uid)
      )
      -- Mevcut sohbeti olanlar önerilmez.
      and not exists (
        select 1
        from public.conversations c
        where c.pair_key =
          least(v_uid::text, p.id::text) || ':' || greatest(v_uid::text, p.id::text)
      )
      -- "Geç" denilen kişi 30 gün boyunca gösterilmez.
      and not exists (
        select 1
        from public.friend_suggestion_state st
        where st.user_id = v_uid
          and st.target_id = p.id
          and st.dismissed_at is not null
          and st.dismissed_at > now() - interval '30 days'
          and (st.served_at is null or st.dismissed_at >= st.served_at)
      )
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
    c.mutual
  from candidates c
  order by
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

comment on function public.publishers_room_suggestions(integer) is
  'Sigo Yayıncılar grubundaki kadın yayıncılar için "yükleme yapan erkek" önerileri (profil kartı + mesaj); hesabındaki coini en çok olan önce gelir, yönetici kapatabilir.';

insert into supabase_migrations.schema_migrations (version, name)
values ('20270515000000', 'publishers_room_suggestions_toggle_and_coin_order')
on conflict (version) do update set name = excluded.name;

commit;
