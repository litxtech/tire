import { useCallback, useEffect, useMemo, useState } from 'react';
import { detectDeviceCountry } from '@/features/countries/helpers';
import { fetchExchangeRate, type FxRateInfo } from '@/features/earnings/api';
import { formatMoney, localCurrencyForCountry, toLocalMinor } from '@/features/earnings/format';
import { usePreferredCountryCode } from '@/features/localization/countryPreference';
import type { CoinPriceInfo } from '@/features/payments/useCoinBilling';
import { useI18n } from '@/i18n';
import { formatUsdMinor, type CoinPackage } from './packages';

const RATE_TTL_MS = 5 * 60_000;

interface RateCacheEntry {
  info: FxRateInfo | null;
  at: number;
}

// Aynı kur birden fazla paket ekranında gösterilir; 5 dakikalık önbellek ve
// uçuşta birleştirme gereksiz HTTP isteğini engeller.
const rateCache = new Map<string, RateCacheEntry>();
const rateInflight = new Map<string, Promise<FxRateInfo | null>>();

function readCachedRate(currency: string): RateCacheEntry | null {
  const entry = rateCache.get(currency);
  if (!entry) return null;
  if (Date.now() - entry.at >= RATE_TTL_MS) {
    rateCache.delete(currency);
    return null;
  }
  return entry;
}

function loadRate(currency: string): Promise<FxRateInfo | null> {
  const cached = readCachedRate(currency);
  if (cached) return Promise.resolve(cached.info);
  const existing = rateInflight.get(currency);
  if (existing) return existing;
  const request = fetchExchangeRate(currency)
    .then((info) => {
      rateCache.set(currency, { info, at: Date.now() });
      return info;
    })
    .finally(() => {
      rateInflight.delete(currency);
    });
  rateInflight.set(currency, request);
  return request;
}

/** Mağaza kataloğu en az bir fiyat döndürdüyse yüklenmiş sayılır. */
export function storeCatalogLoaded(priceByCode: Record<string, CoinPriceInfo>): boolean {
  return Object.values(priceByCode).some((entry) => Boolean(entry.displayPrice?.trim()));
}

/** Bu paket mağazada gerçekten satılabilir mi (fiyatı var mı)? */
export function hasStorePrice(
  priceByCode: Record<string, CoinPriceInfo>,
  code: string
): boolean {
  return Boolean(priceByCode[code]?.displayPrice?.trim());
}

export interface PackagePriceDisplay {  primary: string;
  /** Dönüştürülmüş/gösterim amaçlı fiyat mı? */
  converted: boolean;
  /** Mağazanın gerçekte tahsil edeceği para birimi (biliniyorsa). */
  chargeCurrency: string | null;
}

export interface CoinPackagePricing {
  countryCode: string | null;
  displayCurrency: string;
  fxRate: FxRateInfo | null;
  fxQuote: string;
  formatPrice: (pkg: CoinPackage, playPrice: CoinPriceInfo | null) => PackagePriceDisplay;
}

/**
 * Coin paketlerinin gösterim para birimi seçili ülkeden türetilir.
 * - Mağaza fiyatı seçili ülkenin para birimiyle aynıysa mağazanın kesin
 *   görünen fiyatı kullanılır.
 * - ABD gibi USD ülkelerinde paket USD taban fiyatıyla gösterilir.
 * - Diğer ülkelerde USD taban fiyatı seçili para birimine çevrilir.
 */
export function useCoinPackagePricing(
  fallbackCountryCode?: string | null
): CoinPackagePricing {
  const { currencyDisplay, locale } = useI18n();
  const preferredCountry = usePreferredCountryCode();
  const deviceCountry = useMemo(() => detectDeviceCountry()?.code ?? null, []);
  const countryCode = preferredCountry ?? fallbackCountryCode ?? deviceCountry;
  const localCurrency = localCurrencyForCountry(countryCode);
  const displayCurrency = currencyDisplay === 'usd' ? 'USD' : localCurrency ?? 'USD';

  const [fxState, setFxState] = useState<{ quote: string; info: FxRateInfo | null } | null>(
    () => {
      if (displayCurrency === 'USD') return null;
      const cached = readCachedRate(displayCurrency);
      return cached ? { quote: displayCurrency, info: cached.info } : null;
    }
  );

  useEffect(() => {
    if (displayCurrency === 'USD') return;
    let active = true;
    void loadRate(displayCurrency)
      .then((info) => {
        if (active) setFxState({ quote: displayCurrency, info });
      })
      .catch(() => {
        // Kur alınamazsa mağaza fiyatı veya USD taban fiyatı gösterilir.
      });
    return () => {
      active = false;
    };
  }, [displayCurrency]);

  const fxInfo =
    displayCurrency === 'USD'
      ? null
      : fxState && fxState.quote === displayCurrency
        ? fxState.info
        : readCachedRate(displayCurrency)?.info ?? null;

  const formatPrice = useCallback(
    (pkg: CoinPackage, playPrice: CoinPriceInfo | null): PackagePriceDisplay => {
      // Mağaza ürünü yayında ama fiyatı boşsa (Play'de oluşturulmamış, Active
      // olmayan veya ülke fiyatı eksik SKU) bunu fiyat sayma; kartta fiyat satırı
      // yok olur ve kullanıcı basınca hiçbir şey olmaz.
      const playDisplay = playPrice?.displayPrice?.trim() ?? '';
      const playCurrency = playPrice?.currency?.trim().toUpperCase() || null;
      if (playDisplay && playPrice && playCurrency === displayCurrency) {
        return {
          primary: playDisplay,
          converted: false,
          chargeCurrency: playCurrency,
        };
      }
      if (displayCurrency === 'USD') {
        return {
          primary: formatUsdMinor(pkg.priceMinor, locale),
          converted: false,
          chargeCurrency: playCurrency ?? 'USD',
        };
      }
      if (fxInfo && fxInfo.quote === displayCurrency) {
        const localMinor = toLocalMinor(pkg.priceMinor, fxInfo.rateMicros, displayCurrency);
        return {
          primary: `≈ ${formatMoney(localMinor, displayCurrency, locale)}`,
          converted: true,
          chargeCurrency: playCurrency ?? 'USD',
        };
      }
      if (playDisplay && playPrice) {
        return {
          primary: playDisplay,
          converted: false,
          chargeCurrency: playCurrency,
        };
      }
      return {
        primary: formatUsdMinor(pkg.priceMinor, locale),
        converted: false,
        chargeCurrency: 'USD',
      };
    },
    [displayCurrency, fxInfo, locale]
  );

  return {
    countryCode,
    displayCurrency,
    fxRate: fxInfo,
    fxQuote: displayCurrency,
    formatPrice,
  };
}
