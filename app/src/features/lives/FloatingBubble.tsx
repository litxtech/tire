import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  PanResponder,
  StyleSheet,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Konum kaydı cihazda kalır: kullanıcı bir kez taşır, sonraki yayınlarda da yerinde durur. */
const STORAGE_PREFIX = 'sigo.live.float.v1:';
/** Kenarlardan güvenli boşluk; balon ekran dışına ya da çentiğe girmez. */
const EDGE = 8;
/** Bu mesafeden küçük oynamalar dokunuş sayılır; düğmeler çalışmaya devam eder. */
const DRAG_THRESHOLD = 5;

export interface FloatingMetrics {
  screenW: number;
  screenH: number;
  topInset: number;
  bottomInset: number;
  width: number;
  height: number;
}

export interface FloatingPosition {
  x: number;
  y: number;
}

interface DraggableFloatingProps {
  /** Konumun kalıcı anahtarı; her yüzen öğe kendi anahtarını kullanır. */
  storageKey: string;
  /** Kayıt yoksa ilk yerleşim (ölçülen balon boyutuyla birlikte gelir). */
  defaultPosition: (metrics: FloatingMetrics) => FloatingPosition;
  children: ReactNode;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function boundsOf(metrics: FloatingMetrics) {
  const minX = EDGE;
  const maxX = Math.max(EDGE, metrics.screenW - metrics.width - EDGE);
  const minY = metrics.topInset + 4;
  const maxY = Math.max(minY, metrics.screenH - metrics.height - metrics.bottomInset - 4);
  return { minX, maxX, minY, maxY };
}

/**
 * Yüzen balon sarmalayıcısı: içeriği parmakla ekranın herhangi bir yerine
 * taşınabilir, kenarlara yapışmadan sınır içinde kalır. Sürükleme eşiği
 * aşılmadıkça dokunuşlar içerideki düğmelere gider; konum orana çevrilip
 * cihazda saklanır ki ekran dönse de balon görünür kalsın.
 */
export function DraggableFloating({ storageKey, defaultPosition, children }: DraggableFloatingProps) {
  const insets = useSafeAreaInsets();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const [size, setSize] = useState({ width: 0, height: 0 });
  // Depodan kayıt okununca yerleşim yeniden hesaplansın diye sayaç.
  const [storageTick, setStorageTick] = useState(0);

  const [pan] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));
  const [reveal] = useState(() => new Animated.Value(0));
  const posRef = useRef<FloatingPosition>({ x: 0, y: 0 });
  const startRef = useRef<FloatingPosition>({ x: 0, y: 0 });
  const draggedRef = useRef(false);
  const storedRef = useRef<{ fx: number; fy: number } | null>(null);
  const storageLoadedRef = useRef(false);
  const revealedRef = useRef(false);
  const defaultRef = useRef(defaultPosition);
  const metricsRef = useRef<FloatingMetrics>({
    screenW,
    screenH,
    topInset: insets.top,
    bottomInset: insets.bottom,
    width: 0,
    height: 0,
  });

  useEffect(() => {
    defaultRef.current = defaultPosition;
  }, [defaultPosition]);

  // Kayıtlı konum bir kez okunur; bozuk ya da eski kayıt yok sayılır.
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(STORAGE_PREFIX + storageKey)
      .then((raw) => {
        if (!alive) return;
        if (raw) {
          try {
            const parsed = JSON.parse(raw) as { fx?: unknown; fy?: unknown };
            const fx = Number(parsed?.fx);
            const fy = Number(parsed?.fy);
            if (Number.isFinite(fx) && Number.isFinite(fy)) {
              storedRef.current = { fx: clamp(fx, 0, 1), fy: clamp(fy, 0, 1) };
            }
          } catch {
            // bozuk kayıt: varsayılan yerleşim kullanılır
          }
        }
        storageLoadedRef.current = true;
        setStorageTick((n) => n + 1);
      })
      .catch(() => {
        if (!alive) return;
        storageLoadedRef.current = true;
        setStorageTick((n) => n + 1);
      });
    return () => {
      alive = false;
    };
  }, [storageKey]);

  // Ölçü, ekran ya da kayıt değişince balon oransal konumundan yeniden oturur.
  useEffect(() => {
    if (size.width <= 0 || size.height <= 0 || !storageLoadedRef.current) return;
    const metrics: FloatingMetrics = {
      screenW,
      screenH,
      topInset: insets.top,
      bottomInset: insets.bottom,
      width: size.width,
      height: size.height,
    };
    metricsRef.current = metrics;
    const { minX, maxX, minY, maxY } = boundsOf(metrics);
    let next: FloatingPosition;
    const stored = storedRef.current;
    if (stored) {
      next = {
        x: minX + stored.fx * (maxX - minX),
        y: minY + stored.fy * (maxY - minY),
      };
    } else {
      const fallback = defaultRef.current(metrics);
      next = {
        x: clamp(fallback.x, minX, maxX),
        y: clamp(fallback.y, minY, maxY),
      };
      storedRef.current = {
        fx: maxX > minX ? (next.x - minX) / (maxX - minX) : 0.5,
        fy: maxY > minY ? (next.y - minY) / (maxY - minY) : 0.5,
      };
    }
    posRef.current = next;
    pan.setValue(next);
    if (!revealedRef.current) {
      revealedRef.current = true;
      reveal.setValue(1);
    }
  }, [insets.bottom, insets.top, pan, reveal, screenH, screenW, size.height, size.width, storageTick]);

  const commit = useCallback(() => {
    if (!draggedRef.current) return;
    draggedRef.current = false;
    const metrics = metricsRef.current;
    const { minX, maxX, minY, maxY } = boundsOf(metrics);
    const pos = posRef.current;
    const fx = maxX > minX ? clamp((pos.x - minX) / (maxX - minX), 0, 1) : 0.5;
    const fy = maxY > minY ? clamp((pos.y - minY) / (maxY - minY), 0, 1) : 0.5;
    storedRef.current = { fx, fy };
    void AsyncStorage.setItem(STORAGE_PREFIX + storageKey, JSON.stringify({ fx, fy })).catch(
      () => undefined
    );
  }, [storageKey]);

  const responder = useMemo(
    () =>
      // Tutamaçlar ref'leri yalnızca dokunuş geri çağrılarında okur, render sırasında değil.
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_event, gesture) =>
          Math.abs(gesture.dx) > DRAG_THRESHOLD || Math.abs(gesture.dy) > DRAG_THRESHOLD,
        onMoveShouldSetPanResponderCapture: (_event, gesture) =>
          Math.abs(gesture.dx) > DRAG_THRESHOLD || Math.abs(gesture.dy) > DRAG_THRESHOLD,
        onPanResponderGrant: () => {
          startRef.current = posRef.current;
          draggedRef.current = false;
        },
        onPanResponderMove: (_event, gesture) => {
          const { minX, maxX, minY, maxY } = boundsOf(metricsRef.current);
          const x = clamp(startRef.current.x + gesture.dx, minX, maxX);
          const y = clamp(startRef.current.y + gesture.dy, minY, maxY);
          posRef.current = { x, y };
          pan.setValue({ x, y });
          draggedRef.current = true;
        },
        onPanResponderRelease: commit,
        onPanResponderTerminate: commit,
        onPanResponderTerminationRequest: () => false,
      }),
    [commit, pan]
  );

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
  }, []);

  return (
    <Animated.View
      {...responder.panHandlers}
      onLayout={handleLayout}
      style={[styles.wrap, { opacity: reveal, transform: pan.getTranslateTransform() }]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
});
