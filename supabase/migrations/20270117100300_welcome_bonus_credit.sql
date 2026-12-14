-- Hoş geldin hediyesi: yeni kayıt olan kullanıcıya 60 bonus coin.
--
-- * Hediye, auth.users insert tetikleyicisiyle bir kez yazılır; mevcut
--   hesaplara geriye dönük uygulanmaz.
-- * Cüzdanda bonus bakiyesine, coin defterinde 'welcome_bonus' hareketi
--   olarak düşer. Defter kaydı bir referans tablosu kullanmadığı için
--   coin_ledger_relation kısıtına istisna eklenir.
-- * İşlem anahtarı ve ON CONFLICT sayesinde çift yazım olmaz.
-- * Hediye hatası kayıt işlemini asla geri almaz.

begin;

alter table public.coin_ledger drop constraint coin_ledger_relation;
alter table public.coin_ledger add constraint coin_ledger_relation check (
  payment_id is not null
  or call_charge_id is not null
  or task_reward_id is not null
  or frame_id is not null
  or gift_transaction_id is not null
  or referral_reward_id is not null
  or entry_type = 'admin_adjustment'
  or entry_type = 'frame_purchase'
  or entry_type = 'star_reward'
  or entry_type = 'identity_reward'
  or entry_type = 'welcome_bonus'
);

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

create or replace function public.handle_new_user_welcome_bonus()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.credit_welcome_bonus(new.id);
  return new;
exception when others then
  -- Hediye kaydı kayıt akışını engellemez.
  raise warning 'welcome bonus failed for %: %', new.id, sqlerrm;
  return new;
end;
$$;

revoke all on function public.handle_new_user_welcome_bonus() from public;

drop trigger if exists on_auth_user_welcome_bonus on auth.users;
create trigger on_auth_user_welcome_bonus
after insert on auth.users
for each row execute function public.handle_new_user_welcome_bonus();

commit;
