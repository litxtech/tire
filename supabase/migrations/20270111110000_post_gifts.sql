-- ---------------------------------------------------------------------------
-- SIGO Original Gifts — gönderi (post) hediyeleme
--
-- Çağrı hediyeleri çağrıya bağlıdır; gönderi hediyesi aynı mali tabloyu
-- kullanır ama hedefi gönderidir. Fiyat, alıcı ve bakiye sunucuda belirlenir.
-- Gönderi silindiğinde finansal kayıt korunmalıdır: `post_id` bilinçli olarak
-- foreign key DEĞİLDİR, aksi halde gönderi silme ya finansal satırı siler
-- (immutability tetikleyicisi reddeder) ya da silmeyi tümden engeller.
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- Çağrısız (gönderi) hediye işlemleri
-- ---------------------------------------------------------------------------

alter table public.gift_transactions
  alter column call_id drop not null;

alter table public.gift_transactions
  add column if not exists post_id uuid;

alter table public.gift_transactions
  drop constraint if exists gift_transactions_target_check;

alter table public.gift_transactions
  add constraint gift_transactions_target_check
  check ((call_id is not null)::int + (post_id is not null)::int = 1);

create unique index if not exists gift_transactions_post_sequence_idx
  on public.gift_transactions (post_id, server_sequence)
  where post_id is not null;

create index if not exists gift_transactions_post_created_idx
  on public.gift_transactions (post_id, created_at desc)
  where post_id is not null;

-- ---------------------------------------------------------------------------
-- Bildirim türü
-- ---------------------------------------------------------------------------

alter table public.notifications
  drop constraint if exists notifications_kind_check;

alter table public.notifications
  add constraint notifications_kind_check check (kind in (
    'like', 'comment', 'friend_request', 'friend_accept',
    'message', 'missed_call', 'task', 'finance', 'system',
    'profile_view', 'gift'
  ));

-- ---------------------------------------------------------------------------
-- Olay gövdesi (gönderi)
-- ---------------------------------------------------------------------------

create or replace function public.build_post_gift_receipt(p_transaction_id uuid)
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
    'call_id', null,
    'room_id', null,
    'post_id', g.post_id,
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

revoke all on function public.build_post_gift_receipt(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Gönderim
-- ---------------------------------------------------------------------------

create or replace function public.send_post_gift(
  p_post_id uuid,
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
  v_post public.feed_posts;
  v_gift public.gift_catalog;
  v_settings public.finance_settings;
  v_wallet public.coin_wallets;
  v_existing public.gift_transactions;
  v_tx public.gift_transactions;
  v_qty integer := coalesce(p_quantity, 1);
  v_key text;
  v_owner uuid;
  v_total bigint;
  v_available bigint;
  v_bonus_used bigint := 0;
  v_purchased_used bigint := 0;
  v_sequence bigint;
  v_preview text;
  v_media_kind text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_post_id is null then
    raise exception 'invalid_post';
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

  -- Gönderi satırı kilidi: aynı gönderide eşzamanlı sıra üretimi ve
  -- idempotent yeniden denemeler tek sıraya girer.
  select * into v_post from public.feed_posts where id = p_post_id for update;
  if not found or v_post.status <> 'visible' or v_post.removed_at is not null then
    raise exception 'invalid_post';
  end if;

  v_owner := v_post.user_id;
  if v_uid = v_owner then
    raise exception 'forbidden';
  end if;
  if public.feed_blocked(v_owner, v_uid) then
    raise exception 'forbidden';
  end if;

  -- Yeniden deneme: aynı anahtar aynı gönderimi döndürür.
  select * into v_existing
  from public.gift_transactions
  where idempotency_key = v_key;

  if found then
    if v_existing.sender_id <> v_uid or v_existing.post_id <> p_post_id then
      raise exception 'idempotency_conflict';
    end if;
    return public.build_post_gift_receipt(v_existing.id);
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
  where post_id = p_post_id;

  begin
    insert into public.gift_transactions (
      call_id, post_id, sender_id, recipient_id, gift_id, quantity, unit_price,
      total_coins, bonus_coins_spent, purchased_coins_spent, rarity,
      duration_ms, animation_asset_key, server_sequence, idempotency_key
    )
    values (
      null, p_post_id, v_uid, v_owner, v_gift.id, v_qty, v_gift.coin_price,
      v_total::integer, v_bonus_used::integer, v_purchased_used::integer,
      v_gift.rarity, v_gift.duration_ms, v_gift.asset_key, v_sequence, v_key
    )
    returning * into v_tx;
  exception when unique_violation then
    select * into v_existing
    from public.gift_transactions
    where idempotency_key = v_key;

    if found and v_existing.sender_id = v_uid and v_existing.post_id = p_post_id then
      return public.build_post_gift_receipt(v_existing.id);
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

  -- Alıcıya uygulama içi bildirim (itme kanalı bu türü şimdilik atlar).
  if public.notifications_enabled(v_owner, 'gift') then
    select coalesce(m.thumb_url, m.url), m.kind::text
      into v_preview, v_media_kind
    from public.feed_media m
    where m.post_id = p_post_id
    order by m.position
    limit 1;

    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, group_key, preview_url, data
    )
    values (
      v_owner, 'gift', v_uid, 'post', p_post_id,
      'gift:' || v_tx.id::text, v_preview,
      jsonb_build_object(
        'post_id', p_post_id,
        'transaction_id', v_tx.id,
        'gift_id', v_gift.id,
        'gift_name_tr', v_gift.name_tr,
        'gift_name_en', v_gift.name_en,
        'quantity', v_qty,
        'total_coins', v_total::integer,
        'media_kind', v_media_kind
      )
    );
  end if;

  return public.build_post_gift_receipt(v_tx.id);
end;
$$;

revoke all on function public.send_post_gift(uuid, text, integer, text) from public, anon;
grant execute on function public.send_post_gift(uuid, text, integer, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Okuma: alıcı, gönderisine gelen hediyeleri görebilir
-- ---------------------------------------------------------------------------

create or replace function public.get_post_gift_events(
  p_post_id uuid,
  p_after_sequence bigint default 0,
  p_limit integer default 20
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

  v_limit := greatest(1, least(coalesce(p_limit, 20), 50));

  select coalesce(
           jsonb_agg(public.build_post_gift_receipt(t.id) order by t.server_sequence),
           '[]'::jsonb
         )
  into v_result
  from (
    select id, server_sequence
    from public.gift_transactions
    where post_id = p_post_id
      and (sender_id = v_uid or recipient_id = v_uid)
      and server_sequence > greatest(coalesce(p_after_sequence, 0), 0)
    order by server_sequence
    limit v_limit
  ) t;

  return v_result;
end;
$$;

revoke all on function public.get_post_gift_events(uuid, bigint, integer) from public, anon;
grant execute on function public.get_post_gift_events(uuid, bigint, integer) to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
