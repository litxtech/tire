/**
 * Coin paketi ürün kimlikleri. Aynı kimlikler App Store ve Google Play'de
 * tanımlıdır.
 *
 * Asıl kaynak sunucudaki `coin_packages.store_product_id` alanıdır: katalog her
 * okunduğunda registerCoinPackageProducts ile çalışma zamanı kaydına işlenir,
 * böylece admin'de yeni bir paket ve SKU tanımlamak tek başına satın alınabilir
 * olur. Aşağıdaki sabit eşleme yalnızca yedektir; oturum açılışında katalog
 * henüz inmemişken veya istek başarısızken mağaza bağlantısını korur.
 */
export const COIN_PRODUCT_IDS: Record<string, string> = {
  micro: 'coins_micro',
  small: 'coins_small',
  mini: 'coins_mini',
  starter: 'coins_starter',
  standard: 'coins_standard',
  popular: 'coins_popular',
  premium: 'coins_premium',
  vip: 'coins_vip',
};

/** Sunucudaki kataloğu indirmeden önce istenecek güvenli SKU listesi. */
export const COIN_PRODUCT_ID_LIST = Object.values(COIN_PRODUCT_IDS);

/** DB kataloğından öğrenilen eşlemeler: paket kodu -> mağaza ürün kimliği. */
const dynamicProductIds = new Map<string, string>();

export function registerCoinPackageProducts(
  packages: readonly { code: string; storeProductId?: string | null }[]
): void {
  for (const pkg of packages) {
    const productId = typeof pkg.storeProductId === 'string' ? pkg.storeProductId.trim() : '';
    if (!pkg.code || !productId) continue;
    dynamicProductIds.set(pkg.code, productId);
  }
}

/** Mağazadan istenecek SKU'lar: sabit yedek + sunucudaki katalogun birleşimi. */
export function coinProductIdList(): string[] {
  const ids = new Set<string>(COIN_PRODUCT_ID_LIST);
  for (const productId of dynamicProductIds.values()) ids.add(productId);
  return [...ids];
}

export function coinProductIdFor(code: string, storeProductId?: string | null): string | null {
  const override = typeof storeProductId === 'string' ? storeProductId.trim() : '';
  if (override) return override;
  return dynamicProductIds.get(code) ?? COIN_PRODUCT_IDS[code] ?? null;
}

/**
 * Mağaza adlandırması coin ürünü mü? Coin SKU'ları `coins_`, abonelikler
 * `sigo_vip_` önekiyle tanımlıdır (canlı `coin_packages` / `vip_products`).
 * expo-iap satın alınmaları her dinleyiciye ilettiği için coin kancası bunu
 * kendi işlemi olmayanları sessizce geçmek üzere kullanır; katalog açılışta
 * henüz inmemişken de çalışır.
 */
export function isCoinStoreSku(productId: string): boolean {
  if (!productId) return false;
  if (packageCodeForCoinProductId(productId)) return true;
  return /(^|[._-])coins?[._-]/i.test(productId);
}

export function packageCodeForCoinProductId(productId: string): string | null {
  for (const [code, id] of dynamicProductIds) {
    if (id === productId) return code;
  }
  for (const [code, id] of Object.entries(COIN_PRODUCT_IDS)) {
    if (id === productId) return code;
  }
  return null;
}
