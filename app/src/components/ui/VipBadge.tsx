import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { Animated, AppState, Easing, View, type StyleProp, type ViewStyle } from 'react-native';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';
import { AppText } from './AppText';
import { VIP_COLORS, VIP_GOLD_GRADIENT } from '@/features/vip/vipTheme';

type VipBadgeSize = 'xs' | 'sm' | 'md';

interface VipBadgeProps {
  size?: VipBadgeSize;
  /** Yalnızca taç ikonu göster (dar alanlar için). */
  iconOnly?: boolean;
  /** Profil gibi öne çıkan yerlerde parıltı/ışık animasyonu (native driver). */
  animated?: boolean;
  style?: StyleProp<ViewStyle>;
}

const SIZES: Record<VipBadgeSize, { icon: number; font: number; padH: number; padV: number; gap: number }> = {
  xs: { icon: 9, font: 8, padH: 4, padV: 1, gap: 2 },
  sm: { icon: 11, font: 9, padH: 6, padV: 2, gap: 3 },
  md: { icon: 14, font: 12, padH: 9, padV: 3, gap: 4 },
};

// Tek paylaşılan animasyon saati: aynı ekrandaki tüm animasyonlu VIP
// rozetleri tek native-driver döngüsünü kullanır (JS/CPU yükü yok). Döngüler
// yalnızca animasyonlu rozet ekranda varken ve uygulama ön plandayken çalışır.
const pulse = new Animated.Value(0);
const shimmer = new Animated.Value(0);
const sparkleSpin = new Animated.Value(0);
let vipBadgeUsers = 0;
let vipLoops: Animated.CompositeAnimation[] = [];
let vipAnimationsRunning = false;
let vipAppStateSub: { remove: () => void } | null = null;

function resetVipValues(): void {
  pulse.setValue(0);
  shimmer.setValue(0);
  sparkleSpin.setValue(0);
}

function startVipAnimations(): void {
  if (vipAnimationsRunning) return;
  vipAnimationsRunning = true;
  vipLoops = [
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    ),
    Animated.loop(
      Animated.timing(shimmer, {
        toValue: 1,
        duration: 2300,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    ),
    Animated.loop(
      Animated.timing(sparkleSpin, {
        toValue: 1,
        duration: 6500,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    ),
  ];
  for (const loop of vipLoops) loop.start();
  if (!vipAppStateSub) {
    // Uygulama arka plana alınınca döngüler durur; öne dönüşte sıfırdan başlar.
    vipAppStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        if (vipBadgeUsers > 0) {
          stopVipAnimations();
          resetVipValues();
          startVipAnimations();
        }
      } else {
        stopVipAnimations();
      }
    });
  }
}

function stopVipAnimations(): void {
  if (!vipAnimationsRunning) return;
  vipAnimationsRunning = false;
  for (const loop of vipLoops) loop.stop();
  vipLoops = [];
}

function retainVipAnimations(): void {
  vipBadgeUsers += 1;
  startVipAnimations();
}

function releaseVipAnimations(): void {
  vipBadgeUsers = Math.max(0, vipBadgeUsers - 1);
  if (vipBadgeUsers === 0) {
    stopVipAnimations();
    resetVipValues();
  }
}

/**
 * Sunucu doğrulamalı VIP rozeti. Yalnızca `get_vip_flags` VIP döndürdüğünde
 * gösterilmelidir; bileşen kendi başına yetki kontrolü yapmaz.
 */
export function VipBadge({ size = 'sm', iconOnly = false, animated = false, style }: VipBadgeProps) {
  const dims = SIZES[size];

  // Paylaşılan VIP rozet döngüleri yalnızca ekran odaktayken ve uygulama ön
  // plandayken döner; arka plana kalan sayfalardaki rozetler durur.
  const motion = useDecorativeMotion();

  useEffect(() => {
    if (!animated || !motion) return undefined;
    retainVipAnimations();
    return () => releaseVipAnimations();
  }, [animated, motion]);

  const badge = (
    <LinearGradient
      colors={[...VIP_GOLD_GRADIENT]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: dims.gap,
        paddingHorizontal: iconOnly ? dims.padV + 1 : dims.padH,
        paddingVertical: dims.padV,
        borderRadius: 999,
        borderWidth: animated ? 1.2 : 1,
        borderColor: animated ? 'rgba(255,246,214,0.85)' : 'rgba(255,255,255,0.35)',
        alignSelf: 'flex-start',
        overflow: animated ? 'hidden' : 'visible',
      }}
    >
      {animated ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -8,
            bottom: -8,
            width: 24,
            backgroundColor: 'rgba(255,255,255,0.62)',
            transform: [
              {
                translateX: shimmer.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-36, 170],
                }),
              },
              { rotate: '18deg' },
            ],
          }}
        />
      ) : null}
      <MaterialCommunityIcons name="crown" size={dims.icon} color={VIP_COLORS.goldInk} />
      {iconOnly ? null : (
        <View>
          <AppText
            style={{
              color: VIP_COLORS.goldInk,
              fontSize: dims.font,
              fontWeight: '800',
              letterSpacing: 0.8,
            }}
          >
            VIP
          </AppText>
        </View>
      )}
    </LinearGradient>
  );

  if (!animated) {
    return style ? <View style={style}>{badge}</View> : badge;
  }

  const badgeScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] });
  const sparkleRotate = sparkleSpin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const sparkleOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] });
  const bigSparkleSize = Math.round(dims.icon * 1.1);
  const smallSparkleSize = Math.round(dims.icon * 0.75);

  return (
    <View style={[{ alignSelf: 'flex-start' }, style]}>
      <Animated.View style={{ transform: [{ scale: badgeScale }] }}>
        {badge}
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -8,
            end: -9,
            width: bigSparkleSize + 4,
            height: bigSparkleSize + 4,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: sparkleOpacity,
            transform: [{ rotate: sparkleRotate }],
          }}
        >
          <Ionicons name="sparkles" size={bigSparkleSize} color="#FFF6D6" />
        </Animated.View>
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: -6,
            start: -7,
            width: smallSparkleSize + 4,
            height: smallSparkleSize + 4,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: sparkleOpacity,
            transform: [{ rotate: sparkleRotate }],
          }}
        >
          <Ionicons name="sparkles" size={smallSparkleSize} color="#FFFFFF" />
        </Animated.View>
      </Animated.View>
    </View>
  );
}
