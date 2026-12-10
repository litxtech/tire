import AsyncStorage from '@react-native-async-storage/async-storage';
import { getCountry } from '@/features/countries/helpers';

const COUNTRY_KEY = 'six7.country';

/** Giriş öncesi seçilen ülke; hesap ülkesini ezmez, yalnızca formu önceden doldurur. */
export async function readPreferredCountryCode(): Promise<string | null> {
  const stored = await AsyncStorage.getItem(COUNTRY_KEY);
  const country = getCountry(stored);
  return country?.active ? country.code : null;
}

export async function savePreferredCountryCode(code: string): Promise<void> {
  const country = getCountry(code);
  if (!country?.active) return;
  await AsyncStorage.setItem(COUNTRY_KEY, country.code);
}
