import { getLocales } from 'expo-localization';

export const APP_LANGUAGES = [
  'en',
  'tr',
  'es',
  'fil',
  'ko',
  'zh',
  'ar',
  'pt',
  'hi',
  'ja',
  'fr',
  'de',
  'ru',
  'id',
  'th',
  'ms',
  'fa',
] as const;

export type AppLanguage = (typeof APP_LANGUAGES)[number];

export interface LanguageMeta {
  code: AppLanguage;
  /** Kendi dilinde ad (dil seçicide gösterilir). */
  nativeName: string;
  englishName: string;
  /** Intl için BCP-47 yerel ayarı. */
  locale: string;
  rtl: boolean;
}

export const LANGUAGES: readonly LanguageMeta[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', locale: 'en-US', rtl: false },
  { code: 'tr', nativeName: 'Türkçe', englishName: 'Turkish', locale: 'tr-TR', rtl: false },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish', locale: 'es-ES', rtl: false },
  { code: 'fil', nativeName: 'Filipino', englishName: 'Filipino', locale: 'fil-PH', rtl: false },
  { code: 'ko', nativeName: '한국어', englishName: 'Korean', locale: 'ko-KR', rtl: false },
  { code: 'zh', nativeName: '简体中文', englishName: 'Simplified Chinese', locale: 'zh-Hans-CN', rtl: false },
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', locale: 'ar', rtl: true },
  { code: 'pt', nativeName: 'Português (Brasil)', englishName: 'Brazilian Portuguese', locale: 'pt-BR', rtl: false },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', locale: 'hi-IN', rtl: false },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese', locale: 'ja-JP', rtl: false },
  { code: 'fr', nativeName: 'Français', englishName: 'French', locale: 'fr-FR', rtl: false },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German', locale: 'de-DE', rtl: false },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian', locale: 'ru-RU', rtl: false },
  { code: 'id', nativeName: 'Bahasa Indonesia', englishName: 'Indonesian', locale: 'id-ID', rtl: false },
  { code: 'th', nativeName: 'ไทย', englishName: 'Thai', locale: 'th-TH', rtl: false },
  { code: 'ms', nativeName: 'Bahasa Melayu', englishName: 'Malay', locale: 'ms-MY', rtl: false },
  { code: 'fa', nativeName: 'فارسی', englishName: 'Persian', locale: 'fa-IR', rtl: true },
] as const;

const LANGUAGE_MAP = new Map<string, LanguageMeta>(LANGUAGES.map((item) => [item.code, item]));

/** Cihaz dil kodlarından (ISO 639-1/2) desteklenen dile eşleme. */
const DEVICE_LANGUAGE_MAP: Record<string, AppLanguage> = {
  en: 'en',
  tr: 'tr',
  es: 'es',
  fil: 'fil',
  tl: 'fil',
  ko: 'ko',
  zh: 'zh',
  ar: 'ar',
  pt: 'pt',
  hi: 'hi',
  ja: 'ja',
  fr: 'fr',
  de: 'de',
  ru: 'ru',
  id: 'id',
  in: 'id',
  th: 'th',
  ms: 'ms',
  fa: 'fa',
};

export const DEFAULT_LANGUAGE: AppLanguage = 'en';

export function isAppLanguage(value: unknown): value is AppLanguage {
  return typeof value === 'string' && (APP_LANGUAGES as readonly string[]).includes(value);
}

export function languageMeta(code: AppLanguage): LanguageMeta {
  return LANGUAGE_MAP.get(code) ?? LANGUAGES[0];
}

export function languageLocale(code: AppLanguage): string {
  return languageMeta(code).locale;
}

export function isRtlLanguage(code: AppLanguage): boolean {
  return languageMeta(code).rtl;
}

export function findLanguageByDeviceCode(code: string | null | undefined): AppLanguage | null {
  if (!code) return null;
  return DEVICE_LANGUAGE_MAP[code.toLowerCase()] ?? null;
}

/** Verilen cihaz yerel ayarlarından desteklenen ilk dili seçer. */
export function languageFromLocales(
  locales: readonly { languageCode?: string | null; languageTag?: string }[]
): AppLanguage {
  for (const item of locales) {
    const mapped = findLanguageByDeviceCode(item.languageCode);
    if (mapped) return mapped;
  }
  const tag = locales[0]?.languageTag?.split('-')[0];
  return findLanguageByDeviceCode(tag) ?? DEFAULT_LANGUAGE;
}

/** Cihaz dili destekleniyorsa onu, aksi halde İngilizceyi döndürür. */
export function detectDeviceLanguage(): AppLanguage {
  return languageFromLocales(getLocales());
}

/** Yalnızca cihaz bölge kodunu kullanır; konum izni veya GPS istenmez. */
export function detectDeviceRegion(): string | null {
  const region = getLocales()[0]?.regionCode;
  return region ? region.toUpperCase() : null;
}

