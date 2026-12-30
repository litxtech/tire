// ---------------------------------------------------------------------------
// "Hareketlerim" verisi: kişinin kendi görüşme dakikası, hikâyesi ve canlı
// yayın süreleri.
//
// Çağrı Argüman almaz; sunucu kimliği auth.uid()den alır, yani başkasının
// id'siyle istek atılamaz. Önbellek oturum içindedir: profil sekmesi her
// açılışta ağa düşmesin, ama süre dolunca (veya yayın/hikâye sonrası
// zorlamayla) tazelensin.
// ---------------------------------------------------------------------------

import { toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import { mapActivityStats, type ActivityStats } from './types';

const STATS_TTL_MS = 60_000;

const cache = new Map<string, { stats: ActivityStats; loadedAt: number }>();
const inflight = new Map<string, Promise<ActivityStats>>();

async function currentUserId(): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

/**
 * Kendi aktivite özeti. `force` verilmeden çağrıldığında taze önbellek
 * döner; ekranlar (yayın bitti, hikâye paylaşıldı) kendileri düşürür.
 */
export async function fetchMyActivityStats(opts: { force?: boolean } = {}): Promise<ActivityStats> {
  const userId = await currentUserId();
  if (!userId) throw toDataError({ message: 'session_required' }, 'errors.loadFailed');

  const hit = cache.get(userId);
  if (!opts.force && hit && Date.now() - hit.loadedAt < STATS_TTL_MS) return hit.stats;

  const pending = inflight.get(userId);
  if (pending && !opts.force) return pending;

  const task = (async () => {
    const { data, error } = await supabase.rpc('my_activity_stats');
    if (error) throw toDataError(error, 'errors.loadFailed');
    const stats = mapActivityStats((data ?? {}) as Record<string, unknown>);
    cache.set(userId, { stats, loadedAt: Date.now() });
    return stats;
  })();

  inflight.set(userId, task);
  try {
    return await task;
  } finally {
    inflight.delete(userId);
  }
}

/** Oturum kapanır veya hesap değişirse eski rakamlar yeni hesaba taşınmasın. */
export function clearActivityStatsCache(userId?: string): void {
  if (userId) cache.delete(userId);
  else cache.clear();
}
