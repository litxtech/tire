import { SITE, escapeHtml, absolute } from './config.mjs';
import { LANGUAGES, getLanguage } from './languages/index.mjs';
import { COUNTRIES } from './countries.mjs';
import { landingsForLanguage, countriesForLanguage, postsForLanguage, getBlogIndex } from './routes.mjs';
import { homePath, languageMenu, languageSwitchPath } from './routes.mjs';
import { BLOG_INDEXES } from './blog.mjs';

const SKIP = {
  en: 'Skip to content', tr: 'İçeriğe geç', es: 'Ir al contenido', ar: 'تخطَّ إلى المحتوى',
  fil: 'Pumunta sa nilalaman', pt: 'Ir para o conteúdo', fr: 'Aller au contenu',
  de: 'Zum Inhalt springen', ru: 'Перейти к содержимому', hi: 'सामग्री पर जाएँ',
  id: 'Lompat ke konten', th: 'ข้ามไปที่เนื้อหา', ja: 'コンテンツへスキップ',
  ko: '본문으로 건너뛰기', zh: '跳到主要内容', ms: 'Langkau ke kandungan', fa: 'پرش به محتوا',
};

// Short homepage teaser for the six launch-story pages. Only languages with a
// written page get a link, so the teaser never points at a missing route.
const LAUNCH_LABELS = {
  en: 'New: what early members get',
  tr: 'Yeni: ilk üyeler ne kazanıyor?',
  es: 'Nuevo: qué ganan los primeros miembros',
  ar: 'جديد: ماذا يحصل عليه الأعضاء الأوائل؟',
  fil: 'Bago: ano ang makuha ng unang miyembro',
  pt: 'Novo: o que os primeiros membros ganham',
};

const ICONS = {
  pin: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
  chat: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-8 8H7l-4 3V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8Z"/><path d="M8 11h8M8 15h5"/></svg>',
  video: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="12" height="12" rx="3"/><path d="m15 10 5-3v10l-5-3"/></svg>',
  translate: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h10M9 3v2c0 4-2.5 7-6 9"/><path d="M5 9c1.5 2.5 3.5 4.5 6 5.5"/><path d="m12 20 4-11 4 11"/><path d="M13.5 16.5h5"/></svg>',
  gift: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v9h14v-9"/><path d="M12 8C10 8 7 7 7 4.5S10 2 12 8ZM12 8c2 0 5-1 5-3.5S14 2 12 8Z"/></svg>',
  shield: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-3.5 8-10V5l-8-3-8 3v7c0 6.5 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/></svg>',
  check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
  globe: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 3 2.5 15 0 18M12 3c-2.5 3-2.5 15 0 18"/></svg>',
  arrow: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
};

const FEATURE_ICONS = [ICONS.pin, ICONS.chat, ICONS.video, ICONS.translate, ICONS.gift, ICONS.shield];

function storeButtons(lang, { big = false } = {}) {
  const labels = lang.labels;
  return `
        <div class="store-row${big ? ' store-row--big' : ''}">
          <a class="store-btn" href="${SITE.playStore}" target="_blank" rel="noopener" data-track-store="google_play" data-platform="android" aria-label="${escapeHtml(labels.get)} — Google Play">
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><path d="M4.2 2.6 14 12l-9.8 9.4c-.5-.3-.8-.9-.8-1.6V4.2c0-.7.3-1.3.8-1.6Z" fill="#41cdf4"/><path d="M14 12 4.2 2.6c.3-.2.7-.3 1.1-.2l11 6.3L14 12Z" fill="#46e6a5"/><path d="M14 12l2.3 3.3-11 6.3c-.4.2-.8.1-1.1-.2L14 12Z" fill="#ff3d9a"/><path d="m16.3 8.7 3.5 2c1 .6 1 1.9 0 2.5l-3.5 2.1L14 12l2.3-3.3Z" fill="#ffd400"/></svg>
            <span><small>Get it on</small><strong>Google Play</strong></span>
          </a>
          <a class="store-btn" href="${SITE.appStore}" target="_blank" rel="noopener" data-track-store="app_store" data-platform="ios" aria-label="${escapeHtml(labels.get)} — App Store">
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M16.6 12.9c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.1-2.8.9-3.5.9-.7 0-1.8-.9-3-.8-1.5 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.3 3 2.3 1.2 0 1.6-.8 3.1-.8 1.4 0 1.8.8 3.1.8 1.3 0 2.1-1.1 2.9-2.2.9-1.3 1.3-2.6 1.3-2.7-.1 0-2.9-1.1-2.9-3.8ZM14.3 5.9c.6-.8 1.1-1.9 1-3-.9 0-2 .6-2.7 1.4-.6.7-1.1 1.8-1 2.9 1 .1 2.1-.5 2.7-1.3Z"/></svg>
            <span><small>Download on the</small><strong>App Store</strong></span>
          </a>
        </div>
        <p class="store-note" data-platform-note hidden></p>`;
}

function head(page) {
  const lang = page.lang;
  const alternates = page.alternates
    .map(
      (alt) =>
        `  <link rel="alternate" hreflang="${escapeHtml(alt.hreflang)}" href="${escapeHtml(absolute(alt.path))}">`,
    )
    .join('\n');
  const xDefault = page.xDefault
    ? `\n  <link rel="alternate" hreflang="x-default" href="${escapeHtml(absolute(page.xDefault))}">`
    : '';
  const isArticle = page.type === 'post';
  const ogType = isArticle ? 'article' : 'website';
  const articleMeta = isArticle
    ? `\n  <meta property="article:published_time" content="${escapeHtml(page.published || page.lastmod)}">
  <meta property="article:modified_time" content="${escapeHtml(page.updated || page.lastmod)}">
  <meta property="article:section" content="Guides">`
    : '';
  const jsonLdText = buildJsonLd(page);
  const verification = [
    SITE.verification?.google
      ? `  <meta name="google-site-verification" content="${escapeHtml(SITE.verification.google)}">`
      : '',
    SITE.verification?.bing
      ? `  <meta name="msvalidate.01" content="${escapeHtml(SITE.verification.bing)}">`
      : '',
    SITE.verification?.yandex
      ? `  <meta name="yandex-verification" content="${escapeHtml(SITE.verification.yandex)}">`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
  return `<!DOCTYPE html>
<html lang="${escapeHtml(page.htmlLang)}" dir="${escapeHtml(page.dir)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(page.title)}</title>
  <meta name="description" content="${escapeHtml(page.description)}">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
${verification}
  <link rel="canonical" href="${escapeHtml(page.canonical)}">
  <meta name="theme-color" content="${SITE.themeColor}">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
${alternates}${xDefault}
  <meta property="og:type" content="${ogType}">
  <meta property="og:site_name" content="Sigo">
  <meta property="og:title" content="${escapeHtml(page.title)}">
  <meta property="og:description" content="${escapeHtml(page.description)}">
  <meta property="og:url" content="${escapeHtml(page.canonical)}">
  <meta property="og:image" content="${SITE.ogImage}">
  <meta property="og:image:width" content="${SITE.ogImageWidth}">
  <meta property="og:image:height" content="${SITE.ogImageHeight}">
  <meta property="og:locale" content="${escapeHtml(lang.storeLocale.replace('-', '_'))}">${articleMeta}
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(page.title)}">
  <meta name="twitter:description" content="${escapeHtml(page.description)}">
  <meta name="twitter:image" content="${SITE.ogImage}">
  <link rel="stylesheet" href="/styles.css">
  <link rel="stylesheet" href="/seo.css">
  <script type="application/ld+json">${jsonLdText}</script>
  <script src="/seo.js" defer></script>
</head>
<body class="seo-page" data-lang="${escapeHtml(lang.code)}">
  <a class="skip-link" href="#main">${escapeHtml(SKIP[lang.code] || SKIP.en)}</a>
  ${renderHeader(page)}
  <main id="main">
${renderMain(page)}
  </main>
  ${consentBanner(lang)}
  ${renderFooter(page)}
</body>
</html>`;
}

function renderHeader(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const home = homePath(lang);
  const blog = BLOG_INDEXES[lang.code] ? `/${lang.code}/${lang.slugs.blog}/` : null;
  const menu = languageMenu(page);
  const langItems = menu
    .map(
      (item) =>
        `<a href="${escapeHtml(item.href)}" hreflang="${escapeHtml(item.code)}" lang="${escapeHtml(item.code)}" dir="${escapeHtml(item.dir)}"${item.current ? ' aria-current="page" class="is-current"' : ''}>${escapeHtml(item.label)}<span>${escapeHtml(item.short)}</span></a>`,
    )
    .join('\n');
  return `  <header class="site-header" id="top">
    <div class="wrap">
      <nav class="nav" aria-label="Main navigation">
        <a class="brand" href="${home}" aria-label="Sigo — ${escapeHtml(labels.home)}">
          <img class="brand-logo" src="/assets/logo-mark.svg" alt="" width="38" height="38">
          Sigo
          <span class="badge-18">18+</span>
        </a>
        <div class="nav-links" id="nav-links">
          <a href="/${lang.code}/${lang.slugs.features}/">${escapeHtml(labels.features)}</a>
          <a href="${home}#how">${escapeHtml(labels.how)}</a>
          <a href="${home}#safety">${escapeHtml(labels.safety)}</a>
          <a href="/${lang.code}/${lang.slugs.faq}/">${escapeHtml(labels.faq)}</a>
          ${blog ? `<a href="${blog}">${escapeHtml(labels.blog)}</a>` : ''}
          <a href="/app/">${escapeHtml(labels.webApp)}</a>
          <a class="nav-download" href="/${lang.code}/${lang.slugs.download}/">${escapeHtml(labels.get)}</a>
        </div>
        <div class="nav-actions">
          <details class="lang-menu">
            <summary aria-label="${escapeHtml(labels.changeLanguage)}">${ICONS.globe}<span>${escapeHtml(lang.short)}</span></summary>
            <div class="lang-list" role="group" aria-label="${escapeHtml(labels.allLanguages)}">
${langItems}
            </div>
          </details>
          <a class="btn btn--primary" href="/${lang.code}/${lang.slugs.download}/">${escapeHtml(labels.get)}</a>
          <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="nav-links" aria-label="Menu">
            <span></span>
          </button>
        </div>
      </nav>
    </div>
  </header>`;
}

function crumbs(page) {
  const lang = page.lang;
  const trail = [{ label: lang.labels.breadcrumbHome, href: homePath(lang) }];
  if (page.type === 'post') {
    trail.push({ label: lang.labels.blog, href: `/${lang.code}/${lang.slugs.blog}/` });
  }
  const items = trail
    .map(
      (item) =>
        `<li><a href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a></li>`,
    )
    .join('');
  const current = page.type === 'post' ? page.data.title : page.h1;
  return `<nav class="crumb" aria-label="Breadcrumb"><ol>${items}<li><span aria-current="page">${escapeHtml(trim(current, 64))}</span></li></ol></nav>`;
}

function trim(value, max) {
  const str = String(value || '');
  return str.length > max ? `${str.slice(0, max - 1).trimEnd()}…` : str;
}

function linkCards(cards) {
  const items = cards
    .filter(Boolean)
    .map(
      (card) => `<a class="link-card" href="${escapeHtml(card.href)}">
          <h3>${escapeHtml(card.title)}</h3>
          <p>${escapeHtml(card.body)}</p>
          <span class="link-card-arrow" aria-hidden="true">${ICONS.arrow}</span>
        </a>`,
    )
    .join('');
  return `<div class="link-grid">${items}</div>`;
}

function cta(page) {
  const lang = page.lang;
  return `<section class="cta-band">
      <div>
        <h2>${escapeHtml(lang.cta.title)}</h2>
        <p>${escapeHtml(lang.cta.body)}</p>
      </div>
      ${storeButtons(lang, { big: true })}
    </section>`;
}

function faqBlock(lang, items, title) {
  const rows = items
    .map(
      (item) => `<details>
          <summary>${escapeHtml(item.q)}<span class="plus" aria-hidden="true">+</span></summary>
          <div class="answer">${escapeHtml(item.a)}</div>
        </details>`,
    )
    .join('');
  return `<section class="section" id="faq">
      <div class="wrap faq-wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(lang.labels.faq)}</p>
          <h2>${escapeHtml(title)}</h2>
        </div>
        <div class="faq">${rows}</div>
      </div>
    </section>`;
}

function countryGrid(lang, currentCountryKey = null) {
  const items = COUNTRIES.map((country) => {
    const cLang = getLanguage(country.language);
    return `<a class="country-card${currentCountryKey === country.key ? ' is-current' : ''}" href="/${country.language}/${country.slug}/" hreflang="${escapeHtml(country.hreflang)}" lang="${escapeHtml(country.language)}" dir="${escapeHtml(cLang.dir)}">
        <span class="country-lang">${escapeHtml(cLang.short)}</span>
        <strong>${escapeHtml(country.name)}</strong>
        <small>${escapeHtml(trim(country.h1, 52))}</small>
      </a>`;
  }).join('');
  return `<section class="section" id="countries">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(lang.labels.explore)}</p>
          <h2>${escapeHtml(lang.labels.countriesTitle)}</h2>
          <p>${escapeHtml(lang.labels.countriesIntro)}</p>
        </div>
        <div class="country-grid">${items}</div>
      </div>
    </section>`;
}

function relatedSection(page, cards, title) {
  if (!cards.length) return '';
  return `<section class="section section--tight">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(page.lang.labels.related)}</p>
          <h2>${escapeHtml(title || page.lang.labels.explore)}</h2>
        </div>
        ${linkCards(cards)}
      </div>
    </section>`;
}

function landingCards(lang, excludeTopic = null) {
  return landingsForLanguage(lang.code)
    .filter((item) => item.topic !== excludeTopic)
    .map((item) => ({
      href: `/${item.language}/${item.slug}/`,
      title: item.h1,
      body: trim(item.meta.description, 120),
    }));
}

// ---------------------------------------------------------------------------
// Page bodies
// ---------------------------------------------------------------------------

function renderHome(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const launchPage = landingsForLanguage(lang.code).find((item) => item.topic === 'newApp');
  const launchLink =
    launchPage && LAUNCH_LABELS[lang.code]
      ? `<p class="hero-launch"><a href="/${launchPage.language}/${launchPage.slug}/">${escapeHtml(LAUNCH_LABELS[lang.code])} <span aria-hidden="true">→</span></a></p>`
      : '';
  const features = lang.features
    .map(
      (feature, index) => `<article class="card">
          <div class="ico">${FEATURE_ICONS[index % FEATURE_ICONS.length]}</div>
          <h3>${escapeHtml(feature.title)}</h3>
          <p>${escapeHtml(feature.body)}</p>
        </article>`,
    )
    .join('');
  const steps = lang.steps
    .map(
      (step, index) => `<li class="step">
          <span class="step-num" aria-hidden="true">${index + 1}</span>
          <div><h3>${escapeHtml(step.title)}</h3><p>${escapeHtml(step.body)}</p></div>
        </li>`,
    )
    .join('');
  const safetyItems = lang.safety.items
    .map(
      (item) => `<article class="card card--safety">
          <div class="ico">${ICONS.shield}</div>
          <h3>${escapeHtml(item.title)}</h3>
          <p>${escapeHtml(item.body)}</p>
        </article>`,
    )
    .join('');
  const chips = `<p class="hero-note">
            <span>${ICONS.check}${escapeHtml(lang.home.free)}</span>
            <span>${ICONS.check}${escapeHtml(lang.home.noFeed)}</span>
            <span>${ICONS.check}${escapeHtml(lang.home.adults)}</span>
          </p>`;
  const cards = [
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
    ...landingCards(lang),
    { href: `/${lang.code}/${lang.slugs.faq}/`, title: labels.faq, body: lang.faqPage.intro },
    BLOG_INDEXES[lang.code]
      ? { href: `/${lang.code}/${lang.slugs.blog}/`, title: labels.blog, body: labels.guidesIntro }
      : null,
  ];
  return `    <section class="page-hero">
      <div class="wrap seo-hero-grid">
        <div>
          <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(lang.home.eyebrow)}</p>
          <h1>${escapeHtml(lang.home.h1a)}<br><span class="accent">${escapeHtml(lang.home.h1b)}</span></h1>
          <p class="page-lead">${escapeHtml(lang.home.sub)}</p>
          ${chips}
          ${launchLink}
          ${storeButtons(lang)}
          <p class="hero-webapp"><a href="/app/">${escapeHtml(lang.home.webApp)} <span aria-hidden="true">→</span></a><span>${escapeHtml(lang.home.webAppNote)}</span></p>
        </div>
        <div class="seo-hero-media">
          <img class="phone-shot phone-shot--main" src="/assets/phone-discover.webp" alt="${escapeHtml(lang.home.h1a)} ${escapeHtml(lang.home.h1b)}" width="716" height="1200" fetchpriority="high" loading="eager">
          <img class="phone-shot phone-shot--back" src="/assets/phone-chat.webp" alt="" width="716" height="1200" loading="lazy">
        </div>
      </div>
    </section>

    <section class="section" id="features">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(labels.features)}</p>
          <h2>${escapeHtml(lang.featuresPage.h1)}</h2>
          <p>${escapeHtml(lang.featuresPage.intro)}</p>
        </div>
        <div class="feature-grid">${features}</div>
      </div>
    </section>

    <section class="section section--tight" id="how">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(labels.how)}</p>
          <h2>${escapeHtml(labels.how)}</h2>
        </div>
        <ol class="steps">${steps}</ol>
      </div>
    </section>

    <section class="section section--tight" id="safety">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(lang.safety.kicker)}</p>
          <h2>${escapeHtml(lang.safety.title)}</h2>
          <p>${escapeHtml(lang.safety.intro)}</p>
        </div>
        <div class="feature-grid">${safetyItems}</div>
        <div class="safety-note">
          <div>
            <span class="badge-18">${escapeHtml(lang.safety.panelBadge)}</span>
            <h3>${escapeHtml(lang.safety.panelTitle)}</h3>
            <p>${escapeHtml(lang.safety.panelBody)}</p>
          </div>
          <ul class="check-list">${lang.safety.bullets.map((b) => `<li>${ICONS.check}${escapeHtml(b)}</li>`).join('')}</ul>
        </div>
        <p class="safety-more"><a href="${SITE.childSafety}">${escapeHtml(lang.safety.more)}</a></p>
      </div>
    </section>

    ${faqBlock(lang, lang.faqs.slice(0, 4), lang.faqPage.h1)}
    <div class="wrap"><p class="center-link"><a class="btn btn--ghost" href="/${lang.code}/${lang.slugs.faq}/">${escapeHtml(labels.readFaq)} ${ICONS.arrow}</a></p></div>

    ${relatedSection(page, cards, labels.explore)}
    ${countryGrid(lang)}
    ${cta(page)}`;
}

function renderFeatures(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const sections = lang.featuresPage.sections
    .map((section) => `<article class="prose-block"><h2>${escapeHtml(section.h)}</h2><p>${escapeHtml(section.p)}</p></article>`)
    .join('');
  const features = lang.features
    .map(
      (feature, index) => `<article class="card">
          <div class="ico">${FEATURE_ICONS[index % FEATURE_ICONS.length]}</div>
          <h3>${escapeHtml(feature.title)}</h3>
          <p>${escapeHtml(feature.body)}</p>
        </article>`,
    )
    .join('');
  const cards = [
    { href: homePath(lang), title: labels.home, body: lang.home.sub },
    { href: `/${lang.code}/${lang.slugs.faq}/`, title: labels.faq, body: lang.faqPage.intro },
    { href: `/${lang.code}/${lang.slugs.download}/`, title: labels.downloadNow, body: lang.downloadPage.intro },
    ...landingCards(lang),
  ];
  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page, [{ label: labels.features, href: page.path }])}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(labels.features)}</p>
        <h1>${escapeHtml(lang.featuresPage.h1)}</h1>
        <p class="page-lead">${escapeHtml(lang.featuresPage.intro)}</p>
        ${storeButtons(lang)}
      </div>
    </section>
    <section class="section">
      <div class="wrap prose">${sections}</div>
    </section>
    <section class="section section--tight">
      <div class="wrap">
        <div class="section-head"><p class="kicker">${escapeHtml(labels.features)}</p><h2>${escapeHtml(lang.home.h1a)} ${escapeHtml(lang.home.h1b)}</h2></div>
        <div class="feature-grid">${features}</div>
      </div>
    </section>
    ${relatedSection(page, cards)}
    ${cta(page)}`;
}

function renderFaq(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const items = [...lang.faqs, ...lang.faqPage.extra];
  const cards = [
    { href: homePath(lang), title: labels.home, body: lang.home.sub },
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
    { href: `/${lang.code}/${lang.slugs.download}/`, title: labels.downloadNow, body: lang.downloadPage.intro },
  ];
  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page, [{ label: labels.faq, href: page.path }])}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(labels.faq)}</p>
        <h1>${escapeHtml(lang.faqPage.h1)}</h1>
        <p class="page-lead">${escapeHtml(lang.faqPage.intro)}</p>
      </div>
    </section>
    ${faqBlock(lang, items, lang.faqPage.h1)}
    ${relatedSection(page, cards)}
    ${cta(page)}`;
}

function renderDownload(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const bullets = lang.downloadPage.bullets.map((b) => `<li>${ICONS.check}${escapeHtml(b)}</li>`).join('');
  const cards = [
    { href: homePath(lang), title: labels.home, body: lang.home.sub },
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
    { href: `/${lang.code}/${lang.slugs.faq}/`, title: labels.faq, body: lang.faqPage.intro },
  ];
  return `    <section class="page-hero">
      <div class="wrap download-hero">
        <div>
          ${crumbs(page, [{ label: labels.downloadNow, href: page.path }])}
          <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(labels.free)}</p>
          <h1>${escapeHtml(lang.downloadPage.h1)}</h1>
          <p class="page-lead">${escapeHtml(lang.downloadPage.intro)}</p>
          <ul class="check-list check-list--inline">${bullets}</ul>
          ${storeButtons(lang, { big: true })}
          <p class="hero-webapp"><a href="/app/">${escapeHtml(lang.home.webApp)} <span aria-hidden="true">→</span></a><span>${escapeHtml(lang.home.webAppNote)}</span></p>
        </div>
        <div class="download-figure" aria-hidden="true">
          <img src="/assets/phone-chat.webp" alt="" width="716" height="1200" loading="lazy">
        </div>
      </div>
    </section>
    <section class="section section--tight">
      <div class="wrap">
        <div class="notice">
          <strong>${escapeHtml(labels.adultsOnly)}</strong>
          <p>${escapeHtml(labels.ageNote)}</p>
        </div>
      </div>
    </section>
    ${relatedSection(page, cards)}
    ${cta(page)}`;
}

function renderLanding(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const data = page.data;
  const sections = data.sections
    .map((section) => `<article class="prose-block"><h2>${escapeHtml(section.h)}</h2><p>${escapeHtml(section.p)}</p></article>`)
    .join('');
  const cards = [
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
    { href: `/${lang.code}/${lang.slugs.download}/`, title: labels.downloadNow, body: lang.downloadPage.intro },
    ...landingCards(lang, data.topic),
  ];
  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page, [{ label: trim(data.h1, 56), href: page.path }])}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(labels.features)}</p>
        <h1>${escapeHtml(data.h1)}</h1>
        <p class="page-lead">${escapeHtml(data.intro)}</p>
        ${storeButtons(lang)}
      </div>
    </section>
    <section class="section">
      <div class="wrap prose">${sections}</div>
    </section>
    ${faqBlock(lang, data.faqs, lang.faqPage.h1)}
    ${relatedSection(page, cards)}
    ${cta(page)}`;
}

function renderCountry(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const country = page.data;
  const sections = country.sections
    .map((section) => `<article class="prose-block"><h2>${escapeHtml(section.h)}</h2><p>${escapeHtml(section.p)}</p></article>`)
    .join('');
  const cluster = COUNTRIES.filter((c) => c.cluster === country.cluster && c.key !== country.key).map((c) => {
    const cLang = getLanguage(c.language);
    return `<a class="pill-link" href="/${c.language}/${c.slug}/" hreflang="${escapeHtml(c.hreflang)}" lang="${escapeHtml(c.language)}">${escapeHtml(cLang.nativeLabel)} · ${escapeHtml(c.name)}</a>`;
  }).join('');
  const others = countriesForLanguage(lang.code).filter((c) => c.key !== country.key).map((c) => ({
    href: `/${c.language}/${c.slug}/`,
    title: c.name,
    body: trim(c.intro, 120),
  }));
  const cards = [
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
    { href: `/${lang.code}/${lang.slugs.download}/`, title: labels.downloadNow, body: lang.downloadPage.intro },
    ...others,
  ];
  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page, [{ label: country.name, href: page.path }])}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(country.name)} · ${escapeHtml(labels.adults)}</p>
        <h1>${escapeHtml(country.h1)}</h1>
        <p class="page-lead">${escapeHtml(country.intro)}</p>
        ${cluster ? `<p class="cluster-links">${cluster}</p>` : ''}
        ${storeButtons(lang)}
      </div>
    </section>
    <section class="section">
      <div class="wrap prose">${sections}</div>
    </section>
    ${faqBlock(lang, country.faqs, lang.faqPage.h1)}
    ${relatedSection(page, cards)}
    ${cta(page)}`;
}

function formatDate(page, value) {
  try {
    const date = new Date(`${value}T12:00:00Z`);
    return new Intl.DateTimeFormat(page.lang.storeLocale, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(date);
  } catch {
    return value;
  }
}

function renderBlogIndex(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const index = page.data;
  const posts = postsForLanguage(lang.code);
  const cards = posts
    .map(
      (post) => `<a class="blog-card" href="/${lang.code}/${lang.slugs.blog}/${post.slug}/">
          <span class="blog-meta">${escapeHtml(formatDate(page, post.date))} · ${Math.max(3, Math.round(post.sections.reduce((n, s) => n + s.p.split(/\s+/).length, 0) / 200))} ${escapeHtml(labels.minRead)}</span>
          <h3>${escapeHtml(post.title)}</h3>
          <p>${escapeHtml(post.description)}</p>
          <span class="link-card-arrow" aria-hidden="true">${ICONS.arrow}</span>
        </a>`,
    )
    .join('');
  const related = [
    { href: homePath(lang), title: labels.home, body: lang.home.sub },
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
    { href: `/${lang.code}/${lang.slugs.download}/`, title: labels.downloadNow, body: lang.downloadPage.intro },
  ];
  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page, [{ label: labels.blog, href: page.path }])}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(labels.blog)}</p>
        <h1>${escapeHtml(index.h1)}</h1>
        <p class="page-lead">${escapeHtml(index.intro)}</p>
      </div>
    </section>
    <section class="section">
      <div class="wrap">
        <div class="section-head"><p class="kicker">${escapeHtml(labels.guidesTitle)}</p><h2>${escapeHtml(labels.guidesTitle)}</h2><p>${escapeHtml(labels.guidesIntro)}</p></div>
        <div class="blog-grid">${cards}</div>
      </div>
    </section>
    ${relatedSection(page, related)}
    ${cta(page)}`;
}

function renderPost(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const post = page.data;
  const sections = post.sections
    .map((section) => `<article class="prose-block"><h2>${escapeHtml(section.h)}</h2><p>${escapeHtml(section.p)}</p></article>`)
    .join('');
  const tips = post.tips.map((tip) => `<li>${ICONS.check}${escapeHtml(tip)}</li>`).join('');
  const relatedPosts = postsForLanguage(lang.code)
    .filter((p) => p.key !== post.key)
    .slice(0, 2)
    .map((p) => ({
      href: `/${lang.code}/${lang.slugs.blog}/${p.slug}/`,
      title: p.title,
      body: p.description,
    }));
  const cards = [
    { href: `/${lang.code}/${lang.slugs.blog}/`, title: labels.allGuides, body: labels.guidesIntro },
    ...relatedPosts,
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
  ];
  return `    <section class="page-hero page-hero--article">
      <div class="wrap article-head">
        ${crumbs(page, [])}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(labels.blog)}</p>
        <h1>${escapeHtml(post.h1)}</h1>
        <p class="page-lead">${escapeHtml(post.intro)}</p>
        <p class="post-meta"><span>${escapeHtml(labels.published)}: ${escapeHtml(formatDate(page, post.date))}</span><span>${escapeHtml(labels.updated)}: ${escapeHtml(formatDate(page, post.updated || post.date))}</span><span>${Math.max(3, Math.round(post.sections.reduce((n, s) => n + s.p.split(/\s+/).length, 0) / 200))} ${escapeHtml(labels.minRead)}</span></p>
      </div>
    </section>
    <section class="section">
      <div class="wrap article-body">
        <article class="prose">${sections}
          <div class="tips"><h2>${escapeHtml(labels.explore)}</h2><ul class="check-list">${tips}</ul></div>
        </article>
        <aside class="article-aside">
          <h2>${escapeHtml(labels.downloadNow)}</h2>
          <p>${escapeHtml(lang.cta.body)}</p>
          ${storeButtons(lang)}
        </aside>
      </div>
    </section>
    <p class="wrap"><a class="back-link" href="/${lang.code}/${lang.slugs.blog}/">← ${escapeHtml(labels.backToGuides)}</a></p>
    ${relatedSection(page, cards)}
    ${cta(page)}`;
}

function renderMain(page) {
  switch (page.type) {
    case 'home': return renderHome(page);
    case 'features': return renderFeatures(page);
    case 'faq': return renderFaq(page);
    case 'download': return renderDownload(page);
    case 'landing': return renderLanding(page);
    case 'country': return renderCountry(page);
    case 'blog': return renderBlogIndex(page);
    case 'post': return renderPost(page);
    default: return '';
  }
}

function consentBanner(lang) {
  if (!SITE.analytics.ga4 && !SITE.analytics.gtm && !SITE.analytics.metrica) return '';
  const labels = lang.labels;
  return `  <div class="consent" id="consent" hidden data-ga4="${escapeHtml(SITE.analytics.ga4)}" data-gtm="${escapeHtml(SITE.analytics.gtm)}" data-metrica="${escapeHtml(SITE.analytics.metrica)}" data-version="${escapeHtml(SITE.consentVersion)}" data-label-settings="${escapeHtml(labels.cookieSettings)}">
    <div class="wrap consent-inner">
      <div>
        <strong>${escapeHtml(labels.analyticsTitle)}</strong>
        <p>${escapeHtml(labels.analyticsBody)}</p>
      </div>
      <div class="consent-actions">
        <button class="btn btn--primary" type="button" data-consent="accept">${escapeHtml(labels.accept)}</button>
        <button class="btn btn--ghost" type="button" data-consent="decline">${escapeHtml(labels.decline)}</button>
        <a class="consent-link" href="${SITE.privacy}">${escapeHtml(labels.learnMore)}</a>
      </div>
    </div>
  </div>`;
}

const AGENCY_LABELS = {
  en: 'Agency Program',
  tr: 'Ajans Programı',
  es: 'Programa de agencias',
  ar: 'برنامج الوكالات',
  fil: 'Agency Program',
  pt: 'Programa de agências',
};

const VIDEO_LABELS = {
  en: 'Video chat',
  tr: 'Görüntülü chat',
  es: 'Chat de vídeo',
  ar: 'دردشة فيديو',
  fil: 'Video chat',
  pt: 'Chat de vídeo',
  fr: 'Chat vidéo',
  de: 'Videochat',
  ru: 'Видеочат',
  hi: 'वीडियो चैट',
  id: 'Video chat',
  th: 'วิดีโอแชท',
  ja: 'ビデオチャット',
  ko: '영상 채팅',
  zh: '视频聊天',
  ms: 'Sembang video',
  fa: 'چت ویدیویی',
};

function videoHref(lang) {
  const page = landingsForLanguage(lang.code).find((item) => item.topic === 'video');
  return page ? `/${page.language}/${page.slug}/` : `/${lang.code}/`;
}

function agencyHref(lang) {
  const page = landingsForLanguage(lang.code).find((item) => item.topic === 'agency');
  if (page) return `/${page.language}/${page.slug}/`;
  return SITE.agency;
}

function renderFooter(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const home = homePath(lang);
  const langLinks = LANGUAGES.map(
    (l) => `<a href="${escapeHtml(languageSwitchPath(page, l.code))}" hreflang="${escapeHtml(l.code)}" lang="${escapeHtml(l.code)}" dir="${escapeHtml(l.dir)}">${escapeHtml(l.nativeLabel)}</a>`,
  ).join('');
  const countryLinks = COUNTRIES.map((c) => {
    const cLang = getLanguage(c.language);
    return `<a href="/${c.language}/${c.slug}/" hreflang="${escapeHtml(c.hreflang)}" lang="${escapeHtml(c.language)}" dir="${escapeHtml(cLang.dir)}">${escapeHtml(c.name)}</a>`;
  }).join('');
  return `  <footer class="site-footer">
    <div class="wrap">
      <div class="footer-grid">
        <div class="footer-brand">
          <a class="brand" href="${home}" aria-label="Sigo — ${escapeHtml(labels.home)}">
            <img class="brand-logo" src="/assets/logo-mark.svg" alt="" width="38" height="38">
            Sigo
            <span class="badge-18">18+</span>
          </a>
          <p>${escapeHtml(labels.ageNote)} LitxTech LLC.</p>
        </div>
        <div class="footer-col">
          <h4>${escapeHtml(labels.product)}</h4>
          <ul>
            <li><a href="/${lang.code}/${lang.slugs.features}/">${escapeHtml(labels.features)}</a></li>
            <li><a href="${videoHref(lang)}">${escapeHtml(VIDEO_LABELS[lang.code] || VIDEO_LABELS.en)}</a></li>
            <li><a href="/${lang.code}/${lang.slugs.faq}/">${escapeHtml(labels.faq)}</a></li>
            <li><a href="/${lang.code}/${lang.slugs.download}/">${escapeHtml(labels.downloadNow)}</a></li>
            ${BLOG_INDEXES[lang.code] ? `<li><a href="/${lang.code}/${lang.slugs.blog}/">${escapeHtml(labels.blog)}</a></li>` : ''}
            <li><a href="/app/">${escapeHtml(labels.webApp)}</a></li>
          </ul>
        </div>
        <div class="footer-col">
          <h4>${escapeHtml(labels.legal)}</h4>
          <ul>
            <li><a href="/legal">${escapeHtml(labels.legalCenter)}</a></li>
            <li><a href="${SITE.privacy}">${escapeHtml(labels.privacy)}</a></li>
            <li><a href="${SITE.terms}">${escapeHtml(labels.terms)}</a></li>
            <li><a href="/refunds">${escapeHtml(labels.refunds)}</a></li>
            <li><a href="${SITE.cashback}">Cashback Policy</a></li>
            <li><a href="${SITE.childSafety}">${escapeHtml(labels.childSafety)}</a></li>
            <li><a href="${agencyHref(lang)}">${escapeHtml(AGENCY_LABELS[lang.code] || AGENCY_LABELS.en)}</a></li>
            <li><a href="${SITE.deleteAccount}">${escapeHtml(labels.deleteAccount)}</a></li>
          </ul>
        </div>
        <div class="footer-col">
          <h4>${escapeHtml(labels.company)}</h4>
          <ul>
            <li><a href="/contact">${escapeHtml(labels.contact)}</a></li>
            <li><a href="mailto:${SITE.email}">${SITE.email}</a></li>
            <li><a href="https://www.litxtech.com" target="_blank" rel="noopener">LitxTech LLC</a></li>
          </ul>
        </div>
      </div>
      <div class="footer-langs">
        <h4>${escapeHtml(labels.allLanguages)}</h4>
        <div>${langLinks}</div>
      </div>
      <div class="footer-langs footer-countries">
        <h4>${escapeHtml(labels.countryPages)}</h4>
        <div>${countryLinks}</div>
      </div>
      <div class="footer-bottom">
        <p>© ${SITE.lastmod.slice(0, 4)} LitxTech LLC. ${escapeHtml(labels.allRights)} ${escapeHtml(labels.ageNote)}</p>
        <div class="footer-18"><span class="badge-18">18+</span> ${escapeHtml(labels.adultsOnly)}</div>
      </div>
    </div>
  </footer>`;
}

// ---------------------------------------------------------------------------
// Structured data
// ---------------------------------------------------------------------------

function breadcrumbLd(page) {
  const lang = page.lang;
  const items = [];
  items.push({ name: lang.labels.breadcrumbHome, path: homePath(lang) });
  if (page.type === 'post') {
    items.push({ name: lang.labels.blog, path: `/${lang.code}/${lang.slugs.blog}/` });
  }
  const currentName =
    page.type === 'features' ? lang.labels.features :
    page.type === 'faq' ? lang.labels.faq :
    page.type === 'download' ? lang.labels.downloadNow :
    page.type === 'landing' ? trim(page.data.h1, 70) :
    page.type === 'country' ? page.data.name :
    page.type === 'post' ? trim(page.data.title, 70) :
    lang.labels.blog;
  if (page.type === 'home') return null;
  items.push({ name: currentName, path: page.path });
  return {
    '@type': 'BreadcrumbList',
    '@id': `${page.canonical}#breadcrumb`,
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: absolute(item.path),
    })),
  };
}

function faqLd(page) {
  const items =
    page.type === 'home' ? page.lang.faqs.slice(0, 4) :
    page.type === 'faq' ? [...page.lang.faqs, ...page.lang.faqPage.extra] :
    page.type === 'landing' ? page.data.faqs :
    page.type === 'country' ? page.data.faqs :
    null;
  if (!items || !items.length) return null;
  return {
    '@type': 'FAQPage',
    '@id': `${page.canonical}#faq`,
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  };
}

function buildJsonLd(page) {
  const lang = page.lang;
  const orgId = `${SITE.origin}/#organization`;
  const websiteId = `${SITE.origin}/#website`;
  const webPageId = `${page.canonical}#webpage`;
  const graph = [
    {
      '@type': 'Organization',
      '@id': orgId,
      name: SITE.name,
      legalName: SITE.legalName,
      url: `${SITE.origin}/`,
      logo: { '@type': 'ImageObject', url: SITE.logo },
      email: SITE.email,
      sameAs: ['https://www.litxtech.com/', SITE.appStore, SITE.playStore],
      address: {
        '@type': 'PostalAddress',
        streetAddress: '15442 Ventura Blvd., Ste 201-1834',
        addressLocality: 'Sherman Oaks',
        addressRegion: 'CA',
        postalCode: '91403',
        addressCountry: 'US',
      },
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        email: SITE.email,
        url: absolute(SITE.support),
        availableLanguage: ['English', 'Turkish', 'Spanish', 'Arabic', 'Filipino', 'Portuguese'],
      },
    },
    {
      '@type': 'WebSite',
      '@id': websiteId,
      url: `${SITE.origin}/`,
      name: SITE.name,
      inLanguage: page.hreflang || lang.hreflang,
      publisher: { '@id': orgId },
    },
    {
      '@type': 'WebPage',
      '@id': webPageId,
      url: page.canonical,
      name: page.title,
      description: page.description,
      isPartOf: { '@id': websiteId },
      inLanguage: page.hreflang || lang.hreflang,
      primaryImageOfPage: { '@type': 'ImageObject', url: SITE.ogImage },
      dateModified: `${page.lastmod}T00:00:00Z`,
      publisher: { '@id': orgId },
    },
  ];

  const bc = breadcrumbLd(page);
  if (bc) {
    graph.push(bc);
    graph[2].breadcrumb = { '@id': bc['@id'] };
  }

  if (page.type === 'home' || page.type === 'download') {
    graph.push({
      '@type': 'MobileApplication',
      '@id': `${SITE.origin}/#app`,
      name: SITE.name,
      operatingSystem: 'iOS, Android',
      applicationCategory: 'SocialNetworkingApplication',
      url: absolute(homePath(lang)),
      downloadUrl: SITE.playStore,
      sameAs: [SITE.appStore, SITE.playStore],
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      publisher: { '@id': orgId },
    });
  }

  const faq = faqLd(page);
  if (faq) graph.push(faq);

  if (page.type === 'post') {
    graph.push({
      '@type': 'BlogPosting',
      '@id': `${page.canonical}#article`,
      headline: page.data.title,
      description: page.data.description,
      datePublished: `${page.data.date}T00:00:00Z`,
      dateModified: `${(page.data.updated || page.data.date)}T00:00:00Z`,
      inLanguage: lang.hreflang,
      author: { '@type': 'Organization', name: SITE.name, url: `${SITE.origin}/` },
      publisher: { '@id': orgId },
      image: SITE.ogImage,
      mainEntityOfPage: { '@id': webPageId },
      articleSection: 'Guides',
      isPartOf: { '@id': websiteId },
    });
  }

  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

// ---------------------------------------------------------------------------
// 404
// ---------------------------------------------------------------------------

export function renderNotFound(pathname) {
  const lang = (pathname.split('/').filter(Boolean)[0] && getLanguage(pathname.split('/').filter(Boolean)[0])) || getLanguage('en');
  const page = {
    type: '404',
    lang,
    htmlLang: lang.htmlLang,
    dir: lang.dir,
    title: lang.labels.notFoundTitle,
    description: lang.labels.notFoundBody,
    canonical: '',
    path: pathname,
    h1: lang.labels.notFoundTitle,
    alternates: [],
    xDefault: null,
    lastmod: SITE.lastmod,
    hreflang: lang.hreflang,
  };
  const langLinks = LANGUAGES.map(
    (l) => `<a href="${homePath(l)}" hreflang="${escapeHtml(l.code)}" lang="${escapeHtml(l.code)}" dir="${escapeHtml(l.dir)}">${escapeHtml(l.nativeLabel)}</a>`,
  ).join('');
  return `<!DOCTYPE html>
<html lang="${escapeHtml(lang.htmlLang)}" dir="${escapeHtml(lang.dir)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(lang.labels.notFoundTitle)} — Sigo</title>
  <meta name="robots" content="noindex, follow">
  <meta name="theme-color" content="${SITE.themeColor}">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/styles.css">
  <link rel="stylesheet" href="/seo.css">
  <script src="/seo.js" defer></script>
</head>
<body class="seo-page">
  <a class="skip-link" href="#main">${escapeHtml(SKIP[lang.code] || SKIP.en)}</a>
  ${renderHeader(page)}
  <main id="main">
    <section class="page-hero">
      <div class="wrap">
        <p class="eyebrow">404</p>
        <h1>${escapeHtml(lang.labels.notFoundTitle)}</h1>
        <p class="page-lead">${escapeHtml(lang.labels.notFoundBody)}</p>
        <p><a class="btn btn--primary" href="${homePath(lang)}">${escapeHtml(lang.labels.goHome)}</a></p>
      </div>
    </section>
    <section class="section section--tight">
      <div class="wrap">
        <div class="footer-langs footer-langs--static">
          <h4>${escapeHtml(lang.labels.allLanguages)}</h4>
          <div>${langLinks}</div>
        </div>
      </div>
    </section>
  </main>
  ${renderFooter(page)}
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function renderPage(page) {
  const html = head(page);
  const jsonLdMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  return { html, jsonLd: jsonLdMatch ? jsonLdMatch[1] : '' };
}
