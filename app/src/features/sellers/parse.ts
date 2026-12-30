import {
  SELLER_ORDER_STATUSES,
  type SellerOffer,
  type SellerOfferMethod,
  type SellerOfferPackage,
  type SellerOrderPayment,
  type SellerOrderStatus,
} from './types';

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function asMinor(value: unknown): number | null {
  const number = asNumber(value);
  if (number === null || number < 0) return null;
  return Math.round(number);
}

function asCount(value: unknown): number | null {
  const number = asNumber(value);
  if (number === null || number < 0) return null;
  return Math.round(number);
}

function parsePackages(raw: unknown): SellerOfferPackage[] {
  if (!Array.isArray(raw)) return [];
  const packages: SellerOfferPackage[] = [];
  for (const item of raw) {
    const record = asRecord(item);
    if (!record) continue;
    const id = asString(record.id);
    const name = asString(record.name);
    const coins = asCount(record.coins);
    const priceUsdMinor = asMinor(record.price_usd_minor);
    if (!id || !name || coins === null || priceUsdMinor === null) continue;
    packages.push({
      id,
      code: asString(record.code) ?? '',
      name,
      coins,
      priceUsdMinor,
      storeUsdMinor: asMinor(record.store_usd_minor),
      storeCoins: asCount(record.store_coins),
      badge: asString(record.badge),
    });
  }
  return packages;
}

function parseMethods(raw: unknown): SellerOfferMethod[] {
  if (!Array.isArray(raw)) return [];
  const methods: SellerOfferMethod[] = [];
  for (const item of raw) {
    const record = asRecord(item);
    if (!record) continue;
    const method = asString(record.method);
    if (!method) continue;
    methods.push({ method, title: asString(record.title), details: parseDetails(record.details) });
  }
  return methods;
}

function parseDetails(raw: unknown): Record<string, string> {
  const record = asRecord(raw);
  const details: Record<string, string> = {};
  if (!record) return details;
  for (const [key, value] of Object.entries(record)) {
    const text = asString(value);
    if (text) details[key] = text;
  }
  return details;
}

function parseStatus(value: unknown): SellerOrderStatus {
  const raw = asString(value);
  return SELLER_ORDER_STATUSES.includes(raw as SellerOrderStatus)
    ? (raw as SellerOrderStatus)
    : 'awaiting_payment';
}

function parsePayment(raw: unknown): SellerOrderPayment | null {
  const record = asRecord(raw);
  if (!record) return null;
  const id = asString(record.id);
  if (!id) return null;
  return {
    id,
    provider: asString(record.provider) ?? '',
    status: asString(record.status) ?? 'pending',
    checkoutUrl: asString(record.checkout_url),
    amountMinor: asMinor(record.amount_minor) ?? 0,
    currency: asString(record.currency) ?? 'USD',
    environment: asString(record.environment) ?? 'live',
    expiresAt: asString(record.expires_at),
  };
}

/**
 * `messages.seller_offer` jsonb alanını istemci türüne çevirir. Bozuk veya
 * tanınmayan yükler kart çizilmeden normal mesaj olarak gösterilsin diye null döner.
 */
export function parseSellerOffer(raw: unknown): SellerOffer | null {
  const record = asRecord(raw);
  if (!record) return null;
  if (record.type === 'offer') {
    const sellerId = asString(record.seller_id);
    const sellerName = asString(record.seller_name);
    if (!sellerId || !sellerName) return null;
    return {
      type: 'offer',
      lang: asString(record.lang),
      sellerId,
      sellerName,
      sellerTitle: asString(record.seller_title) ?? '',
      sellerUsername: asString(record.seller_username),
      sellerAvatarUrl: asString(record.seller_avatar_url),
      packages: parsePackages(record.packages),
      methods: parseMethods(record.methods),
    };
  }
  if (record.type === 'order') {
    const orderId = asString(record.order_id);
    const orderNo = asCount(record.order_no);
    const pkg = asRecord(record.package);
    if (!orderId || orderNo === null || !pkg) return null;
    const packageName = asString(pkg.name);
    const coins = asCount(pkg.coins);
    const priceUsdMinor = asMinor(pkg.price_usd_minor);
    if (!packageName || coins === null || priceUsdMinor === null) return null;
    return {
      type: 'order',
      orderId,
      orderNo,
      lang: asString(record.lang),
      status: parseStatus(record.status),
      package: {
        id: asString(pkg.id) ?? '',
        code: asString(pkg.code) ?? '',
        name: packageName,
        coins,
        priceUsdMinor,
      },
      method: asString(record.method) ?? '',
      methodTitle: asString(record.method_title),
      instructions: asString(record.instructions),
      details: parseDetails(record.details),
      createdAt: asString(record.created_at),
      completedAt: asString(record.completed_at),
      cancelReason: asString(record.cancel_reason),
      payment: parsePayment(record.payment),
    };
  }
  return null;
}
