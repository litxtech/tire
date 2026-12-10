import { View } from 'react-native';
import { Badge } from '@/components/ui/Badge';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import type { EarningsStatus, KycStatus, WithdrawalStatus } from './types';

export const WITHDRAWAL_STATUS_KEYS: Record<WithdrawalStatus, TranslationKey> = {
  pending: 'earnings.wstatus.pending',
  under_review: 'earnings.wstatus.underReview',
  approved: 'earnings.wstatus.approved',
  processing: 'earnings.wstatus.processing',
  completed: 'earnings.wstatus.completed',
  rejected: 'earnings.wstatus.rejected',
  failed: 'earnings.wstatus.failed',
  cancelled: 'earnings.wstatus.cancelled',
};

const WITHDRAWAL_TONES: Record<
  WithdrawalStatus,
  'neutral' | 'accent' | 'success' | 'warning' | 'danger'
> = {
  pending: 'warning',
  under_review: 'warning',
  approved: 'accent',
  processing: 'accent',
  completed: 'success',
  rejected: 'danger',
  failed: 'danger',
  cancelled: 'neutral',
};

export function WithdrawalStatusBadge({ status }: { status: WithdrawalStatus }) {
  const { t } = useI18n();
  return <Badge label={t(WITHDRAWAL_STATUS_KEYS[status])} tone={WITHDRAWAL_TONES[status]} />;
}

export const KYC_STATUS_KEYS: Record<KycStatus, TranslationKey> = {
  required: 'earnings.kyc.status.required',
  pending: 'earnings.kyc.status.pending',
  verified: 'earnings.kyc.status.verified',
  rejected: 'earnings.kyc.status.rejected',
  resubmission_required: 'earnings.kyc.status.resubmission',
};

const KYC_TONES: Record<KycStatus, 'neutral' | 'success' | 'warning' | 'danger'> = {
  required: 'warning',
  pending: 'warning',
  verified: 'success',
  rejected: 'danger',
  resubmission_required: 'danger',
};

export function KycStatusBadge({ status }: { status: KycStatus }) {
  const { t } = useI18n();
  return <Badge label={t(KYC_STATUS_KEYS[status])} tone={KYC_TONES[status]} />;
}

export const EARNINGS_STATUS_KEYS: Record<EarningsStatus, TranslationKey> = {
  not_applicable: 'wallet.earningsStatus.notApplicable',
  pending_configuration: 'wallet.earningsStatus.pendingConfiguration',
  pending: 'wallet.earningsStatus.pending',
  available: 'wallet.earningsStatus.available',
  paid: 'wallet.earningsStatus.paid',
  reversed: 'wallet.earningsStatus.reversed',
};

export function EarningsStatusBadge({ status }: { status: EarningsStatus }) {
  const { t } = useI18n();
  const tone =
    status === 'available' || status === 'paid'
      ? 'success'
      : status === 'pending_configuration'
        ? 'warning'
        : status === 'reversed'
          ? 'danger'
          : 'neutral';
  return <Badge label={t(EARNINGS_STATUS_KEYS[status])} tone={tone} />;
}

export function Metric({
  label,
  value,
  color = colors.text,
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <AppText variant="small" color={colors.muted}>
        {label}
      </AppText>
      <AppText variant="heading" color={color}>
        {value}
      </AppText>
    </View>
  );
}

export function InfoRow({
  label,
  value,
  valueColor = colors.text,
}: {
  label: string;
  value: string;
  valueColor?: string;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md }}>
      <AppText variant="caption" color={colors.textSecondary} style={{ flexShrink: 1 }}>
        {label}
      </AppText>
      <AppText variant="caption" color={valueColor} style={{ flex: 1, textAlign: 'right' }}>
        {value}
      </AppText>
    </View>
  );
}

export function SectionTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="title">{title}</AppText>
      {subtitle ? (
        <AppText variant="caption" color={colors.textSecondary}>
          {subtitle}
        </AppText>
      ) : null}
    </View>
  );
}
