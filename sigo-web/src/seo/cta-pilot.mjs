// ---------------------------------------------------------------------------
// CTA pilotu — 5 sayfalık indirme çubuğu denemesi.
//
// Sayfalar ilk-parti ölçümle (visitor_events, son 7 gün, bot filtreli) seçildi:
// en çok oturma alan, ticari niyetli landing sayfaları. Ana sayfa ve /download/
// zaten güçlü bir indirme bölümüyle açıldığı için pilot dışında.
//
// Ölçüm iki yandan okunur:
//   1) GA4 `download_click` + cta_slot=dock (public/seo.js)
//   2) Play Console kampanya raporu — utm_content sayfa slug'ı, bağlantıdaki
//      `referrer` parametresi Play Install Referrer'a kadar taşınır.
// Pilot ilerlerse dil/URL kitlesi büyütülür; şimdilik kopya 4 dilde, diğerleri
// İngilizce'ye düşer.
// ---------------------------------------------------------------------------

export const CTA_PILOT_PAGES = [
  '/en/tigo-alternative/',
  '/es/videollamada-1v1/',
  '/ar/tigo-badil/',
  '/tr/goruntulu-sohbet/',
  '/ar/afdal-tatbiqat-dardasha-alfidyv/',
];

const PILOT_SET = new Set(CTA_PILOT_PAGES);

export const DOCK_COPY = {
  en: { title: 'Download the Sigo app', sub: 'Free · 18+ · iOS & Android' },
  tr: { title: 'Sigo uygulamasını indir', sub: 'Ücretsiz · 18+ · iOS & Android' },
  es: { title: 'Descarga la app de Sigo', sub: 'Gratis · 18+ · iOS y Android' },
  ar: { title: 'حمّل تطبيق Sigo', sub: 'مجاني · +18 · iOS وAndroid' },
};

export function isCtaPilotPage(page) {
  return Boolean(page && page.path && PILOT_SET.has(page.path));
}

export function isCtaPilotPath(path) {
  return PILOT_SET.has(String(path || ''));
}

export function dockCopy(langCode) {
  return DOCK_COPY[langCode] || DOCK_COPY.en;
}
