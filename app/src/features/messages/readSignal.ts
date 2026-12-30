/**
 * Okuma sinyali: bir sohbet `mark_messages_read` ile okundu işaretlendiğinde
 * Mesajlar listesi bu sinyali alır. Böylece okunan sohbetin okunmadı rozeti
 * anında sıfırlanır; liste yalnızca periyodik/odak tazelemesini beklemek
 * zorunda kalmaz (okunduktan sonra "okunmadı" görünmesinin nedeni buydu).
 *
 * Modül düzeyinde tutulur: okuma sohbet ekranında (useChat) olur, liste ise
 * Mesajlar sekmesinde (useConversations) dinler. Liste o an mount değilse bile
 * bekleyen okumalar kullanıcı bazında saklanır ve liste açıldığında uygulanır.
 */
const pendingByUser = new Map<string, Set<string>>();
const listeners = new Set<(userId: string) => void>();

export function announceConversationRead(userId: string, conversationId: string): void {
  if (!userId || !conversationId) return;
  let pending = pendingByUser.get(userId);
  if (!pending) {
    pending = new Set();
    pendingByUser.set(userId, pending);
  }
  pending.add(conversationId);
  for (const listener of listeners) listener(userId);
}

export function subscribeConversationReads(listener: (userId: string) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Bekleyen okumaları döndürür ve temizler; liste bunları iyimser sıfırlar. */
export function takePendingConversationReads(userId: string): string[] {
  const pending = pendingByUser.get(userId);
  if (!pending || pending.size === 0) return [];
  pendingByUser.delete(userId);
  return [...pending];
}

export function hasPendingConversationReads(userId: string): boolean {
  return (pendingByUser.get(userId)?.size ?? 0) > 0;
}
