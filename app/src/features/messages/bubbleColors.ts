import type { TranslationKey } from '@/i18n';

/**
 * Oda baloncuk paleti (§11.6 — ajansın odasındaki baloncuk rengi).
 *
 * Neden serbest HEX değil de anahtar? Balonun üstündeki yazı, zaman damgası ve
 * durum işareti tek bir "balon içi mürekkep" sözleşmesiyle çiziliyor; kullanıcı
 * rastgele bir renk seçerse (açık sarı gibi) beyaz yazı okunaksız kalıyor ve her
 * balonun kontrastını ayrı ayrı çözmek gerekiyor. Bunun yerine kontrastı elle
 * doğrulanmış, koyu ve doygun yedi ton sunuluyor: hepsi `colors.onPrimary`
 * (beyaz) ile okunur, açık ve koyu temada aynı durur. Sunucu da aynı beyaz
 * listeyi doğrular, yani veritabanında yalnız bu anahtarlar bulunur.
 *
 * `default` = renkli ton yok, uygulamanın kendi vurgu rengi (`colors.accent`)
 * kullanılır. Anahtar olarak saklanır (null değil) ki "sıfırla" ile "hiç
 * ayarlanmadı" halleri ayırt edilebilsin.
 */

export interface RoomBubbleColor {
  key: string;
  /** null = yerleşik vurgu rengi. */
  hex: string | null;
  nameKey: TranslationKey;
}

export const ROOM_BUBBLE_COLORS: RoomBubbleColor[] = [
  { key: 'default', hex: null, nameKey: 'rooms.colorDefault' },
  { key: 'violet', hex: '#6C4BD6', nameKey: 'rooms.colorViolet' },
  { key: 'azure', hex: '#1461C8', nameKey: 'rooms.colorAzure' },
  { key: 'teal', hex: '#0E8A79', nameKey: 'rooms.colorTeal' },
  { key: 'green', hex: '#2F7D32', nameKey: 'rooms.colorGreen' },
  { key: 'amber', hex: '#A55A06', nameKey: 'rooms.colorAmber' },
  { key: 'rose', hex: '#C2255C', nameKey: 'rooms.colorRose' },
  { key: 'graphite', hex: '#3C4453', nameKey: 'rooms.colorGraphite' },
];

const BY_KEY = new Map(ROOM_BUBBLE_COLORS.map((entry) => [entry.key, entry]));

/** Geçersiz veya bilinmeyen anahtar null döner: balon yerleşik renkle çizilir. */
export function bubbleHex(key: string | null | undefined): string | null {
  if (!key) return null;
  return BY_KEY.get(key)?.hex ?? null;
}

/** Seçici çiziminde kullanılmadan önce dayanıklı okuma. */
export function bubbleColorLabel(key: string, t: (k: TranslationKey) => string): string {
  return t(BY_KEY.get(key)?.nameKey ?? 'rooms.colorDefault');
}
