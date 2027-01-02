/**
 * Yönetim paneli global arama kataloğu.
 *
 * Paneldeki tüm sayfalar ve sayfa içi sekmeler burada tek yerde tanımlanır.
 * Görünürlük kuralları App.tsx (Guard) ve Layout.tsx (kenar çubuğu) ile
 * birebir aynı tutulmalıdır; aksi hâlde kullanıcıya erişemeyeceği bir sonuç
 * önerilebilir.
 */

export type GlobalSearchKind = 'page' | 'tab';

export interface GlobalSearchItem {
  id: string;
  kind: GlobalSearchKind;
  label: string;
  description: string;
  group: string;
  icon: string;
  path: string;
  keywords: string;
}

export interface RankedSearchItem {
  item: GlobalSearchItem;
  score: number;
}

type HasPermission = (permission: string) => boolean;
type Visible = (has: HasPermission, role: string) => boolean;

interface SearchTabDef {
  id: string;
  label: string;
  keywords?: string;
  visible?: Visible;
}

interface SearchPageDef {
  id: string;
  label: string;
  description: string;
  group: string;
  path: string;
  icon: string;
  keywords: string;
  visible: Visible;
  /** Sekme bağlantılarında kullanılacak sorgu parametresi (varsayılan: tab). */
  tabParam?: string;
  tabs?: SearchTabDef[];
}

const anyOf =
  (...permissions: string[]): Visible =>
  (has) =>
    permissions.some((permission) => has(permission));

const superAdminOnly: Visible = (has, role) => has('users.manage') && role === 'super_admin';

const liveCallsVisible: Visible = (has, role) =>
  has('calls.view') && ['super_admin', 'admin', 'moderator'].includes(role);

const walletCoinsVisible: Visible = (has) => has('users.view') && has('finance.view');

const SEARCH_PAGES: readonly SearchPageDef[] = [
  {
    id: 'page-command',
    label: 'Komuta Merkezi',
    description: 'Avatar rayları: anlık aktifler, harcayanlar, şikâyet ve destek, silinen hesaplar.',
    group: 'Genel',
    path: '/command',
    icon: 'compass',
    keywords:
      'komuta merkezi command rails avatar ray anlık aktif harcama şikayet destek silinen ülke yeni kayıt hızlı karar',
    visible: anyOf('users.view'),
  },
  {
    id: 'page-problem-accounts',
    label: 'Sorunlu Hesaplar',
    description: 'Kayıt çiftliği işaretleri, cihaz/alan adı kümeleri, izlemeye alma.',
    group: 'Genel',
    path: '/problem-accounts',
    icon: 'shield',
    keywords:
      'sorunlu hesap şüpheli kayıt çiftliği risk puanı cihaz kümesi emulatör disposable geçici mail izleme farm',
    visible: anyOf('users.view'),
  },
  {
    id: 'page-dashboard',
    label: 'Genel Bakış',
    description: 'Platformun seçilen dönemdeki gerçek kullanım ve finans verileri.',
    group: 'Genel',
    path: '/',
    icon: 'dashboard',
    keywords: 'dashboard panel ana sayfa istatistik özet kpi rapor genel bakış',
    visible: anyOf('dashboard.view'),
  },
  {
    id: 'page-today',
    label: 'Bugün',
    description: 'Bugün coin satın alan kullanıcılar ve günlük satış listesi.',
    group: 'Genel',
    path: '/today',
    icon: 'today',
    keywords: 'today günlük bugünkü satış satın alma canlı liste',
    visible: anyOf('finance.center.view'),
  },
  {
    id: 'page-purchases',
    label: 'Satın Alımlar',
    description: 'Ödeme yapan kullanıcılar, yeni coin satışları ve temiz PDF listesi.',
    group: 'Finans',
    path: '/purchases',
    icon: 'cart',
    keywords:
      'purchases satın alım satış ödeme ödemeler payment coin paketi pdf fatura makbuz işlem',
    visible: anyOf('finance.center.view'),
  },
  {
    id: 'page-ai',
    label: 'Yapay Zekâ',
    description: 'Canlı yönetim asistanı ve çeviri stüdyosu.',
    group: 'Genel',
    path: '/ai',
    icon: 'ai',
    keywords: 'ai yapay zeka yapay zekâ asistan assistant çeviri translation stüdyo studio',
    visible: anyOf('dashboard.view'),
    tabs: [
      { id: 'assistant', label: 'Asistan', keywords: 'ai sohbet chat hızlı komut' },
      { id: 'translation', label: 'Çeviri', keywords: 'translation localization dil metin' },
      { id: 'connection', label: 'Bağlantı', keywords: 'connection api model sağlayıcı ayar' },
    ],
  },
  {
    id: 'page-platform-health',
    label: 'Platform Sağlığı',
    description: 'Supabase / LiveKit / Cloudflare kalan limitler, API bağlantıları, alarm ve saldırı riski.',
    group: 'Genel',
    path: '/platform-health',
    icon: 'shield',
    keywords:
      'platform sağlık health kota limit supabase livekit cloudflare disk mb r2 worker alarm e-posta saldırı risk bağlantı',
    visible: anyOf('platform.health'),
  },
  {
    id: 'page-traffic',
    label: 'Trafik Kaynağı',
    description: 'Ziyaretçinin nereden geldiği: ChatGPT, Google, mağaza, direkt, sosyal kanallar.',
    group: 'Genel',
    path: '/traffic',
    icon: 'external',
    keywords:
      'traffic kaynak nereden geldi chatgpt ai assistant openai google organic referrer utm channel acquisition mağaza direct bot',
    visible: anyOf('activity.view'),
  },
  {
    id: 'page-activity',
    label: 'Ziyaretçiler',
    description: 'Sigo uygulaması ve sigochat.com için canlı ziyaretçi oturumları.',
    group: 'Genel',
    path: '/activity',
    icon: 'activity',
    keywords: 'activity visitors ziyaretçi trafik oturum analytics web site sigochat',
    visible: anyOf('activity.view'),
  },
  {
    id: 'page-users',
    label: 'Kullanıcılar',
    description: 'Arama, ülke, durum ve yaş doğrulamasına göre kullanıcıları bulun.',
    group: 'Kullanıcılar',
    path: '/users',
    icon: 'users',
    keywords:
      'users kullanıcı üye üyeler hesap hesaplar profil kullanıcı arama kullanıcı detayı kullanıcı raporu coin raporu ban askıya al',
    visible: anyOf('users.view'),
  },
  {
    id: 'page-user-mails',
    label: "Kullanıcı Mail'leri",
    description: 'Kullanıcıların e-posta, telefon, son giriş ve giriş sayısı rehberi; tekli ve toplu e-posta gönderimi.',
    group: 'Kullanıcılar',
    path: '/user-mails',
    icon: 'mail',
    keywords:
      'kullanıcı mail mailler email e-posta eposta telefon rehber kontaklar toplu mail tekli mail gönder gönderim outbox giriş sayısı son giriş',
    visible: anyOf('users.email.view'),
    tabs: [
      { id: 'directory', label: 'Rehber', keywords: 'rehber kişiler telefon e-posta liste' },
      {
        id: 'history',
        label: 'Gönderim Geçmişi',
        keywords: 'geçmiş gönderim outbox kuyruk sent failed',
        visible: anyOf('users.mail.send'),
      },
    ],
  },
  {
    id: 'page-device-accounts',
    label: 'Aynı Cihazdaki Hesaplar',
    description: 'Aynı cihazda birden fazla hesabı olan kullanıcılar ve otomatik banlananlar.',
    group: 'Kullanıcılar',
    path: '/device-accounts',
    icon: 'device',
    keywords:
      'aynı cihaz device cihaz hesaplar çoklu hesap multi account aynı cihazdaki hesaplar cihaz eşleşmesi ortak cihaz otomatik ban otomatik banlananlar auto ban',
    visible: anyOf('users.view'),
  },
  {
    id: 'page-ban-center',
    label: 'Ban Merkezi',
    description: 'Otomatik ban vakaları: banlı yayıncılar, neden banlandı, hesap hareketleri.',
    group: 'Kullanıcılar',
    path: '/bans',
    icon: 'policy',
    keywords:
      'ban merkezi otomatik ban banlananlar banlı yayıncı arama kalıbı cihaz banı gerekçe gönder banı aç auto ban call pattern device ban',
    visible: anyOf('users.view'),
  },
  {
    id: 'page-screenshot-attempts',
    label: 'Ekran Görüntüsü Denemeleri',
    description: 'Ekran görüntüsü almaya çalışan hesaplar.',
    group: 'Kullanıcılar',
    path: '/screenshot-attempts',
    icon: 'camera',
    keywords: 'screenshot ekran görüntüsü capture ss deneme denemeler attempts',
    visible: anyOf('users.view'),
  },
  {
    id: 'page-deleted-users',
    label: 'Silinen Kullanıcılar',
    description: 'Kurtarma arşivi; yalnızca süper admin erişir.',
    group: 'Kullanıcılar',
    path: '/deleted-users',
    icon: 'trash',
    keywords: 'deleted silinen kullanıcı arşiv kurtarma restore silme',
    visible: superAdminOnly,
  },
  {
    id: 'page-self-deleted-users',
    label: 'Hesabını Kendi Silenler',
    description: 'Kendi hesabını silen kullanıcıların kimlik, kayıt, etkinlik ve silme özetleri.',
    group: 'Kullanıcılar',
    path: '/self-deleted-users',
    icon: 'logout',
    keywords: 'self deleted kendi silen hesabını silen kullanıcı silme ayrılma etkinlik',
    visible: anyOf('self_deleted.view'),
  },
  {
    id: 'page-official',
    label: 'Sigo Hesabı',
    description: 'Resmî hesap, karşılama mesajı ve manuel mesaj gönderimi.',
    group: 'İçerik',
    path: '/official',
    icon: 'official',
    keywords: 'official resmi hesap sistem hesabı karşılama mesajı duyuru manuel mesaj',
    visible: anyOf('official_messages.view'),
  },
  {
    id: 'page-sellers',
    label: 'Yetkili Satıcılar',
    description:
      'Fastcoin gibi yetkili satıcı hesapları: gelen kutusu, sipariş onayı, paketler, ödeme yöntemleri, tanıtım ve ekip.',
    group: 'Finans',
    path: '/sellers',
    icon: 'pricing',
    keywords:
      'yetkili satıcı satıcılar seller sellers fastcoin fast coin teklif paket sipariş dekont gelen kutusu coin yükleme tanıtım promo',
    visible: anyOf('sellers.view', 'sellers.reply', 'sellers.orders', 'sellers.manage'),
    tabs: [
      { id: 'inbox', label: 'Gelen Kutusu', keywords: 'inbox gelen kutusu mesaj sohbet yanıt' },
      { id: 'orders', label: 'Siparişler', keywords: 'sipariş orders dekont onay iptal coin yükle' },
      { id: 'packages', label: 'Paketler', keywords: 'paket packages coin fiyat mağaza karşılaştırma' },
      { id: 'methods', label: 'Ödeme Yöntemleri', keywords: 'ödeme kart kripto banka transfer iban' },
      { id: 'promo', label: 'Kampanya', keywords: 'kampanya tanıtım promo toplu broadcast karşılama kuyruk cinsiyet seçili fiyat indirim' },
      { id: 'settings', label: 'Ayarlar & Ekip', keywords: 'ayar ekip üye yetkili yönetici metin' },
    ],
  },
  {
    id: 'page-tasks',
    label: 'Görev Yönetimi',
    description: 'Görev tanımları, ödül bütçeleri ve tamamlama istatistikleri.',
    group: 'Kullanıcılar',
    path: '/tasks',
    icon: 'tasks',
    keywords: 'tasks görev görevler ödül reward şüpheli davet tamamlama',
    visible: anyOf('tasks.view'),
    tabs: [
      { id: 'tasks', label: 'Görevler', keywords: 'task görev tanım' },
      { id: 'rewards', label: 'Ödül Kayıtları', keywords: 'reward ödül bütçe' },
      { id: 'invites', label: 'Şüpheli Davetler', keywords: 'invite davet flagged şüpheli' },
    ],
  },
  {
    id: 'page-task-earn',
    label: 'Görev & Kazan',
    description: 'Görev kanıt incelemesi, ödül ve risk yönetimi.',
    group: 'Kullanıcılar',
    path: '/task-earn',
    icon: 'tasks',
    keywords:
      'task earn görev kazan kanıt inceleme onay kampanya itiraz appeal risk davet referans rapor',
    visible: anyOf('tasks.view'),
    tabs: [
      { id: 'review', label: 'İnceleme', keywords: 'kanıt onay kuyruk review' },
      { id: 'tasks', label: 'Görevler', keywords: 'task görev' },
      { id: 'campaigns', label: 'Kampanyalar', keywords: 'campaign kampanya' },
      { id: 'appeals', label: 'İtirazlar', keywords: 'appeal itiraz' },
      { id: 'risk', label: 'Risk & Ödüller', keywords: 'risk ödül reward şüpheli' },
      { id: 'referrals', label: 'Davetler', keywords: 'referral davet' },
      { id: 'report', label: 'Rapor', keywords: 'report rapor istatistik' },
    ],
  },
  {
    id: 'page-packages',
    label: 'Coin Paketleri',
    description: 'Aktif/pasif durum, fiyat, coin ve bonus yönetimi.',
    group: 'Finans',
    path: '/packages',
    icon: 'package',
    keywords: 'coin paketleri packages paket fiyat bonus satın alma mağaza',
    visible: anyOf('coin_packages.view'),
  },
  {
    id: 'page-campaigns',
    label: 'Kampanyalar',
    description: 'Kampanya tıklamaları ve kampanyadan coin satın alanlar.',
    group: 'Finans',
    path: '/campaigns',
    icon: 'gift',
    keywords: 'kampanya kampanyalar campaign tıklama click satın alma coin banner',
    visible: anyOf('campaigns.view'),
  },
  {
    id: 'page-frames',
    label: 'Avatar Çerçeveleri',
    description: 'Seviye eşikleri, çerçeve kataloğu, coin fiyatları ve koleksiyonlar.',
    group: 'İçerik',
    path: '/frames',
    icon: 'frames',
    keywords: 'avatar çerçeve çerçeveler frames seviye levels katalog koleksiyon',
    visible: anyOf('frames.view'),
    tabs: [
      { id: 'frames', label: 'Çerçeveler', keywords: 'frame avatar katalog' },
      { id: 'levels', label: 'Seviyeler', keywords: 'level seviye eşik' },
    ],
  },
  {
    id: 'page-name-badges',
    label: 'Unvan ve Tikler',
    description: 'İsim yanında görünen özel unvan/tik tasarımları ve kullanıcıya atama.',
    group: 'İçerik',
    path: '/name-badges',
    icon: 'official',
    keywords: 'unvan tik rozet badge name badge tikler unvanlar isim yanı rozet oluştur',
    visible: anyOf('name_badges.view'),
  },
  {
    id: 'page-invite',
    label: 'SIGO INVITE',
    description: 'Davet kampanyası, aşama ödülleri, risk incelemesi ve ödül dağıtımı.',
    group: 'Finans',
    path: '/invite',
    icon: 'gift',
    keywords: 'invite davet referans referral kampanya ödül aşama',
    visible: anyOf('invite.view'),
    tabs: [
      { id: 'overview', label: 'Genel Bakış', keywords: 'özet overview' },
      { id: 'referrals', label: 'Davetler', keywords: 'referral davet' },
      { id: 'rewards', label: 'Ödüller', keywords: 'reward ödül' },
      { id: 'campaign', label: 'Kampanya', keywords: 'campaign kampanya aşama' },
    ],
  },
  {
    id: 'page-wallet-coins',
    label: 'Güncel Cüzdan Coin',
    description: 'Tüm kullanıcıların anlık coin bakiyeleri; en yüksekten en düşüğe, kaynak ve harcama dökümüyle.',
    group: 'Finans',
    path: '/wallet-coins',
    icon: 'wallet',
    keywords:
      'guncel cuzdan coin bakiye balance wallet anlik listes siralama yuksek dusuk kaynaq nereden geldi harcama kazan pdf yenileme auto refresh',
    visible: walletCoinsVisible,
  },
  {
    id: 'page-wealth',
    label: 'Haftalık Zenginler',
    description: 'Haftalık sıralama, arşiv ve ilk 10 bildirimleri.',
    group: 'İçerik',
    path: '/wealth',
    icon: 'trophy',
    keywords: 'wealth zenginler liderlik sıralama leaderboard haftalık top arşiv',
    visible: anyOf('wealth.view'),
  },
  {
    id: 'page-feed',
    label: 'Keşfet',
    description: '18+ paylaşım akışı, medya limitleri ve içerik moderasyonu.',
    group: 'İçerik',
    path: '/feed',
    icon: 'feed',
    keywords: 'feed keşfet gönderi gönderiler post akış moderasyon içerik',
    visible: anyOf('feed.view'),
  },
  {
    id: 'page-private-photos',
    label: 'Özel Fotoğraflar',
    description: 'Özel Koleksiyon ilanlarını inceleyin; akış görünürlüğü ve silme kararı verin.',
    group: 'İçerik',
    path: '/private-photos',
    icon: 'camera',
    keywords:
      'özel fotoğraf fotoğraflar private photos koleksiyon ilan ilanlar sil silme kaldır akış gizle incele',
    visible: anyOf('reports.view'),
  },
  {
    id: 'page-stories',
    label: 'Hikâyeler',
    description: '24 saatlik hikâyeler, izlenme/beğeni sayıları ve kaldırma işlemleri.',
    group: 'İçerik',
    path: '/stories',
    icon: 'story',
    keywords: 'story stories hikâye hikaye geçici içerik izlenme snap moderasyon',
    visible: anyOf('story.view'),
  },
  {
    id: 'page-star',
    label: 'SIGO STAR',
    description: 'İçerik puanlama, haftalık yarışmalar, ödüller ve bütünlük denetimi.',
    group: 'İçerik',
    path: '/star',
    icon: 'trophy',
    keywords:
      'star yıldız puanlama puan yarışma contests öne çıkanlar featured bütünlük rozet badge',
    visible: anyOf('star.view'),
    tabs: [
      { id: 'overview', label: 'Genel Bakış', keywords: 'özet overview' },
      { id: 'contests', label: 'Yarışmalar', keywords: 'contest yarışma' },
      { id: 'featured', label: 'Öne Çıkanlar', keywords: 'featured öne çıkan' },
      { id: 'moderation', label: 'Bütünlük', keywords: 'integrity bütünlük moderasyon' },
      { id: 'settings', label: 'Ayarlar & Rozetler', keywords: 'settings rozet badge ayar' },
    ],
  },
  {
    id: 'page-agencies',
    label: 'Ajans Programı',
    description: 'Kullanıcı kazanımı ve içerik üreticisi yönetimi; komisyonlar sunucuda hesaplanır.',
    group: 'İçerik',
    path: '/agencies',
    icon: 'shield',
    keywords:
      'ajans agencies ajanslar başvuru başvurular web başvuruları komisyon plan ödeme payout sahtecilik fraud partner',
    visible: anyOf('agencies.view'),
    tabs: [
      { id: 'overview', label: 'Genel Bakış', keywords: 'özet overview' },
      { id: 'applications', label: 'Başvurular', keywords: 'application başvuru' },
      { id: 'webApplications', label: 'Web Başvuruları', keywords: 'web partner başvuru' },
      { id: 'agencies', label: 'Ajanslar', keywords: 'agency ajans' },
      { id: 'plans', label: 'Komisyon Planları', keywords: 'plan komisyon' },
      {
        id: 'ledger',
        label: 'Komisyon Defteri',
        keywords: 'ledger defter komisyon',
        visible: anyOf('agencies.finance'),
      },
      {
        id: 'payouts',
        label: 'Ödemeler',
        keywords: 'payout ödeme ödemeler',
        visible: anyOf('agencies.payouts.manage'),
      },
      {
        id: 'profiles',
        label: 'Ödeme Profilleri',
        keywords: 'profile profil ödeme',
        visible: anyOf('agencies.payouts.manage'),
      },
      {
        id: 'fraud',
        label: 'Sahtecilik',
        keywords: 'fraud sahtecilik risk',
        visible: anyOf('agencies.fraud'),
      },
      {
        id: 'report',
        label: 'Raporlar',
        keywords: 'report rapor',
        visible: anyOf('agencies.finance'),
      },
      {
        id: 'audit',
        label: 'Denetim',
        keywords: 'audit denetim',
        visible: anyOf('agencies.audit.view'),
      },
      {
        id: 'settings',
        label: 'Ayarlar',
        keywords: 'settings ayar',
        visible: anyOf('agencies.settings'),
      },
    ],
  },
  {
    id: 'page-publishers',
    label: 'Sigo Yayıncıları',
    description:
      'Yayıncılık başvuruları, çalışma şartları, fotoğraflar ve kripto ödeme makbuzları.',
    group: 'Finans',
    path: '/publishers',
    icon: 'video',
    keywords:
      'yayıncı yayıncılar publisher publishers yayın başvuru şartlar fotoğraf kripto cüzdan ödeme payout makbuz itiraz onay mesaj duyuru official unvan',
    visible: anyOf('publishers.view'),
    tabs: [
      { id: 'queue', label: 'Başvurular', keywords: 'queue başvuru sıra' },
      {
        id: 'payouts',
        label: 'Ödeme Makbuzları',
        keywords: 'payout ödeme makbuz itiraz',
        visible: anyOf('publishers.view'),
      },
      {
        id: 'message',
        label: 'Yayıncıya Mesaj',
        keywords: 'mesaj yayıncı duyuru official publisher message',
        visible: anyOf('publishers.view'),
      },
      {
        id: 'settings',
        label: 'Program Ayarları',
        keywords: 'settings ayar şart fotoğraf sayısı',
      },
    ],
  },
  {
    id: 'page-policies',
    label: 'Politikalar',
    description: 'Gizlilik, kullanım şartları, çocuk güvenliği ve diğer yasal metinler.',
    group: 'Sistem',
    path: '/policies',
    icon: 'policy',
    keywords:
      'politika politikalar policies yasal hukuk gizlilik privacy terms şartlar kullanım çocuk güvenliği legal cms',
    visible: anyOf('legal.view'),
  },
  {
    id: 'page-announcements',
    label: 'Web Duyuruları',
    description: 'sigochat.com duyurular bölümü: yazılar, görseller, 17 dil çevirisi ve SEO puanı.',
    group: 'Sistem',
    path: '/announcements',
    icon: 'announcement',
    keywords:
      'duyuru duyurular announcement announcements haber haberler güncelleme rehber yazı blog web sitesi seo çeviri sitemap',
    visible: anyOf('announcements.view'),
  },
  {
    id: 'page-feature-intros',
    label: 'Özellik Tanıtımı',
    description: 'Keşfet Akış ve Kişiler içindeki önizlemeli özellik tanıtım pencereleri; canlı simülasyon.',
    group: 'İçerik',
    path: '/feature-intros',
    icon: 'feature',
    keywords:
      'özellik tanıtım tanıtımı feature intro pencereler duyuru önizleme youtube video resim akış kişiler simülasyon',
    visible: anyOf('feature_intros.view'),
  },
  {
    id: 'page-avatar-wardrobe',
    label: 'Karakter Gardırobu',
    description: 'Uygulama güncellemesi olmadan yayına alınan giysi, ayakkabı, saç ve sakal parçaları; manken üzerinde önizleme.',
    group: 'İçerik',
    path: '/avatar-wardrobe',
    icon: 'shirt',
    keywords:
      'karakter gardırop gardırobu avatar kıyafet giysi elbise ayakkabı terlik saç sakal parça katman önizleme yayınla',
    visible: anyOf('wardrobe.view'),
  },
  {
    id: 'page-pricing',
    label: 'Fiyat Limitleri',
    description: 'Kullanıcıların belirleyebileceği dakika başı coin aralığı.',
    group: 'Sistem',
    path: '/pricing',
    icon: 'pricing',
    keywords: 'fiyat pricing dakika ücreti limit aralık coin aralığı tarife',
    visible: anyOf('settings.view'),
  },
  {
    id: 'page-commission',
    label: 'Komisyon',
    description: 'Komisyon oranı yönetimi; oran değişiklikleri yeni görüşmelere uygulanır.',
    group: 'Finans',
    path: '/commission',
    icon: 'commission',
    keywords: 'komisyon commission oran oranlar görüşme yönetimi',
    visible: anyOf('finance.view'),
  },
  {
    id: 'page-finance-center',
    label: 'Finansal Kontrol Merkezi',
    description:
      'Merkezi finansal raporlama: işlem kayıtları, canlı akış, analiz, defter, PDF ve denetim.',
    group: 'Finans',
    path: '/finance-center',
    icon: 'finance',
    keywords:
      'finansal kontrol merkezi finance center muhasebe gelir gider defter ledger mutabakat rapor pdf',
    visible: anyOf('finance.center.view'),
    tabParam: 'section',
    tabs: [
      { id: 'overview', label: 'Genel Bakış', keywords: 'özet overview dashboard' },
      { id: 'live', label: 'Canlı İşlemler', keywords: 'canlı live akış' },
      { id: 'income', label: 'Gelir Analizi', keywords: 'gelir income analiz' },
      { id: 'users', label: 'Kullanıcı Finansları', keywords: 'kullanıcı users finans bakiye' },
      { id: 'calls', label: 'Görüşme İşlemleri', keywords: 'görüşme arama calls' },
      { id: 'purchases', label: 'Coin Satışları', keywords: 'coin satış purchases satın alma' },
      { id: 'spending', label: 'Coin Harcamaları', keywords: 'harcama spending gider' },
      { id: 'agencies', label: 'Ajans Gelirleri', keywords: 'ajans agencies gelir' },
      { id: 'payments', label: 'Ödeme ve İadeler', keywords: 'ödeme iade payments refunds mahsup' },
      { id: 'ledger', label: 'Finansal İşlem Defteri', keywords: 'defter ledger işlem' },
      { id: 'reports', label: 'PDF Raporları', keywords: 'pdf rapor reports export dışa aktar' },
      { id: 'audit', label: 'Denetim Kayıtları', keywords: 'denetim audit log' },
    ],
  },
  {
    id: 'page-finance',
    label: 'Finans',
    description: 'Satış, coin dağıtımı, harcama, komisyon ve çekim verileri.',
    group: 'Finans',
    path: '/finance',
    icon: 'finance',
    keywords: 'finans finance satış ödemeler coin hareketleri iade gelir komisyon özet',
    visible: anyOf('finance.view'),
    tabs: [
      { id: 'overview', label: 'Özet', keywords: 'genel bakış overview' },
      { id: 'payments', label: 'Ödemeler', keywords: 'payment ödeme satış' },
      { id: 'ledger', label: 'Coin Hareketleri', keywords: 'ledger coin defter hareket' },
      { id: 'commissions', label: 'Komisyon Kayıtları', keywords: 'commission komisyon' },
    ],
  },
  {
    id: 'page-earnings',
    label: 'Kazanç & Çekim',
    description: 'Kazanç kayıtları, canlı yaratıcı bakiyeleri ve para çekme talepleri.',
    group: 'Finans',
    path: '/earnings',
    icon: 'earnings',
    keywords:
      'kazanç kazançlar çekim çekimler earnings withdrawals para çekme payout bakiye yaratıcı',
    visible: anyOf('earnings.view', 'withdrawals.view'),
    tabs: [
      {
        id: 'live',
        label: 'Canlı Kazançlar',
        keywords: 'canlı live bakiye yaratıcı',
        visible: anyOf('withdrawals.view'),
      },
      {
        id: 'earnings',
        label: 'Kazanç Kayıtları',
        keywords: 'earnings kazanç kayıt',
        visible: anyOf('earnings.view'),
      },
      {
        id: 'withdrawals',
        label: 'Çekim Talepleri',
        keywords: 'withdrawals çekim talep',
        visible: anyOf('withdrawals.view'),
      },
    ],
  },
  {
    id: 'page-info-requests',
    label: 'Kimlik / Banka Talepleri',
    description: 'Kullanıcıdan kimlik veya banka bilgisi isteme kuyruğu; beyanları incele, kopyala, PDF al.',
    group: 'Kullanıcılar',
    path: '/info-requests',
    icon: 'kyc',
    keywords:
      'kimlik banka talebi bilgi talebi identity bank iban swift kisisel veri beyan form talep talepler inceleme kabul red iptal',
    visible: anyOf('users.info_requests.view'),
  },
  {
    id: 'page-kyc',
    label: 'KYC',
    description: 'Kimlik doğrulama kuyruğu, belgeler ve kararlar.',
    group: 'Kullanıcılar',
    path: '/kyc',
    icon: 'kyc',
    keywords: 'kyc kimlik doğrulama identity belge verification onay',
    visible: anyOf('kyc.view'),
  },
  {
    id: 'page-calls',
    label: 'Görüşmeler',
    description: 'Çağrı metaverisi, süre ve faturalama kayıtları.',
    group: 'İletişim',
    path: '/calls',
    icon: 'calls',
    keywords: 'calls görüşme görüşmeler arama çağrı call süre faturalama',
    visible: anyOf('calls.view'),
  },
  {
    id: 'page-call-recordings',
    label: 'Görüşme Kayıtları',
    description:
      'Kayıt için kullanıcı seçin; kullanıcının tüm görüşmelerini görün, kayıtları izleyin ve indirin.',
    group: 'İletişim',
    path: '/call-recordings',
    icon: 'recording',
    keywords:
      'görüşme kayıt kayıtları recording recordings ses görüntü video indir izle seç livekit egress kaydedilen kullanıcılar',
    visible: anyOf('calls.recordings.manage'),
  },
  {
    id: 'page-call-package-sales',
    label: 'Görüşme İçi Satışlar',
    description: 'Görüntülü görüşme sırasında satılan coin paketleri: alıcı, satışı yaptıran taraf, tutar.',
    group: 'İletişim',
    path: '/call-package-sales',
    icon: 'cart',
    keywords:
      'görüşme içi satış satışlar paket coin paketi call package sales satıcı satışı yaptıran alıcı görüşme sırasında paket sattıran',
    visible: anyOf('call_sales.view'),
  },
  {
    id: 'page-live-calls',
    label: 'Görüntülü Görüşenler',
    description: 'Şu anda görüntülü görüşen kullanıcılar; bir görüşmeyi seçip canlı izleyin.',
    group: 'İletişim',
    path: '/live-calls',
    icon: 'live',
    keywords: 'live calls canlı görüntülü izleme monitor yayın',
    visible: liveCallsVisible,
  },
  {
    id: 'page-chats',
    label: 'Sohbet Denetimi',
    description: 'Tüm kullanıcı sohbetlerini salt okunur okuyun; riskli kelimeleri dereceye göre tarayın.',
    group: 'İletişim',
    path: '/chats',
    icon: 'chat',
    keywords:
      'sohbet sohbetler chat chats mesaj mesajlar denetim audit inceleme küfür şantaj tehdit risk kelime kelimeler kullanıcı görüşme oda',
    visible: anyOf('chats.view'),
  },
  {
    id: 'page-reports',
    label: 'Şikayetler',
    description: 'Kullanıcı bildirimlerini inceleyin, sonucu ve notu kayıt altına alın.',
    group: 'Kullanıcılar',
    path: '/reports',
    icon: 'reports',
    keywords: 'şikayet şikâyet reports bildirim report moderasyon',
    visible: anyOf('reports.view'),
  },
  {
    id: 'page-localization',
    label: 'Yerelleştirme',
    description: 'Ülke ve dil yönetimi; yerelleştirme verileri.',
    group: 'Sistem',
    path: '/localization',
    icon: 'localization',
    keywords:
      'yerelleştirme ülke ülkeler dil diller localization locale çeviri countries languages',
    visible: anyOf('localization.view'),
    tabs: [
      { id: 'countries', label: 'Ülkeler', keywords: 'country countries ülke' },
      { id: 'languages', label: 'Diller', keywords: 'language languages dil' },
    ],
  },
  {
    id: 'page-designer',
    label: 'Yerleşim Stüdyosu',
    description: 'Butonları sürükleyerek taşı, gizle, adlandır ve tasarımı yayınla.',
    group: 'Sistem',
    path: '/designer',
    icon: 'drag',
    keywords:
      'yerleşim tasarım designer layout stüdyo buton sürükle taşı gizle isim rename banner pencere avatar sekme yayınla',
    visible: anyOf('layout.view'),
    tabs: [
      { id: 'discover', label: 'Keşfet', keywords: 'anasayfa keşfet Discover' },
      { id: 'profile', label: 'Profil', keywords: 'profil avatar kapak' },
      { id: 'tabs', label: 'Alt Menü', keywords: 'sekme tab bar menü' },
    ],
  },
  {
    id: 'page-features',
    label: 'Özellik Kontrolü',
    description: 'Uygulamadaki sekme, ekran ve özellikleri aç/kapat.',
    group: 'Sistem',
    path: '/features',
    icon: 'toggle',
    keywords: 'özellik özellikler features toggle feature flags aç kapat simülasyon',
    visible: anyOf('settings.view'),
    tabs: [
      { id: 'sim', label: 'Simülasyon', keywords: 'simulation sim önizleme özellik' },
      { id: 'on', label: 'Açık Özellikler', keywords: 'aktif açık enabled' },
      { id: 'off', label: 'Kapalı Özellikler', keywords: 'pasif kapalı disabled' },
    ],
  },
  {
    id: 'page-settings',
    label: 'Ayarlar',
    description: 'Merkezi platform ayarları, finans parametreleri ve yöneticiler.',
    group: 'Sistem',
    path: '/settings',
    icon: 'settings',
    keywords:
      'ayarlar sistem ayarları settings platform yönetici yöneticiler güvenlik finans parametreleri admin mfa izinler yetkiler',
    visible: anyOf('settings.view'),
    tabs: [
      { id: 'platform', label: 'Platform', keywords: 'sistem genel ayar' },
      { id: 'finance', label: 'Finans Parametreleri', keywords: 'finans komisyon çekim limit' },
      {
        id: 'members',
        label: 'Yöneticiler',
        keywords: 'admin yönetici üye ekip',
        visible: anyOf('admins.manage'),
      },
      {
        id: 'security',
        label: 'Güvenlik',
        keywords: 'güvenlik security mfa oturum',
        visible: anyOf('admins.manage'),
      },
    ],
  },
  {
    id: 'page-audit',
    label: 'Denetim Kaydı',
    description: 'Kritik işlemlerin değiştirilemez denetim kayıtları.',
    group: 'Sistem',
    path: '/audit',
    icon: 'audit',
    keywords: 'denetim denetim kayıtları audit log kayıt işlem geçmişi',
    visible: anyOf('audit.view'),
    tabs: [
      { id: 'admin', label: 'Yönetici İşlemleri', keywords: 'admin yönetici audit' },
      { id: 'finance', label: 'Finans İşlemleri', keywords: 'finance finans audit' },
    ],
  },
];

/**
 * Kullanıcının yetkisine göre erişebileceği tüm sayfa ve sekmeleri düz listede döndürür.
 */
export function listSearchItems(has: HasPermission, role: string): GlobalSearchItem[] {
  const items: GlobalSearchItem[] = [];
  for (const page of SEARCH_PAGES) {
    if (!page.visible(has, role)) continue;
    items.push({
      id: page.id,
      kind: 'page',
      label: page.label,
      description: page.description,
      group: page.group,
      icon: page.icon,
      path: page.path,
      keywords: page.keywords,
    });
    for (const tab of page.tabs ?? []) {
      if (tab.visible && !tab.visible(has, role)) continue;
      const param = page.tabParam ?? 'tab';
      items.push({
        id: `${page.id}-${tab.id}`,
        kind: 'tab',
        label: tab.label,
        description: page.label,
        group: page.group,
        icon: page.icon,
        path: `${page.path}?${param}=${encodeURIComponent(tab.id)}`,
        keywords: tab.keywords ?? '',
      });
    }
  }
  return items;
}

/* ------------------------------------------------------------------ */
/* Normalizasyon, eşleştirme ve sıralama                              */
/* ------------------------------------------------------------------ */

const TR_CHAR_MAP: Record<string, string> = {
  İ: 'i',
  I: 'i',
  ı: 'i',
  Ş: 's',
  ş: 's',
  Ğ: 'g',
  ğ: 'g',
  Ü: 'u',
  ü: 'u',
  Ö: 'o',
  ö: 'o',
  Ç: 'c',
  ç: 'c',
  Â: 'a',
  â: 'a',
  Î: 'i',
  î: 'i',
  Û: 'u',
  û: 'u',
};

/** Tek karakteri Türkçe duyarsız arama için normalize eder (uzunluk korunur). */
function normalizeChar(char: string): string {
  const mapped = TR_CHAR_MAP[char];
  if (mapped) return mapped;
  const lower = char.toLowerCase();
  if (lower >= 'a' && lower <= 'z') return lower;
  if (lower >= '0' && lower <= '9') return lower;
  const base = lower.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (base.length === 1 && base >= 'a' && base <= 'z') return base;
  return ' ';
}

/** Türkçe karakter ve büyük/küçük harf duyarsız arama metni üretir. */
export function normalizeSearchText(value: string): string {
  let out = '';
  for (let index = 0; index < value.length; index += 1) {
    out += normalizeChar(value[index]);
  }
  return out.replace(/\s+/g, ' ').trim();
}

/** Token'ın bir metindeki eşleşme puanı. */
function matchToken(haystack: string, token: string): number {
  if (!haystack || !token) return 0;
  if (haystack === token) return 100;
  const index = haystack.indexOf(token);
  if (index === 0) return 88;
  if (index > 0) {
    return haystack[index - 1] === ' ' ? 74 : 55;
  }
  if (token.length < 3) return 0;
  // Kelime baş harfleri eşleşmesi: örn. "fkm" -> "finansal kontrol merkezi"
  const initials = haystack
    .split(' ')
    .filter(Boolean)
    .map((word) => word[0])
    .join('');
  return initials.startsWith(token) ? 20 : 0;
}

export function scoreSearchItem(item: GlobalSearchItem, query: string): number {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return 0;
  const tokens = normalizedQuery.split(' ').filter(Boolean);
  if (tokens.length === 0) return 0;

  const label = normalizeSearchText(item.label);
  const fields: { text: string; weight: number }[] = [
    { text: label, weight: 3 },
    { text: normalizeSearchText(item.keywords), weight: 1.35 },
    { text: normalizeSearchText(item.description), weight: 1 },
    { text: normalizeSearchText(item.group), weight: 1 },
    { text: normalizeSearchText(item.path.replace(/[/?=&-]/g, ' ')), weight: 0.55 },
  ];

  let score = 0;
  for (const token of tokens) {
    let best = 0;
    for (const field of fields) {
      const value = matchToken(field.text, token) * field.weight;
      if (value > best) best = value;
    }
    if (best <= 0) return 0;
    score += best;
  }

  if (label === normalizedQuery) score += 220;
  else if (label.startsWith(normalizedQuery)) score += 90;
  else if (tokens.length === 1 && label.split(' ').some((word) => word.startsWith(tokens[0]))) {
    score += 45;
  }
  if (tokens.length > 1 && label.includes(normalizedQuery)) score += 50;
  if (label.startsWith(tokens[0])) score += 18;
  if (item.kind === 'page') score += 6;
  return score;
}

export function searchCatalog(items: GlobalSearchItem[], query: string): RankedSearchItem[] {
  if (!normalizeSearchText(query)) return [];
  const ranked: RankedSearchItem[] = [];
  for (const item of items) {
    const score = scoreSearchItem(item, query);
    if (score > 0) ranked.push({ item, score });
  }
  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.item.kind !== b.item.kind) return a.item.kind === 'page' ? -1 : 1;
    return a.item.label.localeCompare(b.item.label, 'tr');
  });
  return ranked;
}

/** Eşleşen karakter aralıklarını vurgulamak için metni parçalara böler. */
export function splitHighlight(
  text: string,
  query: string,
): { text: string; match: boolean }[] {
  const tokens = normalizeSearchText(query).split(' ').filter(Boolean);
  if (!text || tokens.length === 0) return [{ text, match: false }];

  const normalizedChars: string[] = [];
  for (let index = 0; index < text.length; index += 1) {
    normalizedChars.push(normalizeChar(text[index]));
  }
  const flags: boolean[] = new Array(text.length).fill(false);

  for (const token of tokens) {
    for (let start = 0; start <= normalizedChars.length - token.length; start += 1) {
      let matched = true;
      for (let offset = 0; offset < token.length; offset += 1) {
        if (normalizedChars[start + offset] !== token[offset]) {
          matched = false;
          break;
        }
      }
      if (matched) {
        for (let offset = 0; offset < token.length; offset += 1) {
          flags[start + offset] = true;
        }
      }
    }
  }

  if (!flags.some(Boolean)) return [{ text, match: false }];

  const parts: { text: string; match: boolean }[] = [];
  let buffer = text[0];
  let current = flags[0];
  for (let index = 1; index < text.length; index += 1) {
    if (flags[index] === current) {
      buffer += text[index];
    } else {
      parts.push({ text: buffer, match: current });
      buffer = text[index];
      current = flags[index];
    }
  }
  parts.push({ text: buffer, match: current });
  return parts;
}
