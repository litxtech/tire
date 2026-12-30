import type { StoryTextAlign } from './types';

/**
 * Hikâye metin aracının renk matematiği.
 *
 * Sunucu metin katmanında yalnızca `c` (yazı rengi) ve `bg` (zemin) alanlarını
 * saklar; bu yüzden "vurgu" ayrı bir bayrak değildir: zemin dolu bir hex ise
 * vurgu açıktır ve yazı rengi `c` içinde zeminle okunacak renge çevrilerek
 * yazılır. Eski kayıtlardaki yarı saydam zeminler (`rgba(...)`) aynen korunur,
 * yazı rengi onlarda seçilen renk olarak kalır.
 */

/** Instagram'daki gibi yuvarlak renk noktaları; özel renk tekeri en başta durur. */
export const TEXT_PALETTE: readonly string[] = [
  '#FFFFFF',
  '#000000',
  '#FF3B5C',
  '#FF7A3D',
  '#FFD23F',
  '#5BE37D',
  '#2ED3C6',
  '#3FA9FF',
  '#5B6CFF',
  '#A66BFF',
  '#FF66C4',
  '#F2E8DA',
];

/** Vurgulu zeminde okunacak koyu/açık mürekkep. */
export const INK_DARK = '#0E0E12';
export const INK_LIGHT = '#FFFFFF';

export const TEXT_ALIGNMENTS: readonly StoryTextAlign[] = ['left', 'center', 'right'];

const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function isHexColor(value: string | null | undefined): value is string {
  return typeof value === 'string' && HEX_RE.test(value.trim());
}

/** `#abc` → `#AABBCC`; zaten 6 haneliyse yalnızca büyük harfe çevrilir. */
export function normalizeHex(raw: string): string {
  const value = raw.trim().toUpperCase();
  const digits = value.startsWith('#') ? value.slice(1) : value;
  if (digits.length === 3) {
    return `#${digits[0]}${digits[0]}${digits[1]}${digits[1]}${digits[2]}${digits[2]}`;
  }
  return `#${digits.slice(0, 6)}`;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  if (!isHexColor(hex)) return null;
  const value = normalizeHex(hex).slice(1);
  return {
    r: Number.parseInt(value.slice(0, 2), 16),
    g: Number.parseInt(value.slice(2, 4), 16),
    b: Number.parseInt(value.slice(4, 6), 16),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const part = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${part(r)}${part(g)}${part(b)}`;
}

/** Algılanan parlaklık (0..1); koyu renklerde açık, açık renklerde koyu yazı. */
export function brightnessOf(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  return (rgb.r * 0.299 + rgb.g * 0.587 + rgb.b * 0.114) / 255;
}

/** Dolu bir zeminin üstünde okunacak yazı rengi. */
export function contrastOn(background: string): string {
  return brightnessOf(background) > 0.6 ? INK_DARK : INK_LIGHT;
}

/** Hex rengi verilen saydamlıkta `rgba(...)` dizesine çevirir. */
export function withAlpha(hex: string, alpha: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  return `rgba(${rgb.r},${rgb.g},${rgb.b},${alpha})`;
}

export interface TextPaint {
  /** Sunucuya giden `c`: zemin vurguluysa okunur mürekkep. */
  color: string;
  /** Sunucuya giden `bg`: düz vurgu hex'i ya da eski yarı saydam zemin. */
  bg: string | null;
}

export function paintFor(textColor: string, bg: string | null): TextPaint {
  if (bg && isHexColor(bg)) return { color: contrastOn(bg), bg };
  return { color: textColor, bg };
}

/**
 * Kayıtlı `c`/`bg` çiftinden taban yazı rengini kurtarır. Vurgu zemini açık
 * olduğu için `c` koyu mürekkebe çevrilmişse, vurgu kapatılınca metin karanlık
 * kalmasın diye açık renge döner.
 */
export function baseTextColorFor(color: string, bg: string | null): string {
  if (bg && isHexColor(bg) && contrastOn(bg) === color && color === INK_DARK) return INK_LIGHT;
  return color;
}

export interface HueSatVal {
  h: number;
  s: number;
  v: number;
}

export function hexToHsv(hex: string): HueSatVal | null {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let h = 0;
  if (delta > 0.0001) {
    if (max === r) h = ((g - b) / delta) % 6;
    else if (max === g) h = (b - r) / delta + 2;
    else h = (r - g) / delta + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max <= 0.0001 ? 0 : delta / max, v: max };
}

function hsvToRgb(h: number, s: number, v: number): { r: number; g: number; b: number } {
  const hue = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
}

/**
 * Özel renk seçicinin modeli: `hue` renk açısı (0..360), `tone` 0..1 arasında
 * siyahtan doygun renge (0.5) ve oradan beyaza (1) gider. Tek eksende iki
 * uçlu bu yol, Instagram'ın renk tekerine en yakın basit karşılıktır.
 */
export function toneColor(hue: number, tone: number): string {
  const pure = hsvToRgb(hue, 0.9, 1);
  const t = Math.min(1, Math.max(0, tone));
  if (t <= 0.5) {
    const k = t * 2;
    return rgbToHex(pure.r * k, pure.g * k, pure.b * k);
  }
  const k = (t - 0.5) * 2;
  return rgbToHex(
    pure.r + (255 - pure.r) * k,
    pure.g + (255 - pure.g) * k,
    pure.b + (255 - pure.b) * k
  );
}

/** Var olan bir renkten iki kaydırıcının başlangıç konumlarını tahmin eder. */
export function slidersForColor(hex: string): { hue: number; tone: number } {
  const hsv = hexToHsv(hex);
  if (!hsv) return { hue: 0, tone: 0.5 };
  if (hsv.v < 0.98) return { hue: hsv.h, tone: Math.max(0, Math.min(0.5, hsv.v / 2)) };
  const tone = 0.5 + Math.max(0, Math.min(0.5, (1 - hsv.s / 0.9) / 2));
  return { hue: hsv.h, tone };
}

/** Renk açısı kaydırıcısının gökkuşağı şeridi. */
export const HUE_TRACK = [
  '#FF1A1A',
  '#FFE41A',
  '#1AFF52',
  '#1AE4FF',
  '#1A52FF',
  '#E41AFF',
  '#FF1A1A',
] as const;
