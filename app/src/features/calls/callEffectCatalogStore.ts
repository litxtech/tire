import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { mediaApiFetch } from '@/services/apiClient';
import {
  BUILTIN_CALL_EFFECTS,
  mergeCallEffectCatalog,
  sanitizeCatalogPayload,
  type CallEffectCatalogPayload,
  type CallEffectPreset,
} from './effectCatalog';

/**
 * Canli efekt katalogu deposu.
 *
 * Kaynak R2'deki `private/_system/call-effects/catalog.json`; istemci bunu
 * herkese acik Worker ucundan okur, cihazda son basarili kopyayi onbellekler
 * ve bilesenlere `useSyncExternalStore` ile dagitir. Yeni efekt yayinlandiginda
 * galeri, kamera onizlemesi ve gorusme ici kaydirma listesi kendiliginden
 * guncellenir; uygulama guncellemesi gerekmez.
 */
const CACHE_KEY = 'six7.callFx.catalog.v1';
const CATALOG_PATH = '/call-effects/catalog';
const FETCH_TIMEOUT_MS = 8_000;
const MIN_REFRESH_INTERVAL_MS = 12_000;

export interface CallEffectCatalogSnapshot {
  presets: readonly CallEffectPreset[];
  version: number;
  updatedAt: string | null;
  hydrated: boolean;
  syncing: boolean;
  lastError: string | null;
  source: 'builtin' | 'cache' | 'remote';
  /** Ilk canli katalog denemesi tamamlandi mi (basari veya hata)? */
  remoteChecked: boolean;
}

let snapshot: CallEffectCatalogSnapshot = {
  presets: BUILTIN_CALL_EFFECTS,
  version: 0,
  updatedAt: null,
  hydrated: false,
  syncing: false,
  lastError: null,
  source: 'builtin',
  remoteChecked: false,
};

const listeners = new Set<() => void>();
let initPromise: Promise<void> | null = null;
let inFlight: Promise<void> | null = null;
let lastFetchAt = 0;
let lastPayloadSignature = '';

function emit(next: CallEffectCatalogSnapshot) {
  snapshot = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): CallEffectCatalogSnapshot {
  return snapshot;
}

export function getCallEffectCatalogSnapshot(): CallEffectCatalogSnapshot {
  return snapshot;
}

function payloadSignature(payload: CallEffectCatalogPayload): string {
  return `${payload.version}:${JSON.stringify(payload.effects)}`;
}

function applyRemotePayload(
  payload: CallEffectCatalogPayload,
  source: 'cache' | 'remote'
) {
  lastPayloadSignature = payloadSignature(payload);
  emit({
    presets: mergeCallEffectCatalog(payload.effects),
    version: payload.version,
    updatedAt: payload.updatedAt,
    hydrated: true,
    syncing: snapshot.syncing,
    lastError: source === 'remote' ? null : snapshot.lastError,
    source,
    remoteChecked: source === 'remote' ? true : snapshot.remoteChecked,
  });
}

export function initCallEffectCatalog(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    try {
      const raw = await AsyncStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = sanitizeCatalogPayload(JSON.parse(raw) as unknown);
        if (parsed) applyRemotePayload(parsed, 'cache');
      }
    } catch {
      // Onbellek bozuksa yerlesik katalogla devam edilir.
    } finally {
      if (!snapshot.hydrated) {
        emit({ ...snapshot, hydrated: true });
      }
    }
  })();
  return initPromise;
}

export function refreshCallEffectCatalog(force = false): Promise<void> {
  if (inFlight) return inFlight;
  if (!force && Date.now() - lastFetchAt < MIN_REFRESH_INTERVAL_MS) {
    return Promise.resolve();
  }
  inFlight = (async () => {
    await initCallEffectCatalog();
    if (!snapshot.syncing) emit({ ...snapshot, syncing: true });
    try {
      const raw = await mediaApiFetch<unknown>(CATALOG_PATH, {
        unauthenticated: true,
        timeoutMs: FETCH_TIMEOUT_MS,
      });
      const payload = sanitizeCatalogPayload(raw);
      if (!payload) throw new Error('invalid_catalog');
      lastFetchAt = Date.now();
      const signature = payloadSignature(payload);
      if (signature !== lastPayloadSignature || snapshot.source !== 'remote') {
        applyRemotePayload(payload, 'remote');
        if (snapshot.syncing) emit({ ...snapshot, syncing: false });
        void AsyncStorage.setItem(CACHE_KEY, JSON.stringify(payload)).catch(() => undefined);
      } else {
        emit({ ...snapshot, syncing: false, lastError: null, source: 'remote', remoteChecked: true });
      }
    } catch {
      emit({ ...snapshot, syncing: false, lastError: 'catalog_unavailable', remoteChecked: true });
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/** Yeni efektlerin canliya cikmasini bekleyen ekranlar icin ortak hook. */
export function useCallEffectCatalog(options: { pollMs?: number } = {}) {
  const { pollMs = 0 } = options;
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    let active = true;
    void initCallEffectCatalog().then(() => {
      if (active) void refreshCallEffectCatalog();
    });
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') void refreshCallEffectCatalog();
    });
    const timer =
      pollMs > 0 ? setInterval(() => void refreshCallEffectCatalog(), pollMs) : null;
    return () => {
      active = false;
      subscription.remove();
      if (timer) clearInterval(timer);
    };
  }, [pollMs]);

  return state;
}
