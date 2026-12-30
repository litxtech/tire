import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import type { CommandRails } from './types';

/**
 * Komuta Merkezi için cache-first snapshot.
 *
 *   * Ekran açılır açılmaz son bilinen raylar (önce bellek, sonra disk) çizilir;
 *     yönetici boş iskelet beklemez.
 *   * Ağdan gelen taze snapshot arka planda yazılır ve ekranı günceller.
 *   * Ray kartlarındaki avatarlar `expo-image` bellek+disk önbelleğine önden
 *     ısıtılır; kartlar çizildiğinde resim zaten hazırdır.
 *
 * Sunucu yanıt vermezse (ör. uçak modu) son bilinen kopya ekranda kalır.
 */

const STORAGE_KEY = 'sigo.admin.commandRails.v1';
const AVATAR_PREFETCH_LIMIT = 90;

let snapshot: CommandRails | null = null;
let hydrating: Promise<CommandRails | null> | null = null;
const listeners = new Set<() => void>();
const prefetched = new Set<string>();

function emit(): void {
  for (const listener of listeners) listener();
}

function isRails(value: unknown): value is CommandRails {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<CommandRails>;
  return Array.isArray(v.rails) && !!v.summary && typeof v.summary === 'object';
}

/** Bellekteki son snapshot; henüz yoksa null. */
export function peekCommandRails(): CommandRails | null {
  return snapshot;
}

export function subscribeCommandRails(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Disk önbelleğini bir kez okur. Sayfa yeniden açıldığında ilk kare bu
 * kopyayla çizilir; ağ tazelemesi bunu her zaman ezer.
 */
export function hydrateCommandRails(): Promise<CommandRails | null> {
  if (snapshot) return Promise.resolve(snapshot);
  if (hydrating) return hydrating;
  hydrating = (async () => {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed: unknown = JSON.parse(stored);
        if (isRails(parsed)) {
          snapshot = parsed;
          emit();
        }
      }
    } catch {
      // Bozuk veya eksik önbellek sessizce yok sayılır; ağ taze veriyi getirir.
    } finally {
      hydrating = null;
    }
    return snapshot;
  })();
  return hydrating;
}

/** Ağdan gelen taze snapshot'ı belleğe ve diske yazar. */
export function storeCommandRails(value: CommandRails): void {
  snapshot = value;
  emit();
  void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(value)).catch(() => undefined);
}

/** Ray kartlarındaki avatar adreslerini önden ısıtır (bellek + disk). */
export function prefetchRailAvatars(value: CommandRails): void {
  const urls: string[] = [];
  for (const rail of value.rails ?? []) {
    for (const item of rail.items ?? []) {
      if (item.avatar) urls.push(item.avatar);
      for (const entry of item.avatars ?? []) {
        if (entry.avatar) urls.push(entry.avatar);
      }
    }
  }
  const fresh: string[] = [];
  for (const url of urls) {
    if (prefetched.has(url)) continue;
    prefetched.add(url);
    fresh.push(url);
    if (fresh.length >= AVATAR_PREFETCH_LIMIT) break;
  }
  if (fresh.length === 0) return;
  void Image.prefetch(fresh, 'memory-disk').catch(() => undefined);
}
