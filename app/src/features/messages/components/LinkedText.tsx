import * as Clipboard from 'expo-clipboard';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { colors, typography, type TypographyVariant } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { splitMentionParts } from '@/features/mentions/core';
import { linkCopyValue, splitMessageSegments, type MessageLink } from '../links';
import { openMessageLink, openMessageLinkExternally } from '../openMessageLink';
import { BottomSheet } from './BottomSheet';
import { SheetAction } from './SheetAction';

interface LinkedTextProps {
  body: string;
  variant?: TypographyVariant;
  /** Düz metin rengi (balon zeminine göre çağıran taraf verir). */
  color: string;
  /** Bağlantı rengi; verilmezse balonun okunabilirlik sınırına göre seçilir. */
  linkColor?: string;
  /** @kullanici etiketlerini kalın/vurgulu çiz (grup sohbeti ve yorumlar). */
  highlightMentions?: boolean;
  /** Etiket rengi; verilmezse `linkColor` / vurgu rengi kullanılır. */
  mentionColor?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  onOpenLink?: (link: MessageLink) => void;
  /**
   * Bağlantıya uzun basınca çağrılır. Verilmezse kopyala / aç menüsü
   * bileşenin kendisi tarafından açılır.
   */
  onLongPressLink?: (link: MessageLink) => void;
}

type RenderPart =
  | { kind: 'text'; text: string }
  | { kind: 'mention'; text: string }
  | { kind: 'link'; text: string; link: MessageLink };

/**
 * Mesaj/yorum metnindeki bağlantıları tıklanabilir, @etiketlerini vurgulu çizen
 * `Text`. Ne bağlantı ne de etiket içermeyen metinler eskisi gibi düz `AppText`
 * ile çizilir; böylece sohbet listesindeki binlerce balon için gereksiz
 * ayrıştırma ve iç içe `Text` maliyeti doğmaz.
 *
 * Bağlantıya uzun basmak, kısa dokunuşta açılan sayfadan bağımsız olarak
 * "Bağlantıyı kopyala" / "Bağlantıyı aç" / "Tarayıcıda aç" içeren küçük bir
 * menü açar. Böylece kullanıcı sohbet balonunun tamamına uzun basmadan da
 * adresi panoya alabilir.
 */
export const LinkedText = memo(function LinkedText({
  body,
  variant = 'body',
  color,
  linkColor,
  highlightMentions = false,
  mentionColor,
  style,
  numberOfLines,
  onOpenLink,
  onLongPressLink,
}: LinkedTextProps) {
  const { t, isRTL } = useI18n();
  const [menuLink, setMenuLink] = useState<MessageLink | null>(null);
  const [copied, setCopied] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    },
    []
  );

  const parts = useMemo<RenderPart[]>(() => {
    const result: RenderPart[] = [];
    for (const segment of splitMessageSegments(body)) {
      if (segment.link) {
        result.push({ kind: 'link', text: segment.text, link: segment.link });
      } else if (highlightMentions) {
        for (const part of splitMentionParts(segment.text)) {
          result.push(
            part.mention
              ? { kind: 'mention', text: part.text }
              : { kind: 'text', text: part.text }
          );
        }
      } else if (segment.text) {
        result.push({ kind: 'text', text: segment.text });
      }
    }
    return result;
  }, [body, highlightMentions]);

  const hasLinks = parts.some((part) => part.kind === 'link');
  const hasMentions = parts.some((part) => part.kind === 'mention');

  if (!hasLinks && !hasMentions) {
    return (
      <AppText variant={variant} color={color} style={style} numberOfLines={numberOfLines}>
        {body}
      </AppText>
    );
  }

  function closeMenu() {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    setMenuLink(null);
    setCopied(false);
  }

  function copyLink(link: MessageLink) {
    void Clipboard.setStringAsync(linkCopyValue(link));
    setCopied(true);
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null;
      setMenuLink(null);
      setCopied(false);
    }, 700);
  }

  function openLinkMenu(link: MessageLink) {
    if (onLongPressLink) {
      onLongPressLink(link);
      return;
    }
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    setCopied(false);
    setMenuLink(link);
  }

  const accent = linkColor ?? colors.accent;
  const mentionInk = mentionColor ?? linkColor ?? colors.accent;
  const menuTitle = menuLink
    ? menuLink.kind === 'email'
      ? linkCopyValue(menuLink)
      : menuLink.host || menuLink.raw
    : undefined;

  return (
    <>
      <Text
        style={[
          typography[variant],
          { color },
          isRTL ? { textAlign: 'right', writingDirection: 'rtl' as const } : null,
          style,
        ]}
        numberOfLines={numberOfLines}
      >
        {parts.map((part, index) => {
          if (part.kind === 'text') {
            return <Text key={`t-${index}`}>{part.text}</Text>;
          }
          if (part.kind === 'mention') {
            return (
              <Text key={`m-${index}`} style={{ color: mentionInk, fontWeight: '700' }}>
                {part.text}
              </Text>
            );
          }
          const link = part.link;
          return (
            <Text
              key={`l-${index}`}
              suppressHighlighting
              accessibilityRole="link"
              accessibilityLabel={`${t('messages.openLink')}: ${link.host}`}
              accessibilityHint={t('messages.linkInAppHint')}
              onPress={() => (onOpenLink ?? openMessageLink)(link)}
              onLongPress={() => openLinkMenu(link)}
              style={{ color: accent, textDecorationLine: 'underline' }}
            >
              {part.text}
            </Text>
          );
        })}
      </Text>
      {menuLink ? (
        <BottomSheet
          visible
          title={menuTitle}
          onClose={closeMenu}
          keyboardAware={false}
        >
          <SheetAction
            icon={copied ? 'checkmark-outline' : 'copy-outline'}
            label={copied ? t('messages.copied') : t('messages.copyLink')}
            onPress={() => copyLink(menuLink)}
          />
          <SheetAction
            icon="open-outline"
            label={t('messages.openLink')}
            onPress={() => {
              const target = menuLink;
              closeMenu();
              openMessageLink(target);
            }}
          />
          {menuLink.kind === 'web' ? (
            <SheetAction
              icon="globe-outline"
              label={t('messages.openInBrowser')}
              onPress={() => {
                const target = menuLink;
                closeMenu();
                openMessageLinkExternally(target);
              }}
            />
          ) : null}
        </BottomSheet>
      ) : null}
    </>
  );
});
