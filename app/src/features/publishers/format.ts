import { fmtMoney, fmtNumber } from '@/features/admin/format';
import type { PublisherGroupMember, PublisherMemberDevice } from './types';

/** Sunucudan gelen USD değerini (ör. 1.23) para metnine çevirir. */
export function usd(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return fmtMoney(Math.round(Number(value) * 100), 'USD');
}

/** Kuruş (minor) cinsinden tutarı USD metnine çevirir. */
export function usdMinor(minor: number | null | undefined, currency?: string | null): string {
  return fmtMoney(minor, currency && currency.length === 3 ? currency : 'USD');
}

/**
 * Üyenin toplam kazancı (kuruş): kullanılabilir + bekleyen + işlemdeki +
 * çekilmiş bakiyelerin toplamı. Sunucu ayrı bir "lifetime" alanı döndürmediği
 * için dört kova USD cinsinden toplanır; yuvarlama hatalarını önlemek için
 * en yakın kuruşa yuvarlanır.
 */
export function totalEarningsMinor(member: PublisherGroupMember | null | undefined): number {
  if (!member?.earnings) return 0;
  const usdTotal =
    (Number(member.earnings.available_usd) || 0) +
    (Number(member.earnings.pending_usd) || 0) +
    (Number(member.earnings.in_transaction_usd) || 0) +
    (Number(member.earnings.withdrawn_usd) || 0);
  return Math.max(0, Math.round(usdTotal * 100));
}

/** Yeni başlayan yayıncı sayılan süre (gün). */
export const NEW_STARTER_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Üye yeni başlayan mı? Yayıncı yetkisi verilme (yoksa gruba katılma) tarihi
 * son 30 gün içindeyse true döner. Yeni başlayanın dakika ücreti ve kazancı
 * özet panelinde ayrıca işaretlenir.
 */
export function isNewStarter(
  member: PublisherGroupMember | null | undefined,
  now: number = Date.now()
): boolean {
  if (!member) return false;
  const raw = member.publisher_granted_at ?? member.joined_at;
  if (!raw) return false;
  const startedAt = new Date(raw).getTime();
  if (Number.isNaN(startedAt)) return false;
  const age = now - startedAt;
  return age >= 0 && age <= NEW_STARTER_DAYS * DAY_MS;
}

/** Üyeye şimdiye kadar yapılan toplam ödeme (kuruş) = çekilen bakiye. */
export function paidEarningsMinor(member: PublisherGroupMember | null | undefined): number {
  if (!member?.earnings) return 0;
  const usd = Number(member.earnings.withdrawn_usd) || 0;
  return Math.max(0, Math.round(usd * 100));
}

/** Üyenin henüz ödenmemiş kazancı (kuruş): çekilebilir + bekleyen + işlemde. */
export function unpaidEarningsMinor(member: PublisherGroupMember | null | undefined): number {
  if (!member?.earnings) return 0;
  const usd =
    (Number(member.earnings.available_usd) || 0) +
    (Number(member.earnings.pending_usd) || 0) +
    (Number(member.earnings.in_transaction_usd) || 0);
  return Math.max(0, Math.round(usd * 100));
}

export function minutes(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return `${fmtNumber(Math.round(Number(value) * 10) / 10)} dk`;
}

export function pct(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return `%${fmtNumber(value)}`;
}

/** Cihaz satırını "Android 13 · 23106RN0DA" gibi tek satır metne çevirir. */
export function deviceLabel(device: PublisherMemberDevice | null | undefined): string {
  if (!device) return '—';
  const os = [device.os_name, device.os_version].filter(Boolean).join(' ').trim();
  const parts = [os, device.device_model].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : '—';
}

const WITHDRAWAL_STATUS: Record<string, string> = {
  pending: 'Bekliyor',
  under_review: 'İncelemede',
  approved: 'Onaylandı',
  processing: 'İşleniyor',
  completed: 'Tamamlandı',
  rejected: 'Reddedildi',
  failed: 'Başarısız',
  cancelled: 'İptal',
};

export function withdrawalStatusLabel(status: string | null | undefined): string {
  if (!status) return '—';
  return WITHDRAWAL_STATUS[status] ?? status;
}

const ACCOUNT_STATUS: Record<string, string> = {
  active: 'Aktif',
  restricted: 'Kısıtlı',
  suspended: 'Askıda',
  closed: 'Kapalı',
};

export function accountStatusLabel(status: string | null | undefined): string {
  if (!status) return '—';
  return ACCOUNT_STATUS[status] ?? status;
}

const CALL_STATUS: Record<string, string> = {
  ringing: 'Çalıyor',
  accepted: 'Görüşülüyor',
  rejected: 'Reddedildi',
  cancelled: 'İptal',
  timeout: 'Yanıtsız',
  ended: 'Tamamlandı',
  failed: 'Başarısız',
};

export function callStatusLabel(status: string | null | undefined): string {
  if (!status) return '—';
  return CALL_STATUS[status] ?? status;
}

/** İtibar puanını (ör. 0.85 → %85) yüzdeye çevirir. */
export function reputationPct(score: number | null | undefined): string {
  if (score === null || score === undefined || Number.isNaN(Number(score))) return '—';
  return `%${Math.round(Number(score) * 100)}`;
}

export function shortDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return value.slice(0, 16).replace('T', ' ');
  }
}
