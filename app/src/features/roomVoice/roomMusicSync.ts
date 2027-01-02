import { ConnectionState, RoomEvent, type Room, type RemoteParticipant } from 'livekit-client';
import { bytesToUtf8, utf8ToBytes } from '@/features/gifts/encoding';
import type { RoomMusicState } from './musicApi';

/**
 * Sesli odadaki grup müziği sinyali: lider/moderatör bir değişiklik yaptığında
 * LiveKit veri kanalıyla ("sigo.roommusic") odadaki diğer cihazlara hem
 * "durum değişti" haberi hem de güncel durumun küçük özeti gönderilir. Böylece
 * alıcı cihaz önce Worker'a gidip beklemek zorunda kalmadan şarkıyı hemen
 * başlatabilir (gecikme yalnızca bir ağ turuna değil, doğrudan veri kanalına
 * bağlıdır); Worker'daki kalıcı durum yine asıl kaynaktır ve periyodik yoklama
 * farkları düzeltir. Aynı cihazdaki birden çok ekran (sohbet + salon) yerel bir
 * olay veri yoluyla haberleşir.
 */
export const ROOM_MUSIC_TOPIC = 'sigo.roommusic';

interface RoomMusicWire {
  type: 'room_music';
  conversation_id: string;
  revision?: number;
  at?: number;
  state?: RoomMusicState;
}

type SignalListener = (snapshot?: RoomMusicState) => void;

const localListeners = new Map<string, Set<SignalListener>>();
const registeredRooms = new Map<string, Set<Room>>();

function isRoomMusicState(value: unknown, conversationId: string): value is RoomMusicState {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return (
    row.conversation_id === conversationId &&
    typeof row.revision === 'number' &&
    Number.isFinite(row.revision) &&
    typeof row.server_now === 'number' &&
    Number.isFinite(row.server_now) &&
    (row.video_id === null || typeof row.video_id === 'string')
  );
}

function emitLocal(conversationId: string, snapshot?: RoomMusicState): void {
  const listeners = localListeners.get(conversationId);
  if (!listeners) return;
  for (const listener of [...listeners]) {
    try {
      listener(snapshot);
    } catch {
      // Dinleyici hatası diğer ekranları etkilemesin.
    }
  }
}

/** Aynı cihazdaki grup müziği kancalarına yerel sinyal aboneliği. */
export function subscribeRoomMusicLocal(
  conversationId: string,
  listener: SignalListener
): () => void {
  let set = localListeners.get(conversationId);
  if (!set) {
    set = new Set();
    localListeners.set(conversationId, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
    if (set && set.size === 0) localListeners.delete(conversationId);
  };
}

/** Odada açık LiveKit bağlantısını sinyal yayını için kaydeder. */
export function registerRoomMusicRoom(conversationId: string, room: Room): () => void {
  let set = registeredRooms.get(conversationId);
  if (!set) {
    set = new Set();
    registeredRooms.set(conversationId, set);
  }
  set.add(room);
  return () => {
    set?.delete(room);
    if (set && set.size === 0) registeredRooms.delete(conversationId);
  };
}

/** LiveKit veri kanalındaki grup müziği sinyallerini dinler. */
export function listenRoomMusicData(
  conversationId: string,
  room: Room,
  onSignal: SignalListener
): () => void {
  const onData = (
    payload: Uint8Array,
    participant?: RemoteParticipant,
    _kind?: unknown,
    topic?: string
  ) => {
    if (topic && topic !== ROOM_MUSIC_TOPIC) return;
    if (participant && participant.identity === room.localParticipant?.identity) return;
    try {
      const parsed = JSON.parse(bytesToUtf8(payload)) as Partial<RoomMusicWire> | null;
      if (
        !parsed ||
        parsed.type !== 'room_music' ||
        parsed.conversation_id !== conversationId
      ) {
        return;
      }
      const snapshot = isRoomMusicState(parsed.state, conversationId)
        ? parsed.state
        : undefined;
      onSignal(snapshot);
    } catch {
      // Bozuk veya başka bir konuya ait paket yok sayılır.
    }
  };
  room.on(RoomEvent.DataReceived, onData);
  return () => {
    room.off(RoomEvent.DataReceived, onData);
  };
}

/**
 * Durum değişince aynı cihazdaki ekranları uyarır ve kayıtlı sesli oda
 * bağlantılarına güncel durum özetini içeren küçük bir paket yayınlar.
 */
export function broadcastRoomMusicSignal(
  conversationId: string,
  revisionOrState: number | RoomMusicState
): void {
  const revision =
    typeof revisionOrState === 'number' ? revisionOrState : revisionOrState.revision;
  const snapshot = typeof revisionOrState === 'number' ? undefined : revisionOrState;
  emitLocal(conversationId, snapshot);
  const rooms = registeredRooms.get(conversationId);
  if (!rooms || rooms.size === 0) return;
  const wire: RoomMusicWire = {
    type: 'room_music',
    conversation_id: conversationId,
    revision,
    at: Date.now(),
    state: snapshot,
  };
  const bytes = utf8ToBytes(JSON.stringify(wire));
  for (const room of [...rooms]) {
    if (room.state !== ConnectionState.Connected) continue;
    void room.localParticipant
      .publishData(bytes, { reliable: true, topic: ROOM_MUSIC_TOPIC })
      .catch(() => undefined);
  }
}
