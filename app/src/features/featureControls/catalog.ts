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
      { key: 'discover.card_call', label: 'Karttan ara butonu', kind: 'button' },
      { key: 'discover.card_report', label: 'Karttan şikâyet butonu', kind: 'button' },
      { key: 'discover.card_admin', label: 'Karttan moderasyon butonu (yönetici)', kind: 'button' },
      { key: 'discover.world_clock', label: 'Dünya saati kısayolu', kind: 'button', route: '/world-clock' },
      {
        key: 'discover.announcement_banner',
        label: 'Duyuru şeridi',
        kind: 'button',
        route: '/announcements',
        description: 'Keşfet ekranında ülke çiplerinin hemen üstünde çıkan 52 px duyuru bannerı',
      },
      {
        key: 'discover.announcement_center',
        label: 'Duyuru Merkezi ekranı',
        kind: 'screen',
        route: '/announcements',
        description: 'Yeni/Önemli/Tümü/Arşiv listesi ve Ayarlar girişi. Kapatınca merkez boş kalır; şerit kendi anahtarından çalışır.',
      },
      {
        key: 'discover.campaign_banner',
        label: 'Kampanya bannerı panosu',
        kind: 'button',
        description: 'Keşfet başlığında dönen parıltılı kampanya bannerı',
      },
      { key: 'discover.feed_categories', label: 'Akış kategori çubuğu', kind: 'segment' },
      {
        key: 'discover.admin_hidden',
        label: 'Gizlenen profiller / içerikler çipi (yönetici)',
        kind: 'button',
      },
      { key: 'discover.cover_picker', label: 'Keşfet kapağı seçici', kind: 'button', description: 'Profil önizlemede keşfet kartı kapak fotoğrafını seçme' },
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
      { key: 'messages.compose', label: 'Yeni sohbet butonu', kind: 'button', route: '/messages/compose' },
      { key: 'messages.menu', label: 'Menü butonu', kind: 'button' },
      { key: 'messages.recent', label: 'Son sohbetler şeridi', kind: 'segment' },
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
      { key: 'profile.tasks', label: 'Görevler', kind: 'button', route: '/tasks' },
      { key: 'profile.vip', label: 'VIP', kind: 'button', route: '/vip' },
      { key: 'profile.agency', label: 'Ajans kısayolu', kind: 'button', route: '/agency' },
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
      { key: 'chat.call', label: 'Arama butonu', kind: 'button' },
      { key: 'chat.actions_menu', label: 'Sohbet menüsü', kind: 'button' },
      { key: 'chat.search', label: 'Mesaj arama', kind: 'button' },
      { key: 'chat.media', label: 'Medya ekle', kind: 'button' },
      { key: 'chat.gift', label: 'Sohbete hediye gönder', kind: 'button' },
      { key: 'chat.camera_photo', label: 'Kamera fotoğraf', kind: 'button' },
      { key: 'chat.camera_video', label: 'Kamera video', kind: 'button' },
      { key: 'chat.reply', label: 'Yanıtla', kind: 'button' },
      { key: 'chat.edit_message', label: 'Mesajı düzenle', kind: 'button' },
      { key: 'chat.forward', label: 'İlet', kind: 'button' },
      { key: 'chat.delete_message', label: 'Mesajı sil', kind: 'button' },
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
      { key: 'support.whatsapp', label: 'WhatsApp destek butonu', kind: 'button', description: 'Yardım merkezi ve ayarlardaki WhatsApp destek hattı' },
      { key: 'support.telegram', label: 'Telegram destek butonu', kind: 'button', description: 'Yardım merkezi ve ayarlardaki Telegram grup bağlantısı' },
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
      { key: 'settings.auto_message', label: 'Otomatik mesaj', kind: 'button', route: '/settings/auto-message' },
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
