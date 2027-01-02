import { formatCurrencyMinor } from '@/i18n/formatting';

/**
 * Coin paketleri sunucudaki `coin_packages` tablosundan okunur.
 * Fiyat/coin değerleri istemcide tanımlanmaz; DB tek kaynaktır.
 */
export interface CoinPackage {
  id: string;
  code: string;
  name: string;
  priceMinor: number;
  /** Google Play (Android) fiyatı; yoksa priceMinor kullanılır. */
  androidPriceMinor?: number | null;
  currency: 'USD';
  baseCoins: number;
  bonusCoins: number;
  totalCoins: number;
  active: boolean;
  sortOrder: number;
  highlighted: boolean;
  storeProductId: string | null;
}

export interface CoinPackageRow {
  id: string;
  code: string;
  name: string;
  price_minor: number;
  android_price_minor?: number | null;
  currency: 'USD';
  base_coins: number;
  bonus_coins: number;
  total_coins: number;
  active: boolean;
  sort_order: number;
  highlighted: boolean;
  store_product_id: string | null;
}

export function mapCoinPackage(row: CoinPackageRow): CoinPackage {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    priceMinor: row.price_minor,
    androidPriceMinor: row.android_price_minor ?? null,
    currency: row.currency,
    baseCoins: row.base_coins,
    bonusCoins: row.bonus_coins,
    totalCoins: row.total_coins,
    active: row.active,
    sortOrder: row.sort_order,
    highlighted: row.highlighted,
    storeProductId: row.store_product_id,
  };
}

export function formatUsdMinor(amountMinor: number, locale: string): string {
  return formatCurrencyMinor(amountMinor, 'USD', locale);
}
