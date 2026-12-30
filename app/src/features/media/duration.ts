import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

/**
 * Videonun gerçek süresini metadata'dan okur.
 *
 * Hikâye sunucusu her video parçası için pozitif bir süre ister (`story_media`
 * tablosundaki `duration_ms > 0` kuralı). Seçiciler süreyi genellikle verir,
 * ama Android'de `MediaMetadataRetriever` bazı `content://` kliplerde 0
 * döndürüyor; o durumda yüklemeyi baştan reddetmek yerine dosyayı bir kez
 * kendimiz okuruz.
 *
 * Okuma için `expo-video` oynatıcısı kurulur. Oynatıcı yere bağlı bir bileşen
 * değildir, yalnızca metadata gelene kadar yaşar ve iş bitince referansı
 * bırakılır. Modül bu yapıda yoksa ya da süre makul sürede gelmezse `null`
 * döner; çağıran kendi varsayılanına düşer, yükleme beklemez.
 */

interface ProbePlayer {
  readonly duration: number;
  addEventListener: (event: string, handler: (payload: unknown) => void) => { remove: () => void };
}

interface ExpoVideoLike {
  createVideoPlayer?: (source: { uri: string }) => ProbePlayer;
}

let moduleCache: ExpoVideoLike | null | undefined;

/**
 * Kural: önce `requireOptionalNativeModule` ile native tarafı yokla, yalnızca
 * varsa paketi `require` et. Metro, modül başlatma hatasını try/catch'e rağmen
 * fatal bildiriyor; yoklama olmadan eklenen bir bağımlılık yapıyı patlatır.
 */
function expoVideo(): ExpoVideoLike | null {
  if (Platform.OS === 'web') return null;
  if (moduleCache !== undefined) return moduleCache;
  try {
    if (requireOptionalNativeModule('ExpoVideo') == null) {
      moduleCache = null;
      return null;
    }
    moduleCache = require('expo-video') as ExpoVideoLike;
  } catch {
    moduleCache = null;
  }
  return moduleCache;
}

const PROBE_POLL_MS = 150;

/**
 * @param uri yerel video dosyası (`file://`, `content://` veya önbellek yolu)
 * @param timeoutMs bekleme üst sınırı; aşılırsa `null`
 * @return milisaniye cinsinden pozitif süre, okunamıyorsa `null`
 */
export function probeVideoDurationMs(uri: string, timeoutMs = 4000): Promise<number | null> {
  const mod = expoVideo();
  const create = mod?.createVideoPlayer;
  if (!create || !uri) return Promise.resolve(null);

  return new Promise((resolve) => {
    let settled = false;
    let player: ProbePlayer | null = null;
    let subscription: { remove: () => void } | null = null;
    let poll: ReturnType<typeof setInterval> | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const finish = (value: number | null) => {
      if (settled) return;
      settled = true;
      if (poll) clearInterval(poll);
      if (timer) clearTimeout(timer);
      subscription?.remove();
      // Referans bırakılır; native oynatıcı bunun üstüne tutulmaz.
      player = null;
      resolve(value);
    };

    const read = () => {
      const seconds = player?.duration ?? 0;
      if (Number.isFinite(seconds) && seconds > 0) finish(Math.round(seconds * 1000));
    };

    try {
      player = create({ uri });
      subscription = player.addEventListener('sourceLoad', read);
      // Bazı sürümler `sourceLoad` olayını hiç yayımlamıyor; kısa aralıkla
      // yoklamak, olay geldiğinde ise ilk karede çıkmayı sağlar.
      poll = setInterval(read, PROBE_POLL_MS);
      timer = setTimeout(() => finish(null), Math.max(500, timeoutMs));
      read();
    } catch {
      finish(null);
    }
  });
}

/**
 * Süreyi güvenli değere indirger: 0, negatif, NaN veya sonsuz değer `null`
 * olur. Sunucu `null` gördüğünde anlaşılır bir mesajla reddediyor; 0 göndermek
 * ise kısıt ihlaline, yani kullanıcıya hiçbir şey söylemeyen bir
 * "paylaşılamadı" hatasına dönüşüyordu.
 */
export function normalizeDurationMs(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  return Math.round(value);
}

/** Aynı kural boyut için: kotaya takılmak yerine alan boş bırakılır. */
export function normalizeSizeBytes(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  return Math.round(value);
}
