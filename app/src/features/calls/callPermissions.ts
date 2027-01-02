import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

type CameraModule = typeof import('expo-camera');

let cachedModule: CameraModule | null | undefined;

/**
 * Yerel kamera modülü bu build'de var mı; hata fırlatmadan sorgulanır.
 * `ExpoCameraManager.js` modül gövdesinde yerel modülü ister; yoksa paket
 * hiç yüklenmez (eski geliştirme build'i / web).
 */
function cameraNativePresent(): boolean {
  try {
    return requireOptionalNativeModule('ExpoCamera') != null;
  } catch {
    return false;
  }
}

function loadCameraModule(): CameraModule | null {
  if (cachedModule !== undefined) return cachedModule;
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
    cachedModule = null;
    return cachedModule;
  }
  if (!cameraNativePresent()) {
    cachedModule = null;
    return cachedModule;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const loaded = require('expo-camera') as CameraModule;
    cachedModule =
      loaded != null &&
      typeof loaded.Camera?.getCameraPermissionsAsync === 'function' &&
      typeof loaded.Camera?.requestMicrophonePermissionsAsync === 'function'
        ? loaded
        : null;
  } catch {
    cachedModule = null;
  }
  return cachedModule;
}

/**
 * Görüntülü görüşme için kamera ve mikrofon çalışma zamanı izinlerini ister.
 *
 * Android'de RECORD_AUDIO izni verilmeden WebRTC mikrofon yakalaması (ve ses
 * aygıtı hattı) başlatılamaz; çağrı akışında izin istenmediği için yeni
 * kurulumlarda ses her iki yönde de gelebiliyor/duyulabiliyordu. İzin zaten
 * verilmişse sistem penceresi gösterilmez. Yerel kamera modülü olmayan
 * ortamlarda (web) eski davranış korunur ve akış engellenmez.
 */
export async function ensureCallMediaPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return true;
  const mod = loadCameraModule();
  if (!mod) return true;
  try {
    const [camera, mic] = await Promise.all([
      mod.Camera.getCameraPermissionsAsync(),
      mod.Camera.getMicrophonePermissionsAsync(),
    ]);
    let cameraOk = Boolean(camera.granted);
    if (!cameraOk) {
      cameraOk = Boolean((await mod.Camera.requestCameraPermissionsAsync()).granted);
    }
    if (!cameraOk) return false;
    let micOk = Boolean(mic.granted);
    if (!micOk) {
      micOk = Boolean((await mod.Camera.requestMicrophonePermissionsAsync()).granted);
    }
    return micOk;
  } catch {
    return false;
  }
}
