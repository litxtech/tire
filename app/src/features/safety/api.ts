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
