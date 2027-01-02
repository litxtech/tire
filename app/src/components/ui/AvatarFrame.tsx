import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { useEffect, type ReactNode } from 'react';
import { Animated, AppState, Easing, StyleSheet, View } from 'react-native';
import { colors, radius } from '@/constants/theme';
import { getFrameAsset } from '@/features/frames/frameAssets';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';

export interface AvatarFrameStyle {
  design: string;
  imageUrl?: string | null;
}

interface Palette {
  colors: [string, string, string];
  weight: number;
  glow: number;
}

const DESIGN_PALETTES: Record<string, Palette> = {
  classic: { colors: ['#D8DEE6', '#F7F9FC', '#C3CBD6'], weight: 0.8, glow: 0 },
  bronze: { colors: ['#A8642A', '#F2C795', '#7A4318'], weight: 1, glow: 1 },
  silver: { colors: ['#8E99A8', '#F5F8FC', '#6C7686'], weight: 1, glow: 1 },
  gold: { colors: ['#C8901A', '#FFE29A', '#9C6E08'], weight: 1, glow: 1.2 },
  platinum: { colors: ['#9FB0C4', '#FFFFFF', '#7B8CA3'], weight: 1.15, glow: 1.4 },
  diamond: { colors: ['#6FD9FF', '#EAFBFF', '#3E7BFF'], weight: 1.2, glow: 1.6 },
  diamond_elite: { colors: ['#4169E8', '#BFD3FF', '#1B2C82'], weight: 1.25, glow: 1.8 },
  royal_vip: { colors: ['#7B3FF2', '#E9D5FF', '#3A1673'], weight: 1.3, glow: 2 },
  legend: { colors: ['#FF7A18', '#FFD36E', '#B33B00'], weight: 1.3, glow: 2 },
  sigo_black: { colors: ['#050508', '#5A5A66', '#000000'], weight: 1.35, glow: 1.6 },
  neon: { colors: ['#00E5FF', '#8A5BFF', '#00FFA3'], weight: 1.1, glow: 1.6 },
  sakura: { colors: ['#FF9DC6', '#FFE7F1', '#F06CA4'], weight: 1.05, glow: 1 },
  ocean: { colors: ['#067A9C', '#7DEBFF', '#0B4E66'], weight: 1.1, glow: 1.2 },
  midnight: { colors: ['#0B1B3A', '#D9B44A', '#050A18'], weight: 1.2, glow: 1.2 },
  vip_inferno: { colors: ['#FF5A1F', '#FFD36E', '#B3160A'], weight: 1.4, glow: 2.4 },
  vip_eclipse: { colors: ['#1B1622', '#FFE6A8', '#E3B341'], weight: 1.35, glow: 2.2 },
  vip_emerald: { colors: ['#0E8F68', '#D7FFF0', '#FFD76A'], weight: 1.4, glow: 2.4 },
  vip_empire: { colors: ['#D9142B', '#FFE6A8', '#8E0B17'], weight: 1.4, glow: 2.4 },
};

const VIP_DESIGNS = new Set(['vip_inferno', 'vip_eclipse', 'vip_emerald', 'vip_empire']);

// Paylaşılan animasyon saatleri: tüm çerçeveler aynı native-driver
// döngülerini kullanır, ek JS timer/CPU maliyeti oluşmaz.
const breathe = new Animated.Value(0);
const spin = new Animated.Value(0);
const counterSpin = new Animated.Value(0);
let animatedFrameUsers = 0;
let frameLoops: Animated.CompositeAnimation[] = [];
let animationsRunning = false;
let appStateSub: { remove: () => void } | null = null;

function resetFrameValues(): void {
  breathe.setValue(0);
  spin.setValue(0);
  counterSpin.setValue(0);
}

function startFrameAnimations(): void {
  if (animationsRunning) return;
  animationsRunning = true;
  frameLoops = [
    Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, {
          toValue: 1,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breathe, {
          toValue: 0,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    ),
    Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 18000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    ),
    Animated.loop(
      Animated.timing(counterSpin, {
        toValue: 1,
        duration: 13000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    ),
  ];
  for (const loop of frameLoops) loop.start();
  if (!appStateSub) {
    // Uygulama arka plana alınınca native sürücü animasyonu duraklatabilir;
    // öne dönüşte döngüler sıfırdan yeniden başlatılır.
    appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        if (animatedFrameUsers > 0) {
          stopFrameAnimations();
          resetFrameValues();
          startFrameAnimations();
        }
      } else {
        // Arka planda döngüler durur; öne dönüşte sıfırdan başlatılır.
        stopFrameAnimations();
      }
    });
  }
}

function stopFrameAnimations(): void {
  if (!animationsRunning) return;
  animationsRunning = false;
  for (const loop of frameLoops) loop.stop();
  frameLoops = [];
}

function retainFrameAnimations(): void {
  animatedFrameUsers += 1;
  startFrameAnimations();
}

function releaseFrameAnimations(): void {
  animatedFrameUsers = Math.max(0, animatedFrameUsers - 1);
  if (animatedFrameUsers === 0) {
    stopFrameAnimations();
    resetFrameValues();
  }
}

export function frameRingWidth(size: number, design: string | null | undefined): number {
  const palette = DESIGN_PALETTES[design ?? ''] ?? DESIGN_PALETTES.classic;
  return Math.max(2, Math.round(size * 0.05 * palette.weight));
}

interface AvatarFrameProps {
  /** null/undefined ise çerçeve çizilmez ve çocuk tam boyutta kalır. */
  frame: AvatarFrameStyle | null | undefined;
  size: number;
  children: (innerSize: number) => ReactNode;
}

/**
 * Profil fotoğrafının çevresine süslü çerçeve çizer. Yerel PNG çerçevelerde
 * avatar tam boyutta altta durur, şeffaf merkezli süslü halka üstüne bindirilir.
 * Animasyonlar yalnızca yeterince büyük avatarlarda çalışır (native driver,
 * yalnızca transform/opacity) — liste/küçük avatarlar sabit kalır.
 * VIP çerçeveleri; dönen ışık halesi, karşıt yönlü yörünge parıltıları ve
 * nabız gibi atan enerji halkasıyla daha gösterişli canlandırılır.
 */
export function AvatarFrame({ frame, size, children }: AvatarFrameProps) {
  const localAsset = frame ? getFrameAsset(frame.design) : null;
  const isVipDesign = Boolean(frame && VIP_DESIGNS.has(frame.design));
  const animated = localAsset !== null && size >= 56;
  // Paylaşılan çerçeve döngüleri yalnızca ekran odaktayken ve uygulama ön
  // plandayken döner; arka planda kalan sekme/sayfaların çerçeveleri durur.
  const motion = useDecorativeMotion();

  useEffect(() => {
    if (!animated || !motion) return;
    retainFrameAnimations();
    return () => releaseFrameAnimations();
  }, [animated, motion]);

  if (!frame) return <>{children(size)}</>;

  const palette = DESIGN_PALETTES[frame.design] ?? DESIGN_PALETTES.classic;

  if (localAsset) {
    const frameScale = breathe.interpolate({
      inputRange: [0, 1],
      outputRange: [1, isVipDesign ? 1.045 : 1.03],
    });
    const frameRotate = breathe.interpolate({
      inputRange: [0, 1],
      outputRange: isVipDesign ? ['-1.8deg', '1.8deg'] : ['-1.2deg', '1.2deg'],
    });
    const haloScale = breathe.interpolate({
      inputRange: [0, 1],
      outputRange: isVipDesign ? [0.96, 1.12] : [0.98, 1.1],
    });
    const haloOpacity = breathe.interpolate({
      inputRange: [0, 1],
      outputRange: isVipDesign ? [0.3, 0.78] : [0.14, 0.34],
    });
    const vipRingOpacity = breathe.interpolate({ inputRange: [0, 1], outputRange: [0.16, 0.7] });
    const sparkleSpin = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
    const orbitReverse = counterSpin.interpolate({ inputRange: [0, 1], outputRange: ['360deg', '0deg'] });
    const sparkleOpacity = breathe.interpolate({
      inputRange: [0, 1],
      outputRange: isVipDesign ? [0.4, 1] : [0.45, 1],
    });
    const sparkleSize = Math.max(10, Math.round(size * 0.17));
    const innerSize = Math.max(8, Math.round(size * localAsset.inner));
    const innerOffsetX = Math.round((size - innerSize) / 2 + size * (localAsset.offsetX ?? 0));
    const innerOffsetY = Math.round((size - innerSize) / 2 + size * (localAsset.offsetY ?? 0));

    const vipHaloInset = -Math.round(size * 0.07);
    const vipRingInset = -Math.round(size * 0.045);
    const orbitPad = Math.round(size * 0.03);
    const orbitSize = size + orbitPad * 2;
    const smallSparkle = Math.round(sparkleSize * 0.72);
    const tinySparkle = Math.round(sparkleSize * 0.58);

    return (
      <View style={{ width: size, height: size }}>
        {animated ? (
          <>
            <Animated.View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: isVipDesign ? vipHaloInset : -Math.round(size * 0.03),
                left: isVipDesign ? vipHaloInset : -Math.round(size * 0.03),
                right: isVipDesign ? vipHaloInset : -Math.round(size * 0.03),
                bottom: isVipDesign ? vipHaloInset : -Math.round(size * 0.03),
                borderRadius: size,
                overflow: 'hidden',
                opacity: haloOpacity,
                transform: isVipDesign
                  ? [{ scale: haloScale }, { rotate: sparkleSpin }]
                  : [{ scale: haloScale }],
              }}
            >
              {isVipDesign ? (
                <LinearGradient
                  colors={[palette.colors[0], palette.colors[1], palette.colors[2], palette.colors[0]]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
              ) : (
                <View style={{ flex: 1, backgroundColor: palette.colors[0] }} />
              )}
            </Animated.View>
            {isVipDesign ? (
              <Animated.View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  top: vipRingInset,
                  left: vipRingInset,
                  right: vipRingInset,
                  bottom: vipRingInset,
                  borderRadius: size,
                  borderWidth: Math.max(1.5, Math.round(size * 0.018)),
                  borderColor: palette.colors[1],
                  opacity: vipRingOpacity,
                  transform: [{ scale: haloScale }],
                }}
              />
            ) : null}
          </>
        ) : null}
        <View
          style={{
            position: 'absolute',
            top: innerOffsetY,
            left: innerOffsetX,
            width: innerSize,
            height: innerSize,
            borderRadius: radius.full,
            overflow: 'hidden',
            backgroundColor: colors.surfaceStrong,
          }}
        >
          {children(innerSize)}
        </View>
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: size,
            height: size,
            transform: animated ? [{ scale: frameScale }, { rotate: frameRotate }] : undefined,
          }}
        >
          <Image
            source={localAsset.image}
            contentFit="contain"
            cachePolicy="memory-disk"
            style={{ width: size, height: size }}
          />
        </Animated.View>
        {animated ? (
          <>
            <Animated.View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: size,
                height: size,
                opacity: sparkleOpacity,
                transform: [{ rotate: sparkleSpin }],
              }}
            >
              <Ionicons
                name="sparkles"
                size={sparkleSize}
                color={palette.colors[1]}
                style={{ position: 'absolute', top: -1, left: 0, right: 0, textAlign: 'center' }}
              />
              <Ionicons
                name="sparkles"
                size={Math.round(sparkleSize * 0.7)}
                color={palette.colors[0]}
                style={{ position: 'absolute', bottom: -1, left: 0, right: 0, textAlign: 'center' }}
              />
            </Animated.View>
            {isVipDesign ? (
              <>
                <Animated.View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    top: -orbitPad,
                    left: -orbitPad,
                    width: orbitSize,
                    height: orbitSize,
                    opacity: sparkleOpacity,
                    transform: [{ rotate: sparkleSpin }],
                  }}
                >
                  <Ionicons
                    name="sparkles"
                    size={sparkleSize}
                    color="#FFFFFF"
                    style={{ position: 'absolute', top: 0, left: 0, right: 0, textAlign: 'center' }}
                  />
                  <Ionicons
                    name="star"
                    size={smallSparkle}
                    color={palette.colors[1]}
                    style={{
                      position: 'absolute',
                      top: Math.round(orbitSize / 2 - smallSparkle / 2),
                      right: 0,
                    }}
                  />
                  <Ionicons
                    name="sparkles"
                    size={tinySparkle}
                    color={palette.colors[0]}
                    style={{ position: 'absolute', bottom: 0, left: 0, right: 0, textAlign: 'center' }}
                  />
                  <Ionicons
                    name="diamond"
                    size={tinySparkle}
                    color={palette.colors[1]}
                    style={{
                      position: 'absolute',
                      top: Math.round(orbitSize / 2 - tinySparkle / 2),
                      left: 0,
                    }}
                  />
                </Animated.View>
                <Animated.View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    top: -orbitPad,
                    left: -orbitPad,
                    width: orbitSize,
                    height: orbitSize,
                    opacity: sparkleOpacity,
                    transform: [{ rotate: orbitReverse }],
                  }}
                >
                  <Ionicons
                    name="star"
                    size={smallSparkle}
                    color="#FFF6D6"
                    style={{
                      position: 'absolute',
                      top: Math.round(orbitSize / 2 - smallSparkle / 2),
                      left: 0,
                    }}
                  />
                  <Ionicons
                    name="sparkles"
                    size={tinySparkle}
                    color={palette.colors[1]}
                    style={{ position: 'absolute', top: 0, left: 0, right: 0, textAlign: 'center' }}
                  />
                  <Ionicons
                    name="star"
                    size={tinySparkle}
                    color={palette.colors[0]}
                    style={{
                      position: 'absolute',
                      top: Math.round(orbitSize / 2 - tinySparkle + 2),
                      right: 1,
                    }}
                  />
                </Animated.View>
              </>
            ) : null}
          </>
        ) : null}
      </View>
    );
  }

  const ring = frameRingWidth(size, frame.design);
  const innerSize = Math.max(size - ring * 2, 8);
  const glow = palette.glow > 0 ? Math.round(ring * palette.glow * 1.6) : 0;

  return (
    <View style={{ width: size, height: size }}>
      {glow > 0 ? (
        <LinearGradient
          colors={[palette.colors[0], palette.colors[1], 'rgba(255,255,255,0)']}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -glow,
            left: -glow,
            right: -glow,
            bottom: -glow,
            borderRadius: radius.full,
            opacity: 0.24,
          }}
        />
      ) : null}
      <LinearGradient
        colors={palette.colors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          width: size,
          height: size,
          borderRadius: radius.full,
          padding: ring,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: '100%',
            height: '100%',
            borderRadius: radius.full,
            overflow: 'hidden',
          }}
        >
          {children(innerSize)}
        </View>
      </LinearGradient>
      {frame.imageUrl ? (
        <Image
          source={{ uri: frame.imageUrl }}
          contentFit="contain"
          cachePolicy="memory-disk"
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        />
      ) : null}
    </View>
  );
}
