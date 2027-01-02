import { fmtDateTime, fmtNumber, fmtPercentBps } from './format';
import { adminRole } from './labels';

/**
 * Denetim kayıtlarındaki teknik kodları yöneticinin okuyabileceği
 * Türkçe etiketlere çevirir. Yeni bir RPC işlem kodu eklendiğinde
 * yalnızca bu dosyadaki sözlük güncellenir.
 */

const ACTION_LABELS: Record<string, string> = {
  admin_member_upserted: 'Yönetici yetkisi kaydedildi',
  admin_member_deactivated: 'Yönetici yetkisi kaldırıldı',
  app_launch_updated: 'Uygulama açılış ekranı güncellendi',
  app_update_gate_updated: 'Uygulama güncelleme kapısı değişti',
  // Uygulama duyuruları — her yazma RPC'si kendi işlem kodunu bırakır.
  'app_announcement.create': 'Uygulama duyurusu oluşturuldu',
  'app_announcement.update': 'Uygulama duyurusu güncellendi',
  'app_announcement.status': 'Uygulama duyurusunun durumu değişti',
  'app_announcement.delete': 'Uygulama duyurusu silindi',
  'app_announcement.links': 'Uygulama duyurusu butonları kaydedildi',
  'app_announcement.media': 'Uygulama duyurusu medyası kaydedildi',
  'app_announcement.translation.save': 'Uygulama duyurusu çevirisi kaydedildi',
  'app_announcement.settings': 'Uygulama duyurusu ayarları güncellendi',
  avatar_frame_created: 'Profil çerçevesi oluşturuldu',
  avatar_frame_updated: 'Profil çerçevesi güncellendi',
  avatar_level_upserted: 'Çerçeve seviye kuralı kaydedildi',
  broadcaster_level_upserted: 'Yayıncı seviye kuralı kaydedildi',
  avatar_frame_granted: 'Kullanıcıya profil çerçevesi verildi',
  coin_package_created: 'Coin paketi oluşturuldu',
  coin_package_updated: 'Coin paketi güncellendi',
  coin_wallet_adjusted: 'Coin bakiyesi düzenlendi',
  private_photo_reviewed: 'Özel fotoğraf içeriği denetlendi',
  'private_photo.feed_hide': 'Özel fotoğraf ilanı kullanıcı listelerinden gizlendi',
  'private_photo.feed_show': 'Özel fotoğraf ilanı kullanıcı listelerinde yeniden gösterildi',
  'private_photo.delete': 'Özel fotoğraf ilanı silindi (kullanıcı erişimi kapatıldı)',
  earnings_wallet_adjusted: 'Yaratıcı kazanç bakiyesi düzenlendi',
  commission_scheduled: 'Komisyon oranı planlandı',
  country_activation_changed: 'Ülke aktiflik durumu değiştirildi',
  country_created: 'Ülke eklendi',
  country_updated: 'Ülke güncellendi',
  default_language_changed: 'Varsayılan dil değiştirildi',
  discover_country_order_updated: 'Keşfet ülke sırası güncellendi',
  discover_layout_settings_updated: 'Kişi penceresi boyutu güncellendi',
  most_loved_settings_updated: 'En Sevilenler ayarları güncellendi',
  finance_settings_updated: 'Finans ayarları güncellendi',
  'friendship.remove': 'Arkadaşlık kaldırıldı',
  kyc_created: 'KYC doğrulama kaydı oluşturuldu',
  kyc_reviewed: 'KYC incelemesi sonuçlandırıldı',
  kyc_status_changed: 'KYC doğrulama durumu değişti',
  language_updated: 'Dil bilgisi güncellendi',
  'layout.draft.save': 'Yerleşim taslağı kaydedildi',
  'layout.draft.revert': 'Yerleşim taslağı yayına geri sarıldı',
  'layout.publish': 'Yerleşim tasarımı yayınlandı',
  payout_settings_updated: 'Para çekme ayarları güncellendi',
  payout_batch_day_updated: 'Aylık ödeme günü güncellendi',
  payout_weekday_updated: 'Haftalık ödeme günü güncellendi',
  platform_settings_updated: 'Platform ayarları güncellendi',
  partner_bank_updated: 'Öneri banka kaydı güncellendi',
  partner_bank_deleted: 'Öneri banka kaydı silindi',
  price_limits_updated: 'Fiyat sınırları güncellendi',
  report_updated: 'Şikayet güncellendi',
  'chat_audit.view': 'Sohbet denetimi görüntülendi',
  publisher_room_moderator_add: 'Yayıncı grubuna yetkili moderatör eklendi',
  support_ticket_assigned: 'Destek talebi bir yetkiliye atandı',
  support_ticket_replied: 'Destek talebine yanıt verildi',
  support_ticket_deleted: 'Destek talebi kaldırıldı',
  task_archived: 'Görev arşivlendi',
  task_created: 'Görev oluşturuldu',
  task_unarchived: 'Görev arşivden çıkarıldı',
  task_updated: 'Görev güncellendi',
  'task_rewards.set': 'Görev coin ödülü canlı güncellendi',
  user_sessions_terminated: 'Kullanıcının tüm oturumları kapatıldı',
  user_status_changed: 'Kullanıcı hesap durumu değiştirildi',
  user_email_changed: 'Kullanıcının e-posta adresi değiştirildi',
  user_password_changed: 'Kullanıcının şifresi değiştirildi',
  user_recovery_sent: 'Kullanıcıya şifre sıfırlama e-postası gönderildi',
  usd_per_coin_updated: 'Coin USD kuru güncellendi',
  vip_entitlement_updated: 'VIP avantajı güncellendi',
  vip_price_upserted: 'VIP fiyatı kaydedildi',
  vip_product_upserted: 'VIP ürünü kaydedildi',
  vip_settings_updated: 'VIP ayarları güncellendi',
  withdrawal_status_changed: 'Para çekme talebinin durumu değişti',
  wallet_document_added: 'Cüzdana belge eklendi',
  wallet_document_deleted: 'Cüzdandan belge silindi',
  'feed.settings': 'Akış ayarları güncellendi',
  'feed.report.remove': 'Şikayet sonucu içerik kaldırıldı',
  'feed.report.dismiss': 'Şikayet reddedildi, içerik korundu',
  'feed.post.remove': 'Gönderi herkesten gizlendi',
  'feed.post.restore': 'Gönderi yeniden yayınlandı',
  'feed.post.review': 'Gönderi incelemeye alındı',
  'feed.post.delete': 'Gönderi silindi',
  'feed.post.safe': 'Gönderi inceleme güvenli işaretlendi',
  'feed.post.unsafe': 'Gönderinin inceleme güvenliği kaldırıldı',
  'feed.post.feed_hide': 'Gönderi akış ve listeden gizlendi',
  'feed.post.feed_show': 'Gönderi akışta yeniden gösterildi',
  'feed.safe_viewer.enable': 'Güvenli hesap modu açıldı',
  'feed.safe_viewer.disable': 'Güvenli hesap modu kapatıldı',
  'referral.campaign_update': 'Davet kampanyası güncellendi',
  'referral.referral_approve': 'Davet onaylandı',
  'referral.referral_hold': 'Davet incelemeye alındı',
  'referral.referral_reject': 'Davet reddedildi',
  'referral.referral_extend': 'Davet süresi uzatıldı',
  'referral.referral_refresh': 'Davet durumu yenilendi',
  'referral.reward_retry': 'Davet ödülü yeniden denendi',
  'legal.policy.create': 'Politika oluşturuldu',
  'legal.policy.update': 'Politika güncellendi',
  'legal.policy.delete': 'Politika silindi',
  'legal.translation.create': 'Politika çevirisi eklendi',
  'legal.translation.update': 'Politika çevirisi güncellendi',
  'legal.translation.delete': 'Politika çevirisi silindi',
  'notification.device.enable': 'Bildirim cihazı etkinleştirildi',
  'notification.device.disable': 'Bildirim cihazı devre dışı bırakıldı',
  'star.contest.create': 'STAR yarışması oluşturuldu',
  'star.contest.update': 'STAR yarışması güncellendi',
  'star.contest.start': 'STAR yarışması başlatıldı',
  'star.contest.resume': 'STAR yarışması yeniden başlatıldı',
  'star.contest.pause': 'STAR yarışması duraklatıldı',
  'star.contest.cancel': 'STAR yarışması iptal edildi',
  'star.contest.finalize': 'STAR yarışması sonuçlandırıldı',
  'star.rewards.distribute': 'STAR ödülleri dağıtıldı',
  'star.reward.cancel': 'STAR ödülü iptal edildi',
  'star.featured.remove': 'Öne çıkarılan gönderi kaldırıldı',
  'star.post.disqualify': 'STAR gönderisi diskalifiye edildi',
  'star.moderation.resolve': 'STAR moderasyon kararı verildi',
  'star.settings.update': 'STAR ayarları güncellendi',
  'star.badge.update': 'STAR rozeti güncellendi',
  'wealth.run_jobs': 'Haftalık servet sıralaması hesaplandı',
  'wealth.settings': 'Servet ayarları güncellendi',
};

const MODULE_LABELS: Record<string, string> = {
  admin: 'Yönetici',
  app_announcement: 'Uygulama duyurusu',
  avatar: 'Profil çerçevesi',
  chat_audit: 'Sohbet denetimi',
  coin: 'Coin',
  commission: 'Komisyon',
  country: 'Ülke',
  default: 'Varsayılan',
  feed: 'Akış',
  finance: 'Finans',
  friendship: 'Arkadaşlık',
  kyc: 'KYC',
  language: 'Dil',
  layout: 'Yerleşim',
  legal: 'Politika',
  notification: 'Bildirim',
  payout: 'Para çekme',
  platform: 'Platform',
  report: 'Şikayet',
  referral: 'Davet',
  star: 'STAR',
  support: 'Destek',
  task: 'Görev',
  user: 'Kullanıcı',
  vip: 'VIP',
  wealth: 'Servet',
  withdrawal: 'Para çekme',
};

const VERB_LABELS: Record<string, string> = {
  create: 'oluşturuldu',
  publish: 'yayınlandı',
  revert: 'geri alındı',
  save: 'kaydedildi',
  update: 'güncellendi',
  delete: 'silindi',
  remove: 'kaldırıldı',
  restore: 'geri yüklendi',
  review: 'incelemeye alındı',
  start: 'başlatıldı',
  resume: 'yeniden başlatıldı',
  pause: 'duraklatıldı',
  cancel: 'iptal edildi',
  finalize: 'sonuçlandırıldı',
  distribute: 'dağıtıldı',
  resolve: 'sonuçlandırıldı',
  disqualify: 'diskalifiye edildi',
  enable: 'etkinleştirildi',
  disable: 'devre dışı bırakıldı',
  grant: 'verildi',
  adjust: 'düzenlendi',
  upsert: 'kaydedildi',
  assign: 'atandı',
  reply: 'yanıtlandı',
  archive: 'arşivlendi',
  unarchive: 'arşivden çıkarıldı',
  dismiss: 'reddedildi',
};

const ENTITY_LABELS: Record<string, string> = {
  admin_members: 'Yönetici yetkileri',
  app_announcements: 'Uygulama duyuruları',
  app_layout: 'Uygulama yerleşimi',
  auth_users: 'Kullanıcı hesabı',
  avatar_frames: 'Profil çerçeveleri',
  avatar_levels: 'Çerçeve seviyeleri',
  broadcaster_levels: 'Yayıncı seviyeleri',
  coin_packages: 'Coin paketleri',
  coin_wallets: 'Coin cüzdanları',
  commission_rate_history: 'Komisyon oranı geçmişi',
  countries: 'Ülkeler',
  conversation: 'Sohbet',
  earnings_wallets: 'Kazanç cüzdanları',
  feed_posts: 'Akış gönderileri',
  feed_safe_viewers: 'Güvenli hesaplar',
  feed_settings: 'Akış ayarları',
  finance_settings: 'Finans ayarları',
  friendships: 'Arkadaşlıklar',
  kyc_verifications: 'KYC doğrulamaları',
  legal_policies: 'Politikalar',
  legal_policy_translations: 'Politika çevirileri',
  platform_settings: 'Platform ayarları',
  partner_banks: 'Öneri bankalar',
  private_photos: 'Özel fotoğraflar',
  private_photo_purchases: 'Özel fotoğraf satışları',
  profiles: 'Kullanıcı profili',
  profiles_private: 'Kullanıcının özel bilgileri',
  push_devices: 'Bildirim cihazları',
  reports: 'Şikayetler',
  star_badges: 'STAR rozetleri',
  star_contest: 'STAR yarışması',
  star_featured: 'Öne çıkan gönderiler',
  star_moderation: 'STAR moderasyonu',
  star_post: 'STAR gönderisi',
  star_reward: 'STAR ödülü',
  star_settings: 'STAR ayarları',
  support_tickets: 'Destek talepleri',
  supported_languages: 'Desteklenen diller',
  tasks: 'Görevler',
  user_avatar_frames: 'Kullanıcı çerçeveleri',
  vip_entitlements: 'VIP avantajları',
  vip_prices: 'VIP fiyatları',
  vip_products: 'VIP ürünleri',
  vip_settings: 'VIP ayarları',
  wealth_settings: 'Servet ayarları',
  withdrawal_requests: 'Para çekme talepleri',
};

const FIELD_LABELS: Record<string, string> = {
  active: 'Aktif',
  android_visible: 'Google Play vitrininde',
  ios_visible: 'App Store vitrinde',
  review_safe: 'İnceleme güvenli',
  adjustment_id: 'Düzeltme kaydı',
  after_minor: 'Yeni bakiye (kuruş)',
  amount: 'Tutar',
  amount_minor: 'Tutar (kuruş)',
  archived_at: 'Arşivlenme tarihi',
  auto_claim: 'Otomatik alma',
  available_minor: 'Çekilebilir bakiye (kuruş)',
  base_coins: 'Temel coin',
  before_minor: 'Önceki bakiye (kuruş)',
  bonus_coins: 'Bonus coin',
  bonus_delta: 'Bonus coin değişimi',
  code: 'Kod',
  commission_rate_bps: 'Komisyon oranı',
  condition_type: 'Koşul türü',
  country_codes: 'Ülke kodları',
  created_at: 'Oluşturulma',
  created_by: 'Oluşturan',
  currency: 'Para birimi',
  current_rate_bps: 'Mevcut oran',
  daily_budget_coins: 'Günlük bütçe (coin)',
  delta_minor: 'Değişim (kuruş)',
  description: 'Açıklama',
  discover_card_columns: 'Kişi penceresi sütun sayısı',
  enabled: 'Etkin',
  first_place_credit_mode: '1. sıra ödül modu',
  weekly_bronze_coins: '3. sıra coin ödülü',
  weekly_featured_days: 'Haftalık öne çıkarma (gün)',
  weekly_gold_coins: '1. sıra coin ödülü',
  weekly_silver_coins: '2. sıra coin ödülü',
  weekly_winners_count: 'Kazanan sayısı',
  earnings_hold_hours: 'Kazanç bekleme süresi (saat)',
  effective_from: 'Geçerlilik başlangıcı',
  ends_at: 'Bitiş',
  frame_id: 'Profil çerçevesi',
  has_original: 'Orijinal arşivde',
  highlighted: 'Öne çıkarıldı',
  id: 'Kayıt kimliği',
  in_transaction_minor: 'Çekimde (kuruş)',
  inserted: 'Eklendi',
  max_claims_total: 'Toplam talep sınırı',
  max_withdrawal_minor: 'Maksimum çekim (kuruş)',
  member: 'Üye',
  min_withdrawal_minor: 'Minimum çekim (kuruş)',
  name: 'Ad',
  open_reports: 'Açık şikâyet',
  payout_batch_day: 'Aylık ödeme günü',
  payout_weekday: 'Haftalık ödeme günü (1=Pazartesi)',
  payout_cadence: 'Ödeme döngüsü',
  payout_provider: 'Ödeme sağlayıcı',
  pending_minor: 'Bekleyen kazanç (kuruş)',
  permissions: 'Yetkiler',
  price_minor: 'Fiyat (kuruş)',
  price_coins: 'Fiyat (coin)',
  purchased_coins: 'Satın alınan coin',
  purchased_delta: 'Satın alınan coin değişimi',
  rate_bps: 'Oran',
  reason: 'Gerekçe',
  report_count: 'Şikâyet sayısı',
  removal_reason: 'Kaldırma gerekçesi',
  reward_coins: 'Ödül coin',
  role: 'Rol',
  scheduled: 'Planlandı',
  segment: 'Segment',
  settings_id: 'Ayar kaydı',
  signup_after: 'Yeni kayıt tarihi',
  signup_before: 'Önceki kayıt tarihi',
  sort_order: 'Sıra',
  starts_at: 'Başlangıç',
  status: 'Durum',
  store_product_id: 'Mağaza ürün kimliği',
  target_count: 'Hedef sayı',
  task_type: 'Görev türü',
  title: 'Başlık',
  total_coins: 'Toplam coin',
  updated_at: 'Güncellenme',
  usd_per_coin_micros: 'Coin başına USD',
  user_id: 'Kullanıcı',
  withdrawn_minor: 'Çekilen toplam (kuruş)',
  // Uygulama duyuruları (denetim kaydındaki before/after alanları).
  audience: 'Hedef kitle',
  blocks: 'Gövde blokları',
  cover_kind: 'Kapak türü',
  cover_url: 'Kapak adresi',
  excerpt: 'Özet',
  links: 'Butonlar',
  locale: 'Dil',
  media: 'Medya',
  published_at: 'Yayınlanma',
  push: 'Push gönderimi',
  show_in_banner: 'Bannerda görünsün',
  show_in_center: 'Merkezde görünsün',
  source_locale: 'Kaynak dil',
  target_key: 'Hedef anahtarı',
  target_route: 'Hedef ekran',
  urgency: 'Öncelik',
  warnings: 'Uyarılar',
  weight: 'Sıralama ağırlığı',
};

const VALUE_LABELS: Record<string, string> = {
  active: 'Aktif',
  restricted: 'Kısıtlı',
  suspended: 'Askıda',
  closed: 'Kapatıldı',
  declared: 'Beyan edildi',
  pending: 'Bekliyor',
  under_review: 'İnceleniyor',
  approved: 'Onaylandı',
  processing: 'İşleniyor',
  completed: 'Tamamlandı',
  rejected: 'Reddedildi',
  failed: 'Başarısız',
  cancelled: 'İptal',
  verified: 'Doğrulandı',
  required: 'Gerekli',
  resubmission_required: 'Yeniden gönderim',
  paid: 'Ödendi',
  requires_action: 'İşlem gerekli',
  refunded: 'İade edildi',
  open: 'Yeni',
  reviewing: 'İnceleniyor',
  resolved: 'Sonuçlandı',
  dismissed: 'Reddedildi',
  visible: 'Yayında',
  removed: 'Kaldırıldı',
  deleted: 'Silindi',
  accepted: 'Kabul edildi',
  declined: 'Reddedildi',
  ringing: 'Çalıyor',
  timeout: 'Zaman aşımı',
  ended: 'Tamamlandı',
  draft: 'Taslak',
  scheduled: 'Planlandı',
  running: 'Çalışıyor',
  paused: 'Duraklatıldı',
  finalized: 'Sonuçlandı',
  daily: 'Günlük',
  weekly: 'Haftalık',
  special: 'Özel',
  google_play: 'Google Play',
  apple_app_store: 'App Store',
  app_store: 'App Store',
  apple: 'Apple',
  manual: 'Elle işlem',
  bank_transfer: 'Banka havalesi',
  // Uygulama duyurularının durum/öncelik/çeviri değerleri.
  live: 'Yayında',
  expired: 'Süresi doldu',
  archived: 'Arşivde',
  normal: 'Normal',
  important: 'Önemli',
  urgent: 'Acil',
  machine: 'Makine çevirisi',
  missing: 'Eksik',
  queued: 'Sırada',
  sending: 'Gönderiliyor',
  sent: 'Gönderildi',
  skipped: 'Atlandı',
};

const VALUE_KEYS = new Set([
  'status',
  'role',
  'actor_role',
  'task_type',
  'condition_type',
  'priority',
  'payout_provider',
  'provider',
  'urgency',
]);

function humanizeCode(code: string): string {
  return code
    .replace(/[._]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toLocaleUpperCase('tr-TR'));
}

export function auditActionLabel(action: string | null | undefined): string {
  if (!action) return '—';
  const exact = ACTION_LABELS[action];
  if (exact) return exact;
  const parts = action.split('.').filter(Boolean);
  if (parts.length >= 2) {
    const moduleLabel = MODULE_LABELS[parts[0]] ?? humanizeCode(parts[0]);
    const verbLabel = VERB_LABELS[parts[parts.length - 1]];
    if (verbLabel) return `${moduleLabel}: ${verbLabel}`;
  }
  return `İşlem: ${humanizeCode(action)}`;
}

export function auditEntityLabel(entity: string | null | undefined): string {
  if (!entity) return '—';
  return ENTITY_LABELS[entity] ?? humanizeCode(entity);
}

export function auditRoleLabel(role: string | null | undefined): string {
  return role ? adminRole(role).label : 'Sistem';
}

export function auditFieldLabel(key: string): string {
  return FIELD_LABELS[key] ?? humanizeCode(key);
}

function isDateKey(key: string): boolean {
  return (
    key.endsWith('_at') ||
    key === 'effective_from' ||
    key === 'starts_at' ||
    key === 'ends_at' ||
    key === 'signup_before' ||
    key === 'signup_after'
  );
}

function localizeString(key: string, value: string): string {
  if (VALUE_KEYS.has(key)) {
    if (key === 'role' || key === 'actor_role') return auditRoleLabel(value);
    const label = VALUE_LABELS[value];
    if (label) return label;
  }
  if (isDateKey(key)) {
    const formatted = fmtDateTime(value);
    if (formatted !== '—') return formatted;
  }
  return value;
}

export function auditValueText(key: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Evet' : 'Hayır';
  if (typeof value === 'number') {
    if (key === 'usd_per_coin_micros') return `${fmtNumber(value / 1_000_000)} USD`;
    if (key.endsWith('_bps')) return fmtPercentBps(value);
    return fmtNumber(value);
  }
  if (typeof value === 'string') return localizeString(key, value);
  if (Array.isArray(value)) {
    if (value.every((item) => typeof item === 'string' || typeof item === 'number')) {
      return value.map((item) => String(item)).join(', ');
    }
    return JSON.stringify(value);
  }
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export interface AuditChangeRow {
  key: string;
  label: string;
  before: string;
  after: string;
  changed: boolean;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function auditChanges(before: unknown, after: unknown): AuditChangeRow[] {
  const beforeRecord = asRecord(before);
  const afterRecord = asRecord(after);

  if (!beforeRecord && !afterRecord) {
    if (before === null || before === undefined) return [];
    return [
      {
        key: 'value',
        label: 'Değer',
        before: '—',
        after: auditValueText('value', after),
        changed: true,
      },
    ];
  }

  const keys: string[] = [];
  for (const key of Object.keys(afterRecord ?? {})) keys.push(key);
  for (const key of Object.keys(beforeRecord ?? {})) {
    if (!keys.includes(key)) keys.push(key);
  }

  return keys.map((key) => {
    const beforeValue = beforeRecord?.[key];
    const afterValue = afterRecord?.[key];
    return {
      key,
      label: auditFieldLabel(key),
      before: auditValueText(key, beforeValue),
      after: auditValueText(key, afterValue),
      changed: JSON.stringify(beforeValue) !== JSON.stringify(afterValue),
    };
  });
}

export function auditDetailRows(details: unknown): { label: string; value: string }[] {
  const record = asRecord(details);
  if (!record) {
    if (details === null || details === undefined) return [];
    return [{ label: 'Ayrıntı', value: auditValueText('details', details) }];
  }
  return Object.entries(record).map(([key, value]) => ({
    label: auditFieldLabel(key),
    value: auditValueText(key, value),
  }));
}
