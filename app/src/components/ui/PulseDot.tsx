import { memo, useEffect, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';

/** Nabız gibi büyüyüp sönen nokta; görüşmede/busy durumu için. */
export const PulseDot = memo(function PulseDot({ size = 6, color }: { size?: number; color: string }) {
  const [progress] = useState(() => new Animated.Value(0));
  // Nabız döngüsü yalnızca ekran odaktayken ve uygulama ön plandayken döner
  // (arka planda kalan sekme/sayfalarda ısınma ve pil tüketimi olmaz).
  const foreground = useDecorativeMotion();

  useEffect(() => {
    if (!foreground) {
      progress.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(progress, {
          toValue: 1,
          duration: 1100,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(progress, { toValue: 0, duration: 0, useNativeDriver: true }),
        Animated.delay(150),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [foreground, progress]);

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={[
          {
            position: 'absolute',
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: color,
            opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
            transform: [
              { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) },
            ],
          },
        ]}
      />
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />
    </View>
  );
});
