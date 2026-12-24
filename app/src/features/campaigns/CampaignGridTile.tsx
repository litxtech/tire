import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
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
 * düşer; yüklemediyse şablonun doygun gradyanı zemini doldurur.
 */
export type CampaignGridLayout = 'strip' | 'window' | 'portrait';

const SCRIM = ['rgba(0,0,0,0)', 'rgba(0,0,0,0.35)', 'rgba(0,0,0,0.78)'] as const;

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
}: {
  banner: CampaignBannerContent;
  layout: CampaignGridLayout;
  width: number;
  height: number;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { t } = useI18n();
  const template = campaignTemplate(banner.template);
  const [pressed] = useState(() => new Animated.Value(1));
  const isStrip = layout === 'strip';
  const hasImage = Boolean(banner.image);
  /** Küçük karolarda yazı ölçeği düşer, tam genişlik bantta yükselir. */
  const scale = clamp(width / (isStrip ? 340 : 150), 0.78, 1.2);
  const titleSize = Math.round(13.5 * scale * 2) / 2;
  const bodySize = Math.round(11.5 * scale * 2) / 2;
  const noteLines = layout === 'portrait' ? 4 : isStrip ? 2 : 1;
  const showNote = Boolean(banner.note) && (layout === 'portrait' || isStrip || !banner.subtitle);

  const press = (toValue: number) => {
    Animated.spring(pressed, { toValue, speed: 34, bounciness: 4, useNativeDriver: true }).start();
  };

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
            {banner.ctaLabel.toLocaleUpperCase('tr-TR')}
          </AppText>
          <Ionicons name="arrow-forward" size={11} color={template.ink} />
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
            {hasImage ? (
              <View style={styles.stripMedia}>
                {cover}
                <LinearGradient
                  colors={['rgba(0,0,0,0.10)', 'rgba(0,0,0,0.45)']}
                  style={StyleSheet.absoluteFill}
                  pointerEvents="none"
                />
                <View style={styles.stripMediaIcon}>
                  <Ionicons name={template.icon} size={20} color={template.ink} />
                </View>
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
                <View style={styles.tag}>
                  <AppText style={styles.tagText}>{t('campaign.tag')}</AppText>
                </View>
                {banner.badge ? (
                  <View style={[styles.tag, styles.badgeStrong]}>
                    <AppText style={[styles.tagText, { color: template.ink }]}>
                      {banner.badge.toLocaleUpperCase('tr-TR')}
                    </AppText>
                  </View>
                ) : null}
              </View>
              {text}
            </View>
          </View>
        ) : (
          <>
            {cover ?? (
              <LinearGradient
                colors={template.colors as unknown as [string, string, string]}
                start={{ x: 0, y: 0.1 }}
                end={{ x: 1, y: 0.9 }}
                style={StyleSheet.absoluteFill}
              />
            )}
            {/* Okunabilirlik taraması: görsel olsa da olmasa da yazı altta kalır. */}
            <LinearGradient
              colors={hasImage ? SCRIM : ['rgba(0,0,0,0)', 'rgba(0,0,0,0.22)']}
              locations={hasImage ? [0.25, 0.62, 1] : [0, 1]}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            {!hasImage ? (
              <View pointerEvents="none" style={styles.watermark}>
                <Ionicons name={template.icon} size={Math.round(width * 0.62)} color="rgba(255,255,255,0.16)" />
              </View>
            ) : null}
            <View pointerEvents="none" style={styles.tagRow}>
              <View style={styles.tag}>
                <AppText style={styles.tagText}>{t('campaign.tag')}</AppText>
              </View>
              {banner.badge ? (
                <View style={[styles.tag, styles.badgeStrong]}>
                  <AppText style={[styles.tagText, { color: template.ink }]}>
                    {banner.badge.toLocaleUpperCase('tr-TR')}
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
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#0E1116',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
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
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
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
});
