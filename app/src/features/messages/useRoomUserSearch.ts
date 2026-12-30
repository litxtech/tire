import { useEffect, useState } from 'react';
import type { TranslationKey } from '@/i18n';
import { searchRoomUsers, type RoomSearchUser } from './rooms';

interface RoomUserSearchResult {
  key: string;
  items: RoomSearchUser[];
  error: TranslationKey | null;
}

/**
 * Odaya üye ekleme araması. `useContactSearch` ile aynı desen: 180 ms gecikme,
 * eski isteği iptal, geç dönen yanıt yeni sonucu ezmez. Sunucu 2 karakterden
 * kısa sorguda zaten boş liste döner; istemci de o eşiğin altında istek atmaz.
 */
export function useRoomUserSearch(conversationId: string, query: string, enabled: boolean) {
  const trimmed = query.trim();
  const active = enabled && trimmed.length >= 2;
  const [reloadToken, setReloadToken] = useState(0);
  const requestKey = `${conversationId}|${trimmed}|${reloadToken}`;
  const [result, setResult] = useState<RoomUserSearchResult>({
    key: '',
    items: [],
    error: null,
  });

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      searchRoomUsers(conversationId, trimmed)
        .then((rows) => {
          if (!cancelled) setResult({ key: requestKey, items: rows, error: null });
        })
        .catch(() => {
          if (!cancelled) setResult({ key: requestKey, items: [], error: 'errors.loadFailed' });
        });
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, conversationId, trimmed, requestKey]);

  const loading = active && result.key !== requestKey;
  const current = active && result.key === requestKey;
  return {
    items: current ? result.items : [],
    loading,
    error: current ? result.error : null,
    reload: () => setReloadToken((value) => value + 1),
  };
}
