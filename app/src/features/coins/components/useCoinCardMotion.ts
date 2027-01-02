import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';

interface CoinCardMotionOptions {
  /** Kart görünür durumda mı? Modal kapalıyken giriş animasyonu sıfırlanır. */
  active?: boolean;
  /** Öne çıkan kartlarda parlama (shine) ve nabız (glow) döngüsü açılır. */
  highlighted?: boolean;
  /** Izgara/listedeki sıra: giriş animasyonu kademeli (stagger) başlar. */
  index?: number;
}

/**
 * Coin paket kartlarının ortak hareket dili.
 *
 * - `enter`: kademeli giriş (opaklık + yukarı kayma + hafif büyüme). Sayfa
 *   görünür olduğunda yeniden oynar; StrictMode çift efekti güvenlidir çünkü
 *   temizlemede durdurulmaz, her çalışmada önceki animasyon durdurulup baştan
 *   başlatılır.
 * - `press`: basılı tutarken yumuşak küçülme, bırakınca yayla geri dönüş.
 * - `shine` / `glow` / `float`: yalnızca dekoratif harekete izin verildiğinde
 *   (ekran odakta + uygulama ön planda) ve kart aktifken çalışan döngüler.
 */
export function useCoinCardMotion({
  active = true,
  highlighted = false,
  index = 0,
}: CoinCardMotionOptions = {}) {
  const decorative = useDecorativeMotion();
  const motionActive = decorative && active;

  const [enter] = useState(() => new Animated.Value(0));
  const [press] = useState(() => new Animated.Value(1));
  const [shine] = useState(() => new Animated.Value(0));
  const [glow] = useState(() => new Animated.Value(0));
  const [float] = useState(() => new Animated.Value(0));
  const enterRef = useRef<Animated.CompositeAnimation | null>(null);

  // Kademeli giriş: her açılışta kartlar sırayla belirir.
  useEffect(() => {
    if (!active) {
      enterRef.current?.stop();
      enter.setValue(0);
      return;
    }
    enterRef.current?.stop();
    enter.setValue(0);
    const delay = Math.min(index, 8) * 55;
    const animation = Animated.timing(enter, {
      toValue: 1,
      duration: 420,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    enterRef.current = animation;
    animation.start();
  }, [active, enter, index]);

  // Öne çıkan kartta ışık süzülmesi ve arka plan nabzı.
  useEffect(() => {
    if (!motionActive || !highlighted) {
      shine.setValue(0);
      glow.setValue(0);
      return undefined;
    }
    const shineLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(1050),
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
    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, {
          toValue: 1,
          duration: 1500,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(glow, {
          toValue: 0,
          duration: 1500,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    shineLoop.start();
    glowLoop.start();
    return () => {
      shineLoop.stop();
      glowLoop.stop();
    };
  }, [motionActive, highlighted, shine, glow]);

  // Yüzen coin filigranı (tüm kartlarda, dekoratif hareket açıkken).
  useEffect(() => {
    if (!motionActive) {
      float.setValue(0);
      return undefined;
    }
    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, {
          toValue: 1,
          duration: 1500,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(float, {
          toValue: 0,
          duration: 1500,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    floatLoop.start();
    return () => floatLoop.stop();
  }, [motionActive, float]);

  const onPressIn = useCallback(() => {
    Animated.spring(press, {
      toValue: 0.955,
      speed: 30,
      bounciness: 0,
      useNativeDriver: true,
    }).start();
  }, [press]);

  const onPressOut = useCallback(() => {
    Animated.spring(press, {
      toValue: 1,
      speed: 20,
      bounciness: 8,
      useNativeDriver: true,
    }).start();
  }, [press]);

  /** Ölçek: giriş büyümesi × basma küçülmesi (tek transform değeri). */
  const scale = useMemo(
    () =>
      Animated.multiply(
        enter.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }),
        press
      ),
    [enter, press]
  );

  return {
    enter,
    press,
    shine,
    glow,
    float,
    motionActive,
    scale,
    onPressIn,
    onPressOut,
  };
}
