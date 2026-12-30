// Scope policy for the identity page pyramid.
//
// The identity layer is generated in three depths:
//   hub      /{lang}/{identity}/                       (153 pages, always live)
//   country  /{lang}/{identity}/{country}/             (861 pages, always live)
//   city     /{lang}/{identity}/{country}/{city}/      (was 5,769 pages)
//
// Every city x identity combination produced near-identical templates and the
// queue grew far past what a young domain can get crawled and indexed. Search
// Console reported the city depth as "Crawled – currently not indexed", which
// burns crawl budget that the commercial hubs need. Only the strongest cities
// of each country keep their own identity page; everything else is permanently
// redirected to the country-level identity page of the same category, so the
// existing inbound links and impressions consolidate instead of 404ing.
//
// City sets are hand-ordered by population / relevance, so the index of a city
// inside its country set is the ranking signal this policy uses.

import { CITIES } from './cities.mjs';

export const IDENTITY_GENERAL_KEYS = new Set(['men', 'women', 'other']);

// Default grid: the three leading cities of a country keep a general category
// page, the two leading cities keep the niche categories.
export const DEFAULT_GENERAL_CITY_DEPTH = 3;
export const DEFAULT_NICHE_CITY_DEPTH = 2;

// Priority markets (home market + the paid-acquisition geographies the app is
// actively buying traffic for) keep a deeper city grid.
export const PRIORITY_GENERAL_CITY_DEPTH = 6;
export const PRIORITY_NICHE_CITY_DEPTH = 3;
export const PRIORITY_CITY_SCOPES = new Set([
  'tr-turkiye',
  'en-philippines',
  'fil-pilipinas',
  'es-espana',
  'es-colombia',
  'es-venezuela',
  'ar-egypt',
  'ar-morocco',
  'pt-brasil',
  'id-indonesia',
]);

// The home market gets the deepest grid: every metropolitan province is a
// search market of its own for "kızlarla sohbet / erkeklerle sohbet" queries.
export const CITY_DEPTH_OVERRIDES = new Map([['tr-turkiye', { general: 8, niche: 4 }]]);

// Demand-led exceptions. Search Console shows real, repeated queries for a few
// smaller Turkish provinces in the niche categories ("eskişehir trans",
// "uşak trans", "bolu gay", "sivas gay sohbet", "ağrı travesti"), but those
// provinces sit below the population rank cutoff. Each entry keeps only the
// categories that have actual queries, so the grid grows by ~17 pages instead
// of another 400 thin ones.
export const EXTRA_CITY_IDENTITY_PAGES = new Map([
  ['tr-turkiye-eskisehir', ['gay', 'lesbian', 'bisexual', 'transWoman', 'transMan']],
  ['tr-turkiye-usak', ['transWoman', 'transMan']],
  ['tr-turkiye-giresun', ['transWoman', 'transMan']],
  ['tr-turkiye-malatya', ['transWoman', 'transMan']],
  ['tr-turkiye-agri', ['transWoman', 'transMan']],
  ['tr-turkiye-bolu', ['gay']],
  ['tr-turkiye-sinop', ['gay']],
  ['tr-turkiye-siirt', ['gay']],
  ['tr-turkiye-sivas', ['gay']],
]);

export function identityCityDepth(countryKey, identityKey) {
  const override = CITY_DEPTH_OVERRIDES.get(countryKey);
  if (override) {
    return IDENTITY_GENERAL_KEYS.has(identityKey) ? override.general : override.niche;
  }
  const priority = PRIORITY_CITY_SCOPES.has(countryKey);
  if (IDENTITY_GENERAL_KEYS.has(identityKey)) {
    return priority ? PRIORITY_GENERAL_CITY_DEPTH : DEFAULT_GENERAL_CITY_DEPTH;
  }
  return priority ? PRIORITY_NICHE_CITY_DEPTH : DEFAULT_NICHE_CITY_DEPTH;
}

// cityKey -> index inside its own country set (0 = most important city).
let rankCache = null;
export function cityRankByCountry() {
  if (rankCache) return rankCache;
  rankCache = new Map();
  const counters = new Map();
  for (const city of CITIES) {
    const seen = counters.get(city.countryKey) || 0;
    rankCache.set(city.key, seen);
    counters.set(city.countryKey, seen + 1);
  }
  return rankCache;
}

/**
 * True when this city x identity combination keeps a page of its own.
 * General categories (chat with men / women / other gender) keep a two-city
 * wider grid than the niche categories because their query volume is broader.
 */
export function identityCityPageIsLive(city, identityKey) {
  const extras = EXTRA_CITY_IDENTITY_PAGES.get(city.key);
  if (extras && extras.includes(identityKey)) return true;
  const rank = cityRankByCountry().get(city.key);
  if (rank === undefined) return false;
  const depth = identityCityDepth(city.countryKey);
  if (rank < depth) return true;
  return IDENTITY_GENERAL_KEYS.has(identityKey) && rank < depth + 2;
}
