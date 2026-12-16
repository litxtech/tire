import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { getCountry } from '@/features/countries/helpers';

const COUNTRY_KEY = 'six7.country';

let cachedCountryCode: string | null = null;
const listeners = new Set<() => void>();

function publishCountryCode(code: string | null): void {
  if (cachedCountryCode === code) return;
  cachedCountryCode = code;
  listeners.forEach((listener) => listener());
}

export function getPreferredCountryCode(): string | null {
  return cachedCountryCode;
}

/** Giriş öncesi seçilen ülke; hesap ülkesini ezmez, yalnızca formu önceden doldurur. */
export async function readPreferredCountryCode(): Promise<string | null> {
  const stored = await AsyncStorage.getItem(COUNTRY_KEY);
  const country = getCountry(stored);
  const code = country?.active ? country.code : null;
  publishCountryCode(code);
  return code;
}

export async function savePreferredCountryCode(code: string): Promise<void> {
  const country = getCountry(code);
  if (!country?.active) return;
  publishCountryCode(country.code);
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
