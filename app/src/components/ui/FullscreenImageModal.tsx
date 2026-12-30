import { Ionicons } from '@expo/vector-icons';
import { Image, type ImageLoadEventData } from 'expo-image';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';

/** En fazla yakınlaştırma çarpanı (1x = ekrana sığan boyut). */
const MAX_SCALE = 8;

interface FullscreenImageModalProps {
  visible: boolean;
  uri: string | null;
  onClose: () => void;
  /**
   * Korunan ekranlarda native Modal kullanmak yerine aynı pencere içinde
   * kaplama olarak çizer. Native Modal ayrı bir pencere/dialog açtığından
   * Android FLAG_SECURE ve iOS güvenli canvas korumasını aşabiliyordu.
   */
  inline?: boolean;
}

type Box = { width: number; height: number };

function distanceOf(
  a: { pageX: number; pageY: number },
  b: { pageX: number; pageY: number }
): number {
  return Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
}

/**
 * Tam ekran görüntüleyici. Görsel ortalanır; iki parmakla istenildiği kadar
 * yakınlaştırılır ve tek parmakla kaydırılır. Görselin dışındaki boşluğa
 * dokununca veya kapat düğmesiyle kapanır.
 */
export function FullscreenImageModal({
  visible,
  uri,
  onClose,
  inline = false,
}: FullscreenImageModalProps) {
  const { t } = useI18n();
  const [area, setArea] = useState<Box | null>(null);
  const [loaded, setLoaded] = useState<{ uri: string; width: number; height: number } | null>(null);
  const [scaleAnim] = useState(() => new Animated.Value(1));
  const [translateAnim] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));
  // Animated değerlerinin sayısal karşılığı (yalnızca dokunma işleyicilerinde okunur).
  const zoom = useRef({ scale: 1, tx: 0, ty: 0 });
  // Son hareket olayının parmak durumu (geçişlerde sıçrama olmasın diye).
  const gesture = useRef<{ count: number; x: number; y: number; d: number } | null>(null);

  const resetZoom = useCallback(() => {
    zoom.current = { scale: 1, tx: 0, ty: 0 };
    gesture.current = null;
    scaleAnim.setValue(1);
    translateAnim.setValue({ x: 0, y: 0 });
  }, [scaleAnim, translateAnim]);

  // Her açılışta görsel 1x'e döner.
  useEffect(() => {
    if (visible) resetZoom();
  }, [visible, resetZoom]);

  const settle = useCallback(() => {
    const z = zoom.current;
    let targetScale = z.scale;
    let targetTx = z.tx;
    let targetTy = z.ty;
    if (z.scale < 1.02) {
      // Neredeyse 1x'e dönmüşse tam ortalayıp sıfırla.
      targetScale = 1;
      targetTx = 0;
      targetTy = 0;
    }
    Animated.parallel([
      Animated.timing(scaleAnim, { toValue: targetScale, duration: 160, useNativeDriver: true }),
      Animated.timing(translateAnim, {
        toValue: { x: targetTx, y: targetTy },
        duration: 160,
        useNativeDriver: true,
      }),
    ]).start(() => {
      zoom.current = { scale: targetScale, tx: targetTx, ty: targetTy };
    });
  }, [scaleAnim, translateAnim]);

  // Görselin alana sığan gerçek kutusu; ölçülene kadar null.
  const box = useMemo(() => {
    if (!uri || !area || !loaded || loaded.uri !== uri) return null;
    const { width, height } = loaded;
    if (area.width <= 0 || area.height <= 0 || width <= 0 || height <= 0) return null;
    const fit = Math.min(area.width / width, area.height / height);
    return { width: width * fit, height: height * fit };
  }, [area, loaded, uri]);

  const panResponder = useMemo(
    () =>
      // Ref'ler yalnızca dokunma işleyicileri çalışırken okunur; render sırasında değil.
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        // Kıstırma hareketi başka bir bileşen tarafından bölünmesin.
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          gesture.current = null;
        },
        onPanResponderMove: (event) => {
          const touches = event.nativeEvent.touches;
          const z = zoom.current;
          const prev = gesture.current;

          // Görselin ekrandan tamamen çıkmasını engelleyen sınırlama.
          const clamp = (scale: number, tx: number, ty: number) => {
            let nx = tx;
            let ny = ty;
            if (box) {
              const maxTx = Math.max(0, (box.width * scale - box.width) / 2);
              const maxTy = Math.max(0, (box.height * scale - box.height) / 2);
              nx = Math.min(maxTx, Math.max(-maxTx, tx));
              ny = Math.min(maxTy, Math.max(-maxTy, ty));
            }
            return { scale, tx: nx, ty: ny };
          };

          if (touches.length >= 2) {
            const [a, b] = touches;
            const d = distanceOf(a, b);
            const mx = (a.pageX + b.pageX) / 2;
            const my = (a.pageY + b.pageY) / 2;
            if (prev && prev.count === 2 && prev.d > 0) {
              z.scale = Math.min(MAX_SCALE, Math.max(1, z.scale * (d / prev.d)));
              z.tx += mx - prev.x;
              z.ty += my - prev.y;
            }
            const c = clamp(z.scale, z.tx, z.ty);
            z.scale = c.scale;
            z.tx = c.tx;
            z.ty = c.ty;
            gesture.current = { count: 2, x: mx, y: my, d };
          } else if (touches.length === 1) {
            const touch = touches[0];
            if (prev && prev.count === 1) {
              z.tx += touch.pageX - prev.x;
              z.ty += touch.pageY - prev.y;
            }
            const c = clamp(z.scale, z.tx, z.ty);
            z.scale = c.scale;
            z.tx = c.tx;
            z.ty = c.ty;
            gesture.current = { count: 1, x: touch.pageX, y: touch.pageY, d: 0 };
          }

          scaleAnim.setValue(z.scale);
          translateAnim.setValue({ x: z.tx, y: z.ty });
        },
        onPanResponderRelease: settle,
        onPanResponderTerminate: settle,
      }),
    [box, settle, scaleAnim, translateAnim]
  );

  if (!visible || !uri) return null;

  function handleAreaLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    setArea({ width, height });
  }

  function handleLoad(event: ImageLoadEventData) {
    const { width, height } = event.source;
    if (width > 0 && height > 0 && uri) {
      setLoaded({ uri, width, height });
    }
  }

  const image = (
    <Image
      source={{ uri }}
      style={{ width: '100%', height: '100%' }}
      contentFit="contain"
      transition={150}
      onLoad={handleLoad}
    />
  );

  const content = (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#000' }} edges={['top', 'bottom']}>
      {/* Boşluk: dokununca kapatır. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        onPress={onClose}
        style={StyleSheet.absoluteFill}
      />

      <View
        pointerEvents="box-none"
        style={{ alignItems: 'flex-end', paddingHorizontal: spacing.md, paddingTop: spacing.sm }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          hitSlop={10}
          onPress={onClose}
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: 'rgba(255,255,255,0.16)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="close" size={20} color="#fff" />
        </Pressable>
      </View>

      <View
        pointerEvents="box-none"
        onLayout={handleAreaLayout}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
      >
        {box ? (
          // Yalnızca görselin kendisi dokunuşları yutar; etrafı boşluktur.
          <Animated.View
            {...panResponder.panHandlers}
            style={{
              width: box.width,
              height: box.height,
              transform: [...translateAnim.getTranslateTransform(), { scale: scaleAnim }],
            }}
          >
            {image}
          </Animated.View>
        ) : (
          image
        )}
      </View>
    </SafeAreaView>
  );

  if (inline) {
    return (
      <View style={[StyleSheet.absoluteFill, styles.inlineOverlay]} pointerEvents="auto">
        {content}
      </View>
    );
  }

  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose}>
      {content}
    </Modal>
  );
}

const styles = StyleSheet.create({
  inlineOverlay: {
    backgroundColor: '#000',
    zIndex: 3000,
    elevation: 3000,
  },
});
