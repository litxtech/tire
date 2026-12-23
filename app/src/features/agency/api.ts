import { supabase } from '@/services/supabase';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import type {
  AgencyAgreements,
  AgencyApplication,
  AgencyAttributionPage,
  AgencyCampaign,
  AgencyCode,
  AgencyCreatorMembershipRow,
  AgencyDashboard,  AgencyLedgerPage,
  AgencyEarningsSummary,
  AgencyInviteCandidate,
  AgencyMe,
  AgencyNotificationPage,
  AgencyPayoutPage,
  AgencyPayoutProfile,
  AgencyReport,
  AgencySettings,
  AgencyTeamMember,
  AgencyVerificationOverview,
  AgencyWalletData,
  CommissionPlan,
  CreatorDashboard,
  CreatorEarningPage,
} from './types';

const RPC_ERROR_KEYS: Record<string, TranslationKey> = {
  not_authenticated: 'errors.sessionRequired',
  forbidden: 'agency.errors.forbidden',
  invalid_state_transition: 'agency.errors.invalidState',
  account_not_active: 'agency.errors.accountNotActive',
  invalid_agency_name: 'agency.errors.invalidName',
  invalid_country_code: 'agency.errors.invalidCountry',
  invalid_operating_countries: 'agency.errors.invalidCountry',
  invalid_application_payload: 'agency.errors.generic',
  terms_required: 'agency.errors.termsRequired',
  application_already_submitted: 'agency.errors.alreadySubmitted',
  application_not_found: 'agency.errors.notFound',
  invitation_not_found: 'agency.errors.notFound',
  creator_membership_not_found: 'agency.errors.notFound',
  user_not_found: 'agency.errors.userNotFound',
  cannot_invite_self: 'agency.errors.inviteSelf',
  member_exists: 'agency.errors.memberExists',
  invalid_role: 'agency.errors.invalidRole',
  invalid_action: 'agency.errors.invalidAction',
  agency_not_active: 'agency.errors.agencyNotActive',
  applications_closed: 'agency.errors.applicationsClosed',
  agency_verification_required: 'agency.errors.verificationRequired',
  payout_profile_not_verified: 'agency.errors.profileNotVerified',
  payout_profile_not_found: 'agency.errors.profileNotFound',
  payout_profile_exists: 'agency.errors.profileExists',
  below_minimum_payout: 'agency.errors.belowMinimum',
  insufficient_available_balance: 'agency.errors.insufficientBalance',
  exchange_rate_required: 'agency.errors.exchangeRate',
  invalid_amount: 'agency.errors.invalidAmount',
  invalid_client_reference: 'agency.errors.invalidReference',
  provider_reference_required: 'agency.errors.providerReference',
  invalid_payout_method: 'agency.errors.invalidPayoutMethod',
  invalid_account_holder: 'agency.errors.invalidHolder',
  invalid_currency_code: 'agency.errors.invalidCurrency',
  invalid_campaign_name: 'agency.errors.campaignName',
  campaign_code_exists: 'agency.errors.campaignCode',
  campaign_not_found: 'agency.errors.campaignNotFound',
  representative_not_found: 'agency.errors.repNotFound',
  invalid_valid_days: 'agency.errors.invalidDays',
  invalid_referral_code: 'agency.errors.invalidCode',
  referral_code_exists: 'agency.errors.codeExists',
  referral_code_limit: 'agency.errors.codeLimit',
  invalid_commission_plan: 'agency.errors.invalidPlan',
  creator_has_exclusive_agency: 'agency.errors.creatorExclusive',
  creator_membership_exists: 'agency.errors.creatorExists',
  invalid_reason: 'agency.errors.invalidReason',
  reason_required: 'agency.errors.invalidReason',
  plan_requires_approval: 'agency.errors.planApproval',
  self_referral_not_allowed: 'agency.errors.selfReferral',
  payout_currency_mismatch: 'agency.errors.currencyMismatch',
  invalid_document_kind: 'agency.verification.invalidKind',
  invalid_mime_type: 'agency.verification.invalidMime',
  invalid_file_size: 'agency.verification.invalidSize',
  invalid_document_path: 'agency.verification.invalidPath',
  document_not_uploaded: 'agency.verification.notUploadedRecord',
  document_target_required: 'agency.verification.targetRequired',
  document_already_registered: 'agency.verification.duplicate',
  document_limit_reached: 'agency.verification.limitReached',
  document_locked: 'agency.verification.lockedDoc',
  application_closed: 'agency.errors.invalidState',
  owner_only: 'agency.verification.ownerOnly',
  missing_documents: 'agency.verification.missingDocs',
  verification_already_submitted: 'agency.verification.alreadySubmitted',
  verification_already_approved: 'agency.verification.alreadyApproved',
  verification_expired: 'agency.verification.expiredSubmit',
  payout_profile_in_use: 'agency.verification.payoutInUse',
};

function agencyError(error: { message?: string; code?: string } | null, fallback: TranslationKey): DataError {
  const raw = (error?.message ?? '').toLowerCase();
  const key = RPC_ERROR_KEYS[raw];
  if (key) return new DataError(key, error?.code, error);
  if (raw.includes('network request failed') || raw.includes('failed to fetch')) {
    return new DataError('errors.network', error?.code, error);
  }
  return new DataError(fallback, error?.code, error);
}

async function rpc<T>(
  fn: string,
  args: Record<string, unknown>,
  fallback: TranslationKey
): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw agencyError(error, fallback);
  return data as T;
}

async function requireUserId(): Promise<string> {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) throw new DataError('errors.sessionRequired');
  return user.id;
}

export async function fetchAgencyMe(): Promise<AgencyMe> {
  await requireUserId();
  const data = await rpc<AgencyMe>('agency_me', {}, 'agency.errors.generic');
  return {
    ...data,
    memberships: data.memberships ?? [],
    creator_memberships: data.creator_memberships ?? [],
    representative_roles: data.representative_roles ?? [],
    unread_notifications: Number(data.unread_notifications ?? 0),
  };
}

export interface AgencyApplyInput {
  requested_agency_name: string;
  legal_name?: string;
  country_code: string;
  operating_countries?: string[];
  business_type: string;
  website_url?: string;
  contact_details?: { email?: string; phone?: string };
  social_links?: Record<string, string>;
  terms_accepted: boolean;
  submit: boolean;
}

export function applyForAgency(input: AgencyApplyInput): Promise<AgencyApplication> {
  return rpc<AgencyApplication>(
    'agency_apply',
    {
      p_data: {
        ...input,
        operating_countries: input.operating_countries ?? [],
        contact_details: input.contact_details ?? {},
        social_links: input.social_links ?? {},
        business_documents: {},
      },
    },
    'agency.errors.generic'
  );
}

export function withdrawAgencyApplication(applicationId: string): Promise<AgencyApplication> {
  return rpc<AgencyApplication>(
    'agency_withdraw_application',
    { p_application_id: applicationId },
    'agency.errors.generic'
  );
}

export function fetchAgencyDashboard(agencyId: string): Promise<AgencyDashboard> {
  return rpc<AgencyDashboard>('agency_dashboard', { p_agency_id: agencyId }, 'agency.dashboard.loadError');
}

export function fetchAgencyTeam(agencyId: string): Promise<AgencyTeamMember[]> {
  return rpc<AgencyTeamMember[]>('agency_team', { p_agency_id: agencyId }, 'agency.errors.generic');
}

export function inviteAgencyMember(
  agencyId: string,
  username: string,
  role: string
): Promise<{ member_id: string; status: string }> {
  return rpc('agency_invite_member', { p_agency_id: agencyId, p_username: username, p_role: role }, 'agency.errors.generic');
}

export function fetchAgencyInviteCandidates(
  agencyId: string,
  search: string,
  limit = 8
): Promise<AgencyInviteCandidate[]> {
  return rpc<AgencyInviteCandidate[]>(
    'agency_invite_candidates',
    { p_agency_id: agencyId, p_search: search, p_limit: limit },
    'agency.errors.generic'
  ).then((rows) => rows ?? []);
}

export function respondAgencyMember(
  memberId: string,
  accept: boolean
): Promise<{ member_id: string; status: string }> {
  return rpc('agency_respond_member', { p_member_id: memberId, p_accept: accept }, 'agency.errors.generic');
}

export function updateAgencyMember(
  memberId: string,
  action: 'suspend' | 'reactivate' | 'remove' | 'change_role',
  role?: string
): Promise<{ member_id: string; status: string }> {
  return rpc(
    'agency_update_member',
    { p_member_id: memberId, p_action: action, p_role: role ?? null },
    'agency.errors.generic'
  );
}

export function applyAgencyReferralCode(
  code: string,
  source = 'mobile'
): Promise<{ agency_id: string; code: string }> {
  return rpc('agency_apply_code', { p_code: code, p_source: source }, 'agency.errors.generic');
}

export function fetchAgencyCampaigns(agencyId: string): Promise<AgencyCampaign[]> {
  return rpc<AgencyCampaign[]>('agency_campaigns', { p_agency_id: agencyId }, 'agency.errors.generic').then(
    (rows) => rows ?? []
  );
}

export function createAgencyCampaign(
  agencyId: string,
  data: {
    name: string;
    code?: string;
    country_code?: string;
    language_code?: string;
    ends_at?: string;
    activate?: boolean;
  }
): Promise<{ id: string; code: string; name: string; status: string }> {
  return rpc('agency_create_campaign', { p_agency_id: agencyId, p_data: data }, 'agency.errors.generic');
}

export function updateAgencyCampaign(
  campaignId: string,
  status: 'draft' | 'active' | 'paused' | 'ended'
): Promise<{ id: string; status: string }> {
  return rpc('agency_update_campaign', { p_campaign_id: campaignId, p_status: status }, 'agency.errors.generic');
}

export function fetchAgencyCodes(agencyId: string): Promise<AgencyCode[]> {
  return rpc<AgencyCode[]>('agency_codes', { p_agency_id: agencyId }, 'agency.errors.generic').then(
    (rows) => rows ?? []
  );
}

export function createAgencyCode(
  agencyId: string,
  data: {
    code?: string;
    representative_id?: string | null;
    campaign_id?: string | null;
    country_code?: string | null;
    language_code?: string | null;
    valid_days?: number;
  }
): Promise<{ id: string; code: string; status: string; valid_until: string | null }> {
  return rpc('agency_create_code', { p_agency_id: agencyId, p_data: data }, 'agency.errors.generic');
}

export function updateAgencyCode(
  codeId: string,
  status: 'active' | 'paused' | 'expired'
): Promise<{ id: string; status: string }> {
  return rpc('agency_update_code', { p_code_id: codeId, p_status: status }, 'agency.errors.generic');
}

export function fetchAgencyAttributions(
  agencyId: string,
  filter: 'all' | 'qualified' | 'pending' | 'review',
  limit = 30,
  offset = 0
): Promise<AgencyAttributionPage> {
  return rpc<AgencyAttributionPage>(
    'agency_attributions',
    { p_agency_id: agencyId, p_filter: filter, p_limit: limit, p_offset: offset },
    'agency.errors.generic'
  );
}

export function fetchAgencyWallet(agencyId: string): Promise<AgencyWalletData> {
  return rpc<AgencyWalletData>('agency_wallet', { p_agency_id: agencyId }, 'agency.errors.generic').then(
    (data) => ({
      ...data,
      wallets: data.wallets ?? [],
      transactions: data.transactions ?? [],
    })
  );
}

export function fetchAgencyLedger(
  agencyId: string,
  status: string,
  limit = 30,
  offset = 0
): Promise<AgencyLedgerPage> {
  return rpc<AgencyLedgerPage>(
    'agency_ledger',
    { p_agency_id: agencyId, p_status: status, p_limit: limit, p_offset: offset },
    'agency.errors.generic'
  );
}

export function fetchAgencyPayoutProfiles(agencyId: string): Promise<AgencyPayoutProfile[]> {
  return rpc<AgencyPayoutProfile[]>('agency_payout_profiles', { p_agency_id: agencyId }, 'agency.errors.generic').then(
    (rows) => rows ?? []
  );
}

export interface PayoutProfileInput {
  payout_method: string;
  country_code: string;
  account_holder_name: string;
  bank_name?: string;
  provider_reference: string;
  currency_code: string;
  destination_details: Record<string, string>;
}

export function saveAgencyPayoutProfile(
  agencyId: string,
  input: PayoutProfileInput
): Promise<{ id: string; verification_status: string }> {
  return rpc('agency_save_payout_profile', { p_agency_id: agencyId, p_data: input }, 'agency.errors.generic');
}

/**
 * Yanlış/reddedilen ödeme profilini emekliye ayırır. Aktif ödemeye referans
 * veren profil sunucu tarafında kilitlidir (payout_profile_in_use).
 */
export function removeAgencyPayoutProfile(
  profileId: string
): Promise<{ id: string; active: boolean }> {
  return rpc('agency_remove_payout_profile', { p_profile_id: profileId }, 'agency.errors.generic');
}

/** Doğrulama panosu: eksik belgeler, ödeme profili durumu, gönderim kapısı. */
export function fetchAgencyVerificationOverview(agencyId: string): Promise<AgencyVerificationOverview> {
  return rpc<AgencyVerificationOverview>(
    'agency_verification_overview',
    { p_agency_id: agencyId },
    'agency.verification.loadError'
  ).then((data) => ({
    ...data,
    required_kinds: data.required_kinds ?? [],
    present_kinds: data.present_kinds ?? [],
    missing_kinds: data.missing_kinds ?? [],
    documents: data.documents ?? [],
    payout_profiles: data.payout_profiles ?? [],
    checklist: data.checklist ?? [],
    document_count: Number(data.document_count ?? 0),
  }));
}

export function submitAgencyVerification(
  agencyId: string,
  declaration: Record<string, string>,
  note?: string
): Promise<{ verification_status: string; documents: number }> {
  return rpc(
    'agency_submit_verification',
    {
      p_agency_id: agencyId,
      p_declaration: declaration ?? {},
      p_note: note && note.trim() ? note.trim() : null,
    },
    'agency.errors.generic'
  );
}

export function requestAgencyPayout(
  agencyId: string,
  profileId: string,
  amountMinor: number,
  clientReference: string
): Promise<{ id?: string; duplicate?: boolean; payout_status: string }> {
  return rpc(
    'agency_request_payout',
    {
      p_agency_id: agencyId,
      p_profile_id: profileId,
      p_amount_minor: amountMinor,
      p_client_reference: clientReference,
    },
    'agency.errors.generic'
  );
}

export function fetchAgencyPayouts(
  agencyId: string,
  limit = 30,
  offset = 0
): Promise<AgencyPayoutPage> {
  return rpc<AgencyPayoutPage>('agency_payouts', { p_agency_id: agencyId, p_limit: limit, p_offset: offset }, 'agency.errors.generic');
}

export function cancelAgencyPayout(payoutId: string): Promise<{ id: string; payout_status: string }> {
  return rpc('agency_cancel_payout', { p_payout_id: payoutId }, 'agency.errors.generic');
}

export function fetchAgencySettings(agencyId: string): Promise<AgencySettings> {
  return rpc<AgencySettings>('agency_settings_for', { p_agency_id: agencyId }, 'agency.errors.generic');
}

export function updateAgencySettings(
  agencyId: string,
  patch: Record<string, unknown>
): Promise<AgencySettings> {
  return rpc('agency_update_settings', { p_agency_id: agencyId, p_patch: patch }, 'agency.errors.generic');
}

export function fetchAgencyAgreements(agencyId: string): Promise<AgencyAgreements> {
  return rpc<AgencyAgreements>('agency_agreements_for', { p_agency_id: agencyId }, 'agency.errors.generic');
}

export function acceptAgencyAgreement(
  agencyId: string,
  kind: 'agency' | 'creator'
): Promise<{ accepted: boolean }> {
  return rpc('agency_accept_agreement', { p_agency_id: agencyId, p_kind: kind }, 'agency.errors.generic');
}

export function fetchAgencyNotifications(
  agencyId: string | null,
  limit = 30,
  offset = 0
): Promise<AgencyNotificationPage> {
  return rpc<AgencyNotificationPage>(
    'agency_notifications',
    { p_agency_id: agencyId, p_limit: limit, p_offset: offset },
    'agency.errors.generic'
  );
}

export function markAgencyNotificationsRead(agencyId: string | null): Promise<number> {
  return rpc<number>('agency_notifications_read', { p_agency_id: agencyId }, 'agency.errors.generic');
}

export function inviteCreator(
  agencyId: string,
  data: { username: string; commission_plan_id?: string | null; exclusive: boolean }
): Promise<{ membership_id: string; creator_status: string }> {
  return rpc('agency_creator_invite', { p_agency_id: agencyId, p_data: data }, 'agency.errors.generic');
}

export function respondCreatorInvite(
  membershipId: string,
  accept: boolean
): Promise<{ membership_id: string; creator_status: string }> {
  return rpc('agency_creator_respond', { p_membership_id: membershipId, p_accept: accept }, 'agency.errors.generic');
}

export function fetchAgencyCreators(agencyId: string): Promise<AgencyCreatorMembershipRow[]> {
  return rpc<AgencyCreatorMembershipRow[]>(
    'agency_creator_memberships_list',
    { p_agency_id: agencyId },
    'agency.errors.generic'
  ).then((rows) => rows ?? []);
}

export function fetchAgencyCreatorPlans(agencyId: string): Promise<CommissionPlan[]> {
  return rpc<CommissionPlan[]>('agency_creator_plans', { p_agency_id: agencyId }, 'agency.errors.generic').then(
    (rows) => rows ?? []
  );
}

export function fetchAgencyEarningsSummary(agencyId: string): Promise<AgencyEarningsSummary> {
  return rpc<AgencyEarningsSummary>(
    'agency_earnings_summary',
    { p_agency_id: agencyId },
    'agency.errors.generic'
  ).then((data) => ({
    ...data,
    totals: {
      ...data.totals,
      agency_commission: data.totals?.agency_commission ?? [],
      agency_creator_commission: data.totals?.agency_creator_commission ?? [],
    },
    creators: (data.creators ?? []).map((row) => ({
      ...row,
      agency_commission: row.agency_commission ?? [],
    })),
    representatives: (data.representatives ?? []).map((row) => ({
      ...row,
      commission: row.commission ?? [],
    })),
  }));
}

export function updateCreatorMembership(
  membershipId: string,
  action: 'pause' | 'resume' | 'terminate',
  reason?: string
): Promise<{ membership_id: string; creator_status: string }> {
  return rpc(
    'agency_creator_update',
    { p_membership_id: membershipId, p_action: action, p_reason: reason ?? null },
    'agency.errors.generic'
  );
}

export function leaveCreatorMembership(
  membershipId: string
): Promise<{ membership_id: string; creator_status: string }> {
  return rpc('agency_creator_leave', { p_membership_id: membershipId }, 'agency.errors.generic');
}

export function fetchCreatorDashboard(): Promise<CreatorDashboard> {
  return rpc<CreatorDashboard>('agency_creator_dashboard', {}, 'agency.errors.generic').then((data) => ({
    ...data,
    agency_share: data.agency_share ?? [],
    daily: data.daily ?? [],
    invitations: data.invitations ?? [],
    memberships: data.memberships ?? [],
  }));
}

export function fetchCreatorEarnings(limit = 30, offset = 0): Promise<CreatorEarningPage> {
  return rpc<CreatorEarningPage>('agency_creator_earnings', { p_limit: limit, p_offset: offset }, 'agency.errors.generic');
}

export function fetchAgencyReport(agencyId: string, from?: string, to?: string): Promise<AgencyReport> {
  // SQL varsayılanları (son 30 gün) yalnızca argüman hiç gönderilmezse devreye
  // girer; null göndermek aralığı boşaltıp raporu boş bırakıyordu.
  const args: Record<string, unknown> = { p_agency_id: agencyId };
  if (from) args.p_from = from;
  if (to) args.p_to = to;
  return rpc('agency_report', args, 'agency.errors.generic');
}
