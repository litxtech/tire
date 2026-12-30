import type { Tone } from '../labels';

export interface StatusMeta {
  label: string;
  tone: Tone;
}

export function statusMeta(map: Record<string, StatusMeta>, value: string | null | undefined): StatusMeta {
  if (!value) return { label: '—', tone: 'neutral' };
  return map[value] ?? { label: value, tone: 'neutral' };
}

export const APP_STATUS: Record<string, StatusMeta> = {
  draft: { label: 'Taslak', tone: 'neutral' },
  submitted: { label: 'Gönderildi', tone: 'warning' },
  under_review: { label: 'İnceleniyor', tone: 'accent' },
  approved: { label: 'Onaylandı', tone: 'success' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
  withdrawn: { label: 'Geri çekildi', tone: 'neutral' },
};

export const AGENCY_STATUS: Record<string, StatusMeta> = {
  pending: { label: 'Bekliyor', tone: 'warning' },
  under_review: { label: 'İnceleniyor', tone: 'warning' },
  active: { label: 'Aktif', tone: 'success' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
  suspended: { label: 'Askıda', tone: 'danger' },
  terminated: { label: 'Sonlandırıldı', tone: 'neutral' },
};

export const VERIFICATION: Record<string, StatusMeta> = {
  unverified: { label: 'Doğrulanmadı', tone: 'neutral' },
  pending: { label: 'Bekliyor', tone: 'warning' },
  verified: { label: 'Doğrulandı', tone: 'success' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
  expired: { label: 'Süresi doldu', tone: 'neutral' },
};

export const PLAN_STATUS: Record<string, StatusMeta> = {
  draft: { label: 'Taslak', tone: 'neutral' },
  approved: { label: 'Onaylandı', tone: 'accent' },
  active: { label: 'Aktif', tone: 'success' },
  archived: { label: 'Arşiv', tone: 'neutral' },
};

export const LEDGER_STATUS: Record<string, StatusMeta> = {
  pending: { label: 'Bekliyor', tone: 'warning' },
  approved: { label: 'Onaylandı', tone: 'accent' },
  available: { label: 'Kullanılabilir', tone: 'success' },
  on_hold: { label: 'Beklemede', tone: 'warning' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
  reversed: { label: 'Ters kayıt', tone: 'accent' },
};

export const PAYOUT_STATUS: Record<string, StatusMeta> = {
  requested: { label: 'Talep edildi', tone: 'warning' },
  under_review: { label: 'İnceleniyor', tone: 'accent' },
  approved: { label: 'Onaylandı', tone: 'accent' },
  processing: { label: 'İşleniyor', tone: 'accent' },
  paid: { label: 'Ödendi', tone: 'success' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
  failed: { label: 'Başarısız', tone: 'danger' },
  cancelled: { label: 'İptal', tone: 'neutral' },
};

export const PROFILE_STATUS: Record<string, StatusMeta> = {
  pending: { label: 'Bekliyor', tone: 'warning' },
  verified: { label: 'Doğrulandı', tone: 'success' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
  expired: { label: 'Süresi doldu', tone: 'neutral' },
};

export const FRAUD_STATUS: Record<string, StatusMeta> = {
  clear: { label: 'Temiz', tone: 'success' },
  review: { label: 'İncelemede', tone: 'warning' },
  confirmed: { label: 'Doğrulandı', tone: 'danger' },
  dismissed: { label: 'Kapatıldı', tone: 'neutral' },
};

export const PLAN_TYPE: Record<string, string> = {
  acquisition: 'Kullanıcı kazanımı',
  creator_revenue: 'Üretici geliri',
  representative: 'Temsilci',
  performance_bonus: 'Performans bonusu',
  campaign: 'Kampanya',
};

export const CALC_METHOD: Record<string, string> = {
  percentage: 'Yüzde',
  fixed_amount: 'Sabit tutar',
  tiered: 'Kademeli',
  hybrid: 'Hibrit',
};

export const REVENUE_BASIS: Record<string, string> = {
  gross: 'Brüt',
  net_after_refunds: 'İadeler sonrası net',
  net_after_processing: 'İşlem ücreti sonrası net',
  net_after_platform: 'Platform payı sonrası net',
};

export const AGENCY_ROLE: Record<string, string> = {
  owner: 'Sahip',
  admin: 'Yönetici',
  manager: 'Müdür',
  representative: 'Temsilci',
  finance: 'Finans',
  viewer: 'İzleyici',
};

export const MEMBER_STATUS: Record<string, StatusMeta> = {
  active: { label: 'Aktif', tone: 'success' },
  invited: { label: 'Davetli', tone: 'warning' },
  suspended: { label: 'Askıda', tone: 'danger' },
  removed: { label: 'Çıkarıldı', tone: 'neutral' },
};

export const COMMISSION_TYPE: Record<string, string> = {
  acquisition: 'Kullanıcı kazanımı',
  creator_revenue: 'Üretici geliri',
  representative: 'Temsilci',
  performance_bonus: 'Performans bonusu',
  campaign: 'Kampanya',
  adjustment: 'Düzeltme',
};
