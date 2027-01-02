// Static SEO verification suite. Run with: node src/seo/test.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { APP_IMAGES, SHOWCASE_IMAGES, TURKIYE_PAGE_IMAGE } from './media.mjs';
import { LANGUAGES, getLanguage } from './languages/index.mjs';
import { LANDINGS, LANDING_TOPICS } from './landings.mjs';
import { LIVE_LANDINGS, LIVE_TOPICS } from './landings-live.mjs';
import { MONEY_LANDINGS, MONEY_TOPICS } from './landings-money-countries.mjs';
import { LANGUAGE_PRACTICE_TOPICS } from './landings-language-practice.mjs';
import { HOBBY_TOPICS } from './landings-hobbies.mjs';
import { MISSING_ALTERNATIVE_TOPICS } from './landings-missing-alternatives.mjs';
import { VIP_TOPICS } from './landings-vip.mjs';
import { DATING_ALT_TOPICS, RELATIONSHIP_TOPICS } from './landings-dating.mjs';
import { IDENTITY_COUNTRY_LANDINGS, IDENTITY_COUNTRY_TOPICS } from './landings-identity-countries.mjs';
import { MESSAGING_ALT_TOPICS, SOCIAL_ALT_TOPICS, PRIVACY_TOPICS } from './landings-messaging.mjs';
import { PRIVACY_AR_TOPICS } from './privacy-copy-ar.mjs';
import { COUNTRIES } from './countries.mjs';
import { CITIES } from './cities.mjs';
import { BLOG_INDEXES, BLOG_POSTS } from './blog.mjs';
import { allPages, resolvePath, homePath, legacyRedirectTarget, legalPages } from './routes.mjs';
import { WORLD_TIME_I18N } from './world-time-i18n.mjs';
import { WORLD_TIME_COUNTRIES } from './world-time-data.mjs';
import { WORLD_TIME_NAMES } from './world-time-names.mjs';
import { WORLD_TIME_FACTS, WORLD_TIME_FACT_COPY } from './world-time-facts.mjs';
import { renderPage, renderNotFound } from './render.mjs';
import { SITEMAP_FILES, buildSitemapIndex, sitemapXml, robotsTxt } from './sitemaps.mjs';
import { agencyHubGrid, agencyHubGridNote, agencyHubPath, agencyLinkForCity, agencyLinkForCountry } from './agency-local.mjs';
import { AGENCY_CONTACT_UI, SUPPORT_EMAIL } from './agency-copy.mjs';
import { AGENCY_LABELS } from './render.mjs';
import { applyPathFor } from './apply.mjs';
import { CTA_PILOT_PAGES, isCtaPilotPath } from './cta-pilot.mjs';
import { SITE, escapeHtml } from './config.mjs';
import { COIN_COPY, COIN_PACKAGES } from './coin-copy.mjs';
import { REFUND_POLICY_COPY, refundPolicyPathFor } from './refund-policy-copy.mjs';
import {
  ABOUT_COPY,
  ABOUT_LANGUAGES,
  ABOUT_SLUGS,
  BRAND_NAMES,
  COMPANY,
  aboutHasLanguage,
  aboutPathFor,
  aboutRedirectCount,
  aboutRedirectTarget,
} from './about.mjs';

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
  const coinCopy = COIN_COPY[lang.code];
  ok(coinCopy, `${label}: homepage coin copy`);
  for (const field of ['title', 'intro', 'buy', 'popular', 'unit', 'bonus', 'note']) {
    ok(typeof coinCopy[field] === 'string' && coinCopy[field].trim(), `${label}: coin copy ${field}`);
  }
  for (const pkg of COIN_PACKAGES) {
    ok(coinCopy.names[pkg.code], `${label}: coin package name ${pkg.code}`);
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
eq(LANDINGS.length, 2928, 'two thousand nine hundred twenty eight landing pages');
const EXPECTED_LANDING_COUNTS = {
  onlineChat: 17,
  meet: 17,
  privateMsg: 17,
  newApp: 17,
  flirtChat: 17,
  intimateChat: 17,
  oneOnOneCall: 17,
  voiceCall: 17,
  liveCall: 17,
  chatNow: 17,
  languageExchange: 17,
  translatedCall: 17,
  worldPeople: 17,
  loveMaybe: 17,
  sigoBrand: 17,
  sigoChat: 17,
  sugoChat: 17,
  videoCallSigo: 17,
  findGirlfriend: 17,
  nightVideoCall: 17,
  cameraOffChat: 17,
  nearbyChat: 17,
  quickVideoChat: 17,
  newFriends: 17,
  video: 17,
  agency: 17,
  earn: 17,
  invite: 17,
  brand: 17,
  vsSugo: 17,
  sugoAlt: 17,
  nightChat: 17,
  omegleAlt: 17,
  azarAlt: 17,
  ometvAlt: 17,
  chatrouletteAlt: 17,
  bigoAlt: 17,
  litmatchAlt: 17,
  tigoAlt: 17,
  monkeyAlt: 17,
  chatspinAlt: 17,
  camsurfAlt: 17,
  shagleAlt: 17,
  flingsterAlt: 17,
  coomeetAlt: 17,
  emeraldAlt: 17,
  hollaAlt: 17,
  chametAlt: 17,
  micoAlt: 17,
  whoChatAlt: 17,
  livuAlt: 17,
  livemeAlt: 17,
  tumileAlt: 17,
  plamfyAlt: 17,
  tantanAlt: 17,
  berlinChatAlt: 17,
  noRegisterVideoChat: 17,
  noDownloadVideoChat: 17,
  vsAzar: 17,
  vsOmetv: 17,
  bestVideoApps: 17,
  globalVideo: 17,
  strangers: 17,
  freeVideo: 17,
  adultVideo: 17,
  webcamChat: 17,
  webChat: 17,
  safeVideoChat: 17,
  longDistanceCall: 17,
  chatFirstDating: 17,
  talkSomeone: 17,
  flirtVideoChat: 17,
  chatrandomAlt: 17,
  chatkiAlt: 17,
  randochatAlt: 17,
  coins: 17,
  gifts: 17,
  wallet: 17,
  // Women-first clusters: one page per language in the cluster.
  'women-ve': 1,
  'women-co': 1,
  'women-guide-friendship': 1,
  'women-guide-safety': 1,
  'women-ve-caracas': 1,
  'women-ve-maracaibo': 1,
  'women-ve-valencia': 1,
  'women-co-bogota': 1,
  'women-co-medellin': 1,
  'women-co-cali': 1,
  'women-co-barranquilla': 1,
  'women-ph': 2,
  'women-guide-chat': 2,
  'women-guide-feed': 1,
  'women-ph-manila': 2,
  'women-ph-quezon-city': 2,
  'women-ph-cebu': 2,
  'women-ph-davao': 2,
  'women-ph-iloilo': 2,
  'women-ma': 2,
  'women-ma-guide': 2,
  'women-ma-casablanca': 2,
  'women-ma-rabat': 2,
  'women-ma-marrakech': 2,
  'women-ma-tanger': 2,
  vsBigo: 17,
  whySigo: 17,
  sigoTrust: 17,
  sigoFree: 17,
  autoTranslate: 17,
  speakTranslate: 17,
  newAppWaiting: 17,
  firstMessageIdeas: 17,
  worldToSigo: 17,
  friendsNow: 17,
  // Help / how-to / safety / wiki guides: one page per language.
  howToUseSigo: 17,
  howToCallSigo: 17,
  howToTranslateSigo: 17,
  howToBuyCoins: 17,
  safetyCenter: 17,
  sigoWiki: 17,
  // Gay / lesbian friends-worldwide editorial guides: one page per language.
  gayFriendsWorld: 17,
  lesbianFriendsWorld: 17,
  // Bare-brand entity hub /{lang}/sigo/: one page per language.
  sigoHub: 17,
};
for (const topic of [...LANGUAGE_PRACTICE_TOPICS, ...HOBBY_TOPICS, ...MISSING_ALTERNATIVE_TOPICS]) {
  EXPECTED_LANDING_COUNTS[topic] = 1;
}
for (const topic of VIP_TOPICS) {
  EXPECTED_LANDING_COUNTS[topic] = topic === 'vip' ? 17 : 1;
}
for (const topic of IDENTITY_COUNTRY_TOPICS) {
  EXPECTED_LANDING_COUNTS[topic] = 1;
}
for (const topic of [...DATING_ALT_TOPICS, ...RELATIONSHIP_TOPICS, ...MESSAGING_ALT_TOPICS, ...SOCIAL_ALT_TOPICS, ...PRIVACY_TOPICS]) {
  EXPECTED_LANDING_COUNTS[topic] = 1;
}
// Gizlilik kümesinin iki yüzü Arapçaya da çevrildi: 18+ kitlesi için RTL kanıt.
for (const topic of LIVE_TOPICS) {
  EXPECTED_LANDING_COUNTS[topic] = 12;
}
// Country money pages: one topic per market and intent, so each cluster is a single
// language — except the Philippines, which is written for EN and FIL readers.
for (const topic of MONEY_TOPICS) {
  EXPECTED_LANDING_COUNTS[topic] = topic.endsWith('-philippines') ? 2 : 1;
}
for (const topic of PRIVACY_AR_TOPICS) {
  EXPECTED_LANDING_COUNTS[topic] = 2;
}
for (const topic of LANDING_TOPICS) {
  const expected = EXPECTED_LANDING_COUNTS[topic] ?? 6;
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
  ok(page.faqs.length >= 3 && page.faqs.length <= 5, `landing FAQs: ${page.key}`);
}

// The new live and country-money clusters must stay wired: both were built as
// standalone answers first and became crawl islands, so the checks below are the
// regression guard for links, placeholder substitution and truthful terms.
eq(MONEY_LANDINGS.length, 45, 'forty-five country money pages');
for (const page of [...LIVE_LANDINGS, ...MONEY_LANDINGS]) {
  ok(Array.isArray(page.links) && page.links.length >= 3, `cluster page has three links: ${page.key}`);
  const blob = JSON.stringify(page);
  ok(!/\{[a-z-]+\}/.test(blob), `no unfilled placeholder: ${page.key}`);
  // Currency copy legitimately contains "$2" and "$0"; only the replace()
  // specials ($&, $`, $') would mean a substitution bug spliced text in.
  ok(!blob.includes("$'") && !blob.includes('$&') && !blob.includes('$`'), `no replace-pattern leak: ${page.key}`);
}
// The feed, stories, live rooms and group rooms all exist and are switched on in
// production, so a snippet that promises their absence is both wrong and unverifiable
// for a reader. Guard every language, not just the two primary ones.
const ABSENT_CLAIMS = {
  en: /\b(no|without|not a) (public |regular |endless )?(feed|timeline|stories|story|live rooms?|group rooms?|public rooms?)\b/i,
  tr: /akış yok|akış yoktur|canlı oda yok|grup odası yok|zaman çizelgesi yok|hikâye yok/i,
  es: /\b(sin|no hay|ningún) (feed|salas|historias|publicaciones)\b/i,
  pt: /\b(sem|não há|nenhum) (feed|salas|histórias)\b/i,
  de: /\b(kein[em]? (öffentlichen?|öffentlicher? )?feed|ohne (öffentlichen? )?feed|keine (live|gruppen)|ohne öffentliche (live|räume))/i,
  ru: /(нет|без|никакой|никаких) публичн/i,
  fr: /\b(pas de|aucun|sans) (fil|flux|fils)\b/i,
  id: /\b(tidak ada|tanpa) (feed|ruang|siaran|cerita)\b/i,
  fil: /\b(walang|hindi may) (public feed|feed|live room|group room|kwento|stories)\b/i,
  ms: /\b(tiada|tanpa) (suapan|bilik)\b/i,
  zh: /(没有公开动态|无公开动态|公开动态没有|无公开信息流|没有公开信息流|没有动态)/,
  ja: /(公開フィードは(なく|なし)|公開フィードも|公開フィードがない|ライブルームも?ない|グループルームも?ない)/,
  ko: /(공개 피드(가|은)? (없|선택이 아니)|라이브 룸? ?없|그룹 룸 ?없)/,
  ar: /(لا خلاصة|بلا خلاصة|لا موجز|بلا موجز|لا توجد خلاصة|لا غرف)/,
  fa: /(فید عمومی ندارد|بدون فید|هیچ فید)/,
  hi: /(कोई पब्लिक फ|पब्लिक फीड नहीं|पब्लिक फ़ीड नहीं)/,
  th: /(ไม่มีฟีด|ไม่มีห้อง)/,
};
for (const page of [...LANDINGS, ...LIVE_LANDINGS, ...MONEY_LANDINGS]) {
  const claim = ABSENT_CLAIMS[page.language];
  if (!claim) continue;
  const meta = `${page.meta.title} ${page.meta.description}`;
  ok(!claim.test(meta), `meta does not deny an optional feature: ${page.key}`);
}
eq(COUNTRIES.length, 125, 'one hundred twenty-five country pages');
eq(new Set(COUNTRIES.map((c) => `${c.language}/${c.slug}`)).size, 125, 'unique country paths');
const expectedHreflang = [
  'tr-TR', 'es-ES', 'es-VE', 'es-CO', 'en-PH', 'fil-PH',
  'ar-SA', 'ar-KW', 'ar-SY', 'ar-QA', 'ar-AE', 'ar-BH', 'ar-OM',
  'ar-EG', 'ar-MA', 'pt-BR', 'hi-IN',
  'de-DE', 'fr-FR', 'ru-RU', 'id-ID', 'th-TH', 'ja-JP', 'ko-KR', 'zh-CN', 'ms-MY', 'fa-IR',
];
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

// ---------------------------------------------------------------- cities
eq(CITIES.length, 831, 'eight hundred thirty-one city pages');
eq(new Set(CITIES.map((c) => c.key)).size, 831, 'city keys are unique');
eq(new Set(CITIES.map((c) => `${c.language}/${c.countrySlug}/${c.slug}`)).size, 831, 'city paths are unique');
eq(new Set(CITIES.map((c) => c.countryKey)).size, 125, 'every country has city pages');
for (const country of COUNTRIES) {
  ok(
    CITIES.filter((city) => city.countryKey === country.key).length >= 5,
    `at least five city pages for ${country.key}`,
  );
}
for (const city of CITIES) {
  ok(city.meta.title.length <= 80, `city title length: ${city.key}`);
  ok(
    city.meta.description.length >= 80 && city.meta.description.length <= 185,
    `city description length ${city.meta.description.length}: ${city.key}`,
  );
  ok(city.sections.length === 3, `city sections: ${city.key}`);
  eq(city.faqs.length, 3, `city FAQs: ${city.key}`);
  ok(getLanguage(city.language), `city language exists: ${city.key}`);
}

// ---------------------------------------------------------------- blog
eq(Object.keys(BLOG_INDEXES).length, 17, 'seventeen blog indexes');
eq(BLOG_POSTS.length, 562, 'five hundred sixty-two blog posts');
for (const lang of LANGUAGES) {
  ok(BLOG_INDEXES[lang.code], `blog index for ${lang.code}`);
  for (const topic of ['brand-guide', 'sigo-chat-guide', 'chat-guide', 'world-guide', 'video-call-guide', 'agency-earn-guide', 'coin-wallet-guide', 'brand-vs-sugo', 'brand-sugo-alt', 'chat-app-compare']) {
    const matches = BLOG_POSTS.filter((post) => post.language === lang.code && post.topic === topic);
    eq(matches.length, 1, `${lang.code} has one ${topic} post`);
  }
}
for (const post of BLOG_POSTS) {
  ok(getLanguage(post.language), `post language: ${post.key}`);
  ok(post.sections.length >= 3, `post sections: ${post.key}`);
  eq(post.tips.length, 4, `post tips: ${post.key}`);
  ok(/^\d{4}-\d{2}-\d{2}$/.test(post.date), `post date: ${post.key}`);
}

// ---------------------------------------------------------------- world clock
eq(WORLD_TIME_COUNTRIES.length, 72, 'seventy-two world clock countries');
eq(new Set(WORLD_TIME_COUNTRIES.map((c) => c.slug)).size, 72, 'unique world clock country slugs');
for (const lang of LANGUAGES) {
  const copy = WORLD_TIME_I18N[lang.code];
  ok(copy?.hubSlug && /^[a-z0-9-]+$/.test(copy.hubSlug), `${lang.code}: world hub slug`);
  ok(copy?.card?.title && copy.card.body && copy.card.close, `${lang.code}: app card copy`);
  eq(copy?.hub?.sections?.length, 3, `${lang.code}: world hub sections`);
  eq(copy?.hub?.faqs?.length, 3, `${lang.code}: world hub FAQs`);
  eq(copy?.country?.sections?.length, 3, `${lang.code}: world country sections`);
  eq(copy?.country?.faqs?.length, 3, `${lang.code}: world country FAQs`);
  for (const country of WORLD_TIME_COUNTRIES) {
    ok(WORLD_TIME_NAMES[lang.code]?.[country.iso], `${lang.code}: name for ${country.iso}`);
    ok(country.zones.length >= 1 && country.zones.every((z) => z.tz && z.city), `${country.slug}: zones`);
    for (const zone of country.zones) {
      let valid = true;
      try {
        new Intl.DateTimeFormat(lang.code, { timeZone: zone.tz }).format(new Date());
      } catch {
        valid = false;
      }
      ok(valid, `${lang.code}: IANA zone ${zone.tz}`);
    }
  }
}
eq(new Set(Object.values(WORLD_TIME_I18N).map((copy) => copy.hubSlug)).size, 17, 'world hub slugs unique across languages');
const FACT_REGIONS = ['europe', 'asia', 'africa', 'northAmerica', 'southAmerica', 'oceania'];
for (const country of WORLD_TIME_COUNTRIES) {
  const facts = WORLD_TIME_FACTS[country.slug];
  ok(facts && facts.capital && facts.currency && facts.calling && FACT_REGIONS.includes(facts.region), `world facts: ${country.slug}`);
}
for (const lang of LANGUAGES) {
  const factCopy = WORLD_TIME_FACT_COPY[lang.code];
  ok(factCopy?.factsTitle && factCopy.capital && factCopy.currency && factCopy.calling && factCopy.region && factCopy.zones && factCopy.zoneLabel, `${lang.code}: world fact labels`);
  ok(factCopy?.sections?.length === 2, `${lang.code}: two world fact sections`);
  for (const region of FACT_REGIONS) ok(factCopy?.regions?.[region], `${lang.code}: region label ${region}`);
}

// ---------------------------------------------------------------- routes
// Surface budget: the identity city grid and the English-clone application
// locales are pruned (identity-scope.mjs / apply.mjs) so the whole site stays
// inside what a young domain can get crawled. Retired URLs answer 301, never 404.
const pages = allPages();
ok(pages.length === 8893, `expected 8893 indexable pages (got ${pages.length})`);
eq(pages.filter((p) => p.type === 'announcements').length, 17, 'seventeen announcement index pages');
eq(pages.filter((p) => p.type === 'about').length, 3, 'company page count (en, tr, es)');
eq(pages.filter((p) => p.type === 'identity').length, 3584, 'identity page count');
eq(pages.filter((p) => p.type === 'identity' && p.data.kind === 'hub').length, 153, 'identity hub count');
eq(pages.filter((p) => p.type === 'identity' && p.data.kind === 'country').length, 861, 'identity country count');
eq(pages.filter((p) => p.type === 'identity' && p.data.kind === 'city').length, 2570, 'identity city count');
eq(pages.filter((p) => p.type === 'countryTopic').length, 518, 'country topic page count');
eq(pages.filter((p) => p.type === 'countryTopic' && p.topic === 'countryPrivacy').length, 18,
  'Arabic privacy/safety country topic count');
eq(pages.filter((p) => p.type === 'district').length, 0, 'no district pages');
eq(pages.filter((p) => p.type === 'neighborhood').length, 0, 'no neighborhood pages');
eq(pages.filter((p) => p.type === 'localIntent').length, 0, 'no local intent pages');
eq(pages.filter((p) => p.type === 'worldCountry').length, 0, 'no world country clock pages');
eq(pages.filter((p) => p.type === 'apply').length, 12, 'apply page count (4 programs x 3 localized languages)');
eq(pages.filter((p) => p.type === 'partner').length, 15, 'partner page count (hub + 4 tracks x 3 languages)');
eq(pages.filter((p) => p.type === 'policy').length, 17, 'seventeen cancellation and refund policy pages');
// The agency location cluster: one page per Turkish province, plus country pages
// in the locales where the agency copy is written in that language.
const agencyLocals = pages.filter((p) => p.type === 'agencyLocal');
eq(agencyLocals.length, 179, 'agency location page count (81 provinces + 98 country pages)');
eq(agencyLocals.filter((p) => p.lang.code === 'tr').length, 81, 'one agency page for every Turkish province');
eq(agencyLocals.filter((p) => p.data.place.kind === 'country').length, 98, 'agency country page count');
eq(
  new Set(agencyLocals.map((p) => p.path)).size,
  agencyLocals.length,
  'agency location paths are unique',
);
eq(
  new Set(agencyLocals.filter((p) => p.lang.code === 'tr').map((p) => p.data.place.slug)).size,
  81,
  'agency province slugs are unique',
);
for (const code of ['en', 'es', 'ar', 'pt', 'fr', 'de', 'ru']) {
  ok(agencyLocals.some((p) => p.lang.code === code), `agency country pages exist for ${code}`);
}
// Locales without authored agency location copy must not get half-translated pages.
eq(
  new Set(agencyLocals.map((p) => p.lang.code)).size,
  8,
  'agency cluster ships in eight languages only',
);
ok(
  !agencyLocals.some((p) => ['ja', 'ko', 'zh', 'id', 'tl', 'vi', 'nl', 'it'].includes(p.lang.code)),
  'no agency location pages in untranslated locales',
);
const worldHubs = pages.filter((page) => page.type === 'worldHub');
const worldHubByLang = new Map(worldHubs.map((page) => [page.lang.code, page.path]));
eq(worldHubs.length, 17, 'seventeen world clock hubs');
eq(new Set(pages.map((p) => p.canonical)).size, pages.length, 'canonical URLs are unique');
eq(new Set(pages.map((p) => p.title)).size, pages.length, 'page titles are unique');
eq(new Set(pages.map((p) => p.description)).size, pages.length, 'meta descriptions are unique');
for (const page of worldHubs) {
  ok(
    page.description.includes('{country}') === false && page.title.includes('{country}') === false,
    `world copy filled: ${page.path}`,
  );
  ok(page.alternates.length === 17, `world page has 17 alternates: ${page.path}`);
  ok(page.alternates.some((alt) => alt.path === page.path), `world page self alternate: ${page.path}`);
  ok(page.xDefault && page.xDefault.startsWith('/en/'), `world page x-default: ${page.path}`);
}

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
ok(resolvePath('/tr/turkiye/istanbul/'), 'city route resolves');
ok(resolvePath('/en/philippines/manila/ermita/') === null, 'removed district route returns null');
ok(resolvePath('/tr/turkiye/trabzon/ortahisar/degirmendere/') === null, 'removed neighborhood route returns null');
ok(resolvePath('/tr/turkiye/istanbul/gece-sohbeti/') === null, 'removed city local intent route returns null');
ok(resolvePath('/tr/turkiye/istanbul/kadikoy/gece-sohbeti/') === null, 'removed district local intent route returns null');
ok(resolvePath('/tr/turkiye/istanbul/kadikoy/caferaga/gece-sohbeti/') === null, 'removed neighborhood local intent route returns null');
ok(resolvePath('/tr/turkiye/sigo-insanlari/')?.type === 'countryTopic', 'Turkish country people chat topic resolves');
ok(resolvePath('/tr/turkiye/sigo-arkadaslik/')?.type === 'countryTopic', 'Turkish country friendship topic resolves');
ok(resolvePath('/tr/turkiye/sigo-ceviri-sohbet/')?.type === 'countryTopic', 'Turkish country translation topic resolves');
ok(resolvePath('/tr/turkiye/sigo-coin-bilgileri/')?.type === 'countryTopic', 'Turkish country coin topic resolves');
ok(resolvePath('/en/united-states/sigo-people-chat/')?.type === 'countryTopic', 'English US people chat topic resolves');
ok(resolvePath('/ja/japan/sigo-coin-annai/')?.type === 'countryTopic', 'Japanese coin topic resolves');
ok(resolvePath('/tr/tum-dunya-sigoya-geliyor/')?.type === 'landing', 'Turkish world-to-Sigo landing resolves');
ok(resolvePath('/en/sigo-friends-and-chat/')?.type === 'landing', 'English friends-and-chat landing resolves');
ok(resolvePath('/en/how-to-use-sigo/')?.type === 'landing', 'English how-to-use-Sigo guide resolves');
ok(resolvePath('/tr/sigo-nasil-kullanilir/')?.type === 'landing', 'Turkish how-to-use-Sigo guide resolves');
ok(resolvePath('/en/safety-center/')?.type === 'landing', 'English safety center guide resolves');
ok(resolvePath('/tr/guvenlik-merkezi/')?.type === 'landing', 'Turkish safety center guide resolves');
ok(resolvePath('/ja/sigo-wiki/')?.type === 'landing', 'Japanese Sigo wiki guide resolves');
ok(resolvePath('/fa/rahnamaye-estefade-az-sigo/')?.type === 'landing', 'Persian how-to-use-Sigo guide resolves');
ok(resolvePath('/en/gay-friends-worldwide-chat/')?.type === 'landing', 'English gay friends worldwide guide resolves');
ok(resolvePath('/en/lesbian-friends-worldwide-chat/')?.type === 'landing', 'English lesbian friends worldwide guide resolves');
ok(resolvePath('/tr/gay-arkadas-bul/')?.type === 'landing', 'Turkish gay friends guide resolves');
ok(resolvePath('/tr/lezbiyen-arkadas-bul/')?.type === 'landing', 'Turkish lesbian friends guide resolves');
ok(resolvePath('/ja/gei-tomodachi-chatto/')?.type === 'landing', 'Japanese gay friends guide resolves');
ok(resolvePath('/ar/asdiqa-mithli-al-jins/')?.type === 'landing', 'Arabic gay friends guide resolves');
for (const item of IDENTITY_COUNTRY_LANDINGS) {
  ok(resolvePath(`/${item.language}/${item.slug}/`)?.type === 'landing', `identity country guide resolves: ${item.key}`);
}
ok(resolvePath('/fa/dustan-hamjensgara/')?.type === 'landing', 'Persian gay friends guide resolves');
// Bare-brand hub: the same /{lang}/sigo/ URL must resolve in every locale, and
// each locale needs its own hreflang cluster of 17 pages.
for (const lang of LANGUAGES) {
  const hub = pages.find((page) => page.path === `/${lang.code}/sigo/`);
  ok(hub?.type === 'landing', `brand hub route resolves: /${lang.code}/sigo/`);
  ok(hub?.topic === 'sigoHub', `brand hub topic: /${lang.code}/sigo/`);
  ok(hub?.alternates?.length === 17, `brand hub has 17 hreflang alternates: /${lang.code}/sigo/`);
}
eq(pages.filter((page) => page.topic === 'sigoHub').length, 17, 'seventeen bare-brand hub pages');
// Guessed brand addresses 301 to the local hub instead of answering 404, and
// never shadow a page that actually exists in that locale.
eq(legacyRedirectTarget('/tr/sigo-nedir/'), '/tr/sigo/', 'Turkish what-is-Sigo guess redirects to hub');
eq(legacyRedirectTarget('/de/was-ist-sigo/'), '/de/sigo/', 'German what-is-Sigo guess redirects to hub');
eq(legacyRedirectTarget('/ja/sigo-toha/'), '/ja/sigo/', 'Japanese what-is-Sigo guess redirects to hub');
eq(legacyRedirectTarget('/es/que-es-sigo/'), '/es/sigo/', 'Spanish what-is-Sigo guess redirects to hub');
eq(legacyRedirectTarget('/tr/sigo-app/'), '/tr/sigo/', 'English-style app slug redirects to Turkish hub');
ok(legacyRedirectTarget('/en/what-is-sigo/') === '/en/sigo/', 'English what-is-Sigo guess redirects to hub');
// A guessed slug that is a real page in that locale must never be redirected.
ok(resolvePath('/hi/sigo-app/')?.type === 'landing', 'Hindi Sigo app page is real');
eq(legacyRedirectTarget('/hi/sigo-app/'), null, 'real Hindi Sigo app slug is not shadowed');
for (const lang of LANGUAGES) {
  const body = renderPage(resolvePath(`/${lang.code}/sigo/`)).html;
  ok(body.includes(`href="/${lang.code}/sigo/"`), `footer passes the bare brand anchor: /${lang.code}/sigo/`);
}
ok(!resolvePath('/tr/turkiye/sigo-unknown-topic/'), 'unknown country topic returns null');
ok(!resolvePath('/tr/turkiye/trabzon/ortahisar/nowhere/'), 'unknown neighborhood route returns null');
ok(!resolvePath('/en/philippines/manila/nowhere/'), 'unknown district route returns null');
ok(!resolvePath('/tr/turkiye/nowhere/'), 'unknown city route returns null');
ok(resolvePath('/en/world-clock/')?.type === 'worldHub', 'world hub route resolves');
ok(resolvePath('/tr/dunya-saati/')?.type === 'worldHub', 'Turkish world hub route resolves');
ok(resolvePath('/en/world-clock/united-states/') === null, 'removed world country route returns null');
ok(resolvePath('/tr/dunya-saati/amerika-birlesik-devletleri-nope/') === null, 'unknown world country returns null');
ok(!resolvePath('/en/world-clock/not-a-country/'), 'unknown world country slug returns null');

// Removed thin layers permanently redirect to their strongest surviving parent.
eq(legacyRedirectTarget('/en/world-clock/united-states/'), '/en/world-clock/', 'removed world country redirects to hub');
eq(legacyRedirectTarget('/tr/dunya-saati/united-states/'), '/tr/dunya-saati/', 'Turkish removed world country redirects to hub');
eq(legacyRedirectTarget('/es/reloj-mundial/argentina/'), '/es/reloj-mundial/', 'Spanish removed world country redirects to hub');
eq(legacyRedirectTarget('/ja/sekai-tokei/austria'), '/ja/sekai-tokei/', 'world country without slash redirects to hub');
eq(legacyRedirectTarget('/en/philippines/manila/ermita/'), '/en/philippines/manila/', 'removed district redirects to city');
eq(legacyRedirectTarget('/tr/turkiye/istanbul/kadikoy/'), '/tr/turkiye/istanbul/', 'removed Turkish district redirects to city');
eq(legacyRedirectTarget('/tr/turkiye/istanbul/gece-sohbeti/'), '/tr/turkiye/istanbul/', 'removed city local intent redirects to city');
eq(legacyRedirectTarget('/fr/senegal/dakar/chat-nocturne/'), '/fr/senegal/dakar/', 'removed French city local intent redirects to city');
eq(legacyRedirectTarget('/tr/turkiye/istanbul/kadikoy/gece-sohbeti/'), '/tr/turkiye/istanbul/', 'removed district local intent redirects to city');
eq(legacyRedirectTarget('/pt/brasil/belo-horizonte/pampulha/videochamada/'), '/pt/brasil/belo-horizonte/', 'removed neighbourhood local intent redirects to city');
eq(legacyRedirectTarget('/tr/turkiye/trabzon/ortahisar/degirmendere/'), '/tr/turkiye/trabzon/', 'removed neighbourhood redirects to city');
eq(legacyRedirectTarget('/tr/turkiye/trabzon/ortahisar/degirmendere/gece-sohbeti/'), '/tr/turkiye/trabzon/', 'removed neighbourhood topic redirects to city');
eq(legacyRedirectTarget('/en/philippines/manila/ermita'), '/en/philippines/manila/', 'district without slash redirects to city');
eq(legacyRedirectTarget('/'), null, 'home has no legacy redirect');
eq(legacyRedirectTarget('/en/'), null, 'language home has no legacy redirect');
eq(legacyRedirectTarget('/en/does-not-exist/'), null, 'unknown route has no legacy redirect');
eq(legacyRedirectTarget('/tr/turkiye/nowhere/'), null, 'unknown city has no legacy redirect');
eq(legacyRedirectTarget('/en/philippines/manila/nowhere/'), '/en/philippines/manila/', 'unknown sub-page under an existing city redirects to city');
for (const lang of LANGUAGES) {
  const hub = worldHubs.find((page) => page.lang.code === lang.code);
  ok(resolvePath(hub.path)?.canonical === hub.canonical, `world hub resolves: ${hub.path}`);
}
ok(resolvePath('/en/gay-chat/')?.type === 'identity', 'English gay identity hub resolves');
ok(resolvePath('/tr/erkeklerle-sohbet/')?.type === 'identity', 'Turkish men identity hub resolves');
ok(resolvePath('/tr/erkeklerle-sohbet/turkiye/')?.type === 'identity', 'Turkish men identity country page resolves');
ok(resolvePath('/tr/erkeklerle-sohbet/turkiye/istanbul/')?.type === 'identity', 'Turkish men identity city page resolves');
ok(resolvePath('/en/chat-with-women/united-states/new-york/')?.type === 'identity', 'English women identity city page resolves');
ok(resolvePath('/ar/dardasha-maa-al-rijal/saudi-arabia/')?.type === 'identity', 'Arabic men identity country page resolves');
ok(resolvePath('/ar/dardasha-mithli-al-jins/saudi-arabia/') === null, 'restricted identity geo page skipped in Arabic');
ok(resolvePath('/ru/gey-chat/rossiya/') === null, 'restricted identity geo page skipped in Russian');
ok(resolvePath('/ru/chat-s-muzhchinami/rossiya/')?.type === 'identity', 'general identity geo page resolves in Russian');
ok(resolvePath('/xx/gay-chat/') === null, 'identity hub unknown language returns null');
for (const lang of LANGUAGES) {
  const hubPages = pages.filter((p) => p.type === 'identity' && p.data.kind === 'hub' && p.lang.code === lang.code);
  eq(hubPages.length, 9, `nine identity hubs: ${lang.code}`);
  for (const hubPage of hubPages) ok(resolvePath(hubPage.path)?.canonical === hubPage.canonical, `identity hub resolves: ${hubPage.path}`);
}

// ---------------------------------------------------------------- rendering
const REQUIRED_SCHEMA = ['Organization', 'WebSite', 'WebPage'];
// Every internal link in every rendered page must resolve to a known route or
// a known static asset/page. This guards against orphan links and typos.
const STATIC_PATHS = new Set([
  '/legal', '/legal/privacy', '/legal/terms', '/legal/child-safety', '/legal/delete-account',
  '/legal/cashback', '/legal/agency', '/refunds', '/contact', '/app/', '/favicon.svg', '/styles.css', '/styles.min.css', '/seo.min.css', '/seo.css', '/seo.js',
  '/world-clock.js', '/site.webmanifest', '/llms.txt', '/feed.xml',
]);
const linkCache = new Map();
// The download-dock pilot runs on a fixed, measured shortlist. None of the new
// Global Partner pages may join it: those pages carry their own application
// form, so a bottom download bar would compete with the primary conversion goal.
eq(CTA_PILOT_PAGES.length, 5, 'five cta pilot pages');
ok(!pages.some((page) => page.type === 'partner' && isCtaPilotPath(page.path)), 'partner pages are not dock pilots');
// Cached target path (null when the href does not address an SEO route) so the
// render pass can also build the internal link graph without a second crawl.
function internalTarget(path) {
  if (!linkCache.has(path)) {
    const page = resolvePath(path);
    linkCache.set(path, page ? page.path : null);
  }
  return linkCache.get(path);
}
function linkIsValid(href) {
  if (!href.startsWith('/')) return true;
  const path = href.split('#')[0].split('?')[0];
  if (!path || path === '/') return true;
  if (STATIC_PATHS.has(path)) return true;
  if (path.startsWith('/assets/') || path.startsWith('/app/')) return true;
  return Boolean(internalTarget(path));
}
const inbound = new Map();
// Only a handful of pages are inspected again after the render pass; keeping
// every rendered HTML string in memory would exhaust the heap at ~25k pages.
const KEEP_HTML_TYPES = new Set(['home', 'landing', 'policy']);
const KEEP_HTML_PATHS = new Set(['/tr/turkiye/', '/en/world-clock/', '/tr/turkiye/istanbul/', '/en/gay-chat/', '/tr/lezbiyen-sohbet/', '/es/chat-gay/', '/es/chat-gay/espana/', '/es/chat-lesbico/mexico/', '/es/chat-gay-lesbico-argentina/', '/fr/rencontres-gay-lesbiennes-belgique/', '/de/gay-lesben-chat-schweiz/', '/en/gay-lesbian-chat-netherlands/', '/en/gay-friends-worldwide-chat/', '/tr/basvuru/agency/', '/en/apply/agency/', '/es/solicitud/agency/', '/tr/basvuru/creator/']);
const rendered = new Map();
for (const page of pages) {
  const { html, jsonLd } = renderPage(page);
  if (KEEP_HTML_TYPES.has(page.type) || KEEP_HTML_PATHS.has(page.path)) rendered.set(page.path, html);
  for (const match of html.matchAll(/href="([^"]+)"/g)) {
    const href = match[1];
    if (href.startsWith('http') || href.startsWith('mailto:') || href.startsWith('#')) continue;
    ok(linkIsValid(href), `internal link resolves on ${page.path}: ${href}`);
    const target = internalTarget(href.split('#')[0].split('?')[0]);
    if (target) inbound.set(target, (inbound.get(target) || 0) + 1);
  }
  ok(html.startsWith('<!DOCTYPE html>'), `doctype: ${page.path}`);
  ok(html.includes(`<link rel="canonical" href="${page.canonical}">`), `canonical tag: ${page.path}`);
  eq((html.match(/<h1[\s>]/g) || []).length, 1, `single h1: ${page.path}`);
  ok(html.includes(`lang="${page.htmlLang}"`), `html lang: ${page.path}`);
  const htmlTag = html.match(/<html[^>]*>/)?.[0] || '';
  ok(htmlTag.includes(`dir="${page.dir}"`), `dir attribute: ${page.path}`);
  ok(html.includes('application/ld+json'), `JSON-LD present: ${page.path}`);
  ok(html.includes('rel="manifest" href="/site.webmanifest"'), `manifest link: ${page.path}`);
  ok(!/undefined|\[object Object\]|NaN/.test(html), `no undefined output: ${page.path}`);
  // One company is named across the whole site, and no individual is — not in prose,
  // not in a URL slug a search engine can read.
  ok(!html.includes('LITXTECH LLC') && !html.includes('LitxTech LLC'), `no LLC entity: ${page.path}`);
  ok(!/soner/i.test(html), `no individual named: ${page.path}`);
  ok(!/linkedin\.com\/in\//.test(html), `no personal profile link: ${page.path}`);

  let schema;
  try {
    schema = JSON.parse(jsonLd);
  } catch (error) {
    assert.fail(`invalid JSON-LD on ${page.path}: ${error.message}`);
  }
  // A node may carry several types, e.g. ["WebPage","AboutPage"] on the company page.
  const types = schema['@graph'].flatMap((node) => node['@type']);
  const webPageNodeOf = (graph) => graph.find((node) => [].concat(node['@type']).includes('WebPage'));
  for (const type of REQUIRED_SCHEMA) ok(types.includes(type), `${type} schema: ${page.path}`);
  ok(!jsonLd.includes('aggregateRating'), `no fake ratings: ${page.path}`);
  if (page.type === 'post') ok(types.includes('BlogPosting'), `BlogPosting: ${page.path}`);
  if (page.type === 'about') {
    ok(types.includes('AboutPage'), `AboutPage schema: ${page.path}`);
    ok(types.includes('FAQPage'), `about FAQPage: ${page.path}`);
  }
  // Entity facts every page carries so a search engine can identify the publisher.
  {
    const org = schema['@graph'].find((node) => node['@type'] === 'Organization');
    eq(org.foundingDate, COMPANY.incorporated, `organization foundingDate: ${page.path}`);
    // No individual is named as the entity's founder/director.
    ok(!org.founder, `organization has no founder person: ${page.path}`);
    ok(!org.sameAs.some((url) => /linkedin\.com\/in\//.test(url)), `organization sameAs has no personal profile: ${page.path}`);
    for (const name of BRAND_NAMES) ok(org.alternateName.includes(name), `brand name ${name}: ${page.path}`);
    const subjectIds = org.subjectOf.map((node) => node['@id']);
    ok(subjectIds.includes('https://sigochat.com/en/about/#webpage'), `organization subjectOf the company page: ${page.path}`);
    ok(subjectIds.includes('https://sigochat.com/en/sigo/#webpage'), `organization subjectOf the brand hub: ${page.path}`);
  }
  if (['home', 'faq', 'landing', 'country', 'city', 'countryTopic', 'agencyLocal', 'worldHub', 'policy', 'identity'].includes(page.type)) {
    ok(types.includes('FAQPage'), `FAQPage: ${page.path}`);
  }
  if (page.type === 'apply' && page.data.faqs?.length) ok(types.includes('FAQPage'), `apply FAQPage: ${page.path}`);
  if (page.type === 'partner') {
    ok(types.includes('FAQPage'), `partner FAQPage: ${page.path}`);
    ok(types.includes('BreadcrumbList'), `partner breadcrumb: ${page.path}`);
    if (page.category !== 'hub') {
      ok(html.includes('id=') && html.includes('apply-form'), `partner application form: ${page.path}`);
      ok(html.includes(`name="program" value="${page.program}"`), `partner program field: ${page.path}`);
    }
  }
  const howtoNode = schema['@graph'].find((node) => node['@type'] === 'HowTo');
  if (
    ['landing', 'apply', 'agencyLocal'].includes(page.type) &&
    Array.isArray(page.data?.steps) &&
    page.data.steps.length
  ) {
    ok(howtoNode, `HowTo schema: ${page.path}`);
    eq(howtoNode.step.length, page.data.steps.length, `HowTo step count: ${page.path}`);
  } else {
    ok(!howtoNode, `no stray HowTo schema: ${page.path}`);
  }
  if (page.type === 'worldHub') {
    ok(/<script src="\/world-clock\.js\?v=[^"]+" defer><\/script>/.test(html), `world clock script: ${page.path}`);
    ok(html.includes('data-clock-zone='), `world clock data attributes: ${page.path}`);
    ok(html.includes('data-clock-date-zone='), `world clock date attributes: ${page.path}`);
    ok(html.includes('data-clock-offset='), `world clock offset attributes: ${page.path}`);
    if (page.type === 'worldHub') {
      ok(html.includes('data-local-clock'), `world hub local clock: ${page.path}`);
      ok(html.includes('data-local-zone'), `world hub local zone: ${page.path}`);
    }
    ok(html.includes('data-app-card'), `app card markup: ${page.path}`);
    ok(html.includes('data-app-card-close'), `app card close button: ${page.path}`);
    eq((html.match(/data-clock-zone=/g) || []).length > 1, true, `multiple live clocks: ${page.path}`);
    const faqNode = schema['@graph'].find((node) => node['@type'] === 'FAQPage');
    eq(faqNode?.mainEntity?.length, 3, `world FAQ schema: ${page.path}`);
    ok(!/\{(country|city|zone)\}/.test(html), `world placeholders filled: ${page.path}`);
  }
  if (page.type === 'identity') {
    ok(html.includes('class="hero-note guide-facts"'), `identity quick facts: ${page.path}`);
    ok(html.includes('class="wrap prose"'), `identity prose: ${page.path}`);
    eq((html.match(/class="prose-block"/g) || []).length, page.data.kind === 'hub' ? 3 : 4, `identity sections: ${page.path}`);
    ok((html.match(/<details>/g) || []).length >= (page.data.kind === 'city' ? 6 : 5), `identity faqs: ${page.path}`);
    ok(!/\{(phrase|label|country|city|areas|note|cities)\}/.test(html), `identity placeholders filled: ${page.path}`);
    if (page.data.kind === 'city') ok(html.includes(page.data.cityName) && html.includes(page.data.areas), `identity city context: ${page.path}`);
    ok(html.includes('class="cluster-links"'), `identity links: ${page.path}`);
    if (page.data.kind === 'hub') {
      ok(page.alternates.length === 17, `identity hub 17 alternates: ${page.path}`);
      if (page.data.placeLinks.length) ok(html.includes('id="countries"'), `identity hub country cards: ${page.path}`);
    } else {
      ok(page.alternates.length === 1 && page.alternates[0].path === page.path, `identity geo self alternate: ${page.path}`);
      ok(page.xDefault === null, `identity geo no x-default: ${page.path}`);
    }
    if (page.data.kind === 'country') ok(html.includes('id="cities"'), `identity country city cards: ${page.path}`);
    if (page.data.kind !== 'hub') ok(html.includes('class="notice geo-notice"'), `identity geo notice: ${page.path}`);
  }
  // The five CTA pilot pages swap the floating download card for the sticky
  // bottom dock, so each variant is asserted against the widget it really ships.
  if (isCtaPilotPath(page.path)) {
    ok(html.includes('data-cta-dock'), `cta dock present: ${page.path}`);
  } else {
    ok(html.includes('data-app-card'), `app download card present: ${page.path}`);
  }
  if (page.type !== 'home') ok(types.includes('BreadcrumbList'), `BreadcrumbList: ${page.path}`);
  if (['home', 'download'].includes(page.type)) {
    ok(types.includes('MobileApplication'), `MobileApplication: ${page.path}`);
    const app = schema['@graph'].find((node) => node['@type'] === 'MobileApplication');
    eq(app.screenshot.length, APP_IMAGES.length, `app screenshots: ${page.path}`);
  }
  ok(html.includes('class="section section--tight app-showcase"'), `showcase section: ${page.path}`);
  for (const image of SHOWCASE_IMAGES) {
    ok(html.includes(`src="${image.src}"`), `showcase image ${image.key}: ${page.path}`);
  }
  ok(html.includes('property="og:image:alt"'), `og:image:alt: ${page.path}`);
  ok(html.includes('name="twitter:image:alt"'), `twitter:image:alt: ${page.path}`);
  const webPageNode = webPageNodeOf(schema['@graph']);
  eq(webPageNode.image.length, SHOWCASE_IMAGES.length, `webpage images: ${page.path}`);
  ok(webPageNode.primaryImageOfPage.url.startsWith('https://sigochat.com/assets/'), `primaryImageOfPage: ${page.path}`);
  if (page.type === 'post') {
    const article = schema['@graph'].find((node) => node['@type'] === 'BlogPosting');
    eq(article.image.length, SHOWCASE_IMAGES.length, `article images: ${page.path}`);
  }
  ok(html.includes('https://apps.apple.com/app/sigo-video-call/id6845802520'), `App Store link: ${page.path}`);
  ok(html.includes('class="store-status"'), `store status note: ${page.path}`);
  ok(html.includes('https://play.google.com/store/apps/details?id=com.sigo.litxtech'), `Play link: ${page.path}`);
  ok(html.includes(`href="${worldHubByLang.get(page.lang.code)}"`), `footer world clock link: ${page.path}`);
  if (page.type === 'home') {
    ok(html.includes('id="coins"'), `homepage coins section: ${page.path}`);
    eq((html.match(/class="coin-card/g) || []).length, 6, `homepage coin cards: ${page.path}`);
    ok(html.includes('$1.99 <small>USD</small>'), `homepage mini price: ${page.path}`);
    ok(html.includes('14,000'), `homepage VIP coins: ${page.path}`);
    ok(html.includes('class="coin-note"'), `homepage coin note: ${page.path}`);
    ok(html.includes(`href="${refundPolicyPathFor(page.lang.code)}"`), `homepage refund policy link: ${page.path}`);
    ok(html.includes(`href="/${page.lang.code}/${page.lang.slugs.download}/"`), `homepage download CTA: ${page.path}`);
  }
}

// ------------------------------------------------------------ link graph
// Search Console reports "Crawled – currently not indexed" for sitemap URLs that
// no rendered page links to: the crawler finds them in the XML, sees an island,
// and stops trusting them. Every indexable URL must therefore be reachable from
// another page, and thin pages must have more than the single link that got them
// discovered in the first place.
const orphans = pages.filter((p) => !inbound.has(p.path));
eq(
  orphans.length,
  0,
  `every sitemap URL has an internal link (orphans: ${orphans.slice(0, 6).map((p) => `${p.type} ${p.path}`).join(', ')})`,
);
const singleLinkPosts = pages.filter((p) => p.type === 'post' && (inbound.get(p.path) || 0) < 2);
eq(
  singleLinkPosts.length,
  0,
  `blog posts have at least two inbound links (${singleLinkPosts.slice(0, 6).map((p) => p.path).join(', ')})`,
);
const singleLinkApply = pages.filter((p) => p.type === 'apply' && (inbound.get(p.path) || 0) < 2);
eq(singleLinkApply.length, 0, 'apply pages have at least two inbound links');
const singleLinkPartner = pages.filter((p) => p.type === 'partner' && (inbound.get(p.path) || 0) < 2);
eq(
  singleLinkPartner.length,
  0,
  `partner pages have at least two inbound links (${singleLinkPartner.slice(0, 6).map((p) => p.path).join(', ')})`,
);


// ------------------------------------------------------- agency location cluster
// A location page only earns rankings when it behaves like part of a cluster: it
// nests under the locale's agency hub, the hub links back to every place, and each
// page reaches the application form and the written program rules.
const AGENCY_CLUSTER_LANGUAGES = ['tr', 'en', 'es', 'ar', 'pt', 'fr', 'de', 'ru'];
const agencyHubPaths = new Map();
for (const code of AGENCY_CLUSTER_LANGUAGES) {
  const hub = byPath.get(agencyHubPath(code));
  ok(hub, `agency hub page exists: ${code}`);
  agencyHubPaths.set(code, hub && hub.path);
  const grid = agencyHubGrid(code) || [];
  const children = agencyLocals.filter((p) => p.lang.code === code);
  eq(
    grid.reduce((total, group) => total + group.items.length, 0),
    children.length,
    `agency hub grid lists every ${code} place`,
  );
  ok(grid.every((group) => group.h && group.items.length), `agency grid groups are complete: ${code}`);
  for (const group of grid) {
    for (const item of group.items) ok(byPath.get(item.href), `agency grid link resolves: ${item.href}`);
  }
  ok(agencyHubGridNote(code), `agency hub grid carries a disclaimer: ${code}`);
  const hubHtml = renderPage(hub).html;
  ok(hubHtml.includes('id="agency-locations"'), `agency hub renders its grid: ${code}`);
  ok(
    children.every((child) => hubHtml.includes(`href="${child.path}"`)),
    `agency hub html links every ${code} place`,
  );
}
for (const page of agencyLocals) {
  const place = page.data.place;
  const hub = agencyHubPaths.get(page.lang.code);
  const applyHref = applyPathFor(page.lang.code, 'agency');
  ok(page.path.startsWith(hub), `agency page nests under its hub: ${page.path}`);
  eq(page.data.hubPath, hub, `agency hub path matches: ${page.path}`);
  ok((inbound.get(page.path) || 0) >= 2, `agency place page has two inbound links: ${page.path}`);
  const links = page.data.links;
  ok(links.some((l) => l.href === hub), `agency page links back to the hub: ${page.path}`);
  ok(links.some((l) => l.href === applyHref), `agency page links to the application form: ${page.path}`);
  ok(links.some((l) => l.href === '/legal/agency'), `agency page links to the program rules: ${page.path}`);
  ok(
    links.some((l) => l.href.endsWith(`/${place.slug}/`) && !l.href.startsWith(hub)),
    `agency page links to the matching chat page: ${page.path}`,
  );
  ok(
    links.every((l) => byPath.has(l.href) || l.href === '/legal/agency'),
    `agency links all resolve: ${page.path}`,
  );
  eq(page.data.applyCta.href, applyHref, `agency CTA targets the agency program: ${page.path}`);
  ok(page.data.steps.length === 4, `agency page has four steps: ${page.path}`);
  ok(page.data.faqs.length >= 4, `agency page has FAQs: ${page.path}`);
  eq(
    new Set(page.data.faqs.map((f) => f.q)).size,
    page.data.faqs.length,
    `agency page FAQs are unique: ${page.path}`,
  );
  eq(
    new Set(page.data.sections.map((s) => s.h)).size,
    page.data.sections.length,
    `agency page sections are unique: ${page.path}`,
  );
  ok(page.data.sections.length >= 4, `agency page has prose sections: ${page.path}`);
  ok(page.data.quickFacts.length >= 3, `agency page has quick facts: ${page.path}`);
  ok(page.data.checklist.length >= 5, `agency page has a checklist: ${page.path}`);
  ok(page.data.chips && page.data.chips.items.length >= 1, `agency page lists real places: ${page.path}`);
  ok(
    page.data.notice && page.data.notice.p.includes(place.name),
    `agency compliance band names the place: ${page.path}`,
  );
  const prose = [
    page.title,
    page.description,
    page.h1,
    page.data.intro,
    ...page.data.sections.flatMap((s) => [s.h, s.p]),
    ...page.data.faqs.flatMap((f) => [f.q, f.a]),
    ...page.data.steps.map((s) => `${s.h} ${s.p}`),
    ...page.data.checklist,
    ...page.data.quickFacts,
    page.data.stepsTitle,
    page.data.checklistTitle,
    page.data.applyCta.title,
    page.data.applyCta.body,
    page.data.notice.p,
  ].join(' ');
  ok(!/\{[a-z]+\}/i.test(prose), `agency copy has no unfilled placeholder: ${page.path}`);
  // Honesty guards from the program brief: no invented agencies, no cash promise,
  // and no coin balance presented as income.
  ok(!/[₺$€₽]|\bUSD\b|\bTRY\b/.test(prose), `agency copy promises no money amount: ${page.path}`);
  ok(
    !/\b\d+ (agencies|agency|creators|users|members)\b/i.test(prose) && !/\b\d+% (commission|gelir)/i.test(prose),
    `agency copy invents no figures: ${page.path}`,
  );
  ok(/18/.test(prose), `agency copy states the adult rule: ${page.path}`);
  // The phrases the program is actually searched with must survive the seeded
  // variation instead of disappearing from half of the cluster.
  if (page.lang.code === 'tr') {
    const lower = prose.toLocaleLowerCase('tr');
    ok(lower.includes('görüntülü ajans'), `agency page carries "görüntülü ajans": ${page.path}`);
    ok(lower.includes('ajans para'), `agency page carries "ajans para": ${page.path}`);
    ok(lower.includes('ajans başvuru'), `agency page carries "ajans başvurusu": ${page.path}`);
    ok(prose.includes(page.data.place.name), `agency page names its province: ${page.path}`);
  }
  const negative = {
    tr: /garanti|vaat edilmez/,
    en: /not guaranteed|never a right|no fixed payout|must never be presented/i,
    es: /no es un derecho|nunca debe presentarse|pagos fijos/i,
    ar: /ليس حقاً|لا يجوز عرض الرصيد|مبالغ ثابتة/i,
    pt: /não é um direito|nunca deve ser apresentado|pagamento fixo/i,
    fr: /n'est jamais un droit|ne doit jamais être présenté|paiement fixe/i,
    de: /besteht nicht|nicht als Einnahme|Auszahlungszusage/i,
    ru: /не является автоматическим|нельзя подавать|фиксированное обещание/i,
  }[page.lang.code];
  ok(negative.test(prose), `agency copy denies an income promise: ${page.path}`);
}
// --- Agency support contact + cross-cluster authority -----------------------
// Two promises the agency funnel must keep:
//   1. every agency surface offers one visible, localised e-mail action that
//      opens a pre-filled draft at the address already published site-wide, and
//   2. the province/country cluster is reachable from the site's strongest pages
//      (city and country pages) with an anchor naming the same place, so the
//      cluster does not live only inside the sitemap.
{
  ok(SUPPORT_EMAIL === SITE.email, 'agency support address matches the published site address');
  for (const language of LANGUAGES) {
    const ui = AGENCY_CONTACT_UI[language.code];
    ok(Boolean(ui), `agency contact copy exists: ${language.code}`);
    if (!ui) continue;
    for (const field of ['h', 'p', 'btn', 'subject', 'body']) {
      ok(typeof ui[field] === 'string' && ui[field].trim().length > 3, `agency contact ${field}: ${language.code}`);
    }
    const joined = [ui.h, ui.p, ui.btn, ui.subject, ui.body].join(' ');
    ok(!joined.includes('{') && !joined.includes('}'), `agency contact copy has no placeholder: ${language.code}`);
    ok(ui.subject !== AGENCY_CONTACT_UI.en.subject || language.code === 'en', `agency subject is localised: ${language.code}`);
    if (language.code !== 'tr') {
      ok(!/[şğıİ]/.test(joined), `no Turkish letters in the ${language.code} contact copy`);
    }
    if (['ja', 'ko', 'zh', 'th', 'hi', 'ar', 'fa', 'ru'].includes(language.code)) {
      ok(!/^[A-Za-z0-9 .,'"()%:!?\u2014;-]+$/.test(ui.h), `contact heading uses the local script: ${language.code}`);
    }
  }

  const surfaces = [];
  const hubs = [];
  const applications = [];
  for (const page of pages) {
    if (page.type === 'agencyLocal') surfaces.push(page);
    else if (page.type === 'landing' && page.data.topic === 'agency') { hubs.push(page); surfaces.push(page); }
    else if (page.type === 'apply' && page.program === 'agency') { applications.push(page); surfaces.push(page); }
  }
  ok(hubs.length === LANGUAGES.length, `agency hub page exists in every locale (${hubs.length})`);
  ok(applications.length >= 2, `agency application page is published (${applications.length})`);
  ok(new Set(surfaces.map((page) => page.path)).size === surfaces.length, 'agency contact surfaces are unique');

  for (const page of surfaces) {
    const { html } = renderPage(page);
    ok(html.includes('id="agency-contact"'), `agency contact band rendered: ${page.path}`);
    const prefix = 'href="mailto:' + SITE.email + '?subject=';
    const at = html.indexOf(prefix);
    ok(at >= 0, `agency contact mailto draft: ${page.path}`);
    if (at < 0) continue;
    const subjectRaw = html.slice(at + prefix.length).split('&body=')[0].split('"')[0];
    const subject = decodeURIComponent(subjectRaw);
    const ui = AGENCY_CONTACT_UI[page.lang.code] || AGENCY_CONTACT_UI.en;
    ok(subject.startsWith(ui.subject), `agency subject line is localised: ${page.path}`);
    ok(!subject.includes('{') && !subject.includes('}'), `agency subject line is complete: ${page.path}`);
    if (page.type === 'agencyLocal') {
      // The address lives inside an HTML attribute, so the place name arrives here
      // entity-escaped; the browser decodes it before the mail client sees it.
      ok(subject.includes(escapeHtml(page.data.name)), `agency subject names the place: ${page.path}`);
    }
    const button = html.indexOf('class="btn btn--primary" href="mailto:');
    ok(button >= 0, `agency contact renders as a button: ${page.path}`);
    ok(html.includes('href="mailto:' + SITE.email + '">'), `agency contact repeats the plain address: ${page.path}`);
    ok(html.includes('href="' + SITE.support + '"'), `agency contact links the support page: ${page.path}`);
  }

  // Cross-cluster authority: city and country pages hand the agency cluster a
  // geo-matched anchor. Every link target must resolve to a real page.
  const fromCity = new Set();
  const fromCountry = new Set();
  let cityPages = 0;
  let countryPages = 0;
  for (const page of pages) {
    if (page.type === 'city') {
      const target = agencyLinkForCity(page.data);
      if (!target) continue;
      cityPages += 1;
      fromCity.add(target);
      const { html } = renderPage(page);
      ok(html.includes('href="' + target + '"'), `city page links to its agency page: ${page.path}`);
      const anchor = html.slice(html.indexOf('href="' + target + '"'), html.indexOf('</a>', html.indexOf('href="' + target + '"')));
      ok(anchor.includes(AGENCY_LABELS[page.lang.code] || AGENCY_LABELS.en), `city agency anchor is localised: ${page.path}`);
      ok(Boolean(resolvePath(target)), `city agency link resolves: ${target}`);
    } else if (page.type === 'country') {
      const target = agencyLinkForCountry(page.data);
      if (!target) continue;
      countryPages += 1;
      fromCountry.add(target);
      const { html } = renderPage(page);
      ok(html.includes('href="' + target + '"'), `country page links to its agency page: ${page.path}`);
      ok(Boolean(resolvePath(target)), `country agency link resolves: ${target}`);
    }
  }
  ok(countryPages > 0, `country pages link into the agency cluster (${countryPages})`);
  const provinces = surfaces.filter((page) => page.type === 'agencyLocal' && page.data.place.kind === 'province');
  ok(provinces.length === 81, `turkish province agency pages exist (${provinces.length})`);
  for (const page of provinces) {
    ok(fromCity.has(page.path), `province page is reachable from its own city page: ${page.path}`);
  }
  const countryPlaces = surfaces.filter((page) => page.type === 'agencyLocal' && page.data.place.kind === 'country');
  ok(countryPlaces.length > 0, `country agency pages exist (${countryPlaces.length})`);
  for (const page of countryPlaces) {
    ok(fromCountry.has(page.path), `country agency page is reachable from its country page: ${page.path}`);
  }

  // The hand-written policy document must not be a dead end either.
  const agencyPolicy = readFileSync(new URL('../../public/legal/agency.html', import.meta.url), 'utf8');
  ok(agencyPolicy.includes('mailto:' + SITE.email + '?subject='), 'agency policy page offers a prefilled mail draft');
}

// Pruned layers answer with a permanent redirect to a live page, never a 404.
const retiredApplyPaths = ['/fr/candidature/agency/', '/de/bewerbung/creator/', '/ja/apply/agency/', '/ar/apply/creator-agency/'];
for (const path of retiredApplyPaths) {
  eq(resolvePath(path), null, `retired apply page is not indexable: ${path}`);
  ok(legacyRedirectTarget(path), `retired apply page redirects: ${path}`);
  ok(resolvePath(legacyRedirectTarget(path)), `retired apply redirect is live: ${path}`);
}
const prunedIdentityPaths = ['/tr/kadinlarla-sohbet/turkiye/mersin/', '/en/chat-with-men/united-states/miami/'];
for (const path of prunedIdentityPaths) {
  eq(resolvePath(path), null, `pruned identity city page is not indexable: ${path}`);
  const target = legacyRedirectTarget(path);
  ok(target, `pruned identity city page redirects: ${path}`);
  ok(resolvePath(target), `pruned identity redirect is live: ${path} -> ${target}`);
}

// Priority women, Africa and editorial pages are linked from the homepage,
// world clock pages and local geo pages.
ok(rendered.get('/en/').includes('href="/en/africa-women-private-chat/"'), 'homepage links Africa editorial page');
ok(rendered.get('/en/world-clock/').includes('href="/en/africa-women-private-chat/"'), 'world hub links Africa editorial page');
ok(rendered.get('/tr/turkiye/istanbul/').includes('href="/tr/turkiye-kadinlar-kazanc/"'), 'city page links women earning page');
ok(rendered.get('/fr/').includes('href="/fr/afrique-femmes-chat-prive/"'), 'French homepage links Africa editorial page');

// Venezuela women earning cluster: four handcrafted Spanish detail pages with
// bank-transfer/crypto (USDT or USDC) payout copy, an interactive server-rendered
// simulator, WhatsApp share, numbered steps and safety hub; every Venezuelan
// city safety page links to its own city earning page.
const veEarnDetailPages = [
  '/es/ganar-dinero-desde-casa-venezuela-mujeres/',
  '/es/trabajar-desde-casa-venezuela-mujeres/',
  '/es/videollamadas-pagadas-venezuela-mujeres/',
  '/es/retiro-ganancias-venezuela-mujeres/',
];
for (const path of veEarnDetailPages) {
  const html = rendered.get(path);
  ok(html, `Venezuela earning page rendered: ${path}`);
  ok(html.includes('transferencia bancaria o cripto (USDT o USDC)'), `Venezuela payout methods: ${path}`);
  ok(html.includes('data-share="whatsapp"'), `Venezuela WhatsApp share: ${path}`);
  ok(/no hay ingresos garantizados|no están garantizados|sin ingresos garantizados/i.test(html), `Venezuela no income guarantee: ${path}`);
  ok(html.includes('18+') || html.includes('mayores de 18'), `Venezuela adults-only note: ${path}`);
}
const veHubEarn = rendered.get('/es/ganar-dinero-desde-casa-venezuela-mujeres/');
ok(veHubEarn.includes('data-earn-calc'), 'Venezuela hub renders earnings calculator');
ok(veHubEarn.includes('data-calc-creator>$199.52</strong>'), 'Venezuela calculator server-renders starter example');
ok(veHubEarn.includes('class="steps guide-steps"'), 'Venezuela hub renders steps');
ok(veHubEarn.includes('href="/es/retiro-ganancias-venezuela-mujeres/"'), 'Venezuela hub links withdrawal guide');
ok(rendered.get('/es/trabajar-desde-casa-venezuela-mujeres/').includes('data-earn-calc'), 'Venezuela work guide renders calculator');
ok(rendered.get('/es/').includes('href="/es/ganar-dinero-desde-casa-venezuela-mujeres/"'), 'Spanish homepage links Venezuela earning hub');
const veSafetyHub = rendered.get('/es/venezuela-mujeres/');
ok(veSafetyHub.includes('data-earn-calc'), 'Venezuela women hub renders calculator');
ok(veSafetyHub.includes('data-share="whatsapp"'), 'Venezuela women hub renders WhatsApp share');
ok(veSafetyHub.includes('href="/es/ganar-dinero-desde-casa-venezuela-mujeres/"'), 'Venezuela women hub links earning hub');
const veCityPairs = [
  ['caracas-mujeres', 'caracas'],
  ['maracaibo-mujeres', 'maracaibo'],
  ['valencia-venezuela-mujeres', 'valencia'],
  ['barquisimeto-mujeres', 'barquisimeto'],
  ['maracay-mujeres', 'maracay'],
  ['ciudad-guayana-mujeres', 'ciudad-guayana'],
  ['san-cristobal-mujeres', 'san-cristobal'],
  ['maturin-mujeres', 'maturin'],
  ['puerto-la-cruz-mujeres', 'puerto-la-cruz'],
  ['barinas-mujeres', 'barinas'],
];
for (const [safetySlug, earnKey] of veCityPairs) {
  const html = rendered.get(`/es/${safetySlug}/`);
  ok(html, `Venezuela city safety page rendered: ${safetySlug}`);
  ok(html.includes('Ganar desde casa en '), `Venezuela city safety page has earning section: ${safetySlug}`);
  ok(
    html.includes(`href="/es/venezuela-${earnKey}-mujeres-ganancias/"`),
    `Venezuela city safety page links city earning page: ${safetySlug}`,
  );
  const earnHtml = rendered.get(`/es/venezuela-${earnKey}-mujeres-ganancias/`);
  ok(earnHtml && earnHtml.includes('data-earn-calc'), `Venezuela city earning page renders calculator: ${earnKey}`);
  ok(earnHtml && earnHtml.includes('data-share="whatsapp"'), `Venezuela city earning page renders share: ${earnKey}`);
  ok(earnHtml && earnHtml.includes('transferencia bancaria o cripto (USDT o USDC)'), `Venezuela city earning payout copy: ${earnKey}`);
  ok(earnHtml && earnHtml.includes(`href="/es/${safetySlug}/"`), `Venezuela city earning page links safety page: ${earnKey}`);
}

// New language-practice, hobby and alternative landing pages render with
// contextual internal links to their hub pages and sibling guides.
ok(rendered.get('/en/practice-spanish-speaking/').includes('href="/en/language-exchange-chat/"'), 'Spanish practice page links language exchange');
ok(rendered.get('/en/practice-japanese-speaking/').includes('Practise Korean'), 'language practice pages link sibling languages');
ok(rendered.get('/en/football-fans-chat/').includes('href="/en/safety-center/"'), 'football hobby page links safety centre');
ok(rendered.get('/en/tandem-alternative/').includes('not affiliated with Tandem'), 'Tandem alternative states non-affiliation');
ok(rendered.get('/en/chatib-alternative/').includes('not affiliated with Chatib'), 'Chatib alternative states non-affiliation');
ok(rendered.get('/en/sigo-vip/').includes('24 hours before the end of the period'), 'English VIP page states the renewal window');
ok(rendered.get('/tr/sigo-vip/').includes('24 saat önce'), 'Turkish VIP page uses localized renewal terms');
ok(rendered.get('/ja/sigo-vip/').includes('SIGO VIP'), 'Japanese VIP page renders');
ok(rendered.get('/es/sigo-vip-vs-coins/') === undefined, 'English-only VIP deep dive is not routed under es');
ok(rendered.get('/en/sigo-vip-vs-coins/').includes('never a guaranteed ranking'), 'VIP vs coins keeps the ranking caveat');
ok(rendered.get('/en/sigo-vip-cancel-refund/').includes('Restore purchases'), 'VIP cancel page explains restoring purchases');
ok(rendered.get('/en/is-sigo-vip-worth-it/').includes('no cash value'), 'VIP worth-it page states no cash value');
ok(rendered.get('/en/tinder-alternative/').includes('not affiliated with'), 'Tinder alternative states non-affiliation');
ok(rendered.get('/en/bumble-alternative/').includes('not affiliated with'), 'Bumble alternative states non-affiliation');
ok(rendered.get('/en/sigo-for-long-distance-relationships/').includes('long-distance'), 'Long-distance relationship page renders');
ok(rendered.get('/en/sigo-for-couples/').includes('couples'), 'Couples page renders');
ok(rendered.get('/en/whatsapp-alternative/').includes('not affiliated with WhatsApp'), 'WhatsApp alternative states non-affiliation');
ok(rendered.get('/en/instagram-alternative/').includes('not affiliated with Instagram'), 'Instagram alternative states non-affiliation');
ok(rendered.get('/en/sigo-privacy-controls/').includes('Block and report'), 'Privacy controls page renders');
ok(rendered.get('/en/sigo-refund-policy/').includes("store's refund policy"), 'Refund policy page renders');
ok(rendered.get('/en/sigo-age-verification/').includes('18 and over'), 'Age verification page renders');
ok(rendered.get('/en/').includes('href="/en/practice-english-speaking/"'), 'homepage links new language practice page');
ok(rendered.get('/en/online-chat/').includes('href="/en/practice-english-speaking/"'), 'online chat page links new language practice page');

// Gay and lesbian friends-worldwide editorial guides render with quick facts,
// four prose blocks, FAQs and contextual links to identity hubs, the sibling
// guide and safety pages; the identity hubs link back to their guide.
const enGayGuide = rendered.get('/en/gay-friends-worldwide-chat/');
ok(enGayGuide.includes('class="hero-note guide-facts"'), 'gay worldwide guide has quick facts');
ok((enGayGuide.match(/class="prose-block"/g) || []).length === 4, 'gay worldwide guide has four prose blocks');
ok(enGayGuide.includes('href="/en/gay-chat/"'), 'gay worldwide guide links gay hub');
ok(enGayGuide.includes('href="/en/lesbian-friends-worldwide-chat/"'), 'gay worldwide guide links lesbian sibling guide');
ok(enGayGuide.includes('href="/legal/privacy"'), 'gay worldwide guide links privacy policy');
ok((enGayGuide.match(/<details/g) || []).length >= 5, 'gay worldwide guide renders FAQs');
ok(rendered.get('/en/lesbian-friends-worldwide-chat/').includes('href="/en/lesbian-chat/"'), 'lesbian worldwide guide links lesbian hub');
ok(rendered.get('/en/gay-chat/').includes('href="/en/gay-friends-worldwide-chat/"'), 'gay hub links worldwide guide');
ok(rendered.get('/tr/lezbiyen-sohbet/').includes('href="/tr/lezbiyen-arkadas-bul/"'), 'Turkish lesbian hub links worldwide guide');

// Country-specific gay/lesbian editorial guides: each page carries its own
// angle, local language copy, quick facts, prose, FAQ, a checklist or steps
// and reciprocal links to the matching identity hub/country pages.
for (const item of IDENTITY_COUNTRY_LANDINGS) {
  const html = rendered.get(`/${item.language}/${item.slug}/`);
  ok(html, `country guide rendered: ${item.key}`);
  ok(html.includes('class="hero-note guide-facts"'), `country guide facts: ${item.key}`);
  ok(html.includes('class="wrap prose"'), `country guide prose wrap: ${item.key}`);
  ok((html.match(/class="prose-block"/g) || []).length >= 4, `country guide prose blocks: ${item.key}`);
  ok((html.match(/<details/g) || []).length >= 4, `country guide FAQs: ${item.key}`);
  ok(html.includes('href="/legal/privacy"') && html.includes('href="/legal/child-safety"'), `country guide safety links: ${item.key}`);
  if (item.checklist) ok(html.includes('class="check-list guide-checklist"'), `country guide checklist: ${item.key}`);
  if (item.steps) ok(html.includes('class="steps guide-steps"'), `country guide steps: ${item.key}`);
}
const esSpainGuide = rendered.get('/es/chat-gay-lesbico-espana/');
ok(esSpainGuide.includes('href="/es/chat-gay/espana/"'), 'Spain guide links gay identity country page');
ok(esSpainGuide.includes('href="/es/chat-lesbico/espana/"'), 'Spain guide links lesbian identity country page');
ok(esSpainGuide.includes('href="/es/chat-gay/"'), 'Spain guide links gay hub');
ok(esSpainGuide.includes('class="steps guide-steps"'), 'Spain guide renders steps');
ok(rendered.get('/es/chat-gay/espana/').includes('href="/es/chat-gay-lesbico-espana/"'), 'Spain gay country page links country guide');
ok(rendered.get('/es/chat-lesbico/mexico/').includes('href="/es/amistad-gay-lesbica-mexico/"'), 'Mexico lesbian city/country page links country guide');
ok(rendered.get('/es/chat-gay/').includes('href="/es/amistad-gay-lesbica-mexico/"'), 'Spanish gay hub links country guides');
ok(rendered.get('/en/gay-lesbian-chat-usa/').includes('class="check-list guide-checklist"'), 'USA guide renders checklist');
ok((rendered.get('/en/gay-lesbian-chat-usa/').match(/class="prose-block"/g) || []).length === 5, 'USA guide has five prose blocks');
ok(rendered.get('/es/chat-gay-lesbico-argentina/').includes('href="/es/chat-gay/argentina/"'), 'Argentina guide links gay identity country page');
ok(rendered.get('/es/chat-gay-lesbico-colombia/').includes('class="check-list guide-checklist"'), 'Colombia guide renders checklist');
ok(rendered.get('/fr/rencontres-gay-lesbiennes-belgique/').includes('href="/fr/chat-gay/belgique/"'), 'Belgium guide links gay identity country page');
ok(rendered.get('/de/gay-lesben-chat-schweiz/').includes('href="/de/gay-chat/schweiz/"'), 'Switzerland guide links gay identity country page');
ok(rendered.get('/de/gay-lesben-chat-oesterreich/').includes('class="steps guide-steps"'), 'Austria guide renders steps');
ok(rendered.get('/en/gay-lesbian-chat-netherlands/').includes('href="/en/gay-chat/netherlands/"'), 'Netherlands guide links gay identity country page');
ok(rendered.get('/en/gay-lesbian-chat-ireland/').includes('class="steps guide-steps"'), 'Ireland guide renders steps');
ok(rendered.get('/en/gay-lesbian-chat-new-zealand/').includes('class="check-list guide-checklist"'), 'New Zealand guide renders checklist');
ok(rendered.get('/es/chat-gay/').includes('href="/es/chat-gay-lesbico-argentina/"'), 'Spanish gay hub links new Argentina guide');
ok(rendered.get('/en/gay-friends-worldwide-chat/').includes('href="/en/gay-lesbian-chat-netherlands/"'), 'worldwide guide links country guides in same language');
ok(rendered.get('/en/gay-friends-worldwide-chat/').includes('href="/en/gay-lesbian-chat-new-zealand/"'), 'worldwide guide links New Zealand guide');

// Cancellation & refund policy pages render in all 17 languages with quick
// facts, a summary checklist, sixteen prose sections, four numbered steps,
// the EU/UK notice, contact panel and FAQs.
for (const lang of LANGUAGES) {
  const path = refundPolicyPathFor(lang.code);
  const html = rendered.get(path);
  ok(html, `refund policy rendered: ${path}`);
  ok(html.includes('class="hero-note guide-facts"'), `policy quick facts: ${path}`);
  ok(html.includes('class="check-list guide-checklist"'), `policy summary checklist: ${path}`);
  ok(html.includes('class="wrap prose"'), `policy prose body: ${path}`);
  eq((html.match(/class="prose-block"/g) || []).length, 16, `policy section count: ${path}`);
  ok(html.includes('class="steps guide-steps"'), `policy steps markup: ${path}`);
  eq((html.match(/class="step"/g) || []).length, 4, `policy step count: ${path}`);
  ok(html.includes('class="notice"'), `policy store notice: ${path}`);
  ok(html.includes('href="mailto:support@litxtech.com"'), `policy contact email: ${path}`);
  ok(html.includes('href="/en/cancellation-refund-policy/"') || lang.code === 'en', `policy links English cluster: ${path}`);
  const coinLanding = LANDINGS.find((item) => item.language === lang.code && item.topic === 'coins');
  ok(coinLanding && html.includes(`href="/${coinLanding.language}/${coinLanding.slug}/"`), `policy links coin page: ${path}`);
  eq(REFUND_POLICY_COPY[lang.code].sections.length, 16, `policy copy sections: ${lang.code}`);
  eq(REFUND_POLICY_COPY[lang.code].faqs.length, 10, `policy copy faqs: ${lang.code}`);
}

// Help / how-to / safety / wiki guide pages render structured guide blocks.
const HELP_TOPICS_TEST = ['howToUseSigo', 'howToCallSigo', 'howToTranslateSigo', 'howToBuyCoins', 'safetyCenter', 'sigoWiki'];
const helpLandings = LANDINGS.filter((page) => HELP_TOPICS_TEST.includes(page.topic));
eq(helpLandings.length, 102, 'one hundred two help/how-to guide pages');
for (const item of helpLandings) {
  const html = rendered.get(`/${item.language}/${item.slug}/`);
  ok(html, `help guide rendered: ${item.language}/${item.slug}`);
  ok(html.includes('class="hero-note guide-facts"'), `help quick facts: ${item.key}`);
  if (item.steps) {
    ok(html.includes('class="steps guide-steps"'), `help steps markup: ${item.key}`);
    eq((html.match(/class="step"/g) || []).length, item.steps.length, `help step count: ${item.key}`);
  }
  if (item.facts) {
    ok(html.includes('guide-facts-grid'), `wiki facts grid: ${item.key}`);
    eq((html.match(/guide-facts-grid/g) || []).length >= 1, true, `wiki facts present: ${item.key}`);
  }
  if (item.checklist) {
    ok(html.includes('class="guide-panel"'), `safety checklist panel: ${item.key}`);
    ok(html.includes('class="check-list guide-checklist"'), `safety checklist list: ${item.key}`);
    eq((html.match(/<li>/g) || []).length >= item.checklist.length, true, `safety checklist items: ${item.key}`);
  }
}

// ---------------------------------------------------------------- sitemaps
eq(SITEMAP_FILES.length, 13, 'thirteen child sitemaps');
ok(SITEMAP_FILES.some((file) => file.name === 'agency-local.xml'), 'agency location sitemap exists');
ok(SITEMAP_FILES.some((file) => file.name === 'identities.xml'), 'identities sitemap exists');
ok(SITEMAP_FILES.some((file) => file.name === 'country-topics.xml'), 'country topics sitemap exists');
ok(SITEMAP_FILES.some((file) => file.name === 'world-time.xml'), 'world time sitemap exists');
ok(SITEMAP_FILES.some((file) => file.name === 'global-partners.xml'), 'global partners sitemap exists');
const indexXml = buildSitemapIndex();
ok(indexXml.includes('<sitemapindex'), 'sitemap index root');
// announcements.xml is feed-driven: the Worker omits it while no published
// announcement exists (locally the feed is empty, live it is not). Every other
// child sitemap must always be referenced by the index.
const listedFiles = SITEMAP_FILES.filter((file) => !file.listed || file.listed());
const hiddenFiles = SITEMAP_FILES.filter((file) => file.listed && !file.listed());
for (const file of listedFiles) {
  ok(indexXml.includes(`https://sigochat.com/sitemaps/${file.name}`), `index references ${file.name}`);
}
for (const file of hiddenFiles) {
  ok(!indexXml.includes(`https://sigochat.com/sitemaps/${file.name}`), `empty feed sitemap is omitted: ${file.name}`);
}
const listedPaths = new Set(listedFiles.flatMap((file) => file.pages().map((item) => item.path)));
let sitemapUrlCount = 0;
for (const file of listedFiles) {
  const xml = sitemapXml(file.name);
  ok(xml && xml.startsWith('<?xml'), `XML declaration: ${file.name}`);
  ok(xml.includes('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'), `urlset namespace: ${file.name}`);
  ok(xml.includes('xmlns:xhtml="http://www.w3.org/1999/xhtml"'), `xhtml namespace: ${file.name}`);
  ok(xml.includes('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'), `image namespace: ${file.name}`);
  ok(!/&(?!amp;|lt;|gt;|quot;|apos;)/.test(xml), `XML escaping: ${file.name}`);
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  ok(locs.length > 0, `sitemap has URLs: ${file.name}`);
  eq(new Set(locs).size, locs.length, `sitemap URLs unique: ${file.name}`);
  for (const loc of locs) ok(loc.startsWith('https://sigochat.com/'), `sitemap origin: ${loc}`);
  const imageLocs = [...xml.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map((match) => match[1]);
  ok(imageLocs.length <= locs.length * SHOWCASE_IMAGES.length, `image entries capped: ${file.name}`);
  if (file.name === 'countries.xml') {
    eq(imageLocs.length, 1, 'countries sitemap carries only the dedicated Türkiye image');
  } else if (file.name === 'global-partners.xml') {
    eq(imageLocs.length, 15, 'partner sitemap carries one banner image per page');
  } else if (file.name === 'cities.xml' || file.name === 'country-topics.xml' || file.name === 'identities.xml' || file.name === 'agency-local.xml') {
    eq(imageLocs.length, 0, `no repeated images: ${file.name}`);
  } else {
    ok(imageLocs.length > 0, `has key images: ${file.name}`);
  }
  for (const imageLoc of imageLocs) ok(imageLoc.startsWith('https://sigochat.com/assets/'), `image loc origin: ${file.name}`);
  sitemapUrlCount += locs.length;
}
for (const image of SHOWCASE_IMAGES) {
  ok(existsSync(new URL(`../../public${image.src}`, import.meta.url)), `showcase asset exists: ${image.src}`);
}

// Dedicated Türkiye visual: only the /tr/turkiye/ country page references it,
// its WebP variants exist, and countries.xml maps the image to that URL.
{
  for (const variant of [{ src: TURKIYE_PAGE_IMAGE.src }, ...TURKIYE_PAGE_IMAGE.srcset]) {
    ok(existsSync(new URL(`../../public${variant.src}`, import.meta.url)), `Türkiye image asset exists: ${variant.src}`);
  }
  const countriesXmlSitemap = sitemapXml('countries.xml');
  const turkeyUrlBlock = countriesXmlSitemap.match(/<url>\s*<loc>https:\/\/sigochat\.com\/tr\/turkiye\/<\/loc>[\s\S]*?<\/url>/)?.[0] || '';
  ok(
    turkeyUrlBlock.includes(`<image:loc>https://sigochat.com${TURKIYE_PAGE_IMAGE.src}</image:loc>`),
    'countries sitemap: Türkiye image loc',
  );
  ok(turkeyUrlBlock.includes('<image:title>Türkiye Görüntülü Sohbet – SigoChat</image:title>'), 'countries sitemap: Türkiye image title');
  ok(
    turkeyUrlBlock.includes('<image:caption>Türkiye&apos;nin dört bir yanından insanlarla SigoChat üzerinden görüntülü sohbet edin.'),
    'countries sitemap: Türkiye image caption',
  );
  ok(
    !countriesXmlSitemap.replace(turkeyUrlBlock, '').includes('turkiye-goruntulu-sohbet-sigochat.webp'),
    'countries sitemap: Türkiye image not repeated on other country URLs',
  );
}

// The Türkiye country page embeds the regional visual responsively with
// Turkish SEO copy under the image, and overrides Open Graph, Twitter and
// structured-data image metadata only for this page.
{
  const trTurkey = rendered.get('/tr/turkiye/');
  ok(trTurkey, 'Türkiye country page rendered');
  ok(trTurkey.includes('<figure class="country-figure">'), 'Türkiye page shows regional figure');
  ok(trTurkey.includes('src="/assets/turkiye-goruntulu-sohbet-sigochat.webp"'), 'Türkiye figure uses main WebP');
  ok(
    trTurkey.includes(
      'srcset="/assets/turkiye-goruntulu-sohbet-sigochat-480.webp 480w, /assets/turkiye-goruntulu-sohbet-sigochat-800.webp 800w, /assets/turkiye-goruntulu-sohbet-sigochat.webp 1254w"',
    ),
    'Türkiye figure responsive srcset',
  );
  ok(trTurkey.includes('sizes="(max-width: 848px) calc(100vw - 48px), 800px"'), 'Türkiye figure sizes');
  ok(trTurkey.includes('alt="Türkiye’den insanlarla SigoChat üzerinden görüntülü sohbet."'), 'Türkiye figure alt text');
  ok(trTurkey.includes('title="Türkiye Görüntülü Sohbet – SigoChat"'), 'Türkiye figure title');
  ok(trTurkey.includes('width="1254" height="706" loading="lazy" decoding="async"'), 'Türkiye figure dimensions and lazy loading');
  const turkeyFigureIndex = trTurkey.indexOf('<figure class="country-figure">');
  const turkeyCaptionIndex = trTurkey.indexOf('<figcaption>', turkeyFigureIndex);
  ok(turkeyFigureIndex > 0 && turkeyCaptionIndex > turkeyFigureIndex, 'Türkiye caption follows the image');
  ok(
    trTurkey.includes('<figcaption>Türkiye&#39;nin dört bir yanından insanlarla SigoChat üzerinden görüntülü sohbet edin.'),
    'Türkiye figure has natural Turkish SEO caption',
  );
  ok(
    trTurkey.includes('<meta property="og:image" content="https://sigochat.com/assets/turkiye-goruntulu-sohbet-sigochat.webp">'),
    'Türkiye og:image',
  );
  ok(trTurkey.includes('<meta property="og:image:type" content="image/webp">'), 'Türkiye og:image:type');
  ok(trTurkey.includes('<meta property="og:image:width" content="1254">'), 'Türkiye og:image:width');
  ok(trTurkey.includes('<meta property="og:image:height" content="706">'), 'Türkiye og:image:height');
  ok(
    trTurkey.includes('<meta property="og:image:alt" content="Türkiye’den insanlarla SigoChat üzerinden görüntülü sohbet.">'),
    'Türkiye og:image:alt',
  );
  ok(
    trTurkey.includes('<meta name="twitter:image" content="https://sigochat.com/assets/turkiye-goruntulu-sohbet-sigochat.webp">'),
    'Türkiye twitter:image',
  );
  ok(
    trTurkey.includes('<meta name="twitter:image:alt" content="Türkiye’den insanlarla SigoChat üzerinden görüntülü sohbet.">'),
    'Türkiye twitter:image:alt',
  );
  const trSchema = JSON.parse(trTurkey.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const trWebPage = trSchema['@graph'].find((node) => node['@type'] === 'WebPage');
  eq(trWebPage.primaryImageOfPage.url, `https://sigochat.com${TURKIYE_PAGE_IMAGE.src}`, 'Türkiye primaryImageOfPage');
  eq(trWebPage.primaryImageOfPage.caption, TURKIYE_PAGE_IMAGE.caption, 'Türkiye primaryImageOfPage caption');
  ok(trWebPage.dateModified.startsWith('2026-12-20'), 'Türkiye page dateModified');
  ok(trTurkey.includes('<link rel="canonical" href="https://sigochat.com/tr/turkiye/">'), 'Türkiye canonical unchanged');

  const otherCountry = renderPage(resolvePath('/es/espana/')).html;
  ok(!otherCountry.includes('<figure class="country-figure">'), 'other country pages have no regional figure');
  ok(
    otherCountry.includes('<meta property="og:image" content="https://sigochat.com/assets/og-sigo.jpg">'),
    'other country pages keep the default og:image',
  );
  ok(!otherCountry.includes('turkiye-goruntulu-sohbet-sigochat'), 'other country pages do not reference the Türkiye image');
  const otherSchema = JSON.parse(otherCountry.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const otherWebPage = otherSchema['@graph'].find((node) => node['@type'] === 'WebPage');
  eq(otherWebPage.primaryImageOfPage.url, `https://sigochat.com${APP_IMAGES[0].src}`, 'other country pages keep default primaryImageOfPage');
}

// ---------------------------------------------------------------- agency application (Ajans Başvuru)
// The hamburger menu and footer link to the agency application page with the
// localized "Ajans Başvuru" anchor, and the page carries rich Turkish/English/
// Spanish content, FAQPage + HowTo + BreadcrumbList schema and a localized form.
{
  const trApply = rendered.get('/tr/basvuru/agency/');
  ok(trApply, 'Turkish agency application page rendered');
  ok(trApply.includes('<title>Sigo Ajans Başvuru — Ajans Programına Katıl</title>'), 'Turkish agency apply title');
  ok(
    trApply.includes('<meta name="description" content="Sigo Ajans Başvuru formunu doldur'),
    'Turkish agency apply meta description',
  );
  ok(trApply.includes('<h1>Sigo Ajans Başvurusu</h1>'), 'Turkish agency apply h1');
  ok(trApply.includes('<a href="/tr/basvuru/agency/">Ajans Başvuru</a>'), 'Turkish header/footer label is Ajans Başvuru');
  ok(!trApply.includes('>Başvuru</a>'), 'generic Başvuru label replaced');
  const trHome = rendered.get('/tr/');
  ok(trHome && trHome.includes('<a href="/tr/basvuru/agency/">Ajans Başvuru</a>'), 'Turkish homepage menu shows Ajans Başvuru');
  ok(trApply.includes('Ajans başvurusu nasıl yapılır?'), 'Turkish agency apply steps section');
  ok(trApply.includes('<h2>Sigo Ajans Programı nedir?</h2>'), 'Turkish agency apply program section');
  ok(trApply.includes('<h2>Ajans başvurusuna kimler katılabilir?</h2>'), 'Turkish agency apply eligibility section');
  ok(trApply.includes('<h2>Komisyon ve ödemeler nasıl işler?</h2>'), 'Turkish agency apply commission section');
  ok(trApply.includes('<h2>Kurallar ve güvenli büyüme</h2>'), 'Turkish agency apply rules section');
  ok(trApply.includes('Sigo Ajans Başvuru Hakkında Sık Sorulan Sorular'), 'Turkish agency apply FAQ heading');
  ok(trApply.includes('<legend>İletişim Bilgileri</legend>'), 'Turkish apply form legend');
  ok(trApply.includes('Ad *<input type="text" name="first_name"'), 'Turkish agency apply asks for first name');
  ok(trApply.includes('Soyad *<input type="text" name="last_name"'), 'Turkish agency apply asks for last name');
  ok(!trApply.includes('name="full_name"'), 'agency apply has no single name field');
  ok(trApply.includes('Ajans Adı *<input type="text" name="agency_title"'), 'Turkish agency apply agency name is free text');
  ok(trApply.includes('WhatsApp *<input type="tel" name="whatsapp" required'), 'Turkish agency apply WhatsApp is required');
  ok(trApply.includes('Telegram *<input type="text" name="telegram" required'), 'Turkish agency apply Telegram is required');
  ok(trApply.includes('E-posta (opsiyonel)<input type="email" name="email"'), 'Turkish agency apply email is optional');
  ok(trApply.includes('<legend>Üç Kısa Soru</legend>'), 'Turkish agency apply short Q&A block');
  ok(trApply.includes('+18 sohbet eder misin?'), 'Turkish agency apply adult chat question');
  ok(
    trApply.includes('<input type="radio" name="qa_adult_chat" value="partial"><span>Kısmen</span>'),
    'Turkish agency apply adult chat offers partial',
  );
  ok(trApply.includes('Günde kaç saat uygulamada vakit ayırırsın?'), 'Turkish agency apply daily hours question');
  ok(trApply.includes('<input type="radio" name="qa_hours_per_day" value="12">'), 'Turkish agency apply 12 hour option');
  ok(
    trApply.includes('Daha önce bir ajansda veya Sigo benzeri uygulamalarda görüntülü sohbet kullandın mı?'),
    'Turkish agency apply previous video chat question',
  );
  ok(trApply.includes('<legend>Fotoğrafların</legend>'), 'Turkish agency apply photo upload block');
  ok(
    trApply.includes('<input type="file" name="photo_selfie" accept="image/jpeg,image/png,image/webp" required>'),
    'Turkish agency apply selfie is required',
  );
  ok(
    trApply.includes('<input type="file" name="photo_full_body" accept="image/jpeg,image/png,image/webp" required>'),
    'Turkish agency apply full body photo is required',
  );
  ok(trApply.includes('name="photo_extra"'), 'Turkish agency apply extra photo is optional');
  ok(trApply.includes('data-msg-photos="Lütfen selfie ve boydan fotoğrafını ekle."'), 'Turkish agency apply photo error hook');
  ok(trApply.includes('data-program="agency"'), 'Turkish agency apply form declares its program');
  ok(trApply.includes('>Başvuruyu Gönder</button>'), 'Turkish apply form submit label');
  ok(trApply.includes('data-msg-required="Lütfen tüm zorunlu alanları doldurun."'), 'Turkish apply form validation message');
  ok(trApply.includes('data-msg-success="Başvurun alındı! Referans numaran: {ref}.'), 'Turkish apply form success message');
  ok(trApply.includes('href="/tr/ajans-programi/"'), 'agency apply links to agency program landing');
  ok(
    trApply.includes('href="/tr/rehberler/ajans-ve-para-kazanma-rehberi-arkadasini-davet-et/"'),
    'agency apply links to Turkish agency guide post',
  );
  const trApplySchema = JSON.parse(trApply.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const trApplyFaq = trApplySchema['@graph'].find((node) => node['@type'] === 'FAQPage');
  ok(trApplyFaq && trApplyFaq.mainEntity.length === 6, 'Turkish agency apply FAQPage with 6 questions');
  eq(trApplyFaq.mainEntity[0].name, 'Sigo ajans başvurusu nasıl yapılır?', 'Turkish agency apply FAQ first question');
  const trApplyHowTo = trApplySchema['@graph'].find((node) => node['@type'] === 'HowTo');
  ok(trApplyHowTo && trApplyHowTo.step.length === 4, 'Turkish agency apply HowTo with 4 steps');
  const trApplyBreadcrumb = trApplySchema['@graph'].find((node) => node['@type'] === 'BreadcrumbList');
  eq(trApplyBreadcrumb.itemListElement[1].name, 'Sigo Ajans Başvurusu', 'agency apply breadcrumb uses program name');
  ok(trApply.includes('<link rel="canonical" href="https://sigochat.com/tr/basvuru/agency/">'), 'agency apply canonical unchanged');
  ok(trApply.includes('<meta property="og:title" content="Sigo Ajans Başvuru — Ajans Programına Katıl">'), 'agency apply og:title');

  const enApply = rendered.get('/en/apply/agency/');
  ok(enApply, 'English agency application page rendered');
  ok(enApply.includes('<title>Sigo Agency Application — Join the Agency Program</title>'), 'English agency apply title');
  ok(enApply.includes('<a href="/en/apply/agency/">Agency Application</a>'), 'English header/footer label is Agency Application');
  ok(enApply.includes('How to apply to the Sigo Agency Program'), 'English agency apply steps section');
  ok(enApply.includes('data-msg-required="Please fill in all required fields."'), 'English apply form messages');
  const enApplySchema = JSON.parse(enApply.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  ok(enApplySchema['@graph'].some((node) => node['@type'] === 'FAQPage'), 'English agency apply FAQPage');

  const esApply = rendered.get('/es/solicitud/agency/');
  ok(esApply, 'Spanish agency application page rendered');
  ok(esApply.includes('<a href="/es/solicitud/agency/">Solicitud de agencia</a>'), 'Spanish label is Solicitud de agencia');
  ok(esApply.includes('<h1>Solicitud de agencia Sigo</h1>'), 'Spanish agency apply h1');
  ok(esApply.includes('<legend>Información de contacto</legend>'), 'Spanish apply form legend');
  const esApplySchema = JSON.parse(esApply.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  ok(esApplySchema['@graph'].some((node) => node['@type'] === 'FAQPage'), 'Spanish agency apply FAQPage');

  // Non-agency apply pages stay lean: no FAQ/HowTo, but the breadcrumb label is
  // no longer the blog label and the form follows the page language.
  const creatorApply = rendered.get('/tr/basvuru/creator/');
  ok(creatorApply, 'Turkish creator application page rendered');
  const creatorSchema = JSON.parse(creatorApply.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  ok(!creatorSchema['@graph'].some((node) => node['@type'] === 'FAQPage'), 'creator apply has no FAQPage');
  ok(!creatorSchema['@graph'].some((node) => node['@type'] === 'HowTo'), 'creator apply has no HowTo');
  const creatorBreadcrumb = creatorSchema['@graph'].find((node) => node['@type'] === 'BreadcrumbList');
  ok(creatorBreadcrumb.itemListElement[1].name !== 'Rehberler', 'apply breadcrumb is not mislabeled as blog');
  ok(creatorApply.includes('<legend>İletişim Bilgileri</legend>'), 'Turkish creator apply form is localized');
  // Creator form kalbi: tek isim alanı, zorunlu e-posta/telefon, soru ve fotoğraf yok.
  ok(creatorApply.includes('Ad Soyad *<input type="text" name="full_name"'), 'creator apply keeps the single name field');
  ok(creatorApply.includes('<input type="email" name="email" required'), 'creator apply still requires email');
  ok(!creatorApply.includes('<fieldset class="apply-qa">'), 'creator apply has no agency Q&A block');
  ok(!creatorApply.includes('name="photo_selfie"'), 'creator apply does not ask for photos');

  const seoScript = readFileSync(new URL('../../public/seo.js', import.meta.url), 'utf8');
  ok(
    seoScript.includes('applyForm.dataset') && seoScript.includes("'msgSuccess'") && seoScript.includes("'msgRequired'"),
    'seo.js uses localized apply form messages',
  );
  ok(seoScript.includes("'/apply/upload'") && seoScript.includes('photo_full_body'), 'seo.js uploads agency photos before submit');
  ok(seoScript.includes("'agency_title'") && seoScript.includes("'qa_adult_chat'"), 'seo.js forwards the new agency fields');
}
ok(existsSync(new URL('../../public/llms.txt', import.meta.url)), 'llms.txt exists');
ok(existsSync(new URL('../../public/site.webmanifest', import.meta.url)), 'site.webmanifest exists');
ok(existsSync(new URL('../../public/world-clock.js', import.meta.url)), 'world-clock.js exists');

// --------------------------------------------------- static pages name one company
// The hand-written static pages (legal documents, contact, refunds) must agree with
// the Worker footer: LITXTECH LTD only, no US LLC, and no individual named or linked.
{
  const publicRoot = new URL('../../public/', import.meta.url);
  const htmlIn = (sub) => {
    const dir = new URL(sub, publicRoot);
    if (!existsSync(dir)) return [];
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      if (entry.isDirectory()) return htmlIn(`${sub}${entry.name}/`);
      return entry.name.endsWith('.html') ? [`${sub}${entry.name}`] : [];
    });
  };
  const staticPages = [...htmlIn(''), ...htmlIn('legal/')].sort();
  ok(staticPages.length >= 30, `static html pages discovered: ${staticPages.length}`);
  // Tooling shells (the embedded app, the redirect and unsubscribe helpers) carry no
  // company identity copy, so the facts are only required on the pages that describe the business.
  const shells = new Set(['app/index.html', 'open/index.html', 'unsubscribe/index.html']);
  const companyPages = staticPages.filter((name) => !shells.has(name));
  ok(companyPages.length >= 29, `company pages discovered: ${companyPages.length}`);
  for (const name of staticPages) {
    const text = readFileSync(new URL(`../../public/${name}`, import.meta.url), 'utf8');
    // The 2027 legal-policy corpus deliberately discloses our Wyoming payout affiliate
    // (LitxTech LLC) as the payment processor inside policy bodies. That is processor
    // disclosure, not company identity: the LLC ban still covers every identity page.
    if (!name.startsWith('legal/')) ok(!text.includes('LLC'), `no LLC entity in ${name}`);
    ok(!/soner/i.test(text), `no individual named in ${name}`);
    ok(!/linkedin\.com\/in\//.test(text), `no personal profile link in ${name}`);
  }
  for (const name of companyPages) {
    const text = readFileSync(new URL(`../../public/${name}`, import.meta.url), 'utf8');
    ok(text.includes('LITXTECH LTD'), `LITXTECH LTD named in ${name}`);
    ok(text.includes('16745093'), `company number in ${name}`);
  }
  const llms = readFileSync(new URL('../../public/llms.txt', import.meta.url), 'utf8');
  ok(!llms.includes('LLC'), 'llms.txt names only LITXTECH LTD');
  ok(!/soner/i.test(llms), 'llms.txt names no individual');
  ok(!/founder|single director/i.test(llms), 'llms.txt describes no people or governance roles');
  ok(llms.includes('## Company (entity facts)'), 'llms.txt has the company entity block');
  ok(llms.includes('https://sigochat.com/en/about/'), 'llms.txt lists the company page');
}
const worldSitemap = sitemapXml('world-time.xml');
ok(worldSitemap && worldSitemap.includes('https://sigochat.com/en/world-clock/'), 'world sitemap has English hub');
ok(worldSitemap && worldSitemap.includes('https://sigochat.com/tr/dunya-saati/'), 'world sitemap has Turkish hub');
ok(worldSitemap && worldSitemap.includes('https://sigochat.com/ar/waqt-al-alam/'), 'world sitemap has Arabic hub');
eq([...worldSitemap.matchAll(/<loc>/g)].length, 17, 'world sitemap has 17 hub URLs');
// Pages outside the sitemaps are only ever the announcement index while the
// local feed is empty; every indexable page of every other family is listed.
const unlistedPages = pages.filter((page) => !listedPaths.has(page.path));
ok(
  unlistedPages.every((page) => page.type === 'announcements' || page.type === 'announcement'),
  `unlisted pages are announcement-only: ${unlistedPages.slice(0, 4).map((page) => page.path).join(', ')}`,
);
// The static legal pages (/legal/*, built by tools/build-legal-pages.mjs) are not
// route pages but are indexable and registered for pages.xml only — count them in.
eq(sitemapUrlCount, pages.length - unlistedPages.length + legalPages().length, 'sitemaps cover every indexable page exactly once');
ok(sitemapXml('missing.xml') === null, 'unknown sitemap returns null');

// ------------------------------------------------------------- company / about
// The company page is the entity source Google's AI answers read, so it must stay
// a real prose page with facts, one per written locale, linked from everywhere.
{
  const built = pages.filter((p) => p.type === 'about');
  eq(built.length, ABOUT_LANGUAGES.length, 'one company page per written locale');
  eq(
    built.map((p) => p.path).sort().join(' '),
    ABOUT_LANGUAGES.map((c) => `/${c}/${ABOUT_SLUGS[c]}/`).sort().join(' '),
    'company page paths',
  );
  eq(aboutRedirectCount(), 38, 'guessed about slugs redirect instead of 404ing');

  // Every locale links to a company page that actually exists, and locales with no
  // written copy fall back to the English one rather than a machine translation.
  for (const code of LANGUAGES.map((l) => l.code)) {
    const target = aboutPathFor(code);
    ok(aboutHasLanguage(code) || target === '/en/about/', `about fallback for ${code}`);
    ok(pages.some((p) => p.path === target), `about target built for ${code}: ${target}`);
  }

  for (const [path, target] of [
    ['/de/ueber-sigo/', '/en/about/'],
    ['/fr/a-propos/', '/en/about/'],
    ['/ja/about/', '/en/about/'],
    ['/pt/sobre/', '/en/about/'],
  ]) {
    eq(aboutRedirectTarget(path), target, `guessed about slug ${path}`);
    eq(legacyRedirectTarget(path), target, `about slug ${path} answers 301`);
    eq(resolvePath(path), null, `no page built for ${path}`);
  }
  eq(resolvePath('/tr/hakkimizda/').type, 'about', 'Turkish company page resolves');
  eq(resolvePath('/es/sobre-sigo/').type, 'about', 'Spanish company page resolves');

  for (const page of built) {
    const { html } = renderPage(page);
    const copy = page.data.copy;
    for (const fact of copy.quickFacts) ok(html.includes(escapeHtml(fact)), `quick fact rendered: ${page.path}`);
    eq([...html.matchAll(/class="about-fact"/g)].length, copy.facts.rows.length, `fact rows: ${page.path}`);
    for (const section of copy.sections) {
      ok(html.includes(`id="${section.id}"`), `section anchor ${section.id}: ${page.path}`);
    }
    ok(html.includes('mailto:support@litxtech.com'), `contact mail: ${page.path}`);
    ok(html.includes('16745093'), `company number on the page: ${page.path}`);
    ok(!/soner|linkedin\.com\/in\//i.test(html), `no individual named or linked: ${page.path}`);
    ok(!/founder|single director|kurucu|yönetim kurulu|fundador|administrador/i.test(html),
      `no person or governance wording: ${page.path}`);
    eq([...html.matchAll(/<details>/g)].length, copy.faqs.length, `faq count: ${page.path}`);
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    const aboutNode = schema['@graph'].find((node) => [].concat(node['@type']).includes('AboutPage'));
    ok(aboutNode, `AboutPage node: ${page.path}`);
    eq(aboutNode.mainEntity['@id'], 'https://sigochat.com/#organization', `AboutPage mainEntity: ${page.path}`);
    eq(aboutNode.about['@id'], 'https://sigochat.com/#organization', `AboutPage about: ${page.path}`);
    // The brand has to be spelled every way people search for it.
    for (const name of ['Sigo', 'Sigo Chat', 'sigochat.com']) {
      ok(html.includes(name), `brand name ${name}: ${page.path}`);
    }
  }

  // Homepage entity teaser only where the company page exists, so no locale
  // advertises a page it cannot show.
  for (const code of LANGUAGES.map((l) => l.code)) {
    const home = renderPage(resolvePath(homePath(getLanguage(code)))).html;
    ok(home.includes(`href="${aboutPathFor(code)}"`), `footer about link: ${code}`);
    if (ABOUT_LANGUAGES.includes(code)) {
      ok(home.includes('id="company"'), `homepage about teaser: ${code}`);
      ok((inbound.get(aboutPathFor(code)) || 0) >= 2, `about page inbound links: ${code}`);
    } else {
      ok(!home.includes('id="company"'), `no teaser for untranslated locale: ${code}`);
    }
  }

  // The sitemap must publish the company pages with the other core product pages.
  const productSitemap = sitemapXml('pages.xml');
  for (const page of built) {
    ok(productSitemap.includes(page.canonical), `company page in pages.xml: ${page.path}`);
  }
}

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
ok(notFound.includes('data-app-card'), '404 has app download card');

// ---------------------------------------------------------------- summary
console.log(`SEO checks passed: ${checks}`);
console.log(`Languages: ${LANGUAGES.length}, landings: ${LANDINGS.length}, countries: ${COUNTRIES.length}, cities: ${CITIES.length}, posts: ${BLOG_POSTS.length}`);
console.log(`Indexable pages: ${pages.length}, sitemap URLs: ${sitemapUrlCount}`);
