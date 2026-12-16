import { createContext, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

export type FinanceSectionId =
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

export const FINANCE_SECTIONS: { id: FinanceSectionId; label: string }[] = [
  { id: 'overview', label: '1 · Genel Bakış' },
  { id: 'live', label: '2 · Canlı İşlemler' },
  { id: 'income', label: '3 · Gelir Analizi' },
  { id: 'users', label: '4 · Kullanıcı Finansları' },
  { id: 'calls', label: '5 · Görüşme İşlemleri' },
  { id: 'purchases', label: '6 · Coin Satışları' },
  { id: 'spending', label: '7 · Coin Harcamaları' },
  { id: 'agencies', label: '8 · Ajans Gelirleri' },
  { id: 'payments', label: '9 · Ödeme ve İadeler' },
  { id: 'ledger', label: '10 · Finansal İşlem Defteri' },
  { id: 'reports', label: '11 · PDF Raporları' },
  { id: 'audit', label: '12 · Denetim Kayıtları' },
];

export const PRESETS: { id: string; label: string }[] = [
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
  { id: 'custom', label: 'Özel aralık' },
];

export const TIMEZONES = [
  'Europe/Istanbul',
  'UTC',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'Europe/Madrid',
  'Europe/Rome',
  'Europe/Moscow',
  'Europe/Amsterdam',
  'Europe/Stockholm',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Mexico_City',
  'America/Sao_Paulo',
  'America/Buenos_Aires',
  'America/Bogota',
  'Africa/Cairo',
  'Africa/Casablanca',
  'Africa/Lagos',
  'Africa/Johannesburg',
  'Asia/Riyadh',
  'Asia/Dubai',
  'Asia/Karachi',
  'Asia/Kolkata',
  'Asia/Dhaka',
  'Asia/Bangkok',
  'Asia/Jakarta',
  'Asia/Kuala_Lumpur',
  'Asia/Singapore',
  'Asia/Manila',
  'Asia/Hong_Kong',
  'Asia/Shanghai',
  'Asia/Seoul',
  'Asia/Tokyo',
  'Australia/Sydney',
  'Pacific/Auckland',
];

function isValidTz(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function todayInTz(tz: string): string {
  const zone = isValidTz(tz) ? tz : 'Europe/Istanbul';
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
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

function addMonths(dateStr: string, months: number): string {
  const [y, m] = dateStr.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + months, 1));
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

const initialTz = 'Europe/Istanbul';
const initialRange = presetRange('last30', initialTz);

export const INITIAL_FILTERS: FinanceFiltersState = {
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
  extra: Record<string, unknown> = {},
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

export function hourValue(value: string): number | null {
  if (value.trim() === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(23, Math.round(n)));
}

interface FinanceFilterContextValue {
  state: FinanceFiltersState;
  setField: <K extends keyof FinanceFiltersState>(key: K, value: FinanceFiltersState[K]) => void;
  applyPreset: (preset: string) => void;
  reset: () => void;
  filtersFor: (extra?: Record<string, unknown>) => Record<string, unknown>;
  hFrom: number | null;
  hTo: number | null;
}

const FinanceFilterContext = createContext<FinanceFilterContextValue | null>(null);

export function FinanceFilterProvider({
  children,
  initial,
}: {
  children: ReactNode;
  initial?: Partial<FinanceFiltersState>;
}) {
  const [state, setState] = useState<FinanceFiltersState>(() => ({ ...INITIAL_FILTERS, ...initial }));

  const value = useMemo<FinanceFilterContextValue>(() => {
    const setField: FinanceFilterContextValue['setField'] = (key, val) => {
      setState((prev) => {
        const next = { ...prev, [key]: val };
        if (key === 'timezone') {
          if ((prev.preset === 'custom' || prev.preset === 'all') === false) {
            const range = presetRange(prev.preset, String(val));
            next.from = range.from;
            next.to = range.to;
          }
        }
        return next;
      });
    };
    const applyPreset = (preset: string) => {
      setState((prev) => {
        if (preset === 'custom') return { ...prev, preset };
        const range = presetRange(preset, prev.timezone);
        return { ...prev, preset, from: range.from, to: range.to };
      });
    };
    const reset = () => setState({ ...INITIAL_FILTERS });
    return {
      state,
      setField,
      applyPreset,
      reset,
      filtersFor: (extra) => buildFilters(state, extra),
      hFrom: hourValue(state.hourFrom),
      hTo: hourValue(state.hourTo),
    };
  }, [state]);

  return <FinanceFilterContext.Provider value={value}>{children}</FinanceFilterContext.Provider>;
}

export function useFinanceFilters(): FinanceFilterContextValue {
  const ctx = useContext(FinanceFilterContext);
  if (!ctx) throw new Error('FinanceFilterProvider missing');
  return ctx;
}

export function formatTimeInTz(iso: string | null | undefined, tz: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      timeZone: isValidTz(tz) ? tz : 'Europe/Istanbul',
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(d);
  } catch {
    return d.toLocaleString('tr-TR');
  }
}
