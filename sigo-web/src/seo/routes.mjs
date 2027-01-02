import { SITE, absolute } from './config.mjs';
import { LANGUAGES, getLanguage, DEFAULT_LANGUAGE } from './languages/index.mjs';
import { LANDINGS, landingsForLanguage } from './landings.mjs';
import { COUNTRIES, countriesForLanguage, countryCluster } from './countries.mjs';
import { CITIES, cityPath } from './cities.mjs';
import { BLOG_INDEXES, BLOG_POSTS, getBlogIndex, postsForLanguage } from './blog.mjs';
import { WORLD_TIME_I18N } from './world-time-i18n.mjs';
import { getCountryTopicPages } from './country-topics.mjs';
import { applyPages, applyPageForPath, applyRedirectTarget, applyPathFor } from './apply.mjs';
import { partnerPages, partnerPageForPath, partnerPathFor } from './partners.mjs';
import { REFUND_POLICY_COPY, REFUND_POLICY_UPDATED, refundPolicyPathFor } from './refund-policy-copy.mjs';
import { getIdentityPages, hasIdentitySlug, identityHubPath, identityRedirectTarget } from './identities.mjs';
import { ABOUT_COPY, ABOUT_LANGUAGES, ABOUT_SLUGS, ABOUT_UPDATED, aboutPathFor, aboutRedirectTarget } from './about.mjs';
import { SIGO_HUB_GUESS_SLUGS, SIGO_HUB_TOPIC } from './landings-sigo-hub.mjs';
import {
  AGENCY_LOCAL_TYPE,
  agencyHubPath,
  agencyLocalForPath,
  agencyLocalPages,
} from './agency-local.mjs';

// Guessed "what is Sigo" addresses (sigo-nedir, was-ist-sigo, ...) in a locale
// that has no such page answer 301 to that locale's brand hub instead of a 404.
// Never shadows a real page: callers resolve routes first.
function brandHubRedirectTarget(code, slug) {
  const guesses = SIGO_HUB_GUESS_SLUGS[code];
  if (!guesses || !guesses.includes(slug)) return null;
  if (LANDINGS.some((page) => page.language === code && page.slug === slug)) return null;
  const hub = LANDINGS.find((page) => page.language === code && page.topic === SIGO_HUB_TOPIC);
  return hub ? `/${hub.language}/${hub.slug}/` : null;
}
import {
  ANNOUNCEMENT_LANG_CODES,
  announcementUi,
  announcementSlug,
  announcementIndexPath,
  announcementPath,
  announcementLocalesFor,
  getAnnouncements,
  latestAnnouncementDate,
  announcementDay,
} from './announcements.mjs';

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
  countryTopic: 'countryTopic',
  agencyLocal: AGENCY_LOCAL_TYPE,
  blog: 'blog',
  post: 'post',
  worldHub: 'worldHub',
  policy: 'policy',
  identity: 'identity',
  about: 'about',
  announcements: 'announcements',
  announcement: 'announcement',
};

function worldHubPathFor(lang) {
  return join(lang.code, WORLD_TIME_I18N[lang.code].hubSlug);
}

export function worldHubPath(lang) {
  return worldHubPathFor(lang);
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
      lastmod: country.updated || SITE.lastmod,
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

export function announcementIndexPages() {
  const alternates = alternatesFor(
    'announcements',
    LANGUAGES.map((l) => ({ hreflang: l.hreflang, path: announcementIndexPath(l), language: l.code })),
  );
  const xDefault = announcementIndexPath(DEFAULT_LANGUAGE);
  return LANGUAGES.map((lang) => {
    const ui = announcementUi(lang.code);
    return {
      ...common(lang),
      type: PAGE_SLUGS.announcements,
      path: announcementIndexPath(lang),
      canonical: absolute(announcementIndexPath(lang)),
      title: ui.metaTitle,
      description: ui.metaDesc,
      h1: ui.h1,
      data: { lang, ui },
      alternates,
      xDefault,
      lastmod: latestAnnouncementDate(lang.code) || SITE.lastmod,
      priority: '0.8',
      changefreq: 'daily',
    };
  });
}

export function announcementPages() {
  const pages = [];
  for (const lang of LANGUAGES) {
    const list = getAnnouncements(lang.code);
    for (const item of list) {
      if (!item || !item.slug) continue;
      const path = announcementPath(lang, item.slug);
      const codes = announcementLocalesFor(item.slug);
      const cluster = codes.includes(lang.code) || !codes.length ? codes : [...codes, lang.code];
      const usable = cluster.length ? cluster : [lang.code];
      const alternates = alternatesFor(
        'announcement',
        usable
          .map((code) => getLanguage(code))
          .filter(Boolean)
          .map((l) => ({ hreflang: l.hreflang, path: announcementPath(l, item.slug), language: l.code })),
      );
      const en = usable.includes('en') ? getLanguage('en') : null;
      const published = announcementDay(item.published_at) || SITE.lastmod;
      const updated = announcementDay(item.updated_at) || published;
      const categoryLabel = announcementUi(lang.code).categories[item.category] || announcementUi(lang.code).label;
      pages.push({
        ...common(lang),
        type: PAGE_SLUGS.announcement,
        category: item.category,
        categoryLabel,
        path,
        canonical: absolute(path),
        title: item.meta_title || `${item.title} — Sigo`,
        description: item.meta_description || item.excerpt || item.title,
        h1: item.title,
        data: item,
        alternates,
        xDefault: en ? announcementPath(en, item.slug) : null,
        lastmod: updated,
        priority: '0.7',
        changefreq: 'weekly',
        published,
        updated,
      });
    }
  }
  return pages;
}

export function announcementSitemapPages() {
  const posts = announcementPages();
  if (!posts.length) return [];
  return [...announcementIndexPages(), ...posts];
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
export { agencyLocalPages };

// Company / about pages. Written copy exists for ABOUT_LANGUAGES only; the other
// locales link straight here, so there is never a machine-translated company page.
export function aboutPages() {
  const alternates = alternatesFor(
    'about',
    ABOUT_LANGUAGES.map((code) => ({
      hreflang: getLanguage(code).hreflang,
      path: aboutPathFor(code),
      language: code,
    })),
  );
  const xDefault = aboutPathFor('en');
  return ABOUT_LANGUAGES.map((code) => {
    const lang = getLanguage(code);
    const copy = ABOUT_COPY[code];
    const path = aboutPathFor(code);
    return {
      ...common(lang),
      type: PAGE_SLUGS.about,
      path,
      canonical: absolute(path),
      title: copy.meta.title,
      description: copy.meta.description,
      h1: copy.h1,
      data: { copy },
      alternates,
      xDefault,
      lastmod: ABOUT_UPDATED,
      priority: '0.7',
      changefreq: 'yearly',
    };
  });
}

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
    ...agencyLocalPages(),
    ...countryTopicPages(),
    ...worldClockHubPages(),
    ...blogIndexPages(),
    ...blogPostPages(),
    ...applyPages(),
    ...partnerPages(),
    ...refundPolicyPages(),
    ...aboutPages(),
    ...identityPages(),
    ...announcementIndexPages(),
    ...announcementPages(),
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

  if (segments.length === 2) {
    // Global Partner hub: /en/global-partners/, /tr/kuresel-partnerler/, /es/socios-globales/
    const partnerHub = partnerPageForPath(`/${segments.join('/')}/`);
    if (partnerHub) return partnerHub;
    if (second === lang.slugs.features) return featuresPages().find((p) => p.lang.code === lang.code) || null;
    if (second === lang.slugs.faq) return faqPages().find((p) => p.lang.code === lang.code) || null;
    if (second === lang.slugs.download) return downloadPages().find((p) => p.lang.code === lang.code) || null;
    if (second === lang.slugs.blog && BLOG_INDEXES[lang.code]) {
      return blogIndexPages().find((p) => p.lang.code === lang.code) || null;
    }
    if (second === announcementSlug(lang.code)) {
      return announcementIndexPages().find((p) => p.lang.code === lang.code) || null;
    }
    if (second === WORLD_TIME_I18N[lang.code].hubSlug) {
      return worldClockHubPages().find((p) => p.lang.code === lang.code) || null;
    }
    const landing = landingPages().find((p) => p.lang.code === lang.code && p.data.slug === second);
    if (landing) return landing;
    if (REFUND_POLICY_COPY[lang.code] && REFUND_POLICY_COPY[lang.code].slug === second) {
      return refundPolicyPages().find((p) => p.lang.code === lang.code) || null;
    }
    if (ABOUT_SLUGS[lang.code] && second === ABOUT_SLUGS[lang.code]) {
      return aboutPages().find((p) => p.lang.code === lang.code) || null;
    }
    const country = countryPages().find((p) => p.lang.code === lang.code && p.data.slug === second);
    if (country) return country;
    return null;
  }

  if (segments.length === 3) {
    // Apply pages: /{lang}/apply/{program}/
    const applyPage = applyPageForPath(`/${segments.join('/')}/`);
    if (applyPage) return applyPage;

    // Global Partner category pages: /{lang}/{root}/{category}/
    const partnerPage = partnerPageForPath(`/${segments.join('/')}/`);
    if (partnerPage) return partnerPage;
    
    if (second === lang.slugs.blog) {
      const post = BLOG_POSTS.find((item) => item.language === lang.code && item.slug === segments[2]);
      if (!post) return null;
      return blogPostPages().find((p) => p.data.key === post.key) || null;
    }
    if (second === announcementSlug(lang.code)) {
      const item = getAnnouncements(lang.code).find((entry) => entry && entry.slug === segments[2]);
      if (!item) return null;
      return announcementPages().find((p) => p.lang.code === lang.code && p.data.slug === item.slug) || null;
    }
    if (second === lang.slugs.agency) {
      const agencyPlace = agencyLocalForPath(`/${segments.join('/')}/`);
      if (agencyPlace) return agencyPlace;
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

  return null;
}

// Paths that are real SEO routes and may safely receive a trailing-slash redirect.
export function isSeoRoute(pathname) {
  const normalized = pathname.length > 1 ? pathname.replace(TRAILING, '') : pathname;
  if (normalized === '') return false;
  return Boolean(resolvePath(normalized));
}

let cityPathSetCache = null;
function cityPathSet() {
  if (!cityPathSetCache) cityPathSetCache = new Set(CITIES.map((city) => cityPath(city)));
  return cityPathSetCache;
}

// Removed thin layers keep their strongest parent as a permanent redirect:
// world-clock country pages -> hub, district/neighbourhood/local-intent pages ->
// city, scoped-out identity city pages -> the country page of that category.
export function legacyRedirectTarget(pathname) {
  if (!pathname || pathname === '/') return null;
  const clean = pathname.length > 1 ? pathname.replace(TRAILING, '') : pathname;
  const segments = clean.split('/').filter(Boolean);
  const lang = getLanguage(segments[0]);
  if (!lang) return null;
  if (segments.length === 2) {
    // Locales without a written company page fall back to the English one.
    const aboutTarget = aboutRedirectTarget(`/${segments.join('/')}/`);
    if (aboutTarget) return aboutTarget;
    const hubTarget = brandHubRedirectTarget(segments[0], segments[1]);
    if (hubTarget) return hubTarget;
  }
  if (segments.length < 3 || segments.length > 6) return null;
  if (segments.length === 4 && hasIdentitySlug(lang.code, segments[1])) {
    const identityTarget = identityRedirectTarget(`/${segments.join('/')}/`);
    if (identityTarget) return identityTarget;
  }
  if (segments.length === 3) {
    // Retired English-clone application pages (14 locales x 4 programs) point at
    // the single English program page instead of serving duplicate content.
    const applyTarget = applyRedirectTarget(`/${segments.join('/')}/`);
    if (applyTarget) return applyTarget;
  }
  if (segments.length === 3 && segments[1] === WORLD_TIME_I18N[lang.code]?.hubSlug) {
    return worldHubPathFor(lang);
  }
  if (segments.length >= 4) {
    const city = `/${segments[0]}/${segments[1]}/${segments[2]}/`;
    if (cityPathSet().has(city)) return city;
  }
  return null;
}

export function languageSwitchPath(page, targetLangCode) {
  const target = getLanguage(targetLangCode);
  if (!target) return homePath(DEFAULT_LANGUAGE);

  if (page.type === PAGE_SLUGS.home) return homePath(target);
  if (page.type === PAGE_SLUGS.features) return join(target.code, target.slugs.features);
  if (page.type === PAGE_SLUGS.faq) return join(target.code, target.slugs.faq);
  if (page.type === PAGE_SLUGS.download) return join(target.code, target.slugs.download);
  if (page.type === PAGE_SLUGS.policy) return refundPolicyPathFor(target.code);
  if (page.type === PAGE_SLUGS.about) return aboutPathFor(target.code);

  if (page.type === PAGE_SLUGS.identity) {
    return identityHubPath(target.code, page.data.identityKey);
  }

  if (page.type === PAGE_SLUGS.worldHub) {
    return worldHubPathFor(target);
  }

  if (page.type === PAGE_SLUGS.agencyLocal) {
    const hub = agencyHubPath(target.code);
    return hub || homePath(target);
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

  if (page.type === PAGE_SLUGS.announcements) {
    return announcementIndexPath(target);
  }

  if (page.type === PAGE_SLUGS.announcement) {
    const slug = page.data?.slug;
    const locales = slug ? announcementLocalesFor(slug) : [];
    if (slug && locales.includes(target.code)) return announcementPath(target, slug);
    return announcementIndexPath(target);
  }

  if (page.type === 'apply') {
    return applyPathFor(target.code, page.program);
  }

  // Partner pages publish in en/tr/es; other locales resolve to the English hub
  // rather than an untranslated clone.
  if (page.type === 'partner') {
    return partnerPathFor(target.code, page.category);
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
worldClockHubPages = memoize(worldClockHubPages);
blogIndexPages = memoize(blogIndexPages);
blogPostPages = memoize(blogPostPages);
countryTopicPages = memoize(countryTopicPages);
refundPolicyPages = memoize(refundPolicyPages);
identityPages = memoize(identityPages);
function countryTopicMap() {
  if (!countryTopicMap.cache) {
    countryTopicMap.cache = new Map(countryTopicPages().map((page) => [page.path, page]));
  }
  return countryTopicMap.cache;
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

// Legal hub and policy pages. These are static HTML (tools/build-legal-pages.mjs
// renders them from the same markdown the in-app legal CMS serves), living outside
// the /<lang>/ prefix scheme, so they are registered for the sitemap only.
export const LEGAL_DOC_NAMES = [
  'terms',
  'privacy',
  'child-safety',
  'adult-content',
  'age-verification',
  'image-consent',
  'anti-trafficking',
  'moderation-enforcement',
  'complaints-appeals',
  'virtual-coins',
  'earnings-payout',
  'agency',
  'marketing',
  'cashback',
  'delete-account',
  'support',
  'safe-usage',
  'platform-infrastructure',
  'our-story',
];

export function legalPages() {
  const en = getLanguage('en');
  const tr = getLanguage('tr');
  const lastmod = '2027-01-01';
  const pairs = [
    ['/legal', '/legal/tr', '0.6'],
    ...LEGAL_DOC_NAMES.map((name) => [`/legal/${name}`, `/legal/tr/${name}`, '0.4']),
  ];
  const pages = [];
  for (const [enPath, trPath, priority] of pairs) {
    const alternates = [
      { hreflang: en.hreflang, path: enPath },
      { hreflang: tr.hreflang, path: trPath },
    ];
    for (const [lang, path] of [[en, enPath], [tr, trPath]]) {
      pages.push({
        ...common(lang),
        type: 'legal',
        path,
        canonical: absolute(path),
        alternates,
        xDefault: enPath,
        lastmod,
        priority,
        changefreq: 'monthly',
      });
    }
  }
  return pages;
}
