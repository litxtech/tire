/**
 * Sesli mesaj oynatma zinciri.
 *
 * Aynı anda tek oynatıcı çalışır. Bir ses doğal olarak bitince hemen sonraki
 * (daha yeni) ardışık sese tek seferlik otomatik geçiş isteği bırakılır; hedef
 * oynatıcı o an ekranda değilse kısa süre beklenir, gelince bir kez tüketilir.
 * Böylece yeniden render, kaydırma veya tekrar odaklanma zinciri yeniden
 * başlatmaz.
 */
export interface AudioPlaybackHandle {
  pause: () => void;
  isPlaying: () => boolean;
  /** Baştan oynatmayı dener; oynatıcı hazır değilse false döner. */
  autoplay: () => boolean;
}

const AUTOPLAY_PENDING_TTL_MS = 4000;

const handles = new Map<string, AudioPlaybackHandle>();
let pendingNextId: string | null = null;
let pendingTimer: ReturnType<typeof setTimeout> | null = null;

function clearPendingTimer() {
  if (pendingTimer) {
    clearTimeout(pendingTimer);
    pendingTimer = null;
  }
}

export function clearPendingAutoplay() {
  pendingNextId = null;
  clearPendingTimer();
}

function consumePendingFor(messageId: string, handle: AudioPlaybackHandle): boolean {
  if (pendingNextId !== messageId) return false;
  const started = handle.autoplay();
  if (started) clearPendingAutoplay();
  return started;
}

export function registerAudioPlayback(messageId: string, handle: AudioPlaybackHandle) {
  handles.set(messageId, handle);
  consumePendingFor(messageId, handle);
}

export function unregisterAudioPlayback(messageId: string, handle: AudioPlaybackHandle) {
  if (handles.get(messageId) === handle) handles.delete(messageId);
  if (pendingNextId === messageId) clearPendingAutoplay();
}

export function pauseOtherAudio(messageId: string) {
  for (const [key, handle] of handles) {
    if (key === messageId) continue;
    try {
      if (handle.isPlaying()) handle.pause();
    } catch {
      // oynatıcı bırakılmış olabilir
    }
  }
}

/** Kullanıcı başka bir sesi elle başlattı: bekleyen otomatik geçişi iptal et. */
export function beginManualAudioPlayback(messageId: string) {
  clearPendingAutoplay();
  pauseOtherAudio(messageId);
}

/** Ses doğal olarak bitti: ardışık sonraki sesi yalnızca bir kez oynat. */
export function notifyAudioFinished(nextMessageId: string | null | undefined) {
  if (!nextMessageId) return;
  pendingNextId = nextMessageId;
  clearPendingTimer();
  pendingTimer = setTimeout(() => {
    pendingNextId = null;
    pendingTimer = null;
  }, AUTOPLAY_PENDING_TTL_MS);
  const target = handles.get(nextMessageId);
  if (target) consumePendingFor(nextMessageId, target);
}
