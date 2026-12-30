import { Text, type TextProps } from 'react-native';
import { useI18n } from '@/i18n';
import { numericIsolate } from './format';
import { colors, typography, type TypographyVariant } from './palette';

/**
 * Portal metni. Ortak AppText ile aynı sözleşme; tek farkı koyu portal paletini
 * okuması. Ayrı dosyada durur çünkü kabuk, sekmeler ve kit birbirine düşmeden
 * aynı yazı bileşenini paylaşmalı.
 */
export function AppText({
  variant = 'body',
  color = colors.text,
  style,
  ...rest
}: TextProps & { variant?: TypographyVariant; color?: string }) {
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

/**
 * Yalnız sayı, para veya oran gösteren etiket. İçeriği FSI … PDI ile iki yana
 * yalıtır; böylece Arapça/Felekçe gibi RTL akışların içinde "1.234,56" veya
 * "٢٠٪" parçaları komşu metnin yönüyle tersine dönmez. Kabuk, kart ve tablo
 * satırlarında ham AppText yerine bu bileşen kullanılır.
 */
export function NumText({
  value,
  variant = 'body',
  color = colors.text,
  style,
  ...rest
}: Omit<TextProps, 'children'> & {
  value: string | number;
  variant?: TypographyVariant;
  color?: string;
}) {
  return (
    <AppText variant={variant} color={color} style={style} {...rest}>
      {numericIsolate(value)}
    </AppText>
  );
}
