import { useEffect, useState } from 'react';
import type { TranslationKey } from '@/i18n';
import { searchMessageContacts, type MessageContact } from './contacts';

interface ContactSearchResult {
  key: string;
  items: MessageContact[];
  error: TranslationKey | null;
}

/**
 * Harf harf öneri: her tuş vuruşunda 180 ms bekleyip sunucuya tek istek atar.
 * Önceki istek iptal edilir; geç dönen yanıt yeni sonuçları ezmez. Yükleme
 * durumu, sonuç anahtarının istek anahtarıyla karşılaştırılmasından türetilir;
 * efekt içinde senkron setState çağrısı yapılmaz.
 */
export function useContactSearch(
  query: string,
  femaleOnly: boolean,
  excludeExisting: boolean,
  mixed = false
) {
  const trimmed = query.trim();
  const [reloadToken, setReloadToken] = useState(0);
  const requestKey = `${trimmed}|${femaleOnly}|${excludeExisting}|${mixed}|${reloadToken}`;
  const [result, setResult] = useState<ContactSearchResult>({
    key: '',
    items: [],
    error: null,
  });

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(
      () => {
        searchMessageContacts({ search: trimmed, femaleOnly, excludeExisting, mixed })
          .then((rows) => {
            if (!cancelled) setResult({ key: requestKey, items: rows, error: null });
          })
          .catch(() => {
            if (!cancelled) {
              setResult({ key: requestKey, items: [], error: 'errors.loadFailed' });
            }
          });
      },
      trimmed ? 180 : 0
    );

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [requestKey, trimmed, femaleOnly, excludeExisting, mixed]);

  const loading = result.key !== requestKey;

  return {
    items: result.items,
    loading,
    error: loading ? null : result.error,
    reload: () => setReloadToken((value) => value + 1),
  };
}
