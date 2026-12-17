// District / neighbourhood landing pages. Each city entry already lists three
// well-known neighbourhoods in its `areas` field; those names become dedicated
// local pages one level below the city: /{lang}/{country}/{city}/{district}/.
// Copy follows the same 18+, consent, privacy and no-public-feed rules as the
// city pages and stays in the city page language.

import { CITIES, cityPath } from './cities.mjs';
import { buildTrDistrictCopy } from './local-copy-tr.mjs';
import { diversifyLocalizedCopy } from './local-copy-i18n.mjs';

const AREA_SPLIT = {
  tr: /,\s*|\s+ve\s+/u,
  es: /,\s*|\s+y\s+/u,
  en: /,\s*|\s+and\s+/u,
  fil: /,\s*|\s+at\s+/u,
  ar: /[،,]\s*|\s+و/u,
  pt: /,\s*|\s+e\s+/u,
  fr: /,\s*|\s+et\s+/u,
  de: /,\s*|\s+und\s+/u,
  ru: /,\s*|\s+и\s+/u,
  hi: /[,\u060C]\s*|\s+और\s+/u,
  id: /,\s*|\s+dan\s+/u,
  th: /\s*และ\s*|,\s*/u,
  ja: /[・,、]/u,
  ko: /,\s*/u,
  zh: /[、，,]|和/u,
  ms: /,\s*|\s+dan\s+/u,
  fa: /[،,]\s*|\s+و\s+/u,
};

function splitAreas(language, areas) {
  const re = AREA_SPLIT[language] || /,\s*/u;
  return String(areas || '')
    .split(re)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function slugifyArea(text) {
  const base = String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'I')
    .replace(/ł/gi, 'l')
    .replace(/ø/gi, 'o')
    .replace(/ß/g, 'ss')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base;
}

const TEMPLATES = {
  tr: ({ district, city, areas }) => ({
    title: `Sigo ${district} — ${city} çevresinde özel sohbet`,
    description: `Sigo ${district}, ${city}: 18+ yetişkinlerle özel mesaj, mesaj çevirisi ve karşılıklı rızayla görüntülü ya da sesli arama. Ücretsiz indir.`,
    h1: `${district} yakınında özel sohbet ve tanışma.`,
    intro: `${district}, ${city} içinde ${areas} çevresinde tanışabileceğin yetişkinleri keşfet. Herkese açık akış yok; profili oku, ilk mesajı at ve aramanın zamanlamasını sen seç.`,
    sections: [
      {
        h: `${district} çevresinde yakınlık, adresin gizli`,
        p: `${district} ve çevresindeki profiller keşfet ekranında yaklaşık mesafeyle görünür. Semt, cadde veya ev adresin diğer kullanıcılara gösterilmez; konum iznini telefonundan ve uygulama ayarlarından istediğin zaman değiştirebilirsin.`,
      },
      {
        h: `${district} sohbetini başlatmak kolay`,
        p: `${city} içinde ${areas} bölgelerine yakın insanlarla ortak nokta bulup doğal bir ilk mesaj yazabilirsin. Mesajlar, fotoğraflar ve sesli notlar özel sohbette kalır; rahatsız eden hesabı tek dokunuşla engelleyebilir veya bildirebilirsin.`,
      },
      {
        h: `Arama yalnızca iki taraf hazır olunca`,
        p: `Görüntülü ya da sesli arama ${district} içindeki sohbetten başlar. Hazır değilsen yazışmaya devam et, aramayı yok say veya kameranı kapalı tut. Mesajları içeride çevirebilir, aynı hesabı telefon ve webde kullanabilirsin.`,
      },
    ],
    faqs: [
      {
        q: `Sigo ${district} çevresinde nasıl çalışır?`,
        a: `${district} ve ${city} çevresindeki profilleri keşfedebilir, özel mesaj gönderebilir ve iki taraf da isterse görüntülü ya da sesli arama başlatabilirsin. Uygulama 18+ yetişkinlere yöneliktir ve indirmek ücretsizdir.`,
      },
      {
        q: `${district} içinde tam konumum görünür mü?`,
        a: `Hayır. Keşfet yalnızca yaklaşık mesafe gösterir; ${district} ya da ${areas} gibi semt bilgileri profilde ipucu olabilir ama ev adresin veya kesin konumun paylaşılmaz.`,
      },
      {
        q: `${district} içinde görüntülü arama zorunlu mu?`,
        a: `Hayır. Sohbet metin veya sesli olarak devam edebilir. Görüntülü arama yalnızca iki taraf da hazır olduğunda sohbet içinden başlatılır ve kamera her zaman isteğe bağlıdır.`,
      },
    ],
  }),
  es: ({ district, city, areas }) => ({
    title: `Sigo ${district} — Conoce gente cerca en ${city}`,
    description: `Sigo en ${district}, ${city}: conoce adultos 18+ cerca de ti, chatea en privado, traduce mensajes y haz videollamadas solo si ambos queréis. Descarga gratis.`,
    h1: `Conoce gente cerca de ti en ${district}.`,
    intro: `En ${district}, ${city}, Sigo te ayuda a descubrir adultos 18+ alrededor de ${areas} y abrir una conversación privada. Sin muro público ni contador de seguidores: tú decides cuándo escribir y cuándo pasar a una llamada.`,
    sections: [
      {
        h: `Cercanía aproximada en ${district}`,
        p: `La sección Descubrir muestra una distancia aproximada de personas en ${district} y el resto de ${city}. Tu dirección exacta nunca aparece: puedes ajustar los permisos de ubicación desde el móvil y desde la app en cualquier momento.`,
      },
      {
        h: `De ${district} a un chat privado`,
        p: `Lee el perfil, busca algo en común y escribe un primer mensaje con naturalidad. Los mensajes, fotos y notas de voz quedan dentro del chat; puedes bloquear o reportar a cualquier cuenta en pocos toques.`,
      },
      {
        h: `Videollamada solo con acuerdo`,
        p: `La videollamada o la llamada de voz empieza desde la conversación, no desde un perfil público. Si no quieres, sigue escribiendo o ignora la llamada. Los mensajes también se pueden traducir dentro del chat.`,
      },
    ],
    faqs: [
      {
        q: `¿Cómo funciona Sigo en ${district}?`,
        a: `En ${district}, ${city}, puedes descubrir perfiles cercanos, enviar mensajes privados y, si los dos queréis, iniciar una videollamada o llamada de voz. La app es para adultos 18+ y la descarga es gratuita.`,
      },
      {
        q: `¿Se muestra mi ubicación exacta en ${district}?`,
        a: `No. Descubrir utiliza una distancia aproximada. Zonas como ${district} o ${areas} pueden aparecer en un perfil, pero tu dirección exacta nunca se comparte con otras personas.`,
      },
      {
        q: `¿Hace falta videollamada para usar Sigo en ${district}?`,
        a: `No. Puedes seguir por texto o voz. La videollamada solo se inicia desde el chat cuando ambas personas están de acuerdo, y puedes mantener la cámara apagada.`,
      },
    ],
  }),
  en: ({ district, city, areas }) => ({
    title: `Sigo ${district} — Private chat near ${city}`,
    description: `Sigo in ${district}, ${city}: meet adults 18+ near you, chat privately, translate messages and start a video or voice call only when both agree. Free download.`,
    h1: `Meet people near you in ${district}.`,
    intro: `In ${district}, ${city}, Sigo helps you discover nearby adults 18+ around ${areas} and start a private conversation. No public feed and no follower contest — just profiles, messages and calls at your own pace.`,
    sections: [
      {
        h: `Nearby in ${district}, without sharing your address`,
        p: `Discover shows a rough distance for people around ${district} and ${city}. Your exact location is never shown to other users, and you can adjust location permissions on your phone and in the app whenever you like.`,
      },
      {
        h: `From ${district} to a private chat`,
        p: `Read the profile, find common ground and open with a simple hello. Messages, photos and voice notes stay inside the conversation, and you can block or report an account in a few taps.`,
      },
      {
        h: `Video calls only when both of you agree`,
        p: `A video or voice call starts from inside the chat, never from a public profile. Keep texting or ignore the call if you are not ready. Messages can also be translated inside the conversation.`,
      },
    ],
    faqs: [
      {
        q: `How does Sigo work in ${district}?`,
        a: `In ${district}, ${city}, you can browse nearby profiles, send private messages and start a video or voice call when both people agree. Sigo is for adults 18+ and is free to download.`,
      },
      {
        q: `Is my exact location shown in ${district}?`,
        a: `No. Discover uses an approximate distance only. You can mention an area such as ${district} or ${areas} in your bio, but your address and exact position are never shared.`,
      },
      {
        q: `Do I have to video call to use Sigo in ${district}?`,
        a: `No. Text and voice chat work on their own. A video call only starts inside the conversation when both people are comfortable, and the camera is always optional.`,
      },
    ],
  }),
  fil: ({ district, city, areas }) => ({
    title: `Sigo ${district} — Pribadong chat malapit sa ${city}`,
    description: `Sigo sa ${district}, ${city}: makilala ang mga adultong 18+ na malapit, pribadong chat, translation at video call kapag parehong handa. Libre i-download.`,
    h1: `Makilala ang mga tao malapit sa iyo sa ${district}.`,
    intro: `Sa ${district}, ${city}, tinutulungan ka ng Sigo na makita ang mga adultong 18+ sa paligid ng ${areas} at magsimula ng pribadong usapan. Walang public feed at walang paligsahan sa followers — mga profile, mensahe at tawag lang sa sarili mong bilis.`,
    sections: [
      {
        h: `Malapit sa ${district}, hindi ibinubunyag ang address`,
        p: `Nagpapakita ang Discover ng tantyang distansya para sa mga tao sa ${district} at sa buong ${city}. Hindi kailanman ipinapakita ang eksaktong lokasyon mo, at mababago mo ang location permission sa telepono at sa app anumang oras.`,
      },
      {
        h: `Mula ${district} hanggang pribadong chat`,
        p: `Basahin ang profile, humanap ng pagkakapareho at magsimula sa simpleng hi. Ang mga larawan, video at voice note ay nasa loob lang ng usapan; maaari kang mag-block o mag-report sa ilang tap.`,
      },
      {
        h: `Video call lang kapag parehong pumayag`,
        p: `Ang video o voice call ay nagsisimula sa loob ng chat, hindi sa public profile. Maaari kang mag-text pa rin o balewalain ang tawag kung hindi ka pa handa. Kayang i-translate ang mga mensahe sa loob ng usapan.`,
      },
    ],
    faqs: [
      {
        q: `Paano gumagana ang Sigo sa ${district}?`,
        a: `Sa ${district}, ${city}, makikita mo ang mga profile na malapit, makakapagpadala ng pribadong mensahe at makakapagsimula ng video o voice call kapag pareho kayong sang-ayon. Para sa adults 18+ ang Sigo at libre ang download.`,
      },
      {
        q: `Nakikita ba ang eksaktong lokasyon ko sa ${district}?`,
        a: `Hindi. Tantyang distansya lang ang ginagamit ng Discover. Maaari mong banggitin ang lugar tulad ng ${district} o ${areas} sa bio, ngunit hindi kailanman ibinabahagi ang address at eksaktong lokasyon mo.`,
      },
      {
        q: `Kailangan ba ng video call para gamitin ang Sigo sa ${district}?`,
        a: `Hindi. Puwede kang manatili sa text o voice. Nagsisimula lang ang video call sa loob ng chat kapag pareho kayong komportable, at opsyonal ang camera.`,
      },
    ],
  }),
  ar: ({ district, city, areas }) => ({
    title: `Sigo ${district} — دردشة خاصة قرب ${city}`,
    description: `Sigo في ${district}، ${city}: تعرّف على بالغين 18+ قريبين منك، دردشة خاصة، ترجمة للرسائل ومكالمة فقط بموافقة الطرفين. تنزيل مجاني.`,
    h1: `تعرّف على أشخاص قريبين منك في ${district}.`,
    intro: `في ${district}، ${city}، يساعدك Sigo على اكتشاف بالغين 18+ حول ${areas} وبدء محادثة خاصة بهدوء. لا يوجد موجز عام ولا سباق على المتابعين — فقط ملفات ورسائل ومكالمات بالوتيرة التي تختارها.`,
    sections: [
      {
        h: `قرب تقريبي في ${district} دون كشف عنوانك`,
        p: `يعرض قسم الاستكشاف مسافة تقريبية للأشخاص في ${district} ومحيط ${city}. لا يظهر عنوانك أو موقعك الدقيق لأي مستخدم، ويمكنك تعديل صلاحية الموقع من هاتفك ومن التطبيق في أي وقت.`,
      },
      {
        h: `من ${district} إلى محادثة خاصة`,
        p: `اقرأ الملف، وابحث عن نقطة مشتركة، وابدأ بتحية بسيطة. تبقى الرسائل والصور والملاحظات الصوتية داخل المحادثة، ويمكنك حظر أي حساب أو الإبلاغ عنه بخطوات قليلة.`,
      },
      {
        h: `المكالمة لا تبدأ إلا بموافقتكما`,
        p: `تبدأ مكالمة الفيديو أو الصوت من داخل المحادثة وليس من ملف عام. إذا لم تكن مستعدًا، تابع الكتابة أو تجاهل المكالمة، ويمكن ترجمة الرسائل داخل الحديث عندما تتحدثان لغتين مختلفتين.`,
      },
    ],
    faqs: [
      {
        q: `كيف يعمل Sigo في ${district}؟`,
        a: `في ${district}، ${city} يمكنك استعراض الملفات القريبة وإرسال رسائل خاصة وبدء مكالمة صوت أو فيديو عندما يتفق الطرفان. التطبيق مخصص للبالغين 18+ وتنزيله مجاني.`,
      },
      {
        q: `هل يظهر موقعي الدقيق في ${district}؟`,
        a: `لا. يعتمد الاستكشاف على مسافة تقريبية فقط. يمكنك ذكر منطقة مثل ${district} أو ${areas} في تعريفك، لكن عنوانك وموقعك الدقيق لا يُشاركان مع المستخدمين.`,
      },
      {
        q: `هل المكالمة إلزامية لاستخدام Sigo في ${district}؟`,
        a: `لا. يمكنك الاكتفاء بالكتابة أو بالمكالمة الصوتية. لا تبدأ مكالمة الفيديو إلا من داخل المحادثة عندما يكون الطرفان مرتاحين، والكاميرا اختيارية دائمًا.`,
      },
    ],
  }),
  pt: ({ district, city, areas }) => ({
    title: `Sigo ${district} — Conheça pessoas em ${city}`,
    description: `Sigo em ${district}, ${city}: conheça adultos 18+ perto de você, converse em privado, traduza mensagens e faça chamadas só com acordo. Baixe grátis.`,
    h1: `Conheça pessoas perto de você em ${district}.`,
    intro: `Em ${district}, ${city}, o Sigo ajuda você a descobrir adultos 18+ perto de ${areas} e iniciar uma conversa privada. Sem feed público e sem disputa por seguidores — só perfis, mensagens e chamadas no seu ritmo.`,
    sections: [
      {
        h: `Perto de você em ${district}, sem expor seu endereço`,
        p: `A aba Descobrir mostra uma distância aproximada para pessoas em ${district} e região de ${city}. Seu endereço e localização exata nunca aparecem para outras pessoas, e você pode ajustar as permissões de localização no celular e no app.`,
      },
      {
        h: `De ${district} para um chat privado`,
        p: `Leia o perfil, encontre algo em comum e comece com um oi simples. Mensagens, fotos e áudios ficam dentro da conversa, e você pode bloquear ou denunciar uma conta em poucos toques.`,
      },
      {
        h: `Chamada de vídeo só com acordo`,
        p: `A chamada de vídeo ou de voz começa de dentro do chat, nunca de um perfil público. Se preferir, continue no texto ou ignore a chamada. As mensagens também podem ser traduzidas dentro da conversa.`,
      },
    ],
    faqs: [
      {
        q: `Como funciona o Sigo em ${district}?`,
        a: `Em ${district}, ${city}, você pode descobrir perfis próximos, enviar mensagens privadas e iniciar uma chamada de vídeo ou voz quando as duas pessoas concordam. O app é para adultos 18+ e o download é gratuito.`,
      },
      {
        q: `Minha localização exata aparece em ${district}?`,
        a: `Não. O Descobrir usa apenas uma distância aproximada. Você pode citar uma região como ${district} ou ${areas} na bio, mas seu endereço e localização exata nunca são compartilhados.`,
      },
      {
        q: `Preciso fazer chamada de vídeo para usar o Sigo em ${district}?`,
        a: `Não. Você pode ficar só no texto ou na voz. A chamada de vídeo só começa dentro da conversa quando as duas pessoas estão confortáveis, e a câmera é sempre opcional.`,
      },
    ],
  }),
  fr: ({ district, city, areas }) => ({
    title: `Sigo ${district} — Rencontres près de ${city}`,
    description: `Sigo ${district}, ${city} : rencontrez des adultes 18+ près de vous, discutez en privé, traduisez les messages et appelez seulement avec accord. Téléchargement gratuit.`,
    h1: `Rencontrez des personnes près de chez vous à ${district}.`,
    intro: `À ${district}, ${city}, Sigo vous aide à découvrir des adultes 18+ autour de ${areas} et à ouvrir une conversation privée. Pas de fil public ni de course aux abonnés : des profils, des messages et des appels à votre rythme.`,
    sections: [
      {
        h: `La proximité à ${district}, sans partager votre adresse`,
        p: `La section Découvrir affiche une distance approximative pour les personnes à ${district} et dans le reste de ${city}. Votre position exacte n'est jamais montrée aux autres utilisateurs, et vous pouvez modifier les autorisations de localisation à tout moment.`,
      },
      {
        h: `De ${district} à une discussion privée`,
        p: `Lisez le profil, trouvez un point commun et commencez par un simple bonjour. Les messages, photos et notes vocales restent dans la conversation, et vous pouvez bloquer ou signaler un compte en quelques gestes.`,
      },
      {
        h: `Appel vidéo uniquement avec l'accord des deux`,
        p: `Un appel vidéo ou vocal démarre depuis la conversation, jamais depuis un profil public. Vous pouvez continuer à écrire ou ignorer l'appel si vous n'êtes pas prêt. Les messages peuvent aussi être traduits dans la discussion.`,
      },
    ],
    faqs: [
      {
        q: `Comment fonctionne Sigo à ${district} ?`,
        a: `À ${district}, ${city}, vous pouvez parcourir les profils proches, envoyer des messages privés et lancer un appel vidéo ou vocal lorsque les deux personnes sont d'accord. L'application est réservée aux adultes 18+ et le téléchargement est gratuit.`,
      },
      {
        q: `Ma position exacte apparaît-elle à ${district} ?`,
        a: `Non. Découvrir utilise uniquement une distance approximative. Vous pouvez mentionner un quartier comme ${district} ou ${areas} dans votre bio, mais votre adresse et votre position exacte ne sont jamais partagées.`,
      },
      {
        q: `Faut-il un appel vidéo pour utiliser Sigo à ${district} ?`,
        a: `Non. Le texte et la voix fonctionnent seuls. Un appel vidéo ne démarre que dans la conversation lorsque les deux personnes sont à l'aise, et la caméra reste toujours facultative.`,
      },
    ],
  }),
  de: ({ district, city, areas }) => ({
    title: `Sigo ${district} — Leute in ${city} kennenlernen`,
    description: `Sigo in ${district}, ${city}: Lerne Erwachsene 18+ in deiner Nähe kennen, chatte privat, übersetze Nachrichten und telefoniere nur mit Zustimmung. Kostenlos laden.`,
    h1: `Menschen in deiner Nähe in ${district} kennenlernen.`,
    intro: `In ${district}, ${city}, hilft dir Sigo, Erwachsene 18+ rund um ${areas} zu entdecken und ein privates Gespräch zu beginnen. Kein öffentlicher Feed und kein Follower-Wettbewerb — nur Profile, Nachrichten und Anrufe in deinem Tempo.`,
    sections: [
      {
        h: `Nähe in ${district}, ohne deine Adresse zu zeigen`,
        p: `Entdecken zeigt eine ungefähre Entfernung für Menschen in ${district} und im Rest von ${city}. Dein genauer Standort wird anderen nie angezeigt, und du kannst die Standortberechtigungen jederzeit am Handy und in der App anpassen.`,
      },
      {
        h: `Von ${district} in einen privaten Chat`,
        p: `Lies das Profil, finde Gemeinsamkeiten und schreibe ein einfaches Hallo. Nachrichten, Fotos und Sprachnachrichten bleiben im Gespräch, und du kannst ein Konto mit wenigen Tipps blockieren oder melden.`,
      },
      {
        h: `Videoanruf nur, wenn beide einverstanden sind`,
        p: `Ein Video- oder Sprachanruf startet aus dem Chat, nie aus einem öffentlichen Profil. Schreibe weiter oder ignoriere den Anruf, wenn du nicht bereit bist. Nachrichten lassen sich auch im Chat übersetzen.`,
      },
    ],
    faqs: [
      {
        q: `Wie funktioniert Sigo in ${district}?`,
        a: `In ${district}, ${city}, kannst du nahe Profile ansehen, private Nachrichten senden und einen Video- oder Sprachanruf starten, wenn beide einverstanden sind. Die App ist für Erwachsene 18+ und der Download ist kostenlos.`,
      },
      {
        q: `Wird mein genauer Standort in ${district} angezeigt?`,
        a: `Nein. Entdecken nutzt nur eine ungefähre Entfernung. Du kannst ein Viertel wie ${district} oder ${areas} in deiner Bio nennen, aber Adresse und genauer Standort werden nie geteilt.`,
      },
      {
        q: `Muss ich in ${district} einen Videoanruf machen?`,
        a: `Nein. Text- und Sprachnachrichten funktionieren auch allein. Ein Videoanruf startet nur im Chat, wenn beide sich wohlfühlen, und die Kamera ist immer optional.`,
      },
    ],
  }),
  ru: ({ district, city, areas }) => ({
    title: `Sigo ${district} — Знакомства рядом: ${city}`,
    description: `Sigo в ${district}, ${city}: знакомьтесь со взрослыми 18+ рядом, общайтесь в личных сообщениях, переводите сообщения и звоните только по согласию. Скачать бесплатно.`,
    h1: `Знакомьтесь с людьми рядом в ${district}.`,
    intro: `В ${district}, ${city}, Sigo помогает находить взрослых 18+ рядом с ${areas} и начинать личную беседу. Без публичной ленты и гонки за подписчиками — только профили, сообщения и звонки в вашем темпе.`,
    sections: [
      {
        h: `Близость в ${district} без раскрытия адреса`,
        p: `Раздел «Открыть» показывает примерное расстояние до людей в ${district} и остальных районах ${city}. Ваше точное местоположение никогда не показывается другим, а разрешения геолокации можно менять в телефоне и в приложении в любое время.`,
      },
      {
        h: `Из ${district} в личный чат`,
        p: `Прочитайте профиль, найдите общее и начните с простого приветствия. Сообщения, фото и голосовые заметки остаются внутри беседы, а любой аккаунт можно заблокировать или пожаловаться на него в пару нажатий.`,
      },
      {
        h: `Видеозвонок только по согласию обоих`,
        p: `Видео- или голосовой звонок начинается из чата, а не из публичного профиля. Если вы не готовы, продолжайте переписку или отклоните звонок. Сообщения также можно переводить прямо в беседе.`,
      },
    ],
    faqs: [
      {
        q: `Как работает Sigo в ${district}?`,
        a: `В ${district}, ${city} вы можете смотреть профили рядом, отправлять личные сообщения и начинать видео- или голосовой звонок, когда оба согласны. Приложение для взрослых 18+, скачивание бесплатное.`,
      },
      {
        q: `Показывается ли моё точное местоположение в ${district}?`,
        a: `Нет. «Открыть» использует только примерное расстояние. Вы можете указать район вроде ${district} или ${areas} в профиле, но адрес и точное местоположение никогда не передаются другим.`,
      },
      {
        q: `Обязателен ли видеозвонок в ${district}?`,
        a: `Нет. Можно общаться только текстом или голосом. Видеозвонок начинается лишь в чате, когда обоим комфортно, а камера всегда необязательна.`,
      },
    ],
  }),
  hi: ({ district, city, areas }) => ({
    title: `Sigo ${district} — ${city} में पास के लोगों से चैट`,
    description: `Sigo ${district}, ${city}: आस-पास के वयस्कों (18+) से निजी चैट, संदेशों का अनुवाद और दोनों की सहमति से ही वीडियो या वॉइस कॉल। मुफ़्त डाउनलोड।`,
    h1: `${district} में अपने आस-पास के लोगों से मिलिए।`,
    intro: `${district}, ${city} में, खासकर ${areas} के आस-पास, Sigo आपको वयस्कों (18+) को खोजने और निजी बातचीत शुरू करने का शांत तरीका देता है। कोई पब्लिक फ़ीड नहीं, फ़ॉलोअर की रेस नहीं — सिर्फ़ प्रोफ़ाइल, संदेश और आपकी अपनी रफ़्तार।`,
    sections: [
      {
        h: `${district} में पास होना, पता उजागर हुए बिना`,
        p: `डिस्कवर ${district} और ${city} के आस-पास के लोगों के लिए अनुमानित दूरी दिखाता है। आपका सटीक स्थान कभी नहीं दिखाया जाता, और लोकेशन की अनुमति आप फ़ोन तथा ऐप की सेटिंग से कभी भी बदल सकते हैं।`,
      },
      {
        h: `${district} से निजी चैट तक`,
        p: `प्रोफ़ाइल पढ़ें, समान बातें खोजें और सीधे नमस्ते से बातचीत शुरू करें। संदेश, फ़ोटो और वॉइस नोट चैट के अंदर ही रहते हैं, और आप कुछ ही टैप में किसी खाते को ब्लॉक या रिपोर्ट कर सकते हैं।`,
      },
      {
        h: `वीडियो कॉल दोनों की सहमति से`,
        p: `वीडियो या वॉइस कॉल चैट के अंदर से शुरू होती है, किसी पब्लिक प्रोफ़ाइल से नहीं। तैयार नहीं हैं तो टेक्स्ट पर रहें या कॉल अनदेखा करें। बातचीत के दौरान संदेशों का अनुवाद भी किया जा सकता है।`,
      },
    ],
    faqs: [
      {
        q: `${district} में Sigo कैसे काम करता है?`,
        a: `${district}, ${city} में आप आस-पास की प्रोफ़ाइलें देख सकते हैं, निजी संदेश भेज सकते हैं और दोनों की सहमति से वीडियो या वॉइस कॉल शुरू कर सकते हैं। Sigo वयस्कों (18+) के लिए है और डाउनलोड मुफ़्त है।`,
      },
      {
        q: `क्या ${district} में मेरी सटीक लोकेशन दिखती है?`,
        a: `नहीं। डिस्कवर सिर्फ़ अनुमानित दूरी दिखाता है। आप अपनी बायो में ${district} या ${areas} जैसा इलाका लिख सकते हैं, लेकिन आपका पता और सटीक स्थान कभी साझा नहीं किया जाता।`,
      },
      {
        q: `${district} में Sigo के लिए वीडियो कॉल ज़रूरी है?`,
        a: `नहीं। आप टेक्स्ट या वॉइस पर रह सकते हैं। वीडियो कॉल सिर्फ़ चैट के अंदर शुरू होती है जब दोनों सहज हों, और कैमरा हमेशा वैकल्पिक होता है।`,
      },
    ],
  }),
  id: ({ district, city, areas }) => ({
    title: `Sigo ${district} — Chat pribadi dekat ${city}`,
    description: `Sigo di ${district}, ${city}: temui orang dewasa 18+ di dekatmu, ngobrol pribadi, terjemahkan pesan dan mulai panggilan hanya jika setuju. Unduh gratis.`,
    h1: `Temui orang di sekitarmu di ${district}.`,
    intro: `Di ${district}, ${city}, Sigo membantumu menemukan orang dewasa 18+ di sekitar ${areas} dan memulai percakapan pribadi. Tanpa feed publik dan tanpa perlombaan pengikut — hanya profil, pesan dan panggilan sesuai ritmemu.`,
    sections: [
      {
        h: `Dekat di ${district}, tanpa membagikan alamat`,
        p: `Menu Jelajahi menampilkan perkiraan jarak untuk orang-orang di ${district} dan sekitar ${city}. Lokasi tepatmu tidak pernah ditampilkan ke pengguna lain, dan kamu bisa mengubah izin lokasi di ponsel serta di aplikasi kapan saja.`,
      },
      {
        h: `Dari ${district} ke chat pribadi`,
        p: `Baca profil, cari kesamaan dan mulai dengan sapaan sederhana. Pesan, foto dan catatan suara tetap di dalam percakapan, dan kamu bisa memblokir atau melaporkan akun dengan beberapa ketukan.`,
      },
      {
        h: `Panggilan video hanya bila sepakat`,
        p: `Panggilan video atau suara dimulai dari dalam chat, bukan dari profil publik. Jika belum siap, lanjutkan mengirim pesan atau abaikan panggilan. Pesan juga bisa diterjemahkan di dalam percakapan.`,
      },
    ],
    faqs: [
      {
        q: `Bagaimana Sigo bekerja di ${district}?`,
        a: `Di ${district}, ${city}, kamu bisa melihat profil terdekat, mengirim pesan pribadi dan memulai panggilan video atau suara bila keduanya setuju. Aplikasi untuk dewasa 18+ dan gratis diunduh.`,
      },
      {
        q: `Apakah lokasi tepatku terlihat di ${district}?`,
        a: `Tidak. Jelajahi hanya memakai perkiraan jarak. Kamu bisa menyebut kawasan seperti ${district} atau ${areas} di bio, tetapi alamat dan lokasi tepatmu tidak pernah dibagikan.`,
      },
      {
        q: `Apakah panggilan video wajib di ${district}?`,
        a: `Tidak. Teks dan suara tetap bisa dipakai sendiri. Panggilan video hanya dimulai dari chat saat keduanya nyaman, dan kamera selalu opsional.`,
      },
    ],
  }),
  th: ({ district, city, areas }) => ({
    title: `Sigo ${district} — แชตส่วนตัวใกล้ ${city}`,
    description: `Sigo ที่ ${district}, ${city}: พบผู้ใหญ่ 18+ ใกล้คุณ แชตส่วนตัว แปลข้อความ และเริ่มโทรวิดีโอหรือเสียงเมื่อทั้งสองฝ่ายยินยอม ดาวน์โหลดฟรี`,
    h1: `พบคนใกล้ตัวใน ${district}`,
    intro: `ที่ ${district}, ${city} Sigo ช่วยให้ค้นพบผู้ใหญ่ 18+ รอบ ${areas} และเริ่มบทสนทนาส่วนตัว ไม่มีฟีดสาธารณะและไม่มีการแข่งกันผู้ติดตาม มีเพียงโปรไฟล์ ข้อความ และการโทรตามจังหวะของคุณ`,
    sections: [
      {
        h: `ใกล้คุณใน ${district} โดยไม่เปิดเผยที่อยู่`,
        p: `หน้าค้นพบแสดงระยะทางโดยประมาณสำหรับผู้คนใน ${district} และรอบ ${city} ตำแหน่งที่แน่นอนของคุณไม่ปรากฏต่อผู้ใช้รายอื่น และคุณเปลี่ยนสิทธิ์ตำแหน่งในโทรศัพท์และในแอปได้ทุกเมื่อ`,
      },
      {
        h: `จาก ${district} สู่แชตส่วนตัว`,
        p: `อ่านโปรไฟล์ หาจุดร่วม แล้วเริ่มด้วยคำทักทายง่าย ๆ ข้อความ รูปภาพ และบันทึกเสียงอยู่ในบทสนทนา และคุณบล็อกหรือรายงานบัญชีได้ในไม่กี่แตะ`,
      },
      {
        h: `โทรวิดีโอเมื่อทั้งสองฝ่ายพร้อม`,
        p: `การโทรวิดีโอหรือเสียงเริ่มจากในแชต ไม่ใช่จากโปรไฟล์สาธารณะ ถ้ายังไม่พร้อมก็พิมพ์ต่อหรือเพิกเฉยการโทรได้ และแปลข้อความภายในบทสนทนาได้เช่นกัน`,
      },
    ],
    faqs: [
      {
        q: `Sigo ทำงานอย่างไรใน ${district}?`,
        a: `ใน ${district}, ${city} คุณดูโปรไฟล์ใกล้เคียง ส่งข้อความส่วนตัว และเริ่มโทรวิดีโอหรือเสียงได้เมื่อทั้งสองฝ่ายยินยอม แอปสำหรับผู้ใหญ่ 18+ และดาวน์โหลดฟรี`,
      },
      {
        q: `ตำแหน่งที่แน่นอนแสดงใน ${district} ไหม?`,
        a: `ไม่ หน้าค้นพบใช้เพียงระยะทางโดยประมาณ คุณระบุย่านอย่าง ${district} หรือ ${areas} ในโปรไฟล์ได้ แต่ที่อยู่และตำแหน่งที่แน่นอนจะไม่ถูกแชร์`,
      },
      {
        q: `ต้องโทรวิดีโอหรือไม่ใน ${district}?`,
        a: `ไม่ ข้อความและเสียงใช้ได้ตามลำพัง การโทรวิดีโอเริ่มจากในแชตเมื่อทั้งสองฝ่ายสบายใจ และกล้องเป็นตัวเลือกเสมอ`,
      },
    ],
  }),
  ja: ({ district, city, areas }) => ({
    title: `Sigo ${district}（${city}）— 近くの大人と非公開チャット`,
    description: `Sigo ${district}（${city}）：近くにいる18歳以上の大人と非公開チャット。メッセージ翻訳や、お互いが同意したときだけのビデオ・音声通話に対応。アプリは無料でダウンロードできます。`,
    h1: `${district}の近くにいる人と非公開チャット。`,
    intro: `${district}・${city}で、${areas}の周辺にいる18歳以上の大人を探して非公開の会話を始めましょう。公開フィードもフォロワー競争もありません。プロフィールとメッセージ、そして自分のペースでの通話だけです。`,
    sections: [
      {
        h: `${district}での近さ、住所は非公開`,
        p: `「見つける」画面には${district}や${city}周辺の人のおおよその距離だけが表示されます。正確な位置が他の人に表示されることはなく、位置情報の許可はスマホとアプリの設定からいつでも変更できます。`,
      },
      {
        h: `${district}から非公開チャットへ`,
        p: `プロフィールを読んで共通点を見つけ、簡単な挨拶から始めましょう。メッセージ、写真、ボイスメモは会話の中に残り、気になるアカウントは数回のタップでブロックや通報ができます。`,
      },
      {
        h: `通話はお互いの同意があってから`,
        p: `ビデオ通話や音声通話は公開プロフィールからではなく、チャットの中から始まります。準備ができていないときはメッセージを続けるか着信を無視でき、カメラは常に任意です。会話内でメッセージの翻訳も使えます。`,
      },
    ],
    faqs: [
      {
        q: `${district}でSigoはどう使いますか？`,
        a: `${district}・${city}で近くのプロフィールを見たり、非公開メッセージを送ったり、お互いが同意したときにビデオ・音声通話を始めたりできます。18歳以上の大人向けで、ダウンロードは無料です。`,
      },
      {
        q: `${district}で正確な位置は表示されますか？`,
        a: `いいえ。「見つける」はおおよその距離だけを使用します。${district}や${areas}のようなエリアを自己紹介に書くことはできますが、住所や正確な位置が共有されることはありません。`,
      },
      {
        q: `${district}でビデオ通話は必須ですか？`,
        a: `いいえ。テキストや音声だけでも使えます。ビデオ通話は双方が快適なときにチャット内から始まり、カメラはいつでもオフにできます。`,
      },
    ],
  }),
  ko: ({ district, city, areas }) => ({
    title: `Sigo ${district} — ${city} 근처 비공개 채팅`,
    description: `Sigo ${district}, ${city}: 근처의 18세 이상 성인과 비공개 채팅, 메시지 번역, 둘 다 동의할 때만 시작하는 영상·음성 통화. 무료 다운로드로 가볍게 시작해 보세요.`,
    h1: `${district} 근처 사람들과 비공개 채팅.`,
    intro: `${district}, ${city}에서 ${areas} 주변의 18세 이상 성인을 찾아 비공개 대화를 시작해 보세요. 공개 피드도 팔로워 경쟁도 없습니다. 프로필과 메시지, 원하는 속도의 통화만 있습니다.`,
    sections: [
      {
        h: `${district}에서 가까운 사람, 주소는 비공개`,
        p: `탐색 화면에는 ${district}와 ${city} 주변 사람들의 대략적인 거리만 표시됩니다. 정확한 위치는 다른 사용자에게 보이지 않으며, 위치 권한은 휴대폰과 앱 설정에서 언제든지 바꿀 수 있습니다.`,
      },
      {
        h: `${district}에서 비공개 채팅으로`,
        p: `프로필을 읽고 공통점을 찾아 간단한 인사로 시작하세요. 메시지, 사진, 음성 메모는 대화 안에 머물고, 불편한 계정은 몇 번의 탭으로 차단하거나 신고할 수 있습니다.`,
      },
      {
        h: `통화는 서로 동의할 때만`,
        p: `영상이나 음성 통화는 공개 프로필이 아니라 채팅 안에서 시작됩니다. 준비되지 않았다면 계속 메시지를 보내거나 통화를 무시하세요. 카메라는 항상 선택이며 대화 안에서 메시지 번역도 사용할 수 있습니다.`,
      },
    ],
    faqs: [
      {
        q: `${district}에서 Sigo는 어떻게 작동하나요?`,
        a: `${district}, ${city}에서 주변 프로필을 살펴보고 비공개 메시지를 보내며, 둘 다 동의할 때 영상이나 음성 통화를 시작할 수 있습니다. 18세 이상 성인용이며 다운로드는 무료입니다.`,
      },
      {
        q: `${district}에서 정확한 위치가 표시되나요?`,
        a: `아니요. 탐색은 대략적인 거리만 사용합니다. 자기소개에 ${district}나 ${areas} 같은 동네를 적을 수는 있지만 주소와 정확한 위치는 공유되지 않습니다.`,
      },
      {
        q: `${district}에서 영상 통화가 필수인가요?`,
        a: `아니요. 텍스트와 음성만으로도 충분합니다. 영상 통화는 둘 다 편할 때 채팅 안에서만 시작되며 카메라는 항상 선택 사항입니다.`,
      },
    ],
  }),
  zh: ({ district, city, areas }) => ({
    title: `Sigo ${district} — ${city} 附近的私密聊天`,
    description: `Sigo ${district}、${city}：认识附近的 18 岁以上成年人，私密聊天并翻译消息，只有双方同意后才开始视频或语音通话。应用可免费下载并可随时调整位置权限，按自己的节奏认识新朋友。`,
    h1: `认识 ${district} 附近的人，开始私密聊天。`,
    intro: `在 ${district}、${city}，Sigo 帮你发现 ${areas} 周边的 18 岁以上成年人并开始私密对话。没有公开动态，也没有粉丝竞赛，只有个人资料、消息和按你节奏进行的通话。`,
    sections: [
      {
        h: `在 ${district} 附近发现彼此，不公开地址`,
        p: `发现页面只显示 ${district} 和 ${city} 周边使用者的大致距离。你的准确位置不会展示给其他用户，位置权限可随时在手机和应用设置中调整。`,
      },
      {
        h: `从 ${district} 开始私密聊天`,
        p: `阅读资料、寻找共同点，用一句简单的问候开始。消息、照片和语音留言都留在对话中，遇到不合适的账号可以在几次点击内屏蔽或举报。`,
      },
      {
        h: `双方同意后再开始通话`,
        p: `视频或语音通话从聊天中发起，而不是从公开资料页发起。还没准备好时可以继续发消息或忽略来电，摄像头始终可选，消息也能在对话中翻译。`,
      },
    ],
    faqs: [
      {
        q: `Sigo 在 ${district} 如何运作？`,
        a: `在 ${district}、${city}，你可以浏览附近的资料、发送私密消息，并在双方同意时发起视频或语音通话。应用面向 18 岁以上成年人，下载免费。`,
      },
      {
        q: `${district} 会显示我的准确位置吗？`,
        a: `不会。发现功能只使用大致距离。你可以在简介中提到 ${district} 或 ${areas} 这样的区域，但地址和准确位置绝不会被分享。`,
      },
      {
        q: `在 ${district} 使用 Sigo 必须视频通话吗？`,
        a: `不必。文字和语音聊天可以单独使用。只有双方都感到舒服时，视频通话才会从对话中开始，摄像头始终是可选项。`,
      },
    ],
  }),
  ms: ({ district, city, areas }) => ({
    title: `Sigo ${district} — Sembang peribadi dekat ${city}`,
    description: `Sigo di ${district}, ${city}: temui orang dewasa 18+ berdekatan, bersembang secara peribadi, terjemah mesej dan buat panggilan hanya apabila setuju. Muat turun percuma.`,
    h1: `Temui orang berdekatan anda di ${district}.`,
    intro: `Di ${district}, ${city}, Sigo membantu anda menemui orang dewasa 18+ di sekitar ${areas} dan memulakan perbualan peribadi. Tiada suapan awam dan tiada pertandingan pengikut — hanya profil, mesej dan panggilan mengikut rentak anda.`,
    sections: [
      {
        h: `Berdekatan di ${district}, tanpa mendedahkan alamat`,
        p: `Menu Terokai menunjukkan jarak anggaran untuk orang di ${district} dan sekitar ${city}. Lokasi tepat anda tidak pernah ditunjukkan kepada pengguna lain, dan anda boleh menukar kebenaran lokasi di telefon serta dalam aplikasi pada bila-bila masa.`,
      },
      {
        h: `Dari ${district} ke sembang peribadi`,
        p: `Baca profil, cari titik persamaan dan mulakan dengan sapaan ringkas. Mesej, foto dan nota suara kekal dalam perbualan, dan anda boleh menyekat atau melaporkan akaun dengan beberapa ketikan.`,
      },
      {
        h: `Panggilan video hanya apabila bersetuju`,
        p: `Panggilan video atau suara bermula dari dalam sembang, bukan dari profil awam. Jika belum bersedia, teruskan menghantar mesej atau abaikan panggilan. Mesej juga boleh diterjemah di dalam perbualan.`,
      },
    ],
    faqs: [
      {
        q: `Bagaimana Sigo berfungsi di ${district}?`,
        a: `Di ${district}, ${city}, anda boleh melihat profil berdekatan, menghantar mesej peribadi dan memulakan panggilan video atau suara apabila kedua-duanya setuju. Aplikasi untuk dewasa 18+ dan muat turun percuma.`,
      },
      {
        q: `Adakah lokasi tepat saya ditunjukkan di ${district}?`,
        a: `Tidak. Terokai hanya menggunakan jarak anggaran. Anda boleh menyebut kawasan seperti ${district} atau ${areas} dalam bio, tetapi alamat dan lokasi tepat anda tidak pernah dikongsi.`,
      },
      {
        q: `Adakah panggilan video wajib di ${district}?`,
        a: `Tidak. Teks dan suara berfungsi sendiri. Panggilan video hanya bermula dalam sembang apabila kedua-duanya selesa, dan kamera sentiasa pilihan.`,
      },
    ],
  }),
  fa: ({ district, city, areas }) => ({
    title: `Sigo ${district} — چت خصوصی در ${city}`,
    description: `Sigo در ${district}، ${city}: با بزرگسالان ۱۸+ نزدیک خود آشنا شوید، چت خصوصی کنید، پیام‌ها را ترجمه کنید و فقط با توافق طرفین تماس بگیرید. دانلود رایگان.`,
    h1: `با افراد نزدیک در ${district} آشنا شوید.`,
    intro: `در ${district}، ${city}، Sigo به شما کمک می‌کند بزرگسالان ۱۸+ را در اطراف ${areas} کشف کنید و گفتگویی خصوصی شروع کنید. بدون فید عمومی و بدون رقابت دنبال‌کننده — فقط پروفایل‌ها، پیام‌ها و تماس‌ها با سرعت خودتان.`,
    sections: [
      {
        h: `نزدیکی در ${district} بدون نمایش نشانی`,
        p: `بخش کشف فقط فاصله تقریبی افراد در ${district} و اطراف ${city} را نشان می‌دهد. موقعیت دقیق شما هرگز به دیگران نمایش داده نمی‌شود و می‌توانید مجوز موقعیت را در گوشی و برنامه هر زمان تغییر دهید.`,
      },
      {
        h: `از ${district} تا چت خصوصی`,
        p: `پروفایل را بخوانید، نقطه مشترک پیدا کنید و با یک سلام ساده شروع کنید. پیام‌ها، عکس‌ها و ویس‌ها داخل گفتگو می‌مانند و می‌توانید هر حساب را با چند لمس مسدود یا گزارش کنید.`,
      },
      {
        h: `تماس ویدیویی فقط با توافق دو طرف`,
        p: `تماس ویدیویی یا صوتی از داخل چت شروع می‌شود، نه از پروفایل عمومی. اگر آماده نیستید به نوشتن ادامه دهید یا تماس را نادیده بگیرید. پیام‌ها را می‌توان داخل گفتگو ترجمه کرد و دوربین همیشه اختیاری است.`,
      },
    ],
    faqs: [
      {
        q: `Sigo در ${district} چگونه کار می‌کند؟`,
        a: `در ${district}، ${city} می‌توانید پروفایل‌های نزدیک را ببینید، پیام خصوصی بفرستید و با توافق دو طرف تماس ویدیویی یا صوتی شروع کنید. برنامه برای بزرگسالان ۱۸+ است و دانلود آن رایگان است.`,
      },
      {
        q: `آیا موقعیت دقیق من در ${district} نمایش داده می‌شود؟`,
        a: `خیر. بخش کشف فقط از فاصله تقریبی استفاده می‌کند. می‌توانید محله‌ای مثل ${district} یا ${areas} را در بیو بنویسید، اما نشانی و موقعیت دقیق شما هرگز به اشتراک گذاشته نمی‌شود.`,
      },
      {
        q: `آیا تماس ویدیویی در ${district} اجباری است؟`,
        a: `خیر. متن و صدا به‌تنهایی کار می‌کنند. تماس ویدیویی فقط از داخل چت و وقتی هر دو راحت باشید شروع می‌شود و دوربین همیشه اختیاری است.`,
      },
    ],
  }),
};

// Catchy SERP titles and hero hooks, localized in all 17 languages. They stay
// factual (a question, not a claim about the reader) and never use explicit
// wording. District pages use two place names; neighbourhood pages add the
// parent district so every title stays unique and local.
const HOOKS = {
  tr: {
    districtTitle: ({ district, city }) => `${district}, ${city}: Yalnız mısın? Sigo'yu Hemen İndir`,
    districtH1: ({ district, city }) =>
      `${city} ${district} çevresindesin ama yalnız mısın? Hemen Sigo'yu indir, istediğin insanla tanış.`,
    neighborhoodTitle: ({ neighborhood, district, city }) =>
      `${neighborhood}, ${district}, ${city}: Yalnız mısın? Sigo'yu İndir`,
    neighborhoodH1: ({ neighborhood, district, city }) =>
      `${city} ${district} ${neighborhood} mahallesindesin ama yalnız mısın? Hemen Sigo'yu indir, istediğin insanla tanış.`,
  },
  en: {
    districtTitle: ({ district, city }) => `${district}, ${city}: Alone Tonight? Download Sigo`,
    districtH1: ({ district, city }) =>
      `You're in ${district}, ${city} — alone? Download Sigo and meet whoever you want.`,
    neighborhoodTitle: ({ neighborhood, district, city }) =>
      `${neighborhood}, ${district}, ${city}: Alone? Download Sigo`,
    neighborhoodH1: ({ neighborhood, district, city }) =>
      `You're in ${neighborhood}, ${district}, ${city} — alone? Download Sigo and meet whoever you want.`,
  },
  es: {
    districtTitle: ({ district, city }) => `${district}, ${city}: ¿Solo? Descarga Sigo y conoce`,
    districtH1: ({ district, city }) =>
      `Estás en ${district}, ${city}, ¿y te sientes solo? Descarga Sigo y conoce a quien quieras.`,
    neighborhoodTitle: ({ neighborhood, district, city }) =>
      `${neighborhood}, ${district}, ${city}: ¿Solo? Descarga Sigo`,
    neighborhoodH1: ({ neighborhood, district, city }) =>
      `Estás en ${neighborhood}, ${district}, ${city}: ¿solo o sola? Descarga Sigo y conoce a quien quieras.`,
  },
  fil: {
    districtTitle: ({ district, city }) =>
      `${district}, ${city}: Nag-iisa ka ba? I-download ang Sigo`,
    districtH1: ({ district, city }) =>
      `Nasa ${district}, ${city} ka at nag-iisa? I-download ang Sigo at makilala ang sinumang gusto mo.`,
    neighborhoodTitle: ({ neighborhood, district, city }) =>
      `${neighborhood}, ${district}, ${city}: Nag-iisa? I-download ang Sigo`,
    neighborhoodH1: ({ neighborhood, district, city }) =>
      `Nasa ${neighborhood}, ${district}, ${city} ka at nag-iisa? I-download ang Sigo at makilala ang sinumang gusto mo.`,
  },
  ar: {
    districtTitle: ({ district, city }) => `${district}، ${city}: وحيد؟ حمّل سيغو الآن`,
    districtH1: ({ district, city }) =>
      `أنت في ${district}، ${city} وحدك؟ حمّل سيغو الآن وتعرّف على من تريد.`,
    neighborhoodTitle: ({ neighborhood, district, city }) =>
      `${neighborhood}، ${district}، ${city}: وحيد؟ حمّل سيغو`,
    neighborhoodH1: ({ neighborhood, district, city }) =>
      `أنت في ${neighborhood}، ${district}، ${city} وحدك؟ حمّل سيغو الآن وتعرّف على من تريد.`,
  },
  pt: {
    districtTitle: ({ district, city }) => `${district}, ${city}: Sozinho? Baixe o Sigo agora`,
    districtH1: ({ district, city }) =>
      `Você está em ${district}, ${city} e sozinho? Baixe o Sigo e conheça quem quiser.`,
    neighborhoodTitle: ({ neighborhood, district, city }) =>
      `${neighborhood}, ${district}, ${city}: Sozinho? Baixe o Sigo`,
    neighborhoodH1: ({ neighborhood, district, city }) =>
      `Você está em ${neighborhood}, ${district}, ${city} e sozinho? Baixe o Sigo e conheça quem quiser.`,
  },
  fr: {
    districtTitle: ({ district, city }) => `${district}, ${city} : Seul ? Téléchargez Sigo`,
    districtH1: ({ district, city }) =>
      `Vous êtes à ${district}, ${city}, seul ? Téléchargez Sigo et rencontrez qui vous voulez.`,
    neighborhoodTitle: ({ neighborhood, district, city }) =>
      `${neighborhood}, ${district}, ${city} : Seul ? Téléchargez Sigo`,
    neighborhoodH1: ({ neighborhood, district, city }) =>
      `Vous êtes à ${neighborhood}, ${district}, ${city}, seul ? Téléchargez Sigo et rencontrez qui vous voulez.`,
  },
  de: {
    districtTitle: ({ district, city }) => `${district}, ${city}: Allein? Lade Sigo herunter`,
    districtH1: ({ district, city }) =>
      `Du bist in ${district}, ${city} – allein? Lade Sigo herunter und triff, wen du willst.`,
    neighborhoodTitle: ({ neighborhood, district, city }) =>
      `${neighborhood}, ${district}, ${city}: Allein? Sigo laden`,
    neighborhoodH1: ({ neighborhood, district, city }) =>
      `Du bist in ${neighborhood}, ${district}, ${city} – allein? Lade Sigo herunter und triff, wen du willst.`,
  },
  ru: {
    districtTitle: ({ district, city }) => `${district}, ${city}: Один? Скачай Sigo и знакомься`,
    districtH1: ({ district, city }) =>
      `Ты в ${district}, ${city} — один? Скачай Sigo и знакомься с кем хочешь.`,
    neighborhoodTitle: ({ neighborhood, district, city }) =>
      `${neighborhood}, ${district}, ${city}: Один? Скачай Sigo`,
    neighborhoodH1: ({ neighborhood, district, city }) =>
      `Ты в ${neighborhood}, ${district}, ${city} — один? Скачай Sigo и знакомься с кем хочешь.`,
  },
  hi: {
    districtTitle: ({ district, city }) => `${district}, ${city}: अकेले हो? Sigo डाउनलोड करें`,
    districtH1: ({ district, city }) =>
      `आप ${district}, ${city} में अकेले हैं? Sigo डाउनलोड करें और मनचाहे लोगों से मिलें।`,
    neighborhoodTitle: ({ neighborhood, district, city }) =>
      `${neighborhood}, ${district}, ${city}: अकेले? Sigo डाउनलोड करें`,
    neighborhoodH1: ({ neighborhood, district, city }) =>
      `आप ${neighborhood}, ${district}, ${city} में अकेले हैं? Sigo डाउनलोड करें और मनचाहे लोगों से मिलें।`,
  },
  id: {
    districtTitle: ({ district, city }) => `${district}, ${city}: Kesepian? Unduh Sigo sekarang`,
    districtH1: ({ district, city }) =>
      `Kamu di ${district}, ${city} dan kesepian? Unduh Sigo dan kenalan dengan siapa pun yang kamu mau.`,
    neighborhoodTitle: ({ neighborhood, district, city }) =>
      `${neighborhood}, ${district}, ${city}: Kesepian? Unduh Sigo`,
    neighborhoodH1: ({ neighborhood, district, city }) =>
      `Kamu di ${neighborhood}, ${district}, ${city} dan kesepian? Unduh Sigo dan kenalan dengan siapa pun yang kamu mau.`,
  },
  th: {
    districtTitle: ({ district, city }) => `${district}, ${city}: เหงาหรอ? ดาวน์โหลด Sigo เลย`,
    districtH1: ({ district, city }) =>
      `คุณอยู่ที่ ${district}, ${city} และเหงาหรอ? ดาวน์โหลด Sigo แล้วพบกับคนที่คุณต้องการได้เลย`,
    neighborhoodTitle: ({ neighborhood, district, city }) =>
      `${neighborhood}, ${district}, ${city}: เหงาหรอ? โหลด Sigo`,
    neighborhoodH1: ({ neighborhood, district, city }) =>
      `คุณอยู่ที่ ${neighborhood}, ${district}, ${city} และเหงาหรอ? ดาวน์โหลด Sigo แล้วพบกับคนที่คุณต้องการได้เลย`,
  },
  ja: {
    districtTitle: ({ district, city }) => `${district}・${city}：ひとり？Sigoを今すぐDL`,
    districtH1: ({ district, city }) =>
      `${city}の${district}にいるけれど、ひとり？Sigoをダウンロードして好きな人と出会おう。`,
    neighborhoodTitle: ({ neighborhood, district, city }) =>
      `${neighborhood}・${district}・${city}：ひとり？Sigo`,
    neighborhoodH1: ({ neighborhood, district, city }) =>
      `${city}${district}の${neighborhood}にいるけれど、ひとり？Sigoをダウンロードして好きな人と出会おう。`,
  },
  ko: {
    districtTitle: ({ district, city }) => `${district}, ${city}: 외로워요? Sigo 받기`,
    districtH1: ({ district, city }) =>
      `${city} ${district}에 혼자 있나요? 지금 Sigo를 받고 원하는 사람을 만나보세요.`,
    neighborhoodTitle: ({ neighborhood, district, city }) =>
      `${neighborhood}, ${district}: 혼자? Sigo 받기`,
    neighborhoodH1: ({ neighborhood, district, city }) =>
      `${city} ${district} ${neighborhood}에 혼자 있나요? 지금 Sigo를 받고 원하는 사람을 만나보세요.`,
  },
  zh: {
    districtTitle: ({ district, city }) => `${district}·${city}：一个人？立即下载Sigo`,
    districtH1: ({ district, city }) =>
      `你在${city}${district}，一个人吗？立即下载Sigo，认识你想认识的人。`,
    neighborhoodTitle: ({ neighborhood, district, city }) =>
      `${neighborhood}·${district}·${city}：一个人？下载Sigo`,
    neighborhoodH1: ({ neighborhood, district, city }) =>
      `你在${city}${district}${neighborhood}，一个人吗？立即下载Sigo，认识你想认识的人。`,
  },
  ms: {
    districtTitle: ({ district, city }) =>
      `${district}, ${city}: Keseorangan? Muat Turun Sigo`,
    districtH1: ({ district, city }) =>
      `Anda di ${district}, ${city} dan keseorangan? Muat turun Sigo dan kenali sesiapa yang anda mahu.`,
    neighborhoodTitle: ({ neighborhood, district, city }) =>
      `${neighborhood}, ${district}, ${city}: Keseorangan? Sigo`,
    neighborhoodH1: ({ neighborhood, district, city }) =>
      `Anda di ${neighborhood}, ${district}, ${city} dan keseorangan? Muat turun Sigo dan kenali sesiapa yang anda mahu.`,
  },
  fa: {
    districtTitle: ({ district, city }) =>
      `${district}، ${city}: تنها هستی؟ همین حالا Sigo را نصب کن`,
    districtH1: ({ district, city }) =>
      `در ${district}، ${city} هستی و تنهایی؟ همین حالا Sigo را نصب کن و با هر کسی که می‌خواهی آشنا شو.`,
    neighborhoodTitle: ({ neighborhood, district, city }) =>
      `${neighborhood}، ${district}، ${city}: تنها هستی؟ Sigo`,
    neighborhoodH1: ({ neighborhood, district, city }) =>
      `در ${neighborhood}، ${district}، ${city} هستی و تنهایی؟ همین حالا Sigo را نصب کن و با هر کسی که می‌خواهی آشنا شو.`,
  },
};

function fill(text, vars) {
  return String(text).replace(/\{(district|city|areas|country|neighborhood)\}/g, (_, key) => vars[key] || '');
}

// Shared local-copy builder for district and neighbourhood pages. `templateVars`
// feed the long-form template placeholders; `hookVars` feed the short hook. The
// filled copy then goes through the language-pack variation layer so supporting
// sentences and FAQs differ per page while every translation stays in-language.
export function buildLocalizedCopy(language, kind, templateVars, hookVars = templateVars, seed = '', index = 0) {
  const build = TEMPLATES[language] || TEMPLATES.en;
  const hooks = HOOKS[language] || HOOKS.en;
  const copy = build(templateVars);
  const filled = {
    title: fill(copy.title, templateVars),
    description: fill(copy.description, templateVars),
    h1: fill(copy.h1, templateVars),
    intro: fill(copy.intro, templateVars),
    sections: copy.sections.map((section) => ({
      h: fill(section.h, templateVars),
      p: fill(section.p, templateVars),
    })),
    faqs: copy.faqs.map((faq) => ({
      q: fill(faq.q, templateVars),
      a: fill(faq.a, templateVars),
    })),
  };
  const varied = diversifyLocalizedCopy(filled, { language, kind, seed, index });
  const titleHook = hooks[`${kind}Title`];
  return {
    meta: {
      title: titleHook ? fill(titleHook(hookVars), hookVars) : varied.title,
      description: varied.description,
    },
    h1: varied.h1,
    intro: varied.intro,
    sections: varied.sections,
    faqs: varied.faqs,
  };
}

function buildDistrict(city, entry, index, slug) {
  const otherAreas = splitAreas(city.language, city.areas).filter((name) => name !== entry);
  const areas = otherAreas.length ? otherAreas.join(', ') : entry;
  const vars = {
    district: entry,
    city: city.name,
    country: city.countryName,
    areas,
  };
  let loaded = null;
  const load = () => {
    if (loaded) return loaded;
    const copy =
      city.language === 'tr'
        ? buildTrDistrictCopy({ city, district: entry, areas })
        : buildLocalizedCopy(
            city.language,
            'district',
            vars,
            vars,
            `${city.countrySlug}/${city.slug}/${slug}`,
            index,
          );
    loaded = {
      meta: copy.meta || { title: copy.title, description: copy.description },
      h1: copy.h1,
      intro: copy.intro,
      sections: copy.sections,
      faqs: copy.faqs,
    };
    return loaded;
  };
  return {
    key: `${city.key}-${slug}`,
    districtKey: `${city.cityKey}-d${index + 1}`,
    cityKey: city.cityKey,
    cityName: city.name,
    citySlug: city.slug,
    countryKey: city.countryKey,
    countryName: city.countryName,
    countrySlug: city.countrySlug,
    language: city.language,
    slug,
    hreflang: city.hreflang,
    name: entry,
    get meta() {
      return load().meta;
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
  };
}

export function districtPath(district) {
  return `/${district.language}/${district.countrySlug}/${district.citySlug}/${district.slug}/`;
}

function buildCityDistricts(city) {
  const parts = splitAreas(city.language, city.areas);
  const used = new Set();
  const districts = [];
  parts.forEach((name, index) => {
    let slug = slugifyArea(name);
    if (!slug || slug.length > 56) slug = `area-${index + 1}`;
    let unique = slug;
    let suffix = 2;
    while (used.has(unique)) {
      unique = `${slug}-${suffix}`;
      suffix += 1;
    }
    used.add(unique);
    districts.push(buildDistrict(city, name, index, unique));
  });
  return districts;
}

export const DISTRICTS = CITIES.flatMap((city) => buildCityDistricts(city));

export function districtsForCity(cityKey, language) {
  return DISTRICTS.filter(
    (district) => district.cityKey === cityKey && (!language || district.language === language),
  );
}

export function getDistrictPage(language, countrySlug, citySlug, districtSlug) {
  return (
    DISTRICTS.find(
      (district) =>
        district.language === language &&
        district.countrySlug === countrySlug &&
        district.citySlug === citySlug &&
        district.slug === districtSlug,
    ) || null
  );
}

export { cityPath };
