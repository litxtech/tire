// Partner application SEO pages: 4 programs × 3 localized languages.
// Programs: agency, acquisition_agency, creator_agency, creator
//
// The application form itself (APPLY_FORM_COPY in render.mjs) and the program
// copy exist in English, Turkish and Spanish. The other fourteen locales used to
// publish an English form under a foreign URL with identical title, h1 and meta
// description, which Search Console reported as duplicate content and never
// crawled. Those URLs are now served once, in a language that matches the page,
// and the old locale paths 301 to the English program page (applyRedirectTarget).

import { getLanguage } from './languages/index.mjs';

export const PROGRAMS = ['agency', 'acquisition_agency', 'creator_agency', 'creator'];

// Languages with a localized form and page copy.
export const APPLY_LANGUAGES = ['en', 'tr', 'es'];

// Localized slugs for the /apply/ root segment. Only APPLY_LANGUAGES publish
// pages; the rest exist so historical links can be redirected.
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
export const PROGRAM_SLUGS = {
  agency: 'agency',
  acquisition_agency: 'acquisition-agency',
  creator_agency: 'creator-agency',
  creator: 'creator',
};

const APPLY_UPDATED = '2026-12-20';

// Rich SEO content for the main Agency Program application page (the page the
// header "Agency Application" link opens). Turkish, English and Spanish are
// localized; other languages fall back to English like the rest of the page.
const AGENCY_COPY = {
  en: {
    title: 'Sigo Agency Application — Join the Agency Program',
    h1: 'Sigo Agency Application',
    intro:
      'Apply to the Sigo Agency Program. Fill in the form below and our team will review your application and share the verification steps, agency model and commission plan with you.',
    meta: 'Sigo agency application: apply as a user acquisition or creator management agency. Approved referral codes, server-calculated commission and verified payouts.',
    quickFacts: ['Free to apply', '18+ platform', 'Server-calculated commission', 'Verified payouts'],
    stepsTitle: 'How to apply to the Sigo Agency Program',
    steps: [
      { h: 'Fill in the form', p: 'Enter your name, agency name, WhatsApp and Telegram, answer three short questions and add a selfie plus a full body photo.' },
      { h: 'Submit your application', p: 'Send the form; you will receive an application reference and our team starts the review.' },
      { h: 'Complete verification', p: 'We check business details and at least one verified owner before an agency can earn or withdraw.' },
      { h: 'Get set up', p: 'Approved agencies receive referral-code or creator-management setup, written terms and a payout-process walkthrough.' },
    ],
    sections: [
      {
        h: 'What is the Sigo Agency Program?',
        p: 'The Sigo Agency Program is designed for businesses and individuals who grow Sigo, an 18+ private chat and optional video-call app, through approved channels. There are two agency models: user acquisition agencies promote Sigo with approved referral codes and campaigns, while creator management agencies represent adult creators and manage them under a written plan. Both models use the same verification, commission and payout system.',
      },
      {
        h: 'Who can apply?',
        p: 'Businesses or individuals who can legally operate in their country can apply. The form asks for contact details, country and city, your agency model and optional company details. During review we verify the business and at least one verified owner. Approval is discretionary and agencies must follow advertising, consumer-protection, sanctions and anti-fraud laws.',
      },
      {
        h: 'How commission and payouts work',
        p: 'Commission is calculated on the server from recorded eligible transactions under an approved plan. Rates can vary by country, campaign, agency model and revenue type; changes never apply retroactively, and screenshots or verbal promises do not change the plan. The ledger is append-only: refunds, chargebacks and corrections appear as new entries instead of rewriting history. Verified agencies request payouts to a verified destination; the amount is reserved, reviewed by finance and marked paid only when the payment is actually sent. Methods, minimums and currencies vary by country.',
      },
      {
        h: 'Rules and safe growth',
        p: 'Fake accounts, bots, self-referral, spam, undisclosed paid sign-ups and targeting minors are prohibited, and serious violations can end participation. Sigo is strictly for adults aged 18 and over. Sigo does not guarantee fixed income; earnings depend on eligibility, verified conversions, your approved plan and payout review.',
      },
    ],
    faqTitle: 'Sigo Agency Application FAQ',
    faqs: [
      {
        q: 'How do I apply to the Sigo Agency Program?',
        a: 'Complete the agency application form on this page: first and last name, agency name, WhatsApp and Telegram, three short questions, plus a selfie and a full body photo. Our team reviews it and contacts you on WhatsApp or Telegram, or by email if you left one.',
      },
      {
        q: 'Who can apply for the Sigo Agency Program?',
        a: 'Businesses or individuals that can legally operate in their country. Verification requires business details and at least one verified owner, and approval is discretionary.',
      },
      {
        q: 'Is there a fee to apply?',
        a: 'No. The Sigo agency application is free. We never ask for a payment to apply or to be reviewed; ignore any unofficial payment requests.',
      },
      {
        q: 'How long does the review take?',
        a: 'Applications are usually reviewed within a few business days. If something is missing, our team messages you on WhatsApp or Telegram with the details needed to continue.',
      },
      {
        q: 'How is agency commission calculated?',
        a: 'Commission is calculated on the server from recorded eligible transactions using the method and rate in your approved agency plan. Changes are not retroactive.',
      },
      {
        q: 'How do agency payouts work?',
        a: 'Verified agencies request a payout to a verified destination. The amount is reserved, reviewed by finance and marked paid once the payment is sent; supported methods, minimums and currencies vary by country.',
      },
    ],
  },
  tr: {
    title: 'Sigo Ajans Başvuru — Ajans Programına Katıl',
    h1: 'Sigo Ajans Başvurusu',
    intro:
      'Sigo Ajans Programı’na katılmak için başvuru formunu doldur. Başvurun incelendikten sonra doğrulama adımları, ajans modelin ve komisyon planı seninle paylaşılır.',
    meta: 'Sigo Ajans Başvuru formunu doldur: kullanıcı kazanımı veya içerik üretici yönetimi ajansı olarak başvur; onaylı kod, sunucu hesaplı komisyon ve doğrulanmış ödeme.',
    quickFacts: ['Ücretsiz başvuru', '18+ yetişkin platformu', 'Sunucu hesaplı komisyon', 'Doğrulanmış ödeme'],
    stepsTitle: 'Ajans başvurusu nasıl yapılır?',
    steps: [
      { h: 'Formu doldur', p: 'Adın, soyadın, ajans adın, WhatsApp ve Telegram hesabını gir; üç kısa soruyu yanıtla ve selfie ile boydan fotoğrafını ekle.' },
      { h: 'Başvurunu gönder', p: 'Formu gönderdiğinde başvuru referansın oluşur ve ekibimiz inceleme sürecini başlatır.' },
      { h: 'Doğrulamayı tamamla', p: 'İşletme bilgileri ve en az bir doğrulanmış sahip kontrol edilir; ajans ancak doğrulamadan sonra kazanabilir veya ödeme talep edebilir.' },
      { h: 'Kurulum ve oryantasyon', p: 'Onaylanan ajanslar için referans kodu veya üretici yönetimi kurulumu, yazılı şartlar ve ödeme süreci anlatımı yapılır.' },
    ],
    sections: [
      {
        h: 'Sigo Ajans Programı nedir?',
        p: 'Sigo Ajans Programı; 18 yaş ve üzeri yetişkinlere yönelik özel sohbet ve isteğe bağlı görüntülü arama uygulaması Sigo’yu onaylı yöntemlerle büyüten işletmeler ve kişiler için tasarlanmıştır. İki ajans modeli vardır: kullanıcı kazanım ajansları onaylı referans kodları ve kampanyalarla Sigo’yu tanıtır; içerik üretici yönetimi ajansları yetişkin içerik üreticilerini temsil eder ve yazılı plan kapsamında yönetir. İki model de aynı doğrulama, komisyon ve ödeme altyapısını kullanır.',
      },
      {
        h: 'Ajans başvurusuna kimler katılabilir?',
        p: 'Ülkesinde yasal olarak faaliyet gösterebilen işletmeler veya kişiler başvurabilir. Formda iletişim bilgileri, ülke ve şehir, ajans modeli ve varsa şirket bilgileri istenir. İnceleme sırasında işletme bilgileri ve en az bir doğrulanmış sahip kontrol edilir; onay takdire bağlıdır ve ajanslar reklam, tüketici koruma, yaptırım ve dolandırıcılıkla mücadele yasalarına uymalıdır.',
      },
      {
        h: 'Komisyon ve ödemeler nasıl işler?',
        p: 'Komisyon, onaylı bir plan kapsamında kayıtlı uygun işlemlerden sunucuda hesaplanır. Oranlar ülkeye, kampanyaya, ajans modeline ve gelir türüne göre değişebilir; değişiklikler geriye dönük uygulanmaz, ekran görüntüsü veya sözlü vaat planı değiştirmez. Defter yalnızca ekleme yapılarak tutulur: iadeler, ters ibrazlar ve düzeltmeler geçmişi yeniden yazmak yerine yeni kayıt olarak görünür. Doğrulanmış ajanslar doğrulanmış bir hedefe ödeme talebi oluşturur; tutar rezerve edilir, finans ekibi inceler ve ödeme ancak gerçekten gönderildiğinde ödendi olarak işaretlenir. Yöntem, alt limit ve para birimi ülkeye göre değişir.',
      },
      {
        h: 'Kurallar ve güvenli büyüme',
        p: 'Sahte hesap, bot, kendi kendine davet, spam, açıklanmayan ücretli kayıtlar ve reşit olmayanları hedeflemek yasaktır; ciddi ihlaller katılımı sona erdirebilir. Sigo yalnızca 18 yaş ve üzeri yetişkinlere özeldir. Sigo sabit gelir vaat etmez; kazanç; uygunluk, doğrulanmış dönüşüm, onaylı plan ve ödeme incelemesine bağlıdır.',
      },
    ],
    faqTitle: 'Sigo Ajans Başvuru Hakkında Sık Sorulan Sorular',
    faqs: [
      {
        q: 'Sigo ajans başvurusu nasıl yapılır?',
        a: 'Bu sayfadaki ajans başvuru formunu doldurman yeterli: adın, soyadın, ajans adın, WhatsApp ve Telegram hesabın, üç kısa soru, bir selfie ve boydan fotoğraf. Ekibimiz başvurunu inceleyip sana WhatsApp veya Telegram üzerinden, e-posta bıraktıysan e-posta ile ulaşır.',
      },
      {
        q: 'Sigo Ajans Programı’na kimler başvurabilir?',
        a: 'Ülkesinde yasal olarak faaliyet gösterebilen işletmeler veya kişiler. Doğrulama için işletme bilgileri ve en az bir doğrulanmış sahip gerekir; onay takdire bağlıdır.',
      },
      {
        q: 'Ajans başvurusu ücretli mi?',
        a: 'Hayır, Sigo Ajans Başvuru formu ücretsizdir. Başvuru veya inceleme için ödeme istenmez; resmi olmayan ödeme taleplerini dikkate alma.',
      },
      {
        q: 'Başvurum ne kadar sürede yanıtlanır?',
        a: 'Başvurular genellikle birkaç iş günü içinde incelenir. Eksik bilgi varsa ekibimiz tamamlaman gerekenleri WhatsApp veya Telegram üzerinden bildirir.',
      },
      {
        q: 'Ajans komisyonu nasıl hesaplanır?',
        a: 'Komisyon, onaylı ajans planındaki yöntem ve orana göre kayıtlı uygun işlemlerden sunucuda hesaplanır. Değişiklikler geriye dönük uygulanmaz; ekran görüntüsü veya sözlü vaat planı değiştirmez.',
      },
      {
        q: 'Ajans ödemeleri nasıl yapılır?',
        a: 'Doğrulanmış ajanslar doğrulanmış bir hedefe ödeme talebi oluşturur. Tutar rezerve edilir, finans ekibi inceler ve ödeme gönderildiğinde ödendi olarak işaretlenir; yöntem, alt limit ve para birimi ülkeye göre değişir.',
      },
    ],
  },
  es: {
    title: 'Solicitud de Agencia Sigo — Únete al Programa de Agencias',
    h1: 'Solicitud de agencia Sigo',
    intro:
      'Solicita el Programa de Agencias de Sigo. Completa el formulario y nuestro equipo revisará tu solicitud y te compartirá los pasos de verificación, el modelo de agencia y el plan de comisiones.',
    meta: 'Solicitud de agencia Sigo: solicita como agencia de adquisición de usuarios o de gestión de creadores. Códigos aprobados, comisiones del servidor y pagos verificados.',
    quickFacts: ['Solicitud gratuita', 'Plataforma 18+', 'Comisión calculada en el servidor', 'Pagos verificados'],
    stepsTitle: 'Cómo solicitar el Programa de Agencias de Sigo',
    steps: [
      { h: 'Completa el formulario', p: 'Indica tu nombre, el nombre de la agencia, WhatsApp y Telegram, responde tres preguntas breves y añade una selfie y una foto de cuerpo entero.' },
      { h: 'Envía tu solicitud', p: 'Al enviar el formulario recibirás una referencia y nuestro equipo iniciará la revisión.' },
      { h: 'Completa la verificación', p: 'Revisamos los datos de la empresa y al menos un propietario verificado antes de que la agencia pueda ganar o retirar.' },
      { h: 'Configuración y orientación', p: 'Las agencias aprobadas reciben configuración de código o gestión de creadores, condiciones por escrito y una guía del proceso de pago.' },
    ],
    sections: [
      {
        h: '¿Qué es el Programa de Agencias de Sigo?',
        p: 'El Programa de Agencias de Sigo está diseñado para empresas y personas que hacen crecer Sigo, una app 18+ de chat privado y videollamadas opcionales, por canales aprobados. Hay dos modelos: las agencias de adquisición de usuarios promocionan Sigo con códigos y campañas aprobados, y las agencias de gestión de creadores representan a creadores adultos bajo un plan escrito. Ambos usan el mismo sistema de verificación, comisiones y pagos.',
      },
      {
        h: '¿Quién puede solicitar?',
        p: 'Empresas o personas que puedan operar legalmente en su país. El formulario pide datos de contacto, país y ciudad, modelo de agencia y datos opcionales de la empresa. En la revisión verificamos la empresa y al menos un propietario verificado; la aprobación es discrecional y las agencias deben cumplir las leyes de publicidad, protección al consumidor, sanciones y antifraude.',
      },
      {
        h: 'Cómo funcionan las comisiones y los pagos',
        p: 'La comisión se calcula en el servidor a partir de transacciones elegibles registradas según un plan aprobado. Las tasas varían por país, campaña, modelo y tipo de ingreso; los cambios no se aplican retroactivamente y las capturas o promesas verbales no modifican el plan. El libro es de solo adición: reembolsos, contracargos y correcciones aparecen como nuevos asientos. Las agencias verificadas solicitan pagos a un destino verificado; el importe se reserva, finanzas lo revisa y solo se marca pagado cuando el pago se envía. Métodos, mínimos y monedas varían por país.',
      },
      {
        h: 'Reglas y crecimiento seguro',
        p: 'Se prohíben cuentas falsas, bots, auto-referidos, spam, registros pagados no declarados y dirigirse a menores; las infracciones graves pueden finalizar la participación. Sigo es solo para adultos de 18 años o más y no garantiza ingresos fijos; las ganancias dependen de la elegibilidad, conversiones verificadas, tu plan aprobado y la revisión de pagos.',
      },
    ],
    faqTitle: 'Preguntas frecuentes sobre la solicitud de agencia Sigo',
    faqs: [
      {
        q: '¿Cómo solicito el Programa de Agencias de Sigo?',
        a: 'Completa el formulario de agencia de esta página: nombre, apellidos, nombre de la agencia, WhatsApp y Telegram, tres preguntas breves, una selfie y una foto de cuerpo entero. Nuestro equipo lo revisa y te contacta por WhatsApp o Telegram, o por correo si dejaste uno.',
      },
      {
        q: '¿Quién puede solicitar el Programa de Agencias de Sigo?',
        a: 'Empresas o personas que puedan operar legalmente en su país. La verificación exige datos de la empresa y al menos un propietario verificado; la aprobación es discrecional.',
      },
      {
        q: '¿Solicitar tiene algún coste?',
        a: 'No. La solicitud de agencia de Sigo es gratuita. Nunca pedimos un pago para solicitar o ser revisado; ignora cualquier petición de pago no oficial.',
      },
      {
        q: '¿Cuánto tarda la revisión?',
        a: 'Las solicitudes suelen revisarse en pocos días hábiles. Si falta algo, nuestro equipo te escribe por WhatsApp o Telegram con los detalles necesarios.',
      },
      {
        q: '¿Cómo se calcula la comisión de agencia?',
        a: 'Se calcula en el servidor a partir de transacciones elegibles registradas con el método y la tasa de tu plan de agencia aprobado. Los cambios no son retroactivos.',
      },
      {
        q: '¿Cómo funcionan los pagos de agencia?',
        a: 'Las agencias verificadas solicitan un pago a un destino verificado. El importe se reserva, finanzas lo revisa y se marca pagado cuando se envía; los métodos, mínimos y monedas varían por país.',
      },
    ],
  },
};

// Localized page content per program
function getProgramContent(lang, program) {
  if (program === 'agency') {
    const copy = AGENCY_COPY[lang] || AGENCY_COPY.en;
    return { ...copy, updated: APPLY_UPDATED };
  }

  const labels = {
    acquisition_agency: {
      en: { title: 'Sigo User Acquisition Agency — Apply', h1: 'Earn from User Acquisition', intro: 'Promote Sigo with approved campaigns and earn commissions on verified conversions.', meta: 'Join as a User Acquisition Agency: approved codes, server-calculated commissions, verified payouts.' },
      tr: { title: 'Sigo Kullanıcı Kazanım Ajansı — Başvur', h1: 'Kullanıcı Kazanımdan Kazan', intro: 'Sigo\'yu onaylı kampanyalarla tanıt, doğrulanmış dönüşümlerden komisyon kazan.', meta: 'Kullanıcı Kazanım Ajansı olarak katıl: onaylı kodlar, sunucu hesaplı komisyonlar.' },
      es: { title: 'Agencia de Adquisición de Usuarios Sigo — Solicitud', h1: 'Gana con la adquisición de usuarios', intro: 'Promociona Sigo con campañas aprobadas y gana comisiones por conversiones verificadas.', meta: 'Únete como agencia de adquisición de usuarios: códigos aprobados, comisiones del servidor y pagos verificados.' },
    },
    creator_agency: {
      en: { title: 'Sigo Creator Management Agency — Apply', h1: 'Manage Creators, Earn Revenue Share', intro: 'Invite adult creators to Sigo and share their eligible earnings according to an approved plan.', meta: 'Become a Creator Management Agency: invite creators, share revenue, verified payouts.' },
      tr: { title: 'Sigo İçerik Üretici Ajansı — Başvur', h1: 'Üreticileri Yönet, Gelir Paylaş', intro: 'Yetişkin içerik üreticilerini Sigo\'ya davet et, onaylı plana göre kazançlarından pay al.', meta: 'İçerik Üretici Ajansı ol: üretici davet et, gelir paylaş, doğrulanmış ödemeler.' },
      es: { title: 'Agencia de Gestión de Creadores Sigo — Solicitud', h1: 'Gestiona creadores y gana participación', intro: 'Invita a creadores adultos a Sigo y comparte sus ganancias elegibles según un plan aprobado.', meta: 'Conviértete en agencia de gestión de creadores: invita creadores, comparte ingresos y cobra verificado.' },
    },
    creator: {
      en: { title: 'Become a Sigo Creator — Apply Now', h1: 'Earn from 1-on-1 Video Calls', intro: 'No followers needed. Set your price per minute, accept calls when you\'re ready, and withdraw earnings.', meta: 'Apply to become a Sigo Creator: paid video calls, no follower requirement, verified payouts.' },
      tr: { title: 'Sigo İçerik Üreticisi Ol — Başvur', h1: 'Birebir Görüntülü Aramalardan Kazan', intro: 'Takipçi gerekmez. Dakika başına fiyatını belirle, hazır olduğunda aramaları kabul et, kazançlarını çek.', meta: 'Sigo İçerik Üreticisi olarak başvur: ücretli görüntülü aramalar, takipçi şartı yok.' },
      es: { title: 'Hazte Creador de Sigo — Solicita ahora', h1: 'Gana con videollamadas uno a uno', intro: 'No necesitas seguidores. Fija tu precio por minuto, acepta llamadas cuando quieras y retira tus ganancias.', meta: 'Solicita ser Creador de Sigo: videollamadas pagadas, sin requisito de seguidores y pagos verificados.' },
    },
  };

  const langLabels = labels[program]?.[lang] || labels[program]?.en || { title: 'Sigo Application', h1: 'Apply', intro: 'Apply now.', meta: 'Apply to Sigo.' };
  return { ...langLabels, updated: APPLY_UPDATED, quickFacts: [], steps: [], sections: [], faqs: [] };
}

export function applyPages() {
  const pages = [];

  for (const langCode of APPLY_LANGUAGES) {
    const lang = getLanguage(langCode);
    if (!lang) continue;

    const applySlug = APPLY_SLUGS[langCode];

    for (const program of PROGRAMS) {
      const programSlug = PROGRAM_SLUGS[program];
      const path = `/${langCode}/${applySlug}/${programSlug}/`;
      const content = getProgramContent(langCode, program);

      // Build hreflang cluster for this program across the localized languages
      const alternates = [];
      for (const otherLangCode of APPLY_LANGUAGES) {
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
        data: {
          program,
          content,
          quickFacts: content.quickFacts || [],
          sections: content.sections || [],
          steps: content.steps || [],
          stepsTitle: content.stepsTitle || '',
          faqs: content.faqs || [],
        },
        alternates,
        xDefault: enAlternate?.path || null,
        lastmod: content.updated || '2026-12-17',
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

// The funnel is published once per program in each localized language. When a
// visitor arrives on a locale that used to carry an English clone, the page is
// served from the English URL instead of duplicating it, so applyPathFor always
// returns a live path for in-app links.
export function applyPathFor(langCode, program = 'agency') {
  const localized = APPLY_LANGUAGES.includes(langCode) ? langCode : 'en';
  const programSlug = PROGRAM_SLUGS[program] || PROGRAM_SLUGS.agency;
  return `/${localized}/${APPLY_SLUGS[localized]}/${programSlug}/`;
}

// "/{lang}/{applySlug}/{programSlug}/" for a non-localized locale -> English.
let redirectIndex = null;
function buildRedirectIndex() {
  if (redirectIndex) return redirectIndex;
  redirectIndex = new Map();
  for (const [langCode, applySlug] of Object.entries(APPLY_SLUGS)) {
    if (APPLY_LANGUAGES.includes(langCode)) continue;
    for (const program of PROGRAMS) {
      const programSlug = PROGRAM_SLUGS[program];
      redirectIndex.set(`/${langCode}/${applySlug}/${programSlug}/`, applyPathFor('en', program));
    }
  }
  return redirectIndex;
}

export function applyRedirectTarget(pathname) {
  const path = pathname.endsWith('/') ? pathname : `${pathname}/`;
  return buildRedirectIndex().get(path) || null;
}

export function applyRedirectCount() {
  return buildRedirectIndex().size;
}
