import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { AppState, Image } from 'react-native';
import type { AppLanguage } from '@/i18n';
import { supabase } from '@/services/supabase';
import {
  WARDROBE,
  type WardrobeGender,
  type WardrobeItem,
  type WardrobeSlot,
} from './wardrobe.generated';
import { extraWardrobeItems, findExtraWardrobeItem } from './wardrobeExtras';

/**
 * Yönetici onaylı uzaktan gardırop kataloğu.
 *
 * Paket içi parçalar uygulamayla gelir (wardrobe.generated.ts). Yeni giysi,
 * ayakkabı, saç, sakal gibi parçalar uygulama güncellemesi olmadan yönetim
 * panelinden eklenir: panelde taban manken üzerinde önizlenir, onaylanıp
 * yayına alınınca uygulama `get_avatar_wardrobe_catalog()` RPC'siyle listeyi
 * alır ve gardırop ızgarasına ekler. Sunucu yalnızca "published" ve "hidden"
 * satırları döndürür; taslaklar uygulamaya asla ulaşmaz.
 *
 * Önbellek: özellik tanıtımlarıyla aynı desen — AsyncStorage'a yazılır,
 * uygulama öne gelince en fazla 60 saniyede bir istek atılır, ağ yoksa son
 * bilinen liste kullanılır.
 */
const STORAGE_KEY = 'sigo.avatar-wardrobe.v1';
const FETCH_COOLDOWN_MS = 60_000;

const CODE_PATTERN = /^[fm]-(?:top|bottom|shoes|slippers|hair|beard)-[a-z0-9][a-z0-9-]{0,47}$/;
const SWATCH_PATTERN = /^#[0-9A-Fa-f]{6}$/;

const CANVAS_W = 768;
const CANVAS_H = 1024;

export interface LocalizedText {
  tr?: string;
  en?: string;
}

export type RemoteWardrobeStatus = 'published' | 'hidden';

export interface RemoteWardrobeEntry {
  /** Kalıcı parça kodu (ör. f-top-hoodie-cream-2); kayıtlı karakterde bu kimlik tutulur. */
  id: string;
  dbId: string;
  gender: WardrobeGender;
  slot: WardrobeSlot;
  name: LocalizedText;
  colorName: LocalizedText;
  swatch: string;
  layerUrl: string;
  x: number;
  y: number;
  w: number;
  h: number;
  status: RemoteWardrobeStatus;
  sortOrder: number;
  /** İlk yayın tarihi (ISO); "Yeni" etiketi penceresini besler. */
  since?: string;
}

export interface WardrobeCatalogSnapshot {
  version: number;
  entries: RemoteWardrobeEntry[];
  /** `${gender}:${slot}:${id}` → çizime hazır paket parçası (kaynak nesnesi sabit). */
  items: ReadonlyMap<string, WardrobeItem>;
}

const EMPTY_SNAPSHOT: WardrobeCatalogSnapshot = {
  version: 0,
  entries: [],
  items: new Map(),
};

let snapshot: WardrobeCatalogSnapshot = EMPTY_SNAPSHOT;
const listeners = new Set<() => void>();
let hydrated = false;
let started = false;
let loadedAt = 0;
/** Bu oturumda sunucudan en az bir kez başarıyla liste alındı mı? */
let syncedOnce = false;
let inflight: Promise<void> | null = null;

function emit(): void {
  for (const listener of listeners) listener();
}

function toInt(value: unknown): number | null {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return null;
  return Math.trunc(num);
}

function normalizeLocalized(value: unknown, maxLength: number): LocalizedText {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const record = value as Record<string, unknown>;
  const tr = typeof record.tr === 'string' ? record.tr.trim().slice(0, maxLength) : '';
  const en = typeof record.en === 'string' ? record.en.trim().slice(0, maxLength) : '';
  const out: LocalizedText = {};
  if (tr) out.tr = tr;
  if (en) out.en = en;
  return out;
}

function isBundledId(gender: WardrobeGender, slot: WardrobeSlot, id: string): boolean {
  return (
    WARDROBE[gender][slot].some((item) => item.id === id) ||
    findExtraWardrobeItem(gender, slot, id) !== null
  );
}

function normalizeEntry(value: unknown): RemoteWardrobeEntry | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const code = typeof row.code === 'string' ? row.code.trim().toLowerCase() : '';
  if (!CODE_PATTERN.test(code)) return null;
  const gender: WardrobeGender = code.startsWith('f-') ? 'female' : 'male';
  const slot = code.split('-')[1] as WardrobeSlot;
  if (row.gender !== undefined && row.gender !== gender) return null;
  if (row.slot !== undefined && row.slot !== slot) return null;
  if (row.status !== 'published' && row.status !== 'hidden') return null;
  const status: RemoteWardrobeStatus = row.status;
  const layerUrl = typeof row.layer_url === 'string' ? row.layer_url.trim() : '';
  if (!layerUrl.startsWith('https://') || layerUrl.length > 1000) return null;
  const swatch =
    typeof row.swatch === 'string' && SWATCH_PATTERN.test(row.swatch)
      ? row.swatch.toUpperCase()
      : '#CCCCCC';
  const x = toInt(row.x);
  const y = toInt(row.y);
  const w = toInt(row.w);
  const h = toInt(row.h);
  if (x === null || y === null || w === null || h === null) return null;
  if (x < 0 || x > CANVAS_W - 1 || y < 0 || y > CANVAS_H - 1) return null;
  if (w < 8 || w > CANVAS_W || h < 8 || h > CANVAS_H) return null;
  if (x + w > CANVAS_W || y + h > CANVAS_H) return null;
  const name = normalizeLocalized(row.name, 60);
  if (!name.tr && !name.en) return null;
  const colorName = normalizeLocalized(row.color_name, 40);
  const sortOrder = toInt(row.sort_order) ?? 0;
  const sinceRaw = typeof row.since === 'string' ? row.since.trim() : '';
  const since = sinceRaw && !Number.isNaN(Date.parse(sinceRaw)) ? sinceRaw : undefined;
  return {
    id: code,
    dbId: typeof row.id === 'string' ? row.id : '',
    gender,
    slot,
    name,
    colorName,
    swatch,
    layerUrl,
    x,
    y,
    w,
    h,
    status,
    sortOrder,
    ...(since ? { since } : {}),
  };
}

function normalizeList(raw: unknown): RemoteWardrobeEntry[] {
  let list: unknown = raw;
  if (list && typeof list === 'object' && !Array.isArray(list)) {
    list = (list as { items?: unknown }).items;
  }
  if (!Array.isArray(list)) return [];
  const out: RemoteWardrobeEntry[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    const entry = normalizeEntry(item);
    if (!entry || seen.has(entry.id)) continue;
    // paket içi bir parçayla aynı koda sahip uzaktan kayıt listelenmez
    if (isBundledId(entry.gender, entry.slot, entry.id)) continue;
    seen.add(entry.id);
    out.push(entry);
  }
  out.sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  return out;
}

function toWardrobeItem(entry: RemoteWardrobeEntry): WardrobeItem {
  return {
    id: entry.id,
    designKey: null,
    colorKey: null,
    name: entry.name,
    colorName: entry.colorName,
    swatch: entry.swatch,
    ...(entry.since ? { since: entry.since } : {}),
    layer: {
      // paket içi require() gibi sabit kaynak: aynı adres için aynı nesne korunur
      source: { uri: entry.layerUrl },
      x: entry.x,
      y: entry.y,
      w: entry.w,
      h: entry.h,
    },
  };
}

function applyEntries(next: RemoteWardrobeEntry[]): void {
  const items = new Map<string, WardrobeItem>();
  for (const entry of next) {
    items.set(`${entry.gender}:${entry.slot}:${entry.id}`, toWardrobeItem(entry));
  }
  snapshot = { version: snapshot.version + 1, entries: next, items };
  emit();
}

async function hydrate(): Promise<void> {
  if (hydrated) return;
  hydrated = true;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const cached = normalizeList(JSON.parse(raw) as unknown);
    if (cached.length && snapshot.entries.length === 0) {
      applyEntries(cached);
    }
  } catch {
    // bozuk önbellek yok sayılır
  }
}

/** Sunucudan kataloğu çeker; hata olursa son bilinen liste korunur. */
export function refreshRemoteWardrobe(force = false): Promise<void> {
  if (inflight) return inflight;
  if (!force && Date.now() - loadedAt < FETCH_COOLDOWN_MS) return Promise.resolve();
  inflight = (async () => {
    try {
      const { data, error } = await supabase.rpc('get_avatar_wardrobe_catalog');
      if (error) throw new Error(error.message);
      const next = normalizeList(data);
      syncedOnce = true;
      loadedAt = Date.now();
      applyEntries(next);
      void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => undefined);
      for (const entry of next) {
        if (entry.status === 'published') {
          void Image.prefetch(entry.layerUrl).catch(() => undefined);
        }
      }
    } catch {
      // erişilemezse varsayılan (paket içi) parçalar ve önbellek kullanılır
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

function ensureStarted(): void {
  if (started) {
    void refreshRemoteWardrobe();
    return;
  }
  started = true;
  void hydrate().then(() => refreshRemoteWardrobe());
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void refreshRemoteWardrobe();
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): WardrobeCatalogSnapshot {
  return snapshot;
}

/** Katalog sürümü: değişince katmanları çizen bileşenler yeniden çözümler. */
export function useRemoteWardrobeSnapshot(): WardrobeCatalogSnapshot {
  useEffect(() => {
    ensureStarted();
  }, []);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * Sunucudan gelen parçayı (yayında veya gizli) çözümler. Taslaklar hiç
 * gelmediği için burada bulunmaz; paket içi parçalar ayrıca aranır.
 */
export function findRemoteWardrobeItem(
  gender: WardrobeGender,
  slot: WardrobeSlot,
  id: string | null | undefined,
  catalog: WardrobeCatalogSnapshot = snapshot
): WardrobeItem | null {
  if (!id) return null;
  return catalog.items.get(`${gender}:${slot}:${id}`) ?? null;
}

/**
 * Kimlik yönetici panelinden oluşturulmuş bir parça koduna benziyor mu?
 * (`f-top-hoodie-2`, `m-hair-fade-black` …)
 */
export function looksLikeRemoteWardrobeId(
  gender: WardrobeGender,
  slot: WardrobeSlot,
  id: string | null | undefined
): boolean {
  if (!id || !CODE_PATTERN.test(id)) return false;
  return id.startsWith(`${gender === 'female' ? 'f' : 'm'}-${slot}-`);
}

/**
 * Katalog bu oturumda henüz başarıyla alınmadıysa, kayıtlı karakterdeki
 * tanınmayan uzaktan parça kimlikleri silinmez (soğuk açılışta gardırop
 * görünümü bozulmasın diye). İlk başarılı listeden sonra bilinmeyen kimlikler
 * (sunucuda artık olmayan parçalar) temizlenir.
 */
export function isRemoteWardrobePending(): boolean {
  return !syncedOnce;
}

/** Uzaktan parçanın görünen adı: uygulama dili Türkçeyse tr, değilse en (yoksa diğeri). */
export function localizedRemoteName(
  name: LocalizedText | null | undefined,
  language: AppLanguage
): string {
  if (!name) return '';
  if (language === 'tr') return name.tr || name.en || '';
  return name.en || name.tr || '';
}

/**
 * Bir cinsiyet/bölüm için yayındaki (published) uzaktan parçalar. "Yeni"
 * etiketi sayımı gibi kanca dışı yerlerde anlık katalog okunur.
 */
export function publishedRemoteWardrobeEntries(
  gender: WardrobeGender,
  slot: WardrobeSlot
): RemoteWardrobeEntry[] {
  return snapshot.entries.filter(
    (entry) => entry.gender === gender && entry.slot === slot && entry.status === 'published'
  );
}

/**
 * Gardırop sekmesinde listelenecek parçalar: önce paket içi parçalar, ardından
 * yayındaki (published) uzaktan parçalar. Gizli (hidden) parçalar listelenmez
 * ama kayıtlı karakterlerde çizilmeye devam eder.
 */
export function useWardrobeItems(gender: WardrobeGender, slot: WardrobeSlot): WardrobeItem[] {
  const catalog = useRemoteWardrobeSnapshot();
  return useMemo(() => {
    const bundled = [...WARDROBE[gender][slot], ...extraWardrobeItems(gender, slot)];
    const remote: WardrobeItem[] = [];
    for (const entry of catalog.entries) {
      if (entry.gender !== gender || entry.slot !== slot || entry.status !== 'published') continue;
      const item = catalog.items.get(`${entry.gender}:${entry.slot}:${entry.id}`);
      if (item) remote.push(item);
    }
    if (remote.length === 0) return bundled;
    return [...bundled, ...remote];
  }, [gender, slot, catalog]);
}
