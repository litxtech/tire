import { useCallback } from 'react';
import { formatUsdMinor } from '@/features/coins/packages';
import { useCoinPackagePricing } from '@/features/coins/useCoinPackagePricing';
import { formatMoney, toLocalMinor } from '@/features/earnings/format';
import { useI18n } from '@/i18n';

export interface SellerMoney {
  /** Gösterim para birimi: yerel kur yoksa 'USD'. */
  currency: string;
  /** Yerel para birimine çevrildi mi? */
  local: boolean;
  /** USD kuruşunu kullanıcının gördüğü para birimine çevirir. */
  format: (usdMinor: number) => string;
}

/**
 * Yetkili satıcı kartlarındaki USD kuruş fiyatlarını mağazadaki coin
 * paketleriyle aynı mantıkla (seçili ülkenin para birimi, 5 dk önbellekli kur)
 * yerelleştirir. Kur henüz yoksa USD gösterilir.
 */
export function useSellerMoney(): SellerMoney {
  const pricing = useCoinPackagePricing();
  const { locale } = useI18n();
  const currency = pricing.displayCurrency;
  const rate = pricing.fxRate;
  const local = currency !== 'USD' && rate !== null && rate.quote === currency;
  const format = useCallback(
    (usdMinor: number) => {
      if (local && rate) {
        return formatMoney(toLocalMinor(usdMinor, rate.rateMicros, currency), currency, locale);
      }
      return formatUsdMinor(usdMinor, locale);
    },
    [currency, local, locale, rate]
  );
  return { currency: local ? currency : 'USD', local, format };
}
