import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Animated, Dimensions, Easing, Platform, StyleSheet, View } from 'react-native';
import { colors, isDarkTheme } from '@/constants/theme';
import { useTheme } from '@/features/theme/ThemeProvider';

// Native splash'ı JS overlay hazır olana kadar açık tut (beyaz zemin, logo flash'ı yok).
void SplashScreen.preventAutoHideAsync();

// Android geliştirme modunda her yeniden yüklemede ~0,9 sn'lik açılış
// animasyonu test döngüsünü uzatmasın; üretim ve iOS görünümü aynı kalır.
const FAST_DEV_LAUNCH = __DEV__ && Platform.OS === 'android';

const RING = require('../../../assets/launch-ring.png');
const WORDMARK = require('../../../assets/launch-wordmark.png');

interface LaunchSplashProps {
  onFinish: () => void;
}

export function LaunchSplash({ onFinish }: LaunchSplashProps) {
  const { mode } = useTheme();
  // Wordmark koyu lacivert; koyu zeminde beyaza boyanmazsa görünmez kalır.
  const wordTint = isDarkTheme(mode) ? '#FFFFFF' : undefined;
  const [wordOpacity] = useState(() => new Animated.Value(0));
  const [wordScale] = useState(() => new Animated.Value(0.84));
  const [ringOpacity] = useState(() => new Animated.Value(0));
  const [ringScale] = useState(() => new Animated.Value(0.9));
  const [overlayOpacity] = useState(() => new Animated.Value(FAST_DEV_LAUNCH ? 0 : 1));

  const size = useMemo(() => {
    const { width, height } = Dimensions.get('window');
    return Math.min(Math.min(width, height) * 0.62, 300);
  }, []);

  useEffect(() => {
    if (FAST_DEV_LAUNCH) return undefined;
    // Oturaklı giriş: kelime markası hafif taşarak yerine oturur, halka arkadan tamamlar.
    // Süre kısa tutulur; uygulama hazırken açılış gereksiz beklemesin.
    const intro = Animated.sequence([
      Animated.parallel([
        Animated.timing(wordOpacity, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(wordScale, {
          toValue: 1,
          duration: 380,
          easing: Easing.out(Easing.back(1.35)),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(50),
          Animated.parallel([
            Animated.timing(ringOpacity, {
              toValue: 1,
              duration: 220,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(ringScale, {
              toValue: 1,
              duration: 420,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ]),
        ]),
      ]),
      Animated.delay(160),
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: 170,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    intro.start(({ finished }) => {
      if (finished) onFinish();
    });

    return () => {
      intro.stop();
    };
  }, [onFinish, overlayOpacity, ringOpacity, ringScale, wordOpacity, wordScale]);

  const handleLayout = useCallback(() => {
    SplashScreen.hide();
    if (FAST_DEV_LAUNCH) onFinish();
  }, [onFinish]);

  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        styles.overlay,
        { backgroundColor: colors.background, opacity: overlayOpacity },
      ]}
      onLayout={handleLayout}
    >
      <View style={{ width: size, height: size }}>
        <Animated.Image
          source={WORDMARK}
          resizeMode="contain"
          style={[
            { width: size, height: size, position: 'absolute', top: 0, left: 0 },
            { opacity: wordOpacity, transform: [{ scale: wordScale }], tintColor: wordTint },
          ]}
        />
        <Animated.Image
          source={RING}
          resizeMode="contain"
          style={[
            { width: size, height: size, position: 'absolute', top: 0, left: 0 },
            { opacity: ringOpacity, transform: [{ scale: ringScale }] },
          ]}
        />
      </View>
    </Animated.View>
  );
}

/**
 * Açılış kaplamasını kendi durumuyla yönetir. Kaplama bitince yalnızca bu
 * küçük bileşen yeniden çizilir; sağlayıcı ağacının tamamı gereksiz yere
 * yeniden render edilmez (kaplama kapanırken kare düşmesi/takılma olmaz).
 */
export function LaunchSplashHost() {
  const [done, setDone] = useState(false);
  const finish = useCallback(() => setDone(true), []);
  if (done) return null;
  return <LaunchSplash onFinish={finish} />;
}

const styles = StyleSheet.create({
  overlay: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
});
