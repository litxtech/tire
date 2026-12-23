import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { radius, themedStyles } from '@/constants/theme';
import { useI18n } from '@/i18n';

// Coin çipindeki altın dille aynı aile; başlıkta yan yana modern bir ikili olur.
const GOLD_PILL = ['#FFF3C4', '#FFD34D', '#F2A400'] as const;
const GOLD_INK = '#3A2200';
const GOLD_DEEP = '#7A4D00';

interface StarEntryButtonProps {
  onPress: () => void;
}

/**
 * SIGO STAR giriş düğmesi. Altın gradyan hap içinde nabız atan yıldız simgesi,
 * "SIGO STAR" yazısı, parlama süpürmesi ve nefes alan altın halesiyle başlığın
 * coin çipiyle uyumlu canlı bir kısayoludur.
 */
export function StarEntryButton({ onPress }: StarEntryButtonProps) {
  const { t } = useI18n();
  const [width, setWidth] = useState(0);
  const [scale] = useState(() => new Animated.Value(1));
  const [shine] = useState(() => new Animated.Value(0));
  const [glow] = useState(() => new Animated.Value(0));
  const [twinkle] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const shineLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(1700),
        Animated.timing(shine, {
          toValue: 1,
          duration: 1200,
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
    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, {
          toValue: 1,
          duration: 1700,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(glow, {
          toValue: 0,
          duration: 1700,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    const twinkleLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(twinkle, {
          toValue: 1,
          duration: 700,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(twinkle, {
          toValue: 0,
          duration: 700,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    shineLoop.start();
    glowLoop.start();
    twinkleLoop.start();
    return () => {
      shineLoop.stop();
      glowLoop.stop();
      twinkleLoop.stop();
    };
  }, [glow, shine, twinkle]);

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
    outputRange: [-34, width + 16],
  });
  const glowOpacity = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [0.35, 0.9],
  });
  const starScale = twinkle.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.2],
  });
  const starRotate = twinkle.interpolate({
    inputRange: [0, 1],
    outputRange: ['-10deg', '10deg'],
  });

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('star.featured.title')}
        hitSlop={6}
        onPress={onPress}
        onPressIn={() => press(0.94)}
        onPressOut={() => press(1)}
      >
        <View>
          <Animated.View pointerEvents="none" style={[styles.glow, { opacity: glowOpacity }]} />
          <LinearGradient
            colors={GOLD_PILL}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
            style={styles.chip}
          >
            <LinearGradient
              colors={['rgba(255,255,255,0.55)', 'rgba(255,255,255,0)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0.4, y: 1 }}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <LinearGradient
              colors={['rgba(120,64,0,0)', 'rgba(110,58,0,0.3)']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 0.7, y: 1 }}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <Animated.View style={{ transform: [{ scale: starScale }, { rotate: starRotate }] }}>
              <Ionicons name="star" size={15} color={GOLD_INK} />
            </Animated.View>
            <View style={styles.labelCol}>
              <AppText numberOfLines={1} style={styles.kicker}>
                SIGO
              </AppText>
              <AppText numberOfLines={1} style={styles.label}>
                STAR
              </AppText>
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
      backgroundColor: 'rgba(255,190,26,0.3)',
      shadowColor: '#FFB300',
      shadowOpacity: 0.85,
      shadowRadius: 7,
      shadowOffset: { width: 0, height: 0 },
      elevation: 5,
    },
    chip: {
      height: 36,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 9,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.85)',
      overflow: 'hidden',
    },
    labelCol: {
      alignItems: 'flex-start',
      justifyContent: 'center',
      gap: 0,
    },
    kicker: {
      fontSize: 7,
      lineHeight: 8.5,
      fontWeight: '800',
      letterSpacing: 1.1,
      color: GOLD_DEEP,
    },
    label: {
      fontSize: 11,
      lineHeight: 12.5,
      fontWeight: '900',
      letterSpacing: 0.4,
      color: GOLD_INK,
    },
    shine: {
      position: 'absolute',
      top: -14,
      bottom: -14,
      width: 14,
      backgroundColor: 'rgba(255,255,255,0.5)',
    },
  })
);
