import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { usePathname, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/i18n';
import { subscribeGiftBroadcasts, type GiftBroadcast } from './broadcasts';
import { GIFT_BY_ID, GIFT_IMAGES, GIFT_NAME_KEYS } from './catalog';

const AUTO_DISMISS_MS = 6000;
const MAX_QUEUE = 4;
const STALE_MS = 45_000;

function GiftBroadcastBanner({
  broadcast,
  onOpen,
  onDismiss,
}: {
  broadcast: GiftBroadcast;
  onOpen: () => void;
  onDismiss: () => void;
}) {
  const { t, locale, formatNumber } = useI18n();
  const [enter] = useState(() => new Animated.Value(0));
  const [shimmer] = useState(() => new Animated.Value(0));
  const [sparkle] = useState(() => new Animated.Value(0));
  const [glow] = useState(() => new Animated.Value(0));
  const [float] = useState(() => new Animated.Value(0));
  const [orbit] = useState(() => new Animated.Value(0));
  const [rays] = useState(() => new Animated.Value(0));
  const [twinkleA] = useState(() => new Animated.Value(0.15));
  const [twinkleB] = useState(() => new Animated.Value(0.15));
  const [twinkleC] = useState(() => new Animated.Value(0.15));
  const [reducedMotion, setReducedMotion] = useState(false);
  const onDismissRef = useRef(onDismiss);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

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

  useEffect(() => {
    if (reducedMotion) {
      enter.setValue(1);
      return;
    }
    Animated.timing(enter, {
      toValue: 1,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [enter, reducedMotion]);

  // Görünür kalma süresi dolunca yukarı kayarak kapanır; kuyruk ancak
  // animasyon bittikten sonra bir sonraki duyuruya geçer.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (reducedMotion) {
        onDismissRef.current();
        return;
      }
      Animated.timing(enter, {
        toValue: 2,
        duration: 220,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) onDismissRef.current();
      });
    }, AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [enter, reducedMotion]);

  useEffect(() => {
    if (reducedMotion) return;
    shimmer.setValue(0);
    sparkle.setValue(0);
    const shimmerLoop = Animated.loop(
      Animated.timing(shimmer, {
        toValue: 1,
        duration: 1700,
        delay: 320,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      })
    );
    const sparkleLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(sparkle, {
          toValue: 1,
          duration: 850,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(sparkle, {
          toValue: 0,
          duration: 850,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    shimmerLoop.start();
    sparkleLoop.start();
    return () => {
      shimmerLoop.stop();
      sparkleLoop.stop();
    };
  }, [reducedMotion, shimmer, sparkle]);

  // Sinematik katman: hale nabzı, hediye görselinin süzülmesi, yörünge
  // parıltıları, dönen ışınlar ve üç ayrı ritimde yanıp sönen yıldızlar.
  useEffect(() => {
    if (reducedMotion) {
      glow.setValue(0.7);
      float.setValue(0.5);
      twinkleA.setValue(0.7);
      twinkleB.setValue(0.7);
      twinkleC.setValue(0.7);
      return;
    }

    const twinkle = (value: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(value, {
            toValue: 1,
            duration: 700,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(value, {
            toValue: 0.15,
            duration: 700,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ])
      );

    const loops = [
      Animated.loop(
        Animated.sequence([
          Animated.timing(glow, {
            toValue: 1,
            duration: 950,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(glow, {
            toValue: 0,
            duration: 950,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ])
      ),
      Animated.loop(
        Animated.sequence([
          Animated.timing(float, {
            toValue: 1,
            duration: 1300,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(float, {
            toValue: 0,
            duration: 1300,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ])
      ),
      Animated.loop(
        Animated.timing(orbit, {
          toValue: 1,
          duration: 6200,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      ),
      Animated.loop(
        Animated.timing(rays, {
          toValue: 1,
          duration: 14000,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      ),
      twinkle(twinkleA, 250),
      twinkle(twinkleB, 950),
      twinkle(twinkleC, 1600),
    ];

    loops.forEach((loop) => loop.start());
    return () => {
      loops.forEach((loop) => loop.stop());
    };
  }, [float, glow, orbit, rays, reducedMotion, twinkleA, twinkleB, twinkleC]);

  const definition = GIFT_BY_ID[broadcast.giftId];
  const image = definition ? GIFT_IMAGES[definition.id] : null;
  // Katalogda karşılığı olan hediyeler tüm dillerde yerelleşir; bilinmeyen
  // bir hediye kimliğinde sunucudaki TR/EN adına düşülür.
  const giftName = definition
    ? t(GIFT_NAME_KEYS[definition.id])
    : (locale.startsWith('tr') ? broadcast.giftNameTr : broadcast.giftNameEn) || broadcast.giftId;
  const sender = broadcast.senderDisplayName || broadcast.senderUsername || 'SIGO';
  const recipient =
    broadcast.recipientDisplayName || broadcast.recipientUsername || 'SIGO';
  const message =
    broadcast.quantity > 1
      ? t('giftBroadcast.multiple', {
          sender,
          recipient,
          gift: giftName,
          count: formatNumber(broadcast.quantity),
        })
      : t('giftBroadcast.single', { sender, recipient, gift: giftName });

  const translateY = enter.interpolate({
    inputRange: [0, 1, 2],
    outputRange: [-110, 0, -100],
  });
  const opacity = enter.interpolate({
    inputRange: [0, 0.55, 1, 2],
    outputRange: [0, 1, 1, 0],
  });
  const scale = enter.interpolate({
    inputRange: [0, 1, 2],
    outputRange: [0.97, 1, 0.98],
  });
  const shimmerX = shimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [-100, 430],
  });
  const sparkleOpacity = sparkle.interpolate({
    inputRange: [0, 1],
    outputRange: [0.25, 1],
  });
  const haloOpacity = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [0.18, 0.6],
  });
  const haloScale = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [0.86, 1.14],
  });
  const glowBorderOpacity = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [0.45, 1],
  });
  const floatY = float.interpolate({
    inputRange: [0, 1],
    outputRange: [-2.5, 3],
  });
  const floatRotate = float.interpolate({
    inputRange: [0, 1],
    outputRange: ['-4deg', '4deg'],
  });
  const orbitRotate = orbit.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const raysRotate = rays.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <Animated.View
      style={{
        opacity,
        transform: [{ translateY }, { scale }],
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('giftBroadcast.open')}
        onPress={onOpen}
        style={styles.banner}
      >
        <LinearGradient
          colors={['rgba(245,179,1,0.30)', 'rgba(140,70,255,0.16)', 'rgba(14,10,24,0)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
        {!reducedMotion ? (
          <Animated.View
            pointerEvents="none"
            style={[styles.shimmer, { transform: [{ translateX: shimmerX }, { rotate: '18deg' }] }]}
          />
        ) : null}
        <Animated.View
          pointerEvents="none"
          style={[styles.glowBorder, { opacity: reducedMotion ? 0.75 : glowBorderOpacity }]}
        />
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(255,232,163,0.9)', 'rgba(245,179,1,0)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.topHairline}
        />

        <View style={styles.giftStage}>
          <Animated.View
            pointerEvents="none"
            style={[styles.giftHalo, { opacity: haloOpacity, transform: [{ scale: haloScale }] }]}
          />
          {!reducedMotion ? (
            <Animated.View
              pointerEvents="none"
              style={[styles.rays, { transform: [{ rotate: raysRotate }] }]}
            >
              <View style={styles.ray} />
              <View style={[styles.ray, { transform: [{ rotate: '45deg' }] }]} />
              <View style={[styles.ray, { transform: [{ rotate: '90deg' }] }]} />
              <View style={[styles.ray, { transform: [{ rotate: '135deg' }] }]} />
            </Animated.View>
          ) : null}
          <Animated.View
            style={[styles.giftBox, { transform: [{ translateY: floatY }, { rotate: floatRotate }] }]}
          >
            {image ? (
              <Image source={image} style={styles.giftImage} contentFit="contain" />
            ) : (
              <Ionicons name="gift" size={24} color="#F5B301" />
            )}
          </Animated.View>
          {!reducedMotion ? (
            <Animated.View
              pointerEvents="none"
              style={[styles.orbit, { transform: [{ rotate: orbitRotate }] }]}
            >
              <View style={styles.orbitSparkTop}>
                <Ionicons name="sparkles" size={11} color="#FFE8A3" />
              </View>
              <View style={styles.orbitSparkBottom}>
                <Ionicons name="sparkles" size={8} color="#F5B301" />
              </View>
            </Animated.View>
          ) : null}
          <Animated.View
            pointerEvents="none"
            style={[styles.twinkle, styles.twinkleTop, { opacity: twinkleA }]}
          >
            <Ionicons name="sparkles" size={10} color="#FFE8A3" />
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            style={[styles.twinkle, styles.twinkleBottom, { opacity: twinkleB }]}
          >
            <Ionicons name="sparkles" size={9} color="#F5B301" />
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            style={[styles.twinkle, styles.twinkleStart, { opacity: twinkleC }]}
          >
            <Ionicons name="sparkles" size={8} color="#C77DFF" />
          </Animated.View>
        </View>

        <View style={{ flex: 1, gap: 3 }}>
          <View style={styles.labelRow}>
            <Animated.View style={{ opacity: reducedMotion ? 1 : sparkleOpacity }}>
              <Ionicons name="sparkles" size={11} color="#FFE8A3" />
            </Animated.View>
            <AppText variant="small" color="#F5B301" style={styles.label}>
              {t('giftBroadcast.label')}
            </AppText>
            <Animated.View style={{ opacity: reducedMotion ? 1 : sparkleOpacity }}>
              <Ionicons name="sparkles" size={9} color="#F5B301" />
            </Animated.View>
          </View>
          <AppText
            variant="small"
            color="#FFFFFF"
            numberOfLines={2}
            style={styles.message}
            accessibilityLiveRegion="polite"
          >
            {message}
          </AppText>
          <View style={styles.coinPill}>
            <Ionicons name="cash-outline" size={10} color="#FFE8A3" />
            <AppText variant="small" color="#FFE8A3" style={styles.coins}>
              {t('wealth.totalCoins', { coins: formatNumber(broadcast.totalCoins) })}
            </AppText>
          </View>
        </View>

        <View style={styles.chevron}>
          <Ionicons name="chevron-forward" size={15} color="#F5B301" />
        </View>
      </Pressable>
    </Animated.View>
  );
}

/**
 * Uygulama genelinde büyük hediye duyurularını çentik altında gösterir.
 * Görüntülü görüşme ekranında (call rotası) ve kullanıcının kendi
 * gönderimlerinde duyuru gösterilmez. Duyuruya dokunmak haftalık hediye
 * gönderenler sıralamasına gider.
 */
function GiftBroadcastOverlay() {
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const userId = user?.id ?? null;
  const [current, setCurrent] = useState<GiftBroadcast | null>(null);
  const currentRef = useRef<GiftBroadcast | null>(null);
  const queueRef = useRef<GiftBroadcast[]>([]);
  const seenRef = useRef(new Set<string>());

  useEffect(() => {
    if (!userId) return;
    const unsubscribe = subscribeGiftBroadcasts((broadcast) => {
      if (broadcast.senderId === userId) return;
      if (seenRef.current.has(broadcast.id)) return;
      const created = new Date(broadcast.createdAt).getTime();
      if (Number.isFinite(created) && Date.now() - created > STALE_MS) return;
      seenRef.current.add(broadcast.id);
      if (seenRef.current.size > 60) {
        const oldest = seenRef.current.values().next().value;
        if (oldest) seenRef.current.delete(oldest);
      }
      if (!currentRef.current) {
        currentRef.current = broadcast;
        setCurrent(broadcast);
        return;
      }
      queueRef.current = [...queueRef.current, broadcast].slice(-MAX_QUEUE);
    });
    return () => {
      unsubscribe();
      currentRef.current = null;
      queueRef.current = [];
    };
  }, [userId]);

  const dismiss = useCallback((id: string) => {
    if (currentRef.current?.id !== id) return;
    const [next, ...rest] = queueRef.current;
    currentRef.current = next ?? null;
    queueRef.current = rest;
    setCurrent(next ?? null);
  }, []);

  const openLeaderboard = useCallback(() => {
    currentRef.current = null;
    queueRef.current = [];
    setCurrent(null);
    router.push({ pathname: '/wealth', params: { tab: 'gifts' } });
  }, [router]);

  if (!current) return null;

  return (
    <View pointerEvents="box-none" style={styles.host}>
      <View pointerEvents="box-none" style={{ paddingTop: insets.top + 6, paddingHorizontal: 12 }}>
        <GiftBroadcastBanner
          key={current.id}
          broadcast={current}
          onOpen={openLeaderboard}
          onDismiss={() => dismiss(current.id)}
        />
      </View>
    </View>
  );
}

/**
 * Uygulama genelinde büyük hediye duyurularını çentik altında gösterir.
 * Görüntülü görüşme ekranında (call rotası) ve kullanıcının kendi
 * gönderimlerinde duyuru gösterilmez. Duyuruya dokunmak haftalık hediye
 * gönderenler sıralamasına gider.
 */
export function GiftBroadcastHost() {
  const pathname = usePathname();
  // Görüşme ekranına girildiğinde katman tamamen sökülür; bekleyen duyurular
  // görüşme sonrasına taşınmaz.
  if (pathname.startsWith('/call/')) return null;
  return <GiftBroadcastOverlay />;
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
    zIndex: 900,
    elevation: 24,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(245,179,1,0.55)',
    backgroundColor: 'rgba(14,10,24,0.95)',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  shimmer: {
    position: 'absolute',
    top: -30,
    bottom: -30,
    width: 84,
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  glowBorder: {
    position: 'absolute',
    top: -1,
    start: -1,
    end: -1,
    bottom: -1,
    borderRadius: radius.lg + 1,
    borderWidth: 1.2,
    borderColor: 'rgba(255,215,110,0.85)',
  },
  topHairline: {
    position: 'absolute',
    top: 0,
    start: 12,
    end: 12,
    height: 1.5,
    borderRadius: 1,
  },
  giftStage: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
  },
  giftHalo: {
    position: 'absolute',
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(245,179,1,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(245,179,1,0.5)',
  },
  rays: {
    position: 'absolute',
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ray: {
    position: 'absolute',
    width: 1.5,
    height: 64,
    borderRadius: 1,
    backgroundColor: 'rgba(255,232,163,0.28)',
  },
  giftBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(20,12,32,0.82)',
    borderWidth: 1.2,
    borderColor: 'rgba(255,215,110,0.75)',
  },
  giftImage: {
    width: 38,
    height: 38,
  },
  orbit: {
    position: 'absolute',
    width: 54,
    height: 54,
  },
  orbitSparkTop: {
    position: 'absolute',
    top: -4,
    left: 21,
  },
  orbitSparkBottom: {
    position: 'absolute',
    bottom: -4,
    left: 22,
  },
  twinkle: {
    position: 'absolute',
  },
  twinkleTop: {
    top: -6,
    end: 0,
  },
  twinkleBottom: {
    bottom: -5,
    start: -3,
  },
  twinkleStart: {
    top: 10,
    start: -7,
  },
  coinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(245,179,1,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245,179,1,0.32)',
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  label: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  message: {
    lineHeight: 16,
    fontWeight: '600',
  },
  coins: {
    fontSize: 10,
  },
  chevron: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(245,179,1,0.14)',
  },
});
