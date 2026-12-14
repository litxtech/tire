// HTTP smoke test against a running Worker (local dev or production).
// Usage: node tools/http-smoke.mjs [baseUrl]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const base = (process.argv[2] || 'https://sigochat.com').replace(/\/$/, '');
let checks = 0;

function ok(condition, message) {
  checks += 1;
  assert.ok(condition, message);
}

async function get(path, init = {}) {
  const response = await fetch(`${base}${path}`, { redirect: 'manual', ...init });
  const text = await response.text();
  return { response, text, status: response.status, headers: response.headers };
}

function sha256Base64(text) {
  return createHash('sha256').update(text, 'utf8').digest('base64');
}

function jsonLdOf(html) {
  const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  ok(match, 'inline JSON-LD script exists');
  return JSON.parse(match[1]);
}

// ---------------------------------------------------------------- redirects
{
  const { status, headers } = await get('/');
  ok([301, 308].includes(status), `root redirects (${status})`);
  ok((headers.get('location') || '').endsWith('/en/'), `root redirects to /en/ (${headers.get('location')})`);

  const noSlash = await get('/en/features');
  ok([301, 308].includes(noSlash.status), 'missing trailing slash redirects');
  ok((noSlash.headers.get('location') || '').endsWith('/en/features/'), 'redirect adds trailing slash');
}

// ---------------------------------------------------------------- social sso
{
  const authorize =
    "https://jcgrzizdcnelaitenczl.supabase.co/auth/v1/authorize?provider=x&redirect_to=sigo%3A%2F%2Fauth%2Fcallback";
  const { status, headers } = await get(`/auth/start?to=${encodeURIComponent(authorize)}`);
  ok(status === 302, `sso start redirects (${status})`);
  ok(headers.get("location") === authorize, "sso start forwards to supabase authorize");

  const foreign = await get(
    `/auth/start?to=${encodeURIComponent("https://evil.example/auth/v1/authorize?provider=x")}`,
  );
  ok(foreign.status === 404, "sso start rejects foreign hosts");

  const missing = await get("/auth/start");
  ok(missing.status === 404, "sso start requires target");
}

// ---------------------------------------------------------------- pages
const HOME_PAGES = [
  ['/en/', 'en', 'ltr'],
  ['/tr/', 'tr', 'ltr'],
  ['/ar/', 'ar', 'rtl'],
  ['/fa/', 'fa', 'rtl'],
  ['/ja/', 'ja', 'ltr'],
];
for (const [path, code, dir] of HOME_PAGES) {
  const { status, text, headers } = await get(path);
  ok(status === 200, `${path} returns 200 (${status})`);
  const htmlTag = text.match(/<html[^>]*>/)?.[0] || '';
  ok(htmlTag.includes(`lang="${code}"`), `${path} html lang`);
  ok(htmlTag.includes(`dir="${dir}"`), `${path} dir ${dir}`);
  ok(
    text.includes(`<link rel="canonical" href="https://sigochat.com${path}">`),
    `${path} canonical`,
  );
  ok((text.match(/<h1[\s>]/g) || []).length === 1, `${path} single h1`);
  ok((text.match(/rel="alternate" hreflang=/g) || []).length === 18, `${path} 17 hreflangs + x-default`);
  ok(text.includes('hreflang="x-default"'), `${path} x-default`);
  ok(text.includes('https://apps.apple.com/app/sigo-video-call/id6845802520'), `${path} App Store link`);
  ok(text.includes('https://play.google.com/store/apps/details?id=com.sigo.litxtech'), `${path} Play link`);
  ok((headers.get('content-language') || '').startsWith(code), `${path} Content-Language`);
  ok((headers.get('content-security-policy') || '').includes("default-src 'self'"), `${path} CSP`);
  ok(!/aggregateRating/.test(text), `${path} no fake ratings`);
  const schema = jsonLdOf(text);
  const types = schema['@graph'].map((node) => node['@type']);
  for (const type of ['Organization', 'WebSite', 'WebPage', 'FAQPage']) {
    ok(types.includes(type), `${path} ${type} schema`);
  }
}

// ---------------------------------------------------------------- content types
const contentPages = [
  ['/en/features/', 'WebPage'],
  ['/tr/turkiye/', 'WebPage', 'FAQPage'],
  ['/es/espana/', 'WebPage', 'FAQPage'],
  ['/fil/pilipinas/', 'WebPage', 'FAQPage'],
  ['/en/philippines/', 'WebPage', 'FAQPage'],
  ['/ar/saudi-arabia/', 'WebPage', 'FAQPage'],
  ['/en/video-chat/', 'WebPage', 'FAQPage'],
  ['/es/videollamada/', 'WebPage', 'FAQPage'],
  ['/en/blog/', 'WebPage'],
  ['/en/blog/how-to-send-a-first-message/', 'BlogPosting', 'BreadcrumbList'],
  ['/en/new-app/', 'WebPage', 'FAQPage'],
  ['/tr/yeni-uygulama/', 'WebPage', 'FAQPage'],
  ['/es/app-nueva/', 'WebPage', 'FAQPage'],
  ['/ar/app-jadid/', 'WebPage', 'FAQPage'],
  ['/fil/bagong-app/', 'WebPage', 'FAQPage'],
  ['/pt/app-novo/', 'WebPage', 'FAQPage'],
];
for (const [path, ...types] of contentPages) {
  const { status, text } = await get(path);
  ok(status === 200, `${path} returns 200 (${status})`);
  const schema = jsonLdOf(text);
  const found = schema['@graph'].map((node) => node['@type']);
  for (const type of types) ok(found.includes(type), `${path} ${type} schema`);
  ok(!/undefined|\[object Object\]|NaN/.test(text), `${path} renders no undefined`);
}

// CSP hash must match the exact inline JSON-LD body.
{
  const { text, headers } = await get('/en/');
  const match = text.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  const hash = sha256Base64(match[1]);
  const csp = headers.get('content-security-policy') || '';
  ok(csp.includes(`'sha256-${hash}'`), `CSP hash matches JSON-LD (${hash})`);
  ok(!csp.includes("'unsafe-inline'"), 'CSP has no unsafe-inline without GTM');
}

// ---------------------------------------------------------------- sitemaps
const sitemapLocs = [];
{
  const index = await get('/sitemap.xml');
  ok(index.status === 200, 'sitemap index 200');
  ok(index.text.includes('<sitemapindex'), 'sitemap index root');
  ok((index.headers.get('content-type') || '').includes('xml'), 'sitemap content type');
  for (const name of ['languages.xml', 'pages.xml', 'countries.xml', 'landing-pages.xml', 'blog.xml']) {
    const child = await get(`/sitemaps/${name}`);
    ok(child.status === 200, `${name} 200`);
    ok(child.text.includes('<urlset'), `${name} urlset`);
    ok(child.text.includes('xmlns:xhtml='), `${name} xhtml namespace`);
    ok(!/&(?!amp;|lt;|gt;|quot;|apos;)/.test(child.text), `${name} XML escaping`);
    for (const match of child.text.matchAll(/<loc>([^<]+)<\/loc>/g)) sitemapLocs.push(match[1]);
  }
  ok(sitemapLocs.length === 144, `sitemap lists 144 URLs (${sitemapLocs.length})`);
  ok(new Set(sitemapLocs).size === sitemapLocs.length, 'sitemap URLs are unique');
  ok(
    !sitemapLocs.some((loc) => {
      const pathname = new URL(loc).pathname;
      return pathname === '/app/' || pathname.startsWith('/app/');
    }),
    'sitemap excludes the app',
  );
  const missing = await get('/sitemaps/missing.xml');
  ok(missing.status === 404, 'unknown sitemap 404');
  const altIndex = await get('/sitemap_index.xml');
  ok(altIndex.status === 200, 'sitemap_index.xml alias 200');
}

// Every URL advertised in the sitemaps must be a live 200 with a self-canonical.
{
  const queue = [...sitemapLocs];
  while (queue.length) {
    const batch = queue.splice(0, 6);
    const results = await Promise.all(batch.map((loc) => fetch(loc, { redirect: 'manual' })));
    for (let i = 0; i < batch.length; i += 1) {
      const response = results[i];
      const html = await response.text();
      ok(response.status === 200, `sitemap URL live: ${batch[i]} (${response.status})`);
      ok(html.includes(`<link rel="canonical" href="${batch[i]}">`), `self canonical: ${batch[i]}`);
      ok(!/name="robots" content="[^"]*noindex/.test(html), `indexable: ${batch[i]}`);
    }
  }
}

// ---------------------------------------------------------------- robots + private
{
  const robots = await get('/robots.txt');
  ok(robots.status === 200, 'robots 200');
  ok(robots.text.includes('Sitemap: https://sigochat.com/sitemap.xml'), 'robots sitemap');
  ok(robots.text.includes('Disallow: /app/'), 'robots disallows /app/');

  const app = await get('/app/');
  ok(app.status === 200, '/app/ 200');
  ok((app.headers.get('x-robots-tag') || '').includes('noindex'), '/app/ noindex header');

  const appDeep = await get('/app/chat/123', { headers: { accept: 'text/html' } });
  ok(appDeep.status === 200, '/app/ deep link 200');
  ok((appDeep.headers.get('x-robots-tag') || '').includes('noindex'), '/app/ deep link noindex');
}

// ---------------------------------------------------------------- legal pages
{
  const policies = [
    ['/legal', 'Legal &amp; policies'],
    ['/legal/privacy', 'Privacy Policy'],
    ['/legal/terms', 'Terms of Service'],
    ['/legal/child-safety', 'Child Safety Policy'],
    ['/legal/delete-account', 'Delete your account'],
    ['/legal/cashback', 'Cashback Policy'],
    ['/refunds', 'Refund Policy'],
    ['/contact', 'Contact'],
  ];
  for (const [path, marker] of policies) {
    const page = await get(path);
    ok(page.status === 200, `${path} 200 (${page.status})`);
    ok(page.text.includes(marker), `${path} contains "${marker}"`);
    ok(
      page.text.includes(`<link rel="canonical" href="https://sigochat.com${path}">`),
      `${path} canonical`,
    );
    ok(!/name="robots" content="[^"]*noindex/.test(page.text), `${path} indexable`);
  }
}

// ---------------------------------------------------------------- 404
{
  const notFound = await get('/en/does-not-exist/');
  ok(notFound.status === 404, '404 status');
  ok((notFound.headers.get('x-robots-tag') || '').includes('noindex'), '404 noindex header');
  ok(notFound.text.includes('noindex'), '404 noindex meta');
  ok(notFound.text.includes('404'), '404 marker');

  const unknownLang = await get('/xx/');
  ok(unknownLang.status === 404, 'unknown language 404');
}

// ---------------------------------------------------------------- assets
for (const path of ['/styles.css', '/seo.css', '/seo.js', '/favicon.svg']) {
  const asset = await get(path);
  ok(asset.status === 200, `${path} 200`);
}

console.log(`HTTP smoke checks passed: ${checks} against ${base}`);
