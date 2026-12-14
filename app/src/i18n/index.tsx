import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLocales } from 'expo-localization';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import {
  detectDeviceRegion,
  isAppLanguage,
  isRtlLanguage,
  languageFromLocales,
  languageLocale,
  type AppLanguage,
} from './languages';
import {
  formatDateValue,
  formatDateTimeValue,
  formatLongDateValue,
  formatNumberValue,
  formatShortDateValue,
  formatTimeValue,
  setFormatSettings,
  type CurrencyDisplayPreference,
  type DateFormatPreference,
  type TimeFormatPreference,
} from './formatting';
import { DICTIONARIES } from './locales';
import { en } from './en';
import { tr } from './tr';

export type { AppLanguage } from './languages';
export { LANGUAGES, languageMeta, languageLocale } from './languages';
export type TranslationKey = keyof typeof tr;
export type TranslationParams = Record<string, string | number>;

export const LANGUAGE_STORAGE_KEY = 'six7.language';
/** 'manual' = kullanıcı uygulama içinden dil seçti; yoksa cihaz dili izlenir. */
export const LANGUAGE_MODE_STORAGE_KEY = 'six7.languageMode';
export type LanguageMode = 'auto' | 'manual';
const PREFERENCES_STORAGE_KEY = 'six7.localization';

interface LocalizationPreferences {
  region: string | null;
  timeZone: string | null;
  dateFormat: DateFormatPreference;
  timeFormat: TimeFormatPreference;
  currencyDisplay: CurrencyDisplayPreference;
}

const DEFAULT_PREFERENCES: LocalizationPreferences = {
  region: null,
  timeZone: null,
  dateFormat: 'auto',
  timeFormat: 'auto',
  currencyDisplay: 'auto',
};

interface I18nValue {
  language: AppLanguage;
  /** auto = cihaz/telefon dili izleniyor, manual = uygulama içinden seçildi. */
  languageMode: LanguageMode;
  /** Şu anki cihaz dili (desteklenen dillerle eşlendikten sonra). */
  deviceLanguage: AppLanguage;
  locale: string;
  isRTL: boolean;
  ready: boolean;
  region: string | null;
  deviceRegion: string | null;
  timeZone: string | null;
  dateFormat: DateFormatPreference;
  timeFormat: TimeFormatPreference;
  currencyDisplay: CurrencyDisplayPreference;
  setLanguage: (language: AppLanguage) => Promise<void>;
  /** Elle seçimi bırakır; uygulama yeniden telefon dilini takip eder. */
  followDeviceLanguage: () => Promise<void>;
  setRegion: (region: string | null) => void;
  setTimeZone: (timeZone: string | null) => void;
  setDateFormat: (value: DateFormatPreference) => void;
  setTimeFormat: (value: TimeFormatPreference) => void;
  setCurrencyDisplay: (value: CurrencyDisplayPreference) => void;
  t: (key: TranslationKey, params?: TranslationParams) => string;
  translateFor: (language: AppLanguage, key: TranslationKey, params?: TranslationParams) => string;
  formatDate: (iso: string) => string;
  formatLongDate: (iso: string) => string;
  formatDateTime: (iso: string) => string;
  formatShortDate: (iso: string) => string;
  formatTime: (iso: string) => string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

const pluralRulesCache = new Map<string, Intl.PluralRules>();

function pluralRules(locale: string): Intl.PluralRules | null {
  try {
    const cached = pluralRulesCache.get(locale);
    if (cached) return cached;
    const rules = new Intl.PluralRules(locale);
    pluralRulesCache.set(locale, rules);
    return rules;
  } catch {
    return null;
  }
}

function interpolate(text: string, params?: TranslationParams): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    params[name] !== undefined ? String(params[name]) : match
  );
}

/**
 * Bölge tercihi varsa dil için geçerli BCP-47 yerel ayarını üretir.
 * Örn. en + TR => en-TR, zh + CN => zh-Hans-CN.
 */
function localeFor(language: AppLanguage, region: string | null): string {
  const base = languageLocale(language);
  if (!region || !/^[A-Z]{2}$/.test(region)) return base;
  if (language === 'zh') return `zh-Hans-${region}`;
  return `${language}-${region}`;
}

function translate(
  language: AppLanguage,
  key: TranslationKey,
  params?: TranslationParams
): string {
  const dictionary = DICTIONARIES[language] ?? DICTIONARIES.en;
  let template: string | undefined = dictionary[key];

  if (typeof params?.count === 'number') {
    const rules = pluralRules(languageLocale(language));
    const category = rules?.select(params.count) ?? (params.count === 1 ? 'one' : 'other');
    const pluralKey = `${key}.${category}` as TranslationKey;
    const otherKey = `${key}.other` as TranslationKey;
    if (dictionary[pluralKey] !== undefined) template = dictionary[pluralKey];
    else if (dictionary[otherKey] !== undefined) template = dictionary[otherKey];
  }

  return interpolate(template ?? en[key] ?? key, params);
}

function parsePreferences(raw: string | null): LocalizationPreferences {
  if (!raw) return DEFAULT_PREFERENCES;
  try {
    const parsed = JSON.parse(raw) as Partial<LocalizationPreferences>;
    return {
      region:
        typeof parsed.region === 'string' && /^[A-Z]{2}$/.test(parsed.region)
          ? parsed.region
          : null,
      timeZone: typeof parsed.timeZone === 'string' ? parsed.timeZone : null,
      dateFormat:
        parsed.dateFormat === 'dmy' || parsed.dateFormat === 'mdy' || parsed.dateFormat === 'ymd'
          ? parsed.dateFormat
          : 'auto',
      timeFormat:
        parsed.timeFormat === '12h' || parsed.timeFormat === '24h'
          ? parsed.timeFormat
          : 'auto',
      currencyDisplay:
        parsed.currencyDisplay === 'usd' || parsed.currencyDisplay === 'local'
          ? parsed.currencyDisplay
          : 'auto',
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

/** Elle seçilmiş dil tercihi (yoksa null). Otomatik modda bu anahtar temizlenir. */
export async function readStoredLanguage(): Promise<AppLanguage | null> {
  const stored = await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY);
  return isAppLanguage(stored) ? stored : null;
}

export function I18nProvider({ children }: PropsWithChildren) {
  // useLocales, işletim sistemi dili değiştiğinde yeniden render eder; böylece
  // otomatik modda telefon dili değişimi uygulama açıkken de yansır.
  const deviceLocales = useLocales();
  const deviceLanguage = useMemo(() => languageFromLocales(deviceLocales), [deviceLocales]);

  // null = otomatik (cihaz dili). Dolu = kullanıcının elle seçtiği dil.
  const [manualLanguage, setManualLanguage] = useState<AppLanguage | null>(null);
  const [preferences, setPreferences] = useState<LocalizationPreferences>(DEFAULT_PREFERENCES);
  const [ready, setReady] = useState(false);
  const preferencesRef = useRef(preferences);

  const language = manualLanguage ?? deviceLanguage;
  const languageMode: LanguageMode = manualLanguage ? 'manual' : 'auto';

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(LANGUAGE_STORAGE_KEY),
      AsyncStorage.getItem(LANGUAGE_MODE_STORAGE_KEY),
      AsyncStorage.getItem(PREFERENCES_STORAGE_KEY),
    ])
      .then(([storedLanguage, storedMode, storedPreferences]) => {
        // Eski sürümlerde yalnızca dil anahtarı yazılıyordu (kaynak bilgisi yok).
        // Bu durumda cihaz dili otomatik kabul edilir; telefon dili değişince
        // arayüz de değişsin. Elle seçim yeni sürümde 'manual' ile damgalanır.
        if (storedMode === 'manual' && isAppLanguage(storedLanguage)) {
          setManualLanguage(storedLanguage);
        }
        setPreferences(parsePreferences(storedPreferences));
      })
      .catch(() => {
        // Depolama okunamazsa cihaz dili ve varsayılan biçimler kullanılır.
      })
      .finally(() => setReady(true));
  }, []);

  const setLanguage = useCallback(async (next: AppLanguage) => {
    setManualLanguage(next);
    await Promise.all([
      AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, next),
      AsyncStorage.setItem(LANGUAGE_MODE_STORAGE_KEY, 'manual'),
    ]);
  }, []);

  const followDeviceLanguage = useCallback(async () => {
    setManualLanguage(null);
    await Promise.all([
      AsyncStorage.removeItem(LANGUAGE_STORAGE_KEY),
      AsyncStorage.setItem(LANGUAGE_MODE_STORAGE_KEY, 'auto'),
    ]);
  }, []);

  const updatePreferences = useCallback((patch: Partial<LocalizationPreferences>) => {
    const next = { ...preferencesRef.current, ...patch };
    preferencesRef.current = next;
    setPreferences(next);
    void AsyncStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(next));
  }, []);

  const setRegion = useCallback(
    (region: string | null) => updatePreferences({ region }),
    [updatePreferences]
  );
  const setTimeZone = useCallback(
    (timeZone: string | null) => updatePreferences({ timeZone }),
    [updatePreferences]
  );
  const setDateFormat = useCallback(
    (dateFormat: DateFormatPreference) => updatePreferences({ dateFormat }),
    [updatePreferences]
  );
  const setTimeFormat = useCallback(
    (timeFormat: TimeFormatPreference) => updatePreferences({ timeFormat }),
    [updatePreferences]
  );
  const setCurrencyDisplay = useCallback(
    (currencyDisplay: CurrencyDisplayPreference) => updatePreferences({ currencyDisplay }),
    [updatePreferences]
  );

  const deviceRegion = useMemo(() => detectDeviceRegion(), []);
  const activeRegion = preferences.region ?? deviceRegion;
  const locale = useMemo(() => localeFor(language, activeRegion), [language, activeRegion]);
  const isRTL = isRtlLanguage(language);

  // Biçim ayarları çocuk bileşenlerin ilk render'ında görünür olmalı; effect gecikmesi olmamalı.
  setFormatSettings({
    timeZone: preferences.timeZone,
    dateFormat: preferences.dateFormat,
    timeFormat: preferences.timeFormat,
    currencyDisplay: preferences.currencyDisplay,
  });

  const value = useMemo<I18nValue>(
    () => ({
      language,
      languageMode,
      deviceLanguage,
      locale,
      isRTL,
      ready,
      region: preferences.region,
      deviceRegion,
      timeZone: preferences.timeZone,
      dateFormat: preferences.dateFormat,
      timeFormat: preferences.timeFormat,
      currencyDisplay: preferences.currencyDisplay,
      setLanguage,
      followDeviceLanguage,
      setRegion,
      setTimeZone,
      setDateFormat,
      setTimeFormat,
      setCurrencyDisplay,
      t: (key, params) => translate(language, key, params),
      translateFor: (target, key, params) => translate(target, key, params),
      formatDate: (iso) => formatDateValue(iso, locale),
      formatLongDate: (iso) => formatLongDateValue(iso, locale),
      formatDateTime: (iso) => formatDateTimeValue(iso, locale),
      formatShortDate: (iso) => formatShortDateValue(iso, locale),
      formatTime: (iso) => formatTimeValue(iso, locale),
      formatNumber: (number, options) => formatNumberValue(number, locale, options),
    }),
    [
      language,
      languageMode,
      deviceLanguage,
      locale,
      isRTL,
      ready,
      preferences,
      deviceRegion,
      setLanguage,
      followDeviceLanguage,
      setRegion,
      setTimeZone,
      setDateFormat,
      setTimeFormat,
      setCurrencyDisplay,
    ]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n, I18nProvider içinde kullanılmalıdır');
  }
  return context;
}
