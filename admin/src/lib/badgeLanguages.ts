/**
 * Rozet metinlerinin (unvan + açıklama) çeviri dilleri.
 *
 * Uygulamanın desteklediği 17 dilin birebir listesidir
 * (`app/src/i18n/languages.ts`). Sunucudaki `admin_upsert_name_badge` yalnızca
 * bu anahtarları saklar; uygulama rozeti ve bilgi kartını kullanıcının
 * uygulama diline göre bu kayıttan çözer (eksikse İngilizce, sonra Türkçe).
 */
export interface BadgeLanguage {
  code: string;
  label: string;
}

export const BADGE_LANGUAGES: BadgeLanguage[] = [
  { code: 'tr', label: 'Türkçe' },
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'fil', label: 'Filipino' },
  { code: 'ko', label: '한국어' },
  { code: 'zh', label: '中文' },
  { code: 'ar', label: 'العربية' },
  { code: 'pt', label: 'Português' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'ja', label: '日本語' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'ru', label: 'Русский' },
  { code: 'id', label: 'Bahasa Indonesia' },
  { code: 'th', label: 'ไทย' },
  { code: 'ms', label: 'Bahasa Melayu' },
  { code: 'fa', label: 'فارسی' },
];

/** Formda ana alanlar (TR/EN) dışında kalan diller; isteğe bağlı çeviriler. */
export const BADGE_EXTRA_LANGUAGES: BadgeLanguage[] = BADGE_LANGUAGES.filter(
  (language) => language.code !== 'tr' && language.code !== 'en',
);

export function languageName(code: string): string {
  return BADGE_LANGUAGES.find((language) => language.code === code)?.label ?? code;
}
