import { Image } from 'expo-image';
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';
import { colors, radius } from '@/constants/theme';
import {
  normalizeStickerCrop,
  STICKER_MAX_ZOOM,
  STICKER_MIN_ZOOM,
  stickerWindowRatios,
  type StickerCrop,
} from './crop';

/**
 * Caps kırpma sahnesi: kare pencereye "cover" yerleşen görsel, iki parmakla
 * büyütme (parmak orta noktasına yapışır), tek parmakla sürükleme ve üçler
 * kılavuz çizgileri. Hareket sırasında React durumu yazılmaz, yalnızca
 * Animated değerleri güncellenir; bırakışta tek bir kırpım üst bileşene
 * yazılır (kırpım dosyaya aynı oranlarla basılır).
 */
interface StickerCropStageProps {
  uri: string;
  /** Çalışma görselinin ölçüleri (piksel). */
  sourceWidth: number;
  sourceHeight: number;
  crop: StickerCrop;
  /** Kare pencerenin kenar uzunluğu (px). */
  size: number;
  onCommit: (crop: StickerCrop) => void;
}

type CropGesture =
  | {
      kind: 'pan';
      id: number;
      startX: number;
      startY: number;
      baseTx: number;
      baseTy: number;
    }
  | {
      kind: 'pinch';
      ids: string;
      startDist: number;
      startMidX: number;
      startMidY: number;
      /** Başlangıç orta noktasının çerçeve merkezine göre uzaklığı. */
      midOffX: number;
      midOffY: number;
      baseZoom: number;
      baseTx: number;
      baseTy: number;
    };

const TAP_SLOP = 3;

function clampValue(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export const StickerCropStage = memo(function StickerCropStage({
  uri,
  sourceWidth,
  sourceHeight,
  crop,
  size,
  onCommit,
}: StickerCropStageProps) {
  const aspect =
    sourceWidth > 0 && sourceHeight > 0 && Number.isFinite(sourceWidth / sourceHeight)
      ? sourceWidth / sourceHeight
      : 1;
  const normalized = normalizeStickerCrop(crop, aspect);

  // zoom = 1'deki içerik kutusu: görselin kareyi dolduracak (cover) boyutu.
  const ratios = stickerWindowRatios(aspect, 1);
  const contentWidth = Math.max(1, size / ratios.width);
  const contentHeight = Math.max(1, size / ratios.height);

  const clampTranslation = useCallback(
    (tx: number, ty: number, zoom: number) => {
      const slackX = Math.max(0, (contentWidth * zoom - size) / 2);
      const slackY = Math.max(0, (contentHeight * zoom - size) / 2);
      return {
        tx: clampValue(tx, -slackX, slackX),
        ty: clampValue(ty, -slackY, slackY),
      };
    },
    [contentWidth, contentHeight, size]
  );

  const transformFor = useCallback(
    (next: StickerCrop) => {
      const rawTx = -(next.cropX - 0.5) * next.zoom * contentWidth;
      const rawTy = -(next.cropY - 0.5) * next.zoom * contentHeight;
      const clamped = clampTranslation(rawTx, rawTy, next.zoom);
      return { zoom: next.zoom, tx: clamped.tx, ty: clamped.ty };
    },
    [contentWidth, contentHeight, clampTranslation]
  );

  const cropFromTransform = useCallback(
    (zoom: number, tx: number, ty: number): StickerCrop => {
      const r = stickerWindowRatios(aspect, zoom);
      const safeZoom = clampValue(zoom, STICKER_MIN_ZOOM, STICKER_MAX_ZOOM);
      const cropX = clampValue(0.5 - tx / (safeZoom * contentWidth), r.width / 2, 1 - r.width / 2);
      const cropY = clampValue(0.5 - ty / (safeZoom * contentHeight), r.height / 2, 1 - r.height / 2);
      return normalizeStickerCrop({ zoom: safeZoom, cropX, cropY }, aspect);
    },
    [aspect, contentWidth, contentHeight]
  );

  const initial = transformFor(normalized);
  const [zoomAnim] = useState(() => new Animated.Value(initial.zoom));
  const [txAnim] = useState(() => new Animated.Value(initial.tx));
  const [tyAnim] = useState(() => new Animated.Value(initial.ty));

  const live = useRef({ zoom: initial.zoom, tx: initial.tx, ty: initial.ty });
  const gesture = useRef<CropGesture | null>(null);
  const moved = useRef(false);
  const rootRef = useRef<ComponentRef<typeof View>>(null);
  const center = useRef({ x: 0, y: 0, ready: false });
  const latest = useRef({ onCommit });

  useEffect(() => {
    latest.current = { onCommit };
  }, [onCommit]);

  const apply = useCallback(
    (zoom: number, tx: number, ty: number) => {
      live.current = { zoom, tx, ty };
      zoomAnim.setValue(zoom);
      txAnim.setValue(tx);
      tyAnim.setValue(ty);
    },
    [zoomAnim, txAnim, tyAnim]
  );

  const remeasure = useCallback(() => {
    rootRef.current?.measure((_x, _y, width, height, pageX, pageY) => {
      if (width > 0 && height > 0) {
        center.current = { x: pageX + width / 2, y: pageY + height / 2, ready: true };
      }
    });
  }, []);

  // Üstten gelen kırpım (ör. sıfırla / zoom kısayolu) değişince sahne tazelenir.
  useEffect(() => {
    if (size <= 0) return;
    const next = transformFor(normalized);
    live.current = { zoom: next.zoom, tx: next.tx, ty: next.ty };
    zoomAnim.setValue(next.zoom);
    txAnim.setValue(next.tx);
    tyAnim.setValue(next.ty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    normalized.zoom,
    normalized.cropX,
    normalized.cropY,
    size,
    aspect,
    zoomAnim,
    txAnim,
    tyAnim,
  ]);

  useEffect(() => {
    remeasure();
  }, [remeasure, size]);

  const responder = useMemo(() => {
    const commitCurrent = () => {
      const next = cropFromTransform(live.current.zoom, live.current.tx, live.current.ty);
      const applied = transformFor(next);
      apply(applied.zoom, applied.tx, applied.ty);
      latest.current.onCommit(next);
    };

    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponderCapture: () => false,
      onShouldBlockNativeResponder: () => false,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        moved.current = false;
        remeasure();
        const touch = evt.nativeEvent.touches[0];
        gesture.current = touch
          ? {
              kind: 'pan',
              id: touch.identifier,
              startX: touch.pageX,
              startY: touch.pageY,
              baseTx: live.current.tx,
              baseTy: live.current.ty,
            }
          : null;
      },
      onPanResponderMove: (evt) => {
        const touches = evt.nativeEvent.touches;
        if (!touches || touches.length === 0) return;

        if (touches.length >= 2) {
          moved.current = true;
          const first = touches[0];
          const second = touches[1];
          const ids =
            first.identifier < second.identifier
              ? `${first.identifier}:${second.identifier}`
              : `${second.identifier}:${first.identifier}`;
          const distance = Math.max(
            1,
            Math.hypot(second.pageX - first.pageX, second.pageY - first.pageY)
          );
          const midX = (first.pageX + second.pageX) / 2;
          const midY = (first.pageY + second.pageY) / 2;
          const c = center.current;
          const midOffX = c.ready ? midX - c.x : 0;
          const midOffY = c.ready ? midY - c.y : 0;

          let session = gesture.current;
          if (!session || session.kind !== 'pinch' || session.ids !== ids) {
            session = {
              kind: 'pinch',
              ids,
              startDist: distance,
              startMidX: midX,
              startMidY: midY,
              midOffX,
              midOffY,
              baseZoom: live.current.zoom,
              baseTx: live.current.tx,
              baseTy: live.current.ty,
            };
            gesture.current = session;
          }

          const nextZoom = clampValue(
            session.baseZoom * (distance / session.startDist),
            STICKER_MIN_ZOOM,
            STICKER_MAX_ZOOM
          );
          const ratio = nextZoom / session.baseZoom;
          const anchorX = session.midOffX - session.baseTx;
          const anchorY = session.midOffY - session.baseTy;
          const rawTx = session.baseTx + (midX - session.startMidX) + anchorX * (1 - ratio);
          const rawTy = session.baseTy + (midY - session.startMidY) + anchorY * (1 - ratio);
          const clamped = clampTranslation(rawTx, rawTy, nextZoom);
          apply(nextZoom, clamped.tx, clamped.ty);
          return;
        }

        const touch = touches[0];
        let session = gesture.current;
        if (!session || session.kind !== 'pan' || session.id !== touch.identifier) {
          session = {
            kind: 'pan',
            id: touch.identifier,
            startX: touch.pageX,
            startY: touch.pageY,
            baseTx: live.current.tx,
            baseTy: live.current.ty,
          };
          gesture.current = session;
        }
        const dx = touch.pageX - session.startX;
        const dy = touch.pageY - session.startY;
        if (!moved.current && Math.hypot(dx, dy) > TAP_SLOP) moved.current = true;
        if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return;
        const clamped = clampTranslation(
          session.baseTx + dx,
          session.baseTy + dy,
          live.current.zoom
        );
        apply(live.current.zoom, clamped.tx, clamped.ty);
      },
      onPanResponderRelease: () => {
        gesture.current = null;
        if (!moved.current) return;
        commitCurrent();
      },
      onPanResponderTerminate: () => {
        gesture.current = null;
        if (!moved.current) return;
        commitCurrent();
      },
    });
  }, [apply, clampTranslation, cropFromTransform, remeasure, transformFor]);

  return (
    <View
      ref={rootRef}
      onLayout={remeasure}
      accessibilityLabel="caps-crop-stage"
      style={[
        styles.frame,
        { width: size, height: size, borderColor: colors.accent, backgroundColor: colors.surface },
      ]}
      {...responder.panHandlers}
    >
      <Checkerboard size={size} />
      <Animated.View
        style={[
          styles.content,
          {
            left: (size - contentWidth) / 2,
            top: (size - contentHeight) / 2,
            width: contentWidth,
            height: contentHeight,
            transform: [{ translateX: txAnim }, { translateY: tyAnim }, { scale: zoomAnim }],
          },
        ]}
      >
        <Image
          source={{ uri }}
          style={styles.media}
          contentFit="contain"
          cachePolicy="memory-disk"
          transition={0}
        />
      </Animated.View>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={[styles.gridLineV, { left: '33.333%' }]} />
        <View style={[styles.gridLineV, { left: '66.666%' }]} />
        <View style={[styles.gridLineH, { top: '33.333%' }]} />
        <View style={[styles.gridLineH, { top: '66.666%' }]} />
      </View>
    </View>
  );
});

/**
 * Saydamlık satrancı: PNG/WebP caps'lerin saydam kısmı arka plandan ayrılsın
 * diye kırpma sahnesi ve önizlemelerde kullanılır.
 */
export const Checkerboard = memo(function Checkerboard({
  size,
  radiusValue = 0,
}: {
  size: number;
  radiusValue?: number;
}) {
  const cells = 8;
  const cell = size / cells;
  const blocks: { key: string; left: number; top: number }[] = [];
  for (let row = 0; row < cells; row += 1) {
    for (let col = 0; col < cells; col += 1) {
      if ((row + col) % 2 === 1) {
        blocks.push({ key: `${row}-${col}`, left: col * cell, top: row * cell });
      }
    }
  }
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: colors.surface,
        borderRadius: radiusValue,
        overflow: 'hidden',
      }}
    >
      {blocks.map((block) => (
        <View
          key={block.key}
          style={{
            position: 'absolute',
            left: block.left,
            top: block.top,
            width: cell + 0.5,
            height: cell + 0.5,
            backgroundColor: colors.border,
            opacity: 0.55,
          }}
        />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  frame: {
    borderRadius: radius.xl,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  content: {
    position: 'absolute',
  },
  media: {
    width: '100%',
    height: '100%',
  },
  gridLineV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth * 2,
    backgroundColor: 'rgba(255,255,255,0.55)',
  },
  gridLineH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth * 2,
    backgroundColor: 'rgba(255,255,255,0.55)',
  },
});
