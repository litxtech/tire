begin;

-- FAZ 6: kazanç çekimi, banka bilgileri, KYC ve kur altyapısı.
-- Mevcut FAZ 5 tabloları korunur; yalnızca eksik alanlar ve yeni kayıt
-- tabloları eklenir. Para yalnızca sunucu fonksiyonlarıyla hareket eder.

do $$ begin
  create type public.withdrawal_status as enum (
    'pending', 'under_review', 'approved', 'processing',
    'completed', 'rejected', 'failed', 'cancelled'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.kyc_status as enum (
    'required', 'pending', 'verified', 'rejected', 'resubmission_required'
  );
exception when duplicate_object then null; end $$;

-- Ürün kuralı: minimum çekim 20 USD. Üst limit tanımlı değildir (NULL = limitsiz).
-- earnings_hold_hours NULL iken kazançlar çekilebilir bakiyeye otomatik geçmez.
alter table public.finance_settings
  add column if not exists min_withdrawal_minor integer not null default 2000,
  add column if not exists max_withdrawal_minor integer,
  add column if not exists earnings_hold_hours integer,
  add column if not exists payout_provider text;

alter table public.finance_settings
  add constraint finance_settings_min_withdrawal check (min_withdrawal_minor > 0),
  add constraint finance_settings_max_withdrawal check (
    max_withdrawal_minor is null or max_withdrawal_minor >= min_withdrawal_minor
  ),
  add constraint finance_settings_hold_range check (
    earnings_hold_hours is null or earnings_hold_hours between 0 and 720
  ),
  add constraint finance_settings_payout_provider check (
    payout_provider is null or char_length(btrim(payout_provider)) between 1 and 40
  );

-- İşlemdeki (bloke edilmiş) tutar. Çekim tamamlanana kadar çekilebilir bakiyeden ayrı tutulur.
alter table public.earnings_wallets
  add column if not exists in_transaction_minor bigint not null default 0;

alter table public.earnings_wallets
  add constraint earnings_wallets_in_transaction_nonnegative check (in_transaction_minor >= 0);

-- Banka/ödeme yöntemleri. Tam IBAN yalnızca sahibine ve yöneticiye görünür.
create table public.payout_methods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete restrict,
  method text not null check (method in ('iban', 'local_transfer')),
  account_holder text not null check (char_length(btrim(account_holder)) between 2 and 120),
  bank_name text not null check (char_length(btrim(bank_name)) between 1 and 120),
  iban text,
  account_number text,
  bank_country char(2) not null check (bank_country ~ '^[A-Z]{2}$'),
  bank_address text check (bank_address is null or char_length(bank_address) <= 200),
  currency char(3) not null default 'USD' check (currency = 'USD'),
  is_default boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payout_methods_channel check (
    (method = 'iban' and iban is not null and account_number is null)
    or (method = 'local_transfer' and account_number is not null and iban is null)
  )
);

create index payout_methods_user_created_idx
  on public.payout_methods (user_id, created_at desc);
create unique index payout_methods_one_default_uidx
  on public.payout_methods (user_id) where is_default and active;

create trigger payout_methods_set_updated_at
before update on public.payout_methods
for each row execute function public.set_updated_at();

-- KYC durumu. Sağlayıcı alanı entegrasyon seçilince doldurulacak.
create table public.kyc_verifications (
  user_id uuid primary key references auth.users (id) on delete restrict,
  status public.kyc_status not null default 'required',
  provider text check (provider is null or char_length(btrim(provider)) between 1 and 40),
  provider_reference text check (
    provider_reference is null or char_length(provider_reference) <= 200
  ),
  decision_reason text check (decision_reason is null or char_length(decision_reason) <= 400),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger kyc_verifications_set_updated_at
before update on public.kyc_verifications
for each row execute function public.set_updated_at();

-- Çekim talepleri. Tutar oluşturulurken atomik olarak bloke edilir.
-- payout_snapshot, talebin oluşturulduğu andaki banka bilgisini dondurur.
create table public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete restrict,
  amount_minor integer not null check (amount_minor > 0),
  currency char(3) not null default 'USD' check (currency = 'USD'),
  status public.withdrawal_status not null default 'pending',
  payout_method_id uuid not null references public.payout_methods (id) on delete restrict,
  payout_snapshot jsonb not null,
  client_reference text not null check (char_length(client_reference) between 8 and 120),
  provider text,
  provider_reference text,
  failure_reason text check (failure_reason is null or char_length(failure_reason) <= 400),
  requested_at timestamptz not null default now(),
  resolved_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint withdrawal_requests_client_reference unique (user_id, client_reference)
);

create index withdrawal_requests_user_requested_idx
  on public.withdrawal_requests (user_id, requested_at desc);
create index withdrawal_requests_status_requested_idx
  on public.withdrawal_requests (status, requested_at desc);

create trigger withdrawal_requests_set_updated_at
before update on public.withdrawal_requests
for each row execute function public.set_updated_at();

-- Çekim olayları: her durum geçişi ve sağlayıcı olayı için değiştirilemez kayıt.
create table public.withdrawal_events (
  id uuid primary key default gen_random_uuid(),
  withdrawal_id uuid not null references public.withdrawal_requests (id) on delete restrict,
  user_id uuid not null references auth.users (id) on delete restrict,
  event_type text not null check (char_length(event_type) between 1 and 60),
  status public.withdrawal_status,
  actor_id uuid references auth.users (id) on delete restrict,
  provider_reference text,
  reason text,
  idempotency_key text unique,
  created_at timestamptz not null default now()
);

create index withdrawal_events_request_created_idx
  on public.withdrawal_events (withdrawal_id, created_at);

-- Bekleyen kazançların çekilebilir bakiyeye taşınma kayıtları.
-- earnings_ledger değiştirilemez olduğundan durum geçişi bu tabloyla izlenir.
create table public.earnings_releases (
  earnings_ledger_id uuid primary key references public.earnings_ledger (id) on delete restrict,
  user_id uuid not null references auth.users (id) on delete restrict,
  amount_minor bigint not null check (amount_minor > 0),
  released_at timestamptz not null default now()
);

create index earnings_releases_user_released_idx
  on public.earnings_releases (user_id, released_at desc);

-- USD bazlı kur kayıtları. Kur değeri 1 birim baz para = rate_micros / 1e6 hedef para.
create table public.exchange_rates (
  id uuid primary key default gen_random_uuid(),
  base char(3) not null check (base ~ '^[A-Z]{3}$'),
  quote char(3) not null check (quote ~ '^[A-Z]{3}$'),
  rate_micros bigint not null check (rate_micros > 0),
  source text not null check (char_length(btrim(source)) between 1 and 80),
  fetched_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint exchange_rates_pair unique (base, quote)
);

-- Finansal olay bildirimleri. Kayıtlar işlem durumuna göre sunucuda oluşturulur.
create table public.finance_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete restrict,
  kind text not null check (kind in (
    'earning_created', 'earnings_available',
    'withdrawal_requested', 'withdrawal_review', 'withdrawal_approved',
    'withdrawal_processing', 'withdrawal_completed', 'withdrawal_failed',
    'withdrawal_rejected', 'withdrawal_cancelled',
    'kyc_pending', 'kyc_verified', 'kyc_rejected', 'kyc_resubmission'
  )),
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index finance_notifications_user_created_idx
  on public.finance_notifications (user_id, created_at desc);

-- Yönetici işlemleri için değiştirilemez denetim izi.
create table public.finance_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null check (char_length(action) between 1 and 80),
  target_user_id uuid,
  entity text,
  entity_id uuid,
  details jsonb,
  created_at timestamptz not null default now()
);

create index finance_audit_log_created_idx on public.finance_audit_log (created_at desc);

-- Tüm yeni tablolarda RLS açık; istemci yalnızca kendi kayıtlarını okur.
alter table public.payout_methods enable row level security;
alter table public.kyc_verifications enable row level security;
alter table public.withdrawal_requests enable row level security;
alter table public.withdrawal_events enable row level security;
alter table public.earnings_releases enable row level security;
alter table public.exchange_rates enable row level security;
alter table public.finance_notifications enable row level security;
alter table public.finance_audit_log enable row level security;

revoke all on public.payout_methods from anon, authenticated;
revoke all on public.kyc_verifications from anon, authenticated;
revoke all on public.withdrawal_requests from anon, authenticated;
revoke all on public.withdrawal_events from anon, authenticated;
revoke all on public.earnings_releases from anon, authenticated;
revoke all on public.exchange_rates from anon, authenticated;
revoke all on public.finance_notifications from anon, authenticated;
revoke all on public.finance_audit_log from anon, authenticated;

grant select on public.payout_methods to authenticated;
grant select on public.kyc_verifications to authenticated;
grant select on public.withdrawal_requests to authenticated;
grant select on public.withdrawal_events to authenticated;
grant select on public.earnings_releases to authenticated;
grant select on public.finance_notifications to authenticated;
grant select on public.finance_audit_log to authenticated;

create policy payout_methods_select_own_or_admin
  on public.payout_methods for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create policy kyc_verifications_select_own_or_admin
  on public.kyc_verifications for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create policy withdrawal_requests_select_own_or_admin
  on public.withdrawal_requests for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create policy withdrawal_events_select_own_or_admin
  on public.withdrawal_events for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create policy earnings_releases_select_own
  on public.earnings_releases for select to authenticated
  using (user_id = (select auth.uid()));

create policy finance_notifications_select_own
  on public.finance_notifications for select to authenticated
  using (user_id = (select auth.uid()));

create policy finance_audit_log_select_admin
  on public.finance_audit_log for select to authenticated
  using (public.is_admin());

-- Olay, iade-dışı ters kayıt ve denetim kayıtları değiştirilemez.
create trigger withdrawal_events_immutable
before update or delete on public.withdrawal_events
for each row execute function public.prevent_financial_mutation();

create trigger earnings_releases_immutable
before update or delete on public.earnings_releases
for each row execute function public.prevent_financial_mutation();

create trigger finance_audit_log_immutable
before update or delete on public.finance_audit_log
for each row execute function public.prevent_financial_mutation();

-- Sunucu içi bildirim yardımcısı; istemciye kapalıdır.
create or replace function public.notify_finance(
  p_user_id uuid,
  p_kind text,
  p_payload jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_user_id is null then
    return;
  end if;
  insert into public.finance_notifications (user_id, kind, payload)
  values (p_user_id, p_kind, coalesce(p_payload, '{}'::jsonb));
end;
$$;

-- Yeni kazanç kaydı oluştuğunda kullanıcıya bildirim üretilir.
create or replace function public.handle_earning_notification()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.notify_finance(
    new.user_id,
    'earning_created',
    jsonb_build_object(
      'earnings_ledger_id', new.id,
      'call_charge_id', new.call_charge_id,
      'net_minor', new.net_minor,
      'gross_minor', new.gross_minor,
      'status', new.status::text
    )
  );
  return new;
end;
$$;

create trigger earnings_ledger_notify
after insert on public.earnings_ledger
for each row execute function public.handle_earning_notification();

-- Finans ayarı değişiklikleri denetim izine yazılır.
create or replace function public.audit_finance_settings_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.finance_audit_log (actor_id, action, entity, entity_id, details)
  values (
    (select auth.uid()),
    'finance_settings_updated',
    'finance_settings',
    null,
    jsonb_build_object(
      'settings_id', new.id,
      'commission_rate_bps', new.commission_rate_bps,
      'usd_per_coin_micros', new.usd_per_coin_micros,
      'bonus_spend_first', new.bonus_spend_first,
      'min_withdrawal_minor', new.min_withdrawal_minor,
      'max_withdrawal_minor', new.max_withdrawal_minor,
      'earnings_hold_hours', new.earnings_hold_hours,
      'payout_provider', new.payout_provider
    )
  );
  return new;
end;
$$;

create trigger finance_settings_audit
after update on public.finance_settings
for each row execute function public.audit_finance_settings_change();

-- KYC durum değişiklikleri denetim izine yazılır.
create or replace function public.audit_kyc_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.finance_audit_log (
    actor_id, action, target_user_id, entity, entity_id, details
  )
  values (
    (select auth.uid()),
    case when tg_op = 'INSERT' then 'kyc_created' else 'kyc_status_changed' end,
    new.user_id,
    'kyc_verifications',
    new.user_id,
    jsonb_build_object('status', new.status::text, 'reason', new.decision_reason)
  );
  return new;
end;
$$;

create trigger kyc_verifications_audit
after insert or update on public.kyc_verifications
for each row execute function public.audit_kyc_change();

commit;
