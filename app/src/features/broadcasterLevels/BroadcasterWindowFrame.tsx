import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { radius as themeRadius } from '@/constants/theme';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';
import { broadcasterPalette } from './palettes';

/**
 * Paylaşılan süs animasyonları: tüm yayıncı pencereleri aynı native-driver
 * döngülerini kullanır; ekran odakta değilken veya arka planda durur.
 */
const pulse = new Animated.Value(0);
const sweep = new Animated.Value(0);
let activeUsers = 0;
let loops: Animated.CompositeAnimation[] = [];

function startLoops(): void {
  if (loops.length > 0) return;
  loops = [
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    ),
    Animated.loop(
      Animated.sequence([
        Animated.delay(1200),
        Animated.timing(sweep, {
          toValue: 1,
          duration: 2600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(sweep, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    ),
  ];
  for (const loop of loops) loop.start();
}

function stopLoops(): void {
  for (const loop of loops) loop.stop();
  loops = [];
  pulse.setValue(0);
  sweep.setValue(0);
}

function useSharedFrameMotion(active: boolean): void {
  useEffect(() => {
    if (!active) return undefined;
    activeUsers += 1;
    if (activeUsers === 1) startLoops();
    return () => {
      activeUsers = Math.max(0, activeUsers - 1);
      if (activeUsers === 0) stopLoops();
    };
  }, [active]);
}

interface BroadcasterWindowFrameProps {
  level?: string | null;
  /** Kapatıldığında yalnızca yerleşim kabuğu kalır, çerçeve çizilmez. */
  enabled?: boolean;
  /** İçeriğin köşe yarıçapı; çerçeve bu değerin üstüne oturur. */
  radius?: number;
  thickness?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/**
 * Kadın yayıncı seviyesine göre kişi penceresini saran modern çerçeve:
 * kademeye özel canlı degrade boru hattı, iç beyaz çizgi, koyu iç gölge
 * ayrımı, kenarda kayan ışık parıltısı ve köşelerde parlayan elmas taşlar.
 * Yumuşak blur/gölge yerine net ve belirgin bir pencere çerçevesi çizer.
 */
export function BroadcasterWindowFrame({
  level,
  enabled = true,
  radius: cornerRadius = themeRadius.lg,
  thickness = 3.2,
  style,
  children,
}: BroadcasterWindowFrameProps) {
  const motion = useDecorativeMotion();
  const active = enabled && Boolean(level) && motion;
  useSharedFrameMotion(active);
  const [boxWidth, setBoxWidth] = useState(0);

  if (!enabled || !level) return <View style={style}>{children}</View>;

  const palette = broadcasterPalette(level);
  const outerRadius = cornerRadius + thickness;
  const gemOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] });
  const glintX = sweep.interpolate({
    inputRange: [0, 1],
    outputRange: [-56, Math.max(80, boxWidth + 56)],
  });

  return (
    <View
      onLayout={(event) => {
        const next = Math.round(event.nativeEvent.layout.width);
        setBoxWidth((prev) => (prev === next ? prev : next));
      }}
      style={[{ borderRadius: outerRadius }, style]}
    >
      <LinearGradient
        colors={palette.colors}
        locations={[0, 0.34, 0.68, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          borderRadius: outerRadius,
          padding: thickness,
          overflow: 'hidden',
        }}
      >
        <View
          style={{
            borderRadius: cornerRadius,
            overflow: 'hidden',
            borderWidth: 1,
            borderColor: 'rgba(12,8,20,0.28)',
          }}
        >
          {children}
        </View>
        {/* Degrade kenarın içine oturan net beyaz çizgi: çerçeveyi gölgeden ayırır. */}
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              borderRadius: outerRadius,
              borderWidth: 1.2,
              borderColor: 'rgba(255,255,255,0.55)',
            },
          ]}
        />
        {boxWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.glint,
              {
                height: thickness + 1.5,
                opacity: gemOpacity,
                transform: [{ translateX: glintX }],
              },
            ]}
          />
        ) : null}
      </LinearGradient>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Animated.View
          style={[
            styles.gem,
            styles.gemTopLeft,
            {
              backgroundColor: palette.gem,
              borderColor: palette.colors[0],
              shadowColor: palette.glow,
              opacity: gemOpacity,
            },
          ]}
        />
        <Animated.View
          style={[
            styles.gemSmall,
            styles.gemTopRight,
            {
              backgroundColor: palette.gem,
              borderColor: palette.colors[2],
              shadowColor: palette.glow,
              opacity: gemOpacity,
            },
          ]}
        />
        <Animated.View
          style={[
            styles.gemSmall,
            styles.gemBottomLeft,
            {
              backgroundColor: palette.gem,
              borderColor: palette.colors[1],
              shadowColor: palette.glow,
              opacity: gemOpacity,
            },
          ]}
        />
        <Animated.View
          style={[
            styles.gem,
            styles.gemBottomRight,
            {
              backgroundColor: palette.gem,
              borderColor: palette.colors[3],
              shadowColor: palette.glow,
              opacity: gemOpacity,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  glint: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 44,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.95)',
  },
  gem: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 2.4,
    borderWidth: 1.6,
    transform: [{ rotate: '45deg' }],
    shadowOpacity: 0.7,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 0 },
    elevation: 3,
  },
  gemSmall: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderRadius: 1.8,
    borderWidth: 1.4,
    transform: [{ rotate: '45deg' }],
    shadowOpacity: 0.6,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 0 },
    elevation: 2,
  },
  gemTopLeft: { top: -4, left: -4 },
  gemTopRight: { top: -3, right: -3 },
  gemBottomLeft: { bottom: -3, left: -3 },
  gemBottomRight: { bottom: -4, right: -4 },
});
