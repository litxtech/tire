import {
  detectDeviceRegion,
  languageLocale,
  type AppLanguage,
} from '@/i18n/languages';
import type { CountryOption } from './data';
import { COUNTRIES } from './data';

export type { AppLanguage };

export function flagEmoji(code: string): string {
  return code
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .replace(/./g, (char) => String.fromCodePoint(127397 + char.charCodeAt(0)));
}

export function getCountry(code: string | null | undefined): CountryOption | null {
  if (!code) return null;
  return COUNTRIES.find((c) => c.code === code.toUpperCase()) ?? null;
}

export function activeCountries(): CountryOption[] {
  return COUNTRIES.filter((country) => country.active);
}

const displayNamesCache = new Map<string, Intl.DisplayNames | null>();

function regionDisplayNames(locale: string): Intl.DisplayNames | null {
  if (displayNamesCache.has(locale)) return displayNamesCache.get(locale) ?? null;
  try {
    if (typeof Intl.DisplayNames !== 'function') {
      displayNamesCache.set(locale, null);
      return null;
    }
    const names = new Intl.DisplayNames([locale], { type: 'region' });
    displayNamesCache.set(locale, names);
    return names;
  } catch {
    displayNamesCache.set(locale, null);
    return null;
  }
}

/** Ülke adı Intl.DisplayNames ile seçili arayüz dilinde, yoksa İngilizce/Türkçe yedekle gösterilir. */
export function countryName(country: CountryOption, language: AppLanguage): string {
  const names = regionDisplayNames(languageLocale(language));
  const localized = names?.of(country.code);
  if (localized && localized !== country.code) return localized;
  return language === 'tr' ? country.nameTr : country.nameEn;
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function searchCountries(query: string, language: AppLanguage): CountryOption[] {
  const q = normalize(query);
  const active = activeCountries();
  if (!q) return active;
  return active.filter((country) => {
    const dial = country.dialCode.replace('+', '');
    return (
      normalize(countryName(country, language)).includes(q) ||
      normalize(country.nameEn).includes(q) ||
      normalize(country.nameTr).includes(q) ||
      country.code.toLowerCase() === q ||
      country.alpha3.toLowerCase() === q ||
      (dial.length > 0 && dial.startsWith(q.replace('+', '')))
    );
  });
}

/** Yalnızca cihaz bölgesini kullanır; GPS veya konum izni istemez. */
export function detectDeviceCountry(): CountryOption | null {
  const country = getCountry(detectDeviceRegion());
  return country?.active ? country : null;
}
