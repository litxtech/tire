import {
  LiveKitRoom,
  VideoTrack,
  useConnectionState,
  useTracks,
} from '@livekit/react-native';
import {
  ConnectionState,
  Track,
  VideoQuality,
  type RemoteTrackPublication,
  type RoomOptions,
} from 'livekit-client';
import {
  type ComponentProps,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AppState,
  Dimensions,
  Platform,
  StyleSheet,
  View,
  type ViewInstance,
} from 'react-native';
import { evictLiveTokens, requestLiveToken, resolveLiveToken } from './liveStore';
import type { LiveRoom, LiveToken } from './types';

/** Kart sabitlenmeden önce bekleme: hızlı geçişlerde bağlantı açmamak için. */
const ARM_DELAY_MS = 420;
/** Öteki kartın bağlantısını bırakması için tanınan tek bekleme. */
const CLAIM_WAIT_MS = 700;
/** Bu kadar sürede bağlanmazsa boşuna pil yakma; tek taze deneme yapılır. */
const CONNECT_BUDGET_MS = 5000;
/** Kart kaydırılıp göz önünden düştüğünde bağlantı da düşer. */
const SCREEN_WATCH_MS = 2000;
/** Arka planda geçen saniyeler önizleme değildir; ekleme payı kadar tolerans. */
const OFF_SCREEN_TOLERANCE = 0.2;
/** Art arda bu kadar kaçırma olmadan akış kesilmez (sekme animasyonu payı). */
const OFF_SCREEN_MISSES = 2;

/**
 * Küçük yüzey, düşük katman: `adaptiveStream` görüntülenen kartın boyutunu
 * ölçüp ona göre katman ister; üzerine bir de en düşük simulcast katmanı
 * işaretlenir. Ses ve ekran paylaşımı abonelikten düşürülür (bkz. PreviewFaces).
 */
const previewRoomOptions: RoomOptions = {
  adaptiveStream: true,
  dynacast: false,
  stopLocalTrackOnUnpublish: true,
};

/** Aynı anda tek akış taşınır; ikinci istek gelirse kart kapağında kalır. */
let previewOwner: symbol | null = null;

const FILL = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

interface PreviewSession {
  token: LiveToken;
  /** Aynı odanın yeniden denenmesi LiveKitRoom'u gerçekten yeniden bağlar. */
  nonce: number;
}

function useAppForeground(): boolean {
  const [active, setActive] = useState(() =>
    Platform.OS === 'web' ? true : AppState.currentState === 'active'
  );
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const sub = AppState.addEventListener('change', (status) => {
      setActive(status === 'active');
    });
    return () => sub.remove();
  }, []);
  return active;
}

/**
 * Izgaranın içindeki sessiz canlı yayın önizlemesi.
 *
 * Üç kural yükü sınırlar: yalnızca `active` denilen kart bağlanır, ses ve görüntü
 * dışı katmanlar abonelikten düşürülür, kart ekran dışına kayınca veya uygulama
 * arka plana düşünce bağlantı anında sökülür. `join_live` hiç çağrılmaz, yani
 * önizleme izleyici sayısına yazılmaz. Sahneyle aynı kimlik iki kez çakışmasın
 * diye şerit, yayına geçişten hemen önce sönmüş olur.
 */
export function LivePreview({ live, active }: { live: LiveRoom; active: boolean }) {
  const [session, setSession] = useState<PreviewSession | null>(null);
  const [onScreen, setOnScreen] = useState(true);
  const surfaceRef = useRef<ViewInstance | null>(null);
  const ownerRef = useRef<symbol | null>(null);
  const attemptRef = useRef(0);
  const gaveUpRef = useRef(false);
  const connectedRef = useRef(false);
  const foreground = useAppForeground();
  const liveId = live.liveId;

  const claim = useCallback(() => {
    if (previewOwner) return null;
    const stamp = Symbol('live-preview');
    previewOwner = stamp;
    ownerRef.current = stamp;
    return stamp;
  }, []);

  const drop = useCallback(() => {
    const stamp = ownerRef.current;
    if (stamp && previewOwner === stamp) previewOwner = null;
    ownerRef.current = null;
  }, []);

  const shut = useCallback(() => {
    drop();
    setSession(null);
  }, [drop]);

  // Kart görünür değilken akış indirmenin alemi yok: ölçüm yalnızca önizleme
  // istenirken yapılır, kart tekrar göz önüne gelince bağlantı kendine gelir.
  useEffect(() => {
    if (!active) return undefined;
    let misses = 0;
    const watch = setInterval(() => {
      const node = surfaceRef.current;
      if (!node?.measureInWindow) return;
      node.measureInWindow((x, y, width, height) => {
        const screen = Dimensions.get('window');
        const overlapY = Math.min(y + height, screen.height) - Math.max(y, 0);
        const overlapX = Math.min(x + width, screen.width) - Math.max(x, 0);
        const shown =
          width > 0 &&
          height > 0 &&
          overlapX > 0 &&
          overlapY / height >= OFF_SCREEN_TOLERANCE;
        if (shown) {
          misses = 0;
          setOnScreen(true);
          return;
        }
        misses += 1;
        if (misses >= OFF_SCREEN_MISSES) setOnScreen(false);
      });
    }, SCREEN_WATCH_MS);
    return () => clearInterval(watch);
  }, [active]);

  // Kart sabit kalırsa bağlantı kurulur; kaydırma, dokunuş, odağını yitirme ve
  // arka plana düşme aynı anda söner.
  useEffect(() => {
    if (!active || !foreground || !onScreen || gaveUpRef.current) return undefined;
    let cancelled = false;
    let waiter: ReturnType<typeof setTimeout> | null = null;

    const connect = async () => {
      if (cancelled) return;
      if (!claim()) {
        waiter = setTimeout(() => void connect(), CLAIM_WAIT_MS);
        return;
      }
      if (cancelled) {
        drop();
        return;
      }
      try {
        const token = await resolveLiveToken(liveId);
        if (cancelled) {
          drop();
          return;
        }
        attemptRef.current = 0;
        connectedRef.current = false;
        setSession({ token, nonce: Date.now() });
      } catch {
        // Anahtar alınamazsa kart kapağıyla kalır; kullanıcı dokununca tekrar denenir.
        drop();
      }
    };

    const arm = setTimeout(() => void connect(), ARM_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(arm);
      if (waiter) clearTimeout(waiter);
      shut();
    };
  }, [active, claim, drop, foreground, liveId, onScreen, shut]);

  // Bağlanmazsa bir kez taze anahtarla dene; o da olmazsa bu kart pes eder.
  useEffect(() => {
    if (!session) return undefined;
    const budget = setTimeout(() => {
      if (connectedRef.current) return;
      if (attemptRef.current > 0) {
        gaveUpRef.current = true;
        shut();
        return;
      }
      attemptRef.current += 1;
      evictLiveTokens([liveId]);
      void requestLiveToken(liveId)
        .then((token) => {
          connectedRef.current = false;
          setSession({ token, nonce: Date.now() });
        })
        .catch(() => {
          gaveUpRef.current = true;
          shut();
        });
    }, CONNECT_BUDGET_MS);
    return () => clearTimeout(budget);
  }, [liveId, session, shut]);

  return (
    <View ref={surfaceRef} pointerEvents="none" style={FILL}>
      {session ? (
        <LiveKitRoom
          key={`${liveId}:${session.nonce}`}
          serverUrl={session.token.url}
          token={session.token.token}
          connect
          audio={false}
          video={false}
          options={previewRoomOptions}
          onConnected={() => {
            connectedRef.current = true;
          }}
          onDisconnected={() => shut()}
          onError={() => shut()}
        >
          <PreviewFaces live={live} />
        </LiveKitRoom>
      ) : null}
    </View>
  );
}

/** Şerit kartının taşıyabileceği en küçük görüntü katmanı. */
type CameraRef = ReturnType<typeof useTracks>[number];
type FaceRef = NonNullable<ComponentProps<typeof VideoTrack>['trackRef']>;

function publicationOf(ref: CameraRef): RemoteTrackPublication | undefined {
  return ref.publication as RemoteTrackPublication | undefined;
}

/** Yüze sahip katılmış camera referansları; yer tutucular elenir. */
function pickFaces(live: LiveRoom, refs: CameraRef[]): CameraRef[] {
  const attached = (ref: CameraRef | undefined) => {
    if (!ref) return false;
    const publication = publicationOf(ref);
    return !!publication?.track && publication.isMuted !== true;
  };
  const byIdentity = (identity: string | null) =>
    identity ? refs.find((ref) => ref.participant.identity === identity) : undefined;
  const host = byIdentity(live.hostId);
  const out: CameraRef[] = attached(host) ? [host as CameraRef] : [];
  if (live.onCamera > 1) {
    let guest = byIdentity(live.cohostId);
    if (!attached(guest)) {
      guest = refs.find((ref) => ref.participant.identity !== live.hostId && attached(ref));
    }
    if (attached(guest) && guest !== host) out.push(guest as CameraRef);
  }
  return out;
}

function PreviewFaces({ live }: { live: LiveRoom }) {
  const connectionState = useConnectionState();
  const cameraRefs = useTracks([Track.Source.Camera]);
  const otherRefs = useTracks([
    Track.Source.Microphone,
    Track.Source.ScreenShare,
    Track.Source.ScreenShareAudio,
    Track.Source.Unknown,
  ]);
  const faces = useMemo(() => pickFaces(live, cameraRefs), [cameraRefs, live]);

  // Şerit konuşmaz: ses, ekran paylaşımı ve tanımadığımız katmanlar abonelikten
  // düşürülür. Otomatik abonelik kapatılamadığı için bu süpürme şarttır.
  useEffect(() => {
    if (connectionState !== ConnectionState.Connected) return undefined;
    for (const ref of otherRefs) {
      const publication = publicationOf(ref);
      if (!publication || publication.isSubscribed !== true) continue;
      try {
        publication.setSubscribed(false);
      } catch {
        // Zaten düşmüş bir abonelik için ısrar edilmez.
      }
    }
    return undefined;
  }, [connectionState, otherRefs]);

  // Abonelik yalnızca yüzlere: en düşük simulcast katmanı istenir ki küçük kart
  // için tam akış inmesin.
  useEffect(() => {
    if (connectionState !== ConnectionState.Connected) return undefined;
    for (const ref of faces) {
      const publication = publicationOf(ref);
      if (!publication) continue;
      try {
        if (publication.isSubscribed !== true) publication.setSubscribed(true);
        publication.setVideoQuality(VideoQuality.LOW);
      } catch {
        // Katmansız (simulcast'siz) yayında ayar yoksa görüntü yine de akar.
      }
    }
    return undefined;
  }, [connectionState, faces]);

  // Görüntü yoksa kapak çizilmeye devam eder; boş siyah kutu gösterilmez.
  if (!faces.length) return null;

  return (
    <View pointerEvents="none" style={FILL}>
      <View style={faces.length > 1 ? styles.stack : styles.single}>
        {faces.map((ref, index) => (
          <View key={ref.participant.identity ?? `face-${index}`} style={styles.face}>
            <VideoTrack
              trackRef={ref as unknown as FaceRef}
              style={StyleSheet.absoluteFill}
              objectFit="cover"
              mirror={false}
              zOrder={0}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  single: {
    ...FILL,
  },
  stack: {
    ...FILL,
    flexDirection: 'column',
    gap: 2,
  },
  face: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: 'rgba(0,0,0,0.28)',
  },
});
