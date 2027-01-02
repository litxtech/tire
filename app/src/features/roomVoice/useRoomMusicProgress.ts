import { useEffect, useState } from 'react';
import type { RoomMusicState } from './musicApi';

/**
 * Çalma konumunu yarım saniyede bir yeniden hesaplar; ilerleme çubuğu ve
 * "0:42 / 3:10" yazısı sunucu saatine göre akar. Sunucu durumu değişmediğinde
 * ekstra ağ isteği yapılmaz.
 */
export function useRoomMusicProgress(
  positionMs: () => number,
  state: RoomMusicState | null,
  active = true
): { positionMs: number; durationMs: number | null } {
  const [nowMs, setNowMs] = useState(() => positionMs());
  const videoId = state?.video_id ?? null;
  const revision = state?.revision ?? 0;
  const isPlaying = state?.is_playing === true;

  useEffect(() => {
    if (!active || !videoId) return undefined;
    const tick = () => setNowMs(positionMs());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 500);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [active, positionMs, videoId, revision, isPlaying]);

  const durationMs =
    state?.duration_seconds && state.duration_seconds > 0
      ? state.duration_seconds * 1000
      : null;
  const bounded = durationMs !== null ? Math.min(nowMs, durationMs) : nowMs;
  return { positionMs: Math.max(0, bounded), durationMs };
}

export function formatMusicTime(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
