import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, View, type ViewStyle } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { useI18n } from '@/i18n';
import { colors, radius } from '@/constants/theme';
import { resolveBannerMotion, withAlpha, type BannerMotion } from './animations';
import { noteAnnouncementEvent, useAnnouncementBanner, useAnnouncementPresentation } from './store';
import { stripChipTokens } from './tokens';
import { announcementHref } from './targets';
import { useReducedMotion } from './useReducedMotion';

/**
 * Keşfet ekranındaki duyuru şeridi (master plan 1. bölüm): ülke filtre şeridinin
 * HEMEN üstünde, 52 px yüksekliğinde (48–54 aralığında), tek satır.
 *
 * Üç söz:
 *  1) Yöneticinin seçtiği hazır stil GERÇEK banner'a uygulanır — paneldeki
 *     simülasyon ile burada gözüken aynı resolveBannerMotion çıktısıdır.
 *  2) Hareket yalnız opacity/transform üzerinedir (useNativeDriver:true); kare
 *     başına gradyan rengi hesaplanmaz. Sürekli pahalı iş yok.
 *  3) "Hareketi azalt" açıksa şerit durağanlaşır: döngü ve otomatik geçiş durur,
 *     içerik yine okunur.
 */

const STRIP_HEIGHT = 52;

/**
 * Şeridin başındaki rozet (FAZ 6). Yönetici Ionicons adı serbest yazabildiği için
 * ad gerçekten pakette var mı diye bakılır; yoksa hiçbir şey çizilmez — bozuk bir
 * ad şeridi kırmaktansa simgesiz kalmayı yeğleriz.
 */
export function AnnouncementStripIcon({ name, color }: { name: string | null | undefined; color: string }) {
  if (!name || !(name in Ionicons.glyphMap)) return null;
  return (
    <View
      style={{
        width: 26,
        height: 26,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: withAlpha(color, 0.16),
      }}
    >
      <Ionicons name={name as keyof typeof Ionicons.glyphMap} size={15} color={color} />
    </View>
  );
}

export function AnnouncementBanner({ locale }: { locale?: string | null }) {
  const router = useRouter();
  const { t, isRTL } = useI18n();
  const items = useAnnouncementBanner(locale);
  const presentation = useAnnouncementPresentation(locale);
  const reduced = useReducedMotion();

  const [index, setIndex] = useState(0);
  const [width, setWidth] = useState(0);
  // Animated.Value'ları useState ile kuruyoruz: useRef(...).current render sırasında
  // okunduğu için react-hooks/refs kuralını (ve React Compiler temizliğini) bozar.
  const [enter] = useState(() => new Animated.Value(1));
  const [cycle] = useState(() => new Animated.Value(0));

  const current = items.length ? items[Math.min(index, items.length - 1)] : null;

  // Şerit tek kart çizer: renkler O kartın temasından gelir (sunucu devralmayı
  // çözmüş gönderir). Panel önizlemesi de aynı fonksiyonu kartla çağırır.
  const motion = useMemo(() => resolveBannerMotion(presentation, current), [presentation, current]);

  // Kapalıysa (banner_enabled) veya duyuru yoksa şerit HİÇ çizilmez: yer kaplamaz.
  const bannerEnabled = presentation.banner_enabled !== false;

  useEffect(() => {
    if (!bannerEnabled) return;
    if (current) noteAnnouncementEvent(current, 'banner_shown', { locale: locale ?? null });
  }, [bannerEnabled, current, locale]);

  // Otomatik döngü: yalnızca birden fazla duyuru varsa ve hareket açıkken.
  useEffect(() => {
    if (reduced || !bannerEnabled || items.length < 2) return undefined;
    const timer = setInterval(() => {
      setIndex((value) => (value + 1) % items.length);
    }, motion.dwellMs);
    return () => clearInterval(timer);
  }, [reduced, bannerEnabled, items.length, motion.dwellMs]);

  // Yeni duyuru görünür olurken giriş geçişi (slide ya da fade — yönetici seçer).
  const cardKey = current?.id ?? 'none';
  useEffect(() => {
    if (reduced) {
      enter.setValue(1);
      return undefined;
    }
    enter.setValue(0);
    const animation = Animated.timing(enter, {
      toValue: 1,
      duration: motion.transition === 'fade' ? motion.fadeMs : motion.slideMs,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return undefined;
  }, [cardKey, enter, motion.transition, motion.fadeMs, motion.slideMs, reduced]);

  // Parlama/akış döngüsü: stilin overlay'leri tek Animated sürücüsüyle nefes alır.
  const overlayCount = motion.overlays.length;
  useEffect(() => {
    if (reduced || !bannerEnabled || overlayCount === 0) {
      cycle.setValue(0);
      return undefined;
    }
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(cycle, {
          toValue: 1,
          duration: motion.cycleMs / 2,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(cycle, {
          toValue: 0,
          duration: motion.cycleMs / 2,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [reduced, bannerEnabled, overlayCount, motion.cycleMs, cycle]);

  if (!bannerEnabled || !current) return null;

  const unread = items.filter((item) => !item.is_read).length;
  const title = stripChipTokens(current.title) || t('announcements.fallbackTitle');
  const sweepRange = width > 0 ? [-width * 0.6, width * 1.1] : [0, 1];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}${unread > 0 ? ` · ${t('announcements.banner.newCount', { count: unread })}` : ''}`}
      onPress={() => router.push(announcementHref(current.id))}
      onLayout={(event) => {
        // Premium Shine bandı gerçek genişliğe göre süzülür: ölçüm olmadan ışık
        // hep aynı dar alanda kalır.
        setWidth(event.nativeEvent.layout.width);
      }}
      style={({ pressed }) => [
        {
          height: STRIP_HEIGHT,
          borderRadius: radius.lg,
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: withAlpha(motion.skin.edge, motion.edgeAlpha),
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      <LinearGradient
        colors={motion.base.colors}
        start={motion.base.start}
        end={motion.base.end}
        style={absoluteFill}
      />

      {!reduced && overlayCount > 0 ? (
        <Animated.View
          style={[
            absoluteFill,
            motion.style === 'elegant_pulse'
              ? { transform: [{ scale: cycle.interpolate({ inputRange: [0, 1], outputRange: [1, motion.pulseScale] }) }] }
              : null,
          ]}
          pointerEvents="none"
        >
          {motion.overlays.map((layer, layerIndex) => {
            const shine = motion.style === 'premium_shine' && layerIndex === 0;
            const opacity = shine
              ? cycle.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.15, motion.glowOpacity + 0.35, 0.1] })
              : cycle.interpolate({
                  inputRange: [0, 0.5, 1],
                  outputRange: [0, motion.glowOpacity, motion.style === 'soft_glow' ? 0.08 : 0],
                });
            const translateX = shine
              ? cycle.interpolate({ inputRange: [0, 1], outputRange: sweepRange })
              : undefined;
            return (
              <Animated.View
                key={`${motion.style}-${layerIndex}`}
                pointerEvents="none"
                style={[
                  shine ? sweepStyle(width) : absoluteFill,
                  shine && translateX !== undefined ? { transform: [{ translateX }] } : null,
                  { opacity },
                ]}
              >
                <LinearGradient
                  colors={layer.colors}
                  start={layer.start}
                  end={layer.end}
                  style={absoluteFill}
                />
              </Animated.View>
            );
          })}
        </Animated.View>
      ) : null}

      <Animated.View
        style={[
          rowStyle,
          {
            opacity: enter,
            transform: reduced || motion.transition === 'fade'
              ? []
              : [
                  {
                    translateX: enter.interpolate({
                      inputRange: [0, 1],
                      outputRange: [isRTL ? 26 : -26, 0],
                    }),
                  },
                ],
          },
        ]}
        pointerEvents="none"
      >
        {current.banner_icon ? <AnnouncementStripIcon name={current.banner_icon} color={motion.ink} /> : null}
        {current.urgency === 'urgent' || current.urgency === 'important' ? (
          <View style={[tagStyle, { backgroundColor: motion.skin.badge }]}>
            <AppText variant="small" color={motion.ink} numberOfLines={1}>
              {current.urgency === 'urgent' ? t('announcements.badge.urgent') : t('announcements.badge.important')}
            </AppText>
          </View>
        ) : (
          <View style={[tagSoftStyle, { borderColor: motion.skin.hairline }]}>
            <AppText variant="small" color={motion.ink} numberOfLines={1}>
              {t(`announcements.category.${current.category}`)}
            </AppText>
          </View>
        )}

        <AppText
          variant="body"
          color={motion.ink}
          numberOfLines={1}
          style={{ flex: 1, fontWeight: '600' }}
        >
          {title}
        </AppText>

        {unread > 0 ? (
          <View style={[countStyle, { backgroundColor: withAlpha(motion.ink, 0.16) }]}>
            <AppText variant="small" color={motion.ink}>
              {t('announcements.banner.newCount', { count: unread })}
            </AppText>
          </View>
        ) : null}

        <Ionicons
          name={isRTL ? 'chevron-back' : 'chevron-forward'}
          size={16}
          color={withAlpha(motion.ink, 0.92)}
        />
      </Animated.View>
    </Pressable>
  );
}

// ViewStyle ile tipleriz: aksi halde position: string olur ve Animated.View /
// LinearGradient stilleri birleşimde overload hatası verir (mutlak dolgu).
const absoluteFill: ViewStyle = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 };

/** Premium Shine bandı: şeridin solundan dışına doğru süzülen dar gradyan. */
function sweepStyle(width: number) {
  return {
    position: 'absolute' as const,
    top: 0,
    bottom: 0,
    left: -Math.max(width * 0.6, 60),
    width: Math.max(width * 0.55, 90),
  };
}

const rowStyle = {
  flex: 1,
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  gap: 8,
  paddingHorizontal: 12,
};

const tagStyle = {
  backgroundColor: withAlpha('#FFFFFF', 0.24),
  borderRadius: radius.full,
  paddingHorizontal: 8,
  paddingVertical: 2,
};

const tagSoftStyle = {
  borderRadius: radius.full,
  borderWidth: 1,
  borderColor: withAlpha('#FFFFFF', 0.4),
  paddingHorizontal: 7,
  paddingVertical: 2,
};

const countStyle = {
  backgroundColor: withAlpha('#000000', 0.18),
  borderRadius: radius.full,
  paddingHorizontal: 7,
  paddingVertical: 2,
};

/** Simülasyon paneli ile aynı hareketi ekranda gösteren küçük önizleme. */
export function AnnouncementMotionPreview({
  motion,
  reduced = false,
  paused = false,
  icon = null,
  children,
}: {
  motion: BannerMotion;
  reduced?: boolean;
  /** Yönetici "Durdur"a bastığında katmanlar SON DURUŞTA çizilir; hareket kapanır. */
  paused?: boolean;
  /** Şerit rozeti: gerçek banner ile aynı bileşen, aynı koşul (bilinmeyen ad → yok). */
  icon?: string | null;
  /** Şeridin içeriği (rozet + başlık): gerçek banner ile aynı satır düzeni. */
  children?: ReactNode;
}) {
  const [cycle] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduced || paused || motion.overlays.length === 0) {
      cycle.setValue(0);
      return undefined;
    }
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(cycle, { toValue: 1, duration: motion.cycleMs / 2, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(cycle, { toValue: 0, duration: motion.cycleMs / 2, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [reduced, paused, motion.cycleMs, motion.overlays.length, cycle]);

  return (
    <View
      style={{
        height: STRIP_HEIGHT,
        borderRadius: radius.lg,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: withAlpha(motion.skin.edge, motion.edgeAlpha),
        backgroundColor: colors.surface,
      }}
    >
      <LinearGradient colors={motion.base.colors} start={motion.base.start} end={motion.base.end} style={absoluteFill} />
      {!reduced
        ? motion.overlays.map((layer, layerIndex) => (
            <Animated.View
              key={`preview-${layerIndex}`}
              style={{
                ...absoluteFill,
                opacity: paused
                  ? motion.glowOpacity
                  : cycle.interpolate({ inputRange: [0, 0, 0.5, 1], outputRange: [0, 0, motion.glowOpacity, 0] }),
              }}
              pointerEvents="none"
            >
              <LinearGradient colors={layer.colors} start={layer.start} end={layer.end} style={absoluteFill} />
            </Animated.View>
          ))
        : null}
      {children ? (
        <View style={rowStyle} pointerEvents="none">
          {icon ? <AnnouncementStripIcon name={icon} color={motion.ink} /> : null}
          {children}
        </View>
      ) : null}
    </View>
  );
}
