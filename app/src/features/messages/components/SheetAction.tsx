import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable } from 'react-native';
import { colors, radius, spacing } from '@/constants/theme';
import { AppText } from '@/components/ui/AppText';

interface SheetActionProps {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  tone?: 'default' | 'danger' | 'accent';
  onPress: () => void;
}

export function SheetAction({ icon, label, tone = 'default', onPress }: SheetActionProps) {
  const color = tone === 'danger' ? colors.danger : tone === 'accent' ? colors.accent : colors.text;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.sm,
        borderRadius: radius.md,
        backgroundColor: pressed ? colors.surface : 'transparent',
      })}
    >
      <Ionicons name={icon} size={20} color={color} />
      <AppText variant="body" color={color}>
        {label}
      </AppText>
    </Pressable>
  );
}
