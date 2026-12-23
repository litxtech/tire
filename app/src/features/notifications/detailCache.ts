import type { NotificationEntry } from './types';

/**
 * Detay sayfası anında açılsın diye tıklanan bildirim kısa süre bellekte
 * tutulur; sayfa önce buradan okur, bulamazsa listeyi yeniden çeker.
 */
const entryCache = new Map<string, NotificationEntry>();

export function rememberNotificationEntry(entry: NotificationEntry): void {
  for (const item of entry.items) {
    entryCache.delete(item.id);
    entryCache.set(item.id, entry);
  }
  while (entryCache.size > 100) {
    const oldest = entryCache.keys().next().value;
    if (!oldest) break;
    entryCache.delete(oldest);
  }
}

export function recallNotificationEntry(id: string): NotificationEntry | null {
  return entryCache.get(id) ?? null;
}
