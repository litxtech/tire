let dirty = false;

/** Yeni hikâye/paylaşım/silme sonrası şeridin bir kez tazelenmesini işaretler. */
export function markStoriesDirty(): void {
  dirty = true;
}

export function consumeStoriesDirty(): boolean {
  const value = dirty;
  dirty = false;
  return value;
}

/** İşareti tüketmeden sorgular; başka ekran da tazelenmek isteyebilir. */
export function isStoriesDirty(): boolean {
  return dirty;
}
