import type { BadgeTone } from '../components/ui';

type Meta = { label: string; tone: BadgeTone };

function meta(map: Record<string, Meta>, value: string | null | undefined): Meta {
  if (!value) return { label: '—', tone: 'gray' };
  return map[value] ?? { label: value, tone: 'gray' };
}

const ACCOUNT_STATUS: Record<string, Meta> = {
  active: { label: 'Aktif', tone: 'green' },
  restricted: { label: 'Kısıtlı', tone: 'amber' },
  suspended: { label: 'Askıda', tone: 'red' },
  closed: { label: 'Kapatıldı', tone: 'slate' },
};

const AGE_STATUS: Record<string, Meta> = {
  declared: { label: 'Beyan edildi', tone: 'gray' },
  pending: { label: 'İnceleniyor', tone: 'amber' },
  verified: { label: 'Doğrulandı', tone: 'green' },
  failed: { label: 'Başarısız', tone: 'red' },
  restricted: { label: 'Kısıtlı', tone: 'red' },
};

const KYC_STATUS: Record<string, Meta> = {
  required: { label: 'Gerekli', tone: 'gray' },
  pending: { label: 'Bekliyor', tone: 'amber' },
  verified: { label: 'Doğrulandı', tone: 'green' },
  rejected: { label: 'Reddedildi', tone: 'red' },
  resubmission_required: { label: 'Yeniden gönderim', tone: 'amber' },
};

const CALL_STATUS: Record<string, Meta> = {
  ringing: { label: 'Çalıyor', tone: 'blue' },
  accepted: { label: 'Kabul edildi', tone: 'blue' },
  rejected: { label: 'Reddedildi', tone: 'red' },
  cancelled: { label: 'İptal', tone: 'gray' },
  timeout: { label: 'Zaman aşımı', tone: 'gray' },
  ended: { label: 'Tamamlandı', tone: 'green' },
  failed: { label: 'Başarısız', tone: 'red' },
};

const PAYMENT_STATUS: Record<string, Meta> = {
  pending: { label: 'Bekliyor', tone: 'amber' },
  requires_action: { label: 'İşlem gerekli', tone: 'amber' },
  paid: { label: 'Ödendi', tone: 'green' },
  failed: { label: 'Başarısız', tone: 'red' },
  cancelled: { label: 'İptal', tone: 'gray' },
  refunded: { label: 'İade edildi', tone: 'violet' },
};

const WITHDRAWAL_STATUS: Record<string, Meta> = {
  pending: { label: 'Bekliyor', tone: 'amber' },
  under_review: { label: 'İnceleniyor', tone: 'amber' },
  approved: { label: 'Onaylandı', tone: 'blue' },
  processing: { label: 'İşleniyor', tone: 'blue' },
  completed: { label: 'Tamamlandı', tone: 'green' },
  rejected: { label: 'Reddedildi', tone: 'red' },
  failed: { label: 'Başarısız', tone: 'red' },
  cancelled: { label: 'İptal', tone: 'gray' },
};

const REPORT_STATUS: Record<string, Meta> = {
  open: { label: 'Yeni', tone: 'amber' },
  reviewing: { label: 'İnceleniyor', tone: 'blue' },
  resolved: { label: 'Sonuçlandı', tone: 'green' },
  dismissed: { label: 'Reddedildi', tone: 'gray' },
  closed: { label: 'Kapandı', tone: 'slate' },
};

const REPORT_REASON: Record<string, Meta> = {
  harassment: { label: 'Taciz', tone: 'red' },
  fake_account: { label: 'Sahte hesap', tone: 'amber' },
  minor_suspicion: { label: 'Yaş şüphesi', tone: 'red' },
  inappropriate_behavior: { label: 'Uygunsuz davranış', tone: 'amber' },
  fraud: { label: 'Dolandırıcılık', tone: 'red' },
  child_safety: { label: 'Çocuk güvenliği', tone: 'red' },
  spam: { label: 'Spam / reklam', tone: 'gray' },
  other: { label: 'Diğer', tone: 'gray' },
};

const TICKET_STATUS: Record<string, Meta> = {
  open: { label: 'Yeni', tone: 'amber' },
  in_progress: { label: 'İşlemde', tone: 'blue' },
  waiting_user: { label: 'Kullanıcı bekleniyor', tone: 'violet' },
  resolved: { label: 'Çözüldü', tone: 'green' },
  closed: { label: 'Kapandı', tone: 'slate' },
};

const TICKET_CATEGORY: Record<string, Meta> = {
  account: { label: 'Hesap', tone: 'blue' },
  payment: { label: 'Ödeme', tone: 'violet' },
  withdrawal: { label: 'Çekim', tone: 'violet' },
  kyc: { label: 'KYC', tone: 'amber' },
  technical: { label: 'Teknik', tone: 'gray' },
  abuse: { label: 'Kötüye kullanım', tone: 'red' },
  other: { label: 'Diğer', tone: 'gray' },
};

const EARNINGS_STATUS: Record<string, Meta> = {
  not_applicable: { label: 'Uygulanamaz', tone: 'gray' },
  pending_configuration: { label: 'Yapılandırma bekliyor', tone: 'amber' },
  pending: { label: 'Beklemede', tone: 'amber' },
  available: { label: 'Çekilebilir', tone: 'green' },
  paid: { label: 'Ödendi', tone: 'blue' },
  reversed: { label: 'Ters kayıt', tone: 'red' },
};

const COIN_ENTRY: Record<string, Meta> = {
  purchase: { label: 'Satın alma', tone: 'green' },
  bonus: { label: 'Bonus', tone: 'blue' },
  call_spend: { label: 'Görüşme harcaması', tone: 'violet' },
  call_voice_spend: { label: 'Mikrofon açma', tone: 'violet' },
  message_unlock_spend: { label: 'Sohbet açma', tone: 'violet' },
  refund: { label: 'İade', tone: 'amber' },
  admin_adjustment: { label: 'Yönetici düzeltmesi', tone: 'red' },
  task_reward: { label: 'Görev ödülü', tone: 'green' },
  frame_purchase: { label: 'Çerçeve alımı', tone: 'violet' },
  star_reward: { label: 'SIGO STAR ödülü', tone: 'amber' },
  gift_spend: { label: 'Hediye gönderimi', tone: 'blue' },
  identity_reward: { label: 'Kimlik doğrulama ödülü', tone: 'green' },
  referral_reward: { label: 'Davet ödülü', tone: 'green' },
  welcome_bonus: { label: 'Hoş geldin bonusu', tone: 'blue' },
  private_photo_purchase: { label: 'Özel fotoğraf alımı', tone: 'violet' },
  private_photo_sale: { label: 'Özel fotoğraf satışı', tone: 'green' },
  avatar_bonus: { label: 'Avatar bonusu', tone: 'blue' },
  reservation_spend: { label: 'Rezervasyon harcaması', tone: 'violet' },
  reservation_refund: { label: 'Rezervasyon iadesi', tone: 'amber' },
  reservation_earning: { label: 'Rezervasyon kazancı', tone: 'green' },
};

const EARNINGS_ENTRY: Record<string, Meta> = {
  call_earning: { label: 'Arama kazancı', tone: 'green' },
  gift_earning: { label: 'Hediye kazancı', tone: 'blue' },
  welcome_bonus: { label: 'Hoş geldin bonusu', tone: 'blue' },
  adjustment: { label: 'Düzeltme', tone: 'red' },
  reversal: { label: 'Ters kayıt', tone: 'red' },
};

const CALL_END_REASON: Record<string, string> = {
  completed: 'Tamamlandı',
  callee_rejected: 'Yayıncı reddetti',
  caller_cancelled: 'Arayan iptal etti',
  timeout: 'Zaman aşımı',
  connection_lost: 'Bağlantı koptu',
  failed: 'Başarısız',
  blocked: 'Engel',
  unavailable: 'Ulaşılamadı',
  insufficient_balance: 'Yetersiz bakiye',
};

const PUSH_STATUS: Record<string, Meta> = {
  pending: { label: 'Bekliyor', tone: 'amber' },
  processing: { label: 'Gönderiliyor', tone: 'blue' },
  sent: { label: 'Gönderildi', tone: 'green' },
  skipped: { label: 'Atlandı', tone: 'gray' },
  failed: { label: 'Başarısız', tone: 'red' },
};

const GENDER: Record<string, string> = {
  female: 'Kadın',
  male: 'Erkek',
  other: 'Diğer',
};

const DOCUMENT_KIND: Record<string, Meta> = {
  id_front: { label: 'Kimlik ön yüz', tone: 'gray' },
  id_back: { label: 'Kimlik arka yüz', tone: 'gray' },
  selfie: { label: 'Selfie', tone: 'gray' },
  address_proof: { label: 'Adres kanıtı', tone: 'gray' },
  other: { label: 'Diğer', tone: 'gray' },
};

const ACCOUNT_ROLE: Record<string, string> = {
  user: 'Kullanıcı',
  admin: 'Yönetici',
  superadmin: 'Süper yönetici',
  super_admin: 'Süper yönetici',
  finance: 'Finans yöneticisi',
  moderator: 'Moderatör',
  support: 'Destek yetkilisi',
};

const FRAME_RARITY: Record<string, string> = {
  common: 'Yaygın',
  rare: 'Nadir',
  epic: 'Epik',
  legendary: 'Efsanevi',
  mythic: 'Mistik',
};

const GIFT_RARITY: Record<string, string> = {
  mini: 'Mini',
  premium: 'Premium',
  legendary: 'Efsanevi',
};

const STAR_REWARD_TYPE: Record<string, string> = {
  coins: 'Coin ödülü',
  badge: 'Rozet',
  featured: 'Öne çıkarılma',
};

const PAYMENT_PROVIDER: Record<string, string> = {
  iyzico: 'iyzico',
  paytr: 'PayTR',
  stripe: 'Stripe',
  paypal: 'PayPal',
  shopier: 'Shopier',
  google_play: 'Google Play',
  app_store: 'App Store',
  apple: 'Apple',
  apple_app_store: 'App Store',
  revenuecat: 'RevenueCat',
  manual: 'Elle işlem',
  bank_transfer: 'Banka havalesi',
  simulator: 'Test ortamı',
};

/**
 * Kripto ödeme rayı (20270228860000_crypto_payout_rail.sql). Yalnızca varış
 * adresi göstergesidir: kur, bakiye veya coin çevrimi burada yoktur ve
 * ekranlarda da gösterilmez. Ağ adları sunucudaki aynısıdır.
 */
const CRYPTO_NETWORK: Record<string, string> = {
  tron: 'TRON (TRC-20)',
  ethereum: 'Ethereum (ERC-20)',
  polygon: 'Polygon',
};

const CRYPTO_ASSET: Record<string, string> = {
  usdt: 'USDT',
  usdc: 'USDC',
};

const COIN_PACKAGE: Record<string, string> = {
  mini: 'Mini',
  starter: 'Başlangıç',
  standard: 'Standart',
  popular: 'Popüler',
  premium: 'Premium',
  vip: 'VIP',
};

const COIN_KIND: Record<string, string> = {
  purchased: 'Satın alınan',
  bonus: 'Bonus',
};

const COIN_STATUS: Record<string, string> = {
  completed: 'Tamamlandı',
  reversed: 'Ters kayıt',
};

const COMMISSION_STATUS: Record<string, Meta> = {
  pending_configuration: { label: 'Yapılandırma bekliyor', tone: 'amber' },
  accrued: { label: 'Hak edildi', tone: 'green' },
  reversed: { label: 'Ters kayıt', tone: 'red' },
};

function humanizeCode(value: string): string {
  const cleaned = value.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '—';
  return cleaned.charAt(0).toLocaleUpperCase('tr-TR') + cleaned.slice(1);
}

const languageNames =
  typeof Intl !== 'undefined' && 'DisplayNames' in Intl
    ? new Intl.DisplayNames('tr', { type: 'language' })
    : null;

const regionNames =
  typeof Intl !== 'undefined' && 'DisplayNames' in Intl
    ? new Intl.DisplayNames('tr', { type: 'region' })
    : null;

export function roleLabel(value?: string | null): string {
  if (!value) return '—';
  return ACCOUNT_ROLE[value] ?? humanizeCode(value);
}

export function frameRarityLabel(value?: string | null): string {
  if (!value) return '—';
  return FRAME_RARITY[value] ?? humanizeCode(value);
}

export function giftRarityLabel(value?: string | null): string {
  if (!value) return '—';
  return GIFT_RARITY[value] ?? humanizeCode(value);
}

export function starRewardTypeLabel(value?: string | null): string {
  if (!value) return '—';
  return STAR_REWARD_TYPE[value] ?? humanizeCode(value);
}

export function paymentProviderLabel(value?: string | null): string {
  if (!value) return '—';
  const key = value.trim().toLocaleLowerCase('tr-TR');
  return PAYMENT_PROVIDER[key] ?? humanizeCode(value);
}

export function cryptoNetworkLabel(value?: string | null): string {
  if (!value) return '—';
  return CRYPTO_NETWORK[value.trim().toLowerCase()] ?? humanizeCode(value);
}

/** Asset/ağ kodları ASCII'dir; Türkçe locale büyük harfi 'i' → 'İ' yaptığı için düz çevrilir. */
export function cryptoAssetLabel(value?: string | null): string {
  if (!value) return '—';
  return CRYPTO_ASSET[value.trim().toLowerCase()] ?? value.trim().toUpperCase();
}

/** Yönetici kartlarındaki seçenek listeleri; sıralama sunucu varsayılanıyla aynı. */
export const CRYPTO_ASSET_OPTIONS = [
  { value: 'usdt', label: CRYPTO_ASSET.usdt },
  { value: 'usdc', label: CRYPTO_ASSET.usdc },
];

export const CRYPTO_NETWORK_OPTIONS = [
  { value: 'tron', label: CRYPTO_NETWORK.tron },
  { value: 'ethereum', label: CRYPTO_NETWORK.ethereum },
  { value: 'polygon', label: CRYPTO_NETWORK.polygon },
];

/** Mağaza incelemesi acil kapısı: 'ios' / 'android' derlemelerinden kayıt engelleme. */
export const CRYPTO_PLATFORM_OPTIONS = [
  { value: 'ios', label: 'iOS derlemesi' },
  { value: 'android', label: 'Android derlemesi' },
];

export function packageLabel(code?: string | null, name?: string | null): string {
  if (name && name.trim()) return name;
  if (!code) return '—';
  return COIN_PACKAGE[code] ?? humanizeCode(code);
}

export function coinKindLabel(value?: string | null): string {
  if (!value) return '—';
  return COIN_KIND[value] ?? humanizeCode(value);
}

export function coinStatusLabel(value?: string | null): string {
  if (!value) return '—';
  return COIN_STATUS[value] ?? humanizeCode(value);
}

export function languageLabel(value?: string | null): string {
  if (!value) return '—';
  if (!languageNames) return value.toLocaleUpperCase('tr-TR');
  try {
    const label = languageNames.of(value);
    if (!label || label.toLocaleLowerCase('tr-TR') === value.toLocaleLowerCase('tr-TR')) {
      return 'Bilinmiyor';
    }
    return label;
  } catch {
    return humanizeCode(value);
  }
}

export function countryLabel(value?: string | null): string {
  if (!value) return '—';
  if (!regionNames) return value.toLocaleUpperCase('tr-TR');
  try {
    return regionNames.of(value.toLocaleUpperCase('en-US')) ?? humanizeCode(value);
  } catch {
    return humanizeCode(value);
  }
}

/* Sigo yayıncıları (20270230400000) — başvuru ve makbuz durumları. */
const PUBLISHER_STATUS: Record<string, Meta> = {
  draft: { label: 'Taslak', tone: 'gray' },
  submitted: { label: 'Gönderildi', tone: 'amber' },
  under_review: { label: 'İnceleniyor', tone: 'blue' },
  approved: { label: 'Yayıncı', tone: 'green' },
  rejected: { label: 'Reddedildi', tone: 'red' },
  withdrawn: { label: 'Geri çekildi', tone: 'slate' },
};

const PUBLISHER_PAYOUT_STATUS: Record<string, Meta> = {
  sent: { label: 'Gönderildi', tone: 'amber' },
  acknowledged: { label: 'Onaylandı', tone: 'green' },
  disputed: { label: 'İtirazlı', tone: 'red' },
  resolved: { label: 'Sonuçlandı', tone: 'slate' },
};

export const accountStatus = (v?: string | null) => meta(ACCOUNT_STATUS, v);
export const ageStatus = (v?: string | null) => meta(AGE_STATUS, v);
export const kycStatus = (v?: string | null) => meta(KYC_STATUS, v);
export const callStatus = (v?: string | null) => meta(CALL_STATUS, v);
export const paymentStatus = (v?: string | null) => meta(PAYMENT_STATUS, v);
export const withdrawalStatus = (v?: string | null) => meta(WITHDRAWAL_STATUS, v);
export const reportStatus = (v?: string | null) => meta(REPORT_STATUS, v);
export const reportReason = (v?: string | null) => meta(REPORT_REASON, v);
export const ticketStatus = (v?: string | null) => meta(TICKET_STATUS, v);
export const ticketCategory = (v?: string | null) => meta(TICKET_CATEGORY, v);
export const earningsStatus = (v?: string | null) => meta(EARNINGS_STATUS, v);
export const commissionStatus = (v?: string | null) => meta(COMMISSION_STATUS, v);
export const coinEntry = (v?: string | null) => meta(COIN_ENTRY, v);
export const earningsEntry = (v?: string | null) => meta(EARNINGS_ENTRY, v);
export const pushStatus = (v?: string | null) => meta(PUSH_STATUS, v);
export const documentKind = (v?: string | null) => meta(DOCUMENT_KIND, v);

export function callEndReason(value?: string | null): string {
  if (!value) return '—';
  return CALL_END_REASON[value] ?? humanizeCode(value);
}

export function genderLabel(value?: string | null): string {
  if (!value) return '—';
  return GENDER[value] ?? humanizeCode(value);
}

export const ACCOUNT_STATUS_OPTIONS = Object.entries(ACCOUNT_STATUS).map(([value, m]) => ({
  value,
  label: m.label,
}));
export const AGE_STATUS_OPTIONS = Object.entries(AGE_STATUS).map(([value, m]) => ({
  value,
  label: m.label,
}));
export const KYC_STATUS_OPTIONS = Object.entries(KYC_STATUS).map(([value, m]) => ({
  value,
  label: m.label,
}));
export const CALL_STATUS_OPTIONS = Object.entries(CALL_STATUS).map(([value, m]) => ({
  value,
  label: m.label,
}));
export const PAYMENT_STATUS_OPTIONS = Object.entries(PAYMENT_STATUS).map(([value, m]) => ({
  value,
  label: m.label,
}));
export const WITHDRAWAL_STATUS_OPTIONS = Object.entries(WITHDRAWAL_STATUS).map(([value, m]) => ({
  value,
  label: m.label,
}));
export const REPORT_STATUS_OPTIONS = Object.entries(REPORT_STATUS).map(([value, m]) => ({
  value,
  label: m.label,
}));
export const REPORT_REASON_OPTIONS = Object.entries(REPORT_REASON).map(([value, m]) => ({
  value,
  label: m.label,
}));
export const TICKET_STATUS_OPTIONS = Object.entries(TICKET_STATUS).map(([value, m]) => ({
  value,
  label: m.label,
}));
export const TICKET_CATEGORY_OPTIONS = Object.entries(TICKET_CATEGORY).map(([value, m]) => ({
  value,
  label: m.label,
}));
export const EARNINGS_STATUS_OPTIONS = Object.entries(EARNINGS_STATUS).map(([value, m]) => ({
  value,
  label: m.label,
}));
export const COIN_ENTRY_OPTIONS = Object.entries(COIN_ENTRY).map(([value, m]) => ({
  value,
  label: m.label,
}));
export const publisherStatus = (v?: string | null) => meta(PUBLISHER_STATUS, v);
export const publisherPayoutStatus = (v?: string | null) => meta(PUBLISHER_PAYOUT_STATUS, v);
export const PUBLISHER_STATUS_OPTIONS = Object.entries(PUBLISHER_STATUS).map(
  ([value, m]) => ({ value, label: m.label }),
);
export const PUBLISHER_PAYOUT_STATUS_OPTIONS = Object.entries(PUBLISHER_PAYOUT_STATUS).map(
  ([value, m]) => ({ value, label: m.label }),
);
