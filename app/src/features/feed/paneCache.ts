import type { FeedCursor, FeedPost, FeedSettings } from './types';

/**
 * Hesap başına akış ilk sayfasının bellek önbelleği. Yerel cinsiyet/cinsiyet
 * görünürlük değişimlerinde (ör. profil düzenleme veya cinsiyet kartı) tüm
 * kopyalar düşürülebilsin diye ayrı modülde tutulur; aksi halde kartı çizen
 * bileşen ile akış ekranı birbirine dairesel bağımlı olurdu.
 */
export interface FeedPaneSnapshot {
  items: FeedPost[];
  /** Ekranda oturan kararlı sıra; yeniden girişte pencereler yer değiştirmez. */
  orderIds?: string[];
  cursor: FeedCursor | null;
  hasMore: boolean;
  settings: FeedSettings | null;
  loadedAt: number;
}

/** Bellekte tutulan hesap başına akış sayfası sayısı üst sınırı. */
export const FEED_CACHE_LIMIT = 4;

const feedPaneCache = new Map<string, FeedPaneSnapshot>();

export function readFeedPaneCache(userId: string | null | undefined): FeedPaneSnapshot | null {
  if (!userId) return null;
  return feedPaneCache.get(userId) ?? null;
}

export function writeFeedPaneCache(userId: string, snapshot: FeedPaneSnapshot): void {
  feedPaneCache.delete(userId);
  feedPaneCache.set(userId, snapshot);
  while (feedPaneCache.size > FEED_CACHE_LIMIT) {
    const oldest = feedPaneCache.keys().next().value;
    if (!oldest) break;
    feedPaneCache.delete(oldest);
  }
}

export function deleteFeedPaneCache(userId: string): void {
  feedPaneCache.delete(userId);
}

/** Görünürlük değişimlerinde (ör. profil cinsiyeti) akışın bellekteki kopyasını düşürür. */
export function clearFeedPaneCache(): void {
  feedPaneCache.clear();
}
