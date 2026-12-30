import { View } from 'react-native';
import { radius, spacing, type ThemeColors, type ThemeMode } from '@/constants/theme';
import type { TranslationKey } from '@/i18n';

/** Seçenek sırası hem Ayarlar şeridinde hem Görünüm ekranında aynı kalır. */
export const THEME_MODES: ThemeMode[] = ['light', 'dark', 'pink'];

export function themeMeta(mode: ThemeMode): {
  titleKey: TranslationKey;
  hintKey: TranslationKey;
  icon: 'moon' | 'rose' | 'sunny';
} {
  if (mode === 'dark') {
    return { titleKey: 'theme.dark', hintKey: 'theme.darkHint', icon: 'moon' };
  }
  if (mode === 'pink') {
    return { titleKey: 'theme.pink', hintKey: 'theme.pinkHint', icon: 'rose' };
  }
  return { titleKey: 'theme.light', hintKey: 'theme.lightHint', icon: 'sunny' };
}

/**
 * Temanın kendi paletiyle çizilen arayüz maketi. Tüm iç ölçüler yüzde: kart
 * daraldığında sabit piksellik çubuklar kutudan taşıyordu. Yüzde, maketin
 * kendisine (kart tarafından verilen kesin genişlik) çözümlendiği için
 * dar ekranlarda da çerçevenin içinde kalır.
 */
export function ThemePreview({
  palette,
  compact = false,
}: {
  palette: ThemeColors;
  compact?: boolean;
}) {
  return (
    <View
      style={{
        borderRadius: radius.md,
        backgroundColor: palette.background,
        borderWidth: 1,
        borderColor: palette.border,
        padding: compact ? spacing.sm : spacing.md,
        gap: compact ? 6 : spacing.sm,
        overflow: 'hidden',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: compact ? 6 : spacing.sm }}>
        <View
          style={{
            width: compact ? 22 : 30,
            height: compact ? 22 : 30,
            borderRadius: radius.full,
            backgroundColor: palette.accent,
            flexShrink: 0,
          }}
        />
        <View style={{ flex: 1, minWidth: 0, gap: compact ? 3 : 4 }}>
          <View
            style={{
              width: '68%',
              height: compact ? 5 : 7,
              borderRadius: 4,
              backgroundColor: palette.text,
            }}
          />
          <View
            style={{
              width: '44%',
              height: compact ? 4 : 6,
              borderRadius: 4,
              backgroundColor: palette.muted,
            }}
          />
        </View>
        <View
          style={{
            width: compact ? 28 : 46,
            height: compact ? 15 : 22,
            borderRadius: radius.full,
            backgroundColor: palette.accent,
            flexShrink: 0,
          }}
        />
      </View>
      <View style={{ gap: compact ? 4 : 6 }}>
        <View
          style={{
            width: '74%',
            borderRadius: radius.md,
            borderBottomLeftRadius: 4,
            backgroundColor: palette.surface,
            paddingHorizontal: compact ? 7 : 10,
            paddingVertical: compact ? 4 : 6,
          }}
        >
          <View
            style={{
              width: '86%',
              height: compact ? 4 : 6,
              borderRadius: 3,
              backgroundColor: palette.textSecondary,
            }}
          />
        </View>
        <View
          style={{
            width: '58%',
            alignSelf: 'flex-end',
            borderRadius: radius.md,
            borderBottomRightRadius: 4,
            backgroundColor: palette.accent,
            paddingHorizontal: compact ? 7 : 10,
            paddingVertical: compact ? 4 : 6,
          }}
        >
          <View
            style={{
              width: '78%',
              height: compact ? 4 : 6,
              borderRadius: 3,
              backgroundColor: palette.onPrimary,
            }}
          />
        </View>
      </View>
    </View>
  );
}
