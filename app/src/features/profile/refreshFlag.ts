let dirty = false;

/** Profil düzenlemesi, avatar veya çerçeve değişikliği sonrası bir kez tazeleme işaretler. */
export function markProfileDirty(): void {
  dirty = true;
}

export function consumeProfileDirty(): boolean {
  const value = dirty;
  dirty = false;
  return value;
}
