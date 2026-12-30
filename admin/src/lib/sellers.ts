/**
 * Yetkili satıcı (Fastcoin) paneli ortak tipleri ve etiketleri.
 * Sunucu tarafı: supabase/migrations/20270310000000_fastcoin_seller.sql
 */

export interface SellerRow {
  id: string;
  user_id: string;
  slug: string;
  official_kind: string;
  display_name: string;
  title_label: string;
  username: string | null;
  avatar_url: string | null;
  active: boolean;
  promo_enabled: boolean;
  created_at: string;
  member_count: number;
  package_count: number;
  promo_sent: number;
  open_orders: number;
  completed_orders: number;
  revenue_usd_minor: number;
  queue_pending: number;
}

export interface SellerOfferPackage {
  id: string;
  code: string;
  name: string;
  coins: number;
  price_usd_minor: number;
  store_usd_minor: number | null;
  store_coins: number | null;
  badge: string | null;
}

export interface SellerOfferPayload {
  type: 'offer';
  seller_id: string;
  seller_name: string;
  seller_title: string;
  seller_username: string | null;
  seller_avatar_url: string | null;
  packages: SellerOfferPackage[];
  methods: { method: string; title: string }[];
}

export interface SellerOrderPayload {
  type: 'order';
  order_id: string;
  order_no: number;
  status: string;
  package: {
    id: string | null;
    code: string | null;
    name: string;
    coins: number;
    price_usd_minor: number;
  };
  method: string;
  method_title: string;
  instructions: string | null;
  details: Record<string, unknown> | null;
  created_at: string | null;
  completed_at: string | null;
  cancel_reason: string | null;
}

export type SellerOffer = SellerOfferPayload | SellerOrderPayload;

export interface SellerPackageRow {
  id: string;
  code: string;
  name: string;
  coins: number;
  price_minor: number;
  compare_store_code: string | null;
  compare_price_minor: number | null;
  store_price_minor: number | null;
  store_coins: number | null;
  store_name: string | null;
  badge: string | null;
  active: boolean;
  sort_order: number;
}

export interface SellerMethodRow {
  id: string;
  method: string;
  title: string;
  instructions: string | null;
  details: Record<string, unknown> | null;
  active: boolean;
  sort_order: number;
}

export interface SellerMemberRow {
  user_id: string;
  username: string;
  display_name: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  role: string | null;
  active: boolean | null;
  added_at: string;
}

export interface SellerDetail {
  seller: {
    id: string;
    user_id: string;
    slug: string;
    official_kind: string;
    display_name: string;
    title_label: string;
    badge_code: string | null;
    active: boolean;
    promo_enabled: boolean;
    welcome_body: string | null;
    sort_order: number;
    created_at: string;
    updated_at: string;
    username: string | null;
    avatar_url: string | null;
    identity_verified: boolean | null;
  };
  members: SellerMemberRow[];
  packages: SellerPackageRow[];
  methods: SellerMethodRow[];
  stats: {
    welcome_sent: number;
    broadcast_sent: number;
    manual_sent: number;
    reply_sent: number;
    system_sent: number;
    total_sent: number;
    queue_pending: number;
    queue_sent: number;
    queue_skipped: number;
    queue_failed: number;
    orders_open: number;
    orders_completed: number;
    orders_cancelled: number;
    revenue_usd_minor: number;
  };
}

export interface SellerInboxStats {
  unread_total: number;
  open_orders: number;
  completed_orders: number;
  cancelled_orders: number;
  promo_sent: number;
  queue_pending: number;
  members: number;
  total_sent: number;
}

export interface SellerInboxRow {
  conversation_id: string;
  peer_user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  gender: string | null;
  country_code: string | null;
  account_status: string | null;
  is_online: boolean;
  last_seen_at: string | null;
  inbound_count: number;
  unread_count: number;
  last_inbound_at: string | null;
  last_reply_at: string | null;
  last_message_at: string | null;
  last_preview: string | null;
  waiting: boolean;
  open_orders: number;
  total: number;
}

export interface SellerThreadMessage {
  message_id: string;
  conversation_id: string;
  sender_id: string;
  is_from_seller: boolean;
  body: string | null;
  kind: string;
  gift: { name?: string | null; coins?: number | null } | null;
  seller_offer: SellerOffer | null;
  created_at: string;
  edited_at: string | null;
  deleted_for_all: boolean;
  reply_to_body: string | null;
  attachments: { kind: string; url: string; file_name: string | null; width: number | null; height: number | null }[] | null;
  is_read: boolean;
  peer_user_id: string | null;
  peer_username: string | null;
  peer_first_name: string | null;
  peer_last_name: string | null;
  peer_avatar_url: string | null;
  peer_gender: string | null;
  peer_country_code: string | null;
  peer_account_status: string | null;
  peer_is_online: boolean;
  peer_last_seen_at: string | null;
}

export interface SellerConversationOrder {
  order_id: string;
  order_no: number;
  package_name: string;
  coins: number;
  price_minor: number;
  payment_method: string;
  payment_title: string;
  status: string;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  completed_by_username: string | null;
  cancel_reason: string | null;
}

export interface SellerOrderRow {
  order_id: string;
  order_no: number;
  buyer_user_id: string;
  buyer_username: string | null;
  buyer_first_name: string | null;
  buyer_last_name: string | null;
  buyer_avatar_url: string | null;
  conversation_id: string;
  package_name: string;
  coins: number;
  price_minor: number;
  currency: string;
  payment_method: string;
  payment_title: string;
  status: string;
  receipt_message_id: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  cancel_reason: string | null;
  completed_by_username: string | null;
  total: number;
}

export const SELLER_ORDER_STATUS: Record<
  string,
  { label: string; tone: 'gray' | 'green' | 'red' | 'amber' | 'blue' | 'violet' | 'slate' }
> = {
  awaiting_payment: { label: 'Ödeme bekliyor', tone: 'amber' },
  receipt_sent: { label: 'Dekont gönderildi', tone: 'blue' },
  completed: { label: 'Tamamlandı', tone: 'green' },
  cancelled: { label: 'İptal edildi', tone: 'gray' },
};

export const SELLER_METHOD_LABEL: Record<string, string> = {
  card: 'Kart',
  crypto: 'Kripto',
  bank_transfer: 'Banka transferi',
};

export type SellerCampaignAudience = 'all' | 'new' | 'selected';
export type SellerCampaignGender = 'all' | 'female' | 'male';

export const SELLER_AUDIENCE_LABEL: Record<SellerCampaignAudience, string> = {
  all: 'Tüm kayıtlı hesaplar',
  new: 'Yeni hesaplar',
  selected: 'Seçili hesaplar',
};

export const SELLER_GENDER_LABEL: Record<SellerCampaignGender, string> = {
  all: 'Tümü',
  female: 'Kadın',
  male: 'Erkek',
};

export interface SellerAudienceCounts {
  all: { total: number; female: number; male: number };
  new: { total: number; female: number; male: number };
}

export interface SellerCampaignTarget {
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  gender: string | null;
  has_chat: boolean;
}

export interface SellerCampaignPackageSnapshot {
  name: string | null;
  coins: number | null;
  price_usd_minor: number | null;
  store_usd_minor: number | null;
}

export interface SellerCampaignRow {
  campaign_id: string;
  body: string;
  audience: SellerCampaignAudience;
  gender: SellerCampaignGender;
  recipient_count: number;
  sent: number;
  skipped: number;
  failed: number;
  pending: number;
  cancelled: boolean;
  packages: SellerCampaignPackageSnapshot[];
  creator_username: string | null;
  created_at: string;
}

export const SELLER_METHOD_OPTIONS = ['card', 'crypto', 'bank_transfer'] as const;

/**
 * Kart/kripto yöntemlerinde panelin yazdığı sabit ödeme bağlantısı.
 * Uygulama bu anahtarı `details` içinden okuyup paket satın alımında adresi
 * doğrudan uygulama içi tarayıcıda açar (app/src/features/sellers/paymentLink.ts).
 */
export const PAYMENT_LINK_FIELD = {
  key: 'payment_link',
  label: 'Ödeme bağlantısı (link)',
  placeholder: 'https://...',
};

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

function normalizeFieldName(key: string): string {
  return key
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function isPaymentLinkDetailKey(key: string): boolean {
  return PAYMENT_LINK_ALIASES.has(normalizeFieldName(key));
}

/** `details` içinden ödeme bağlantısını okur (kanonik anahtar önce, takma adlar sonra). */
export function findPaymentLink(details: Record<string, unknown> | null | undefined): string | null {
  if (!details) return null;
  const entries = Object.entries(details);
  const canonical = entries.find(([key]) => normalizeFieldName(key) === PAYMENT_LINK_FIELD.key);
  const ordered = canonical
    ? [canonical, ...entries.filter(([key]) => normalizeFieldName(key) !== PAYMENT_LINK_FIELD.key)]
    : entries;
  for (const [key, value] of ordered) {
    if (!isPaymentLinkDetailKey(key)) continue;
    const text = typeof value === 'string' ? value.trim() : '';
    if (text) return text;
  }
  return null;
}

/**
 * Banka transferi bilgilerinde kullanılan kanonik alanlar. Uygulama bu
 * anahtarları kullanıcının dilindeki etiketle çizer ve her satırı tek
 * dokunuşta kopyalar; anahtarlar bozulursa çeviri düşer, ham metin kalır.
 * (Aynı eşleme app/src/features/sellers/bankDetails.ts içinde yaşıyor.)
 */
export const BANK_DETAIL_FIELDS: { key: string; label: string; placeholder: string }[] = [
  { key: 'account_holder_name', label: 'Hesap sahibi adı', placeholder: 'Şirket unvanı' },
  { key: 'iban', label: 'IBAN', placeholder: 'TR00 0000 …' },
  { key: 'account_number', label: 'Hesap numarası', placeholder: 'Hesap / hesap sahibi numarası' },
  { key: 'ach_routing_number', label: 'ACH yönlendirme numarası', placeholder: '9 haneli ACH' },
  { key: 'wire_route_number', label: 'Wire gönderim numarası', placeholder: '9 haneli wire' },
  { key: 'swift_bic', label: 'SWIFT / BIC', placeholder: '8 veya 11 karakter' },
  { key: 'sort_code', label: 'Sort code', placeholder: 'İngiltere hesapları için' },
  { key: 'currency', label: 'Para birimi', placeholder: 'USD' },
  { key: 'bank_name', label: 'Banka adı', placeholder: 'Bankanın unvanı' },
  { key: 'bank_address', label: 'Banka adresi', placeholder: 'Cadde, şehir, posta kodu' },
  { key: 'bank_region', label: 'Banka ülkesi / bölgesi', placeholder: 'US' },
  { key: 'account_nickname', label: 'Hesap takma adı', placeholder: 'USD gelen hesap' },
];

/** Serbest yazılmış anahtarları kanonik alana çevirir ("ACH Routing Number" → ach_routing_number). */
const BANK_DETAIL_ALIASES: Record<string, string> = {
  account_holder: 'account_holder_name',
  holder_name: 'account_holder_name',
  acc_holder_name: 'account_holder_name',
  account_name: 'account_holder_name',
  beneficiary_name: 'account_holder_name',
  beneficiary: 'account_holder_name',
  name: 'account_holder_name',
  ak_sahibi: 'account_holder_name',
  hesap_sahibi: 'account_holder_name',
  hesap_sahibinin_adi: 'account_holder_name',
  iban_number: 'iban',
  account_no: 'account_number',
  acct_no: 'account_number',
  acct_number: 'account_number',
  account: 'account_number',
  hesap_no: 'account_number',
  hesap_numarasi: 'account_number',
  ach_routing: 'ach_routing_number',
  ach_number: 'ach_routing_number',
  ach: 'ach_routing_number',
  routing_number: 'ach_routing_number',
  routing: 'ach_routing_number',
  aba: 'ach_routing_number',
  aba_routing_number: 'ach_routing_number',
  wire_route: 'wire_route_number',
  wire_remittance_route_number: 'wire_route_number',
  wire_remittance_route: 'wire_route_number',
  wire_remittance: 'wire_route_number',
  wire_routing_number: 'wire_route_number',
  wire: 'wire_route_number',
  fedwire: 'wire_route_number',
  swift: 'swift_bic',
  bic: 'swift_bic',
  swift_code: 'swift_bic',
  bic_code: 'swift_bic',
  swiftbic: 'swift_bic',
  sort: 'sort_code',
  currency_code: 'currency',
  para_birimi: 'currency',
  bank: 'bank_name',
  banka: 'bank_name',
  banka_adi: 'bank_name',
  bank_addr: 'bank_address',
  banka_adresi: 'bank_address',
  address: 'bank_address',
  bank_country: 'bank_region',
  country: 'bank_region',
  region: 'bank_region',
  banka_ulkesi: 'bank_region',
  nickname: 'account_nickname',
};

const BANK_DETAIL_KEYS = new Set(BANK_DETAIL_FIELDS.map((field) => field.key));

export function canonicalDetailKey(key: string): string | null {
  const normalized = key
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!normalized) return null;
  if (BANK_DETAIL_ALIASES[normalized]) return BANK_DETAIL_ALIASES[normalized];
  return BANK_DETAIL_KEYS.has(normalized) ? normalized : null;
}

/** Panelde görünecek etiket: tanınan alan Türkçe adı, diğerleri ham anahtar. */
export function detailLabel(key: string): string {
  if (isPaymentLinkDetailKey(key)) return PAYMENT_LINK_FIELD.label;
  const canonical = canonicalDetailKey(key);
  if (!canonical) return key;
  return BANK_DETAIL_FIELDS.find((field) => field.key === canonical)?.label ?? key;
}

export const SELLER_BADGE_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Rozet yok' },
  { value: 'popular', label: 'Popüler' },
  { value: 'best_value', label: 'En avantajlı' },
  { value: 'premium', label: 'Premium' },
];

export function methodLabel(method: string | null | undefined): string {
  if (!method) return '—';
  return SELLER_METHOD_LABEL[method] ?? method;
}

export function orderStatusMeta(status: string | null | undefined) {
  if (!status) return { label: '—', tone: 'gray' as const };
  return SELLER_ORDER_STATUS[status] ?? { label: status, tone: 'gray' as const };
}

export function sellerDisplayName(row: {
  first_name?: string | null;
  last_name?: string | null;
  display_name?: string | null;
  username?: string | null;
}): string {
  const full = [row.first_name, row.last_name].filter(Boolean).join(' ').trim();
  return full || row.display_name || row.username || '—';
}

export function usdMinor(minor: number | null | undefined): string {
  if (minor === null || minor === undefined) return '—';
  const value = minor / 100;
  return `$${value.toFixed(2)}`;
}
