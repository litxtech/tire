/**
 * SIX7 çekirdek veri modelleri.
 * FAZ 2'de Supabase şeması oluşturulunca bu tipler tablo şemasıyla eşlenecek.
 */

export type UserRole = 'user' | 'admin' | 'superadmin';

export interface Profile {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  countryCode: string | null;
  bio: string | null;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface Country {
  code: string;
  name: string;
  flagEmoji: string | null;
  isActive: boolean;
}

export interface Wallet {
  id: string;
  userId: string;
  coinBalance: number;
  updatedAt: string;
}

export type CoinTransactionType =
  | 'purchase'
  | 'gift'
  | 'call_spend'
  | 'call_earn'
  | 'refund'
  | 'admin_adjustment';

export interface CoinTransaction {
  id: string;
  walletId: string;
  amount: number;
  type: CoinTransactionType;
  note: string | null;
  createdAt: string;
}

export type CallStatus = 'pending' | 'active' | 'ended' | 'missed' | 'cancelled';

export interface CallSession {
  id: string;
  callerId: string;
  calleeId: string;
  roomName: string;
  status: CallStatus;
  startedAt: string | null;
  endedAt: string | null;
  durationSeconds: number | null;
  coinCost: number | null;
}
