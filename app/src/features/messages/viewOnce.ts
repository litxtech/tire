import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { getThumbnailAsync } from 'expo-video-thumbnails';
import type { ChatMessage } from './types';

/** Bulanık önizlemenin en uzun kenarı: içerik seçilemeyecek kadar küçük. */
const PREVIEW_MAX_SIDE = 24;
const PREVIEW_QUALITY = 0.35;
/** Sunucudaki doğrulama sınırıyla aynı (23..4096 karakter). */
const MAX_PREVIEW_DATA_LENGTH = 3800;

async function encodePreview(uri: string): Promise<string | null> {
  const context = ImageManipulator.manipulate(uri, {
    maxWidth: PREVIEW_MAX_SIDE,
    maxHeight: PREVIEW_MAX_SIDE,
  });
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({
    base64: true,
    compress: PREVIEW_QUALITY,
    format: SaveFormat.JPEG,
  });
  if (!saved.base64) return null;
  const data = `data:image/jpeg;base64,${saved.base64}`;
  return data.length <= MAX_PREVIEW_DATA_LENGTH ? data : null;
}

/**
 * Tek kullanımlık fotoğraf/video için bulanık kart önizlemesi üretir.
 * Görüntü 24 px JPEG'e indirilir; sunucu bu küçük veriyi URL'siz olarak
 * karşı tarafa taşır. Üretilemezse `null` döner ve kart simgeli taslağa düşer.
 */
export async function createViewOncePreview(
  kind: 'image' | 'video',
  uri: string
): Promise<string | null> {
  try {
    let source = uri;
    if (kind === 'video') {
      const thumb = await getThumbnailAsync(uri, { time: 300, quality: 0.4 });
      source = thumb.uri;
    }
    return await encodePreview(source);
  } catch {
    return null;
  }
}

/**
 * Tüketilen tek kullanımlık eki yerel listeden düşürür. Mesajda başka ek
 * veya metin kalmadıysa mesajın kendisi de kaldırılır; böylece alıcı
 * görüntüleyiciyi kapatınca balon her iki tarafta da anında kaybolur.
 */
export function removeViewOnceAttachment(
  messages: ChatMessage[],
  messageId: string,
  attachmentId: string
): ChatMessage[] {
  return messages.flatMap((message) => {
    if (message.id !== messageId) return [message];
    const previousCount = message.attachments.length;
    const attachments = message.attachments.filter(
      (attachment) => attachment.id !== attachmentId
    );
    if (attachments.length === previousCount) return [message];
    const hasBody = Boolean(message.body && message.body.trim().length > 0);
    if (attachments.length === 0 && !hasBody) return [];
    return [
      {
        ...message,
        attachments,
        kind: attachments.length === 0 ? 'text' : message.kind,
      },
    ];
  });
}
