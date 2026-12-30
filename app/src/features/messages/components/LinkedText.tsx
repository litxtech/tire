import { memo, useMemo } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { colors, typography, type TypographyVariant } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { splitMessageSegments, type MessageLink } from '../links';
import { openMessageLink } from '../openMessageLink';

interface LinkedTextProps {
  body: string;
  variant?: TypographyVariant;
  /** Düz metin rengi (balon zeminine göre çağıran taraf verir). */
  color: string;
  /** Bağlantı rengi; verilmezse balonun okunabilirlik sınırına göre seçilir. */
  linkColor?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  onOpenLink?: (link: MessageLink) => void;
}

/**
 * Mesaj metnindeki bağlantıları tıklanabilir çizen `Text`.
 *
 * Adres içermeyen mesajlar eskisi gibi düz `AppText` ile çizilir; böylece
 * sohbet listesindeki binlerce balon için gereksiz ayrıştırma ve iç içe
 * `Text` maliyeti doğmaz.
 */
export const LinkedText = memo(function LinkedText({
  body,
  variant = 'body',
  color,
  linkColor,
  style,
  numberOfLines,
  onOpenLink,
}: LinkedTextProps) {
  const { t, isRTL } = useI18n();
  const segments = useMemo(() => splitMessageSegments(body), [body]);
  const links = segments.filter((segment) => segment.link !== null);

  if (!links.length) {
    return (
      <AppText variant={variant} color={color} style={style} numberOfLines={numberOfLines}>
        {body}
      </AppText>
    );
  }

  const accent = linkColor ?? colors.accent;
  return (
    <Text
      style={[
        typography[variant],
        { color },
        isRTL ? { textAlign: 'right', writingDirection: 'rtl' as const } : null,
        style,
      ]}
      numberOfLines={numberOfLines}
    >
      {segments.map((segment, index) => {
        if (!segment.link) return <Text key={`t-${index}`}>{segment.text}</Text>;
        const link = segment.link;
        return (
          <Text
            key={`l-${index}`}
            suppressHighlighting
            accessibilityRole="link"
            accessibilityLabel={`${t('messages.openLink')}: ${link.host}`}
            accessibilityHint={t('messages.linkInAppHint')}
            onPress={() => (onOpenLink ?? openMessageLink)(link)}
            style={{ color: accent, textDecorationLine: 'underline' }}
          >
            {segment.text}
          </Text>
        );
      })}
    </Text>
  );
});
