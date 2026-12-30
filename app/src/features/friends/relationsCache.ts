import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { fetchProfileRelations, subscribeFriendships } from './api';
import { RELATION_PRIORITY } from './relationMeta';
import type { ProfileRelation } from './types';

/**
 * Kabul edilmiş ilişkilerin profil bazlı ortak önbelleği.
 *
 * Aynı liste iki yerde birden çizilir: profil sayfasındaki "Dostlar" kartı ve
 * kapağın İÇİNDEKİ çift düzeni (bkz. features/profile/coverPair.ts). Önbellek
 * ve eşzamanlı istek tekilleştirmesi burada tutulur ki bir profili açmak tek
 * ağ turu maliyeti.
 */
const cache = new Map<string, ProfileRelation[]>();
const CACHE_LIMIT = 20;
const pending = new Map<string, Promise<ProfileRelation[]>>();
const listeners = new Set<() => void>();

/**
 * İlişki türü değiştiğinde (ör. sevgili → dost anında uygulandı) önbelleği
 * boşaltır ve açık listelerin kendini hemen tazelemesini sağlar; realtime
 * gecikmesini beklemeden kart doğru türle çizilir.
 */
export function invalidateProfileRelations(): void {
  cache.clear();
  pending.clear();
  for (const listener of listeners) listener();
}

/** Önce sevgili, sonra dost, sonra arkadaş; aynı türde ilişkide liste sırası korunur. */
export function sortRelations(items: ProfileRelation[]): ProfileRelation[] {
  return [...items].sort((a, b) => RELATION_PRIORITY[a.kind] - RELATION_PRIORITY[b.kind]);
}

function writeCache(userId: string, items: ProfileRelation[]): void {
  cache.delete(userId);
  cache.set(userId, items);
  while (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (!oldest) break;
    cache.delete(oldest);
  }
}

/** Son bilinen ilişkiler (ağ isteği beklemeden çizim için). */
export function readProfileRelations(userId: string | null | undefined): ProfileRelation[] {
  return userId ? cache.get(userId) ?? [] : [];
}

/**
 * Bir profilin ilişkilerini çeker; aynı kullanıcı için eşzamanlı istekler tek
 * ağ turunda birleşir. Başarılı yanıt önbelleğe yazılır ve sıralı döner.
 */
export function loadProfileRelations(userId: string): Promise<ProfileRelation[]> {
  const running = pending.get(userId);
  if (running) return running;
  const request = fetchProfileRelations(userId)
    .then((list) => {
      const sorted = sortRelations(list);
      writeCache(userId, sorted);
      return sorted;
    })
    .finally(() => {
      if (pending.get(userId) === request) pending.delete(userId);
    });
  pending.set(userId, request);
  return request;
}

/**
 * Bir profilin kabul edilmiş ilişkileri: önbellekten anında çizilir, ekran odağa
 * gelince ve arkadaşlık satırları değişince (realtime) sessizce tazelenir.
 * `userId` verilmezse boş liste döner ve istek atılmaz. `loading` yalnızca
 * önbellekte kayıt yokken ilk yüklemeyi bildirir.
 */
export function useProfileRelationsState(
  userId: string | null | undefined
): { items: ProfileRelation[]; loading: boolean } {
  const [items, setItems] = useState(() => readProfileRelations(userId));
  const [loading, setLoading] = useState(() => Boolean(userId) && !cache.has(userId ?? ''));
  const [itemsFor, setItemsFor] = useState(userId);
  if (itemsFor !== userId) {
    setItemsFor(userId);
    setItems(readProfileRelations(userId));
    setLoading(Boolean(userId) && !cache.has(userId ?? ''));
  }

  const reload = useCallback(() => {
    if (!userId) {
      setItems([]);
      setLoading(false);
      return undefined;
    }
    let active = true;
    if (!cache.has(userId)) setLoading(true);
    loadProfileRelations(userId)
      .then((list) => {
        if (active) {
          setItems(list);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  useFocusEffect(reload);

  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    const reloadLocal = () => {
      loadProfileRelations(userId)
        .then((list) => {
          if (active) setItems(list);
        })
        .catch(() => undefined);
    };
    listeners.add(reloadLocal);
    const unsubscribe = subscribeFriendships(reloadLocal);
    return () => {
      active = false;
      listeners.delete(reloadLocal);
      unsubscribe();
    };
  }, [userId]);

  return { items, loading };
}

/** Bir profilin kabul edilmiş ilişkileri (yalnızca liste). */
export function useProfileRelations(userId: string | null | undefined): ProfileRelation[] {
  return useProfileRelationsState(userId).items;
}
