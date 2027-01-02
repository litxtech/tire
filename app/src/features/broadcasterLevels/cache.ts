import { useEffect, useSyncExternalStore } from 'react';
import { emptyBroadcasterLevelInfo, fetchBroadcasterLevels } from './api';
import type { BroadcasterLevelInfo } from './types';

/**
 * Yayıncı seviyesi toplu önbelleği: aynı karede istenen kimlikler tek RPC'de
 * çözülür. Seviye çerçevesi/rozeti süsleme amaçlıdır; hatalar sessizce
 * yutulur ve kısa süre sonra yeniden denenebilir.
 */
const TTL_MS = 60_000;
const cache = new Map<string, { info: BroadcasterLevelInfo; loadedAt: number }>();
const pending = new Set<string>();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;

function emit(): void {
  for (const listener of listeners) listener();
}

function scheduleFlush(): void {
  if (!timer) timer = setTimeout(flush, 30);
}

function flush(): void {
  timer = null;
  const ids = [...pending];
  pending.clear();
  if (ids.length === 0) return;
  fetchBroadcasterLevels(ids)
    .then((rows) => {
      const loadedAt = Date.now();
      for (const id of ids) {
        const info = rows.get(id) ?? emptyBroadcasterLevelInfo();
        cache.set(id, { info, loadedAt });
      }
      emit();
    })
    .catch(() => undefined);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Sunucudaki discovery_gender kuralının istemci ön kontrolü. */
export function isFemaleBroadcasterGender(gender: string | null | undefined): boolean {
  const value = (gender ?? '').trim().toLowerCase();
  return value === 'female' || value === 'trans_woman';
}

export function useBroadcasterLevel(
  userId: string | null | undefined,
  enabled = true
): BroadcasterLevelInfo | null {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => (userId && enabled ? cache.get(userId)?.info ?? null : null),
    () => null
  );

  useEffect(() => {
    if (!userId || !enabled) return;
    const entry = cache.get(userId);
    if (entry && Date.now() - entry.loadedAt <= TTL_MS) return;
    if (pending.has(userId)) return;
    pending.add(userId);
    scheduleFlush();
  }, [userId, enabled]);

  return snapshot;
}

/** Profil odağa gelince çağrılır: önbelleği atlayıp taze veriyi çeker. */
export function refreshBroadcasterLevel(userId: string | null | undefined): void {
  if (!userId) return;
  pending.add(userId);
  scheduleFlush();
}

export function primeBroadcasterLevel(userId: string, info: BroadcasterLevelInfo): void {
  cache.set(userId, { info, loadedAt: Date.now() });
  emit();
}
