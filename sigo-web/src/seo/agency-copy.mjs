// Copy bank for the agency location pages (agency-local.mjs).
//
// Every string here stays inside what the program actually does: free
// application, 18+ adults only, approved referral codes, server-calculated
// commission, an append-only ledger, verified destinations and finance review.
// No city is described as an existing agency, no user or income numbers are
// invented and no payout is promised. `{name}`, `{areas}`, `{note}` and
// `{region}` are filled from the real province/country datasets.

import { hash } from './local-copy-tr.mjs';

const WIDE = /[ᄀ-ᅿ⺀-鿿가-힯豈-﫿＀-￯]/;

export function displayLength(text) {
  let width = 0;
  for (const char of String(text)) width += WIDE.test(char) ? 2 : 1;
  return width;
}

function pick(list, seed) {
  return list[Math.abs(seed) % list.length];
}

function fill(template, vars) {
  return String(template)
    .replace(/\{(\w+)\}/g, (match, key) =>
      vars[key] === undefined || vars[key] === null || vars[key] === '' ? match : String(vars[key]),
    )
    .replace(/\{[a-z]+\}/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:!?…])/g, '$1')
    .trim();
}

function shorten(text, max) {
  let out = String(text).trim();
  if (displayLength(out) <= max) return out;
  out = out.replace(/[.,;:]\s*$/, '');
  while (displayLength(out) > max - 1 && out.length > 40) {
    const cut = out.slice(0, Math.max(30, Math.floor(out.length * ((max - 1) / displayLength(out)))));
    const lastSpace = cut.lastIndexOf(' ');
    out = (lastSpace > cut.length * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[,.;:]\s*$/, '').trimEnd();
  }
  return `${out}…`;
}

// Short descriptions are padded with the locale's own program tagline, never a
// Turkish one.
const DESCRIPTION_PAD = {
  tr: 'Sigo 18+ ajans programı.',
  en: 'The Sigo agency program is for adults 18 and over.',
  es: 'El programa de agencias Sigo es para mayores de 18.',
  ar: 'برنامج وكالات سيغو مخصص للبالغين 18 عاماً فأكثر.',
  pt: 'O programa de agências Sigo é para maiores de 18 anos.',
  fr: 'Le programme agences Sigo est réservé aux 18 ans et plus.',
  de: 'Das Sigo-Agenturprogramm ist für Erwachsene ab 18 Jahren.',
  ru: 'Агентская программа Sigo предназначена для лиц от 18 лет.',
};

function fitDescription(text, language = 'tr') {
  let out = shorten(text, 188);
  if (displayLength(out) >= 70) return out;
  return `${out} ${DESCRIPTION_PAD[language] || DESCRIPTION_PAD.en}`.slice(0, 185);
}

// "A, B and C" in the language of the page; Turkish defaults to "ve".
const LIST_CONJUNCTION = {
  tr: 've',
  en: 'and',
  es: 'y',
  ar: 'و',
  pt: 'e',
  fr: 'et',
  de: 'und',
  ru: 'и',
};

function listJoin(items, language = 'tr') {
  if (items.length <= 1) return items[0] || '';
  return `${items.slice(0, -1).join(', ')} ${LIST_CONJUNCTION[language] || 'and'} ${items[items.length - 1]}`;
}

// Turkish case suffixes for place names. Only the productive eight-consonant
// rule is applied, which is what the 81 province and 98 country names need:
// İstanbul -> İstanbul'da, Bilecik -> Bilecik'te, Muş -> Muş'tan.
const VOWELS = 'aeıioöuü';
const BACK_VOWELS = 'aıou';
const HARD_CONSONANTS = ['f', 's', 't', 'k', 'ç', 'ş', 'h', 'p'];

function stemCase(name) {
  const clean = String(name).trim();
  const chars = [...clean];
  let vowel = 'a';
  for (const ch of chars) {
    const low = ch.toLocaleLowerCase('tr');
    if (VOWELS.includes(low)) vowel = low;
  }
  const last = chars.length ? chars[chars.length - 1].toLocaleLowerCase('tr') : '';
  return {
    clean,
    vowel: BACK_VOWELS.includes(vowel) ? 'a' : 'e',
    hard: HARD_CONSONANTS.includes(last),
  };
}

export function trLocative(name) {
  const s = stemCase(name);
  return `${s.clean}'${s.hard ? 't' : 'd'}${s.vowel}`;
}

export function trAblative(name) {
  const s = stemCase(name);
  return `${s.clean}'${s.hard ? 't' : 'd'}${s.vowel}n`;
}

export { hash, pick, fill, listJoin };

// ---------------------------------------------------------------------------
// Shared UI labels (section headings, CTA, breadcrumb names) per language
// ---------------------------------------------------------------------------

export const AGENCY_LOCAL_UI = {
  tr: {
    hubLabel: 'Ajans Programı',
    rulesLabel: 'Ajans programı kuralları',
    chatLabel: '{name} görüntülü sohbet',
    gridTitle: 'İllere göre Sigo ajans programı',
    gridNote: 'Her il sayfası aynı programı anlatır: başvuru, doğrulama, onaylı kod, sunucu hesaplı komisyon ve ödeme talebi. Şehrin sayfası o ile ait kurulum notlarını taşır.',
    districtsLabel: 'İlçeler ve merkezler',
    nearbyLabel: 'Yakındaki iller',
    linksTitle: 'Ajans için ilgili sayfalar',
    stepsTitle: '{name} ajans başvurusu adım adım',
    checklistTitle: 'Başvurudan önce hazırlık listesi',
    faqTitle: '{name} ajans programı hakkında sık sorulanlar',
    ctaTitle: '{name} için ajans başvurusu',
    ctaBody: 'Formu doldur, şehir ve ajans modelini seç. İnceleme ve doğrulama sonrası kodların, ekip rollerinin ve komisyon planının kurulumu ajans panelinden yapılır.',
    ctaLabel: 'Ajans başvurusu yap',
    siblingLabel: 'Diğer iller',
    relatedCountryLabel: 'Ülke sayfası',
  },
  en: {
    hubLabel: 'Agency Program',
    rulesLabel: 'Agency program terms',
    chatLabel: '{name} video chat',
    gridTitle: 'Sigo agency program by country',
    gridNote: 'Every country page describes the same program: application, verification, approved codes, server-calculated commission and payout requests, with notes specific to that market.',
    districtsLabel: 'Major cities on Sigo',
    nearbyLabel: 'Other countries',
    linksTitle: 'Related agency pages',
    stepsTitle: 'How the {name} agency application runs',
    checklistTitle: 'Before you apply in {name}',
    faqTitle: '{name} agency program questions',
    ctaTitle: 'Apply as an agency in {name}',
    ctaBody: 'Fill the form, choose the country and the agency model. After review and verification, codes, team roles and the commission plan are set up in the agency portal.',
    ctaLabel: 'Open the agency application',
    siblingLabel: 'Other countries',
    relatedCountryLabel: 'Country page',
  },
  es: {
    hubLabel: 'Programa de agencias',
    rulesLabel: 'Condiciones del programa de agencias',
    chatLabel: 'videollamada en {name}',
    gridTitle: 'Programa de agencias Sigo por país',
    gridNote: 'Cada página de país describe el mismo programa: solicitud, verificación, códigos aprobados, comisión calculada en el servidor y solicitud de pago, con notas del mercado.',
    districtsLabel: 'Ciudades principales',
    nearbyLabel: 'Otros países',
    linksTitle: 'Páginas relacionadas',
    stepsTitle: 'Cómo es la solicitud de agencia en {name}',
    checklistTitle: 'Antes de solicitar en {name}',
    faqTitle: 'Preguntas del programa de agencias en {name}',
    ctaTitle: 'Solicita como agencia en {name}',
    ctaBody: 'Completa el formulario, indica el país y el modelo de agencia. Tras la revisión y la verificación, códigos, roles y plan de comisión se configuran en el panel de agencia.',
    ctaLabel: 'Abrir la solicitud de agencia',
    siblingLabel: 'Otros países',
    relatedCountryLabel: 'Página del país',
  },
  ar: {
    hubLabel: 'برنامج الوكالات',
    rulesLabel: 'شروط برنامج الوكالات',
    chatLabel: 'دردشة فيديو مع {name}',
    gridTitle: 'برنامج وكالات Sigo حسب الدولة',
    gridNote: 'كل صفحة دولة تشرح البرنامج نفسه: الطلب، التحقق، الأكواد المعتمدة، العمولة المحسوبة على الخادم وطلب الدفع، مع ملاحظات خاصة بالسوق.',
    districtsLabel: 'أبرز المدن',
    nearbyLabel: 'دول أخرى',
    linksTitle: 'صفحات ذات صلة',
    stepsTitle: 'خطوات طلب الوكالة في {name}',
    checklistTitle: 'قبل التقديم في {name}',
    faqTitle: 'أسئلة شائعة عن برنامج الوكالات في {name}',
    ctaTitle: 'قدّم طلب وكالة في {name}',
    ctaBody: 'املأ النموذج وحدّد الدولة ونموذج الوكالة. بعد المراجعة والتحقق تُجهَّز الأكواد والأدوار وخطة العمولة في لوحة الوكالة.',
    ctaLabel: 'فتح طلب الوكالة',
    siblingLabel: 'دول أخرى',
    relatedCountryLabel: 'صفحة الدولة',
  },
  pt: {
    hubLabel: 'Programa de agências',
    rulesLabel: 'Condições do programa de agências',
    chatLabel: 'Vídeo chat — {name}',
    gridTitle: 'Programa de agências Sigo por país',
    gridNote: 'Cada página de país descreve o mesmo programa: inscrição, verificação, códigos aprovados, comissão calculada no servidor e pedido de pagamento, com notas do mercado.',
    districtsLabel: 'Principais cidades',
    nearbyLabel: 'Outros países',
    linksTitle: 'Páginas relacionadas',
    stepsTitle: 'Como funciona a inscrição em {name}',
    checklistTitle: 'Antes de inscrever-se em {name}',
    faqTitle: 'Dúvidas do programa de agências em {name}',
    ctaTitle: 'Inscreva uma agência em {name}',
    ctaBody: 'Preencha o formulário, indique o país e o modelo de agência. Após a análise e a verificação, códigos, funções e o plano de comissão são configurados no painel.',
    ctaLabel: 'Abrir inscrição de agência',
    siblingLabel: 'Outros países',
    relatedCountryLabel: 'Página do país',
  },
  fr: {
    hubLabel: "Programme d'agences",
    rulesLabel: 'Conditions du programme agences',
    chatLabel: 'Chat vidéo — {name}',
    gridTitle: "Programme d'agences Sigo par pays",
    gridNote: "Chaque page de pays décrit le même programme : candidature, vérification, codes approuvés, commission calculée côté serveur et demande de paiement, avec les notes du marché.",
    districtsLabel: 'Principales villes',
    nearbyLabel: 'Autres pays',
    linksTitle: 'Pages associées',
    stepsTitle: "Comment se passe la candidature en {name}",
    checklistTitle: "Avant de candidater en {name}",
    faqTitle: "Questions sur le programme d'agences en {name}",
    ctaTitle: "Créer une agence en {name}",
    ctaBody: "Remplissez le formulaire, indiquez le pays et le modèle d'agence. Après examen et vérification, les codes, les rôles et le plan de commission sont configurés dans l'espace agence.",
    ctaLabel: "Ouvrir la candidature agence",
    siblingLabel: 'Autres pays',
    relatedCountryLabel: 'Page du pays',
  },
  de: {
    hubLabel: 'Agenturprogramm',
    rulesLabel: 'Bedingungen des Agenturprogramms',
    chatLabel: 'Videochat — {name}',
    gridTitle: 'Sigo-Agenturprogramm nach Land',
    gridNote: 'Jede Länderseite beschreibt dasselbe Programm: Bewerbung, Verifizierung, freigegebene Codes, serverseitig berechnete Provision und Auszahlungsantrag, dazu Hinweise zum Markt.',
    districtsLabel: 'Wichtige Städte',
    nearbyLabel: 'Weitere Länder',
    linksTitle: 'Verwandte Seiten',
    stepsTitle: 'So läuft die Agentur-Bewerbung in {name}',
    checklistTitle: 'Vor der Bewerbung in {name}',
    faqTitle: 'Fragen zum Agenturprogramm in {name}',
    ctaTitle: 'Agentur in {name} bewerben',
    ctaBody: 'Formular ausfüllen, Land und Agenturmodell angeben. Nach Prüfung und Verifizierung werden Codes, Teamrollen und Provisionsplan im Agentur­bereich eingerichtet.',
    ctaLabel: 'Agentur-Bewerbung öffnen',
    siblingLabel: 'Weitere Länder',
    relatedCountryLabel: 'Länderseite',
  },
  ru: {
    hubLabel: 'Агентская программа',
    rulesLabel: 'Условия агентской программы',
    chatLabel: 'Видеочат — {name}',
    gridTitle: 'Агентская программа Sigo по странам',
    gridNote: 'Каждая страница описывает одну и ту же программу: заявка, верификация, одобренные коды, комиссия, рассчитанная на сервере, и запрос выплаты — с заметками о рынке.',
    districtsLabel: 'Крупные города',
    nearbyLabel: 'Другие страны',
    linksTitle: 'Связанные страницы',
    stepsTitle: 'Как проходит заявка агентства в {name}',
    checklistTitle: 'Перед подачей заявки в {name}',
    faqTitle: 'Вопросы об агентской программе в {name}',
    ctaTitle: 'Подать заявку агентства в {name}',
    ctaBody: 'Заполните форму, укажите страну и модель агентства. После проверки и верификации коды, роли команды и план комиссии настраиваются в кабинете агентства.',
    ctaLabel: 'Открыть заявку агентства',
    siblingLabel: 'Другие страны',
    relatedCountryLabel: 'Страница страны',
  },
};

// ---------------------------------------------------------------------------
// Turkish province pages
// ---------------------------------------------------------------------------

const TR_TITLES = [
  '{name} Ajans Programı — Sigo Görüntülü Sohbet Ajanslığı',
  'Sigo {name} Ajans Programı: Komisyon ve Ödeme',
  '{nameIn} Ajans Olmak — Sigo Görüntülü Ajans',
  '{name} Sigo Ajanslığı: Başvuru, Kod, Komisyon Ödemesi',
  '{name} Ajans Kurulumu — Sigo Ajans Programı ve Komisyon Planı',
  'Sigo {name} Ajansı — Ekip ve Komisyon Takibi',
  '{name} İçerik Üretici Ajansı — Sigo Ajans Programı',
];

const TR_H1S = [
  '{name} Ajans Programı',
  'Sigo {name} Ajansı Nasıl Olunur?',
  '{name} Ajans Kurulumu ve Komisyon Takibi',
  '{nameFrom} Sigo Ajans Programına Başvuru',
];

const TR_DESCS = [
  '{name} için Sigo ajans programı: onaylı referans kodu, yetişkin içerik üretici yönetimi, sunucuda hesaplanan komisyon ve doğrulanmış ödeme. Başvuru ücretsizdir, kazanç garantisi verilmez.',
  'Sigo {name} ajans sayfası: başvuru, işletme ve sahip doğrulaması, kod ve kampanya kurulumu, ekleme yapılı ajans defteri ve ödeme talebi. Platform 18+ yetişkinler içindir.',
  '{name} ajans kurulumu adım adım: form, doğrulama, ekip rolleri, komisyon planı ve ödeme incelemesi. {note}',
  '{nameFrom} ajans başvurunu yap; {areas} gibi merkezlerde yetişkin kullanıcılara ulaş. Komisyon sunucuda hesaplanır, sabit gelir vaat edilmez.',
];

const TR_INTROS = [
  'Sigo Ajans Programı, {name} içinde 18 yaş ve üzeri yetişkinlerin Sigo’yu keşfetmesine yardımcı olan veya platformdaki yetişkin içerik üreticilerini temsil eden işletmeler ve kişiler içindir. {note} Referans kodları, atıf, komisyon planı ve ödemeler tek bir denetlenebilir sistemde çalışır; kazanç sunucuda hesaplanır ve ajans panelinde görünür. Onay takdire bağlıdır ve hiçbir şehir için kazanç garantisi verilmez.',
  '{name} ajans sayfası, Sigo’nun global ajans programının bu şehirdeki kurulumunu anlatır: hangi modelle başvurabileceğin, doğrulamanın neyi kapsadığı, kod ve kampanya yönetiminin nasıl çalıştığı ve ödeme talebinin hangi adımlardan geçtiği. {note} Komisyon oranları onaylı plana göre belirlenir, defter yalnızca ekleme yaparak tutulur ve ödeme ancak gerçekten gönderildiğinde ödendi sayılır.',
  'Sigo’yu {nameIn} büyütmek isteyen ajanslar iki modelden biriyle başvurur: kullanıcı kazanım ajanslığı (onaylı referans kodları ve kampanyalar) veya içerik üretici yönetimi ajanslığı (yetişkin üreticilerin temsil edilmesi). {note} Her iki modelde de işletme ve sahip doğrulaması, yazılı komisyon planı ve finans incelemesinden geçen ödemeler aynı altyapıyı kullanır.',
];

// Local (place-specific) lead section. Rotation keeps neighbouring provinces from
// reading identically while every sentence stays inside the product facts.
const TR_LOCAL_SECTIONS = [
  {
    h: ['{nameIn} ajanslığın sahası', '{name} ve çevresinde çalışmak', '{name} için yerel kurulum notu'],
    p: [
      'Bir ajans {name} içinde büyüme planlarken {areas} gibi merkezlerdeki yetişkin kullanıcılarla çalışır; {note} Sigo konuma duyarlı keşif ve isteğe bağlı görüntülü arama sunduğu için ajansın işi bu şehirde kullanıcı toplamak değil, onaylı kanallarla yetişkin bir kitleye ulaşmaktır. Sahte hesap açmak, bot kullanmak veya ücretli kayıt satın almak program kurallarına aykırıdır ve komisyon uygun olmayan işlemlerden hesaplanmaz.',
      '{name} için ajans kurulumu, şehrin kendi dinamiğine göre planlanır: {areas} öne çıkan merkezlerdir ve {note} Ajans, kampanyalarını bu merkezlerin diline ve saatine göre kurgulayabilir; ancak kullanıcı sayısını abartmak, sahte profillerle etkileşim üretmek veya reşit olmayanlara ulaşmak yasaktır. Tüm ölçümler sunucuda tutulan kayıtlardan okunur.',
    ],
  },
  {
    h: ['{nameIn} hangi ekip yapısı çalışır?', '{name} ajans ekibinin rolleri', '{name} için ekip ve temsilci düzeni'],
    p: [
      '{name} ajansları tek kişiyle de başlayabilir, bir ekiple de çalışabilir. Ajans panelinde sahip, yönetici, finans ve izleyici rolleri ayrı ayrı tanımlanır; temsilci atandığında her temsilci yalnızca kendi kodlarından gelen işlemleri görür. Yetkiler sunucuda doğrulanır, yani bir rolün panelde görünmesi tek başına yeterli değildir. {note}',
      'Şehir bazlı çalışmada {name} ajansı genellikle üç işi ayırır: kod ve kampanya yönetimi, içerik üretici ilişkisi ve ödeme takibi. Ajans paneli bu üçünü rol bazlı ekranlarda gösterir; {areas} gibi merkezlerde ekip farklı şehirlerde çalışsa da kayıt aynı defterde toplanır. Ekip üyelerinin şifreleri veya doğrulama belgeleri paylaşılması yasaktır.',
    ],
  },
  {
    h: ['{nameIn} komisyon neye göre hesaplanır?', '{name} komisyon planı', '{name} için uygunluk ve komisyon'],
    p: [
      'Komisyon, {name} için ayrı bir oran tablosu olarak değil, ajansına bağlı onaylı plan üzerinden hesaplanır. Plan; ülkeye, ajans modeline, kampanyaya ve gelir türüne göre yöntemi ve oranı belirler, değişiklikler geriye dönük uygulanmaz. Uygun sayılmayan işlemler — örneğin aynı cihazdan açılan tekrarlayan hesaplar, açıklanmayan ücretli kayıtlar veya otomatik etkileşimler — deftere girmez. {note}',
      '{name} ajansının komisyonu, sunucuda kayıtlı ve uygun bulunan işlemlerden hesaplanır; ajans panelindeki defter hangi kaydın hangi kampanyadan, koddan veya üreticiden geldiğini gösterir. Oranlar tek tek sohbet üzerinden değiştirilemez; plan güncellemesi yazılı olarak yapılır ve yürürlük tarihinden sonrası için geçerlidir. {areas} gibi merkezlerde farklı kampanyalar koşabilir ve her kampanyanın kendi kaydı oluşur.',
    ],
  },
];

// Program sections shared across the whole Turkish cluster; three are chosen per
// page in a seeded order, and each is rewritten with the place name so no two
// pages ship the same block set.
const TR_PROGRAM_SECTIONS = [
  {
    h: 'Ajanslığın iki modeli',
    p: 'Kullanıcı kazanım ajansları, onaylı referans kodları ve kampanyalarla Sigo’yu yetişkin kullanıcılara tanıtır ve uygun, doğrulanmış dönüşümlerden komisyon alır. İçerik üretici yönetimi ajansları yetişkin üreticileri temsil eder, profillerini ve içerik takvimlerini onaylı plan kapsamında yönetir. {nameIn} da aynı iki model kullanılır ve her iki model aynı yetki, doğrulama ve ödeme altyapısına bağlanır.',
  },
  {
    h: 'Kayıtlar silinemez, düzeltme yeni kayıttır',
    p: 'Ajans defteri yalnızca ekleme yapılan bir kayıttır. İade, ters ibraz veya hatalı kayıt düzeltmesi geçmiş satırı silmez; yeni bir düzeltme satırı eklenir. Böylece {name} ajansı ileride hangi işlemin neden hesaplandığını veya çıkarıldığını belgeleyebilir. Panelde gördüğün bakiye, bu defterin onaylı toplamlarından üretilir; ekran görüntüsü veya sözlü taahhüt planı değiştirmez.',
  },
  {
    h: 'Coin nakit değildir',
    p: 'Sigo içinde kullanıcılar mesaj ve arama için coin harcar; coin uygulama içi bir kredidir ve doğrudan nakit para olarak saklanmaz, aktarılmaz veya çekilmez. Ajans kazancı ise coin bakiyesinden değil, bu harcamalardan oluşan platform gelirinin onaylı komisyon planına göre hesaplanmasından doğar ve ödeme doğrulanmış banka veya ödeme hesabına yapılır. {name} ajansının panelinde coin hareketleri ile nakit alacak ayrı ekranlarda gösterilir.',
  },
  {
    h: 'Doğrulama: sahip, işletme ve hesap',
    p: 'Ajans kazanmaya veya ödeme talep etmeden önce doğrulamayı tamamlar. En az bir sahip kişinin kimliği, işletme bilgileri ve ödeme hedefi kontrol edilir; doğrulanmamış hesap için ödeme talebi oluşmaz. {name} için başvuruda ülke ve şehir bilgisi doğru girilmeli, istenen belge ajans panelinin güvenli alanından yüklenmelidir. E-posta veya sohbet üzerinden şifre, tam kart bilgisi veya doğrulama kodu paylaşılması istenmez; böyle bir talep gelirse ajans ekibe bildirir.',
  },
  {
    h: 'Ödeme talebi ve inceleme akışı',
    p: 'Doğrulanmış ajans, panelinden ödeme talebi açar. Talep, kullanılabilir tutarı rezerve eder; finans ekibi kimliği, hesap bilgilerini ve işlemlerin uygunluğunu inceler; ödeme gerçekten gönderilip kaydedildikten sonra durum ödendi olarak işaretlenir. Yöntem, alt limit, para birimi ve süre ülkeye göre değişir; {name} ajansı da panelden gördüğü mevcut yöntemleri kullanır. İncelenen bir talebin tutarı iki kez istenemez.',
  },
  {
    h: 'Yasaklar ve sonuçları',
    p: 'Sahte veya tekrarlayan hesaplar, bot trafiği, açıklanmayan ücretli kayıtlar, spam, yetkisiz reklam mecraları ve reşit olmayanları hedefleyen içerik yasaktır. Kurallar ihlal edildiğinde ilgili işlemler komisyondan düşülür, tekrarında program sonlandırılır. Sigo yalnızca 18 yaş ve üzeri yetişkinlere açıktır; {name} ajansı tanıtımını da yetişkin kitleye yapar ve yaş sınırlarını aşan materyal kullanmaz.',
  },
  {
    h: 'Ajans paneli neyi gösterir',
    p: 'Ajans paneli tek yerde şu kayıtları tutar: ajans profili ve roller, davet edilen içerik üreticileri ve durumları, referans kodları ve kampanyalar, kazanç defteri, ödeme talepleri ve geçmiş yazışmalar. Banka bilgileri, ödeme veya doğrulama konusunda sorusu olan ajans, İletişim sayfasından talebin ajans hesabına bağlar; bankasını veya IBAN’ını düz metin mesajında paylaşmaz.',
  },
  {
    h: 'Başvurudan ilk ödemeye',
    p: 'Süreç dört adımda ilerler: başvuru formu, doğrulama, kurulum (kod, ekip, plan) ve ödeme talebi. {name} için başvurular ülke ve şehir bazında değerlendirilir; onay süresi başvurudaki eksik bilgiye ve doğrulama yoğunluğuna göre değişir. Sigo sabit gelir vaat etmez; kazanç uygunluk, doğrulanmış işlem, onaylı plan ve finans incelemesine bağlıdır.',
  },
  {
    h: 'Kod ve kampanya kuralları',
    p: 'Ajans, ancak onaylı referans kodlarıyla çalışabilir. Kodlar kampanya bazında açılır, kimin hangi kanaldan geldiği sunucuda kayıt altına alınır ve kodların yeniden satışı veya üçüncü taraf indirim siteleriyle paylaşılması onaya tabidir. {name} ajansı kendi kodlarının kullanımını panelden izler; atıf çakışması veya uygun olmayan trafik tespit edilirse işlem deftere kazanç olarak yazılmaz.',
  },
  {
    h: 'İçerik üreticisiyle çalışma',
    p: 'İçerik üretici yönetimi ajanslığı yalnızca 18 yaş ve üzeri üreticilerle çalışır. Üreticinin rızası, profil doğrulaması ve platform kuralları esastır; ajans üreticinin hesabını ele geçirmez, şifresini saklamaz ve görüntülü arama rıza dışı kaydedilmez. {name} ajansı üretici gelirinden yazılı plan kapsamında pay alır; plan üreticinin onayı olmadan değiştirilemez.',
  },
];

const TR_STEPS_SETS = [
  [
    { h: 'Başvuru formunu doldur', p: 'İletişim, ülke ve şehir ({name}), ajans modeli ve kısa motivasyon bilgilerini eksiksiz gir; başvuru referansın oluşur.' },
    { h: 'Doğulamayı tamamla', p: 'En az bir doğrulanmış sahip, işletme bilgileri ve ödeme hedefi kontrol edilir. Ajans doğrulanmadan kazanamaz veya ödeme isteyemez.' },
    { h: 'Kodlarını ve ekibini kur', p: 'Onaylanan ajans panelinde referans kodları, kampanyalar ve rol tanımları (yönetici, finans, izleyici, temsilci) açılır.' },
    { h: 'Defteri izle, ödeme talebi aç', p: 'Kazanç defterindeki uygun kayıtlar bakiyeye dönüşür; ödeme talebi rezerve edilir, finans inceler ve ödeme gönderildiğinde durum güncellenir.' },
  ],
  [
    { h: '{name} için modeli seç', p: 'Kullanıcı kazanım ajanslığı mı yoksa içerik üretici yönetimi ajanslığı mı? Başvuruda model belirtilir; iki model aynı altyapıyı kullanır.' },
    { h: 'Formu gönder ve inceleme bekley', p: 'Başvuru ekibe düşer; eksik bilgi varsa ajans paneli veya e-posta üzerinden tamamlaman istenir. Onay takdire bağlıdır.' },
    { h: 'Yazılı planı ve şartları incele', p: 'Komisyon planı, kurallar ve ödeme koşulları yazılı olarak paylaşılır; sözlü vaatler plan yerine geçmez.' },
    { h: 'Kampanyayı başlat, kaydı takip et', p: '{areas} merkezli yetişkin kitleye onaylı kanallardan ulaş; işlem ve ödeme durumunu ajans panelinden takip et.' },
  ],
  [
    { h: 'Hazırlığını yap', p: 'İşletme veya şahıs bilgileri, doğrulanacak sahip, ödeme hedefi ve yetişkin kitleye uygun tanıtım metinleri hazır olsun.' },
    { h: 'Başvuruyu {name} için gönder', p: 'Ülke ve şehir alanlarında {name} seç; ajans modeli ve hedef kitle açıklaması incelemeyi hızlandırır.' },
    { h: 'Doğrulama ve kurulum', p: 'Kimlik ve işletme kontrolü sonrası kodlar, kampanyalar ve ekip rolleri panelde tanımlanır.' },
    { h: 'Ödeme ve belgelerini sakla', p: 'Defter kayıtları ve ödeme talebi geçmişi panelden görüntülenir; ajans düzeltmeleri yeni kayıt olarak görünür.' },
  ],
];

const TR_FAQ_LOCAL = [
  {
    q: ['{nameIn} Sigo ajansı olabilir miyim?', '{name} için ajans başvurusu kabul edilir mi?'],
    a: 'Evet, ajans başvuruları {name} dahil her il ve ülkeden yapılabilir; ancak onay takdire bağlıdır ve ülkenizde yasal olarak faaliyet gösterebilmenizi, en az bir doğrulanmış sahibinizi ve ödeme hedefinizi tamamlamanızı isteriz. {note}',
  },
  {
    q: ['{name} ajans programı kaç kişilik ekip gerektirir?', '{nameIn} ajans olmak için şirket gerekli mi?'],
    a: 'Tek kişi veya ekip olarak başvurabilirsin; önemli olan işletme ve sahip doğrulamasının tamamlanmasıdır. Şirket bilgisi varsa doğrulama ona göre, yoksa şahıs bilgileriyle yürür. Ajansın ekip sayısı komisyon oranını otomatik değiştirmez; oran yazılı planda belirlenir.',
  },
  {
    q: ['{name} ajansı ödemeyi nasıl alır?', '{name} için ödeme yöntemi ve para birimi ne?'],
    a: 'Ödeme, ajans panelinde doğruladığın hedefe yapılır; yöntem, alt limit ve para birimi ülkeye ve hesap türüne göre değişir. Talep açıldığında tutar rezerve edilir, finans incelemesi tamamlanınca ödeme gönderilir ve panelde ödendi olarak görünür. Banka bilgilerini sohbet veya e-posta düz metninde paylaşma.',
  },
  {
    q: ['{name} sayfasındaki bilgiler ajansın garantisi mi?'],
    a: 'Hayır. Bu sayfa programın nasıl işlediğini anlatır; gelir veya kullanıcı sayısı garantisi vermez. Kazanç, uygun ve doğrulanmış işlemlerle, ajansına bağlı onaylı plana ve finans incelemesine bağlıdır. Oranlar ve koşullar yazılı planla değişir.',
  },
];

const TR_FAQ_BANK = [
  {
    q: 'Sigo ajans başvurusu nasıl yapılır?',
    a: 'Ajans başvuru formunu doldur; iletişim bilgilerini, ülke ve şehrini, ajans modelini ve kısa motivasyonunu paylaş. Ekibiniz başvurunu inceleyip doğrulama adımlarını iletir; başvuru ücretsizdir.',
  },
  {
    q: 'Ajans komisyonu nasıl hesaplanır?',
    a: 'Komisyon, ajansına bağlı onaylı plan ve kayıtlı uygun işlemler üzerinden sunucuda hesaplanır. Plan her segment için yöntemi ve oranı belirler; değişiklikler geriye dönük uygulanmaz.',
  },
  {
    q: 'Ajans para kazanmayı nasıl hak eder?',
    a: 'Uygun ve doğrulanmış işlemler üzerinden. Coin harcama anında uygulama içi kredidir, nakit değildir; ajansın alacağı, bu harcamalardan oluşan platform gelirinin yazılı plan kapsamında hesaplanmasıyla doğar ve ödeme finans incelemesinden sonra yapılır.',
  },
  {
    q: 'Sigo ajanslığı 18+ mı?',
    a: 'Evet. Platform yalnızca 18 yaş ve üzeri yetişkinlere açıktır; ajans hem kullanıcı hem içerik üreticisi tarafında yetişkinlerle çalışır ve tanıtımını yetişkin kitleye yapar.',
  },
  {
    q: 'Ajans banka bilgilerini nasıl günceller?',
    a: 'Banka ve ödeme bilgileri ajans panelindeki ödeme sayfasından girilir ve doğrulamadan geçer. Talep, dosya veya e-posta üzerinden IBAN veya kart bilgisi istenmez; böyle bir istek gelirse ajans İletişim sayfasından güvenlik bildirimi açar.',
  },
  {
    q: 'Ödeme talebim reddedilirse ne olur?',
    a: 'İncelemede uygun bulunmayan talep reddedilir ve rezerve tutar ajans bakiyesine geri döner; neden panelde veya e-posta ile bildirilir. Düzeltme sonrası aynı tutar için yeniden talep açılabilir, mükerrer ödeme yapılmaz.',
  },
  {
    q: 'Ajans kendi kullanıcı sayısını veya kazancını paylaşabilir mi?',
    a: 'Yalnızca panelinde gördüğü kayıtları paylaşabilir. Pazarlamada abartılı rakam, sahte ekran görüntüsü veya gelir garantisi iddiası yasaktır; bu tür iddialar programın sonlandırılmasına kadar gidebilir.',
  },
  {
    q: 'Ajanslık sözleşmesi nasıl yapılır?',
    a: 'Komisyon planı ve kurallar yazılı olarak paylaşılır ve kabulü ajans panelinden kaydedilir. Onay, ajansın faaliyet ülkesindeki reklam, tüketici koruma, yaptırım ve dolandırıcılıkla mücadele mevzuatına uyum şartına bağlıdır.',
  },
  {
    q: 'Görüntülü ajans ne demek?',
    a: 'Sigo’da sohbet isteğe bağlı görüntülü arama ile devam edebildiği için ajans, yetişkin kullanıcıların görüntülü görüşme kültürünü yöneten taraftır: üreticiyi bilgilendirir, rıza ve güvenlik kurallarını uygular, kampanyaları buna göre kurgular. Kayıt ve yayın platform kurallarına tabidir.',
  },
  {
    q: 'Ajans paneline nasıl girilir?',
    a: 'Web ajans paneli e-posta ve şifre ile açılır; e-posta doğrulanmamışsa 6 haneli OTP adımı çalışır. Mobil uygulamadaki ajans bölümü aynı hesabı kullanır, böylece ekip, defter ve ödeme talepleri tek yerde görünür.',
  },
];

const TR_CHECKLIST = [
  'İşletme veya şahıs bilgilerin hazır; ülkende yasal olarak faaliyet gösterebiliyorsun.',
  'En az bir sahip kimlik ve işletme doğrulamasını tamamlayacak.',
  'Doğrulanan bir ödeme hedefi (banka veya ödeme hesabı) tanımlanacak.',
  'Yetişkin kitleye uygun, yaş doğrulaması içeren tanıtım metinleri ve görseller hazır.',
  'Ekip rolleri (yönetici, finans, izleyici, temsilci) ve erişim kuralları belirlendi.',
  'Sahte hesap, bot, ücretli kayıt ve reşit olmayan hedefleme yasakları ekibe anlatıldı.',
];

const TR_QUICK_FACTS = [
  'Ücretsiz başvuru',
  '18+ yetişkin platformu',
  'Sunucu hesaplı komisyon',
  'Doğrulanmış ödeme',
];

export function buildTrAgencyPlaceCopy(place) {
  const vars = {
    name: place.name,
    nameIn: trLocative(place.name),
    nameFrom: trAblative(place.name),
    areas: place.areas || place.name,
    note: place.note || '',
    region: place.region || '',
    areaList: listJoin(String(place.areas || '').split(',').map((item) => item.trim()).filter(Boolean)),
  };
  const at = (slot) => hash(`tr|agency-local|${place.slug}|${slot}`);

  const localBlock = pick(TR_LOCAL_SECTIONS, at('local'));
  const local = {
    h: fill(pick(localBlock.h, at('local-h')), vars),
    p: fill(pick(localBlock.p, at('local-p')), vars),
  };

  const start = at('sections') % TR_PROGRAM_SECTIONS.length;
  const order = pick([[0, 1, 2], [1, 2, 3], [2, 3, 0], [0, 2, 1, 3], [1, 3, 0]], at('section-order'));
  const sections = [local];
  for (const offset of order) {
    const block = TR_PROGRAM_SECTIONS[(start + offset) % TR_PROGRAM_SECTIONS.length];
    if (!sections.some((item) => item.h === block.h)) {
      sections.push({ h: block.h, p: fill(block.p, vars) });
    }
    if (sections.length === 5) break;
  }

  const faqs = [];
  const seenFaq = new Set();
  const pushFaq = (faq) => {
    if (!faq || seenFaq.has(faq.q)) return;
    seenFaq.add(faq.q);
    faqs.push(faq);
  };
  const localFaq = pick(TR_FAQ_LOCAL, at('faq-local'));
  pushFaq({ q: fill(pick(localFaq.q, at('faq-local-q')), vars), a: fill(localFaq.a, vars) });
  // Two questions carry the phrases the program is searched with ("görüntülü
  // ajans", "ajans para"), so they appear on every province page instead of
  // landing on a random half of the cluster.
  for (const anchor of ['Görüntülü ajans ne demek?', 'Ajans para kazanmayı nasıl hak eder?']) {
    pushFaq(TR_FAQ_BANK.find((faq) => faq.q === anchor));
  }
  const bankStart = at('faq-bank') % TR_FAQ_BANK.length;
  for (let i = 0; faqs.length < 6 && i < TR_FAQ_BANK.length * 2; i += 1) {
    pushFaq(TR_FAQ_BANK[(bankStart + i) % TR_FAQ_BANK.length]);
  }

  const steps = pick(TR_STEPS_SETS, at('steps')).map((step) => ({
    h: fill(step.h, vars),
    p: fill(step.p, vars),
  }));

  return {
    title: fill(pick(TR_TITLES, at('title')), vars),
    description: fitDescription(fill(pick(TR_DESCS, at('desc')), vars)),
    h1: fill(pick(TR_H1S, at('h1')), vars),
    intro: fill(pick(TR_INTROS, at('intro')), vars),
    sections,
    faqs,
    steps,
    quickFacts: TR_QUICK_FACTS,
    checklist: orderChecklist(TR_CHECKLIST, at('checklist')),
    localNote: fill('{areaList}', vars),
  };
}

function orderChecklist(items, seed) {
  const shift = Math.abs(seed) % items.length;
  return [...items.slice(shift), ...items.slice(0, shift)];
}

// ---------------------------------------------------------------------------
// Country pages (non-Turkish locales)
// ---------------------------------------------------------------------------
// Local scaffolding; the program explanation is taken from that locale's agency
// landing page so the country pages never re-translate the same rules twice.

const COUNTRY_TEMPLATES = {
  en: {
    intros: [
      'The Sigo agency program in {name} is open to businesses and individuals who help adults discover Sigo or who represent adult creators on the platform. Applications, verification of at least one owner, approved referral codes, server-calculated commission and reviewed payouts all run through the same audited system, and no income is guaranteed.',
      'An agency working from {name} chooses one of two models: user acquisition with approved codes and campaigns, or creator management for adult creators. {cities} are where that activity is usually organised, and both models share the same permission, verification and payout infrastructure.',
    ],
    titles: [
      'Sigo Agency Program in {name}',
      '{name} Agency Program — Commission and Payouts',
      'Become a Sigo Agency in {name}',
    ],
    shortTitle: 'Sigo Agency Program — {name}',
    h1s: ['Sigo Agency Program in {name}', '{name} Agency Setup, Commission and Payouts'],
    descs: [
      'Agency program notes for {name}: free application, adult verification, approved referral codes, server-calculated commission and reviewed payouts. No income is guaranteed.',
      'Work with Sigo agencies in {name}: two agency models, written commission plan, append-only ledger and payout review. The platform is for adults aged 18 and over.',
    ],
    local: [
      {
        h: ['Working with {name} as an agency', 'What an agency handles in {name}'],
        p: [
          'Agencies in {name} help adults on the platform discover Sigo or represent adult creators, and the main cities where that work happens are {cities}. Sigo offers location-aware discovery and optional video calls, so campaigns are built for an adult audience; buying sign-ups, running bots or opening duplicate accounts is prohibited and such activity earns no commission.',
          'An agency in {name} starts from verification: at least one verified owner, business details and a payout destination. {note} Commission rates are set by the approved plan attached to the agency, not by the number of team members, and payouts are released only after finance review.',
        ],
      },
    ],
    faq: {
      q: ['Can I apply as an agency from {name}?', 'Is the Sigo agency program open in {name}?'],
      a: 'Yes, applications are accepted from {name} and reviewed case by case. You need to operate legally there, complete verification of at least one owner and business details, and provide a verifiable payout destination. Approval is discretionary and no earnings are promised.',
    },
    stepsTitle: 'How the {name} agency application runs',
    steps: [
      { h: 'Submit the application', p: 'Contact details, country ({name}) and city, agency model and a short description of how you reach adult users.' },
      { h: 'Complete verification', p: 'At least one verified owner, business details and a payout destination. An agency cannot earn or withdraw before this step.' },
      { h: 'Set up codes and the team', p: 'Approved referral codes, campaigns and role permissions (owner, manager, finance, viewer, representative) are created in the portal.' },
      { h: 'Track the ledger, request payouts', p: 'Eligible records become available balance; a payout request reserves the amount and is marked paid only after the transfer is made.' },
    ],
    quickFacts: ['Free application', '18+ adult platform', 'Server-calculated commission', 'Verified payouts'],
    checklistTitle: 'Before you apply in {name}',
    checklist: [
      'You can operate legally in {name} and document the business or individual profile.',
      'At least one owner will finish identity and business verification.',
      'A payout destination can be verified; methods and minimums differ by country.',
      'Promo material targets adults only and discloses paid partnerships.',
      'No fake accounts, bots, undisclosed paid sign-ups or spam.',
    ],
    cta: {
      title: 'Apply as an agency in {name}',
      body: 'Open the agency application, select {name} as your country and the agency model you plan to run. Review and verification follow the same process for every market.',
      label: 'Open the agency application',
    },
  },
  es: {
    intros: [
      'El programa de agencias de Sigo en {name} está abierto a empresas y personas que ayudan a adultos a descubrir Sigo o que representan a creadores adultos en la plataforma. Solicitud, verificación de un titular, códigos aprobados, comisión calculada en el servidor y pagos revisados usan el mismo sistema auditado; no se garantiza ningún ingreso.',
      'Una agencia en {name} elige uno de dos modelos: adquisición de usuarios con códigos y campañas aprobadas, o gestión de creadores adultos. {cities} suelen concentrar esa actividad y ambos modelos comparten permisos, verificación y pagos.',
    ],
    titles: ['Programa de agencias Sigo en {name}', 'Agencias Sigo en {name}: comisión y pagos', 'Solicita como agencia Sigo en {name}'],
    shortTitle: 'Programa de agencias — {name}',
    h1s: ['Programa de agencias Sigo en {name}', 'Configuración de agencia en {name}'],
    descs: [
      'Claves del programa de agencias en {name}: solicitud gratuita, verificación de adultos, códigos aprobados, comisión calculada en el servidor y pagos revisados. No se garantiza ingreso alguno.',
      'Agencias Sigo en {name}: dos modelos, plan de comisión escrito, registro solo de adiciones y revisión de pagos. La plataforma es para mayores de 18 años.',
    ],
    local: [
      {
        h: ['Cómo trabaja una agencia en {name}', 'El papel de la agencia en {name}'],
        p: [
          'Las agencias en {name} ayudan a adultos a descubrir Sigo o representan a creadores adultos, y las ciudades donde más se organiza ese trabajo son {cities}. Sigo ofrece descubrimiento por ubicación y videollamada opcional; comprar registros, usar bots o abrir cuentas duplicadas está prohibido y no genera comisión.',
          'Una agencia en {name} empieza por la verificación: al menos un titular verificado, datos del negocio y un destino de pago. {note} Las tasas define el plan aprobado para la agencia, no el tamaño del equipo, y los pagos se liberan tras la revisión financiera.',
        ],
      },
    ],
    faq: {
      q: ['¿Puedo solicitar como agencia desde {name}?', '¿Está abierto el programa de agencias en {name}?'],
      a: 'Sí, se aceptan solicitudes desde {name} y se revisan caso por caso. Debes operar legalmente allí, verificar al menos a un titular y los datos del negocio, e indicar un destino de pago verificable. La aprobación es discrecional y no se prometen ganancias.',
    },
    stepsTitle: 'Cómo es la solicitud de agencia en {name}',
    steps: [
      { h: 'Envía la solicitud', p: 'Contacto, país ({name}) y ciudad, modelo de agencia y cómo llegas a público adulto.' },
      { h: 'Completa la verificación', p: 'Al menos un titular verificado, datos del negocio y destino de pago antes de ganar o retirar.' },
      { h: 'Crea códigos y equipo', p: 'Códigos aprobados, campañas y permisos por rol en el panel de agencia.' },
      { h: 'Sigue el registro y pide pagos', p: 'Los registros válidos pasan a saldo disponible; la solicitud reserva el importe y se marca pagada al transferir.' },
    ],
    quickFacts: ['Solicitud gratuita', 'Plataforma para mayores de 18', 'Comisión calculada en servidor', 'Pagos verificados'],
    checklistTitle: 'Antes de solicitar en {name}',
    checklist: [
      'Puedes operar legalmente en {name} y documentar el negocio o tu perfil personal.',
      'Al menos un titular completará la verificación de identidad.',
      'Se puede verificar un destino de pago; métodos y mínimos varían por país.',
      'El material promocional se dirige solo a adultos.',
      'Sin cuentas falsas, bots, registros pagados ocultos ni spam.',
    ],
    cta: {
      title: 'Solicita como agencia en {name}',
      body: 'Abre el formulario, elige {name} como país y el modelo de agencia que quieres operar. La revisión y la verificación siguen el mismo proceso en todos los mercados.',
      label: 'Abrir la solicitud de agencia',
    },
  },
  ar: {
    intros: [
      'برنامج وكالات Sigo في {name} مفتوح للشركات والأفراد الذين يساعدون البالغين على اكتشاف Sigo أو الذين يمثلون صانعي محتوى بالغين على المنصة. الطلب والتحقق من مالك واحد على الأقل والأكواد المعتمدة والعمولة المحسوبة على الخادم ومراجعة الدفع تجري في نظام واحد مدقّق، دون ضمان أي دخل.',
      'تختار الوكالة في {name} أحد نموذجين: جلب المستخدمين عبر أكواد وحملات معتمدة، أو إدارة صانعي محتوى بالغين. تتركّز هذه النشاطات غالبًا في {cities}، ويتشارك النموذجان الصلاحيات والتحقق ونظام الدفع نفسه.',
    ],
    titles: ['برنامج وكالات Sigo في {name}', 'وكالات Sigo في {name}: العمولة والدفع', 'كن وكالة Sigo في {name}'],
    shortTitle: 'برنامج الوكالات — {name}',
    h1s: ['برنامج وكالات Sigo في {name}', 'إعداد الوكالة في {name}'],
    descs: [
      'ملخص برنامج الوكالات في {name}: طلب مجاني، التحقق من البالغين، أكواد معتمدة، عمولة تُحسب على الخادم ومراجعة الدفع. لا يوجد ضمان لأي دخل.',
      'وكالات Sigo في {name}: نموذجان، خطة عمولة مكتوبة، سجل بالإضافة فقط ومراجعة مالية. المنصة مخصصة للبالغين 18+.',
    ],
    local: [
      {
        h: ['كيف تعمل الوكالة في {name}', 'دور الوكالة في {name}'],
        p: [
          'تساعد الوكالات في {name} البالغين على اكتشاف Sigo أو تمثّل صانعي محتوى بالغين، وأبرز المدن التي ينظَّم فيها هذا العمل هي {cities}. يتيح Sigo الاكتشاف حسب الموقع والاتصال المرئي الاختياري؛ وشراء التسجيلات أو استخدام روبوتات أو حسابات مكررة ممنوع ولا يكسب عمولة.',
          'تبدأ الوكالة في {name} بالتحقق: مالك واحد موثّق على الأقل وبيانات النشاط ووجهة دفع. {note} تُحدَّد النِسب وفق الخطة المعتمدة للوكالة لا بحجم الفريق، ولا يُفرج عن الدفع إلا بعد المراجعة المالية.',
        ],
      },
    ],
    faq: {
      q: ['هل يمكنني التقديم كوكالة من {name}؟', 'هل برنامج الوكالات متاح في {name}؟'],
      a: 'نعم، تُقبل الطلبات من {name} وتُراجع حالة بحالة. يجب أن تعمل بشكل قانوني هناك، وإتمام التحقق من مالك واحد على الأقل وبيانات النشاط، وتوفير وجهة دفع قابلة للتحقق. القبول تقديرّي ولا تُوعَد بأرباح.',
    },
    stepsTitle: 'خطوات طلب الوكالة في {name}',
    steps: [
      { h: 'أرسل الطلب', p: 'بيانات التواصل، الدولة ({name}) والمدينة، نموذج الوكالة، وكيف تصل إلى البالغين.' },
      { h: 'أكمل التحقق', p: 'مالك واحد موثّق على الأقل وبيانات النشاط ووجهة الدفع قبل الكسب أو السحب.' },
      { h: 'جهّز الأكواد والفريق', p: 'أكواد معتمدة وحملات وصلاحيات الأدوار في لوحة الوكالة.' },
      { h: 'تابع السجل واطلب الدفع', p: 'القيود المؤهلة تصبح رصيدًا متاحًا؛ الطلب يحجز المبلغ ويعلَّم مدفوعًا بعد التحويل.' },
    ],
    quickFacts: ['طلب مجاني', 'منصة 18+', 'عمولة تُحسب على الخادم', 'دفع موثّق'],
    checklistTitle: 'قبل التقديم في {name}',
    checklist: [
      'يمكنك العمل بشكل قانوني في {name} وتوثيق النشاط أو الملف الشخصي.',
      'سيُكمل مالك واحد على الأقل التحقق من الهوية.',
      'يمكن التحقق من وجهة دفع؛ تختلف الوسائل والحدود حسب الدولة.',
      'مواد الترويج موجّهة للبالغين فقط.',
      'لا حسابات وهمية ولا روبوتات ولا تسجيلات مدفوعة مخفية ولا رسائل مزعجة.',
    ],
    cta: {
      title: 'قدّم طلب وكالة في {name}',
      body: 'افتح نموذج الوكالة واختر {name} كدولة ونموذج الوكالة الذي ستشغّله. المراجعة والتحقق يسيران بالنفس العملية في كل سوق.',
      label: 'فتح طلب الوكالة',
    },
  },
  pt: {
    intros: [
      'O programa de agências do Sigo em {name} aceita empresas e pessoas que ajudam adultos a descobrir o Sigo ou que representam criadores adultos na plataforma. Inscrição, verificação de um titular, códigos aprovados, comissão calculada no servidor e pagamento revisado usam o mesmo sistema auditável; nenhuma renda é garantida.',
      'Uma agência em {name} escolhe entre dois modelos: aquisição de usuários com códigos e campanhas aprovadas ou gestão de criadores adultos. {cities} costumam concentrar essa atividade, e os dois modelos compartilham permissões, verificação e pagamentos.',
    ],
    titles: ['Programa de agências Sigo em {name}', 'Agências Sigo em {name}: comissão e pagamentos', 'Seja uma agência Sigo em {name}'],
    shortTitle: 'Programa de agências — {name}',
    h1s: ['Programa de agências Sigo em {name}', 'Configuração de agência em {name}'],
    descs: [
      'Resumo do programa de agências em {name}: inscrição gratuita, verificação de adultos, códigos aprovados, comissão calculada no servidor e pagamento revisado. Nenhuma renda é garantida.',
      'Agências Sigo em {name}: dois modelos, plano de comissão escrito, registro apenas de adições e revisão financeira. A plataforma é para maiores de 18 anos.',
    ],
    local: [
      {
        h: ['Como uma agência atua em {name}', 'O papel da agência em {name}'],
        p: [
          'As agências em {name} ajudam adultos a descobrir o Sigo ou representam criadores adultos, e as cidades onde esse trabalho mais se organiza são {cities}. O Sigo oferece descoberta por localização e videochamada opcional; comprar cadastros, usar bots ou abrir contas duplicadas é proibido e não gera comissão.',
          'Uma agência em {name} começa pela verificação: ao menos um titular verificado, dados do negócio e um destino de pagamento. {note} Os percentuais vêm do plano aprovado da agência, não do tamanho do time, e o pagamento só sai depois da revisão financeira.',
        ],
      },
    ],
    faq: {
      q: ['Posso me inscrever como agência em {name}?', 'O programa de agências está aberto em {name}?'],
      a: 'Sim, aceita-se inscrição de {name} com análise caso a caso. É preciso atuar legalmente no país, verificar ao menos um titular e os dados do negócio e informar um destino de pagamento verificável. A aprovação é discricionária e nenhuma renda é prometida.',
    },
    stepsTitle: 'Como funciona a inscrição em {name}',
    steps: [
      { h: 'Envie a inscrição', p: 'Contato, país ({name}) e cidade, modelo de agência e como você alcança adultos.' },
      { h: 'Conclua a verificação', p: 'Ao menos um titular verificado, dados do negócio e destino de pagamento antes de ganhar ou sacar.' },
      { h: 'Crie códigos e equipe', p: 'Códigos aprovados, campanhas e permissões por função no painel da agência.' },
      { h: 'Acompanhe e solicite pagamentos', p: 'Registros elegíveis viram saldo disponível; a solicitação reserva o valor e é marcada paga após o envio.' },
    ],
    quickFacts: ['Inscrição gratuita', 'Plataforma 18+', 'Comissão calculada no servidor', 'Pagamento verificado'],
    checklistTitle: 'Antes de inscrever-se em {name}',
    checklist: [
      'Você pode atuar legalmente em {name} e documentar o negócio ou o perfil.',
      'Ao menos um titular concluirá a verificação de identidade.',
      'Um destino de pagamento pode ser verificado; métodos e mínimos variam por país.',
      'O material promocional se dirige apenas a adultos.',
      'Sem contas falsas, bots, cadastros pagos ocultos ou spam.',
    ],
    cta: {
      title: 'Inscreva uma agência em {name}',
      body: 'Abra o formulário, escolha {name} como país e o modelo de agência que vai operar. A análise e a verificação seguem o mesmo processo em todos os mercados.',
      label: 'Abrir inscrição de agência',
    },
  },
  fr: {
    intros: [
      "Le programme d'agences Sigo en {name} s'adresse aux entreprises et aux personnes qui aident les adultes à découvrir Sigo ou qui représentent des créateurs adultes sur la plateforme. Candidature, vérification d'un titulaire, codes approuvés, commission calculée côté serveur et paiements contrôlés passent par le même système auditable ; aucun revenu n'est garanti.",
      "Une agence en {name} choisit l'un des deux modèles : acquisition d'utilisateurs via des codes et campagnes approuvés, ou gestion de créateurs adultes. L'activité se structure souvent autour de {cities}, et les deux modèles partagent autorisations, vérification et paiements.",
    ],
    titles: ["Programme d'agences Sigo en {name}", 'Agences Sigo {name} : commission et paiements', "Devenir agence Sigo en {name}"],
    shortTitle: "Programme d'agences — {name}",
    h1s: ["Programme d'agences Sigo en {name}", "Monter une agence Sigo en {name}"],
    descs: [
      "L'essentiel du programme d'agences en {name} : candidature gratuite, vérification des adultes, codes approuvés, commission calculée côté serveur et paiements contrôlés. Aucun revenu n'est garanti.",
      "Agences Sigo en {name} : deux modèles, plan de commission écrit, registre en ajout seul et revue financière. La plateforme est réservée aux 18 ans et plus.",
    ],
    local: [
      {
        h: ["Travailler avec {name}", 'Le rôle de l’agence dans le pays'],
        p: [
          "Les agences en {name} aident les adultes à découvrir Sigo ou représentent des créateurs adultes ; les villes où ce travail s'organise le plus sont {cities}. Sigo propose la découverte par localisation et l'appel vidéo facultatif ; acheter des inscriptions, utiliser des bots ou créer des comptes en double est interdit et ne rapporte aucune commission.",
          "Une agence en {name} commence par la vérification : au moins un titulaire vérifié, les informations de l'entreprise et un destinataire de paiement. {note} Les taux proviennent du plan approuvé de l'agence, pas de la taille de l'équipe, et le paiement n'est versé qu'après revue financière.",
        ],
      },
    ],
    faq: {
      q: ["Peut-on candidater comme agence depuis {name} ?", 'Le programme d’agences est-il ouvert dans ce pays ?'],
      a: "Oui, les candidatures depuis {name} sont acceptées et examinées au cas par cas. Il faut opérer légalement, vérifier au moins un titulaire et les informations de l'entreprise, et fournir un destinataire de paiement vérifiable. L'agrément est discrétionnaire et aucun gain n'est promis.",
    },
    stepsTitle: "Comment se passe la candidature en {name}",
    steps: [
      { h: 'Envoyer la candidature', p: "Contact, pays ({name}) et ville, modèle d'agence et façon d'atteindre les adultes." },
      { h: 'Compléter la vérification', p: "Au moins un titulaire vérifié, les informations de l'entreprise et un destinataire de paiement avant de gagner ou retirer." },
      { h: "Créer codes et équipe", p: "Codes approuvés, campagnes et permissions par rôle dans l'espace agence." },
      { h: 'Suivre le registre, demander un paiement', p: 'Les écritures éligibles deviennent un solde disponible ; la demande réserve le montant et passe payée après le virement.' },
    ],
    quickFacts: ['Candidature gratuite', 'Plateforme 18+', 'Commission calculée serveur', 'Paiements vérifiés'],
    checklistTitle: "Avant de candidater en {name}",
    checklist: [
      'Vous pouvez opérer légalement et documenter l’entreprise ou votre profil.',
      'Au moins un titulaire complétera la vérification d’identité.',
      'Un destinataire de paiement peut être vérifié ; moyens et minima varient.',
      'Les supports promotionnels ciblent uniquement les adultes.',
      'Pas de faux comptes, bots, inscriptions payées cachées ni spam.',
    ],
    cta: {
      title: "Créer une agence en {name}",
      body: "Ouvrez le formulaire, choisissez {name} comme pays et le modèle d'agence que vous voulez opérer. L'examen et la vérification suivent le même processus partout.",
      label: "Ouvrir la candidature agence",
    },
  },
  de: {
    intros: [
      'Das Sigo-Agenturprogramm in {name} richtet sich an Unternehmen und Personen, die Erwachsenen helfen, Sigo zu entdecken, oder die erwachsene Creator auf der Plattform vertreten. Bewerbung, Verifizierung eines Inhabers, freigegebene Codes, serverseitig berechnete Provision und geprüfte Auszahlungen laufen über dasselbe prüfbare System; ein Einkommen ist nicht garantiert.',
      'Eine Agentur in {name} wählt eines von zwei Modellen: Nutzerakquise über freigegebene Codes und Kampagnen oder das Management erwachsener Creator. Häufig bündelt sich diese Arbeit in {cities}; beide Modelle nutzen dieselben Berechtigungen, Verifizierungen und Auszahlungswege.',
    ],
    titles: ['Sigo-Agenturprogramm in {name}', 'Sigo-Agenturen in {name}: Provision und Auszahlung', 'Sigo-Agentur in {name} werden'],
    shortTitle: 'Agenturprogramm — {name}',
    h1s: ['Sigo-Agenturprogramm in {name}', 'Agentur-Setup in {name}'],
    descs: [
      'Das Agenturprogramm in {name}: kostenlose Bewerbung, Verifizierung Erwachsener, freigegebene Codes, serverseitig berechnete Provision und geprüfte Auszahlungen. Einkommen ist nicht garantiert.',
      'Sigo-Agenturen in {name}: zwei Modelle, schriftlicher Provisionsplan, nur fortschreibbares Journal und Finanzprüfung. Die Plattform ist für Personen ab 18 Jahren.',
    ],
    local: [
      {
        h: ['Agenturarbeit in {name}', 'Was eine Agentur in {name} übernimmt'],
        p: [
          'Agenturen in {name} helfen Erwachsenen, Sigo zu entdecken, oder vertreten erwachsene Creator; die Arbeit bündelt sich meist in {cities}. Sigo bietet ortsbasierte Entdeckung und optionale Videoanrufe; der Kauf von Anmeldungen, Bots oder Mehrfachkonten ist verboten und bringt keine Provision.',
          'Eine Agentur in {name} beginnt mit der Verifizierung: mindestens ein geprüfter Inhaber, Geschäftsdaten und ein Auszahlungsziel. {note} Sätze kommen aus dem freigegebenen Plan der Agentur, nicht aus der Teamgröße, und Auszahlungen erfolgen erst nach der Finanzprüfung.',
        ],
      },
    ],
    faq: {
      q: ['Kann ich mich in {name} als Agentur bewerben?', 'Steht das Agenturprogramm in {name} offen?'],
      a: 'Ja, Bewerbungen aus {name} werden einzeln geprüft. Du musst dort legal tätig sein, mindestens einen Inhaber sowie die Geschäftsdaten verifizieren und ein prüfbares Auszahlungsziel angeben. Die Freigabe erfolgt nach Ermessen, Verdienst wird nicht versprochen.',
    },
    stepsTitle: 'So läuft die Agentur-Bewerbung in {name}',
    steps: [
      { h: 'Bewerbung senden', p: 'Kontakt, Land ({name}) und Stadt, Agenturmodell und wie du Erwachsene erreichst.' },
      { h: 'Verifizierung abschließen', p: 'Mindestens ein geprüfter Inhaber, Geschäftsdaten und Auszahlungsziel vor Verdienst oder Auszahlung.' },
      { h: 'Codes und Team anlegen', p: 'Freigegebene Codes, Kampagnen und Rollenrechte im Agenturbereich.' },
      { h: 'Journal prüfen, auszahlen', p: 'Berechtigte Buchungen werden Guthaben; die Anfrage reserviert den Betrag und gilt nach der Überweisung als bezahlt.' },
    ],
    quickFacts: ['Kostenlose Bewerbung', 'Plattform ab 18', 'Serverseitige Provision', 'Geprüfte Auszahlungen'],
    checklistTitle: 'Vor der Bewerbung in {name}',
    checklist: [
      'Du kannst in {name} legal arbeiten und Unternehmen oder Profil belegen.',
      'Mindestens ein Inhaber schließt die Identitätsprüfung ab.',
      'Ein Auszahlungsziel ist verifizierbar; Methoden und Mindestrichtlinien variieren.',
      'Werbemittel richten sich ausschließlich an Erwachsene.',
      'Keine Scheinkonten, Bots, verschleierte bezahlte Anmeldungen oder Spam.',
    ],
    cta: {
      title: 'Agentur in {name} bewerben',
      body: 'Öffne das Agenturformular, wähle {name} als Land und das gewünschte Agenturmodell. Prüfung und Verifizierung laufen in allen Märkten gleich.',
      label: 'Agentur-Bewerbung öffnen',
    },
  },
  ru: {
    intros: [
      'Агентская программа Sigo в {name} рассчитана на компании и людей, которые помогают взрослым узнать о Sigo или представляют взрослых авторов на платформе. Заявка, верификация хотя бы одного владельца, одобренные коды, комиссия на сервере и проверка выплат идут через одну проверяемую систему; доход не гарантируется.',
      'Агентство в {name} выбирает одну из двух моделей: привлечение пользователей по одобренным кодам и кампаниям либо управление взрослыми авторами. Обычно эта работа распределяется по городам {cities}, и обе модели используют одни разрешения, верификацию и выплаты.',
    ],
    titles: ['Агентская программа Sigo в стране {name}', 'Агентства Sigo в {name}: комиссия и выплаты', 'Стать агентством Sigo в {name}'],
    shortTitle: 'Агентская программа — {name}',
    h1s: ['Агентская программа Sigo в {name}', 'Настройка агентства в {name}'],
    descs: [
      'Об агентской программе в {name}: бесплатная заявка, проверка совершеннолетия, одобренные коды, комиссия на сервере и проверка выплат. Доход не гарантируется.',
      'Агентства Sigo в {name}: две модели, письменный план комиссии, реестр только с дополнениями и финансовая проверка. Платформа для лиц 18+.',
    ],
    local: [
      {
        h: ['Как работает агентство в {name}', 'Задачи агентства в стране'],
        p: [
          'Агентства в {name} помогают взрослым узнать о Sigo или представляют взрослых авторов; чаще всего эта работа распределяется по городам {cities}. В Sigo есть поиск по местоположению и необязательные видеозвонки; покупка регистраций, боты и повторные аккаунты запрещены и комиссии не приносят.',
          'Агентство в {name} начинает с верификации: минимум один подтверждённый владелец, данные бизнеса и счёт выплаты. {note} Ставки задаются одобренным планом агентства, а не размером команды, и выплата проходит только после проверки финансами.',
        ],
      },
    ],
    faq: {
      q: ['Можно ли подать заявку агентства из {name}?', 'Доступна ли агентская программа в {name}?'],
      a: 'Да, заявки из {name} принимаются и рассматриваются индивидуально. Нужно законно работать в стране, верифицировать хотя бы одного владельца и данные бизнеса и указать проверяемый счёт выплаты. Одобрение дискреционное, доход не обещается.',
    },
    stepsTitle: 'Как проходит заявка агентства в {name}',
    steps: [
      { h: 'Отправить заявку', p: 'Контакты, страна ({name}) и город, модель агентства и способ выхода на взрослых пользователей.' },
      { h: 'Пройти верификацию', p: 'Минимум один подтверждённый владелец, данные бизнеса и счёт выплаты до дохода или вывода.' },
      { h: 'Настроить коды и команду', p: 'Одобренные коды, кампании и роли в кабинете агентства.' },
      { h: 'Следить за реестром и выводить', p: 'Подходящие записи формируют доступный остаток; заявка резервирует сумму и становится оплаченной после перевода.' },
    ],
    quickFacts: ['Бесплатная заявка', 'Платформа 18+', 'Комиссия считается на сервере', 'Проверенные выплаты'],
    checklistTitle: 'Перед подачей заявки в {name}',
    checklist: [
      'Вы можете законно работать в {name} и подтвердить бизнес или профиль.',
      'Хотя бы один владелец пройдёт проверку личности.',
      'Можно подтвердить счёт выплаты; методы и минимумы различаются по странам.',
      'Материалы адресованы только взрослым.',
      'Без фейковых аккаунтов, ботов, скрытых платных регистраций и спама.',
    ],
    cta: {
      title: 'Подать заявку агентства в {name}',
      body: 'Откройте форму агентства, выберите {name} как страну и модель агентства. Проверка и верификация идут одинаково на всех рынках.',
      label: 'Открыть заявку агентства',
    },
  },
};

export const AGENCY_LOCAL_LANGUAGES = Object.keys(COUNTRY_TEMPLATES);

export function buildCountryAgencyCopy(country, extra = {}) {
  const template = COUNTRY_TEMPLATES[country.language];
  if (!template) return null;
  const at = (slot) => hash(`${country.language}|agency-local|${country.slug}|${slot}`);
  const vars = {
    name: country.name,
    cities: extra.cities || country.name,
    note: extra.note || '',
  };
  const localBlock = template.local[0];
  const sections = [
    {
      h: fill(pick(localBlock.h, at('local-h')), vars),
      p: fill(pick(localBlock.p, at('local-p')), vars),
    },
  ];

  const faq = template.faq;
  const faqs = [{ q: fill(pick(faq.q, at('faq-q')), vars), a: fill(faq.a, vars) }];

  // The title and the H1 are two different search snippets, so the variant list
  // is rotated whenever the seeded pick would print the same sentence twice.
  const titleIndex = Math.abs(at('title')) % template.titles.length;
  let h1Index = Math.abs(at('h1')) % template.h1s.length;
  if (template.h1s[h1Index] === template.titles[titleIndex]) {
    h1Index = (h1Index + 1) % template.h1s.length;
  }

  return {
    template,
    intro: fill(pick(template.intros, at('intro')), vars),
    title: fill(template.titles[titleIndex], vars),
    shortTitle: fill(template.shortTitle, vars),
    description: fitDescription(fill(pick(template.descs, at('desc')), vars), country.language),
    h1: fill(template.h1s[h1Index], vars),
    sections,
    faqs,
    steps: template.steps.map((step) => ({ h: fill(step.h, vars), p: fill(step.p, vars) })),
    stepsTitle: fill(template.stepsTitle, vars),
    quickFacts: template.quickFacts,
    checklistTitle: fill(template.checklistTitle, vars),
    checklist: orderChecklist(template.checklist, at('checklist')).map((item) => fill(item, vars)),
    cta: {
      title: fill(template.cta.title, vars),
      body: fill(template.cta.body, vars),
      label: template.cta.label,
    },
  };
}


export const AGENCY_PLACE_SUFFIX = {
  tr: 'Ajans Programı',
  en: 'agency program',
  es: 'programa de agencias',
  ar: 'برنامج الوكالات',
  pt: 'programa de agências',
  fr: "programme d'agences",
  de: 'Agenturprogramm',
  ru: 'агентская программа',
};

export function agencyUi(language) {
  return AGENCY_LOCAL_UI[language] || AGENCY_LOCAL_UI.en;
}

// ---------------------------------------------------------------------------
// Support e-mail band (all 17 locales)
// ---------------------------------------------------------------------------
// One visible, localised "ask us by e-mail" action for every agency surface: the
// hub page in each locale, each province/country page and the agency application.
// The subject line carries the place name so incoming mail is self-routing, and
// the body is a fixed questionnaire skeleton — no invented guarantees, no
// earnings promises, and no address that is not already published site-wide.
export const SUPPORT_EMAIL = 'support@litxtech.com';

export const AGENCY_CONTACT_UI = {
  tr: {
    h: 'Ajans hakkında soruların mı var?',
    p: 'Tek tıkla e-posta taslağı açılır; sorunu yaz, gönder. Yanıt, gönderdiğin adrese gelir.',
    btn: 'E-posta ile soru gönder',
    subject: 'Sigo Ajans Programı hakkında soru',
    body: 'Merhaba Sigo ajans ekibi,\n\nSorum:\n\nÜlke / şehir:\nAjans modeli (kullanıcı edinme / içerik üretici yönetimi):\n\nTeşekkürler.',
  },
  en: {
    h: 'Questions about the agency program?',
    p: 'One click opens an e-mail draft: write your question and send it. The answer goes to the address you write from.',
    btn: 'Ask by e-mail',
    subject: 'Question about the Sigo Agency Program',
    body: 'Hello Sigo agency team,\n\nMy question:\n\nCountry / city:\nAgency model (user acquisition / creator management):\n\nThanks.',
  },
  es: {
    h: '¿Preguntas sobre el programa de agencias?',
    p: 'Un clic abre un borrador de correo: escribe tu pregunta y envíala. La respuesta llega a la dirección desde la que escribes.',
    btn: 'Preguntar por correo',
    subject: 'Pregunta sobre el programa de agencias de Sigo',
    body: 'Hola, equipo de agencias de Sigo:\n\nMi pregunta:\n\nPaís / ciudad:\nModelo de agencia (captación de usuarios / gestión de creadores):\n\nGracias.',
  },
  ar: {
    h: 'لديك أسئلة عن برنامج الوكالات؟',
    p: 'نقرة واحدة تفتح مسودة بريد: اكتب سؤالك وأرسله. يصل الرد إلى العنوان الذي كتبت منه.',
    btn: 'اسأل بالبريد الإلكتروني',
    subject: 'سؤال عن برنامج الوكالات في سيغو',
    body: 'مرحبًا فريق الوكالات في سيغو،\n\nسؤالي:\n\nالدولة / المدينة:\nنموذج الوكالة (جلب المستخدمين / إدارة المبدعين):\n\nشكرًا.',
  },
  fil: {
    h: 'May tanong tungkol sa agency program?',
    p: 'Isang click ang bubuksan ng draft ng e-mail: isulat ang tanong mo at ipadala. Ang sagot ay pupunta sa address na ginamit mo.',
    btn: 'Magtanong sa e-mail',
    subject: 'Tanong tungkol sa Sigo Agency Program',
    body: 'Kumusta Sigo agency team,\n\nAng tanong ko:\n\nBansa / lungsod:\nModelo ng ahensya (pagkuha ng user / pamamahala ng creator):\n\nSalamat.',
  },
  pt: {
    h: 'Perguntas sobre o programa de agências?',
    p: 'Um clique abre um rascunho de e-mail: escreva a sua pergunta e envie. A resposta chega ao endereço que você usou.',
    btn: 'Perguntar por e-mail',
    subject: 'Pergunta sobre o programa de agências do Sigo',
    body: 'Olá, equipe de agências do Sigo,\n\nMinha pergunta:\n\nPaís / cidade:\nModelo de agência (aquisição de usuários / gestão de criadores):\n\nObrigado.',
  },
  fr: {
    h: 'Des questions sur le programme agences ?',
    p: "Un clic ouvre un brouillon d'e-mail : écrivez votre question et envoyez-la. La réponse part vers l'adresse utilisée.",
    btn: 'Poser une question par e-mail',
    subject: 'Question sur le programme agences Sigo',
    body: "Bonjour l'équipe agences Sigo,\n\nMa question :\n\nPays / ville :\nModèle d'agence (acquisition d'utilisateurs / gestion de créateurs) :\n\nMerci.",
  },
  de: {
    h: 'Fragen zum Agenturprogramm?',
    p: 'Ein Klick öffnet eine E-Mail-Vorlage: Frage schreiben und absenden. Die Antwort geht an die verwendete Adresse.',
    btn: 'Frage per E-Mail stellen',
    subject: 'Frage zum Sigo-Agenturprogramm',
    body: 'Hallo Sigo-Agenturteam,\n\nMeine Frage:\n\nLand / Stadt:\nAgenturmodell (Nutzergewinnung / Creator-Management):\n\nDanke.',
  },
  ru: {
    h: 'Вопросы об агентской программе?',
    p: 'Один клик — и письмо готово: напишите вопрос и отправьте. Ответ придёт на адрес, с которого вы написали.',
    btn: 'Задать вопрос по e-mail',
    subject: 'Вопрос об агентской программе Sigo',
    body: 'Здравствуйте, команда агентств Sigo,\n\nМой вопрос:\n\nСтрана / город:\nМодель агентства (привлечение пользователей / управление авторами):\n\nСпасибо.',
  },
  hi: {
    h: 'एजेंसी प्रोग्राम के बारे में सवाल हैं?',
    p: 'एक क्लिक से ईमेल ड्राफ्ट खुलता है: अपना सवाल लिखें और भेज दें। जवाब उसी पते पर मिलेगा जिससे आप लिखते हैं।',
    btn: 'ईमेल से पूछें',
    subject: 'Sigo एजेंसी प्रोग्राम के बारे में सवाल',
    body: 'नमस्ते Sigo एजेंसी टीम,\n\nमेरा सवाल:\n\nदेश / शहर:\nएजेंसी मॉडल (यूज़र हासिल करना / क्रिएटर प्रबंधन):\n\nधन्यवाद।',
  },
  id: {
    h: 'Punya pertanyaan tentang program agensi?',
    p: 'Satu klik membuka draf email: tulis pertanyaan Anda lalu kirim. Jawabannya dikirim ke alamat yang Anda pakai.',
    btn: 'Tanya lewat email',
    subject: 'Pertanyaan tentang program agensi Sigo',
    body: 'Halo tim agensi Sigo,\n\nPertanyaan saya:\n\nNegara / kota:\nModel agensi (akuisisi pengguna / manajemen kreator):\n\nTerima kasih.',
  },
  th: {
    h: 'มีคำถามเรื่องโปรแกรมเอเจนซี่ไหม?',
    p: 'คลิกเดียวจะเปิดร่างอีเมล เขียนคำถามแล้วส่งได้เลย คำตอบจะส่งกลับไปยังอีเมลที่คุณใช้',
    btn: 'ถามทางอีเมล',
    subject: 'คำถามเกี่ยวกับโปรแกรมเอเจนซี่ของ Sigo',
    body: 'สวัสดีทีมเอเจนซี่ Sigo,\n\nคำถามของฉัน:\n\nประเทศ / เมือง:\nรูปแบบเอเจนซี่ (หากลุ่มผู้ใช้ / ดูแลครีเอเตอร์):\n\nขอบคุณ',
  },
  ja: {
    h: 'エージェントプログラムについて質問がありますか？',
    p: 'クリックするとメールの下書きが開きます。質問を書いて送信してください。返信は送信元のアドレスに届きます。',
    btn: 'メールで質問する',
    subject: 'Sigo エージェントプログラムへのご質問',
    body: 'Sigo エージェントチームへ\n\n質問:\n\n国 / 都市:\nエージェントの形（ユーザー獲得 / クリエイター管理）:\n\nよろしくお願いします。',
  },
  ko: {
    h: '에이전시 프로그램에 질문이 있나요?',
    p: '한 번 클릭하면 이메일 초안이 열립니다. 질문을 작성해 보내면 답장은 보낸 주소로 도착합니다.',
    btn: '이메일로 질문하기',
    subject: 'Sigo 에이전시 프로그램 문의',
    body: 'Sigo 에이전시 팀您好,\n\n질문:\n\n국가 / 도시:\n에이전시 유형(유저 확보 / 크리에이터 관리):\n\n감사합니다.',
  },
  zh: {
    h: '对代理计划有疑问？',
    p: '点击即可打开邮件草稿：写下你的问题并发送。回复会发到你使用的邮箱。',
    btn: '通过邮件提问',
    subject: '关于 Sigo 代理计划的问题',
    body: '你好，Sigo 代理团队：\n\n我的问题：\n\n国家 / 城市：\n代理类型（用户增长 / 创作者管理）：\n\n谢谢。',
  },
  ms: {
    h: 'Ada soalan tentang program agensi?',
    p: 'Satu klik akan membuka draf e-mel: tulis soalan anda dan hantar. Jawapan dihantar ke alamat yang anda guna.',
    btn: 'Bertanya melalui e-mel',
    subject: 'Soalan tentang program agensi Sigo',
    body: 'Hai pasukan agensi Sigo,\n\nSoalan saya:\n\nNegara / bandar:\nModel agensi (perolehan pengguna / pengurusan pencipta):\n\nTerima kasih.',
  },
  fa: {
    h: 'درباره برنامه نمایندگی سؤال دارید؟',
    p: 'با یک کلیک پیش‌نویس ایمیل باز می‌شود؛ سؤال خود را بنویسید و بفرستید. پاسخ به همان نشانی که نوشته‌اید می‌رسد.',
    btn: 'پرسیدن سؤال با ایمیل',
    subject: 'سؤال درباره برنامه نمایندگی سیگو',
    body: 'سلام تیم نمایندگی سیگو،\n\nسؤال من:\n\nکشور / شهر:\nمدل نمایندگی (جذب کاربر / مدیریت تولیدکننده محتوا):\n\nممنون.',
  },
};

export function agencyContactUi(language) {
  return AGENCY_CONTACT_UI[language] || AGENCY_CONTACT_UI.en;
}

// mailto: draft for the agency support address. The optional place name is
// appended to the subject so support mail arrives already labelled by province
// or country; the address itself is the one already published in the footer.
export function supportMailto(language, placeName = '') {
  const ui = agencyContactUi(language);
  const subject = placeName ? `${ui.subject} — ${placeName}` : ui.subject;
  return {
    email: SUPPORT_EMAIL,
    label: ui.btn,
    h: ui.h,
    p: ui.p,
    subject,
    href: `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(ui.body)}`,
  };
}

export { pick as pickVariant, shorten, fitDescription };
