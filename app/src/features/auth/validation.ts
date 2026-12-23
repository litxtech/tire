export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;
export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

/** Supabase varsayılanı 6 karakter; biz istemcide 8 + harf + rakam istiyoruz. */
export function isStrongPassword(value: string): boolean {
  return value.length >= 8 && /[a-zA-Z]/.test(value) && /\d/.test(value);
}

export function isValidUsername(value: string): boolean {
  return USERNAME_PATTERN.test(normalizeUsername(value));
}

/** Güvenli tarih ayrıştırma: geçersiz gün/ay kombinasyonlarını reddeder. */
export function birthDateToISO(day: string, month: string, year: string): string | null {
  const d = Number(day);
  const m = Number(month);
  const y = Number(year);
  if (!Number.isInteger(d) || !Number.isInteger(m) || !Number.isInteger(y)) return null;
  if (y < 1900 || y > new Date().getUTCFullYear()) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  ) {
    return null;
  }
  const iso = `${y.toString().padStart(4, '0')}-${m.toString().padStart(2, '0')}-${d
    .toString()
    .padStart(2, '0')}`;
  return iso;
}

/** Sunucu (Postgres current_date/UTC) ile aynı hesap. */
export function ageOnDate(birthISO: string, today: Date = new Date()): number | null {
  const [y, m, d] = birthISO.split('-').map(Number);
  if (!y || !m || !d) return null;
  let age = today.getUTCFullYear() - y;
  const beforeBirthday =
    today.getUTCMonth() + 1 < m || (today.getUTCMonth() + 1 === m && today.getUTCDate() < d);
  if (beforeBirthday) age -= 1;
  return age;
}

export function isAtLeast18(birthISO: string): boolean {
  const age = ageOnDate(birthISO);
  return age !== null && age >= 18;
}

export function isoToParts(iso: string | null | undefined): { day: string; month: string; year: string } {
  if (!iso) return { day: '', month: '', year: '' };
  const [y, m, d] = iso.split('-');
  return { day: String(Number(d)), month: String(Number(m)), year: y };
}

/** Kayıt için en küçük yaş; sunucudaki `current_date - interval '18 years'` ile aynı. */
export const MIN_AGE_YEARS = 18;
/** Mantıklı üst sınır: bundan eski doğum tarihi kabul edilmez. */
export const MAX_AGE_YEARS = 120;

export type BirthParts = { day: string; month: string; year: string };
export type DateParts = { year: number; month: number; day: number };

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** `today`'dan `years` yıl geri. 29 Şubat gibi o yıl olmayan güne denk gelirse ay sonuna çekilir. */
function minusYearsUtc(today: Date, years: number): DateParts {
  const year = today.getUTCFullYear() - years;
  const month = today.getUTCMonth() + 1;
  return { year, month, day: Math.min(today.getUTCDate(), daysInMonth(year, month)) };
}

/** Seçilebilecek EN YENİ doğum tarihi (bugün 18 yaşına basılan gün). */
export function latestBirthDate(today: Date = new Date()): DateParts {
  return minusYearsUtc(today, MIN_AGE_YEARS);
}

/** Seçilebilecek EN ESKİ doğum tarihi. */
export function earliestBirthDate(today: Date = new Date()): DateParts {
  return minusYearsUtc(today, MAX_AGE_YEARS);
}

/**
 * Tam bir doğum tarihi üçlüsünü seçilebilir aralıkta tutar (çekmece seçici için).
 * Gün, seçilen ayın son gününe; ay ve gün, 18 yaş ve 120 yıl sınırlarına göre
 * kırpılır. Böylece geçersiz bir gün/ay/yıl kombinasyonu seçilemez.
 */
export function clampDateParts(parts: DateParts, today: Date = new Date()): DateParts {
  const latest = latestBirthDate(today);
  const earliest = earliestBirthDate(today);

  const year = Math.min(Math.max(Math.round(parts.year) || latest.year, earliest.year), latest.year);
  let month = Math.min(Math.max(Math.round(parts.month) || 1, 1), 12);
  if (year === latest.year && month > latest.month) month = latest.month;
  if (year === earliest.year && month < earliest.month) month = earliest.month;

  let maxDay = daysInMonth(year, month);
  let minDay = 1;
  if (year === latest.year && month === latest.month) maxDay = Math.min(maxDay, latest.day);
  if (year === earliest.year && month === earliest.month) minDay = earliest.day;

  const day = Math.min(Math.max(Math.round(parts.day) || minDay, minDay), maxDay);
  return { year, month, day };
}

