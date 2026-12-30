import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { formatUsd } from '@/features/earnings/format';
import { useI18n } from '@/i18n';
import { localized } from '../format';
import { REFERRAL_STEP_ICONS, REFERRAL_STEP_KEYS } from '../labels';
import type { ReferralStep, ReferralStepStatus } from '../types';

function stepVisual(status: ReferralStepStatus | undefined): {
  icon: 'checkmark' | 'time-outline' | 'hourglass-outline' | 'close';
  color: string;
  background: string;
} {
  switch (status) {
    case 'completed':
      return { icon: 'checkmark', color: colors.onPrimary, background: colors.success };
    case 'held':
      return { icon: 'hourglass-outline', color: colors.warning, background: colors.warningSoft };
    case 'review':
      return { icon: 'time-outline', color: colors.accent, background: colors.accentSoft };
    case 'cancelled':
      return { icon: 'close', color: colors.danger, background: colors.dangerSoft };
    default:
      return { icon: 'time-outline', color: colors.muted, background: colors.surfaceStrong };
  }
}

/**
 * Kampanya görevleri: her görev tek satırda ikon, başlık, açıklama ve
 * dolar ödülüyle gösterilir. Onayda bekleyen ödülün bitiş zamanı yazılır;
 * iptal edilen görev soluk ve üstü çizili görünür.
 */
export function ReferralSteps({ steps, compact = false }: { steps: ReferralStep[]; compact?: boolean }) {
  const { t, language, locale, formatDate } = useI18n();
  if (!steps.length) return null;

  return (
    <View style={{ gap: compact ? spacing.xs : spacing.sm }}>
      {steps.map((step) => {
        const status = step.status;
        const visual = stepVisual(status);
        const cancelled = status === 'cancelled';
        const title = localized(step.title, language) || t(REFERRAL_STEP_KEYS[step.kind]);
        const description = localized(step.description, language);
        const stepIcon = REFERRAL_STEP_ICONS[step.kind];
        const iconSize = compact ? 28 : 36;
        return (
          <View
            key={`${step.kind}-${step.position}`}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              backgroundColor: status === 'held' ? colors.warningSoft : colors.surfaceStrong,
              borderRadius: radius.lg,
              paddingVertical: compact ? 7 : spacing.sm,
              paddingHorizontal: compact ? spacing.sm : spacing.md,
              opacity: cancelled ? 0.6 : 1,
            }}
          >
            <View
              style={{
                width: iconSize,
                height: iconSize,
                borderRadius: iconSize / 2,
                backgroundColor: status === 'completed' ? colors.successSoft : colors.surface,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons
                name={stepIcon}
                size={compact ? 14 : 17}
                color={status === 'completed' ? colors.success : cancelled ? colors.muted : colors.accent}
              />
              <View
                style={{
                  position: 'absolute',
                  right: -3,
                  bottom: -3,
                  width: 16,
                  height: 16,
                  borderRadius: 8,
                  backgroundColor: visual.background,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name={visual.icon} size={10} color={visual.color} />
              </View>
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <AppText
                variant="caption"
                style={{
                  fontWeight: '700',
                  textDecorationLine: cancelled ? 'line-through' : 'none',
                }}
                color={cancelled ? colors.muted : colors.text}
                numberOfLines={compact ? 1 : 2}
              >
                {title}
              </AppText>
              {!compact && description ? (
                <AppText variant="small" color={colors.textSecondary}>
                  {description}
                </AppText>
              ) : null}
              {status === 'held' && step.release_after ? (
                <AppText variant="small" color={colors.warning} style={{ fontWeight: '600' }}>
                  {t('referral.tasks.holdUntil', { date: formatDate(step.release_after) })}
                </AppText>
              ) : null}
              {cancelled ? (
                <AppText variant="small" color={colors.muted}>
                  {t('referral.stepStatus.cancelled')}
                </AppText>
              ) : null}
            </View>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                backgroundColor: cancelled ? colors.surface : colors.successSoft,
                borderRadius: radius.full,
                paddingHorizontal: spacing.sm,
                paddingVertical: 4,
              }}
            >
              <Ionicons
                name="cash-outline"
                size={12}
                color={cancelled ? colors.muted : colors.success}
              />
              <AppText
                variant="small"
                color={cancelled ? colors.muted : colors.success}
                style={{ fontWeight: '800' }}
              >
                {formatUsd(step.reward_minor ?? 0, locale)}
              </AppText>
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function ReferralProgressBar({
  percent,
  tone = colors.accent,
}: {
  percent: number;
  tone?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <View
      style={{
        height: 8,
        borderRadius: radius.full,
        backgroundColor: colors.surfaceStrong,
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          width: `${clamped}%`,
          height: '100%',
          borderRadius: radius.full,
          backgroundColor: clamped >= 100 ? colors.success : tone,
        }}
      />
    </View>
  );
}
