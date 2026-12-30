import { Ionicons } from '@expo/vector-icons';
import { useEvent } from 'expo';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView, type VideoThumbnail } from 'expo-video';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '@/constants/theme';

interface VideoFrameProps {
  url: string;
  width: number;
  height: number;
  accessibilityLabel?: string;
}

/**
 * Mesaj balonlarında videonun ilk karesini gösterir.
 *
 * Uzak URL'den `expo-video-thumbnails` ile kare almak iOS'ta güvenilir değil
 * (senkron AVAssetImageGenerator uzak AVAsset ile başarısız oluyor). Bu yüzden
 * videoyu sessiz ve duraklatılmış bir oynatıcıya yüklüyoruz; hazır olduğunda
 * native `generateThumbnailsAsync` ile ilk kareyi üretiyoruz. Kare üretilemezse
 * duraklatılmış VideoView ilk kareyi gösterir; yükleme sürerken yer tutucu
 * görünür ve önizleme hiçbir zaman boş kalmaz.
 */
export function VideoFrame({ url, width, height, accessibilityLabel }: VideoFrameProps) {
  // Kare, ait olduğu URL ile birlikte tutulur; URL değişirse eski kare gösterilmez.
  const [generated, setGenerated] = useState<{ url: string; thumbnail: VideoThumbnail } | null>(
    null
  );
  const handleThumbnail = useCallback(
    (thumbnail: VideoThumbnail) => setGenerated({ url, thumbnail }),
    [url]
  );

  if (generated && generated.url === url) {
    return (
      <Image
        source={generated.thumbnail}
        style={{ width, height }}
        contentFit="cover"
        accessibilityLabel={accessibilityLabel}
      />
    );
  }

  return (
    <VideoFrameLoader
      key={url}
      url={url}
      width={width}
      height={height}
      accessibilityLabel={accessibilityLabel}
      onThumbnail={handleThumbnail}
    />
  );
}

/**
 * Kare üretilene kadar oynatıcıyı barındıran yükleyici. Kare hazır olunca üst
 * bileşen görsele geçer ve bu bileşen sökülür; böylece oynatıcı (ve kod çözücü)
 * sohbet listesinde asılı kalmaz — hem bellek hem ısınma azalır.
 */
function VideoFrameLoader({
  url,
  width,
  height,
  accessibilityLabel,
  onThumbnail,
}: VideoFrameProps & { onThumbnail: (thumbnail: VideoThumbnail) => void }) {
  const player = useVideoPlayer(url, (instance) => {
    instance.muted = true;
    instance.loop = false;
  });
  const status = useEvent(player, 'statusChange', { status: player.status });
  const ready = status.status === 'readyToPlay';

  useEffect(() => {
    if (!ready) return undefined;
    let active = true;
    void player
      .generateThumbnailsAsync(0.35, { maxWidth: 480 })
      .then((thumbs) => {
        if (active && thumbs[0]) onThumbnail(thumbs[0]);
      })
      .catch(() => {
        // Kare üretilemezse VideoView ilk kareyi göstermeye devam eder.
      });
    return () => {
      active = false;
    };
  }, [onThumbnail, player, ready]);

  if (ready) {
    return (
      <VideoView
        player={player}
        style={{ width, height }}
        nativeControls={false}
        contentFit="cover"
        pointerEvents="none"
        accessibilityLabel={accessibilityLabel}
      />
    );
  }

  return (
    <View
      style={[
        styles.placeholder,
        { width, height },
      ]}
    >
      <Ionicons name="videocam-outline" size={24} color={colors.muted} />
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    backgroundColor: colors.surfaceStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
