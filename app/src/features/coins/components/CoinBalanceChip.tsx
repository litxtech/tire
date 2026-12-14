import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { radius, themedStyles } from '@/constants/theme';
import { useI18n } from '@/i18n';

interface CoinBalanceChipProps {
  /** Toplam coin bakiyesi; henüz yüklenmediyse null. */
  coins: number | null;
  onPress: () => void;
}

/**
 * Keşfet ve Liste başlığındaki coin bakiyesi düğmesi. Dokununca satın alma
 * sayfası açılır; bakiye her odaklanmada tazelenir. Katmanlı altın gradyan,
 * nefes alan ışıma, parlama süpürmesi, ışıltı ve "+" halkası ile başlığın
 * en canlı, teşvik edici öğesi olur.
 */
export function CoinBalanceChip({ coins, onPress }: CoinBalanceChipProps) {
  const { t, formatNumber } = useI18n();
  const formatted = coins === null ? '—' : formatNumber(coins);

  const [width, setWidth] = useState(0);
  const [scale] = useState(() => new Animated.Value(1));
  const [shine] = useState(() => new Animated.Value(0));
  const [twinkle] = useState(() => new Animated.Value(0));
  const [glow] = useState(() => new Animated.Value(0));
  const [plusPulse] = useState(() => new Animated.Value(0));
  const [valuePop] = useState(() => new Animated.Value(1));
  const prevFormattedRef = useRef(formatted);

  useEffect(() => {
    const shineLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(900),
        Animated.timing(shine, {
          toValue: 1,
          duration: 1500,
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
    const twinkleLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(twinkle, {
          toValue: 1,
          duration: 1000,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(twinkle, {
          toValue: 0.2,
          duration: 1000,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    // Altın halesi yavaşça parlayıp söner; başlıkta gözü hep üzerinde tutar.
    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, {
          toValue: 1,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(glow, {
          toValue: 0,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    // "+" düğmesinden dışa yayılan halka: bakiye yükleme çağrısı.
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(plusPulse, {
          toValue: 1,
          duration: 1100,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(plusPulse, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
        Animated.delay(1400),
      ])
    );
    shineLoop.start();
    twinkleLoop.start();
    glowLoop.start();
    pulseLoop.start();
    return () => {
      shineLoop.stop();
      twinkleLoop.stop();
      glowLoop.stop();
      pulseLoop.stop();
    };
  }, [glow, plusPulse, shine, twinkle]);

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
      speed: 34,
      bounciness: 5,
    }).start();
  };

  const shineTranslate = shine.interpolate({
    inputRange: [0, 1],
    outputRange: [-46, width + 24],
  });
  const glowOpacity = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [0.35, 0.95],
  });
  const pulseScale = plusPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.5],
  });
  const pulseOpacity = plusPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.8, 0],
  });
  const valueScale = valuePop.interpolate({
    inputRange: [0, 1],
    outputRange: [1.32, 1],
  });

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('discover.coinBalanceA11y', { count: formatted })}
        hitSlop={6}
        onPress={onPress}
        onPressIn={() => press(0.95)}
        onPressOut={() => press(1)}
      >
        <View>
          <Animated.View
            pointerEvents="none"
            style={[styles.glow, { opacity: glowOpacity }]}
          />
          <LinearGradient
            colors={['#FFF8E1', '#FFD34D', '#F09400']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
            style={styles.chip}
          >
            {/* Üstten vuran cam parlaması ve altta derinlik gölgesi. */}
            <LinearGradient
              colors={['rgba(255,255,255,0.62)', 'rgba(255,255,255,0)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0.45, y: 1 }}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <LinearGradient
              colors={['rgba(120,64,0,0)', 'rgba(110,58,0,0.32)']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 0.7, y: 1 }}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <LinearGradient
              colors={['#7A4D00', '#331E00']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.coinIcon}
            >
              <Ionicons name="disc" size={15} color="#FFE082" />
            </LinearGradient>
            <Animated.View
              style={[styles.valueRow, { transform: [{ scale: valueScale }] }]}
            >
              <AppText numberOfLines={1} style={styles.value}>
                {formatted}
              </AppText>
              <Animated.View pointerEvents="none" style={{ opacity: twinkle }}>
                <Ionicons name="sparkles" size={10} color="#8A5600" />
              </Animated.View>
            </Animated.View>
            <View style={styles.addWrap}>
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.pulseRing,
                  { opacity: pulseOpacity, transform: [{ scale: pulseScale }] },
                ]}
              />
              <LinearGradient
                colors={['#4A2E00', '#1F1200']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.addButton}
              >
                <Ionicons name="add" size={15} color="#FFE9AD" />
              </LinearGradient>
            </View>

            {width > 0 ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.shine,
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
      backgroundColor: 'rgba(255,190,26,0.30)',
      shadowColor: '#FFB300',
      shadowOpacity: 0.9,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 0 },
      elevation: 6,
    },
    chip: {
      height: 40,
      minWidth: 100,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingStart: 6,
      paddingEnd: 5,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.85)',
      overflow: 'hidden',
    },
    coinIcon: {
      width: 27,
      height: 27,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: 'rgba(255,214,120,0.7)',
    },
    valueRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      maxWidth: 86,
    },
    value: {
      fontSize: 15,
      fontWeight: '800',
      color: '#3A2200',
      fontVariant: ['tabular-nums'],
      letterSpacing: -0.3,
    },
    addWrap: {
      width: 26,
      height: 26,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pulseRing: {
      position: 'absolute',
      width: 26,
      height: 26,
      borderRadius: 13,
      borderWidth: 1.5,
      borderColor: 'rgba(255,245,214,0.95)',
    },
    addButton: {
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    shine: {
      position: 'absolute',
      top: -12,
      bottom: -12,
      width: 20,
      backgroundColor: 'rgba(255,255,255,0.5)',
    },
  })
);
