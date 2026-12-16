import { useEffect, useSyncExternalStore } from 'react';
import { fetchVipFlags } from './api';
import type { VipFlags } from './types';

/**
 * Toplu VIP rozet önbelleği: aynı karede istenen kimlikler tek RPC'de
 * çözülür. Rozet/ tema süsleme amaçlıdır; hatalar sessizce yutulur.
 */
const cache = new Map<string, VipFlags>();
const pending = new Set<string>();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;

function emit(): void {
  for (const listener of listeners) listener();
}

function flush(): void {
  timer = null;
  const ids = [...pending].filter((id) => !cache.has(id));
  pending.clear();
  if (ids.length === 0) return;
  fetchVipFlags(ids)
    .then((flags) => {
      for (const id of ids) {
        cache.set(
          id,
          flags.get(id) ?? { isVip: false, showBadge: false, profileTheme: null, coverUrl: null }
        );
      }
      emit();
    })
    .catch(() => undefined);
}

function request(userId: string): void {
  if (cache.has(userId) || pending.has(userId)) return;
  pending.add(userId);
  if (!timer) timer = setTimeout(flush, 30);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const EMPTY_FLAGS = { isVip: false, showBadge: false, profileTheme: null, coverUrl: null } as const;

export function useVipFlags(userId: string | null | undefined): VipFlags {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => (userId ? cache.get(userId) ?? EMPTY_FLAGS : EMPTY_FLAGS),
    () => EMPTY_FLAGS
  );
  useEffect(() => {
    if (userId) request(userId);
  }, [userId]);
  return snapshot;
}

/** Discover gibi toplu sonuç döndüren uçlarda ekstra RPC'yi önlemek için. */
export function primeVipFlags(entries: { userId: string; flags: VipFlags }[]): void {
  for (const entry of entries) cache.set(entry.userId, entry.flags);
  emit();
}

export function setVipFlags(userId: string, flags: VipFlags): void {
  cache.set(userId, flags);
  emit();
}
