import { MaterialCommunityIcons } from '@expo/vector-icons';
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
import { radius } from '@/constants/theme';
import { useReduceMotion } from '@/features/avatarBuilder/useReduceMotion';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';
import type { VipLevel } from '../types';

type CrestIcon = 'crown-outline' | 'crown' | 'diamond-stone';

interface VipWindowPalette {
  /** Ana metal degrade (4 duraklı). */
  colors: [string, string, string, string];
  locations: [number, number, number, number];
  /** İçe bindirilen zıt yönlü ikinci metal parlaklığı. */
  bevel: [string, string, string];
  bevelLocations: [number, number, number];
  gem: string;
  sparkle: string;
  glow: string;
  haloMax: number;
  crest: [string, string];
  crestIcon: CrestIcon;
  crestInk: string;
  shimmer: number;
}

/**
 * "Aurora Taç" VIP pencere çerçevesi: VIP üyelerin kişi kartı penceresi,
 * vitrin karosu, profil kapağı ve satın alma önizlemesi gibi yüzeylerini
 * saran katmanlı metalik çerçeve.
 *
 * Tasarım dili:
 *  - çift yönlü metal degrade (ana yüzey + zıt yönlü iç şev) gerçek metal gibi
 *    ışık kırar; koruyucu aydınlık ince çizgi içerik kenarına oturur,
 *  - köşelerde fasetli elmas taşlar, üst ortada seviye tacı/arması durur,
 *  - seviyeye göre metal ve taç değişir: Üye şampanya, Gümüş buzul, Altın
 *    sarı altın, Elit rose-altın-mor aurora,
 *  - native driver ile yavaş kayan ışık süpürmesi, nefes alan dış hale ve
 *    parıldayan yıldızlar çalışır; hareketi azalt/odak dışı/yüksek listelerde
 *    animasyon otomatik durur.
 * Çerçeve yalnızca görsel katmandır; dokunma davranışını değiştirmez.
 */
export const VIP_WINDOW_FRAME_PALETTE: Record<VipLevel, VipWindowPalette> = {
  member: {
    colors: ['#FBE7A1', '#D9A128', '#FFF3C4', '#C8901F'],
    locations: [0, 0.38, 0.64, 1],
    bevel: ['#FFF7DC', '#EAB949', '#B37E12'],
    bevelLocations: [0, 0.52, 1],
    gem: '#FFE08A',
    sparkle: '#FFE7A0',
    glow: '#F5C451',
    haloMax: 0.2,
    crest: ['#FFF3C4', '#E0A62C'],
    crestIcon: 'crown-outline',
    crestInk: '#3A2500',
    shimmer: 0.5,
  },
  silver: {
    colors: ['#FFFFFF', '#A7B6C9', '#F4F8FC', '#7E8DA3'],
    locations: [0, 0.38, 0.64, 1],
    bevel: ['#FFFFFF', '#E2E8F0', '#7C8BA1'],
    bevelLocations: [0, 0.5, 1],
    gem: '#DBEAFE',
    sparkle: '#E0F2FE',
    glow: '#CBD5E1',
    haloMax: 0.22,
    crest: ['#F8FAFC', '#94A3B8'],
    crestIcon: 'crown',
    crestInk: '#1E293B',
    shimmer: 0.52,
  },
  gold: {
    colors: ['#FFF1B8', '#F5B301', '#FFF8DC', '#D98E04'],
    locations: [0, 0.36, 0.62, 1],
    bevel: ['#FFF9E3', '#FFD54F', '#B77900'],
    bevelLocations: [0, 0.5, 1],
    gem: '#FFE08A',
    sparkle: '#FFF1B8',
    glow: '#F5B301',
    haloMax: 0.28,
    crest: ['#FFE48A', '#E09A00'],
    crestIcon: 'crown',
    crestInk: '#3B2500',
    shimmer: 0.58,
  },
  elite: {
    colors: ['#FFD1E8', '#F5C451', '#B79CFF', '#E84D9A'],
    locations: [0, 0.34, 0.66, 1],
    bevel: ['#FFE4F2', '#FFE08A', '#C4B5FD'],
    bevelLocations: [0, 0.5, 1],
    gem: '#FDE68A',
    sparkle: '#FDE68A',
    glow: '#F472B6',
    haloMax: 0.34,
    crest: ['#FFD1EA', '#8B5CF6'],
    crestIcon: 'diamond-stone',
    crestInk: '#2B0A3D',
    shimmer: 0.7,
  },
};

interface VipWindowFrameProps {
  level?: VipLevel | null;
  /** Kapatıldığında yalnızca boyut/yerleşim kabuğu kalır, çerçeve çizilmez. */
  enabled?: boolean;
  /** İçeriğin köşe yarıçapı; çerçeve bu değerin üstüne oturur. */
  radius?: number;
  thickness?: number;
  /** Işık süpürmesi/hale animasyonu; varsayılan açık, hareket azaltmada durur. */
  animated?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

// Paylaşılan animasyon saati: aynı ekrandaki tüm VIP çerçeveleri tek
// native-driver döngüsünü kullanır (JS/CPU maliyeti yok). Döngüler yalnızca
// çerçeve görünürken, ekran odaktayken ve hareketi azalt kapalıyken döner.
const sweep = new Animated.Value(0);
const pulse = new Animated.Value(0);
const twinkle = new Animated.Value(0);
let frameUsers = 0;
let frameLoops: Animated.CompositeAnimation[] = [];
let frameAnimationsRunning = false;

function resetFrameValues(): void {
  sweep.setValue(0);
  pulse.setValue(0);
  twinkle.setValue(0);
}

function startFrameLoops(): void {
  if (frameAnimationsRunning) return;
  frameAnimationsRunning = true;
  frameLoops = [
    Animated.loop(
      Animated.sequence([
        Animated.delay(1900),
        Animated.timing(sweep, {
          toValue: 1,
          duration: 3100,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(1400),
      ])
    ),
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
        Animated.timing(twinkle, {
          toValue: 1,
          duration: 1700,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(twinkle, {
          toValue: 0,
          duration: 1700,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    ),
  ];
  for (const loop of frameLoops) loop.start();
}

function stopFrameLoops(): void {
  if (!frameAnimationsRunning) return;
  frameAnimationsRunning = false;
  for (const loop of frameLoops) loop.stop();
  frameLoops = [];
}

function retainFrameLoops(): void {
  frameUsers += 1;
  startFrameLoops();
}

function releaseFrameLoops(): void {
  frameUsers = Math.max(0, frameUsers - 1);
  if (frameUsers === 0) {
    stopFrameLoops();
    resetFrameValues();
  }
}

const SPARKLE_INPUT = [0, 0.25, 0.5, 0.75, 1];
const SPARKLE_OPACITIES = [
  [0.25, 1, 0.35, 0.85, 0.25],
  [0.85, 0.25, 1, 0.35, 0.85],
  [0.35, 0.85, 0.25, 1, 0.35],
  [1, 0.35, 0.85, 0.25, 1],
  [0.5, 0.9, 0.3, 1, 0.5],
  [0.25, 0.9, 0.8, 0.25, 0.25],
];

interface SparkleSpot {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  size: number;
}

function sparkleSpots(level: VipLevel): SparkleSpot[] {
  if (level === 'elite') {
    return [
      { top: -5, left: 18, size: 5 },
      { top: -5, right: 18, size: 5 },
      { top: 22, left: -2, size: 4 },
      { top: 22, right: -2, size: 4 },
      { bottom: -5, left: 22, size: 5 },
      { bottom: -5, right: 22, size: 4 },
    ];
  }
  if (level === 'gold') {
    return [
      { top: -5, left: 18, size: 4 },
      { top: -5, right: 18, size: 4 },
      { bottom: -5, left: 20, size: 4 },
      { bottom: -5, right: 20, size: 3.5 },
    ];
  }
  return [
    { top: -4, left: 20, size: 3.5 },
    { top: -4, right: 20, size: 3.5 },
  ];
}

export function VipWindowFrame({
  level,
  enabled = true,
  radius: cornerRadius = radius.lg,
  thickness = 3,
  animated = true,
  style,
  children,
}: VipWindowFrameProps) {
  const motion = useDecorativeMotion();
  const reduceMotion = useReduceMotion();
  const [box, setBox] = useState({ width: 0, height: 0 });
  const activeLevel: VipLevel = level ?? 'member';
  const meta = VIP_WINDOW_FRAME_PALETTE[activeLevel] ?? VIP_WINDOW_FRAME_PALETTE.member;
  const isAnimated = enabled && animated && motion && !reduceMotion;

  useEffect(() => {
    if (!isAnimated) return undefined;
    retainFrameLoops();
    return () => releaseFrameLoops();
  }, [isAnimated]);

  if (!enabled) return <View style={style}>{children}</View>;

  const outerRadius = cornerRadius + thickness;
  const bevelBand =
    thickness >= 3 ? Math.max(1, Math.round(thickness * 0.3)) : 0;
  const baseBand = Math.max(1, thickness - bevelBand);
  const glowOpacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.08, meta.haloMax],
  });
  const glowScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.994, 1.024],
  });
  const bandWidth = Math.max(54, box.width * 0.42);
  const sweepTranslate = sweep.interpolate({
    inputRange: [0, 1],
    outputRange: [-bandWidth * 1.4, box.width + bandWidth * 0.6],
  });
  const sparkles = sparkleSpots(activeLevel);

  const content = (
    <View style={{ borderRadius: cornerRadius, overflow: 'hidden' }}>
      {children}
      {/* Metalin iç kenarına oturan ince aydınlık çizgi: çift çerçeve hissi. */}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: cornerRadius,
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.34)',
          },
        ]}
      />
    </View>
  );

  return (
    <View
      onLayout={(event) => {
        const width = Math.round(event.nativeEvent.layout.width);
        const height = Math.round(event.nativeEvent.layout.height);
        setBox((prev) =>
          prev.width === width && prev.height === height ? prev : { width, height }
        );
      }}
      style={[
        {
          borderRadius: outerRadius,
          shadowColor: meta.glow,
          shadowOpacity: activeLevel === 'elite' ? 0.62 : 0.48,
          shadowRadius: activeLevel === 'elite' ? 13 : 10,
          shadowOffset: { width: 0, height: 2 },
          elevation: 5,
        },
        style,
      ]}
    >
      {/* Nefes alan dış hale: çerçevenin arkasından taşan yumuşak ışıma. */}
      {isAnimated ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -4,
            left: -4,
            right: -4,
            bottom: -4,
            borderRadius: outerRadius + 4,
            backgroundColor: meta.glow,
            opacity: glowOpacity,
            transform: [{ scale: glowScale }],
          }}
        />
      ) : (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -2,
            left: -2,
            right: -2,
            bottom: -2,
            borderRadius: outerRadius + 2,
            backgroundColor: meta.glow,
            opacity: 0.12,
          }}
        />
      )}

      <LinearGradient
        colors={meta.colors}
        locations={meta.locations}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ borderRadius: outerRadius, padding: baseBand }}
      >
        {bevelBand > 0 ? (
          <LinearGradient
            colors={meta.bevel}
            locations={meta.bevelLocations}
            start={{ x: 1, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={{
              borderRadius: cornerRadius + bevelBand,
              padding: bevelBand,
            }}
          >
            {content}
          </LinearGradient>
        ) : (
          content
        )}
      </LinearGradient>

      {/* Köşe elmas yuvaları + üst ortada seviye tacı. */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={[styles.gemSeat, styles.cornerTopLeft]}>
          <View style={[styles.gemCore, { backgroundColor: meta.gem }]} />
          <View style={styles.gemShine} />
        </View>
        <View style={[styles.gemSeat, styles.cornerTopRight]}>
          <View style={[styles.gemCore, { backgroundColor: meta.gem }]} />
          <View style={styles.gemShine} />
        </View>
        <View style={[styles.gemSeat, styles.cornerBottomLeft]}>
          <View style={[styles.gemCore, { backgroundColor: meta.gem }]} />
          <View style={styles.gemShine} />
        </View>
        <View style={[styles.gemSeat, styles.cornerBottomRight]}>
          <View style={[styles.gemCore, { backgroundColor: meta.gem }]} />
          <View style={styles.gemShine} />
        </View>

        <View style={styles.crestWrap}>
          <View style={[styles.crestHalo, { backgroundColor: meta.glow, opacity: 0.35 }]} />
          <View style={styles.crestSeat}>
            <LinearGradient
              colors={meta.crest}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.crestFace}
            >
              <MaterialCommunityIcons
                name={meta.crestIcon}
                size={11}
                color={meta.crestInk}
              />
            </LinearGradient>
          </View>
        </View>

        {sparkles.map((spot, index) => {
          const opacity = twinkle.interpolate({
            inputRange: SPARKLE_INPUT,
            outputRange:
              SPARKLE_OPACITIES[(index + (activeLevel === 'elite' ? 0 : 1)) % SPARKLE_OPACITIES.length],
          });
          const scale = twinkle.interpolate({
            inputRange: [0, 0.5, 1],
            outputRange: [0.72, 1.18, 0.82],
          });
          return (
            <Animated.View
              key={index}
              style={{
                position: 'absolute',
                top: spot.top,
                bottom: spot.bottom,
                left: spot.left,
                right: spot.right,
                width: spot.size,
                height: spot.size,
                borderRadius: 1,
                backgroundColor: meta.sparkle,
                opacity: isAnimated ? opacity : 0.85,
                transform: [{ rotate: '45deg' }, { scale: isAnimated ? scale : 1 }],
              }}
            />
          );
        })}
      </View>

      {/* Yavaşça geçen cam parlaklığı: çerçevenin dışına taşmadan kırpılır. */}
      {isAnimated && box.width > 0 && box.height > 0 ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            borderRadius: outerRadius,
            overflow: 'hidden',
          }}
        >
          <Animated.View
            style={{
              position: 'absolute',
              top: -box.height * 0.25,
              bottom: -box.height * 0.25,
              left: 0,
              width: bandWidth,
              transform: [{ translateX: sweepTranslate }, { rotate: '18deg' }],
            }}
          >
            <LinearGradient
              colors={[
                'rgba(255,255,255,0)',
                `rgba(255,255,255,${meta.shimmer})`,
                'rgba(255,255,255,0)',
              ]}
              locations={[0, 0.5, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{ flex: 1 }}
            />
          </Animated.View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gemSeat: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: 'rgba(10,6,18,0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gemCore: {
    width: 6,
    height: 6,
    borderRadius: 1.2,
    borderWidth: 0.5,
    borderColor: 'rgba(255,255,255,0.85)',
    transform: [{ rotate: '45deg' }],
  },
  gemShine: {
    position: 'absolute',
    top: 2,
    left: 2.2,
    width: 2,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#FFFFFF',
  },
  cornerTopLeft: { top: -6, left: -6 },
  cornerTopRight: { top: -6, right: -6 },
  cornerBottomLeft: { bottom: -6, left: -6 },
  cornerBottomRight: { bottom: -6, right: -6 },
  crestWrap: {
    position: 'absolute',
    top: -13,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  crestHalo: {
    position: 'absolute',
    top: 1,
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  crestSeat: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(10,6,18,0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.42)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  crestFace: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
