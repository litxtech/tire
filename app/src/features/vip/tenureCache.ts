import { useEffect, useSyncExternalStore } from 'react';
import { fetchVipTenure } from './api';
import type { VipTenure } from './types';

/**
 * Toplu VIP kidem/seviye önbelleği: aynı karede istenen kimlikler tek RPC'de
 * çözülür. Seviye rozeti süsleme amaçlıdır; hatalar sessizce yutulur ve
 * VIP olmayanlar boş kayıtla işaretlenir.
 */
const cache = new Map<string, VipTenure>();
const pending = new Set<string>();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;

export const EMPTY_VIP_TENURE: VipTenure = {
  memberSince: null,
  memberMonths: 0,
  memberLevel: null,
};

function emit(): void {
  for (const listener of listeners) listener();
}

function flush(): void {
  timer = null;
  const ids = [...pending].filter((id) => !cache.has(id));
  pending.clear();
  if (ids.length === 0) return;
  fetchVipTenure(ids)
    .then((rows) => {
      for (const id of ids) cache.set(id, rows.get(id) ?? EMPTY_VIP_TENURE);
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

export function useVipTenure(userId: string | null | undefined): VipTenure {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => (userId ? cache.get(userId) ?? EMPTY_VIP_TENURE : EMPTY_VIP_TENURE),
    () => EMPTY_VIP_TENURE
  );
  useEffect(() => {
    if (userId) request(userId);
  }, [userId]);
  return snapshot;
}

export function primeVipTenure(entries: { userId: string; tenure: VipTenure }[]): void {
  for (const entry of entries) cache.set(entry.userId, entry.tenure);
  emit();
}

export function setVipTenure(userId: string, tenure: VipTenure): void {
  cache.set(userId, tenure);
  emit();
}
