// Intl.RelativeTimeFormat kurucusu Android'de pahalıdır; yerel ayar başına
// bir kez oluşturulup önbellekten kullanılır (sohbet/kontak listeleri her
// satırda çağırır).
const relativeTimeFormatters = new Map<string, Intl.RelativeTimeFormat | null>();
const fallbackDateFormatters = new Map<string, Intl.DateTimeFormat | null>();
const clockFormatters = new Map<string, Intl.DateTimeFormat | null>();
const weekdayFormatters = new Map<string, Intl.DateTimeFormat | null>();
const shortDateFormatters = new Map<string, Intl.DateTimeFormat | null>();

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

function getClockFormatter(locale: string): Intl.DateTimeFormat | null {
  if (clockFormatters.has(locale)) return clockFormatters.get(locale) ?? null;
  let formatter: Intl.DateTimeFormat | null = null;
  try {
    formatter = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });
  } catch {
    formatter = null;
  }
  clockFormatters.set(locale, formatter);
  return formatter;
}

function getWeekdayFormatter(locale: string): Intl.DateTimeFormat | null {
  if (weekdayFormatters.has(locale)) return weekdayFormatters.get(locale) ?? null;
  let formatter: Intl.DateTimeFormat | null = null;
  try {
    formatter = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  } catch {
    formatter = null;
  }
  weekdayFormatters.set(locale, formatter);
  return formatter;
}

function getShortDateFormatter(locale: string): Intl.DateTimeFormat | null {
  if (shortDateFormatters.has(locale)) return shortDateFormatters.get(locale) ?? null;
  let formatter: Intl.DateTimeFormat | null = null;
  try {
    formatter = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' });
  } catch {
    formatter = null;
  }
  shortDateFormatters.set(locale, formatter);
  return formatter;
}

/**
 * Çevrimdışı karttaki son görülme saati: bugünse yalnız saat ("14:32"),
 * dünse "dün 14:32", daha eskiyse kısa gün/tarih + saat. Cihaz saatine göre
 * yerel ayarda biçimlenir; Intl yoksa kısa tarih/saat dizesine düşer.
 */
export function formatLastSeenClock(iso: string | null | undefined, locale: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  const then = date.getTime();
  if (Number.isNaN(then)) return null;
  const now = new Date();
  let time: string;
  try {
    time = getClockFormatter(locale)?.format(date) ?? date.toLocaleTimeString();
  } catch {
    time = date.toLocaleTimeString();
  }
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dayDiff = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (dayDiff <= 0) return time;
  if (dayDiff === 1) {
    try {
      const yesterday = getRelativeTimeFormatter(locale)?.format(-1, 'day') ?? '';
      return yesterday ? `${yesterday} ${time}` : time;
    } catch {
      return time;
    }
  }
  if (dayDiff < 7) {
    try {
      const weekday = getWeekdayFormatter(locale)?.format(date);
      if (weekday) return `${weekday} ${time}`;
    } catch {
      // kısa tarihe düş
    }
  }
  try {
    const short = getShortDateFormatter(locale)?.format(date);
    if (short) return `${short} ${time}`;
  } catch {
    // yalnız saat
  }
  return time;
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
