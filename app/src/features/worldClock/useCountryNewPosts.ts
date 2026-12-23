import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useSyncExternalStore } from 'react';
import { fetchCountryNewPostActivity } from '@/features/feed/api';

const GLOBAL_SEEN_PREFIX = 'sigo.worldClock.seen.v1.';
const COUNTRY_SEEN_PREFIX = 'sigo.worldClock.countrySeen.v1.';

interface CountrySeenState {
  base: number;
  seen: Record<string, number>;
}

export interface CountryNewPostsState {
  userId: string | null;
  count: number;
  counts: Record<string, number>;
  loaded: boolean;
}

const EMPTY_STATE: CountryNewPostsState = {
  userId: null,
  count: 0,
  counts: {},
  loaded: false,
};

let snapshot: CountryNewPostsState = EMPTY_STATE;
const listeners = new Set<() => void>();
const globalSeenCache = new Map<string, number>();
const countryStateCache = new Map<string, CountrySeenState>();
let requestSeq = 0;

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): CountryNewPostsState {
  return snapshot;
}

const countSnapshotCache = new Map<string, () => number>();

function countSnapshot(code: string): () => number {
  let snapshotOf = countSnapshotCache.get(code);
  if (!snapshotOf) {
    snapshotOf = () => snapshot.counts[code] ?? 0;
    countSnapshotCache.set(code, snapshotOf);
  }
  return snapshotOf;
}

function globalKey(userId: string): string {
  return `${GLOBAL_SEEN_PREFIX}${userId}`;
}

function countryKey(userId: string): string {
  return `${COUNTRY_SEEN_PREFIX}${userId}`;
}

async function readGlobalSeen(userId: string): Promise<number | null> {
  const cached = globalSeenCache.get(userId);
  if (cached !== undefined) return cached;
  try {
    const raw = await AsyncStorage.getItem(globalKey(userId));
    if (!raw) return null;
    const value = Number(raw);
    if (Number.isFinite(value) && value > 0) {
      globalSeenCache.set(userId, value);
      return value;
    }
  } catch {
    // Depolama okunamazsa ilk görüntüleme kabul edilir.
  }
  return null;
}

async function writeGlobalSeen(userId: string, value: number): Promise<void> {
  globalSeenCache.set(userId, value);
  try {
    await AsyncStorage.setItem(globalKey(userId), String(value));
  } catch {
    // Bellekteki değer bu oturum için yeterlidir.
  }
}

async function readCountryState(userId: string): Promise<CountrySeenState | null> {
  const cached = countryStateCache.get(userId);
  if (cached) return cached;
  try {
    const raw = await AsyncStorage.getItem(countryKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CountrySeenState>;
    if (typeof parsed.base !== 'number' || !Number.isFinite(parsed.base) || parsed.base <= 0) {
      return null;
    }
    const seen: Record<string, number> = {};
    if (parsed.seen && typeof parsed.seen === 'object') {
      for (const [code, value] of Object.entries(parsed.seen)) {
        if (/^[A-Z]{2}$/.test(code) && typeof value === 'number' && Number.isFinite(value) && value > 0) {
          seen[code] = value;
        }
      }
    }
    const state: CountrySeenState = { base: parsed.base, seen };
    countryStateCache.set(userId, state);
    return state;
  } catch {
    return null;
  }
}

async function writeCountryState(userId: string, state: CountrySeenState): Promise<void> {
  countryStateCache.set(userId, state);
  try {
    await AsyncStorage.setItem(countryKey(userId), JSON.stringify(state));
  } catch {
    // Bellekteki değer bu oturum için yeterlidir.
  }
}

async function refreshCountryNewPosts(userId: string): Promise<void> {
  const request = ++requestSeq;
  if (snapshot.userId !== userId) {
    snapshot = { userId, count: 0, counts: {}, loaded: false };
    emit();
  }
  try {
    let globalSeen = await readGlobalSeen(userId);
    if (globalSeen === null) {
      globalSeen = Date.now();
      await writeGlobalSeen(userId, globalSeen);
    }
    let countryState = await readCountryState(userId);
    if (!countryState) {
      countryState = { base: globalSeen, seen: {} };
      await writeCountryState(userId, countryState);
    }
    const overrides: Record<string, string> = {};
    for (const [code, seenAt] of Object.entries(countryState.seen)) {
      overrides[code] = new Date(seenAt).toISOString();
    }
    const activity = await fetchCountryNewPostActivity({
      globalSinceIso: new Date(globalSeen).toISOString(),
      countryBaseIso: new Date(countryState.base).toISOString(),
      overrides,
    });
    if (request !== requestSeq) return;
    snapshot = {
      userId,
      count: activity.total,
      counts: activity.counts,
      loaded: true,
    };
    emit();
  } catch {
    // Ağ hatasında mevcut rozetler korunur; bir sonraki odaklanmada tekrar denenir.
  }
}

function markGlobalSeen(userId: string): void {
  requestSeq += 1;
  const now = Date.now();
  void writeGlobalSeen(userId, now);
  const counts = snapshot.userId === userId ? snapshot.counts : {};
  snapshot = { userId, count: 0, counts, loaded: snapshot.userId === userId && snapshot.loaded };
  emit();
}

function persistCountrySeen(userId: string, code: string, seenAt: number): void {
  void (async () => {
    let state = await readCountryState(userId);
    if (!state) {
      const globalSeen = (await readGlobalSeen(userId)) ?? seenAt;
      state = { base: globalSeen, seen: {} };
    }
    const nextSeen = { ...state.seen, [code]: Math.max(state.seen[code] ?? 0, seenAt) };
    await writeCountryState(userId, { base: state.base, seen: nextSeen });
  })();
}

function markCountrySeen(userId: string, code: string): void {
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(normalized)) return;
  requestSeq += 1;
  const now = Date.now();
  if (snapshot.userId === userId && snapshot.counts[normalized] !== undefined) {
    const counts = { ...snapshot.counts };
    delete counts[normalized];
    snapshot = { ...snapshot, counts };
    emit();
  }
  persistCountrySeen(userId, normalized, now);
}

/**
 * Ülkeler düğmesindeki genel rozeti ve ülke kartlarındaki ülke bazlı yeni
 * gönderi sayılarını tek paylaşılan depodan yönetir.
 */
export function useCountryNewPosts(userId: string | null) {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const active = userId && state.userId === userId ? state : EMPTY_STATE;

  const refresh = useCallback(() => {
    if (!userId) return Promise.resolve();
    return refreshCountryNewPosts(userId);
  }, [userId]);

  const markSeen = useCallback(() => {
    if (!userId) return;
    markGlobalSeen(userId);
  }, [userId]);

  const markCountryOpened = useCallback(
    (code: string) => {
      if (!userId) return;
      markCountrySeen(userId, code);
    },
    [userId]
  );

  return {
    count: active.count,
    counts: active.counts,
    loaded: active.loaded,
    refresh,
    markSeen,
    markCountryOpened,
  };
}

/**
 * Ülke başına yeni gönderi sayısı; karolar tek tek abone olur. Bir ülkenin
 * sayısı değiştiğinde yalnızca o ülkenin karosu yeniden çizilir, bütün ızgara
 * `extraData` ile baştan çizilmez.
 */
export function useCountryNewCount(code: string): number {
  return useSyncExternalStore(subscribe, countSnapshot(code), countSnapshot(code));
}
