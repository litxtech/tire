import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import { colors, radius, spacing } from '@/constants/theme';
import { AppText } from './AppText';

type NoticeTone = 'error' | 'success' | 'info';

interface NoticeProps {
  tone: NoticeTone;
  message: string;
}

const TONES: Record<NoticeTone, { icon: keyof typeof Ionicons.glyphMap; color: string; background: string }> = {
  error: { icon: 'alert-circle', color: colors.danger, background: colors.dangerSoft },
  success: { icon: 'checkmark-circle', color: colors.success, background: colors.successSoft },
  info: { icon: 'information-circle', color: colors.accent, background: colors.accentSoft },
};

export function Notice({ tone, message }: NoticeProps) {
  const config = TONES[tone];
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: spacing.sm,
        backgroundColor: config.background,
        borderRadius: radius.md,
        padding: spacing.md,
      }}
    >
      <Ionicons name={config.icon} size={18} color={config.color} style={{ marginTop: 1 }} />
      <AppText variant="caption" color={config.color} style={{ flex: 1 }}>
        {message}
      </AppText>
    </View>
  );
}
