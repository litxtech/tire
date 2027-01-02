import type { ChatMessage } from './types';

/** Balonun kararlı anahtarı: iyimser `local:` satırı sunucu UUID'sine dönüşse de değişmez. */
export function voiceMessageKey(message: ChatMessage): string {
  return message.clientId || message.id;
}

/** Silinmemiş, tek kullanımlık olmayan sesli mesaj mı? */
export function isVoiceMessage(message: ChatMessage | null | undefined): boolean {
  if (!message || message.deletedForAll || message.deletedAt) return false;
  if (message.kind !== 'audio') return false;
  return message.attachments.some((attachment) => attachment.kind === 'audio' && !attachment.viewOnce);
}

/**
 * Peş peşe gönderilen sesli mesajlarda bir sonraki (daha yeni) sesin anahtarı.
 *
 * Mesaj listesi yeniden-eskiye sıralıdır: görsel olarak üstte duran eski sesin
 * hemen altındaki (dizide bir önceki) ses, aynı gönderenden geldiyse otomatik
 * oynatma zincirine bağlanır. Araya metin/medya ya da başka gönderen girerse
 * zincir kırılır; otomatik oynatma yalnızca bir kez ilerler.
 */
export function buildNextVoiceIdMap(messagesNewestFirst: ChatMessage[]): Map<string, string> {
  const map = new Map<string, string>();
  for (let index = 0; index < messagesNewestFirst.length; index += 1) {
    const message = messagesNewestFirst[index];
    if (!isVoiceMessage(message)) continue;
    const newer = messagesNewestFirst[index - 1];
    if (!newer || !isVoiceMessage(newer)) continue;
    if (newer.senderId !== message.senderId) continue;
    map.set(voiceMessageKey(message), voiceMessageKey(newer));
  }
  return map;
}
