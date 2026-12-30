import { Image } from 'expo-image';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  normalizeStoryPhotoCrop,
  STORY_MAX_ZOOM,
  STORY_MIN_ZOOM,
  type StoryPhotoCrop,
} from '../optimize';

/**
 * Hikâye düzenleyicide fotoğraf çerçevesi. İki parmakla büyütme/küçültme
 * Instagram'daki gibi parmakların orta noktasına yapışır; tek parmakla
 * sürükleme kırpımı çerçeve içinde kaydırır. Hareket sırasında React durumu
 * yazılmaz, yalnızca Animated değerleri güncellenir; bırakışta tek bir kırpım
 * yazılır. Böylece parmak altında titreme olmaz.
 *
 * Çerçeve fotoğrafın tamamını oranını koruyarak sığdırır (contain): zoom = 1'de
 * görsel kırpılmaz. Kullanıcı iki parmakla büyütürse görünen pencere daralır
 * (`bw/zoom` × `bh/zoom`); kuyruktaki `optimizeStoryPhoto` aynı pencereyi
 * orijinal dosyadan kırpıp yayına basar, yani yayına çıkan kare düzenleyicide
 * görünenle birebir aynıdır.
 */
export interface StoryPhotoFrame {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface StoryPhotoStageProps {
  uri: string;
  framing: StoryPhotoCrop;
  rect: StoryPhotoFrame;
  /** Bırakışta yeni kadraj; yayına bu değerler gider. */
  onCommit: (framing: StoryPhotoCrop) => void;
  /** Hareket olmayan kısa dokunuş (panel kapatma). */
  onTap: () => void;
}

type PhotoGesture =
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

interface StageBox {
  width: number;
  height: number;
}

const TAP_SLOP = 4;

function clampValue(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Çerçevenin içinde boşluk açmayacak şekilde çeviriyi sınırlar. İçerik,
 * fotoğrafın çerçeveye kırpılmış tamamıdır: zoom 1'de çerçeve kadardır,
 * `1/bw` genişler; kaydırma payı bu büyümüş içeriğin taşan kısmıdır.
 */
function clampTranslation(tx: number, ty: number, zoom: number, box: StageBox, bw: number, bh: number) {
  const slackX = Math.max(0, (box.width * (zoom / bw - 1)) / 2);
  const slackY = Math.max(0, (box.height * (zoom / bh - 1)) / 2);
  return {
    tx: clampValue(tx, -slackX, slackX),
    ty: clampValue(ty, -slackY, slackY),
  };
}

function transformFor(framing: StoryPhotoCrop, box: StageBox) {
  const bw = framing.bw ?? 1;
  const bh = framing.bh ?? 1;
  const zoom = framing.zoom;
  if (box.width <= 0 || box.height <= 0) {
    return { zoom, tx: 0, ty: 0 };
  }
  // Merkez görüntü birimi: görünen pencerenin merkezi = 0.5 - tx * bw / (zoom * genişlik).
  const rawTx = (-(framing.cropX - 0.5) * box.width * zoom) / bw;
  const rawTy = (-(framing.cropY - 0.5) * box.height * zoom) / bh;
  const clamped = clampTranslation(rawTx, rawTy, zoom, box, bw, bh);
  return { zoom, tx: clamped.tx, ty: clamped.ty };
}

function framingFor(
  zoom: number,
  tx: number,
  ty: number,
  box: StageBox,
  bw: number,
  bh: number
): StoryPhotoCrop {
  const safeZoom = clampValue(zoom, STORY_MIN_ZOOM, STORY_MAX_ZOOM);
  const width = Math.max(1, box.width);
  const height = Math.max(1, box.height);
  // Görünen pencerenin yarı genişliği/yüksekliği, fotoğrafın 0..1 biriminde.
  const halfX = Math.min(0.5, bw / (2 * safeZoom));
  const halfY = Math.min(0.5, bh / (2 * safeZoom));
  return {
    zoom: safeZoom,
    cropX: clampValue(0.5 - (tx * bw) / (safeZoom * width), halfX, 1 - halfX),
    cropY: clampValue(0.5 - (ty * bh) / (safeZoom * height), halfY, 1 - halfY),
  };
}

/**
 * `memo` ile sarılıdır: metin katmanı yazılırken (kadraj ve ölçü değişmediği
 * için) fotoğraf karesi ve animasyon değerleri yeniden kurulmaz; Android'de
 * yazma sırasında kare düşmesini önler. Geri çağrılar ebeveynde kararlıdır.
 */
export const StoryPhotoStage = memo(function StoryPhotoStage({
  uri,
  framing,
  rect,
  onCommit,
  onTap,
}: StoryPhotoStageProps) {
  const normalized = normalizeStoryPhotoCrop(framing);
  const framingZoom = normalized.zoom;
  const framingCropX = normalized.cropX;
  const framingCropY = normalized.cropY;
  const framingBw = normalized.bw ?? 1;
  const framingBh = normalized.bh ?? 1;
  const initialBox = { width: rect.width, height: rect.height };
  const initial = transformFor(normalized, initialBox);

  // Animated değerler render sırasında okunur; ref yerine useState ile üretilir.
  const [zoomAnim] = useState(() => new Animated.Value(initial.zoom));
  const [txAnim] = useState(() => new Animated.Value(initial.tx));
  const [tyAnim] = useState(() => new Animated.Value(initial.ty));

  /** Canlı (henüz yazılmamış) kadraj ve el hareketi oturumu. */
  const live = useRef({ zoom: initial.zoom, tx: initial.tx, ty: initial.ty });
  const gesture = useRef<PhotoGesture | null>(null);
  const moved = useRef(false);
  const pinched = useRef(false);
  const rootRef = useRef<ComponentRef<typeof View>>(null);
  /** Parmak koordinatları sayfa biriminde; merkez de aynı birimde tutulur. */
  const center = useRef({ x: 0, y: 0, ready: false });

  /**
   * Elçiler bayat kapanış okumasın: kutu ve geri çağrılar her çizimden sonra
   * bu aynaya yazılır, dokunuş geri çağrısı oradan okur.
   */
  const latest = useRef({
    box: { width: rect.width, height: rect.height },
    bw: framingBw,
    bh: framingBh,
    onCommit,
    onTap,
  });
  useEffect(() => {
    latest.current = {
      box: { width: rect.width, height: rect.height },
      bw: framingBw,
      bh: framingBh,
      onCommit,
      onTap,
    };
  });

  const remeasure = useCallback(() => {
    rootRef.current?.measure((_x, _y, width, height, pageX, pageY) => {
      if (width > 0 && height > 0) {
        center.current = { x: pageX + width / 2, y: pageY + height / 2, ready: true };
      }
    });
  }, []);

  // Klavye açılıp sahne küçüldüğünde ya da başka bir parçaya geçildiğinde
  // görsel kadraj yazılan değerlerle yeniden hesaplanır.
  useEffect(() => {
    const box = { width: rect.width, height: rect.height };
    if (box.width <= 0 || box.height <= 0) return;
    const next = transformFor(
      { zoom: framingZoom, cropX: framingCropX, cropY: framingCropY, bw: framingBw, bh: framingBh },
      box
    );
    live.current = { zoom: next.zoom, tx: next.tx, ty: next.ty };
    zoomAnim.setValue(next.zoom);
    txAnim.setValue(next.tx);
    tyAnim.setValue(next.ty);
  }, [
    framingZoom,
    framingCropX,
    framingCropY,
    framingBw,
    framingBh,
    rect.width,
    rect.height,
    zoomAnim,
    txAnim,
    tyAnim,
  ]);

  useEffect(() => {
    remeasure();
  }, [remeasure, rect.x, rect.y, rect.width, rect.height]);

  const responder = useMemo(() => {
    const apply = (zoom: number, tx: number, ty: number) => {
      live.current = { zoom, tx, ty };
      zoomAnim.setValue(zoom);
      txAnim.setValue(tx);
      tyAnim.setValue(ty);
    };

    const commitCurrent = () => {
      const state = latest.current;
      if (state.box.width <= 0 || state.box.height <= 0) return;
      const nextFraming = framingFor(
        live.current.zoom,
        live.current.tx,
        live.current.ty,
        state.box,
        state.bw,
        state.bh
      );
      const next = transformFor(nextFraming, state.box);
      apply(next.zoom, next.tx, next.ty);
      state.onCommit(nextFraming);
    };

    // Elleçleyiciler ref'leri yalnızca dokunuş geri çağrılarında okur; fabrika
    // çağrısı bu yüzden muaf tutulur.
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponderCapture: () => false,
      onShouldBlockNativeResponder: () => false,
      // İki parmaklık hareket sırasında üst görünüm süreci kesmemeli.
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        const state = latest.current;
        moved.current = false;
        pinched.current = false;
        // Sahne konumu klavye/panel ile kaymış olabilir; dokunuş başında tazele.
        remeasure();
        const touch = evt.nativeEvent.touches[0];
        gesture.current =
          touch && state.box.width > 0 && state.box.height > 0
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
        const box = latest.current.box;
        if (box.width <= 0 || box.height <= 0) return;
        const touches = evt.nativeEvent.touches;
        if (!touches || touches.length === 0) return;

        if (touches.length >= 2) {
          pinched.current = true;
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
            // İkinci parmak inince ya da biri kalkınca taban canlı değerlerden
            // yeniden alınır: geçiş anında görüntü sıçramaz.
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
            STORY_MIN_ZOOM,
            STORY_MAX_ZOOM
          );
          const ratio = nextZoom / session.baseZoom;
          // Parmak orta noktasının altındaki görüntü noktası yerinde kalsın:
          // t_yeni = t_eski + orta nokta kayması + (başlangıç uzaklığı - t_eski) * (1 - oran)
          const anchorX = session.midOffX - session.baseTx;
          const anchorY = session.midOffY - session.baseTy;
          const rawTx = session.baseTx + (midX - session.startMidX) + anchorX * (1 - ratio);
          const rawTy = session.baseTy + (midY - session.startMidY) + anchorY * (1 - ratio);
          const clamped = clampTranslation(
            rawTx,
            rawTy,
            nextZoom,
            box,
            latest.current.bw,
            latest.current.bh
          );
          apply(nextZoom, clamped.tx, clamped.ty);
          return;
        }

        const touch = touches[0];
        let session = gesture.current;
        if (!session || session.kind !== 'pan' || session.id !== touch.identifier) {
          // İkinci parmak kalkınca kalan parmak kaldığı yerden sürüklemeye devam eder.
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
          live.current.zoom,
          box,
          latest.current.bw,
          latest.current.bh
        );
        apply(live.current.zoom, clamped.tx, clamped.ty);
      },
      onPanResponderRelease: () => {
        gesture.current = null;
        if (!moved.current && !pinched.current) {
          latest.current.onTap();
          return;
        }
        commitCurrent();
      },
      onPanResponderTerminate: () => {
        gesture.current = null;
        if (!moved.current && !pinched.current) return;
        commitCurrent();
      },
    });
  }, [remeasure, zoomAnim, txAnim, tyAnim]);

  // İçerik (zoom 1'deki tüm fotoğraf) çerçeveden `1/bw` × `1/bh` kadar büyüktür
  // ve çerçevenin ortasına oturur; böylece gizli kalan kısım da kaydırmayla
  // görünür ve çerçeveye "cover" kırpımı bu boyutlardan gelir.
  const contentWidth = Math.max(1, rect.width / framingBw);
  const contentHeight = Math.max(1, rect.height / framingBh);

  return (
    <View
      ref={rootRef}
      onLayout={remeasure}
      style={[
        styles.frame,
        { left: rect.x, top: rect.y, width: Math.max(1, rect.width), height: Math.max(1, rect.height) },
      ]}
      {...responder.panHandlers}
    >
      <Animated.View
        style={[
          styles.content,
          {
            left: (rect.width - contentWidth) / 2,
            top: (rect.height - contentHeight) / 2,
            width: contentWidth,
            height: contentHeight,
            transform: [{ translateX: txAnim }, { translateY: tyAnim }, { scale: zoomAnim }],
          },
        ]}
      >
        <Image
          source={{ uri }}
          style={styles.media}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={120}
        />
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  frame: {
    position: 'absolute',
    overflow: 'hidden',
  },
  content: {
    position: 'absolute',
  },
  media: {
    width: '100%',
    height: '100%',
  },
});
