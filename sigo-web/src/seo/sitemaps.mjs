import { SITE, escapeXml, absolute } from './config.mjs';
import { imageUrlsForPage, countryPageImage } from './media.mjs';
import {
  homePages,
  featuresPages,
  faqPages,
  downloadPages,
  landingPages,
  countryPages,
  cityPages,
  countryTopicPages,
  blogIndexPages,
  blogPostPages,
  worldClockHubPages,
  applyPages,
  refundPolicyPages,
  aboutPages,
  legalPages,
  identityPages,
  announcementSitemapPages,
  agencyLocalPages,
} from './routes.mjs';
import { partnerPages } from './partners.mjs';

// Cloudflare/Google limits: 50,000 URLs and 50 MB uncompressed per file.
// Every current sitemap is far below that; the chunk helper keeps future
// growth safe without changing public URLs.
const MAX_URLS = 45000;

export const SITEMAP_FILES = [
  { name: 'languages.xml', pages: () => homePages() },
  { name: 'pages.xml', pages: () => [...featuresPages(), ...faqPages(), ...downloadPages(), ...refundPolicyPages(), ...aboutPages(), ...legalPages()] },
  { name: 'countries.xml', pages: () => countryPages() },
  { name: 'cities.xml', pages: () => cityPages() },
  { name: 'country-topics.xml', pages: () => countryTopicPages() },
  { name: 'landing-pages.xml', pages: () => landingPages() },
  { name: 'world-time.xml', pages: () => worldClockHubPages() },
  { name: 'blog.xml', pages: () => [...blogIndexPages(), ...blogPostPages()] },
  { name: 'announcements.xml', pages: () => announcementSitemapPages(), listed: () => announcementSitemapPages().length > 0 },
  { name: 'apply.xml', pages: () => applyPages() },
  { name: 'global-partners.xml', pages: () => partnerPages() },
  { name: 'identities.xml', pages: () => identityPages() },
  { name: 'agency-local.xml', pages: () => agencyLocalPages() },
];

const ALL_IMAGES_PAGE_TYPES = new Set(['home', 'features', 'download']);
const TWO_IMAGES_PAGE_TYPES = new Set(['landing']);
const ONE_IMAGE_PAGE_TYPES = new Set(['blog', 'post', 'faq', 'worldHub', 'apply', 'partner', 'about']);

function sitemapImagesForPage(page) {
  const images = imageUrlsForPage();
  if (ALL_IMAGES_PAGE_TYPES.has(page.type)) return images;
  if (TWO_IMAGES_PAGE_TYPES.has(page.type)) return images.filter((image) => image.key === 'banner' || image.key === 'discover');
  if (ONE_IMAGE_PAGE_TYPES.has(page.type)) return images.filter((image) => image.key === 'banner');
  if (page.type === 'country') {
    const regionalImage = countryPageImage(page.data);
    return regionalImage ? [{ ...regionalImage, url: absolute(regionalImage.src) }] : [];
  }
  if (page.type === 'announcement' && page.data && page.data.cover_image_url) {
    return [{ url: page.data.cover_image_url, title: page.data.title || SITE.brand, caption: page.data.cover_image_alt || page.data.title || SITE.brand }];
  }
  return [];
}

function imageEntries(page) {
  const images = sitemapImagesForPage(page);
  if (!images.length) return '';
  return images
    .map(
      (image) =>
        `    <image:image>
      <image:loc>${escapeXml(image.url)}</image:loc>
      <image:title>${escapeXml(image.title)}</image:title>
      <image:caption>${escapeXml(image.caption || image.title)}</image:caption>
    </image:image>`,
    )
    .join('\n');
}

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
  const imageXml = imageEntries(page);
  return `  <url>
    <loc>${escapeXml(page.canonical)}</loc>
    <lastmod>${escapeXml(page.lastmod)}</lastmod>
    <changefreq>${escapeXml(page.changefreq)}</changefreq>
    <priority>${escapeXml(page.priority)}</priority>
${alternates}${xDefault}
${imageXml}
  </url>`.replace(/\n\n  <\/url>/, '\n  </url>');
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
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${pages.map(urlEntry).join('\n')}
</urlset>
`;
}

function latestLastmod(pages) {
  return pages.reduce((max, page) => (page.lastmod > max ? page.lastmod : max), SITE.lastmod);
}

export function buildSitemapIndex() {
  const entries = SITEMAP_FILES.filter((file) => !file.listed || file.listed()).map((file) => {
    const lastmod = latestLastmod(file.pages());
    return `  <sitemap>
    <loc>${escapeXml(absolute(`/sitemaps/${file.name}`))}</loc>
    <lastmod>${escapeXml(lastmod)}</lastmod>
  </sitemap>`;
  }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</sitemapindex>
`;
}

export function sitemapXml(name) {
  const file = SITEMAP_FILES.find((entry) => entry.name === name);
  if (!file) return null;
  if (file.listed && !file.listed()) return null;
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
