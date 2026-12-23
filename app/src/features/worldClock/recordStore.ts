import { useSyncExternalStore } from 'react';

/**
 * Anahtar başına anlık görüntü okunabilen küçük dış depo.
 *
 * Aboneler tek bir dinleyici kümesini paylaşır; her abone kendi anahtarının
 * anlık görüntüsünü okur ve değeri değişmediyse React yeniden çizim yapmaz.
 * Böylece ülke ızgarasında bir ülkenin sayısı değiştiğinde yalnızca o ülkenin
 * karosu yeniden çizilir; bütün liste `extraData` ile baştan çizilmez.
 */
type Listener = () => void;

export interface RecordStore<T> {
  get: () => Record<string, T>;
  set: (next: Record<string, T>) => void;
  subscribe: (listener: Listener) => () => void;
  /** Anahtar başına sabit anlık görüntü fonksiyonu (abonelik yenilenmez). */
  snapshotOf: (key: string) => () => T | undefined;
}

export function createRecordStore<T>(): RecordStore<T> {
  let values: Record<string, T> = {};
  const listeners = new Set<Listener>();
  const snapshotCache = new Map<string, () => T | undefined>();

  return {
    get: () => values,
    set(next) {
      if (next === values) return;
      values = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    snapshotOf(key) {
      let snapshot = snapshotCache.get(key);
      if (!snapshot) {
        snapshot = () => values[key];
        snapshotCache.set(key, snapshot);
      }
      return snapshot;
    },
  };
}

/** Anahtar başına değer; yalnızca o anahtarın değeri değişirse yeniden çizer. */
export function useRecordValue<T>(store: RecordStore<T>, key: string): T | undefined {
  return useSyncExternalStore(store.subscribe, store.snapshotOf(key), store.snapshotOf(key));
}
