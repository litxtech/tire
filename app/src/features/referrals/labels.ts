import type { TranslationKey } from '@/i18n';
import type { ReferralFilter, ReferralStatus, ReferralStepKind } from './types';

export const REFERRAL_STATUS_KEYS: Record<ReferralStatus, TranslationKey> = {
  LINK_OPENED: 'referral.status.linkOpened',
  REGISTRATION_PENDING: 'referral.status.registrationPending',
  REGISTERED: 'referral.status.registered',
  CONTACT_VERIFIED: 'referral.status.contactVerified',
  PROFILE_COMPLETED: 'referral.status.profileCompleted',
  FIRST_CALL_PENDING: 'referral.status.firstCallPending',
  FIRST_CALL_COMPLETED: 'referral.status.firstCallCompleted',
  SPENDING_PENDING: 'referral.status.spendingPending',
  SPENDING_COMPLETED: 'referral.status.spendingCompleted',
  PURCHASE_COMPLETED: 'referral.status.purchaseCompleted',
  SALE_COMPLETED: 'referral.status.saleCompleted',
  FINAL_REVIEW: 'referral.status.finalReview',
  COMPLETED: 'referral.status.completed',
  REWARD_DISTRIBUTED: 'referral.status.rewardDistributed',
  EXPIRED: 'referral.status.expired',
  REJECTED: 'referral.status.rejected',
  SUSPICIOUS: 'referral.status.suspicious',
};

export const REFERRAL_STATUS_TONE: Record<
  ReferralStatus,
  'neutral' | 'success' | 'warning' | 'danger' | 'accent'
> = {
  LINK_OPENED: 'neutral',
  REGISTRATION_PENDING: 'neutral',
  REGISTERED: 'accent',
  CONTACT_VERIFIED: 'accent',
  PROFILE_COMPLETED: 'accent',
  FIRST_CALL_PENDING: 'neutral',
  FIRST_CALL_COMPLETED: 'accent',
  SPENDING_PENDING: 'neutral',
  SPENDING_COMPLETED: 'accent',
  PURCHASE_COMPLETED: 'accent',
  SALE_COMPLETED: 'accent',
  FINAL_REVIEW: 'warning',
  COMPLETED: 'success',
  REWARD_DISTRIBUTED: 'success',
  EXPIRED: 'neutral',
  REJECTED: 'danger',
  SUSPICIOUS: 'danger',
};

export const REFERRAL_STEP_KEYS: Record<ReferralStepKind, TranslationKey> = {
  registration: 'referral.step.registration',
  first_call: 'referral.step.firstCall',
  spending: 'referral.step.spending',
  final: 'referral.step.final',
  purchase: 'referral.step.purchase',
  sale: 'referral.step.sale',
};

/** Sunucudan açıklama gelmediğinde kullanılan yerel aşama açıklamaları. */
export const REFERRAL_STEP_DESCRIPTION_KEYS: Record<ReferralStepKind, TranslationKey> = {
  registration: 'referral.conditions.step.registration.desc',
  first_call: 'referral.conditions.step.firstCall.desc',
  spending: 'referral.conditions.step.spending.desc',
  final: 'referral.conditions.step.final.desc',
  purchase: 'referral.conditions.step.purchase.desc',
  sale: 'referral.conditions.step.sale.desc',
};

export const REFERRAL_STEP_ICONS: Record<
  ReferralStepKind,
  'person-add-outline' | 'videocam-outline' | 'cart-outline' | 'cash-outline' | 'gift-outline'
> = {
  registration: 'person-add-outline',
  first_call: 'videocam-outline',
  spending: 'cart-outline',
  final: 'gift-outline',
  purchase: 'cart-outline',
  sale: 'cash-outline',
};

export const REFERRAL_FILTERS: readonly { key: ReferralFilter; label: TranslationKey }[] = [
  { key: 'all', label: 'referral.filter.all' },
  { key: 'registered', label: 'referral.filter.registered' },
  { key: 'in_progress', label: 'referral.filter.inProgress' },
  { key: 'completed', label: 'referral.filter.completed' },
  { key: 'rewarded', label: 'referral.filter.rewarded' },
  { key: 'expired', label: 'referral.filter.expired' },
];

/** Panelde kapanmış (artık ilerlemeyen) davet durumları. */
export const CLOSED_INVITE_STATUSES: ReadonlySet<string> = new Set([
  'COMPLETED',
  'REWARD_DISTRIBUTED',
  'EXPIRED',
  'REJECTED',
]);
