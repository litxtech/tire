import { useIsFocused } from 'expo-router';
import { useSyncExternalStore } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

/**
 * Süsleme (ortam) animasyonları için ortak hareket kapısı.
 *
 * Keşfet/Profil başlıklarındaki nabız, parlama ve kayan yazı döngüleri native
 * sürücüyle sürekli kare üretir. Sekmeler ağaçta mounted kaldığı için bu
 * döngüler başka sekmedeyken de dönmeye devam ediyordu (ısınma, pil). Karar tek
 * yerde verilir: süs döngüsü yalnızca ekran odaktayken ve uygulama ön plandayken
 * çalışır; sekme değişince ya da uygulama arka plana düşünce durur.
 */

let foreground = AppState.currentState === 'active';
const foregroundListeners = new Set<() => void>();
let appStateBound = false;

function handleAppState(state: AppStateStatus): void {
  const next = state === 'active';
  if (next === foreground) return;
  foreground = next;
  foregroundListeners.forEach((listener) => listener());
}

function subscribeForeground(listener: () => void): () => void {
  if (!appStateBound) {
    appStateBound = true;
    AppState.addEventListener('change', handleAppState);
  }
  foregroundListeners.add(listener);
  return () => {
    foregroundListeners.delete(listener);
  };
}

function getForeground(): boolean {
  return foreground;
}

/** Uygulama ön planda mı? (Tek modül dinleyicisi tüm bileşenlerce paylaşılır.) */
export function useAppForeground(): boolean {
  return useSyncExternalStore(subscribeForeground, getForeground, () => true);
}

/**
 * Süs animasyonu çalışmalı mı: ekran odakta mı ve uygulama ön planda mı?
 * Yalnızca gezinme bağlamı kesin olan ekran bileşenlerinde kullanılır.
 */
export function useDecorativeMotion(): boolean {
  const focused = useIsFocused();
  const foregroundNow = useAppForeground();
  return focused && foregroundNow;
}
