import { useCallback, useSyncExternalStore } from 'react';
import { AppState, LayoutAnimation, type AppStateStatus } from 'react-native';
import { realtimeTopic } from '@/services/realtimeTopic';
import { supabase } from '@/services/supabase';
import { fetchRoomVoiceList, isRoomVoiceConversationId } from './api';
import {
  ROOM_VOICE_DEFAULT_SEAT_COUNT,
  type RoomVoiceParticipant,
  type RoomVoicePayload,
  type RoomVoiceViewer,
} from './types';

/**
 * "Bu grupta şu an kim sesli sohbette?" sorusunun canlı cevabı.
 *
 * Akış:
 *   * Açılışta bir kez `room_voice_list` çağrılır (bayatları temizler).
 *   * `room_voice_participants` tablosu Realtime ile dinlenir; yalnızca
 *     görünür durumu değiştiren olaylarda (katılma/ayrılma, susturma, söz,
 *     konuşma) liste tazelenir. 20 sn'lik kalp atışlarının sadece
 *     `last_seen_at` güncellemesi yeni istek/çizim başlatmaz.
 *   * Gerçek katılımcı varken 40 sn'de bir sessiz tazeleme yapılır; kalp atışı
 *     kesilen (uygulaması kapanan) kişi en geç 75 sn'de listeden düşer.
 *   * Tüm istekler en az 1,2 sn arayla birleştirilir; üst üste gelen Realtime
 *     olayları tek RPC'ye iner. Uygulama arka plana düşünce abonelik ve
 *     zamanlayıcılar durur, ön plana dönünce tazelenir.
 *   * Özellik henüz sunucuda yoksa ya da kullanıcı oda üyesi değilse hata
 *     fırlatılmaz; `available = false` döner ve şerit gizlenir.
 *
 * Durum, aynı oda için birden fazla bileşen (ana sayfa çubuğu, grup şeridi,
 * sesli salon) aynı anda dinlediğinde tek Realtime kanalı, tek yoklama ve tek
 * RPC paylaşacak şekilde modül düzeyinde önbelleğe alınır. İçerik değişmediyse
 * yeni snapshot üretilmez ve değişmeyen katılımcı nesneleri korunur; böylece
 * kalp atışı/yoklama gibi olaylar tüm avatar listesini yeniden çizmez.
 */
export interface RoomVoiceState {
  participants: RoomVoiceParticipant[];
  me: RoomVoiceParticipant | null;
  viewer: RoomVoiceViewer | null;
  /** Odanın güncel koltuk sayısı (yönetici azaltıp artırabilir). */
  seatCount: number;
  loading: boolean;
  available: boolean;
  refresh: () => Promise<void>;
}

interface Snapshot {
  id: string | null;
  participants: RoomVoiceParticipant[];
  viewer: RoomVoiceViewer | null;
  seatCount: number;
  loading: boolean;
  available: boolean;
}

interface RealtimeRowPayload {
  eventType?: string;
  new?: Record<string, unknown>;
  old?: Record<string, unknown>;
}

interface RoomVoiceEntry {
  id: string;
  snapshot: Snapshot;
  listeners: Set<() => void>;
  refs: number;
  channel: ReturnType<typeof supabase.channel> | null;
  refreshTimer: ReturnType<typeof setTimeout> | null;
  pollTimer: ReturnType<typeof setInterval> | null;
  inFlight: boolean;
  pending: boolean;
  wantRefresh: boolean;
  loaded: boolean;
  lastLoadStartedAt: number;
  orderKey: string;
  contentKey: string;
  rowKeys: Map<string, string>;
}

const DEBOUNCE_MS = 300;
/** Realtime olayları ne kadar sık gelirse gelsin en fazla bu aralıkla RPC. */
const MIN_REFRESH_GAP_MS = 1_200;
const POLL_MS = 40_000;
const EMPTY: RoomVoiceParticipant[] = [];
/** Koltuk sayısı değişince diğer istemcileri uyaran sabit broadcast konusu. */
const SEAT_SIGNAL_TOPIC = 'room_voice_seats';
const SEAT_SIGNAL_EVENT = 'seats_changed';
const INACTIVE: Snapshot = {
  id: null,
  participants: EMPTY,
  viewer: null,
  seatCount: ROOM_VOICE_DEFAULT_SEAT_COUNT,
  loading: true,
  available: true,
};

const entries = new Map<string, RoomVoiceEntry>();
let appStateSub: { remove: () => void } | null = null;

/**
 * Koltuk sayısı ayarı yalnızca `conversations.settings` içinde değişir; bu
 * tablo Realtime yayınına açık değildir. Yönetici RPC'sinden sonra aynı sabit
 * broadcast konusuna küçük bir sinyal gönderilir, diğer istemciler dağıtıcıdan
 * güncel payload'ı çeker. Aynı konu yeniden abone edilirken realtime-js'in
 * "subscribe sonrası callback eklenemez" hatasına düşmemek için kanal tek
 * seferde açılır, kapanışı kısa gecikmeyle ve nesil korumasıyla yapılır.
 */
let seatSignalChannel: ReturnType<typeof supabase.channel> | null = null;
let seatSignalCleanup: Promise<void> | null = null;
let seatSignalRemoveTimer: ReturnType<typeof setTimeout> | null = null;
let seatSignalGeneration = 0;
const seatSignalUsers = new Set<string>();

function attachSeatSignal(): void {
  if (seatSignalChannel) return;
  const channel = supabase
    .channel(SEAT_SIGNAL_TOPIC, { config: { broadcast: { self: false } } })
    .on('broadcast', { event: SEAT_SIGNAL_EVENT }, (message) => {
      const payload = (message as { payload?: { conversation_id?: unknown } } | null)?.payload;
      const conversationId =
        typeof payload?.conversation_id === 'string' ? payload.conversation_id : null;
      if (!conversationId) return;
      const entry = entries.get(conversationId);
      if (entry) scheduleRefresh(entry);
    });
  seatSignalChannel = channel;
  channel.subscribe();
}

function retainSeatSignal(entryId: string): void {
  seatSignalUsers.add(entryId);
  if (seatSignalRemoveTimer) {
    clearTimeout(seatSignalRemoveTimer);
    seatSignalRemoveTimer = null;
  }
  if (seatSignalChannel) return;
  if (seatSignalCleanup) {
    const generation = ++seatSignalGeneration;
    void seatSignalCleanup.then(() => {
      if (generation !== seatSignalGeneration) return;
      if (seatSignalUsers.size > 0) attachSeatSignal();
    });
    return;
  }
  attachSeatSignal();
}

function releaseSeatSignal(entryId: string): void {
  seatSignalUsers.delete(entryId);
  if (seatSignalUsers.size > 0) return;
  seatSignalGeneration += 1;
  if (seatSignalRemoveTimer) clearTimeout(seatSignalRemoveTimer);
  seatSignalRemoveTimer = setTimeout(() => {
    seatSignalRemoveTimer = null;
    if (seatSignalUsers.size > 0) return;
    const old = seatSignalChannel;
    seatSignalChannel = null;
    if (!old) return;
    const cleanup = (async () => {
      try {
        await supabase.removeChannel(old);
      } catch {
        // Kanal zaten kapanmışsa yoksay.
      }
    })();
    seatSignalCleanup = cleanup;
    void cleanup.then(() => {
      if (seatSignalCleanup === cleanup) seatSignalCleanup = null;
    });
  }, 350);
}

/** Koltuk sayısı değişti sinyalini odadaki diğer istemcilere yayar. */
export function publishRoomVoiceSeatChange(conversationId: string, seatCount: number): void {
  if (!isRoomVoiceConversationId(conversationId)) return;
  const channel = seatSignalChannel;
  if (!channel) return;
  try {
    const sending = channel.send({
      type: 'broadcast',
      event: SEAT_SIGNAL_EVENT,
      payload: { conversation_id: conversationId, seat_count: seatCount },
    });
    void Promise.resolve(sending).catch(() => undefined);
  } catch {
    // Sinyal ulaşamazsa 40 sn'lik yoklama güncel sayıyı yine getirir.
  }
}

/**
 * Sıra değişince avatar şeridinin ışık hızında değil, tek seferlik yumuşak
 * bir yerleşim animasyonuyla kayması için: yalnız sıra değişiminde tetiklenir,
 * sürekli döngü yoktur (pil/ısı dostu).
 */
function animateOrderChange() {
  try {
    if (typeof LayoutAnimation?.configureNext === 'function') {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
  } catch {
    // Animasyon desteklenmeyen ortamda sıra anında güncellenir.
  }
}

function participantKey(p: RoomVoiceParticipant): string {
  return [
    p.user_id,
    p.username ?? '',
    p.first_name ?? '',
    p.last_name ?? '',
    p.avatar_url ?? '',
    p.avatar_character ? JSON.stringify(p.avatar_character) : '',
    p.muted ? '1' : '0',
    p.muted_by_admin ? '1' : '0',
    p.is_sample ? '1' : '0',
    p.is_me ? '1' : '0',
    p.joined_at,
    p.speaking ? '1' : '0',
    p.on_floor ? '1' : '0',
    p.seat_index === null ? '' : String(p.seat_index),
    p.queued_at ?? '',
  ].join('\u001f');
}

function viewerKey(v: RoomVoiceViewer | null): string {
  if (!v) return '';
  return [v.user_id, v.username ?? '', v.first_name ?? '', v.last_name ?? '', v.avatar_url ?? '', v.avatar_character ? JSON.stringify(v.avatar_character) : ''].join(
    '\u001f'
  );
}

function payloadKey(
  participants: RoomVoiceParticipant[],
  viewer: RoomVoiceViewer | null,
  seatCount: number
): string {
  return `${seatCount}\u001d${participants.map(participantKey).join('\u001e')}\u001d${viewerKey(viewer)}`;
}

/** Realtime satırının görünür durum imzası (last_seen_at hariç). */
function rowKeyFromParticipant(p: RoomVoiceParticipant): string {
  return `${p.muted ? '1' : '0'}|${p.muted_by_admin ? '1' : '0'}|${p.speaking ? '1' : '0'}|${
    p.on_floor ? '1' : '0'
  }|${p.seat_index === null ? '' : p.seat_index}|${p.queued_at ?? ''}`;
}

function rowKeyFromRealtime(row: Record<string, unknown>): string {
  const queued = typeof row.queued_at === 'string' ? row.queued_at : '';
  const seat =
    typeof row.seat_index === 'number' && Number.isFinite(row.seat_index)
      ? String(row.seat_index)
      : '';
  return `${row.muted === true ? '1' : '0'}|${row.muted_by_admin === true ? '1' : '0'}|${
    row.speaking === true ? '1' : '0'
  }|${row.on_floor === true ? '1' : '0'}|${seat}|${queued}`;
}

function emit(entry: RoomVoiceEntry): void {
  const listeners = Array.from(entry.listeners);
  for (const listener of listeners) listener();
}

function syncPoll(entry: RoomVoiceEntry): void {
  const hasLive = entry.snapshot.participants.some((p) => !p.is_sample);
  const shouldPoll =
    entry.refs > 0 && hasLive && entry.snapshot.available && AppState.currentState === 'active';
  if (shouldPoll && !entry.pollTimer) {
    entry.pollTimer = setInterval(() => {
      if (AppState.currentState === 'active') void loadEntry(entry, true);
    }, POLL_MS);
  } else if (!shouldPoll && entry.pollTimer) {
    clearInterval(entry.pollTimer);
    entry.pollTimer = null;
  }
}

function applyPayload(
  entry: RoomVoiceEntry,
  payload: {
    participants: RoomVoiceParticipant[];
    viewer: RoomVoiceViewer | null;
    seat_count: number;
  }
): void {
  const nextKey = payloadKey(payload.participants, payload.viewer, payload.seat_count);
  if (nextKey !== entry.contentKey) {
    const previous = new Map(entry.snapshot.participants.map((p) => [p.user_id, p]));
    const participants = payload.participants.map((p) => {
      const prev = previous.get(p.user_id);
      return prev && participantKey(prev) === participantKey(p) ? prev : p;
    });
    const viewer =
      entry.snapshot.viewer && viewerKey(entry.snapshot.viewer) === viewerKey(payload.viewer)
        ? entry.snapshot.viewer
        : payload.viewer;
    const nextOrder = participants.map((p) => p.user_id).join('|');
    if (entry.orderKey && entry.orderKey !== nextOrder) animateOrderChange();
    entry.orderKey = nextOrder;
    entry.contentKey = nextKey;
    entry.snapshot = {
      id: entry.id,
      participants,
      viewer,
      seatCount: payload.seat_count,
      loading: false,
      available: true,
    };
    emit(entry);
  } else if (entry.snapshot.loading || !entry.snapshot.available) {
    entry.snapshot = {
      ...entry.snapshot,
      id: entry.id,
      seatCount: payload.seat_count,
      loading: false,
      available: true,
    };
    emit(entry);
  }

  entry.rowKeys.clear();
  for (const p of payload.participants) {
    if (!p.is_sample) entry.rowKeys.set(p.user_id, rowKeyFromParticipant(p));
  }
  syncPoll(entry);
}

/**
 * Bir RPC yanıtındaki taze katılımcı listesini (ör. söz isteği/serbest bırakma
 * yanıtı) önbelleğe anında yazar. Push-to-talk'ta mikrofon, ayrıca bir
 * `room_voice_list` turu beklenmeden açılır; gecikme yalnızca tek RPC kalır.
 */
export function applyRoomVoicePayload(
  conversationId: string | null | undefined,
  payload: RoomVoicePayload
): void {
  if (!isRoomVoiceConversationId(conversationId)) return;
  const entry = entries.get(conversationId);
  if (!entry || entry.refs <= 0) return;
  applyPayload(entry, payload);
}

async function loadEntry(entry: RoomVoiceEntry, silent: boolean): Promise<void> {
  if (entries.get(entry.id) !== entry) return;
  if (entry.inFlight) {
    entry.pending = true;
    return;
  }
  if (silent && AppState.currentState !== 'active') return;
  entry.inFlight = true;
  entry.lastLoadStartedAt = Date.now();
  let keepGoing = true;
  while (keepGoing && entries.get(entry.id) === entry && entry.refs > 0) {
    keepGoing = false;
    try {
      const payload = await fetchRoomVoiceList(entry.id);
      if (entries.get(entry.id) !== entry || entry.refs <= 0) break;
      entry.loaded = true;
      applyPayload(entry, payload);
    } catch (error) {
      if (entries.get(entry.id) !== entry || entry.refs <= 0) break;
      const messageKey = (error as { messageKey?: string } | null)?.messageKey;
      if (
        !entry.loaded &&
        (messageKey === 'roomVoice.errorUnavailable' || messageKey === 'roomVoice.errorNotMember')
      ) {
        // Sunucu özelliği henüz tanımıyor: şerit hiç çizilmesin.
        entry.snapshot = {
          id: entry.id,
          participants: EMPTY,
          viewer: null,
          seatCount: ROOM_VOICE_DEFAULT_SEAT_COUNT,
          loading: false,
          available: false,
        };
        entry.orderKey = '';
        entry.contentKey = '';
        entry.rowKeys.clear();
        emit(entry);
        syncPoll(entry);
        break;
      }
      // Ağ/oturum hatası: ilk yüklemede boş kalır, sonraki tazeleme yeniden dener.
    }
    if (entry.pending && entries.get(entry.id) === entry && entry.refs > 0) {
      entry.pending = false;
      keepGoing = true;
    }
  }
  if (entries.get(entry.id) === entry) {
    entry.inFlight = false;
    if (entry.refs > 0 && entry.snapshot.loading) {
      entry.snapshot = { ...entry.snapshot, loading: false };
      emit(entry);
    }
  }
}

function scheduleRefresh(entry: RoomVoiceEntry): void {
  if (entry.refs <= 0 || AppState.currentState !== 'active') return;
  entry.wantRefresh = true;
  if (entry.refreshTimer) return;
  const sinceLast = entry.lastLoadStartedAt ? Date.now() - entry.lastLoadStartedAt : Infinity;
  const wait = Math.max(DEBOUNCE_MS, MIN_REFRESH_GAP_MS - sinceLast);
  entry.refreshTimer = setTimeout(() => {
    entry.refreshTimer = null;
    if (entries.get(entry.id) !== entry || entry.refs <= 0) return;
    if (AppState.currentState !== 'active') return;
    if (!entry.wantRefresh) return;
    entry.wantRefresh = false;
    void loadEntry(entry, true);
  }, wait);
}

function handleRealtime(entry: RoomVoiceEntry, raw: RealtimeRowPayload): void {
  if (entries.get(entry.id) !== entry || entry.refs <= 0) return;
  if (AppState.currentState !== 'active') return;
  const event = typeof raw?.eventType === 'string' ? raw.eventType : '';
  const row = raw?.new && typeof raw.new === 'object' ? raw.new : null;
  const oldRow = raw?.old && typeof raw.old === 'object' ? raw.old : null;

  if (event === 'DELETE') {
    const uid = typeof oldRow?.user_id === 'string' ? oldRow.user_id : null;
    if (uid) entry.rowKeys.delete(uid);
    scheduleRefresh(entry);
    return;
  }
  if (event === 'UPDATE' && row) {
    const uid = typeof row.user_id === 'string' ? row.user_id : null;
    if (uid) {
      const next = rowKeyFromRealtime(row);
      const prev = entry.rowKeys.get(uid);
      entry.rowKeys.set(uid, next);
      // Kalp atışı yalnızca last_seen_at'i tazeler; listede görünür bir değişiklik yok.
      if (prev !== undefined && prev === next) return;
    }
    scheduleRefresh(entry);
    return;
  }
  if (event === 'INSERT' && row) {
    const uid = typeof row.user_id === 'string' ? row.user_id : null;
    if (uid) entry.rowKeys.set(uid, rowKeyFromRealtime(row));
    scheduleRefresh(entry);
    return;
  }
  // Olay türü okunamadıysa güvenli tarafta kal: seyrek de olsa tazele.
  scheduleRefresh(entry);
}

function subscribeChannel(entry: RoomVoiceEntry): void {
  if (entry.channel || entry.refs <= 0 || AppState.currentState !== 'active') return;
  const channel = supabase
    .channel(realtimeTopic(`room_voice:${entry.id}`))
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'room_voice_participants',
        filter: `conversation_id=eq.${entry.id}`,
      },
      (payload) => handleRealtime(entry, payload as unknown as RealtimeRowPayload)
    )
    .subscribe();
  entry.channel = channel;
  retainSeatSignal(entry.id);
}

function unsubscribeChannel(entry: RoomVoiceEntry): void {
  const channel = entry.channel;
  entry.channel = null;
  if (channel) {
    void supabase.removeChannel(channel).catch(() => undefined);
    releaseSeatSignal(entry.id);
  }
}

function handleAppStateChange(state: AppStateStatus): void {
  const active = state === 'active';
  for (const entry of entries.values()) {
    if (!active) {
      if (entry.refreshTimer) {
        clearTimeout(entry.refreshTimer);
        entry.refreshTimer = null;
        entry.wantRefresh = true;
      }
      if (entry.pollTimer) {
        clearInterval(entry.pollTimer);
        entry.pollTimer = null;
      }
      unsubscribeChannel(entry);
    } else if (entry.refs > 0) {
      subscribeChannel(entry);
      syncPoll(entry);
      scheduleRefresh(entry);
    }
  }
}

function ensureAppListener(): void {
  if (entries.size === 0) {
    if (appStateSub) {
      appStateSub.remove();
      appStateSub = null;
    }
    return;
  }
  if (!appStateSub) appStateSub = AppState.addEventListener('change', handleAppStateChange);
}

function createEntry(id: string): RoomVoiceEntry {
  const entry: RoomVoiceEntry = {
    id,
    snapshot: {
      id,
      participants: EMPTY,
      viewer: null,
      seatCount: ROOM_VOICE_DEFAULT_SEAT_COUNT,
      loading: true,
      available: true,
    },
    listeners: new Set(),
    refs: 0,
    channel: null,
    refreshTimer: null,
    pollTimer: null,
    inFlight: false,
    pending: false,
    wantRefresh: false,
    loaded: false,
    lastLoadStartedAt: 0,
    orderKey: '',
    contentKey: '',
    rowKeys: new Map(),
  };
  entries.set(id, entry);
  ensureAppListener();
  return entry;
}

function subscribeEntry(id: string, listener: () => void): () => void {
  let entry = entries.get(id);
  if (!entry) entry = createEntry(id);
  entry.refs += 1;
  entry.listeners.add(listener);
  if (entry.refs === 1) {
    subscribeChannel(entry);
    if (AppState.currentState === 'active') void loadEntry(entry, false);
  }
  return () => {
    if (entries.get(id) !== entry) return;
    entry.listeners.delete(listener);
    entry.refs = Math.max(0, entry.refs - 1);
    if (entry.refs === 0) {
      if (entry.refreshTimer) {
        clearTimeout(entry.refreshTimer);
        entry.refreshTimer = null;
      }
      if (entry.pollTimer) {
        clearInterval(entry.pollTimer);
        entry.pollTimer = null;
      }
      unsubscribeChannel(entry);
      entries.delete(id);
      ensureAppListener();
    }
  };
}

export function useRoomVoice(
  conversationId: string | null | undefined,
  enabled = true
): RoomVoiceState {
  const active = enabled && isRoomVoiceConversationId(conversationId);
  const activeId = active ? (conversationId ?? null) : null;

  const subscribe = useCallback(
    (listener: () => void) => {
      if (!activeId) return () => undefined;
      return subscribeEntry(activeId, listener);
    },
    [activeId]
  );
  const getSnapshot = useCallback(() => {
    if (!activeId) return INACTIVE;
    return entries.get(activeId)?.snapshot ?? INACTIVE;
  }, [activeId]);
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const refresh = useCallback(async () => {
    if (!activeId) return;
    const entry = entries.get(activeId);
    if (!entry) return;
    if (entry.refreshTimer) {
      clearTimeout(entry.refreshTimer);
      entry.refreshTimer = null;
    }
    entry.wantRefresh = false;
    await loadEntry(entry, true);
  }, [activeId]);

  const current = snapshot.id === activeId ? snapshot : null;
  const participants = current ? current.participants : EMPTY;
  const viewer = current ? current.viewer : null;
  const seatCount = current ? current.seatCount : ROOM_VOICE_DEFAULT_SEAT_COUNT;
  const loading = activeId ? (current ? current.loading : true) : false;
  const available = current ? current.available : true;
  const me = current?.participants.find((p) => p.is_me) ?? null;

  return { participants, me, viewer, seatCount, loading, available, refresh };
}
