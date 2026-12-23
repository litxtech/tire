import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetchFeedPage } from '@/features/feed/api';
import type { FeedCursor } from '@/features/feed/types';
import { supabase } from '@/services/supabase';

// 1970'ten bu yana tüm görünür ülke gönderileri: mevcut ülke etkinlik RPC'si
// aynı görünürlük/engel kurallarıyla ülke bazında toplamı döndürür.
const TOTAL_SINCE_ISO = '1970-01-01T00:00:00.000Z';
const OWN_POST_PAGE_LIMIT = 50;
const OWN_POST_MAX_PAGES = 10;
// Kendi gönderi sayıları ağır sayfalama gerektirdiği için 5 dakikaya kadar
// önbellekte tutulur; Dünya Saati'ne her girişte 10 sayfa feed çekilmez.
const OWN_COUNTS_TTL_MS = 5 * 60_000;
const OWN_COUNTS_KEY_PREFIX = 'sigo.worldClock.ownCounts.v1.';

interface OwnCountsEntry {
  at: number;
  counts: Record<string, number>;
}

const ownCountsMemory = new Map<string, OwnCountsEntry>();
const ownCountsInflight = new Map<string, Promise<Record<string, number>>>();

function parseOwnCounts(raw: unknown): Record<string, number> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const counts: Record<string, number> = {};
  for (const [code, value] of Object.entries(raw as Record<string, unknown>)) {
    const count = Number(value);
    if (/^[A-Z]{2}$/.test(code) && Number.isFinite(count) && count > 0) {
      counts[code] = Math.floor(count);
    }
  }
  return counts;
}

async function readOwnCountsCache(userId: string): Promise<OwnCountsEntry | null> {
  const memory = ownCountsMemory.get(userId);
  if (memory && Date.now() - memory.at < OWN_COUNTS_TTL_MS) return memory;
  try {
    const raw = await AsyncStorage.getItem(`${OWN_COUNTS_KEY_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at?: unknown; counts?: unknown };
    const at = Number(parsed?.at);
    const counts = parseOwnCounts(parsed?.counts);
    if (!Number.isFinite(at) || !counts) return null;
    if (Date.now() - at >= OWN_COUNTS_TTL_MS) return null;
    const entry: OwnCountsEntry = { at, counts };
    ownCountsMemory.set(userId, entry);
    return entry;
  } catch {
    return null;
  }
}

async function fetchOwnCountryPostCounts(userId: string): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  let cursor: FeedCursor | null = null;
  for (let pageIndex = 0; pageIndex < OWN_POST_MAX_PAGES; pageIndex += 1) {
    const page = await fetchFeedPage(cursor, userId, OWN_POST_PAGE_LIMIT);
    for (const post of page.items) {
      if (!post.countryCode) continue;
      if (post.status !== 'visible' && post.status !== 'under_review') continue;
      counts[post.countryCode] = (counts[post.countryCode] ?? 0) + 1;
    }
    if (!page.nextCursor) break;
    cursor = page.nextCursor;
  }
  return counts;
}

async function getOwnCountryPostCounts(userId: string): Promise<Record<string, number>> {
  const cached = await readOwnCountsCache(userId);
  if (cached) return cached.counts;
  let pending = ownCountsInflight.get(userId);
  if (!pending) {
    pending = fetchOwnCountryPostCounts(userId)
      .then((counts) => {
        const entry: OwnCountsEntry = { at: Date.now(), counts };
        ownCountsMemory.set(userId, entry);
        void AsyncStorage.setItem(
          `${OWN_COUNTS_KEY_PREFIX}${userId}`,
          JSON.stringify(entry)
        ).catch(() => undefined);
        return counts;
      })
      .finally(() => {
        ownCountsInflight.delete(userId);
      });
    ownCountsInflight.set(userId, pending);
  }
  return pending;
}

export async function fetchCountryTotalPostCounts(userId: string): Promise<Record<string, number>> {
  const { data, error } = await supabase.rpc('feed_country_activity', {
    p_global_since: TOTAL_SINCE_ISO,
    p_country_base: TOTAL_SINCE_ISO,
    p_overrides: {},
  });
  if (error) throw error;
  const raw = (data ?? {}) as { counts?: unknown };
  const totals: Record<string, number> = {};
  if (raw.counts && typeof raw.counts === 'object') {
    for (const [code, value] of Object.entries(raw.counts as Record<string, unknown>)) {
      const count = Number(value);
      if (/^[A-Z]{2}$/.test(code) && Number.isFinite(count) && count > 0) {
        totals[code] = Math.floor(count);
      }
    }
  }
  // Ülke etkinlik RPC'si çağıranın kendi gönderilerini dışarıda bırakır;
  // galeri toplamıyla eşleşmesi için kullanıcının kendi ülke gönderileri eklenir.
  const ownCounts = await getOwnCountryPostCounts(userId).catch(
    () => ({}) as Record<string, number>
  );
  for (const [code, count] of Object.entries(ownCounts)) {
    totals[code] = (totals[code] ?? 0) + count;
  }
  return totals;
}
