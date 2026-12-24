import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminRpc, type AdminMe } from '@/features/admin/api';
import type { FeedPost } from './types';

export interface FeedAdminAccess {
  userId: string | null;
  isAdmin: boolean;
  canModerate: boolean;
  canBan: boolean;
  /** reports.view: özel fotoğraf içerikleri dâhil şikâyet/denetim ekranları. */
  canViewReports: boolean;
  available: boolean;
  role: AdminMe['role'] | null;
}

const EMPTY_ACCESS: FeedAdminAccess = {
  userId: null,
  isAdmin: false,
  canModerate: false,
  canBan: false,
  canViewReports: false,
  available: false,
  role: null,
};

const ME_TTL_MS = 5 * 60_000;
const meCache = new Map<string, { at: number; me: AdminMe | null }>();
const meInflight = new Map<string, Promise<AdminMe | null>>();

function loadAdminMe(userId: string): Promise<AdminMe | null> {
  const cached = meCache.get(userId);
  if (cached && Date.now() - cached.at < ME_TTL_MS) return Promise.resolve(cached.me);
  const existing = meInflight.get(userId);
  if (existing) return existing;
  const request = adminRpc<AdminMe>('admin_me')
    .then((me) => {
      meCache.set(userId, { at: Date.now(), me });
      return me;
    })
    .catch(() => {
      meCache.set(userId, { at: Date.now(), me: null });
      return null;
    })
    .finally(() => {
      meInflight.delete(userId);
    });
  meInflight.set(userId, request);
  return request;
}

function accessFromMe(userId: string | null, me: AdminMe | null): FeedAdminAccess {
  if (!userId || !me || me.user_id !== userId || me.active === false) return EMPTY_ACCESS;
  const isSuper = me.role === 'super_admin';
  const permissions = Array.isArray(me.permissions) ? me.permissions : [];
  const canModerate = isSuper || permissions.includes('feed.moderate');
  const canBan = isSuper || permissions.includes('users.manage');
  const canViewReports = isSuper || permissions.includes('reports.view');
  return {
    userId,
    isAdmin: true,
    canModerate,
    canBan,
    canViewReports,
    available: canModerate || canBan,
    role: me.role,
  };
}

/**
 * Akış içi yönetici araçları için yetki bilgisi. Sonuç oturum boyunca
 * önbelleğe alınır; her akış açılışında yeni istek atılmaz.
 */
export function useFeedAdminAccess(userId: string | null): FeedAdminAccess {
  const cached = userId ? meCache.get(userId)?.me ?? null : null;
  const [state, setState] = useState<{ userId: string | null; me: AdminMe | null }>({
    userId,
    me: cached,
  });
  const currentMe = state.userId === userId ? state.me : cached;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void loadAdminMe(userId).then((me) => {
      if (active) setState({ userId, me });
    });
    return () => {
      active = false;
    };
  }, [userId]);

  return useMemo(() => accessFromMe(userId, currentMe), [userId, currentMe]);
}

export interface HiddenFeedWindow {
  id: string;
  userId: string;
  username: string;
  caption: string | null;
  createdAt: string;
  hiddenAt: number;
}

type HideablePost = Pick<FeedPost, 'id' | 'userId' | 'username' | 'caption' | 'createdAt'>;

const HIDDEN_KEY_PREFIX = 'sigo.feed.hiddenWindows.v1.';
const HIDDEN_LIMIT = 300;
const hiddenCache = new Map<string, HiddenFeedWindow[]>();
const hiddenLoaded = new Set<string>();
const hiddenInflight = new Map<string, Promise<HiddenFeedWindow[]>>();
const hiddenListeners = new Map<string, Set<(entries: HiddenFeedWindow[]) => void>>();

function emitHidden(userId: string, entries: HiddenFeedWindow[]) {
  hiddenCache.set(userId, entries);
  const listeners = hiddenListeners.get(userId);
  if (!listeners) return;
  listeners.forEach((listener) => listener(entries));
}

function parseHidden(raw: string | null): HiddenFeedWindow[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const result: HiddenFeedWindow[] = [];
    for (const item of parsed) {
      const row = item as Partial<HiddenFeedWindow> | null;
      if (!row || typeof row.id !== 'string' || typeof row.userId !== 'string') continue;
      result.push({
        id: row.id,
        userId: row.userId,
        username: typeof row.username === 'string' ? row.username : '',
        caption: typeof row.caption === 'string' ? row.caption : null,
        createdAt: typeof row.createdAt === 'string' ? row.createdAt : '',
        hiddenAt: typeof row.hiddenAt === 'number' ? row.hiddenAt : Date.now(),
      });
    }
    return result.slice(0, HIDDEN_LIMIT);
  } catch {
    return [];
  }
}

function persistHidden(userId: string, entries: HiddenFeedWindow[]) {
  void AsyncStorage.setItem(HIDDEN_KEY_PREFIX + userId, JSON.stringify(entries)).catch(() => undefined);
}

async function ensureHiddenLoaded(userId: string): Promise<HiddenFeedWindow[]> {
  if (hiddenLoaded.has(userId)) return hiddenCache.get(userId) ?? [];
  const existing = hiddenInflight.get(userId);
  if (existing) return existing;
  const request = AsyncStorage.getItem(HIDDEN_KEY_PREFIX + userId)
    .then((raw) => parseHidden(raw))
    .catch(() => [])
    .then((entries) => {
      hiddenLoaded.add(userId);
      if (!hiddenCache.has(userId)) hiddenCache.set(userId, entries);
      return hiddenCache.get(userId) ?? entries;
    })
    .finally(() => {
      hiddenInflight.delete(userId);
    });
  hiddenInflight.set(userId, request);
  return request;
}

function entryFromPost(post: HideablePost, hiddenAt: number): HiddenFeedWindow {
  return {
    id: post.id,
    userId: post.userId,
    username: post.username,
    caption: post.caption,
    createdAt: post.createdAt,
    hiddenAt,
  };
}

export async function hideFeedWindow(userId: string, post: HideablePost): Promise<HiddenFeedWindow[]> {
  const current = await ensureHiddenLoaded(userId);
  const entry = entryFromPost(post, Date.now());
  const next = [entry, ...current.filter((item) => item.id !== entry.id)].slice(0, HIDDEN_LIMIT);
  emitHidden(userId, next);
  persistHidden(userId, next);
  return next;
}

export async function hideFeedUserWindows(
  userId: string,
  posts: HideablePost[]
): Promise<HiddenFeedWindow[]> {
  const current = await ensureHiddenLoaded(userId);
  const now = Date.now();
  const additions = posts.map((post) => entryFromPost(post, now));
  if (additions.length === 0) return current;
  const ids = new Set(additions.map((entry) => entry.id));
  const next = [...additions, ...current.filter((item) => !ids.has(item.id))].slice(0, HIDDEN_LIMIT);
  emitHidden(userId, next);
  persistHidden(userId, next);
  return next;
}

export async function restoreFeedWindow(userId: string, postId: string): Promise<HiddenFeedWindow[]> {
  const current = await ensureHiddenLoaded(userId);
  const next = current.filter((item) => item.id !== postId);
  emitHidden(userId, next);
  persistHidden(userId, next);
  return next;
}

export async function restoreAllFeedWindows(userId: string): Promise<HiddenFeedWindow[]> {
  await ensureHiddenLoaded(userId);
  emitHidden(userId, []);
  persistHidden(userId, []);
  return [];
}

/** Yöneticinin kendi cihazında akıştan gizlediği pencereler (gönderiler). */
export function useHiddenFeedWindows(userId: string | null) {
  const [state, setState] = useState<{ userId: string | null; entries: HiddenFeedWindow[] }>(() => ({
    userId,
    entries: userId ? hiddenCache.get(userId) ?? [] : [],
  }));
  const entries = useMemo(() => {
    if (state.userId === userId) return state.entries;
    if (!userId) return [];
    return hiddenCache.get(userId) ?? [];
  }, [state.userId, state.entries, userId]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const listener = (next: HiddenFeedWindow[]) => {
      if (active) setState({ userId, entries: next });
    };
    const listeners = hiddenListeners.get(userId) ?? new Set<(next: HiddenFeedWindow[]) => void>();
    listeners.add(listener);
    hiddenListeners.set(userId, listeners);
    void ensureHiddenLoaded(userId).then((next) => {
      if (active) setState({ userId, entries: next });
    });
    return () => {
      active = false;
      listeners.delete(listener);
      if (listeners.size === 0) hiddenListeners.delete(userId);
    };
  }, [userId]);

  const hiddenIds = useMemo(() => new Set(entries.map((entry) => entry.id)), [entries]);

  const hideWindow = useCallback(
    (post: HideablePost) => {
      if (!userId) return;
      void hideFeedWindow(userId, post);
    },
    [userId]
  );
  const hideUserWindows = useCallback(
    (posts: HideablePost[]) => {
      if (!userId) return;
      void hideFeedUserWindows(userId, posts);
    },
    [userId]
  );
  const restoreWindow = useCallback(
    (postId: string) => {
      if (!userId) return;
      void restoreFeedWindow(userId, postId);
    },
    [userId]
  );
  const restoreAll = useCallback(() => {
    if (!userId) return;
    void restoreAllFeedWindows(userId);
  }, [userId]);

  return { entries, hiddenIds, hideWindow, hideUserWindows, restoreWindow, restoreAll };
}
