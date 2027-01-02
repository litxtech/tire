import { DataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';

export interface CallReturnCaller {
  userId: string;
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  callCount: number;
  firstCallAt: string;
  lastCallAt: string;
}

export interface CallReturnCardData {
  featureEnabled: boolean;
  eligible: boolean;
  hidden: boolean;
  asOf: string;
  callers: CallReturnCaller[];
}

export interface CallReturnCardSettings {
  featureEnabled: boolean;
  eligible: boolean;
  available: boolean;
  hidden: boolean;
}

export interface CallReturnSendResult {
  sent: number;
  skipped: number;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function asNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function parseSettings(value: unknown): CallReturnCardSettings {
  const raw = asRecord(value);
  return {
    featureEnabled: raw.feature_enabled === true,
    eligible: raw.eligible === true,
    available: raw.available === true,
    hidden: raw.hidden === true,
  };
}

function parseCaller(value: unknown): CallReturnCaller | null {
  const raw = asRecord(value);
  const userId = asString(raw.user_id);
  if (!userId) return null;
  const lastCallAt = asString(raw.last_call_at) ?? asString(raw.first_call_at);
  if (!lastCallAt) return null;
  return {
    userId,
    username: asString(raw.username),
    firstName: asString(raw.first_name),
    lastName: asString(raw.last_name),
    avatarUrl: asString(raw.avatar_url),
    callCount: Math.max(1, Math.round(asNumber(raw.call_count, 1))),
    firstCallAt: asString(raw.first_call_at) ?? lastCallAt,
    lastCallAt,
  };
}

function parseCard(value: unknown): CallReturnCardData {
  const raw = asRecord(value);
  const callers = Array.isArray(raw.callers)
    ? raw.callers
        .map(parseCaller)
        .filter((item): item is CallReturnCaller => item !== null)
    : [];
  return {
    featureEnabled: raw.feature_enabled === true,
    eligible: raw.eligible === true,
    hidden: raw.hidden === true,
    asOf: asString(raw.as_of) ?? new Date().toISOString(),
    callers,
  };
}

function toReturnCardError(error: unknown, fallback: 'errors.loadFailed' | 'errors.saveFailed'): DataError {
  if (error instanceof DataError) return error;
  const message =
    error && typeof error === 'object' && 'message' in error
      ? String((error as { message?: unknown }).message ?? '')
      : error instanceof Error
        ? error.message
        : '';
  const lower = message.toLowerCase();
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : undefined;
  if (/network request failed|failed to fetch|networkerror|timed out|abort|offline/.test(lower)) {
    return new DataError('errors.network', code, error);
  }
  if (lower.includes('not_authenticated') || lower.includes('jwt')) {
    return new DataError('errors.sessionRequired', code, error);
  }
  if (lower.includes('not_eligible') || lower.includes('account_not_active')) {
    return new DataError('errors.sessionRequired', code, error);
  }
  return new DataError(fallback, code, error);
}

/** Yayıncının Ayarlar'daki kart tercihi ve özelliğin açık olup olmadığı. */
export async function fetchCallReturnCardSettings(): Promise<CallReturnCardSettings> {
  const { data, error } = await supabase.rpc('get_call_return_card_settings');
  if (error) throw toReturnCardError(error, 'errors.loadFailed');
  return parseSettings(data);
}

/** Uygulamaya dönüşte gösterilecek cevapsız arayan listesi. */
export async function fetchCallReturnCard(): Promise<CallReturnCardData> {
  const { data, error } = await supabase.rpc('get_call_return_card');
  if (error) throw toReturnCardError(error, 'errors.loadFailed');
  return parseCard(data);
}

/** Kart gösterildi işaretlenir; sunucu aynı aramaları ikinci kez göstermez. */
export async function ackCallReturnCard(asOf: string | null): Promise<void> {
  const { error } = await supabase.rpc('ack_call_return_card', { p_as_of: asOf });
  if (error) throw toReturnCardError(error, 'errors.saveFailed');
}

/** Kartı Ayarlar'dan kalıcı olarak gizler / yeniden gösterir. */
export async function setCallReturnCardHidden(hidden: boolean): Promise<CallReturnCardSettings> {
  const { data, error } = await supabase.rpc('set_call_return_card_hidden', {
    p_hidden: hidden,
  });
  if (error) throw toReturnCardError(error, 'errors.saveFailed');
  return parseSettings(data);
}

/** Seçilen arayanlara "geri döndü" bildirimi gönderir. */
export async function sendCallReturnNotifications(
  callerIds: string[]
): Promise<CallReturnSendResult> {
  const { data, error } = await supabase.rpc('send_call_return_notifications', {
    p_caller_ids: callerIds,
  });
  if (error) throw toReturnCardError(error, 'errors.saveFailed');
  const raw = asRecord(data);
  return {
    sent: Math.max(0, asNumber(raw.sent)),
    skipped: Math.max(0, asNumber(raw.skipped)),
  };
}
