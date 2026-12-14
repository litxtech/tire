import { SITE, escapeXml, absolute } from './config.mjs';
import {
  homePages,
  featuresPages,
  faqPages,
  downloadPages,
  landingPages,
  countryPages,
  blogIndexPages,
  blogPostPages,
} from './routes.mjs';

// Cloudflare/Google limits: 50,000 URLs and 50 MB uncompressed per file.
// Every current sitemap is far below that; the chunk helper keeps future
// growth safe without changing public URLs.
const MAX_URLS = 45000;

export const SITEMAP_FILES = [
  { name: 'languages.xml', pages: () => homePages() },
  { name: 'pages.xml', pages: () => [...featuresPages(), ...faqPages(), ...downloadPages()] },
  { name: 'countries.xml', pages: () => countryPages() },
  { name: 'landing-pages.xml', pages: () => landingPages() },
  { name: 'blog.xml', pages: () => [...blogIndexPages(), ...blogPostPages()] },
];

function urlEntry(page) {
  const alternates = page.alternates
    .map(
      (alt) =>
        `    <xhtml:link rel="alternate" hreflang="${escapeXml(alt.hreflang)}" href="${escapeXml(absolute(alt.path))}"/>`,
    )
    .join('\n');
  const xDefault = page.xDefault
    ? `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(absolute(page.xDefault))}"/>`
    : '';
  return `  <url>
    <loc>${escapeXml(page.canonical)}</loc>
    <lastmod>${escapeXml(page.lastmod)}</lastmod>
    <changefreq>${escapeXml(page.changefreq)}</changefreq>
    <priority>${escapeXml(page.priority)}</priority>
${alternates}${xDefault}
  </url>`;
}

export function buildUrlset(pages) {
  if (pages.length > MAX_URLS) {
    throw new Error(`Sitemap too large: ${pages.length} URLs (max ${MAX_URLS})`);
  }
  const seen = new Set();
  for (const page of pages) {
    if (seen.has(page.canonical)) throw new Error(`Duplicate sitemap URL: ${page.canonical}`);
    seen.add(page.canonical);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${pages.map(urlEntry).join('\n')}
</urlset>
`;
}

export function buildSitemapIndex() {
  const entries = SITEMAP_FILES.map(
    (file) => `  <sitemap>
    <loc>${escapeXml(absolute(`/sitemaps/${file.name}`))}</loc>
    <lastmod>${escapeXml(SITE.lastmod)}</lastmod>
  </sitemap>`,
  ).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</sitemapindex>
`;
}

export function sitemapXml(name) {
  const file = SITEMAP_FILES.find((entry) => entry.name === name);
  if (!file) return null;
  return buildUrlset(file.pages());
}

// Chunking helper for a single logical sitemap that exceeds MAX_URLS.
export function chunkPages(pages) {
  if (pages.length <= MAX_URLS) return [pages];
  const chunks = [];
  for (let i = 0; i < pages.length; i += MAX_URLS) chunks.push(pages.slice(i, i + MAX_URLS));
  return chunks;
}

export function robotsTxt() {
  return `# Sigo — robots.txt
# Crawling rules only. Private data is protected by authentication and
# server-side authorization, never by this file.

User-agent: *
Allow: /
Disallow: /app/
Disallow: /app
Disallow: /api/
Disallow: /admin/
Disallow: /account/
Disallow: /messages/
Disallow: /checkout/

Sitemap: ${absolute('/sitemap.xml')}
`;
}
