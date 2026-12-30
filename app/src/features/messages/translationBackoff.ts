import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Çeviri denemelerinin cihaz-üstü geri çekilme kaydı.
 *
 * İki gereksiz yük dalgasını keser:
 *
 *  1) Aynı mesajın tekrar tekrar denenmesi. Deneme kaydı daha önce bellekteki
 *     bir `Set`te tutuluyordu; ekran kapanınca sıfırlanıyordu. Sağlayıcı
 *     düştüğünde çevrilememiş mesaj, sohbet her açılışında yeniden sıraya
 *     giriyordu. Artık başarısız `(mesaj, dil)` çifti 30 dakika hatırlanır.
 *  2) Kapasite kesintisinde ısrar. Worker "hiçbir sağlayıcı kullanılamıyor"
 *     dediğinde (bakiye/kota/timeout) otomatik kuyruk bir süre durur.
 *
 * Kullanıcının bilinçli "Çevir" dokunuşu bu kaydı dinlemez: hem tekrar dener
 * hem sunucudaki çeviriyi ezer (kötü çeviri sonsuza kadar kilitlenmesin).
 */

const STORAGE_KEY = 'sigo.messages.translateBackoff.v1';
const FAILURE_TTL_MS = 30 * 60_000;
const MAX_ENTRIES = 500;
const FLUSH_DELAY_MS = 1_500;

/** Worker tüm sağlayıcılar kapalıyken önerdiği bekleme (503 + retry_after). */
export const TRANSLATION_OUTAGE_PAUSE_MS = 60_000;

let failures: Record<string, number> = {};
let pauseUntil = 0;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

// Modül içe aktarıldığı anda bir kez okunur; ilk çizim bekletilmez.
void (async () => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    const now = Date.now();
    const stored = (parsed as { failures?: Record<string, unknown> }).failures ?? {};
    for (const [key, expiresAt] of Object.entries(stored)) {
      if (typeof expiresAt === 'number' && expiresAt > now) failures[key] = expiresAt;
    }
    const storedPause = (parsed as { pauseUntil?: unknown }).pauseUntil;
    if (typeof storedPause === 'number' && storedPause > now) pauseUntil = storedPause;
  } catch {
    // Bozuk veya eksik kayıt yok sayılır; çeviri akışı bundan etkilenmez.
  }
})();

function schedulePersist(): void {
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ failures, pauseUntil })).catch(
      () => undefined
    );
  }, FLUSH_DELAY_MS);
}

/** Otomatik çeviri şu an durmuş mu? (kesinti geri çekilmesi) */
export function isTranslationPaused(): boolean {
  return pauseUntil > Date.now();
}

/** Bu (mesaj, dil) çifti kısa süre önce çevrilemedi mi? */
export function isTranslationSuppressed(key: string): boolean {
  const expiresAt = failures[key];
  if (!expiresAt) return false;
  if (expiresAt <= Date.now()) {
    delete failures[key];
    return false;
  }
  return true;
}

/** Başarısız denemeyi işaretle; aynı mesaj bir süre tekrar denenmez. */
export function markTranslationFailure(key: string): void {
  const now = Date.now();
  failures[key] = now + FAILURE_TTL_MS;
  const keys = Object.keys(failures);
  if (keys.length > MAX_ENTRIES) {
    keys
      .sort((a, b) => failures[a] - failures[b])
      .slice(0, keys.length - MAX_ENTRIES)
      .forEach((key) => delete failures[key]);
  }
  schedulePersist();
}

/** Sağlayıcılar kapandı: otomatik kuyruğu `ms` kadar durdur. */
export function pauseTranslationQueue(ms: number): void {
  pauseUntil = Math.max(pauseUntil, Date.now() + ms);
  schedulePersist();
}
