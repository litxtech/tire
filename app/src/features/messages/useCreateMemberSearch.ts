import { useEffect, useState } from 'react';
import { searchGroupMemberCandidates } from './rooms';
import type { TranslationKey } from '@/i18n';

export interface GroupMemberCandidate {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
}

interface MemberSearchResult {
  key: string;
  items: GroupMemberCandidate[];
  error: TranslationKey | null;
}

/**
 * Yeni bireysel grup kurarken üye seçimi için kişi araması. Mevcut bir oda
 * olmadığı için `group_search_users` çağrılamaz; Keşfet kapılarını uygulayan
 * `search_suggestions` yerine `group_member_search` kullanılır: hesabı aktif
 * ve silinmemiş tüm kullanıcılar erkek/kadın fark etmeksizin sonuçlara girer.
 * `useRoomUserSearch` ile aynı desen: 220 ms gecikme, eski isteği iptal,
 * geç dönen yanıt yeni sonucu ezmez.
 */
export function useCreateMemberSearch(
  query: string,
  enabled: boolean,
  viewerId: string | null
) {
  const trimmed = query.trim();
  const active = enabled && trimmed.length >= 2;
  const requestKey = `${viewerId ?? ''}|${trimmed}`;
  const [result, setResult] = useState<MemberSearchResult>({
    key: '',
    items: [],
    error: null,
  });

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      searchGroupMemberCandidates(trimmed, 20)
        .then((candidates) => {
          if (cancelled) return;
          const items = candidates
            .filter((candidate) => candidate.id !== viewerId)
            .map((candidate) => {
              const fullName = [candidate.firstName, candidate.lastName]
                .filter(Boolean)
                .join(' ')
                .trim();
              return {
                id: candidate.id,
                username: candidate.username,
                displayName: fullName || null,
                avatarUrl: candidate.avatarUrl,
              };
            });
          setResult({ key: requestKey, items, error: null });
        })
        .catch(() => {
          if (!cancelled) {
            setResult({ key: requestKey, items: [], error: 'errors.loadFailed' });
          }
        });
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, trimmed, requestKey, viewerId]);

  const loading = active && result.key !== requestKey;
  const current = active && result.key === requestKey;
  return {
    items: current ? result.items : [],
    loading,
    error: current ? result.error : null,
  };
}
