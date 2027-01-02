import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useSyncExternalStore } from 'react';
import {
  fetchAuthorStories,
  fetchStory,
  fetchStorySettings,
  fetchStoryTray,
} from './api';
import { consumeStoriesDirty, isStoriesDirty, markStoriesDirty } from './refreshFlag';
import type { Story, StorySettings, StoryTrayEntry } from './types';

/**
 * Şerit ve yazar kuyrukları için modül düzeyi bellek. Projenin genel
 * "önce bellek" akışı burada da geçerli: ekran açılırken önce elimizdeki
 * liste boyanır, arka planda sessizce tazelenir. Böylece şerit ağ
 * gecikmesinden bağımsız anında görünür ve kaydırma hiç beklemez.
 */

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface TrayState {
  status: LoadStatus;
  enabled: boolean;
  items: StoryTrayEntry[];
  loadedAt: number;
  error: string | null;
}

export interface AuthorState {
  status: LoadStatus;
  stories: Story[];
  loadedAt: number;
  error: string | null;
}

const TRAY_TTL_MS = 45_000;
const AUTHOR_TTL_MS = 30_000;

let tray: TrayState = { status: 'idle', enabled: true, items: [], loadedAt: 0, error: null };
let trayInflight: Promise<void> | null = null;
/** Şerit disk önbelleğinin sahibi; oturum açan kullanıcıyla eşleşmeyen kayıt okunmaz. */
let trayOwnerId: string | null = null;
const TRAY_CACHE_KEY = 'sigo.story-tray.v1';

function persistTray(): void {
  if (!trayOwnerId) return;
  void AsyncStorage.setItem(
    TRAY_CACHE_KEY,
    JSON.stringify({ userId: trayOwnerId, at: tray.loadedAt, items: tray.items })
  ).catch(() => undefined);
}

/**
 * Son oturumdan kalan hikâye şeridini diskten anında boyar; ağ tazelemesi
 * arkadan gelir. Şerit ilk karede boş kalıp sonradan dolmasın (çekmece
 * sonradan açılmasın) diye çağrılır. Ağ yanıtı geldiyse önbelleğe dokunulmaz.
 */
export async function hydrateTrayCache(userId: string): Promise<void> {
  if (!userId) return;
  trayOwnerId = userId;
  try {
    const raw = await AsyncStorage.getItem(TRAY_CACHE_KEY);
    if (!raw) return;
    // Ağ bu arada yanıt verdiyse ya da bellekte şerit dolduysa ezme.
    if (tray.items.length > 0 || tray.status === 'ready') return;
    const parsed = JSON.parse(raw) as { userId?: string; at?: number; items?: unknown };
    if (parsed.userId !== userId || !Array.isArray(parsed.items)) return;
    const items = parsed.items as StoryTrayEntry[];
    const loadedAt = typeof parsed.at === 'number' ? parsed.at : 0;
    tray = { ...tray, status: 'ready', items, loadedAt };
    emit();
  } catch {
    // bozuk önbellek yok sayılır
  }
}

const authors = new Map<string, AuthorState>();
const authorInflight = new Map<string, Promise<void>>();

/**
 * Silinen hikâyelerin mezar taşı. Sunucudan silme *önce* yola çıkmış bir liste
 * yanıtı hikâyeyi belleğe geri koyamasın, paylaşılmış bir bağlantı ölü
 * hikâyeyi açamasın. Her paylaşım yeni bir kimlik üretttiği için eski bir
 * kimlik hiç geri gelmez; tek risk bellekte birikme, o da eşikte temizlenir.
 */
const deletedStories = new Set<string>();
const DELETED_TOMBSTONE_LIMIT = 200;

function rememberDeletedStory(storyId: string): void {
  if (deletedStories.size >= DELETED_TOMBSTONE_LIMIT) deletedStories.clear();
  deletedStories.add(storyId);
}

let settings: StorySettings | null = null;
let settingsFailed = false;

const listeners = new Set<() => void>();
let version = 0;

function emit(): void {
  version += 1;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): number {
  return version;
}

function emptyAuthor(): AuthorState {
  return { status: 'idle', stories: [], loadedAt: 0, error: null };
}

/** İzleyicide ayarlar senkron lazım (parça süresi); hazır değilse makul varsayım. */
export const FALLBACK_SETTINGS: StorySettings = {
  enabled: true,
  maxSegments: 20,
  imageMs: 6000,
  maxVideoSeconds: 180,
  maxImageBytes: 8 * 1024 * 1024,
  maxVideoBytes: 40 * 1024 * 1024,
  dailyLimit: 20,
  linkAllowed: true,
  locationAllowed: true,
  ttlHours: 24,
};

export function getStorySettingsSync(): StorySettings {
  return settings ?? FALLBACK_SETTINGS;
}

// ---------------------------------------------------------------------------
// Şerit
// ---------------------------------------------------------------------------

/** Sunucu "okunmamış önce" diye sıralıyor; yerel işaretleme aynı kuralı korur. */
function orderTray(items: StoryTrayEntry[]): StoryTrayEntry[] {
  return items
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => {
      const av = a.entry.viewedByMe ? 1 : 0;
      const bv = b.entry.viewedByMe ? 1 : 0;
      if (av !== bv) return av - bv;
      return a.index - b.index;
    })
    .map((row) => row.entry);
}

export function getTraySnapshot(): TrayState {
  return tray;
}

export async function loadTray(options?: { force?: boolean }): Promise<void> {
  const dirty = isStoriesDirty();
  const fresh = Date.now() - tray.loadedAt < TRAY_TTL_MS;
  if (!options?.force && !dirty && fresh && tray.status === 'ready') return;
  if (trayInflight) return trayInflight;

  const request = (async () => {
    tray = { ...tray, status: tray.items.length > 0 ? 'ready' : 'loading', error: null };
    emit();
    try {
      const out = await fetchStoryTray();
      // Eşzamanlı yerel işaretleme (izlendi) sunucu yanıtını beklerken
      // kaybolmasın: aynı yazar için yerel "izlendi" korunur.
      const localViewed = new Set(tray.items.filter((i) => i.viewedByMe).map((i) => i.userId));
      const items = out.items.map((entry) =>
        localViewed.has(entry.userId) && !entry.viewedByMe ? { ...entry, viewedByMe: true } : entry
      );
      tray = { status: 'ready', enabled: out.enabled, items, loadedAt: Date.now(), error: null };
      consumeStoriesDirty();
      persistTray();
    } catch (caught) {
      tray = {
        ...tray,
        status: tray.items.length > 0 ? 'ready' : 'error',
        error: caught instanceof Error ? caught.message : 'tray_load_failed',
      };
    } finally {
      trayInflight = null;
      emit();
    }
  })();

  trayInflight = request;
  return request;
}

/** Yerel "izlendi" işareti: sunucu dönüşü beklenmeden çerceve inceltilir. */
export function markAuthorViewedLocally(userId: string): void {
  if (!userId) return;
  const current = tray.items.find((entry) => entry.userId === userId);
  if (!current) return;
  if (current.viewedByMe && tray.items[tray.items.length - 1]?.userId === userId) return;
  const rest = tray.items.filter((entry) => entry.userId !== userId);
  tray = { ...tray, items: orderTray([...rest, { ...current, viewedByMe: true, unreadCount: 0 }]) };
  markStoriesDirty();
  persistTray();
  emit();
}

/** Yeni hikâyesini yayınlayan kullanıcı kendi şeridinin başına düşer. */
export function ingestOwnStory(entry: StoryTrayEntry): void {
  const rest = tray.items.filter((item) => item.userId !== entry.userId);
  tray = { ...tray, items: [entry, ...rest] };
  authors.set(entry.userId, emptyAuthor());
  markStoriesDirty();
  persistTray();
  emit();
}

/** Hikâye silindiğinde şerit ve yazar belleği birlikte düşürülür. */
export function dropAuthorEntry(userId: string): void {
  if (!userId) return;
  const had = tray.items.some((entry) => entry.userId === userId);
  authors.delete(userId);
  if (had) {
    tray = { ...tray, items: tray.items.filter((entry) => entry.userId !== userId) };
    markStoriesDirty();
    persistTray();
    emit();
  }
}

/** Bir hikâyenin sayaç/beğeni durumunu yerel kuyruğa yazar (iyimser güncelleme). */
export function patchStoryLocal(storyId: string, patch: Partial<Story>): void {
  let touched = false;
  for (const [userId, state] of authors.entries()) {
    if (!state.stories.some((story) => story.id === storyId)) continue;
    authors.set(userId, {
      ...state,
      stories: state.stories.map((story) =>
        story.id === storyId ? { ...story, ...patch } : story
      ),
    });
    touched = true;
  }
  if (touched) emit();
}

/**
 * Hikâyeyi yerel bellekten TAMAMEN çıkarır — silme sonrası beklenen davranış
 * budur: izleyicide parça hemen kalkar, şerit kartı da anında inceldi.
 * `patchStoryLocal(..., { status: 'deleted' })` yetmez; kuyruk duruma bakmadığı
 * için parça ekranda durmaya devam ederdi.
 *
 * Yazarın başka hikâyesi kalmadıysa kart şeritten düşer (boş bir karta yer
 * yok). Kalan hikâyeler varsa sayaçlar, ilk/son hikâye kimlikleri ve önizleme
 * resmi kalan kuyruğa göre tazelenir; sunucunun şerit sorgusu da zaten
 * "en yeni hikâyenin ilk medyası"nı önizleme sayar.
 */
export function removeStoryLocal(storyId: string): void {
  if (!storyId) return;
  rememberDeletedStory(storyId);
  let touched = false;
  for (const [userId, state] of authors.entries()) {
    const removed = state.stories.find((story) => story.id === storyId);
    if (!removed) continue;
    touched = true;
    const rest = state.stories.filter((story) => story.id !== storyId);
    if (rest.length === 0) {
      authors.delete(userId);
      tray = { ...tray, items: tray.items.filter((entry) => entry.userId !== userId) };
      continue;
    }
    authors.set(userId, { ...state, stories: rest, loadedAt: Date.now() });
    const newest = rest[rest.length - 1];
    const preview = newest?.media[0] ?? null;
    tray = {
      ...tray,
      items: tray.items.map((entry) =>
        entry.userId !== userId
          ? entry
          : {
              ...entry,
              storyCount: Math.max(0, entry.storyCount - 1),
              segmentCount: Math.max(0, entry.segmentCount - removed.media.length),
              firstStoryId: rest[0]?.id ?? null,
              latestStoryId: newest?.id ?? null,
              previewThumbUrl: preview?.thumbUrl ?? preview?.url ?? entry.previewThumbUrl,
              previewKind: preview?.kind ?? entry.previewKind,
              latestAt: newest?.createdAt ?? entry.latestAt,
            }
      ),
    };
  }
  if (touched) {
    markStoriesDirty();
    persistTray();
    emit();
  }
}

// ---------------------------------------------------------------------------
// Yazar kuyruğu
// ---------------------------------------------------------------------------

export async function loadAuthorStories(
  userId: string,
  options?: { force?: boolean }
): Promise<void> {
  if (!userId) return;
  const current = authors.get(userId) ?? emptyAuthor();
  const fresh = Date.now() - current.loadedAt < AUTHOR_TTL_MS;
  if (!options?.force && fresh && current.status === 'ready') return;
  const inflight = authorInflight.get(userId);
  if (inflight && !options?.force) return inflight;

  const request = (async () => {
    authors.set(userId, {
      ...current,
      status: current.stories.length > 0 ? 'ready' : 'loading',
      error: null,
    });
    emit();
    try {
      const stories = await fetchAuthorStories(userId);
      // Silmeyle aynı anda yola çıkmış bir yanıt hikâyeyi geri getirmesin.
      authors.set(userId, {
        status: 'ready',
        stories: stories.filter((story) => !deletedStories.has(story.id)),
        loadedAt: Date.now(),
        error: null,
      });
    } catch (caught) {
      const keep = authors.get(userId);
      authors.set(userId, {
        status: keep && keep.stories.length > 0 ? 'ready' : 'error',
        stories: keep?.stories ?? [],
        loadedAt: Date.now(),
        error: caught instanceof Error ? caught.message : 'author_load_failed',
      });
    } finally {
      authorInflight.delete(userId);
      emit();
    }
  })();

  authorInflight.set(userId, request);
  return request;
}

/**
 * Derin bağlantı yalnızca hikâye kimliği taşıyor olabilir (paylaşım
 * bağlantısı). O durumda tek hikâye çekilip yazar belleğine konur; tam
 * kuyruk sonraki tazelemede kendini düzeltir.
 */
export async function ensureStoryLoaded(storyId: string): Promise<Story | null> {
  // Yerelde silinmiş hikâye: sunucu bir an için hâlâ döndürse bile açılmaz,
  // izleyici "ulaşılamıyor" yolundan akışa döner.
  if (deletedStories.has(storyId)) return null;
  for (const state of authors.values()) {
    const found = state.stories.find((story) => story.id === storyId);
    if (found) return found;
  }
  try {
    const story = await fetchStory(storyId);
    const existing = authors.get(story.userId) ?? emptyAuthor();
    authors.set(story.userId, {
      status: 'ready',
      stories: [...existing.stories.filter((entry) => entry.id !== story.id), story].sort((a, b) =>
        a.createdAt < b.createdAt ? -1 : 1
      ),
      loadedAt: Date.now(),
      error: null,
    });
    emit();
    return story;
  } catch {
    return null;
  }
}

export function getAuthorStoriesSnapshot(userId: string | null): AuthorState {
  if (!userId) return emptyAuthor();
  return authors.get(userId) ?? emptyAuthor();
}

export async function ensureSettings(): Promise<StorySettings> {
  if (settings) return settings;
  if (settingsFailed) return FALLBACK_SETTINGS;
  try {
    settings = await fetchStorySettings();
    emit();
    return settings;
  } catch {
    settingsFailed = true;
    return FALLBACK_SETTINGS;
  }
}

export async function refreshSettings(): Promise<StorySettings> {
  settings = null;
  settingsFailed = false;
  return ensureSettings();
}

export function resetStoryStores(): void {
  tray = { status: 'idle', enabled: true, items: [], loadedAt: 0, error: null };
  trayInflight = null;
  trayOwnerId = null;
  // Çıkışta önbellek de silinir: sonraki hesap önceki kullanıcının şeridini görmez.
  void AsyncStorage.removeItem(TRAY_CACHE_KEY).catch(() => undefined);
  authors.clear();
  authorInflight.clear();
  deletedStories.clear();
  settings = null;
  settingsFailed = false;
  consumeStoriesDirty();
  emit();
}

// ---------------------------------------------------------------------------
// Bağlantılar
// ---------------------------------------------------------------------------

export function useStoryTray(): TrayState & { reload: (force?: boolean) => Promise<void> } {
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return { ...tray, reload: (force = true) => loadTray({ force }) };
}

export function useAuthorStories(userId: string | null): AuthorState {
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return getAuthorStoriesSnapshot(userId);
}

export function useStorySettingsValue(): StorySettings {
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return getStorySettingsSync();
}

/**
 * Avatar halkası durumu: kullanıcının görünür aktif hikâyesi varsa
 * `unseen` (kalın degrade çember), hepsi izlendiyse `seen` (söner), yoksa null.
 */
export type StoryRingVariant = 'unseen' | 'seen';

export function storyRingVariantFor(userId: string | null | undefined): StoryRingVariant | null {
  if (!userId || !tray.enabled) return null;
  const entry = tray.items.find((item) => item.userId === userId);
  if (!entry || entry.storyCount <= 0) return null;
  return entry.viewedByMe ? 'seen' : 'unseen';
}

/**
 * Her avatarda hikâye halkası için abone olur. Dönüş ilkel (string/null)
 * olduğundan React yalnızca halka durumu gerçekten değiştiğinde yeniden çizer;
 * yazar kuyruğundaki beğeni/izlenme güncellemeleri avatarları boşa çizmez.
 */
export function useStoryRingVariant(userId: string | null | undefined): StoryRingVariant | null {
  const snapshot = useCallback(() => storyRingVariantFor(userId), [userId]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
