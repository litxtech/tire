import { sendMessage } from '@/features/messages/api';
import { enqueueMessage, removeQueuedMessage } from '@/features/messages/queue';
import { newClientId } from '@/features/messages/utils';
import type { QueuedMessage } from '@/features/messages/types';
import type { Story, StoryMedia } from './types';

/**
 * Hikâye yanıtının sohbete düşen köprüsü.
 *
 * Sunucu tarafındaki `story_reply` RPC'si yanıt satırını, bildirimi ve sohbet
 * kimliğini çözer; mesajın kendisi ise uygulamadaki normal sohbet gönderim
 * hattıyla yazılır. Böylece sohbet şemasına hiçbir şey eklenmez: hikâye medyası
 * zaten herkese açık R2 adresinde durur, mesajsadece o adresi taşır (yeniden
 * yükleme yok).
 *
 * Sohbet balonundaki "çerçevesiz, şeffaf, dikdörtgen önizleme" davranışı
 * mesaj türünün zaten doğal gösterimidir: fotoğraf/video ekleri balon zemini
 * olmadan, kenarlıksız çizilir. Hikâye bağlantısı ise adres üzerindeki
 * `story`/`media` sorgu parametreleriyle taşınır; karşılıklı iki tarafta da
 * okunabildiği için ayrıca bir sütuna gerek kalmaz.
 */

/** Worker hikâye medyasını bu yoldan servis eder (cloudflare/src/index.ts). */
const STORY_MEDIA_PATH = '/media/stories/';

const STORY_ID_PATTERN = /[?&]story=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

export interface StoryAttachmentMarker {
  storyId: string;
}

/** Medya adresine hikâye kimliğini işler; işaretlenemezse adres aynen döner. */
export function storyAttachmentUrl(media: StoryMedia, storyId: string): string {
  const url = media.url ?? '';
  if (!url.includes(STORY_MEDIA_PATH) || url.includes('story=')) return url;
  return `${url}${url.includes('?') ? '&' : '?'}story=${encodeURIComponent(storyId)}`;
}

/** Ek adresi bir hikâye medya kopyası mı? Balondaki rozet bundan anlaşılır. */
export function storyMarkerFromUrl(url: string | null | undefined): StoryAttachmentMarker | null {
  if (!url || !url.includes(STORY_MEDIA_PATH)) return null;
  const match = STORY_ID_PATTERN.exec(url);
  return match ? { storyId: match[1] } : null;
}

/**
 * Yanıt metnini ve hikâye medyasını tek mesaj olarak sohbete yazar.
 * Dönüş değeri yalnızca "gönderildi mi" bilgisidir: hikâye yanıtı sunucuda
 * zaten kayıtlıdır, sohbet ayağı tutmazsa yanıt kaybolmaz ve kuyrukta bekler.
 */
export async function sendStoryReplyMessage(input: {
  conversationId: string;
  story: Story;
  media: StoryMedia;
  body: string;
}): Promise<boolean> {
  const { conversationId, story, media, body } = input;
  if (!conversationId || !media.url) return false;

  const kind = media.kind === 'video' ? 'video' : 'image';
  const url = storyAttachmentUrl(media, story.id);
  const clientId = newClientId();
  const item: QueuedMessage = {
    conversationId,
    clientId,
    body: body.trim() ? body.trim().slice(0, 1000) : null,
    kind,
    replyToId: null,
    attachments: [
      {
        kind,
        url,
        contentType: media.kind === 'video' ? 'video/mp4' : 'image/jpeg',
        durationMs: media.durationMs ?? undefined,
        width: media.width ?? undefined,
        height: media.height ?? undefined,
      },
    ],
    createdAt: new Date().toISOString(),
    attempts: 0,
  };

  await enqueueMessage(item).catch(() => undefined);
  try {
    await sendMessage(item);
    await removeQueuedMessage(conversationId, clientId);
    return true;
  } catch {
    // Kuyrukta kaldı; sohbet açıldığında flushQueue tekrar dener.
    return false;
  }
}
