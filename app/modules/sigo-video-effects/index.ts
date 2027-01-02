import { requireOptionalNativeModule } from 'expo-modules-core';

type SigoVideoEffectsNative = {
  registerEffects(): boolean;
  syncEffects?(payload: string): boolean;
};

let attempted = false;
let nativeModule: SigoVideoEffectsNative | null = null;
let registered = false;
let syncUnsupported = false;

function loadNativeModule(): SigoVideoEffectsNative | null {
  if (attempted) return nativeModule;
  attempted = true;
  try {
    nativeModule = requireOptionalNativeModule<SigoVideoEffectsNative>('SigoVideoEffects');
  } catch {
    nativeModule = null;
  }
  return nativeModule;
}

/**
 * @livekit/react-native-webrtc fork'unun videoEffects kayitlarina (Android:
 * ProcessorProvider, iOS: LKRNProcessorProvider) bu uygulamanin varsayilan
 * renk efektlerini adlandirilmis olarak ekler. Kayit idempotenttir; native
 * modul yoksa (Expo Go, eski yapi) false doner ve cagri tarafi efekti
 * sessizce atlar.
 *
 * Efektin kendisi kamera parcasina JS uzerinden uygulanir:
 * MediaStreamTrack._setVideoEffects([name]) — bkz. features/calls/videoEffects.ts.
 */
export function registerCallVideoEffects(): boolean {
  if (attempted) return registered && nativeModule !== null;
  const module = loadNativeModule();
  if (!module) {
    registered = false;
    return false;
  }
  try {
    registered = module.registerEffects() === true;
  } catch {
    registered = false;
  }
  return registered;
}

/**
 * Canli katalogdaki efekt spesifikasyonlarini native isleyici deposuna aktarir.
 * Yeni efektler (veya guncellenen mevcut efektler) boylece uygulama derlemesi
 * olmadan uygulanabilir. Eski native derlemede `syncEffects` yoksa false doner;
 * yerlesik efektler eski davranisla calismaya devam eder.
 */
export function syncCallVideoEffects(payload: string): boolean {
  if (syncUnsupported) return false;
  if (!registerCallVideoEffects()) return false;
  const module = nativeModule;
  if (!module || typeof module.syncEffects !== 'function') {
    syncUnsupported = true;
    return false;
  }
  try {
    return module.syncEffects(payload) === true;
  } catch {
    return false;
  }
}
