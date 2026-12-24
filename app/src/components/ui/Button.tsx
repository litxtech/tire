import { ActivityIndicator, Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius, spacing } from '@/constants/theme';
import { AppText } from './AppText';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  labelColor?: string;
  /**
   * Tam yuvarlak (pill) buton: 50 px yükseklik, 25 px yarıçap. Profil gibi
   * aksiyon serilerinde FriendButton'ın kendi pil ölçüsüyle birebir aynıdır.
   */
  pill?: boolean;
}

function containerFor(variant: ButtonVariant): ViewStyle {
  switch (variant) {
    case 'primary':
      return { backgroundColor: colors.primary };
    case 'secondary':
      return { backgroundColor: colors.surfaceStrong };
    case 'ghost':
      return { backgroundColor: 'transparent' };
    case 'danger':
      return { backgroundColor: colors.dangerSoft };
  }
}

function labelColorFor(variant: ButtonVariant): string {
  switch (variant) {
    case 'primary':
      return colors.onPrimary;
    case 'secondary':
      return colors.text;
    case 'ghost':
      return colors.accent;
    case 'danger':
      return colors.danger;
  }
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  style,
  labelColor,
  pill = false,
}: ButtonProps) {
  const inactive = disabled || loading;
  const tint = labelColor ?? labelColorFor(variant);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive }}
      onPress={inactive ? undefined : onPress}
      style={({ pressed }) => [
        {
          height: pill ? 50 : 48,
          // pill: yarıçap = yükseklik / 2, böylece köşeler tam yuvarlak kalır.
          borderRadius: pill ? 25 : radius.md,
          paddingHorizontal: spacing.xl,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: spacing.sm,
        },
        containerFor(variant),
        pressed && !inactive ? { opacity: 0.85 } : null,
        inactive ? { opacity: 0.5 } : null,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={tint} />
      ) : (
        <AppText variant="heading" color={tint}>
          {label}
        </AppText>
      )}
    </Pressable>
  );
}
