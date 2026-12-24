import { env } from './env';
import { supabase } from './supabase';

export type CallStatus =
  | 'ringing'
  | 'accepted'
  | 'rejected'
  | 'cancelled'
  | 'timeout'
  | 'ended'
  | 'failed';

export type CallEndReason =
  | 'completed'
  | 'callee_rejected'
  | 'caller_cancelled'
  | 'timeout'
  | 'connection_lost'
  | 'failed'
  | 'blocked'
  | 'unavailable'
  | 'insufficient_balance';

/** Reasons the web client is allowed to send to end_call. */
export type ClientCallEndReason =
  | 'completed'
  | 'connection_lost'
  | 'failed'
  | 'insufficient_balance';

export interface CallRecord {
  id: string;
  roomName: string;
  callerId: string;
  calleeId: string;
  status: CallStatus;
  pricePerMinute: number;
  createdAt: string;
  answeredAt: string | null;
  endedAt: string | null;
  endReason: CallEndReason | null;
  durationSeconds: number | null;
  billingStatus: string;
  billingStartedAt: string | null;
  billingLastVerifiedAt: string | null;
  billedSeconds: number;
  chargedCoins: number;
}

export interface CallBilling {
  callId: string;
  billingStatus: string;
  billingStartedAt: string | null;
  elapsedSeconds: number;
  isCaller: boolean;
  pricePerMinute: number;
  balanceTotal: number | null;
  /** Real cumulative coins already charged for this call (server is the source of truth). */
  estimatedCharge: number;
  remainingSeconds: number | null;
  lowBalance: boolean;
  /** Minutes that have actually been paid for so far. */
  billedMinutes: number;
  /** False when the caller cannot afford the next minute. */
  nextMinutePayable: boolean;
  /** True when billing stopped because the balance was not enough for the next minute. */
  insufficient: boolean;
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
  billing_status: string;
  billing_started_at: string | null;
  billing_last_verified_at: string | null;
  billed_seconds: number;
  charged_coins: number;
}

const CALL_COLUMNS =
  'id, room_name, caller_id, callee_id, status, price_per_minute, created_at, answered_at, ended_at, end_reason, duration_seconds, billing_status, billing_started_at, billing_last_verified_at, billed_seconds, charged_coins';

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
  };
}

export function isActiveCall(call: CallRecord | null): boolean {
  return call?.status === 'ringing' || call?.status === 'accepted';
}

export function callErrorText(error: unknown): string {
  const message =
    error && typeof error === 'object' && 'message' in error
      ? String((error as { message?: unknown }).message ?? '')
      : error instanceof Error
        ? error.message
        : '';
  const lower = message.toLowerCase();
  if (lower.includes('insufficient_balance')) {
    return 'You need more coins to start this call. Top up first.';
  }
  if (lower.includes('callee_offline')) return 'This person is offline right now.';
  if (lower.includes('callee_busy')) return 'This person is already on another call.';
  if (lower.includes('caller_busy')) return 'You are already in a call.';
  if (lower.includes('callee_unavailable')) return 'This person is unavailable right now.';
  if (lower.includes('caller_unavailable')) return 'Your account cannot start calls right now.';
  if (lower.includes('blocked')) return 'You cannot call this person.';
  if (lower.includes('self_call')) return 'You cannot call yourself.';
  if (lower.includes('not_authenticated')) return 'Sign in again to make calls.';
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Network error. Check your connection and try again.';
  }
  return message || 'The call could not be completed. Please try again.';
}

async function rpcCall(name: string, params: Record<string, unknown>): Promise<CallRecord> {
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw new Error(callErrorText(error));
  const row = (Array.isArray(data) ? data[0] : data) as CallRow | null;
  if (!row) throw new Error('The call could not be completed. Please try again.');
  return mapCall(row);
}

export async function createCall(calleeId: string): Promise<CallRecord> {
  const call = await rpcCall('create_call', { p_callee_id: calleeId });
  // Ring the mobile app immediately instead of waiting for the cron fallback.
  void mediaRequest<{ ok: boolean }>('/push/call', {
    method: 'POST',
    body: JSON.stringify({ callId: call.id }),
  }).catch(() => undefined);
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
  reason: ClientCallEndReason = 'completed',
): Promise<CallRecord> {
  return rpcCall('end_call', { p_call_id: callId, p_reason: reason });
}

export function endCallLost(callId: string): Promise<CallRecord> {
  return rpcCall('end_call', { p_call_id: callId, p_reason: 'connection_lost' });
}

export async function fetchCall(callId: string): Promise<CallRecord | null> {
  const { data, error } = await supabase
    .from('calls')
    .select(CALL_COLUMNS)
    .eq('id', callId)
    .maybeSingle();
  if (error) throw new Error(callErrorText(error));
  return data ? mapCall(data as CallRow) : null;
}

export async function getActiveCall(): Promise<CallRecord | null> {
  const { data, error } = await supabase.rpc('get_active_call');
  if (error) throw new Error(callErrorText(error));
  const rows = (data ?? []) as CallRow[];
  return rows[0] ? mapCall(rows[0]) : null;
}

export async function closeStaleCalls(): Promise<void> {
  const { error } = await supabase.rpc('close_stale_calls');
  if (error) throw new Error(callErrorText(error));
}

async function mediaRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Sign in again to make calls.');

  const res = await fetch(`${env.mediaApiUrl}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${session.access_token}`,
      ...(init?.body ? { 'content-type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  if (!res.ok) {
    let message = 'Call service is unavailable right now.';
    try {
      const payload = (await res.json()) as { error?: string };
      if (payload?.error) message = callErrorText(payload.error);
    } catch {
      // Keep default.
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export interface LivekitToken {
  token: string;
  url: string;
  identity: string;
  room: string;
}

export function fetchLivekitToken(callId: string): Promise<LivekitToken> {
  return mediaRequest<LivekitToken>('/livekit/token', {
    method: 'POST',
    body: JSON.stringify({ callId }),
  });
}

export interface BillingHeartbeat {
  ok: boolean;
  startedAt: string | null;
  lastVerifiedAt: string | null;
  elapsedSeconds: number;
  billedMinutes: number;
  chargedCoins: number;
  pricePerMinute: number;
  balanceTotal: number | null;
  paidUntilSeconds: number;
  nextMinutePayable: boolean;
}

export function requestBillingHeartbeat(callId: string): Promise<BillingHeartbeat> {
  return mediaRequest<BillingHeartbeat>('/billing/heartbeat', {
    method: 'POST',
    body: JSON.stringify({ callId }),
  });
}

export async function fetchCallBilling(callId: string): Promise<CallBilling> {
  const { data, error } = await supabase.rpc('get_call_billing', { p_call_id: callId });
  if (error) throw new Error(callErrorText(error));
  const row = (Array.isArray(data) ? data[0] : data) as {
    call_id: string;
    billing_status: string;
    billing_started_at: string | null;
    elapsed_seconds: number;
    is_caller: boolean;
    price_per_minute: number;
    balance_total: number | null;
    estimated_charge: number;
    remaining_seconds: number | null;
    low_balance: boolean;
    billed_minutes: number | null;
    next_minute_payable: boolean | null;
    insufficient: boolean | null;
  } | null;
  if (!row) throw new Error('Call billing is unavailable.');
  return {
    callId: row.call_id,
    billingStatus: row.billing_status,
    billingStartedAt: row.billing_started_at,
    elapsedSeconds: row.elapsed_seconds,
    isCaller: row.is_caller,
    pricePerMinute: row.price_per_minute,
    balanceTotal: row.balance_total,
    estimatedCharge: row.estimated_charge,
    remainingSeconds: row.remaining_seconds,
    lowBalance: row.low_balance,
    billedMinutes: Number(row.billed_minutes ?? 0),
    nextMinutePayable: row.next_minute_payable !== false,
    insufficient: row.insufficient === true,
  };
}

export function closeLivekitRoom(callId: string): Promise<void> {
  return mediaRequest<void>('/livekit/close', {
    method: 'POST',
    body: JSON.stringify({ callId }),
  }).catch(() => undefined);
}
