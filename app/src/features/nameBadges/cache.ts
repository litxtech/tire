import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { fetchNameBadges } from './api';
import type { NameBadgeDef } from './types';

/**
 * Toplu ad rozeti önbelleği. Çerçeve önbelleğindeki 30 ms'lik toplu istek
 * desenini izler; farklı olarak kısa bir tazelik süresi vardır: yönetimden
 * yapılan atama/renk/konum değişiklikleri uygulamanın herhangi bir yüzeyinde
 * en geç bu süre içinde (ekrana dönüşte veya yeni yüzey açılışında) görünür.
 *
 * Rozetler süsleme amaçlıdır; istek hataları sessizce yutulur ve kısa bir
 * aradan sonra yeniden denenir.
 */

const TTL_MS = 45_000;
const RETRY_MS = 15_000;
const EMPTY: NameBadgeDef[] = [];

interface CacheEntry {
  badges: NameBadgeDef[];
  at: number;
}

const cache = new Map<string, CacheEntry>();
const pending = new Set<string>();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let epoch = 0;

function emit(): void {
  for (const listener of listeners) listener();
}

function isFresh(entry: CacheEntry | undefined): boolean {
  return entry !== undefined && Date.now() - entry.at < TTL_MS;
}

function flush(): void {
  timer = null;
  const ids = [...pending];
  pending.clear();
  const now = Date.now();
  const due = ids.filter((id) => {
    const entry = cache.get(id);
    return entry === undefined || now - entry.at >= TTL_MS;
  });
  if (due.length === 0) return;

  const startedEpoch = epoch;
  fetchNameBadges(due)
    .then((map) => {
      if (startedEpoch !== epoch) return;
      const stamp = Date.now();
      for (const id of due) cache.set(id, { badges: map.get(id) ?? EMPTY, at: stamp });
      emit();
    })
    .catch(() => {
      if (startedEpoch !== epoch) return;
      // Hata sonrası kısa arayla yeniden dene; eldeki liste varsa korunur.
      const retryAt = Date.now() - TTL_MS + RETRY_MS;
      for (const id of due) {
        cache.set(id, { badges: cache.get(id)?.badges ?? EMPTY, at: retryAt });
      }
    });
}

function request(userId: string): void {
  if (isFresh(cache.get(userId))) return;
  if (pending.has(userId)) return;
  pending.add(userId);
  if (!timer) timer = setTimeout(flush, 30);
}

let appStateBound = false;

/**
 * Uygulama öne dönünce eski rozet kayıtları tazelenir. Dinleyici tek örnek
 * olarak tutulur; her kart kendi AppState aboneliğini açmaz.
 */
function bindAppState(): void {
  if (appStateBound) return;
  appStateBound = true;
  AppState.addEventListener('change', (state) => {
    if (state !== 'active' || listeners.size === 0) return;
    for (const id of cache.keys()) request(id);
  });
}

function subscribe(listener: () => void): () => void {
  bindAppState();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Kullanıcının yayındaki ad rozetleri (yoksa boş dizi). */
export function useNameBadges(userId: string | null | undefined): NameBadgeDef[] {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => (userId ? cache.get(userId)?.badges ?? EMPTY : EMPTY),
    () => EMPTY
  );
  useEffect(() => {
    if (!userId) return undefined;
    request(userId);
    return undefined;
  }, [userId]);
  return snapshot;
}

/** Tüm rozet önbelleğini düşürür (ör. hesap değişiminde). */
export function clearNameBadgesCache(): void {
  epoch += 1;
  cache.clear();
  emit();
}
