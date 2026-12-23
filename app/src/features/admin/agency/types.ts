export interface Paged<T> {
  rows: T[];
  total: number;
}

export interface AgencyOverview {
  stats: {
    pending_applications: number;
    agencies: number;
    active_agencies: number;
    active_creators: number;
    pending_payouts: number;
    fraud_reviews: number;
  };
  pending_payout_amounts: { currency_code: string; count: number; total_minor: number }[];
  commissions: {
    currency_code: string;
    pending_minor: number;
    available_minor: number;
    on_hold_minor: number;
    lifetime_minor: number;
  }[];
  recent_applications: {
    application_id: string;
    agency_name: string;
    country_code: string;
    status: string;
    submitted_at: string | null;
  }[];
  top_agencies_30d: {
    agency_id: string;
    agency_name: string;
    commission_minor: number;
    currency_code: string;
  }[];
}

export interface AgencyApplicationRow {
  id: string;
  agency_name: string;
  country_code: string;
  business_type: string | null;
  status: string;
  applicant_username: string | null;
  applicant_user_id: string;
  submitted_at: string | null;
  created_at: string;
}

export interface AgencyApplicationDetail extends AgencyApplicationRow {
  legal_name: string | null;
  operating_countries: string[] | null;
  website_url: string | null;
  social_links: Record<string, unknown> | null;
  contact_details: Record<string, unknown> | null;
  business_documents: unknown;
  review_note: string | null;
  terms_accepted_at: string | null;
  reviewed_at: string | null;
  applicant: {
    user_id: string;
    username: string;
    display_name: string | null;
    country_code: string | null;
    avatar_url: string | null;
    created_at: string | null;
  };
  agency_id: string | null;
}

export interface AgencyRow {
  id: string;
  name: string;
  slug: string;
  country_code: string;
  status: string;
  verification_status: string;
  agency_level: number;
  owner_username: string;
  created_at: string;
  approved_at: string | null;
  members: number;
  creators: number;
  referrals: number;
  commission_minor: number | null;
  currency_code: string | null;
}

export interface CommissionPlan {
  id: string;
  name: string;
  plan_type: string;
  country_code: string | null;
  currency_code: string;
  calculation_method: string;
  commission_rate_bps: number | null;
  fixed_amount_minor: number | null;
  minimum_threshold_minor: number | null;
  maximum_amount_minor: number | null;
  revenue_basis: string;
  qualification_events: string[] | null;
  tiers: unknown;
  status: string;
  version: number;
  effective_from: string;
  effective_until: string | null;
  created_at?: string;
  approved_at?: string | null;
  agencies_using?: number;
  is_default?: boolean;
}

export interface AgencyDetail {
  agency: {
    id: string;
    name: string;
    slug: string;
    legal_name: string | null;
    owner_user_id: string;
    country_code: string;
    operating_countries: string[] | null;
    status: string;
    verification_status: string;
    agency_level: number;
    description: string | null;
    website_url: string | null;
    contact_email: string | null;
    contact_phone: string | null;
    logo_url: string | null;
    created_at: string;
    approved_at: string | null;
    commission_plan_id: string | null;
    commission_plan: CommissionPlan | null;
  };
  application: AgencyApplicationDetail | null;
  members: {
    member_id: string;
    user_id: string;
    username: string;
    role: string;
    status: string;
    joined_at: string | null;
  }[];
  wallets:
    | {
        agency_id: string;
        currency_code: string;
        available_balance_minor: number;
        pending_balance_minor: number;
        on_hold_balance_minor: number;
        lifetime_paid_minor: number;
        updated_at: string;
      }[]
    | null;
  recent_ledger: {
    id: string;
    commission_type: string;
    ledger_status: string;
    commission_amount_minor: number;
    currency_code: string;
    source_type: string;
    created_at: string;
  }[];
  recent_payouts: {
    id: string;
    amount_minor: number;
    currency_code: string;
    payout_status: string;
    requested_at: string;
  }[];
}

export interface AgencyLedgerRow {
  id: string;
  agency_id: string;
  agency_name: string;
  commission_type: string;
  source_type: string;
  source_transaction_id: string | null;
  gross_amount_minor: number;
  eligible_base_minor: number;
  commission_rate_bps: number | null;
  commission_amount_minor: number;
  currency_code: string;
  ledger_status: string;
  creator_username: string | null;
  representative_username: string | null;
  plan_name: string | null;
  reversal_of_id: string | null;
  created_at: string;
  settled_at: string | null;
}

export interface AgencyPayoutRow {
  id: string;
  agency_id: string;
  agency_name: string;
  amount_minor: number;
  currency_code: string;
  payout_method: string;
  payout_status: string;
  requested_at: string;
  approved_at: string | null;
  processed_at: string | null;
  payout_reference: string | null;
  country_code: string;
  account_holder_name: string;
}

export interface AgencyPayoutProfileRow {
  id: string;
  agency_id: string;
  agency_name: string;
  country_code: string;
  payout_method: string;
  account_holder_name: string;
  bank_name: string | null;
  provider_reference: string | null;
  currency_code: string;
  verification_status: string;
  created_at: string;
}

export interface AgencyFraudRow {
  attribution_id: string;
  agency_id: string;
  agency_name: string;
  referred_user_id: string;
  username: string;
  country_code: string | null;
  fraud_status: string;
  risk_score: number;
  attributed_at: string;
  event_count: number;
  qualified: boolean;
  commission_minor: number | null;
  currency_code: string | null;
}

export interface AgencyAuditRow {
  id: string;
  agency_id: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  before: unknown;
  after: unknown;
  reason: string | null;
  actor_id: string | null;
  created_at: string;
}

export interface AgencyReport {
  from: string;
  to: string;
  daily: {
    date: string;
    referrals: number;
    qualified: number;
    commission_minor: number;
    currency_code: string;
  }[];
  countries: { country_code: string; agencies: number; referrals: number; qualified: number }[];
  top_agencies: { agency_id: string; agency_name: string; commission_minor: number; currency_code: string }[];
  payouts: {
    currency_code: string;
    count: number;
    total_minor: number;
    paid_count: number;
    paid_minor: number;
  }[];
  currencies: {
    currency_code: string;
    pending_minor: number | null;
    available_minor: number | null;
    on_hold_minor: number | null;
    paid_minor: number;
  }[];
}

export interface AgencySettings {
  default_currency: string;
  min_payout_minor: number;
  attribution_model: string;
  attribution_window_days: number;
  exclusivity_default: boolean;
  payout_provider: string | null;
  verification_required_countries: string[] | null;
  applications_open: boolean;
  commission_hold_days: number;
  updated_at: string | null;
}

/** agency_documents satırı (tablo RPC dışında okunamaz). */
export interface AgencyDocumentRow {
  id: string;
  kind: string;
  storage_path: string;
  original_name: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  document_status: string;
  review_note: string | null;
  created_at: string;
}

export interface AgencyVerificationPayoutProfile {
  id: string;
  payout_method: string;
  currency_code: string;
  country_code: string | null;
  account_holder_name: string;
  provider_reference_masked: string | null;
  verification_status: string;
  active: boolean;
  is_default: boolean;
  review_note: string | null;
  created_at: string;
}

/** agency_verification_overview — ajans paneliyle aynı sözleşme. */
export interface AgencyVerificationOverview {
  agency_id: string;
  agency_status: string;
  verification_status: string;
  required_kinds: string[];
  present_kinds: string[];
  missing_kinds: string[];
  documents: AgencyDocumentRow[];
  document_count: number;
  payout_profiles: AgencyVerificationPayoutProfile[];
  payout_ready: boolean;
  agreement_accepted: boolean;
  contact_ready: boolean;
  can_submit: boolean;
  checklist: { key: string; done: boolean }[];
}

/** Belge listesi hem ajans kaydı hem başvuru jsonb aynası için düzleştirilir. */
export interface FlatAgencyDocument {
  id: string | null;
  kind: string;
  path: string;
  mime_type: string | null;
  size_bytes: number | null;
  status: string | null;
  note: string | null;
  created_at: string | null;
}
