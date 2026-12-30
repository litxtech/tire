/**
 * Keşfet ekranının yüzeyi: 'people' (kişi kartları), 'agencies' (ajanslar
 * sıralaması), 'new' (son kayıt olan üyeler) veya 'live' (canlı yayınlar).
 * Alt menü değişmez; yüzey anahtarı Keşfet ekranının üstündedir.
 */
export type DiscoverSurface = 'agencies' | 'people' | 'new' | 'live';

let current: DiscoverSurface = 'people';
/** Bir kez açılan yüzeyler bağlı tutulur; geri dönüşte yeniden yüklenmez. */
let visited: ReadonlySet<DiscoverSurface> = new Set<DiscoverSurface>(['people']);
const listeners = new Set<() => void>();

export function getDiscoverSurface(): DiscoverSurface {
  return current;
}

export function getVisitedDiscoverSurfaces(): ReadonlySet<DiscoverSurface> {
  return visited;
}

export function setDiscoverSurface(surface: DiscoverSurface): void {
  if (current === surface) return;
  current = surface;
  if (!visited.has(surface)) visited = new Set(visited).add(surface);
  for (const listener of listeners) listener();
}

export function subscribeDiscoverSurface(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
