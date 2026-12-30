import { useSyncExternalStore } from 'react';
import { supabase } from '@/services/supabase';
import {
  clampDiscoverCardColumns,
  DISCOVER_CARD_COLUMNS_DEFAULT,
} from './cardGrid';

/**
 * Kişiler (Keşfet) kart ızgarası düzeni — yönetici panelinden seçilen sütun
 * sayısı (1 büyük, 2 orta, 3 küçük). Değer istemcide kısa süreli bellekte
 * tutulur (60 sn) ve tek istekle tazelenir; RPC hata verirse son bilinen
 * değer (ilk açılışta varsayılan 2 sütun) korunur.
 */
const DISCOVER_LAYOUT_TTL_MS = 60_000;

let currentColumns: number = DISCOVER_CARD_COLUMNS_DEFAULT;
let loadedAt = 0;
let inflight: Promise<number> | null = null;
const listeners = new Set<() => void>();

export function getDiscoverCardColumns(): number {
  return currentColumns;
}

export function subscribeDiscoverLayoutSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function publishColumns(next: number): void {
  if (next === currentColumns) return;
  currentColumns = next;
  for (const listener of listeners) listener();
}

export async function loadDiscoverLayoutSettings(force = false): Promise<number> {
  if (!force && loadedAt > 0 && Date.now() - loadedAt < DISCOVER_LAYOUT_TTL_MS) {
    return currentColumns;
  }
  if (!force && inflight) return inflight;
  const request = (async () => {
    try {
      const { data, error } = await supabase.rpc('get_discover_layout_settings');
      if (error) throw error;
      const raw = (data ?? {}) as Record<string, unknown>;
      const next = clampDiscoverCardColumns(raw.card_columns);
      loadedAt = Date.now();
      publishColumns(next);
      return next;
    } catch {
      // Sessiz: bir sonraki tazeleme penceresinde (60 sn) yeniden denenir.
      loadedAt = Date.now();
      return currentColumns;
    }
  })().finally(() => {
    if (inflight === request) inflight = null;
  });
  inflight = request;
  return request;
}

export function useDiscoverCardColumns(): number {
  return useSyncExternalStore(
    subscribeDiscoverLayoutSettings,
    getDiscoverCardColumns,
    getDiscoverCardColumns
  );
}
