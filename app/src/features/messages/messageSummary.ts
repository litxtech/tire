import { GIFT_BY_ID, GIFT_NAME_KEYS } from '@/features/gifts/catalog';
import type { TranslationKey } from '@/i18n';
import type { CallMessageInfo, ChatMessage, GiftMessageInfo, MessageKind } from './types';

/**
 * Alıntının tek satırlık özeti. Balonun içindeki alıntı bloğu ile bestecinin
 * üstündeki yanıt şeridi aynı sözü söylemek zorunda; iki ekranda iki ayrı
 * cümle kurulmasın diye özetleme burada tek yerde durur.
 */

export function kindKey(kind: MessageKind): TranslationKey {
  if (kind === 'image') return 'messages.previewPhoto';
  if (kind === 'video') return 'messages.previewVideo';
  if (kind === 'audio') return 'messages.previewVoice';
  if (kind === 'location') return 'messages.previewLocation';
  if (kind === 'gift') return 'messages.previewGift';
  if (kind === 'call') return 'messages.callRecord';
  return 'messages.previewFile';
}

/**
 * Cevapsız/yanıtsız aramalar (karşı tarafa ulaşılamadı) sohbette sıcak bir
 * geri arama notu olarak görünür; arayan ve aranan taraf aynı metni görür.
 */
export function isUnansweredCall(call: CallMessageInfo): boolean {
  if (call.status === 'timeout' || call.status === 'cancelled') return true;
  if (call.status === 'rejected') {
    return call.endReason === 'unavailable' || call.endReason === null;
  }
  if (call.status === 'failed') return call.endReason === 'unavailable';
  return false;
}

/** Sohbetteki arama kartının sonuç etiketi; arama geçmişiyle aynı dili kullanır. */
export function callMessageLabelKey(
  call: CallMessageInfo,
  viewerId: string | null
): TranslationKey {
  if (isUnansweredCall(call)) return 'messages.callMissedText';
  const incoming = call.callerId !== viewerId;
  switch (call.status) {
    case 'ringing':
      return incoming ? 'calls.history.ringingIncoming' : 'calls.history.ringingOutgoing';
    case 'accepted':
      return 'calls.history.ongoing';
    case 'timeout':
      return incoming ? 'calls.history.missed' : 'calls.history.noAnswer';
    case 'rejected':
      return call.endReason === 'insufficient_balance'
        ? 'calls.history.insufficientBalance'
        : 'calls.history.declined';
    case 'cancelled':
      return incoming ? 'calls.history.missed' : 'calls.history.cancelled';
    case 'failed':
      return 'calls.history.failed';
    case 'ended':
      if (call.endReason === 'connection_lost') return 'calls.history.connectionLost';
      if (call.endReason === 'failed') return 'calls.history.failed';
      if (call.endReason === 'blocked') return 'calls.history.blocked';
      if (call.endReason === 'unavailable') return 'calls.history.unavailable';
      return 'calls.history.completed';
    default:
      return 'calls.history.completed';
  }
}

export function giftDisplayName(
  gift: GiftMessageInfo,
  t: (key: TranslationKey) => string
): string {
  const definition = GIFT_BY_ID[gift.giftId];
  return definition ? t(GIFT_NAME_KEYS[definition.id]) : t('messages.previewGift');
}

/**
 * Yanıt şeridinde görünecek satır: silinmişse silindi yazısı, metin varsa
 * metin, yoksa medyanın adı. Metin çok uzun olabilir; şerit tek satıra
 * keser, bu yüzden burada kırpma yapılmaz.
 */
export function quotedSummary(
  message: ChatMessage,
  t: (key: TranslationKey) => string
): string {
  if (message.deletedForAll || message.deletedAt) return t('messages.messageDeleted');
  // Eski istemciler için gövdeye yazılan yedek metin dil değiştirmez; arama
  // kaydının özeti her zaman görüntüleyenin dilinde yazılır.
  if (message.call) return t('messages.callRecord');
  if (message.body) return message.body;
  if (message.gift) return giftDisplayName(message.gift, t);
  return t(kindKey(message.kind));
}

/** Özetlenecek mesajda küçük görsel önizleme çizilebilir mi? */
export function quoteThumb(message: ChatMessage): string | null {
  if (message.deletedForAll || message.deletedAt) return null;
  const image = message.attachments.find((entry) => entry.kind === 'image');
  return image?.url ?? null;
}
