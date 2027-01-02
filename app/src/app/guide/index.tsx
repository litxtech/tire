import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, type ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { SIGO_BRAND } from '@/constants/brand';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { formatUsdMinor } from '@/features/coins/packages';
import { FeatureGuard } from '@/features/featureControls';
import {
  cadenceKey,
  cryptoAssetLabel,
  cryptoNetworkLabel,
  formatCoinValue,
  formatPercentBps,
  guidePackageName,
  payoutDateIso,
} from '@/features/guide/format';
import { usePlatformGuide } from '@/features/guide/store';
import { computeCallExample, computeGiftExample } from '@/features/guide/types';
import { useI18n } from '@/i18n';

type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * Kullanım talimatı: para nasıl kazanılır + uygulama nasıl kullanılır.
 *
 * Oranlar, çekim kuralları, paket komisyonları ve davet ödülleri bu sayfaya
 * sabit yazılmaz; `get_platform_guide()` sunucudaki güncel ayarları döndürür.
 * Ekran her odaklandığında ve uygulama öne geldiğinde veri tazelenir; yönetici
 * bir değeri değiştirdiğinde talimat kendiliğinden güncel hali gösterir.
 */
export default function GuideScreen() {
  return (
    <FeatureGuard feature="guide.screen">
      <GuideScreenInner />
    </FeatureGuard>
  );
}

function GuideScreenInner() {
  const { t, locale, formatNumber, formatLongDate, formatDateTime } = useI18n();
  const router = useRouter();
  const { guide, loading, refreshing, failed, refresh } = usePlatformGuide();

  useFocusEffect(
    useCallback(() => {
      void refresh(true);
    }, [refresh])
  );

  const openCards = useCallback(() => {
    router.push('/guide/cards');
  }, [router]);

  const openWallet = useCallback(() => {
    router.push({ pathname: '/wallet', params: { tab: 'withdraw' } } as Href);
  }, [router]);

  const header = (
    <>
      <BackHeader title={t('guide.title')} fallbackHref="/settings" />
      <AppText variant="caption" color={colors.textSecondary} style={styles.pageSubtitle}>
        {t('guide.subtitle')}
      </AppText>
    </>
  );

  if (!guide) {
    return (
      <Screen scroll>
        {header}
        <View style={styles.stateCard}>
          {loading || !failed ? (
            <>
              <ActivityIndicator color={colors.accent} />
              <AppText variant="caption" color={colors.textSecondary}>
                {t('guide.loading')}
              </AppText>
            </>
          ) : (
            <>
              <Notice tone="error" message={t('guide.error')} />
              <Button label={t('guide.retry')} onPress={() => void refresh(true)} />
            </>
          )}
        </View>
      </Screen>
    );
  }

  const commissionPercent = formatPercentBps(guide.callCommissionBps, locale);
  const sharePercent = formatPercentBps(guide.creatorShareBps, locale);
  const giftRecipientPercent = formatPercentBps(guide.giftRecipientBps, locale);
  const giftPlatformPercent = formatPercentBps(guide.giftCommissionBps, locale);
  const coinValue = formatCoinValue(guide.usdPerCoinMicros, locale);
  const minWithdrawalText = formatUsdMinor(guide.minWithdrawalMinor ?? 0, locale);
  const maxWithdrawalText =
    guide.maxWithdrawalMinor && guide.maxWithdrawalMinor > 0
      ? formatUsdMinor(guide.maxWithdrawalMinor, locale)
      : null;

  const examplePrice = Math.min(
    guide.maxCallPrice,
    Math.max(guide.minCallPrice, Math.round((guide.minCallPrice + guide.maxCallPrice) / 2))
  );
  const callExample = computeCallExample(guide, examplePrice);
  const giftExample = computeGiftExample(guide, 100);

  const payoutIso = payoutDateIso(guide);
  const payoutDateText = payoutIso ? formatLongDate(payoutIso) : '—';
  const cadenceText = t(cadenceKey(guide.payoutCadence));

  const tiers = guide.packageCommissionTiers;
  const referral =
    guide.referral &&
    (guide.referral.purchaseRewardMinor > 0 || guide.referral.saleRewardMinor > 0)
      ? guide.referral
      : null;

  const cryptoAssets = guide.cryptoAssets.map(cryptoAssetLabel).join(', ');
  const cryptoNetworks = guide.cryptoNetworks.map(cryptoNetworkLabel).join(', ');
  const hasCrypto =
    guide.cryptoPayoutsEnabled && cryptoAssets.length > 0 && cryptoNetworks.length > 0;

  const usdAmount = (minor: number) => formatUsdMinor(minor, locale);
  const updatedText = guide.updatedAt
    ? t('guide.updatedAt', { date: formatDateTime(guide.updatedAt) })
    : null;

  const usageSteps: { icon: IconName; title: string; body: string }[] = [
    {
      icon: 'person-circle-outline',
      title: t('guide.usage.startTitle'),
      body: t('guide.usage.startBody', {
        minPrice: formatNumber(guide.minCallPrice),
        maxPrice: formatNumber(guide.maxCallPrice),
      }),
    },
    {
      icon: 'compass-outline',
      title: t('guide.usage.discoverTitle'),
      body: t('guide.usage.discoverBody'),
    },
    {
      icon: 'videocam-outline',
      title: t('guide.usage.callsTitle'),
      body: t('guide.usage.callsBody'),
    },
    {
      icon: 'wallet-outline',
      title: t('guide.usage.coinsTitle'),
      body: t('guide.usage.coinsBody'),
    },
    {
      icon: 'gift-outline',
      title: t('guide.usage.giftsTitle'),
      body: t('guide.usage.giftsBody', { recipient: giftRecipientPercent }),
    },
    {
      icon: 'chatbubbles-outline',
      title: t('guide.usage.messagesTitle'),
      body: t('guide.usage.messagesBody'),
    },
    {
      icon: 'settings-outline',
      title: t('guide.usage.settingsTitle'),
      body: t('guide.usage.settingsBody'),
    },
  ];

  return (
    <Screen scroll>
      {header}

      {/* Canlı oran özeti: sunucudaki güncel değerler */}
      <LinearGradient
        colors={[SIGO_BRAND.primary, SIGO_BRAND.secondary]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.hero}
      >
        <View pointerEvents="none" style={styles.heroGlowOne} />
        <View pointerEvents="none" style={styles.heroGlowTwo} />
        <View style={styles.heroTopRow}>
          <View style={styles.livePill}>
            <View style={styles.liveDot} />
            <AppText variant="small" color="#FFFFFF" style={styles.livePillText}>
              {t('guide.liveBadge')}
            </AppText>
          </View>
          {refreshing ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Ionicons name="refresh-outline" size={15} color="rgba(255,255,255,0.7)" />
          )}
        </View>
        <AppText variant="title" color="#FFFFFF" style={styles.heroTitle}>
          {t('guide.liveTitle')}
        </AppText>
        <View style={styles.heroGrid}>
          <HeroRate
            label={t('guide.rate.callCommission')}
            value={commissionPercent}
            hint={t('guide.cards.youShare', { percent: sharePercent })}
          />
          <HeroRate
            label={t('guide.rate.giftRecipient')}
            value={giftRecipientPercent}
            hint={t('guide.cards.sigoShare', { percent: giftPlatformPercent })}
          />
          <HeroRate
            label={t('guide.rate.coinValue')}
            value={coinValue}
            hint={t('guide.rate.coinValueHint', { amount: coinValue })}
          />
          <HeroRate
            label={t('guide.rate.minWithdraw')}
            value={minWithdrawalText}
            hint={
              maxWithdrawalText
                ? t('guide.rate.maxWithdrawHint', { amount: maxWithdrawalText })
                : t('guide.rate.minWithdrawHint')
            }
          />
        </View>
        <View style={styles.heroFooter}>
          <Ionicons name="calendar-outline" size={14} color="rgba(255,255,255,0.85)" />
          <AppText variant="small" color="rgba(255,255,255,0.9)" style={{ flex: 1 }}>
            {t('guide.rate.cadenceHint', { cadence: cadenceText, date: payoutDateText })}
          </AppText>
        </View>
        {updatedText ? (
          <AppText variant="small" color="rgba(255,255,255,0.72)">
            {updatedText}
          </AppText>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={openCards}
          style={({ pressed }) => [styles.heroButton, pressed ? { opacity: 0.88 } : null]}
        >
          <Ionicons name="albums-outline" size={17} color={SIGO_BRAND.primary} />
          <AppText variant="heading" color={SIGO_BRAND.primary} style={styles.heroButtonLabel}>
            {t('guide.openCards')}
          </AppText>
        </Pressable>
      </LinearGradient>

      {failed ? (
        <View style={{ marginTop: spacing.md }}>
          <Notice tone="info" message={t('guide.staleNotice')} />
        </View>
      ) : null}

      {/* 1. Para nasıl kazanılır? */}
      <SectionHeading
        icon="cash-outline"
        title={t('guide.earn.title')}
        subtitle={t('guide.earn.subtitle')}
      />

      <View style={styles.card}>
        <GuideCardHeader
          icon="videocam"
          title={t('guide.earn.calls.title')}
          accent={SIGO_BRAND.primary}
        />
        <AppText variant="caption" color={colors.textSecondary} style={styles.paragraph}>
          {t('guide.earn.calls.body', {
            minPrice: formatNumber(guide.minCallPrice),
            maxPrice: formatNumber(guide.maxCallPrice),
          })}
        </AppText>
        <View style={styles.chipRow}>
          <View style={[styles.chip, { backgroundColor: colors.dangerSoft }]}>
            <AppText variant="small" color={colors.danger} style={styles.chipText}>
              {t('guide.earn.calls.commissionChip', { percent: commissionPercent })}
            </AppText>
          </View>
          <View style={[styles.chip, { backgroundColor: colors.successSoft }]}>
            <AppText variant="small" color={colors.success} style={styles.chipText}>
              {t('guide.earn.calls.shareChip', { percent: sharePercent })}
            </AppText>
          </View>
        </View>
        <View style={styles.panel}>
          <AppText variant="small" color={colors.muted} style={styles.panelTitle}>
            {t('guide.earn.calls.exampleTitle')}
          </AppText>
          <AppText variant="caption" color={colors.text} style={styles.paragraph}>
            {t('guide.earn.calls.exampleLine1', {
              price: formatNumber(callExample.priceCoins),
              gross: usdAmount(callExample.grossMinor),
            })}
          </AppText>
          <AppText variant="caption" color={colors.text} style={styles.paragraph}>
            {t('guide.earn.calls.exampleLine2', {
              commission: usdAmount(callExample.commissionMinor),
              net: usdAmount(callExample.netMinor),
              netCoins: formatNumber(callExample.netCoins),
            })}
          </AppText>
        </View>
        {guide.welcomeCallEnabled && guide.welcomeFreeMinutes > 0 ? (
          <InfoLine
            icon="sparkles-outline"
            text={t('guide.earn.calls.welcomeNote', {
              minutes: formatNumber(guide.welcomeFreeMinutes),
            })}
          />
        ) : null}
      </View>

      <View style={styles.card}>
        <GuideCardHeader icon="gift" title={t('guide.earn.gifts.title')} accent={SIGO_BRAND.gold} />
        <AppText variant="caption" color={colors.textSecondary} style={styles.paragraph}>
          {t('guide.earn.gifts.body', {
            recipient: giftRecipientPercent,
            platform: giftPlatformPercent,
          })}
        </AppText>
        <View style={styles.panel}>
          <View style={styles.splitTrack}>
            <View
              style={{
                flex: Math.max(1, guide.giftRecipientBps),
                backgroundColor: colors.success,
              }}
            />
            <View
              style={{
                flex: Math.max(1, guide.giftCommissionBps),
                backgroundColor: colors.muted,
              }}
            />
          </View>
          <AppText variant="caption" color={colors.text} style={styles.paragraph}>
            {t('guide.earn.gifts.example', {
              coins: formatNumber(giftExample.coins),
              gross: usdAmount(giftExample.grossMinor),
              net: usdAmount(giftExample.netMinor),
            })}
          </AppText>
        </View>
      </View>

      {tiers.length > 0 ? (
        <View style={styles.card}>
          <GuideCardHeader
            icon="cube"
            title={t('guide.earn.packages.title')}
            accent={colors.warning}
          />
          <AppText variant="caption" color={colors.textSecondary} style={styles.paragraph}>
            {t('guide.earn.packages.body')}
          </AppText>
          <View style={styles.panel}>
            {tiers.map((tier, tierIndex) => (
              <View
                key={tier.code}
                style={[
                  styles.tierRow,
                  tierIndex > 0
                    ? { borderTopWidth: 1, borderTopColor: colors.border }
                    : null,
                ]}
              >
                <AppText variant="caption" color={colors.text} style={{ flex: 1 }}>
                  {t('guide.cards.s4Row', { name: guidePackageName(t, tier) })}
                </AppText>
                <AppText variant="caption" color={colors.success} style={styles.amount}>
                  +{usdAmount(tier.commissionMinor)}
                </AppText>
              </View>
            ))}
          </View>
          <AppText variant="small" color={colors.muted} style={styles.note}>
            {t('guide.earn.packages.note')}
          </AppText>
        </View>
      ) : null}

      {referral ? (
        <View style={styles.card}>
          <GuideCardHeader
            icon="people"
            title={t('guide.earn.referral.title')}
            accent={colors.accent}
          />
          <AppText variant="caption" color={colors.textSecondary} style={styles.paragraph}>
            {t('guide.earn.referral.body')}
          </AppText>
          <View style={styles.panel}>
            {referral.purchaseRewardMinor > 0 ? (
              <InfoLine
                icon="card-outline"
                text={t('guide.earn.referral.purchase', {
                  min: usdAmount(referral.minPurchaseMinor),
                  reward: usdAmount(referral.purchaseRewardMinor),
                })}
              />
            ) : null}
            {referral.saleRewardMinor > 0 ? (
              <InfoLine
                icon="bag-handle-outline"
                text={t('guide.earn.referral.sale', {
                  min: usdAmount(referral.minSaleMinor),
                  reward: usdAmount(referral.saleRewardMinor),
                })}
              />
            ) : null}
          </View>
          <AppText variant="small" color={colors.muted} style={styles.note}>
            {t('guide.earn.referral.hold', {
              hours: formatNumber(referral.rewardHoldHours),
            })}
          </AppText>
        </View>
      ) : null}

      <View style={styles.card}>
        <GuideCardHeader
          icon="wallet"
          title={t('guide.earn.withdraw.title')}
          accent={colors.success}
        />
        <AppText variant="caption" color={colors.textSecondary} style={styles.paragraph}>
          {t('guide.earn.withdraw.body', {
            holdHours: formatNumber(guide.earningsHoldHours),
          })}
        </AppText>
        <View style={styles.panel}>
          <InfoLine
            icon="cash-outline"
            text={t('guide.earn.withdraw.min', { amount: minWithdrawalText })}
          />
          <InfoLine
            icon="calendar-outline"
            text={t('guide.earn.withdraw.schedule', {
              cadence: cadenceText,
              date: payoutDateText,
            })}
          />
          <InfoLine
            icon="person-circle-outline"
            text={t('guide.earn.withdraw.membership', {
              days: formatNumber(guide.membershipDaysRequired),
            })}
          />
          <InfoLine icon="shield-checkmark-outline" text={t('guide.earn.withdraw.verify')} />
          {hasCrypto ? (
            <InfoLine
              icon="logo-bitcoin"
              text={t('guide.earn.withdraw.crypto', {
                assets: cryptoAssets,
                networks: cryptoNetworks,
              })}
            />
          ) : null}
        </View>
        <Button label={t('guide.earn.withdraw.button')} variant="secondary" onPress={openWallet} />
      </View>

      {/* 2. Uygulama nasıl kullanılır? */}
      <SectionHeading
        icon="phone-portrait-outline"
        title={t('guide.usage.title')}
        subtitle={t('guide.usage.subtitle')}
      />

      {usageSteps.map((step, index) => (
        <View key={step.title} style={styles.card}>
          <View style={styles.stepHeader}>
            <View style={styles.stepIndex}>
              <AppText variant="small" color={colors.accent} style={styles.stepIndexText}>
                {formatNumber(index + 1)}
              </AppText>
            </View>
            <View style={styles.stepIcon}>
              <Ionicons name={step.icon} size={18} color={colors.accent} />
            </View>
            <AppText variant="heading" color={colors.text} style={{ flex: 1 }}>
              {step.title}
            </AppText>
          </View>
          <AppText variant="caption" color={colors.textSecondary} style={styles.paragraph}>
            {step.body}
          </AppText>
        </View>
      ))}

      <View style={styles.footerBox}>
        <Ionicons name="sync-outline" size={16} color={colors.muted} />
        <AppText variant="small" color={colors.muted} style={styles.footerText}>
          {t('guide.footerNote')}
        </AppText>
      </View>

      <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
        <Button label={t('guide.openCards')} variant="secondary" onPress={openCards} />
        <Button
          label={t('guide.openHelp')}
          variant="ghost"
          onPress={() => router.push('/help')}
        />
      </View>
    </Screen>
  );
}

function SectionHeading({
  icon,
  title,
  subtitle,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
}) {
  return (
    <View style={styles.sectionHeading}>
      <View style={styles.sectionIcon}>
        <Ionicons name={icon} size={18} color={colors.accent} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="title" color={colors.text} style={styles.sectionTitle}>
          {title}
        </AppText>
        <AppText variant="small" color={colors.textSecondary}>
          {subtitle}
        </AppText>
      </View>
    </View>
  );
}

function GuideCardHeader({
  icon,
  title,
  accent,
}: {
  icon: IconName;
  title: string;
  accent: string;
}) {
  return (
    <View style={styles.cardHeader}>
      <View style={[styles.cardHeaderIcon, { backgroundColor: `${accent}1F` }]}>
        <Ionicons name={icon} size={18} color={accent} />
      </View>
      <AppText variant="heading" color={colors.text} style={{ flex: 1 }}>
        {title}
      </AppText>
    </View>
  );
}

function HeroRate({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <View style={styles.heroTile}>
      <AppText variant="small" color="rgba(255,255,255,0.82)" style={styles.heroTileLabel}>
        {label}
      </AppText>
      <AppText variant="title" color="#FFFFFF" style={styles.heroTileValue}>
        {value}
      </AppText>
      <AppText variant="small" color="rgba(255,255,255,0.72)" numberOfLines={1}>
        {hint}
      </AppText>
    </View>
  );
}

function InfoLine({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.infoLine}>
      <Ionicons name={icon} size={15} color={colors.accent} style={{ marginTop: 1 }} />
      <AppText variant="caption" color={colors.text} style={{ flex: 1, lineHeight: 19 }}>
        {text}
      </AppText>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
  pageSubtitle: {
    marginTop: -spacing.sm,
    marginBottom: spacing.lg,
    lineHeight: 19,
  },
  stateCard: {
    marginTop: spacing.xl,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  hero: {
    borderRadius: radius.xl,
    padding: spacing.xl,
    overflow: 'hidden',
    gap: spacing.md,
  },
  heroGlowOne: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255,255,255,0.14)',
    top: -52,
    right: -34,
  },
  heroGlowTwo: {
    position: 'absolute',
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: 'rgba(255,255,255,0.08)',
    bottom: -38,
    left: -26,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#4ADE80',
  },
  livePillText: {
    fontWeight: '700',
    letterSpacing: 0.8,
    fontSize: 10,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '800',
  },
  heroGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  heroTile: {
    flexGrow: 1,
    flexBasis: '46%',
    gap: 2,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  heroTileLabel: {
    fontWeight: '600',
  },
  heroTileValue: {
    fontSize: 19,
    fontWeight: '800',
  },
  heroFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  heroButton: {
    marginTop: spacing.xs,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    alignSelf: 'flex-start',
  },
  heroButtonLabel: {
    fontSize: 14,
  },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.xl,
    marginBottom: spacing.md,
    paddingHorizontal: 2,
  },
  sectionIcon: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSoft,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardHeaderIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  paragraph: {
    lineHeight: 20,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  chipText: {
    fontWeight: '700',
  },
  panel: {
    backgroundColor: colors.background,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  panelTitle: {
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  splitTrack: {
    flexDirection: 'row',
    height: 8,
    borderRadius: radius.full,
    overflow: 'hidden',
    backgroundColor: colors.surfaceStrong,
  },
  tierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: 8,
  },
  amount: {
    fontWeight: '800',
  },
  note: {
    lineHeight: 17,
  },
  infoLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  stepIndex: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSoft,
  },
  stepIndexText: {
    fontWeight: '800',
  },
  stepIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSoft,
  },
  footerBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  footerText: {
    flex: 1,
    lineHeight: 17,
  },
}));
