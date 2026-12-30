import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView as RNWebView, type WebViewProps } from 'react-native-webview';
import { AppText } from '@/components/ui/AppText';
import { useI18n } from '@/i18n';
import type { FeatureIntro } from './types';
import { youtubeEmbedHtml } from './youtube';

type WebViewInstance = InstanceType<typeof RNWebView>;
const WebView = RNWebView as unknown as new (props: WebViewProps) => WebViewInstance;

const BG = '#07070C';

function FullscreenVideo({ url }: { url: string }) {
  const player = useVideoPlayer(url, (instance) => {
    instance.loop = true;
  });

  useEffect(() => {
    try {
      player.play();
    } catch {
      // oynatıcı hazır değilse sessizce geç
    }
  }, [player]);

  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      nativeControls
      contentFit="contain"
    />
  );
}

/**
 * Tam ekran, sade özellik tanıtımı: medya (görsel / video / YouTube) üstte
 * geniş alanda otomatik oynar; başlık ve metin altta okunur bir koyu zeminde
 * durur. Sekme çubuğunun üstünde native Modal olarak açılır.
 */
function FeatureIntroFullscreen({ intro, onClose }: { intro: FeatureIntro; onClose: () => void }) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const hasMedia = intro.mediaKind !== 'none';

  const media = (
    <View style={styles.mediaBox}>
      {intro.mediaKind === 'image' && intro.mediaUrl ? (
        <Image
          source={{ uri: intro.mediaUrl }}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          cachePolicy="memory-disk"
          transition={160}
        />
      ) : null}
      {intro.mediaKind === 'video' && intro.mediaUrl ? (
        <FullscreenVideo url={intro.mediaUrl} />
      ) : null}
      {intro.mediaKind === 'youtube' && intro.youtubeId ? (
        <WebView
          source={{
            html: youtubeEmbedHtml(intro.youtubeId, { autoplay: true, controls: true }),
          }}
          style={StyleSheet.absoluteFill}
          scrollEnabled={false}
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          allowsInlineMediaPlayback
          allowsFullscreenVideo
          mediaPlaybackRequiresUserAction={false}
          javaScriptEnabled
          domStorageEnabled
          originWhitelist={['*']}
        />
      ) : null}
      {!hasMedia ? (
        <LinearGradient
          colors={['#2B1B5E', '#5B2C8C', '#0B0A14']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
    </View>
  );

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      {hasMedia ? (
        media
      ) : (
        <View style={styles.textOnlyHero}>
          <View style={styles.heroIcon}>
            <Ionicons name="sparkles" size={30} color="#FFFFFF" />
          </View>
        </View>
      )}

      <View style={[styles.textPanel, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View style={styles.kicker}>
          <Ionicons name="sparkles" size={12} color="#FFD98A" />
          <AppText style={styles.kickerText}>{t('discover.surface.new')}</AppText>
        </View>
        <AppText color="#FFFFFF" style={styles.title} numberOfLines={3}>
          {intro.title}
        </AppText>
        {intro.body ? (
          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            <AppText color="rgba(255,255,255,0.82)" style={styles.body}>
              {intro.body}
            </AppText>
          </ScrollView>
        ) : null}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        hitSlop={10}
        onPress={onClose}
        style={({ pressed }) => [
          styles.closeButton,
          { top: insets.top + 10 },
          pressed ? { opacity: 0.75 } : null,
        ]}
      >
        <Ionicons name="close" size={22} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

export function FeatureIntroViewer({
  intro,
  onClose,
}: {
  intro: FeatureIntro | null;
  onClose: () => void;
}) {
  if (!intro) return null;
  return (
    <Modal
      visible
      animationType="fade"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <FeatureIntroFullscreen key={intro.id} intro={intro} onClose={onClose} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BG,
  },
  mediaBox: {
    flex: 1,
    minHeight: 0,
    backgroundColor: '#000000',
    overflow: 'hidden',
  },
  textOnlyHero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  textPanel: {
    paddingHorizontal: 22,
    paddingTop: 18,
    gap: 6,
    backgroundColor: BG,
  },
  kicker: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    height: 22,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.09)',
    marginBottom: 2,
  },
  kickerText: {
    color: '#FFE3A3',
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  title: {
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '800',
  },
  bodyScroll: {
    maxHeight: 168,
    marginTop: 2,
  },
  bodyContent: {
    paddingBottom: 4,
  },
  body: {
    fontSize: 14.5,
    lineHeight: 21.5,
  },
  closeButton: {
    position: 'absolute',
    end: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.52)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
});
