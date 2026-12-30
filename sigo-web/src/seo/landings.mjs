// Intent landing pages. Only languages with genuinely written copy get pages;
// the renderer never machine-translates these into other locales.
// Slug for each topic comes from the language object (lang.slugs[topic]).

import { getLanguage } from './languages/index.mjs';
import { VIDEO_CHAT_LANDINGS } from './landings-video.mjs';
import { NIGHT_CHAT_LANDINGS } from './landings-night.mjs';
import { NIGHT_CHAT_EXTRA_LANDINGS } from './landings-night-extra.mjs';
import { ALTERNATIVE_LANDINGS } from './landings-alternatives.mjs';
import { FLIRT_CHAT_LANDINGS, INTIMATE_CHAT_LANDINGS } from './landings-flirt.mjs';
import { BRAND_LANDINGS } from './landings-brand.mjs';
import { WORLD_LANDINGS } from './landings-world.mjs';
import { EARN_LANDINGS } from './landings-earn.mjs';
import { INVITE_LANDINGS } from './landings-invite.mjs';
import { AGENCY_EXTRA_LANDINGS } from './landings-agency-extra.mjs';
import { COMPETITOR_ALT_LANDINGS } from './landings-competitors.mjs';
import { BRAND_EXTRA_LANDINGS } from './landings-brand-extra.mjs';
import { BEST_VIDEO_APP_LANDINGS } from './landings-best-apps.mjs';
import { GLOBAL_VIDEO_LANDINGS } from './landings-global.mjs';
import { STRANGERS_LANDINGS } from './landings-strangers.mjs';
import { FREE_VIDEO_LANDINGS } from './landings-free.mjs';
import { VS_COMPETITOR_LANDINGS } from './landings-vs-competitors.mjs';
import { CALL_EXTRA_LANDINGS } from './landings-call-extra.mjs';
import { LANG_GAP_LANDINGS } from './landings-lang-gaps.mjs';
import { GROWTH_CALL_LANDINGS, GROWTH_CALL_TOPICS } from './landings-growth-call.mjs';
import { LIVE_LANDINGS, LIVE_TOPICS } from './landings-live.mjs';
import { MONEY_LANDINGS, MONEY_TOPICS } from './landings-money-countries.mjs';
import { COIN_LANDINGS, COIN_LANDING_TOPICS } from './landings-coins.mjs';
import { WOMEN_ES_LANDINGS } from './landings-women-es.mjs';
import { WOMEN_EN_LANDINGS } from './landings-women-en.mjs';
import { WOMEN_FIL_LANDINGS } from './landings-women-fil.mjs';
import { WOMEN_MA_LANDINGS } from './landings-women-ma.mjs';
import { WOMEN_EARN_LANDINGS } from './landings-women-earn.mjs';
import { WOMEN_WORLD_LANDINGS } from './landings-women-world.mjs';
import { WOMEN_EDITORIAL_LANDINGS } from './landings-women-editorial.mjs';
import { WOMEN_VE_EARN_LANDINGS } from './landings-women-ve-earn.mjs';
import { WORLD_HEART_LANDINGS, WORLD_HEART_TOPICS } from './landings-world-heart.mjs';
import { SEARCH_VARIANTS_LANDINGS, SEARCH_VARIANT_TOPICS } from './landings-search-variants.mjs';
import { NIGHT_VIDEO_LANDINGS, NIGHT_VIDEO_TOPICS } from './landings-night-video.mjs';
import { THEMATIC_LANDINGS, THEMATIC_TOPICS } from './landings-thematic.mjs';
import { HELP_LANDINGS, HELP_TOPICS } from './landings-help.mjs';
import { NO_REG_LANDINGS, NO_REG_TOPICS } from './landings-no-registration.mjs';
import { GLOBAL_COUNTRY_TOPICS, globalCountryLanding } from './country-topics.mjs';
import { LANGUAGE_PRACTICE_LANDINGS, LANGUAGE_PRACTICE_TOPICS } from './landings-language-practice.mjs';
import { HOBBY_LANDINGS, HOBBY_TOPICS } from './landings-hobbies.mjs';
import { MISSING_ALTERNATIVE_LANDINGS, MISSING_ALTERNATIVE_TOPICS } from './landings-missing-alternatives.mjs';
import { VIP_LANDINGS, VIP_TOPICS } from './landings-vip.mjs';
import { DATING_ALT_LANDINGS, DATING_ALT_TOPICS, RELATIONSHIP_LANDINGS, RELATIONSHIP_TOPICS } from './landings-dating.mjs';
import { MESSAGING_ALT_LANDINGS, MESSAGING_ALT_TOPICS, SOCIAL_ALT_LANDINGS, SOCIAL_ALT_TOPICS, PRIVACY_LANDINGS, PRIVACY_TOPICS } from './landings-messaging.mjs';
import { IDENTITY_GUIDE_LANDINGS, IDENTITY_GUIDE_TOPICS } from './landings-identity-guides.mjs';
import { IDENTITY_COUNTRY_LANDINGS, IDENTITY_COUNTRY_TOPICS, identityCountryGuidesForLanguage } from './landings-identity-countries.mjs';
import {
  SIGO_HUB_LANDINGS,
  SIGO_HUB_LINK_LABELS,
  SIGO_HUB_LINK_TOPICS,
  SIGO_HUB_NAV,
  SIGO_HUB_TOPIC,
} from './landings-sigo-hub.mjs';

// Earn pages stay out of routes and the sitemap until payouts are actually
// configured (finance_settings.payout_provider and earnings_hold_hours set).
// Flip this to true in the same release that enables payouts.
export const WOMEN_EARN_LIVE = true;

export const LANDING_TOPICS = [
  'onlineChat',
  'meet',
  'video',
  'privateMsg',
  'nightChat',
  'newApp',
  'agency',
  'earn',
  'invite',
  'flirtChat',
  'intimateChat',
  'brand',
  SIGO_HUB_TOPIC,
  'vsSugo',
  'sugoAlt',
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
  'vsAzar',
  'vsOmetv',
  'bestVideoApps',
  'globalVideo',
  'strangers',
  'freeVideo',
  'oneOnOneCall',
  'voiceCall',
  'liveCall',
  'chatNow',
  'languageExchange',
  ...WORLD_HEART_TOPICS,
  ...SEARCH_VARIANT_TOPICS,
  ...NIGHT_VIDEO_TOPICS,
  ...THEMATIC_TOPICS,
  ...HELP_TOPICS,
  ...NO_REG_TOPICS,
  ...GLOBAL_COUNTRY_TOPICS,
  ...LANGUAGE_PRACTICE_TOPICS,
  ...HOBBY_TOPICS,
  ...MISSING_ALTERNATIVE_TOPICS,
  ...VIP_TOPICS,
  ...DATING_ALT_TOPICS,
  ...RELATIONSHIP_TOPICS,
  ...MESSAGING_ALT_TOPICS,
  ...SOCIAL_ALT_TOPICS,
  ...PRIVACY_TOPICS,
  ...IDENTITY_GUIDE_TOPICS,
  ...IDENTITY_COUNTRY_TOPICS,
  'newFriends',
  ...GROWTH_CALL_TOPICS,
  ...LIVE_TOPICS,
  ...MONEY_TOPICS,
  ...COIN_LANDING_TOPICS,
  // Women-first safety clusters. Topics are shared across languages so the
  // hreflang cluster pairs EN with FIL, and FR with AR.
  'women-ve',
  'women-co',
  'women-guide-friendship',
  'women-guide-safety',
  'women-ve-caracas',
  'women-ve-maracaibo',
  'women-ve-valencia',
  'women-co-bogota',
  'women-co-medellin',
  'women-co-cali',
  'women-co-barranquilla',
  'women-ph',
  'women-guide-chat',
  'women-guide-feed',
  'women-ph-manila',
  'women-ph-quezon-city',
  'women-ph-cebu',
  'women-ph-davao',
  'women-ph-iloilo',
  'women-ma',
  'women-ma-guide',
  'women-ma-casablanca',
  'women-ma-rabat',
  'women-ma-marrakech',
  'women-ma-tanger',
];

export const LANDINGS = [
  // ---------------------------------------------------------------- English
  {
    key: 'en-onlineChat',
    language: 'en',
    topic: 'onlineChat',
    meta: {
      title: 'Sigo online chat — Private 18+ chat, feed optional',
      description:
        'Chat online with people nearby on Sigo. Private text conversations, photo and video sharing, built-in translation and no public wall. Free to download, 18+.',
    },
    h1: 'Online chat that stays between you two.',
    intro:
      'Sigo is a text-first way to meet adults nearby. There is no feed to perform on and no follower count to chase — just a private conversation you can start when you are ready and leave when you are not.',
    sections: [
      {
        h: 'Start with a message, not a performance',
        p: 'Open a profile, read what you have in common, and send a simple hello. Your conversation is private from the first message. Photos, videos and voice notes stay inside the chat instead of appearing on a public wall.',
      },
      {
        h: 'Translation keeps the chat moving',
        p: 'Talking to someone who speaks another language? Messages can be translated inside the conversation while the original stays visible. You can check the meaning before you reply, without switching apps.',
      },
      {
        h: 'Chat on mobile or in your browser',
        p: 'Sign in on iOS, Android or the web app with the same account. Conversations and coins stay in sync, so you can pick up a chat on your laptop without losing the thread.',
      },
    ],
    faqs: [
      {
        q: 'Is online chat on Sigo free?',
        a: 'Yes. Sending messages and starting conversations is free. Coins are optional and only used for virtual gifts and select extras.',
      },
      {
        q: 'Can I chat without sharing my exact location?',
        a: 'Yes. Nearby discovery uses approximate distance, never your address or exact position. You can adjust location permissions on your device and in the app.',
      },
      {
        q: 'Does Sigo have a public feed?',
        a: 'The feed is optional and there is no public follower count. Your messages stay in private conversations.',
      },
    ],
  },
  {
    key: 'en-meet',
    language: 'en',
    topic: 'meet',
    meta: {
      title: 'Meet new people nearby — Sigo social discovery',
      description:
        'Meet new people near you on Sigo: browse real profiles by approximate distance, say hello privately and move at your own pace. Adults 18+ only.',
    },
    h1: 'Meet new people nearby, without the noise.',
    intro:
      'Meeting someone new should not feel like applying for attention. Sigo shows you adults around you, gives you enough profile detail to start a real conversation, and leaves the timing to both of you.',
    sections: [
      {
        h: 'Discovery built around distance, not popularity',
        p: 'Browse profiles by approximate distance and shared interests. There is no trending page, no follower count and no public ranking, so the person you see is not competing for a spot — they are simply nearby.',
      },
      {
        h: 'A profile you can actually read',
        p: 'Photos, a short bio and interests give you something to respond to. Open a profile before you say hello, and use what you learned to write a first message that sounds like a person, not a template.',
      },
      {
        h: 'Your boundaries travel with you',
        p: 'Choose who can message you, block or report in a few taps, and keep your exact location private. If a conversation is not for you, ending it is allowed — no explanation required.',
      },
    ],
    faqs: [
      {
        q: 'Who can use Sigo?',
        a: 'Sigo is for adults aged 18 and over. Age confirmation is required at sign-up, and accounts that break this rule are removed.',
      },
      {
        q: 'Will people see my exact location?',
        a: 'No. Profiles show a rough distance only. Your address and exact position are not shared with other users.',
      },
      {
        q: 'Do I need to pay to meet people?',
        a: 'No. Browsing, messaging and calling are free. Coins are an optional extra for virtual gifts.',
      },
    ],
  },
  {
    key: 'en-video',
    language: 'en',
    topic: 'video',
    meta: {
      title: 'Video chat with adults nearby — Sigo live video chat',
      description:
        'Start a video or voice call from a Sigo chat when you are both ready. In-call chat, translation on the web app, and no calls from public profiles.',
    },
    h1: 'Video chat that starts with a hello.',
    intro:
      'A call is a step, not a requirement. On Sigo, an 18+ community, you keep the conversation by text for as long as you like, then move to voice or video from inside the chat when it feels right for both of you.',
    sections: [
      {
        h: 'Calls start from the conversation',
        p: 'There is no "call" button on a public profile. Calls are started inside a chat you are already part of, with one tap. If you miss it or ignore it, the conversation does not end.',
      },
      {
        h: 'In-call chat keeps context',
        p: 'During a call, the in-call chat lets you send a link, an address detail or a quick "can you hear me?" without hanging up. On the web app, translation is available during the call as well.',
      },
      {
        h: 'Consent is the default',
        p: 'You can decline a call, end one at any time, or ask to stay on text. Nobody is entitled to a call because you replied to a message. Blocking and reporting work the same way during and after a call.',
      },
    ],
    faqs: [
      {
        q: 'Can I make calls without video?',
        a: 'Yes. Sigo supports voice calls as well as video, and you can choose what you are comfortable with.',
      },
      {
        q: 'Does video chat cost extra?',
        a: 'No. Messaging and calls are part of the free app. Coins are optional and used for virtual gifts and select extras.',
      },
      {
        q: 'Can I be called from a profile I have not messaged?',
        a: 'Calls start from a conversation, not from a public profile, so you are not called out of nowhere by someone you have never spoken to.',
      },
    ],
  },
  {
    key: 'en-privateMsg',
    language: 'en',
    topic: 'privateMsg',
    meta: {
      title: 'Sigo private messaging — Photos, videos and group chats in private',
      description:
        'Send private messages, photos, videos and group chats on Sigo. No public wall, block and report controls, and optional identity verification badges.',
    },
    h1: 'Private messaging, built for real conversations.',
    intro:
      'Sigo keeps your messages, media and group chats inside the conversation. There is no public wall you have to manage and no audience you have to perform for — only the people you chose to talk to.',
    sections: [
      {
        h: 'Media stays in the chat',
        p: 'Photos, videos and voice messages are shared inside the conversation. They are not posted to a public profile or a discoverable timeline, and they stay attached to the chat where you sent them.',
      },
      {
        h: 'Group chats without a public room',
        p: 'You can bring a few people into a group conversation without creating a public space. Group chats follow the same private model as one-to-one messages, with the same block and report controls.',
      },
      {
        h: 'Know who you are talking to',
        p: 'Optional identity verification gives verified members a badge, so you can see who completed an identity check. Verification is a signal, not a guarantee — use the same judgment you would anywhere online.',
      },
    ],
    faqs: [
      {
        q: 'Are my messages encrypted?',
        a: 'Sigo uses encrypted connections and access controls to protect data in transit and at rest. Sigo does not currently provide end-to-end encryption for chat, so never share passwords or financial details in a conversation.',
      },
      {
        q: 'Can I delete a message or conversation?',
        a: 'Conversation controls let you manage your chats, and account deletion removes your profile and associated content subject to legal retention requirements.',
      },
      {
        q: 'What happens when I block someone?',
        a: 'Blocking stops the person from contacting you and hides the conversation. Blocked accounts can be managed in your settings.',
      },
    ],
  },

  // ---------------------------------------------------------------- Spanish
  {
    key: 'es-onlineChat',
    language: 'es',
    topic: 'onlineChat',
    meta: {
      title: 'Sigo chat online — Conversaciones privadas, sin muro público',
      description:
        'Chatea online con personas cercanas en Sigo. Conversaciones privadas, fotos y vídeos, traducción integrada y sin muro público. Gratis, mayores de 18 años.',
    },
    h1: 'Chat online que se queda entre vosotros.',
    intro:
      'Sigo es una forma de conocer a adultos cercanos que empieza por el texto. No hay una línea de tiempo pública donde actuar ni un contador de seguidores que perseguir: solo una conversación privada que puedes empezar cuando quieras y dejar cuando no.',
    sections: [
      {
        h: 'Empieza con un mensaje, no con una actuación',
        p: 'Abre un perfil, lee lo que tenéis en común y envía un saludo sencillo. La conversación es privada desde el primer mensaje. Las fotos, los vídeos y las notas de voz se quedan dentro del chat, no en un tablón público.',
      },
      {
        h: 'La traducción mantiene la conversación viva',
        p: 'Si hablas con alguien que usa otro idioma, los mensajes se pueden traducir dentro de la conversación mientras el original sigue visible. Puedes comprobar el significado antes de responder sin cambiar de app.',
      },
      {
        h: 'Chatea en el móvil o en el navegador',
        p: 'Inicia sesión en iOS, Android o la web con la misma cuenta. Las conversaciones y las monedas se mantienen sincronizadas, así que puedes seguir un chat en el portátil sin perder el hilo.',
      },
    ],
    faqs: [
      {
        q: '¿El chat online de Sigo es gratis?',
        a: 'Sí. Enviar mensajes y empezar conversaciones es gratis. Las monedas son opcionales y solo se usan para regalos virtuales y extras seleccionados.',
      },
      {
        q: '¿Puedo chatear sin compartir mi ubicación exacta?',
        a: 'Sí. El descubrimiento por cercanía usa una distancia aproximada, nunca tu dirección ni tu posición exacta. Puedes ajustar los permisos de ubicación en el móvil y en la app.',
      },
      {
        q: '¿Sigo tiene un feed público?',
        a: 'No. Sigo no tiene línea de tiempo pública ni contador público de seguidores. Tus mensajes se quedan en conversaciones privadas.',
      },
    ],
  },
  {
    key: 'es-meet',
    language: 'es',
    topic: 'meet',
    meta: {
      title: 'Conocer gente nueva cerca — Descubrimiento social Sigo',
      description:
        'Conoce gente nueva cerca de ti en Sigo: perfiles reales por distancia aproximada, saludos privados y tu propio ritmo. Solo mayores de 18 años.',
    },
    h1: 'Conoce gente nueva cerca, sin ruido.',
    intro:
      'Conocer a alguien no debería parecer una solicitud de atención. Sigo te muestra adultos de tu alrededor, te da suficiente perfil para empezar una conversación real y deja el ritmo en manos de ambos.',
    sections: [
      {
        h: 'Descubrimiento por distancia, no por popularidad',
        p: 'Explora perfiles por distancia aproximada e intereses compartidos. No hay página de tendencias, ni contador de seguidores, ni ranking público: la persona que ves no compite por un puesto, simplemente está cerca.',
      },
      {
        h: 'Un perfil que se puede leer',
        p: 'Las fotos, una biografía breve y los intereses te dan algo a lo que responder. Abre el perfil antes de saludar y usa lo que has leído para escribir un primer mensaje que suene a persona, no a plantilla.',
      },
      {
        h: 'Tus límites viajan contigo',
        p: 'Elige quién puede escribirte, bloquea o reporta en pocos toques y mantén tu ubicación exacta en privado. Si una conversación no es para ti, terminarla es válido; no hace falta explicación.',
      },
    ],
    faqs: [
      {
        q: '¿Quién puede usar Sigo?',
        a: 'Sigo es para adultos de 18 años o más. Se exige confirmación de edad al registrarse y se eliminan las cuentas que incumplen esta norma.',
      },
      {
        q: '¿La gente verá mi ubicación exacta?',
        a: 'No. Los perfiles solo muestran una distancia aproximada. Tu dirección y tu posición exacta no se comparten con otras personas.',
      },
      {
        q: '¿Hay que pagar para conocer gente?',
        a: 'No. Explorar, enviar mensajes y llamar es gratis. Las monedas son un extra opcional para regalos virtuales.',
      },
    ],
  },
  {
    key: 'es-video',
    language: 'es',
    topic: 'video',
    meta: {
      title: 'Chat de vídeo con adultos cerca — videollamada Sigo',
      description:
        'Inicia una videollamada o llamada de voz desde un chat de Sigo cuando ambos estéis listos. Chat durante la llamada, traducción en la web y sin llamadas desde perfiles públicos.',
    },
    h1: 'El chat de vídeo empieza con un hola.',
    intro:
      'Una llamada es un paso, no una obligación. Sigo te deja seguir por texto todo el tiempo que quieras y pasar a voz o vídeo desde dentro del chat cuando os parezca bien a los dos.',
    sections: [
      {
        h: 'Las llamadas empiezan en la conversación',
        p: 'No hay un botón de llamada en un perfil público. Las llamadas se inician dentro de un chat del que ya formas parte, con un toque. Si no la contestas o la ignoras, la conversación no termina.',
      },
      {
        h: 'El chat durante la llamada mantiene el contexto',
        p: 'Durante una llamada, el chat interno te permite enviar un enlace, un detalle o un rápido "¿me oyes?" sin colgar. En la web, la traducción también está disponible durante la llamada.',
      },
      {
        h: 'El consentimiento es lo normal',
        p: 'Puedes rechazar una llamada, terminar una en cualquier momento o pedir seguir por texto. Nadie tiene derecho a una llamada porque hayas respondido a un mensaje. Bloquear y reportar funcionan igual durante y después de una llamada.',
      },
    ],
    faqs: [
      {
        q: '¿Puedo hacer llamadas sin vídeo?',
        a: 'Sí. Sigo admite llamadas de voz además de vídeo, y tú eliges con qué te sientes cómodo.',
      },
      {
        q: '¿La videollamada cuesta aparte?',
        a: 'No. Los mensajes y las llamadas forman parte de la app gratuita. Las monedas son opcionales y se usan para regalos virtuales y extras.',
      },
      {
        q: '¿Pueden llamarme desde un perfil con el que no he hablado?',
        a: 'Las llamadas empiezan desde una conversación, no desde un perfil público, así que no te llama alguien con quien nunca has hablado.',
      },
    ],
  },
  {
    key: 'es-privateMsg',
    language: 'es',
    topic: 'privateMsg',
    meta: {
      title: 'Sigo mensajes privados — Fotos, vídeos y grupos en privado',
      description:
        'Envía mensajes privados, fotos, vídeos y chats de grupo en Sigo. Sin muro público, con bloqueo y reportes, y verificación de identidad opcional.',
    },
    h1: 'Mensajes privados, hechos para conversaciones reales.',
    intro:
      'Sigo mantiene tus mensajes, archivos y chats de grupo dentro de la conversación. No hay un muro público que gestionar ni una audiencia para la que actuar: solo las personas con las que has elegido hablar.',
    sections: [
      {
        h: 'Los archivos se quedan en el chat',
        p: 'Las fotos, los vídeos y los mensajes de voz se comparten dentro de la conversación. No se publican en un perfil público ni en una línea de tiempo descubrible, y permanecen adjuntos al chat donde los enviaste.',
      },
      {
        h: 'Chats de grupo sin sala pública',
        p: 'Puedes reunir a varias personas en una conversación de grupo sin crear un espacio público. Los grupos siguen el mismo modelo privado que los mensajes individuales, con los mismos controles de bloqueo y reporte.',
      },
      {
        h: 'Sabes con quién hablas',
        p: 'La verificación de identidad opcional da una insignia a los miembros verificados, para que veas quién completó una comprobación. La verificación es una señal, no una garantía: usa el mismo criterio que en cualquier otro lugar online.',
      },
    ],
    faqs: [
      {
        q: '¿Están cifrados mis mensajes?',
        a: 'Sigo usa conexiones cifradas y controles de acceso para proteger los datos en tránsito y en reposo. Sigo no ofrece cifrado de extremo a extremo para el chat, así que nunca compartas contraseñas ni datos financieros en una conversación.',
      },
      {
        q: '¿Puedo borrar un mensaje o una conversación?',
        a: 'Los controles de conversación te permiten gestionar tus chats, y la eliminación de la cuenta borra tu perfil y el contenido asociado, sujeto a requisitos legales de conservación.',
      },
      {
        q: '¿Qué pasa cuando bloqueo a alguien?',
        a: 'Bloquear impide que la persona te contacte y oculta la conversación. Las cuentas bloqueadas se gestionan en los ajustes.',
      },
    ],
  },

  // ---------------------------------------------------------------- Turkish
  {
    key: 'tr-onlineChat',
    language: 'tr',
    topic: 'onlineChat',
    meta: {
      title: 'Canlı Sohbet — Yakınındaki Kişilerle 1v1 Özel Sohbet | Sigo',
      description:
        "Hemen canlı sohbete başla: yakınındaki gerçek profillerle özel yazış, fotoğraf ve video paylaş, sohbeti çevir. Ücretsiz, 18+, paylaşım isteğe bağlı.",
    },
    h1: 'İkinizin arasında kalan online sohbet.',
    intro:
      'Sigo, yakınındaki yetişkinlerle tanışmanın yazı öncelikli bir yoludur. Gösteri yapılacak herkese açık bir zaman tüneli, peşinden koşulacak takipçi sayısı yok — sadece hazır olduğunda başlatıp istemediğinde bırakabileceğin özel bir konuşma var.',
    sections: [
      {
        h: 'Gösteriyle değil, mesajla başla',
        p: 'Profilini aç, ortak noktalarını oku ve basit bir merhaba gönder. Konuşma ilk mesajdan itibaren özeldir. Fotoğraflar, videolar ve sesli mesajlar herkese açık bir duvarda değil, sohbetin içinde kalır.',
      },
      {
        h: 'Çeviri sohbeti akıcı tutar',
        p: 'Başka bir dil konuşan biriyle yazışıyorsan mesajlar konuşma içinde çevrilebilir; orijinal metin görünür kalır. Anlamı kontrol edip yanıtlayabilir, bunun için başka bir uygulamaya geçmen gerekmez.',
      },
      {
        h: 'Telefonda veya tarayıcıda sohbet et',
        p: 'iOS, Android veya web uygulamasına aynı hesapla giriş yap. Konuşmalar ve coin bakiyesi senkron kalır; böylece sohbeti dizüstü bilgisayarında kaldığın yerden sürdürebilirsin.',
      },
    ],
    faqs: [
      {
        q: "Sigo'da online sohbet ücretsiz mi?",
        a: 'Evet. Mesaj göndermek ve konuşma başlatmak ücretsizdir. Coinler isteğe bağlıdır ve yalnızca sanal hediyeler ile seçili ekstralar için kullanılır.',
      },
      {
        q: 'Tam konumumu paylaşmadan sohbet edebilir miyim?',
        a: 'Evet. Yakındaki kişiler yaklaşık mesafeyle gösterilir; adresin veya kesin konumun paylaşılmaz. Konum iznini cihazından ve uygulamadan değiştirebilirsin.',
      },
      {
        q: 'Sigo’da isteğe bağlı paylaşım var mı?',
        a: 'Hayır. Herkese açık zaman tüneli ve takipçi sayısı yoktur. Mesajların özel konuşmalarda kalır.',
      },
    ],
  },
  {
    key: 'tr-meet',
    language: 'tr',
    topic: 'meet',
    meta: {
      title: 'Yeni İnsanlarla Tanış — Yakınındaki Gerçek Profiller | Sigo',
      description:
        "Yakınındaki yeni insanlarla tanış: gerçek profiller, yaklaşık mesafe, özel mesaj ve kendi hızında ilerleme. Ücretsiz, 18+, tam konum gizli.",
    },
    h1: 'Gürültü olmadan yakınındaki yeni insanlarla tanış.',
    intro:
      'Yeni biriyle tanışmak, dikkat için başvuru yapmak gibi hissettirmemeli. Sigo çevrendeki yetişkinleri gösterir, gerçek bir sohbet başlatmana yetecek kadar profil sunar ve zamanlamayı ikinize bırakır.',
    sections: [
      {
        h: 'Keşfet, popülerliğe göre değil mesafeye göre',
        p: 'Profilleri yaklaşık mesafe ve ortak ilgilere göre incele. Trend sayfası, takipçi sayısı veya herkese açık sıralama yok; gördüğün kişi bir yarışta değil, sadece yakınında.',
      },
      {
        h: 'Gerçekten okunabilen bir profil',
        p: 'Fotoğraflar, kısa bir biyografi ve ilgi alanları sana cevap verebileceğin şeyler verir. Merhaba demeden önce profili aç ve okuduklarını kullanarak şablon değil, insan gibi bir ilk mesaj yaz.',
      },
      {
        h: 'Sınırların seninle birlikte',
        p: 'Sana kimlerin mesaj atabileceğini seç, birkaç dokunuşla engelle veya bildir ve kesin konumunu gizli tut. Bir konuşma sana göre değilse bitirmek de bir seçenektir; açıklama yapmak zorunda değilsin.',
      },
    ],
    faqs: [
      {
        q: 'Sigo’yu kimler kullanabilir?',
        a: 'Sigo 18 yaş ve üstü yetişkinler içindir. Kayıt sırasında yaş onayı gerekir ve bu kuralı ihlal eden hesaplar kaldırılır.',
      },
      {
        q: 'İnsanlar tam konumumu görür mü?',
        a: 'Hayır. Profiller yalnızca yaklaşık mesafe gösterir. Adresin ve kesin konumun diğer kullanıcılarla paylaşılmaz.',
      },
      {
        q: 'İnsanlarla tanışmak için ödeme gerekir mi?',
        a: 'Hayır. Profillere bakmak, mesajlaşmak ve arama yapmak ücretsizdir. Coinler sanal hediyeler için isteğe bağlıdır.',
      },
    ],
  },
  {
    key: 'tr-video',
    language: 'tr',
    topic: 'video',
    meta: {
      title: 'Görüntülü Sohbet — Ücretsiz 1v1 Görüntülü ve Sesli Arama | Sigo',
      description:
        "Önce yazış, hazır olduğunda sohbetten 1v1 görüntülü veya sesli aramaya geç. Arama içi sohbet, webde çeviri, herkese açık profilden arama yok. 18+.",
    },
    h1: 'Görüntülü chat, bir merhabayla başlar.',
    intro:
      'Sigo’da görüntülü chat bir zorunluluk değil, sohbetin doğal bir sonraki adımıdır. İstediğin kadar yazışmaya devam edebilir, uygun olduğunda sohbetin içinden sesli veya görüntülü aramaya geçebilirsin. Sigo 18 yaş ve üzeri yetişkinler içindir.',
    sections: [
      {
        h: 'Aramalar konuşmanın içinden başlar',
        p: 'Herkese açık bir profilde "ara" düğmesi yoktur. Aramalar zaten dahil olduğun bir sohbetin içinden tek dokunuşla başlatılır. Aramayı kaçırır veya yok sayarsan konuşma bitmez.',
      },
      {
        h: 'Arama içi sohbet bağlamı korur',
        p: 'Arama sırasında arama içi sohbet, telefonu kapatmadan bir bağlantı, bir ayrıntı veya kısa bir "duyuyor musun?" mesajı göndermeni sağlar. Web uygulamasında arama sırasında çeviri de kullanılabilir.',
      },
      {
        h: 'Onay ve 18+ sınırları varsayılandır',
        p: 'Sigo yalnızca 18 yaş ve üzeri yetişkinler içindir; kayıtta yaş doğrulaması istenir. Bir aramayı reddedebilir, istediğin an bitirebilir veya yazışmaya devam etmeyi isteyebilirsin. Bir mesaja yanıt verdin diye kimsenin arama hakkı yoktur. Engelleme ve bildirme, arama sırasında ve sonrasında aynı şekilde çalışır.',
      },
    ],
    faqs: [
      {
        q: 'Görüntüsüz arama yapabilir miyim?',
        a: 'Evet. Sigo görüntülü aramanın yanı sıra sesli aramayı da destekler; rahat olduğun seçeneği sen belirlersin.',
      },
      {
        q: 'Görüntülü sohbet ek ücretli mi?',
        a: 'Hayır. Mesajlaşma ve aramalar ücretsiz uygulamanın parçasıdır. Coinler isteğe bağlıdır ve sanal hediyeler ile seçili ekstralar için kullanılır.',
      },
      {
        q: 'Hiç mesajlaşmadığım bir profilden aranabilir miyim?',
        a: 'Aramalar herkese açık profilden değil, konuşmadan başlar. Bu yüzden hiç konuşmadığın biri seni durup dururken arayamaz.',
      },
    ],
  },
  {
    key: 'tr-privateMsg',
    language: 'tr',
    topic: 'privateMsg',
    meta: {
      title: 'Özel Mesajlaşma — Fotoğraf, Video ve Grup Sohbeti | Sigo',
      description:
        "Mesajların, fotoğrafların ve videoların sohbette kalsın. Herkese açık duvar yok; engelle, bildir ve kiminle konuştuğunu bil. Ücretsiz, 18+.",
    },
    h1: 'Gerçek konuşmalar için özel mesajlaşma.',
    intro:
      'Sigo mesajlarını, medyanı ve grup sohbetlerini konuşmanın içinde tutar. Yönetmen gereken herkese açık bir duvar veya gösteri yapacağın bir izleyici kitlesi yok — sadece konuşmayı seçtiğin insanlar var.',
    sections: [
      {
        h: 'Medya sohbette kalır',
        p: 'Fotoğraflar, videolar ve sesli mesajlar konuşma içinde paylaşılır. Herkese açık bir profile veya keşfedilebilir bir zaman tüneline gönderilmez; gönderdiğin sohbete bağlı kalır.',
      },
      {
        h: 'Herkese açık oda olmadan grup sohbeti',
        p: 'Birkaç kişiyi herkese açık bir alan oluşturmadan grup konuşmasına dahil edebilirsin. Grup sohbetleri de bire bir mesajlarla aynı özel modeli ve aynı engelleme/bildirme kontrollerini izler.',
      },
      {
        h: 'Kiminle konuştuğunu bil',
        p: 'İsteğe bağlı kimlik doğrulama, doğrulanmış üyelere rozet verir; böylece kimin kimlik kontrolünü tamamladığını görürsün. Doğrulama bir işarettir, garanti değildir — internette her yerde gösterdiğin dikkati göster.',
      },
    ],
    faqs: [
      {
        q: 'Mesajlarım şifreli mi?',
        a: 'Sigo, aktarım sırasında ve depolanırken verileri korumak için şifreli bağlantılar ve erişim kontrolleri kullanır. Sigo şu anda sohbet için uçtan uca şifreleme sunmaz; konuşmada asla şifre veya finansal bilgi paylaşma.',
      },
      {
        q: 'Bir mesajı veya konuşmayı silebilir miyim?',
        a: 'Konuşma kontrolleri sohbetlerini yönetmeni sağlar; hesap silme işlemi ise yasal saklama gerekliliklerine tabi olarak profilini ve ilgili içeriği kaldırır.',
      },
      {
        q: 'Birini engellediğimde ne olur?',
        a: 'Engelleme, kişinin sana ulaşmasını durdurur ve konuşmayı gizler. Engellenen hesapları ayarlardan yönetebilirsin.',
      },
    ],
  },

  {
    key: 'tr-nightChat',
    language: 'tr',
    topic: 'nightChat',
    meta: {
      title: 'Gece Sohbeti — Gece Görüntülü Aramalar ve Canlı 1v1 Sohbet',
      description:
        "Gece yalnız kalma: Sigo'da gece de çevrimiçi yetişkinlerle canlı sohbet et, özel yazış ve hazır olduğunda 1v1 görüntülü veya sesli aramaya geç. Ücretsiz, 18+.",
    },
    h1: 'Gece sohbeti, gün bitmeden başlar.',
    intro:
      'Gecenin sessizliğinde konuşacak birini arayan yetişkinler için Sigo, herkese açık bir sahne değil; seçtiğin kişiyle kalan özel bir sohbet. Profili oku, ilk mesajı yaz ve ancak iki taraf da isterse gece görüntülü veya sesli aramaya geç.',
    sections: [
      {
        h: 'Gece için sakin bir ritim',
        p: 'Sigo’da isteğe bağlı paylaşım, takipçi sayısı veya popülerlik yarışı yok. Gece girdiğinde yakınındaki yetişkin profillerine göz atar, ilgini çekene özel bir mesaj yazarsın. Cevap gelmezse bu bir başarısızlık değil; sohbetin zamanlaması ikinize ait.',
      },
      {
        h: 'Gece görüntülü arama, karşılıklı istekle',
        p: 'Aramalar herkese açık profilden değil, konuşmanın içinden başlar. Görüntülü yerine sesli aramayı seçebilir, gelen aramayı reddedebilir veya yazışmaya devam edebilirsin. Arama sırasında sohbet açık kalır; bir şey söylemek için kapatman gerekmez.',
      },
      {
        h: 'Gece de sınırlar görünür',
        p: 'Engelle ve bildir profillerde, sohbetlerde ve aramalarda çalışır. Tam konumun hiçbir zaman gösterilmez; yaklaşık mesafe yeterlidir. Sigo 18 yaş ve üzeri yetişkinler içindir ve bu kuralı kayıtta uygular.',
      },
      {
        h: 'Rulet değil, canlı bire bir',
        p: 'Sigo rastgele görüntülü sohbet ruleti değildir ve herkese açık parti odaları yoktur. Yakınındaki bir profili sen seçer, özel sohbeti başlatır ve canlı konuşup konuşmayacağınıza birlikte karar verirsiniz. Farklı diller konuşuyorsanız aramadan önce mesajları sohbet içinden çevir; böylece gece sohbeti aynı yerden başlar.',
      },
    ],
    faqs: [
      {
        q: 'Gece sohbeti ücretsiz mi?',
        a: 'Evet. Mesaj göndermek, profilleri keşfetmek ve arama başlatmak ücretsizdir. Coinler yalnızca sanal hediyeler ve isteğe bağlı ekstralar için kullanılır.',
      },
      {
        q: 'Gece görüntülü arama yapabilir miyim?',
        a: 'Evet, iki taraf da hazırsa sohbetin içinden 1v1 görüntülü veya sesli arama başlatabilirsin. Görüntüyü açmak zorunlu değildir.',
      },
      {
        q: 'Gece yalnız hissettiğimde ne yapabilirim?',
        a: 'Yeni insanlarla tanışabilir, ilgi alanlarına göre profil keşfedebilir veya bir sohbet başlatabilirsin. Acil bir güvenlik veya sağlık durumunda yerel acil hizmetlere başvur.',
      },
    ],
  },

  // ---------------------------------------------------------------- Arabic
  {
    key: 'ar-onlineChat',
    language: 'ar',
    topic: 'onlineChat',
    meta: {
      title: 'Sigo للدردشة عبر الإنترنت — محادثات خاصة بموجز اختياري',
      description:
        'تحدّث عبر الإنترنت مع أشخاص قريبين منك على Sigo. محادثات خاصة، مشاركة صور وفيديو، ترجمة داخلية وبحائط اختياري. مجاني للبالغين 18+.',
    },
    h1: 'دردشة عبر الإنترنت تبقى بينكما.',
    intro:
      'Sigo طريقة للتعرف على البالغين القريبين منك تبدأ بالنص. لا يوجد خط زمني عام تؤدي عليه ولا عدد متابعين تسعى إليه — فقط محادثة خاصة تبدأها عندما تكون مستعدًا وتتركها عندما لا تكون كذلك.',
    sections: [
      {
        h: 'ابدأ برسالة، لا بعرض',
        p: 'افتح ملفًا شخصيًا، اقرأ ما تشتركان فيه وأرسل تحية بسيطة. محادثتك خاصة من أول رسالة. تبقى الصور والفيديوهات والرسائل الصوتية داخل الدردشة بدل أن تظهر على حائط عام.',
      },
      {
        h: 'الترجمة تحافظ على استمرار المحادثة',
        p: 'عند الحديث مع شخص بلغة أخرى، يمكن ترجمة الرسائل داخل المحادثة مع إبقاء النص الأصلي ظاهرًا. يمكنك التحقق من المعنى قبل الرد دون مغادرة التطبيق.',
      },
      {
        h: 'دردش على الهاتف أو في المتصفح',
        p: 'سجّل الدخول على iOS أو Android أو تطبيق الويب بالحساب نفسه. تبقى المحادثات والعملات متزامنة، فيمكنك متابعة الدردشة على حاسوبك دون فقدان السياق.',
      },
    ],
    faqs: [
      {
        q: 'هل الدردشة عبر الإنترنت مجانية؟',
        a: 'نعم. إرسال الرسائل وبدء المحادثات مجاني. العملات اختيارية وتُستخدم فقط للهدايا الافتراضية وبعض الإضافات.',
      },
      {
        q: 'هل يمكنني الدردشة دون مشاركة موقعي الدقيق؟',
        a: 'نعم. يعتمد الاستكشاف على مسافة تقريبية، ولا يعرض عنوانك أو موقعك الدقيق. يمكنك تعديل صلاحيات الموقع من هاتفك ومن التطبيق.',
      },
      {
        q: 'هل لدى Sigo موجز عام؟',
        a: 'لا. لا يوجد خط زمني عام ولا عدد متابعين علني. تبقى رسائلك داخل محادثات خاصة.',
      },
    ],
  },
  {
    key: 'ar-meet',
    language: 'ar',
    topic: 'meet',
    meta: {
      title: 'تعرّف على أشخاص جدد قريبين منك — Sigo',
      description:
        'تعرّف على أشخاص جدد قريبين منك على Sigo: ملفات حقيقية حسب المسافة التقريبية، تحية خاصة وتقدّم بالوتيرة التي تناسبك. للبالغين 18+ فقط.',
    },
    h1: 'تعرّف على أشخاص جدد قريبين منك، بلا ضجيج.',
    intro:
      'لا ينبغي أن يبدو التعرف على شخص جديد كطلب انتباه. يعرض لك Sigo بالغين حولك، ويمنحك تفاصيل كافية لبدء محادثة حقيقية، ويترك التوقيت لكما.',
    sections: [
      {
        h: 'استكشاف حسب المسافة لا الشعبية',
        p: 'تصفّح الملفات حسب المسافة التقريبية والاهتمامات المشتركة. لا صفحة رائجة ولا عدد متابعين ولا ترتيب عام؛ الشخص الذي تراه لا ينافس على مكان، بل هو قريب فقط.',
      },
      {
        h: 'ملف يمكنك قراءته فعلًا',
        p: 'الصور والسيرة القصيرة والاهتمامات تمنحك ما ترد عليه. افتح الملف قبل التحية واستخدم ما قرأته لكتابة رسالة أولى تبدو إنسانية لا قالبية.',
      },
      {
        h: 'حدودك تنتقل معك',
        p: 'اختر من يمكنه مراسلتك، واحظر أو أبلغ بلمسات قليلة، واحتفظ بموقعك الدقيق خاصًا. إذا لم تكن المحادثة مناسبة لك، فمن حقك إنهاؤها دون تفسير.',
      },
    ],
    faqs: [
      {
        q: 'من يمكنه استخدام Sigo؟',
        a: 'Sigo للبالغين بعمر 18 عامًا وأكثر. يُطلب تأكيد العمر عند التسجيل وتُزال الحسابات المخالفة لهذه القاعدة.',
      },
      {
        q: 'هل يرى الآخرون موقعي الدقيق؟',
        a: 'لا. تعرض الملفات مسافة تقريبية فقط، ولا يتم مشاركة عنوانك أو موقعك الدقيق مع المستخدمين الآخرين.',
      },
      {
        q: 'هل أحتاج للدفع للتعرف على أشخاص؟',
        a: 'لا. التصفح والمراسلة والمكالمات مجانية. العملات إضافة اختيارية للهدايا الافتراضية.',
      },
    ],
  },
  {
    key: 'ar-video',
    language: 'ar',
    topic: 'video',
    meta: {
      title: 'دردشة فيديو مع البالغين القريبين — Sigo',
      description:
        'ابدأ مكالمة فيديو أو صوت من محادثة Sigo عندما تكونان مستعدين. دردشة داخل المكالمة، ترجمة على الويب، وبلا مكالمات من ملفات عامة.',
    },
    h1: 'دردشة الفيديو تبدأ بتحية.',
    intro:
      'المكالمة خطوة وليست التزامًا. يتيح لك Sigo مواصلة الكتابة كما تشاء ثم الانتقال إلى الصوت أو الفيديو من داخل المحادثة عندما يكون ذلك مناسبًا لكما.',
    sections: [
      {
        h: 'المكالمات تبدأ من المحادثة',
        p: 'لا يوجد زر اتصال على ملف عام. تبدأ المكالمات داخل محادثة أنت جزء منها بلمسة واحدة. إذا لم ترد أو تجاهلت المكالمة، لا تنتهي المحادثة.',
      },
      {
        h: 'الدردشة داخل المكالمة تحفظ السياق',
        p: 'أثناء المكالمة، تتيح لك الدردشة الداخلية إرسال رابط أو تفصيل أو سؤال سريع "هل تسمعني؟" دون إنهاء الاتصال. وفي تطبيق الويب تتوفر الترجمة أثناء المكالمة أيضًا.',
      },
      {
        h: 'الموافقة هي الأساس',
        p: 'يمكنك رفض مكالمة أو إنهاءها في أي وقت أو طلب البقاء على النص. لا يحق لأحد أن يتصل بك لأنك ردت على رسالة. ويعمل الحظر والإبلاغ بالطريقة نفسها أثناء المكالمة وبعدها.',
      },
    ],
    faqs: [
      {
        q: 'هل يمكنني إجراء مكالمات دون فيديو؟',
        a: 'نعم. يدعم Sigo المكالمات الصوتية إلى جانب الفيديو، وتختار ما تشعر بالراحة تجاهه.',
      },
      {
        q: 'هل مكالمة الفيديو بمقابل إضافي؟',
        a: 'لا. المراسلة والمكالمات جزء من التطبيق المجاني. العملات اختيارية وتُستخدم للهدايا الافتراضية وبعض الإضافات.',
      },
      {
        q: 'هل يمكن أن يتصل بي شخص لم أراسله؟',
        a: 'تبدأ المكالمات من محادثة وليس من ملف عام، لذا لا يتصل بك شخص لم تتحدث معه من قبل.',
      },
    ],
  },
  {
    key: 'ar-privateMsg',
    language: 'ar',
    topic: 'privateMsg',
    meta: {
      title: 'Sigo الرسائل الخاصة — صور وفيديو ومجموعات بخصوصية',
      description:
        'أرسل رسائل خاصة وصورًا وفيديوهات ومحادثات جماعية على Sigo. بحائط اختياري، مع حظر وإبلاغ وتوثيق هوية اختياري.',
    },
    h1: 'رسائل خاصة مصممة لمحادثات حقيقية.',
    intro:
      'يحافظ Sigo على رسائلك ووسائطك ومحادثاتك الجماعية داخل المحادثة. الحائط العام اختياري تديره ولا جمهور تؤدي أمامه — فقط الأشخاص الذين اخترت التحدث معهم.',
    sections: [
      {
        h: 'الوسائط تبقى في الدردشة',
        p: 'تُشارك الصور والفيديوهات والرسائل الصوتية داخل المحادثة. لا تُنشر على ملف عام أو خط زمني قابل للاكتشاف، وتبقى مرتبطة بالدردشة التي أرسلتها فيها.',
      },
      {
        h: 'محادثات جماعية دون غرفة عامة',
        p: 'يمكنك ضم عدة أشخاص إلى محادثة جماعية دون إنشاء مساحة عامة. تتبع المحادثات الجماعية النموذج الخاص نفسه للرسائل الفردية، مع أدوات الحظر والإبلاغ نفسها.',
      },
      {
        h: 'اعرف مع من تتحدث',
        p: 'يمنح توثيق الهوية الاختياري شارة للأعضاء الموثقين، لترى من أكمل التحقق. التوثيق إشارة وليس ضمانًا — استخدم الحكمة نفسها التي تستخدمها في أي مكان على الإنترنت.',
      },
    ],
    faqs: [
      {
        q: 'هل رسائلي مشفرة؟',
        a: 'يستخدم Sigo اتصالات مشفرة وضوابط وصول لحماية البيانات أثناء النقل والتخزين. لا يوفر Sigo حاليًا تشفيرًا من طرف إلى طرف للدردشة، لذا لا تشارك كلمات المرور أو البيانات المالية في المحادثة.',
      },
      {
        q: 'هل يمكنني حذف رسالة أو محادثة؟',
        a: 'تتيح لك أدوات المحادثة إدارة دردشاتك، ويؤدي حذف الحساب إلى إزالة ملفك والمحتوى المرتبط به مع مراعاة متطلبات الاحتفاظ القانونية.',
      },
      {
        q: 'ماذا يحدث عندما أحظر شخصًا؟',
        a: 'يمنع الحظر الشخص من التواصل معك ويخفي المحادثة. يمكن إدارة الحسابات المحظورة من الإعدادات.',
      },
    ],
  },

  // ---------------------------------------------------------------- Filipino
  {
    key: 'fil-onlineChat',
    language: 'fil',
    topic: 'onlineChat',
    meta: {
      title: 'Sigo online chat — Pribadong usapan, opsyonal ang feed',
      description:
        'Mag-chat online sa mga taong malapit sa iyo sa Sigo. Pribadong usapan, pagbabahagi ng larawan at video, built-in na translation at walang public wall. Libre, 18+.',
    },
    h1: 'Online chat na nananatili sa inyong dalawa.',
    intro:
      'Ang Sigo ay paraan ng pakikipagkilala sa mga adultong malapit sa iyo na nagsisimula sa text. Opsyonal ang feed na pagtatanghalan at walang follower count na habulin — pribadong usapan lang na masisimulan kapag handa ka at maiiwan kapag hindi.',
    sections: [
      {
        h: 'Magsimula sa mensahe, hindi sa pagpapasikat',
        p: 'Buksan ang profile, basahin ang pagkakapareho ninyo at magpadala ng simpleng hello. Pribado ang usapan mula sa unang mensahe. Ang mga larawan, video at voice message ay nananatili sa chat, hindi sa public wall.',
      },
      {
        h: 'Pinapanatili ng translation ang usapan',
        p: 'Kung kausap mo ang taong iba ang wika, maaaring i-translate ang mga mensahe sa loob ng chat habang nakikita pa rin ang orihinal. Masusuri mo ang kahulugan bago sumagot nang hindi lumilipat ng app.',
      },
      {
        h: 'Mag-chat sa mobile o browser',
        p: 'Mag-sign in sa iOS, Android o web app gamit ang parehong account. Nananatiling sync ang mga usapan at coins, kaya maaari mong ipagpatuloy ang chat sa laptop mo.',
      },
    ],
    faqs: [
      {
        q: 'Libre ba ang online chat sa Sigo?',
        a: 'Oo. Libre ang pagpapadala ng mensahe at pagsisimula ng usapan. Ang coins ay opsyonal at para lamang sa virtual gifts at piling extras.',
      },
      {
        q: 'Maaari ba akong mag-chat nang hindi ibinabahagi ang eksaktong lokasyon?',
        a: 'Oo. Gumagamit ang nearby discovery ng tantyang distansya, hindi ang address o eksaktong posisyon mo. Maaari mong baguhin ang location permission sa device at sa app.',
      },
      {
        q: 'May public feed ba ang Sigo?',
        a: 'Oo, pero opsyonal ang pag-post. Walang public follower count. Nananatili ang mga mensahe sa pribadong usapan.',
      },
    ],
  },
  {
    key: 'fil-meet',
    language: 'fil',
    topic: 'meet',
    meta: {
      title: 'Makilala ang mga bagong tao malapit — Sigo',
      description:
        'Makilala ang mga bagong tao malapit sa iyo sa Sigo: tunay na profile ayon sa tantyang distansya, pribadong pagbati at sariling bilis. 18+ lamang.',
    },
    h1: 'Makilala ang mga bagong tao malapit, nang walang ingay.',
    intro:
      'Hindi dapat maging parang pag-apply para sa atensyon ang pakikipagkilala. Ipinapakita ng Sigo ang mga adultong nasa paligid mo, nagbibigay ng sapat na detalye para magsimula ng tunay na usapan, at hinahayaan ang timing sa inyong dalawa.',
    sections: [
      {
        h: 'Discovery batay sa distansya, hindi popularidad',
        p: 'Mag-browse ng profile ayon sa tantyang distansya at magkakatulad na interes. Walang trending page, follower count o public ranking; ang taong nakikita mo ay hindi nakikipagkarera — malapit lang siya.',
      },
      {
        h: 'Profile na talagang mababasa',
        p: 'Ang mga larawan, maikling bio at interes ay nagbibigay sa iyo ng masasagot. Buksan ang profile bago mag-hello at gamitin ang nabasa mo para magsulat ng unang mensahe na parang tao, hindi template.',
      },
      {
        h: 'Kasama mo ang iyong mga hangganan',
        p: 'Piliin kung sino ang puwedeng mag-message sa iyo, mag-block o mag-report sa ilang tap, at panatilihing pribado ang eksaktong lokasyon. Kung hindi para sa iyo ang usapan, puwede mong tapusin — walang kailangang paliwanag.',
      },
    ],
    faqs: [
      {
        q: 'Sino ang puwedeng gumamit ng Sigo?',
        a: 'Ang Sigo ay para sa mga adultong 18 taong gulang pataas. Kailangan ang age confirmation sa pag-sign up at tinatanggal ang mga account na lumalabag dito.',
      },
      {
        q: 'Makikita ba ng iba ang eksaktong lokasyon ko?',
        a: 'Hindi. Tantyang distansya lang ang ipinapakita ng mga profile. Hindi ibinabahagi ang address at eksaktong posisyon mo sa ibang user.',
      },
      {
        q: 'Kailangan bang magbayad para makakilala ng tao?',
        a: 'Hindi. Libre ang pag-browse, pag-message at pagtawag. Ang coins ay opsyonal na extra para sa virtual gifts.',
      },
    ],
  },
  {
    key: 'fil-video',
    language: 'fil',
    topic: 'video',
    meta: {
      title: 'Video chat sa mga adult na malapit — Sigo',
      description:
        'Magsimula ng video o voice call mula sa chat ng Sigo kapag pareho kayong handa. May in-call chat, translation sa web, at walang tawag mula sa public profile.',
    },
    h1: 'Nagsisimula sa hello ang video chat.',
    intro:
      'Ang tawag ay isang hakbang, hindi obligasyon. Hinahayaan ka ng Sigo na mag-text hangga’t gusto mo, pagkatapos ay lumipat sa voice o video mula sa loob ng chat kapag tama na para sa inyong dalawa.',
    sections: [
      {
        h: 'Nagsisimula ang tawag sa usapan',
        p: 'Walang call button sa public profile. Nagsisimula ang tawag sa loob ng chat na bahagi ka na, sa isang tap. Kung namiss mo o binalewala mo ito, hindi nagtatapos ang usapan.',
      },
      {
        h: 'Pinapanatili ng in-call chat ang konteksto',
        p: 'Habang tumatawag, makakapagpadala ka ng link, detalye o mabilis na "naririnig mo ba ako?" gamit ang in-call chat nang hindi ibinababa ang tawag. Sa web app, may translation din habang tumatawag.',
      },
      {
        h: 'Default ang pahintulot',
        p: 'Puwede mong tanggihan ang tawag, tapusin ito anumang oras, o hilinging mag-text na lang. Walang karapatan ang sinuman sa tawag dahil sumagot ka sa mensahe. Pareho lang ang block at report habang at pagkatapos ng tawag.',
      },
    ],
    faqs: [
      {
        q: 'Puwede bang tumawag nang walang video?',
        a: 'Oo. Sinusuportahan ng Sigo ang voice call bukod sa video, at ikaw ang pipili ng komportable sa iyo.',
      },
      {
        q: 'May dagdag na bayad ba ang video chat?',
        a: 'Wala. Bahagi ng libreng app ang pag-message at pagtawag. Ang coins ay opsyonal at para sa virtual gifts at piling extras.',
      },
      {
        q: 'Puwede ba akong tawagan mula sa profile na hindi ko pa na-message?',
        a: 'Nagsisimula ang tawag sa usapan, hindi sa public profile, kaya hindi ka matatawagan ng taong hindi mo pa nakausap.',
      },
    ],
  },
  {
    key: 'fil-privateMsg',
    language: 'fil',
    topic: 'privateMsg',
    meta: {
      title: 'Sigo private messaging — Larawan, video at group chat nang pribado',
      description:
        'Magpadala ng pribadong mensahe, larawan, video at group chat sa Sigo. Walang public wall, may block at report, at opsyonal na identity verification.',
    },
    h1: 'Pribadong messaging para sa tunay na usapan.',
    intro:
      'Pinapanatili ng Sigo ang iyong mga mensahe, media at group chat sa loob ng usapan. Walang public wall na aalagaan at walang audience na pagtatanghalan — ang mga taong pinili mong kausapin lang.',
    sections: [
      {
        h: 'Nananatili ang media sa chat',
        p: 'Ang mga larawan, video at voice message ay ibinabahagi sa loob ng usapan. Hindi ito naka-post sa public profile o discoverable timeline, at nananatili itong nakakabit sa chat kung saan mo ito ipinadala.',
      },
      {
        h: 'Group chat nang walang public room',
        p: 'Maaari kang magsama ng ilang tao sa isang group conversation nang hindi gumagawa ng public space. Sinusunod ng group chat ang parehong pribadong modelo ng one-to-one na mensahe, kasama ang parehong block at report controls.',
      },
      {
        h: 'Alamin kung sino ang kausap mo',
        p: 'Ang opsyonal na identity verification ay nagbibigay ng badge sa mga verified member, para makita mo kung sino ang nakatapos ng identity check. Senyales ang verification, hindi garantiya — gamitin ang parehong pag-iingat tulad ng kahit saan online.',
      },
    ],
    faqs: [
      {
        q: 'Naka-encrypt ba ang mga mensahe ko?',
        a: 'Gumagamit ang Sigo ng encrypted na koneksyon at access controls para protektahan ang data habang ipinapadala at nakaimbak. Walang end-to-end encryption para sa chat sa ngayon, kaya huwag magbahagi ng password o financial details sa usapan.',
      },
      {
        q: 'Puwede bang mag-delete ng mensahe o usapan?',
        a: 'Pinamamahalaan ng conversation controls ang iyong mga chat, at ang pag-delete ng account ay nag-aalis ng profile at kaugnay na content, alinsunod sa legal retention requirements.',
      },
      {
        q: 'Ano ang nangyayari kapag nag-block ako?',
        a: 'Pinipigilan ng block ang tao na makipag-ugnayan sa iyo at itinatago ang usapan. Maaaring pamahalaan ang mga naka-block na account sa settings.',
      },
    ],
  },

  // ---------------------------------------------------------------- Portuguese (BR)
  {
    key: 'pt-onlineChat',
    language: 'pt',
    topic: 'onlineChat',
    meta: {
      title: 'Sigo chat online — Conversas privadas, com feed opcional',
      description:
        'Converse online com pessoas próximas no Sigo. Conversas privadas, fotos e vídeos, tradução integrada e nenhum mural público. Grátis para maiores de 18 anos.',
    },
    h1: 'Chat online que fica entre vocês dois.',
    intro:
      'O Sigo é uma forma de conhecer adultos próximos que começa pelo texto. Não há linha do tempo pública para performar nem contador de seguidores para perseguir — apenas uma conversa privada que você começa quando quiser e deixa quando não quiser mais.',
    sections: [
      {
        h: 'Comece com uma mensagem, não com uma performance',
        p: 'Abra um perfil, leia o que vocês têm em comum e envie um simples olá. A conversa é privada desde a primeira mensagem. Fotos, vídeos e mensagens de voz ficam dentro do chat, não em um mural público.',
      },
      {
        h: 'A tradução mantém a conversa fluindo',
        p: 'Falando com alguém que usa outro idioma? As mensagens podem ser traduzidas dentro da conversa enquanto o original continua visível. Você confere o sentido antes de responder, sem trocar de aplicativo.',
      },
      {
        h: 'Converse no celular ou no navegador',
        p: 'Entre no iOS, Android ou no app web com a mesma conta. Conversas e moedas ficam sincronizadas, então você pode continuar um chat no notebook sem perder o fio.',
      },
    ],
    faqs: [
      {
        q: 'O chat online do Sigo é gratuito?',
        a: 'Sim. Enviar mensagens e iniciar conversas é gratuito. As moedas são opcionais e usadas apenas para presentes virtuais e extras selecionados.',
      },
      {
        q: 'Posso conversar sem compartilhar minha localização exata?',
        a: 'Sim. A descoberta por proximidade usa distância aproximada, nunca seu endereço ou posição exata. Você pode ajustar as permissões de localização no celular e no app.',
      },
      {
        q: 'O Sigo tem feed público?',
        a: 'Não. O Sigo não tem linha do tempo pública nem contador público de seguidores. Suas mensagens ficam em conversas privadas.',
      },
    ],
  },
  {
    key: 'pt-meet',
    language: 'pt',
    topic: 'meet',
    meta: {
      title: 'Conhecer pessoas novas por perto — Sigo',
      description:
        'Conheça pessoas novas perto de você no Sigo: perfis reais por distância aproximada, conversa privada e no seu ritmo. Somente maiores de 18 anos.',
    },
    h1: 'Conheça pessoas novas por perto, sem barulho.',
    intro:
      'Conhecer alguém não deveria parecer uma candidatura por atenção. O Sigo mostra adultos ao seu redor, oferece detalhes suficientes para começar uma conversa real e deixa o ritmo com vocês dois.',
    sections: [
      {
        h: 'Descoberta por distância, não por popularidade',
        p: 'Explore perfis por distância aproximada e interesses em comum. Não há página de tendências, contador de seguidores ou ranking público: a pessoa que você vê não está competindo por espaço, está apenas perto.',
      },
      {
        h: 'Um perfil que dá para ler',
        p: 'Fotos, uma bio curta e interesses dão algo a que responder. Abra o perfil antes de dizer olá e use o que leu para escrever uma primeira mensagem que soe como pessoa, não como modelo pronto.',
      },
      {
        h: 'Seus limites vão com você',
        p: 'Escolha quem pode mandar mensagem, bloqueie ou denuncie em poucos toques e mantenha sua localização exata privada. Se uma conversa não é para você, encerrá-la é permitido — sem explicações.',
      },
    ],
    faqs: [
      {
        q: 'Quem pode usar o Sigo?',
        a: 'O Sigo é para adultos com 18 anos ou mais. A confirmação de idade é exigida no cadastro e contas que violam essa regra são removidas.',
      },
      {
        q: 'As pessoas verão minha localização exata?',
        a: 'Não. Os perfis mostram apenas uma distância aproximada. Seu endereço e posição exata não são compartilhados com outros usuários.',
      },
      {
        q: 'Preciso pagar para conhecer pessoas?',
        a: 'Não. Explorar, enviar mensagens e chamar é gratuito. As moedas são um extra opcional para presentes virtuais.',
      },
    ],
  },
  {
    key: 'pt-video',
    language: 'pt',
    topic: 'video',
    meta: {
      title: 'Chat de vídeo com adultos por perto — Sigo',
      description:
        'Inicie uma chamada de vídeo ou voz pelo chat do Sigo quando os dois estiverem prontos. Chat durante a chamada, tradução no app web e nenhuma chamada de perfil público.',
    },
    h1: 'O chat de vídeo começa com um olá.',
    intro:
      'Uma chamada é um passo, não uma obrigação. O Sigo permite continuar por texto pelo tempo que quiser e passar para voz ou vídeo de dentro do chat quando fizer sentido para os dois.',
    sections: [
      {
        h: 'As chamadas começam na conversa',
        p: 'Não há botão de chamada em um perfil público. As chamadas começam dentro de um chat do qual você já faz parte, com um toque. Se você perder ou ignorar, a conversa não termina.',
      },
      {
        h: 'O chat da chamada mantém o contexto',
        p: 'Durante uma chamada, o chat interno permite enviar um link, um detalhe ou um rápido "está me ouvindo?" sem desligar. No app web, a tradução também funciona durante a chamada.',
      },
      {
        h: 'Consentimento é o padrão',
        p: 'Você pode recusar uma chamada, encerrar a qualquer momento ou pedir para continuar no texto. Ninguém tem direito a uma chamada porque você respondeu a uma mensagem. Bloquear e denunciar funcionam da mesma forma durante e depois da chamada.',
      },
    ],
    faqs: [
      {
        q: 'Posso fazer chamadas sem vídeo?',
        a: 'Sim. O Sigo oferece chamadas de voz além do vídeo, e você escolhe o que for confortável.',
      },
      {
        q: 'A chamada de vídeo custa extra?',
        a: 'Não. Mensagens e chamadas fazem parte do app gratuito. As moedas são opcionais e usadas para presentes virtuais e extras.',
      },
      {
        q: 'Posso receber chamada de um perfil com quem nunca conversei?',
        a: 'As chamadas começam em uma conversa, não em um perfil público, então ninguém liga para você sem que vocês já tenham conversado.',
      },
    ],
  },
  {
    key: 'pt-privateMsg',
    language: 'pt',
    topic: 'privateMsg',
    meta: {
      title: 'Sigo mensagens privadas — Fotos, vídeos e grupos em privado',
      description:
        'Envie mensagens privadas, fotos, vídeos e chats em grupo no Sigo. Sem mural público, com bloqueio e denúncia, e verificação de identidade opcional.',
    },
    h1: 'Mensagens privadas, feitas para conversas reais.',
    intro:
      'O Sigo mantém suas mensagens, mídias e chats em grupo dentro da conversa. Não há mural público para cuidar nem plateia para performar — apenas as pessoas com quem você escolheu falar.',
    sections: [
      {
        h: 'As mídias ficam no chat',
        p: 'Fotos, vídeos e mensagens de voz são compartilhados dentro da conversa. Não são publicados em um perfil público ou linha do tempo descobrível, e permanecem anexados ao chat onde você os enviou.',
      },
      {
        h: 'Chats em grupo sem sala pública',
        p: 'Você pode reunir algumas pessoas em uma conversa em grupo sem criar um espaço público. Os grupos seguem o mesmo modelo privado das mensagens individuais, com os mesmos controles de bloqueio e denúncia.',
      },
      {
        h: 'Saiba com quem está falando',
        p: 'A verificação de identidade opcional dá um selo aos membros verificados, para você ver quem concluiu a checagem. A verificação é um sinal, não uma garantia — use o mesmo cuidado de qualquer lugar online.',
      },
    ],
    faqs: [
      {
        q: 'Minhas mensagens são criptografadas?',
        a: 'O Sigo usa conexões criptografadas e controles de acesso para proteger dados em trânsito e armazenados. O Sigo ainda não oferece criptografia de ponta a ponta no chat, então nunca compartilhe senhas ou dados financeiros em uma conversa.',
      },
      {
        q: 'Posso apagar uma mensagem ou conversa?',
        a: 'Os controles de conversa permitem gerenciar seus chats, e a exclusão da conta remove seu perfil e o conteúdo associado, sujeito a requisitos legais de retenção.',
      },
      {
        q: 'O que acontece quando eu bloqueio alguém?',
        a: 'O bloqueio impede que a pessoa entre em contato e oculta a conversa. Contas bloqueadas podem ser gerenciadas nas configurações.',
      },
    ],
  },

  // ---------------------------------------------------------------- New app
  // These pages introduce Sigo as a newly launched product. They avoid
  // invented traction, user counts or ratings and describe only features that
  // exist in the app today.
  {
    key: 'en-newApp',
    language: 'en',
    topic: 'newApp',
    slug: 'new-app',
    meta: {
      title: 'Sigo is new — what early members get',
      description:
        'Sigo launched in 2026 as an 18+ social app with an optional feed. See how early members chat privately, translate messages and call only when both want to.',
    },
    h1: 'A new app. A quieter way to meet people.',
    intro:
      'Sigo is a new social discovery app from LITXTECH LTD. It launched in 2026 with a simple idea: let adults meet nearby through private conversation, not a public performance. This page explains what is different, what early members actually get, and how to decide whether Sigo is for you.',
    sections: [
      {
        h: 'What Sigo is — and what it is not',
        p: 'Sigo is a place to discover adults near you, start a private chat and move to a voice or video call only when both people want to. It is chat-first: no follower contest, no swipe game and no ranking of people by popularity, with an optional feed.',
      },
      {
        h: 'Why the first members matter',
        p: 'A new community is quieter. That can be an advantage: conversations are easier to follow, profiles are not buried under years of content, and the people who join early help set the tone. Early members also get a direct line to support and can influence which features ship next.',
      },
      {
        h: 'What you get from day one',
        p: 'A free account, private messaging, photo and video sharing inside chats, built-in translation and optional voice or video calls. The same account works on iOS, Android and the web app. Blocking, reporting and age confirmation are built in from the start.',
      },
    ],
    faqs: [
      {
        q: 'Is Sigo free to use?',
        a: 'Yes. Creating an account, browsing profiles and sending messages are free. Coins are optional and only used for virtual gifts and select extras.',
      },
      {
        q: 'Is Sigo a dating app?',
        a: 'Sigo is a social discovery app for adults 18 and over. Some people look for dates, others for conversation or language practice. There is no swipe mechanic forcing a label on every interaction.',
      },
      {
        q: 'Where can I download Sigo?',
        a: 'Sigo is listed on the App Store and Google Play, and you can also use the web app with the same account. Store availability can vary by country and device.',
      },
    ],
  },
  {
    key: 'es-newApp',
    language: 'es',
    topic: 'newApp',
    slug: 'app-nueva',
    meta: {
      title: 'Sigo es nueva — qué ganas al ser de los primeros',
      description:
        'Sigo llegó en 2026 como una app social 18+ con feed opcional. Descubre cómo los primeros miembros chatean en privado, traducen mensajes y llaman solo cuando ambos quieren.',
    },
    h1: 'Una app nueva. Una forma más tranquila de conocer gente.',
    intro:
      'Sigo es una nueva app de descubrimiento social de LITXTECH LTD. Nació en 2026 con una idea sencilla: que los adultos se conozcan cerca de casa mediante conversaciones privadas, no mediante una actuación pública. Aquí explicamos qué es diferente, qué reciben realmente los primeros miembros y cómo decidir si Sigo es para ti.',
    sections: [
      {
        h: 'Qué es Sigo y qué no es',
        p: 'Sigo sirve para descubrir adultos cerca de ti, iniciar un chat privado y pasar a una llamada de voz o vídeo solo cuando ambos queréis. No es un muro público, un concurso de seguidores ni un juego de deslizar. El feed es opcional y no hay ranking de popularidad.',
      },
      {
        h: 'Por qué importan los primeros miembros',
        p: 'Una comunidad nueva es más tranquila. Eso puede ser una ventaja: las conversaciones se siguen mejor, los perfiles no quedan enterrados bajo años de contenido y quienes llegan antes ayudan a marcar el tono. También tienen contacto directo con soporte y pueden influir en las próximas funciones.',
      },
      {
        h: 'Lo que tienes desde el primer día',
        p: 'Cuenta gratis, mensajería privada, fotos y vídeos dentro del chat, traducción integrada y llamadas de voz o vídeo opcionales. La misma cuenta funciona en iOS, Android y la web. El bloqueo, las denuncias y la confirmación de edad están ahí desde el principio.',
      },
    ],
    faqs: [
      {
        q: '¿Sigo es gratis?',
        a: 'Sí. Crear la cuenta, ver perfiles y enviar mensajes es gratis. Las monedas son opcionales y solo se usan para regalos virtuales y extras concretos.',
      },
      {
        q: '¿Sigo es una app de citas?',
        a: 'Sigo es una app de descubrimiento social para adultos de 18 años o más. Algunas personas buscan citas, otras conversación o practicar idiomas. El feed es opcional y no hay un deslizamiento que etiquete cada interacción.',
      },
      {
        q: '¿Dónde puedo descargar Sigo?',
        a: 'Sigo está en la App Store y en Google Play, y también puedes usar la app web con la misma cuenta. La disponibilidad en las tiendas puede variar según el país y el dispositivo.',
      },
    ],
  },
  {
    key: 'tr-newApp',
    language: 'tr',
    topic: 'newApp',
    slug: 'yeni-uygulama',
    meta: {
      title: 'Yeni Sohbet Uygulaması Sigo — İlk Üyeler Ne Kazanıyor?',
      description:
        'Sigo 2026’da 18+ bir sosyal uygulama olarak yayında. Paylaşım isteğe bağlı; özel sohbet, çeviri ve iki taraf da isterse 1v1 görüntülü arama var.',
    },
    h1: 'Yeni bir uygulama. Daha sakin bir tanışma yolu.',
    intro:
      'Sigo, LITXTECH LTD’nin yeni sosyal keşif uygulaması. 2026’da basit bir fikirle yayına girdi: yetişkinler yakınlarındaki insanlarla sahne almadan, özel sohbet ederek tanışsın. Bu sayfada neyin farklı olduğunu, ilk üyelerin gerçekte ne kazandığını ve Sigo’nun size uygun olup olmadığını anlatıyoruz.',
    sections: [
      {
        h: 'Sigo ne, ne değil?',
        p: 'Sigo yakınınızdaki yetişkinleri keşfetmeniz, özel bir sohbet başlatmanız ve ancak iki taraf da isterse sesli veya görüntülü aramaya geçmeniz için var. Herkese açık bir zaman tüneli, takipçi yarışı veya kaydırma oyunu değil. Duvarda paylaşım ve popülerliğe göre sıralama yok.',
      },
      {
        h: 'İlk üyeler neden önemli?',
        p: 'Yeni bir topluluk daha sakindir. Bu bir avantaj olabilir: sohbetler daha kolay takip edilir, profiller yılların içeriği altında kalmaz ve erken katılanlar ortamın tonunu belirler. İlk üyeler ayrıca doğrudan desteğe ulaşır ve sıradaki özelliklerin seçiminde söz sahibi olur.',
      },
      {
        h: 'İlk günden neler var?',
        p: 'Ücretsiz hesap, özel mesajlaşma, sohbet içinde fotoğraf ve video paylaşımı, yerleşik çeviri ve isteğe bağlı sesli veya görüntülü arama. Aynı hesap iOS, Android ve web uygulamasında çalışır. Engelleme, bildirme ve yaş doğrulaması ilk günden itibaren var.',
      },
    ],
    faqs: [
      {
        q: 'Sigo ücretsiz mi?',
        a: 'Evet. Hesap açmak, profilleri gezmek ve mesaj göndermek ücretsizdir. Coinler isteğe bağlıdır ve yalnızca sanal hediyeler ile seçili ekstralarda kullanılır.',
      },
      {
        q: 'Sigo bir flört uygulaması mı?',
        a: 'Sigo 18 yaş ve üstü yetişkinler için bir sosyal keşif uygulamasıdır. Bazıları flört, bazıları sohbet veya dil pratiği arar. Akış isteğe bağlıdır ve her etkileşime etiket yapıştıran bir kaydırma mekaniği yok.',
      },
      {
        q: 'Sigo’yu nereden indirebilirim?',
        a: 'Sigo App Store ve Google Play’de listeleniyor; aynı hesapla web uygulamasını da kullanabilirsiniz. Mağaza erişilebilirliği ülkeye ve cihaza göre değişebilir.',
      },
    ],
  },
  {
    key: 'ar-newApp',
    language: 'ar',
    topic: 'newApp',
    slug: 'app-jadid',
    meta: {
      title: 'سيغو جديد — ماذا يحصل عليه الأعضاء الأوائل؟',
      description:
        'أطلق سيغو في 2026 كتطبيق اجتماعي للبالغين 18+ بخلاصة اختيارية. تعرّف على مزايا الأعضاء الأوائل: محادثة خاصة، ترجمة فورية، ومكالمة فقط عندما يريد الطرفان.',
    },
    h1: 'تطبيق جديد. طريقة أهدأ للتعرف على الناس.',
    intro:
      'سيغو تطبيق اكتشاف اجتماعي جديد من LITXTECH LTD. انطلق في 2026 بفكرة بسيطة: أن يتعرّف البالغون على من حولهم عبر محادثة خاصة، لا عبر الأداء أمام جمهور. تشرح هذه الصفحة ما المختلف، وما يحصل عليه الأعضاء الأوائل فعلاً، وكيف تقرر إن كان سيغو مناسباً لك.',
    sections: [
      {
        h: 'ما هو سيغو وما ليس هو',
        p: 'سيغو مكان لاكتشاف بالغين قريبين منك، وبدء محادثة خاصة، والانتقال إلى مكالمة صوتية أو مرئية فقط عندما يريد الطرفان ذلك. ليس خطاً زمنياً عاماً، ولا مسابقة متابعين، ولا لعبة سحب. لا يوجد جدار عام ولا ترتيب للأشخاص حسب الشهرة.',
      },
      {
        h: 'لماذا يهم الأعضاء الأوائل؟',
        p: 'المجتمع الجديد أهدأ. وقد يكون ذلك ميزة: المحادثات أسهل في المتابعة، والملفات لا تدفن تحت سنوات من المحتوى، ومن ينضم مبكراً يساعد في تحديد الأجواء. كما يصل الأعضاء الأوائل مباشرة إلى الدعم ويمكنهم التأثير في الميزات القادمة.',
      },
      {
        h: 'ما تحصل عليه من اليوم الأول',
        p: 'حساب مجاني، ورسائل خاصة، ومشاركة صور وفيديو داخل المحادثة، وترجمة مدمجة، ومكالمات صوتية أو مرئية اختيارية. الحساب نفسه يعمل على iOS وAndroid وتطبيق الويب. الحظر والإبلاغ وتأكيد العمر موجودة منذ البداية.',
      },
    ],
    faqs: [
      {
        q: 'هل سيغو مجاني؟',
        a: 'نعم. إنشاء الحساب وتصفح الملفات وإرسال الرسائل مجاني. العملات اختيارية وتُستخدم فقط للهدايا الافتراضية وبعض الإضافات المحددة.',
      },
      {
        q: 'هل سيغو تطبيق مواعدة؟',
        a: 'سيغو تطبيق اكتشاف اجتماعي للبالغين من عمر 18 عاماً وأكثر. بعض الناس يبحثون عن مواعدة، وآخرون عن محادثة أو تدريب على اللغة. الخلاصة اختيارية ولا آلية سحب تفرض تصنيفاً على كل تفاعل.',
      },
      {
        q: 'من أين يمكنني تنزيل سيغو؟',
        a: 'سيغو متاح على App Store وGoogle Play، ويمكنك أيضاً استخدام تطبيق الويب بالحساب نفسه. قد يختلف توفر المتجر حسب البلد والجهاز.',
      },
    ],
  },
  {
    key: 'fil-newApp',
    language: 'fil',
    topic: 'newApp',
    slug: 'bagong-app',
    meta: {
      title: 'Bago ang Sigo — ano ang makuha ng unang miyembro',
      description:
        'Inilunsad ang Sigo noong 2026 bilang 18+ social app na opsyonal ang feed. Alamin ang para sa unang miyembro: pribadong chat, translation, at tawag kung pareho ninyong gusto.',
    },
    h1: 'Bagong app. Mas tahimik na paraan para makilala ang tao.',
    intro:
      'Ang Sigo ay bagong social discovery app mula sa LITXTECH LTD. Inilunsad ito noong 2026 na may simpleng ideya: makilala ng mga adult ang mga tao sa malapit sa pamamagitan ng pribadong usapan, hindi ng pagpapasikat sa publiko. Ipinapaliwanag ng pahinang ito kung ano ang iba, ano ang tunay na nakukuha ng unang miyembro, at paano magpasya kung para sa iyo ang Sigo.',
    sections: [
      {
        h: 'Ano ang Sigo — at ano ito hindi',
        p: 'Ang Sigo ay para sa paghahanap ng mga adult sa malapit, pagsisimula ng pribadong chat, at paglipat sa voice o video call kapag pareho ninyong gusto. Hindi ito public timeline, follower contest o swipe game. Walang public wall at walang ranggo ng tao ayon sa kasikatan.',
      },
      {
        h: 'Bakit mahalaga ang unang miyembro',
        p: 'Mas tahimik ang bagong komunidad. Maaaring ito ay advantage: mas madaling sundan ang usapan, hindi natatabunan ang mga profile ng taon-taon na content, at ang mga maagang sumali ang tumutulong magtakda ng tono. May direktang ugnayan din sila sa support at nakakaimpluwensya sa susunod na feature.',
      },
      {
        h: 'Ano ang mayroon ka mula unang araw',
        p: 'Libreng account, pribadong mensahe, pagbabahagi ng larawan at video sa loob ng chat, built-in na translation, at opsyonal na voice o video call. Gumagana ang parehong account sa iOS, Android at web app. Nandiyan mula sa simula ang block, report at age confirmation.',
      },
    ],
    faqs: [
      {
        q: 'Libre ba ang Sigo?',
        a: 'Oo. Libre ang paggawa ng account, pagtingin sa mga profile at pagpapadala ng mensahe. Opsyonal ang coins at para lamang sa virtual gifts at piling extras.',
      },
      {
        q: 'Dating app ba ang Sigo?',
        a: 'Ang Sigo ay social discovery app para sa mga adult na 18 pataas. May naghahanap ng date, may naghahanap ng usapan o language practice. Opsyonal ang feed, walang swipe mechanic na naglalagay ng label sa bawat interaksyon.',
      },
      {
        q: 'Saan ko maida-download ang Sigo?',
        a: 'Nasa App Store at Google Play ang Sigo, at magagamit mo rin ang web app sa parehong account. Maaaring mag-iba ang availability sa store depende sa bansa at device.',
      },
    ],
  },
  {
    key: 'pt-newApp',
    language: 'pt',
    topic: 'newApp',
    slug: 'app-novo',
    meta: {
      title: 'O Sigo é novo — o que os primeiros membros ganham',
      description:
        'O Sigo chegou em 2026 como um app social 18+ com feed opcional. Veja o que os primeiros membros ganham: chat privado, tradução de mensagens e chamadas só quando os dois querem.',
    },
    h1: 'Um app novo. Um jeito mais tranquilo de conhecer gente.',
    intro:
      'O Sigo é um novo app de descoberta social da LITXTECH LTD. Chegou em 2026 com uma ideia simples: adultos conhecem pessoas por perto por meio de conversas privadas, não de uma performance pública. Esta página explica o que é diferente, o que os primeiros membros realmente ganham e como decidir se o Sigo é para você.',
    sections: [
      {
        h: 'O que o Sigo é — e o que não é',
        p: 'O Sigo serve para descobrir adultos perto de você, começar um chat privado e passar para uma chamada de voz ou vídeo só quando os dois quiserem. Não é uma linha do tempo pública, um concurso de seguidores nem um jogo de deslizar. Não há mural público nem ranking de popularidade.',
      },
      {
        h: 'Por que os primeiros membros importam',
        p: 'Uma comunidade nova é mais tranquila. Isso pode ser uma vantagem: as conversas são mais fáceis de acompanhar, os perfis não ficam enterrados sob anos de conteúdo e quem chega cedo ajuda a definir o tom. Os primeiros membros também falam direto com o suporte e influenciam os próximos recursos.',
      },
      {
        h: 'O que você tem desde o primeiro dia',
        p: 'Conta grátis, mensagens privadas, fotos e vídeos dentro do chat, tradução integrada e chamadas de voz ou vídeo opcionais. A mesma conta funciona no iOS, Android e na web. Bloqueio, denúncia e confirmação de idade existem desde o início.',
      },
    ],
    faqs: [
      {
        q: 'O Sigo é grátis?',
        a: 'Sim. Criar a conta, ver perfis e enviar mensagens é grátis. As moedas são opcionais e servem apenas para presentes virtuais e extras específicos.',
      },
      {
        q: 'O Sigo é um app de namoro?',
        a: 'O Sigo é um app de descoberta social para adultos de 18 anos ou mais. Algumas pessoas procuram namoro, outras conversa ou prática de idiomas. O feed é opcional e não há um deslizar que rotule cada interação.',
      },
      {
        q: 'Onde posso baixar o Sigo?',
        a: 'O Sigo está na App Store e no Google Play, e você também pode usar o app web com a mesma conta. A disponibilidade nas lojas pode variar conforme o país e o dispositivo.',
      },
    ],
  },

  // ------------------------------------------------------------ Agency program
  // Introduces the Global Agency Program. Copy states only what the product and
  // policy actually do: referral attribution, creator management, server-side
  // commission, verified payouts and compliance review. No earnings promises.
  {
    key: 'en-agency',
    language: 'en',
    topic: 'agency',
    meta: {
      title: 'Sigo Agency Program — Video Chat, Build a Team, Earn Commission',
      description:
        'Apply to the Sigo Global Agency Program: referral codes, creator teams, server-calculated commissions, verified payouts and clear rules. 18+.',
    },
    h1: 'Grow Sigo with people, not tricks.',
    intro:
      'The Sigo Global Agency Program is for businesses and individuals who help adults discover Sigo or represent creators on the platform. Referral codes, attribution, commission plans and payouts all run on one audited system, so what you earn is calculated by the server and visible to you.',
    sections: [
      {
        h: 'Two ways to work with Sigo',
        p: 'User-acquisition agencies promote Sigo through approved referral codes and campaigns and earn commission on eligible, verified conversions. Creator-management agencies invite adult creators, manage their profiles and share in the creator’s eligible revenue under an approved plan. Both models use the same permission, verification and payout infrastructure.',
      },
      {
        h: 'Commission you can check',
        p: 'Every commission is calculated on the server from an approved plan and recorded transactions. Rates can vary by country, currency, campaign, representative, creator and revenue type, but they are never hardcoded in the app or agreed only in chat. The ledger is append-only: refunds, chargebacks and corrections appear as new entries instead of rewriting history.',
      },
      {
        h: 'Verification, payouts and rules',
        p: 'Agencies verify their business and payout details before earning or withdrawing. A payout request reserves the amount and is reviewed by finance; it is marked paid only when the payment is actually made. Fake accounts, bots, undisclosed paid sign-ups, spam and targeting minors are prohibited, and serious violations can end participation.',
      },
      {
        h: 'Platform support when an agency moves in bulk',
        p: 'An agency moving a team or creator roster to Sigo can request operational onboarding under the written agency agreement: launch calls, verification help, referral-code and campaign setup, creator-management orientation and payout walkthroughs. It is setup support, not a guaranteed cash bonus or income promise.',
      },
    ],
    faqs: [
      {
        q: 'Who can apply to the Sigo Agency Program?',
        a: 'Businesses or individuals who can legally operate in their country and can complete verification, including at least one verified owner. Approval is discretionary, and agencies must follow advertising, consumer-protection, sanctions and anti-fraud laws.',
      },
      {
        q: 'How is agency commission calculated?',
        a: 'From server-side commission plans applied to recorded, eligible transactions. A plan defines the method and rate for each segment, and changes are not applied retroactively. Screenshots or verbal promises do not change a plan.',
      },
      {
        q: 'How do agency payouts work?',
        a: 'Verified agencies request a payout to a verified destination. The request reserves the amount, finance reviews it, and it is marked paid only after the payment is made and recorded. Supported methods, minimums and currencies vary by country.',
      },
    ],
  },
  {
    key: 'tr-agency',
    language: 'tr',
    topic: 'agency',
    meta: {
      title: 'Sigo Ajans Programı — Görüntülü Sohbet, Ekip Kur, Komisyon Al',
      description:
        'Görüntülü sohbet ajanslığı başvurusu: referans kodları, içerik üretici ekibi, sunucuda hesaplanan komisyon ve banka hesabına yapılan doğrulanmış ödemeler. 18+.',
    },
    h1: 'Sigo’yu insanlarla büyüt, kısayollarla değil.',
    intro:
      'Sigo Global Ajans Programı, yetişkinlerin Sigo’yu keşfetmesine yardımcı olan veya platformdaki içerik üreticilerini temsil eden işletmeler ve kişiler içindir. Referans kodları, atıf, komisyon planları ve ödemeler tek bir denetlenebilir sistemde çalışır; kazancın sunucuda hesaplanır ve sana gösterilir.',
    sections: [
      {
        h: 'Sigo ile çalışmanın iki yolu',
        p: 'Kullanıcı kazanım ajansları, onaylı referans kodları ve kampanyalarla Sigo’yu tanıtır ve uygun, doğrulanmış dönüşümlerden komisyon kazanır. İçerik üretici yönetimi ajansları yetişkin üreticileri davet eder, profillerini yönetir ve onaylı plan kapsamında üreticinin uygun gelirinden pay alır. İki model de aynı yetki, doğrulama ve ödeme altyapısını kullanır.',
      },
      {
        h: 'Kontrol edebileceğin komisyon',
        p: 'Her komisyon, onaylı bir plan ve kayıtlı işlemler üzerinden sunucuda hesaplanır. Oranlar ülkeye, para birimine, kampanyaya, temsilciye, üreticiye ve gelir türüne göre değişebilir; ancak uygulamada sabit kodlanmaz ve yalnızca sohbette kararlaştırılmaz. Defter yalnızca ekleme yapılarak tutulur: iadeler, ters ibrazlar ve düzeltmeler geçmişi yeniden yazmak yerine yeni kayıt olarak görünür.',
      },
      {
        h: 'Doğrulama, ödemeler ve kurallar',
        p: 'Ajanslar kazanmadan veya para çekmeden önce işletme ve ödeme bilgilerini doğrular. Ödeme talebi tutarı rezerve eder ve finans ekibi tarafından incelenir; ödeme ancak gerçekten yapıldığında ödendi olarak işaretlenir. Sahte hesaplar, botlar, açıklanmayan ücretli kayıtlar, spam ve reşit olmayanları hedeflemek yasaktır; ciddi ihlaller katılımı sona erdirebilir.',
      },
      {
        h: 'Ajansını toplu taşıyana platform desteği',
        p: 'Ekibini ve üretici listesini toplu olarak Sigo\'ya taşıyan ajans; yazılı ajans sözleşmesinde tanımlanan kapsamda açılış görüşmeleri, doğrulama yardımı, referans kodu ve kampanya kurulumu, üretici yönetimi oryantasyonu ve ödeme süreci rehberliği talep edebilir. Bu operasyonel kurulum desteğidir; nakit bonus veya kazanç garantisi değildir.',
      },
    ],
    faqs: [
      {
        q: 'Sigo Ajans Programı’na kimler başvurabilir?',
        a: 'Ülkesinde yasal olarak faaliyet gösterebilen ve doğrulamayı tamamlayabilen işletmeler veya kişiler; en az bir doğrulanmış sahip gerekir. Onay takdire bağlıdır ve ajanslar reklam, tüketici koruma, yaptırım ve dolandırıcılıkla mücadele yasalarına uymalıdır.',
      },
      {
        q: 'Ajans komisyonu nasıl hesaplanır?',
        a: 'Kayıtlı ve uygun işlemlere uygulanan sunucu tarafındaki komisyon planlarıyla. Plan her segment için yöntemi ve oranı belirler; değişiklikler geriye dönük uygulanmaz. Ekran görüntüleri veya sözlü vaatler planı değiştirmez.',
      },
      {
        q: 'Ajans ödemeleri nasıl işler?',
        a: 'Doğrulanmış ajanslar, doğrulanmış bir hedefe ödeme talep eder. Talep tutarı rezerve eder, finans ekibi inceler ve ödeme ancak yapılıp kaydedildikten sonra ödendi olarak işaretlenir. Desteklenen yöntemler, alt limitler ve para birimleri ülkeye göre değişir.',
      },
    ],
  },
  {
    key: 'es-agency',
    language: 'es',
    topic: 'agency',
    meta: {
      title: 'Programa de Agencias de Sigo — Crece con Sigo y gana con transparencia',
      description:
        'Solicita el Programa Global de Agencias de Sigo: códigos de referido, gestión de creadores, comisiones calculadas en el servidor, pagos verificados y reglas claras.',
    },
    h1: 'Haz crecer Sigo con personas, no con atajos.',
    intro:
      'El Programa Global de Agencias de Sigo es para empresas y personas que ayudan a adultos a descubrir Sigo o que representan a creadores en la plataforma. Los códigos de referido, la atribución, los planes de comisión y los pagos funcionan en un mismo sistema auditado: lo que ganas lo calcula el servidor y puedes verlo.',
    sections: [
      {
        h: 'Dos formas de trabajar con Sigo',
        p: 'Las agencias de adquisición de usuarios promocionan Sigo con códigos de referido y campañas aprobadas, y ganan comisión por conversiones válidas y verificadas. Las agencias de gestión de creadores invitan a creadores adultos, gestionan sus perfiles y comparten los ingresos válidos del creador según un plan aprobado. Ambos modelos usan la misma infraestructura de permisos, verificación y pagos.',
      },
      {
        h: 'Comisiones que puedes comprobar',
        p: 'Cada comisión se calcula en el servidor a partir de un plan aprobado y de transacciones registradas. Las tarifas pueden variar por país, moneda, campaña, representante, creador y tipo de ingreso, pero nunca están fijadas en la app ni se acuerdan solo por chat. El libro es de solo anexado: reembolsos, contracargos y correcciones aparecen como nuevos asientos en lugar de reescribir el historial.',
      },
      {
        h: 'Verificación, pagos y reglas',
        p: 'Las agencias verifican su negocio y sus datos de pago antes de ganar o retirar. Una solicitud de pago reserva el importe y la revisa el equipo financiero; solo se marca como pagada cuando el pago se realiza de verdad. Se prohíben las cuentas falsas, los bots, los registros pagados sin revelarlo, el spam y dirigirse a menores, y las infracciones graves pueden terminar la participación.',
      },
      {
        h: 'Apoyo de la plataforma al trasladar una agencia',
        p: 'Una agencia que traslada un equipo o cartera de creadores a Sigo puede solicitar acompañamiento operativo según el contrato escrito: reunión de inicio, ayuda con la verificación, configuración de códigos y campañas, orientación de gestión de creadores y explicación del proceso de pago. Es apoyo de puesta en marcha, no un bono garantizado ni promesa de ingresos.',
      },
    ],
    faqs: [
      {
        q: '¿Quién puede solicitar el Programa de Agencias?',
        a: 'Empresas o personas que puedan operar legalmente en su país y completar la verificación, incluido al menos un propietario verificado. La aprobación es discrecional y las agencias deben cumplir las leyes de publicidad, protección al consumidor, sanciones y antifraude.',
      },
      {
        q: '¿Cómo se calcula la comisión de una agencia?',
        a: 'Con planes de comisión del servidor aplicados a transacciones registradas y válidas. El plan define el método y la tarifa de cada segmento, y los cambios no se aplican de forma retroactiva. Las capturas o promesas verbales no modifican un plan.',
      },
      {
        q: '¿Cómo funcionan los pagos a agencias?',
        a: 'Las agencias verificadas solicitan un pago a un destino verificado. La solicitud reserva el importe, el equipo financiero la revisa y solo se marca pagada cuando el pago se realiza y se registra. Los métodos, mínimos y monedas disponibles varían según el país.',
      },
    ],
  },
  {
    key: 'ar-agency',
    language: 'ar',
    topic: 'agency',
    meta: {
      title: 'برنامج الوكالات في سيغو — نمِّ سيغو واكسب بعمولة شفافة',
      description:
        'قدّم إلى البرنامج العالمي للوكالات في سيغو: رموز إحالة، وإدارة المبدعين، وعمولات تُحسب على الخادم، ومدفوعات موثّقة، وقواعد امتثال واضحة.',
    },
    h1: 'نمِّ سيغو بالأشخاص، لا بالحيل.',
    intro:
      'البرنامج العالمي للوكالات في سيغو مخصص للشركات والأفراد الذين يساعدون البالغين على اكتشاف سيغو أو يمثلون المبدعين على المنصة. رموز الإحالة والإسناد وخطط العمولة والمدفوعات تعمل كلها في نظام واحد قابل للتدقيق، لذا يُحسب ما تكسبه على الخادم ويمكنك رؤيته.',
    sections: [
      {
        h: 'طريقتان للعمل مع سيغو',
        p: 'وكالات جذب المستخدمين تروّج لسيغو عبر رموز إحالة وحملات معتمدة، وتكسب عمولة على التحويلات المؤهلة والموثّقة. ووكالات إدارة المبدعين تدعو مبدعين بالغين، وتدير ملفاتهم، وتشارك في إيرادات المبدع المؤهلة وفق خطة معتمدة. يستخدم النموذجان البنية ذاتها للأذونات والتحقق والمدفوعات.',
      },
      {
        h: 'عمولة يمكنك التحقق منها',
        p: 'تُحسب كل عمولة على الخادم انطلاقًا من خطة معتمدة ومعاملات مسجّلة. قد تختلف النسب حسب البلد والعملة والحملة والمندوب والمبدع ونوع الإيراد، لكنها لا تُثبَّت أبدًا داخل التطبيق ولا تُتفق عليها في المحادثة وحدها. الدفتر يُضاف إليه فقط: الاستردادات والمرتجعات والتصحيحات تظهر كقيود جديدة بدل إعادة كتابة السجل.',
      },
      {
        h: 'التحقق والمدفوعات والقواعد',
        p: 'تتحقق الوكالات من نشاطها التجاري وبيانات الدفع قبل الكسب أو السحب. طلب الدفع يحجز المبلغ ويراجعه فريق المالية، ولا يُعلَّم الطلب مدفوعًا إلا عندما يُنفَّذ الدفع فعليًا. يُحظر إنشاء حسابات وهمية أو استخدام الروبوتات أو مكافآت تسجيل غير معلنة أو البريد المزعج أو استهداف القُصّر، وقد تؤدي المخالفات الجسيمة إلى إنهاء المشاركة.',
      },
      {
        h: 'دعم المنصة عند نقل الوكالة جماعياً',
        p: 'يمكن للوكالة التي تنقل فريقاً أو قائمة منشئين إلى Sigo طلب دعم تشغيلي وفق عقد الوكالة المكتوب: اجتماع انطلاق، مساعدة في التحقق، إعداد رموز الإحالة والحملات، إرشاد لإدارة المنشئين وشرح مسار الدفع. هذا دعم إعداد وتوجيه وليس مكافأة نقدية مضمونة أو وعداً بالدخل.',
      },
    ],
    faqs: [
      {
        q: 'من يمكنه التقديم إلى برنامج الوكالات؟',
        a: 'الشركات أو الأفراد القادرون على العمل قانونيًا في بلدهم وإكمال التحقق، بما في ذلك مالك موثّق واحد على الأقل. الموافقة تقديرية، ويجب على الوكالات الالتزام بقوانين الإعلان وحماية المستهلك والعقوبات ومكافحة الاحتيال.',
      },
      {
        q: 'كيف تُحسب عمولة الوكالة؟',
        a: 'عبر خطط عمولة على الخادم تُطبَّق على معاملات مسجّلة ومؤهلة. تحدد الخطة الطريقة والنسبة لكل شريحة، ولا تُطبَّق التغييرات بأثر رجعي. لقطات الشاشة أو الوعود الشفهية لا تغيّر الخطة.',
      },
      {
        q: 'كيف تعمل مدفوعات الوكالات؟',
        a: 'تطلب الوكالات الموثّقة دفعًا إلى وجهة موثّقة. يحجز الطلب المبلغ، ويراجعه فريق المالية، ولا يُعلَّم مدفوعًا إلا بعد تنفيذ الدفع وتسجيله. تختلف الطرق والحدود الأدنى والعملات المدعومة حسب البلد.',
      },
    ],
  },
  {
    key: 'fil-agency',
    language: 'fil',
    topic: 'agency',
    meta: {
      title: 'Sigo Agency Program — Palaguin ang Sigo, kumita nang transparent',
      description:
        'Mag-apply sa Sigo Global Agency Program: referral codes, pamamahala ng creator, komisyong kinalkula sa server, verified na payout at malinaw na patakaran.',
    },
    h1: 'Palaguin ang Sigo sa pamamagitan ng tao, hindi ng pakulo.',
    intro:
      'Ang Sigo Global Agency Program ay para sa mga negosyo at indibidwal na tumutulong sa mga adult na matuklasan ang Sigo o kumakatawan sa mga creator sa platform. Ang referral codes, attribution, commission plans at payouts ay tumatakbo sa isang audited na sistema, kaya ang kinikita mo ay kinalkula ng server at nakikita mo.',
    sections: [
      {
        h: 'Dalawang paraan ng pakikipagtulungan sa Sigo',
        p: 'Ang user-acquisition agencies ay nagpo-promote ng Sigo gamit ang aprubadong referral codes at campaigns, at kumikita ng komisyon sa eligible at verified na conversion. Ang creator-management agencies ay nag-iimbita ng adult creators, namamahala ng kanilang profile at nakakakuha ng bahagi sa eligible na kita ng creator sa ilalim ng aprubadong plan. Pareho silang gumagamit ng isang infrastructure para sa permission, verification at payout.',
      },
      {
        h: 'Komisyong maaari mong i-check',
        p: 'Bawat komisyon ay kinalkula sa server mula sa aprubadong plan at naka-record na transaksyon. Maaaring mag-iba ang rate ayon sa bansa, currency, campaign, representative, creator at uri ng kita, pero hindi ito hardcoded sa app o napagkasunduan lang sa chat. Append-only ang ledger: lumalabas ang refunds, chargebacks at correction bilang bagong entry sa halip na baguhin ang history.',
      },
      {
        h: 'Verification, payouts at patakaran',
        p: 'Nagpapa-verify ang mga agency ng negosyo at payout details bago kumita o mag-withdraw. Nire-reserve ng payout request ang halaga at sinusuri ng finance; minamarkahan lang itong bayad kapag totoong naipadala ang payment. Ipinagbabawal ang pekeng account, bot, hindi isinasaad na bayad para sa sign-up, spam at pag-target sa mga menor de edad, at maaaring tapusin ng malubhang paglabag ang partisipasyon.',
      },
      {
        h: 'Suporta ng platform sa agency na lumilipat nang buo',
        p: 'Ang agency na inililipat ang team o roster ng creator sa Sigo ay maaaring humiling ng operational onboarding ayon sa written agency agreement: launch call, tulong sa verification, setup ng referral code at campaign, orientation sa creator management at payout walkthrough. Ito ay setup support, hindi guaranteed cash bonus o pangako ng kita.',
      },
    ],
    faqs: [
      {
        q: 'Sino ang puwedeng mag-apply sa Sigo Agency Program?',
        a: 'Mga negosyo o indibidwal na legal na makakapag-operate sa kanilang bansa at makakumpleto ng verification, kasama ang hindi bababa sa isang verified owner. Discretionary ang approval, at dapat sumunod ang mga agency sa advertising, consumer-protection, sanctions at anti-fraud laws.',
      },
      {
        q: 'Paano kinalkula ang komisyon ng agency?',
        a: 'Mula sa server-side commission plans na inilalapat sa naka-record at eligible na transaksyon. Tinutukoy ng plan ang method at rate para sa bawat segment, at hindi retroactive ang mga pagbabago. Hindi binabago ng screenshot o verbal na pangako ang isang plan.',
      },
      {
        q: 'Paano gumagana ang payout ng agency?',
        a: 'Ang verified na agency ay humihiling ng payout sa verified na destinasyon. Nire-reserve ng request ang halaga, sinusuri ito ng finance, at minamarkahan lang na bayad kapag naipadala at na-record ang payment. Nag-iiba ang supported na method, minimum at currency ayon sa bansa.',
      },
    ],
  },
  {
    key: 'pt-agency',
    language: 'pt',
    topic: 'agency',
    meta: {
      title: 'Programa de Agências do Sigo — Cresça com o Sigo e ganhe com transparência',
      description:
        'Candidate-se ao Programa Global de Agências do Sigo: códigos de indicação, gestão de criadores, comissões calculadas no servidor, pagamentos verificados e regras claras.',
    },
    h1: 'Faça o Sigo crescer com pessoas, não com atalhos.',
    intro:
      'O Programa Global de Agências do Sigo é para empresas e pessoas que ajudam adultos a descobrir o Sigo ou que representam criadores na plataforma. Códigos de indicação, atribuição, planos de comissão e pagamentos funcionam em um único sistema auditado, então o que você ganha é calculado pelo servidor e fica visível para você.',
    sections: [
      {
        h: 'Duas formas de trabalhar com o Sigo',
        p: 'Agências de aquisição de usuários promovem o Sigo com códigos de indicação e campanhas aprovadas e ganham comissão em conversões elegíveis e verificadas. Agências de gestão de criadores convidam criadores adultos, gerenciam seus perfis e participam da receita elegível do criador conforme um plano aprovado. Os dois modelos usam a mesma infraestrutura de permissões, verificação e pagamentos.',
      },
      {
        h: 'Comissão que você pode conferir',
        p: 'Cada comissão é calculada no servidor a partir de um plano aprovado e de transações registradas. As taxas podem variar por país, moeda, campanha, representante, criador e tipo de receita, mas nunca são fixadas no app nem combinadas apenas no chat. O livro é somente de acréscimo: estornos, contestações e correções aparecem como novos lançamentos em vez de reescrever o histórico.',
      },
      {
        h: 'Verificação, pagamentos e regras',
        p: 'As agências verificam o negócio e os dados de pagamento antes de ganhar ou sacar. Um pedido de pagamento reserva o valor e é revisado pelo financeiro; ele só é marcado como pago quando o pagamento é realmente feito. Contas falsas, bots, cadastros pagos sem divulgação, spam e atingir menores são proibidos, e violações graves podem encerrar a participação.',
      },
      {
        h: 'Suporte da plataforma na migração em bloco de uma agência',
        p: 'Uma agência que migra equipe ou carteira de criadores para o Sigo pode solicitar suporte operacional conforme o contrato escrito: reunião inicial, ajuda na verificação, configuração de códigos e campanhas, orientação de gestão de criadores e explicação do processo de pagamento. É apoio de implantação, não bônus garantido nem promessa de renda.',
      },
    ],
    faqs: [
      {
        q: 'Quem pode se candidatar ao Programa de Agências?',
        a: 'Empresas ou pessoas que possam operar legalmente no seu país e concluir a verificação, incluindo pelo menos um proprietário verificado. A aprovação é discricionária, e as agências devem cumprir leis de publicidade, defesa do consumidor, sanções e antifraude.',
      },
      {
        q: 'Como a comissão da agência é calculada?',
        a: 'Por planos de comissão do servidor aplicados a transações registradas e elegíveis. O plano define o método e a taxa de cada segmento, e as mudanças não são retroativas. Capturas de tela ou promessas verbais não alteram um plano.',
      },
      {
        q: 'Como funcionam os pagamentos às agências?',
        a: 'Agências verificadas solicitam um pagamento para um destino verificado. O pedido reserva o valor, o financeiro revisa e ele só é marcado como pago depois que o pagamento é feito e registrado. Métodos, mínimos e moedas disponíveis variam conforme o país.',
      },
    ],
  },
  ...VIDEO_CHAT_LANDINGS,
  ...NIGHT_CHAT_LANDINGS,
  ...NIGHT_CHAT_EXTRA_LANDINGS,
  ...ALTERNATIVE_LANDINGS,
  ...FLIRT_CHAT_LANDINGS,
  ...INTIMATE_CHAT_LANDINGS,
  ...SIGO_HUB_LANDINGS,
  ...BRAND_LANDINGS,
  ...WORLD_LANDINGS,
  ...EARN_LANDINGS,
  ...INVITE_LANDINGS,
  ...AGENCY_EXTRA_LANDINGS,
  ...COMPETITOR_ALT_LANDINGS,
  ...BRAND_EXTRA_LANDINGS,
  ...BEST_VIDEO_APP_LANDINGS,
  ...GLOBAL_VIDEO_LANDINGS,
  ...STRANGERS_LANDINGS,
  ...FREE_VIDEO_LANDINGS,
  ...VS_COMPETITOR_LANDINGS,
  ...CALL_EXTRA_LANDINGS,
  ...LANG_GAP_LANDINGS,
  ...GROWTH_CALL_LANDINGS,
  ...LIVE_LANDINGS,
  ...MONEY_LANDINGS,
  ...WORLD_HEART_LANDINGS,
  ...SEARCH_VARIANTS_LANDINGS,
  ...NIGHT_VIDEO_LANDINGS,
  ...THEMATIC_LANDINGS,
  ...HELP_LANDINGS,
  ...NO_REG_LANDINGS,
  ...GLOBAL_COUNTRY_TOPICS.flatMap((topic) => globalCountryLanding(topic)),
  ...COIN_LANDINGS,
  ...WOMEN_ES_LANDINGS,
  ...WOMEN_EN_LANDINGS,
  ...WOMEN_FIL_LANDINGS,
  ...WOMEN_MA_LANDINGS,
  ...(WOMEN_EARN_LIVE ? WOMEN_EARN_LANDINGS : []),
  ...WOMEN_WORLD_LANDINGS,
  ...WOMEN_EDITORIAL_LANDINGS,
  ...WOMEN_VE_EARN_LANDINGS,
  ...LANGUAGE_PRACTICE_LANDINGS,
  ...HOBBY_LANDINGS,
  ...MISSING_ALTERNATIVE_LANDINGS,
  ...VIP_LANDINGS,
  ...DATING_ALT_LANDINGS,
  ...RELATIONSHIP_LANDINGS,
  ...MESSAGING_ALT_LANDINGS,
  ...SOCIAL_ALT_LANDINGS,
  ...PRIVACY_LANDINGS,
  ...IDENTITY_GUIDE_LANDINGS,
  ...IDENTITY_COUNTRY_LANDINGS,
];

for (const page of LANDINGS) {
  const lang = getLanguage(page.language);
  if (!page.slug) page.slug = lang?.slugs?.[page.topic] ?? page.topic;
}

// ---------------------------------------------------------------------------
// Brand hub wiring (/{language}/sigo/)
//
// The hub is the entity page for the bare word "Sigo". It links out to the
// brand-intent pages that answer the follow-up questions in the same language,
// and each of those pages hands an anchor back to the hub so the cluster is
// reciprocal rather than a one-way fan. Brand pages pass the bare "Sigo"
// anchor, the how-to guides pass the local "what is Sigo" question.
// ---------------------------------------------------------------------------
const HUB_RETURN_LABEL = {
  brand: 'brand',
  sigoBrand: 'brand',
  sigoChat: 'brand',
  whySigo: 'brand',
  sigoTrust: 'brand',
  sigoFree: 'brand',
  sigoWiki: 'brand',
  vsSugo: 'brand',
  sugoAlt: 'brand',
  webChat: 'brand',
  videoCallSigo: 'brand',
  howToUseSigo: 'what',
  howToCallSigo: 'what',
  howToTranslateSigo: 'what',
  howToBuyCoins: 'what',
  safetyCenter: 'what',
  liveRooms: 'brand',
  goLive: 'brand',
};

const landingByTopic = (language, topic) =>
  LANDINGS.find((page) => page.language === language && page.topic === topic) || null;

for (const hub of LANDINGS) {
  if (hub.topic !== SIGO_HUB_TOPIC) continue;
  const labels = SIGO_HUB_LINK_LABELS[hub.language] || {};
  hub.links = SIGO_HUB_LINK_TOPICS.map(([topic, labelKey]) => {
    const target = landingByTopic(hub.language, topic);
    if (!target || !labels[labelKey]) return null;
    return { href: `/${hub.language}/${target.slug}/`, label: labels[labelKey] };
  }).filter(Boolean);
}

for (const page of LANDINGS) {
  const labelKey = HUB_RETURN_LABEL[page.topic];
  if (!labelKey) continue;
  const hub = landingByTopic(page.language, SIGO_HUB_TOPIC);
  const label = SIGO_HUB_NAV[page.language]?.[labelKey];
  if (!hub || !label) continue;
  const href = `/${page.language}/${hub.slug}/`;
  page.links = Array.isArray(page.links) ? page.links : [];
  if (page.links.some((link) => link.href === href)) continue;
  page.links.unshift({ href, label });
}

// ---------------------------------------------------------------------------
// Live rooms cluster wiring
//
// landings-live.mjs answers two searches that bring people to Sigo: "live video
// chat rooms" and "how to go live and earn". The 24 pages were built as
// standalone answers, which left them as crawl islands — nothing but their own
// language sibling mentioned the slugs, so a crawler only meets them in the XML
// sitemap. This block hangs the cluster on the pages that already carry traffic
// (the brand hub, the existing call and earning pages) and gives every live page
// outbound links so the crawl does not stop there.
// ---------------------------------------------------------------------------
const LIVE_LINK_LABELS = {
  en: { rooms: 'Live video chat rooms', live: 'Go live and earn' },
  tr: { rooms: 'Canlı yayın odaları', live: 'Canlı yayına geç, kazan' },
  es: { rooms: 'Salas de vídeo en directo', live: 'Haz un directo y gana' },
  ar: { rooms: 'غرف بث فيديو مباشرة', live: 'أبث مباشرة واربح' },
  pt: { rooms: 'Salas de vídeo ao vivo', live: 'Faça uma live e ganhe' },
  fil: { rooms: 'Live video chat rooms', live: 'Mag-live at kumita' },
  id: { rooms: 'Ruang video live', live: 'Mulai live, mulai earning' },
  ru: { rooms: 'Комнаты прямых эфиров', live: 'Эфиры и заработок' },
  th: { rooms: 'ห้องวิดีโอไลฟ์สด', live: 'เปิดไลฟ์แล้วรับรางวัล' },
  ms: { rooms: 'Bilik video langsung', live: 'Buat live dan jana' },
  de: { rooms: 'Live-Video-Räume', live: 'Live gehen und verdienen' },
  fr: { rooms: 'Salons vidéo en direct', live: 'Lancer un direct et gagner' },
};

// For each live topic, the established pages in the same language that hand an
// anchor over. The first list is the room-browsing intent, the second the
// monetisation intent, so the two pages are fed from different clusters.
const LIVE_INBOUND_TOPICS = {
  liveRooms: ['liveCall', 'safeVideoChat', 'freeVideo', 'bigoAlt', 'sugoChat', 'video', 'onlineChat'],
  goLive: ['earn', 'bestVideoApps', 'howToBuyCoins', 'sigoWiki', 'globalVideo', 'voiceCall'],
};

// Pages the live cluster reads on to, in preference order.
const LIVE_OUTBOUND_TOPICS = ['sigoHub', 'liveCall', 'freeVideo', 'earn', 'safetyCenter', 'nearbyChat'];

// Page titles on this site are "keyword phrase: supporting clause". Only the
// leading phrase makes a natural anchor, so the outbound labels are trimmed to
// it and capped rather than pasting a whole heading into the related-links row.
const anchorFromHeading = (text) => String(text || '').split(/[:|(—–-]/)[0].trim().replace(/[.,;:!?]+$/, '').slice(0, 48);

for (const [topic, inboundList] of Object.entries(LIVE_INBOUND_TOPICS)) {
  for (const page of LIVE_LANDINGS.filter((p) => p.topic === topic)) {
    const labels = LIVE_LINK_LABELS[page.language];
    if (!labels) continue;
    page.links = Array.isArray(page.links) ? page.links : [];
    const known = new Set(page.links.map((link) => link.href));
    const siblingTopic = topic === 'liveRooms' ? 'goLive' : 'liveRooms';
    const sibling = landingByTopic(page.language, siblingTopic);
    const push = (href, label) => {
      if (!href || known.has(href) || !label) return;
      page.links.push({ href, label });
      known.add(href);
    };
    if (sibling) push(`/${page.language}/${sibling.slug}/`, labels[siblingTopic === 'liveRooms' ? 'rooms' : 'live']);
    let out = 0;
    for (const target of LIVE_OUTBOUND_TOPICS) {
      if (out >= 2) break;
      const dest = landingByTopic(page.language, target);
      if (!dest) continue;
      const before = known.size;
      push(`/${page.language}/${dest.slug}/`, anchorFromHeading(dest.h1 || dest.meta.title));
      if (known.size > before) out += 1;
    }
  }
  for (const source of LANDINGS) {
    const labels = LIVE_LINK_LABELS[source.language];
    if (!labels || !inboundList.includes(source.topic)) continue;
    const dest = landingByTopic(source.language, topic);
    if (!dest || dest === source) continue;
    const href = `/${source.language}/${dest.slug}/`;
    source.links = Array.isArray(source.links) ? source.links : [];
    if (source.links.some((link) => link.href === href)) continue;
    source.links.unshift({ href, label: labels[topic === 'liveRooms' ? 'rooms' : 'live'] });
  }
}

// ---------------------------------------------------------------------------
// Country money cluster wiring
//
// landings-money-countries.mjs answers the transactional searches that carry the
// traffic Sigo actually gets — Nigeria first, then Kenya, Ghana, South Africa,
// the Philippines, Colombia, Peru, Ecuador, the Dominican Republic, Egypt,
// Morocco, Algeria and Brazil. The pages are built per market, so they are wired
// to each other (three pages per country), to the matching women-earning country
// page that already exists, and to the live cluster where hosting is the earning
// route. The reverse anchors come from the country page and from the generic
// earn / coin guides, which is where a reader has already shown money intent.
// ---------------------------------------------------------------------------
for (const page of MONEY_LANDINGS) {
  page.links = Array.isArray(page.links) ? page.links : [];
  const known = new Set(page.links.map((link) => link.href));
  const push = (dest, label) => {
    if (!dest || dest === page) return;
    const href = `/${page.language}/${dest.slug}/`;
    if (known.has(href) || !label) return;
    page.links.push({ href, label });
    known.add(href);
  };
  const sameCluster = MONEY_LANDINGS.filter(
    (other) => other !== page && other.language === page.language && other.cluster === page.cluster,
  );
  for (const sibling of sameCluster) push(sibling, anchorFromHeading(sibling.h1 || sibling.meta.title));
  // The country's existing women-earning page, the live cluster (hosting is an
  // earning route), and the coin guide (what the coins actually are).
  for (const topic of [`women-world-${page.cluster}`, page.kind === 'earnHome' ? 'goLive' : 'liveRooms', 'howToBuyCoins']) {
    const dest = landingByTopic(page.language, topic);
    if (dest) push(dest, anchorFromHeading(dest.h1 || dest.meta.title));
  }
}

for (const page of MONEY_LANDINGS) {
  const hub = landingByTopic(page.language, SIGO_HUB_TOPIC);
  if (!hub) continue;
  const href = `/${page.language}/${hub.slug}/`;
  if (page.links.some((link) => link.href === href)) continue;
  page.links.unshift({ href, label: SIGO_HUB_NAV[page.language]?.brand || 'Sigo' });
}

// Inbound anchors: the country women-earning page hands readers to the two
// practical pages, and the generic earn / coin guides point at the largest
// market for their language so the cluster is reachable without a hub visit.
const MONEY_FIRST_MARKET = { en: 'nigeria', es: 'colombia', ar: 'egypt', pt: 'brasil', fil: 'pilipinas' };

for (const page of MONEY_LANDINGS) {
  const host = landingByTopic(page.language, `women-world-${page.cluster}`);
  if (!host || (page.kind !== 'earnHome' && page.kind !== 'withdrawMoney')) continue;
  host.links = Array.isArray(host.links) ? host.links : [];
  const href = `/${page.language}/${page.slug}/`;
  if (host.links.some((link) => link.href === href)) continue;
  host.links.unshift({ href, label: anchorFromHeading(page.h1 || page.meta.title) });
}

for (const [language, cluster] of Object.entries(MONEY_FIRST_MARKET)) {
  const earnHome = MONEY_LANDINGS.find((p) => p.language === language && p.cluster === cluster && p.kind === 'earnHome');
  const withdraw = MONEY_LANDINGS.find((p) => p.language === language && p.cluster === cluster && p.kind === 'withdrawMoney');
  const links = { earn: earnHome, howToBuyCoins: withdraw, coins: withdraw, howToUseSigo: earnHome };
  for (const [topic, target] of Object.entries(links)) {
    const source = landingByTopic(language, topic);
    if (!source || !target) continue;
    const href = `/${language}/${target.slug}/`;
    source.links = Array.isArray(source.links) ? source.links : [];
    if (source.links.some((link) => link.href === href)) continue;
    source.links.unshift({ href, label: anchorFromHeading(target.h1 || target.meta.title) });
  }
}

// Link the worldwide gay/lesbian friend guides to the country-specific guides
// written in the same language, so the editorial cluster is reciprocal.
for (const guide of IDENTITY_GUIDE_LANDINGS) {
  if (!Array.isArray(guide.links)) continue;
  const known = new Set(guide.links.map((link) => link.href));
  for (const countryGuide of identityCountryGuidesForLanguage(guide.language)) {
    if (known.has(countryGuide.href)) continue;
    guide.links.push({ href: countryGuide.href, label: countryGuide.label });
    known.add(countryGuide.href);
  }
}

// "Video chat without registering" and "without downloading" are search intents
// that end in a signup decision, so each page links its sibling plus the three
// pages a reader needs next (safety, first steps, free chat). The hosts take one
// link back so the new cluster is reachable without relying on the sitemap.
const NO_REG_SIBLING = {
  noRegisterVideoChat: 'noDownloadVideoChat',
  noDownloadVideoChat: 'noRegisterVideoChat',
};
const NO_REG_HOSTS = ['safetyCenter', 'howToUseSigo', 'freeVideo', 'strangers', SIGO_HUB_TOPIC];

for (const page of NO_REG_LANDINGS) {
  page.links = Array.isArray(page.links) ? page.links : [];
  const targets = [
    landingByTopic(page.language, NO_REG_SIBLING[page.topic]),
    landingByTopic(page.language, 'safetyCenter'),
    landingByTopic(page.language, 'howToUseSigo'),
    landingByTopic(page.language, 'freeVideo'),
  ].filter(Boolean);
  for (const target of targets) {
    const href = `/${page.language}/${target.slug}/`;
    if (page.links.some((link) => link.href === href)) continue;
    page.links.push({ href, label: anchorFromHeading(target.h1 || target.meta.title) });
  }
}

for (const hostTopic of NO_REG_HOSTS) {
  for (const page of NO_REG_LANDINGS) {
    const host = landingByTopic(page.language, hostTopic);
    if (!host || host.topic === page.topic) continue;
    host.links = Array.isArray(host.links) ? host.links : [];
    const href = `/${page.language}/${page.slug}/`;
    if (host.links.some((link) => link.href === href)) continue;
    host.links.push({ href, label: anchorFromHeading(page.h1 || page.meta.title) });
  }
}

export function landingsForLanguage(language) {
  return LANDINGS.filter((page) => page.language === language);
}

export function getLanding(language, slug) {
  return LANDINGS.find((page) => page.language === language && page.slug === slug) || null;
}
