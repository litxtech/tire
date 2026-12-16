export const WEB_COIN_STORE_URL = 'https://sigochat.com/app/coins';

export type ExternalCoinStoreAccess = 'united_states' | 'none';

/**
 * App Store storefront ülke kodunu (StoreKit "USA" gibi üç harfli döner)
 * uygulama içi web mağaza bağlantısının açılabileceği bölgeye çevirir.
 * ABD dışındaki mağazalarda harici bağlantı için Apple'ın bölgesel
 * yetkilendirme ve akış kuralları gerekir; bu yüzden şimdilik yalnızca ABD.
 */
export function externalCoinStoreAccess(
  storefrontCountryCode: string | null | undefined
): ExternalCoinStoreAccess {
  const code = (storefrontCountryCode ?? '').trim().toUpperCase();
  return code === 'USA' || code === 'US' ? 'united_states' : 'none';
}

/**
 * iOS'ta web coin mağazası bağlantısı yalnızca şu iki koşul birlikte
 * sağlandığında gösterilir:
 * 1) Mağaza ABD storefront'u (App Store Review Guidelines 3.1.1(a) istisnası),
 * 2) Web ödeme altyapısı gerçekten yapılandırılmış (aksi halde çalışmayan
 *    bir ödeme sayfasına yönlendirme yapılmaz).
 */
export function canOfferWebCoinStore(params: {
  platform: string;
  storefrontCountryCode: string | null | undefined;
  webCheckoutConfigured: boolean;
}): boolean {
  return (
    params.platform === 'ios' &&
    params.webCheckoutConfigured &&
    externalCoinStoreAccess(params.storefrontCountryCode) === 'united_states'
  );
}

type StorefrontGetter = () => Promise<string>;

let cachedStorefrontGetter: StorefrontGetter | null | undefined;

/**
 * expo-iap native modülü olmayan geliştirme istemcilerinde uygulamayı
 * çökertmeden storefront kodunu okur; hiçbir hata dışarı sızmaz.
 */
export async function getIosStorefrontCode(): Promise<string | null> {
  if (cachedStorefrontGetter === undefined) {
    try {
      const iap = require('expo-iap') as { getStorefront?: StorefrontGetter };
      cachedStorefrontGetter = typeof iap?.getStorefront === 'function' ? iap.getStorefront : null;
    } catch {
      cachedStorefrontGetter = null;
    }
  }
  if (!cachedStorefrontGetter) return null;
  try {
    const code = await cachedStorefrontGetter();
    return typeof code === 'string' && code.trim() ? code.trim().toUpperCase() : null;
  } catch {
    return null;
  }
}
