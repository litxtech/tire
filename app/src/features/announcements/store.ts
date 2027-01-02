import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { supabase } from '@/services/supabase';
import { dismissPopupAnnouncement, fetchMyPopupAnnouncements } from './api';
import { normalizePopupAnnouncements, type PopupAnnouncement } from './types';

/**
 * Tam ekran açılır duyuruların canlı verisi.
 *
 * Sunucu yalnızca kullanıcının henüz kapatmadığı yayındaki duyuruları döndürür.
 * Kapatma anında öğe listeden hemen çıkarılır, yerel kapatma kaydı (duyuru +
 * sürüm) diske yazılır ve sunucuya bildirilir. Sunucu isteği başarısız olsa
 * bile (çevrimdışı vb.) öğe aynı sürüm için bir daha gösterilmez; bekleyen
 * kapatmalar bir sonraki yenilemede otomatik olarak tekrar gönderilir.
 *
 * Yönetici içeriği güncelleyip yeniden yayınladığında sürüm artar; yerel kayıt
 * eski sürümü kapsadığı için duyuru bir kez daha görünür.
 */
const STORAGE_KEY = 'sigo.popup-announcements.v1';
const FETCH_COOLDOWN_MS = 60_000;

export interface AnnouncementsState {
  items: PopupAnnouncement[];
  /** Sunucu bu oturumda en az bir kez başarıyla yanıt verdi mi? */
  synced: boolean;
  loading: boolean;
  refreshing: boolean;
  failed: boolean;
}

const INITIAL_STATE: AnnouncementsState = {
  items: [],
  synced: false,
  loading: false,
  refreshing: false,
  failed: false,
};

let snapshot: AnnouncementsState = INITIAL_STATE;
const listeners = new Set<() => void>();
let started = false;
let loadedAt = 0;
let inflight: Promise<void> | null = null;
let activeUserId: string | null = null;
/** Bu kullanıcının yerel olarak kapattığı duyurular: duyuru id → kapatılan sürüm. */
let dismissedRevisions: Record<string, number> = {};
/** Sunucuya henüz ulaştırılamamış kapatmalar. */
let pendingDismissals: string[] = [];
let hydratingFor: string | null = null;

function emit(): void {
  for (const listener of listeners) listener();
}

function setState(patch: Partial<AnnouncementsState>): void {
  snapshot = { ...snapshot, ...patch };
  emit();
}

function persist(): void {
  if (!activeUserId) return;
  const payload = JSON.stringify({
    uid: activeUserId,
    items: snapshot.items,
    dismissed: dismissedRevisions,
    pending: pendingDismissals,
  });
  void AsyncStorage.setItem(STORAGE_KEY, payload).catch(() => undefined);
}

function isLocallyDismissed(item: PopupAnnouncement): boolean {
  const dismissedRevision = dismissedRevisions[item.id];
  return typeof dismissedRevision === 'number' && dismissedRevision >= item.revision;
}

function filterVisible(items: PopupAnnouncement[]): PopupAnnouncement[] {
  return items.filter((item) => !isLocallyDismissed(item));
}

async function hydrateForUser(userId: string): Promise<void> {
  if (hydratingFor === userId) return;
  hydratingFor = userId;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw || activeUserId !== userId) return;
    const parsed = JSON.parse(raw) as {
      uid?: unknown;
      items?: unknown;
      dismissed?: unknown;
      pending?: unknown;
    };
    if (parsed.uid !== userId) return;
    if (parsed.dismissed && typeof parsed.dismissed === 'object') {
      const map: Record<string, number> = {};
      for (const [key, value] of Object.entries(parsed.dismissed as Record<string, unknown>)) {
        if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
          map[key] = Math.trunc(value);
        }
      }
      dismissedRevisions = { ...map, ...dismissedRevisions };
    }
    if (Array.isArray(parsed.pending)) {
      for (const id of parsed.pending) {
        if (typeof id === 'string' && id && !pendingDismissals.includes(id)) {
          pendingDismissals.push(id);
        }
      }
    }
    if (activeUserId !== userId) return;
    const cached = filterVisible(normalizePopupAnnouncements(parsed.items));
    if (cached.length > 0) {
      setState({ items: cached });
    }
  } catch {
    // Bozuk önbellek yok sayılır; sunucudan tazelenir.
  }
}

async function flushPendingDismissals(): Promise<void> {
  if (pendingDismissals.length === 0) return;
  const queue = [...pendingDismissals];
  for (const id of queue) {
    try {
      await dismissPopupAnnouncement(id);
      pendingDismissals = pendingDismissals.filter((entry) => entry !== id);
    } catch {
      // Sunucuya ulaşılamadı; yerel kapatma zaten geçerli, sonra yeniden denenir.
      break;
    }
  }
  persist();
}

/** Sunucudan güncel duyuruları çeker; hata olursa son iyi veri korunur. */
export function refreshAnnouncements(force = false): Promise<void> {
  if (inflight) return inflight;
  if (!force && Date.now() - loadedAt < FETCH_COOLDOWN_MS) return Promise.resolve();
  inflight = (async () => {
    if (snapshot.items.length > 0) {
      setState({ refreshing: true, failed: false });
    } else {
      setState({ loading: true, failed: false });
    }
    try {
      await flushPendingDismissals();
      const fetched = await fetchMyPopupAnnouncements();
      loadedAt = Date.now();
      const visible = filterVisible(fetched);
      setState({
        items: visible,
        synced: true,
        loading: false,
        refreshing: false,
        failed: false,
      });
      persist();
    } catch {
      setState({ loading: false, refreshing: false, failed: true });
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/**
 * Duyuruyu kullanıcı için kapatır. Ekrandan hemen kaldırılır, yerel olarak
 * kalıcı işaretlenir ve sunucuya bildirilir; sunucu hatası kullanıcıyı
 * etkilemez, bir sonraki yenilemede tekrar denenir.
 */
export async function dismissAnnouncement(
  announcementId: string,
  revision?: number
): Promise<void> {
  const current = snapshot.items.find((item) => item.id === announcementId);
  const resolvedRevision = revision ?? current?.revision ?? 0;
  const previous = dismissedRevisions[announcementId];
  dismissedRevisions = {
    ...dismissedRevisions,
    [announcementId]: Math.max(previous ?? 0, resolvedRevision),
  };
  if (!pendingDismissals.includes(announcementId)) {
    pendingDismissals = [...pendingDismissals, announcementId];
  }
  setState({ items: snapshot.items.filter((item) => item.id !== announcementId) });
  persist();
  await flushPendingDismissals();
}

function ensureStarted(): void {
  if (started) {
    if (activeUserId) void refreshAnnouncements();
    return;
  }
  started = true;
  void supabase.auth.getSession().then(({ data }) => {
    const uid = data.session?.user?.id ?? null;
    activeUserId = uid;
    if (!uid) return;
    void hydrateForUser(uid).then(() => {
      if (activeUserId === uid) void refreshAnnouncements(true);
    });
  });
  AppState.addEventListener('change', (state) => {
    if (state === 'active' && activeUserId) void refreshAnnouncements();
  });
  supabase.auth.onAuthStateChange((_event, session) => {
    const uid = session?.user?.id ?? null;
    const changed = uid !== activeUserId;
    activeUserId = uid;
    if (!uid) {
      loadedAt = 0;
      hydratingFor = null;
      dismissedRevisions = {};
      pendingDismissals = [];
      setState({
        items: [],
        synced: false,
        loading: false,
        refreshing: false,
        failed: false,
      });
      void AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
      return;
    }
    if (changed) {
      loadedAt = 0;
      hydratingFor = null;
      dismissedRevisions = {};
      pendingDismissals = [];
      setState({
        items: [],
        synced: false,
        loading: false,
        refreshing: false,
        failed: false,
      });
    }
    // Auth geri çağrısı içinde başka Supabase çağrısı beklenmez; kuyruğa bırakılır.
    setTimeout(() => {
      void hydrateForUser(uid).then(() => {
        if (activeUserId === uid) void refreshAnnouncements(true);
      });
    }, 0);
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): AnnouncementsState {
  return snapshot;
}

export interface UseAnnouncementsResult extends AnnouncementsState {
  refresh: (force?: boolean) => Promise<void>;
  dismiss: (announcementId: string, revision?: number) => Promise<void>;
}

/** Duyuru kapısının ve gerekli ekranların okuduğu canlı veri kancası. */
export function useAnnouncements(): UseAnnouncementsResult {
  useEffect(() => {
    ensureStarted();
  }, []);
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return {
    ...state,
    refresh: refreshAnnouncements,
    dismiss: dismissAnnouncement,
  };
}
