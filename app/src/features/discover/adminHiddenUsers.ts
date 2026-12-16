import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { DiscoverUser } from './types';

type HideableDiscoverUser = Pick<DiscoverUser, 'id' | 'username' | 'firstName' | 'lastName'>;

export interface HiddenDiscoverUser {
  id: string;
  username: string;
  displayName: string;
  hiddenAt: number;
}

const HIDDEN_USERS_KEY_PREFIX = 'sigo.discover.hiddenUsers.v1.';
const HIDDEN_USERS_LIMIT = 500;
const hiddenUsersCache = new Map<string, HiddenDiscoverUser[]>();
const hiddenUsersLoaded = new Set<string>();
const hiddenUsersInflight = new Map<string, Promise<HiddenDiscoverUser[]>>();
const hiddenUsersListeners = new Map<string, Set<(entries: HiddenDiscoverUser[]) => void>>();

function emitHiddenUsers(userId: string, entries: HiddenDiscoverUser[]) {
  hiddenUsersCache.set(userId, entries);
  const listeners = hiddenUsersListeners.get(userId);
  if (!listeners) return;
  listeners.forEach((listener) => listener(entries));
}

function parseHiddenUsers(raw: string | null): HiddenDiscoverUser[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const result: HiddenDiscoverUser[] = [];
    for (const item of parsed) {
      const row = item as Partial<HiddenDiscoverUser> | null;
      if (!row || typeof row.id !== 'string') continue;
      result.push({
        id: row.id,
        username: typeof row.username === 'string' ? row.username : '',
        displayName: typeof row.displayName === 'string' ? row.displayName : '',
        hiddenAt: typeof row.hiddenAt === 'number' ? row.hiddenAt : Date.now(),
      });
    }
    return result.slice(0, HIDDEN_USERS_LIMIT);
  } catch {
    return [];
  }
}

function persistHiddenUsers(userId: string, entries: HiddenDiscoverUser[]) {
  void AsyncStorage.setItem(HIDDEN_USERS_KEY_PREFIX + userId, JSON.stringify(entries)).catch(
    () => undefined
  );
}

async function ensureHiddenUsersLoaded(userId: string): Promise<HiddenDiscoverUser[]> {
  if (hiddenUsersLoaded.has(userId)) return hiddenUsersCache.get(userId) ?? [];
  const existing = hiddenUsersInflight.get(userId);
  if (existing) return existing;
  const request = AsyncStorage.getItem(HIDDEN_USERS_KEY_PREFIX + userId)
    .then((raw) => parseHiddenUsers(raw))
    .catch(() => [])
    .then((entries) => {
      hiddenUsersLoaded.add(userId);
      if (!hiddenUsersCache.has(userId)) hiddenUsersCache.set(userId, entries);
      return hiddenUsersCache.get(userId) ?? entries;
    })
    .finally(() => {
      hiddenUsersInflight.delete(userId);
    });
  hiddenUsersInflight.set(userId, request);
  return request;
}

function displayNameOf(user: HideableDiscoverUser): string {
  return [user.firstName, user.lastName].map((part) => part?.trim() ?? '').filter(Boolean).join(' ');
}

export async function hideDiscoverUser(
  userId: string,
  user: HideableDiscoverUser
): Promise<HiddenDiscoverUser[]> {
  const current = await ensureHiddenUsersLoaded(userId);
  const entry: HiddenDiscoverUser = {
    id: user.id,
    username: user.username,
    displayName: displayNameOf(user),
    hiddenAt: Date.now(),
  };
  const next = [entry, ...current.filter((item) => item.id !== entry.id)].slice(
    0,
    HIDDEN_USERS_LIMIT
  );
  emitHiddenUsers(userId, next);
  persistHiddenUsers(userId, next);
  return next;
}

export async function restoreDiscoverUser(
  userId: string,
  hiddenUserId: string
): Promise<HiddenDiscoverUser[]> {
  const current = await ensureHiddenUsersLoaded(userId);
  const next = current.filter((item) => item.id !== hiddenUserId);
  emitHiddenUsers(userId, next);
  persistHiddenUsers(userId, next);
  return next;
}

export async function restoreAllDiscoverUsers(userId: string): Promise<HiddenDiscoverUser[]> {
  await ensureHiddenUsersLoaded(userId);
  emitHiddenUsers(userId, []);
  persistHiddenUsers(userId, []);
  return [];
}

/** Yöneticinin yalnızca kendi keşfet listesinden gizlediği profiller. */
export function useHiddenDiscoverUsers(userId: string | null) {
  const [state, setState] = useState<{ userId: string | null; entries: HiddenDiscoverUser[] }>(
    () => ({
      userId,
      entries: userId ? hiddenUsersCache.get(userId) ?? [] : [],
    })
  );
  const entries = useMemo(() => {
    if (state.userId === userId) return state.entries;
    if (!userId) return [];
    return hiddenUsersCache.get(userId) ?? [];
  }, [state.userId, state.entries, userId]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const listener = (next: HiddenDiscoverUser[]) => {
      if (active) setState({ userId, entries: next });
    };
    const listeners =
      hiddenUsersListeners.get(userId) ?? new Set<(next: HiddenDiscoverUser[]) => void>();
    listeners.add(listener);
    hiddenUsersListeners.set(userId, listeners);
    void ensureHiddenUsersLoaded(userId).then((next) => {
      if (active) setState({ userId, entries: next });
    });
    return () => {
      active = false;
      listeners.delete(listener);
      if (listeners.size === 0) hiddenUsersListeners.delete(userId);
    };
  }, [userId]);

  const hiddenIds = useMemo(() => new Set(entries.map((entry) => entry.id)), [entries]);

  const hideUser = useCallback(
    (user: HideableDiscoverUser) => {
      if (!userId) return;
      void hideDiscoverUser(userId, user);
    },
    [userId]
  );
  const restoreUser = useCallback(
    (hiddenUserId: string) => {
      if (!userId) return;
      void restoreDiscoverUser(userId, hiddenUserId);
    },
    [userId]
  );
  const restoreAll = useCallback(() => {
    if (!userId) return;
    void restoreAllDiscoverUsers(userId);
  }, [userId]);

  return { entries, hiddenIds, hideUser, restoreUser, restoreAll };
}
