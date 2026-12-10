export type DateFormatPreference = 'auto' | 'dmy' | 'mdy' | 'ymd';
export type TimeFormatPreference = 'auto' | '12h' | '24h';
export type CurrencyDisplayPreference = 'auto' | 'usd' | 'local';

export interface FormatSettings {
  timeZone: string | null;
  dateFormat: DateFormatPreference;
  timeFormat: TimeFormatPreference;
  currencyDisplay: CurrencyDisplayPreference;
}

let activeSettings: FormatSettings = {
  timeZone: null,
  dateFormat: 'auto',
  timeFormat: 'auto',
  currencyDisplay: 'auto',
};

export function setFormatSettings(next: FormatSettings): void {
  activeSettings = next;
}

function safeTimeZone(): string | undefined {
  return activeSettings.timeZone ?? undefined;
}

export function formatNumberValue(
  value: number,
  locale: string,
  options?: Intl.NumberFormatOptions
): string {
  try {
    return new Intl.NumberFormat(locale, options).format(value);
  } catch {
    return String(value);
  }
}

/** Süre etiketini (ss:dd:dd) seçili yerel ayarın rakamlarıyla üretir. */
export function formatDurationValue(seconds: number, locale: string): string {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  const pad = (value: number) =>
    formatNumberValue(value, locale, { minimumIntegerDigits: 2, useGrouping: false });
  return hours > 0
    ? `${formatNumberValue(hours, locale, { useGrouping: false })}:${pad(minutes)}:${pad(rest)}`
    : `${pad(minutes)}:${pad(rest)}`;
}

/** ISO 4217 para biriminin standart ondalık basamak sayısı (JPY 0, KWD 3, USD 2). */
export function currencyFractionDigits(currency: string): number {
  try {
    const resolved = new Intl.NumberFormat('en', {
      style: 'currency',
      currency: currency.toUpperCase(),
    }).resolvedOptions();
    return resolved.maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}

/** Tutar minor birimdedir (USD için sent). Para biriminin kendi ondalığı kullanılır. */
export function formatCurrencyMinor(
  amountMinor: number,
  currency: string,
  locale: string
): string {
  const code = currency.toUpperCase();
  const digits = currencyFractionDigits(code);
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(amountMinor / 10 ** digits);
  } catch {
    return `${code} ${(amountMinor / 10 ** digits).toFixed(digits)}`;
  }
}

function dateParts(date: Date, locale: string): { day: string; month: string; year: string; separator: string } {
  try {
    const parts = new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: safeTimeZone(),
    }).formatToParts(date);
    const day = parts.find((part) => part.type === 'day')?.value ?? '';
    const month = parts.find((part) => part.type === 'month')?.value ?? '';
    const year = parts.find((part) => part.type === 'year')?.value ?? '';
    const separator = parts.find((part) => part.type === 'literal')?.value.trim() || '/';
    return { day, month, year, separator };
  } catch {
    return {
      day: String(date.getDate()).padStart(2, '0'),
      month: String(date.getMonth() + 1).padStart(2, '0'),
      year: String(date.getFullYear()),
      separator: '/',
    };
  }
}

export function formatDateValue(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;

  if (activeSettings.dateFormat !== 'auto') {
    const { day, month, year, separator } = dateParts(date, locale);
    if (activeSettings.dateFormat === 'dmy') return `${day}${separator}${month}${separator}${year}`;
    if (activeSettings.dateFormat === 'mdy') return `${month}${separator}${day}${separator}${year}`;
    return `${year}${separator}${month}${separator}${day}`;
  }

  try {
    return new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: safeTimeZone(),
    }).format(date);
  } catch {
    return date.toLocaleDateString();
  }
}

export function formatLongDateValue(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: safeTimeZone(),
    }).format(date);
  } catch {
    return date.toLocaleDateString();
  }
}

export function formatTimeValue(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const hour12 =
    activeSettings.timeFormat === '12h'
      ? true
      : activeSettings.timeFormat === '24h'
        ? false
        : undefined;
  try {
    return new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      hour12,
      timeZone: safeTimeZone(),
    }).format(date);
  } catch {
    return date.toLocaleTimeString();
  }
}

export function formatDateTimeValue(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const hour12 =
    activeSettings.timeFormat === '12h'
      ? true
      : activeSettings.timeFormat === '24h'
        ? false
        : undefined;
  try {
    const dateLabel =
      activeSettings.dateFormat === 'auto'
        ? new Intl.DateTimeFormat(locale, {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            timeZone: safeTimeZone(),
          }).format(date)
        : formatDateValue(iso, locale);
    const timeLabel = new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      hour12,
      timeZone: safeTimeZone(),
    }).format(date);
    return `${dateLabel} ${timeLabel}`;
  } catch {
    return date.toLocaleString();
  }
}

/** Görüşme listesindeki kısa tarih (gün + kısa ay). */
export function formatShortDateValue(iso: string, locale: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  if (activeSettings.dateFormat !== 'auto') {
    const { day, month, year, separator } = dateParts(date, locale);
    if (activeSettings.dateFormat === 'dmy') return `${day}${separator}${month}`;
    if (activeSettings.dateFormat === 'mdy') return `${month}${separator}${day}`;
    return `${year}${separator}${month}${separator}${day}`;
  }
  try {
    return new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      timeZone: safeTimeZone(),
    }).format(date);
  } catch {
    return iso;
  }
}

export function formatTimeZoneLabel(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en', {
      timeZone,
      timeZoneName: 'short',
    })
      .formatToParts(new Date())
      .find((part) => part.type === 'timeZoneName')?.value ?? timeZone;
  } catch {
    return timeZone;
  }
}
