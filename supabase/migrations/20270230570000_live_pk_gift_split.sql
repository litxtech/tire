-- =============================================================================
-- 20270230570000_live_pk_gift_split.sql
--
-- PK sürerken hediye iki yayıncı arasında paylaşılabilir:
--   * hedef seçilmezse bedel iki yüz arasında yarı yarıya bölünür (tek sayı
--     kalan yerel yayıncıya yazılır), hedef seçilirse tamamı o yüze gider,
--   * PK skoru her yüze düşen pay kadar artar (rakip yüzün puanı da işler),
--   * kazanç defteri her yüz için ayrı satır alır,
--   * aynı olay rakip odanın akışına da ayna satırı olarak yazılır; böylece
--     iki pencerenin izleyicileri aynı hediyeyi ve komboyu aynı anda görür.
--
-- Ayna satırı aynı `transaction_id` ile ikinci odada durduğu için tek sütunlu
-- benzersizlik kaldırılıp (transaction_id, live_room_id) çiftine geçilir.
-- PK yokken ortak yayın davranışı (konuk yüz, coins_host/coins_guest) aynen
-- korunur.
-- =============================================================================

begin;

alter table public.live_gift_events
  drop constraint if exists live_gift_events_transaction_id_key;
alter table public.live_gift_events
  drop constraint if exists live_gift_events_transaction_room_key;
alter table public.live_gift_events
  add constraint live_gift_events_transaction_room_key unique (transaction_id, live_room_id);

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
  v_pk public.live_pk_battles;
  v_pk_active boolean := false;
  v_qty integer := coalesce(p_quantity, 1);
  v_key text;
  v_total bigint;
  v_available bigint;
  v_bonus_used bigint := 0;
  v_purchased_used bigint := 0;
  v_sequence bigint;
  v_partner_sequence bigint;
  -- Ekrandaki ikinci yüz: ortak yayında konuk, PK'da rakip yayıncı.
  v_partner uuid;
  v_rival uuid;
  v_rival_room uuid;
  v_on_air uuid[];
  v_target uuid;
  v_host_share bigint := 0;
  v_partner_share bigint := 0;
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
  -- ortak yayın ya da etkin PK ikinci bir yüz doğurur; davet aşamasındaki
  -- konuk/rakip para almaz.
  perform public.settle_live_cobroadcast(v_live.cobroadcast_id);
  perform public.settle_live_pk_battle(v_live.pk_battle_id);

  -- PK satırı kilitlenir: aynı maçta iki odadan eşzamanlı hediyeler ayna
  -- sırası ve skor toplamı için tek sıraya girer.
  if v_live.pk_battle_id is not null then
    select * into v_pk
    from public.live_pk_battles
    where id = v_live.pk_battle_id
    for update;

    if found
       and v_pk.status = 'active'
       and v_pk.ends_at is not null
       and v_pk.ends_at > now()
       and (v_pk.room_a = p_live_id or v_pk.room_b = p_live_id) then
      v_pk_active := true;
      v_rival := case when v_pk.room_a = p_live_id then v_pk.host_b else v_pk.host_a end;
      v_rival_room := case when v_pk.room_a = p_live_id then v_pk.room_b else v_pk.room_a end;
    end if;
  end if;

  v_on_air := array[v_live.host_id];

  if v_pk_active then
    -- Rakip kendi ekranına hediye gönderemez; uygunluğunu ya da yayınını
    -- yitirdiyse bölüşüm durur, ödül yerel yayıncıya yazılır.
    if v_rival is not null
       and v_rival <> v_uid
       and v_rival <> v_live.host_id
       and v_rival_room is not null
       and public.live_host_is_eligible(v_rival)
       and exists (
         select 1 from public.live_rooms r
         where r.id = v_rival_room
           and r.status = 'live'
           and r.host_id = v_rival
       ) then
      v_partner := v_rival;
      v_on_air := v_on_air || v_partner;
    end if;
  else
    select * into v_co
    from public.live_cobroadcasts
    where live_room_id = p_live_id
      and status = 'active'
    order by started_at desc
    limit 1;

    if found then
      if v_co.guest_id = v_uid then
        -- Konuk kendi ekranına hediye gönderemez; ödül diğer yüze gider.
        null;
      elsif not public.live_host_is_eligible(v_co.guest_id) then
        -- Konuk uygunluğunu yitirdiyse bölüşüm durur, tek yayıncıya yazılır.
        null;
      else
        v_partner := v_co.guest_id;
        v_on_air := v_on_air || v_partner;
      end if;
    end if;
  end if;

  -- Kullanıcının kartına dokunması hedefi daraltır: tek yüz, tam bedel.
  if p_recipient_host_id is not null then
    if not (p_recipient_host_id = any (v_on_air)) then
      raise exception 'invalid_recipient';
    end if;
    v_target := p_recipient_host_id;
  end if;

  -- Engel denetimi yalnızca gerçekten ödül alacak yüzlere bakar: hedef
  -- seçildiyse o yüz, bölüşümdeyse ekrandaki tüm yüzler.
  if exists (
    select 1 from public.blocks b
    where exists (
      select 1 from unnest(
        case when v_target is not null then array[v_target] else v_on_air end
      ) as on_air(id)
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

  -- Sıra iki tablonun ortak maksimumundan gelir: PK aynası ikinci odada
  -- live_gift_events sırasını ilerletmiş olabilir; çakışma olmasın.
  select greatest(
           coalesce((
             select max(server_sequence) from public.gift_transactions
             where live_room_id = p_live_id
           ), 0),
           coalesce((
             select max(server_sequence) from public.live_gift_events
             where live_room_id = p_live_id
           ), 0)
         ) + 1
  into v_sequence;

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

  -- Bölüşüm: hedef seçildiyse tam bedel o yüze, seçilmediyse iki yüz arasında
  -- yarı yarıya. Tek sayı kalanı yerel yayıncıya yazılır ki iki tarafın
  -- toplamı bedeli aşmasın.
  if v_target is not null then
    if v_partner is not null and v_target = v_partner then
      v_partner_share := v_total;
      v_host_share := 0;
    else
      v_host_share := v_total;
      v_partner_share := 0;
    end if;
  elsif v_partner is not null then
    v_partner_share := v_total / 2;
    v_host_share := v_total - v_partner_share;
  else
    v_host_share := v_total;
    v_partner_share := 0;
  end if;

  -- Yayın toplamları: kendi oda tam bedeli, PK eşi kendi payını görür.
  update public.live_rooms
  set gift_coins = gift_coins + v_total,
      gift_count = gift_count + 1
  where id = p_live_id;

  if v_pk_active and v_rival_room is not null and v_rival_room <> p_live_id then
    update public.live_rooms
    set gift_coins = gift_coins + v_partner_share,
        gift_count = gift_count + 1
    where id = v_rival_room;
  end if;

  -- Aktif PK skoru: her yüze kendi payı yazılır; rakip odadan gelen hediye
  -- de aynı maç satırını büyüttüğü için iki pencere aynı skoru görür.
  if v_pk_active and v_pk.id is not null then
    update public.live_pk_battles
    set
      score_a = score_a + case when room_a = p_live_id then v_host_share else v_partner_share end,
      score_b = score_b + case when room_b = p_live_id then v_host_share else v_partner_share end
    where id = v_pk.id
      and status = 'active'
      and ends_at > now();
  end if;

  -- Panel etiketi: ortak yayındaki iki yayıncının yayın içi ödül toplamları.
  if v_co.id is not null and v_co.status = 'active' then
    update public.live_cobroadcasts
    set coins_host = coins_host + coalesce(v_host_share, 0),
        coins_guest = coins_guest + coalesce(v_partner_share, 0)
    where id = v_co.id;
  end if;

  perform public.accrue_live_gift_earning(v_tx.id, v_live.host_id, coalesce(v_host_share, 0));

  if coalesce(v_partner_share, 0) > 0 and v_partner is not null then
    perform public.accrue_live_gift_earning(v_tx.id, v_partner, v_partner_share);
  end if;

  insert into public.live_gift_events (
    live_room_id, transaction_id, sender_id, server_sequence, payload
  )
  values (
    p_live_id, v_tx.id, v_uid, v_sequence,
    public.build_live_gift_event(v_tx.id)
  );

  -- PK aynası: aynı olay rakip odanın akışına da yazılır. Gövde gönderenin
  -- odasını (live_id) taşır; iki odanın istemcisi de olayı kabul eder.
  if v_pk_active and v_rival_room is not null and v_rival_room <> p_live_id then
    select greatest(
             coalesce((
               select max(server_sequence) from public.gift_transactions
               where live_room_id = v_rival_room
             ), 0),
             coalesce((
               select max(server_sequence) from public.live_gift_events
               where live_room_id = v_rival_room
             ), 0)
           ) + 1
    into v_partner_sequence;

    insert into public.live_gift_events (
      live_room_id, transaction_id, sender_id, server_sequence, payload
    )
    values (
      v_rival_room, v_tx.id, v_uid, v_partner_sequence,
      public.build_live_gift_event(v_tx.id)
    )
    on conflict (transaction_id, live_room_id) do nothing;
  end if;

  return public.build_live_gift_event(v_tx.id);
end;
$$;

revoke all on function public.send_live_gift(uuid, text, integer, uuid, text)
  from public, anon;
grant execute on function public.send_live_gift(uuid, text, integer, uuid, text)
  to authenticated;

notify pgrst, 'reload schema';

commit;
