import { sendMessage } from '@/features/messages/api';
import { enqueueMessage } from '@/features/messages/queue';
import type { QueuedMessage } from '@/features/messages/types';
import { newClientId } from '@/features/messages/utils';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Bildirim verisinden (conversation_id veya deep_link '/chat/<id>') sohbet kimliğini çıkarır. */
export function conversationIdFromNotification(
  data: Record<string, unknown> | null
): string | null {
  if (!data) return null;
  const direct = typeof data.conversation_id === 'string' ? data.conversation_id.trim() : '';
  if (UUID_RE.test(direct)) return direct;
  const link = typeof data.deep_link === 'string' ? data.deep_link : '';
  const match = /^\/chat\/([^/?#]+)/i.exec(link);
  const fromLink = match?.[1] ? decodeURIComponent(match[1]) : '';
  return UUID_RE.test(fromLink) ? fromLink : null;
}

/**
 * Bildirimden yazılan yanıtı doğrudan gönderir. Ağ/sunucu hatasında mesaj yerel
 * kuyruğa alınır (sohbet açılınca otomatik iletilir) ve hata çağırana bildirilir.
 */
export async function sendNotificationReply(conversationId: string, text: string): Promise<void> {
  const body = text.trim();
  if (!body) return;
  const item: QueuedMessage = {
    conversationId,
    clientId: newClientId(),
    body,
    kind: 'text',
    replyToId: null,
    createdAt: new Date().toISOString(),
    attempts: 0,
  };
  try {
    await sendMessage(item);
  } catch (error) {
    await enqueueMessage(item).catch(() => undefined);
    throw error;
  }
}
