import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { localized } from '../format';
import { REFERRAL_STEP_KEYS } from '../labels';
import type { ReferralStep, ReferralStepStatus } from '../types';

function stepIcon(status: ReferralStepStatus | undefined): {
  name: 'checkmark-circle' | 'time-outline' | 'pause-circle' | 'eye-outline';
  color: string;
} {
  switch (status) {
    case 'completed':
      return { name: 'checkmark-circle', color: colors.success };
    case 'held':
      return { name: 'pause-circle', color: colors.warning };
    case 'review':
      return { name: 'eye-outline', color: colors.accent };
    default:
      return { name: 'time-outline', color: colors.muted };
  }
}

/** Kampanya adımları; davet kartlarında ilerleme durumuyla birlikte gösterilir. */
export function ReferralSteps({ steps, compact = false }: { steps: ReferralStep[]; compact?: boolean }) {
  const { t, language } = useI18n();
  if (!steps.length) return null;

  return (
    <View style={{ gap: compact ? 6 : spacing.sm }}>
      {steps.map((step, index) => {
        const icon = stepIcon(step.status);
        const title = localized(step.title, language) || t(REFERRAL_STEP_KEYS[step.kind]);
        const description = localized(step.description, language);
        return (
          <View
            key={`${step.kind}-${step.position}`}
            style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}
          >
            <View
              style={{
                width: compact ? 22 : 26,
                height: compact ? 22 : 26,
                borderRadius: 13,
                backgroundColor: colors.surfaceStrong,
                alignItems: 'center',
                justifyContent: 'center',
                marginTop: 1,
              }}
            >
              <AppText variant="small" style={{ fontWeight: '700' }} color={colors.textSecondary}>
                {index + 1}
              </AppText>
            </View>
            <View style={{ flex: 1, gap: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <AppText
                  variant="caption"
                  style={{ flex: 1, fontWeight: '600' }}
                  numberOfLines={compact ? 1 : 2}
                >
                  {title}
                </AppText>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                  <Ionicons name="star" size={11} color={colors.coin} />
                  <AppText variant="small" color={colors.coin} style={{ fontWeight: '700' }}>
                    {t('referral.coins', { count: step.reward_coins })}
                  </AppText>
                </View>
              </View>
              {!compact && description ? (
                <AppText variant="small" color={colors.textSecondary}>
                  {description}
                </AppText>
              ) : null}
            </View>
            <Ionicons name={icon.name} size={compact ? 16 : 18} color={icon.color} />
          </View>
        );
      })}
    </View>
  );
}

export function ReferralProgressBar({ percent }: { percent: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <View
      style={{
        height: 6,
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
          backgroundColor: colors.accent,
        }}
      />
    </View>
  );
}
