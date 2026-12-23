import { fetchCountryFeedPage } from '@/features/feed/api';
import type { FeedCursor, FeedPage, FeedPost } from '@/features/feed/types';
import { runWithRetry } from '@/services/retry';

/**
 * Ülke galerisinin ilk sayfası için ortak önbellek ve ön yükleme.
 *
 * Izgara karosuna dokunulduğu anda ilk sayfa arka planda çekilir; ekran
 * açıldığında veri çoğu kez hazırdır, hem geçiş animasyonu sırasında ağ
 * beklemesi olur hem de "yükleniyor → içerik" şeklinde iki çizim yapılmaz.
 */
export interface CountrySnapshot {
  items: FeedPost[];
  cursor: FeedCursor | null;
  hasMore: boolean;
  loadedAt: number;
}

export interface CountryPrefetch {
  page: FeedPage;
}

const cache = new Map<string, CountrySnapshot>();
const inflight = new Map<string, Promise<CountryPrefetch>>();
const CACHE_LIMIT = 8;
export const COUNTRY_REVALIDATE_MS = 30_000;

/**
 * Kaydırırken üzerinden geçilen karolar için istek atılmaması adına ön yükleme
 * kısa bir gecikmeyle başlar; kaydırma başlarsa iptal edilir.
 */
const PREFETCH_DELAY_MS = 200;
let pendingTimer: ReturnType<typeof setTimeout> | null = null;
let pendingCode: string | null = null;

export function readCountryCache(code: string): CountrySnapshot | null {
  return cache.get(code) ?? null;
}

export function writeCountryCache(code: string, snapshot: CountrySnapshot): void {
  cache.delete(code);
  cache.set(code, snapshot);
  while (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (!oldest) break;
    cache.delete(oldest);
  }
}

export function isCountryCacheFresh(code: string): boolean {
  const snapshot = cache.get(code);
  if (!snapshot) return false;
  return Date.now() - snapshot.loadedAt <= COUNTRY_REVALIDATE_MS;
}

async function fetchFirstPage(code: string): Promise<CountryPrefetch> {
  const page = await runWithRetry(() => fetchCountryFeedPage(code, null), {
    attempts: 2,
    timeoutMs: 8_000,
    delayMs: 500,
    fallback: 'feed.errors.load',
  });
  // Ön yüklemede yalnızca ilk sayfa istenir; ekran açıldığında gönderiler hazırdır.
  return { page };
}

/** İlk sayfayı arka planda çeker ve önbelleğe yazar; ekran açılınca tekrar istek atılmaz. */
export function prefetchCountryGallery(code: string): void {
  if (isCountryCacheFresh(code) || inflight.has(code)) return;
  const promise = fetchFirstPage(code)
    .then((result) => {
      writeCountryCache(code, {
        items: result.page.items,
        cursor: result.page.nextCursor,
        hasMore: Boolean(result.page.nextCursor),
        loadedAt: Date.now(),
      });
      return result;
    })
    .finally(() => {
      inflight.delete(code);
    });
  inflight.set(code, promise);
  // Ön yükleme kimse dinlemezse de hata sessizce yutulur; ekran kendi isteğini atar.
  promise.catch(() => undefined);
}

/** Süren ön yükleme varsa ekran aynı isteği paylaşır; yoksa null döner. */
export function joinCountryPrefetch(code: string): Promise<CountryPrefetch> | null {
  if (pendingTimer !== null && pendingCode === code) {
    // Ekran, gecikmeli ön yükleme başlamadan açıldıysa bekletmeden başlatılır;
    // böylece aynı ülke için ikinci bir istek atılmaz.
    clearTimeout(pendingTimer);
    pendingTimer = null;
    pendingCode = null;
    prefetchCountryGallery(code);
  }
  return inflight.get(code) ?? null;
}

/** Karoya dokunulunca ön yüklemeyi kısa bir gecikmeyle başlatır. */
export function scheduleCountryPrefetch(code: string): void {
  if (pendingTimer !== null) clearTimeout(pendingTimer);
  pendingCode = code;
  pendingTimer = setTimeout(() => {
    pendingTimer = null;
    pendingCode = null;
    prefetchCountryGallery(code);
  }, PREFETCH_DELAY_MS);
}

/** Kaydırma başladığında bekleyen ön yüklemeyi iptal eder. */
export function cancelCountryPrefetch(): void {
  if (pendingTimer === null) return;
  clearTimeout(pendingTimer);
  pendingTimer = null;
  pendingCode = null;
}
