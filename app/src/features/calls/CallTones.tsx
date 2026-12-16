import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { useCall } from './CallContext';
import { useCallPreferences } from './preferences';

type ToneKind = 'ringtone' | 'ringback';
type AudioRuntime = typeof import('expo-audio');
type NativePlayer = import('expo-audio').AudioPlayer;

/**
 * Çağrı sesleri yerel oynatıcıyla çalınır. expo-audio eski derlemelerde
 * bulunmayabileceği için modül tembel yüklenir; yoksa çağrı akışı sessiz sürer.
 * Ses dosyaları kısa döngülerdir ve döngü bitişi kesintisiz olacak şekilde üretildi.
 */
const SOURCES: Record<ToneKind, number> = {
  ringtone: require('../../../assets/sounds/ringtone.wav'),
  ringback: require('../../../assets/sounds/ringback.wav'),
};

let runtimePromise: Promise<AudioRuntime | null> | null = null;
const players = new Map<ToneKind, NativePlayer>();
let playToken = 0;

function loadRuntime(): Promise<AudioRuntime | null> {
  if (!runtimePromise) {
    runtimePromise = import('expo-audio')
      .then(async (audio) => {
        await audio
          .setAudioModeAsync({
            playsInSilentMode: true,
            shouldPlayInBackground: true,
            interruptionMode: 'doNotMix',
          })
          .catch(() => undefined);
        return audio;
      })
      .catch(() => null);
  }
  return runtimePromise;
}

async function playTone(kind: ToneKind): Promise<void> {
  const token = ++playToken;
  const audio = await loadRuntime();
  if (!audio || token !== playToken) return;

  let player = players.get(kind);
  if (!player) {
    player = audio.createAudioPlayer(SOURCES[kind]);
    player.loop = true;
    player.volume = 1;
    players.set(kind, player);
  }

  for (const [otherKind, other] of players) {
    if (otherKind !== kind) other.pause();
  }

  try {
    await player.seekTo(0);
  } catch {
    // Yükleme henüz bitmediyse oynatıcı hazır olduğunda baştan çalar.
  }
  if (token !== playToken) return;
  player.play();
}

function stopTone(): void {
  playToken += 1;
  for (const [kind, player] of players) {
    player.pause();
    player.remove();
    players.delete(kind);
  }
}

function subscribeAppState(onChange: () => void): () => void {
  const subscription = AppState.addEventListener('change', onChange);
  return () => subscription.remove();
}

function readAppState(): string {
  return AppState.currentState ?? 'unknown';
}

/**
 * Gelen çağrıda zil sesi, giden çağrıda geri arama sesi çalar.
 * Rahatsız etme açıkken veya uygulama arka plandayken ses kesilir; arka planda
 * bildirim sesini işletim sistemi yönetir.
 */
export function CallTones() {
  const { call, phase, waitingOffline } = useCall();
  const { prefs } = useCallPreferences();
  const appActive = useSyncExternalStore(subscribeAppState, readAppState) === 'active';

  const tone: ToneKind | null =
    call?.status === 'ringing' && !prefs.dnd && !waitingOffline
      ? phase === 'incoming' && prefs.ringtone
        ? 'ringtone'
        : phase === 'outgoing' && prefs.ringback
          ? 'ringback'
          : null
      : null;

  useEffect(() => {
    if (!tone || !appActive) {
      stopTone();
      return;
    }
    void playTone(tone);
    return stopTone;
  }, [appActive, tone]);

  return null;
}
