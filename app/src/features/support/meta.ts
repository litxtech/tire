import { Ionicons } from '@expo/vector-icons';
import type { SupportCategory, SupportStatus } from './api';
import type { TranslationKey } from '@/i18n';

export const SUPPORT_CATEGORY_META: Record<
  SupportCategory,
  { icon: keyof typeof Ionicons.glyphMap; label: TranslationKey }
> = {
  account: { icon: 'person-circle-outline', label: 'help.category.account' },
  payment: { icon: 'card-outline', label: 'help.category.payment' },
  withdrawal: { icon: 'cash-outline', label: 'help.category.withdrawal' },
  kyc: { icon: 'id-card-outline', label: 'help.category.kyc' },
  technical: { icon: 'construct-outline', label: 'help.category.technical' },
  abuse: { icon: 'shield-outline', label: 'help.category.abuse' },
  other: { icon: 'ellipsis-horizontal-circle-outline', label: 'help.category.other' },
};

export const SUPPORT_CATEGORY_ORDER: SupportCategory[] = [
  'account',
  'technical',
  'payment',
  'withdrawal',
  'kyc',
  'abuse',
  'other',
];

export const SUPPORT_STATUS_META: Record<
  SupportStatus,
  { label: TranslationKey; tone: 'neutral' | 'accent' | 'success' | 'warning' | 'danger' }
> = {
  open: { label: 'help.status.open', tone: 'accent' },
  in_progress: { label: 'help.status.in_progress', tone: 'warning' },
  waiting_user: { label: 'help.status.waiting_user', tone: 'warning' },
  resolved: { label: 'help.status.resolved', tone: 'success' },
  closed: { label: 'help.status.closed', tone: 'neutral' },
};
