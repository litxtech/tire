import type { TranslationKey } from '@/i18n';
import { toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import { mapPublicProfile } from '@/features/profile/api';
import type {
  BlockedUser,
  PublicProfile,
  ReportReason,
  ReportStatus,
  UserReport,
} from '@/features/profile/types';
import type { ReportEvidenceContext } from './reportEvidence';

async function requireUserId(): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw toDataError(new Error('auth session missing'), 'errors.sessionRequired');
  return user.id;
}

export async function listBlockedUsers(): Promise<BlockedUser[]> {
  const userId = await requireUserId();
  const { data, error } = await supabase
    .from('blocks')
    .select('blocked_id, created_at')
    .eq('blocker_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw toDataError(error, 'errors.loadFailed');

  const rows = (data ?? []) as { blocked_id: string; created_at: string }[];
  if (rows.length === 0) return [];

  const ids = rows.map((row) => row.blocked_id);
  const { data: profiles, error: profilesError } = await supabase
    .from('profiles')
    .select('id, public_id, username, first_name, last_name, bio, avatar_url, country_code, price_per_minute, created_at')
    .in('id', ids);
  if (profilesError) throw toDataError(profilesError, 'errors.loadFailed');

  const byId = new Map<string, PublicProfile>(
    ((profiles ?? []) as Parameters<typeof mapPublicProfile>[0][]).map((row) => {
      const profile = mapPublicProfile(row);
      return [profile.id, profile];
    })
  );

  return rows.map((row) => ({
    blockedId: row.blocked_id,
    createdAt: row.created_at,
    profile: byId.get(row.blocked_id) ?? null,
  }));
}

export async function isBlocked(targetId: string): Promise<boolean> {
  const userId = await requireUserId();
  const { data, error } = await supabase
    .from('blocks')
    .select('blocked_id')
    .eq('blocker_id', userId)
    .eq('blocked_id', targetId)
    .maybeSingle();
  if (error) throw toDataError(error, 'errors.loadFailed');
  return Boolean(data);
}

export async function blockUser(targetId: string): Promise<void> {
  const userId = await requireUserId();
  if (userId === targetId) throw toDataError(new Error('self'), 'safety.selfError');
  const { error } = await supabase
    .from('blocks')
    .insert({ blocker_id: userId, blocked_id: targetId });
  if (error && error.code !== '23505') throw toDataError(error, 'errors.unknown');
}

export async function unblockUser(targetId: string): Promise<void> {
  const userId = await requireUserId();
  const { error } = await supabase
    .from('blocks')
    .delete()
    .eq('blocker_id', userId)
    .eq('blocked_id', targetId);
  if (error) throw toDataError(error, 'errors.unknown');
}

export async function createReport(
  targetId: string,
  reason: ReportReason,
  details: string
): Promise<void> {
  const userId = await requireUserId();
  if (userId === targetId) throw toDataError(new Error('self'), 'safety.selfError');
  const { error } = await supabase.from('reports').insert({
    reporter_id: userId,
    reported_user_id: targetId,
    reason,
    details: details.trim() || null,
  });
  if (error) throw toDataError(error, 'errors.unknown');
}

export type ReportSubmissionStatus = 'received' | 'open' | 'duplicate';

interface RpcIssue {
  code?: string | null;
  message?: string | null;
}

/**
 * Sunucudaki yeni anlık görüntü RPC'si henüz kurulmadıysa (migration
 * uygulanmadan önce eski veritabanı) PostgREST PGRST202/42883 döner. Bu
 * durumda istemci eski çalışan yola düşer, şikayet kaybolmaz.
 */
function isMissingFunction(error: RpcIssue | null | undefined): boolean {
  if (!error) return false;
  const code = error.code ?? '';
  if (code === 'PGRST202' || code === '42883') return true;
  return /could not find the function|function .* does not exist/i.test(error.message ?? '');
}

function rpcStatus(data: unknown): ReportSubmissionStatus {
  const status = (data as { status?: string } | null)?.status;
  if (status === 'duplicate') return 'duplicate';
  if (status === 'open') return 'open';
  return 'received';
}

/** Delil varsa `p_context` gönderilir; yoksa parametre hiç eklenmez. */
function withContext(
  context: ReportEvidenceContext | null | undefined
): { p_context?: ReportEvidenceContext } {
  if (!context || Object.keys(context).length === 0) return {};
  return { p_context: context };
}

/**
 * Profil şikayeti. Sunucu profilin ve delillerin anlık görüntüsünü şikayete
 * yazar; eski veritabanında doğrudan `reports` kaydına düşer.
 */
export async function reportUser(
  targetId: string,
  reason: ReportReason,
  details: string,
  context?: ReportEvidenceContext | null
): Promise<ReportSubmissionStatus> {
  const userId = await requireUserId();
  if (userId === targetId) throw toDataError(new Error('self'), 'safety.selfError');
  const trimmed = details.trim() || null;
  const { data, error } = await supabase.rpc('report_user', {
    p_user_id: targetId,
    p_reason: reason,
    p_details: trimmed,
    ...withContext(context),
  });
  if (error) {
    if (isMissingFunction(error)) {
      await createReport(targetId, reason, details);
      return 'received';
    }
    if (error.code === '23505') return 'duplicate';
    throw toDataError(error, 'errors.unknown');
  }
  return rpcStatus(data);
}

/** Sohbet (DM) mesajı şikayeti; mesaj sonradan silinse de anlık görüntüsü kalır. */
export async function reportMessage(
  targetId: string,
  messageId: string,
  reason: ReportReason,
  details: string,
  context?: ReportEvidenceContext | null
): Promise<ReportSubmissionStatus> {
  const userId = await requireUserId();
  if (userId === targetId) throw toDataError(new Error('self'), 'safety.selfError');
  const { data, error } = await supabase.rpc('report_message', {
    p_message_id: messageId,
    p_reason: reason,
    p_details: details.trim() || null,
    ...withContext(context),
  });
  if (error) {
    if (isMissingFunction(error)) {
      await createReport(targetId, reason, details);
      return 'received';
    }
    if (error.code === '23505') return 'duplicate';
    throw toDataError(error, 'errors.unknown');
  }
  return rpcStatus(data);
}

/** Topluluk odası mesajı şikayeti (`group_report_message`). */
export async function reportRoomMessage(
  targetId: string,
  messageId: string,
  reason: string,
  details: string,
  context?: ReportEvidenceContext | null
): Promise<ReportSubmissionStatus> {
  const userId = await requireUserId();
  if (userId === targetId) throw toDataError(new Error('self'), 'safety.selfError');
  const base = {
    p_message_id: messageId,
    p_reason: reason,
    p_details: details.trim() || null,
  };
  let { data, error } = await supabase.rpc('group_report_message', {
    ...base,
    ...withContext(context),
  });
  if (error && isMissingFunction(error)) {
    // Eski imza `p_context` almıyor: üç argümanlı çağrıyla tekrar dene.
    ({ data, error } = await supabase.rpc('group_report_message', base));
  }
  if (error) {
    if (error.code === '23505') return 'duplicate';
    throw toDataError(error, 'errors.unknown');
  }
  return rpcStatus(data);
}

/** Canlı yayın şikayeti; yayın kapanmış olsa da kayıt ve anlık görüntü alınır. */
export async function reportLiveStream(
  targetId: string,
  liveId: string,
  reason: ReportReason,
  details: string,
  context?: ReportEvidenceContext | null
): Promise<ReportSubmissionStatus> {
  const userId = await requireUserId();
  if (userId === targetId) throw toDataError(new Error('self'), 'safety.selfError');
  const { data, error } = await supabase.rpc('report_live_stream', {
    p_live_id: liveId,
    p_reason: reason,
    p_details: details.trim() || null,
    ...withContext(context),
  });
  if (error) {
    if (isMissingFunction(error)) {
      await createReport(targetId, reason, details);
      return 'received';
    }
    if (error.code === '23505') return 'duplicate';
    throw toDataError(error, 'errors.unknown');
  }
  return rpcStatus(data);
}

export async function listMyReports(): Promise<UserReport[]> {
  const userId = await requireUserId();
  const { data, error } = await supabase
    .from('reports')
    .select('id, reported_user_id, reason, details, status, created_at')
    .eq('reporter_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw toDataError(error, 'errors.loadFailed');

  const rows = (data ?? []) as {
    id: string;
    reported_user_id: string;
    reason: ReportReason;
    details: string | null;
    status: ReportStatus;
    created_at: string;
  }[];
  if (rows.length === 0) return [];

  const ids = Array.from(new Set(rows.map((row) => row.reported_user_id)));
  const { data: profiles, error: profilesError } = await supabase
    .from('profiles')
    .select('id, public_id, username, first_name, last_name, bio, avatar_url, country_code, price_per_minute, created_at')
    .in('id', ids);
  if (profilesError) throw toDataError(profilesError, 'errors.loadFailed');

  const byId = new Map<string, PublicProfile>(
    ((profiles ?? []) as Parameters<typeof mapPublicProfile>[0][]).map((row) => {
      const profile = mapPublicProfile(row);
      return [profile.id, profile];
    })
  );

  return rows.map((row) => ({
    id: row.id,
    reportedUserId: row.reported_user_id,
    reason: row.reason,
    details: row.details,
    status: row.status,
    createdAt: row.created_at,
    profile: byId.get(row.reported_user_id) ?? null,
  }));
}

export const REPORT_REASON_KEYS: { value: ReportReason; labelKey: TranslationKey }[] = [
  { value: 'harassment', labelKey: 'safety.reason.harassment' },
  { value: 'fake_account', labelKey: 'safety.reason.fake' },
  { value: 'minor_suspicion', labelKey: 'safety.reason.minor' },
  { value: 'child_safety', labelKey: 'safety.reason.childSafety' },
  { value: 'non_consensual', labelKey: 'safety.reason.nonConsensual' },
  { value: 'threats', labelKey: 'safety.reason.threats' },
  { value: 'inappropriate_behavior', labelKey: 'safety.reason.inappropriate' },
  { value: 'fraud', labelKey: 'safety.reason.fraud' },
  { value: 'spam', labelKey: 'safety.reason.spam' },
  { value: 'other', labelKey: 'safety.reason.other' },
];

export function reasonLabelKey(reason: ReportReason): TranslationKey {
  if (reason === 'child_safety') return 'safety.reason.childSafety';
  if (reason === 'non_consensual') return 'safety.reason.nonConsensual';
  if (reason === 'threats') return 'safety.reason.threats';
  return REPORT_REASON_KEYS.find((entry) => entry.value === reason)?.labelKey ?? 'safety.reason.other';
}
