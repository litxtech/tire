import type { CryptoAsset, CryptoNetwork } from '@/features/earnings/types';
import type { AgencyPowerBreakdown } from '@/features/agencies/types';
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
  /** Ajans paneli giriş bilgilerinin gönderildiği e-posta ve gönderim zamanı. */
  portal_email?: string | null;
  portal_invited_at?: string | null;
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
  /** Güç puanı kırılımı (son 30 gün); eski sunucuda null olabilir. */
  power?: AgencyPowerBreakdown | null;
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
  /** Kripto varışlarında dolar; ağ yalnızca hedefi bildirir. */
  crypto_network?: CryptoNetwork | null;
  crypto_asset?: CryptoAsset | null;
  crypto_address_masked?: string | null;
}

/**
 * Ajans kurumu artık doğrulama için belge toplamaz. Bu satırlar yalnızca
 * sistem kaldırılmadan önce yüklenmiş eski kayıtları gösterir; tür gevşek
 * bırakıldı çünkü sunucu eski satırlarda eski sözlüğü döndürmeye devam edebilir.
 */
export type AgencyDocumentStatus = 'submitted' | 'accepted' | 'rejected' | 'removed';

export interface AgencyDocumentRow {
  id: string;
  kind: string;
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
  /** Daima boş: doğrulama belge istemiyor. Eski istemciler için tutulur. */
  required_kinds: string[];
  present_kinds: string[];
  missing_kinds: string[];
  documents: AgencyDocumentRow[];
  document_count: number;
  payout_profiles: AgencyVerificationPayoutProfile[];
  /** En az bir etkin ödeme hesabı varsa true; admin onayı beklenmez. */
  payout_ready: boolean;
  agreement_accepted: boolean;
  contact_ready: boolean;
  can_submit: boolean;
  checklist: { key: string; done: boolean }[];
  /** true: talep anında doğrulanır, yönetici kararı yok. */
  auto_verified?: boolean;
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
    /** 20270228950000: ajans profilinin kapak resim. */
    cover_url?: string | null;
    /** R2 nesne anahtarları: görsel değişince/silinince eski nesne bundan silinir. */
    logo_key?: string | null;
    cover_key?: string | null;
    /** Halka açık bio; boşsa sunucu `description`ı gösterir. */
    public_bio?: string | null;
    description: string | null;
    website_url: string | null;
    contact_email: string | null;
    contact_phone: string | null;
    status: string;
    verification_status: string;
    /** Ajans kimlik hesabı (profil sayfasının sahibi); henüz yoksa null. */
    agency_user_id?: string | null;
    /** Kimlik hesabının kullanıcı adı — "Ajans profilini gör" bağlantısı için. */
    identity_username?: string | null;
    identity_status?: string | null;
    /** 20270228950000: ajansın kendi listeleme/başvuru/görünürlük anahtarları. */
    listing_enabled?: boolean;
    applications_open?: boolean;
    show_team?: boolean;
    show_rates?: boolean;
    show_volume?: boolean;
    highlights?: { label: string; value: string }[] | null;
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
  /** Sunucunun gerçekten döndürdüğü dil; çeviri yoksa 'en'. */
  locale?: string;
  /** İstenen dil bulunamadı ve başka bir dile düşüldüyse true. */
  fallback?: boolean;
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
  /**
   * Üreticinin içerik geçmişi: ajans analizi kullanıcı bazında bunu gösterir.
   * Alanlar sunucu migrationıyla gelir, o yüzden isteğe bağlıdır (eski sürüm
   * bu anahtarları dönürmez) ve ekranda `?? 0` ile okunur.
   */
  stories_30d?: number;
  stories_all?: number;
  lives_30d?: number;
  live_minutes_30d?: number;
  live_minutes_all?: number;
  live_peak_viewers?: number;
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

// ---------------------------------------------------------------------------
// Canlı yayın izleme (agency_live_monitor / agency_creator_earnings_breakdown)
// Sunucu yalnızca güvenilir olaylardan ölçülen süreleri ve doğrulanmış
// earnings_ledger / agency_commission_ledger satırlarından türetilen tutarları
// döndürür. İstemci hiçbir alanı yeniden hesaplamaz.
// ---------------------------------------------------------------------------
export type AgencyLiveStatus =
  | 'LIVE'
  | 'PAUSED'
  | 'ONLINE'
  | 'OFFLINE'
  | 'COMPLETED'
  | 'INCOMPLETE'
  | 'NOT_STARTED'
  | 'SUSPENDED';

export type AgencyLiveGoalStatus = 'COMPLETED' | 'IN_PROGRESS' | 'NOT_STARTED';

export interface AgencyLiveSummary {
  total_creators: number;
  active_creators: number;
  pending_creators: number;
  live_now: number;
  paused_now: number;
  online_now: number;
  completed_today: number;
  incomplete_today: number;
  not_started_today: number;
  suspended_now: number;
  today_seconds_total: number;
  range_seconds_total: number;
  month_seconds_total: number;
  today_net_minor: number;
  today_gross_minor: number;
  month_net_minor: number;
  today_agency_commission_minor: number;
  month_agency_commission_minor: number;
}

export interface AgencyLiveCreatorRow {
  creator_user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  membership_status: CreatorStatus;
  status: AgencyLiveStatus;
  live_status: 'LIVE' | 'PAUSED' | 'ONLINE' | 'OFFLINE';
  goal_status: AgencyLiveGoalStatus;
  session_status: 'live' | 'paused' | 'ended' | null;
  is_live: boolean;
  live_started_at: string | null;
  live_seconds_now: number;
  today_seconds: number;
  range_seconds: number;
  weekly_seconds: number;
  monthly_seconds: number;
  daily_target_seconds: number;
  weekly_target_seconds: number;
  monthly_target_seconds: number;
  today_remaining_seconds: number;
  today_extra_seconds: number;
  today_completion_bps: number;
  month_completion_bps: number;
  today_net_minor: number;
  today_gross_minor: number;
  month_net_minor: number;
  today_commission_minor: number;
  month_commission_minor: number;
  currency: string;
  last_seen_at: string | null;
  last_live_at: string | null;
  last_activity_at: string | null;
}

export interface AgencyLiveMonitor {
  server_time: string;
  from: string;
  to: string;
  currency: string;
  summary: AgencyLiveSummary;
  filtered_total: number;
  creators: AgencyLiveCreatorRow[];
}

export interface AgencyEarningsBreakdownSource {
  entry_type: string;
  entries: number;
  gross_minor: number;
  platform_commission_minor: number;
  net_minor: number;
  pending_minor: number;
  available_minor: number;
  paid_minor: number;
  reversed_minor: number;
}

export interface AgencyCreatorEarningsBreakdown {
  from: string;
  to: string;
  currency: string;
  sources: AgencyEarningsBreakdownSource[];
  totals: {
    entries: number;
    gross_minor: number;
    platform_commission_minor: number;
    net_minor: number;
    pending_minor: number;
    available_minor: number;
    paid_minor: number;
    reversed_minor: number;
  };
  unpriced_entries: number;
  agency_commission_minor: number;
  note: 'verified_ledger_only';
}

export interface AgencyLiveMonitorQuery {
  from?: string | null;
  to?: string | null;
  status?: string | null;
  search?: string | null;
  limit?: number;
  offset?: number;
}

// ------------------------------------------------------------------ Contact
// Ajans iletişim talepleri (`agency_contact_requests` tablosu, RPC-only).
export type AgencyContactCategory = 'general' | 'bank' | 'payout' | 'verification' | 'technical';
export type AgencyContactStatus = 'new' | 'in_progress' | 'resolved' | 'closed';

export interface AgencyContactRequest {
  id: string;
  agency_id: string | null;
  agency_name?: string | null;
  category: AgencyContactCategory;
  subject: string;
  message: string;
  status: AgencyContactStatus;
  source: string;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  /** Yalnızca yönetim yanıtlarında dolu gelir; kullanıcı listesinde null'dır. */
  admin_note?: string | null;
  /** Kullanıcı listesinde talebi oluşturan e-posta (maskesiz değil, kendi hesabı). */
  requester_email?: string | null;
  requester_username?: string | null;
}

export interface AgencyContactRequestPage {
  rows: AgencyContactRequest[];
  total: number;
}

// ------------------------------------------------- Görüşme içi paket satışları
// Ajans üyelerinin görüntülü görüşme sırasında karşı tarafa sattırdığı coin
// paketleri (20270413000000_call_package_sales). Sunucu yalnızca ödenmiş ve
// gerçek (live) satışları döndürür; tutar/coin istemcide hesaplanmaz.
export interface AgencyInCallSaleRow {
  id: string;
  call_id: string;
  host_id: string;
  host_username: string | null;
  host_avatar_url: string | null;
  host_country: string | null;
  buyer_id: string;
  buyer_username: string | null;
  buyer_avatar_url: string | null;
  buyer_country: string | null;
  package_code: string;
  package_name: string;
  base_coins: number;
  bonus_coins: number;
  total_coins: number;
  amount_minor: number;
  currency: string;
  provider: string;
  payment_method: string | null;
  call_price_per_minute: number | null;
  call_duration_seconds: number | null;
  call_answered_at: string | null;
  call_ended_at: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface AgencyInCallSalesSummary {
  paid_count: number;
  paid_amount_minor: number;
  paid_coins: number;
  paid_count_30d: number;
  paid_amount_minor_30d: number;
  paid_coins_30d: number;
  creator_count: number;
  currency: string;
}

export interface AgencyInCallSalesPage {
  agency_id: string;
  currency: string;
  summary: AgencyInCallSalesSummary;
  total: number;
  limit: number;
  offset: number;
  rows: AgencyInCallSaleRow[];
}

export interface AgencyInCallSalesQuery {
  from?: string | null;
  to?: string | null;
  search?: string | null;
  limit?: number;
  offset?: number;
}

// --------------------------------------------------------- Üretici önerileri
// Ajansı olmayan, aktif, yetişkin, görünür ve doğrulanmış/kadın hesaplar
// (agency_creator_suggestions). Eylem çağrıları sunucudaki hareket özetinden
// gelir; öneri listesi davet akışına (`inviteCreator`) beslenir.
export interface AgencyCreatorSuggestion {
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  country_code: string | null;
  price_per_minute: number | null;
  is_online: boolean;
  last_seen_at: string | null;
  calls_30d: number;
  minutes_30d: number;
  calls_all: number;
  minutes_all: number;
  stories_30d: number;
  stories_all: number;
  lives_30d: number;
  live_minutes_30d: number;
  live_minutes_all: number;
  live_peak_viewers: number;
  created_at: string;
}

export interface AgencyCreatorSuggestionsPage {
  agency_id: string;
  total: number;
  limit: number;
  offset: number;
  rows: AgencyCreatorSuggestion[];
}

export interface AgencyCreatorSuggestionsQuery {
  search?: string | null;
  onlineOnly?: boolean;
  limit?: number;
  offset?: number;
}
