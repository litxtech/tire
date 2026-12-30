import { supabase } from '@/services/supabase';
import { cryptoClientPlatform } from '@/features/earnings/crypto';

/**
 * "Web mağazasında daha ucuz" bağlantısı (20270228890000_web_checkout_linkout_gate.sql).
 *
 * Kural sunucuda: izin listesi (ülke + mağaza derlemesi) dışındaki hiçbir
 * kullanıcı bağlantıyı görmez. İstemci yalnızca sonucu uygular; hata, boş
 * yanıt veya bilinmeyen durum daima "gösterme" olarak yorumlanır. Böylece
 * migration henüz uygulanmamış bir ortamda da CTA sessizce kaybolur.
 */

export interface WebLinkout {
  show: boolean;
  url: string | null;
  reason: string | null;
}

const HIDDEN: WebLinkout = { show: false, url: null, reason: 'unavailable' };

// Aynı oturumda cüzdan her açılışında ağ turu atmasın; kapı nadiren değişir.
const CACHE_TTL_MS = 10 * 60 * 1000;
let cached: { value: WebLinkout; at: number } | null = null;
let inflight: Promise<WebLinkout> | null = null;

interface WebLinkoutRow {
  show: boolean | null;
  url: string | null;
  reason: string | null;
}

function mapWebLinkout(row: WebLinkoutRow): WebLinkout {
  const url = typeof row.url === 'string' ? row.url.trim() : '';
  // Sunucu yalnızca izin veren kullanıcıya URL döner; savunma amaçlı https şartı.
  const show = Boolean(row.show) && /^https:\/\//i.test(url);
  return { show, url: show ? url : null, reason: show ? null : (row.reason ?? 'not_allowed') };
}

export function peekWebLinkout(): WebLinkout | null {
  return cached && Date.now() - cached.at < CACHE_TTL_MS ? cached.value : null;
}

export async function fetchWebLinkout(force = false): Promise<WebLinkout> {
  if (!force) {
    const hit = peekWebLinkout();
    if (hit) return hit;
  }
  if (inflight) return inflight;

  inflight = (async () => {
    try {
      const { data, error } = await supabase.rpc('web_linkout_status', {
        p_country: null,
        p_platform: cryptoClientPlatform() || null,
      });
      if (error || !data) return HIDDEN;
      const value = mapWebLinkout(data as WebLinkoutRow);
      cached = { value, at: Date.now() };
      return value;
    } catch {
      return HIDDEN;
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}

/** Ayar değiştiğinde (ör. yönetici kapıyı açtı) önbelleği düşürür. */
export function invalidateWebLinkout(): void {
  cached = null;
}
