import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { spacing } from '@/constants/theme';
import { useKeyboardLift } from '@/features/messages/useKeyboardLift';
import { formatNumberValue } from '@/i18n/formatting';
import { useI18n } from '@/i18n';
import {
  GIFT_BY_ID,
  GIFT_IMAGES,
  GIFT_NAME_KEYS,
  GIFT_RARITY_COLORS,
} from '@/features/gifts/catalog';
import type { GiftId } from '@/features/gifts/types';
import { LIVE_CHAT_COMPOSING_RATIO, LIVE_CHAT_PANEL_RATIO } from './LiveChatOverlay';
import type { LiveGiftEvent } from './types';

interface LiveGiftStageProps {
  event: LiveGiftEvent;
  /** Oynayan hediyenin çarpanı: aynı kişiden aynı hediye tekrarında artar. */
  combo: number;
  selfId: string;
  /** Sohbet kartı açıkken kart onun üstüne taşınır; iki yüzey üst üste binmez. */
  raised?: boolean;
  onDone: () => void;
}

/** Alt çubuğun (güvenli alan hariç) tahmini yüksekliği; banner onun üstünde durur. */
const CLOSED_BAR_HEIGHT = 78;
/** Giriş/çıkış animasyonunun süresi; sunucu süresinden kısa tutulur. */
const EXIT_MS = 220;
const MIN_PLAY_MS = 1_600;

const SPARKS = [
  { dx: -30, dy: -22, size: 5, delay: 0 },
  { dx: 26, dy: -28, size: 4, delay: 0.08 },
  { dx: 38, dy: 6, size: 5, delay: 0.04 },
  { dx: -36, dy: 14, size: 4, delay: 0.12 },
  { dx: 8, dy: -38, size: 3, delay: 0.16 },
  { dx: -12, dy: 28, size: 4, delay: 0.1 },
  { dx: 22, dy: 24, size: 3, delay: 0.18 },
];

/**
 * Canlı yayın hediye şeridi: TikTok canlısındaki gibi sol altta duran kompakt
 * kart. Hedef seçimi, çarpan ve kombo tek kartta okunur; taşma yok, dokunuş
 * yutmaz. Süre sunucudan gelen `duration_ms` ile uyumludur, kombo artışında
 * sayaç patlar ve süre baştan başlar.
 */
export function LiveGiftStage({
  event,
  combo,
  selfId,
  raised = false,
  onDone,
}: LiveGiftStageProps) {
  const { t, locale } = useI18n();
  const insets = useSafeAreaInsets();
  const { width, height: screen } = useWindowDimensions();
  const { height: keyboard } = useKeyboardLift();
  const [reducedMotion, setReducedMotion] = useState(false);
  const [trackW, setTrackW] = useState(0);

  const [enter] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(0));
  const [pop] = useState(() => new Animated.Value(0));
  const [bob] = useState(() => new Animated.Value(0));
  const [sweep] = useState(() => new Animated.Value(0));
  const [burst] = useState(() => new Animated.Value(0));
  const [drain] = useState(() => new Animated.Value(0));
  const [exit] = useState(() => new Animated.Value(0));
  const [comboPop] = useState(() => new Animated.Value(1));
  const doneRef = useRef(false);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (mounted) setReducedMotion(value);
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, []);

  // Giriş: kart soldan kayarak gelir, hediye görseli yaylanarak büyür; ışık
  // bandı bir kez kartın üstünden geçer.
  useEffect(() => {
    doneRef.current = false;
    fade.setValue(0);
    enter.setValue(0);
    pop.setValue(0);
    sweep.setValue(0);
    const fadeIn = Animated.timing(fade, {
      toValue: 1,
      duration: 200,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    const slideIn = Animated.timing(enter, {
      toValue: 1,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    const popIn = Animated.spring(pop, {
      toValue: 1,
      damping: 8,
      stiffness: 190,
      mass: 0.6,
      useNativeDriver: true,
    });
    const shine = Animated.timing(sweep, {
      toValue: 1,
      duration: 820,
      delay: 140,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: true,
    });
    const intro = Animated.parallel([fadeIn, slideIn, popIn, shine]);
    intro.start();
    return () => {
      intro.stop();
    };
  }, [enter, event.eventId, fade, pop, sweep]);

  // Görselin hafif salınımı: kart sabit dururken hediye canlı kalır.
  useEffect(() => {
    if (reducedMotion) return undefined;
    bob.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, {
          toValue: 1,
          duration: 760,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(bob, {
          toValue: 0,
          duration: 760,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [bob, event.eventId, reducedMotion]);

  // Kombo artışında hem rozet hem görsel kısa bir yayla patlar.
  useEffect(() => {
    if (combo <= 1) return undefined;
    comboPop.setValue(0);
    const pulse = Animated.spring(comboPop, {
      toValue: 1,
      damping: 7,
      stiffness: 230,
      mass: 0.55,
      useNativeDriver: true,
    });
    pulse.start();
    return () => {
      pulse.stop();
    };
  }, [combo, comboPop]);

  // Kıvılcımlar: ilk açılışta ve her komboda görselin çevresine saçılır.
  useEffect(() => {
    if (reducedMotion) return undefined;
    burst.setValue(0);
    const spark = Animated.timing(burst, {
      toValue: 1,
      duration: 560,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    spark.start();
    return () => {
      spark.stop();
    };
  }, [burst, combo, event.eventId, reducedMotion]);

  // Süre çizgisi ve kapanış: her komboda süre baştan başlar, böylece seri
  // hediyenin son gönderimi ekranda kesilmez.
  useEffect(() => {
    doneRef.current = false;
    drain.setValue(0);
    exit.setValue(0);
    const total = Math.max(MIN_PLAY_MS, event.durationMs);
    const bar = Animated.timing(drain, {
      toValue: 1,
      duration: total,
      easing: Easing.linear,
      // İlerleme çubuğu genişlik yerine scaleX/translateX ile sürülür: animasyon
      // JS iş parçacığına düşmez (hediye gösterimi sırasında kare düşmez).
      useNativeDriver: true,
    });
    const close = Animated.timing(exit, {
      toValue: 1,
      duration: EXIT_MS,
      delay: Math.max(0, total - EXIT_MS),
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    });
    bar.start();
    close.start(({ finished }) => {
      if (finished && !doneRef.current) {
        doneRef.current = true;
        onDoneRef.current();
      }
    });
    return () => {
      bar.stop();
      close.stop();
    };
  }, [combo, drain, event.durationMs, event.eventId, exit]);

  const rarity = GIFT_RARITY_COLORS[event.rarity];
  const definition = GIFT_BY_ID[event.giftId];
  const image = definition ? GIFT_IMAGES[definition.id] : null;
  const name = definition
    ? t(GIFT_NAME_KEYS[definition.id as GiftId])
    : (locale.startsWith('tr') ? event.giftNameTr : event.giftNameEn) || event.giftId;
  const fromSelf = event.senderId === selfId;
  const cardMaxWidth = Math.min(width - 96, 296);
  const bottom = raised
    ? keyboard +
      Math.round(screen * (keyboard > 0 ? LIVE_CHAT_COMPOSING_RATIO : LIVE_CHAT_PANEL_RATIO)) +
      spacing.sm
    : insets.bottom + CLOSED_BAR_HEIGHT;
  const comboColor = combo >= 10 ? '#FDE68A' : combo >= 5 ? '#F0ABFC' : '#FF8CE0';
  const comboGlow = combo >= 10 ? '#F59E0B' : combo >= 5 ? '#C084FC' : '#FF3DC8';

  const slideX = enter.interpolate({ inputRange: [0, 1], outputRange: [-46, 0] });
  const artScale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] });
  const comboPulse = comboPop.interpolate({
    inputRange: [0, 0.55, 1],
    outputRange: [0.86, 1.14, 1],
  });
  const comboBadgeScale = comboPop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });
  const sweepX = sweep.interpolate({ inputRange: [0, 1], outputRange: [-160, 360] });
  const sweepOpacity = sweep.interpolate({
    inputRange: [0, 0.12, 0.8, 1],
    outputRange: [0, 0.9, 0.7, 0],
  });
  const artTilt = bob.interpolate({ inputRange: [0, 1], outputRange: ['-3deg', '3deg'] });
  const artBob = bob.interpolate({ inputRange: [0, 1], outputRange: [0, -2] });
  const exitOpacity = exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const exitScale = exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0.96] });
  // Çubuk tam genişlikte durur; scaleX merkezden küçülttüğü için translateX
  // sol kenarı sabit tutar (genişlik değişimi yok, yerleşim her karede
  // yeniden hesaplanmaz).
  const barScaleX = drain.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const barShift = drain.interpolate({ inputRange: [0, 1], outputRange: [0, -trackW / 2] });
  const label = `${event.senderDisplayName} · ${name}${event.quantity > 1 ? ` ×${event.quantity}` : ''}${combo > 1 ? ` ×${combo}` : ''}`;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.anchor,
        {
          bottom,
          maxWidth: cardMaxWidth,
          opacity: fade,
          transform: [{ translateX: slideX }],
        },
      ]}
    >
      <Animated.View style={{ opacity: exitOpacity, transform: [{ scale: exitScale }] }}>
        <View
          accessible
          accessibilityRole="text"
          accessibilityLiveRegion="polite"
          accessibilityLabel={label}
          style={[styles.card, { maxWidth: cardMaxWidth, borderColor: `${rarity.main}55` }]}
        >
          <LinearGradient
            colors={['rgba(25,17,42,0.94)', 'rgba(8,7,16,0.95)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          {/* Kartın üzerinden bir kez geçen ışık bandı. */}
          {!reducedMotion ? (
            <Animated.View
              pointerEvents="none"
              style={[styles.sweep, { opacity: sweepOpacity, transform: [{ translateX: sweepX }, { skewX: '-18deg' }] }]}
            >
              <LinearGradient
                colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.24)', 'rgba(255,255,255,0)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
          ) : null}

          <View style={styles.row}>
            <View style={styles.artSlot}>
              <View style={[styles.artGlow, { backgroundColor: rarity.soft }]} />
              {!reducedMotion
                ? SPARKS.map((spark, index) => {
                    const sparkOpacity = burst.interpolate({
                      inputRange: [0, spark.delay, 0.6, 1],
                      outputRange: [0, 0, 0.95, 0],
                    });
                    const sparkX = burst.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, spark.dx],
                    });
                    const sparkY = burst.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, spark.dy],
                    });
                    return (
                      <Animated.View
                        key={`spark-${index}`}
                        style={[
                          styles.spark,
                          {
                            width: spark.size,
                            height: spark.size,
                            backgroundColor: index % 2 === 0 ? rarity.main : '#FFFFFF',
                            opacity: sparkOpacity,
                            transform: [{ translateX: sparkX }, { translateY: sparkY }],
                          },
                        ]}
                      />
                    );
                  })
                : null}
              <Animated.View style={{ transform: [{ scale: comboPulse }] }}>
                <Animated.View
                  style={[
                    styles.artWrap,
                    {
                      borderColor: rarity.main,
                      transform: [{ scale: artScale }, { rotate: artTilt }, { translateY: artBob }],
                    },
                  ]}
                >
                  {image ? (
                    <Image source={image} style={styles.art} contentFit="contain" transition={0} />
                  ) : (
                    <Ionicons name="gift" size={28} color={rarity.main} />
                  )}
                </Animated.View>
              </Animated.View>
            </View>

            <View style={styles.textCol}>
              <AppText variant="small" color="rgba(255,255,255,0.82)" numberOfLines={1} style={styles.sender}>
                {fromSelf ? t('messages.you') : event.senderDisplayName}
              </AppText>
              <View style={styles.giftLine}>
                <AppText
                  variant="body"
                  color={rarity.main}
                  numberOfLines={1}
                  style={styles.giftName}
                >
                  {name}
                </AppText>
                {event.quantity > 1 ? (
                  <View style={styles.qtyBadge}>
                    <AppText variant="small" color="#FFF4D6" style={styles.qtyText}>
                      ×{event.quantity}
                    </AppText>
                  </View>
                ) : null}
              </View>
              <View style={styles.metaLine}>
                <View style={styles.coinDot} />
                <AppText variant="small" color="#F6E3B4" style={styles.coinText}>
                  {formatNumberValue(event.totalCoins, locale)}
                </AppText>
                {event.earners.length > 1 ? (
                  <AppText variant="small" color="rgba(255,255,255,0.55)" numberOfLines={1} style={styles.earnText}>
                    · {event.earners.map((earner) => earner.displayName).join(' + ')}
                  </AppText>
                ) : null}
              </View>
            </View>

            {combo > 1 ? (
              <Animated.View
                style={[
                  styles.comboBox,
                  {
                    borderColor: `${comboColor}66`,
                    backgroundColor: `${comboGlow}26`,
                    transform: [{ scale: comboBadgeScale }],
                  },
                ]}
              >
                <AppText variant="heading" color={comboColor} style={styles.comboX}>
                  ×{combo}
                </AppText>
                <AppText variant="small" color="rgba(255,255,255,0.72)" style={styles.comboLabel}>
                  {t('live.giftCombo')}
                </AppText>
              </Animated.View>
            ) : null}
          </View>

          <View style={styles.progressTrack} onLayout={(e) => setTrackW(e.nativeEvent.layout.width)}>
            {trackW > 0 ? (
              <Animated.View
                style={[
                  styles.progressFill,
                  {
                    width: trackW,
                    backgroundColor: rarity.main,
                    transform: [{ translateX: barShift }, { scaleX: barScaleX }],
                  },
                ]}
              />
            ) : null}
          </View>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
    left: spacing.md,
    zIndex: 30,
    elevation: 30,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
    backgroundColor: 'rgba(10,8,20,0.92)',
    paddingLeft: 9,
    paddingRight: 10,
    paddingTop: 8,
    paddingBottom: 11,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  sweep: {
    position: 'absolute',
    top: -10,
    bottom: -10,
    left: 0,
    width: 64,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  artSlot: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  artGlow: {
    position: 'absolute',
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  artWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  art: {
    width: 34,
    height: 34,
  },
  spark: {
    position: 'absolute',
    borderRadius: 4,
  },
  textCol: {
    flexShrink: 1,
    minWidth: 0,
    gap: 1,
  },
  sender: {
    fontWeight: '600',
    fontSize: 11,
  },
  giftLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  giftName: {
    fontWeight: '800',
    fontSize: 14,
    flexShrink: 1,
  },
  qtyBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 7,
    backgroundColor: 'rgba(255,201,74,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,201,74,0.45)',
  },
  qtyText: {
    fontWeight: '800',
    fontSize: 10.5,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  coinDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#FFC94A',
    borderWidth: 1,
    borderColor: 'rgba(255,240,184,0.9)',
  },
  coinText: {
    fontWeight: '700',
    fontSize: 11,
  },
  earnText: {
    flexShrink: 1,
    fontSize: 10.5,
  },
  comboBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 13,
    borderWidth: 1,
    minWidth: 44,
  },
  comboX: {
    fontSize: 19,
    lineHeight: 21,
    fontWeight: '900',
    textShadowColor: 'rgba(255,61,200,0.55)',
    textShadowRadius: 8,
  },
  comboLabel: {
    fontSize: 8,
    lineHeight: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  progressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 2.5,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  progressFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    opacity: 0.85,
  },
});
