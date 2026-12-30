// Builds inclusive identity / orientation pages:
//   hub      /{lang}/{identitySlug}/
//   country  /{lang}/{identitySlug}/{countrySlug}/
//   city     /{lang}/{identitySlug}/{countrySlug}/{citySlug}/
//
// Hub pages exist in all 17 languages. Country and city pages reuse the
// localized COUNTRIES / CITIES records of each language and are generated for
// the three general categories everywhere, while orientation / trans /
// non-binary categories are only generated for jurisdictions where such
// identities are not criminalized (RESTRICTED_COUNTRY_CLUSTERS is skipped for
// those categories; their global hub page still exists in every language).
//
// The city depth is scoped by identity-scope.mjs: leading cities per country
// keep a page, the remaining city x identity combinations are not published and
// answer with a 301 to the country page of the same category (see REDIRECTS).
import { IDENTITY_COPY, IDENTITY_KEYS } from './identity-copy.mjs';
import { IDENTITY_LOCAL_COPY } from './identity-local-copy.mjs';
import { COUNTRIES } from './countries.mjs';
import { CITIES, cityPath } from './cities.mjs';
import { LANDINGS } from './landings.mjs';
import { identityGuideMeta } from './landings-identity-guides.mjs';
import { identityCountryGuideMeta, identityCountryGuidesForLanguage } from './landings-identity-countries.mjs';
import { BLOG_POSTS, BLOG_INDEXES } from './blog.mjs';
import { LANGUAGES } from './languages/index.mjs';
import { identityCityPageIsLive } from './identity-scope.mjs';

export { IDENTITY_KEYS, IDENTITY_COPY };

export const RESTRICTED_IDENTITY_KEYS = new Set([
  'gay',
  'lesbian',
  'bisexual',
  'transWoman',
  'transMan',
  'nonBinary',
]);

// Country clusters where same-sex / trans / non-binary identities face criminal
// or severe legal risk. General categories (men, women, other) are generated
// everywhere; restricted categories only get a global hub page.
export const RESTRICTED_COUNTRY_CLUSTERS = new Set([
  'afghanistan',
  'algeria',
  'bahrain',
  'bangladesh',
  'belarus',
  'brunei',
  'cameroun',
  'egypt',
  'ethiopia',
  'ghana',
  'indonesia',
  'iran',
  'iraq',
  'jordan',
  'kenya',
  'kuwait',
  'lebanon',
  'libya',
  'malaysia',
  'morocco',
  'nigeria',
  'oman',
  'pakistan',
  'qatar',
  'rossiya',
  'saudi-arabia',
  'senegal',
  'somalia',
  'sri-lanka',
  'sudan',
  'syria',
  'tanzania',
  'tunisia',
  'uae',
  'uganda',
  'uzbekistan',
  'turkmenistan',
  'yemen',
  'zimbabwe',
]);

const CJK = /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/;

function displayLength(text) {
  let width = 0;
  for (const char of String(text)) width += CJK.test(char) ? 2 : 1;
  return width;
}

function truncateToWidth(text, max) {
  let out = '';
  let width = 0;
  for (const char of String(text)) {
    const w = CJK.test(char) ? 2 : 1;
    if (width + w > max) break;
    out += char;
    width += w;
  }
  return out.trimEnd();
}

function fill(text, vars) {
  return String(text).replace(/\{(phrase|label|country|city|areas|note|cities|hook)\}/g, (_, key) => vars[key] || '');
}

// The hub title already carries the value phrase ("— private 18+ chat"). Geo
// pages reuse it as {hook} so their titles say what the page offers instead of
// ending in a bare "· Country" fragment, which is what Search Console showed as
// a click-through drag on the identity country and city pages.
function geoHook(copy) {
  const match = String(copy.hubTitle || '').match(/—\s*(.+?)\s*\|\s*Sigo$/);
  return match ? match[1] : '';
}

function trimText(value, max) {
  const str = String(value || '');
  return str.length > max ? `${str.slice(0, max - 1).trimEnd()}…` : str;
}

export function identityHubPath(langCode, identityKey) {
  const copy = IDENTITY_COPY[langCode];
  return `/${langCode}/${copy.identities[identityKey].slug}/`;
}

// Plain object lookup built once at module load (no DOM, no heavy work) so
// resolvePath can cheaply detect identity paths before building anything.
const SLUG_LOOKUP = {};
for (const [code, copy] of Object.entries(IDENTITY_COPY)) {
  const map = {};
  for (const key of IDENTITY_KEYS) map[copy.identities[key].slug] = key;
  SLUG_LOOKUP[code] = map;
}

export function hasIdentitySlug(langCode, slug) {
  return Boolean(SLUG_LOOKUP[langCode] && SLUG_LOOKUP[langCode][slug]);
}

function existingTitleRegistry() {
  const registry = new Set();
  const add = (text) => {
    if (text) registry.add(String(text).trim().toLowerCase());
  };
  for (const lang of LANGUAGES) {
    add(lang.meta?.home?.title);
    add(lang.meta?.features?.title);
    add(lang.meta?.faq?.title);
    add(lang.meta?.download?.title);
  }
  for (const item of LANDINGS) add(item.meta?.title);
  for (const item of COUNTRIES) add(item.meta?.title);
  for (const item of CITIES) add(item.meta?.title);
  for (const item of BLOG_POSTS) add(item.title);
  for (const key of Object.keys(BLOG_INDEXES)) add(BLOG_INDEXES[key].title);
  return registry;
}

function chooseTitle(candidates, fallbackBase, registry) {
  for (const candidate of candidates) {
    const title = String(candidate || '').replace(/\s+/g, ' ').trim();
    if (!title || displayLength(title) > 80) continue;
    const key = title.toLowerCase();
    if (registry.has(key)) continue;
    registry.add(key);
    return title;
  }
  const base = truncateToWidth(fallbackBase, 74);
  let n = 2;
  for (;;) {
    const title = `${base} ${n}`;
    const key = title.toLowerCase();
    if (displayLength(title) <= 80 && !registry.has(key)) {
      registry.add(key);
      return title;
    }
    n += 1;
  }
}

function chooseDescription(candidates) {
  const cleaned = candidates.map((text) => String(text || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  for (const text of cleaned) {
    const w = displayLength(text);
    if (w >= 70 && w <= 190) return text;
  }
  for (const text of cleaned) {
    if (displayLength(text) > 190) {
      let cut = truncateToWidth(text, 189);
      const lastSpace = cut.lastIndexOf(' ');
      if (lastSpace > cut.length * 0.6) cut = cut.slice(0, lastSpace).trimEnd();
      cut = `${cut}…`;
      const w = displayLength(cut);
      if (w >= 70 && w <= 190) return cut;
    }
  }
  const fallback = cleaned[0] || '';
  if (displayLength(fallback) < 70) return `${fallback} Sigo 18+.`.trim();
  return fallback;
}

/**
 * SERP description that is both in range and unique.
 *
 * The old helper fell back to the language's generic `baseDesc` whenever a
 * place-aware template was too long, which handed several hundred pages in the
 * same language an identical description — one of the reasons Google kept the
 * identity pages out of the index. Here the place-specific template is kept and
 * shortened (sentence by sentence, then at a word boundary) so the city and
 * country names survive, and a registry rejects any repeat.
 */
function fitWithinRange(text, min = 70, max = 190) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (displayLength(clean) <= max) return clean;
  const sentences = clean.split(/(?<=[.。!?؟؛])\s+/).filter(Boolean);
  if (sentences.length > 1) {
    let joined = clean;
    for (let take = sentences.length - 1; take >= 1; take -= 1) {
      joined = sentences.slice(0, take).join(' ').trim();
      const w = displayLength(joined);
      if (w >= min && w <= max) return joined;
      if (w > max) continue;
      break;
    }
  }
  let cut = truncateToWidth(clean, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  if (lastSpace > cut.length * 0.6) cut = cut.slice(0, lastSpace);
  cut = `${cut.trimEnd()}…`;
  if (displayLength(cut) < min) return clean;
  return cut;
}

function chooseUniqueDescription(candidates, tags, registry) {
  const cleaned = candidates
    .map((text) => String(text || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const shapes = [];
  for (const text of cleaned) {
    const fitted = fitWithinRange(text);
    if (fitted) shapes.push(fitted);
    if (fitted !== text && displayLength(text) >= 70 && displayLength(text) <= 190) shapes.push(text);
  }
  for (const shape of shapes) {
    const suffixes = ['', ...tags.filter(Boolean).map((tag) => ` ${tag}`)];
    for (const suffix of suffixes) {
      const candidate = `${shape}${suffix}`.trim();
      const w = displayLength(candidate);
      if (w < 60 || w > 190) continue;
      const key = candidate.toLowerCase();
      if (registry.has(key)) continue;
      registry.add(key);
      return candidate;
    }
  }
  const fallback = shapes[0] || cleaned[0] || '';
  const padded = displayLength(fallback) < 70 ? `${fallback} Sigo 18+.`.trim() : fallback;
  return truncateToWidth(padded, 190);
}

function existingDescriptionRegistry() {
  const registry = new Set();
  const add = (text) => {
    if (text) registry.add(String(text).replace(/\s+/g, ' ').trim().toLowerCase());
  };
  for (const lang of LANGUAGES) {
    add(lang.meta?.home?.description);
    add(lang.meta?.features?.description);
    add(lang.meta?.faq?.description);
    add(lang.meta?.download?.description);
  }
  for (const item of LANDINGS) add(item.meta?.description);
  for (const item of COUNTRIES) add(item.meta?.description);
  for (const item of CITIES) add(item.meta?.description);
  for (const item of BLOG_POSTS) add(item.description);
  for (const key of Object.keys(BLOG_INDEXES)) add(BLOG_INDEXES[key].description);
  return registry;
}

let cache = null;

function ensureBuilt() {
  if (cache) return cache;
  const registry = existingTitleRegistry();
  const descRegistry = existingDescriptionRegistry();

  const citiesByCountryKey = new Map();
  for (const city of CITIES) {
    if (!citiesByCountryKey.has(city.countryKey)) citiesByCountryKey.set(city.countryKey, []);
    citiesByCountryKey.get(city.countryKey).push(city);
  }
  const countryByKey = new Map();
  for (const country of COUNTRIES) {
    if (!countryByKey.has(country.key)) countryByKey.set(country.key, country);
  }
  const cityRecordByKey = new Map();
  for (const city of CITIES) {
    if (!cityRecordByKey.has(city.key)) cityRecordByKey.set(city.key, city);
  }

  const pages = [];
  const byPath = new Map();
  // Retired city x identity paths -> the strongest page that replaces them.
  const redirects = new Map();
  const hubIndex = new Map(); // `${lang}|${key}` -> page
  const countryIndex = new Map(); // `${lang}|${key}|${country.key}` -> page
  const cityIndex = new Map(); // `${lang}|${key}|${city.key}` -> page
  const citiesByGroup = new Map(); // `${lang}|${key}|${country.key}` -> [page]

  const addPage = (page) => {
    if (byPath.has(page.path)) return;
    byPath.set(page.path, page);
    pages.push(page);
  };

  const hubAlternates = new Map();
  const alternatesForHub = (identityKey) => {
    if (!hubAlternates.has(identityKey)) {
      hubAlternates.set(
        identityKey,
        LANGUAGES.map((l) => ({
          hreflang: l.hreflang,
          path: identityHubPath(l.code, identityKey),
          language: l.code,
        })),
      );
    }
    return hubAlternates.get(identityKey);
  };

  // 1) Hub pages: every identity in every language.
  for (const lang of LANGUAGES) {
    const copy = IDENTITY_COPY[lang.code];
    if (!copy) continue;
    for (const identityKey of IDENTITY_KEYS) {
      const idc = copy.identities[identityKey];
      const vars = {
        phrase: idc.phrase,
        label: idc.label,
        country: '',
        city: '',
        areas: '',
        note: '',
        cities: '',
        hook: geoHook(copy),
      };
      const path = `/${lang.code}/${idc.slug}/`;
      const fallbackTitle = fill(copy.hubTitleShort, vars);
      const title = chooseTitle(
        [fill(copy.hubTitle, vars), fallbackTitle],
        fallbackTitle,
        registry,
      );
      const description = chooseUniqueDescription(
        [fill(copy.hubDesc, vars), copy.baseDesc],
        [`· ${idc.label}`],
        descRegistry,
      );
      const page = {
        key: `identity-hub-${lang.code}-${identityKey}`,
        kind: 'hub',
        identityKey,
        identityLabel: idc.label,
        phrase: idc.phrase,
        slug: idc.slug,
        language: lang.code,
        hreflang: lang.hreflang,
        path,
        hubPath: path,
        meta: { title, description },
        h1: fill(copy.h1Hub, vars),
        intro: fill(copy.introHub, vars),
        sections: copy.sections,
        faqs: copy.faqs,
        quickFacts: copy.quickFacts,
        name: idc.label,
        trail: [],
        placeLinks: [],
        identityLinks: [],
        cityCards: [],
        related: [],
        alternates: alternatesForHub(identityKey).map((alt) => ({ hreflang: alt.hreflang, path: alt.path })),
        xDefault: identityHubPath('en', identityKey),
      };
      addPage(page);
      hubIndex.set(`${lang.code}|${identityKey}`, page);
    }
  }

  // 2) Country pages.
  for (const country of COUNTRIES) {
    const copy = IDENTITY_COPY[country.language];
    if (!copy) continue;
    const cities = citiesByCountryKey.get(country.key) || [];
    const cityNames = cities.slice(0, 3).map((city) => city.name).join(', ');
    const basePath = `/${country.language}/${country.slug}/`;
    for (const identityKey of IDENTITY_KEYS) {
      if (RESTRICTED_IDENTITY_KEYS.has(identityKey) && RESTRICTED_COUNTRY_CLUSTERS.has(country.cluster)) {
        continue;
      }
      const idc = copy.identities[identityKey];
      const vars = {
        phrase: idc.phrase,
        label: idc.label,
        country: country.name,
        city: '',
        areas: '',
        note: '',
        cities: cityNames,
        hook: geoHook(copy),
      };
      const path = `/${country.language}/${idc.slug}/${country.slug}/`;
      const hubPath = identityHubPath(country.language, identityKey);
      const fallbackTitle = fill(copy.countryTitleShort, vars);
      const title = chooseTitle(
        [fill(copy.countryTitle, vars), fallbackTitle],
        fallbackTitle,
        registry,
      );
      const description = chooseUniqueDescription(
        [fill(copy.countryDesc, vars), copy.baseDesc],
        [`· ${country.name}`, `· ${idc.label}`],
        descRegistry,
      );
      const localCopy = IDENTITY_LOCAL_COPY[country.language] || IDENTITY_LOCAL_COPY.en;
      const page = {
        key: `identity-country-${country.key}-${identityKey}`,
        kind: 'country',
        identityKey,
        identityLabel: idc.label,
        phrase: idc.phrase,
        slug: idc.slug,
        language: country.language,
        hreflang: country.hreflang,
        path,
        hubPath,
        countryKey: country.key,
        countryName: country.name,
        countrySlug: country.slug,
        cluster: country.cluster,
        basePath,
        name: country.name,
        meta: { title, description },
        h1: fill(copy.h1Country, vars),
        intro: fill(copy.introCountry, vars),
        sections: [
          ...copy.sections,
          { h: fill(localCopy.countrySectionTitle, vars), p: country.intro },
        ],
        faqs: copy.faqs,
        quickFacts: copy.quickFacts,
        trail: [{ label: idc.phrase, href: hubPath }],
        placeLinks: [],
        identityLinks: [],
        cityCards: [],
        related: [],
        alternates: [{ hreflang: country.hreflang, path }],
        xDefault: null,
      };
      addPage(page);
      countryIndex.set(`${country.language}|${identityKey}|${country.key}`, page);
    }
  }

  // 3) City pages.
  for (const city of CITIES) {
    const copy = IDENTITY_COPY[city.language];
    if (!copy) continue;
    const baseCityPath = cityPath(city);
    const baseCountryPath = `/${city.language}/${city.countrySlug}/`;
    for (const identityKey of IDENTITY_KEYS) {
      if (
        RESTRICTED_IDENTITY_KEYS.has(identityKey) &&
        RESTRICTED_COUNTRY_CLUSTERS.has(city.countryCluster)
      ) {
        continue;
      }
      const idc = copy.identities[identityKey];
      // Scoped-out combinations answer with a 301 so their accumulated links
      // and impressions consolidate onto the country page of the category.
      if (!identityCityPageIsLive(city, identityKey)) {
        const replacement = countryIndex.get(
          `${city.language}|${identityKey}|${city.countryKey}`,
        );
        redirects.set(
          `/${city.language}/${idc.slug}/${city.countrySlug}/${city.slug}/`,
          replacement ? replacement.path : identityHubPath(city.language, identityKey),
        );
        continue;
      }
      const vars = {
        phrase: idc.phrase,
        label: idc.label,
        country: city.countryName,
        city: city.name,
        areas: city.areas,
        note: city.note,
        cities: '',
        hook: geoHook(copy),
      };
      const path = `/${city.language}/${idc.slug}/${city.countrySlug}/${city.slug}/`;
      const hubPath = identityHubPath(city.language, identityKey);
      const countryPath = `/${city.language}/${idc.slug}/${city.countrySlug}/`;
      const fallbackTitle = fill(copy.cityTitleShort, vars);
      const title = chooseTitle(
        [
          fill(copy.cityTitle, vars),
          fallbackTitle,
          fill(copy.cityTitleShort, { ...vars, city: `${city.name} (${city.areas})` }),
        ],
        fallbackTitle,
        registry,
      );
      const description = chooseUniqueDescription(
        [fill(copy.cityDesc, vars), fill(copy.countryDesc, vars), copy.baseDesc],
        [`· ${city.name}`, `· ${city.countryName}`, `· ${idc.label}`],
        descRegistry,
      );
      const localCopy = IDENTITY_LOCAL_COPY[city.language] || IDENTITY_LOCAL_COPY.en;
      const page = {
        key: `identity-city-${city.key}-${identityKey}`,
        kind: 'city',
        identityKey,
        identityLabel: idc.label,
        phrase: idc.phrase,
        slug: idc.slug,
        language: city.language,
        hreflang: city.hreflang,
        path,
        hubPath,
        countryKey: city.countryKey,
        countryName: city.countryName,
        countrySlug: city.countrySlug,
        basePath: baseCityPath,
        baseCountryPath,
        countryPath,
        cityKey: city.key,
        cityName: city.name,
        citySlug: city.slug,
        areas: city.areas,
        note: city.note,
        name: city.name,
        meta: { title, description },
        h1: fill(copy.h1City, vars),
        intro: fill(copy.introCity, vars),
        sections: [
          ...copy.sections,
          { h: fill(localCopy.citySectionTitle, vars), p: fill(localCopy.citySectionBody, vars) },
        ],
        faqs: [
          ...copy.faqs,
          { q: fill(localCopy.cityFaqQ, vars), a: fill(localCopy.cityFaqA, vars) },
        ],
        quickFacts: copy.quickFacts,
        trail: [
          { label: idc.phrase, href: hubPath },
          { label: city.countryName, href: countryPath },
        ],
        placeLinks: [],
        identityLinks: [],
        cityCards: [],
        related: [],
        alternates: [{ hreflang: city.hreflang, path }],
        xDefault: null,
      };
      addPage(page);
      cityIndex.set(`${city.language}|${identityKey}|${city.key}`, page);
      const groupKey = `${city.language}|${identityKey}|${city.countryKey}`;
      if (!citiesByGroup.has(groupKey)) citiesByGroup.set(groupKey, []);
      citiesByGroup.get(groupKey).push(page);
    }
  }

  // 4) Cross links.
  for (const page of pages) {
    const copy = IDENTITY_COPY[page.language];
    const hub = hubIndex.get(`${page.language}|${page.identityKey}`);
    const otherIdentities = IDENTITY_KEYS.filter((key) => key !== page.identityKey);
    if (page.kind === 'hub') {
      page.placeLinks = COUNTRIES.filter((country) => {
        if (country.language !== page.language) return false;
        if (
          RESTRICTED_IDENTITY_KEYS.has(page.identityKey) &&
          RESTRICTED_COUNTRY_CLUSTERS.has(country.cluster)
        ) {
          return false;
        }
        return countryIndex.has(`${page.language}|${page.identityKey}|${country.key}`);
      }).map((country) => {
        const countryPage = countryIndex.get(`${page.language}|${page.identityKey}|${country.key}`);
        return {
          href: countryPage.path,
          label: country.name,
          body: trimText(countryPage.meta.description, 120),
        };
      });
      page.identityLinks = otherIdentities
        .map((key) => hubIndex.get(`${page.language}|${key}`))
        .filter(Boolean)
        .map((item) => ({ href: item.path, label: item.phrase }));
      const hubGuide = identityGuideMeta(page.language, page.identityKey);
      const hubRelated = hubGuide
        ? [{ href: hubGuide.href, label: hubGuide.label, body: trimText(hubGuide.description, 120) }]
        : [];
      if (page.identityKey === 'gay' || page.identityKey === 'lesbian') {
        for (const countryGuide of identityCountryGuidesForLanguage(page.language)) {
          hubRelated.push({
            href: countryGuide.href,
            label: countryGuide.label,
            body: trimText(countryGuide.description, 120),
          });
        }
      }
      page.related = hubRelated;
    } else if (page.kind === 'country') {
      const country = countryByKey.get(page.countryKey);
      page.identityLinks = otherIdentities
        .map((key) => countryIndex.get(`${page.language}|${key}|${page.countryKey}`))
        .filter(Boolean)
        .map((item) => ({ href: item.path, label: item.phrase }));
      const cities = citiesByGroup.get(`${page.language}|${page.identityKey}|${page.countryKey}`) || [];
      page.cityCards = cities.map((cityPage) => {
        const city = cityRecordByKey.get(cityPage.cityKey);
        return {
          href: cityPage.path,
          title: cityPage.cityName,
          body: trimText(city?.meta?.description || cityPage.cityName, 120),
        };
      });
      page.placeLinks = [
        { href: page.hubPath, label: page.phrase },
        { href: page.basePath, label: page.countryName },
      ];
      const related = [];
      if (country) {
        related.push({
          href: page.basePath,
          label: page.countryName,
          body: trimText(country.meta?.description || page.countryName, 120),
        });
      }
      if (hub) {
        related.push({
          href: hub.path,
          label: hub.phrase,
          body: trimText(hub.meta.description, 120),
        });
      }
      const countryGuide = identityGuideMeta(page.language, page.identityKey);
      if (countryGuide) {
        related.push({
          href: countryGuide.href,
          label: countryGuide.label,
          body: trimText(countryGuide.description, 120),
        });
      }
      if (page.identityKey === 'gay' || page.identityKey === 'lesbian') {
        const localCountryGuide = identityCountryGuideMeta(page.language, page.countryKey);
        if (localCountryGuide) {
          related.push({
            href: localCountryGuide.href,
            label: localCountryGuide.label,
            body: trimText(localCountryGuide.description, 120),
          });
        }
      }
      page.related = related;
    } else {
      const siblings = (citiesByGroup.get(`${page.language}|${page.identityKey}|${page.countryKey}`) || [])
        .filter((item) => item.path !== page.path)
        .slice(0, 12)
        .map((item) => ({ href: item.path, label: item.cityName }));
      page.placeLinks = [
        { href: page.hubPath, label: page.phrase },
        { href: page.countryPath, label: page.countryName },
        ...siblings,
      ];
      page.identityLinks = otherIdentities
        .map((key) => cityIndex.get(`${page.language}|${key}|${page.cityKey}`))
        .filter(Boolean)
        .map((item) => ({ href: item.path, label: item.phrase }));
      const city = cityRecordByKey.get(page.cityKey);
      const related = [];
      if (city) {
        related.push({
          href: page.basePath,
          label: page.cityName,
          body: trimText(city.meta?.description || page.cityName, 120),
        });
      }
      const countryPage = countryIndex.get(`${page.language}|${page.identityKey}|${page.countryKey}`);
      if (countryPage) {
        related.push({
          href: countryPage.path,
          label: page.countryName,
          body: trimText(countryPage.meta.description, 120),
        });
      }
      if (hub) {
        related.push({
          href: hub.path,
          label: hub.phrase,
          body: trimText(hub.meta.description, 120),
        });
      }
      const cityGuide = identityGuideMeta(page.language, page.identityKey);
      if (cityGuide) {
        related.push({
          href: cityGuide.href,
          label: cityGuide.label,
          body: trimText(cityGuide.description, 120),
        });
      }
      if (page.identityKey === 'gay' || page.identityKey === 'lesbian') {
        const localCountryGuide = identityCountryGuideMeta(page.language, page.countryKey);
        if (localCountryGuide) {
          related.push({
            href: localCountryGuide.href,
            label: localCountryGuide.label,
            body: trimText(localCountryGuide.description, 120),
          });
        }
      }
      page.related = related;
    }
    // `copy` is read in the renderer directly; keep only a label reference here.
    void copy;
  }

  cache = { pages, byPath, redirects };
  return cache;
}

export function getIdentityPages() {
  return ensureBuilt().pages;
}

export function identityPageForPath(path) {
  return ensureBuilt().byPath.get(path) || null;
}

/**
 * Permanent redirect for a retired identity URL. Accepts the path with or
 * without the trailing slash so the Worker can resolve it before normalization.
 */
export function identityRedirectTarget(path) {
  if (!path || !path.startsWith('/')) return null;
  const withSlash = path.endsWith('/') ? path : `${path}/`;
  const map = ensureBuilt().redirects;
  return map.get(withSlash) || null;
}

export function identityRedirectCount() {
  return ensureBuilt().redirects.size;
}

export function getIdentityCopy(langCode) {
  return IDENTITY_COPY[langCode] || null;
}
