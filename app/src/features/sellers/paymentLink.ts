/**
 * Yetkili satıcının yönetim panelinde ödeme yöntemine girdiği sabit ödeme
 * bağlantısı (`seller_payment_methods.details.payment_link`).
 *
 * Kart ve kripto yöntemlerinde bağlantı girilmişse uygulama sağlayıcıdan yeni
 * bir ödeme sayfası istemek yerine siparişi açar ve bu bağlantıyı doğrudan
 * uygulama içi tarayıcıda gösterir. Bağlantı sipariş anında `details`
 * kopyasına yazıldığı için sipariş kartı da aynı adresi göstermeye devam eder.
 * Panelde serbest yazılmış eski anahtarlar (`link`, `payment_url`…) da tanınır.
 */

/** Panelin yazdığı kanonik anahtar. */
export const PAYMENT_LINK_KEY = 'payment_link';

const PAYMENT_LINK_ALIASES = new Set([
  'payment_link',
  'payment_url',
  'payment_link_url',
  'pay_link',
  'pay_url',
  'checkout_link',
  'checkout_url',
  'payment_page',
  'link',
  'url',
]);

function normalizeKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function isPaymentLinkKey(key: string): boolean {
  return PAYMENT_LINK_ALIASES.has(normalizeKey(key));
}

/** Yalnızca http(s) adresleri kabul edilir; boş ya da geçersiz değer null döner. */
export function sanitizePaymentLink(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Ödeme yöntemi/sipariş `details` nesnesinden geçerli ödeme bağlantısını okur. */
export function paymentLinkFromDetails(
  details: Record<string, string> | null | undefined
): string | null {
  if (!details) return null;
  const entries = Object.entries(details);
  const canonical = entries.find(([key]) => normalizeKey(key) === PAYMENT_LINK_KEY);
  const ordered = canonical
    ? [canonical, ...entries.filter(([key]) => normalizeKey(key) !== PAYMENT_LINK_KEY)]
    : entries;
  for (const [key, value] of ordered) {
    if (!isPaymentLinkKey(key)) continue;
    const link = sanitizePaymentLink(value);
    if (link) return link;
  }
  return null;
}
