import { useEffect, useState } from 'react';
import { searchGroupMemberCandidates } from '@/features/messages/rooms';
import type { MentionCandidate } from './core';

interface MentionSearchResult {
  key: string;
  items: MentionCandidate[];
}

/**
 * Yorumlarda `@` sonrası yazılan sorgu için tüm aktif hesaplarda kullanıcı
 * arar (`group_member_search`). Grup sohbeti önerileri odanın üyelerinden
 * yerel olarak süzüldüğü için bu kanca yalnız yorum girişinde kullanılır.
 * Arama RPC'si henüz yayında değilse veya başarısız olursa sessizce boş
 * döner; yorum ekranı yine gönderi sahibi/yorumcuları önerebilmeye devam eder.
 */
export function useMentionUserSearch(
  query: string,
  enabled: boolean,
  viewerId: string | null
) {
  const trimmed = query.trim().replace(/^@+/, '');
  const active = enabled && trimmed.length >= 1;
  const requestKey = `${viewerId ?? ''}|${trimmed.toLowerCase()}`;
  const [result, setResult] = useState<MentionSearchResult>({ key: '', items: [] });

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      searchGroupMemberCandidates(trimmed, 20)
        .then((rows) => {
          if (cancelled) return;
          const items: MentionCandidate[] = rows
            .filter((row) => row.id !== viewerId && Boolean(row.username))
            .map((row) => ({
              id: row.id,
              username: row.username,
              displayName:
                [row.firstName, row.lastName].filter(Boolean).join(' ').trim() || null,
              avatarUrl: row.avatarUrl,
            }));
          setResult({ key: requestKey, items });
        })
        .catch(() => {
          if (!cancelled) setResult({ key: requestKey, items: [] });
        });
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, trimmed, requestKey, viewerId]);

  const loading = active && result.key !== requestKey;
  return {
    items: active && result.key === requestKey ? result.items : [],
    loading,
  };
}
