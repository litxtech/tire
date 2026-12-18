// Partner application SEO pages: 4 programs × 17 languages
// Programs: agency, acquisition_agency, creator_agency, creator

import { getLanguage } from './languages/index.mjs';

const PROGRAMS = ['agency', 'acquisition_agency', 'creator_agency', 'creator'];

// Localized slugs for /apply/ root path
export const APPLY_SLUGS = {
  en: 'apply',
  tr: 'basvuru',
  es: 'solicitud',
  ar: 'apply',
  fil: 'apply',
  pt: 'candidatura',
  fr: 'candidature',
  de: 'bewerbung',
  ru: 'zayavka',
  hi: 'apply',
  id: 'apply',
  th: 'apply',
  ja: 'apply',
  ko: 'apply',
  zh: 'apply',
  ms: 'apply',
  fa: 'apply',
};

// Program slugs (shared across languages for simplicity)
const PROGRAM_SLUGS = {
  agency: 'agency',
  acquisition_agency: 'acquisition-agency',
  creator_agency: 'creator-agency',
  creator: 'creator',
};

// Localized page content per program
function getProgramContent(lang, program) {
  const labels = {
    agency: {
      en: { title: 'Sigo Agency Program — Apply Now', h1: 'Grow with Sigo Agency Program', intro: 'Build a business helping adults discover Sigo. Earn server-calculated commissions on creator revenue and user acquisition.', meta: 'Join the Sigo Agency Program: referral codes, creator management, verified payouts, and clear terms.' },
      tr: { title: 'Sigo Ajans Programı — Başvur', h1: 'Sigo Ajans Programı ile Büyü', intro: 'Yetişkinlere Sigo\'yu tanıtarak iş kur. Sunucu tarafından hesaplanan komisyonlarla kazan.', meta: 'Sigo Ajans Programı\'na katıl: referans kodları, yaratıcı yönetimi, doğrulanmış ödemeler.' },
      es: { title: 'Programa de Agencias Sigo — Solicita', h1: 'Crece con el Programa de Agencias Sigo', intro: 'Construye un negocio ayudando a adultos a descubrir Sigo. Gana comisiones calculadas por el servidor.', meta: 'Únete al Programa de Agencias Sigo: códigos de referido, gestión de creadores, pagos verificados.' },
      // ... other languages would follow same pattern
    },
    acquisition_agency: {
      en: { title: 'Sigo User Acquisition Agency — Apply', h1: 'Earn from User Acquisition', intro: 'Promote Sigo with approved campaigns and earn commissions on verified conversions.', meta: 'Join as a User Acquisition Agency: approved codes, server-calculated commissions, verified payouts.' },
      tr: { title: 'Sigo Kullanıcı Kazanım Ajansı — Başvur', h1: 'Kullanıcı Kazanımdan Kazan', intro: 'Sigo\'yu onaylı kampanyalarla tanıt, doğrulanmış dönüşümlerden komisyon kazan.', meta: 'Kullanıcı Kazanım Ajansı olarak katıl: onaylı kodlar, sunucu hesaplı komisyonlar.' },
    },
    creator_agency: {
      en: { title: 'Sigo Creator Management Agency — Apply', h1: 'Manage Creators, Earn Revenue Share', intro: 'Invite adult creators to Sigo and share their eligible earnings according to an approved plan.', meta: 'Become a Creator Management Agency: invite creators, share revenue, verified payouts.' },
      tr: { title: 'Sigo İçerik Üretici Ajansı — Başvur', h1: 'Üreticileri Yönet, Gelir Paylaş', intro: 'Yetişkin içerik üreticilerini Sigo\'ya davet et, onaylı plana göre kazançlarından pay al.', meta: 'İçerik Üretici Ajansı ol: üretici davet et, gelir paylaş, doğrulanmış ödemeler.' },
    },
    creator: {
      en: { title: 'Become a Sigo Creator — Apply Now', h1: 'Earn from 1-on-1 Video Calls', intro: 'No followers needed. Set your price per minute, accept calls when you\'re ready, and withdraw earnings.', meta: 'Apply to become a Sigo Creator: paid video calls, no follower requirement, verified payouts.' },
      tr: { title: 'Sigo İçerik Üreticisi Ol — Başvur', h1: 'Birebir Görüntülü Aramalardan Kazan', intro: 'Takipçi gerekmez. Dakika başına fiyatını belirle, hazır olduğunda aramaları kabul et, kazançlarını çek.', meta: 'Sigo İçerik Üreticisi olarak başvur: ücretli görüntülü aramalar, takipçi şartı yok.' },
    },
  };

  const langLabels = labels[program]?.[lang] || labels[program]?.en || { title: 'Sigo Application', h1: 'Apply', intro: 'Apply now.', meta: 'Apply to Sigo.' };
  return langLabels;
}

export function applyPages() {
  const pages = [];
  
  for (const langCode of Object.keys(APPLY_SLUGS)) {
    const lang = getLanguage(langCode);
    if (!lang) continue;
    
    const applySlug = APPLY_SLUGS[langCode];
    
    for (const program of PROGRAMS) {
      const programSlug = PROGRAM_SLUGS[program];
      const path = `/${langCode}/${applySlug}/${programSlug}/`;
      const content = getProgramContent(langCode, program);
      
      // Build hreflang cluster for this program across all languages
      const alternates = [];
      for (const otherLangCode of Object.keys(APPLY_SLUGS)) {
        const otherLang = getLanguage(otherLangCode);
        if (!otherLang) continue;
        const otherApplySlug = APPLY_SLUGS[otherLangCode];
        alternates.push({
          hreflang: otherLang.hreflang,
          path: `/${otherLangCode}/${otherApplySlug}/${programSlug}/`,
          language: otherLangCode,
        });
      }
      
      const enAlternate = alternates.find(a => a.language === 'en');
      
      pages.push({
        lang,
        htmlLang: lang.htmlLang,
        dir: lang.dir,
        type: 'apply',
        program,
        path,
        canonical: `https://sigochat.com${path}`,
        title: content.title,
        description: content.meta,
        h1: content.h1,
        intro: content.intro,
        data: { program, content },
        alternates,
        xDefault: enAlternate?.path || null,
        lastmod: '2026-12-17',
        priority: '0.8',
        changefreq: 'monthly',
      });
    }
  }
  
  return pages;
}

export function applyPageForPath(pathname) {
  const pages = applyPages();
  return pages.find(p => p.path === pathname) || null;
}
