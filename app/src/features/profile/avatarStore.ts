import { useSyncExternalStore } from 'react';
import type { AvatarCharacterConfig } from '@/features/avatarBuilder/types';

interface MyAvatarSnapshot {
  userId: string | null;
  avatarUrl: string | null;
  character: AvatarCharacterConfig | null;
}

const EMPTY: MyAvatarSnapshot = { userId: null, avatarUrl: null, character: null };
let snapshot: MyAvatarSnapshot = EMPTY;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): MyAvatarSnapshot {
  return snapshot;
}

function commit(next: MyAvatarSnapshot): void {
  if (
    snapshot.userId === next.userId &&
    snapshot.avatarUrl === next.avatarUrl &&
    snapshot.character === next.character
  ) {
    return;
  }
  snapshot = next;
  listeners.forEach((listener) => listener());
}

/** Oturum açmış kullanıcının avatarını tüm ekranlara (ör. alt sekme çubuğu) yayınlar. */
export function publishMyAvatar(userId: string | null | undefined, avatarUrl: string | null): void {
  const nextUserId = userId ?? null;
  const nextUrl = avatarUrl?.trim() ? avatarUrl : null;
  commit({
    userId: nextUserId,
    avatarUrl: nextUrl,
    character: nextUserId && snapshot.userId === nextUserId ? snapshot.character : null,
  });
}

/**
 * Oturum açmış kullanıcının karakter avatarını yayınlar; alt sekme çubuğu vb.
 * daire avatarlar yükleme beklemeden karakterin portresini çizebilir.
 */
export function publishMyCharacter(
  userId: string | null | undefined,
  character: AvatarCharacterConfig | null
): void {
  const nextUserId = userId ?? null;
  const nextCharacter = nextUserId ? character ?? null : null;
  commit({
    userId: nextUserId,
    avatarUrl: nextUserId && snapshot.userId === nextUserId ? snapshot.avatarUrl : null,
    character: nextCharacter,
  });
}

export function useMyAvatar(userId: string | null | undefined): string | null {
  const current = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  if (!userId || current.userId !== userId) return null;
  return current.avatarUrl;
}

export function useMyCharacter(
  userId: string | null | undefined
): AvatarCharacterConfig | null {
  const current = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  if (!userId || current.userId !== userId) return null;
  return current.character;
}
