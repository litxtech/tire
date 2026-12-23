/**
 * Keşfet ekranının görünümü: 'list' (kişi kartları) veya 'feed' (içerik ızgarası).
 * Alt menüdeki "Keşfet" ve "Akış" düğmeleri aynı ekranı bu depo üzerinden değiştirir.
 */
export type DiscoverViewMode = 'feed' | 'list';

let current: DiscoverViewMode = 'list';
const listeners = new Set<() => void>();

export function getDiscoverViewMode(): DiscoverViewMode {
  return current;
}

export function setDiscoverViewMode(mode: DiscoverViewMode): void {
  if (current === mode) return;
  current = mode;
  for (const listener of listeners) listener();
}

export function subscribeDiscoverViewMode(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
