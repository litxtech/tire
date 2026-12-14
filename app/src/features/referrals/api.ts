import type { TranslationKey } from '@/i18n';
import { DataError, toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import type {
  ReferralApplyResult,
  ReferralCampaign,
  ReferralDashboard,
  ReferralFilter,
  ReferralLeaderboard,
  ReferralPeriod,
  ReferralPublicConfig,
  ReferralSummary,
} from './types';

const RPC_ERROR_KEYS: Record<string, TranslationKey> = {
  invalid_invite_code: 'referral.error.invalidCode',
  invite_not_eligible: 'referral.error.notEligible',
  referral_campaign_inactive: 'referral.error.inactive',
  invite_apply_failed: 'referral.error.applyFailed',
  rate_limited: 'referral.error.rateLimited',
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

function asCampaign(value: unknown): ReferralCampaign | null {
  if (!value || typeof value !== 'object') return null;
  return value as ReferralCampaign;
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

  const payload = (data ?? {}) as Partial<ReferralDashboard> & { friends?: Partial<ReferralDashboard['friends']> };
  return {
    code: payload.code ?? null,
    link: payload.link ?? null,
    deep_link: payload.deep_link ?? null,
    campaign: asCampaign(payload.campaign),
    stats: {
      total_invited: payload.stats?.total_invited ?? 0,
      registered: payload.stats?.registered ?? 0,
      completed: payload.stats?.completed ?? 0,
      pending: payload.stats?.pending ?? 0,
      expired: payload.stats?.expired ?? 0,
      suspicious: payload.stats?.suspicious ?? 0,
      earned_coins: payload.stats?.earned_coins ?? 0,
      potential_coins: payload.stats?.potential_coins ?? 0,
    },
    friends: {
      rows: Array.isArray(payload.friends?.rows) ? payload.friends!.rows : [],
      total: payload.friends?.total ?? 0,
      limit: payload.friends?.limit ?? limit,
      offset: payload.friends?.offset ?? offset,
    },
    reward_history: Array.isArray(payload.reward_history) ? payload.reward_history : [],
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
    stats: {
      total_invited: payload.stats?.total_invited ?? 0,
      registered: payload.stats?.registered ?? 0,
      completed: payload.stats?.completed ?? 0,
      pending: payload.stats?.pending ?? 0,
      earned_coins: payload.stats?.earned_coins ?? 0,
      potential_coins: payload.stats?.potential_coins ?? 0,
    },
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
    rows: Array.isArray(payload.rows) ? payload.rows : [],
    me: payload.me ?? null,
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

export async function resolveReferralAttribution(
  token: string
): Promise<{ code: string; inviter_username: string | null } | null> {
  const { data, error } = await supabase.rpc('resolve_referral_attribution', { p_token: token });
  if (error) return null;
  const payload = data as { code?: string; inviter_username?: string | null } | null;
  if (!payload?.code) return null;
  return { code: payload.code, inviter_username: payload.inviter_username ?? null };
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
