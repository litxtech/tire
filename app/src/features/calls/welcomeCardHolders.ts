import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { useFeatureControls } from '@/features/featureControls';
import { fetchWelcomeCardHolders } from './api';

/**
 * Hoş geldin (2 dk) kartı sahiplerinin toplu önbelleği: Keşfet pencerelerinde
 * (kişi kartı, Yeni üyeler, canlı yayın pencereleri) altın kart rozeti için.
 *
 * Sunucu yalnızca kimlik listesi döner; uygunluk denetimi sunucuda yapılır.
 * İstekler kısa süre içinde toplanıp en fazla 100 kimliklik partiler halinde
 * gönderilir, sonuç kısa süre önbellekte tutulur. Rozet süslemesidir: istek
 * hatası akışı etkilemez, eldeki değer korunur ve kısa arayla yeniden denenir.
 * `calls.welcome_minutes` özellik denetimi kapalıyken hiç istek atılmaz ve
 * rozetler görünmez.
 */

const FEATURE_KEY = 'calls.welcome_minutes';
const FRESH_MS = 3 * 60_000;
const RETRY_MS = 60_000;
const BATCH_MS = 40;
const MAX_BATCH = 100;
const MAX_ENTRIES = 600;

interface CacheEntry {
  holder: boolean;
  /** Son deneme zamanı; tazelik ve yeniden deneme buradan hesaplanır. */
  at: number;
}

const cache = new Map<string, CacheEntry>();
const pending = new Set<string>();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let epoch = 0;

function emit(): void {
  for (const listener of listeners) listener();
}

function isFresh(entry: CacheEntry | undefined): boolean {
  return entry !== undefined && Date.now() - entry.at < FRESH_MS;
}

function schedule(): void {
  if (!timer && pending.size > 0) timer = setTimeout(flush, BATCH_MS);
}

function trim(): void {
  for (const key of cache.keys()) {
    if (cache.size <= MAX_ENTRIES) break;
    cache.delete(key);
  }
}

function flush(): void {
  timer = null;
  const now = Date.now();
  const due: string[] = [];
  for (const id of pending) {
    if (due.length >= MAX_BATCH) break;
    pending.delete(id);
    if (!isFresh(cache.get(id))) due.push(id);
  }
  // Parti sınırını aşan bekleyenler bir sonraki turda gider.
  schedule();
  if (due.length === 0) return;

  const startedEpoch = epoch;
  fetchWelcomeCardHolders(due)
    .then((holders) => {
      if (startedEpoch !== epoch) return;
      const stamp = Date.now();
      for (const id of due) cache.set(id, { holder: holders.has(id), at: stamp });
      trim();
      emit();
    })
    .catch(() => {
      if (startedEpoch !== epoch) return;
      // Hata sonrası kısa arayla yeniden dene; eldeki değer varsa korunur.
      const retryAt = now - FRESH_MS + RETRY_MS;
      for (const id of due) {
        cache.set(id, { holder: cache.get(id)?.holder ?? false, at: retryAt });
      }
      emit();
    });
}

function request(userId: string): void {
  if (isFresh(cache.get(userId))) return;
  if (pending.has(userId)) return;
  pending.add(userId);
  schedule();
}

let appStateBound = false;

/**
 * Uygulama öne dönünce eski önbellek kayıtları tazelenir. Dinleyici tek
 * örnek (modül düzeyi) olarak tutulur: her kart kendi AppState dinleyicisini
 * açmaz, listedeki onlarca kart için ayrı abonelik oluşmaz.
 */
function bindAppState(): void {
  if (appStateBound) return;
  appStateBound = true;
  AppState.addEventListener('change', (state) => {
    if (state !== 'active' || listeners.size === 0) return;
    for (const id of cache.keys()) request(id);
  });
}

function subscribe(listener: () => void): () => void {
  bindAppState();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Kullanıcının şu an geçerli hoş geldin kartı var mı (pencere rozeti). */
export function useWelcomeCardHolder(userId: string | null | undefined): boolean {
  const controls = useFeatureControls();
  const active = controls.ready && controls.isEnabled(FEATURE_KEY);
  const snapshot = useSyncExternalStore(
    subscribe,
    () => (active && userId ? cache.get(userId)?.holder === true : false),
    () => false
  );
  useEffect(() => {
    if (!active || !userId) return undefined;
    request(userId);
    return undefined;
  }, [active, userId]);
  return snapshot;
}

/**
 * Tek kullanıcının önbelleğini düşürür (ör. hoş geldin araması bitince kart
 * tüketildi; rozet bir sonraki listede hemen kalkar).
 */
export function invalidateWelcomeCardHolder(userId: string | null | undefined): void {
  if (!userId) return;
  if (!cache.delete(userId)) return;
  emit();
}
