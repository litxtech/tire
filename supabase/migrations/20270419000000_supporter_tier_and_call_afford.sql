-- 20270419000000_supporter_tier_and_call_afford.sql
-- Kadınların erkeklerdeki harcama gücünü görmesi: tam coin bakiyesi HİÇBİR
-- yerde açılmaz. Bunun yerine iki güvenli sinyal eklenir:
--
--   a) public.supporter_tier_for(uuid)  — iç yardımcı (istemciye kapalı).
--      Son 30 gündeki hediye harcamasına (gift_transactions.status = 'sent',
--      total_coins toplamı) göre kademe döndürür:
--        bronz  >=    250 coin
--        gümüş  >=  1.500 coin
--        altın  >=  7.500 coin
--        elmas  >= 30.000 coin
--      Altında kalan ya da hediye göndermemiş kullanıcıda null.
--
--   b) public.get_supporter_tier(p_user_id uuid) -> { tier }
--      Yalnızca görüntüleyen kadın ve hedef erkekse hedefin kademesini döndürür;
--      diğer her durumda (kadın hedef, erkek görüntüleyen, kendisi) tier = null.
--
--   c) public.get_call_affordance(p_peer_id uuid) ->
--        { applicable: false }  veya
--        { applicable: true, can_afford: boolean, price_per_minute: n }
--      Kadın görüntüleyenin dakika ücreti tanımlıysa ve hedef erkekse: hedefin
--      mevcut harcanabilir bakiyesi (purchased + bonus) görüntüleyenin dakikalık
--      fiyatına yetiyor mu? Bakiyenin kendisi dönmez; yalnızca evet/hayır.
--      coin_wallets satırı yoksa kenar etkisi olmadan 0 bakiyeyle hesaplanır.
--
--   d) public.list_conversations(uuid) — DM eşine 'supporter_tier' alanı eklenir
--      (aynı kadın→erkek kapısıyla; oda kolu değişmez). Eski istemciler bu
--      ekstra alanı yok sayar.
--
-- Cinsiyet çözümü: discovery_gender(gender) önce, tanınmıyorsa
-- discovery_gender(identity_gender) — istemcideki resolveBadgeGender ile aynı
-- mantık (trans kadın/erkek kendi cinsiyet kimliğiyle sayılır).
--
-- Yetkiler: yeni RPC'ler yalnızca authenticated; yardımcı fonksiyon istemciye
-- kapalı (revoke). list_conversations'ın mevcut yetkileri CREATE OR REPLACE ile
-- korunur.

begin;

-- -----------------------------------------------------------------------------
-- 1) Destekçi kademesi: son 30 günlük hediye harcaması (iç yardımcı)
-- -----------------------------------------------------------------------------
create or replace function public.supporter_tier_for(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when coalesce(s.spend, 0) >= 30000 then 'diamond'
    when coalesce(s.spend, 0) >= 7500 then 'gold'
    when coalesce(s.spend, 0) >= 1500 then 'silver'
    when coalesce(s.spend, 0) >= 250 then 'bronze'
    else null
  end
  from (
    select coalesce(sum(gt.total_coins), 0)::bigint as spend
    from public.gift_transactions gt
    where gt.sender_id = p_user_id
      and gt.status = 'sent'
      and gt.created_at > now() - interval '30 days'
  ) s;
$$;

revoke all on function public.supporter_tier_for(uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2) Görüntüleyen kadın → hedef erkek destekçi kademesi
-- -----------------------------------------------------------------------------
create or replace function public.get_supporter_tier(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_viewer text;
  v_target text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_user_id is null or p_user_id = v_uid then
    return jsonb_build_object('tier', null);
  end if;

  select coalesce(public.discovery_gender(pr.gender), public.discovery_gender(pr.identity_gender))
  into v_viewer
  from public.profiles pr
  where pr.id = v_uid;
  if v_viewer is distinct from 'female' then
    return jsonb_build_object('tier', null);
  end if;

  select coalesce(public.discovery_gender(pr.gender), public.discovery_gender(pr.identity_gender))
  into v_target
  from public.profiles pr
  where pr.id = p_user_id;
  if v_target is distinct from 'male' then
    return jsonb_build_object('tier', null);
  end if;

  return jsonb_build_object('tier', public.supporter_tier_for(p_user_id));
end;
$$;

revoke all on function public.get_supporter_tier(uuid) from public, anon;
grant execute on function public.get_supporter_tier(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 3) "Arayabilir" göstergesi: hedefin bakiyesi görüntüleyenin dakikalık
--    ücretine yetiyor mu (yalnızca evet/hayır, bakiye dönmez)
-- -----------------------------------------------------------------------------
create or replace function public.get_call_affordance(p_peer_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_viewer text;
  v_peer text;
  v_price smallint;
  v_balance bigint;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_peer_id is null or p_peer_id = v_uid then
    return jsonb_build_object('applicable', false);
  end if;

  select
    coalesce(public.discovery_gender(pr.gender), public.discovery_gender(pr.identity_gender)),
    pr.price_per_minute
  into v_viewer, v_price
  from public.profiles pr
  where pr.id = v_uid;
  if v_viewer is distinct from 'female' or v_price is null or v_price <= 0 then
    return jsonb_build_object('applicable', false);
  end if;

  select coalesce(public.discovery_gender(pr.gender), public.discovery_gender(pr.identity_gender))
  into v_peer
  from public.profiles pr
  where pr.id = p_peer_id;
  if v_peer is distinct from 'male' then
    return jsonb_build_object('applicable', false);
  end if;

  -- coin_wallets satırı yoksa ensure_finance_accounts çağrılmaz (yan etkisiz okuma).
  select coalesce(cw.purchased_coins, 0) + coalesce(cw.bonus_coins, 0)
  into v_balance
  from public.coin_wallets cw
  where cw.user_id = p_peer_id;

  return jsonb_build_object(
    'applicable', true,
    'can_afford', coalesce(v_balance, 0) >= v_price::bigint,
    'price_per_minute', v_price
  );
end;
$$;

revoke all on function public.get_call_affordance(uuid) from public, anon;
grant execute on function public.get_call_affordance(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 4) list_conversations: DM eşine supporter_tier eklenir (canlı tanımın
--    üzerine yalnızca ekleme yapılır; diğer alanlar birebir korunur)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.list_conversations(p_conversation_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with me as (
    select (select auth.uid()) as uid
  ),
  dm as (
    select
      jsonb_build_object(
        'id', c.id,
        'kind', 'direct',
        'room', null,
        'peer', jsonb_build_object(
          'id', p.id,
          'username', p.username,
          'first_name', p.first_name,
          'last_name', p.last_name,
          'avatar_url', p.avatar_url,
          'country_code', p.country_code,
          'language', pv.language,
          'supporter_tier', case
            when coalesce(public.discovery_gender(me_profile.gender), public.discovery_gender(me_profile.identity_gender)) = 'female'
             and coalesce(public.discovery_gender(p.gender), public.discovery_gender(p.identity_gender)) = 'male'
            then public.supporter_tier_for(p.id)
            else null
          end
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
    join public.conversations c
      on c.id = cp.conversation_id and c.kind = 'direct'
    join public.conversation_participants other
      on other.conversation_id = c.id and other.user_id <> me.uid
    join public.profiles p on p.id = other.user_id
    left join public.profiles me_profile on me_profile.id = me.uid
    left join public.profiles_private pv on pv.user_id = other.user_id
    left join public.user_presence up on up.user_id = other.user_id
    where cp.user_id = me.uid
      and (p_conversation_id is null or c.id = p_conversation_id)
      -- Yasaklı / silinmiş karşı tarafla sohbet hiçbir yerde görünmez.
      and not public.account_is_hidden(other.user_id)
      -- Silinen sohbet, karşı taraf yeni bir mesaj gönderene kadar gizli kalır.
      and (
        p_conversation_id is not null
        or cp.deleted_at is null
        or (c.last_message_at is not null and c.last_message_at > cp.deleted_at)
      )
  ),
  room as (
    select
      jsonb_build_object(
        'id', c.id,
        'kind', c.kind,
        'peer', jsonb_build_object(
          'id', c.id,
          'username', coalesce(ai.username, ''),
          'first_name', coalesce(
            nullif(btrim(coalesce(rb.base->>'title', '')), ''),
            nullif(btrim(coalesce(c.title, '')), ''),
            nullif(btrim(coalesce(a.name, '')), ''),
            'Oda'
          ),
          'last_name', null,
          'avatar_url', coalesce(
            nullif(rb.base->>'avatar_url', ''),
            nullif(a.logo_url, '')
          ),
          'country_code', null,
          'language', null
        ),
        'room', rb.base || jsonb_build_object(
          'agency_name', a.name,
          'agency_slug', a.slug,
          'agency_username', ai.username,
          'agency_logo_url', a.logo_url,
          'agency_cover_url', a.cover_url,
          'platform_room', coalesce(c.is_platform, false)
        ),
        'online', false,
        'last_seen_at', null,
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
        'first_unread_at', (
          select min(m.created_at)
          from public.messages m
          where m.conversation_id = c.id
            and m.sender_id <> me.uid
            and m.deleted_at is null
            and m.created_at > coalesce(cp.last_read_at, 'epoch'::timestamptz)
        ),
        'pinned', cp.pinned,
        'archived', cp.archived or c.archived_at is not null,
        'muted', cp.muted or (cp.mute_until is not null and cp.mute_until > now()),
        'notif_mode', cp.notif_mode,
        'mute_until', cp.mute_until,
        'last_read_at', cp.last_read_at,
        'last_message_at', c.last_message_at,
        'last_message_preview', c.last_message_preview,
        'last_message_kind', c.last_message_kind,
        'last_message_sender', (
          select coalesce(nullif(btrim(concat_ws(' ', pr.first_name, pr.last_name)), ''),
                          pr.username, 'Sigo')
          from public.messages m
          left join public.profiles pr on pr.id = m.sender_id
          where m.conversation_id = c.id
          order by m.created_at desc
          limit 1
        )
      ) as item,
      c.last_message_at
    from public.conversation_participants cp
    cross join me
    join public.conversations c
      on c.id = cp.conversation_id and c.kind <> 'direct'
    left join public.agencies a on a.id = c.agency_id
    left join public.profiles ai on ai.id = a.agency_user_id
    cross join lateral (
      select coalesce(
        public.messaging_room_of(c.id, me.uid),
        jsonb_build_object('conversation_id', c.id, 'title', c.title)
      ) as base
    ) rb
    where cp.user_id = me.uid
      and cp.left_at is null
      and cp.banned_at is null
      and (p_conversation_id is null or c.id = p_conversation_id)
      -- ODA SİLME KALICI: gelen mesajlar odayı listeye geri getirmez.
      -- (DM kolu eski davranışında; odada "karşı taraf" yoktur, aktif bir
      --  ajans odası kullanıcı her sildiğinde kendiliğinden geri dönerdi.)
      and (p_conversation_id is not null or cp.deleted_at is null)
  )
  select coalesce(jsonb_agg(item order by last_message_at desc nulls last), '[]'::jsonb)
  from (
    select item, last_message_at from dm
    union all
    select item, last_message_at from room
  ) threads;
$function$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270419000000', 'supporter_tier_and_call_afford')
on conflict (version) do nothing;

commit;
