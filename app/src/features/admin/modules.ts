import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

/**
 * Yönetim merkezinin tek kataloğu.
 *
 * Hem modül kartları hem de admin ekranının en üstündeki geniş arama bu listeyi
 * okur; yeni ekranı buraya kaydetmek onu aranamabilir kılar. İzin ve rol
 * filtreleri `adminSearchEntries` içinde uygulanır.
 */

type IconName = ComponentProps<typeof Ionicons>['name'];

export interface AdminModule {
  key: string;
  title: string;
  description: string;
  icon: IconName;
  href: string;
  permissions: string[];
  roles?: string[];
  keywords: string;
}

/** Mobil Finansal Kontrol Merkezi'nin `?section=` ile açılabilen sekmeleri. */
const ADMIN_FINANCE_SECTIONS: readonly {
  key: string;
  label: string;
  keywords: string;
}[] = [
  { key: 'overview', label: 'Genel Bakış', keywords: 'özet overview dashboard' },
  { key: 'live', label: 'Canlı İşlemler', keywords: 'canlı live akış' },
  { key: 'income', label: 'Gelir Analizi', keywords: 'gelir income analiz' },
  { key: 'users', label: 'Kullanıcı Finansları', keywords: 'kullanıcı users finans bakiye' },
  { key: 'calls', label: 'Görüşme İşlemleri', keywords: 'görüşme arama calls' },
  { key: 'purchases', label: 'Coin Satışları', keywords: 'coin satış purchases satın alma' },
  { key: 'spending', label: 'Coin Harcamaları', keywords: 'harcama spending gider' },
  { key: 'agencies', label: 'Ajans Gelirleri', keywords: 'ajans agencies gelir' },
  { key: 'payments', label: 'Ödeme ve İadeler', keywords: 'ödeme iade payments refunds mahsup' },
  { key: 'ledger', label: 'Finansal İşlem Defteri', keywords: 'defter ledger işlem' },
  { key: 'reports', label: 'PDF Raporları', keywords: 'pdf rapor reports export dışa aktar' },
  { key: 'audit', label: 'Denetim Kayıtları', keywords: 'denetim audit log' },
];

export const ADMIN_MODULES: readonly AdminModule[] = [
  {
    key: 'today',
    title: 'Bugün',
    description: 'Bugün kim hangi paketi aldı? Canlı satın alım listesi',
    icon: 'today-outline',
    href: '/admin/finance-center?section=purchases&preset=today',
    permissions: ['finance.center.view'],
    keywords: 'today günlük bugünkü satış satın alma canlı liste',
  },
  {
    key: 'dashboard',
    title: 'Genel Bakış',
    description: 'Canlı kullanım ve finans özeti',
    icon: 'speedometer-outline',
    href: '/admin/dashboard',
    permissions: ['dashboard.view'],
    keywords: 'dashboard panel ana sayfa istatistik özet kpi rapor',
  },
  {
    key: 'ai-assistant',
    title: 'DeepSeek Asistan',
    description: 'Yönetim yapay zekâ yardımcısı: kişiler, sohbetler, çağrılar, işlemler ve eğitim',
    icon: 'sparkles-outline',
    href: '/admin/ai',
    permissions: ['dashboard.view'],
    keywords:
      'deepseek ai yapay zeka asistan chatgpt sohbet analiz eğitim hafıza kim kiminle konuştu kullanıcı hareketleri özet soru cevap öneri yanıt önerisi',
  },
  {
    key: 'platform-health',
    title: 'Platform Sağlığı',
    description: 'Supabase / LiveKit / Cloudflare kalan limitler, API bağlantıları, saldırı riski',
    icon: 'shield-checkmark-outline',
    href: '/admin/platform-health',
    permissions: ['platform.health'],
    keywords:
      'platform sağlık health kota limit supabase livekit cloudflare disk mb r2 worker alarm e-posta saldırı risk backend bağlantı',
  },
  {
    key: 'purchases',
    title: 'Satın Alımlar',
    description: 'Ödeme yapan kullanıcılar, yeni coin satışları ve temiz PDF',
    icon: 'cart-outline',
    href: '/admin/finance-center?section=purchases',
    permissions: ['finance.center.view'],
    keywords: 'purchases satın alım satış ödeme payment coin paketi pdf fatura işlem',
  },
  {
    key: 'users',
    title: 'Kullanıcılar',
    description: 'Hesap arama, detay ve işlemler',
    icon: 'people-outline',
    href: '/admin/users',
    permissions: ['users.view'],
    keywords: 'users kullanıcı üye hesap profil arama kullanıcı detayı raporu coin raporu',
  },
  {
    key: 'info-requests',
    title: 'Kripto / WhatsApp Talepleri',
    description:
      'Kullanıcılardan kripto adresi, WhatsApp numarası, kimlik veya banka bilgisi iste; gelenleri rehberde topla',
    icon: 'book-outline',
    href: '/admin/info-requests',
    permissions: ['users.info_requests.manage'],
    keywords:
      'kripto ödeme adresi talep usdt usdc tron ethereum polygon whatsapp numara telefon rehber kişiler directory iletişim kadın erkek toplu tek tek bilgi talebi payout adres cüzdan',
  },
  {
    key: 'user-map',
    title: 'Kullanıcı Haritası',
    description: 'Tüm hesaplar ülkelerine göre haritada, karakter avatarlarıyla',
    icon: 'map-outline',
    href: '/admin/user-map',
    permissions: ['users.view'],
    keywords: 'harita map konum lokasyon ülke nerede koordinat coğrafya kullanıcılar nerede',
  },
  {
    key: 'character-notices',
    title: 'Karakter Bildirimleri',
    description: 'Kullanıcı karakterine haber, duyuru ve istek kartı gönder',
    icon: 'chatbubble-ellipses-outline',
    href: '/admin/character-notices',
    permissions: ['users.view'],
    keywords: 'karakter bildirim bildirimleri notice haber duyuru istek mesaj pankart profil',
  },
  {
    key: 'problems',
    title: 'Sorunlu hesaplar',
    description: 'Şüpheli kayıtlar, cihaz kümeleri, silinen hesap arşivi',
    icon: 'alert-circle-outline',
    href: '/admin/problems',
    permissions: ['users.view'],
    keywords: 'sorunlu hesap şüpheli risk cihaz kümesi toplu kayıt emulatör geçici mail disposable silinen arşiv ban',
  },
  {
    key: 'auto-bans',
    title: 'Otomatik Banlananlar',
    description: 'Otomatik banlanan yayıncı ve hesapları gör, aktif et',
    icon: 'ban-outline',
    href: '/admin/auto-bans',
    permissions: ['users.view'],
    keywords: 'otomatik ban otomatik banlananlar auto ban yayıncı arayan cihaz aktif et tekrar aç arama kalıbı askı',
  },
  {
    key: 'user-mails',
    title: "Kullanıcı Mail'leri",
    description: 'E-posta ve telefon rehberi, tekli veya toplu mail gönderimi',
    icon: 'mail-outline',
    href: '/admin/user-mails',
    permissions: ['users.email.view'],
    keywords: 'kullanıcı mail mailler email e-posta telefon rehber toplu tekli gönder gönderim giriş sayısı son giriş',
  },
  {
    key: 'activity-leaders',
    title: 'Aktivite Liderleri',
    description: 'En çok mesaj atan, arama yapan ve paylaşan hesaplar',
    icon: 'stats-chart-outline',
    href: '/admin/activity-leaders',
    permissions: ['users.view'],
    keywords: 'aktivite liderleri sıralama en çok mesaj arama gönderi kısıtlama kota leaderboard',
  },
  {
    key: 'screenshot-attempts',
    title: 'Ekran Görüntüsü Denemeleri',
    description: 'Kim, ne zaman, kimin ekranını görüntülemeye çalıştı?',
    icon: 'camera-outline',
    href: '/admin/screenshot-attempts',
    permissions: ['users.view'],
    keywords: 'screenshot ekran görüntüsü capture ss deneme attempts',
  },
  {
    key: 'agencies',
    title: 'Ajans Programı',
    description: 'Başvurular, komisyonlar ve ödemeler',
    icon: 'briefcase-outline',
    href: '/admin/agencies',
    permissions: ['agencies.view'],
    keywords: 'ajans agencies başvuru komisyon plan ödeme payout partner',
  },
  {
    key: 'publishers',
    title: 'Sigo Yayıncıları',
    description: 'Başvurular, fotoğraflar, onay, bilgi talebi ve ödemeler',
    icon: 'videocam-outline',
    href: '/admin/publishers',
    permissions: ['publishers.view'],
    keywords: 'yayıncı yayıncılar publisher publishers başvuru onay fotoğraf fotoğraflar bilgi talebi ödeme payout kripto',
  },
  {
    key: 'kyc',
    title: 'Kimlik Doğrulama',
    description: 'KYC kuyruğu, belgeler ve kararlar',
    icon: 'id-card-outline',
    href: '/admin/kyc',
    permissions: ['kyc.view'],
    keywords: 'kyc kimlik doğrulama identity belge verification onay',
  },
  {
    key: 'finance',
    title: 'Finans ve Kazançlar',
    description: 'Satış, çekim ve komisyon',
    icon: 'trending-up-outline',
    href: '/admin/finance',
    permissions: ['finance.view'],
    keywords: 'finans finance satış ödemeler coin hareketleri iade gelir komisyon',
  },
  {
    key: 'earnings',
    title: 'Yaratıcı Kazançları',
    description: 'Canlı çekilebilir bakiye ve $50 eşiği',
    icon: 'wallet-outline',
    href: '/admin/earnings',
    permissions: ['withdrawals.view'],
    keywords: 'kazanç kazançlar çekim çekimler earnings withdrawals bakiye yaratıcı para çekme',
  },
  {
    key: 'finance-center',
    title: 'Finansal Kontrol Merkezi',
    description: 'Merkezi finansal raporlama, PDF ve denetim',
    icon: 'pie-chart-outline',
    href: '/admin/finance-center',
    permissions: ['finance.center.view'],
    keywords: 'finansal kontrol merkezi finance center muhasebe gelir gider defter ledger rapor pdf',
  },
  {
    key: 'coins',
    title: 'Coin ve Cüzdan',
    description: 'Paketler ve coin hareketleri',
    icon: 'cash-outline',
    href: '/admin/coins',
    permissions: ['coin_packages.view', 'finance.view'],
    keywords: 'coin paketleri cüzdan coin hareketleri ledger promo kampanya',
  },
  {
    key: 'banners',
    title: 'Kampanya Bannerları',
    description: 'Keşfet başlığında dönen parıltılı reklam panoları',
    icon: 'megaphone-outline',
    href: '/admin/banners',
    permissions: ['campaigns.view', 'campaigns.manage'],
    keywords: 'banner bannerlar kampanya reklam pano promotion campaign discover keşfet',
  },
  {
    key: 'levels',
    title: 'Seviyeler ve Çerçeveler',
    description: 'Eşikler, dağılım ve çerçeve mağazası',
    icon: 'diamond-outline',
    href: '/admin/levels',
    permissions: ['frames.view'],
    keywords: 'seviye seviyeler çerçeve çerçeveler frames levels eşik katalog',
  },
  {
    key: 'vip',
    title: 'VIP Yönetimi',
    description: 'Abonelikler, ürünler ve ayrıcalıklar',
    icon: 'sparkles-outline',
    href: '/admin/vip',
    permissions: ['vip.view', 'vip.manage'],
    keywords: 'vip abonelik ürünler ayrıcalıklar premium üyelik',
  },
  {
    key: 'calls',
    title: 'Görüşmeler',
    description: 'Arama, süre ve faturalama kayıtları',
    icon: 'videocam-outline',
    href: '/admin/calls',
    permissions: ['calls.view'],
    keywords: 'calls görüşme görüşmeler arama çağrı call süre faturalama',
  },
  {
    key: 'call-recordings',
    title: 'Görüşme Kayıtları',
    description: 'Kayıt alınacak kullanıcıları seçin; görüşmeleri izleyin ve indirin',
    icon: 'play-circle-outline',
    href: '/admin/call-recordings',
    permissions: ['calls.recordings.manage'],
    keywords:
      'görüşme kayıtları kayıt recording kaydet seçili kullanıcı indir izle video egress',
  },
  {
    key: 'call-package-sales',
    title: 'Görüşme İçi Satışlar',
    description: 'Görüntülü görüşme sırasında satılan coin paketleri: alıcı ve satışı yaptıran taraf',
    icon: 'bag-handle-outline',
    href: '/admin/call-package-sales',
    permissions: ['call_sales.view'],
    keywords:
      'görüşme içi satış satışlar paket coin paketi call package sales satıcı satışı yaptıran alıcı görüşme sırasında',
  },
  {
    key: 'live-calls',
    title: 'Görüntülü Görüşenler',
    description: 'Anlık görüntülü görüşmeleri izle ve denetle',
    icon: 'eye-outline',
    href: '/admin/live-calls',
    permissions: ['calls.view'],
    roles: ['super_admin', 'admin', 'moderator'],
    keywords: 'live calls canlı görüntülü izleme monitor yayın',
  },
  {
    key: 'feed',
    title: 'Keşfet ve Gönderiler',
    description: 'Gönderi moderasyonu ve limitler',
    icon: 'images-outline',
    href: '/admin/feed',
    permissions: ['feed.view'],
    keywords: 'feed keşfet gönderi gönderiler post akış moderasyon içerik',
  },
  {
    key: 'stories',
    title: 'Hikâyeler',
    description: '24 saatlik hikâye moderasyonu ve küresel limitler',
    icon: 'film-outline',
    href: '/admin/stories',
    permissions: ['story.view'],
    keywords: 'story stories hikâye hikayeler 24 saat segment izlenme yanıt beğeni konum moderasyon',
  },
  {
    key: 'star',
    title: 'SIGO STAR',
    description: 'Haftalık yarışma, ödül ve bütünlük',
    icon: 'star-outline',
    href: '/admin/star',
    permissions: ['star.view'],
    keywords: 'star yıldız puanlama puan yarışma contests öne çıkanlar bütünlük rozet',
  },
  {
    key: 'friends',
    title: 'Arkadaşlık Yönetimi',
    description: 'İstekler ve arkadaşlık kayıtları',
    icon: 'people-circle-outline',
    href: '/admin/friends',
    permissions: ['friends.view'],
    keywords: 'friends arkadaşlık istekler arkadaş kayıtları',
  },
  {
    key: 'moderation',
    title: 'Moderasyon',
    description: 'Şikâyet kuyruğu ve içerik kararları',
    icon: 'shield-outline',
    href: '/admin/moderation',
    permissions: ['reports.view', 'feed.view'],
    keywords: 'moderasyon şikayet şikâyet bildirim reports içerik karar',
  },
  {
    key: 'chats',
    title: 'Sohbet Görüşmeleri',
    description: 'Tüm sohbetleri ara; resimli ve videolu sohbetler ayrı sekmelerde',
    icon: 'chatbubbles-outline',
    href: '/admin/chats',
    permissions: ['chats.view'],
    keywords:
      'sohbet sohbetler sohbet görüşmeleri görüşme görüşmeler mesaj mesajlar chat chats conversation denetim sohbet denetimi resim resimli video videolu medya arama',
  },
  {
    key: 'platform-invites',
    title: 'Platform Yönlendirmesi',
    description: 'Telegram, WhatsApp, numara ve kullanıcı adı paylaşımı tespitleri',
    icon: 'shield-outline',
    href: '/admin/platform-invites',
    permissions: ['chats.view'],
    keywords:
      'sakıncalı platform yönlendirmesi platform dışı davet telegram whatsapp instagram numara telefon kullanıcı adı arama içi sohbet off platform invite',
  },
  {
    key: 'private-photos',
    title: 'Özel Fotoğraflar',
    description: 'Özel Koleksiyon ilanlarını ve içeriğini denetle',
    icon: 'image-outline',
    href: '/admin/private-photos',
    permissions: ['reports.view'],
    keywords: 'özel fotoğraf private collection ilan koleksiyon denetim içerik orijinal',
  },
  {
    key: 'task-earn',
    title: 'Görev Onayları',
    description: 'Bekleyen görev kanıtlarını incele ve coin yükle',
    icon: 'checkmark-done-outline',
    href: '/admin/task-earn',
    permissions: ['tasks.view'],
    keywords: 'task earn görev kazan kanıt inceleme onay itiraz risk rapor',
  },
  {
    key: 'tasks',
    title: 'Görevler ve Ödüller',
    description: 'Görev istatistikleri ve şüpheli ödüller',
    icon: 'ribbon-outline',
    href: '/admin/tasks',
    permissions: ['tasks.view'],
    keywords: 'tasks görev görevler ödül reward şüpheli davet tamamlama',
  },
  {
    key: 'invite',
    title: 'SIGO INVITE',
    description: 'Davet kampanyası, ödüller ve risk',
    icon: 'gift-outline',
    href: '/admin/invite',
    permissions: ['invite.view'],
    keywords: 'invite davet referans referral kampanya ödül risk',
  },
  {
    key: 'user-invites',
    title: 'Kullanıcı Davetleri',
    description: 'Davet koduyla gelen kullanıcılar, aktivite, coin ve paylaşım raporu',
    icon: 'documents-outline',
    href: '/admin/user-invites',
    permissions: ['invite.view'],
    keywords: 'kullanıcı davetleri invite davetli referans rapor pdf paylaşım coin aktivite silinen hesap',
  },
  {
    key: 'leaderboard',
    title: 'Haftalık Liderlik',
    description: 'Zenginler tablosu ve hafta arşivi',
    icon: 'trophy-outline',
    href: '/admin/leaderboard',
    permissions: ['wealth.view'],
    keywords: 'wealth zenginler liderlik sıralama leaderboard haftalık top arşiv',
  },
  {
    key: 'wallet-coins',
    title: 'Güncel Cüzdan Coin',
    description: 'Anlık bakiye sıralaması; kullanıcı bazında coin kaynağı ve PDF raporu',
    icon: 'wallet-outline',
    href: '/admin/wallet-coins',
    permissions: ['users.view', 'finance.view'],
    keywords: 'cüzdan coin bakiye anlık sıralama güncel kaynak provenance pdf hareket ledger balance wallet',
  },
  {
    key: 'fastcoin-inbox',
    title: 'Fastcoin',
    description: 'Yetkili satıcı gelen kutusu: alıcı sohbetleri, okunmamış uyarısı, açık sipariş (uygulama içi Destek kutusunda açılır)',
    icon: 'flash-outline',
    href: '/destek?channel=fastcoin',
    permissions: ['sellers.view', 'sellers.reply', 'sellers.orders', 'sellers.manage'],
    keywords:
      'fastcoin yetkili satıcı seller gelen kutusu mesaj sohbet sipariş coin yanıt uyarı inbox',
  },
  {
    key: 'official-broadcast',
    title: 'Sigo Toplu Mesaj',
    description: '@sigo hesabından tüm, filtreli veya seçili kullanıcılara gönderim',
    icon: 'megaphone-outline',
    href: '/admin/official/broadcast',
    permissions: ['official_messages.view'],
    keywords: 'sigo toplu mesaj broadcast kampanya kitlenine resmi hesap duyuru gönderim',
  },
  {
    key: 'announcements',
    title: 'Açılır Duyurular',
    description: 'Tam ekran duyuru kartları: metin, resim, video, bağlantı ve canlı önizleme',
    icon: 'megaphone-outline',
    href: '/admin/announcements',
    permissions: ['announcements.view'],
    keywords:
      'duyuru duyurular açılır duyuru popup announcement haber uyarı güncelleme duyuru ekranı modal tam ekran',
  },
  {
    key: 'notifications',
    title: 'Bildirim Yönetimi',
    description: 'Push cihazları ve gönderim kuyruğu',
    icon: 'notifications-outline',
    href: '/admin/notifications',
    permissions: ['notifications.view'],
    keywords: 'bildirim bildirimler notifications push cihaz gönderim kuyruğu',
  },
  {
    key: 'reports',
    title: 'Raporlar',
    description: 'Dönemsel platform raporu',
    icon: 'stats-chart-outline',
    href: '/admin/reports',
    permissions: ['dashboard.view'],
    keywords: 'rapor raporlar reports dönemsel platform istatistik',
  },
  {
    key: 'permissions',
    title: 'Admin Yetkileri',
    description: 'Yönetici rolleri ve izinler',
    icon: 'key-outline',
    href: '/admin/permissions',
    permissions: ['admins.manage'],
    keywords: 'admin yetkileri permissions yönetici roller izinler izin yetki',
  },
  {
    key: 'audit',
    title: 'İşlem Geçmişi',
    description: 'Denetim kaydı ve finans işlemleri',
    icon: 'receipt-outline',
    href: '/admin/audit',
    permissions: ['audit.view'],
    keywords: 'denetim denetim kayıtları audit log işlem geçmişi kayıt',
  },
  {
    key: 'features',
    title: 'Özellik Kontrolü',
    description: 'Uygulama özelliklerini canlı aç/kapat',
    icon: 'options-outline',
    href: '/admin/features',
    permissions: ['settings.view'],
    keywords: 'özellik özellikler features toggle feature flags aç kapat',
  },
  {
    key: 'oversight',
    title: 'Platform Sahibi Denetimi',
    description: 'Seçilen sahibi Keşfet bannerı ve soru odasıyla öne çıkar',
    icon: 'shield-checkmark-outline',
    href: '/admin/oversight',
    permissions: ['platform_oversight.view'],
    keywords: 'platform sahibi denetim denetimde oversight banner sahip soru oda endişe şikayet',
  },
  {
    key: 'call-effects',
    title: 'Görüşme Efektleri',
    description: 'Canlı kamera efektleri kataloğu; yeni efekt ekle, gizle, anında yayınla',
    icon: 'color-wand-outline',
    href: '/admin/call-effects',
    permissions: ['settings.manage'],
    keywords:
      'efekt efektler görüşme kamera filtre canlı katalog call effects camera filter live publish yayınla',
  },
  {
    key: 'settings',
    title: 'Sistem Ayarları',
    description: 'Platform, finans ve limitler',
    icon: 'settings-outline',
    href: '/admin/settings',
    permissions: ['settings.view'],
    keywords: 'ayarlar sistem ayarları settings platform finans limit fiyat',
  },
];

/**
 * Ana ekrandaki "Ekranlar" dizininin grupları. Sıra ekranda görünen sıradır;
 * `keys` içindeki sıra da grubun içindeki satır sırasıdır. Katalogda olup
 * hiçbir gruba yazılmayan bir ekran olursa "Diğer" grubunda sona düşer.
 */
export const ADMIN_MODULE_SECTIONS: readonly {
  key: string;
  title: string;
  icon: IconName;
  keys: readonly string[];
}[] = [
  {
    key: 'daily',
    title: 'Günlük Özet',
    icon: 'today-outline',
    keys: ['user-map', 'today', 'dashboard', 'platform-health', 'reports'],
  },
  {
    key: 'people',
    title: 'Kullanıcılar',
    icon: 'people-outline',
    keys: [
      'users',
      'kyc',
      'info-requests',
      'character-notices',
      'problems',
      'auto-bans',
      'user-mails',
      'activity-leaders',
      'screenshot-attempts',
      'friends',
      'wallet-coins',
    ],
  },
  {
    key: 'finance',
    title: 'Finans',
    icon: 'wallet-outline',
    keys: [
      'purchases',
      'call-package-sales',
      'finance-center',
      'finance',
      'earnings',
      'coins',
      'task-earn',
      'tasks',
      'leaderboard',
    ],
  },
  {
    key: 'content',
    title: 'İçerik ve Moderasyon',
    icon: 'shield-checkmark-outline',
    keys: [
      'feed',
      'stories',
      'moderation',
      'chats',
      'private-photos',
      'calls',
      'call-recordings',
      'live-calls',
      'fastcoin-inbox',
    ],
  },
  {
    key: 'growth',
    title: 'Büyüme ve Yayın',
    icon: 'trending-up-outline',
    keys: [
      'agencies',
      'publishers',
      'invite',
      'user-invites',
      'star',
      'vip',
      'levels',
      'banners',
      'official-broadcast',
      'announcements',
      'notifications',
    ],
  },
  {
    key: 'system',
    title: 'Sistem',
    icon: 'settings-outline',
    keys: ['features', 'call-effects', 'settings', 'permissions', 'audit', 'oversight'],
  },
];

export interface AdminModuleGroup {
  key: string;
  title: string;
  icon: IconName;
  modules: AdminModule[];
}

/** Görünür modülleri ekran dizini gruplarına ayırır; boş gruplar düşer. */
export function groupAdminModules(modules: AdminModule[]): AdminModuleGroup[] {
  const byKey = new Map(modules.map((module) => [module.key, module]));
  const used = new Set<string>();
  const groups: AdminModuleGroup[] = [];
  for (const section of ADMIN_MODULE_SECTIONS) {
    const items: AdminModule[] = [];
    for (const key of section.keys) {
      const module = byKey.get(key);
      if (!module) continue;
      used.add(key);
      items.push(module);
    }
    if (items.length > 0) {
      groups.push({ key: section.key, title: section.title, icon: section.icon, modules: items });
    }
  }
  const rest = modules.filter((module) => !used.has(module.key));
  if (rest.length > 0) {
    groups.push({ key: 'other', title: 'Diğer', icon: 'grid-outline', modules: rest });
  }
  return groups;
}

export interface AdminCatalogEntry {
  id: string;
  kind: 'page' | 'tab';
  title: string;
  description: string;
  keywords: string;
  icon: IconName;
  href: string;
}

/** Rol ve izinlere göre görünen modüller: ana ekrandaki kart ızgarası bunu çizer. */
export function visibleAdminModules(
  has: (permission: string) => boolean,
  role: string | undefined
): AdminModule[] {
  return ADMIN_MODULES.filter(
    (module) =>
      module.permissions.some((permission) => has(permission)) &&
      (!module.roles || module.roles.includes(role ?? ''))
  );
}

/** Arama kutusuna giren hedefler: kullanıcının görebildiği modüller + Finans Merkezi sekmeleri. */
export function adminSearchEntries(
  has: (permission: string) => boolean,
  role: string | undefined,
  deniedPermissions: readonly string[] = []
): AdminCatalogEntry[] {
  const visible = visibleAdminModules(has, role);
  const entries: AdminCatalogEntry[] = visible.map((module) => ({
    id: `page-${module.key}`,
    kind: 'page' as const,
    title: module.title,
    description: module.description,
    keywords: module.keywords,
    icon: module.icon,
    href: module.href,
  }));
  if (has('finance.center.view')) {
    for (const section of ADMIN_FINANCE_SECTIONS) {
      // Sekme tek tek kapatılabilir: yasaklı bölüm arama sonuçlarına da girmez.
      if (deniedPermissions.includes(`finance_center.tab.${section.key}`)) continue;
      entries.push({
        id: `tab-finance-center-${section.key}`,
        kind: 'tab' as const,
        title: section.label,
        description: 'Finansal Kontrol Merkezi',
        keywords: section.keywords,
        icon: 'pie-chart-outline',
        href: `/admin/finance-center?section=${section.key}`,
      });
    }
  }
  return entries;
}
