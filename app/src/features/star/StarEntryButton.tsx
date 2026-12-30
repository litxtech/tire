import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { radius, themedStyles } from '@/constants/theme';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';
import { useI18n } from '@/i18n';

// Şeker tonlu gradyan: pembe → lila geçişi başlıkta coin çipinin yeni
// şeker renk ailesiyle uyumlu, yumuşak ve modern bir ikili kurar.
const SWEET_PILL = ['#FFE4F4', '#FFA1DA', '#B9A0FF'] as const;
const SWEET_INK = '#4A1355';
const SWEET_DEEP = '#7A1F6E';

interface StarEntryButtonProps {
  onPress: () => void;
}

/**
 * SIGO STAR giriş düğmesi. Şeker tonlu gradyan hap içinde hafifçe sallanan
 * yıldız simgesi, etrafında pırıldayan minik ışık, yavaş süpüren parlama ve
 * nefes alan pembe halesiyle başlığın en tatlı kısayoludur.
 */
export function StarEntryButton({ onPress }: StarEntryButtonProps) {
  const { t } = useI18n();
  const [width, setWidth] = useState(0);
  const [scale] = useState(() => new Animated.Value(1));
  const [shine] = useState(() => new Animated.Value(0));
  const [glow] = useState(() => new Animated.Value(0));
  const [twinkle] = useState(() => new Animated.Value(0));
  const [sparkle] = useState(() => new Animated.Value(0));
  // Süs döngüleri yalnızca ekran odaktayken ve uygulama ön plandayken döner.
  const motionActive = useDecorativeMotion();

  useEffect(() => {
    if (!motionActive) return undefined;
    const shineLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(2200),
        Animated.timing(shine, {
          toValue: 1,
          duration: 1400,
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
    // Hale yumuşakça büyüyüp küçülür: pembenin tatlı nefesi.
    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, {
          toValue: 1,
          duration: 1500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(glow, {
          toValue: 0,
          duration: 1500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    // Yıldız aşağı-yukarı süzülür ve hafifçe sağa-sola salınır.
    const twinkleLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(twinkle, {
          toValue: 1,
          duration: 850,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(twinkle, {
          toValue: 0,
          duration: 850,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    // Minik ışık noktası ayrı ritimde pırıldar.
    const sparkleLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(sparkle, {
          toValue: 1,
          duration: 520,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(sparkle, {
          toValue: 0,
          duration: 760,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    shineLoop.start();
    glowLoop.start();
    twinkleLoop.start();
    sparkleLoop.start();
    return () => {
      shineLoop.stop();
      glowLoop.stop();
      twinkleLoop.stop();
      sparkleLoop.stop();
    };
  }, [glow, shine, sparkle, twinkle, motionActive]);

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
    outputRange: [-34, width + 16],
  });
  const glowOpacity = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.92],
  });
  const glowScale = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [0.94, 1.06],
  });
  const starScale = twinkle.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.12],
  });
  const starRotate = twinkle.interpolate({
    inputRange: [0, 1],
    outputRange: ['-8deg', '8deg'],
  });
  const starLift = twinkle.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -2],
  });
  const sparkleOpacity = sparkle.interpolate({
    inputRange: [0, 1],
    outputRange: [0.15, 1],
  });
  const sparkleScale = sparkle.interpolate({
    inputRange: [0, 1],
    outputRange: [0.5, 1.15],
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
          <Animated.View
            pointerEvents="none"
            style={[styles.glow, { opacity: glowOpacity, transform: [{ scale: glowScale }] }]}
          />
          <LinearGradient
            colors={SWEET_PILL}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
            style={styles.chip}
          >
            <LinearGradient
              colors={['rgba(255,255,255,0.6)', 'rgba(255,255,255,0)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0.4, y: 1 }}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <LinearGradient
              colors={['rgba(120,30,110,0)', 'rgba(120,30,110,0.18)']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 0.7, y: 1 }}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <View style={styles.starWrap}>
              <Animated.View
                style={{
                  transform: [
                    { translateY: starLift },
                    { scale: starScale },
                    { rotate: starRotate },
                  ],
                }}
              >
                <Ionicons name="star" size={15} color={SWEET_INK} />
              </Animated.View>
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.sparkle,
                  { opacity: sparkleOpacity, transform: [{ scale: sparkleScale }] },
                ]}
              />
            </View>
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
      backgroundColor: 'rgba(255,143,208,0.36)',
      shadowColor: '#FF7AC8',
      shadowOpacity: 0.85,
      shadowRadius: 8,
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
    starWrap: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    sparkle: {
      position: 'absolute',
      top: -1,
      right: -3,
      width: 4,
      height: 4,
      borderRadius: 2,
      backgroundColor: '#FFFFFF',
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
      color: SWEET_DEEP,
    },
    label: {
      fontSize: 11,
      lineHeight: 12.5,
      fontWeight: '900',
      letterSpacing: 0.4,
      color: SWEET_INK,
    },
    shine: {
      position: 'absolute',
      top: -14,
      bottom: -14,
      width: 14,
      backgroundColor: 'rgba(255,255,255,0.55)',
    },
  })
);
