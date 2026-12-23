import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { fetchCountryTotalPostCounts } from './fetchCountryTotalPosts';
import { createRecordStore, useRecordValue } from './recordStore';

const CACHE_TTL_MS = 60_000;
/** Kalıcı önbellekteki toplamlar bu yaştan eskiyse ilk açılışta gösterilmez. */
const STORAGE_MAX_AGE_MS = 24 * 60 * 60_000;
const STORAGE_KEY_PREFIX = 'sigo.worldClock.totals.v1.';

const totalsStore = createRecordStore<number>();

let cachedTotals: Record<string, number> | null = null;
let cachedAt = 0;
let cachedUserId: string | null = null;
let inflight: Promise<Record<string, number>> | null = null;
let inflightUserId: string | null = null;
let hydratedUserId: string | null = null;

function parseCounts(raw: unknown): Record<string, number> | null {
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

function sameTotals(a: Record<string, number>, b: Record<string, number>): boolean {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  for (const key of keys) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

/**
 * Depoyu yalnızca içerik gerçekten değiştiyse günceller. Aynı tablo geldiğinde
 * ekran yeniden sıralama ve bütün karolar yeniden abonelik denetimi yapmaz.
 */
function applyTotals(next: Record<string, number>): void {
  if (sameTotals(totalsStore.get(), next)) return;
  totalsStore.set(next);
}

function persistTotals(userId: string, value: Record<string, number>): void {
  void AsyncStorage.setItem(
    `${STORAGE_KEY_PREFIX}${userId}`,
    JSON.stringify({ at: Date.now(), counts: value })
  ).catch(() => undefined);
}

/**
 * Son bilinen toplamları ekran açılırken hemen gösterir; ağ yanıtı beklenmez.
 * Depo boş değilse (ağdan taze veri geldiyse) dokunulmaz.
 */
async function hydrateTotals(userId: string): Promise<void> {
  if (hydratedUserId === userId) return;
  hydratedUserId = userId;
  try {
    const raw = await AsyncStorage.getItem(`${STORAGE_KEY_PREFIX}${userId}`);
    if (!raw) return;
    const parsed = JSON.parse(raw) as { at?: unknown; counts?: unknown };
    const at = Number(parsed?.at);
    if (!Number.isFinite(at) || Date.now() - at > STORAGE_MAX_AGE_MS) return;
    const counts = parseCounts(parsed?.counts);
    if (!counts || Object.keys(counts).length === 0) return;
    if (Object.keys(totalsStore.get()).length === 0) totalsStore.set(counts);
  } catch {
    // Önbellek okunamadı; ağdan gelen veri kullanılır.
  }
}

async function loadTotals(userId: string, force: boolean): Promise<Record<string, number>> {
  if (
    !force &&
    cachedTotals &&
    cachedUserId === userId &&
    Date.now() - cachedAt < CACHE_TTL_MS
  ) {
    return cachedTotals;
  }
  if (!inflight || inflightUserId !== userId) {
    inflightUserId = userId;
    inflight = fetchCountryTotalPostCounts(userId)
      .then((value) => {
        cachedTotals = value;
        cachedAt = Date.now();
        cachedUserId = userId;
        persistTotals(userId, value);
        return value;
      })
      .finally(() => {
        inflight = null;
        inflightUserId = null;
      });
  }
  return inflight;
}

/**
 * Dünya Saati ekranındaki ülke avatarlarının üzerinde gösterilen toplam
 * gönderi sayılarını kısa süreli önbellekle paylaşır.
 *
 * Değerler modül düzeyindeki depoda tutulur: karolar kendi ülkelerinin
 * sayısına tek tek abone olur, sıralama için gereken bütün tablo ise yalnızca
 * ekran bileşeninde okunur.
 */
export function useCountryPostTotals(userId: string | null) {
  const totals = useSyncExternalStore(totalsStore.subscribe, totalsStore.get, totalsStore.get);

  const refresh = useCallback(
    (force = false) => {
      if (!userId) {
        totalsStore.set({});
        return Promise.resolve();
      }
      return loadTotals(userId, force)
        .then((value) => applyTotals(value))
        .catch(() => {
          // Ağ hatasında son bilinen toplamlar korunur.
        });
    },
    [userId]
  );

  useEffect(() => {
    if (!userId) {
      totalsStore.set({});
      return;
    }
    let active = true;
    // Ağ isteği ekran geçişi ve ilk ızgara çizimi sonrasına bırakılır;
    // açılışta JS iş parçacığı serbest kalır.
    const timer = setTimeout(() => {
      void loadTotals(userId, false)
        .then((value) => {
          if (active) applyTotals(value);
        })
        .catch(() => {
          // Ağ hatasında son bilinen toplamlar korunur.
        });
    }, 250);
    void hydrateTotals(userId);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [userId]);

  return { totals, refresh };
}

/** Ülke başına toplam gönderi sayısı; yalnızca o ülkenin sayısı değişirse yeniden çizer. */
export function useCountryTotalCount(code: string): number {
  return useRecordValue(totalsStore, code) ?? 0;
}
