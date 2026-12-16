import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { env } from '@/config/env';
import { supabase } from '@/services/supabase';

const IDLE_MS = 30 * 60 * 1000;
const FLUSH_BATCH = 40;
const QUEUE_LIMIT = 200;
const REQUEST_TIMEOUT_MS = 4000;
const SYNC_MIN_INTERVAL_MS = 4000;
const SYNC_FORCE_INTERVAL_MS = 12000;

export type TrackerEventType = 'page_view' | 'page_leave' | 'action';

export interface TrackerEvent {
  type: TrackerEventType;
  name: string;
  page?: string | null;
  durationMs?: number;
  metadata?: Record<string, string | number | boolean | null>;
}

/** Dinamik segmentli rotalar (sohbet, profil, gönderi, arama) şablon adıyla kaydedilir. */
const DYNAMIC_ROOTS = new Set(['chat', 'u', 'post', 'call']);

let sessionId: string | null = null;
let starting = false;
let flushing = false;
let ending = false;
let currentPage: string | null = null;
let pageEnteredAt = 0;
let lastActivityAt = 0;
let lastSyncAt = 0;
let pendingRoute: string | null = null;
let queue: TrackerEvent[] = [];

export function normalizeRoute(pathname: string | null | undefined): string {
  const raw = (pathname ?? '/').split('?')[0]?.split('#')[0] ?? '/';
  const clean = raw.startsWith('/') ? raw : `/${raw}`;
  const segments = clean.split('/').filter(Boolean);
  if (segments.length === 0) return '/';
  if (DYNAMIC_ROOTS.has(segments[0]) && segments.length >= 2) {
    return `/${segments[0]}/[id]`;
  }
  return `/${segments.join('/')}`.slice(0, 200);
}

function deviceInfo(): {
  platform: string;
  osName: string;
  osVersion: string | null;
  deviceModel: string | null;
  appVersion: string | null;
} {
  const osVersion =
    Device.osVersion ?? (Platform.Version != null ? String(Platform.Version) : null);
  const osName =
    Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : Platform.OS;
  return {
    platform: Platform.OS,
    osName,
    osVersion,
    deviceModel: Device.modelName ?? null,
    appVersion: Constants.expoConfig?.version ?? null,
  };
}

async function postActivity(path: string, body: unknown): Promise<Response | null> {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      return await fetch(`${env.mediaApiUrl}${path}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

function resetState(): void {
  sessionId = null;
  currentPage = null;
  pageEnteredAt = 0;
  lastActivityAt = 0;
  lastSyncAt = 0;
  pendingRoute = null;
  queue = [];
}

/** Oturum kapanınca (çıkış / süre aşımı) istemci durumunu sıfırlar. */
export function resetActivityTracker(): void {
  resetState();
}

function enqueue(event: TrackerEvent): void {
  queue.push(event);
  if (queue.length > QUEUE_LIMIT) queue = queue.slice(queue.length - QUEUE_LIMIT);
}

function appendPageTransition(next: string): boolean {
  const now = Date.now();
  if (currentPage === next) return false;
  if (currentPage) {
    const duration = pageEnteredAt > 0 ? Math.min(Math.max(now - pageEnteredAt, 0), IDLE_MS) : 0;
    enqueue({ type: 'page_leave', name: currentPage, page: currentPage, durationMs: duration });
  }
  enqueue({ type: 'page_view', name: next, page: next });
  currentPage = next;
  pageEnteredAt = now;
  lastActivityAt = now;
  return true;
}

/** Yeni ziyaretçi oturumu başlatır; ilk giriş / günün ilk girişi bildirimi Worker'da üretilir. */
export async function startActivitySession(route: string): Promise<void> {
  if (sessionId) {
    recordPageView(route);
    return;
  }
  if (starting) {
    pendingRoute = normalizeRoute(route);
    return;
  }
  starting = true;
  try {
    const entry = pendingRoute ?? normalizeRoute(route);
    pendingRoute = null;
    const res = await postActivity('/activity/app/start', {
      ...deviceInfo(),
      entryPage: entry,
    });
    if (!res || !res.ok) {
      pendingRoute = entry;
      return;
    }
    const payload = (await res.json().catch(() => null)) as { sessionId?: string } | null;
    if (!payload?.sessionId) {
      pendingRoute = entry;
      return;
    }
    const now = Date.now();
    sessionId = payload.sessionId;
    currentPage = entry;
    pageEnteredAt = now;
    lastActivityAt = now;
    lastSyncAt = now;
    queue = [{ type: 'page_view', name: entry, page: entry }];
    const late = pendingRoute;
    pendingRoute = null;
    if (late && late !== entry) recordPageView(late);
    void syncActivity(false);
  } finally {
    starting = false;
  }
}

/** Ekran değişimini süreli sayfa olayları olarak kuyruğa yazar. */
export function recordPageView(pathname: string | null | undefined): void {
  const route = normalizeRoute(pathname);
  if (!sessionId) {
    pendingRoute = route;
    return;
  }
  const changed = appendPageTransition(route);
  if (changed) void syncActivity(false);
}

/** Kuyruktaki ekran/aksiyon olaylarını ve son görülme bilgisini Worker'a yazar. */
export async function syncActivity(force = false): Promise<void> {
  const id = sessionId;
  if (!id || flushing || ending) return;
  const now = Date.now();
  if (!force && queue.length === 0) return;
  if (!force && now - lastSyncAt < SYNC_MIN_INTERVAL_MS) return;
  if (force && queue.length === 0 && now - lastSyncAt < SYNC_FORCE_INTERVAL_MS) return;
  flushing = true;
  const batch = queue.splice(0, FLUSH_BATCH);
  try {
    const res = await postActivity('/activity/app/sync', {
      sessionId: id,
      page: currentPage,
      events: batch,
    });
    if (sessionId !== id) return;
    if (res && res.status === 404) {
      resetState();
      return;
    }
    if (res && res.ok) {
      lastSyncAt = Date.now();
    } else if (!ending) {
      queue = batch.concat(queue).slice(0, QUEUE_LIMIT);
    }
  } finally {
    flushing = false;
  }
}

/** Önemli kullanıcı aksiyonlarını (mesaj, gönderi, arama, hediye, satın alma) kaydeder. */
export function trackAction(
  name: string,
  metadata?: Record<string, string | number | boolean | null>
): void {
  if (!sessionId) return;
  enqueue({ type: 'action', name, page: currentPage, metadata });
  lastActivityAt = Date.now();
  void syncActivity(false);
}

/** Ön plan nabzı: 30 dk hareketsizlikten sonra yeni oturum açar, aksi halde tazeler. */
export async function activityHeartbeat(route: string): Promise<void> {
  if (!sessionId) {
    await startActivitySession(route);
    return;
  }
  if (Date.now() - lastActivityAt > IDLE_MS) {
    await stopActivitySession('timeout');
    await startActivitySession(route);
    return;
  }
  lastActivityAt = Date.now();
  recordPageView(route);
  await syncActivity(true);
}

/**
 * Oturumu kapatır. "logout" yalnızca günün ilk oturumundaysa ve bir kez
 * Telegram "Çıkış" bildirimine yol açar; süre aşımı sessizdir.
 */
export async function stopActivitySession(reason: 'logout' | 'timeout' = 'logout'): Promise<void> {
  const id = sessionId;
  if (!id) return;
  ending = true;
  try {
    const waitStart = Date.now();
    while (flushing && Date.now() - waitStart < 1200) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const now = Date.now();
    const events = queue.splice(0, 50);
    if (currentPage && pageEnteredAt > 0) {
      events.push({
        type: 'page_leave',
        name: currentPage,
        page: currentPage,
        durationMs: Math.min(Math.max(now - pageEnteredAt, 0), IDLE_MS),
      });
    }
    await postActivity('/activity/app/end', {
      sessionId: id,
      reason,
      page: currentPage,
      events,
      ...deviceInfo(),
    });
  } finally {
    resetState();
    ending = false;
  }
}
