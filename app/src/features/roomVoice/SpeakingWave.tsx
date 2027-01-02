import { memo, useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { colors } from '@/constants/theme';

/**
 * Konuşma göstergesi: yanıp sönen modern ses ekolayzeri.
 *
 * Her çubuk farklı süre ve tepe noktasıyla yukarı-aşağı salınır; böylece
 * hepsi aynı anda zıplamaz, gerçek bir ses dalgası hissi verir. Animasyon
 * yalnızca `active && motion` iken döner; hareket azaltma açıkken veya ekran
 * odakta değilken çubuklar sabit kalır (pil/ısı dostu).
 */
interface SpeakingWaveProps {
  /** Animasyon çalışsın mı? (konuşma + ekran ön planda) */
  motion?: boolean;
  /** Çubuğun maksimum yüksekliği (dp). */
  height?: number;
  /** Tek çubuğun genişliği (dp). */
  barWidth?: number;
  /** Çubuklar arası boşluk (dp). */
  gap?: number;
}

const BAR_PATTERNS = [
  { min: 0.34, mid: 0.62, max: 0.9, duration: 360 },
  { min: 0.44, mid: 0.78, max: 1, duration: 460 },
  { min: 0.3, mid: 0.66, max: 0.94, duration: 310 },
  { min: 0.4, mid: 0.72, max: 1, duration: 520 },
  { min: 0.32, mid: 0.58, max: 0.86, duration: 400 },
] as const;

export const SpeakingWave = memo(function SpeakingWave({
  motion = true,
  height = 16,
  barWidth = 3,
  gap = 2,
}: SpeakingWaveProps) {
  const [bars] = useState(() =>
    BAR_PATTERNS.map((pattern) => new Animated.Value(pattern.min))
  );

  useEffect(() => {
    if (!motion) {
      bars.forEach((value, index) => {
        value.stopAnimation();
        value.setValue(BAR_PATTERNS[index].min);
      });
      return undefined;
    }
    bars.forEach((value, index) => value.setValue(BAR_PATTERNS[index].min));
    const loops = bars.map((value, index) => {
      const { min, mid, max, duration } = BAR_PATTERNS[index];
      return Animated.loop(
        Animated.sequence([
          Animated.timing(value, {
            toValue: max,
            duration: duration * 0.42,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(value, {
            toValue: mid,
            duration: duration * 0.26,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(value, {
            toValue: min,
            duration: duration * 0.32,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ])
      );
    });
    const animation = Animated.parallel(loops);
    animation.start();
    return () => {
      animation.stop();
      bars.forEach((value, index) => {
        value.stopAnimation();
        value.setValue(BAR_PATTERNS[index].min);
      });
    };
  }, [bars, motion]);

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.row, { height, gap }]}
    >
      {bars.map((value, index) => (
        <Animated.View
          key={index}
          style={{
            width: barWidth,
            height,
            borderRadius: barWidth,
            backgroundColor:
              index % 2 === 0 ? colors.lobbyLive : colors.lobbyGlowAlt,
            transformOrigin: '50% 100%',
            transform: [{ scaleY: value }],
          }}
        />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
});
