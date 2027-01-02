export type CoinEntryType =
  | 'purchase'
  | 'bonus'
  | 'call_spend'
  | 'call_voice_spend'
  | 'message_unlock_spend'
  | 'refund'
  | 'admin_adjustment'
  | 'task_reward'
  | 'frame_purchase'
  | 'gift_spend'
  | 'welcome_bonus'
  | 'avatar_bonus'
  | 'private_photo_purchase'
  | 'private_photo_sale';
export type CoinKind = 'purchased' | 'bonus';
export type CoinLedgerStatus = 'completed' | 'reversed';

export interface CoinWallet {
  userId: string;
  purchasedCoins: number;
  bonusCoins: number;
  spentCoins: number;
  totalCoins: number;
  updatedAt: string;
}

export interface PrivatePhotoBreakdown {
  priceCoins: number;
  /** İçerik sahibinin payı (%60). */
  sellerCoins: number;
  /** Platformun payı (%40). */
  commissionCoins: number;
  role: 'buyer' | 'seller';
}

export interface CoinTransaction {
  id: string;
  entryType: CoinEntryType;
  coinKind: CoinKind;
  delta: number;
  balanceBefore: number;
  balanceAfter: number;
  status: CoinLedgerStatus;
  paymentId: string | null;
  callChargeId: string | null;
  taskEarnRewardId: string | null;
  /** Özel fotoğraf işlemiyse ilgili fotoğraf ve %60/%40 pay dökümü. */
  privatePhoto: PrivatePhotoBreakdown | null;
  /** Kazanç görevi ödülüyse görevin görünen başlığı. */
  taskTitle: string | null;
  createdAt: string;
}

export interface CoinWalletRow {
  user_id: string;
  purchased_coins: number;
  bonus_coins: number;
  spent_coins: number;
  total_coins: number;
  updated_at: string;
}

export interface CoinLedgerRow {
  id: string;
  entry_type: CoinEntryType;
  coin_kind: CoinKind;
  delta: number;
  balance_before: number;
  balance_after: number;
  status: CoinLedgerStatus;
  payment_id: string | null;
  call_charge_id: string | null;
  task_earn_reward_id: string | null;
  private_photo_id: string | null;
  created_at: string;
}

export function mapCoinWallet(row: CoinWalletRow): CoinWallet {
  return {
    userId: row.user_id,
    purchasedCoins: row.purchased_coins,
    bonusCoins: row.bonus_coins,
    spentCoins: row.spent_coins,
    totalCoins: row.total_coins,
    updatedAt: row.updated_at,
  };
}

export function mapCoinTransaction(row: CoinLedgerRow): CoinTransaction {
  return {
    id: row.id,
    entryType: row.entry_type,
    coinKind: row.coin_kind,
    delta: row.delta,
    balanceBefore: row.balance_before,
    balanceAfter: row.balance_after,
    status: row.status,
    paymentId: row.payment_id,
    callChargeId: row.call_charge_id,
    taskEarnRewardId: row.task_earn_reward_id,
    privatePhoto: null,
    taskTitle: null,
    createdAt: row.created_at,
  };
}
