const LOCALE = 'tr-TR';

export function fmtNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  try {
    return new Intl.NumberFormat(LOCALE).format(Number(value));
  } catch {
    return String(value);
  }
}

export function fmtCoins(value: number | null | undefined): string {
  const text = fmtNumber(value);
  return text === '—' ? text : `${text} coin`;
}

export function fmtMoney(minor: number | null | undefined, currency = 'USD'): string {
  if (minor === null || minor === undefined || Number.isNaN(Number(minor))) return '—';
  const amount = Number(minor) / 100;
  try {
    return new Intl.NumberFormat(LOCALE, {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

export function fmtPercentBps(bps: number | null | undefined): string {
  if (bps === null || bps === undefined) return 'Tanımsız';
  const percent = Number(bps) / 100;
  try {
    return `%${new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 }).format(percent)}`;
  } catch {
    return `%${percent}`;
  }
}

function asDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function fmtDate(value: string | null | undefined): string {
  const date = asDate(value);
  if (!date) return '—';
  try {
    return new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function fmtDateTime(value: string | null | undefined): string {
  const date = asDate(value);
  if (!date) return '—';
  try {
    return new Intl.DateTimeFormat(LOCALE, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

export function fmtRelative(value: string | null | undefined): string {
  const date = asDate(value);
  if (!date) return '—';
  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  const abs = Math.abs(diffSeconds);
  const suffix = diffSeconds < 0 ? 'önce' : 'sonra';
  if (abs < 60) return diffSeconds < 0 ? 'az önce' : 'şimdi';
  if (abs < 3600) return `${Math.round(abs / 60)} dk ${suffix}`;
  if (abs < 86400) return `${Math.round(abs / 3600)} sa ${suffix}`;
  if (abs < 2592000) return `${Math.round(abs / 86400)} gün ${suffix}`;
  return `${Math.round(abs / 2592000)} ay ${suffix}`;
}

export function shortId(value: string | null | undefined): string {
  if (!value) return '—';
  return value.length > 12 ? `${value.slice(0, 8)}…` : value;
}

export function fmtDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return '—';
  const total = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return minutes > 0 ? `${minutes} dk ${rest} sn` : `${rest} sn`;
}

export function fmtBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return '—';
  const value = Number(bytes);
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(0)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

export function isoDaysAgo(daysAgo: number, endOfDay = false): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  date.setHours(endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0, endOfDay ? 999 : 0);
  return date.toISOString();
}

export function localizedName(value: Record<string, string> | null | undefined): string {
  if (!value) return '—';
  return value.tr || value.en || Object.values(value)[0] || '—';
}
