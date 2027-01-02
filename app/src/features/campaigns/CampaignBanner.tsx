import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Easing,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';
import { useI18n } from '@/i18n';
import {
  BUILTIN_COIN_CAMPAIGN_HEADER_ID,
  builtinCoinCampaignRow,
  isBuiltinCoinCampaignRow,
  trackBuiltinCoinCampaignTap,
} from './builtinCoin';
import { campaignContentOf, type CampaignBannerContent } from './content';
import { openCampaignTarget, trackCampaignShown } from './targets';
import { campaignTemplate } from './templates';
import { useCampaignBanners, type CampaignBannerRow } from './store';

export type { CampaignBannerContent };

/** Pano bir kampanyadan diğerine 10 saniyede bir geçer (stadyum LED panosu). */
const ROTATE_MS = 10_000;
const PILL_HEIGHT = 36;
/** Kayan yazının hızı: piksel/saniye. */
const TICKER_SPEED = 26;

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (mounted) setReduced(value);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}

/**
 * Tek bir kampanya panosu: doygun gradyan zemin, üstte cam parlaklığı,
 * üzerinde sürekli kayan ışık bandı, sığmayan metinde kayan yazı ve altında
 * sonraki kampanyaya kalan süreyi gösteren ince çizgi.
 */
export function CampaignBannerPill({
  banner,
  onPress,
  progress,
  width,
  reducedMotion,
}: {
  banner: CampaignBannerContent;
  onPress: () => void;
  /** Sonraki kampanyaya kalan tur; tek banner varsa null. */
  progress: Animated.Value | null;
  width: number;
  reducedMotion: boolean;
}) {
  const template = campaignTemplate(banner.template);
  const { locale } = useI18n();
  const [shine] = useState(() => new Animated.Value(0));
  const [ticker] = useState(() => new Animated.Value(0));
  const [viewportWidth, setViewportWidth] = useState(0);
  const [textWidth, setTextWidth] = useState(0);
  const [pressedScale] = useState(() => new Animated.Value(1));

  const overflow = Math.max(0, textWidth - viewportWidth - 2);
  // Süs döngüleri (kayan yazı, ışık bandı) yalnızca ekran odaktayken ve
  // uygulama ön plandayken döner; sekme değişince durur.
  const motionActive = useDecorativeMotion();

  useEffect(() => {
    if (reducedMotion || overflow <= 0 || !motionActive) {
      ticker.setValue(0);
      return;
    }
    const run = Math.min(7000, Math.max(1800, (overflow / TICKER_SPEED) * 1000));
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(700),
        Animated.timing(ticker, {
          toValue: 1,
          duration: run,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.delay(700),
        Animated.timing(ticker, {
          toValue: 0,
          duration: run,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.delay(1200),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [motionActive, overflow, reducedMotion, ticker]);

  useEffect(() => {
    if (reducedMotion || width <= 0 || !motionActive) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(1100),
        Animated.timing(shine, {
          toValue: 1,
          duration: 1500,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(shine, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [motionActive, reducedMotion, shine, width]);

  const shineTranslate = shine.interpolate({
    inputRange: [0, 1],
    outputRange: [-40, Math.max(width, 40) + 16],
  });
  const tickerTranslate = ticker.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -overflow],
  });
  const progressTranslate = progress
    ? progress.interpolate({ inputRange: [0, 1], outputRange: [-Math.max(width, 1), 0] })
    : 0;

  const press = (toValue: number) => {
    Animated.spring(pressedScale, {
      toValue,
      // Hızlı dokunuş: yay kısa sürede oturur, zıplamadan yerine gelir.
      speed: 50,
      bounciness: 0,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[banner.badge, banner.title, banner.subtitle].filter(Boolean).join(' · ')}
      onPress={onPress}
      onPressIn={() => press(0.97)}
      onPressOut={() => press(1)}
      style={[
        styles.pill,
        { height: PILL_HEIGHT, shadowColor: template.glow, backgroundColor: template.colors[0] },
      ]}
    >
      <LinearGradient
        colors={template.colors as unknown as [string, string, string]}
        start={{ x: 0, y: 0.1 }}
        end={{ x: 1, y: 0.9 }}
        style={StyleSheet.absoluteFill}
      />
      {/* Üst cam parlaklığı: panoyu kabarık gösterir. */}
      <LinearGradient
        colors={['rgba(255,255,255,0.40)', 'rgba(255,255,255,0.06)', 'rgba(255,255,255,0)']}
        locations={[0, 0.45, 1]}
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.gloss]}
      />

      <Animated.View
        pointerEvents="none"
        style={[styles.contentRow, { transform: [{ scale: pressedScale }] }]}
      >
        <View style={[styles.iconChip, { backgroundColor: template.chip }]}>
          <Ionicons name={template.icon} size={13} color={template.ink} />
        </View>

        <View
          style={styles.viewport}
          onLayout={(event) => {
            const measured = Math.ceil(event.nativeEvent.layout.width);
            setViewportWidth((current) => (current === measured ? current : measured));
          }}
        >
          <Animated.View style={{ transform: [{ translateX: tickerTranslate }] }}>
            <View
              style={styles.textRow}
              onLayout={(event) => {
                const measured = Math.ceil(event.nativeEvent.layout.width);
                setTextWidth((current) => (current === measured ? current : measured));
              }}
            >
              {banner.badge ? (
                <View style={[styles.badgeChip, { backgroundColor: template.chip }]}>
                  <AppText numberOfLines={1} color={template.ink} style={styles.badgeText}>
                    {banner.badge.toLocaleUpperCase(locale)}
                  </AppText>
                </View>
              ) : null}
              <AppText numberOfLines={1} color={template.ink} style={styles.title}>
                {banner.title}
              </AppText>
              {banner.subtitle ? (
                <AppText numberOfLines={1} color={template.inkSoft} style={styles.subtitle}>
                  {banner.subtitle}
                </AppText>
              ) : null}
            </View>
          </Animated.View>
        </View>

        {banner.ctaLabel ? (
          <View style={[styles.cta, { backgroundColor: template.chip }]}>
            <AppText numberOfLines={1} color={template.ink} style={styles.ctaText}>
              {banner.ctaLabel.toLocaleUpperCase(locale)}
            </AppText>
          </View>
        ) : null}
        <Ionicons name="chevron-forward" size={13} color={template.ink} />
      </Animated.View>

      {/* Kayan ışık bandı: panonun parıltısı. */}
      {!reducedMotion ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.shineBand, { transform: [{ translateX: shineTranslate }, { rotate: '16deg' }] }]}
        >
          <LinearGradient
            colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.75)', 'rgba(255,255,255,0)']}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      ) : null}

      {progress && width > 0 ? (
        <View pointerEvents="none" style={styles.progressTrack}>
          <Animated.View
            style={[styles.progressFill, { width, transform: [{ translateX: progressTranslate }] }]}
          />
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * Keşfet başlığındaki kampanya panosu. Yayındaki bannerları 10 saniyede bir
 * sıradakine geçer; dokununca yöneticinin seçtiği sekme/özellik açılır.
 */
export function CampaignBannerBoard({
  style,
  onOpenCoinCampaign,
}: {
  style?: StyleProp<ViewStyle>;
  /** Verilirse yerleşik "en ucuz coinler" kampanyası ilk sırada döner ve satın alma sayfasını açar. */
  onOpenCoinCampaign?: () => void;
}) {
  const serverBanners = useCampaignBanners();
  const reducedMotion = useReducedMotion();
  const { locale, t } = useI18n();
  // Sunucudaki yayın bannerlarının önünde yerleşik coin kampanyası durur;
  // böylece yayında kampanya olmasa da başlıkta her zaman erişilebilir kalır.
  const banners = useMemo(() => {
    if (!onOpenCoinCampaign) return serverBanners;
    const coinRow = builtinCoinCampaignRow(
      BUILTIN_COIN_CAMPAIGN_HEADER_ID,
      'discover_header',
      t
    );
    return [coinRow, ...serverBanners];
  }, [onOpenCoinCampaign, serverBanners, t]);
  const turkish = useMemo(() => (locale ?? 'tr').toLowerCase().startsWith('tr'), [locale]);
  const [index, setIndex] = useState(0);
  const [hostWidth, setHostWidth] = useState(0);
  const [enter] = useState(() => new Animated.Value(1));
  const [progress] = useState(() => new Animated.Value(0));
  const seenRef = useRef<string | null>(null);
  const mountedRef = useRef(false);
  // Keşfet dışındayken tur zamanlayıcısı ve tur çubuğu animasyonu durur.
  const motionActive = useDecorativeMotion();

  const active = banners.length > 1;
  /** Banner listesi kısaldığında eski endekse düşmemek için tur sonradan hesaplanır. */
  const slot = banners.length ? index % banners.length : 0;

  useEffect(() => {
    if (!active || !motionActive) return;
    const timer = setInterval(() => {
      // Arka planda sıra değiştirilmez; öne dönünce döngü kaldığı yerden sürer.
      if (AppState.currentState !== 'active') return;
      setIndex((current) => (banners.length ? (current + 1) % banners.length : 0));
    }, ROTATE_MS);
    return () => clearInterval(timer);
  }, [active, banners.length, motionActive]);

  // Yeni kampanya tahtaya çıktığında içeri süzülür, tur çubuğu baştan dolar.
  useEffect(() => {
    const first = !mountedRef.current;
    mountedRef.current = true;
    // İlk çizimde liste henüz boş olabilir; animasyona gerek yok.
    if (first && !active) return;

    enter.setValue(reducedMotion ? 1 : 0);
    Animated.timing(enter, {
      toValue: 1,
      duration: reducedMotion ? 1 : 340,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    if (!active || !motionActive) return;
    if (reducedMotion) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: ROTATE_MS,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [active, enter, motionActive, progress, reducedMotion, slot]);

  const current = banners.length ? banners[slot] ?? null : null;

  useEffect(() => {
    if (!current || seenRef.current === current.id) return;
    seenRef.current = current.id;
    trackCampaignShown(current, 'discover_header');
  }, [current]);

  const open = useCallback(
    (row: CampaignBannerRow) => {
      if (isBuiltinCoinCampaignRow(row) && onOpenCoinCampaign) {
        trackBuiltinCoinCampaignTap(row, 'discover_header');
        onOpenCoinCampaign();
        return;
      }
      openCampaignTarget(row, 'discover_header');
    },
    [onOpenCoinCampaign]
  );

  if (!current) {
    return <View style={[styles.host, style]} />;
  }

  return (
    <View
      style={[styles.host, style]}
      onLayout={(event) => {
        const measured = Math.ceil(event.nativeEvent.layout.width);
        setHostWidth((previous) => (previous === measured ? previous : measured));
      }}
    >
      <Animated.View
        style={{
          opacity: enter,
          transform: [
            { translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) },
          ],
        }}
      >
        <CampaignBannerPill
          key={current.id}
          banner={campaignContentOf(current, turkish)}
          width={hostWidth}
          progress={active ? progress : null}
          reducedMotion={reducedMotion}
          onPress={() => open(current)}
        />
      </Animated.View>
    </View>
  );
}

/**
 * Yönetim panelindeki taslaktan önizleme üretir: yönetici kampanyasının
 * bannerını uygulamada görüneceği haliyle görür.
 */
export function CampaignBannerPreview({
  banner,
  width = 200,
  animated = true,
}: {
  banner: CampaignBannerContent;
  width?: number;
  /** Şablon galerisinde ışık bandı ve kayan yazı çalışmaz; sadece görünür. */
  animated?: boolean;
}) {
  const reducedMotion = useReducedMotion();
  return (
    <View style={{ width }}>
      <CampaignBannerPill
        banner={banner}
        width={width}
        progress={null}
        reducedMotion={animated ? reducedMotion : true}
        onPress={() => undefined}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  host: { flex: 1, minWidth: 96, justifyContent: 'center' },
  pill: {
    borderRadius: 999,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.55)',
    shadowOpacity: 1,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  gloss: { bottom: '45%' },
  contentRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 5,
    height: '100%',
  },
  iconChip: {
    width: 22,
    height: 22,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewport: { flex: 1, overflow: 'hidden' },
  textRow: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingRight: 6 },
  badgeChip: { borderRadius: 999, paddingHorizontal: 5, paddingVertical: 2 },
  badgeText: { fontSize: 8.5, fontWeight: '900', letterSpacing: 0.4 },
  title: { fontSize: 12.5, fontWeight: '900', letterSpacing: -0.1 },
  subtitle: { fontSize: 11, fontWeight: '600' },
  cta: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 3 },
  ctaText: { fontSize: 9.5, fontWeight: '900', letterSpacing: 0.2 },
  shineBand: {
    position: 'absolute',
    top: -14,
    left: 0,
    width: 22,
    height: PILL_HEIGHT + 28,
  },
  progressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 2,
    overflow: 'hidden',
    backgroundColor: 'rgba(0,0,0,0.16)',
  },
  progressFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(255,255,255,0.92)',
  },
});
