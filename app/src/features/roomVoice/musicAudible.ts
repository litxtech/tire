import { useCallback, useEffect, useSyncExternalStore } from 'react';

/**
 * Grup müziği "duyulsun mu?" tercihi — cihaz başına, sohbet başına.
 *
 * Varsayılan AÇIKTIR: kullanıcı gruba girdiği anda (cihazda sesi kısılmamışsa)
 * müziği duyar. Üstteki hoparlör düğmesiyle kapatırsa bu sohbette tercih
 * kalıcı olur; gruptan çıkıp yeniden girince kullanıcı kendisi açana kadar
 * sessiz kalır. Tercih oturum boyunca bellekte tutulur; grup sohbeti şeridi,
 * sesli salon ve kök oynatıcı aynı değeri paylaşır.
 *
 * Lider/moderatör "Herkese aç" dediğinde Worker `listeners_revision` alanını
 * artırır; bu artışı gören (veya artışı kaçırıp sonradan gören) her istemci
 * kendi tercihini açık yapar.
 */
const audibleByConversation = new Map<string, boolean>();
const seenRevisionByConversation = new Map<string, number>();
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Tercih kaydı yoksa müzik duyulur (varsayılan açık). */
export function getMusicAudible(conversationId: string): boolean {
  return audibleByConversation.get(conversationId) !== false;
}

export function setMusicAudible(conversationId: string, audible: boolean): void {
  if (getMusicAudible(conversationId) === audible) return;
  if (audible) audibleByConversation.delete(conversationId);
  else audibleByConversation.set(conversationId, false);
  emit();
}

/**
 * Sunucudan gelen `listeners_revision` değerini işler. İlk görülen değer
 * yalnız taban çizgisidir; sonradan gelen artış (lider "Herkese aç" dedi)
 * müziği bu cihazda da açar.
 */
export function syncMusicListenersRevision(
  conversationId: string,
  listenersRevision: number
): void {
  const seen = seenRevisionByConversation.get(conversationId);
  if (seen === undefined) {
    seenRevisionByConversation.set(conversationId, listenersRevision);
    return;
  }
  if (listenersRevision > seen) {
    seenRevisionByConversation.set(conversationId, listenersRevision);
    setMusicAudible(conversationId, true);
    return;
  }
  if (listenersRevision !== seen) {
    seenRevisionByConversation.set(conversationId, listenersRevision);
  }
}

export interface MusicAudiblePreference {
  audible: boolean;
  enable: () => void;
  disable: () => void;
  toggle: () => void;
}

export function useMusicAudiblePreference(
  conversationId: string | null,
  listenersRevision: number | undefined
): MusicAudiblePreference {
  const audible = useSyncExternalStore(
    subscribe,
    () => (conversationId ? getMusicAudible(conversationId) : false),
    () => false
  );

  useEffect(() => {
    if (!conversationId || listenersRevision === undefined) return;
    syncMusicListenersRevision(conversationId, listenersRevision);
  }, [conversationId, listenersRevision]);

  const enable = useCallback(() => {
    if (conversationId) setMusicAudible(conversationId, true);
  }, [conversationId]);
  const disable = useCallback(() => {
    if (conversationId) setMusicAudible(conversationId, false);
  }, [conversationId]);
  const toggle = useCallback(() => {
    if (conversationId) setMusicAudible(conversationId, !getMusicAudible(conversationId));
  }, [conversationId]);

  return { audible, enable, disable, toggle };
}
