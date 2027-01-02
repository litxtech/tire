import type { ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';
import type { TranslationKey } from '@/i18n';
import type { CoinEntryType, CoinKind } from '@/features/coins/types';
import type { EarningsEntryType } from '@/features/earnings/types';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export const WALLET_TABS = [
  'overview',
  'packages',
  'earned',
  'spent',
  'withdraw',
  'documents',
  'history',
] as const;

export type WalletTab = (typeof WALLET_TABS)[number];

export const WALLET_TAB_LABEL_KEYS: Record<WalletTab, TranslationKey> = {
  overview: 'wallet.tab.overview',
  packages: 'wallet.tab.packages',
  earned: 'wallet.tab.earned',
  spent: 'wallet.tab.spent',
  withdraw: 'wallet.tab.withdraw',
  documents: 'wallet.tab.documents',
  history: 'wallet.tab.history',
};

export const WALLET_TAB_ICONS: Record<WalletTab, IconName> = {
  overview: 'grid-outline',
  packages: 'ellipse-outline',
  earned: 'trending-up-outline',
  spent: 'trending-down-outline',
  withdraw: 'cash-outline',
  documents: 'document-text-outline',
  history: 'time-outline',
};

export const COIN_ENTRY_LABEL_KEYS: Record<CoinEntryType, TranslationKey> = {
  purchase: 'wallet.entry.purchase',
  bonus: 'wallet.entry.bonus',
  call_spend: 'wallet.entry.callSpend',
  call_voice_spend: 'wallet.entry.callVoiceSpend',
  message_unlock_spend: 'wallet.entry.messageUnlockSpend',
  refund: 'wallet.entry.refund',
  admin_adjustment: 'wallet.entry.adminAdjustment',
  task_reward: 'wallet.entry.taskReward',
  frame_purchase: 'wallet.entry.framePurchase',
  gift_spend: 'wallet.entry.giftSpend',
  welcome_bonus: 'wallet.entry.welcomeBonus',
  avatar_bonus: 'wallet.entry.avatarBonus',
  private_photo_purchase: 'wallet.entry.privatePhotoPurchase',
  private_photo_sale: 'wallet.entry.privatePhotoSale',
};

export const EARNINGS_ENTRY_LABEL_KEYS: Record<EarningsEntryType, TranslationKey> = {
  call_earning: 'wallet.entry.callEarning',
  adjustment: 'wallet.entry.adjustment',
  reversal: 'wallet.entry.reversal',
  gift_earning: 'wallet.entry.giftEarning',
  welcome_bonus: 'wallet.entry.welcomeCallBonus',
};

export const EARNINGS_ENTRY_ICONS: Record<EarningsEntryType, IconName> = {
  call_earning: 'videocam-outline',
  adjustment: 'construct-outline',
  reversal: 'return-down-back-outline',
  gift_earning: 'gift-outline',
  welcome_bonus: 'sparkles-outline',
};

export const COIN_ENTRY_ICONS: Record<CoinEntryType, IconName> = {
  purchase: 'card-outline',
  bonus: 'gift-outline',
  call_spend: 'videocam-outline',
  call_voice_spend: 'mic-outline',
  message_unlock_spend: 'chatbubble-ellipses-outline',
  refund: 'return-down-back-outline',
  admin_adjustment: 'construct-outline',
  task_reward: 'trophy-outline',
  frame_purchase: 'aperture-outline',
  gift_spend: 'sparkles-outline',
  welcome_bonus: 'sparkles',
  avatar_bonus: 'camera-outline',
  private_photo_purchase: 'lock-closed-outline',
  private_photo_sale: 'pricetag-outline',
};

export const COIN_KIND_KEYS: Record<CoinKind, TranslationKey> = {
  purchased: 'wallet.kind.purchased',
  bonus: 'wallet.kind.bonus',
};

export const COIN_STATUS_KEYS: Record<'completed' | 'reversed', TranslationKey> = {
  completed: 'wallet.ledgerStatus.completed',
  reversed: 'wallet.ledgerStatus.reversed',
};

export const PACKAGE_NAME_KEYS: Record<string, TranslationKey> = {
  mini: 'wallet.package.mini',
  starter: 'wallet.package.starter',
  standard: 'wallet.package.standard',
  popular: 'wallet.package.popular',
  premium: 'wallet.package.premium',
  vip: 'wallet.package.vip',
};

export const FINANCE_NOTIFY_KEYS: Record<string, TranslationKey> = {
  earning_created: 'earnings.notify.earningCreated',
  earnings_available: 'earnings.notify.earningsAvailable',
  withdrawal_requested: 'earnings.notify.withdrawalRequested',
  withdrawal_review: 'earnings.notify.withdrawalReview',
  withdrawal_approved: 'earnings.notify.withdrawalApproved',
  withdrawal_processing: 'earnings.notify.withdrawalProcessing',
  withdrawal_completed: 'earnings.notify.withdrawalCompleted',
  withdrawal_failed: 'earnings.notify.withdrawalFailed',
  withdrawal_rejected: 'earnings.notify.withdrawalRejected',
  withdrawal_cancelled: 'earnings.notify.withdrawalCancelled',
  kyc_pending: 'earnings.notify.kycPending',
  kyc_verified: 'earnings.notify.kycVerified',
  kyc_rejected: 'earnings.notify.kycRejected',
  kyc_resubmission: 'earnings.notify.kycResubmission',
  wallet_document: 'earnings.notify.walletDocument',
};

export type HistoryFilter =
  | 'all'
  | 'purchase'
  | 'spend'
  | 'earning'
  | 'bonus'
  | 'withdrawal'
  | 'refund';

export const HISTORY_FILTERS: HistoryFilter[] = [
  'all',
  'purchase',
  'spend',
  'earning',
  'bonus',
  'withdrawal',
  'refund',
];

export const HISTORY_FILTER_KEYS: Record<HistoryFilter, TranslationKey> = {
  all: 'wallet.history.filter.all',
  purchase: 'wallet.history.filter.purchase',
  spend: 'wallet.history.filter.spend',
  earning: 'wallet.history.filter.earning',
  bonus: 'wallet.history.filter.bonus',
  withdrawal: 'wallet.history.filter.withdrawal',
  refund: 'wallet.history.filter.refund',
};

export function coinEntryFilter(entryType: CoinEntryType, delta: number): HistoryFilter {
  switch (entryType) {
    case 'purchase':
      return 'purchase';
    case 'call_spend':
    case 'call_voice_spend':
    case 'message_unlock_spend':
    case 'frame_purchase':
    case 'gift_spend':
    case 'admin_adjustment':
      return delta < 0 ? 'spend' : 'refund';
    case 'bonus':
    case 'task_reward':
    case 'welcome_bonus':
    case 'avatar_bonus':
      return 'bonus';
    case 'refund':
      return 'refund';
    case 'private_photo_purchase':
      return 'spend';
    case 'private_photo_sale':
      return 'bonus';
  }
}

export function shortRef(id: string | null | undefined): string {
  return id ? id.slice(0, 8).toUpperCase() : '—';
}
