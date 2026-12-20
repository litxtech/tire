// Bump when /seo.js, /world-clock.js, /activity.js, /main.js or static HTML
// asset references change; cached with a one-year immutable lifetime.
export const ASSET_VERSION = '20261220a';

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
  logo: 'https://sigochat.com/assets/apple-touch-icon.png',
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
