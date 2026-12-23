-- Coin iade / kazanç geri alma (clawback) sisteminin tamamlanması.
--
-- 1) Yetki: admin iade ve önizleme akışı artık yalnızca is_admin() ile değil,
--    finance.adjust izniyle de çalışır; sunucu tarafı (service_role / doğrudan
--    postgres oturumu) auth.uid() admin claim'i aramadan çağırabilir. Böylece
--    refund_payment sarmalayıcısı service_role üzerinden gerçekten çalışır.
-- 2) ACL sızıntısı: eski varsayılan PUBLIC grant'i nedeniyle anon rolünün
--    çalıştırabildiği iade/bildirim fonksiyonları sıkılaştırılır.
-- 3) Yönetici paneli için mevcut clawback kayıtlarını listeleyen RPC eklenir.

create or replace function public.coin_refund_actor_allowed()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_admin()
      or public.admin_has_permission('finance.adjust')
      or coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') = 'service_role'
      or session_user in ('postgres', 'supabase_admin');
$$;

revoke all on function public.coin_refund_actor_allowed() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- İade önizlemesi (yetki güncellendi)
-- ---------------------------------------------------------------------------

create or replace function public.admin_preview_coin_refund(p_payment_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment public.payments;
  v_wallet public.coin_wallets;
  v_alloc jsonb;
  v_spent_purchased bigint := 0;
  v_spent_bonus bigint := 0;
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

  select jsonb_agg(t order by t.coins_spent desc)
  into v_alloc
  from (
    select
      pl.earner_id,
      sum(pl.coins_clawable)::bigint as coins_spent,
      sum(pl.minor_due)::bigint as minor_due,
      sum(pl.commission_absorbed)::bigint as commission_absorbed,
      count(*)::int as charge_count,
      bool_or(pl.released) as any_released
    from public.refund_clawback_plan(p_payment_id) pl
    group by pl.earner_id
  ) t;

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
    'recoverable_purchased_coins', greatest(
      least(v_payment.base_coins - v_spent_purchased,
            coalesce(v_wallet.purchased_coins, 0)), 0),
    'recoverable_bonus_coins', greatest(
      least(v_payment.bonus_coins - v_spent_bonus,
            coalesce(v_wallet.bonus_coins, 0)), 0),
    'earners', coalesce(v_alloc, '[]'::jsonb)
  );
end;
$$;

revoke all on function public.admin_preview_coin_refund(uuid) from public, anon;
grant execute on function public.admin_preview_coin_refund(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Admin iade + kazanç geri alma akışı (yetki güncellendi)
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
as $$
declare
  v_admin uuid := auth.uid();
  v_payment public.payments;
  v_wallet public.coin_wallets;
  v_refund public.payment_refunds;
  v_refund_id uuid;
  v_ref text := btrim(coalesce(p_provider_refund_id, ''));
  v_spent_purchased bigint := 0;
  v_spent_bonus bigint := 0;
  v_take_purchased bigint := 0;
  v_take_bonus bigint := 0;
  v_earner record;
  v_plan record;
  v_pending bigint := 0;
  v_available bigint := 0;
  v_from_pending bigint := 0;
  v_from_available bigint := 0;
  v_from_debt bigint := 0;
  v_draw_pending bigint := 0;
  v_draw_available bigint := 0;
  v_draw_debt bigint := 0;
  v_earner_coins bigint := 0;
  v_earner_minor bigint := 0;
  v_total_coins bigint := 0;
  v_total_minor bigint := 0;
  v_total_debt bigint := 0;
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

  v_take_purchased := greatest(
    least(v_payment.base_coins - v_spent_purchased, v_wallet.purchased_coins), 0);
  v_take_bonus := greatest(
    least(v_payment.bonus_coins - v_spent_bonus, v_wallet.bonus_coins), 0);

  if v_take_purchased > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, payment_id, idempotency_key
    )
    values (
      v_payment.user_id, 'refund', 'purchased', -v_take_purchased,
      v_wallet.purchased_coins, v_wallet.purchased_coins - v_take_purchased,
      'completed', v_payment.id, 'refund:' || v_ref || ':purchase'
    );
  end if;
  if v_take_bonus > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, payment_id, idempotency_key
    )
    values (
      v_payment.user_id, 'refund', 'bonus', -v_take_bonus,
      v_wallet.bonus_coins, v_wallet.bonus_coins - v_take_bonus,
      'completed', v_payment.id, 'refund:' || v_ref || ':bonus'
    );
  end if;

  update public.coin_wallets
  set purchased_coins = purchased_coins - v_take_purchased,
      bonus_coins = bonus_coins - v_take_bonus,
      updated_at = now()
  where user_id = v_payment.user_id;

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
    v_draw_debt := 0;
    v_earner_coins := 0;
    v_earner_minor := 0;

    for v_plan in
      select * from public.refund_clawback_plan(p_payment_id) pl
      where pl.earner_id = v_earner.earner_id and pl.minor_due > 0
      order by pl.released, pl.minor_due desc
    loop
      v_from_pending := 0;
      v_from_available := 0;
      v_from_debt := 0;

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

      if v_plan.minor_due > v_from_pending + v_from_available then
        v_from_debt := v_plan.minor_due - v_from_pending - v_from_available;
      end if;

      v_draw_pending := v_draw_pending + v_from_pending;
      v_draw_available := v_draw_available + v_from_available;
      v_draw_debt := v_draw_debt + v_from_debt;
      v_earner_coins := v_earner_coins + v_plan.coins_clawable;
      v_earner_minor := v_earner_minor + v_plan.minor_due;

      insert into public.earnings_clawbacks (
        payment_id, refund_id, caller_id, earner_id, call_charge_id,
        earnings_ledger_id, coins_clawed, minor_clawed,
        applied_pending, applied_available, applied_receivable,
        commission_absorbed_minor
      )
      values (
        v_payment.id, v_refund_id, v_payment.user_id, v_earner.earner_id,
        v_plan.call_charge_id, v_plan.earnings_ledger_id,
        v_plan.coins_clawable, v_plan.minor_due,
        v_from_pending, v_from_available, v_from_debt,
        v_plan.commission_absorbed
      );
    end loop;

    update public.earnings_wallets
    set pending_minor = greatest(pending_minor - v_draw_pending, 0),
        available_minor = greatest(available_minor - v_draw_available, 0),
        receivable_minor = receivable_minor + v_draw_debt,
        updated_at = now()
    where user_id = v_earner.earner_id;

    v_total_coins := v_total_coins + v_earner_coins;
    v_total_minor := v_total_minor + v_earner_minor;
    v_total_debt := v_total_debt + v_draw_debt;

    perform public.notify_finance(
      v_earner.earner_id, 'refund_clawback',
      jsonb_build_object(
        'coins', v_earner_coins,
        'amount_minor', v_earner_minor,
        'currency', v_payment.currency,
        'payment_id', v_payment.id,
        'receivable_minor', v_draw_debt,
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

    v_details := v_details || jsonb_build_object(
      'earner_id', v_earner.earner_id,
      'coins', v_earner_coins,
      'minor', v_earner_minor,
      'pending', v_draw_pending,
      'available', v_draw_available,
      'receivable', v_draw_debt
    );
  end loop;

  perform public.notify_finance(
    v_payment.user_id, 'coin_payment_refunded',
    jsonb_build_object(
      'amount_minor', v_payment.amount_minor,
      'currency', v_payment.currency,
      'coins_removed', v_take_purchased + v_take_bonus,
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
        'purchased', v_take_purchased, 'bonus', v_take_bonus),
      'clawed_coins', v_total_coins,
      'clawed_minor', v_total_minor,
      'new_receivable_minor', v_total_debt,
      'earners', v_details
    )
  );

  return jsonb_build_object(
    'ok', true,
    'payment_id', v_payment.id,
    'refund_id', v_refund_id,
    'wallet_deducted', jsonb_build_object(
      'purchased', v_take_purchased, 'bonus', v_take_bonus),
    'clawed_coins', v_total_coins,
    'clawed_minor', v_total_minor,
    'receivable_minor', v_total_debt,
    'earners', v_details
  );
end;
$$;

revoke all on function public.admin_refund_coin_payment(uuid, text, text) from public, anon;
grant execute on function public.admin_refund_coin_payment(uuid, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Bir ödemenin mevcut clawback kayıtları (iade edilmiş ödemelerde gösterim)
-- ---------------------------------------------------------------------------

create or replace function public.admin_payment_refund_clawbacks(p_payment_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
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
    'commission_absorbed_minor', ec.commission_absorbed_minor,
    'created_at', ec.created_at
  ) order by ec.created_at desc), '[]'::jsonb)
  into v_rows
  from public.earnings_clawbacks ec
  left join public.profiles p on p.id = ec.earner_id
  where ec.payment_id = p_payment_id;

  return jsonb_build_object('payment_id', p_payment_id, 'rows', v_rows);
end;
$$;

revoke all on function public.admin_payment_refund_clawbacks(uuid) from public, anon;
grant execute on function public.admin_payment_refund_clawbacks(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Kalan fonksiyonlarda ACL sıkılaştırması
-- ---------------------------------------------------------------------------

revoke all on function public.my_earnings_receivable() from public, anon;
grant execute on function public.my_earnings_receivable() to authenticated, service_role;

revoke all on function public.block_withdrawal_with_receivable() from public, anon, authenticated;

notify pgrst, 'reload schema';
