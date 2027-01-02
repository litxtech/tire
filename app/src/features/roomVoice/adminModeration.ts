import { adminRpc } from '@/features/admin/api';
import { parseRoomVoicePayload } from './api';
import type { RoomVoicePayload } from './types';

/**
 * Sesli sohbet içi yönetici moderasyonu istemcisi.
 *
 * Tek sunucu kapısı `admin_room_voice_moderate` RPC'sidir; yetki
 * (`users.manage`), denetim kaydı, susturma/atma/ban kuralları sunucuda
 * uygulanır. Ban işlemi mevcut `admin_ban_user` akışını yeniden kullanır.
 */

export type RoomVoiceAdminAction = 'mute' | 'unmute' | 'kick' | 'ban';

export interface RoomVoiceAdminResult {
  action: RoomVoiceAdminAction;
  user_id: string;
  conversation_id: string;
  kicked_until: string | null;
  ban: unknown;
  payload: RoomVoicePayload;
}

export interface RoomVoiceModerateInput {
  conversationId: string;
  userId: string;
  action: RoomVoiceAdminAction;
  /** Yalnızca `ban` için: null = kalıcı ban. */
  durationHours?: number | null;
  reason?: string | null;
}

export async function moderateRoomVoice({
  conversationId,
  userId,
  action,
  durationHours = null,
  reason = null,
}: RoomVoiceModerateInput): Promise<RoomVoiceAdminResult> {
  const raw = await adminRpc<Record<string, unknown>>('admin_room_voice_moderate', {
    p_conversation_id: conversationId,
    p_user_id: userId,
    p_action: action,
    p_duration_hours: action === 'ban' ? durationHours : null,
    p_reason: reason,
  });
  const body = raw && typeof raw === 'object' ? raw : {};
  return {
    action,
    user_id: typeof body.user_id === 'string' ? body.user_id : userId,
    conversation_id:
      typeof body.conversation_id === 'string' ? body.conversation_id : conversationId,
    kicked_until: typeof body.kicked_until === 'string' ? body.kicked_until : null,
    ban: body.ban ?? null,
    payload: parseRoomVoicePayload(body.payload),
  };
}

export interface RoomVoiceSeatCountResult {
  conversation_id: string;
  seat_count: number;
  previous_seat_count: number;
  /** Koltuk sayısı azaltılırken dinleyiciye alınan kişi sayısı. */
  unseated: number;
  payload: RoomVoicePayload;
}

export interface RoomVoiceSeatCountInput {
  conversationId: string;
  seatCount: number;
}

/** Yönetici: odanın koltuk sayısını değiştirir (1..16). */
export async function setRoomVoiceSeatCount({
  conversationId,
  seatCount,
}: RoomVoiceSeatCountInput): Promise<RoomVoiceSeatCountResult> {
  const raw = await adminRpc<Record<string, unknown>>('admin_room_voice_set_seats', {
    p_conversation_id: conversationId,
    p_seat_count: seatCount,
  });
  const body = raw && typeof raw === 'object' ? raw : {};
  const payload = parseRoomVoicePayload(body.payload);
  const parsedCount =
    typeof body.seat_count === 'number' && Number.isInteger(body.seat_count)
      ? body.seat_count
      : payload.seat_count;
  const parsedPrevious =
    typeof body.previous_seat_count === 'number' && Number.isInteger(body.previous_seat_count)
      ? body.previous_seat_count
      : parsedCount;
  const parsedUnseated =
    typeof body.unseated === 'number' && Number.isInteger(body.unseated) && body.unseated > 0
      ? body.unseated
      : 0;
  return {
    conversation_id:
      typeof body.conversation_id === 'string' ? body.conversation_id : conversationId,
    seat_count: parsedCount,
    previous_seat_count: parsedPrevious,
    unseated: parsedUnseated,
    payload,
  };
}
