import type { CSSProperties } from 'react';

/**
 * Ad rozeti (unvan/tik) türleri, seçenek listeleri ve önizleme çizimi.
 *
 * Uygulamadaki `app/src/features/nameBadges/components/NameBadgeView.tsx`
 * şablonlarının web panel karşılığıdır: yönetimde seçilen tasarım/renk/ikon
 * burada birebir yakın biçimde gösterilir. Uygulama gerçek vektör ikon
 * (Ionicons) kullanır; panelde ikon yerine eşdeğer glif/emoji gösterilir.
 */

export type NameBadgeKind = 'tick' | 'title';
export type NameBadgeSide = 'before' | 'after';

export interface NameBadgeRow {
  id: string;
  code: string;
  kind: NameBadgeKind;
  label: { tr?: string; en?: string; [key: string]: string | undefined };
  description?: { tr?: string; en?: string; [key: string]: string | undefined };
  design: string;
  icon: string | null;
  color: string;
  color_secondary: string | null;
  text_color: string | null;
  placement_profile: NameBadgeSide;
  placement_feed: NameBadgeSide;
  placement_message: NameBadgeSide;
  placement_list: NameBadgeSide;
  tick_order: NameBadgeSide;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
  assigned_count?: number;
}

export const TICK_DESIGNS: { key: string; label: string }[] = [
  { key: 'plain', label: 'Sade ikon' },
  { key: 'circle', label: 'Dolu daire' },
  { key: 'soft', label: 'Yumuşak daire' },
  { key: 'ring', label: 'Çerçeveli daire' },
  { key: 'outline', label: 'Çerçeveli kare' },
  { key: 'square', label: 'Yuvarlak kare' },
  { key: 'gradient', label: 'Degrade daire' },
  { key: 'glow', label: 'Işıltılı ikon' },
  { key: 'double', label: 'Çift halka' },
  { key: 'diamond', label: 'Baklava' },
  { key: 'neon', label: 'Neon' },
  { key: 'glass', label: 'Buzlu cam' },
  { key: 'shine', label: 'Parıltılı daire' },
  { key: 'gloss', label: 'Parlak cam kare' },
  { key: 'metal', label: 'Krom disk' },
  { key: 'holo', label: 'Hologram' },
  { key: 'aurora', label: 'Kuzey ışığı' },
  { key: 'halo', label: 'Işık halkası' },
  { key: 'plasma', label: 'Plazma' },
  { key: 'orbit', label: 'Yörünge' },
  { key: 'prism', label: 'Prizma' },
  { key: 'sparkle', label: 'Parıldayan ikon' },
  { key: 'sticker', label: 'Çıkartma' },
];

export const TITLE_DESIGNS: { key: string; label: string }[] = [
  { key: 'pill', label: 'Dolu kapsül' },
  { key: 'soft', label: 'Yumuşak zemin' },
  { key: 'outline', label: 'Çerçeveli kapsül' },
  { key: 'gradient', label: 'Degrade kapsül' },
  { key: 'solid', label: 'Köşeli blok' },
  { key: 'glass', label: 'Buzlu kapsül' },
  { key: 'neon', label: 'Neon' },
  { key: 'underline', label: 'Alt çizgili' },
  { key: 'plain', label: 'Sade metin' },
  { key: 'shine', label: 'Parıltılı kapsül' },
  { key: 'gloss', label: 'Parlak cam kapsül' },
  { key: 'metal', label: 'Krom kapsül' },
  { key: 'holo', label: 'Hologram kapsül' },
  { key: 'aurora', label: 'Kuzey ışığı' },
  { key: 'halo', label: 'Işık halkası' },
  { key: 'gradient_border', label: 'Degrade çerçeve' },
  { key: 'double', label: 'Çift çerçeve' },
  { key: 'neon_shine', label: 'Neon ışıltı' },
  { key: 'prism', label: 'Prizma çerçeve' },
  { key: 'heavy_royal', label: 'Kraliyet çerçeve' },
  { key: 'heavy_comic', label: 'Çizgi roman' },
  { key: 'heavy_pop', label: 'Şeker puantiye' },
  { key: 'heavy_tech', label: 'Kod çerçevesi' },
  { key: 'heavy_blaze', label: 'Alev çerçeve' },
];

/**
 * Uygulamadaki Ionicons kütüphanesinde gerçekten bulunan ikonlar. (Örn. `crown`
 * Ionicons'ta yoktur; uygulamada varsayılana düşerdi — bu yüzden listede yok.)
 */
export const BADGE_ICONS: { key: string; label: string; glyph: string }[] = [
  { key: 'checkmark-circle', label: 'Onay dairesi', glyph: '✓' },
  { key: 'checkmark', label: 'Onay', glyph: '✓' },
  { key: 'checkmark-done', label: 'Çift onay', glyph: '✓✓' },
  { key: 'code-slash', label: 'Kod', glyph: '</>' },
  { key: 'terminal', label: 'Terminal', glyph: '>_' },
  { key: 'git-branch', label: 'Dal', glyph: '⑂' },
  { key: 'shield-checkmark', label: 'Kalkan onay', glyph: '🛡' },
  { key: 'shield', label: 'Kalkan', glyph: '🛡' },
  { key: 'shield-half', label: 'Yarım kalkan', glyph: '🛡' },
  { key: 'star', label: 'Yıldız', glyph: '★' },
  { key: 'star-half', label: 'Yarım yıldız', glyph: '★' },
  { key: 'flame', label: 'Alev', glyph: '🔥' },
  { key: 'bonfire', label: 'Ateş', glyph: '🔥' },
  { key: 'diamond', label: 'Elmas', glyph: '◆' },
  { key: 'flash', label: 'Şimşek', glyph: '⚡' },
  { key: 'heart', label: 'Kalp', glyph: '♥' },
  { key: 'heart-circle', label: 'Kalp dairesi', glyph: '♥' },
  { key: 'ribbon', label: 'Kurdele', glyph: '🎀' },
  { key: 'medal', label: 'Madalya', glyph: '🏅' },
  { key: 'trophy', label: 'Kupa', glyph: '🏆' },
  { key: 'sparkles', label: 'Parıltı', glyph: '✨' },
  { key: 'rocket', label: 'Roket', glyph: '🚀' },
  { key: 'paw', label: 'Patı', glyph: '🐾' },
  { key: 'planet', label: 'Gezegen', glyph: '🪐' },
  { key: 'telescope', label: 'Teleskop', glyph: '🔭' },
  { key: 'game-controller', label: 'Oyun kolu', glyph: '🎮' },
  { key: 'musical-notes', label: 'Müzik', glyph: '🎵' },
  { key: 'mic', label: 'Mikrofon', glyph: '🎤' },
  { key: 'camera', label: 'Kamera', glyph: '📷' },
  { key: 'videocam', label: 'Video', glyph: '🎥' },
  { key: 'color-palette', label: 'Palet', glyph: '🎨' },
  { key: 'brush', label: 'Fırça', glyph: '🖌' },
  { key: 'megaphone', label: 'Megafon', glyph: '📢' },
  { key: 'hourglass', label: 'Kum saati', glyph: '⏳' },
  { key: 'compass', label: 'Pusula', glyph: '🧭' },
  { key: 'key', label: 'Anahtar', glyph: '🔑' },
  { key: 'lock-closed', label: 'Kilit', glyph: '🔒' },
  { key: 'eye', label: 'Göz', glyph: '👁' },
  { key: 'infinite', label: 'Sonsuz', glyph: '∞' },
  { key: 'bulb', label: 'Ampul', glyph: '💡' },
  { key: 'magnet', label: 'Mıknatıs', glyph: '🧲' },
  { key: 'rose', label: 'Gül', glyph: '🌹' },
  { key: 'flower', label: 'Çiçek', glyph: '🌸' },
  { key: 'leaf', label: 'Yaprak', glyph: '🍃' },
  { key: 'snow', label: 'Kar', glyph: '❄' },
  { key: 'sunny', label: 'Güneş', glyph: '☀' },
  { key: 'moon', label: 'Ay', glyph: '🌙' },
  { key: 'earth', label: 'Dünya', glyph: '🌍' },
  { key: 'airplane', label: 'Uçak', glyph: '✈' },
  { key: 'car-sport', label: 'Spor araba', glyph: '🏎' },
  { key: 'skull', label: 'Kurukafa', glyph: '💀' },
  { key: 'bug', label: 'Böcek', glyph: '🐞' },
  { key: 'fish', label: 'Balık', glyph: '🐟' },
  { key: 'ice-cream', label: 'Dondurma', glyph: '🍦' },
  { key: 'pizza', label: 'Pizza', glyph: '🍕' },
  { key: 'cafe', label: 'Kahve', glyph: '☕' },
  { key: 'wine', label: 'Şarap', glyph: '🍷' },
  { key: 'beer', label: 'Bira', glyph: '🍺' },
  { key: 'football', label: 'Futbol', glyph: '⚽' },
  { key: 'basketball', label: 'Basketbol', glyph: '🏀' },
  { key: 'tennisball', label: 'Tenis', glyph: '🎾' },
  { key: 'fitness', label: 'Fitness', glyph: '🏋' },
  { key: 'school', label: 'Okul', glyph: '🎓' },
  { key: 'briefcase', label: 'Çanta', glyph: '💼' },
  { key: 'hammer', label: 'Çekiç', glyph: '🔨' },
  { key: 'wallet', label: 'Cüzdan', glyph: '👛' },
  { key: 'cash', label: 'Nakit', glyph: '💵' },
  { key: 'card', label: 'Kart', glyph: '💳' },
  { key: 'dice', label: 'Zar', glyph: '🎲' },
  { key: 'extension-puzzle', label: 'Yapboz', glyph: '🧩' },
  { key: 'footsteps', label: 'Ayak izi', glyph: '👣' },
  { key: 'glasses', label: 'Gözlük', glyph: '👓' },
  { key: 'shirt', label: 'Tişört', glyph: '👕' },
  { key: 'speedometer', label: 'Hız göstergesi', glyph: '⏱' },
  { key: 'stopwatch', label: 'Kronometre', glyph: '⏱' },
  { key: 'timer', label: 'Zamanlayıcı', glyph: '⏲' },
  { key: 'alarm', label: 'Alarm', glyph: '⏰' },
  { key: 'bookmark', label: 'Yer imi', glyph: '🔖' },
  { key: 'flag', label: 'Bayrak', glyph: '🚩' },
  { key: 'pin', label: 'Konum', glyph: '📍' },
  { key: 'navigate', label: 'Yön', glyph: '🧭' },
  { key: 'layers', label: 'Katmanlar', glyph: '🧱' },
  { key: 'cube', label: 'Küp', glyph: '📦' },
  { key: 'aperture', label: 'Diyafram', glyph: '📸' },
  { key: 'prism', label: 'Prizma', glyph: '🔺' },
  { key: 'image', label: 'Görsel', glyph: '🖼' },
  { key: 'film', label: 'Film', glyph: '🎞' },
  { key: 'headset', label: 'Kulaklık', glyph: '🎧' },
  { key: 'library', label: 'Kütüphane', glyph: '📚' },
  { key: 'map', label: 'Harita', glyph: '🗺' },
];

const ICON_GLYPHS: Record<string, string> = Object.fromEntries(
  BADGE_ICONS.map((entry) => [entry.key, entry.glyph]),
);

/**
 * Tüm rozet renkleri, gruplanmış palet. Ana renk, ikincil renk (degrade) ve
 * yazı/ikon rengi seçiminde kullanılır. Renkler uygulamadaki tasarımlarla
 * (dolu, degrade, neon, buzlu cam, yumuşak zemin...) uyumlu seçilmiştir.
 */
export const COLOR_GROUPS: { label: string; colors: string[] }[] = [
  {
    label: 'Sigo & Marka',
    colors: [
      '#7C3AED',
      '#6D28D9',
      '#8B5CF6',
      '#A855F7',
      '#C026D3',
      '#D946EF',
      '#5B45E0',
      '#4F46E5',
      '#EC4899',
      '#E6007A',
      '#C6005C',
      '#BE185D',
    ],
  },
  {
    label: 'Neon',
    colors: [
      '#00E5FF',
      '#22D3EE',
      '#06B6D4',
      '#2DD4BF',
      '#14F195',
      '#39FF14',
      '#A3E635',
      '#CCFF00',
      '#FFEA00',
      '#FFB800',
      '#FF6B00',
      '#FF2E63',
      '#FF2D95',
      '#B026FF',
      '#7A5CFF',
      '#00FFC2',
    ],
  },
  {
    label: 'Sıcak',
    colors: [
      '#FDE047',
      '#FACC15',
      '#EAB308',
      '#F59E0B',
      '#D97706',
      '#F97316',
      '#EA580C',
      '#EF4444',
      '#DC2626',
      '#B91C1C',
      '#F472B6',
      '#FB7185',
      '#FDA4AF',
      '#FECDD3',
      '#FED7AA',
      '#FEF08A',
    ],
  },
  {
    label: 'Soğuk',
    colors: [
      '#38BDF8',
      '#0EA5E9',
      '#0284C7',
      '#3B82F6',
      '#2563EB',
      '#1D4ED8',
      '#6366F1',
      '#818CF8',
      '#0D9488',
      '#10B981',
      '#059669',
      '#22C55E',
      '#16A34A',
      '#15803D',
      '#BBF7D0',
      '#BAE6FD',
    ],
  },
  {
    label: 'Pastel',
    colors: [
      '#DDD6FE',
      '#C4B5FD',
      '#E9D5FF',
      '#F5D0FE',
      '#FBCFE8',
      '#FECDD3',
      '#FEE2E2',
      '#FFEDD5',
      '#FEF3C7',
      '#ECFCCB',
      '#D9F99D',
      '#CCFBF1',
      '#BFDBFE',
      '#DBEAFE',
      '#E0E7FF',
      '#F1F5F9',
    ],
  },
  {
    label: 'Metalik & Doğal',
    colors: [
      '#0B0B12',
      '#111827',
      '#1F2937',
      '#374151',
      '#4B5563',
      '#6B7280',
      '#9CA3AF',
      '#D1D5DB',
      '#E5E7EB',
      '#F9FAFB',
      '#FFFFFF',
      '#78350F',
      '#92400E',
      '#B45309',
      '#D4AF37',
      '#E5C07B',
      '#C2A14D',
      '#8A9BA8',
      '#B8C2CC',
      '#64748B',
    ],
  },
];

const DEFAULT_COLOR = '#7C3AED';
const NEON_BG = '#0B0B12';

function safeHex(value: string | null | undefined): string | null {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value : null;
}

/** #RRGGBB → rgba(...) */
export function withAlpha(hex: string, alpha: number): string {
  const value = safeHex(hex) ?? DEFAULT_COLOR;
  const r = parseInt(value.slice(1, 3), 16);
  const g = parseInt(value.slice(3, 5), 16);
  const b = parseInt(value.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function readableOn(hex: string): string {
  const value = safeHex(hex) ?? DEFAULT_COLOR;
  const channel = (start: number) => {
    const c = parseInt(value.slice(start, start + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return luminance > 0.5 ? '#0B0B0F' : '#FFFFFF';
}

/** İki #RRGGBB rengi oranla karıştırır (0 = a, 1 = b). Uygulama ile aynı kural. */
function mixHex(a: string, b: string, t: number): string {
  const left = safeHex(a) ?? DEFAULT_COLOR;
  const right = safeHex(b) ?? DEFAULT_COLOR;
  const ratio = Math.min(1, Math.max(0, t));
  const channel = (offset: number) => {
    const x = parseInt(left.slice(offset, offset + 2), 16);
    const y = parseInt(right.slice(offset, offset + 2), 16);
    return Math.round(x + (y - x) * ratio)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}

function lighten(hex: string, amount: number): string {
  return mixHex(hex, '#FFFFFF', amount);
}

function darken(hex: string, amount: number): string {
  return mixHex(hex, '#000000', amount);
}

function hexToHsl(hex: string): [number, number, number] {
  const value = safeHex(hex) ?? DEFAULT_COLOR;
  const r = parseInt(value.slice(1, 3), 16) / 255;
  const g = parseInt(value.slice(3, 5), 16) / 255;
  const b = parseInt(value.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.min(1, Math.max(0, s));
  const lum = Math.min(1, Math.max(0, l));
  const c = (1 - Math.abs(2 * lum - 1)) * sat;
  const hp = hue / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let rgb: [number, number, number];
  if (hp < 1) rgb = [c, x, 0];
  else if (hp < 2) rgb = [x, c, 0];
  else if (hp < 3) rgb = [0, c, x];
  else if (hp < 4) rgb = [0, x, c];
  else if (hp < 5) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  const m = lum - c / 2;
  const channel = (value: number) =>
    Math.round(Math.min(1, Math.max(0, value + m)) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${channel(rgb[0])}${channel(rgb[1])}${channel(rgb[2])}`;
}

/**
 * Holografik palet: seçilen renk ve ikincil renkten ton kaydırmalı beş durak.
 * Uygulamadaki `iridescentStops` ile birebir aynıdır.
 */
function iridescentStops(color: string, secondary: string): string[] {
  const [h1, s1] = hexToHsl(color);
  const [h2, s2] = hexToHsl(secondary);
  const sat1 = Math.max(0.55, s1);
  const sat2 = Math.max(0.55, s2);
  const sameTone = Math.abs(h1 - h2) < 6 && Math.abs(s1 - s2) < 0.05;
  const mid = sameTone ? h1 + 42 : h2;
  return [
    hslToHex(h1 - 38, sat1, 0.56),
    hslToHex(h1, sat1, 0.52),
    hslToHex(mid, sat2, 0.56),
    hslToHex(mid + 38, sat2, 0.6),
    hslToHex(h1 + 74, sat1, 0.56),
  ];
}

/** Panel önizlemelerinde kayan ışık şeridi (CSS animasyonu; hareketsizde gizlenir). */
function PreviewShine({ inset = 0, radius = 999 }: { inset?: number; radius?: number }) {
  return (
    <span
      aria-hidden
      className="nb-sweep"
      style={{
        position: 'absolute',
        top: inset,
        bottom: inset,
        left: 0,
        width: '42%',
        borderRadius: radius,
        background:
          'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,0.72), rgba(255,255,255,0))',
        pointerEvents: 'none',
      }}
    />
  );
}

/** Panel önizlemelerinde nabız gibi atan dış ışık halkası. */
function PreviewPulse({
  expansion,
  color,
  secondary,
  radius = 999,
}: {
  expansion: number;
  color: string;
  secondary: string;
  radius?: number;
}) {
  return (
    <span
      aria-hidden
      className="nb-pulse"
      style={{
        position: 'absolute',
        top: -expansion,
        bottom: -expansion,
        left: -expansion,
        right: -expansion,
        borderRadius: radius,
        border: `1.5px solid ${withAlpha(color, 0.6)}`,
        background: withAlpha(secondary, 0.12),
        pointerEvents: 'none',
      }}
    />
  );
}

export function badgeLabel(row: Pick<NameBadgeRow, 'label' | 'kind' | 'code'>): string {
  const tr = row.label?.tr?.trim();
  if (tr) return tr;
  const en = row.label?.en?.trim();
  if (en) return en;
  for (const value of Object.values(row.label ?? {})) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return row.kind === 'title' ? row.code : '';
}

export function badgeDescription(
  row: Pick<NameBadgeRow, 'description'>,
): string {
  const tr = row.description?.tr?.trim();
  if (tr) return tr;
  const en = row.description?.en?.trim();
  if (en) return en;
  for (const value of Object.values(row.description ?? {})) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

/** Rozet metin/ikon rengi: yönetici seçmediyse tasarımın kuralına göre otomatik. */
export function badgeTextColor(
  badge: Pick<NameBadgeRow, 'kind' | 'design' | 'color' | 'color_secondary' | 'text_color'>,
): string {
  const color = safeHex(badge.color) ?? DEFAULT_COLOR;
  const custom = safeHex(badge.text_color);
  const design = badge.design;
  const filled =
    design === 'pill' ||
    design === 'solid' ||
    design === 'gradient' ||
    design === 'shine' ||
    design === 'metal' ||
    design === 'holo' ||
    design === 'heavy_comic';
  const darkBacked =
    design === 'neon' ||
    design === 'neon_shine' ||
    design === 'aurora' ||
    design === 'gradient_border' ||
    design === 'prism' ||
    design === 'heavy_royal' ||
    design === 'heavy_tech' ||
    design === 'heavy_blaze';
  const glassy = design === 'glass' || design === 'gloss';
  const neon = design === 'neon' || design === 'neon_shine';
  if (badge.kind === 'tick') return custom ?? readableOn(color);
  return (
    custom ??
    (glassy
      ? '#111418'
      : neon
        ? color
        : design === 'heavy_pop'
          ? darken(color, 0.32)
          : darkBacked
            ? mixHex(color, '#FFFFFF', 0.55)
            : filled
              ? readableOn(color)
              : color)
  );
}

export function kindLabel(kind: string): string {
  return kind === 'title' ? 'Unvan' : 'Tik';
}

export function placementSummary(row: NameBadgeRow): string {
  const side = (value: NameBadgeSide) => (value === 'before' ? 'isimden önce' : 'isimden sonra');
  const parts = [
    `Profil: ${side(row.placement_profile)}`,
    `Akış: ${side(row.placement_feed)}`,
    `Mesaj: ${side(row.placement_message ?? 'after')}`,
    `Liste: ${side(row.placement_list)}`,
    row.tick_order === 'before' ? 'Yerleşik tiklerin önünde' : 'Yerleşik tiklerin arkasında',
  ];
  return parts.join(' · ');
}

type PreviewBadge = Pick<
  NameBadgeRow,
  'kind' | 'label' | 'design' | 'icon' | 'color' | 'color_secondary' | 'text_color'
>;

export function BadgePreview({
  badge,
  boxHeight = 22,
}: {
  badge: PreviewBadge;
  boxHeight?: number;
}) {
  const color = safeHex(badge.color) ?? DEFAULT_COLOR;
  const secondary = safeHex(badge.color_secondary) ?? color;
  const textColorOverride = safeHex(badge.text_color);
  const text = (
    badge.label?.tr?.trim() ||
    badge.label?.en?.trim() ||
    Object.values(badge.label ?? {}).find((value) => typeof value === 'string' && value.trim())?.trim() ||
    ''
  ).trim();

  if (badge.kind === 'title') {
    const design = badge.design;
    const filled =
      design === 'pill' ||
      design === 'solid' ||
      design === 'gradient' ||
      design === 'shine' ||
      design === 'metal' ||
      design === 'holo' ||
      design === 'heavy_comic';
    const darkBacked =
      design === 'neon' ||
      design === 'neon_shine' ||
      design === 'aurora' ||
      design === 'gradient_border' ||
      design === 'prism' ||
      design === 'heavy_royal' ||
      design === 'heavy_tech' ||
      design === 'heavy_blaze';
    const glassy = design === 'glass' || design === 'gloss';
    const neon = design === 'neon' || design === 'neon_shine';
    const stops = iridescentStops(color, secondary);
    const textColor =
      textColorOverride ??
      (glassy
        ? '#111418'
        : neon
          ? color
          : design === 'heavy_pop'
            ? darken(color, 0.32)
            : darkBacked
              ? mixHex(color, '#FFFFFF', 0.55)
              : filled
                ? readableOn(color)
                : color);
    const fontSize = Math.max(10, Math.round(boxHeight * 0.46));
    const heavyRim = Math.max(2, Math.round(fontSize * 0.2));
    const style: CSSProperties = {
      position: 'relative',
      display: 'inline-flex',
      alignItems: 'center',
      gap: 3,
      padding: '1px 7px',
      borderRadius: 999,
      fontSize,
      fontWeight: 800,
      letterSpacing: 0.2,
      color: textColor,
      whiteSpace: 'nowrap',
      lineHeight: 1.5,
      maxWidth: '100%',
      minWidth: 0,
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      boxSizing: 'border-box',
    };
    let sweep = false;
    let glowPulse = false;
    if (design === 'soft') {
      style.background = withAlpha(color, 0.16);
    } else if (design === 'outline') {
      style.border = `1.2px solid ${color}`;
    } else if (design === 'gradient') {
      style.background = `linear-gradient(90deg, ${color}, ${secondary})`;
    } else if (design === 'solid') {
      style.borderRadius = 6;
      style.background = color;
    } else if (design === 'glass') {
      style.background = `linear-gradient(135deg, ${withAlpha(color, 0.24)}, ${withAlpha(secondary, 0.12)})`;
      style.border = `1px solid ${withAlpha(color, 0.42)}`;
    } else if (design === 'neon') {
      style.background = NEON_BG;
      style.border = `1.2px solid ${color}`;
      style.boxShadow = `0 0 10px ${withAlpha(color, 0.55)}`;
      style.textShadow = `0 0 8px ${withAlpha(color, 0.75)}`;
    } else if (design === 'underline') {
      style.padding = '0 0 2px';
      style.borderRadius = 0;
      style.borderBottom = `2px solid ${color}`;
    } else if (design === 'plain') {
      style.padding = 0;
      style.borderRadius = 0;
    } else if (design === 'shine') {
      style.background = `linear-gradient(135deg, ${lighten(color, 0.18)}, ${color} 45%, ${secondary})`;
      style.border = '1px solid rgba(255,255,255,0.28)';
      style.boxShadow = `0 2px 10px ${withAlpha(color, 0.35)}`;
      sweep = true;
    } else if (design === 'gloss') {
      style.background = `linear-gradient(135deg, ${withAlpha(color, 0.4)}, ${withAlpha(secondary, 0.14)} 55%, ${withAlpha(color, 0.22)})`;
      style.border = `1px solid ${withAlpha(color, 0.55)}`;
      sweep = true;
    } else if (design === 'metal') {
      style.background = `linear-gradient(180deg, ${lighten(color, 0.58)}, ${color} 25%, ${darken(color, 0.38)} 50%, ${lighten(color, 0.3)} 75%, ${darken(color, 0.18)})`;
      style.border = '1px solid rgba(255,255,255,0.5)';
      sweep = true;
    } else if (design === 'holo') {
      style.background = `linear-gradient(90deg, ${stops[0]}, ${stops[1]} 25%, ${stops[2]} 50%, ${stops[3]} 75%, ${stops[4]})`;
      style.border = '1px solid rgba(255,255,255,0.5)';
      sweep = true;
    } else if (design === 'prism') {
      style.background = `linear-gradient(${withAlpha(NEON_BG, 0.55)}, ${withAlpha(NEON_BG, 0.55)}) padding-box, linear-gradient(135deg, ${stops.join(', ')}) border-box`;
      style.border = '1.4px solid transparent';
      sweep = true;
    } else if (design === 'aurora') {
      style.background = `linear-gradient(${withAlpha(NEON_BG, 0.94)}, ${withAlpha(NEON_BG, 0.94)}) padding-box, linear-gradient(135deg, ${stops.join(', ')}) border-box`;
      style.border = '1.4px solid transparent';
      style.padding = '2px 8px';
      glowPulse = true;
      sweep = true;
    } else if (design === 'gradient_border') {
      style.background = `linear-gradient(${withAlpha(NEON_BG, 0.95)}, ${withAlpha(NEON_BG, 0.95)}) padding-box, linear-gradient(135deg, ${color}, ${secondary}) border-box`;
      style.border = '1.4px solid transparent';
      style.padding = '2px 8px';
    } else if (design === 'halo') {
      style.background = withAlpha(color, 0.1);
      style.border = `1.4px solid ${color}`;
      glowPulse = true;
    } else if (design === 'double') {
      style.border = `1.2px solid ${color}`;
    } else if (design === 'neon_shine') {
      style.background = NEON_BG;
      style.border = `1.4px solid ${color}`;
      style.boxShadow = `0 0 12px ${withAlpha(color, 0.6)}`;
      style.textShadow = `0 0 8px ${withAlpha(color, 0.75)}`;
      sweep = true;
    } else if (design === 'heavy_royal') {
      const frame = `linear-gradient(180deg, ${lighten(color, 0.6)}, ${color} 25%, ${darken(color, 0.4)} 50%, ${lighten(color, 0.3)} 75%, ${darken(color, 0.15)})`;
      style.background = `linear-gradient(${darken(color, 0.86)}, ${darken(color, 0.86)}) padding-box, ${frame} border-box`;
      style.border = `${heavyRim}px solid transparent`;
      style.borderRadius = Math.max(5, Math.round(fontSize * 0.55));
      style.padding = '1px 11px';
      style.boxShadow = `0 1px 6px ${withAlpha(color, 0.35)}`;
    } else if (design === 'heavy_comic') {
      const ink = Math.max(1.5, fontSize * 0.16);
      const shadow = Math.max(1, Math.round(fontSize * 0.2));
      style.background = color;
      style.border = `${ink}px solid #0B0B12`;
      style.borderRadius = Math.max(4, Math.round(fontSize * 0.38));
      style.boxShadow = `${shadow}px ${shadow}px 0 ${secondary}`;
      style.padding = '1px 8px';
      style.fontWeight = 900;
    } else if (design === 'heavy_pop') {
      style.background = mixHex(color, '#FFFFFF', 0.84);
      style.border = `${heavyRim}px solid ${color}`;
      style.padding = '1px 8px';
    } else if (design === 'heavy_tech') {
      const plate = darken(color, 0.86);
      style.background = `linear-gradient(${plate}, ${plate}) padding-box, linear-gradient(135deg, ${color}, ${secondary}) border-box`;
      style.border = `${heavyRim}px solid transparent`;
      style.borderRadius = Math.max(3, Math.round(fontSize * 0.3));
      style.padding = '1px 10px';
      style.textShadow = `0 0 8px ${withAlpha(color, 0.7)}`;
      sweep = true;
    } else if (design === 'heavy_blaze') {
      const plate = mixHex(color, '#000000', 0.74);
      style.background = `linear-gradient(${plate}, ${plate}) padding-box, linear-gradient(135deg, ${lighten(color, 0.25)}, ${color} 35%, ${secondary} 68%, ${lighten(secondary, 0.25)}) border-box`;
      style.border = `${Math.max(2, Math.round(fontSize * 0.24))}px solid transparent`;
      style.borderRadius = Math.max(6, Math.round(fontSize * 0.62));
      style.padding = '1px 9px';
      style.textShadow = `0 0 8px ${withAlpha(color, 0.6)}`;
      glowPulse = true;
      sweep = true;
    } else {
      style.background = color;
    }
    const glyph = badge.icon ? ICON_GLYPHS[badge.icon] ?? null : null;
    const royalGemStyle: CSSProperties = {
      position: 'absolute',
      top: '50%',
      width: 4,
      height: 4,
      marginTop: -2,
      borderRadius: 1,
      background: secondary,
      transform: 'rotate(45deg)',
      pointerEvents: 'none',
    };
    const popDot = (
      <span
        aria-hidden
        style={{
          width: 4,
          height: 4,
          borderRadius: '50%',
          background: color,
          flexShrink: 0,
          pointerEvents: 'none',
        }}
      />
    );
    const techCorners =
      design === 'heavy_tech' ? (
        <>
          {(
            [
              { top: 2, left: 2, borderTop: `1.2px solid ${color}`, borderLeft: `1.2px solid ${color}` },
              { top: 2, right: 2, borderTop: `1.2px solid ${color}`, borderRight: `1.2px solid ${color}` },
              { bottom: 2, left: 2, borderBottom: `1.2px solid ${color}`, borderLeft: `1.2px solid ${color}` },
              { bottom: 2, right: 2, borderBottom: `1.2px solid ${color}`, borderRight: `1.2px solid ${color}` },
            ] as CSSProperties[]
          ).map((corner, index) => (
            <span
              key={index}
              aria-hidden
              style={{
                position: 'absolute',
                width: 5,
                height: 5,
                pointerEvents: 'none',
                ...corner,
              }}
            />
          ))}
        </>
      ) : null;
    const pill = (
      <span style={style}>
        {design === 'shine' || design === 'gloss' ? (
          <span
            aria-hidden
            style={{
              position: 'absolute',
              left: design === 'gloss' ? 4 : 0,
              right: design === 'gloss' ? 4 : 0,
              top: design === 'gloss' ? 2 : 0,
              height: Math.max(4, Math.round(fontSize * (design === 'gloss' ? 0.5 : 0.68))),
              background: `linear-gradient(rgba(255,255,255,${design === 'gloss' ? 0.26 : 0.32}), rgba(255,255,255,0))`,
              borderRadius: 999,
              pointerEvents: 'none',
            }}
          />
        ) : null}
        {design === 'double' ? (
          <span
            aria-hidden
            style={{
              position: 'absolute',
              inset: 2.5,
              borderRadius: 999,
              border: `1px solid ${withAlpha(color, 0.55)}`,
              pointerEvents: 'none',
            }}
          />
        ) : null}
        {design === 'heavy_royal' ? (
          <>
            <span aria-hidden style={{ ...royalGemStyle, left: 5 }} />
            <span aria-hidden style={{ ...royalGemStyle, right: 5 }} />
          </>
        ) : null}
        {techCorners}
        {design === 'heavy_pop' ? popDot : null}
        {glyph ? (
          <span style={{ fontSize, flexShrink: 0, position: 'relative' }}>{glyph}</span>
        ) : null}
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', position: 'relative' }}>
          {text || 'Unvan'}
        </span>
        {design === 'heavy_pop' ? popDot : null}
        {sweep ? <PreviewShine /> : null}
      </span>
    );
    if (!glowPulse) return pill;
    return (
      <span
        style={{
          position: 'relative',
          display: 'inline-flex',
          alignItems: 'center',
          maxWidth: '100%',
          minWidth: 0,
        }}
      >
        <PreviewPulse expansion={2} color={color} secondary={secondary} />
        {pill}
      </span>
    );
  }

  // Tik
  const design = badge.design;
  const box = Math.max(14, Math.round(boxHeight * 0.8));
  const glyph = ICON_GLYPHS[badge.icon ?? ''] ?? '✓';
  const solidShape = design === 'circle' || design === 'square' || design === 'gradient';
  const contrast = textColorOverride ?? readableOn(color);
  const tint = textColorOverride ?? color;

  if (solidShape) {
    const style: CSSProperties = {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: box,
      height: box,
      borderRadius: design === 'square' ? Math.round(box * 0.3) : box / 2,
      fontSize: Math.round(box * 0.58),
      fontWeight: 900,
      color: contrast,
      flexShrink: 0,
      lineHeight: 1,
      background: design === 'gradient' ? `linear-gradient(135deg, ${color}, ${secondary})` : color,
    };
    return <span style={style}>{glyph}</span>;
  }
  if (design === 'soft' || design === 'ring' || design === 'outline' || design === 'glass' || design === 'neon') {
    const style: CSSProperties = {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: box,
      height: box,
      borderRadius: design === 'outline' || design === 'glass' || design === 'neon'
        ? Math.round(box * 0.32)
        : box / 2,
      fontSize: Math.round(box * 0.58),
      fontWeight: 900,
      color: tint,
      flexShrink: 0,
      lineHeight: 1,
    };
    if (design === 'soft') style.background = withAlpha(color, 0.16);
    else if (design === 'ring') style.border = `1.4px solid ${color}`;
    else if (design === 'outline') style.border = `1.4px solid ${color}`;
    else if (design === 'glass') {
      style.background = withAlpha(color, 0.18);
      style.border = `1px solid ${withAlpha(color, 0.45)}`;
    } else {
      style.background = NEON_BG;
      style.border = `1.2px solid ${color}`;
      style.boxShadow = `0 0 8px ${withAlpha(color, 0.75)}`;
    }
    return <span style={style}>{glyph}</span>;
  }
  if (design === 'double') {
    const outer: CSSProperties = {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: box,
      height: box,
      borderRadius: '50%',
      border: `1.5px solid ${color}`,
      flexShrink: 0,
    };
    const inner: CSSProperties = {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: Math.round(box * 0.62),
      height: Math.round(box * 0.62),
      borderRadius: '50%',
      background: color,
      color: contrast,
      fontSize: Math.round(box * 0.38),
      fontWeight: 900,
      lineHeight: 1,
    };
    return (
      <span style={outer}>
        <span style={inner}>{glyph}</span>
      </span>
    );
  }
  if (design === 'diamond') {
    const side = Math.round(box * 0.76);
    const outer: CSSProperties = {
      position: 'relative',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: box + 2,
      height: box + 2,
      flexShrink: 0,
    };
    const shape: CSSProperties = {
      position: 'absolute',
      width: side,
      height: side,
      borderRadius: Math.round(box * 0.16),
      background: `linear-gradient(135deg, ${color}, ${secondary})`,
      transform: 'rotate(45deg)',
    };
    const mark: CSSProperties = {
      position: 'relative',
      fontSize: Math.round(box * 0.42),
      fontWeight: 900,
      color: contrast,
      lineHeight: 1,
    };
    return (
      <span style={outer}>
        <span style={shape} />
        <span style={mark}>{glyph}</span>
      </span>
    );
  }
  const centered: CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
  };
  if (
    design === 'shine' ||
    design === 'gloss' ||
    design === 'metal' ||
    design === 'holo' ||
    design === 'sticker'
  ) {
    const radius = design === 'gloss' ? Math.round(box * 0.32) : '50%';
    const style: CSSProperties = {
      ...centered,
      position: 'relative',
      width: box,
      height: box,
      borderRadius: radius,
      fontSize: Math.round(box * (design === 'sticker' ? 0.48 : 0.58)),
      fontWeight: 900,
      color: design === 'gloss' ? tint : contrast,
      flexShrink: 0,
      lineHeight: 1,
      overflow: 'hidden',
      boxSizing: 'border-box',
    };
    if (design === 'shine') {
      style.background = `linear-gradient(135deg, ${lighten(color, 0.28)}, ${color} 50%, ${secondary})`;
      style.boxShadow = `0 2px 8px ${withAlpha(color, 0.4)}`;
    } else if (design === 'gloss') {
      style.background = `linear-gradient(135deg, ${withAlpha(color, 0.36)}, ${withAlpha(secondary, 0.16)})`;
      style.border = `1px solid ${withAlpha(color, 0.6)}`;
    } else if (design === 'metal') {
      style.background = `linear-gradient(180deg, ${lighten(color, 0.58)}, ${color} 26%, ${darken(color, 0.38)} 50%, ${lighten(color, 0.28)} 74%, ${darken(color, 0.18)})`;
      style.border = '1px solid rgba(255,255,255,0.55)';
    } else if (design === 'holo') {
      style.background = `linear-gradient(135deg, ${iridescentStops(color, secondary).join(', ')})`;
      style.boxShadow = 'inset 0 0 0 1px rgba(255,255,255,0.5)';
    } else {
      style.background = `linear-gradient(135deg, ${lighten(color, 0.2)}, ${color} 50%, ${secondary})`;
      style.border = `${Math.max(2, Math.round(box * 0.1))}px solid #FFFFFF`;
    }
    return (
      <span style={style}>
        {design === 'shine' || design === 'gloss' ? (
          <span
            aria-hidden
            style={{
              position: 'absolute',
              left: design === 'gloss' ? 1 : 0,
              right: design === 'gloss' ? 1 : 0,
              top: design === 'gloss' ? 1 : 0,
              height: Math.round(box * (design === 'gloss' ? 0.46 : 0.52)),
              background: `linear-gradient(rgba(255,255,255,${design === 'gloss' ? 0.25 : 0.22}), rgba(255,255,255,0))`,
              borderRadius:
                design === 'gloss'
                  ? `${Math.round(box * 0.32)}px ${Math.round(box * 0.32)}px 0 0`
                  : '50% 50% 0 0',
              pointerEvents: 'none',
            }}
          />
        ) : null}
        <span style={{ position: 'relative' }}>{glyph}</span>
        <PreviewShine
          inset={design === 'gloss' || design === 'sticker' ? Math.max(1, Math.round(box * 0.08)) : 0}
          radius={design === 'gloss' ? Math.round(box * 0.32) : 999}
        />
      </span>
    );
  }
  if (design === 'aurora' || design === 'plasma') {
    const inner = box - 3;
    const glowTint = textColorOverride ?? mixHex(color, '#FFFFFF', 0.35);
    const disc: CSSProperties = {
      ...centered,
      width: box,
      height: box,
      borderRadius: '50%',
      position: 'relative',
      background:
        design === 'aurora'
          ? `linear-gradient(135deg, ${iridescentStops(color, secondary).join(', ')})`
          : `linear-gradient(135deg, ${lighten(color, 0.25)}, ${color} 35%, ${secondary} 68%, ${lighten(secondary, 0.25)})`,
    };
    const core: CSSProperties = {
      ...centered,
      position: 'relative',
      overflow: 'hidden',
      width: inner,
      height: inner,
      borderRadius: '50%',
      background: NEON_BG,
      color: glowTint,
      fontSize: Math.round(box * (design === 'aurora' ? 0.48 : 0.46)),
      fontWeight: 900,
      lineHeight: 1,
    };
    return (
      <span style={{ position: 'relative', ...centered, width: box, height: box, flexShrink: 0 }}>
        {design === 'aurora' ? (
          <PreviewPulse
            expansion={Math.round(box * 0.16)}
            color={color}
            secondary={secondary}
          />
        ) : null}
        <span style={disc}>
          <span style={core}>
            <span style={{ position: 'relative' }}>{glyph}</span>
            <PreviewShine />
          </span>
        </span>
      </span>
    );
  }
  if (design === 'orbit') {
    const dot = Math.max(3, Math.round(box * 0.18));
    const inner = Math.round(box * 0.7);
    return (
      <span style={{ position: 'relative', ...centered, width: box, height: box, flexShrink: 0 }}>
        <span
          aria-hidden
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            border: `${Math.max(1, box * 0.07)}px solid ${withAlpha(color, 0.32)}`,
          }}
        />
        <span aria-hidden className="nb-orbit" style={{ position: 'absolute', inset: 0 }}>
          <span
            style={{
              position: 'absolute',
              top: 0,
              left: `calc(50% - ${dot / 2}px)`,
              width: dot,
              height: dot,
              borderRadius: '50%',
              background: lighten(color, 0.4),
              boxShadow: `0 0 4px ${withAlpha(color, 0.9)}`,
            }}
          />
        </span>
        <span
          style={{
            ...centered,
            width: inner,
            height: inner,
            borderRadius: '50%',
            background: withAlpha(color, 0.16),
            border: `1px solid ${withAlpha(color, 0.35)}`,
            color: tint,
            fontSize: Math.round(box * 0.42),
            fontWeight: 900,
            lineHeight: 1,
          }}
        >
          {glyph}
        </span>
      </span>
    );
  }
  if (design === 'prism') {
    const side = Math.round(box * 0.78);
    const diamond: CSSProperties = {
      position: 'absolute',
      width: side,
      height: side,
      borderRadius: Math.round(box * 0.16),
      transform: 'rotate(45deg)',
    };
    return (
      <span
        style={{ position: 'relative', ...centered, width: box + 2, height: box + 2, flexShrink: 0 }}
      >
        <PreviewPulse expansion={Math.round(box * 0.15)} color={color} secondary={secondary} />
        <span
          aria-hidden
          style={{
            ...diamond,
            background: `linear-gradient(135deg, ${iridescentStops(color, secondary).join(', ')})`,
          }}
        />
        <span aria-hidden style={{ ...diamond, border: '1px solid rgba(255,255,255,0.55)' }} />
        <span
          style={{
            position: 'relative',
            color: contrast,
            fontSize: Math.round(box * 0.44),
            fontWeight: 900,
            lineHeight: 1,
          }}
        >
          {glyph}
        </span>
      </span>
    );
  }
  if (design === 'halo') {
    return (
      <span style={{ position: 'relative', ...centered, width: box, height: box, flexShrink: 0 }}>
        <PreviewPulse
          expansion={Math.round(box * 0.22)}
          color={color}
          secondary={secondary}
        />
        <span
          style={{
            ...centered,
            width: box,
            height: box,
            borderRadius: '50%',
            border: `1.5px solid ${color}`,
            background: withAlpha(color, 0.14),
            color: tint,
            fontSize: Math.round(box * 0.58),
            fontWeight: 900,
            lineHeight: 1,
          }}
        >
          {glyph}
        </span>
      </span>
    );
  }
  if (design === 'sparkle') {
    const spark = Math.max(3, Math.round(box * 0.22));
    return (
      <span style={{ position: 'relative', ...centered, width: box, height: box, flexShrink: 0 }}>
        <PreviewPulse
          expansion={Math.round(box * 0.14)}
          color={color}
          secondary={secondary}
        />
        <span
          style={{
            position: 'relative',
            color: tint,
            fontSize: Math.round(box * 0.8),
            fontWeight: 900,
            lineHeight: 1,
          }}
        >
          {glyph}
        </span>
        <span
          aria-hidden
          className="nb-twinkle"
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            width: spark,
            height: spark,
            borderRadius: spark * 0.22,
            background: lighten(color, 0.45),
            transform: 'rotate(45deg)',
          }}
        />
        <span
          aria-hidden
          className="nb-twinkle nb-twinkle-late"
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            width: Math.round(spark * 0.72),
            height: Math.round(spark * 0.72),
            borderRadius: spark * 0.2,
            background: '#FFFFFF',
            transform: 'rotate(45deg)',
          }}
        />
      </span>
    );
  }
  const style: CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: box,
    fontWeight: 900,
    color: tint,
    lineHeight: 1,
    flexShrink: 0,
    textShadow: design === 'glow' ? `0 0 6px ${withAlpha(color, 0.9)}` : undefined,
  };
  return <span style={style}>{glyph}</span>;
}

/** Bir yüzeyin (profil/akış/mesaj/liste) yerleşim yönü. */
export function placementFor(
  badge: Pick<NameBadgeRow, 'placement_profile' | 'placement_feed' | 'placement_message' | 'placement_list'>,
  surface: 'profile' | 'feed' | 'message' | 'list',
): NameBadgeSide {
  if (surface === 'profile') return badge.placement_profile;
  if (surface === 'feed') return badge.placement_feed;
  if (surface === 'message') return badge.placement_message ?? 'after';
  return badge.placement_list;
}

/**
 * İsim + rozet dizilimi önizlemesi. Uygulamadaki `UserName` sırasını gösterir:
 * önce isimden önceki rozetler, isim, sonra sırası "önünde" olan rozet, yerleşik
 * tik (mavi onay) ve sırası "arkasında" olan rozet.
 */
export function BadgePlacementPreview({
  badge,
  surface = 'profile',
}: {
  badge: NameBadgeRow;
  surface?: 'profile' | 'feed' | 'message' | 'list';
}) {
  const side = placementFor(badge, surface);
  const orderBefore = badge.tick_order === 'before';
  const builtInTick = (
    <BadgePreview
      badge={{
        kind: 'tick',
        label: {},
        design: 'plain',
        icon: 'checkmark-circle',
        color: '#3B82F6',
        color_secondary: null,
        text_color: null,
      }}
      boxHeight={18}
    />
  );
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', minWidth: 0 }}>
      {side === 'before' ? <BadgePreview badge={badge} boxHeight={20} /> : null}
      <strong style={{ fontSize: 15 }}>Ayşe Yılmaz</strong>
      {side === 'after' && orderBefore ? <BadgePreview badge={badge} boxHeight={20} /> : null}
      {builtInTick}
      {side === 'after' && !orderBefore ? <BadgePreview badge={badge} boxHeight={20} /> : null}
    </div>
  );
}

/**
 * Uygulamada rozete dokunulunca açılan bilgi kartının birebir önizlemesi.
 * Ekranı kaplamaz; ortada küçük bir kart olarak belirir: rozet, türü, adı,
 * yöneticinin girdiği açıklama ve "Kapat" düğmesi.
 */
export function BadgeInfoPreview({
  badge,
}: {
  badge: PreviewBadge & Pick<NameBadgeRow, 'description'>;
}) {
  const accent = safeHex(badge.color) ?? DEFAULT_COLOR;
  const secondary = safeHex(badge.color_secondary) ?? accent;
  const label = badgeLabel({ label: badge.label ?? {}, kind: badge.kind, code: '' });
  const kind = kindLabel(badge.kind);
  const heading = label || kind;
  const description =
    badgeDescription(badge) ||
    (badge.kind === 'title'
      ? 'Sigo tarafından verilen özel bir unvan.'
      : 'Sigo tarafından verilen özel bir tik.');
  return (
    <div
      style={{
        width: 236,
        borderRadius: 18,
        overflow: 'hidden',
        background: 'var(--surface, #ffffff)',
        border: '1px solid var(--line, #e8e4dc)',
        boxShadow: '0 12px 28px rgba(23, 21, 31, 0.14)',
        flexShrink: 0,
      }}
    >
      <div
        style={{
          position: 'relative',
          height: 86,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          background: `linear-gradient(135deg, ${withAlpha(accent, 0.3)}, ${withAlpha(secondary, 0.1)} 62%, transparent)`,
        }}
      >
        <span
          style={{
            position: 'absolute',
            width: 74,
            height: 74,
            borderRadius: '50%',
            background: withAlpha(accent, 0.18),
          }}
        />
        <span style={{ position: 'relative', display: 'inline-flex', transform: 'scale(1.55)' }}>
          <BadgePreview badge={badge} boxHeight={20} />
        </span>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 6,
          padding: '10px 14px 14px',
          textAlign: 'center',
        }}
      >
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '3px 9px',
            borderRadius: 999,
            background: withAlpha(accent, 0.14),
            fontSize: 10,
            fontWeight: 800,
            letterSpacing: 0.6,
            textTransform: 'uppercase',
            color: 'var(--muted, #736f7e)',
          }}
        >
          <span style={{ width: 6, height: 6, borderRadius: 3, background: accent }} />
          {kind}
        </span>
        <strong style={{ fontSize: 17 }}>{heading}</strong>
        <span style={{ fontSize: 12.5, lineHeight: 1.45, color: 'var(--muted, #736f7e)', wordBreak: 'break-word' }}>
          {description}
        </span>
        <span
          style={{
            alignSelf: 'stretch',
            marginTop: 4,
            padding: '8px 0',
            borderRadius: 999,
            background: 'var(--ink, #191821)',
            color: '#ffffff',
            fontSize: 12.5,
            fontWeight: 700,
            textAlign: 'center',
          }}
        >
          Kapat
        </span>
      </div>
    </div>
  );
}
