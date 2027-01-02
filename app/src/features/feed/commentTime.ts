import type { TranslationKey } from '@/i18n';

type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;

/**
 * Yorumun yapılma zamanı etiketi: yakın zamanlarda "5 dk önce" gibi göreli,
 * bir haftadan eski yorumlarda cihazın tarih/saat biçimiyle tam tarih.
 */
export function formatCommentTime(
  iso: string,
  t: Translate,
  formatDateTime: (value: string) => string,
  now: number = Date.now()
): string {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return '';
  const diffMs = Math.max(0, now - then);
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return t('feed.time.justNow');
  if (minutes < 60) return t('feed.time.minutesAgo', { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('feed.time.hoursAgo', { count: hours });
  const days = Math.floor(hours / 24);
  if (days < 7) return t('feed.time.daysAgo', { count: days });
  return formatDateTime(iso);
}
