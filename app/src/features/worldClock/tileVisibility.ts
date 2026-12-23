import { useSyncExternalStore } from 'react';

/**
 * Ekranda görünen ülke karolarının takibi.
 *
 * Saniyelik saat metni yalnızca gerçekten ekranda olan karolarda güncellenir;
 * pencere dışında kalan ama hâlâ bellekte duran karolar tik'e abone olmaz.
 * Böylece 249 kartlık ızgarada saniyede bir yeniden çizilen bileşen sayısı
 * ekrandaki 9-12 kartla sınırlı kalır.
 *
 * Abonelikler ülke kodu başına tutulur ve yalnızca görünürlüğü değişen kodlar
 * için haber verilir; kaydırma sırasında tüm liste yeniden çizilmez.
 *
 * İlk görünürlük raporu gelene kadar bütün karolar görünür sayılır: ekran
 * açılırken karolar güncel saati hemen alır ve rapor hiç gelmezse saatler
 * donmaz, yalnızca optimizasyon devreye girmez.
 */
type Listener = () => void;

const visibleCodes = new Set<string>();
const listeners = new Map<string, Set<Listener>>();
const subscribeCache = new Map<string, (listener: Listener) => () => void>();
const snapshotCache = new Map<string, () => boolean>();
let hasReport = false;

function notify(code: string) {
  listeners.get(code)?.forEach((listener) => listener());
}

/** Görünür karoları günceller; yalnızca değişen kodlar için aboneye haber verir. */
export function setVisibleTileCodes(codes: string[]): void {
  const next = new Set(codes);
  const changed = new Set<string>();
  visibleCodes.forEach((code) => {
    if (!next.has(code)) changed.add(code);
  });
  next.forEach((code) => {
    if (!visibleCodes.has(code)) changed.add(code);
  });
  visibleCodes.clear();
  next.forEach((code) => visibleCodes.add(code));
  if (!hasReport) {
    hasReport = true;
    // İlk rapor: o ana kadar varsayılan olarak görünür sayılan karolar da
    // yeniden değerlendirilmeli.
    listeners.forEach((_, code) => changed.add(code));
  }
  changed.forEach(notify);
}

/** Abone fonksiyonu kod başına sabit tutulur; aksi halde her çizimde yeniden abone olunur. */
function getSubscribe(code: string): (listener: Listener) => () => void {
  let subscribe = subscribeCache.get(code);
  if (!subscribe) {
    subscribe = (listener: Listener) => {
      let bucket = listeners.get(code);
      if (!bucket) {
        bucket = new Set<Listener>();
        listeners.set(code, bucket);
      }
      bucket.add(listener);
      return () => {
        const current = listeners.get(code);
        if (!current) return;
        current.delete(listener);
        if (current.size === 0) listeners.delete(code);
        if (listeners.size === 0) {
          // Hiç karo kalmadıysa (ekran kapandı) sonraki açılış yine "hepsi görünür" ile başlar.
          hasReport = false;
          visibleCodes.clear();
        }
      };
    };
    subscribeCache.set(code, subscribe);
  }
  return subscribe;
}

function getSnapshot(code: string): () => boolean {
  let snapshot = snapshotCache.get(code);
  if (!snapshot) {
    snapshot = () => !hasReport || visibleCodes.has(code);
    snapshotCache.set(code, snapshot);
  }
  return snapshot;
}

/** Karonun ekranda görünüp görünmediği; yalnızca değiştiğinde yeniden çizer. */
export function useTileVisible(code: string): boolean {
  return useSyncExternalStore(getSubscribe(code), getSnapshot(code), getSnapshot(code));
}
