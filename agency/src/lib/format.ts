/**
 * Görüntüleme biçimleyicileri. Para alanları sunucudan minor birimde gelir
 * (örn. 1250 = 12,50 USD); burada yalnızca gösterim ve kullanıcı girdisini
 * minor birime çevirme yapılır, nihai tutar/komisyon hesabı sunucudadır.
 */

const LOCALE = 'tr-TR';

export function fractionDigits(currency: string): number {
  try {
    return (
      new Intl.NumberFormat('en', { style: 'currency', currency: (currency || 'USD').toUpperCase() })
        .resolvedOptions().maximumFractionDigits ?? 2
    );
  } catch {
    return 2;
  }
}

export function money(minor: number | null | undefined, currency: string | null | undefined): string {
  const cur = (currency || 'USD').toUpperCase();
  const amount = Number(minor ?? 0);
  const value = (Number.isFinite(amount) ? amount : 0) / 10 ** fractionDigits(cur);
  try {
    return new Intl.NumberFormat(LOCALE, {
      style: 'currency',
      currency: cur,
      minimumFractionDigits: fractionDigits(cur),
      maximumFractionDigits: fractionDigits(cur),
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${cur}`;
  }
}

export function numberLabel(value: number | null | undefined): string {
  const safe = Number(value ?? 0);
  return new Intl.NumberFormat(LOCALE).format(Number.isFinite(safe) ? safe : 0);
}

export function percentFromBps(bps: number | null | undefined): string {
  const value = Number(bps ?? 0) / 100;
  return `${new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 }).format(Number.isFinite(value) ? value : 0)}%`;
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

/** Minor birimi düzenlenebilir ondalık metne çevirir (örn. 1250 → "12.50"). */
export function minorToInput(minor: number | null | undefined, currency: string): string {
  const digits = fractionDigits(currency);
  const value = Number(minor ?? 0) / 10 ** digits;
  return Number.isFinite(value) ? value.toFixed(digits) : '';
}

export function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

export function dateLabel(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: 'short', year: 'numeric' }).format(d);
}

export function dateTimeLabel(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(LOCALE, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function timeOnlyLabel(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(d);
}

/** Saniyeyi saat:dakika:saniye (veya saatsiz dakika:saniye) biçiminde gösterir. */
export function durationClock(seconds: number | null | undefined): string {
  const safe = Number.isFinite(Number(seconds)) ? Math.max(0, Math.floor(Number(seconds))) : 0;
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Tamamlanma yüzdesi (bps → 0-100 arası tam sayıya yuvarlanır). */
export function completionPercent(bps: number | null | undefined): string {
  const safe = Math.min(10000, Math.max(0, Number(bps ?? 0)));
  return `${Math.round(safe / 100)}%`;
}

function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Bugünün yerel ISO tarihi (YYYY-MM-DD). */
export function todayIso(): string {
  return isoDate(new Date());
}

/** Bugünden `days` gün öncesinin yerel ISO tarihi. */
export function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return isoDate(d);
}

/** Yerel gün başlangıcının UTC ISO zaman damgası. */
export function startOfDayIso(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  return d.toISOString();
}

/** Yerel gün sonunun UTC ISO zaman damgası (gün dahil). */
export function endOfDayIso(dateStr: string): string {
  const d = new Date(`${dateStr}T23:59:59.999`);
  return d.toISOString();
}

export function initialsOf(name: string | null | undefined): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? '' : '';
  return `${first}${last}`.toUpperCase();
}

export function bytesLabel(bytes: number | null | undefined): string {
  const b = Number(bytes ?? 0);
  if (!Number.isFinite(b) || b <= 0) return '0 KB';
  const kb = Math.max(1, Math.round(b / 1024));
  if (kb < 1024) return `${kb} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}
