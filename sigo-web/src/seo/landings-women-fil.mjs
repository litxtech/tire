// Women-first safety pages for the Philippines in Filipino. Written as
// original Filipino copy, not a translation of the English pages: each city
// has its own local details and advice.

const UPDATED = '2026-12-16';

const LEGAL_LINKS = [
  { href: '/legal/child-safety', label: 'Kaligtasan at mga menor de edad' },
  { href: '/legal/delete-account', label: 'I-delete ang account' },
  { href: '/legal/privacy', label: 'Patakaran sa privacy' },
  { href: '/app/', label: 'Buksan ang Sigo sa web' },
];

const GUIDE_LINKS = [
  { href: '/fil/ligtas-na-online-chat-para-sa-kababaihan/', label: 'Ligtas na online chat' },
];

const HUB_LINK = { href: '/fil/filipinas-ligtas-na-chat-para-sa-kababaihan/', label: 'Kababaihan sa Pilipinas' };

const CITY_LINKS = [
  { href: '/fil/manila-ligtas-na-chat/', label: 'Manila' },
  { href: '/fil/quezon-city-ligtas-na-chat/', label: 'Quezon City' },
  { href: '/fil/cebu-ligtas-na-chat/', label: 'Cebu' },
  { href: '/fil/davao-ligtas-na-chat/', label: 'Davao' },
  { href: '/fil/iloilo-ligtas-na-chat/', label: 'Iloilo' },
];

function linksFor(selfPath) {
  return [HUB_LINK, ...GUIDE_LINKS, ...CITY_LINKS, ...LEGAL_LINKS].filter(
    (item) => item.href !== selfPath,
  );
}

const COMMON_FAQS = [
  [
    'Para lang ba sa 18 pataas ang Sigo?',
    'Oo. Para lamang sa 18 pataas ang Sigo. Kinukumpirma ang edad sa paggawa ng account, at tinatanggal ang mga account na hindi sumusunod sa requirement na ito.',
  ],
  [
    'May public feed o follower count ba?',
    'Wala. Walang public timeline at walang follower count ang Sigo. Pribado ang mga usapan at hindi ito nakalathala para makita ng iba.',
  ],
  [
    'Puwede ba akong mag-block o mag-report?',
    'Oo. Puwede kang mag-block mula sa profile o sa chat, at pinipigilan ng block ang pakikipag-ugnayan. Puwede ka ring mag-report sa moderation team kung may harassment, pananakot o hindi angkop na nilalaman.',
  ],
  [
    'Kailangan bang mag-video call?',
    'Hindi. Nagsisimula ang tawag sa chat at kapag gusto lang ng dalawang tao. Puwede kang magpatuloy sa text, huwag pansinin ang tawag o tapusin ang usapan nang hindi nagpapaliwanag.',
  ],
];

function cityPage({ topic, slug, city, areas, title, description, h1, intro, scene, privacy, first, faq }) {
  return {
    language: 'fil',
    topic,
    slug,
    meta: { title, description },
    h1,
    intro,
    sections: [
      { h: `Pag-chat sa ${city} nang walang pressure`, p: scene },
      { h: `Privacy at kontrol sa ${city}`, p: privacy },
      { h: `Unang mensahe sa ${city} na natural`, p: first },
    ],
    faqs: [...COMMON_FAQS, faq].map(([q, a]) => ({ q, a })),
    links: linksFor(`/fil/${slug}/`),
    linksTitle: 'Iba pang lungsod at gabay sa kaligtasan',
    updated: UPDATED,
  };
}

export const WOMEN_FIL_LANDINGS = [
  {
    language: 'fil',
    topic: 'women-ph',
    slug: 'filipinas-ligtas-na-chat-para-sa-kababaihan',
    meta: {
      title: 'Ligtas na online chat para sa kababaihan sa Pilipinas — Sigo',
      description:
        'Sigo para sa kababaihan sa Pilipinas: pribadong chat, walang public feed o follower count, approximate distance at madaling block at report. 18+.',
    },
    h1: 'Pribadong chat para sa kababaihan sa Pilipinas.',
    intro:
      'Hindi kailangang ilagay ang buong buhay mo sa display para makakilala ng tao online. Ang Sigo ay para sa 18 pataas at ginawa para sa pribadong usapan: walang public feed, walang follower race, approximate distance lang ang nakikita at may block at report kapag hindi na komportable ang usapan. Ipinapaliwanag ng pahinang ito kung paano ito gumagana sa Pilipinas at kung ano ang kontrolado mo bago ka mag-first message.',
    sections: [
      {
        h: 'Walang public feed at walang popularity contest',
        p: 'Walang public timeline kung saan nakalathala ang mga mensahe mo at walang follower count na kailangang palakihin. Titingin ka ng malalapit na profile, magbabasa ng sapat na impormasyon bago mag-hello, at mananatiling pribado ang usapan. Kung hindi para sa iyo ang isang profile, lilipat ka lang nang walang pampublikong bakas.',
      },
      {
        h: 'Approximate lang ang iyong lokasyon',
        p: 'Opsyonal ang location. Kapag binuksan mo ito, approximate distance lang ang ginagamit ng nearby discovery at hindi ipinapakita ang address o eksaktong coordinates mo. Puwede mong patayin ito anumang oras, baguhin ang visibility at iwasang ibahagi ang barangay, building o araw-araw na rutina sa unang usapan.',
      },
      {
        h: 'Manila, Quezon City, Cebu, Davao at Iloilo',
        p: 'Iba-iba ang ritmo ng bawat lungsod: mabilis ang Manila, puno ng kapehan at parke ang Quezon City, may coastal evenings ang Cebu, relaxed ang Davao at laid-back ang Iloilo. Nakasaad sa pahina ng bawat lungsod kung paano magsimula nang walang pressure at anong lokal na pag-iingat ang makatuwiran.',
      },
      {
        h: 'Ang tawag at pagkikita ay desisyon, hindi utos',
        p: 'Nagsisimula ang video at voice call sa chat at kapag pareho kayong pumayag. Hindi mo kailangang tanggapin ang tawag o makipagkita, at hindi mo kailangang magpaliwanag. Kapag pinipilit ka, ginagawa kang uncomfortable o sinusubukan kang pilitin, puwede kang mag-block at mag-report sa parehong usapan.',
      },
    ],
    faqs: [
      ...COMMON_FAQS,
      [
        'Libre ba ang Sigo sa Pilipinas?',
        'Libre ang pag-download at pag-chat sa Sigo. Opsyonal ang coins at binibili sa loob ng app para sa virtual gifts at extras; may opsyonal ding VIP subscription. Dumadaan ang mga purchase sa App Store o Google Play.',
      ],
    ].map(([q, a]) => ({ q, a })),
    links: linksFor('/fil/filipinas-ligtas-na-chat-para-sa-kababaihan/'),
    linksTitle: 'Mga lungsod at gabay sa kaligtasan',
    updated: UPDATED,
  },

  {
    language: 'fil',
    topic: 'women-guide-chat',
    slug: 'ligtas-na-online-chat-para-sa-kababaihan',
    meta: {
      title: 'Ligtas na online chat para sa kababaihan — Gabay ng Sigo',
      description:
        'Praktikal na gabay sa ligtas na chat: pribadong usapan, privacy sa lokasyon, unang mensahe, block, report at ligtas na pagkikita. 18+.',
    },
    h1: 'Ligtas na online chat: ano ang totoong kontrolado mo.',
    intro:
      'Hindi isang setting lang ang kaligtasan online. Pinagsasama ito ng pagpili ng pribadong espasyo, pagprotekta sa lokasyon, pagkilala sa pressure at pag-alam kung paano umalis. Saklaw ng gabay na ito ang mga basic na iyon para sa kababaihang nagcha-chat sa Pilipinas. Para sa 18 pataas ang Sigo at hindi ito nangangako ng kaibigan o resulta; binibigyan ka nito ng lugar para makipag-usap ayon sa sarili mong hangganan.',
    sections: [
      {
        h: 'Pumili ng espasyong walang public stage',
        p: 'Mas mainam ang app kung saan pribado ang usapan at hindi performance ang profile. Walang public timeline at follower count ang Sigo. Lumalabas ang profile mo sa discovery ayon sa settings, at nananatili sa chat ang sinasabi mo sa halip na makita ng audience.',
      },
      {
        h: 'Ituring na pribadong datos ang lokasyon',
        p: 'Opsyonal ang location at approximate ang distance. Huwag ibahagi ang address, building, work schedule o pangalan ng opisina sa unang mensahe. Kapag nagpadala ka ng location sa chat, nakikita ito ng kausap mo, kaya magpadala lang kapag talagang gusto mo.',
      },
      {
        h: 'Ang maayos na unang usapan ay hindi ka minamadali',
        p: 'Ang taong gumagalang sa hangganan mo ay hindi magpipilit ng litrato, video call o pagkikita ngayon din. Puwede kang sumagot sa sarili mong bilis, huwag pansinin ang tawag at sabihing hindi pa tamang panahon. Hindi mo kailangang ipaliwanag ang bawat desisyon.',
      },
      {
        h: 'Kilalanin ang senyales ng pressure',
        p: 'Mag-ingat sa taong humihingi ng pera, bank details, dokumento o malaswang litrato; sa taong nagpaparamdam ng guilt kapag hindi ka sumasagot; at sa taong nananakot o naghihiwalay sa iyo sa iba. I-block, i-report at sabihin sa taong pinagkakatiwalaan mo. Kung may agarang panganib, tumawag sa lokal na emergency services.',
      },
      {
        h: 'Kung magpapasyal kang makipagkita',
        p: 'Pumili ng public place, dumating nang mag-isa gamit ang sariling transport at sabihin sa pinagkakatiwalaan mo kung saan ka pupunta. Hindi vine-verify ng Sigo ang identity o intensyon ng lahat. Para sa usapan ang app, hindi ito emergency service o background-check agency.',
      },
    ],
    faqs: [
      ...COMMON_FAQS,
      [
        'Ipinapakita ba ng Sigo ang eksaktong lokasyon ko?',
        'Hindi. Approximate distance lang ang ginagamit ng nearby discovery at hindi ipinapakita ang address o eksaktong coordinates. Nagbabahagi ka ng partikular na lokasyon kapag pinili mong ipadala ito sa chat.',
      ],
    ].map(([q, a]) => ({ q, a })),
    links: linksFor('/fil/ligtas-na-online-chat-para-sa-kababaihan/'),
    linksTitle: 'Magpatuloy sa pagbasa',
    updated: UPDATED,
  },

  cityPage({
    topic: 'women-ph-manila',
    slug: 'manila-ligtas-na-chat',
    city: 'Manila',
    areas: 'Ermita, Malate at Intramuros',
    title: 'Ligtas na chat para sa kababaihan sa Manila — Sigo',
    description:
      'Pribadong chat sa Manila, walang public feed at approximate distance lang. Ikaw ang magpapasya kung kailan mag-call o makikipagkita. 18+.',
    h1: 'Pag-chat sa Manila nang walang ingay.',
    intro:
      'Mabilis at abala ang Manila, at halos bawat oras may nagbabagong plano. Pinapanatiling pribado ng Sigo ang usapan: walang public feed na kailangang sundan, walang follower count at walang pressure na gawing call agad ang chat. Puwede kang makakilala ng adulto sa malapit at umalis sa usapan kapag gusto mo.',
    scene:
      'Mula Ermita hanggang Malate o Intramuros, madalas magsimula ang chat sa pagkain, trapiko o plano sa weekend. Hindi inilalathala ng Sigo ang mensahe mo sa public wall. Puwede mong tingnan muna ang profile, makita ang approximate distance at magpasya kung sulit ang isang hello. Kung hindi tugma ang usapan, tahimik kang lilipat.',
    privacy:
      'Hindi ipinapakita ang eksaktong lokasyon mo. Approximate distance lang ang ginagamit ng nearby discovery at opsyonal ang location. Kapag masyadong maaga ang tanong tungkol sa address, barangay o commute mo, puwede kang tumanggi, huminto sa pagsagot, mag-block o mag-report. Hindi ipinapaalam sa kabilang tao na ini-block mo siya.',
    first:
      'Subukan ang konkretong paksa: paboritong kainan, museum o plano pagkatapos ng trabaho. Iwasang ibahagi ang eksaktong address o araw-araw na ruta sa unang mensahe. Kung makikipagkita ka, pumili ng public place tulad ng mall o abalang cafe at sabihin sa kaibigan kung saan ka pupunta.',
    faq: [
      'Paano ako magcha-chat sa Manila nang hindi ibinibigay ang address ko?',
      'Iwanang off ang location o gamitin lang ang approximate nearby discovery. Huwag ipadala ang address, building o daily route sa chat. Ang location message ay nakikita ng kausap kapag pinili mong ipadala ito.',
    ],
  }),

  cityPage({
    topic: 'women-ph-quezon-city',
    slug: 'quezon-city-ligtas-na-chat',
    city: 'Quezon City',
    areas: 'Katipunan, Tomas Morato at Eastwood',
    title: 'Ligtas na chat para sa kababaihan sa Quezon City — Sigo',
    description:
      'Pribadong usapan sa Quezon City. Walang public timeline o follower race, approximate distance at block kapag hindi na komportable ang chat.',
    h1: 'Usapan sa Quezon City, ayon sa gusto mo.',
    intro:
      'Maraming kapehan, parke at mahabang commute sa Quezon City, at bagay ang Sigo sa mga tahimik na sandali sa pagitan. Pribado ang usapan, hindi nagpapaligsahan ang mga profile para sa followers at puwede mong pasyahan kung text lang ba o mag-call.',
    scene:
      'Sa paligid ng Katipunan, Tomas Morato o Eastwood, madalas magsimula ang unang mensahe sa kape, study plans o kainan. Sapat ang context na binibigay ng Sigo para makapagsulat ng totoong mensahe nang hindi inilalathala ang buhay mo. Walang public feed na kailangang alagaan, kaya sarili mong bilis ang usapan.',
    privacy:
      'Approximate distance ang ipinapakita, hindi ang address mo. Puwede mong iwang off ang location at gamitin pa rin ang chat. Kapag pinipilit ng kausap ang eksaktong lokasyon o schedule mo, puwede kang huminto sa pagsagot, mag-block o mag-report mula sa profile o usapan.',
    first:
      'Magandang paksa ang kapehan, parke o plano sa weekend. Huwag ibahagi ang unit number, dorm, opisina o class schedule sa unang usapan. Kung magkikita, pumili ng abalang public place at dumating nang mag-isa.',
    faq: [
      'Puwede ba akong gumamit ng Sigo nang hindi lumalabas sa discovery?',
      'Kontrolado mo sa profile settings kung lumalabas ka sa discovery. Kapag pinatay mo ang visibility, magagamit mo pa rin ang mga existing na usapan, pero hindi ka na makikita ng bago sa nearby.',
    ],
  }),

  cityPage({
    topic: 'women-ph-cebu',
    slug: 'cebu-ligtas-na-chat',
    city: 'Cebu',
    areas: 'Lahug, IT Park at Ayala',
    title: 'Ligtas na chat para sa kababaihan sa Cebu — Sigo',
    description:
      'Makipag-usap sa mga adulto sa Cebu sa pribadong chat, may approximate distance, walang public follower race at may block at report. 18+.',
    h1: 'Pag-chat sa Cebu sa komportableng bilis.',
    intro:
      'Pinagsasama ng Cebu ang trabaho, gabi sa tabing dagat at relaxed na pakikisalamuha. Pinapanatiling pribado ng Sigo ang usapan at binibigyan ka ng kontrol sa kung sino ang makakapag-message, gaano kalaking lokasyon ang ibabahagi at kailan okay ang isang tawag.',
    scene:
      'Sa Lahug, IT Park o paligid ng Ayala, madalas magsimula ang chat sa pagkain, weekend trip o pagtatapos ng workday. Walang public timeline ang Sigo kung saan kailangan mong mag-post para mapansin. Titingin ka ng malalapit na profile, magpapadala ng pribadong mensahe at magpapasya kung itutuloy.',
    privacy:
      'Hindi ipinapakita ang address at eksaktong coordinates mo. Ini-round ng nearby discovery ang distance at opsyonal ang location. Kapag masyadong maaga ang tanong tungkol sa tinitirhan o pinagtatrabahuhan mo, puwede kang tumanggi at mag-block nang walang paliwanag.',
    first:
      'Magtanong tungkol sa lokal na pagkain, dive spot o tahimik na cafe. Iwasang ipadala ang address o daily route sa unang usapan. Kung magkikita, pumili ng public place at sabihin sa pinagkakatiwalaan mo ang plano.',
    faq: [
      'Kailangan bang buksan ang location para makipag-chat sa Cebu?',
      'Hindi. Opsyonal ang location. Puwede kang mag-private message nang wala ito; less precise lang ang nearby discovery kapag patay ito.',
    ],
  }),

  cityPage({
    topic: 'women-ph-davao',
    slug: 'davao-ligtas-na-chat',
    city: 'Davao',
    areas: 'Poblacion, Lanang at Matina',
    title: 'Ligtas na chat para sa kababaihan sa Davao — Sigo',
    description:
      'Pribadong chat sa Davao, walang public feed at follower count. Approximate lang ang lokasyon at may block at report kapag kailangan.',
    h1: 'Usapan sa Davao, walang minamadali.',
    intro:
      'Relaxed ang Davao, at ginawa ang Sigo para sa usapang hindi kailangan ng audience. Walang public feed na pagpapakitaan, walang follower count na habulin at walang obligasyong lumipat agad mula chat papuntang call.',
    scene:
      'Mula Poblacion hanggang Lanang o Matina, madalas magsimula ang unang mensahe sa pagkain, parke o plano sa weekend. Ipinapakita ng Sigo ang malalapit na profile nang hindi ito ginagawang popularity contest. Puwede kang maglaan ng oras sa pagbasa ng profile bago mag-hello.',
    privacy:
      'Approximate distance lang ang ginagamit ng nearby discovery at hindi nito ibinubunyag ang eksaktong coordinates mo. Opsyonal ang location at puwede mong limitahan kung sino ang makakapag-message. Kapag naging uncomfortable ang usapan, pinipigilan ng block ang contact at napupunta sa moderation ang report.',
    first:
      'Subukan ang simpleng lokal na paksa: pagkain, nature spot o plano sa weekend. Huwag ibahagi ang address, gate code o work schedule sa unang mensahe. Kung makikipagkita, pumili ng public place at gamitin ang sariling transport.',
    faq: [
      'Ano ang nangyayari kapag nag-report ako sa Davao?',
      'Sinusuri ng moderation team ang report at maaaring tanggalin ang content o limitahan ang account kapag nilabag ang rules. Hindi police complaint ang report at hindi ito nangangako ng partikular na resulta.',
    ],
  }),

  cityPage({
    topic: 'women-ph-iloilo',
    slug: 'iloilo-ligtas-na-chat',
    city: 'Iloilo',
    areas: 'Jaro, Mandurriao at City Proper',
    title: 'Ligtas na chat para sa kababaihan sa Iloilo — Sigo',
    description:
      'Pribadong chat sa Iloilo. Walang public feed o follower race, approximate distance at malinaw na block at report controls. 18+.',
    h1: 'Mas kalmadong paraan ng pag-chat sa Iloilo.',
    intro:
      'May laid-back food scene ang Iloilo at ritmong hindi kailangang madaliin. Pinapanatiling pribado ng Sigo ang usapan, approximate distance lang ang ipinapakita sa halip na address mo at puwede kang umalis sa chat nang hindi ito nagiging pampublikong pangyayari.',
    scene:
      'Sa Jaro, Mandurriao o City Proper, madalas magsimula ang chat sa pagkain, pamilya o plano sa weekend. Hindi kailangang mag-post ng kahit ano para mapansin sa Sigo. Puwede mong basahin ang profile, magsimula ng pribadong mensahe at magpasya kung gaano karami ang ibabahagi mo.',
    privacy:
      'Hindi ipinapakita ang eksaktong lokasyon mo. Ini-round ng app ang distance at puwede mong patayin ang location. Puwede mo ring limitahan kung sino ang makakapag-message at i-block agad ang isang profile. Hindi na-notify ang kabilang tao kapag ini-block mo siya.',
    first:
      'Magtanong tungkol sa lokal na pagkain, cafe o tahimik na lugar na malalakaran. Iwasang isama ang address at daily routine sa unang mensahe. Kung magkikita, pumili ng public place at sabihin sa taong pinagkakatiwalaan mo.',
    faq: [
      'Libre ba ang Sigo sa Iloilo?',
      'Libre ang pag-download at pag-chat sa Sigo. Opsyonal ang coins para sa virtual gifts at extras, at may opsyonal na VIP subscription. Dumadaan ang purchase sa App Store o Google Play.',
    ],
  }),
];
