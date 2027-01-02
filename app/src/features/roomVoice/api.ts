import { parseAvatarCharacter } from '@/features/avatarBuilder/catalog';
import { mediaApiFetch } from '@/services/apiClient';
import { DataError, toDataError } from '@/services/dataErrors';
import { ApiError } from '@/services/errors';
import { supabase } from '@/services/supabase';
import type { TranslationKey } from '@/i18n';
import {
  ROOM_VOICE_MAX_SEAT_COUNT,
  ROOM_VOICE_MIN_SEAT_COUNT,
  type RoomVoiceParticipant,
  type RoomVoicePayload,
  type RoomVoiceToken,
  type RoomVoiceViewer,
} from './types';

/**
 * Grup sesli sohbeti istemcisi.
 *
 * Okuma/yazma `room_voice_*` RPC'lerinden geçer (yetki sunucuda denetlenir);
 * LiveKit token'ı yalnız Worker'dan `POST /rooms/voice-token` ile alınır.
 * Özellik canlıya alınmadan önce (migration uygulanmamışken) RPC'ler
 * "function not found" dönebilir — çağıranlar bunu `roomVoice.errorUnavailable`
 * olarak görür ve şerit sessizce gizlenir.
 */

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isRoomVoiceConversationId(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

function parseParticipant(raw: unknown): RoomVoiceParticipant | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  if (typeof row.user_id !== 'string') return null;
  return {
    user_id: row.user_id,
    username: typeof row.username === 'string' ? row.username : null,
    first_name: typeof row.first_name === 'string' ? row.first_name : null,
    last_name: typeof row.last_name === 'string' ? row.last_name : null,
    avatar_url: typeof row.avatar_url === 'string' ? row.avatar_url : null,
    avatar_character: parseAvatarCharacter(row.avatar_character),
    muted: row.muted === true,
    muted_by_admin: row.muted_by_admin === true,
    is_sample: row.is_sample === true,
    is_me: row.is_me === true,
    joined_at: typeof row.joined_at === 'string' ? row.joined_at : new Date().toISOString(),
    speaking: row.speaking === true,
    on_floor: row.on_floor === true,
    seat_index:
      typeof row.seat_index === 'number' &&
      Number.isInteger(row.seat_index) &&
      row.seat_index >= 0 &&
      row.seat_index < ROOM_VOICE_MAX_SEAT_COUNT
        ? row.seat_index
        : null,
    queued_at: typeof row.queued_at === 'string' ? row.queued_at : null,
  };
}

function parseViewer(raw: unknown): RoomVoiceViewer | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  if (typeof row.user_id !== 'string') return null;
  return {
    user_id: row.user_id,
    username: typeof row.username === 'string' ? row.username : null,
    first_name: typeof row.first_name === 'string' ? row.first_name : null,
    last_name: typeof row.last_name === 'string' ? row.last_name : null,
    avatar_url: typeof row.avatar_url === 'string' ? row.avatar_url : null,
    avatar_character: parseAvatarCharacter(row.avatar_character),
  };
}

/** Eski sunucu yanıtlarında `seat_count` yoktur; o sürümde 8 koltuk vardı. */
const LEGACY_SEAT_COUNT = 8;

function parseSeatCount(raw: unknown): number {
  if (
    typeof raw === 'number' &&
    Number.isInteger(raw) &&
    raw >= ROOM_VOICE_MIN_SEAT_COUNT &&
    raw <= ROOM_VOICE_MAX_SEAT_COUNT
  ) {
    return raw;
  }
  return LEGACY_SEAT_COUNT;
}

export function parseRoomVoicePayload(raw: unknown): RoomVoicePayload {
  const body = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const list = Array.isArray(body.participants) ? body.participants : [];
  const participants: RoomVoiceParticipant[] = [];
  for (const item of list) {
    const parsed = parseParticipant(item);
    if (parsed) participants.push(parsed);
  }
  return {
    conversation_id: typeof body.conversation_id === 'string' ? body.conversation_id : '',
    seat_count: parseSeatCount(body.seat_count),
    participants,
    viewer: parseViewer(body.viewer),
  };
}

/** RPC/Supabase hata mesajını kullanıcıya gösterilebilir anahtara çevirir. */
function rpcFailure(error: unknown, fallback: TranslationKey): DataError {
  if (error instanceof DataError) return error;
  const raw = error as { message?: string; code?: string; status?: number } | null | undefined;
  const message = (raw?.message ?? (error instanceof Error ? error.message : '')).toLowerCase();
  if (message.includes('room_full')) return new DataError('roomVoice.errorFull', raw?.code, error);
  if (message.includes('seat_taken') || message.includes('invalid_seat')) {
    return new DataError('roomVoice.errorSeatTaken', raw?.code, error);
  }
  if (message.includes('not_seated')) return new DataError('roomVoice.errorJoin', raw?.code, error);
  if (message.includes('room_kicked')) return new DataError('roomVoice.errorKicked', raw?.code, error);
  if (message.includes('room_muted')) {
    return new DataError('roomVoice.errorMutedByAdmin', raw?.code, error);
  }
  if (message.includes('not_a_member')) return new DataError('roomVoice.errorNotMember', raw?.code, error);
  if (message.includes('not_authenticated')) return new DataError('errors.sessionRequired', raw?.code, error);
  if (
    raw?.code === 'PGRST202' ||
    raw?.status === 404 ||
    /could not find the function|does not exist|schema cache/.test(message)
  ) {
    return new DataError('roomVoice.errorUnavailable', raw?.code, error);
  }
  return toDataError(error, fallback);
}

type VoiceRpcName =
  | 'room_voice_list'
  | 'room_voice_join'
  | 'room_voice_heartbeat'
  | 'room_voice_leave'
  | 'room_voice_request_floor'
  | 'room_voice_release_floor'
  | 'room_voice_take_seat'
  | 'room_voice_leave_seat'
  | 'room_voice_set_muted';

async function callVoiceRpc(
  fn: VoiceRpcName,
  args: Record<string, unknown>,
  fallback: TranslationKey
): Promise<RoomVoicePayload> {
  try {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) throw error;
    return parseRoomVoicePayload(data);
  } catch (error) {
    throw rpcFailure(error, fallback);
  }
}

/** Şeridin okuması: bayat katılımcıları temizler, güncel listeyi döner. */
export function fetchRoomVoiceList(conversationId: string): Promise<RoomVoicePayload> {
  return callVoiceRpc('room_voice_list', { p_conversation_id: conversationId }, 'roomVoice.errorUnavailable');
}

/** Katıl: grupta olan herkes çağırabilir; satırı açar/tazeler. */
export function joinRoomVoice(conversationId: string, muted = false): Promise<RoomVoicePayload> {
  return callVoiceRpc(
    'room_voice_join',
    { p_conversation_id: conversationId, p_muted: muted },
    'roomVoice.errorJoin'
  );
}

/**
 * Kalp atışı: 20 sn'de bir çağrılır; susturma durumunu da yazar.
 * Dönen gövde istemcide kullanılmaz; tam katılımcı listesini ayrıştırmadan
 * yalnızca hatayı iletiriz (gereksiz JSON işleme/ısınma önlenir).
 */
export async function heartbeatRoomVoice(conversationId: string, muted: boolean): Promise<void> {
  try {
    const { error } = await supabase.rpc('room_voice_heartbeat', {
      p_conversation_id: conversationId,
      p_muted: muted,
    });
    if (error) throw error;
  } catch (error) {
    throw rpcFailure(error, 'roomVoice.errorJoin');
  }
}

/** Ayrıl: yalnız çağıranın satırını siler. */
export function leaveRoomVoice(conversationId: string): Promise<RoomVoicePayload> {
  return callVoiceRpc('room_voice_leave', { p_conversation_id: conversationId }, 'roomVoice.errorJoin');
}

/**
 * Dinleyerek söz iste: odanın güncel koltuklarından boş olan ilkine oturtur,
 * hepsi doluysa FIFO sıraya ekler. Bas-konuş (şerit) ve eski istemcilerle
 * uyumludur.
 */
export function requestRoomVoiceFloor(conversationId: string): Promise<RoomVoicePayload> {
  return callVoiceRpc(
    'room_voice_request_floor',
    { p_conversation_id: conversationId },
    'roomVoice.errorJoin'
  );
}

/** Sözü bırak veya sıradan çık: koltuk boşalınca sıradaki ilk kişi oturtulur. */
export function releaseRoomVoiceFloor(conversationId: string): Promise<RoomVoicePayload> {
  return callVoiceRpc(
    'room_voice_release_floor',
    { p_conversation_id: conversationId },
    'roomVoice.errorJoin'
  );
}

/** Boş bir koltuğa otur (mikrofon açık): koltuk başkasındaysa `seat_taken`. */
export function takeRoomVoiceSeat(
  conversationId: string,
  seatIndex: number
): Promise<RoomVoicePayload> {
  return callVoiceRpc(
    'room_voice_take_seat',
    { p_conversation_id: conversationId, p_seat: seatIndex },
    'roomVoice.errorJoin'
  );
}

/** Oturduğun koltuktan kalk: mikrofon kapanır, koltuk boşalır. */
export function leaveRoomVoiceSeat(conversationId: string): Promise<RoomVoicePayload> {
  return callVoiceRpc(
    'room_voice_leave_seat',
    { p_conversation_id: conversationId },
    'roomVoice.errorJoin'
  );
}

/** Koltuktaki mikrofonu aç/kapat; koltuk korunur. */
export function setRoomVoiceMuted(
  conversationId: string,
  muted: boolean
): Promise<RoomVoicePayload> {
  return callVoiceRpc(
    'room_voice_set_muted',
    { p_conversation_id: conversationId, p_muted: muted },
    'roomVoice.errorJoin'
  );
}

/** Sözcünün konuşma bayrağı: yalnız söz sahibiyken sunucuya yazılır. */
export async function setRoomVoiceSpeaking(
  conversationId: string,
  speaking: boolean
): Promise<boolean> {
  const { data, error } = await supabase.rpc('room_voice_set_speaking', {
    p_conversation_id: conversationId,
    p_speaking: speaking,
  });
  if (error) throw rpcFailure(error, 'roomVoice.errorJoin');
  return data === true;
}

function tokenFailure(error: unknown): DataError {
  if (error instanceof DataError) return error;
  if (error instanceof ApiError) {
    const code = error.message.toLowerCase();
    if (code === 'not_a_member') return new DataError('roomVoice.errorNotMember', code, error);
    if (code === 'room_full') return new DataError('roomVoice.errorFull', code, error);
    if (code === 'rate_limited') return new DataError('errors.network', code, error);
    if (code === 'room_voice_not_configured' || error.status === 503 || error.status === 502) {
      return new DataError('roomVoice.errorUnavailable', code, error);
    }
    if (error.status === 401) return new DataError('errors.sessionRequired', code, error);
    return new DataError('roomVoice.errorConnect', code, error);
  }
  return toDataError(error, 'roomVoice.errorConnect');
}

/** Worker'dan LiveKit token'ı: oda üyeliği sunucuda (`room_voice_can_join`) doğrulanır. */
export async function fetchRoomVoiceToken(conversationId: string): Promise<RoomVoiceToken> {
  try {
    const data = await mediaApiFetch<Partial<RoomVoiceToken>>('/rooms/voice-token', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ conversationId }),
      timeoutMs: 15_000,
    });
    if (
      typeof data?.token !== 'string' ||
      typeof data?.url !== 'string' ||
      typeof data?.identity !== 'string' ||
      typeof data?.room !== 'string'
    ) {
      throw new DataError('roomVoice.errorConnect');
    }
    return { token: data.token, url: data.url, identity: data.identity, room: data.room };
  } catch (error) {
    throw tokenFailure(error);
  }
}

let globalRoomId: string | null = null;
let globalRoomIdInFlight: Promise<string | null> | null = null;

/**
 * Genel Sesli Sohbet odasının kimliğini sunucudan çözer.
 *
 * Oda gizli bir sistem odasıdır (`settings.system_room = 'global_voice'`);
 * istemcide sabit UUID tutulmaz. Sonuç önbelleğe alınır, eşzamanlı çağrılar
 * tek isteği paylaşır. Sunucu RPC'si yoksa (migration henüz uygulanmamışsa)
 * veya oda yoksa `null` döner; ağ hatası fırlatılır.
 */
export function fetchGlobalVoiceRoomId(): Promise<string | null> {
  if (globalRoomId) return Promise.resolve(globalRoomId);
  if (globalRoomIdInFlight) return globalRoomIdInFlight;
  globalRoomIdInFlight = (async () => {
    try {
      const { data, error } = await supabase.rpc('room_voice_global_id');
      if (error) throw error;
      if (typeof data === 'string' && isRoomVoiceConversationId(data)) {
        globalRoomId = data;
        return data;
      }
      return null;
    } catch (error) {
      const failure = rpcFailure(error, 'roomVoice.errorUnavailable');
      if (
        failure.messageKey === 'roomVoice.errorUnavailable' ||
        failure.messageKey === 'errors.sessionRequired'
      ) {
        return null;
      }
      throw failure;
    } finally {
      globalRoomIdInFlight = null;
    }
  })();
  return globalRoomIdInFlight;
}

export function roomVoiceErrorKey(error: unknown): TranslationKey {
  if (error instanceof DataError) return error.messageKey;
  return 'roomVoice.errorConnect';
}
