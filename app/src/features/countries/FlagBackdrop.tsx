import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useReduceMotion } from '@/features/avatarBuilder/useReduceMotion';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';
import { flagImageUrl } from './flagImage';

/**
 * Profil kapağının ülkesi: seçilen ülkenin bayrağı karakterin arkasında durur.
 *
 * Düz bir bayrak görseli ekranda "kaplanmış sticker" gibi durur; referanstaki
 * etki kumaşın dalgalanmasından gelir. Bu bileşen görseli üç katmanla o havaya
 * sokar: (1) yavaşça yana kayan ve hafifçe büyümüş hâlde duran bayrak, (2) ters
 * yönde süzülen yumuşak ışık/gölge kıvrımları, (3) üstte parlama altta karartma.
 * Böylece karakterin ayakları da alt karartmanın içinde kalır ve okunur.
 *
 * Ağ yoksa, kod tanımsızsa ya da görsel 404 dönerse hiçbir şey çizmez; çağıran
 * taraf kendi gradyan zeminini göstermeye devam eder. Hareketi azalt açıksa
 * kıvrımlar sabit kalır, bayrak yine görünür.
 */

/** Kıvrım bantları: kart üzerinde soldan sağa ışık-gölge ritmini kurar. */
const FOLDS = [
  { left: '-8%', width: '34%', light: true, shift: 26 },
  { left: '24%', width: '20%', light: false, shift: 16 },
  { left: '46%', width: '30%', light: true, shift: -18 },
  { left: '74%', width: '26%', light: false, shift: -28 },
] as const;

export function FlagBackdrop({
  code,
  dark = false,
}: {
  /** ISO 3166-1 alfa-2 ülke kodu. */
  code: string | null | undefined;
  /** Koyu tema: kıvrımlar ve alt karartma güçlenir. */
  dark?: boolean;
}) {
  const uri = useMemo(() => flagImageUrl(code), [code]);
  const reduceMotion = useReduceMotion();
  // Bayrak dalgası yalnızca ekran odaktayken akar; arka plandaki sekmede durur.
  const decorative = useDecorativeMotion();
  const [drift] = useState(() => new Animated.Value(0));
  // Yüklenemeyen bayrak kodu hatırlanır; ülke değişince karşılaştırma
  // kendiliğinden boşa düşer ve yeni bayrak yeniden denenir.
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const failed = failedFor !== null && failedFor === uri;

  useEffect(() => {
    if (!uri || failed || reduceMotion || !decorative) {
      drift.stopAnimation();
      drift.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, {
          toValue: 1,
          duration: 7600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(drift, {
          toValue: 0,
          duration: 7600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [uri, failed, reduceMotion, decorative, drift]);

  if (!uri || failed) return null;

  // Görsel 1.07 ölçekle çizilir: yana kayınca kenar boşluğu asla görünmez.
  const flagTransform = [
    { translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [-7, 7] }) },
    { scale: drift.interpolate({ inputRange: [0, 1], outputRange: [1.07, 1.1] }) },
  ];

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {/* Dolgu katmanı: bayrağın kendisi bulanık ve kırpılmış hâlde zemini
          kaplar; böylece kenarlarda boşluk kalmaz. */}
      <Animated.View style={[StyleSheet.absoluteFill, { transform: flagTransform }]}>
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          blurRadius={28}
          cachePolicy="memory-disk"
          transition={220}
          onError={() => setFailedFor(uri)}
        />
      </Animated.View>

      {/* Asıl bayrak: oranı ne olursa olsun (Nepal, İsviçre, Katar…) tamamı
          görünür; `cover` kullanıldığında kısa kenarlar kırpılıp bayrak
          "yarım" kalıyordu. Kaydırma/ölçek yalnızca bulanık zeminde. */}
      <Image
        source={{ uri }}
        style={StyleSheet.absoluteFill}
        contentFit="contain"
        cachePolicy="memory-disk"
        transition={220}
      />

      {/* Kumaş kıvrımları: bayrağın ters yönünde süzülür, derinlik hissi verir. */}
      {FOLDS.map((fold, index) => (
        <Animated.View
          key={`${fold.left}-${index}`}
          style={[
            styles.fold,
            {
              left: fold.left,
              width: fold.width,
              transform: [
                {
                  translateX: drift.interpolate({
                    inputRange: [0, 1],
                    outputRange: [fold.shift, -fold.shift],
                  }),
                },
                { rotate: '-7deg' },
              ],
            },
          ]}
        >
          <LinearGradient
            colors={
              fold.light
                ? ['rgba(255,255,255,0)', dark ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.2)', 'rgba(255,255,255,0)']
                : ['rgba(18,8,24,0)', dark ? 'rgba(10,4,14,0.34)' : 'rgba(24,12,30,0.22)', 'rgba(18,8,24,0)']
            }
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      ))}

      {/* Üst parlama: bayrağın gök yüzüne bakan kısmı aydınlanır. */}
      <LinearGradient
        colors={
          dark
            ? ['rgba(255,255,255,0.14)', 'rgba(255,255,255,0)']
            : ['rgba(255,255,255,0.26)', 'rgba(255,255,255,0)']
        }
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '44%' }}
      />

      {/* Alt karartma: karakter ayaklarının zemini ve avatarın bindiği yer. */}
      <LinearGradient
        colors={
          dark
            ? ['rgba(6,3,10,0)', 'rgba(6,3,10,0.3)', 'rgba(6,3,10,0.52)']
            : ['rgba(24,10,26,0)', 'rgba(24,10,26,0.14)', 'rgba(24,10,26,0.3)']
        }
        pointerEvents="none"
        style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '52%' }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fold: {
    position: 'absolute',
    top: '-14%',
    bottom: '-14%',
  },
});
