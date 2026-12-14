import { SITE, absolute } from './config.mjs';
import { LANGUAGES, getLanguage, DEFAULT_LANGUAGE } from './languages/index.mjs';
import { LANDINGS, landingsForLanguage } from './landings.mjs';
import { COUNTRIES, countriesForLanguage, countryCluster } from './countries.mjs';
import { BLOG_INDEXES, BLOG_POSTS, getBlogIndex, postsForLanguage } from './blog.mjs';

const TRAILING = /\/$/;

function join(lang, slug) {
  return `/${lang}/${slug}/`.replace(/\/+/g, '/').replace(/([^:])\/+/g, '$1/');
}

export function homePath(lang) {
  return `/${lang.code}/`;
}

export const PAGE_SLUGS = {
  home: 'home',
  features: 'features',
  faq: 'faq',
  download: 'download',
  landing: 'landing',
  country: 'country',
  blog: 'blog',
  post: 'post',
};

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

function productPages(kind) {
  return LANGUAGES.map((lang) => {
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
      lastmod: SITE.lastmod,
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
    ...blogIndexPages(),
    ...blogPostPages(),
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

  if (segments.length === 2) {
    if (second === lang.slugs.features) return featuresPages().find((p) => p.lang.code === lang.code) || null;
    if (second === lang.slugs.faq) return faqPages().find((p) => p.lang.code === lang.code) || null;
    if (second === lang.slugs.download) return downloadPages().find((p) => p.lang.code === lang.code) || null;
    if (second === lang.slugs.blog && BLOG_INDEXES[lang.code]) {
      return blogIndexPages().find((p) => p.lang.code === lang.code) || null;
    }
    const landing = landingPages().find((p) => p.lang.code === lang.code && p.data.slug === second);
    if (landing) return landing;
    const country = countryPages().find((p) => p.lang.code === lang.code && p.data.slug === second);
    if (country) return country;
    return null;
  }

  if (segments.length === 3 && second === lang.slugs.blog) {
    const post = BLOG_POSTS.find((item) => item.language === lang.code && item.slug === segments[2]);
    if (!post) return null;
    return blogPostPages().find((p) => p.data.key === post.key) || null;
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

  if (page.type === PAGE_SLUGS.landing) {
    const match = LANDINGS.find((item) => item.topic === page.topic && item.language === target.code);
    return match ? join(match.language, match.slug) : homePath(target);
  }

  if (page.type === PAGE_SLUGS.country) {
    const sameCountry = COUNTRIES.filter((item) => item.cluster === page.data.cluster && item.language === target.code)[0];
    return sameCountry ? join(sameCountry.language, sameCountry.slug) : homePath(target);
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
