import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { Animated, AppState, Easing, View, type StyleProp, type ViewStyle } from 'react-native';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';
import { AppText } from './AppText';
import { useI18n } from '@/i18n';

type RichBadgeSize = 'xs' | 'sm' | 'md';

interface RichBadgeProps {
  size?: RichBadgeSize;
  /** Yalnızca para ikonu göster (dar alanlar için). */
  iconOnly?: boolean;
  /** Zengin etiketi daima animasyonludur; kapatmak için false verilebilir. */
  animated?: boolean;
  style?: StyleProp<ViewStyle>;
}

const SIZES: Record<RichBadgeSize, { icon: number; font: number; padH: number; padV: number; gap: number }> = {
  xs: { icon: 10, font: 8.5, padH: 5, padV: 2, gap: 2.5 },
  sm: { icon: 12, font: 10, padH: 7, padV: 2.5, gap: 3 },
  md: { icon: 15, font: 12.5, padH: 10, padV: 4, gap: 4 },
};

// Kırmızı/yakut zenginlik teması: altın çerçeve + derin yakut gövde.
const RICH_GRADIENT = ['#FF6B5E', '#E11D48', '#A3123F', '#7C0A2C'] as const;
const RICH_RIM_GRADIENT = ['#FFF6D5', '#F4C15A', '#FFE7A6', '#D99A2B'] as const;
const RICH_BORDER = 'rgba(255,220,150,0.9)';
const RICH_INK = '#FFF8EC';
const RICH_GOLD = '#FFD86B';

// Tek paylaşılan animasyon saati: ekrandaki tüm Zengin etiketleri aynı
// native-driver döngülerini paylaşır (JS/CPU yükü yok). Döngüler yalnızca
// animasyonlu rozet ekranda varken ve uygulama ön plandayken çalışır.
const pulse = new Animated.Value(0);
const sheen = new Animated.Value(0);
const coinBob = new Animated.Value(0);
const twinkle = new Animated.Value(0);
let richBadgeUsers = 0;
let richLoops: Animated.CompositeAnimation[] = [];
let richAnimationsRunning = false;
let richAppStateSub: { remove: () => void } | null = null;

function resetRichValues(): void {
  pulse.setValue(0);
  sheen.setValue(0);
  coinBob.setValue(0);
  twinkle.setValue(0);
}

function startRichAnimations(): void {
  if (richAnimationsRunning) return;
  richAnimationsRunning = true;
  richLoops = [
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1300,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1300,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    ),
    // Parlama süpürmesi döngünün ilk ~1/3'ünde eğik akar, kalanında rozet sakin dinlenir.
    Animated.loop(
      Animated.timing(sheen, {
        toValue: 1,
        duration: 3000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    ),
    Animated.loop(
      Animated.sequence([
        Animated.timing(coinBob, {
          toValue: 1,
          duration: 640,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(coinBob, {
          toValue: 0,
          duration: 640,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    ),
    Animated.loop(
      Animated.timing(twinkle, {
        toValue: 1,
        duration: 3600,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    ),
  ];
  for (const loop of richLoops) loop.start();
  if (!richAppStateSub) {
    // Uygulama arka plana alınınca döngüler durur; öne dönüşte sıfırdan başlar.
    richAppStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        if (richBadgeUsers > 0) {
          stopRichAnimations();
          resetRichValues();
          startRichAnimations();
        }
      } else {
        stopRichAnimations();
      }
    });
  }
}

function stopRichAnimations(): void {
  if (!richAnimationsRunning) return;
  richAnimationsRunning = false;
  for (const loop of richLoops) loop.stop();
  richLoops = [];
}

function retainRichAnimations(): void {
  richBadgeUsers += 1;
  startRichAnimations();
}

function releaseRichAnimations(): void {
  richBadgeUsers = Math.max(0, richBadgeUsers - 1);
  if (richBadgeUsers === 0) {
    stopRichAnimations();
    resetRichValues();
  }
}

/**
 * 2.800 coin ve üzeri paket alan kullanıcıların profili/liste kartında
 * gösterilen animasyonlu "Zengin" etiketi. Sunucu doğrulanmış `isRich`
 * bayrağına göre gösterilmelidir; bileşen kendi başına yetki kontrolü yapmaz.
 */
export function RichBadge({ size = 'sm', iconOnly = false, animated = true, style }: RichBadgeProps) {
  const { t } = useI18n();
  const dims = SIZES[size];
  const label = t('rich.badge');

  // Paylaşılan rozet döngüleri yalnızca ekran odaktayken ve uygulama ön
  // plandayken döner; arka plana kalan sayfalardaki rozetler durur.
  const motion = useDecorativeMotion();

  useEffect(() => {
    if (!animated || !motion) return undefined;
    retainRichAnimations();
    return () => releaseRichAnimations();
  }, [animated, motion]);

  // Parlama bandı, yazı uzunluğuna göre tahmini rozet genişliğini aşıp sağdan çıkar.
  const estimatedWidth = Math.round(
    dims.padH * 2 +
      dims.icon +
      (iconOnly ? 0 : dims.gap + label.length * dims.font * 0.62 + Math.max(8, dims.font) + 4)
  );
  const sheenX = sheen.interpolate({
    inputRange: [0, 0.36, 1],
    outputRange: [-64, estimatedWidth + 40, estimatedWidth + 40],
  });

  const pill = (
    <LinearGradient
      colors={[...RICH_GRADIENT]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: dims.gap,
        paddingHorizontal: iconOnly ? dims.padV + 1 : dims.padH,
        paddingVertical: dims.padV,
        borderRadius: 999,
        borderWidth: animated ? 0 : 1,
        borderColor: RICH_BORDER,
        alignSelf: 'flex-start',
        overflow: 'hidden',
      }}
    >
      {animated ? (
        <>
          {/* Cam yüzey: üst yarıda yumuşak ışık, altta hafif iç gölge */}
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(255,255,255,0.46)', 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0)']}
            locations={[0, 0.55, 1]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 0.62 }}
            style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}
          />
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(70,0,22,0)', 'rgba(70,0,22,0.34)']}
            start={{ x: 0.5, y: 0.4 }}
            end={{ x: 0.5, y: 1 }}
            style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}
          />
          {/* Metalik parlama: yumuşak omuzlu, parlak çekirdekli eğik bant */}
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: -12,
              bottom: -12,
              left: 0,
              width: 46,
              transform: [{ translateX: sheenX }, { rotate: '20deg' }],
            }}
          >
            <LinearGradient
              colors={[
                'rgba(255,255,255,0)',
                'rgba(255,255,255,0.16)',
                'rgba(255,255,255,0.82)',
                'rgba(255,255,255,0.16)',
                'rgba(255,255,255,0)',
              ]}
              locations={[0, 0.32, 0.5, 0.68, 1]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={{ flex: 1 }}
            />
          </Animated.View>
        </>
      ) : null}
      <Animated.View
        style={
          animated
            ? {
                transform: [
                  {
                    translateY: coinBob.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.9, -1.5],
                    }),
                  },
                  {
                    rotate: coinBob.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['-10deg', '10deg'],
                    }),
                  },
                ],
              }
            : undefined
        }
      >
        <MaterialCommunityIcons name="cash-multiple" size={dims.icon} color={RICH_GOLD} />
      </Animated.View>
      {iconOnly ? null : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <AppText
            numberOfLines={1}
            style={{
              color: RICH_INK,
              fontSize: dims.font,
              fontWeight: '800',
              letterSpacing: 0.5,
              textShadowColor: 'rgba(120,0,25,0.55)',
              textShadowOffset: { width: 0, height: 1 },
              textShadowRadius: 1.5,
            }}
          >
            {label}
          </AppText>
          {animated ? (
            <Animated.View
              pointerEvents="none"
              style={{
                opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }),
                transform: [
                  {
                    scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1.14] }),
                  },
                ],
              }}
            >
              <Ionicons name="sparkles" size={Math.max(7, dims.font - 1)} color="#FFE9A8" />
            </Animated.View>
          ) : null}
        </View>
      )}
    </LinearGradient>
  );

  // Altın çerçeve: düz kenarlık yerine ışık yansıtan metalik gradyan çerçeve.
  const badge = animated ? (
    <LinearGradient
      colors={[...RICH_RIM_GRADIENT]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ borderRadius: 999, padding: 1.2, alignSelf: 'flex-start', overflow: 'hidden' }}
    >
      {pill}
    </LinearGradient>
  ) : (
    pill
  );

  if (!animated) {
    return style ? <View style={[{ alignSelf: 'flex-start' }, style]}>{badge}</View> : badge;
  }

  const badgeScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] });
  const bigFlare = Math.round(dims.icon * 1.2);
  const smallFlare = Math.round(dims.icon * 0.85);

  // İki dış pırıltı sırayla parlar: önce sağ üst, sonra sol alt.
  const starAOpacity = twinkle.interpolate({
    inputRange: [0, 0.06, 0.12, 0.18, 0.24, 1],
    outputRange: [0, 0.75, 1, 0.75, 0, 0],
  });
  const starAScale = twinkle.interpolate({
    inputRange: [0, 0.12, 0.24, 1],
    outputRange: [0.3, 1.2, 0.3, 0.3],
  });
  const starARotate = twinkle.interpolate({
    inputRange: [0, 0.24, 1],
    outputRange: ['0deg', '90deg', '90deg'],
  });
  const starBOpacity = twinkle.interpolate({
    inputRange: [0, 0.4, 0.46, 0.52, 0.58, 0.64, 1],
    outputRange: [0, 0, 0.75, 1, 0.75, 0, 0],
  });
  const starBScale = twinkle.interpolate({
    inputRange: [0, 0.4, 0.52, 0.64, 1],
    outputRange: [0.3, 0.3, 1, 0.3, 0.3],
  });
  const starBRotate = twinkle.interpolate({
    inputRange: [0, 0.4, 0.64, 1],
    outputRange: ['0deg', '0deg', '90deg', '90deg'],
  });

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
            width: bigFlare + 4,
            height: bigFlare + 4,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: starAOpacity,
            transform: [{ scale: starAScale }, { rotate: starARotate }],
          }}
        >
          <Ionicons name="sparkles" size={bigFlare} color="#FFEFC2" />
        </Animated.View>
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: -6,
            start: -7,
            width: smallFlare + 4,
            height: smallFlare + 4,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: starBOpacity,
            transform: [{ scale: starBScale }, { rotate: starBRotate }],
          }}
        >
          <Ionicons name="sparkles" size={smallFlare} color="#FFFFFF" />
        </Animated.View>
      </Animated.View>
    </View>
  );
}
