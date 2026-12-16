import { useCallback, useEffect, useState } from 'react';
import { fetchCountryTotalPostCounts } from './fetchCountryTotalPosts';

const CACHE_TTL_MS = 60_000;

let cachedTotals: Record<string, number> | null = null;
let cachedAt = 0;
let cachedUserId: string | null = null;
let inflight: Promise<Record<string, number>> | null = null;
let inflightUserId: string | null = null;

async function loadTotals(userId: string, force: boolean): Promise<Record<string, number>> {
  if (
    !force &&
    cachedTotals &&
    cachedUserId === userId &&
    Date.now() - cachedAt < CACHE_TTL_MS
  ) {
    return cachedTotals;
  }
  if (!inflight || inflightUserId !== userId) {
    inflightUserId = userId;
    inflight = fetchCountryTotalPostCounts(userId)
      .then((value) => {
        cachedTotals = value;
        cachedAt = Date.now();
        cachedUserId = userId;
        return value;
      })
      .finally(() => {
        inflight = null;
        inflightUserId = null;
      });
  }
  return inflight;
}

/**
 * Dünya Saati ekranındaki ülke avatarlarının üzerinde gösterilen toplam
 * gönderi sayılarını kısa süreli önbellekle paylaşır.
 */
export function useCountryPostTotals(userId: string | null) {
  const [totals, setTotals] = useState<Record<string, number>>(() =>
    userId && cachedUserId === userId && cachedTotals ? cachedTotals : {}
  );

  const refresh = useCallback(
    (force = false) => {
      if (!userId) {
        setTotals({});
        return Promise.resolve();
      }
      return loadTotals(userId, force)
        .then((value) => setTotals(value))
        .catch(() => {
          // Ağ hatasında son bilinen toplamlar korunur.
        });
    },
    [userId]
  );

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void loadTotals(userId, false)
      .then((value) => {
        if (active) setTotals(value);
      })
      .catch(() => {
        // Ağ hatasında son bilinen toplamlar korunur.
      });
    return () => {
      active = false;
    };
  }, [userId]);

  return { totals, refresh };
}
