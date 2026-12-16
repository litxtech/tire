/**
 * Ülke saatleri için yerel (cihaz üstü) Intl biçimlendiricileri. Ağ isteği
 * yapılmaz; biçimlendiriciler saat dilimi + yerel ayar başına önbelleğe alınır.
 */
const clockFormatters = new Map<string, Intl.DateTimeFormat>();
const dateFormatters = new Map<string, Intl.DateTimeFormat>();
const offsetFormatters = new Map<string, Intl.DateTimeFormat>();

type ClockTimeFormat = 'auto' | '12h' | '24h';

function buildClockFormatter(
  locale: string,
  timeZone: string,
  timeFormat: ClockTimeFormat
): Intl.DateTimeFormat {
  const options: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  };
  if (timeFormat === '12h') options.hourCycle = 'h12';
  else if (timeFormat === '24h') options.hourCycle = 'h23';
  try {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone });
  } catch {
    try {
      return new Intl.DateTimeFormat(locale, options);
    } catch {
      return new Intl.DateTimeFormat('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      });
    }
  }
}

export function formatClockTime(
  timestamp: number,
  timeZone: string,
  locale: string,
  timeFormat: ClockTimeFormat
): string {
  const key = `${locale}|${timeZone}|${timeFormat}`;
  let formatter = clockFormatters.get(key);
  if (!formatter) {
    formatter = buildClockFormatter(locale, timeZone, timeFormat);
    clockFormatters.set(key, formatter);
  }
  try {
    return formatter.format(new Date(timestamp));
  } catch {
    return '--:--:--';
  }
}

export function formatClockDate(timestamp: number, timeZone: string, locale: string): string {
  const key = `${locale}|${timeZone}`;
  let formatter = dateFormatters.get(key);
  if (!formatter) {
    try {
      formatter = new Intl.DateTimeFormat(locale, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone,
      });
    } catch {
      try {
        formatter = new Intl.DateTimeFormat(locale, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        });
      } catch {
        formatter = new Intl.DateTimeFormat('en-US', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        });
      }
    }
    dateFormatters.set(key, formatter);
  }
  try {
    return formatter.format(new Date(timestamp));
  } catch {
    return '';
  }
}

function buildOffsetFormatter(locale: string, timeZone: string): Intl.DateTimeFormat {
  try {
    return new Intl.DateTimeFormat(locale, {
      timeZone,
      timeZoneName: 'short',
      hour: '2-digit',
    });
  } catch {
    return new Intl.DateTimeFormat(locale, { timeZoneName: 'short', hour: '2-digit' });
  }
}

/** "GMT+3" gibi yerelleştirilmiş kısa saat dilimi etiketi. */
export function formatZoneOffset(
  timestamp: number,
  timeZone: string,
  locale: string
): string {
  const key = `${locale}|${timeZone}`;
  let formatter = offsetFormatters.get(key);
  if (!formatter) {
    formatter = buildOffsetFormatter(locale, timeZone);
    offsetFormatters.set(key, formatter);
  }
  try {
    const parts = formatter.formatToParts(new Date(timestamp));
    return parts.find((part) => part.type === 'timeZoneName')?.value ?? '';
  } catch {
    return '';
  }
}

const hourFormatters = new Map<string, Intl.DateTimeFormat>();

/** Saat dilimindeki 0-23 arası yerel saati döndürür (gündüz/gece vurgusu için). */
export function getZoneHour(timestamp: number, timeZone: string): number {
  let formatter = hourFormatters.get(timeZone);
  if (!formatter) {
    try {
      formatter = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hour: '2-digit',
        hourCycle: 'h23',
      });
    } catch {
      formatter = new Intl.DateTimeFormat('en-US', {
        hour: '2-digit',
        hourCycle: 'h23',
      });
    }
    hourFormatters.set(timeZone, formatter);
  }
  try {
    const hour = Number(formatter.format(new Date(timestamp)).replace(/[^0-9]/g, ''));
    return Number.isFinite(hour) ? ((hour % 24) + 24) % 24 : 12;
  } catch {
    return 12;
  }
}
