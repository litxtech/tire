export type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

interface Meta {
  label: string;
  tone: Tone;
}

function meta(map: Record<string, Meta>, value: string | null | undefined): Meta {
  if (!value) return { label: '—', tone: 'neutral' };
  return map[value] ?? { label: value, tone: 'neutral' };
}

const ACCOUNT_STATUS: Record<string, Meta> = {
  active: { label: 'Aktif', tone: 'success' },
  restricted: { label: 'Kısıtlı', tone: 'warning' },
  suspended: { label: 'Askıda', tone: 'danger' },
  closed: { label: 'Kapatıldı', tone: 'neutral' },
};

const AGE_STATUS: Record<string, Meta> = {
  declared: { label: 'Beyan edildi', tone: 'neutral' },
  pending: { label: 'İnceleniyor', tone: 'warning' },
  verified: { label: 'Doğrulandı', tone: 'success' },
  failed: { label: 'Başarısız', tone: 'danger' },
  restricted: { label: 'Kısıtlı', tone: 'danger' },
};

const KYC_STATUS: Record<string, Meta> = {
  required: { label: 'Gerekli', tone: 'neutral' },
  pending: { label: 'Bekliyor', tone: 'warning' },
  verified: { label: 'Doğrulandı', tone: 'success' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
  resubmission_required: { label: 'Yeniden gönderim', tone: 'warning' },
};

const CALL_STATUS: Record<string, Meta> = {
  ringing: { label: 'Çalıyor', tone: 'accent' },
  accepted: { label: 'Kabul edildi', tone: 'accent' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
  cancelled: { label: 'İptal', tone: 'neutral' },
  timeout: { label: 'Zaman aşımı', tone: 'neutral' },
  ended: { label: 'Tamamlandı', tone: 'success' },
  failed: { label: 'Başarısız', tone: 'danger' },
};

const RECORDING_STATUS: Record<string, Meta> = {
  starting: { label: 'Başlıyor', tone: 'accent' },
  recording: { label: 'Kaydediliyor', tone: 'danger' },
  processing: { label: 'İşleniyor', tone: 'warning' },
  ready: { label: 'Hazır', tone: 'success' },
  failed: { label: 'Başarısız', tone: 'danger' },
};

const PAYMENT_STATUS: Record<string, Meta> = {
  pending: { label: 'Bekliyor', tone: 'warning' },
  requires_action: { label: 'İşlem gerekli', tone: 'warning' },
  paid: { label: 'Ödendi', tone: 'success' },
  failed: { label: 'Başarısız', tone: 'danger' },
  cancelled: { label: 'İptal', tone: 'neutral' },
  refunded: { label: 'İade', tone: 'accent' },
};

const WITHDRAWAL_STATUS: Record<string, Meta> = {
  pending: { label: 'Bekliyor', tone: 'warning' },
  under_review: { label: 'İnceleniyor', tone: 'warning' },
  approved: { label: 'Onaylandı', tone: 'accent' },
  processing: { label: 'İşleniyor', tone: 'accent' },
  completed: { label: 'Ödendi', tone: 'success' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
  failed: { label: 'Başarısız', tone: 'danger' },
  cancelled: { label: 'İptal', tone: 'neutral' },
};

/** Destek talepleri (support_tickets.status / category). */
const TICKET_STATUS: Record<string, Meta> = {
  open: { label: 'Yeni', tone: 'warning' },
  in_progress: { label: 'İşlemde', tone: 'accent' },
  waiting_user: { label: 'Kullanıcı bekleniyor', tone: 'neutral' },
  resolved: { label: 'Çözüldü', tone: 'success' },
  closed: { label: 'Kapandı', tone: 'neutral' },
};

const TICKET_CATEGORY: Record<string, Meta> = {
  account: { label: 'Hesap', tone: 'accent' },
  payment: { label: 'Ödeme', tone: 'accent' },
  withdrawal: { label: 'Çekim', tone: 'accent' },
  kyc: { label: 'Kimlik doğrulama', tone: 'warning' },
  technical: { label: 'Teknik', tone: 'neutral' },
  abuse: { label: 'Kötüye kullanım', tone: 'danger' },
  other: { label: 'Diğer', tone: 'neutral' },
};

const REPORT_STATUS: Record<string, Meta> = {
  open: { label: 'Yeni', tone: 'warning' },
  reviewing: { label: 'İnceleniyor', tone: 'accent' },
  resolved: { label: 'Sonuçlandı', tone: 'success' },
  dismissed: { label: 'Reddedildi', tone: 'neutral' },
  closed: { label: 'Kapandı', tone: 'neutral' },
};

const REPORT_REASON: Record<string, Meta> = {
  harassment: { label: 'Taciz', tone: 'danger' },
  fake_account: { label: 'Sahte hesap', tone: 'warning' },
  minor_suspicion: { label: 'Yaş şüphesi', tone: 'danger' },
  inappropriate_behavior: { label: 'Uygunsuz davranış', tone: 'warning' },
  fraud: { label: 'Dolandırıcılık', tone: 'danger' },
  child_safety: { label: 'Çocuk güvenliği', tone: 'danger' },
  spam: { label: 'Spam / reklam', tone: 'neutral' },
  other: { label: 'Diğer', tone: 'neutral' },
};

const COIN_ENTRY: Record<string, Meta> = {
  purchase: { label: 'Satın alma', tone: 'success' },
  bonus: { label: 'Bonus', tone: 'accent' },
  call_spend: { label: 'Görüşme harcaması', tone: 'accent' },
  call_voice_spend: { label: 'Mikrofon açma', tone: 'accent' },
  message_unlock_spend: { label: 'Sohbet açma', tone: 'accent' },
  refund: { label: 'İade', tone: 'warning' },
  admin_adjustment: { label: 'Yönetici düzeltmesi', tone: 'danger' },
  welcome_bonus: { label: 'Hoş geldin hediyesi', tone: 'success' },
  avatar_bonus: { label: 'Profil fotoğrafı ödülü', tone: 'success' },
};

const FEED_POST_STATUS: Record<string, Meta> = {
  visible: { label: 'Yayında', tone: 'success' },
  under_review: { label: 'İncelemede', tone: 'warning' },
  removed: { label: 'Gizlendi', tone: 'danger' },
  feed_hidden: { label: 'Akışta gizli', tone: 'warning' },
  deleted: { label: 'Silindi', tone: 'neutral' },
};

const STORY_STATUS: Record<string, Meta> = {
  visible: { label: 'Yayında', tone: 'success' },
  under_review: { label: 'İncelemede', tone: 'warning' },
  removed: { label: 'Kaldırıldı', tone: 'danger' },
  expired: { label: 'Süresi doldu', tone: 'neutral' },
  deleted: { label: 'Silindi', tone: 'neutral' },
  draft: { label: 'Taslak', tone: 'neutral' },
};

const FRIENDSHIP_STATUS: Record<string, Meta> = {
  pending: { label: 'Bekliyor', tone: 'warning' },
  accepted: { label: 'Arkadaş', tone: 'success' },
  declined: { label: 'Reddedildi', tone: 'neutral' },
  cancelled: { label: 'İptal', tone: 'neutral' },
  removed: { label: 'Kaldırıldı', tone: 'danger' },
};

const TASK_TYPE: Record<string, Meta> = {
  daily: { label: 'Günlük', tone: 'accent' },
  weekly: { label: 'Haftalık', tone: 'success' },
  special: { label: 'Özel', tone: 'warning' },
};

const ROLE: Record<string, Meta> = {
  super_admin: { label: 'Süper yönetici', tone: 'danger' },
  admin: { label: 'Yönetici', tone: 'accent' },
  finance: { label: 'Finans', tone: 'success' },
  moderator: { label: 'Moderatör', tone: 'warning' },
  support: { label: 'Destek', tone: 'neutral' },
};

const PUBLISHER_STATUS: Record<string, Meta> = {
  draft: { label: 'Taslak', tone: 'neutral' },
  submitted: { label: 'Gönderildi', tone: 'warning' },
  under_review: { label: 'İnceleniyor', tone: 'accent' },
  approved: { label: 'Yayıncı', tone: 'success' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
  withdrawn: { label: 'Geri çekildi', tone: 'neutral' },
};

const PUBLISHER_PAYOUT_STATUS: Record<string, Meta> = {
  sent: { label: 'Gönderildi', tone: 'warning' },
  acknowledged: { label: 'Onaylandı', tone: 'success' },
  disputed: { label: 'İtirazlı', tone: 'danger' },
  resolved: { label: 'Sonuçlandı', tone: 'neutral' },
};

const CRYPTO_NETWORK: Record<string, string> = {
  tron: 'TRON (TRC-20)',
  ethereum: 'Ethereum (ERC-20)',
  polygon: 'Polygon',
};

const CRYPTO_ASSET: Record<string, string> = {
  usdt: 'USDT',
  usdc: 'USDC',
};

export const accountStatus = (value?: string | null) => meta(ACCOUNT_STATUS, value);
export const ageStatus = (value?: string | null) => meta(AGE_STATUS, value);
export const kycStatus = (value?: string | null) => meta(KYC_STATUS, value);
export const callStatus = (value?: string | null) => meta(CALL_STATUS, value);
export const recordingStatus = (value?: string | null): Meta => {
  if (!value) return { label: 'Kayıt yok', tone: 'neutral' };
  return meta(RECORDING_STATUS, value);
};
export const paymentStatus = (value?: string | null) => meta(PAYMENT_STATUS, value);
export const withdrawalStatus = (value?: string | null) => meta(WITHDRAWAL_STATUS, value);
export const reportStatus = (value?: string | null) => meta(REPORT_STATUS, value);
export const ticketStatus = (value?: string | null) => meta(TICKET_STATUS, value);
export const ticketCategory = (value?: string | null) => meta(TICKET_CATEGORY, value);
export const reportReason = (value?: string | null) => meta(REPORT_REASON, value);
export const coinEntry = (value?: string | null) => meta(COIN_ENTRY, value);
export const feedPostStatus = (value?: string | null) => meta(FEED_POST_STATUS, value);
export const storyStatus = (value?: string | null) => meta(STORY_STATUS, value);
export const friendshipStatus = (value?: string | null) => meta(FRIENDSHIP_STATUS, value);
export const taskType = (value?: string | null) => meta(TASK_TYPE, value);
export const adminRole = (value?: string | null) => meta(ROLE, value);

export const publisherStatus = (value?: string | null) => meta(PUBLISHER_STATUS, value);
export const publisherPayoutStatus = (value?: string | null) =>
  meta(PUBLISHER_PAYOUT_STATUS, value);

export function cryptoAssetLabel(value?: string | null): string {
  if (!value) return '—';
  return CRYPTO_ASSET[value] ?? value.toUpperCase();
}

export function cryptoNetworkLabel(value?: string | null): string {
  if (!value) return '—';
  return CRYPTO_NETWORK[value] ?? value;
}

export function optionsOf(map: Record<string, Meta>): Array<{ value: string; label: string }> {
  return Object.entries(map).map(([value, entry]) => ({ value, label: entry.label }));
}

export const ACCOUNT_STATUS_OPTIONS = optionsOf(ACCOUNT_STATUS);
export const CALL_STATUS_OPTIONS = optionsOf(CALL_STATUS);
export const PAYMENT_STATUS_OPTIONS = optionsOf(PAYMENT_STATUS);
export const WITHDRAWAL_STATUS_OPTIONS = optionsOf(WITHDRAWAL_STATUS);
export const REPORT_STATUS_OPTIONS = optionsOf(REPORT_STATUS);
export const TICKET_STATUS_OPTIONS = optionsOf(TICKET_STATUS);
export const TICKET_CATEGORY_OPTIONS = optionsOf(TICKET_CATEGORY);
export const REPORT_REASON_OPTIONS = optionsOf(REPORT_REASON);
export const COIN_ENTRY_OPTIONS = optionsOf(COIN_ENTRY);
export const FEED_POST_STATUS_OPTIONS = optionsOf(FEED_POST_STATUS);
// Hikâyelerde 'expired' ayrı bir filtre seçeneğidir (süre dolmuş ama hâlâ
// 'visible' satırlar); RPC bu değeri durum kümesinden ayrı çözer.
export const STORY_STATUS_OPTIONS = [
  ...optionsOf(STORY_STATUS).filter((option) => option.value !== 'draft'),
];
export const FRIENDSHIP_STATUS_OPTIONS = optionsOf(FRIENDSHIP_STATUS);
export const TASK_TYPE_OPTIONS = optionsOf(TASK_TYPE);
export const PUBLISHER_STATUS_OPTIONS = optionsOf(PUBLISHER_STATUS);
export const PUBLISHER_PAYOUT_STATUS_OPTIONS = optionsOf(PUBLISHER_PAYOUT_STATUS);

export const ADMIN_ROLES = ['super_admin', 'admin', 'finance', 'moderator', 'support'] as const;

export type { Meta as AdminMeta };
