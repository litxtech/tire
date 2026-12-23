import { absolute } from './config.mjs';

export const LOGO_IMAGE = {
  key: 'logo',
  title: 'Sigo Chat logo — 18+ private chat and video call app',
  src: '/assets/sigo-logo-round.png',
  width: 512,
  height: 512,
};

export const APP_IMAGES = [
  {
    key: 'discover',
    title: 'Sigo Chat app — discover people nearby',
    src: '/assets/sigo-app-discover.webp',
    width: 886,
    height: 1920,
  },
  {
    key: 'messages',
    title: 'Sigo Chat app — private messages screen',
    src: '/assets/sigo-app-messages.webp',
    width: 886,
    height: 1920,
  },
  {
    key: 'nearby',
    title: 'Sigo Chat app — nearby people profiles',
    src: '/assets/phone-discover.webp',
    width: 716,
    height: 1200,
  },
  {
    key: 'chat',
    title: 'Sigo Chat app — private chat with translation',
    src: '/assets/phone-chat.webp',
    width: 716,
    height: 1200,
  },
  {
    key: 'banner',
    title: 'Sigo Chat — 18+ social discovery, messaging and video calls',
    src: '/assets/og-sigo.jpg',
    width: 1200,
    height: 630,
  },
];

export const SHOWCASE_IMAGES = [LOGO_IMAGE, ...APP_IMAGES];

// Dedicated regional visual for the Türkiye country page (/tr/turkiye/).
// The base WebP keeps the public share filename and doubles as the page's
// Open Graph image; smaller variants are served responsively via srcset.
export const TURKIYE_PAGE_IMAGE = {
  key: 'turkiye',
  title: 'Türkiye Görüntülü Sohbet – SigoChat',
  alt: 'Türkiye’den insanlarla SigoChat üzerinden görüntülü sohbet.',
  caption:
    "Türkiye'nin dört bir yanından insanlarla SigoChat üzerinden görüntülü sohbet edin. İstanbul Boğazı manzarası eşliğinde yakınındaki profilleri keşfedin, özel mesajlaşın ve iki taraf da hazır olduğunda tek dokunuşla görüntülü aramaya geçin. SigoChat 18 yaş ve üzeri yetişkinlere özeldir; görüntülü arama yalnızca karşılıklı onayla başlar, engelleme ve bildirme araçları her zaman elinizin altındadır.",
  src: '/assets/turkiye-goruntulu-sohbet-sigochat.webp',
  width: 1254,
  height: 706,
  srcset: [
    { src: '/assets/turkiye-goruntulu-sohbet-sigochat-480.webp', width: 480 },
    { src: '/assets/turkiye-goruntulu-sohbet-sigochat-800.webp', width: 800 },
    { src: '/assets/turkiye-goruntulu-sohbet-sigochat.webp', width: 1254 },
  ],
  sizes: '(max-width: 848px) calc(100vw - 48px), 800px',
};

export function countryPageImage(country) {
  return country?.key === 'tr-turkiye' ? TURKIYE_PAGE_IMAGE : null;
}

export function imageUrlsForPage() {
  return SHOWCASE_IMAGES.map((image) => ({
    ...image,
    url: absolute(image.src),
  }));
}
