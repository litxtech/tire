-- Coin iadesi sonrası negatif bakiye (iade borcu) politikası.
--
-- Kural:
--  * İade edilen paketin harcanmamış coinleri kullanıcının cüzdanından düşülür.
--  * Paketten harcanmış coinler için önce kazanandan (bekleyen/çekilebilir
--    kazançlardan) geri alınır; kazandan tahsil edilemeyen kısım kazanana borç
--    yazılmaz, alıcının bakiyesinden düşülür. Alıcının bakiyesi gerekirse
--    negatife düşer (hem temel hem bonus coin).
--  * Kullanıcı sonradan coin yüklediğinde mevcut negatif bakiye otomatik
--    mahsup edilir ve bakiye pozitife geçer.
--  * Negatif bakiye harcamayı engeller (harcama fonksiyonları 0 tabanlıdır).
--
-- Bu migration:
--  1) coin_wallets / coin_ledger negatif olmama CHECK kısıtlarını kaldırır.
--  2) earnings_clawbacks tablosuna applied_buyer_minor, recovered_coins,
--     buyer_absorbed_coins kolonlarını ekler ve bölünme kısıtını günceller.
--  3) İade önizleme / uygulama / geçmiş RPC'lerini yeni politikaya göre yazar.
--  4) Harcama ve yönetici düzeltme fonksiyonlarını negatif bakiyeye dayanıklı
--     hale getirir.

-- ---------------------------------------------------------------------------
-- 1) Negatif bakiyeye izin ver
-- ---------------------------------------------------------------------------

alter table public.coin_wallets
  drop constraint if exists coin_wallets_purchased_coins_check,
  drop constraint if exists coin_wallets_bonus_coins_check;

alter table public.coin_ledger
  drop constraint if exists coin_ledger_balance_before_check,
  drop constraint if exists coin_ledger_balance_after_check;

-- ---------------------------------------------------------------------------
-- 2) earnings_clawbacks: alıcıya yazılan kısım ve coin bölünmesi
-- ---------------------------------------------------------------------------

alter table public.earnings_clawbacks
  add column if not exists applied_buyer_minor bigint not null default 0
    check (applied_buyer_minor >= 0),
  add column if not exists recovered_coins bigint not null default 0
    check (recovered_coins >= 0),
  add column if not exists buyer_absorbed_coins bigint not null default 0
    check (buyer_absorbed_coins >= 0);

alter table public.earnings_clawbacks
  drop constraint if exists earnings_clawbacks_split_sum;

alter table public.earnings_clawbacks
  add constraint earnings_clawbacks_split_sum
    check (applied_pending + applied_available + applied_receivable + applied_buyer_minor = minor_clawed);

alter table public.earnings_clawbacks
  drop constraint if exists earnings_clawbacks_coin_split;

alter table public.earnings_clawbacks
  add constraint earnings_clawbacks_coin_split
    check (recovered_coins + buyer_absorbed_coins = coins_clawed);

-- ---------------------------------------------------------------------------
-- 3) Kazanç simülasyonu (önizleme ve iade için ortak hesap)
-- ---------------------------------------------------------------------------

create or replace function public.coin_refund_earner_simulation(p_payment_id uuid)
returns table (
  earner_id uuid,
  call_charge_id uuid,
  earnings_ledger_id uuid,
  coins_clawable bigint,
  minor_due bigint,
  commission_absorbed bigint,
  released boolean,
  applied_pending bigint,
  applied_available bigint,
  applied_buyer_minor bigint,
  recovered_coins bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_earner record;
  v_plan record;
  v_pending bigint := 0;
  v_available bigint := 0;
  v_draw_pending bigint := 0;
  v_draw_available bigint := 0;
  v_from_pending bigint := 0;
  v_from_available bigint := 0;
  v_collected bigint := 0;
  v_gross bigint := 0;
  v_recovered bigint := 0;
begin
  for v_earner in
    select distinct pl.earner_id
    from public.refund_clawback_plan(p_payment_id) pl
    where pl.minor_due > 0
    order by pl.earner_id
  loop
    v_pending := 0;
    v_available := 0;
    select coalesce(ew.pending_minor, 0), coalesce(ew.available_minor, 0)
    into v_pending, v_available
    from public.earnings_wallets ew
    where ew.user_id = v_earner.earner_id;
    v_pending := coalesce(v_pending, 0);
    v_available := coalesce(v_available, 0);

    v_draw_pending := 0;
    v_draw_available := 0;

    for v_plan in
      select * from public.refund_clawback_plan(p_payment_id) pl
      where pl.earner_id = v_earner.earner_id and pl.minor_due > 0
      order by pl.released, pl.minor_due desc
    loop
      v_from_pending := 0;
      v_from_available := 0;

      if not v_plan.released then
        v_from_pending := least(
          v_plan.minor_due, greatest(v_pending - v_draw_pending, 0));
        if v_plan.minor_due > v_from_pending then
          v_from_available := least(
            v_plan.minor_due - v_from_pending,
            greatest(v_available - v_draw_available, 0));
        end if;
      else
        v_from_available := least(
          v_plan.minor_due, greatest(v_available - v_draw_available, 0));
      end if;

      v_draw_pending := v_draw_pending + v_from_pending;
      v_draw_available := v_draw_available + v_from_available;
      v_collected := v_from_pending + v_from_available;
      v_gross := v_plan.minor_due + v_plan.commission_absorbed;

      if v_gross > 0 and v_collected > 0 then
        v_recovered := least(
          v_plan.coins_clawable,
          round(v_plan.coins_clawable::numeric * v_collected::numeric / v_gross::numeric)::bigint);
      else
        v_recovered := 0;
      end if;

      earner_id := v_earner.earner_id;
      call_charge_id := v_plan.call_charge_id;
      earnings_ledger_id := v_plan.earnings_ledger_id;
      coins_clawable := v_plan.coins_clawable;
      minor_due := v_plan.minor_due;
      commission_absorbed := v_plan.commission_absorbed;
      released := v_plan.released;
      applied_pending := v_from_pending;
      applied_available := v_from_available;
      applied_buyer_minor := v_plan.minor_due - v_collected;
      recovered_coins := v_recovered;
      return next;
    end loop;
  end loop;
end;
$function$;

revoke all on function public.coin_refund_earner_simulation(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4) İade önizlemesi
-- ---------------------------------------------------------------------------

create or replace function public.admin_preview_coin_refund(p_payment_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_payment public.payments;
  v_wallet public.coin_wallets;
  v_alloc jsonb := '[]'::jsonb;
  v_spent_purchased bigint := 0;
  v_spent_bonus bigint := 0;
  v_unspent_purchased bigint := 0;
  v_unspent_bonus bigint := 0;
  v_recovered_coins bigint := 0;
  v_clawed_minor bigint := 0;
  v_buyer_minor bigint := 0;
  v_total_spent bigint := 0;
  v_unrecovered bigint := 0;
  v_unrecovered_p bigint := 0;
  v_unrecovered_b bigint := 0;
  v_deduct_p bigint := 0;
  v_deduct_b bigint := 0;
  v_lo bigint := 0;
  v_hi bigint := 0;
  v_bal_p bigint := 0;
  v_bal_b bigint := 0;
begin
  if not public.coin_refund_actor_allowed() then
    raise exception 'not_admin';
  end if;

  select * into v_payment from public.payments where id = p_payment_id;
  if not found then
    raise exception 'invalid_payment';
  end if;
  if v_payment.status not in ('paid', 'refunded') then
    raise exception 'invalid_payment_state';
  end if;

  select * into v_wallet from public.coin_wallets where user_id = v_payment.user_id;

  select
    coalesce(sum(a.coins) filter (where a.coin_kind = 'purchased'), 0),
    coalesce(sum(a.coins) filter (where a.coin_kind = 'bonus'), 0)
  into v_spent_purchased, v_spent_bonus
  from public.coin_lot_spend_allocations(p_payment_id) a;

  select
    coalesce(jsonb_agg(t order by t.coins_spent desc), '[]'::jsonb),
    coalesce(sum(t.recovered_coins), 0),
    coalesce(sum(t.applied_pending + t.applied_available), 0),
    coalesce(sum(t.applied_buyer_minor), 0)
  into v_alloc, v_recovered_coins, v_clawed_minor, v_buyer_minor
  from (
    select
      s.earner_id,
      sum(s.coins_clawable)::bigint as coins_spent,
      sum(s.minor_due)::bigint as minor_due,
      sum(s.commission_absorbed)::bigint as commission_absorbed,
      sum(s.applied_pending)::bigint as applied_pending,
      sum(s.applied_available)::bigint as applied_available,
      sum(s.applied_buyer_minor)::bigint as applied_buyer_minor,
      sum(s.recovered_coins)::bigint as recovered_coins,
      count(*)::int as charge_count,
      bool_or(s.released) as any_released
    from public.coin_refund_earner_simulation(p_payment_id) s
    group by s.earner_id
  ) t;

  v_unspent_purchased := greatest(v_payment.base_coins - v_spent_purchased, 0);
  v_unspent_bonus := greatest(v_payment.bonus_coins - v_spent_bonus, 0);
  v_total_spent := v_spent_purchased + v_spent_bonus;
  v_unrecovered := least(greatest(v_total_spent - v_recovered_coins, 0), v_total_spent);

  if v_total_spent > 0 and v_unrecovered > 0 then
    v_lo := greatest(0, v_unrecovered - v_spent_bonus);
    v_hi := least(v_spent_purchased, v_unrecovered);
    v_unrecovered_p := least(
      greatest(
        round(v_unrecovered::numeric * v_spent_purchased::numeric / v_total_spent::numeric)::bigint,
        v_lo),
      v_hi);
    v_unrecovered_b := v_unrecovered - v_unrecovered_p;
  end if;

  v_deduct_p := v_unspent_purchased + v_unrecovered_p;
  v_deduct_b := v_unspent_bonus + v_unrecovered_b;

  if v_payment.status = 'paid' then
    v_bal_p := coalesce(v_wallet.purchased_coins, 0) - v_deduct_p;
    v_bal_b := coalesce(v_wallet.bonus_coins, 0) - v_deduct_b;
  else
    v_bal_p := coalesce(v_wallet.purchased_coins, 0);
    v_bal_b := coalesce(v_wallet.bonus_coins, 0);
  end if;

  return jsonb_build_object(
    'payment_id', v_payment.id,
    'buyer_id', v_payment.user_id,
    'status', v_payment.status,
    'amount_minor', v_payment.amount_minor,
    'currency', v_payment.currency,
    'base_coins', v_payment.base_coins,
    'bonus_coins', v_payment.bonus_coins,
    'spent_purchased_coins', v_spent_purchased,
    'spent_bonus_coins', v_spent_bonus,
    'unspent_purchased_coins', v_unspent_purchased,
    'unspent_bonus_coins', v_unspent_bonus,
    'buyer_debt_purchased_coins', v_unrecovered_p,
    'buyer_debt_bonus_coins', v_unrecovered_b,
    'recoverable_purchased_coins', v_deduct_p,
    'recoverable_bonus_coins', v_deduct_b,
    'wallet_purchased_coins', coalesce(v_wallet.purchased_coins, 0),
    'wallet_bonus_coins', coalesce(v_wallet.bonus_coins, 0),
    'balance_after_purchased_coins', v_bal_p,
    'balance_after_bonus_coins', v_bal_b,
    'clawed_coins_estimate', v_recovered_coins,
    'clawed_minor_estimate', v_clawed_minor,
    'buyer_absorbed_minor', v_buyer_minor,
    'earners', v_alloc
  );
end;
$function$;

revoke all on function public.admin_preview_coin_refund(uuid) from public, anon;
grant execute on function public.admin_preview_coin_refund(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5) Admin iade + kazanç geri alma akışı
-- ---------------------------------------------------------------------------

create or replace function public.admin_refund_coin_payment(
  p_payment_id uuid,
  p_provider_refund_id text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_admin uuid := auth.uid();
  v_payment public.payments;
  v_wallet public.coin_wallets;
  v_refund public.payment_refunds;
  v_refund_id uuid;
  v_ref text := btrim(coalesce(p_provider_refund_id, ''));
  v_spent_purchased bigint := 0;
  v_spent_bonus bigint := 0;
  v_unspent_purchased bigint := 0;
  v_unspent_bonus bigint := 0;
  v_earner record;
  v_plan record;
  v_pending bigint := 0;
  v_available bigint := 0;
  v_from_pending bigint := 0;
  v_from_available bigint := 0;
  v_collected_line bigint := 0;
  v_buyer_line bigint := 0;
  v_gross bigint := 0;
  v_recovered_line bigint := 0;
  v_draw_pending bigint := 0;
  v_draw_available bigint := 0;
  v_earner_coins bigint := 0;
  v_earner_spent_coins bigint := 0;
  v_earner_minor bigint := 0;
  v_earner_buyer_minor bigint := 0;
  v_total_coins bigint := 0;
  v_total_minor bigint := 0;
  v_total_buyer_minor bigint := 0;
  v_total_spent bigint := 0;
  v_unrecovered bigint := 0;
  v_unrecovered_p bigint := 0;
  v_unrecovered_b bigint := 0;
  v_deduct_p bigint := 0;
  v_deduct_b bigint := 0;
  v_lo bigint := 0;
  v_hi bigint := 0;
  v_balance_after_p bigint := 0;
  v_balance_after_b bigint := 0;
  v_details jsonb := '[]'::jsonb;
  v_lang text := 'tr';
begin
  if not public.coin_refund_actor_allowed() then
    raise exception 'not_admin';
  end if;
  if char_length(v_ref) < 1 or char_length(v_ref) > 200 then
    raise exception 'invalid_refund';
  end if;

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'invalid_payment';
  end if;

  select * into v_refund
  from public.payment_refunds
  where provider = v_payment.provider and provider_refund_id = v_ref;
  if found then
    return jsonb_build_object(
      'ok', true, 'already_refunded', true,
      'payment_id', v_payment.id, 'refund_id', v_refund.id
    );
  end if;

  if v_payment.status = 'refunded' then
    return jsonb_build_object(
      'ok', true, 'already_refunded', true,
      'payment_id', v_payment.id, 'refund_id', null
    );
  end if;
  if v_payment.status <> 'paid' then
    raise exception 'invalid_payment_state';
  end if;

  perform public.ensure_finance_accounts(v_payment.user_id);
  select * into v_wallet from public.coin_wallets
  where user_id = v_payment.user_id for update;

  insert into public.coin_lot_allocations (
    lot_payment_id, caller_id, coin_kind, spend_ledger_id, call_charge_id, coins
  )
  select p_payment_id, v_payment.user_id, a.coin_kind, a.spend_ledger_id,
         a.call_charge_id, a.coins
  from public.coin_lot_spend_allocations(p_payment_id) a
  on conflict (lot_payment_id, coin_kind, spend_ledger_id) do nothing;

  select
    coalesce(sum(coins) filter (where coin_kind = 'purchased'), 0),
    coalesce(sum(coins) filter (where coin_kind = 'bonus'), 0)
  into v_spent_purchased, v_spent_bonus
  from public.coin_lot_allocations
  where lot_payment_id = p_payment_id;

  insert into public.payment_refunds (
    payment_id, provider, provider_refund_id, amount_minor
  )
  values (v_payment.id, v_payment.provider, v_ref, v_payment.amount_minor)
  returning id into v_refund_id;

  update public.payments
  set status = 'refunded', refunded_at = now(), updated_at = now()
  where id = v_payment.id;

  for v_earner in
    select distinct pl.earner_id
    from public.refund_clawback_plan(p_payment_id) pl
    where pl.minor_due > 0
    order by pl.earner_id
  loop
    perform public.ensure_finance_accounts(v_earner.earner_id);
    select ew.pending_minor, ew.available_minor
    into v_pending, v_available
    from public.earnings_wallets ew
    where ew.user_id = v_earner.earner_id
    for update;

    v_draw_pending := 0;
    v_draw_available := 0;
    v_earner_coins := 0;
    v_earner_spent_coins := 0;
    v_earner_minor := 0;
    v_earner_buyer_minor := 0;

    for v_plan in
      select * from public.refund_clawback_plan(p_payment_id) pl
      where pl.earner_id = v_earner.earner_id and pl.minor_due > 0
      order by pl.released, pl.minor_due desc
    loop
      v_from_pending := 0;
      v_from_available := 0;

      if not v_plan.released then
        v_from_pending := least(
          v_plan.minor_due, greatest(v_pending - v_draw_pending, 0));
        if v_plan.minor_due > v_from_pending then
          v_from_available := least(
            v_plan.minor_due - v_from_pending,
            greatest(v_available - v_draw_available, 0));
        end if;
      else
        v_from_available := least(
          v_plan.minor_due, greatest(v_available - v_draw_available, 0));
      end if;

      v_collected_line := v_from_pending + v_from_available;
      -- Kazandan tahsil edilemeyen kısım kazana borç yazılmaz; alıcıya yazılır.
      v_buyer_line := v_plan.minor_due - v_collected_line;
      v_gross := v_plan.minor_due + v_plan.commission_absorbed;

      if v_gross > 0 and v_collected_line > 0 then
        v_recovered_line := least(
          v_plan.coins_clawable,
          round(v_plan.coins_clawable::numeric * v_collected_line::numeric / v_gross::numeric)::bigint);
      else
        v_recovered_line := 0;
      end if;

      v_draw_pending := v_draw_pending + v_from_pending;
      v_draw_available := v_draw_available + v_from_available;
      v_earner_coins := v_earner_coins + v_recovered_line;
      v_earner_spent_coins := v_earner_spent_coins + v_plan.coins_clawable;
      v_earner_minor := v_earner_minor + v_collected_line;
      v_earner_buyer_minor := v_earner_buyer_minor + v_buyer_line;

      insert into public.earnings_clawbacks (
        payment_id, refund_id, caller_id, earner_id, call_charge_id,
        earnings_ledger_id, coins_clawed, minor_clawed,
        applied_pending, applied_available, applied_receivable,
        applied_buyer_minor, recovered_coins, buyer_absorbed_coins,
        commission_absorbed_minor
      )
      values (
        v_payment.id, v_refund_id, v_payment.user_id, v_earner.earner_id,
        v_plan.call_charge_id, v_plan.earnings_ledger_id,
        v_plan.coins_clawable, v_plan.minor_due,
        v_from_pending, v_from_available, 0,
        v_buyer_line, v_recovered_line, v_plan.coins_clawable - v_recovered_line,
        v_plan.commission_absorbed
      );
    end loop;

    update public.earnings_wallets
    set pending_minor = greatest(pending_minor - v_draw_pending, 0),
        available_minor = greatest(available_minor - v_draw_available, 0),
        updated_at = now()
    where user_id = v_earner.earner_id;

    v_total_coins := v_total_coins + v_earner_coins;
    v_total_minor := v_total_minor + v_earner_minor;
    v_total_buyer_minor := v_total_buyer_minor + v_earner_buyer_minor;

    if v_earner_minor > 0 then
      perform public.notify_finance(
        v_earner.earner_id, 'refund_clawback',
        jsonb_build_object(
          'coins', v_earner_coins,
          'amount_minor', v_earner_minor,
          'currency', v_payment.currency,
          'payment_id', v_payment.id,
          'receivable_minor', 0,
          'deep_link', '/earnings'
        )
      );

      select case when lower(coalesce(pp.language, '')) = 'tr' then 'tr' else 'en' end
      into v_lang
      from public.profiles_private pp
      where pp.user_id = v_earner.earner_id;
      v_lang := coalesce(v_lang, 'tr');

      if exists (
        select 1 from public.push_devices d
        where d.user_id = v_earner.earner_id and not d.disabled
      ) and public.notifications_enabled(v_earner.earner_id, 'finance') then
        insert into public.push_queue (user_id, kind, dedupe_key, payload)
        values (
          v_earner.earner_id,
          'finance',
          'refund-clawback:' || v_payment.id::text || ':' || v_earner.earner_id::text,
          jsonb_build_object(
            'title', case when v_lang = 'tr'
              then 'Kazancın geri alındı'
              else 'Your earnings were reversed' end,
            'body', case when v_lang = 'tr'
              then 'Seni arayan kullanıcı coin paketini iade aldı. O çağrılardan kazandığın '
                   || v_earner_coins::text || ' coin ve '
                   || to_char(v_earner_minor::numeric / 100, 'FM999999990.00')
                   || ' USD hesabından düşüldü.'
              else 'A user who called you refunded their coin package. '
                   || v_earner_coins::text || ' coins and '
                   || to_char(v_earner_minor::numeric / 100, 'FM999999990.00')
                   || ' USD earned from those calls were removed.' end,
            'kind', 'finance',
            'data', jsonb_build_object(
              'deep_link', '/earnings',
              'finance_kind', 'refund_clawback',
              'payment_id', v_payment.id
            )
          )
        )
        on conflict (dedupe_key) do nothing;
      end if;
    end if;

    v_details := v_details || jsonb_build_object(
      'earner_id', v_earner.earner_id,
      'coins', v_earner_coins,
      'coins_spent', v_earner_spent_coins,
      'minor', v_earner_minor,
      'pending', v_draw_pending,
      'available', v_draw_available,
      'receivable', 0,
      'buyer_absorbed_minor', v_earner_buyer_minor
    );
  end loop;

  -- Alıcı tarafı: harcanmamış kalan + kazandan tahsil edilemeyen kısım.
  -- Bakiye gerekirse negatife düşer.
  v_unspent_purchased := greatest(v_payment.base_coins - v_spent_purchased, 0);
  v_unspent_bonus := greatest(v_payment.bonus_coins - v_spent_bonus, 0);
  v_total_spent := v_spent_purchased + v_spent_bonus;
  v_unrecovered := least(greatest(v_total_spent - v_total_coins, 0), v_total_spent);

  v_unrecovered_p := 0;
  v_unrecovered_b := 0;
  if v_total_spent > 0 and v_unrecovered > 0 then
    v_lo := greatest(0, v_unrecovered - v_spent_bonus);
    v_hi := least(v_spent_purchased, v_unrecovered);
    v_unrecovered_p := least(
      greatest(
        round(v_unrecovered::numeric * v_spent_purchased::numeric / v_total_spent::numeric)::bigint,
        v_lo),
      v_hi);
    v_unrecovered_b := v_unrecovered - v_unrecovered_p;
  end if;

  v_deduct_p := v_unspent_purchased + v_unrecovered_p;
  v_deduct_b := v_unspent_bonus + v_unrecovered_b;
  v_balance_after_p := v_wallet.purchased_coins - v_deduct_p;
  v_balance_after_b := v_wallet.bonus_coins - v_deduct_b;

  if v_deduct_p > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, payment_id, idempotency_key
    )
    values (
      v_payment.user_id, 'refund', 'purchased', -v_deduct_p,
      v_wallet.purchased_coins, v_balance_after_p,
      'completed', v_payment.id, 'refund:' || v_ref || ':purchase'
    );
  end if;
  if v_deduct_b > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, payment_id, idempotency_key
    )
    values (
      v_payment.user_id, 'refund', 'bonus', -v_deduct_b,
      v_wallet.bonus_coins, v_balance_after_b,
      'completed', v_payment.id, 'refund:' || v_ref || ':bonus'
    );
  end if;

  update public.coin_wallets
  set purchased_coins = purchased_coins - v_deduct_p,
      bonus_coins = bonus_coins - v_deduct_b,
      updated_at = now()
  where user_id = v_payment.user_id;

  perform public.notify_finance(
    v_payment.user_id, 'coin_payment_refunded',
    jsonb_build_object(
      'amount_minor', v_payment.amount_minor,
      'currency', v_payment.currency,
      'coins_removed', v_deduct_p + v_deduct_b,
      'balance_after', v_balance_after_p + v_balance_after_b,
      'payment_id', v_payment.id,
      'deep_link', '/wallet'
    )
  );

  insert into public.finance_audit_log (
    actor_id, action, target_user_id, entity, entity_id, details
  )
  values (
    v_admin, 'admin_coin_payment_refund', v_payment.user_id, 'payment', v_payment.id,
    jsonb_build_object(
      'provider', v_payment.provider,
      'provider_refund_id', v_ref,
      'reason', nullif(btrim(coalesce(p_reason, '')), ''),
      'amount_minor', v_payment.amount_minor,
      'base_coins', v_payment.base_coins,
      'bonus_coins', v_payment.bonus_coins,
      'spent_purchased_coins', v_spent_purchased,
      'spent_bonus_coins', v_spent_bonus,
      'wallet_deducted', jsonb_build_object(
        'purchased', v_deduct_p, 'bonus', v_deduct_b),
      'unspent_deducted', jsonb_build_object(
        'purchased', v_unspent_purchased, 'bonus', v_unspent_bonus),
      'buyer_debt_coins', jsonb_build_object(
        'purchased', v_unrecovered_p, 'bonus', v_unrecovered_b),
      'balance_after', jsonb_build_object(
        'purchased', v_balance_after_p, 'bonus', v_balance_after_b),
      'clawed_coins', v_total_coins,
      'clawed_minor', v_total_minor,
      'buyer_absorbed_minor', v_total_buyer_minor,
      'new_receivable_minor', 0,
      'earners', v_details
    )
  );

  return jsonb_build_object(
    'ok', true,
    'payment_id', v_payment.id,
    'refund_id', v_refund_id,
    'wallet_deducted', jsonb_build_object(
      'purchased', v_deduct_p, 'bonus', v_deduct_b),
    'unspent_deducted', jsonb_build_object(
      'purchased', v_unspent_purchased, 'bonus', v_unspent_bonus),
    'buyer_debt_coins', jsonb_build_object(
      'purchased', v_unrecovered_p, 'bonus', v_unrecovered_b),
    'balance_after', jsonb_build_object(
      'purchased', v_balance_after_p, 'bonus', v_balance_after_b),
    'clawed_coins', v_total_coins,
    'clawed_minor', v_total_minor,
    'buyer_absorbed_minor', v_total_buyer_minor,
    'receivable_minor', 0,
    'earners', v_details
  );
end;
$function$;

revoke all on function public.admin_refund_coin_payment(uuid, text, text) from public, anon;
grant execute on function public.admin_refund_coin_payment(uuid, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6) Bir ödemenin mevcut clawback kayıtları
-- ---------------------------------------------------------------------------

create or replace function public.admin_payment_refund_clawbacks(p_payment_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_rows jsonb;
begin
  if not public.coin_refund_actor_allowed() then
    raise exception 'not_admin';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'earner_id', ec.earner_id,
    'username', p.username,
    'call_charge_id', ec.call_charge_id,
    'coins_clawed', ec.coins_clawed,
    'minor_clawed', ec.minor_clawed,
    'applied_pending', ec.applied_pending,
    'applied_available', ec.applied_available,
    'applied_receivable', ec.applied_receivable,
    'applied_buyer_minor', ec.applied_buyer_minor,
    'recovered_coins', ec.recovered_coins,
    'buyer_absorbed_coins', ec.buyer_absorbed_coins,
    'commission_absorbed_minor', ec.commission_absorbed_minor,
    'created_at', ec.created_at
  ) order by ec.created_at desc), '[]'::jsonb)
  into v_rows
  from public.earnings_clawbacks ec
  left join public.profiles p on p.id = ec.earner_id
  where ec.payment_id = p_payment_id;

  return jsonb_build_object('payment_id', p_payment_id, 'rows', v_rows);
end;
$function$;

revoke all on function public.admin_payment_refund_clawbacks(uuid) from public, anon;
grant execute on function public.admin_payment_refund_clawbacks(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 7) Harcama ve yönetici düzeltme fonksiyonları: negatif bakiyeye dayanıklı
--    (canlı tanımların birebir kopyası üzerine sınırlama düzeltmeleri)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.settle_call_charges(p_call_id uuid, p_billed_seconds integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_call public.calls;
  v_settings public.finance_settings;
  v_wallet public.coin_wallets;
  v_charge public.call_charges;
  v_computed bigint;
  v_charged bigint;
  v_available bigint;
  v_shortfall bigint;
  v_bonus_used bigint := 0;
  v_purchased_used bigint := 0;
  v_rate smallint;
  v_commission_coins bigint;
  v_net_coins bigint;
  v_gross_minor bigint;
  v_commission_minor bigint;
  v_net_minor bigint;
  v_earnings_status public.earnings_status := 'not_applicable';
  v_commission_status public.commission_status := 'pending_configuration';
begin
  if p_billed_seconds is null or p_billed_seconds <= 0 then
    return;
  end if;

  select * into v_call
  from public.calls
  where id = p_call_id
  for update;

  if not found then
    raise exception 'invalid_call';
  end if;

  if exists (select 1 from public.call_charges where call_id = p_call_id) then
    return;
  end if;

  select * into v_settings
  from public.finance_settings
  where id = 1;

  v_rate := public.commission_rate_at(coalesce(v_call.answered_at, v_call.created_at));

  v_computed := ((v_call.price_per_minute::bigint * p_billed_seconds) + 59) / 60;

  perform public.ensure_finance_accounts(v_call.caller_id);
  select * into v_wallet
  from public.coin_wallets
  where user_id = v_call.caller_id
  for update;

  -- Negatif bakiye (iade borcu) tahsilatı bozmaz: bakiyeyle sınırlı tahsilat
  -- sıfırın altına inmez, kullanılabilir kısım tür başına en az 0'dır.
  v_available := v_wallet.purchased_coins + v_wallet.bonus_coins;
  v_charged := greatest(least(v_computed, v_available), 0);
  v_shortfall := v_computed - v_charged;

  if coalesce(v_settings.bonus_spend_first, true) then
    v_bonus_used := greatest(least(greatest(v_wallet.bonus_coins, 0), v_charged), 0);
    v_purchased_used := v_charged - v_bonus_used;
  else
    v_purchased_used := greatest(least(greatest(v_wallet.purchased_coins, 0), v_charged), 0);
    v_bonus_used := v_charged - v_purchased_used;
  end if;

  if v_charged > 0 then
    if v_rate is null then
      v_earnings_status := 'pending_configuration';
      v_commission_status := 'pending_configuration';
    else
      v_commission_coins := (
        (v_charged * v_rate) + 5000
      ) / 10000;
      v_net_coins := v_charged - v_commission_coins;

      if v_settings.usd_per_coin_micros is null then
        v_earnings_status := 'pending_configuration';
        v_commission_status := 'pending_configuration';
      else
        v_gross_minor := (
          (v_charged * v_settings.usd_per_coin_micros) + 5000
        ) / 10000;
        v_commission_minor := (
          (v_gross_minor * v_rate) + 5000
        ) / 10000;
        v_net_minor := v_gross_minor - v_commission_minor;
        v_earnings_status := 'pending';
        v_commission_status := 'accrued';
      end if;
    end if;
  end if;

  insert into public.call_charges (
    call_id, caller_id, callee_id, price_per_minute, billed_seconds,
    computed_coins, charged_coins, shortfall_coins,
    bonus_coins_spent, purchased_coins_spent,
    commission_rate_bps, usd_per_coin_micros, earnings_status
  )
  values (
    v_call.id, v_call.caller_id, v_call.callee_id, v_call.price_per_minute,
    p_billed_seconds, v_computed::integer, v_charged::integer, v_shortfall::integer,
    v_bonus_used::integer, v_purchased_used::integer,
    v_rate, v_settings.usd_per_coin_micros, v_earnings_status
  )
  returning * into v_charge;

  if v_bonus_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, call_charge_id, idempotency_key
    )
    values (
      v_call.caller_id, 'call_spend', 'bonus', -v_bonus_used,
      v_wallet.bonus_coins, v_wallet.bonus_coins - v_bonus_used,
      'completed', v_charge.id, 'call:' || v_charge.id::text || ':spend:bonus'
    );
  end if;

  if v_purchased_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, call_charge_id, idempotency_key
    )
    values (
      v_call.caller_id, 'call_spend', 'purchased', -v_purchased_used,
      v_wallet.purchased_coins, v_wallet.purchased_coins - v_purchased_used,
      'completed', v_charge.id, 'call:' || v_charge.id::text || ':spend:purchased'
    );
  end if;

  if v_charged > 0 then
    update public.coin_wallets
    set
      purchased_coins = purchased_coins - v_purchased_used,
      bonus_coins = bonus_coins - v_bonus_used,
      spent_coins = spent_coins + v_charged,
      updated_at = now()
    where user_id = v_call.caller_id;

    insert into public.earnings_ledger (
      user_id, call_charge_id, entry_type, gross_coins, commission_coins, net_coins,
      commission_rate_bps, usd_per_coin_micros,
      gross_minor, commission_minor, net_minor, status
    )
    values (
      v_call.callee_id, v_charge.id, 'call_earning', v_charged,
      v_commission_coins, v_net_coins,
      v_rate, v_settings.usd_per_coin_micros,
      v_gross_minor, v_commission_minor, v_net_minor, v_earnings_status
    );

    insert into public.commission_ledger (
      call_charge_id, callee_id, gross_coins, commission_coins,
      commission_rate_bps, gross_minor, commission_minor, status
    )
    values (
      v_charge.id, v_call.callee_id, v_charged, v_commission_coins,
      v_rate, v_gross_minor, v_commission_minor,
      v_commission_status
    );

    if v_earnings_status = 'pending' then
      perform public.ensure_finance_accounts(v_call.callee_id);
      update public.earnings_wallets
      set
        pending_minor = pending_minor + coalesce(v_net_minor, 0),
        updated_at = now()
      where user_id = v_call.callee_id;
    end if;
  end if;

  update public.calls
  set charged_coins = v_charged::integer, call_charge_id = v_charge.id
  where id = v_call.id;
end;
$function$;


CREATE OR REPLACE FUNCTION public.send_call_gift(p_call_id uuid, p_gift_id text, p_quantity integer DEFAULT 1, p_idempotency_key text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
    v_bonus_used := greatest(least(greatest(v_wallet.bonus_coins, 0), v_total), 0);
    v_purchased_used := v_total - v_bonus_used;
  else
    v_purchased_used := greatest(least(greatest(v_wallet.purchased_coins, 0), v_total), 0);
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
$function$;


CREATE OR REPLACE FUNCTION public.send_post_gift(p_post_id uuid, p_gift_id text, p_quantity integer DEFAULT 1, p_idempotency_key text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
    v_bonus_used := greatest(least(greatest(v_wallet.bonus_coins, 0), v_total), 0);
    v_purchased_used := v_total - v_bonus_used;
  else
    v_purchased_used := greatest(least(greatest(v_wallet.purchased_coins, 0), v_total), 0);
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
$function$;


CREATE OR REPLACE FUNCTION public.private_photo_purchase(p_photo_id uuid, p_idempotency_key text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := public.feed_active_user();
  v_photo public.private_photos;
  v_existing public.private_photo_purchases;
  v_key text := left(
    coalesce(nullif(btrim(p_idempotency_key), ''), gen_random_uuid()::text),
    120
  );
  v_wallet public.coin_wallets;
  v_seller_wallet public.coin_wallets;
  v_settings public.finance_settings;
  v_price bigint;
  v_seller_coins bigint;
  v_commission_coins bigint;
  v_bonus_used bigint := 0;
  v_purchased_used bigint := 0;
  v_available bigint;
  v_purchase public.private_photo_purchases;
  v_buyer_username text;
  v_seller_lang text;
  v_title text;
  v_body text;
begin
  if public.feed_is_restricted(v_uid) then
    raise exception 'forbidden';
  end if;
  if p_photo_id is null then
    raise exception 'photo_not_found';
  end if;

  -- Aynı istemci anahtarıyla yeniden deneme: yeni bir mali hareket olmaz.
  select * into v_existing
  from public.private_photo_purchases
  where idempotency_key = v_key;
  if found then
    if v_existing.buyer_id = v_uid and v_existing.photo_id = p_photo_id then
      return public.private_photo_receipt_json(v_existing.id, v_uid);
    end if;
    raise exception 'idempotency_conflict';
  end if;

  -- İlan satırı kilidi: eşzamanlı iki alıcıdan yalnızca ilki ilerler.
  select * into v_photo from public.private_photos where id = p_photo_id for update;
  if not found then
    raise exception 'photo_not_found';
  end if;
  if v_photo.seller_id = v_uid then
    raise exception 'cannot_buy_own';
  end if;
  if v_photo.status = 'sold' then
    if v_photo.buyer_id = v_uid then
      select * into v_purchase
      from public.private_photo_purchases
      where photo_id = p_photo_id;
      if found and v_purchase.buyer_id = v_uid then
        return public.private_photo_receipt_json(v_purchase.id, v_uid);
      end if;
    end if;
    raise exception 'already_sold';
  end if;
  if v_photo.status <> 'active' then
    raise exception 'not_available';
  end if;

  if not exists (
    select 1 from public.profiles_private pp
    where pp.user_id = v_photo.seller_id and pp.status = 'active'
  ) then
    raise exception 'not_available';
  end if;
  if public.feed_blocked(v_uid, v_photo.seller_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_price := v_photo.price_coins::bigint;
  -- Komisyon yalnızca burada hesaplanır: satıcı %60, Sigo %40 (kuruş yok).
  v_seller_coins := (v_price * 60) / 100;
  v_commission_coins := v_price - v_seller_coins;

  perform public.ensure_finance_accounts(v_uid);
  perform public.ensure_finance_accounts(v_photo.seller_id);

  -- Deterministik kilit sırası (deadlock önleme): iki cüzdan da kilitlenir.
  perform 1
  from public.coin_wallets
  where user_id in (v_uid, v_photo.seller_id)
  order by user_id
  for update;

  select * into v_wallet from public.coin_wallets where user_id = v_uid;
  select * into v_seller_wallet from public.coin_wallets where user_id = v_photo.seller_id;

  v_available := v_wallet.purchased_coins + v_wallet.bonus_coins;
  if v_available < v_price then
    raise exception 'insufficient_balance';
  end if;

  select * into v_settings from public.finance_settings where id = 1;
  if coalesce(v_settings.bonus_spend_first, true) then
    v_bonus_used := greatest(least(greatest(v_wallet.bonus_coins, 0), v_price), 0);
    v_purchased_used := v_price - v_bonus_used;
  else
    v_purchased_used := greatest(least(greatest(v_wallet.purchased_coins, 0), v_price), 0);
    v_bonus_used := v_price - v_purchased_used;
  end if;

  begin
    insert into public.private_photo_purchases (
      photo_id, buyer_id, seller_id, price_coins, seller_coins, commission_coins,
      seller_share_bps, bonus_coins_spent, purchased_coins_spent, idempotency_key
    )
    values (
      p_photo_id, v_uid, v_photo.seller_id, v_price::integer,
      v_seller_coins::integer, v_commission_coins::integer,
      6000, v_bonus_used::integer, v_purchased_used::integer, v_key
    )
    returning * into v_purchase;
  exception when unique_violation then
    select * into v_existing
    from public.private_photo_purchases
    where idempotency_key = v_key;
    if found and v_existing.buyer_id = v_uid and v_existing.photo_id = p_photo_id then
      return public.private_photo_receipt_json(v_existing.id, v_uid);
    end if;
    raise;
  end;

  if v_bonus_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, private_photo_id, idempotency_key
    )
    values (
      v_uid, 'private_photo_purchase', 'bonus', -v_bonus_used,
      v_wallet.bonus_coins, v_wallet.bonus_coins - v_bonus_used,
      'completed', p_photo_id,
      'private_photo:' || p_photo_id::text || ':buyer:bonus'
    );
  end if;

  if v_purchased_used > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, private_photo_id, idempotency_key
    )
    values (
      v_uid, 'private_photo_purchase', 'purchased', -v_purchased_used,
      v_wallet.purchased_coins, v_wallet.purchased_coins - v_purchased_used,
      'completed', p_photo_id,
      'private_photo:' || p_photo_id::text || ':buyer:purchased'
    );
  end if;

  insert into public.coin_ledger (
    user_id, entry_type, coin_kind, delta, balance_before, balance_after,
    status, private_photo_id, idempotency_key
  )
  values (
    v_photo.seller_id, 'private_photo_sale', 'bonus', v_seller_coins,
    v_seller_wallet.bonus_coins, v_seller_wallet.bonus_coins + v_seller_coins,
    'completed', p_photo_id,
    'private_photo:' || p_photo_id::text || ':seller'
  );

  update public.coin_wallets
     set purchased_coins = purchased_coins - v_purchased_used,
         bonus_coins = bonus_coins - v_bonus_used,
         spent_coins = spent_coins + v_price,
         updated_at = now()
   where user_id = v_uid;

  update public.coin_wallets
     set bonus_coins = bonus_coins + v_seller_coins,
         updated_at = now()
   where user_id = v_photo.seller_id;

  update public.private_photos
     set status = 'sold',
         buyer_id = v_uid,
         sold_at = now(),
         updated_at = now()
   where id = p_photo_id;

  -- Satıcıya uygulama içi bildirim + (cihazı varsa) push kuyruğu.
  -- Buraya yalnızca yeni satışta gelinir; yukarıdaki erken dönüşler
  -- idempotent tekrarlarda bildirim üretmez.
  if public.notifications_enabled(v_photo.seller_id, 'private_photo_sale') then
    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, group_key, preview_url, data
    )
    values (
      v_photo.seller_id,
      'private_photo_sale',
      v_uid,
      'private_photo',
      p_photo_id,
      'private_photo_sale:' || v_purchase.id::text,
      nullif(v_photo.preview_url, ''),
      jsonb_build_object(
        'photo_id', p_photo_id,
        'purchase_id', v_purchase.id,
        'buyer_id', v_uid,
        'price_coins', v_price::integer,
        'seller_coins', v_seller_coins::integer
      )
    );

    if exists (
      select 1 from public.push_devices d
      where d.user_id = v_photo.seller_id and not d.disabled
    ) then
      select pr.username into v_buyer_username
      from public.profiles pr
      where pr.id = v_uid;

      select pp.language into v_seller_lang
      from public.profiles_private pp
      where pp.user_id = v_photo.seller_id;
      v_seller_lang := coalesce(nullif(v_seller_lang, ''), 'en');

      v_title := case
        when v_seller_lang = 'tr' then 'Özel fotoğrafın satıldı'
        else 'Your private photo was purchased'
      end;
      v_body := case
        when v_seller_lang = 'tr' then
          '@' || coalesce(nullif(v_buyer_username, ''), 'Bir kullanıcı')
          || ' özel resmini satın aldı.'
        else
          '@' || coalesce(nullif(v_buyer_username, ''), 'A user')
          || ' purchased your private photo.'
      end;

      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_photo.seller_id,
        'private_photo_sale',
        'private_photo_sale:' || v_purchase.id::text,
        jsonb_build_object(
          'title', v_title,
          'body', v_body,
          'data', jsonb_build_object(
            'deep_link', '/private-photos/sales',
            'type', 'private_photo_sale',
            'photo_id', p_photo_id::text,
            'purchase_id', v_purchase.id::text
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end if;

  return public.private_photo_receipt_json(v_purchase.id, v_uid);
end;
$function$;


CREATE OR REPLACE FUNCTION public.unlock_call_voice(p_call_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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


CREATE OR REPLACE FUNCTION public.purchase_avatar_frame(p_frame_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_frame public.avatar_frames;
  v_wallet public.coin_wallets;
  v_inserted integer;
  v_bonus_spent integer := 0;
  v_purchased_spent integer := 0;
  v_price integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_frame from public.avatar_frames where id = p_frame_id for update;
  if not found or not v_frame.is_active then
    raise exception 'frame_unavailable';
  end if;
  if v_frame.level_code is not null then
    raise exception 'level_reward_only';
  end if;
  v_price := v_frame.price_coins;
  if v_price is null or v_price <= 0 then
    raise exception 'frame_not_for_sale';
  end if;
  if exists (
    select 1 from public.user_avatar_frames
    where user_id = v_uid and frame_id = p_frame_id
  ) then
    raise exception 'already_owned';
  end if;

  perform public.ensure_finance_accounts(v_uid);
  select * into v_wallet from public.coin_wallets where user_id = v_uid for update;
  if v_wallet.purchased_coins + v_wallet.bonus_coins < v_price then
    raise exception 'insufficient_coin_balance';
  end if;

  insert into public.user_avatar_frames (user_id, frame_id, source, price_paid_coins)
  values (v_uid, p_frame_id, 'purchase', v_price)
  on conflict (user_id, frame_id) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    raise exception 'already_owned';
  end if;

  v_bonus_spent := greatest(least(greatest(v_wallet.bonus_coins, 0), v_price), 0)::integer;
  v_purchased_spent := v_price - v_bonus_spent;

  if v_bonus_spent > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, frame_id, idempotency_key
    )
    values (
      v_uid, 'frame_purchase', 'bonus', -v_bonus_spent,
      v_wallet.bonus_coins, v_wallet.bonus_coins - v_bonus_spent,
      'completed', p_frame_id,
      'frame:' || v_uid::text || ':' || p_frame_id::text || ':bonus'
    );
  end if;

  if v_purchased_spent > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, frame_id, idempotency_key
    )
    values (
      v_uid, 'frame_purchase', 'purchased', -v_purchased_spent,
      v_wallet.purchased_coins, v_wallet.purchased_coins - v_purchased_spent,
      'completed', p_frame_id,
      'frame:' || v_uid::text || ':' || p_frame_id::text || ':purchased'
    );
  end if;

  update public.coin_wallets
  set
    bonus_coins = bonus_coins - v_bonus_spent,
    purchased_coins = purchased_coins - v_purchased_spent,
    spent_coins = spent_coins + v_price,
    updated_at = now()
  where user_id = v_uid
  returning * into v_wallet;

  return jsonb_build_object(
    'frame_id', p_frame_id,
    'price_paid', v_price,
    'bonus_balance', v_wallet.bonus_coins,
    'purchased_balance', v_wallet.purchased_coins,
    'total_balance', v_wallet.bonus_coins + v_wallet.purchased_coins
  );
end;
$function$;


CREATE OR REPLACE FUNCTION public.admin_adjust_coin_wallet(p_user_id uuid, p_purchased_delta bigint, p_bonus_delta bigint, p_reason text, p_idempotency_key text DEFAULT NULL::text)
 RETURNS coin_wallets
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_wallet public.coin_wallets;
  v_key text;
  v_before jsonb;
begin
  perform public.admin_require('finance.adjust');
  if p_user_id is null then
    raise exception 'invalid_adjustment';
  end if;
  if coalesce(p_purchased_delta, 0) = 0 and coalesce(p_bonus_delta, 0) = 0 then
    raise exception 'invalid_adjustment';
  end if;
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'invalid_adjustment';
  end if;

  perform public.ensure_finance_accounts(p_user_id);
  select * into v_wallet
  from public.coin_wallets
  where user_id = p_user_id
  for update;

  v_before := jsonb_build_object(
    'purchased_coins', v_wallet.purchased_coins,
    'bonus_coins', v_wallet.bonus_coins
  );

  -- Pozitif düzeltmeler iade borcunu kapatabilir; negatif düzeltme bakiyeyi
  -- mevcut negatifin altına düşüremez.
  if (
       coalesce(p_purchased_delta, 0) < 0
       and v_wallet.purchased_coins + p_purchased_delta < least(v_wallet.purchased_coins, 0)
     )
     or (
       coalesce(p_bonus_delta, 0) < 0
       and v_wallet.bonus_coins + p_bonus_delta < least(v_wallet.bonus_coins, 0)
     ) then
    raise exception 'insufficient_coin_balance';
  end if;

  v_key := coalesce(
    nullif(trim(p_idempotency_key), ''),
    'admin:' || gen_random_uuid()::text
  );

  if coalesce(p_purchased_delta, 0) <> 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, idempotency_key
    )
    values (
      p_user_id, 'admin_adjustment', 'purchased', p_purchased_delta,
      v_wallet.purchased_coins, v_wallet.purchased_coins + p_purchased_delta,
      'completed', v_key || ':purchased'
    );
  end if;

  if coalesce(p_bonus_delta, 0) <> 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, idempotency_key
    )
    values (
      p_user_id, 'admin_adjustment', 'bonus', p_bonus_delta,
      v_wallet.bonus_coins, v_wallet.bonus_coins + p_bonus_delta,
      'completed', v_key || ':bonus'
    );
  end if;

  update public.coin_wallets
  set
    purchased_coins = purchased_coins + coalesce(p_purchased_delta, 0),
    bonus_coins = bonus_coins + coalesce(p_bonus_delta, 0),
    updated_at = now()
  where user_id = p_user_id
  returning * into v_wallet;

  insert into public.finance_audit_log (actor_id, action, target_user_id, entity, entity_id, details)
  values (
    (select auth.uid()), 'coin_wallet_adjusted', p_user_id, 'coin_wallets', p_user_id,
    jsonb_build_object(
      'purchased_delta', p_purchased_delta,
      'bonus_delta', p_bonus_delta,
      'reason', p_reason
    )
  );

  perform public.admin_log(
    'coin_wallet_adjusted', 'coin_wallets', p_user_id::text,
    v_before,
    jsonb_build_object(
      'purchased_coins', v_wallet.purchased_coins,
      'bonus_coins', v_wallet.bonus_coins
    ),
    p_reason
  );

  return v_wallet;
end;
$function$;


notify pgrst, 'reload schema';
