import { useSyncExternalStore, useEffect } from 'react';
import { fetchEquippedFrames } from './api';
import type { EquippedFrameRef } from './types';

/**
 * Toplu çerçeve önbelleği: aynı karede istenen tüm kullanıcı kimlikleri tek
 * RPC çağrısında çözülür. Çerçeve süsleme amaçlı olduğu için hatalar sessizce
 * yutulur ve tekrar denenmez.
 */
const cache = new Map<string, EquippedFrameRef | null>();
const pending = new Set<string>();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let epoch = 0;

function emit(): void {
  for (const listener of listeners) listener();
}

function flush(): void {
  timer = null;
  const ids = [...pending].filter((id) => !cache.has(id));
  pending.clear();
  if (ids.length === 0) return;
  const startedEpoch = epoch;
  fetchEquippedFrames(ids)
    .then((frames) => {
      if (startedEpoch !== epoch) return;
      for (const id of ids) cache.set(id, frames.get(id) ?? null);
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

export function useAvatarFrame(userId: string | null | undefined): EquippedFrameRef | null {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => (userId ? cache.get(userId) ?? null : null),
    () => null
  );
  useEffect(() => {
    if (userId) request(userId);
  }, [userId]);
  return snapshot;
}

/** Equip/unequip sonrası kullanıcının çerçevesini anında günceller. */
export function setEquippedFrame(userId: string, frame: EquippedFrameRef | null): void {
  epoch += 1;
  cache.set(userId, frame);
  emit();
}

/**
 * VIP satın alma/bitişi sonrası sunucudaki takılı çerçeveyi zorla tazeler.
 * Çerçeve yalnızca VIP'e açıksa ve üyelik bittiyse sunucu null döner.
 */
export async function refreshEquippedFrame(userId: string): Promise<void> {
  if (!userId) return;
  epoch += 1;
  try {
    const frames = await fetchEquippedFrames([userId]);
    cache.set(userId, frames.get(userId) ?? null);
    emit();
  } catch {
    // Ağ hatasında mevcut önbellek korunur; sonraki açılışta yeniden denenir.
  }
}
