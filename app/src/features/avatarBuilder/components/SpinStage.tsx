import * as Haptics from 'expo-haptics';
import { useState, type ReactNode } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
  type PanResponderInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, type ThemeMode } from '@/constants/theme';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';

/**
 * Karakteri parmağıyla çevirme (turntable) sarmalayıcısı.
 *
 * Neden serbest 360° değil de sınırlı dönüş: karakter tek açılı katmanlı
 * PNG'lerden çiziliyor; 90°'ye yaklaşınca görsel kâğıt gibi incelir ve arkası
 * yoktur. Bu yüzden açı ±42°'de tutulur, sınır dışında yumuşak direnç (lastik
 * bant) verilir ve parmak kalktığında en yakın açıya yaylanarak durur.
 *
 * Dönüş görünümü bilerek 3B DEĞİL, 2B yatay daralmadır: dönüş açısı θ iken
 * izdüşüm genişliği cos θ'dır. Daha önce burada `perspective + rotateY`
 * kullanılıyordu; iOS bu 3B katmanı ayrı bir dokuya düzleştirip ölçeklediği
 * için içindeki karakter (ve canlı klip) Android'e göre bulanık görünüyordu.
 * Yalnızca 2B transform (scaleX/scale) kullanınca katman doğrudan ekrana
 * çizilir, karakter her iki platformda da net kalır.
 *
 * Akıcılık: sürükleme boyunca yalnızca Animated.Value.setValue + native driver
 * ile transform güncellenir; hiçbir karede React render'ı tetiklenmez. "Öne dön"
 * düğmesi ve açı rozeti gibi arayüz öğeleri sadece parmak
 * kalktığında güncellenir.
 */

/** Tam açığa ulaşmak için gereken yatay sürükleme mesafesi (dp). */
const RANGE = 170;
/** Görünür dönüş sınırı (derece). */
const MAX_DEG = 42;
/** Sınır aşımında direnç katsayısı (1 = serbest, 0 = duvar). */
const SOFT = 0.28;

interface SpinController {
  value: Animated.Value;
  responder: PanResponderInstance;
  reset: () => void;
}

function createSpin(settle: (deg: number) => void): SpinController {
  const value = new Animated.Value(0);
  // JS tarafındaki ayna: native driver çalışırken değeri güvenilir okumanın
  // tek yolu budur (yaylanma hâlâ sürüyor olabilir).
  const s = { cur: 0, rest: 0, base: 0, ticked: false };

  function springTo(target: number, velocity: number) {
    s.rest = target;
    s.cur = target;
    Animated.spring(value, {
      toValue: target,
      velocity,
      friction: 7,
      tension: 78,
      useNativeDriver: true,
    }).start();
    settle(Math.round((target / RANGE) * MAX_DEG));
  }

  const responder = PanResponder.create({
    // Dokunma (tık) çocukta kalsın: karaktere vurup zıplatma bozulmasın.
    onStartShouldSetPanResponderCapture: () => false,
    // Yalnızca yataya benzeyen hareketi kap; dikey kaydırma ScrollView'da kalsın.
    onMoveShouldSetPanResponderCapture: (_evt, g) =>
      Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    // Jestin ortasında kaydırıcı geri almasın: yarım kalan sürükleme takılır.
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      s.base = s.rest;
      s.ticked = false;
      // Yaylanmanın ortasında yakalandıysa gerçek değeri native taraftan al.
      value.stopAnimation((current) => {
        s.base = current;
        s.rest = current;
        s.cur = current;
      });
    },
    onPanResponderMove: (_evt, g) => {
      const raw = s.base + g.dx;
      const next =
        raw > RANGE
          ? RANGE + (raw - RANGE) * SOFT
          : raw < -RANGE
            ? -RANGE + (raw + RANGE) * SOFT
            : raw;
      s.cur = next;
      if (!s.ticked && Math.abs(raw) > RANGE + 12) {
        s.ticked = true;
        void Haptics.selectionAsync().catch(() => undefined);
      }
      value.setValue(next);
    },
    onPanResponderRelease: (_evt, g) => {
      springTo(Math.max(-RANGE, Math.min(RANGE, s.cur)), g.vx * 0.5);
    },
    onPanResponderTerminate: () => {
      springTo(Math.max(-RANGE, Math.min(RANGE, s.cur)), 0);
    },
  });

  return {
    value,
    responder,
    reset: () => springTo(0, 0),
  };
}

interface SpinStageProps {
  children: ReactNode;
  /** Sahne kutusuyla aynı boyda olmalı (ör. flex: 1 veya absoluteFill). */
  style?: StyleProp<ViewStyle>;
}

export function SpinStage({ children, style }: SpinStageProps) {
  const { t } = useI18n();
  const { mode } = useTheme();
  const [angle, setAngle] = useState(0);
  const [spin] = useState(() => createSpin(setAngle));

  // Dönüşün 2B karşılığı: ±MAX_DEG'de yatay izdüşüm cos(MAX_DEG) ≈ 0.743.
  // 3B perspective/rotateY kullanılmaz (bkz. dosya başı: iOS bulanıklığı).
  const cosMax = Math.cos((MAX_DEG * Math.PI) / 180);
  const scaleX = spin.value.interpolate({
    inputRange: [-RANGE, 0, RANGE],
    outputRange: [cosMax, 1, cosMax],
    extrapolate: 'clamp',
  });
  // Dönüşte hafif derinlik: kenarda çok az küçülür, baskı gibi durmasın.
  const depth = spin.value.interpolate({
    inputRange: [-RANGE, 0, RANGE],
    outputRange: [0.985, 1, 0.985],
  });
  const angled = Math.abs(angle) > 8;

  return (
    <View pointerEvents="box-none" style={style}>
      <View pointerEvents="box-none" {...spin.responder.panHandlers} style={StyleSheet.absoluteFill}>
        <Animated.View
          pointerEvents="box-none"
          style={[
            StyleSheet.absoluteFill,
            { transform: [{ scaleX }, { scale: depth }] },
          ]}
        >
          {children}
        </Animated.View>
      </View>

      {/* "Karakteri parmağınla çevir" ilk kullanım ipucu kaldırıldı: jest kendi
          kendini anlatıyor; yalnızca karakter döndürüldüyse "öne dön" görünür. */}
      {angled ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('character.spinReset')}
          onPress={spin.reset}
          hitSlop={6}
          style={({ pressed }) => [
            pill(mode),
            { position: 'absolute', bottom: 6, right: 6 },
            pressed ? { opacity: 0.7 } : null,
          ]}
        >
          <AppText style={{ fontSize: 10.5, fontWeight: '800', color: colors.textSecondary }}>
            {`${angle > 0 ? '↺' : '↻'} ${Math.abs(angle)}° · ${t('character.spinReset')}`}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Sahne çiziminin üstünde okunabilen yarı saydam kapsül. Renkler tema
 * değiştiğinde güncellendiği için modül sabiti değil fonksiyon: `colors`
 * nesnesi yerinde değiştiriliyor, sabit yakalansaydı eski palette kalırdı.
 */
function pill(mode: ThemeMode): ViewStyle {
  return {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: mode === 'dark' ? 'rgba(18,18,18,0.86)' : 'rgba(255,255,255,0.88)',
  };
}
