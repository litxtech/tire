-- Hoş geldin bonusu (yeni kayıtlara 60 coin) artık varsayılan olarak kapalıdır
-- ve admin panelindeki Özellik Kontrolü ekranından
-- (rewards.welcome_bonus) açılıp kapatılabilir.

begin;

insert into public.feature_controls (feature_key, enabled)
values ('rewards.welcome_bonus', false)
on conflict (feature_key) do update
  set enabled = false,
      updated_at = now();

create or replace function public.credit_welcome_bonus(p_user_id uuid)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_amount constant bigint := 60;
  v_wallet public.coin_wallets;
  v_key text := 'welcome_bonus:' || p_user_id::text;
begin
  if p_user_id is null then
    return 0;
  end if;

  if not exists (
    select 1
    from public.feature_controls
    where feature_key = 'rewards.welcome_bonus'
      and enabled = true
  ) then
    return 0;
  end if;

  perform public.ensure_finance_accounts(p_user_id);

  select * into v_wallet
  from public.coin_wallets
  where user_id = p_user_id
  for update;

  if not found then
    return 0;
  end if;

  insert into public.coin_ledger (
    user_id, entry_type, coin_kind, delta, balance_before, balance_after,
    status, idempotency_key
  )
  values (
    p_user_id, 'welcome_bonus', 'bonus', v_amount,
    v_wallet.bonus_coins, v_wallet.bonus_coins + v_amount,
    'completed', v_key
  )
  on conflict (idempotency_key) do nothing;

  if found then
    update public.coin_wallets
    set bonus_coins = bonus_coins + v_amount,
        updated_at = now()
    where user_id = p_user_id;
    return v_amount;
  end if;

  return 0;
end;
$$;

revoke all on function public.credit_welcome_bonus(uuid)
  from public, anon, authenticated;

commit;
