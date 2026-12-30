import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import {
  fetchAvatarFrameStore,
  invalidateFrameStore,
  setFrameStoreObserver,
} from './api';
import type { AvatarFrameStore } from './types';

/**
 * Çerçeve mağazası verisinin oturum içi canlı kaynağı.
 *
 * - Profil seviye kartı, çerçeve vitrini ve sekme uyarıları aynı anlık görüntüyü
 *   dinler; coin satın alımı sonrası seviye/çerçeve ödülleri beklemeden yansır.
 * - Yeni kazanılan çerçeveler kalıcı olarak izlenir: ilk çalıştırmada mevcut
 *   çerçeveler "görülmüş" kabul edilir, sonradan eklenenler kullanıcı çerçeveyi
 *   açana kadar "yeni" kalır (profil sekmesi rozeti, seviye kartı uyarısı ve
 *   çerçeve kartındaki "Yeni" etiketi).
 */
export interface FramesLiveSnapshot {
  store: AvatarFrameStore | null;
  newFrameIds: readonly string[];
  revision: number;
}

const EMPTY_SNAPSHOT: FramesLiveSnapshot = {
  store: null,
  newFrameIds: [],
  revision: 0,
};

const STORAGE_PREFIX = 'six7.frames.known.';

interface FrameRecord {
  known: Set<string>;
  unseen: Set<string>;
  hydrated: boolean;
  hydrating: boolean;
  /** Depo okuması tamamlanmadan "tümünü görüldü" işareti geldiyse okuma sonunda uygulanır. */
  pendingSeenAll: boolean;
  latestStore: AvatarFrameStore | null;
  writeChain: Promise<void>;
}

const records = new Map<string, FrameRecord>();
const snapshots = new Map<string, FramesLiveSnapshot>();
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function snapshotFor(userId: string | null | undefined): FramesLiveSnapshot {
  if (!userId) return EMPTY_SNAPSHOT;
  return snapshots.get(userId) ?? EMPTY_SNAPSHOT;
}

export function useFramesLiveState(userId: string | null | undefined): FramesLiveSnapshot {
  return useSyncExternalStore(
    subscribe,
    () => snapshotFor(userId),
    () => snapshotFor(userId)
  );
}

function ensureRecord(userId: string): FrameRecord {
  let record = records.get(userId);
  if (!record) {
    record = {
      known: new Set(),
      unseen: new Set(),
      hydrated: false,
      hydrating: false,
      pendingSeenAll: false,
      latestStore: null,
      writeChain: Promise.resolve(),
    };
    records.set(userId, record);
  }
  return record;
}

function storageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId}`;
}

function persistRecord(userId: string, record: FrameRecord): void {
  const payload = JSON.stringify({
    known: [...record.known],
    unseen: [...record.unseen],
  });
  record.writeChain = record.writeChain
    .then(() => AsyncStorage.setItem(storageKey(userId), payload))
    .catch(() => undefined);
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) return false;
  }
  return true;
}

function publishSnapshot(
  userId: string,
  record: FrameRecord,
  store?: AvatarFrameStore | null,
  force = false
): void {
  const previous = snapshots.get(userId) ?? EMPTY_SNAPSHOT;
  const nextStore = store ?? previous.store;
  const nextIds = [...record.unseen];
  if (
    !force &&
    previous.store === nextStore &&
    sameIds(previous.newFrameIds, nextIds) &&
    previous !== EMPTY_SNAPSHOT
  ) {
    return;
  }
  snapshots.set(userId, {
    store: nextStore,
    newFrameIds: nextIds,
    revision: previous.revision + 1,
  });
  emit();
}

function applyStoreToRecord(userId: string, record: FrameRecord, store: AvatarFrameStore): void {
  let changed = false;
  const ownedIds = new Set<string>();
  for (const frame of store.frames) {
    if (!frame.owned) continue;
    ownedIds.add(frame.id);
    if (!record.known.has(frame.id)) {
      record.known.add(frame.id);
      record.unseen.add(frame.id);
      changed = true;
    }
  }
  for (const id of [...record.unseen]) {
    if (!ownedIds.has(id)) {
      record.unseen.delete(id);
      changed = true;
    }
  }
  if (changed) persistRecord(userId, record);
  publishSnapshot(userId, record, store);
}

function parseRecord(raw: string | null): { known: string[]; unseen: string[] } | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { known?: unknown; unseen?: unknown };
    if (!Array.isArray(parsed.known) || !Array.isArray(parsed.unseen)) return null;
    return {
      known: parsed.known.filter((value): value is string => typeof value === 'string'),
      unseen: parsed.unseen.filter((value): value is string => typeof value === 'string'),
    };
  } catch {
    return null;
  }
}

function hydrateRecord(userId: string, record: FrameRecord): void {
  if (record.hydrating || record.hydrated) return;
  record.hydrating = true;
  const finish = (parsed: { known: string[]; unseen: string[] } | null) => {
    record.hydrating = false;
    record.hydrated = true;
    const store = record.latestStore;
    if (record.pendingSeenAll) {
      // Vitrin depo okuması bitmeden açılıp kapanmış: mevcut çerçeveler görülmüş
      // sayılır, diskteki eski "yeni" kaydı da temizlenir; uyarı tekrar doğmaz.
      record.pendingSeenAll = false;
      record.known = new Set(parsed?.known ?? []);
      for (const id of parsed?.unseen ?? []) record.known.add(id);
      for (const frame of store?.frames ?? []) {
        if (frame.owned) record.known.add(frame.id);
      }
      record.unseen.clear();
      persistRecord(userId, record);
      if (store) publishSnapshot(userId, record, store);
      else publishSnapshot(userId, record);
      return;
    }
    if (parsed) {
      record.known = new Set(parsed.known);
      // Bozuk eski kayıtta "yeni" görünen ama "bilinen"de olmayan kimlikler
      // tekrar uyarı üretmesin diye bilinenlere katılır.
      for (const id of parsed.unseen) record.known.add(id);
      record.unseen = new Set(parsed.unseen);
    } else if (store) {
      // İlk çalıştırma: mevcut çerçeveler geçmişten gelmiş sayılır, uyarı üretilmez.
      for (const frame of store.frames) {
        if (frame.owned) record.known.add(frame.id);
      }
      persistRecord(userId, record);
    }
    if (store) applyStoreToRecord(userId, record, store);
    else publishSnapshot(userId, record);
  };
  AsyncStorage.getItem(storageKey(userId))
    .then((raw) => finish(parseRecord(raw)))
    .catch(() => finish(null));
}

function ingestFrameStore(userId: string, store: AvatarFrameStore): void {
  const record = ensureRecord(userId);
  record.latestStore = store;
  if (!record.hydrated) {
    // Depodaki "yeni" kümesi henüz okunmadıysa mağaza hemen yayınlanır, uyarılar
    // depo okunduğunda tamamlanır.
    publishSnapshot(userId, record, store);
    hydrateRecord(userId, record);
    return;
  }
  applyStoreToRecord(userId, record, store);
}

// api.ts her taze/bellek içi mağaza dönüşünde buraya haber verir.
setFrameStoreObserver(ingestFrameStore);

/** Kullanıcı çerçeveyi açtığında "Yeni" uyarısı bu çerçeve için kalkar. */
export function markFrameSeen(userId: string, frameId: string): void {
  const record = records.get(userId);
  if (!record || !record.unseen.has(frameId)) return;
  record.unseen.delete(frameId);
  persistRecord(userId, record);
  publishSnapshot(userId, record);
}

/**
 * Kullanıcı çerçeve vitrinini görüntülediğinde tüm "yeni çerçeve" uyarıları
 * düşer; profil sekmesi rozeti ve seviye kartı sayacı sıfırlanır.
 */
export function markAllFramesSeen(userId: string): void {
  const record = records.get(userId);
  if (!record) return;
  if (!record.hydrated) {
    // Depo okuması henüz bitmediyse temizlik okuma sonunda uygulanır.
    record.pendingSeenAll = true;
    if (record.unseen.size > 0) {
      record.unseen.clear();
      publishSnapshot(userId, record);
    }
    return;
  }
  if (record.unseen.size === 0) return;
  record.unseen.clear();
  persistRecord(userId, record);
  publishSnapshot(userId, record);
}

/**
 * Satın alınan coin miktarı seviye toplamına anında yansısın diye iyimser
 * güncelleme; sunucudan gelen mağaza yanıtı kesin değerle değiştirir.
 */
export function bumpFrameLevelTotal(userId: string, delta: number): void {
  if (!Number.isFinite(delta) || delta <= 0) return;
  const previous = snapshots.get(userId);
  if (!previous?.store) return;
  snapshots.set(userId, {
    ...previous,
    store: {
      ...previous.store,
      totalPurchasedCoins: previous.store.totalPurchasedCoins + delta,
    },
    revision: previous.revision + 1,
  });
  emit();
}

let refreshPromise: Promise<void> | null = null;

/** Sunucudaki güncel seviye ve çerçeve koleksiyonunu zorla çeker (tekilleştirilmiş). */
export function refreshFramesFromServer(): Promise<void> {
  if (refreshPromise) return refreshPromise;
  invalidateFrameStore();
  refreshPromise = fetchAvatarFrameStore({ force: true })
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
}
