import type { TranslationKey } from '@/i18n';
import { DataError, toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import { CLOSED_INVITE_STATUSES } from './labels';
import type {
  ReferralApplyResult,
  ReferralCampaign,
  ReferralDashboard,
  ReferralFilter,
  ReferralFriend,
  ReferralLeaderboard,
  ReferralPeriod,
  ReferralPublicConfig,
  ReferralStats,
  ReferralStep,
  ReferralSummary,
} from './types';

const RPC_ERROR_KEYS: Record<string, TranslationKey> = {
  invalid_invite_code: 'referral.error.invalidCode',
  invite_not_eligible: 'referral.error.notEligible',
  referral_campaign_inactive: 'referral.error.inactive',
  invite_apply_failed: 'referral.error.applyFailed',
  rate_limited: 'referral.error.rateLimited',
  referral_not_found: 'referral.error.notFound',
  not_authenticated: 'errors.sessionRequired',
};

/** RPC hatalarını kullanıcıya gösterilebilir çeviri anahtarlarına çevirir. */
export function mapReferralError(error: unknown, fallback: TranslationKey): DataError {
  const message = error instanceof Error ? error.message : String((error as { message?: string })?.message ?? '');
  const normalized = message.toLowerCase();
  for (const [code, key] of Object.entries(RPC_ERROR_KEYS)) {
    if (normalized.includes(code)) return new DataError(key, code, error);
  }
  return toDataError(error, fallback);
}

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function asStep(value: Partial<ReferralStep>): ReferralStep {
  return {
    ...(value as ReferralStep),
    reward_minor: num(value?.reward_minor),
    reward_status: value?.reward_status ?? null,
    release_after: value?.release_after ?? null,
    completed_at: value?.completed_at ?? null,
  };
}

function asCampaign(value: unknown): ReferralCampaign | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<ReferralCampaign>;
  const registration = num(raw.registration_reward_minor);
  const firstCall = num(raw.first_call_reward_minor);
  const spending = num(raw.spending_reward_minor);
  const finalBonus = num(raw.final_bonus_minor);
  const purchase = num(raw.purchase_reward_minor);
  const sale = num(raw.sale_reward_minor);
  const steps = Array.isArray(raw.steps) ? raw.steps.map(asStep) : [];
  const stepSum = steps.reduce((sum, step) => sum + num(step.reward_minor), 0);
  const totalMinor =
    typeof raw.total_reward_minor === 'number' && num(raw.total_reward_minor) > 0
      ? num(raw.total_reward_minor)
      : stepSum || registration + firstCall + spending + finalBonus + purchase + sale;
  return {
    ...(raw as ReferralCampaign),
    registration_reward_minor: registration,
    first_call_reward_minor: firstCall,
    spending_reward_minor: spending,
    final_bonus_minor: finalBonus,
    purchase_reward_minor: purchase,
    sale_reward_minor: sale,
    total_reward_minor: totalMinor,
    min_purchase_minor: num(raw.min_purchase_minor) || 499,
    min_sale_minor: num(raw.min_sale_minor) || 199,
    reward_hold_hours: num(raw.reward_hold_hours) || 72,
    steps,
  };
}

function asStats(value: Partial<ReferralStats> | undefined): ReferralStats {
  return {
    total_invited: value?.total_invited ?? 0,
    registered: value?.registered ?? 0,
    completed: value?.completed ?? 0,
    pending: value?.pending ?? 0,
    expired: value?.expired ?? 0,
    suspicious: value?.suspicious ?? 0,
    earned_coins: value?.earned_coins ?? 0,
    potential_coins: value?.potential_coins ?? value?.remaining_coins ?? 0,
    remaining_coins: value?.remaining_coins ?? value?.potential_coins ?? 0,
    earned_minor: value?.earned_minor ?? 0,
    potential_minor: value?.potential_minor ?? value?.remaining_minor ?? 0,
    remaining_minor: value?.remaining_minor ?? value?.potential_minor ?? 0,
  };
}

function asFriend(value: unknown, campaign: ReferralCampaign | null): ReferralFriend {
  const raw = (value ?? {}) as Partial<ReferralFriend>;
  const steps = Array.isArray(raw.steps) ? raw.steps.map(asStep) : [];
  const totalSteps = raw.tasks_total ?? steps.length;
  const completedSteps =
    raw.tasks_completed ?? steps.filter((step) => step.status === 'completed').length;
  const status = raw.status ?? 'REGISTERED';
  const closed = CLOSED_INVITE_STATUSES.has(status);
  const earned = raw.earned_coins ?? 0;
  const potential = raw.potential_coins ?? campaign?.total_reward_coins ?? 0;
  const remaining =
    raw.remaining_coins ?? (closed ? 0 : Math.max(potential - earned, 0));
  const earnedMinor = num(raw.earned_minor);
  const potentialMinor = num(raw.potential_minor) || campaign?.total_reward_minor || 0;
  const remainingMinor =
    raw.remaining_minor != null
      ? num(raw.remaining_minor)
      : closed
        ? 0
        : Math.max(potentialMinor - earnedMinor, 0);
  return {
    invitee_id: raw.invitee_id ?? '',
    username: raw.username ?? null,
    name: raw.name ?? raw.username ?? '',
    avatar_url: raw.avatar_url ?? null,
    invited_at: raw.invited_at ?? '',
    registered_at: raw.registered_at ?? null,
    completed_at: raw.completed_at ?? null,
    status,
    expires_at: raw.expires_at ?? '',
    remaining_days: raw.remaining_days ?? 0,
    earned_coins: earned,
    potential_coins: potential,
    remaining_coins: remaining,
    earned_minor: earnedMinor,
    potential_minor: potentialMinor,
    remaining_minor: remainingMinor,
    progress_percent: raw.progress_percent ?? 0,
    tasks_total: totalSteps,
    tasks_completed: completedSteps,
    tasks_remaining: raw.tasks_remaining ?? Math.max(totalSteps - completedSteps, 0),
    remaining_tasks: Array.isArray(raw.remaining_tasks)
      ? raw.remaining_tasks
      : steps
          .filter((step) => step.status !== 'completed' && step.status !== 'cancelled')
          .map((step) => step.kind),
    call_seconds: raw.call_seconds ?? 0,
    spend_coins: raw.spend_coins ?? 0,
    min_call_seconds: raw.min_call_seconds ?? campaign?.min_call_seconds ?? 0,
    min_spend_coins: raw.min_spend_coins ?? campaign?.min_spend_coins ?? 0,
    reward_status: raw.reward_status ?? 'pending',
    review_status: raw.review_status ?? 'none',
    risk_level: raw.risk_level ?? 'ok',
    attribution_source: raw.attribution_source ?? null,
    hold_until: raw.hold_until ?? null,
    steps,
  };
}

/** Davet edenin kendi panel verisi. */
export async function fetchReferralDashboard(
  filter: ReferralFilter = 'all',
  limit = 20,
  offset = 0
): Promise<ReferralDashboard> {
  const { data, error } = await supabase.rpc('get_my_referral_dashboard', {
    p_limit: limit,
    p_offset: offset,
    p_filter: filter,
  });
  if (error) throw mapReferralError(error, 'referral.error.load');

  const payload = (data ?? {}) as Partial<ReferralDashboard> & {
    friends?: Partial<ReferralDashboard['friends']>;
    attribution?: { personal?: unknown; agency?: unknown };
  };
  const campaign = asCampaign(payload.campaign);
  const rawRows = Array.isArray(payload.friends?.rows) ? payload.friends!.rows : [];
  return {
    code: payload.code ?? null,
    link: payload.link ?? null,
    deep_link: payload.deep_link ?? null,
    campaign,
    stats: asStats(payload.stats),
    friends: {
      rows: rawRows.map((row) => asFriend(row, campaign)),
      total: payload.friends?.total ?? 0,
      limit: payload.friends?.limit ?? limit,
      offset: payload.friends?.offset ?? offset,
    },
    reward_history: Array.isArray(payload.reward_history) ? payload.reward_history : [],
    attribution: {
      personal: Boolean(payload.attribution?.personal),
      agency: Boolean(payload.attribution?.agency),
    },
  };
}

/** Profil kartı için hafif özet. */
export async function fetchReferralSummary(): Promise<ReferralSummary> {
  const { data, error } = await supabase.rpc('get_my_referral_summary');
  if (error) throw mapReferralError(error, 'referral.error.load');
  const payload = (data ?? {}) as Partial<ReferralSummary>;
  return {
    code: payload.code ?? null,
    link: payload.link ?? null,
    deep_link: payload.deep_link ?? null,
    campaign: asCampaign(payload.campaign),
    stats: asStats(payload.stats),
  };
}

export async function fetchReferralLeaderboard(
  period: ReferralPeriod = 'week',
  limit = 20
): Promise<ReferralLeaderboard> {
  const { data, error } = await supabase.rpc('get_referral_leaderboard', {
    p_period: period,
    p_limit: limit,
  });
  if (error) throw mapReferralError(error, 'referral.error.load');
  const payload = (data ?? {}) as Partial<ReferralLeaderboard>;
  return {
    enabled: payload.enabled ?? false,
    period: (payload.period as ReferralPeriod) ?? period,
    prize_coins: payload.prize_coins ?? 0,
    rows: Array.isArray(payload.rows)
      ? payload.rows.map((row) => ({ ...row, earned_minor: num(row?.earned_minor) }))
      : [],
    me: payload.me ? { ...payload.me, earned_minor: num(payload.me.earned_minor) } : null,
    total_participants: payload.total_participants ?? 0,
  };
}

/** Davet kodunu uygular. Aynı davet ikinci kez uygulanırsa sunucu mevcut durumu döndürür. */
export async function applyReferralCode(
  code: string,
  clickId: string | null,
  source: 'link' | 'deeplink' | 'code' | 'manual' | 'store'
): Promise<ReferralApplyResult> {
  const { data, error } = await supabase.rpc('apply_referral_code', {
    p_code: code.trim().toUpperCase(),
    p_click_id: clickId,
    p_source: source,
  });
  if (error) throw mapReferralError(error, 'referral.error.applyFailed');
  const payload = (data ?? {}) as Partial<ReferralApplyResult>;
  return {
    inviter_username: payload.inviter_username ?? null,
    flagged: payload.flagged ?? false,
    verified: payload.verified ?? false,
    already_applied: payload.already_applied ?? false,
    status: payload.status ?? 'REGISTRATION_PENDING',
    expires_at: payload.expires_at ?? null,
    campaign: asCampaign(payload.campaign),
  };
}

/** Website tıklaması yoksa uygulama ilk açılışta tıklamayı kendisi kaydedebilir. */
export async function recordReferralClick(
  code: string,
  visitorId: string,
  platform: string,
  userAgent: string | null
): Promise<{ token: string } | null> {
  const { data, error } = await supabase.rpc('record_referral_click', {
    p_code: code,
    p_visitor_id: visitorId,
    p_platform: platform,
    p_user_agent: userAgent,
    p_ip_hash: null,
  });
  if (error) {
    // Tıklama kaydı ikincil bir adımdır; hata davet akışını durdurmaz.
    return null;
  }
  const payload = data as { token?: string } | null;
  return payload?.token ? { token: payload.token } : null;
}

/**
 * Davet kodu paylaşım/kopyalama olayını kaydeder. Rapor tarafında "kod ne zaman,
 * nerede paylaşıldı" sorusunu besler; ikincil adımdır, hata kullanıcı akışını bozmaz.
 */
export async function recordReferralShare(
  code: string | null | undefined,
  channel: 'share' | 'copy_link' | 'copy_code',
  platform: string
): Promise<void> {
  if (!code) return;
  try {
    await supabase.rpc('record_referral_share', {
      p_code: code,
      p_channel: channel,
      p_platform: platform,
    });
  } catch {
    // paylaşım kaydı ikincil; sessizce yut
  }
}

export async function resolveReferralAttribution(
  token: string
): Promise<{ code: string; inviter_username: string | null } | null> {
  const { data, error } = await supabase.rpc('resolve_referral_attribution', { p_token: token });
  if (error) return null;
  const payload = data as { code?: string; inviter_username?: string | null } | null;
  if (!payload?.code) return null;
  return { code: payload.code, inviter_username: payload.inviter_username ?? null };
}

export interface ReferralUnlinkResult {
  invitee_id: string;
  unlinked: boolean;
  already: boolean;
  status: string;
  cancelled_rewards: number;
  kept_minor: number;
}

/** Davet edenin bir davetliyle bağlantısını kesmesi. Bekleyen ödüller iptal olur. */
export async function unlinkReferralInvitee(inviteeId: string): Promise<ReferralUnlinkResult> {
  const { data, error } = await supabase.rpc('referral_unlink_invitee', {
    p_invitee: inviteeId,
  });
  if (error) throw mapReferralError(error, 'referral.unlink.failed');
  const payload = (data ?? {}) as Partial<ReferralUnlinkResult>;
  return {
    invitee_id: payload.invitee_id ?? inviteeId,
    unlinked: payload.unlinked ?? true,
    already: payload.already ?? false,
    status: payload.status ?? 'REJECTED',
    cancelled_rewards: payload.cancelled_rewards ?? 0,
    kept_minor: num(payload.kept_minor),
  };
}

export async function fetchReferralPublicConfig(code?: string | null): Promise<ReferralPublicConfig> {
  const { data, error } = await supabase.rpc('get_referral_public_config', {
    p_code: code ?? null,
  });
  if (error) throw mapReferralError(error, 'referral.error.load');
  const payload = (data ?? {}) as Partial<ReferralPublicConfig>;
  return {
    campaign: asCampaign(payload.campaign),
    valid: payload.valid ?? false,
    inviter_username: payload.inviter_username ?? null,
    inviter_avatar_url: payload.inviter_avatar_url ?? null,
  };
}
