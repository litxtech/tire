import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { Platform } from 'react-native';

/**
 * Ön plan konum izni yalnızca bir kez sorulur; reddedilirse bir daha istenmez.
 * Ülke otomatik algılama ve canlı konum kaydı aynı kapıyı paylaşır; böylece
 * uygulama açılışında iki ayrı izin penceresi üst üste açılmaz.
 */
const LOCATION_PROMPTED_KEY = 'six7.countryLocationPrompted';

let inflight: Promise<boolean> | null = null;

async function resolveForegroundPermission(requestPermission: boolean): Promise<boolean> {
  if (Platform.OS === 'web') return false;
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

export function ensureForegroundLocationPermission(
  requestPermission: boolean
): Promise<boolean> {
  if (inflight) return inflight;
  const run = resolveForegroundPermission(requestPermission).finally(() => {
    inflight = null;
  });
  inflight = run;
  return run;
}
