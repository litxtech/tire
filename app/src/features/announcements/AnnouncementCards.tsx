import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView as RNWebView, type WebViewProps } from 'react-native-webview';
import { AppText } from '@/components/ui/AppText';
import { colors } from '@/constants/theme';
import { youtubeEmbedHtml } from '@/features/featureIntros/youtube';
import { useI18n } from '@/i18n';
import { ANNOUNCEMENT_ACCENT_COLORS, type AnnouncementCard } from './types';

type WebViewInstance = InstanceType<typeof RNWebView>;
const WebView = RNWebView as unknown as new (props: WebViewProps) => WebViewInstance;

const SURFACE = '#14161F';
const PANEL = 'rgba(255,255,255,0.045)';

interface AnnouncementCardsProps {
  eyebrow: string;
  cards: AnnouncementCard[];
  onClose: () => void;
  onComplete: () => void;
  /** Karttaki bağlantı düğmesine basıldığında çağrılır (kullanıcı kapısı kapatıp açar). */
  onLink?: (url: string) => void;
}

function InlineVideo({ url }: { url: string }) {
  const player = useVideoPlayer(url, (instance) => {
    instance.loop = false;
    instance.bufferOptions = { preferredForwardBufferDuration: 4, minBufferForPlayback: 1 };
  });

  return (
    <VideoView
      player={player}
      style={styles.media}
      nativeControls
      contentFit="contain"
    />
  );
}

function InlineYouTube({ videoId }: { videoId: string }) {
  return (
    <View style={styles.mediaFrame}>
      <WebView
        source={{
          html: youtubeEmbedHtml(videoId, { autoplay: false, controls: true }),
        }}
        style={StyleSheet.absoluteFill}
        scrollEnabled={false}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        allowsInlineMediaPlayback
        allowsFullscreenVideo
        mediaPlaybackRequiresUserAction
        javaScriptEnabled
        domStorageEnabled
        originWhitelist={['*']}
      />
    </View>
  );
}

function CardMedia({ card }: { card: AnnouncementCard }) {
  if (card.mediaKind === 'image' && card.mediaUrl) {
    return (
      <Image
        source={{ uri: card.mediaUrl }}
        style={styles.media}
        contentFit="cover"
        cachePolicy="memory-disk"
        transition={160}
      />
    );
  }
  if (card.mediaKind === 'video' && card.mediaUrl) {
    return <InlineVideo url={card.mediaUrl} />;
  }
  if (card.mediaKind === 'youtube' && card.youtubeId) {
    return <InlineYouTube videoId={card.youtubeId} />;
  }
  return null;
}

/**
 * Tam ekran açılır duyuru kartları. Komisyon tanıtım kartlarıyla aynı düz
 * koyu tasarımı paylaşır; yönetici önizlemesi ve kullanıcı kapısı aynı
 * bileşeni kullandığından önizleme kullanıcının göreceğinin birebir aynısıdır.
 *
 * İçerik sunucudan gelir: üst etiket, bir veya birden fazla kart; her kartta
 * vurgu rengi, başlık, metin, resim/video/YouTube ve isteğe bağlı bağlantı
 * düğmesi bulunur. Kapatma (X, geri tuşu, son karttaki "Anladım") kapı
 * tarafından yönetilir; bağlantı düğmesi de kapıda kapatıp yönlendirir.
 */
export function AnnouncementCards({
  eyebrow,
  cards,
  onClose,
  onComplete,
  onLink,
}: AnnouncementCardsProps) {
  const { t, formatNumber, isRTL } = useI18n();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [direction, setDirection] = useState(1);
  const [enter] = useState(() => new Animated.Value(1));
  const [step] = useState(() => new Animated.Value(1));

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReducedMotion)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      enter.setValue(1);
      return;
    }
    enter.setValue(0);
    Animated.timing(enter, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [enter, reducedMotion]);

  useEffect(() => {
    if (reducedMotion) {
      step.setValue(1);
      return;
    }
    step.setValue(0);
    Animated.timing(step, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [index, reducedMotion, step]);

  const total = cards.length;
  const safeIndex = Math.max(0, Math.min(index, total - 1));
  const card = cards[safeIndex];

  if (!card) return null;

  const accent = ANNOUNCEMENT_ACCENT_COLORS[card.accent] ?? ANNOUNCEMENT_ACCENT_COLORS.pink;
  const isLast = safeIndex === total - 1;

  const goTo = (next: number) => {
    if (next < 0 || next >= total || next === safeIndex) return;
    setDirection(next > safeIndex ? 1 : -1);
    setIndex(next);
  };

  const handlePrimary = () => {
    if (isLast) {
      onComplete();
      return;
    }
    goTo(safeIndex + 1);
  };

  const cardTranslateX = step.interpolate({
    inputRange: [0, 1],
    outputRange: [direction * (isRTL ? -24 : 24), 0],
  });
  const cardScale = step.interpolate({
    inputRange: [0, 1],
    outputRange: [0.98, 1],
  });

  const hasMedia =
    (card.mediaKind === 'image' && Boolean(card.mediaUrl)) ||
    (card.mediaKind === 'video' && Boolean(card.mediaUrl)) ||
    (card.mediaKind === 'youtube' && Boolean(card.youtubeId));
  const linkUrl = card.linkUrl;
  const linkLabel = card.linkLabel;

  return (
    <Animated.View style={[styles.root, { opacity: enter }]} accessibilityViewIsModal>
      <View
        style={[
          styles.content,
          {
            paddingTop: Math.max(insets.top, 14) + 8,
            paddingBottom: Math.max(insets.bottom, 14),
          },
        ]}
      >
        <View style={[styles.topBar, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <AppText style={styles.eyebrowText} numberOfLines={2}>
            {eyebrow}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('guide.cards.close')}
            hitSlop={10}
            onPress={onClose}
            style={({ pressed }) => [styles.closeButton, pressed ? { opacity: 0.65 } : null]}
          >
            <Ionicons name="close" size={20} color={colors.lobbyText} />
          </Pressable>
        </View>

        {total > 1 ? (
          <View style={styles.progressWrap}>
            <View style={[styles.progressRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              {cards.map((item, itemIndex) => (
                <View key={itemIndex} style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: itemIndex <= safeIndex ? '100%' : '0%',
                        backgroundColor: itemIndex <= safeIndex ? accent : 'transparent',
                      },
                    ]}
                  />
                </View>
              ))}
            </View>
            <AppText variant="small" color={colors.lobbyTextMuted} style={styles.stepLabel}>
              {t('guide.cards.step', {
                current: formatNumber(safeIndex + 1),
                total: formatNumber(total),
              })}
            </AppText>
          </View>
        ) : null}

        <Animated.View
          style={[
            styles.cardArea,
            { opacity: step, transform: [{ translateX: cardTranslateX }, { scale: cardScale }] },
          ]}
        >
          <View style={styles.cardInner}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.cardScroll}
              bounces={false}
            >
              <View style={[styles.accentBar, { backgroundColor: accent }]} />
              <AppText style={styles.cardTitle}>{card.title}</AppText>
              {card.body ? <AppText style={styles.cardBody}>{card.body}</AppText> : null}
              {hasMedia ? <CardMedia card={card} /> : null}
              {linkLabel && linkUrl && onLink ? (
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={linkLabel}
                  onPress={() => onLink(linkUrl)}
                  style={({ pressed }) => [
                    styles.linkButton,
                    { borderColor: accent },
                    pressed ? { opacity: 0.75 } : null,
                  ]}
                >
                  <AppText style={[styles.linkLabel, { color: accent }]} numberOfLines={2}>
                    {linkLabel}
                  </AppText>
                  <Ionicons
                    name={isRTL ? 'arrow-back' : 'arrow-forward'}
                    size={18}
                    color={accent}
                  />
                </Pressable>
              ) : null}
            </ScrollView>
          </View>
        </Animated.View>

        <View style={styles.footer}>
          <View style={[styles.footerRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            {safeIndex > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => goTo(safeIndex - 1)}
                style={({ pressed }) => [styles.backButton, pressed ? { opacity: 0.7 } : null]}
              >
                <AppText variant="heading" color={colors.lobbyText} style={styles.buttonLabel}>
                  {t('guide.cards.back')}
                </AppText>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={handlePrimary}
              style={({ pressed }) => [
                styles.primaryButton,
                { backgroundColor: isLast ? accent : '#FFFFFF' },
                pressed ? { opacity: 0.85 } : null,
              ]}
            >
              <AppText variant="heading" color="#0B0C12" style={styles.buttonLabel}>
                {isLast ? t('guide.cards.done') : t('guide.cards.next')}
              </AppText>
            </Pressable>
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0B0C12',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  topBar: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  eyebrowText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: colors.lobbyTextMuted,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  progressWrap: {
    marginTop: 18,
    gap: 8,
  },
  progressRow: {
    gap: 6,
  },
  progressTrack: {
    flex: 1,
    height: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.10)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  stepLabel: {
    textAlign: 'center',
    letterSpacing: 0.4,
  },
  cardArea: {
    flex: 1,
    marginTop: 16,
  },
  cardInner: {
    flex: 1,
    borderRadius: 24,
    backgroundColor: SURFACE,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
  },
  cardScroll: {
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 22,
    gap: 12,
  },
  accentBar: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  cardTitle: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '800',
    color: colors.lobbyText,
    letterSpacing: -0.5,
  },
  cardBody: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.lobbyTextSecondary,
  },
  media: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 16,
    backgroundColor: '#0F1118',
    overflow: 'hidden',
  },
  mediaFrame: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 16,
    backgroundColor: '#000000',
    overflow: 'hidden',
  },
  linkButton: {
    marginTop: 4,
    minHeight: 50,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    backgroundColor: PANEL,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  linkLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
  },
  footer: {
    paddingTop: 16,
    gap: 10,
  },
  footerRow: {
    gap: 10,
  },
  backButton: {
    height: 52,
    paddingHorizontal: 22,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  primaryButton: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
});
