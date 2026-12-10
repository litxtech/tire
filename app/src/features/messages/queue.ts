import AsyncStorage from '@react-native-async-storage/async-storage';
import type { QueuedMessage } from './types';

const QUEUE_KEY = 'six7.messageQueue.v1';

let cache: QueuedMessage[] | null = null;
let flushing: Promise<FlushResult> | null = null;

export interface FlushResult {
  sent: QueuedMessage[];
  failed: { item: QueuedMessage; error: unknown }[];
}

async function readQueue(): Promise<QueuedMessage[]> {
  if (cache) return cache;
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    const parsed = raw ? (JSON.parse(raw) as QueuedMessage[]) : [];
    cache = Array.isArray(parsed) ? parsed : [];
  } catch {
    cache = [];
  }
  return cache;
}

async function writeQueue(items: QueuedMessage[]): Promise<void> {
  cache = items;
  try {
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(items));
  } catch {
    // Depolama yazılamasa bile oturum içi kuyruk bellekte kalır.
  }
}

export async function enqueueMessage(item: QueuedMessage): Promise<void> {
  const items = await readQueue();
  if (items.some((row) => row.clientId === item.clientId)) return;
  await writeQueue([...items, item]);
}

export async function removeQueuedMessage(conversationId: string, clientId: string): Promise<void> {
  const items = await readQueue();
  await writeQueue(
    items.filter((row) => !(row.conversationId === conversationId && row.clientId === clientId))
  );
}

export async function queuedForConversation(conversationId: string): Promise<QueuedMessage[]> {
  const items = await readQueue();
  return items.filter((row) => row.conversationId === conversationId);
}

export async function queuedCount(): Promise<number> {
  return (await readQueue()).length;
}

/**
 * Bekleyen mesajları sırayla gönderir. Sunucu `client_id` ile idempotent olduğu
 * için çift gönderim riski yoktur. Başarısızlar kuyrukta kalır.
 */
export function flushQueue(sender: (item: QueuedMessage) => Promise<unknown>): Promise<FlushResult> {
  if (flushing) return flushing;

  flushing = (async () => {
    const result: FlushResult = { sent: [], failed: [] };
    const snapshot = await readQueue();

    for (const item of snapshot) {
      try {
        await sender(item);
        await removeQueuedMessage(item.conversationId, item.clientId);
        result.sent.push(item);
      } catch (error) {
        result.failed.push({ item, error });
      }
    }

    flushing = null;
    return result;
  })();

  return flushing;
}
