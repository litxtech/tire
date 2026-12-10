import { Pressable } from 'react-native';
import { colors, spacing } from '@/constants/theme';
import { AppText } from './AppText';

interface TextButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}

export function TextButton({ label, onPress, disabled }: TextButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      hitSlop={8}
      disabled={disabled}
      onPress={onPress}
      style={{ paddingVertical: spacing.sm, opacity: disabled ? 0.5 : 1 }}
    >
      <AppText variant="caption" color={colors.accent} style={{ fontWeight: '600' }}>
        {label}
      </AppText>
    </Pressable>
  );
}
