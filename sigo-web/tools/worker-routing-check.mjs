// Drives the Worker's fetch handler directly in Node, so the routing layer can
// be verified end to end without wrangler dev (which forces http: and therefore
// stops at the https redirect before any SEO logic runs).
import worker from '../src/worker.js';
import { SIGO_LANDING_SCRIPT, SIGO_LANDING_STYLE } from '../src/seo/deepLinks.mjs';

const assets = {
  async fetch(request) {
    return new Response('no asset', { status: 404, headers: { 'content-type': 'text/plain' } });
  },
};
const env = { ASSETS: assets };

async function hit(path, init = {}) {
  return hitOn('sigochat.com', path, init);
}

async function hitOn(host, path, init = {}) {
  const request = new Request(`https://${host}${path}`, {
    method: 'GET',
    headers: { accept: 'text/html', ...init.headers },
    ...init,
  });
  const response = await worker.fetch(request, env, { waitUntil() {} });
  const text = await response.text();
  return { status: response.status, location: response.headers.get('location'), text, headers: response.headers };
}

let checks = 0;
const failures = [];
function expect(condition, message) {
  checks += 1;
  if (!condition) failures.push(message);
}

// ----------------------------------------------------------- permanent redirects
for (const [path, target] of [
  ['/tr/kadinlarla-sohbet/turkiye/mersin/', '/tr/kadinlarla-sohbet/turkiye/'],
  ['/tr/kadinlarla-sohbet/turkiye/mersin', '/tr/kadinlarla-sohbet/turkiye/'],
  ['/en/chat-with-men/united-states/miami/', '/en/chat-with-men/united-states/'],
  ['/fr/chat-gay/france/lyon/', '/fr/chat-gay/france/'],
  ['/fr/candidature/agency/', '/en/apply/agency/'],
  ['/de/bewerbung/creator', '/en/apply/creator/'],
  ['/ja/apply/creator-agency/', '/en/apply/creator-agency/'],
  ['/en/world-clock/united-states/', '/en/world-clock/'],
  ['/en/philippines/manila/ermita/', '/en/philippines/manila/'],
  ['/tr/sigo-nedir/', '/tr/sigo/'],
  ['/de/was-ist-sigo/', '/de/sigo/'],
  ['/es/sigo-app/', '/es/sigo/'],
]) {
  const r = await hit(path);
  expect(r.status === 301, `${path} -> 301 (got ${r.status})`);
  expect((r.location || '').endsWith(target), `${path} -> ${target} (got ${r.location})`);
}

// --------------------------------------------------------------- live pages
for (const path of [
  '/en/',
  '/tr/',
  '/en/earn-money/',
  '/en/earn-coins-on-sigo-women/',
  '/tr/turkiye-kadinlar-kazanc/',
  '/tr/turkiye-adiyaman-kadinlar-kazanc/',
  '/en/tinder-alternative/',
  '/en/sigo-refund-policy/',
  '/en/apply/agency/',
  '/tr/basvuru/creator/',
  '/es/solicitud/acquisition-agency/',
  '/en/chat-with-women/',
  '/tr/kadinlarla-sohbet/turkiye/istanbul/',
  '/en/blog/',
  '/en/cancellation-refund-policy/',
  '/en/about/',
  '/tr/hakkimizda/',
  '/es/sobre-sigo/',
  '/en/sigo/',
  '/tr/sigo/',
  '/ar/sigo/',
  '/ja/sigo/',
]) {
  const r = await hit(path);
  expect(r.status === 200, `${path} -> 200 (got ${r.status})`);
  expect(/<title>/.test(r.text) && !/undefined|NaN/.test(r.text), `${path} renders clean html`);
  expect(r.headers.get('x-robots-tag') === null, `${path} is indexable`);
}

// A retired locale must not be reachable as a page, and a restricted cluster
// geo page must stay a 404 (no redirect, no indexable page).
for (const path of ['/fr/candidature/agency/', '/ar/apply/agency/', '/de/bewerbung/creator/']) {
  const r = await hit(path);
  expect(r.status === 301, `retired apply locale ${path} redirects (${r.status})`);
}
{
  const r = await hit('/ar/dardasha-mithli-al-jins/saudi-arabia/');
  expect(r.status === 404, `restricted identity geo page 404 (got ${r.status} ${r.location || ''})`);
  const hub = await hit('/ar/dardasha-mithli-al-jins/');
  expect(hub.status === 200, `restricted identity hub 200 (got ${hub.status})`);
}

// ------------------------------------------------------------- apply links
{
  const r = await hit('/tr/');
  expect(r.text.includes('<a href="/tr/basvuru/agency/">'), 'TR header links the localized apply path');
  const fr = await hit('/fr/');
  expect(fr.text.includes('href="/en/apply/agency/"'), 'FR header links the English apply page directly');
  expect(!fr.text.includes('href="/fr/candidature/agency/"'), 'FR header no longer emits a 301 target');
}

// ------------------------------------------------------------- company pages
{
  const en = await hit('/en/about/');
  expect(en.status === 200, `/en/about/ renders (${en.status})`);
  expect(en.text.includes('16745093'), 'company page states the registration number');
  expect(en.text.includes('["WebPage","AboutPage"]'), 'company page carries AboutPage schema');
  const tr = await hit('/tr/hakkimizda/');
  expect(tr.status === 200, `/tr/hakkimizda/ renders (${tr.status})`);

  // Guessed slugs in locales with no written company page answer 301, never 404.
  for (const path of ['/de/ueber-sigo/', '/fr/a-propos/', '/ja/about/', '/pt/sobre/', '/id/tentang/']) {
    const r = await hit(path);
    expect(r.status === 301, `guessed about slug ${path} -> 301 (got ${r.status})`);
    expect((r.location || '').endsWith('/en/about/'), `guessed about slug ${path} -> /en/about/ (got ${r.location})`);
  }

  // The footer carries the company link for every locale, and the language switcher
  // on a company page lands on the matching company page.
  const de = await hit('/de/');
  expect(de.text.includes('href="/en/about/"'), 'DE footer links the English company page');
  const trSwitch = await hit('/tr/hakkimizda/');
  expect(trSwitch.text.includes('hreflang="en" href="https://sigochat.com/en/about/"') || trSwitch.text.includes('/en/about/'), 'TR company page alternates to English');
}

// ---------------------------------------------------------------- sitemaps
{
  const index = await hit('/sitemap.xml');
  expect(index.status === 200, 'sitemap index 200');
  let total = 0;
  for (const m of index.text.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const child = await hit(new URL(m[1]).pathname);
    expect(child.status === 200, `child sitemap ${m[1]} 200 (${child.status})`);
    total += [...child.text.matchAll(/<loc>/g)].length;
  }
  // 8,421 indexable pages minus the 17 announcement indexes, which stay out of
  // the sitemap until a locale actually has announcements.
  expect(total === 8404, `sitemap total 8404 (got ${total})`);
  const identities = await hit('/sitemaps/identities.xml');
  expect(
    !identities.text.includes('/tr/kadinlarla-sohbet/turkiye/mersin/'),
    'pruned identity city page is out of the sitemap',
  );
  const apply = await hit('/sitemaps/apply.xml');
  expect([...apply.text.matchAll(/<loc>/g)].length === 12, 'apply sitemap has 12 URLs');
}

// ------------------------------------------------------------- deep links
{
  const files = ['/.well-known/assetlinks.json', '/.well-known/apple-app-site-association'];
  for (const host of ['sigochat.com', 'www.sigochat.com', 'sigo.litxtech.com']) {
    for (const path of files) {
      const r = await hitOn(host, path);
      expect(r.status === 200, `${host}${path} -> 200 (got ${r.status} ${r.location || ''})`);
      expect((r.headers.get('content-type') || '').startsWith('application/json'), `${host}${path} serves application/json (got ${r.headers.get('content-type')})`);
    }
  }

  const assetlinks = JSON.parse((await hitOn('sigochat.com', '/.well-known/assetlinks.json')).text);
  expect(assetlinks[0].relation[0] === 'delegate_permission/common.handle_all_urls', 'assetlinks relation delegates urls');
  expect(assetlinks[0].target.namespace === 'android_app', 'assetlinks namespace is android_app');
  expect(assetlinks[0].target.package_name === 'com.sigo.litxtech', 'assetlinks package is com.sigo.litxtech');
  expect(assetlinks[0].target.sha256_cert_fingerprints.length === 4, 'assetlinks carries every Play signing fingerprint');
  expect(
    assetlinks[0].target.sha256_cert_fingerprints.every((f) => /^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/.test(f)),
    'assetlinks fingerprints are colon separated sha256',
  );

  const aasa = JSON.parse((await hitOn('sigochat.com', '/.well-known/apple-app-site-association')).text);
  const detail = aasa.applinks.details[0];
  expect(detail.appIDs.includes('9W6CR7KXM7.com.sigo.litxtech'), 'AASA appID is team qualified bundle id');
  const claimed = detail.components.map((c) => c['/']);
  expect(claimed.includes('/sigo') && claimed.includes('/sigo/*'), 'AASA delegates the whole /sigo subtree');

  const landing = await hit('/sigo/invite/CODE123?cid=friend');
  expect(landing.status === 200, `/sigo/invite/* -> 200 (got ${landing.status})`);
  expect(landing.headers.get('x-robots-tag') === 'noindex, follow', 'deep link landing is noindex');
  expect(landing.text.includes('data-app-path="invite/CODE123"'), 'landing carries the verified app path');
  expect(
    landing.text.includes('android-app://com.sigo.litxtech/https/sigochat.com/sigo/invite/CODE123'),
    'landing advertises the android-app alternate for crawlers',
  );
  expect(landing.text.includes('app-id=6845802520, app-argument=https://sigochat.com/sigo/invite/CODE123'), 'landing carries apple-itunes-app argument');
  expect(landing.text.includes('play.google.com/store/apps/details?id=com.sigo.litxtech'), 'landing links Play');
  expect(landing.text.includes('apps.apple.com/app/sigo-video-call/id6845802520'), 'landing links the App Store');
  expect(landing.text.includes('sigo://') && landing.text.includes('intent://'), 'landing builds scheme and intent targets');

  // Satır içi bloklar CSP hash'leriyle izinli olmalı, yoksa otomatik açılış sessizce ölür.
  const digest = async (text) => {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return `sha256-${Buffer.from(buf).toString('base64')}`;
  };
  const csp = landing.headers.get('content-security-policy') || '';
  expect(csp.includes(await digest(SIGO_LANDING_SCRIPT)), 'CSP allows the inline launcher script');
  expect(csp.includes(await digest(SIGO_LANDING_STYLE)), 'CSP allows the inline launcher style');

  // Liste dışı, çok uzun ya da güvenli olmayan segmentler genel açılış
  // sayfasına düşer: hedef üretilmez ama bağlantı 404 de olmaz. Nokta
  // segmentlerini zaten URL ayrıştırıcısı çözüyor, burada kalan risk
  // karakter seti ve bölüm listesidir.
  for (const path of [
    '/sigo',
    '/sigo/blog/2026',
    '/sigo/u/a%20b',
    '/sigo/-bad/x',
    '/sigo/u/a%3Cb',
    '/sigo/u/a/b/c/d/e/f',
  ]) {
    const r = await hit(path);
    expect(r.status === 200, `${path} -> 200 landing (got ${r.status} ${r.location || ''})`);
    expect(r.text.includes('data-app-path=""'), `${path} falls back to the generic landing`);
    expect(!r.text.includes('android-app://'), `${path} emits no android-app tag`);
  }
  // Benzer yazımlı yollar açılış sayfasını işgal etmez.
  const lookalike = await hit('/sigo-app/');
  expect(!lookalike.text.includes('data-app-path='), '/sigo-app/ is not the landing page');
  const known = await hit('/sigo/u/hello_world');
  expect(known.text.includes('data-app-path="u/hello_world"'), 'profile deep link keeps underscores and case');
  const post = await hit('/sigo/post/9f3a2b');
  expect(post.text.includes('data-app-path="post/9f3a2b"'), 'post deep link resolves');
  const legal = await hit('/sigo/legal/privacy');
  expect(legal.text.includes('data-app-path="legal/privacy"'), 'legal deep link resolves');
  const agency = await hit('/sigo/agency/invite/AB12');
  expect(agency.text.includes('data-app-path="agency/invite/AB12"'), 'agency deep link resolves');
  for (const [path, target] of [
    ['/sigo/task/8123', 'task/8123'],
    ['/sigo/chat/9d2f', 'chat/9d2f'],
    ['/sigo/private-photos/44', 'private-photos/44'],
    ['/sigo/u/@handle', ''],
  ]) {
    const r = await hit(path);
    expect(
      target ? r.text.includes(`data-app-path="${target}"`) : r.text.includes('data-app-path=""'),
      `${path} -> "${target || 'generic'}" (got ${r.text.match(/data-app-path="([^"]*)"/)?.[1]})`,
    );
  }

  // www paylaşım bağlantısı kanonik host'a döner, sorguyu korur.
  const www = await hitOn('www.sigochat.com', '/sigo/invite/CODE123?cid=friend');
  expect(www.status === 301, `www /sigo -> 301 (got ${www.status})`);
  expect((www.location || '') === 'https://sigochat.com/sigo/invite/CODE123?cid=friend', `www /sigo keeps query (got ${www.location})`);
}

console.log(failures.length ? `FAILED ${failures.length}/${checks}\n` + failures.join('\n') : `worker routing checks passed: ${checks}`);
process.exit(failures.length ? 1 : 0);
