/**
 * Coin paketi ürün kimlikleri. Aynı kimlikler App Store ve Google Play'de
 * tanımlıdır; DB'deki `coin_packages.code` değerleri bu kimliklere sabit
 * eşlenir ve ürün kimliği kodlar arasında değişmez.
 */
export const COIN_PRODUCT_IDS: Record<string, string> = {
  mini: 'coins_mini',
  starter: 'coins_starter',
  standard: 'coins_standard',
  popular: 'coins_popular',
  premium: 'coins_premium',
  vip: 'coins_vip',
};

export const COIN_PRODUCT_ID_LIST = Object.values(COIN_PRODUCT_IDS);

export function coinProductIdFor(code: string): string | null {
  return COIN_PRODUCT_IDS[code] ?? null;
}

export function packageCodeForCoinProductId(productId: string): string | null {
  for (const [code, id] of Object.entries(COIN_PRODUCT_IDS)) {
    if (id === productId) return code;
  }
  return null;
}
