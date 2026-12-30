-- ---------------------------------------------------------------------------
-- SIGO Canlı Yayın — RPC yüzeyi (2/2)
--
-- Altın kural: istemci yalnızca niyet bildirir. Yayının kimin olduğu,
-- izleyici sayısı, hediye fiyatı ve PK skoru sunucuda belirlenir. Yayın
-- odasına giriş yetkisi Worker'daki token imzasında da denetlenir.
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- Yardımcılar
-- ---------------------------------------------------------------------------

create or replace function public.live_display_name(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''),
    p.username,
    'SIGO'
  )
  from public.profiles p
  where p.id = p_user_id;
$$;

revoke all on function public.live_display_name(uuid) from public, anon;

-- Yayın açabilecek hesap: aktif, 18+, doğrulaması engellenmemiş.
create or replace function public.live_host_is_eligible(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles_private pp
    left join public.age_verifications av on av.user_id = pp.user_id
    where pp.user_id = p_user_id
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
  );
$$;

revoke all on function public.live_host_is_eligible(uuid) from public, anon;

-- İzleyici yoklama penceresi: bu süreden beri görünmeyen satır sayılmaz.
create or replace function public.live_presence_window()
returns interval
language sql
immutable
set search_path = public, pg_temp
as $$
  select interval '75 seconds';
$$;

create or replace function public.live_pk_invite_ttl()
returns interval
language sql
immutable
set search_path = public, pg_temp
as $$
  select interval '25 seconds';
$$;

create or replace function public.live_pk_duration()
returns interval
language sql
immutable
set search_path = public, pg_temp
as $$
  select interval '300 seconds';
$$;

-- Sayım tek yerde hesaplansın; join/heartbeat/leave aynı fonksiyonu çağırır.
create or replace function public.refresh_live_viewer_count(p_live_id uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  select count(*) into v_count
  from public.live_viewers
  where live_room_id = p_live_id
    and left_at is null
    and last_seen_at > now() - public.live_presence_window();

  update public.live_rooms
  set viewer_count = v_count,
      peak_viewers = greatest(peak_viewers, v_count)
  where id = p_live_id
    and (viewer_count <> v_count or peak_viewers < v_count);

  return v_count;
end;
$$;

revoke all on function public.refresh_live_viewer_count(uuid) from public, anon;

create or replace function public.build_live_host(p_user_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'id', p.id,
    'username', p.username,
    'display_name', public.live_display_name(p.id),
    'avatar_url', p.avatar_url,
    'country_code', p.country_code,
    'verified', coalesce(p.identity_verified, false)
  )
  from public.profiles p
  where p.id = p_user_id;
$$;

revoke all on function public.build_live_host(uuid) from public, anon;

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
    'status', lr.status,
    'started_at', lr.started_at,
    'ended_at', lr.ended_at,
    'end_reason', lr.end_reason,
    'viewer_count', lr.viewer_count,
    'peak_viewers', lr.peak_viewers,
    'gift_coins', lr.gift_coins,
    'gift_count', lr.gift_count,
    'pk_battle_id', lr.pk_battle_id,
    'is_host', lr.host_id = (select auth.uid())
  )
  from public.live_rooms lr
  where lr.id = p_live_id;
$$;

revoke all on function public.build_live_receipt(uuid) from public, anon;

-- ---------------------------------------------------------------------------
-- PK durumu
--
-- Süre dolmuş davet ve maçlar zamanlanmış iş olmadan, okuma yapan
-- istemcilerden birinde yerinde kapatılır (lazy settle). Böylece cron yokken
-- de skor tablosu donmuş kalmaz ve iki odanın bağı temizlenir.
-- ---------------------------------------------------------------------------

create or replace function public.build_live_pk_battle(p_battle_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'v', 1,
    'battle_id', b.id,
    'status', b.status,
    'initiated_by', b.initiated_by,
    'room_a', b.room_a,
    'room_b', b.room_b,
    'host_a', b.host_a,
    'host_a_name', public.live_display_name(b.host_a),
    'host_a_avatar', (select p.avatar_url from public.profiles p where p.id = b.host_a),
    'host_b', b.host_b,
    'host_b_name', public.live_display_name(b.host_b),
    'host_b_avatar', (select p.avatar_url from public.profiles p where p.id = b.host_b),
    'score_a', b.score_a,
    'score_b', b.score_b,
    'winner_host_id', b.winner_host_id,
    'end_reason', b.end_reason,
    'created_at', b.created_at,
    'expires_at', b.expires_at,
    'started_at', b.started_at,
    'ends_at', b.ends_at,
    'ended_at', b.ended_at
  )
  from public.live_pk_battles b
  where b.id = p_battle_id;
$$;

revoke all on function public.build_live_pk_battle(uuid) from public, anon;

create or replace function public.settle_live_pk_battle(p_battle_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_battle public.live_pk_battles;
begin
  select * into v_battle from public.live_pk_battles where id = p_battle_id for update;
  if not found then
    return;
  end if;

  if v_battle.status = 'invited' and v_battle.expires_at <= now() then
    update public.live_pk_battles
    set status = 'expired',
        end_reason = 'expired',
        decided_at = now(),
        expires_at = null
    where id = p_battle_id;
    update public.live_rooms
    set pk_battle_id = null
    where id = v_battle.room_a
      and pk_battle_id = p_battle_id;
    return;
  end if;

  if v_battle.status = 'active' and v_battle.ends_at <= now() then
    update public.live_pk_battles
    set status = 'ended',
        end_reason = 'completed',
        winner_host_id = case
          when score_a > score_b then host_a
          when score_b > score_a then host_b
          else null
        end,
        ended_at = now(),
        decided_at = now(),
        ends_at = null
    where id = p_battle_id;
    update public.live_rooms
    set pk_battle_id = null
    where pk_battle_id = p_battle_id;
  end if;
end;
$$;

revoke all on function public.settle_live_pk_battle(uuid) from public, anon;

-- Vadesi dolmuş tüm davet/maç satırlarını kapatır (list_lives kalp atışı).
create or replace function public.settle_live_pk_battles()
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
    select id
    from public.live_pk_battles
    where (status = 'invited' and expires_at <= now())
       or (status = 'active' and ends_at <= now())
    order by created_at
    limit 40
  loop
    perform public.settle_live_pk_battle(v_row.id);
  end loop;
end;
$$;

revoke all on function public.settle_live_pk_battles() from public, anon;

-- ---------------------------------------------------------------------------
-- Yayını aç / kapat
-- ---------------------------------------------------------------------------

create or replace function public.start_live(p_title text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_title text;
  v_live public.live_rooms;
  v_cooldown_until timestamptz;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if exists (select 1 from public.live_rooms where host_id = v_uid and status = 'live') then
    raise exception 'already_live';
  end if;

  if not public.live_host_is_eligible(v_uid) then
    raise exception 'live_unavailable';
  end if;

  -- Kapat-at spamını engelleyen kısa bekleme; tek tuşla açmayı bozmayacak kadar kısa.
  select max(ended_at) into v_cooldown_until
  from public.live_rooms
  where host_id = v_uid;
  if v_cooldown_until is not null
     and v_cooldown_until > now() - interval '10 seconds' then
    raise exception 'rate_limited';
  end if;

  v_title := left(nullif(btrim(coalesce(p_title, '')), ''), 60);
  if v_title is null then
    v_title := left(public.live_display_name(v_uid), 60);
  end if;
  if v_title is null or v_title = '' then
    v_title := 'SIGO';
  end if;

  insert into public.live_rooms (host_id, room_name, title)
  values (v_uid, 'sigo_live_' || replace(gen_random_uuid()::text, '-', ''), v_title)
  returning * into v_live;

  return public.build_live_receipt(v_live.id);
end;
$$;

revoke all on function public.start_live(text) from public, anon;
grant execute on function public.start_live(text) to authenticated;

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
      pk_battle_id = null
  where id = v_live.id;

  update public.live_viewers
  set left_at = now()
  where live_room_id = v_live.id
    and left_at is null;

  -- Yayın kapanırsa içindeki PK aynı anda biter.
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

  return public.build_live_receipt(v_live.id);
end;
$$;

revoke all on function public.end_live(uuid, text) from public, anon;
grant execute on function public.end_live(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Keşfet yüzeyi
-- ---------------------------------------------------------------------------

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

  perform public.settle_live_pk_battles();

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

  return jsonb_build_object(
    'v', 1,
    'live', public.build_live_receipt(p_live_id),
    'pk', case
      when v_live.pk_battle_id is null then null
      else public.build_live_pk_battle(v_live.pk_battle_id)
    end
  );
end;
$$;

revoke all on function public.get_live(uuid) from public, anon;
grant execute on function public.get_live(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- İzleyici yoklaması
-- ---------------------------------------------------------------------------

create or replace function public.join_live(p_live_id uuid)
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
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_live from public.live_rooms where id = p_live_id;
  if not found then
    raise exception 'live_not_found';
  end if;
  if v_live.status <> 'live' then
    raise exception 'live_not_active';
  end if;
  if v_live.host_id = v_uid then
    raise exception 'self_live';
  end if;

  if exists (
    select 1 from public.blocks b
    where (b.blocker_id = v_live.host_id and b.blocked_id = v_uid)
       or (b.blocker_id = v_uid and b.blocked_id = v_live.host_id)
  ) then
    raise exception 'blocked';
  end if;

  insert into public.live_viewers (live_room_id, user_id, last_seen_at)
  values (p_live_id, v_uid, now())
  on conflict (live_room_id, user_id)
  do update set last_seen_at = now(), left_at = null;

  v_count := public.refresh_live_viewer_count(p_live_id);

  return jsonb_build_object(
    'v', 1,
    'live_id', p_live_id,
    'room_name', v_live.room_name,
    'viewer_count', v_count
  );
end;
$$;

revoke all on function public.join_live(uuid) from public, anon;
grant execute on function public.join_live(uuid) to authenticated;

-- İzleyici ve yayıncı kalp atışı: izleyici yoklamayı tazeler, yayıncı
-- sayımı ve PK durumunu yerinde günceller.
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
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_live from public.live_rooms where id = p_live_id;
  if not found then
    raise exception 'live_not_found';
  end if;

  if v_live.status <> 'live' then
    return jsonb_build_object('v', 1, 'status', v_live.status, 'viewer_count', 0);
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

  return jsonb_build_object(
    'v', 1,
    'status', 'live',
    'viewer_count', v_count,
    'pk', case
      when v_live.pk_battle_id is null then null
      else public.build_live_pk_battle(v_live.pk_battle_id)
    end
  );
end;
$$;

revoke all on function public.heartbeat_live(uuid) from public, anon;
grant execute on function public.heartbeat_live(uuid) to authenticated;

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
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  update public.live_viewers
  set left_at = now(), last_seen_at = now()
  where live_room_id = p_live_id
    and user_id = v_uid
    and left_at is null;

  v_count := public.refresh_live_viewer_count(p_live_id);

  return jsonb_build_object('v', 1, 'live_id', p_live_id, 'viewer_count', v_count);
end;
$$;

revoke all on function public.leave_live(uuid) from public, anon;
grant execute on function public.leave_live(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Hediye
-- ---------------------------------------------------------------------------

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
    'server_sequence', g.server_sequence
  )
  from public.gift_transactions g
  join public.gift_catalog gc on gc.id = g.gift_id
  join public.live_rooms lr on lr.id = g.live_room_id
  where g.id = p_transaction_id;
$$;

revoke all on function public.build_live_gift_event(uuid) from public, anon;

-- Yayıncının odasına hediye. Çağrı hediyesiyle aynı mali kurallar: fiyat
-- kataloğu, bakiye ve coin türü dağılımı sunucuda belirlenir; aynı
-- idempotency anahtarı ikinci kez coin düşürmez.
create or replace function public.send_live_gift(
  p_live_id uuid,
  p_gift_id text,
  p_quantity integer default 1,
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
  v_qty integer := coalesce(p_quantity, 1);
  v_key text;
  v_total bigint;
  v_available bigint;
  v_bonus_used bigint := 0;
  v_purchased_used bigint := 0;
  v_sequence bigint;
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

  if exists (
    select 1 from public.blocks b
    where (b.blocker_id = v_live.host_id and b.blocked_id = v_uid)
       or (b.blocker_id = v_uid and b.blocked_id = v_live.host_id)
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
      p_live_id, v_uid, v_live.host_id, v_gift.id, v_qty, v_gift.coin_price,
      v_total::integer, v_bonus_used::integer, v_purchased_used::integer,
      v_gift.rarity, v_gift.duration_ms, v_gift.asset_key, v_sequence, v_key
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

revoke all on function public.send_live_gift(uuid, text, integer, text)
  from public, anon;
grant execute on function public.send_live_gift(uuid, text, integer, text)
  to authenticated, service_role;

-- Yeniden bağlanmada kaçırılan hediyeler: tek istekte taze pencere.
create or replace function public.get_live_gift_events(
  p_live_id uuid,
  p_after_sequence bigint default 0,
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
  v_limit integer;
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if not exists (
    select 1 from public.live_rooms
    where id = p_live_id
      and (status = 'live' or host_id = v_uid)
  ) then
    raise exception 'forbidden';
  end if;

  v_limit := greatest(1, least(coalesce(p_limit, 30), 60));

  select coalesce(
           jsonb_agg(e.payload order by e.server_sequence),
           '[]'::jsonb
         )
  into v_result
  from (
    select payload, server_sequence
    from public.live_gift_events
    where live_room_id = p_live_id
      and server_sequence > greatest(coalesce(p_after_sequence, 0), 0)
    order by server_sequence
    limit v_limit
  ) e;

  return v_result;
end;
$$;

revoke all on function public.get_live_gift_events(uuid, bigint, integer)
  from public, anon;
grant execute on function public.get_live_gift_events(uuid, bigint, integer)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- PK: davet, yanıt, iptal, bitiş
-- ---------------------------------------------------------------------------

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

  -- Davet edilen de yayında olmalı: PK iki yayıncı arasındadır.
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

create or replace function public.respond_live_pk(
  p_battle_id uuid,
  p_accept boolean
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_battle public.live_pk_battles;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_battle from public.live_pk_battles where id = p_battle_id for update;
  if not found then
    raise exception 'pk_not_found';
  end if;
  if v_battle.host_b <> v_uid then
    raise exception 'forbidden';
  end if;
  if v_battle.status <> 'invited' then
    return public.build_live_pk_battle(p_battle_id);
  end if;

  if coalesce(p_accept, false) then
    -- İki oda da hâlâ yayında olmalı.
    if not exists (
      select 1 from public.live_rooms
      where (id = v_battle.room_a or id = v_battle.room_b)
        and status = 'live'
      having count(*) = 2
    ) then
      update public.live_pk_battles
      set status = 'expired', end_reason = 'room_closed', decided_at = now(), expires_at = null
      where id = p_battle_id;
      update public.live_rooms set pk_battle_id = null where pk_battle_id = p_battle_id;
      raise exception 'pk_expired';
    end if;

    update public.live_pk_battles
    set status = 'active',
        started_at = now(),
        ends_at = now() + public.live_pk_duration(),
        expires_at = null
    where id = p_battle_id;

    update public.live_rooms
    set pk_battle_id = p_battle_id
    where id in (v_battle.room_a, v_battle.room_b);
  else
    update public.live_pk_battles
    set status = 'declined',
        end_reason = 'declined',
        decided_at = now(),
        expires_at = null
    where id = p_battle_id;

    update public.live_rooms
    set pk_battle_id = null
    where id = v_battle.room_a
      and pk_battle_id = p_battle_id;
  end if;

  return public.build_live_pk_battle(p_battle_id);
end;
$$;

revoke all on function public.respond_live_pk(uuid, boolean) from public, anon;
grant execute on function public.respond_live_pk(uuid, boolean) to authenticated;

-- Bekleyen daveti yalnızca davet sahibi geri çekebilir.
create or replace function public.cancel_live_pk(p_battle_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_battle public.live_pk_battles;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_battle from public.live_pk_battles where id = p_battle_id for update;
  if not found then
    raise exception 'pk_not_found';
  end if;
  if v_battle.initiated_by <> v_uid then
    raise exception 'forbidden';
  end if;
  if v_battle.status = 'invited' then
    update public.live_pk_battles
    set status = 'cancelled', end_reason = 'cancelled', decided_at = now(), expires_at = null
    where id = p_battle_id;
  end if;

  update public.live_rooms
  set pk_battle_id = null
  where id = v_battle.room_a
    and pk_battle_id = p_battle_id;

  return public.build_live_pk_battle(p_battle_id);
end;
$$;

revoke all on function public.cancel_live_pk(uuid) from public, anon;
grant execute on function public.cancel_live_pk(uuid) to authenticated;

-- Maçı iki yayıncı da erken bitirebilir; skor kazananı belirler.
create or replace function public.end_live_pk(p_battle_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_battle public.live_pk_battles;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_battle from public.live_pk_battles where id = p_battle_id for update;
  if not found then
    raise exception 'pk_not_found';
  end if;
  if v_battle.host_a <> v_uid and v_battle.host_b <> v_uid then
    raise exception 'forbidden';
  end if;

  if v_battle.status = 'active' then
    update public.live_pk_battles
    set status = 'ended',
        end_reason = 'completed',
        winner_host_id = case
          when score_a > score_b then host_a
          when score_b > score_a then host_b
          else null
        end,
        ended_at = now(),
        decided_at = now(),
        ends_at = null
    where id = p_battle_id;
  elsif v_battle.status = 'invited' then
    update public.live_pk_battles
    set status = 'cancelled', end_reason = 'cancelled', decided_at = now(), expires_at = null
    where id = p_battle_id;
  end if;

  update public.live_rooms
  set pk_battle_id = null
  where pk_battle_id = p_battle_id;

  return public.build_live_pk_battle(p_battle_id);
end;
$$;

revoke all on function public.end_live_pk(uuid) from public, anon;
grant execute on function public.end_live_pk(uuid) to authenticated;

-- Yayıncının PK davetleri: ekranda kart olarak gösterilir.
create or replace function public.list_live_pk_invites()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_result jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select coalesce(jsonb_agg(public.build_live_pk_battle(b.id)), '[]'::jsonb)
  into v_result
  from (
    select id
    from public.live_pk_battles
    where host_b = v_uid
      and status = 'invited'
      and expires_at > now()
    order by created_at desc
    limit 5
  ) b;

  return jsonb_build_object('v', 1, 'items', v_result);
end;
$$;

revoke all on function public.list_live_pk_invites() from public, anon;
grant execute on function public.list_live_pk_invites() to authenticated;

-- "Ben yayındayım mı?" — uygulama açılışında ve yeniden bağlanmada tek soru.
create or replace function public.get_my_live()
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

  select * into v_live from public.live_rooms
  where host_id = v_uid and status = 'live'
  order by started_at desc
  limit 1;

  if not found then
    return jsonb_build_object('v', 1, 'live', null);
  end if;

  return jsonb_build_object('v', 1, 'live', public.build_live_receipt(v_live.id));
end;
$$;

revoke all on function public.get_my_live() from public, anon;
grant execute on function public.get_my_live() to authenticated;

select pg_notify('pgrst', 'reload schema');

commit;
