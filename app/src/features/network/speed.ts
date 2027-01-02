import { AppState } from 'react-native';
import { env } from '@/config/env';
import { smoothedLatencyMs } from '@/features/presence/latency';

/**
 * İnternet hızı ölçümü (indirme).
 *
 * Ölçüm, medya API'sindeki `/speedtest` yolundan 48 KB'lık sıkıştırılamayan
 * bir yük indirilip süresinin kronometreyle ölçülmesiyle yapılır:
 * Mbps = bayt × 8 / saniye. Yük küçük tutulduğu için trafik hafiftir
 * (dakikada bir ~48 KB); ölçüm yalnızca uygulama ön plandayken çalışır.
 *
 * Gerçekçilik: istek süresinin içinde bağlantı kurulumu/gecikme de vardır.
 * Presence kalp atışından ölçülen gecikme (RTT) süreden çıkarılarak yalnızca
 * aktarım süresi hesaba katılır; kalan süre en az 5 ms sayılır. Son üç
 * ölçümün medyanı gösterilir ki tek seferlik dalgalanmalar sayıyı zıplatmasın.
 * Ölçüm yapılamazsa (uç noktaya ulaşılamadı) çevrimdışı durumu bildirilir.
 */

/** Ölçüm yükü: 48 KB (yükün sunucudaki üst sınırı 256 KB). */
const PROBE_BYTES = 48 * 1024;
/** Ön planda iki ölçüm arası süre. */
const PROBE_INTERVAL_MS = 75_000;
/** Takılan isteği iptal etme süresi. */
const PROBE_TIMEOUT_MS = 8_000;
/** Bu süreden eski örnekler gösterimden ve medyandan çıkarılır. */
const MAX_SAMPLE_AGE_MS = 4 * 60_000;
/** Medyan hesabına giren en fazla örnek sayısı. */
const MAX_SAMPLES = 3;
/** RTT çıkarıldıktan sonra kalan aktarım süresinin alt sınırı. */
const MIN_TRANSFER_MS = 5;
/** Aşırı yüksek sonuçların (hesap artefaktı) tavanı. */
const MAX_MBPS = 200;
/**
 * Bildirilebilir en düşük hız: çok yavaş bağlantıda ölçüm 0'a yuvarlanmasın
 * (rozet "0,0 Mbps" göstermesin, sunucu aralığı 0.1-200 kabul eder).
 */
const MIN_MBPS = 0.1;

export type SpeedTier = 'good' | 'medium' | 'weak';

export interface SpeedSnapshot {
  /** Son ölçümlerin medyanı (Mbps); bağlantı yoksa null. */
  mbps: number | null;
  tier: SpeedTier | null;
  /** Son ölçüm başarısız olduysa (uç noktaya ulaşılamadı) true. */
  offline: boolean;
  /** En son başarılı/başarısız ölçümün zamanı (ms epoch). */
  at: number | null;
}

/** Kalite renkleri: iyi=yeşil, orta=sarı, zayıf=kırmızı (ConnectionChip ile aynı tonlar). */
export const SPEED_TIER_COLOR: Record<SpeedTier, string> = {
  good: '#3DDC84',
  medium: '#F5C451',
  weak: '#FF6B6B',
};

/**
 * Video görüşme ve canlı yayın için makul eşikler: 2 Mbps ve üstü iyi,
 * 0.5 Mbps ve üstü orta, altı zayıf.
 */
export function speedTier(mbps: number): SpeedTier {
  if (mbps >= 2) return 'good';
  if (mbps >= 0.5) return 'medium';
  return 'weak';
}

const samples: { mbps: number; at: number }[] = [];
let lastFailureAt: number | null = null;
let probing = false;

type Listener = (snapshot: SpeedSnapshot | null) => void;
const listeners = new Set<Listener>();

function nowMs(): number {
  const perf = globalThis.performance;
  return typeof perf?.now === 'function' ? perf.now() : Date.now();
}

function pruneStale(now: number): void {
  while (samples.length > 0 && now - samples[0].at > MAX_SAMPLE_AGE_MS) {
    samples.shift();
  }
  if (lastFailureAt !== null && now - lastFailureAt > MAX_SAMPLE_AGE_MS) {
    lastFailureAt = null;
  }
}

/** Gösterilecek anlık özet; taze ölçüm yoksa null. */
export function getSpeedSnapshot(): SpeedSnapshot | null {
  const now = Date.now();
  pruneStale(now);
  const newestSampleAt = samples.length > 0 ? samples[samples.length - 1].at : 0;
  if (lastFailureAt !== null && lastFailureAt > newestSampleAt) {
    return { mbps: null, tier: null, offline: true, at: lastFailureAt };
  }
  if (samples.length === 0) return null;
  const values = samples.map((sample) => sample.mbps).sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  const median =
    values.length % 2 === 1 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
  const mbps = Math.round(median * 10) / 10;
  return { mbps, tier: speedTier(mbps), offline: false, at: newestSampleAt };
}

function emit(): void {
  const snapshot = getSpeedSnapshot();
  for (const listener of Array.from(listeners)) listener(snapshot);
}

/** Tek ölçüm: yükü indirip Mbps döndürür; başarısızsa hata fırlatır. */
async function measureOnce(): Promise<number> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  const started = nowMs();
  try {
    const res = await fetch(
      `${env.mediaApiUrl}/speedtest?bytes=${PROBE_BYTES}&t=${Date.now()}`,
      {
        cache: 'no-store',
        headers: { 'cache-control': 'no-cache' },
        signal: controller.signal,
      }
    );
    if (!res.ok) throw new Error(`speedtest ${res.status}`);
    const buffer = await res.arrayBuffer();
    const elapsedMs = nowMs() - started;
    const bytes = buffer.byteLength || PROBE_BYTES;
    const rttMs = smoothedLatencyMs() ?? 0;
    const transferMs = Math.max(MIN_TRANSFER_MS, elapsedMs - rttMs);
    const mbps = (bytes * 8) / (transferMs / 1000) / 1_000_000;
    if (!Number.isFinite(mbps) || mbps <= 0) throw new Error('invalid speed');
    return Math.min(MAX_MBPS, Math.max(MIN_MBPS, Math.round(mbps * 10) / 10));
  } finally {
    clearTimeout(timeout);
  }
}

async function runProbe(): Promise<void> {
  if (probing) return;
  probing = true;
  try {
    const mbps = await measureOnce();
    lastFailureAt = null;
    samples.push({ mbps, at: Date.now() });
    while (samples.length > MAX_SAMPLES) samples.shift();
  } catch {
    lastFailureAt = Date.now();
  } finally {
    probing = false;
    emit();
  }
}

/**
 * Ön planda periyodik ölçümü başlatır; her ölçümden sonra dinleyiciyi
 * güncel özetle çağırır. Dönen fonksiyon izlemeyi durdurur.
 *
 * Ölçüm döngüsü tekildir: birden çok abone olsa bile tek zamanlayıcı ve tek
 * AppState dinleyicisi çalışır; son abone ayrılınca döngü tamamen durur.
 */
let timer: ReturnType<typeof setInterval> | null = null;
let firstProbeTimer: ReturnType<typeof setTimeout> | null = null;
let primed = false;
let appStateSub: ReturnType<typeof AppState.addEventListener> | null = null;
/** Soğuk açılışta ilk ölçüm geciktirilir: açılış ekranı ve ilk ağ istekleriyle yarışmasın. */
const STARTUP_PROBE_DELAY_MS = 2_500;

function startLoop(): void {
  if (timer) return;
  if (!primed) {
    primed = true;
    firstProbeTimer = setTimeout(() => {
      firstProbeTimer = null;
      if (AppState.currentState === 'active') void runProbe();
    }, STARTUP_PROBE_DELAY_MS);
  } else {
    void runProbe();
  }
  timer = setInterval(() => void runProbe(), PROBE_INTERVAL_MS);
}

function stopLoop(): void {
  if (firstProbeTimer) {
    clearTimeout(firstProbeTimer);
    firstProbeTimer = null;
  }
  if (!timer) return;
  clearInterval(timer);
  timer = null;
}

export function startSpeedMonitor(listener: Listener): () => void {
  listeners.add(listener);
  listener(getSpeedSnapshot());

  if (!appStateSub) {
    if (AppState.currentState === 'active') startLoop();
    appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') startLoop();
      else stopLoop();
    });
  }

  return () => {
    if (!listeners.delete(listener)) return;
    if (listeners.size === 0 && appStateSub) {
      appStateSub.remove();
      appStateSub = null;
      stopLoop();
    }
  };
}
