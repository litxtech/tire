import type { PublicProfile } from '@/features/profile/types';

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
