import { Ionicons } from '@expo/vector-icons';
import { Image, type ImageLoadEventData } from 'expo-image';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  Modal,
  PanResponder,
  Pressable,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import type { MessageAttachment } from '../types';
import { formatMediaDuration } from '../utils';
import { VideoFrame } from './VideoFrame';
import { VideoPlayerModal } from './VideoPlayerModal';

interface MediaViewerModalProps {
  visible: boolean;
  attachments: MessageAttachment[];
  initialIndex: number;
  onClose: () => void;
}

const MAX_SCALE = 6;

function distanceOf(
  a: { pageX: number; pageY: number },
  b: { pageX: number; pageY: number }
): number {
  return Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
}

/**
 * Tek görseli kıstırıp yakınlaştırır. Görsel 1x'deyken dokunuşları FlatList'e
 * bırakır; böylece galeride sağa/sola kaydırma çalışmaya devam eder.
 */
function ZoomableImage({
  uri,
  width,
  height,
  onZoomedChange,
}: {
  uri: string;
  width: number;
  height: number;
  onZoomedChange: (zoomed: boolean) => void;
}) {
  const [area, setArea] = useState({ width, height });
  const [loaded, setLoaded] = useState<{ width: number; height: number } | null>(null);
  const [scaleAnim] = useState(() => new Animated.Value(1));
  const [translateAnim] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));
  const zoom = useRef({ scale: 1, tx: 0, ty: 0 });
  const gesture = useRef<{ count: number; x: number; y: number; d: number } | null>(null);
  const zoomedRef = useRef(false);

  const notifyZoom = useCallback(
    (zoomed: boolean) => {
      if (zoomedRef.current === zoomed) return;
      zoomedRef.current = zoomed;
      onZoomedChange(zoomed);
    },
    [onZoomedChange]
  );

  const settle = useCallback(() => {
    const z = zoom.current;
    let targetScale = z.scale;
    let targetTx = z.tx;
    let targetTy = z.ty;
    if (z.scale < 1.02) {
      targetScale = 1;
      targetTx = 0;
      targetTy = 0;
    }
    Animated.parallel([
      Animated.timing(scaleAnim, { toValue: targetScale, duration: 150, useNativeDriver: true }),
      Animated.timing(translateAnim, {
        toValue: { x: targetTx, y: targetTy },
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start(() => {
      zoom.current = { scale: targetScale, tx: targetTx, ty: targetTy };
      notifyZoom(targetScale > 1.02);
    });
  }, [notifyZoom, scaleAnim, translateAnim]);

  const box = useMemo(() => {
    if (!loaded || loaded.width <= 0 || loaded.height <= 0) return null;
    if (area.width <= 0 || area.height <= 0) return null;
    const fit = Math.min(area.width / loaded.width, area.height / loaded.height);
    return { width: loaded.width * fit, height: loaded.height * fit };
  }, [area.height, area.width, loaded]);

  const panResponder = useMemo(
    () =>
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (event) => {
          const touches = event.nativeEvent.touches;
          return touches.length >= 2 || zoom.current.scale > 1.02;
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          gesture.current = null;
          notifyZoom(true);
        },
        onPanResponderMove: (event) => {
          const touches = event.nativeEvent.touches;
          const z = zoom.current;
          const prev = gesture.current;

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
    [box, notifyZoom, scaleAnim, settle, translateAnim]
  );

  function handleLoad(event: ImageLoadEventData) {
    const { width: w, height: h } = event.source;
    if (w > 0 && h > 0) setLoaded({ width: w, height: h });
  }

  return (
    <View
      onLayout={(event: LayoutChangeEvent) => {
        const { width: w, height: h } = event.nativeEvent.layout;
        setArea({ width: w, height: h });
      }}
      style={{ width, height, alignItems: 'center', justifyContent: 'center' }}
    >
      {box ? (
        <Animated.View
          {...panResponder.panHandlers}
          style={{
            width: box.width,
            height: box.height,
            transform: [...translateAnim.getTranslateTransform(), { scale: scaleAnim }],
          }}
        >
          <Image
            source={{ uri }}
            style={{ width: '100%', height: '100%' }}
            contentFit="contain"
            transition={150}
            onLoad={handleLoad}
          />
        </Animated.View>
      ) : (
        <Image
          source={{ uri }}
          style={{ width: '100%', height: '100%' }}
          contentFit="contain"
          transition={150}
          onLoad={handleLoad}
        />
      )}
    </View>
  );
}

/** Sohbetteki medya grubunu tam ekranda kaydırarak gezer; fotoğraflar yakınlaştırılır. */
export function MediaViewerModal({
  visible,
  attachments,
  initialIndex,
  onClose,
}: MediaViewerModalProps) {
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<MessageAttachment>>(null);
  const startIndex = Math.min(Math.max(0, initialIndex), Math.max(0, attachments.length - 1));
  const [index, setIndex] = useState(startIndex);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);

  if (!visible || attachments.length === 0) return null;

  const videoWidth = Math.min(width, 420);
  const videoHeight = Math.min(height * 0.72, Math.round(videoWidth * 1.333));

  return (
    <Modal visible animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#000' }} edges={['top', 'bottom']}>
        <View
          style={{
            position: 'absolute',
            top: insets.top + spacing.xs,
            left: spacing.md,
            right: spacing.md,
            zIndex: 2,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <View
            style={{
              paddingHorizontal: spacing.sm,
              paddingVertical: 4,
              borderRadius: radius.full,
              backgroundColor: 'rgba(0,0,0,0.45)',
            }}
          >
            <AppText variant="small" color="#fff" style={{ fontWeight: '600' }}>
              {index + 1} / {attachments.length}
            </AppText>
          </View>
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

        <FlatList
          ref={listRef}
          data={attachments}
          horizontal
          pagingEnabled
          scrollEnabled={!zoomed}
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item) => item.id}
          initialScrollIndex={startIndex}
          initialNumToRender={3}
          maxToRenderPerBatch={3}
          windowSize={5}
          updateCellsBatchingPeriod={40}
          getItemLayout={(_, itemIndex) => ({
            length: width,
            offset: width * itemIndex,
            index: itemIndex,
          })}
          onScrollToIndexFailed={() => {
            listRef.current?.scrollToOffset({ offset: startIndex * width, animated: false });
          }}
          onMomentumScrollEnd={(event) => {
            const next = Math.round(event.nativeEvent.contentOffset.x / width);
            setIndex(Math.min(Math.max(0, next), attachments.length - 1));
            setZoomed(false);
          }}
          renderItem={({ item, index: itemIndex }) =>
            item.kind === 'video' ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Video ${itemIndex + 1}`}
                onPress={() => setVideoUrl(item.url)}
                style={{ width, height, alignItems: 'center', justifyContent: 'center' }}
              >
                <View style={{ width: videoWidth, height: videoHeight }}>
                  <VideoFrame
                    url={item.url}
                    width={videoWidth}
                    height={videoHeight}
                    accessibilityLabel={t('messages.previewVideo')}
                  />
                </View>
                <View
                  style={{
                    position: 'absolute',
                    width: 64,
                    height: 64,
                    borderRadius: 32,
                    backgroundColor: 'rgba(0,0,0,0.35)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="play" size={30} color="#fff" style={{ marginLeft: 3 }} />
                </View>
                {item.durationMs ? (
                  <View
                    style={{
                      position: 'absolute',
                      bottom: insets.bottom + spacing.lg,
                      paddingHorizontal: spacing.sm,
                      paddingVertical: 3,
                      borderRadius: radius.full,
                      backgroundColor: 'rgba(0,0,0,0.55)',
                    }}
                  >
                    <AppText variant="small" color="#fff">
                      {formatMediaDuration(item.durationMs)}
                    </AppText>
                  </View>
                ) : null}
              </Pressable>
            ) : (
              <ZoomableImage
                uri={item.url}
                width={width}
                height={height}
                onZoomedChange={setZoomed}
              />
            )
          }
        />

      </SafeAreaView>

      <VideoPlayerModal visible={Boolean(videoUrl)} url={videoUrl} onClose={() => setVideoUrl(null)} />
    </Modal>
  );
}
