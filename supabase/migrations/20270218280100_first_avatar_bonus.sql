-- İlk profil fotoğrafı ödülü: ilk fotoğrafını yükleyene 25 bonus coin.
--
-- * Admin panelindeki Özellik Kontrolü'nden (rewards.first_avatar) açılıp kapatılabilir.
-- * Ödül yalnızca kullanıcının profilinde gerçekten bir avatar_url varken verilir.
-- * Kullanıcı başına tek seferliktir; idempotency_key + danışma kilidi çift yazımı engeller.
-- * Cüzdanda bonus bakiyesine, coin defterinde 'avatar_bonus' hareketi olarak düşer.

begin;

insert into public.feature_controls (feature_key, enabled)
values ('rewards.first_avatar', true)
on conflict (feature_key) do nothing;

alter table public.coin_ledger drop constraint if exists coin_ledger_relation;
alter table public.coin_ledger add constraint coin_ledger_relation check (
  payment_id is not null
  or call_charge_id is not null
  or task_reward_id is not null
  or task_earn_reward_id is not null
  or frame_id is not null
  or gift_transaction_id is not null
  or referral_reward_id is not null
  or private_photo_id is not null
  or call_voice_unlock_id is not null
  or entry_type = 'admin_adjustment'
  or entry_type = 'frame_purchase'
  or entry_type = 'star_reward'
  or entry_type = 'identity_reward'
  or entry_type = 'welcome_bonus'
  or entry_type = 'avatar_bonus'
);

create or replace function public.claim_first_avatar_bonus()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_amount constant bigint := 25;
  v_uid uuid := (select auth.uid());
  v_key text;
  v_wallet public.coin_wallets;
  v_has_avatar boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select coalesce(char_length(btrim(p.avatar_url)), 0) > 0
    into v_has_avatar
  from public.profiles p
  where p.id = v_uid;

  if not coalesce(v_has_avatar, false) then
    return jsonb_build_object('claimed', false, 'reason', 'avatar_required', 'amount', 0);
  end if;

  if not exists (
    select 1
    from public.feature_controls
    where feature_key = 'rewards.first_avatar'
      and enabled = true
  ) then
    return jsonb_build_object('claimed', false, 'reason', 'disabled', 'amount', 0);
  end if;

  v_key := 'first_avatar_bonus:' || v_uid::text;

  perform pg_advisory_xact_lock(hashtextextended('first_avatar_bonus:' || v_uid::text, 0));

  if exists (select 1 from public.coin_ledger where idempotency_key = v_key) then
    select * into v_wallet from public.coin_wallets where user_id = v_uid;
    return jsonb_build_object(
      'claimed', false,
      'reason', 'already_claimed',
      'amount', 0,
      'balance', coalesce(v_wallet.total_coins, 0)
    );
  end if;

  perform public.ensure_finance_accounts(v_uid);

  select * into v_wallet
  from public.coin_wallets
  where user_id = v_uid
  for update;

  if not found then
    return jsonb_build_object('claimed', false, 'reason', 'wallet_missing', 'amount', 0);
  end if;

  insert into public.coin_ledger (
    user_id, entry_type, coin_kind, delta, balance_before, balance_after,
    status, idempotency_key
  )
  values (
    v_uid, 'avatar_bonus', 'bonus', v_amount,
    v_wallet.bonus_coins, v_wallet.bonus_coins + v_amount,
    'completed', v_key
  )
  on conflict (idempotency_key) do nothing;

  if not found then
    return jsonb_build_object('claimed', false, 'reason', 'already_claimed', 'amount', 0);
  end if;

  update public.coin_wallets
  set bonus_coins = bonus_coins + v_amount,
      updated_at = now()
  where user_id = v_uid
  returning * into v_wallet;

  return jsonb_build_object(
    'claimed', true,
    'amount', v_amount,
    'balance', v_wallet.total_coins
  );
end;
$$;

revoke all on function public.claim_first_avatar_bonus() from public, anon;
grant execute on function public.claim_first_avatar_bonus() to authenticated;

commit;
