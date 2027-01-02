import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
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

  // Ekran her odaklandığında veri tazelenir: profil düzenlemede kullanıcı adı
  // gibi alanlar değiştikten sonra ajans paneli/vitrin eski adı göstermesin.
  // Proje önbelleğindeki 60 sn'lik TTL korunur; edit ekranı kaydettiğinde ve
  // refresh() çağrıldığında önbellek temizlendiği için odakta taze istek gider.
  useFocusEffect(
    useCallback(() => {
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
    }, [enabled, userId, nonce])
  );

  return {
    agency,
    loading,
    refresh: () => {
      if (userId) clearAgencyProfileCache(userId);
      setNonce((value) => value + 1);
    },
  };
}
