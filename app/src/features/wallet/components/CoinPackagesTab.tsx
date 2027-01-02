import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Notice } from '@/components/ui/Notice';
import { SIGO_BRAND } from '@/constants/brand';
import { radius, spacing } from '@/constants/theme';
import { trackAction } from '@/features/activity/tracker';
import {
  CoinPackageCard,
  type CoinPackageCardPalette,
} from '@/features/coins/components/CoinPackageCard';
import { coinValuePercentByCode } from '@/features/coins/packageValue';
import type { CoinPackage } from '@/features/coins/packages';
import type { CoinWallet } from '@/features/coins/types';
import type { CoinPackagePricing } from '@/features/coins/useCoinPackagePricing';
import { hasStorePrice, storeCatalogLoaded } from '@/features/coins/useCoinPackagePricing';
import type { CoinPriceInfo } from '@/features/payments/useCoinBilling';
import { useTheme } from '@/features/theme/ThemeProvider';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { formatNumberValue } from '@/i18n/formatting';
import { PACKAGE_NAME_KEYS } from '../ui';
import { WebLinkoutCard } from './WebLinkoutCard';
import { walletVisuals } from '../walletVisuals';

type NoticeTone = 'info' | 'success' | 'error';

interface PurchaseNotice {
  tone: NoticeTone;
  message: TranslationKey;
}

export function CoinPackagesTab({
  packages,
  wallet,
  configured,
  buyingId,
  buyingCode,
  priceByCode,
  pricing,
  purchaseNotice,
  needCoins,
  onBuy,
}: {
  packages: CoinPackage[];
  wallet: CoinWallet;
  configured: boolean;
  buyingId: string | null;
  buyingCode: string | null;
  priceByCode: Record<string, CoinPriceInfo>;
  pricing: CoinPackagePricing;
  purchaseNotice: PurchaseNotice | null;
  /** Seçilen işlemin coin maliyeti; bakiye yetmiyorsa en uygun paket önerilir. */
  needCoins?: number | null;
  onBuy: (pkg: CoinPackage) => void;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  // Mağaza kataloğu geldiğinde fiyatı olmayan SKU satışta değildir: Play'de
  // oluşturulmamış/Active olmayan ürün dokununca "Ödeme başlatılamadı" verirdi.
  const storeCatalogReady = storeCatalogLoaded(priceByCode);
  function isOnSale(pkg: CoinPackage): boolean {
    return !storeCatalogReady || hasStorePrice(priceByCode, pkg.code);
  }
  const valueByCode = useMemo(
    () => coinValuePercentByCode(packages, { android: Platform.OS === 'android' }),
    [packages]
  );
  const sellablePackages = storeCatalogReady
    ? packages.filter((pkg) => isOnSale(pkg))
    : packages;
  const shortfall =
    needCoins && needCoins > wallet.totalCoins ? needCoins - wallet.totalCoins : 0;
  const suggestion =
    shortfall > 0
      ? sellablePackages
          .filter((pkg) => pkg.totalCoins >= shortfall)
          .sort((a, b) => a.totalCoins - b.totalCoins)[0] ?? null
      : null;
  const trackRef = useRef(false);
  useEffect(() => {
    if (!suggestion || trackRef.current) return;
    trackRef.current = true;
    trackAction('checkout_need_shown', {
      need: needCoins ?? null,
      shortfall,
      packageCode: suggestion.code,
    });
  }, [suggestion, needCoins, shortfall]);
  const storeCurrency =
    Object.values(priceByCode)
      .map((entry) => entry.currency?.trim().toUpperCase())
      .find((currency) => Boolean(currency)) ?? null;
  const showPriceNote =
    (pricing.displayCurrency !== 'USD' && Boolean(pricing.fxRate)) ||
    (Boolean(storeCurrency) && storeCurrency !== pricing.displayCurrency);
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  const palette: CoinPackageCardPalette = {
    card: v.card,
    border: v.border,
    ink: v.ink,
    inkSecondary: v.inkSecondary,
    muted: v.muted,
    accent: SIGO_BRAND.primary,
    accentDeep: '#C40067',
    onAccent: SIGO_BRAND.white,
    coin: SIGO_BRAND.gold,
    coinSoft: v.goldSoft,
    bonusBg: v.successSoft,
    bonusText: v.success,
    shadow: SIGO_BRAND.primary,
  };
  const policyLines = [
    t('wallet.packagesPolicy.billing'),
    t('wallet.packagesPolicy.noCash'),
    t('wallet.packagesPolicy.refunds'),
    t('wallet.packagesPolicy.earnings'),
  ];

  return (
    <View style={{ gap: spacing.md }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          backgroundColor: v.soft,
          borderRadius: radius.md,
          padding: spacing.md,
        }}
      >
        <Ionicons name="disc" size={18} color={SIGO_BRAND.primary} />
        <View style={{ flex: 1 }}>
          <AppText variant="caption" color={v.inkSecondary}>
            {t('wallet.totalBalance')}
          </AppText>
          <AppText variant="heading" color={v.ink}>
            {t('wallet.totalCoins', {
              count: formatNumberValue(wallet.totalCoins, locale),
            })}
          </AppText>
        </View>
        <AppText variant="small" color={v.muted} style={{ maxWidth: 140 }}>
          {t('wallet.bonusNote')}
        </AppText>
      </View>

      {!configured ? (
        <Notice
          tone="info"
          message={`${t('wallet.paymentUnavailableTitle')} ${t('wallet.paymentUnavailableBody')}`}
        />
      ) : null}

      {purchaseNotice ? <Notice tone={purchaseNotice.tone} message={t(purchaseNotice.message)} /> : null}

      {suggestion ? (
        <Notice
          tone="info"
          message={t('wallet.packages.needBody', {
            need: formatNumberValue(needCoins ?? 0, locale),
            missing: formatNumberValue(shortfall, locale),
            name: PACKAGE_NAME_KEYS[suggestion.code]
              ? t(PACKAGE_NAME_KEYS[suggestion.code])
              : suggestion.name,
            coins: formatNumberValue(suggestion.totalCoins, locale),
          })}
        />
      ) : null}

      {packages.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
          {packages.map((pkg, index) => (
            <CoinPackageCard
              key={pkg.id}
              pkg={pkg}
              index={index}
              configured={configured}
              unavailable={!isOnSale(pkg)}
              buying={buyingId === pkg.id || buyingCode === pkg.code}
              displayPrice={
                pricing.formatPrice(pkg, priceByCode[pkg.code] ?? null).primary
              }
              onBuy={() => onBuy(pkg)}
              palette={palette}
              valuePercent={valueByCode[pkg.code] ?? null}
            />
          ))}
        </View>
      ) : (
        <View
          style={{
            alignItems: 'center',
            gap: spacing.xs,
            paddingVertical: spacing.xl,
            borderRadius: radius.lg,
            backgroundColor: v.soft,
          }}
        >
          <Ionicons name="disc-outline" size={24} color={v.muted} />
          <AppText variant="caption" color={v.inkSecondary} style={{ textAlign: 'center' }}>
            {t('wallet.noPackages')}
          </AppText>
        </View>
      )}

      <WebLinkoutCard />

      <View
        style={{
          backgroundColor: v.card,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: v.border,
          padding: spacing.lg,
          gap: spacing.md,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Ionicons name="shield-checkmark-outline" size={16} color={SIGO_BRAND.primary} />
          <AppText variant="heading" color={v.ink} style={{ flex: 1 }}>
            {t('wallet.packagesPolicy.title')}
          </AppText>
        </View>
        <View style={{ gap: spacing.sm }}>
          {policyLines.map((line) => (
            <View key={line} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
              <Ionicons name="checkmark-circle" size={14} color={v.success} style={{ marginTop: 1 }} />
              <AppText variant="small" color={v.inkSecondary} style={{ flex: 1 }}>
                {line}
              </AppText>
            </View>
          ))}
        </View>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t('wallet.packagesPolicy.refundLink')}
          hitSlop={8}
          onPress={() => router.push('/legal/refund-policy')}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
        >
          <Ionicons name="document-text-outline" size={14} color={SIGO_BRAND.primary} />
          <AppText variant="small" color={SIGO_BRAND.primary} style={{ fontWeight: '600' }}>
            {t('wallet.packagesPolicy.refundLink')}
          </AppText>
        </Pressable>
      </View>

      {showPriceNote ? (
        <AppText variant="small" color={v.muted}>
          {t('wallet.displayedPriceNote', { currency: storeCurrency ?? 'USD' })}
        </AppText>
      ) : null}
    </View>
  );
}
