import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';
import type * as ExpoAudio from 'expo-audio';

let runtimePromise: Promise<typeof ExpoAudio | null> | null = null;

/**
 * Bu derlemede expo-audio native modülü var mı? Eski dev client'larda modül
 * bulunmayabilir; paketi hiç `require` etmeden önce buraya bakılır. Metro,
 * paket başlatma hatasını try/catch'e rağmen fatal bildirdiği için ses
 * özellikleri yalnız modül gerçekten varsa yüklenir. Web'de native modül
 * aranmaz; expo-audio'nun web uygulaması kullanılır.
 */
export function audioNativeAvailable(): boolean {
  if (Platform.OS === 'web') return false;
  try {
    return requireOptionalNativeModule('ExpoAudio') != null;
  } catch {
    return false;
  }
}

/** expo-audio paketini tembel yükler; native modül yoksa `null` döner. */
export function loadAudioRuntime(): Promise<typeof ExpoAudio | null> {
  // Web'de expo-audio'nun web uygulaması native modül gerektirmez.
  if (Platform.OS !== 'web' && !audioNativeAvailable()) return Promise.resolve(null);
  if (!runtimePromise) runtimePromise = import('expo-audio').catch(() => null);
  return runtimePromise;
}
