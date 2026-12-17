// Editorial guides. Written per language, not machine-translated into
// locales that have no editor. Each post is a static, indexable article.
import { ENTRIES as EN_ENTRIES } from './blog-en.mjs';
import { ENTRIES as TR_ENTRIES } from './blog-tr.mjs';
import { ENTRIES as ES_ENTRIES } from './blog-es.mjs';
import { ENTRIES as AR_ENTRIES } from './blog-ar.mjs';
import { ENTRIES as FIL_ENTRIES } from './blog-fil.mjs';
import { ENTRIES as PT_ENTRIES } from './blog-pt.mjs';
import { ENTRIES as HI_ENTRIES } from './blog-hi.mjs';
import { countryPosts } from './blog-countries.mjs';
import { BRAND_POSTS } from './blog-brand.mjs';
import { EXTRA_BLOG_INDEXES, EXTRA_POSTS } from './blog-i18n.mjs';
import { WORLD_GUIDE_POSTS } from './blog-world.mjs';
import { VIDEO_GUIDE_POSTS } from './blog-video-guides.mjs';
import { AGENCY_GUIDE_POSTS } from './blog-agency-guides.mjs';
import { COIN_GUIDE_POSTS } from './blog-coin-guides.mjs';
import { BRAND_EXTRA_POSTS } from './blog-brand-extra.mjs';
import { COMPARISON_POSTS } from './blog-comparison.mjs';
import { WORLD_EXTRA_POSTS } from './blog-world-extra.mjs';
import { WORLD_GUIDES_FR } from './blog-world-guides-fr.mjs';
import { WORLD_GUIDES_DE } from './blog-world-guides-de.mjs';
import { WORLD_GUIDES_RU } from './blog-world-guides-ru.mjs';
import { WORLD_GUIDES_ID } from './blog-world-guides-id.mjs';
import { WORLD_GUIDES_TH } from './blog-world-guides-th.mjs';
import { WORLD_GUIDES_JA } from './blog-world-guides-ja.mjs';
import { WORLD_GUIDES_KO } from './blog-world-guides-ko.mjs';
import { WORLD_GUIDES_ZH } from './blog-world-guides-zh.mjs';
import { WORLD_GUIDES_MS } from './blog-world-guides-ms.mjs';
import { WORLD_GUIDES_FA } from './blog-world-guides-fa.mjs';
import { WOMEN_TRANSLATE_POSTS } from './blog-women-translate.mjs';

const BASE_BLOG_INDEXES = {
  en: {
    title: 'Sigo guides — Better conversations, safer connections',
    description:
      'Practical guides on first messages, staying safe online and knowing when to move from chat to a video call. Written for Sigo adults 18+.',
    h1: 'Guides for better conversations.',
    intro:
      'Short, practical reads on meeting people online without losing your time or your boundaries. No growth hacks and no scripts to copy — just advice you can actually use.',
  },
  es: {
    title: 'Guías de Sigo — Mejores conversaciones, conexiones más seguras',
    description:
      'Guías prácticas sobre primeros mensajes, seguridad online y cuándo pasar del chat a una videollamada. Para adultos de 18+ en Sigo.',
    h1: 'Guías para mejores conversaciones.',
    intro:
      'Lecturas breves y prácticas para conocer gente online sin perder tu tiempo ni tus límites. Sin trucos de crecimiento ni guiones para copiar: solo consejos que puedes usar.',
  },
  tr: {
    title: 'Sigo rehberleri — Daha iyi sohbetler, daha güvenli bağlantılar',
    description:
      "İlk mesaj, çevrimiçi güvenlik ve sohbetten görüntülü aramaya ne zaman geçileceği üzerine pratik rehberler. Sigo'da 18+ yetişkinler için.",
    h1: 'Daha iyi sohbetler için rehberler.',
    intro:
      'Zamanını ve sınırlarını kaybetmeden çevrimiçi tanışmak üzerine kısa ve pratik yazılar. Büyüme taktikleri veya kopyalanacak senaryolar yok; gerçekten kullanabileceğin öneriler var.',
  },
  ar: {
    title: 'أدلة Sigo — محادثات أفضل وروابط أكثر أماناً',
    description:
      'أدلة عملية حول الرسالة الأولى والسلامة على الإنترنت ومتى تنتقل من الدردشة إلى مكالمة الفيديو. مكتوبة للبالغين 18+ على Sigo.',
    h1: 'أدلة لمحادثات أفضل.',
    intro:
      'قراءات قصيرة وعملية للتعرف على الناس عبر الإنترنت دون إضاعة وقتك أو حدودك. بلا حيل نمو أو نصوص جاهزة — فقط نصائح يمكنك استخدامها.',
  },
  fil: {
    title: 'Mga gabay ng Sigo — Mas magandang usapan, mas ligtas na koneksyon',
    description:
      'Praktikal na gabay sa unang mensahe, kaligtasan online at kung kailan lilipat sa video call. Para sa mga adultong 18+ sa Sigo.',
    h1: 'Mga gabay para sa mas magandang usapan.',
    intro:
      'Maikli at praktikal na babasahin tungkol sa pakikipagkilala online nang hindi nasasayang ang oras o boundaries. Walang growth hack at script na kokopyahin — payo lang na magagamit mo.',
  },
  pt: {
    title: 'Guias do Sigo — Conversas melhores, conexões mais seguras',
    description:
      'Guias práticos sobre primeira mensagem, segurança online e quando passar do chat para a videochamada. Escritos para adultos 18+ no Sigo.',
    h1: 'Guias para conversas melhores.',
    intro:
      'Leituras curtas e práticas para conhecer pessoas online sem perder tempo nem limites. Sem truques de crescimento nem scripts prontos — só conselhos que você pode usar.',
  },
  hi: {
    title: 'Sigo गाइड — बेहतर बातचीत, सुरक्षित पहचान',
    description:
      'पहला संदेश, ऑनलाइन सुरक्षा और चैट से वीडियो कॉल कब करें पर व्यावहारिक गाइड। Sigo पर 18+ वयस्कों के लिए लिखी गई।',
    h1: 'बेहतर बातचीत के लिए गाइड।',
    intro:
      'समय और सीमाओं को खोए बिना ऑनलाइन लोगों से मिलने पर छोटी और व्यावहारिक सामग्री। कोई ग्रोथ हैक या कॉपी करने वाली स्क्रिप्ट नहीं — सिर्फ काम की सलाह।',
  },
};

export const BLOG_INDEXES = { ...BASE_BLOG_INDEXES, ...EXTRA_BLOG_INDEXES };

const BASE_POSTS = [
  // ---------------------------------------------------------------- English
  {
    key: 'en-first-message',
    language: 'en',
    slug: 'how-to-send-a-first-message',
    date: '2026-12-10',
    updated: '2026-12-13',
    title: 'How to send a first message that gets a reply',
    description:
      'A practical guide to first messages on Sigo: what to read in a profile, what to say, what to avoid, and how to accept silence without taking it personally.',
    h1: 'How to send a first message that gets a reply.',
    intro:
      'A first message is not a test you pass or fail. It is a small invitation. The best ones are short, specific to the person, and easy to answer. Here is how to write one without turning it into a project.',
    sections: [
      {
        h: 'Read the profile before you type',
        p: 'Look for one detail you can respond to honestly: a place they mentioned, a hobby, a photo with a story behind it. Reply to that detail instead of sending "hey" to twenty people. Specificity signals that you saw a person, not a slot in a grid.',
      },
      {
        h: 'Keep it short and easy to answer',
        p: 'Two or three sentences are enough. A question helps, but make it a real question rather than an interview prompt. "That looks like the coast near Cádiz — is it as windy as it looks?" gives the other person something concrete to do with their reply.',
      },
      {
        h: 'Avoid pressure and performance',
        p: 'Compliments about appearance are fine, but a message that only comments on looks is hard to answer. Avoid long paragraphs about yourself, sarcasm that can be misread, and anything that demands an immediate response. A calm hello leaves room for a calm no.',
      },
      {
        h: 'Accept silence gracefully',
        p: 'Not every message gets a reply, and that is normal. It usually reflects timing, not your worth. Do not send follow-ups to pressure someone, and do not treat a slow reply as rejection. Move on to a conversation where the interest is mutual.',
      },
    ],
    tips: [
      'Mention one specific detail from the profile.',
      'Ask a question that is easy to answer.',
      'Keep the first message under four sentences.',
      'If there is no reply, let it go.',
    ],
  },
  {
    key: 'en-safety',
    language: 'en',
    slug: 'staying-safe-when-you-meet-someone-online',
    date: '2026-12-11',
    updated: '2026-12-13',
    title: 'Staying safe when you meet someone online',
    description:
      'Practical safety habits for online dating and social discovery: protecting your location, spotting pressure, using block and report, and meeting in public for the first time.',
    h1: 'Staying safe when you meet someone online.',
    intro:
      'Safety online is not a single setting. It is a set of small habits: what you share, how fast you share it, and how quickly you act when something feels off. These habits work on Sigo and anywhere else you meet people.',
    sections: [
      {
        h: 'Share less at the start, not more',
        p: 'Your exact address, workplace, daily schedule and financial details are not small talk. Keep them out of early conversations, even if the other person shares first. On Sigo, nearby discovery already uses approximate distance, so you never need to reveal a precise location to explain where you are.',
      },
      {
        h: 'Treat pressure as information',
        p: 'Someone who pushes you to move off the app, send money, share intimate photos or answer immediately is telling you something about how they handle boundaries. You are allowed to slow down, ask questions and decline. A respectful person can wait.',
      },
      {
        h: 'Use the controls without apologizing',
        p: 'Blocking and reporting are normal tools, not dramatic gestures. If a profile feels fake, aggressive or too good to be true, report it and stop contact. On Sigo, reports go to the moderation team and blocking ends contact immediately.',
      },
      {
        h: 'Meet in public, tell someone, and keep your exit',
        p: 'If you decide to meet, choose a public place, arrange your own transport, tell a friend where you will be, and keep the option to leave. You never owe anyone a longer meeting than you are comfortable with.',
      },
    ],
    tips: [
      'Never send money or gift cards to someone you met online.',
      'Keep your address and workplace out of early chats.',
      'Video call before meeting if you want more certainty.',
      'Block and report early rather than explaining repeatedly.',
    ],
  },
  {
    key: 'en-video-ready',
    language: 'en',
    slug: 'when-to-move-from-chat-to-a-video-call',
    date: '2026-12-12',
    updated: '2026-12-13',
    title: 'When to move from chat to a video call',
    description:
      'How to decide when a conversation is ready for a video call, how to ask without pressure, and how to keep the call comfortable for both people.',
    h1: 'When to move from chat to a video call.',
    intro:
      'A video call can confirm tone, energy and honesty in a way text cannot. It can also feel like a big step. The goal is not to rush it — it is to notice when both people are actually ready and make the ask easy to decline.',
    sections: [
      {
        h: 'Look for mutual momentum',
        p: 'Good signs: replies are consistent, the conversation has moved beyond small talk, and the other person asks questions back. A single enthusiastic message is not momentum. A steady back-and-forth over a few conversations is a better signal.',
      },
      {
        h: 'Ask in a way that leaves room for no',
        p: 'Try: "Would you be comfortable with a short video call this week, or would you rather keep texting?" The second half matters. It tells the other person that "not yet" is a valid answer and will not end the conversation.',
      },
      {
        h: 'Make the first call small',
        p: 'Fifteen minutes is enough to see whether the conversation works in real time. Pick a moment when you are calm and have privacy. On Sigo, the call starts from the chat, so you do not need to exchange phone numbers to try it.',
      },
      {
        h: 'After the call, say what you actually think',
        p: 'If it went well, say so and suggest talking again. If it did not, be kind and clear rather than disappearing. "I enjoyed talking, but I don’t think we’re a match" is a complete sentence, and it respects both people’s time.',
      },
    ],
    tips: [
      'Wait for a two-way conversation, not one reply.',
      'Offer the call as an option, not a requirement.',
      'Keep the first call short and low-pressure.',
      'End the call honestly if it is not a fit.',
    ],
  },

  // ---------------------------------------------------------------- Spanish
  {
    key: 'es-first-message',
    language: 'es',
    slug: 'como-enviar-un-primer-mensaje',
    date: '2026-12-10',
    updated: '2026-12-13',
    title: 'Cómo enviar un primer mensaje que reciba respuesta',
    description:
      'Guía práctica para primeros mensajes en Sigo: qué leer en un perfil, qué decir, qué evitar y cómo aceptar el silencio sin tomarlo como algo personal.',
    h1: 'Cómo enviar un primer mensaje que reciba respuesta.',
    intro:
      'Un primer mensaje no es un examen que se aprueba o se suspende. Es una pequeña invitación. Los mejores son breves, específicos para esa persona y fáciles de responder. Aquí tienes cómo escribir uno sin convertirlo en un proyecto.',
    sections: [
      {
        h: 'Lee el perfil antes de escribir',
        p: 'Busca un detalle al que puedas responder con honestidad: un lugar que mencionó, una afición, una foto con historia. Responde a ese detalle en lugar de enviar "hola" a veinte personas. La especificidad indica que viste a una persona, no un hueco en una cuadrícula.',
      },
      {
        h: 'Breve y fácil de contestar',
        p: 'Dos o tres frases son suficientes. Una pregunta ayuda, pero que sea real y no un interrogatorio. "Eso parece la costa de Cádiz, ¿hace tanto viento como parece?" le da a la otra persona algo concreto que hacer con su respuesta.',
      },
      {
        h: 'Sin presión ni espectáculo',
        p: 'Los cumplidos sobre el aspecto están bien, pero un mensaje que solo comenta la apariencia es difícil de contestar. Evita párrafos largos sobre ti, sarcasmo que se pueda malinterpretar y cualquier exigencia de respuesta inmediata. Un saludo tranquilo deja espacio para un no tranquilo.',
      },
      {
        h: 'Acepta el silencio con elegancia',
        p: 'No todos los mensajes reciben respuesta, y es normal. Suele reflejar el momento, no tu valor. No envíes mensajes de seguimiento para presionar y no interpretes una respuesta lenta como rechazo. Pasa a una conversación donde el interés sea mutuo.',
      },
    ],
    tips: [
      'Menciona un detalle concreto del perfil.',
      'Haz una pregunta fácil de responder.',
      'Mantén el primer mensaje por debajo de cuatro frases.',
      'Si no hay respuesta, déjalo pasar.',
    ],
  },
  {
    key: 'es-safety',
    language: 'es',
    slug: 'seguridad-al-conocer-gente-online',
    date: '2026-12-11',
    updated: '2026-12-13',
    title: 'Cómo mantenerte segura al conocer a alguien online',
    description:
      'Hábitos prácticos de seguridad para citas y descubrimiento social: proteger tu ubicación, detectar presión, usar bloqueo y reporte, y quedar en público la primera vez.',
    h1: 'Cómo mantenerte segura al conocer a alguien online.',
    intro:
      'La seguridad online no es un único ajuste. Es un conjunto de hábitos pequeños: qué compartes, a qué velocidad lo compartes y con qué rapidez actúas cuando algo no encaja. Estos hábitos funcionan en Sigo y en cualquier otro lugar.',
    sections: [
      {
        h: 'Comparte menos al principio, no más',
        p: 'Tu dirección exacta, tu trabajo, tu rutina diaria y tus datos financieros no son charla trivial. Mantenlos fuera de las primeras conversaciones, aunque la otra persona comparta primero. En Sigo, el descubrimiento por cercanía ya usa distancia aproximada, así que no necesitas revelar una ubicación precisa.',
      },
      {
        h: 'La presión es información',
        p: 'Quien te empuja a salir de la app, enviar dinero, compartir fotos íntimas o responder de inmediato te está diciendo algo sobre cómo maneja los límites. Puedes bajar el ritmo, hacer preguntas y rechazar. Una persona respetuosa puede esperar.',
      },
      {
        h: 'Usa los controles sin disculparte',
        p: 'Bloquear y reportar son herramientas normales, no gestos dramáticos. Si un perfil parece falso, agresivo o demasiado bueno para ser verdad, repórtalo y corta el contacto. En Sigo, los reportes llegan al equipo de moderación y el bloqueo termina el contacto de inmediato.',
      },
      {
        h: 'Queda en público, avisa y conserva tu salida',
        p: 'Si decides quedar, elige un lugar público, organiza tu propio transporte, dile a una amistad dónde estarás y conserva la opción de irte. No le debes a nadie una cita más larga de lo que te resulta cómodo.',
      },
    ],
    tips: [
      'Nunca envíes dinero ni tarjetas regalo a alguien que conociste online.',
      'Mantén tu dirección y trabajo fuera de los primeros chats.',
      'Haz una videollamada antes de quedar si quieres más certeza.',
      'Bloquea y reporta pronto en lugar de explicar una y otra vez.',
    ],
  },
  {
    key: 'es-video-ready',
    language: 'es',
    slug: 'cuando-pasar-del-chat-a-la-videollamada',
    date: '2026-12-12',
    updated: '2026-12-13',
    title: 'Cuándo pasar del chat a la videollamada',
    description:
      'Cómo decidir si una conversación está lista para una videollamada, cómo pedirla sin presión y cómo hacer que la llamada sea cómoda para ambos.',
    h1: 'Cuándo pasar del chat a la videollamada.',
    intro:
      'Una videollamada puede confirmar tono, energía y honestidad de una forma que el texto no puede. También puede parecer un paso grande. La meta no es apresurarla: es notar cuándo ambos están listos y hacer la propuesta fácil de rechazar.',
    sections: [
      {
        h: 'Busca impulso mutuo',
        p: 'Buenas señales: respuestas constantes, una conversación que va más allá de lo trivial y preguntas de vuelta. Un solo mensaje entusiasta no es impulso. Un ida y vuelta estable durante varias conversaciones es mejor señal.',
      },
      {
        h: 'Pide la llamada dejando espacio para un no',
        p: 'Prueba: "¿Te sentirías cómoda con una videollamada corta esta semana o prefieres seguir por texto?" La segunda mitad importa. Le dice a la otra persona que "todavía no" es una respuesta válida y no terminará la conversación.',
      },
      {
        h: 'Haz que la primera llamada sea pequeña',
        p: 'Quince minutos bastan para ver si la conversación funciona en tiempo real. Elige un momento tranquilo y con privacidad. En Sigo, la llamada se inicia desde el chat, así que no necesitas intercambiar números de teléfono para probar.',
      },
      {
        h: 'Después de la llamada, di lo que piensas',
        p: 'Si fue bien, dilo y propone hablar otra vez. Si no, sé amable y clara en lugar de desaparecer. "Disfruté la charla, pero no creo que seamos compatibles" es una frase completa y respeta el tiempo de ambos.',
      },
    ],
    tips: [
      'Espera una conversación de dos direcciones, no una sola respuesta.',
      'Ofrece la llamada como opción, no como requisito.',
      'Mantén la primera llamada corta y sin presión.',
      'Termina con honestidad si no encaja.',
    ],
  },

  // ---------------------------------------------------------------- Turkish
  {
    key: 'tr-first-message',
    language: 'tr',
    slug: 'cevap-alan-ilk-mesaj-nasil-yazilir',
    date: '2026-12-10',
    updated: '2026-12-13',
    title: 'Cevap alan bir ilk mesaj nasıl yazılır',
    description:
      "Sigo'da ilk mesaj rehberi: profilde neye bakmalı, ne söylemeli, nelerden kaçınmalı ve sessizliği kişisel algılamadan nasıl karşılamalı.",
    h1: 'Cevap alan bir ilk mesaj nasıl yazılır.',
    intro:
      'İlk mesaj geçilmesi gereken bir sınav değil, küçük bir davettir. En iyileri kısa, karşındaki kişiye özel ve cevaplaması kolay olanlardır. İşte bunu büyük bir projeye dönüştürmeden yazmanın yolu.',
    sections: [
      {
        h: 'Yazmadan önce profili oku',
        p: 'Dürüstçe cevap verebileceğin tek bir ayrıntı bul: bahsettiği bir yer, bir hobi, hikâyesi olan bir fotoğraf. Yirmi kişiye "selam" atmak yerine o ayrıntıya cevap ver. Belirginlik, bir ızgaradaki boşluğu değil bir insanı gördüğünü gösterir.',
      },
      {
        h: 'Kısa tut ve cevaplaması kolay olsun',
        p: 'İki üç cümle yeterli. Soru iyi olur ama sorgu gibi değil, gerçek bir soru olsun. "Burası Cádiz kıyısına benziyor, gerçekten bu kadar rüzgârlı mı?" karşındakine cevabıyla ne yapacağına dair somut bir şey verir.',
      },
      {
        h: 'Baskıdan ve gösteriden kaçın',
        p: 'Görünüşe dair iltifatlar sorun değil, ama yalnızca dış görünüşü yorumlayan mesaja cevap vermek zordur. Kendinle ilgili uzun paragraflardan, yanlış anlaşılabilecek alaycılıktan ve anında cevap talebinden kaçın. Sakin bir merhaba, sakin bir "hayır"a da yer bırakır.',
      },
      {
        h: 'Sessizliği olgunlukla karşıla',
        p: 'Her mesaj cevap almaz, bu normaldir. Genellikle zamanlamayı yansıtır, değerini değil. Baskı kurmak için peş peşe mesaj atma ve yavaş cevabı reddedilme olarak görme. İlginin karşılıklı olduğu konuşmaya geç.',
      },
    ],
    tips: [
      'Profilden tek ve somut bir ayrıntıya değin.',
      'Cevabı kolay bir soru sor.',
      'İlk mesajı dört cümlenin altında tut.',
      'Cevap gelmezse bırak.',
    ],
  },
  {
    key: 'tr-safety',
    language: 'tr',
    slug: 'internette-tanisirken-guvenli-kalmak',
    date: '2026-12-11',
    updated: '2026-12-13',
    title: 'İnternette tanışırken güvende kalmak',
    description:
      'Çevrimiçi tanışma için pratik güvenlik alışkanlıkları: konumunu korumak, baskıyı fark etmek, engelleme ve bildirmeyi kullanmak, ilk buluşmayı halka açık yerde yapmak.',
    h1: 'İnternette tanışırken güvende kalmak.',
    intro:
      'Çevrimiçi güvenlik tek bir ayar değildir. Küçük alışkanlıklar bütünüdür: neyi paylaştığın, ne kadar hızlı paylaştığın ve bir şey ters geldiğinde ne kadar hızlı davrandığın. Bu alışkanlıklar Sigo’da ve tanıştığın her yerde işe yarar.',
    sections: [
      {
        h: 'Başlangıçta daha az paylaş, daha fazla değil',
        p: 'Tam adresin, iş yerin, günlük rutinin ve finansal bilgilerin sohbet konusu değildir. Karşı taraf önce paylaşsa bile bunları erken konuşmaların dışında tut. Sigo’da yakındaki kişiler zaten yaklaşık mesafeyle gösterilir; nerede olduğunu açıklamak için kesin konum paylaşman gerekmez.',
      },
      {
        h: 'Baskıyı bir bilgi olarak gör',
        p: 'Seni uygulamadan çıkmaya, para göndermeye, mahrem fotoğraf paylaşmaya veya hemen cevap vermeye zorlayan biri, sınırlarla nasıl başa çıktığını gösteriyordur. Yavaşlayabilir, soru sorabilir ve reddedebilirsin. Saygılı biri bekleyebilir.',
      },
      {
        h: 'Kontrolleri özür dilemeden kullan',
        p: 'Engelleme ve bildirme dramatik jestler değil, normal araçlardır. Bir profil sahte, saldırgan veya fazla iyi görünüyorsa bildir ve iletişimi kes. Sigo’da bildirimler moderasyon ekibine gider ve engelleme iletişimi anında durdurur.',
      },
      {
        h: 'Halka açık yerde buluş, birine söyle, çıkışını koru',
        p: 'Buluşmaya karar verirsen halka açık bir yer seç, ulaşımını kendin ayarla, bir arkadaşına nerede olacağını söyle ve ayrılma seçeneğini elinde tut. Kimseye rahat ettiğinden daha uzun bir buluşma borçlu değilsin.',
      },
    ],
    tips: [
      'İnternette tanıştığın birine asla para veya hediye kartı gönderme.',
      'Adresini ve iş yerini ilk sohbetlerin dışında tut.',
      'Daha fazla netlik istiyorsan buluşmadan önce görüntülü konuş.',
      'Sürekli açıklama yapmak yerine erken engelle ve bildir.',
    ],
  },
  {
    key: 'tr-video-ready',
    language: 'tr',
    slug: 'sohbetten-goruntulu-aramaya-ne-zaman-gecilir',
    date: '2026-12-12',
    updated: '2026-12-13',
    title: 'Sohbetten görüntülü aramaya ne zaman geçmeli',
    description:
      'Bir konuşmanın görüntülü aramaya hazır olup olmadığına nasıl karar verilir, baskı kurmadan nasıl teklif edilir ve aramayı iki taraf için de rahat nasıl yapılır.',
    h1: 'Sohbetten görüntülü aramaya ne zaman geçmeli.',
    intro:
      'Görüntülü arama, tonu, enerjiyi ve dürüstlüğü metnin yapamadığı şekilde doğrulayabilir. Aynı zamanda büyük bir adım gibi de gelebilir. Amaç acele etmek değil, iki tarafın gerçekten hazır olduğu anı fark etmek ve teklifi reddetmesi kolay hale getirmek.',
    sections: [
      {
        h: 'Karşılıklı ivmeye bak',
        p: 'İyi işaretler: tutarlı cevaplar, küçük sohbetin ötesine geçen bir konuşma ve karşı tarafın da soru sorması. Tek bir coşkulu mesaj ivme değildir. Birkaç konuşma boyunca süren istikrarlı bir gidiş-dönüş daha iyi bir işarettir.',
      },
      {
        h: 'Hayır’a yer bırakarak sor',
        p: 'Şöyle dene: "Bu hafta kısa bir görüntülü konuşma senin için uygun olur mu, yoksa yazışmaya devam mı etmek istersin?" İkinci kısım önemli. Karşındakine "henüz değil"in geçerli bir cevap olduğunu ve konuşmayı bitirmeyeceğini söyler.',
      },
      {
        h: 'İlk aramayı küçük tut',
        p: 'On beş dakika, konuşmanın gerçek zamanlı işleyip işlemediğini görmek için yeterli. Sakin ve yalnız olduğun bir an seç. Sigo’da arama sohbetten başlar; denemek için telefon numarası paylaşman gerekmez.',
      },
      {
        h: 'Aramadan sonra gerçekten ne düşündüğünü söyle',
        p: 'İyi geçtiyse söyle ve tekrar konuşmayı öner. Geçmediyse kaybolmak yerine nazik ve net ol. "Konuşmaktan keyif aldım ama uygun olduğumuzu düşünmüyorum" tam bir cümledir ve iki tarafın da zamanına saygı duyar.',
      },
    ],
    tips: [
      'Tek bir cevabı değil, iki yönlü konuşmayı bekle.',
      'Aramayı zorunluluk değil seçenek olarak sun.',
      'İlk aramayı kısa ve baskısız tut.',
      'Uygun değilse aramayı dürüstçe bitir.',
    ],
  },
];

const EXTRA_ENTRIES = {
  en: EN_ENTRIES,
  tr: TR_ENTRIES,
  es: ES_ENTRIES,
  ar: AR_ENTRIES,
  fil: FIL_ENTRIES,
  pt: PT_ENTRIES,
  hi: HI_ENTRIES,
};

function buildExtraPosts() {
  const posts = [];
  for (const [language, entries] of Object.entries(EXTRA_ENTRIES)) {
    for (const [topic, entry] of Object.entries(entries)) {
      posts.push({
        key: `${language}-${topic}`,
        language,
        topic,
        date: '2026-12-14',
        updated: '2026-12-15',
        ...entry,
      });
    }
  }
  return posts;
}

export const BLOG_POSTS = [
  ...BASE_POSTS,
  ...buildExtraPosts(),
  ...countryPosts(),
  ...BRAND_POSTS,
  ...EXTRA_POSTS,
  ...WORLD_GUIDE_POSTS,
  ...VIDEO_GUIDE_POSTS,
  ...AGENCY_GUIDE_POSTS,
  ...COIN_GUIDE_POSTS,
  ...BRAND_EXTRA_POSTS,
  ...COMPARISON_POSTS,
  ...WORLD_EXTRA_POSTS,
  ...WORLD_GUIDES_FR,
  ...WORLD_GUIDES_DE,
  ...WORLD_GUIDES_RU,
  ...WORLD_GUIDES_ID,
  ...WORLD_GUIDES_TH,
  ...WORLD_GUIDES_JA,
  ...WORLD_GUIDES_KO,
  ...WORLD_GUIDES_ZH,
  ...WORLD_GUIDES_MS,
  ...WORLD_GUIDES_FA,
  ...WOMEN_TRANSLATE_POSTS,
];

for (const post of BLOG_POSTS) {
  post.path = post.slug;
}

export function getBlogIndex(language) {
  return BLOG_INDEXES[language] || null;
}

export function postsForLanguage(language) {
  return BLOG_POSTS.filter((post) => post.language === language)
    .slice()
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

export function getBlogPost(language, slug) {
  return BLOG_POSTS.find((post) => post.language === language && post.slug === slug) || null;
}

export const BLOG_LANGUAGES = Object.keys(BLOG_INDEXES);
