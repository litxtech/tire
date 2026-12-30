import { getCountry } from '@/features/countries/helpers';
import {
  currencyFractionDigits,
  formatCurrencyMinor,
  formatDateValue,
  formatDateTimeValue,
  formatDurationValue,
} from '@/i18n/formatting';

/** Ülkenin ISO 4217 para birimi merkezi ülke verisinden okunur; yoksa null. */
export function localCurrencyForCountry(code: string | null | undefined): string | null {
  const currency = getCountry(code)?.currency;
  return currency ? currency : null;
}

export function formatMoney(
  amountMinor: number,
  currency: string,
  locale: string
): string {
  return formatCurrencyMinor(amountMinor, currency, locale);
}

export function formatUsd(amountMinor: number, locale: string): string {
  return formatCurrencyMinor(amountMinor, 'USD', locale);
}

/**
 * USD kuru (1 USD = rateMicros / 1e6 hedef para) ile yerel tutarın minor birimi.
 * Hedef para biriminin ondalık basamağı kullanılır (JPY 0, KWD 3).
 */
export function toLocalMinor(
  usdMinor: number,
  rateMicros: number,
  currency: string
): number {
  const digits = currencyFractionDigits(currency);
  const usdMajor = usdMinor / 100;
  return Math.round((usdMajor * rateMicros * 10 ** digits) / 1_000_000);
}

/** "12", "12.5", "12,50" gibi girişi güvenli şekilde minor birime çevirir. */
export function parseUsdToMinor(input: string): number | null {
  const value = input.trim().replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  const cents = `${fraction}00`.slice(0, 2);
  const minor = Number(whole) * 100 + Number(cents);
  if (!Number.isSafeInteger(minor) || minor <= 0) return null;
  return minor;
}

export function formatClock(seconds: number, locale?: string): string {
  if (locale) return formatDurationValue(seconds, locale);
  const safe = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

export function formatDate(iso: string, locale: string): string {
  return formatDateValue(iso, locale);
}

export function formatDateTime(iso: string, locale: string): string {
  return formatDateTimeValue(iso, locale);
}

export function shortId(id: string): string {
  return id.slice(0, 8).toUpperCase();
}

/**
 * Kripto varış adresini ekranlarda maskeyle göster: ilk 6 ve son 6 karakter.
 * Sunucudaki crypto_address_mask ile aynı biçimdir; tam adres yalnızca
 * kullanıcının kendi kayıt formunda ve yetkili finans ekranında görünür.
 */
export function maskCryptoAddress(address: string | null | undefined): string {
  if (!address) return '—';
  const compact = address.trim();
  if (compact.length <= 12) return `${compact.slice(0, 4)}…`;
  return `${compact.slice(0, 6)}…${compact.slice(-6)}`;
}

export function maskIban(iban: string | null): string {
  if (!iban) return '—';
  const compact = iban.replace(/\s/g, '');
  if (compact.length <= 4) return compact;
  return `${'*'.repeat(Math.min(compact.length - 4, 16))}${compact.slice(-4)}`;
}
