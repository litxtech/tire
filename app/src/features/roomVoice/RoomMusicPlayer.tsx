import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { WebView as RNWebView, type WebViewProps } from 'react-native-webview';
import { loadAudioRuntime } from '@/features/messages/audioRuntime';
import { roomMusicPlayerReferer, roomMusicPlayerUrl, type RoomMusicState } from './musicApi';

type WebViewInstance = InstanceType<typeof RNWebView>;
const WebView = RNWebView as unknown as new (props: WebViewProps) => WebViewInstance;

/** Konuşma sırasında şarkı sesi bu seviyeye kısılır (yüzde 0-100). */
export const MUSIC_DUCK_VOLUME = 16;
const SYNC_INTERVAL_MS = 4_000;
const BUFFERING_RETRY_MS = 1_600;

interface RoomMusicPlayerProps {
  state: RoomMusicState | null;
  /** O anda odada biri (yerel ya da uzak) mikrofondan konuşuyor mu? */
  ducked: boolean;
  /** Sunucu saatine göre güncel konum (ms). */
  positionMs: () => number;
  /** YouTube görüntüsü görünür pencere içinde oynasın mı? (varsayılan: gizli ses) */
  visible?: boolean;
  /** Ses tamamen kısılsın mı? (kullanıcı sesi kapatıysa veya aktif müzik yoksa) */
  muted?: boolean;
  /** Görünür oynatıcıda dış kapsayıcı stili. */
  style?: StyleProp<ViewStyle>;
  /** Parça doğal bitişe ulaştığında çağrılır (yalnız kontrol yetkili istemci ilerletir). */
  onEnded?: () => void;
  /** YouTube gömme oynatma hatası (ör. gömme kapalı video). */
  onPlaybackError?: (code: string) => void;
}

function effectiveMusicVolume(ducked: boolean, muted: boolean): number {
  if (muted) return 0;
  return ducked ? MUSIC_DUCK_VOLUME : 100;
}

/**
 * YouTube IFrame oynatıcısı.
 *
 * Oynatıcı sayfası Worker'dan gerçek bir HTTPS adresi olarak yüklenir
 * (`roomMusicPlayerUrl`); youtube.com iframe isteği geçerli Referer taşır.
 * WebView bir kez açılır ve şarkı değişimlerinde yeniden yüklenmez; sonraki
 * parçalar `loadVideoById` ile aynı oynatıcı içinde açılır. Böylece ilk açılış
 * dışındaki geçişler hızlıdır. Parça yokken de oynatıcı önceden hazırlanabilir
 * (prewarm): YouTube IFrame API'si arka planda yüklenir, ilk şarkı seçildiğinde
 * yalnızca video yüklenir.
 *
 * Her cihaz aynı videoyu gömülü YouTube oynatıcısında açar; ortak durum (video,
 * oynat/duraklat, konum, revizyon) ve sunucu saatiyle senkronlanır. Alıcı
 * cihaz oynatıcıyı kaydırırsa 4 saniyede bir yapılan hafif `sync` komutu
 * yalnızca belirgin sapmada (>2.2 sn) konumu düzeltir; böylece sürekli seek
 * yapıp takılmaz ama geride kalınca da yakalar. Dış ses oturumu oynatıcıyı
 * duraklatırsa (ör. mikrofon açılışı) kısa bir gecikmeyle çalma yeniden
 * başlatılır. `muted` true iken ses 0'a alınır.
 */
export function RoomMusicPlayer(props: RoomMusicPlayerProps) {
  if (Platform.OS === 'web') return null;
  return <RoomMusicPlayerInner {...props} />;
}

function RoomMusicPlayerInner({
  state,
  ducked,
  positionMs,
  visible = false,
  muted = false,
  style,
  onEnded,
  onPlaybackError,
}: RoomMusicPlayerProps) {
  const webRef = useRef<WebViewInstance | null>(null);
  const lastSignatureRef = useRef<string | null>(null);
  const lastVideoRef = useRef<string | null>(null);
  const lastVolumeRef = useRef<number | null>(null);
  const endedRef = useRef(false);
  const bufferingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const interruptRetriesRef = useRef(0);
  const onEndedRef = useRef(onEnded);
  const onErrorRef = useRef(onPlaybackError);
  const stateRef = useRef(state);
  const positionMsRef = useRef(positionMs);
  const duckedRef = useRef(ducked);
  const mutedRef = useRef(muted);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    onEndedRef.current = onEnded;
  }, [onEnded]);
  useEffect(() => {
    onErrorRef.current = onPlaybackError;
  }, [onPlaybackError]);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  useEffect(() => {
    positionMsRef.current = positionMs;
  }, [positionMs]);
  useEffect(() => {
    duckedRef.current = ducked;
  }, [ducked]);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  // iOS'ta sessize alma anahtarı açıkken de müzik duyulsun. Sesli salonda
  // oynatıcı zaten `muted` olduğundan oradaki ses oturumuna dokunulmaz.
  useEffect(() => {
    if (muted) return undefined;
    let cancelled = false;
    void loadAudioRuntime().then((runtime) => {
      if (cancelled || !runtime) return;
      void runtime.setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
    });
    return () => {
      cancelled = true;
    };
  }, [muted]);

  // WebView adresi bir kez kurulur; video yükleme komutla yapılır. Nesne
  // referansı sabit tutulur: her çizimde yeni `source` verilmez.
  const playerUri = useMemo(
    () => roomMusicPlayerUrl('', 0, false, 100),
    []
  );
  const playerSource = useMemo(
    () => ({ uri: playerUri, headers: { Referer: roomMusicPlayerReferer() } }),
    [playerUri]
  );

  const send = useCallback((cmd: Record<string, unknown>) => {
    const ref = webRef.current;
    if (!ref) return;
    try {
      ref.injectJavaScript(
        `window.__sigoMusicCommand && window.__sigoMusicCommand(${JSON.stringify(cmd)}); true;`
      );
    } catch {
      // WebView henüz hazır değilse sonraki senkron denemesi tekrar yollar.
    }
  }, []);

  // Revizyon/oynatma durumu değişince sunucudaki konuma senkronla.
  useEffect(() => {
    if (!ready) return;
    const current = stateRef.current;
    const volume = effectiveMusicVolume(ducked, muted);
    if (!current?.video_id) {
      if (lastVideoRef.current) {
        lastVideoRef.current = null;
        lastSignatureRef.current = null;
        lastVolumeRef.current = null;
        endedRef.current = false;
        send({ func: 'stop' });
      }
      return;
    }
    const signature = `${current.video_id}:${current.revision}:${current.is_playing ? '1' : '0'}`;
    if (lastSignatureRef.current !== signature) {
      lastSignatureRef.current = signature;
      lastVideoRef.current = current.video_id;
      endedRef.current = false;
      const startSeconds = Math.max(0, positionMsRef.current() / 1000);
      send({
        func: current.is_playing ? 'play' : 'pause',
        videoId: current.video_id,
        start: startSeconds,
        volume,
      });
      lastVolumeRef.current = volume;
      return;
    }
    if (lastVolumeRef.current !== volume) {
      lastVolumeRef.current = volume;
      send({ func: 'volume', volume });
    }
  }, [ready, state?.revision, state?.is_playing, state?.video_id, ducked, muted, send]);

  // İlk hazır oluşta ses seviyesini garanti altına al.
  useEffect(() => {
    if (!ready) return;
    const volume = effectiveMusicVolume(duckedRef.current, mutedRef.current);
    if (lastVolumeRef.current !== volume) {
      lastVolumeRef.current = volume;
      send({ func: 'volume', volume });
    }
  }, [ready, ducked, muted, send]);

  // Periyodik hafif hizalanma: alıcı geride kaldıysa yakalar, normalde dokunmaz.
  useEffect(() => {
    if (!ready) return undefined;
    const timer = setInterval(() => {
      const current = stateRef.current;
      if (!current?.video_id) return;
      send({
        func: 'sync',
        videoId: current.video_id,
        start: Math.max(0, positionMsRef.current() / 1000),
        playing: current.is_playing,
        volume: effectiveMusicVolume(duckedRef.current, mutedRef.current),
      });
    }, SYNC_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [ready, send]);

  useEffect(
    () => () => {
      if (bufferingTimerRef.current) clearTimeout(bufferingTimerRef.current);
    },
    []
  );

  const requestSync = useCallback(() => {
    const current = stateRef.current;
    if (!current?.video_id) return;
    send({
      func: 'sync',
      videoId: current.video_id,
      start: Math.max(0, positionMsRef.current() / 1000),
      playing: current.is_playing,
      volume: effectiveMusicVolume(duckedRef.current, mutedRef.current),
    });
  }, [send]);

  const handleMessage = useCallback(
    (event: { nativeEvent: { data: string } }) => {
      const raw = String(event.nativeEvent?.data ?? '');
      if (raw === 'ready') {
        setReady(true);
        return;
      }
      if (raw.startsWith('ytstate:')) {
        const code = Number(raw.slice('ytstate:'.length));
        if (code === 3 || (code === 2 && stateRef.current?.is_playing && !mutedRef.current)) {
          // Arabellek (3) ya da dış ses oturumu kesmesi (2: mikrofon açılınca
          // sistemin oynatıcıyı duraklatması) durumunda kısa süre sonra hafif
          // bir hizalama komutuyla çalmayı sürdür. Kesintide artan aralıkla
          // denenir; `sync` zaten oynatıcıyı duraklatıldıysa yeniden başlatır.
          if (bufferingTimerRef.current) clearTimeout(bufferingTimerRef.current);
          const attempt = code === 2 ? Math.min(++interruptRetriesRef.current, 4) : 1;
          const delay = code === 2 ? 600 * attempt : BUFFERING_RETRY_MS;
          bufferingTimerRef.current = setTimeout(() => {
            bufferingTimerRef.current = null;
            if (stateRef.current?.is_playing && !mutedRef.current) requestSync();
          }, delay);
        } else if (code === 1) {
          interruptRetriesRef.current = 0;
          if (bufferingTimerRef.current) {
            clearTimeout(bufferingTimerRef.current);
            bufferingTimerRef.current = null;
          }
        } else if (code === 0 && !endedRef.current) {
          interruptRetriesRef.current = 0;
          endedRef.current = true;
          onEndedRef.current?.();
        }
        return;
      }
      if (raw.startsWith('yterror:')) {
        const code = raw.slice('yterror:'.length);
        onErrorRef.current?.(code);
      }
    },
    [requestSync]
  );

  const handleError = useCallback(() => {
    onErrorRef.current?.('webview');
  }, []);

  // react-native-webview, yerel görünümü İÇERİDEKİ WebView'a ekler; gönderilen
  // `style` de dıştaki kapsayıcıya değil, içteki WebView'a uygulanır. Dıştaki
  // kapsayıcı ise kütüphanenin varsayılan `flex: 1` stiliyle normal akışta bir
  // flex çocuğu olarak yer alır. Bu yüzden mutlak konumlandırma (gizli 2x2
  // oynatıcı / görünür video alanı) burada, kendi sarmalayıcı View'ımıza
  // verilir; aksi hâlde sesli salonun kök sütununda içerikle 50/50 bölüşüp
  // ekranın alt yarısını boş bırakıyordu.
  return (
    <View
      pointerEvents="none"
      style={visible ? [styles.visiblePlayer, style] : styles.hiddenPlayer}
    >
      <WebView
        ref={webRef}
        source={playerSource}
        style={[styles.webViewFill, { backgroundColor: visible ? '#000' : 'transparent' }]}
        pointerEvents="none"
        scrollEnabled={false}
        bounces={false}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        allowsPictureInPictureMediaPlayback={false}
        allowsFullscreenVideo={false}
        javaScriptEnabled
        domStorageEnabled
        originWhitelist={['*']}
        onMessage={handleMessage}
        onError={handleError}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hiddenPlayer: {
    position: 'absolute',
    width: 2,
    height: 2,
    opacity: 0.01,
    bottom: 0,
    end: 0,
    zIndex: -1,
  },
  visiblePlayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 1,
    zIndex: 0,
    backgroundColor: '#000',
  },
  webViewFill: {
    flex: 1,
  },
});
