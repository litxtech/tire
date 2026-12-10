import { en } from '../en';

export type TranslationKey = keyof typeof en;
export type LocaleOverrides = Partial<Record<TranslationKey, string>>;
export type LocaleDictionary = Record<TranslationKey, string>;

/**
 * Eksik anahtarlar İngilizce sözlükten tamamlanır; böylece yeni bir dil
 * eklenirken arayüz boş metin göstermez. Kapsam raporu `overrides` üzerinden alınır.
 */
export function makeLocale(overrides: LocaleOverrides): LocaleDictionary {
  return { ...en, ...overrides };
}
