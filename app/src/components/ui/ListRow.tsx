import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { AppText } from './AppText';

type IconName = ComponentProps<typeof Ionicons>['name'];

interface ListRowProps {
  title: string;
  subtitle?: string;
  icon: IconName;
  iconColor?: string;
  iconBackground?: string;
  right?: ReactNode;
  showChevron?: boolean;
  onPress?: () => void;
}

export function ListRow({
  title,
  subtitle,
  icon,
  iconColor = colors.text,
  iconBackground = colors.surfaceStrong,
  right,
  showChevron = false,
  onPress,
}: ListRowProps) {
  const { isRTL } = useI18n();
  const content = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md }}>
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: radius.sm,
          backgroundColor: iconBackground,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={18} color={iconColor} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="body" style={{ fontWeight: '500' }}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 1 }}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right}
      {showChevron ? (
        <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.muted} />
      ) : null}
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => (pressed ? { opacity: 0.7 } : null)}>
      {content}
    </Pressable>
  );
}
