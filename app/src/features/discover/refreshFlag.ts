let dirty = false;
const listeners = new Set<() => void>();

/** Cinsiyet gibi görünürlük değişikliklerinden sonra keşfet listesinin tazelenmesini işaretler. */
export function markDiscoverDirty(): void {
  dirty = true;
  for (const listener of [...listeners]) listener();
}

export function consumeDiscoverDirty(): boolean {
  const value = dirty;
  dirty = false;
  return value;
}

export function isDiscoverDirty(): boolean {
  return dirty;
}

/** Açık keşfet ekranı, işaret gelir gelmez listeyi arka planda tazeler. */
export function subscribeDiscoverRefresh(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
