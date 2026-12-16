import { fetchFeedPage } from '@/features/feed/api';
import type { FeedCursor } from '@/features/feed/types';
import { supabase } from '@/services/supabase';

// 1970'ten bu yana tüm görünür ülke gönderileri: mevcut ülke etkinlik RPC'si
// aynı görünürlük/engel kurallarıyla ülke bazında toplamı döndürür.
const TOTAL_SINCE_ISO = '1970-01-01T00:00:00.000Z';
const OWN_POST_PAGE_LIMIT = 50;
const OWN_POST_MAX_PAGES = 10;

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
  const ownCounts = await fetchOwnCountryPostCounts(userId).catch(
    () => ({}) as Record<string, number>
  );
  for (const [code, count] of Object.entries(ownCounts)) {
    totals[code] = (totals[code] ?? 0) + count;
  }
  return totals;
}
