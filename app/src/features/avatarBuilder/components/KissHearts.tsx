import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Animated, View } from 'react-native';

/**
 * Öpücükle uçan kalpler: karakter öpücük attığında elinin/dudağının olduğu
 * noktadan sağ yukarı doğru dağılarak yükselen küçük kalpler.
 *
 * Tek bir `burst` değeri (0 → 1) tüm kalpleri sürer; her kalp farklı bir
 * gecikmeyle (`delay`) başlar, yay çizerek açılır, büyüyüp küçülerek söner.
 * Tüm hareketler transform/opacity üzerinden native driver ile çalışır;
 * bileşen yalnızca öpücük anında takılı kalır, bitince sökülür.
 */

interface KissHeartsProps {
  /** Kalplerin doğduğu nokta (kapak kartı koordinatı, dp). */
  x: number;
  y: number;
  /** 0 → 1 ilerleme değeri (yaklaşık 1.5 sn). */
  burst: Animated.Value;
}

/** Kalp başına: yatay/dikey uçuş (dp), gecikme (0..1), boy, renk, eğim. */
const HEARTS = [
  { dx: 24, dy: -32, delay: 0.0, size: 13, color: '#FF5C93', rotate: -14 },
  { dx: 50, dy: -46, delay: 0.1, size: 17, color: '#FF7FAE', rotate: 10 },
  { dx: 10, dy: -50, delay: 0.2, size: 11, color: '#FF9BC0', rotate: -6 },
  { dx: 66, dy: -34, delay: 0.28, size: 12, color: '#FF6E9F', rotate: 16 },
  { dx: 38, dy: -54, delay: 0.36, size: 15, color: '#FF4F8B', rotate: -10 },
] as const;

/** Kalbin tek uçuşta `burst` üzerinde kapladığı aralık. */
const FLIGHT = 0.42;

export function KissHearts({ x, y, burst }: KissHeartsProps) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}>
      {HEARTS.map((heart, index) => {
        const start = heart.delay;
        const end = Math.min(1, start + FLIGHT);
        const travel = burst.interpolate({
          inputRange: [start, end],
          outputRange: [0, 1],
          extrapolate: 'clamp',
        });
        const opacity = burst.interpolate({
          inputRange: [start, start + 0.06, Math.max(start + 0.07, end - 0.1), end],
          outputRange: [0, 1, 1, 0],
          extrapolate: 'clamp',
        });
        return (
          <Animated.View
            key={index}
            style={{
              position: 'absolute',
              left: x - heart.size / 2,
              top: y - heart.size / 2,
              opacity,
              transform: [
                { translateX: travel.interpolate({ inputRange: [0, 1], outputRange: [0, heart.dx] }) },
                { translateY: travel.interpolate({ inputRange: [0, 1], outputRange: [0, heart.dy] }) },
                {
                  scale: travel.interpolate({
                    inputRange: [0, 0.3, 0.75, 1],
                    outputRange: [0.2, 1.15, 1, 0.7],
                  }),
                },
                {
                  rotate: travel.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0deg', `${heart.rotate}deg`],
                  }),
                },
              ],
            }}
          >
            <MaterialCommunityIcons name="heart" size={heart.size} color={heart.color} />
          </Animated.View>
        );
      })}
    </View>
  );
}
