begin;

-- FAZ 8: yönetim paneli işlemleri. Her işlem sunucuda izin + denetim ile yürür.

create or replace function public.admin_current_role()
returns public.admin_role
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select role
  from public.admin_members
  where user_id = (select auth.uid()) and active
  limit 1;
$$;

revoke all on function public.admin_current_role() from public;

-- ---------------------------------------------------------------- kullanıcılar

create or replace function public.admin_set_user_status(
  p_user_id uuid,
  p_status public.account_status,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_before public.account_status;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_is_admin boolean;
begin
  perform public.admin_require('users.manage');
  if p_user_id is null or p_status is null then
    raise exception 'invalid_user_update';
  end if;
  if p_user_id = v_uid then
    raise exception 'cannot_modify_self';
  end if;

  select exists (
    select 1 from public.admin_members where user_id = p_user_id
  ) into v_is_admin;
  if v_is_admin and public.admin_current_role() <> 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select status into v_before from public.profiles_private where user_id = p_user_id;
  if not found then
    raise exception 'user_not_found';
  end if;
  if v_before = p_status then
    return jsonb_build_object('user_id', p_user_id, 'status', p_status);
  end if;

  if p_status in ('suspended', 'restricted', 'closed')
     and (v_reason is null or char_length(v_reason) < 3) then
    raise exception 'reason_required';
  end if;

  if p_status = 'closed' and exists (
    select 1 from public.withdrawal_requests
    where user_id = p_user_id
      and status in ('pending', 'under_review', 'approved', 'processing')
  ) then
    raise exception 'user_has_pending_withdrawals';
  end if;

  update public.profiles_private
  set status = p_status
  where user_id = p_user_id;

  perform public.admin_log(
    'user_status_changed',
    'profiles_private',
    p_user_id::text,
    jsonb_build_object('status', v_before::text),
    jsonb_build_object('status', p_status::text),
    v_reason
  );

  return jsonb_build_object('user_id', p_user_id, 'status', p_status);
end;
$$;

revoke all on function public.admin_set_user_status(uuid, public.account_status, text) from public;
grant execute on function public.admin_set_user_status(uuid, public.account_status, text) to authenticated;

-- ------------------------------------------------------------- coin paketleri

create or replace function public.admin_list_coin_packages()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows jsonb;
begin
  perform public.admin_require('coin_packages.view');

  select coalesce(jsonb_agg(to_jsonb(t) order by t.sort_order), '[]'::jsonb)
  into v_rows
  from (
    select
      cp.id, cp.code, cp.name, cp.price_minor, cp.currency,
      cp.base_coins, cp.bonus_coins, cp.total_coins,
      cp.active, cp.sort_order, cp.highlighted, cp.store_product_id,
      cp.created_at, cp.updated_at,
      (select count(*) from public.payments p where p.package_id = cp.id and p.status = 'paid') as paid_purchase_count
    from public.coin_packages cp
  ) t;

  return jsonb_build_object('rows', v_rows);
end;
$$;

revoke all on function public.admin_list_coin_packages() from public;
grant execute on function public.admin_list_coin_packages() to authenticated;

create or replace function public.admin_upsert_coin_package(
  p_id uuid default null,
  p_code text default null,
  p_name text default null,
  p_price_minor integer default null,
  p_base_coins integer default null,
  p_bonus_coins integer default 0,
  p_active boolean default true,
  p_sort_order smallint default null,
  p_highlighted boolean default false,
  p_store_product_id text default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_name text := btrim(coalesce(p_name, ''));
  v_store text := nullif(btrim(coalesce(p_store_product_id, '')), '');
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
  v_row public.coin_packages;
  v_sort smallint;
begin
  perform public.admin_require('coin_packages.manage');

  if v_code !~ '^[a-z0-9_]{3,24}$' then
    raise exception 'invalid_package_code';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 60 then
    raise exception 'invalid_package_name';
  end if;
  if p_price_minor is null or p_price_minor <= 0 then
    raise exception 'invalid_package_price';
  end if;
  if p_base_coins is null or p_base_coins <= 0 then
    raise exception 'invalid_package_coins';
  end if;
  if coalesce(p_bonus_coins, 0) < 0 then
    raise exception 'invalid_package_bonus';
  end if;
  if v_store is not null and char_length(v_store) > 200 then
    raise exception 'invalid_store_product_id';
  end if;

  if p_id is null then
    if exists (select 1 from public.coin_packages where code = v_code) then
      raise exception 'package_code_exists';
    end if;
    v_sort := coalesce(
      p_sort_order,
      (select (coalesce(max(sort_order), 0) + 10)::smallint from public.coin_packages)
    );

    insert into public.coin_packages (
      code, name, price_minor, base_coins, bonus_coins,
      active, sort_order, highlighted, store_product_id
    )
    values (
      v_code, v_name, p_price_minor, p_base_coins, coalesce(p_bonus_coins, 0),
      coalesce(p_active, true), v_sort, coalesce(p_highlighted, false), v_store
    )
    returning * into v_row;

    perform public.admin_log(
      'coin_package_created', 'coin_packages', v_row.id::text,
      null, to_jsonb(v_row), v_reason
    );
  else
    select to_jsonb(cp) into v_before from public.coin_packages cp where cp.id = p_id;
    if v_before is null then
      raise exception 'package_not_found';
    end if;
    if exists (select 1 from public.coin_packages where code = v_code and id <> p_id) then
      raise exception 'package_code_exists';
    end if;
    if v_reason is null and (
      (v_before ->> 'price_minor')::integer <> p_price_minor
      or (v_before ->> 'base_coins')::integer <> p_base_coins
      or (v_before ->> 'bonus_coins')::integer <> coalesce(p_bonus_coins, 0)
    ) then
      raise exception 'reason_required';
    end if;

    update public.coin_packages
    set code = v_code,
        name = v_name,
        price_minor = p_price_minor,
        base_coins = p_base_coins,
        bonus_coins = coalesce(p_bonus_coins, 0),
        active = coalesce(p_active, true),
        sort_order = coalesce(p_sort_order, sort_order),
        highlighted = coalesce(p_highlighted, false),
        store_product_id = v_store
    where id = p_id
    returning * into v_row;

    perform public.admin_log(
      'coin_package_updated', 'coin_packages', v_row.id::text,
      v_before, to_jsonb(v_row), v_reason
    );
  end if;

  return to_jsonb(v_row);
end;
$$;

revoke all on function public.admin_upsert_coin_package(uuid, text, text, integer, integer, integer, boolean, smallint, boolean, text, text) from public;
grant execute on function public.admin_upsert_coin_package(uuid, text, text, integer, integer, integer, boolean, smallint, boolean, text, text) to authenticated;

-- --------------------------------------------------------------- fiyat limiti

create or replace function public.admin_set_price_limits(
  p_min_call_price smallint,
  p_max_call_price smallint,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
begin
  perform public.admin_require('settings.manage');

  if p_min_call_price is null or p_max_call_price is null then
    raise exception 'invalid_price_limits';
  end if;
  if p_min_call_price < 20 or p_max_call_price > 70 or p_min_call_price > p_max_call_price then
    raise exception 'invalid_price_limits';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select jsonb_build_object('min_call_price', min_call_price, 'max_call_price', max_call_price)
  into v_before
  from public.platform_settings where id = 1;

  update public.platform_settings
  set min_call_price = p_min_call_price, max_call_price = p_max_call_price
  where id = 1;

  perform public.admin_log(
    'price_limits_updated', 'platform_settings', '1',
    v_before,
    jsonb_build_object('min_call_price', p_min_call_price, 'max_call_price', p_max_call_price),
    v_reason
  );

  return jsonb_build_object('min_call_price', p_min_call_price, 'max_call_price', p_max_call_price);
end;
$$;

revoke all on function public.admin_set_price_limits(smallint, smallint, text) from public;
grant execute on function public.admin_set_price_limits(smallint, smallint, text) to authenticated;

-- ------------------------------------------------------------ sistem ayarları

create or replace function public.admin_get_platform_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_row jsonb;
  v_finance jsonb;
begin
  perform public.admin_require('settings.view');

  select to_jsonb(ps) into v_row from public.platform_settings ps where ps.id = 1;

  select jsonb_build_object(
    'commission_rate_bps', public.commission_rate_at(now()),
    'usd_per_coin_micros', fs.usd_per_coin_micros,
    'bonus_spend_first', fs.bonus_spend_first,
    'min_withdrawal_minor', fs.min_withdrawal_minor,
    'max_withdrawal_minor', fs.max_withdrawal_minor,
    'earnings_hold_hours', fs.earnings_hold_hours,
    'payout_provider', fs.payout_provider,
    'distribution_ready', (
      public.commission_rate_at(now()) is not null and fs.usd_per_coin_micros is not null
    )
  )
  into v_finance
  from public.finance_settings fs where fs.id = 1;

  return jsonb_build_object('platform', v_row, 'finance', v_finance);
end;
$$;

revoke all on function public.admin_get_platform_settings() from public;
grant execute on function public.admin_get_platform_settings() to authenticated;

create or replace function public.admin_update_platform_settings(
  p_default_language text,
  p_support_email text,
  p_maintenance_mode boolean,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_lang text := nullif(btrim(coalesce(p_default_language, '')), '');
  v_email text := nullif(btrim(coalesce(p_support_email, '')), '');
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
  v_after jsonb;
begin
  perform public.admin_require('settings.manage');

  if v_lang is null or v_lang not in (
    'en', 'tr', 'es', 'fil', 'ko', 'zh', 'ar', 'pt', 'hi',
    'ja', 'fr', 'de', 'ru', 'id', 'th', 'ms', 'fa'
  ) then
    raise exception 'invalid_default_language';
  end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'invalid_support_email';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select to_jsonb(ps) into v_before from public.platform_settings ps where ps.id = 1;

  update public.platform_settings
  set default_language = v_lang,
      support_email = v_email,
      maintenance_mode = coalesce(p_maintenance_mode, false)
  where id = 1
  returning to_jsonb(platform_settings) into v_after;

  perform public.admin_log(
    'platform_settings_updated', 'platform_settings', '1',
    v_before, v_after, v_reason
  );

  return v_after;
end;
$$;

revoke all on function public.admin_update_platform_settings(text, text, boolean, text) from public;
grant execute on function public.admin_update_platform_settings(text, text, boolean, text) to authenticated;

-- ---------------------------------------------------------------- komisyon

create or replace function public.admin_schedule_commission(
  p_rate_bps smallint,
  p_effective_from timestamptz,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_id uuid;
  v_before jsonb;
  v_after jsonb;
begin
  perform public.admin_require('commission.manage');

  if p_rate_bps is null or p_rate_bps < 0 or p_rate_bps > 10000 then
    raise exception 'invalid_commission_rate';
  end if;
  if p_effective_from is null or p_effective_from < now() - interval '5 minutes' then
    raise exception 'invalid_effective_date';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  v_before := jsonb_build_object(
    'current_rate_bps', public.commission_rate_at(now()),
    'scheduled', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'rate_bps', h.rate_bps, 'effective_from', h.effective_from
      ) order by h.effective_from), '[]'::jsonb)
      from public.commission_rate_history h
      where h.effective_from > now()
    )
  );

  insert into public.commission_rate_history (rate_bps, effective_from, reason, created_by)
  values (p_rate_bps, p_effective_from, v_reason, (select auth.uid()))
  returning id into v_id;

  -- Yürürlüğe giren oran eski okuma yollarıyla tutarlı kalsın.
  if p_effective_from <= now() + interval '5 seconds' then
    update public.finance_settings set commission_rate_bps = p_rate_bps where id = 1;
  end if;

  v_after := jsonb_build_object(
    'id', v_id,
    'rate_bps', p_rate_bps,
    'effective_from', p_effective_from
  );

  insert into public.finance_audit_log (actor_id, action, entity, entity_id, details)
  values (
    (select auth.uid()), 'commission_scheduled', 'commission_rate_history', v_id,
    jsonb_build_object('rate_bps', p_rate_bps, 'effective_from', p_effective_from, 'reason', v_reason)
  );

  perform public.admin_log(
    'commission_scheduled', 'commission_rate_history', v_id::text,
    v_before, v_after, v_reason
  );

  return v_after;
end;
$$;

revoke all on function public.admin_schedule_commission(smallint, timestamptz, text) from public;
grant execute on function public.admin_schedule_commission(smallint, timestamptz, text) to authenticated;

create or replace function public.admin_set_usd_per_coin(
  p_usd_per_coin_micros bigint,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
  v_after jsonb;
begin
  perform public.admin_require('finance.settings');

  if p_usd_per_coin_micros is not null and p_usd_per_coin_micros <= 0 then
    raise exception 'invalid_usd_per_coin';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select jsonb_build_object(
    'usd_per_coin_micros', fs.usd_per_coin_micros,
    'commission_rate_bps', public.commission_rate_at(now())
  )
  into v_before
  from public.finance_settings fs where fs.id = 1;

  update public.finance_settings
  set usd_per_coin_micros = p_usd_per_coin_micros
  where id = 1;

  v_after := jsonb_build_object(
    'usd_per_coin_micros', p_usd_per_coin_micros,
    'commission_rate_bps', public.commission_rate_at(now())
  );

  insert into public.finance_audit_log (actor_id, action, entity, entity_id, details)
  values (
    (select auth.uid()), 'usd_per_coin_updated', 'finance_settings', null,
    jsonb_build_object('usd_per_coin_micros', p_usd_per_coin_micros, 'reason', v_reason)
  );

  perform public.admin_log(
    'usd_per_coin_updated', 'finance_settings', '1',
    v_before, v_after, v_reason
  );

  return v_after;
end;
$$;

revoke all on function public.admin_set_usd_per_coin(bigint, text) from public;
grant execute on function public.admin_set_usd_per_coin(bigint, text) to authenticated;

-- Eski doğrudan ayar yazıcısı istemciye kapatılır; yeni akış izin + denetimlidir.
revoke all on function public.set_finance_settings(smallint, bigint, boolean) from authenticated;

-- ------------------------------------------------------- çekim parametreleri

create or replace function public.admin_update_payout_settings(
  p_payout_provider text,
  p_earnings_hold_hours integer,
  p_min_withdrawal_minor integer,
  p_max_withdrawal_minor integer,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_provider text := nullif(btrim(coalesce(p_payout_provider, '')), '');
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
  v_after jsonb;
begin
  perform public.admin_require('finance.settings');

  if v_provider is not null and char_length(v_provider) > 40 then
    raise exception 'invalid_payout_provider';
  end if;
  if p_earnings_hold_hours is not null
     and (p_earnings_hold_hours < 0 or p_earnings_hold_hours > 720) then
    raise exception 'invalid_hold_hours';
  end if;
  if p_min_withdrawal_minor is null or p_min_withdrawal_minor < 2000 then
    raise exception 'invalid_min_withdrawal';
  end if;
  if p_max_withdrawal_minor is not null
     and p_max_withdrawal_minor < p_min_withdrawal_minor then
    raise exception 'invalid_max_withdrawal';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select jsonb_build_object(
    'payout_provider', fs.payout_provider,
    'earnings_hold_hours', fs.earnings_hold_hours,
    'min_withdrawal_minor', fs.min_withdrawal_minor,
    'max_withdrawal_minor', fs.max_withdrawal_minor
  )
  into v_before
  from public.finance_settings fs where fs.id = 1;

  update public.finance_settings
  set payout_provider = v_provider,
      earnings_hold_hours = p_earnings_hold_hours,
      min_withdrawal_minor = p_min_withdrawal_minor,
      max_withdrawal_minor = p_max_withdrawal_minor
  where id = 1;

  v_after := jsonb_build_object(
    'payout_provider', v_provider,
    'earnings_hold_hours', p_earnings_hold_hours,
    'min_withdrawal_minor', p_min_withdrawal_minor,
    'max_withdrawal_minor', p_max_withdrawal_minor
  );

  insert into public.finance_audit_log (actor_id, action, entity, entity_id, details)
  values (
    (select auth.uid()), 'payout_settings_updated', 'finance_settings', '1',
    jsonb_build_object('after', v_after, 'reason', v_reason)
  );

  perform public.admin_log(
    'payout_settings_updated', 'finance_settings', '1',
    v_before, v_after, v_reason
  );

  return v_after;
end;
$$;

revoke all on function public.admin_update_payout_settings(text, integer, integer, integer, text) from public;
grant execute on function public.admin_update_payout_settings(text, integer, integer, integer, text) to authenticated;

-- Eski çekim ayarı fonksiyonu yeni izin modeliyle çalışır ve denetlenir.
create or replace function public.set_payout_settings(
  p_payout_provider text,
  p_earnings_hold_hours integer,
  p_min_withdrawal_minor integer,
  p_max_withdrawal_minor integer
)
returns public.finance_settings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_settings public.finance_settings;
  v_provider text := nullif(btrim(coalesce(p_payout_provider, '')), '');
  v_before jsonb;
begin
  perform public.admin_require('finance.settings');

  if v_provider is not null and char_length(v_provider) > 40 then
    raise exception 'invalid_payout_provider';
  end if;
  if p_earnings_hold_hours is not null
     and (p_earnings_hold_hours < 0 or p_earnings_hold_hours > 720) then
    raise exception 'invalid_hold_hours';
  end if;
  if p_min_withdrawal_minor is null or p_min_withdrawal_minor < 2000 then
    raise exception 'invalid_min_withdrawal';
  end if;
  if p_max_withdrawal_minor is not null
     and p_max_withdrawal_minor < p_min_withdrawal_minor then
    raise exception 'invalid_max_withdrawal';
  end if;

  select jsonb_build_object(
    'payout_provider', fs.payout_provider,
    'earnings_hold_hours', fs.earnings_hold_hours,
    'min_withdrawal_minor', fs.min_withdrawal_minor,
    'max_withdrawal_minor', fs.max_withdrawal_minor
  )
  into v_before
  from public.finance_settings fs where fs.id = 1;

  update public.finance_settings
  set payout_provider = v_provider,
      earnings_hold_hours = p_earnings_hold_hours,
      min_withdrawal_minor = p_min_withdrawal_minor,
      max_withdrawal_minor = p_max_withdrawal_minor
  where id = 1
  returning * into v_settings;

  perform public.admin_log(
    'payout_settings_updated', 'finance_settings', '1',
    v_before,
    jsonb_build_object(
      'payout_provider', v_settings.payout_provider,
      'earnings_hold_hours', v_settings.earnings_hold_hours,
      'min_withdrawal_minor', v_settings.min_withdrawal_minor,
      'max_withdrawal_minor', v_settings.max_withdrawal_minor
    ),
    null
  );

  return v_settings;
end;
$$;

-- ------------------------------------------------------ coin düzeltmesi (audit)

create or replace function public.admin_adjust_coin_wallet(
  p_user_id uuid,
  p_purchased_delta bigint,
  p_bonus_delta bigint,
  p_reason text,
  p_idempotency_key text default null
)
returns public.coin_wallets
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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

  if v_wallet.purchased_coins + coalesce(p_purchased_delta, 0) < 0
     or v_wallet.bonus_coins + coalesce(p_bonus_delta, 0) < 0 then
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
$$;

revoke all on function public.admin_adjust_coin_wallet(uuid, bigint, bigint, text, text) from public;
grant execute on function public.admin_adjust_coin_wallet(uuid, bigint, bigint, text, text) to authenticated;

-- -------------------------------------------------------------- KYC inceleme

create or replace function public.admin_review_kyc_verification(
  p_user_id uuid,
  p_status public.kyc_status,
  p_reason text default null,
  p_provider_reference text default null
)
returns public.kyc_verifications
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.kyc_verifications;
  v_before jsonb;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_ref text := nullif(btrim(coalesce(p_provider_reference, '')), '');
  v_kind text;
begin
  perform public.admin_require('kyc.review');
  if p_status not in ('verified', 'rejected', 'resubmission_required') then
    raise exception 'invalid_kyc_status';
  end if;
  if p_status <> 'verified' and v_reason is null then
    raise exception 'kyc_reason_required';
  end if;

  select to_jsonb(kv) into v_before from public.kyc_verifications kv where kv.user_id = p_user_id;

  insert into public.kyc_verifications (
    user_id, status, provider_reference, decision_reason, submitted_at, reviewed_at
  )
  values (p_user_id, p_status, v_ref, v_reason, now(), now())
  on conflict (user_id) do update
  set status = excluded.status,
      provider_reference = excluded.provider_reference,
      decision_reason = excluded.decision_reason,
      submitted_at = coalesce(public.kyc_verifications.submitted_at, now()),
      reviewed_at = now()
  returning * into v_row;

  v_kind := case p_status
    when 'verified' then 'kyc_verified'
    when 'rejected' then 'kyc_rejected'
    else 'kyc_resubmission'
  end;
  perform public.notify_finance(
    p_user_id, v_kind,
    jsonb_build_object('reason', v_reason)
  );

  perform public.admin_log(
    'kyc_reviewed', 'kyc_verifications', p_user_id::text,
    v_before, to_jsonb(v_row), v_reason
  );

  return v_row;
end;
$$;

revoke all on function public.admin_review_kyc_verification(uuid, public.kyc_status, text, text) from public;
grant execute on function public.admin_review_kyc_verification(uuid, public.kyc_status, text, text) to authenticated;

-- ---------------------------------------------------- çekim durum geçişi

create or replace function public.admin_transition_withdrawal(
  p_withdrawal_id uuid,
  p_status public.withdrawal_status,
  p_reason text default null,
  p_provider_reference text default null,
  p_idempotency_key text default null
)
returns public.withdrawal_requests
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_req public.withdrawal_requests;
  v_before jsonb;
  v_settings public.finance_settings;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_ref text := nullif(btrim(coalesce(p_provider_reference, '')), '');
  v_allowed boolean := false;
  v_kind text;
begin
  perform public.admin_require('withdrawals.manage');
  if p_idempotency_key is not null then
    if exists (
      select 1 from public.withdrawal_events where idempotency_key = p_idempotency_key
    ) then
      select * into v_req from public.withdrawal_requests where id = p_withdrawal_id;
      return v_req;
    end if;
  end if;

  select * into v_req
  from public.withdrawal_requests
  where id = p_withdrawal_id
  for update;
  if not found then
    raise exception 'withdrawal_not_found';
  end if;

  v_before := jsonb_build_object(
    'status', v_req.status::text,
    'provider', v_req.provider,
    'provider_reference', v_req.provider_reference
  );

  v_allowed := case v_req.status
    when 'pending' then p_status in ('under_review', 'approved', 'rejected', 'cancelled')
    when 'under_review' then p_status in ('approved', 'rejected', 'cancelled')
    when 'approved' then p_status in ('processing', 'rejected', 'cancelled')
    when 'processing' then p_status in ('completed', 'failed')
    else false
  end;
  if not v_allowed then
    raise exception 'invalid_state_transition';
  end if;

  select * into v_settings from public.finance_settings where id = 1;
  if p_status in ('processing', 'completed') and v_settings.payout_provider is null then
    raise exception 'payout_provider_not_configured';
  end if;
  -- Tamamlanma yalnızca sağlayıcı referansıyla işaretlenir; arayüz bunu
  -- sağlayıcı sonucu olmadan göndermemelidir.
  if p_status = 'completed' and v_ref is null then
    raise exception 'provider_reference_required';
  end if;
  if p_status in ('failed', 'rejected') and v_reason is null then
    raise exception 'withdrawal_reason_required';
  end if;

  if p_status = 'completed' then
    update public.earnings_wallets
    set in_transaction_minor = in_transaction_minor - v_req.amount_minor,
        withdrawn_minor = withdrawn_minor + v_req.amount_minor
    where user_id = v_req.user_id;
  elsif p_status in ('failed', 'rejected', 'cancelled') then
    update public.earnings_wallets
    set in_transaction_minor = in_transaction_minor - v_req.amount_minor,
        available_minor = available_minor + v_req.amount_minor
    where user_id = v_req.user_id;
  end if;

  update public.withdrawal_requests
  set status = p_status,
      provider = case when p_status in ('processing', 'completed')
        then coalesce(provider, v_settings.payout_provider) else provider end,
      provider_reference = coalesce(v_ref, provider_reference),
      failure_reason = case when p_status in ('failed', 'rejected') then v_reason
        else failure_reason end,
      resolved_at = case when p_status in ('completed', 'failed', 'rejected', 'cancelled')
        then now() else resolved_at end
  where id = v_req.id
  returning * into v_req;

  insert into public.withdrawal_events (
    withdrawal_id, user_id, event_type, status, actor_id,
    provider_reference, reason, idempotency_key
  )
  values (
    v_req.id, v_req.user_id, 'admin_' || p_status::text, p_status, v_uid,
    v_ref, v_reason, p_idempotency_key
  );

  insert into public.finance_audit_log (
    actor_id, action, target_user_id, entity, entity_id, details
  )
  values (
    v_uid, 'withdrawal_status_changed', v_req.user_id,
    'withdrawal_requests', v_req.id,
    jsonb_build_object('status', p_status::text, 'reason', v_reason)
  );

  v_kind := case p_status
    when 'under_review' then 'withdrawal_review'
    when 'approved' then 'withdrawal_approved'
    when 'processing' then 'withdrawal_processing'
    when 'completed' then 'withdrawal_completed'
    when 'failed' then 'withdrawal_failed'
    when 'rejected' then 'withdrawal_rejected'
    when 'cancelled' then 'withdrawal_cancelled'
    else null
  end;
  if v_kind is not null then
    perform public.notify_finance(
      v_req.user_id, v_kind,
      jsonb_build_object(
        'withdrawal_id', v_req.id,
        'amount_minor', v_req.amount_minor,
        'reason', v_reason
      )
    );
  end if;

  perform public.admin_log(
    'withdrawal_status_changed', 'withdrawal_requests', v_req.id::text,
    v_before,
    jsonb_build_object(
      'status', v_req.status::text,
      'provider', v_req.provider,
      'provider_reference', v_req.provider_reference
    ),
    v_reason
  );

  return v_req;
end;
$$;

revoke all on function public.admin_transition_withdrawal(uuid, public.withdrawal_status, text, text, text) from public;
grant execute on function public.admin_transition_withdrawal(uuid, public.withdrawal_status, text, text, text) to authenticated;

-- --------------------------------------------------------------- şikayetler

create or replace function public.admin_update_report(
  p_report_id uuid,
  p_status public.report_status,
  p_admin_note text default null,
  p_resolution text default null,
  p_reason text default null
)
returns public.reports
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.reports;
  v_before jsonb;
  v_note text := nullif(btrim(coalesce(p_admin_note, '')), '');
  v_resolution text := nullif(btrim(coalesce(p_resolution, '')), '');
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  perform public.admin_require('reports.manage');
  if p_status not in ('reviewing', 'resolved', 'dismissed', 'closed') then
    raise exception 'invalid_report_status';
  end if;
  if p_status in ('resolved', 'dismissed') and v_resolution is null then
    raise exception 'resolution_required';
  end if;

  select to_jsonb(r) into v_before from public.reports r where r.id = p_report_id;
  if v_before is null then
    raise exception 'report_not_found';
  end if;

  update public.reports
  set status = p_status,
      admin_note = coalesce(v_note, admin_note),
      resolution = coalesce(v_resolution, resolution),
      handled_by = (select auth.uid()),
      resolved_at = case when p_status in ('resolved', 'dismissed', 'closed') then now() else resolved_at end
  where id = p_report_id
  returning * into v_row;

  perform public.admin_log(
    'report_updated', 'reports', p_report_id::text,
    v_before, to_jsonb(v_row), v_reason
  );

  return v_row;
end;
$$;

revoke all on function public.admin_update_report(uuid, public.report_status, text, text, text) from public;
grant execute on function public.admin_update_report(uuid, public.report_status, text, text, text) to authenticated;

-- ------------------------------------------------------------- destek (kullanıcı)

create or replace function public.create_support_ticket(
  p_category public.support_ticket_category,
  p_subject text,
  p_body text
)
returns public.support_tickets
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_subject text := btrim(coalesce(p_subject, ''));
  v_body text := btrim(coalesce(p_body, ''));
  v_ticket public.support_tickets;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_category is null then
    raise exception 'invalid_ticket';
  end if;
  if char_length(v_subject) < 3 or char_length(v_subject) > 120 then
    raise exception 'invalid_ticket_subject';
  end if;
  if char_length(v_body) < 1 or char_length(v_body) > 4000 then
    raise exception 'invalid_ticket_body';
  end if;

  insert into public.support_tickets (user_id, category, subject)
  values (v_uid, p_category, v_subject)
  returning * into v_ticket;

  insert into public.support_ticket_messages (ticket_id, author_id, author_role, body)
  values (v_ticket.id, v_uid, 'user', v_body);

  return v_ticket;
end;
$$;

revoke all on function public.create_support_ticket(public.support_ticket_category, text, text) from public;
grant execute on function public.create_support_ticket(public.support_ticket_category, text, text) to authenticated;

create or replace function public.list_my_support_tickets()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_rows jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.last_message_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      s.id, s.category, s.subject, s.status, s.last_message_at,
      s.created_at, s.updated_at, s.closed_at,
      (select count(*) from public.support_ticket_messages m where m.ticket_id = s.id) as message_count
    from public.support_tickets s
    where s.user_id = v_uid
  ) t;

  return v_rows;
end;
$$;

revoke all on function public.list_my_support_tickets() from public;
grant execute on function public.list_my_support_tickets() to authenticated;

create or replace function public.get_my_support_ticket(p_ticket_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ticket jsonb;
  v_messages jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select to_jsonb(t) into v_ticket
  from (
    select id, category, subject, status, last_message_at, created_at, updated_at, closed_at
    from public.support_tickets
    where id = p_ticket_id and user_id = v_uid
  ) t;

  if v_ticket is null then
    raise exception 'ticket_not_found';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id,
    'author_role', m.author_role,
    'body', m.body,
    'created_at', m.created_at
  ) order by m.created_at), '[]'::jsonb)
  into v_messages
  from public.support_ticket_messages m
  where m.ticket_id = p_ticket_id;

  return jsonb_build_object('ticket', v_ticket, 'messages', v_messages);
end;
$$;

revoke all on function public.get_my_support_ticket(uuid) from public;
grant execute on function public.get_my_support_ticket(uuid) to authenticated;

create or replace function public.reply_to_my_support_ticket(
  p_ticket_id uuid,
  p_body text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_body text := btrim(coalesce(p_body, ''));
  v_status public.support_ticket_status;
  v_message jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if char_length(v_body) < 1 or char_length(v_body) > 4000 then
    raise exception 'invalid_ticket_body';
  end if;

  select status into v_status
  from public.support_tickets
  where id = p_ticket_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'ticket_not_found';
  end if;
  if v_status = 'closed' then
    raise exception 'ticket_closed';
  end if;

  insert into public.support_ticket_messages (ticket_id, author_id, author_role, body)
  values (p_ticket_id, v_uid, 'user', v_body)
  returning to_jsonb(support_ticket_messages) into v_message;

  update public.support_tickets
  set last_message_at = now(),
      status = case when status in ('waiting_user', 'resolved') then 'open' else status end
  where id = p_ticket_id;

  return v_message;
end;
$$;

revoke all on function public.reply_to_my_support_ticket(uuid, text) from public;
grant execute on function public.reply_to_my_support_ticket(uuid, text) to authenticated;

create or replace function public.close_my_support_ticket(p_ticket_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.support_tickets;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  update public.support_tickets
  set status = 'closed', closed_at = now()
  where id = p_ticket_id and user_id = v_uid and status <> 'closed'
  returning * into v_row;

  if v_row.id is null then
    raise exception 'ticket_not_found';
  end if;

  return jsonb_build_object('id', v_row.id, 'status', v_row.status);
end;
$$;

revoke all on function public.close_my_support_ticket(uuid) from public;
grant execute on function public.close_my_support_ticket(uuid) to authenticated;

-- ------------------------------------------------------------- destek (yönetici)

create or replace function public.admin_reply_support_ticket(
  p_ticket_id uuid,
  p_body text,
  p_new_status public.support_ticket_status default 'in_progress',
  p_assign_to_me boolean default true,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_body text := btrim(coalesce(p_body, ''));
  v_ticket public.support_tickets;
  v_before jsonb;
  v_message jsonb;
begin
  perform public.admin_require('support.manage');
  if char_length(v_body) < 1 or char_length(v_body) > 4000 then
    raise exception 'invalid_ticket_body';
  end if;
  if p_new_status not in ('in_progress', 'waiting_user', 'resolved', 'closed') then
    raise exception 'invalid_ticket_status';
  end if;

  select to_jsonb(s) into v_before from public.support_tickets s where s.id = p_ticket_id;
  if v_before is null then
    raise exception 'ticket_not_found';
  end if;
  if v_before ->> 'status' = 'closed' then
    raise exception 'ticket_closed';
  end if;

  insert into public.support_ticket_messages (ticket_id, author_id, author_role, body)
  values (p_ticket_id, v_uid, 'admin', v_body)
  returning to_jsonb(support_ticket_messages) into v_message;

  update public.support_tickets
  set status = p_new_status,
      assigned_to = case when coalesce(p_assign_to_me, true) then v_uid else assigned_to end,
      last_message_at = now(),
      closed_at = case when p_new_status = 'closed' then now() else null end
  where id = p_ticket_id
  returning * into v_ticket;

  perform public.admin_log(
    'support_ticket_replied', 'support_tickets', p_ticket_id::text,
    v_before, to_jsonb(v_ticket), nullif(btrim(coalesce(p_reason, '')), '')
  );

  return jsonb_build_object('message', v_message, 'ticket', to_jsonb(v_ticket));
end;
$$;

revoke all on function public.admin_reply_support_ticket(uuid, text, public.support_ticket_status, boolean, text) from public;
grant execute on function public.admin_reply_support_ticket(uuid, text, public.support_ticket_status, boolean, text) to authenticated;

create or replace function public.admin_assign_support_ticket(
  p_ticket_id uuid,
  p_assigned_to uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ticket public.support_tickets;
  v_before jsonb;
begin
  perform public.admin_require('support.manage');

  if p_assigned_to is not null and not exists (
    select 1 from public.admin_members where user_id = p_assigned_to and active
  ) then
    raise exception 'invalid_assignee';
  end if;

  select to_jsonb(s) into v_before from public.support_tickets s where s.id = p_ticket_id;
  if v_before is null then
    raise exception 'ticket_not_found';
  end if;

  update public.support_tickets
  set assigned_to = p_assigned_to
  where id = p_ticket_id
  returning * into v_ticket;

  perform public.admin_log(
    'support_ticket_assigned', 'support_tickets', p_ticket_id::text,
    v_before, to_jsonb(v_ticket), nullif(btrim(coalesce(p_reason, '')), '')
  );

  return to_jsonb(v_ticket);
end;
$$;

revoke all on function public.admin_assign_support_ticket(uuid, uuid, text) from public;
grant execute on function public.admin_assign_support_ticket(uuid, uuid, text) to authenticated;

create or replace function public.admin_list_support_assignees()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows jsonb;
begin
  perform public.admin_require('support.view');

  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', am.user_id,
    'username', p.username,
    'role', am.role
  ) order by p.username), '[]'::jsonb)
  into v_rows
  from public.admin_members am
  join public.profiles p on p.id = am.user_id
  where am.active;

  return v_rows;
end;
$$;

revoke all on function public.admin_list_support_assignees() from public;
grant execute on function public.admin_list_support_assignees() to authenticated;

-- ------------------------------------------------------ yönetici hesapları

create or replace function public.admin_upsert_admin_member(
  p_user_id uuid,
  p_role public.admin_role,
  p_active boolean default true,
  p_mfa_required boolean default true,
  p_display_name text default null,
  p_permissions text[] default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_name text := nullif(btrim(coalesce(p_display_name, '')), '');
  v_before jsonb;
  v_after jsonb;
  v_member public.admin_members;
begin
  perform public.admin_require('admins.manage');
  if public.admin_current_role() <> 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_user_id is null or p_role is null then
    raise exception 'invalid_admin_member';
  end if;
  if v_name is not null and char_length(v_name) > 80 then
    raise exception 'invalid_display_name';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'user_not_found';
  end if;
  if p_permissions is not null and exists (
    select 1 from unnest(p_permissions) perm
    where not exists (
      select 1 from public.admin_permissions_catalog c where c.permission = perm
    )
  ) then
    raise exception 'unknown_permission';
  end if;

  if p_user_id = (select auth.uid()) and not coalesce(p_active, true) then
    raise exception 'cannot_deactivate_self';
  end if;

  if exists (
    select 1 from public.admin_members
    where user_id = p_user_id and role = 'super_admin' and active
  ) and (p_role <> 'super_admin' or not coalesce(p_active, true))
     and not exists (
       select 1 from public.admin_members
       where role = 'super_admin' and active and user_id <> p_user_id
     ) then
    raise exception 'last_super_admin';
  end if;

  select jsonb_build_object(
    'member', to_jsonb(am),
    'permissions', coalesce((
      select jsonb_agg(mp.permission order by mp.permission)
      from public.admin_member_permissions mp where mp.user_id = p_user_id
    ), '[]'::jsonb)
  )
  into v_before
  from public.admin_members am where am.user_id = p_user_id;

  insert into public.admin_members (
    user_id, role, active, mfa_required, display_name, created_by
  )
  values (
    p_user_id, p_role, coalesce(p_active, true), coalesce(p_mfa_required, true), v_name,
    (select auth.uid())
  )
  on conflict (user_id) do update
  set role = excluded.role,
      active = excluded.active,
      mfa_required = excluded.mfa_required,
      display_name = excluded.display_name
  returning * into v_member;

  if p_permissions is not null then
    delete from public.admin_member_permissions where user_id = p_user_id;
    insert into public.admin_member_permissions (user_id, permission, granted_by)
    select p_user_id, perm, (select auth.uid())
    from unnest(p_permissions) as perm
    where perm is not null
    group by perm
    on conflict do nothing;
  end if;

  v_after := jsonb_build_object(
    'member', to_jsonb(v_member),
    'permissions', coalesce((
      select jsonb_agg(mp.permission order by mp.permission)
      from public.admin_member_permissions mp where mp.user_id = p_user_id
    ), '[]'::jsonb)
  );

  perform public.admin_log(
    'admin_member_upserted', 'admin_members', p_user_id::text,
    v_before, v_after, v_reason
  );

  return v_after;
end;
$$;

revoke all on function public.admin_upsert_admin_member(uuid, public.admin_role, boolean, boolean, text, text[], text) from public;
grant execute on function public.admin_upsert_admin_member(uuid, public.admin_role, boolean, boolean, text, text[], text) to authenticated;

create or replace function public.admin_deactivate_admin_member(
  p_user_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
  v_member public.admin_members;
begin
  perform public.admin_require('admins.manage');
  if public.admin_current_role() <> 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_user_id = (select auth.uid()) then
    raise exception 'cannot_deactivate_self';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select to_jsonb(am) into v_before from public.admin_members am where am.user_id = p_user_id;
  if v_before is null then
    raise exception 'admin_member_not_found';
  end if;

  if (v_before ->> 'role') = 'super_admin'
     and (v_before ->> 'active')::boolean
     and not exists (
       select 1 from public.admin_members
       where role = 'super_admin' and active and user_id <> p_user_id
     ) then
    raise exception 'last_super_admin';
  end if;

  update public.admin_members
  set active = false
  where user_id = p_user_id
  returning * into v_member;

  perform public.admin_log(
    'admin_member_deactivated', 'admin_members', p_user_id::text,
    v_before, to_jsonb(v_member), v_reason
  );

  return to_jsonb(v_member);
end;
$$;

revoke all on function public.admin_deactivate_admin_member(uuid, text) from public;
grant execute on function public.admin_deactivate_admin_member(uuid, text) to authenticated;

-- -------------------------------------------------- faturalama: komisyon anı

-- Çağrı faturalaması, çağrının başladığı anda yürürlükte olan komisyon oranını
-- snapshot'lar. Yeni oranlar geçmiş çağrıların kayıtlarını değiştirmez.
create or replace function public.settle_call_charges(p_call_id uuid, p_billed_seconds integer)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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

  v_available := v_wallet.purchased_coins + v_wallet.bonus_coins;
  v_charged := least(v_computed, v_available);
  v_shortfall := v_computed - v_charged;

  if coalesce(v_settings.bonus_spend_first, true) then
    v_bonus_used := least(v_wallet.bonus_coins, v_charged);
    v_purchased_used := v_charged - v_bonus_used;
  else
    v_purchased_used := least(v_wallet.purchased_coins, v_charged);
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
$$;

revoke all on function public.settle_call_charges(uuid, integer) from public;

commit;
