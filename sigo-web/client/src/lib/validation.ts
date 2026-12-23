export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;

export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidUsername(value: string): boolean {
  return USERNAME_PATTERN.test(normalizeUsername(value));
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

export function isStrongPassword(value: string): boolean {
  return value.length >= 8 && /[a-zA-Z]/.test(value) && /\d/.test(value);
}

export function ageOnDate(birthISO: string, today = new Date()): number | null {
  const [year, month, day] = birthISO.split('-').map(Number);
  if (!year || !month || !day) return null;
  let age = today.getUTCFullYear() - year;
  const beforeBirthday =
    today.getUTCMonth() + 1 < month ||
    (today.getUTCMonth() + 1 === month && today.getUTCDate() < day);
  if (beforeBirthday) age -= 1;
  return age;
}

export function isAtLeast18(birthISO: string): boolean {
  const age = ageOnDate(birthISO);
  return age !== null && age >= 18;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** today'dan years yıl geri; o yıl olmayan güne (29 Şubat) denk gelirse ay sonuna çekilir. */
function minusYearsUtc(years: number, today = new Date()): string {
  const year = today.getUTCFullYear() - years;
  const month = today.getUTCMonth() + 1;
  const day = Math.min(today.getUTCDate(), daysInMonth(year, month));
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Seçilebilecek en yeni doğum tarihi (bugün 18 yaşına basılan gün). */
export function maxBirthDate(): string {
  return minusYearsUtc(18);
}

/** Seçilebilecek en eski doğum tarihi. */
export function minBirthDate(): string {
  return minusYearsUtc(120);
}

/**
 * Yazılarak girilen tarih takvim sınırının dışındaysa en yakın geçerli tarihe çeker
 * (bazı tarayıcılar type="date" alanında max/min dışı değer yazılmasına izin verir).
 */
export function clampBirthDate(value: string): string {
  if (!value) return '';
  const max = maxBirthDate();
  const min = minBirthDate();
  if (value > max) return max;
  if (value < min) return min;
  return value;
}

export function deviceLanguage(): string {
  return (navigator.language || 'en').split('-')[0].toLowerCase();
}
