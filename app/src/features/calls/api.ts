import { trackAction } from '@/features/activity/tracker';
import { mapPublicProfile } from '@/features/profile/api';
import type { PublicProfile } from '@/features/profile/types';
import type { TranslationKey } from '@/i18n';
import { mediaApiFetch } from '@/services/apiClient';
import { DataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import type {
  CallBillingStatus,
  CallEndReason,
  CallHistoryEntry,
  CallRecord,
  CallStatus,
  ClientCallEndReason,
} from './types';

const CALL_COLUMNS =
  'id, room_name, caller_id, callee_id, status, price_per_minute, created_at, answered_at, ended_at, end_reason, duration_seconds, billing_status, billing_started_at, billing_last_verified_at, billed_seconds, charged_coins, call_charge_id';

/** Görüşme içi sesle yazma mikrofonunu açmanın görüşme başına ücreti. */
export const CALL_VOICE_UNLOCK_COINS = 10;

export interface CallVoiceUnlockResult {
  unlocked: boolean;
  alreadyUnlocked: boolean;
  coins: number;
  unlockId: string | null;
  balanceTotal: number | null;
}

interface CallVoiceUnlockRow {
  unlocked?: unknown;
  already_unlocked?: unknown;
  coins?: unknown;
  unlock_id?: unknown;
  balance_total?: unknown;
}

export interface CallRow {
  id: string;
  room_name: string;
  caller_id: string;
  callee_id: string;
  status: CallStatus;
  price_per_minute: number;
  created_at: string;
  answered_at: string | null;
  ended_at: string | null;
  end_reason: CallEndReason | null;
  duration_seconds: number | null;
  billing_status: CallBillingStatus;
  billing_started_at: string | null;
  billing_last_verified_at: string | null;
  billed_seconds: number;
  charged_coins: number;
  call_charge_id: string | null;
}

export function mapCall(row: CallRow): CallRecord {
  return {
    id: row.id,
    roomName: row.room_name,
    callerId: row.caller_id,
    calleeId: row.callee_id,
    status: row.status,
    pricePerMinute: row.price_per_minute,
    createdAt: row.created_at,
    answeredAt: row.answered_at,
    endedAt: row.ended_at,
    endReason: row.end_reason,
    durationSeconds: row.duration_seconds,
    billingStatus: row.billing_status,
    billingStartedAt: row.billing_started_at,
    billingLastVerifiedAt: row.billing_last_verified_at,
    billedSeconds: row.billed_seconds,
    chargedCoins: row.charged_coins,
    callChargeId: row.call_charge_id,
  };
}

const RPC_ERROR_KEYS: { needle: string; key: TranslationKey }[] = [
  { needle: 'insufficient_balance', key: 'calls.error.insufficientBalance' },
  { needle: 'callee_offline', key: 'calls.error.offline' },
  { needle: 'callee_busy', key: 'calls.error.busy' },
  { needle: 'caller_busy', key: 'calls.error.youBusy' },
  { needle: 'callee_unavailable', key: 'calls.error.unavailable' },
  { needle: 'caller_unavailable', key: 'calls.error.accountUnavailable' },
  { needle: 'blocked', key: 'calls.error.blocked' },
  { needle: 'rate_limited', key: 'calls.error.rateLimited' },
  { needle: 'self_call', key: 'calls.error.self' },
  { needle: 'not_authenticated', key: 'errors.sessionRequired' },
  { needle: 'invalid_call', key: 'calls.error.invalid' },
  { needle: 'invalid_reason', key: 'calls.error.invalid' },
  { needle: 'forbidden', key: 'calls.error.invalid' },
];

export function callErrorMessage(error: unknown): TranslationKey {
  if (error instanceof DataError) return error.messageKey;
  const message =
    error && typeof error === 'object' && 'message' in error
      ? String((error as { message?: unknown }).message ?? '')
      : error instanceof Error
        ? error.message
        : '';
  const lower = message.toLowerCase();
  if (/network request failed|failed to fetch|networkerror/.test(lower)) {
    return 'errors.network';
  }
  const match = RPC_ERROR_KEYS.find(({ needle }) => lower.includes(needle));
  return match?.key ?? 'calls.error.failed';
}

function toCallError(error: unknown): DataError {
  if (error instanceof DataError) return error;
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : undefined;
  return new DataError(callErrorMessage(error), code, error);
}

async function requireUserId(): Promise<string> {
  // Yerel oturum okuması: getUser her çağrıda ağ doğrulaması yapar ve çağrı
  // geçmişi açılışını geciktirir. Yetki sunucuda RLS/RPC içinde denetlenir.
  const {
    data: { session },
    error: authError,
  } = await supabase.auth.getSession();
  if (authError || !session?.user) throw new DataError('errors.sessionRequired');
  return session.user.id;
}

async function rpcCall(name: string, params: Record<string, unknown>): Promise<CallRecord> {
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw toCallError(error);
  const row = (Array.isArray(data) ? data[0] : data) as CallRow | null;
  if (!row) throw new DataError('calls.error.failed');
  return mapCall(row);
}

/**
 * Kuyruktaki gelen-arama push'unu çağrı halkası bitmeden hemen gönderir.
 * Worker'a ulaşamazsa 2 dakikalık cron yedeği devreye girer. Dönüş değeri,
 * arananın cihazına bildirim gerçekten kuyruğa girebildi mi sorusunu yanıtlar.
 */
export function dispatchCallPush(callId: string): Promise<boolean> {
  return mediaApiFetch<{ ok: boolean; notified?: boolean }>('/push/call', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ callId }),
  })
    .then((result) => Boolean(result?.notified))
    .catch(() => false);
}

export async function createCall(calleeId: string): Promise<CallRecord> {
  const call = await rpcCall('create_call', { p_callee_id: calleeId });
  trackAction('call_started');
  return call;
}

export function respondCall(callId: string, accept: boolean): Promise<CallRecord> {
  return rpcCall('respond_call', { p_call_id: callId, p_accept: accept });
}

export function cancelCall(callId: string): Promise<CallRecord> {
  return rpcCall('cancel_call', { p_call_id: callId });
}

export function timeoutCall(callId: string): Promise<CallRecord> {
  return rpcCall('timeout_call', { p_call_id: callId });
}

export function endCall(
  callId: string,
  reason: ClientCallEndReason = 'completed'
): Promise<CallRecord> {
  return rpcCall('end_call', { p_call_id: callId, p_reason: reason });
}

/**
 * Görüşme mikrofon kilidini açar; ilk açılışta 10 coin sunucuda düşülür,
 * aynı görüşmede tekrar açmak ücretsizdir. Fiyat ve bakiye denetimi RPC'de.
 */
export async function unlockCallVoice(callId: string): Promise<CallVoiceUnlockResult> {
  const { data, error } = await supabase.rpc('unlock_call_voice', { p_call_id: callId });
  if (error) {
    const message = String(error.message ?? '').toLowerCase();
    if (message.includes('call_not_active')) {
      throw new DataError('calls.voiceCallInactive', error.code, error);
    }
    throw toCallError(error);
  }
  const row = (Array.isArray(data) ? data[0] : data) as CallVoiceUnlockRow | null;
  if (!row || row.unlocked !== true) throw new DataError('calls.voiceUnlockFailed');
  return {
    unlocked: true,
    alreadyUnlocked: row.already_unlocked === true,
    coins: typeof row.coins === 'number' ? row.coins : Number(row.coins ?? CALL_VOICE_UNLOCK_COINS),
    unlockId: typeof row.unlock_id === 'string' ? row.unlock_id : null,
    balanceTotal:
      typeof row.balance_total === 'number'
        ? row.balance_total
        : row.balance_total == null
          ? null
          : Number(row.balance_total),
  };
}

export async function getActiveCall(): Promise<CallRecord | null> {
  const { data, error } = await supabase.rpc('get_active_call');
  if (error) throw toCallError(error);
  const rows = (data ?? []) as CallRow[];
  return rows[0] ? mapCall(rows[0]) : null;
}

export async function closeStaleCalls(): Promise<void> {
  const { error } = await supabase.rpc('close_stale_calls');
  if (error) throw toCallError(error);
}

export async function fetchCall(callId: string): Promise<CallRecord | null> {
  const { data, error } = await supabase
    .from('calls')
    .select(CALL_COLUMNS)
    .eq('id', callId)
    .maybeSingle();
  if (error) throw toCallError(error);
  return data ? mapCall(data as CallRow) : null;
}

export async function fetchCallHistory(limit = 30, offset = 0): Promise<CallHistoryEntry[]> {
  const userId = await requireUserId();
  const { data, error } = await supabase.rpc('get_call_history', {
    p_limit: limit,
    p_offset: offset,
  });

  if (error) throw toCallError(error);
  const calls = ((data ?? []) as CallRow[]).map(mapCall);
  if (calls.length === 0) return [];

  const peerIds = Array.from(
    new Set(calls.map((call) => (call.callerId === userId ? call.calleeId : call.callerId)))
  );

  const { data: profileRows, error: profileError } = await supabase
    .from('profiles')
    .select('id, public_id, username, first_name, last_name, bio, avatar_url, country_code, price_per_minute, created_at')
    .in('id', peerIds);
  if (profileError) throw toCallError(profileError);

  const profiles = new Map<string, PublicProfile>(
    ((profileRows ?? []) as Parameters<typeof mapPublicProfile>[0][]).map((row) => {
      const profile = mapPublicProfile(row);
      return [profile.id, profile];
    })
  );

  return calls.map((call) => {
    const peerId = call.callerId === userId ? call.calleeId : call.callerId;
    return {
      call,
      peer: profiles.get(peerId) ?? null,
      direction: call.callerId === userId ? 'outgoing' : 'incoming',
    };
  });
}

export async function hideCallsFromHistory(callIds: string[]): Promise<void> {
  if (callIds.length === 0) return;
  const { error } = await supabase.rpc('hide_calls_from_history', {
    p_call_ids: callIds,
  });
  if (error) throw toCallError(error);
}

export interface CallBilling {
  callId: string;
  billingStatus: CallBillingStatus;
  billingStartedAt: string | null;
  elapsedSeconds: number;
  isCaller: boolean;
  pricePerMinute: number;
  balanceTotal: number | null;
  balancePurchased: number | null;
  balanceBonus: number | null;
  /** Görüşme boyunca GERÇKTEN düşülen coin toplamı (dakika başı peşin). */
  estimatedCharge: number;
  /** Ödemesi yapılmış dakikanın bitişi + bakiyenin karşılayacağı dakikalar. */
  remainingSeconds: number | null;
  lowBalance: boolean;
  /** Şu ana kadar ücretlendirilen tam dakika sayısı. */
  billedMinutes: number;
  /** Sıradaki dakikanın bedeli bakiyeden düşülebiliyor mu? */
  nextMinutePayable: boolean;
  /** true ise görüşme dakika sınırında durmalı ve coin mağazası açılmalı. */
  insufficient: boolean;
}

interface CallBillingRow {
  call_id: string;
  billing_status: CallBillingStatus;
  billing_started_at: string | null;
  elapsed_seconds: number;
  is_caller: boolean;
  price_per_minute: number;
  balance_total: number | null;
  balance_purchased: number | null;
  balance_bonus: number | null;
  estimated_charge: number;
  remaining_seconds: number | null;
  low_balance: boolean;
  billed_minutes: number | null;
  next_minute_payable: boolean | null;
  insufficient: boolean | null;
}

function toCount(value: number | null | undefined): number {
  return typeof value === 'number' ? value : Number(value ?? 0);
}

export async function fetchCallBilling(callId: string): Promise<CallBilling> {
  const { data, error } = await supabase.rpc('get_call_billing', { p_call_id: callId });
  if (error) throw toCallError(error);
  const row = (Array.isArray(data) ? data[0] : data) as CallBillingRow | null;
  if (!row) throw new DataError('calls.error.failed');
  return {
    callId: row.call_id,
    billingStatus: row.billing_status,
    billingStartedAt: row.billing_started_at,
    elapsedSeconds: row.elapsed_seconds,
    isCaller: row.is_caller,
    pricePerMinute: row.price_per_minute,
    balanceTotal: row.balance_total,
    balancePurchased: row.balance_purchased,
    balanceBonus: row.balance_bonus,
    estimatedCharge: toCount(row.estimated_charge),
    remainingSeconds: row.remaining_seconds,
    lowBalance: row.low_balance,
    billedMinutes: toCount(row.billed_minutes),
    nextMinutePayable: row.next_minute_payable !== false,
    insufficient: row.insufficient === true,
  };
}

/**
 * Faturalama kalp atışı yalnızca Worker, LiveKit'te iki katılımcıyı doğruladıktan
 * sonra sunucuya yazılır ve vadisi gelen dakikanın bedelini peşin düşer.
 */
export interface BillingHeartbeat {
  ok: boolean;
  startedAt: string | null;
  lastVerifiedAt: string | null;
  elapsedSeconds: number;
  billedMinutes: number;
  chargedCoins: number;
  pricePerMinute: number | null;
  balanceTotal: number | null;
  paidUntilSeconds: number;
  nextMinutePayable: boolean;
}

export function requestBillingHeartbeat(callId: string): Promise<BillingHeartbeat> {
  return mediaApiFetch<BillingHeartbeat>('/billing/heartbeat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ callId }),
  });
}

/** Görüşme bittikten sonra LiveKit odasını sunucu tarafında kapatmayı dener. */
export async function closeLivekitRoom(callId: string): Promise<void> {
  try {
    await mediaApiFetch<{ closed: boolean }>('/livekit/close', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ callId }),
    });
  } catch {
    // Oda zaten boşsa/`LiveKit` erişilemezse kapanış en iyi çabadır; çağrı kaydı çoktan sonlanmıştır.
  }
}
