import { useSyncExternalStore } from 'react';

interface MyAvatarSnapshot {
  userId: string | null;
  avatarUrl: string | null;
}

let snapshot: MyAvatarSnapshot = { userId: null, avatarUrl: null };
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

/** Oturum açmış kullanıcının avatarını tüm ekranlara (ör. alt sekme çubuğu) yayınlar. */
export function publishMyAvatar(userId: string | null | undefined, avatarUrl: string | null): void {
  const nextUserId = userId ?? null;
  const nextUrl = avatarUrl?.trim() ? avatarUrl : null;
  if (snapshot.userId === nextUserId && snapshot.avatarUrl === nextUrl) return;
  snapshot = { userId: nextUserId, avatarUrl: nextUrl };
  listeners.forEach((listener) => listener());
}

export function useMyAvatar(userId: string | null | undefined): string | null {
  const current = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  if (!userId || current.userId !== userId) return null;
  return current.avatarUrl;
}
