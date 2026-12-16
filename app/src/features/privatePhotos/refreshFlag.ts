let dirty = false;

/** Yeni ilan, satın alma veya ilan kaldırma sonrası Özel sekmesinin tazelenmesi. */
export function markPrivatePhotosDirty(): void {
  dirty = true;
}

export function consumePrivatePhotosDirty(): boolean {
  const value = dirty;
  dirty = false;
  return value;
}

export function isPrivatePhotosDirty(): boolean {
  return dirty;
}
