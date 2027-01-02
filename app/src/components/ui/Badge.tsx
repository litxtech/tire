import { memo } from 'react';
import { View } from 'react-native';
import { colors, radius, spacing } from '@/constants/theme';
import { AppText } from './AppText';

type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
}

function toneStyleFor(tone: BadgeTone): { background: string; text: string } {
  switch (tone) {
    case 'neutral':
      return { background: colors.surfaceStrong, text: colors.textSecondary };
    case 'accent':
      return { background: colors.accentSoft, text: colors.accent };
    case 'success':
      return { background: colors.successSoft, text: colors.success };
    case 'warning':
      return { background: colors.warningSoft, text: colors.warning };
    case 'danger':
      return { background: colors.dangerSoft, text: colors.danger };
  }
}

export const Badge = memo(function Badge({ label, tone = 'neutral' }: BadgeProps) {
  const toneStyle = toneStyleFor(tone);
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        backgroundColor: toneStyle.background,
        borderRadius: radius.full,
        paddingHorizontal: spacing.sm,
        paddingVertical: 2,
      }}
    >
      <AppText variant="small" color={toneStyle.text}>
        {label}
      </AppText>
    </View>
  );
});
