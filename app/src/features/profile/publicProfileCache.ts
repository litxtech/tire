import type { ProfilePresence } from '@/features/discover/types';
import type { FeedPost, FeedSettings } from '@/features/feed/types';
import type { ProfileLevelInfo } from '@/features/frames/types';
import { runWithRetry } from '@/services/retry';
import { fetchPublicProfile, fetchPublicProfileById } from './api';
import type { ProfileStats, PublicProfile } from './types';

/**
 * Ziyaret edilen profiller için oturum içi önbellek. Profil ekranı önbellekten
 * anında çizilir, ağ yalnızca bayat veride arka planda çalışır. Liste
 * satırlarından açarken `prefetchPublicProfile` ile ağ erken başlatılır; böylece
 * ekran bağlanıncaya kadar profil satırı çoğunlukla hazır olur.
 */
export interface PublicProfileSnapshot {
  profile: PublicProfile;
  stats: ProfileStats | null;
  presence: ProfilePresence | null;
  posts: FeedPost[];
  postCount: number | null;
  feedSettings: FeedSettings | null;
  levelInfo: ProfileLevelInfo | null;
  blocked: boolean;
  /** Temel profil dışındaki metrikler (stats, gönderiler, seviye, engel) tamamlandı mı? */
  ready: boolean;
  /** 0 ise yalnızca ön yükleme yapıldı; ekran gelince metrikler tazelenir. */
  loadedAt: number;
}

export const PUBLIC_PROFILE_REVALIDATE_MS = 30_000;

const CACHE_LIMIT = 40;
const cache = new Map<string, PublicProfileSnapshot>();
const pending = new Map<string, Promise<PublicProfile | null>>();

export function readPublicProfileCache(key: string | null | undefined): PublicProfileSnapshot | null {
  return key ? cache.get(key) ?? null : null;
}

export function writePublicProfileCache(key: string | null | undefined, snapshot: PublicProfileSnapshot): void {
  if (!key) return;
  cache.delete(key);
  cache.set(key, snapshot);
  while (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (!oldest) break;
    cache.delete(oldest);
  }
}

export function isPublicProfileFresh(snapshot: PublicProfileSnapshot | null): boolean {
  return Boolean(
    snapshot &&
      snapshot.ready &&
      snapshot.loadedAt > 0 &&
      Date.now() - snapshot.loadedAt < PUBLIC_PROFILE_REVALIDATE_MS
  );
}

function writeBoth(profile: PublicProfile, snapshot: PublicProfileSnapshot): void {
  writePublicProfileCache(profile.id, snapshot);
  writePublicProfileCache(profile.username, snapshot);
}

/**
 * Ağ yanıtı beklemeden önbellekteki profil satırını yerinde günceller (ör.
 * karakter/pankart kaydı dönüşü, kullanıcının kendi açık profili için). Hem
 * kimlik hem kullanıcı adı anahtarlarındaki anlık görüntüler güncellenir.
 */
export function patchPublicProfileCache(
  userId: string | null | undefined,
  patch: Partial<PublicProfile>
): void {
  if (!userId) return;
  for (const [key, snapshot] of cache) {
    if (snapshot.profile.id !== userId) continue;
    cache.set(key, { ...snapshot, profile: { ...snapshot.profile, ...patch } });
  }
}

/**
 * Aynı profil satırı için eşzamanlı isteği tekilleştirir: dokunuşta başlayan
 * ön yükleme ile ekranın kendi isteği tek ağ turunda birleşir.
 */
export function fetchPublicProfileDeduped(target: {
  id?: string | null;
  username?: string | null;
}): Promise<PublicProfile | null> {
  const id = target.id?.trim() || null;
  const username = target.username?.trim().toLowerCase() || null;
  const key = id ?? username;
  if (!key) return Promise.resolve(null);
  const existing = pending.get(key);
  if (existing) return existing;
  const request = runWithRetry(
    () => (id ? fetchPublicProfileById(id) : fetchPublicProfile(username ?? '')),
    { attempts: 2, timeoutMs: 8_000, delayMs: 500, fallback: 'errors.loadFailed' }
  ).finally(() => {
    if (pending.get(key) === request) pending.delete(key);
  });
  pending.set(key, request);
  return request;
}

/**
 * Profil satırına dokunulduğu anda çağrılır; ekran açılmadan ağ isteğini başlatır.
 * Yalnızca temel profil satırını yazar, metrikler ekran tarafından tazelenir.
 */
export function prefetchPublicProfile(target: { id?: string | null; username?: string | null }): void {
  const id = target.id?.trim() || null;
  const username = target.username?.trim().toLowerCase() || null;
  const key = id ?? username;
  if (!key) return;
  const existing = cache.get(key) ?? (username ? cache.get(username) : null);
  // Kısa süre önce açılmış veya taze bir ön yükleme varsa tekrar istek atma.
  if (existing && isPublicProfileFresh(existing)) return;

  void fetchPublicProfileDeduped({ id, username })
    .then((profile) => {
      if (!profile) return;
      const current = cache.get(key) ?? (username ? cache.get(username) : null);
      // Bu arada ekran kendi taze verisini yazdıysa üzerine yazma.
      if (current && isPublicProfileFresh(current)) return;
      // Var olan eski metrikler korunur: ekran açılınca gönderiler kaybolmaz,
      // yalnızca profil satırı tazelenir; metrikler arka planda yenilenir.
      const snapshot: PublicProfileSnapshot = current
        ? { ...current, profile }
        : {
            profile,
            stats: null,
            presence: null,
            posts: [],
            postCount: null,
            feedSettings: null,
            levelInfo: null,
            blocked: false,
            ready: false,
            loadedAt: 0,
          };
      writeBoth(profile, snapshot);
    })
    .catch(() => undefined);
}
