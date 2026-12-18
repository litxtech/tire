import { SITE, absolute } from './config.mjs';
import { LANGUAGES, getLanguage, DEFAULT_LANGUAGE } from './languages/index.mjs';
import { LANDINGS, landingsForLanguage } from './landings.mjs';
import { COUNTRIES, countriesForLanguage, countryCluster } from './countries.mjs';
import { CITIES, cityPath } from './cities.mjs';
import { DISTRICTS, districtPath } from './districts.mjs';
import { NEIGHBORHOODS, neighborhoodPath } from './neighborhoods.mjs';
import { BLOG_INDEXES, BLOG_POSTS, getBlogIndex, postsForLanguage } from './blog.mjs';
import { WORLD_TIME_I18N, fillWorldCopy } from './world-time-i18n.mjs';
import { WORLD_TIME_COUNTRIES, WORLD_TIME_BY_SLUG } from './world-time-data.mjs';
import { WORLD_TIME_NAMES } from './world-time-names.mjs';
import { getLocalIntentPages, localIntentForPath } from './local-intents.mjs';
import { getCountryTopicPages } from './country-topics.mjs';
import { applyPages, applyPageForPath } from './apply.mjs';
import { REFUND_POLICY_COPY, REFUND_POLICY_UPDATED, refundPolicyPathFor } from './refund-policy-copy.mjs';
import { getIdentityPages, hasIdentitySlug, identityHubPath } from './identities.mjs';

const TRAILING = /\/$/;

function join(lang, slug) {
  return `/${lang}/${slug}/`.replace(/\/+/g, '/').replace(/([^:])\/+/g, '$1/');
}

export function homePath(lang) {
  return `/${lang.code}/`;
}

const WORLD_PAGE_LASTMOD = '2026-12-17';

export const PAGE_SLUGS = {
  home: 'home',
  features: 'features',
  faq: 'faq',
  download: 'download',
  landing: 'landing',
  country: 'country',
  city: 'city',
  district: 'district',
  neighborhood: 'neighborhood',
  localIntent: 'localIntent',
  countryTopic: 'countryTopic',
  blog: 'blog',
  post: 'post',
  worldHub: 'worldHub',
  worldCountry: 'worldCountry',
  policy: 'policy',
  identity: 'identity',
};

function worldHubPathFor(lang) {
  return join(lang.code, WORLD_TIME_I18N[lang.code].hubSlug);
}

function worldCountryPathFor(lang, countrySlug) {
  return `${join(lang.code, WORLD_TIME_I18N[lang.code].hubSlug)}${countrySlug}/`;
}

export function worldHubPath(lang) {
  return worldHubPathFor(lang);
}

export function worldCountryPath(lang, countrySlug) {
  return worldCountryPathFor(lang, countrySlug);
}

function common(lang) {
  return {
    lang,
    htmlLang: lang.htmlLang,
    dir: lang.dir,
  };
}

function alternatesFor(kind, list) {
  return list.map((entry) => ({
    hreflang: entry.hreflang,
    path: entry.path,
  }));
}

function xDefaultOf(list) {
  const en = list.find((entry) => entry.language === 'en');
  return en ? en.path : list[0]?.path || null;
}

// ---------------------------------------------------------------------------
// Page descriptors
// ---------------------------------------------------------------------------

export function homePages() {
  return LANGUAGES.map((lang) => ({
    ...common(lang),
    type: PAGE_SLUGS.home,
    path: homePath(lang),
    canonical: absolute(homePath(lang)),
    title: lang.meta.home.title,
    description: lang.meta.home.description,
    h1: `${lang.home.h1a} ${lang.home.h1b}`,
    data: lang,
    alternates: alternatesFor(
      'home',
      LANGUAGES.map((l) => ({ hreflang: l.hreflang, path: homePath(l), language: l.code })),
    ),
    xDefault: homePath(DEFAULT_LANGUAGE),
    lastmod: SITE.lastmod,
    priority: '1.0',
    changefreq: 'weekly',
  }));
}

const productCache = new Map();
function productPages(kind) {
  if (productCache.has(kind)) return productCache.get(kind);
  const pages = LANGUAGES.map((lang) => {
    const slug = lang.slugs[kind];
    const meta = lang.meta[kind];
    const path = join(lang.code, slug);
    return {
      ...common(lang),
      type: PAGE_SLUGS[kind],
      path,
      canonical: absolute(path),
      title: meta.title,
      description: meta.description,
      h1:
        kind === 'features'
          ? lang.featuresPage.h1
          : kind === 'faq'
            ? lang.faqPage.h1
            : lang.downloadPage.h1,
      data: lang,
      alternates: alternatesFor(
        kind,
        LANGUAGES.map((l) => ({
          hreflang: l.hreflang,
          path: join(l.code, l.slugs[kind]),
          language: l.code,
        })),
      ),
      xDefault: join(DEFAULT_LANGUAGE.code, DEFAULT_LANGUAGE.slugs[kind]),
      lastmod: SITE.lastmod,
      priority: kind === 'faq' ? '0.8' : '0.9',
      changefreq: 'monthly',
    };
  });
  productCache.set(kind, pages);
  return pages;
}

export const featuresPages = () => productPages('features');
export const faqPages = () => productPages('faq');
export const downloadPages = () => productPages('download');

export function landingPages() {
  return LANDINGS.map((page) => {
    const lang = getLanguage(page.language);
    const path = join(page.language, page.slug);
    const cluster = LANDINGS.filter((item) => item.topic === page.topic).map((item) => ({
      hreflang: getLanguage(item.language).hreflang,
      path: join(item.language, item.slug),
      language: item.language,
    }));
    return {
      ...common(lang),
      type: PAGE_SLUGS.landing,
      topic: page.topic,
      path,
      canonical: absolute(path),
      title: page.meta.title,
      description: page.meta.description,
      h1: page.h1,
      data: page,
      alternates: alternatesFor('landing', cluster),
      xDefault: page.language === 'en' ? path : cluster.find((c) => c.language === 'en')?.path || null,
      lastmod: page.updated || SITE.lastmod,
      priority: '0.8',
      changefreq: 'monthly',
    };
  });
}

export function countryPages() {
  return COUNTRIES.map((country) => {
    const lang = getLanguage(country.language);
    const path = join(country.language, country.slug);
    const cluster = countryCluster(country).map((item) => ({
      hreflang: item.hreflang,
      path: join(item.language, item.slug),
      language: item.language,
    }));
    const en = cluster.find((c) => c.language === 'en');
    return {
      ...common(lang),
      type: PAGE_SLUGS.country,
      path,
      canonical: absolute(path),
      title: country.meta.title,
      description: country.meta.description,
      h1: country.h1,
      data: country,
      alternates: alternatesFor('country', cluster),
      xDefault: cluster.length > 1 ? en?.path || null : null,
      lastmod: SITE.lastmod,
      priority: '0.7',
      changefreq: 'monthly',
      region: country.hreflang,
    };
  });
}

let cityClusterCache = null;
function cityClusters() {
  if (!cityClusterCache) {
    cityClusterCache = new Map();
    for (const item of CITIES) {
      const entry = {
        hreflang: item.hreflang,
        path: cityPath(item),
        language: item.language,
      };
      if (!cityClusterCache.has(item.cityKey)) cityClusterCache.set(item.cityKey, []);
      cityClusterCache.get(item.cityKey).push(entry);
    }
  }
  return cityClusterCache;
}

export function cityPages() {
  const clusters = cityClusters();
  return CITIES.map((city) => {
    const lang = getLanguage(city.language);
    const path = cityPath(city);
    const cluster = clusters.get(city.cityKey) || [];
    const en = cluster.find((item) => item.language === 'en');
    return {
      ...common(lang),
      type: PAGE_SLUGS.city,
      path,
      canonical: absolute(path),
      get title() {
        return city.meta.title;
      },
      get description() {
        return city.meta.description;
      },
      get h1() {
        return city.h1;
      },
      data: city,
      alternates: alternatesFor('city', cluster),
      xDefault: cluster.length > 1 ? en?.path || null : null,
      lastmod: SITE.lastmod,
      priority: '0.6',
      changefreq: 'monthly',
      region: city.hreflang,
    };
  });
}

let districtClusterCache = null;
function districtClusters() {
  if (!districtClusterCache) {
    districtClusterCache = new Map();
    for (const item of DISTRICTS) {
      const entry = {
        hreflang: item.hreflang,
        path: districtPath(item),
        language: item.language,
      };
      if (!districtClusterCache.has(item.districtKey)) districtClusterCache.set(item.districtKey, []);
      districtClusterCache.get(item.districtKey).push(entry);
    }
  }
  return districtClusterCache;
}

export function districtPages() {
  const clusters = districtClusters();
  return DISTRICTS.map((district) => {
    const lang = getLanguage(district.language);
    const path = districtPath(district);
    const cluster = clusters.get(district.districtKey) || [];
    const en = cluster.find((item) => item.language === 'en');
    return {
      ...common(lang),
      type: PAGE_SLUGS.district,
      path,
      canonical: absolute(path),
      get title() {
        return district.meta.title;
      },
      get description() {
        return district.meta.description;
      },
      get h1() {
        return district.h1;
      },
      data: district,
      alternates: alternatesFor('district', cluster),
      xDefault: cluster.length > 1 ? en?.path || null : null,
      lastmod: SITE.lastmod,
      priority: '0.6',
      changefreq: 'monthly',
      region: district.hreflang,
    };
  });
}

let neighborhoodClusterCache = null;
function neighborhoodClusters() {
  if (!neighborhoodClusterCache) {
    neighborhoodClusterCache = new Map();
    for (const item of NEIGHBORHOODS) {
      const entry = {
        hreflang: item.hreflang,
        path: neighborhoodPath(item),
        language: item.language,
      };
      if (!neighborhoodClusterCache.has(item.neighborhoodKey)) {
        neighborhoodClusterCache.set(item.neighborhoodKey, []);
      }
      neighborhoodClusterCache.get(item.neighborhoodKey).push(entry);
    }
  }
  return neighborhoodClusterCache;
}

export function neighborhoodPages() {
  const clusters = neighborhoodClusters();
  return NEIGHBORHOODS.map((neighborhood) => {
    const lang = getLanguage(neighborhood.language);
    const path = neighborhoodPath(neighborhood);
    const cluster = clusters.get(neighborhood.neighborhoodKey) || [];
    const en = cluster.find((item) => item.language === 'en');
    return {
      ...common(lang),
      type: PAGE_SLUGS.neighborhood,
      path,
      canonical: absolute(path),
      get title() {
        return neighborhood.meta.title;
      },
      get description() {
        return neighborhood.meta.description;
      },
      get h1() {
        return neighborhood.h1;
      },
      data: neighborhood,
      alternates: alternatesFor('neighborhood', cluster),
      xDefault: cluster.length > 1 ? en?.path || null : null,
      lastmod: SITE.lastmod,
      priority: '0.5',
      changefreq: 'monthly',
      region: neighborhood.hreflang,
    };
  });
}


function localIntentClusters() {
  const pages = getLocalIntentPages();
  const clusters = new Map();
  for (const page of pages) {
    const key = `${page.kind}|${page.placeKey}|${page.topic}`;
    if (!clusters.has(key)) clusters.set(key, []);
    clusters.get(key).push(page);
  }
  return clusters;
}
let localClusterCache = null;
function getLocalClusters() {
  if (!localClusterCache) localClusterCache = localIntentClusters();
  return localClusterCache;
}

export function localIntentPages() {
  const clusters = getLocalClusters();
  return getLocalIntentPages().map((entry) => {
    const lang = getLanguage(entry.language);
    const cluster = (clusters.get(`${entry.kind}|${entry.placeKey}|${entry.topic}`) || [entry]).map((item) => ({
      hreflang: item.hreflang,
      path: item.path,
      language: item.language,
    }));
    const en = cluster.find((item) => item.language === 'en');
    return {
      ...common(lang),
      type: PAGE_SLUGS.localIntent,
      topic: entry.topic,
      path: entry.path,
      canonical: absolute(entry.path),
      title: entry.meta.title,
      description: entry.meta.description,
      h1: entry.h1,
      data: entry,
      alternates: alternatesFor('localIntent', cluster),
      xDefault: cluster.length > 1 ? en?.path || null : null,
      lastmod: SITE.lastmod,
      priority: '0.6',
      changefreq: 'monthly',
      region: entry.hreflang,
    };
  });
}

function countryTopicClusters() {
  const pages = getCountryTopicPages();
  const clusters = new Map();
  for (const page of pages) {
    const key = `${page.cluster}|${page.topic}`;
    if (!clusters.has(key)) clusters.set(key, []);
    clusters.get(key).push(page);
  }
  return clusters;
}
let countryTopicClusterCache = null;
function getCountryTopicClusters() {
  if (!countryTopicClusterCache) countryTopicClusterCache = countryTopicClusters();
  return countryTopicClusterCache;
}

export function countryTopicPages() {
  const clusters = getCountryTopicClusters();
  return getCountryTopicPages().map((entry) => {
    const lang = getLanguage(entry.language);
    const cluster = (clusters.get(`${entry.cluster}|${entry.topic}`) || [entry]).map((item) => ({
      hreflang: item.hreflang,
      path: item.path,
      language: item.language,
    }));
    const en = cluster.find((item) => item.language === 'en');
    return {
      ...common(lang),
      type: PAGE_SLUGS.countryTopic,
      topic: entry.topic,
      path: entry.path,
      canonical: absolute(entry.path),
      title: entry.meta.title,
      description: entry.meta.description,
      h1: entry.h1,
      data: entry,
      alternates: alternatesFor('countryTopic', cluster),
      xDefault: cluster.length > 1 ? en?.path || null : null,
      lastmod: SITE.lastmod,
      priority: '0.7',
      changefreq: 'monthly',
      region: entry.hreflang,
    };
  });
}

export function blogIndexPages() {
  const entries = Object.keys(BLOG_INDEXES).map((code) => {
    const lang = getLanguage(code);
    return { code, lang, path: join(code, lang.slugs.blog) };
  });
  return entries.map(({ code, lang, path }) => {
    const index = getBlogIndex(code);
    return {
      ...common(lang),
      type: PAGE_SLUGS.blog,
      path,
      canonical: absolute(path),
      title: index.title,
      description: index.description,
      h1: index.h1,
      data: index,
      alternates: alternatesFor(
        'blog',
        entries.map((entry) => ({
          hreflang: entry.lang.hreflang,
          path: entry.path,
          language: entry.code,
        })),
      ),
      xDefault: entries.find((entry) => entry.code === 'en')?.path || null,
      lastmod: SITE.lastmod,
      priority: '0.7',
      changefreq: 'weekly',
    };
  });
}

export function blogPostPages() {
  return BLOG_POSTS.map((post) => {
    const lang = getLanguage(post.language);
    const path = join(post.language, lang.slugs.blog) + `${post.slug}/`.replace(/^\/+/, '');
    const topicKey = post.key.split('-').slice(1).join('-');
    const cluster = BLOG_POSTS.filter((item) => item.key.split('-').slice(1).join('-') === topicKey).map(
      (item) => {
        const itemLang = getLanguage(item.language);
        return {
          hreflang: itemLang.hreflang,
          path: `${join(item.language, itemLang.slugs.blog)}${item.slug}/`,
          language: item.language,
        };
      },
    );
    return {
      ...common(lang),
      type: PAGE_SLUGS.post,
      topic: topicKey,
      path,
      canonical: absolute(path),
      title: post.title,
      description: post.description,
      h1: post.h1,
      data: post,
      alternates: alternatesFor('post', cluster),
      xDefault: cluster.find((c) => c.language === 'en')?.path || null,
      lastmod: post.updated || post.date,
      priority: '0.6',
      changefreq: 'monthly',
      published: post.date,
      updated: post.updated,
    };
  });
}

export function worldClockHubPages() {
  return LANGUAGES.map((lang) => {
    const copy = WORLD_TIME_I18N[lang.code];
    const path = worldHubPathFor(lang);
    return {
      ...common(lang),
      type: PAGE_SLUGS.worldHub,
      path,
      canonical: absolute(path),
      title: copy.hub.title,
      description: copy.hub.description,
      h1: copy.hub.h1,
      data: { lang, copy },
      alternates: alternatesFor(
        'worldHub',
        LANGUAGES.map((l) => ({
          hreflang: l.hreflang,
          path: worldHubPathFor(l),
          language: l.code,
        })),
      ),
      xDefault: worldHubPathFor(DEFAULT_LANGUAGE),
      lastmod: WORLD_PAGE_LASTMOD,
      priority: '0.9',
      changefreq: 'daily',
    };
  });
}

export function worldClockCountryPages() {
  const pages = [];
  for (const lang of LANGUAGES) {
    const copy = WORLD_TIME_I18N[lang.code];
    const names = WORLD_TIME_NAMES[lang.code] || WORLD_TIME_NAMES.en;
    const alternates = alternatesFor(
      'worldCountry',
      LANGUAGES.map((l) => ({
        hreflang: l.hreflang,
        path: worldCountryPathFor(l, '__COUNTRY__'),
        language: l.code,
      })),
    );
    for (const country of WORLD_TIME_COUNTRIES) {
      const name = names[country.iso] || country.slug;
      const primary = country.zones[0];
      const vars = { country: name, city: primary.city, zone: primary.tz };
      const path = worldCountryPathFor(lang, country.slug);
      pages.push({
        ...common(lang),
        type: PAGE_SLUGS.worldCountry,
        path,
        canonical: absolute(path),
        title: fillWorldCopy(copy.country.title, vars),
        description: fillWorldCopy(copy.country.description, vars),
        h1: fillWorldCopy(copy.country.h1, vars),
        data: { lang, copy, country, name, vars },
        alternates: alternates.map((alt) => ({
          ...alt,
          path: alt.path.replace('__COUNTRY__', country.slug),
        })),
        xDefault: worldCountryPathFor(DEFAULT_LANGUAGE, country.slug),
        lastmod: WORLD_PAGE_LASTMOD,
        priority: '0.7',
        changefreq: 'daily',
      });
    }
  }
  return pages;
}

export function refundPolicyPages() {
  const alternates = alternatesFor(
    'policy',
    LANGUAGES.map((l) => ({
      hreflang: l.hreflang,
      path: `/${l.code}/${REFUND_POLICY_COPY[l.code].slug}/`,
      language: l.code,
    })),
  );
  const xDefault = `/${DEFAULT_LANGUAGE.code}/${REFUND_POLICY_COPY[DEFAULT_LANGUAGE.code].slug}/`;
  return LANGUAGES.map((lang) => {
    const copy = REFUND_POLICY_COPY[lang.code];
    const path = `/${lang.code}/${copy.slug}/`;
    return {
      ...common(lang),
      type: PAGE_SLUGS.policy,
      path,
      canonical: absolute(path),
      title: copy.meta.title,
      description: copy.meta.description,
      h1: copy.h1,
      data: { copy },
      alternates,
      xDefault,
      lastmod: REFUND_POLICY_UPDATED,
      priority: '0.5',
      changefreq: 'monthly',
    };
  });
}

export { applyPages };

export function identityPages() {
  return getIdentityPages().map((entry) => {
    const lang = getLanguage(entry.language);
    return {
      ...common(lang),
      type: PAGE_SLUGS.identity,
      topic: entry.identityKey,
      path: entry.path,
      canonical: absolute(entry.path),
      title: entry.meta.title,
      description: entry.meta.description,
      h1: entry.h1,
      data: entry,
      alternates: alternatesFor('identity', entry.alternates),
      xDefault: entry.xDefault,
      lastmod: SITE.lastmod,
      priority: entry.kind === 'hub' ? '0.8' : entry.kind === 'country' ? '0.65' : '0.55',
      changefreq: 'monthly',
      region: entry.hreflang,
    };
  });
}

// ---------------------------------------------------------------------------
// Resolution
// ---------------------------------------------------------------------------

export function allPages() {
  return [
    ...homePages(),
    ...featuresPages(),
    ...faqPages(),
    ...downloadPages(),
    ...landingPages(),
    ...countryPages(),
    ...cityPages(),
    ...districtPages(),
    ...neighborhoodPages(),
    ...localIntentPages(),
    ...countryTopicPages(),
    ...worldClockHubPages(),
    ...worldClockCountryPages(),
    ...blogIndexPages(),
    ...blogPostPages(),
    ...applyPages(),
    ...refundPolicyPages(),
    ...identityPages(),
  ];
}

export function resolvePath(pathname) {
  const clean = pathname.length > 1 ? pathname.replace(TRAILING, '') : pathname;
  const segments = clean.split('/').filter(Boolean);
  if (segments.length === 0) return null;
  const lang = getLanguage(segments[0]);
  if (!lang) return null;

  if (segments.length === 1) {
    return homePages().find((page) => page.lang.code === lang.code) || null;
  }

  const second = segments[1];

  if (segments.length >= 2 && segments.length <= 4 && hasIdentitySlug(lang.code, second)) {
    const identity = identityRouteMap().get(`/${segments.join('/')}/`);
    if (identity) return identity;
  }

  if (segments.length >= 4 && segments.length <= 6) {
    const localPage = localIntentMap().get(`/${segments.join('/')}/`);
    if (localPage) return localPage;
  }

  if (segments.length === 2) {
    if (second === lang.slugs.features) return featuresPages().find((p) => p.lang.code === lang.code) || null;
    if (second === lang.slugs.faq) return faqPages().find((p) => p.lang.code === lang.code) || null;
    if (second === lang.slugs.download) return downloadPages().find((p) => p.lang.code === lang.code) || null;
    if (second === lang.slugs.blog && BLOG_INDEXES[lang.code]) {
      return blogIndexPages().find((p) => p.lang.code === lang.code) || null;
    }
    if (second === WORLD_TIME_I18N[lang.code].hubSlug) {
      return worldClockHubPages().find((p) => p.lang.code === lang.code) || null;
    }
    const landing = landingPages().find((p) => p.lang.code === lang.code && p.data.slug === second);
    if (landing) return landing;
    if (REFUND_POLICY_COPY[lang.code] && REFUND_POLICY_COPY[lang.code].slug === second) {
      return refundPolicyPages().find((p) => p.lang.code === lang.code) || null;
    }
    const country = countryPages().find((p) => p.lang.code === lang.code && p.data.slug === second);
    if (country) return country;
    return null;
  }

  if (segments.length === 3) {
    // Apply pages: /{lang}/apply/{program}/
    const applyPage = applyPageForPath(`/${segments.join('/')}/`);
    if (applyPage) return applyPage;
    
    if (second === lang.slugs.blog) {
      const post = BLOG_POSTS.find((item) => item.language === lang.code && item.slug === segments[2]);
      if (!post) return null;
      return blogPostPages().find((p) => p.data.key === post.key) || null;
    }
    if (second === WORLD_TIME_I18N[lang.code].hubSlug && WORLD_TIME_BY_SLUG.has(segments[2])) {
      return (
        worldClockCountryPages().find(
          (p) => p.lang.code === lang.code && p.data.country.slug === segments[2],
        ) || null
      );
    }
    const countryTopic = countryTopicMap().get(`/${segments.join('/')}/`);
    if (countryTopic) return countryTopic;
    return (
      cityPages().find(
        (p) =>
          p.lang.code === lang.code &&
          p.data.countrySlug === second &&
          p.data.slug === segments[2],
      ) || null
    );
  }

  if (segments.length === 4) {
    return (
      districtPages().find(
        (p) =>
          p.lang.code === lang.code &&
          p.data.countrySlug === second &&
          p.data.citySlug === segments[2] &&
          p.data.slug === segments[3],
      ) || null
    );
  }

  if (segments.length === 5) {
    return (
      neighborhoodPages().find(
        (p) =>
          p.lang.code === lang.code &&
          p.data.countrySlug === second &&
          p.data.citySlug === segments[2] &&
          p.data.districtSlug === segments[3] &&
          p.data.slug === segments[4],
      ) || null
    );
  }

  return null;
}

// Paths that are real SEO routes and may safely receive a trailing-slash redirect.
export function isSeoRoute(pathname) {
  const normalized = pathname.length > 1 ? pathname.replace(TRAILING, '') : pathname;
  if (normalized === '') return false;
  return Boolean(resolvePath(normalized));
}

export function languageSwitchPath(page, targetLangCode) {
  const target = getLanguage(targetLangCode);
  if (!target) return homePath(DEFAULT_LANGUAGE);

  if (page.type === PAGE_SLUGS.home) return homePath(target);
  if (page.type === PAGE_SLUGS.features) return join(target.code, target.slugs.features);
  if (page.type === PAGE_SLUGS.faq) return join(target.code, target.slugs.faq);
  if (page.type === PAGE_SLUGS.download) return join(target.code, target.slugs.download);
  if (page.type === PAGE_SLUGS.policy) return refundPolicyPathFor(target.code);

  if (page.type === PAGE_SLUGS.identity) {
    return identityHubPath(target.code, page.data.identityKey);
  }

  if (page.type === PAGE_SLUGS.worldHub) {
    return worldHubPathFor(target);
  }

  if (page.type === PAGE_SLUGS.worldCountry) {
    return worldCountryPathFor(target, page.data.country.slug);
  }

  if (page.type === PAGE_SLUGS.landing) {
    const match = LANDINGS.find((item) => item.topic === page.topic && item.language === target.code);
    return match ? join(match.language, match.slug) : homePath(target);
  }

  if (page.type === PAGE_SLUGS.country) {
    const sameCountry = COUNTRIES.filter((item) => item.cluster === page.data.cluster && item.language === target.code)[0];
    return sameCountry ? join(sameCountry.language, sameCountry.slug) : homePath(target);
  }

  if (page.type === PAGE_SLUGS.city) {
    const sameCity = CITIES.find((item) => item.cityKey === page.data.cityKey && item.language === target.code);
    if (sameCity) return cityPath(sameCity);
    const country = COUNTRIES.find((item) => item.key === page.data.countryKey);
    const sameCountry = country
      ? COUNTRIES.find((item) => item.cluster === country.cluster && item.language === target.code)
      : null;
    return sameCountry ? join(sameCountry.language, sameCountry.slug) : homePath(target);
  }

  if (page.type === PAGE_SLUGS.district) {
    const sameDistrict = DISTRICTS.find(
      (item) => item.districtKey === page.data.districtKey && item.language === target.code,
    );
    if (sameDistrict) return districtPath(sameDistrict);
    const sameCity = CITIES.find((item) => item.cityKey === page.data.cityKey && item.language === target.code);
    if (sameCity) return cityPath(sameCity);
    return homePath(target);
  }

  if (page.type === PAGE_SLUGS.neighborhood) {
    const same = NEIGHBORHOODS.find(
      (item) => item.neighborhoodKey === page.data.neighborhoodKey && item.language === target.code,
    );
    if (same) return neighborhoodPath(same);
    const sameDistrict = DISTRICTS.find(
      (item) => item.districtKey === page.data.districtKey && item.language === target.code,
    );
    if (sameDistrict) return districtPath(sameDistrict);
    const sameCity = CITIES.find((item) => item.cityKey === page.data.cityKey && item.language === target.code);
    if (sameCity) return cityPath(sameCity);
    return homePath(target);
  }

  if (page.type === PAGE_SLUGS.localIntent) {
    const match = getLocalIntentPages().find(
      (item) =>
        item.kind === page.data.kind &&
        item.placeKey === page.data.placeKey &&
        item.topic === page.data.topic &&
        item.language === target.code,
    );
    if (match) return match.path;
    if (page.data.kind === 'neighborhood') {
      const sameHood = NEIGHBORHOODS.find(
        (item) => item.neighborhoodKey === page.data.placeKey && item.language === target.code,
      );
      if (sameHood) return neighborhoodPath(sameHood);
    }
    if (page.data.kind === 'district' || page.data.kind === 'neighborhood') {
      const sameDistrict = DISTRICTS.find(
        (item) => item.districtKey === page.data.districtKey && item.language === target.code,
      );
      if (sameDistrict) return districtPath(sameDistrict);
    }
    const sameCity = CITIES.find(
      (item) => item.cityKey === page.data.cityKey && item.language === target.code,
    );
    if (sameCity) return cityPath(sameCity);
    const sameCountry = COUNTRIES.find(
      (item) => item.key === page.data.countryKey && item.language === target.code,
    );
    if (sameCountry) return join(sameCountry.language, sameCountry.slug);
    return homePath(target);
  }

  if (page.type === PAGE_SLUGS.countryTopic) {
    const match = getCountryTopicPages().find(
      (item) => item.cluster === page.data.cluster && item.topic === page.data.topic && item.language === target.code,
    );
    if (match) return match.path;
    const sameCountry = COUNTRIES.find(
      (item) => item.cluster === page.data.cluster && item.language === target.code,
    );
    if (sameCountry) return join(sameCountry.language, sameCountry.slug);
    return homePath(target);
  }

  if (page.type === PAGE_SLUGS.blog) {
    if (!BLOG_INDEXES[target.code]) return homePath(target);
    return join(target.code, target.slugs.blog);
  }

  if (page.type === PAGE_SLUGS.post) {
    if (!BLOG_INDEXES[target.code]) return homePath(target);
    const topicKey = page.topic;
    const match = BLOG_POSTS.find(
      (item) => item.language === target.code && item.key.split('-').slice(1).join('-') === topicKey,
    );
    return match ? `${join(target.code, target.slugs.blog)}${match.slug}/` : join(target.code, target.slugs.blog);
  }

  return homePath(target);
}

// Language suggestions listed in the footer: all locales, linked to their
// equivalent page when one exists.
// Page descriptors are pure and depend only on module data. Memoising them
// keeps route resolution cheap inside the Worker CPU budget.
function memoize(fn) {
  let ready = false;
  let value;
  return () => {
    if (!ready) {
      value = fn();
      ready = true;
    }
    return value;
  };
}

homePages = memoize(homePages);
landingPages = memoize(landingPages);
countryPages = memoize(countryPages);
cityPages = memoize(cityPages);
districtPages = memoize(districtPages);
neighborhoodPages = memoize(neighborhoodPages);
worldClockHubPages = memoize(worldClockHubPages);
worldClockCountryPages = memoize(worldClockCountryPages);
blogIndexPages = memoize(blogIndexPages);
blogPostPages = memoize(blogPostPages);
localIntentPages = memoize(localIntentPages);
countryTopicPages = memoize(countryTopicPages);
refundPolicyPages = memoize(refundPolicyPages);
identityPages = memoize(identityPages);
function countryTopicMap() {
  if (!countryTopicMap.cache) {
    countryTopicMap.cache = new Map(countryTopicPages().map((page) => [page.path, page]));
  }
  return countryTopicMap.cache;
}
function localIntentMap() {
  if (!localIntentMap.cache) {
    localIntentMap.cache = new Map(localIntentPages().map((page) => [page.path, page]));
  }
  return localIntentMap.cache;
}
function identityRouteMap() {
  if (!identityRouteMap.cache) {
    identityRouteMap.cache = new Map(identityPages().map((page) => [page.path, page]));
  }
  return identityRouteMap.cache;
}
allPages = memoize(allPages);

export function languageMenu(page) {
  return LANGUAGES.map((lang) => ({
    code: lang.code,
    label: lang.nativeLabel,
    short: lang.short,
    dir: lang.dir,
    href: languageSwitchPath(page, lang.code),
    current: page.lang.code === lang.code,
  }));
}

export { landingsForLanguage, countriesForLanguage, postsForLanguage, getBlogIndex };
