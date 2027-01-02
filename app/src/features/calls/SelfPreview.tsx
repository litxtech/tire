import type { TrackReference } from '@livekit/react-native';
import { VideoTrack } from '@livekit/react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';

const PREVIEW_WIDTH = 104;
const PREVIEW_HEIGHT = 142;
const EDGE_PADDING = 12;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

interface SelfPreviewProps {
  localTrack: TrackReference | undefined;
  cameraEnabled: boolean;
  remoteTrack: TrackReference | undefined;
  remoteCameraOn: boolean;
  expanded: boolean;
  onToggle: () => void;
  peerAvatarUrl: string | null;
  peerName: string | null;
  peerUserId: string | null;
  headerHeight: number;
  /** iOS'ta video yüzeyi değişiminde yeniden bağlanmayı garantiler. */
  videoEpoch?: number;
}

export function SelfPreview({
  localTrack,
  cameraEnabled,
  remoteTrack,
  remoteCameraOn,
  expanded,
  onToggle,
  peerAvatarUrl,
  peerName,
  peerUserId,
  headerHeight,
  videoEpoch = 0,
}: SelfPreviewProps) {
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const initialX = Math.max(EDGE_PADDING, width - PREVIEW_WIDTH - EDGE_PADDING);
  // Üst kontrol şeridinin altına iner; sürüklerken de butonların üstüne binemez.
  const minY = insets.top + headerHeight + 12;
  const initialY = minY;

  const [pan] = useState(() => new Animated.ValueXY({ x: initialX, y: initialY }));
  const posRef = useRef({ x: initialX, y: initialY });
  const gestureRef = useRef({ startX: 0, startY: 0 });

  const commit = useCallback(() => {
    const maxX = Math.max(EDGE_PADDING, width - PREVIEW_WIDTH - EDGE_PADDING);
    const maxY = Math.max(insets.top + headerHeight + 12, height - PREVIEW_HEIGHT - insets.bottom - 12);
    const nx = clamp(posRef.current.x, EDGE_PADDING, maxX);
    const ny = clamp(posRef.current.y, insets.top + headerHeight + 12, maxY);
    posRef.current = { x: nx, y: ny };
    pan.setValue({ x: nx, y: ny });
  }, [headerHeight, height, insets.bottom, insets.top, pan, width]);

  const responder = useMemo(
    () =>
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponderCapture: (_event, state) =>
          Math.abs(state.dx) > 4 || Math.abs(state.dy) > 4,
        onPanResponderGrant: () => {
          gestureRef.current.startX = posRef.current.x;
          gestureRef.current.startY = posRef.current.y;
        },
        onPanResponderMove: (_event, state) => {
          const maxX = Math.max(EDGE_PADDING, width - PREVIEW_WIDTH - EDGE_PADDING);
          const maxY = Math.max(insets.top + headerHeight + 12, height - PREVIEW_HEIGHT - insets.bottom - 12);
          const nx = clamp(gestureRef.current.startX + state.dx, EDGE_PADDING, maxX);
          const ny = clamp(gestureRef.current.startY + state.dy, insets.top + headerHeight + 12, maxY);
          posRef.current = { x: nx, y: ny };
          pan.setValue({ x: nx, y: ny });
        },
        onPanResponderRelease: commit,
        onPanResponderTerminate: commit,
      }),
    [commit, headerHeight, height, insets.bottom, insets.top, pan, width]
  );

  useEffect(() => {
    const maxX = Math.max(EDGE_PADDING, width - PREVIEW_WIDTH - EDGE_PADDING);
    const maxY = Math.max(insets.top + headerHeight + 12, height - PREVIEW_HEIGHT - insets.bottom - 12);
    const nx = clamp(posRef.current.x, EDGE_PADDING, maxX);
    const ny = clamp(posRef.current.y, insets.top + headerHeight + 12, maxY);
    posRef.current = { x: nx, y: ny };
    pan.setValue({ x: nx, y: ny });
  }, [headerHeight, height, insets.bottom, insets.top, pan, width]);

  const canToggle = expanded || (cameraEnabled && !!localTrack);

  // Android'de video yüzeyi SurfaceView'dır ve ata görünümün transform'ını
  // güvenilir biçimde izlemez; kart yalnızca transform ile taşınırsa yerel
  // görüntü eski (0,0) konumunda kalıp kartın içinde görünmez. Konum bu
  // yüzden layout (left/top) ile verilir.
  return (
    <Animated.View
      style={[
        styles.preview,
        { width: PREVIEW_WIDTH, height: PREVIEW_HEIGHT, left: pan.x, top: pan.y },
      ]}
      {...responder.panHandlers}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={expanded ? t('calls.peerPreview') : t('calls.selfPreview')}
        accessibilityHint={t('calls.switchView')}
        accessibilityState={{ disabled: !canToggle }}
        disabled={!canToggle}
        onPress={onToggle}
        style={StyleSheet.absoluteFill}
      >
        {expanded ? (
          remoteCameraOn && remoteTrack ? (
            <VideoTrack
              key={`mini-remote:${remoteTrack.publication?.trackSid ?? 'remote'}:${videoEpoch}`}
              trackRef={remoteTrack.publication ? remoteTrack : undefined}
              style={StyleSheet.absoluteFill}
              objectFit="cover"
              mirror={false}
              zOrder={1}
            />
          ) : (
            <View style={styles.previewOff}>
              <Avatar uri={peerAvatarUrl} name={peerName} userId={peerUserId} size={52} />
              <Ionicons name="videocam-off" size={18} color="rgba(255,255,255,0.78)" />
              <AppText variant="small" color="rgba(255,255,255,0.78)">
                {t('calls.selfPreviewOff')}
              </AppText>
            </View>
          )
        ) : cameraEnabled && localTrack ? (
          <VideoTrack
            key={`mini-local:${localTrack.publication?.trackSid ?? 'local'}:${videoEpoch}`}
            trackRef={localTrack.publication ? localTrack : undefined}
            style={StyleSheet.absoluteFill}
            objectFit="cover"
            // Kendi önizlememiz ayna gibi gösterilir: kişi kendini alıştığı yönde
            // görür, yüz hatları doğal/estetik kalır. Yayınlanan görüntü etkilenmez;
            // karşı taraf görüntüyü aynasız (gerçek yönünde) görür.
            mirror
            zOrder={1}
          />
        ) : (
          <View style={styles.previewOff}>
            <Ionicons name="videocam-off" size={20} color="rgba(255,255,255,0.78)" />
            <AppText variant="small" color="rgba(255,255,255,0.78)">
              {t('calls.selfPreviewOff')}
            </AppText>
          </View>
        )}
      </Pressable>

      {canToggle ? (
        <View style={styles.swapBadge} pointerEvents="none">
          <Ionicons name="swap-horizontal" size={12} color="#FFFFFF" />
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  preview: {
    position: 'absolute',
    zIndex: 7,
    borderRadius: radius.lg,
    // Android SurfaceView ata görünümün overflow: hidden kırpmasını güvenilir
    // uygulamaz; kırpma açıkken video yüzeyi kaybolabildiği için yalnızca
    // iOS'ta kırpılır. Köşe yuvarlaklığı arka plan/çerçeveyle korunur.
    overflow: Platform.OS === 'ios' ? 'hidden' : 'visible',
    backgroundColor: 'rgba(11,13,16,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    // Android'de çizim ve dokunma sırası elevation'a bakar; elevation, zIndex'ten
    // büyük olursa sohbet kartının (z20) ve coin ekranının (z30) üstüne çıkıp
    // kontrollerin dokunuşunu yutar. Bu yüzden elevation === zIndex tutulur.
    elevation: 7,
    shadowColor: '#000000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  previewOff: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(11,13,16,0.88)',
  },
  swapBadge: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
});
