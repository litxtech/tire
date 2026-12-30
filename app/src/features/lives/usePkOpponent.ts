import { useEffect, useState } from 'react';
import { Room, RoomEvent, Track, type RemoteTrackPublication } from 'livekit-client';
import { fetchLiveToken } from './api';
import type { LiveCoPanel } from './LiveCoBroadcast';

type PanelTrack = LiveCoPanel['trackRef'];

export interface PkOpponentState {
  /** Rakip yayıncının kamera izi; henüz gelmediyse boş (avatar düşer). */
  trackRef: PanelTrack;
  /** Rakibin kamerası kapalı mı; yalnızca katılımcı odadayken anlamlıdır. */
  cameraOff: boolean;
  /** Rakip odaya açılan izleyici bağlantısı; PK sohbetini de buradan dinler. */
  room: Room | null;
}

const INITIAL: PkOpponentState = { trackRef: undefined, cameraOff: false, room: null };
const MAX_RETRIES = 2;
const RETRY_MS = 2_000;

interface StoredState extends PkOpponentState {
  key: string;
}

/**
 * PK kabul edilince ikinci pencere için rakip odanın yayıncısını izler.
 *
 * PK iki ayrı LiveKit odası arasında geçer; rakip görüntüsü bu odaya
 * kendiliğinden gelmez. Burada rakip odaya izleyici anahtarıyla ikinci, kısa
 * ömürlü bir bağlantı açılır (yayın yapılmaz, yalnızca rakip yayıncının
 * kamerası dinlenir). Maç bitince, rakip yayından çıkınca ya da çağıran
 * `enabled`i kaldırınca bağlantı hemen düşer; sahne tek yüze döner.
 */
export function usePkOpponent(args: {
  liveId: string | null;
  hostId: string | null;
  enabled: boolean;
}): PkOpponentState {
  const { liveId, hostId, enabled } = args;
  const active = enabled && !!liveId && !!hostId;
  const key = `${liveId ?? ''}:${hostId ?? ''}`;
  const [stored, setStored] = useState<StoredState | null>(null);

  useEffect(() => {
    if (!active || !liveId || !hostId) return undefined;
    let cancelled = false;
    let room: Room | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;

    const sync = (target: Room) => {
      if (cancelled) return;
      const participant = target.remoteParticipants.get(hostId);
      let camera: RemoteTrackPublication | null = null;
      participant?.trackPublications.forEach((publication) => {
        if (publication.source === Track.Source.Camera) {
          camera = publication as RemoteTrackPublication;
        }
      });
      const pub = camera as RemoteTrackPublication | null;
      const hasVideo = !!pub?.track && pub.isMuted !== true;
      setStored({
        key,
        trackRef:
          hasVideo && participant && pub
            ? ({ participant, publication: pub, source: Track.Source.Camera } as unknown as PanelTrack)
            : undefined,
        cameraOff: !!participant && (!pub || pub.isMuted === true),
        room: target,
      });
    };

    const open = async (): Promise<void> => {
      try {
        const token = await fetchLiveToken(liveId);
        if (cancelled) return;
        const next = new Room({
          adaptiveStream: true,
          singlePeerConnection: false,
          dynacast: false,
        });
        room = next;
        const onChange = () => sync(next);
        next.on(RoomEvent.TrackSubscribed, onChange);
        next.on(RoomEvent.TrackUnsubscribed, onChange);
        next.on(RoomEvent.TrackPublished, onChange);
        next.on(RoomEvent.TrackUnpublished, onChange);
        next.on(RoomEvent.TrackMuted, onChange);
        next.on(RoomEvent.TrackUnmuted, onChange);
        next.on(RoomEvent.ParticipantConnected, onChange);
        next.on(RoomEvent.ParticipantDisconnected, onChange);
        await next.connect(token.url, token.token);
        if (cancelled) {
          await next.disconnect().catch(() => undefined);
          return;
        }
        sync(next);
      } catch {
        if (cancelled) return;
        if (attempts < MAX_RETRIES) {
          attempts += 1;
          retryTimer = setTimeout(() => {
            retryTimer = null;
            void open();
          }, RETRY_MS * attempts);
        }
      }
    };
    void open();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (room) {
        room.removeAllListeners();
        void room.disconnect().catch(() => undefined);
      }
    };
  }, [active, hostId, key, liveId]);

  // Hedef değişince eski bağlantının verisi gösterilmez; bağlantı kapalıyken
  // de boş durum döner (efekt içinde senkron durum yazılmaz).
  if (!active || !stored || stored.key !== key) return INITIAL;
  return { trackRef: stored.trackRef, cameraOff: stored.cameraOff, room: stored.room };
}
