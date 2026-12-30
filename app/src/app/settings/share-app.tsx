import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useState, type ComponentProps } from 'react';
import { Linking, Pressable, Share, View, useWindowDimensions } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Screen } from '@/components/ui/Screen';
import {
  APP_SHARE_URL,
  APP_STORE_URL,
  PLAY_STORE_URL,
  WEBSITE_URL,
} from '@/config/links';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useI18n, type TranslationKey } from '@/i18n';

const HERO_IMAGE = require('../../../assets/images/app-share-hero.jpg');
const APP_ICON = require('../../../assets/icon.png');
const APP_STORE_BADGE = require('../../../assets/stories/app-store-badge.png');
const PLAY_STORE_BADGE = require('../../../assets/stories/google-play-badge.png');

// Rozet dosyalarının doğal oranları: 287x96 ve 322x96. İki rozet aynı
// yükseklikte durur; genişlikler orandan türetilir (küçük ekranda taşmaz).
const APP_STORE_RATIO = 287 / 96;
const PLAY_STORE_RATIO = 322 / 96;
const BADGE_MAX_HEIGHT = 54;

type IconName = ComponentProps<typeof Ionicons>['name'];

const FEATURES: { icon: IconName; titleKey: TranslationKey; bodyKey: TranslationKey }[] = [
  { icon: 'radio-outline', titleKey: 'shareApp.featureLive', bodyKey: 'shareApp.featureLiveBody' },
  { icon: 'videocam-outline', titleKey: 'shareApp.featureVideo', bodyKey: 'shareApp.featureVideoBody' },
  {
    icon: 'chatbubble-ellipses-outline',
    titleKey: 'shareApp.featureMessages',
    bodyKey: 'shareApp.featureMessagesBody',
  },
  { icon: 'compass-outline', titleKey: 'shareApp.featureDiscover', bodyKey: 'shareApp.featureDiscoverBody' },
  { icon: 'time-outline', titleKey: 'shareApp.featureStories', bodyKey: 'shareApp.featureStoriesBody' },
  { icon: 'gift-outline', titleKey: 'shareApp.featureGifts', bodyKey: 'shareApp.featureGiftsBody' },
];

const styles = themedStyles(() => ({
  heroCard: {
    borderRadius: radius.xl,
    overflow: 'hidden' as const,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  heroImage: {
    width: '100%' as const,
    aspectRatio: 1080 / 617,
  },
  identityRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.md,
  },
  appIcon: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
  },
  featureCard: {
    flexDirection: 'row' as const,
    alignItems: 'flex-start' as const,
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  featureIcon: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: colors.accentSoft,
  },
}));

export default function ShareAppScreen() {
  const { t } = useI18n();
  const [sharing, setSharing] = useState(false);
  const { width } = useWindowDimensions();

  // Ekran iç boşluğu (Screen: spacing.xl) düşüldükten sonra iki rozetin
  // sığabileceği en büyük ortak yükseklik; geniş ekranda 54 px'te durur.
  const contentWidth = Math.max(200, width - spacing.xl * 2);
  const badgeHeight = Math.min(
    BADGE_MAX_HEIGHT,
    (contentWidth - spacing.md) / (APP_STORE_RATIO + PLAY_STORE_RATIO)
  );
  const appStoreWidth = badgeHeight * APP_STORE_RATIO;
  const playStoreWidth = badgeHeight * PLAY_STORE_RATIO;

  async function share() {
    if (sharing) return;
    setSharing(true);
    try {
      await Share.share({
        title: 'Sigo',
        message: t('shareApp.shareMessage', { url: APP_SHARE_URL }),
      });
    } catch {
      // Paylaşım sayfası kapatıldı ya da paylaşım yapılamadı; akışı kesmeyiz.
    } finally {
      setSharing(false);
    }
  }

  return (
    <Screen scroll>
      <BackHeader title={t('settings.shareApp')} subtitle={t('app.tagline')} />

      <View style={{ gap: spacing.lg }}>
        <View style={styles.heroCard}>
          <Image source={HERO_IMAGE} style={styles.heroImage} contentFit="cover" />
        </View>

        <View style={styles.identityRow}>
          <Image source={APP_ICON} style={styles.appIcon} contentFit="cover" />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="title">Sigo</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('app.tagline')}
            </AppText>
          </View>
        </View>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            flexWrap: 'wrap',
          }}
        >
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={t('story.player.getAppStore')}
            onPress={() => void Linking.openURL(APP_STORE_URL)}
            style={({ pressed }) => (pressed ? { opacity: 0.82 } : null)}
          >
            <Image
              source={APP_STORE_BADGE}
              style={{ width: appStoreWidth, height: badgeHeight }}
              contentFit="contain"
            />
          </Pressable>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={t('story.player.getGooglePlay')}
            onPress={() => void Linking.openURL(PLAY_STORE_URL)}
            style={({ pressed }) => (pressed ? { opacity: 0.82 } : null)}
          >
            <Image
              source={PLAY_STORE_BADGE}
              style={{ width: playStoreWidth, height: badgeHeight }}
              contentFit="contain"
            />
          </Pressable>
        </View>

        <Button
          pill
          label={t('settings.shareApp')}
          loading={sharing}
          onPress={() => void share()}
        />
      </View>

      <View style={{ gap: spacing.sm, marginTop: spacing.xxl }}>
        <AppText variant="heading">{t('shareApp.featuresTitle')}</AppText>
        {FEATURES.map((feature) => (
          <View key={feature.titleKey} style={styles.featureCard}>
            <View style={styles.featureIcon}>
              <Ionicons name={feature.icon} size={21} color={colors.accent} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="body" style={{ fontWeight: '600' }}>
                {t(feature.titleKey)}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {t(feature.bodyKey)}
              </AppText>
            </View>
          </View>
        ))}
      </View>

      <View style={{ alignItems: 'center', gap: spacing.xs, marginTop: spacing.xxl }}>
        <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
          {t('shareApp.footer')}
        </AppText>
        <Pressable
          accessibilityRole="link"
          onPress={() => void Linking.openURL(WEBSITE_URL)}
          hitSlop={8}
          style={({ pressed }) => (pressed ? { opacity: 0.7 } : null)}
        >
          <AppText variant="caption" color={colors.textSecondary} style={{ fontWeight: '600' }}>
            sigochat.com
          </AppText>
        </Pressable>
      </View>
    </Screen>
  );
}
