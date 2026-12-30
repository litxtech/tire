import { SITE, ASSET_VERSION, escapeHtml, absolute, storeLinks } from './config.mjs';
import { isCtaPilotPage, dockCopy } from './cta-pilot.mjs';
import { INLINE_HEAD_CSS } from './inline-css.mjs';
import { LANGUAGES, getLanguage } from './languages/index.mjs';
import { COUNTRIES } from './countries.mjs';
import { citiesForCountry, cityPath, CITIES } from './cities.mjs';
import { landingsForLanguage, countriesForLanguage, postsForLanguage, getBlogIndex, worldHubPath } from './routes.mjs';
import { homePath, languageMenu, languageSwitchPath } from './routes.mjs';
import { BLOG_INDEXES } from './blog.mjs';
import { APP_IMAGES, imageUrlsForPage, countryPageImage } from './media.mjs';
import { WORLD_TIME_COUNTRIES, WORLD_TIME_BY_SLUG, WORLD_TIME_FEATURED, WORLD_TIME_HUB_EXTRAS } from './world-time-data.mjs';
import { WORLD_TIME_NAMES } from './world-time-names.mjs';
import { worldTimeCopy, fillWorldCopy } from './world-time-i18n.mjs';
import { GROWTH_CALL_TOPICS } from './landings-growth-call.mjs';
import { COIN_LANDING_TOPICS } from './landings-coins.mjs';
import { SIGO_HUB_LANDINGS, SIGO_HUB_NAV } from './landings-sigo-hub.mjs';
import {
  agencyHubGrid,
  agencyHubGridNote,
  agencyLinkForCity,
  agencyLinkForCountry,
} from './agency-local.mjs';
import { supportMailto } from './agency-copy.mjs';
import { LANGUAGE_PRACTICE_TOPICS } from './landings-language-practice.mjs';
import { HOBBY_TOPICS } from './landings-hobbies.mjs';
import { MISSING_ALTERNATIVE_TOPICS } from './landings-missing-alternatives.mjs';
import { VIP_TOPICS } from './landings-vip.mjs';
import { DATING_ALT_TOPICS, RELATIONSHIP_TOPICS } from './landings-dating.mjs';
import { MESSAGING_ALT_TOPICS, SOCIAL_ALT_TOPICS, PRIVACY_TOPICS } from './landings-messaging.mjs';
import { geoNotice } from './landings-search-variants.mjs';
import { applyPages, applyPageForPath, applyPathFor, PROGRAMS as APPLY_PROGRAMS } from './apply.mjs';
import { PARTNER_NAV_LABELS, partnerPathFor, partnerCategoryLabel } from './partners.mjs';
import { countryTopicsForCountry } from './country-topics.mjs';
import { COIN_PACKAGES, COIN_COPY } from './coin-copy.mjs';
import { refundPolicyPathFor } from './refund-policy-copy.mjs';
import { IDENTITY_COPY, IDENTITY_KEYS } from './identity-copy.mjs';
import {
  ABOUT_FAQ_TITLES,
  ABOUT_LABELS,
  ABOUT_TEASERS,
  ABOUT_UPDATED,
  ABOUT_UPDATED_LABEL,
  BRAND_NAMES,
  COMPANY,
  aboutPathFor,
} from './about.mjs';
import { HELP_LANDINGS } from './landings-help.mjs';
import { NO_REG_TOPICS } from './landings-no-registration.mjs';
import {
  announcementUi,
  announcementIndexPath,
  announcementPath,
  getAnnouncements,
  readingMinutes,
  announcementDay,
} from './announcements.mjs';

// Localized help/center page for a topic, or null when a locale has no page.
function helpPathFor(code, topic) {
  const page = HELP_LANDINGS.find((item) => item.language === code && item.topic === topic);
  return page ? `/${code}/${page.slug}/` : null;
}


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
  en: 'App Store and Google Play: available to download now.',
  tr: 'App Store ve Google Play: şimdi indirilebilir.',
  es: 'App Store y Google Play: disponibles para descargar ahora.',
  ar: 'App Store وGoogle Play: متاحان للتنزيل الآن.',
  fil: 'App Store at Google Play: available nang i-download ngayon.',
  pt: 'App Store e Google Play: disponíveis para baixar agora.',
  fr: 'App Store et Google Play : disponibles au téléchargement.',
  de: 'App Store und Google Play: jetzt zum Download verfügbar.',
  ru: 'App Store и Google Play: доступны для загрузки уже сейчас.',
  hi: 'App Store और Google Play: अभी डाउनलोड के लिए उपलब्ध।',
  id: 'App Store dan Google Play: tersedia untuk diunduh sekarang.',
  th: 'App Store และ Google Play: ดาวน์โหลดได้แล้วตอนนี้',
  ja: 'App Store・Google Play：今すぐダウンロード可能。',
  ko: 'App Store 및 Google Play: 지금 다운로드 가능.',
  zh: 'App Store 和 Google Play：现已可下载。',
  ms: 'App Store dan Google Play: tersedia untuk dimuat turun sekarang.',
  fa: 'App Store وGoogle Play: اکنون برای دانلود در دسترس هستند.',
};

function storeStatus(lang) {
  return STORE_STATUS[lang.code] || STORE_STATUS.en;
}

// ---------------------------------------------------------------------------
// Sayfa bazlı UTM bağlamı.
//
// head(page) dokümanın tamamını senkron kurduğu için (renderMain → storeButtons)
// modül değişkeni yeterlidir; iş parçacığı paylaşımı yok. Bağlam hiç kurulmadıysa
// makul bir varsayılan (`site`) kullanılır, böylece hiçbir bağlantı utm'siz kalmaz.
// ---------------------------------------------------------------------------
const CTA_DEFAULT = { medium: 'seo', campaign: 'store_cta', content: 'site' };
let ctaContext = CTA_DEFAULT;

function ctaContextFor(page) {
  const type = page?.type || 'other';
  return {
    medium: `seo_${type}`,
    campaign: 'store_cta',
    content: page?.path || 'site',
  };
}

function storeButtons(lang, { big = false } = {}) {
  const labels = lang.labels;
  const links = storeLinks(ctaContext);
  return `
        <div class="store-row${big ? ' store-row--big' : ''}" data-cta-slot="body" data-utm-content="${escapeHtml(links.content)}">
          <a class="store-btn" href="${escapeHtml(links.play)}" target="_blank" rel="noopener" data-track-store="google_play" data-platform="android" data-cta-slot="body">
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><path d="M4.2 2.6 14 12l-9.8 9.4c-.5-.3-.8-.9-.8-1.6V4.2c0-.7.3-1.3.8-1.6Z" fill="#41cdf4"/><path d="M14 12 4.2 2.6c.3-.2.7-.3 1.1-.2l11 6.3L14 12Z" fill="#46e6a5"/><path d="M14 12l2.3 3.3-11 6.3c-.4.2-.8.1-1.1-.2L14 12Z" fill="#ff3d9a"/><path d="m16.3 8.7 3.5 2c1 .6 1 1.9 0 2.5l-3.5 2.1L14 12l2.3-3.3Z" fill="#ffd400"/></svg>
            <span><small>Get it on</small><strong>Google Play</strong></span>
          </a>
          <a class="store-btn" href="${escapeHtml(links.appStore)}" target="_blank" rel="noopener" data-track-store="app_store" data-platform="ios" data-cta-slot="body">
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M16.6 12.9c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.1-2.8.9-3.5.9-.7 0-1.8-.9-3-.8-1.5 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.3 3 2.3 1.2 0 1.6-.8 3.1-.8 1.4 0 1.8.8 3.1.8 1.3 0 2.1-1.1 2.9-2.2.9-1.3 1.3-2.6 1.3-2.7-.1 0-2.9-1.1-2.9-3.8ZM14.3 5.9c.6-.8 1.1-1.9 1-3-.9 0-2 .6-2.7 1.4-.6.7-1.1 1.8-1 2.9 1 .1 2.1-.5 2.7-1.3Z"/></svg>
            <span><small>Download on the</small><strong>App Store</strong></span>
          </a>
        </div>
        <p class="store-note" data-platform-note hidden></p>
        <p class="store-status">${escapeHtml(storeStatus(lang))}</p>`;
}

function head(page) {
  const lang = page.lang;
  ctaContext = ctaContextFor(page);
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
  const regionalImage = page.type === 'country' ? countryPageImage(page.data) : null;
  const announcementCover =
    page.type === 'announcement' && page.data.cover_image_url
      ? {
          url: page.data.cover_image_url,
          width: null,
          height: null,
          alt: page.data.cover_image_alt || page.data.title,
          type: '',
        }
      : null;
  const shareImage = announcementCover || (regionalImage
    ? {
        url: absolute(regionalImage.src),
        width: regionalImage.width,
        height: regionalImage.height,
        alt: regionalImage.alt,
        type: 'image/webp',
      }
    : {
        url: SITE.ogImage,
        width: SITE.ogImageWidth,
        height: SITE.ogImageHeight,
        alt: showcase.banner,
        type: '',
      });
  const shareImageType = shareImage.type
    ? `\n  <meta property="og:image:type" content="${escapeHtml(shareImage.type)}">`
    : '';
  const shareImageSize = shareImage.width
    ? `\n  <meta property="og:image:width" content="${shareImage.width}">
  <meta property="og:image:height" content="${shareImage.height}">`
    : '';
  const isArticle = page.type === 'post' || page.type === 'announcement';
  const isWorld = page.type === 'worldHub' || page.type === 'worldCountry';
  const ogType = isArticle ? 'article' : 'website';
  const articleSection = page.type === 'announcement'
    ? (page.categoryLabel || announcementUi(lang.code).label)
    : 'Guides';
  const articleMeta = isArticle
    ? `\n  <meta property="article:published_time" content="${escapeHtml(page.published || page.lastmod)}">
  <meta property="article:modified_time" content="${escapeHtml(page.updated || page.lastmod)}">
  <meta property="article:section" content="${escapeHtml(articleSection)}">`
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
  <meta property="og:site_name" content="${escapeHtml(SITE.brand)}">
  <meta property="og:title" content="${escapeHtml(page.title)}">
  <meta property="og:description" content="${escapeHtml(page.description)}">
  <meta property="og:url" content="${escapeHtml(page.canonical)}">
  <meta property="og:image" content="${escapeHtml(shareImage.url)}">${shareImageType}${shareImageSize}
  <meta property="og:image:alt" content="${escapeHtml(shareImage.alt)}">
  <meta property="og:locale" content="${escapeHtml(lang.storeLocale.replace('-', '_'))}">${articleMeta}
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(page.title)}">
  <meta name="twitter:description" content="${escapeHtml(page.description)}">
  <meta name="twitter:image" content="${escapeHtml(shareImage.url)}">
  <meta name="twitter:image:alt" content="${escapeHtml(shareImage.alt)}">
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
  ${isCtaPilotPage(page) ? ctaDock(page) : appCard(lang)}
</body>
</html>`;
}

function renderHeader(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const home = homePath(lang);
  const blog = BLOG_INDEXES[lang.code] ? `/${lang.code}/${lang.slugs.blog}/` : null;
  // Header and footer link to the Agency Program application page; the label
  // matches the page's search intent ("Ajans Başvuru" in Turkish). Locales
  // without a localized form share the English page, so the link never 301s.
  // The header slot now carries the Global Partner hub (four tracks plus the
  // application forms). Locales without localized partner pages resolve to the
  // English hub, and the direct agency application link stays in the footer, so
  // the nav never grows a tenth item and never overflows on smaller desktops.
  const partnerHref = partnerPathFor(lang.code, 'hub');
  const partnerText = PARTNER_NAV_LABELS[lang.code] || PARTNER_NAV_LABELS.en;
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
        <a class="brand" href="${home}" aria-label="${SITE.brand} 18+ — ${escapeHtml(labels.home)}">
          <img class="brand-logo" src="/assets/sigo-logo-round.png" alt="${SITE.brand}" width="38" height="38">
          ${SITE.brand}
          <span class="badge-18">18+</span>
        </a>
        <div class="nav-links" id="nav-links">
          <a href="/${lang.code}/${lang.slugs.features}/">${escapeHtml(labels.features)}</a>
          <a href="${home}#how">${escapeHtml(labels.how)}</a>
          <a href="${home}#safety">${escapeHtml(labels.safety)}</a>
          <a href="/${lang.code}/${lang.slugs.faq}/">${escapeHtml(labels.faq)}</a>
          ${blog ? `<a href="${blog}">${escapeHtml(labels.blog)}</a>` : ''}
          <a href="${announcementIndexPath(lang)}">${escapeHtml(announcementUi(lang.code).label)}</a>
          <a href="${escapeHtml(partnerHref)}">${escapeHtml(partnerText)}</a>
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
  if (page.type === 'announcement') {
    trail.push({ label: announcementUi(lang.code).label, href: announcementIndexPath(lang) });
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
  if (page.type === 'agencyLocal') {
    trail.push({ label: page.data.hubLabel, href: page.data.hubPath });
  }
  if (page.type === 'worldCountry') {
    trail.push({ label: page.data.copy.ui.worldClock, href: worldHubPath(lang) });
  }
  if (page.type === 'partner' && page.category !== 'hub') {
    trail.push({
      label: PARTNER_NAV_LABELS[lang.code] || PARTNER_NAV_LABELS.en,
      href: partnerPathFor(lang.code, 'hub'),
    });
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
      : page.type === 'announcement'
        ? page.data.title
        : page.type === 'city' || page.type === 'district' || page.type === 'neighborhood'
        ? page.data.name
        : page.type === 'localIntent'
          ? `${page.data.topicLabel} · ${page.data.name}`
          : page.type === 'countryTopic'
            ? `${page.data.label} · ${page.data.countryName}`
            : page.type === 'agencyLocal'
              ? page.data.name
            : page.type === 'identity'
              ? identityBreadcrumbName(page)
              : page.type === 'worldCountry'
                ? page.data.name
                : page.type === 'partner'
                  ? page.category === 'hub'
                    ? PARTNER_NAV_LABELS[lang.code] || PARTNER_NAV_LABELS.en
                    : partnerCategoryLabel(lang.code, page.category)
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
  'chametAlt',
  'micoAlt',
  'whoChatAlt',
  'livuAlt',
  'livemeAlt',
  'tumileAlt',
  'plamfyAlt',
  'tantanAlt',
  'berlinChatAlt',
]);
const ALT_TOPIC_ORDER = [...ALT_LANDING_TOPICS];

const CORE_LANDING_PRIORITY = [
  'oneOnOneCall',
  'video',
  'liveCall',
  // Live rooms are a real, optional surface in the app (177 rooms live) and the
  // country money pages answer the transactional queries that carry the most
  // traffic from Nigeria, the Philippines, Colombia, Brazil and Egypt, so both
  // clusters now compete for the homepage and explore card slots.
  'liveRooms',
  'goLive',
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
  'earnHome-nigeria',
  'withdrawMoney-nigeria',
  'earnHome-philippines',
  'earnHome-colombia',
  'earnHome-brasil',
  'earnHome-egypt',
  'invite',
  'agency',
  'sigoHub',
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
  ...NO_REG_TOPICS,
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
  new Set(NO_REG_TOPICS),
];

function priorityNewCards(lang, limit = 6, topic = null) {
  const full = landingsForLanguage(lang.code).filter((item) => NEW_WAVE_TOPIC_SET.has(item.topic));
  if (full.length < 2) return [];
  // Round-robin the groups once so a page's neighbours come from different
  // intents, then walk that list as a ring: every page links the next few and is
  // itself linked by the previous few. Picking "first match per group" left four
  // of the nine new-wave groups with no inbound link at all, which is how the
  // dating, messaging, social and privacy alternatives were never crawled.
  const byGroup = NEW_WAVE_GROUPS.map((group) => full.filter((item) => group.has(item.topic))).filter(
    (group) => group.length,
  );
  const ring = [];
  for (let depth = 0; ; depth += 1) {
    let added = false;
    for (const group of byGroup) {
      if (group[depth]) {
        ring.push(group[depth]);
        added = true;
      }
    }
    if (!added) break;
  }
  const own = ring.findIndex((item) => item.topic === topic);
  const start = own >= 0 ? own + 1 : 0;
  const picked = [];
  for (let step = 0; step < limit && picked.length < ring.length - 1; step += 1) {
    const item = ring[(start + step) % ring.length];
    if (item && item.topic !== topic && !picked.includes(item)) picked.push(item);
  }
  return picked.map((item) => ({
    href: `/${item.language}/${item.slug}/`,
    title: item.h1,
    body: trim(item.meta.description, 120),
  }));
}

// New-wave women, Africa and editorial pages get dedicated internal links so
// they are not buried beneath the older intent clusters.
function priorityWomenCards(lang, limit = 3, topic = null) {
  const list = landingsForLanguage(lang.code);
  const ordered = [];
  const add = (page) => {
    if (page && !ordered.includes(page)) ordered.push(page);
  };
  if (lang.code === 'es') {
    for (const topic of [
      'women-editorial-venezuela-ganar',
      'women-editorial-venezuela-trabajar',
      'women-editorial-venezuela-videollamadas',
      'women-editorial-venezuela-retiro',
    ]) {
      add(list.find((page) => page.topic === topic));
    }
    add(list.find((page) => page.topic === 'women-ve'));
  }
  for (const page of list) {
    if (page.topic && (page.topic.includes('editorial') || page.topic === 'women-earn')) add(page);
  }
  for (const page of list) {
    if (page.topic && /^women-(guide|ph|co|ve|ma)(-|$)/.test(page.topic)) add(page);
  }
  for (const page of list) {
    if (page.topic && /^women-world-/.test(page.topic)) add(page);
  }
  // The same first three entries used to be copied onto every page, so the
  // editorial women pages behind them kept a single inbound link. Rotating the
  // window by the current topic spreads the links across the whole set.
  const offset = topic ? [...topic].reduce((total, ch) => total + ch.charCodeAt(0), 0) : 0;
  const window = [];
  for (let step = 0; step < Math.min(limit, ordered.length); step += 1) {
    window.push(ordered[(offset + step) % ordered.length]);
  }
  return window.map((item) => ({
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
    // Rotating window instead of a fixed head slice: with 24 competitor brands
    // per language, slice(0, 7) would let only the first brands be linked and
    // would leave the newer brands orphaned in the sitemap. Starting each page
    // at (index * 7) mod N spreads the seven cards evenly over the whole set,
    // so every brand gets the same number of inbound links.
    const n = Math.max(1, alts.length);
    // `all` above already dropped the current topic, so the page's position is
    // taken from the ordered topic set instead of searching the reduced list.
    const self = ALT_TOPIC_ORDER.indexOf(excludeTopic);
    const start = (Math.max(0, self) * 7) % n;
    const rotated = [];
    for (let i = 0; i < n && rotated.length < 7; i += 1) {
      const item = alts[(start + i) % n];
      if (item && item.topic !== excludeTopic) rotated.push(item);
    }
    chosen = [...rotated, ...byPriority.slice(0, 5)];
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
  } else if (['brand', 'vsSugo', 'sugoAlt', 'sigoHub'].includes(excludeTopic)) {
    const brandCluster = byPriority.filter((item) =>
      ['brand', 'vsSugo', 'sugoAlt', 'sigoHub'].includes(item.topic),
    );
    const rest = byPriority.filter(
      (item) => !['brand', 'vsSugo', 'sugoAlt', 'sigoHub'].includes(item.topic),
    );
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
  for (const card of priorityWomenCards(lang, 3, excludeTopic)) {
    if (!have.has(card.href)) {
      have.add(card.href);
      cards.push(card);
    }
  }
  for (const card of priorityNewCards(lang, 6, excludeTopic)) {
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

// One visible support action on every agency surface: the locale's agency hub,
// each province/country page and the agency application. It opens a pre-filled
// mailto draft at the address already published in the footer, so a visitor who
// is not ready to submit a form still has a way to ask a question.
function agencyContactBand(page) {
  const data = page.data || {};
  const isAgencySurface =
    page.type === 'agencyLocal'
    || (page.type === 'landing' && data.topic === 'agency')
    || (page.type === 'apply' && page.program === 'agency')
    // The agency guide is where readers actually ask questions, so it gets the
    // same one-click mail route as the program pages.
    || (page.type === 'post' && data.topic === 'agency-earn-guide');
  if (!isAgencySurface) return '';
  const code = page.lang.code;
  const placeName = page.type === 'agencyLocal' ? data.name : '';
  const c = supportMailto(code, placeName);
  return `    <section class="section section--tight" id="agency-contact">
      <div class="wrap">
        <div class="guide-panel">
          <h2>${escapeHtml(c.h)}</h2>
          <p>${escapeHtml(c.p)}</p>
          <p class="hero-actions"><a class="btn btn--primary" href="${escapeHtml(c.href)}">${escapeHtml(c.label)}</a><a class="btn btn--ghost" href="${escapeHtml(SITE.support)}">${escapeHtml(page.lang.labels.contact)}</a></p>
          <p class="hero-note"><a href="mailto:${escapeHtml(c.email)}">${escapeHtml(c.email)}</a></p>
        </div>
      </div>
    </section>
`;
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

${brandTeaser(lang.code)}
${aboutTeaser(lang)}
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

function earnCalculator(calc) {
  if (!calc) return '';
  const coinUsd = Number(calc.usdPerCoin) || 0.008;
  const share = Number.isFinite(Number(calc.creatorShare)) ? Number(calc.creatorShare) : 0.6;
  const minCoins = Number(calc.minCoins) || 20;
  const maxCoins = Number(calc.maxCoins) || 70;
  const minutes = Number(calc.minutesDefault) || 60;
  const days = Number(calc.daysDefault) || 4;
  const price = Math.min(maxCoins, Math.max(minCoins, Number(calc.priceDefault) || minCoins));
  const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
  const gross = round2(minutes * days * 4.33 * price * coinUsd);
  const creator = round2(gross * share);
  const usd = (value) => `$${value.toFixed(2)}`;
  const minutesLabel = calc.minutesLabel || 'Minutos al día';
  const daysLabel = calc.daysLabel || 'Días por semana';
  const priceLabel = calc.priceLabel || 'Precio por minuto (coins)';
  return `    <section class="section section--tight guide-section earn-calc-section">
      <div class="wrap">
        <div class="guide-panel earn-calc" data-earn-calc data-coin-usd="${coinUsd}" data-creator-share="${share}" data-min-coins="${minCoins}" data-max-coins="${maxCoins}">
          <h2>${escapeHtml(calc.title || '')}</h2>
          ${calc.intro ? `<p class="earn-calc-intro">${escapeHtml(calc.intro)}</p>` : ''}
          <div class="earn-calc-grid">
            <label class="earn-calc-field">
              <span>${escapeHtml(minutesLabel)}</span>
              <input type="range" min="10" max="480" step="10" value="${minutes}" data-calc-minutes aria-label="${escapeHtml(minutesLabel)}">
              <output data-calc-minutes-out>${minutes} min</output>
            </label>
            <label class="earn-calc-field">
              <span>${escapeHtml(daysLabel)}</span>
              <input type="range" min="1" max="7" step="1" value="${days}" data-calc-days aria-label="${escapeHtml(daysLabel)}">
              <output data-calc-days-out>${days} ${days === 1 ? 'día' : 'días'}</output>
            </label>
            <label class="earn-calc-field">
              <span>${escapeHtml(priceLabel)}</span>
              <input type="range" min="${minCoins}" max="${maxCoins}" step="1" value="${price}" data-calc-price aria-label="${escapeHtml(priceLabel)}">
              <output data-calc-price-out>${price} coins</output>
            </label>
          </div>
          <div class="earn-calc-results" aria-live="polite">
            <div><span>${escapeHtml(calc.grossLabel || '')}</span><strong data-calc-gross>${usd(gross)}</strong></div>
            <div class="earn-calc-highlight"><span>${escapeHtml(calc.creatorLabel || '')}</span><strong data-calc-creator>${usd(creator)}</strong></div>
          </div>
          ${calc.note ? `<p class="earn-calc-note">${escapeHtml(calc.note)}</p>` : ''}
        </div>
      </div>
    </section>
`;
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
  const chipsSection =
    data.chips && data.chips.items && data.chips.items.length
      ? `    <section class="section section--tight">
      <div class="wrap">
        <h2>${escapeHtml(data.chips.title)}</h2>
        <p class="cluster-links">${data.chips.items
          .map(
            (item, index) =>
              (data.chipLinks && data.chipLinks[index]
                ? `<a class="pill-link" href="${escapeHtml(data.chipLinks[index].href)}">${escapeHtml(item)}</a>`
                : `<span class="pill-link">${escapeHtml(item)}</span>`),
          )
          .join('')}</p>
      </div>
    </section>
`
      : '';
  // The agency hub lists every province or country page so the location cluster
  // is reachable from the hub itself, not only from the sitemap.
  const isAgencyHub = page.type === 'landing' && data.topic === 'agency';
  const hubGrid = isAgencyHub ? agencyHubGrid(lang.code) : null;
  const gridSection =
    hubGrid && hubGrid.length
      ? `    <section class="section section--tight" id="agency-locations">
      <div class="wrap">
        <div class="guide-panel">${hubGrid
          .map(
            (group) =>
              `<h2>${escapeHtml(group.h)}</h2><p class="cluster-links">${group.items
                .map(
                  (item) => `<a class="pill-link" href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a>`,
                )
                .join('')}</p>`,
          )
          .join('')}${
          agencyHubGridNote(lang.code)
            ? `<p class="hero-note">${escapeHtml(agencyHubGridNote(lang.code))}</p>`
            : ''
        }</div>
      </div>
    </section>
`
      : '';
  const applyBand = data.applyCta
    ? `    <section class="section section--tight">
      <div class="wrap">
        <div class="guide-panel">
          <h2>${escapeHtml(data.applyCta.title)}</h2>
          <p>${escapeHtml(data.applyCta.body)}</p>
          <p class="hero-actions"><a class="btn btn--primary" href="${escapeHtml(data.applyCta.href)}">${escapeHtml(data.applyCta.label)}</a></p>
        </div>
        ${
          data.notice
            ? `<div class="notice geo-notice"><p><strong>${escapeHtml(data.notice.h)}</strong></p><p>${escapeHtml(data.notice.p)}</p></div>`
            : ''
        }
      </div>
    </section>
`
      : '';
  const earnCalcSection = earnCalculator(data.calculator);
  const shareRow =
    data.share && data.share.text
      ? `
        <p class="earn-share"><a class="btn btn--primary" href="https://wa.me/?text=${encodeURIComponent(data.share.text)}" target="_blank" rel="noopener noreferrer" data-share="whatsapp">${escapeHtml(data.share.label || 'WhatsApp')}</a></p>`
      : '';
  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page, [{ label: trim(data.h1, 56), href: page.path }])}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(labels.features)}</p>
        <h1>${escapeHtml(data.h1)}</h1>
        <p class="page-lead">${escapeHtml(data.intro)}</p>${factChips}
        ${storeButtons(lang)}${shareRow}
      </div>
    </section>
${earnCalcSection}${stepsSection}${factsSection}${chipsSection}${checklistSection}    <section class="section">
      <div class="wrap prose">${sections}</div>
    </section>
    ${linksSection}${gridSection}${applyBand}${agencyContactBand(page)}${faqBlock(lang, data.faqs, lang.faqPage.h1)}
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

// Company / about page: entity facts first, then the written sections, the
// structured company card, contact block and the FAQ that answers the questions
// search engines' AI summaries are actually trying to resolve.
function renderAbout(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const copy = page.data.copy;
  const factChips = `<p class="hero-note guide-facts">${copy.quickFacts
    .map((item) => `<span>${ICONS.check}${escapeHtml(item)}</span>`)
    .join('')}</p>`;
  const summaryItems = copy.summary.items
    .map((item) => `<li>${ICONS.check}<span>${escapeHtml(item)}</span></li>`)
    .join('');
  const sections = copy.sections
    .map((section) => {
      const paragraphs = (section.p || []).map((text) => `<p>${escapeHtml(text)}</p>`).join('');
      const list =
        Array.isArray(section.list) && section.list.length
          ? `<h3>${escapeHtml(section.listTitle || '')}</h3><ul class="check-list">${section.list
              .map((item) => `<li>${ICONS.check}<span>${escapeHtml(item)}</span></li>`)
              .join('')}</ul>`
          : '';
      return `<article class="prose-block" id="${escapeHtml(section.id)}"><h2>${escapeHtml(section.h)}</h2>${paragraphs}${list}</article>`;
    })
    .join('');
  const factRows = copy.facts.rows
    .map(([label, value]) => `<div class="about-fact"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`)
    .join('');
  const safetyHref = helpPathFor(lang.code, 'safetyCenter') || SITE.childSafety;
  const cards = [
    { href: `/${lang.code}/${lang.slugs.download}/`, title: copy.related.items[0].title, body: copy.related.items[0].body },
    { href: `/${lang.code}/${lang.slugs.features}/`, title: copy.related.items[1].title, body: copy.related.items[1].body },
    { href: safetyHref, title: copy.related.items[2].title, body: copy.related.items[2].body },
    { href: applyPathFor(lang.code, 'creator'), title: copy.related.items[3].title, body: copy.related.items[3].body },
    { href: SITE.support, title: labels.contact, body: labels.ageNote },
  ];
  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page)}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(labels.company)}</p>
        <h1>${escapeHtml(copy.h1)}</h1>
        <p class="page-lead">${escapeHtml(copy.lead)}</p>${factChips}
        <p class="post-meta"><span>${escapeHtml(labels.updated)}: ${escapeHtml(ABOUT_UPDATED_LABEL[lang.code] || ABOUT_UPDATED)}</span></p>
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
    <section class="section section--tight" id="facts">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(labels.company)}</p>
          <h2>${escapeHtml(copy.facts.title)}</h2>
        </div>
        <dl class="about-facts">${factRows}</dl>
      </div>
    </section>
    <section class="section">
      <div class="wrap prose">${sections}</div>
    </section>
    <section class="section section--tight">
      <div class="wrap">
        <div class="guide-panel" id="contact">
          <h2>${escapeHtml(copy.contact.title)}</h2>
          <p>${escapeHtml(copy.contact.body)} <a href="mailto:${SITE.email}">${SITE.email}</a></p>
          <p class="about-links">
            <a class="btn btn--ghost" href="${SITE.support}">${escapeHtml(labels.contact)} ${ICONS.arrow}</a>
            <a href="https://www.litxtech.com" target="_blank" rel="noopener">litxtech.com</a>
            <a href="https://www.instagram.com/sigochatapp/" target="_blank" rel="noopener">Instagram</a>
          </p>
        </div>
      </div>
    </section>
    ${faqBlock(lang, copy.faqs, ABOUT_FAQ_TITLES[lang.code] || copy.summary.title)}
    ${relatedSection(page, cards, copy.related.title)}
    ${cta(page)}`;
}

// Short company block for the homepage of a locale that has written copy. It puts
// the publisher, registration and brand-name facts on the page search engines
// already trust most for the brand query.
function aboutTeaser(lang) {
  const teaser = ABOUT_TEASERS[lang.code];
  if (!teaser) return '';
  return `    <section class="section section--tight" id="company">
      <div class="wrap">
        <div class="guide-panel about-panel">
          <p class="kicker">${escapeHtml(teaser.kicker)}</p>
          <h2>${escapeHtml(teaser.h2)}</h2>
          <p>${escapeHtml(teaser.p)}</p>
          <p class="about-links">
            <a class="btn btn--ghost" href="${aboutPathFor(lang.code)}">${escapeHtml(teaser.cta)} ${ICONS.arrow}</a>
            <a href="mailto:${SITE.email}">${SITE.email}</a>
          </p>
        </div>
      </div>
    </section>
`;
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

function geoNoticeBlock(lang) {
  const notice = geoNotice(lang.code);
  const links = notice.links
    .map((item) => `<a class="pill-link" href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a>`)
    .join('');
  return `<div class="notice geo-notice"><p><strong>${escapeHtml(notice.title)}</strong></p><p>${escapeHtml(notice.body)}</p><p class="cluster-links">${links}</p></div>`;
}

function countryFigure(image) {
  const srcset = image.srcset.map((item) => `${item.src} ${item.width}w`).join(', ');
  return `<figure class="country-figure">
          <img src="${image.src}" srcset="${srcset}" sizes="${escapeHtml(image.sizes)}" alt="${escapeHtml(image.alt)}" title="${escapeHtml(image.title)}" width="${image.width}" height="${image.height}" loading="lazy" decoding="async">
          <figcaption>${escapeHtml(image.caption)}</figcaption>
        </figure>
        `;
}

function renderCountry(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const country = page.data;
  const regionalImage = countryPageImage(country);
  const figure = regionalImage ? countryFigure(regionalImage) : '';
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
  // The country page and its agency page describe the same place, so the country
  // page hands the agency cluster a geo-matched anchor instead of leaving that
  // authority to the sitemap. AGENCY_LABELS is declared further down this module.
  const countryAgencyHref = agencyLinkForCountry(country);
  const agencyPill = countryAgencyHref
    ? `<a class="pill-link" href="${escapeHtml(countryAgencyHref)}">${escapeHtml(
        AGENCY_LABELS[country.language] || AGENCY_LABELS.en,
      )} · ${escapeHtml(country.name)}</a>`
    : '';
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
        ${topicLinks || agencyPill ? `<p class="cluster-links">${topicLinks}${agencyPill}</p>` : ''}
        ${storeButtons(lang)}
      </div>
    </section>
    <section class="section">
      <div class="wrap prose">${figure}${sections}</div>
    </section>
${brandTeaser(lang.code)}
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
  const cityAgencyHref = agencyLinkForCity(city);
  const cityAgencyPill = cityAgencyHref
    ? `<a class="pill-link" href="${escapeHtml(cityAgencyHref)}">${escapeHtml(
        AGENCY_LABELS[lang.code] || AGENCY_LABELS.en,
      )} · ${escapeHtml(city.name)}</a>`
    : '';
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
        <p class="cluster-links"><a class="pill-link" href="${countryHref}">${escapeHtml(city.countryName)}</a>${siblingLinks}${cityAgencyPill}</p>
        ${storeButtons(lang)}
      </div>
    </section>
    <section class="section">
      <div class="wrap prose">${sections}</div>
    </section>
    ${faqBlock(lang, city.faqs, lang.faqPage.h1)}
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
  ].slice(0, 10);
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
  en: 'Sigo Chat app — private conversations and nearby discovery and an optional feed.',
  tr: 'Sigo Chat uygulaması — özel sohbetler ve yakınındaki profiller, paylaşım isteğe bağlı.',
  es: 'App Sigo Chat: conversaciones privadas y perfiles cercanos, con feed opcional.',
  ar: 'تطبيق Sigo Chat: محادثات خاصة واكتشاف ملفات قريبة دون خلاصة عامة.',
  fil: 'Sigo Chat app — pribadong usapan at malalapit na profile, opsyonal ang feed.',
  pt: 'App Sigo Chat: conversas privadas e perfis próximos, com feed opcional.',
  fr: 'Application Sigo Chat : conversations privées et profils à proximité, avec un fil optionnel.',
  de: 'Sigo Chat App: private Gespräche und Profile in der Nähe, mit optionalem Feed.',
  ru: 'Приложение Sigo Chat: личные беседы и анкеты рядом, публичная лента — по желанию.',
  hi: 'Sigo Chat ऐप — निजी बातचीत और आस-पास की प्रोफ़ाइलें, पब्लिक फ़ीड वैकल्पिक है।',
  id: 'Aplikasi Sigo Chat — obrolan pribadi dan profil di sekitar, dengan feed opsional.',
  th: 'แอป Sigo Chat — แชตส่วนตัวและโปรไฟล์ใกล้คุณ ฟีดสาธารณะเลือกได้',
  ja: 'Sigo Chat アプリ — 公開フィードは任意のプライベートチャットと近くのプロフィール。',
  ko: 'Sigo Chat 앱 — 공개 피드는 선택, 대화는 비공개와 주변 프로필.',
  zh: 'Sigo Chat 应用——私密聊天与附近资料，公开动态可选。',
  ms: 'Aplikasi Sigo Chat — sembang peribadi dan profil berdekatan, dengan suapan yang boleh dipilih.',
  fa: 'اپلیکیشن Sigo Chat — گفتگوهای خصوصی و پروفایل‌های نزدیک، فید عمومی اختیاری.',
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
  // Related posts rotate through the catalogue instead of always pointing at the
  // first three entries. With a fixed list, 142 posts only ever received the one
  // link from the blog index and Search Console kept them "Crawled – currently
  // not indexed"; walking the neighbours gives every post three inbound links.
  const allPosts = postsForLanguage(lang.code);
  const ownIndex = allPosts.findIndex((p) => p.key === post.key);
  const relatedPosts = [];
  if (ownIndex >= 0 && allPosts.length > 4) {
    for (const step of [1, 2, 3]) {
      const candidate = allPosts[(ownIndex + step) % allPosts.length];
      if (!candidate || candidate.key === post.key) continue;
      relatedPosts.push({
        href: `/${lang.code}/${lang.slugs.blog}/${candidate.slug}/`,
        title: candidate.title,
        body: candidate.description,
      });
    }
  }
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
    ${agencyContactBand(page)}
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
          <img class="showcase-logo" src="/assets/sigo-logo-round.png" alt="${escapeHtml(copy.logo)}" width="56" height="56">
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

const APPLY_FORM_COPY = {
  en: {
    contactLegend: 'Contact Information',
    fullName: 'Full Name',
    email: 'Email',
    phone: 'Phone',
    preferredLanguage: 'Preferred Language',
    locationLegend: 'Location',
    country: 'Country',
    city: 'City',
    select: 'Select…',
    businessLegend: 'Business Details',
    companyName: 'Company Name',
    legalName: 'Legal Name',
    businessType: 'Business Type',
    businessTypes: { individual: 'Individual', company: 'Company', network: 'Network', media: 'Media', other: 'Other' },
    website: 'Website',
    agencyModel: 'Agency Model',
    agencyModels: { acquisition: 'User Acquisition', creator_management: 'Creator Management', both: 'Both' },
    aboutYouLegend: 'About You',
    experience: 'Experience (brief description)',
    motivation: 'Motivation (why do you want to join?)',
    firstName: 'First Name',
    lastName: 'Last Name',
    agencyTitle: 'Agency Name',
    whatsapp: 'WhatsApp',
    telegram: 'Telegram',
    optionalTag: 'optional',
    contactHelp: 'We contact approved agencies on WhatsApp or Telegram, so an email address is optional.',
    qaLegend: 'Three Short Questions',
    qAdult: 'Do you chat 18+?',
    qAdultYes: 'Yes',
    qAdultNo: 'No',
    qAdultPartial: 'Partly',
    qHours: 'How many hours a day do you spend in the app?',
    qHours4: 'About 4 hours',
    qHours8: 'About 8 hours',
    qHours12: '12 hours or more',
    qVideo: 'Have you done video chat at an agency or a Sigo-like app before?',
    qVideoYes: 'Yes',
    qVideoNo: 'Not yet',
    photosLegend: 'Your Photos',
    photoSelfie: 'Selfie',
    photoFullBody: 'Full body',
    photoExtra: 'Extra photo',
    photoHint: 'JPG, PNG or WEBP, up to 5 MB each. Photos are only used to review your application.',
    msgPhotos: 'Please add a selfie and a full body photo.',
    msgFileType: 'Unsupported file "{name}". Use JPG, PNG or WEBP up to 5 MB.',
    msgUploading: 'Uploading photos…',
    msgUploadFailed: 'Could not upload "{name}". Please try again.',
    consentTermsBefore: 'I accept the ',
    termsLink: 'Terms',
    consentTermsAfter: '',
    consentPrivacyBefore: 'I accept the ',
    privacyLink: 'Privacy Policy',
    consentPrivacyAfter: '',
    consentMarketing: 'Send me updates about the program',
    submit: 'Submit Application',
    msgRequired: 'Please fill in all required fields.',
    msgSubmitting: 'Submitting…',
    msgSuccess: 'Application submitted! Your reference: {ref}. We will contact you within 2-3 business days.',
    msgError: 'Error: {error}. Please try again or contact support@litxtech.com.',
  },
  tr: {
    contactLegend: 'İletişim Bilgileri',
    fullName: 'Ad Soyad',
    email: 'E-posta',
    phone: 'Telefon',
    preferredLanguage: 'Tercih Edilen Dil',
    locationLegend: 'Konum',
    country: 'Ülke',
    city: 'Şehir',
    select: 'Seç…',
    businessLegend: 'İşletme Bilgileri',
    companyName: 'Şirket Adı',
    legalName: 'Yasal Ad',
    businessType: 'İşletme Türü',
    businessTypes: { individual: 'Bireysel', company: 'Şirket', network: 'Ağ / Network', media: 'Medya', other: 'Diğer' },
    website: 'Web Sitesi',
    agencyModel: 'Ajans Modeli',
    agencyModels: { acquisition: 'Kullanıcı Kazanımı', creator_management: 'İçerik Üretici Yönetimi', both: 'İkisi de' },
    aboutYouLegend: 'Hakkında',
    experience: 'Deneyim (kısa açıklama)',
    motivation: 'Motivasyon (neden katılmak istiyorsun?)',
    firstName: 'Ad',
    lastName: 'Soyad',
    agencyTitle: 'Ajans Adı',
    whatsapp: 'WhatsApp',
    telegram: 'Telegram',
    optionalTag: 'opsiyonel',
    contactHelp: 'Onaylanan ajanslarla WhatsApp veya Telegram üzerinden iletişime geçiyoruz; e-posta yazmak zorunda değilsin.',
    qaLegend: 'Üç Kısa Soru',
    qAdult: '+18 sohbet eder misin?',
    qAdultYes: 'Evet',
    qAdultNo: 'Hayır',
    qAdultPartial: 'Kısmen',
    qHours: 'Günde kaç saat uygulamada vakit ayırırsın?',
    qHours4: 'Yaklaşık 4 saat',
    qHours8: 'Yaklaşık 8 saat',
    qHours12: '12 saat ve üzeri',
    qVideo: 'Daha önce bir ajansda veya Sigo benzeri uygulamalarda görüntülü sohbet kullandın mı?',
    qVideoYes: 'Evet',
    qVideoNo: 'Henüz yok',
    photosLegend: 'Fotoğrafların',
    photoSelfie: 'Selfie',
    photoFullBody: 'Boydan',
    photoExtra: 'Ek fotoğraf',
    photoHint: 'JPG, PNG veya WEBP, her biri en fazla 5 MB. Fotoğraflar yalnızca başvurunun incelenmesi için kullanılır.',
    msgPhotos: 'Lütfen selfie ve boydan fotoğrafını ekle.',
    msgFileType: 'Bu dosya türü desteklenmiyor: {name}. JPG, PNG veya WEBP (en fazla 5 MB) yükle.',
    msgUploading: 'Fotoğraflar yükleniyor…',
    msgUploadFailed: '{name} yüklenemedi. Lütfen tekrar dene.',
    consentTermsBefore: '',
    termsLink: 'Kullanım Şartları',
    consentTermsAfter: "'nı kabul ediyorum",
    consentPrivacyBefore: '',
    privacyLink: 'Gizlilik Politikası',
    consentPrivacyAfter: "'nı kabul ediyorum",
    consentMarketing: 'Program hakkında güncellemeler almak istiyorum',
    submit: 'Başvuruyu Gönder',
    msgRequired: 'Lütfen tüm zorunlu alanları doldurun.',
    msgSubmitting: 'Gönderiliyor…',
    msgSuccess: 'Başvurun alındı! Referans numaran: {ref}. 2-3 iş günü içinde seninle iletişime geçeceğiz.',
    msgError: 'Hata: {error}. Lütfen tekrar dene veya support@litxtech.com adresine yaz.',
  },
  es: {
    contactLegend: 'Información de contacto',
    fullName: 'Nombre completo',
    email: 'Correo electrónico',
    phone: 'Teléfono',
    preferredLanguage: 'Idioma preferido',
    locationLegend: 'Ubicación',
    country: 'País',
    city: 'Ciudad',
    select: 'Selecciona…',
    businessLegend: 'Datos de la empresa',
    companyName: 'Nombre de la empresa',
    legalName: 'Nombre legal',
    businessType: 'Tipo de negocio',
    businessTypes: { individual: 'Individual', company: 'Empresa', network: 'Red', media: 'Medios', other: 'Otro' },
    website: 'Sitio web',
    agencyModel: 'Modelo de agencia',
    agencyModels: { acquisition: 'Adquisición de usuarios', creator_management: 'Gestión de creadores', both: 'Ambos' },
    aboutYouLegend: 'Sobre ti',
    experience: 'Experiencia (breve descripción)',
    motivation: 'Motivación (¿por qué quieres unirte?)',
    firstName: 'Nombre',
    lastName: 'Apellidos',
    agencyTitle: 'Nombre de la agencia',
    whatsapp: 'WhatsApp',
    telegram: 'Telegram',
    optionalTag: 'opcional',
    contactHelp: 'Contactamos con las agencias aprobadas por WhatsApp o Telegram, así que el correo es opcional.',
    qaLegend: 'Tres preguntas breves',
    qAdult: '¿Chateas +18?',
    qAdultYes: 'Sí',
    qAdultNo: 'No',
    qAdultPartial: 'En parte',
    qHours: '¿Cuántas horas al día pasas en la app?',
    qHours4: 'Unas 4 horas',
    qHours8: 'Unas 8 horas',
    qHours12: '12 horas o más',
    qVideo: '¿Has hecho videollamadas en una agencia o en una app similar a Sigo?',
    qVideoYes: 'Sí',
    qVideoNo: 'Todavía no',
    photosLegend: 'Tus fotos',
    photoSelfie: 'Selfie',
    photoFullBody: 'Cuerpo entero',
    photoExtra: 'Foto extra',
    photoHint: 'JPG, PNG o WEBP, hasta 5 MB cada una. Las fotos solo se usan para revisar tu solicitud.',
    msgPhotos: 'Añade una selfie y una foto de cuerpo entero.',
    msgFileType: 'Archivo no compatible: {name}. Sube JPG, PNG o WEBP de hasta 5 MB.',
    msgUploading: 'Subiendo fotos…',
    msgUploadFailed: 'No se pudo subir {name}. Inténtalo de nuevo.',
    consentTermsBefore: 'Acepto los ',
    termsLink: 'Términos',
    consentTermsAfter: '',
    consentPrivacyBefore: 'Acepto la ',
    privacyLink: 'Política de Privacidad',
    consentPrivacyAfter: '',
    consentMarketing: 'Quiero recibir novedades sobre el programa',
    submit: 'Enviar solicitud',
    msgRequired: 'Completa todos los campos obligatorios.',
    msgSubmitting: 'Enviando…',
    msgSuccess: '¡Solicitud enviada! Tu referencia: {ref}. Te contactaremos en 2-3 días hábiles.',
    msgError: 'Error: {error}. Inténtalo de nuevo o escribe a support@litxtech.com.',
  },
};

function renderApply(page) {
  const lang = page.lang;
  const labels = lang.labels;
  const program = page.program;
  const content = page.data.content;
  const fc = APPLY_FORM_COPY[lang.code] || APPLY_FORM_COPY.en;
  const quickFacts = page.data.quickFacts || [];
  const sectionsList = page.data.sections || [];
  const steps = page.data.steps || [];
  const faqs = page.data.faqs || [];

  const programLabels = {
    agency: { en: 'Agency Program', tr: 'Ajans Programı', es: 'Programa de Agencias' },
    acquisition_agency: { en: 'User Acquisition Agency', tr: 'Kullanıcı Kazanım Ajansı', es: 'Agencia de Adquisición' },
    creator_agency: { en: 'Creator Management Agency', tr: 'İçerik Üretici Ajansı', es: 'Gestión de Creadores' },
    creator: { en: 'Creator Program', tr: 'İçerik Üretici Programı', es: 'Programa de Creadores' },
  };
  const programLabel = programLabels[program]?.[lang.code] || programLabels[program]?.en || 'Application';

  // Country list (shared with the Global Partner application forms).
  const countries = APPLY_COUNTRIES;
  // Ajans ailesi (agency + iki alt program) aynı geniş formu kullanır:
  // ad/soyad, WhatsApp/Telegram, üç kısa soru ve selfie + boydan fotoğraf.
  const isAgency = program !== 'creator';

  const formHtml = `
    <form class="apply-form" id="apply-form" novalidate data-program="${program}" data-msg-required="${escapeHtml(fc.msgRequired)}" data-msg-submitting="${escapeHtml(fc.msgSubmitting)}" data-msg-success="${escapeHtml(fc.msgSuccess)}" data-msg-error="${escapeHtml(fc.msgError)}" data-msg-submit="${escapeHtml(fc.submit)}" data-msg-photos="${escapeHtml(fc.msgPhotos)}" data-msg-file-type="${escapeHtml(fc.msgFileType)}" data-msg-uploading="${escapeHtml(fc.msgUploading)}" data-msg-upload-failed="${escapeHtml(fc.msgUploadFailed)}">
      <input type="hidden" name="program" value="${program}">
      <input type="hidden" name="website" value="" aria-hidden="true">

      <fieldset>
        <legend>${escapeHtml(fc.contactLegend)}</legend>
        ${isAgency ? `
        <div class="form-row">
          <label>${escapeHtml(fc.firstName)} *<input type="text" name="first_name" required maxlength="60" autocomplete="given-name"></label>
          <label>${escapeHtml(fc.lastName)} *<input type="text" name="last_name" required maxlength="60" autocomplete="family-name"></label>
        </div>
        <div class="form-row">
          <label>${escapeHtml(fc.agencyTitle)} *<input type="text" name="agency_title" required minlength="2" maxlength="120"></label>
          <label>${escapeHtml(fc.preferredLanguage)}<select name="preferred_language">
            <option value="en">English</option><option value="tr">Türkçe</option><option value="es">Español</option>
            <option value="ar">العربية</option><option value="fr">Français</option><option value="de">Deutsch</option>
            <option value="ru">Русский</option><option value="pt">Português</option><option value="fil">Filipino</option>
            <option value="zh">中文</option><option value="hi">हिन्दी</option>
          </select></label>
        </div>
        <div class="form-row">
          <label>${escapeHtml(fc.whatsapp)} *<input type="tel" name="whatsapp" required autocomplete="tel" placeholder="+90 555 111 22 33"></label>
          <label>${escapeHtml(fc.telegram)} *<input type="text" name="telegram" required placeholder="@kullaniciadi"></label>
        </div>
        <div class="form-row">
          <label>${escapeHtml(fc.email)} (${escapeHtml(fc.optionalTag)})<input type="email" name="email" autocomplete="email"></label>
          <p class="apply-help">${escapeHtml(fc.contactHelp)}</p>
        </div>` : `
        <div class="form-row">
          <label>${escapeHtml(fc.fullName)} *<input type="text" name="full_name" required autocomplete="name"></label>
          <label>${escapeHtml(fc.email)} *<input type="email" name="email" required autocomplete="email"></label>
        </div>
        <div class="form-row">
          <label>${escapeHtml(fc.phone)} *<input type="tel" name="phone" required autocomplete="tel" placeholder="+1 234 567 8900"></label>
          <label>${escapeHtml(fc.preferredLanguage)}<select name="preferred_language">
            <option value="en">English</option><option value="tr">Türkçe</option><option value="es">Español</option>
            <option value="ar">العربية</option><option value="fr">Français</option><option value="de">Deutsch</option>
            <option value="ru">Русский</option><option value="pt">Português</option><option value="zh">中文</option>
            <option value="ja">日本語</option><option value="ko">한국어</option><option value="hi">हिन्दी</option>
          </select></label>
        </div>`}
      </fieldset>

      <fieldset>
        <legend>${escapeHtml(fc.locationLegend)}</legend>
        <div class="form-row">
          <label>${escapeHtml(fc.country)} *<select name="country_code" required>
            <option value="">${escapeHtml(fc.select)}</option>
            ${countries.map(([code, name]) => `<option value="${code}">${name}</option>`).join('')}
          </select></label>
          <label>${escapeHtml(fc.city)} *<input type="text" name="city" required list="city-list" autocomplete="address-level2"></label>
        </div>
        <datalist id="city-list"></datalist>
      </fieldset>

      ${isAgency ? `
      <fieldset class="apply-qa">
        <legend>${escapeHtml(fc.qaLegend)}</legend>
        <p class="qa-q">${escapeHtml(fc.qAdult)}</p>
        <div class="qa-options">
          <label class="qa-chip"><input type="radio" name="qa_adult_chat" value="yes" required><span>${escapeHtml(fc.qAdultYes)}</span></label>
          <label class="qa-chip"><input type="radio" name="qa_adult_chat" value="no"><span>${escapeHtml(fc.qAdultNo)}</span></label>
          <label class="qa-chip"><input type="radio" name="qa_adult_chat" value="partial"><span>${escapeHtml(fc.qAdultPartial)}</span></label>
        </div>
        <p class="qa-q">${escapeHtml(fc.qHours)}</p>
        <div class="qa-options">
          <label class="qa-chip"><input type="radio" name="qa_hours_per_day" value="4" required><span>${escapeHtml(fc.qHours4)}</span></label>
          <label class="qa-chip"><input type="radio" name="qa_hours_per_day" value="8"><span>${escapeHtml(fc.qHours8)}</span></label>
          <label class="qa-chip"><input type="radio" name="qa_hours_per_day" value="12"><span>${escapeHtml(fc.qHours12)}</span></label>
        </div>
        <p class="qa-q">${escapeHtml(fc.qVideo)}</p>
        <div class="qa-options">
          <label class="qa-chip"><input type="radio" name="qa_previous_video_chat" value="true" required><span>${escapeHtml(fc.qVideoYes)}</span></label>
          <label class="qa-chip"><input type="radio" name="qa_previous_video_chat" value="false"><span>${escapeHtml(fc.qVideoNo)}</span></label>
        </div>
      </fieldset>

      <fieldset class="apply-photos-group">
        <legend>${escapeHtml(fc.photosLegend)}</legend>
        <p class="apply-help">${escapeHtml(fc.photoHint)}</p>
        <div class="apply-photos">
          <label class="photo-tile" data-photo-kind="selfie">
            <input type="file" name="photo_selfie" accept="image/jpeg,image/png,image/webp" required>
            <span class="photo-preview" aria-hidden="true"><span class="photo-plus">+</span></span>
            <span class="photo-title">${escapeHtml(fc.photoSelfie)} *</span>
          </label>
          <label class="photo-tile" data-photo-kind="full_body">
            <input type="file" name="photo_full_body" accept="image/jpeg,image/png,image/webp" required>
            <span class="photo-preview" aria-hidden="true"><span class="photo-plus">+</span></span>
            <span class="photo-title">${escapeHtml(fc.photoFullBody)} *</span>
          </label>
          <label class="photo-tile" data-photo-kind="other">
            <input type="file" name="photo_extra" accept="image/jpeg,image/png,image/webp">
            <span class="photo-preview" aria-hidden="true"><span class="photo-plus">+</span></span>
            <span class="photo-title">${escapeHtml(fc.photoExtra)}</span>
          </label>
        </div>
      </fieldset>` : ''}

      ${program !== 'creator' ? `
      <fieldset>
        <legend>${escapeHtml(fc.businessLegend)}</legend>
        <div class="form-row">
          <label>${escapeHtml(fc.companyName)}<input type="text" name="company_name" autocomplete="organization"></label>
          <label>${escapeHtml(fc.legalName)}<input type="text" name="legal_name"></label>
        </div>
        <div class="form-row">
          <label>${escapeHtml(fc.businessType)}<select name="business_type">
            <option value="individual">${escapeHtml(fc.businessTypes.individual)}</option><option value="company">${escapeHtml(fc.businessTypes.company)}</option>
            <option value="network">${escapeHtml(fc.businessTypes.network)}</option><option value="media">${escapeHtml(fc.businessTypes.media)}</option><option value="other">${escapeHtml(fc.businessTypes.other)}</option>
          </select></label>
          <label>${escapeHtml(fc.website)}<input type="url" name="website_url" placeholder="https://"></label>
        </div>
        ${program === 'agency' || program === 'acquisition_agency' || program === 'creator_agency' ? `
        <label>${escapeHtml(fc.agencyModel)}<select name="agency_model">
          <option value="acquisition">${escapeHtml(fc.agencyModels.acquisition)}</option><option value="creator_management">${escapeHtml(fc.agencyModels.creator_management)}</option>
          <option value="both">${escapeHtml(fc.agencyModels.both)}</option>
        </select></label>` : ''}
      </fieldset>` : ''}

      ${program === 'creator' ? `
      <fieldset>
        <legend>${escapeHtml(fc.aboutYouLegend)}</legend>
        <label>${escapeHtml(fc.experience)}<textarea name="experience" rows="3"></textarea></label>
      </fieldset>` : ''}

      <fieldset>
        <label>${escapeHtml(fc.motivation)}<textarea name="motivation" rows="3"></textarea></label>
      </fieldset>

      <fieldset class="consent-group">
        <label class="checkbox"><input type="checkbox" name="consent_terms" required> ${escapeHtml(fc.consentTermsBefore)}<a href="/legal/terms" target="_blank">${escapeHtml(fc.termsLink)}</a>${escapeHtml(fc.consentTermsAfter)} *</label>
        <label class="checkbox"><input type="checkbox" name="consent_privacy" required> ${escapeHtml(fc.consentPrivacyBefore)}<a href="/legal/privacy" target="_blank">${escapeHtml(fc.privacyLink)}</a>${escapeHtml(fc.consentPrivacyAfter)} *</label>
        <label class="checkbox"><input type="checkbox" name="consent_marketing"> ${escapeHtml(fc.consentMarketing)}</label>
      </fieldset>

      <button type="submit" class="btn btn--primary btn--big">${escapeHtml(fc.submit)}</button>
      <div class="form-status" id="form-status" hidden></div>
    </form>`;

  const factChips = quickFacts.length
    ? `\n        <p class="hero-note guide-facts">${quickFacts
        .map((item) => `<span>${ICONS.check}${escapeHtml(item)}</span>`)
        .join('')}</p>`
    : '';

  const stepsSection =
    steps.length
      ? `    <section class="section section--tight guide-section">
      <div class="wrap">
        <div class="section-head">
          <h2>${escapeHtml(page.data.stepsTitle || '')}</h2>
        </div>
        <ol class="steps guide-steps">${steps
          .map(
            (step, index) =>
              `<li class="step"><span class="step-num" aria-hidden="true">${index + 1}</span><div><h3>${escapeHtml(step.h)}</h3><p>${escapeHtml(step.p)}</p></div></li>`,
          )
          .join('')}</ol>
      </div>
    </section>
`
      : '';

  const sectionsHtml = sectionsList
    .map((section) => `<article class="prose-block"><h2>${escapeHtml(section.h)}</h2><p>${escapeHtml(section.p)}</p></article>`)
    .join('');
  const sectionsSection = sectionsHtml
    ? `    <section class="section">
      <div class="wrap prose">${sectionsHtml}</div>
    </section>
`
    : '';

  const faqSection = faqs.length ? `${faqBlock(lang, faqs, content.faqTitle || programLabel)}\n` : '';

  const relatedLinks = [];
  // The three sub-program pages used to be orphans: nothing linked to them, so
  // Search Console crawled the URL list but never indexed the pages. Each
  // application page now cross-links the sibling programs, which turns the
  // funnel into one small closed cluster.
  for (const sibling of APPLY_PROGRAMS) {
    if (sibling === program) continue;
    const label = programLabels[sibling]?.[lang.code] || programLabels[sibling]?.en || 'Application';
    relatedLinks.push({ href: applyPathFor(lang.code, sibling), label });
  }
  const agencyLanding = agencyHref(lang);
  if (agencyLanding) relatedLinks.push({ href: agencyLanding, label: AGENCY_LABELS[lang.code] || AGENCY_LABELS.en });
  const agencyGuide = (postsForLanguage(lang.code) || []).find((post) => post.topic === 'agency-earn-guide');
  if (agencyGuide && lang.slugs.blog) {
    relatedLinks.push({ href: `/${lang.code}/${lang.slugs.blog}/${agencyGuide.slug}/`, label: trim(agencyGuide.title, 58) });
  }
  const linksSection = relatedLinks.length
    ? `    <section class="section section--tight">
      <div class="wrap">
        <h2>${escapeHtml(labels.related)}</h2>
        <p class="cluster-links">${relatedLinks
          .map((item) => `<a class="pill-link" href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a>`)
          .join('')}</p>
      </div>
    </section>
`
    : '';

  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page, [{ label: programLabel, href: page.path }])}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(programLabel)}</p>
        <h1>${escapeHtml(page.h1)}</h1>
        <p class="page-lead">${escapeHtml(page.intro)}</p>${factChips}
      </div>
    </section>
    <section class="section">
      <div class="wrap">
        ${formHtml}
      </div>
    </section>
${stepsSection}${sectionsSection}${faqSection}${agencyContactBand(page)}${linksSection}`;
}

// ---------------------------------------------------------------------------
// SigoChat Global Agency & Partner Ecosystem pages
// ---------------------------------------------------------------------------

// Country list shared by the apply and partner forms.
const APPLY_COUNTRIES = [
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

// Icon per partner track, reusing the existing inline SVG set.
const PARTNER_TRACK_META = {
  host: { icon: 'video' },
  agency: { icon: 'chat' },
  'country-manager': { icon: 'pin' },
  investor: { icon: 'globe' },
};

// Language choices offered in the partner forms (mirrors the apply form).
const APPLY_LANGUAGE_OPTIONS = [
  ['en', 'English'], ['tr', 'Türkçe'], ['es', 'Español'], ['ar', 'العربية'],
  ['fr', 'Français'], ['de', 'Deutsch'], ['ru', 'Русский'], ['pt', 'Português'],
  ['zh', '中文'], ['ja', '日本語'], ['ko', '한국어'], ['hi', 'हिन्दी'], ['id', 'Bahasa Indonesia'],
];

// Extra labels the shared apply-form copy does not carry. Every key here maps to
// a column submit_partner_application() actually stores — no field collects data
// the backend would silently drop.
const PARTNER_FIELD_LABELS = {
  en: {
    formTitle: 'Apply for this track',
    formIntro: 'Fields marked * are required. Everything else can stay empty and be discussed with our team — a short application is still read. No SigoChat account is needed to apply.',
    addressLine: 'Address line (optional)',
    registrationNumber: 'Company registration number',
    taxId: 'Tax / VAT number',
    audienceSize: 'Audience size today',
    audienceOptions: ['Under 1,000', '1,000 – 10,000', '10,000 – 50,000', '50,000 – 200,000', 'Over 200,000'],
    creatorCount: 'Hosts you work with today',
    socialLegend: 'Where we can find you',
    socialHint: 'Only our partnership team reads these. They are never published on a public page.',
    agencyName: 'Agency or studio name',
    businessLegendAgency: 'Agency details',
    businessLegendPartner: 'Organisation details',
    motivationHost: 'Tell us about your audience and when you can host',
    motivationAgency: 'How you plan to build on SigoChat',
    motivationCountry: 'Which market you can represent and why',
    motivationInvestor: 'The kind of partnership you have in mind',
    optional: 'optional',
    applyCta: 'Open the application',
    hubCta: 'See all four tracks',
    note: 'Answering takes 2–3 business days. Applying is free and commits you to nothing.',
  },
  tr: {
    formTitle: 'Bu hatta başvurun',
    formIntro: '* ile işaretli alanlar zorunludur; diğerleri boş kalabilir ve ekibimizle konuşulur — kısa başvurular da okunur. Başvurmak için SigoChat üyeliği gerekmez.',
    addressLine: 'Adres satırı (opsiyonel)',
    registrationNumber: 'Şirket sicil numarası',
    taxId: 'Vergi / KDV numarası',
    audienceSize: 'Güncel kitle büyüklüğünüz',
    audienceOptions: ['1.000 altı', '1.000 – 10.000', '10.000 – 50.000', '50.000 – 200.000', '200.000 üstü'],
    creatorCount: 'Şu anda çalıştığınız yayın sayısı',
    socialLegend: 'Sizi nerede bulabiliriz',
    socialHint: 'Bu bağlantıları yalnız ortaklık ekibimiz görür; hiçbir herkese açık sayfada yayınlanmaz.',
    agencyName: 'Ajans veya stüdyo adı',
    businessLegendAgency: 'Ajans bilgileri',
    businessLegendPartner: 'Kurum bilgileri',
    motivationHost: 'Kitlenizi ve hangi saatlerde yayın yapabildiğinizi anlatın',
    motivationAgency: 'SigoChat’te nasıl büyümeyi planlıyorsunuz',
    motivationCountry: 'Hangi pazarı temsil edebileceğinizi ve nedenini yazın',
    motivationInvestor: 'Ne tür bir ortaklık düşünüyorsunuz',
    optional: 'opsiyonel',
    applyCta: 'Başvuru formunu aç',
    hubCta: 'Dört hattı görün',
    note: 'Yanıt 2–3 iş günü içinde gelir. Başvuru ücretsizdir ve sizi hiçbir şeye bağlamaz.',
  },
  es: {
    formTitle: 'Solicita esta vía',
    formIntro: 'Los campos con * son obligatorios; los demás pueden quedar vacíos y se conversan con el equipo — las solicitudes breves también se leen. No hace falta tener cuenta en SigoChat para postularse.',
    addressLine: 'Dirección (opcional)',
    registrationNumber: 'Número de registro mercantil',
    taxId: 'Número fiscal / IVA',
    audienceSize: 'Audiencia actual',
    audienceOptions: ['Menos de 1.000', '1.000 – 10.000', '10.000 – 50.000', '50.000 – 200.000', 'Más de 200.000'],
    creatorCount: 'Anfitriones con los que trabajas hoy',
    socialLegend: 'Dónde podemos encontrarte',
    socialHint: 'Solo el equipo de alianzas los ve; nunca se publican en una página abierta.',
    agencyName: 'Nombre de la agencia o estudio',
    businessLegendAgency: 'Datos de la agencia',
    businessLegendPartner: 'Datos de la organización',
    motivationHost: 'Cuéntanos tu audiencia y cuándo puedes emitir',
    motivationAgency: 'Cómo planeas crecer en SigoChat',
    motivationCountry: 'Qué mercado puedes representar y por qué',
    motivationInvestor: 'Qué tipo de alianza tienes en mente',
    optional: 'opcional',
    applyCta: 'Abrir la solicitud',
    hubCta: 'Ver las cuatro vías',
    note: 'Respondemos en 2–3 días hábiles. Postularse es gratuito y no te compromete a nada.',
  },
};

function partnerLabels(code) {
  return PARTNER_FIELD_LABELS[code] || PARTNER_FIELD_LABELS.en;
}

function partnerFormCopy(code) {
  return { ...APPLY_FORM_COPY.en, ...(APPLY_FORM_COPY[code] || {}), ...partnerLabels(code) };
}

function partnerFormHtml(page) {
  const code = page.lang.code;
  const f = partnerFormCopy(code);
  const category = page.category;
  const program = page.program || 'agency';
  const isHost = category === 'host';
  const isAgency = category === 'agency';
  const isCountry = category === 'country-manager';
  const businessLegend = isAgency ? f.businessLegendAgency : f.businessLegendPartner;
  const motivationLabel = isHost
    ? f.motivationHost
    : isAgency
      ? f.motivationAgency
      : isCountry
        ? f.motivationCountry
        : f.motivationInvestor;
  const optionalTag = ` <span class="field-tag">${escapeHtml(f.optional)}</span>`;

  const countryOptions = APPLY_COUNTRIES.map(
    ([value, name]) => `<option value="${value}">${escapeHtml(name)}</option>`,
  ).join('');
  const languageOptions = APPLY_LANGUAGE_OPTIONS.map(
    ([value, name]) => `<option value="${value}"${value === code ? ' selected' : ''}>${escapeHtml(name)}</option>`,
  ).join('');
  const audienceOptions = f.audienceOptions
    .map((value) => `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`)
    .join('');
  const businessTypeOptions = Object.keys(f.businessTypes)
    .map((value) => `<option value="${value}">${escapeHtml(f.businessTypes[value])}</option>`)
    .join('');
  const agencyModelOptions = Object.keys(f.agencyModels)
    .map((value) => `<option value="${value}">${escapeHtml(f.agencyModels[value])}</option>`)
    .join('');

  return `
    <form class="apply-form partner-form" id="apply-form" novalidate data-msg-required="${escapeHtml(f.msgRequired)}" data-msg-submitting="${escapeHtml(f.msgSubmitting)}" data-msg-success="${escapeHtml(f.msgSuccess)}" data-msg-error="${escapeHtml(f.msgError)}" data-msg-submit="${escapeHtml(f.submit)}">
      <input type="hidden" name="program" value="${program}">
      <input type="hidden" name="website" value="" aria-hidden="true" tabindex="-1" autocomplete="off">

      <fieldset>
        <legend>${escapeHtml(f.contactLegend)}</legend>
        <div class="form-row">
          <label>${escapeHtml(f.fullName)} *<input type="text" name="full_name" required autocomplete="name"></label>
          <label>${escapeHtml(f.email)} *<input type="email" name="email" required autocomplete="email"></label>
        </div>
        <div class="form-row">
          <label>${escapeHtml(f.phone)} *<input type="tel" name="phone" required autocomplete="tel" placeholder="+1 234 567 8900"></label>
          <label>${escapeHtml(f.preferredLanguage)}<select name="preferred_language">${languageOptions}</select></label>
        </div>
      </fieldset>

      <fieldset>
        <legend>${escapeHtml(f.locationLegend)}</legend>
        <div class="form-row">
          <label>${escapeHtml(f.country)} *<select name="country_code" required>
            <option value="">${escapeHtml(f.select)}</option>${countryOptions}
          </select></label>
          <label>${escapeHtml(f.city)} *<input type="text" name="city" required list="city-list" autocomplete="address-level2"></label>
        </div>
        <label>${escapeHtml(f.addressLine)}<input type="text" name="address_line" autocomplete="address-line1"></label>
        <datalist id="city-list"></datalist>
      </fieldset>

      ${isHost ? `
      <fieldset>
        <legend>${escapeHtml(f.aboutYouLegend)}</legend>
        <div class="form-row">
          <label>${escapeHtml(f.audienceSize)}<select name="audience_size">
            <option value="">${escapeHtml(f.select)}</option>${audienceOptions}
          </select></label>
          <label>${escapeHtml(f.website)}${optionalTag}<input type="url" name="website_url" placeholder="https://"></label>
        </div>
        <label>${escapeHtml(f.experience)}${optionalTag}<textarea name="experience" rows="3"></textarea></label>
      </fieldset>` : `
      <fieldset>
        <legend>${escapeHtml(businessLegend)}</legend>
        <div class="form-row">
          <label>${escapeHtml(isAgency ? f.agencyName : f.companyName)}${isAgency ? ' *' : optionalTag}<input type="text" name="company_name"${isAgency ? ' required' : ''} autocomplete="organization"></label>
          <label>${escapeHtml(f.legalName)}${optionalTag}<input type="text" name="legal_name"></label>
        </div>
        <div class="form-row">
          <label>${escapeHtml(f.businessType)}<select name="business_type">${businessTypeOptions}</select></label>
          <label>${escapeHtml(f.website)}${optionalTag}<input type="url" name="website_url" placeholder="https://"></label>
        </div>
        <div class="form-row">
          <label>${escapeHtml(f.registrationNumber)}${optionalTag}<input type="text" name="registration_number"></label>
          <label>${escapeHtml(f.taxId)}${optionalTag}<input type="text" name="tax_id"></label>
        </div>
        ${isAgency ? `<div class="form-row">
          <label>${escapeHtml(f.agencyModel)}<select name="agency_model">${agencyModelOptions}</select></label>
          <label>${escapeHtml(f.creatorCount)}${optionalTag}<input type="number" name="creator_count" min="0" step="1" placeholder="0"></label>
        </div>
        <label>${escapeHtml(f.audienceSize)}<select name="audience_size">
          <option value="">${escapeHtml(f.select)}</option>${audienceOptions}
        </select></label>` : ''}
        <label>${escapeHtml(f.experience)}${optionalTag}<textarea name="experience" rows="3"></textarea></label>
      </fieldset>`}

      <fieldset>
        <legend>${escapeHtml(f.socialLegend)}</legend>
        <p class="field-note">${escapeHtml(f.socialHint)}</p>
        <div class="form-row">
          <label>Instagram${optionalTag}<input type="text" name="social_instagram" placeholder="@handle"></label>
          <label>TikTok${optionalTag}<input type="text" name="social_tiktok" placeholder="@handle"></label>
        </div>
        <div class="form-row">
          <label>YouTube${optionalTag}<input type="text" name="social_youtube" placeholder="https://"></label>
          <label>${escapeHtml(f.businessTypes.other)}${optionalTag}<input type="text" name="social_other" placeholder="Facebook, X, site…"></label>
        </div>
      </fieldset>

      <fieldset>
        <label>${escapeHtml(motivationLabel)}${optionalTag}<textarea name="motivation" rows="4"></textarea></label>
      </fieldset>

      <fieldset class="consent-group">
        <label class="checkbox"><input type="checkbox" name="consent_terms" required> ${escapeHtml(f.consentTermsBefore)}<a href="/legal/terms" target="_blank" rel="noopener">${escapeHtml(f.termsLink)}</a>${escapeHtml(f.consentTermsAfter)} *</label>
        <label class="checkbox"><input type="checkbox" name="consent_privacy" required> ${escapeHtml(f.consentPrivacyBefore)}<a href="/legal/privacy" target="_blank" rel="noopener">${escapeHtml(f.privacyLink)}</a>${escapeHtml(f.consentPrivacyAfter)} *</label>
        <label class="checkbox"><input type="checkbox" name="consent_marketing"> ${escapeHtml(f.consentMarketing)}</label>
        <p class="field-note">${escapeHtml(f.note)}</p>
      </fieldset>

      <button type="submit" class="btn btn--primary btn--big">${escapeHtml(f.submit)}</button>
      <div class="form-status" id="form-status" hidden></div>
    </form>`;
}

function renderPartner(page) {
  const lang = page.lang;
  const code = lang.code;
  const f = partnerFormCopy(code);
  const data = page.data;
  const content = data.content || {};
  const isHub = page.category === 'hub';
  const navLabel = PARTNER_NAV_LABELS[code] || PARTNER_NAV_LABELS.en;

  const chips = (data.quickFacts || [])
    .map((item) => `<span>${ICONS.check}${escapeHtml(item)}</span>`)
    .join('');

  const trackCards = (data.categories || [])
    .map((item) => {
      const meta = PARTNER_TRACK_META[item.key] || { icon: 'globe' };
      return `<a class="partner-card" href="${escapeHtml(item.href)}">
          <span class="partner-ico" aria-hidden="true">${ICONS[meta.icon]}</span>
          <h3>${escapeHtml(item.title)}</h3>
          <p>${escapeHtml(item.blurb)}</p>
          <span class="partner-card-cta">${escapeHtml(f.applyCta)}${ICONS.arrow}</span>
        </a>`;
    })
    .join('');

  const tracksSection = isHub
    ? `    <section class="section section--tight" id="tracks">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(SITE.brand)}</p>
          <h2>${escapeHtml(content.tracksTitle || f.hubCta)}</h2>
        </div>
        <div class="partner-grid">${trackCards}</div>
      </div>
    </section>
`
    : '';

  const benefits = (data.benefits || [])
    .map((item) => `<article class="card"><span class="ico" aria-hidden="true">${ICONS.check}</span><h3>${escapeHtml(item.h)}</h3><p>${escapeHtml(item.p)}</p></article>`)
    .join('');
  const benefitsSection = benefits
    ? `    <section class="section">
      <div class="wrap">
        <div class="section-head">
          <h2>${escapeHtml(content.benefitsTitle || '')}</h2>
        </div>
        <div class="feature-grid guide-facts-grid">${benefits}</div>
      </div>
    </section>
`
    : '';

  const checklist = (data.eligibility || [])
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join('');
  const process = (data.process || [])
    .map(
      (item, index) =>
        `<li class="step"><span class="step-num" aria-hidden="true">${index + 1}</span><div><h3>${escapeHtml(item.h)}</h3><p>${escapeHtml(item.p)}</p></div></li>`,
    )
    .join('');
  const twoColumn =
    checklist || process
      ? `    <section class="section section--tight guide-section">
      <div class="wrap partner-split">
        ${checklist
          ? `<div class="guide-panel">
          <h2>${escapeHtml(content.eligibilityTitle || '')}</h2>
          <ul class="check-list guide-checklist">${checklist}</ul>
        </div>`
          : ''}
        ${process
          ? `<div class="partner-process">
          <h2>${escapeHtml(content.stepsTitle || '')}</h2>
          <ol class="steps guide-steps">${process}</ol>
        </div>`
          : ''}
      </div>
    </section>
`
      : '';

  const applySection = isHub
    ? `    <section class="section" id="tracks-apply">
      <div class="wrap">
        <div class="section-head">
          <h2>${escapeHtml(content.applyTitle || f.formTitle)}</h2>
          <p>${escapeHtml(f.formIntro)}</p>
        </div>
        <p class="cluster-links">${(data.categories || [])
          .map((item) => `<a class="pill-link" href="${escapeHtml(item.href)}">${escapeHtml(item.title)}</a>`)
          .join('')}</p>
      </div>
    </section>
`
    : `    <section class="section" id="apply">
      <div class="wrap">
        <div class="section-head">
          <h2>${escapeHtml(f.formTitle)}</h2>
          <p>${escapeHtml(f.formIntro)}</p>
        </div>
        ${partnerFormHtml(page)}
      </div>
    </section>
`;

  const sectionsHtml = (data.sections || [])
    .map((section) => `<article class="prose-block"><h2>${escapeHtml(section.h)}</h2><p>${escapeHtml(section.p)}</p></article>`)
    .join('');
  const sectionsSection = sectionsHtml
    ? `    <section class="section">
      <div class="wrap prose">${sectionsHtml}</div>
    </section>
`
    : '';

  const faqSection = (data.faqs || []).length
    ? `${faqBlock(lang, data.faqs, content.faqTitle || f.formTitle)}\n`
    : '';

  // Closed cluster: hub <-> categories, plus the legacy agency application page
  // so the older URLs keep passing authority to the new family.
  const relatedLinks = [];
  if (!isHub) relatedLinks.push({ href: data.hubPath, label: navLabel });
  for (const item of data.categories || []) {
    if (isHub || item.key === page.category) continue;
    relatedLinks.push({ href: item.href, label: item.title });
  }
  relatedLinks.push({ href: applyPathFor(code, 'agency'), label: AGENCY_APPLY_LABELS[code] || AGENCY_APPLY_LABELS.en });
  const linksSection = `    <section class="section section--tight">
      <div class="wrap">
        <h2>${escapeHtml(lang.labels.related)}</h2>
        <p class="cluster-links">${relatedLinks
          .map((item) => `<a class="pill-link" href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a>`)
          .join('')}</p>
      </div>
    </section>
`;

  const heroCtas = isHub
    ? `
        <p class="partner-cta-row">
          <a class="btn btn--primary" href="${escapeHtml(partnerPathFor(code, 'agency'))}">${escapeHtml(f.applyCta)}</a>
          <a class="btn btn--ghost" href="#tracks">${escapeHtml(f.hubCta)}</a>
        </p>`
    : `
        <p class="partner-cta-row">
          <a class="btn btn--primary" href="#apply">${escapeHtml(f.applyCta)}</a>
          <a class="btn btn--ghost" href="${escapeHtml(data.hubPath)}">${escapeHtml(navLabel)}</a>
        </p>`;

  return `    <section class="page-hero partner-hero">
      <div class="wrap">
        ${crumbs(page)}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(isHub ? navLabel : partnerCategoryLabel(code, page.category))}</p>
        <h1>${escapeHtml(page.h1)}</h1>
        <p class="page-lead">${escapeHtml(page.intro)}</p>${chips ? `\n        <p class="hero-note guide-facts">${chips}</p>` : ''}${heroCtas}
      </div>
    </section>
${tracksSection}${benefitsSection}${twoColumn}${applySection}${sectionsSection}${faqSection}${linksSection}`;
}

// ---------------------------------------------------------------------------
// Web Duyurular / Haberler
// ---------------------------------------------------------------------------

const GEO_ANNOUNCEMENT_TYPES = new Set(['country', 'city', 'countryTopic']);

function safeHttpUrl(value) {
  const url = String(value || '').trim();
  if (/^https?:\/\//i.test(url)) return url;
  if (/^\/(?!\/)/.test(url)) return url;
  return '';
}

function safeEmbedUrl(value) {
  const url = String(value || '').trim();
  if (!/^https:\/\//i.test(url)) return '';
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return '';
  }
  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0] || '';
    return /^[A-Za-z0-9_-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : '';
  }
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const match = parsed.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{6,20})/);
    const id = parsed.searchParams.get('v') || (match ? match[1] : '');
    return /^[A-Za-z0-9_-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : '';
  }
  if (host === 'vimeo.com') {
    const match = parsed.pathname.match(/\/(\d{6,12})/);
    return match ? `https://player.vimeo.com/video/${match[1]}` : '';
  }
  if (host === 'player.vimeo.com') return url;
  return '';
}

function paragraphHtml(text) {
  const escaped = escapeHtml(String(text || '').trim());
  if (!escaped) return '';
  return escaped
    .split(/\n{2,}/)
    .map((chunk) => `<p>${chunk.replace(/\n/g, '<br>')}</p>`)
    .join('');
}

function renderAnnouncementBlocks(blocks) {
  if (!Array.isArray(blocks)) return '';
  return blocks
    .map((block) => {
      if (!block || typeof block !== 'object') return '';
      switch (block.type) {
        case 'heading': {
          const tag = Number(block.level) === 3 ? 'h3' : 'h2';
          const text = escapeHtml(String(block.text || '').trim());
          return text ? `<${tag}>${text}</${tag}>` : '';
        }
        case 'image': {
          const src = safeHttpUrl(block.url);
          if (!src) return '';
          const alt = escapeHtml(String(block.alt || '').trim());
          const caption = String(block.caption || '').trim();
          const width = Number(block.width) > 0 ? ` width="${Math.round(Number(block.width))}"` : '';
          const height = Number(block.height) > 0 ? ` height="${Math.round(Number(block.height))}"` : '';
          return `<figure class="announcement-figure"><img src="${escapeHtml(src)}" alt="${alt}"${width}${height} loading="lazy" decoding="async">${caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : ''}</figure>`;
        }
        case 'video': {
          const caption = String(block.caption || '').trim();
          const autoplay = block.autoplay === true;
          const rawUrl = String(block.url || '').trim();
          const embed = safeEmbedUrl(rawUrl);
          let media = '';
          if (embed) {
            let src = embed;
            if (autoplay) {
              if (embed.startsWith('https://www.youtube-nocookie.com/embed/')) {
                const videoId = embed.slice('https://www.youtube-nocookie.com/embed/'.length).split(/[?/]/)[0];
                src = `${embed}?autoplay=1&mute=1&playsinline=1&loop=1&playlist=${encodeURIComponent(videoId)}&rel=0`;
              } else {
                src = `${embed}${embed.includes('?') ? '&' : '?'}autoplay=1&mute=1`;
              }
            }
            const vertical = /\/shorts\//i.test(rawUrl) || block.vertical === true;
            const lazy = autoplay ? '' : ' loading="lazy"';
            media = `<div class="announcement-video-wrap${vertical ? ' announcement-video-wrap--short' : ''}"><iframe src="${escapeHtml(src)}" title="${escapeHtml(String(block.title || caption || 'Video'))}"${lazy} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
          } else if (/^https:\/\//i.test(rawUrl)) {
            const poster = /^https:\/\//i.test(String(block.poster || '').trim())
              ? ` poster="${escapeHtml(String(block.poster).trim())}"`
              : '';
            const autoAttrs = autoplay ? ' autoplay muted loop' : '';
            const preload = autoplay ? 'auto' : 'metadata';
            media = `<video class="announcement-video" controls${autoAttrs} preload="${preload}" playsinline${poster}><source src="${escapeHtml(rawUrl)}"></video>`;
          }
          if (!media) return '';
          return `<figure class="announcement-figure announcement-figure--video">${media}${caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : ''}</figure>`;
        }
        case 'list': {
          const items = Array.isArray(block.items) ? block.items.filter((entry) => String(entry || '').trim()) : [];
          if (!items.length) return '';
          const tag = block.ordered ? 'ol' : 'ul';
          return `<${tag}>${items.map((entry) => `<li>${escapeHtml(String(entry).trim())}</li>`).join('')}</${tag}>`;
        }
        case 'quote': {
          const text = String(block.text || '').trim();
          if (!text) return '';
          const cite = String(block.cite || '').trim();
          return `<blockquote><p>${escapeHtml(text)}</p>${cite ? `<footer>— ${escapeHtml(cite)}</footer>` : ''}</blockquote>`;
        }
        case 'cta': {
          const title = escapeHtml(String(block.title || '').trim());
          const text = escapeHtml(String(block.text || '').trim());
          const href = safeHttpUrl(block.button_url);
          const label = escapeHtml(String(block.button_label || '').trim());
          if (!title && !text && !href) return '';
          return `<div class="announcement-cta">${title ? `<h3>${title}</h3>` : ''}${text ? `<p>${text}</p>` : ''}${href && label ? `<a class="btn btn--primary" href="${escapeHtml(href)}">${label}</a>` : ''}</div>`;
        }
        case 'divider':
          return '<hr class="announcement-divider">';
        case 'paragraph':
        default:
          return paragraphHtml(block.text);
      }
    })
    .filter(Boolean)
    .join('\n          ');
}

function announcementDateLabel(page, value) {
  const day = announcementDay(value);
  return day ? formatDate(page, day) : '';
}

function announcementsGeoSection(page) {
  if (!GEO_ANNOUNCEMENT_TYPES.has(page.type)) return '';
  const lang = page.lang;
  const ui = announcementUi(lang.code);
  const items = getAnnouncements(lang.code).slice(0, 4);
  if (!items.length) return '';
  const links = items
    .map((item) => {
      const meta = [announcementDateLabel(page, item.published_at), ui.categories[item.category] || ui.label]
        .filter(Boolean)
        .join(' · ');
      return `<a class="announcement-mini" href="${escapeHtml(announcementPath(lang, item.slug))}">
          <span class="blog-meta">${escapeHtml(meta)}</span>
          <strong>${escapeHtml(item.title)}</strong>
          ${item.excerpt ? `<span class="announcement-mini-text">${escapeHtml(trim(item.excerpt, 150))}</span>` : ''}
        </a>`;
    })
    .join('');
  return `<section class="section section--tight announcements-geo">
      <div class="wrap">
        <div class="section-head">
          <p class="kicker">${escapeHtml(ui.label)}</p>
          <h2>${escapeHtml(ui.geoTitle)}</h2>
          <p>${escapeHtml(ui.geoIntro)}</p>
        </div>
        <div class="announcement-mini-grid">${links}</div>
        <p><a class="back-link" href="${escapeHtml(announcementIndexPath(lang))}">${escapeHtml(ui.all)} →</a></p>
      </div>
    </section>`;
}

function renderAnnouncementIndex(page) {
  const lang = page.lang;
  const ui = announcementUi(lang.code);
  const items = getAnnouncements(lang.code);
  const cards = items
    .map((item) => {
      const cat = ui.categories[item.category] || ui.label;
      const meta = [
        announcementDateLabel(page, item.published_at),
        cat,
        `${readingMinutes(item.blocks)} ${ui.minRead}`,
      ]
        .filter(Boolean)
        .join(' · ');
      const cover = safeHttpUrl(item.cover_image_url);
      return `<a class="announcement-card" href="${escapeHtml(announcementPath(lang, item.slug))}">
          ${cover ? `<img class="announcement-card-img" src="${escapeHtml(cover)}" alt="${escapeHtml(item.cover_image_alt || item.title)}" width="640" height="360" loading="lazy" decoding="async">` : ''}
          <div class="announcement-card-body">
            <span class="blog-meta">${escapeHtml(meta)}</span>
            <h2>${escapeHtml(item.title)}</h2>
            ${item.excerpt ? `<p>${escapeHtml(item.excerpt)}</p>` : ''}
            <span class="link-card-arrow" aria-hidden="true">${ICONS.arrow}</span>
          </div>
        </a>`;
    })
    .join('');
  const related = [
    { href: homePath(lang), title: lang.labels.home, body: lang.home.sub },
    { href: `/${lang.code}/${lang.slugs.features}/`, title: lang.labels.features, body: lang.featuresPage.intro },
    BLOG_INDEXES[lang.code]
      ? { href: `/${lang.code}/${lang.slugs.blog}/`, title: lang.labels.blog, body: lang.labels.guidesIntro }
      : null,
    { href: `/${lang.code}/${lang.slugs.download}/`, title: lang.labels.downloadNow, body: lang.downloadPage.intro },
  ];
  return `    <section class="page-hero">
      <div class="wrap">
        ${crumbs(page)}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(ui.label)}</p>
        <h1>${escapeHtml(ui.h1)}</h1>
        <p class="page-lead">${escapeHtml(ui.intro)}</p>
        ${storeButtons(lang)}
      </div>
    </section>
    <section class="section">
      <div class="wrap">
        ${
          items.length
            ? `<div class="announcement-grid">${cards}</div>`
            : `<div class="announcement-empty"><h2>${escapeHtml(ui.emptyTitle)}</h2><p>${escapeHtml(ui.emptyBody)}</p></div>`
        }
      </div>
    </section>
    ${relatedSection(page, related)}
    ${cta(page)}`;
}

function renderAnnouncement(page) {
  const lang = page.lang;
  const ui = announcementUi(lang.code);
  const item = page.data;
  const cat = page.categoryLabel || ui.categories[item.category] || ui.label;
  const minutes = readingMinutes(item.blocks);
  const cover = safeHttpUrl(item.cover_image_url);
  const body = renderAnnouncementBlocks(item.blocks);
  const others = getAnnouncements(lang.code)
    .filter((entry) => entry.slug !== item.slug)
    .slice(0, 3)
    .map((entry) => ({
      href: announcementPath(lang, entry.slug),
      title: entry.title,
      body: entry.excerpt || trim(entry.title, 120),
    }));
  const related = [
    { href: announcementIndexPath(lang), title: ui.all, body: ui.intro },
    ...others,
    { href: homePath(lang), title: lang.labels.home, body: lang.home.sub },
  ];
  return `    <section class="page-hero page-hero--article">
      <div class="wrap article-head">
        ${crumbs(page)}
        <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${escapeHtml(cat)}</p>
        <h1>${escapeHtml(item.title)}</h1>
        ${item.excerpt ? `<p class="page-lead">${escapeHtml(item.excerpt)}</p>` : ''}
        <p class="post-meta"><span>${escapeHtml(ui.published)}: ${escapeHtml(announcementDateLabel(page, item.published_at))}</span><span>${escapeHtml(ui.updated)}: ${escapeHtml(announcementDateLabel(page, item.updated_at || item.published_at))}</span><span>${minutes} ${escapeHtml(ui.minRead)}</span></p>
      </div>
    </section>
    <section class="section">
      <div class="wrap article-body">
        <article class="prose announcement-prose">
          ${cover ? `<figure class="article-figure announcement-cover"><img src="${escapeHtml(cover)}" alt="${escapeHtml(item.cover_image_alt || item.title)}" fetchpriority="high" decoding="async"></figure>` : ''}
          ${body}
          <p class="announcement-back"><a class="back-link" href="${escapeHtml(announcementIndexPath(lang))}">← ${escapeHtml(ui.back)}</a></p>
        </article>
        <aside class="article-aside">
          <h2>${escapeHtml(lang.labels.downloadNow)}</h2>
          <p>${escapeHtml(lang.cta.body)}</p>
          ${storeButtons(lang)}
        </aside>
      </div>
    </section>
    ${relatedSection(page, related)}
    ${cta(page)}`;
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
    case 'countryTopic': content = renderCountryTopic(page); break;
    case 'agencyLocal': content = renderLanding(page); break;
    case 'blog': content = renderBlogIndex(page); break;
    case 'post': content = renderPost(page); break;
    case 'announcements': content = renderAnnouncementIndex(page); break;
    case 'announcement': content = renderAnnouncement(page); break;
    case 'worldHub': content = renderWorldHub(page); break;
    case 'apply': content = renderApply(page); break;
    case 'partner': content = renderPartner(page); break;
    case 'policy': content = renderPolicy(page); break;
    case 'identity': content = renderIdentity(page); break;
    case 'about': content = renderAbout(page); break;
    default: content = '';
  }
  if (content && GEO_ANNOUNCEMENT_TYPES.has(page.type)) {
    content += `\n    ${announcementsGeoSection(page)}`;
  }
  return content ? `${content}\n    ${appShowcase(page)}` : content;
}

function appCard(lang) {
  const copy = worldTimeCopy(lang.code).card;
  const links = storeLinks(ctaContext);
  return `<aside class="app-card" id="app-card" data-app-card hidden aria-label="${escapeHtml(copy.title)}">
    <button class="app-card-close" type="button" data-app-card-close aria-label="${escapeHtml(copy.close)}">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
    </button>
    <div class="app-card-head">
      <img src="/assets/sigo-logo-round.png" alt="" width="44" height="44">
      <div>
        <strong>${escapeHtml(copy.title)}</strong>
        <p>${escapeHtml(copy.body)}</p>
      </div>
    </div>
    <div class="store-row app-card-stores" data-cta-slot="card" data-utm-content="${escapeHtml(links.content)}">
      <a class="store-btn" href="${escapeHtml(links.play)}" target="_blank" rel="noopener" data-track-store="google_play" data-platform="android" data-cta-slot="card">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><path d="M4.2 2.6 14 12l-9.8 9.4c-.5-.3-.8-.9-.8-1.6V4.2c0-.7.3-1.3.8-1.6Z" fill="#41cdf4"/><path d="M14 12 4.2 2.6c.3-.2.7-.3 1.1-.2l11 6.3L14 12Z" fill="#46e6a5"/><path d="M14 12l2.3 3.3-11 6.3c-.4.2-.8.1-1.1-.2L14 12Z" fill="#ff3d9a"/><path d="m16.3 8.7 3.5 2c1 .6 1 1.9 0 2.5l-3.5 2.1L14 12l2.3-3.3Z" fill="#ffd400"/></svg>
        <span><small>Get it on</small><strong>Google Play</strong></span>
      </a>
      <a class="store-btn" href="${escapeHtml(links.appStore)}" target="_blank" rel="noopener" data-track-store="app_store" data-platform="ios" data-cta-slot="card">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M16.6 12.9c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.1-2.8.9-3.5.9-.7 0-1.8-.9-3-.8-1.5 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.3 3 2.3 1.2 0 1.6-.8 3.1-.8 1.4 0 1.8.8 3.1.8 1.3 0 2.1-1.1 2.9-2.2.9-1.3 1.3-2.6 1.3-2.7-.1 0-2.9-1.1-2.9-3.8ZM14.3 5.9c.6-.8 1.1-1.9 1-3-.9 0-2 .6-2.7 1.4-.6.7-1.1 1.8-1 2.9 1 .1 2.1-.5 2.7-1.3Z"/></svg>
        <span><small>Download on the</small><strong>App Store</strong></span>
      </a>
    </div>
    <p class="store-status">${escapeHtml(storeStatus(lang))}</p>
  </aside>`;
}

/**
 * Pilot sayfalardaki telefon dostu indirme çubuğu. Sunucuda `hidden` basılır;
 * görünürlüğe yalnızca karar verilir (seo.js) — içeriksiz JS istemcilerinde
 * sayfa, aşağıdaki normal store düğmeleriyle zaten çalışır.
 */
function ctaDock(page) {
  const lang = page.lang;
  const copy = dockCopy(lang.code);
  const close = worldTimeCopy(lang.code).card.close;
  const links = storeLinks(ctaContext);
  return `<aside class="cta-dock" id="cta-dock" data-cta-dock hidden data-utm-content="${escapeHtml(links.content)}" aria-label="${escapeHtml(copy.title)}">
    <div class="cta-dock-in">
      <img class="cta-dock-logo" src="/assets/sigo-logo-round.png" alt="" width="34" height="34">
      <div class="cta-dock-copy">
        <strong>${escapeHtml(copy.title)}</strong>
        <span>${escapeHtml(copy.sub)}</span>
      </div>
      <div class="cta-dock-btns" data-cta-slot="dock">
        <a class="cta-dock-btn cta-dock-btn--play" href="${escapeHtml(links.play)}" target="_blank" rel="noopener" data-track-store="google_play" data-platform="android" data-cta-slot="dock">Google Play</a>
        <a class="cta-dock-btn cta-dock-btn--ios" href="${escapeHtml(links.appStore)}" target="_blank" rel="noopener" data-track-store="app_store" data-platform="ios" data-cta-slot="dock">App Store</a>
      </div>
      <button class="cta-dock-close" type="button" data-cta-dock-close aria-label="${escapeHtml(close)}">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
    </div>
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

const AGENCY_APPLY_LABELS = {
  en: 'Agency Application',
  tr: 'Ajans Başvuru',
  es: 'Solicitud de agencia',
  ar: 'طلب الوكالة',
  fil: 'Mag-apply bilang Ahensya',
  pt: 'Candidatura de agência',
  fr: 'Candidature agence',
  de: 'Agentur-Bewerbung',
  ru: 'Заявка агентства',
  hi: 'एजेंसी आवेदन',
  id: 'Daftar Agensi',
  th: 'สมัครเอเจนซี่',
  ja: 'エージェンシー申請',
  ko: '에이전시 신청',
  zh: '代理申请',
  ms: 'Mohon Agensi',
  fa: 'درخواست نمایندگی',
};

// Exported so the SEO suite can assert the exact anchor text of the city and
// country cross-links into the agency cluster.
export const AGENCY_LABELS = {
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

// Bare-brand hub (/{lang}/sigo/). Every page on the site passes the footer
// anchor "Sigo" to this one URL, which is what attaches the bare brand word to
// the domain instead of only the compound "sigochat" queries.
function brandHubHref(langCode) {
  const page = landingsForLanguage(langCode).find((item) => item.topic === 'sigoHub');
  return page ? `/${page.language}/${page.slug}/` : '/en/sigo/';
}

function brandHubNav(langCode) {
  return SIGO_HUB_NAV[langCode] || SIGO_HUB_NAV.en;
}

// Footer anchors repeat on all 8,000+ pages, so Google treats them as boilerplate
// and hands the hub only ~38 real inbound links. This panel puts the same link
// inside the visible body of the two templates that get crawled most: the
// language home pages and the country pages.
function brandTeaser(langCode) {
  const hub = SIGO_HUB_LANDINGS.find((item) => item.language === langCode) || SIGO_HUB_LANDINGS[0];
  const nav = brandHubNav(langCode);
  return `    <section class="section section--tight" id="what-is-sigo">
      <div class="wrap">
        <div class="guide-panel about-panel">
          <p class="kicker">${escapeHtml(nav.brand)}</p>
          <h2>${escapeHtml(hub.h1.replace(/[.。]$/, ''))}</h2>
          <p>${escapeHtml(hub.intro)}</p>
          <p class="about-links">
            <a class="btn btn--ghost" href="${brandHubHref(langCode)}">${escapeHtml(nav.what)} ${ICONS.arrow}</a>
            <a href="${aboutPathFor(langCode)}">${escapeHtml(ABOUT_TEASERS[langCode]?.cta || ABOUT_TEASERS.en.cta)}</a>
          </p>
        </div>
      </div>
    </section>
`;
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
          <a class="brand" href="${home}" aria-label="${SITE.brand} 18+ — ${escapeHtml(labels.home)}">
            <img class="brand-logo" src="/assets/sigo-logo-round.png" alt="${SITE.brand}" width="38" height="38">
            ${SITE.brand}
            <span class="badge-18">18+</span>
          </a>
          <p>${escapeHtml(labels.ageNote)} <a href="${escapeHtml(aboutPathFor(lang.code))}">LITXTECH LTD.</a></p>
          <a class="footer-announce-btn" href="${announcementIndexPath(lang)}">${escapeHtml(announcementUi(lang.code).label)}<span class="link-card-arrow" aria-hidden="true">${ICONS.arrow}</span></a>
        </div>
        <div class="footer-col">
          <h3>${escapeHtml(labels.product)}</h3>
          <ul>
            <li><a href="${brandHubHref(lang.code)}">${escapeHtml(brandHubNav(lang.code).brand)}</a></li>
            <li><a href="${brandHubHref(lang.code)}">${escapeHtml(brandHubNav(lang.code).what)}</a></li>
            <li><a href="/${lang.code}/${lang.slugs.features}/">${escapeHtml(labels.features)}</a></li>
            <li><a href="${videoHref(lang)}">${escapeHtml(VIDEO_LABELS[lang.code] || VIDEO_LABELS.en)}</a></li>
            <li><a href="${earnHref(lang)}">${escapeHtml(EARN_LABELS[lang.code] || EARN_LABELS.en)}</a></li>
            <li><a href="${inviteHref(lang)}">${escapeHtml(INVITE_LABELS[lang.code] || INVITE_LABELS.en)}</a></li>
            <li><a href="/${lang.code}/${lang.slugs.faq}/">${escapeHtml(labels.faq)}</a></li>
            <li><a href="/${lang.code}/${lang.slugs.download}/">${escapeHtml(labels.downloadNow)}</a></li>
            ${BLOG_INDEXES[lang.code] ? `<li><a href="/${lang.code}/${lang.slugs.blog}/">${escapeHtml(labels.blog)}</a></li>` : ''}
            <li><a href="${announcementIndexPath(lang)}">${escapeHtml(announcementUi(lang.code).label)}</a></li>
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
            <li><a href="${escapeHtml(aboutPathFor(lang.code))}">${escapeHtml(ABOUT_LABELS[lang.code] || ABOUT_LABELS.en)}</a></li>
            <li><a href="${escapeHtml(partnerPathFor(lang.code, 'hub'))}">${escapeHtml(PARTNER_NAV_LABELS[lang.code] || PARTNER_NAV_LABELS.en)}</a></li>
            <li><a href="/contact">${escapeHtml(labels.contact)}</a></li>
            <li><a href="mailto:${SITE.email}">${SITE.email}</a></li>
            <li><a href="https://www.litxtech.com" target="_blank" rel="noopener">LITXTECH LTD</a></li>
            <li><a href="${escapeHtml(applyPathFor(lang.code, 'agency'))}">${escapeHtml(AGENCY_APPLY_LABELS[lang.code] || AGENCY_APPLY_LABELS.en)}</a></li>
          </ul>
          <div class="footer-social footer-social--company">
            <a href="https://www.instagram.com/sigochatapp/" target="_blank" rel="noopener" aria-label="Instagram">
              <span class="footer-social-icon" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><rect x="3.5" y="3.5" width="17" height="17" rx="4.6" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3.9" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="17.1" cy="6.9" r="1.2" fill="currentColor"/></svg></span>
              Instagram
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
          Company No.&nbsp;<a href="https://find-and-update.company-information.service.gov.uk/company/${COMPANY.number}" target="_blank" rel="noopener">${COMPANY.number}</a>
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
  if (page.type === 'announcement') {
    items.push({ name: announcementUi(lang.code).label, path: announcementIndexPath(lang) });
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
  if (page.type === 'agencyLocal') {
    items.push({ name: page.data.hubLabel, path: page.data.hubPath });
  }
  if (page.type === 'partner' && page.category !== 'hub') {
    items.push({
      name: PARTNER_NAV_LABELS[lang.code] || PARTNER_NAV_LABELS.en,
      path: partnerPathFor(lang.code, 'hub'),
    });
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
    page.type === 'announcement' ? trim(page.data.title, 70) :
    page.type === 'announcements' ? trim(announcementUi(lang.code).label, 70) :
    page.type === 'worldHub' ? trim(page.h1, 70) :
    page.type === 'worldCountry' ? page.data.name :
    page.type === 'identity' ? identityBreadcrumbName(page) :
    page.type === 'policy' ? trim(page.h1, 70) :
    page.type === 'apply' ? trim(page.h1, 64) :
    page.type === 'agencyLocal' ? trim(page.data.name, 64) :
    page.type === 'partner'
      ? trim(page.category === 'hub' ? page.h1 : partnerCategoryLabel(lang.code, page.category), 64) :
    page.type === 'about' ? trim(page.h1, 64) :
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
    page.type === 'agencyLocal' ? page.data.faqs :
    page.type === 'worldHub' ? worldFaqs(page.data.copy.hub.faqs, {}) :
    page.type === 'worldCountry' ? worldFaqs(page.data.copy.country.faqs, page.data.vars) :
    page.type === 'policy' ? page.data.copy.faqs :
    page.type === 'apply' ? page.data.faqs :
    page.type === 'partner' ? page.data.faqs :
    page.type === 'identity' ? page.data.faqs :
    page.type === 'about' ? page.data.copy.faqs :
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
  const regionalImage = page.type === 'country' ? countryPageImage(page.data) : null;
  const announcementCover =
    page.type === 'announcement' && page.data.cover_image_url
      ? {
          '@type': 'ImageObject',
          url: page.data.cover_image_url,
          name: page.data.title,
          caption: page.data.cover_image_alt || page.data.title,
          description: page.data.cover_image_alt || page.data.title,
        }
      : null;
  const primaryImage = announcementCover || (regionalImage
    ? {
        '@type': 'ImageObject',
        url: absolute(regionalImage.src),
        width: regionalImage.width,
        height: regionalImage.height,
        name: regionalImage.title,
        caption: regionalImage.caption,
        description: regionalImage.alt,
        encodingFormat: 'image/webp',
      }
    : buildImageObject(APP_IMAGES[0]));
  const companiesHouse = `https://find-and-update.company-information.service.gov.uk/company/${COMPANY.number}`;
  const graph = [
    {
      '@type': 'Organization',
      '@id': orgId,
      name: SITE.brand,
      alternateName: BRAND_NAMES,
      description:
        'Sigo is an 18+ private chat and optional video-call app for meeting adults nearby or abroad. Built, published and operated by LITXTECH LTD; available on iOS, Android and the web at sigochat.com.',
      disambiguatingDescription:
        'Sigo (sigochat.com) is published by LITXTECH LTD, a private limited company registered in England and Wales. It is not affiliated with, and should not be confused with, unrelated voice-chat or party apps that have similar-sounding names.',
      legalName: SITE.legalName,
      brand: [{ '@type': 'Brand', name: 'Sigo' }, { '@type': 'Brand', name: 'Sigo Chat' }],
      foundingDate: COMPANY.incorporated,
      knowsAbout: [
        'video chat',
        'private messaging',
        'social discovery',
        'real-time translation',
        'online safety',
      ],
      url: `${SITE.origin}/`,
      logo: { '@type': 'ImageObject', url: SITE.logo, width: 512, height: 512 },
      image: imageUrlsForPage().map((image) => image.url),
      email: SITE.email,
      sameAs: [
        'https://www.litxtech.com/',
        companiesHouse,
        'https://www.instagram.com/sigochatapp/',
        SITE.appStore,
        SITE.playStore,
      ],
      address: {
        '@type': 'PostalAddress',
        streetAddress: COMPANY.postal[0],
        addressLocality: 'London',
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
      // The company page is the human-readable source for these facts, and the
      // bare-brand hub is the page that defines the product entity, so the
      // entity node points at both instead of leaving the profile implicit.
      subjectOf: [
        { '@id': `${SITE.origin}/en/about/#webpage` },
        { '@id': `${SITE.origin}/en/sigo/#webpage` },
      ],
    },
    {
      '@type': 'WebSite',
      '@id': websiteId,
      url: `${SITE.origin}/`,
      name: SITE.brand,
      alternateName: ['Sigo', 'sigochat'],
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
      primaryImageOfPage: primaryImage,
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

  // The company page is the AboutPage of the organisation itself.
  if (page.type === 'about') {
    graph[2]['@type'] = ['WebPage', 'AboutPage'];
    graph[2].mainEntity = { '@id': orgId };
    graph[2].about = { '@id': orgId };
  }

  // The partner hub lists the four tracks, so it models as a CollectionPage.
  if (page.type === 'partner' && page.category === 'hub') {
    graph[2]['@type'] = ['WebPage', 'CollectionPage'];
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

  // Every location page says which real administrative area it is about, and the
  // agency hub lists its province/country children so the cluster is explicit in
  // the entity graph instead of being readable only from the visible links.
  if (page.type === 'agencyLocal' && page.data.placeLd) {
    graph[2].contentLocation = page.data.placeLd;
    graph[2].about = page.data.placeLd;
  }
  if (page.type === 'landing' && page.data.topic === 'agency') {
    const gridItems = (agencyHubGrid(lang.code) || []).flatMap((group) => group.items);
    if (gridItems.length) {
      graph.push({
        '@type': 'ItemList',
        '@id': `${page.canonical}#locations`,
        name: page.h1,
        inLanguage: page.hreflang || lang.hreflang,
        itemListElement: gridItems.map((item, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: item.label,
          url: absolute(item.href),
        })),
      });
    }
  }

  const faq = faqLd(page);
  if (faq) graph.push(faq);

  if (
    ['landing', 'apply', 'agencyLocal'].includes(page.type) &&
    Array.isArray(page.data?.steps) &&
    page.data.steps.length
  ) {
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
      author: { '@type': 'Organization', name: SITE.brand, url: `${SITE.origin}/` },
      publisher: { '@id': orgId },
      image: imageUrlsForPage().map((image) => image.url),
      mainEntityOfPage: { '@id': webPageId },
      articleSection: 'Guides',
      isPartOf: { '@id': websiteId },
    });
  }

  if (page.type === 'announcement') {
    const ui = announcementUi(lang.code);
    graph.push({
      '@type': 'NewsArticle',
      '@id': `${page.canonical}#article`,
      headline: trim(page.data.title, 110),
      description: page.description,
      datePublished: `${page.published}T00:00:00Z`,
      dateModified: `${page.updated || page.published}T00:00:00Z`,
      inLanguage: lang.hreflang,
      author: { '@type': 'Organization', name: SITE.brand, url: `${SITE.origin}/` },
      publisher: { '@id': orgId },
      image: page.data.cover_image_url ? [page.data.cover_image_url] : imageUrlsForPage().map((image) => image.url),
      mainEntityOfPage: { '@id': webPageId },
      articleSection: page.categoryLabel || ui.label,
      isPartOf: { '@id': websiteId },
    });
  }

  if (page.type === 'announcements') {
    const list = getAnnouncements(lang.code);
    if (list.length) {
      graph.push({
        '@type': 'ItemList',
        '@id': `${page.canonical}#list`,
        itemListElement: list.slice(0, 20).map((entry, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          url: absolute(announcementPath(lang, entry.slug)),
          name: entry.title,
        })),
      });
    }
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
  ctaContext = { medium: 'seo', campaign: 'store_cta', content: '404' };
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
