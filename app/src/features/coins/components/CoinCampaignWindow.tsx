import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useCallback, useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { radius, spacing } from '@/constants/theme';
import {
  BUILTIN_COIN_CAMPAIGN_FEED_ID,
  BUILTIN_COIN_CAMPAIGN_GRID_ID,
  builtinCoinCampaignRow,
  trackBuiltinCoinCampaignTap,
} from '@/features/campaigns/builtinCoin';
import { trackCampaignShown } from '@/features/campaigns/targets';
import { useI18n } from '@/i18n';

const COIN_CAMPAIGN_IMAGE = require('../../../../assets/images/coin-campaign-window.jpg');

const GOLD_CTA: readonly [string, string, string] = ['#FFF3B8', '#FFD166', '#FFB13B'];
const BADGE_GRADIENT: readonly [string, string] = ['#FFE48A', '#FFB224'];

interface CoinCampaignWindowProps {
  width: number;
  height: number;
  onPress: () => void;
}

/**
 * Kadın/erkek kişi pencereleriyle aynı ölçüde, ızgaranın arasına giren coin
 * paketi kampanya penceresi. Görsel uygulamayla birlikte gelir (ağ isteği
 * yoktur, sürekli animasyon çalıştırmaz); paket fiyatları ve bonusları
 * değiştirilmez, yalnızca mevcut en düşük birim fiyatlı paketlerin satın alma
 * sayfası açılır.
 */
export const CoinCampaignWindow = memo(function CoinCampaignWindow({
  width,
  height,
  onPress,
}: CoinCampaignWindowProps) {
  const { t } = useI18n();
  const compact = width < 132;
  const narrow = width < 112;
  const row = useMemo(
    () => builtinCoinCampaignRow(BUILTIN_COIN_CAMPAIGN_GRID_ID, 'discover_grid', t),
    [t]
  );

  useEffect(() => {
    trackCampaignShown(row, 'discover_grid');
  }, [row]);

  const handlePress = useCallback(() => {
    trackBuiltinCoinCampaignTap(row, 'discover_grid');
    onPress();
  }, [onPress, row]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('coins.campaign.a11y')}
      onPress={handlePress}
      style={({ pressed }) => [
        styles.frame,
        { width, height },
        pressed ? styles.pressed : null,
      ]}
    >
      <Image
        source={COIN_CAMPAIGN_IMAGE}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        cachePolicy="memory-disk"
        transition={0}
      />

      {/* Üstte rozetin okunması, altta metinlerin net görünmesi için karartma. */}
      <LinearGradient
        colors={['rgba(8,5,0,0.46)', 'rgba(8,5,0,0)']}
        pointerEvents="none"
        style={styles.topScrim}
      />
      <LinearGradient
        colors={['rgba(8,5,0,0)', 'rgba(8,5,0,0.58)', 'rgba(8,5,0,0.95)']}
        locations={[0.34, 0.58, 1]}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      />

      <View style={[styles.badge, compact ? styles.badgeCompact : null]} pointerEvents="none">
        <LinearGradient
          colors={BADGE_GRADIENT}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <Ionicons name="flame" size={compact ? 9 : 10} color="#4A2600" />
        <AppText
          numberOfLines={1}
          color="#3D2100"
          style={[styles.badgeText, compact ? styles.badgeTextCompact : null]}
        >
          {t('coins.campaign.badge')}
        </AppText>
      </View>

      <View style={styles.sparkle} pointerEvents="none">
        <Ionicons name="sparkles" size={compact ? 11 : 13} color="#FFE9A6" />
      </View>

      <View style={[styles.content, compact ? styles.contentCompact : null]} pointerEvents="none">
        <AppText
          numberOfLines={2}
          color="#FFF8E1"
          style={[styles.title, compact ? styles.titleCompact : null]}
        >
          {t('coins.campaign.title')}
        </AppText>
        <AppText
          numberOfLines={narrow ? 2 : 1}
          color="rgba(255,244,214,0.88)"
          style={[styles.subtitle, compact ? styles.subtitleCompact : null]}
        >
          {t('coins.campaign.subtitle')}
        </AppText>
        <View style={[styles.cta, compact ? styles.ctaCompact : null]}>
          <LinearGradient
            colors={GOLD_CTA}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <AppText
            numberOfLines={1}
            color="#3D2100"
            style={[styles.ctaText, compact ? styles.ctaTextCompact : null]}
          >
            {t('coins.campaign.cta')}
          </AppText>
          <Ionicons name="arrow-forward" size={compact ? 10 : 12} color="#3D2100" />
        </View>
      </View>
    </Pressable>
  );
});

/**
 * Akış başlığındaki arama satırının yanında duran altın kampanya düğmesi.
 * Dokununca aynı coin satın alma sayfası açılır.
 */
export const CoinCampaignHeaderButton = memo(function CoinCampaignHeaderButton({
  onPress,
}: {
  onPress: () => void;
}) {
  const { t } = useI18n();
  const row = useMemo(
    () => builtinCoinCampaignRow(BUILTIN_COIN_CAMPAIGN_FEED_ID, 'discover_header', t),
    [t]
  );

  useEffect(() => {
    trackCampaignShown(row, 'discover_header');
  }, [row]);

  const handlePress = useCallback(() => {
    trackBuiltinCoinCampaignTap(row, 'discover_header');
    onPress();
  }, [onPress, row]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('coins.campaign.a11y')}
      onPress={handlePress}
      style={({ pressed }) => [styles.headerButton, pressed ? styles.headerButtonPressed : null]}
    >
      <LinearGradient
        colors={GOLD_CTA}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Ionicons name="logo-bitcoin" size={15} color="#4A2600" />
      <AppText numberOfLines={1} color="#3D2100" style={styles.headerButtonText}>
        {t('coins.campaign.badge')}
      </AppText>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  frame: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: '#120C04',
    borderWidth: 1.5,
    borderColor: 'rgba(255,209,102,0.72)',
  },
  pressed: {
    opacity: 0.92,
  },
  topScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 54,
  },
  badge: {
    position: 'absolute',
    top: spacing.xs,
    start: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: radius.full,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.55)',
  },
  badgeCompact: {
    paddingHorizontal: 6,
    paddingVertical: 2.5,
  },
  badgeText: {
    fontSize: 9.5,
    lineHeight: 12,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  badgeTextCompact: {
    fontSize: 8.5,
    lineHeight: 11,
  },
  sparkle: {
    position: 'absolute',
    top: spacing.xs + 2,
    end: spacing.xs + 2,
  },
  content: {
    position: 'absolute',
    left: spacing.sm,
    right: spacing.sm,
    bottom: spacing.sm,
    gap: 4,
  },
  contentCompact: {
    left: 7,
    right: 7,
    bottom: 7,
    gap: 3,
  },
  title: {
    fontSize: 16,
    lineHeight: 19,
    fontWeight: '900',
    letterSpacing: -0.2,
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  titleCompact: {
    fontSize: 12.5,
    lineHeight: 15,
    letterSpacing: -0.1,
  },
  subtitle: {
    fontSize: 10.5,
    lineHeight: 13,
    fontWeight: '700',
  },
  subtitleCompact: {
    fontSize: 9,
    lineHeight: 11.5,
  },
  cta: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.6)',
  },
  ctaCompact: {
    marginTop: 1,
    paddingHorizontal: 7,
    paddingVertical: 4,
    gap: 3,
  },
  ctaText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '900',
    letterSpacing: 0.1,
  },
  ctaTextCompact: {
    fontSize: 9.5,
    lineHeight: 12,
  },
  headerButton: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    borderRadius: radius.full,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.62)',
  },
  headerButtonPressed: {
    opacity: 0.86,
  },
  headerButtonText: {
    fontSize: 10.5,
    lineHeight: 13,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
});
