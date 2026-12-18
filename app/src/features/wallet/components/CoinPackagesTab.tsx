import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, useWindowDimensions, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Notice } from '@/components/ui/Notice';
import { SIGO_BRAND } from '@/constants/brand';
import { radius, spacing } from '@/constants/theme';
import type { CoinPackage } from '@/features/coins/packages';
import type { CoinWallet } from '@/features/coins/types';
import type { CoinPackagePricing } from '@/features/coins/useCoinPackagePricing';
import type { CoinPriceInfo } from '@/features/payments/useCoinBilling';
import { useTheme } from '@/features/theme/ThemeProvider';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { formatNumberValue } from '@/i18n/formatting';
import { PACKAGE_NAME_KEYS } from '../ui';
import { walletVisuals, type WalletVisuals } from '../walletVisuals';

type NoticeTone = 'info' | 'success' | 'error';

interface PurchaseNotice {
  tone: NoticeTone;
  message: TranslationKey;
}

function BuyButton({
  label,
  onPress,
  disabled,
  loading,
  highlighted,
}: {
  label: string;
  onPress: () => void;
  disabled: boolean;
  loading: boolean;
  highlighted: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading }}
      onPress={disabled || loading ? undefined : onPress}
      style={({ pressed }) => ({
        height: 42,
        borderRadius: radius.md,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: highlighted ? SIGO_BRAND.white : SIGO_BRAND.primary,
        opacity: disabled ? 0.55 : pressed ? 0.85 : 1,
      })}
    >
      {loading ? (
        <ActivityIndicator color={highlighted ? SIGO_BRAND.primary : SIGO_BRAND.white} />
      ) : (
        <AppText
          variant="caption"
          color={highlighted ? SIGO_BRAND.primary : SIGO_BRAND.white}
          style={{ fontWeight: '700' }}
        >
          {label}
        </AppText>
      )}
    </Pressable>
  );
}

function PackageCard({
  pkg,
  configured,
  buying,
  displayPrice,
  onBuy,
}: {
  pkg: CoinPackage;
  configured: boolean;
  buying: boolean;
  displayPrice: string;
  onBuy: () => void;
}) {
  const { t, locale } = useI18n();
  const { width } = useWindowDimensions();
  const { mode } = useTheme();
  const v: WalletVisuals = walletVisuals(mode);
  const highlighted = pkg.highlighted;
  const singleColumn = highlighted || width < 360;
  const titleColor = highlighted ? SIGO_BRAND.white : v.ink;
  const secondaryColor = highlighted ? 'rgba(255,255,255,0.78)' : v.inkSecondary;

  return (
    <View
      style={{
        flexBasis: singleColumn ? '100%' : '46%',
        flexGrow: 1,
        backgroundColor: highlighted ? SIGO_BRAND.primary : v.card,
        borderRadius: radius.lg,
        padding: spacing.lg,
        gap: spacing.sm,
        borderWidth: 1,
        borderColor: highlighted ? SIGO_BRAND.primary : v.border,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.sm,
        }}
      >
        <AppText variant="heading" color={titleColor} numberOfLines={1} style={{ flex: 1 }}>
          {PACKAGE_NAME_KEYS[pkg.code] ? t(PACKAGE_NAME_KEYS[pkg.code]) : pkg.name}
        </AppText>
        {highlighted ? (
          <View
            style={{
              backgroundColor: v.goldSoft,
              borderRadius: radius.full,
              paddingHorizontal: spacing.sm,
              paddingVertical: 2,
            }}
          >
            <AppText variant="small" color={SIGO_BRAND.gold} style={{ fontWeight: '700' }}>
              {t('wallet.popular')}
            </AppText>
          </View>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 11,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: highlighted ? 'rgba(255,255,255,0.2)' : v.soft,
          }}
        >
          <Ionicons
            name="disc"
            size={13}
            color={highlighted ? SIGO_BRAND.white : SIGO_BRAND.primary}
          />
        </View>
        <AppText
          variant="title"
          color={titleColor}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={{ flexShrink: 1 }}
        >
          {formatNumberValue(pkg.totalCoins, locale)}
        </AppText>
        <AppText variant="caption" color={secondaryColor}>
          {t('wallet.coinUnit')}
        </AppText>
      </View>

      <AppText variant="small" color={secondaryColor}>
        {t('wallet.baseCoins', { count: formatNumberValue(pkg.baseCoins, locale) })}
        {pkg.bonusCoins > 0
          ? ` · ${t('wallet.plusBonus', { count: formatNumberValue(pkg.bonusCoins, locale) })}`
          : ` · ${t('wallet.noBonus')}`}
      </AppText>

      <AppText
        variant="heading"
        color={titleColor}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
      >
        {displayPrice}
      </AppText>

      <BuyButton
        label={buying ? t('wallet.paymentStarting') : t('wallet.buy')}
        onPress={onBuy}
        disabled={!configured}
        loading={buying}
        highlighted={highlighted}
      />
      {!configured ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name="lock-closed" size={11} color={secondaryColor} />
          <AppText variant="small" color={secondaryColor}>
            {t('wallet.paymentPending')}
          </AppText>
        </View>
      ) : null}
    </View>
  );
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
  onBuy: (pkg: CoinPackage) => void;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const storeCurrency =
    Object.values(priceByCode)
      .map((entry) => entry.currency?.trim().toUpperCase())
      .find((currency) => Boolean(currency)) ?? null;
  const showPriceNote =
    (pricing.displayCurrency !== 'USD' && Boolean(pricing.fxRate)) ||
    (Boolean(storeCurrency) && storeCurrency !== pricing.displayCurrency);
  const { mode } = useTheme();
  const v = walletVisuals(mode);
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

      {packages.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
          {packages.map((pkg) => (
            <PackageCard
              key={pkg.id}
              pkg={pkg}
              configured={configured}
              buying={buyingId === pkg.id || buyingCode === pkg.code}
              displayPrice={
                pricing.formatPrice(pkg, priceByCode[pkg.code] ?? null).primary
              }
              onBuy={() => onBuy(pkg)}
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
