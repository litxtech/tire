import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

type SigoPlayIntegrityNative = {
  isSupported(): boolean;
  requestIntegrityTokenAsync(nonce: string): Promise<string>;
  getInstallInfo(): { installer?: string | null; playStore?: boolean } | null;
};

/**
 * Yerel modül yalnızca Android yapımında linkedir. iOS, web veya Expo Go'da
 * `null` döner; çağıran taraf bu durumu "doğrulama yok" olarak ele alır.
 */
function native(): SigoPlayIntegrityNative | null {
  if (Platform.OS !== 'android') return null;
  try {
    return requireOptionalNativeModule<SigoPlayIntegrityNative>('SigoPlayIntegrity');
  } catch {
    return null;
  }
}

export function isPlayIntegrityAvailable(): boolean {
  const module = native();
  if (!module) return false;
  try {
    return module.isSupported();
  } catch {
    return false;
  }
}

/**
 * @param nonce İstemcinin ürettiği tek kullanımlık değer (Google en fazla 16
 *   karakter ve yalnızca URL-güvenli karakter ister).
 * @returns Play Integrity token'ı; alınamazsa `null`.
 */
export async function requestIntegrityTokenAsync(nonce: string): Promise<string | null> {
  const module = native();
  if (!module) return null;
  const trimmed = (nonce ?? '').trim().slice(0, 16);
  if (!trimmed) return null;
  try {
    const token = await module.requestIntegrityTokenAsync(trimmed);
    return typeof token === 'string' && token.length > 0 ? token : null;
  } catch {
    return null;
  }
}

export const PLAY_INTEGRITY_NONCE_MAX = 16;

export interface AndroidInstallInfo {
  /** Uygulamayı kuran paket (Play: com.android.vending; Huawei: com.huawei.appmarket; bilinmiyorsa null). */
  installer: string | null;
  /** Cihazda Google Play Store uygulaması var mı. */
  playStore: boolean;
}

/**
 * Android'de kurulumun mağaza kaynağı. Yalnızca bilgi amaçlıdır (güncelleme
 * ekranının doğru adresi seçmesi); hiçbir güvenlik kararı buna dayanmaz.
 * Modül yoksa `null` döner, çağıran Play varsayar.
 */
export function androidInstallInfo(): AndroidInstallInfo | null {
  if (Platform.OS !== 'android') return null;
  const module = native();
  if (!module) return null;
  try {
    const raw = module.getInstallInfo();
    if (!raw) return null;
    return {
      installer: typeof raw.installer === 'string' && raw.installer ? raw.installer : null,
      playStore: Boolean(raw.playStore),
    };
  } catch {
    return null;
  }
}
