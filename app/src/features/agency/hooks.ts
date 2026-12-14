import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import type { TranslationKey } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { fetchAgencyMe } from './api';
import { capabilitiesFor } from './labels';
import type { AgencyMe, AgencyRole } from './types';

export function errorKey(error: unknown, fallback: TranslationKey): TranslationKey {
  return error instanceof DataError ? error.messageKey : fallback;
}

/**
 * Oturumdaki kullanıcının ajans bağlamını yükler. Ekranlar odaklandıkça
 * yenilenir; davet kabulü, başvuru durumu ve rol değişiklikleri anında
 * yansır. Tüm veriler sunucudan gelir.
 */
export function useAgencyMe() {
  const { user, loading: authLoading } = useAuth();
  const [me, setMe] = useState<AgencyMe | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<TranslationKey | null>(null);

  const load = useCallback(async () => {
    if (!user) {
      setMe(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAgencyMe();
      setMe(data);
    } catch (err) {
      setError(errorKey(err, 'agency.errors.generic'));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      if (authLoading) return;
      void load();
    }, [authLoading, load])
  );

  return { me, loading, error, reload: load, authLoading, user };
}

/**
 * Odaklanınca yüklenen ve elle yenilenebilen genel ajans kaynağı.
 * `loader` çağıran ekranda `useCallback` ile sabitlenmelidir.
 */
export function useAgencyResource<T>(loader: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<TranslationKey | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await loader();
      setData(next);
    } catch (err) {
      setError(errorKey(err, 'agency.errors.generic'));
    } finally {
      setLoading(false);
    }
  }, [loader]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  return { data, setData, loading, error, reload: load };
}

/**
 * Ajans ekranlarının ortak bağlamı: rota parametresi verilmişse o ajans,
 * yoksa kullanıcının ilk aktif üyeliği. Yetenekler yalnızca arayüz
 * görünürlüğü içindir; sunucu her RPC'de rolü yeniden doğrular.
 */
export function useAgencyContext(agencyIdParam?: string | null) {
  const state = useAgencyMe();
  const membership =
    state.me?.memberships.find(
      (item) => item.member_status === 'active' && (!agencyIdParam || item.agency_id === agencyIdParam)
    ) ?? null;
  const agencyId = membership?.agency_id ?? agencyIdParam ?? null;
  const role: AgencyRole | null = membership?.role ?? null;
  return {
    ...state,
    agencyId,
    membership,
    role,
    capabilities: capabilitiesFor(role),
  };
}
