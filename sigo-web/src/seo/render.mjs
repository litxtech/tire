import { SITE, ASSET_VERSION, escapeHtml, absolute } from './config.mjs';
import { INLINE_HEAD_CSS } from './inline-css.mjs';
import { LANGUAGES, getLanguage } from './languages/index.mjs';
import { COUNTRIES } from './countries.mjs';
import { citiesForCountry, cityPath, CITIES } from './cities.mjs';
import { DISTRICTS, districtsForCity, districtPath } from './districts.mjs';
import { neighborhoodsForDistrict, neighborhoodPath } from './neighborhoods.mjs';
import { landingsForLanguage, countriesForLanguage, postsForLanguage, getBlogIndex, worldHubPath, worldCountryPath } from './routes.mjs';
import { homePath, languageMenu, languageSwitchPath } from './routes.mjs';
import { BLOG_INDEXES } from './blog.mjs';
import { APP_IMAGES, imageUrlsForPage } from './media.mjs';
import { WORLD_TIME_COUNTRIES, WORLD_TIME_BY_SLUG, WORLD_TIME_FEATURED, WORLD_TIME_HUB_EXTRAS } from './world-time-data.mjs';
import { WORLD_TIME_NAMES } from './world-time-names.mjs';
import { WORLD_TIME_FACTS, WORLD_TIME_FACT_COPY } from './world-time-facts.mjs';
import { worldTimeCopy, fillWorldCopy } from './world-time-i18n.mjs';
import { GROWTH_CALL_TOPICS } from './landings-growth-call.mjs';
import { COIN_LANDING_TOPICS } from './landings-coins.mjs';
import { LANGUAGE_PRACTICE_TOPICS } from './landings-language-practice.mjs';
import { HOBBY_TOPICS } from './landings-hobbies.mjs';
import { MISSING_ALTERNATIVE_TOPICS } from './landings-missing-alternatives.mjs';
import { VIP_TOPICS } from './landings-vip.mjs';
import { DATING_ALT_TOPICS, RELATIONSHIP_TOPICS } from './landings-dating.mjs';
import { MESSAGING_ALT_TOPICS, SOCIAL_ALT_TOPICS, PRIVACY_TOPICS } from './landings-messaging.mjs';
import { geoNotice } from './landings-search-variants.mjs';
import { localIntentsForSource } from './local-intents.mjs';
import { applyPages, applyPageForPath, APPLY_SLUGS } from './apply.mjs';
import { countryTopicsForCountry } from './country-topics.mjs';
import { COIN_PACKAGES, COIN_COPY } from './coin-copy.mjs';
import { refundPolicyPathFor } from './refund-policy-copy.mjs';
import { IDENTITY_COPY, IDENTITY_KEYS } from './identity-copy.mjs';

const SKIP = {
  en: 'Skip to content', tr: 'İçeriğe geç', es: 'Ir al contenido', ar: 'تخطَّ إلى المحتوى',
  fil: 'Pumunta sa nilalaman', pt: 'Ir para o conteúdo', fr: 'Aller au contenu',
  de: 'Zum Inhalt springen', ru: 'Перейти к содержимому', hi: 'सामग्री पर जाएँ',
  id: 'Lompat ke konten', th: 'ข้ามไปที่เนื้อหา', ja: 'コンテンツへスキップ',
  ko: '본문으로 건너뛰기', zh: '跳到主要内容', ms: 'Langkau ke kandungan', fa: 'پرش به محتوا',
};

// Short homepage teaser for the six launch-story pages. Only languages with a
// written page get a link, so the teaser never points at a missing route.
const LAUNCH_LABELS = {
  en: 'New: what early members get',
  tr: 'Yeni: ilk üyeler ne kazanıyor?',
  es: 'Nuevo: qué ganan los primeros miembros',
  ar: 'جديد: ماذا يحصل عليه الأعضاء الأوائل؟',
  fil: 'Bago: ano ang makuha ng unang miyembro',
  pt: 'Novo: o que os primeiros membros ganham',
  fr: 'Nouveau : ce que les premiers membres obtiennent',
  de: 'Neu: Was frühe Mitglieder bekommen',
  ru: 'Новое: что получают первые участники',
  hi: 'नया: शुरुआती सदस्यों को क्या मिलता है',
  id: 'Baru: apa yang didapat anggota awal',
  th: 'ใหม่: สมาชิกช่วงแรกได้รับอะไร',
  ja: '新着：初期メンバーが得られるもの',
  ko: '신규: 초기 멤버가 얻는 것',
  zh: '新上线：早期成员能获得什么',
  ms: 'Baharu: apa yang ahli awal dapat',
  fa: 'جدید: اعضای اولیه چه دریافت می‌کنند',
};


const SHOWCASE_LABELS = {
  en: {
    kicker: 'Sigo app', title: 'See Sigo Chat in action',
    intro: 'Real screens from the Sigo app: discover people nearby, open a private chat and move to a video call only when both of you want to.',
    logo: 'Sigo Chat logo — 18+ private chat and video call app',
    discover: 'Sigo app discover screen with profiles of people nearby',
    messages: 'Sigo app messages screen showing private conversations',
    nearby: 'Sigo nearby people screen with real profiles and approximate distance',
    chat: 'Sigo private chat screen with messages, photos and translation',
    banner: 'Sigo Chat banner — 18+ social discovery, messaging and video calls',
  },
  tr: {
    kicker: 'Sigo uygulaması', title: "Sigo Chat'i yakından gör",
    intro: 'Sigo uygulamasından gerçek ekranlar: yakındaki kişileri keşfet, özel sohbet aç ve görüntülü aramaya iki taraf da hazır olduğunda geç.',
    logo: 'Sigo Chat logosu — 18+ özel sohbet ve görüntülü arama uygulaması',
    discover: 'Sigo uygulaması keşfet ekranı — yakındaki kişilerin profilleri',
    messages: 'Sigo mesajlar ekranı — özel sohbetler ve çevrimiçi kişiler',
    nearby: 'Sigo yakındaki kişiler ekranı — gerçek profiller ve yaklaşık mesafe',
    chat: 'Sigo özel sohbet ekranı — mesajlar, fotoğraflar ve çeviri',
    banner: 'Sigo Chat tanıtım görseli — 18+ sosyal keşif, mesajlaşma ve görüntülü arama',
  },
  es: {
    kicker: 'App de Sigo', title: 'Mira Sigo Chat en acción',
    intro: 'Pantallas reales de la app Sigo: descubre gente cerca, abre un chat privado y pasa a videollamada solo cuando ambos queráis.',
    logo: 'Logotipo de Sigo Chat — app de chat privado y videollamadas 18+',
    discover: 'Pantalla de descubrimiento de Sigo con perfiles de gente cercana',
    messages: 'Pantalla de mensajes de Sigo con conversaciones privadas',
    nearby: 'Pantalla de gente cercana de Sigo con perfiles reales y distancia aproximada',
    chat: 'Pantalla de chat privado de Sigo con mensajes, fotos y traducción',
    banner: 'Banner de Sigo Chat — descubrimiento social 18+, mensajes y videollamadas',
  },
  ar: {
    kicker: 'تطبيق سيغو', title: 'شاهد سيغو شات أثناء الاستخدام',
    intro: 'واجهات حقيقية من تطبيق سيغو: اكتشف أشخاصاً قريبين، افتح دردشة خاصة وابدأ مكالمة فيديو عندما يوافق الطرفان.',
    logo: 'شعار سيغو شات — تطبيق دردشة خاصة ومكالمات فيديو 18+',
    discover: 'شاشة اكتشاف في تطبيق سيغو مع ملفات أشخاص قريبين',
    messages: 'شاشة الرسائل في تطبيق سيغو وتعرض المحادثات الخاصة',
    nearby: 'شاشة الأشخاص القريبين في سيغو مع ملفات حقيقية ومسافة تقريبية',
    chat: 'شاشة الدردشة الخاصة في سيغو مع الرسائل والصور والترجمة',
    banner: 'لافتة سيغو شات — اكتشاف اجتماعي 18+ ورسائل ومكالمات فيديو',
  },
  fil: {
    kicker: 'Sigo app', title: 'Tingnan ang Sigo Chat sa aksyon',
    intro: 'Totoong screens mula sa Sigo app: tuklasin ang malapit na tao, buksan ang pribadong chat at lumipat sa video call kapag pareho ninyong gusto.',
    logo: 'Logo ng Sigo Chat — 18+ pribadong chat at video call app',
    discover: 'Discover screen ng Sigo app na may profile ng mga malapit na tao',
    messages: 'Messages screen ng Sigo app na may pribadong usapan',
    nearby: 'Nearby people screen ng Sigo na may totoong profile at tinatayang distansya',
    chat: 'Pribadong chat screen ng Sigo na may mensahe, litrato at translation',
    banner: 'Banner ng Sigo Chat — 18+ social discovery, mensahe at video call',
  },
  pt: {
    kicker: 'App Sigo', title: 'Veja o Sigo Chat em ação',
    intro: 'Telas reais do app Sigo: descubra gente por perto, abra um chat privado e faça chamadas quando os dois quiserem.',
    logo: 'Logotipo do Sigo Chat — app de chat privado e chamadas de vídeo 18+',
    discover: 'Tela de descoberta do Sigo com perfis de pessoas por perto',
    messages: 'Tela de mensagens do Sigo com conversas privadas',
    nearby: 'Tela de pessoas próximas do Sigo com perfis reais e distância aproximada',
    chat: 'Tela de chat privado do Sigo com mensagens, fotos e tradução',
    banner: 'Banner do Sigo Chat — descoberta social 18+, mensagens e chamadas de vídeo',
  },
  fr: {
    kicker: 'Application Sigo', title: 'Découvrez Sigo Chat en action',
    intro: 'De vrais écrans de l’application Sigo : découvrez des personnes près de vous, ouvrez un chat privé et passez en appel vidéo quand vous le souhaitez tous les deux.',
    logo: 'Logo Sigo Chat — application de chat privé et d’appels vidéo 18+',
    discover: 'Écran Découverte de l’application Sigo avec des profils à proximité',
    messages: 'Écran Messages de l’application Sigo avec les conversations privées',
    nearby: 'Écran des personnes à proximité de Sigo avec profils réels et distance approximative',
    chat: 'Écran de chat privé de Sigo avec messages, photos et traduction',
    banner: 'Bannière Sigo Chat — découverte sociale 18+, messages et appels vidéo',
  },
  de: {
    kicker: 'Sigo-App', title: 'Sigo Chat in Aktion',
    intro: 'Echte Screens aus der Sigo-App: Menschen in der Nähe entdecken, einen privaten Chat öffnen und nur dann videochatten, wenn beide möchten.',
    logo: 'Sigo Chat Logo — App für private Chats und Videoanrufe ab 18',
    discover: 'Entdecken-Ansicht der Sigo-App mit Profilen von Menschen in der Nähe',
    messages: 'Nachrichten-Ansicht der Sigo-App mit privaten Unterhaltungen',
    nearby: 'Ansicht „In der Nähe“ in Sigo mit echten Profilen und ungefährer Entfernung',
    chat: 'Privater Chat in Sigo mit Nachrichten, Fotos und Übersetzung',
    banner: 'Sigo Chat Banner — soziale Entdeckung ab 18, Nachrichten und Videoanrufe',
  },
  ru: {
    kicker: 'Приложение Sigo', title: 'Посмотрите Sigo Chat в действии',
    intro: 'Настоящие экраны приложения Sigo: находите людей рядом, открывайте личный чат и переходите к видеозвонку, когда оба готовы.',
    logo: 'Логотип Sigo Chat — приложение для личных чатов и видеозвонков 18+',
    discover: 'Экран поиска в приложении Sigo с профилями людей рядом',
    messages: 'Экран сообщений Sigo с личными переписками',
    nearby: 'Экран людей рядом в Sigo с реальными профилями и примерным расстоянием',
    chat: 'Экран личного чата Sigo с сообщениями, фото и переводом',
    banner: 'Баннер Sigo Chat — социальные знакомства 18+, сообщения и видеозвонки',
  },
  hi: {
    kicker: 'Sigo ऐप', title: 'Sigo Chat को करीब से देखें',
    intro: 'Sigo ऐप की असली स्क्रीन: आसपास के लोगों को खोजें, प्राइवेट चैट खोलें और दोनों के राज़ी होने पर वीडियो कॉल करें।',
    logo: 'Sigo Chat लोगो — 18+ प्राइवेट चैट और वीडियो कॉल ऐप',
    discover: 'Sigo ऐप की डिस्कवर स्क्रीन — आसपास के लोगों की प्रोफाइल',
    messages: 'Sigo ऐप की मैसेज स्क्रीन — प्राइवेट बातचीत और ऑनलाइन लोग',
    nearby: 'Sigo नियरबाय स्क्रीन — असली प्रोफाइल और अनुमानित दूरी',
    chat: 'Sigo प्राइवेट चैट स्क्रीन — मैसेज, फोटो और ट्रांसलेशन',
    banner: 'Sigo Chat बैनर — 18+ सोशल डिस्कवरी, मैसेजिंग और वीडियो कॉल',
  },
  id: {
    kicker: 'Aplikasi Sigo', title: 'Lihat Sigo Chat beraksi',
    intro: 'Tangkapan layar asli dari aplikasi Sigo: temukan orang di sekitar, buka obrolan pribadi, dan panggilan video saat keduanya mau.',
    logo: 'Logo Sigo Chat — aplikasi obrolan pribadi dan panggilan video 18+',
    discover: 'Layar jelajah aplikasi Sigo dengan profil orang di sekitar',
    messages: 'Layar pesan aplikasi Sigo dengan percakapan pribadi',
    nearby: 'Layar orang terdekat Sigo dengan profil asli dan jarak perkiraan',
    chat: 'Layar obrolan pribadi Sigo dengan pesan, foto, dan terjemahan',
    banner: 'Banner Sigo Chat — penemuan sosial 18+, pesan, dan panggilan video',
  },
  th: {
    kicker: 'แอป Sigo', title: 'ดู Sigo Chat ในการใช้งานจริง',
    intro: 'ภาพหน้าจอจริงจากแอป Sigo: ค้นหาคนใกล้คุณ เปิดแชทส่วนตัว และเริ่มวิดีโอคอลเมื่อทั้งสองฝ่ายพร้อม',
    logo: 'โลโก้ Sigo Chat — แอปแชทส่วนตัวและวิดีโอคอลสำหรับ 18+',
    discover: 'หน้าจอค้นพบในแอป Sigo พร้อมโปรไฟล์คนใกล้คุณ',
    messages: 'หน้าจอข้อความในแอป Sigo แสดงบทสนทนาส่วนตัว',
    nearby: 'หน้าจอคนใกล้เคียงใน Sigo พร้อมโปรไฟล์จริงและระยะทางโดยประมาณ',
    chat: 'หน้าจอแชทส่วนตัวใน Sigo พร้อมข้อความ รูปภาพ และการแปล',
    banner: 'แบนเนอร์ Sigo Chat — ค้นพบสังคม 18+ ข้อความ และวิดีโอคอล',
  },
  ja: {
    kicker: 'Sigoアプリ', title: 'Sigo Chat の実際の画面',
    intro: 'Sigoアプリの実際のスクリーンショット：近くの人を見つけ、プライベートチャットを始め、双方が望むときだけビデオ通話へ。',
    logo: 'Sigo Chat ロゴ — 18+ プライベートチャットとビデオ通話アプリ',
    discover: 'Sigoアプリのディスカバー画面 — 近くの人のプロフィール',
    messages: 'Sigoアプリのメッセージ画面 — プライベートな会話一覧',
    nearby: 'Sigoの近くの人画面 — 実際のプロフィールとおおよその距離',
    chat: 'Sigoのプライベートチャット画面 — メッセージ、写真、翻訳',
    banner: 'Sigo Chat バナー — 18+ ソーシャルディスカバリー、メッセージ、ビデオ通話',
  },
  ko: {
    kicker: 'Sigo 앱', title: 'Sigo Chat 실제 화면',
    intro: 'Sigo 앱의 실제 화면: 가까운 사람을 찾고, 비공개 채팅을 열고, 둘 다 원할 때만 영상 통화로 이동하세요.',
    logo: 'Sigo Chat 로고 — 18+ 비공개 채팅 및 영상 통화 앱',
    discover: 'Sigo 앱 발견 화면 — 가까운 사람들의 프로필',
    messages: 'Sigo 앱 메시지 화면 — 비공개 대화 목록',
    nearby: 'Sigo 주변 사람 화면 — 실제 프로필과 대략적인 거리',
    chat: 'Sigo 비공개 채팅 화면 — 메시지, 사진, 번역',
    banner: 'Sigo Chat 배너 — 18+ 소셜 디스커버리, 메시지, 영상 통화',
  },
  zh: {
    kicker: 'Sigo 应用', title: '查看 Sigo Chat 的实际界面',
    intro: 'Sigo 应用的真实截图：发现附近的人，打开私密聊天，并在双方都愿意时进行视频通话。',
    logo: 'Sigo Chat 标志 — 18+ 私密聊天与视频通话应用',
    discover: 'Sigo 应用发现页面 — 附近用户资料',
    messages: 'Sigo 应用消息页面 — 私密对话列表',
    nearby: 'Sigo 附近用户页面 — 真实资料与大致距离',
    chat: 'Sigo 私密聊天页面 — 消息、照片与翻译',
    banner: 'Sigo Chat 宣传图 — 18+ 社交发现、消息与视频通话',
  },
  ms: {
    kicker: 'Aplikasi Sigo', title: 'Lihat Sigo Chat beraksi',
    intro: 'Tangkapan skrin sebenar aplikasi Sigo: temui orang berdekatan, buka sembang peribadi dan buat panggilan video apabila kedua-duanya bersetuju.',
    logo: 'Logo Sigo Chat — aplikasi sembang peribadi dan panggilan video 18+',
    discover: 'Skrin terokai aplikasi Sigo dengan profil orang berdekatan',
    messages: 'Skrin mesej aplikasi Sigo dengan perbualan peribadi',
    nearby: 'Skrin orang berdekatan Sigo dengan profil sebenar dan jarak anggaran',
    chat: 'Skrin sembang peribadi Sigo dengan mesej, foto dan terjemahan',
    banner: 'Sepanduk Sigo Chat — penemuan sosial 18+, mesej dan panggilan video',
  },
  fa: {
    kicker: 'اپلیکیشن Sigo', title: 'Sigo Chat را در عمل ببینید',
    intro: 'تصاویر واقعی اپلیکیشن Sigo: افراد نزدیک را کشف کنید، چت خصوصی باز کنید و فقط وقتی هر دو خواستید تماس ویدیویی بگیرید.',
    logo: 'لوگوی Sigo Chat — اپلیکیشن چت خصوصی و تماس ویدیویی ۱۸+',
    discover: 'صفحه کشف اپلیکیشن Sigo با نمایه افراد نزدیک',
    messages: 'صفحه پیام‌های Sigo با گفتگوهای خصوصی',
    nearby: 'صفحه افراد نزدیک در Sigo با نمایه‌های واقعی و فاصله تقریبی',
    chat: 'صفحه چت خصوصی Sigo با پیام، عکس و ترجمه',
    banner: 'بنر Sigo Chat — کشف اجتماعی ۱۸+، پیام و تماس ویدیویی',
  },
};

const ICONS = {
  pin: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
  chat: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-8 8H7l-4 3V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8Z"/><path d="M8 11h8M8 15h5"/></svg>',
  video: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="12" height="12" rx="3"/><path d="m15 10 5-3v10l-5-3"/></svg>',
  translate: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h10M9 3v2c0 4-2.5 7-6 9"/><path d="M5 9c1.5 2.5 3.5 4.5 6 5.5"/><path d="m12 20 4-11 4 11"/><path d="M13.5 16.5h5"/></svg>',
  gift: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v9h14v-9"/><path d="M12 8C10 8 7 7 7 4.5S10 2 12 8ZM12 8c2 0 5-1 5-3.5S14 2 12 8Z"/></svg>',
  shield: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-3.5 8-10V5l-8-3-8 3v7c0 6.5 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/></svg>',
  check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
  globe: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 3 2.5 15 0 18M12 3c-2.5 3-2.5 15 0 18"/></svg>',
  arrow: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
};

const FEATURE_ICONS = [ICONS.pin, ICONS.chat, ICONS.video, ICONS.translate, ICONS.gift, ICONS.shield];

const STORE_STATUS = {
  en: 'App Store: available to download now. Google Play: launching in a few days — the link will go live here.',
  tr: 'App Store: şimdi indirilebilir. Google Play: birkaç gün içinde yayında — bağlantı burada açılacak.',
  es: 'App Store: ya disponible para descargar. Google Play: se lanza en unos días; el enlace se activará aquí.',
  ar: 'App Store: متاح للتنزيل الآن. Google Play: يصدر خلال أيام قليلة — سيُفعّل الرابط هنا.',
  fil: 'App Store: available nang i-download ngayon. Google Play: ilalabas sa loob ng ilang araw — magiging live ang link dito.',
  pt: 'App Store: disponível para baixar agora. Google Play: será lançado em alguns dias — o link ficará ativo aqui.',
  fr: 'App Store : disponible au téléchargement. Google Play : lancement dans quelques jours — le lien sera actif ici.',
  de: 'App Store: jetzt zum Download verfügbar. Google Play: Start in wenigen Tagen — der Link wird hier aktiv.',
  ru: 'App Store: доступно для загрузки уже сейчас. Google Play: запуск через несколько дней — ссылка появится здесь.',
  hi: 'App Store: अभी डाउनलोड के लिए उपलब्ध। Google Play: कुछ दिनों में लॉन्च — लिंक यहीं उपलब्ध होगा।',
  id: 'App Store: tersedia untuk diunduh sekarang. Google Play: segera hadir dalam beberapa hari — tautan akan aktif di sini.',
  th: 'App Store: ดาวน์โหลดได้แล้วตอนนี้ Google Play: เปิดตัวในอีกไม่กี่วัน — ลิงก์จะใช้งานได้ที่นี่',
  ja: 'App Store：今すぐダウンロード可能。Google Play：数日以内に公開予定 — リンクはこちらで有効になります。',
  ko: 'App Store: 지금 다운로드 가능. Google Play: 며칠 안에 출시 예정 — 링크가 여기에서 활성화됩니다.',
  zh: 'App Store：现已可下载。Google Play：将在几天内上线——链接会在这里生效。',
  ms: 'App Store: tersedia untuk dimuat turun sekarang. Google Play: akan dilancarkan dalam beberapa hari — pautan akan aktif di sini.',
  fa: 'App Store: اکنون برای دانلود در دسترس است. Google Play: طی چند روز آینده منتشر می‌شود — پیوند اینجا فعال خواهد شد.',
};

function storeStatus(lang) {
  return STORE_STATUS[lang.code] || STORE_STATUS.en;
}

function storeButtons(lang, { big = false } = {}) {
  const labels = lang.labels;
  return `
        <div class="store-row${big ? ' store-row--big' : ''}">
          <a class="store-btn" href="${SITE.playStore}" target="_blank" rel="noopener" data-track-store="google_play" data-platform="android">
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><path d="M4.2 2.6 14 12l-9.8 9.4c-.5-.3-.8-.9-.8-1.6V4.2c0-.7.3-1.3.8-1.6Z" fill="#41cdf4"/><path d="M14 12 4.2 2.6c.3-.2.7-.3 1.1-.2l11 6.3L14 12Z" fill="#46e6a5"/><path d="M14 12l2.3 3.3-11 6.3c-.4.2-.8.1-1.1-.2L14 12Z" fill="#ff3d9a"/><path d="m16.3 8.7 3.5 2c1 .6 1 1.9 0 2.5l-3.5 2.1L14 12l2.3-3.3Z" fill="#ffd400"/></svg>
            <span><small>Get it on</small><strong>Google Play</strong></span>
          </a>
          <a class="store-btn" href="${SITE.appStore}" target="_blank" rel="noopener" data-track-store="app_store" data-platform="ios">
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M16.6 12.9c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.1-2.8.9-3.5.9-.7 0-1.8-.9-3-.8-1.5 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.3 3 2.3 1.2 0 1.6-.8 3.1-.8 1.4 0 1.8.8 3.1.8 1.3 0 2.1-1.1 2.9-2.2.9-1.3 1.3-2.6 1.3-2.7-.1 0-2.9-1.1-2.9-3.8ZM14.3 5.9c.6-.8 1.1-1.9 1-3-.9 0-2 .6-2.7 1.4-.6.7-1.1 1.8-1 2.9 1 .1 2.1-.5 2.7-1.3Z"/></svg>
            <span><small>Download on the</small><strong>App Store</strong></span>
          </a>
        </div>
        <p class="store-note" data-platform-note hidden></p>
        <p class="store-status">${escapeHtml(storeStatus(lang))}</p>`;
}

function head(page) {
  const lang = page.lang;
  const alternates = page.alternates
    .map(
      (alt) =>
        `  <link rel="alternate" hreflang="${escapeHtml(alt.hreflang)}" href="${escapeHtml(absolute(alt.path))}">`,
    )
    .join('\n');
  const xDefault = page.xDefault
    ? `\n  <link rel="alternate" hreflang="x-default" href="${escapeHtml(absolute(page.xDefault))}">`
    : '';
  const showcase = SHOWCASE_LABELS[lang.code] || SHOWCASE_LABELS.en;
  const isArticle = page.type === 'post';
  const isWorld = page.type === 'worldHub' || page.type === 'worldCountry';
  const ogType = isArticle ? 'article' : 'website';
  const articleMeta = isArticle
    ? `\n  <meta property="article:published_time" content="${escapeHtml(page.published || page.lastmod)}">
  <meta property="article:modified_time" content="${escapeHtml(page.updated || page.lastmod)}">
  <meta property="article:section" content="Guides">`
    : '';
  const jsonLdText = buildJsonLd(page);
  const verification = [
    SITE.verification?.google
      ? `  <meta name="google-site-verification" content="${escapeHtml(SITE.verification.google)}">`
      : '',
    SITE.verification?.bing
      ? `  <meta name="msvalidate.01" content="${escapeHtml(SITE.verification.bing)}">`
      : '',
    SITE.verification?.yandex
      ? `  <meta name="yandex-verification" content="${escapeHtml(SITE.verification.yandex)}">`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
  return `<!DOCTYPE html>
<html lang="${escapeHtml(page.htmlLang)}" dir="${escapeHtml(page.dir)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(page.title)}</title>
  <meta name="description" content="${escapeHtml(page.description)}">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
${verification}
  <link rel="canonical" href="${escapeHtml(page.canonical)}">
  <link rel="alternate" type="application/rss+xml" title="Sigo guides" href="/feed.xml">
  <meta name="theme-color" content="${SITE.themeColor}">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
${alternates}${xDefault}
  <meta property="og:type" content="${ogType}">
  <meta property="og:site_name" content="Sigo">
  <meta property="og:title" content="${escapeHtml(page.title)}">
  <meta property="og:description" content="${escapeHtml(page.description)}">
  <meta property="og:url" content="${escapeHtml(page.canonical)}">
  <meta property="og:image" content="${SITE.ogImage}">
  <meta property="og:image:width" content="${SITE.ogImageWidth}">
  <meta property="og:image:height" content="${SITE.ogImageHeight}">
  <meta property="og:image:alt" content="${escapeHtml(showcase.banner)}">
  <meta property="og:locale" content="${escapeHtml(lang.storeLocale.replace('-', '_'))}">${articleMeta}
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(page.title)}">
  <meta name="twitter:description" content="${escapeHtml(page.description)}">
  <meta name="twitter:image" content="${SITE.ogImage}">
  <meta name="twitter:image:alt" content="${escapeHtml(showcase.banner)}">
${page.type === 'home' ? '  <link rel="preload" as="image" href="/assets/phone-discover-400.webp" imagesrcset="/assets/phone-discover-300.webp 300w, /assets/phone-discover-400.webp 400w, /assets/phone-discover-640.webp 640w, /assets/phone-discover.webp 716w" imagesizes="(max-width: 780px) 210px, (max-width: 1020px) 240px, 300px" fetchpriority="high">\n' : ''}  <style>${INLINE_HEAD_CSS}</style>
  <script type="application/ld+json">${jsonLdText}</script>
  <script src="/seo.js?v=${ASSET_VERSION}" defer></script>${isWorld ? `\n  <script src="/world-clock.js?v=${ASSET_VERSION}" defer></script>` : ''}
</head>
<body class="seo-page" data-lang="${escapeHtml(lang.code)}">
  <a class="skip-link" href="#main">${escapeHtml(SKIP[lang.code] || SKIP.en)}</a>
  ${renderHeader(page)}
  <main id="main">
${renderMain(page)}
  </main>
  ${consentBanner(lang)}
  ${renderFooter(page)}
  ${appCard(lang)}
</body>
</html>`;
}

function renderHeader(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const home = homePath(lang);
  const blog = BLOG_INDEXES[lang.code] ? `/${lang.code}/${lang.slugs.blog}/` : null;
  const applySlug = APPLY_SLUGS[lang.code] || 'apply';
  const applyLabel = { en: 'Apply', tr: 'Başvuru', es: 'Solicitar', fr: 'Candidature', de: 'Bewerben', ru: 'Заявка', pt: 'Candidatar', ar: 'تقديم', fil: 'Mag-apply', hi: 'आवेदन', id: 'Daftar', th: 'สมัคร', ja: '申し込む', ko: '지원', zh: '申请', ms: 'Mohon', fa: 'درخواست' };
  const applyText = applyLabel[lang.code] || applyLabel.en;
  const menu = languageMenu(page);
  const langItems = menu
    .map(
      (item) =>
        `<a href="${escapeHtml(item.href)}" hreflang="${escapeHtml(item.code)}" lang="${escapeHtml(item.code)}" dir="${escapeHtml(item.dir)}"${item.current ? ' aria-current="page" class="is-current"' : ''}>${escapeHtml(item.label)}<span>${escapeHtml(item.short)}</span></a>`,
    )
    .join('\n');
  return `  <header class="site-header" id="top">
    <div class="wrap">
      <nav class="nav" aria-label="Main navigation">
        <a class="brand" href="${home}" aria-label="Sigo 18+ — ${escapeHtml(labels.home)}">
          <img class="brand-logo" src="/assets/logo-mark.svg" alt="Sigo Chat" width="38" height="38">
          Sigo
          <span class="badge-18">18+</span>
        </a>
        <div class="nav-links" id="nav-links">
          <a href="/${lang.code}/${lang.slugs.features}/">${escapeHtml(labels.features)}</a>
          <a href="${home}#how">${escapeHtml(labels.how)}</a>
          <a href="${home}#safety">${escapeHtml(labels.safety)}</a>
          <a href="/${lang.code}/${lang.slugs.faq}/">${escapeHtml(labels.faq)}</a>
          ${blog ? `<a href="${blog}">${escapeHtml(labels.blog)}</a>` : ''}
          <a href="/${lang.code}/${applySlug}/agency/">${escapeHtml(applyText)}</a>
          <a href="/app/">${escapeHtml(labels.webApp)}</a>
          <a class="nav-download" href="/${lang.code}/${lang.slugs.download}/">${escapeHtml(labels.get)}</a>
        </div>
        <div class="nav-actions">
          <details class="lang-menu">
            <summary aria-label="${escapeHtml(labels.changeLanguage)} — ${escapeHtml(lang.short)}">${ICONS.globe}<span>${escapeHtml(lang.short)}</span></summary>
            <div class="lang-list" role="group" aria-label="${escapeHtml(labels.allLanguages)}">
${langItems}
            </div>
          </details>
          <a class="btn btn--primary" href="/${lang.code}/${lang.slugs.download}/">${escapeHtml(labels.get)}</a>
          <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="nav-links" aria-label="Menu">
            <span></span>
          </button>
        </div>
      </nav>
    </div>
  </header>`;
}

function identityBreadcrumbName(page) {
  const data = page.data;
  if (data.kind === 'hub') return data.phrase;
  if (data.kind === 'country') return data.countryName;
  return data.cityName;
}

function crumbs(page) {
  const lang = page.lang;
  const trail = [{ label: lang.labels.breadcrumbHome, href: homePath(lang) }];
  if (page.type === 'post') {
    trail.push({ label: lang.labels.blog, href: `/${lang.code}/${lang.slugs.blog}/` });
  }
  if (page.type === 'city' || page.type === 'district' || page.type === 'neighborhood') {
    trail.push({
      label: page.data.countryName,
      href: `/${lang.code}/${page.data.countrySlug}/`,
    });
  }
  if (page.type === 'district' || page.type === 'neighborhood') {
    trail.push({
      label: page.data.cityName,
      href: `/${lang.code}/${page.data.countrySlug}/${page.data.citySlug}/`,
    });
  }
  if (page.type === 'neighborhood') {
    trail.push({
      label: page.data.districtName,
      href: `/${lang.code}/${page.data.countrySlug}/${page.data.citySlug}/${page.data.districtSlug}/`,
    });
  }
  if (page.type === 'localIntent') {
    for (const item of page.data.trail) trail.push({ label: item.label, href: item.href });
  }
  if (page.type === 'identity') {
    for (const item of page.data.trail) trail.push({ label: item.label, href: item.href });
  }
  if (page.type === 'countryTopic') {
    trail.push({
      label: page.data.countryName,
      href: `/${lang.code}/${page.data.countrySlug}/`,
    });
  }
  if (page.type === 'worldCountry') {
    trail.push({ label: page.data.copy.ui.worldClock, href: worldHubPath(lang) });
  }
  const items = trail
    .map(
      (item) =>
        `<li><a href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a></li>`,
    )
    .join('');
  const current =
    page.type === 'post'
      ? page.data.title
      : page.type === 'city' || page.type === 'district' || page.type === 'neighborhood'
        ? page.data.name
        : page.type === 'localIntent'
          ? `${page.data.topicLabel} · ${page.data.name}`
          : page.type === 'countryTopic'
            ? `${page.data.label} · ${page.data.countryName}`
            : page.type === 'identity'
              ? identityBreadcrumbName(page)
              : page.type === 'worldCountry'
                ? page.data.name
                : page.h1;
  return `<nav class="crumb" aria-label="Breadcrumb"><ol>${items}<li><span aria-current="page">${escapeHtml(trim(current, 64))}</span></li></ol></nav>`;
}

function trim(value, max) {
  const str = String(value || '');
  return str.length > max ? `${str.slice(0, max - 1).trimEnd()}…` : str;
}

function linkCards(cards) {
  const items = cards
    .filter(Boolean)
    .map(
      (card) => `<a class="link-card" href="${escapeHtml(card.href)}">
          <h3>${escapeHtml(card.title)}</h3>
          <p>${escapeHtml(card.body)}</p>
          <span class="link-card-arrow" aria-hidden="true">${ICONS.arrow}</span>
        </a>`,
    )
    .join('');
  return `<div class="link-grid">${items}</div>`;
}

function cta(page) {
  const lang = page.lang;
  return `<section class="cta-band">
      <div>
        <h2>${escapeHtml(lang.cta.title)}</h2>
        <p>${escapeHtml(lang.cta.body)}</p>
      </div>
      ${storeButtons(lang, { big: true })}
    </section>`;
}

function faqBlock(lang, items, title) {
  const rows = items
    .map(
      (item) => `<details>
          <summary>${escapeHtml(item.q)}<span class="plus" aria-hidden="true">+</span></summary>
          <div class="answer">${escapeHtml(item.a)}</div>
        </details>`,
    )
    .join('');
  return `<section class="section" id="faq">
      <div class="wrap faq-wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(lang.labels.faq)}</p>
          <h2>${escapeHtml(title)}</h2>
        </div>
        <div class="faq">${rows}</div>
      </div>
    </section>`;
}

// The homepage highlights the priority markets; every country page is still
// linked from the footer on all pages, keeping the DOM compact and fast.
const HOME_COUNTRY_COUNT = 30;

function countryGrid(lang, currentCountryKey = null) {
  const items = COUNTRIES.slice(0, HOME_COUNTRY_COUNT).map((country) => {
    const cLang = getLanguage(country.language);
    return `<a class="country-card${currentCountryKey === country.key ? ' is-current' : ''}" href="/${country.language}/${country.slug}/" hreflang="${escapeHtml(country.hreflang)}" lang="${escapeHtml(country.language)}" dir="${escapeHtml(cLang.dir)}">
        <span class="country-lang">${escapeHtml(cLang.short)}</span>
        <strong>${escapeHtml(country.name)}</strong>
        <small>${escapeHtml(trim(country.h1, 52))}</small>
      </a>`;
  }).join('');
  return `<section class="section" id="countries">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(lang.labels.explore)}</p>
          <h2>${escapeHtml(lang.labels.countriesTitle)}</h2>
          <p>${escapeHtml(lang.labels.countriesIntro)}</p>
        </div>
        <div class="country-grid">${items}</div>
      </div>
    </section>`;
}

function relatedSection(page, cards, title) {
  const seen = new Set();
  const unique = cards.filter((card) => {
    if (!card || !card.href || seen.has(card.href)) return false;
    seen.add(card.href);
    return true;
  });
  if (!unique.length) return '';
  return `<section class="section section--tight">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(page.lang.labels.related)}</p>
          <h2>${escapeHtml(title || page.lang.labels.explore)}</h2>
        </div>
        ${linkCards(unique)}
      </div>
    </section>`;
}

const ALT_LANDING_TOPICS = new Set([
  'omegleAlt',
  'azarAlt',
  'ometvAlt',
  'chatrouletteAlt',
  'bigoAlt',
  'litmatchAlt',
  'tigoAlt',
  'monkeyAlt',
  'chatspinAlt',
  'camsurfAlt',
  'shagleAlt',
  'flingsterAlt',
  'coomeetAlt',
  'emeraldAlt',
  'hollaAlt',
]);

const CORE_LANDING_PRIORITY = [
  'oneOnOneCall',
  'video',
  'liveCall',
  'voiceCall',
  'chatNow',
  'onlineChat',
  'meet',
  'languageExchange',
  'translatedCall',
  'worldPeople',
  'loveMaybe',
  'newFriends',
  'whySigo',
  'sigoTrust',
  'sigoFree',
  'autoTranslate',
  'speakTranslate',
  'newAppWaiting',
  'firstMessageIdeas',
  'vsBigo',
  'worldToSigo',
  'friendsNow',
  'privateMsg',
  'nightChat',
  'nightVideoCall',
  'cameraOffChat',
  'nearbyChat',
  'quickVideoChat',
  'freeVideo',
  'bestVideoApps',
  'globalVideo',
  'strangers',
  'vsAzar',
  'vsOmetv',
  'earn',
  'invite',
  'agency',
  'brand',
  'vsSugo',
  'sugoAlt',
  'flirtChat',
  'intimateChat',
  'newApp',
];

const COIN_TOPIC_SET = new Set(COIN_LANDING_TOPICS);
const GROWTH_TOPIC_SET = new Set(GROWTH_CALL_TOPICS);
const HELP_TOPIC_SET = new Set(['howToUseSigo', 'howToCallSigo', 'howToTranslateSigo', 'howToBuyCoins', 'safetyCenter', 'sigoWiki']);
const NEW_WAVE_TOPIC_SET = new Set([
  ...LANGUAGE_PRACTICE_TOPICS,
  ...HOBBY_TOPICS,
  ...MISSING_ALTERNATIVE_TOPICS,
  ...VIP_TOPICS,
  ...DATING_ALT_TOPICS,
  ...RELATIONSHIP_TOPICS,
  ...MESSAGING_ALT_TOPICS,
  ...SOCIAL_ALT_TOPICS,
  ...PRIVACY_TOPICS,
]);

// Newest language-practice, hobby and alternative pages get a few guaranteed
// contextual links so the new content is not buried behind older landings.
const NEW_WAVE_GROUPS = [
  new Set(LANGUAGE_PRACTICE_TOPICS),
  new Set(HOBBY_TOPICS),
  new Set(MISSING_ALTERNATIVE_TOPICS),
  new Set(VIP_TOPICS),
  new Set(DATING_ALT_TOPICS),
  new Set(RELATIONSHIP_TOPICS),
  new Set(MESSAGING_ALT_TOPICS),
  new Set(SOCIAL_ALT_TOPICS),
  new Set(PRIVACY_TOPICS),
];

function priorityNewCards(lang, limit = 3) {
  const all = landingsForLanguage(lang.code).filter((item) => NEW_WAVE_TOPIC_SET.has(item.topic));
  const picked = [];
  for (const group of NEW_WAVE_GROUPS) {
    const next = all.find((item) => group.has(item.topic) && !picked.includes(item));
    if (next) picked.push(next);
  }
  for (const item of all) {
    if (picked.length >= limit) break;
    if (!picked.includes(item)) picked.push(item);
  }
  return picked.slice(0, limit).map((item) => ({
    href: `/${item.language}/${item.slug}/`,
    title: item.h1,
    body: trim(item.meta.description, 120),
  }));
}

// New-wave women, Africa and editorial pages get dedicated internal links so
// they are not buried beneath the older intent clusters.
function priorityWomenCards(lang, limit = 3) {
  const list = landingsForLanguage(lang.code);
  const ordered = [];
  const add = (page) => {
    if (page && !ordered.includes(page)) ordered.push(page);
  };
  for (const page of list) {
    if (page.topic && (page.topic.includes('editorial') || page.topic === 'women-earn')) add(page);
  }
  for (const page of list) {
    if (page.topic && /^women-(guide|ph|co|ve|ma)(-|$)/.test(page.topic)) add(page);
  }
  for (const page of list) {
    if (page.topic && /^women-world-/.test(page.topic)) add(page);
  }
  return ordered.slice(0, limit).map((item) => ({
    href: `/${item.language}/${item.slug}/`,
    title: item.h1,
    body: trim(item.meta.description, 120),
  }));
}

function landingCards(lang, excludeTopic = null) {
  const all = landingsForLanguage(lang.code).filter((item) => item.topic !== excludeTopic);
  const byPriority = [];
  for (const topic of CORE_LANDING_PRIORITY) {
    const page = all.find((item) => item.topic === topic);
    if (page) byPriority.push(page);
  }
  for (const page of all) {
    if (!byPriority.includes(page) && !ALT_LANDING_TOPICS.has(page.topic)) byPriority.push(page);
  }
  const alts = all.filter((item) => ALT_LANDING_TOPICS.has(item.topic));
  const coinPages = byPriority.filter((item) => COIN_TOPIC_SET.has(item.topic));
  const growthPages = byPriority.filter((item) => GROWTH_TOPIC_SET.has(item.topic));
  let chosen;
  if (excludeTopic && ALT_LANDING_TOPICS.has(excludeTopic)) {
    chosen = [...alts.slice(0, 7), ...byPriority.slice(0, 5)];
  } else if (excludeTopic && COIN_TOPIC_SET.has(excludeTopic)) {
    const rest = byPriority.filter(
      (item) => !COIN_TOPIC_SET.has(item.topic) && !GROWTH_TOPIC_SET.has(item.topic),
    );
    chosen = [...coinPages, ...growthPages.slice(0, 3), ...rest.slice(0, 7)];
  } else if (excludeTopic && GROWTH_TOPIC_SET.has(excludeTopic)) {
    const rest = byPriority.filter(
      (item) => !COIN_TOPIC_SET.has(item.topic) && !GROWTH_TOPIC_SET.has(item.topic),
    );
    chosen = [...growthPages, ...coinPages, ...rest.slice(0, 5)];
  } else if (['brand', 'vsSugo', 'sugoAlt'].includes(excludeTopic)) {
    const brandCluster = byPriority.filter((item) => ['brand', 'vsSugo', 'sugoAlt'].includes(item.topic));
    const rest = byPriority.filter((item) => !['brand', 'vsSugo', 'sugoAlt'].includes(item.topic));
    chosen = [...brandCluster, ...rest.slice(0, 7), ...alts.slice(0, 2)];
  } else if (excludeTopic && HELP_TOPIC_SET.has(excludeTopic)) {
    const helpCluster = all.filter((item) => HELP_TOPIC_SET.has(item.topic));
    const rest = byPriority.filter((item) => !HELP_TOPIC_SET.has(item.topic));
    chosen = [...helpCluster, ...rest.slice(0, 6)];
  } else {
    chosen = [
      ...byPriority.slice(0, 15),
      ...coinPages.slice(0, 3),
      ...growthPages.slice(0, 3),
    ];
  }
  const cards = chosen.map((item) => ({
    href: `/${item.language}/${item.slug}/`,
    title: item.h1,
    body: trim(item.meta.description, 120),
  }));
  const have = new Set(cards.map((card) => card.href));
  for (const card of priorityWomenCards(lang, 3)) {
    if (!have.has(card.href)) {
      have.add(card.href);
      cards.push(card);
    }
  }
  for (const card of priorityNewCards(lang, 4)) {
    if (!have.has(card.href)) {
      have.add(card.href);
      cards.push(card);
    }
  }
  return cards;
}

// ---------------------------------------------------------------------------
// Page bodies
// ---------------------------------------------------------------------------

const COIN_ICON =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v10M9.5 9.2c0-1.2 1.1-2.2 2.5-2.2s2.5 1 2.5 2.2c0 2.8-5 1.8-5 4.6 0 1.2 1.1 2.2 2.5 2.2s2.5-1 2.5-2.2"/></svg>';

function formatCoins(value) {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function renderCoins(lang) {
  const copy = COIN_COPY[lang.code];
  if (!copy) return '';
  const downloadHref = `/${lang.code}/${lang.slugs.download}/`;
  const cards = COIN_PACKAGES.map((pkg) => {
    const bonus = pkg.bonus > 0 ? escapeHtml(copy.bonus.replace('{count}', formatCoins(pkg.bonus))) : '';
    const price = `$${(pkg.priceMinor / 100).toFixed(2)}`;
    return `<article class="coin-card${pkg.highlighted ? ' is-popular' : ''}">
            ${pkg.highlighted ? `<span class="popular-tag">${escapeHtml(copy.popular)}</span>` : ''}
            <p class="coin-name">${escapeHtml(copy.names[pkg.code])}</p>
            <p class="coin-price">${price} <small>USD</small></p>
            <p class="coin-amount">${COIN_ICON}${formatCoins(pkg.total)} ${escapeHtml(copy.unit)}</p>
            <p class="coin-bonus">${bonus}</p>
            <a class="btn ${pkg.highlighted ? 'btn--primary' : 'btn--ghost'}" href="${downloadHref}">${escapeHtml(copy.buy)}</a>
          </article>`;
  }).join('\n          ');
  return `    <section class="section coins" id="coins">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(lang.labels.coins)}</p>
          <h2>${escapeHtml(copy.title)}</h2>
          <p>${escapeHtml(copy.intro)}</p>
        </div>
        <div class="coin-grid">
          ${cards}
        </div>
        <p class="coin-note">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>
          <span>${escapeHtml(copy.note)} <a href="${refundPolicyPathFor(lang.code)}">${escapeHtml(lang.labels.refunds)}</a>.</span>
        </p>
      </div>
    </section>

`;
}

function renderHome(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const launchPage = landingsForLanguage(lang.code).find((item) => item.topic === 'newApp');
  const launchLink =
    launchPage && LAUNCH_LABELS[lang.code]
      ? `<p class="hero-launch"><a href="/${launchPage.language}/${launchPage.slug}/">${escapeHtml(LAUNCH_LABELS[lang.code])} <span aria-hidden="true">→</span></a></p>`
      : '';
  const features = lang.features
    .map(
      (feature, index) => `<article class="card">
          <div class="ico">${FEATURE_ICONS[index % FEATURE_ICONS.length]}</div>
          <h3>${escapeHtml(feature.title)}</h3>
          <p>${escapeHtml(feature.body)}</p>
        </article>`,
    )
    .join('');
  const steps = lang.steps
    .map(
      (step, index) => `<li class="step">
          <span class="step-num" aria-hidden="true">${index + 1}</span>
          <div><h3>${escapeHtml(step.title)}</h3><p>${escapeHtml(step.body)}</p></div>
        </li>`,
    )
    .join('');
  const safetyItems = lang.safety.items
    .map(
      (item) => `<article class="card card--safety">
          <div class="ico">${ICONS.shield}</div>
          <h3>${escapeHtml(item.title)}</h3>
          <p>${escapeHtml(item.body)}</p>
        </article>`,
    )
    .join('');
  const chips = `<p class="hero-note">
            <span>${ICONS.check}${escapeHtml(lang.home.free)}</span>
            <span>${ICONS.check}${escapeHtml(lang.home.noFeed)}</span>
            <span>${ICONS.check}${escapeHtml(lang.home.adults)}</span>
          </p>`;
  const cards = [
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
    ...landingCards(lang),
    { href: `/${lang.code}/${lang.slugs.faq}/`, title: labels.faq, body: lang.faqPage.intro },
    BLOG_INDEXES[lang.code]
      ? { href: `/${lang.code}/${lang.slugs.blog}/`, title: labels.blog, body: labels.guidesIntro }
      : null,
  ];
  return `    <section class="page-hero">
      <div class="wrap seo-hero-grid">
        <div>
          <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(lang.home.eyebrow)}</p>
          <h1>${escapeHtml(lang.home.h1a)}<br><span class="accent">${escapeHtml(lang.home.h1b)}</span></h1>
          <p class="page-lead">${escapeHtml(lang.home.sub)}</p>
          ${chips}
          ${launchLink}
          ${storeButtons(lang)}
          <p class="hero-webapp"><a href="/app/">${escapeHtml(lang.home.webApp)} <span aria-hidden="true">→</span></a><span>${escapeHtml(lang.home.webAppNote)}</span></p>
        </div>
        <div class="seo-hero-media">
          <img class="phone-shot phone-shot--main" src="/assets/phone-discover.webp" srcset="/assets/phone-discover-300.webp 300w, /assets/phone-discover-400.webp 400w, /assets/phone-discover-640.webp 640w, /assets/phone-discover.webp 716w" sizes="(max-width: 780px) 210px, (max-width: 1020px) 240px, 300px" alt="${escapeHtml(lang.home.h1a)} ${escapeHtml(lang.home.h1b)}" width="716" height="1200" fetchpriority="high" loading="eager">
          <img class="phone-shot phone-shot--back" src="/assets/phone-chat.webp" srcset="/assets/phone-chat-300.webp 300w, /assets/phone-chat-400.webp 400w, /assets/phone-chat-640.webp 640w, /assets/phone-chat.webp 716w" sizes="(max-width: 780px) 175px, (max-width: 1020px) 200px, 238px" alt="" width="716" height="1200" loading="lazy">
        </div>
      </div>
    </section>

    <section class="section" id="features">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(labels.features)}</p>
          <h2>${escapeHtml(lang.featuresPage.h1)}</h2>
          <p>${escapeHtml(lang.featuresPage.intro)}</p>
        </div>
        <div class="feature-grid">${features}</div>
      </div>
    </section>

    <section class="section section--tight" id="how">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(labels.how)}</p>
          <h2>${escapeHtml(labels.how)}</h2>
        </div>
        <ol class="steps">${steps}</ol>
      </div>
    </section>

${renderCoins(lang)}    <section class="section section--tight" id="safety">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(lang.safety.kicker)}</p>
          <h2>${escapeHtml(lang.safety.title)}</h2>
          <p>${escapeHtml(lang.safety.intro)}</p>
        </div>
        <div class="feature-grid">${safetyItems}</div>
        <div class="safety-note">
          <div>
            <span class="badge-18">${escapeHtml(lang.safety.panelBadge)}</span>
            <h3>${escapeHtml(lang.safety.panelTitle)}</h3>
            <p>${escapeHtml(lang.safety.panelBody)}</p>
          </div>
          <ul class="check-list">${lang.safety.bullets.map((b) => `<li>${ICONS.check}${escapeHtml(b)}</li>`).join('')}</ul>
        </div>
        <p class="safety-more"><a href="${SITE.childSafety}">${escapeHtml(lang.safety.more)}</a></p>
      </div>
    </section>

    ${faqBlock(lang, lang.faqs.slice(0, 4), lang.faqPage.h1)}
    <div class="wrap"><p class="center-link"><a class="btn btn--ghost" href="/${lang.code}/${lang.slugs.faq}/">${escapeHtml(labels.readFaq)} ${ICONS.arrow}</a></p></div>

    ${relatedSection(page, cards, labels.explore)}
    ${countryGrid(lang)}
    ${cta(page)}`;
}

function renderFeatures(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const sections = lang.featuresPage.sections
    .map((section) => `<article class="prose-block"><h2>${escapeHtml(section.h)}</h2><p>${escapeHtml(section.p)}</p></article>`)
    .join('');
  const features = lang.features
    .map(
      (feature, index) => `<article class="card">
          <div class="ico">${FEATURE_ICONS[index % FEATURE_ICONS.length]}</div>
          <h3>${escapeHtml(feature.title)}</h3>
          <p>${escapeHtml(feature.body)}</p>
        </article>`,
    )
    .join('');
  const cards = [
    { href: homePath(lang), title: labels.home, body: lang.home.sub },
    { href: `/${lang.code}/${lang.slugs.faq}/`, title: labels.faq, body: lang.faqPage.intro },
    { href: `/${lang.code}/${lang.slugs.download}/`, title: labels.downloadNow, body: lang.downloadPage.intro },
    ...landingCards(lang),
  ];
  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page, [{ label: labels.features, href: page.path }])}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(labels.features)}</p>
        <h1>${escapeHtml(lang.featuresPage.h1)}</h1>
        <p class="page-lead">${escapeHtml(lang.featuresPage.intro)}</p>
        ${storeButtons(lang)}
      </div>
    </section>
    <section class="section">
      <div class="wrap prose">${sections}</div>
    </section>
    <section class="section section--tight">
      <div class="wrap">
        <div class="section-head"><p class="kicker">${escapeHtml(labels.features)}</p><h2>${escapeHtml(lang.home.h1a)} ${escapeHtml(lang.home.h1b)}</h2></div>
        <div class="feature-grid">${features}</div>
      </div>
    </section>
    ${relatedSection(page, cards)}
    ${cta(page)}`;
}

function renderFaq(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const items = [...lang.faqs, ...lang.faqPage.extra];
  const cards = [
    { href: homePath(lang), title: labels.home, body: lang.home.sub },
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
    { href: `/${lang.code}/${lang.slugs.download}/`, title: labels.downloadNow, body: lang.downloadPage.intro },
  ];
  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page, [{ label: labels.faq, href: page.path }])}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(labels.faq)}</p>
        <h1>${escapeHtml(lang.faqPage.h1)}</h1>
        <p class="page-lead">${escapeHtml(lang.faqPage.intro)}</p>
        ${storeButtons(lang)}
      </div>
    </section>
    ${faqBlock(lang, items, lang.faqPage.h1)}
    ${relatedSection(page, cards)}
    ${cta(page)}`;
}

function renderDownload(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const bullets = lang.downloadPage.bullets.map((b) => `<li>${ICONS.check}${escapeHtml(b)}</li>`).join('');
  const cards = [
    { href: homePath(lang), title: labels.home, body: lang.home.sub },
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
    { href: `/${lang.code}/${lang.slugs.faq}/`, title: labels.faq, body: lang.faqPage.intro },
  ];
  return `    <section class="page-hero">
      <div class="wrap download-hero">
        <div>
          ${crumbs(page, [{ label: labels.downloadNow, href: page.path }])}
          <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(labels.free)}</p>
          <h1>${escapeHtml(lang.downloadPage.h1)}</h1>
          <p class="page-lead">${escapeHtml(lang.downloadPage.intro)}</p>
          <ul class="check-list check-list--inline">${bullets}</ul>
          ${storeButtons(lang, { big: true })}
          <p class="hero-webapp"><a href="/app/">${escapeHtml(lang.home.webApp)} <span aria-hidden="true">→</span></a><span>${escapeHtml(lang.home.webAppNote)}</span></p>
        </div>
        <div class="download-figure" aria-hidden="true">
          <img src="/assets/phone-chat.webp" srcset="/assets/phone-chat-300.webp 300w, /assets/phone-chat-400.webp 400w, /assets/phone-chat-640.webp 640w, /assets/phone-chat.webp 716w" sizes="300px" alt="" width="716" height="1200" loading="lazy">
        </div>
      </div>
    </section>
    <section class="section section--tight">
      <div class="wrap">
        <div class="notice">
          <strong>${escapeHtml(labels.adultsOnly)}</strong>
          <p>${escapeHtml(labels.ageNote)}</p>
        </div>
      </div>
    </section>
    ${relatedSection(page, cards)}
    ${cta(page)}`;
}

function renderLanding(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const data = page.data;
  const sections = data.sections
    .map((section) => `<article class="prose-block"><h2>${escapeHtml(section.h)}</h2><p>${escapeHtml(section.p)}</p></article>`)
    .join('');
  const factChips =
    Array.isArray(data.quickFacts) && data.quickFacts.length
      ? `\n        <p class="hero-note guide-facts">${data.quickFacts
          .map((item) => `<span>${ICONS.check}${escapeHtml(item)}</span>`)
          .join('')}</p>`
      : '';
  const stepsSection =
    Array.isArray(data.steps) && data.steps.length
      ? `    <section class="section section--tight guide-section">
      <div class="wrap">
        <div class="section-head">
          ${data.stepsKicker ? `<p class="kicker">${escapeHtml(data.stepsKicker)}</p>` : ''}
          <h2>${escapeHtml(data.stepsTitle || '')}</h2>
        </div>
        <ol class="steps guide-steps">${data.steps
          .map(
            (step, index) =>
              `<li class="step"><span class="step-num" aria-hidden="true">${index + 1}</span><div><h3>${escapeHtml(step.h)}</h3><p>${escapeHtml(step.p)}</p></div></li>`,
          )
          .join('')}</ol>
      </div>
    </section>
`
      : '';
  const factsSection =
    Array.isArray(data.facts) && data.facts.length
      ? `    <section class="section section--tight guide-section">
      <div class="wrap">
        <div class="section-head"><h2>${escapeHtml(data.factsTitle || '')}</h2></div>
        <div class="feature-grid guide-facts-grid">${data.facts
          .map(
            (fact, index) =>
              `<article class="card"><div class="ico">${FEATURE_ICONS[index % FEATURE_ICONS.length]}</div><h3>${escapeHtml(fact.h)}</h3><p>${escapeHtml(fact.p)}</p></article>`,
          )
          .join('')}</div>
      </div>
    </section>
`
      : '';
  const checklistSection =
    Array.isArray(data.checklist) && data.checklist.length
      ? `    <section class="section section--tight guide-section">
      <div class="wrap">
        <div class="guide-panel">
          <h2>${escapeHtml(data.checklistTitle || '')}</h2>
          <ul class="check-list guide-checklist">${data.checklist
            .map((item) => `<li>${ICONS.check}<span>${escapeHtml(item)}</span></li>`)
            .join('')}</ul>
        </div>
      </div>
    </section>
`
      : '';
  const cards = [
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
    { href: `/${lang.code}/${lang.slugs.download}/`, title: labels.downloadNow, body: lang.downloadPage.intro },
    ...landingCards(lang, data.topic),
  ];
  const linkItems = [
    ...(Array.isArray(data.links) ? data.links : []),
    ...(COIN_LANDING_TOPICS.includes(data.topic)
      ? [{ href: refundPolicyPathFor(lang.code), label: labels.refunds }]
      : []),
  ];
  const linksSection =
    linkItems.length
      ? `    <section class="section section--tight">
      <div class="wrap">
        <h2>${escapeHtml(data.linksTitle || labels.related)}</h2>
        <p class="cluster-links">${linkItems
          .map((item) => `<a class="pill-link" href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a>`)
          .join('')}</p>
      </div>
    </section>
`
      : '';
  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page, [{ label: trim(data.h1, 56), href: page.path }])}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(labels.features)}</p>
        <h1>${escapeHtml(data.h1)}</h1>
        <p class="page-lead">${escapeHtml(data.intro)}</p>${factChips}
        ${storeButtons(lang)}
      </div>
    </section>
${stepsSection}${factsSection}${checklistSection}    <section class="section">
      <div class="wrap prose">${sections}</div>
    </section>
    ${linksSection}${faqBlock(lang, data.faqs, lang.faqPage.h1)}
    ${relatedSection(page, cards)}
    ${cta(page)}`;
}

function renderPolicy(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const copy = page.data.copy;
  const factChips = `\n        <p class="hero-note guide-facts">${copy.quickFacts
    .map((item) => `<span>${ICONS.check}${escapeHtml(item)}</span>`)
    .join('')}</p>`;
  const summaryItems = copy.summary.items
    .map((item) => `<li>${ICONS.check}<span>${escapeHtml(item)}</span></li>`)
    .join('');
  const sections = copy.sections
    .map((section) => {
      const paragraphs = section.p.map((text) => `<p>${escapeHtml(text)}</p>`).join('');
      const list =
        Array.isArray(section.list) && section.list.length
          ? `<div class="tips"><h2>${escapeHtml(section.listTitle || '')}</h2><ul class="check-list">${section.list
              .map((item) => `<li>${ICONS.check}<span>${escapeHtml(item)}</span></li>`)
              .join('')}</ul></div>`
          : '';
      return `<article class="prose-block"><h2 id="${escapeHtml(section.id)}">${escapeHtml(section.h)}</h2>${paragraphs}${list}</article>`;
    })
    .join('');
  const steps = copy.steps.items
    .map(
      (step, index) =>
        `<li class="step"><span class="step-num" aria-hidden="true">${index + 1}</span><div><h3>${escapeHtml(step.h)}</h3><p>${escapeHtml(step.p)}</p></div></li>`,
    )
    .join('');
  const coinLanding = landingsForLanguage(lang.code).find((item) => item.topic === 'coins');
  const relatedHrefs = [
    coinLanding ? `/${coinLanding.language}/${coinLanding.slug}/` : `/${lang.code}/${lang.slugs.download}/`,
    SITE.privacy,
    SITE.terms,
    SITE.support,
  ];
  const cards = copy.related.items.map((item, index) => ({
    href: relatedHrefs[index] || SITE.support,
    title: item.title,
    body: item.body,
  }));
  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page)}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(labels.refunds)}</p>
        <h1>${escapeHtml(copy.h1)}</h1>
        <p class="page-lead">${escapeHtml(copy.lead)}</p>${factChips}
        <p class="post-meta"><span>${escapeHtml(labels.updated)}: ${escapeHtml(copy.updatedLabel)}</span></p>
      </div>
    </section>
    <section class="section section--tight guide-section">
      <div class="wrap">
        <div class="guide-panel">
          <h2>${escapeHtml(copy.summary.title)}</h2>
          <ul class="check-list guide-checklist">${summaryItems}</ul>
        </div>
      </div>
    </section>
    <section class="section">
      <div class="wrap prose">${sections}</div>
    </section>
    <section class="section section--tight guide-section" id="how-to-request-steps">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(labels.how)}</p>
          <h2>${escapeHtml(copy.steps.title)}</h2>
        </div>
        <ol class="steps guide-steps">${steps}</ol>
      </div>
    </section>
    <section class="section section--tight">
      <div class="wrap">
        <div class="notice">
          <strong>${escapeHtml(copy.notice.title)}</strong>
          <p>${escapeHtml(copy.notice.body)}</p>
        </div>
      </div>
    </section>
    <section class="section section--tight">
      <div class="wrap">
        <div class="guide-panel">
          <h2>${escapeHtml(copy.contact.title)}</h2>
          <p>${escapeHtml(copy.contact.body)} <a href="mailto:${SITE.email}">${SITE.email}</a></p>
        </div>
      </div>
    </section>
    ${faqBlock(lang, copy.faqs, lang.faqPage.h1)}
    ${relatedSection(page, cards, copy.related.title)}
    ${cta(page)}`;
}

const CITY_LABELS = {
  tr: { kicker: 'Şehirler', title: '{country} şehirlerinde Sigo', intro: 'Şehrini seç ve çevrendeki yetişkinlerle özel sohbete başla.' },
  es: { kicker: 'Ciudades', title: 'Sigo en ciudades de {country}', intro: 'Elige tu ciudad y empieza una conversación privada cerca de ti.' },
  en: { kicker: 'Cities', title: 'Sigo in cities across {country}', intro: 'Pick your city and start a private conversation near you.' },
  fil: { kicker: 'Mga Lungsod', title: 'Sigo sa mga lungsod ng {country}', intro: 'Piliin ang lungsod mo at magsimula ng pribadong usapan malapit sa iyo.' },
  ar: { kicker: 'المدن', title: 'Sigo في مدن {country}', intro: 'اختر مدينتك وابدأ محادثة خاصة مع بالغين قريبين منك.' },
  pt: { kicker: 'Cidades', title: 'Sigo nas cidades do {country}', intro: 'Escolha sua cidade e comece uma conversa privada perto de você.' },
  hi: { kicker: 'शहर', title: '{country} के शहरों में Sigo', intro: 'अपना शहर चुनें और आस-पास के वयस्कों से निजी बातचीत शुरू करें।' },
  fr: { kicker: 'Villes', title: 'Sigo dans les villes de {country}', intro: 'Choisissez votre ville et commencez une conversation privée près de vous.' },
  de: { kicker: 'Städte', title: 'Sigo in Städten in {country}', intro: 'Wähle deine Stadt und starte ein privates Gespräch in deiner Nähe.' },
  ru: { kicker: 'Города', title: 'Sigo в городах: {country}', intro: 'Выберите город и начните личную беседу рядом с вами.' },
  id: { kicker: 'Kota', title: 'Sigo di kota-kota {country}', intro: 'Pilih kotamu dan mulai percakapan pribadi di sekitarmu.' },
  th: { kicker: 'เมือง', title: 'Sigo ในเมืองต่าง ๆ ของ {country}', intro: 'เลือกเมืองของคุณแล้วเริ่มบทสนทนาส่วนตัวใกล้คุณ' },
  ja: { kicker: '都市', title: '{country}の各都市でSigo', intro: '都市を選んで、近くの人と非公開の会話を始めましょう。' },
  ko: { kicker: '도시', title: '{country} 도시별 Sigo', intro: '도시를 선택하고 주변 사람과 비공개 대화를 시작하세요.' },
  zh: { kicker: '城市', title: 'Sigo 在{country}各城市', intro: '选择你的城市，开始与附近的人私密交流。' },
  ms: { kicker: 'Bandar', title: 'Sigo di bandar-bandar {country}', intro: 'Pilih bandar kamu dan mulakan perbualan peribadi berdekatan.' },
  fa: { kicker: 'شهرها', title: 'Sigo در شهرهای {country}', intro: 'شهر خود را انتخاب کنید و گفتگویی خصوصی نزدیک خود آغاز کنید.' },
};

function cityLabels(lang) {
  return CITY_LABELS[lang.code] || CITY_LABELS.en;
}

const DISTRICT_LABELS = {
  tr: { kicker: 'Mahalleler ve bölgeler', title: '{city} içindeki bölgeler', intro: 'Şehrin farklı semtlerinde Sigo ile özel sohbete başla.' },
  es: { kicker: 'Barrios y zonas', title: 'Barrios de {city}', intro: 'Empieza una conversación privada en tu barrio o zona.' },
  en: { kicker: 'Districts & areas', title: 'Neighbourhoods in {city}', intro: 'Start a private chat in a specific district or neighbourhood.' },
  fil: { kicker: 'Mga distrito at lugar', title: 'Mga lugar sa {city}', intro: 'Magsimula ng pribadong usapan sa iyong lugar.' },
  ar: { kicker: 'الأحياء والمناطق', title: 'أحياء {city}', intro: 'ابدأ محادثة خاصة في حيّك أو منطقتك.' },
  pt: { kicker: 'Bairros e regiões', title: 'Bairros de {city}', intro: 'Comece uma conversa privada no seu bairro ou região.' },
  fr: { kicker: 'Quartiers et zones', title: 'Quartiers de {city}', intro: 'Commencez une conversation privée dans votre quartier.' },
  de: { kicker: 'Stadtteile & Gebiete', title: 'Stadtteile von {city}', intro: 'Starte ein privates Gespräch in deinem Stadtteil.' },
  ru: { kicker: 'Районы и кварталы', title: 'Районы города {city}', intro: 'Начните личную беседу в своём районе.' },
  hi: { kicker: 'इलाके और क्षेत्र', title: '{city} के आस-पास के इलाके', intro: 'अपने इलाके में निजी बातचीत शुरू करें।' },
  id: { kicker: 'Distrik & kawasan', title: 'Kawasan di {city}', intro: 'Mulai percakapan pribadi di kawasanmu.' },
  th: { kicker: 'ย่านและพื้นที่', title: 'ย่านต่าง ๆ ใน {city}', intro: 'เริ่มบทสนทนาส่วนตัวในย่านของคุณ' },
  ja: { kicker: '地区・エリア', title: '{city}のエリア', intro: '自分のエリアで非公開チャットを始めましょう。' },
  ko: { kicker: '지역·동네', title: '{city} 지역별', intro: '내 동네에서 비공개 대화를 시작하세요.' },
  zh: { kicker: '街区与区域', title: '{city} 各区域', intro: '在你所在的街区开始私密聊天。' },
  ms: { kicker: 'Daerah & kawasan', title: 'Kawasan di {city}', intro: 'Mulakan perbualan peribadi di kawasan anda.' },
  fa: { kicker: 'محله‌ها و مناطق', title: 'محله‌های {city}', intro: 'در محله خود گفتگویی خصوصی شروع کنید.' },
};

function districtLabels(lang) {
  return DISTRICT_LABELS[lang.code] || DISTRICT_LABELS.en;
}

const NEIGHBORHOOD_LABELS = {
  tr: { kicker: 'Mahalleler', title: '{district} mahalleleri', intro: 'Bulunduğun mahalleyi seç ve Sigo ile hemen özel sohbete başla.' },
  en: { kicker: 'Neighbourhoods', title: 'Neighbourhoods in {district}', intro: 'Pick your neighbourhood and start a private chat right here.' },
  es: { kicker: 'Barrios', title: 'Barrios de {district}', intro: 'Elige tu barrio y empieza una conversación privada aquí mismo.' },
  fil: { kicker: 'Mga barangay at lugar', title: 'Mga lugar sa {district}', intro: 'Piliin ang iyong lugar at magsimula ng pribadong usapan dito.' },
  ar: { kicker: 'الأحياء', title: 'أحياء {district}', intro: 'اختر حيّك وابدأ محادثة خاصة هنا.' },
  pt: { kicker: 'Bairros', title: 'Bairros de {district}', intro: 'Escolha o seu bairro e comece uma conversa privada aqui.' },
  fr: { kicker: 'Quartiers', title: 'Quartiers de {district}', intro: 'Choisissez votre quartier et commencez une conversation privée ici.' },
  de: { kicker: 'Stadtteile', title: 'Stadtteile von {district}', intro: 'Wähle deinen Stadtteil und starte hier ein privates Gespräch.' },
  ru: { kicker: 'Районы', title: 'Районы {district}', intro: 'Выберите свой район и начните личную беседу прямо здесь.' },
  hi: { kicker: 'आस-पास के इलाके', title: '{district} के इलाके', intro: 'अपना इलाका चुनें और यहीं निजी बातचीत शुरू करें।' },
  id: { kicker: 'Kelurahan & kawasan', title: 'Kawasan di {district}', intro: 'Pilih kawasanmu dan mulai percakapan pribadi di sini.' },
  th: { kicker: 'ย่านใกล้เคียง', title: 'ย่านต่าง ๆ ใน {district}', intro: 'เลือกย่านของคุณแล้วเริ่มบทสนทนาส่วนตัวได้ที่นี่' },
  ja: { kicker: '近隣エリア', title: '{district}のエリア', intro: '自分のエリアを選んで、ここで非公開チャットを始めましょう。' },
  ko: { kicker: '동네', title: '{district} 동네별', intro: '내 동네를 선택하고 바로 여기서 비공개 대화를 시작하세요.' },
  zh: { kicker: '街区', title: '{district} 各街区', intro: '选择你所在的街区，就在这里开始私密聊天。' },
  ms: { kicker: 'Kawasan', title: 'Kawasan di {district}', intro: 'Pilih kawasan anda dan mulakan perbualan peribadi di sini.' },
  fa: { kicker: 'محله‌ها', title: 'محله‌های {district}', intro: 'محله خود را انتخاب کنید و همین‌جا گفتگویی خصوصی شروع کنید.' },
};

function neighborhoodLabels(lang) {
  return NEIGHBORHOOD_LABELS[lang.code] || NEIGHBORHOOD_LABELS.en;
}

function geoNoticeBlock(lang) {
  const notice = geoNotice(lang.code);
  const links = notice.links
    .map((item) => `<a class="pill-link" href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a>`)
    .join('');
  return `<div class="notice geo-notice"><p><strong>${escapeHtml(notice.title)}</strong></p><p>${escapeHtml(notice.body)}</p><p class="cluster-links">${links}</p></div>`;
}

function renderCountry(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const country = page.data;
  const sections = country.sections
    .map((section) => `<article class="prose-block"><h2>${escapeHtml(section.h)}</h2><p>${escapeHtml(section.p)}</p></article>`)
    .join('');
  const cluster = COUNTRIES.filter((c) => c.cluster === country.cluster && c.key !== country.key).map((c) => {
    const cLang = getLanguage(c.language);
    return `<a class="pill-link" href="/${c.language}/${c.slug}/" hreflang="${escapeHtml(c.hreflang)}" lang="${escapeHtml(c.language)}">${escapeHtml(cLang.nativeLabel)} · ${escapeHtml(c.name)}</a>`;
  }).join('');
  const topicLinks = countryTopicsForCountry(country.key, country.language)
    .map(
      (item) =>
        `<a class="pill-link" href="${escapeHtml(item.path)}">${escapeHtml(item.label)}</a>`,
    )
    .join('');
  const others = countriesForLanguage(lang.code).filter((c) => c.key !== country.key).map((c) => ({
    href: `/${c.language}/${c.slug}/`,
    title: c.name,
    body: trim(c.intro, 120),
  }));
  const cities = citiesForCountry(country.key);
  const cityCopy = cityLabels(lang);
  const cityCards = cities.map((city) => ({
    href: cityPath(city),
    title: city.name,
    body: trim(city.meta.description, 110),
  }));
  const cards = [
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
    { href: `/${lang.code}/${lang.slugs.download}/`, title: labels.downloadNow, body: lang.downloadPage.intro },
    ...priorityWomenCards(lang, 2),
    ...others,
  ];
  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page, [{ label: country.name, href: page.path }])}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(country.name)} · ${escapeHtml(labels.adults)}</p>
        <h1>${escapeHtml(country.h1)}</h1>
        <p class="page-lead">${escapeHtml(country.intro)}</p>
        ${geoNoticeBlock(lang)}
        ${cluster ? `<p class="cluster-links">${cluster}</p>` : ''}
        ${topicLinks ? `<p class="cluster-links">${topicLinks}</p>` : ''}
        ${storeButtons(lang)}
      </div>
    </section>
    <section class="section">
      <div class="wrap prose">${sections}</div>
    </section>
    ${faqBlock(lang, country.faqs, lang.faqPage.h1)}
    ${
      cityCards.length
        ? `<section class="section section--tight" id="cities">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(cityCopy.kicker)}</p>
          <h2>${escapeHtml(cityCopy.title.replace('{country}', country.name))}</h2>
          <p>${escapeHtml(cityCopy.intro)}</p>
        </div>
        ${linkCards(cityCards)}
      </div>
    </section>`
        : ''
    }
    ${relatedSection(page, cards)}
    ${cta(page)}`;
}

function renderCity(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const city = page.data;
  const sections = city.sections
    .map((section) => `<article class="prose-block"><h2>${escapeHtml(section.h)}</h2><p>${escapeHtml(section.p)}</p></article>`)
    .join('');
  const countryHref = `/${lang.code}/${city.countrySlug}/`;
  const siblings = citiesForCountry(city.countryKey).filter((item) => item.key !== city.key);
  const siblingLinks = siblings
    .map(
      (item) =>
        `<a class="pill-link" href="${cityPath(item)}">${escapeHtml(item.name)}</a>`,
    )
    .join('');
  const parentCountry = COUNTRIES.find((country) => country.key === city.countryKey);
  const localLinks = localIntentsForSource('city', city.key, city.language)
    .map((item) => `<a class="pill-link" href="${escapeHtml(item.path)}">${escapeHtml(item.topicLabel)}</a>`)
    .join('');
  const districts = districtsForCity(city.cityKey, city.language);
  const districtCopy = districtLabels(lang);
  const districtCards = districts.map((district) => ({
    href: districtPath(district),
    title: district.name,
    body: trim(district.meta.description, 110),
  }));
  const cards = [
    {
      href: countryHref,
      title: city.countryName,
      body: trim(parentCountry?.intro || city.countryName, 120),
    },
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
    { href: `/${lang.code}/${lang.slugs.download}/`, title: labels.downloadNow, body: lang.downloadPage.intro },
    ...priorityWomenCards(lang, 2),
    ...siblings.slice(0, 3).map((item) => ({
      href: cityPath(item),
      title: item.name,
      body: trim(item.meta.description, 110),
    })),
  ];
  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page)}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(city.name)} · ${escapeHtml(city.countryName)} · ${escapeHtml(labels.adults)}</p>
        <h1>${escapeHtml(city.h1)}</h1>
        <p class="page-lead">${escapeHtml(city.intro)}</p>
        ${geoNoticeBlock(lang)}
        <p class="cluster-links"><a class="pill-link" href="${countryHref}">${escapeHtml(city.countryName)}</a>${siblingLinks}${localLinks}</p>
        ${storeButtons(lang)}
      </div>
    </section>
    <section class="section">
      <div class="wrap prose">${sections}</div>
    </section>
    ${faqBlock(lang, city.faqs, lang.faqPage.h1)}
    ${
      districtCards.length
        ? `<section class="section section--tight" id="districts">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(districtCopy.kicker)}</p>
          <h2>${escapeHtml(districtCopy.title.replace('{city}', city.name))}</h2>
          <p>${escapeHtml(districtCopy.intro)}</p>
        </div>
        ${linkCards(districtCards)}
      </div>
    </section>`
        : ''
    }
    ${relatedSection(page, cards)}
    ${cta(page)}`;
}

function renderDistrict(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const district = page.data;
  const sections = district.sections
    .map((section) => `<article class="prose-block"><h2>${escapeHtml(section.h)}</h2><p>${escapeHtml(section.p)}</p></article>`)
    .join('');
  const countryHref = `/${lang.code}/${district.countrySlug}/`;
  const cityHref = `/${lang.code}/${district.countrySlug}/${district.citySlug}/`;
  const siblings = districtsForCity(district.cityKey).filter((item) => item.key !== district.key);
  const siblingLinks = siblings
    .map((item) => `<a class="pill-link" href="${districtPath(item)}">${escapeHtml(item.name)}</a>`)
    .join('');
  const parentCity = CITIES.find((city) => city.key === district.cityKey);
  const localLinks = localIntentsForSource('district', district.key, district.language)
    .map((item) => `<a class="pill-link" href="${escapeHtml(item.path)}">${escapeHtml(item.topicLabel)}</a>`)
    .join('');
  const neighborhoods = neighborhoodsForDistrict(district, district.language);
  const neighborhoodCopy = neighborhoodLabels(lang);
  const neighborhoodCards = neighborhoods.map((item) => ({
    href: neighborhoodPath(item),
    title: item.name,
    body: trim(item.meta.description, 110),
  }));
  const cards = [
    {
      href: cityHref,
      title: district.cityName,
      body: trim(parentCity?.intro || district.cityName, 120),
    },
    {
      href: countryHref,
      title: district.countryName,
      body: trim(COUNTRIES.find((country) => country.key === district.countryKey)?.intro || district.countryName, 120),
    },
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
    ...priorityWomenCards(lang, 2),
    ...siblings.slice(0, 3).map((item) => ({
      href: districtPath(item),
      title: item.name,
      body: trim(item.meta.description, 110),
    })),
  ];
  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page)}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(district.name)} · ${escapeHtml(district.cityName)} · ${escapeHtml(labels.adults)}</p>
        <h1>${escapeHtml(district.h1)}</h1>
        <p class="page-lead">${escapeHtml(district.intro)}</p>
        ${geoNoticeBlock(lang)}
        <p class="cluster-links"><a class="pill-link" href="${cityHref}">${escapeHtml(district.cityName)}</a><a class="pill-link" href="${countryHref}">${escapeHtml(district.countryName)}</a>${siblingLinks}${localLinks}</p>
        ${storeButtons(lang)}
      </div>
    </section>
    <section class="section">
      <div class="wrap prose">${sections}</div>
    </section>
    ${faqBlock(lang, district.faqs, lang.faqPage.h1)}
    ${
      neighborhoodCards.length
        ? `<section class="section section--tight" id="neighborhoods">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(neighborhoodCopy.kicker)}</p>
          <h2>${escapeHtml(neighborhoodCopy.title.replace('{district}', district.name))}</h2>
          <p>${escapeHtml(neighborhoodCopy.intro)}</p>
        </div>
        ${linkCards(neighborhoodCards)}
      </div>
    </section>`
        : ''
    }
    ${relatedSection(page, cards)}
    ${cta(page)}`;
}

function renderNeighborhood(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const hood = page.data;
  const sections = hood.sections
    .map((section) => `<article class="prose-block"><h2>${escapeHtml(section.h)}</h2><p>${escapeHtml(section.p)}</p></article>`)
    .join('');
  const countryHref = `/${lang.code}/${hood.countrySlug}/`;
  const cityHref = `/${lang.code}/${hood.countrySlug}/${hood.citySlug}/`;
  const districtHref = `/${lang.code}/${hood.countrySlug}/${hood.citySlug}/${hood.districtSlug}/`;
  const siblings = neighborhoodsForDistrict(
    { districtKey: hood.districtKey },
    hood.language,
  ).filter((item) => item.key !== hood.key && item.districtSlug === hood.districtSlug);
  const siblingLinks = siblings
    .map((item) => `<a class="pill-link" href="${neighborhoodPath(item)}">${escapeHtml(item.name)}</a>`)
    .join('');
  const parentDistrict = DISTRICTS.find((item) => item.districtKey === hood.districtKey);
  const parentCity = CITIES.find((city) => city.key === hood.cityKey);
  const localLinks = localIntentsForSource('neighborhood', hood.key, hood.language)
    .map((item) => `<a class="pill-link" href="${escapeHtml(item.path)}">${escapeHtml(item.topicLabel)}</a>`)
    .join('');
  const cards = [
    {
      href: districtHref,
      title: hood.districtName,
      body: trim(parentDistrict?.intro || hood.districtName, 120),
    },
    {
      href: cityHref,
      title: hood.cityName,
      body: trim(parentCity?.intro || hood.cityName, 120),
    },
    {
      href: countryHref,
      title: hood.countryName,
      body: trim(COUNTRIES.find((country) => country.key === hood.countryKey)?.intro || hood.countryName, 120),
    },
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
    ...priorityWomenCards(lang, 2),
    ...siblings.slice(0, 3).map((item) => ({
      href: neighborhoodPath(item),
      title: item.name,
      body: trim(item.meta.description, 110),
    })),
  ];
  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page)}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(hood.name)} · ${escapeHtml(hood.districtName)} · ${escapeHtml(hood.cityName)} · ${escapeHtml(labels.adults)}</p>
        <h1>${escapeHtml(hood.h1)}</h1>
        <p class="page-lead">${escapeHtml(hood.intro)}</p>
        ${geoNoticeBlock(lang)}
        <p class="cluster-links"><a class="pill-link" href="${districtHref}">${escapeHtml(hood.districtName)}</a><a class="pill-link" href="${cityHref}">${escapeHtml(hood.cityName)}</a><a class="pill-link" href="${countryHref}">${escapeHtml(hood.countryName)}</a>${siblingLinks}${localLinks}</p>
        ${storeButtons(lang)}
      </div>
    </section>
    <section class="section">
      <div class="wrap prose">${sections}</div>
    </section>
    ${faqBlock(lang, hood.faqs, lang.faqPage.h1)}
    ${relatedSection(page, cards)}
    ${cta(page)}`;
}


function renderIdentity(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const data = page.data;
  const copy = IDENTITY_COPY[lang.code];
  const sections = data.sections
    .map((section) => `<article class="prose-block"><h2>${escapeHtml(section.h)}</h2><p>${escapeHtml(section.p)}</p></article>`)
    .join('');
  const facts = data.quickFacts.map((item) => `<span>${ICONS.check}${escapeHtml(item)}</span>`).join('');
  const seen = new Set();
  const trailLinks = data.trail
    .map((item) => {
      if (seen.has(item.href)) return '';
      seen.add(item.href);
      return `<a class="pill-link" href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a>`;
    })
    .join('');
  const placeLinks = data.placeLinks
    .filter((item) => {
      if (seen.has(item.href)) return false;
      seen.add(item.href);
      return true;
    })
    .map((item) => `<a class="pill-link" href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a>`)
    .join('');
  const identityLinks = data.identityLinks
    .map((item) => `<a class="pill-link" href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a>`)
    .join('');
  const placeLabel =
    data.kind === 'hub'
      ? ''
      : data.kind === 'country'
        ? data.countryName
        : `${data.cityName}, ${data.countryName}`;
  const eyebrow = `${copy.kicker}${placeLabel ? ` · ${placeLabel}` : ''} · ${labels.adults}`;
  const cards = [
    ...data.related.map((item) => ({ href: item.href, title: item.label, body: item.body })),
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
    { href: `/${lang.code}/${lang.slugs.download}/`, title: labels.downloadNow, body: lang.downloadPage.intro },
  ].slice(0, 6);
  const countriesSection =
    data.kind === 'hub' && data.placeLinks.length
      ? `    <section class="section section--tight" id="countries">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(copy.kicker)}</p>
          <h2>${escapeHtml(copy.labels.countriesTitle)}</h2>
        </div>
        ${linkCards(data.placeLinks.map((item) => ({ href: item.href, title: item.label, body: item.body || item.label })))}
      </div>
    </section>
`
      : '';
  const citiesSection =
    data.kind === 'country' && data.cityCards.length
      ? `    <section class="section section--tight" id="cities">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(copy.kicker)}</p>
          <h2>${escapeHtml(copy.labels.citiesTitle.replace('{country}', data.countryName))}</h2>
        </div>
        ${linkCards(data.cityCards)}
      </div>
    </section>
`
      : '';
  const identitySection = identityLinks
    ? `    <section class="section section--tight" id="identity-categories">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(copy.kicker)}</p>
          <h2>${escapeHtml(copy.labels.identitiesTitle)}</h2>
        </div>
        <p class="cluster-links">${identityLinks}</p>
      </div>
    </section>
`
    : '';
  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page)}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(eyebrow)}</p>
        <h1>${escapeHtml(data.h1)}</h1>
        <p class="page-lead">${escapeHtml(data.intro)}</p>
        <p class="hero-note guide-facts">${facts}</p>
        ${data.kind === 'hub' ? '' : geoNoticeBlock(lang)}
        ${trailLinks || placeLinks ? `<p class="cluster-links">${trailLinks}${placeLinks}</p>` : ''}
        ${storeButtons(lang, { big: true })}
      </div>
    </section>
    <section class="section">
      <div class="wrap prose">${sections}</div>
    </section>
${countriesSection}${citiesSection}${identitySection}    ${faqBlock(lang, data.faqs, lang.faqPage.h1)}
    ${relatedSection(page, cards)}
    ${cta(page)}`;
}

function renderLocalIntent(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const data = page.data;
  const sections = data.sections
    .map((section) => `<article class="prose-block"><h2>${escapeHtml(section.h)}</h2><p>${escapeHtml(section.p)}</p></article>`)
    .join('');
  const trailLinks = data.trail
    .map((item) => `<a class="pill-link" href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a>`)
    .join('');
  const topicSiblings = localIntentsForSource(data.kind, data.sourceKey, data.language)
    .filter((item) => item.path !== data.path)
    .map((item) => `<a class="pill-link" href="${escapeHtml(item.path)}">${escapeHtml(item.topicLabel)}</a>`)
    .join('');
  const cards = [
    ...data.related.map((item) => ({ href: item.href, title: item.label, body: item.body })),
    ...priorityWomenCards(lang, 1),
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
    { href: `/${lang.code}/${lang.slugs.download}/`, title: labels.downloadNow, body: lang.downloadPage.intro },
  ].slice(0, 6);
  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page)}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(data.topicLabel)} · ${escapeHtml(data.name)} · ${escapeHtml(labels.adults)}</p>
        <h1>${escapeHtml(data.h1)}</h1>
        <p class="page-lead">${escapeHtml(data.intro)}</p>
        ${geoNoticeBlock(lang)}
        <p class="cluster-links">${trailLinks}${topicSiblings}</p>
        ${storeButtons(lang)}
      </div>
    </section>
    <section class="section">
      <div class="wrap prose">${sections}</div>
    </section>
    ${faqBlock(lang, data.faqs, lang.faqPage.h1)}
    ${relatedSection(page, cards)}
    ${cta(page)}`;
}

function renderCountryTopic(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const data = page.data;
  const sections = data.sections
    .map((section) => `<article class="prose-block"><h2>${escapeHtml(section.h)}</h2><p>${escapeHtml(section.p)}</p></article>`)
    .join('');
  const countryHref = `/${lang.code}/${data.countrySlug}/`;
  const topicSiblings = countryTopicsForCountry(data.countryKey, data.language)
    .filter((item) => item.path !== data.path)
    .map(
      (item) =>
        `<a class="pill-link" href="${escapeHtml(item.path)}">${escapeHtml(item.label)}</a>`,
    )
    .join('');
  const cards = [
    ...data.related.map((item) => ({ href: item.href, title: item.label, body: item.body })),
    ...priorityWomenCards(lang, 1),
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
    { href: `/${lang.code}/${lang.slugs.download}/`, title: labels.downloadNow, body: lang.downloadPage.intro },
  ].slice(0, 6);
  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page)}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(data.label)} · ${escapeHtml(data.countryName)} · ${escapeHtml(labels.adults)}</p>
        <h1>${escapeHtml(data.h1)}</h1>
        <p class="page-lead">${escapeHtml(data.intro)}</p>
        ${geoNoticeBlock(lang)}
        <p class="cluster-links"><a class="pill-link" href="${escapeHtml(countryHref)}">${escapeHtml(data.countryName)}</a>${topicSiblings}</p>
        ${storeButtons(lang)}
      </div>
    </section>
    <section class="section">
      <div class="wrap prose">${sections}</div>
    </section>
    ${faqBlock(lang, data.faqs, lang.faqPage.h1)}
    ${relatedSection(page, cards)}
    ${cta(page)}`;
}

const WORLD_FORMATTERS = new Map();

function worldFormatter(kind, locale, tz) {
  const key = `${kind}|${locale}|${tz}`;
  if (WORLD_FORMATTERS.has(key)) return WORLD_FORMATTERS.get(key);
  let formatter = null;
  try {
    const options =
      kind === 'clock'
        ? { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }
        : kind === 'date'
          ? { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }
          : { timeZone: tz, timeZoneName: 'shortOffset' };
    formatter = new Intl.DateTimeFormat(locale, options);
  } catch {
    formatter = null;
  }
  WORLD_FORMATTERS.set(key, formatter);
  return formatter;
}

function previewClock(locale, tz, now) {
  const formatter = worldFormatter('clock', locale, tz);
  try {
    return formatter ? formatter.format(now) : '--:--:--';
  } catch {
    return '--:--:--';
  }
}

function previewDate(locale, tz, now) {
  const formatter = worldFormatter('date', locale, tz);
  try {
    return formatter ? formatter.format(now) : '';
  } catch {
    return '';
  }
}

function previewOffset(locale, tz, now) {
  const formatter = worldFormatter('offset', locale, tz);
  try {
    const part = formatter ? formatter.formatToParts(now).find((item) => item.type === 'timeZoneName') : null;
    return part?.value || '';
  } catch {
    return '';
  }
}

function worldName(langCode, country) {
  const names = WORLD_TIME_NAMES[langCode] || WORLD_TIME_NAMES.en;
  return names[country.iso] || country.slug;
}

function fillFactCopy(text, vars) {
  return String(text).replace(/\{(\w+)\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? vars[key] : match,
  );
}

function worldFaqs(items, vars) {
  return items.map(([q, a]) => ({
    q: fillWorldCopy(q, vars),
    a: fillWorldCopy(a, vars),
  }));
}

function worldCard(
  lang,
  now,
  { name, city, tz, iso = '', href = '', hreflang = '', langCode = lang.code, dir = lang.dir, featured = false, showDate = false },
) {
  const locale = lang.storeLocale;
  const cls = `world-card${featured ? ' world-card--featured' : ''}${href ? '' : ' world-card--static'}`;
  const inner = `<span class="world-card-head"><strong>${escapeHtml(name)}</strong>${iso ? `<span class="world-iso" aria-hidden="true">${escapeHtml(iso)}</span>` : ''}</span>
          <span class="world-card-city">${escapeHtml(city)}</span>
          <span class="world-card-time" data-clock-zone="${escapeHtml(tz)}">${escapeHtml(previewClock(locale, tz, now))}</span>
          ${showDate ? `<span class="world-card-date" data-clock-date-zone="${escapeHtml(tz)}">${escapeHtml(previewDate(locale, tz, now))}</span>` : ''}
          <span class="world-card-zone"><span>${escapeHtml(tz)}</span>${showDate ? ` · <span data-clock-offset="${escapeHtml(tz)}">${escapeHtml(previewOffset(locale, tz, now))}</span>` : ''}</span>`;
  if (href) {
    return `<a class="${cls}" href="${escapeHtml(href)}" hreflang="${escapeHtml(hreflang)}" lang="${escapeHtml(langCode)}" dir="${escapeHtml(dir)}">
          ${inner}
        </a>`;
  }
  return `<div class="${cls}">
          ${inner}
        </div>`;
}

function worldHubClocks(lang, copy, now) {
  const locale = lang.storeLocale;
  return `<div class="world-hero-clocks">
        <div class="world-now-card">
          <span class="world-live-badge"><span class="world-live-dot" aria-hidden="true"></span>${escapeHtml(copy.hub.localLabel)}</span>
          <strong class="world-big-time" data-local-clock>${escapeHtml(previewClock(locale, 'UTC', now))}</strong>
          <span class="world-big-date" data-local-date>${escapeHtml(previewDate(locale, 'UTC', now))}</span>
          <span class="world-zone-meta" data-local-zone>${escapeHtml(copy.ui.updatedLive)}</span>
        </div>
        <div class="world-now-card">
          <span class="world-live-badge"><span class="world-live-dot" aria-hidden="true"></span>${escapeHtml(copy.ui.liveLabel)} · ${escapeHtml(copy.hub.utcLabel)}</span>
          <strong class="world-big-time" data-clock-zone="UTC">${escapeHtml(previewClock(locale, 'UTC', now))}</strong>
          <span class="world-big-date" data-clock-date-zone="UTC">${escapeHtml(previewDate(locale, 'UTC', now))}</span>
          <span class="world-zone-meta"><span>UTC</span> · <span data-clock-offset="UTC">${escapeHtml(previewOffset(locale, 'UTC', now))}</span></span>
        </div>
      </div>`;
}

function worldCountryClock(lang, copy, country, vars, now) {
  const locale = lang.storeLocale;
  const primary = country.zones[0];
  return `<div class="world-big-clock">
        <p class="world-clock-label">${escapeHtml(fillWorldCopy(copy.country.clockLabel, vars))}</p>
        <span class="world-live-badge"><span class="world-live-dot" aria-hidden="true"></span>${escapeHtml(copy.ui.liveLabel)}</span>
        <strong class="world-big-time" data-clock-zone="${escapeHtml(primary.tz)}">${escapeHtml(previewClock(locale, primary.tz, now))}</strong>
        <span class="world-big-date" data-clock-date-zone="${escapeHtml(primary.tz)}">${escapeHtml(previewDate(locale, primary.tz, now))}</span>
        <span class="world-zone-meta"><span>${escapeHtml(copy.ui.timeZone)}: ${escapeHtml(primary.tz)}</span> · <span>${escapeHtml(primary.city)}</span> · <span data-clock-offset="${escapeHtml(primary.tz)}">${escapeHtml(previewOffset(locale, primary.tz, now))}</span></span>
        <span class="world-live-note">${escapeHtml(copy.ui.updatedLive)}</span>
      </div>`;
}

function renderWorldHub(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const copy = page.data.copy;
  const ui = copy.ui;
  const locale = lang.storeLocale;
  const now = new Date();
  const sections = copy.hub.sections
    .map(([h, p]) => `<article class="prose-block"><h2>${escapeHtml(h)}</h2><p>${escapeHtml(p)}</p></article>`)
    .join('');
  const featuredCards = WORLD_TIME_FEATURED.map((slug) => {
    const country = WORLD_TIME_BY_SLUG.get(slug);
    if (!country) return '';
    return worldCard(lang, now, {
      name: worldName(lang.code, country),
      city: country.zones[0].city,
      tz: country.zones[0].tz,
      iso: country.iso,
      href: worldCountryPath(lang, country.slug),
      hreflang: lang.hreflang,
      featured: true,
      showDate: true,
    });
  });
  const extras = WORLD_TIME_HUB_EXTRAS.map((item) =>
    worldCard(lang, now, {
      name: item.names[lang.code] || item.names.en,
      city: item.city,
      tz: item.tz,
      featured: true,
      showDate: true,
    }),
  );
  const directoryCards = WORLD_TIME_COUNTRIES.map((country) =>
    worldCard(lang, now, {
      name: worldName(lang.code, country),
      city: country.zones[0].city,
      tz: country.zones[0].tz,
      iso: country.iso,
      href: worldCountryPath(lang, country.slug),
      hreflang: lang.hreflang,
    }),
  );
  const faqs = worldFaqs(copy.hub.faqs, {});
  const cards = [
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
    { href: `/${lang.code}/${lang.slugs.download}/`, title: labels.downloadNow, body: lang.downloadPage.intro },
    ...priorityWomenCards(lang, 4),
    ...landingCards(lang).slice(0, 8),
  ];
  return `    <section class="page-hero world-hero">
      <div class="wrap">
        ${crumbs(page)}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(ui.worldClock)}</p>
        <h1>${escapeHtml(copy.hub.h1)}</h1>
        <p class="page-lead">${escapeHtml(copy.hub.intro)}</p>
        ${worldHubClocks(lang, copy, now)}
        ${storeButtons(lang, { big: true })}
      </div>
    </section>
    <section class="section">
      <div class="wrap prose">${sections}</div>
    </section>
    <section class="section section--tight" id="live-clocks">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(copy.ui.liveLabel)}</p>
          <h2>${escapeHtml(copy.hub.featuredTitle)}</h2>
          <p>${escapeHtml(copy.hub.featuredIntro)}</p>
        </div>
        <div class="world-grid world-grid--featured">${[...featuredCards, ...extras].join('')}</div>
      </div>
    </section>
    <section class="section" id="countries">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(ui.worldClock)}</p>
          <h2>${escapeHtml(copy.hub.directoryTitle)}</h2>
          <p>${escapeHtml(copy.hub.directoryIntro)}</p>
        </div>
        <div class="world-grid world-grid--directory">${directoryCards.join('')}</div>
      </div>
    </section>
    ${faqBlock(lang, faqs, lang.faqPage.h1)}
    ${relatedSection(page, cards)}
    ${cta(page)}`;
}

function renderWorldCountry(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const data = page.data;
  const copy = data.copy;
  const ui = copy.ui;
  const country = data.country;
  const vars = data.vars;
  const now = new Date();
  const facts = WORLD_TIME_FACTS[country.slug] || null;
  const factCopy = WORLD_TIME_FACT_COPY[lang.code] || WORLD_TIME_FACT_COPY.en;
  const factVars = facts
    ? {
        country: data.name,
        city: vars.city,
        zone: vars.zone,
        capital: facts.capital,
        currency: facts.currency,
        calling: facts.calling,
        region: factCopy.regions[facts.region] || facts.region,
        zones: String(country.zones.length),
      }
    : null;
  const sections = copy.country.sections
    .map(
      ([h, p]) =>
        `<article class="prose-block"><h2>${escapeHtml(fillWorldCopy(h, vars))}</h2><p>${escapeHtml(fillWorldCopy(p, vars))}</p></article>`,
    )
    .join('');
  const extraSections =
    facts && factVars
      ? factCopy.sections
          .map(
            ([h, p]) =>
              `<article class="prose-block"><h2>${escapeHtml(fillFactCopy(h, factVars))}</h2><p>${escapeHtml(fillFactCopy(p, factVars))}</p></article>`,
          )
          .join('')
      : '';
  const factsSection =
    facts && factVars
      ? `<section class="section section--tight" id="key-facts">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(ui.worldClock)}</p>
          <h2>${escapeHtml(fillFactCopy(factCopy.factsTitle, factVars))}</h2>
        </div>
        <div class="feature-grid">${[
          [factCopy.capital, facts.capital],
          [factCopy.currency, facts.currency],
          [factCopy.calling, facts.calling],
          [factCopy.region, factVars.region],
          [factCopy.zoneLabel, `${vars.zone} · ${vars.city}`],
        ]
          .map(
            ([label, value], index) =>
              `<article class="card"><div class="ico">${FEATURE_ICONS[index % FEATURE_ICONS.length]}</div><h3>${escapeHtml(label)}</h3><p>${escapeHtml(value)}</p></article>`,
          )
          .join('')}</div>
      </div>
    </section>`
      : '';
  const zonesSection =
    country.zones.length > 1
      ? `<section class="section section--tight" id="zones">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(copy.ui.liveLabel)}</p>
          <h2>${escapeHtml(fillWorldCopy(copy.country.otherZonesTitle, vars))}</h2>
        </div>
        <div class="world-grid world-grid--zones">${country.zones
          .map((zone) =>
            worldCard(lang, now, {
              name: zone.city,
              city: zone.tz,
              tz: zone.tz,
              showDate: true,
            }),
          )
          .join('')}</div>
      </div>
    </section>`
      : '';
  const langLinks = LANGUAGES.filter((item) => item.code !== lang.code)
    .map(
      (item) =>
        `<a class="pill-link" href="${escapeHtml(languageSwitchPath(page, item.code))}" hreflang="${escapeHtml(item.hreflang)}" lang="${escapeHtml(item.code)}" dir="${escapeHtml(item.dir)}">${escapeHtml(item.nativeLabel)}</a>`,
    )
    .join('');
  const otherFeatured = WORLD_TIME_FEATURED.filter((slug) => slug !== country.slug)
    .slice(0, 12)
    .map((slug) => {
      const item = WORLD_TIME_BY_SLUG.get(slug);
      if (!item) return '';
      return worldCard(lang, now, {
        name: worldName(lang.code, item),
        city: item.zones[0].city,
        tz: item.zones[0].tz,
        iso: item.iso,
        href: worldCountryPath(lang, item.slug),
        hreflang: lang.hreflang,
      });
    })
    .join('');
  const faqs = worldFaqs(copy.country.faqs, vars);
  const cards = [
    { href: worldHubPath(lang), title: ui.worldClock, body: ui.allCountries },
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
    ...priorityWomenCards(lang, 3),
    ...landingCards(lang).slice(0, 6),
  ];
  return `    <section class="page-hero world-hero world-hero--country">
      <div class="wrap">
        ${crumbs(page)}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(data.name)} · ${escapeHtml(ui.worldClock)}</p>
        <h1>${escapeHtml(page.h1)}</h1>
        ${worldCountryClock(lang, copy, country, vars, now)}
        <p class="page-lead">${escapeHtml(fillWorldCopy(copy.country.intro, vars))}</p>
        <p class="cluster-links cluster-links--langs">${langLinks}</p>
        ${storeButtons(lang, { big: true })}
      </div>
    </section>
    <section class="section">
      <div class="wrap prose">${sections}${extraSections}</div>
    </section>
    ${factsSection}
    ${zonesSection}
    ${faqBlock(lang, faqs, lang.faqPage.h1)}
    <section class="section section--tight" id="more-countries">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(ui.worldClock)}</p>
          <h2>${escapeHtml(ui.otherCountries)}</h2>
        </div>
        <div class="world-grid world-grid--compact">${otherFeatured}</div>
        <p class="center-link"><a class="btn btn--ghost" href="${escapeHtml(worldHubPath(lang))}">${escapeHtml(ui.allCountries)} ${ICONS.arrow}</a></p>
      </div>
    </section>
    ${relatedSection(page, cards)}
    ${cta(page)}`;
}

function formatDate(page, value) {
  try {
    const date = new Date(`${value}T12:00:00Z`);
    return new Intl.DateTimeFormat(page.lang.storeLocale, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(date);
  } catch {
    return value;
  }
}

function renderBlogIndex(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const index = page.data;
  const posts = postsForLanguage(lang.code);
  const cards = posts
    .map(
      (post) => `<a class="blog-card" href="/${lang.code}/${lang.slugs.blog}/${post.slug}/">
          <span class="blog-meta">${escapeHtml(formatDate(page, post.date))} · ${Math.max(3, Math.round(post.sections.reduce((n, s) => n + s.p.split(/\s+/).length, 0) / 200))} ${escapeHtml(labels.minRead)}</span>
          <h3>${escapeHtml(post.title)}</h3>
          <p>${escapeHtml(post.description)}</p>
          <span class="link-card-arrow" aria-hidden="true">${ICONS.arrow}</span>
        </a>`,
    )
    .join('');
  const related = [
    { href: homePath(lang), title: labels.home, body: lang.home.sub },
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
    { href: `/${lang.code}/${lang.slugs.download}/`, title: labels.downloadNow, body: lang.downloadPage.intro },
  ];
  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page, [{ label: labels.blog, href: page.path }])}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(labels.blog)}</p>
        <h1>${escapeHtml(index.h1)}</h1>
        <p class="page-lead">${escapeHtml(index.intro)}</p>
        ${storeButtons(lang)}
      </div>
    </section>
    <section class="section">
      <div class="wrap">
        <div class="section-head"><p class="kicker">${escapeHtml(labels.guidesTitle)}</p><h2>${escapeHtml(labels.guidesTitle)}</h2><p>${escapeHtml(labels.guidesIntro)}</p></div>
        <div class="blog-grid">${cards}</div>
      </div>
    </section>
    ${relatedSection(page, related)}
    ${cta(page)}`;
}

const ARTICLE_CAPTIONS = {
  en: 'Sigo Chat app — private conversations and nearby discovery, no public feed.',
  tr: 'Sigo Chat uygulaması — özel sohbetler ve yakınındaki profiller, herkese açık akış yok.',
  es: 'App Sigo Chat: conversaciones privadas y perfiles cercanos, sin feed público.',
  ar: 'تطبيق Sigo Chat: محادثات خاصة واكتشاف ملفات قريبة دون خلاصة عامة.',
  fil: 'Sigo Chat app — pribadong usapan at malalapit na profile, walang public feed.',
  pt: 'App Sigo Chat: conversas privadas e perfis próximos, sem feed público.',
  fr: 'Application Sigo Chat : conversations privées et profils à proximité, sans fil public.',
  de: 'Sigo Chat App: private Gespräche und Profile in der Nähe, ohne öffentlichen Feed.',
  ru: 'Приложение Sigo Chat: личные беседы и анкеты рядом, без публичной ленты.',
  hi: 'Sigo Chat ऐप — निजी बातचीत और आस-पास की प्रोफ़ाइलें, कोई पब्लिक फ़ीड नहीं।',
  id: 'Aplikasi Sigo Chat — obrolan pribadi dan profil di sekitar, tanpa feed publik.',
  th: 'แอป Sigo Chat — แชตส่วนตัวและโปรไฟล์ใกล้คุณ ไม่มีฟีดสาธารณะ',
  ja: 'Sigo Chat アプリ — 公開フィードなしのプライベートチャットと近くのプロフィール。',
  ko: 'Sigo Chat 앱 — 공개 피드 없는 비공개 대화와 주변 프로필.',
  zh: 'Sigo Chat 应用——私密聊天与附近资料，没有公开动态。',
  ms: 'Aplikasi Sigo Chat — sembang peribadi dan profil berdekatan, tanpa suapan awam.',
  fa: 'اپلیکیشن Sigo Chat — گفتگوهای خصوصی و پروفایل‌های نزدیک، بدون فید عمومی.',
};

function renderPost(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const post = page.data;
  const showcaseCopy = SHOWCASE_LABELS[lang.code] || SHOWCASE_LABELS.en;
  const figureImage = APP_IMAGES.find((image) => image.key === 'chat') || APP_IMAGES[0];
  const articleFigure = `<figure class="article-figure">
            <img src="${figureImage.src}" alt="${escapeHtml(showcaseCopy[figureImage.key])}" width="${figureImage.width}" height="${figureImage.height}" loading="lazy" decoding="async">
            <figcaption>${escapeHtml(ARTICLE_CAPTIONS[lang.code] || ARTICLE_CAPTIONS.en)}</figcaption>
          </figure>`;
  const sections = post.sections
    .map(
      (section, index) =>
        `<article class="prose-block"><h2>${escapeHtml(section.h)}</h2><p>${escapeHtml(section.p)}</p></article>${index === 0 ? articleFigure : ''}`,
    )
    .join('');
  const tips = post.tips.map((tip) => `<li>${ICONS.check}${escapeHtml(tip)}</li>`).join('');
  const worldLinks =
    post.topic === 'world-guide'
      ? `<div class="tips country-links"><h2>${escapeHtml(labels.countryPages)}</h2><p class="cluster-link-list">${countriesForLanguage(lang.code)
          .map(
            (country) =>
              `<a href="/${country.language}/${country.slug}/" hreflang="${escapeHtml(country.hreflang)}">${escapeHtml(country.name)}</a>`,
          )
          .join('')}</p></div>`
      : '';
  const relatedPosts = postsForLanguage(lang.code)
    .filter((p) => p.key !== post.key)
    .slice(0, 3)
    .map((p) => ({
      href: `/${lang.code}/${lang.slugs.blog}/${p.slug}/`,
      title: p.title,
      body: p.description,
    }));
  const hubCards = [];
  if (post.hub?.href) {
    hubCards.push({ href: post.hub.href, title: post.hub.title, body: post.hub.body });
    if (post.hub.cityHref) {
      hubCards.push({ href: post.hub.cityHref, title: post.hub.cityTitle, body: post.hub.body });
    }
  }
  const relatedMap = {
    'agency-earn-guide': ['agency', 'earn', 'invite'],
    'coin-wallet-guide': ['coins', 'gifts', 'wallet'],
    'video-call-guide': ['video', 'safeVideoChat', 'webcamChat', 'longDistanceCall'],
    'chat-app-compare': ['sugoAlt', 'vsSugo', 'brand'],
    'brand-vs-sugo': ['sugoAlt', 'vsSugo', 'brand'],
    'brand-sugo-alt': ['vsSugo', 'sugoAlt', 'brand'],
    'brand-guide': ['brand', 'sugoAlt', 'vsSugo'],
    'brand-download': ['brand', 'sugoAlt', 'vsSugo'],
  };
  const relatedTopics = relatedMap[post.topic] || ['onlineChat', 'nightChat', 'privateMsg', 'meet'];
  const relatedLandings = landingsForLanguage(lang.code)
    .filter((item) => relatedTopics.includes(item.topic))
    .slice(0, 4)
    .map((item) => ({
      href: `/${item.language}/${item.slug}/`,
      title: item.h1,
      body: trim(item.meta.description, 120),
    }));
  const cards = [
    { href: `/${lang.code}/${lang.slugs.blog}/`, title: labels.allGuides, body: labels.guidesIntro },
    ...hubCards,
    ...relatedPosts,
    ...relatedLandings,
    { href: `/${lang.code}/${lang.slugs.features}/`, title: labels.features, body: lang.featuresPage.intro },
  ];
  return `    <section class="page-hero page-hero--article">
      <div class="wrap article-head">
        ${crumbs(page, [])}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(labels.blog)}</p>
        <h1>${escapeHtml(post.h1)}</h1>
        <p class="page-lead">${escapeHtml(post.intro)}</p>
        <p class="post-meta"><span>${escapeHtml(labels.published)}: ${escapeHtml(formatDate(page, post.date))}</span><span>${escapeHtml(labels.updated)}: ${escapeHtml(formatDate(page, post.updated || post.date))}</span><span>${Math.max(3, Math.round(post.sections.reduce((n, s) => n + s.p.split(/\s+/).length, 0) / 200))} ${escapeHtml(labels.minRead)}</span></p>
      </div>
    </section>
    <section class="section">
      <div class="wrap article-body">
        <article class="prose">${sections}
          <div class="tips"><h2>${escapeHtml(labels.explore)}</h2><ul class="check-list">${tips}</ul></div>
          ${worldLinks}
        </article>
        <aside class="article-aside">
          <h2>${escapeHtml(labels.downloadNow)}</h2>
          <p>${escapeHtml(lang.cta.body)}</p>
          ${storeButtons(lang)}
        </aside>
      </div>
    </section>
    <p class="wrap"><a class="back-link" href="/${lang.code}/${lang.slugs.blog}/">← ${escapeHtml(labels.backToGuides)}</a></p>
    ${relatedSection(page, cards)}
    ${cta(page)}`;
}

function appShowcase(page) {
  const copy = SHOWCASE_LABELS[page.lang.code] || SHOWCASE_LABELS.en;
  const figures = APP_IMAGES.map((image) => {
    const wide = image.key === 'banner' ? ' showcase-card--wide' : '';
    return `<figure class="showcase-card${wide}">
          <img src="${image.src}" alt="${escapeHtml(copy[image.key])}" width="${image.width}" height="${image.height}" loading="lazy" decoding="async">
        </figure>`;
  }).join('\n        ');
  return `<section class="section section--tight app-showcase" id="screenshots" aria-labelledby="showcase-title">
      <div class="wrap">
        <div class="showcase-head">
          <img class="showcase-logo" src="/assets/logo-mark.svg" alt="${escapeHtml(copy.logo)}" width="56" height="56">
          <div>
            <p class="eyebrow">${escapeHtml(copy.kicker)}</p>
            <h2 id="showcase-title">${escapeHtml(copy.title)}</h2>
            <p class="section-lead">${escapeHtml(copy.intro)}</p>
          </div>
        </div>
        <div class="showcase-grid">
        ${figures}
        </div>
      </div>
    </section>`;
}

function renderApply(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const program = page.program;
  const content = page.data.content;

  const programLabels = {
    agency: { en: 'Agency Program', tr: 'Ajans Programı', es: 'Programa de Agencias' },
    acquisition_agency: { en: 'User Acquisition Agency', tr: 'Kullanıcı Kazanım Ajansı' },
    creator_agency: { en: 'Creator Management Agency', tr: 'İçerik Üretici Ajansı' },
    creator: { en: 'Creator Program', tr: 'İçerik Üretici Programı' },
  };
  const programLabel = programLabels[program]?.[lang.code] || programLabels[program]?.en || 'Application';

  // Country list (249 countries)
  const countries = [
    ['AF','Afghanistan'],['AL','Albania'],['DZ','Algeria'],['AR','Argentina'],['AM','Armenia'],['AU','Australia'],['AT','Austria'],['AZ','Azerbaijan'],
    ['BH','Bahrain'],['BD','Bangladesh'],['BY','Belarus'],['BE','Belgium'],['BR','Brazil'],['BG','Bulgaria'],['CA','Canada'],['CL','Chile'],['CN','China'],
    ['CO','Colombia'],['HR','Croatia'],['CZ','Czech Republic'],['DK','Denmark'],['EG','Egypt'],['FI','Finland'],['FR','France'],['GE','Georgia'],
    ['DE','Germany'],['GR','Greece'],['HK','Hong Kong'],['HU','Hungary'],['IN','India'],['ID','Indonesia'],['IR','Iran'],['IQ','Iraq'],['IE','Ireland'],
    ['IL','Israel'],['IT','Italy'],['JP','Japan'],['JO','Jordan'],['KZ','Kazakhstan'],['KE','Kenya'],['KR','South Korea'],['KW','Kuwait'],['LV','Latvia'],
    ['LB','Lebanon'],['LT','Lithuania'],['LU','Luxembourg'],['MY','Malaysia'],['MX','Mexico'],['MA','Morocco'],['NL','Netherlands'],['NZ','New Zealand'],
    ['NG','Nigeria'],['NO','Norway'],['OM','Oman'],['PK','Pakistan'],['PH','Philippines'],['PL','Poland'],['PT','Portugal'],['QA','Qatar'],['RO','Romania'],
    ['RU','Russia'],['SA','Saudi Arabia'],['RS','Serbia'],['SG','Singapore'],['SK','Slovakia'],['ZA','South Africa'],['ES','Spain'],['SE','Sweden'],
    ['CH','Switzerland'],['TW','Taiwan'],['TH','Thailand'],['TR','Turkey'],['UA','Ukraine'],['AE','United Arab Emirates'],['GB','United Kingdom'],
    ['US','United States'],['VN','Vietnam'],
  ];

  const formHtml = `
    <form class="apply-form" id="apply-form" novalidate>
      <input type="hidden" name="program" value="${program}">
      <input type="hidden" name="website" value="" aria-hidden="true">

      <fieldset>
        <legend>Contact Information</legend>
        <div class="form-row">
          <label>Full Name *<input type="text" name="full_name" required autocomplete="name"></label>
          <label>Email *<input type="email" name="email" required autocomplete="email"></label>
        </div>
        <div class="form-row">
          <label>Phone *<input type="tel" name="phone" required autocomplete="tel" placeholder="+1 234 567 8900"></label>
          <label>Preferred Language<select name="preferred_language">
            <option value="en">English</option><option value="tr">Türkçe</option><option value="es">Español</option>
            <option value="ar">العربية</option><option value="fr">Français</option><option value="de">Deutsch</option>
            <option value="ru">Русский</option><option value="pt">Português</option><option value="zh">中文</option>
            <option value="ja">日本語</option><option value="ko">한국어</option><option value="hi">हिन्दी</option>
          </select></label>
        </div>
      </fieldset>

      <fieldset>
        <legend>Location</legend>
        <div class="form-row">
          <label>Country *<select name="country_code" required>
            <option value="">Select…</option>
            ${countries.map(([code, name]) => `<option value="${code}">${name}</option>`).join('')}
          </select></label>
          <label>City *<input type="text" name="city" required list="city-list" autocomplete="address-level2"></label>
        </div>
        <datalist id="city-list"></datalist>
      </fieldset>

      ${program !== 'creator' ? `
      <fieldset>
        <legend>Business Details</legend>
        <div class="form-row">
          <label>Company Name<input type="text" name="company_name" autocomplete="organization"></label>
          <label>Legal Name<input type="text" name="legal_name"></label>
        </div>
        <div class="form-row">
          <label>Business Type<select name="business_type">
            <option value="individual">Individual</option><option value="company">Company</option>
            <option value="network">Network</option><option value="media">Media</option><option value="other">Other</option>
          </select></label>
          <label>Website<input type="url" name="website_url" placeholder="https://"></label>
        </div>
        ${program === 'agency' || program === 'acquisition_agency' || program === 'creator_agency' ? `
        <label>Agency Model<select name="agency_model">
          <option value="acquisition">User Acquisition</option><option value="creator_management">Creator Management</option>
          <option value="both">Both</option>
        </select></label>` : ''}
      </fieldset>` : ''}

      ${program === 'creator' ? `
      <fieldset>
        <legend>About You</legend>
        <label>Experience (brief description)<textarea name="experience" rows="3"></textarea></label>
      </fieldset>` : ''}

      <fieldset>
        <label>Motivation (why do you want to join?)<textarea name="motivation" rows="3"></textarea></label>
      </fieldset>

      <fieldset class="consent-group">
        <label class="checkbox"><input type="checkbox" name="consent_terms" required> I accept the <a href="/legal/terms" target="_blank">Terms</a> *</label>
        <label class="checkbox"><input type="checkbox" name="consent_privacy" required> I accept the <a href="/legal/privacy" target="_blank">Privacy Policy</a> *</label>
        <label class="checkbox"><input type="checkbox" name="consent_marketing"> Send me updates about the program</label>
      </fieldset>

      <button type="submit" class="btn btn--primary btn--big">Submit Application</button>
      <div class="form-status" id="form-status" hidden></div>
    </form>`;

  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page, [{ label: programLabel, href: page.path }])}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(programLabel)}</p>
        <h1>${escapeHtml(page.h1)}</h1>
        <p class="page-lead">${escapeHtml(page.intro)}</p>
      </div>
    </section>
    <section class="section">
      <div class="wrap">
        ${formHtml}
      </div>
    </section>`;
}

function renderMain(page) {
  let content = '';
  switch (page.type) {
    case 'home': content = renderHome(page); break;
    case 'features': content = renderFeatures(page); break;
    case 'faq': content = renderFaq(page); break;
    case 'download': content = renderDownload(page); break;
    case 'landing': content = renderLanding(page); break;
    case 'country': content = renderCountry(page); break;
    case 'city': content = renderCity(page); break;
    case 'district': content = renderDistrict(page); break;
    case 'neighborhood': content = renderNeighborhood(page); break;
    case 'localIntent': content = renderLocalIntent(page); break;
    case 'countryTopic': content = renderCountryTopic(page); break;
    case 'blog': content = renderBlogIndex(page); break;
    case 'post': content = renderPost(page); break;
    case 'worldHub': content = renderWorldHub(page); break;
    case 'worldCountry': content = renderWorldCountry(page); break;
    case 'apply': content = renderApply(page); break;
    case 'policy': content = renderPolicy(page); break;
    case 'identity': content = renderIdentity(page); break;
    default: content = '';
  }
  return content ? `${content}\n    ${appShowcase(page)}` : content;
}

function appCard(lang) {
  const copy = worldTimeCopy(lang.code).card;
  return `<aside class="app-card" id="app-card" data-app-card hidden aria-label="${escapeHtml(copy.title)}">
    <button class="app-card-close" type="button" data-app-card-close aria-label="${escapeHtml(copy.close)}">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
    </button>
    <div class="app-card-head">
      <img src="/assets/logo-mark.svg" alt="" width="44" height="44">
      <div>
        <strong>${escapeHtml(copy.title)}</strong>
        <p>${escapeHtml(copy.body)}</p>
      </div>
    </div>
    <div class="store-row app-card-stores">
      <a class="store-btn" href="${SITE.playStore}" target="_blank" rel="noopener" data-track-store="google_play" data-platform="android">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><path d="M4.2 2.6 14 12l-9.8 9.4c-.5-.3-.8-.9-.8-1.6V4.2c0-.7.3-1.3.8-1.6Z" fill="#41cdf4"/><path d="M14 12 4.2 2.6c.3-.2.7-.3 1.1-.2l11 6.3L14 12Z" fill="#46e6a5"/><path d="M14 12l2.3 3.3-11 6.3c-.4.2-.8.1-1.1-.2L14 12Z" fill="#ff3d9a"/><path d="m16.3 8.7 3.5 2c1 .6 1 1.9 0 2.5l-3.5 2.1L14 12l2.3-3.3Z" fill="#ffd400"/></svg>
        <span><small>Get it on</small><strong>Google Play</strong></span>
      </a>
      <a class="store-btn" href="${SITE.appStore}" target="_blank" rel="noopener" data-track-store="app_store" data-platform="ios">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M16.6 12.9c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.1-2.8.9-3.5.9-.7 0-1.8-.9-3-.8-1.5 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.3 3 2.3 1.2 0 1.6-.8 3.1-.8 1.4 0 1.8.8 3.1.8 1.3 0 2.1-1.1 2.9-2.2.9-1.3 1.3-2.6 1.3-2.7-.1 0-2.9-1.1-2.9-3.8ZM14.3 5.9c.6-.8 1.1-1.9 1-3-.9 0-2 .6-2.7 1.4-.6.7-1.1 1.8-1 2.9 1 .1 2.1-.5 2.7-1.3Z"/></svg>
        <span><small>Download on the</small><strong>App Store</strong></span>
      </a>
    </div>
    <p class="store-status">${escapeHtml(storeStatus(lang))}</p>
  </aside>`;
}

function consentBanner(lang) {
  if (!SITE.analytics.ga4 && !SITE.analytics.gtm && !SITE.analytics.metrica) return '';
  const labels = lang.labels;
  return `  <div class="consent" id="consent" hidden data-ga4="${escapeHtml(SITE.analytics.ga4)}" data-gtm="${escapeHtml(SITE.analytics.gtm)}" data-metrica="${escapeHtml(SITE.analytics.metrica)}" data-version="${escapeHtml(SITE.consentVersion)}" data-label-settings="${escapeHtml(labels.cookieSettings)}">
    <div class="wrap consent-inner">
      <div>
        <strong>${escapeHtml(labels.analyticsTitle)}</strong>
        <p>${escapeHtml(labels.analyticsBody)}</p>
      </div>
      <div class="consent-actions">
        <button class="btn btn--primary" type="button" data-consent="accept">${escapeHtml(labels.accept)}</button>
        <button class="btn btn--ghost" type="button" data-consent="decline">${escapeHtml(labels.decline)}</button>
        <a class="consent-link" href="${SITE.privacy}">${escapeHtml(labels.privacy)}</a>
      </div>
    </div>
  </div>`;
}

const APPLY_FOOTER_LABELS = {
  en: 'Partner Programs',
  tr: 'Ortaklık Programları',
  es: 'Programas de socios',
  ar: 'برامج الشراكة',
  fil: 'Partner Programs',
  pt: 'Programas de parceiros',
  fr: 'Programmes partenaires',
  de: 'Partnerprogramme',
  ru: 'Партнёрские программы',
  hi: 'पार्टनर प्रोग्राम',
  id: 'Program Mitra',
  th: 'โปรแกรมพาร์ทเนอร์',
  ja: 'パートナープログラム',
  ko: '파트너 프로그램',
  zh: '合作伙伴计划',
  ms: 'Program Rakan Kongsi',
  fa: 'برنامه‌های مشارکت',
};

const AGENCY_LABELS = {
  en: 'Agency Program',
  tr: 'Ajans Programı',
  es: 'Programa de agencias',
  ar: 'برنامج الوكالات',
  fil: 'Agency Program',
  pt: 'Programa de agências',
  fr: 'Programme agences',
  de: 'Agenturprogramm',
  ru: 'Агентская программа',
  hi: 'एजेंसी प्रोग्राम',
  id: 'Program agensi',
  th: 'โปรแกรมเอเจนซี',
  ja: 'エージェンシー',
  ko: '에이전시 프로그램',
  zh: '代理商计划',
  ms: 'Program agensi',
  fa: 'برنامه آژانس',
};

const VIDEO_LABELS = {
  en: 'Video chat',
  tr: 'Görüntülü chat',
  es: 'Chat de vídeo',
  ar: 'دردشة فيديو',
  fil: 'Video chat',
  pt: 'Chat de vídeo',
  fr: 'Chat vidéo',
  de: 'Videochat',
  ru: 'Видеочат',
  hi: 'वीडियो चैट',
  id: 'Video chat',
  th: 'วิดีโอแชท',
  ja: 'ビデオチャット',
  ko: '영상 채팅',
  zh: '视频聊天',
  ms: 'Sembang video',
  fa: 'چت ویدیویی',
};

function videoHref(lang) {
  const page = landingsForLanguage(lang.code).find((item) => item.topic === 'video');
  return page ? `/${page.language}/${page.slug}/` : `/${lang.code}/`;
}

const EARN_LABELS = {
  en: 'Earn money',
  tr: 'Para kazan',
  es: 'Ganar dinero',
  ar: 'اربح المال',
  fil: 'Kumita',
  pt: 'Ganhar dinheiro',
  fr: 'Gagner de l’argent',
  de: 'Geld verdienen',
  ru: 'Заработок',
  hi: 'पैसे कमाएँ',
  id: 'Cari uang',
  th: 'หาเงิน',
  ja: '稼ぐ',
  ko: '수익 만들기',
  zh: '赚钱',
  ms: 'Jana wang',
  fa: 'کسب درآمد',
};

const INVITE_LABELS = {
  en: 'Invite friends',
  tr: 'Arkadaşını davet et',
  es: 'Invitar amigos',
  ar: 'ادعُ الأصدقاء',
  fil: 'Mag-imbita ng kaibigan',
  pt: 'Convidar amigos',
  fr: 'Inviter des amis',
  de: 'Freunde einladen',
  ru: 'Пригласить друзей',
  hi: 'दोस्तों को बुलाएँ',
  id: 'Undang teman',
  th: 'ชวนเพื่อน',
  ja: '友だちを招待',
  ko: '친구 초대',
  zh: '邀请好友',
  ms: 'Jemput rakan',
  fa: 'دعوت دوستان',
};

function earnHref(lang) {
  const page = landingsForLanguage(lang.code).find((item) => item.topic === 'earn');
  return page ? `/${page.language}/${page.slug}/` : `/${lang.code}/`;
}

function inviteHref(lang) {
  const page = landingsForLanguage(lang.code).find((item) => item.topic === 'invite');
  return page ? `/${page.language}/${page.slug}/` : `/${lang.code}/`;
}

function agencyHref(lang) {
  const page = landingsForLanguage(lang.code).find((item) => item.topic === 'agency');
  if (page) return `/${page.language}/${page.slug}/`;
  return SITE.agency;
}

function renderFooter(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const home = homePath(lang);
  const langLinks = LANGUAGES.map(
    (l) => `<a href="${escapeHtml(languageSwitchPath(page, l.code))}" hreflang="${escapeHtml(l.code)}" lang="${escapeHtml(l.code)}" dir="${escapeHtml(l.dir)}">${escapeHtml(l.nativeLabel)}</a>`,
  ).join('');
  const countryLinks = COUNTRIES.map((c) => {
    const cLang = getLanguage(c.language);
    return `<a href="/${c.language}/${c.slug}/" hreflang="${escapeHtml(c.hreflang)}" lang="${escapeHtml(c.language)}" dir="${escapeHtml(cLang.dir)}">${escapeHtml(c.name)}</a>`;
  }).join('');
  const identityCopy = IDENTITY_COPY[lang.code];
  const identityFooterLinks = IDENTITY_KEYS.map((key) => {
    const idc = identityCopy.identities[key];
    return `<a href="/${lang.code}/${idc.slug}/">${escapeHtml(idc.label)}</a>`;
  }).join('');
  return `  <footer class="site-footer">
    <div class="wrap">
      <div class="footer-grid">
        <div class="footer-brand">
          <a class="brand" href="${home}" aria-label="Sigo 18+ — ${escapeHtml(labels.home)}">
            <img class="brand-logo" src="/assets/logo-mark.svg" alt="Sigo Chat" width="38" height="38">
            Sigo
            <span class="badge-18">18+</span>
          </a>
          <p>${escapeHtml(labels.ageNote)} LITXTECH LTD.</p>
        </div>
        <div class="footer-col">
          <h3>${escapeHtml(labels.product)}</h3>
          <ul>
            <li><a href="/${lang.code}/${lang.slugs.features}/">${escapeHtml(labels.features)}</a></li>
            <li><a href="${videoHref(lang)}">${escapeHtml(VIDEO_LABELS[lang.code] || VIDEO_LABELS.en)}</a></li>
            <li><a href="${earnHref(lang)}">${escapeHtml(EARN_LABELS[lang.code] || EARN_LABELS.en)}</a></li>
            <li><a href="${inviteHref(lang)}">${escapeHtml(INVITE_LABELS[lang.code] || INVITE_LABELS.en)}</a></li>
            <li><a href="/${lang.code}/${lang.slugs.faq}/">${escapeHtml(labels.faq)}</a></li>
            <li><a href="/${lang.code}/${lang.slugs.download}/">${escapeHtml(labels.downloadNow)}</a></li>
            ${BLOG_INDEXES[lang.code] ? `<li><a href="/${lang.code}/${lang.slugs.blog}/">${escapeHtml(labels.blog)}</a></li>` : ''}
            <li><a href="${worldHubPath(lang)}">${escapeHtml(worldTimeCopy(lang.code).ui.worldClock)}</a></li>
            <li><a href="/app/">${escapeHtml(labels.webApp)}</a></li>
          </ul>
        </div>
        <div class="footer-col">
          <h3>${escapeHtml(labels.legal)}</h3>
          <ul>
            <li><a href="/legal">${escapeHtml(labels.legalCenter)}</a></li>
            <li><a href="${SITE.privacy}">${escapeHtml(labels.privacy)}</a></li>
            <li><a href="${SITE.terms}">${escapeHtml(labels.terms)}</a></li>
            <li><a href="${refundPolicyPathFor(lang.code)}">${escapeHtml(labels.refunds)}</a></li>
            <li><a href="${SITE.cashback}">Cashback Policy</a></li>
            <li><a href="${SITE.childSafety}">${escapeHtml(labels.childSafety)}</a></li>
            <li><a href="${agencyHref(lang)}">${escapeHtml(AGENCY_LABELS[lang.code] || AGENCY_LABELS.en)}</a></li>
            <li><a href="${SITE.deleteAccount}">${escapeHtml(labels.deleteAccount)}</a></li>
          </ul>
        </div>
        <div class="footer-col">
          <h3>${escapeHtml(labels.company)}</h3>
          <ul>
            <li><a href="/contact">${escapeHtml(labels.contact)}</a></li>
            <li><a href="mailto:${SITE.email}">${SITE.email}</a></li>
            <li><a href="https://www.litxtech.com" target="_blank" rel="noopener">LITXTECH LTD</a></li>
            <li><a href="/${lang.code}/${APPLY_SLUGS[lang.code] || 'apply'}/agency/">${escapeHtml(APPLY_FOOTER_LABELS[lang.code] || APPLY_FOOTER_LABELS.en)}</a></li>
          </ul>
          <div class="footer-social footer-social--company">
            <a href="https://www.linkedin.com/in/soner-toprak-ba4597449" target="_blank" rel="noopener" aria-label="LinkedIn">
              <span class="footer-social-icon" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.34V9h3.42v1.56h.05c.48-.91 1.64-1.86 3.38-1.86 3.61 0 4.28 2.38 4.28 5.47v6.28zM5.34 7.43a2.07 2.07 0 1 1 0-4.13 2.07 2.07 0 0 1 0 4.13zM7.12 20.45H3.55V9h3.57v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.72v20.56C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.72V1.72C24 .77 23.2 0 22.22 0z"/></svg></span>
              LinkedIn
            </a>
          </div>
        </div>
      </div>
      <div class="footer-addresses">
        <address class="footer-address">
          <strong>LITXTECH LTD <span>United Kingdom</span></strong>
          71-75 Shelton Street<br>
          Covent Garden<br>
          London WC2H 9JQ<br>
          United Kingdom<br>
          Company No. 16745093
        </address>
        <address class="footer-address">
          <strong>LITXTECH <span>Türkiye</span></strong>
          Pelitli Mahallesi, Pelitli Çiğdem 1 Nolu Sokak, No: 2B<br>
          Ortahisar / Trabzon<br>
          Türkiye
        </address>
        <address class="footer-address">
          <strong>LITXTECH LLC <span>United States</span></strong>
          15442 Ventura Blvd., Ste 201-1834<br>
          Sherman Oaks, CA 91403<br>
          United States<br>
          Registered in Wyoming
        </address>
      </div>
      <div class="footer-langs">
        <h3>${escapeHtml(labels.allLanguages)}</h3>
        <div>${langLinks}</div>
      </div>
      <div class="footer-langs footer-identities">
        <h3>${escapeHtml(identityCopy.labels.footerTitle)}</h3>
        <div>${identityFooterLinks}</div>
      </div>
      <div class="footer-langs footer-countries">
        <h3>${escapeHtml(labels.countryPages)}</h3>
        <div>${countryLinks}</div>
      </div>
      <div class="footer-bottom">
        <p>© ${SITE.lastmod.slice(0, 4)} LITXTECH LTD. ${escapeHtml(labels.allRights)} ${escapeHtml(labels.ageNote)}</p>
        <div class="footer-18"><span class="badge-18">18+</span> ${escapeHtml(labels.adultsOnly)}</div>
      </div>
    </div>
  </footer>`;
}

// ---------------------------------------------------------------------------
// Structured data
// ---------------------------------------------------------------------------

function breadcrumbLd(page) {
  const lang = page.lang;
  const items = [];
  items.push({ name: lang.labels.breadcrumbHome, path: homePath(lang) });
  if (page.type === 'post') {
    items.push({ name: lang.labels.blog, path: `/${lang.code}/${lang.slugs.blog}/` });
  }
  if (page.type === 'city' || page.type === 'district' || page.type === 'neighborhood') {
    items.push({
      name: page.data.countryName,
      path: `/${lang.code}/${page.data.countrySlug}/`,
    });
  }
  if (page.type === 'district' || page.type === 'neighborhood') {
    items.push({
      name: page.data.cityName,
      path: `/${lang.code}/${page.data.countrySlug}/${page.data.citySlug}/`,
    });
  }
  if (page.type === 'neighborhood') {
    items.push({
      name: page.data.districtName,
      path: `/${lang.code}/${page.data.countrySlug}/${page.data.citySlug}/${page.data.districtSlug}/`,
    });
  }
  if (page.type === 'city' || page.type === 'district' || page.type === 'neighborhood') {
    items.push({ name: page.data.name, path: page.path });
  }
  if (page.type === 'localIntent') {
    for (const item of page.data.trail) items.push({ name: item.label, path: item.href });
  }
  if (page.type === 'worldCountry') {
    items.push({ name: page.data.copy.ui.worldClock, path: worldHubPath(lang) });
  }
  if (page.type === 'identity') {
    for (const item of page.data.trail) items.push({ name: item.label, path: item.href });
    items.push({ name: identityBreadcrumbName(page), path: page.path });
  }
  const currentName =
    page.type === 'features' ? lang.labels.features :
    page.type === 'faq' ? lang.labels.faq :
    page.type === 'download' ? lang.labels.downloadNow :
    page.type === 'landing' ? trim(page.data.h1, 70) :
    page.type === 'country' ? page.data.name :
    page.type === 'city' || page.type === 'district' || page.type === 'neighborhood' ? page.data.name :
    page.type === 'localIntent' ? trim(`${page.data.topicLabel} · ${page.data.name}`, 70) :
    page.type === 'post' ? trim(page.data.title, 70) :
    page.type === 'worldHub' ? trim(page.h1, 70) :
    page.type === 'worldCountry' ? page.data.name :
    page.type === 'identity' ? identityBreadcrumbName(page) :
    page.type === 'policy' ? trim(page.h1, 70) :
    lang.labels.blog;
  if (page.type === 'home') return null;
  if (
    page.type !== 'city' &&
    page.type !== 'district' &&
    page.type !== 'neighborhood' &&
    page.type !== 'identity'
  ) {
    items.push({ name: currentName, path: page.path });
  }
  return {
    '@type': 'BreadcrumbList',
    '@id': `${page.canonical}#breadcrumb`,
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: absolute(item.path),
    })),
  };
}

function faqLd(page) {
  const items =
    page.type === 'home' ? page.lang.faqs.slice(0, 4) :
    page.type === 'faq' ? [...page.lang.faqs, ...page.lang.faqPage.extra] :
    page.type === 'landing' ? page.data.faqs :
    page.type === 'country' ? page.data.faqs :
    page.type === 'city' ? page.data.faqs :
    page.type === 'district' ? page.data.faqs :
    page.type === 'neighborhood' ? page.data.faqs :
    page.type === 'localIntent' ? page.data.faqs :
    page.type === 'countryTopic' ? page.data.faqs :
    page.type === 'worldHub' ? worldFaqs(page.data.copy.hub.faqs, {}) :
    page.type === 'worldCountry' ? worldFaqs(page.data.copy.country.faqs, page.data.vars) :
    page.type === 'policy' ? page.data.copy.faqs :
    page.type === 'identity' ? page.data.faqs :
    null;
  if (!items || !items.length) return null;
  return {
    '@type': 'FAQPage',
    '@id': `${page.canonical}#faq`,
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  };
}

function buildImageObject(image) {
  return {
    '@type': 'ImageObject',
    url: absolute(image.src),
    width: image.width,
    height: image.height,
  };
}

function buildJsonLd(page) {
  const lang = page.lang;
  const orgId = `${SITE.origin}/#organization`;
  const websiteId = `${SITE.origin}/#website`;
  const webPageId = `${page.canonical}#webpage`;
  const graph = [
    {
      '@type': 'Organization',
      '@id': orgId,
      name: SITE.name,
      alternateName: ['Sigo Chat', 'sigochat', 'Sigo app'],
      description:
        'Sigo is an 18+ private chat and optional video-call app for meeting people nearby. Available on iOS, Android and the web at sigochat.com.',
      disambiguatingDescription:
        'Sigo (sigochat.com) is published by LITXTECH LTD. It is not affiliated with, and should not be confused with, unrelated voice-chat or party apps that have similar-sounding names.',
      legalName: SITE.legalName,
      url: `${SITE.origin}/`,
      logo: { '@type': 'ImageObject', url: SITE.logo, width: 1024, height: 1024 },
      image: imageUrlsForPage().map((image) => image.url),
      email: SITE.email,
      sameAs: ['https://www.litxtech.com/', SITE.appStore, SITE.playStore],
      address: {
        '@type': 'PostalAddress',
        streetAddress: '71-75 Shelton Street',
        addressLocality: 'Covent Garden, London',
        addressRegion: 'England',
        postalCode: 'WC2H 9JQ',
        addressCountry: 'GB',
      },
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        email: SITE.email,
        url: absolute(SITE.support),
        availableLanguage: ['English', 'Turkish', 'Spanish', 'Arabic', 'Filipino', 'Portuguese'],
      },
    },
    {
      '@type': 'WebSite',
      '@id': websiteId,
      url: `${SITE.origin}/`,
      name: SITE.name,
      alternateName: ['Sigo Chat', 'sigochat'],
      inLanguage: page.hreflang || lang.hreflang,
      publisher: { '@id': orgId },
    },
    {
      '@type': 'WebPage',
      '@id': webPageId,
      url: page.canonical,
      name: page.title,
      description: page.description,
      isPartOf: { '@id': websiteId },
      inLanguage: page.hreflang || lang.hreflang,
      primaryImageOfPage: buildImageObject(APP_IMAGES[0]),
      image: imageUrlsForPage().map((image) => image.url),
      dateModified: `${page.lastmod}T00:00:00Z`,
      publisher: { '@id': orgId },
    },
  ];

  const bc = breadcrumbLd(page);
  if (bc) {
    graph.push(bc);
    graph[2].breadcrumb = { '@id': bc['@id'] };
  }

  if (page.type === 'home' || page.type === 'download') {
    graph.push({
      '@type': 'MobileApplication',
      '@id': `${SITE.origin}/#app`,
      name: SITE.name,
      alternateName: ['Sigo Chat', 'sigochat'],
      operatingSystem: 'iOS, Android',
      applicationCategory: 'SocialNetworkingApplication',
      url: absolute(homePath(lang)),
      downloadUrl: SITE.playStore,
      sameAs: [SITE.appStore, SITE.playStore],
      logo: SITE.logo,
      image: imageUrlsForPage().map((image) => image.url),
      screenshot: APP_IMAGES.map((image) => buildImageObject(image)),
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      publisher: { '@id': orgId },
    });
  }

  const faq = faqLd(page);
  if (faq) graph.push(faq);

  if (page.type === 'landing' && Array.isArray(page.data?.steps) && page.data.steps.length) {
    graph.push({
      '@type': 'HowTo',
      '@id': `${page.canonical}#howto`,
      name: page.data.stepsTitle || page.h1,
      description: page.description,
      inLanguage: page.hreflang || lang.hreflang,
      mainEntityOfPage: { '@id': webPageId },
      step: page.data.steps.map((step, index) => ({
        '@type': 'HowToStep',
        position: index + 1,
        name: step.h,
        text: step.p,
      })),
    });
  }

  if (page.type === 'post') {
    graph.push({
      '@type': 'BlogPosting',
      '@id': `${page.canonical}#article`,
      headline: page.data.title,
      description: page.data.description,
      datePublished: `${page.data.date}T00:00:00Z`,
      dateModified: `${(page.data.updated || page.data.date)}T00:00:00Z`,
      inLanguage: lang.hreflang,
      author: { '@type': 'Organization', name: SITE.name, url: `${SITE.origin}/` },
      publisher: { '@id': orgId },
      image: imageUrlsForPage().map((image) => image.url),
      mainEntityOfPage: { '@id': webPageId },
      articleSection: 'Guides',
      isPartOf: { '@id': websiteId },
    });
  }

  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

// ---------------------------------------------------------------------------
// 404
// ---------------------------------------------------------------------------

export function renderNotFound(pathname) {
  const lang = (pathname.split('/').filter(Boolean)[0] && getLanguage(pathname.split('/').filter(Boolean)[0])) || getLanguage('en');
  const page = {
    type: '404',
    lang,
    htmlLang: lang.htmlLang,
    dir: lang.dir,
    title: lang.labels.notFoundTitle,
    description: lang.labels.notFoundBody,
    canonical: '',
    path: pathname,
    h1: lang.labels.notFoundTitle,
    alternates: [],
    xDefault: null,
    lastmod: SITE.lastmod,
    hreflang: lang.hreflang,
  };
  const langLinks = LANGUAGES.map(
    (l) => `<a href="${homePath(l)}" hreflang="${escapeHtml(l.code)}" lang="${escapeHtml(l.code)}" dir="${escapeHtml(l.dir)}">${escapeHtml(l.nativeLabel)}</a>`,
  ).join('');
  return `<!DOCTYPE html>
<html lang="${escapeHtml(lang.htmlLang)}" dir="${escapeHtml(lang.dir)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(lang.labels.notFoundTitle)} — Sigo</title>
  <meta name="robots" content="noindex, follow">
  <meta name="theme-color" content="${SITE.themeColor}">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <style>${INLINE_HEAD_CSS}</style>
  <script src="/seo.js?v=${ASSET_VERSION}" defer></script>
</head>
<body class="seo-page">
  <a class="skip-link" href="#main">${escapeHtml(SKIP[lang.code] || SKIP.en)}</a>
  ${renderHeader(page)}
  <main id="main">
    <section class="page-hero">
      <div class="wrap">
        <p class="eyebrow">404</p>
        <h1>${escapeHtml(lang.labels.notFoundTitle)}</h1>
        <p class="page-lead">${escapeHtml(lang.labels.notFoundBody)}</p>
        <p><a class="btn btn--primary" href="${homePath(lang)}">${escapeHtml(lang.labels.goHome)}</a></p>
      </div>
    </section>
    <section class="section section--tight">
      <div class="wrap">
        <div class="footer-langs footer-langs--static">
          <h3>${escapeHtml(lang.labels.allLanguages)}</h3>
          <div>${langLinks}</div>
        </div>
      </div>
    </section>
  </main>
  ${renderFooter(page)}
  ${appCard(lang)}
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function renderPage(page) {
  const html = head(page);
  const jsonLdMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  return { html, jsonLd: jsonLdMatch ? jsonLdMatch[1] : '' };
}
