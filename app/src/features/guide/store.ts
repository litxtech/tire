import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { supabase } from '@/services/supabase';
import { fetchPlatformGuide, markPlatformGuideIntroSeen } from './api';
import { normalizePlatformGuide, type PlatformGuide } from './types';

/**
 * Kullanım talimatı ve komisyon kartlarının canlı verisi.
 *
 * Oranlar uygulamaya sabit yazılmaz; `get_platform_guide()` sunucudaki güncel
 * finans ayarlarını döndürür. Özellik tanıtımlarıyla aynı desen kullanılır:
 * disk önbelleği hemen gösterilir, en fazla 60 saniyede bir yeniden okunur,
 * uygulama öne gelince ve ekran odaklanınca tazelenir. Böylece yönetici bir
 * oranı değiştirdiğinde talimat ve kartlar kendiliğinden güncellenir.
 */
const STORAGE_KEY = 'sigo.platform-guide.v1';
const FETCH_COOLDOWN_MS = 60_000;

export interface PlatformGuideState {
  guide: PlatformGuide | null;
  /** Sunucu bu oturumda en az bir kez başarıyla yanıt verdi mi? */
  synced: boolean;
  loading: boolean;
  refreshing: boolean;
  failed: boolean;
}

const INITIAL_STATE: PlatformGuideState = {
  guide: null,
  synced: false,
  loading: false,
  refreshing: false,
  failed: false,
};

let snapshot: PlatformGuideState = INITIAL_STATE;
const listeners = new Set<() => void>();
let hydrated = false;
let started = false;
let loadedAt = 0;
let inflight: Promise<void> | null = null;
let activeUserId: string | null = null;

function emit(): void {
  for (const listener of listeners) listener();
}

function setState(patch: Partial<PlatformGuideState>): void {
  snapshot = { ...snapshot, ...patch };
  emit();
}

function persist(guide: PlatformGuide): void {
  void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(guide)).catch(() => undefined);
}

async function hydrate(): Promise<void> {
  if (hydrated) return;
  hydrated = true;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const cached = normalizePlatformGuide(JSON.parse(raw));
    if (cached && !snapshot.guide) {
      setState({ guide: cached });
    }
  } catch {
    // Bozuk önbellek yok sayılır; sunucudan tazelenir.
  }
}

/** Sunucudan canlı talimat verisini çeker; hata olursa son iyi veri korunur. */
export function refreshPlatformGuide(force = false): Promise<void> {
  if (inflight) return inflight;
  if (!force && Date.now() - loadedAt < FETCH_COOLDOWN_MS) return Promise.resolve();
  inflight = (async () => {
    if (snapshot.guide) {
      setState({ refreshing: true, failed: false });
    } else {
      setState({ loading: true, failed: false });
    }
    try {
      const guide = await fetchPlatformGuide();
      loadedAt = Date.now();
      setState({ guide, synced: true, loading: false, refreshing: false, failed: false });
      persist(guide);
    } catch {
      setState({ loading: false, refreshing: false, failed: true });
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/**
 * Tanıtım kartları okundu olarak işaretlenir. Sunucu yazımı başarılı olursa
 * yerel önbellek de güncellenir; başarısızsa kartlar sonraki açılışta yeniden
 * gösterilebilir (veri kaybı olmaz).
 */
export async function markGuideIntroSeen(): Promise<boolean> {
  const current = snapshot.guide;
  if (!current) return false;
  try {
    await markPlatformGuideIntroSeen(current.introCardsVersion);
    const next: PlatformGuide = { ...current, introSeen: true };
    setState({ guide: next });
    persist(next);
    return true;
  } catch {
    return false;
  }
}

function ensureStarted(): void {
  if (started) {
    void refreshPlatformGuide();
    return;
  }
  started = true;
  void hydrate().then(() => {
    void supabase.auth.getSession().then(({ data }) => {
      const uid = data.session?.user?.id ?? null;
      activeUserId = uid;
      if (uid) void refreshPlatformGuide();
    });
  });
  AppState.addEventListener('change', (state) => {
    if (state === 'active' && activeUserId) void refreshPlatformGuide();
  });
  supabase.auth.onAuthStateChange((_event, session) => {
    const uid = session?.user?.id ?? null;
    const changed = uid !== activeUserId;
    activeUserId = uid;
    if (!uid) {
      loadedAt = 0;
      setState({ guide: null, synced: false, loading: false, refreshing: false, failed: false });
      void AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
      return;
    }
    if (changed) loadedAt = 0;
    // Auth geri çağrısı içinde başka Supabase çağrısı beklenmez; kuyruğa bırakılır.
    setTimeout(() => {
      void refreshPlatformGuide(changed);
    }, 0);
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): PlatformGuideState {
  return snapshot;
}

export interface UsePlatformGuideResult extends PlatformGuideState {
  refresh: (force?: boolean) => Promise<void>;
}

/** Talimat ekranlarının ve tanıtım kartlarının okuduğu canlı veri kancası. */
export function usePlatformGuide(): UsePlatformGuideResult {
  useEffect(() => {
    ensureStarted();
  }, []);
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return {
    ...state,
    refresh: refreshPlatformGuide,
  };
}
