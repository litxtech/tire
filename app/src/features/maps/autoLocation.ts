import * as Location from 'expo-location';
import { ensureForegroundLocationPermission } from '@/features/localization/locationPermission';
import { supabase } from '@/services/supabase';
import type { GeoPoint } from './types';

/** Güncel konum alınamazsa kullanılacak son bilinen konum sınırları. */
const CURRENT_TIMEOUT_MS = 12_000;
const FRESH_LAST_KNOWN_MAX_AGE_MS = 2 * 60_000;
const FRESH_LAST_KNOWN_MAX_ACCURACY_M = 250;
const FALLBACK_LAST_KNOWN_MAX_AGE_MS = 15 * 60_000;
const FALLBACK_LAST_KNOWN_MAX_ACCURACY_M = 5_000;

/** Aynı açılışta ardışık ön plan geçişleri sunucuya boş yazmasın. */
const MIN_CAPTURE_INTERVAL_MS = 20_000;

let inflight: Promise<boolean> | null = null;
let lastCaptureAt = 0;

function validPoint(latitude: number, longitude: number): boolean {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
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

async function readDevicePoint(): Promise<GeoPoint | null> {
  try {
    const fresh = await Location.getLastKnownPositionAsync({
      maxAge: FRESH_LAST_KNOWN_MAX_AGE_MS,
      requiredAccuracy: FRESH_LAST_KNOWN_MAX_ACCURACY_M,
    });
    if (
      fresh &&
      validPoint(fresh.coords.latitude, fresh.coords.longitude)
    ) {
      return { latitude: fresh.coords.latitude, longitude: fresh.coords.longitude };
    }
  } catch {
    // Taze kayıt yoksa güncel konum istenir.
  }

  const current = await withTimeout(
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
    CURRENT_TIMEOUT_MS
  );
  if (current && validPoint(current.coords.latitude, current.coords.longitude)) {
    return { latitude: current.coords.latitude, longitude: current.coords.longitude };
  }

  try {
    const fallback = await Location.getLastKnownPositionAsync({
      maxAge: FALLBACK_LAST_KNOWN_MAX_AGE_MS,
      requiredAccuracy: FALLBACK_LAST_KNOWN_MAX_ACCURACY_M,
    });
    if (
      fallback &&
      validPoint(fallback.coords.latitude, fallback.coords.longitude)
    ) {
      return { latitude: fallback.coords.latitude, longitude: fallback.coords.longitude };
    }
  } catch {
    // Konum hiçbir kaynaktan alınamadı.
  }
  return null;
}

/**
 * Oturum açık kullanıcının cihaz konumunu admin haritası için kaydeder.
 * Kullanıcının kendi konum paylaşımı (share_location, location_label) ve
 * yakındaki kullanıcılar için seçtiği koordinatlar değiştirilmez; sunucudaki
 * ayrı "son bilinen konum" alanları güncellenir.
 */
export function captureMyLocation(options?: { force?: boolean; requestPermission?: boolean }): Promise<boolean> {
  const requestPermission = options?.requestPermission !== false;
  const force = options?.force === true;
  if (inflight) return inflight;
  if (!force && lastCaptureAt > 0 && Date.now() - lastCaptureAt < MIN_CAPTURE_INTERVAL_MS) {
    return Promise.resolve(false);
  }
  const run = (async () => {
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session?.user?.id) return false;
      const allowed = await ensureForegroundLocationPermission(requestPermission);
      if (!allowed) return false;
      const point = await readDevicePoint();
      if (!point) return false;
      const { error } = await supabase.rpc('record_my_location', {
        p_latitude: point.latitude,
        p_longitude: point.longitude,
      });
      if (error) return false;
      lastCaptureAt = Date.now();
      return true;
    } catch {
      return false;
    }
  })().finally(() => {
    inflight = null;
  });
  inflight = run;
  return run;
}
