import { toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';

export interface AccountState {
  status: 'active' | 'restricted' | 'suspended' | 'closed' | 'unknown';
  role: string;
  banned: boolean;
  hasProfile: boolean;
  /** Süreli banın bitişi (ISO); kalıcı ban veya sunucu desteklemiyorsa null. */
  suspendedUntil: string | null;
  /** Yöneticinin girdiği ban gerekçesi; yoksa null. */
  suspensionReason: string | null;
  /** Otomatik ban gerekçe kodu (call_pattern_auto_ban, device_auto_ban, signup_ip_block); yönetici gerekçesinde null. */
  suspensionCode: string | null;
}

export interface AccountSession {
  id: string;
  createdAt: string;
  updatedAt: string;
  refreshedAt: string;
  notAfter: string | null;
  userAgent: string | null;
  ip: string | null;
  tag: string | null;
}

interface AccountStateRow {
  status: string;
  role: string;
  banned: boolean;
  has_profile: boolean;
  /** Yeni sunucu sürümü döndürür; eski sürümde alan yoktur. */
  suspended_until?: string | null;
  suspension_reason?: string | null;
  /** Yeni sunucu sürümü döndürür; eski sürümde alan yoktur. */
  suspension_code?: string | null;
}

interface SessionRow {
  id: string;
  created_at: string;
  updated_at: string;
  refreshed_at: string;
  not_after: string | null;
  user_agent: string | null;
  ip: string | null;
  tag: string | null;
}

export async function fetchAccountState(): Promise<AccountState | null> {
  const { data, error } = await supabase.rpc('my_account_state');
  if (error) throw toDataError(error, 'errors.loadFailed');
  const row = ((data ?? []) as AccountStateRow[])[0];
  if (!row) return null;
  return {
    status: (row.status as AccountState['status']) ?? 'unknown',
    role: row.role,
    banned: Boolean(row.banned),
    hasProfile: Boolean(row.has_profile),
    suspendedUntil: row.suspended_until ?? null,
    suspensionReason: row.suspension_reason ?? null,
    suspensionCode: row.suspension_code ?? null,
  };
}

export async function listMySessions(): Promise<AccountSession[]> {
  const { data, error } = await supabase.rpc('list_my_sessions');
  if (error) throw toDataError(error, 'errors.loadFailed');
  return ((data ?? []) as SessionRow[]).map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    refreshedAt: row.refreshed_at,
    notAfter: row.not_after,
    userAgent: row.user_agent,
    ip: row.ip,
    tag: row.tag,
  }));
}

export async function revokeMySession(sessionId: string): Promise<void> {
  const { error } = await supabase.rpc('revoke_my_session', { p_session_id: sessionId });
  if (error) throw toDataError(error, 'errors.unknown');
}

export async function deleteMyAccount(): Promise<void> {
  const { error } = await supabase.rpc('delete_my_account');
  if (error) {
    if (error.message.includes('account_protected')) throw new Error('account_protected');
    if (error.message.includes('withdrawal_pending')) throw new Error('withdrawal_pending');
    throw toDataError(error, 'errors.unknown');
  }
}

export async function reauthenticate(email: string, password: string): Promise<boolean> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return !error;
}
