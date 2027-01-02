import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Cihazın "hareketi azalt" ayarını izler. Açıkken karakter animasyonları
 * durdurulur; yalnızca sabit görsel kalır.
 *
 * Birden çok avatar/rozet aynı ayarı dinlediğinden dinleyici ve yerel köprü
 * çağrısı tüm uygulamada tek örnek üzerinden paylaşılır (sesli sohbetlerde
 * onlarca bileşenin ayrı ayrı AccessibilityInfo aboneliği açmasını önler).
 */
let reduceMotion = false;
let initialized = false;
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

function apply(value: boolean): void {
  const next = Boolean(value);
  if (next === reduceMotion) return;
  reduceMotion = next;
  emit();
}

function ensureInitialized(): void {
  if (initialized) return;
  initialized = true;
  AccessibilityInfo.isReduceMotionEnabled()
    .then(apply)
    .catch(() => undefined);
  try {
    AccessibilityInfo.addEventListener('reduceMotionChanged', apply);
  } catch {
    // Desteklenmeyen ortamda varsayılan (hareket açık) korunur.
  }
}

function subscribe(listener: () => void): () => void {
  ensureInitialized();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): boolean {
  return reduceMotion;
}

export function useReduceMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
