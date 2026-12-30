import type * as ExpoAudio from 'expo-audio';
import {
  dismissNativeRingingCall,
  getNativeRingingCallId,
} from '../../../modules/sigo-call-notifications';

export { dismissNativeRingingCall, getNativeRingingCallId };

export type CallToneKind = 'ringtone' | 'ringback';
type AudioRuntime = typeof ExpoAudio;
type NativePlayer = ExpoAudio.AudioPlayer;

/**
 * Çağrı sesleri (zil / geri arama) tek yerde yönetilir. expo-audio eski
 * derlemelerde bulunmayabileceği için tembel yüklenir; yoksa çağrı akışı sessiz
 * sürer. Ses dosyaları kesintisiz döngü için üretilmiştir.
 *
 * Zil sesi kullanıcı butona basana (kabul/reddet) veya çağrı sonlanana kadar
 * sürer; uygulama arka plana alınınca kesilmez. Android'de native tam ekran
 * bildirimi zili çalıyorsa JS tarafı ikinci kez çalmaz (çağıran CallTones
 * `getNativeRingingCallId` ile kontrol eder).
 */
const SOURCES: Record<CallToneKind, number> = {
  ringtone: require('../../../assets/sounds/ringtone.wav'),
  ringback: require('../../../assets/sounds/ringback.wav'),
};

let runtimePromise: Promise<AudioRuntime | null> | null = null;
let audioModePromise: Promise<void> | null = null;
const players = new Map<CallToneKind, NativePlayer>();
let playToken = 0;

function loadRuntime(): Promise<AudioRuntime | null> {
  if (!runtimePromise) {
    runtimePromise = import('expo-audio').catch(() => null);
  }
  return runtimePromise;
}

/**
 * Ses modu her zil başlangıcında tazelenir: önceki görüşmede LiveKit ses
 * oturumu farklı bir yol (hoparlör/kulaklık) bırakmış olabilir. Çağrı kabul
 * edilirken bu çağrı tamamlanmadan LiveKit ses oturumu başlatılmaz
 * (`stopCallTonesAndWait`), aksi halde MODE_NORMAL ayarı görüşmenin ses yolunu
 * bozabilir.
 */
async function prepareAudioMode(audio: AudioRuntime): Promise<void> {
  const run = audio
    .setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    })
    .then(() => undefined)
    .catch(() => undefined);
  audioModePromise = run;
  try {
    await run;
  } finally {
    if (audioModePromise === run) audioModePromise = null;
  }
}

export async function playCallTone(kind: CallToneKind): Promise<void> {
  const token = ++playToken;
  const audio = await loadRuntime();
  if (!audio || token !== playToken) return;

  await prepareAudioMode(audio);
  if (token !== playToken) return;

  let player = players.get(kind);
  if (!player) {
    try {
      player = audio.createAudioPlayer(SOURCES[kind]);
      player.loop = true;
      player.volume = 1;
      players.set(kind, player);
    } catch {
      return;
    }
  }

  for (const [otherKind, other] of players) {
    if (otherKind !== kind) {
      try {
        other.pause();
      } catch {
        // Oynatıcı zaten kapanmışsa yok sayılır.
      }
    }
  }

  // Zil çalarken kabul edildiyse (token değişti) oynatıcıyı hemen bırak.
  if (token !== playToken) {
    releasePlayer(kind, player);
    return;
  }

  try {
    await player.seekTo(0);
  } catch {
    // Yükleme henüz bitmediyse oynatıcı hazır olduğunda baştan çalar.
  }
  if (token !== playToken) {
    releasePlayer(kind, player);
    return;
  }
  try {
    player.play();
  } catch {
    // Oynatma başlatılamazsa izleyen tur (nudge) yeniden dener.
  }
}

/**
 * Döngü beklenmedik biçimde duraklarsa (ses odağı kaybı, sistem kesintisi)
 * zili yeniden başlatır. Çağrı sonlanınca etki temizliği intervali kaldırır.
 */
export function nudgeCallTone(kind: CallToneKind): void {
  const player = players.get(kind);
  if (!player) return;
  try {
    if (!player.playing) player.play();
  } catch {
    // Sonraki tur yeniden dener.
  }
}

function releasePlayer(kind: CallToneKind, player: NativePlayer): void {
  if (players.get(kind) === player) players.delete(kind);
  try {
    player.pause();
  } catch {
    // Yok sayılır.
  }
  try {
    player.remove();
  } catch {
    // Yok sayılır.
  }
}

function disposePlayers(): void {
  for (const [kind, player] of [...players]) {
    releasePlayer(kind, player);
  }
}

/** Zili/geri arama sesini hemen durdurur ve oynatıcıları serbest bırakır. */
export function stopCallTones(): void {
  playToken += 1;
  disposePlayers();
}

/**
 * Zili durdurur ve süren ses modu/oynatma hazırlığının bitmesini bekler.
 * Kabul akışında LiveKit ses oturumundan önce çağrılır.
 */
export async function stopCallTonesAndWait(): Promise<void> {
  playToken += 1;
  disposePlayers();
  const pending = audioModePromise;
  if (pending) {
    try {
      await pending;
    } catch {
      // Yok sayılır.
    }
    disposePlayers();
  }
}

// ---------------------------------------------------------------------------
// Susturma durumu: kullanıcı butona bastığı anda zil ekran/bildirim üzerinden
// uygulanan eylemden bağımsız olarak kesilir ve yeni çağrı gelene kadar susar.
// ---------------------------------------------------------------------------
let silencedCallId: string | null = null;
const silenceListeners = new Set<() => void>();

function normalizeCallId(callId: string | null | undefined): string {
  return typeof callId === 'string' ? callId.trim() : '';
}

export function silenceCallTone(callId: string | null | undefined): void {
  const id = normalizeCallId(callId);
  if (!id || silencedCallId === id) return;
  silencedCallId = id;
  silenceListeners.forEach((listener) => listener());
}

export function resumeCallTone(callId: string | null | undefined): void {
  const id = normalizeCallId(callId);
  if (!id || silencedCallId !== id) return;
  silencedCallId = null;
  silenceListeners.forEach((listener) => listener());
}

export function getSilencedCallToneId(): string | null {
  return silencedCallId;
}

export function subscribeCallToneSilence(listener: () => void): () => void {
  silenceListeners.add(listener);
  return () => {
    silenceListeners.delete(listener);
  };
}
