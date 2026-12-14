import { useSyncExternalStore } from 'react';
import { fetchVipStatus } from './api';
import type { VipStatusSnapshot } from './types';

/**
 * VIP durumu oturum boyunca tek yerden tutulur. Sunucu tek doğruluk
 * kaynağıdır; istemci yalnızca gösterim için önbellekler.
 */
export interface VipStatusState {
  snapshot: VipStatusSnapshot | null;
  loading: boolean;
  loadedAt: number | null;
  error: boolean;
}

let state: VipStatusState = { snapshot: null, loading: false, loadedAt: null, error: false };
const listeners = new Set<() => void>();
let inflight: Promise<VipStatusSnapshot | null> | null = null;

function emit(): void {
  for (const listener of listeners) listener();
}

function setState(patch: Partial<VipStatusState>): void {
  state = { ...state, ...patch };
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getVipSnapshot(): VipStatusSnapshot | null {
  return state.snapshot;
}

export function useVipStatusState(): VipStatusState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => state
  );
}

/** Ekranların her odaklanmasında çağırabileceği, tekilleştirilmiş yükleme. */
export function loadVipStatus(options: { force?: boolean } = {}): Promise<VipStatusSnapshot | null> {
  if (inflight) return inflight;
  const fresh = state.loadedAt !== null && Date.now() - state.loadedAt < 15_000;
  if (!options.force && fresh) return Promise.resolve(state.snapshot);

  setState({ loading: true, error: false });
  inflight = fetchVipStatus()
    .then((snapshot) => {
      setState({ snapshot, loading: false, loadedAt: Date.now(), error: false });
      return snapshot;
    })
    .catch(() => {
      setState({ loading: false, error: true });
      return null;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Satın alma/geri yükleme sonrası sunucudaki güncel durumu zorla çeker. */
export function refreshVipStatus(): Promise<VipStatusSnapshot | null> {
  return loadVipStatus({ force: true });
}

export function applyVipSnapshot(snapshot: VipStatusSnapshot): void {
  setState({ snapshot, loading: false, loadedAt: Date.now(), error: false });
}
