import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import { colors, radius, spacing } from '@/constants/theme';
import { AppText } from './AppText';

type NoticeTone = 'error' | 'success' | 'info';

interface NoticeProps {
  tone: NoticeTone;
  message: string;
}

function toneConfig(tone: NoticeTone): {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  background: string;
} {
  switch (tone) {
    case 'error':
      return { icon: 'alert-circle', color: colors.danger, background: colors.dangerSoft };
    case 'success':
      return { icon: 'checkmark-circle', color: colors.success, background: colors.successSoft };
    case 'info':
      return { icon: 'information-circle', color: colors.accent, background: colors.accentSoft };
  }
}

export function Notice({ tone, message }: NoticeProps) {
  const config = toneConfig(tone);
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
