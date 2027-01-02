import type { PublicProfile } from '@/features/profile/types';

export const PENDING_CALL_PREFIX = 'pending-';

export function isPendingCallId(id: string): boolean {
  return id.startsWith(PENDING_CALL_PREFIX);
}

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

export type CallBillingStatus = 'not_started' | 'active' | 'settled' | 'unbilled';

/**
 * İstemcinin görüşmeyi bitirirken gönderebileceği nedenler. Sunucudaki
 * end_call/finalize_accepted_call yalnızca bunları kabul eder;
 * 'insufficient_balance' bakiye bitip dakika sınırında durdurulan görüşmede
 * kullanılır (dakika başı peşin ücretlendirme).
 */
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
  billingStatus: CallBillingStatus;
  billingStartedAt: string | null;
  billingLastVerifiedAt: string | null;
  billedSeconds: number;
  chargedCoins: number;
  callChargeId: string | null;
  /**
   * Bu görüşmede platform tarafından karşılanan dakika sayısı (hoş geldin
   * hakkı). 0 ise hak kullanılmadı; arayanın cüzdanından hiç coin düşmez.
   */
  welcomeMinutes: number;
}

/** Sunucu satırındaki durumlar; istemci bağlantı durumlarını ayrıca izler. */
export type CallPhase =
  | 'idle'
  | 'incoming'
  | 'outgoing'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'ended'
  | 'failed';

export interface CallHistoryEntry {
  call: CallRecord;
  peer: PublicProfile | null;
  direction: 'incoming' | 'outgoing';
}

export function isActiveCall(call: CallRecord): boolean {
  return call.status === 'ringing' || call.status === 'accepted';
}

export function isTerminalCall(call: CallRecord): boolean {
  return !isActiveCall(call);
}
