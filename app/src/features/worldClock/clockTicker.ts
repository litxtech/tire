import { useIsFocused } from 'expo-router';
import { useSyncExternalStore } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

/**
 * Ekranlar arasında paylaşılan, saniye başına hizalanmış tek zamanlayıcı.
 *
 * Her bileşen kendi setTimeout'unu kurmaz; abone sayısı sıfırdan büyük olduğu
 * sürece tek bir zamanlayıcı çalışır. Uygulama arka plandayken zamanlayıcı
 * durur, ön plana dönünce anında eşitlenir.
 *
 * Saniye ve dakika anlık görüntüleri ayrı tutulur: `useSyncExternalStore`
 * aynı değeri döndüren aboneyi yeniden çizmez. Böylece saniyelik saat metni
 * her saniye, dakikaya bağlı parçalar (ofset, gün/gece evresi, tarih) yalnızca
 * dakika değişince güncellenir.
 */
type Listener = () => void;

const listeners = new Set<Listener>();
let timer: ReturnType<typeof setTimeout> | null = null;
let appStateSub: { remove: () => void } | null = null;
let appActive = AppState.currentState === 'active';

let secondNow = Math.floor(Date.now() / 1000) * 1000;
let minuteNow = Math.floor(Date.now() / 60000) * 60000;

function syncSnapshots(): boolean {
  const now = Date.now();
  const nextSecond = Math.floor(now / 1000) * 1000;
  if (nextSecond === secondNow) return false;
  secondNow = nextSecond;
  const nextMinute = Math.floor(now / 60000) * 60000;
  if (nextMinute !== minuteNow) minuteNow = nextMinute;
  return true;
}

function notify() {
  listeners.forEach((listener) => listener());
}

function stopTimer() {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
}

function schedule() {
  stopTimer();
  if (listeners.size === 0 || !appActive) return;
  const delay = 1000 - (Date.now() % 1000) + 6;
  timer = setTimeout(() => {
    timer = null;
    if (syncSnapshots()) notify();
    schedule();
  }, delay);
}

function handleAppStateChange(state: AppStateStatus) {
  const next = state === 'active';
  if (next === appActive) return;
  appActive = next;
  if (appActive) {
    if (syncSnapshots()) notify();
    schedule();
    return;
  }
  stopTimer();
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  if (listeners.size === 1) {
    appStateSub = AppState.addEventListener('change', handleAppStateChange);
  }
  // Yeni abone (ör. kaydırma sonrası ekrana giren karo) güncel anlık görüntüyü
  // hemen alır; tik başına kadar en fazla bir saniye eskimiş saat göstermez.
  if (syncSnapshots()) notify();
  if (timer === null) schedule();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      stopTimer();
      appStateSub?.remove();
      appStateSub = null;
    }
  };
}

const noopSubscribe = () => () => {};

const getSecondSnapshot = () => secondNow;
const getMinuteSnapshot = () => minuteNow;

/**
 * Saniye başına hizalanmış zaman damgası; ekran odakta değilse ya da kapalıysa
 * abone olmaz. Abone olmayan bileşen (ör. ekran dışındaki karo) tik almaz.
 */
export function useClockSecond(enabled = true): number {
  const focused = useIsFocused();
  return useSyncExternalStore(
    enabled && focused ? subscribe : noopSubscribe,
    getSecondSnapshot,
    getSecondSnapshot
  );
}

/** Dakika başına hizalanmış zaman damgası; yalnızca dakika değişince yeniden çizer. */
export function useClockMinute(enabled = true): number {
  const focused = useIsFocused();
  return useSyncExternalStore(
    enabled && focused ? subscribe : noopSubscribe,
    getMinuteSnapshot,
    getMinuteSnapshot
  );
}
