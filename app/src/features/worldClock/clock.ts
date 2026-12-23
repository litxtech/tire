/**
 * Ülke saatleri için yerel (cihaz üstü) Intl biçimlendiricileri. Ağ isteği
 * yapılmaz.
 *
 * Android'de `Intl.DateTimeFormat` kurmak pahalıdır ve ekran açılışında görünür
 * her karo için üçer biçimlendirici (saat, ofset etiketi, gündüz/gece saati)
 * kurulurdu. Artık saat dilimi başına tek bir ölçüm biçimlendiricisiyle UTC
 * ofseti bir kez hesaplanır; saat metni ve gündüz/gece saati, ofsetle kaydırılmış
 * zaman damgasını saat dilimi başına tek bir ortak UTC biçimlendiricisinden alır.
 * Hızlı yol ilk kullanımda eski yolla karşılaştırılır; sonuç farklıysa kalıcı
 * olarak kapatılır ve eski yol kullanılır.
 */
const clockFormatters = new Map<string, Intl.DateTimeFormat>();
const dateFormatters = new Map<string, Intl.DateTimeFormat>();
const offsetFormatters = new Map<string, Intl.DateTimeFormat>();
const hourFormatters = new Map<string, Intl.DateTimeFormat>();
const utcClockFormatters = new Map<string, Intl.DateTimeFormat>();
const offsetProbes = new Map<string, Intl.DateTimeFormat | null>();
const zoneOffsets = new Map<string, { offsetMs: number; at: number }>();
const zoneLabels = new Map<string, { label: string; at: number }>();

type ClockTimeFormat = 'auto' | '12h' | '24h';

/** Yaz saati geçişleri nedeniyle ofset ve etiket en fazla 5 dakika önbellekte tutulur. */
const ZONE_CACHE_TTL_MS = 5 * 60_000;
const OFFSET_PROBE_LOCALE = 'en-US';

/** Hızlı yolun durumu: ilk kullanımda doğrulanır, farklı çıkarsa kapanır. */
let fastPath: 'unknown' | 'on' | 'off' = 'unknown';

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

function buildUtcClockFormatter(locale: string, timeFormat: ClockTimeFormat): Intl.DateTimeFormat {
  const options: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'UTC',
  };
  if (timeFormat === '12h') options.hourCycle = 'h12';
  else if (timeFormat === '24h') options.hourCycle = 'h23';
  try {
    return new Intl.DateTimeFormat(locale, options);
  } catch {
    try {
      return new Intl.DateTimeFormat(locale, {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        timeZone: 'UTC',
      });
    } catch {
      return new Intl.DateTimeFormat('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
        timeZone: 'UTC',
      });
    }
  }
}

/** Saat dilimi başına tek ölçüm biçimlendiricisi (UTC ofseti için sayısal parçalar). */
function buildOffsetProbe(timeZone: string): Intl.DateTimeFormat | null {
  try {
    return new Intl.DateTimeFormat(OFFSET_PROBE_LOCALE, {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return null;
  }
}

/** Saat diliminin o andaki UTC ofseti (ms). Hesaplanamazsa null döner. */
function zoneOffsetMs(timestamp: number, timeZone: string): number | null {
  const cached = zoneOffsets.get(timeZone);
  if (cached && Math.abs(timestamp - cached.at) < ZONE_CACHE_TTL_MS) return cached.offsetMs;
  let probe = offsetProbes.get(timeZone);
  if (probe === undefined) {
    probe = buildOffsetProbe(timeZone);
    offsetProbes.set(timeZone, probe);
  }
  if (!probe) return null;
  try {
    const parts = probe.formatToParts(new Date(timestamp));
    let year = 0;
    let month = 0;
    let day = 0;
    let hour = 0;
    let minute = 0;
    let second = 0;
    for (const part of parts) {
      if (part.type === 'year') year = Number(part.value);
      else if (part.type === 'month') month = Number(part.value);
      else if (part.type === 'day') day = Number(part.value);
      else if (part.type === 'hour') hour = Number(part.value);
      else if (part.type === 'minute') minute = Number(part.value);
      else if (part.type === 'second') second = Number(part.value);
    }
    if (!year || !month || !day) return null;
    const asUtc = Date.UTC(year, month - 1, day, hour % 24, minute, second);
    const offsetMs = asUtc - Math.floor(timestamp / 1000) * 1000;
    if (!Number.isFinite(offsetMs)) return null;
    zoneOffsets.set(timeZone, { offsetMs, at: timestamp });
    return offsetMs;
  } catch {
    return null;
  }
}

function intlClockTime(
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

export function formatClockTime(
  timestamp: number,
  timeZone: string,
  locale: string,
  timeFormat: ClockTimeFormat
): string {
  if (fastPath !== 'off') {
    const offsetMs = zoneOffsetMs(timestamp, timeZone);
    if (offsetMs !== null) {
      try {
        const key = `${locale}|${timeFormat}`;
        let formatter = utcClockFormatters.get(key);
        if (!formatter) {
          formatter = buildUtcClockFormatter(locale, timeFormat);
          utcClockFormatters.set(key, formatter);
        }
        const value = formatter.format(new Date(timestamp + offsetMs));
        if (fastPath === 'unknown') {
          fastPath = value === intlClockTime(timestamp, timeZone, locale, timeFormat) ? 'on' : 'off';
        }
        if (fastPath === 'on') return value;
      } catch {
        // Hızlı yol başarısız oldu; aşağıda eski yol denenir.
      }
    }
  }
  return intlClockTime(timestamp, timeZone, locale, timeFormat);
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

/**
 * "GMT+3" gibi yerelleştirilmiş kısa saat dilimi etiketi. Etiket ofsetle birlikte
 * önbelleğe alınır; karolar her dakika yeniden `formatToParts` çalıştırmaz.
 */
export function formatZoneOffset(
  timestamp: number,
  timeZone: string,
  locale: string
): string {
  const key = `${locale}|${timeZone}`;
  const cached = zoneLabels.get(key);
  if (cached && Math.abs(timestamp - cached.at) < ZONE_CACHE_TTL_MS) return cached.label;
  let formatter = offsetFormatters.get(key);
  if (!formatter) {
    formatter = buildOffsetFormatter(locale, timeZone);
    offsetFormatters.set(key, formatter);
  }
  try {
    const parts = formatter.formatToParts(new Date(timestamp));
    const label = parts.find((part) => part.type === 'timeZoneName')?.value ?? '';
    zoneLabels.set(key, { label, at: timestamp });
    return label;
  } catch {
    return '';
  }
}

/** Saat dilimindeki 0-23 arası yerel saati döndürür (gündüz/gece vurgusu için). */
export function getZoneHour(timestamp: number, timeZone: string): number {
  if (fastPath !== 'off') {
    const offsetMs = zoneOffsetMs(timestamp, timeZone);
    if (offsetMs !== null) {
      try {
        return new Date(timestamp + offsetMs).getUTCHours();
      } catch {
        // Eski yola düş.
      }
    }
  }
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
