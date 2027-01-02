/**
 * Yerleşim Stüdyosu kataloğu — uygulamanın
 * `app/src/features/appLayout` modülünün yönetici panelindeki aynası.
 *
 * Üç kopya geleneği (featureCatalog.ts gibi): sunucu yapıyı doğrular ama
 * öğeleri bilmez, uygulama haritaları çizer, bu katalog editöre neyin
 * nerede olduğunu anlatır. Yeni bir buton eklendiğinde üçüncü bir yere de
 * ihtiyaç yoktur: uygulama derlemesi haritaya girdiği anda çalışır; buraya
 * eklenmesi editörde görünür kılınır.
 *
 * `seq` alanı kritik: uygulamanın haritasındaki yazılış sırasıyla birebir
 * aynı olmalıdır. Belgede kayıt olmayan bir öğe uygulamada kod sırasını
 * kullanır; burada farklı sıra verilirse editör, yöneticiye yayınlanmamış
 * bir fark gibi görünür.
 */

export type LayoutScreen = 'tabs' | 'discover' | 'profile' | 'call';
export type LayoutPlace = 'flow' | 'float';
export type LayoutSize = 'sm' | 'md' | 'lg';
export type LayoutShape =
  | 'default'
  | 'pill'
  | 'circle'
  | 'card'
  | 'strip'
  | 'window'
  | 'tile'
  | 'chip'
  | 'compact'
  | 'wide';

export interface LayoutFloatPos {
  x: number;
  y: number;
  w?: number;
}

export interface LayoutNode {
  key: string;
  screen: LayoutScreen;
  zone: string;
  order: number;
  visible: boolean;
  place: LayoutPlace;
  size?: LayoutSize;
  shape?: LayoutShape;
  labelTr?: string;
  labelEn?: string;
  float?: LayoutFloatPos;
}

export interface LayoutDoc {
  version: number;
  nodes: LayoutNode[];
}

export const EMPTY_LAYOUT_DOC: LayoutDoc = { version: 1, nodes: [] };

export interface ScreenDef {
  id: LayoutScreen;
  label: string;
  hint: string;
}

export const LAYOUT_SCREENS: ScreenDef[] = [
  { id: 'discover', label: 'Keşfet', hint: 'Ana ekran: başlık kısayolları, akış arayüzü, kategori rayı, banner ve filtre çipleri' },
  { id: 'profile', label: 'Profil', hint: 'Kapak başlığı kısayolları ve bölüm yığını' },
  { id: 'call', label: 'Görüntülü Görüşme', hint: 'Canlı görüşmedeki coin, üst kontroller ve alt mesaj/ses/hediye butonları; değişiklikler görüşme sürerken anında uygulanır' },
  { id: 'tabs', label: 'Alt Menü', hint: 'Ekranların altında yüzen sekme kapsülü' },
];

export interface ZoneDef {
  id: string;
  label: string;
  hint: string;
  /** Akış ekseni: canvas ve uygulama aynı doğrultuda dizer. */
  axis: 'row' | 'column';
  /**
   * Uygulama bu bölge için bir AKIŞ kabı çiziyor mu? Kapak hayır: orada yalnız
   * avatar serbest dolaşır. Akış kabı olmayan bir bölgeye alınan öğe
   * uygulamada hiçbir yere çizilmez, bu yüzden editör o bölgeleri sunmaz.
   */
  flow?: boolean;
}

export const LAYOUT_ZONES: Record<LayoutScreen, ZoneDef[]> = {
  discover: [
    { id: 'brand', label: 'Marka satırı', hint: 'Logo ve başlığın sol tarafı', axis: 'row' },
    { id: 'top_actions', label: 'Üst aksiyonlar', hint: 'STAR, Destek, bakiye çipi gibi sağ üst kısayollar', axis: 'row' },
    { id: 'quick', label: 'Hızlı kısayollar', hint: 'Bildirim kısayolu', axis: 'row' },
    { id: 'hero', label: 'Kampanya alanı', hint: 'Kampanya banner kartının yuvası', axis: 'row' },
    { id: 'strip', label: 'Şeritler', hint: 'Duyuru şeridi ve ajans yüzeyi', axis: 'column' },
    { id: 'rail', label: 'Kişi rayı', hint: 'Kişiler/Ajanslar/Yeni rayındaki kısayollar', axis: 'row' },
    { id: 'filters', label: 'Filtre çipleri', hint: 'Ülke çipleri ve VIP filtre', axis: 'row' },
    { id: 'feed', label: 'Akış üstü', hint: 'Akış görünümündeki arama satırı ve hikâye şeridi', axis: 'column' },
    { id: 'categories', label: 'Kategori rayı', hint: 'Akış görünümündeki kategori çipleri ve Yayın aç', axis: 'row' },
  ],
  profile: [
    { id: 'cover', label: 'Kapak', hint: 'Kapak fotoğrafı ve avatarın serbest alanı', axis: 'row', flow: false },
    { id: 'header', label: 'Kapak kısayolları', hint: 'Kapak fotoğrafının üstündeki cam düğmeler', axis: 'row' },
    { id: 'sections', label: 'Bölüm yığını', hint: 'Cüzdan, hızlı erişim, seviye, STAR kartları', axis: 'column' },
  ],
  call: [
    { id: 'header', label: 'Sol üst bilgi', hint: 'Coin çipi ve arama bilgileri; serbest bırakılanlar görüşme ekranında yüzer', axis: 'row' },
    { id: 'top', label: 'Sağ üst kontroller', hint: 'Küçült, bildir, kamera çevir, kamera ve bitir düğmeleri', axis: 'row' },
    { id: 'bottom', label: 'Alt kontroller', hint: 'Mesaj çubuğu, ses ve hediye düğmeleri', axis: 'row' },
  ],
  tabs: [
    { id: 'bar', label: 'Sekme kapsülü', hint: 'Alt menüdeki sekmeler ve sırası', axis: 'row' },
  ],
};

/**
 * Uygulamanın akış kabı çizdiği bölgeler. Editör bir öğeyi yalnızca buralaya
 * bırakabilir; dışındaki bir bölgeye yazılan kayıt uygulamada çizilmez.
 */
export function flowZones(screen: LayoutScreen): ZoneDef[] {
  return LAYOUT_ZONES[screen].filter((zone) => zone.flow !== false);
}

export type ElementKind =
  | 'tab'
  | 'icon'
  | 'chip'
  | 'banner'
  | 'strip'
  | 'card'
  | 'grid'
  | 'list'
  | 'avatar';

export interface LayoutElementDef {
  key: string;
  screen: LayoutScreen;
  zone: string;
  /** Uygulamadaki haritadaki yazılış sırası (varsayılan düzen). */
  seq: number;
  labelTr: string;
  labelEn: string;
  kind: ElementKind;
  /** Canvas üzerindeki tahmini kutu (yüzde; çarpışma çözümü bunu kullanır). */
  box: { w: number; h: number };
  /** Serbest (yüzen) konuma alınabilir mi? */
  floatable: boolean;
  /** Görünür metni var mı? Yoksa yeniden adlandırma erişilebilirlik etiketine işler. */
  renamable: boolean;
  /** Gizlenebilir mi? Avatar gibi çekirdek öğelerde kapalıdır. */
  hideable?: boolean;
  sizes?: LayoutSize[];
  shapes?: LayoutShape[];
  /** Uygulamanın yabancı ekranda çizebildiği ekranlar (portable.tsx aynası). */
  movesTo?: LayoutScreen[];
  /** Hedef ekranda düşeceği bölge. */
  moveToZone?: string;
  /** Yalnızca bu bölgelerde çizilebilen öğeler (ör. akış görünümü). */
  zones?: string[];
  hint?: string;
  glyph: string;
}

const SIZES: LayoutSize[] = ['sm', 'md', 'lg'];
const BUTTON_SHAPES: LayoutShape[] = ['default', 'pill', 'circle', 'compact'];
const CARD_SHAPES: LayoutShape[] = ['card', 'window', 'tile', 'strip', 'wide'];

export const LAYOUT_ELEMENTS: LayoutElementDef[] = [
  // ---------------------------------------------------------------- Alt menü
  {
    key: 'tab.discover',
    screen: 'tabs',
    zone: 'bar',
    seq: 0,
    labelTr: 'Keşfet sekmesi',
    labelEn: 'Discover tab',
    kind: 'tab',
    box: { w: 22, h: 9 },
    floatable: false,
    renamable: true,
    shapes: BUTTON_SHAPES,
    sizes: SIZES,
    hint: 'Sıra, ad, simge ve görünürlük alt menüyü olduğu gibi değiştirir.',
    glyph: '🧭',
  },
  {
    key: 'discover.tab_feed',
    screen: 'tabs',
    zone: 'bar',
    seq: 1,
    labelTr: 'Akış sekmesi',
    labelEn: 'Feed tab',
    kind: 'tab',
    box: { w: 22, h: 9 },
    floatable: false,
    renamable: true,
    shapes: BUTTON_SHAPES,
    sizes: SIZES,
    glyph: '📰',
  },
  {
    key: 'discover.create_post',
    screen: 'tabs',
    zone: 'bar',
    seq: 2,
    labelTr: 'Paylaş (yeni gönderi)',
    labelEn: 'Create post',
    kind: 'tab',
    box: { w: 22, h: 9 },
    floatable: false,
    renamable: true,
    shapes: BUTTON_SHAPES,
    sizes: SIZES,
    hint: 'Ortadaki eylem sekmesi; sekmeler arasında taşınabilir.',
    glyph: '➕',
  },
  {
    key: 'tab.messages',
    screen: 'tabs',
    zone: 'bar',
    seq: 3,
    labelTr: 'Mesajlar sekmesi',
    labelEn: 'Messages tab',
    kind: 'tab',
    box: { w: 22, h: 9 },
    floatable: false,
    renamable: true,
    shapes: BUTTON_SHAPES,
    sizes: SIZES,
    glyph: '💬',
  },
  {
    key: 'tab.agency',
    screen: 'tabs',
    zone: 'bar',
    seq: 4,
    labelTr: 'Ajans sekmesi',
    labelEn: 'Agency tab',
    kind: 'tab',
    box: { w: 22, h: 9 },
    floatable: false,
    renamable: true,
    shapes: BUTTON_SHAPES,
    sizes: SIZES,
    hint: 'Profildeki ajans düğmesinin yerini alan alt menü sekmesi.',
    glyph: '💼',
  },
  {
    key: 'tab.profile',
    screen: 'tabs',
    zone: 'bar',
    seq: 5,
    labelTr: 'Profil sekmesi',
    labelEn: 'Profile tab',
    kind: 'tab',
    box: { w: 22, h: 9 },
    floatable: false,
    renamable: true,
    shapes: BUTTON_SHAPES,
    sizes: SIZES,
    glyph: '👤',
  },

  // ------------------------------------------------------------------ Keşfet
  {
    key: 'discover.brand',
    screen: 'discover',
    zone: 'brand',
    seq: 0,
    labelTr: 'Sigo logosu',
    labelEn: 'Sigo logo',
    kind: 'chip',
    box: { w: 30, h: 7 },
    floatable: true,
    renamable: false,
    hint: 'Marka satırı boş kalırsa kısayollar sağa yaslanmaya devam eder.',
    glyph: 'Sigo',
  },
  {
    key: 'discover.star',
    screen: 'discover',
    zone: 'top_actions',
    seq: 1,
    labelTr: 'SIGO STAR düğmesi',
    labelEn: 'SIGO STAR button',
    kind: 'icon',
    box: { w: 16, h: 9 },
    floatable: true,
    renamable: true,
    sizes: SIZES,
    shapes: BUTTON_SHAPES,
    movesTo: ['profile'],
    moveToZone: 'header',
    glyph: '⭐',
  },
  {
    key: 'discover.support',
    screen: 'discover',
    zone: 'top_actions',
    seq: 0.5,
    labelTr: 'Destek simgesi',
    labelEn: 'Support icon',
    kind: 'icon',
    box: { w: 10, h: 9 },
    floatable: true,
    renamable: true,
    sizes: SIZES,
    shapes: BUTTON_SHAPES,
    movesTo: ['profile'],
    moveToZone: 'header',
    hint: 'SIGO STAR yanındaki yuvarlak destek simgesi; hızlı destek bildirim ekranını açar.',
    glyph: '🎧',
  },
  {
    key: 'discover.whatsapp',
    screen: 'discover',
    zone: 'top_actions',
    seq: 0.7,
    labelTr: 'WhatsApp destek simgesi',
    labelEn: 'WhatsApp support icon',
    kind: 'icon',
    box: { w: 10, h: 9 },
    floatable: true,
    renamable: true,
    sizes: SIZES,
    shapes: BUTTON_SHAPES,
    hint: 'Destek simgesinin yanındaki yeşil WhatsApp hattı; bölge sorumlusuna yazar.',
    glyph: '💬',
  },
  {
    key: 'discover.coin_chip',
    screen: 'discover',
    zone: 'top_actions',
    seq: 2,
    labelTr: 'Bakiye çipi',
    labelEn: 'Balance chip',
    kind: 'chip',
    box: { w: 24, h: 9 },
    floatable: true,
    renamable: true,
    sizes: SIZES,
    shapes: BUTTON_SHAPES,
    hint: 'Coin bakiyesini gösteren çip; dokununca yükleme sayfasını açar.',
    movesTo: ['profile'],
    moveToZone: 'header',
    glyph: '🪙',
  },
  {
    key: 'discover.campaign_banner',
    screen: 'discover',
    zone: 'hero',
    seq: 3,
    labelTr: 'Kampanya bannerı',
    labelEn: 'Campaign banner',
    kind: 'banner',
    box: { w: 92, h: 26 },
    floatable: true,
    renamable: false,
    sizes: SIZES,
    shapes: CARD_SHAPES,
    hint: 'Geniş banner serbest katmana taşınınca otomatik pencere/kart olur.',
    glyph: '🎯',
  },
  {
    key: 'discover.wealth',
    screen: 'discover',
    zone: 'rail',
    seq: 4,
    labelTr: 'Zenginler',
    labelEn: 'Wealth',
    kind: 'icon',
    box: { w: 10, h: 9 },
    floatable: true,
    renamable: true,
    shapes: BUTTON_SHAPES,
    movesTo: ['profile'],
    moveToZone: 'header',
    glyph: '🏆',
  },
  {
    key: 'discover.world_clock',
    screen: 'discover',
    zone: 'rail',
    seq: 5,
    labelTr: 'Dünya saati',
    labelEn: 'World clock',
    kind: 'icon',
    box: { w: 10, h: 9 },
    floatable: true,
    renamable: true,
    shapes: BUTTON_SHAPES,
    movesTo: ['profile'],
    moveToZone: 'header',
    glyph: '🌍',
  },
  {
    key: 'discover.gifts',
    screen: 'discover',
    zone: 'rail',
    seq: 6,
    labelTr: 'Hediyeler',
    labelEn: 'Gifts',
    kind: 'icon',
    box: { w: 10, h: 9 },
    floatable: true,
    renamable: true,
    shapes: BUTTON_SHAPES,
    movesTo: ['profile'],
    moveToZone: 'header',
    glyph: '🎁',
  },
  {
    key: 'tab.notifications',
    screen: 'discover',
    zone: 'quick',
    seq: 7,
    labelTr: 'Bildirim kısayolu',
    labelEn: 'Notifications shortcut',
    kind: 'icon',
    box: { w: 10, h: 9 },
    floatable: true,
    renamable: true,
    shapes: BUTTON_SHAPES,
    movesTo: ['profile'],
    moveToZone: 'header',
    glyph: '🔔',
  },
  {
    key: 'discover.platform_oversight',
    screen: 'discover',
    zone: 'strip',
    seq: 7.5,
    labelTr: 'Platform sahibi denetimde',
    labelEn: 'Platform owner oversight',
    kind: 'strip',
    box: { w: 92, h: 18 },
    floatable: true,
    renamable: false,
    sizes: SIZES,
    shapes: CARD_SHAPES,
    hint: 'Yönetici denetim modunu açtığında sahibin adı ve avatarıyla görünür; dokunan kullanıcı soru odasına katılır.',
    glyph: '🛡️',
  },
  {
    key: 'discover.agency_tab',
    screen: 'discover',
    zone: 'strip',
    seq: 9,
    labelTr: 'Ajans yüzeyi',
    labelEn: 'Agency surface',
    kind: 'strip',
    box: { w: 92, h: 12 },
    floatable: false,
    renamable: false,
    sizes: SIZES,
    shapes: CARD_SHAPES,
    hint: 'Yalnızca liste görünümünde ve ajans modu açıksa çizilir.',
    glyph: '🏢',
  },
  {
    key: 'discover.most_searched',
    screen: 'discover',
    zone: 'strip',
    seq: 9.5,
    labelTr: 'En Sevilenler',
    labelEn: 'Most Loved',
    kind: 'list',
    box: { w: 92, h: 22 },
    floatable: false,
    renamable: true,
    sizes: SIZES,
    zones: ['strip'],
    hint: 'Kişiler listesinin üstündeki "En Sevilenler" rayı. Başlığı buradan değiştirilebilir; gizleyince ray kişi listesinden kalkar. Özellik Kontrolündeki discover.most_searched anahtarı da rayı tamamen kapatır.',
    glyph: '🔎',
  },
  {
    key: 'discover.country_chips',
    screen: 'discover',
    zone: 'filters',
    seq: 10,
    labelTr: 'Ülke çipleri',
    labelEn: 'Country chips',
    kind: 'list',
    box: { w: 92, h: 10 },
    floatable: true,
    renamable: false,
    sizes: SIZES,
    shapes: ['default', 'compact', 'wide'],
    glyph: '🏳️',
  },
  {
    key: 'discover.search',
    screen: 'discover',
    zone: 'feed',
    seq: 11,
    labelTr: 'Arama satırı',
    labelEn: 'Search row',
    kind: 'list',
    box: { w: 92, h: 8 },
    floatable: true,
    renamable: false,
    sizes: SIZES,
    zones: ['feed'],
    hint: 'Yalnızca akış görünümünde çizilir. Aramayı kapatmak için Özellik Kontrolünde discover.search.',
    glyph: '🔎',
  },
  {
    key: 'discover.stories_tray',
    screen: 'discover',
    zone: 'feed',
    seq: 12,
    labelTr: 'Hikâye şeridi',
    labelEn: 'Story tray',
    kind: 'list',
    box: { w: 92, h: 14 },
    floatable: true,
    renamable: false,
    sizes: SIZES,
    zones: ['feed'],
    hint: 'Yalnızca akış görünümünde çizilir; arama yapılırken gizlenir.',
    glyph: '📸',
  },
  {
    key: 'discover.category_all',
    screen: 'discover',
    zone: 'categories',
    seq: 13,
    labelTr: 'Tümü çipi',
    labelEn: 'All chip',
    kind: 'chip',
    box: { w: 16, h: 8 },
    floatable: false,
    renamable: true,
    sizes: SIZES,
    zones: ['categories'],
    hint: 'Akış görünümündeki kategori rayı. Sırasını sürükleyerek değiştirebilirsin.',
    glyph: '🧩',
  },
  {
    key: 'discover.live_chip',
    screen: 'discover',
    zone: 'categories',
    seq: 14,
    labelTr: 'Yayın aç düğmesi',
    labelEn: 'Go live button',
    kind: 'chip',
    box: { w: 24, h: 8 },
    floatable: false,
    renamable: true,
    sizes: SIZES,
    zones: ['categories'],
    hint: 'Kategori rayındaki "Yayın aç" düğmesi; varsayılan olarak Tümü çipinin hemen yanındadır.',
    glyph: '🔴',
  },
  {
    key: 'discover.category_video',
    screen: 'discover',
    zone: 'categories',
    seq: 15,
    labelTr: 'Video çipi',
    labelEn: 'Video chip',
    kind: 'chip',
    box: { w: 18, h: 8 },
    floatable: false,
    renamable: true,
    sizes: SIZES,
    zones: ['categories'],
    glyph: '▶️',
  },
  {
    key: 'discover.category_photo',
    screen: 'discover',
    zone: 'categories',
    seq: 16,
    labelTr: 'Fotoğraf çipi',
    labelEn: 'Photo chip',
    kind: 'chip',
    box: { w: 20, h: 8 },
    floatable: false,
    renamable: true,
    sizes: SIZES,
    zones: ['categories'],
    glyph: '🖼️',
  },
  {
    key: 'discover.category_popular',
    screen: 'discover',
    zone: 'categories',
    seq: 17,
    labelTr: 'Popüler çipi',
    labelEn: 'Popular chip',
    kind: 'chip',
    box: { w: 20, h: 8 },
    floatable: false,
    renamable: true,
    sizes: SIZES,
    zones: ['categories'],
    glyph: '🔥',
  },
  {
    key: 'discover.category_private',
    screen: 'discover',
    zone: 'categories',
    seq: 18,
    labelTr: 'Özel koleksiyon çipi',
    labelEn: 'Private chip',
    kind: 'chip',
    box: { w: 22, h: 8 },
    floatable: false,
    renamable: true,
    sizes: SIZES,
    zones: ['categories'],
    hint: 'Kısıtlı içerik modunda otomatik gizlenir.',
    glyph: '🔒',
  },

  // ------------------------------------------------------------------ Profil
  {
    key: 'profile.invite',
    screen: 'profile',
    zone: 'header',
    seq: 1,
    labelTr: 'Davet et',
    labelEn: 'Invite',
    kind: 'icon',
    box: { w: 10, h: 9 },
    floatable: true,
    renamable: true,
    shapes: BUTTON_SHAPES,
    movesTo: ['discover'],
    moveToZone: 'top_actions',
    glyph: '🎁',
  },
  {
    key: 'profile.support',
    screen: 'profile',
    zone: 'header',
    seq: 2,
    labelTr: 'Destek',
    labelEn: 'Support',
    kind: 'icon',
    box: { w: 10, h: 9 },
    floatable: true,
    renamable: true,
    shapes: BUTTON_SHAPES,
    hint: 'Okunmamış destek yanıtı varsa rozetli çizilir.',
    movesTo: ['discover'],
    moveToZone: 'top_actions',
    glyph: '🎧',
  },
  {
    key: 'profile.admin',
    screen: 'profile',
    zone: 'header',
    seq: 3,
    labelTr: 'Yönetim paneli',
    labelEn: 'Admin panel',
    kind: 'icon',
    box: { w: 10, h: 9 },
    floatable: true,
    renamable: true,
    shapes: BUTTON_SHAPES,
    hint: 'Yalnızca yönetici hesaplarında görünür.',
    glyph: '🛡️',
  },
  {
    key: 'profile.preview_card',
    screen: 'profile',
    zone: 'header',
    seq: 4,
    labelTr: 'Önizleme',
    labelEn: 'Preview card',
    kind: 'icon',
    box: { w: 10, h: 9 },
    floatable: true,
    renamable: true,
    shapes: BUTTON_SHAPES,
    glyph: '👁️',
  },
  {
    key: 'profile.settings',
    screen: 'profile',
    zone: 'header',
    seq: 5,
    labelTr: 'Ayarlar',
    labelEn: 'Settings',
    kind: 'icon',
    box: { w: 10, h: 9 },
    floatable: true,
    renamable: true,
    shapes: BUTTON_SHAPES,
    movesTo: ['discover'],
    moveToZone: 'top_actions',
    glyph: '⚙️',
  },
  {
    key: 'profile.avatar',
    screen: 'profile',
    zone: 'cover',
    seq: 99,
    labelTr: 'Avatar',
    labelEn: 'Avatar',
    kind: 'avatar',
    box: { w: 30, h: 22 },
    floatable: true,
    renamable: false,
    hideable: false,
    hint: 'Kapak içinde istediğin yere sürüklenir; bırakınca yüzde konum olarak yazılır.',
    glyph: '👤',
  },
  {
    key: 'profile.wallet',
    screen: 'profile',
    zone: 'sections',
    seq: 6,
    labelTr: 'Cüzdan kartı',
    labelEn: 'Wallet card',
    kind: 'card',
    box: { w: 92, h: 20 },
    floatable: true,
    renamable: false,
    sizes: SIZES,
    shapes: CARD_SHAPES,
    movesTo: ['discover'],
    moveToZone: 'strip',
    glyph: '💳',
  },
  {
    key: 'profile.quick_grid',
    screen: 'profile',
    zone: 'sections',
    seq: 7,
    labelTr: 'Hızlı erişim ızgarası',
    labelEn: 'Quick access grid',
    kind: 'grid',
    box: { w: 92, h: 26 },
    floatable: true,
    renamable: false,
    sizes: SIZES,
    shapes: CARD_SHAPES,
    hint: 'Coin al, görevler, VIP, çağrılar ızgarası.',
    glyph: '⚡',
  },
  {
    key: 'profile.private_photos',
    screen: 'profile',
    zone: 'sections',
    seq: 8,
    labelTr: 'Özel vitrin kısayolları',
    labelEn: 'Private showcase',
    kind: 'card',
    box: { w: 92, h: 16 },
    floatable: true,
    renamable: false,
    sizes: SIZES,
    shapes: CARD_SHAPES,
    movesTo: ['discover'],
    moveToZone: 'strip',
    glyph: '🔒',
  },
  {
    key: 'profile.level_card',
    screen: 'profile',
    zone: 'sections',
    seq: 9,
    labelTr: 'Seviye kartı',
    labelEn: 'Level card',
    kind: 'card',
    box: { w: 92, h: 18 },
    floatable: true,
    renamable: false,
    sizes: SIZES,
    shapes: CARD_SHAPES,
    movesTo: ['discover'],
    moveToZone: 'top_actions',
    glyph: '🎖️',
  },
  {
    key: 'profile.stats_strip',
    screen: 'profile',
    zone: 'sections',
    seq: 10,
    labelTr: 'İstatistik şeridi',
    labelEn: 'Stats strip',
    kind: 'strip',
    box: { w: 92, h: 12 },
    floatable: true,
    renamable: false,
    sizes: SIZES,
    shapes: CARD_SHAPES,
    glyph: '📊',
  },
  {
    key: 'profile.activity_stats',
    screen: 'profile',
    zone: 'sections',
    seq: 11,
    labelTr: 'Hareketlerim kartı',
    labelEn: 'Activity stats card',
    kind: 'card',
    box: { w: 92, h: 24 },
    floatable: true,
    renamable: false,
    sizes: SIZES,
    shapes: CARD_SHAPES,
    hint: '30 günlük görüşme, hikâye ve canlı yayın özeti.',
    glyph: '📈',
  },
  {
    key: 'profile.star_section',
    screen: 'profile',
    zone: 'sections',
    seq: 12,
    labelTr: 'STAR bölümü',
    labelEn: 'STAR section',
    kind: 'card',
    box: { w: 92, h: 22 },
    floatable: true,
    renamable: false,
    sizes: SIZES,
    shapes: CARD_SHAPES,
    movesTo: ['discover'],
    moveToZone: 'strip',
    glyph: '⭐',
  },
  // ------------------------------------------------------- Görüntülü görüşme
  {
    key: 'call.coin',
    screen: 'call',
    zone: 'header',
    seq: 0,
    labelTr: 'Coin çipi',
    labelEn: 'Coin pill',
    kind: 'chip',
    box: { w: 18, h: 8 },
    floatable: true,
    renamable: false,
    sizes: SIZES,
    shapes: BUTTON_SHAPES,
    hint: 'Bakiye çipi; taşınınca dakika satırı yerinde kalır, çip yüzer.',
    glyph: '🪙',
  },
  {
    key: 'call.minimize',
    screen: 'call',
    zone: 'top',
    seq: 1,
    labelTr: 'Küçült',
    labelEn: 'Minimize',
    kind: 'icon',
    box: { w: 11, h: 7 },
    floatable: true,
    renamable: false,
    sizes: SIZES,
    shapes: BUTTON_SHAPES,
    hint: 'Görüşmeyi küçük pencereye indirir.',
    glyph: '▾',
  },
  {
    key: 'call.report',
    screen: 'call',
    zone: 'top',
    seq: 2,
    labelTr: 'Bildir',
    labelEn: 'Report',
    kind: 'icon',
    box: { w: 10, h: 7 },
    floatable: true,
    renamable: false,
    sizes: SIZES,
    shapes: BUTTON_SHAPES,
    hint: 'Güvenlik menüsünü açar.',
    glyph: '⚑',
  },
  {
    key: 'call.flip',
    screen: 'call',
    zone: 'top',
    seq: 3,
    labelTr: 'Kamera çevir',
    labelEn: 'Flip camera',
    kind: 'icon',
    box: { w: 13, h: 8 },
    floatable: true,
    renamable: false,
    sizes: SIZES,
    shapes: BUTTON_SHAPES,
    hint: 'Ön/arka kamerayı değiştirir.',
    glyph: '🔄',
  },
  {
    key: 'call.camera',
    screen: 'call',
    zone: 'top',
    seq: 4,
    labelTr: 'Kamera',
    labelEn: 'Camera',
    kind: 'icon',
    box: { w: 13, h: 8 },
    floatable: true,
    renamable: false,
    sizes: SIZES,
    shapes: BUTTON_SHAPES,
    hint: 'Kamerayı açar/kapatır.',
    glyph: '📹',
  },
  {
    key: 'call.end',
    screen: 'call',
    zone: 'top',
    seq: 5,
    labelTr: 'Görüşmeyi bitir',
    labelEn: 'End call',
    kind: 'icon',
    box: { w: 14, h: 8 },
    floatable: true,
    renamable: false,
    hideable: false,
    sizes: SIZES,
    shapes: BUTTON_SHAPES,
    hint: 'Görüşmeyi kapatır; gizlenemez, taşınabilir ve boyutlandırılabilir.',
    glyph: '📞',
  },
  {
    key: 'call.chat_input',
    screen: 'call',
    zone: 'bottom',
    seq: 6,
    labelTr: 'Mesaj çubuğu',
    labelEn: 'Message bar',
    kind: 'card',
    box: { w: 62, h: 9 },
    floatable: true,
    renamable: false,
    sizes: SIZES,
    shapes: BUTTON_SHAPES,
    hint: 'Sohbeti açar; akışta esneyerek satırı doldurur.',
    glyph: '💬',
  },
  {
    key: 'call.voice',
    screen: 'call',
    zone: 'bottom',
    seq: 7,
    labelTr: 'Sesli mesaj',
    labelEn: 'Voice input',
    kind: 'icon',
    box: { w: 14, h: 8 },
    floatable: true,
    renamable: false,
    sizes: SIZES,
    shapes: BUTTON_SHAPES,
    hint: 'Sesli mesaj kaydını başlatır/durdurur.',
    glyph: '🎙',
  },
  {
    key: 'call.gift',
    screen: 'call',
    zone: 'bottom',
    seq: 8,
    labelTr: 'Hediye',
    labelEn: 'Gift',
    kind: 'icon',
    box: { w: 14, h: 8 },
    floatable: true,
    renamable: false,
    sizes: SIZES,
    shapes: BUTTON_SHAPES,
    hint: 'Hediye sayfasını açar.',
    glyph: '🎁',
  },
];

export const ELEMENT_BY_KEY: Map<string, LayoutElementDef> = new Map(
  LAYOUT_ELEMENTS.map((element) => [element.key, element])
);

export const SHAPE_LABELS: Record<LayoutShape, string> = {
  default: 'Varsayılan',
  pill: 'Hap',
  circle: 'Yuvarlak',
  card: 'Kart',
  strip: 'Şerit',
  window: 'Pencere',
  tile: 'Karo',
  chip: 'Çip',
  compact: 'Derli toplu',
  wide: 'Geniş',
};

export const SIZE_LABELS: Record<LayoutSize, string> = {
  sm: 'Küçük',
  md: 'Orta',
  lg: 'Büyük',
};

export function zoneDef(screen: LayoutScreen, zone: string): ZoneDef | undefined {
  return LAYOUT_ZONES[screen].find((item) => item.id === zone);
}

/** Yönetici hiçbir şey yayınlamazsa uygulama ne görüyorsa odur: boş belge. */
export function buildDefaultDoc(): LayoutDoc {
  return { version: 1, nodes: [] };
}

export function elementLabel(element: LayoutElementDef, node?: LayoutNode): string {
  return (node?.labelTr || element.labelTr).trim();
}

/** Kodun varsayılan sırası: belge boşken canvas, uygulamanın bugünkü hâli olur. */
export function defaultOrder(element: LayoutElementDef): number {
  return element.seq;
}

export function indexDoc(doc: LayoutDoc): Map<string, LayoutNode> {
  const index = new Map<string, LayoutNode>();
  for (const node of doc.nodes) index.set(node.key, node);
  return index;
}

export interface ResolvedElement {
  element: LayoutElementDef;
  node?: LayoutNode;
  screen: LayoutScreen;
  zone: string;
  order: number;
  visible: boolean;
  place: LayoutPlace;
  size?: LayoutSize;
  shape?: LayoutShape;
}

/** Belge kaydı yoksa kod varsayılanına döner — uygulamanın yaptığı tam olarak bu. */
export function resolveElement(element: LayoutElementDef, index: Map<string, LayoutNode>): ResolvedElement {
  const node = index.get(element.key);
  if (!node) {
    return {
      element,
      screen: element.screen,
      zone: element.zone,
      order: element.seq,
      visible: true,
      place: 'flow',
    };
  }
  return {
    element,
    node,
    screen: node.screen,
    zone: node.zone || element.zone,
    order: Number.isFinite(node.order) ? node.order : element.seq,
    visible: node.visible !== false,
    place: node.place === 'float' ? 'float' : 'flow',
    size: node.size,
    shape: node.shape,
  };
}

/** Bir ekranın, bir bölgesinde görünecek öğeler (uygulamadaki arrangeZone'un aynası). */
export function zoneElements(
  doc: LayoutDoc,
  screen: LayoutScreen,
  zone: string,
  index = indexDoc(doc)
): ResolvedElement[] {
  const items = LAYOUT_ELEMENTS.filter((element) => {
    const resolved = resolveElement(element, index);
    if (resolved.place === 'float') return false;
    return resolved.screen === screen && resolved.zone === zone && resolved.visible;
  }).map((element) => resolveElement(element, index));
  items.sort((a, b) => a.order - b.order || a.element.seq - b.element.seq);
  return items;
}

/** Serbest katmandaki öğeler; canvas üstü bindirmeler bunlardır. */
export function floatElements(doc: LayoutDoc, screen: LayoutScreen, index = indexDoc(doc)): ResolvedElement[] {
  return LAYOUT_ELEMENTS.map((element) => resolveElement(element, index)).filter(
    (resolved) =>
      resolved.place === 'float' &&
      resolved.visible &&
      resolved.screen === screen &&
      resolved.element.floatable
  );
}

export function hiddenElements(doc: LayoutDoc, index = indexDoc(doc)): ResolvedElement[] {
  return LAYOUT_ELEMENTS.map((element) => resolveElement(element, index)).filter(
    (resolved) => !resolved.visible
  );
}

/** Öğenin o ekrana taşınıp taşınmayacağı: uygulama tarafı kayıtların aynası. */
export function canMoveTo(element: LayoutElementDef, screen: LayoutScreen): boolean {
  if (element.screen === screen) return true;
  return Boolean(element.movesTo?.includes(screen));
}

/**
 * Öğenin belirli bir ekran + bölgeye bırakılıp bırakılamayacağı. Akış
 * görünümüne özel öğeler başka bölgeye taşınca uygulamada çizilmez; editör
 * bunu baştan engeller.
 */
export function canPlaceIn(element: LayoutElementDef, screen: LayoutScreen, zone: string): boolean {
  if (!canMoveTo(element, screen)) return false;
  if (!flowZones(screen).some((item) => item.id === zone)) return false;
  if (element.zones && !element.zones.includes(zone)) return false;
  return true;
}

function upsert(doc: LayoutDoc, patch: LayoutNode): LayoutDoc {
  const nodes = doc.nodes.slice();
  const at = nodes.findIndex((node) => node.key === patch.key);
  if (at === -1) nodes.push(patch);
  else nodes[at] = { ...nodes[at], ...patch };
  return { version: 1, nodes: nodes.filter((node) => isMeaningful(node, node.key)) };
}

/** Belgede hiçbir şeyi değiştirmeyen kaydı tutmak, boşuna "kirlilik" demektir. */
function isMeaningful(node: LayoutNode, key: string): boolean {
  const element = ELEMENT_BY_KEY.get(key);
  if (!element) return true;
  const untouched =
    node.visible &&
    node.place === 'flow' &&
    node.screen === element.screen &&
    node.zone === element.zone &&
    node.order === element.seq &&
    !node.size &&
    !node.shape &&
    !node.labelTr &&
    !node.labelEn &&
    !node.float;
  return !untouched;
}

export function elementNode(doc: LayoutDoc, key: string): LayoutNode | undefined {
  return doc.nodes.find((node) => node.key === key);
}

/**
 * Bölge içinde yeniden sıralama. `orderedKeys`, sürüklenen öğe de dâhil
 * olmak üzere bölgenin yeni sıra dizisidir. Uygulama `(order, kod sırası)`
 * ile dizdiği için 10ar boşluk verilir; aralara sonraki taşımalar da sığar.
 */
export function reorderInZone(
  doc: LayoutDoc,
  orderedKeys: string[],
  screen: LayoutScreen,
  zone: string
): LayoutDoc {
  let next: LayoutDoc = { version: 1, nodes: doc.nodes.slice() };
  orderedKeys.forEach((itemKey, position) => {
    const itemElement = ELEMENT_BY_KEY.get(itemKey);
    if (!itemElement) return;
    const current = elementNode(next, itemKey);
    next = upsert(next, {
      key: itemKey,
      screen,
      zone,
      order: (position + 1) * 10,
      visible: current?.visible ?? true,
      place: 'flow',
      size: current?.size,
      shape: current?.shape,
      labelTr: current?.labelTr,
      labelEn: current?.labelEn,
    });
  });
  return next;
}

/**
 * Bölge/ekran taşıma. Sıra, hedef bölgedeki en son öğenin arkasına konur;
 * yönetici ardından sürükleyerek ince ayar yapar.
 */
export function transferElement(
  doc: LayoutDoc,
  key: string,
  screen: LayoutScreen,
  zone: string
): LayoutDoc {
  const element = ELEMENT_BY_KEY.get(key);
  if (!element) return doc;
  const index = indexDoc(doc);
  const siblings = zoneElements(doc, screen, zone, index);
  const lastOrder = siblings.length ? siblings[siblings.length - 1].order : element.seq - 1;
  return upsert(doc, {
    key,
    screen,
    zone,
    order: lastOrder + 10,
    visible: true,
    place: 'flow',
  });
}

export function setVisibility(doc: LayoutDoc, key: string, visible: boolean): LayoutDoc {
  const element = ELEMENT_BY_KEY.get(key);
  if (!element) return doc;
  const node = elementNode(doc, key);
  return upsert(doc, {
    key,
    screen: node?.screen ?? element.screen,
    zone: node?.zone ?? element.zone,
    order: node?.order ?? element.seq,
    visible,
    place: node?.place ?? 'flow',
    size: node?.size,
    shape: node?.shape,
    labelTr: node?.labelTr,
    labelEn: node?.labelEn,
    float: node?.float,
  });
}

export function setVariant(
  doc: LayoutDoc,
  key: string,
  patch: Partial<Pick<LayoutNode, 'size' | 'shape' | 'labelTr' | 'labelEn'>>
): LayoutDoc {
  const element = ELEMENT_BY_KEY.get(key);
  if (!element) return doc;
  const node = elementNode(doc, key);
  return upsert(doc, {
    key,
    screen: node?.screen ?? element.screen,
    zone: node?.zone ?? element.zone,
    order: node?.order ?? element.seq,
    visible: node?.visible ?? true,
    place: node?.place ?? 'flow',
    size: 'size' in patch ? patch.size : node?.size,
    shape: 'shape' in patch ? patch.shape : node?.shape,
    labelTr: 'labelTr' in patch ? patch.labelTr : node?.labelTr,
    labelEn: 'labelEn' in patch ? patch.labelEn : node?.labelEn,
    float: node?.float,
  });
}

export function setPlace(
  doc: LayoutDoc,
  key: string,
  place: LayoutPlace,
  screen?: LayoutScreen
): LayoutDoc {
  const element = ELEMENT_BY_KEY.get(key);
  if (!element) return doc;
  const node = elementNode(doc, key);
  const targetScreen = screen ?? node?.screen ?? element.screen;
  if (place === 'flow') {
    return upsert(doc, {
      key,
      screen: targetScreen,
      zone: node?.zone ?? element.zone,
      order: node?.order ?? element.seq,
      visible: node?.visible ?? true,
      place: 'flow',
      size: node?.size,
      shape: node?.shape,
      labelTr: node?.labelTr,
      labelEn: node?.labelEn,
    });
  }
  return upsert(doc, {
    key,
    screen: targetScreen,
    zone: node?.zone ?? element.zone,
    order: node?.order ?? element.seq,
    visible: node?.visible ?? true,
    place: 'float',
    size: node?.size,
    shape: node?.shape,
    labelTr: node?.labelTr,
    labelEn: node?.labelEn,
    float: node?.float ?? { x: 24, y: 24 },
  });
}

/**
 * Serbest konumu yazar ve üst üste binmeyi çözer.
 *
 * Sürükleme 8px ızgaraya yapışır; kutu ekranın içinde kalacak şekilde
 * kıskaçlanır. Çarpan öğe değil, dokunulmayan komşular aşağı iter: sürükleme
 * sırasında parmak/cursor ile öğe arasında hiçbir gerilim olmaz, his "yağ
 * gibi kayma"dır. Koordinatlar yüzde olduğu için aynı çözümleme her cihaz
 * genişliğinde oransal olarak geçerli kalır.
 */
export function setFloatPosition(
  doc: LayoutDoc,
  key: string,
  pos: LayoutFloatPos,
  screen: LayoutScreen
): LayoutDoc {
  const element = ELEMENT_BY_KEY.get(key);
  if (!element) return doc;
  const node = elementNode(doc, key);
  const box = floatBox(element, node?.shape, node?.size, pos);
  const clamped: LayoutFloatPos = {
    x: clamp(round2(pos.x), 0, Math.max(0, 100 - box.w)),
    y: clamp(round2(pos.y), 0, Math.max(0, 100 - box.h)),
  };
  if (pos.w || node?.float?.w) {
    clamped.w = clamp(round2(pos.w ?? node?.float?.w ?? 0), 10, 100);
  }

  const provisional: LayoutNode = {
    key,
    screen,
    zone: node?.zone ?? element.zone,
    order: node?.order ?? element.seq,
    visible: node?.visible ?? true,
    place: 'float',
    size: node?.size,
    shape: node?.shape,
    labelTr: node?.labelTr,
    labelEn: node?.labelEn,
    float: clamped,
  };
  return pushNeighbors(upsert(doc, provisional), provisional, screen);
}

/** Çarpışan komşuları, çarpan öğenin altına yığar (dikey akışta tek geçiş yeter). */
function pushNeighbors(doc: LayoutDoc, moved: LayoutNode, screen: LayoutScreen): LayoutDoc {
  const index = indexDoc(doc);
  const element = ELEMENT_BY_KEY.get(moved.key);
  if (!element) return doc;
  const size = floatBox(element, moved.shape, moved.size, moved.float);
  const mover: FloatBox = { x: moved.float?.x ?? 0, y: moved.float?.y ?? 0, ...size };
  let next = doc;

  const boxes = floatBoxes(next, screen, moved.key);
  for (const [key, box] of Array.from(boxes.entries()).sort((a, b) => a[1].y - b[1].y)) {
    const current = index.get(key);
    if (!current || !overlaps(mover, box)) continue;
    const y = clamp(round2(mover.y + mover.h + 2), 0, Math.max(0, 100 - box.h));
    if (Math.abs(y - box.y) < 0.5) continue;
    next = upsert(next, {
      ...current,
      place: 'float',
      float: { x: box.x, y, ...(current.float?.w ? { w: current.float.w } : null) },
    });
  }

  return next;
}

export interface FloatBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Akış içinde ayrılacak satır payı. Uygulamadaki `flowItemStyle` ile aynı
 * sayılar: yönetici canvas'ta gördüğü yerleşimi cihazda da görür.
 */
export function flowBasis(shape?: LayoutShape, size?: LayoutSize): number | null {
  if (!shape) return null;
  const basis = SHAPE_FLOAT_WIDTH[shape];
  if (!basis) return null;
  const factor = size === 'sm' ? 0.82 : size === 'lg' ? 1.2 : 1;
  return clamp(Math.round(basis * factor), 20, 100);
}

/** Şekil/boyut, serbest kutunun oransal boyutunu belirler (uygulamadaki gibi). */
export function floatBox(
  element: LayoutElementDef,
  shape?: LayoutShape,
  size?: LayoutSize,
  pos?: LayoutFloatPos
): { w: number; h: number } {
  const factor = size === 'sm' ? 0.82 : size === 'lg' ? 1.2 : 1;
  let w = pos?.w ?? element.box.w;
  if (!pos?.w && shape && shape !== 'default') {
    const shaped = SHAPE_FLOAT_WIDTH[shape];
    if (shaped) w = shaped;
  }
  w = clamp(round2(w * factor), 10, 100);
  const ratio = element.box.h / element.box.w || 0.12;
  const h = clamp(round2(Math.max(6, w * ratio * 1.6)), 6, 60);
  return { w, h };
}

const SHAPE_FLOAT_WIDTH: Partial<Record<LayoutShape, number>> = {
  window: 34,
  tile: 34,
  card: 60,
  strip: 92,
  wide: 96,
};

export function floatBoxes(doc: LayoutDoc, screen: LayoutScreen, exceptKey?: string): Map<string, FloatBox> {
  const index = indexDoc(doc);
  const out = new Map<string, FloatBox>();
  for (const [key, node] of index) {
    if (key === exceptKey) continue;
    if (node.screen !== screen || node.place !== 'float' || !node.visible) continue;
    const element = ELEMENT_BY_KEY.get(key);
    if (!element || !element.floatable) continue;
    const size = floatBox(element, node.shape, node.size, node.float);
    out.set(key, { x: node.float?.x ?? 0, y: node.float?.y ?? 0, ...size });
  }
  return out;
}

function overlaps(a: FloatBox, b: FloatBox): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** Yüzen bir öğeyi akışa geri almak için serbest konum kaydını siler. */
export function resetElement(doc: LayoutDoc, key: string): LayoutDoc {
  return { version: 1, nodes: doc.nodes.filter((node) => node.key !== key) };
}

export function resetDoc(): LayoutDoc {
  return { version: 1, nodes: [] };
}

/** Sunucu sözleşmesi alt çizgi kullanır (label_tr / label_en). */
export interface ServerLayoutNode {
  key: string;
  screen: LayoutScreen;
  zone: string;
  order: number;
  visible: boolean;
  place: LayoutPlace;
  size?: string;
  shape?: string;
  label_tr?: string;
  label_en?: string;
  float?: LayoutFloatPos;
}

export function serializeDoc(doc: LayoutDoc): { version: number; nodes: ServerLayoutNode[] } {
  return {
    version: 1,
    nodes: doc.nodes.map((node) => ({
      key: node.key,
      screen: node.screen,
      zone: node.zone,
      order: Math.round(node.order),
      visible: node.visible,
      place: node.place,
      ...(node.size ? { size: node.size } : null),
      ...(node.shape ? { shape: node.shape } : null),
      ...(node.labelTr ? { label_tr: node.labelTr } : null),
      ...(node.labelEn ? { label_en: node.labelEn } : null),
      ...(node.place === 'float' && node.float ? { float: node.float } : null),
    })),
  };
}

const SCREEN_SET = new Set<LayoutScreen>(['tabs', 'discover', 'profile', 'call']);
const SHAPE_SET = new Set<LayoutShape>([
  'default',
  'pill',
  'circle',
  'card',
  'strip',
  'window',
  'tile',
  'chip',
  'compact',
  'wide',
]);
const SIZE_SET = new Set<LayoutSize>(['sm', 'md', 'lg']);

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Sunucudan/önbellekten gelen serbest nesneyi kataloğa uygun belgeye indirger. */
export function parseDoc(raw: unknown): LayoutDoc {
  if (!raw || typeof raw !== 'object') return EMPTY_LAYOUT_DOC;
  const source = raw as { nodes?: unknown };
  if (!Array.isArray(source.nodes)) return EMPTY_LAYOUT_DOC;
  const seen = new Set<string>();
  const nodes: LayoutNode[] = [];
  for (const item of source.nodes as Record<string, unknown>[]) {
    if (!item || typeof item !== 'object') continue;
    const key = typeof item.key === 'string' ? item.key.trim().toLowerCase() : '';
    if (!key || seen.has(key)) continue;
    const screen = String(item.screen ?? '') as LayoutScreen;
    if (!SCREEN_SET.has(screen)) continue;
    const zone = typeof item.zone === 'string' ? item.zone.trim().toLowerCase() : '';
    if (!zone) continue;
    const place = item.place === 'float' ? 'float' : 'flow';
    const orderRaw = typeof item.order === 'number' ? item.order : Number(item.order);
    const size = String(item.size ?? '') as LayoutSize;
    const shape = String(item.shape ?? '') as LayoutShape;
    const float = item.float as Record<string, unknown> | undefined;
    const node: LayoutNode = {
      key,
      screen,
      zone,
      order: Number.isFinite(orderRaw) ? clamp(Math.floor(orderRaw), 0, 9999) : 0,
      visible: key === 'call.end' ? true : item.visible !== false,
      place,
    };
    if (SIZE_SET.has(size)) node.size = size;
    if (SHAPE_SET.has(shape)) node.shape = shape;
    const labelTr = typeof item.label_tr === 'string' ? item.label_tr : item.labelTr;
    const labelEn = typeof item.label_en === 'string' ? item.label_en : item.labelEn;
    if (typeof labelTr === 'string' && labelTr.trim()) node.labelTr = labelTr.trim().slice(0, 40);
    if (typeof labelEn === 'string' && labelEn.trim()) node.labelEn = labelEn.trim().slice(0, 40);
    if (place === 'float' && float && typeof float === 'object') {
      const x = Number(float.x);
      const y = Number(float.y);
      const w = Number(float.w);
      node.float = {
        x: Number.isFinite(x) ? clamp(x, 0, 100) : 0,
        y: Number.isFinite(y) ? clamp(y, 0, 100) : 0,
        ...(Number.isFinite(w) && w >= 10 && w <= 100 ? { w } : null),
      };
    } else if (place === 'float') {
      node.place = 'flow';
    }
    seen.add(key);
    nodes.push(node);
  }
  return { version: 1, nodes };
}

/** Yayınlanmış belge ile taslak arasındaki anlamlı farklar (özet şeridi). */
export interface DocDiffRow {
  key: string;
  label: string;
  change: string;
}

export function diffDocs(base: LayoutDoc, next: LayoutDoc): DocDiffRow[] {
  const baseIndex = indexDoc(base);
  const nextIndex = indexDoc(next);
  const rows: DocDiffRow[] = [];
  const keys = new Set([...baseIndex.keys(), ...nextIndex.keys()]);
  for (const key of keys) {
    const element = ELEMENT_BY_KEY.get(key);
    const label = element ? elementLabel(element, nextIndex.get(key)) : key;
    const before = baseIndex.get(key);
    const after = nextIndex.get(key);
    if (!before && after) {
      rows.push({ key, label, change: describe(after, element) });
      continue;
    }
    if (before && !after) {
      rows.push({ key, label, change: 'varsayılana döndü' });
      continue;
    }
    if (before && after) {
      const changes: string[] = [];
      if (before.visible !== after.visible) changes.push(after.visible ? 'görünür' : 'gizlendi');
      if (before.place !== after.place) changes.push(after.place === 'float' ? 'serbest oldu' : 'akışa döndü');
      if (before.zone !== after.zone || before.screen !== after.screen) {
        changes.push(`${screenLabel(after.screen)} · ${zoneLabel(after.screen, after.zone)}`);
      }
      if (before.order !== after.order) changes.push(`sıra ${after.order}`);
      if (before.shape !== after.shape) changes.push(`şekil ${after.shape ? SHAPE_LABELS[after.shape] : 'varsayılan'}`);
      if (before.size !== after.size) changes.push(`boyut ${after.size ? SIZE_LABELS[after.size] : 'varsayılan'}`);
      if (before.labelTr !== after.labelTr) changes.push(`ad: ${after.labelTr || element?.labelTr || '—'}`);
      if (JSON.stringify(before.float) !== JSON.stringify(after.float)) changes.push('konum');
      if (changes.length) rows.push({ key, label, change: changes.join(' · ') });
    }
  }
  return rows;
}

function describe(node: LayoutNode, element?: LayoutElementDef): string {
  const bits: string[] = [screenLabel(node.screen), zoneLabel(node.screen, node.zone)];
  if (node.place === 'float') bits.push('serbest konum');
  if (!node.visible) bits.push('gizli');
  if (node.shape) bits.push(SHAPE_LABELS[node.shape]);
  if (element && node.labelTr) bits.push(`ad: ${node.labelTr}`);
  return bits.join(' · ');
}

export function screenLabel(screen: LayoutScreen): string {
  return LAYOUT_SCREENS.find((item) => item.id === screen)?.label ?? screen;
}

export function zoneLabel(screen: LayoutScreen, zone: string): string {
  return zoneDef(screen, zone)?.label ?? zone;
}

/** Canvas ızgarası: sürükleme 8px'e yapışır, yağ gibi akar ama rastgele konuma kaçmaz. */
export const SNAP_PX = 8;
