import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { getCountry } from '@/features/countries/helpers';

const COUNTRY_KEY = 'six7.country';
const COUNTRY_MODE_KEY = 'six7.countryMode';

/**
 * auto = konum/cihaz bölgesinden otomatik doldurulur ve otomatik güncellenebilir.
 * manual = kullanıcı ülkeyi kendisi seçti; otomatik algılama bu seçimi asla ezmez.
 */
export type CountryPreferenceMode = 'auto' | 'manual';

let cachedCountryCode: string | null = null;
let cachedCountryMode: CountryPreferenceMode = 'auto';
let hydrated = false;
let hydrationPromise: Promise<void> | null = null;
/** Depoya yazma yapıldıysa, geç dönen ilk okuma bu değerleri ezmesin. */
let writeVersion = 0;
const listeners = new Set<() => void>();

function publishCountryCode(code: string | null): void {
  if (cachedCountryCode === code) return;
  cachedCountryCode = code;
  listeners.forEach((listener) => listener());
}

function publishCountryMode(mode: CountryPreferenceMode): void {
  cachedCountryMode = mode;
}

function hydrate(): Promise<void> {
  if (hydrated) return Promise.resolve();
  if (!hydrationPromise) {
    const startedAtVersion = writeVersion;
    hydrationPromise = Promise.all([
      AsyncStorage.getItem(COUNTRY_KEY),
      AsyncStorage.getItem(COUNTRY_MODE_KEY),
    ])
      .then(([stored, storedMode]) => {
        if (writeVersion !== startedAtVersion) return;
        const country = getCountry(stored);
        const code = country?.active ? country.code : null;
        // Eski sürümlerde yalnızca ülke kodu yazılıyordu; kaynak bilgisi yoksa
        // mevcut tercih kullanıcının seçimi kabul edilir ve korunur.
        publishCountryMode(code ? (storedMode === 'auto' ? 'auto' : 'manual') : 'auto');
        publishCountryCode(code);
        hydrated = true;
      })
      .catch(() => {
        hydrated = true;
      })
      .finally(() => {
        hydrationPromise = null;
      });
  }
  return hydrationPromise;
}

export function getPreferredCountryCode(): string | null {
  return cachedCountryCode;
}

export function getPreferredCountryMode(): CountryPreferenceMode {
  return cachedCountryMode;
}

/** Tercih deposunu belleğe yükler; birden fazla çağrı tek okumada birleşir. */
export async function ensureCountryPreferenceLoaded(): Promise<void> {
  await hydrate();
}

/** Giriş öncesi seçilen ülke; hesap ülkesini ezmez, yalnızca formu önceden doldurur. */
export async function readPreferredCountryCode(): Promise<string | null> {
  await hydrate();
  return cachedCountryCode;
}

/**
 * Kullanıcının elle seçtiği ülkeyi kaydeder ve tercihi 'manual' olarak kilitler;
 * bundan sonra otomatik konum algılaması bu değeri değiştirmez.
 */
export async function savePreferredCountryCode(
  code: string,
  source: CountryPreferenceMode = 'manual'
): Promise<boolean> {
  const country = getCountry(code);
  if (!country?.active) return false;
  await hydrate();
  if (source === 'auto' && cachedCountryMode === 'manual') return false;
  writeVersion += 1;
  hydrated = true;
  publishCountryMode(source);
  publishCountryCode(country.code);
  await Promise.all([
    AsyncStorage.setItem(COUNTRY_KEY, country.code),
    AsyncStorage.setItem(COUNTRY_MODE_KEY, source),
  ]);
  return true;
}

/**
 * Otomatik algılanan ülkeyi uygular. Kullanıcı elle seçim yaptıysa (manual)
 * hiçbir şey yapmaz ve false döner; yarış durumlarında da manuel seçim korunur.
 */
export async function applyAutoDetectedCountryCode(code: string): Promise<boolean> {
  return savePreferredCountryCode(code, 'auto');
}

/**
 * Hesap ülkesini yerel tercihe yansıtır. Kaynak (auto/manual) korunur; yalnızca
 * değer farklıysa güncellenir. Böylece başka cihazda yapılan manuel değişiklik
 * yerelde de görünür, kayıt sırasında otomatik doldurulan ülke ise auto kalır.
 */
export async function syncPreferredCountryFromProfile(code: string | null | undefined): Promise<void> {
  const country = getCountry(code);
  if (!country?.active) return;
  await hydrate();
  if (cachedCountryCode === country.code) return;
  writeVersion += 1;
  hydrated = true;
  publishCountryCode(country.code);
  // Mod değişmez; hesap ülkesi hangi kaynakla seçildiyse o korunur.
  await AsyncStorage.setItem(COUNTRY_KEY, country.code);
}

/**
 * Ülke değişince açık ekranların (ör. coin paketleri, VIP) para birimini
 * anında güncellemesi için abonelik. Depodan ilk okuma da burada yapılır.
 */
export function usePreferredCountryCode(): string | null {
  const [code, setCode] = useState<string | null>(() => cachedCountryCode);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribePreferredCountryCode(() => {
      if (active) setCode(cachedCountryCode);
    });
    if (cachedCountryCode === null) {
      void readPreferredCountryCode()
        .then((next) => {
          if (active) setCode(next);
        })
        .catch(() => undefined);
    }
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return code;
}

export function subscribePreferredCountryCode(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
