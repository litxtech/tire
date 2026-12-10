import { Text, type TextProps } from 'react-native';
import { colors, typography, type TypographyVariant } from '@/constants/theme';
import { useI18n } from '@/i18n';

interface AppTextProps extends TextProps {
  variant?: TypographyVariant;
  color?: string;
}

export function AppText({ variant = 'body', color = colors.text, style, ...rest }: AppTextProps) {
  const { isRTL } = useI18n();
  return (
    <Text
      style={[
        typography[variant],
        { color },
        isRTL ? { textAlign: 'right', writingDirection: 'rtl' } : null,
        style,
      ]}
      {...rest}
    />
  );
}
