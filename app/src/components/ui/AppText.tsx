import { memo } from 'react';
import { Text, type TextProps } from 'react-native';
import { colors, typography, type TypographyVariant } from '@/constants/theme';
import { useI18n } from '@/i18n';

interface AppTextProps extends TextProps {
  variant?: TypographyVariant;
  color?: string;
}

/**
 * Liste satırlarında ve kartlarda yoğun kullanılan metin ilkeli. Props aynı
 * kaldıkça (ör. üst bileşen başka bir sayaç için yeniden çizilse bile) yeniden
 * çizilmez; tema/dil değişimi bağlam veya ağaç yenilenmesiyle gelir.
 */
export const AppText = memo(function AppText({
  variant = 'body',
  color = colors.text,
  style,
  ...rest
}: AppTextProps) {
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
});
