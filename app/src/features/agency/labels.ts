import type { TranslationKey } from '@/i18n';
import type { AgencyRole } from './types';

export const AGENCY_ROLE_KEYS: Record<AgencyRole, TranslationKey> = {
  owner: 'agency.roles.owner',
  admin: 'agency.roles.admin',
  manager: 'agency.roles.manager',
  representative: 'agency.roles.representative',
  finance: 'agency.roles.finance',
  viewer: 'agency.roles.viewer',
};

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

export interface AgencyCapabilities {
  viewDashboard: boolean;
  viewTeam: boolean;
  viewCodes: boolean;
  viewCampaigns: boolean;
  manageTeam: boolean;
  manageCreators: boolean;
  manageCodes: boolean;
  viewFinance: boolean;
  managePayouts: boolean;
  manageSettings: boolean;
  viewAgreements: boolean;
  viewSettings: boolean;
}

/**
 * İstemci tarafındaki rol yetenekleri yalnızca gezinme ve düğme görünürlüğü
 * içindir. Asıl yetki her RPC'de `agency_require_member` ile sunucuda
 * doğrulanır; buradaki değerler sunucudaki rol eşlemeleriyle birebir aynıdır.
 */
export function capabilitiesFor(role: AgencyRole | null | undefined): AgencyCapabilities {
  const admin = role === 'owner' || role === 'admin';
  const manager = admin || role === 'manager';
  const finance = admin || role === 'finance';
  const viewer = Boolean(role) && role !== 'representative';
  return {
    viewDashboard: viewer,
    viewTeam: viewer,
    viewCodes: Boolean(role),
    viewCampaigns: Boolean(role),
    manageTeam: admin,
    manageCreators: manager,
    manageCodes: manager,
    viewFinance: finance || role === 'viewer',
    managePayouts: finance,
    manageSettings: admin,
    viewAgreements: Boolean(role),
    viewSettings: admin || role === 'viewer',
  };
}

export const APPLICATION_STATUS_KEYS: Record<string, TranslationKey> = {
  draft: 'agency.applicationStatus.draft',
  submitted: 'agency.applicationStatus.submitted',
  under_review: 'agency.applicationStatus.under_review',
  approved: 'agency.applicationStatus.approved',
  rejected: 'agency.applicationStatus.rejected',
  withdrawn: 'agency.applicationStatus.withdrawn',
};

export const APPLICATION_STATUS_TONES: Record<string, BadgeTone> = {
  draft: 'neutral',
  submitted: 'accent',
  under_review: 'warning',
  approved: 'success',
  rejected: 'danger',
  withdrawn: 'neutral',
};

export const AGENCY_STATUS_KEYS: Record<string, TranslationKey> = {
  draft: 'agency.agencyStatus.draft',
  pending: 'agency.agencyStatus.pending',
  active: 'agency.agencyStatus.active',
  suspended: 'agency.agencyStatus.suspended',
  terminated: 'agency.agencyStatus.terminated',
};

export const AGENCY_STATUS_TONES: Record<string, BadgeTone> = {
  draft: 'neutral',
  pending: 'warning',
  active: 'success',
  suspended: 'warning',
  terminated: 'danger',
};

export const VERIFICATION_STATUS_KEYS: Record<string, TranslationKey> = {
  unverified: 'agency.verification.unverified',
  pending: 'agency.verification.pending',
  verified: 'agency.verification.verified',
  rejected: 'agency.verification.rejected',
  expired: 'agency.verification.expired',
};

export const VERIFICATION_STATUS_TONES: Record<string, BadgeTone> = {
  unverified: 'neutral',
  pending: 'warning',
  verified: 'success',
  rejected: 'danger',
  expired: 'danger',
};

export const MEMBER_STATUS_KEYS: Record<string, TranslationKey> = {
  invited: 'agency.memberStatus.invited',
  active: 'agency.memberStatus.active',
  suspended: 'agency.memberStatus.suspended',
  removed: 'agency.memberStatus.removed',
};

export const MEMBER_STATUS_TONES: Record<string, BadgeTone> = {
  invited: 'warning',
  active: 'success',
  suspended: 'warning',
  removed: 'neutral',
};

/** Ajansa katılma başvurusunun durumu (agency_join_requests.status). */
export const AGENCY_JOIN_STATUS_KEYS: Record<string, TranslationKey> = {
  pending: 'agencyJoin.status.pending',
  approved: 'agencyJoin.status.approved',
  rejected: 'agencyJoin.status.rejected',
  cancelled: 'agencyJoin.status.cancelled',
};

export const AGENCY_JOIN_STATUS_TONES: Record<string, BadgeTone> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
};

export const CREATOR_STATUS_KEYS: Record<string, TranslationKey> = {
  invited: 'agency.creatorStatus.invited',
  pending_acceptance: 'agency.creatorStatus.pending_acceptance',
  active: 'agency.creatorStatus.active',
  paused: 'agency.creatorStatus.paused',
  terminated: 'agency.creatorStatus.terminated',
  rejected: 'agency.creatorStatus.rejected',
};

export const CREATOR_STATUS_TONES: Record<string, BadgeTone> = {
  invited: 'warning',
  pending_acceptance: 'warning',
  active: 'success',
  paused: 'warning',
  terminated: 'danger',
  rejected: 'danger',
};

export const CONTRACT_STATUS_KEYS: Record<string, TranslationKey> = {
  pending: 'agency.contractStatus.pending',
  active: 'agency.contractStatus.active',
  ended: 'agency.contractStatus.ended',
  terminated: 'agency.contractStatus.terminated',
};

export const CODE_STATUS_KEYS: Record<string, TranslationKey> = {
  active: 'agency.codeStatus.active',
  paused: 'agency.codeStatus.paused',
  expired: 'agency.codeStatus.expired',
};

export const CODE_STATUS_TONES: Record<string, BadgeTone> = {
  active: 'success',
  paused: 'warning',
  expired: 'neutral',
};

export const CAMPAIGN_STATUS_KEYS: Record<string, TranslationKey> = {
  draft: 'agency.campaignStatus.draft',
  active: 'agency.campaignStatus.active',
  paused: 'agency.campaignStatus.paused',
  ended: 'agency.campaignStatus.ended',
};

export const CAMPAIGN_STATUS_TONES: Record<string, BadgeTone> = {
  draft: 'neutral',
  active: 'success',
  paused: 'warning',
  ended: 'neutral',
};

export const LEDGER_STATUS_KEYS: Record<string, TranslationKey> = {
  pending: 'agency.ledgerStatus.pending',
  approved: 'agency.ledgerStatus.approved',
  available: 'agency.ledgerStatus.available',
  on_hold: 'agency.ledgerStatus.on_hold',
  paid: 'agency.ledgerStatus.paid',
  reversed: 'agency.ledgerStatus.reversed',
  rejected: 'agency.ledgerStatus.rejected',
};

export const LEDGER_STATUS_TONES: Record<string, BadgeTone> = {
  pending: 'warning',
  approved: 'accent',
  available: 'success',
  on_hold: 'warning',
  paid: 'success',
  reversed: 'danger',
  rejected: 'danger',
};

export const WALLET_TX_KEYS: Record<string, TranslationKey> = {
  commission_pending: 'agency.wallet.tx.commission_pending',
  commission_available: 'agency.wallet.tx.commission_available',
  commission_hold: 'agency.wallet.tx.commission_hold',
  commission_reversed: 'agency.wallet.tx.commission_reversed',
  payout_reserved: 'agency.wallet.tx.payout_reserved',
  payout_released: 'agency.wallet.tx.payout_released',
  payout_paid: 'agency.wallet.tx.payout_paid',
  adjustment: 'agency.wallet.tx.adjustment',
};

export const PAYOUT_STATUS_KEYS: Record<string, TranslationKey> = {
  requested: 'agency.payoutStatus.requested',
  under_review: 'agency.payoutStatus.under_review',
  approved: 'agency.payoutStatus.approved',
  processing: 'agency.payoutStatus.processing',
  paid: 'agency.payoutStatus.paid',
  rejected: 'agency.payoutStatus.rejected',
  failed: 'agency.payoutStatus.failed',
  cancelled: 'agency.payoutStatus.cancelled',
};

export const PAYOUT_STATUS_TONES: Record<string, BadgeTone> = {
  requested: 'warning',
  under_review: 'warning',
  approved: 'accent',
  processing: 'accent',
  paid: 'success',
  rejected: 'danger',
  failed: 'danger',
  cancelled: 'neutral',
};

export const FRAUD_STATUS_KEYS: Record<string, TranslationKey> = {
  clear: 'agency.fraudStatus.clear',
  review: 'agency.fraudStatus.review',
  confirmed: 'agency.fraudStatus.confirmed',
  dismissed: 'agency.fraudStatus.dismissed',
};

export const FRAUD_STATUS_TONES: Record<string, BadgeTone> = {
  clear: 'success',
  review: 'warning',
  confirmed: 'danger',
  dismissed: 'neutral',
};

export const ATTRIBUTION_STATUS_KEYS: Record<string, TranslationKey> = {
  active: 'agency.attributionStatus.active',
  expired: 'agency.attributionStatus.expired',
  rejected: 'agency.attributionStatus.rejected',
};

export const ATTRIBUTION_STATUS_TONES: Record<string, BadgeTone> = {
  active: 'success',
  expired: 'neutral',
  rejected: 'danger',
};

export const PLAN_TYPE_KEYS: Record<string, TranslationKey> = {
  acquisition: 'agency.planType.acquisition',
  creator_revenue: 'agency.planType.creator_revenue',
  representative: 'agency.planType.representative',
  performance_bonus: 'agency.planType.performance_bonus',
  campaign: 'agency.planType.campaign',
};

export const CALC_METHOD_KEYS: Record<string, TranslationKey> = {
  percentage: 'agency.method.percentage',
  fixed_amount: 'agency.method.fixed_amount',
  tiered: 'agency.method.tiered',
  hybrid: 'agency.method.hybrid',
};

/** Komisyon planı durumu (ajans panelindeki plan detay ekranı). */
export const PLAN_STATUS_KEYS: Record<string, TranslationKey> = {
  draft: 'agency.planStatus.draft',
  approved: 'agency.planStatus.approved',
  active: 'agency.planStatus.active',
  archived: 'agency.planStatus.archived',
};

export const PLAN_STATUS_TONES: Record<string, BadgeTone> = {
  draft: 'neutral',
  approved: 'accent',
  active: 'success',
  archived: 'neutral',
};

/** Komisyonun hangi gelir tutarı üzerinden hesaplandığı. */
export const REVENUE_BASIS_KEYS: Record<string, TranslationKey> = {
  gross: 'agency.revenueBasis.gross',
  net_after_refunds: 'agency.revenueBasis.net_after_refunds',
  net_after_processing: 'agency.revenueBasis.net_after_processing',
  net_after_platform: 'agency.revenueBasis.net_after_platform',
};

/** Planın tetiklendiği olaylar (qualification_events). */
export const QUALIFY_EVENT_KEYS: Record<string, TranslationKey> = {
  first_purchase: 'agency.qualify.first_purchase',
  signup: 'agency.qualify.signup',
};

export const PAYOUT_METHOD_KEYS: Record<string, TranslationKey> = {
  bank_transfer: 'agency.payoutMethod.bank_transfer',
  iban: 'agency.payoutMethod.iban',
  local_transfer: 'agency.payoutMethod.local_transfer',
  mobile_money: 'agency.payoutMethod.mobile_money',
  paypal: 'agency.payoutMethod.paypal',
  wise: 'agency.payoutMethod.wise',
  payoneer: 'agency.payoutMethod.payoneer',
  usdc: 'agency.payoutMethod.usdc',
  usdt: 'agency.payoutMethod.usdt',
  crypto: 'agency.payoutMethod.crypto',
  manual: 'agency.payoutMethod.manual',
};

export const BUSINESS_TYPE_KEYS: Record<string, TranslationKey> = {
  individual: 'agency.business.individual',
  business: 'agency.business.business',
  network: 'agency.business.network',
  media: 'agency.business.media',
};

export const COMMISSION_TYPE_KEYS: Record<string, TranslationKey> = {
  acquisition: 'agency.planType.acquisition',
  creator_revenue: 'agency.planType.creator_revenue',
};

export const NOTIFICATION_KIND_KEYS: Record<string, TranslationKey> = {
  team_invitation: 'agency.notify.team_invitation',
  team_invitation_accepted: 'agency.notify.team_invitation_accepted',
  team_membership_updated: 'agency.notify.team_membership_updated',
  creator_invitation: 'agency.notify.creator_invitation',
  creator_membership_updated: 'agency.notify.creator_membership_updated',
  referral_joined: 'agency.notify.codeUsed',
  commission_pending: 'agency.wallet.tx.commission_pending',
  commission_available: 'agency.wallet.tx.commission_available',
  commission_on_hold: 'agency.wallet.tx.commission_hold',
  commission_reversed: 'agency.wallet.tx.commission_reversed',
  agency_status_changed: 'agency.notify.agency_status_changed',
  agency_verification_changed: 'agency.notify.agency_verification_changed',
  application_info_requested: 'agency.notify.application_info_requested',
  agency_announcement: 'agency.notify.generic',
  payout_requested: 'agency.notify.payout_requested',
  payout_profile_review: 'agency.notify.payout_profile_review',
  payout_profile_pending: 'agency.notify.payout_profile_review',
  payout_profile_verified: 'agency.notify.payout_profile_verified',
  payout_profile_rejected: 'agency.payoutStatus.rejected',
  payout_profile_expired: 'agency.notify.payout_profile_expired',
  payout_approved: 'agency.payoutStatus.approved',
  payout_processing: 'agency.payoutStatus.processing',
  payout_paid: 'agency.notify.payout_paid',
  payout_rejected: 'agency.payoutStatus.rejected',
  payout_failed: 'agency.payoutStatus.failed',
  application_submitted: 'agency.notify.application_submitted',
  application_approved: 'agency.notify.application_approved',
  application_rejected: 'agency.notify.application_rejected',
  join_request: 'agency.notify.join_request',
  join_request_approved: 'agency.notify.join_request_approved',
  join_request_rejected: 'agency.notify.join_request_rejected',
};

export function notificationLabelKey(kind: string | null): TranslationKey {
  if (kind && NOTIFICATION_KIND_KEYS[kind]) return NOTIFICATION_KIND_KEYS[kind];
  return 'agency.notify.generic';
}

/** Sunucuda isim alan yerinde duran düz yer tutucu plan adları. */
const RAW_PLAN_NAMES = new Set(['', 'default', 'defaults', 'standard', 'basic', 'temel', 'varsayilan', 'varsayılan']);

/**
 * Komisyon planı çipi etiketi.
 *
 * Plan adı veritabanında "Default" gibi düz bırakıldıysa kullanıcıya çevirisi
 * gösterilir; anlamlı bir ad yazılmışsa aynen kullanılır. Tek kaynakta durur ki
 * Ekip ve Yayıncılar ekranları aynı etiketi üretsin.
 */
export function creatorPlanLabel(
  plan: { name?: string | null; plan_type?: string | null },
  t: (key: TranslationKey) => string,
): string {
  const raw = (plan.name ?? '').trim();
  if (raw && !RAW_PLAN_NAMES.has(raw.toLowerCase())) return raw;
  const typeKey = plan.plan_type ? PLAN_TYPE_KEYS[plan.plan_type] : undefined;
  if (typeKey) return t(typeKey);
  return t('agency.team.planDefault');
}

// Canlı yayın izleme: sunucunun döndürdüğü büyük harfli izleme durumları.
export const LIVE_STATUS_KEYS: Record<string, TranslationKey> = {
  LIVE: 'agency.live.statusLive',
  PAUSED: 'agency.live.statusPaused',
  ONLINE: 'agency.live.statusOnline',
  OFFLINE: 'agency.live.statusOffline',
  COMPLETED: 'agency.live.statusCompleted',
  INCOMPLETE: 'agency.live.statusIncomplete',
  NOT_STARTED: 'agency.live.statusNotStarted',
  SUSPENDED: 'agency.live.statusSuspended',
};

export const LIVE_STATUS_TONES: Record<string, BadgeTone> = {
  LIVE: 'danger',
  PAUSED: 'warning',
  ONLINE: 'accent',
  OFFLINE: 'neutral',
  COMPLETED: 'success',
  INCOMPLETE: 'warning',
  NOT_STARTED: 'neutral',
  SUSPENDED: 'danger',
};

export const LIVE_GOAL_STATUS_KEYS: Record<string, TranslationKey> = {
  COMPLETED: 'agency.live.goalCompleted',
  IN_PROGRESS: 'agency.live.goalInProgress',
  NOT_STARTED: 'agency.live.goalNotStarted',
};

export const LIVE_GOAL_STATUS_TONES: Record<string, BadgeTone> = {
  COMPLETED: 'success',
  IN_PROGRESS: 'warning',
  NOT_STARTED: 'neutral',
};

export const LIVE_SOURCE_KEYS: Record<string, TranslationKey> = {
  call_earning: 'agency.live.source.call_earning',
  adjustment: 'agency.live.source.adjustment',
  reversal: 'agency.live.source.reversal',
};

// ------------------------------------------------------------- İletişim
export const CONTACT_CATEGORY_KEYS: Record<string, TranslationKey> = {
  general: 'agency.contact.category.general',
  bank: 'agency.contact.category.bank',
  payout: 'agency.contact.category.payout',
  verification: 'agency.contact.category.verification',
  technical: 'agency.contact.category.technical',
};

export const CONTACT_STATUS_KEYS: Record<string, TranslationKey> = {
  new: 'agency.contact.status.new',
  in_progress: 'agency.contact.status.in_progress',
  resolved: 'agency.contact.status.resolved',
  closed: 'agency.contact.status.closed',
};

export const CONTACT_STATUS_TONES: Record<string, BadgeTone> = {
  new: 'accent',
  in_progress: 'warning',
  resolved: 'success',
  closed: 'neutral',
};
