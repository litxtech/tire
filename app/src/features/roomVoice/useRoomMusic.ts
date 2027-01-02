import type { Room } from 'livekit-client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  controlRoomMusic,
  fetchRoomMusicPlaylist,
  fetchRoomMusicState,
  roomMusicErrorKey,
  searchRoomMusic,
  type RoomMusicControlAction,
  type RoomMusicControlPayload,
  type RoomMusicErrorKey,
  type RoomMusicSearchResponse,
  type RoomMusicState,
  type RoomMusicStateResponse,
  type RoomMusicTrack,
} from './musicApi';
import {
  broadcastRoomMusicSignal,
  listenRoomMusicData,
  registerRoomMusicRoom,
  subscribeRoomMusicLocal,
} from './roomMusicSync';

const DEFAULT_POLL_MS = 1_500;

export interface UseRoomMusicOptions {
  conversationId: string | null;
  /** false olduğunda yoklama durur (sekme odaklı değil / ekran kapalı). */
  enabled?: boolean;
  pollMs?: number;
  /** Sesli oda bağlantısı: anlık "yenile" sinyalleri LiveKit veri kanalından gelir. */
  room?: Room | null;
}

export interface UseRoomMusicResult {
  state: RoomMusicState | null;
  canControl: boolean;
  role: string | null;
  apiConnected: boolean;
  loading: boolean;
  errorKey: RoomMusicErrorKey | null;
  actionBusy: RoomMusicControlAction | null;
  refresh: () => Promise<void>;
  control: (action: RoomMusicControlAction, payload?: RoomMusicControlPayload) => Promise<boolean>;
  /** Sunucu zamanına göre güncel çalma konumu (ms). */
  positionMs: () => number;
  playlist: RoomMusicTrack[];
  playlistLoading: boolean;
  playlistErrorKey: RoomMusicErrorKey | null;
  loadPlaylist: (fresh?: boolean) => Promise<void>;
  searchLoading: boolean;
  searchErrorKey: RoomMusicErrorKey | null;
  searchResults: RoomMusicTrack[];
  searchSource: RoomMusicSearchResponse['source'] | null;
  searchQuery: string;
  search: (query: string) => Promise<void>;
  clearSearch: () => void;
  clearError: () => void;
}

/**
 * Grup müziği ortak durumu ve çalma listesi.
 *
 * Hafif durum kısa aralıklarla (varsayılan 1.5 sn) okunur; çalma listesi dizisi yalnız
 * `playlist_revision` değiştiğinde ayrı uçtan çekilir (trafik/ veri tasarrufu).
 * Sesli odada lider bir değişiklik yaptığında LiveKit veri kanalıyla anlık
 * "yenile" sinyali yayınlanır; gecikme 3 saniyeyi beklemez. Kontrol yanıtı da
 * durumu anında günceller. Oda üyeliği/rol sunucudan gelir (`can_control`
 * yalnız lider ve moderatörde true olur). Konum, sunucunun `playing_since`
 * alanı ve istemci saat sapmasıyla hesaplanır; geç giren üye de şarkıya
 * herkesle aynı saniyeden devam eder.
 */
export function useRoomMusic({
  conversationId,
  enabled = true,
  pollMs = DEFAULT_POLL_MS,
  room = null,
}: UseRoomMusicOptions): UseRoomMusicResult {
  const [state, setState] = useState<RoomMusicState | null>(null);
  const [apiConnected, setApiConnected] = useState(false);
  const [loading, setLoading] = useState(Boolean(conversationId && enabled));
  const [errorKey, setErrorKey] = useState<RoomMusicErrorKey | null>(null);
  const [actionBusy, setActionBusy] = useState<RoomMusicControlAction | null>(null);
  const [playlist, setPlaylist] = useState<RoomMusicTrack[]>([]);
  const [playlistLoading, setPlaylistLoading] = useState(false);
  const [playlistErrorKey, setPlaylistErrorKey] = useState<RoomMusicErrorKey | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchErrorKey, setSearchErrorKey] = useState<RoomMusicErrorKey | null>(null);
  const [searchResults, setSearchResults] = useState<RoomMusicTrack[]>([]);
  const [searchSource, setSearchSource] = useState<RoomMusicSearchResponse['source'] | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const stateRef = useRef<RoomMusicState | null>(null);
  /** En son yeni durumun uygulandığı an: yolda kalan eski yoklama yanıtlarını ayıklar. */
  const stateAppliedAtRef = useRef(0);
  const apiConnectedRef = useRef(false);
  const clockOffsetRef = useRef(0);
  const searchSeqRef = useRef(0);
  const inFlightRef = useRef(false);
  const queuedFreshRef = useRef(false);
  const aliveRef = useRef(true);
  const conversationRef = useRef<string | null>(conversationId);
  const loadedPlaylistKeyRef = useRef<string | null>(null);
  const playlistLoadingRef = useRef(false);
  const loadRef = useRef<(silent: boolean, fresh?: boolean) => Promise<void>>(async () => undefined);

  useEffect(() => {
    conversationRef.current = conversationId;
  }, [conversationId]);

  useEffect(
    () => () => {
      aliveRef.current = false;
    },
    []
  );

  const applyResponse = useCallback(
    (res: RoomMusicStateResponse, startedAt?: number): boolean => {
      // Yoklama (GET) isteği yoldayken kontrol yanıtı gibi daha yeni bir durum
      // uygulandıysa eski yanıtı yok say. Aksi hâlde ör. "Tekrarla" düğmesine
      // basıldıktan hemen sonra yarışan eski yoklama yanıtı etiketi ve revizyonu
      // geri alabiliyordu.
      if (startedAt !== undefined && startedAt < stateAppliedAtRef.current) return false;
      stateAppliedAtRef.current = Date.now();
      clockOffsetRef.current = res.state.server_now - Date.now();
      stateRef.current = res.state;
      apiConnectedRef.current = res.youtube_api_connected;
      setState(res.state);
      setApiConnected(res.youtube_api_connected);
      return true;
    },
    []
  );

  const load = useCallback(
    async (silent: boolean, fresh = false) => {
      if (!conversationId) return;
      if (inFlightRef.current) {
        if (fresh) queuedFreshRef.current = true;
        return;
      }
      inFlightRef.current = true;
      const requestedFor = conversationId;
      const startedAt = Date.now();
      try {
        const res = await fetchRoomMusicState(conversationId, fresh);
        if (!aliveRef.current || conversationRef.current !== requestedFor) return;
        if (!applyResponse(res, startedAt)) return;
        setErrorKey(null);
      } catch (error) {
        if (!aliveRef.current || conversationRef.current !== requestedFor) return;
        if (!silent || stateRef.current === null) {
          setErrorKey(roomMusicErrorKey(error));
        }
      } finally {
        inFlightRef.current = false;
        if (aliveRef.current && conversationRef.current === requestedFor) {
          setLoading(false);
        }
        if (queuedFreshRef.current && aliveRef.current) {
          queuedFreshRef.current = false;
          setTimeout(() => {
            void loadRef.current(true, true);
          }, 0);
        }
      }
    },
    [applyResponse, conversationId]
  );

  useEffect(() => {
    loadRef.current = load;
  }, [load]);

  useEffect(() => {
    if (!conversationId || !enabled) {
      return undefined;
    }
    aliveRef.current = true;
    // Yeni odaya geçerken eski durumu temizle; senkron setState'dan kaçınmak
    // için sıfır gecikmeli zamanlayıcıyla bir sonraki göreve bırak.
    const resetTimer = setTimeout(() => {
      stateRef.current = null;
      setState(null);
      setPlaylist([]);
      setPlaylistErrorKey(null);
      loadedPlaylistKeyRef.current = null;
      setLoading(true);
      setErrorKey(null);
    }, 0);
    const initialTimer = setTimeout(() => {
      void load(true);
    }, 0);
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void load(true);
    }, pollMs);
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void load(true);
    });
    return () => {
      clearTimeout(resetTimer);
      clearTimeout(initialTimer);
      clearInterval(timer);
      subscription.remove();
    };
  }, [conversationId, enabled, load, pollMs]);

  // Aynı cihazdaki yerel sinyaller (ör. sohbet ekranı + salon) ve sesli
  // odadaki LiveKit veri kanalı sinyalleri: gelen güncel durum özeti beklemeden
  // uygulanır (gecikme bir ağ turu kadar azalır), ardından taze durum çekilir.
  useEffect(() => {
    if (!conversationId || !enabled) return undefined;
    const trigger = (snapshot?: RoomMusicState) => {
      if (snapshot && snapshot.conversation_id === conversationId) {
        const current = stateRef.current;
        if (!current) {
          void loadRef.current(true, true);
          return;
        }
        if (snapshot.revision >= current.revision) {
          // Yetki bayrağını eş gönderen cihazdan değil, sunucudan doğrulanmış
          // yerel durumdan koru; kötü niyetli veri paketi panel açamaz.
          applyResponse({
            state: { ...snapshot, can_control: current.can_control, role: current.role },
            youtube_api_connected: apiConnectedRef.current,
          });
          setErrorKey(null);
          setLoading(false);
          return;
        }
      }
      void loadRef.current(true, true);
    };
    const unsubscribeLocal = subscribeRoomMusicLocal(conversationId, trigger);
    let unregisterRoom: (() => void) | null = null;
    let unlistenData: (() => void) | null = null;
    if (room) {
      unregisterRoom = registerRoomMusicRoom(conversationId, room);
      unlistenData = listenRoomMusicData(conversationId, room, trigger);
    }
    return () => {
      unsubscribeLocal();
      unregisterRoom?.();
      unlistenData?.();
    };
  }, [conversationId, enabled, room, applyResponse]);

  const loadPlaylist = useCallback(
    async (fresh = false) => {
      const targetId = conversationRef.current;
      if (!targetId || playlistLoadingRef.current) return;
      if (stateRef.current?.can_control !== true) return;
      playlistLoadingRef.current = true;
      setPlaylistLoading(true);
      setPlaylistErrorKey(null);
      const startedAt = Date.now();
      try {
        const res = await fetchRoomMusicPlaylist(targetId, fresh);
        if (!aliveRef.current || conversationRef.current !== targetId) return;
        if (!applyResponse(res, startedAt)) return;
        loadedPlaylistKeyRef.current = `${res.state.conversation_id}:${res.state.playlist_revision}`;
        setPlaylist(Array.isArray(res.playlist) ? res.playlist : []);
        setPlaylistErrorKey(null);
      } catch (error) {
        if (!aliveRef.current || conversationRef.current !== targetId) return;
        setPlaylistErrorKey(roomMusicErrorKey(error));
      } finally {
        playlistLoadingRef.current = false;
        if (aliveRef.current && conversationRef.current === targetId) {
          setPlaylistLoading(false);
        }
      }
    },
    [applyResponse]
  );

  // Çalma listesi revizyonu değişince listeyi tazele (boş odada lider için
  // sunucu önceden alınmış "Keşfet" listesini bu istekle odaya yazar).
  const stateConversationId = state?.conversation_id ?? null;
  const playlistRevision = state?.playlist_revision ?? null;
  const canControl = state?.can_control === true;
  useEffect(() => {
    // Dinleyiciler çalma listesini çekmez; yalnız lider/moderatör paneli
    // kullanır. Sunucu da bu ucu yetkisiz üyelere kapatır.
    if (!enabled || !stateConversationId || !canControl) return undefined;
    const key = `${stateConversationId}:${playlistRevision ?? 0}`;
    if (loadedPlaylistKeyRef.current === key) return undefined;
    const timer = setTimeout(() => {
      void loadPlaylist(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [enabled, stateConversationId, playlistRevision, canControl, loadPlaylist]);

  const positionMs = useCallback((): number => {
    const current = stateRef.current;
    if (!current) return 0;
    if (!current.is_playing || !current.playing_since) return current.position_ms;
    const estimatedServerNow = Date.now() + clockOffsetRef.current;
    const elapsed = Math.max(0, estimatedServerNow - current.playing_since);
    const total = current.position_ms + elapsed;
    if (current.duration_seconds && current.duration_seconds > 0) {
      return Math.min(total, current.duration_seconds * 1000);
    }
    return total;
  }, []);

  const control = useCallback(
    async (
      action: RoomMusicControlAction,
      payload: RoomMusicControlPayload = {}
    ): Promise<boolean> => {
      const targetId = conversationRef.current;
      if (!targetId || actionBusy || stateRef.current?.can_control !== true) return false;
      setActionBusy(action);
      setErrorKey(null);
      try {
        const res = await controlRoomMusic(targetId, action, payload);
        if (!aliveRef.current || conversationRef.current !== targetId) return false;
        applyResponse(res);
        broadcastRoomMusicSignal(targetId, res.state);
        return true;
      } catch (error) {
        if (aliveRef.current) setErrorKey(roomMusicErrorKey(error));
        return false;
      } finally {
        if (aliveRef.current) setActionBusy(null);
      }
    },
    [actionBusy, applyResponse]
  );

  const search = useCallback(async (query: string) => {
    const targetId = conversationRef.current;
    const clean = query.trim();
    if (!targetId || clean.length < 2) return;
    if (stateRef.current?.can_control !== true) return;
    const seq = ++searchSeqRef.current;
    setSearchLoading(true);
    setSearchErrorKey(null);
    setSearchQuery(clean);
    setSearchResults([]);
    setSearchSource(null);
    try {
      const res = await searchRoomMusic(targetId, clean);
      if (!aliveRef.current || conversationRef.current !== targetId || seq !== searchSeqRef.current) {
        return;
      }
      setSearchResults(res.tracks);
      setSearchSource(res.source);
      setApiConnected(res.youtube_api_connected);
    } catch (error) {
      if (!aliveRef.current || seq !== searchSeqRef.current) return;
      setSearchErrorKey(roomMusicErrorKey(error));
      setSearchResults([]);
      setSearchSource(null);
    } finally {
      if (aliveRef.current && seq === searchSeqRef.current) setSearchLoading(false);
    }
  }, []);

  const clearSearch = useCallback(() => {
    searchSeqRef.current += 1;
    setSearchLoading(false);
    setSearchResults([]);
    setSearchErrorKey(null);
    setSearchSource(null);
    setSearchQuery('');
  }, []);

  const clearError = useCallback(() => setErrorKey(null), []);

  const refresh = useCallback(async () => {
    await load(false, true);
  }, [load]);

  return {
    state,
    canControl,
    role: state?.role ?? null,
    apiConnected,
    loading,
    errorKey,
    actionBusy,
    refresh,
    control,
    positionMs,
    playlist,
    playlistLoading,
    playlistErrorKey,
    loadPlaylist,
    searchLoading,
    searchErrorKey,
    searchResults,
    searchSource,
    searchQuery,
    search,
    clearSearch,
    clearError,
  };
}
