import { supabase } from '@/services/supabase';
import type {
  AnnouncementArchiveCard,
  AnnouncementCard,
  AnnouncementDetail,
  AnnouncementEvent,
  AnnouncementListResult,
  AnnouncementPresentation,
  AnnouncementReadSource,
  AnnouncementScope,
  AnnouncementUnread,
} from './types';

/**
 * Tüm erişim RPC üzerinden: FAZ 1'de RLS açıldı, istemci politikası yok.
 * Bu yüzden buradaki hiçbir fonksiyon `from('app_announcements')` yazmaz.
 */

function unwrap<T>(data: unknown, fallback: T): T {
  if (data === null || data === undefined) return fallback;
  return data as T;
}

function listResult(data: unknown, fallbackItems: AnnouncementCard[]): AnnouncementListResult {
  const raw = unwrap<Partial<AnnouncementListResult> | null>(data, null);
  const items = Array.isArray(raw?.items) ? (raw!.items as AnnouncementCard[]) : fallbackItems;
  return {
    locale: typeof raw?.locale === 'string' ? raw.locale : 'en',
    scope: (raw?.scope as AnnouncementScope) ?? 'all',
    items,
    presentation: (raw?.presentation as AnnouncementPresentation | null) ?? null,
  };
}

async function call<T>(fn: string, args: Record<string, unknown>): Promise<T | null> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return (data ?? null) as T | null;
}

export async function fetchAnnouncements(
  scope: AnnouncementScope,
  locale: string | null,
  limit = 40
): Promise<AnnouncementListResult> {
  const data = await call<unknown>('get_app_announcements', {
    p_locale: locale,
    p_scope: scope,
    p_limit: limit,
  });
  return listResult(data, []);
}

export async function fetchAnnouncementArchive(
  locale: string | null,
  limit = 30
): Promise<{ locale: string; items: AnnouncementCard[] }> {
  const data = await call<unknown>('get_app_announcement_archive', { p_locale: locale, p_limit: limit });
  const result = listResult(data, []);
  return { locale: result.locale, items: result.items };
}

/** Yayında olmayan satır NULL döner; çağıran "kaldırıldı" ekranını gösterir. */
export async function fetchAnnouncementDetail(
  id: string,
  locale: string | null
): Promise<AnnouncementDetail | null> {
  return call<AnnouncementDetail>('get_app_announcement_detail', { p_id: id, p_locale: locale });
}

export async function fetchAnnouncementArchiveDetail(
  id: string,
  locale: string | null
): Promise<AnnouncementArchiveCard | null> {
  return call<AnnouncementArchiveCard>('get_app_announcement_archive_detail', {
    p_id: id,
    p_locale: locale,
  });
}

export async function fetchAnnouncementUnread(locale: string | null): Promise<AnnouncementUnread> {
  const data = await call<Partial<AnnouncementUnread>>('get_app_announcement_unread', { p_locale: locale });
  return { unread: Number(data?.unread ?? 0), total: Number(data?.total ?? 0) };
}

export async function fetchAnnouncementPresentation(): Promise<AnnouncementPresentation> {
  const data = await call<AnnouncementPresentation>('get_app_announcement_settings', {});
  return data ?? {};
}

/**
 * Ölçüm. Sunucu kullanıcı+gün+olay (+çip) bazında tekilleştirir; yinelenen çağrılar
 * yalnızca hits büyütür, tekil sayacı şişmez. Bu yüzden "gösterildi" çağrısını
 * ekranda her render'da yapabiliriz.
 */
export async function trackAnnouncementEvent(
  id: string,
  event: AnnouncementEvent,
  options: { linkId?: string | null; targetKey?: string | null; locale?: string | null; country?: string | null } = {}
): Promise<void> {
  await supabase.rpc('mark_app_announcement_event', {
    p_announcement_id: id,
    p_event: event,
    p_link_id: options.linkId ?? null,
    p_target_key: options.targetKey ?? null,
    p_locale: options.locale ?? null,
    p_country: options.country ?? null,
  });
}

export async function markAnnouncementsRead(
  ids: string[] | null,
  source: AnnouncementReadSource,
  locale: string | null
): Promise<AnnouncementUnread> {
  const data = await call<Partial<AnnouncementUnread>>('mark_app_announcements_read', {
    p_ids: ids && ids.length ? ids : null,
    p_source: source,
    p_locale: locale,
  });
  return { unread: Number(data?.unread ?? 0), total: Number(data?.total ?? 0) };
}
