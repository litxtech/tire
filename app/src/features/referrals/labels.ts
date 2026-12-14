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
};

export const REFERRAL_FILTERS: readonly { key: ReferralFilter; label: TranslationKey }[] = [
  { key: 'all', label: 'referral.filter.all' },
  { key: 'invited', label: 'referral.filter.invited' },
  { key: 'registered', label: 'referral.filter.registered' },
  { key: 'in_progress', label: 'referral.filter.inProgress' },
  { key: 'completed', label: 'referral.filter.completed' },
  { key: 'expired', label: 'referral.filter.expired' },
  { key: 'rewarded', label: 'referral.filter.rewarded' },
];
