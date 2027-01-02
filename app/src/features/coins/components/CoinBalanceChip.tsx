import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { radius, themedStyles } from '@/constants/theme';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';
import { useI18n } from '@/i18n';

interface CoinBalanceChipProps {
  /** Toplam coin bakiyesi; henüz yüklenmediyse null. */
  coins: number | null;
  onPress: () => void;
  /**
   * `violet`: uygulama zemini üzerindeki başlıklar (Keşfet).
   * `glass`: kapak fotoğrafı üzerindeki başlıklar (Profil); koyu buzlu cam
   * gövde ve altın detaylarla başlıktaki yuvarlak düğmelerle uyum kurar.
   */
  variant?: 'violet' | 'glass';
}

// Şeker pembe → lila gradyanı, altın coin diski ve nabız atan "+" düğmesi.
// Başlıkta her temada tok durması için gradyan opak.
const PILL_COLORS = ['#FFA7D8', '#F06BB8', '#A46BFF'] as const;
// Kapak üzerinde menekşe yerine koyu buzlu cam: manzara fotoğrafıyla çakışmaz,
// yanındaki cam yuvarlak düğmelerle aynı yüzey dilini konuşur.
const GLASS_COLORS = ['rgba(16,10,24,0.66)', 'rgba(16,10,24,0.46)'] as const;
const COIN_FACE = ['#FFF3C4', '#FFD34D', '#E08A00'] as const;
const PLUS_FACE = ['#FFE9A8', '#FFC526'] as const;
const COIN_INK = '#5A3500';
const PLUS_INK = '#3A2200';

/**
 * Keşfet / Liste / Profil başlığındaki coin bakiyesi düğmesi. Dokununca coin
 * satın alma akışı açılır; bakiye paylaşılan cüzdan anlık görüntüsünden gelir.
 * Nefes alan hale, yanıp sönen altın coin diski, bakiyede pop ve dışa yayılan
 * "+" halkasıyla başlığın en görünür, teşvik edici öğesidir.
 */
export function CoinBalanceChip({ coins, onPress, variant = 'violet' }: CoinBalanceChipProps) {
  const { t, formatNumber } = useI18n();
  const formatted = coins === null ? '—' : formatNumber(coins);
  const glass = variant === 'glass';

  const coinSize = glass ? 30 : 27;
  const plusSize = glass ? 26 : 23;
  const wrapSize = glass ? 28 : 25;

  const [width, setWidth] = useState(0);
  const [scale] = useState(() => new Animated.Value(1));
  const [shine] = useState(() => new Animated.Value(0));
  const [glow] = useState(() => new Animated.Value(0));
  const [coinPulse] = useState(() => new Animated.Value(0));
  const [plusPulse] = useState(() => new Animated.Value(0));
  const [valuePop] = useState(() => new Animated.Value(1));
  const prevFormattedRef = useRef(formatted);
  // Süs döngüleri yalnızca ekran odaktayken ve uygulama ön plandayken döner;
  // başka sekmeye geçince native animasyonlar durur (ısınma/pil).
  const motionActive = useDecorativeMotion();

  useEffect(() => {
    if (!motionActive) return undefined;
    const shineLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(1300),
        Animated.timing(shine, {
          toValue: 1,
          duration: 1300,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(shine, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );
    // Halesi yavaşça parlayıp söner; başlıkta gözü hep üzerinde tutar.
    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, {
          toValue: 1,
          duration: 1900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(glow, {
          toValue: 0,
          duration: 1900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    // Altın coin diski hafifçe büyüyüp küçülür, arkasındaki halka dışa yayılır.
    const coinLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(coinPulse, {
          toValue: 1,
          duration: 820,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(coinPulse, {
          toValue: 0,
          duration: 820,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    // "+" düğmesinden dışa yayılan halka: bakiye yükleme çağrısı.
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(plusPulse, {
          toValue: 1,
          duration: 1000,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(plusPulse, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
        Animated.delay(1200),
      ])
    );
    shineLoop.start();
    glowLoop.start();
    coinLoop.start();
    pulseLoop.start();
    return () => {
      shineLoop.stop();
      glowLoop.stop();
      coinLoop.stop();
      pulseLoop.stop();
    };
  }, [coinPulse, glow, plusPulse, shine, motionActive]);

  // Bakiye değişince sayı küçük bir "pop" ile yerine oturur.
  useEffect(() => {
    if (prevFormattedRef.current === formatted) return;
    prevFormattedRef.current = formatted;
    valuePop.setValue(0);
    Animated.timing(valuePop, {
      toValue: 1,
      duration: 320,
      easing: Easing.out(Easing.back(2)),
      useNativeDriver: true,
    }).start();
  }, [formatted, valuePop]);

  const press = (toValue: number) => {
    Animated.spring(scale, {
      toValue,
      useNativeDriver: true,
      // Hızlı dokunuş: yay kısa sürede oturur, zıplamadan yerine gelir.
      speed: 50,
      bounciness: 0,
    }).start();
  };

  const shineTranslate = shine.interpolate({
    inputRange: [0, 1],
    outputRange: [-36, width + 18],
  });
  const glowOpacity = glass
    ? glow.interpolate({ inputRange: [0, 1], outputRange: [0.16, 0.44] })
    : glow.interpolate({ inputRange: [0, 1], outputRange: [0.4, 0.95] });
  const coinScale = coinPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.1],
  });
  // Şeker varyantında altın disk hafifçe sağa-sola yalpalar; cam varyantı sabit kalır.
  const coinRotate = coinPulse.interpolate({
    inputRange: [0, 1],
    outputRange: glass ? ['0deg', '0deg'] : ['-9deg', '9deg'],
  });
  const coinHaloScale = coinPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.45],
  });
  const coinHaloOpacity = coinPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.6, 0],
  });
  const pulseScale = plusPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.75],
  });
  const pulseOpacity = plusPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.9, 0],
  });
  const valueScale = valuePop.interpolate({
    inputRange: [0, 1],
    outputRange: [1.28, 1],
  });

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('discover.coinBalanceA11y', { count: formatted })}
        hitSlop={6}
        onPress={onPress}
        onPressIn={() => press(0.94)}
        onPressOut={() => press(1)}
      >
        <View>
          <Animated.View
            pointerEvents="none"
            style={[
              glass ? styles.glowGlass : styles.glow,
              { opacity: glowOpacity },
            ]}
          />
          <LinearGradient
            colors={glass ? GLASS_COLORS : PILL_COLORS}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
            style={glass ? styles.chipGlass : styles.chip}
          >
            {/* Üstten vuran cam parlaması ve altta derinlik gölgesi. */}
            <LinearGradient
              colors={
                glass
                  ? ['rgba(255,255,255,0.2)', 'rgba(255,255,255,0)']
                  : ['rgba(255,255,255,0.34)', 'rgba(255,255,255,0)']
              }
              start={{ x: 0, y: 0 }}
              end={{ x: 0.4, y: 1 }}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <LinearGradient
              colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.28)']}
              start={{ x: 0, y: 0.4 }}
              end={{ x: 0.7, y: 1 }}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />

            <View style={{ width: coinSize, height: coinSize, alignItems: 'center', justifyContent: 'center' }}>
              <Animated.View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  width: coinSize,
                  height: coinSize,
                  borderRadius: coinSize / 2,
                  borderWidth: 1.5,
                  borderColor: 'rgba(255,214,102,0.9)',
                  opacity: coinHaloOpacity,
                  transform: [{ scale: coinHaloScale }],
                }}
              />
              <Animated.View style={{ transform: [{ scale: coinScale }, { rotate: coinRotate }] }}>
                <LinearGradient
                  colors={COIN_FACE}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[
                    styles.coinDisc,
                    { width: coinSize, height: coinSize, borderRadius: coinSize / 2 },
                  ]}
                >
                  <Ionicons
                    name="logo-bitcoin"
                    size={glass ? 15 : 13}
                    color={COIN_INK}
                  />
                </LinearGradient>
              </Animated.View>
            </View>

            <Animated.View
              style={[styles.valueRow, glass ? styles.valueRowGlass : null, { transform: [{ scale: valueScale }] }]}
            >
              <AppText numberOfLines={1} style={glass ? styles.valueGlass : styles.value}>
                {formatted}
              </AppText>
              <AppText numberOfLines={1} style={glass ? styles.unitGlass : styles.unit}>
                {t('wallet.coinUnit')}
              </AppText>
            </Animated.View>

            <View style={{ width: wrapSize, height: wrapSize, alignItems: 'center', justifyContent: 'center' }}>
              <Animated.View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  width: plusSize,
                  height: plusSize,
                  borderRadius: plusSize / 2,
                  borderWidth: 1.5,
                  borderColor: 'rgba(255,214,102,0.95)',
                  opacity: pulseOpacity,
                  transform: [{ scale: pulseScale }],
                }}
              />
              <LinearGradient
                colors={PLUS_FACE}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[
                  styles.addButton,
                  { width: plusSize, height: plusSize, borderRadius: plusSize / 2 },
                ]}
              >
                <Ionicons name="add" size={glass ? 16 : 14} color={PLUS_INK} />
              </LinearGradient>
            </View>

            {width > 0 ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.shine,
                  { opacity: glass ? 0.55 : 1 },
                  { transform: [{ rotate: '18deg' }, { translateX: shineTranslate }] },
                ]}
              />
            ) : null}
          </LinearGradient>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    glow: {
      position: 'absolute',
      top: -2,
      bottom: -2,
      left: -2,
      right: -2,
      borderRadius: radius.full,
      backgroundColor: 'rgba(244,114,182,0.36)',
      shadowColor: '#F472B6',
      shadowOpacity: 0.85,
      shadowRadius: 9,
      shadowOffset: { width: 0, height: 0 },
      elevation: 6,
    },
    glowGlass: {
      position: 'absolute',
      top: -2,
      bottom: -2,
      left: -2,
      right: -2,
      borderRadius: radius.full,
      backgroundColor: 'rgba(255,196,76,0.26)',
      shadowColor: '#FFC24A',
      shadowOpacity: 0.7,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 2 },
      elevation: 5,
    },
    chip: {
      height: 36,
      minWidth: 104,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingStart: 5,
      paddingEnd: 5,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.42)',
      overflow: 'hidden',
    },
    chipGlass: {
      height: 42,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      paddingStart: 5,
      paddingEnd: 5,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.34)',
      overflow: 'hidden',
      // Gölge şeklinin opak zemin üzerinden hesaplanması için (üstteki
      // degrade zaten örtüyor).
      backgroundColor: GLASS_COLORS[0],
      shadowColor: '#000000',
      shadowOpacity: 0.3,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
      elevation: 6,
    },
    coinDisc: {
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.5,
      borderColor: 'rgba(255,255,255,0.65)',
    },
    valueRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      maxWidth: 72,
      flexShrink: 1,
    },
    valueRowGlass: {
      gap: 4,
    },
    value: {
      fontSize: 14.5,
      lineHeight: 17,
      fontWeight: '900',
      color: '#FFFFFF',
      fontVariant: ['tabular-nums'],
      letterSpacing: -0.3,
      flexShrink: 1,
      textShadowColor: 'rgba(80,15,80,0.45)',
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 2,
    },
    valueGlass: {
      fontSize: 16.5,
      lineHeight: 20,
      fontWeight: '900',
      color: '#FFFFFF',
      fontVariant: ['tabular-nums'],
      letterSpacing: -0.3,
      flexShrink: 1,
      textShadowColor: 'rgba(0,0,0,0.4)',
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 2,
    },
    unit: {
      fontSize: 9.5,
      lineHeight: 11,
      fontWeight: '700',
      color: 'rgba(255,255,255,0.82)',
      marginTop: 2,
    },
    unitGlass: {
      fontSize: 10,
      lineHeight: 13,
      fontWeight: '800',
      letterSpacing: 0.2,
      color: 'rgba(255,255,255,0.78)',
      marginTop: 2,
    },
    addButton: {
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.7)',
    },
    shine: {
      position: 'absolute',
      top: -14,
      bottom: -14,
      width: 14,
      backgroundColor: 'rgba(255,255,255,0.38)',
    },
  })
);
