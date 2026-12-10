/** "5 dakika önce" benzeri göreli zaman; Intl desteklenmezse tarih döner. */
export function formatLastSeen(iso: string | null, locale: string): string | null {
  if (!iso) return null;
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return null;
  const seconds = Math.max(1, Math.floor((Date.now() - then) / 1000));
  try {
    const formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    if (seconds < 60) return formatter.format(-seconds, 'second');
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return formatter.format(-minutes, 'minute');
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return formatter.format(-hours, 'hour');
    const days = Math.floor(hours / 24);
    return formatter.format(-days, 'day');
  } catch {
    return new Date(iso).toLocaleDateString(locale);
  }
}
