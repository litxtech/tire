-- SIGO Görüşme İçi Sesle Yazma: mikrofon açma (görüşme başına 10 coin).
--
-- Tasarım ilkeleri:
--   * Mikrofon kilidi görüşme + kullanıcı başına tek kayıttır. Aynı görüşme
--     içinde kapatıp yeniden açmak ücretsizdir; her yeni görüşmede yeniden
--     10 coin düşülür. Platform geliri satıcı payı doğurmaz; coinler
--     harcanmış olarak cüzdandan düşer.
--   * Fiyat ve bakiye denetimi yalnızca sunucuda `unlock_call_voice` içinde
--     yapılır. Görüşme satırı FOR UPDATE kilitlenir; eşzamanlı dokunuşlar
--     tek sıraya girer ve ikinci kez ücret alınmaz.
--   * Tabloya doğrudan erişim kapalıdır; yalnızca security definer RPC.
--   * Kayıtlar mali kayıttır: yalnızca hesap silme fazında temizlenir.

begin;

-- ---------------------------------------------------------------------------
-- 1) Mikrofon açma kayıtları
-- ---------------------------------------------------------------------------

create table if not exists public.call_voice_unlocks (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references public.calls (id) on delete restrict,
  user_id uuid not null references auth.users (id) on delete restrict,
  coins integer not null default 10
    constraint call_voice_unlocks_coins_check check (coins = 10),
  bonus_coins_spent integer not null default 0
    constraint call_voice_unlocks_bonus_check check (bonus_coins_spent >= 0),
  purchased_coins_spent integer not null default 0
    constraint call_voice_unlocks_purchased_check check (purchased_coins_spent >= 0),
  created_at timestamptz not null default now(),
  constraint call_voice_unlocks_unique unique (call_id, user_id),
  constraint call_voice_unlocks_spend_math check (
    bonus_coins_spent + purchased_coins_spent = coins
  )
);

create index if not exists call_voice_unlocks_user_created_idx
  on public.call_voice_unlocks (user_id, created_at desc);

alter table public.call_voice_unlocks enable row level security;
revoke all on public.call_voice_unlocks from public, anon, authenticated;

drop trigger if exists call_voice_unlocks_immutable on public.call_voice_unlocks;
create trigger call_voice_unlocks_immutable
before update or delete on public.call_voice_unlocks
for each row execute function public.prevent_financial_mutation();

-- ---------------------------------------------------------------------------
-- 2) Defter bağı
-- ---------------------------------------------------------------------------

alter table public.coin_ledger
  add column if not exists call_voice_unlock_id uuid
    references public.call_voice_unlocks (id) on delete restrict;

create index if not exists coin_ledger_call_voice_unlock_idx
  on public.coin_ledger (call_voice_unlock_id)
  where call_voice_unlock_id is not null;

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
);

-- ---------------------------------------------------------------------------
-- 3) Mikrofon açma RPC
-- ---------------------------------------------------------------------------

create or replace function public.unlock_call_voice(p_call_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  c_cost constant integer := 10;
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
    v_bonus_used := least(v_wallet.bonus_coins, c_cost);
    v_purchased_used := c_cost - v_bonus_used;
  else
    v_purchased_used := least(v_wallet.purchased_coins, c_cost);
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
$$;

revoke all on function public.unlock_call_voice(uuid) from public, anon;
grant execute on function public.unlock_call_voice(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4) Hesap silme entegrasyonu
--
-- private_photos göçündeki güncel tanım korunur; bekleyen ödeme talebi
-- yoksa defter satırları silindikten sonra mikrofon açma kayıtları da
-- temizlenir (coin_ledger.call_voice_unlock_id RESTRICT bağı).
-- ---------------------------------------------------------------------------

create or replace function public.erase_financial_records(p_uid uuid)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'auth', 'storage', 'pg_temp'
as $$
declare
  v_open_withdrawals boolean;
  v_ledger integer := 0;
  v_ledger_left integer := 0;
  v_charges integer := 0;
  v_payments integer := 0;
  v_rewards integer := 0;
  v_wallet_coins integer := 0;
  v_private_purchases integer := 0;
  v_voice_unlocks integer := 0;
begin
  if p_uid is null then
    raise exception 'invalid_user';
  end if;

  -- Uçan ödeme/ödeme talebi varsa kazanç defteri kanıt olarak kalır.
  select exists (
    select 1 from public.withdrawal_requests wr
     where wr.user_id = p_uid and wr.resolved_at is null
  ) into v_open_withdrawals;

  select count(*) into v_ledger from public.coin_ledger where user_id = p_uid;

  -- Sohbet medyası 30 günlük itiraz süresi sonrası kuyruğa girer.
  perform public.queue_media_purge(p_uid, 'financial');

  perform set_config('app.erasure', 'on', true);

  -- task_rewards <-> coin_ledger arasında karşılıklı RESTRICT FK döngüsü var.
  -- Döngü task_rewards tarafından kırılır; coin_ledger.task_reward_id
  -- boşaltılmaz, çünkü coin_ledger_relation beklemesi entry_type
  -- 'task_reward' satırının en az bir bağ taşımasını zorunlu kılıyor ve
  -- boşaltma 23514 ile tüm mali silmeyi iptal ediyordu (canlı testte görüldü).
  -- Bekleyen ödeme talebi olan hesapta görev ödülleri ve defter satırları
  -- kazancın dayanağı olarak kalır; kimlik zaten silinmiş profil maskeyle
  -- örtüldüğü için kişisel veri taşımazlar.
  if not v_open_withdrawals then
    select count(*) into v_rewards
      from public.task_rewards where user_id = p_uid;

    update public.task_rewards tr
       set ledger_id = null
     where tr.user_id = p_uid and tr.ledger_id is not null;

    delete from public.coin_ledger cl
     where cl.task_reward_id in (
       select tr.id from public.task_rewards tr where tr.user_id = p_uid
     );

    delete from public.task_rewards where user_id = p_uid;
  end if;

  if v_open_withdrawals then
    -- IBAN ve hesap bilgisi silinir, talep ve kazanç satırları kalır.
    -- account_holder/bank_name NOT NULL, payout_methods_channel ise
    -- iban <-> account_number tekini zorunlu tutuyor; bu yüzden maskeleme
    -- boşaltarak değil yer tutucuyla yapılır (canlı testte 23502/23514
    -- verildiği için bu şekli aldı).
    update public.payout_methods
       set account_holder = 'REDACTED',
           bank_name = 'REDACTED',
           iban = case when iban is not null then 'REDACTED' else null end,
           account_number = case when account_number is not null then 'REDACTED' else null end,
           bank_address = null,
           updated_at = now()
     where user_id = p_uid;

    -- Talep satırı kanıt olarak kalsa da içindeki IBAN kopyası aynı kişisel
    -- veridir; anahtar adı korunarak maskelenir.
    update public.withdrawal_requests
       set payout_snapshot = coalesce((
             select jsonb_object_agg(k, case
                      when k in ('iban', 'account_number', 'account_holder',
                                 'bank_name', 'bank_address', 'holder')
                        then '"REDACTED"'::jsonb else v end)
             from jsonb_each(payout_snapshot) as t(k, v)
           ), '{}'::jsonb),
           updated_at = now()
     where user_id = p_uid;
  else
    delete from public.earnings_releases where user_id = p_uid;
    delete from public.commission_ledger where callee_id = p_uid;
    -- Kendi kazanç satırları önce gider: call_charges üzerindeki
    -- earnings_ledger_call_charge_id_fkey (RESTRICT) aksi halde ücret
    -- silmeyi iptal ettiriyor (canlı testte 23503 görüldü).
    delete from public.earnings_ledger where user_id = p_uid;

    -- Silinecek ücretin dayandığı coin_ledger satırı KALIR: o satır çağıran
    -- kullanıcının kendi harcama kanıtıdır ve RESTRICT FK ile ücreti tutar.
    -- Böyle bir satır varsa ücret silinmez (ürün kararı: karşı tarafın
    -- kaydına dokunma), fonksiyon 23503 ile iptal olmaz.
    select count(*) into v_charges
      from public.call_charges cc
     where cc.callee_id = p_uid
       and not exists (
         select 1 from public.earnings_ledger el
          where el.call_charge_id = cc.id
            and el.user_id <> p_uid
       )
       and not exists (
         select 1 from public.coin_ledger cl
          where cl.call_charge_id = cc.id
            and cl.user_id <> p_uid
       );

    delete from public.call_charges cc
     where cc.callee_id = p_uid
       and not exists (
         select 1 from public.earnings_ledger el
          where el.call_charge_id = cc.id
            and el.user_id <> p_uid
       )
       and not exists (
         select 1 from public.coin_ledger cl
          where cl.call_charge_id = cc.id
            and cl.user_id <> p_uid
       );

    -- cc.caller_id = p_uid olan çağrı ücretleri KALIR: o kayıt karşı
    -- kullanıcının kazancının dayanağıdır (ürün kararı).
    delete from public.earnings_ledger where user_id = p_uid;

    delete from public.withdrawal_events where user_id = p_uid;
    delete from public.withdrawal_requests where user_id = p_uid;
    delete from public.payout_methods where user_id = p_uid;
    delete from public.earnings_wallets where user_id = p_uid;
  end if;

  -- Satın alma tarafı: son 90 günün ödemeleri iade eşleştirmesi için durur.
  delete from public.payment_events pe
   where pe.payment_id in (
     select pp.id from public.payments pp
      where pp.user_id = p_uid
        and (pp.paid_at is null or pp.paid_at < now() - interval '90 days')
   );

  delete from public.payment_refunds pr
   where pr.payment_id in (
     select pp.id from public.payments pp
      where pp.user_id = p_uid
        and (pp.paid_at is null or pp.paid_at < now() - interval '90 days')
   );

  select count(*) into v_payments from public.payments pp
   where pp.user_id = p_uid
     and (pp.paid_at is null or pp.paid_at < now() - interval '90 days');

  delete from public.coin_ledger cl
   where cl.user_id = p_uid
     and (cl.payment_id is null
          or not exists (
            select 1 from public.payments pp
             where pp.id = cl.payment_id
               and pp.paid_at >= now() - interval '90 days'
          ))
     -- Bekleyen ödeme talebi olan hesapta task_rewards satırları kanıt olarak
     -- duruyor; onların defter satırı silinirse RESTRICT FK fonksiyonu
     -- iptal ettirir (canlı testte 23503 görüldü).
     and not exists (
       select 1 from public.task_rewards tr where tr.ledger_id = cl.id
     );

  delete from public.payments pp
   where pp.user_id = p_uid
     and (pp.paid_at is null or pp.paid_at < now() - interval '90 days');

  select coalesce(sum(total_coins), 0) into v_wallet_coins
    from public.coin_wallets where user_id = p_uid;

  delete from public.coin_wallets where user_id = p_uid;

  if not v_open_withdrawals then
    -- Bağlı defter satırları silindiyse kalan coin_ledger satırları da gider.
    delete from public.coin_ledger where user_id = p_uid;

    -- Özel fotoğraf satın alma kayıtları mali kayıttır; çağıran tarafta
    -- (alıcı ya da satıcı) temizlenir. İlan satırı varsa erişimi zaten
    -- kapatılmıştır; karşı tarafın defterindeki bağ bozulmaz.
    delete from public.private_photo_purchases pu
     where pu.buyer_id = p_uid or pu.seller_id = p_uid;
    get diagnostics v_private_purchases = row_count;

    -- Mikrofon açma kayıtları defter satırlarından sonra silinir;
    -- coin_ledger.call_voice_unlock_id RESTRICT bağı buna izin verir.
    delete from public.call_voice_unlocks vu
     where vu.user_id = p_uid;
    get diagnostics v_voice_unlocks = row_count;
  end if;

  select count(*) into v_ledger_left from public.coin_ledger where user_id = p_uid;

  perform set_config('app.erasure', 'off', true);

  return jsonb_build_object(
    'coin_ledger_deleted', greatest(0, v_ledger - v_ledger_left),
    'coin_ledger_retained', v_ledger_left,
    'task_rewards_deleted', v_rewards,
    'call_charges_deleted', v_charges,
    'payments_deleted', v_payments,
    'private_purchases_deleted', v_private_purchases,
    'voice_unlocks_deleted', v_voice_unlocks,
    'coins_forfeited', v_wallet_coins,
    'earnings_retained_for_withdrawal', v_open_withdrawals
  );
end;
$$;

revoke all on function public.erase_financial_records(uuid) from public, anon, authenticated;
grant execute on function public.erase_financial_records(uuid) to service_role;

notify pgrst, 'reload schema';

commit;
