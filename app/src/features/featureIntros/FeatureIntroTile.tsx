import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { WebView as RNWebView, type WebViewProps } from 'react-native-webview';
import { AppText } from '@/components/ui/AppText';
import { colors } from '@/constants/theme';
import { useI18n } from '@/i18n';
import type { FeatureIntro } from './types';
import { youtubeEmbedHtml, youtubeThumbnailUrl } from './youtube';

type WebViewInstance = InstanceType<typeof RNWebView>;
const WebView = RNWebView as unknown as new (props: WebViewProps) => WebViewInstance;

/** Küçük pencerede oynayan sessiz video önizlemesi (ilk kare duraklatılmışken görünür). */
function VideoCover({ url, preview }: { url: string; preview: boolean }) {
  const player = useVideoPlayer(url, (instance) => {
    instance.muted = true;
    instance.loop = true;
    instance.bufferOptions = { preferredForwardBufferDuration: 4, minBufferForPlayback: 1 };
  });

  useEffect(() => {
    try {
      if (preview) {
        player.play();
      } else {
        player.pause();
      }
    } catch {
      // oynatıcı hazır değilse sessizce geç
    }
  }, [player, preview]);

  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      nativeControls={false}
      contentFit="cover"
      pointerEvents="none"
    />
  );
}

function MediaLayer({
  intro,
  preview,
  radius,
}: {
  intro: FeatureIntro;
  preview: boolean;
  radius: number;
}) {
  if (intro.mediaKind === 'image' && intro.mediaUrl) {
    return (
      <Image
        source={{ uri: intro.mediaUrl }}
        recyclingKey={intro.id}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        cachePolicy="memory-disk"
        transition={140}
      />
    );
  }
  if (intro.mediaKind === 'video' && intro.mediaUrl) {
    return <VideoCover url={intro.mediaUrl} preview={preview} />;
  }
  if (intro.mediaKind === 'youtube' && intro.youtubeId) {
    return (
      <>
        <Image
          source={{ uri: youtubeThumbnailUrl(intro.youtubeId) }}
          recyclingKey={intro.id}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={140}
        />
        {preview ? (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <WebView
              source={{ html: youtubeEmbedHtml(intro.youtubeId, { autoplay: true, muted: true, loop: true, controls: false }) }}
              style={StyleSheet.absoluteFill}
              scrollEnabled={false}
              showsVerticalScrollIndicator={false}
              showsHorizontalScrollIndicator={false}
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              javaScriptEnabled
              domStorageEnabled={false}
              pointerEvents="none"
              originWhitelist={['*']}
            />
          </View>
        ) : null}
      </>
    );
  }
  return (
    <LinearGradient
      colors={['#7C5CF5', '#B84BE0', '#FF8A5B']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
    >
      <View style={styles.placeholderIcon}>
        <Ionicons name="sparkles" size={26} color="#FFFFFF" />
      </View>
    </LinearGradient>
  );
}

/**
 * Keşfet akışına ve Kişiler listesine düşen özellik tanıtım penceresi.
 * Görsel/video/YouTube kapağı pencerenin tamamına basar; altta okunabilirlik
 * taraması, üstte "Yeni" rozeti durur. Video önizlemesi yalnızca pencere
 * ekrandayken ve üzerine gelindiğinde (ya da ilk video penceresinde otomatik)
 * oynar; dokununca tam ekran izleyici açılır.
 */
export function FeatureIntroTile({
  intro,
  width,
  height,
  autoPreview = false,
  active = true,
  onOpen,
}: {
  intro: FeatureIntro;
  width: number;
  height: number;
  /** İlk medya penceresi: mobilde üzerine gelme yok, bu yüzden otomatik oynar. */
  autoPreview?: boolean;
  /** Yüzey görünür mü; gizli listede önizleme boşa çalışmasın. */
  active?: boolean;
  onOpen: (intro: FeatureIntro) => void;
}) {
  const { t } = useI18n();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );

  // Akış ızgarasının yuvarlatılmış karolarıyla bütünleşen yumuşak köşeler.
  const radius = width >= 260 ? 24 : 20;
  const wide = width >= 230;
  const hasPlayableMedia = intro.mediaKind === 'video' || intro.mediaKind === 'youtube';
  const preview = active && focused && hasPlayableMedia && (hovered || autoPreview);

  const frameStyle = { width, height, borderRadius: radius };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={intro.title}
      onPress={() => onOpen(intro)}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [styles.frame, frameStyle, pressed ? { opacity: 0.92 } : null]}
    >
      <MediaLayer intro={intro} preview={preview} radius={radius} />

      <LinearGradient
        colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.18)', 'rgba(0,0,0,0.82)']}
        locations={[0, 0.42, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />

      <View style={styles.topRow} pointerEvents="none">
        <View style={styles.badge}>
          <Ionicons name="sparkles" size={10} color="#FFE3A3" />
          <AppText numberOfLines={1} style={styles.badgeText}>
            {t('discover.surface.new')}
          </AppText>
        </View>
        <View style={styles.expandBadge}>
          <Ionicons name={hasPlayableMedia ? 'play' : 'expand-outline'} size={11} color="#FFFFFF" />
        </View>
      </View>

      <View style={styles.bottom} pointerEvents="none">
        <AppText
          numberOfLines={wide ? 2 : 2}
          color="#FFFFFF"
          style={[styles.title, wide ? styles.titleWide : null]}
        >
          {intro.title}
        </AppText>
        {intro.body ? (
          <AppText
            numberOfLines={wide ? 2 : 1}
            color="rgba(255,255,255,0.86)"
            style={[styles.body, wide ? styles.bodyWide : null]}
          >
            {intro.body}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
    backgroundColor: colors.surfaceStrong,
    ...Platform.select({
      web: { boxShadow: '0 4px 14px rgba(10, 8, 24, 0.12)' } as object,
      default: {},
    }),
  },
  placeholderIcon: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.9,
  },
  topRow: {
    position: 'absolute',
    top: 8,
    start: 8,
    end: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    height: 20,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.56)',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    lineHeight: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  expandBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  bottom: {
    position: 'absolute',
    start: 10,
    end: 10,
    bottom: 9,
    gap: 2,
  },
  title: {
    fontSize: 13,
    lineHeight: 16.5,
    fontWeight: '800',
  },
  titleWide: {
    fontSize: 15,
    lineHeight: 19,
  },
  body: {
    fontSize: 10.5,
    lineHeight: 13.5,
    fontWeight: '500',
  },
  bodyWide: {
    fontSize: 11.5,
    lineHeight: 15,
  },
});
