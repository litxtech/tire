import type { TranslationKey } from '@/i18n';
import {
  formatDateValue,
  formatDurationValue,
  formatShortDateValue,
  formatTimeValue,
} from '@/i18n/formatting';
import type { CallRecord } from './types';

export function formatDuration(seconds: number | null | undefined, locale?: string): string {
  const total = Math.max(0, Math.floor(seconds ?? 0));
  if (locale) return formatDurationValue(total, locale);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(rest).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function resolvedDuration(call: CallRecord): number {
  if (typeof call.durationSeconds === 'number') return call.durationSeconds;
  if (call.answeredAt && call.endedAt) {
    const ms = new Date(call.endedAt).getTime() - new Date(call.answeredAt).getTime();
    return Number.isFinite(ms) ? Math.max(0, Math.round(ms / 1000)) : 0;
  }
  return 0;
}

export function formatCallRange(startIso: string, endIso: string | null, locale: string): string {
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) return startIso;
  const startLabel = `${formatShortDateValue(startIso, locale)} ${formatTimeValue(startIso, locale)}`;
  if (!endIso) return startLabel;
  const end = new Date(endIso);
  if (Number.isNaN(end.getTime())) return startLabel;
  const sameDay = formatDateValue(startIso, locale) === formatDateValue(endIso, locale);
  return sameDay
    ? `${startLabel}–${formatTimeValue(endIso, locale)}`
    : `${startLabel} – ${formatShortDateValue(endIso, locale)} ${formatTimeValue(endIso, locale)}`;
}

export function callResultKey(
  call: CallRecord,
  userId: string,
  failure: TranslationKey | null
): TranslationKey {
  if (failure) return failure;

  switch (call.status) {
    case 'rejected':
      if (call.endReason === 'insufficient_balance') return 'calls.result.insufficientBalance';
      return call.calleeId === userId ? 'calls.result.youDeclined' : 'calls.result.declined';
    case 'cancelled':
      return call.callerId === userId ? 'calls.result.youCancelled' : 'calls.result.cancelled';
    case 'timeout':
      return call.calleeId === userId ? 'calls.result.missed' : 'calls.result.noAnswer';
    case 'failed':
      return 'calls.result.failed';
    case 'ended':
      if (call.endReason === 'connection_lost') return 'calls.result.connectionLost';
      if (call.endReason === 'failed') return 'calls.result.failed';
      if (call.endReason === 'blocked') return 'calls.result.blocked';
      if (call.endReason === 'unavailable') return 'calls.result.unavailable';
      return 'calls.result.completed';
    default:
      return 'calls.result.completed';
  }
}
