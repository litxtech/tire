import { supabase } from '@/services/supabase';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';

/**
 * Ajans komuta merkezi istemcisi.
 *
 * Sunucu sözleşmesi `20270402000000_agency_command_center.sql`: canlı üye
 * listesi/detayı, lider devralma teklifleri ve görev sistemi. Hiçbir yetki
 * istemcide hesaplanmaz; tüm kapılar RPC içinde `agency_require_member` ve
 * `admin_require` ile doğrulanır.
 */

const COMMAND_ERROR_KEYS: Record<string, TranslationKey> = {
  not_authenticated: 'errors.sessionRequired',
  forbidden: 'agency.errors.forbidden',
  member_not_found: 'agency.command.memberNotFound',
  case_not_found: 'agency.command.errors.notFound',
  case_closed: 'agency.command.errors.closed',
  offer_not_found: 'agency.command.errors.notFound',
  offer_closed: 'agency.command.errors.closed',
  task_not_found: 'agency.command.errors.taskNotFound',
  task_not_active: 'agency.command.errors.closed',
  task_title_invalid: 'agency.command.errors.title',
  task_description_invalid: 'agency.command.errors.title',
  task_metric_invalid: 'agency.command.errors.metric',
  task_target_invalid: 'agency.command.errors.target',
  task_period_invalid: 'agency.command.errors.period',
  task_assignee_invalid: 'agency.command.errors.assignee',
  task_window_invalid: 'agency.command.errors.window',
  task_limit_reached: 'agency.command.errors.limit',
  invalid_action: 'agency.errors.invalidAction',
};

function commandError(error: { message?: string; code?: string } | null, fallback: TranslationKey): DataError {
  const raw = (error?.message ?? '').trim().toLowerCase();
  const key = COMMAND_ERROR_KEYS[raw];
  if (key) return new DataError(key, error?.code, error);
  if (raw.includes('network request failed') || raw.includes('failed to fetch')) {
    return new DataError('errors.network', error?.code, error);
  }
  return new DataError(fallback, error?.code, error);
}

async function rpc<T>(fn: string, args: Record<string, unknown>, fallback: TranslationKey): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw commandError(error, fallback);
  return data as T;
}

function num(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

// ---------------------------------------------------------------------------
// Tipler
// ---------------------------------------------------------------------------

export interface AgencyLiveMemberRow {
  user_id: string;
  kind: 'staff' | 'creator';
  role: string;
  status: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  price_per_minute: number | null;
  joined_at: string | null;
  is_online: boolean;
  last_seen_at: string | null;
  minutes_30d: number;
  minutes_all: number;
  calls_30d: number;
  coins_spent_30d: number;
  earnings_coins_30d: number;
  messages_30d: number;
  active_days_30d: number;
  live_minutes_30d: number;
  tenure_days: number;
}

export interface AgencyPersonStats {
  calls_30d: number;
  calls_all: number;
  minutes_30d: number;
  minutes_all: number;
  coins_spent_30d: number;
  coins_spent_all: number;
  earnings_coins_30d: number;
  earnings_coins_all: number;
  messages_30d: number;
  active_days_30d: number;
  active_days_all: number;
  lives_30d: number;
  live_minutes_30d: number;
  live_minutes_all: number;
  is_online: boolean;
  last_seen_at: string | null;
  profile_created_at: string | null;
  tenure_days: number;
  potential_score: number;
  potential_grade: 'good' | 'normal' | 'bad' | string;
  contribution_coins_30d: number;
}

export interface AgencyMemberLiveDetail {
  agency_id: string;
  profile: {
    user_id: string;
    username: string | null;
    first_name: string | null;
    last_name: string | null;
    avatar_url: string | null;
    country_code: string | null;
    bio: string | null;
    created_at: string | null;
    price_per_minute: number | null;
    identity_verified: boolean | null;
    profile_theme: string | null;
  };
  membership: {
    kind: 'staff' | 'creator';
    role: string;
    status: string;
    joined_at: string | null;
  };
  stats: AgencyPersonStats;
}

export interface AgencySuccessionCase {
  case_id: string;
  agency_id: string;
  agency_name: string;
  agency_logo_url: string | null;
  agency_username: string | null;
  opened_at: string | null;
  status: 'open' | 'resolved' | 'cancelled' | string;
  selected_user_id: string | null;
  my_offer_id: string | null;
  my_status: 'offered' | 'candidate' | 'declined' | 'selected' | 'not_selected' | null;
  my_original_role: string | null;
  can_view_candidates: boolean;
  candidate_count: number;
  my_stats: AgencyPersonStats | null;
}

export interface AgencySuccessionOffer {
  offer_id: string;
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  original_role: string;
  status: 'offered' | 'candidate' | 'declined' | 'selected' | 'not_selected' | string;
  responded_at: string | null;
  is_online: boolean;
  last_seen_at: string | null;
  tenure_days: number;
  minutes_30d: number;
  minutes_all: number;
  calls_30d: number;
  coins_spent_30d: number;
  coins_spent_all: number;
  earnings_coins_30d: number;
  earnings_coins_all: number;
  messages_30d: number;
  active_days_30d: number;
  live_minutes_30d: number;
  potential_score: number;
  potential_grade: string;
  contribution_coins_30d: number;
}

export type AgencyTaskMetric =
  | 'minutes'
  | 'messages'
  | 'coins_spent'
  | 'earnings'
  | 'active_days'
  | 'live_minutes'
  | 'calls'
  | 'package_sales';
export type AgencyTaskPeriod = 'daily' | 'weekly' | 'monthly' | 'custom';
export type AgencyTaskState = 'done' | 'on_track' | 'at_risk' | 'failed';

export interface AgencyTaskProgressRow {
  user_id: string;
  kind: 'staff' | 'creator';
  role: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  value: number;
  target_value: number;
  percent: number;
  state: AgencyTaskState;
  last_warned_at: string | null;
}

export interface AgencyTask {
  id: string;
  title: string;
  description: string | null;
  metric: AgencyTaskMetric;
  target_value: number;
  period: AgencyTaskPeriod;
  starts_at: string | null;
  ends_at: string | null;
  assignee_user_id: string | null;
  status: 'active' | 'archived';
  created_at: string | null;
  window_from: string | null;
  window_to: string | null;
  window_end: string | null;
  window_ended: boolean;
  assigned: number;
  done_count: number;
  on_track_count: number;
  at_risk_count: number;
  failed_count: number;
  compliance_percent: number;
  rows: AgencyTaskProgressRow[];
}

export interface AgencyTaskBoard {
  agency_id: string;
  can_manage: boolean;
  tasks: AgencyTask[];
}

export interface AgencyMyTask {
  task_id: string;
  agency_id: string;
  agency_name: string;
  title: string;
  description: string | null;
  metric: AgencyTaskMetric;
  target_value: number;
  period: AgencyTaskPeriod;
  ends_at: string | null;
  window_end: string | null;
  window_ended: boolean;
  my_value: number;
  percent: number;
  state: AgencyTaskState;
  last_warned_at: string | null;
  can_manage: boolean;
}

export interface CreateAgencyTaskInput {
  title: string;
  description?: string | null;
  metric: AgencyTaskMetric;
  target_value: number;
  period: AgencyTaskPeriod;
  assignee_user_id?: string | null;
  ends_at?: string | null;
}

/**
 * Üye karnesi (agency_member_insights, 20270521000000): üyenin kazandırdığı
 * ciro nasıl bölünüyor (üye / ajans / platform) ve görevleri ne durumda.
 * Tutarlar USD minor (cent) cinsindendir; platform_net = platform komisyonu −
 * ajans payı, member_net = earnings_ledger.net_minor.
 */
export interface AgencyMemberInsightsBucket {
  from: string | null;
  to: string | null;
  entries: number;
  gross_minor: number;
  platform_commission_minor: number;
  member_net_minor: number;
  agency_share_minor: number;
  platform_net_minor: number;
}

export interface AgencyMemberInsightsDay {
  day: string;
  entries: number;
  gross_minor: number;
  platform_commission_minor: number;
  member_net_minor: number;
  agency_share_minor: number;
  platform_net_minor: number;
}

export interface AgencyMemberInsightsRates {
  platform_commission_bps: number;
  agency_commission_bps: number;
  plan_id: string | null;
  plan_name: string | null;
}

export interface AgencyMemberInsightTask {
  task_id: string;
  title: string;
  description: string | null;
  metric: AgencyTaskMetric;
  period: AgencyTaskPeriod;
  target_value: number;
  value: number;
  percent: number;
  state: AgencyTaskState;
  last_warned_at: string | null;
  window_from: string | null;
  window_to: string | null;
  window_end: string | null;
  window_ended: boolean;
}

export interface AgencyMemberInsightHistoryRow {
  day: string;
  task_id: string;
  title: string;
  metric: AgencyTaskMetric;
  target_value: number;
  value: number;
  met: boolean;
}

export interface AgencyMemberInsights {
  from: string | null;
  to: string | null;
  currency: string;
  rates: AgencyMemberInsightsRates;
  buckets: {
    today: AgencyMemberInsightsBucket;
    yesterday: AgencyMemberInsightsBucket;
    last_7: AgencyMemberInsightsBucket;
    last_30: AgencyMemberInsightsBucket;
  };
  days: AgencyMemberInsightsDay[];
  agency_id: string;
  user_id: string;
  tasks: {
    active: AgencyMemberInsightTask[];
    daily_history: AgencyMemberInsightHistoryRow[];
  };
}

function mapInsightBucket(raw: unknown): AgencyMemberInsightsBucket {
  const b = (raw ?? {}) as Record<string, unknown>;
  return {
    from: (b.from as string | null) ?? null,
    to: (b.to as string | null) ?? null,
    entries: num(b.entries),
    gross_minor: num(b.gross_minor),
    platform_commission_minor: num(b.platform_commission_minor),
    member_net_minor: num(b.member_net_minor),
    agency_share_minor: num(b.agency_share_minor),
    platform_net_minor: num(b.platform_net_minor),
  };
}

/** Ham RPC JSON'unu güvenli istemci tipine çevirir (eksik alan → 0 / []). */
export function mapAgencyMemberInsights(
  raw: Record<string, unknown> | null | undefined,
  agencyId: string,
  userId: string
): AgencyMemberInsights {
  const data = raw ?? {};
  const rates = (data.rates ?? {}) as Record<string, unknown>;
  const buckets = (data.buckets ?? {}) as Record<string, unknown>;
  const tasks = (data.tasks ?? {}) as Record<string, unknown>;
  const days = Array.isArray(data.days) ? (data.days as Record<string, unknown>[]) : [];
  const active = Array.isArray(tasks.active) ? (tasks.active as Record<string, unknown>[]) : [];
  const history = Array.isArray(tasks.daily_history)
    ? (tasks.daily_history as Record<string, unknown>[])
    : [];
  return {
    from: (data.from as string | null) ?? null,
    to: (data.to as string | null) ?? null,
    currency: String(data.currency ?? 'USD'),
    rates: {
      platform_commission_bps: num(rates.platform_commission_bps),
      agency_commission_bps: num(rates.agency_commission_bps),
      plan_id: (rates.plan_id as string | null) ?? null,
      plan_name: (rates.plan_name as string | null) ?? null,
    },
    buckets: {
      today: mapInsightBucket(buckets.today),
      yesterday: mapInsightBucket(buckets.yesterday),
      last_7: mapInsightBucket(buckets.last_7),
      last_30: mapInsightBucket(buckets.last_30),
    },
    days: days.map((row) => ({
      day: String(row.day ?? ''),
      entries: num(row.entries),
      gross_minor: num(row.gross_minor),
      platform_commission_minor: num(row.platform_commission_minor),
      member_net_minor: num(row.member_net_minor),
      agency_share_minor: num(row.agency_share_minor),
      platform_net_minor: num(row.platform_net_minor),
    })),
    agency_id: String(data.agency_id ?? agencyId),
    user_id: String(data.user_id ?? userId),
    tasks: {
      active: active.map((row) => ({
        task_id: String(row.task_id ?? ''),
        title: String(row.title ?? ''),
        description: (row.description as string | null) ?? null,
        metric: String(row.metric ?? 'minutes') as AgencyTaskMetric,
        period: String(row.period ?? 'daily') as AgencyTaskPeriod,
        target_value: num(row.target_value),
        value: num(row.value),
        percent: num(row.percent),
        state: String(row.state ?? 'at_risk') as AgencyTaskState,
        last_warned_at: (row.last_warned_at as string | null) ?? null,
        window_from: (row.window_from as string | null) ?? null,
        window_to: (row.window_to as string | null) ?? null,
        window_end: (row.window_end as string | null) ?? null,
        window_ended: Boolean(row.window_ended),
      })),
      daily_history: history.map((row) => ({
        day: String(row.day ?? ''),
        task_id: String(row.task_id ?? ''),
        title: String(row.title ?? ''),
        metric: String(row.metric ?? 'minutes') as AgencyTaskMetric,
        target_value: num(row.target_value),
        value: num(row.value),
        met: Boolean(row.met),
      })),
    },
  };
}

// ---------------------------------------------------------------------------
// Eşleyiciler
// ---------------------------------------------------------------------------

function mapStats(raw: Record<string, unknown> | null | undefined): AgencyPersonStats {
  const s = raw ?? {};
  return {
    calls_30d: num(s.calls_30d),
    calls_all: num(s.calls_all),
    minutes_30d: num(s.minutes_30d),
    minutes_all: num(s.minutes_all),
    coins_spent_30d: num(s.coins_spent_30d),
    coins_spent_all: num(s.coins_spent_all),
    earnings_coins_30d: num(s.earnings_coins_30d),
    earnings_coins_all: num(s.earnings_coins_all),
    messages_30d: num(s.messages_30d),
    active_days_30d: num(s.active_days_30d),
    active_days_all: num(s.active_days_all),
    lives_30d: num(s.lives_30d),
    live_minutes_30d: num(s.live_minutes_30d),
    live_minutes_all: num(s.live_minutes_all),
    is_online: Boolean(s.is_online),
    last_seen_at: (s.last_seen_at as string | null) ?? null,
    profile_created_at: (s.profile_created_at as string | null) ?? null,
    tenure_days: num(s.tenure_days),
    potential_score: num(s.potential_score),
    potential_grade: String(s.potential_grade ?? 'bad'),
    contribution_coins_30d: num(s.contribution_coins_30d),
  };
}

function mapMemberRow(raw: Record<string, unknown>): AgencyLiveMemberRow {
  return {
    user_id: String(raw.user_id),
    kind: raw.kind === 'creator' ? 'creator' : 'staff',
    role: String(raw.role ?? 'viewer'),
    status: String(raw.status ?? 'active'),
    username: (raw.username as string | null) ?? null,
    first_name: (raw.first_name as string | null) ?? null,
    last_name: (raw.last_name as string | null) ?? null,
    avatar_url: (raw.avatar_url as string | null) ?? null,
    country_code: (raw.country_code as string | null) ?? null,
    price_per_minute: raw.price_per_minute === null || raw.price_per_minute === undefined ? null : num(raw.price_per_minute),
    joined_at: (raw.joined_at as string | null) ?? null,
    is_online: Boolean(raw.is_online),
    last_seen_at: (raw.last_seen_at as string | null) ?? null,
    minutes_30d: num(raw.minutes_30d),
    minutes_all: num(raw.minutes_all),
    calls_30d: num(raw.calls_30d),
    coins_spent_30d: num(raw.coins_spent_30d),
    earnings_coins_30d: num(raw.earnings_coins_30d),
    messages_30d: num(raw.messages_30d),
    active_days_30d: num(raw.active_days_30d),
    live_minutes_30d: num(raw.live_minutes_30d),
    tenure_days: num(raw.tenure_days),
  };
}

function mapOffer(raw: Record<string, unknown>): AgencySuccessionOffer {
  return {
    offer_id: String(raw.offer_id),
    user_id: String(raw.user_id),
    username: (raw.username as string | null) ?? null,
    first_name: (raw.first_name as string | null) ?? null,
    last_name: (raw.last_name as string | null) ?? null,
    avatar_url: (raw.avatar_url as string | null) ?? null,
    country_code: (raw.country_code as string | null) ?? null,
    original_role: String(raw.original_role ?? 'member'),
    status: String(raw.status ?? 'offered'),
    responded_at: (raw.responded_at as string | null) ?? null,
    is_online: Boolean(raw.is_online),
    last_seen_at: (raw.last_seen_at as string | null) ?? null,
    tenure_days: num(raw.tenure_days),
    minutes_30d: num(raw.minutes_30d),
    minutes_all: num(raw.minutes_all),
    calls_30d: num(raw.calls_30d),
    coins_spent_30d: num(raw.coins_spent_30d),
    coins_spent_all: num(raw.coins_spent_all),
    earnings_coins_30d: num(raw.earnings_coins_30d),
    earnings_coins_all: num(raw.earnings_coins_all),
    messages_30d: num(raw.messages_30d),
    active_days_30d: num(raw.active_days_30d),
    live_minutes_30d: num(raw.live_minutes_30d),
    potential_score: num(raw.potential_score),
    potential_grade: String(raw.potential_grade ?? 'bad'),
    contribution_coins_30d: num(raw.contribution_coins_30d),
  };
}

function mapTaskRow(raw: Record<string, unknown>): AgencyTaskProgressRow {
  return {
    user_id: String(raw.user_id),
    kind: raw.kind === 'creator' ? 'creator' : 'staff',
    role: String(raw.role ?? ''),
    username: (raw.username as string | null) ?? null,
    first_name: (raw.first_name as string | null) ?? null,
    last_name: (raw.last_name as string | null) ?? null,
    avatar_url: (raw.avatar_url as string | null) ?? null,
    country_code: (raw.country_code as string | null) ?? null,
    value: num(raw.value),
    target_value: num(raw.target_value),
    percent: num(raw.percent),
    state: String(raw.state ?? 'at_risk') as AgencyTaskState,
    last_warned_at: (raw.last_warned_at as string | null) ?? null,
  };
}

function mapTask(raw: Record<string, unknown>): AgencyTask {
  const rows = Array.isArray(raw.rows) ? (raw.rows as Record<string, unknown>[]).map(mapTaskRow) : [];
  return {
    id: String(raw.id),
    title: String(raw.title ?? ''),
    description: (raw.description as string | null) ?? null,
    metric: String(raw.metric ?? 'minutes') as AgencyTaskMetric,
    target_value: num(raw.target_value),
    period: String(raw.period ?? 'weekly') as AgencyTaskPeriod,
    starts_at: (raw.starts_at as string | null) ?? null,
    ends_at: (raw.ends_at as string | null) ?? null,
    assignee_user_id: (raw.assignee_user_id as string | null) ?? null,
    status: raw.status === 'archived' ? 'archived' : 'active',
    created_at: (raw.created_at as string | null) ?? null,
    window_from: (raw.window_from as string | null) ?? null,
    window_to: (raw.window_to as string | null) ?? null,
    window_end: (raw.window_end as string | null) ?? null,
    window_ended: Boolean(raw.window_ended),
    assigned: num(raw.assigned),
    done_count: num(raw.done_count),
    on_track_count: num(raw.on_track_count),
    at_risk_count: num(raw.at_risk_count),
    failed_count: num(raw.failed_count),
    compliance_percent: num(raw.compliance_percent),
    rows,
  };
}

// ---------------------------------------------------------------------------
// RPC sarmalayıcıları
// ---------------------------------------------------------------------------

export async function fetchAgencyMembersLive(agencyId: string): Promise<AgencyLiveMemberRow[]> {
  const data = await rpc<{ rows?: Record<string, unknown>[] }>(
    'agency_members_live',
    { p_agency_id: agencyId },
    'agency.errors.generic'
  );
  return Array.isArray(data?.rows) ? data.rows.map(mapMemberRow) : [];
}

export async function fetchAgencyMemberLiveDetail(
  agencyId: string,
  userId: string
): Promise<AgencyMemberLiveDetail> {
  const data = await rpc<Record<string, unknown>>(
    'agency_member_live_detail',
    { p_agency_id: agencyId, p_user_id: userId },
    'agency.errors.generic'
  );
  const profile = (data?.profile ?? {}) as Record<string, unknown>;
  const membership = (data?.membership ?? {}) as Record<string, unknown>;
  return {
    agency_id: String(data?.agency_id ?? agencyId),
    profile: {
      user_id: String(profile.user_id ?? userId),
      username: (profile.username as string | null) ?? null,
      first_name: (profile.first_name as string | null) ?? null,
      last_name: (profile.last_name as string | null) ?? null,
      avatar_url: (profile.avatar_url as string | null) ?? null,
      country_code: (profile.country_code as string | null) ?? null,
      bio: (profile.bio as string | null) ?? null,
      created_at: (profile.created_at as string | null) ?? null,
      price_per_minute:
        profile.price_per_minute === null || profile.price_per_minute === undefined
          ? null
          : num(profile.price_per_minute),
      identity_verified: Boolean(profile.identity_verified),
      profile_theme: (profile.profile_theme as string | null) ?? null,
    },
    membership: {
      kind: membership.kind === 'creator' ? 'creator' : 'staff',
      role: String(membership.role ?? 'viewer'),
      status: String(membership.status ?? 'active'),
      joined_at: (membership.joined_at as string | null) ?? null,
    },
    stats: mapStats(data?.stats as Record<string, unknown> | undefined),
  };
}

export async function fetchAgencySuccessionMe(): Promise<AgencySuccessionCase[]> {
  const data = await rpc<{ cases?: Record<string, unknown>[] }>(
    'agency_succession_me',
    {},
    'agency.errors.generic'
  );
  if (!Array.isArray(data?.cases)) return [];
  return data.cases.map((raw) => ({
    case_id: String(raw.case_id),
    agency_id: String(raw.agency_id),
    agency_name: String(raw.agency_name ?? ''),
    agency_logo_url: (raw.agency_logo_url as string | null) ?? null,
    agency_username: (raw.agency_username as string | null) ?? null,
    opened_at: (raw.opened_at as string | null) ?? null,
    status: String(raw.status ?? 'open'),
    selected_user_id: (raw.selected_user_id as string | null) ?? null,
    my_offer_id: (raw.my_offer_id as string | null) ?? null,
    my_status: (raw.my_status as AgencySuccessionCase['my_status']) ?? null,
    my_original_role: (raw.my_original_role as string | null) ?? null,
    can_view_candidates: Boolean(raw.can_view_candidates),
    candidate_count: num(raw.candidate_count),
    my_stats: raw.my_stats ? mapStats(raw.my_stats as Record<string, unknown>) : null,
  }));
}

export async function respondAgencySuccession(
  caseId: string,
  accept: boolean
): Promise<{ case_id: string; status: string }> {
  return rpc('agency_succession_respond', { p_case_id: caseId, p_accept: accept }, 'agency.errors.generic');
}

export async function fetchAgencySuccessionCandidates(
  agencyId: string
): Promise<{ caseId: string | null; openedAt: string | null; offers: AgencySuccessionOffer[] }> {
  const data = await rpc<Record<string, unknown>>(
    'agency_succession_candidates',
    { p_agency_id: agencyId },
    'agency.errors.generic'
  );
  return {
    caseId: (data?.case_id as string | null) ?? null,
    openedAt: (data?.opened_at as string | null) ?? null,
    offers: Array.isArray(data?.offers)
      ? (data.offers as Record<string, unknown>[]).map(mapOffer)
      : [],
  };
}

export async function fetchAgencyTaskBoard(agencyId: string): Promise<AgencyTaskBoard> {
  const data = await rpc<Record<string, unknown>>(
    'agency_task_board',
    { p_agency_id: agencyId },
    'agency.command.errors.generic'
  );
  return {
    agency_id: String(data?.agency_id ?? agencyId),
    can_manage: Boolean(data?.can_manage),
    tasks: Array.isArray(data?.tasks)
      ? (data.tasks as Record<string, unknown>[]).map(mapTask)
      : [],
  };
}

export async function createAgencyTask(
  agencyId: string,
  input: CreateAgencyTaskInput
): Promise<{ id: string; title: string }> {
  return rpc(
    'agency_task_create',
    {
      p_agency_id: agencyId,
      p_data: {
        title: input.title,
        description: input.description ?? null,
        metric: input.metric,
        target_value: input.target_value,
        period: input.period,
        assignee_user_id: input.assignee_user_id ?? null,
        ends_at: input.ends_at ?? null,
      },
    },
    'agency.command.errors.generic'
  );
}

export async function updateAgencyTask(
  taskId: string,
  action: 'archive' | 'reopen' | 'delete'
): Promise<{ id: string; action: string }> {
  return rpc('agency_task_update', { p_task_id: taskId, p_action: action }, 'agency.command.errors.generic');
}

export async function warnAgencyTask(
  taskId: string,
  userId?: string | null
): Promise<{ sent: number; skipped: number; total: number }> {
  return rpc(
    'agency_task_warn',
    { p_task_id: taskId, p_user_id: userId ?? null },
    'agency.command.errors.generic'
  );
}

export async function fetchAgencyMyTasks(): Promise<AgencyMyTask[]> {
  const data = await rpc<{ rows?: Record<string, unknown>[] }>(
    'agency_my_tasks',
    {},
    'agency.command.errors.generic'
  );
  if (!Array.isArray(data?.rows)) return [];
  return data.rows.map((raw) => ({
    task_id: String(raw.task_id),
    agency_id: String(raw.agency_id),
    agency_name: String(raw.agency_name ?? ''),
    title: String(raw.title ?? ''),
    description: (raw.description as string | null) ?? null,
    metric: String(raw.metric ?? 'minutes') as AgencyTaskMetric,
    target_value: num(raw.target_value),
    period: String(raw.period ?? 'weekly') as AgencyTaskPeriod,
    ends_at: (raw.ends_at as string | null) ?? null,
    window_end: (raw.window_end as string | null) ?? null,
    window_ended: Boolean(raw.window_ended),
    my_value: num(raw.my_value),
    percent: num(raw.percent),
    state: String(raw.state ?? 'at_risk') as AgencyTaskState,
    last_warned_at: (raw.last_warned_at as string | null) ?? null,
    can_manage: Boolean(raw.can_manage),
  }));
}
