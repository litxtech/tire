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
  refunded: { label: 'İade', tone: 'violet' },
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
  refund: { label: 'İade', tone: 'amber' },
  admin_adjustment: { label: 'Yönetici düzeltmesi', tone: 'red' },
};

const DOCUMENT_KIND: Record<string, Meta> = {
  id_front: { label: 'Kimlik ön yüz', tone: 'gray' },
  id_back: { label: 'Kimlik arka yüz', tone: 'gray' },
  selfie: { label: 'Selfie', tone: 'gray' },
  address_proof: { label: 'Adres kanıtı', tone: 'gray' },
  other: { label: 'Diğer', tone: 'gray' },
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
export const coinEntry = (v?: string | null) => meta(COIN_ENTRY, v);
export const documentKind = (v?: string | null) => meta(DOCUMENT_KIND, v);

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
