begin;

-- Merkezi ödeme kuruluşu yönetimi.
-- Mevcut payments / payment_events / apply_payment_capture akışı korunur.
-- Bu migration yalnızca sağlayıcı kataloğu, yönlendirme, admin yönetimi ve
-- UTOPAY test modu için ek kolon/RPC ekler. Canlı (live) anahtar kullanmaz.

/* ------------------------------------------------------------------------- */
/* 1) Sağlayıcı kataloğu ve yöntem yönlendirmesi                              */
/* ------------------------------------------------------------------------- */

create table if not exists public.payment_providers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]{3,32}$'),
  name text not null check (char_length(name) between 1 and 80),
  logo_url text check (logo_url is null or logo_url ~* '^https://'),
  website_url text check (website_url is null or website_url ~* '^https://'),
  docs_url text check (docs_url is null or docs_url ~* '^https://'),
  api_base_url text check (api_base_url is null or api_base_url ~* '^https://'),
  webhook_path text,
  -- Sunucu sırrı DB'de tutulmaz; admin ekranı yalnızca env değişken adını görür.
  secret_reference text,
  active boolean not null default false,
  mode text not null default 'test' check (mode in ('test', 'live')),
  live_approved boolean not null default false,
  live_approved_at timestamptz,
  live_approved_by uuid references auth.users (id) on delete set null,
  supported_methods text[] not null default array['card']::text[],
  currencies text[] not null default array['USD']::text[],
  commission_bps integer check (commission_bps between 0 and 10000),
  min_amount_minor integer not null default 100 check (min_amount_minor > 0),
  sort_order smallint not null default 100,
  connection_status text not null default 'unknown'
    check (connection_status in ('unknown', 'ok', 'error')),
  connection_checked_at timestamptz,
  connection_latency_ms integer check (connection_latency_ms >= 0),
  connection_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger payment_providers_set_updated_at
before update on public.payment_providers
for each row execute function public.set_updated_at();

create table if not exists public.payment_routes (
  id uuid primary key default gen_random_uuid(),
  method text not null check (method ~ '^[a-z0-9_]{2,24}$'),
  provider_id uuid not null references public.payment_providers (id) on delete cascade,
  priority smallint not null check (priority between 1 and 999),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payment_routes_method_provider_key unique (method, provider_id),
  constraint payment_routes_method_priority_key unique (method, priority)
);

create trigger payment_routes_set_updated_at
before update on public.payment_routes
for each row execute function public.set_updated_at();

create index if not exists payment_routes_method_idx
  on public.payment_routes (method, priority);

insert into public.payment_providers
  (code, name, website_url, docs_url, api_base_url, webhook_path, secret_reference,
   active, mode, live_approved, supported_methods, currencies, commission_bps,
   min_amount_minor, sort_order)
values
  ('utopay', 'UTOPAY', 'https://utopay.app', 'https://utopay.app/tr/docs',
   'https://api.utopay.app', '/api/webhooks/utopay',
   'UTOPAY_SECRET_KEY', true, 'test', false, array['card'], array['USD'], 450, 100, 10),
  ('stripe', 'Stripe', 'https://stripe.com', 'https://stripe.com/docs',
   'https://api.stripe.com', '/payments/webhook', 'STRIPE_SECRET_KEY',
   true, 'live', true, array['card'], array['USD'], null, 100, 20),
  ('epoch', 'Epoch', 'https://www.epoch.com', null, null, null, null,
   false, 'test', false, array['card'], array['USD'], null, 100, 30),
  ('segpay', 'Segpay', 'https://www.segpay.com', null, null, null, null,
   false, 'test', false, array['card'], array['USD'], null, 100, 40),
  ('verotel', 'Verotel', 'https://www.verotel.com', null, null, null, null,
   false, 'test', false, array['card'], array['USD'], null, 100, 50)
on conflict (code) do nothing;

-- İlk yönlendirme yalnızca UTOPAY kart kanalı. Diğer sağlayıcılar admin
-- tarafından etkinleştirilip sıralanana kadar yeni tahsilat almaz.
insert into public.payment_routes (method, provider_id, priority, active)
select 'card', id, 10, true from public.payment_providers where code = 'utopay'
on conflict do nothing;

revoke all on public.payment_providers from public, anon, authenticated;
revoke all on public.payment_routes from public, anon, authenticated;
alter table public.payment_providers enable row level security;
alter table public.payment_routes enable row level security;

/* ------------------------------------------------------------------------- */
/* 2) payments tablosuna merkezi sağlayıcı alanları                          */
/* ------------------------------------------------------------------------- */

alter table public.payments
  add column if not exists environment text not null default 'live'
    check (environment in ('test', 'live')),
  add column if not exists payment_method text,
  add column if not exists checkout_url text,
  add column if not exists credited_at timestamptz,
  add column if not exists credit_mode text
    check (credit_mode is null or credit_mode in ('real', 'test_simulated')),
  add column if not exists test_credited_coins integer not null default 0
    check (test_credited_coins >= 0),
  add column if not exists expires_at timestamptz;

create index if not exists payments_provider_environment_idx
  on public.payments (provider, environment, created_at desc);

-- Mevcut akışlarda capture RPC'si credited_at yazmıyordu; damga trigger'ı
-- geriye dönük kod değişikliği gerektirmeden gerçek yüklemeyi işaretler.
create or replace function public.stamp_payment_credit()
returns trigger
language plpgsql
as $$
begin
  if new.status = 'paid' and old.status is distinct from 'paid' then
    new.credited_at := coalesce(new.credited_at, now());
    if new.credit_mode is null then
      new.credit_mode := 'real';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists payments_stamp_credit on public.payments;
create trigger payments_stamp_credit
before update on public.payments
for each row execute function public.stamp_payment_credit();

revoke all on function public.stamp_payment_credit() from public, anon, authenticated;

-- Gerçek tahsilat yalnızca live kayıtlarda çalışır. Test kayıtları
-- apply_test_payment_capture ile işaretlenir ve bakiyeye dokunmaz.
create or replace function public.apply_payment_capture(
  p_payment_id uuid,
  p_provider_payment_id text,
  p_amount_minor integer
)
returns public.payments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment public.payments;
  v_wallet public.coin_wallets;
begin
  if p_provider_payment_id is null or char_length(trim(p_provider_payment_id)) < 1 then
    raise exception 'invalid_payment';
  end if;

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'invalid_payment';
  end if;

  if v_payment.environment <> 'live' then
    raise exception 'environment_mismatch';
  end if;

  if v_payment.status = 'paid' then
    if v_payment.provider_payment_id is distinct from trim(p_provider_payment_id) then
      raise exception 'payment_mismatch';
    end if;
    return v_payment;
  end if;
  if v_payment.status = 'refunded' then
    raise exception 'payment_refunded';
  end if;
  if v_payment.status not in ('pending', 'requires_action') then
    raise exception 'invalid_payment_state';
  end if;
  if p_amount_minor is null or p_amount_minor <> v_payment.amount_minor then
    raise exception 'payment_amount_mismatch';
  end if;
  if exists (
    select 1 from public.payments
    where provider = v_payment.provider
      and provider_payment_id = trim(p_provider_payment_id)
      and id <> v_payment.id
  ) then
    raise exception 'duplicate_provider_payment';
  end if;

  update public.payments
  set
    status = 'paid',
    provider_payment_id = trim(p_provider_payment_id),
    paid_at = now(),
    failure_code = null
  where id = v_payment.id
  returning * into v_payment;

  perform public.ensure_finance_accounts(v_payment.user_id);
  select * into v_wallet
  from public.coin_wallets
  where user_id = v_payment.user_id
  for update;

  insert into public.coin_ledger (
    user_id, entry_type, coin_kind, delta, balance_before, balance_after,
    status, payment_id, idempotency_key
  )
  values (
    v_payment.user_id, 'purchase', 'purchased', v_payment.base_coins,
    v_wallet.purchased_coins, v_wallet.purchased_coins + v_payment.base_coins,
    'completed', v_payment.id, 'payment:' || v_payment.id::text || ':purchase'
  );

  if v_payment.bonus_coins > 0 then
    insert into public.coin_ledger (
      user_id, entry_type, coin_kind, delta, balance_before, balance_after,
      status, payment_id, idempotency_key
    )
    values (
      v_payment.user_id, 'bonus', 'bonus', v_payment.bonus_coins,
      v_wallet.bonus_coins, v_wallet.bonus_coins + v_payment.bonus_coins,
      'completed', v_payment.id, 'payment:' || v_payment.id::text || ':bonus'
    );
  end if;

  update public.coin_wallets
  set
    purchased_coins = purchased_coins + v_payment.base_coins,
    bonus_coins = bonus_coins + v_payment.bonus_coins,
    updated_at = now()
  where user_id = v_payment.user_id;

  return v_payment;
end;
$$;

revoke all on function public.apply_payment_capture(uuid, text, integer)
  from public, anon, authenticated;
grant execute on function public.apply_payment_capture(uuid, text, integer)
  to service_role;

/* ------------------------------------------------------------------------- */
/* 3) Sağlayıcı siparişi bağlama (sunucu tarafı)                              */
/* ------------------------------------------------------------------------- */

create or replace function public.attach_payment_provider_order(
  p_payment_id uuid,
  p_provider_payment_id text,
  p_checkout_url text,
  p_environment text,
  p_payment_method text default 'card',
  p_expires_at timestamptz default null
)
returns public.payments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment public.payments;
  v_order text := nullif(btrim(coalesce(p_provider_payment_id, '')), '');
  v_env text := lower(btrim(coalesce(p_environment, '')));
begin
  if p_payment_id is null or v_order is null or char_length(v_order) > 200 then
    raise exception 'invalid_payment';
  end if;
  if v_env not in ('test', 'live') then
    raise exception 'invalid_environment';
  end if;

  select * into v_payment
  from public.payments
  where id = p_payment_id
  for update;
  if not found then
    raise exception 'invalid_payment';
  end if;
  if v_payment.status not in ('pending', 'requires_action') then
    raise exception 'invalid_payment_state';
  end if;
  if v_payment.provider_payment_id is not null
     and v_payment.provider_payment_id is distinct from v_order then
    raise exception 'payment_mismatch';
  end if;

  update public.payments
  set
    provider_payment_id = v_order,
    checkout_url = nullif(btrim(coalesce(p_checkout_url, '')), ''),
    environment = v_env,
    payment_method = nullif(btrim(coalesce(p_payment_method, '')), ''),
    expires_at = p_expires_at,
    status = 'requires_action'
  where id = v_payment.id
  returning * into v_payment;

  return v_payment;
end;
$$;

revoke all on function public.attach_payment_provider_order(uuid, text, text, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.attach_payment_provider_order(uuid, text, text, text, text, timestamptz)
  to service_role;

/* ------------------------------------------------------------------------- */
/* 4) Test modu tahsilatı: coin sayısı doğrulanır, gerçek bakiye değişmez    */
/* ------------------------------------------------------------------------- */

create or replace function public.apply_test_payment_capture(
  p_payment_id uuid,
  p_provider_payment_id text,
  p_amount_minor integer
)
returns public.payments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment public.payments;
begin
  if p_provider_payment_id is null or char_length(trim(p_provider_payment_id)) < 1 then
    raise exception 'invalid_payment';
  end if;

  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then
    raise exception 'invalid_payment';
  end if;

  if v_payment.environment <> 'test' then
    raise exception 'environment_mismatch';
  end if;

  if v_payment.status = 'paid' then
    if v_payment.provider_payment_id is distinct from trim(p_provider_payment_id) then
      raise exception 'payment_mismatch';
    end if;
    return v_payment;
  end if;
  if v_payment.status in ('refunded', 'cancelled', 'failed') then
    raise exception 'invalid_payment_state';
  end if;
  if p_amount_minor is null or p_amount_minor <> v_payment.amount_minor then
    raise exception 'payment_amount_mismatch';
  end if;
  if exists (
    select 1 from public.payments
    where provider = v_payment.provider
      and provider_payment_id = trim(p_provider_payment_id)
      and id <> v_payment.id
  ) then
    raise exception 'duplicate_provider_payment';
  end if;

  -- Bilinçli olarak coin_wallets ve coin_ledger'a yazılmaz: sandbox
  -- işlemleri gerçek bakiyeyi, kazançları ve ödeme geçmişini etkilemez.
  update public.payments
  set
    status = 'paid',
    provider_payment_id = trim(p_provider_payment_id),
    paid_at = now(),
    credited_at = now(),
    credit_mode = 'test_simulated',
    test_credited_coins = v_payment.base_coins + v_payment.bonus_coins,
    failure_code = null
  where id = v_payment.id
  returning * into v_payment;

  return v_payment;
end;
$$;

revoke all on function public.apply_test_payment_capture(uuid, text, integer)
  from public, anon, authenticated;
grant execute on function public.apply_test_payment_capture(uuid, text, integer)
  to service_role;

/* ------------------------------------------------------------------------- */
/* 5) Yönlendirme çözümü (sunucu tarafı)                                     */
/* ------------------------------------------------------------------------- */

create or replace function public.resolve_payment_providers(
  p_method text,
  p_amount_minor integer,
  p_currency text
)
returns table (
  provider_code text,
  provider_name text,
  provider_mode text,
  provider_id uuid,
  priority smallint
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    pp.code,
    pp.name,
    pp.mode,
    pp.id,
    pr.priority
  from public.payment_routes pr
  join public.payment_providers pp on pp.id = pr.provider_id
  where pr.method = lower(btrim(coalesce(p_method, '')))
    and pr.active
    and pp.active
    and lower(btrim(coalesce(p_method, ''))) = any (pp.supported_methods)
    and upper(btrim(coalesce(p_currency, 'USD'))) = any (pp.currencies)
    and p_amount_minor >= pp.min_amount_minor
    and (pp.mode = 'test' or pp.live_approved)
  order by pr.priority asc;
$$;

revoke all on function public.resolve_payment_providers(text, integer, text)
  from public, anon, authenticated;
grant execute on function public.resolve_payment_providers(text, integer, text)
  to service_role;

/* ------------------------------------------------------------------------- */
/* 6) Yönetici izinleri                                                       */
/* ------------------------------------------------------------------------- */

insert into public.admin_permissions_catalog (permission, description)
values
  ('payment_providers.view', 'Ödeme kuruluşlarını ve merkezi ödeme geçmişini görme'),
  ('payment_providers.manage', 'Ödeme kuruluşu ayarları, açma/kapama ve yönlendirme')
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
select 'super_admin'::public.admin_role, permission
from public.admin_permissions_catalog
where permission like 'payment_providers.%'
on conflict do nothing;

insert into public.admin_role_permissions (role, permission)
values
  ('admin', 'payment_providers.view'),
  ('finance', 'payment_providers.view')
on conflict do nothing;

/* ------------------------------------------------------------------------- */
/* 7) Yönetici RPC'leri                                                       */
/* ------------------------------------------------------------------------- */

create or replace function public.admin_list_payment_providers()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_rows jsonb;
begin
  perform public.admin_require('payment_providers.view');

  select coalesce(jsonb_agg(to_jsonb(t) order by t.sort_order, t.code), '[]'::jsonb)
  into v_rows
  from (
    select
      pp.id, pp.code, pp.name, pp.logo_url, pp.website_url, pp.docs_url,
      pp.api_base_url, pp.webhook_path, pp.secret_reference,
      pp.active, pp.mode, pp.live_approved, pp.live_approved_at,
      pp.supported_methods, pp.currencies, pp.commission_bps,
      pp.min_amount_minor, pp.sort_order,
      pp.connection_status, pp.connection_checked_at,
      pp.connection_latency_ms, pp.connection_error,
      pp.created_at, pp.updated_at,
      coalesce(m.success_count, 0) as success_count,
      coalesce(m.failed_count, 0) as failed_count,
      coalesce(m.test_success_count, 0) as test_success_count,
      m.last_success_at,
      coalesce(m.total_collected_minor, 0) as total_collected_minor,
      coalesce(m.test_collected_minor, 0) as test_collected_minor,
      coalesce(m.refunded_count, 0) as refunded_count,
      coalesce(r.routes, '[]'::jsonb) as routes
    from public.payment_providers pp
    left join lateral (
      select
        count(*) filter (where p.status = 'paid' and p.environment = 'live') as success_count,
        count(*) filter (where p.status in ('failed', 'cancelled') and p.environment = 'live') as failed_count,
        count(*) filter (where p.status = 'paid' and p.environment = 'test') as test_success_count,
        count(*) filter (where p.status = 'refunded' and p.environment = 'live') as refunded_count,
        max(p.paid_at) filter (where p.status = 'paid') as last_success_at,
        sum(p.amount_minor) filter (where p.status in ('paid', 'refunded') and p.environment = 'live') as total_collected_minor,
        sum(p.amount_minor) filter (where p.status in ('paid', 'refunded') and p.environment = 'test') as test_collected_minor
      from public.payments p
      where p.provider = pp.code
    ) m on true
    left join lateral (
      select jsonb_agg(
        jsonb_build_object(
          'id', pr.id,
          'method', pr.method,
          'priority', pr.priority,
          'active', pr.active
        )
        order by pr.method, pr.priority
      ) as routes
      from public.payment_routes pr
      where pr.provider_id = pp.id
    ) r on true
  ) t;

  return jsonb_build_object('rows', v_rows);
end;
$$;

revoke all on function public.admin_list_payment_providers() from public, anon;
grant execute on function public.admin_list_payment_providers() to authenticated;

create or replace function public.admin_upsert_payment_provider(
  p_code text,
  p_name text,
  p_logo_url text default null,
  p_website_url text default null,
  p_docs_url text default null,
  p_api_base_url text default null,
  p_supported_methods text[] default array['card']::text[],
  p_currencies text[] default array['USD']::text[],
  p_commission_bps integer default null,
  p_min_amount_minor integer default 100,
  p_sort_order smallint default 100,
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
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
  v_row public.payment_providers;
begin
  perform public.admin_require('payment_providers.manage');

  if v_code !~ '^[a-z0-9_]{3,32}$' then
    raise exception 'invalid_provider_code';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 80 then
    raise exception 'invalid_provider_name';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;
  if p_commission_bps is not null and (p_commission_bps < 0 or p_commission_bps > 10000) then
    raise exception 'invalid_commission_rate';
  end if;
  if p_min_amount_minor is null or p_min_amount_minor <= 0 then
    raise exception 'invalid_min_amount';
  end if;
  if p_supported_methods is null or array_length(p_supported_methods, 1) is null then
    raise exception 'invalid_methods';
  end if;
  if exists (
    select 1 from unnest(p_supported_methods) m
    where lower(btrim(m)) !~ '^[a-z0-9_]{2,24}$'
  ) then
    raise exception 'invalid_methods';
  end if;
  if p_currencies is null or array_length(p_currencies, 1) is null then
    raise exception 'invalid_currencies';
  end if;
  if exists (
    select 1 from unnest(p_currencies) c
    where upper(btrim(c)) !~ '^[A-Z]{3}$'
  ) then
    raise exception 'invalid_currencies';
  end if;

  select to_jsonb(pp) into v_before
  from public.payment_providers pp
  where pp.code = v_code;

  update public.payment_providers
  set
    name = v_name,
    logo_url = nullif(btrim(coalesce(p_logo_url, '')), ''),
    website_url = nullif(btrim(coalesce(p_website_url, '')), ''),
    docs_url = nullif(btrim(coalesce(p_docs_url, '')), ''),
    api_base_url = nullif(btrim(coalesce(p_api_base_url, '')), ''),
    supported_methods = (
      select array_agg(distinct lower(btrim(m)) order by lower(btrim(m)))
      from unnest(p_supported_methods) m
    ),
    currencies = (
      select array_agg(distinct upper(btrim(c)) order by upper(btrim(c)))
      from unnest(p_currencies) c
    ),
    commission_bps = p_commission_bps,
    min_amount_minor = p_min_amount_minor,
    sort_order = p_sort_order
  where code = v_code
  returning * into v_row;

  if not found then
    raise exception 'provider_not_found';
  end if;

  perform public.admin_log(
    'payment_provider.updated',
    'payment_providers',
    v_row.code,
    v_before,
    to_jsonb(v_row),
    v_reason
  );

  return jsonb_build_object('ok', true, 'provider', to_jsonb(v_row));
end;
$$;

revoke all on function public.admin_upsert_payment_provider(
  text, text, text, text, text, text, text[], text[], integer, integer, smallint, text
) from public, anon;
grant execute on function public.admin_upsert_payment_provider(
  text, text, text, text, text, text, text[], text[], integer, integer, smallint, text
) to authenticated;

create or replace function public.admin_set_payment_provider_state(
  p_code text,
  p_active boolean,
  p_mode text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_mode text := lower(btrim(coalesce(p_mode, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_before jsonb;
  v_row public.payment_providers;
begin
  perform public.admin_require('payment_providers.manage');

  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;
  if v_mode not in ('test', 'live') then
    raise exception 'invalid_mode';
  end if;

  select * into v_row
  from public.payment_providers pp
  where pp.code = v_code
  for update;

  if not found then
    raise exception 'provider_not_found';
  end if;
  v_before := to_jsonb(v_row);

  if v_mode = 'live' and not coalesce(v_row.live_approved, false) then
    raise exception 'live_not_approved';
  end if;
  if p_active and v_mode = 'live' and not coalesce(v_row.live_approved, false) then
    raise exception 'live_not_approved';
  end if;

  update public.payment_providers
  set active = coalesce(p_active, false), mode = v_mode
  where code = v_code
  returning * into v_row;

  perform public.admin_log(
    case when v_row.active then 'payment_provider.enabled' else 'payment_provider.disabled' end,
    'payment_providers',
    v_row.code,
    v_before,
    to_jsonb(v_row),
    v_reason
  );

  if (v_before ->> 'mode') is distinct from v_row.mode then
    perform public.admin_log(
      'payment_provider.mode_changed',
      'payment_providers',
      v_row.code,
      jsonb_build_object('mode', v_before ->> 'mode'),
      jsonb_build_object('mode', v_row.mode),
      v_reason
    );
  end if;

  return jsonb_build_object('ok', true, 'provider', to_jsonb(v_row));
end;
$$;

revoke all on function public.admin_set_payment_provider_state(text, boolean, text, text)
  from public, anon;
grant execute on function public.admin_set_payment_provider_state(text, boolean, text, text)
  to authenticated;

create or replace function public.admin_set_payment_provider_live_approval(
  p_code text,
  p_approved boolean,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_role public.admin_role;
  v_before jsonb;
  v_row public.payment_providers;
begin
  perform public.admin_require('payment_providers.manage');

  select am.role into v_role
  from public.admin_members am
  where am.user_id = (select auth.uid()) and am.active;

  if v_role is distinct from 'super_admin' then
    raise exception 'super_admin_required';
  end if;
  if v_reason is null or char_length(v_reason) < 10 then
    raise exception 'live_approval_reason_required';
  end if;

  select * into v_row
  from public.payment_providers pp
  where pp.code = v_code
  for update;
  if not found then
    raise exception 'provider_not_found';
  end if;
  v_before := to_jsonb(v_row);

  update public.payment_providers
  set
    live_approved = coalesce(p_approved, false),
    live_approved_at = case when p_approved then now() else null end,
    live_approved_by = case when p_approved then (select auth.uid()) else null end,
    mode = case when p_approved then mode else 'test' end
  where code = v_code
  returning * into v_row;

  perform public.admin_log(
    case when v_row.live_approved
      then 'payment_provider.live_approved'
      else 'payment_provider.live_revoked' end,
    'payment_providers',
    v_row.code,
    v_before,
    to_jsonb(v_row),
    v_reason
  );

  return jsonb_build_object('ok', true, 'provider', to_jsonb(v_row));
end;
$$;

revoke all on function public.admin_set_payment_provider_live_approval(text, boolean, text)
  from public, anon;
grant execute on function public.admin_set_payment_provider_live_approval(text, boolean, text)
  to authenticated;

create or replace function public.admin_save_payment_route(
  p_id uuid,
  p_method text,
  p_provider_code text,
  p_priority smallint,
  p_active boolean,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_method text := lower(btrim(coalesce(p_method, '')));
  v_code text := lower(btrim(coalesce(p_provider_code, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_provider public.payment_providers;
  v_before jsonb;
  v_row public.payment_routes;
begin
  perform public.admin_require('payment_providers.manage');

  if v_method !~ '^[a-z0-9_]{2,24}$' then
    raise exception 'invalid_method';
  end if;
  if p_priority is null or p_priority < 1 or p_priority > 999 then
    raise exception 'invalid_priority';
  end if;
  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  select * into v_provider from public.payment_providers where code = v_code;
  if v_provider.id is null then
    raise exception 'provider_not_found';
  end if;
  if not (v_method = any (v_provider.supported_methods)) then
    raise exception 'method_not_supported';
  end if;

  if p_id is not null then
    select to_jsonb(pr) into v_before from public.payment_routes pr where pr.id = p_id;
    if v_before is null then
      raise exception 'route_not_found';
    end if;
  end if;

  begin
    if p_id is null then
      insert into public.payment_routes (method, provider_id, priority, active)
      values (v_method, v_provider.id, p_priority, coalesce(p_active, true))
      on conflict (method, provider_id) do update
      set priority = excluded.priority, active = excluded.active
      returning * into v_row;
    else
      update public.payment_routes
      set method = v_method,
          provider_id = v_provider.id,
          priority = p_priority,
          active = coalesce(p_active, true)
      where id = p_id
      returning * into v_row;
    end if;
  exception when unique_violation then
    raise exception 'route_priority_conflict';
  end;

  perform public.admin_log(
    case when p_id is null then 'payment_provider.route_created'
      else 'payment_provider.route_updated' end,
    'payment_routes',
    coalesce(v_row.id::text, v_code),
    v_before,
    to_jsonb(v_row),
    v_reason
  );

  return jsonb_build_object('ok', true, 'route', to_jsonb(v_row));
end;
$$;

revoke all on function public.admin_save_payment_route(uuid, text, text, smallint, boolean, text)
  from public, anon;
grant execute on function public.admin_save_payment_route(uuid, text, text, smallint, boolean, text)
  to authenticated;

create or replace function public.admin_delete_payment_route(
  p_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_row public.payment_routes;
begin
  perform public.admin_require('payment_providers.manage');

  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  delete from public.payment_routes where id = p_id returning * into v_row;
  if not found then
    raise exception 'route_not_found';
  end if;

  perform public.admin_log(
    'payment_provider.route_deleted',
    'payment_routes',
    v_row.id::text,
    to_jsonb(v_row),
    null,
    v_reason
  );

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.admin_delete_payment_route(uuid, text) from public, anon;
grant execute on function public.admin_delete_payment_route(uuid, text) to authenticated;

/* ------------------------------------------------------------------------- */
/* 8) Merkezi ödeme geçmişi                                                   */
/* ------------------------------------------------------------------------- */

create or replace function public.admin_list_central_payments(
  p_status text default null,
  p_provider text default null,
  p_environment text default null,
  p_query text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_status text := nullif(btrim(coalesce(p_status, '')), '');
  v_provider text := nullif(lower(btrim(coalesce(p_provider, ''))), '');
  v_env text := nullif(lower(btrim(coalesce(p_environment, ''))), '');
  v_query text := nullif(btrim(coalesce(p_query, '')), '');
  v_rows jsonb;
  v_total bigint;
begin
  if not (
    public.admin_has_permission('payment_providers.view')
    or public.admin_has_permission('finance.view')
  ) then
    raise exception 'forbidden';
  end if;

  with filtered as (
    select
      p.id,
      'SIGO-' || upper(substr(replace(p.id::text, '-', ''), 1, 10)) as order_no,
      p.user_id,
      pr.username as username,
      case
        when public.admin_has_permission('users.email.view') then u.email
        else regexp_replace(coalesce(u.email, ''), '^(.{2}).*(@.*)$', '\1***\2')
      end as email,
      p.provider,
      p.payment_method,
      p.amount_minor,
      p.currency,
      p.base_coins,
      p.bonus_coins,
      p.total_coins,
      p.provider_payment_id,
      p.status,
      p.environment,
      p.failure_code,
      p.paid_at,
      p.created_at,
      p.updated_at,
      p.credited_at,
      p.credit_mode,
      p.test_credited_coins,
      coalesce(pkg.code, '') as package_code,
      coalesce(pkg.name, '') as package_name,
      exists (
        select 1 from public.payment_refunds r where r.payment_id = p.id
      ) as has_refund,
      p.refunded_at
    from public.payments p
    left join public.profiles pr on pr.id = p.user_id
    left join auth.users u on u.id = p.user_id
    left join public.coin_packages pkg on pkg.id = p.package_id
    where (v_status is null or p.status::text = v_status)
      and (v_provider is null or p.provider = v_provider)
      and (v_env is null or p.environment = v_env)
      and (
        v_query is null
        or p.id::text ilike '%' || v_query || '%'
        or coalesce(p.provider_payment_id, '') ilike '%' || v_query || '%'
        or coalesce(pr.username, '') ilike '%' || v_query || '%'
        or coalesce(u.email, '') ilike '%' || v_query || '%'
        or coalesce(pkg.code, '') ilike '%' || v_query || '%'
      )
  )
  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      *,
      case
        when status = 'paid' and environment = 'test' then 'test_simulated'
        when status = 'paid' then 'credited'
        when status in ('failed', 'cancelled') then 'not_credited'
        else 'pending'
      end as coin_credit_status,
      case
        when has_refund or status = 'refunded' then 'refunded'
        else 'none'
      end as refund_status
    from filtered
    order by created_at desc
    limit v_limit
    offset v_offset
  ) t;

  select count(*) into v_total
  from public.payments p
  left join public.profiles pr on pr.id = p.user_id
  left join auth.users u on u.id = p.user_id
  left join public.coin_packages pkg on pkg.id = p.package_id
  where (v_status is null or p.status::text = v_status)
    and (v_provider is null or p.provider = v_provider)
    and (v_env is null or p.environment = v_env)
    and (
      v_query is null
      or p.id::text ilike '%' || v_query || '%'
      or coalesce(p.provider_payment_id, '') ilike '%' || v_query || '%'
      or coalesce(pr.username, '') ilike '%' || v_query || '%'
      or coalesce(u.email, '') ilike '%' || v_query || '%'
      or coalesce(pkg.code, '') ilike '%' || v_query || '%'
    );

  return jsonb_build_object('rows', coalesce(v_rows, '[]'::jsonb), 'total', v_total);
end;
$$;

revoke all on function public.admin_list_central_payments(text, text, text, text, integer, integer)
  from public, anon;
grant execute on function public.admin_list_central_payments(text, text, text, text, integer, integer)
  to authenticated;

create or replace function public.admin_record_payment_provider_test(
  p_code text,
  p_ok boolean,
  p_latency_ms integer default null,
  p_error text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_row public.payment_providers;
begin
  update public.payment_providers
  set
    connection_status = case when p_ok then 'ok' else 'error' end,
    connection_checked_at = now(),
    connection_latency_ms = p_latency_ms,
    connection_error = case when p_ok then null else left(coalesce(p_error, ''), 400) end
  where code = v_code
  returning * into v_row;

  if not found then
    raise exception 'provider_not_found';
  end if;

  return jsonb_build_object('ok', true, 'provider', to_jsonb(v_row));
end;
$$;

revoke all on function public.admin_record_payment_provider_test(text, boolean, integer, text)
  from public, anon, authenticated;
grant execute on function public.admin_record_payment_provider_test(text, boolean, integer, text)
  to service_role;

commit;
