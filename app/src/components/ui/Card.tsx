import type { PropsWithChildren } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, spacing } from '@/constants/theme';

interface CardProps extends PropsWithChildren {
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

function baseStyle(): ViewStyle {
  return {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
  };
}

export function Card({ children, onPress, style }: CardProps) {
  if (!onPress) {
    return <View style={[baseStyle(), style]}>{children}</View>;
  }

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [baseStyle(), pressed && { opacity: 0.85 }, style]}
    >
      {children}
    </Pressable>
  );
}
