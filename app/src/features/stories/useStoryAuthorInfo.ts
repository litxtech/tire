import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { fetchProfilePresence } from '@/features/discover/api';
import type { ProfilePresence } from '@/features/discover/types';
import { fetchPublicProfileDeduped, readPublicProfileCache } from '@/features/profile/publicProfileCache';

interface AuthorInfoState {
  authorId: string;
  pricePerMinute: number | null;
  presence: ProfilePresence | null;
}

export interface StoryAuthorInfo {
  pricePerMinute: number | null;
  presence: ProfilePresence | null;
}

const PRESENCE_REFRESH_MS = 30_000;

/**
 * Hikâye izleyicisinde yazarın dakika ücreti ve çevrimiçi durumu. Profil
 * satırı önbellekten anında gelir, ağ tazelemesi arkadan gelir; varlık
 * bilgisi uygulama öne gelince ve 30 saniyede bir yenilenir.
 */
export function useStoryAuthorInfo(authorId: string | null, enabled: boolean): StoryAuthorInfo {
  const [state, setState] = useState<AuthorInfoState | null>(null);
  const activeId = enabled ? authorId : null;

  useEffect(() => {
    if (!activeId) return undefined;
    let active = true;
    const cached = readPublicProfileCache(activeId);

    const seed = (): AuthorInfoState => ({
      authorId: activeId,
      pricePerMinute: cached?.profile.pricePerMinute ?? null,
      presence: cached?.presence ?? null,
    });

    const loadPresence = () => {
      fetchProfilePresence(activeId)
        .then((presence) => {
          if (!active || !presence) return;
          setState((prev) => {
            const base = prev && prev.authorId === activeId ? prev : seed();
            if (
              base.presence &&
              base.presence.isOnline === presence.isOnline &&
              base.presence.lastSeenAt === presence.lastSeenAt
            ) {
              return base;
            }
            return { ...base, presence };
          });
        })
        .catch(() => undefined);
    };

    fetchPublicProfileDeduped({ id: activeId })
      .then((profile) => {
        if (!active || !profile) return;
        setState((prev) => {
          const base = prev && prev.authorId === activeId ? prev : seed();
          if (base.pricePerMinute === profile.pricePerMinute) return base;
          return { ...base, pricePerMinute: profile.pricePerMinute };
        });
      })
      .catch(() => undefined);

    loadPresence();
    const timer = setInterval(loadPresence, PRESENCE_REFRESH_MS);
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') loadPresence();
    });
    return () => {
      active = false;
      clearInterval(timer);
      subscription.remove();
    };
  }, [activeId]);

  if (!activeId) return { pricePerMinute: null, presence: null };
  if (state && state.authorId === activeId) {
    return { pricePerMinute: state.pricePerMinute, presence: state.presence };
  }
  const cached = readPublicProfileCache(activeId);
  return {
    pricePerMinute: cached?.profile.pricePerMinute ?? null,
    presence: cached?.presence ?? null,
  };
}
