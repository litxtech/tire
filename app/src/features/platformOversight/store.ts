import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import {
  EMPTY_OVERSIGHT_STATE,
  fetchOversightState,
  joinOversightRoom,
  normalizeOversightState,
  type OversightState,
} from './api';

/**
 * Denetim modu istemci kasası (duyuru/kampanya deseni):
 *   * ilk çizim AsyncStorage'daki son bilinenden yapılır (çevrimdışı da çalışır),
 *   * ağdan gelen durum yazılır ve aboneler uyanır,
 *   * eşzamanlı çağrılar tek isteğe birleşir, zorlamada kısa soğuma vardır,
 *   * uygulama öne gelince ve açık ekran boyunca dakikada bir tazelenir.
 */

const STORAGE_KEY = 'sigo.platform-oversight.v1';
const FETCH_COOLDOWN_MS = 45_000;
const REFRESH_INTERVAL_MS = 60_000;

interface OversightSnapshot {
  state: OversightState;
  loadedAt: number;
}

let snapshot: OversightSnapshot = { state: EMPTY_OVERSIGHT_STATE, loadedAt: 0 };
let hydrated = false;
let hydrating: Promise<void> | null = null;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of Array.from(listeners)) listener();
}

function hydrate(): Promise<void> {
  if (hydrated) return Promise.resolve();
  if (hydrating) return hydrating;
  hydrating = (async () => {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as { state?: unknown; loadedAt?: unknown };
        snapshot = {
          state: normalizeOversightState(parsed?.state),
          loadedAt: Number(parsed?.loadedAt) || 0,
        };
        emit();
      }
    } catch {
      // bozuk önbellek sessizce yok sayılır; ağdan gelen onu ezer
    } finally {
      hydrated = true;
      hydrating = null;
    }
  })();
  return hydrating;
}

export function refreshOversight(force = false): Promise<void> {
  if (inflight) return inflight;
  if (!force && snapshot.loadedAt && Date.now() - snapshot.loadedAt < FETCH_COOLDOWN_MS) {
    return Promise.resolve();
  }
  inflight = (async () => {
    try {
      const next = await fetchOversightState();
      snapshot = { state: next, loadedAt: Date.now() };
      hydrated = true;
      void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot)).catch(() => undefined);
      emit();
    } catch {
      // çevrimdışı / geçici hata: mevcut bilinen durum korunur
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/** Testlerde / oturum kapanışında bellekteki durumu sıfırlar. */
export function resetOversightStore(): void {
  snapshot = { state: EMPTY_OVERSIGHT_STATE, loadedAt: 0 };
  hydrated = false;
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): OversightSnapshot {
  return snapshot;
}

/** Keşfet banner'ının abonesi: durumu döner, tazelemeyi kendisi tetikler. */
export function useOversightState(): OversightState {
  const current = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    let mounted = true;
    void hydrate().then(() => {
      if (mounted) void refreshOversight();
    });
    const onAppState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshOversight();
    });
    const timer = setInterval(() => {
      // Arka planda yoklama yapılmaz; öne dönüşte dinleyici zaten tazeler.
      if (AppState.currentState !== 'active') return;
      void refreshOversight();
    }, REFRESH_INTERVAL_MS);
    return () => {
      mounted = false;
      onAppState.remove();
      clearInterval(timer);
    };
  }, []);

  return current.state;
}

/**
 * Banner'a dokunuş: kullanıcıyı odaya katar, durumu tazeler ve oda kimliğini döner.
 * Hata mesajı sunucudan geldiği gibi (`room_banned`, `oversight_disabled`, …) fırlar.
 */
export async function joinOversightForChat(): Promise<string> {
  const conversationId = await joinOversightRoom();
  snapshot = {
    ...snapshot,
    state: {
      ...snapshot.state,
      enabled: true,
      joined: true,
      conversationId: snapshot.state.conversationId ?? conversationId,
    },
  };
  emit();
  void refreshOversight(true);
  return conversationId;
}
