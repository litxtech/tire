import { COUNTRIES } from '@/features/countries/data';
import { countryName, flagEmoji, type AppLanguage } from '@/features/countries/helpers';
import { COUNTRY_TIMEZONES } from '@/features/worldClock/timezones';

/** Izgara karosunun ihtiyaç duyduğu hazır ülke verisi. */
export interface WorldClockItem {
  code: string;
  name: string;
  flag: string;
  timeZone: string;
  searchText: string;
  /**
   * Ada göre sıralamadaki sabit sıra. Gönderi sayısına göre sıralarken eşitlik
   * bozucu olarak kullanılır; böylece her yeniden sıralamada `Intl.Collator`
   * karşılaştırması yapılmaz (Android'de pahalı).
   */
  rank: number;
}

const collatorCache = new Map<string, Intl.Collator>();

export function getCollator(locale: string): Intl.Collator {
  let collator = collatorCache.get(locale);
  if (!collator) {
    try {
      collator = new Intl.Collator(locale);
    } catch {
      collator = new Intl.Collator('en');
    }
    collatorCache.set(locale, collator);
  }
  return collator;
}

/**
 * Ülke listesi dil/yerel ayar başına bir kez hazırlanır. Ekran her açılışta
 * yeniden kurulduğunda 249 ülke adı, bayrak ve arama metni tekrar üretilmez;
 * Android'de localeCompare ile iki kez sıralama giriş gecikmesinin ana nedeniydi.
 */
const itemsCache = new Map<string, WorldClockItem[]>();
const ITEMS_CACHE_LIMIT = 4;

export function getWorldClockItems(language: AppLanguage, locale: string): WorldClockItem[] {
  const key = `${language}|${locale}`;
  const cached = itemsCache.get(key);
  if (cached) return cached;
  const collator = getCollator(locale);
  const items = COUNTRIES.map((country) => {
    const name = countryName(country, language);
    return {
      code: country.code,
      name,
      flag: flagEmoji(country.code),
      timeZone: COUNTRY_TIMEZONES[country.code] ?? 'UTC',
      searchText:
        `${name} ${country.nameEn} ${country.nameTr} ${country.code} ${country.alpha3}`.toLowerCase(),
      rank: 0,
    };
  }).sort((a, b) => collator.compare(a.name, b.name));
  items.forEach((item, index) => {
    item.rank = index;
  });
  if (itemsCache.size >= ITEMS_CACHE_LIMIT) itemsCache.clear();
  itemsCache.set(key, items);
  return items;
}

/**
 * Dünya Saati düğmesine dokunulurken listeyi önceden hazırlar. Ekran açıldığında
 * 249 ülkenin adı, bayrağı ve sıralaması yeniden üretilmez.
 */
export function prewarmWorldClockItems(language: AppLanguage, locale: string): void {
  getWorldClockItems(language, locale);
}
