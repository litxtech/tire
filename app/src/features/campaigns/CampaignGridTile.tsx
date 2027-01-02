import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { useI18n } from '@/i18n';
import type { CampaignBannerContent } from './content';
import { campaignTemplate } from './templates';

/**
 * Keşfet ızgarasına sabitlenen kampanya penceresi. Üç şekil desteklenir:
 *   * strip    — tam genişlik, yatay bant (görsel solda, yazı sağda).
 *   * window   — tek pencere boyutunda kare.
 *   * portrait — dikdörtgen, iki pencere yüksekliğinde; not uzun yazılabilir.
 * Yönetici görsel yüklediyse görsel tam basar, üzerine okunabilirlik taraması
 * düşer; yüklemediyse şablonun doygun gradyanı zemini doldurur. Video medyalı
 * pencerede karo açılınca video sessizce ilk 3 saniyesini oynatıp durur;
 * dokununca tam ekran oynatıcıda hemen baştan çalar.
 */
export type CampaignGridLayout = 'strip' | 'window' | 'portrait';

const SCRIM = ['rgba(0,0,0,0)', 'rgba(0,0,0,0.35)', 'rgba(0,0,0,0.78)'] as const;
/** Karodaki sessiz video önizlemesinin süresi (milisaniye). */
const PREVIEW_MS = 3000;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function CampaignGridTile({
  banner,
  layout,
  width,
  height,
  onPress,
  style,
  autoplay = true,
}: {
  banner: CampaignBannerContent;
  layout: CampaignGridLayout;
  width: number;
  height: number;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  /** Video penceresi açılınca ilk 3 saniyeyi sessiz oynatsın mı; yönetici listeleri kapatır. */
  autoplay?: boolean;
}) {
  const { t, locale } = useI18n();
  const template = campaignTemplate(banner.template);
  const [pressed] = useState(() => new Animated.Value(1));
  const isStrip = layout === 'strip';
  const hasImage = Boolean(banner.image);
  /** Video medyalı karo: kapak resmi varsa o basar, yoksa koyu zemin + oynat diski. */
  const isVideo = banner.mediaKind === 'video' && Boolean(banner.videoUrl);
  /** Bağlantısız resmî paylaşım: "SIGO" rozeti ve tam ekran açma ipucu gösterilir. */
  const official = Boolean(banner.linkless);

  // Kısa sessiz önizleme: hazır olur olmaz oynar, 3 saniye sonra durur. Hata
  // olursa ya da yönetici listesindeyse oynatıcı hiç kurulmaz; kapak+dis kalır.
  const previewUrl = isVideo && autoplay ? banner.videoUrl ?? null : null;
  const player = useVideoPlayer(previewUrl, (instance) => {
    instance.muted = true;
    instance.loop = false;
    instance.bufferOptions = { preferredForwardBufferDuration: 4, minBufferForPlayback: 1 };
  });
  const [previewing, setPreviewing] = useState(false);
  // Izgara başka sekmedeyken de ağaçta kalabilir; önizleme yalnızca ekran
  // odaktayken bir kez başlar. Sekme değişimi sırasında oynatıcı boşuna
  // çalışmaz, geri dönünce kaldığı yerden değil baştan bir kez oynar.
  const focused = useIsFocused();
  const previewedRef = useRef(false);

  useEffect(() => {
    if (!previewUrl || !focused || previewedRef.current) return;
    previewedRef.current = true;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const sub = player.addListener('playingChange', ({ isPlaying }) => {
      if (cancelled) return;
      if (!isPlaying) {
        setPreviewing(false);
        return;
      }
      setPreviewing(true);
      if (timer == null) {
        timer = setTimeout(() => {
          if (cancelled) return;
          try {
            player.pause();
          } catch {
            // oynatıcı kapanmışsa yoksay
          }
          setPreviewing(false);
        }, PREVIEW_MS);
      }
    });
    try {
      player.replay();
      player.play();
    } catch {
      // oynatıcı hazır değilse sessizce geç
    }
    return () => {
      cancelled = true;
      if (timer != null) clearTimeout(timer);
      try {
        sub.remove();
      } catch {
        // abonelik zaten kapanmışsa yoksay
      }
      try {
        player.pause();
      } catch {
        // oynatıcı kapanmışsa yoksay
      }
      setPreviewing(false);
    };
  }, [player, previewUrl, focused]);
  /** Küçük karolarda yazı ölçeği düşer, tam genişlik bantta yükselir. */
  const scale = clamp(width / (isStrip ? 340 : 150), 0.78, 1.2);
  const titleSize = Math.round(13.5 * scale * 2) / 2;
  const bodySize = Math.round(11.5 * scale * 2) / 2;
  const noteLines = layout === 'portrait' ? 4 : isStrip ? 2 : 1;
  const showNote = Boolean(banner.note) && (layout === 'portrait' || isStrip || !banner.subtitle);
  const playDisc = isStrip ? 26 : clamp(Math.round(Math.min(width, height) * 0.28), 30, 44);

  const press = (toValue: number) => {
    // Hızlı dokunuş: yay kısa sürede oturur, zıplamadan yerine gelir.
    Animated.spring(pressed, { toValue, speed: 50, bounciness: 0, useNativeDriver: true }).start();
  };

  /** Sol üst köşedeki tür rozeti: resmî bağlantısız paylaşımda "SIGO". */
  const kindTag = official ? (
    <View style={[styles.tag, styles.officialTag]}>
      <Ionicons name="shield-checkmark" size={9} color="#FFFFFF" />
      <AppText style={styles.tagText}>SIGO</AppText>
    </View>
  ) : (
    <View style={styles.tag}>
      <AppText style={styles.tagText}>{t('campaign.tag')}</AppText>
    </View>
  );

  const playBadge = isVideo && !previewing ? (
    <View pointerEvents="none" style={styles.playCenter}>
      <View
        style={[
          styles.playDisc,
          { width: playDisc, height: playDisc, borderRadius: playDisc / 2 },
        ]}
      >
        <Ionicons name="play" size={Math.round(playDisc * 0.5)} color="#FFFFFF" />
      </View>
    </View>
  ) : null;

  const text = (
    <View style={{ flex: 1, gap: 2 }}>
      <AppText numberOfLines={2} color="#FFFFFF" style={[styles.title, { fontSize: titleSize }]}>
        {banner.title}
      </AppText>
      {banner.subtitle ? (
        <AppText numberOfLines={1} color="rgba(255,255,255,0.9)" style={{ fontSize: bodySize, fontWeight: '600' }}>
          {banner.subtitle}
        </AppText>
      ) : null}
      {showNote && banner.note ? (
        <AppText
          numberOfLines={noteLines}
          color="rgba(255,255,255,0.86)"
          style={{ fontSize: Math.round(bodySize * 0.94 * 2) / 2, lineHeight: bodySize * 1.45 }}
        >
          {banner.note}
        </AppText>
      ) : null}
      {banner.ctaLabel ? (
        <View style={[styles.cta, { backgroundColor: template.colors[0] }]}>
          <AppText numberOfLines={1} color={template.ink} style={styles.ctaText}>
            {banner.ctaLabel.toLocaleUpperCase(locale)}
          </AppText>
          <Ionicons name="arrow-forward" size={11} color={template.ink} />
        </View>
      ) : official ? (
        // Bağlantısız paylaşımda buton yazısı yoksa yalnızca "tam ekran aç" ipucu durur.
        <View style={[styles.cta, styles.ctaReveal]}>
          <Ionicons name={isVideo ? 'play' : 'expand-outline'} size={11} color="#FFFFFF" />
        </View>
      ) : null}
    </View>
  );

  const cover = hasImage ? (
    <Image
      source={{ uri: banner.image ?? undefined }}
      recyclingKey={banner.id}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      cachePolicy="memory-disk"
      transition={140}
    />
  ) : null;

  /** Sessiz 3 saniyelik önizleme katmanı: kapak/zeminin üstünde, yazı ve rozetlerin altında. */
  const videoLayer = previewUrl ? (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      nativeControls={false}
      contentFit="cover"
      pointerEvents="none"
    />
  ) : null;

  return (
    <Animated.View style={{ transform: [{ scale: pressed }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[banner.badge, banner.title, banner.subtitle, banner.note].filter(Boolean).join(' · ')}
        onPress={onPress}
        onPressIn={() => press(0.975)}
        onPressOut={() => press(1)}
        style={[styles.frame, { width, height }, style]}
      >
        {isStrip ? (
          <View style={styles.stripRow}>
            {hasImage || isVideo ? (
              <View style={styles.stripMedia}>
                {hasImage ? (
                  <>
                    {cover}
                    <LinearGradient
                      colors={['rgba(0,0,0,0.10)', 'rgba(0,0,0,0.45)']}
                      style={StyleSheet.absoluteFill}
                      pointerEvents="none"
                    />
                  </>
                ) : (
                  <LinearGradient
                    colors={['#2A3347', '#0C0E14']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={StyleSheet.absoluteFill}
                  />
                )}
                {videoLayer}
                {isVideo ? (
                  playBadge
                ) : hasImage ? (
                  <View style={styles.stripMediaIcon}>
                    <Ionicons name={template.icon} size={20} color={template.ink} />
                  </View>
                ) : null}
              </View>
            ) : (
              <LinearGradient
                colors={template.colors as unknown as [string, string, string]}
                start={{ x: 0, y: 0.1 }}
                end={{ x: 1, y: 0.9 }}
                style={StyleSheet.absoluteFill}
              />
            )}
            {/* Yazı hep koyu tarama üstünde beyaz kalır; şablon değişse de okunur. */}
            {!hasImage ? (
              <LinearGradient
                colors={SCRIM}
                locations={[0, 0.45, 1]}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              />
            ) : null}
            <View style={styles.stripBody}>
              <View style={styles.tagRowStatic}>
                {kindTag}
                {banner.badge ? (
                  <View style={[styles.tag, styles.badgeStrong]}>
                    <AppText style={[styles.tagText, { color: template.ink }]}>
                      {banner.badge.toLocaleUpperCase(locale)}
                    </AppText>
                  </View>
                ) : null}
              </View>
              {text}
            </View>
          </View>
        ) : (
          <>
            {cover ??
              (isVideo ? (
                <LinearGradient
                  colors={['#2A3347', '#0C0E14']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
              ) : (
                <LinearGradient
                  colors={template.colors as unknown as [string, string, string]}
                  start={{ x: 0, y: 0.1 }}
                  end={{ x: 1, y: 0.9 }}
                  style={StyleSheet.absoluteFill}
                />
              ))}
            {videoLayer}
            {/* Okunabilirlik taraması: görsel olsa da olmasa da yazı altta kalır. */}
            <LinearGradient
              colors={hasImage || isVideo ? SCRIM : ['rgba(0,0,0,0)', 'rgba(0,0,0,0.22)']}
              locations={hasImage || isVideo ? [0.25, 0.62, 1] : [0, 1]}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            {!hasImage && !isVideo ? (
              <View pointerEvents="none" style={styles.watermark}>
                <Ionicons name={template.icon} size={Math.round(width * 0.62)} color="rgba(255,255,255,0.16)" />
              </View>
            ) : null}
            {!isStrip ? playBadge : null}
            <View pointerEvents="none" style={styles.tagRow}>
              {kindTag}
              {banner.badge ? (
                <View style={[styles.tag, styles.badgeStrong]}>
                  <AppText style={[styles.tagText, { color: template.ink }]}>
                    {banner.badge.toLocaleUpperCase(locale)}
                  </AppText>
                </View>
              ) : null}
            </View>
            <View style={styles.bottom}>{text}</View>
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  frame: {
    // Izgaranın yumuşak, oval karolarıyla aynı köşe yarıçapı; kenarlık silik.
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#0E1116',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  stripRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  stripMedia: {
    width: '38%',
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'flex-end',
    alignItems: 'flex-start',
    padding: 7,
  },
  stripMediaIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.82)',
  },
  stripBody: {
    flex: 1,
    padding: 10,
    gap: 3,
    justifyContent: 'center',
  },
  watermark: {
    position: 'absolute',
    right: -8,
    bottom: -6,
  },
  tagRow: {
    position: 'absolute',
    top: 6,
    left: 6,
    right: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  /** Resmî (bağlantısız) paylaşım rozeti: çerçevesi daha belirgin. */
  officialTag: {
    backgroundColor: 'rgba(0,0,0,0.58)',
    borderColor: 'rgba(255,255,255,0.55)',
    paddingHorizontal: 7,
  },
  playCenter: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playDisc: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.46)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.72)',
    // iOS oynat üçgeninin optik merkezi: iconu hafif sağa iter.
    paddingLeft: 3,
  },
  tagRowStatic: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  badgeStrong: {
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderColor: 'rgba(255,255,255,0.9)',
  },
  tagText: {
    color: '#FFFFFF',
    fontSize: 8.5,
    lineHeight: 11,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  bottom: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 8,
  },
  title: {
    fontWeight: '900',
    letterSpacing: -0.2,
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  cta: {
    alignSelf: 'flex-start',
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 22,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  ctaText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  /** Bağlantısız paylaşımın "tam ekran aç" ipucu diski. */
  ctaReveal: {
    backgroundColor: 'rgba(255,255,255,0.20)',
    paddingHorizontal: 0,
    width: 24,
    justifyContent: 'center',
  },
});
