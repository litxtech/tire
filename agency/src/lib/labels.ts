import type { AgencyRole, ContactCategory, ContactStatus } from './types';

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

export interface AgencyCapabilities {
  viewDashboard: boolean;
  viewTeam: boolean;
  viewCodes: boolean;
  viewCampaigns: boolean;
  manageTeam: boolean;
  manageCreators: boolean;
  manageCodes: boolean;
  viewFinance: boolean;
  managePayouts: boolean;
  manageSettings: boolean;
  viewAgreements: boolean;
  viewSettings: boolean;
}

/**
 * İstemci tarafındaki rol yetenekleri yalnızca gezinme ve düğme görünürlüğü
 * içindir. Asıl yetki her RPC'de `agency_require_member` ile sunucuda
 * doğrulanır; buradaki değerler sunucudaki rol eşlemeleriyle birebir aynıdır
 * (mobil `app/src/features/agency/labels.ts` ile aynı matris).
 */
export function capabilitiesFor(role: AgencyRole | null | undefined): AgencyCapabilities {
  const admin = role === 'owner' || role === 'admin';
  const manager = admin || role === 'manager';
  const finance = admin || role === 'finance';
  const viewer = Boolean(role) && role !== 'representative';
  return {
    viewDashboard: viewer,
    viewTeam: viewer,
    viewCodes: Boolean(role),
    viewCampaigns: Boolean(role),
    manageTeam: admin,
    manageCreators: manager,
    manageCodes: manager,
    viewFinance: finance || role === 'viewer',
    managePayouts: finance,
    manageSettings: admin,
    viewAgreements: Boolean(role),
    viewSettings: admin || role === 'viewer',
  };
}

export const ROLE_LABELS: Record<string, string> = {
  owner: 'Kurucu',
  admin: 'Yönetici',
  manager: 'Müdür',
  representative: 'Temsilci',
  finance: 'Finans',
  viewer: 'İzleyici',
};

export const ASSIGNABLE_ROLES: AgencyRole[] = ['admin', 'manager', 'representative', 'finance', 'viewer'];

export const APPLICATION_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  draft: { label: 'Taslak', tone: 'neutral' },
  submitted: { label: 'Gönderildi', tone: 'accent' },
  under_review: { label: 'İnceleniyor', tone: 'warning' },
  approved: { label: 'Onaylandı', tone: 'success' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
  withdrawn: { label: 'Geri çekildi', tone: 'neutral' },
};

export const AGENCY_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  draft: { label: 'Taslak', tone: 'neutral' },
  pending: { label: 'Onay bekliyor', tone: 'warning' },
  active: { label: 'Aktif', tone: 'success' },
  suspended: { label: 'Askıya alındı', tone: 'warning' },
  terminated: { label: 'Sonlandırıldı', tone: 'danger' },
};

export const VERIFICATION_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  unverified: { label: 'Doğrulanmadı', tone: 'neutral' },
  pending: { label: 'Doğrulama bekliyor', tone: 'warning' },
  verified: { label: 'Doğrulandı', tone: 'success' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
  expired: { label: 'Doğrulama süresi doldu', tone: 'danger' },
};

export const MEMBER_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  invited: { label: 'Davet edildi', tone: 'warning' },
  active: { label: 'Aktif', tone: 'success' },
  suspended: { label: 'Askıya alındı', tone: 'warning' },
  removed: { label: 'Kaldırıldı', tone: 'neutral' },
};

export const CREATOR_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  invited: { label: 'Davet edildi', tone: 'warning' },
  pending_acceptance: { label: 'Kabul bekliyor', tone: 'warning' },
  active: { label: 'Aktif', tone: 'success' },
  paused: { label: 'Duraklatıldı', tone: 'warning' },
  terminated: { label: 'Sonlandırıldı', tone: 'danger' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
};

/** Ajansa katılma başvurusunun durumu (agency_join_requests.status). */
export const JOIN_REQUEST_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Bekliyor', tone: 'warning' },
  approved: { label: 'Onaylandı', tone: 'success' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
  cancelled: { label: 'Geri çekildi', tone: 'neutral' },
};

/** Sunucunun potansiyel göstergesi (agency_person_stats.potential_grade). */
export const POTENTIAL_GRADE: Record<string, { label: string; tone: BadgeTone }> = {
  good: { label: 'İyi potansiyel', tone: 'success' },
  normal: { label: 'Normal potansiyel', tone: 'warning' },
  bad: { label: 'Düşük potansiyel', tone: 'neutral' },
};

export const CONTRACT_STATUS: Record<string, string> = {
  pending: 'Sözleşme bekliyor',
  active: 'Sözleşme aktif',
  ended: 'Sona erdi',
  terminated: 'Feshedildi',
};

export const CODE_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  active: { label: 'Aktif', tone: 'success' },
  paused: { label: 'Duraklatıldı', tone: 'warning' },
  expired: { label: 'Süresi doldu', tone: 'neutral' },
};

export const CAMPAIGN_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  draft: { label: 'Taslak', tone: 'neutral' },
  active: { label: 'Aktif', tone: 'success' },
  paused: { label: 'Duraklatıldı', tone: 'warning' },
  ended: { label: 'Sonlandı', tone: 'neutral' },
};

export const LEDGER_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Beklemede', tone: 'warning' },
  approved: { label: 'Onaylandı', tone: 'accent' },
  available: { label: 'Kullanılabilir', tone: 'success' },
  on_hold: { label: 'Bekletmede', tone: 'warning' },
  paid: { label: 'Ödendi', tone: 'success' },
  reversed: { label: 'Geri alındı', tone: 'danger' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
};

export const WALLET_TX_LABELS: Record<string, string> = {
  commission_pending: 'Komisyon (beklemede)',
  commission_available: 'Komisyon (kullanılabilir)',
  commission_hold: 'Komisyon (bekletmede)',
  commission_reversed: 'Komisyon geri alındı',
  payout_reserved: 'Ödeme rezerve edildi',
  payout_released: 'Ödeme rezervi serbest bırakıldı',
  payout_paid: 'Ödeme yapıldı',
  adjustment: 'Düzeltme',
};

export const PAYOUT_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  requested: { label: 'Talep edildi', tone: 'warning' },
  under_review: { label: 'İnceleniyor', tone: 'warning' },
  approved: { label: 'Onaylandı', tone: 'accent' },
  processing: { label: 'İşleniyor', tone: 'accent' },
  paid: { label: 'Ödendi', tone: 'success' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
  failed: { label: 'Başarısız', tone: 'danger' },
  cancelled: { label: 'İptal edildi', tone: 'neutral' },
};

export const CANCELLABLE_PAYOUT_STATUSES = ['requested', 'under_review'];

export const FRAUD_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  clear: { label: 'Temiz', tone: 'success' },
  review: { label: 'İncelemede', tone: 'warning' },
  confirmed: { label: 'Sahtecilik doğrulandı', tone: 'danger' },
  dismissed: { label: 'Kapatıldı', tone: 'neutral' },
};

export const ATTRIBUTION_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  active: { label: 'Aktif', tone: 'success' },
  expired: { label: 'Süresi doldu', tone: 'neutral' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
};

export const PLAN_TYPE_LABELS: Record<string, string> = {
  acquisition: 'Kullanıcı kazanımı',
  creator_revenue: 'Üretici geliri',
  representative: 'Temsilci',
  performance_bonus: 'Performans bonusu',
  campaign: 'Kampanya',
};

export const CALC_METHOD_LABELS: Record<string, string> = {
  percentage: 'Yüzde',
  fixed_amount: 'Sabit tutar',
  tiered: 'Kademeli',
  hybrid: 'Hibrit',
};

export const BUSINESS_TYPE_LABELS: Record<string, string> = {
  individual: 'Bireysel',
  business: 'Şirket',
  network: 'Ağ',
  media: 'Medya',
};

export const PAYOUT_METHOD_LABELS: Record<string, string> = {
  bank_transfer: 'Banka havalesi',
  iban: 'IBAN',
  local_transfer: 'Yerel transfer',
  mobile_money: 'Mobil ödeme',
  paypal: 'PayPal',
  wise: 'Wise',
  payoneer: 'Payoneer',
  usdc: 'USDC',
  usdt: 'USDT',
  crypto: 'Kripto ödeme adresi',
  manual: 'Manuel doğrulama',
};

/** Banka hesabı formunda sunulan yöntemler (sunucu sözlüğüyle birebir). */
export const BANK_PAYOUT_METHODS = [
  'bank_transfer',
  'iban',
  'local_transfer',
  'mobile_money',
  'paypal',
  'wise',
  'payoneer',
  'usdc',
  'manual',
];

/**
 * Kripto varış yöntemleri (20270228860000_crypto_payout_rail.sql).
 * Yeni kayıtlarda gönderilecek kanonik değer 'crypto'dur; stablecoin
 * destination_details.asset ile taşınır. Kazanç USD'de kalır — kripto
 * yalnızca bir varış adresidir, para birimi veya bakiye değildir.
 */
export const CRYPTO_PAYOUT_METHOD = 'crypto';

export const CRYPTO_PAYOUT_METHODS = ['usdc', 'usdt', 'crypto'];

/** Sunucu allowlist'i ile birebir: tron | ethereum | polygon. */
export const CRYPTO_NETWORK_LABELS: Record<string, string> = {
  tron: 'TRON (TRC-20)',
  ethereum: 'Ethereum (ERC-20)',
  polygon: 'Polygon',
};

export const CRYPTO_NETWORKS = ['tron', 'ethereum', 'polygon'];

export const CRYPTO_ASSET_LABELS: Record<string, string> = {
  usdt: 'USDT',
  usdc: 'USDC',
};

export const CRYPTO_ASSETS = ['usdt', 'usdc'];

export const NOTIFICATION_KIND_LABELS: Record<string, string> = {
  team_invitation: 'Ekip daveti',
  team_invitation_accepted: 'Ekip daveti kabul edildi',
  team_membership_updated: 'Ekip üyeliği güncellendi',
  creator_invitation: 'İçerik üreticisi daveti',
  creator_membership_updated: 'İçerik üreticisi üyeliği güncellendi',
  referral_joined: 'Ajans kodun kullanıldı',
  commission_pending: 'Komisyon beklemede',
  commission_available: 'Komisyon kullanılabilir',
  commission_on_hold: 'Komisyon bekletmede',
  commission_reversed: 'Komisyon geri alındı',
  agency_status_changed: 'Ajans durumu güncellendi',
  agency_verification_changed: 'Ajans doğrulaması tamamlandı',
  application_info_requested: 'Başvuru için bilgi istendi',
  agency_announcement: 'Ajans duyurusu',
  payout_requested: 'Ödeme talebi',
  payout_profile_review: 'Ödeme hesabı incelemede',
  payout_profile_pending: 'Ödeme hesabı inceleniyor',
  payout_profile_verified: 'Ödeme hesabı doğrulandı',
  payout_profile_rejected: 'Ödeme hesabı reddedildi',
  payout_profile_expired: 'Ödeme hesabı süresi doldu',
  payout_approved: 'Ödeme onaylandı',
  payout_processing: 'Ödeme işleniyor',
  payout_paid: 'Ödeme yapıldı',
  payout_rejected: 'Ödeme reddedildi',
  payout_failed: 'Ödeme başarısız',
  payout_cancelled: 'Ödeme iptal edildi',
  application_submitted: 'Başvuru alındı',
  application_approved: 'Başvuru onaylandı',
  application_rejected: 'Başvuru reddedildi',
  contact_request_received: 'İletişim talebi alındı',
  contact_request_updated: 'İletişim talebi güncellendi',
  agency_contact_request: 'Yeni ajans iletişim talebi',
  join_request: 'Yeni ajans başvurusu',
  join_request_approved: 'Ajans başvurusu onaylandı',
  join_request_rejected: 'Ajans başvurusu reddedildi',
};

export const LIVE_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  LIVE: { label: 'Canlı', tone: 'danger' },
  PAUSED: { label: 'Duraklatıldı', tone: 'warning' },
  ONLINE: { label: 'Çevrimiçi', tone: 'accent' },
  OFFLINE: { label: 'Çevrimdışı', tone: 'neutral' },
  COMPLETED: { label: 'Tamamlandı', tone: 'success' },
  INCOMPLETE: { label: 'Eksik', tone: 'warning' },
  NOT_STARTED: { label: 'Başlamadı', tone: 'neutral' },
  SUSPENDED: { label: 'Askıda', tone: 'danger' },
};

export const LIVE_GOAL_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  COMPLETED: { label: 'Hedef tamam', tone: 'success' },
  IN_PROGRESS: { label: 'Devam ediyor', tone: 'warning' },
  NOT_STARTED: { label: 'Başlamadı', tone: 'neutral' },
};

export const LIVE_SOURCE_LABELS: Record<string, string> = {
  call_earning: 'Arama kazancı',
  adjustment: 'Düzeltme',
  reversal: 'Ters kayıt',
  other: 'Diğer',
};

export const VERIFICATION_BODY: Record<string, string> = {
  unverified: 'Talebi gönderdiğiniz anda ajansınız doğrulanır. Belge, kimlik veya banka onayı istenmez.',
  pending: 'Talebi gönderdiğiniz anda ajansınız doğrulanır ve rozet profilinizde görünür. Yönetici kararı beklenmez.',
  verified: 'Ajansınız doğrulandı. Rozet yayında; komisyon ve ödemeler açık.',
  rejected: 'Doğrulama reddedildi. Destek ile iletişime geçip yeniden talep gönderebilirsiniz.',
  expired: 'Doğrulamanın süresi doldu. Yeni bir talep göndererek tekrar doğrulanabilirsiniz.',
};

export const PROFILE_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  pending: { label: 'İnceleme bekliyor', tone: 'warning' },
  verified: { label: 'Doğrulandı', tone: 'success' },
  rejected: { label: 'Reddedildi', tone: 'danger' },
  expired: { label: 'Süresi doldu', tone: 'danger' },
  inactive: { label: 'Pasif', tone: 'neutral' },
};

export const CONTACT_CATEGORY_LABELS: Record<ContactCategory, string> = {
  general: 'Genel',
  bank: 'Banka bilgileri',
  payout: 'Ödeme',
  verification: 'Doğrulama',
  technical: 'Teknik destek',
};

export const CONTACT_CATEGORIES: ContactCategory[] = ['general', 'bank', 'payout', 'verification', 'technical'];

export const CONTACT_STATUS: Record<ContactStatus, { label: string; tone: BadgeTone }> = {
  new: { label: 'Yeni', tone: 'accent' },
  in_progress: { label: 'İnceleniyor', tone: 'warning' },
  resolved: { label: 'Çözüldü', tone: 'success' },
  closed: { label: 'Kapatıldı', tone: 'neutral' },
};

export function lookup<T>(map: Record<string, T>, key: string | null | undefined, fallback: T): T {
  if (!key) return fallback;
  return map[key] ?? fallback;
}
