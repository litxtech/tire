/**
 * Kullanıcının kendi cihazından ölçülen API gidiş-dönüş süresi (RTT).
 *
 * Ölçüm ÜCRETSİZDİR: ayrı bir ping isteği atılmaz, presence kalp atışının
 * (`touch_presence`) kendi tur süresi kronometreyle ölçülür. Kalp atışı ön
 * planda 60 sn'de bir çalıştığı için değer en kötü 60 sn eskidir; sunucu 3 dk
 * üzerinde eski örnekleri zaten geri çevirir.
 *
 * Gerçekçilik: burada tutulan yalnızca ölçülmüş örneklerdir. Örnek yoksa
 * `smoothedLatencyMs()` null döner ve hiçbir yere sayı yazılmaz.
 */

/** En fazla bu kadar örnek tutulur (≈5 dk'lık kalp atışı penceresi). */
const MAX_SAMPLES = 5;
/** Bu süreden eski örnekler medyan hesabına girmez ve bildirilmez. */
const SAMPLE_TTL_MS = 5 * 60_000;
/** Timeout/soğuk başlangıç artefaktları ile imkânsız değerler örnek sayılmaz. */
const MIN_SAMPLE_MS = 1;
const MAX_SAMPLE_MS = 20_000;

const samples: number[] = [];
const stamps: number[] = [];

/** Bir isteğin tur süresini örnek olarak kaydeder. */
export function recordLatencySample(durationMs: number): void {
  if (
    !Number.isFinite(durationMs) ||
    durationMs < MIN_SAMPLE_MS ||
    durationMs > MAX_SAMPLE_MS
  ) {
    return;
  }
  samples.push(Math.round(durationMs));
  stamps.push(Date.now());
  while (samples.length > MAX_SAMPLES) {
    samples.shift();
    stamps.shift();
  }
}

function freshSamples(now: number): number[] {
  for (let i = 0; i < stamps.length; i += 1) {
    if (now - stamps[i] > SAMPLE_TTL_MS) {
      samples.splice(i, 1);
      stamps.splice(i, 1);
      i -= 1;
    }
  }
  return samples;
}

/**
 * Taze örneklerin medyanı. Tek ölçüme (anlık spike) değil medyanı
 * göstermeyi tercih ediyoruz: karttaki rozet titremez ve bağlantının
 * gerçek davranışını yansıtır.
 */
export function smoothedLatencyMs(): number | null {
  const values = [...freshSamples(Date.now())].sort((a, b) => a - b);
  if (values.length === 0) return null;
  const middle = Math.floor(values.length / 2);
  return values.length % 2 === 1
    ? values[middle]
    : Math.round((values[middle - 1] + values[middle]) / 2);
}

/** Oturum değişiminde eski hesabın örnekleri yeni hesaba taşınmaz. */
export function resetLatencySamples(): void {
  samples.length = 0;
  stamps.length = 0;
}
