import { useCallback, useEffect, useId, useRef, useSyncExternalStore } from 'react';
import type { RoomMusicControlAction, RoomMusicControlPayload, RoomMusicState } from './musicApi';

/**
 * Tek bir kök müzik oynatıcısının (gizli WebView) hangi sohbetin müziğini
 * çalacağını yöneten mağaza.
 *
 * Grup sohbeti şeridi ve sesli salon aynı oynatıcıya "sahip" olur; böylece
 * sohbetten salona geçerken, video penceresi açılıp kapanırken veya gruptan
 * çıkıp kısa süre sonra dönüldüğünde WebView yeniden kurulmaz ve ses kesilmez.
 * Sesli salon (öncelik 2) grup sohbetine (öncelik 1) göre baskındır.
 * Son sahip ayrıldığında (ör. gruptan çıkıldığında) oynatıcı hemen durdurulur.
 */
export type RoomMusicControlFn = (
  action: RoomMusicControlAction,
  payload?: RoomMusicControlPayload
) => Promise<boolean>;

export interface RoomMusicPlaybackSnapshot {
  conversationId: string;
  state: RoomMusicState | null;
  positionMs: () => number;
  canControl: boolean;
  actionBusy: RoomMusicControlAction | null;
  control: RoomMusicControlFn | null;
  priority: number;
  onEnded?: () => void;
  onPlaybackError?: (code: string) => void;
  onOpenSheet?: () => void;
  onJoinVoice?: () => void;
}

export interface PublishRoomMusicPlaybackParams {
  conversationId: string | null;
  enabled: boolean;
  state: RoomMusicState | null;
  positionMs: () => number;
  canControl: boolean;
  actionBusy: RoomMusicControlAction | null;
  control: RoomMusicControlFn;
  priority?: number;
  onEnded?: () => void;
  onPlaybackError?: (code: string) => void;
  onOpenSheet?: () => void;
  onJoinVoice?: () => void;
}

interface PlaybackEntry {
  token: string;
  snapshot: RoomMusicPlaybackSnapshot;
  seq: number;
}

interface SnapshotCallbacks {
  onEnded: () => void;
  onPlaybackError: (code: string) => void;
  onOpenSheet: () => void;
  onJoinVoice: () => void;
}

const entries = new Map<string, PlaybackEntry>();
let activeEntry: PlaybackEntry | null = null;
let seqCounter = 0;
const playbackListeners = new Set<() => void>();

// Görünen video penceresi (kökteki oynatıcının görünür/gizli modu).
let videoWindowVisible = false;
const videoWindowListeners = new Set<() => void>();

function notifyPlayback(): void {
  for (const listener of playbackListeners) listener();
}

function notifyVideoWindow(): void {
  for (const listener of videoWindowListeners) listener();
}

function setVideoWindowVisible(visible: boolean): void {
  if (videoWindowVisible === visible) return;
  videoWindowVisible = visible;
  notifyVideoWindow();
}

export function openMusicVideoWindow(): void {
  setVideoWindowVisible(true);
}

export function closeMusicVideoWindow(): void {
  setVideoWindowVisible(false);
}

export function toggleMusicVideoWindow(): void {
  setVideoWindowVisible(!videoWindowVisible);
}

function subscribeVideoWindow(listener: () => void): () => void {
  videoWindowListeners.add(listener);
  return () => {
    videoWindowListeners.delete(listener);
  };
}

export function useMusicVideoWindowVisible(): boolean {
  return useSyncExternalStore(
    subscribeVideoWindow,
    () => videoWindowVisible,
    () => false
  );
}

function pickBestEntry(): PlaybackEntry | null {
  let best: PlaybackEntry | null = null;
  for (const entry of entries.values()) {
    if (!best) {
      best = entry;
      continue;
    }
    if (entry.snapshot.priority > best.snapshot.priority) best = entry;
    else if (entry.snapshot.priority === best.snapshot.priority && entry.seq > best.seq) {
      best = entry;
    }
  }
  return best;
}

function applyActiveEntry(next: PlaybackEntry | null): void {
  const previousConversationId = activeEntry?.snapshot.conversationId ?? null;
  activeEntry = next;
  const nextConversationId = next?.snapshot.conversationId ?? null;
  if (previousConversationId !== nextConversationId) {
    setVideoWindowVisible(false);
  }
  notifyPlayback();
}

function publishEntry(token: string, snapshot: RoomMusicPlaybackSnapshot): void {
  entries.set(token, { token, snapshot, seq: ++seqCounter });
  applyActiveEntry(pickBestEntry());
}

function removeEntry(token: string): void {
  if (!entries.delete(token)) return;
  const best = pickBestEntry();
  if (best) {
    applyActiveEntry(best);
    return;
  }
  // Son sahip ayrıldı (gruptan çıkıldı): müziği bekletmeden hemen kes.
  if (!activeEntry) return;
  setVideoWindowVisible(false);
  applyActiveEntry(null);
}

function subscribePlayback(listener: () => void): () => void {
  playbackListeners.add(listener);
  return () => {
    playbackListeners.delete(listener);
  };
}

export function getRoomMusicPlaybackSnapshot(): RoomMusicPlaybackSnapshot | null {
  return activeEntry?.snapshot ?? null;
}

export function useRoomMusicPlaybackSnapshot(): RoomMusicPlaybackSnapshot | null {
  return useSyncExternalStore(
    subscribePlayback,
    getRoomMusicPlaybackSnapshot,
    () => null
  );
}

function buildSnapshot(
  params: PublishRoomMusicPlaybackParams,
  callbacks: SnapshotCallbacks
): RoomMusicPlaybackSnapshot {
  return {
    conversationId: params.conversationId ?? '',
    state: params.state,
    positionMs: params.positionMs,
    canControl: params.canControl,
    actionBusy: params.actionBusy,
    control: params.control,
    priority: params.priority ?? 1,
    onEnded: callbacks.onEnded,
    onPlaybackError: callbacks.onPlaybackError,
    onOpenSheet: callbacks.onOpenSheet,
    onJoinVoice: callbacks.onJoinVoice,
  };
}

/**
 * Ekran/katman içindeki grup müziği durumunu kök oynatıcıya bildirir.
 * `enabled` false olunca veya bileşen sökülünce sahiplik bırakılır.
 */
export function useRoomMusicPlaybackPublisher(params: PublishRoomMusicPlaybackParams): void {
  const token = useId();
  const latestRef = useRef(params);

  // Olay işleyicileri en güncel geri çağrıları görsün (çizim sırasında ref yazmadan).
  useEffect(() => {
    latestRef.current = params;
  });

  const onEndedStable = useCallback(() => {
    latestRef.current.onEnded?.();
  }, []);
  const onPlaybackErrorStable = useCallback((code: string) => {
    latestRef.current.onPlaybackError?.(code);
  }, []);
  const onOpenSheetStable = useCallback(() => {
    latestRef.current.onOpenSheet?.();
  }, []);
  const onJoinVoiceStable = useCallback(() => {
    latestRef.current.onJoinVoice?.();
  }, []);

  const buildLatestSnapshot = useCallback(
    (): RoomMusicPlaybackSnapshot =>
      buildSnapshot(latestRef.current, {
        onEnded: onEndedStable,
        onPlaybackError: onPlaybackErrorStable,
        onOpenSheet: onOpenSheetStable,
        onJoinVoice: onJoinVoiceStable,
      }),
    [onEndedStable, onJoinVoiceStable, onOpenSheetStable, onPlaybackErrorStable]
  );

  const {
    conversationId,
    enabled,
    state,
    positionMs,
    canControl,
    actionBusy,
    control,
    priority,
  } = params;

  // Sahiplik kaydı: yalnızca konuşma/etkinlik değişince açılıp kapanır. Aynı
  // sahip içindeki durum güncellemeleri burada sökülüp yeniden kurulmaz; aksi
  // hâlde video penceresi her yenilemede kapanırdı.
  useEffect(() => {
    if (!enabled || !conversationId) {
      removeEntry(token);
      return undefined;
    }
    publishEntry(token, buildLatestSnapshot());
    return () => {
      removeEntry(token);
    };
  }, [buildLatestSnapshot, conversationId, enabled, token]);

  // Durum/konum/yetki değişince aktif anlık görüntüyü tazele.
  useEffect(() => {
    if (!enabled || !conversationId) return;
    publishEntry(token, buildLatestSnapshot());
  }, [
    actionBusy,
    buildLatestSnapshot,
    canControl,
    conversationId,
    control,
    enabled,
    positionMs,
    priority,
    state,
    token,
  ]);
}
