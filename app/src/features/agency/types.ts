/**
 * Sigo Ajans Programı — mobil veri tipleri.
 *
 * Tüm değerler sunucudaki güvenlik tanımlayıcı RPC'lerden gelir; istemci
 * nihai komisyon, bakiye veya ödeme durumu hesaplamaz. Para alanları minor
 * birimdir (USD için sent) ve para birimi her satırda ayrı taşınır.
 */

export type AgencyRole = 'owner' | 'admin' | 'manager' | 'representative' | 'finance' | 'viewer';

export type ApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'withdrawn';

export type CreatorStatus =
  | 'invited'
  | 'pending_acceptance'
  | 'active'
  | 'paused'
  | 'terminated'
  | 'rejected';

export type LedgerStatus =
  | 'pending'
  | 'approved'
  | 'available'
  | 'on_hold'
  | 'paid'
  | 'reversed'
  | 'rejected';

export type PayoutStatus =
  | 'requested'
  | 'under_review'
  | 'approved'
  | 'processing'
  | 'paid'
  | 'rejected'
  | 'failed'
  | 'cancelled';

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
  revenue_basis: string | null;
  qualification_events: string[] | null;
  tiers: unknown;
  status: string;
  version: number;
  effective_from: string | null;
  effective_until: string | null;
  is_default?: boolean;
}

export interface AgencyApplication {
  id: string;
  agency_id: string | null;
  requested_agency_name: string;
  legal_name: string | null;
  country_code: string;
  operating_countries: string[] | null;
  business_type: string;
  website_url: string | null;
  social_links: unknown;
  contact_details: unknown;
  business_documents: unknown;
  application_status: ApplicationStatus;
  terms_version: string | null;
  terms_accepted_at: string | null;
  review_note: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface AgencyMembership {
  member_id: string;
  agency_id: string;
  agency_name: string;
  agency_slug: string | null;
  agency_status: string;
  verification_status: string;
  role: AgencyRole;
  member_status: 'invited' | 'active' | 'suspended' | 'removed';
  joined_at: string | null;
}

export interface CreatorMembershipSummary {
  membership_id: string;
  agency_id: string;
  agency_name: string;
  creator_status: CreatorStatus;
  contract_status: string;
  exclusive: boolean;
  commission_plan: CommissionPlan | null;
  start_date: string | null;
  end_date: string | null;
  created_at: string;
}

export interface RepresentativeRole {
  agency_id: string;
  agency_name: string;
  representative_id: string;
  representative_code: string | null;
  status: string;
}

export interface AttributionSummary {
  agency_id: string;
  agency_name: string | null;
  attributed_at: string;
  expires_at: string | null;
}

export interface AgencyMe {
  user_id: string;
  is_platform_admin: boolean;
  application: AgencyApplication | null;
  memberships: AgencyMembership[];
  creator_memberships: CreatorMembershipSummary[];
  representative_roles: RepresentativeRole[];
  attribution: AttributionSummary | null;
  unread_notifications: number;
}

export interface AgencyWallet {
  agency_id: string;
  currency_code: string;
  available_balance_minor: number;
  pending_balance_minor: number;
  on_hold_balance_minor: number;
  lifetime_paid_minor: number;
  updated_at: string;
}

export interface AgencyDashboard {
  agency: {
    id: string;
    name: string;
    slug: string | null;
    legal_name: string | null;
    country_code: string;
    operating_countries: string[] | null;
    status: string;
    verification_status: string;
    agency_level: number;
    logo_url: string | null;
    description: string | null;
    website_url: string | null;
    contact_email: string | null;
    contact_phone: string | null;
    created_at: string;
    approved_at: string | null;
    commission_plan: CommissionPlan | null;
  };
  role: AgencyRole;
  stats: {
    referrals: number;
    registered: number;
    qualified: number;
    active_users: number;
    active_representatives: number;
    active_creators: number;
    pending_creator_invites: number;
    creator_commission_base_usd_minor: number;
    conversion_rate_bps: number;
  };
  wallets: AgencyWallet[] | null;
  ledger_totals: {
    currency_code: string;
    pending_minor: number;
    available_minor: number;
    on_hold_minor: number;
    paid_minor: number;
  }[] | null;
  monthly: { month: string; referrals: number; qualified: number }[] | null;
  countries: { country_code: string; referrals: number; qualified: number }[] | null;
}

export interface AgencyTeamMember {
  member_id: string;
  user_id: string;
  username: string | null;
  avatar_url: string | null;
  country_code: string | null;
  role: AgencyRole;
  status: string;
  joined_at: string | null;
  created_at: string;
  representative_id: string | null;
  representative_code: string | null;
  representative_status: string | null;
  attributions: number;
  qualified: number;
  commission_total: number;
  commission_currency: string | null;
  last_active_at: string | null;
}

export interface AgencyInviteCandidate {
  user_id: string;
  username: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  already_team_member: boolean;
  creator_status: CreatorStatus | null;
  exclusive_elsewhere: boolean;
}

export interface AgencyCampaign {
  id: string;
  code: string;
  name: string;
  status: string;
  country_code: string | null;
  language_code: string | null;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
  codes: number;
  attributions: number;
}

export interface AgencyCode {
  id: string;
  code: string;
  status: string;
  country_code: string | null;
  language_code: string | null;
  valid_from: string | null;
  valid_until: string | null;
  created_at: string;
  campaign_id: string | null;
  campaign_name: string | null;
  representative_id: string | null;
  representative_username: string | null;
  attributions: number;
}

export interface AgencyAttribution {
  id: string;
  user_id: string;
  username: string | null;
  country_code: string | null;
  attributed_at: string;
  expires_at: string | null;
  acquisition_source: string | null;
  status: string;
  fraud_status: string;
  risk_score: number | null;
  representative_username: string | null;
  code: string | null;
  registered_at: string | null;
  qualified_at: string | null;
  commission_minor: number | null;
  currency_code: string | null;
}

export interface AgencyAttributionPage {
  rows: AgencyAttribution[];
  total: number;
  limit: number;
  offset: number;
}

export interface AgencyWalletTransaction {
  id: string;
  transaction_type: string;
  amount_minor: number;
  currency_code: string;
  reference_type: string | null;
  reference_id: string | null;
  note: string | null;
  created_at: string;
}

export interface AgencyWalletData {
  role: AgencyRole;
  wallets: AgencyWallet[];
  transactions: AgencyWalletTransaction[];
  min_payout_minor: number | null;
  min_payout_currency?: string | null;
}

export interface AgencyLedgerEntry {
  id: string;
  commission_type: string;
  source_type: string;
  source_transaction_id: string | null;
  gross_amount_minor: number;
  eligible_base_minor: number;
  commission_rate_bps: number | null;
  commission_amount_minor: number;
  currency_code: string;
  ledger_status: LedgerStatus;
  reference_period: string | null;
  plan_name: string | null;
  creator_username: string | null;
  representative_username: string | null;
  created_at: string;
  settled_at: string | null;
}

export interface AgencyLedgerPage {
  rows: AgencyLedgerEntry[];
  total: number;
  limit: number;
  offset: number;
}

export interface AgencyPayoutProfile {
  id: string;
  country_code: string;
  payout_method: string;
  account_holder_name: string;
  bank_name: string | null;
  provider_reference_masked: string | null;
  currency_code: string;
  verification_status: string;
  active: boolean;
  created_at: string;
}

/** Kurumsal doğrulama panelinin belge türleri (sunucu sözlüğüyle birebir). */
export type AgencyDocumentKind =
  | 'business_registration'
  | 'tax_document'
  | 'id_document'
  | 'proof_of_address'
  | 'website_screenshot'
  | 'contract'
  | 'other';

export type AgencyDocumentStatus = 'submitted' | 'accepted' | 'rejected' | 'removed';

export interface AgencyDocumentRow {
  id: string;
  kind: AgencyDocumentKind;
  storage_path: string;
  original_name: string | null;
  mime_type: string;
  size_bytes: number;
  document_status: AgencyDocumentStatus;
  review_note: string | null;
  created_at: string;
}

export interface AgencyVerificationPayoutProfile extends AgencyPayoutProfile {
  is_default: boolean;
  review_note: string | null;
}

export interface AgencyVerificationOverview {
  agency_id: string;
  agency_status: string;
  verification_status: string;
  required_kinds: AgencyDocumentKind[];
  present_kinds: AgencyDocumentKind[];
  missing_kinds: AgencyDocumentKind[];
  documents: AgencyDocumentRow[];
  document_count: number;
  payout_profiles: AgencyVerificationPayoutProfile[];
  payout_ready: boolean;
  agreement_accepted: boolean;
  contact_ready: boolean;
  can_submit: boolean;
  checklist: { key: string; done: boolean }[];
}

export interface AgencyPayout {
  id: string;
  amount_minor: number;
  currency_code: string;
  payout_method: string;
  payout_status: PayoutStatus;
  payout_reference: string | null;
  requested_at: string;
  approved_at: string | null;
  processed_at: string | null;
  failure_reason: string | null;
  provider_reference_masked: string | null;
}

export interface AgencyPayoutPage {
  rows: AgencyPayout[];
  total: number;
  limit: number;
  offset: number;
}

export interface AgencySettings {
  agency: {
    id: string;
    name: string;
    slug: string | null;
    legal_name: string | null;
    country_code: string;
    operating_countries: string[] | null;
    primary_language: string | null;
    supported_languages: string[] | null;
    logo_url: string | null;
    description: string | null;
    website_url: string | null;
    contact_email: string | null;
    contact_phone: string | null;
    status: string;
    verification_status: string;
    created_at: string;
  };
  role: AgencyRole;
}

export interface AgencyAgreementDoc {
  version_id: string;
  version: number;
  title: string;
  body_md: string;
  terms_hash: string;
  effective_from: string | null;
  accepted?: boolean;
}

export interface AgencyAgreements {
  agency_agreement: AgencyAgreementDoc | null;
  creator_agreement: AgencyAgreementDoc | null;
}

export interface AgencyNotification {
  id: string;
  kind: string | null;
  agency_id: string | null;
  data: Record<string, unknown> | null;
  read_at: string | null;
  created_at: string;
}

export interface AgencyNotificationPage {
  rows: AgencyNotification[];
  total: number;
}

export interface AgencyCreatorMembershipRow {
  membership_id: string;
  creator_user_id: string;
  username: string | null;
  avatar_url: string | null;
  country_code: string | null;
  creator_status: CreatorStatus;
  contract_status: string;
  exclusive: boolean;
  commission_plan: CommissionPlan | null;
  effective_plan: CommissionPlan | null;
  start_date: string | null;
  end_date: string | null;
  accepted_at: string | null;
  created_at: string;
  revenue_30d_usd_minor: number;
  agency_commission_30d_minor: number;
  commission_currency: string | null;
  gifts_30d_count: number;
  gifts_30d_coins: number;
  calls_30d: number;
  minutes_30d: number;
  last_active_at: string | null;
}

export interface AgencyCommissionBucket {
  currency_code: string;
  total_minor: number;
  pending_minor: number;
  available_minor: number;
  on_hold_minor: number;
  paid_minor: number;
}

export interface AgencyEarningsSummary {
  role: AgencyRole;
  totals: {
    gross_all_time_minor: number;
    platform_commission_all_time_minor: number;
    net_all_time_minor: number;
    gross_30d_minor: number;
    platform_commission_30d_minor: number;
    net_30d_minor: number;
    gross_today_minor: number;
    net_today_minor: number;
    creator_count: number;
    active_creator_count: number;
    representative_count: number;
    agency_commission: AgencyCommissionBucket[];
    agency_creator_commission: AgencyCommissionBucket[];
  };
  creators: {
    membership_id: string;
    creator_user_id: string;
    username: string | null;
    avatar_url: string | null;
    country_code: string | null;
    creator_status: CreatorStatus;
    contract_status: string;
    exclusive: boolean;
    start_date: string | null;
    end_date: string | null;
    last_active_at: string | null;
    plan_name: string | null;
    gross_all_time_minor: number;
    platform_commission_all_time_minor: number;
    net_all_time_minor: number;
    gross_30d_minor: number;
    net_30d_minor: number;
    agency_commission: AgencyCommissionBucket[];
  }[];
  representatives: {
    user_id: string;
    username: string | null;
    avatar_url: string | null;
    representative_code: string | null;
    status: string;
    attributions: number;
    qualified: number;
    last_active_at: string | null;
    commission: AgencyCommissionBucket[];
  }[];
}

export interface CreatorDashboard {
  membership: {
    membership_id: string;
    agency_id: string;
    agency_name: string;
    creator_status: CreatorStatus;
    contract_status: string;
    exclusive: boolean;
    start_date: string | null;
    end_date: string | null;
    commission_plan: CommissionPlan | null;
  } | null;
  revenue: { gross_minor: number; net_minor: number; currency: string };
  agency_share: {
    currency_code: string;
    total_minor: number;
    pending_minor: number;
    available_minor: number;
  }[] | null;
  wallet: {
    pending_minor: number;
    available_minor: number;
    withdrawn_minor: number;
    in_transaction_minor: number;
    currency: string;
  };
  daily: { date: string; net_minor: number; gross_minor: number }[] | null;
  invitations: {
    membership_id: string;
    agency_id: string;
    agency_name: string;
    creator_status: CreatorStatus;
    contract_status: string;
    exclusive: boolean;
    created_at: string;
  }[] | null;
  memberships: {
    membership_id: string;
    agency_id: string;
    agency_name: string;
    creator_status: CreatorStatus;
    contract_status: string;
    exclusive: boolean;
    start_date: string | null;
    end_date: string | null;
  }[] | null;
}

export interface CreatorEarning {
  id: string;
  entry_type: string;
  gross_coins: number | null;
  net_coins: number | null;
  gross_minor: number;
  net_minor: number;
  currency: string;
  status: string;
  created_at: string;
  agency_commission_minor: number | null;
  agency_commission_currency: string | null;
  agency_name: string | null;
}

export interface CreatorEarningPage {
  rows: CreatorEarning[];
  total: number;
  limit: number;
  offset: number;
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
  }[] | null;
  countries: { country_code: string; referrals: number; qualified: number }[] | null;
  codes: { code: string; campaign_name: string | null; attributions: number }[] | null;
}
