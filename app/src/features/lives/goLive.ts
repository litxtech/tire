import { router } from 'expo-router';
import { startLive } from './api';
import { ingestLiveRoom, setMyLive, warmLiveToken } from './liveStore';
import type { LiveRoom } from './types';

/** LiveKit yolunda oda kimliği rota parametresidir. */
export const LIVE_ROUTE = '/live';
/** Yayın açma ekranı: başlık, açıklama ve önizleme burada hazırlanır. */
export const GO_LIVE_ROUTE = '/live/go';

export interface GoLiveDraft {
  title?: string;
  description?: string;
}

export function liveHref(liveId: string): string {
  return `${LIVE_ROUTE}/${liveId}`;
}

/**
 * Yayına gider. Geçiş animasyonu başladığı anda anahtar da yola çıkar:
 * önbellekte yoksa tek bir round-trip ekran açılırken tamamlanır, sahne
 * bağlantıyı bekletmeden kurar.
 */
export function openLive(room: LiveRoom | { liveId: string }): void {
  warmLiveToken(room.liveId);
  router.push({ pathname: '/live/[id]', params: { id: room.liveId } });
}

/** Yayın açma ekranını açar; kullanıcı buradan tek tuşla yayına girer. */
export function openGoLive(): void {
  router.push(GO_LIVE_ROUTE);
}

/**
 * Yayını açar ve sahneyi bekletmeden eder: oda sunucudan gelir gelmez
 * belleğe yazılır ve anahtarı istenir, sahne token'ı hazır ya da yolda
 * bulur. Liste kendi yayınını değil yabancı yayınları taşır; kendi kartı
 * "Yayınım" düğmesidir.
 */
export async function startAndEnterLive(draft?: GoLiveDraft): Promise<LiveRoom> {
  const room = await startLive(draft?.title, draft?.description);
  ingestLiveRoom(room);
  setMyLive(room);
  warmLiveToken(room.liveId);
  openLive(room);
  return room;
}
