import { adminRpc } from '@/features/admin/api';

/**
 * Fastcoin ekip yanıtına eklenecek ÖZEL teklif kartının hazırlığı.
 *
 * Sunucu tarafı: `admin_seller_reply(..., p_offer)` yalnızca
 * `{ packages: [{ id, coins, price_usd_minor }] }` seçimini kabul eder; id'ler
 * satıcının aktif kataloğundan süzülür, düzenlemeler `seller_custom_offer_json`
 * içinde katalog değerleriyle birleştirilir.
 */

export const OFFER_PACKAGE_LIMIT = 20;
/** Sunucunun kabul ettiği üst sınırlar. */
const COINS_MAX = 100000000;
const PRICE_MINOR_MAX = 100000000;

export interface SellerCataloguePackage {
  id: string;
  code: string;
  name: string;
  coins: number;
  priceUsdMinor: number;
  /** Mağaza karşılaştırma fiyatı (USD kuruş); yoksa null. */
  storeUsdMinor: number | null;
  storeCoins: number | null;
  badge: string | null;
}

export interface SellerCatalogueMethod {
  method: string;
  title: string | null;
}

export interface SellerCatalogue {
  packages: SellerCataloguePackage[];
  methods: SellerCatalogueMethod[];
}

export interface OfferDraftPackage {
  id: string;
  coins: number;
  priceUsdMinor: number;
}

export interface OfferDraft {
  packages: OfferDraftPackage[];
}

/** `admin_seller_reply` p_offer içindeki paket satırı. */
export interface OfferPayloadPackage {
  id: string;
  coins: number;
  price_usd_minor: number;
}

interface RawDetailPackage {
  id?: string | null;
  code?: string | null;
  name?: string | null;
  coins?: number | string | null;
  price_minor?: number | string | null;
  store_price_minor?: number | string | null;
  compare_price_minor?: number | string | null;
  store_coins?: number | string | null;
  badge?: string | null;
  active?: boolean | null;
}

interface RawDetailMethod {
  method?: string | null;
  title?: string | null;
  active?: boolean | null;
}

interface RawDetail {
  packages?: RawDetailPackage[] | null;
  methods?: RawDetailMethod[] | null;
}

const catalogueCache = new Map<string, SellerCatalogue>();

function toNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/**
 * Satıcının kataloğu (paketler + ödeme yöntemleri). Ekip üyeleri
 * `seller_operator_require` üzerinden `admin_seller_detail`i çağırabilir; aynı
 * sohbet içinde tekrar açıldığı için modül düzeyinde önbelleğe alınır.
 */
export async function fetchSellerCatalogue(
  sellerId: string,
  force = false
): Promise<SellerCatalogue> {
  const cached = catalogueCache.get(sellerId);
  if (cached && !force) return cached;

  const detail = await adminRpc<RawDetail | null>('admin_seller_detail', {
    p_seller_id: sellerId,
  });

  const packages: SellerCataloguePackage[] = [];
  for (const row of detail?.packages ?? []) {
    const id = typeof row.id === 'string' ? row.id : '';
    const name = typeof row.name === 'string' ? row.name.trim() : '';
    const coins = toNumber(row.coins);
    const priceUsdMinor = toNumber(row.price_minor);
    if (!id || !name || coins === null || priceUsdMinor === null) continue;
    if (row.active === false) continue;
    const storeCoins = toNumber(row.store_coins);
    const storeUsdMinor = toNumber(row.store_price_minor) ?? toNumber(row.compare_price_minor);
    packages.push({
      id,
      code: typeof row.code === 'string' ? row.code : '',
      name,
      coins: Math.round(coins),
      priceUsdMinor: Math.round(priceUsdMinor),
      storeUsdMinor: storeUsdMinor === null ? null : Math.round(storeUsdMinor),
      storeCoins: storeCoins === null ? null : Math.round(storeCoins),
      badge: typeof row.badge === 'string' && row.badge.trim() ? row.badge.trim() : null,
    });
  }

  const methods: SellerCatalogueMethod[] = [];
  for (const row of detail?.methods ?? []) {
    const method = typeof row.method === 'string' ? row.method.trim() : '';
    if (!method || row.active === false) continue;
    methods.push({
      method,
      title: typeof row.title === 'string' && row.title.trim() ? row.title.trim() : null,
    });
  }

  const catalogue: SellerCatalogue = { packages, methods };
  catalogueCache.set(sellerId, catalogue);
  return catalogue;
}

/** Katalog değiştiğinde (paket eklendi/düzenlendi) istemci önbelleği düşürülür. */
export function forgetSellerCatalogue(sellerId: string) {
  catalogueCache.delete(sellerId);
}

/** "4,99" / "4.99" / "$4.99" → 499. Geçersizse null. */
export function parseUsdMinor(text: string): number | null {
  const cleaned = text.replace(/[^0-9.,]/g, '').trim();
  if (!cleaned) return null;
  const normalized = cleaned.includes(',')
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : cleaned;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value <= 0) return null;
  const minor = Math.round(value * 100);
  if (minor < 1 || minor > PRICE_MINOR_MAX) return null;
  return minor;
}

/** "1500" / "1.500" → 1500. Geçersizse null. */
export function parseCoins(text: string): number | null {
  const cleaned = text.replace(/[^0-9]/g, '');
  if (!cleaned) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 1 || value > COINS_MAX) return null;
  return Math.round(value);
}

export function formatUsd(minor: number): string {
  return `$${(minor / 100).toFixed(2)}`;
}

export function usdMinorToText(minor: number): string {
  return (minor / 100).toFixed(2);
}

/** Coin başına kuruş değeri; paketler arası avantajı göstermek için. */
export function perCoinCents(priceUsdMinor: number, coins: number): string {
  if (coins <= 0) return '—';
  return ((priceUsdMinor / coins) * 100).toFixed(2);
}

/**
 * Gönderilecek yük. Yalnızca geçerli değerler ve (katalog biliniyorsa) hâlâ
 * aktif paketler eklenir; boş kalırsa null döner ve kart hiç eklenmez.
 */
export function buildOfferPayload(
  draft: OfferDraft | null,
  catalogue: SellerCatalogue | null
): { packages: OfferPayloadPackage[] } | null {
  if (!draft || draft.packages.length === 0) return null;
  const packages = draft.packages
    .filter((item) =>
      catalogue ? catalogue.packages.some((pkg) => pkg.id === item.id) : true
    )
    .filter((item) => item.coins >= 1 && item.coins <= COINS_MAX)
    .filter((item) => item.priceUsdMinor >= 1 && item.priceUsdMinor <= PRICE_MINOR_MAX)
    .slice(0, OFFER_PACKAGE_LIMIT)
    .map((item) => ({
      id: item.id,
      coins: item.coins,
      price_usd_minor: item.priceUsdMinor,
    }));
  if (packages.length === 0) return null;
  return { packages };
}

/** Karta işlenecek seçimin özeti. */
export function draftSummary(draft: OfferDraft | null): {
  count: number;
  minPriceUsdMinor: number | null;
  totalCoins: number;
} {
  if (!draft || draft.packages.length === 0) {
    return { count: 0, minPriceUsdMinor: null, totalCoins: 0 };
  }
  const prices = draft.packages.map((item) => item.priceUsdMinor);
  return {
    count: draft.packages.length,
    minPriceUsdMinor: Math.min(...prices),
    totalCoins: draft.packages.reduce((sum, item) => sum + item.coins, 0),
  };
}
