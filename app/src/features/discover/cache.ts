import type { DiscoverCursor, DiscoverFilters, DiscoverPaginationMode, DiscoverUser } from './types';

/** Ä°lk sayfanÄ±n Ã¶nbellekte anÄ±nda Ã§izilip arka planda tazelenmesi iÃ§in bekleme sÃ¼resi. */
export const DISCOVER_REVALIDATE_MS = 30_000;

const CACHE_LIMIT = 12;

export interface DiscoverCacheEntry {
  users: DiscoverUser[];
  cursor: DiscoverCursor | null;
  mode: DiscoverPaginationMode;
  hasMore: boolean;
  loadedAt: number;
}

const cache = new Map<string, DiscoverCacheEntry>();

/** Sorgu parametrelerinden kararlÄ± anahtar Ã¼retir; sÄ±ralama ve boÅŸluklar fark etmez. */
export function discoverCacheKey(filters: DiscoverFilters, search: string): string {
  return JSON.stringify([
    [...filters.countryCodes].map((code) => code.toUpperCase()).sort(),
    Boolean(filters.onlineOnly),
    filters.minPrice,
    filters.maxPrice,
    search.trim().toLowerCase(),
    [...filters.languageCodes].map((code) => code.toLowerCase()).sort(),
    filters.minAge ?? null,
    filters.maxAge ?? null,
    Boolean(filters.videoReady),
  ]);
}

export function readDiscoverCache(key: string): DiscoverCacheEntry | null {
  const entry = cache.get(key);
  if (!entry) return null;
  // En son kullanÄ±lanÄ± sona taÅŸÄ±.
  cache.delete(key);
  cache.set(key, entry);
  return entry;
}

export function writeDiscoverCache(key: string, entry: DiscoverCacheEntry): void {
  cache.delete(key);
  cache.set(key, entry);
  while (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (!oldest) break;
    cache.delete(oldest);
  }
}

export function updateDiscoverCache(
  key: string,
  updater: (entry: DiscoverCacheEntry) => DiscoverCacheEntry
): void {
  const entry = cache.get(key);
  if (!entry) return;
  cache.set(key, updater(entry));
}

export function isDiscoverCacheFresh(entry: DiscoverCacheEntry): boolean {
  return Date.now() - entry.loadedAt < DISCOVER_REVALIDATE_MS;
}

/** Clear cached pages after visibility changes such as a gender update. */
export function clearDiscoverCache(): void {
  cache.clear();
}

export interface DiscoverCoverPatch {
  userId: string;
  coverUrl: string | null;
}

const coverListeners = new Set<(patch: DiscoverCoverPatch) => void>();

/**
 * Kullanýcý keþfet kartý resmini deðiþtirdiðinde önbellekteki tüm sayfalarý
 * ve açýk keþfet ekranýný beklemeden günceller.
 */
export function notifyDiscoverCoverChanged(userId: string, coverUrl: string | null): void {
  for (const entry of cache.values()) {
    let changed = false;
    const users = entry.users.map((user) => {
      if (user.id !== userId) return user;
      changed = true;
      return { ...user, coverUrl };
    });
    if (changed) entry.users = users;
  }
  const patch = { userId, coverUrl };
  coverListeners.forEach((listener) => listener(patch));
}

export function subscribeDiscoverCover(
  listener: (patch: DiscoverCoverPatch) => void
): () => void {
  coverListeners.add(listener);
  return () => {
    coverListeners.delete(listener);
  };
}
