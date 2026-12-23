-- ---------------------------------------------------------------------------
-- SIGO Original Gifts — profil hediyeleme
--
-- Çağrı ve gönderi hediyelerinin yanına üçüncü hedef gelir: doğrudan profil.
-- Profil hediyesinde `call_id` ve `post_id` birlikte NULL kalır; alıcı
-- `recipient_id` ile belirlenir. Hedef kısıtı böylece "en fazla bir hedef"
-- olur (çağrı, gönderi veya profil). Fiyat, alıcı, engel durumu ve bakiye
-- sunucuda doğrulanır; coin defteri, bildirim, yayın ve sıralama mevcut
-- akışlarla otomatik çalışır.
-- ---------------------------------------------------------------------------

begin;

-- 1) Hedef kısıtı: çağrı / gönderi / profil (ikisi birlikte olamaz) ---------

alter table public.gift_transactions
  drop constraint if exists gift_transactions_target_check;

alter table public.gift_transactions
  add constraint gift_transactions_target_check
  check ((call_id is not null)::int + (post_id is not null)::int <= 1);

create unique index if not exists gift_transactions_profile_sequence_idx
  on public.gift_transactions (recipient_id, server_sequence)
  where call_id is null and post_id is null;

create index if not exists gift_transactions_profile_created_idx
  on public.gift_transactions (recipient_id, created_at desc)
  where call_id is null and post_id is null;

-- 2) Profil hediyesi makbuzu -------------------------------------------------

create or replace function public.build_profile_gift_receipt(p_transaction_id uuid)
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
    'sender_display_name', coalesce(
      nullif(btrim(concat_ws(' ', sender.first_name, sender.last_name)), ''),
      sender.username,
      'SIGO'
    ),
    'recipient_id', g.recipient_id,
    'recipient_display_name', coalesce(
      nullif(btrim(concat_ws(' ', recipient.first_name, recipient.last_name)), ''),
      recipient.username,
      'SIGO'
    ),
    'profile_user_id', g.recipient_id,
    'call_id', null,
    'room_id', null,
    'post_id', null,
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
  left join public.profiles sender on sender.id = g.sender_id
  left join public.profiles recipient on recipient.id = g.recipient_id
  where g.id = p_transaction_id;
$$;

revoke all on function public.build_profile_gift_receipt(uuid) from public, anon, authenticated;

-- 3) Profil hediyesi gönderimi -------------------------------------------------

create or replace function public.send_profile_gift(
  p_recipient_id uuid,
  p_gift_id text,
  p_quantity integer default 1,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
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
  if p_recipient_id is null then
    raise exception 'invalid_recipient';
  end if;
  if v_qty < 1 or v_qty > 10 then
    raise exception 'invalid_quantity';
  end if;
  if p_gift_id is null or btrim(p_gift_id) = '' then
    raise exception 'invalid_gift';
  end if;
  if v_uid = p_recipient_id then
    raise exception 'forbidden';
  end if;

  v_key := left(
    coalesce(nullif(btrim(p_idempotency_key), ''), gen_random_uuid()::text),
    120
  );

  -- Yeniden deneme: aynı anahtar aynı profil hediyesini döndürür.
  select * into v_existing
  from public.gift_transactions
  where idempotency_key = v_key;

  if found then
    if v_existing.sender_id <> v_uid
       or v_existing.recipient_id <> p_recipient_id
       or v_existing.call_id is not null
       or v_existing.post_id is not null then
      raise exception 'idempotency_conflict';
    end if;
    return public.build_profile_gift_receipt(v_existing.id);
  end if;

  -- Alıcı bazlı sıra üretimi ve eşzamanlı istekler tek sıraya girer.
  perform pg_advisory_xact_lock(hashtextextended('profile_gift:' || p_recipient_id::text, 0));

  -- Kilit beklenirken aynı anahtarlı başka istek tamamlanmış olabilir.
  select * into v_existing
  from public.gift_transactions
  where idempotency_key = v_key;

  if found then
    if v_existing.sender_id <> v_uid
       or v_existing.recipient_id <> p_recipient_id
       or v_existing.call_id is not null
       or v_existing.post_id is not null then
      raise exception 'idempotency_conflict';
    end if;
    return public.build_profile_gift_receipt(v_existing.id);
  end if;

  if not exists (select 1 from public.profiles where id = p_recipient_id)
     or public.account_is_hidden(p_recipient_id) then
    raise exception 'invalid_recipient';
  end if;
  if public.feed_blocked(v_uid, p_recipient_id) then
    raise exception 'forbidden';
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

  if not found then
    raise exception 'insufficient_balance';
  end if;

  v_available := v_wallet.purchased_coins + v_wallet.bonus_coins;
  if v_available < v_total then
    raise exception 'insufficient_balance';
  end if;

  select * into v_settings from public.finance_settings where id = 1;

  if coalesce(v_settings.bonus_spend_first, true) then
    v_bonus_used := greatest(least(greatest(v_wallet.bonus_coins, 0), v_total), 0);
    v_purchased_used := v_total - v_bonus_used;
  else
    v_purchased_used := greatest(least(greatest(v_wallet.purchased_coins, 0), v_total), 0);
    v_bonus_used := v_total - v_purchased_used;
  end if;

  select coalesce(max(server_sequence), 0) + 1 into v_sequence
  from public.gift_transactions
  where recipient_id = p_recipient_id
    and call_id is null
    and post_id is null;

  begin
    insert into public.gift_transactions (
      call_id, post_id, sender_id, recipient_id, gift_id, quantity, unit_price,
      total_coins, bonus_coins_spent, purchased_coins_spent, rarity,
      duration_ms, animation_asset_key, server_sequence, idempotency_key
    )
    values (
      null, null, v_uid, p_recipient_id, v_gift.id, v_qty, v_gift.coin_price,
      v_total::integer, v_bonus_used::integer, v_purchased_used::integer,
      v_gift.rarity, v_gift.duration_ms, v_gift.asset_key, v_sequence, v_key
    )
    returning * into v_tx;
  exception when unique_violation then
    select * into v_existing
    from public.gift_transactions
    where idempotency_key = v_key;

    if found
       and v_existing.sender_id = v_uid
       and v_existing.recipient_id = p_recipient_id
       and v_existing.call_id is null
       and v_existing.post_id is null then
      return public.build_profile_gift_receipt(v_existing.id);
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
      'completed', v_tx.id, 'gift:' || v_tx.id::text || ':bonus'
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
      'completed', v_tx.id, 'gift:' || v_tx.id::text || ':purchased'
    );
  end if;

  update public.coin_wallets
  set
    purchased_coins = purchased_coins - v_purchased_used,
    bonus_coins = bonus_coins - v_bonus_used,
    spent_coins = spent_coins + v_total,
    updated_at = now()
  where user_id = v_uid;

  -- Alıcıya uygulama içi bildirim (hediye tercihi kapatılamaz; mevcut kural).
  if public.notifications_enabled(p_recipient_id, 'gift') then
    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, group_key, preview_url, data
    )
    values (
      p_recipient_id, 'gift', v_uid, 'profile', v_uid,
      'gift:' || v_tx.id::text, null,
      jsonb_build_object(
        'profile_gift', true,
        'recipient_id', p_recipient_id,
        'transaction_id', v_tx.id,
        'gift_id', v_gift.id,
        'gift_name_tr', v_gift.name_tr,
        'gift_name_en', v_gift.name_en,
        'quantity', v_qty,
        'total_coins', v_total::integer
      )
    );
  end if;

  return public.build_profile_gift_receipt(v_tx.id);
end;
$$;

revoke all on function public.send_profile_gift(uuid, text, integer, text) from public, anon;
grant execute on function public.send_profile_gift(uuid, text, integer, text) to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
