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
import { AppText } from '@/components/ui/AppText';
import { useI18n } from '@/i18n';
import { formatNumberValue } from '@/i18n/formatting';
import {
  GIFT_BY_ID,
  GIFT_IMAGES,
  GIFT_NAME_KEYS,
  GIFT_RARITY_COLORS,
  GIFT_RARITY_KEYS,
} from './catalog';
import type { GiftDisplayEvent, GiftId } from './types';

interface GiftOverlayProps {
  event: GiftDisplayEvent;
  selfId: string;
  onDone: () => void;
}

const PARTICLES = Array.from({ length: 12 }, (_, index) => {
  const angle = (index * 30 + 15) * (Math.PI / 180);
  const distance = 118 + (index % 4) * 26;
  return {
    key: `p${index}`,
    dx: Math.cos(angle) * distance,
    dy: Math.sin(angle) * distance * 0.78,
    size: index % 3 === 0 ? 7 : 4,
  };
});

/**
 * Sinematik hediye katmanı. Oynatım tamamen yerel animasyondur; görsel
 * yüklenemezse olay metni yine görünür. Süre sunucudan gelen `duration_ms`
 * ile birebir eşleşir ve katman dokunma almaz.
 */
export function GiftOverlay({ event, selfId, onDone }: GiftOverlayProps) {
  const { t, locale } = useI18n();
  const { width } = useWindowDimensions();
  const [reducedMotion, setReducedMotion] = useState(false);

  const [progress] = useState(() => new Animated.Value(0));
  const [pulse] = useState(() => new Animated.Value(0));
  const doneRef = useRef(false);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  const rarity = GIFT_RARITY_COLORS[event.rarity];
  const definition = GIFT_BY_ID[event.giftId];
  const image = definition ? GIFT_IMAGES[definition.id] : null;
  const name = definition
    ? t(GIFT_NAME_KEYS[definition.id as GiftId])
    : (locale.startsWith('tr') ? event.giftNameTr : event.giftNameEn) || event.giftId;
  const fromSelf = event.senderId === selfId;
  const subtitle = fromSelf
    ? t('gifts.overlay.sentTo', { recipient: event.recipientDisplayName })
    : t('gifts.overlay.receivedFrom', { sender: event.senderDisplayName });

  const imageSize = Math.min(width * 0.62, 300);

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
    doneRef.current = false;
    progress.setValue(0);
    const timeline = Animated.timing(progress, {
      toValue: 1,
      duration: event.durationMs,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    timeline.start(({ finished }) => {
      if (finished && !doneRef.current) {
        doneRef.current = true;
        onDoneRef.current();
      }
    });
    return () => {
      timeline.stop();
    };
  }, [event.durationMs, event.eventId, progress]);

  useEffect(() => {
    if (reducedMotion) return;
    pulse.setValue(0);
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.start();

    return () => {
      pulseLoop.stop();
    };
  }, [event.eventId, pulse, reducedMotion]);

  const imageScale = progress.interpolate({
    inputRange: [0, 0.08, 0.2, 0.84, 1],
    outputRange: [0.42, 1.1, 1, 1.02, 1.16],
  });
  const contentOpacity = progress.interpolate({
    inputRange: [0, 0.05, 0.11, 0.84, 1],
    outputRange: [0, 1, 1, 1, 0],
  });
  const contentLift = progress.interpolate({
    inputRange: [0, 0.12, 1],
    outputRange: [26, 0, -8],
  });
  const flashOpacity = progress.interpolate({
    inputRange: [0, 0.03, 0.1, 0.3, 0.5, 1],
    outputRange: [0, 0.6, 0.24, 0.12, 0, 0],
  });
  const textOpacity = progress.interpolate({
    inputRange: [0, 0.12, 0.8, 1],
    outputRange: [0, 1, 1, 0],
  });
  const pulseScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.1] });
  const pulseOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0.9] });

  return (
    <View style={styles.stage} pointerEvents="none">
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: rarity.main, opacity: flashOpacity }]}
      />
      <LinearGradient
        colors={['rgba(3,2,8,0.55)', 'rgba(3,2,8,0)', 'rgba(3,2,8,0)', 'rgba(3,2,8,0.62)']}
        locations={[0, 0.28, 0.66, 1]}
        style={StyleSheet.absoluteFill}
      />

      <Animated.View
        style={[styles.center, { opacity: contentOpacity, transform: [{ translateY: contentLift }] }]}
      >
        <View style={styles.visualBox}>
          <Animated.View
            style={[
              styles.glow,
              {
                width: imageSize * 1.1,
                height: imageSize * 1.1,
                backgroundColor: rarity.soft,
                opacity: pulseOpacity,
                transform: [{ scale: pulseScale }],
              },
            ]}
          />

          {!reducedMotion
            ? PARTICLES.map((particle) => {
                const dx = progress.interpolate({
                  inputRange: [0, 0.18, 0.86, 1],
                  outputRange: [0, particle.dx * 0.45, particle.dx, particle.dx * 1.08],
                });
                const dy = progress.interpolate({
                  inputRange: [0, 0.18, 0.86, 1],
                  outputRange: [0, particle.dy * 0.45, particle.dy, particle.dy * 1.08],
                });
                const particleOpacity = progress.interpolate({
                  inputRange: [0, 0.1, 0.6, 0.92],
                  outputRange: [0, 1, 0.5, 0],
                });
                return (
                  <Animated.View
                    key={particle.key}
                    style={[
                      styles.particle,
                      {
                        width: particle.size,
                        height: particle.size,
                        backgroundColor: particle.size > 5 ? rarity.main : '#FFFFFF',
                        opacity: particleOpacity,
                        transform: [{ translateX: dx }, { translateY: dy }],
                      },
                    ]}
                  />
                );
              })
            : null}

          {image ? (
            <Animated.View
              style={[styles.imageWrap, { transform: [{ scale: imageScale }] }]}
            >
              <Image
                source={image}
                style={{ width: imageSize, height: imageSize }}
                contentFit="contain"
                transition={0}
              />
            </Animated.View>
          ) : (
            <Animated.View style={[styles.imageWrap, { transform: [{ scale: imageScale }] }]}>
              <Ionicons name="gift" size={96} color={rarity.main} />
            </Animated.View>
          )}
        </View>

        <Animated.View style={[styles.caption, { opacity: textOpacity }]}>
          <View style={[styles.rarityChip, { borderColor: rarity.main }]}>
            <AppText variant="small" color={rarity.main} style={{ fontWeight: '700' }}>
              {t(GIFT_RARITY_KEYS[event.rarity])}
            </AppText>
            {event.quantity > 1 ? (
              <AppText variant="small" color="#FFFFFF" style={{ fontWeight: '800' }}>
                ×{event.quantity}
              </AppText>
            ) : null}
          </View>
          <AppText variant="display" color="#FFFFFF" style={styles.name} numberOfLines={1}>
            {name}
          </AppText>
          <AppText variant="body" color="rgba(255,255,255,0.78)" numberOfLines={1}>
            {subtitle}
          </AppText>
          <View style={styles.totalChip}>
            <View style={styles.coinDot} />
            <AppText variant="small" color="#F6E3B4" style={{ fontWeight: '700' }}>
              {formatNumberValue(event.totalCoins, locale)}
            </AppText>
          </View>
        </Animated.View>
      </Animated.View>

      <View
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        accessible
        accessibilityRole="text"
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${name}. ${subtitle}`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 60,
    elevation: 60,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  visualBox: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  glow: {
    position: 'absolute',
    borderRadius: 999,
  },
  imageWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  particle: {
    position: 'absolute',
    borderRadius: 4,
  },
  caption: {
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 24,
    marginTop: 2,
  },
  rarityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
    backgroundColor: 'rgba(5,4,12,0.4)',
  },
  name: {
    textAlign: 'center',
    textShadowColor: 'rgba(255,61,200,0.45)',
    textShadowRadius: 16,
  },
  totalChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(5,4,12,0.5)',
  },
  coinDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FFC94A',
    borderWidth: 1,
    borderColor: 'rgba(255,240,184,0.9)',
  },
});
