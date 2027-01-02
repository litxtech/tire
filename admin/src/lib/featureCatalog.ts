export type FeatureKind = 'tab' | 'segment' | 'screen' | 'button' | 'reward';
export type FeatureTab = 'discover' | 'messages' | 'notifications' | 'profile' | 'other';

export interface FeatureDef {
  key: string;
  label: string;
  description?: string;
  kind: FeatureKind;
  route?: string;
}

export interface FeatureGroup {
  id: string;
  tab: FeatureTab;
  title: string;
  subtitle?: string;
  icon: string;
  features: FeatureDef[];
}

export const MAIN_TABS: FeatureDef[] = [
  { key: 'tab.discover', label: 'Keşfet', kind: 'tab', description: 'Alt menüdeki Keşfet sekmesi' },
  { key: 'tab.messages', label: 'Mesajlar', kind: 'tab', description: 'Alt menüdeki Mesajlar sekmesi' },
  {
    key: 'tab.notifications',
    label: 'Bildirim zili',
    kind: 'tab',
    description: 'Bildirim zili ve bildirimler ekranı',
  },
  { key: 'tab.agency', label: 'Ajans', kind: 'tab', description: 'Alt menüdeki Ajans sekmesi', route: '/agency' },
  { key: 'tab.profile', label: 'Profil', kind: 'tab', description: 'Alt menüdeki Profil sekmesi' },
];

export const FEATURE_GROUPS: FeatureGroup[] = [
  {
    id: 'discover',
    tab: 'discover',
    title: 'Keşfet',
    subtitle: 'Ana sayfa görünümü, arama ve filtreler',
    icon: 'feed',
    features: [
      { key: 'discover.tab_feed', label: 'Akış görünümü', kind: 'tab', description: 'Kart akışı sekmesi' },
      { key: 'discover.tab_list', label: 'Liste görünümü', kind: 'tab', description: 'Liste sekmesi' },
      {
        key: 'discover.stories_tray',
        label: 'Hikâye şeridi (Akış)',
        kind: 'segment',
        description: 'Akış görünümünün üstündeki hikâye avatarları rayı',
      },
      {
        key: 'discover.stories_tray_people',
        label: 'Hikâye şeridi (Kişiler listesi)',
        kind: 'segment',
        description:
          'Kişiler sayfasında ülke bayraklarının üstündeki hikâye avatarları rayı; kapatınca yalnızca listeden gizlenir',
      },
      {
        key: 'discover.agency_tab',
        label: 'Ajanslar sekmesi',
        kind: 'tab',
        description: 'Keşfet listesinde kişi/ajans yüzey anahtarı',
      },
      {
        key: 'discover.agency_badge',
        label: 'Ajans rozeti',
        kind: 'tab',
        description: 'Keşfet kartlarında ve profil başlığında "Ajans" etiketi',
      },
      {
        key: 'discover.agency_search',
        label: 'Ajans arama önerisi',
        kind: 'button',
        description: 'Arama kutusunda birleşik Kişiler/Ajanslar önerisi ve ajans filtreleri',
      },
      {
        key: 'discover.most_searched',
        label: 'En Sevilenler rayı',
        kind: 'button',
        description:
          'Kişiler listesinin üstünde en sevilen profillerin küçük pencere rayını gösterir; kapatınca ray çizilmez, başlık ve görünürlük Yerleşim Stüdyosundan da yönetilir',
      },
{
        key: 'discover.vip_showcase',
        label: 'VIP Vitrini rayı',
        kind: 'button',
        description:
          'Kişiler listesinin üstünde VIP üyeleri öne çıkaran altın temalı yatay vitrin rayını gösterir; üye olmayanlara VIP satın alma daveti gösterilir',
      },
      { key: 'discover.create_post', label: 'Gönderi oluştur', kind: 'button', route: '/feed/new' },
      { key: 'discover.wealth', label: 'Zenginler kısayolu', kind: 'button', route: '/wealth' },
      { key: 'discover.gifts', label: 'Hediyeler kısayolu', kind: 'button', route: '/wealth?tab=gifts' },
      { key: 'discover.star', label: 'SIGO STAR kısayolu', kind: 'button', route: '/star' },
      { key: 'discover.coin_chip', label: 'Coin bakiyesi', kind: 'button', route: '/wallet' },
      { key: 'discover.search', label: 'Arama kutusu', kind: 'button' },
      { key: 'discover.country_chips', label: 'Ülke çipleri', kind: 'tab' },
      { key: 'discover.online_filter', label: 'Çevrimiçi filtresi', kind: 'tab' },
      { key: 'discover.price_filter', label: 'Fiyat filtresi', kind: 'tab' },
      { key: 'discover.vip_filters', label: 'VIP filtreleri', kind: 'tab' },
      {
        key: 'discover.activity_sections',
        label: 'Keşfet aktivite bölümleri',
        kind: 'segment',
        description:
          '"Yalnızca çevrimiçi" filtresi listeyi bitirdiğinde ekranın altında çevrimdışı ama son 7 günde görünmüş hesaplar 1/3/6 saat, bugün ve bu hafta başlıklarıyla listelenir. Son görülmesini gizleyen hesaplar çıkmaz; kapalıyken liste eski gibi boş biter.',
      },
      { key: 'discover.card_call', label: 'Karttan ara butonu', kind: 'button' },
      { key: 'discover.card_report', label: 'Karttan şikâyet butonu', kind: 'button' },
      { key: 'discover.card_admin', label: 'Karttan moderasyon butonu (yönetici)', kind: 'button' },
      {
        key: 'discover.card_ping',
        label: 'Kartta bağlantı (ms) rozeti',
        kind: 'button',
        description:
          'Kişiler kartlarının üst kenarında (pencere dışı), kullanıcının kendi cihazından ölçtüğü API gidiş-dönüş süresini ms sayısı ve sinyal çubuklarıyla gösterir; sayı ve çubuklar iyi=yeşil, orta=sarı, zayıf=kırmızı renktedir. Yalnızca çevrimiçi ve ölçümü 3 dakikadan taze kullanıcılarda çizilir; kapalıyken rozet görünmez ama ölçüm raporlanmaya devam eder.',
      },
      {
        key: 'discover.card_meta_chips',
        label: 'Kartta cinsiyet + coin/dk rozetleri',
        kind: 'button',
        description:
          'Kişiler kartının altında kişinin profilinde seçtiği cinsiyet ve dakikası başına coin ücreti çip olarak gösterilir. Cinsiyetini belirtmeyen hesapta cinsiyet çipi çizilmez; kapalıyken kart yalnızca isim, ülke ve arama butonuyla çizilir.',
      },
      { key: 'discover.world_clock', label: 'Dünya saati kısayolu', kind: 'button', route: '/world-clock' },
      {
        key: 'discover.campaign_banner',
        label: 'Kampanya bannerı panosu',
        kind: 'button',
        description: 'Keşfet başlığında dönen parıltılı kampanya bannerı',
      },
      {
        key: 'discover.platform_oversight',
        label: 'Platform sahibi denetimde bannerı',
        kind: 'button',
        description: 'Yönetici bir platform sahibi seçip denetim modunu açınca Keşfet başlığında çıkan banner',
      },
      {
        key: 'discover.live_stream_alert',
        label: 'Canlı yayın uyarı etiketi',
        kind: 'button',
        description:
          'Keşfet başlığının altında beliren yeni canlı yayın etiketi; kapatınca etiket çizilmez, "Canlı" sekmesi çalışmaya devam eder',
      },
      { key: 'discover.feed_categories', label: 'Akış kategori çubuğu', kind: 'segment' },
      {
        key: 'discover.category_all',
        label: 'Tümü kategorisi',
        kind: 'segment',
        description: 'Akış kategori rayındaki "Tümü" çipi',
      },
      {
        key: 'discover.category_video',
        label: 'Video kategorisi',
        kind: 'segment',
        description: 'Akış kategori rayındaki "Video" çipi',
      },
      {
        key: 'discover.category_photo',
        label: 'Fotoğraf kategorisi',
        kind: 'segment',
        description: 'Akış kategori rayındaki "Fotoğraf" çipi',
      },
      {
        key: 'discover.category_popular',
        label: 'Popüler kategorisi',
        kind: 'segment',
        description: 'Akış kategori rayındaki "Popüler" çipi',
      },
      {
        key: 'discover.category_private',
        label: 'Özel kategorisi',
        kind: 'segment',
        description: 'Akış kategori rayındaki "Özel" çipi (kısıtlı içerikte zaten gizlenir)',
      },
      {
        key: 'discover.live_chip',
        label: 'Yayın aç düğmesi (kategori rayı)',
        kind: 'button',
        route: '/live/go',
        description: 'Kategori rayındaki küçük "Yayın aç" / "Yayınım" düğmesi',
      },
      {
        key: 'discover.live_see_all',
        label: 'Tüm yayınlar düğmesi',
        kind: 'button',
        route: '/live',
        description: 'Kategori rayının sağındaki "Tüm yayınları gör" düğmesi',
      },
      {
        key: 'discover.admin_hidden',
        label: 'Gizlenen profiller / içerikler çipi (yönetici)',
        kind: 'button',
      },
      { key: 'discover.cover_picker', label: 'Keşfet kapağı seçici', kind: 'button', description: 'Profil önizlemede keşfet kartı kapak fotoğrafını seçme' },
    ],
  },
  {
    id: 'stories',
    tab: 'discover',
    title: 'Hikâyeler',
    subtitle: 'Keşfet şeridi, oynatıcı ve paylaşım akışı',
    icon: 'story',
    features: [
      {
        key: 'stories.enabled',
        label: 'Hikâye özelliği',
        kind: 'screen',
        route: '/story/composer',
        description:
          'Şerit, oynatıcı ve paylaşım tek anahtardan kapanır; kapalıyken hikâye ekranları açılmaz.',
      },
      {
        key: 'stories.text_tool',
        label: 'Metin ekleme butonu',
        kind: 'button',
        description: 'Hikâye düzenleyicinin alt araç çubuğundaki "Metin" butonunu gösterir',
      },
      {
        key: 'stories.location_tool',
        label: 'Konum ekleme butonu',
        kind: 'button',
        description: 'Hikâye düzenleyicinin alt araç çubuğundaki "Konum" butonunu gösterir',
      },
      {
        key: 'stories.link_tool',
        label: 'Bağlantı ekleme butonu',
        kind: 'button',
        description: 'Hikâye düzenleyicinin alt araç çubuğundaki "Bağlantı" butonunu gösterir',
      },
      {
        key: 'stories.store_sticker',
        label: 'Mağaza rozeti çıkartması',
        kind: 'button',
        description:
          'Yönetici hesaplarının hikâye düzenleyicisindeki "Mağaza" butonunu ve izleyicide mağaza rozeti çıkartmasını gösterir',
      },
      {
        key: 'stories.call_sticker',
        label: 'Ara düğmesi çıkartması',
        kind: 'button',
        description:
          'Hikâye düzenleyicisindeki "Ara" butonunu ve izleyicide "Ara" düğmesi çıkartmasını gösterir',
      },
      {
        key: 'stories.video_tool',
        label: 'Video çekme butonu',
        kind: 'button',
        description: 'Hikâye düzenleyicinin alt araç çubuğundaki "Video" butonunu gösterir',
      },
    ],
  },
  {
    id: 'messages',
    tab: 'messages',
    title: 'Mesajlar',
    subtitle: 'Sohbet listesi, aramalar ve sohbet işlemleri',
    icon: 'mail',
    features: [
      { key: 'messages.segment_chats', label: 'Sohbetler sekmesi', kind: 'segment' },
      { key: 'messages.segment_calls', label: 'Aramalar sekmesi', kind: 'segment', route: '/calls' },
      {
        key: 'messages.auto_message',
        label: 'Yeni kullanıcılara otomatik mesaj kısayolu',
        kind: 'button',
        route: '/settings/auto-message',
        description:
          'Mesajlar sayfasında Aramalar sekmesinin yanındaki "Oto mesaj" hapı; otomatik mesaj ekranını açar',
      },
      { key: 'messages.compose', label: 'Yeni sohbet butonu', kind: 'button', route: '/messages/compose' },
      {
        key: 'messages.bulk_send',
        label: 'Tüm erkeklere toplu mesaj',
        kind: 'button',
        route: '/messages/broadcast',
        description:
          'Kadın hesaplara Mesajlar sayfasında "Toplu mesaj" hapı ve tek dokunuşla son 30 günde aktif tüm erkeklere (gizli hesaplar dahil) mesaj gönderen ekran; 3 günde bir kullanılabilir',
      },
      { key: 'messages.menu', label: 'Menü butonu', kind: 'button' },
      { key: 'messages.recent', label: 'Son sohbetler şeridi', kind: 'segment' },
      {
        key: 'messages.friend_suggestions',
        label: 'Sigo önerileri şeridi',
        kind: 'segment',
        description: 'Mesajlar sekmesinin başındaki karşı cinsiyet kişi önerileri',
      },
      {
        key: 'messages.auto_match',
        label: 'Otomatik eşleşme odaları',
        kind: 'button',
        description:
          'DeepSeek en uygun çiftler için otomatik sohbet odası açar; kapatınca yeni oda, mesaj ve bildirim oluşmaz',
      },
      { key: 'messages.search', label: 'Sohbet arama', kind: 'button' },
      { key: 'messages.tab_archived', label: 'Arşivlenenler sekmesi', kind: 'tab' },
      { key: 'messages.select_mode', label: 'Seçim modu', kind: 'button' },
      { key: 'messages.action_pin', label: 'Sohbeti sabitle', kind: 'button' },
      { key: 'messages.action_mute', label: 'Sohbeti sessize al', kind: 'button' },
      { key: 'messages.action_archive', label: 'Sohbeti arşivle', kind: 'button' },
      { key: 'messages.action_unread', label: 'Okunmadı işaretle', kind: 'button' },
      { key: 'messages.action_delete', label: 'Sohbeti sil', kind: 'button' },
    ],
  },
  {
    id: 'notifications',
    tab: 'notifications',
    title: 'Bildirimler',
    subtitle: 'Bildirim listesi ve toplu işlemler',
    icon: 'activity',
    features: [
      { key: 'notifications.select_mode', label: 'Seç modu', kind: 'button' },
      { key: 'notifications.bulk_delete', label: 'Seçilenleri sil', kind: 'button' },
      { key: 'notifications.settings_button', label: 'Bildirim ayarları kısayolu', kind: 'button' },
      {
        key: 'notifications.settings_screen',
        label: 'Bildirim ayarları ekranı',
        kind: 'screen',
        route: '/notification-settings',
      },
      {
        key: 'notifications.profile_views',
        label: 'Profil ziyaret bildirimleri',
        kind: 'button',
        description: 'Profil ziyareti bildirimi ve push bildirimini açar/kapatır',
      },
    ],
  },
  {
    id: 'profile',
    tab: 'profile',
    title: 'Profil',
    subtitle: 'Profil başlığı, kısayollar ve içerik bölümleri',
    icon: 'users',
    features: [
      { key: 'profile.edit', label: 'Profili düzenle', kind: 'button', route: '/profile/edit' },
      { key: 'profile.friends', label: 'Arkadaşlar', kind: 'button', route: '/friends' },
      { key: 'profile.gift', label: 'Profilde hediye gönder', kind: 'button' },
      { key: 'profile.invite', label: 'Davet et', kind: 'button', route: '/invite' },
      { key: 'profile.support', label: 'Destek', kind: 'button', route: '/help' },
      { key: 'profile.admin', label: 'Yönetim paneli', kind: 'button', route: '/admin' },
      { key: 'profile.settings', label: 'Ayarlar', kind: 'button', route: '/settings' },
      { key: 'profile.buy_coins', label: 'Coin al', kind: 'button', route: '/wallet?tab=packages' },
      { key: 'profile.wallet', label: 'Cüzdan', kind: 'button', route: '/wallet' },
      { key: 'profile.wallet_button', label: 'Cüzdan düğmesi', kind: 'button', route: '/wallet' },
      { key: 'profile.tasks', label: 'Görevler', kind: 'button', route: '/tasks' },
      { key: 'profile.vip', label: 'VIP', kind: 'button', route: '/vip' },
      {
        key: 'profile.agency',
        label: 'Ajans erişimi',
        kind: 'button',
        route: '/agency',
        description: 'Ajans sekmesi ve ajans ekranları için genel anahtar; kapatılınca Ajans sekmesi gizlenir',
      },
      {
        key: 'profile.agency_panel',
        label: 'Profilde ajans paneli',
        kind: 'segment',
        description: 'Ajans kimliğinin profil sayfasında ajans kartı (logo, metrikler, üye ise yaratıcı listesi)',
      },
      { key: 'profile.private_photos', label: 'Özel fotoğraf vitrini', kind: 'segment' },
      { key: 'private_photos.new', label: 'Yeni satış oluştur', kind: 'button', route: '/private-photos/new' },
      {
        key: 'private_photos.collection',
        label: 'Koleksiyonum',
        kind: 'button',
        route: '/private-photos/collection',
      },
      { key: 'private_photos.sales', label: 'Satışlarım', kind: 'button', route: '/private-photos/sales' },
      { key: 'profile.level_card', label: 'Seviye kartı', kind: 'button', route: '/frames' },
      { key: 'profile.stats_strip', label: 'İstatistik şeridi', kind: 'segment' },
      { key: 'profile.activity_stats', label: 'Hareketlerim kartı', kind: 'segment' },
      { key: 'profile.star_section', label: 'STAR bölümü', kind: 'button', route: '/star' },
      { key: 'profile.posts', label: 'Gönderiler', kind: 'button' },
      { key: 'profile.preview_card', label: 'Profil kartı önizleme', kind: 'button' },
      { key: 'profile.avatar_cta', label: 'Profil fotoğrafı ekle kartı', kind: 'button', route: '/profile/edit' },
      { key: 'profile.verify_email', label: 'E-posta doğrulama uyarısı', kind: 'button' },
      { key: 'profile.tab_posts', label: 'Gönderiler sekmesi', kind: 'tab' },
      { key: 'profile.tab_hidden', label: 'Gizlenenler sekmesi', kind: 'tab' },
      { key: 'profile.tab_archived', label: 'Arşiv sekmesi', kind: 'tab' },
    ],
  },
  {
    id: 'preview-card',
    tab: 'profile',
    title: 'Profil Kartı',
    subtitle: 'Listeden ve profilden açılan profil önizleme kartı',
    icon: 'card',
    features: [
      { key: 'card.media_edit', label: 'Kart medyasını düzenle', kind: 'button' },
      { key: 'card.message', label: 'Mesaj gönder', kind: 'button' },
      { key: 'card.gift', label: 'Hediye gönder', kind: 'button' },
      { key: 'card.friend', label: 'Arkadaş ekle', kind: 'button' },
      { key: 'card.visit_profile', label: 'Profili görüntüle', kind: 'button' },
    ],
  },
  {
    id: 'wallet',
    tab: 'other',
    title: 'Cüzdan',
    subtitle: 'Cüzdan sekmeleri ve çekim işlemleri',
    icon: 'finance',
    features: [
      { key: 'wallet.screen', label: 'Cüzdan ekranı', kind: 'screen', route: '/wallet' },
      { key: 'wallet.tab_overview', label: 'Genel bakış sekmesi', kind: 'tab' },
      { key: 'wallet.tab_packages', label: 'Paketler sekmesi', kind: 'tab' },
      { key: 'wallet.tab_earned', label: 'Kazanılan sekmesi', kind: 'tab' },
      { key: 'wallet.tab_spent', label: 'Harcanan sekmesi', kind: 'tab' },
      { key: 'wallet.tab_withdraw', label: 'Çekim sekmesi', kind: 'tab' },
      { key: 'wallet.tab_documents', label: 'Belgeler sekmesi', kind: 'tab' },
      { key: 'wallet.tab_history', label: 'Geçmiş sekmesi', kind: 'tab' },
      {
        key: 'wallet.new_withdrawal',
        label: 'Yeni çekim talebi',
        kind: 'button',
        route: '/earnings/withdraw',
      },
      { key: 'wallet.manage_methods', label: 'Ödeme yöntemleri', kind: 'button', route: '/earnings/methods' },
      { key: 'wallet.kyc', label: 'KYC doğrulama', kind: 'button', route: '/earnings/kyc' },
      {
        key: 'wallet.withdrawals_all',
        label: 'Tüm çekim talepleri',
        kind: 'button',
        route: '/earnings/withdrawals',
      },
    ],
  },
  {
    id: 'calls',
    tab: 'other',
    title: 'Aramalar',
    subtitle: 'Arama geçmişi ve canlı görüşme kontrolleri',
    icon: 'calls',
    features: [
      { key: 'calls.screen', label: 'Arama geçmişi ekranı', kind: 'screen', route: '/calls' },
      { key: 'call.screen', label: 'Canlı görüşme ekranı', kind: 'screen', route: '/call/[id]' },
      { key: 'call.chat', label: 'Görüşme içi sohbet', kind: 'button' },
      { key: 'call.gift', label: 'Görüşme içi hediye', kind: 'button' },
      { key: 'call.coin_shop', label: 'Coin mağazası kısayolu', kind: 'button' },
      { key: 'call.minimize', label: 'Küçült', kind: 'button' },
      { key: 'call.flip', label: 'Kamera çevir', kind: 'button' },
      { key: 'call.camera', label: 'Kamera aç/kapat', kind: 'button' },
      { key: 'call.mic', label: 'Mikrofon aç/kapat', kind: 'button' },
      {
        key: 'calls.bonus_coin_notice',
        label: 'Görüşmede hediye coin uyarısı',
        kind: 'button',
        description:
          'Hediye kasasından yürüyen görüşmede arayan tarafa görüşme başına tek seferlik uyarı gönderir; kapatınca hiçbir bildirim yazılmaz',
      },
      {
        key: 'calls.welcome_minutes',
        label: 'Yeni üye hoş geldin dakikaları',
        kind: 'segment',
        description:
          'Yeni üyeye arayüzde hoş geldin dakikası rozeti, bandı ve görüşme içi bilgi satırı gösterilir; ücretlendirme muafiyeti sunucudaki welcome_call_settings ayarından yürür',
      },
      {
        key: 'calls.return_card',
        label: 'Kadın yayıncılara "Seni arayanlar" kartı',
        kind: 'button',
        description:
          'Kadın yayıncı uygulamaya döndüğünde kendisini arayıp ulaşamayanları (kaç kez ve ne zaman aradığıyla) gösteren dönüş kartı açılır; seçilen kişilere bildirimde "Ara" düğmesiyle geri dönüş bildirimi gönderilir. Kapatınca kart hiç gösterilmez ve bildirim gönderilemez',
      },
    ],
  },
  {
    id: 'live',
    tab: 'other',
    title: 'Canlı yayın',
    subtitle: 'Yayın ekranı, sohbet, hediye ve PK kontrolleri',
    icon: 'video',
    features: [
      { key: 'live.directory', label: 'Canlı yayın listesi', kind: 'screen', route: '/live' },
      { key: 'live.stage', label: 'Canlı yayın sahnesi', kind: 'screen', route: '/live/[id]' },
      { key: 'live.feed_windows', label: 'Keşfet ızgarasında yayın pencereleri', kind: 'segment' },
      { key: 'live.start', label: 'Yayın açma düğmesi', kind: 'button' },
      { key: 'live.chat', label: 'Yayın içi sohbet', kind: 'button' },
      { key: 'live.gift', label: 'Yayın içi hediye', kind: 'button' },
      { key: 'live.coin_shop', label: 'Coin mağazası kısayolu', kind: 'button' },
      { key: 'live.pk', label: 'PK (yayınlar arası yarış)', kind: 'button' },
      {
        key: 'live.cobroadcast',
        label: 'Ortak yayın (aynı odada iki yüz)',
        kind: 'button',
        description:
          'Yayıncı odadaki bir izleyiciyi ekrana alır; ödüller iki yayıncının kazanç cüzdanına yarı yarıya yazar',
      },
      {
        key: 'live.preview',
        label: 'Şerit içinde yayın önizlemesi',
        kind: 'button',
        description:
          'Keşfet şeridinde sabitlenen tek kart sessiz ve izleyici sayılmadan gerçek akışı oynatır',
      },
      {
        key: 'live.people_rail',
        label: 'Kişiler listesinde canlı yayın rayı',
        kind: 'button',
        description:
          'Kişi listesinin üstünde (En Sevilenler rayının üstünde) hikâye avatarından biraz küçük yuvarlak canlı yayın avatarları gösterir; kırmızı halka ve CANLI rozeti vardır, video önizlemesi yoktur, ekstra trafik oluşturmaz',
      },
      { key: 'live.camera', label: 'Kamera aç/kapat', kind: 'button' },
      { key: 'live.mic', label: 'Mikrofon aç/kapat', kind: 'button' },
    ],
  },
  {
    id: 'chat',
    tab: 'other',
    title: 'Sohbet',
    subtitle: 'Sohbet ekranı başlığı, eklentiler ve mesaj işlemleri',
    icon: 'mail',
    features: [
      { key: 'chat.screen', label: 'Sohbet ekranı', kind: 'screen', route: '/chat/[id]' },
      { key: 'chat.groups', label: 'Grup sohbetleri', kind: 'segment', route: '/rooms' },
      {
        key: 'chat.room_voice',
        label: 'Grup sesli sohbeti',
        kind: 'button',
        description:
          'Grup sohbetinin üstünde sesli sohbetteki katılımcıların modern avatarlarını gösterir; isteyen her üye tek dokunuşla katılır ve ayrılır',
      },
      {
        key: 'chat.room_voice_home',
        label: 'Ana sayfa sesli sohbeti (Genel Sesli Sohbet)',
        kind: 'button',
        description:
          'Ana sayfadaki Genel Sesli Sohbet rayını ve genel sesli sohbet odasını açar/kapatır; kapatılınca giriş tamamen kapanır ve aktif katılımcılar odadan çıkarılır',
      },
      {
        key: 'chat.room_voice_groups',
        label: 'Mesajlar / grup sesli sohbeti',
        kind: 'button',
        description:
          'Mesajlar ve grup sohbeti ekranındaki sesli sohbet şeridini ve grup sesli sohbet odalarını açar/kapatır; kapatılınca giriş tamamen kapanır ve aktif katılımcılar odalardan çıkarılır',
      },
      { key: 'chat.call', label: 'Arama butonu', kind: 'button' },
      { key: 'chat.actions_menu', label: 'Sohbet menüsü', kind: 'button' },
      { key: 'chat.search', label: 'Mesaj arama', kind: 'button' },
      { key: 'chat.media', label: 'Medya ekle', kind: 'button' },
      { key: 'chat.gift', label: 'Sohbete hediye gönder', kind: 'button' },
      {
        key: 'chat.stickers',
        label: 'Caps / çıkartmalar',
        kind: 'button',
        description: 'Sohbet girişindeki caps düğmesi, WhatsApp tarzı seçici, keşfet ve son kullanılanlar',
      },
      { key: 'chat.camera_photo', label: 'Kamera fotoğraf', kind: 'button' },
      { key: 'chat.camera_video', label: 'Kamera video', kind: 'button' },
      { key: 'chat.reply', label: 'Yanıtla', kind: 'button' },
      { key: 'chat.edit_message', label: 'Mesajı düzenle', kind: 'button' },
      { key: 'chat.forward', label: 'İlet', kind: 'button' },
      {
        key: 'chat.link_preview',
        label: 'Bağlantı önizleme kartı',
        kind: 'button',
        description: 'Sohbet balonunun altında görselli bağlantı kartı; bağlantı zaten tıklanabilir kalır',
      },
      { key: 'chat.delete_message', label: 'Mesajı sil', kind: 'button' },
      {
        key: 'chat.women_message_fee',
        label: 'Kadınlara ilk mesaj ücreti',
        kind: 'button',
        description:
          'Erkek hesabından kadın hesabına ilk mesaj 12 coin ile açılır; sonraki mesajlar ücretsizdir. Bakiye yetersizse coin satın alma sayfası alttan açılır',
      },
    ],
  },
  {
    id: 'feed',
    tab: 'other',
    title: 'Gönderi',
    subtitle: 'Gönderi oluşturma ve gönderi etkileşimleri',
    icon: 'feed',
    features: [
      { key: 'feed.new_screen', label: 'Gönderi oluşturma ekranı', kind: 'screen', route: '/feed/new' },
      { key: 'post.like', label: 'Beğen', kind: 'button' },
      { key: 'post.comment', label: 'Yorumlar', kind: 'button' },
      { key: 'post.share', label: 'Paylaş', kind: 'button' },
      { key: 'post.gift', label: 'Hediye gönder', kind: 'button' },
      { key: 'post.star', label: 'STAR puanla', kind: 'button' },
      { key: 'post.edit', label: 'Gönderiyi düzenle', kind: 'button' },
      { key: 'post.delete', label: 'Gönderiyi sil', kind: 'button' },
      { key: 'post.menu', label: 'Gönderi menüsü', kind: 'button' },
      { key: 'post.hide_profile', label: 'Profilden gizle / göster', kind: 'button' },
      { key: 'post.archive', label: 'Arşivle / arşivden çıkar', kind: 'button' },
      { key: 'post.report', label: 'Gönderiyi şikâyet et', kind: 'button' },
      { key: 'post.admin', label: 'Gönderi moderasyonu (yönetici)', kind: 'button' },
    ],
  },
  {
    id: 'friends',
    tab: 'other',
    title: 'Arkadaşlar',
    subtitle: 'Arkadaşlar ekranı sekmeleri',
    icon: 'users',
    features: [
      { key: 'friends.screen', label: 'Arkadaşlar ekranı', kind: 'screen', route: '/friends' },
      { key: 'friends.tab_friends', label: 'Arkadaşlar sekmesi', kind: 'tab' },
      { key: 'friends.tab_incoming', label: 'Gelen istekler sekmesi', kind: 'tab' },
      { key: 'friends.tab_outgoing', label: 'Gönderilen istekler sekmesi', kind: 'tab' },
      { key: 'friends.tab_viewers', label: 'Ziyaretçiler sekmesi', kind: 'tab' },
    ],
  },
  {
    id: 'wealth',
    tab: 'other',
    title: 'Haftalık Zenginler',
    subtitle: 'Sıralama sekmeleri',
    icon: 'trophy',
    features: [
      { key: 'wealth.screen', label: 'Zenginler ekranı', kind: 'screen', route: '/wealth' },
      { key: 'wealth.tab_wealth', label: 'Zenginler sekmesi', kind: 'tab' },
      { key: 'wealth.tab_gifts', label: 'Hediyeler sekmesi', kind: 'tab' },
    ],
  },
  {
    id: 'tasks',
    tab: 'other',
    title: 'Görevler',
    subtitle: 'Görev türleri ve davet kartı',
    icon: 'tasks',
    features: [
      { key: 'tasks.screen', label: 'Görevler ekranı', kind: 'screen', route: '/tasks' },
      { key: 'tasks.earn', label: 'Görev & Kazan bölümü', kind: 'segment' },
      { key: 'tasks.legacy', label: 'Eski görevler bölümü', kind: 'segment' },
      { key: 'tasks.invite', label: 'Davet kartı', kind: 'button', route: '/invite' },
    ],
  },
  {
    id: 'vip',
    tab: 'other',
    title: 'VIP',
    subtitle: 'VIP ekranları',
    icon: 'trophy',
    features: [
      { key: 'vip.screen', label: 'VIP ekranı', kind: 'screen', route: '/vip' },
      { key: 'vip.manage', label: 'Abonelik yönetimi', kind: 'button', route: '/vip/manage' },
      { key: 'vip.theme', label: 'VIP temaları', kind: 'button', route: '/vip/theme' },
    ],
  },
  {
    id: 'rewards',
    tab: 'other',
    title: 'Ödüller',
    subtitle: 'Yeni kullanıcı hediyeleri ve kampanyalar',
    icon: 'gift',
    features: [
      {
        key: 'rewards.welcome_bonus',
        label: 'Hoş geldin bonusu (60 coin)',
        kind: 'reward',
        description: 'Yeni kayıt olan kullanıcılara 60 bonus coin verir',
      },
      {
        key: 'rewards.first_avatar',
        label: 'İlk profil fotoğrafı ödülü (25 coin)',
        kind: 'reward',
        description: 'İlk profil fotoğrafını yükleyene 25 bonus coin verir',
      },
    ],
  },
  {
    id: 'onboarding',
    tab: 'other',
    title: 'Kayıt Sonrası',
    subtitle: 'Ödül vaat etmeden ilk etkileşime yönlendirme',
    icon: 'mail',
    features: [
      {
        key: 'onboarding.start_chat',
        label: 'Tanışma bandı',
        kind: 'segment',
        description:
          'İlk mesajını henüz göndermemiş yeni hesaplara Keşfet üstünde aktif kişilere mesaj yazma bandı gösterir',
      },
    ],
  },
  {
    id: 'store',
    tab: 'other',
    title: 'Mağaza ve Değerlendirme',
    subtitle: 'Görüşme sonrası mağaza içi yıldız istemi',
    icon: 'trophy',
    features: [
      {
        key: 'app.store_review_prompt',
        label: 'Görüşme sonrası değerlendirme istemi',
        kind: 'segment',
        description:
          'Tamamlanmış ve 90 saniyeyi aşan görüntülü görüşmeden sonra Play/App Store yıldız dialogunu ister; Android’de ayrıca coin satın alma kesinleştikten sonra da dener. 90 günde bir, yılda en fazla iki kez, tek defter üzerinden',
      },
    ],
  },
  {
    id: 'agency-panel',
    tab: 'other',
    title: 'Ajans Paneli',
    subtitle: 'Ajans panosu istatistikleri, görüşme içi satışlar, öneriler ve panel ekranları',
    icon: 'agency',
    features: [
      {
        key: 'agency.dashboard_stats',
        label: 'Pano istatistik kartları',
        kind: 'segment',
        description: 'Ajans panosundaki ekip, üye, davet, kazanç ve bakiye ölçü kartları',
      },
      {
        key: 'agency.dashboard_trend',
        label: 'Pano performans grafiği',
        kind: 'segment',
        description: 'Ajans panosundaki son 6 ay gelir/davet/nitelikli grafiği',
      },
      {
        key: 'agency.dashboard_wallets',
        label: 'Pano cüzdan kartı',
        kind: 'segment',
        description: 'Ajans panosundaki cüzdan bakiyeleri bölümü',
      },
      {
        key: 'agency.dashboard_plan',
        label: 'Pano komisyon planı kartı',
        kind: 'segment',
        description: 'Ajans panosundaki komisyon planı bölümü',
      },
      {
        key: 'agency.dashboard_countries',
        label: 'Pano ülke dağılımı kartı',
        kind: 'segment',
        description: 'Ajans panosundaki ülkelere göre davet/nitelikli dağılımı',
      },
      {
        key: 'agency.performance',
        label: 'Performans ekranı',
        kind: 'screen',
        route: '/agency/performance',
        description: 'Atıf ve nitelikli dönüşüm raporu',
      },
      {
        key: 'agency.call_sales',
        label: 'Görüşme içi satışlar ekranı',
        kind: 'screen',
        route: '/agency/call-sales',
        description: 'Üyelerin görüntülü görüşmede sattırdığı coin paketleri',
      },
      {
        key: 'agency.suggestions',
        label: 'Üretici önerileri ekranı',
        kind: 'screen',
        route: '/agency/suggestions',
        description: 'Ajanssız aktif kadın kullanıcılara davet listesi',
      },
      { key: 'agency.live', label: 'Canlı yayın izleme ekranı', kind: 'screen', route: '/agency/live' },
      { key: 'agency.earnings', label: 'Kazançlar ekranı', kind: 'screen', route: '/agency/earnings' },
      { key: 'agency.creators', label: 'İçerik üreticileri ekranı', kind: 'screen', route: '/agency/creators' },
      { key: 'agency.wallet', label: 'Ajans cüzdanı ekranı', kind: 'screen', route: '/agency/wallet' },
      { key: 'agency.payouts', label: 'Ödeme talepleri ekranı', kind: 'screen', route: '/agency/payouts' },
      { key: 'agency.team', label: 'Ekip ekranı', kind: 'screen', route: '/agency/team' },
      { key: 'agency.codes', label: 'Davet kodları ekranı', kind: 'screen', route: '/agency/codes' },
      { key: 'agency.campaigns', label: 'Kampanyalar ekranı', kind: 'screen', route: '/agency/campaigns' },
      { key: 'agency.settings', label: 'Ajans ayarları ekranı', kind: 'screen', route: '/agency/settings' },
    ],
  },
  {
    id: 'more-screens',
    tab: 'other',
    title: 'Diğer Ekranlar',
    subtitle: 'STAR, ajans, çerçeveler, davet ve destek',
    icon: 'frames',
    features: [
      { key: 'star.screen', label: 'SIGO STAR ekranı', kind: 'screen', route: '/star' },
      { key: 'frames.screen', label: 'Avatar çerçeveleri', kind: 'screen', route: '/frames' },
      { key: 'invite.screen', label: 'Davet ekranı', kind: 'screen', route: '/invite' },
      { key: 'agency.screen', label: 'Ajans ekranı', kind: 'screen', route: '/agency' },
      { key: 'agency.apply', label: 'Ajans başvurusu', kind: 'screen', route: '/agency/apply' },
      { key: 'help.screen', label: 'Yardım merkezi', kind: 'screen', route: '/help' },
      {
        key: 'support.quick',
        label: 'Hızlı destek bildirimi',
        kind: 'screen',
        route: '/help/report',
        description: 'Mesajlar başlığındaki Destek düğmesi, Keşfet başlığındaki Destek simgesi, ara sıra çıkan not ve hızlı bildirim ekranı',
      },
      { key: 'support.whatsapp', label: 'WhatsApp destek butonu', kind: 'button', description: 'Yardım merkezi ve ayarlardaki WhatsApp destek hattı' },
      { key: 'support.telegram', label: 'Telegram destek butonu', kind: 'button', description: 'Yardım merkezi ve ayarlardaki Telegram grup bağlantısı' },
      {
        key: 'app.network_speed',
        label: 'İnternet hızı göstergesi',
        kind: 'button',
        description: 'Kullanıcı kartlarında ve profil sayfasında karşı tarafın internet hızı (Mbps) ve bağlantı kalitesini gösteren küçük rozet',
      },
    ],
  },
  {
    id: 'profile-edit',
    tab: 'other',
    title: 'Profil Düzenleme',
    subtitle: 'Profil düzenleme ve doğrulama',
    icon: 'users',
    features: [
      { key: 'profile_edit.screen', label: 'Profil düzenleme ekranı', kind: 'screen', route: '/profile/edit' },
      {
        key: 'profile_edit.verification',
        label: 'Kimlik doğrulama başvurusu',
        kind: 'button',
        route: '/profile/verification',
      },
    ],
  },
  {
    id: 'settings',
    tab: 'other',
    title: 'Ayarlar',
    subtitle: 'Ayar satırları ve geçiş anahtarları',
    icon: 'settings',
    features: [
      { key: 'settings.screen', label: 'Ayarlar ekranı', kind: 'screen', route: '/settings' },
      { key: 'settings.language', label: 'Dil seçimi', kind: 'button', route: '/settings/language' },
      { key: 'settings.localization', label: 'Yerelleştirme tercihleri', kind: 'button', route: '/settings/localization' },
      {
        key: 'settings.publisher',
        label: 'Yayıncı olma başvurusu',
        kind: 'button',
        route: '/publisher',
        description:
          'Ayarlar > Dil/Bölge altındaki "Yayıncı olmak istiyorum" girişi; şartlar, 5 fotoğraf ve kripto ödeme bilgileri toplanır',
      },
      { key: 'settings.auto_message', label: 'Otomatik mesaj', kind: 'button', route: '/settings/auto-message' },
      {
        key: 'settings.caps',
        label: 'Caps (çıkartmalar)',
        kind: 'button',
        route: '/settings/stickers',
        description: 'Ayarlar > Caps ekranı: Kitaplığım ve Keşfet sekmeleri; paket oluştur/düzenle/sil, cap ekle/düzenle/sil, paylaş',
      },
      { key: 'settings.appearance', label: 'Görünüm', kind: 'button', route: '/settings/appearance' },
      { key: 'settings.sessions', label: 'Oturumlar', kind: 'button', route: '/settings/sessions' },
      {
        key: 'settings.info_requests',
        label: 'Bilgi talepleri',
        kind: 'button',
        route: '/info-requests',
        description: 'Yöneticinin istediği kimlik/banka beyanını kullanıcının gönderdiği ekran',
      },
      { key: 'settings.help', label: 'Yardım', kind: 'button', route: '/help' },
      {
        key: 'settings.rate_store',
        label: 'Mağazada puanla',
        kind: 'button',
        description:
          'Ayarlar ekranındaki mağaza sayfası kısayolu; native değerlendirme dialogundan bağımsızdır ve ödülle ilişkilendirilmez',
      },
      {
        key: 'settings.share_app',
        label: 'Uygulamayı paylaş',
        kind: 'button',
        route: '/settings/share-app',
        description:
          'Ayarlar ekranındaki uygulamayı paylaş sayfası: tanıtım görseli, özellikler, mağaza rozetleri ve paylaş düğmesi',
      },
      { key: 'settings.logout', label: 'Çıkış yap', kind: 'button' },
      { key: 'settings.call_vibration', label: 'Arama titreşimi', kind: 'button' },
      { key: 'settings.call_mini_window', label: 'Küçük pencere', kind: 'button' },
      { key: 'settings.call_dnd', label: 'Rahatsız etmeyin', kind: 'button' },
      { key: 'settings.call_incoming', label: 'Gelen aramalar', kind: 'button' },
      { key: 'settings.call_ringtone', label: 'Zil sesi', kind: 'button' },
      { key: 'settings.call_ringback', label: 'Arama tonu', kind: 'button' },
      { key: 'settings.call_system_settings', label: 'Sistem bildirim ayarları', kind: 'button' },
      { key: 'settings.push_wealth', label: 'Zenginler bildirimi', kind: 'button' },
      { key: 'settings.push_friends', label: 'Arkadaş bildirimi', kind: 'button' },
      {
        key: 'settings.notification_preferences',
        label: 'Bildirim tercihleri kısayolu',
        kind: 'button',
        route: '/notification-settings',
        description: 'Ayarlar sayfasındaki "Bildirim ayarları" satırını açar/kapatır',
      },
      { key: 'settings.blocked', label: 'Engellenen kullanıcılar', kind: 'button', route: '/safety/blocked' },
      { key: 'settings.reports', label: 'Şikâyetlerim', kind: 'button', route: '/safety/reports' },
      { key: 'settings.friends', label: 'Arkadaşlar kısayolu', kind: 'button', route: '/friends' },
      { key: 'settings.rich_badge', label: 'Zengin rozeti geçişi', kind: 'button' },
      { key: 'settings.legal', label: 'Tüm politikalar', kind: 'button', route: '/legal' },
      {
        key: 'settings.complaints',
        label: 'Şikâyet ve itirazlar',
        kind: 'button',
        route: '/legal/complaints-appeals',
      },
      { key: 'settings.delete_account', label: 'Hesabı sil', kind: 'button', route: '/settings/delete-account' },
      { key: 'settings.sign_in', label: 'Giriş yap', kind: 'button', route: '/login' },
      { key: 'settings.admin_checks', label: 'Bağlantı testi (yönetici)', kind: 'button' },
    ],
  },
];

export interface FlatFeature extends FeatureDef {
  groupId: string;
  groupTitle: string;
  tab: FeatureTab;
}

export const ALL_FEATURES: FlatFeature[] = [
  ...MAIN_TABS.map((feature) => ({
    ...feature,
    groupId: 'main-tabs',
    groupTitle: 'Alt Menü Sekmeleri',
    tab: 'discover' as FeatureTab,
  })),
  ...FEATURE_GROUPS.flatMap((group) =>
    group.features.map((feature) => ({
      ...feature,
      groupId: group.id,
      groupTitle: group.title,
      tab: group.tab,
    }))
  ),
];

export const FEATURE_BY_KEY: Record<string, FlatFeature> = Object.fromEntries(
  ALL_FEATURES.map((feature) => [feature.key, feature])
);

export const FEATURE_KIND_LABELS: Record<FeatureKind, string> = {
  tab: 'Sekme',
  segment: 'Alt sekme',
  screen: 'Ekran',
  button: 'Buton',
  reward: 'Ödül',
};
