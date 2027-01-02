import type { ChatMessage } from './types';

/**
 * "Kimler gördü" çözümlemesi (§11.6).
 *
 * İki veri yolu bilinçli olarak iç içe:
 *
 * 1) Yerel makbuzlar. Oda mesajı satırları `messaging_message_json`'dan gelir ve
 *    içinde makbuzların tamamı (`user_id`, `delivered_at`, `read_at`) zaten var.
 *    Yani "Görenler" listesini açmak için EK BİR İSTEK gerekmez; önizleme mesaj
 *    geldiği an hazırdır. Avatar ve ad, odanın üye listesinden (`group_members`)
 *    doldurulur.
 * 2) Sunucu listesi. Detay açıldığında `group_read_list` çağrılır; bu RPC ad ve
 *    avatarı profiles'tan kendisi çizer, böylece odadan ayrılmış ya da üye
 *    listesi sınırının (300) dışında kalmış kişiler de doğru görünür. RPC
 *    gizlilik gereği listeyi yalnızca ilgilisine verir; izinli değilsen
 *    `restricted: true` döner ve yerel çözümü kullanmaya devam ederiz.
 */

export interface MessageReader {
  id: string;
  readAt: string | null;
}

/**
 * Balonu okuyanlar: gönderenin kendi makbuzu sayılmaz (Instagram'da da kendi
 * görüntülemen "görenler"de görünmez), izleyicinin kendi makbuzu da gösterilmez
 * çünkü zaten kendisi bakıyor. `read_at` yoksa kişi henüz görmedi demektir.
 */
/** Listeyi okuma zamanına göre sıralar ve izleyiciyi/göndereni dışarıda bırakır. */
export function readerIds(message: ChatMessage, viewerId: string | null): MessageReader[] {
  return message.receipts
    .filter(
      (receipt) =>
        Boolean(receipt.readAt) &&
        receipt.userId !== message.senderId &&
        receipt.userId !== viewerId
    )
    .map((receipt) => ({ id: receipt.userId, readAt: receipt.readAt ?? null }))
    .sort((a, b) => (a.readAt ?? '').localeCompare(b.readAt ?? ''));
}

/**
 * Mesajı henüz görmeyenler: makbuzu olup read_at'i boş olan katılımcılar.
 * Gönderen ve bakan kişi dışarıda bırakılır; sıra üyelik/ekleme sırasıdır.
 */
export function unreadIds(message: ChatMessage, viewerId: string | null): string[] {
  const ids = new Set<string>();
  for (const receipt of message.receipts) {
    if (receipt.readAt) continue;
    if (receipt.userId === message.senderId || receipt.userId === viewerId) continue;
    ids.add(receipt.userId);
  }
  return [...ids];
}

/**
 * Görenler listesini kim denetleyebilir?
 *
 * Kişisel mesajda yalnız yazan kişi. Ajans damgalı mesajda sunucu `sender_id`'yi
 * ajans hesabı olarak yazıyor; o hesabı insan olarak kullanmadığımız için tek
 * başına `senderId === viewerId` yeterli olmazdı. Bu yüzden ajansın kendi
 * gönderilerinde anahtarı çeviren kişi (mesajı gerçekten yazan) ve odanın
 * sahibi/yöneticisi de listeyi görür.
 */
export function canAuditReaders(
  message: ChatMessage,
  context: { viewerId: string | null; myRank: number }
): boolean {
  const { viewerId, myRank } = context;
  if (!viewerId) return false;
  if (message.senderId === viewerId) return true;
  if (!message.asAgency) return false;
  return message.sentByPerson === viewerId || myRank >= 3;
}
