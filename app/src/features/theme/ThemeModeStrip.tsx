import { Ionicons } from '@expo/vector-icons';
import {
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
  type ScrollViewInstance,
  type LayoutChangeEvent,
} from 'react-native';
import { useEffect, useRef, useState } from 'react';
import { AppText } from '@/components/ui/AppText';
import { THEME_PALETTES, colors, radius, spacing, type ThemeMode } from '@/constants/theme';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { THEME_MODES, ThemePreview, themeMeta } from './ThemePreview';

interface ThemeModeStripProps {
  /**
   * false: Ayarlar'daki kompakt şerit (kart + mini maket).
   * true: Görünüm ekranındaki ayrıntılı kartlar (tema açıklaması da gösterilir).
   */
  detailed?: boolean;
}

/**
 * Yan kaydırmalı tema seçici. Kart genişliği ScrollView'un kendi ölçüsünden
 * alınır, böylece kart çerçeveye tam oturur: kenardan taşan, yarısı kesik kart
 * olmaz. `pagingEnabled` ile her kaydırma bir tema ilerler.
 */
export function ThemeModeStrip({ detailed = false }: ThemeModeStripProps) {
  const { t } = useI18n();
  const { mode, setMode } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const scrollRef = useRef<ScrollViewInstance>(null);
  // Ölçüm gelene kadar tahmini genişlik kullanılır; yatay ScrollView'un
  // flexGrow varsayılanı dikey taşmalara yol açtığı için sıfırlanır.
  const [pageWidth, setPageWidth] = useState(Math.max(220, windowWidth - spacing.xl * 2));
  // Açılışta kullanılan tema ilk sayfada olsun; dokunuşlardan sonra sıra sabit
  // kalır ki seçilen kart parmağın altından kaymasın.
  const [orderedModes] = useState<ThemeMode[]>(() => [
    mode,
    ...THEME_MODES.filter((item) => item !== mode),
  ]);
  const [page, setPage] = useState(0);

  useEffect(() => {
    const index = orderedModes.indexOf(mode);
    if (index <= 0) return;
    scrollRef.current?.scrollTo({ x: index * pageWidth, animated: true });
  }, [mode, orderedModes, pageWidth]);

  function measurePage(event: LayoutChangeEvent) {
    const measured = event.nativeEvent.layout.width;
    if (measured > 0) setPageWidth(measured);
  }

  return (
    <View style={{ flexGrow: 0, gap: spacing.sm }} onLayout={measurePage}>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        // Programatik kaydırma da onScroll tetikler, noktalar her iki yolda güncellenir.
        onScroll={(event) =>
          setPage((prev) => {
            const next = Math.round(event.nativeEvent.contentOffset.x / Math.max(1, pageWidth));
            return prev === next ? prev : next;
          })
        }
        scrollEventThrottle={48}
      >
        {orderedModes.map((option) => {
          const meta = themeMeta(option);
          const active = mode === option;
          return (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityLabel={t(meta.titleKey)}
              accessibilityState={{ selected: active }}
              onPress={() => setMode(option)}
              style={({ pressed }) => ({
                width: pageWidth,
                borderRadius: radius.lg,
                borderWidth: active ? 2 : 1,
                borderColor: active ? colors.accent : colors.border,
                backgroundColor: colors.surface,
                padding: detailed ? spacing.md : spacing.sm + 2,
                gap: detailed ? spacing.md : spacing.sm,
                opacity: pressed ? 0.75 : 1,
              })}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                {detailed ? (
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: radius.full,
                      backgroundColor: active ? colors.accentSoft : colors.surfaceStrong,
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Ionicons
                      name={meta.icon}
                      size={18}
                      color={active ? colors.accent : colors.textSecondary}
                    />
                  </View>
                ) : (
                  <Ionicons
                    name={meta.icon}
                    size={15}
                    color={active ? colors.accent : colors.textSecondary}
                    style={{ flexShrink: 0 }}
                  />
                )}
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <AppText
                    variant={detailed ? 'heading' : 'body'}
                    numberOfLines={1}
                    style={{ fontWeight: '600' }}
                  >
                    {t(meta.titleKey)}
                  </AppText>
                  {detailed ? (
                    <AppText
                      variant="caption"
                      color={colors.textSecondary}
                      style={{ minHeight: 32 }}
                    >
                      {t(meta.hintKey)}
                    </AppText>
                  ) : null}
                </View>
                {active ? (
                  <View
                    style={{
                      width: detailed ? 24 : 20,
                      height: detailed ? 24 : 20,
                      borderRadius: radius.full,
                      backgroundColor: colors.accent,
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Ionicons name="checkmark" size={detailed ? 15 : 13} color={colors.onPrimary} />
                  </View>
                ) : null}
              </View>
              <ThemePreview palette={THEME_PALETTES[option]} compact={!detailed} />
              <AppText
                variant="caption"
                color={active ? colors.accent : colors.muted}
                numberOfLines={1}
                style={{ textAlign: 'center', fontWeight: active ? '600' : '400' }}
              >
                {active ? t('theme.active') : t('theme.apply')}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
      {/* Kart tam genişlikte olduğu için kalan temalar kenardan görünmez;
          noktalar hem sayfa konumunu hem kaydırma olduğunu söyler. */}
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 5 }}>
        {orderedModes.map((option, index) => {
          const current = index === Math.min(page, orderedModes.length - 1);
          return (
            <View
              key={option}
              style={{
                width: current ? 14 : 6,
                height: 6,
                borderRadius: radius.full,
                backgroundColor: current ? colors.accent : colors.borderStrong,
              }}
            />
          );
        })}
      </View>
    </View>
  );
}
