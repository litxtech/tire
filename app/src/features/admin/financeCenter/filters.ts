export type FinanceSectionKey =
  | 'overview'
  | 'live'
  | 'income'
  | 'users'
  | 'calls'
  | 'purchases'
  | 'spending'
  | 'agencies'
  | 'payments'
  | 'ledger'
  | 'reports'
  | 'audit';

export const FINANCE_TABS: { key: FinanceSectionKey; label: string }[] = [
  { key: 'overview', label: '1 Genel Bakış' },
  { key: 'live', label: '2 Canlı' },
  { key: 'income', label: '3 Gelir' },
  { key: 'users', label: '4 Kullanıcı' },
  { key: 'calls', label: '5 Görüşme' },
  { key: 'purchases', label: '6 Coin Satış' },
  { key: 'spending', label: '7 Coin Harcama' },
  { key: 'agencies', label: '8 Ajans' },
  { key: 'payments', label: '9 Ödeme/İade' },
  { key: 'ledger', label: '10 Defter' },
  { key: 'reports', label: '11 PDF' },
  { key: 'audit', label: '12 Denetim' },
];

export const FINANCE_PRESETS: { id: string; label: string }[] = [
  { id: 'today', label: 'Bugün' },
  { id: 'yesterday', label: 'Dün' },
  { id: 'last7', label: 'Son 7 gün' },
  { id: 'last30', label: 'Son 30 gün' },
  { id: 'this_week', label: 'Bu hafta' },
  { id: 'last_week', label: 'Geçen hafta' },
  { id: 'this_month', label: 'Bu ay' },
  { id: 'last_month', label: 'Geçen ay' },
  { id: 'this_year', label: 'Bu yıl' },
  { id: 'last_year', label: 'Geçen yıl' },
  { id: 'all', label: 'Tüm zamanlar' },
];

export const FINANCE_TIMEZONES = [
  'Europe/Istanbul',
  'UTC',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Moscow',
  'America/New_York',
  'America/Los_Angeles',
  'America/Sao_Paulo',
  'Africa/Cairo',
  'Africa/Casablanca',
  'Asia/Riyadh',
  'Asia/Dubai',
  'Asia/Karachi',
  'Asia/Kolkata',
  'Asia/Jakarta',
  'Asia/Manila',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export interface FinanceFiltersState {
  preset: string;
  from: string;
  to: string;
  timezone: string;
  hourFrom: string;
  hourTo: string;
  search: string;
  userId: string;
  txnId: string;
  callId: string;
  txnType: string;
  currency: string;
  country: string;
  platform: string;
  provider: string;
  status: string;
  agencyId: string;
}

function isValidTz(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function safeTz(tz: string): string {
  return isValidTz(tz) ? tz : 'Europe/Istanbul';
}

export function todayInTz(tz: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: safeTz(tz),
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function shiftDate(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function monthStart(dateStr: string): string {
  return `${dateStr.slice(0, 7)}-01`;
}

function monthEnd(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0);
  return d.toISOString().slice(0, 10);
}

const MONTH_LABELS_TR = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];

export function lastDaysRangeFrom(today: string, days: number): { from: string; to: string } {
  const safeDays = Math.max(1, Math.floor(days));
  return { from: shiftDate(today, -(safeDays - 1)), to: today };
}

export function monthRangeFor(month: string, today: string): { from: string; to: string } {
  const start = `${month}-01`;
  return { from: start, to: month === today.slice(0, 7) ? today : monthEnd(start) };
}

export function addMonthKey(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const name = MONTH_LABELS_TR[m - 1] ?? month;
  return `${name} ${y}`;
}

export function presetRange(preset: string, tz: string): { from: string; to: string } {
  const today = todayInTz(tz);
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case 'yesterday': {
      const y = shiftDate(today, -1);
      return { from: y, to: y };
    }
    case 'last7':
      return { from: shiftDate(today, -6), to: today };
    case 'last30':
      return { from: shiftDate(today, -29), to: today };
    case 'this_week': {
      const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
      const offset = (dow + 6) % 7;
      return { from: shiftDate(today, -offset), to: today };
    }
    case 'last_week': {
      const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
      const offset = (dow + 6) % 7;
      const thisMonday = shiftDate(today, -offset);
      return { from: shiftDate(thisMonday, -7), to: shiftDate(thisMonday, -1) };
    }
    case 'this_month':
      return { from: monthStart(today), to: today };
    case 'last_month': {
      const lastMonthDay = shiftDate(monthStart(today), -1);
      return { from: monthStart(lastMonthDay), to: monthEnd(lastMonthDay) };
    }
    case 'this_year':
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case 'last_year': {
      const year = Number(today.slice(0, 4)) - 1;
      return { from: `${year}-01-01`, to: `${year}-12-31` };
    }
    case 'all':
      return { from: '2000-01-01', to: today };
    default:
      return { from: today, to: today };
  }
}

const initialTz = 'Europe/Istanbul';
const initialRange = presetRange('last30', initialTz);

export const INITIAL_FINANCE_FILTERS: FinanceFiltersState = {
  preset: 'last30',
  from: initialRange.from,
  to: initialRange.to,
  timezone: initialTz,
  hourFrom: '',
  hourTo: '',
  search: '',
  userId: '',
  txnId: '',
  callId: '',
  txnType: '',
  currency: '',
  country: '',
  platform: '',
  provider: '',
  status: '',
  agencyId: '',
};

export function buildFilters(
  state: FinanceFiltersState,
  extra: Record<string, unknown> = {}
): Record<string, unknown> {
  const f: Record<string, unknown> = { ...extra };
  const set = (key: string, value: string) => {
    const trimmed = value.trim();
    if (trimmed) f[key] = trimmed;
  };
  set('search', state.search);
  set('user_id', state.userId);
  set('txn_id', state.txnId);
  set('call_id', state.callId);
  set('txn_type', state.txnType);
  if (state.currency.trim()) f.currency = state.currency.trim().toUpperCase();
  if (state.country.trim()) f.country = state.country.trim().toUpperCase();
  if (state.platform.trim()) f.platform = state.platform.trim().toLowerCase();
  set('provider', state.provider);
  set('status', state.status);
  set('agency_id', state.agencyId);
  return f;
}

export interface FinanceDrillOptions {
  preset?: string;
  status?: string;
  txnType?: string;
  userId?: string;
  country?: string;
  platform?: string;
  agencyId?: string;
  search?: string;
  sort?: string;
  group?: string;
  subTab?: string;
  withdrawalStatus?: string;
}

export interface FinanceDrillExtra {
  nonce: number;
  sort?: string;
  group?: string;
  subTab?: string;
  withdrawalStatus?: string;
}

export function liveFilters(state: FinanceFiltersState): Record<string, unknown> {
  const f = buildFilters(state);
  if (state.from.trim()) f.from = state.from.trim();
  if (state.to.trim()) f.to = state.to.trim();
  const hf = hourValue(state.hourFrom);
  if (hf !== null) f.hour_from = hf;
  const ht = hourValue(state.hourTo);
  if (ht !== null) f.hour_to = ht;
  return f;
}

export function hourValue(value: string): number | null {
  if (value.trim() === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(23, Math.round(n)));
}

export function presetRangeFor(preset: string, state: FinanceFiltersState): { from: string; to: string } {
  return presetRange(preset, state.timezone);
}

export function filterSummaryText(state: FinanceFiltersState): string {
  const parts: string[] = [];
  parts.push(`Tarih aralığı: ${state.from} – ${state.to}`);
  parts.push(`Saat dilimi: ${state.timezone}`);
  if (state.hourFrom.trim() || state.hourTo.trim()) {
    parts.push(`Saat filtresi: ${state.hourFrom || '00'}–${state.hourTo || '23'}`);
  }
  const pairs: [string, string][] = [
    ['Arama', state.search],
    ['Kullanıcı ID', state.userId],
    ['İşlem ID', state.txnId],
    ['Görüşme ID', state.callId],
    ['İşlem türü', state.txnType],
    ['Para birimi', state.currency],
    ['Ülke', state.country],
    ['Platform', state.platform],
    ['Sağlayıcı', state.provider],
    ['Durum', state.status],
    ['Ajans ID', state.agencyId],
  ];
  for (const [label, value] of pairs) {
    if (value.trim()) parts.push(`${label}: ${value.trim()}`);
  }
  return parts.join(' · ');
}
