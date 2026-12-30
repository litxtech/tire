// Localized country-level topic pages and two worldwide landing topics
// (chat, friends, people, translation and Sigo Coin info), built from real
// country names and each language's written copy.

import { COUNTRY_TOPIC_A } from './country-topics-copy-a.mjs';
import { COUNTRY_TOPIC_B } from './country-topics-copy-b.mjs';
import { COUNTRIES } from './countries.mjs';
import { CITIES } from './cities.mjs';
import { LANGUAGES } from './languages/index.mjs';

const COPY = { ...COUNTRY_TOPIC_A, ...COUNTRY_TOPIC_B };

export const COUNTRY_TOPIC_KEYS = ['countryChat', 'countryFriends', 'countryTranslate', 'countryCoin'];
/**
 * Konular dilbaşı zorunludur; bu liste hariç: kopyası hangi dilde yazıldıysa
 * yalnız o dilin ülkelerinde üretilir (gizlilik/ güvenlik yüzü şu an Arapçada).
 */
export const OPTIONAL_COUNTRY_TOPIC_KEYS = ['countryPrivacy'];
export const GLOBAL_COUNTRY_TOPICS = ['worldToSigo', 'friendsNow'];

function displayLength(text) {
  let width = 0;
  for (const char of String(text)) {
    width += /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/.test(char) ? 2 : 1;
  }
  return width;
}

function fill(text, vars) {
  return String(text).replace(/\{(country)\}/g, (_, key) => vars[key] || '');
}

function trimText(value, max) {
  const str = String(value || '');
  return str.length > max ? `${str.slice(0, max - 1).trimEnd()}…` : str;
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

function baseTitleRegistry() {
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
  for (const item of COUNTRIES) add(item.meta?.title);
  for (const item of CITIES) add(item.meta?.title);
  return registry;
}

function pickTitle(cfg, vars, variants, registry) {
  const templates = [cfg.title, cfg.shortTitle].filter(Boolean);
  for (const template of templates) {
    for (const country of variants) {
      const title = fill(template, { ...vars, country }).trim();
      if (displayLength(title) > 80) continue;
      const key = title.toLowerCase();
      if (registry.has(key)) continue;
      registry.add(key);
      return title;
    }
  }
  const baseCountry = variants[0] || vars.country;
  let n = 2;
  for (;;) {
    const title = `${fill(cfg.shortTitle || cfg.title, { ...vars, country: baseCountry })} ${n}`.trim();
    const key = title.toLowerCase();
    if (displayLength(title) <= 80 && !registry.has(key)) {
      registry.add(key);
      return title;
    }
    n += 1;
  }
}

function pickDescription(cfg, vars) {
  const candidates = [cfg.desc, cfg.shortDesc].filter(Boolean).map((tpl) => fill(tpl, vars).trim());
  for (const text of candidates) {
    const w = displayLength(text);
    if (w >= 70 && w <= 190 && text.length >= 80 && text.length <= 185) return text;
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
  if (fallback.length < 80) return `${fallback} Sigo 18+.`.trim();
  if (displayLength(fallback) < 70) return `${fallback} Sigo 18+.`.trim();
  return fallback;
}

let cachedCountryPages = null;
let cachedByPath = null;
let cachedGroups = null;

function ensureBuilt() {
  if (cachedCountryPages) return;
  const registry = baseTitleRegistry();
  const citySlugSet = new Set(CITIES.map((c) => `${c.language}|${c.countrySlug}|${c.slug}`));
  const pages = [];
  const groups = new Map();

  for (const country of COUNTRIES) {
    const cfgBase = COPY[country.language];
    if (!cfgBase) continue;
    for (const topic of [...COUNTRY_TOPIC_KEYS, ...OPTIONAL_COUNTRY_TOPIC_KEYS]) {
      const cfg = cfgBase.country?.[topic];
      if (!cfg) {
        if (OPTIONAL_COUNTRY_TOPIC_KEYS.includes(topic)) continue;
        throw new Error(`Missing country topic copy: ${country.language}/${topic}`);
      }
      const vars = { country: country.name };
      const title = pickTitle(cfg, vars, [country.name, country.name], registry);
      const description = pickDescription(cfg, vars);
      const slug = cfg.slug;
      const path = `/${country.language}/${country.slug}/${slug}/`;
      if (citySlugSet.has(`${country.language}|${country.slug}|${slug}`)) {
        throw new Error(`Country topic slug collides with city: ${path}`);
      }
      const page = {
        key: `country-topic-${country.key}-${topic}`,
        countryKey: country.key,
        cluster: country.cluster,
        language: country.language,
        hreflang: country.hreflang,
        countryName: country.name,
        countrySlug: country.slug,
        topic,
        label: cfg.label,
        slug,
        path,
        meta: { title, description },
        h1: fill(cfg.h1, vars),
        intro: fill(cfg.lead, vars),
        sections: cfg.sections.map((s) => ({ h: fill(s.h, vars), p: fill(s.p, vars) })),
        faqs: cfg.faqs.map((f) => ({ q: fill(f.q, vars), a: fill(f.a, vars) })),
      };
      pages.push(page);
      const groupKey = `${country.language}|${country.key}`;
      if (!groups.has(groupKey)) groups.set(groupKey, []);
      groups.get(groupKey).push(page);
    }
  }

  for (const group of groups.values()) {
    for (const page of group) {
      const cfgBase = COPY[page.language];
      const related = [];
      for (const other of group) {
        if (other === page) continue;
        related.push({ href: other.path, label: other.label, body: trimText(other.meta.description, 120) });
      }
      related.push({
        href: `/${page.language}/${page.countrySlug}/`,
        label: page.countryName,
        body: trimText(COUNTRIES.find((c) => c.key === page.countryKey)?.meta.description || page.countryName, 120),
      });
      for (const topic of GLOBAL_COUNTRY_TOPICS) {
        const g = cfgBase?.global?.[topic];
        if (g) related.push({ href: `/${page.language}/${g.slug}/`, label: g.label, body: trimText(fill(g.desc, { country: page.countryName }), 120) });
      }
      page.related = related.slice(0, 5);
    }
  }

  cachedCountryPages = pages;
  cachedByPath = new Map(pages.map((p) => [p.path, p]));
  cachedGroups = groups;
}

export function getCountryTopicPages() {
  ensureBuilt();
  return cachedCountryPages;
}

export function countryTopicForPath(path) {
  ensureBuilt();
  return cachedByPath.get(path) || null;
}

export function countryTopicsForCountry(countryKey, language) {
  ensureBuilt();
  return cachedGroups.get(`${language}|${countryKey}`) || [];
}

export function globalCountryLanding(topic) {
  const items = [];
  for (const lang of LANGUAGES) {
    const cfg = COPY[lang.code]?.global?.[topic];
    if (!cfg) continue;
    const vars = { country: '' };
    items.push({
      key: `${lang.code}-${topic}`,
      language: lang.code,
      topic,
      slug: cfg.slug,
      updated: '2026-12-16',
      meta: { title: fill(cfg.title, vars), description: fill(cfg.desc, vars) },
      h1: fill(cfg.h1, vars),
      intro: fill(cfg.intro, vars),
      sections: cfg.sections.map((s) => ({ h: fill(s.h, vars), p: fill(s.p, vars) })),
      faqs: cfg.faqs.map((f) => ({ q: fill(f.q, vars), a: fill(f.a, vars) })),
    });
  }
  return items;
}
