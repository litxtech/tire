/**
 * Destek sohbeti "Kullanıcı bilgileri" panelindeki ham aktivite kayıtlarını
 * (rota, işlem adı, meta anahtarı) Türkçe etiketlere çevirir.
 */

export const PAGE_LABELS: Record<string, string> = {
  '/': 'Ana sayfa (keşfet)',
  '/feed': 'Akış',
  '/feed/new': 'Yeni gönderi',
  '/feed/upload': 'Gönderi yükleme',
  '/discover': 'Keşfet',
  '/world-clock': 'Dünya saati',
  '/world-clock/[code]': 'Dünya saati detayı',
  '/chat/[id]': 'Sohbet',
  '/messages': 'Mesajlar',
  '/messages/compose': 'Yeni mesaj',
  '/rooms': 'Odalar',
  '/rooms/[id]': 'Oda sohbeti',
  '/notifications': 'Bildirimler',
  '/notification/[id]': 'Bildirim detayı',
  '/notification-settings': 'Bildirim ayarları',
  '/profile': 'Profil',
  '/profile/edit': 'Profil düzenleme',
  '/profile/verification': 'Kimlik doğrulama',
  '/u/[username]': 'Kullanıcı profili',
  '/post/[id]': 'Gönderi detayı',
  '/story/[id]': 'Story görüntüleme',
  '/story/composer': 'Story oluşturma',
  '/story/upload': 'Story yükleme',
  '/story/viewers/[id]': 'Story izleyenleri',
  '/call/[id]': 'Sesli/görüntülü arama',
  '/calls': 'Aramalar',
  '/live': 'Canlı yayınlar',
  '/live/[id]': 'Canlı yayın',
  '/live/go': 'Canlı yayına git',
  '/wallet': 'Cüzdan',
  '/frames': 'Avatar çerçeveleri',
  '/vip': 'VIP',
  '/vip/manage': 'VIP yönetimi',
  '/vip/theme': 'VIP tema',
  '/coins': 'Coin satın al',
  '/wealth': 'Zenginlik sıralaması',
  '/star': 'SIGO STAR',
  '/tasks': 'Görevler',
  '/task/[id]': 'Görev detayı',
  '/friends': 'Arkadaşlar',
  '/invite': 'Davet',
  '/invite/[code]': 'Davet kodu',
  '/settings': 'Ayarlar',
  '/settings/appearance': 'Görünüm ayarları',
  '/settings/auto-message': 'Otomatik mesaj ayarları',
  '/settings/delete-account': 'Hesap silme',
  '/settings/info-details': 'Bilgi detayları',
  '/settings/language': 'Dil ayarları',
  '/settings/localization': 'Yerelleştirme',
  '/settings/sessions': 'Oturumlar',
  '/settings/share-app': 'Uygulamayı paylaş',
  '/sessions': 'Aktif oturumlar',
  '/safety/blocked': 'Engellenen kullanıcılar',
  '/safety/reports': 'Şikayetlerim',
  '/report/[userId]': 'Kullanıcı şikayet etme',
  '/private-photos/new': 'Özel fotoğraf yükleme',
  '/private-photos/sales': 'Özel fotoğraf satışları',
  '/private-photos/collection': 'Özel fotoğraf koleksiyonu',
  '/private-photos/collection/[id]': 'Özel fotoğraf koleksiyon detayı',
  '/private-photos/[id]': 'Özel fotoğraf görüntüleme',
  '/earnings/dashboard': 'Kazanç panosu',
  '/earnings/history': 'Kazanç geçmişi',
  '/earnings/withdraw': 'Para çekme',
  '/earnings/withdrawals': 'Çekim talepleri',
  '/earnings/withdrawal/[id]': 'Çekim detayı',
  '/earnings/methods': 'Çekim yöntemleri',
  '/earnings/kyc': 'Kazanç kimlik doğrulama',
  '/earnings/earning/[id]': 'Kazanç detayı',
  '/agency': 'Ajans paneli',
  '/agency/dashboard': 'Ajans panosu',
  '/agency/creators': 'Ajans üyeleri',
  '/agency/creator': 'Ajans üyesi',
  '/agency/earnings': 'Ajans kazançları',
  '/agency/wallet': 'Ajans cüzdanı',
  '/agency/payouts': 'Ajans ödemeleri',
  '/agency/codes': 'Ajans kodları',
  '/agency/join-requests': 'Ajans katılım istekleri',
  '/agency/applications': 'Ajans başvuruları',
  '/agency/members': 'Ajans ekibi (canlı)',
  '/agency/tasks': 'Ajans görevleri',
  '/agency/chat': 'Ajans sohbeti',
  '/agency/succession': 'Ajans liderliği',
  '/agency/campaigns': 'Ajans kampanyaları',
  '/agency/live': 'Ajans canlı yayınları',
  '/agency/performance': 'Ajans performansı',
  '/agency/call-sales': 'Ajans görüşme içi satışlar',
  '/agency/suggestions': 'Ajans üretici önerileri',
  '/agency/ledger': 'Ajans defteri',
  '/agency/settings': 'Ajans ayarları',
  '/agency/notifications': 'Ajans bildirimleri',
  '/agency/status': 'Ajans durumu',
  '/agency/team': 'Ajans ekibi',
  '/agency/apply': 'Ajans başvurusu',
  '/agency/login': 'Ajans girişi',
  '/agency/agreements': 'Ajans sözleşmeleri',
  '/agency/contact': 'Ajans iletişim',
  '/agencies/[username]': 'Ajans profili',
  '/publisher': 'Yayıncı paneli',
  '/publisher/payouts': 'Yayıncı ödemeleri',
  '/help': 'Yardım',
  '/help/new': 'Destek talebi oluşturma',
  '/help/[id]': 'Destek talebi',
  '/info-requests': 'Bilgi talepleri',
  '/announcements': 'Duyurular',
  '/announcements/[id]': 'Duyuru detayı',
  '/legal': 'Yasal metinler',
  '/legal/[slug]': 'Yasal metin',
  '/sigo/[...path]': '@sigo sohbeti',
  '/update-required': 'Güncelleme gerekli ekranı',
  '/admin': 'Yönetim paneli',
  '/admin/dashboard': 'Yönetim panosu',
  '/admin/users': 'Kullanıcı listesi',
  '/admin/users/[id]': 'Kullanıcı kaydı',
  '/admin/support': 'Destek gelen kutusu',
  '/admin/support/official': 'Resmî destek sohbeti',
  '/admin/support/ticket': 'Destek talebi',
  '/destek': 'Destek kutusu',
  '/destek/official': 'Sohbet (@sigo)',
  '/destek/ticket': 'Destek',
  '/admin/reports': 'Şikayet yönetimi',
  '/admin/finance': 'Finans',
  '/admin/earnings': 'Kazanç yönetimi',
  '/admin/settings': 'Ayarlar',
  '/admin/features': 'Özellik kontrolleri',
  '/admin/announcements': 'Duyuru yönetimi',
  '/admin/notifications': 'Bildirim yönetimi',
  '/admin/calls': 'Arama kayıtları',
  '/admin/call-recordings': 'Görüşme kayıtları',
  '/admin/call-recordings/[user_id]': 'Kullanıcı görüşme kayıtları',
  '/admin/call-package-sales': 'Görüşme içi paket satışları',
  '/admin/live-calls': 'Canlı yayınlar',
  '/admin/stories': 'Story yönetimi',
  '/admin/private-photos': 'Özel fotoğraf yönetimi',
  '/admin/moderation': 'Moderasyon',
  '/admin/screenshot-attempts': 'Ekran görüntüsü denemeleri',
  '/admin/audit': 'Denetim kaydı',
  '/admin/permissions': 'Yetkiler',
  '/admin/vip': 'VIP yönetimi',
  '/admin/star': 'SIGO STAR yönetimi',
  '/admin/coins': 'Coin yönetimi',
  '/admin/wallet-coins': 'Cüzdan coin yönetimi',
  '/admin/wallet-coins/[user_id]': 'Kullanıcı coin raporu',
  '/admin/tasks': 'Görev yönetimi',
  '/admin/task-earn': 'Görev kazançları',
  '/admin/publishers': 'Yayıncılar',
  '/admin/publishers/moderator': 'Yetkili moderatör ekle',
  '/admin/agencies': 'Ajanslar',
  '/admin/kyc': 'Kimlik doğrulama yönetimi',
  '/admin/settings/language': 'Dil ayarları',
};

export const ACTION_LABELS: Record<string, string> = {
  post_created: 'Gönderi paylaştı',
  message_sent: 'Mesaj gönderdi',
  call_started: 'Arama başlattı',
  gift_sent: 'Hediye gönderdi',
  purchase_completed: 'Coin satın aldı',
  purchase_tapped: 'Satın alma penceresini açtı',
  checkout_failed: 'Ödeme başarısız oldu',
  checkout_started: 'Ödemeyi başlattı',
  checkout_unavailable: 'Ödeme kullanılamıyor uyarısı',
  checkout_need_shown: 'Ödeme gereksinimi gösterildi',
  web_store_opened: 'Web mağazasını açtı',
  web_store_failed: 'Web mağazası açılamadı',
  vip_purchase_tapped: 'VIP satın almayı açtı',
  vip_purchase_completed: 'VIP satın aldı',
  vip_purchase_failed: 'VIP satın alma başarısız',
  vip_purchase_cancelled: 'VIP satın almayı iptal etti',
  vip_checkout_unavailable: 'VIP ödeme kullanılamıyor',
  topup_cta_tapped: 'Coin yükleme butonuna bastı',
  'coins.support_cta': 'Coin destek butonuna bastı',
  live_started: 'Canlı yayın başlattı',
  live_token_failed: 'Canlı yayın bağlantı anahtarı alınamadı',
  live_pk_invite: 'Canlı PK daveti gönderdi',
  live_cobroadcast_invite: 'Ortak yayın daveti gönderdi',
  live_cobroadcast_accept: 'Ortak yayın davetini kabul etti',
  live_connected: 'Canlı yayına bağlandı',
  live_connect_stalled: 'Canlı yayın bağlantısı takıldı',
  start_chat_shown: 'Sohbet başlat önerisi gösterildi',
  start_chat_tapped: 'Sohbet başlat önerisine bastı',
  start_chat_dismissed: 'Sohbet başlat önerisini kapattı',
  campaign_shown: 'Kampanya gösterildi',
  campaign_tapped: 'Kampanyaya tıkladı',
  web_linkout_shown: 'Dış bağlantı ekranı gösterildi',
  web_linkout_tap: 'Dış bağlantıya tıkladı',
  web_linkout_ecl: 'Harici bağlantı bilgisi açıldı',
  store_review_requested: 'Mağaza değerlendirmesi istedi',
  store_review_listing_opened: 'Mağaza sayfasını açtı',
  'integrity.attested': 'Cihaz bütünlüğü doğrulandı',
  'integrity.attest_failed': 'Cihaz bütünlüğü doğrulanamadı',
  'integrity.token_missing': 'Cihaz bütünlüğü anahtarı eksik',
};

export const META_LABELS: Record<string, string> = {
  kind: 'Tür',
  mediaCount: 'Medya',
  hasCaption: 'Açıklama',
  attachments: 'Ek',
  surface: 'Yer',
  quantity: 'Adet',
  coins: 'Coin',
  packageCode: 'Paket',
  referrer: 'Geldiği yer',
  query: 'Giriş linki parametresi',
  notice: 'Not',
  platform: 'Platform',
  code: 'Kod',
  plan: 'Plan',
  step: 'Adım',
  status: 'Durum',
  reason: 'Neden',
  screen: 'Ekran',
  target: 'Hedef',
  error: 'Hata',
  verdict: 'Sonuç',
};

export const CONTENT_TYPE_LABELS: Record<string, string> = {
  feed_post: 'Gönderi',
  feed_comment: 'Yorum',
  private_photo: 'Özel fotoğraf',
  story: 'Story',
  room_message: 'Oda mesajı',
  room_member: 'Oda üyesi',
  message: 'Mesaj',
  live_stream: 'Canlı yayın',
  user: 'Kullanıcı',
};

export const SCREENSHOT_SURFACE_LABELS: Record<string, string> = {
  call: 'Arama',
  chat: 'Sohbet',
  messages_inbox: 'Mesajlar girişi',
  messages_compose: 'Mesaj yazma',
  notifications: 'Bildirimler',
  private_photo_collection: 'Özel fotoğraf koleksiyonu',
  private_photo_detail: 'Özel fotoğraf detayı',
  private_photo_viewer: 'Özel fotoğraf görüntüleyici',
  app: 'Uygulama',
};

export function pageLabel(path: string | null | undefined): string {
  if (!path) return '—';
  const clean = path.split('?')[0] ?? path;
  if (PAGE_LABELS[clean]) return PAGE_LABELS[clean];
  const first = `/${clean.split('/').filter(Boolean)[0] ?? ''}`;
  const dynamic: Record<string, string> = {
    '/live': 'Canlı yayın',
    '/chat': 'Sohbet',
    '/u': 'Kullanıcı profili',
    '/post': 'Gönderi detayı',
    '/story': 'Story',
    '/rooms': 'Oda sohbeti',
    '/call': 'Arama',
    '/task': 'Görev detayı',
    '/private-photos': 'Özel fotoğraf',
    '/agency': 'Ajans paneli',
    '/agencies': 'Ajans profili',
    '/help': 'Destek talebi',
    '/announcements': 'Duyuru detayı',
    '/legal': 'Yasal metin',
    '/notification': 'Bildirim detayı',
    '/world-clock': 'Dünya saati',
    '/admin': 'Yönetim paneli',
    '/earnings': 'Kazanç',
    '/profile': 'Profil',
    '/settings': 'Ayarlar',
  };
  return dynamic[first] ?? clean;
}

export function actionLabel(name: string): string {
  return ACTION_LABELS[name] ?? `İşlem: ${name}`;
}

export function sourceLabel(source: string | null | undefined): string {
  if (source === 'web') return 'Site';
  if (source === 'app') return 'Uygulama';
  return source ?? '—';
}

export function metaText(metadata: Record<string, unknown> | null | undefined): string {
  if (!metadata) return '';
  return Object.entries(metadata)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([key, value]) => `${META_LABELS[key] ?? key}: ${String(value)}`)
    .join(' · ');
}

export function durationText(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || Number.isNaN(Number(ms))) return '';
  const seconds = Math.max(0, Math.round(Number(ms) / 1000));
  if (seconds < 60) return `${seconds} sn`;
  const minutes = Math.floor(seconds / 60);
  const rem = seconds % 60;
  if (minutes < 60) return rem ? `${minutes} dk ${rem} sn` : `${minutes} dk`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} sa ${rest} dk` : `${hours} sa`;
}

export function deviceText(row: {
  platform?: string | null;
  os_name?: string | null;
  os_version?: string | null;
  device_model?: string | null;
  app_version?: string | null;
  browser?: string | null;
}): string {
  const parts = [
    row.device_model,
    [row.os_name, row.os_version].filter(Boolean).join(' '),
    row.app_version ? `v${row.app_version}` : null,
    row.browser,
  ].filter(Boolean);
  if (parts.length > 0) return parts.join(' · ');
  return row.platform ?? '—';
}
