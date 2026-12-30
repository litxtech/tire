-- ---------------------------------------------------------------------------
-- SIGO Canlı Yayın — ortak yayın RPC yüzeyi (3/3)
--
-- Bu göç, 20270230080100_live_cobroadcast_schema.sql içinde kurulan veri
-- şeklinin davranışını yazar: davet, kabul, yerinde kapanma, yayın hakkı ve
-- ÖDÜLÜN İKİ CÜZDANA BÖLÜŞMESİ.
--
-- Altın kural değişmez: istemci yalnızca niyet bildirir. Ekranda kimlerin
-- olduğu, bölüşüm oranı ve kazancın parasal karşılığı sunucuda hesaplanır.
-- İstemciden gelen `p_recipient_host_id` yalnızca "kimin kartına bastım"
-- sorusunun cevabıdır; o kişinin ekranda olup olmadığı burada denetlenir.
--
-- Para tarafı:
--   gift_transactions  → TEK satır, TAM bedel (idempotency + sunucu sırası
--                          + tek animasyon korunur).
--   earnings_ledger    → BİR veya İKİ satır; gerçek bölüşüm burada yazılır
--                          ve mevcut olgunlaşma/çekim hattı (72 saat bekleme,
--                          haftalık çekim, yönetici denetimi) satırları
--                          kaynağından bağımsız işlediği için ek iş istemez.
--   commission_ledger  → dokunulmaz; o defter yalnızca çağrı faturasına
--                          bağlıdır ve yayın komisyonu earnings_ledger
--                          .commission_coins sütununda zaten durur.
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- 1) Zamana yayılan sabitler
-- ---------------------------------------------------------------------------

-- Ortak yayın daveti, PK davetinden uzun sürer: karşı tarafın kameraya
-- geçmesi, izin vermesi ve karar vermesi gerekir.
create or replace function public.live_cohost_invite_ttl()
returns interval
language sql
stable
set search_path = public, pg_temp
as $$
  select interval '45 seconds';
$$;

revoke all on function public.live_cohost_invite_ttl() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) Kayıt okuma
-- ---------------------------------------------------------------------------

create or replace function public.build_live_cobroadcast(p_cobroadcast_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'v', 1,
    'cobroadcast_id', c.id,
    'live_id', c.live_room_id,
    'room_name', lr.room_name,
    'status', c.status,
    'initiated_by', c.initiated_by,
    'host_id', c.host_id,
    'host_name', public.live_display_name(c.host_id),
    'host_avatar', (select p.avatar_url from public.profiles p where p.id = c.host_id),
    'guest_id', c.guest_id,
    'guest_name', public.live_display_name(c.guest_id),
    'guest_avatar', (select p.avatar_url from public.profiles p where p.id = c.guest_id),
    'coins_host', c.coins_host,
    'coins_guest', c.coins_guest,
    'end_reason', c.end_reason,
    'created_at', c.created_at,
    'expires_at', c.expires_at,
    'decided_at', c.decided_at,
    'started_at', c.started_at,
    'ended_at', c.ended_at
  )
  from public.live_cobroadcasts c
  join public.live_rooms lr on lr.id = c.live_room_id
  where c.id = p_cobroadcast_id;
$$;

revoke all on function public.build_live_cobroadcast(uuid) from public, anon;

-- ---------------------------------------------------------------------------
-- 3) Yerinde kapanma (lazy settle)
--
-- Zamanlanmış işlere bel bağlanmaz: davet ya da ortak yayın, onu okuyan ilk
-- istemcide kapatılır. Süresi dolmuş "invited" satırı izleyicide sonsuza
-- kadar "davet bekliyor" duramaz; kapanan oda iki ekranı da ayakta tutamaz.
-- ---------------------------------------------------------------------------

create or replace function public.close_live_cobroadcast(
  p_cobroadcast_id uuid,
  p_reason text
)
returns void
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
begin
  if p_cobroadcast_id is null or p_reason is null then
    return;
  end if;

  update public.live_cobroadcasts
  set status = case
        when p_reason = 'expired' then 'expired'
        when p_reason = 'declined' then 'declined'
        -- Davet hiç ekrana dönüşmediyse sonlandırma değil, iptal sayılır.
        when status = 'invited' then 'cancelled'
        else 'ended'
      end,
      end_reason = p_reason,
      decided_at = coalesce(decided_at, now()),
      expires_at = null,
      ended_at = case when status = 'active' then now() else ended_at end
  where id = p_cobroadcast_id
    and status in ('invited', 'active');

  -- Oda işaretçisi yalnızca bu davet/ortak yayına bakıyorsa temizlenir.
  update public.live_rooms
  set cobroadcast_id = null
  where cobroadcast_id = p_cobroadcast_id;
end;
$$;

revoke all on function public.close_live_cobroadcast(uuid, text) from public, anon, authenticated;

create or replace function public.settle_live_cobroadcast(p_cobroadcast_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_co public.live_cobroadcasts;
  v_live public.live_rooms;
  v_self_live boolean;
begin
  select * into v_co from public.live_cobroadcasts where id = p_cobroadcast_id for update;
  if not found or v_co.status not in ('invited', 'active') then
    return;
  end if;

  select * into v_live from public.live_rooms where id = v_co.live_room_id;

  -- Oda kapandıysa (yayıncı bitirdi, bağlantı düştü, süpürge aldı) ekran biter.
  if not found or v_live.status <> 'live' then
    perform public.close_live_cobroadcast(p_cobroadcast_id, 'room_closed');
    return;
  end if;

  if v_co.status = 'invited' then
    if v_co.expires_at is null or v_co.expires_at <= now() then
      perform public.close_live_cobroadcast(p_cobroadcast_id, 'expired');
    end if;
    return;
  end if;

  -- Yayıncı artık yayıncı değilse (yasak/hesap düşürme) iki ekran kapanır.
  if not public.live_host_is_eligible(v_live.host_id) then
    perform public.close_live_cobroadcast(p_cobroadcast_id, 'host_ended');
    return;
  end if;

  -- Konuk kendi yayınına geçtiyse iki oda arasında asılı kalamaz.
  select exists (
    select 1 from public.live_rooms g
    where g.host_id = v_co.guest_id
      and g.status = 'live'
      and g.id <> v_co.live_room_id
  ) into v_self_live;
  if v_self_live then
    perform public.close_live_cobroadcast(p_cobroadcast_id, 'guest_left');
  end if;
end;
$$;

revoke all on function public.settle_live_cobroadcast(uuid) from public, anon, authenticated;

-- Read yüzeylerinin süpürmesi: ölü satırlar, kimsenin okumadığı odalarda da
-- kapanmalı ki konuk başka bir yayına davet edilebilsin (konuk üstündeki
-- tek-açık-kayıt eşsizliği bloklu kalmasın).
create or replace function public.settle_live_cobroadcasts()
returns void
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_row record;
begin
  for v_row in
    select c.id
    from public.live_cobroadcasts c
    join public.live_rooms lr on lr.id = c.live_room_id
    where c.status in ('invited', 'active')
      and (
        (c.status = 'invited' and (c.expires_at is null or c.expires_at <= now()))
        or lr.status <> 'live'
        or exists (
          select 1 from public.live_rooms g
          where g.host_id = c.guest_id
            and g.status = 'live'
            and g.id <> c.live_room_id
        )
      )
    order by c.created_at
    limit 40
  loop
    perform public.settle_live_cobroadcast(v_row.id);
  end loop;
end;
$$;

revoke all on function public.settle_live_cobroadcasts() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4) Davet edilebilecek izleyiciler (yalnızca yayıncı görür)
--
-- Ekrana çıkan kişi yayıncı sayılır: yüzü herkese açılır. Bu yüzden davet
-- edilen hesap, yayıncıdan istenen aynı uygunluk kurallarını taşır
-- (aktif hesap, 18+, doğrulama engeli yok).
-- ---------------------------------------------------------------------------

create or replace function public.list_live_cohost_candidates(p_live_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_live public.live_rooms;
  v_items jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_live from public.live_rooms where id = p_live_id;
  if not found then
    raise exception 'live_not_found';
  end if;
  if v_live.host_id <> v_uid then
    raise exception 'not_live_host';
  end if;
  if v_live.status <> 'live' then
    return jsonb_build_object('v', 1, 'items', '[]'::jsonb);
  end if;

  select coalesce(
           jsonb_agg(r.card order by r.seen desc),
           '[]'::jsonb
         )
  into v_items
  from (
    select jsonb_build_object(
             'user_id', lv.user_id,
             'display_name', public.live_display_name(lv.user_id),
             'avatar_url', pr.avatar_url,
             'seen_at', lv.last_seen_at
           ) as card,
           lv.last_seen_at as seen
    from public.live_viewers lv
    join public.profiles pr on pr.id = lv.user_id
    join public.profiles_private pp on pp.user_id = lv.user_id
    where lv.live_room_id = p_live_id
      and lv.left_at is null
      and lv.last_seen_at > now() - public.live_presence_window()
      and lv.user_id <> v_uid
      and pp.status = 'active'
      and public.live_host_is_eligible(lv.user_id)
      and not exists (
        select 1 from public.blocks b
        where (b.blocker_id = v_uid and b.blocked_id = lv.user_id)
           or (b.blocker_id = lv.user_id and b.blocked_id = v_uid)
      )
      -- Zaten bir ortak yayında ekran yüzü olan davet edilemez.
      and not exists (
        select 1 from public.live_cobroadcasts oc
        where oc.guest_id = lv.user_id
          and oc.status in ('invited', 'active')
      )
    order by lv.last_seen_at desc
    limit 30
  ) r;

  return jsonb_build_object('v', 1, 'items', v_items, 'server_time', now());
end;
$$;

revoke all on function public.list_live_cohost_candidates(uuid) from public, anon;
grant execute on function public.list_live_cohost_candidates(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Davet / yanıt / bitiş
-- ---------------------------------------------------------------------------

create or replace function public.invite_live_cohost(
  p_live_id uuid,
  p_user_id uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_live public.live_rooms;
  v_co public.live_cobroadcasts;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_user_id is null or p_user_id = v_uid then
    raise exception 'self_invite';
  end if;

  select * into v_live from public.live_rooms where id = p_live_id for update;
  if not found then
    raise exception 'live_not_found';
  end if;
  if v_live.host_id <> v_uid then
    raise exception 'not_live_host';
  end if;
  if v_live.status <> 'live' then
    raise exception 'live_not_active';
  end if;

  -- PK iki ODA arasındaki yarışmadır, ortak yayın TEK odada iki yüz. İkisi
  -- aynı anda kurulmaz; önceki yerinde kapatılıp tekrar denenir.
  if v_live.pk_battle_id is not null then
    perform public.settle_live_pk_battle(v_live.pk_battle_id);
    if exists (
      select 1 from public.live_pk_battles
      where id = v_live.pk_battle_id and status in ('invited', 'active')
    ) then
      raise exception 'pk_busy';
    end if;
  end if;

  if v_live.cobroadcast_id is not null then
    perform public.settle_live_cobroadcast(v_live.cobroadcast_id);
    select * into v_co from public.live_cobroadcasts where id = v_live.cobroadcast_id;
    if found and v_co.status in ('invited', 'active') then
      if v_co.guest_id = p_user_id then
        -- Aynı kişiye yeniden basmak daveti tazeler; ikinci satır açılmaz.
        update public.live_cobroadcasts
        set expires_at = now() + public.live_cohost_invite_ttl()
        where id = v_co.id
          and status = 'invited';
        return public.build_live_cobroadcast(v_co.id);
      end if;
      raise exception 'cobroadcast_busy';
    end if;
  end if;

  if not public.live_host_is_eligible(p_user_id) then
    raise exception 'cohost_unavailable';
  end if;

  -- Konuk iki yayını birden taşıyamaz.
  if exists (
    select 1 from public.live_rooms where host_id = p_user_id and status = 'live'
  ) then
    raise exception 'cohost_busy';
  end if;

  if not exists (
    select 1 from public.live_viewers lv
    where lv.live_room_id = p_live_id
      and lv.user_id = p_user_id
      and lv.left_at is null
      and lv.last_seen_at > now() - public.live_presence_window()
  ) then
    raise exception 'cohost_not_present';
  end if;

  if exists (
    select 1 from public.blocks b
    where (b.blocker_id = v_uid and b.blocked_id = p_user_id)
       or (b.blocker_id = p_user_id and b.blocked_id = v_uid)
  ) then
    raise exception 'blocked';
  end if;

  begin
    insert into public.live_cobroadcasts (
      live_room_id, host_id, guest_id, initiated_by, status, expires_at
    )
    values (
      p_live_id, v_uid, p_user_id, v_uid, 'invited',
      now() + public.live_cohost_invite_ttl()
    )
    returning * into v_co;
  exception when unique_violation then
    -- Yarışan bir davet zaten açıksa onu döndür; ikinci kez davet etmek
    -- kullanıcıya "hata" değil, aynı kartı göstermek demektir.
    select * into v_co
    from public.live_cobroadcasts
    where guest_id = p_user_id and status in ('invited', 'active')
    order by created_at desc
    limit 1;
    if not found then
      raise;
    end if;
    return public.build_live_cobroadcast(v_co.id);
  end;

  update public.live_rooms
  set cobroadcast_id = v_co.id
  where id = p_live_id;

  return public.build_live_cobroadcast(v_co.id);
end;
$$;

revoke all on function public.invite_live_cohost(uuid, uuid) from public, anon;
grant execute on function public.invite_live_cohost(uuid, uuid) to authenticated;

create or replace function public.respond_live_cohost(
  p_cobroadcast_id uuid,
  p_accept boolean default true
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_co public.live_cobroadcasts;
  v_live public.live_rooms;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_co from public.live_cobroadcasts where id = p_cobroadcast_id for update;
  if not found then
    raise exception 'cobroadcast_not_found';
  end if;
  if v_co.guest_id <> v_uid then
    raise exception 'not_cohost';
  end if;

  if v_co.status <> 'invited' then
    -- Süresi dolmuş/yetişilmiş davet: istemci kartı kaldırsın, durum dönsün.
    return public.build_live_cobroadcast(v_co.id);
  end if;

  if not p_accept then
    perform public.close_live_cobroadcast(p_cobroadcast_id, 'declined');
    return public.build_live_cobroadcast(p_cobroadcast_id);
  end if;

  -- Davet vadesinde mi, oda hâlâ yayında mı?
  if v_co.expires_at is null or v_co.expires_at <= now() then
    perform public.close_live_cobroadcast(p_cobroadcast_id, 'expired');
    raise exception 'cobroadcast_expired';
  end if;

  select * into v_live from public.live_rooms where id = v_co.live_room_id for update;
  if not found or v_live.status <> 'live' then
    perform public.close_live_cobroadcast(p_cobroadcast_id, 'room_closed');
    raise exception 'live_not_active';
  end if;
  if v_live.pk_battle_id is not null then
    perform public.settle_live_pk_battle(v_live.pk_battle_id);
    if exists (
      select 1 from public.live_pk_battles
      where id = v_live.pk_battle_id and status in ('invited', 'active')
    ) then
      perform public.close_live_cobroadcast(p_cobroadcast_id, 'cancelled');
      raise exception 'pk_busy';
    end if;
  end if;

  if exists (
    select 1 from public.live_rooms where host_id = v_uid and status = 'live'
  ) then
    perform public.close_live_cobroadcast(p_cobroadcast_id, 'guest_left');
    raise exception 'cohost_busy';
  end if;

  if exists (
    select 1 from public.blocks b
    where (b.blocker_id = v_live.host_id and b.blocked_id = v_uid)
       or (b.blocker_id = v_uid and b.blocked_id = v_live.host_id)
  ) then
    perform public.close_live_cobroadcast(p_cobroadcast_id, 'cancelled');
    raise exception 'blocked';
  end if;

  update public.live_cobroadcasts
  set status = 'active',
      end_reason = null,
      expires_at = null,
      decided_at = now(),
      started_at = now()
  where id = p_cobroadcast_id;

  update public.live_rooms
  set cobroadcast_id = p_cobroadcast_id
  where id = v_co.live_room_id;

  -- Kabul, aynı zamanda odaya geri giriş demektir: davet gelirken izleyici
  -- sekmeden çıkmış olabilir. Yoklaması tazelenir ki hem sayım hem de
  -- sohbet hakkı doğru olsun.
  insert into public.live_viewers (live_room_id, user_id, last_seen_at)
  values (v_co.live_room_id, v_uid, now())
  on conflict (live_room_id, user_id)
  do update set last_seen_at = now(), left_at = null;

  perform public.refresh_live_viewer_count(v_co.live_room_id);

  return public.build_live_cobroadcast(p_cobroadcast_id);
end;
$$;

revoke all on function public.respond_live_cohost(uuid, boolean) from public, anon;
grant execute on function public.respond_live_cohost(uuid, boolean) to authenticated;

-- İki taraf da tek kapıdan kapatır: yayıncı "kapat"a basar (host_ended),
-- konuk ekrandan iner (guest_left). Davet aşamasındaysa iptal sayılır.
-- `p_reason` danışmandır; sebebi tarafların rolüne ve kaydın durumuna göre
-- sunucu seçer, istemci uydurduğu gerekçeyi deftere yazamaz.
create or replace function public.end_live_cohost(
  p_live_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_co public.live_cobroadcasts;
  v_live public.live_rooms;
  v_wanted text;
  v_receipt jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_live from public.live_rooms where id = p_live_id;
  if not found then
    raise exception 'live_not_found';
  end if;

  perform public.settle_live_cobroadcast(v_live.cobroadcast_id);

  select * into v_co
  from public.live_cobroadcasts
  where live_room_id = p_live_id
    and status in ('invited', 'active')
  order by created_at desc
  limit 1
  for update;

  if not found then
    return jsonb_build_object('v', 1, 'cobroadcast', null);
  end if;

  if v_co.host_id = v_uid then
    v_wanted := case when v_co.status = 'invited' then 'cancelled' else 'host_ended' end;
  elsif v_co.guest_id = v_uid then
    v_wanted := case when v_co.status = 'invited' then 'declined' else 'guest_left' end;
  else
    raise exception 'not_cobroadcast_party';
  end if;

  v_receipt := public.build_live_cobroadcast(v_co.id);
  perform public.close_live_cobroadcast(v_co.id, v_wanted);

  return jsonb_build_object(
    'v', 1,
    'cobroadcast', public.build_live_cobroadcast(v_co.id),
    'was', v_receipt ->> 'status'
  );
end;
$$;

revoke all on function public.end_live_cohost(uuid, text) from public, anon;
grant execute on function public.end_live_cohost(uuid, text) to authenticated;

-- Konuğun bekleyen davetleri: uygulama açıkken bildirim şeridi burada durur.
-- Realtime kesilse bile bir yoklama daveti yakalar.
create or replace function public.list_live_cohost_invites()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row record;
  v_items jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  perform public.settle_live_cobroadcasts();

  for v_row in
    select c.id
    from public.live_cobroadcasts c
    where c.guest_id = v_uid
      and c.status = 'invited'
      and c.expires_at > now()
    order by c.created_at desc
    limit 5
  loop
    v_items := v_items || jsonb_build_array(public.build_live_cobroadcast(v_row.id));
  end loop;

  return jsonb_build_object('v', 1, 'items', v_items, 'server_time', now());
end;
$$;

revoke all on function public.list_live_cohost_invites() from public, anon;
grant execute on function public.list_live_cohost_invites() to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Yayıncılık hakkı — Worker'in tek sorusu
--
-- Worker "bu odada bu kullanıcı kamera basabilir mi?" sorusunu veritabanına
-- sorar; cevabı kendi JWT grant'ına yazar. Yanıt yalnızca çağıranın KENDİ
-- hakkını taşır, dolayısıyla başkasının yayıncısı hakkında bilgi sızmaz.
-- ---------------------------------------------------------------------------

create or replace function public.live_publish_flags(p_live_ids uuid[])
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ids uuid[];
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select coalesce(array_agg(distinct x), '{}')::uuid[] into v_ids
  from unnest(coalesce(p_live_ids, '{}')) as x;

  if v_ids = '{}'::uuid[] then
    return jsonb_build_object('v', 1, 'flags', '{}'::jsonb);
  end if;

  select coalesce(
           jsonb_object_agg(r.id::text, r.allowed),
           '{}'::jsonb
         )
  into v_result
  from (
    select lr.id,
           (
             lr.status = 'live'
             and (
               lr.host_id = v_uid
               or exists (
                 select 1 from public.live_cobroadcasts c
                 where c.live_room_id = lr.id
                   and c.guest_id = v_uid
                   and c.status = 'active'
               )
             )
           ) as allowed
    from public.live_rooms lr
    where lr.id = any (v_ids)
  ) r;

  return jsonb_build_object('v', 1, 'flags', v_result);
end;
$$;

revoke all on function public.live_publish_flags(uuid[]) from public, anon;
grant execute on function public.live_publish_flags(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- 7) Mevcut yüzeylere ortak yayının eklenmesi
-- ---------------------------------------------------------------------------

-- Kart: ekranda kaç yüz olduğu, keşfet şeridinin "2 canlı" rozeti için.
create or replace function public.build_live_receipt(p_live_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'v', 1,
    'live_id', lr.id,
    'room_name', lr.room_name,
    'host_id', lr.host_id,
    'host', public.build_live_host(lr.host_id),
    'title', lr.title,
    'description', lr.description,
    'status', lr.status,
    'started_at', lr.started_at,
    'ended_at', lr.ended_at,
    'end_reason', lr.end_reason,
    'host_seen_at', lr.host_seen_at,
    'viewer_count', lr.viewer_count,
    'peak_viewers', lr.peak_viewers,
    'gift_coins', lr.gift_coins,
    'gift_count', lr.gift_count,
    'pk_battle_id', lr.pk_battle_id,
    'cobroadcast_id', lr.cobroadcast_id,
    'cohost_id', case when co.status = 'active' then co.guest_id else null end,
    'cohost', case when co.status = 'active' then public.build_live_host(co.guest_id) else null end,
    'on_camera', case when co.status = 'active' then 2 else 1 end,
    'is_host', lr.host_id = (select auth.uid())
  )
  from public.live_rooms lr
  left join public.live_cobroadcasts co
    on co.id = lr.cobroadcast_id
   and co.status in ('invited', 'active')
  where lr.id = p_live_id;
$$;

revoke all on function public.build_live_receipt(uuid) from public, anon;

-- Oda detayı: davet kartı ve iki pencere düzeni tek istekte gelsin.
create or replace function public.get_live(p_live_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_live public.live_rooms;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  perform public.reap_stale_live(p_live_id);

  select * into v_live from public.live_rooms where id = p_live_id;
  if not found then
    raise exception 'live_not_found';
  end if;
  if v_live.status = 'ended' and v_live.host_id <> v_uid then
    raise exception 'live_not_active';
  end if;

  if v_live.pk_battle_id is not null then
    perform public.settle_live_pk_battle(v_live.pk_battle_id);
  end if;
  perform public.settle_live_cobroadcast(v_live.cobroadcast_id);

  select * into v_live from public.live_rooms where id = p_live_id;

  return jsonb_build_object(
    'v', 1,
    'live', public.build_live_receipt(p_live_id),
    'pk', case
      when v_live.pk_battle_id is null then null
      else public.build_live_pk_battle(v_live.pk_battle_id)
    end,
    'co', case
      when v_live.cobroadcast_id is null then null
      else public.build_live_cobroadcast(v_live.cobroadcast_id)
    end
  );
end;
$$;

revoke all on function public.get_live(uuid) from public, anon;
grant execute on function public.get_live(uuid) to authenticated;

-- Nefes: sahne, ortak yayının kabul/sep/son durumunu realtime'a tek başına
-- bırakmaz; her yoklamada taze durum döner.
create or replace function public.heartbeat_live(p_live_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_live public.live_rooms;
  v_count integer;
  v_status text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_live from public.live_rooms where id = p_live_id;
  if not found then
    raise exception 'live_not_found';
  end if;

  if v_live.status = 'live' and v_live.host_id <> v_uid then
    v_status := public.reap_stale_live(p_live_id);
    if v_status = 'ended' then
      return jsonb_build_object(
        'v', 1, 'status', 'ended', 'viewer_count', 0, 'end_reason', 'connection_lost'
      );
    end if;
  end if;

  if v_live.status <> 'live' then
    perform public.settle_live_cobroadcast(v_live.cobroadcast_id);
    return jsonb_build_object(
      'v', 1,
      'status', v_live.status,
      'viewer_count', 0,
      'end_reason', coalesce(v_live.end_reason, 'host_ended')
    );
  end if;

  if v_uid = v_live.host_id then
    update public.live_rooms
    set host_seen_at = now()
    where id = p_live_id
      and host_seen_at < now() - interval '5 seconds';
  end if;

  update public.live_viewers
  set last_seen_at = now()
  where live_room_id = p_live_id
    and user_id = v_uid
    and left_at is null;

  v_count := public.refresh_live_viewer_count(p_live_id);

  if v_live.pk_battle_id is not null then
    perform public.settle_live_pk_battle(v_live.pk_battle_id);
  end if;
  perform public.settle_live_cobroadcast(v_live.cobroadcast_id);

  select cobroadcast_id into v_live.cobroadcast_id
  from public.live_rooms
  where id = p_live_id;

  return jsonb_build_object(
    'v', 1,
    'status', 'live',
    'viewer_count', v_count,
    'pk', case
      when v_live.pk_battle_id is null then null
      else public.build_live_pk_battle(v_live.pk_battle_id)
    end,
    'co', case
      when v_live.cobroadcast_id is null then null
      else public.build_live_cobroadcast(v_live.cobroadcast_id)
    end
  );
end;
$$;

revoke all on function public.heartbeat_live(uuid) from public, anon;
grant execute on function public.heartbeat_live(uuid) to authenticated;

-- Keşfet listesi süpürmeyi başlatır: şerit her açılışta ölü davetleri de
-- kapatır, konuk kilidi boşuna bekmez.
create or replace function public.list_lives(p_limit integer default 24)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer;
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  perform public.reap_stale_lives();
  perform public.settle_live_pk_battles();
  perform public.settle_live_cobroadcasts();

  v_limit := greatest(1, least(coalesce(p_limit, 24), 60));

  select coalesce(
           jsonb_agg(r.card order by r.viewers desc, r.started desc),
           '[]'::jsonb
         )
  into v_result
  from (
    select public.build_live_receipt(lr.id) as card,
           lr.viewer_count as viewers,
           lr.started_at as started
    from public.live_rooms lr
    join public.profiles_private pp on pp.user_id = lr.host_id
    left join public.age_verifications av on av.user_id = lr.host_id
    where lr.status = 'live'
      and lr.host_id <> v_uid
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and not exists (
        select 1 from public.blocks b
        where (b.blocker_id = lr.host_id and b.blocked_id = v_uid)
           or (b.blocker_id = v_uid and b.blocked_id = lr.host_id)
      )
    limit v_limit
  ) r;

  return jsonb_build_object('v', 1, 'items', v_result, 'server_time', now());
end;
$$;

revoke all on function public.list_lives(integer) from public, anon;
grant execute on function public.list_lives(integer) to authenticated;

-- Yayıncı bitirdi: oda kapanırken iki ekran da aynı işlemde kapanır ki
-- konuk "yayın hâlâ sürüyor" sanıp kamerada kalmasın.
create or replace function public.end_live(
  p_live_id uuid,
  p_reason text default 'host_ended'
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_live public.live_rooms;
  v_co record;
  v_reason text := coalesce(nullif(btrim(p_reason), ''), 'host_ended');
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_reason not in ('host_ended', 'moderator_ended', 'connection_lost') then
    raise exception 'invalid_reason';
  end if;

  select * into v_live from public.live_rooms where id = p_live_id for update;
  if not found then
    raise exception 'live_not_found';
  end if;
  if v_live.host_id <> v_uid then
    raise exception 'not_live_host';
  end if;
  if v_live.status = 'ended' then
    return public.build_live_receipt(v_live.id);
  end if;

  update public.live_rooms
  set status = 'ended',
      ended_at = now(),
      end_reason = v_reason,
      viewer_count = 0,
      pk_battle_id = null,
      cobroadcast_id = null
  where id = v_live.id;

  update public.live_viewers
  set left_at = now()
  where live_room_id = v_live.id
    and left_at is null;

  update public.live_pk_battles
  set status = 'ended',
      end_reason = 'room_closed',
      winner_host_id = case
        when score_a > score_b then host_a
        when score_b > score_a then host_b
        else null
      end,
      ended_at = now(),
      decided_at = now(),
      ends_at = null,
      expires_at = null
  where (room_a = v_live.id or room_b = v_live.id)
    and status in ('invited', 'active');

  for v_co in
    select id from public.live_cobroadcasts
    where live_room_id = v_live.id
      and status in ('invited', 'active')
  loop
    perform public.close_live_cobroadcast(v_co.id, 'room_closed');
  end loop;

  return public.build_live_receipt(v_live.id);
end;
$$;

revoke all on function public.end_live(uuid, text) from public, anon;
grant execute on function public.end_live(uuid, text) to authenticated;

-- Konuk odadan çıkarsa ortak yayın da biter: tek başına kalan yayıncı
-- iki pencere düzeniyle duramaz.
create or replace function public.leave_live(p_live_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_count integer := 0;
  v_co public.live_cobroadcasts;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  update public.live_viewers
  set left_at = now(), last_seen_at = now()
  where live_room_id = p_live_id
    and user_id = v_uid
    and left_at is null;

  select c.* into v_co
  from public.live_cobroadcasts c
  where c.live_room_id = p_live_id
    and c.guest_id = v_uid
    and c.status = 'active'
  limit 1;

  if found then
    perform public.close_live_cobroadcast(v_co.id, 'guest_left');
  end if;

  v_count := public.refresh_live_viewer_count(p_live_id);

  return jsonb_build_object('v', 1, 'live_id', p_live_id, 'viewer_count', v_count);
end;
$$;

revoke all on function public.leave_live(uuid) from public, anon;
grant execute on function public.leave_live(uuid) to authenticated;

-- PK daveti de aynı karşılıklı kilidi taşır: iki pencere açıkken oda
-- yarışmaya giremez.
create or replace function public.invite_live_pk(
  p_live_id uuid,
  p_target_host_id uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_live public.live_rooms;
  v_target public.live_rooms;
  v_battle public.live_pk_battles;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_target_host_id is null or p_target_host_id = v_uid then
    raise exception 'self_invite';
  end if;

  select * into v_live from public.live_rooms where id = p_live_id for update;
  if not found then
    raise exception 'live_not_found';
  end if;
  if v_live.host_id <> v_uid then
    raise exception 'not_live_host';
  end if;
  if v_live.status <> 'live' then
    raise exception 'live_not_active';
  end if;
  if v_live.pk_battle_id is not null then
    perform public.settle_live_pk_battle(v_live.pk_battle_id);
    select * into v_battle from public.live_pk_battles where id = v_live.pk_battle_id;
    if found and v_battle.status in ('invited', 'active') then
      raise exception 'pk_busy';
    end if;
  end if;
  -- Ortak yayın vardıysa önce o kapanır; kullanıcı iki yapıyı birden
  -- ekrana itemez.
  perform public.settle_live_cobroadcast(v_live.cobroadcast_id);
  if exists (
    select 1 from public.live_cobroadcasts
    where live_room_id = v_live.id and status in ('invited', 'active')
  ) then
    raise exception 'cobroadcast_busy';
  end if;

  select * into v_target from public.live_rooms
  where host_id = p_target_host_id and status = 'live'
  for update;
  if not found then
    raise exception 'target_not_live';
  end if;
  if v_target.pk_battle_id is not null then
    perform public.settle_live_pk_battle(v_target.pk_battle_id);
    select * into v_battle from public.live_pk_battles where id = v_target.pk_battle_id;
    if found and v_battle.status in ('invited', 'active') then
      raise exception 'pk_busy';
    end if;
  end if;
  perform public.settle_live_cobroadcast(v_target.cobroadcast_id);
  if exists (
    select 1 from public.live_cobroadcasts
    where live_room_id = v_target.id and status in ('invited', 'active')
  ) then
    raise exception 'cobroadcast_busy';
  end if;

  if exists (
    select 1 from public.blocks b
    where (b.blocker_id = v_uid and b.blocked_id = p_target_host_id)
       or (b.blocker_id = p_target_host_id and b.blocked_id = v_uid)
  ) then
    raise exception 'blocked';
  end if;

  insert into public.live_pk_battles (
    room_a, room_b, host_a, host_b, initiated_by, status, expires_at
  )
  values (
    v_live.id, v_target.id, v_uid, p_target_host_id, v_uid, 'invited',
    now() + public.live_pk_invite_ttl()
  )
  returning * into v_battle;

  update public.live_rooms
  set pk_battle_id = v_battle.id
  where id = v_live.id;

  return public.build_live_pk_battle(v_battle.id);
end;
$$;

revoke all on function public.invite_live_pk(uuid, uuid) from public, anon;
grant execute on function public.invite_live_pk(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 8) Ödül: ekrandaki iki cüzdana bölüşüm
-- ---------------------------------------------------------------------------

-- Olay kartı artık "kime ne gitti" bilgisini kazanç defterinden okur.
-- Eski satırlar (bölüşümsüz, çağrı/post hediyeleri) tek kişilik listelenir;
-- bölüşen satır iki kişiyle ve split=true döner.
create or replace function public.build_live_gift_event(p_transaction_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'v', 1,
    'event_id', g.id,
    'gift_id', g.gift_id,
    'gift_asset_key', g.animation_asset_key,
    'gift_name_tr', gc.name_tr,
    'gift_name_en', gc.name_en,
    'sender_id', g.sender_id,
    'sender_display_name', public.live_display_name(g.sender_id),
    'recipient_id', g.recipient_id,
    'recipient_display_name', public.live_display_name(g.recipient_id),
    'live_id', g.live_room_id,
    'room_id', lr.room_name,
    'quantity', g.quantity,
    'unit_price', g.unit_price,
    'total_coins', g.total_coins,
    'rarity', g.rarity,
    'duration_ms', g.duration_ms,
    'created_at', g.created_at,
    'server_sequence', g.server_sequence,
    'earners', coalesce(
      (
        select jsonb_agg(
                 jsonb_build_object(
                   'user_id', el.user_id,
                   'display_name', public.live_display_name(el.user_id),
                   'coins', el.gross_coins,
                   'net_coins', el.net_coins,
                   'net_minor', el.net_minor
                 )
                 order by el.gross_coins desc
               )
        from public.earnings_ledger el
        where el.live_gift_transaction_id = g.id
      ),
      jsonb_build_array(jsonb_build_object(
        'user_id', g.recipient_id,
        'display_name', public.live_display_name(g.recipient_id),
        'coins', g.total_coins,
        'net_coins', null,
        'net_minor', null
      ))
    ),
    'split', (
      select count(*) > 1 from public.earnings_ledger el
      where el.live_gift_transaction_id = g.id
    )
  )
  from public.gift_transactions g
  join public.gift_catalog gc on gc.id = g.gift_id
  join public.live_rooms lr on lr.id = g.live_room_id
  where g.id = p_transaction_id;
$$;

revoke all on function public.build_live_gift_event(uuid) from public, anon;

-- Kazancın tek yazım kapısı. Çağrı hattındaki oran/kur/bekleme sözleşmesi
-- harfiyen yeniden kullanılır; farklı olan tek şey kaynaktır.
create or replace function public.accrue_live_gift_earning(
  p_transaction_id uuid,
  p_user_id uuid,
  p_gross_coins bigint
)
returns void
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.finance_settings;
  v_commission_coins bigint;
  v_net_coins bigint;
  v_gross_minor bigint;
  v_commission_minor bigint;
  v_net_minor bigint;
  v_status public.earnings_status;
  v_inserted integer;
begin
  if p_transaction_id is null or p_user_id is null
     or coalesce(p_gross_coins, 0) <= 0 then
    return;
  end if;

  select * into v_settings from public.finance_settings where id = 1;

  if v_settings.commission_rate_bps is null then
    -- Komisyon oranı tanımlı değil: para hesaplanamaz, brüt coin yazılır.
    v_status := 'pending_configuration';
  else
    v_commission_coins := (
      (p_gross_coins * v_settings.commission_rate_bps) + 5000
    ) / 10000;
    v_net_coins := p_gross_coins - v_commission_coins;

    if v_settings.usd_per_coin_micros is null then
      v_status := 'pending_configuration';
    else
      v_gross_minor := (
        (p_gross_coins * v_settings.usd_per_coin_micros) + 5000
      ) / 10000;
      v_commission_minor := (
        (v_gross_minor * v_settings.commission_rate_bps) + 5000
      ) / 10000;
      v_net_minor := v_gross_minor - v_commission_minor;
      v_status := 'pending';
    end if;
  end if;

  perform public.ensure_finance_accounts(p_user_id);

  insert into public.earnings_ledger (
    user_id, live_gift_transaction_id, entry_type,
    gross_coins, commission_coins, net_coins,
    commission_rate_bps, usd_per_coin_micros,
    gross_minor, commission_minor, net_minor, status
  )
  values (
    p_user_id, p_transaction_id, 'gift_earning', p_gross_coins::integer,
    v_commission_coins::integer, v_net_coins::integer,
    v_settings.commission_rate_bps, v_settings.usd_per_coin_micros,
    v_gross_minor, v_commission_minor, v_net_minor, v_status
  )
  on conflict (live_gift_transaction_id, user_id) do nothing;

  -- Çakışma = aynı ödül bu kişi için zaten yazılmış. Cüzdan ikinci kez
  -- kabarmasın diye satır sayısıyla karar verilir (FOUND değil).
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return;
  end if;

  if v_status = 'pending' then
    update public.earnings_wallets
    set
      pending_minor = pending_minor + coalesce(v_net_minor, 0),
      updated_at = now()
    where user_id = p_user_id;
  end if;
end;
$$;

revoke all on function public.accrue_live_gift_earning(uuid, uuid, bigint)
  from public, anon, authenticated;

-- Dikkat: imza genişledi. Eski dört argümanlı sürüm düşürülür ki PostgREST
-- `p_idempotency_key` tek başına gönderildiğinde hangi sürümü çağıracağını
-- şaşırmasın.
drop function if exists public.send_live_gift(uuid, text, integer, text);

create or replace function public.send_live_gift(
  p_live_id uuid,
  p_gift_id text,
  p_quantity integer default 1,
  p_recipient_host_id uuid default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_live public.live_rooms;
  v_gift public.gift_catalog;
  v_settings public.finance_settings;
  v_wallet public.coin_wallets;
  v_existing public.gift_transactions;
  v_tx public.gift_transactions;
  v_co public.live_cobroadcasts;
  v_qty integer := coalesce(p_quantity, 1);
  v_key text;
  v_total bigint;
  v_available bigint;
  v_bonus_used bigint := 0;
  v_purchased_used bigint := 0;
  v_sequence bigint;
  v_guest uuid;
  v_on_air uuid[];
  v_target uuid;
  v_host_share bigint;
  v_guest_share bigint := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_live_id is null then
    raise exception 'invalid_live';
  end if;
  if v_qty < 1 or v_qty > 10 then
    raise exception 'invalid_quantity';
  end if;
  if p_gift_id is null or btrim(p_gift_id) = '' then
    raise exception 'invalid_gift';
  end if;
  if p_recipient_host_id = v_uid then
    raise exception 'self_gift';
  end if;

  v_key := left(
    coalesce(nullif(btrim(p_idempotency_key), ''), gen_random_uuid()::text),
    120
  );

  select * into v_live from public.live_rooms where id = p_live_id for update;
  if not found then
    raise exception 'invalid_live';
  end if;
  if v_live.host_id = v_uid then
    raise exception 'self_gift';
  end if;

  select * into v_existing
  from public.gift_transactions
  where idempotency_key = v_key;

  if found then
    if v_existing.sender_id <> v_uid or v_existing.live_room_id <> p_live_id then
      raise exception 'idempotency_conflict';
    end if;
    return public.build_live_gift_event(v_existing.id);
  end if;

  if v_live.status <> 'live' then
    raise exception 'live_not_active';
  end if;

  if not public.live_host_is_eligible(v_live.host_id) then
    raise exception 'live_unavailable';
  end if;

  -- Ekranda kim var? Yerinde kapatma koşulduktan sonra yalnızca "aktif"
  -- ortak yayın bölüşüm doğurur; davet aşamasındaki konuk para almaz.
  perform public.settle_live_cobroadcast(v_live.cobroadcast_id);

  select * into v_co
  from public.live_cobroadcasts
  where live_room_id = p_live_id
    and status = 'active'
  order by started_at desc
  limit 1;

  v_on_air := array[v_live.host_id];

  if found then
    v_guest := v_co.guest_id;
    -- Konuk kendi ekranına hediye gönderemez; ödül diğer yüze gider.
    if v_guest = v_uid then
      v_guest := null;
    elsif not public.live_host_is_eligible(v_guest) then
      -- Konuk uygunluğunu yitirdiyse bölüşüm durur, tek yayıncıya yazılır.
      v_guest := null;
    else
      v_on_air := v_on_air || v_guest;
    end if;
  end if;

  -- Kullanıcının kartına dokunması hedefi daraltır: tek yüz, tam bedel.
  if p_recipient_host_id is not null then
    if not (p_recipient_host_id = any (v_on_air)) then
      raise exception 'invalid_recipient';
    end if;
    v_target := p_recipient_host_id;
  end if;

  if exists (
    select 1 from public.blocks b
    where exists (
      select 1 from unnest(v_on_air) on_air(id)
      where (b.blocker_id = on_air.id and b.blocked_id = v_uid)
         or (b.blocker_id = v_uid and b.blocked_id = on_air.id)
    )
  ) then
    raise exception 'blocked';
  end if;

  select * into v_gift
  from public.gift_catalog
  where id = p_gift_id and active;
  if not found then
    raise exception 'invalid_gift';
  end if;

  v_total := v_gift.coin_price::bigint * v_qty;

  perform public.ensure_finance_accounts(v_uid);
  select * into v_wallet
  from public.coin_wallets
  where user_id = v_uid
  for update;

  v_available := v_wallet.purchased_coins + v_wallet.bonus_coins;
  if v_available < v_total then
    raise exception 'insufficient_balance';
  end if;

  select * into v_settings from public.finance_settings where id = 1;

  if coalesce(v_settings.bonus_spend_first, true) then
    v_bonus_used := least(v_wallet.bonus_coins, v_total);
    v_purchased_used := v_total - v_bonus_used;
  else
    v_purchased_used := least(v_wallet.purchased_coins, v_total);
    v_bonus_used := v_total - v_purchased_used;
  end if;

  select coalesce(max(server_sequence), 0) + 1 into v_sequence
  from public.gift_transactions
  where live_room_id = p_live_id;

  begin
    insert into public.gift_transactions (
      live_room_id, sender_id, recipient_id, gift_id, quantity, unit_price,
      total_coins, bonus_coins_spent, purchased_coins_spent, rarity,
      duration_ms, animation_asset_key, server_sequence, idempotency_key
    )
    values (
      p_live_id, v_uid, coalesce(v_target, v_live.host_id), v_gift.id, v_qty,
      v_gift.coin_price, v_total::integer, v_bonus_used::integer,
      v_purchased_used::integer, v_gift.rarity, v_gift.duration_ms,
      v_gift.asset_key, v_sequence, v_key
    )
    returning * into v_tx;
  exception when unique_violation then
    select * into v_existing
    from public.gift_transactions
    where idempotency_key = v_key;

    if found and v_existing.sender_id = v_uid and v_existing.live_room_id = p_live_id then
      return public.build_live_gift_event(v_existing.id);
    end if;
    raise;
  end;

  if v_bonus_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, gift_transaction_id, idempotency_key
    )
    values (
      v_uid, 'gift_spend', 'bonus', -v_bonus_used,
      v_wallet.bonus_coins, v_wallet.bonus_coins - v_bonus_used,
      'completed', v_tx.id, 'live_gift:' || v_tx.id::text || ':bonus'
    );
  end if;

  if v_purchased_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, gift_transaction_id, idempotency_key
    )
    values (
      v_uid, 'gift_spend', 'purchased', -v_purchased_used,
      v_wallet.purchased_coins, v_wallet.purchased_coins - v_purchased_used,
      'completed', v_tx.id, 'live_gift:' || v_tx.id::text || ':purchased'
    );
  end if;

  update public.coin_wallets
  set
    purchased_coins = purchased_coins - v_purchased_used,
    bonus_coins = bonus_coins - v_bonus_used,
    spent_coins = spent_coins + v_total,
    updated_at = now()
  where user_id = v_uid;

  -- Yayın toplamı ve aktif PK skoru aynı işlemden beslenir.
  update public.live_rooms
  set gift_coins = gift_coins + v_total,
      gift_count = gift_count + 1
  where id = p_live_id;

  if v_live.pk_battle_id is not null then
    update public.live_pk_battles
    set score_a = case when room_a = p_live_id then score_a + v_total else score_a end,
        score_b = case when room_b = p_live_id then score_b + v_total else score_b end
    where id = v_live.pk_battle_id
      and status = 'active'
      and ends_at > now()
      and (room_a = p_live_id or room_b = p_live_id);
  end if;

  -- Bölüşüm: hedef seçildiyse tam bedel o yüze, seçilmediyse yarı yarıya.
  -- Tek sayı kalanı yayıncıya yazar ki iki tarafın toplamı bedeli aşmasın.
  if v_target is not null then
    if v_guest is not null and v_target = v_guest then
      v_guest_share := v_total;
      v_host_share := 0;
    else
      v_host_share := v_total;
    end if;
  elsif v_guest is not null then
    v_guest_share := v_total / 2;
    v_host_share := v_total - v_guest_share;
  else
    v_host_share := v_total;
  end if;

  -- Panel etiketi: ekrandaki iki yayıncının yayın içi ödül toplamları.
  if v_co.id is not null and v_co.status = 'active' then
    update public.live_cobroadcasts
    set coins_host = coins_host + coalesce(v_host_share, 0),
        coins_guest = coins_guest + coalesce(v_guest_share, 0)
    where id = v_co.id;
  end if;

  perform public.accrue_live_gift_earning(v_tx.id, v_live.host_id, coalesce(v_host_share, 0));

  if coalesce(v_guest_share, 0) > 0 then
    perform public.accrue_live_gift_earning(v_tx.id, v_guest, v_guest_share);
  end if;

  insert into public.live_gift_events (
    live_room_id, transaction_id, sender_id, server_sequence, payload
  )
  values (
    p_live_id, v_tx.id, v_uid, v_sequence,
    public.build_live_gift_event(v_tx.id)
  );

  return public.build_live_gift_event(v_tx.id);
end;
$$;

revoke all on function public.send_live_gift(uuid, text, integer, uuid, text)
  from public, anon;
grant execute on function public.send_live_gift(uuid, text, integer, uuid, text)
  to authenticated;

select pg_notify('pgrst', 'reload schema');

commit;
