let dirty = false;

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
