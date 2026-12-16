import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { VipBadge } from '@/components/ui/VipBadge';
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
import type { VipProduct } from '@/features/vip/types';
import { formatCurrencyMinor } from '@/i18n/formatting';
import { useI18n, type TranslationKey } from '@/i18n';

const BENEFITS: { icon: keyof typeof Ionicons.glyphMap; titleKey: TranslationKey; bodyKey: TranslationKey }[] = [
  { icon: 'ribbon', titleKey: 'vip.benefit.badge', bodyKey: 'vip.benefit.badgeDesc' },
  { icon: 'diamond-outline', titleKey: 'vip.benefit.frames', bodyKey: 'vip.benefit.framesDesc' },
  { icon: 'options-outline', titleKey: 'vip.benefit.filters', bodyKey: 'vip.benefit.filtersDesc' },
  { icon: 'eye-outline', titleKey: 'vip.benefit.visibility', bodyKey: 'vip.benefit.visibilityDesc' },
  { icon: 'color-palette-outline', titleKey: 'vip.benefit.themes', bodyKey: 'vip.benefit.themesDesc' },
  { icon: 'headset-outline', titleKey: 'vip.benefit.support', bodyKey: 'vip.benefit.supportDesc' },
];

const POLICY_ITEMS: {
  icon: keyof typeof Ionicons.glyphMap;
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

  useFocusEffect(
    useCallback(() => {
      void refreshVipStatus();
    }, [])
  );

  const products = snapshot?.products ?? [];
  const billing = useVipBilling({
    products,
    onVerified: () => {
      void refreshVipStatus();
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

  const busy = Boolean(
    selected && (billing.buyingCode === selected.code || billing.verifyingCode === selected.code)
  );
  const errorKey = billing.error ? ERROR_KEYS[billing.error] ?? null : null;

  const subscribe = () => {
    if (!selected) return;
    billing.buy(selected.code);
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

          {!snapshot?.isVip ? (
            <View style={{ gap: spacing.md }}>
              <AppText variant="heading" color={VIP_COLORS.text}>
                {t('vip.choosePlan')}
              </AppText>

              {loading && products.length === 0 ? (
                <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
                  <ActivityIndicator color={VIP_COLORS.gold} />
                </View>
              ) : null}

              {!loading && products.length === 0 ? (
                <View
                  style={{
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    borderColor: VIP_COLORS.borderSoft,
                    backgroundColor: VIP_COLORS.surface,
                    padding: spacing.md,
                  }}
                >
                  <AppText variant="caption" color={VIP_COLORS.textSecondary}>
                    {loadError ? t('vip.error.load') : t('vip.error.productsUnavailable')}
                  </AppText>
                </View>
              ) : null}

              {products.map((product) => {
                const active = product.code === selected?.code;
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
                const display = useStorePrice && storePrice ? storePrice.displayPrice : fallback.display;
                const isYearly = product.billingPeriod === 'year';
                return (
                  <Pressable
                    key={product.code}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    onPress={() => setSelectedCode(product.code)}
                    style={{
                      borderRadius: radius.xl,
                      borderWidth: active ? 1.5 : 1,
                      borderColor: active ? VIP_COLORS.gold : VIP_COLORS.borderSoft,
                      backgroundColor: active ? 'rgba(245,196,81,0.08)' : VIP_COLORS.surface,
                      padding: spacing.lg,
                      gap: spacing.sm,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <View
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: 10,
                          borderWidth: 2,
                          borderColor: active ? VIP_COLORS.gold : VIP_COLORS.textMuted,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {active ? (
                          <View
                            style={{
                              width: 10,
                              height: 10,
                              borderRadius: 5,
                              backgroundColor: VIP_COLORS.gold,
                            }}
                          />
                        ) : null}
                      </View>
                      <AppText variant="heading" color={VIP_COLORS.text} style={{ flex: 1 }}>
                        {isYearly ? t('vip.yearly') : t('vip.monthly')}
                      </AppText>
                      {isYearly && savings ? (
                        <View
                          style={{
                            paddingHorizontal: spacing.sm,
                            paddingVertical: 3,
                            borderRadius: 999,
                            backgroundColor: VIP_COLORS.goldSoft,
                            borderWidth: 1,
                            borderColor: VIP_COLORS.border,
                          }}
                        >
                          <AppText variant="small" color={VIP_COLORS.gold}>
                            {t('vip.popular')}
                          </AppText>
                        </View>
                      ) : null}
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}>
                      <AppText style={{ fontSize: 28, fontWeight: '800', color: VIP_COLORS.text }}>
                        {display}
                      </AppText>
                      <AppText variant="caption" color={VIP_COLORS.textMuted} style={{ paddingBottom: 4 }}>
                        / {isYearly ? t('vip.perYear') : t('vip.perMonth')}
                      </AppText>
                    </View>
                    {isYearly && savings ? (
                      <AppText variant="small" color={VIP_COLORS.gold}>
                        {t('vip.savings', { percent: savings.percent })}
                        {savings.freeMonths > 0 ? ` · ${t('vip.freeMonths', { count: savings.freeMonths })}` : ''}
                      </AppText>
                    ) : null}
                  </Pressable>
                );
              })}

              {selected ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !billing.available || busy }}
                  disabled={!billing.available || busy}
                  onPress={subscribe}
                  style={{ opacity: !billing.available || busy ? 0.6 : 1 }}
                >
                  <LinearGradient
                    colors={[...VIP_GOLD_GRADIENT]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={{
                      height: 54,
                      borderRadius: radius.lg,
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexDirection: 'row',
                      gap: spacing.sm,
                    }}
                  >
                    {busy ? (
                      <ActivityIndicator color={VIP_COLORS.goldInk} />
                    ) : (
                      <MaterialCommunityIcons name="crown" size={20} color={VIP_COLORS.goldInk} />
                    )}
                    <AppText style={{ fontWeight: '800', fontSize: 16, color: VIP_COLORS.goldInk }}>
                      {busy ? t('vip.processing') : t('vip.subscribe')}
                    </AppText>
                  </LinearGradient>
                </Pressable>
              ) : null}

              {billing.supported && !billing.available && products.length > 0 ? (
                <AppText variant="small" color={VIP_COLORS.textMuted} style={{ textAlign: 'center' }}>
                  {t('vip.error.productsUnavailable')}
                </AppText>
              ) : null}

              {!billing.supported ? (
                <AppText variant="small" color={VIP_COLORS.textMuted} style={{ textAlign: 'center' }}>
                  {t('vip.error.storeUnavailable')}
                </AppText>
              ) : null}
            </View>
          ) : null}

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
    </LinearGradient>
  );
}
