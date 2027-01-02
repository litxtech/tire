import type { OutgoingAttachment } from '@/features/messages/types';
import { stickerSnapshotOf, type Sticker } from './types';

/**
 * Seçilen çıkartmayı mesaj ekinin çıkış biçimine çevirir. `stickerId` sunucu
 * RPC'sine (`send_sticker_message`) gider; `sticker` özeti ise iyimser balonun
 * ilk kareden itibaren çıkartma olarak çizilmesini sağlar. Görsel URL'si
 * sunucuda zaten bir kez yüklenmiş dosyadır, yeniden yüklenmez.
 */
export function stickerOutgoingAttachment(sticker: Sticker): OutgoingAttachment {
  const ext =
    sticker.contentType === 'image/png'
      ? 'png'
      : sticker.contentType === 'image/webp'
        ? 'webp'
        : 'jpg';
  return {
    kind: 'image',
    url: sticker.url,
    storageKey: sticker.storageKey,
    fileName: `caps.${ext}`,
    contentType: sticker.contentType,
    sizeBytes: sticker.sizeBytes,
    width: sticker.width,
    height: sticker.height,
    stickerId: sticker.id,
    sticker: stickerSnapshotOf(sticker),
  };
}
