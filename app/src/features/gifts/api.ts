import * as Crypto from 'expo-crypto';
import { trackAction } from '@/features/activity/tracker';
import { parseMessage } from '@/features/messages/api';
import type { ChatMessage } from '@/features/messages/types';
import type { TranslationKey } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import type {
  CallGiftEvent,
  GiftDisplayEvent,
  GiftRarity,
  PostGiftEvent,
  ProfileGiftEvent,
} from './types';

export const GIFT_DATA_TOPIC = 'sigo.gift';

const GIFT_ERROR_KEYS: { needle: string; key: TranslationKey }[] = [
  { needle: 'insufficient_balance', key: 'gifts.error.balance' },
  { needle: 'call_not_active', key: 'gifts.error.callEnded' },
  { needle: 'invalid_gift', key: 'gifts.error.invalid' },
  { needle: 'invalid_quantity', key: 'gifts.error.invalid' },
  { needle: 'invalid_post', key: 'gifts.error.invalid' },
  { needle: 'invalid_recipient', key: 'gifts.error.invalid' },
  { needle: 'forbidden', key: 'gifts.error.invalid' },
  { needle: 'not_authenticated', key: 'errors.sessionRequired' },
  { needle: 'idempotency_conflict', key: 'gifts.error.failed' },
];

export function giftErrorMessage(error: unknown): TranslationKey {
  if (error instanceof DataError) return error.messageKey;
  const message =
    error && typeof error === 'object' && 'message' in error
      ? String((error as { message?: unknown }).message ?? '')
      : error instanceof Error
        ? error.message
        : '';
  const lower = message.toLowerCase();
  if (/network request failed|failed to fetch|networkerror/.test(lower)) {
    return 'errors.network';
  }
  const match = GIFT_ERROR_KEYS.find(({ needle }) => lower.includes(needle));
  return match?.key ?? 'gifts.error.failed';
}

function toGiftError(error: unknown): DataError {
  if (error instanceof DataError) return error;
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : undefined;
  return new DataError(giftErrorMessage(error), code, error);
}

interface GiftEventRow {
  v?: unknown;
  event_id?: unknown;
  gift_id?: unknown;
  gift_asset_key?: unknown;
  gift_name_tr?: unknown;
  gift_name_en?: unknown;
  sender_id?: unknown;
  sender_display_name?: unknown;
  recipient_id?: unknown;
  recipient_display_name?: unknown;
  call_id?: unknown;
  room_id?: unknown;
  post_id?: unknown;
  quantity?: unknown;
  unit_price?: unknown;
  total_coins?: unknown;
  rarity?: unknown;
  duration_ms?: unknown;
  created_at?: unknown;
  server_sequence?: unknown;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asRarity(value: unknown): GiftRarity {
  return value === 'mini' || value === 'premium' || value === 'legendary' ? value : 'premium';
}

function mapDisplayEvent(row: unknown): (GiftDisplayEvent & { giftAssetKey: string }) | null {
  if (!row || typeof row !== 'object') return null;
  const raw = row as GiftEventRow;
  const eventId = asString(raw.event_id);
  const giftId = asString(raw.gift_id);
  const senderId = asString(raw.sender_id);
  const recipientId = asString(raw.recipient_id);
  const serverSequence = asNumber(raw.server_sequence);
  const durationMs = asNumber(raw.duration_ms);
  const quantity = asNumber(raw.quantity, 1);

  if (!eventId || !giftId || !senderId || !recipientId) return null;
  if (serverSequence < 1 || durationMs < 500 || quantity < 1) return null;

  return {
    eventId,
    giftId,
    giftAssetKey: asString(raw.gift_asset_key, `sigo_gift_${giftId}`),
    giftNameTr: asString(raw.gift_name_tr),
    giftNameEn: asString(raw.gift_name_en),
    senderId,
    senderDisplayName: asString(raw.sender_display_name, 'SIGO'),
    recipientId,
    recipientDisplayName: asString(raw.recipient_display_name, 'SIGO'),
    quantity,
    unitPrice: asNumber(raw.unit_price),
    totalCoins: asNumber(raw.total_coins),
    rarity: asRarity(raw.rarity),
    durationMs,
    createdAt: asString(raw.created_at),
    serverSequence,
  };
}

export function mapGiftEvent(row: unknown): CallGiftEvent | null {
  const base = mapDisplayEvent(row);
  if (!base) return null;
  const raw = row as GiftEventRow;
  const callId = asString(raw.call_id);
  if (!callId) return null;
  return { ...base, callId, roomId: asString(raw.room_id) };
}

export function mapPostGiftEvent(row: unknown): PostGiftEvent | null {
  const base = mapDisplayEvent(row);
  if (!base) return null;
  const raw = row as GiftEventRow;
  const postId = asString(raw.post_id);
  if (!postId) return null;
  return { ...base, postId };
}

export function mapProfileGiftEvent(row: unknown): ProfileGiftEvent | null {
  const base = mapDisplayEvent(row);
  if (!base) return null;
  const raw = row as GiftEventRow;
  if (asString(raw.post_id) || asString(raw.call_id)) return null;
  return { ...base };
}

/**
 * Data Channel gövdesi sunucu şemasıyla (snake_case) yayınlanır; alıcı aynı
 * `mapGiftEvent` çözücüsünü kullanır. İstemci tipi yalnızca yerel kolaylıktır.
 */
export function giftEventToWire(event: CallGiftEvent) {
  return {
    v: 1,
    event_id: event.eventId,
    gift_id: event.giftId,
    gift_asset_key: event.giftAssetKey,
    gift_name_tr: event.giftNameTr,
    gift_name_en: event.giftNameEn,
    sender_id: event.senderId,
    sender_display_name: event.senderDisplayName,
    recipient_id: event.recipientId,
    recipient_display_name: event.recipientDisplayName,
    call_id: event.callId,
    room_id: event.roomId,
    quantity: event.quantity,
    unit_price: event.unitPrice,
    total_coins: event.totalCoins,
    rarity: event.rarity,
    duration_ms: event.durationMs,
    created_at: event.createdAt,
    server_sequence: event.serverSequence,
  };
}

/**
 * Tek hediye gönderir. Fiyat, alıcı ve bakiye sunucuda doğrulanır; yanıt
 * doğrulanmış olay gövdesidir. Ağ hatasında aynı anahtarla yeniden denenirse
 * ikinci kez coin düşmez.
 */
export async function sendCallGift(
  callId: string,
  giftId: string,
  quantity: number,
  idempotencyKey: string = Crypto.randomUUID()
): Promise<CallGiftEvent> {
  const { data, error } = await supabase.rpc('send_call_gift', {
    p_call_id: callId,
    p_gift_id: giftId,
    p_quantity: quantity,
    p_idempotency_key: idempotencyKey,
  });
  if (error) throw toGiftError(error);
  const event = mapGiftEvent(data);
  if (!event) throw new DataError('gifts.error.failed');
  trackAction('gift_sent', { surface: 'call', quantity });
  return event;
}

/** Data Channel paketi veya yeniden bağlanma sonrası doğrulama okuması. */
export async function fetchCallGiftEvents(
  callId: string,
  afterSequence = 0,
  limit = 20
): Promise<CallGiftEvent[]> {
  const { data, error } = await supabase.rpc('get_call_gift_events', {
    p_call_id: callId,
    p_after_sequence: afterSequence,
    p_limit: limit,
  });
  if (error) throw toGiftError(error);
  const rows = Array.isArray(data) ? data : [];
  return rows
    .map((row) => mapGiftEvent(row))
    .filter((event): event is CallGiftEvent => event !== null);
}

/**
 * Aynı idempotency anahtarıyla bir kez yeniden dener. İlk istek sunucuda
 * tamamlanıp yanıtı kaybolduysa ikinci çağrı yeni coin düşmeden aynı olayı
 * döndürür; hiç tamamlanmadıysa gönderim gerçekleşir.
 */
export async function sendCallGiftWithRetry(
  callId: string,
  giftId: string,
  quantity: number
): Promise<CallGiftEvent> {
  const idempotencyKey = Crypto.randomUUID();
  try {
    return await sendCallGift(callId, giftId, quantity, idempotencyKey);
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 650));
    return sendCallGift(callId, giftId, quantity, idempotencyKey);
  }
}

/**
 * Gönderi sahibine hediye gönderir. Fiyat, alıcı ve bakiye sunucuda doğrulanır;
 * yanıt doğrulanmış makbuzdur. Gönderi silinmiş/engellenmişse sunucu reddeder.
 */
export async function sendPostGift(
  postId: string,
  giftId: string,
  quantity: number,
  idempotencyKey: string = Crypto.randomUUID()
): Promise<PostGiftEvent> {
  const { data, error } = await supabase.rpc('send_post_gift', {
    p_post_id: postId,
    p_gift_id: giftId,
    p_quantity: quantity,
    p_idempotency_key: idempotencyKey,
  });
  if (error) throw toGiftError(error);
  const event = mapPostGiftEvent(data);
  if (!event) throw new DataError('gifts.error.failed');
  trackAction('gift_sent', { surface: 'post', quantity });
  return event;
}

/** Ağ hatasında aynı anahtarla tekrar dener; ikinci kez coin düşmez. */
export async function sendPostGiftWithRetry(
  postId: string,
  giftId: string,
  quantity: number
): Promise<PostGiftEvent> {
  const idempotencyKey = Crypto.randomUUID();
  try {
    return await sendPostGift(postId, giftId, quantity, idempotencyKey);
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 650));
    return sendPostGift(postId, giftId, quantity, idempotencyKey);
  }
}

/**
 * Profil sahibine doğrudan hediye gönderir. Alıcı, engel durumu, fiyat ve
 * bakiye sunucuda doğrulanır; yanıt doğrulanmış makbuzdur.
 */
export async function sendProfileGift(
  recipientId: string,
  giftId: string,
  quantity: number,
  idempotencyKey: string = Crypto.randomUUID()
): Promise<ProfileGiftEvent> {
  const { data, error } = await supabase.rpc('send_profile_gift', {
    p_recipient_id: recipientId,
    p_gift_id: giftId,
    p_quantity: quantity,
    p_idempotency_key: idempotencyKey,
  });
  if (error) throw toGiftError(error);
  const event = mapProfileGiftEvent(data);
  if (!event) throw new DataError('gifts.error.failed');
  trackAction('gift_sent', { surface: 'profile', quantity });
  return event;
}

/** Ağ hatasında aynı anahtarla tekrar dener; ikinci kez coin düşmez. */
export async function sendProfileGiftWithRetry(
  recipientId: string,
  giftId: string,
  quantity: number
): Promise<ProfileGiftEvent> {
  const idempotencyKey = Crypto.randomUUID();
  try {
    return await sendProfileGift(recipientId, giftId, quantity, idempotencyKey);
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 650));
    return sendProfileGift(recipientId, giftId, quantity, idempotencyKey);
  }
}

/**
 * Sohbete hediye gönderir. Sunucu para hareketini profil hediyesi yoluyla
 * yapar, ayrıca sohbet akışına düşen hediye balonunu döndürür; ikisi tek
 * işlemdedir. Balon, mesajın kendi kimliğiyle akışa girer (retry'da çift
 * balon olmaz).
 */
export async function sendChatGift(
  conversationId: string,
  giftId: string,
  quantity: number,
  idempotencyKey: string = Crypto.randomUUID()
): Promise<{ event: ProfileGiftEvent; message: ChatMessage | null }> {
  const { data, error } = await supabase.rpc('send_chat_gift', {
    p_conversation_id: conversationId,
    p_gift_id: giftId,
    p_quantity: quantity,
    p_idempotency_key: idempotencyKey,
  });
  if (error) throw toGiftError(error);
  const row = (data ?? null) as { event?: unknown; message?: unknown } | null;
  const event = mapProfileGiftEvent(row?.event);
  if (!event) throw new DataError('gifts.error.failed');
  const raw = row?.message;
  const message =
    raw && typeof raw === 'object'
      ? parseMessage(raw as Parameters<typeof parseMessage>[0])
      : null;
  trackAction('gift_sent', { surface: 'chat', quantity });
  return { event, message };
}

/** Ağ hatasında aynı anahtarla tekrar dener; ikinci kez coin düşmez. */
export async function sendChatGiftWithRetry(
  conversationId: string,
  giftId: string,
  quantity: number
): Promise<{ event: ProfileGiftEvent; message: ChatMessage | null }> {
  const idempotencyKey = Crypto.randomUUID();
  try {
    return await sendChatGift(conversationId, giftId, quantity, idempotencyKey);
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 650));
    return sendChatGift(conversationId, giftId, quantity, idempotencyKey);
  }
}
