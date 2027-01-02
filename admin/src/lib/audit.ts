import { formatDateTime, formatNumber, formatPercentBps, shortId } from './format';
import { roleLabel } from './labels';
import { PERMISSION_LABELS } from './types';

/**
 * Denetim kayıtlarındaki teknik kodları yöneticinin okuyabileceği
 * Türkçe etiketlere çevirir. Kodlar RPC'lerde üretildiği için burada
 * tek bir sözlükte toplanır; yeni kod eklendiğinde yalnızca bu dosya güncellenir.
 */

const ACTION_LABELS: Record<string, string> = {
  admin_member_upserted: 'Yönetici yetkisi kaydedildi',
  'chat_audit.view': 'Sohbet denetimi görüntülendi',
  admin_member_deactivated: 'Yönetici yetkisi kaldırıldı',
  call_pattern_auto_banned: 'Otomatik ban: yeni hesap aynı kişiyi 3 kez aradı',
  call_pattern_auto_ban_released: 'Arama kalıbı otomatik banı açıldı',
  auto_ban_reason_sent: 'Ban gerekçesi kullanıcıya gönderildi',
  device_auto_banned: 'Otomatik ban: aynı cihazda 3+ hesap',
  device_auto_ban_released: 'Cihaz otomatik banı açıldı',
  app_launch_updated: 'Uygulama açılış ekranı güncellendi',
  app_update_gate_updated: 'Uygulama güncelleme kapısı değişti',
  avatar_frame_created: 'Profil çerçevesi oluşturuldu',
  avatar_frame_updated: 'Profil çerçevesi güncellendi',
  'wardrobe_item.created': 'Gardırop parçası oluşturuldu',
  'wardrobe_item.updated': 'Gardırop parçası güncellendi',
  'wardrobe_item.status': 'Gardırop parçası yayın durumu değişti',
  avatar_level_upserted: 'Çerçeve seviye kuralı kaydedildi',
  avatar_frame_granted: 'Kullanıcıya profil çerçevesi verildi',
  name_badge_created: 'Ad rozeti (unvan/tik) oluşturuldu',
  name_badge_updated: 'Ad rozeti (unvan/tik) güncellendi',
  name_badge_assigned: 'Kullanıcıya unvan/tik atandı',
  name_badge_unassigned: 'Kullanıcıdan unvan/tik kaldırıldı',
  coin_package_created: 'Coin paketi oluşturuldu',
  coin_package_updated: 'Coin paketi güncellendi',
  coin_wallet_adjusted: 'Coin bakiyesi düzenlendi',
  wallet_document_added: 'Cüzdana belge eklendi',
  wallet_document_deleted: 'Cüzdandan belge silindi',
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
  publisher_under_review: 'Yayıncı başvurusu incelemeye alındı',
  publisher_approve: 'Yayıncılık başvurusu onaylandı',
  publisher_reject: 'Yayıncılık başvurusu reddedildi',
  publisher_revoke: 'Yayıncılık sonlandırıldı',
  publisher_payout_sent: 'Yayıncı ödemesi gönderildi',
  publisher_payout_resolved: 'Yayıncı ödeme itirazı sonuçlandırıldı',
  publisher_settings_updated: 'Yayıncılık program ayarları güncellendi',
  publisher_room_moderator_add: 'Yayıncı grubuna yetkili moderatör eklendi',
  payout_batch_day_updated: 'Aylık ödeme günü güncellendi',
  payout_weekday_updated: 'Haftalık ödeme günü güncellendi',
  platform_settings_updated: 'Platform ayarları güncellendi',
  partner_bank_updated: 'Öneri banka kaydı güncellendi',
  partner_bank_deleted: 'Öneri banka kaydı silindi',
  price_limits_updated: 'Fiyat sınırları güncellendi',
  report_updated: 'Şikayet güncellendi',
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
  usd_per_coin_updated: 'Coin USD kuru güncellendi',
  vip_entitlement_updated: 'VIP avantajı güncellendi',
  vip_price_upserted: 'VIP fiyatı kaydedildi',
  vip_product_upserted: 'VIP ürünü kaydedildi',
  vip_settings_updated: 'VIP ayarları güncellendi',
  'payment_provider.updated': 'Ödeme sağlayıcısı ayarları güncellendi',
  'payment_provider.enabled': 'Ödeme sağlayıcısı etkinleştirildi',
  'payment_provider.disabled': 'Ödeme sağlayıcısı pasife alındı',
  'payment_provider.mode_changed': 'Ödeme sağlayıcısı modu değişti',
  'payment_provider.live_approved': 'Ödeme sağlayıcısına canlı yetki verildi',
  'payment_provider.live_revoked': 'Ödeme sağlayıcısının canlı yetkisi kaldırıldı',
  'payment_provider.route_created': 'Ödeme yönlendirmesi eklendi',
  'payment_provider.route_updated': 'Ödeme yönlendirmesi güncellendi',
  'payment_provider.route_deleted': 'Ödeme yönlendirmesi silindi',
  'site_announcement.create': 'Web duyurusu oluşturuldu',
  'site_announcement.update': 'Web duyurusu bilgileri güncellendi',
  'site_announcement.translation.save': 'Web duyurusu çevirisi kaydedildi',
  'site_announcement.status': 'Web duyurusu durumu değiştirildi',
  'site_announcement.delete': 'Web duyurusu silindi',
  'content_note.created': 'Modül notu oluşturuldu',
  'content_note.updated': 'Modül notu güncellendi',
  'content_note.deleted': 'Modül notu silindi',
  'content_text.saved': 'Canlı metin kaydedildi',
  'content_text.deleted': 'Canlı metin silindi',
  withdrawal_status_changed: 'Para çekme talebinin durumu değişti',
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
  chat_audit: 'Sohbet denetimi',
  avatar: 'Profil çerçevesi',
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
  payment_provider: 'Ödeme sağlayıcısı',
  payment_routes: 'Ödeme yönlendirmesi',
  platform: 'Platform',
  publisher: 'Yayıncılık',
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
  conversation: 'Sohbet',
  admin_members: 'Yönetici yetkileri',
  app_layout: 'Uygulama yerleşimi',
  auth_users: 'Kullanıcı hesabı',
  avatar_frames: 'Profil çerçeveleri',
  avatar_wardrobe_items: 'Karakter gardırobu parçaları',
  avatar_levels: 'Çerçeve seviyeleri',
  name_badges: 'Ad rozetleri (unvan/tik)',
  user_name_badges: 'Kullanıcı ad rozetleri',
  coin_packages: 'Coin paketleri',
  coin_wallets: 'Coin cüzdanları',
  wallet_documents: 'Cüzdan belgeleri',
  commission_rate_history: 'Komisyon oranı geçmişi',
  countries: 'Ülkeler',
  earnings_wallets: 'Kazanç cüzdanları',
  feed_posts: 'Akış gönderileri',
  feed_safe_viewers: 'Güvenli hesaplar',
  feed_settings: 'Akış ayarları',
  finance_settings: 'Finans ayarları',
  content_notes: 'Modül notları',
  content_text_overrides: 'Canlı metin düzeltmeleri',
  friendships: 'Arkadaşlıklar',
  kyc_verifications: 'KYC doğrulamaları',
  legal_policies: 'Politikalar',
  legal_policy_translations: 'Politika çevirileri',
  platform_settings: 'Platform ayarları',
  partner_banks: 'Öneri bankalar',
  private_photos: 'Özel fotoğraflar',
  publisher_applications: 'Yayıncı başvuruları',
  publisher_payouts: 'Yayıncı ödeme makbuzları',
  publisher_settings: 'Yayıncılık program ayarları',
  private_photo_purchases: 'Özel fotoğraf satışları',
  payment_providers: 'Ödeme sağlayıcıları',
  payment_routes: 'Ödeme yönlendirmeleri',
  profiles: 'Kullanıcı profili',
  profiles_private: 'Kullanıcının özel bilgileri',
  push_devices: 'Bildirim cihazları',
  referral: 'Davetler',
  referral_rewards: 'Davet ödülleri',
  referral_campaigns: 'Davet kampanyaları',
  reports: 'Şikayetler',
  star_badges: 'STAR rozetleri',
  star_contest: 'STAR yarışması',
  star_featured: 'Öne çıkan gönderiler',
  star_moderation: 'STAR moderasyonu',
  star_post: 'STAR gönderisi',
  star_reward: 'STAR ödülü',
  star_settings: 'STAR ayarları',
  support_tickets: 'Destek talepleri',
  site_announcements: 'Web duyuruları',
  site_announcement_translations: 'Web duyurusu çevirileri',
  supported_languages: 'Desteklenen diller',
  tasks: 'Görevler',
  user_avatar_frames: 'Kullanıcı çerçeveleri',
  vip_entitlements: 'VIP avantajları',
  vip_prices: 'VIP fiyatları',
  vip_products: 'VIP ürünleri',
  vip_settings: 'VIP ayarları',
  wealth_settings: 'Servet ayarları',
  withdrawal_requests: 'Para çekme talepleri',
  call_pattern_auto_ban_cases: 'Arama kalıbı otomatik banları',
  call_pattern_auto_ban_accounts: 'Arama kalıbı otomatik ban hesapları',
  device_auto_ban_cases: 'Cihaz otomatik banları',
  device_auto_ban_accounts: 'Cihaz otomatik ban hesapları',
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
  applications_open: 'Başvurular açık',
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
  badge_id: 'Unvan/tik rozeti',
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
  required_photos: 'İstenen fotoğraf sayısı',
  condition_version: 'Şart sürümü',
  reference: 'Sağlayıcı referansı',
  payout_method_id: 'Ödeme kanalı',
  withdrawal_id: 'Çekim talebi',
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
  app_store: 'App Store',
  apple: 'Apple',
  manual: 'Elle işlem',
  bank_transfer: 'Banka havalesi',
  iyzico: 'iyzico',
  paytr: 'PayTR',
  stripe: 'Stripe',
  paypal: 'PayPal',
  shopier: 'Shopier',
  revenuecat: 'RevenueCat',
  simulator: 'Test ortamı',
  // Yayıncılık başvuru/makbuz durumları (publisher_applications, publisher_payouts).
  submitted: 'Gönderildi',
  withdrawn: 'Geri çekildi',
  acknowledged: 'Kullanıcı onayladı',
  disputed: 'İtirazlı',
  sent: 'Gönderildi',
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
  return role ? roleLabel(role) : 'Sistem';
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
    if (key === 'role' || key === 'actor_role') return roleLabel(value);
    const label = VALUE_LABELS[value];
    if (label) return label;
  }
  if (isDateKey(key)) {
    const formatted = formatDateTime(value);
    if (formatted !== '—') return formatted;
  }
  return value;
}

export function auditValueText(key: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Evet' : 'Hayır';
  if (typeof value === 'number') {
    if (key === 'usd_per_coin_micros') return `${formatNumber(value / 1_000_000)} USD`;
    if (key.endsWith('_bps')) return formatPercentBps(value);
    if (key.endsWith('_minor')) return formatNumber(value);
    return formatNumber(value);
  }
  if (typeof value === 'string') return localizeString(key, value);
  if (Array.isArray(value)) {
    if (key === 'permissions') {
      return value.map((item) => PERMISSION_LABELS[String(item)] ?? String(item)).join(', ');
    }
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

export function auditActor(row: { actor_username: string | null; actor_id: string | null }): string {
  return row.actor_username ? `@${row.actor_username}` : shortId(row.actor_id);
}
