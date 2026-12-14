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

export function maxBirthDate(): string {
  const date = new Date();
  date.setUTCFullYear(date.getUTCFullYear() - 18);
  return date.toISOString().slice(0, 10);
}

export function minBirthDate(): string {
  const date = new Date();
  date.setUTCFullYear(date.getUTCFullYear() - 120);
  return date.toISOString().slice(0, 10);
}

export function deviceLanguage(): string {
  return (navigator.language || 'en').split('-')[0].toLowerCase();
}
