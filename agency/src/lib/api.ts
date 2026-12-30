import { rpc } from './rpc';
import { supabase } from './supabase';
import type {
  AgencyAgreements,
  AgencyApplication,
  AgencyAttributionPage,
  AgencyCampaign,
  AgencyCode,
  AgencyContactRequest,
  AgencyContactRequestPage,
  AgencyCreatorEarningsBreakdown,
  AgencyCreatorMembershipRow,
  AgencyDashboard,
  AgencyEarningsSummary,
  AgencyInviteCandidate,
  AgencyJoinDecision,
  AgencyJoinRequestPage,
  AgencyLedgerPage,
  AgencyLiveMonitor,
  AgencyLiveMonitorQuery,
  AgencyMe,
  AgencyNotificationPage,
  AgencyPayoutPage,
  AgencyPayoutProfile,
  AgencyReport,
  AgencySettings,
  AgencyTeamMember,
  AgencyWalletData,
  CommissionPlan,
  ContactCategory,
} from './types';

/**
 * Ajans RPC sarmalayıcıları — mobil `app/src/features/agency/api.ts` ile aynı
 * sunucu sözleşmesini kullanır. Yetki her çağrıda sunucuda doğrulanır.
 */
export async function currentUserId(): Promise<string> {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) throw new Error('not_authenticated');
  return user.id;
}

export async function fetchAgencyMe(): Promise<AgencyMe> {
  await currentUserId();
  const data = await rpc<AgencyMe>('agency_me');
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
  return rpc<AgencyApplication>('agency_apply', {
    p_data: {
      ...input,
      operating_countries: input.operating_countries ?? [],
      contact_details: input.contact_details ?? {},
      social_links: input.social_links ?? {},
      business_documents: {},
    },
  });
}

export function withdrawAgencyApplication(applicationId: string): Promise<AgencyApplication> {
  return rpc<AgencyApplication>('agency_withdraw_application', { p_application_id: applicationId });
}

async function readFunctionErrorCode(error: unknown): Promise<string> {
  const ctx = (error as { context?: unknown })?.context;
  if (ctx && typeof ctx === 'object' && typeof (ctx as Response).json === 'function') {
    try {
      const payload = await (ctx as Response).json();
      if (payload && typeof payload === 'object' && typeof (payload as { error?: unknown }).error === 'string') {
        return (payload as { error: string }).error;
      }
    } catch {
      // Gövde okunamadıysa aşağıdaki yedeklere düş.
    }
  }
  const message = error instanceof Error ? error.message : String(error ?? '');
  const embedded = message.match(/"error"\s*:\s*"([a-z0-9_]+)"/i);
  if (embedded) return embedded[1];
  return message || 'credentials_failed';
}

/** Başvuru e-postasına ajans portalı geçici şifresini oluşturur, kaydeder ve gönderir. */
export async function requestAgencyPortalCredentials(applicationId: string): Promise<AgencyApplication | null> {
  const { data, error } = await supabase.functions.invoke('agency-portal-credentials', {
    body: { action: 'invite', application_id: applicationId },
  });
  if (error) throw new Error(await readFunctionErrorCode(error));
  return (data?.application as AgencyApplication | undefined) ?? null;
}

/** İlk girişte kullanıcının belirlediği yeni şifreyi kaydeder ve zorunlu değişim bayrağını kaldırır. */
export async function completeAgencyPasswordChange(password: string): Promise<void> {
  const { data, error } = await supabase.functions.invoke('agency-portal-credentials', {
    body: { action: 'change_password', password },
  });
  if (error) throw new Error(await readFunctionErrorCode(error));
  if (!data?.ok) throw new Error('credentials_failed');
}

export function fetchAgencyDashboard(agencyId: string): Promise<AgencyDashboard> {
  return rpc<AgencyDashboard>('agency_dashboard', { p_agency_id: agencyId });
}

export function fetchAgencyTeam(agencyId: string): Promise<AgencyTeamMember[]> {
  return rpc<AgencyTeamMember[]>('agency_team', { p_agency_id: agencyId }).then((rows) => rows ?? []);
}

export function inviteAgencyMember(
  agencyId: string,
  username: string,
  role: string
): Promise<{ member_id: string; status: string }> {
  return rpc('agency_invite_member', { p_agency_id: agencyId, p_username: username, p_role: role });
}

export function fetchAgencyInviteCandidates(
  agencyId: string,
  search: string,
  limit = 8
): Promise<AgencyInviteCandidate[]> {
  return rpc<AgencyInviteCandidate[]>('agency_invite_candidates', {
    p_agency_id: agencyId,
    p_search: search,
    p_limit: limit,
  }).then((rows) => rows ?? []);
}

export function respondAgencyMember(
  memberId: string,
  accept: boolean
): Promise<{ member_id: string; status: string }> {
  return rpc('agency_respond_member', { p_member_id: memberId, p_accept: accept });
}

export function updateAgencyMember(
  memberId: string,
  action: 'suspend' | 'reactivate' | 'remove' | 'change_role',
  role?: string
): Promise<{ member_id: string; status: string }> {
  return rpc('agency_update_member', { p_member_id: memberId, p_action: action, p_role: role ?? null });
}

export function fetchAgencyCampaigns(agencyId: string): Promise<AgencyCampaign[]> {
  return rpc<AgencyCampaign[]>('agency_campaigns', { p_agency_id: agencyId }).then((rows) => rows ?? []);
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
  return rpc('agency_create_campaign', { p_agency_id: agencyId, p_data: data });
}

export function updateAgencyCampaign(
  campaignId: string,
  status: 'draft' | 'active' | 'paused' | 'ended'
): Promise<{ id: string; status: string }> {
  return rpc('agency_update_campaign', { p_campaign_id: campaignId, p_status: status });
}

export function fetchAgencyCodes(agencyId: string): Promise<AgencyCode[]> {
  return rpc<AgencyCode[]>('agency_codes', { p_agency_id: agencyId }).then((rows) => rows ?? []);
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
  return rpc('agency_create_code', { p_agency_id: agencyId, p_data: data });
}

export function updateAgencyCode(
  codeId: string,
  status: 'active' | 'paused' | 'expired'
): Promise<{ id: string; status: string }> {
  return rpc('agency_update_code', { p_code_id: codeId, p_status: status });
}

export function fetchAgencyAttributions(
  agencyId: string,
  filter: 'all' | 'qualified' | 'pending' | 'review',
  limit = 25,
  offset = 0
): Promise<AgencyAttributionPage> {
  return rpc<AgencyAttributionPage>('agency_attributions', {
    p_agency_id: agencyId,
    p_filter: filter,
    p_limit: limit,
    p_offset: offset,
  });
}

export function fetchAgencyWallet(agencyId: string): Promise<AgencyWalletData> {
  return rpc<AgencyWalletData>('agency_wallet', { p_agency_id: agencyId }).then((data) => ({
    ...data,
    wallets: data.wallets ?? [],
    transactions: data.transactions ?? [],
  }));
}

export function fetchAgencyLedger(
  agencyId: string,
  status: string,
  limit = 25,
  offset = 0
): Promise<AgencyLedgerPage> {
  return rpc<AgencyLedgerPage>('agency_ledger', {
    p_agency_id: agencyId,
    p_status: status,
    p_limit: limit,
    p_offset: offset,
  });
}

export function fetchAgencyPayoutProfiles(agencyId: string): Promise<AgencyPayoutProfile[]> {
  return rpc<AgencyPayoutProfile[]>('agency_payout_profiles', { p_agency_id: agencyId }).then(
    (rows) => rows ?? []
  );
}

export interface PayoutProfileInput {
  payout_method: string;
  country_code: string;
  account_holder_name: string;
  bank_name?: string;
  /** Banka yöntemlerinde zorunlu. Kripto varışında sunucu adres parmak izini
   * kendisi türetir (network:adresin son 12 hanesi); gönderilmeyebilir. */
  provider_reference?: string;
  currency_code: string;
  /**
   * Banka varışlarında { swift_code, branch, bank_address };
   * kripto varışlarında { network, asset, address }
   * (20270228860000_crypto_payout_rail.sql — doğrulama tablo guard'ındadır).
   */
  destination_details: Record<string, string>;
}

export function saveAgencyPayoutProfile(
  agencyId: string,
  input: PayoutProfileInput
): Promise<{ id: string; verification_status: string }> {
  return rpc('agency_save_payout_profile', { p_agency_id: agencyId, p_data: input });
}

export interface CryptoPayoutStatus {
  available: boolean;
  /**
   * Sunucu sözleşmesiyle aynı üç neden. Portal bir mağaza derlemesi olmadığı
   * için p_platform gönderilmez; 'platform_blocked' bu istemcide pratikte
   * oluşmaz ama tip, sunucunun üretebileceği tüm değerleri kapsamalı.
   */
  reason: 'disabled' | 'country_blocked' | 'platform_blocked' | null;
  assets: string[];
  networks: string[];
}

const CRYPTO_STATUS_OFF: CryptoPayoutStatus = {
  available: false,
  reason: 'disabled',
  assets: [],
  networks: [],
};

/**
 * Kripto ödeme adresi seçeneğinin sunulup sunulmayacağını sunucudan sorar
 * (crypto_payout_status, 20270228860000_crypto_payout_rail.sql). Sunucudaki
 * ülke bazlı kapı ajansın profile girdiği ülke ile aynı olduğundan p_country
 * olarak formdaki ülke gönderilir. Herhangi bir hatada — örn. migration henüz
 * uygulanmamışsa (PGRST202) — kripto kapalı döner; banka akışı bundan
 * etkilenmez.
 */
export async function fetchCryptoPayoutStatus(countryCode?: string): Promise<CryptoPayoutStatus> {
  const country = (countryCode ?? '').trim().toUpperCase();
  try {
    const data = await rpc<Partial<CryptoPayoutStatus> | null>('crypto_payout_status', {
      p_country: country ? country : null,
    });
    if (!data || typeof data.available !== 'boolean') return { ...CRYPTO_STATUS_OFF };
    return {
      available: data.available,
      reason: data.available ? null : data.reason ?? 'disabled',
      assets: Array.isArray(data.assets) ? data.assets : [],
      networks: Array.isArray(data.networks) ? data.networks : [],
    };
  } catch {
    return { ...CRYPTO_STATUS_OFF };
  }
}

export function removeAgencyPayoutProfile(profileId: string): Promise<{ id: string; active: boolean }> {
  return rpc('agency_remove_payout_profile', { p_profile_id: profileId });
}

// Ajans doğrulama ekranı kaldırıldı (26 Aralık 2026): onaylanan ajans sunucu
// tarafında zaten 'verified' doğuyor, panelde talep düğmesi yok.

export function requestAgencyPayout(
  agencyId: string,
  profileId: string,
  amountMinor: number,
  clientReference: string
): Promise<{ id?: string; duplicate?: boolean; payout_status: string }> {
  return rpc('agency_request_payout', {
    p_agency_id: agencyId,
    p_profile_id: profileId,
    p_amount_minor: amountMinor,
    p_client_reference: clientReference,
  });
}

export function fetchAgencyPayouts(agencyId: string, limit = 25, offset = 0): Promise<AgencyPayoutPage> {
  return rpc<AgencyPayoutPage>('agency_payouts', { p_agency_id: agencyId, p_limit: limit, p_offset: offset });
}

export function cancelAgencyPayout(payoutId: string): Promise<{ id: string; payout_status: string }> {
  return rpc('agency_cancel_payout', { p_payout_id: payoutId });
}

export function fetchAgencySettings(agencyId: string): Promise<AgencySettings> {
  return rpc<AgencySettings>('agency_settings_for', { p_agency_id: agencyId });
}

export function updateAgencySettings(agencyId: string, patch: Record<string, unknown>): Promise<AgencySettings> {
  return rpc('agency_update_settings', { p_agency_id: agencyId, p_patch: patch });
}

export function fetchAgencyAgreements(agencyId: string): Promise<AgencyAgreements> {
  // Panel yalnız Türkçe; sunucu çeviriyi bulamazsa kanonik İngilizceye düşer.
  return rpc<AgencyAgreements>('agency_agreements_for', { p_agency_id: agencyId, p_locale: 'tr' });
}

export function acceptAgencyAgreement(agencyId: string, kind: 'agency' | 'creator'): Promise<{ accepted: boolean }> {
  return rpc('agency_accept_agreement', { p_agency_id: agencyId, p_kind: kind });
}

export function fetchAgencyNotifications(
  agencyId: string | null,
  limit = 30,
  offset = 0
): Promise<AgencyNotificationPage> {
  return rpc<AgencyNotificationPage>('agency_notifications', {
    p_agency_id: agencyId,
    p_limit: limit,
    p_offset: offset,
  }).then((page) => ({ rows: page.rows ?? [], total: Number(page.total ?? 0) }));
}

export function markAgencyNotificationsRead(agencyId: string | null): Promise<number> {
  return rpc<number>('agency_notifications_read', { p_agency_id: agencyId });
}

export function inviteCreator(
  agencyId: string,
  data: { username: string; commission_plan_id?: string | null; exclusive: boolean }
): Promise<{ membership_id: string; creator_status: string }> {
  return rpc('agency_creator_invite', { p_agency_id: agencyId, p_data: data });
}

export function respondCreatorInvite(
  membershipId: string,
  accept: boolean
): Promise<{ membership_id: string; creator_status: string }> {
  return rpc('agency_creator_respond', { p_membership_id: membershipId, p_accept: accept });
}

export function fetchAgencyCreators(agencyId: string): Promise<AgencyCreatorMembershipRow[]> {
  return rpc<AgencyCreatorMembershipRow[]>('agency_creator_memberships_list', { p_agency_id: agencyId }).then(
    (rows) => rows ?? []
  );
}

export function fetchAgencyCreatorPlans(agencyId: string): Promise<CommissionPlan[]> {
  return rpc<CommissionPlan[]>('agency_creator_plans', { p_agency_id: agencyId }).then((rows) => rows ?? []);
}

export function fetchAgencyEarningsSummary(agencyId: string): Promise<AgencyEarningsSummary> {
  return rpc<AgencyEarningsSummary>('agency_earnings_summary', { p_agency_id: agencyId }).then((data) => ({
    ...data,
    totals: {
      ...data.totals,
      agency_commission: data.totals?.agency_commission ?? [],
      agency_creator_commission: data.totals?.agency_creator_commission ?? [],
    },
    creators: (data.creators ?? []).map((row) => ({ ...row, agency_commission: row.agency_commission ?? [] })),
    representatives: (data.representatives ?? []).map((row) => ({ ...row, commission: row.commission ?? [] })),
  }));
}

export function updateCreatorMembership(
  membershipId: string,
  action: 'pause' | 'resume' | 'terminate',
  reason?: string
): Promise<{ membership_id: string; creator_status: string }> {
  return rpc('agency_creator_update', { p_membership_id: membershipId, p_action: action, p_reason: reason ?? null });
}

export function fetchAgencyReport(agencyId: string, from?: string, to?: string): Promise<AgencyReport> {
  // SQL varsayılanları (son 30 gün) yalnızca argüman hiç gönderilmezse devreye girer.
  const args: Record<string, unknown> = { p_agency_id: agencyId };
  if (from) args.p_from = from;
  if (to) args.p_to = to;
  return rpc('agency_report', args);
}

export function fetchAgencyLiveMonitor(
  agencyId: string,
  query: AgencyLiveMonitorQuery = {}
): Promise<AgencyLiveMonitor> {
  const search = query.search?.trim();
  return rpc<AgencyLiveMonitor>('agency_live_monitor', {
    p_agency_id: agencyId,
    p_from: query.from ?? null,
    p_to: query.to ?? null,
    p_status: query.status ?? null,
    p_search: search ? search : null,
    p_limit: query.limit ?? 50,
    p_offset: query.offset ?? 0,
  }).then((data) => ({
    ...data,
    currency: data.currency ?? 'USD',
    filtered_total: Number(data.filtered_total ?? 0),
    creators: (data.creators ?? []).map((row) => ({ ...row, currency: row.currency ?? 'USD' })),
  }));
}

export function fetchAgencyCreatorEarningsBreakdown(
  agencyId: string,
  creatorUserId: string,
  from?: string | null,
  to?: string | null
): Promise<AgencyCreatorEarningsBreakdown> {
  return rpc<AgencyCreatorEarningsBreakdown>('agency_creator_earnings_breakdown', {
    p_agency_id: agencyId,
    p_creator_user_id: creatorUserId,
    p_from: from ?? null,
    p_to: to ?? null,
  }).then((data) => ({
    ...data,
    currency: data.currency ?? 'USD',
    sources: data.sources ?? [],
    unpriced_entries: Number(data.unpriced_entries ?? 0),
    agency_commission_minor: Number(data.agency_commission_minor ?? 0),
  }));
}

// ---------------------------------------------------------------------------
// İletişim / destek talepleri (20270228850000_agency_portal.sql)
// ---------------------------------------------------------------------------
export interface ContactRequestInput {
  agencyId?: string | null;
  category: ContactCategory;
  subject: string;
  message: string;
  source?: string;
}

export function submitAgencyContactRequest(input: ContactRequestInput): Promise<AgencyContactRequest> {
  return rpc<AgencyContactRequest>('agency_contact_request_submit', {
    p_agency_id: input.agencyId ?? null,
    p_category: input.category,
    p_subject: input.subject,
    p_message: input.message,
    p_source: input.source ?? 'web',
  });
}

export function fetchAgencyContactRequests(agencyId?: string | null): Promise<AgencyContactRequestPage> {
  return rpc<AgencyContactRequestPage>('agency_contact_requests', { p_agency_id: agencyId ?? null }).then(
    (page) => ({ rows: page.rows ?? [], total: Number(page.total ?? 0) })
  );
}

// ---------------------------------------------------------------------------
// Ajansa katılma başvuruları (agency_join_requests_v2 / agency_join_decide)
// ---------------------------------------------------------------------------

interface JoinRequestRaw {
  request_id: string;
  user_id: string;
  username: string;
  display_name?: string | null;
  avatar_url?: string | null;
  country_code?: string | null;
  price_per_minute?: number | string | null;
  is_online?: boolean | null;
  minutes_30d?: number | string | null;
  tenure_days?: number | string | null;
  earnings_coins_30d?: number | string | null;
  earnings_coins_all?: number | string | null;
  coins_spent_30d?: number | string | null;
  coins_spent_all?: number | string | null;
  messages_30d?: number | string | null;
  active_days_30d?: number | string | null;
  live_minutes_30d?: number | string | null;
  potential_score?: number | string | null;
  potential_grade?: string | null;
  contribution_coins_30d?: number | string | null;
  status: string;
  message?: string | null;
  created_at?: string | null;
  decided_at?: string | null;
  membership_id?: string | null;
}

interface JoinRequestsRaw {
  agency_id?: string;
  status?: string;
  rows?: JoinRequestRaw[] | null;
  total?: number | string | null;
  pending_count?: number | string | null;
  can_review?: boolean | null;
}

function numeric(value: number | string | null | undefined): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Ajansın başvuru kuyruğu (owner/admin/manager). Satırlar `agency_person_stats`
 * ile zenginleştirilmiştir: kıdem, kazanç, harcama, aktif gün, potansiyel puanı.
 */
export async function fetchAgencyJoinRequests(
  agencyId: string,
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' = 'pending',
  limit = 20,
  offset = 0
): Promise<AgencyJoinRequestPage> {
  const raw = await rpc<JoinRequestsRaw>('agency_join_requests_v2', {
    p_agency_id: agencyId,
    p_status: status,
    p_limit: limit,
    p_offset: offset,
  });
  const rows = Array.isArray(raw?.rows)
    ? raw.rows.map((row) => ({
        requestId: row.request_id,
        userId: row.user_id,
        username: row.username,
        displayName: row.display_name ?? null,
        avatarUrl: row.avatar_url ?? null,
        countryCode: row.country_code ?? null,
        pricePerMinute:
          row.price_per_minute === null || row.price_per_minute === undefined
            ? null
            : numeric(row.price_per_minute),
        isOnline: Boolean(row.is_online),
        minutes30d: numeric(row.minutes_30d),
        tenureDays: numeric(row.tenure_days),
        earningsCoins30d: numeric(row.earnings_coins_30d),
        earningsCoinsAll: numeric(row.earnings_coins_all),
        coinsSpent30d: numeric(row.coins_spent_30d),
        coinsSpentAll: numeric(row.coins_spent_all),
        messages30d: numeric(row.messages_30d),
        activeDays30d: numeric(row.active_days_30d),
        liveMinutes30d: numeric(row.live_minutes_30d),
        potentialScore: numeric(row.potential_score),
        potentialGrade: row.potential_grade ?? 'bad',
        contributionCoins30d: numeric(row.contribution_coins_30d),
        status: row.status,
        message: row.message ?? null,
        createdAt: row.created_at ?? null,
        decidedAt: row.decided_at ?? null,
        membershipId: row.membership_id ?? null,
      }))
    : [];
  return {
    agencyId: raw?.agency_id ?? agencyId,
    status: raw?.status ?? status,
    rows,
    total: numeric(raw?.total) || rows.length,
    pendingCount: numeric(raw?.pending_count),
    canReview: Boolean(raw?.can_review),
  };
}

/**
 * Başvuruyu onayla veya reddet. Onay üreticiye ortaklık daveti açar
 * (`pending_acceptance`); üretici kabul edince kadroya eklenir.
 */
export async function decideAgencyJoinRequest(
  requestId: string,
  approve: boolean,
  note?: string | null
): Promise<AgencyJoinDecision> {
  const raw = await rpc<{ request_id?: string; status?: string; membership_id?: string | null }>(
    'agency_join_decide',
    {
      p_request_id: requestId,
      p_approve: approve,
      p_note: note?.trim() ? note.trim().slice(0, 300) : null,
    }
  );
  return {
    requestId: raw?.request_id ?? requestId,
    status: raw?.status ?? (approve ? 'approved' : 'rejected'),
    membershipId: raw?.membership_id ?? null,
  };
}
