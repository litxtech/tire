let dirty = false;
const resetListeners = new Set<() => void>();

/** Yeni gönderi/başarılı silme sonrası Keşfet akışının bir kez tazelenmesini işaretler. */
export function markFeedDirty(): void {
  dirty = true;
}

export function consumeFeedDirty(): boolean {
  const value = dirty;
  dirty = false;
  return value;
}

/** İşareti tüketmeden sorgular; başka ekran da tazelenmek isteyebilir. */
export function isFeedDirty(): boolean {
  return dirty;
}

/**
 * Cinsiyet seçimi gibi görünürlük değişimlerinde akışı beklemeden yeniler:
 * önbellek düşer, açık akış ekranı ilk sayfayı sessizce yeniden ister.
 */
export function markFeedReset(): void {
  dirty = true;
  for (const listener of [...resetListeners]) listener();
}

/** Açık akış ekranı sıfırlama isteğine abone olur; odak değişimini beklemez. */
export function subscribeFeedReset(listener: () => void): () => void {
  resetListeners.add(listener);
  return () => {
    resetListeners.delete(listener);
  };
}
