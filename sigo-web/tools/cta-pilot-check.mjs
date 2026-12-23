// CTA pilotu doğrulaması: mağaza bağlantıları (UTM/referrer), pilot çubuğu,
// app-card dışlama, RTL kopya ve CSP style-hash uygunluğu.
// Çalıştır: node tools/cta-pilot-check.mjs
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import worker from '../src/worker.js';
import { resolvePath } from '../src/seo/routes.mjs';
import { renderPage } from '../src/seo/render.mjs';
import { INLINE_HEAD_CSS, INLINE_HEAD_CSS_HASH } from '../src/seo/inline-css.mjs';
import { storeLinks, ctaSlug, ASSET_VERSION } from '../src/seo/config.mjs';
import { CTA_PILOT_PAGES, DOCK_COPY } from '../src/seo/cta-pilot.mjs';

let checks = 0;
const ok = (cond, msg) => {
  checks += 1;
  assert.ok(cond, msg);
};
const eq = (a, b, msg) => {
  checks += 1;
  assert.equal(a, b, msg);
};

const assets = {
  async fetch() {
    return new Response('no asset', { status: 404, headers: { 'content-type': 'text/plain' } });
  },
};
const env = { ASSETS: assets };

async function hit(path, headers = {}) {
  const response = await worker.fetch(
    new Request(`https://sigochat.com${path}`, { method: 'GET', headers: { accept: 'text/html', ...headers } }),
    env,
    { waitUntil() {} },
  );
  return { status: response.status, text: await response.text(), headers: response.headers };
}

const decode = (s) => s.replace(/&amp;/g, '&');

// ---------------------------------------------------------------------------
// A) storeLinks helper'ı
// ---------------------------------------------------------------------------
{
  const links = storeLinks({ medium: 'seo_landing', content: '/tr/goruntulu-sohbet/' });
  ok(links.play.startsWith('https://play.google.com/store/apps/details?id=com.sigo.litxtech&'), 'A1 play base + &');
  ok(links.appStore.startsWith('https://apps.apple.com/app/sigo-video-call/id6845802520?'), 'A2 appstore base + ?');
  ok(links.play.includes('utm_source=sigochat'), 'A3 utm_source');
  ok(links.play.includes('utm_medium=seo-landing'), 'A4 medium slugified: ' + links.play);
  ok(links.play.includes('utm_content=tr-goruntulu-sohbet'), 'A5 content slug: ' + links.play);
  const referrer = decode(links.play).match(/[?&]referrer=([^&]+)/)[1];
  ok(referrer.startsWith('utm_source%3Dsigochat%26utm_medium%3Dseo-landing'), 'A6 referrer double-encoded: ' + referrer);
  ok(referrer.includes('%26utm_content%3Dtr-goruntulu-sohbet'), 'A7 referrer carries content');
  ok(!links.play.includes('utm_content=&') && !links.play.endsWith('utm_content='), 'A8 no empty content leak');
  eq(ctaSlug('Türkiye Şehir İçi Sohbet'), 'turkiye-sehir-ici-sohbet', 'A9 transliteration');
  eq(ctaSlug('///'), 'site', 'A10 empty slug fallback');
  const fallback = storeLinks();
  ok(fallback.play.includes('utm_content=site') && fallback.play.includes('utm_medium=seo'), 'A11 defaults');
  // Bağlantı uzunluğu: Play referrer sınırı bol, yine de makul mü kontrol edelim.
  ok(links.play.length < 400, `A12 play url length ${links.play.length} < 400`);
}

// ---------------------------------------------------------------------------
// B) Pilot sayfalar: çubuk var, kart yok, utm'li bağlantılar
// ---------------------------------------------------------------------------
const pilotHtml = {};
for (const path of CTA_PILOT_PAGES) {
  const page = resolvePath(path);
  ok(page && page.type !== '404', `B1 pilot ${path} resolves to a real page`);
  const { html } = renderPage(page);
  pilotHtml[path] = html;
  ok(html.includes('data-cta-dock'), `B2 ${path} renders the dock`);
  ok(!html.includes('data-app-card'), `B3 ${path} suppresses the floating card`);
  ok(html.includes('data-cta-slot="dock"'), `B4 ${path} dock is slotted for GA`);
  const langCode = path.split('/')[1];
  const copy = DOCK_COPY[langCode] || DOCK_COPY.en;
  ok(html.includes(decode(`>${copy.title}<`)), `B5 ${path} uses ${langCode} copy`);
  const play = decode(html).match(/class="cta-dock-btn cta-dock-btn--play" href="([^"]+)"/)[1];
  ok(play.includes('utm_content=' + ctaSlug(path)), `B6 ${path} play url carries page slug`);
  ok(play.includes('&referrer='), `B7 ${path} play url carries install referrer`);
}
{
  const ar = pilotHtml['/ar/tigo-badil/'];
  ok(ar.includes('dir="rtl"'), 'B8 arabic page stays RTL');
  ok(ar.includes(DOCK_COPY.ar.title), 'B9 arabic dock copy present');
}

// ---------------------------------------------------------------------------
// C) Pilot dışı sayfa: kart durur, gövde CTA'ları utm'lenmiş
// ---------------------------------------------------------------------------
{
  const home = renderPage(resolvePath('/tr/')).html;
  ok(home.includes('data-app-card'), 'C1 non-pilot page keeps the app card');
  ok(!home.includes('data-cta-dock'), 'C2 non-pilot page has no dock');
  ok(!/href="https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.sigo\.litxtech"/.test(home), 'C3 no bare play link left');
  ok(home.includes('utm_content=tr'), 'C4 body store buttons carry page utm_content');
  const help = renderPage(resolvePath('/tr/rehberler/sigo-nedir-ne-ise-yarar/')).html;
  ok(help.includes('utm_medium=seo-landing') || help.includes('utm_medium=seo-post') || help.includes('utm_medium=seo'), 'C5 help page utm medium by page type');
}

// ---------------------------------------------------------------------------
// D) Canlı Worker zinciri: CSP hash'i inline CSS ile birebir
// ---------------------------------------------------------------------------
const source = readFileSync(new URL('../public/seo.css', import.meta.url), 'utf8');
ok(source.includes('.cta-dock'), 'D0 seo.css source has the dock rules');
ok(INLINE_HEAD_CSS.includes('.cta-dock'), 'D1 inlined CSS has the dock rules');
eq(INLINE_HEAD_CSS_HASH, createHash('sha256').update(INLINE_HEAD_CSS).digest('base64'), 'D2 inline hash is current');

const pilot = CTA_PILOT_PAGES[0];
const res = await hit(pilot);
eq(res.status, 200, `D3 ${pilot} serves 200`);
const csp = res.headers.get('content-security-policy') || '';
ok(csp.includes(`'sha256-${INLINE_HEAD_CSS_HASH}'`), 'D4 CSP allows the rebuilt inline style');
const styleTag = res.text.match(/<style>([\s\S]*?)<\/style>/)[1];
eq(createHash('sha256').update(styleTag).digest('base64'), INLINE_HEAD_CSS_HASH, 'D5 hashed style equals the shipped style');
ok(res.text.includes('data-cta-dock'), 'D6 worker-rendered pilot has the dock');
ok(res.text.includes(`/seo.js?v=${ASSET_VERSION}`), 'D7 seo.js cache-busted with ASSET_VERSION');

const other = await hit('/tr/');
eq(other.status, 200, 'D8 non-pilot page serves 200');
ok(other.text.includes('data-app-card') && !other.text.includes('data-cta-dock'), 'D9 card/dock exclusivity holds through the worker');

// 404 bağlantıları da utm'siz kalmamalı.
const missing = await hit('/tr/olmayan-bir-sayfa-9999/');
ok(missing.status === 404, 'D10 unknown path still 404');
ok(!/href="https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.sigo\.litxtech"/.test(missing.text), 'D11 404 store links are tagged too');

// ---------------------------------------------------------------------------
// E) Geniş render dumanı: her sayfa tipinden örnekler + utm disiplini
// ---------------------------------------------------------------------------
{
  const { allPages } = await import('../src/seo/routes.mjs');
  const pages = allPages();
  const byType = new Map();
  for (const page of pages) {
    const bucket = byType.get(page.type) || [];
    if (bucket.length < 25) bucket.push(page);
    byType.set(page.type, bucket);
  }
  const sample = [...byType.values()].flat();
  let bare = 0;
  let storeLinksSeen = 0;
  for (const page of sample) {
    const { html } = renderPage(page);
    ok(html.length > 4000, `E1 rendered ${page.path}`);
    ok(!html.includes('${'), `E2 no unescaped template in ${page.path}`);
    ok(!/>undefined<|>NaN<|undefined"/.test(html), `E3 no undefined/NaN text in ${page.path}`);
    for (const match of html.matchAll(/href="(https:\/\/play\.google\.com[^"]*)"/g)) {
      storeLinksSeen += 1;
      if (!decode(match[1]).includes('utm_source=sigochat')) bare += 1;
    }
    // Pilot sayfalar dışında çubuk çıkmamalı.
    if (!CTA_PILOT_PAGES.includes(page.path)) {
      ok(!html.includes('data-cta-dock'), `E4 no dock outside the pilot: ${page.path}`);
    }
  }
  eq(bare, 0, `E5 every Play link carries utm (${storeLinksSeen} links checked)`);
  ok(storeLinksSeen >= sample.length, `E6 sample has store links everywhere (${storeLinksSeen})`);
  console.log(`Rendered sample: ${sample.length} pages across ${byType.size} types`);
}

console.log(`CTA pilot checks passed: ${checks}`);
console.log(`Pilot pages: ${CTA_PILOT_PAGES.join(', ')}`);
