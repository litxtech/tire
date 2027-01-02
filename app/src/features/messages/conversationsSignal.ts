/**
 * Sohbet listesi değişiklik sinyali: bireysel grup kurma, davet koduyla katılma
 * ve odadan ayrılma gibi `messages` tablosuna yazma yapmayan işlemlerden sonra
 * Mesajlar listesi (useConversations) önbelleğinin bayatlamaması için kullanılır.
 * Aksi halde yeni kurulan grup, 15 saniyelik önbellek tazelenene kadar listede
 * görünmez; oda hiç mesaj içermiyorsa Realtime messages olayı da tetiklenmez.
 */
let version = 0;
const listeners = new Set<() => void>();

/** Önbelleğin son yazıldığı sinyal sürümü; odak tazelemesi bunu karşılaştırır. */
export function conversationsVersion(): number {
  return version;
}

/** Sohbet listesini hemen tazele: mount olan liste sessizce yeniden yüklenir. */
export function announceConversationsChanged(): void {
  version += 1;
  for (const listener of [...listeners]) listener();
}

export function subscribeConversationsChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
