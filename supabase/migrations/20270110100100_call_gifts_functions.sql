-- ---------------------------------------------------------------------------
-- SIGO Original Gifts — gönderim, doğrulama ve olay üretimi (2/2)
--
-- Altın kural: istemci yalnızca niyet bildirir (hediye + adet). Fiyat,
-- süre, alıcı ve bakiye sunucuda belirlenir. Başarılı RPC yanıtı aynı
-- zamanda LiveKit üzerinden yayınlanacak olayın doğrulanmış gövdesidir;
-- karşı taraf oynatmadan önce bu kaydı sunucudan teyit eder.
-- ---------------------------------------------------------------------------

begin;

-- Enum değeri önceki migration'da commit edildi; kısıt burada güncellenir.
alter table public.coin_ledger drop constraint coin_ledger_relation;
alter table public.coin_ledger add constraint coin_ledger_relation check (
  payment_id is not null
  or call_charge_id is not null
  or task_reward_id is not null
  or frame_id is not null
  or gift_transaction_id is not null
  or entry_type = 'admin_adjustment'
  or entry_type = 'frame_purchase'
  or entry_type = 'star_reward'
);

-- ---------------------------------------------------------------------------
-- Olay gövdesi
-- ---------------------------------------------------------------------------

create or replace function public.build_gift_event(p_transaction_id uuid)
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
    'call_id', g.call_id,
    'room_id', c.room_name,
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
  join public.calls c on c.id = g.call_id
  left join public.profiles sender on sender.id = g.sender_id
  left join public.profiles recipient on recipient.id = g.recipient_id
  where g.id = p_transaction_id;
$$;

revoke all on function public.build_gift_event(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Gönderim
-- ---------------------------------------------------------------------------

create or replace function public.send_call_gift(
  p_call_id uuid,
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
  v_call public.calls;
  v_gift public.gift_catalog;
  v_settings public.finance_settings;
  v_wallet public.coin_wallets;
  v_existing public.gift_transactions;
  v_tx public.gift_transactions;
  v_qty integer := coalesce(p_quantity, 1);
  v_key text;
  v_recipient uuid;
  v_total bigint;
  v_available bigint;
  v_bonus_used bigint := 0;
  v_purchased_used bigint := 0;
  v_sequence bigint;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_call_id is null then
    raise exception 'invalid_call';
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

  -- Çağrı satırı kilidi: aynı çağrıdaki eşzamanlı hediye/sıra üretimi
  -- ve idempotent yeniden denemeler tek sıraya girer.
  select * into v_call from public.calls where id = p_call_id for update;
  if not found then
    raise exception 'invalid_call';
  end if;
  if v_uid <> v_call.caller_id and v_uid <> v_call.callee_id then
    raise exception 'forbidden';
  end if;

  -- Yeniden deneme: aynı anahtar aynı gönderimi döndürür, ikinci kez
  -- coin düşmez. Çağrı bu arada bitmiş olsa bile yanıt başarılıdır.
  select * into v_existing
  from public.gift_transactions
  where idempotency_key = v_key;

  if found then
    if v_existing.sender_id <> v_uid or v_existing.call_id <> p_call_id then
      raise exception 'idempotency_conflict';
    end if;
    return public.build_gift_event(v_existing.id);
  end if;

  if v_call.status <> 'accepted' then
    raise exception 'call_not_active';
  end if;

  select * into v_gift
  from public.gift_catalog
  where id = p_gift_id and active;

  if not found then
    raise exception 'invalid_gift';
  end if;

  v_recipient := case
    when v_uid = v_call.caller_id then v_call.callee_id
    else v_call.caller_id
  end;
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
  where call_id = p_call_id;

  begin
    insert into public.gift_transactions (
      call_id, sender_id, recipient_id, gift_id, quantity, unit_price,
      total_coins, bonus_coins_spent, purchased_coins_spent, rarity,
      duration_ms, animation_asset_key, server_sequence, idempotency_key
    )
    values (
      p_call_id, v_uid, v_recipient, v_gift.id, v_qty, v_gift.coin_price,
      v_total::integer, v_bonus_used::integer, v_purchased_used::integer,
      v_gift.rarity, v_gift.duration_ms, v_gift.asset_key, v_sequence, v_key
    )
    returning * into v_tx;
  exception when unique_violation then
    -- Aynı anahtar eşzamanlı iki istekte geldiyse kazanan satır döner.
    select * into v_existing
    from public.gift_transactions
    where idempotency_key = v_key;

    if found and v_existing.sender_id = v_uid and v_existing.call_id = p_call_id then
      return public.build_gift_event(v_existing.id);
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

  return public.build_gift_event(v_tx.id);
end;
$$;

revoke all on function public.send_call_gift(uuid, text, integer, text) from public, anon;
grant execute on function public.send_call_gift(uuid, text, integer, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Senkron / doğrulama okuması
-- ---------------------------------------------------------------------------

create or replace function public.get_call_gift_events(
  p_call_id uuid,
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

  if not exists (
    select 1 from public.calls
    where id = p_call_id
      and (caller_id = v_uid or callee_id = v_uid)
  ) then
    raise exception 'forbidden';
  end if;

  v_limit := greatest(1, least(coalesce(p_limit, 20), 50));

  select coalesce(
           jsonb_agg(public.build_gift_event(t.id) order by t.server_sequence),
           '[]'::jsonb
         )
  into v_result
  from (
    select id, server_sequence
    from public.gift_transactions
    where call_id = p_call_id
      and server_sequence > greatest(coalesce(p_after_sequence, 0), 0)
    order by server_sequence
    limit v_limit
  ) t;

  return v_result;
end;
$$;

revoke all on function public.get_call_gift_events(uuid, bigint, integer) from public, anon;
grant execute on function public.get_call_gift_events(uuid, bigint, integer) to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
