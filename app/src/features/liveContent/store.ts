import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { fetchContentBundle } from './api';
import type { ContentBundle, ContentModule, ContentNote } from './types';

/**
 * Canlı içerik kasası (duyurular deseni):
 *   * modül notları ve metin ezmeleri açılışta bir kez ağdan çekilir,
 *   * dil başına AsyncStorage'a yazılır; ağ yoksa son bilinen kopya kullanılır,
 *   * uygulama öne gelince (en fazla 15 saniyede bir) sessizce tazelenir,
 *   * sözlük çevirisi `getLiveTextOverride` ile bu kasadan senkron okur.
 */

const STORAGE_PREFIX = 'sigo.liveContent.v1.';
const FETCH_COOLDOWN_MS = 60_000;
const FOREGROUND_THROTTLE_MS = 15_000;

interface CachedBundle {
  locale: string;
  notes: ContentNote[];
  texts: Record<string, string>;
  savedAt: number;
}

let activeLanguage = '';
let notes: ContentNote[] = [];
let loadedAt: number | null = null;
let lastAttemptAt = 0;
let inflight: Promise<void> | null = null;
let inflightLanguage = '';
let hydratedLanguage = '';
const textsByLanguage: Record<string, Record<string, string>> = {};
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function storageKey(language: string): string {
  return STORAGE_PREFIX + language;
}

function notesFor(module: ContentModule): ContentNote[] {
  return notes.filter((note) => note.module === module);
}

function parseCached(raw: string | null): CachedBundle | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CachedBundle>;
    const cachedNotes = Array.isArray(parsed.notes) ? (parsed.notes as ContentNote[]) : [];
    const cachedTexts: Record<string, string> = {};
    if (parsed.texts && typeof parsed.texts === 'object') {
      for (const [key, value] of Object.entries(parsed.texts)) {
        if (typeof value === 'string' && value.length > 0) cachedTexts[key] = value;
      }
    }
    return {
      locale: typeof parsed.locale === 'string' ? parsed.locale : '',
      notes: cachedNotes,
      texts: cachedTexts,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : 0,
    };
  } catch {
    return null;
  }
}

async function hydrate(language: string): Promise<void> {
  if (hydratedLanguage === language) return;
  hydratedLanguage = language;
  try {
    const cached = parseCached(await AsyncStorage.getItem(storageKey(language)));
    if (!cached || activeLanguage !== language) return;
    // Ağdan daha taze veri geldiyse önbellek onu ezmesin.
    if (loadedAt && loadedAt > cached.savedAt) return;
    textsByLanguage[language] = cached.texts;
    // Ağ tazelemesi arada not getirdiyse eski önbellek notları ezmesin.
    if (notes.length === 0) notes = cached.notes;
    emit();
  } catch {
    // Depolama okunamazsa sessizce devam et.
  }
}

function applyBundle(language: string, bundle: ContentBundle): void {
  textsByLanguage[language] = bundle.texts;
  if (activeLanguage === language) {
    notes = bundle.notes;
    loadedAt = Date.now();
    emit();
  }
  const payload: CachedBundle = {
    locale: bundle.locale,
    notes: bundle.notes,
    texts: bundle.texts,
    savedAt: Date.now(),
  };
  void AsyncStorage.setItem(storageKey(language), JSON.stringify(payload)).catch(() => undefined);
}

/** Etkin dil için canlı içerik paketini çeker. Hatalar sessizce yutulur (yerleşik metinler geçerli kalır). */
export function refreshLiveContent(language: string, force = false): Promise<void> {
  if (!language) return Promise.resolve();
  if (inflight && inflightLanguage === language) return inflight;
  if (!force && loadedAt && Date.now() - loadedAt < FETCH_COOLDOWN_MS) return Promise.resolve();
  lastAttemptAt = Date.now();
  inflightLanguage = language;
  inflight = fetchContentBundle(language)
    .then((bundle) => applyBundle(language, bundle))
    .catch(() => undefined)
    .finally(() => {
      inflight = null;
      inflightLanguage = '';
    });
  return inflight;
}

/** I18nProvider tarafından dil değiştikçe çağrılır. */
export function ensureLiveContent(language: string): void {
  if (!language) return;
  if (activeLanguage !== language) {
    activeLanguage = language;
    notes = [];
    loadedAt = null;
    emit();
    void hydrate(language);
  }
  void refreshLiveContent(language, false);
}

export function getLiveTextOverride(language: string, key: string): string | undefined {
  const map = textsByLanguage[language];
  if (!map) return undefined;
  const value = map[key];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export function subscribeLiveContent(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useLiveNotes(module: ContentModule): ContentNote[] {
  const [items, setItems] = useState<ContentNote[]>(() => notesFor(module));
  useEffect(() => {
    const update = () => setItems(notesFor(module));
    update();
    return subscribeLiveContent(update);
  }, [module]);
  return items;
}

// Uygulama öne gelince sessiz tazeleme (aşırı istek atmamak için 15 sn tabanı).
AppState.addEventListener('change', (next) => {
  if (next !== 'active' || !activeLanguage) return;
  if (Date.now() - lastAttemptAt < FOREGROUND_THROTTLE_MS) return;
  void refreshLiveContent(activeLanguage, true);
});
