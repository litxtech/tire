// About / company pages: the single place where Sigo explains who is behind the
// product. Google's AI answers and knowledge panels are built from entity facts
// (brand names, legal publisher, registration, people, contact), so this module
// keeps those facts in one object per language and re-exports them for the
// structured-data builder, the footer link and the homepage teaser.
//
// Only three locales carry written copy (en, tr, es) — the same standard used by
// the application pages. Every other locale links to the English page instead of
// shipping a machine translation of a company profile.

// Verified against the UK public register (Companies House) on 2026-12-21 and
// against the live store listings. Never invent a value here; if it cannot be
// sourced, it does not belong on a company page.
export const COMPANY = {
  legalName: "LITXTECH LTD",
  number: "16745093",
  jurisdiction: { en: "England and Wales", tr: "İngiltere ve Galler", es: "Inglaterra y Gales" },
  incorporated: "2025-09-26",
  incorporatedLabel: {
    en: "26 September 2025",
    tr: "26 Eylül 2025",
    es: "26 de septiembre de 2025",
  },
  status: "Active",
  type: {
    en: "Private limited company",
    tr: "Özel limited şirket",
    es: "Sociedad limitada privada",
  },
  sic: ["58290", "62011", "62012", "62020"],
  // The company page deliberately says nothing about people: no name, no founder, no
  // director count. Identity is carried by the legal entity and the Companies House record.
  email: "support@litxtech.com",
  postal: ["71-75 Shelton Street", "Covent Garden", "London WC2H 9JQ", "United Kingdom"],
  site: "sigochat.com",
  appPackage: "com.sigo.litxtech",
  appleId: "6845802520",
  iosMinimum: "iOS 16.4",
};

// Alternate names the same product is searched under. Kept in sync with the
// Organization schema so the entity and the page agree.
export const BRAND_NAMES = ["Sigo", "Sigo Chat", "Sigochat", "sigochat.com", "Sigo Video Call"];

export const ABOUT_LANGUAGES = ["en", "tr", "es"];

export const ABOUT_SLUGS = {
  en: "about",
  tr: "hakkimizda",
  es: "sobre-sigo",
};

// Footer link label for every locale on the site.
export const ABOUT_LABELS = {
  en: "About Sigo",
  tr: "Hakkımızda",
  es: "Sobre Sigo",
  ar: "عن سيغو",
  fil: "Tungkol sa Sigo",
  pt: "Sobre o Sigo",
  fr: "À propos de Sigo",
  de: "Über Sigo",
  ru: "О Sigo",
  hi: "Sigo के बारे में",
  id: "Tentang Sigo",
  th: "เกี่ยวกับ Sigo",
  ja: "Sigoについて",
  ko: "Sigo 소개",
  zh: "关于 Sigo",
  ms: "Tentang Sigo",
  fa: "درباره سیگو",
};

export const ABOUT_UPDATED = "2026-12-21";

// The same date written the way each of the three locales reads it, so the
// "Updated" line on the company page never shows a raw ISO stamp.
export const ABOUT_UPDATED_LABEL = {
  en: "21 December 2026",
  tr: "21 Aralık 2026",
  es: "21 de diciembre de 2026",
};

const EN = {
  meta: {
    title: "About Sigo — Sigo Chat, Built by LITXTECH LTD",
    description:
      "Sigo is a private chat and optional video-call app for adults 18+, built and operated by LITXTECH LTD (UK company 16745093). Who we are, what Sigo does and how to reach us.",
  },
  h1: "About Sigo",
  lead:
    "Sigo — also written Sigo Chat, and found online as sigochat.com — is an adult social app built around private conversation. You discover real people nearby or abroad, message them, and move to a video or voice call only when both sides want to. Sigo is designed, published and operated by LITXTECH LTD, an independent software company registered in England and Wales. This page is the plain answer to who we are, what the app does, how it is run, and how to reach a human being.",
  quickFacts: [
    "Adults only — 18 and over",
    "Built and run by LITXTECH LTD",
    "UK company number 16745093",
    "iOS, Android and web",
    "17 interface languages",
    "support@litxtech.com",
  ],
  summary: {
    title: "At a glance",
    items: [
      "Sigo is a chat-first social app: discovery is a list of real profiles, and the conversation is the product.",
      "There is no public follower wall to perform for. Posts go to Discover, and chats stay between the two people in them.",
      "Downloading Sigo, creating a profile and messaging are free; coin packs and a VIP subscription are optional.",
      "Video and voice calls are one-to-one, started from a profile or a chat, and may only be recorded when both participants explicitly agree.",
      "The publisher is LITXTECH LTD, registered in England and Wales under company number 16745093.",
      "Everyone on Sigo must be 18 or older, and every profile, chat and post has block and report controls.",
    ],
  },
  sections: [
    {
      id: "product",
      h: "What Sigo is",
      p: [
        "Sigo is a communication-first social app for adults. You build a profile with photos and interests, browse Discover to find people near you or in another country, and start a private conversation. Calls are one-to-one and optional: many people on Sigo never make one. Where other apps put an endless swipe in front of the chat, Sigo puts the chat first and shows honestly who is actually online.",
        "The same account works on iPhone, Android and in a browser at sigochat.com/app, so a conversation started on a phone can continue on a laptop. Messages can be translated inside the thread, which lets two people who do not share a language still talk. Sigo is free to join; optional coin packs and an optional VIP subscription pay for the infrastructure.",
      ],
    },
    {
      id: "names",
      h: "Sigo, Sigo Chat, Sigochat: the names all mean one product",
      p: [
        "Different places refer to the product slightly differently, and that has caused real confusion. They all point at the same app. Sigo is the product and app name. Sigo Chat is the full brand used on this website. sigochat.com is the official website and the web app. Sigo Video Call is the listing name on Apple’s App Store. com.sigo.litxtech is the package name on Google Play. LITXTECH and LITXTECH LTD are the company that publishes Sigo, which is why support, billing and privacy mail arrives from a litxtech.com address rather than a sigochat.com one.",
        "If you are checking whether an app, a page or an email really belongs to us: this website, the two store listings named above and messages sent to or from support@litxtech.com are the official Sigo channels. Sigo will never ask for your password, your card details or your identity documents by email or direct message.",
      ],
    },
    {
      id: "company",
      h: "The company behind Sigo",
      p: [
        "Sigo is published by LITXTECH LTD, a private limited company registered in England and Wales with company number 16745093 and incorporated on 26 September 2025. Its registered activities are software publishing and interactive entertainment software development (SIC codes 58290, 62011, 62012 and 62020). It is an independent company with no parent group, and the same company runs support and moderation for the app.",
        "LITXTECH is a small, independent team. There is no parent group and no outside investor steering the product, which means the same people who write the code answer support tickets, review reports, decide appeals and release creator payouts. Legal notices, data requests and press enquiries can be sent by email to support@litxtech.com, or by post to 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, United Kingdom.",
      ],
    },
    {
      id: "story",
      h: "Why Sigo exists",
      p: [
        "Most social and dating apps optimise for endless swiping and public engagement, then charge you for the ability to actually talk to somebody. Sigo was built the other way round. Conversation is the product: discovery is a readable list, messaging is free, and video is an option rather than a ticket you have to buy before you can say hello.",
        "The second reason is language. The team works across Türkiye and Europe and wanted a place where somebody in Trabzon, Manila, Cairo or Bogotá can have a real conversation without both sides already speaking the same language. That is why translation is built into the chat, why the interface ships in 17 languages, and why this site has pages for the countries and cities people actually search from.",
      ],
    },
    {
      id: "features",
      h: "What you can do on Sigo",
      listTitle: "Inside the app",
      list: [
        "Build a profile with photos, a bio, interests and collectible animated avatar frames",
        "Browse Discover by distance, country, city, language, age and VIP status, in a list or a grid",
        "Send private text, photo and video messages, with translation inside the conversation",
        "Start a one-to-one video or voice call from any profile or chat, at the rate shown on that profile",
        "Send virtual gifts on a post or during a call",
        "Rate posts from one to five stars and follow the weekly SIGO STAR ranking",
        "Complete daily tasks to earn coins without spending money",
        "Follow the weekly Top Wealth and Top Gift Senders leaderboards",
        "Verify your identity for a verified badge and for creator withdrawals",
        "Block, report and mute anyone, adjust who can find you, and delete your account at any time",
      ],
    },
    {
      id: "money",
      h: "How Sigo is funded — and how some people earn on it",
      p: [
        "Running live video infrastructure costs money, so Sigo sells two optional things: coins and a VIP subscription. Coins are prepaid virtual credit used for calls, gifts and features; they have no cash value, cannot be transferred and cannot be cashed out. VIP is a monthly or yearly subscription that adds a badge, exclusive frames and profile themes, advanced filters, controlled visibility and priority support. The refund rules — including the 24-hour window for coins you have not spent — are written out in full on the cancellation and refund policy page.",
        "Verified creators can also earn on Sigo. Hosts set a per-minute rate, receive coins for live calls, and withdraw through the creator and agency programmes. Applications for the creator, agency and acquisition-agency programmes are submitted on this website and reviewed by a person, not an automated filter.",
      ],
    },
    {
      id: "safety",
      h: "Safety, moderation and the 18+ rule",
      p: [
        "Sigo is for adults. The birth date at sign-up is limited to people who are at least 18 years old, the app carries an 18+ rating, and the community rules prohibit nudity and sexually explicit material in public posts, harassment, hate speech, violence, non-consensual content, impersonation and illegal activity. Every profile, chat and post carries block and report controls, reports are read by the team rather than closed by a bot, and confirmed violations lead to a warning, a restriction, a suspension or permanent removal.",
        "Calls happen live and stay private: nothing is recorded unless both people in the call explicitly agree. Your precise location is never shown to other people; discovery works on approximate distance. You decide who can find you and who can contact you, and you can export or delete your personal data — the process, the timeline and the legal basis are described in the privacy policy and on the account deletion page.",
      ],
    },
    {
      id: "availability",
      h: "Where Sigo is available",
      p: [
        "Sigo is on the App Store for iPhone (iOS 16.4 or later), on Google Play for Android, and in any modern browser at sigochat.com/app. One account, the same conversations everywhere. The interface is available in 17 languages: English, Turkish, Spanish, Arabic, Filipino, Portuguese, French, German, Russian, Hindi, Indonesian, Thai, Japanese, Korean, Simplified Chinese, Malay and Persian.",
        "People use Sigo across Europe, Türkiye, Latin America, North Africa, the Middle East and Southeast Asia. The country and city pages on this website describe how the app is used in each place, including local safety rules and the language most people there chat in.",
      ],
    },
    {
      id: "unaffiliated",
      h: "Sigo is not affiliated with similarly named apps",
      p: [
        "Sigo is regularly confused with products that sound similar — SUGO, BIGO LIVE, Tigo, Azar, OmeTV, Litmatch and others. None of them are related to Sigo or to LITXTECH LTD. The comparison pages published on this website are written from publicly available information, use those names only to describe what Sigo is and is not, and are not endorsements. Sigo claims no affiliation with, sponsorship by or connection to any company mentioned there.",
      ],
    },
  ],
  facts: {
    title: "Company and product facts",
    rows: [
      ["Product", "Sigo (also Sigo Chat)"],
      ["Official website", "sigochat.com"],
      ["Web app", "sigochat.com/app"],
      ["Publisher and operator", "LITXTECH LTD"],
      ["Company number", "16745093"],
      ["Registered in", "England and Wales"],
      ["Incorporated", "26 September 2025"],
      ["Status and type", "Active — private limited company"],
      ["Industry (SIC)", "58290 Software publishing · 62011 Interactive entertainment software development"],
      ["Operations", "Independent company; support and moderation in-house"],
      ["Platforms", "iPhone (iOS 16.4+), Android, web"],
      ["App Store listing", "Sigo Video Call · id6845802520"],
      ["Google Play listing", "com.sigo.litxtech"],
      ["Age rating", "18+ — adults only"],
      ["Interface languages", "17"],
      ["Support email", "support@litxtech.com"],
      ["Postal address", "71-75 Shelton Street, Covent Garden, London WC2H 9JQ, United Kingdom"],
    ],
  },
  faqs: [
    {
      q: "Who owns and operates Sigo?",
      a: "Sigo is owned and operated by LITXTECH LTD, a private limited company registered in England and Wales, company number 16745093, incorporated on 26 September 2025. The company itself runs the product, the support desk and the moderation team. The official website is sigochat.com.",
    },
    {
      q: "Is Sigo free to use?",
      a: "Yes. Downloading the app, creating a profile and sending messages are free. Coins and the VIP subscription are optional purchases used for calls, gifts and extra features, and you can also earn coins through daily tasks without spending any money.",
    },
    {
      q: "Is Sigo a dating app?",
      a: "Sigo is an 18+ social app first. People use it to meet new people, make friends and talk across languages, and flirting happens on it too, but the product is built around conversation rather than matching, and video calling is optional rather than required.",
    },
    {
      q: "Is Sigo the same as SUGO, BIGO LIVE, Tigo or Azar?",
      a: "No. Those are unrelated products from unrelated companies with similar-sounding names. Sigo is published by LITXTECH LTD at sigochat.com and is not affiliated with, endorsed by, licensed by or connected to any of them.",
    },
    {
      q: "How do I delete my Sigo account?",
      a: "Open the app and use Profile, then Settings, then Delete account. You can also write to support@litxtech.com from the email address on your account. Deletion removes your profile and your content on the schedule described on the account deletion page and in the privacy policy.",
    },
    {
      q: "Where is the Sigo team based?",
      a: "The company is registered in London, United Kingdom, and the team works across Türkiye and Europe. The product itself is used worldwide and the interface ships in 17 languages.",
    },
  ],
  contact: {
    title: "Contact, press and legal notices",
    body:
      "Support, safety reports, privacy requests and billing questions all reach the same team: write to support@litxtech.com or use the contact page on this site. Include your Sigo username for account issues, and a receipt or order number for a purchase. For legal notices — including takedown and infringement claims — use the postal address above and put “Legal notice” in the subject line.",
  },
  related: {
    title: "Get to know Sigo",
    items: [
      { title: "Download Sigo", body: "Free for iPhone, Android and the web. One account, the same chats everywhere." },
      { title: "Features", body: "Discovery, private messaging, translation, calls, gifts, frames and VIP." },
      { title: "Safety rules", body: "Who can use Sigo, what is not allowed, and how reports are handled." },
      { title: "Partner programmes", body: "Creator, agency and acquisition-agency applications, reviewed by a person." },
    ],
  },
};

const TR = {
  meta: {
    title: "Sigo Hakkımızda — Sigo Chat ve LITXTECH LTD",
    description:
      "Sigo, 18+ yetişkinlere özel mesajlaşma ve isteğe bağlı görüntülü arama uygulamasıdır. İngiltere merkezli LITXTECH LTD (no 16745093) tarafından geliştirilir; kim olduğumuz ve iletişim.",
  },
  h1: "Sigo Hakkında",
  lead:
    "Sigo — Sigo Chat olarak da yazılır ve internette sigochat.com adresinde bulunur — özel sohbetin merkezde olduğu, yetişkinlere (18+) yönelik bir sosyal uygulamadır. Yakınındaki ya da başka bir ülkedeki gerçek insanları keşfedersin, onlara özel mesajla yazarsın ve görüntülü ya da sesli aramaya yalnızca iki taraf da istediğinde geçersin. Sigo, İngiltere ve Galler’de kayıtlı bağımsız bir yazılım şirketi olan LITXTECH LTD tarafından tasarlanır, yayınlanır ve işletilir. Bu sayfa; kim olduğumuzun, uygulamanın ne yaptığının, nasıl yönetildiğinin ve bize nasıl ulaşılabildiğinin dolaysız cevabıdır.",
  quickFacts: [
    "Yalnızca yetişkinler — 18 yaş ve üzeri",
    "LITXTECH LTD geliştirir ve işletir",
    "İngiltere şirket numarası 16745093",
    "iOS, Android ve web",
    "17 arayüz dili",
    "support@litxtech.com",
  ],
  summary: {
    title: "Kısa özet",
    items: [
      "Sigo önce sohbet olan bir uygulamadır: keşif gerçek profillerden oluşan bir listedir, ürünün kendisi ise sohbettir.",
      "Peşinden koşulacak kamuya açık bir duvar ya da takipçi yarışı yoktur. Paylaşımlar Keşfet’e gider, sohbetler iki kişi arasında kalır.",
      "Uygulamayı indirmek, profil oluşturmak ve mesajlaşmak ücretsizdir; coin paketleri ve VIP abonelik isteğe bağlıdır.",
      "Görüntülü ve sesli aramalar bire birdir, profilden ya da sohbette başlatılır; yalnızca iki taraf da açıkça onay verirse kaydedilebilir.",
      "Yayıncı şirket, İngiltere ve Galler’de 16745093 numarasıyla kayıtlı LITXTECH LTD’dir.",
      "Sigo’da herkes 18 yaş ve üzeri olmak zorundadır; her profil, sohbet ve gönderde engelleme ve şikâyet kontrolü vardır.",
    ],
  },
  sections: [
    {
      id: "product",
      h: "Sigo nedir",
      p: [
        "Sigo, yetişkinlere yönelik, iletişimi merkeze alan bir sosyal uygulamadır. Fotoğraflarından ve ilgilerinden oluşan bir profil oluşturursun, Keşfet’te yakınındaki ya da başka ülkedeki insanlara göz atarsın ve özel bir sohbet başlatırsın. Aramalar bire birdir ve zorunlu değildir: Sigo’daki birçok kişi hiç arama yapmaz. Diğer uygulamalar sohbetin önüne sonsuz bir kaydırma koyarken, Sigo sohbeti öne alır ve keşif ekranında gerçekten kimin çevrimiçi olduğunu şeffaf biçimde gösterir.",
        "Aynı hesap iPhone’da, Android’de ve tarayıcıda sigochat.com/app adresinde çalışır; telefonda başlayan sohbet bilgisayarda devam eder. Mesajlar sohbet içinde çevrilebildiği için, ortak bir dili olmayan iki kişi bile konuşabilir. Sigo’ya katılmak ücretsizdir; altyapının maliyetini isteğe bağlı coin paketleri ve isteğe bağlı VIP abonelik karşılar.",
      ],
    },
    {
      id: "names",
      h: "Sigo, Sigo Chat, Sigochat: hepsi aynı ürünü anlatır",
      p: [
        "Farklı yerlerde ürüne biraz farklı isimler verildiği için karışıklık oluyor; oysa hepsi aynı uygulamayı gösterir. Sigo ürünün ve uygulamanın adıdır. Sigo Chat bu web sitesinde kullanılan tam marka adidir. sigochat.com resmî web sitesi ve web uygulamasıdır. Apple App Store’daki listeleme adı Sigo Video Call’dur. Google Play’deki paket adı com.sigo.litxtech’tir. LITXTECH ve LITXTECH LTD ise Sigo’yu yayınlayan şirkettir; destek, fatura ve gizlilik e-postalarının sigochat.com yerine litxtech.com adresinden gelmesinin sebebi budur.",
        "Bir uygulamanın, sayfanın ya da e-postanın gerçekten bize ait olup olmadığını kontrol ediyorsan: bu web sitesi, yukarıda adı geçen iki mağaza listelemesi ve support@litxtech.com adresine giden ya da bu adresten gelen mesajlar Sigo’nun resmî kanallarıdır. Sigo; şifreni, kart bilgilerini ya da kimlik belgelerini e-posta veya doğrudan mesaj yoluyla asla istemez.",
      ],
    },
    {
      id: "company",
      h: "Sigo’nun arkasındaki şirket",
      p: [
        "Sigo’nun yayıncısı, İngiltere ve Galler’de 16745093 şirket numarasıyla kayıtlı, 26 Eylül 2025’te kurulmuş özel limited şirket LITXTECH LTD’dir. Kayıtlı faaliyet alanları yazılım yayıncılığı ve etkileşimli eğlence yazılımı geliştirmedir (SIC kodları 58290, 62011, 62012 ve 62020). Şirket bağımsızdır, bir grup ya da ortaklığa bağlı değildir; destek ve moderasyonu doğrudan kendi ekibi yürütür.",
        "LITXTECH küçük ve bağımsız bir ekiptir. Ürünü yönlendiren bir ana şirket ya da dış yatırımcı yoktur; kodu yazan kişiler aynı zamanda destek taleplerini yanıtlar, şikâyetleri inceler, itirazları karara bağlar ve yaratıcı ödemelerini onaylar. Hukuki bildirimler, veri talepleri ve basın başvuruları için support@litxtech.com adresine e-posta gönderebilir ya da 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, Birleşik Krallık adresini kullanabilirsin.",
      ],
    },
    {
      id: "story",
      h: "Sigo neden var",
      p: [
        "Çoğu sosyal ve flört uygulaması sonsuz kaydırma ve kamuya açık etkileşim üzerine optimize edilir, sonra biriyle gerçekten konuşabilmen için ücret ister. Sigo tersine kuruldu: ürünün kendisi sohbettir. Keşfet okunabilir bir listedir, mesajlaşma ücretsizdir, görüntülü arama ise merhaba demek için önceden satın alınması gereken bir bilet değil, bir seçenektir.",
        "İkinci sebep dil. Ekip Türkiye ve Avrupa arasında çalışıyor; Trabzon, Manila, Kahire ya da Bogotá’daki birinin, iki taraf aynı dili konuşmadan gerçek bir sohbet edebileceği bir yer istedi. Sohbet içi çeviri bu yüzden uygulamanın içinde, 17 arayüz dili bu yüzden var ve insanların gerçekten aradığı ülke ve şehirler için sayfalar bu yüzden açıldı.",
      ],
    },
    {
      id: "features",
      h: "Sigo’da neler yapabilirsin",
      listTitle: "Uygulamanın içinde",
      list: [
        "Fotoğraflar, biyografi, ilgiler ve toplanabilir hareketli avatar çerçeveleriyle profil oluştur",
        "Keşfet’te mesafe, ülke, şehir, dil, yaş ve VIP durumuna göre listeye ya da ızgaraya göz at",
        "Sohbet içi çeviriyle özel metin, fotoğraf ve video mesajları gönder",
        "Her profilden ya da sohbette, o profilin gösterdiği ücret üzerinden bire bir görüntülü veya sesli arama başlat",
        "Bir gönderiye ya da arama sırasında sanal hediye gönder",
        "Gönderileri bire beş yıldız arasında puanla ve haftalık SIGO STAR sıralamasını takip et",
        "Günlük görevleri tamamlayarak para harcamadan coin kazan",
        "Haftalık En Çok Kazanan ve En Çok Hediye Gönderen sıralamalarını takip et",
        "Onaylı rozet ve yaratıcı çekimleri için kimlik doğrulaması yap",
        "İstediğini engelle, şikâyet et ya da sessize al; kimin seni bulabileceğini ayarla ve hesabını istediğin zaman sil",
      ],
    },
    {
      id: "money",
      h: "Sigo nasıl finanse edilir — ve bazı kullanıcılar nasıl kazanır",
      p: [
        "Canlı görüntü altyapısı bir maliyettir; bu yüzden Sigo isteğe bağlı olarak iki şey satar: coin ve VIP abonelik. Coin’ler arama, hediye ve özellikler için kullanılan ön ödemeli sanal kredidir; nakit değeri yoktur, başkasına devredilemez ve nakde çevrilemez. VIP, aylık ya da yıllık ödenen isteğe bağlı bir aboneliktir; rozet, özel çerçeve ve profil temaları, gelişmiş filtreler, kontrollü görünürlük ve öncelikli destek ekler. Harcanmamış coin’ler için 24 saatlik sınır da dahil olmak üzere iade kuralları, iptal ve iade politikası sayfasında eksiksiz yazılıdır.",
        "Onaylı yaratıcılar Sigo’da kazanabilir de. Sunucular dakika başına bir ücret belirler, canlı aramalar için coin alır ve yaratıcı ile ajans programları üzerinden çeker. Yaratıcı, ajans ve satın alma ajansı programı başvuruları bu web sitesinden yapılır ve otomatik bir filtre tarafından değil, bir insan tarafından değerlendirilir.",
      ],
    },
    {
      id: "safety",
      h: "Güvenlik, moderasyon ve 18+ kuralı",
      p: [
        "Sigo yetişkinler içindir. Kayıt sırasında doğum tarihi en az 18 yaşını doldurmuş olacak şekilde sınırlandırılır, uygulama 18+ yaş derecelendirmesine sahiptir ve topluluk kuralları kamuya açık gönderilerde çıplaklık ile cinsel içerik, taciz, nefret söylemi, şiddet, rıza dışı içerik, taklit ve yasa dışı faaliyetleri yasaklar. Her profil, sohbet ve gönderde engelle ve şikâyet kontrolü vardır; bildirimler bot tarafından kapatılmaz, ekip tarafından okunur; doğrulanan ihlaller uyarı, kısıtlama, askıya alma ya da kalıcı kaldırma ile sonuçlanır.",
        "Aramalar canlı yapılır ve gizli kalır: iki taraf da açıkça kabul etmedikçe hiçbir arama kaydedilmez. Konumun diğer kullanıcılara asla tam olarak gösterilmez; keşif yaklaşık mesafe üzerinden çalışır. Seni kimin bulabileceğine ve kimin yazabileceğine sen karar verirsin; kişisel verilerini dışa aktarabilir ya da silebilirsin. Bu sürecin usulü, süresi ve yasal dayanağı gizlilik politikasında ve hesap silme sayfasında anlatılır.",
      ],
    },
    {
      id: "availability",
      h: "Sigo nerede kullanılabilir",
      p: [
        "Sigo, App Store’da iPhone için (iOS 16.4 ve üzeri), Google Play’de Android için ve modern tarayıcıların tamamında sigochat.com/app adresinde kullanılabilir. Tek hesap, her yerde aynı sohbetler. Arayüz 17 dilde mevcuttur: İngilizce, Türkçe, İspanyolca, Arapça, Filipinoce, Portekizce, Fransızca, Almanca, Rusça, Hintçe, Endonezce, Tayca, Japonca, Korece, Basitleştirilmiş Çince, Malayca ve Farsça.",
        "Sigo Avrupa, Türkiye, Latin Amerika, Kuzey Afrika, Orta Doğu ve Güneydoğu Asya’nın tamamında kullanılıyor. Bu sitedeki ülke ve şehir sayfaları, uygulamanın her yerde nasıl kullanıldığını, yerel güvenlik kurallarını ve çoğunluğun hangi dilde sohbet ettiğini anlatır.",
      ],
    },
    {
      id: "unaffiliated",
      h: "Sigo, benzer isimli uygulamalarla bağlantılı değildir",
      p: [
        "Sigo, kulağa benzer gelen ürünlerle — SUGO, BIGO LIVE, Tigo, Azar, OmeTV, Litmatch ve diğerleri — sıkça karıştırılıyor. Bu ürünlerin hiçbiri Sigo ile ya da LITXTECH LTD ile bağlantılı değildir. Bu sitede yayımlanan karşılaştırma sayfaları kamuya açık bilgilerden yazılır, bu isimleri yalnızca Sigo’nun ne olduğunu ve ne olmadığını anlatmak için kullanır ve hiçbir şekilde öneri ya da iş birliği anlamına gelmez. Sigo, adları geçen şirketlerle herhangi bir bağ, sponsorluk ya da ilişki iddia etmez.",
      ],
    },
  ],
  facts: {
    title: "Şirket ve ürün bilgileri",
    rows: [
      ["Ürün", "Sigo (Sigo Chat)"],
      ["Resmî web sitesi", "sigochat.com"],
      ["Web uygulaması", "sigochat.com/app"],
      ["Yayıncı ve işletmeci", "LITXTECH LTD"],
      ["Şirket numarası", "16745093"],
      ["Kayıtlı olduğu ülke", "İngiltere ve Galler"],
      ["Kuruluş tarihi", "26 Eylül 2025"],
      ["Durumu ve türü", "Aktif — özel limited şirket"],
      ["Sektör (SIC)", "58290 Yazılım yayıncılığı · 62011 Etkileşimli eğlence yazılımı geliştirme"],
      ["İşleyiş", "Bağımsız şirket; destek ve moderasyon kendi ekibinde"],
      ["Platformlar", "iPhone (iOS 16.4+), Android, web"],
      ["App Store listelemesi", "Sigo Video Call · id6845802520"],
      ["Google Play listelemesi", "com.sigo.litxtech"],
      ["Yaş derecelendirmesi", "18+ — yalnızca yetişkinler"],
      ["Arayüz dilleri", "17"],
      ["Destek e-postası", "support@litxtech.com"],
      ["Posta adresi", "71-75 Shelton Street, Covent Garden, London WC2H 9JQ, Birleşik Krallık"],
    ],
  },
  faqs: [
    {
      q: "Sigo’nun sahibi ve işletmecisi kim?",
      a: "Sigo, İngiltere ve Galler’de 16745093 şirket numarasıyla kayıtlı, 26 Eylül 2025’te kurulmuş özel limited şirket LITXTECH LTD’ye aittir ve bu şirket tarafından işletilir. Ürünü, destek masasını ve moderasyon ekibini doğrudan bu şirket yönetir. Resmî web sitesi sigochat.com’dur.",
    },
    {
      q: "Sigo ücretsiz mi?",
      a: "Evet. Uygulamayı indirmek, profil oluşturmak ve mesajlaşmak ücretsizdir. Coin’ler ve VIP abonelik; aramalar, hediyeler ve ek özellikler için kullanılan isteğe bağlı alımlardır. Hiç para harcamadan, günlük görevleri tamamlayarak da coin kazanabilirsin.",
    },
    {
      q: "Sigo bir flört uygulaması mı?",
      a: "Sigo öncelikle 18+ bir sosyal uygulamadır. Yeni insanlarla tanışmak, arkadaş edinmek ve diller arası sohbet etmek için kullanılır; flört de vardır ama ürün eşleştirmeye değil sohbete göre kuruludur ve görüntülü arama zorunlu değil, opsiyoneldir.",
    },
    {
      q: "Sigo, SUGO, BIGO LIVE, Tigo ya da Azar ile aynı mı?",
      a: "Hayır. Benzer isimli, alakasız şirketlerin alakasız ürünleridir. Sigo, LITXTECH LTD tarafından sigochat.com adresinde yayınlanır; adları geçen şirketlerin hiçbiriyle bağlantısı, onaylanmış iş birliği ya da lisans ilişkisi yoktur.",
    },
    {
      q: "Sigo hesabımı nasıl silerim?",
      a: "Uygulamada Profil, ardından Ayarlar ve Hesabı Sil yolunu izleyebilirsin. Hesabında kayıtlı e-posta adresinden support@litxtech.com adresine de yazabilirsin. Silme işlemi, hesap silme sayfasında ve gizlilik politikasında anlatılan takvime göre profilini ve içeriklerini kaldırır.",
    },
    {
      q: "Sigo ekibi nerede?",
      a: "Şirket Birleşik Krallık’ın Londra şehrinde kayıtlıdır; ekip Türkiye ve Avrupa genelinde çalışır. Ürün dünya genelinde kullanılır ve arayüz 17 dilde yayınlanır.",
    },
  ],
  contact: {
    title: "İletişim, basın ve hukuki bildirimler",
    body:
      "Destek, güvenlik ihbarları, gizlilik talepleri ve fatura soruları aynı ekibe ulaşır: support@litxtech.com adresine yaz ya da bu sitedeki iletişim formunu kullan. Hesap sorunlarında Sigo kullanıcı adını, alımlarda makbuz ya da sipariş numarasını ekle. Hukuki bildirimler — kaldırma talepleri ve ihlal iddiaları dahil — için yukarıdaki posta adresini kullan ve konu satırına “Hukuki bildirim” yaz.",
  },
  related: {
    title: "Sigo’yu daha yakından tanı",
    items: [
      { title: "Sigo’yu indir", body: "iPhone, Android ve web için ücretsiz. Tek hesap, her yerde aynı sohbetler." },
      { title: "Özellikler", body: "Keşfet, özel mesajlaşma, çeviri, aramalar, hediyeler, çerçeveler ve VIP." },
      { title: "Güvenlik kuralları", body: "Sigo’yu kim kullanabilir, neler yasak, bildirimler nasıl değerlendirilir." },
      { title: "Partner programları", body: "Yaratıcı, ajans ve satın alma ajansı başvuruları; bir insan tarafından incelenir." },
    ],
  },
};

const ES = {
  meta: {
    title: "Sobre Sigo — Sigo Chat, creado por LITXTECH LTD",
    description:
      "Sigo es una app de chat privado y videollamada opcional para mayores de 18, desarrollada y operada por LITXTECH LTD (empresa británica 16745093). Quiénes somos y cómo contactarnos.",
  },
  h1: "Sobre Sigo",
  lead:
    "Sigo —también escrito Sigo Chat y disponible en sigochat.com— es una red social para adultos construida alrededor de la conversación privada: descubres personas reales cerca de ti o en otro país, les escribes por chat y solo pasas a una videollamada o llamada de voz cuando los dos quieren. Sigo la diseña, publica y opera LITXTECH LTD, una empresa de software independiente registrada en Inglaterra y Gales. Esta página responde sin rodeos a quiénes somos, qué hace la app, cómo se gestiona y cómo hablar con una persona.",
  quickFacts: [
    "Solo adultos — 18 años o más",
    "Desarrollado por LITXTECH LTD",
    "Número de empresa UK 16745093",
    "iOS, Android y web",
    "17 idiomas de interfaz",
    "support@litxtech.com",
  ],
  summary: {
    title: "Resumen rápido",
    items: [
      "Sigo es una app donde el chat manda: el descubrimiento es una lista de perfiles reales y la conversación es el producto.",
      "No hay un muro público ni un concurso de seguidores. Las publicaciones van a Discover y los chats se quedan entre dos personas.",
      "Descargar Sigo, crear un perfil y escribir mensajes es gratis; los paquetes de monedas y la suscripción VIP son opcionales.",
      "Las llamadas son de uno a uno, se inician desde un perfil o un chat y solo pueden grabarse si ambos participantes lo aprueban de forma explícita.",
      "El editor es LITXTECH LTD, registrada en Inglaterra y Gales con el número de empresa 16745093.",
      "Todo el mundo en Sigo debe tener 18 años o más, y cada perfil, chat y publicación tiene controles de bloqueo y reporte.",
    ],
  },
  sections: [
    {
      id: "product",
      h: "Qué es Sigo",
      p: [
        "Sigo es una red social para adultos que pone la comunicación primero. Creas un perfil con fotos e intereses, exploras Discover para encontrar gente cerca de ti o en otro país e inicias una conversación privada. Las llamadas son de uno a uno y opcionales: buena parte de la comunidad nunca llega a hacer una. Mientras otras apps ponen un deslizamiento infinito delante del chat, Sigo pone el chat delante y muestra con honestidad quién está realmente conectado.",
        "La misma cuenta funciona en iPhone, Android y en el navegador a través de sigochat.com/app, así que una conversación empezada en el móvil continúa en el ordenador. Los mensajes se pueden traducir dentro del chat, de modo que dos personas sin idioma común siguen pudiendo hablar. Usar Sigo es gratis; la infraestructura la sostienen los paquetes de monedas opcionales y una suscripción VIP también opcional.",
      ],
    },
    {
      id: "names",
      h: "Sigo, Sigo Chat, Sigochat: tres nombres, un mismo producto",
      p: [
        "En cada sitio se menciona el producto de una forma ligeramente distinta y eso genera confusión, aunque todos los nombres apuntan a la misma app. Sigo es el nombre del producto y de la aplicación. Sigo Chat es la marca completa que usamos en este sitio web. sigochat.com es la web oficial y la aplicación web. Sigo Video Call es el nombre con el que aparece en App Store de Apple. com.sigo.litxtech es el identificador de paquete en Google Play. LITXTECH y LITXTECH LTD son la empresa que publica Sigo, y por eso los correos de soporte, facturación y privacidad llegan desde una dirección litxtech.com y no desde sigochat.com.",
        "Si compruebas una app, una página o un correo para saber si es realmente nuestro: este sitio web, los dos listados de tiendas mencionados arriba y los mensajes que van o vienen de support@litxtech.com son los canales oficiales de Sigo. Sigo nunca te pedirá tu contraseña, los datos de tu tarjeta ni tus documentos de identidad por correo o mensaje directo.",
      ],
    },
    {
      id: "company",
      h: "La empresa detrás de Sigo",
      p: [
        "Sigo lo publica LITXTECH LTD, una sociedad limitada privada registrada en Inglaterra y Gales con el número de empresa 16745093, constituida el 26 de septiembre de 2025. Sus actividades registradas son la edición de software y el desarrollo de software interactivo de ocio (códigos SIC 58290, 62011, 62012 y 62020). Es una empresa independiente, sin grupo matriz; el soporte y la moderación los gestiona su propio equipo.",
        "LITXTECH es un equipo pequeño e independiente. No hay una matriz ni un inversor externo decidiendo el rumbo del producto, así que las mismas personas que escriben el código responden los tickets de soporte, revisan los reportes, resuelven las apelaciones y aprueban los pagos a creadores. Los avisos legales, las solicitudes de datos y las consultas de prensa pueden enviarse a support@litxtech.com o por correo postal a 71-75 Shelton Street, Covent Garden, London WC2H 9JQ, Reino Unido.",
      ],
    },
    {
      id: "story",
      h: "Por qué existe Sigo",
      p: [
        "La mayoría de las redes y apps de citas optimizan el deslizamiento infinito y la interacción pública, y luego cobran por poder hablar de verdad con alguien. Sigo se construyó al revés: la conversación es el producto. El descubrimiento es una lista legible, escribir mensajes es gratis y la videollamada es una opción, no una entrada que hay que comprar antes de decir hola.",
        "La segunda razón es el idioma. El equipo trabaja entre Turquía y Europa y quería un lugar donde alguien en Trebisonda, Manila, El Cairo o Bogotá pudiera tener una conversación real sin que los dos hablen el mismo idioma. Por eso la traducción está dentro del chat, por eso la interfaz sale en 17 idiomas y por eso este sitio tiene páginas de los países y ciudades desde los que la gente busca de verdad.",
      ],
    },
    {
      id: "features",
      h: "Qué puedes hacer en Sigo",
      listTitle: "Dentro de la app",
      list: [
        "Crear un perfil con fotos, biografía, intereses y marcos animados coleccionables",
        "Explorar Discover por distancia, país, ciudad, idioma, edad y estado VIP, en lista o cuadrícula",
        "Enviar mensajes de texto, fotos y vídeos privados, con traducción dentro de la conversación",
        "Iniciar una videollamada o llamada de voz de uno a uno desde cualquier perfil o chat, a la tarifa indicada en ese perfil",
        "Enviar regalos virtuales en una publicación o durante una llamada",
        "Valorar publicaciones de una a cinco estrellas y seguir la clasificación semanal SIGO STAR",
        "Completar tareas diarias para ganar monedas sin gastar dinero",
        "Seguir las tablas semanales de mayores ingresos y mayores remitentes de regalos",
        "Verificar tu identidad para obtener la insignia de verificación y retirar tus ganancias",
        "Bloquear, reportar y silenciar a cualquiera, decidir quién puede encontrarte y borrar tu cuenta cuando quieras",
      ],
    },
    {
      id: "money",
      h: "Cómo se financia Sigo — y cómo algunas personas ganan aquí",
      p: [
        "Mantener la infraestructura de vídeo en directo cuesta dinero, así que Sigo ofrece dos cosas opcionales: monedas y una suscripción VIP. Las monedas son crédito virtual prepago que se usa en llamadas, regalos y funciones; no tienen valor en efectivo, no se transfieren y no se pueden cobrar. VIP es una suscripción mensual o anual que añade insignia, marcos y temas de perfil exclusivos, filtros avanzados, visibilidad controlada y soporte prioritario. Las reglas de reembolso, incluido el plazo de 24 horas para las monedas que no hayas gastado, están escritas por completo en la política de cancelación y reembolsos.",
        "Los creadores verificados también pueden ganar. Cada anfitrión fija una tarifa por minuto, recibe monedas por las llamadas en directo y retira mediante los programas de creadores y agencias. Las solicitudes a los programas de creador, agencia y agencia de captación se envían desde este sitio web y las revisa una persona, no un filtro automático.",
      ],
    },
    {
      id: "safety",
      h: "Seguridad, moderación y la regla de 18+",
      p: [
        "Sigo es para adultos. La fecha de nacimiento en el registro se limita a personas que han cumplido al menos 18 años, la aplicación tiene clasificación 18+ y las normas de la comunidad prohíben la desnudez y el contenido sexual en publicaciones públicas, el acoso, el discurso de odio, la violencia, el contenido no consensuado, la suplantación y cualquier actividad ilegal. Cada perfil, chat y publicación tiene controles de bloqueo y reporte, los reportes los lee el equipo en lugar de cerrarlos un bot, y las infracciones confirmadas terminan en aviso, restricción, suspensión o eliminación permanente.",
        "Las llamadas ocurren en directo y quedan en privado: nada se graba salvo que ambas personas de la llamada lo acepten de forma explícita. Tu ubicación exacta nunca se muestra a otras personas; el descubrimiento funciona con distancia aproximada. Tú decides quién puede encontrarte y quién puede escribirte, y puedes exportar o borrar tus datos personales: el procedimiento, los plazos y la base legal están descritos en la política de privacidad y en la página de eliminación de cuenta.",
      ],
    },
    {
      id: "availability",
      h: "Dónde está disponible Sigo",
      p: [
        "Sigo está en App Store para iPhone (iOS 16.4 o posterior), en Google Play para Android y en cualquier navegador moderno en sigochat.com/app. Una sola cuenta y las mismas conversaciones en todas partes. La interfaz está disponible en 17 idiomas: inglés, turco, español, árabe, filipino, portugués, francés, alemán, ruso, hindi, indonesio, tailandés, japonés, coreano, chino simplificado, malayo y persa.",
        "La gente usa Sigo en Europa, Turquía, América Latina, el norte de África, Oriente Medio y el sudeste asiático. Las páginas de países y ciudades de este sitio explican cómo se usa la app en cada lugar, incluidas las normas locales de seguridad y el idioma en el que más se chatea.",
      ],
    },
    {
      id: "unaffiliated",
      h: "Sigo no está afiliada a apps de nombres parecidos",
      p: [
        "Sigo se confunde a menudo con productos de sonido similar — SUGO, BIGO LIVE, Tigo, Azar, OmeTV, Litmatch y otros. Ninguno tiene relación con Sigo ni con LITXTECH LTD. Las páginas comparativas de este sitio se escriben a partir de información pública, usan esos nombres solo para explicar qué es y qué no es Sigo, y no son recomendaciones ni colaboraciones. Sigo no afirma ninguna afiliación, patrocinio o vínculo con las empresas allí mencionadas.",
      ],
    },
  ],
  facts: {
    title: "Datos de la empresa y del producto",
    rows: [
      ["Producto", "Sigo (también Sigo Chat)"],
      ["Sitio web oficial", "sigochat.com"],
      ["Aplicación web", "sigochat.com/app"],
      ["Editor y operador", "LITXTECH LTD"],
      ["Número de empresa", "16745093"],
      ["Registrada en", "Inglaterra y Gales"],
      ["Constituida", "26 de septiembre de 2025"],
      ["Estado y tipo", "Activa — sociedad limitada privada"],
      ["Sector (SIC)", "58290 Edición de software · 62011 Desarrollo de software interactivo de ocio"],
      ["Funcionamiento", "Empresa independiente; soporte y moderación internos"],
      ["Plataformas", "iPhone (iOS 16.4+), Android, web"],
      ["Listado en App Store", "Sigo Video Call · id6845802520"],
      ["Listado en Google Play", "com.sigo.litxtech"],
      ["Clasificación por edad", "18+ — solo adultos"],
      ["Idiomas de interfaz", "17"],
      ["Correo de soporte", "support@litxtech.com"],
      ["Dirección postal", "71-75 Shelton Street, Covent Garden, London WC2H 9JQ, Reino Unido"],
    ],
  },
  faqs: [
    {
      q: "¿Quién es dueño y operador de Sigo?",
      a: "Sigo pertenece y lo opera LITXTECH LTD, una sociedad limitada privada registrada en Inglaterra y Gales, número de empresa 16745093, constituida el 26 de septiembre de 2025. El producto, el soporte y la moderación los gestiona directamente la propia empresa. El sitio web oficial es sigochat.com.",
    },
    {
      q: "¿Sigo es gratis?",
      a: "Sí. Descargar la app, crear un perfil y enviar mensajes es gratis. Las monedas y la suscripción VIP son compras opcionales para llamadas, regalos y funciones extra, y también puedes ganar monedas completando tareas diarias sin gastar dinero.",
    },
    {
      q: "¿Sigo es una app de citas?",
      a: "Sigo es ante todo una red social para mayores de 18. Se usa para conocer gente, hacer amigos y hablar entre idiomas, y también hay coqueteo, pero el producto está construido alrededor de la conversación y no del emparejamiento, y la videollamada es opcional.",
    },
    {
      q: "¿Sigo es lo mismo que SUGO, BIGO LIVE, Tigo o Azar?",
      a: "No. Son productos de otras empresas sin ninguna relación, solo con nombres parecidos. Sigo lo publica LITXTECH LTD en sigochat.com y no está afiliado, avalado, licenciado ni conectado con ninguna de ellas.",
    },
    {
      q: "¿Cómo borro mi cuenta de Sigo?",
      a: "Desde la app: Perfil, Ajustes y Eliminar cuenta. También puedes escribir a support@litxtech.com desde el correo registrado en tu cuenta. El borrado retira tu perfil y tu contenido según el calendario descrito en la página de eliminación de cuenta y en la política de privacidad.",
    },
    {
      q: "¿Dónde está el equipo de Sigo?",
      a: "La empresa está registrada en Londres, Reino Unido, y el equipo trabaja entre Turquía y Europa. El producto se usa en todo el mundo y la interfaz se publica en 17 idiomas.",
    },
  ],
  contact: {
    title: "Contacto, prensa y avisos legales",
    body:
      "Soporte, reportes de seguridad, solicitudes de privacidad y preguntas de facturación llegan al mismo equipo: escribe a support@litxtech.com o usa la página de contacto de este sitio. Para problemas de cuenta incluye tu nombre de usuario de Sigo, y para compras añade el recibo o el número de pedido. Para avisos legales —incluidas las solicitudes de retirada y las reclamaciones por infracción— usa la dirección postal de arriba y escribe “Aviso legal” en el asunto.",
  },
  related: {
    title: "Conoce mejor Sigo",
    items: [
      { title: "Descargar Sigo", body: "Gratis para iPhone, Android y web. Una cuenta, los mismos chats en todas partes." },
      { title: "Funciones", body: "Discover, mensajes privados, traducción, llamadas, regalos, marcos y VIP." },
      { title: "Normas de seguridad", body: "Quién puede usar Sigo, qué no está permitido y cómo se revisan los reportes." },
      { title: "Programas de socios", body: "Solicitudes de creador, agencia y agencia de captación, revisadas por una persona." },
    ],
  },
};

export const ABOUT_COPY = { en: EN, tr: TR, es: ES };

export function aboutCopy(code) {
  return ABOUT_COPY[code] || null;
}

export function aboutPathFor(code) {
  const key = ABOUT_COPY[code] ? code : "en";
  return `/${key}/${ABOUT_SLUGS[key]}/`;
}

export function aboutHasLanguage(code) {
  return Boolean(ABOUT_COPY[code]);
}

// Company-page slugs a visitor or an old link might naturally use in a locale
// that has no written copy. They are not built as pages, so they redirect to the
// English company page instead of returning a 404. ASCII transliterations only:
// the worker sees percent-encoded pathnames.
const ABOUT_REDIRECT_INDEX = (() => {
  const index = new Map();
  const guesses = {
    ar: ["about", "an-sigho"],
    fil: ["tungkol-sa-sigo", "about"],
    pt: ["sobre", "sobre-o-sigo"],
    fr: ["a-propos", "a-propos-de-sigo"],
    de: ["ueber", "ueber-sigo"],
    ru: ["o-sigo", "about"],
    hi: ["bare-me", "about"],
    id: ["tentang", "tentang-sigo"],
    th: ["kiyng-ekhi", "about"],
    ja: ["about", "sigo-nitsuite"],
    ko: ["about", "sigo-so-gae"],
    zh: ["guanyu", "guanyu-sigo"],
    ms: ["tentang", "tentang-sigo"],
    fa: ["darbare-sigo", "about"],
    en: ["about-sigo", "company", "who-we-are"],
    tr: ["hakkinda", "sigo-hakkinda", "kurumsal", "hakkimizda-sigo"],
    es: ["sobre-nosotros", "la-empresa", "nosotros"],
  };
  for (const [code, slugs] of Object.entries(guesses)) {
    for (const slug of slugs) {
      if (aboutHasLanguage(code) && slug === ABOUT_SLUGS[code]) continue;
      const path = `/${code}/${slug}/`;
      if (!index.has(path)) index.set(path, aboutPathFor("en"));
    }
  }
  return index;
})();

export function aboutRedirectTarget(pathname) {
  const path = pathname.endsWith("/") ? pathname : `${pathname}/`;
  return ABOUT_REDIRECT_INDEX.get(path) || null;
}

export function aboutRedirectCount() {
  return ABOUT_REDIRECT_INDEX.size;
}

// Heading for the FAQ block on the company page.
export const ABOUT_FAQ_TITLES = {
  en: "Questions people ask about Sigo",
  tr: "Sigo hakkında merak edilenler",
  es: "Preguntas frecuentes sobre Sigo",
};

// Compact entity block for the homepage of a locale that has written copy.
export const ABOUT_TEASERS = {
  en: {
    kicker: "The company",
    h2: "Sigo is built by LITXTECH LTD",
    p: "Sigo — also written Sigo Chat, and online as sigochat.com — is an independent 18+ chat and optional video-call app published by LITXTECH LTD, a software company registered in England and Wales (company number 16745093, incorporated 26 September 2025). No parent group and no investor steering the roadmap: the team that writes the code answers support and reads every report.",
    cta: "About Sigo",
  },
  tr: {
    kicker: "Şirket",
    h2: "Sigo, LITXTECH LTD tarafından geliştirilir",
    p: "Sigo — Sigo Chat olarak da yazılır, internette sigochat.com adresindedir — İngiltere ve Galler’de kayıtlı bir yazılım şirketi olan LITXTECH LTD’nin yayınladığı bağımsız bir 18+ mesajlaşma ve isteğe bağlı görüntülü arama uygulamasıdır (şirket no 16745093, kuruluş 26 Eylül 2025). Ana şirket yok, yol haritasını belirleyen yatırımcı yok: kodu yazan ekip destek taleplerini yanıtlar ve her bildirimi okur.",
    cta: "Hakkımızda",
  },
  es: {
    kicker: "La empresa",
    h2: "Sigo lo crea LITXTECH LTD",
    p: "Sigo —también escrito Sigo Chat y disponible en sigochat.com— es una app independiente de chat 18+ con videollamada opcional, publicada por LITXTECH LTD, una empresa de software registrada en Inglaterra y Gales (número 16745093, constituida el 26 de septiembre de 2025). Sin matriz y sin inversores marcando la hoja de ruta: el equipo que escribe el código responde el soporte y revisa cada reporte.",
    cta: "Sobre Sigo",
  },
};
