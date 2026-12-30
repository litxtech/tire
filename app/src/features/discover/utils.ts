// Intl.RelativeTimeFormat kurucusu Android'de pahalıdır; yerel ayar başına
// bir kez oluşturulup önbellekten kullanılır (sohbet/kontak listeleri her
// satırda çağırır).
const relativeTimeFormatters = new Map<string, Intl.RelativeTimeFormat | null>();
const fallbackDateFormatters = new Map<string, Intl.DateTimeFormat | null>();

function getRelativeTimeFormatter(locale: string): Intl.RelativeTimeFormat | null {
  if (relativeTimeFormatters.has(locale)) return relativeTimeFormatters.get(locale) ?? null;
  let formatter: Intl.RelativeTimeFormat | null = null;
  try {
    formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  } catch {
    formatter = null;
  }
  relativeTimeFormatters.set(locale, formatter);
  return formatter;
}

function getFallbackDateFormatter(locale: string): Intl.DateTimeFormat | null {
  if (fallbackDateFormatters.has(locale)) return fallbackDateFormatters.get(locale) ?? null;
  let formatter: Intl.DateTimeFormat | null = null;
  try {
    formatter = new Intl.DateTimeFormat(locale);
  } catch {
    formatter = null;
  }
  fallbackDateFormatters.set(locale, formatter);
  return formatter;
}

/** "Buradaydı · Ara" etiketinin görüneceği en eski son görülme: 4 gün. */
export const WAS_HERE_WINDOW_MS = 4 * 24 * 60 * 60 * 1000;

/**
 * Çevrimdışı kartın "Buradaydı · Ara" etiketi için son görülme kapısı:
 * son 4 gün içinde görülmüşse true, daha eskiyse veya görülme gizliyse false.
 */
export function wasHereRecently(iso: string | null | undefined): boolean {
  if (!iso) return false;
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return false;
  return Date.now() - then <= WAS_HERE_WINDOW_MS;
}

/** "5 dakika önce" benzeri göreli zaman; Intl desteklenmezse tarih döner. */
export function formatLastSeen(iso: string | null, locale: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  const then = date.getTime();
  if (Number.isNaN(then)) return null;
  const seconds = Math.max(1, Math.floor((Date.now() - then) / 1000));
  const formatter = getRelativeTimeFormatter(locale);
  if (!formatter) {
    return getFallbackDateFormatter(locale)?.format(date) ?? date.toLocaleDateString();
  }
  try {
    if (seconds < 60) return formatter.format(-seconds, 'second');
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return formatter.format(-minutes, 'minute');
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return formatter.format(-hours, 'hour');
    const days = Math.floor(hours / 24);
    return formatter.format(-days, 'day');
  } catch {
    return getFallbackDateFormatter(locale)?.format(date) ?? date.toLocaleDateString();
  }
}
