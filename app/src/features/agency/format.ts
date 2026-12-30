import {
  formatCurrencyMinor,
  formatDateValue,
  formatDateTimeValue,
  formatDurationValue,
  formatNumberValue,
} from '@/i18n/formatting';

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

/**
 * Baz puanını (10000 bps = %100) seçili dilin yüzde biçimiyle gösterir.
 * `Intl` yüzde simgesinin yerini ve rakam sistemini dile göre çözer: Arapçada
 * "٢٠٪", İngilizcede "20%". Eski hâli `undefined` yerel ayar kullandığı için
 * uygulama dili Arapça olsa bile Latin rakamı basıyordu.
 */
export function percentFromBps(bps: number | null | undefined, locale: string): string {
  const ratio = Number(bps ?? 0) / 10000;
  return formatNumberValue(Number.isFinite(ratio) ? ratio : 0, locale, {
    style: 'percent',
    maximumFractionDigits: 2,
  });
}

/** Tam sayı/ondalık etiket; seçili dilin grup ayıracı ve rakamlarıyla. */
export function numberLabel(value: number | null | undefined, locale: string): string {
  const safe = Number(value ?? 0);
  return formatNumberValue(Number.isFinite(safe) ? safe : 0, locale);
}

/**
 * Sayısal etiketi iki yana bi-directional yalıtarak döndürür (FSI … PDI).
 * RTL bir akışın içine gömülen "1.234,56" gibi parçaların okunma yönünü ve
 * simge yerini korur; metnin kendisine görünmez karakter ekler, bu yüzden
 * yalnız ekrana basılırken kullanılmalı, karşılaştırma/analiz verisine değil.
 */
export function numericIsolate(value: string | number): string {
  return `\u2068${value}\u2069`;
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

/**
 * Saniyeyi saat:dakika:saniye biçiminde gösterir (00:00 veya 0:00:00).
 * Yerel sayı biçimlendirmesi için i18n formatlayıcısını kullanır.
 */
export function durationClock(seconds: number | null | undefined, locale: string): string {
  const safe = Number.isFinite(Number(seconds)) ? Math.max(0, Math.floor(Number(seconds))) : 0;
  return formatDurationValue(safe, locale);
}

/**
 * Tamamlanma yüzdesi (bps → 0-100 arası tam sayıya yuvarlanır).
 * 10000 bps ve üzeri %100 olarak gösterilir. Rakamlar ve yüzde simgesi
 * seçili dilin biçimini izler.
 */
export function completionPercent(bps: number | null | undefined, locale: string): string {
  const safe = Math.min(10000, Math.max(0, Number(bps ?? 0)));
  return formatNumberValue(Math.round(safe / 100) / 100, locale, {
    style: 'percent',
    maximumFractionDigits: 0,
  });
}
