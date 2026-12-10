begin;

-- FAZ 5 finansal şema. Para/coin hareketleri yalnızca güvenli sunucu
-- fonksiyonlarıyla oluşturulur; istemcinin doğrudan yazma yetkisi yoktur.

alter type public.call_end_reason add value if not exists 'insufficient_balance';

do $$ begin
  create type public.coin_entry_type as enum (
    'purchase', 'bonus', 'call_spend', 'refund', 'admin_adjustment'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.coin_kind as enum ('purchased', 'bonus');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.coin_ledger_status as enum ('completed', 'reversed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payment_status as enum (
    'pending', 'requires_action', 'paid', 'failed', 'cancelled', 'refunded'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.call_billing_status as enum ('not_started', 'active', 'settled', 'unbilled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.earnings_entry_type as enum ('call_earning', 'adjustment', 'reversal');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.earnings_status as enum (
    'not_applicable', 'pending_configuration', 'pending', 'available', 'paid', 'reversed'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.commission_status as enum ('pending_configuration', 'accrued', 'reversed');
exception when duplicate_object then null; end $$;

-- Paketler tek merkezden yönetilir; değerler ürün kararıyla sabittir.
-- store_product_id sağlayıcıları seçilene kadar boştur.
create table public.coin_packages (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]{3,24}$'),
  name text not null check (char_length(name) between 1 and 60),
  price_minor integer not null check (price_minor > 0),
  currency char(3) not null default 'USD' check (currency = 'USD'),
  base_coins integer not null check (base_coins > 0),
  bonus_coins integer not null default 0 check (bonus_coins >= 0),
  total_coins integer generated always as (base_coins + bonus_coins) stored,
  active boolean not null default true,
  sort_order smallint not null,
  highlighted boolean not null default false,
  store_product_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.coin_packages
  (code, name, price_minor, base_coins, bonus_coins, active, sort_order, highlighted)
values
  ('mini',     'Mini',      200,  200,   0,    true, 10, false),
  ('starter',  'Başlangıç', 499,  500,   0,    true, 20, false),
  ('standard', 'Standart',  999,  1200,  100,  true, 30, false),
  ('popular',  'Popüler',   1999, 2500,  300,  true, 40, true),
  ('premium',  'Premium',   3999, 5500,  800,  true, 50, false),
  ('vip',      'VIP',       7999, 12000, 2000, true, 60, false)
on conflict (code) do nothing;

create trigger coin_packages_set_updated_at
before update on public.coin_packages
for each row execute function public.set_updated_at();

-- Ödeme sağlayıcısı, coin/USD kuru ve SIX7 komisyonu bu fazda tanımlı değildir.
-- Kur ve oran NULL kaldıkça kazanç dağıtımı "pending_configuration" durumunda bekler.
-- bonus_spend_first: harcama önceliğinin tek merkezi. Başlangıç kararı bonus-first.
create table public.finance_settings (
  id smallint primary key default 1 check (id = 1),
  commission_rate_bps smallint
    constraint finance_settings_commission_range check (
      commission_rate_bps is null or commission_rate_bps between 0 and 10000
    ),
  usd_per_coin_micros bigint
    constraint finance_settings_fx_positive check (
      usd_per_coin_micros is null or usd_per_coin_micros > 0
    ),
  bonus_spend_first boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.finance_settings (id) values (1) on conflict (id) do nothing;

create trigger finance_settings_set_updated_at
before update on public.finance_settings
for each row execute function public.set_updated_at();

-- Ödeme kaydı paket değerlerini satın alma anında dondurur.
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete restrict,
  package_id uuid not null references public.coin_packages (id) on delete restrict,
  provider text not null check (char_length(provider) between 1 and 40),
  status public.payment_status not null default 'pending',
  amount_minor integer not null check (amount_minor > 0),
  currency char(3) not null check (currency = 'USD'),
  base_coins integer not null check (base_coins > 0),
  bonus_coins integer not null default 0 check (bonus_coins >= 0),
  total_coins integer generated always as (base_coins + bonus_coins) stored,
  provider_payment_id text,
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 200),
  failure_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz,
  refunded_at timestamptz,
  constraint payments_user_idempotency_key unique (user_id, idempotency_key)
);

create unique index payments_provider_payment_uidx
  on public.payments (provider, provider_payment_id)
  where provider_payment_id is not null;

create index payments_user_created_idx on public.payments (user_id, created_at desc);
create index payments_status_created_idx on public.payments (status, created_at desc);

create trigger payments_set_updated_at
before update on public.payments
for each row execute function public.set_updated_at();

create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (char_length(provider) between 1 and 40),
  event_id text not null check (char_length(event_id) between 1 and 200),
  payment_id uuid references public.payments (id) on delete restrict,
  event_type text,
  received_at timestamptz not null default now(),
  constraint payment_events_provider_event_key unique (provider, event_id)
);

create table public.payment_refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments (id) on delete restrict,
  provider text not null check (char_length(provider) between 1 and 40),
  provider_refund_id text not null check (char_length(provider_refund_id) between 1 and 200),
  amount_minor integer not null check (amount_minor > 0),
  created_at timestamptz not null default now(),
  constraint payment_refunds_provider_refund_key unique (provider, provider_refund_id)
);

create table public.coin_wallets (
  user_id uuid primary key references auth.users (id) on delete restrict,
  purchased_coins bigint not null default 0 check (purchased_coins >= 0),
  bonus_coins bigint not null default 0 check (bonus_coins >= 0),
  spent_coins bigint not null default 0 check (spent_coins >= 0),
  total_coins bigint generated always as (purchased_coins + bonus_coins) stored,
  updated_at timestamptz not null default now()
);

-- Çağrı faturalama kaydı; call_id başına tek kayıt ve değiştirilemez.
create table public.call_charges (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null unique references public.calls (id) on delete restrict,
  caller_id uuid not null references auth.users (id) on delete restrict,
  callee_id uuid not null references auth.users (id) on delete restrict,
  price_per_minute smallint not null check (price_per_minute between 20 and 70),
  billed_seconds integer not null check (billed_seconds >= 0),
  computed_coins integer not null check (computed_coins >= 0),
  charged_coins integer not null check (charged_coins >= 0),
  shortfall_coins integer not null default 0 check (shortfall_coins >= 0),
  bonus_coins_spent integer not null default 0 check (bonus_coins_spent >= 0),
  purchased_coins_spent integer not null default 0 check (purchased_coins_spent >= 0),
  commission_rate_bps smallint,
  usd_per_coin_micros bigint,
  earnings_status public.earnings_status not null default 'not_applicable',
  created_at timestamptz not null default now(),
  constraint call_charges_split_sum check (
    bonus_coins_spent + purchased_coins_spent = charged_coins
  ),
  constraint call_charges_shortfall_sum check (
    charged_coins + shortfall_coins = computed_coins
  )
);

create index call_charges_caller_created_idx on public.call_charges (caller_id, created_at desc);
create index call_charges_callee_created_idx on public.call_charges (callee_id, created_at desc);

create table public.coin_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete restrict,
  entry_type public.coin_entry_type not null,
  coin_kind public.coin_kind not null,
  delta bigint not null check (delta <> 0),
  balance_before bigint not null check (balance_before >= 0),
  balance_after bigint not null check (balance_after >= 0),
  status public.coin_ledger_status not null default 'completed',
  payment_id uuid references public.payments (id) on delete restrict,
  call_charge_id uuid references public.call_charges (id) on delete restrict,
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  constraint coin_ledger_balance_math check (balance_after = balance_before + delta),
  constraint coin_ledger_relation check (payment_id is not null or call_charge_id is not null or entry_type = 'admin_adjustment')
);

create index coin_ledger_user_created_idx on public.coin_ledger (user_id, created_at desc);

create table public.earnings_wallets (
  user_id uuid primary key references auth.users (id) on delete restrict,
  currency char(3) not null default 'USD' check (currency = 'USD'),
  pending_minor bigint not null default 0 check (pending_minor >= 0),
  available_minor bigint not null default 0 check (available_minor >= 0),
  withdrawn_minor bigint not null default 0 check (withdrawn_minor >= 0),
  updated_at timestamptz not null default now()
);

create table public.earnings_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete restrict,
  call_charge_id uuid not null unique references public.call_charges (id) on delete restrict,
  entry_type public.earnings_entry_type not null default 'call_earning',
  gross_coins integer not null check (gross_coins >= 0),
  commission_coins integer check (commission_coins is null or commission_coins >= 0),
  net_coins integer check (net_coins is null or net_coins >= 0),
  commission_rate_bps smallint,
  usd_per_coin_micros bigint,
  gross_minor bigint check (gross_minor is null or gross_minor >= 0),
  commission_minor bigint check (commission_minor is null or commission_minor >= 0),
  net_minor bigint check (net_minor is null or net_minor >= 0),
  currency char(3) not null default 'USD' check (currency = 'USD'),
  status public.earnings_status not null default 'pending_configuration',
  created_at timestamptz not null default now(),
  constraint earnings_ledger_net_math check (
    net_coins is null or commission_coins is null or net_coins + commission_coins = gross_coins
  ),
  constraint earnings_ledger_minor_math check (
    net_minor is null or commission_minor is null or gross_minor is null
    or net_minor + commission_minor = gross_minor
  )
);

create index earnings_ledger_user_created_idx on public.earnings_ledger (user_id, created_at desc);

create table public.commission_ledger (
  id uuid primary key default gen_random_uuid(),
  call_charge_id uuid not null unique references public.call_charges (id) on delete restrict,
  callee_id uuid not null references auth.users (id) on delete restrict,
  gross_coins integer not null check (gross_coins >= 0),
  commission_coins integer check (commission_coins is null or commission_coins >= 0),
  commission_rate_bps smallint,
  gross_minor bigint check (gross_minor is null or gross_minor >= 0),
  commission_minor bigint check (commission_minor is null or commission_minor >= 0),
  currency char(3) not null default 'USD' check (currency = 'USD'),
  status public.commission_status not null default 'pending_configuration',
  created_at timestamptz not null default now()
);

alter table public.calls
  add column billing_status public.call_billing_status not null default 'not_started',
  add column billing_started_at timestamptz,
  add column billing_last_verified_at timestamptz,
  add column billed_seconds integer not null default 0
    constraint calls_billed_seconds_nonnegative check (billed_seconds >= 0),
  add column charged_coins integer not null default 0
    constraint calls_charged_coins_nonnegative check (charged_coins >= 0),
  add column call_charge_id uuid references public.call_charges (id) on delete restrict;

alter table public.calls
  add constraint calls_billing_times check (
    (billing_started_at is null and billing_last_verified_at is null)
    or (
      billing_started_at is not null
      and billing_last_verified_at is not null
      and billing_last_verified_at >= billing_started_at
    )
  ),
  add constraint calls_billing_started_after_answered check (
    billing_started_at is null or answered_at is null or billing_started_at >= answered_at
  );

-- Tüm finansal tablolarda RLS açık; ödeme olayları ve ayarlar istemciye kapalıdır.
alter table public.coin_packages enable row level security;
alter table public.finance_settings enable row level security;
alter table public.payments enable row level security;
alter table public.payment_events enable row level security;
alter table public.payment_refunds enable row level security;
alter table public.coin_wallets enable row level security;
alter table public.coin_ledger enable row level security;
alter table public.call_charges enable row level security;
alter table public.earnings_wallets enable row level security;
alter table public.earnings_ledger enable row level security;
alter table public.commission_ledger enable row level security;

revoke all on public.coin_packages from anon, authenticated;
revoke all on public.finance_settings from anon, authenticated;
revoke all on public.payments from anon, authenticated;
revoke all on public.payment_events from anon, authenticated;
revoke all on public.payment_refunds from anon, authenticated;
revoke all on public.coin_wallets from anon, authenticated;
revoke all on public.coin_ledger from anon, authenticated;
revoke all on public.call_charges from anon, authenticated;
revoke all on public.earnings_wallets from anon, authenticated;
revoke all on public.earnings_ledger from anon, authenticated;
revoke all on public.commission_ledger from anon, authenticated;

grant select on public.coin_packages to authenticated;
grant select on public.payments to authenticated;
grant select on public.coin_wallets to authenticated;
grant select on public.coin_ledger to authenticated;
grant select on public.call_charges to authenticated;
grant select on public.earnings_wallets to authenticated;
grant select on public.earnings_ledger to authenticated;
grant select on public.commission_ledger to authenticated;

create policy coin_packages_select_active
  on public.coin_packages for select to authenticated
  using (active or public.is_admin());

create policy payments_select_own_or_admin
  on public.payments for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create policy coin_wallets_select_own_or_admin
  on public.coin_wallets for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create policy coin_ledger_select_own_or_admin
  on public.coin_ledger for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create policy call_charges_select_participants_or_admin
  on public.call_charges for select to authenticated
  using (
    caller_id = (select auth.uid())
    or callee_id = (select auth.uid())
    or public.is_admin()
  );

create policy earnings_wallets_select_own_or_admin
  on public.earnings_wallets for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create policy earnings_ledger_select_own_or_admin
  on public.earnings_ledger for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create policy commission_ledger_select_own_or_admin
  on public.commission_ledger for select to authenticated
  using (callee_id = (select auth.uid()) or public.is_admin());

-- Finansal kayıtlar güncellenemez/silinemez; düzeltmeler yeni ters kayıtla yapılır.
create or replace function public.prevent_financial_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'immutable_financial_record';
end;
$$;

create trigger coin_ledger_immutable
before update or delete on public.coin_ledger
for each row execute function public.prevent_financial_mutation();

create trigger payment_events_immutable
before update or delete on public.payment_events
for each row execute function public.prevent_financial_mutation();

create trigger payment_refunds_immutable
before update or delete on public.payment_refunds
for each row execute function public.prevent_financial_mutation();

create trigger call_charges_immutable
before update or delete on public.call_charges
for each row execute function public.prevent_financial_mutation();

create trigger earnings_ledger_immutable
before update or delete on public.earnings_ledger
for each row execute function public.prevent_financial_mutation();

create trigger commission_ledger_immutable
before update or delete on public.commission_ledger
for each row execute function public.prevent_financial_mutation();

commit;
