import { getSpeedSnapshot } from '@/features/network/speed';
import { supabase } from '@/services/supabase';
import { recordLatencySample, smoothedLatencyMs } from './latency';

/**
 * Migration henüz uygulanmamışsa (veya PostgREST şeması tazelenmemişse)
 * parametreli çağrı "function not found" verir. Presence'ı öldürmemek için
 * böyle bir hata tek seferlik algılanır ve eski imzalara kademeli düşülür:
 * önce hız parametresinden (p_speed_mbps), sonra gecikme parametresinden
 * (p_latency_ms) vazgeçilir; son çare argsız eski çağrıdır.
 */
let latencyArgUnsupported = false;
let speedArgUnsupported = false;

function isMissingFunctionError(error: { code?: string; message?: string } | null): boolean {
  const code = error?.code ?? '';
  const message = (error?.message ?? '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    message.includes('could not find the function') ||
    message.includes('does not exist')
  );
}

/** Sunucunun anladığı en zengin kalp atışı gövdesi. */
function touchArgs(): { p_latency_ms?: number | null; p_speed_mbps?: number | null } {
  if (latencyArgUnsupported) return {};
  const latency = smoothedLatencyMs();
  if (speedArgUnsupported) return { p_latency_ms: latency };
  // Hız yalnızca son ölçüm gerçekten yapılmış, başarılı ve tazeyse (≤2 dk)
  // bildirilir; bağlantı yoksa veya ölçüm eskiyse null gider (uydurma değer
  // yazılmaz), sunucu eski değeri korur, tazelik kapısı eskiyeni gizler.
  const snapshot = getSpeedSnapshot();
  const sampleAgeMs = snapshot?.at != null ? Date.now() - snapshot.at : Infinity;
  const speed =
    snapshot && !snapshot.offline && snapshot.mbps !== null && sampleAgeMs <= 2 * 60_000
      ? snapshot.mbps
      : null;
  return { p_latency_ms: latency, p_speed_mbps: speed };
}

/**
 * Uygulama açıkken periyodik olarak çağrılır; çevrimiçi durumu sunucuda günceller.
 *
 * Kalp atışı aynı zamanda bağlantı ölçümüdür: önceki turlarda ölçülen medyan
 * ms değeri ve cihazın ölçtüğü indirme hızı (Mbps) istekle birlikte bildirilir,
 * bu turun tur süresi de yeni örnek olarak kaydedilir. Böylece bir kartta
 * görülen "ms" ve internet rozeti, karşı tarafın kendi cihazından ölçülmüş
 * gerçek değerlerdir; ek istek doğurmaz.
 */
export async function touchPresence(): Promise<void> {
  let started = Date.now();
  let { error } = await supabase.rpc('touch_presence', touchArgs());
  if (error && isMissingFunctionError(error) && !speedArgUnsupported) {
    speedArgUnsupported = true;
    started = Date.now();
    ({ error } = await supabase.rpc('touch_presence', touchArgs()));
  }
  if (error && isMissingFunctionError(error) && !latencyArgUnsupported) {
    latencyArgUnsupported = true;
    started = Date.now();
    ({ error } = await supabase.rpc('touch_presence', touchArgs()));
  }
  recordLatencySample(Date.now() - started);
  if (error) throw error;
}

/** Uygulama arka plana geçince çağrılır; kullanıcıyı anında çevrimdışı gösterir. */
export async function markPresenceOffline(): Promise<void> {
  const { error } = await supabase.rpc('mark_presence_offline');
  if (error) throw error;
}
