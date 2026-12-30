import { useEffect, useState } from 'react';
import { clearAgencyProfileCache, fetchAgencyPublicProfile } from './api';
import type { AgencyPublicProfile } from './types';

/**
 * Ajans profil verisini bir ekranın birden çok bölgesi (kapak resmi, panel,
 * başvuru düğmesi) için tek yerden yükler. `fetchAgencyPublicProfile` zaten
 * modül önbelleği + uçan istek tekilleştirmesi yaptığı için burada yalnızca
 * React durumu tutulur.
 */
export function useAgencyProfile(
  userId: string | null,
  opts: { enabled?: boolean } = {}
): { agency: AgencyPublicProfile | null; loading: boolean; refresh: () => void } {
  const enabled = opts.enabled !== false;
  const [agency, setAgency] = useState<AgencyPublicProfile | null>(null);
  const [loading, setLoading] = useState(enabled && Boolean(userId));
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!enabled || !userId) {
      setAgency(null);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    fetchAgencyPublicProfile(userId, { force: nonce > 0 }).then((value) => {
      if (!alive) return;
      setAgency(value);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, userId, nonce]);

  return {
    agency,
    loading,
    refresh: () => {
      if (userId) clearAgencyProfileCache(userId);
      setNonce((value) => value + 1);
    },
  };
}
