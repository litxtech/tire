import type { TranslationKey } from '@/i18n';

/**
 * Kişisel baloncuk rengi paleti (grup/oda sohbetinde kullanıcının kendi
 * mesajlarını renklendirmesi).
 *
 * Renkler serbest HEX değil anahtarlardır; tümü beyaz metinle WCAG AA
 * kontrastını (~4.5:1) karşılayacak koyu ve doygun tonlardan seçilir. Böylece
 * balon içi metin, zaman damgası, alıntı kartı ve durum simgeleri tek bir
 * "açık mürekkep" sözleşmesiyle okunur kalır. `default` = uygulamanın yerleşik
 * vurgu rengi (`colors.accent`).
 *
 * Seçim hesap başına saklanır (`usePersonalBubbleColor`); kullanıcı elle
 * değiştirene kadar son seçilen renk korunur.
 */
export interface PersonalBubbleColor {
  key: string;
  /** null = yerleşik vurgu rengi. */
  hex: string | null;
  nameKey: TranslationKey;
}

export const PERSONAL_BUBBLE_COLORS: PersonalBubbleColor[] = [
  { key: 'default', hex: null, nameKey: 'rooms.colorDefault' },
  { key: 'violet', hex: '#6C4BD6', nameKey: 'rooms.colorViolet' },
  { key: 'purple', hex: '#7E22CE', nameKey: 'rooms.colorPurple' },
  { key: 'magenta', hex: '#A21CAF', nameKey: 'rooms.colorMagenta' },
  { key: 'pink', hex: '#BE185D', nameKey: 'rooms.colorPink' },
  { key: 'rose', hex: '#C2255C', nameKey: 'rooms.colorRose' },
  { key: 'red', hex: '#B91C1C', nameKey: 'rooms.colorRed' },
  { key: 'coral', hex: '#C2410C', nameKey: 'rooms.colorCoral' },
  { key: 'orange', hex: '#B45309', nameKey: 'rooms.colorOrange' },
  { key: 'amber', hex: '#A55A06', nameKey: 'rooms.colorAmber' },
  { key: 'gold', hex: '#8A6A0F', nameKey: 'rooms.colorGold' },
  { key: 'olive', hex: '#5F7A12', nameKey: 'rooms.colorOlive' },
  { key: 'lime', hex: '#4D7C0F', nameKey: 'rooms.colorLime' },
  { key: 'green', hex: '#2F7D32', nameKey: 'rooms.colorGreen' },
  { key: 'emerald', hex: '#047857', nameKey: 'rooms.colorEmerald' },
  { key: 'teal', hex: '#0E8A79', nameKey: 'rooms.colorTeal' },
  { key: 'cyan', hex: '#0E7490', nameKey: 'rooms.colorCyan' },
  { key: 'sky', hex: '#0369A1', nameKey: 'rooms.colorSky' },
  { key: 'azure', hex: '#1461C8', nameKey: 'rooms.colorAzure' },
  { key: 'indigo', hex: '#3730A3', nameKey: 'rooms.colorIndigo' },
  { key: 'navy', hex: '#1E3A8A', nameKey: 'rooms.colorNavy' },
  { key: 'brown', hex: '#704214', nameKey: 'rooms.colorBrown' },
  { key: 'graphite', hex: '#3C4453', nameKey: 'rooms.colorGraphite' },
  { key: 'black', hex: '#1F2937', nameKey: 'rooms.colorBlack' },
];

const BY_KEY = new Map(PERSONAL_BUBBLE_COLORS.map((entry) => [entry.key, entry]));

export function isPersonalBubbleColorKey(value: string | null | undefined): value is string {
  return Boolean(value && BY_KEY.has(value));
}

export function personalBubbleHex(key: string | null | undefined): string | null {
  if (!key) return null;
  return BY_KEY.get(key)?.hex ?? null;
}

export function personalBubbleColorLabel(
  key: string,
  t: (k: TranslationKey) => string
): string {
  return t((BY_KEY.get(key) ?? BY_KEY.get('default')!).nameKey);
}
