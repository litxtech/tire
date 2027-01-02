import { env } from '@/config/env';
import { mediaApiFetch } from '@/services/apiClient';
import { ApiError } from '@/services/errors';

/**
 * Grup müziği istemcisi: ortak çalma durumu ve çalma listesi Worker'daki R2
 * kaydından okunur; şarkı başlatma/duraklatma/sıra değiştirme yalnız grup
 * lideri veya moderatörü tarafından Worker üzerinden yapılır (yetki sunucuda
 * doğrulanır).
 */

export interface RoomMusicTrack {
  video_id: string;
  title: string;
  author: string;
  thumbnail: string;
  duration_seconds: number | null;
}

export interface RoomMusicState {
  conversation_id: string;
  video_id: string | null;
  title: string;
  author: string;
  thumbnail: string;
  duration_seconds: number | null;
  is_playing: boolean;
  position_ms: number;
  playing_since: number | null;
  current_position_ms: number;
  updated_at: string | null;
  updated_by: string | null;
  revision: number;
  playlist_count: number;
  playlist_revision: number;
  current_index: number;
  /** Çalma listesi bitince başa sarılsın mı? Kapalıyken son parçada müzik kapanır. */
  repeat: boolean;
  /** Lider "Herkese aç" dedikçe artar; artış görülünce müzik tüm cihazlarda açılır. */
  listeners_revision: number;
  server_now: number;
  role: string | null;
  can_control: boolean;
}

export interface RoomMusicStateResponse {
  state: RoomMusicState;
  youtube_api_connected: boolean;
}

export interface RoomMusicPlaylistResponse extends RoomMusicStateResponse {
  playlist: RoomMusicTrack[];
}

export interface RoomMusicSearchResponse {
  conversation_id: string;
  query: string;
  tracks: RoomMusicTrack[];
  source: 'youtube_api' | 'fallback';
  youtube_api_connected: boolean;
}

export type RoomMusicControlAction =
  | 'play'
  | 'pause'
  | 'resume'
  | 'seek'
  | 'stop'
  | 'next'
  | 'prev'
  | 'play_index'
  | 'playlist_add'
  | 'playlist_remove'
  | 'playlist_move'
  | 'playlist_load_curated'
  | 'set_repeat'
  | 'enable_for_all';

export interface RoomMusicControlPayload {
  videoId?: string;
  title?: string;
  author?: string;
  durationSeconds?: number | null;
  positionMs?: number;
  index?: number;
  fromIndex?: number;
  toIndex?: number;
  fromVideoId?: string;
  fromRevision?: number;
  enabled?: boolean;
}

const MUSIC_ERROR_KEYS = {
  music_forbidden: 'roomMusic.errorForbidden',
  not_a_member: 'roomMusic.errorNotMember',
  invalid_video_id: 'roomMusic.errorInvalidVideo',
  no_track: 'roomMusic.errorNoTrack',
  query_too_short: 'roomMusic.errorQueryShort',
  youtube_unavailable: 'roomMusic.errorYoutube',
  music_unavailable: 'roomMusic.errorUnavailable',
  rate_limited: 'roomMusic.errorRateLimited',
  music_save_failed: 'roomMusic.errorUnavailable',
  playlist_full: 'roomMusic.errorPlaylistFull',
} as const;

export type RoomMusicErrorKey =
  | (typeof MUSIC_ERROR_KEYS)[keyof typeof MUSIC_ERROR_KEYS]
  | 'roomMusic.errorNetwork';

/** Worker hata kodunu kullanıcıya gösterilebilir çeviri anahtarına çevirir. */
export function roomMusicErrorKey(error: unknown): RoomMusicErrorKey {
  const raw =
    error instanceof ApiError
      ? error.message
      : error instanceof Error
        ? error.message
        : '';
  const key = raw.trim().toLowerCase();
  if (key in MUSIC_ERROR_KEYS) return MUSIC_ERROR_KEYS[key as keyof typeof MUSIC_ERROR_KEYS];
  if (key.includes('timeout') || key.includes('network') || key.includes('failed to fetch')) {
    return 'roomMusic.errorNetwork';
  }
  if (key.includes('unauthorized') || key.includes('session')) return 'roomMusic.errorNetwork';
  return 'roomMusic.errorNetwork';
}

export function fetchRoomMusicState(
  conversationId: string,
  fresh = false,
  timeoutMs = 8_000
): Promise<RoomMusicStateResponse> {
  return mediaApiFetch<RoomMusicStateResponse>(
    `/rooms/music/state?conversationId=${encodeURIComponent(conversationId)}${
      fresh ? '&fresh=1' : ''
    }`,
    { method: 'GET', timeoutMs }
  );
}

export function fetchRoomMusicPlaylist(
  conversationId: string,
  fresh = false,
  timeoutMs = 12_000
): Promise<RoomMusicPlaylistResponse> {
  return mediaApiFetch<RoomMusicPlaylistResponse>(
    `/rooms/music/playlist?conversationId=${encodeURIComponent(conversationId)}${
      fresh ? '&fresh=1' : ''
    }`,
    { method: 'GET', timeoutMs }
  );
}

export function searchRoomMusic(
  conversationId: string,
  query: string,
  timeoutMs = 20_000
): Promise<RoomMusicSearchResponse> {
  return mediaApiFetch<RoomMusicSearchResponse>('/rooms/music/search', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ conversationId, query }),
    timeoutMs,
  });
}

export function controlRoomMusic(
  conversationId: string,
  action: RoomMusicControlAction,
  payload: RoomMusicControlPayload = {},
  timeoutMs = 10_000
): Promise<RoomMusicStateResponse> {
  return mediaApiFetch<RoomMusicStateResponse>('/rooms/music/control', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ conversationId, action, ...payload }),
    timeoutMs,
  });
}

function mediaApiOrigin(): string {
  const base = env.mediaApiUrl.replace(/\/+$/, '');
  const match = /^(https?:\/\/[^/]+)/i.exec(base);
  return match ? match[1] : base;
}

/**
 * Gömülü YouTube oynatıcısını barındıran Worker sayfasının adresi. Sayfa
 * gerçek HTTPS kaynağından yüklendiği için youtube.com iframe isteği geçerli
 * Referer taşır; WebView'a ham HTML yüklemek YouTube hata 153'üne yol açıyordu.
 */
export function roomMusicPlayerUrl(
  videoId: string,
  startSeconds: number,
  shouldPlay: boolean,
  volume: number
): string {
  const start = Math.max(0, Math.round(startSeconds * 1000) / 1000);
  const vol = Math.max(0, Math.min(100, Math.round(volume)));
  const base = env.mediaApiUrl.replace(/\/+$/, '');
  const videoPart = videoId ? `&v=${encodeURIComponent(videoId)}` : '';
  return (
    `${base}/rooms/music/player?player=2${videoPart}` +
    `&start=${encodeURIComponent(String(start))}` +
    `&play=${shouldPlay ? '1' : '0'}` +
    `&volume=${encodeURIComponent(String(vol))}`
  );
}

/** Oynatıcı sayfasının yüklendiği kaynak; WebView Referer başlığı için. */
export function roomMusicPlayerReferer(): string {
  return `${mediaApiOrigin()}/`;
}
