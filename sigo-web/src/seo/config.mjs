// Bump when /seo.js, /world-clock.js, /activity.js, /main.js or static HTML
// asset references change; cached with a one-year immutable lifetime.
export const ASSET_VERSION = '20261223b';

export const SITE = {
  origin: 'https://sigochat.com',
  name: 'Sigo',
  brand: 'Sigo Chat',
  legalName: 'LITXTECH LTD',
  email: 'support@litxtech.com',
  locale: 'en',
  themeColor: '#0a0510',
  ogImage: 'https://sigochat.com/assets/og-sigo.jpg',
  ogImageWidth: 1200,
  ogImageHeight: 630,
  logo: 'https://sigochat.com/assets/sigo-logo-round.png',
  lastmod: '2026-12-18',
  appStore: 'https://apps.apple.com/app/sigo-video-call/id6845802520',
  playStore: 'https://play.google.com/store/apps/details?id=com.sigo.litxtech',
  privacy: '/legal/privacy',
  terms: '/legal/terms',
  childSafety: '/legal/child-safety',
  deleteAccount: '/legal/delete-account',
  cashback: '/legal/cashback',
  agency: '/legal/agency',
  support: '/contact',
  // Optional analytics IDs. Leave empty until the property exists.
  // The consent-aware loader in /seo.js only activates when an ID is set.
  analytics: {
    ga4: 'G-JR3G6BCK5Q',
    gtm: '',
    // Yandex Metrica counter number. Leave empty until the counter exists.
    metrica: '',
  },
  consentVersion: '2026-12',
  // Search-engine ownership tokens are public meta tags, never secrets.
  // Add a token here when a webmaster account issues one, deploy, then verify.
  verification: {
    google: '',
    bing: '',
    yandex: '5f0e9036179cd866',
  },
};

export const STORE_LINKS = {
  googlePlay: {
    href: SITE.playStore,
    label: 'Google Play',
    small: 'Get it on',
  },
  appStore: {
    href: SITE.appStore,
    label: 'App Store',
    small: 'Download on the',
  },
};

// ---------------------------------------------------------------------------
// Mağaza bağlantısı ölçümü (UTM + Play install referrer)
//
// Play Store, `referrer` parametresindeki utm çiftlerini hem Play Console
// kampanya raporlarına hem de uygulamanın okuyabileceği Install Referrer
// kaydına taşır. App Store bu parametreleri yok sayar ama bağlantıyı bozmaz;
// orada ölçüm GA4 `download_click` üzerinden yapılır.
// ---------------------------------------------------------------------------
export const CAMPAIGN = {
  source: 'sigochat',
  medium: 'seo',
  campaign: 'store_cta',
};

const TRANSLIT = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u', ê: 'e' };

/** Play Console / GA4 raporlarında okunabilir, kısa ASCII slug üretir. */
export function ctaSlug(value, max = 48) {
  const text = String(value ?? '')
    .toLowerCase()
    // 'İ' → 'i̇' gibi birleşik işaretleri ayıklayıp tek karaktere indiririz.
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split('')
    .map((ch) => TRANSLIT[ch] ?? ch)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return (text || 'site').slice(0, max).replace(/-+$/g, '') || 'site';
}

export function utmQuery({ medium = CAMPAIGN.medium, campaign = CAMPAIGN.campaign, content = '' } = {}) {
  const parts = [
    `utm_source=${encodeURIComponent(CAMPAIGN.source)}`,
    `utm_medium=${encodeURIComponent(ctaSlug(medium, 24))}`,
    `utm_campaign=${encodeURIComponent(ctaSlug(campaign, 32))}`,
  ];
  // utm_content her zaman dolu: Play Console kampanya raporlarında boş içerik,
  // içeriği olmayan tüm tıklamaları tek torbaya koyuyor.
  parts.push(`utm_content=${encodeURIComponent(ctaSlug(content, 48))}`);
  return parts.join('&');
}

/** Sayfa bağlamından utm'li Play / App Store bağlantılarını üretir. */
export function storeLinks(ctx = {}) {
  const qs = utmQuery(ctx);
  const joiner = (url) => (url.includes('?') ? '&' : '?');
  return {
    play: `${SITE.playStore}${joiner(SITE.playStore)}${qs}&referrer=${encodeURIComponent(qs)}`,
    appStore: `${SITE.appStore}${joiner(SITE.appStore)}${qs}`,
    utm: qs,
    content: ctaSlug(ctx.content || 'site', 48),
    medium: ctaSlug(ctx.medium || CAMPAIGN.medium, 24),
  };
}

export function absolute(path = '/') {
  if (/^https?:\/\//i.test(path)) return path;
  return `${SITE.origin}${path.startsWith('/') ? path : `/${path}`}`;
}

export function escapeXml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
