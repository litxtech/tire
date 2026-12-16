// Builds localized city, district and neighbourhood intent pages (night chat
// and video chat) from real place names, local notes and nearby areas.
import { LOCAL_INTENT_A } from './local-intents-a.mjs';
import { LOCAL_INTENT_B } from './local-intents-b.mjs';
import { COUNTRIES } from './countries.mjs';
import { CITIES, cityPath } from './cities.mjs';
import { DISTRICTS, districtPath } from './districts.mjs';
import { NEIGHBORHOODS, neighborhoodPath } from './neighborhoods.mjs';
import { LANDINGS } from './landings.mjs';
import { BLOG_POSTS, BLOG_INDEXES } from './blog.mjs';
import { LANGUAGES } from './languages/index.mjs';

const COPY = { ...LOCAL_INTENT_A, ...LOCAL_INTENT_B };

export const LOCAL_INTENT_TOPICS = ['night', 'video'];

function displayLength(text) {
  let width = 0;
  for (const char of String(text)) {
    width += /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/.test(char) ? 2 : 1;
  }
  return width;
}

function fill(text, vars) {
  return String(text).replace(/\{(place|city|district|country|areas|note)\}/g, (_, key) => vars[key] || '');
}

function trimText(value, max) {
  const str = String(value || '');
  return str.length > max ? `${str.slice(0, max - 1).trimEnd()}…` : str;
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
  for (const item of DISTRICTS) add(item.meta?.title);
  for (const item of NEIGHBORHOODS) add(item.meta?.title);
  for (const item of BLOG_POSTS) add(item.title);
  for (const key of Object.keys(BLOG_INDEXES)) add(BLOG_INDEXES[key].title);
  return registry;
}

function pickTitle(cfg, vars, variants, registry) {
  const templates = [cfg.title, cfg.shortTitle].filter(Boolean);
  for (const template of templates) {
    for (const place of variants) {
      const title = fill(template, { ...vars, place }).trim();
      if (displayLength(title) > 80) continue;
      const key = title.toLowerCase();
      if (registry.has(key)) continue;
      registry.add(key);
      return title;
    }
  }
  // Deterministic last resort: shorten the place label and add a numeric suffix.
  const basePlace = variants[0] || vars.place;
  let n = 2;
  for (;;) {
    const title = `${fill(cfg.shortTitle || cfg.title, { ...vars, place: basePlace })} ${n}`.trim();
    const key = title.toLowerCase();
    if (displayLength(title) <= 80 && !registry.has(key)) {
      registry.add(key);
      return title;
    }
    n += 1;
  }
}

function truncateToWidth(text, max) {
  let out = '';
  let width = 0;
  for (const char of String(text)) {
    const w = /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/.test(char) ? 2 : 1;
    if (width + w > max) break;
    out += char;
    width += w;
  }
  return out.trimEnd();
}

function pickDescription(cfg, vars) {
  const candidates = [cfg.desc, cfg.shortDesc].filter(Boolean).map((tpl) => fill(tpl, vars).trim());
  for (const text of candidates) {
    const w = displayLength(text);
    if (w >= 70 && w <= 190) return text;
  }
  for (const text of candidates) {
    if (displayLength(text) > 190) {
      let cut = truncateToWidth(text, 189);
      const lastSpace = cut.lastIndexOf(' ');
      if (lastSpace > cut.length * 0.6) cut = cut.slice(0, lastSpace).trimEnd();
      cut = `${cut}…`;
      if (displayLength(cut) >= 70 && displayLength(cut) <= 190) return cut;
    }
  }
  const fallback = candidates[0] || '';
  if (displayLength(fallback) < 70) return `${fallback} Sigo 18+.`.trim();
  return fallback;
}

function buildCopy(language, topic, vars, tiers) {
  const cfg = COPY[language]?.topics?.[topic];
  if (!cfg) throw new Error(`Missing local intent copy: ${language}/${topic}`);
  const registry = tiers.registry;
  const variants = tiers.variants;
  const title = pickTitle(cfg, vars, variants, registry);
  const description = pickDescription(cfg, vars);
  const intro = fill(cfg.lead, vars);
  const h1 = fill(cfg.h1, vars);
  const sections = cfg.sections.map((s) => ({ h: fill(s.h, vars), p: fill(s.p, vars) }));
  const faqs = cfg.faqs.map((f) => ({ q: fill(f.q, vars), a: fill(f.a, vars) }));
  return {
    slug: cfg.slug,
    label: cfg.label,
    meta: { title, description },
    h1,
    intro,
    sections,
    faqs,
  };
}

let cachedPages = null;
let cachedByPath = null;
let cachedGroups = null;

function ensureBuilt() {
  if (cachedPages) return;
  const registry = existingTitleRegistry();
  const cityByKey = new Map();
  for (const city of CITIES) {
    if (!cityByKey.has(city.key)) cityByKey.set(city.key, city);
  }
  const districtPathSet = new Set(DISTRICTS.map((d) => districtPath(d)));
  const hoodPathSet = new Set(NEIGHBORHOODS.map((h) => neighborhoodPath(h)));
  const usedPaths = new Set();
  const pages = [];
  const groups = new Map();

  const addPage = ({
    kind, source, topic, slug, copy, path, trail, parents, vars, topicLabel, sourceKey, placeKey,
  }) => {
    if (usedPaths.has(path)) return;
    if (kind === 'city' && (districtPathSet.has(path) || hoodPathSet.has(path))) return;
    if (kind === 'district' && hoodPathSet.has(path)) return;
    usedPaths.add(path);
    const page = {
      key: `local-${kind}-${source.key}-${topic}`,
      placeKey,
      sourceKey,
      kind,
      topic,
      topicLabel,
      slug,
      language: source.language,
      hreflang: source.hreflang,
      countryKey: source.countryKey,
      countryName: source.countryName,
      countrySlug: source.countrySlug,
      cityKey: source.cityKey || source.key,
      cityName: kind === 'city' ? source.name : source.cityName,
      citySlug: kind === 'city' ? source.slug : source.citySlug,
      districtKey: kind === 'district' ? source.districtKey : kind === 'neighborhood' ? source.districtKey : null,
      districtName: kind === 'district' ? source.name : kind === 'neighborhood' ? source.districtName : null,
      districtSlug: kind === 'district' ? source.slug : kind === 'neighborhood' ? source.districtSlug : null,
      name: source.name,
      path,
      meta: copy.meta,
      h1: copy.h1,
      intro: copy.intro,
      sections: copy.sections,
      faqs: copy.faqs,
      trail,
      parents,
    };
    pages.push(page);
    const groupKey = `${kind}|${source.language}|${sourceKey}`;
    if (!groups.has(groupKey)) groups.set(groupKey, []);
    groups.get(groupKey).push(page);
  };

  // City tier
  for (const city of CITIES) {
    const cfgBase = COPY[city.language];
    if (!cfgBase) continue;
    for (const topic of LOCAL_INTENT_TOPICS) {
      const cfg = cfgBase.topics[topic];
      const vars = {
        place: city.name,
        city: city.name,
        district: '',
        country: city.countryName,
        areas: city.areas,
        note: city.note,
      };
      const copy = buildCopy(city.language, topic, vars, {
        registry,
        variants: [city.name, `${city.name}, ${city.countryName}`],
      });
      const path = `${cityPath(city)}${cfg.slug}/`;
      const countryPath = `/${city.language}/${city.countrySlug}/`;
      const trail = [
        { label: city.countryName, href: countryPath },
        { label: city.name, href: cityPath(city) },
      ];
      const parents = [
        { href: cityPath(city), label: city.name, body: trimText(city.meta.description, 120) },
        {
          href: countryPath,
          label: city.countryName,
          body: trimText(
            COUNTRIES.find((c) => c.key === city.countryKey)?.meta.description || city.countryName,
            120,
          ),
        },
      ];
      addPage({
        kind: 'city',
        source: city,
        topic,
        slug: cfg.slug,
        copy,
        path,
        trail,
        parents,
        vars,
        topicLabel: cfg.label,
        sourceKey: city.key,
        placeKey: city.cityKey,
      });
    }
  }

  // District tier
  for (const district of DISTRICTS) {
    const cfgBase = COPY[district.language];
    if (!cfgBase) continue;
    const city = cityByKey.get(district.cityKey);
    const areas = city?.areas || district.cityName;
    const note = city?.note || district.cityName;
    for (const topic of LOCAL_INTENT_TOPICS) {
      const cfg = cfgBase.topics[topic];
      const vars = {
        place: district.name,
        city: district.cityName,
        district: district.name,
        country: district.countryName,
        areas,
        note,
      };
      const copy = buildCopy(district.language, topic, vars, {
        registry,
        variants: [
          district.name,
          `${district.name}, ${district.cityName}`,
          `${district.name} (${district.cityName})`,
          `${district.name}, ${district.cityName}, ${district.countryName}`,
        ],
      });
      const path = `${districtPath(district)}${cfg.slug}/`;
      const countryHref = `/${district.language}/${district.countrySlug}/`;
      const cityHref = `/${district.language}/${district.countrySlug}/${district.citySlug}/`;
      const trail = [
        { label: district.countryName, href: countryHref },
        { label: district.cityName, href: cityHref },
        { label: district.name, href: districtPath(district) },
      ];
      const parents = [
        { href: districtPath(district), label: district.name, body: trimText(district.meta.description, 120) },
        {
          href: cityHref,
          label: district.cityName,
          body: trimText(city?.meta.description || district.cityName, 120),
        },
        {
          href: countryHref,
          label: district.countryName,
          body: trimText(
            COUNTRIES.find((c) => c.key === district.countryKey)?.meta.description || district.countryName,
            120,
          ),
        },
      ];
      addPage({
        kind: 'district',
        source: district,
        topic,
        slug: cfg.slug,
        copy,
        path,
        trail,
        parents,
        vars,
        topicLabel: cfg.label,
        sourceKey: district.key,
        placeKey: district.districtKey,
      });
    }
  }

  // Neighbourhood tier
  for (const hood of NEIGHBORHOODS) {
    const cfgBase = COPY[hood.language];
    if (!cfgBase) continue;
    const city = cityByKey.get(hood.cityKey);
    const areas = city?.areas || hood.cityName;
    const note = city?.note || hood.cityName;
    const district = DISTRICTS.find((d) => d.districtKey === hood.districtKey);
    for (const topic of LOCAL_INTENT_TOPICS) {
      const cfg = cfgBase.topics[topic];
      const vars = {
        place: hood.name,
        city: hood.cityName,
        district: hood.districtName,
        country: hood.countryName,
        areas,
        note,
      };
      const copy = buildCopy(hood.language, topic, vars, {
        registry,
        variants: [
          hood.name,
          `${hood.name}, ${hood.districtName}`,
          `${hood.name}, ${hood.districtName}, ${hood.cityName}`,
          `${hood.name} (${hood.cityName})`,
          `${hood.name}, ${hood.cityName}, ${hood.countryName}`,
        ],
      });
      const path = `${neighborhoodPath(hood)}${cfg.slug}/`;
      const countryHref = `/${hood.language}/${hood.countrySlug}/`;
      const cityHref = `/${hood.language}/${hood.countrySlug}/${hood.citySlug}/`;
      const districtHref = `/${hood.language}/${hood.countrySlug}/${hood.citySlug}/${hood.districtSlug}/`;
      const trail = [
        { label: hood.countryName, href: countryHref },
        { label: hood.cityName, href: cityHref },
        { label: hood.districtName, href: districtHref },
        { label: hood.name, href: neighborhoodPath(hood) },
      ];
      const parents = [
        { href: neighborhoodPath(hood), label: hood.name, body: trimText(hood.meta.description, 120) },
        {
          href: districtHref,
          label: hood.districtName,
          body: trimText(district?.meta.description || hood.districtName, 120),
        },
        {
          href: cityHref,
          label: hood.cityName,
          body: trimText(city?.meta.description || hood.cityName, 120),
        },
        {
          href: countryHref,
          label: hood.countryName,
          body: trimText(
            COUNTRIES.find((c) => c.key === hood.countryKey)?.meta.description || hood.countryName,
            120,
          ),
        },
      ];
      addPage({
        kind: 'neighborhood',
        source: hood,
        topic,
        slug: cfg.slug,
        copy,
        path,
        trail,
        parents,
        vars,
        topicLabel: cfg.label,
        sourceKey: hood.key,
        placeKey: hood.neighborhoodKey,
      });
    }
  }

  // Cross-link the two topics within each place and attach trimmed card data.
  for (const group of groups.values()) {
    for (const page of group) {
      const related = [];
      for (const other of group) {
        if (other === page) continue;
        related.push({
          href: other.path,
          label: other.topicLabel,
          body: trimText(other.meta.description, 120),
        });
      }
      for (const parent of page.parents) {
        related.push(parent);
      }
      page.related = related.slice(0, 4);
    }
  }

  cachedPages = pages;
  cachedGroups = groups;
  cachedByPath = new Map(pages.map((p) => [p.path, p]));
}

export function getLocalIntentPages() {
  ensureBuilt();
  return cachedPages;
}

export function localIntentForPath(path) {
  ensureBuilt();
  return cachedByPath.get(path) || null;
}

export function localIntentForPlace(language, placeKey, topic) {
  ensureBuilt();
  for (const kind of ['city', 'district', 'neighborhood']) {
    const list = cachedGroups.get(`${kind}|${language}|${placeKey}`);
    if (list) {
      const match = list.find((page) => page.topic === topic);
      if (match) return match;
    }
  }
  // group keys use the source `key`, not placeKey; fall back to a linear scan
  return (
    cachedPages.find(
      (page) => page.language === language && page.placeKey === placeKey && page.topic === topic,
    ) || null
  );
}

export function localIntentsForSource(kind, sourceKey, language) {
  ensureBuilt();
  const group = cachedGroups.get(`${kind}|${language}|${sourceKey}`);
  return group || [];
}
