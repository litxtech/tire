import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { supabase } from '@/services/supabase';
import type { FeatureIntro, FeatureIntroMediaKind, FeatureIntroSurface } from './types';

/**
 * Özellik tanıtım pencereleri sunucudan `get_feature_intros()` RPC'siyle
 * okunur (yalnızca yayındaki pencereler). Kampanya panosundaki gibi önbellek
 * + uygulama öne gelince en az 60 saniyede bir tek istek kullanılır; böylece
 * Keşfet trafiği gereksiz artmaz, ağ yoksa son liste diskten gelir.
 */
const STORAGE_KEY = 'sigo.feature-intros.v1';
const FETCH_COOLDOWN_MS = 60_000;

let snapshot: FeatureIntro[] = [];
const listeners = new Set<() => void>();
let hydrated = false;
let started = false;
let loadedAt = 0;
let inflight: Promise<void> | null = null;

function emit(): void {
  for (const listener of listeners) listener();
}

function normalizeMediaKind(value: unknown): FeatureIntroMediaKind {
  return value === 'image' || value === 'video' || value === 'youtube' ? value : 'none';
}

function normalizeSurface(value: unknown): FeatureIntroSurface {
  return value === 'feed' || value === 'people' ? value : 'both';
}

function normalize(raw: unknown): FeatureIntro[] {
  if (!Array.isArray(raw)) return [];
  const items: FeatureIntro[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const id = typeof row.id === 'string' ? row.id : '';
    const title = typeof row.title === 'string' ? row.title.trim() : '';
    if (!id || !title) continue;
    const mediaKind = normalizeMediaKind(row.media_kind);
    const mediaUrl = typeof row.media_url === 'string' ? row.media_url : null;
    const youtubeId = typeof row.youtube_id === 'string' ? row.youtube_id : null;
    if (mediaKind === 'image' || mediaKind === 'video') {
      if (!mediaUrl) continue;
    } else if (mediaKind === 'youtube') {
      if (!youtubeId) continue;
    }
    const width = Number(row.width_columns);
    const widthColumns = width >= 3 ? 3 : width === 2 ? 2 : 1;
    items.push({
      id,
      title,
      body: typeof row.body === 'string' && row.body.trim() ? row.body.trim() : null,
      surface: normalizeSurface(row.surface),
      mediaKind,
      mediaUrl,
      youtubeId,
      widthColumns,
      sortOrder: Number.isFinite(Number(row.sort_order)) ? Number(row.sort_order) : 0,
    });
  }
  items.sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title));
  return items;
}

async function hydrate(): Promise<void> {
  if (hydrated) return;
  hydrated = true;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed: unknown = JSON.parse(raw);
    const cached = normalize(parsed);
    if (cached.length) {
      snapshot = cached;
      emit();
    }
  } catch {
    // bozuk önbellek yok sayılır
  }
}

/** Sunucudan yayındaki pencereleri çeker; hata olursa önceki liste korunur. */
export function refreshFeatureIntros(force = false): Promise<void> {
  if (inflight) return inflight;
  if (!force && Date.now() - loadedAt < FETCH_COOLDOWN_MS) return Promise.resolve();
  inflight = (async () => {
    try {
      const { data, error } = await supabase.rpc('get_feature_intros');
      if (error) throw new Error(error.message);
      snapshot = normalize(data);
      loadedAt = Date.now();
      emit();
      void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot)).catch(() => undefined);
    } catch {
      // erişilemezse önbellekteki pencereler kullanılmaya devam eder
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

function ensureStarted(): void {
  if (started) {
    void refreshFeatureIntros();
    return;
  }
  started = true;
  void hydrate().then(() => refreshFeatureIntros());
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void refreshFeatureIntros();
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): FeatureIntro[] {
  return snapshot;
}

/** Bir yüzeyde (akış / kişiler) görünecek yayındaki pencereler, sıra korunur. */
export function useFeatureIntros(surface: 'feed' | 'people'): FeatureIntro[] {
  useEffect(() => {
    ensureStarted();
  }, []);
  const all = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return useMemo(
    () => all.filter((item) => item.surface === 'both' || item.surface === surface),
    [all, surface]
  );
}
