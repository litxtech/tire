// SigoChat Global Agency & Partner Ecosystem — public partner pages.
//
// Hub (/en/global-partners/) + four category pages (host, agency, country
// manager, investor) in the three languages that also have a localized
// application form: English, Turkish, Spanish. The other fourteen locales are
// NOT published here: the header link for those locales resolves to the English
// hub (partnerPathFor), so no foreign-URL English clone is ever emitted — the
// same policy that retired the /xx/apply/* duplicates (see apply.mjs header).
//
// Copy rules (product/legal):
//   * No earnings guarantees, no invented reach, no "#1" or ranking promises.
//   * Commission percentages are deliberately absent: agency rates are set per
//     agency in the partner agreement and are still being finalised, so the
//     pages describe mechanics and confirmation in writing instead of a number.
//   * No fake agencies, offices, representatives or local activity claims.
//   * Entity identity only (SigoChat / LITXTECH LTD) — no personal names or roles.

import { getLanguage } from './languages/index.mjs';

export const PARTNER_LANGUAGES = ['en', 'tr', 'es'];
export const PARTNER_UPDATED = '2026-12-23';

// Localized root segment. Only PARTNER_LANGUAGES publish pages; the other
// entries exist so a future historical link still resolves to a real path.
export const PARTNER_ROOT_SLUGS = {
  en: 'global-partners',
  tr: 'kuresel-partnerler',
  es: 'socios-globales',
  ar: 'global-partners',
  fil: 'global-partners',
  pt: 'parceiros-globais',
  fr: 'partenaires-globaux',
  de: 'global-partner',
  ru: 'global-partners',
  hi: 'global-partners',
  id: 'global-partners',
  th: 'global-partners',
  ja: 'global-partners',
  ko: 'global-partners',
  zh: 'global-partners',
  ms: 'global-partners',
  fa: 'global-partners',
};

// category -> per-language child slug (ASCII, normalized).
export const PARTNER_CATEGORY_SLUGS = {
  host: { en: 'become-a-host', tr: 'yayinci-ol', es: 'hazte-anfitrion' },
  agency: { en: 'become-an-agency', tr: 'ajans-ol', es: 'hazte-agencia' },
  'country-manager': { en: 'country-manager', tr: 'ulke-muduru', es: 'director-de-pais' },
  investor: { en: 'business-partners', tr: 'yatirimci-ortaklar', es: 'socios-inversores' },
};

// Which partner_application_program value each category form submits.
export const PARTNER_PROGRAMS = {
  hub: null,
  host: 'creator',
  agency: 'agency',
  'country-manager': 'country_manager',
  investor: 'investor',
};

export const PARTNER_CATEGORY_ORDER = ['host', 'agency', 'country-manager', 'investor'];

const COPY = {
  hub: {
    en: {
      title: 'SigoChat Global Partners — Agency, Host & Country Manager Program',
      h1: 'SigoChat Global Agency & Partner Ecosystem',
      intro:
        'Four ways to build with SigoChat: host, agency, country manager or strategic partner. Apply online in minutes — no app account needed to start.',
      meta:
        'Join the SigoChat Global Partner Ecosystem: host, agency, country manager and investor tracks, eligibility, onboarding steps, FAQ and a free online application.',
      chips: ['Apply without an account', 'Four partner tracks', 'Review in 2–3 business days', 'English, Türkçe, Español'],
      benefitsTitle: 'Why partners choose SigoChat',
      benefits: [
        { h: 'Communication-first network', p: 'Live 1:1 video and audio calls, instant messaging, a public feed and nearby discovery — partners grow inside products people already use daily.' },
        { h: 'Global, local by design', p: 'The app is available in 17 languages with country and city discovery, so a local team can serve its own market without rebuilding anything.' },
        { h: 'Transparent settlement', p: 'Every call, gift and commission line is written to an append-only ledger. Partners see the same records we do, exportable at any time.' },
        { h: 'One agreement, four tracks', p: 'Start as a host, scale into an agency, or represent a country. Your track can evolve without losing the history you already built.' },
      ],
      eligibilityTitle: 'What we look for',
      eligibility: [
        'You are 18 or older and legally able to sign an agreement in your country.',
        'You have real access to a local creator or user community — not purchased or bot traffic.',
        'You can communicate in writing (English, Turkish or Spanish is enough to start).',
        'You accept our partner terms, community rules and child-safety policy in full.',
        'You are applying with your own details; we verify identity and business documents before activation.',
      ],
      stepsTitle: 'How the partner journey works',
      steps: [
        { h: 'Choose your track', p: 'Host, agency, country manager or strategic partner. Each page explains what the role does day to day.' },
        { h: 'Submit the online form', p: 'Takes about five minutes. You receive a reference number by email immediately — no app registration required.' },
        { h: 'Verification call', p: 'Our team reviews your profile, market and documents, then confirms your commission plan and payout setup in writing.' },
        { h: 'Account activation', p: 'Approved partners get an activation link, sign in to the SigoChat app with the same account and open the partner dashboard.' },
        { h: 'Grow with reporting', p: 'Creator performance, earnings, wallet balance and payout history stay visible in your panel, per transaction.' },
      ],
      sections: [
        { h: 'A partner ecosystem, not a referral link', p: 'SigoChat pays for verifiable activity that happens on the platform: matched video calls, gifts and the creator network an agency builds. Because the events are recorded in the database rather than reported by the partner, disputes are answered with data instead of screenshots.' },
        { h: 'Where SigoChat fits in your market', p: 'The app is positioned around meeting new people through optional video calls, discovery by country and city, and a public feed. That makes it a strong fit for markets where live introductions and community-led growth already work, and it gives an existing agency community a second revenue line without changing how it operates.' },
        { h: 'What we ask of every partner', p: 'Real traffic only. No incentivised installs, no misleading income claims, no spam and no content that targets minors. Partners who breach the terms are paused, and unpaid balances are settled according to the agreement.' },
      ],
      faqTitle: 'Frequently asked questions',
      faqs: [
        { q: 'Do I need a SigoChat account to apply?', a: 'No. The application is a web form. If you are approved we link the application to a SigoChat login — or create one for you through a secure activation link.' },
        { q: 'Which countries can apply?', a: 'Everyone 18+ with a legal way to receive payment can apply. We prioritise markets where we already see organic users, and we tell you honestly if your country is not a fit yet.' },
        { q: 'When do I learn my commission rate?', a: 'Rates are agreed partner by partner and confirmed in writing during onboarding. Marketing pages deliberately do not publish percentages, because the plan you receive is the plan you are paid on.' },
        { q: 'Is there a fee to join?', a: 'No. Applying and joining the SigoChat partner ecosystem is free. We never ask for payment to review an application.' },
        { q: 'How long does review take?', a: 'Most applications get a first response within 2–3 business days. Applications with complete company and document details move faster.' },
      ],
      cardTitles: {
        host: 'Host / Creator',
        agency: 'Agency',
        'country-manager': 'Country Manager',
        investor: 'Investor / Strategic Partner',
      },
      cardBlurbs: {
        host: 'Go live, take calls and build an audience on SigoChat.',
        agency: 'Recruit, manage and grow a roster of hosts under one account.',
        'country-manager': 'Represent SigoChat in a country and build the local ecosystem.',
        investor: 'Co-invest, co-market or integrate SigoChat into an existing business.',
      },
      cardCta: 'Open this track',
      applyTitle: 'Start your application',
      tracksTitle: 'Choose your track',
    },
    tr: {
      title: 'SigoChat Küresel Partnerler — Ajans, Yayın ve Ülke Müdürü Programı',
      h1: 'SigoChat Küresel Ajans ve Partner Ekosistemi',
      intro:
        'SigoChat ile dört şekilde büyüyün: yayın, ajans, ülke müdürlüğü veya stratejik ortaklık. Başvuruyu çevrimiçi dakikalar içinde tamamlayın — başlamak için uygulama hesabı gerekmez.',
      meta:
        'SigoChat Küresel Partner Ekosistemi: Yayın, ajans, ülke müdürü ve stratejik ortaklık programları, katılım koşulları, başvuru adımları, SSS ve Türkçe çevrimiçi başvuru formu.',
      chips: ['Hesap açmadan başvuru', 'Dört partner hattı', '2–3 iş gününde ilk dönüş', 'Türkçe, English, Español'],
      benefitsTitle: 'Partnerler neden SigoChat seçiyor',
      benefits: [
        { h: 'İletişim odaklı ağ', p: 'Birebir canlı görüntülü ve sesli arama, anlık mesajlaşma, public akış ve yakındaki insanları keşif — partnerler günlük kullanılan ürünlerin içinde büyür.' },
        { h: 'Küresel, yerli yapı', p: 'Uygulama 17 dilde ve ülke/şehir keşfiyle çalışır; yerel ekip kendi pazarını sıfırdan kurmak zorunda kalmaz.' },
        { h: 'Şeffaf mutabakat', p: 'Her arama, hediye ve komisyon satırı değiştirilemez deftere yazılır. Partner bizim gördüğümüz kaydı görür, istediği an dışa aktarır.' },
        { h: 'Tek sözleşme, dört hat', p: 'Yayın olarak başlayın, ajansınıza dönüştürün veya ülkenizi temsil edin. Geçmiş birikiminiz kaybolmaz.' },
      ],
      eligibilityTitle: 'Neye bakıyoruz',
      eligibility: [
        '18 yaşından büyüksünüz ve ülkenizde sözleşme imzalama ehliyetiniz var.',
        'Yerel bir yayın veya kullanıcı topluluğuna gerçekten erişiminiz var; satın alınmış veya bot trafik değil.',
        'Yazılı iletişim kurabiliyorsunuz (başlangıç için Türkçe, İngilizce veya İspanyolca yeterli).',
        'Partner sözleşmesini, topluluk kurallarını ve çocuk güvenliği politikasını eksiksiz kabul ediyorsunuz.',
        'Başvuruyu kendi bilgilerinizle yapıyorsunuz; etkinleştirme öncesi kimlik ve evrak doğrulaması yapılır.',
      ],
      stepsTitle: 'Partner yolculuğu nasıl işliyor',
      steps: [
        { h: 'Hattınızı seçin', p: 'Yayın, ajans, ülke müdürlüğü veya stratejik ortaklık. Her sayfa rolün günlük işini anlatır.' },
        { h: 'Çevrimiçi formu gönderin', p: 'Yaklaşık beş dakika. Referans numaranız e-postayla anında gelir — uygulama kaydı gerekmez.' },
        { h: 'Doğrulama görüşmesi', p: 'Ekibimiz profilinizi, pazarınızı ve evrakınızı inceler; komisyon planı ve ödeme setup’ını yazılı olarak teyit eder.' },
        { h: 'Hesap etkinleştirme', p: 'Onaylanan partner güvenli aktivasyon bağlantısı alır, aynı hesapla SigoChat uygulamasına girer ve paneli açar.' },
        { h: 'Raporlarla büyüme', p: 'Yayın performansı, kazanç, cüzdan ve ödeme geçmişi panelinizde satır satır görünür.' },
      ],
      sections: [
        { h: 'Tanıtım linki değil, partner ekosistemi', p: 'SigoChat platformda gerçekten gerçekleşen activity için ödeme yapar: eşleşen görüntülü aramalar, hediyeler ve ajansın kurduğu yayın ağı. Kayıtlar veritabanına düştüğü için anlaşmazlıklar ekran görüntüsüyle değil, veriyle çözülür.' },
        { h: 'SigoChat pazarınıza nasıl oturur', p: 'Uygulama isteğe bağlı görüntülü aramalarla yeni insanlarla tanışma, ülke/şehir keşfi ve public akış etrafında konumlanır. Canlı tanıştırmanın ve topluluk büyümesinin çalıştığı pazarlar için güçlü bir uyum sağlar; mevcut bir ajans topluluğuna işleyişini bozmadan ikinci bir gelir hattı ekler.' },
        { h: 'Her partnerden beklentimiz', p: 'Gerçek trafik. Teşvikli kurulum, yanıltıcı kazanç vaadi, spam ve reşit olmayanları hedef alan içerik yok. İhlal eden partner duraklatılır; ödenmemiş bakiyeler sözleşmeye göre kapatılır.' },
      ],
      faqTitle: 'Sık sorulan sorular',
      faqs: [
        { q: 'Başvuru için SigoChat hesabı gerekli mi?', a: 'Hayır. Başvuru bir web formudur. Onay verirsek başvuruyu bir SigoChat girişine bağlarız — ya da güvenli aktivasyon bağlantısıyla sizin için oluştururuz.' },
        { q: 'Hangi ülkeler başvurabilir?', a: 'Ödeme alabilecek yasal yolu olan her 18+ aday başvurabilir. Organik kullanıcı gördüğümüz pazarlara öncelik veririz; ülkeniz henüz uygun değilse bunu açıkça söyleriz.' },
        { q: 'Komisyon oranımı ne zaman öğrenirim?', a: 'Oranlar partner bazında kararlaştırılır ve onboarding sırasında yazılı olarak teyit edilir. Pazarlama sayfalarında bilinçli olarak yüzde yayımlamıyoruz; size gönderilen plan, ödendiğiniz plandır.' },
        { q: 'Katılım ücretli mi?', a: 'Hayır. SigoChat partner ekosistemine başvurmak ve katılmak ücretsizdir. Başvuruyu değerlendirmek için asla ödeme istemeyiz.' },
        { q: 'İnceleme ne kadar sürer?', a: 'Başvuruların çoğuna 2–3 iş günü içinde ilk dönüş yapılır. Şirket ve evrak bilgileri eksiksiz başvurular daha hızlı ilerler.' },
      ],
      cardTitles: {
        host: 'Yayın / İçerik Üretici',
        agency: 'Ajans',
        'country-manager': 'Ülke Müdürü',
        investor: 'Yatırımcı / Stratejik Ortak',
      },
      cardBlurbs: {
        host: 'SigoChat’te canlı yayın açın, aramaları alın ve kitlenizi büyütün.',
        agency: 'Tek hesap altında bir yayın kadrosu kurun, yönetin ve büyütün.',
        'country-manager': 'SigoChat’i ülkenizde temsil edin, yerel ekosistemi kurun.',
        investor: 'Mevcut işinize ortaklık, pazarlama veya entegrasyonla SigoChat’i dahil edin.',
      },
      cardCta: 'Bu hattı açın',
      applyTitle: 'Başvurunuzu başlatın',
      tracksTitle: 'Hattınızı seçin',
    },
    es: {
      title: 'Socios Globales SigoChat — Programa de Agencias, Anfitriones y País',
      h1: 'Ecosistema Global de Agencias y Socios SigoChat',
      intro:
        'Cuatro formas de crecer con SigoChat: anfitrión, agencia, director de país o socio estratégico. Solicita online en minutos, sin crear cuenta en la app.',
      meta:
        'Únete al Ecosistema Global de Socios SigoChat: anfitrión, agencia, director de país y socio estratégico, requisitos, pasos de alta, FAQ y formulario online.',
      chips: ['Solicitud sin cuenta', 'Cuatro vías de socio', 'Respuesta en 2–3 días hábiles', 'Español, English, Türkçe'],
      benefitsTitle: 'Por qué los socios eligen SigoChat',
      benefits: [
        { h: 'Red centrada en comunicación', p: 'Videollamadas 1:1 en vivo, llamadas de audio, mensajería, feed público y descubrimiento por cercanía: creces dentro de un producto de uso diario.' },
        { h: 'Global y a la vez local', p: 'La app está en 17 idiomas con exploración por país y ciudad, así tu equipo local no reconstruye nada.' },
        { h: 'Liquidación transparente', p: 'Cada llamada, regalo y comisión queda en un libro registro inmutable. Ves exactamente los mismos registros que nosotros.' },
        { h: 'Un acuerdo, cuatro vías', p: 'Empieza como anfitrión, escala a agencia o representa un país sin perder el historial ya construido.' },
      ],
      eligibilityTitle: 'Qué valoramos',
      eligibility: [
        'Tienes 18 o más y capacidad legal para firmar un contrato en tu país.',
        'Acceso real a una comunidad local de creadores o usuarios, nunca tráfico comprado o bots.',
        'Puedes comunicarte por escrito (español, inglés o turco es suficiente para empezar).',
        'Aceptas por completo el acuerdo de socios, las normas de comunidad y la política de seguridad infantil.',
        'Solicitas con tus datos reales; verificamos identidad y documentos antes de activar.'
      ],
      stepsTitle: 'Cómo funciona el proceso',
      steps: [
        { h: 'Elige tu vía', p: 'Anfitrión, agencia, director de país o socio estratégico. Cada página explica el día a día del rol.' },
        { h: 'Envía el formulario', p: 'Unos cinco minutos. Recibes un número de referencia por email al instante, sin registro en la app.' },
        { h: 'Llamada de verificación', p: 'Revisamos tu perfil, mercado y documentos y confirmamos por escrito tu plan de comisiones y método de pago.' },
        { h: 'Activación de cuenta', p: 'El socio aprobado recibe un enlace de activación, entra a la app con la misma cuenta y abre el panel.' },
        { h: 'Crecer con reportes', p: 'Rendimiento, ganancias, saldo y pagos quedan visibles en tu panel, transacción por transacción.' },
      ],
      sections: [
        { h: 'Un ecosistema de socios, no un enlace de referido', p: 'SigoChat paga por actividad verificable dentro de la plataforma: videollamadas conectadas, regalos y la red de creadores de cada agencia. Como los eventos se registran en la base de datos, las diferencias se resuelven con datos y no con capturas.' },
        { h: 'Dónde encaja SigoChat en tu mercado', p: 'La app se centra en conocer gente con videollamadas opcionales, descubrimiento por país y ciudad y un feed público. Encaja en mercados donde las presentaciones en vivo y el crecimiento comunitario ya funcionan y da a una agencia existente una segunda línea de ingresos sin cambiar su operación.' },
        { h: 'Qué pedimos a cada socio', p: 'Tráfico real. Sin instalaciones incentivadas, sin promesas de ingresos engañosas, sin spam y sin contenido dirigido a menores. El socio que incumple se pausa y los saldos se liquidan según el acuerdo.' },
      ],
      faqTitle: 'Preguntas frecuentes',
      faqs: [
        { q: '¿Necesito cuenta de SigoChat para solicitar?', a: 'No. La solicitud es un formulario web. Si se aprueba, la vinculamos a un acceso de SigoChat o creamos uno con un enlace de activación seguro.' },
        { q: '¿Qué países pueden solicitar?', a: 'Puede solicitar cualquier persona mayor de 18 con una vía legal para cobrar. Damos prioridad a mercados con usuarios orgánicos y te decimos con honestidad si tu país aún no encaja.' },
        { q: '¿Cuándo conozco mi comisión?', a: 'Las tarifas se acuerdan por socio y se confirman por escrito durante la alta. Publicar porcentajes en marketing sería incorrecto: el plan que recibes es el plan con el que cobras.' },
        { q: '¿Unirse tiene coste?', a: 'No. Postularse y formar parte del ecosistema de socios es gratuito. Nunca cobramos por revisar una solicitud.' },
        { q: '¿Cuánto tarda la revisión?', a: 'La mayoría de solicitudes recibe una primera respuesta en 2–3 días hábiles. Los formularios con datos de empresa y documentos completos avanzan más rápido.' },
      ],
      cardTitles: {
        host: 'Anfitrión / Creador',
        agency: 'Agencia',
        'country-manager': 'Director de País',
        investor: 'Inversor / Socio Estratégico',
      },
      cardBlurbs: {
        host: 'Haz directos, recibe llamadas y crea audiencia en SigoChat.',
        agency: 'Recluta, gestiona y haz crecer una plantilla de anfitriones.',
        'country-manager': 'Representa a SigoChat en tu país y construye el ecosistema local.',
        investor: 'Coinvierte, comarketing o integra SigoChat en tu negocio actual.',
      },
      cardCta: 'Abrir esta vía',
      applyTitle: 'Empieza tu solicitud',
      tracksTitle: 'Elige tu vía',
    },
  },
};

const CATEGORY_COPY = {
  host: {
    en: {
      title: 'Become a SigoChat Host — Video Calls, Gifts and Creator Earnings',
      h1: 'Become a SigoChat Host',
      intro:
        'Hosts are the heart of SigoChat. Take video and audio calls with people who want to talk, build a following in the feed and earn from verified in-app activity.',
      meta:
        'Apply to become a SigoChat host or creator: per-minute video calls, gifts, feed exposure, payout in your local method, 18+ community rules and a free online application.',
      chips: ['Free to apply', '18+ only', 'Live video and audio calls', 'Gifts and per-call earnings'],
      benefitsTitle: 'What you get as a host',
      benefits: [
        { h: 'Paid per real interaction', p: 'Matching a user on a video or audio call and the gifts your audience sends are recorded as platform events, not manual reports.' },
        { h: 'Discovery that works without followers', p: 'New hosts appear in country, city and nearby discovery, so your first week is not spent fighting an algorithm.' },
        { h: 'Your own agency is optional', p: 'Stay independent or join a verified agency for coaching and payouts support — you keep control and consent is required for every connection.' },
        { h: 'Payouts in your currency', p: 'Withdrawal requests are handled through supported local methods with a clear minimum and a visible wallet history.' },
      ],
      eligibilityTitle: 'Who can join',
      eligibility: [
        'You are 18 or older and can provide identity verification when asked.',
        'You follow the community rules: no nudity, no harassment, no content involving minors.',
        'You can go live or accept calls on a stable connection with a working camera.',
        'You present yourself honestly — no misleading age, location or identity claims.',
      ],
      stepsTitle: 'From application to first call',
      steps: [
        { h: 'Apply on this page', p: 'Send the short form. No app account is needed to apply; we reply by email with your reference.' },
        { h: 'Create your SigoChat profile', p: 'Add a clear cover photo, your country and city and a bio that says what people get in a call with you.' },
        { h: 'Pass verification', p: 'Identity and profile checks protect hosts and users alike; approval usually takes 2–3 business days.' },
        { h: 'Go live and take calls', p: 'Turn on availability, answer incoming calls and build repeat visitors in the feed.' },
        { h: 'Request a payout', p: 'Once your available balance passes the minimum, submit a withdrawal from the wallet screen.' },
      ],
      sections: [
        { h: 'How host earnings actually work', p: 'Time on matched calls and gifts you receive are credited to an earnings wallet with a hold period, then become withdrawable. You can see every line — call, gift, hold, release, payout — in the app, which is how we avoid the "where did my balance go" arguments common in this industry.' },
        { h: 'What we will not do', p: 'SigoChat does not promise a monthly income, does not sell "guaranteed" traffic and does not tolerate incentivised or fake calls. Accounts that fabricate activity are paused and the related balance is settled according to the terms.' },
      ],
      faqTitle: 'Host questions',
      faqs: [
        { q: 'Do I need an agency to earn?', a: 'No. Independent hosts keep the same visibility and the same earnings records. An agency only adds management support, and joining one always requires your confirmation inside the app.' },
        { q: 'When am I paid?', a: 'Earnings move from pending to available after the hold period. Above the minimum threshold you request a payout and the finance team processes it to your selected method.' },
        { q: 'Can I work with viewers from any country?', a: 'You choose your preferences and we surface matches accordingly. Some markets are prioritised by the platform; you can still be discovered by visitors from other regions.' },
        { q: 'Is video required?', a: 'No. SigoChat is communication-first: audio calls and chat are core features, and you decide which call types you accept.' },
        { q: 'What content is not allowed?', a: 'Anything involving minors, explicit content, harassment, scams or misrepresenting who you are. Rules apply equally to hosts and users.' },
      ],
    },
    tr: {
      title: 'SigoChat Yayın Olun — Görüntülü Arama, Hediye ve Kazanç',
      h1: 'SigoChat Yayını Olun',
      intro:
        'SigoChat’in merkezinde yayınlar var. Konuşmak isteyen insanlarla görüntülü ve sesli arama yapın, akışta kitle kurun, platform içinde gerçekleşen doğrulanabilir hareketten kazanç elde edin.',
      meta:
        'SigoChat yayın (host/creator) başvurusu: dakikalık görüntülü arama, hediyeler, akış görünürlüğü, yerel ödeme yöntemleri, 18+ topluluk kuralları ve ücretsiz çevrimiçi başvuru.',
      chips: ['Başvuru ücretsiz', 'Yalnız 18+', 'Canlı görüntülü ve sesli arama', 'Hediye ve arama başına kazanç'],
      benefitsTitle: 'Yayın olarak neler kazanırsınız',
      benefits: [
        { h: 'Gerçek etkileşim için ödeme', p: 'Eşleştiğiniz görüntülü/sesli aramalar ve aldığınız hediyeler manuel raporla değil, platform kaydıyla ölçülür.' },
        { h: 'Takipçi olmadan da keşfedilme', p: 'Yeni yayınlar ülke, şehir ve yakınım keşfinde görünür; ilk haftanız algoritmayla mücadeleye gitmez.' },
        { h: 'Ajans zorunlu değil', p: 'Bağımsız kalın veya koçluk/ödeme desteği için onaylı bir ajansa bağlanın — her bağlantıda onay sizden alınır.' },
        { h: 'Kendi para biriminizde ödeme', p: 'Çekim talebi desteklenen yerel yöntemlerle, net bir alt limit ve görünür cüzdan geçmişiyle işler.' },
      ],
      eligibilityTitle: 'Kim katılabilir',
      eligibility: [
        '18 yaşından büyüksünüz ve istendiğinde kimlik doğrulaması yapabilirsiniz.',
        'Topluluk kurallarına uyarsınız: çıplaklık, taciz ve reşit olmayanlara ilişkin içerik yok.',
        'Stabil bir bağlantı ve çalışan kamerayla yayın açabilir veya aramaları yanıtlayabilirsiniz.',
        'Kendinizi dürüstçe tanıtırsınız — yaş, konum veya kimlik konusunda yanıltıcı iddia yok.',
      ],
      stepsTitle: 'Başvurudan ilkaramaya',
      steps: [
        { h: 'Bu sayfadan başvurun', p: 'Kısa formu gönderin. Başvuru için uygulama hesabı gerekmez; referans numaranız e-postayla gelir.' },
        { h: 'SigoChat profilinizi oluşturun', p: 'Net bir kapak fotoğrafı, ülke/şehir ve arayan kişinin ne alacağını anlatan bir biyografi ekleyin.' },
        { h: 'Doğrulamayı geçin', p: 'Kimlik ve profil kontrolü hem yayını hem kullanıcıyı korur; onay genelde 2–3 iş günü sürer.' },
        { h: 'Yayına geçin, aramaları alın', p: 'Uyandırlabilir olun, gelen aramaları yanıtlayın, akışta tekrar gelen ziyaretçi biriktirin.' },
        { h: 'Ödeme talebi açın', p: 'Çekilebilir bakiyeniz alt limiti geçince cüzdan ekranından çekim talebi gönderin.' },
      ],
      sections: [
        { h: 'Yayın kazancı gerçekte nasıl çalışır', p: 'Eşleşen aramalar ve aldığınız hediyeler önce bekleme süreli kazanç cüzdanına yazılır, sonra çekilebilir olur. Arama, hediye, bekleme, salım ve ödeme satırlarının hepsini uygulamada görürsünüz; sektörde sıkça görülen "bakiyem nerede" tartışması bu yüzden yaşamayız.' },
        { h: 'Ne yapmayız', p: 'SigoChat aylık gelir vaadinde bulunmaz, "garantili" trafik satmaz, teşvikli veya sahte aramaya izin vermez. Hareket uyduran hesap duraklatılır; bakiye sözleşmeye göre kapatılır.' },
      ],
      faqTitle: 'Yayın soruları',
      faqs: [
        { q: 'Kazanmak için ajans şart mı?', a: 'Hayır. Bağımsız yayın aynı görünürlük ve aynı kayıt hakkına sahiptir. Ajans yalnız yönetim desteği ekler ve bağlanmak uygulamada sizin onayınızı gerektirir.' },
        { q: 'Ödemem ne zaman yapılır?', a: 'Kazanç bekleme süresi sonunda bekleyen durumundan çekilebilir duruma geçer. Alt limiti geçince çekim talebi açar, finans ekibi seçtiğiniz yönteme işler.' },
        { q: 'Her ülkeden izleyiciyle çalışabilir miyim?', a: 'Tercihlerinizi siz belirlersiniz; eşleşmeler buna göre gelir. Platform bazı pazarlara öncelik verir ama diğer bölgelerden de keşfedilebilirsiniz.' },
        { q: 'Görüntülü zorunlu mu?', a: 'Hayır. SigoChat iletişim odaklı: sesli arama ve mesajlaşma çekirdek özelliktir, hangi arama tiplerini kabul edeceğinize siz karar verirsiniz.' },
        { q: 'Hangi içerik yasak?', a: 'Reşit olmayanlara dair her şey, müstehcen içerik, taciz, dolandırıcılık ve kimliği yanlış tanıtma. Kurallar yayın ve kullanıcı için eşittir.' },
      ],
    },
    es: {
      title: 'Hazte Anfitrión de SigoChat — Videollamadas, Regalos y Ganancias',
      h1: 'Hazte Anfitrión de SigoChat',
      intro:
        'Los anfitriones son el corazón de SigoChat: haz videollamadas y llamadas de audio, crea audiencia en el feed y gana con actividad verificable dentro de la app.',
      meta:
        'Solicita como anfitrión o creador de SigoChat: videollamadas por minuto, regalos, visibilidad en el feed, pagos en método local, normas de comunidad 18+ y solicitud gratuita.',
      chips: ['Solicitud gratuita', 'Solo 18+', 'Videollamadas y audio en vivo', 'Regalos y ganancias por llamada'],
      benefitsTitle: 'Qué obtienes como anfitrión',
      benefits: [
        { h: 'Pago por interacción real', p: 'Las llamadas conectadas y los regalos se registran como eventos de plataforma, no como informes manuales.' },
        { h: 'Descubrimiento sin seguidores', p: 'Los anfitriones nuevos aparecen en país, ciudad y cerca de mí, así tu primera semana no depende de un algoritmo.' },
        { h: 'Agencia opcional', p: 'Sigue independiente o conéctate a una agencia verificada; cada conexión necesita tu confirmación dentro de la app.' },
        { h: 'Cobras en tu moneda', p: 'Los retiros se procesan por métodos locales admitidos con mínimo claro e historial visible.' },
      ],
      eligibilityTitle: 'Quién puede unirse',
      eligibility: [
        'Tienes 18 o más y puedes verificar tu identidad cuando se solicite.',
        'Sigues las normas: sin desnudos, sin acoso, sin contenido que involucre menores.',
        'Puedes emitir o atender llamadas con conexión estable y cámara funcional.',
        'Te presentas con honestidad: nada de edad, ubicación o identidad falsas.',
      ],
      stepsTitle: 'De la solicitud a la primera llamada',
      steps: [
        { h: 'Solicita en esta página', p: 'Envía el formulario breve. No hace falta cuenta en la app; respondemos por email con tu referencia.' },
        { h: 'Crea tu perfil SigoChat', p: 'Foto de portada clara, país y ciudad, y una bio que diga qué obtiene quien te llama.' },
        { h: 'Supera la verificación', p: 'Los controles de identidad y perfil protegen a anfitriones y usuarios; suele tardar 2–3 días hábiles.' },
        { h: 'Actívate y atiende llamadas', p: 'Muestra disponibilidad, contesta llamadas y fideliza visitantes desde el feed.' },
        { h: 'Solicita tu pago', p: 'Cuando el saldo disponible supera el mínimo, pides retiro desde la pantalla de monedero.' },
      ],
      sections: [
        { h: 'Cómo funcionan realmente las ganancias', p: 'El tiempo en llamadas conectadas y los regalos entran a un monedero con periodo de retención y luego quedan disponibles. Ves cada línea —llamada, regalo, retención, liberación, pago— en la app, y así evitamos discusiones sobre el saldo.' },
        { h: 'Lo que no hacemos', p: 'SigoChat no promete ingresos mensuales, no vende tráfico "garantizado" ni tolera llamadas falsas o incentivadas. Las cuentas que fabrican actividad se pausan y el saldo se liquida según el acuerdo.' },
      ],
      faqTitle: 'Preguntas de anfitriones',
      faqs: [
        { q: '¿Necesito agencia para ganar?', a: 'No. Los anfitriones independientes mantienen la misma visibilidad y los mismos registros. La agencia añade soporte de gestión y unirse siempre requiere tu confirmación.' },
        { q: '¿Cuándo cobro?', a: 'Las ganancias pasan de pendientes a disponibles al acabar la retención. Superado el mínimo solicitas el retiro y finanzas lo procesa a tu método.' },
        { q: '¿Puedo atender espectadores de cualquier país?', a: 'Tú defines preferencias y el emparejamiento las respeta. La plataforma prioriza ciertos mercados, pero puedes aparecer en otras regiones.' },
        { q: '¿La videollamada es obligatoria?', a: 'No. SigoChat es comunicación primero: audio y chat son funciones centrales y tú decides qué llamadas aceptas.' },
        { q: '¿Qué contenido no está permitido?', a: 'Todo lo que involucre menores, contenido explícito, acoso, estafas o suplantar identidad. Las reglas aplican igual a anfitriones y usuarios.' },
      ],
    },
  },
  agency: {
    en: {
      title: 'SigoChat Agency Program — Recruit Hosts and Earn Global Commission',
      h1: 'Build a Creator Agency on SigoChat',
      intro:
        'Recruit hosts, manage one dashboard and earn commission on the verified activity of the network you build. Apply as an agency without an existing SigoChat account.',
      meta:
        'SigoChat agency application: manage hosts from one panel, issue agency codes, track creator performance, earnings, wallet and payouts. Free to apply; 18+ platform.',
      chips: ['Agency panel included', 'Own referral code', 'Per-transaction ledger', 'No joining fee'],
      benefitsTitle: 'What the agency programme gives you',
      benefits: [
        { h: 'One dashboard for your roster', p: 'Pending invitations, active hosts, performance and earnings in a single panel, on web and in the app.' },
        { h: 'Your code, your attribution', p: 'Each agency receives a unique code and invite link. Attribution is stored server-side, so a host cannot be silently reassigned to another agency.' },
        { h: 'Commission you can audit', p: 'Commission lines reference the underlying earnings event, with currency, basis and status. Corrections are reversing entries, never deletions.' },
        { h: 'Verification built in', p: 'Documents and payment profiles go through an approval flow, so the agencies active on the platform are the ones that completed checks.' },
      ],
      eligibilityTitle: 'Agency requirements',
      eligibility: [
        'You can name a legal contact and, for companies, registration details matching your documents.',
        'You already manage or can realistically recruit hosts in a market you know well.',
        'You commit to enforcing community and child-safety rules inside your roster.',
        'You accept commission and payout terms confirmed in writing before activation.',
        'You never claim guaranteed income or use misleading ads to recruit hosts.',
      ],
      stepsTitle: 'Agency onboarding, step by step',
      steps: [
        { h: 'Submit the agency form', p: 'Identity, market, experience and company details. Documents stay private — never a public URL.' },
        { h: 'Application review', p: 'We assess experience, recruitment capacity, local market knowledge and completeness, then may ask for more documents.' },
        { h: 'Interview and terms', p: 'We confirm scope, your country or region, the commission plan and the payout setup in writing.' },
        { h: 'Agency profile created', p: 'Your agency record, agency code and panel access are generated once; approval sets it active instead of duplicating it.' },
        { h: 'Invite hosts, watch performance', p: 'Share your code or link, approve join requests and follow each host from invitation to first payout.' },
      ],
      sections: [
        { h: 'Two revenue channels, kept separate', p: 'SigoChat currently runs user acquisition commissions and creator-revenue share. They are different channels with different triggers, and agency earnings are recorded per channel so nothing is double counted on the same revenue.' },
        { h: 'Rates are agreed, not advertised', p: 'Agency levels and percentages are configured by our admin team per agency and per market, and they are still being finalised. That is why this page explains the mechanics and defers the number to your partner agreement — we would rather show you a written plan than a marketing figure that may not apply to you.' },
        { h: 'Data isolation between agencies', p: 'An agency sees its own hosts and its own ledger. Creator private messages and video call content are never exposed to an agency panel, and switching agencies preserves what the host already earned.' },
      ],
      faqTitle: 'Agency questions',
      faqs: [
        { q: 'Do we need SigoChat accounts before applying?', a: 'No. The application is web-based and creates a partner record. After approval you receive a secure activation link and manage everything from the app or web panel with that same login.' },
        { q: 'What documents are required?', a: 'It depends on your market and structure: proof of company registration, a portfolio of communities you manage and platform references. Uploads are optional at submission and our team can request exactly what is missing.' },
        { q: 'Can an existing agency migrate its hosts?', a: 'Yes. We support backfilling attribution for users captured with your code and, for established teams, a managed migration of the roster after verification.' },
        { q: 'How and when do agencies get paid?', a: 'Commission accumulates in an agency wallet with a hold period. Above the minimum you file a payout request; finance reviews it, a second admin approves it and the payment reference is stored with the ledger line.' },
        { q: 'What leads to rejection or suspension?', a: 'Fake documents, incentivised or bot traffic, recruiting with income guarantees, or failing to control prohibited content in your roster. Decisions are recorded in the audit log and you can appeal.' },
      ],
    },
    tr: {
      title: 'SigoChat Ajans Programı — Yayın Kadrosu Kurun, Komisyon Kazanın',
      h1: 'SigoChat’te Ajansınızı Kurun',
      intro:
        'Yayınları siz davet edin, tek panelden yönetin ve kurduğunuz ağın doğrulanmış hareketinden komisyon kazanın. Mevcut bir SigoChat hesabı olmadan ajans olarak başvurun.',
      meta:
        'SigoChat ajans başvurusu: tek panelde yayın yönetimi, ajans kodu ve davet linki, yayın performansı, kazanç, cüzdan ve ödeme takibi. Ücretsiz başvuru, 18+ platform, 2–3 iş gününde ilk dönüş.',
      chips: ['Ajans paneli dahil', 'Kendi ajans kodunuz', 'Satır satır defter', 'Katılım ücreti yok'],
      benefitsTitle: 'Ajans programı ne sunuyor',
      benefits: [
        { h: 'Kadro için tek panel', p: 'Bekleyen davetler, aktif yayınlar, performans ve kazanç tek ekranda; hem web’de hem uygulamada.' },
        { h: 'Kod sizde, atıf sizde', p: 'Her ajansa özel kod ve davet linki üretilir. Atıf sunucu tarafında tutulur; yayın sessizce başka ajansa devredilemez.' },
        { h: 'Denetlenebilir komisyon', p: 'Her komisyon satırı dayandığı kazanç olayına, para birimine, tabana ve duruma bağlıdır. Düzeltme ters kayıtla yapılır, silme olmaz.' },
        { h: 'Doğrulama dahil', p: 'Evrak ve ödeme profili onay akışından geçer; platformda aktif ajanslar kontrolleri tamamlamış ajanslardır.' },
      ],
      eligibilityTitle: 'Ajans şartları',
      eligibility: [
        'Yasal bir muhatap belirleyebiliyorsunuz; şirket iseniz evrakla eşleşen kayıt bilgileri verebiliyorsunuz.',
        'İyi bildiğiniz bir pazarda zaten yayın yönetiyor ya da gerçekçi şekilde davet edebiliyorsunuz.',
        'Kadronuzda topluluk ve çocuk güvenliği kurallarının uygulanmasını taahhüt ediyorsunuz.',
        'Komisyon ve ödeme koşullarının etkinleştirme öncesi yazılı olarak teyit edilmesini kabul ediyorsunuz.',
        'Garantili kazanç vaadi veya yanıltıcı reklamla yayın toplama yapmıyorsunuz.',
      ],
      stepsTitle: 'Ajans onboarding adımları',
      steps: [
        { h: 'Ajans formunu gönderin', p: 'Kimlik, pazar, deneyim ve şirket bilgileri. Evraklar özel kalır; herkese açık URL istenmez.' },
        { h: 'Başvuru incelemesi', p: 'Deneyim, toplama kapasitesi, yerel pazar bilgisi ve evrak bütünlüğü değerlendirilir; eksik belge istenebilir.' },
        { h: 'Görüşme ve koşullar', p: 'Kapsam, ülke/bölge, komisyon planı ve ödeme setup’ı yazılı olarak netleştirilir.' },
        { h: 'Ajans profiliniz oluşur', p: 'Ajans kaydı, ajans kodu ve panel erişimi bir kez üretilir; onay durumunda kopyalanmaz, aktifleştirilir.' },
        { h: 'Yayın davet edin, takip edin', p: 'Kodunuzu/linkinizi paylaşın, katılım isteklerini onaylayın ve her yayını davetten ilk ödemeye izleyin.' },
      ],
      sections: [
        { h: 'İki gelir kanalı, ayrı tutulur', p: 'SigoChat bugün kullanıcı kazanım komisyonu ve yayın gelir payı olmak üzere iki kanal çalıştırır. Tetikleyicileri farklıdır ve ajans kazançları kanala göre deftere işlenir; aynı hasılat üzerinde iki kez komisyon hesaplanmaz.' },
        { h: 'Oranlar kararlaştırılır, reklamı yapılmaz', p: 'Ajans seviyeleri ve yüzdeleri yönetim ekibi tarafından ajans ve pazar bazında belirlenir ve henüz kesinleştirilmektedir. Bu sayfa mekanizmayı anlatır, rakami partner sözleşmenize bırakır — size uymayabilecek bir pazarlama rakamı yerine yazılı plan göstermeyi tercih ederiz.' },
        { h: 'Ajanslar arası veri yalıtımı', p: 'Ajans yalnız kendi yayınlarını ve kendi defterini görür. Yayınların özel mesajları ve görüntülü görüşme içerikleri ajans paneline asla açılmaz; ajans değişiminde yayınların kazancı korunur.' },
      ],
      faqTitle: 'Ajans soruları',
      faqs: [
        { q: 'Başvuru için SigoChat hesabı gerekli mi?', a: 'Hayır. Başvuru web tabanlıdır ve bir partner kaydı oluşturur. Onay sonrası güvenli aktivasyon bağlantısı gelir; aynı girişle uygulama veya web panelinden yönetirsiniz.' },
        { q: 'Hangi evraklar isteniyor?', a: 'Pazarınıza ve yapınıza göre değişir: şirket kayıt belgesi, yönettiğiniz toplulukların portföyü ve platform referansları. Yükleme gönderimde opsiyoneldir; eksik olanı ekibimiz sizden ister.' },
        { q: 'Mevcut ajans kadrosunu taşıyabilir mi?', a: 'Evet. Kodunuzla yakalanan kullanıcılar için atıf geri doldurma desteklenir; köklü ekiplerde doğrulama sonrası kadro taşınması planlanabilir.' },
        { q: 'Ajans ne zaman ve nasıl ödem alır?', a: 'Komisyon, bekleme süreli ajans cüzdanında birikir. Alt limiti geçince çekim talebi açılır; finans inceler, ikinci bir yönetici onaylar ve ödeme referansı defter satırına işlenir.' },
        { q: 'Ret veya duraklatma nedenleri neler?', a: 'Sahte evrak, teşvikli veya bot trafik, kazanç garantisiyle yayın toplama ya da kadronuzda yasak içeriğin kontrol edilmemesi. Kararlar denetim kaydına yazılır; itiraz edebilirsiniz.' },
      ],
    },
    es: {
      title: 'Programa de Agencias SigoChat — Recluta Anfitriones y Gana Comisión',
      h1: 'Crea tu agencia de creadores en SigoChat',
      intro:
        'Tú invitas anfitriones, los gestionas desde un panel y ganas comisión sobre la actividad verificada de tu red. Solicita como agencia sin tener cuenta en SigoChat.',
      meta:
        'Solicitud de agencia SigoChat: gestiona anfitriones en un panel, usa tu código de invitación, sigue rendimiento, ganancias y pagos. Gratuita, plataforma 18+.',
      chips: ['Panel de agencia incluido', 'Código propio', 'Libro por transacción', 'Sin cuota de entrada'],
      benefitsTitle: 'Qué te da el programa de agencias',
      benefits: [
        { h: 'Un panel para tu plantilla', p: 'Invitaciones pendientes, anfitriones activos, rendimiento y ganancias en una sola vista, web y app.' },
        { h: 'Tu código, tu atribución', p: 'Cada agencia recibe código y enlace únicos. La atribución se guarda en servidor: ningún anfitrión se reasigna en silencio.' },
        { h: 'Comisión auditable', p: 'Cada línea referencia el evento de ingreso, moneda, base y estado. Las correcciones son asientos de reversa, nunca borrados.' },
        { h: 'Verificación integrada', p: 'Documentos y perfil de pago pasan por un flujo de aprobación, así las agencias activas son las verificadas.' },
      ],
      eligibilityTitle: 'Requisitos de agencia',
      eligibility: [
        'Puedes indicar un contacto legal y, si eres empresa, datos de registro coherentes con tus documentos.',
        'Ya gestionas anfitriones o puedes reclutarlos de forma realista en un mercado que conoces.',
        'Te comprometes a hacer cumplir las normas de comunidad y seguridad infantil en tu plantilla.',
        'Aceptas que comisiones y pagos se confirmen por escrito antes de activarte.',
        'No usas promesas de ingreso garantizado ni publicidad engañosa para reclutar.',
      ],
      stepsTitle: 'Alta de agencia, paso a paso',
      steps: [
        { h: 'Envía el formulario de agencia', p: 'Identidad, mercado, experiencia y datos de empresa. Los documentos quedan privados, nunca en URL pública.' },
        { h: 'Revisión de la solicitud', p: 'Evaluamos experiencia, capacidad de reclutamiento, conocimiento local y completitud; podemos pedir más documentos.' },
        { h: 'Entrevista y condiciones', p: 'Definimos alcance, país o región, plan de comisiones y método de pago por escrito.' },
        { h: 'Se crea tu perfil de agencia', p: 'Registro, código y acceso al panel se generan una sola vez; la aprobación activa en lugar de duplicar.' },
        { h: 'Invita y mide', p: 'Comparte tu código o enlace, aprueba solicitudes y sigue a cada anfitrión desde la invitación hasta su primer pago.' },
      ],
      sections: [
        { h: 'Dos canales de ingreso, separados', p: 'SigoChat opera hoy comisiones de adquisición de usuarios y reparto de ingresos de creadores. Son canales distintos con disparadores distintos y la comisión de agencia se registra por canal, sin duplicar la misma facturación.' },
        { h: 'Las tarifas se acuerdan, no se anuncian', p: 'Niveles y porcentajes los configura nuestro equipo por agencia y mercado, y aún se están finalizando. Esta página explica la mecánica y deja la cifra en tu acuerdo de socios: preferimos enseñarte un plan escrito antes que un número que quizá no aplique a tu caso.' },
        { h: 'Aislamiento de datos entre agencias', p: 'Una agencia solo ve sus anfitriones y su libro. Los mensajes privados y el contenido de videollamadas nunca se exponen al panel, y cambiar de agencia conserva lo ya ganado.' },
      ],
      faqTitle: 'Preguntas de agencias',
      faqs: [
        { q: '¿Hace falta cuenta de SigoChat para solicitar?', a: 'No. La solicitud es web y crea un registro de socio. Tras la aprobación recibes un enlace de activación seguro y administras todo con ese acceso.' },
        { q: '¿Qué documentos piden?', a: 'Depende del mercado y la estructura: registro de empresa, portafolio de comunidades que gestionas y referencias de plataforma. Subirlos es opcional al enviar y te pedimos lo que falte.' },
        { q: '¿Podemos migrar nuestra plantilla?', a: 'Sí. Soportamos reatribuir usuarios capturados con tu código y, en equipos consolidados, una migración gestionada tras la verificación.' },
        { q: '¿Cuándo cobra una agencia?', a: 'La comisión se acumula en un monedero con retención. Superado el mínimo abres solicitud de pago; finanzas revisa, un segundo administrador aprueba y la referencia queda en el libro.' },
        { q: '¿Qué provoca rechazo o pausa?', a: 'Documentos falsos, tráfico de bots o incentivado, reclutar con promesas de ingreso o no controlar contenido prohibido. Las decisiones quedan auditadas y puedes apelar.' },
      ],
    },
  },
  'country-manager': {
    en: {
      title: 'SigoChat Country Manager — Lead a Market with a Global Social App',
      h1: 'Become a SigoChat Country Manager',
      intro:
        'Represent SigoChat in one country: build the host supply, onboard agencies, run local marketing and report the market with real numbers.',
      meta:
        'Country Manager at SigoChat: market ownership, agency and host ecosystem growth, local campaigns and a separate bonus agreement, with a formal application review.',
      chips: ['One country per manager', 'Separate bonus agreement', 'Agency + host ecosystem', 'Written scope'],
      benefitsTitle: 'The role in practice',
      benefits: [
        { h: 'Own a market', p: 'You are the single point of contact for your country: host growth, agency quality and local partnerships run through you.' },
        { h: 'Recruit and develop agencies', p: 'You bring in agencies, review their capability and help them reach activation, while SigoChat keeps verification and payments central.' },
        { h: 'Local marketing with real budget signals', p: 'Campaigns are planned together with the growth team using measured data from your market, not invented benchmarks.' },
        { h: 'Separate financial track', p: 'Country manager bonuses are governed by their own agreement and their own accounting records so they never mix with agency commission.' },
      ],
      eligibilityTitle: 'Who we look for',
      eligibility: [
        'Proven experience growing a marketplace, live-streaming, gaming or social app in your country.',
        'An existing network of creators, agencies, KOLs or media buyers you can actually activate.',
        'Fluent written communication in English plus your local language.',
        'Ability to travel locally for meetings and to work with a formal reporting cadence.',
        'No exclusive conflict that prevents promoting SigoChat in your market.',
      ],
      stepsTitle: 'Selection process',
      steps: [
        { h: 'Market application', p: 'Tell us about your country, your network and what you have built before.' },
        { h: 'Business plan review', p: 'We assess realistic 90-day and 12-month supply and demand plans for your market.' },
        { h: 'Scope agreement', p: 'Territory, responsibilities, reporting cadence and bonus terms are documented in a separate country manager agreement.' },
        { h: 'Launch window', p: 'You start with a defined playbook: host onboarding, first agency partners, local campaigns and measurement.' },
        { h: 'Quarterly review', p: 'Targets, budget and territory scope are revisited with real data from the platform.' },
      ],
      sections: [
        { h: 'Why a country manager instead of a marketing agency', p: 'Live social products fail in new markets when nobody owns the local supply. A country manager is accountable for both sides: enough quality hosts for visitors, and trustworthy agencies and hosts for the brand.' },
        { h: 'What we give you', p: 'Direct access to the product and growth teams, dashboards scoped to your territory, marketing assets in your language, and honest data about how your market performs — including when it underperforms.' },
        { h: 'What we expect', p: 'Compliance-first growth. No incentivised installs, no adult or minor-adjacent marketing, no claims about income that SigoChat has not approved in writing.' },
      ],
      faqTitle: 'Country manager questions',
      faqs: [
        { q: 'Is the territory exclusive?', a: 'Territory scope is defined in the agreement and usually starts non-exclusive, becoming protected once you demonstrate consistent supply and compliance. We state the scope honestly rather than promising a monopoly.' },
        { q: 'Is this a salaried position?', a: 'It is a partnership role under its own agreement, with bonus terms tied to measurable market outcomes. If you are looking for employment, we will tell you during the interview.' },
        { q: 'Do I need a company?', a: 'You need a way to sign a contract and receive payment in your country. Individuals with valid registration details can apply; many managers apply through a company.' },
        { q: 'How does this differ from the agency programme?', a: 'An agency manages its own hosts. A country manager develops the whole market, including the agencies, and is paid on a separate financial track that does not overlap agency commission.' },
      ],
    },
    tr: {
      title: 'SigoChat Ülke Müdürü — Global Bir Sosyal Uygulamayla Pazarınızı Yönetin',
      h1: 'SigoChat Ülke Müdürü Olun',
      intro:
        'Tek bir ülkeyi temsil edin: yayın arzını kurun, ajansları dahil edin, yerel pazarlamayı yürütün ve pazarı gerçek rakamlarla raporlayın.',
      meta:
        'SigoChat Ülke Müdürü rolü: pazar sahipliği, ajans ve yayın ekosistemi geliştirme, yerel kampanyalar, ayrı prim sözleşmesi ve resmi başvuru değerlendirmesi.',
      chips: ['Ülke başına bir müdür', 'Ayrı prim sözleşmesi', 'Ajans + yayın ekosistemi', 'Yazılı kapsam'],
      benefitsTitle: 'Rol günlük hayatta ne demek',
      benefits: [
        { h: 'Pazarın sahibi olun', p: 'Ülkeniz için tek muhatapsınız: yayın büyümesi, ajans kalitesi ve yerel ortaklıklar sizden geçer.' },
        { h: 'Ajans kazanın ve geliştirin', p: 'Ajansları siz getirirsiniz, yetkinliklerini birlikte değerlendirirsiniz; doğrulama ve ödeme merkezi kalır.' },
        { h: 'Gerçek veriyle pazarlama', p: 'Kampanyalar büyüme ekibiyle, pazarınızdan ölçülen verilerle planlanır; uydurma benchmark kullanılmaz.' },
        { h: 'Ayrı finans hattı', p: 'Ülke müdürü primleri kendi sözleşmesi ve kendi muhasebe kaydıyla yönetilir; ajans komisyonuyla karıştırılmaz.' },
      ],
      eligibilityTitle: 'Kimi arıyoruz',
      eligibility: [
        'Ülkenizde marketplace, canlı yayın, oyun veya sosyal uygulama büyüttüğünü kanıtlanmış deneyim.',
        'Gerçekten harekete geçirebileceğiniz bir yayın, ajans, KOL veya media buyer ağı.',
        'İngilizce artı yerel dilde akıcı yazılı iletişim.',
        'Yerel toplantılar için seyahat ve düzenli raporlama disiplinine uygunluk.',
        'Pazarınızda SigoChat’i büyütmenizi engelleyen bir münhasırlık çakışması olmaması.',
      ],
      stepsTitle: 'Seçim süreci',
      steps: [
        { h: 'Pazar başvurusu', p: 'Ülkenizi, ağınızı ve daha önce ne kurduğunuzu anlatın.' },
        { h: 'İş planı değerlendirmesi', p: 'Pazarınız için gerçekçi 90 gün ve 12 ay arz/talep planlarına bakıyoruz.' },
        { h: 'Kapsam sözleşmesi', p: 'Bölge, sorumluluklar, raporlama sıklığı ve prim koşulları ayrı bir ülke müdürlüğü sözleşmesinde netleşir.' },
        { h: 'Başlangıç planı', p: 'Belirli bir playbook ile başlarsınız: yayın onboarding, ilk ajans ortakları, yerel kampanyalar, ölçümleme.' },
        { h: 'Çeyreklik değerlendirme', p: 'Hedefler, bütçe ve bölge kapsamı platformdaki gerçek veriyle gözden geçirilir.' },
      ],
      sections: [
        { h: 'Neden pazarlama ajansı değil de ülke müdürü', p: 'Canlı sosyal ürünler yeni pazarlarda yerel arzı kimse sahiplenmediğinde başarısız olur. Ülke müdürü iki taraftan da sorumludur: ziyaretçi için yeterli kaliteli yayın, marka için güvenilen ajans ve yayınlar.' },
        { h: 'Size ne veriyoruz', p: 'Ürün ve büyüme ekibine doğrudan erişim, bölgenize özel paneller, dilinizde pazarlama materyalleri ve pazarınızın nasıl performans gösterdiğine dair dürüst veri — kötü gidiyorsa dahil.' },
        { h: 'Sizden ne bekliyoruz', p: 'Uyum öncelikli büyüme. Teşvikli kurulum yok, yetişkin veya reşit olmayan çevresinde pazarlama yok, yazılı onay vermediğimiz kazanç iddiası yok.' },
      ],
      faqTitle: 'Ülke müdürlüğü soruları',
      faqs: [
        { q: 'Bölge münhasır mı?', a: 'Kapsam sözleşmede tanımlanır ve genelde münhasır olmayan başlar; tutarlı arz ve uyum gösterdiğinizde korunur. Size tekel sözü değil, dürüst kapsam veriyoruz.' },
        { q: 'Bu bir maaşlı pozisyon mu?', a: 'Hayır, kendi sözleşmesi olan bir ortaklıktır; prim koşulları ölçülebilir pazar sonuçlarına bağlıdır. Aradığınız istihdam ise bunu görüşmede açıkça söyleriz.' },
        { q: 'Şirket zorunlu mu?', a: 'Ülkenizde sözleşme imzalayacak ve ödeme alacak bir yasal yola ihtiyacınız var. Geçerli kaydı olan kişiler de başvurabilir; birçok müdür şirket üzerinden ilerler.' },
        { q: 'Ajans programından farkı ne?', a: 'Ajans kendi yayınlarını yönetir. Ülke müdürü ajanslar dahil tüm pazarı geliştirir ve ajans komisyonuyla çakışmayan ayrı finans hattından ödenir.' },
      ],
    },
    es: {
      title: 'Director de País SigoChat — Lidera un Mercado con una App Social Global',
      h1: 'Sé Director de País de SigoChat',
      intro:
        'Representa a SigoChat en un país: construye la oferta de anfitriones, integra agencias, ejecuta marketing local y reporta el mercado con números reales.',
      meta:
        'Rol de Director de País en SigoChat: propiedad del mercado, desarrollo del ecosistema de agencias y anfitriones, campañas locales y acuerdo de bonus separado.',
      chips: ['Un director por país', 'Acuerdo de bonus aparte', 'Ecosistema de agencia y anfitriones', 'Alcance por escrito'],
      benefitsTitle: 'El rol en la práctica',
      benefits: [
        { h: 'Dueño de un mercado', p: 'Eres el contacto único de tu país: crecimiento de anfitriones, calidad de agencias y alianzas locales pasan por ti.' },
        { h: 'Recluta y desarrolla agencias', p: 'Tú traes las agencias y validas su capacidad; la verificación y los pagos siguen centralizados en SigoChat.' },
        { h: 'Marketing con datos reales', p: 'Las campañas se planifican con el equipo de crecimiento usando datos medidos de tu mercado, no benchmarks inventados.' },
        { h: 'Vía financiera separada', p: 'Los bonus de director tienen su propio acuerdo y su propia contabilidad, sin mezclarse con la comisión de agencias.' },
      ],
      eligibilityTitle: 'A quién buscamos',
      eligibility: [
        'Experiencia probada haciendo crecer un marketplace, app de live streaming, gaming o social en tu país.',
        'Una red real de creadores, agencias, KOLs o media buyers que puedas activar.',
        'Comunicación escrita fluida en inglés más tu idioma local.',
        'Disponibilidad para viajar localmente y trabajar con reportes formales.',
        'Sin exclusividades que impidan promocionar SigoChat en tu mercado.',
      ],
      stepsTitle: 'Proceso de selección',
      steps: [
        { h: 'Solicitud de mercado', p: 'Cuéntanos tu país, tu red y qué has construido antes.' },
        { h: 'Revisión del plan', p: 'Evaluamos planes realistas de oferta y demanda a 90 días y 12 meses.' },
        { h: 'Acuerdo de alcance', p: 'Territorio, responsabilidades, cadencia de reportes y bonus quedan en un acuerdo propio de director.' },
        { h: 'Arranque', p: 'Comienzas con un playbook definido: alta de anfitriones, primeras agencias, campañas locales y medición.' },
        { h: 'Revisión trimestral', p: 'Metas, presupuesto y alcance se reajustan con datos reales de la plataforma.' },
      ],
      sections: [
        { h: 'Por qué un director y no una agencia de marketing', p: 'Los productos sociales en vivo fallan en mercados nuevos cuando nadie es dueño de la oferta local. El director responde por ambos lados: suficientes anfitriones de calidad para los visitantes y agencias y anfitriones confiables para la marca.' },
        { h: 'Qué te damos', p: 'Acceso directo a los equipos de producto y crecimiento, paneles limitados a tu territorio, materiales en tu idioma y datos honestos del rendimiento, incluso cuando es malo.' },
        { h: 'Qué esperamos', p: 'Crecimiento con cumplimiento primero. Sin instalaciones pagadas, sin marketing de adultos o que roce menores, sin promesas de ingresos no aprobadas por escrito.' },
      ],
      faqTitle: 'Preguntas de directores',
      faqs: [
        { q: '¿El territorio es exclusivo?', a: 'El alcance se define en el contrato y suele empezar no exclusivo, protegiéndose cuando demuestras oferta y cumplimiento constantes. Damos un alcance honesto en lugar de prometer monopolio.' },
        { q: '¿Es un puesto asalariado?', a: 'Es una alianza bajo su propio acuerdo, con bonus ligados a resultados medibles. Si buscas empleo, te lo decimos en la entrevista.' },
        { q: '¿Necesito empresa?', a: 'Necesitas una vía legal para firmar y cobrar en tu país. Pueden solicitar personas con registro válido; muchos directores lo hacen mediante empresa.' },
        { q: '¿En qué difiere del programa de agencias?', a: 'La agencia gestiona sus anfitriones; el director desarrolla todo el mercado, incluidas las agencias, y cobra por una vía financiera que no se solapa con la comisión de agencia.' },
      ],
    },
  },
  investor: {
    en: {
      title: 'SigoChat Strategic Partners & Investors — Build in Social Communication',
      h1: 'Investor and Strategic Business Partners',
      intro:
        'SigoChat is operated by LITXTECH LTD and growing a communication-first social network worldwide. We work with investors and strategic partners on defined, documented scopes.',
      meta:
        'Strategic partnership and investment enquiries for SigoChat by LITXTECH LTD: market expansion, technology and payment integration, media and distribution.',
      chips: ['Entity-level talks', 'Defined scope first', 'Confidentiality aware', 'Structured review'],
      benefitsTitle: 'Where we partner',
      benefits: [
        { h: 'Market expansion', p: 'Partners who can open a country through distribution, local compliance or an existing user base that fits a live social product.' },
        { h: 'Technology and payments', p: 'Integrations around calling infrastructure, moderation, payouts, local payment rails or discovery — evaluated on real user impact.' },
        { h: 'Media and traffic', p: 'Owners of relevant media inventory or communities who can introduce SigoChat honestly, without incentivised installs.' },
        { h: 'Capital', p: 'Investors who want to see the operating model, unit economics and roadmap before any terms discussion.' },
      ],
      eligibilityTitle: 'How we work',
      eligibility: [
        'Discussions run at entity level with SigoChat / LITXTECH LTD, under a written scope.',
        'You bring a specific proposal: geography, product area, budget range or integration target.',
        'We exchange information with confidentiality awareness and no requirement to share your data publicly.',
        'We do not offer guaranteed returns, revenue promises or backfilled user numbers.',
        'Investment returns are handled outside the agency commission system, in separate records.',
      ],
      stepsTitle: 'Partnership process',
      steps: [
        { h: 'Send the enquiry', p: 'Tell us who you are, your market and the type of partnership you have in mind.' },
        { h: 'Scope conversation', p: 'A short call to align on objectives, constraints and what success looks like for both sides.' },
        { h: 'Documented proposal', p: 'We agree what to exchange next: metrics under NDA, technical requirements or a commercial term sheet.' },
        { h: 'Pilot or term sheet', p: 'Most partnerships start with a bounded pilot or a written term sheet before anything larger.' },
        { h: 'Contract', p: 'Legal review, signature and a defined operating cadence with reporting.' },
      ],
      sections: [
        { h: 'What SigoChat is', p: 'A communication-first social app: nearby and interest discovery, optional 1:1 video and audio calls, messaging, a public feed, virtual gifting and avatar frames, with a creator economy on top. Android and iOS builds are live, alongside web properties including this site.' },
        { h: 'What we will not tell you', p: 'We do not present projected figures as results, do not claim verified user totals we cannot show in the dashboard, and do not offer guaranteed returns. Any material number in a partnership is agreed with documentation.' },
        { h: 'Financial and legal hygiene', p: 'Partner accounting is append-only with corrections as reversing entries, payouts require a second approval, and reports can be exported. Partners can rely on this when reconciling.' },
      ],
      faqTitle: 'Partnership questions',
      faqs: [
        { q: 'Do you share metrics before an agreement?', a: 'Core public facts are on this site. Operating metrics are shared after a confidentiality agreement, and we prefer to start with a bounded pilot than a long diligence cycle.' },
        { q: 'What kinds of partnerships move fastest?', a: 'Those with a named market, a defined channel and a clear budget. Vague "global partnership" requests take longer because the scope has to be built first.' },
        { q: 'Do you accept equity or revenue-share structures?', a: 'Both have been discussed. The structure depends on the value each side contributes and is documented case by case; we do not publish standard terms here.' },
        { q: 'Is this the same as the agency programme?', a: 'No. Strategic and investor arrangements are separate from the agency commission system, tracked in their own records and contracts.' },
      ],
    },
    tr: {
      title: 'SigoChat Stratejik Ortaklar ve Yatırımcılar — Sosyal İletişimde Büyüyün',
      h1: 'Yatırımcı ve Stratejik İş Ortakları',
      intro:
        'SigoChat, LITXTECH LTD tarafından işletilen ve iletişim odaklı sosyal ağını dünya genelinde büyüten bir platformdur. Yatırımcı ve stratejik ortaklarla tanımlı, yazılı kapsamlar üzerinden çalışırız.',
      meta:
        'LITXTECH LTD bünyesindeki SigoChat için stratejik ortaklık ve yatırım başvuruları: pazar genişlemesi, teknoloji entegrasyonu, medya ortaklıkları, yapılandırılmış inceleme.',
      chips: ['Tüzel kişilik düzeyinde görüşme', 'Önce tanımlı kapsam', 'Gizlilik odaklı', 'Yapılandırılmış inceleme'],
      benefitsTitle: 'Ortaklık alanlarımız',
      benefits: [
        { h: 'Pazar genişlemesi', p: 'Dağıtım, yerel uyum veya mevcut kullanıcı tabanı ile bir ülkeyi açabilecek ortaklar.' },
        { h: 'Teknoloji ve ödeme', p: 'Arama altyapısı, moderasyon, ödeme, yerel para transferi veya keşif çevresinde entegrasyonlar — gerçek kullanıcı etkisine göre değerlendirilir.' },
        { h: 'Medya ve trafik', p: 'SigoChat’i dürüstçe tanıtabilecek, teşvikli kurulum kullanmayan medya envanteri veya topluluk sahipleri.' },
        { h: 'Sermaye', p: 'Koşuş konuşmadan önce işletim modelini, birim ekonomiyi ve yol haritasını görmek isteyen yatırımcılar.' },
      ],
      eligibilityTitle: 'Çalışma biçimimiz',
      eligibility: [
        'Görüşmeler SigoChat / LITXTECH LTD tüzel kişiliğiyle ve yazılı kapsamla yürür.',
        'Somut bir teklifiniz olur: coğrafya, ürün alanı, bütçe aralığı veya entegrasyon hedefi.',
        'Bilgi alışverişi gizlilik bilinciyle yapılır; verilerinizi herkese açık paylaşmanız istenmez.',
        'Garantili getiri, kazanç vaadi veya şişirilmiş kullanıcı sayısı sunmayız.',
        'Yatırımcı getirileri ajans komisyon sisteminden bağımsız, ayrı kayıtlarda yönetilir.',
      ],
      stepsTitle: 'Ortaklık süreci',
      steps: [
        { h: 'Başvuruyu gönderin', p: 'Kim olduğunuzu, pazarınızı ve nasıl bir ortaklık düşündüğünüzü yazın.' },
        { h: 'Kapsam görüşmesi', p: 'Kısa bir görüşmeyle hedef, kısıtlar ve iki taraf için başarı tanımı netleştirilir.' },
        { h: 'Yazılı teklif', p: 'Gizlilik sözleşmesi altında metrik, teknik gereksinim veya ticari şartname alışverişi kararlaştırılır.' },
        { h: 'Pilot veya şartname', p: 'Ortaklıkların çoğu, büyütmeden önce sınırlı bir pilot veya yazılı şartname ile başlar.' },
        { h: 'Sözleşme', p: 'Hukuk incelemesi, imza ve raporlaması tanımlı bir işletim düzeni.' },
      ],
      sections: [
        { h: 'SigoChat nedir', p: 'İletişim odaklı bir sosyal uygulama: yakın ve ilgi alanına göre keşif, isteğe bağlı birebir görüntülü/sesli arama, mesajlaşma, public akış, sanal hediye ve avatar çerçeveleri; üstünde bir yayın ekonomisi. Android ve iOS derlemeleri yayında; bu site dahil web varlıkları mevcut.' },
        { h: 'Size ne söylemeyiz', p: 'Projeksiyonları sonuç gibi sunmayız, panelde gösteremeyeceğimiz doğrulanmış kullanıcı toplamı iddia etmeyiz ve garantili getiri vermeyiz. Ortaklıktaki her kritik rakam belgeyle kararlaştırılır.' },
        { h: 'Finansal ve hukuki hijyen', p: 'Partner muhasebesi ek-yönlü ve düzeltmeler ters kayıtla işlenir; ödemeler ikinci onay gerektirir; raporlar dışa aktarılabilir. Ortaklar mutabakatta buna dayanabilir.' },
      ],
      faqTitle: 'Ortaklık soruları',
      faqs: [
        { q: 'Sözleşme öncesi metrik paylaşıyor musunuz?', a: 'Kamuya açık temel bilgiler bu sitede. Operasyonel metrikler gizlilik sözleşmesi sonrası paylaşılır; uzun bir due diligence yerine sınırlı pilotla başlamayı tercih ederiz.' },
        { q: 'Hangi ortaklıklar daha hızlı ilerler?', a: 'Belirtilmiş pazar, tanımlı kanal ve net bütçesi olanlar. Muğlak "küresel ortaklık" talepleri kapsam inşa edilmesi gerektiği için daha uzun sürer.' },
        { q: 'Pay veya gelir paylaşımı yapısı mümkün mü?', a: 'İkisi de konuşuldu. Yapı, tarafların koyduğu değere bağlıdır ve vaka bazında belgelenir; standart koşulları burada yayımlamıyoruz.' },
        { q: 'Bu ajans programıyla aynı mı?', a: 'Hayır. Stratejik ve yatırımcı düzenlemeleri ajans komisyon sisteminden ayrıdır; kendi sözleşme ve kayıtlarında izlenir.' },
      ],
    },
    es: {
      title: 'Socios Estratégicos e Inversores de SigoChat — Crecer en Comunicación Social',
      h1: 'Inversores y Socios de Negocio Estratégicos',
      intro:
        'SigoChat es operado por LITXTECH LTD y construye una red social de comunicación-first en todo el mundo. Trabajamos con inversores y socios estratégicos sobre alcances definidos y documentados.',
      meta:
        'Alianzas estratégicas e inversión en SigoChat por LITXTECH LTD: expansión de mercado, integración tecnológica, medios y distribución, con revisión estructurada y proceso reservado.',
      chips: ['Conversación a nivel de entidad', 'Primero el alcance', 'Uso reservado', 'Revisión estructurada'],
      benefitsTitle: 'Dónde asociarnos',
      benefits: [
        { h: 'Expansión de mercado', p: 'Socios que abren un país vía distribución, cumplimiento local o una base de usuarios afín a un producto social en vivo.' },
        { h: 'Tecnología y pagos', p: 'Integraciones de infraestructura de llamadas, moderación, payouts, rieles locales o descubrimiento, evaluadas por impacto real.' },
        { h: 'Medios y tráfico', p: 'Dueños de inventario mediático o comunidades que presentan SigoChat con honestidad, sin instalaciones incentivadas.' },
        { h: 'Capital', p: 'Inversores que quieren ver modelo operativo, unit economics y roadmap antes de hablar de términos.' },
      ],
      eligibilityTitle: 'Cómo trabajamos',
      eligibility: [
        'Las conversaciones son a nivel de entidad con SigoChat / LITXTECH LTD y bajo un alcance escrito.',
        'Traes una propuesta concreta: geografía, área de producto, rango de presupuesto o integración objetivo.',
        'Intercambiamos información con discreción; nunca exigimos que publiques tus datos.',
        'No ofrecemos retornos garantizados, promesas de ingresos ni cifras de usuarios infladas.',
        'Los retornos de inversión se gestionan fuera del sistema de comisiones de agencia, con registros propios.'
      ],
      stepsTitle: 'Proceso de alianza',
      steps: [
        { h: 'Envía la consulta', p: 'Quién eres, tu mercado y el tipo de alianza que imaginas.' },
        { h: 'Conversación de alcance', p: 'Una llamada corta para alinear objetivos, restricciones y éxito para ambas partes.' },
        { h: 'Propuesta documentada', p: 'Definimos qué intercambio sigue: métricas bajo NDA, requisitos técnicos o un term sheet.' },
        { h: 'Piloto o term sheet', p: 'La mayoría de alianzas empieza con un acotado piloto o un term sheet escrito antes de algo mayor.' },
        { h: 'Contrato', p: 'Revisión legal, firma y una cadencia operativa con reportes.' },
      ],
      sections: [
        { h: 'Qué es SigoChat', p: 'Una app social de comunicación primero: descubrimiento por cercanía e intereses, videollamadas y audio 1:1 opcionales, mensajería, feed público, regalos virtuales y marcos de avatar, con una economía de creadores encima. Hay builds en Android y iOS y activos web, incluido este sitio.' },
        { h: 'Qué no te diremos', p: 'No presentamos proyecciones como resultados, no afirmamos totales de usuarios que no podamos mostrar en el panel ni prometemos retornos. Cada cifra relevante se acuerda con documentación.' },
        { h: 'Higiene financiera y legal', p: 'La contabilidad de socios es de solo append con correcciones por reversa, los pagos requieren segunda aprobación y los reportes se exportan.' },
      ],
      faqTitle: 'Preguntas de alianzas',
      faqs: [
        { q: '¿Comparten métricas antes de un acuerdo?', a: 'Los hechos públicos están en este sitio. Las métricas operativas se comparten bajo acuerdo de confidencialidad; preferimos un piloto acotado antes que un due diligence largo.' },
        { q: '¿Qué alianzas avanzan más rápido?', a: 'Las que tienen mercado nombrado, canal definido y presupuesto claro. Las peticiones vagas de "alianza global" tardan porque primero hay que construir el alcance.' },
        { q: '¿Aceptan capital o revenue share?', a: 'Ambos se han discutido. La estructura depende del valor que aporta cada parte y se documenta caso por caso; no publicamos términos estándar aquí.' },
        { q: '¿Es lo mismo que el programa de agencias?', a: 'No. Los acuerdos estratégicos y de inversión son ajenos al sistema de comisión de agencias y se llevan en contratos y registros propios.' },
      ],
    },
  },
};

// Nav labels for all 17 locales (the header link exists everywhere; only the
// three localized languages get real pages).
export const PARTNER_NAV_LABELS = {
  en: 'Global Partners',
  tr: 'Küresel Partnerler',
  es: 'Socios Globales',
  ar: 'الشركاء العالميون',
  fil: 'Global Partners',
  pt: 'Parceiros Globais',
  fr: 'Partenaires Mondiaux',
  de: 'Globale Partner',
  ru: 'Глобальные партнёры',
  hi: 'ग्लोबल पार्टनर',
  id: 'Mitra Global',
  th: 'พันธมิตรระดับโลก',
  ja: 'グローバルパートナー',
  ko: '글로벌 파트너',
  zh: '全球合作伙伴',
  ms: 'Rakan Global',
  fa: 'شرکای جهانی',
};

const capitalize = (value) => (value ? value.charAt(0).toUpperCase() + value.slice(1) : value);

function localized(code) {
  return PARTNER_LANGUAGES.includes(code) ? code : 'en';
}

function rootSlug(code) {
  return PARTNER_ROOT_SLUGS[code] || PARTNER_ROOT_SLUGS.en;
}

function categorySlug(code, category) {
  const table = PARTNER_CATEGORY_SLUGS[category];
  if (!table) return null;
  return table[code] || table.en;
}

// Returns { en, tr, es } alternates for a hub or category page.
function alternatesFor(code, category) {
  const list = PARTNER_LANGUAGES.map((lc) => ({
    hreflang: getLanguage(lc).hreflang,
    path: partnerPathFor(lc, category),
  }));
  return list;
}

export function partnerContent(code, key) {
  const lc = localized(code);
  const source = key === 'hub' ? COPY.hub : CATEGORY_COPY[key];
  return (source && (source[lc] || source.en)) || null;
}

export function partnerPathFor(langCode, category) {
  const lc = localized(langCode);
  const root = rootSlug(lc);
  if (!category || category === 'hub') return `/${lc}/${root}/`;
  const child = categorySlug(lc, category) || categorySlug('en', category);
  if (!child) return `/${lc}/${root}/`;
  return `/${lc}/${root}/${child}/`;
}

let cache = null;

export function partnerPages() {
  if (cache) return cache;
  const pages = [];
  for (const langCode of PARTNER_LANGUAGES) {
    const lang = getLanguage(langCode);
    for (const key of ['hub', ...PARTNER_CATEGORY_ORDER]) {
      const content = partnerContent(langCode, key);
      if (!content) continue;
      const path = partnerPathFor(langCode, key);
      pages.push({
        lang,
        htmlLang: lang.htmlLang,
        dir: lang.dir,
        type: 'partner',
        category: key,
        program: PARTNER_PROGRAMS[key] || null,
        path,
        canonical: `https://sigochat.com${path}`,
        title: content.title,
        description: content.meta,
        h1: content.h1,
        intro: content.intro,
        data: {
          key,
          content,
          hubPath: partnerPathFor(langCode, 'hub'),
          quickFacts: content.chips || [],
          benefits: content.benefits || [],
          benefitsTitle: content.benefitsTitle,
          eligibility: content.eligibility || [],
          eligibilityTitle: content.eligibilityTitle,
          sections: content.sections || [],
          // data.steps feeds HowTo schema for landing/apply pages. This family
          // publishes FAQPage only, so the visual process list lives in
          // data.process and no stray HowTo node is emitted.
          steps: [],
          process: content.steps || [],
          faqs: content.faqs || [],
          faqTitle: content.faqTitle,
          categories: PARTNER_CATEGORY_ORDER.map((cat) => ({
            key: cat,
            href: partnerPathFor(langCode, cat),
            title: (COPY.hub[localized(langCode)].cardTitles || {})[cat],
            blurb: (COPY.hub[localized(langCode)].cardBlurbs || {})[cat],
          })),
        },
        alternates: alternatesFor(langCode, key),
        xDefault: partnerPathFor('en', key),
        lastmod: PARTNER_UPDATED,
        priority: key === 'agency' ? '0.9' : key === 'hub' ? '0.9' : '0.8',
        changefreq: 'monthly',
      });
    }
  }
  cache = pages;
  return pages;
}

let pathIndexCache = null;
function pathIndex() {
  if (!pathIndexCache) {
    pathIndexCache = new Map();
    for (const page of partnerPages()) pathIndexCache.set(page.path, page);
  }
  return pathIndexCache;
}

export function partnerPageForPath(path) {
  return pathIndex().get(path) || null;
}

export function partnerCategoryLabel(langCode, key) {
  const hub = COPY.hub[localized(langCode)] || COPY.hub.en;
  return (hub.cardTitles || {})[key] || capitalize(key.replace(/-/g, ' '));
}

export function partnerRootSlugCount() {
  return Object.keys(PARTNER_ROOT_SLUGS).length;
}
