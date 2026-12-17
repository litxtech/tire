// Turkish copy engine for city, district and neighbourhood pages.
//
// Instead of one fixed paragraph per language with the place name swapped in,
// every page is assembled from data-driven facts (region, city character,
// local topics) plus a pool of sentence variants selected deterministically
// from the page key. Pages therefore keep the same SEO fields and structure
// while reading differently from one another.

import {
  TR_CITY_PROFILES,
  TR_DISTRICT_PROFILES,
  REGION_LOCATIVE,
  KIND_LABEL_TR,
} from './local-profiles.mjs';

const FALLBACK_PROFILE = {
  region: 'Türkiye',
  kind: 'karma',
  tier: 3,
  tags: ['tarih'],
  blurb: 'günlük hayatın mahalle mahalle akıp gittiği bir şehir',
};

const LOC_EXCEPTIONS = {
  Kocaeli: "Kocaeli'nde",
  Kırklareli: "Kırklareli'nde",
  'Evka 3': "Evka 3'te",
};

export function hash(text) {
  let value = 2166136261;
  const str = String(text);
  for (let i = 0; i < str.length; i += 1) {
    value ^= str.charCodeAt(i);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

function pick(list, seed) {
  return list[seed % list.length];
}

export function locative(name) {
  if (LOC_EXCEPTIONS[name]) return LOC_EXCEPTIONS[name];
  const vowels = String(name).match(/[aeıioöuüAEIİOÖUÜ]/g) || [];
  const last = (vowels[vowels.length - 1] || 'a').toLocaleLowerCase('tr');
  const back = 'aıou'.includes(last);
  const lastChar = String(name).slice(-1).toLocaleLowerCase('tr');
  const hard = 'pçtkfhsş'.includes(lastChar);
  const suffix = hard ? (back ? 'ta' : 'te') : back ? 'da' : 'de';
  return `${name}'${suffix}`;
}

function capitalize(text) {
  const str = String(text);
  return str ? str.charAt(0).toLocaleUpperCase('tr') + str.slice(1) : str;
}

export function cityProfile(countrySlug, slug) {
  return TR_CITY_PROFILES[`${countrySlug}/${slug}`] || FALLBACK_PROFILE;
}

export function districtProfile(countrySlug, citySlug, areaSlug) {
  return TR_DISTRICT_PROFILES[`${countrySlug}/${citySlug}/${areaSlug}`] || null;
}

const TAG_PHRASE = {
  sahil: 'sahil yürüyüşleri',
  tarih: 'tarihi sokaklar',
  liman: 'liman ve iskele',
  sanayi: 'şehrin üretim hayatı',
  tarim: 'pazar ve bahçe kültürü',
  universite: 'kampüs çevresi',
  dag: 'dağ manzarası',
  gol: 'göl kıyısı',
  sinir: 'sınır ticareti',
  turizm: 'ziyaretçi akışı',
  ova: 'geniş ovalar',
  nehir: 'nehir kıyısı',
  mutfak: 'yerel mutfak',
  yayla: 'yayla yolları',
  termal: 'kaplıcalar',
  maden: 'maden tarihi',
};

const TAG_LINE = {
  sahil: [
    'Sahil hattı, akşam yürüyüşü üzerinden sohbeti doğal biçimde başlatıyor.',
    'Deniz kenarındaki yürüyüş yolları, ilk mesaj için hazır bir ortak konu sunar.',
    'Sahildeki kafeler ve iskele çevresi, tanışma sohbetine sakin bir zemin hazırlar.',
    'Deniz kokusu ve akşam serinliği, kısa bir merhabayı bile sohbete çeviriyor.',
  ],
  tarih: [
    'Tarihi çarşılar ve eski mahalleler, tanışma sohbetine hazır bir zemin hazırlar.',
    'Şehrin tarihî dokusu, ilk mesajda sorulabilecek doğal sorular bırakır.',
    'Eski sokaklar ve müzeler, tanışırken konuşacak somut bir konu veriyor.',
    'Şehrin geçmişi, ilk mesajı kalıplaşmış cümlelerden kurtarıyor.',
  ],
  liman: [
    'İskele ve liman çevresi, günün her saatinde insan akışıyla sohbeti kolaylaştırır.',
    'Liman hattındaki kafeler, kısa bir merhabayı rahatça başlatacak ortamı sunar.',
    'Vapur saatleri ve iskele kalabalığı, sohbete kendiliğinden konu oluyor.',
    'Liman çevresindeki hareketlilik, tanışmayı doğal bir akışa bırakıyor.',
  ],
  sanayi: [
    'Sanayi ve üretim hayatı, şehrin gündelik ritmini ve sohbet konularını belirler.',
    'İş hayatının yoğun olduğu bölgelerde akşam sohbeti daha sakin ilerler.',
    'Vardiya ve iş çıkışı saatleri, sohbetin temposunu kendiliğinden belirliyor.',
    'Üretim hayatının yoğunluğu, kısa ve net bir ilk mesajı daha etkili kılıyor.',
  ],
  tarim: [
    'Pazar yerleri ve bahçe kültürü, yerel hayata dair doğal bir sohbet açar.',
    'Tarım takvimi, şehirde yaşayanların ortak konuştuğu konulardan biri.',
    'Pazar günleri ve hasat zamanı, tanışma sohbetine hazır konular bırakıyor.',
    'Bahçe ve tarla işleri, günlük hayatın akışını sohbete taşıyor.',
  ],
  universite: [
    'Kampüs çevresi ve öğrenci kafeleri, yeni tanışmalar için canlı bir zemin.',
    'Üniversite hayatı, farklı bölgelerden gelen insanları aynı sohbette buluşturur.',
    'Ders ve sınav dönemleri, kampüs çevresinde sohbeti canlı tutuyor.',
    'Öğrenci mahalleleri, tanışmak için doğal bir ortak alan oluşturuyor.',
  ],
  dag: [
    'Dağ manzarası ve yayla yolları, hafta sonu planlarını sohbete taşır.',
    'Doğayla çevrili coğrafya, yürüyüş ve hava durumu üzerinden sohbeti açar.',
    'Serin yaylalar ve manzara, ilk mesaj için sakin bir ortam sunuyor.',
    'Dağ yolları ve hafta sonu kaçamakları, sohbete hazır konular ekliyor.',
  ],
  gol: [
    'Göl kıyısındaki yürüyüşler, sakin bir ilk mesaj için uygun ortam sunar.',
    'Göl manzarası, akşam sohbetlerinde doğal bir ortak konu oluyor.',
    'Göl çevresindeki parklar, tanışma sohbetini rahatlatıyor.',
    'Su kenarındaki sakinlik, ilk mesajı acele etmeden atmaya imkân veriyor.',
  ],
  sinir: [
    'Sınır ticareti ve hareketli geçiş noktaları, günlük hayata ayrı bir canlılık katıyor.',
    'Sınır yakınlığı, şehirde farklı kültürlerden insanlarla karşılaşmayı kolaylaştırır.',
    'Sınır kapısı çevresindeki hareketlilik, sohbet konularını çeşitlendiriyor.',
    'İki kültürün buluştuğu sokaklar, tanışmayı doğal bir akışa bırakıyor.',
  ],
  turizm: [
    'Ziyaretçi akışı, şehirde farklı dillerden insanlarla tanışmayı kolaylaştırıyor.',
    'Turizm sezonu, kafeler ve sahil boyunca sohbeti canlandırıyor.',
    'Ziyaretçilerle yerlilerin buluştuğu mekânlar, sohbete hazır ortam sunuyor.',
    'Sezon hareketliliği, ilk mesajı daha rahat bir zemine taşıyor.',
  ],
  ova: [
    'Geniş ovalar, şehrin sakin ritmini ve açık ufkunu belirliyor.',
    'Ova boyunca uzanan yollar, günlük hayatın akışını hissedilir kılıyor.',
    'Ova manzarası, sohbeti sakin ve dinlendirici bir tona çekiyor.',
    'Açık arazideki günlük hareket, tanışma sohbetine kendiliğinden konu oluyor.',
  ],
  nehir: [
    'Nehir kıyısındaki yürüyüş yolları, akşam sohbetine doğal bir zemin hazırlar.',
    'Nehir boyunca uzanan parklar, ilk buluşma için sakin bir ortam sunar.',
    'Köprüler ve nehir manzarası, ilk mesajda sorulacak doğal bir konu veriyor.',
    'Su kenarındaki hareket, sohbeti kendi akışına bırakıyor.',
  ],
  mutfak: [
    'Yerel mutfak, ilk mesajda en kolay açılan sohbet konularından biri.',
    'Şehrin lezzet kültürü, tanışma sohbetine sıcak bir başlangıç yapıyor.',
    'Esnaf lokantaları ve pazar tezgâhları, sohbete hazır bir konu sunuyor.',
    'Yöresel yemekler, tanışırken en doğal sohbet başlıklarından biri.',
  ],
  yayla: [
    'Yayla yolları ve serin hava, yaz aylarında sohbeti canlı tutuyor.',
    'Yaylalara uzanan rotalar, hafta sonu planlarını sohbete taşıyor.',
    'Yayla mevsimi, tanışma sohbetine serin ve sakin bir ton katıyor.',
    'Yüksek rakımdaki serinlik, kısa bir merhabayı bile rahatlatıyor.',
  ],
  termal: [
    'Kaplıcalar ve termal tesisler, dinlenme planlarını sohbete taşıyor.',
    'Termal kaynaklar, şehirdeki günlük hayata ayrı bir rahatlık katıyor.',
    'Kaplıca çevresindeki sakinlik, tanışma sohbetini yavaşlatıp rahatlatıyor.',
    'Termal tesisler, hafta sonu planları üzerinden sohbeti açıyor.',
  ],
  maden: [
    'Maden tarihi, şehrin kimliğini ve sohbet konularını şekillendiriyor.',
    'Madenci kültürü, yerel hafızada canlı kalan konulardan biri.',
    'Eski maden ocakları, şehrin geçmişini sohbete taşıyor.',
    'Maden emeğinin izleri, yerel sohbetlerde sıkça anılan bir konu.',
  ],
};

function tagLine(profile, seed) {
  const pools = [];
  for (const tag of profile.tags) {
    if (TAG_LINE[tag]) pools.push(...TAG_LINE[tag]);
  }
  if (!pools.length) {
    pools.push(
      'Şehrin günlük hayatı, ilk mesaj için doğal bir ortak konu sunar.',
      'Mahalleler arasındaki küçük farklar, sohbete kendiliğinden konu olur.',
    );
  }
  return pick(pools, seed);
}

const HELLO_LINE = [
  'Ortak bir ilgi alanı bulduğunda kısa ve doğal bir merhaba yeterli.',
  'Profildeki bir ayrıntıya değinmek, kalıplaşmış mesajlardan daha iyi sonuç verir.',
  'İlk mesajı uzun tutmana gerek yok; samimi bir soru sohbeti açar.',
  'Karşı tarafın paylaştığı bir konuya yorum yapmak, sohbeti akıcı başlatır.',
  'Kısa bir merhaba ve tek bir soru çoğu zaman yeterli olur.',
  'Profildeki bir fotoğrafa ya da ilgi alanına değinmek sohbeti kolayca başlatır.',
];

const PLACE_CHAT_LINE = [
  (place) => `${place} içinde sohbet genelde kısa bir merhabayla başlar; uzun bir tanıtım gerekmez.`,
  (place) => `${place} çevresinde ortak bir mekân ya da günlük rutin, ilk mesajı kolaylaştırır.`,
  (place) => `${place} hakkında tek bir soru sormak, kalıplaşmış mesajlardan daha doğal durur.`,
  (place) => `${place} içinde tanıştığın biriyle sohbeti kendi hızında ilerletebilirsin.`,
  (place) => `${place} çevresindeki profillerde ortak ilgi alanı bulmak zor değil.`,
  (place) => `${place} sohbetlerinde konu çoğunlukla günlük hayattan çıkıyor.`,
  (place) => `${place} içinde ilk mesajı kısa tutmak, karşı tarafın yanıt vermesini kolaylaştırır.`,
  (place) => `${place} çevresinde tanışmak için ortak bir plan ya da merak yeterli oluyor.`,
];

const MODERATION_LINE = [
  'Rahatsız edici bir hesabı tek dokunuşla engelleyebilir veya bildirebilirsin.',
  'Mesajlar, fotoğraflar ve sesli notlar yalnızca özel sohbetin içinde kalır.',
  'Sohbeti istediğin an sessize alabilir, engelleyebilir ya da bildirebilirsin.',
  'Bildirimleri kapatıp yalnızca hazır olduğunda yanıt verebilirsin.',
  'İstemediğin mesajları silip sohbeti sessize alabilirsin.',
  'Engellediğin hesap sana bir daha gösterilmez; bildirim de gelmez.',
];

const PROXIMITY_LINE = [
  (place) => `Keşfet ekranı ${place} ve çevresindeki profiller için yalnızca yaklaşık mesafe gösterir.`,
  (place) => `${place} içinde eşleşmeler yaklaşık mesafeyle listelenir; kesin konum hiçbir zaman paylaşılmaz.`,
  (place) => `Profil kartlarında ${place} çevresine dair yaklaşık bir uzaklık görürsün, açık adres görmezsin.`,
  (place) => `${place} çevresinde yakınlık, yaklaşık mesafe olarak hesaplanır; sokak ve bina bilgisi görünmez.`,
  (place) => `Keşfet listesi ${place} çevresindeki profilleri yaklaşık konuma göre sıralar.`,
  (place) => `${place} ve çevresindeki insanlar, yalnızca yaklaşık uzaklık bilgisiyle listelenir.`,
];

const PRIVACY_LINE = [
  'Semt, cadde veya ev adresin diğer kullanıcılara gösterilmez.',
  'Konum iznini telefonundan ve uygulama ayarlarından dilediğin an değiştirebilirsin.',
  'İstersen konum paylaşımını tamamen kapatıp yalnızca yazışmaya devam edebilirsin.',
  'Konum bilgisi yalnızca yakınlık hesabı için kullanılır; profilinde görünmez.',
  'Konum tercihini uygulama içinden kapatabilir, sohbeti konum paylaşmadan sürdürebilirsin.',
  'Profilinde yalnızca senin yazdığın bölge bilgisi görünür; uygulama adres eklemez.',
];

const AREA_LINE = [
  (areas) => `${areas} gibi bölge adları profilde ipucu olabilir, ama açık adres asla yayınlanmaz.`,
  (areas) => `${areas} çevresindeki insanlarla tanışırken bölge adı dışında bir adres bilgisi paylaşılmaz.`,
  (areas) => `${areas} hattında yaşayanlarla ortak bir konu bulmak, yakınlık bilgisinden daha önemlidir.`,
  (areas) => `${areas} gibi bölge adları yalnızca sohbet başlatmayı kolaylaştırır; kesin konum paylaşılmaz.`,
];

const CALL_CONSENT = [
  'Görüntülü ya da sesli arama, sohbetin içinden ve yalnızca iki taraf da hazır olduğunda başlar.',
  'Arama isteği sohbetin içinde kalır; karşı taraf hazır değilse yazışma aynen sürer.',
  'Sesli veya görüntülü arama başlatmak için iki tarafın da onayı gerekir; tek taraflı arama açılmaz.',
  'Arama düğmesi yalnızca sohbet ekranında görünür; herkese açık profilden çağrı gelmez.',
  'Karşı taraf aramayı reddedebilir; bu, sohbetin bittiği anlamına gelmez.',
  'Arama başlatmadan önce mesajla sorup karşı tarafın hazır olmasını bekleyebilirsin.',
];

const CALL_OPTIONAL = [
  'Aramayı yok sayabilir, yazışmaya devam edebilir veya kameranı kapalı tutabilirsin.',
  'Metin ve sesli mesaj tek başına yeterli; görüntülü arama isteğe bağlı bir adım.',
  'Kamera açmak zorunlu değil; sesli aramayla ya da yazışarak devam edebilirsin.',
  'Hazır değilsen aramayı erteleyebilir, yalnızca yazışarak sohbeti sürdürebilirsin.',
  'Görüntülü aramada kamerayı kapalı tutabilir, yalnızca sesini açabilirsin.',
  'Arama sırasında rahatsız olursan görüşmeyi kapatıp yazışmaya dönebilirsin.',
];

const CALL_EXTRA = [
  'Farklı dillerde yazışırken mesajları sohbetin içinde çevirebilirsin.',
  'Aynı hesabı telefonda ve webde kullanabilir, sohbeti kaldığın yerden sürdürebilirsin.',
  'Sesli mesaj bırakmak, arama açmadan da sohbeti canlı tutar.',
  'Arama sırasında bağlantı düşerse sohbet kaldığın yerden devam eder.',
  'Bildirimleri kapatıp yalnızca hazır olduğunda aramaya dönebilirsin.',
  'Görüşmede ekran paylaşmak gibi bir zorunluluk yok; yalnızca konuşabilirsin.',
  'Arama geçmişi yalnızca sende görünür; herkese açık bir liste oluşmaz.',
  'Tek sohbete odaklanabilir, istediğin an aramayı sonlandırabilirsin.',
];

const CITY_TITLE = [
  ({ name, region }) => `Sigo ${name} — ${REGION_LOCATIVE[region] || "Türkiye'de"} özel sohbet`,
  ({ name }) => `${name} tanışma rehberi — Sigo ile güvenli özel sohbet`,
  ({ name }) => `Sigo ${name}: yakınındaki yetişkinlerle mesajlaş ve tanış`,
  ({ name }) => `${name} sohbeti — 18+ özel mesaj, çeviri ve isteğe bağlı arama`,
  ({ name, kind }) => `Sigo ${name} — ${KIND_LABEL_TR[kind] || 'karma'} bir şehirde sakin tanışma`,
];

const CITY_H1 = [
  ({ name }) => `${name} çevresinde özel sohbet ve tanışma`,
  ({ name }) => `${locative(name)} yakınındaki yetişkinlerle sakin bir ilk mesaj`,
  ({ name }) => `${name}: herkese açık akış olmadan özel sohbet`,
  ({ name }) => `${name} içinde tanışma, mesajlaşma ve isteğe bağlı arama`,
  ({ name, kind }) => `${name} — ${KIND_LABEL_TR[kind] || 'karma'} şehirde özel mesaj ve tanışma`,
  ({ name, kind }) => `${name} sohbeti: ${KIND_LABEL_TR[kind] || 'karma'} bir şehirde sakin tanışma`,
  ({ name }) => `${name} içinde yaklaşık mesafe ve özel sohbet`,
  ({ name, region }) => `${name} çevresinde sakin tanışma — ${REGION_LOCATIVE[region] || "Türkiye'de"} 18+ sohbet`,
];

const CITY_DESCRIPTION = [
  ({ name, areas }) =>
    `Sigo ${name}: ${areas} çevresinde 18+ özel sohbet, mesaj çevirisi ve karşılıklı rızayla görüntülü ya da sesli arama. Ücretsiz indir.`,
  ({ name, areas }) =>
    `${name} içinde ${areas} ve çevresindeki yetişkinlerle tanış. Özel mesaj, otomatik çeviri ve iki tarafın onayıyla başlayan arama. 18+ ve ücretsiz.`,
  ({ name, areas }) =>
    `Sigo ${name} sayfasında ${areas} bölgeleri için yaklaşık mesafe, özel sohbet ve isteğe bağlı arama var. Herkese açık akış yok, indirmek ücretsiz.`,
  ({ name }) =>
    `${name} yakınında güvenli tanışma: 18+ özel mesaj, mesaj çevirisi ve karşılıklı rızayla sesli ya da görüntülü arama. Uygulama ücretsiz.`,
  ({ name, areas }) =>
    `${name} çevresinde ${areas} semtlerinden yetişkinlerle sohbet et. 18+ topluluk, özel mesaj ve onaylı arama; uygulamayı ücretsiz indir.`,
];

const CITY_INTRO = [
  ({ name, areas, blurb, noteLine }) =>
    `${name}, ${blurb}. ${areas} çevresinde tanışmak isteyen yetişkinler için Sigo yaklaşık mesafeyi gösterir. ${noteLine} Profilini okuyup ilk mesajı attıktan sonra aramayı ne zaman açacağına sen karar verirsin.`,
  ({ name, areas, blurb, noteLine }) =>
    `${areas} hattı boyunca günlük hayat akıp giderken ${name} sakin bir tanışma ortamı sunar. ${capitalize(blurb)}. Sigo'da herkese açık akış yok; yalnızca özel mesaj ve iki tarafın onayıyla başlayan arama var. ${noteLine}`,
  ({ name, areas, blurb, noteLine }) =>
    `${locative(name)} yeni biriyle tanışmak istersen ${areas} çevresindeki profillere göz atabilirsin. ${capitalize(blurb)}; bu yüzden sohbet konusu bulmak zor değil. ${noteLine} İlk mesajdan sonra her şey özel sohbette kalır.`,
  ({ name, areas, blurb, noteLine, region }) =>
    `${name} sayfası, ${REGION_LOCATIVE[region] || "Türkiye'de"} yaşayan yetişkinler için hazırlandı. ${capitalize(blurb)}. ${areas} çevresindeki profilleri okuyup ortak nokta bulduğunda doğal bir merhaba yeterli. ${noteLine}`,
  ({ name, areas, blurb, noteLine, kind }) =>
    `${capitalize(blurb)}. ${name} gibi ${KIND_LABEL_TR[kind] || 'karma'} bir şehirde ${areas} çevresinde tanışmak isteyenler için Sigo yalnızca yaklaşık mesafeyi gösterir. ${noteLine} Aramayı ne zaman açacağına sen karar verirsin.`,
  ({ name, areas, blurb, noteLine }) =>
    `${name} içinde ${areas} çevresine bakan bir sohbet, tanışmanın en doğal yolu. ${capitalize(blurb)}. ${noteLine} Herkese açık akış yok; mesajlar ve isteğe bağlı arama sohbetin içinde kalır.`,
  ({ name, areas, blurb, noteLine, region }) =>
    `${REGION_LOCATIVE[region] || "Türkiye'de"} yer alan ${name}, ${blurb}. ${areas} çevresindeki profilleri inceleyip ortak bir konu bulduğunda ilk mesajı gönderebilirsin. ${noteLine}`,
];

const CITY_HEADINGS = {
  proximity: [
    (name) => `${name} içinde yakınlık, adres gizli`,
    (name) => `${locative(name)} yaklaşık mesafe nasıl çalışır?`,
    (name) => `${name} çevresinde keşfet`,
    () => 'Konumunu yalnızca sen yönetirsin',
    () => 'Yakınlık bilgisi ne gösterir, ne göstermez?',
  ],
  chat: [
    (name, areas) => `${areas} sohbeti nasıl başlar?`,
    (name) => `${name} sohbetinde ilk mesaj`,
    () => 'Ortak noktadan doğal bir merhaba',
    (name) => `${name} gündemiyle yazışmak`,
    () => 'Profili oku, sonra yaz',
  ],
  call: [
    (name) => `Arama iki tarafın onayıyla başlar`,
    (name) => `Hazır olduğunda sesli ya da görüntülü ara`,
    (name) => `${name} içinde arama ve çeviri`,
    () => 'Kamera ve mikrofon senin kontrolünde',
    (name) => `${name} sohbetinde arama ne zaman açılır?`,
  ],
};

const FAQ_CITY = [
  {
    q: [
      (name) => `Sigo ${name} çevresinde nasıl çalışır?`,
      (name) => `${name} içinde Sigo'yu nasıl kullanırım?`,
      (name) => `Sigo ${name} sayfasında hangi özellikler var?`,
      (name) => `${name} için Sigo nasıl kullanılır?`,
    ],
    a: [
      (name) => `${name} ve çevresindeki yetişkin profillerini keşfedebilir, özel mesaj gönderebilir ve iki taraf da isterse görüntülü ya da sesli arama başlatabilirsin. Uygulama 18+ içindir ve indirmek ücretsizdir.`,
      (name) => `${name} içinde yaklaşık mesafeye göre profilleri görebilir, mesajlaşabilir ve karşılıklı rızayla arama açabilirsin. Herkese açık akış yoktur; Sigo 18+ yetişkinlere yöneliktir.`,
      (name, areas) => `${areas} çevresindeki profilleri okuyup ilk mesajı atabilirsin. Arama zorunlu değildir; 18+ topluluk için uygulama ücretsizdir.`,
      (name, areas) => `${name} içinde ${areas} çevresindeki profillere göz atabilir, özel mesaj gönderebilir ve istersen sesli ya da görüntülü arama açabilirsin. 18+ için ücretsizdir.`,
      (name, areas) => `Sigo ${name} sayfasında yaklaşık mesafe, özel mesaj ve onaylı arama bulunur. ${areas} çevresindeki yetişkinlerle tanışmak için uygulamayı indirmen yeterli.`,
    ],
  },
  {
    q: [
      (name) => `${name} içinde tam konumum görünür mü?`,
      (name) => `Konumum ${locative(name)} nasıl gösterilir?`,
      (name) => `${name} çevresinde adresim paylaşılır mı?`,
      (name) => `${locative(name)} konumum tam olarak görünür mü?`,
    ],
    a: [
      (name, areas) => `Hayır. Keşfet yalnızca yaklaşık mesafe gösterir; ${areas} gibi semt bilgileri profilde ipucu olabilir ama ev adresin veya kesin konumun paylaşılmaz.`,
      (name) => `Hayır. ${name} içinde konum yalnızca yakınlık hesabı için kullanılır; sokak, bina ve açık adres bilgisi diğer kullanıcılara gösterilmez.`,
      () => `Gösterilmez. Profilinde bölge adı yer alabilir, ancak kesin konumun ve adresin hiçbir zaman paylaşılmaz.`,
      (name, areas) => `Hayır. ${areas} gibi bölge adları profilde görünebilir, ama sokak ve bina bilgisi hiçbir kullanıcıya açılmaz.`,
      (name) => `Kesin konumun paylaşılmaz. ${name} içinde yalnızca yaklaşık mesafe gösterilir; konum iznini istediğin an kapatabilirsin.`,
    ],
  },
  {
    q: [
      (name) => `${name} içinde görüntülü arama zorunlu mu?`,
      (name) => `Arama yapmadan ${locative(name)} sohbet edebilir miyim?`,
      (name) => `${name} içinde video arama şart mı?`,
      (name) => `${name} içinde arama açmak zorunda mıyım?`,
    ],
    a: [
      () => `Hayır. Sohbet metin veya sesli olarak devam edebilir. Görüntülü arama yalnızca iki taraf da hazır olduğunda sohbet içinden başlatılır.`,
      () => `Zorunlu değil. Yazışabilir, sesli mesaj bırakabilir ve kameranı kapalı tutabilirsin; arama iki tarafın onayıyla açılır.`,
      () => `Hayır. Metin, sesli not ve çeviri tek başına yeterlidir; görüntülü arama isteğe bağlıdır ve sohbet içinden başlar.`,
      () => `Hayır, arama isteğe bağlı. Metin ve sesli mesajla sohbeti sürdürebilir, görüntülü aramayı yalnızca hazır olduğunda açabilirsin.`,
      () => `Şart değil. Sohbet içinden yalnızca iki taraf da isterse görüntülü ya da sesli arama başlatılır; kamera kapalı kalabilir.`,
    ],
  },
];

const DISTRICT_TITLE = [
  ({ district, city }) => `${district}, ${city} — çevrende özel sohbet`,
  ({ district, city }) => `${district} (${city}) tanışma rehberi — Sigo`,
  ({ district, city }) => `Sigo ${district}: ${city} içinde sakin bir ilk mesaj`,
  ({ district, city }) => `${district}, ${city} — 18+ özel mesaj ve onaylı arama`,
  ({ district, city }) => `${district} çevresinde sohbet — Sigo ${city}`,
];

const DISTRICT_H1 = [
  ({ district, city }) => `${district}, ${city} çevresinde özel sohbet`,
  ({ district, city }) => `${district} bölgesinde sakin bir tanışma`,
  ({ district, city }) => `${district}: ${city} içinde yakınındaki yetişkinlerle mesajlaşma`,
  ({ district }) => `${district} bölgesinde kamuya açık akış olmadan sohbet`,
];

const DISTRICT_DESCRIPTION = [
  ({ district, city, areas }) =>
    `Sigo ${district}, ${city}: ${areas} çevresinde 18+ özel sohbet, mesaj çevirisi ve iki tarafın onayıyla görüntülü ya da sesli arama. Ücretsiz.`,
  ({ district, city }) =>
    `${district} ve ${city} çevresinde güvenli tanışma: 18+ özel mesaj, otomatik çeviri ve isteğe bağlı arama. Sigo'yu ücretsiz indir.`,
  ({ district, city }) =>
    `${district}, ${city} içinde yaklaşık mesafe, özel sohbet ve onaylı arama. Herkese açık akış yok; uygulama 18+ için ücretsiz.`,
  ({ district, city }) =>
    `Sigo ${district} sayfası: ${city} içindeki yetişkinlerle özel mesaj, mesaj çevirisi ve karşılıklı rızayla arama. Ücretsiz indir.`,
];

const DISTRICT_INTRO = [
  ({ district, city, context, areas, noteLine }) =>
    `${district}, ${city} içinde ${context || "günlük hayatın akıp gittiği bölgelerden biri"}. ${areas} semtlerine komşu bu bölgede tanışmak isteyen yetişkinler için Sigo yaklaşık mesafeyi gösterir. ${noteLine} Profili okuyup ilk mesajı attıktan sonra aramayı ne zaman açacağına sen karar verirsin.`,
  ({ district, city, context, areas, noteLine }) =>
    `${capitalize(context || `${district} bölgesi`)} ${city} içinde yer alıyor. ${areas} çevresindeki profillere göz atabilir, ortak bir konu bulduğunda özel mesajla başlayabilirsin. ${noteLine} Sigo'da herkese açık akış yok; arama iki tarafın onayıyla açılır.`,
  ({ district, city, context, areas, noteLine }) =>
    `${locative(district)} biriyle tanışmak istersen ${city} çevresindeki profillere bakabilirsin. ${capitalize(context || `${district}, ${city} içinde gündelik hayatın aktığı bölgelerden biri`)}. ${areas} hattında ortak nokta bulmak kolay; ${noteLine} İlk mesajdan sonra her şey özel sohbette kalır.`,
];

const HOOD_TITLE = [
  ({ neighborhood, district }) => `${neighborhood} Mahallesi, ${district} — Sigo ile mahalle sohbeti`,
  ({ neighborhood, district, city }) => `${neighborhood} (${district}, ${city}): yakınındaki yetişkinlerle sohbet`,
  ({ neighborhood, district }) => `Sigo ${neighborhood}: ${district} içinde özel mesaj ve onaylı arama`,
  ({ neighborhood, city }) => `${neighborhood} çevresinde tanışma — Sigo ${city}`,
];

const HOOD_H1 = [
  ({ neighborhood, district, city }) => `${neighborhood} Mahallesi — ${district}, ${city} çevresinde özel sohbet`,
  ({ neighborhood, district }) => `${neighborhood} Mahallesi'nde komşu bölgelerle tanışma`,
  ({ neighborhood, district, city }) => `${neighborhood} (${district}, ${city}) için özel sohbet rehberi`,
  ({ neighborhood }) => `${neighborhood} Mahallesi'nde sakin bir ilk mesaj`,
];

const HOOD_DESCRIPTION = [
  ({ neighborhood, district, city }) =>
    `Sigo ${neighborhood}: ${district}, ${city} içinde 18+ yetişkinlerle özel sohbet, mesaj çevirisi ve onaylı arama. Ücretsiz indir.`,
  ({ neighborhood, district }) =>
    `${neighborhood} Mahallesi, ${district}: yaklaşık mesafeyle özel mesaj, otomatik çeviri ve isteğe bağlı sesli ya da görüntülü arama.`,
  ({ neighborhood, city }) =>
    `${neighborhood} çevresinde tanış: 18+ özel sohbet, mesaj çevirisi ve iki tarafın rızasıyla arama. Sigo ${city} için ücretsiz.`,
  ({ neighborhood, district }) =>
    `Sigo ${neighborhood} sayfası: ${district} içindeki yetişkinlerle özel mesaj ve onaylı arama. Herkese açık akış yok, indirmek ücretsiz.`,
];

const HOOD_INTRO = [
  ({ neighborhood, district, city, siblings, noteLine }) =>
    `${neighborhood}, ${district} içinde ${siblings} ile komşu bir mahalle. ${city} çevresinde tanışmak isteyen yetişkinler için Sigo yalnızca yaklaşık mesafeyi gösterir. ${noteLine} Profili okuyup ilk mesajı attıktan sonra aramayı ne zaman açacağına sen karar verirsin.`,
  ({ neighborhood, district, city, siblings, noteLine }) =>
    `${neighborhood} Mahallesi, ${district} ve ${city} arasında günlük hayatın sakin aktığı yerlerden biri. ${siblings} çevresindeki profillere göz atabilir, ortak konu bulduğunda özel mesajla başlayabilirsin. ${noteLine}`,
  ({ neighborhood, district, city, siblings, noteLine }) =>
    `${locative(neighborhood)} yeni biriyle tanışmak istersen ${district}, ${city} çevresindeki profillere bakabilirsin. ${siblings} hattındaki insanlarla ortak nokta bulmak kolay. ${noteLine} İlk mesajdan sonra her şey özel sohbette kalır.`,
];

const NOTE_LINE = [
  (phrase) => `${capitalize(phrase)} gibi konular ilk mesajı kolaylaştırır.`,
  (phrase) => `İlk mesajda ${phrase} üzerinden bir soru sormak sohbeti açar.`,
  (phrase) => `${capitalize(phrase)}, tanışma sohbetinde doğal bir başlangıç oluyor.`,
  (phrase) => `${capitalize(phrase)} hakkında kısa bir yorum, kalıplaşmış mesajlardan daha iyi sonuç verir.`,
];

function noteLineFor(note, defaultNote, profile, seed) {
  if (note && note !== defaultNote) return note;
  const phrase = TAG_PHRASE[profile.tags[0]] || 'yerel hayat';
  return pick(NOTE_LINE, seed)(phrase);
}

function composeSections(place, areas, profile, seedKey) {
  const at = (slot) => hash(`${seedKey}|${slot}`);
  const proximityHead = pick(CITY_HEADINGS.proximity, at('proximity-head'))(place, areas);
  const chatHead = pick(CITY_HEADINGS.chat, at('chat-head'))(place, areas);
  const callHead = pick(CITY_HEADINGS.call, at('call-head'))(place, areas);

  const proximity = [
    pick(PROXIMITY_LINE, at('proximity'))(place),
    pick(PRIVACY_LINE, at('privacy')),
    pick(AREA_LINE, at('areas'))(areas),
  ].join(' ');
  const chat = [
    pick(PLACE_CHAT_LINE, at('place-chat'))(place),
    tagLine(profile, at('tag')),
    pick(HELLO_LINE, at('hello')),
    pick(MODERATION_LINE, at('moderation')),
  ].join(' ');
  const call = [
    pick(CALL_CONSENT, at('call-consent')),
    pick(CALL_OPTIONAL, at('call-optional')),
    pick(CALL_EXTRA, at('call-extra')),
  ].join(' ');

  const sections = [
    { h: proximityHead, p: proximity },
    { h: chatHead, p: chat },
    { h: callHead, p: call },
  ];
  const orders = [
    [0, 1, 2],
    [1, 0, 2],
    [2, 0, 1],
    [0, 2, 1],
    [1, 2, 0],
    [2, 1, 0],
  ];
  return pick(orders, at('order')).map((index) => sections[index]);
}

function composeFaqs(name, areas, seedKey, placeKind) {
  const at = (slot) => hash(`${seedKey}|${slot}`);
  const faqs = FAQ_CITY.map((entry, index) => ({
    q: pick(entry.q, at(`q${index}`))(name, areas, placeKind),
    a: pick(entry.a, at(`a${index}`))(name, areas, placeKind),
  }));
  const orders = [
    [0, 1, 2],
    [1, 0, 2],
    [2, 0, 1],
  ];
  return pick(orders, at('faq-order')).map((index) => faqs[index]);
}

function trimDescription(text, min = 80, max = 185) {
  let out = String(text).replace(/\s+/g, ' ').trim();
  if (out.length <= max) return out;
  const cut = out.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  out = `${cut.slice(0, space > min ? space : max - 1).trimEnd()}…`;
  return out;
}

export function buildTrCityCopy({ name, areas, note, slug, countrySlug }) {
  const profile = cityProfile(countrySlug, slug);
  const seedKey = `${countrySlug}/${slug}`;
  const at = (slot) => hash(`${seedKey}|${slot}`);
  const defaultNote = 'Şehirde tanışmak için sade ve doğrudan bir ilk mesaj çoğu zaman yeterli.';
  const noteLine = noteLineFor(note, defaultNote, profile, at('note'));
  const vars = { name, areas, blurb: profile.blurb, noteLine, region: profile.region, kind: profile.kind };
  const description = trimDescription(pick(CITY_DESCRIPTION, at('description'))(vars));
  return {
    title: pick(CITY_TITLE, at('title'))(vars),
    description,
    h1: pick(CITY_H1, at('h1'))(vars),
    intro: pick(CITY_INTRO, at('intro'))(vars),
    sections: composeSections(name, areas, profile, seedKey),
    faqs: composeFaqs(name, areas, seedKey, 'city'),
  };
}

export function buildTrDistrictCopy({ city, district, areas, context }) {
  const profile = cityProfile(city.countrySlug, city.slug);
  const seedKey = `${city.countrySlug}/${city.slug}/${district}`;
  const at = (slot) => hash(`${seedKey}|${slot}`);
  const noteLine = noteLineFor('', '', profile, at('note'));
  const vars = { district, city: city.name, areas, context, noteLine, region: profile.region };
  return {
    title: pick(DISTRICT_TITLE, at('title'))(vars),
    description: trimDescription(pick(DISTRICT_DESCRIPTION, at('description'))(vars)),
    h1: pick(DISTRICT_H1, at('h1'))(vars),
    intro: pick(DISTRICT_INTRO, at('intro'))(vars),
    sections: composeSections(district, areas, profile, seedKey),
    faqs: composeFaqs(district, areas, seedKey, 'district'),
  };
}

export function buildTrNeighborhoodCopy({ city, district, neighborhood, siblings, context }) {
  const profile = cityProfile(city.countrySlug, city.slug);
  const seedKey = `${city.countrySlug}/${city.slug}/${district}/${neighborhood}`;
  const at = (slot) => hash(`${seedKey}|${slot}`);
  const noteLine = noteLineFor('', '', profile, at('note'));
  const vars = {
    neighborhood,
    district,
    city: city.name,
    siblings,
    context,
    noteLine,
    region: profile.region,
  };
  return {
    title: pick(HOOD_TITLE, at('title'))(vars),
    description: trimDescription(pick(HOOD_DESCRIPTION, at('description'))(vars)),
    h1: pick(HOOD_H1, at('h1'))(vars),
    intro: pick(HOOD_INTRO, at('intro'))(vars),
    sections: composeSections(neighborhood, siblings, profile, seedKey),
    faqs: composeFaqs(neighborhood, siblings, seedKey, 'neighborhood'),
  };
}
