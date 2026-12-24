/**
 * Şerit paletleri ve renk matematiği (FAZ 6, istemci ayağı).
 *
 * Bu modülün REACT NATIVE IMPORT’U YOKTUR: sadece hex verir. Böylece .tmp altında
 * düz node ile sınanabilir — kontrast eşiği ve karışım davranışı cihaz olmadan
 * kanıtlanabilir. Gerçek çizim animations.ts + AnnouncementBanner.tsx’tedir.
 *
 * Neden palet kimliği sunucuda, renk burada: 8 ismi 17 dilde çevirmek, tema moduna
 * göre yeniden tanımlamak ve sürümledilmek zorundadır; veritabanı yalnızca “hangisi”
 * sorusunu taşır. Tanımsız kimlik resolvePalette’te mark’a düşer.
 */

export type AnnouncementBannerTheme =
  | 'brand'
  | 'sunset'
  | 'midnight'
  | 'mint'
  | 'gold'
  | 'rose'
  | 'violet'
  | 'ruby';

export interface BannerPalette {
  id: AnnouncementBannerTheme;
  label: string;
  /** Panelde tek satırlık gerek: ne zaman öneriyoruz? */
  hint: string;
  /** Gradyanın başlangıcı; yönetici HEX verirse bu renk ezilir. */
  from: string;
  /** Gradyanın ikinci rengi (temel ton) ve rozetlerin atası. */
  mid: string;
  /** Vurgu/kenar rengi: akış katmanlarının üçüncü rengi. */
  to: string;
}

/**
 * `brand` üçlüsü constants/theme.ts’deki LOBBY parlaklıklarının birebir karşılığıdır
 * (lobbyGlowWarm / lobbyGlow / lobbyGlowAlt). Test bu bağıntıyı dosyadan okuyarak
 * doğrular; biri değişip diğeri değişmezse FAZ 6 testi kırılır.
 */
export const BANNER_PALETTES: BannerPalette[] = [
  { id: 'brand', label: 'Marka', hint: 'Pembe–mor–turkuaz; uygulamanın mevcut kimliği.', from: '#f472b6', mid: '#5b5bd6', to: '#22d3ee' },
  { id: 'sunset', label: 'Gün batımı', hint: 'Sıcak turuncudan gül rengine; kampanya için yüksek dikkat.', from: '#ff8a3d', mid: '#e23e6b', to: '#7a1e63' },
  { id: 'midnight', label: 'Gece', hint: 'Koyu lacivert; ciddi duyurular ve bakım ilanları.', from: '#22306b', mid: '#0e1435', to: '#2fb6d9' },
  { id: 'mint', label: 'Nane', hint: 'Yeşil-turkuaz tazelik; yeni özellik duyuruları.', from: '#12c2a0', mid: '#0a7f73', to: '#8ce6c0' },
  { id: 'gold', label: 'Altın', hint: 'Coin ve VIP için sıcak metal ton; koyu metinle çizilir.', from: '#ffc93c', mid: '#f09819', to: '#b4651b' },
  { id: 'rose', label: 'Gül', hint: 'Yumuşak pembe-gül; topluluk ve etkinlik duyuruları.', from: '#ff7fa8', mid: '#c13b78', to: '#5e1338' },
  { id: 'violet', label: 'Menekşe', hint: 'Derin mor; premium ve özel davet hissi.', from: '#9b6bff', mid: '#5b2bd6', to: '#2a0f7a' },
  { id: 'ruby', label: 'Yakut', hint: 'Koyu kırmızı; acil ve uyarı niteliğindeki duyurular.', from: '#ff4d5e', mid: '#b0143c', to: '#5c0a2a' },
];

export const DEFAULT_BANNER_THEME: AnnouncementBannerTheme = 'brand';

/**
 * Şerit üstündeki iki olası mürekkep. Tümü küçük harf: sunucu HEX'leri lower()
 * ile saklıyor, karışım/alfa çıktıları da aynı biçimde olursa karşılaştırmalar
 * (motion.ink === WHITE) biçim farkından kırılmaz.
 */
export const INK = '#161022';
export const WHITE = '#ffffff';

/**
 * Şerit başındaki rozet için hazır Ionicons adları. Sunucu yalnızca biçimi
 * doğrular (küçük harf, rakam, - _); adın gerçekten var olup olmadığına burada
 * karar verilir, çünkü Ionicons adları uygulamayla paketlidir.
 */
export const BANNER_ICON_CHOICES: string[] = [
  'megaphone',
  'sparkles',
  'rocket',
  'gift',
  'trophy',
  'star',
  'flame',
  'diamond',
  'cash',
  'ribbon',
  'notifications',
  'globe',
  'shield-checkmark',
  'lock-closed',
  'construct',
  'calendar',
  'time',
  'videocam',
  'chatbubbles',
  'heart',
  'flash',
  'bulb',
  'wallet',
  'ticket',
];

const HEX = /^#([0-9a-f]{6})$/i;

export function resolvePalette(id?: string | null): BannerPalette {
  const hit = BANNER_PALETTES.find((palette) => palette.id === id);
  return hit ?? BANNER_PALETTES[0];
}

/** Yönetici alanına yazarken "#12" gibi yarım değerler gelir: ancak 6 haneli kabul. */
export function normalizeHex(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim().toLowerCase();
  return HEX.test(trimmed) ? trimmed : null;
}

export function isValidHex(value?: string | null): boolean {
  return Boolean(value && HEX.test(value.trim()));
}

function channels(hex: string): [number, number, number] {
  const clean = HEX.test(hex.trim()) ? hex.trim() : '#000000';
  const value = Number.parseInt(clean.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function toHex(parts: number[]): string {
  return `#${parts.map((part) => Math.max(0, Math.min(255, Math.round(part))).toString(16).padStart(2, '0')).join('')}`;
}

/** sRGB uzayında doğrusal karışım — gradyan ucu ile vurgu rengini kaynaştırmak için. */
export function mixHex(a: string, b: string, weight = 0.5): string {
  const [r1, g1, b1] = channels(a);
  const [r2, g2, b2] = channels(b);
  const t = Math.max(0, Math.min(1, weight));
  return toHex([r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t]);
}

/** WCAG göreli parlaklığı (0 = siyah, 1 = beyaz). */
export function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Gradyan üstüne yazılacak metin rengi.
 *
 * Kare ortalaması değil, gradyanın İKİ UCUNUN ortalaması alınır: şerit 52 px tek
 * satırdır ve başlık her iki ucun üstünden de geçebilir. Eşik 3.2:1 — 15–16 px
 * yarı kalın başlık için WCAG “büyük metin” sınırı 3:1’dir, küçük pay bırakılır.
 */
export function readableInk(from: string, to: string): string {
  const mid = mixHex(from, to, 0.5);
  return contrastRatio(WHITE, mid) >= 3.2 ? WHITE : INK;
}

export interface BannerSkin {
  id: AnnouncementBannerTheme;
  label: string;
  hint: string;
  /** Gradyan başlangıcı (vurgu rengi uygulanmış hâlde). */
  from: string;
  /** Gradyan bitişi = paletin tonu. */
  mid: string;
  /** Akış/parlama üçüncü rengi. */
  to: string;
  /** Vurgu HEX’i; yönetici girmediyse null. */
  accent: string | null;
  /** Şerit üstündeki ana metin rengi. */
  ink: string;
  /** Rozet zemini: mürekkebin düşük opaklığı, her palette okunur kalır. */
  badge: string;
  /** Rozet çerçevesi ve ikincil metin. */
  hairline: string;
  /** Kenar ışığı rengi: paletin kendi tonundan koyultulmuş çizgi. */
  edge: string;
  /** Karanlık mürekkep mi kullanıyoruz? (altın paleti) */
  onLight: boolean;
}

/**
 * Tema kimliği + serbest HEX → çizilecek renk seti.
 *
 * Vurgu rengi yalnızca BAŞLANGICI ezer: iki renkli serbest gradyan yöneticiye
 * kontrast hatası yüklerdi, tek HEX ise paletin karakterini korur.
 */
export function resolveBannerSkin(theme?: string | null, accent?: string | null): BannerSkin {
  const palette = resolvePalette(theme);
  const hit = normalizeHex(accent);
  const from = hit ?? palette.from;
  // Vurgu verilirse ton ve vurgu birbirine yaklaşsın diye orta renk karıştırılır.
  const mid = hit ? mixHex(from, palette.mid, 0.45) : palette.mid;
  const ink = readableInk(from, mid);
  const onLight = ink === INK;
  return {
    id: palette.id,
    label: palette.label,
    hint: palette.hint,
    from,
    mid,
    to: palette.to,
    accent: hit,
    ink,
    badge: onLight ? `${INK}2e` : `${WHITE}33`,
    hairline: onLight ? `${INK}59` : `${WHITE}66`,
    edge: mixHex(palette.to, onLight ? WHITE : '#05060c', onLight ? 0.35 : 0.3),
    onLight,
  };
}
