import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { VipBadge } from '@/components/ui/VipBadge';
import { VipMemberChip } from '@/components/ui/VipMemberChip';
import { radius, spacing } from '@/constants/theme';
import { localCurrencyForCountry } from '@/features/earnings/format';
import { usePreferredCountryCode } from '@/features/localization/countryPreference';
import { useVipBilling } from '@/features/vip/useVipBilling';
import { refreshVipStatus, useVipStatusState } from '@/features/vip/statusStore';
import {
  VIP_BACKGROUND_GRADIENT,
  VIP_COLORS,
  VIP_GOLD_GRADIENT,
  VIP_HEADER_GLOW,
} from '@/features/vip/vipTheme';
import type { VipLevel, VipProduct } from '@/features/vip/types';
import { VipOfferCard, type VipOfferPlan } from '@/features/vip/components/VipOfferCard';
import { VipWindowPreview } from '@/features/vip/components/VipWindowPreview';
import { VipPurchaseCelebration } from '@/features/vip/components/VipPurchaseCelebration';
import { formatCurrencyMinor } from '@/i18n/formatting';
import { useI18n, type TranslationKey } from '@/i18n';

type IconName = keyof typeof Ionicons.glyphMap;

const BENEFITS: { icon: IconName; titleKey: TranslationKey; bodyKey: TranslationKey }[] = [
  { icon: 'ribbon', titleKey: 'vip.benefit.badge', bodyKey: 'vip.benefit.badgeDesc' },
  { icon: 'diamond-outline', titleKey: 'vip.benefit.frames', bodyKey: 'vip.benefit.framesDesc' },
  { icon: 'options-outline', titleKey: 'vip.benefit.filters', bodyKey: 'vip.benefit.filtersDesc' },
  { icon: 'eye-outline', titleKey: 'vip.benefit.visibility', bodyKey: 'vip.benefit.visibilityDesc' },
  { icon: 'color-palette-outline', titleKey: 'vip.benefit.themes', bodyKey: 'vip.benefit.themesDesc' },
  { icon: 'headset-outline', titleKey: 'vip.benefit.support', bodyKey: 'vip.benefit.supportDesc' },
];

const OFFER_PERKS: { icon: IconName; titleKey: TranslationKey; bodyKey: TranslationKey }[] = [
  { icon: 'sparkles-outline', titleKey: 'vip.offer.perkWindowTitle', bodyKey: 'vip.offer.perkWindowDesc' },
  { icon: 'ribbon-outline', titleKey: 'vip.prestige.badge', bodyKey: 'vip.prestige.badgeDesc' },
  { icon: 'star-outline', titleKey: 'vip.prestige.showcase', bodyKey: 'vip.prestige.showcaseDesc' },
];

const UNLOCK_ITEMS: { icon: IconName; labelKey: TranslationKey }[] = [
  { icon: 'sparkles-outline', labelKey: 'vip.unlock.frame' },
  { icon: 'ribbon', labelKey: 'vip.benefit.badge' },
  { icon: 'color-palette-outline', labelKey: 'vip.theme.title' },
  { icon: 'options-outline', labelKey: 'vip.filters.title' },
  { icon: 'eye-outline', labelKey: 'vip.benefit.visibility' },
  { icon: 'headset-outline', labelKey: 'vip.benefit.support' },
];

const COMPARE_ROWS: { icon: IconName; labelKey: TranslationKey }[] = [
  { icon: 'layers-outline', labelKey: 'vip.compare.windows' },
  { icon: 'ribbon-outline', labelKey: 'vip.compare.badge' },
  { icon: 'sparkles-outline', labelKey: 'vip.compare.showcase' },
  { icon: 'eye-outline', labelKey: 'vip.compare.visibility' },
  { icon: 'options-outline', labelKey: 'vip.compare.filters' },
  { icon: 'diamond-outline', labelKey: 'vip.compare.frames' },
  { icon: 'color-palette-outline', labelKey: 'vip.compare.themes' },
  { icon: 'headset-outline', labelKey: 'vip.compare.support' },
];

const LEVEL_PROGRESS: Record<VipLevel, { next: VipLevel | null; threshold: number }> = {
  member: { next: 'silver', threshold: 3 },
  silver: { next: 'gold', threshold: 6 },
  gold: { next: 'elite', threshold: 12 },
  elite: { next: null, threshold: 12 },
};

const POLICY_ITEMS: {
  icon: IconName;
  titleKey: TranslationKey;
  bodyKey: TranslationKey;
}[] = [
  { icon: 'refresh-outline', titleKey: 'vip.policy.renewTitle', bodyKey: 'vip.policy.renewBody' },
  { icon: 'settings-outline', titleKey: 'vip.policy.manageTitle', bodyKey: 'vip.policy.manageBody' },
  { icon: 'card-outline', titleKey: 'vip.policy.refundTitle', bodyKey: 'vip.policy.refundBody' },
  { icon: 'diamond-outline', titleKey: 'vip.policy.digitalTitle', bodyKey: 'vip.policy.digitalBody' },
];

const ERROR_KEYS: Record<string, TranslationKey> = {
  cancelled: 'vip.error.cancelled',
  failed: 'vip.error.failed',
  verify: 'vip.error.verify',
  notConfigured: 'vip.error.notConfigured',
  storeUnavailable: 'vip.error.storeUnavailable',
};

function localPrice(
  product: VipProduct,
  country: string | null | undefined,
  locale: string,
  preferredCurrency?: string | null
): { display: string; minor: number | null; currency: string | null } {
  const code = (country ?? '').toUpperCase();
  const wanted = preferredCurrency?.trim().toUpperCase();
  const price =
    (wanted
      ? product.prices.find((entry) => entry.currency.toUpperCase() === wanted)
      : undefined) ??
    product.prices.find((entry) => entry.countryCode === code) ??
    product.prices.find((entry) => entry.countryCode === '*') ??
    product.prices[0];
  if (!price) return { display: '—', minor: null, currency: null };
  return {
    display: formatCurrencyMinor(price.priceMinor, price.currency, locale),
    minor: price.priceMinor,
    currency: price.currency.toUpperCase(),
  };
}

export default function VipScreen() {
  return (
    <FeatureGuard feature="vip.screen">
      <VipScreenInner />
    </FeatureGuard>
  );
}

function VipScreenInner() {
  const router = useRouter();
  const { t, locale, region, deviceRegion, currencyDisplay, isRTL, formatLongDate } = useI18n();
  const preferredCountry = usePreferredCountryCode();
  const priceCountry = preferredCountry ?? region ?? deviceRegion;
  const vipManageOn = useFeature('vip.manage');
  const vipThemeOn = useFeature('vip.theme');
  const framesOn = useFeature('frames.screen');
  const { snapshot, loading, error: loadError } = useVipStatusState();
  const [selectedCode, setSelectedCode] = useState<string>('sigo_vip_yearly');
  const [restoreNotice, setRestoreNotice] = useState<string | null>(null);
  const [showCelebration, setShowCelebration] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void refreshVipStatus();
    }, [])
  );

  const products = snapshot?.products ?? [];
  const billing = useVipBilling({
    products,
    onVerified: () => {
      const wasVip = Boolean(snapshot?.isVip);
      void refreshVipStatus().then((next) => {
        if (!wasVip && next?.isVip) setShowCelebration(true);
      });
    },
  });

  useEffect(() => {
    if (products.length === 0) return;
    setSelectedCode((current) => {
      if (products.some((product) => product.code === current)) return current;
      return products.find((product) => product.billingPeriod === 'year')?.code ?? products[0].code;
    });
  }, [products]);

  const selected = products.find((product) => product.code === selectedCode) ?? products[0] ?? null;
  const monthly = products.find((product) => product.billingPeriod === 'month') ?? null;
  const yearly = products.find((product) => product.billingPeriod === 'year') ?? null;

  const savings = useMemo(() => {
    if (!monthly || !yearly) return null;
    const usdOnly = currencyDisplay === 'usd' ? 'USD' : null;
    const monthlyPrice = localPrice(monthly, priceCountry, locale, usdOnly).minor;
    const yearlyPrice = localPrice(yearly, priceCountry, locale, usdOnly).minor;
    if (!monthlyPrice || !yearlyPrice) return null;
    const percent = Math.round((1 - yearlyPrice / (monthlyPrice * 12)) * 100);
    const freeMonths = Math.max(0, Math.round(12 - yearlyPrice / monthlyPrice));
    return percent > 0 ? { percent, freeMonths } : null;
  }, [monthly, yearly, priceCountry, locale, currencyDisplay]);

  const displayForProduct = useCallback(
    (product: VipProduct): { display: string; fallback: ReturnType<typeof localPrice> } => {
      const storePrice = billing.priceByCode[product.code];
      const usdOnly = currencyDisplay === 'usd' ? 'USD' : null;
      const fallback = localPrice(product, priceCountry, locale, usdOnly);
      const targetCurrency = usdOnly
        ? 'USD'
        : localCurrencyForCountry(priceCountry)?.toUpperCase() ?? fallback.currency;
      const storeCurrency = storePrice?.currency?.trim().toUpperCase() || null;
      const useStorePrice =
        Boolean(storePrice) &&
        (!targetCurrency || !storeCurrency || storeCurrency === targetCurrency);
      return {
        display: useStorePrice && storePrice ? storePrice.displayPrice : fallback.display,
        fallback,
      };
    },
    [billing.priceByCode, currencyDisplay, priceCountry, locale]
  );

  const busy = Boolean(
    selected && (billing.buyingCode === selected.code || billing.verifyingCode === selected.code)
  );
  const errorKey = billing.error ? ERROR_KEYS[billing.error] ?? null : null;
  const selectedDisplay = selected ? displayForProduct(selected).display : null;

  const levelProgress = useMemo(() => {
    const level = snapshot?.memberLevel ?? null;
    if (!snapshot?.isVip || !level) return null;
    const meta = LEVEL_PROGRESS[level];
    const months = Math.max(0, snapshot.memberMonths);
    const remaining = meta.next ? Math.max(0, meta.threshold - months) : 0;
    const percent = meta.next
      ? Math.min(100, Math.max(0, Math.round((months / meta.threshold) * 100)))
      : 100;
    return { level, meta, months, remaining, percent };
  }, [snapshot?.isVip, snapshot?.memberLevel, snapshot?.memberMonths]);

  const offerPlans = useMemo<VipOfferPlan[]>(
    () =>
      products.map((product) => {
        const isYearly = product.billingPeriod === 'year';
        const { display, fallback } = displayForProduct(product);
        const effectiveMonthly =
          isYearly && fallback.minor && fallback.currency
            ? formatCurrencyMinor(Math.round(fallback.minor / 12), fallback.currency, locale)
            : null;
        return {
          code: product.code,
          title: isYearly ? t('vip.yearly') : t('vip.monthly'),
          price: display,
          periodLabel: `/ ${isYearly ? t('vip.perYear') : t('vip.perMonth')}`,
          badgeLabel: isYearly && savings ? t('vip.popular') : null,
          badgeTone: isYearly && savings ? ('green' as const) : ('amber' as const),
          effectiveMonthly:
            isYearly && effectiveMonthly ? t('vip.effectiveMonthly', { price: effectiveMonthly }) : null,
          discountLabel:
            isYearly && savings ? t('vip.savings', { percent: savings.percent }) : null,
          note:
            isYearly && savings && savings.freeMonths > 0
              ? t('vip.freeMonths', { count: savings.freeMonths })
              : null,
        };
      }),
    [products, displayForProduct, locale, savings, t]
  );

  const offerBanner = snapshot?.isVip
    ? t('vip.offer.bannerRenew')
    : savings
      ? t('vip.offer.bannerSavings', { percent: savings.percent })
      : t('vip.offer.bannerDefault');

  const subscribe = () => {
    if (!selected) return;
    billing.buy(selected.code, 'vip_page');
  };

  const restore = async () => {
    setRestoreNotice(null);
    await billing.restore();
  };

  useEffect(() => {
    if (billing.lastRestoreCount === null) return;
    setRestoreNotice(
      billing.lastRestoreCount > 0
        ? t('vip.restoreSuccess', { count: billing.lastRestoreCount })
        : t('vip.restoreEmpty')
    );
  }, [billing.lastRestoreCount, t]);

  return (
    <LinearGradient colors={[...VIP_BACKGROUND_GRADIENT]} style={{ flex: 1 }}>
      <View
        pointerEvents="none"
        style={{ position: 'absolute', top: -160, left: -80, right: -80, height: 420 }}
      >
        <LinearGradient
          colors={[...VIP_HEADER_GLOW]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={{ flex: 1 }}
        />
      </View>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.sm,
            direction: isRTL ? 'rtl' : 'ltr',
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            hitSlop={10}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              backgroundColor: VIP_COLORS.surface,
              borderWidth: 1,
              borderColor: VIP_COLORS.borderSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={20} color={VIP_COLORS.text} />
          </Pressable>
          <View style={{ flex: 1 }} />
          {vipManageOn ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('vip.manage')}
              hitSlop={8}
              onPress={() => router.push('/vip/manage')}
            >
              <AppText variant="caption" color={VIP_COLORS.gold}>
                {t('vip.manage')}
              </AppText>
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.lg,
            paddingBottom: spacing.xxl,
            gap: spacing.lg,
            direction: isRTL ? 'rtl' : 'ltr',
          }}
        >
          <View style={{ alignItems: 'center', gap: spacing.sm }}>
            <View
              style={{
                width: 76,
                height: 76,
                borderRadius: 38,
                borderWidth: 1,
                borderColor: VIP_COLORS.border,
                backgroundColor: VIP_COLORS.goldSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <MaterialCommunityIcons name="crown" size={40} color={VIP_COLORS.gold} />
            </View>
            <AppText
              style={{
                fontSize: 34,
                fontWeight: '900',
                letterSpacing: 3,
                color: VIP_COLORS.text,
              }}
            >
              SIGO <AppText style={{ fontSize: 34, fontWeight: '900', letterSpacing: 3, color: VIP_COLORS.gold }}>VIP</AppText>
            </AppText>
            <AppText variant="caption" color={VIP_COLORS.textSecondary} style={{ textAlign: 'center' }}>
              {t('vip.heroSubtitle')}
            </AppText>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 999,
                backgroundColor: VIP_COLORS.surface,
                borderWidth: 1,
                borderColor: VIP_COLORS.border,
              }}
            >
              <Ionicons name="sparkles" size={13} color={VIP_COLORS.gold} />
              <AppText variant="small" color={VIP_COLORS.gold} style={{ fontWeight: '700' }}>
                {t('vip.heroRibbon')}
              </AppText>
            </View>
          </View>

          {snapshot?.isVip ? (
            <View
              style={{
                borderRadius: radius.xl,
                borderWidth: 1,
                borderColor: VIP_COLORS.border,
                backgroundColor: VIP_COLORS.goldSoft,
                padding: spacing.lg,
                gap: spacing.sm,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <VipBadge size="md" />
                <AppText variant="heading" color={VIP_COLORS.text} style={{ flex: 1 }}>
                  {t('vip.activeTitle')}
                </AppText>
              </View>
              <AppText variant="caption" color={VIP_COLORS.textSecondary}>
                {t('vip.activeSubtitle')}
              </AppText>
              {levelProgress ? (
                <View
                  style={{
                    marginTop: spacing.xs,
                    padding: spacing.md,
                    borderRadius: radius.lg,
                    backgroundColor: 'rgba(12,8,22,0.35)',
                    borderWidth: 1,
                    borderColor: VIP_COLORS.borderSoft,
                    gap: spacing.sm,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <VipMemberChip
                      level={levelProgress.level}
                      months={levelProgress.months}
                    />
                    <View style={{ flex: 1 }} />
                    <AppText variant="small" color={VIP_COLORS.textMuted}>
                      {t('vip.level.title')}
                    </AppText>
                  </View>
                  <View
                    style={{
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: 'rgba(255,255,255,0.12)',
                      overflow: 'hidden',
                    }}
                  >
                    <LinearGradient
                      colors={[...VIP_GOLD_GRADIENT]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={{ width: `${levelProgress.percent}%`, height: '100%', borderRadius: 3 }}
                    />
                  </View>
                  <AppText variant="small" color={VIP_COLORS.gold}>
                    {levelProgress.meta.next
                      ? t('vip.level.next', { count: levelProgress.remaining })
                      : t('vip.level.max')}
                  </AppText>
                </View>
              ) : null}
              {snapshot.subscription ? (
                <AppText variant="small" color={VIP_COLORS.textMuted}>
                  {snapshot.subscription.productName} ·{' '}
                  {t('vip.manage.expiresOn')}: {formatLongDate(snapshot.subscription.expiresAt)}
                </AppText>
              ) : null}
              {vipManageOn ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push('/vip/manage')}
                  style={{
                    marginTop: spacing.xs,
                    height: 44,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: VIP_COLORS.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AppText variant="heading" color={VIP_COLORS.gold}>
                    {t('vip.manage')}
                  </AppText>
                </Pressable>
              ) : null}
              {vipThemeOn ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push('/vip/theme')}
                  style={{
                    height: 44,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: VIP_COLORS.borderSoft,
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingHorizontal: spacing.md,
                    gap: spacing.sm,
                  }}
                >
                  <Ionicons name="color-palette-outline" size={17} color={VIP_COLORS.gold} />
                  <AppText variant="caption" color={VIP_COLORS.text} style={{ flex: 1 }}>
                    {t('vip.theme.title')}
                  </AppText>
                  <AppText variant="small" color={VIP_COLORS.textMuted}>
                    {t(`vip.theme.${snapshot.profileTheme ?? 'default'}` as TranslationKey)}
                  </AppText>
                  <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={15} color={VIP_COLORS.textMuted} />
                </Pressable>
              ) : null}
              {framesOn ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push('/frames')}
                  style={{
                    height: 44,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: VIP_COLORS.borderSoft,
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingHorizontal: spacing.md,
                    gap: spacing.sm,
                  }}
                >
                  <Ionicons name="diamond-outline" size={17} color={VIP_COLORS.gold} />
                  <AppText variant="caption" color={VIP_COLORS.text} style={{ flex: 1 }}>
                    {t('vip.benefit.frames')}
                  </AppText>
                  <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={15} color={VIP_COLORS.textMuted} />
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <VipWindowPreview
            level={snapshot?.memberLevel ?? null}
            isVip={Boolean(snapshot?.isVip)}
            memberMonths={snapshot?.memberMonths ?? 0}
            coverUrl={snapshot?.coverUrl ?? null}
          />

          <LinearGradient
            colors={['rgba(245,196,81,0.16)', 'rgba(124,58,237,0.14)', 'rgba(255,255,255,0.04)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: VIP_COLORS.border,
              padding: spacing.md,
              gap: spacing.sm,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 10,
                  backgroundColor: VIP_COLORS.goldSoft,
                  borderWidth: 1,
                  borderColor: VIP_COLORS.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="flash-outline" size={16} color={VIP_COLORS.gold} />
              </View>
              <AppText variant="heading" color={VIP_COLORS.text} style={{ flex: 1 }}>
                {t('vip.unlock.title')}
              </AppText>
              <View
                style={{
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderRadius: 999,
                  backgroundColor: VIP_COLORS.gold,
                }}
              >
                <AppText
                  variant="small"
                  color={VIP_COLORS.goldInk}
                  style={{ fontSize: 10, fontWeight: '900' }}
                >
                  {t('vip.unlock.instant')}
                </AppText>
              </View>
            </View>
            <AppText variant="small" color={VIP_COLORS.textSecondary}>
              {t('vip.unlock.subtitle')}
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {UNLOCK_ITEMS.map((item) => (
                <View
                  key={item.labelKey}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    paddingHorizontal: 9,
                    paddingVertical: 5,
                    borderRadius: 999,
                    backgroundColor: 'rgba(10,6,18,0.38)',
                    borderWidth: 1,
                    borderColor: VIP_COLORS.borderSoft,
                  }}
                >
                  <Ionicons name={item.icon} size={12} color={VIP_COLORS.gold} />
                  <AppText variant="small" color={VIP_COLORS.text} style={{ fontSize: 11, fontWeight: '600' }}>
                    {t(item.labelKey)}
                  </AppText>
                </View>
              ))}
            </View>
          </LinearGradient>

          <View style={{ gap: spacing.sm }}>
            <AppText variant="heading" color={VIP_COLORS.text}>
              {t('vip.benefitsTitle')}
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {BENEFITS.map((benefit) => (
                <View
                  key={benefit.titleKey}
                  style={{
                    width: '48%',
                    flexGrow: 1,
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    borderColor: VIP_COLORS.borderSoft,
                    backgroundColor: VIP_COLORS.surface,
                    padding: spacing.md,
                    gap: spacing.xs,
                  }}
                >
                  <Ionicons name={benefit.icon} size={20} color={VIP_COLORS.gold} />
                  <AppText variant="caption" color={VIP_COLORS.text} style={{ fontWeight: '700' }}>
                    {t(benefit.titleKey)}
                  </AppText>
                  <AppText variant="small" color={VIP_COLORS.textMuted}>
                    {t(benefit.bodyKey)}
                  </AppText>
                </View>
              ))}
            </View>
          </View>

          <View style={{ gap: spacing.md }}>
            <View style={{ gap: spacing.xs }}>
              <AppText variant="heading" color={VIP_COLORS.text}>
                {snapshot?.isVip ? t('vip.offer.renewTitle') : t('vip.choosePlan')}
              </AppText>
              {snapshot?.isVip ? (
                <AppText variant="small" color={VIP_COLORS.textMuted}>
                  {t('vip.offer.renewSubtitle')}
                </AppText>
              ) : null}
            </View>

            <VipOfferCard
              isVip={Boolean(snapshot?.isVip)}
              plans={offerPlans}
              selectedCode={selected?.code ?? null}
              onSelect={setSelectedCode}
              perks={OFFER_PERKS}
              bannerText={offerBanner}
              attentionTitle={t('vip.offer.attentionTitle')}
              attentionBody={t('vip.offer.attentionDesc')}
              ctaLabel={
                busy
                  ? t('vip.processing')
                  : selectedDisplay
                    ? `${t('vip.offer.payButton')} · ${selectedDisplay}`
                    : t('vip.offer.payButton')
              }
              busy={busy}
              canBuy={billing.available && Boolean(selected)}
              loading={loading}
              emptyText={loadError ? t('vip.error.load') : t('vip.error.productsUnavailable')}
              unavailableText={
                billing.supported && !billing.available && products.length > 0
                  ? t('vip.error.productsUnavailable')
                  : null
              }
              unsupportedText={!billing.supported ? t('vip.error.storeUnavailable') : null}
              onSubscribe={subscribe}
            />

            <View
              style={{
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: VIP_COLORS.borderSoft,
                backgroundColor: VIP_COLORS.surface,
                padding: spacing.md,
                gap: spacing.xs,
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingBottom: spacing.xs,
                  borderBottomWidth: 1,
                  borderBottomColor: VIP_COLORS.borderSoft,
                }}
              >
                <AppText variant="caption" color={VIP_COLORS.text} style={{ flex: 1, fontWeight: '700' }}>
                  {t('vip.compare.title')}
                </AppText>
                <AppText
                  variant="small"
                  color={VIP_COLORS.textMuted}
                  style={{ width: 56, textAlign: 'center' }}
                >
                  {t('vip.compare.free')}
                </AppText>
                <View style={{ width: 56, alignItems: 'center' }}>
                  <View
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 2,
                      borderRadius: 999,
                      backgroundColor: VIP_COLORS.goldSoft,
                      borderWidth: 1,
                      borderColor: VIP_COLORS.border,
                    }}
                  >
                    <AppText variant="small" color={VIP_COLORS.gold} style={{ fontWeight: '800' }}>
                      {t('vip.compare.vip')}
                    </AppText>
                  </View>
                </View>
              </View>
              {COMPARE_ROWS.map((row, index) => (
                <View
                  key={row.labelKey}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingTop: spacing.xs,
                    paddingBottom: spacing.xs,
                    borderTopWidth: index === 0 ? 0 : 1,
                    borderTopColor: 'rgba(255,255,255,0.06)',
                  }}
                >
                  <Ionicons
                    name={row.icon}
                    size={15}
                    color={VIP_COLORS.gold}
                    style={{ marginEnd: spacing.sm }}
                  />
                  <AppText
                    variant="caption"
                    color={VIP_COLORS.textSecondary}
                    style={{ flex: 1, paddingEnd: spacing.xs }}
                  >
                    {t(row.labelKey)}
                  </AppText>
                  <View style={{ width: 56, alignItems: 'center' }}>
                    <Ionicons name="close" size={16} color={VIP_COLORS.textMuted} />
                  </View>
                  <View style={{ width: 56, alignItems: 'center' }}>
                    <Ionicons name="checkmark-circle" size={18} color={VIP_COLORS.gold} />
                  </View>
                </View>
              ))}
            </View>
          </View>

          {errorKey ? (
            <View
              style={{
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: 'rgba(248,113,113,0.35)',
                backgroundColor: 'rgba(248,113,113,0.10)',
                padding: spacing.md,
              }}
            >
              <AppText variant="caption" color={VIP_COLORS.danger}>
                {t(errorKey)}
              </AppText>
            </View>
          ) : null}

          {restoreNotice ? (
            <View
              style={{
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: 'rgba(74,222,128,0.30)',
                backgroundColor: 'rgba(74,222,128,0.08)',
                padding: spacing.md,
              }}
            >
              <AppText variant="caption" color={VIP_COLORS.success}>
                {restoreNotice}
              </AppText>
            </View>
          ) : null}

          <View
            style={{
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: VIP_COLORS.borderSoft,
              backgroundColor: 'rgba(255,255,255,0.04)',
              padding: spacing.lg,
              gap: spacing.md,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Ionicons name="shield-checkmark-outline" size={16} color={VIP_COLORS.gold} />
              <View style={{ flex: 1, gap: 1 }}>
                <AppText variant="heading" color={VIP_COLORS.text}>
                  {t('vip.policy.title')}
                </AppText>
                <AppText variant="small" color={VIP_COLORS.textMuted}>
                  {t('vip.policy.subtitle')}
                </AppText>
              </View>
            </View>
            <View style={{ gap: spacing.sm }}>
              {POLICY_ITEMS.map((item) => (
                <View
                  key={item.titleKey}
                  style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}
                >
                  <Ionicons
                    name={item.icon}
                    size={15}
                    color={VIP_COLORS.gold}
                    style={{ marginTop: 1 }}
                  />
                  <View style={{ flex: 1, gap: 1 }}>
                    <AppText variant="caption" color={VIP_COLORS.text} style={{ fontWeight: '600' }}>
                      {t(item.titleKey)}
                    </AppText>
                    <AppText variant="small" color={VIP_COLORS.textMuted}>
                      {t(item.bodyKey)}
                    </AppText>
                  </View>
                </View>
              ))}
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: billing.restoring }}
            disabled={billing.restoring}
            onPress={() => void restore()}
            style={{
              height: 46,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: VIP_COLORS.borderSoft,
              alignItems: 'center',
              justifyContent: 'center',
              flexDirection: 'row',
              gap: spacing.xs,
              opacity: billing.restoring ? 0.6 : 1,
            }}
          >
            <Ionicons name="refresh-outline" size={16} color={VIP_COLORS.gold} />
            <AppText variant="caption" color={VIP_COLORS.gold}>
              {billing.restoring ? t('vip.restoring') : t('vip.restore')}
            </AppText>
          </Pressable>

          <AppText variant="small" color={VIP_COLORS.textMuted} style={{ textAlign: 'center' }}>
            {t('vip.storePriceNote')}
          </AppText>

          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <AppText variant="small" color={VIP_COLORS.textMuted}>
              {t('vip.termsPrefix')}
            </AppText>
            <Pressable accessibilityRole="link" onPress={() => router.push('/legal/terms')}>
              <AppText variant="small" color={VIP_COLORS.gold} style={{ textDecorationLine: 'underline' }}>
                {t('vip.terms')}
              </AppText>
            </Pressable>
            <AppText variant="small" color={VIP_COLORS.textMuted}>
              {t('vip.and')}
            </AppText>
            <Pressable accessibilityRole="link" onPress={() => router.push('/legal/privacy')}>
              <AppText variant="small" color={VIP_COLORS.gold} style={{ textDecorationLine: 'underline' }}>
                {t('vip.privacy')}
              </AppText>
            </Pressable>
            <AppText variant="small" color={VIP_COLORS.textMuted}>
              {t('vip.termsSuffix')}
            </AppText>
          </View>
        </ScrollView>
      </SafeAreaView>
      <VipPurchaseCelebration
        visible={showCelebration}
        level={snapshot?.memberLevel ?? null}
        onClose={() => setShowCelebration(false)}
        onCustomize={() => {
          setShowCelebration(false);
          if (vipThemeOn) router.push('/vip/theme');
          else router.push('/(tabs)/profile');
        }}
      />
    </LinearGradient>
  );
}
