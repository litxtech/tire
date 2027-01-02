import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius } from '@/constants/theme';
import { formatMediaDuration } from '../utils';

interface MediaThumbProps {
  uri: string;
  kind: 'image' | 'video';
  width: number;
  height: number;
  borderRadius?: number;
  durationMs?: number | null;
  showPlay?: boolean;
  /** Video süre rozetinin konumu; şeritte tek kullanımlık rozetiyle çakışmasın. */
  durationPosition?: 'left' | 'right';
}

/** Yerel görsel/video küçük resmi; video kareleri bir kez üretilip önbellekte tutulur. */
const videoThumbs = new Map<string, string>();

export function MediaThumb({
  uri,
  kind,
  width,
  height,
  borderRadius = radius.sm,
  durationMs,
  showPlay = true,
  durationPosition = 'left',
}: MediaThumbProps) {
  const [thumb, setThumb] = useState<{ uri: string; value: string | null }>(() => ({
    uri,
    value: kind === 'video' ? (videoThumbs.get(uri) ?? null) : null,
  }));
  // Önbellekteki kare, uri değişse bile effect içinde setState çağırmadan
  // doğrudan türetilir.
  const thumbUri = thumb.uri === uri ? thumb.value : (videoThumbs.get(uri) ?? null);

  useEffect(() => {
    if (kind !== 'video') return;
    if (videoThumbs.has(uri)) return;
    let active = true;
    void VideoThumbnails.getThumbnailAsync(uri, { time: 250, quality: 0.45 })
      .then((result) => {
        if (!active || !result?.uri) return;
        videoThumbs.set(uri, result.uri);
        setThumb({ uri, value: result.uri });
      })
      .catch(() => {
        // Kare üretilemezse koyu yer tutucu görünür; gönderim yine çalışır.
      });
    return () => {
      active = false;
    };
  }, [kind, uri]);

  const compact = width < 90;
  const iconSize = compact ? 20 : 28;

  return (
    <View
      style={{
        width,
        height,
        borderRadius,
        overflow: 'hidden',
        backgroundColor: colors.surfaceStrong,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {kind === 'image' ? (
        <Image
          source={{ uri }}
          style={{ width, height }}
          contentFit="cover"
          transition={80}
        />
      ) : thumbUri ? (
        <Image source={{ uri: thumbUri }} style={{ width, height }} contentFit="cover" transition={80} />
      ) : (
        <Ionicons name="videocam-outline" size={iconSize} color={colors.muted} />
      )}

      {kind === 'video' && showPlay ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: compact ? 28 : 42,
            height: compact ? 28 : 42,
            borderRadius: compact ? 14 : 21,
            backgroundColor: 'rgba(0,0,0,0.38)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="play" size={compact ? 15 : 22} color="#fff" style={{ marginLeft: 2 }} />
        </View>
      ) : null}

      {kind === 'video' && durationMs ? (
        <View
          style={{
            position: 'absolute',
            ...(durationPosition === 'right' ? { right: 5 } : { left: 4 }),
            bottom: 5,
            borderRadius: radius.full,
            paddingHorizontal: 6,
            paddingVertical: 2,
            backgroundColor: 'rgba(0,0,0,0.58)',
          }}
        >
          <AppText variant="small" color="#fff" style={{ fontSize: compact ? 9 : 11 }}>
            {formatMediaDuration(durationMs)}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}
