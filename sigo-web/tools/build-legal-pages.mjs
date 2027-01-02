// Builds sigo-web legal HTML pages from the canonical markdown sources in
// .tmp/legal-src/<slug>/<locale>.md so that the website and the in-app legal
// CMS (legal_policies / legal_policy_translations) always carry identical text.
//
// Usage: node sigo-web/tools/build-legal-pages.mjs
// Config: .tmp/legal-src/_meta.json — per slug: { sort, out: {en, tr}, meta: {en:{title,desc,h1,heroSub,updated}, tr:{...}} }

import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'sigo-web';
const SRC = '.tmp/legal-src';
const meta = JSON.parse(fs.readFileSync(`${SRC}/_meta.json`, 'utf8'));
const shells = {
  en: {
    pre: fs.readFileSync(`${ROOT}/tools/legal-shells/en.pre.html`, 'utf8'),
    post: fs.readFileSync(`${ROOT}/tools/legal-shells/en.post.html`, 'utf8'),
  },
  tr: {
    pre: fs.readFileSync(`${ROOT}/tools/legal-shells/tr.pre.html`, 'utf8'),
    post: fs.readFileSync(`${ROOT}/tools/legal-shells/tr.post.html`, 'utf8'),
  },
};

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function inline(text) {
  let out = esc(text);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => {
    const safe = /^(https?:|mailto:|\/)/i.test(u);
    const ext = /^https?:/i.test(u);
    return safe
      ? `<a href="${u}"${ext ? ' target="_blank" rel="noopener"' : ''}>${t}</a>`
      : t;
  });
  return out;
}

// Paragraphs whose bold lead-in matches one of these markers become .callout boxes,
// mirroring the visual design of the hand-built pages.
const CALLOUT = /^(Responsible compan|Language note|The short version|Sorumlu firm|Dil notu|Kısa özet|Özet:)/i;

function mdToHtml(md) {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let para = [];
  let list = null; // { kind: 'ul'|'ol', items: string[] }
  const flushPara = () => {
    if (!para.length) return;
    const text = inline(para.join(' '));
    if (CALLOUT.test(text.replace(/<[^>]+>/g, '').trim())) {
      out.push(`        <div class="callout">\n          ${text}\n        </div>`);
    } else {
      out.push(`        <p>${text}</p>`);
    }
    para = [];
  };
  const flushList = () => {
    if (!list) return;
    out.push(
      `        <${list.kind}>\n` +
        list.items.map((i) => `          <li>${inline(i)}</li>`).join('\n') +
        `\n        </${list.kind}>`
    );
    list = null;
  };
  const flush = () => {
    flushPara();
    flushList();
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const h = /^(#{2,4})\s+(.+)$/.exec(line);
    if (h) {
      flush();
      const lvl = Math.min(h[1].length, 4);
      out.push(`        <h${lvl}>${inline(h[2])}</h${lvl}>`);
      continue;
    }
    if (/^([-*_])\1{2,}$/.test(line)) {
      flush();
      out.push('        <hr>');
      continue;
    }
    const ul = /^[-*+]\s+(.+)$/.exec(line);
    if (ul) {
      flushPara();
      if (list && list.kind !== 'ul') flushList();
      list = list || { kind: 'ul', items: [] };
      list.items.push(ul[1]);
      continue;
    }
    const ol = /^\d{1,3}[.)]\s+(.+)$/.exec(line);
    if (ol) {
      flushPara();
      if (list && list.kind !== 'ol') flushList();
      list = list || { kind: 'ol', items: [] };
      list.items.push(ol[1]);
      continue;
    }
    const q = /^>\s?(.*)$/.exec(line);
    if (q) {
      flushList();
      para.push(q[1]);
      continue;
    }
    flushList();
    para.push(line);
  }
  flush();
  return out.join('\n');
}

function buildPage(slug, locale, cfg) {
  const md = fs.readFileSync(`${SRC}/${slug}/${locale}.md`, 'utf8');
  const body = mdToHtml(md);
  const m = cfg.meta[locale];
  let pre = shells[locale].pre;
  const url = `https://sigochat.com/${cfg.out[locale].replace(/\.html$/, '')}`;
  const alt = `https://sigochat.com/${cfg.out[locale === 'en' ? 'tr' : 'en'].replace(/\.html$/, '')}`;
  const set = (re, val) => {
    if (!re.test(pre)) throw new Error(`shell pattern missing in ${locale} pre for ${slug}: ${re}`);
    pre = pre.replace(re, val);
  };
  set(/<title>[^<]*<\/title>/, `<title>${esc(m.title)} — Sigo</title>`);
  set(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(m.desc)}">`);
  set(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">`);
  set(
    /<link rel="alternate" hreflang="en" href="[^"]*">/,
    `<link rel="alternate" hreflang="en" href="${locale === 'en' ? url : alt}">`
  );
  set(
    /<link rel="alternate" hreflang="tr" href="[^"]*">/,
    `<link rel="alternate" hreflang="tr" href="${locale === 'tr' ? url : alt}">`
  );
  set(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(m.title)} — Sigo">`);
  set(
    /<meta property="og:description" content="[^"]*">/,
    `<meta property="og:description" content="${esc(m.desc)}">`
  );
  set(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${url}">`);
  // hero: kicker / h1 / subtitle block
  const heroRe =
    /(<p class="kicker">)[^<]*(<\/p>\s*<h1>)[^<]*(<\/h1>\s*<p>)[^<]*(<\/p>)/;
  set(heroRe, `$1${esc(m.kicker)}$2${esc(m.h1)}$3${esc(m.heroSub)}$4`);

  const ld = JSON.stringify(
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: m.title,
      description: m.desc,
      inLanguage: locale,
      dateModified: m.updatedIso,
      url,
      publisher: {
        '@type': 'Organization',
        name: 'LITXTECH LTD',
        url: 'https://www.litxtech.com',
        address: {
          '@type': 'PostalAddress',
          streetAddress: '71-75 Shelton Street, Covent Garden',
          addressLocality: 'London',
          postalCode: 'WC2H 9JQ',
          addressCountry: 'GB',
        },
      },
    },
    null,
    0
  );
  const ldBlock = `        <script type="application/ld+json">${ld}</script>\n`;

  const metaLine =
    locale === 'en'
      ? `        <p class="meta">Last updated: ${m.updated}. Sigo is for adults 18 and over. See also our <a href="/legal">Legal &amp; policies</a> page.</p>`
      : `        <p class="meta">Son güncelleme: ${m.updated}. Sigo yalnızca 18 yaş ve üzeri içindir. Diğer politikalar için <a href="/legal/tr">Hukuki</a> sayfasına bakın.</p>`;

  const html = pre + body + '\n' + metaLine + '\n      ' + ldBlock + shells[locale].post;
  const outBase = process.env.LEGAL_OUT_DIR || `${ROOT}/public`;
  const target = `${outBase}/${cfg.out[locale]}`;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, html, { encoding: 'utf8', newline: '\n' });
  console.log('wrote', target, html.length, 'bytes');
}

let count = 0;
for (const [slug, cfg] of Object.entries(meta)) {
  for (const locale of ['en', 'tr']) {
    if (!cfg.out[locale] || !fs.existsSync(`${SRC}/${slug}/${locale}.md`)) continue;
    buildPage(slug, locale, cfg);
    count++;
  }
}
console.log('pages built:', count);
console.log("built", count, "legal pages");
