-- Görüşme içi paket komisyonu yalnızca kadın yayıncıya ödenir.
-- "Kadın" = platformun kendi kadın havuzu (discovery_gender): female + trans_woman.
-- Cinsiyet boşsa profilin kimlik cinsiyeti (identity_gender) esas alınır.
-- Erkek, başka/atanmamış cinsiyetli veya cinsiyetini hiç seçmemiş hesaplar
-- komisyon almaz; paket satışı ve diğer akışlar etkilenmez.

begin;

create or replace function public.credit_call_package_commission()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_tier integer;
  v_ledger uuid := gen_random_uuid();
  v_claimed uuid;
begin
  if new.status <> 'paid' then
    return new;
  end if;
  if new.environment is distinct from 'live' then
    return new;
  end if;

  select t.commission_minor into v_tier
  from public.call_package_commission_tiers t
  where t.package_code = new.package_code and t.active;
  if v_tier is null or v_tier <= 0 then
    return new;
  end if;

  -- Yayıncı kadın olmalı (female / trans_woman; cinsiyet yoksa identity_gender).
  if not exists (
    select 1
    from public.profiles pr
    where pr.id = new.host_id
      and public.discovery_gender(
            coalesce(nullif(btrim(pr.gender), ''), pr.identity_gender)
          ) = 'female'
  ) then
    return new;
  end if;

  -- Idempotent claim: one commission per payment.
  insert into public.call_package_commissions (
    payment_id, call_id, buyer_id, host_id, package_id, package_code, package_name,
    package_amount_minor, commission_minor, earnings_ledger_id, status
  ) values (
    new.payment_id, new.call_id, new.buyer_id, new.host_id, new.package_id,
    new.package_code, new.package_name,
    new.amount_minor, v_tier, v_ledger, 'credited'
  )
  on conflict (payment_id) do nothing
  returning id into v_claimed;
  if v_claimed is null then
    return new;
  end if;

  perform public.ensure_finance_accounts(new.host_id);

  insert into public.earnings_ledger (
    id, user_id, call_charge_id, entry_type,
    gross_coins, commission_coins, net_coins,
    commission_rate_bps, usd_per_coin_micros,
    gross_minor, commission_minor, net_minor,
    currency, status, created_at
  ) values (
    v_ledger, new.host_id, null, 'adjustment',
    0, 0, 0,
    null, null,
    v_tier, 0, v_tier,
    'USD', 'pending', now()
  );

  update public.earnings_wallets
     set pending_minor = pending_minor + v_tier,
         updated_at = now()
   where user_id = new.host_id;

  return new;
end;
$function$;

commit;
