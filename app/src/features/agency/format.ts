import { formatCurrencyMinor, formatDateValue, formatDateTimeValue } from '@/i18n/formatting';

export function money(minor: number | null | undefined, currency: string, locale: string): string {
  const amount = Number(minor ?? 0);
  return formatCurrencyMinor(Number.isFinite(amount) ? amount : 0, currency || 'USD', locale);
}

export function dateLabel(iso: string | null | undefined, locale: string): string {
  if (!iso) return '—';
  return formatDateValue(iso, locale);
}

export function dateTimeLabel(iso: string | null | undefined, locale: string): string {
  if (!iso) return '—';
  return formatDateTimeValue(iso, locale);
}

export function percentFromBps(bps: number | null | undefined): string {
  const value = Number(bps ?? 0) / 100;
  return `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value)}%`;
}

export function numberLabel(value: number | null | undefined): string {
  const safe = Number(value ?? 0);
  return new Intl.NumberFormat().format(Number.isFinite(safe) ? safe : 0);
}

/**
 * Kullanıcının girdiği ondalık tutarı para biriminin minor birimine çevirir.
 * `12,50` ve `12.50` kabul edilir; geçersiz veya sıfır/negatif değerde null.
 */
export function parseAmountToMinor(input: string, currency: string): number | null {
  const normalized = input.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d{0,6})?$/.test(normalized)) return null;
  const digits = fractionDigits(currency);
  const [whole, fraction = ''] = normalized.split('.');
  const fractionPadded = `${fraction}${'0'.repeat(digits)}`.slice(0, digits);
  const minor = Number(whole) * 10 ** digits + Number(fractionPadded || '0');
  if (!Number.isSafeInteger(minor) || minor <= 0) return null;
  return minor;
}

export function fractionDigits(currency: string): number {
  try {
    return (
      new Intl.NumberFormat('en', { style: 'currency', currency: currency.toUpperCase() })
        .resolvedOptions().maximumFractionDigits ?? 2
    );
  } catch {
    return 2;
  }
}

export function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}
