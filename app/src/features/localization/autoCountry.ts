import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { Platform } from 'react-native';
import { detectDeviceCountry, getCountry } from '@/features/countries/helpers';
import {
  applyAutoDetectedCountryCode,
  ensureCountryPreferenceLoaded,
  getPreferredCountryCode,
  getPreferredCountryMode,
  type CountryPreferenceMode,
} from './countryPreference';

/** Konum izni yalnızca bir kez sorulur; reddedilirse bir daha istenmez. */
const LOCATION_PROMPTED_KEY = 'six7.countryLocationPrompted';
const LOCATION_TIMEOUT_MS = 9_000;
const LAST_KNOWN_MAX_AGE_MS = 15 * 60_000;
const LAST_KNOWN_MAX_ACCURACY_M = 5_000;

export interface AutoCountryResult {
  code: string | null;
  mode: CountryPreferenceMode;
  /** Bu turda ülke gerçek konumdan (GPS/geocoder) mı algılandı? */
  fromLocation: boolean;
  /** Tercih edilen ülke bu turda değişti mi? */
  changed: boolean;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve(null);
    }, ms);
    promise
      .then((value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      })
      .catch(() => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(null);
      });
  });
}

async function permissionAllowed(requestPermission: boolean): Promise<boolean> {
  try {
    const current = await Location.getForegroundPermissionsAsync();
    if (current.granted) return true;
    if (!requestPermission || !current.canAskAgain) return false;
    const alreadyPrompted = await AsyncStorage.getItem(LOCATION_PROMPTED_KEY);
    if (alreadyPrompted === '1') return false;
    // İstek gösterilmeden önce işaretle ki uygulama yeniden açılışta tekrar sormasın.
    await AsyncStorage.setItem(LOCATION_PROMPTED_KEY, '1');
    const requested = await Location.requestForegroundPermissionsAsync();
    return requested.granted;
  } catch {
    return false;
  }
}

async function detectLocationCountry(requestPermission: boolean): Promise<string | null> {
  // Web'de tarayıcı konum izni istemiyoruz; cihaz bölgesi yedeği kullanılır.
  if (Platform.OS === 'web') return null;
  if (!(await permissionAllowed(requestPermission))) return null;
  try {
    let coords: { latitude: number; longitude: number } | null = null;
    try {
      const last = await Location.getLastKnownPositionAsync({
        maxAge: LAST_KNOWN_MAX_AGE_MS,
        requiredAccuracy: LAST_KNOWN_MAX_ACCURACY_M,
      });
      if (last) coords = { latitude: last.coords.latitude, longitude: last.coords.longitude };
    } catch {
      // Son bilinen konum yoksa güncel konum denenir.
    }
    if (!coords) {
      const current = await withTimeout(
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        LOCATION_TIMEOUT_MS
      );
      if (current) {
        coords = { latitude: current.coords.latitude, longitude: current.coords.longitude };
      }
    }
    if (!coords) return null;
    const places = await withTimeout(
      Location.reverseGeocodeAsync({ latitude: coords.latitude, longitude: coords.longitude }),
      LOCATION_TIMEOUT_MS
    );
    for (const place of places ?? []) {
      const country = getCountry(place.isoCountryCode);
      if (country?.active) return country.code;
    }
  } catch {
    return null;
  }
  return null;
}

async function runAutoCountry(requestPermission: boolean): Promise<AutoCountryResult> {
  await ensureCountryPreferenceLoaded();
  const beforeMode = getPreferredCountryMode();
  const beforeCode = getPreferredCountryCode();
  if (beforeMode === 'manual') {
    return { code: beforeCode, mode: 'manual', fromLocation: false, changed: false };
  }

  const locationCode = await detectLocationCountry(requestPermission);
  let candidate = locationCode;
  let fromLocation = Boolean(locationCode);
  if (!candidate && !beforeCode) {
    // Konum alınamazsa (izin yok / servis kapalı) cihaz bölgesiyle doldur;
    // mevcut otomatik değerin üzerine daha zayıf bir tahminle yazma.
    candidate = detectDeviceCountry()?.code ?? null;
    fromLocation = false;
  }
  if (candidate) {
    const accepted = await applyAutoDetectedCountryCode(candidate);
    if (accepted) {
      const afterCode = getPreferredCountryCode();
      return {
        code: afterCode,
        mode: 'auto',
        fromLocation,
        changed: afterCode !== beforeCode,
      };
    }
  }
  return {
    code: getPreferredCountryCode(),
    mode: getPreferredCountryMode(),
    fromLocation: false,
    changed: false,
  };
}

let inflight: Promise<AutoCountryResult> | null = null;

/**
 * Ülke ayarını konuma göre otomatik doldurur. Kullanıcı elle bir ülke
 * seçtiyse (manual) hiçbir şey yapmaz. Eşzamanlı çağrılar aynı işi paylaşır.
 */
export function ensureAutoCountry(options?: {
  requestPermission?: boolean;
}): Promise<AutoCountryResult> {
  if (inflight) return inflight;
  const run = runAutoCountry(options?.requestPermission === true).finally(() => {
    inflight = null;
  });
  inflight = run;
  return run;
}
