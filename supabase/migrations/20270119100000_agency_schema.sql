-- SIGO GLOBAL AGENCY SYSTEM — şema.
--
-- Bu katman mevcut kullanıcı, coin, kazanç ve çekim tablolarını DEĞİŞTİRMEZ;
-- ajans, temsilci, içerik üretici, atıf, komisyon ve ödeme tablolarını ekler.
-- Tüm parasal değerler minor birim + explicit para birimidir. İstemci bu
-- tablolara doğrudan yazamaz; erişim security definer RPC'lerden yapılır.

begin;

-- ---------------------------------------------------------------------------
-- 1) Enum'lar
-- ---------------------------------------------------------------------------

do $$ begin
  create type public.agency_status as enum (
    'pending', 'under_review', 'active', 'rejected', 'suspended', 'terminated'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.agency_verification_status as enum (
    'unverified', 'pending', 'verified', 'rejected', 'expired'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.agency_member_role as enum (
    'owner', 'admin', 'manager', 'representative', 'finance', 'viewer'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.agency_member_status as enum (
    'invited', 'active', 'suspended', 'removed'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.agency_application_status as enum (
    'draft', 'submitted', 'under_review', 'approved', 'rejected', 'withdrawn'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.agency_rep_status as enum (
    'invited', 'active', 'suspended', 'removed'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.agency_creator_status as enum (
    'invited', 'pending_acceptance', 'active', 'paused', 'terminated', 'rejected'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.agency_contract_status as enum ('pending', 'active', 'ended');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.commission_plan_type as enum (
    'acquisition', 'creator_revenue', 'representative', 'performance_bonus', 'campaign'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.commission_calc_method as enum (
    'percentage', 'fixed_amount', 'tiered', 'hybrid'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.commission_plan_status as enum ('draft', 'approved', 'active', 'archived');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.agency_revenue_basis as enum (
    'gross', 'net_after_refunds', 'net_after_processing', 'net_after_platform'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.agency_ledger_status as enum (
    'pending', 'approved', 'available', 'on_hold', 'paid', 'reversed', 'rejected'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.agency_payout_status as enum (
    'requested', 'under_review', 'approved', 'processing', 'paid',
    'rejected', 'failed', 'cancelled'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.agency_attribution_status as enum ('active', 'replaced', 'rejected');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.agency_fraud_status as enum ('clear', 'review', 'confirmed', 'dismissed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.agency_payout_profile_status as enum ('pending', 'verified', 'rejected', 'expired');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.agency_referral_event_type as enum (
    'registered', 'first_purchase', 'first_subscription', 'manual'
  );
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- 2) Global ayarlar (singleton) ve komisyon planları
-- ---------------------------------------------------------------------------

create table if not exists public.agency_settings (
  id smallint primary key default 1 check (id = 1),
  default_currency char(3) not null default 'USD' check (default_currency ~ '^[A-Z]{3}$'),
  min_payout_minor bigint not null default 2000 check (min_payout_minor > 0),
  attribution_model text not null default 'first_touch'
    check (attribution_model in ('first_touch', 'last_touch')),
  attribution_window_days smallint not null default 30
    check (attribution_window_days between 1 and 365),
  exclusivity_default boolean not null default true,
  payout_provider text,
  verification_required_countries text[] not null default '{}'::text[],
  updated_at timestamptz not null default now()
);

insert into public.agency_settings (id) values (1) on conflict (id) do nothing;

create trigger agency_settings_set_updated_at
before update on public.agency_settings
for each row execute function public.set_updated_at();

create table if not exists public.commission_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  plan_type public.commission_plan_type not null,
  country_code char(2),
  currency_code char(3) not null default 'USD'
    check (currency_code ~ '^[A-Z]{3}$'),
  calculation_method public.commission_calc_method not null default 'percentage',
  commission_rate_bps integer
    check (commission_rate_bps is null or commission_rate_bps between 0 and 10000),
  fixed_amount_minor bigint
    check (fixed_amount_minor is null or fixed_amount_minor >= 0),
  minimum_threshold_minor bigint not null default 0
    check (minimum_threshold_minor >= 0),
  maximum_amount_minor bigint
    check (maximum_amount_minor is null or maximum_amount_minor >= 0),
  revenue_basis public.agency_revenue_basis not null default 'net_after_platform',
  qualification_events text[] not null default array['first_purchase']::text[]
    check (cardinality(qualification_events) between 1 and 8),
  tiers jsonb check (tiers is null or jsonb_typeof(tiers) = 'array'),
  effective_from timestamptz not null default now(),
  effective_until timestamptz,
  status public.commission_plan_status not null default 'draft',
  version smallint not null default 1 check (version between 1 and 99),
  parent_plan_id uuid references public.commission_plans (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint commission_plans_country check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  constraint commission_plans_window check (effective_until is null or effective_until > effective_from),
  constraint commission_plans_cap check (
    maximum_amount_minor is null or maximum_amount_minor >= minimum_threshold_minor
  ),
  constraint commission_plans_method_fields check (
    (calculation_method = 'percentage' and commission_rate_bps is not null)
    or (calculation_method = 'fixed_amount' and fixed_amount_minor is not null)
    or (calculation_method = 'hybrid' and commission_rate_bps is not null and fixed_amount_minor is not null)
    or (calculation_method = 'tiered' and tiers is not null)
  )
);

create index if not exists commission_plans_type_status_idx
  on public.commission_plans (plan_type, status, effective_from desc);
create index if not exists commission_plans_country_idx
  on public.commission_plans (country_code) where country_code is not null;

create trigger commission_plans_set_updated_at
before update on public.commission_plans
for each row execute function public.set_updated_at();

-- Plan yürürlüğe girdikten sonra mali koşullar değiştirilemez.
create or replace function public.agency_commission_plan_guard()
returns trigger
language plpgsql
as $$
begin
  if old.status <> 'draft' then
    if new.name is distinct from old.name
       or new.plan_type is distinct from old.plan_type
       or new.country_code is distinct from old.country_code
       or new.currency_code is distinct from old.currency_code
       or new.calculation_method is distinct from old.calculation_method
       or new.commission_rate_bps is distinct from old.commission_rate_bps
       or new.fixed_amount_minor is distinct from old.fixed_amount_minor
       or new.minimum_threshold_minor is distinct from old.minimum_threshold_minor
       or new.maximum_amount_minor is distinct from old.maximum_amount_minor
       or new.revenue_basis is distinct from old.revenue_basis
       or new.qualification_events is distinct from old.qualification_events
       or new.tiers is distinct from old.tiers
       or new.effective_from is distinct from old.effective_from then
      raise exception 'commission_plan_immutable' using errcode = '55000';
    end if;
  end if;
  return new;
end;
$$;

create trigger commission_plans_guard
before update on public.commission_plans
for each row execute function public.agency_commission_plan_guard();

-- ---------------------------------------------------------------------------
-- 3) Ajanslar, başvurular ve ekip
-- ---------------------------------------------------------------------------

create table if not exists public.agencies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,63}$'),
  legal_name text check (legal_name is null or char_length(legal_name) <= 160),
  country_code char(2) not null check (country_code ~ '^[A-Z]{2}$'),
  operating_countries text[] not null default '{}'::text[],
  primary_language text not null default 'en',
  supported_languages text[] not null default '{}'::text[],
  logo_url text check (logo_url is null or logo_url ~ '^https://'),
  description text check (description is null or char_length(description) <= 1200),
  website_url text check (website_url is null or website_url ~ '^https://'),
  contact_email text not null check (contact_email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  contact_phone text check (contact_phone is null or char_length(contact_phone) <= 40),
  owner_user_id uuid not null references auth.users (id) on delete restrict,
  parent_agency_id uuid references public.agencies (id) on delete set null,
  agency_level smallint not null default 1 check (agency_level between 1 and 5),
  status public.agency_status not null default 'pending',
  verification_status public.agency_verification_status not null default 'unverified',
  commission_plan_id uuid references public.commission_plans (id) on delete set null,
  payout_profile_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_at timestamptz,
  suspended_at timestamptz,
  constraint agencies_no_self_parent check (parent_agency_id is null or parent_agency_id <> id),
  constraint agencies_countries check (cardinality(operating_countries) <= 250)
);

create index if not exists agencies_owner_idx on public.agencies (owner_user_id);
create index if not exists agencies_status_idx on public.agencies (status, created_at desc);
create index if not exists agencies_country_idx on public.agencies (country_code);
create index if not exists agencies_plan_idx on public.agencies (commission_plan_id);

create trigger agencies_set_updated_at
before update on public.agencies
for each row execute function public.set_updated_at();

create table if not exists public.agency_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_user_id uuid not null references auth.users (id) on delete cascade,
  agency_id uuid references public.agencies (id) on delete set null,
  requested_agency_name text not null check (char_length(btrim(requested_agency_name)) between 2 and 120),
  legal_name text check (legal_name is null or char_length(legal_name) <= 160),
  country_code char(2) not null check (country_code ~ '^[A-Z]{2}$'),
  operating_countries text[] not null default '{}'::text[],
  business_type text not null default 'individual'
    check (business_type in ('individual', 'business', 'network', 'media')),
  website_url text check (website_url is null or website_url ~ '^https://'),
  social_links jsonb not null default '{}'::jsonb
    check (jsonb_typeof(social_links) = 'object'),
  contact_details jsonb not null default '{}'::jsonb
    check (jsonb_typeof(contact_details) = 'object'),
  business_documents jsonb not null default '{}'::jsonb
    check (jsonb_typeof(business_documents) = 'object'),
  application_status public.agency_application_status not null default 'draft',
  terms_version text not null default '2026-12',
  terms_accepted_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  review_note text check (review_note is null or char_length(review_note) <= 1200),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint agency_applications_countries check (cardinality(operating_countries) <= 250)
);

create unique index if not exists agency_applications_open_uidx
  on public.agency_applications (applicant_user_id)
  where application_status in ('draft', 'submitted', 'under_review');
create index if not exists agency_applications_status_idx
  on public.agency_applications (application_status, submitted_at desc);

create trigger agency_applications_set_updated_at
before update on public.agency_applications
for each row execute function public.set_updated_at();

create table if not exists public.agency_members (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  agency_role public.agency_member_role not null default 'viewer',
  status public.agency_member_status not null default 'invited',
  invited_by uuid references auth.users (id) on delete set null,
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agency_id, user_id)
);

create index if not exists agency_members_user_idx on public.agency_members (user_id, status);
create index if not exists agency_members_agency_idx on public.agency_members (agency_id, status);
create unique index if not exists agency_members_single_owner_uidx
  on public.agency_members (agency_id)
  where agency_role = 'owner' and status in ('invited', 'active');

create trigger agency_members_set_updated_at
before update on public.agency_members
for each row execute function public.set_updated_at();

create table if not exists public.agency_representatives (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  representative_code text not null unique
    check (representative_code ~ '^AG[A-Z0-9]{5,10}$'),
  status public.agency_rep_status not null default 'invited',
  acquisition_channel text check (acquisition_channel is null or char_length(acquisition_channel) <= 60),
  commission_plan_id uuid references public.commission_plans (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agency_id, user_id)
);

create index if not exists agency_representatives_agency_idx
  on public.agency_representatives (agency_id, status);
create index if not exists agency_representatives_user_idx
  on public.agency_representatives (user_id);

create trigger agency_representatives_set_updated_at
before update on public.agency_representatives
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4) Kampanya, davet kodu, atıf ve dönüşüm olayları
-- ---------------------------------------------------------------------------

create table if not exists public.agency_campaigns (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  code text not null unique check (code ~ '^[a-z0-9][a-z0-9-]{2,39}$'),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  status text not null default 'draft'
    check (status in ('draft', 'active', 'paused', 'ended')),
  country_code char(2) check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  language_code text,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint agency_campaigns_window check (ends_at is null or ends_at > starts_at)
);

create index if not exists agency_campaigns_agency_idx
  on public.agency_campaigns (agency_id, status, created_at desc);

create trigger agency_campaigns_set_updated_at
before update on public.agency_campaigns
for each row execute function public.set_updated_at();

create table if not exists public.agency_referral_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{6,16}$'),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  representative_id uuid references public.agency_representatives (id) on delete set null,
  campaign_id uuid references public.agency_campaigns (id) on delete set null,
  country_code char(2) check (country_code is null or country_code ~ '^[A-Z]{2}$'),
  language_code text,
  status text not null default 'active'
    check (status in ('active', 'paused', 'expired')),
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint agency_referral_codes_window check (valid_until is null or valid_until > valid_from)
);

create index if not exists agency_referral_codes_agency_idx
  on public.agency_referral_codes (agency_id, status, created_at desc);
create index if not exists agency_referral_codes_rep_idx
  on public.agency_referral_codes (representative_id) where representative_id is not null;

create table if not exists public.agency_referral_attributions (
  id uuid primary key default gen_random_uuid(),
  referred_user_id uuid not null references auth.users (id) on delete cascade,
  agency_id uuid not null references public.agencies (id) on delete restrict,
  representative_id uuid references public.agency_representatives (id) on delete set null,
  referral_code_id uuid references public.agency_referral_codes (id) on delete set null,
  acquisition_source text not null default 'code'
    check (acquisition_source in ('link', 'deeplink', 'code', 'manual', 'store', 'campaign')),
  attribution_method text not null default 'first_touch'
    check (attribution_method in ('first_touch', 'last_touch', 'campaign', 'manual')),
  attributed_at timestamptz not null default now(),
  attribution_status public.agency_attribution_status not null default 'active',
  attribution_expires_at timestamptz,
  fraud_status public.agency_fraud_status not null default 'clear',
  risk_score smallint not null default 0 check (risk_score between 0 and 100),
  risk_flags jsonb not null default '{}'::jsonb
    check (jsonb_typeof(risk_flags) = 'object'),
  replaced_by_id uuid references public.agency_referral_attributions (id) on delete set null,
  correction_reason text check (correction_reason is null or char_length(correction_reason) <= 400),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists agency_attributions_one_active_uidx
  on public.agency_referral_attributions (referred_user_id)
  where attribution_status = 'active';
create index if not exists agency_attributions_agency_idx
  on public.agency_referral_attributions (agency_id, attributed_at desc);
create index if not exists agency_attributions_rep_idx
  on public.agency_referral_attributions (representative_id, attributed_at desc)
  where representative_id is not null;
create index if not exists agency_attributions_user_idx
  on public.agency_referral_attributions (referred_user_id);

create table if not exists public.agency_referral_events (
  id uuid primary key default gen_random_uuid(),
  attribution_id uuid not null references public.agency_referral_attributions (id) on delete restrict,
  referred_user_id uuid not null references auth.users (id) on delete restrict,
  agency_id uuid not null references public.agencies (id) on delete restrict,
  representative_id uuid references public.agency_representatives (id) on delete set null,
  event_type public.agency_referral_event_type not null,
  source_transaction_id text,
  source_currency char(3) not null default 'USD' check (source_currency ~ '^[A-Z]{3}$'),
  eligible_base_minor bigint not null default 0,
  status text not null default 'recorded'
    check (status in ('recorded', 'qualified', 'rejected', 'reversed')),
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  qualified_at timestamptz,
  constraint agency_referral_events_unique_user_event
    unique (referred_user_id, event_type)
);

create index if not exists agency_referral_events_agency_idx
  on public.agency_referral_events (agency_id, created_at desc);
create index if not exists agency_referral_events_status_idx
  on public.agency_referral_events (status, created_at desc);

-- ---------------------------------------------------------------------------
-- 5) İçerik üretici yönetimi
-- ---------------------------------------------------------------------------

create table if not exists public.agency_creator_memberships (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  creator_user_id uuid not null references auth.users (id) on delete cascade,
  creator_status public.agency_creator_status not null default 'invited',
  contract_status public.agency_contract_status not null default 'pending',
  commission_plan_id uuid references public.commission_plans (id) on delete set null,
  exclusive boolean not null default true,
  start_date date not null default current_date,
  end_date date,
  assigned_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  terminated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agency_id, creator_user_id),
  constraint agency_creator_memberships_dates check (end_date is null or end_date >= start_date)
);

create unique index if not exists agency_creator_one_active_exclusive_uidx
  on public.agency_creator_memberships (creator_user_id)
  where creator_status = 'active' and exclusive;
create index if not exists agency_creator_memberships_agency_idx
  on public.agency_creator_memberships (agency_id, creator_status);
create index if not exists agency_creator_memberships_user_idx
  on public.agency_creator_memberships (creator_user_id, creator_status);

create trigger agency_creator_memberships_set_updated_at
before update on public.agency_creator_memberships
for each row execute function public.set_updated_at();

create table if not exists public.creator_performance_daily (
  id uuid primary key default gen_random_uuid(),
  creator_user_id uuid not null references auth.users (id) on delete cascade,
  agency_id uuid references public.agencies (id) on delete set null,
  report_date date not null,
  eligible_revenue_minor bigint not null default 0,
  currency char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  active_days smallint not null default 0 check (active_days between 0 and 1),
  qualified_actions integer not null default 0,
  approved_content_count integer not null default 0,
  referred_users integer not null default 0,
  engagement_metrics jsonb not null default '{}'::jsonb
    check (jsonb_typeof(engagement_metrics) = 'object'),
  created_at timestamptz not null default now(),
  unique (creator_user_id, agency_id, report_date, currency)
);

create index if not exists creator_performance_daily_agency_idx
  on public.creator_performance_daily (agency_id, report_date desc);
create index if not exists creator_performance_daily_user_idx
  on public.creator_performance_daily (creator_user_id, report_date desc);

-- ---------------------------------------------------------------------------
-- 6) Sözleşmeler ve kabul kayıtları
-- ---------------------------------------------------------------------------

create table if not exists public.agency_agreements (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  title text not null default 'Agency Agreement',
  current_version_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agency_id)
);

create trigger agency_agreements_set_updated_at
before update on public.agency_agreements
for each row execute function public.set_updated_at();

create table if not exists public.agency_agreement_versions (
  id uuid primary key default gen_random_uuid(),
  agreement_id uuid not null references public.agency_agreements (id) on delete cascade,
  version smallint not null check (version between 1 and 99),
  body_md text not null check (char_length(body_md) between 1 and 200000),
  terms_hash text not null check (char_length(terms_hash) between 16 and 128),
  effective_from timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (agreement_id, version)
);

alter table public.agency_agreements
  add constraint agency_agreements_current_version_fk
  foreign key (current_version_id) references public.agency_agreement_versions (id)
  on delete set null;

create table if not exists public.creator_agreements (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid references public.agencies (id) on delete cascade,
  title text not null default 'Creator Agreement',
  current_version_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists creator_agreements_agency_uidx
  on public.creator_agreements (agency_id) where agency_id is not null;

create trigger creator_agreements_set_updated_at
before update on public.creator_agreements
for each row execute function public.set_updated_at();

create table if not exists public.creator_agreement_versions (
  id uuid primary key default gen_random_uuid(),
  agreement_id uuid not null references public.creator_agreements (id) on delete cascade,
  version smallint not null check (version between 1 and 99),
  body_md text not null check (char_length(body_md) between 1 and 200000),
  terms_hash text not null check (char_length(terms_hash) between 16 and 128),
  effective_from timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (agreement_id, version)
);

alter table public.creator_agreements
  add constraint creator_agreements_current_version_fk
  foreign key (current_version_id) references public.creator_agreement_versions (id)
  on delete set null;

create table if not exists public.agreement_acceptances (
  id uuid primary key default gen_random_uuid(),
  agreement_kind text not null check (agreement_kind in ('agency', 'creator')),
  agency_id uuid references public.agencies (id) on delete set null,
  agency_version_id uuid references public.agency_agreement_versions (id) on delete cascade,
  creator_version_id uuid references public.creator_agreement_versions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  terms_hash text not null,
  accepted_at timestamptz not null default now(),
  ip text,
  user_agent text,
  constraint agreement_acceptances_version_kind check (
    (agreement_kind = 'agency' and agency_version_id is not null and creator_version_id is null)
    or (agreement_kind = 'creator' and creator_version_id is not null and agency_version_id is null)
  )
);

create unique index if not exists agreement_acceptances_agency_version_uidx
  on public.agreement_acceptances (agency_version_id, user_id)
  where agreement_kind = 'agency';
create unique index if not exists agreement_acceptances_creator_version_uidx
  on public.agreement_acceptances (creator_version_id, user_id)
  where agreement_kind = 'creator';
create index if not exists agreement_acceptances_user_idx
  on public.agreement_acceptances (user_id, accepted_at desc);
create index if not exists agreement_acceptances_agency_idx
  on public.agreement_acceptances (agency_id, accepted_at desc);

-- ---------------------------------------------------------------------------
-- 7) Komisyon defteri, cüzdan ve ödeme
-- ---------------------------------------------------------------------------

create table if not exists public.agency_commission_ledger (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  representative_id uuid references public.agency_representatives (id) on delete set null,
  creator_user_id uuid references auth.users (id) on delete restrict,
  membership_id uuid references public.agency_creator_memberships (id) on delete set null,
  commission_plan_id uuid references public.commission_plans (id) on delete restrict,
  commission_type public.commission_plan_type not null,
  source_type text not null
    check (source_type in ('creator_release', 'referral_event', 'adjustment', 'performance_bonus', 'campaign')),
  source_transaction_id text,
  source_currency char(3) not null default 'USD' check (source_currency ~ '^[A-Z]{3}$'),
  gross_amount_minor bigint not null default 0,
  eligible_base_minor bigint not null default 0,
  commission_rate_bps integer
    check (commission_rate_bps is null or commission_rate_bps between 0 and 10000),
  commission_amount_minor bigint not null,
  currency_code char(3) not null check (currency_code ~ '^[A-Z]{3}$'),
  exchange_rate_id uuid references public.exchange_rates (id) on delete set null,
  ledger_status public.agency_ledger_status not null default 'pending',
  reference_period text,
  idempotency_key text not null unique,
  note text check (note is null or char_length(note) <= 600),
  reversal_of_id uuid references public.agency_commission_ledger (id) on delete set null,
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  settled_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists agency_ledger_agency_idx
  on public.agency_commission_ledger (agency_id, ledger_status, created_at desc);
create index if not exists agency_ledger_creator_idx
  on public.agency_commission_ledger (creator_user_id, created_at desc)
  where creator_user_id is not null;
create index if not exists agency_ledger_rep_idx
  on public.agency_commission_ledger (representative_id, created_at desc)
  where representative_id is not null;
create index if not exists agency_ledger_plan_idx
  on public.agency_commission_ledger (commission_plan_id);

-- Defter satırı silinemez; mali alanları sonradan değiştirilemez.
create trigger agency_ledger_no_delete
before delete on public.agency_commission_ledger
for each row execute function public.prevent_financial_mutation();

create or replace function public.agency_ledger_guard()
returns trigger
language plpgsql
as $$
begin
  if new.agency_id is distinct from old.agency_id
     or new.representative_id is distinct from old.representative_id
     or new.creator_user_id is distinct from old.creator_user_id
     or new.membership_id is distinct from old.membership_id
     or new.commission_plan_id is distinct from old.commission_plan_id
     or new.commission_type is distinct from old.commission_type
     or new.source_type is distinct from old.source_type
     or new.source_transaction_id is distinct from old.source_transaction_id
     or new.source_currency is distinct from old.source_currency
     or new.gross_amount_minor is distinct from old.gross_amount_minor
     or new.eligible_base_minor is distinct from old.eligible_base_minor
     or new.commission_rate_bps is distinct from old.commission_rate_bps
     or new.commission_amount_minor is distinct from old.commission_amount_minor
     or new.currency_code is distinct from old.currency_code
     or new.exchange_rate_id is distinct from old.exchange_rate_id
     or new.idempotency_key is distinct from old.idempotency_key
     or new.created_at is distinct from old.created_at then
    raise exception 'immutable_financial_record' using errcode = '55000';
  end if;
  return new;
end;
$$;

create trigger agency_ledger_guard
before update on public.agency_commission_ledger
for each row execute function public.agency_ledger_guard();

create table if not exists public.agency_wallets (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  currency_code char(3) not null check (currency_code ~ '^[A-Z]{3}$'),
  available_balance_minor bigint not null default 0,
  pending_balance_minor bigint not null default 0,
  on_hold_balance_minor bigint not null default 0,
  lifetime_paid_minor bigint not null default 0,
  updated_at timestamptz not null default now(),
  unique (agency_id, currency_code)
);

create trigger agency_wallets_set_updated_at
before update on public.agency_wallets
for each row execute function public.set_updated_at();

create table if not exists public.agency_wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  transaction_type text not null
    check (transaction_type in ('commission_pending', 'commission_available', 'commission_hold',
      'commission_reversed', 'payout_reserved', 'payout_released', 'payout_paid', 'adjustment')),
  amount_minor bigint not null check (amount_minor <> 0),
  currency_code char(3) not null check (currency_code ~ '^[A-Z]{3}$'),
  reference_type text,
  reference_id uuid,
  idempotency_key text not null unique,
  note text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists agency_wallet_tx_agency_idx
  on public.agency_wallet_transactions (agency_id, created_at desc);

create trigger agency_wallet_tx_no_delete
before delete on public.agency_wallet_transactions
for each row execute function public.prevent_financial_mutation();

create table if not exists public.agency_payout_profiles (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete cascade,
  country_code char(2) not null check (country_code ~ '^[A-Z]{2}$'),
  payout_method text not null
    check (payout_method in ('bank_transfer', 'iban', 'local_transfer', 'mobile_money',
      'paypal', 'wise', 'payoneer', 'usdc', 'manual')),
  account_holder_name text not null check (char_length(btrim(account_holder_name)) between 2 and 120),
  bank_name text check (bank_name is null or char_length(bank_name) <= 120),
  provider_reference text check (provider_reference is null or char_length(provider_reference) <= 200),
  destination_details jsonb not null default '{}'::jsonb
    check (jsonb_typeof(destination_details) = 'object'),
  encrypted_sensitive_data_reference text,
  currency_code char(3) not null default 'USD' check (currency_code ~ '^[A-Z]{3}$'),
  verification_status public.agency_payout_profile_status not null default 'pending',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists agency_payout_profiles_agency_idx
  on public.agency_payout_profiles (agency_id, active);
create index if not exists agency_payout_profiles_reference_idx
  on public.agency_payout_profiles (lower(provider_reference))
  where provider_reference is not null;

create trigger agency_payout_profiles_set_updated_at
before update on public.agency_payout_profiles
for each row execute function public.set_updated_at();

alter table public.agencies
  add constraint agencies_payout_profile_fk
  foreign key (payout_profile_id) references public.agency_payout_profiles (id)
  on delete set null;

create table if not exists public.agency_payouts (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies (id) on delete restrict,
  amount_minor bigint not null check (amount_minor > 0),
  currency_code char(3) not null check (currency_code ~ '^[A-Z]{3}$'),
  payout_method text not null,
  payout_provider text,
  payout_reference text,
  destination_profile_id uuid not null references public.agency_payout_profiles (id) on delete restrict,
  payout_status public.agency_payout_status not null default 'requested',
  requested_by uuid not null references auth.users (id) on delete restrict,
  requested_at timestamptz not null default now(),
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  processed_by uuid references auth.users (id) on delete set null,
  processed_at timestamptz,
  failure_reason text check (failure_reason is null or char_length(failure_reason) <= 600),
  client_reference text not null check (char_length(client_reference) between 8 and 120),
  idempotency_key text not null unique,
  updated_at timestamptz not null default now(),
  unique (agency_id, client_reference)
);

create index if not exists agency_payouts_agency_idx
  on public.agency_payouts (agency_id, requested_at desc);
create index if not exists agency_payouts_status_idx
  on public.agency_payouts (payout_status, requested_at desc);

create trigger agency_payouts_set_updated_at
before update on public.agency_payouts
for each row execute function public.set_updated_at();

create table if not exists public.agency_payout_events (
  id uuid primary key default gen_random_uuid(),
  payout_id uuid not null references public.agency_payouts (id) on delete restrict,
  agency_id uuid not null references public.agencies (id) on delete restrict,
  status public.agency_payout_status,
  actor_id uuid references auth.users (id) on delete set null,
  provider_reference text,
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists agency_payout_events_payout_idx
  on public.agency_payout_events (payout_id, created_at);

-- ---------------------------------------------------------------------------
-- 8) Denetim izi
-- ---------------------------------------------------------------------------

create table if not exists public.agency_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  agency_id uuid,
  action text not null check (char_length(action) between 1 and 80),
  entity text check (entity is null or char_length(entity) <= 60),
  entity_id text,
  before_data jsonb,
  after_data jsonb,
  reason text,
  ip text,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists agency_audit_log_agency_idx
  on public.agency_audit_log (agency_id, created_at desc);
create index if not exists agency_audit_log_created_idx
  on public.agency_audit_log (created_at desc);

create trigger agency_audit_log_no_delete
before delete on public.agency_audit_log
for each row execute function public.prevent_financial_mutation();

-- ---------------------------------------------------------------------------
-- 9) RLS: tüm erişim RPC katmanından. Tablolar istemciye kapalı.
-- ---------------------------------------------------------------------------

alter table public.agency_settings enable row level security;
alter table public.commission_plans enable row level security;
alter table public.agencies enable row level security;
alter table public.agency_applications enable row level security;
alter table public.agency_members enable row level security;
alter table public.agency_representatives enable row level security;
alter table public.agency_campaigns enable row level security;
alter table public.agency_referral_codes enable row level security;
alter table public.agency_referral_attributions enable row level security;
alter table public.agency_referral_events enable row level security;
alter table public.agency_creator_memberships enable row level security;
alter table public.creator_performance_daily enable row level security;
alter table public.agency_agreements enable row level security;
alter table public.agency_agreement_versions enable row level security;
alter table public.creator_agreements enable row level security;
alter table public.creator_agreement_versions enable row level security;
alter table public.agreement_acceptances enable row level security;
alter table public.agency_commission_ledger enable row level security;
alter table public.agency_wallets enable row level security;
alter table public.agency_wallet_transactions enable row level security;
alter table public.agency_payout_profiles enable row level security;
alter table public.agency_payouts enable row level security;
alter table public.agency_payout_events enable row level security;
alter table public.agency_audit_log enable row level security;

revoke all on public.agency_settings from public, anon, authenticated;
revoke all on public.commission_plans from public, anon, authenticated;
revoke all on public.agencies from public, anon, authenticated;
revoke all on public.agency_applications from public, anon, authenticated;
revoke all on public.agency_members from public, anon, authenticated;
revoke all on public.agency_representatives from public, anon, authenticated;
revoke all on public.agency_campaigns from public, anon, authenticated;
revoke all on public.agency_referral_codes from public, anon, authenticated;
revoke all on public.agency_referral_attributions from public, anon, authenticated;
revoke all on public.agency_referral_events from public, anon, authenticated;
revoke all on public.agency_creator_memberships from public, anon, authenticated;
revoke all on public.creator_performance_daily from public, anon, authenticated;
revoke all on public.agency_agreements from public, anon, authenticated;
revoke all on public.agency_agreement_versions from public, anon, authenticated;
revoke all on public.creator_agreements from public, anon, authenticated;
revoke all on public.creator_agreement_versions from public, anon, authenticated;
revoke all on public.agreement_acceptances from public, anon, authenticated;
revoke all on public.agency_commission_ledger from public, anon, authenticated;
revoke all on public.agency_wallets from public, anon, authenticated;
revoke all on public.agency_wallet_transactions from public, anon, authenticated;
revoke all on public.agency_payout_profiles from public, anon, authenticated;
revoke all on public.agency_payouts from public, anon, authenticated;
revoke all on public.agency_payout_events from public, anon, authenticated;
revoke all on public.agency_audit_log from public, anon, authenticated;

commit;
