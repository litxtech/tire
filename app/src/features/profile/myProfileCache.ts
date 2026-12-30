import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FeedPost, FeedSettings } from '@/features/feed/types';
import type { AvatarFrameStore } from '@/features/frames/types';
import type { MyProfile, ProfileStats } from './types';

/**
 * Kendi profil sekmesinin oturum içi anlık görüntüsü. Sekme geçişlerinde ve
 * uygulama yeniden açıldığında (AsyncStorage'dan) profil iskelet göstermeden
 * anında çizilir; ağ yalnızca bayat veride arka planda tazelenir.
 */
export interface MyProfileSnapshot {
  profile: MyProfile | null;
  stats: ProfileStats | null;
  posts: FeedPost[];
  postCount: number | null;
  hiddenPosts: FeedPost[];
  hiddenCount: number | null;
  hiddenLoaded: boolean;
  archivedPosts: FeedPost[];
  archivedCount: number | null;
  archivedLoaded: boolean;
  feedSettings: FeedSettings | null;
  frameStore: AvatarFrameStore | null;
  loadedAt: number;
  /** Profil ve yan blokların tamamı tamamlandı mı; yarım anlık görüntü taze sayılmaz. */
  ready: boolean;
}

const cache = new Map<string, MyProfileSnapshot>();
const CACHE_LIMIT = 4;

const PERSIST_VERSION = 1;
const PERSIST_PREFIX = 'sigo.myProfile.v1.';
const PERSIST_DEBOUNCE_MS = 250;

const persistTimers = new Map<string, ReturnType<typeof setTimeout>>();
const lastPersisted = new Map<string, string>();
const hydrating = new Map<string, Promise<MyProfileSnapshot | null>>();

function persistedKey(userId: string): string {
  return `${PERSIST_PREFIX}${userId}`;
}

function putCache(userId: string, snapshot: MyProfileSnapshot): void {
  cache.delete(userId);
  cache.set(userId, snapshot);
  while (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (!oldest) break;
    cache.delete(oldest);
  }
}

export function readMyProfileCache(userId: string | null | undefined): MyProfileSnapshot | null {
  return userId ? cache.get(userId) ?? null : null;
}

export function writeMyProfileCache(
  userId: string | null | undefined,
  snapshot: MyProfileSnapshot
): void {
  if (!userId) return;
  putCache(userId, snapshot);
  queuePersist(userId);
}

/** Ağ yanıtı beklemeden profili yerinde günceller (ör. karakter kaydı dönüşü). */
export function patchMyProfileCache(
  userId: string | null | undefined,
  patch: Partial<MyProfile>
): void {
  if (!userId) return;
  const existing = cache.get(userId);
  if (!existing?.profile) return;
  writeMyProfileCache(userId, { ...existing, profile: { ...existing.profile, ...patch } });
}

/**
 * Kaydedilmiş son profil anlık görüntüsünü belleğe alır. Sekme düzeni oturum
 * açılır açılmaz çağırır; profil sekmesi ilk kez açıldığında veri hazırdır.
 */
export function hydrateMyProfileCache(
  userId: string | null | undefined
): Promise<MyProfileSnapshot | null> {
  if (!userId) return Promise.resolve(null);
  const existing = cache.get(userId);
  if (existing?.profile) return Promise.resolve(existing);
  const inFlight = hydrating.get(userId);
  if (inFlight) return inFlight;

  const request = AsyncStorage.getItem(persistedKey(userId))
    .then((raw) => {
      if (!raw) return null;
      // Bu arada ekran taze veri yazdıysa üzerine yazma.
      const current = cache.get(userId);
      if (current?.profile) return current;
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return null;
      }
      const snapshot = parsePersisted(userId, parsed);
      if (!snapshot) return null;
      putCache(userId, snapshot);
      return snapshot;
    })
    .catch(() => null)
    .finally(() => {
      hydrating.delete(userId);
    });
  hydrating.set(userId, request);
  return request;
}

function queuePersist(userId: string): void {
  const pending = persistTimers.get(userId);
  if (pending) clearTimeout(pending);
  persistTimers.set(
    userId,
    setTimeout(() => {
      persistTimers.delete(userId);
      const current = cache.get(userId);
      if (!current?.ready || !current.profile) return;
      let raw: string;
      try {
        raw = JSON.stringify({
          v: PERSIST_VERSION,
          profile: current.profile,
          stats: current.stats,
          posts: current.posts,
          postCount: current.postCount,
          feedSettings: current.feedSettings,
          frameStore: current.frameStore,
          loadedAt: current.loadedAt,
        });
      } catch {
        return;
      }
      if (lastPersisted.get(userId) === raw) return;
      lastPersisted.set(userId, raw);
      void AsyncStorage.setItem(persistedKey(userId), raw).catch(() => {
        lastPersisted.delete(userId);
      });
    }, PERSIST_DEBOUNCE_MS)
  );
}

function parsePersisted(userId: string, value: unknown): MyProfileSnapshot | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  if (record.v !== PERSIST_VERSION) return null;
  if (!record.profile || typeof record.profile !== 'object') return null;
  const profile = record.profile as Partial<MyProfile>;
  if (profile.id !== userId || typeof profile.username !== 'string') return null;
  if (typeof profile.createdAt !== 'string') return null;

  return {
    profile: profile as MyProfile,
    stats: (record.stats as ProfileStats | null | undefined) ?? null,
    posts: Array.isArray(record.posts) ? (record.posts as FeedPost[]) : [],
    postCount: typeof record.postCount === 'number' ? record.postCount : null,
    // Gizli/arşiv listeleri ilk açılışta görünmez; sekme seçilince tazelenir.
    hiddenPosts: [],
    hiddenCount: null,
    hiddenLoaded: false,
    archivedPosts: [],
    archivedCount: null,
    archivedLoaded: false,
    feedSettings: (record.feedSettings as FeedSettings | null | undefined) ?? null,
    frameStore: (record.frameStore as AvatarFrameStore | null | undefined) ?? null,
    loadedAt:
      typeof record.loadedAt === 'number' && Number.isFinite(record.loadedAt)
        ? record.loadedAt
        : 0,
    ready: true,
  };
}
