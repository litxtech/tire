// Static SEO verification suite. Run with: node src/seo/test.mjs
import assert from 'node:assert/strict';
import { LANGUAGES, getLanguage } from './languages/index.mjs';
import { LANDINGS, LANDING_TOPICS } from './landings.mjs';
import { COUNTRIES } from './countries.mjs';
import { BLOG_INDEXES, BLOG_POSTS } from './blog.mjs';
import { allPages, resolvePath, homePath } from './routes.mjs';
import { renderPage, renderNotFound } from './render.mjs';
import { SITEMAP_FILES, buildSitemapIndex, sitemapXml, robotsTxt } from './sitemaps.mjs';
import { SITE } from './config.mjs';

let checks = 0;
function ok(condition, message) {
  checks += 1;
  assert.ok(condition, message);
}
function eq(actual, expected, message) {
  checks += 1;
  assert.equal(actual, expected, message);
}
// CJK and Hangul glyphs occupy roughly two Latin character widths in a SERP
// snippet, so measure display width rather than raw code points.
function displayLength(text) {
  let width = 0;
  for (const char of text) {
    width += /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/.test(char) ? 2 : 1;
  }
  return width;
}

// ---------------------------------------------------------------- languages
eq(LANGUAGES.length, 17, 'expected 17 languages');
eq(new Set(LANGUAGES.map((l) => l.code)).size, 17, 'language codes must be unique');
eq(new Set(LANGUAGES.map((l) => l.hreflang)).size, 17, 'hreflang values must be unique');

const REQUIRED_LABELS = [
  'features', 'how', 'faq', 'webApp', 'get', 'home', 'blog', 'readGuide',
  'allGuides', 'related', 'countriesTitle', 'countriesIntro', 'guidesTitle', 'guidesIntro',
  'language', 'changeLanguage', 'breadcrumbHome', 'downloadNow', 'allLanguages', 'allCountries',
  'product', 'legal', 'company', 'legalCenter', 'privacy', 'terms', 'refunds', 'childSafety',
  'deleteAccount', 'contact', 'rights', 'adultsOnly', 'ageNote', 'explore', 'countryPages',
  'onThisPage', 'published', 'updated', 'minRead', 'backToGuides', 'notFoundTitle', 'notFoundBody',
  'goHome', 'analyticsTitle', 'analyticsBody', 'accept', 'decline', 'cookieSettings', 'learnMore',
  'free', 'noFeed', 'adults', 'sameAccount', 'downloadFor', 'seeCountries', 'readFaq', 'allRights',
];

for (const lang of LANGUAGES) {
  const label = lang.code;
  ok(lang.meta?.home?.title && lang.meta.home.description, `${label}: home meta`);
  for (const key of ['features', 'faq', 'download']) {
    ok(lang.meta[key]?.title && lang.meta[key]?.description, `${label}: ${key} meta`);
    ok(lang.slugs[key], `${label}: ${key} slug`);
  }
  eq(lang.features.length, 6, `${label}: six feature cards`);
  eq(lang.featuresPage.sections.length, 4, `${label}: four feature sections`);
  eq(lang.steps.length, 3, `${label}: three steps`);
  eq(lang.safety.items.length, 4, `${label}: four safety items`);
  eq(lang.safety.bullets.length, 4, `${label}: four safety bullets`);
  eq(lang.faqs.length, 9, `${label}: nine FAQs`);
  eq(lang.faqPage.extra.length, 4, `${label}: four extra FAQs`);
  eq(lang.downloadPage.bullets.length, 4, `${label}: four download bullets`);
  for (const field of ['h1a', 'h1b', 'sub', 'eyebrow', 'free', 'noFeed', 'adults']) {
    ok(lang.home[field], `${label}: home.${field}`);
  }
  for (const key of REQUIRED_LABELS) {
    ok(lang.labels[key], `${label}: label ${key}`);
  }
  ok(['ltr', 'rtl'].includes(lang.dir), `${label}: valid dir`);
  for (const text of [lang.meta.home.title, lang.meta.home.description, lang.featuresPage.intro]) {
    ok(!/TODO|Undefined|\[object Object\]/.test(text), `${label}: placeholder text`);
  }
}

ok(getLanguage('en') && getLanguage('EN'), 'language lookup is case-insensitive');
ok(getLanguage('xx') === null, 'unknown language returns null');
eq(getLanguage('ar').dir, 'rtl', 'Arabic is RTL');
eq(getLanguage('fa').dir, 'rtl', 'Persian is RTL');

// Content-level regression checks for the two mixed-script defects that were
// found during authoring.
const ru = getLanguage('ru');
ok(!/[\u4e00-\u9fff]/.test(JSON.stringify(ru)), 'Russian copy must not contain CJK characters');
const th = getLanguage('th');
ok(!/protect\s/.test(JSON.stringify(th)), 'Thai copy must not contain English "protect"');

// ---------------------------------------------------------------- landings
eq(LANDINGS.length, 55, '55 landing pages');
for (const topic of LANDING_TOPICS) {
  const expected = topic === 'video' ? 17 : 6;
  eq(
    LANDINGS.filter((page) => page.topic === topic).length,
    expected,
    `${expected} languages for topic: ${topic}`,
  );
}
for (const page of LANDINGS) {
  ok(page.slug && !page.slug.includes('/'), `landing slug: ${page.key}`);
  ok(page.meta.title.length <= 80, `landing title length: ${page.key}`);
  ok(page.meta.description.length >= 80 && page.meta.description.length <= 185, `landing description: ${page.key}`);
  ok(page.sections.length >= 3, `landing sections: ${page.key}`);
  eq(page.faqs.length, 3, `landing FAQs: ${page.key}`);
}

// ---------------------------------------------------------------- countries
eq(COUNTRIES.length, 9, 'nine country pages');
eq(new Set(COUNTRIES.map((c) => `${c.language}/${c.slug}`)).size, 9, 'unique country paths');
const expectedHreflang = ['tr-TR', 'es-ES', 'es-VE', 'es-CO', 'en-PH', 'fil-PH', 'ar-SA', 'ar-KW', 'ar-SY'];
for (const value of expectedHreflang) {
  ok(COUNTRIES.some((c) => c.hreflang === value), `country hreflang present: ${value}`);
}
for (const country of COUNTRIES) {
  ok(country.meta.title.length <= 80, `country title length: ${country.key}`);
  ok(country.meta.description.length >= 80 && country.meta.description.length <= 190, `country description: ${country.key}`);
  eq(country.sections.length, 3, `country sections: ${country.key}`);
  eq(country.faqs.length, 3, `country FAQs: ${country.key}`);
  ok(getLanguage(country.language), `country language exists: ${country.key}`);
}

// ---------------------------------------------------------------- blog
eq(Object.keys(BLOG_INDEXES).length, 3, 'three blog indexes');
eq(BLOG_POSTS.length, 9, 'nine blog posts');
for (const post of BLOG_POSTS) {
  ok(getLanguage(post.language), `post language: ${post.key}`);
  ok(post.sections.length >= 3, `post sections: ${post.key}`);
  eq(post.tips.length, 4, `post tips: ${post.key}`);
  ok(/^\d{4}-\d{2}-\d{2}$/.test(post.date), `post date: ${post.key}`);
}

// ---------------------------------------------------------------- routes
const pages = allPages();
eq(pages.length, 144, 'expected 144 indexable pages');
eq(new Set(pages.map((p) => p.canonical)).size, pages.length, 'canonical URLs are unique');
eq(new Set(pages.map((p) => p.title)).size, pages.length, 'page titles are unique');

const byPath = new Map(pages.map((p) => [p.path, p]));
for (const page of pages) {
  ok(page.canonical.startsWith('https://sigochat.com/'), `canonical origin: ${page.path}`);
  ok(!page.canonical.includes('//', 8), `no double slashes: ${page.canonical}`);
  ok(displayLength(page.title) <= 80, `title width ${displayLength(page.title)}: ${page.path}`);
  ok(
    displayLength(page.description) >= 70 && displayLength(page.description) <= 190,
    `description width ${displayLength(page.description)}: ${page.path}`,
  );
  ok(page.h1 && page.h1.length > 3, `h1 present: ${page.path}`);
  ok(page.alternates.length >= 1, `alternates present: ${page.path}`);

  const resolved = resolvePath(page.path);
  ok(resolved, `route resolves: ${page.path}`);
  eq(resolved.canonical, page.canonical, `route canonical matches: ${page.path}`);

  const selfAlternates = page.alternates.filter((alt) => alt.path === page.path);
  const selfHreflang = selfAlternates[0]?.hreflang || page.lang.hreflang;
  for (const alt of page.alternates) {
    const target = byPath.get(alt.path);
    ok(target, `alternate target exists: ${page.path} -> ${alt.path}`);
    ok(
      target.alternates.some((back) => back.path === page.path && back.hreflang === selfHreflang),
      `reciprocal hreflang: ${page.path} (${selfHreflang}) <-> ${alt.path} (${alt.hreflang})`,
    );
  }

  ok(selfAlternates.length <= 1, `at most one self alternate: ${page.path}`);
  if (page.xDefault) {
    const xDefault = byPath.get(page.xDefault);
    ok(xDefault, `x-default exists: ${page.path} -> ${page.xDefault}`);
    for (const alt of page.alternates) {
      const target = byPath.get(alt.path);
      eq(target.xDefault, page.xDefault, `x-default agrees across cluster: ${page.path} -> ${alt.path}`);
    }
  }
  ok(!page.path.startsWith('/app'), `no app routes in sitemap: ${page.path}`);
}

ok(!resolvePath('/en/nope/'), 'unknown route returns null');
ok(!resolvePath('/xx/'), 'unknown language returns null');

// ---------------------------------------------------------------- rendering
const REQUIRED_SCHEMA = ['Organization', 'WebSite', 'WebPage'];
const rendered = new Map();
for (const page of pages) {
  const { html, jsonLd } = renderPage(page);
  rendered.set(page.path, html);
  ok(html.startsWith('<!DOCTYPE html>'), `doctype: ${page.path}`);
  ok(html.includes(`<link rel="canonical" href="${page.canonical}">`), `canonical tag: ${page.path}`);
  eq((html.match(/<h1[\s>]/g) || []).length, 1, `single h1: ${page.path}`);
  ok(html.includes(`lang="${page.htmlLang}"`), `html lang: ${page.path}`);
  const htmlTag = html.match(/<html[^>]*>/)?.[0] || '';
  ok(htmlTag.includes(`dir="${page.dir}"`), `dir attribute: ${page.path}`);
  ok(html.includes('application/ld+json'), `JSON-LD present: ${page.path}`);
  ok(!/undefined|\[object Object\]|NaN/.test(html), `no undefined output: ${page.path}`);

  let schema;
  try {
    schema = JSON.parse(jsonLd);
  } catch (error) {
    assert.fail(`invalid JSON-LD on ${page.path}: ${error.message}`);
  }
  const types = schema['@graph'].map((node) => node['@type']);
  for (const type of REQUIRED_SCHEMA) ok(types.includes(type), `${type} schema: ${page.path}`);
  ok(!jsonLd.includes('aggregateRating'), `no fake ratings: ${page.path}`);
  if (page.type === 'post') ok(types.includes('BlogPosting'), `BlogPosting: ${page.path}`);
  if (['home', 'faq', 'landing', 'country'].includes(page.type)) {
    ok(types.includes('FAQPage'), `FAQPage: ${page.path}`);
  }
  if (page.type !== 'home') ok(types.includes('BreadcrumbList'), `BreadcrumbList: ${page.path}`);
  if (['home', 'download'].includes(page.type)) {
    ok(types.includes('MobileApplication'), `MobileApplication: ${page.path}`);
  }
  ok(html.includes('https://apps.apple.com/app/sigo-video-call/id6845802520'), `App Store link: ${page.path}`);
  ok(html.includes('https://play.google.com/store/apps/details?id=com.sigo.litxtech'), `Play link: ${page.path}`);
}

// Every internal link in every rendered page must resolve to a known route or
// a known static asset/page. This guards against orphan links and typos.
const STATIC_PATHS = new Set([
  '/legal', '/legal/privacy', '/legal/terms', '/legal/child-safety', '/legal/delete-account',
  '/legal/cashback', '/legal/agency', '/refunds', '/contact', '/app/', '/favicon.svg', '/styles.css', '/seo.css', '/seo.js',
]);
function linkIsValid(href) {
  if (!href.startsWith('/')) return true;
  const path = href.split('#')[0].split('?')[0];
  if (!path || path === '/') return true;
  if (STATIC_PATHS.has(path)) return true;
  if (path.startsWith('/assets/') || path.startsWith('/app/')) return true;
  return Boolean(resolvePath(path));
}
for (const [path, html] of rendered) {
  const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
  for (const href of hrefs) {
    if (href.startsWith('http') || href.startsWith('mailto:') || href.startsWith('#')) continue;
    ok(linkIsValid(href), `internal link resolves on ${path}: ${href}`);
  }
}

// ---------------------------------------------------------------- sitemaps
eq(SITEMAP_FILES.length, 5, 'five child sitemaps');
const indexXml = buildSitemapIndex();
ok(indexXml.includes('<sitemapindex'), 'sitemap index root');
for (const file of SITEMAP_FILES) {
  ok(indexXml.includes(`https://sigochat.com/sitemaps/${file.name}`), `index references ${file.name}`);
}
let sitemapUrlCount = 0;
for (const file of SITEMAP_FILES) {
  const xml = sitemapXml(file.name);
  ok(xml && xml.startsWith('<?xml'), `XML declaration: ${file.name}`);
  ok(xml.includes('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'), `urlset namespace: ${file.name}`);
  ok(xml.includes('xmlns:xhtml="http://www.w3.org/1999/xhtml"'), `xhtml namespace: ${file.name}`);
  ok(!/&(?!amp;|lt;|gt;|quot;|apos;)/.test(xml), `XML escaping: ${file.name}`);
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  ok(locs.length > 0, `sitemap has URLs: ${file.name}`);
  eq(new Set(locs).size, locs.length, `sitemap URLs unique: ${file.name}`);
  for (const loc of locs) ok(loc.startsWith('https://sigochat.com/'), `sitemap origin: ${loc}`);
  sitemapUrlCount += locs.length;
}
eq(sitemapUrlCount, pages.length, 'sitemaps cover every indexable page exactly once');
ok(sitemapXml('missing.xml') === null, 'unknown sitemap returns null');

// ---------------------------------------------------------------- robots
const robots = robotsTxt();
ok(robots.includes('Disallow: /app/'), 'robots disallows /app/');
ok(robots.includes('Disallow: /admin/'), 'robots disallows /admin/');
ok(robots.includes('Sitemap: https://sigochat.com/sitemap.xml'), 'robots sitemap');
ok(robots.includes('Allow: /'), 'robots allows public pages');

// ---------------------------------------------------------------- 404
const notFound = renderNotFound('/en/does-not-exist/');
ok(notFound.includes('name="robots" content="noindex, follow"'), '404 is noindex');
ok(notFound.includes('404'), '404 marker');
ok(notFound.includes('/en/'), '404 links home');

// ---------------------------------------------------------------- summary
console.log(`SEO checks passed: ${checks}`);
console.log(`Languages: ${LANGUAGES.length}, landings: ${LANDINGS.length}, countries: ${COUNTRIES.length}, posts: ${BLOG_POSTS.length}`);
console.log(`Indexable pages: ${pages.length}, sitemap URLs: ${sitemapUrlCount}`);
