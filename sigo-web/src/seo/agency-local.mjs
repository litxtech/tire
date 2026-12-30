// Agency location cluster: one page per Turkish province and one per country in
// the locales where the agency program is written in that language.
//
// The cluster deliberately reuses what the site already knows instead of
// inventing a second dataset:
//   * province names, real district names and local notes come from cities.mjs,
//   * country names and facts come from countries.mjs,
//   * every page nests under the locale's existing agency landing, so there is
//     exactly one agency hub per language (no competing duplicate hub),
//   * each page links to the real city/country chat page for the same place and
//     to the locale's agency application page.
// Nothing here claims that an agency exists in a place, and no user, revenue or
// conversion numbers are produced.

import { SITE, absolute } from './config.mjs';
import { getLanguage } from './languages/index.mjs';
import { COUNTRIES } from './countries.mjs';
import { CITIES, citiesForCountry, cityPath } from './cities.mjs';
import { LANDINGS } from './landings.mjs';
import { applyPathFor } from './apply.mjs';
import {
  AGENCY_LOCAL_LANGUAGES,
  AGENCY_PLACE_SUFFIX,
  agencyUi,
  buildCountryAgencyCopy,
  buildTrAgencyPlaceCopy,
  fill,
  hash,
  listJoin,
  pick,
  supportMailto,
} from './agency-copy.mjs';

export const AGENCY_LOCAL_TYPE = 'agencyLocal';

// Seven geographical regions of Türkiye, used only to group the province index.
const TR_REGIONS = [
  ['Marmara Bölgesi', ['istanbul', 'tekirdag', 'edirne', 'kirklareli', 'balikesir', 'canakkale', 'bursa', 'yalova', 'kocaeli', 'sakarya', 'bilecik']],
  ['Ege Bölgesi', ['izmir', 'aydin', 'denizli', 'mugla', 'manisa', 'kutahya', 'usak', 'afyonkarahisar']],
  ['Akdeniz Bölgesi', ['antalya', 'burdur', 'isparta', 'mersin', 'adana', 'kahramanmaras', 'osmaniye', 'hatay']],
  ['İç Anadolu Bölgesi', ['ankara', 'cankiri', 'kirikkale', 'konya', 'karaman', 'aksaray', 'nigde', 'nevsehir', 'kayseri', 'sivas', 'yozgat', 'kirsehir', 'eskisehir']],
  ['Karadeniz Bölgesi', ['zonguldak', 'karabuk', 'bartin', 'duzce', 'bolu', 'kastamonu', 'corum', 'sinop', 'samsun', 'amasya', 'tokat', 'ordu', 'giresun', 'gumushane', 'bayburt', 'trabzon', 'rize', 'artvin']],
  ['Doğu Anadolu Bölgesi', ['erzurum', 'erzincan', 'tunceli', 'bingol', 'elazig', 'malatya', 'van', 'mus', 'bitlis', 'hakkari', 'agri', 'kars', 'igdir', 'ardahan']],
  ['Güneydoğu Anadolu Bölgesi', ['gaziantep', 'adiyaman', 'kilis', 'sanliurfa', 'diyarbakir', 'mardin', 'batman', 'sirnak', 'siirt']],
];

const TR_REGION_OF = new Map(
  TR_REGIONS.flatMap(([region, slugs]) => slugs.map((slug) => [slug, region])),
);

const TR_PROVINCE_COUNTRIES = 'tr-turkiye';

// Locales that carry country-level agency pages. Turkish uses provinces instead,
// because Türkiye is the market where il-level intent actually exists.
const COUNTRY_CHILD_LANGUAGES = AGENCY_LOCAL_LANGUAGES.filter((code) => code !== 'tr');

export function agencyHub(language) {
  return LANDINGS.find((item) => item.language === language && item.topic === 'agency') || null;
}

export function agencyHubPath(language) {
  const hub = agencyHub(language);
  return hub ? `/${hub.language}/${hub.slug}/` : null;
}

function districtNames(areas) {
  return String(areas || '')
    .split(/,|\s+ve\s+/i)
    .map((item) => item.trim().replace(/^ve\s+/i, ''))
    .filter(Boolean);
}

function trChildren(hubPath) {
  const ui = agencyUi('tr');
  const cities = CITIES.filter((city) => city.countryKey === TR_PROVINCE_COUNTRIES);
  const chat = (name) => ui.chatLabel.replace('{name}', name);
  return cities.map((city, index) => ({
    key: `agency-tr-${city.slug}`,
    language: 'tr',
    kind: 'province',
    slug: city.slug,
    name: city.name,
    areas: city.areas,
    note: city.note,
    districtList: districtNames(city.areas),
    region: TR_REGION_OF.get(city.slug) || 'Türkiye',
    hreflang: city.hreflang,
    hubPath,
    path: `${hubPath}${city.slug}/`,
    placeLinks: [
      { href: `/${city.language}/${city.countrySlug}/${city.slug}/`, label: chat(city.name) },
      { href: `/${city.language}/${city.countrySlug}/`, label: chat('Türkiye') },
    ],
    index,
  }));
}

function countryChildren(language, hubPath) {
  const ui = agencyUi(language);
  return COUNTRIES.filter((country) => country.language === language).map((country, index) => {
    const cities = citiesForCountry(country.key);
    const names = cities.slice(0, 4).map((city) => city.name);
    return {
      key: `agency-${language}-${country.slug}`,
      language,
      kind: 'country',
      slug: country.slug,
      name: country.name,
      countryKey: country.key,
      cluster: country.cluster,
      cities: names.length ? listJoin(names, language) : country.name,
      cityPages: cities.slice(0, 4).map((city) => ({ href: cityPath(city), label: city.name })),
      hreflang: country.hreflang,
      hubPath,
      path: `${hubPath}${country.slug}/`,
      placeLinks: [
        { href: `/${country.language}/${country.slug}/`, label: ui.chatLabel.replace('{name}', country.name) },
      ],
      index,
    };
  });
}

function siblingsOf(list, item, count = 6) {
  const out = [];
  const pool = list.filter((candidate) => candidate.region && candidate.region === item.region);
  const source = pool.length >= 3 ? pool : list;
  const start = source.findIndex((candidate) => candidate.key === item.key);
  for (let step = 1; out.length < count && step < source.length; step += 1) {
    const candidate = source[(start + step) % source.length];
    if (candidate && candidate.key !== item.key) out.push(candidate);
  }
  return out;
}

// Compliance band repeated at the bottom of every location page, with the place
// name inside it. The rules themselves live on the agency landing and the policy
// page; this block exists so no province or country page can be read as an
// income promise, and so coins are never presented as cash.
const AGENCY_NOTICE = {
  tr: {
    h: 'Ajans sayfası hakkında dürüst not',
    p:
      'Sigo ajanslığı satın alınan bir ürün değildir: {name} için başvuru ücretsizdir ve onaylanma hakkı garanti edilmez. ' +
      'Komisyon yalnızca sunucunun doğrulayabildiği etkinliklerden hesaplanır; ajansın kendi ekran görüntüleri belirleyici değildir. ' +
      'Platformdaki coinler nakit para değildir ve bakiye gelir olarak sunulamaz. Hiçbir ile, ilçeye veya ülkeye — {name} dahil — sabit kazanç taahhüdü verilmez; ' +
      'ödemeler kimlik ve banka doğrulaması tamamlanana kadar incelemede kalır, kayıtlar silinmez biçimde tutulur ve düzeltme ayrı bir ters kayıt olarak yazılır. ' +
      'Sigo 18 yaş üstü yetişkinler içindir ve ajans bu kuralı çalıştığı içerik üreticileri için de uygular.',
  },
  en: {
    h: 'Honest note about this agency page',
    p:
      'A Sigo agency for {name} is not a product you buy: the application is free and approval is never a right. ' +
      'Commission comes only from activity the server can verify, so screenshots from an agency are not evidence of earnings. ' +
      'Coins on the platform are not cash, and a wallet balance must never be presented as income. No province, district or country — including {name} — carries a fixed payout promise. ' +
      'Payments stay under review until identity and bank details are verified, financial records are append-only and corrections run as reversals. ' +
      'Sigo is for adults aged 18 and over, and an agency applies that rule to the creators it works with.',
  },
  es: {
    h: 'Nota honesta sobre esta página de agencia',
    p:
      'La agencia de Sigo para {name} no es un producto que se compra: la solicitud es gratuita y la aprobación nunca es un derecho. ' +
      'La comisión proviene solo de la actividad que el servidor puede verificar, por lo que las capturas de una agencia no son prueba de ingresos. ' +
      'Las monedas de la plataforma no son dinero en efectivo y un saldo nunca debe presentarse como ganancia. Ninguna provincia, distrito o país, incluido {name}, tiene una promesa de pagos fijos. ' +
      'Los pagos siguen en revisión hasta que se verifican la identidad y los datos bancarios, y el registro financiero solo se amplía con correcciones por reversión. ' +
      'Sigo es para mayores de 18 años y la agencia aplica esa regla a los creadores con los que trabaja.',
  },
  ar: {
    h: 'ملاحظة صريحة عن صفحة الوكالة هذه',
    p:
      'وكالة سيغو في {name} ليست منتجاً يُشترى: التقديم مجاني والقبول ليس حقاً مكتسباً. ' +
      'تُحسب العمولة فقط من الأنشطة التي يستطيع الخادم التحقق منها، لذلك لا تُعد لقطات الوكالة دليلاً على الأرباح. ' +
      'عملات المنصة ليست نقوداً، ولا يجوز عرض الرصيد على أنه دخل. لا يوجد التزام بدفع مبالغ ثابتة في أي محافظة أو مدينة أو دولة، بما فيها {name}. ' +
      'تبقى المدفوعات قيد المراجعة حتى يتم التحقق من الهوية والبيانات المصرفية، وسجلّات المالية تُضاف فقط وتُصحح عبر قيود عكسية. ' +
      'سيغو مخصص للبالغين 18 عاماً فأكثر، وعلى الوكالة تطبيق هذا الشرط على صانعي المحتوى الذين تعمل معهم.',
  },
  pt: {
    h: 'Nota honesta sobre esta página de agência',
    p:
      'A agência Sigo em {name} não é um produto que se compra: a inscrição é gratuita e a aprovação nunca é um direito. ' +
      'A comissão vem apenas de atividade que o servidor consegue verificar, portanto capturas de tela de uma agência não são prova de rendimento. ' +
      'As moedas da plataforma não são dinheiro em espécie e um saldo nunca deve ser apresentado como renda. Nenhuma província, distrito ou país — incluindo {name} — traz promessa de pagamento fixo. ' +
      'Os pagamentos permanecem em revisão até identidade e dados bancários serem verificados, e o registro financeiro aceita apenas acréscimos e estornos. ' +
      'O Sigo é para maiores de 18 anos, e a agência aplica essa regra aos criadores com quem trabalha.',
  },
  fr: {
    h: 'Précision honnête sur cette page agence',
    p:
      "L'agence Sigo pour {name} n'est pas un produit que l'on achète : la demande est gratuite et l'acceptation n'est jamais un droit. " +
      "La commission provient uniquement des activités que le serveur peut vérifier ; les captures d'écran d'une agence ne prouvent donc aucun gain. " +
      "Les jetons de la plateforme ne sont pas de l'argent comptant et un solde ne doit jamais être présenté comme un revenu. Aucune province, aucun district ni aucun pays, y compris {name}, ne porte de promesse de paiement fixe. " +
      "Les paiements restent en révision tant que l'identité et les coordonnées bancaires ne sont pas vérifiées, et les écritures financières sont appendues avec des contre-passations. " +
      'Sigo est réservé aux adultes de 18 ans et plus, et l’agence applique cette règle aux créateurs avec lesquels elle travaille.',
  },
  de: {
    h: 'Ehrlicher Hinweis zu dieser Agenturseite',
    p:
      'Eine Sigo-Agentur für {name} ist kein kaufbares Produkt: Die Bewerbung ist kostenlos, ein Anspruch auf Zulassung besteht nicht. ' +
      'Provision entsteht ausschließlich aus Aktivitäten, die der Server nachprüfen kann; Bildschirmfotos einer Agentur sind kein Verdienstnachweis. ' +
      'Münzen der Plattform sind kein Bargeld, und ein Guthaben darf nicht als Einnahme dargestellt werden. Für keine Provinz, keinen Landkreis und kein Land — auch nicht für {name} — gibt es eine feste Auszahlungszusage. ' +
      'Auszahlungen bleiben bis zur Bestätigung von Identität und Bankdaten in Prüfung, und Finanzdaten werden nur ergänzt sowie über Gegenbuchungen berichtigt. ' +
      'Sigo ist für Erwachsene ab 18 Jahren, und die Agentur setzt diese Regel auch bei ihren Creator durch.',
  },
  ru: {
    h: 'Честное примечание к этой агентской странице',
    p:
      'Агентство Sigo для {name} нельзя купить: заявка бесплатна, а одобрение не является автоматическим правом. ' +
      'Комиссия начисляется только по активностям, которые сервер может подтвердить, поэтому скриншоты агентства не служат доказательством дохода. ' +
      'Монеты платформы — не наличные, и остаток на кошельке нельзя подавать как заработок. Ни для провинции, ни для района или страны, включая {name}, фиксированное обещание выплат не даётся. ' +
      'Выплаты остаются на проверке, пока не подтверждены личность и банковские реквизиты, а финансовые записи только добавляются и исправляются обратными проводками. ' +
      'Sigo предназначен для взрослых от 18 лет, и агентство применяет это правило к авторам, с которыми работает.',
  },
};

function agencyNotice(language, place) {
  const notice = AGENCY_NOTICE[language];
  if (!notice) return null;
  return { h: notice.h, p: fill(notice.p, { name: place.name }) };
}

function buildPlaceData(place, list) {
  const ui = agencyUi(place.language);
  const copy =
    place.kind === 'province'
      ? buildTrAgencyPlaceCopy(place)
      : buildCountryAgencyCopy({ language: place.language, name: place.name, slug: place.slug }, {
          cities: place.cities,
          note: '',
        });
  const siblings = siblingsOf(list, place);
  const applyHref = applyPathFor(place.language, 'agency');
  const hubLabel = ui.hubLabel;
  const suffix = AGENCY_PLACE_SUFFIX[place.language] || AGENCY_PLACE_SUFFIX.en;

  const links = [
    { href: place.hubPath, label: hubLabel },
    ...place.placeLinks,
    ...siblings.map((item) => ({ href: item.path, label: `${item.name} ${suffix}` })),
    { href: applyHref, label: ui.ctaLabel },
    { href: '/legal/agency', label: ui.rulesLabel },
  ];

  // Country pages borrow their locale's agency landing for the program
  // explanation, so the rules are translated once and never re-worded badly.
  if (place.kind === 'country') {
    const hub = agencyHub(place.language);
    const seed = hash(`${place.language}|agency-hub|${place.slug}`);
    const hubSections = (hub?.sections || []).filter((section) => section && section.h && section.p);
    const hubFaqs = (hub?.faqs || []).filter((faq) => faq && faq.q && faq.a);
    for (let step = 0; step < 12 && copy.sections.length < 5; step += 1) {
      const section = hubSections[(seed + step * 3) % Math.max(1, hubSections.length)];
      if (section && !copy.sections.some((item) => item.h === section.h)) copy.sections.push(section);
    }
    for (let step = 0; step < 12 && copy.faqs.length < 5; step += 1) {
      const faq = hubFaqs[(seed + step * 2 + 1) % Math.max(1, hubFaqs.length)];
      if (faq && !copy.faqs.some((item) => item.q === faq.q)) copy.faqs.push(faq);
    }
  }

  return {
    ...copy,
    topic: 'agency',
    place,
    hubPath: place.hubPath,
    hubLabel,
    h1: copy.h1,
    intro: copy.intro,
    stepsTitle: ui.stepsTitle.replace('{name}', place.name),
    checklistTitle: ui.checklistTitle.replace('{name}', place.name),
    faqTitle: ui.faqTitle.replace('{name}', place.name),
    linksTitle: ui.linksTitle,
    links,
    chips:
      place.kind === 'province'
        ? { title: ui.districtsLabel, items: place.districtList }
        : place.cityPages.length
          ? { title: ui.districtsLabel, items: place.cityPages.map((city) => city.label) }
          : null,
    chipLinks: place.kind === 'country' ? place.cityPages : [],
    applyCta: {
      title: ui.ctaTitle.replace('{name}', place.name),
      body: ui.ctaBody.replace('{name}', place.name),
      label: copy.cta ? copy.cta.label : ui.ctaLabel,
      href: applyHref,
    },
    nearbyLabel: ui.nearbyLabel,
    notice: agencyNotice(place.language, place),
    contact: supportMailto(place.language, place.name),
    placeLd:
      place.kind === 'province'
        ? {
            '@type': 'AdministrativeArea',
            name: place.name,
            containedIn: { '@type': 'Country', name: 'Türkiye' },
          }
        : { '@type': 'Country', name: place.name },
  };
}

let cache = null;

function build() {
  if (cache) return cache;
  const pages = [];
  const byPath = new Map();
  const byPlace = new Map();
  const childrenByLanguage = new Map();

  const pushPlace = (place, list) => {
    const lang = getLanguage(place.language);
    if (!lang) throw new Error(`Unknown language for agency place: ${place.language}`);
    let data = null;
    const load = () => {
      if (!data) data = buildPlaceData(place, list);
      return data;
    };
    const page = {
      lang,
      htmlLang: lang.htmlLang,
      dir: lang.dir,
      type: AGENCY_LOCAL_TYPE,
      topic: 'agency',
      path: place.path,
      canonical: absolute(place.path),
      get title() {
        return load().title;
      },
      get description() {
        return load().description;
      },
      get h1() {
        return load().h1;
      },
      data: {
        get topic() {
          return 'agency';
        },
        get hubPath() {
          return place.hubPath;
        },
        get hubLabel() {
          return load().hubLabel;
        },
        get place() {
          return place;
        },
        get name() {
          return place.name;
        },
        get meta() {
          return { title: load().title, description: load().description };
        },
        get h1() {
          return load().h1;
        },
        get intro() {
          return load().intro;
        },
        get sections() {
          return load().sections;
        },
        get faqs() {
          return load().faqs;
        },
        get steps() {
          return load().steps;
        },
        get stepsTitle() {
          return load().stepsTitle;
        },
        get quickFacts() {
          return load().quickFacts;
        },
        get checklist() {
          return load().checklist;
        },
        get checklistTitle() {
          return load().checklistTitle;
        },
        get links() {
          return load().links;
        },
        get linksTitle() {
          return load().linksTitle;
        },
        get chips() {
          return load().chips;
        },
        get chipLinks() {
          return load().chipLinks;
        },
        get applyCta() {
          return load().applyCta;
        },
        get notice() {
          return load().notice;
        },
        get placeLd() {
          return load().placeLd;
        },
        get contact() {
          return load().contact;
        },
      },
      alternates: [{ hreflang: lang.hreflang, path: place.path, language: lang.code }],
      xDefault: null,
      lastmod: SITE.lastmod,
      priority: '0.7',
      changefreq: 'monthly',
      region: place.hreflang,
    };
    pages.push(page);
    byPath.set(place.path, page);
    byPlace.set(`${place.language}|${place.kind}|${place.slug}`, place.path);
    if (!childrenByLanguage.has(place.language)) childrenByLanguage.set(place.language, []);
    childrenByLanguage.get(place.language).push({ place, page });
  };

  const trHub = agencyHubPath('tr');
  if (!trHub) throw new Error('Turkish agency landing is missing; agency province pages cannot build');
  const trPlaces = trChildren(trHub);
  for (const place of trPlaces) pushPlace(place, trPlaces);

  for (const language of COUNTRY_CHILD_LANGUAGES) {
    const hub = agencyHubPath(language);
    if (!hub) continue;
    const places = countryChildren(language, hub);
    for (const place of places) pushPlace(place, places);
  }

  cache = { pages, byPath, byPlace, childrenByLanguage, trPlaces };
  return cache;
}

// ---------------------------------------------------------------------------
// Reverse lookups
// ---------------------------------------------------------------------------
// The location cluster is only worth building if the site's strongest pages hand
// it authority, so city and country pages ask these helpers for the agency page
// that covers the very same place. Lookups never invent a URL: they either return
// a page that exists in this build or null.

export function agencyPathForPlace(language, kind, slug) {
  return build().byPlace.get(`${language}|${kind}|${slug}`) || null;
}

// A city links to its province page (Türkiye) or to its country's agency page,
// never to a generic hub, so the anchor text always matches the destination.
export function agencyLinkForCity(city) {
  if (!city) return null;
  if (city.countryKey === TR_PROVINCE_COUNTRIES) {
    return agencyPathForPlace(city.language, 'province', city.slug);
  }
  const sameLanguageCountry = COUNTRIES.find(
    (country) => country.cluster === city.countryCluster && country.language === city.language,
  );
  return sameLanguageCountry
    ? agencyPathForPlace(city.language, 'country', sameLanguageCountry.slug)
    : null;
}

// A country page has a dedicated agency page in the cluster languages; elsewhere
// the locale's own agency hub is the honest destination.
export function agencyLinkForCountry(country) {
  if (!country) return null;
  return (
    agencyPathForPlace(country.language, 'country', country.slug) || agencyHubPath(country.language)
  );
}

export function agencyLocalPages() {
  return build().pages;
}

export function agencyLocalForPath(path) {
  return build().byPath.get(path) || null;
}

export function agencyLocalExists(path) {
  return build().byPath.has(path);
}

// Province/country index rendered on the locale's agency hub page. Turkish is
// grouped by geographical region, other locales list their countries.
let gridCache = new Map();
export function agencyHubGrid(language) {
  if (gridCache.has(language)) return gridCache.get(language);
  const entries = build().childrenByLanguage.get(language) || [];
  const ui = agencyUi(language);
  let grid = null;
  if (entries.length) {
    if (language === 'tr') {
      grid = TR_REGIONS.map(([region]) => ({
        h: region,
        items: entries
          .filter((entry) => entry.place.region === region)
          .map((entry) => ({ href: entry.place.path, label: entry.place.name })),
      })).filter((group) => group.items.length);
    } else {
      grid = [
        {
          h: ui.gridTitle,
          items: entries
            .slice()
            .sort((a, b) => a.place.name.localeCompare(b.place.name))
            .map((entry) => ({ href: entry.place.path, label: entry.place.name })),
        },
      ];
    }
  }
  gridCache.set(language, grid);
  return grid;
}

export function agencyHubGridNote(language) {
  const grid = agencyHubGrid(language);
  if (!grid || !grid.length) return null;
  return agencyUi(language).gridNote;
}

export function agencyPlaceCount(language) {
  return (build().childrenByLanguage.get(language) || []).length;
}
