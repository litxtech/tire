-- Görüşme içi sesle yazma: mikrofon açma ücreti 10 → 20 coin.
-- Geçmiş call_voice_unlocks satırları değiştirilmez (immutable finansal kayıt;
-- 10 coin ödeyen kullanıcılar 10 olarak kalır). Kısıt hem eski hem yeni fiyatı
-- kabul eder, yeni açılışlar 20 coin yazar. İstemci tarafındaki rozet/uyarı
-- metinleri de CALL_VOICE_UNLOCK_COINS = 20 ile aynı fiyatı gösterir.
begin;

alter table public.call_voice_unlocks
  drop constraint if exists call_voice_unlocks_coins_check;

alter table public.call_voice_unlocks
  add constraint call_voice_unlocks_coins_check check (coins in (10, 20));

alter table public.call_voice_unlocks
  alter column coins set default 20;

CREATE OR REPLACE FUNCTION public.unlock_call_voice(p_call_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  c_cost constant integer := 20;
  v_uid uuid := (select auth.uid());
  v_call public.calls;
  v_unlock public.call_voice_unlocks;
  v_wallet public.coin_wallets;
  v_settings public.finance_settings;
  v_available bigint;
  v_bonus_used bigint := 0;
  v_purchased_used bigint := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_call_id is null then
    raise exception 'invalid_call';
  end if;

  -- Çağrı satırı kilidi: aynı görüşmedeki eşzamanlı açma istekleri ve
  -- hediye/faturalama işlemleri tek sıraya girer.
  select * into v_call from public.calls where id = p_call_id for update;
  if not found then
    raise exception 'invalid_call';
  end if;
  if v_uid <> v_call.caller_id and v_uid <> v_call.callee_id then
    raise exception 'forbidden';
  end if;

  -- Bu görüşmede zaten açıldıysa tekrar ücret düşülmez.
  select * into v_unlock
  from public.call_voice_unlocks
  where call_id = p_call_id and user_id = v_uid;
  if found then
    select * into v_wallet from public.coin_wallets where user_id = v_uid;
    return jsonb_build_object(
      'unlocked', true,
      'already_unlocked', true,
      'coins', v_unlock.coins,
      'unlock_id', v_unlock.id,
      'balance_total', coalesce(v_wallet.purchased_coins + v_wallet.bonus_coins, 0)
    );
  end if;

  if v_call.status <> 'accepted' then
    raise exception 'call_not_active';
  end if;

  perform public.ensure_finance_accounts(v_uid);
  select * into v_wallet
  from public.coin_wallets
  where user_id = v_uid
  for update;

  v_available := v_wallet.purchased_coins + v_wallet.bonus_coins;
  if v_available < c_cost then
    raise exception 'insufficient_balance';
  end if;

  select * into v_settings from public.finance_settings where id = 1;
  if coalesce(v_settings.bonus_spend_first, true) then
    v_bonus_used := greatest(least(greatest(v_wallet.bonus_coins, 0), c_cost), 0);
    v_purchased_used := c_cost - v_bonus_used;
  else
    v_purchased_used := greatest(least(greatest(v_wallet.purchased_coins, 0), c_cost), 0);
    v_bonus_used := c_cost - v_purchased_used;
  end if;

  insert into public.call_voice_unlocks (
    call_id, user_id, coins, bonus_coins_spent, purchased_coins_spent
  )
  values (
    p_call_id, v_uid, c_cost, v_bonus_used::integer, v_purchased_used::integer
  )
  returning * into v_unlock;

  if v_bonus_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, call_voice_unlock_id, idempotency_key
    )
    values (
      v_uid, 'call_voice_spend', 'bonus', -v_bonus_used,
      v_wallet.bonus_coins, v_wallet.bonus_coins - v_bonus_used,
      'completed', v_unlock.id, 'call_voice:' || v_unlock.id::text || ':bonus'
    );
  end if;

  if v_purchased_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, call_voice_unlock_id, idempotency_key
    )
    values (
      v_uid, 'call_voice_spend', 'purchased', -v_purchased_used,
      v_wallet.purchased_coins, v_wallet.purchased_coins - v_purchased_used,
      'completed', v_unlock.id, 'call_voice:' || v_unlock.id::text || ':purchased'
    );
  end if;

  update public.coin_wallets
  set
    purchased_coins = purchased_coins - v_purchased_used,
    bonus_coins = bonus_coins - v_bonus_used,
    spent_coins = spent_coins + c_cost,
    updated_at = now()
  where user_id = v_uid;

  return jsonb_build_object(
    'unlocked', true,
    'already_unlocked', false,
    'coins', c_cost,
    'unlock_id', v_unlock.id,
    'balance_total',
      (v_wallet.purchased_coins - v_purchased_used)
      + (v_wallet.bonus_coins - v_bonus_used)
  );
end;
$function$;

revoke all on function public.unlock_call_voice(uuid) from public, anon;
grant execute on function public.unlock_call_voice(uuid) to authenticated, service_role;

commit;
