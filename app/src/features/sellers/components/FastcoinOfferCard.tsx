import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import type { SellerOffer } from '../types';

function usdMinor(minor: number): string {
  return `$${(minor / 100).toFixed(2)}`;
}

/** Coin başına kuruş; ekibin paketler arasındaki avantajı görmesi için. */
function perCoinCents(priceUsdMinor: number, coins: number): string {
  if (coins <= 0) return '';
  return ((priceUsdMinor / coins) * 100).toFixed(2);
}

function methodText(method: string, title: string | null, t: (key: TranslationKey) => string): string {
  // Bilinen yöntemler her zaman ekibin uygulama dilinde yazılır; panelde
  // varsayılan İngilizce başlık (Card/Crypto/Bank Transfer) saklanır. Yalnızca
  // tanınmayan/özel yöntemlerde başlık ya da ham anahtar gösterilir.
  switch (method) {
    case 'card':
      return t('fastcoin.method.card');
    case 'crypto':
      return t('fastcoin.method.crypto');
    case 'bank_transfer':
      return t('fastcoin.method.bank_transfer');
    default:
      return title || method;
  }
}

/**
 * Yetkili satıcı sohbetindeki teklif/sipariş kartının ekip tarafındaki görünümü:
 * kullanıcıya giden kartın düğmeleri burada yoktur, bunun yerine gönderilen
 * paketlerin tamamı coin adedi, fiyat, coin başına değer ve indirimle listelenir
 * (özel teklifte düzenlenen değerler de buradan okunur).
 */
export function FastcoinOfferCard({ offer }: { offer: SellerOffer }) {
  const { t } = useI18n();

  if (offer.type === 'offer') {
    return (
      <View
        style={{
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          padding: spacing.sm,
          gap: 6,
          minWidth: 190,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Ionicons name="pricetags-outline" size={13} color={colors.accent} />
          <AppText variant="small" style={{ fontWeight: '700', color: colors.text, flex: 1 }} numberOfLines={1}>
            {t('fastcoin.team.offerCard')} · {offer.sellerName} ·{' '}
            {t('fastcoin.team.offerCount', { count: offer.packages.length })}
          </AppText>
        </View>
        {offer.packages.map((pkg) => {
          const cents = perCoinCents(pkg.priceUsdMinor, pkg.coins);
          const cheaper =
            pkg.storeUsdMinor !== null && pkg.storeUsdMinor > pkg.priceUsdMinor
              ? Math.round((1 - pkg.priceUsdMinor / pkg.storeUsdMinor) * 100)
              : 0;
          return (
            <View key={pkg.id} style={{ gap: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <AppText
                  variant="small"
                  color={colors.textSecondary}
                  numberOfLines={1}
                  style={{ flex: 1, fontSize: 12 }}
                >
                  {pkg.name}
                  {pkg.badge ? ` · ${pkg.badge}` : ''}
                </AppText>
                <AppText variant="small" style={{ fontWeight: '700', color: colors.text, fontSize: 12 }}>
                  {usdMinor(pkg.priceUsdMinor)}
                </AppText>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                <AppText variant="small" color={colors.text} style={{ fontSize: 11.5, fontWeight: '600' }}>
                  {t('fastcoin.offer.coins', { coins: pkg.coins })}
                </AppText>
                {cents ? (
                  <AppText variant="small" color={colors.muted} style={{ fontSize: 11 }}>
                    {t('fastcoin.team.offerPerCoin', { cents })}
                  </AppText>
                ) : null}
                {cheaper > 0 ? (
                  <AppText variant="small" color={colors.success} style={{ fontSize: 11 }}>
                    {t('fastcoin.offer.discount', { percent: cheaper })}
                  </AppText>
                ) : null}
                {pkg.storeUsdMinor !== null && pkg.storeCoins ? (
                  <AppText variant="small" color={colors.muted} style={{ fontSize: 11 }}>
                    {t('fastcoin.team.offerStoreCompare', {
                      coins: pkg.storeCoins,
                      price: usdMinor(pkg.storeUsdMinor),
                    })}
                  </AppText>
                ) : null}
              </View>
            </View>
          );
        })}
        {offer.methods.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 2 }}>
            {offer.methods.map((method) => (
              <View
                key={method.method}
                style={{
                  paddingHorizontal: 7,
                  paddingVertical: 2,
                  borderRadius: radius.full,
                  backgroundColor: colors.accentSoft,
                }}
              >
                <AppText style={{ fontSize: 10.5, fontWeight: '600', color: colors.accent }}>
                  {methodText(method.method, method.title, t)}
                </AppText>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    );
  }

  const cancelled = offer.status === 'cancelled';
  const tone = cancelled
    ? colors.danger
    : offer.status === 'completed'
      ? colors.success
      : colors.warning;
  return (
    <View
      style={{
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        padding: spacing.sm,
        gap: 5,
        minWidth: 190,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <Ionicons name="cart-outline" size={13} color={colors.accent} />
        <AppText variant="small" style={{ fontWeight: '700', color: colors.text, flex: 1, fontSize: 12.5 }}>
          {t('fastcoin.order.title', { no: offer.orderNo })}
        </AppText>
        <View
          style={{
            paddingHorizontal: 6,
            paddingVertical: 1.5,
            borderRadius: radius.full,
            backgroundColor: colors.surfaceStrong,
          }}
        >
          <AppText style={{ fontSize: 10.5, fontWeight: '700', color: tone }}>
            {t(`fastcoin.status.${offer.status}` as TranslationKey)}
          </AppText>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <AppText variant="small" color={colors.textSecondary} numberOfLines={1} style={{ flex: 1, fontSize: 12 }}>
          {offer.package.name} · {t('fastcoin.offer.coins', { coins: offer.package.coins })}
        </AppText>
        <AppText variant="small" style={{ fontWeight: '700', color: colors.text, fontSize: 12 }}>
          {usdMinor(offer.package.priceUsdMinor)}
        </AppText>
      </View>
      <AppText variant="small" color={colors.muted} style={{ fontSize: 11 }} numberOfLines={2}>
        {t('fastcoin.order.paymentMethod', {
          method: methodText(offer.method, offer.methodTitle, t),
        })}
      </AppText>
    </View>
  );
}
