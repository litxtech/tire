// Call-first and chat-now intent pages for every Sigo language.
// Each language has its own slugs and copy. Product facts stay the same:
// adults 18+, approximate distance, private chat first, calls only by mutual
// consent, optional feed and live rooms instead of random roulette, optional coins, same account
// across iOS, Android and web.

export const CALL_EXTRA_TOPICS = [
  'oneOnOneCall',
  'voiceCall',
  'liveCall',
  'chatNow',
  'languageExchange',
  'newFriends',
];

const CALL_LANGS = {
  en: {
    topics: {
      oneOnOneCall: { slug: '1v1-video-call', label: `1v1 video call` },
      voiceCall: { slug: 'voice-chat', label: `voice chat` },
      liveCall: { slug: 'live-video-call', label: `live video call` },
      chatNow: { slug: 'chat-now', label: `chat now` },
      languageExchange: { slug: 'language-exchange-chat', label: `language exchange chat` },
      newFriends: { slug: 'make-friends-online', label: `make friends online` },
    },
    t: {
      title: `{label} — private and nearby on Sigo`,
      description: `Looking for {label}? Sigo lets you browse nearby adult profiles, chat privately with translation and start a voice or video call only when both agree. 18+.`,
      h1: `{label}: start with a private hello.`,
      intro: `On Sigo, {label} is not a random camera roulette. You browse nearby adult profiles by approximate distance, send a private message first, and move to a voice or video call only when both of you agree; in-chat translation helps when languages differ.`,
      sections: [
        [`How {label} works on Sigo`, `Open a profile near you, read what you have in common and send a simple hello. Sigo is chat-first: you pick the profile, not a crowded room or a forced roulette. The conversation stays between the two of you, and the camera opens only from an existing chat after you both say yes.`],
        [`Consent, privacy and adult boundaries`, `Sigo is for adults 18 and over. Your exact location is never shown; discovery uses approximate distance. Block and report are available in profiles, chats and calls, you can decline an incoming call or keep the camera off, and you can leave a conversation at any time.`],
        [`Free to start, synced on phone and web`, `Downloading Sigo, browsing profiles and messaging are free. Coins are optional and used for virtual gifts and select extras; if a video call has a per-minute coin rate, the app shows it before the call starts. Your account works on iOS, Android and the web app and an optional VIP subscription unlocks extra features where available.`],
      ],
      faqs: [
        [`How does {label} work on Sigo?`, `It starts with a profile and a private message, not a random pairing. When both people agree, the chat can move to a 1v1 voice or video call, and messages can be translated in the conversation if you speak different languages.`],
        [`Is Sigo a random roulette or anonymous chat?`, `No. Sigo is chat-first: you choose nearby adult profiles, message privately and decide together whether to call. There is no anonymous worldwide camera roulette, and posting or going live stays optional.`],
        [`Is {label} free, or do I need coins?`, `Downloading, browsing and messaging are free. Coins are optional for virtual gifts and some extras; calls with a coin rate show the price before connecting, and an optional VIP subscription is available for extra features.`],
      ],
    },
  },
  tr: {
    topics: {
      oneOnOneCall: {
        slug: 'birebir-goruntulu-gorusme',
        label: `1v1 görüntülü sohbet`,
        title: `1v1 görüntülü sohbet — ücretsiz başla, Sigo'da özel`,
        description: `1v1 görüntülü sohbet: Sigo'yu indirmek ve yazışmak ücretsiz. Yakınındaki 18+ profillerini gör, özel mesaj at, arama yalnızca iki taraf isterse başlar.`,
      },
      voiceCall: { slug: 'sesli-sohbet', label: `sesli sohbet` },
      liveCall: { slug: 'canli-goruntulu-gorusme', label: `canlı 1v1 görüntülü sohbet` },
      chatNow: { slug: 'hemen-sohbet', label: `hemen sohbet` },
      languageExchange: { slug: 'dil-degisimi-sohbeti', label: `dil değişimi sohbeti` },
      newFriends: { slug: 'internetten-arkadas-bulma', label: `internetten arkadaş bulma` },
    },
    t: {
      title: `{label} — Sigo'da özel ve güvenli`,
      description: `{label} arıyorsan Sigo'da yakınındaki yetişkin profillerini keşfet, özel mesajlaş ve sesli ya da görüntülü görüşmeyi iki taraf da istediğinde başlat. 18+.`,
      h1: `{label}: özel bir merhabayla başlar.`,
      intro: `Sigo'da {label} rastgele kamera ruleti değildir. Yakınındaki 18+ profilleri yaklaşık mesafeyle görür, önce özel mesaj yazarsın; sesli veya görüntülü görüşme yalnızca iki taraf da onayladığında mevcut sohbetten başlar. Dil farklıysa sohbet içi çeviri yardımcı olur.`,
      sections: [
        [`Sigo'da {label} nasıl işler?`, `Yakınındaki bir profili aç, ortak noktalarınıza bak ve basit bir merhaba gönder. Sigo önce sohbet odaklıdır: kalabalık bir oda veya zorunlu rulet yerine profili sen seçersin. Konuşma ikinizin arasında kalır ve kamera ancak mevcut sohbetten, iki taraf da istediğinde açılır.`],
        [`Rıza, gizlilik ve 18+ sınırlar`, `Sigo yalnızca 18 yaş ve üzeri yetişkinler içindir. Tam konumun asla gösterilmez; keşif yaklaşık mesafeyle çalışır. Profil, sohbet ve aramalarda engelle ve bildir her zaman elinin altındadır; aramayı reddedebilir, kamerayı kapalı tutabilir veya konuşmayı istediğin an bitirebilirsin.`],
        [`Ücretsiz başla, telefon ve webde devam et`, `Sigo'yu indirmek, profilleri görmek ve mesajlaşmak ücretsizdir. Coin'ler isteğe bağlıdır; sanal hediyeler ve seçili ekstralar için kullanılır. Dakika başına coin ücreti olan aramalarda ücret bağlanmadan önce gösterilir. Aynı hesap iOS, Android ve web uygulamasında çalışır; isteğe bağlı VIP abonelik ek özellikler sunar.`],
      ],
      faqs: [
        [`Sigo'da {label} nasıl çalışır?`, `Rastgele eşleşmeyle değil, bir profil ve özel mesajla başlar. İki taraf da istediğinde sohbet 1v1 sesli veya görüntülü aramaya dönüşebilir; farklı dillerde mesajlar sohbet içinde çevrilebilir.`],
        [`Sigo rastgele rulet mi, anonim sohbet mi?`, `Hayır. Sigo önce sohbet odaklıdır: yakınındaki 18+ profilleri sen seçer, özel mesaj yazarsın ve arama yapıp yapmamaya birlikte karar verirsiniz. Anonim dünya ruleti yoktur; paylaşım ve canlı yayın ise tamamen isteğe bağlı.`],
        [`{label} ücretsiz mi, coin gerekiyor mu?`, `İndirmek, gezinmek ve mesajlaşmak ücretsizdir. Coin'ler sanal hediyeler ve bazı ekstralar için isteğe bağlıdır; coin ücretli aramalarda fiyat bağlanmadan önce gösterilir ve isteğe bağlı VIP abonelik mevcuttur.`],
      ],
    },
  },
  es: {
    topics: {
      oneOnOneCall: {
        slug: 'videollamada-1v1',
        label: `videollamada 1v1`,
        title: `Videollamada 1v1 gratis — chat privado y cercano en Sigo`,
        description: `Videollamada 1v1 gratis para empezar: descarga Sigo, chatea en privado con adultos cercanos y pasa a llamada de vídeo solo cuando ambos queréis. Traducción y 18+.`,
      },
      voiceCall: { slug: 'llamada-de-voz', label: `llamada de voz` },
      liveCall: { slug: 'videollamada-en-vivo', label: `videollamada en vivo` },
      chatNow: { slug: 'chatear-ahora', label: `chatear ahora` },
      languageExchange: { slug: 'intercambio-de-idiomas', label: `intercambio de idiomas` },
      newFriends: { slug: 'hacer-amigos-online', label: `hacer amigos online` },
    },
    t: {
      title: `{label} — privado y cercano en Sigo`,
      description: `¿Buscas {label}? En Sigo exploras perfiles adultos cercanos, chateas en privado con traducción y pasas a llamada de voz o vídeo solo cuando ambos queréis. 18+.`,
      h1: `{label}: empieza con un hola en privado.`,
      intro: `En Sigo, {label} no es una ruleta de cámara al azar. Ves perfiles adultos cercanos por distancia aproximada, escribes primero en privado y solo pasas a una llamada de voz o vídeo cuando ambos estáis de acuerdo; la traducción integrada ayuda si habláis idiomas distintos.`,
      sections: [
        [`Cómo funciona {label} en Sigo`, `Abre un perfil cercano, mira qué tenéis en común y envía un saludo sencillo. No hay muro público, sala de grupo ni emparejamiento instantáneo con desconocidos: la conversación queda entre vosotros y la cámara solo se abre desde un chat existente cuando ambos decís que sí.`],
        [`Consentimiento, privacidad y límites 18+`, `Sigo es solo para adultos de 18 años o más. Tu ubicación exacta nunca se muestra; el descubrimiento usa distancia aproximada. Bloquear y reportar están disponibles en perfiles, chats y llamadas, y puedes rechazar una llamada, mantener la cámara apagada o terminar la conversación cuando quieras.`],
        [`Empieza gratis y sigue en móvil o web`, `Descargar Sigo, explorar perfiles y enviar mensajes es gratis. Las monedas son opcionales y sirven para regalos virtuales y extras seleccionados; si una videollamada tiene tarifa por minuto en monedas, se muestra antes de conectar. La misma cuenta funciona en iOS, Android y web y cuenta con suscripción VIP opcional.`],
      ],
      faqs: [
        [`¿Cómo funciona {label} en Sigo?`, `Empieza con un perfil y un mensaje privado, no con un emparejamiento aleatorio. Cuando ambas personas aceptan, el chat puede pasar a una llamada 1v1 de voz o vídeo, y los mensajes pueden traducirse dentro de la conversación si habláis idiomas distintos.`],
        [`¿Sigo es una ruleta aleatoria o chat anónimo?`, `No. Sigo no tiene muro público, salas grupales ni ruleta mundial aleatoria. Tú eliges perfiles adultos cercanos, escribes en privado y decidís juntos si queréis llamar.`],
        [`¿{label} es gratis o necesita monedas?`, `Descargar, explorar y enviar mensajes es gratis. Las monedas son opcionales para regalos virtuales y algunos extras; las llamadas con tarifa en monedas muestran el precio antes de conectar y hay suscripción VIP opcional para funciones extra.`],
      ],
    },
  },
  ar: {
    topics: {
      oneOnOneCall: {
        slug: 'mukalama-fidyu-fardiya',
        label: `دردشة فيديو 1v1`,
        description: `تبحث عن دردشة فيديو 1v1 أو مكالمة فيديو فردية؟ في Sigo تتصفح ملفات بالغين قريبين، تراسل بخصوصية وتنتقل إلى المكالمة بموافقة الطرفين. ترجمة مدمجة، 18+.`,
      },
      voiceCall: { slug: 'mukalama-sawtiya', label: `مكالمة صوتية` },
      liveCall: { slug: 'mukalama-fidyu-mubashira', label: `مكالمة فيديو مباشرة` },
      chatNow: { slug: 'dardasha-alan', label: `دردشة الآن` },
      languageExchange: { slug: 'tabadul-lughawi', label: `تبادل لغوي` },
      newFriends: { slug: 'asdiqaa-online', label: `تكوين صداقات عبر الإنترنت` },
    },
    t: {
      title: `{label} — خاصة وآمنة على Sigo`,
      description: `تبحث عن {label}؟ على Sigo تتصفح ملفات البالغين القريبة، تدردش بخصوصية مع ترجمة فورية وتنتقل إلى مكالمة صوتية أو مرئية فقط عندما يوافق الطرفان. 18+.`,
      h1: `{label}: تبدأ بتحية خاصة.`,
      intro: `على Sigo، {label} ليست عجلة كاميرا عشوائية. ترى ملفات البالغين القريبين حسب المسافة التقريبية، ترسل رسالة خاصة أولاً، ولا تنتقل إلى مكالمة صوتية أو مرئية إلا عندما يوافق الطرفان؛ وتساعد الترجمة داخل الدردشة إذا اختلفت اللغة.`,
      sections: [
        [`كيف يعمل {label} على Sigo`, `افتح ملفاً قريباً، اقرأ ما تشتركان فيه وأرسل تحية بسيطة. الحائط العام اختياري، والغرف الجماعية عند الرغبة ولا مطابقة عشوائية فورية مع الغرباء: تبقى المحادثة بينكما، ولا تفتح الكاميرا إلا من دردشة موجودة وبعد موافقتكما.`],
        [`الموافقة والخصوصية وحدود 18+`, `Sigo مخصص للبالغين من عمر 18 عاماً وأكثر فقط. لا يظهر موقعك الدقيق أبداً؛ يعتمد الاكتشاف على مسافة تقريبية. الحظر والإبلاغ متاحان في الملفات والدردشات والمكالمات، ويمكنك رفض المكالمة أو إبقاء الكاميرا مغلقة أو إنهاء المحادثة في أي وقت.`],
        [`ابدأ مجاناً وتابع على الهاتف والويب`, `تنزيل Sigo وتصفح الملفات وإرسال الرسائل مجاني. العملات اختيارية وتستخدم للهدايا الافتراضية وبعض الإضافات؛ إذا كانت مكالمة الفيديو تتطلب سعراً بالعملات لكل دقيقة فسيظهر قبل بدء المكالمة. الحساب نفسه يعمل على iOS وAndroid والويب مع اشتراك VIP اختياري لمزايا إضافية.`],
      ],
      faqs: [
        [`كيف يعمل {label} على Sigo؟`, `يبدأ بملف ورسالة خاصة، لا بمطابقة عشوائية. عندما يوافق الطرفان، يمكن للدردشة أن تنتقل إلى مكالمة صوتية أو مرئية 1v1، ويمكن ترجمة الرسائل داخل المحادثة عند اختلاف اللغة.`],
        [`هل Sigo عجلة عشوائية أو دردشة مجهولة؟`, `لا. Sigo مبني على الدردشة الخاصة: الحائط العام والغرف الجماعية اختياريان، ولا عجلة عالمية عشوائية. تختار ملفات البالغين القريبة، تراسل بخصوصية، وتقرران معاً إن كنتما تريدان المكالمة.`],
        [`هل {label} مجانية أم تحتاج عملات؟`, `التنزيل والتصفح وإرسال الرسائل مجاني. العملات اختيارية للهدايا الافتراضية وبعض الإضافات؛ المكالمات ذات السعر بالعملات تعرض السعر قبل الاتصال، ويتوفر اشتراك VIP اختياري لمزايا إضافية.`],
      ],
    },
  },
  fil: {
    topics: {
      oneOnOneCall: { slug: '1v1-video-call', label: `1v1 video call` },
      voiceCall: { slug: 'voice-call', label: `voice call` },
      liveCall: { slug: 'live-video-call', label: `live video call` },
      chatNow: { slug: 'chat-now', label: `chat now` },
      languageExchange: { slug: 'language-exchange', label: `language exchange` },
      newFriends: { slug: 'make-friends-online', label: `make friends online` },
    },
    t: {
      title: `{label} — pribado at malapit sa Sigo`,
      description: `{label}? Sa Sigo, tingnan ang malalapit na adult profile, mag-chat nang pribado na may translation at lumipat sa voice o video call kapag parehong pumayag. 18+.`,
      h1: `{label}: magsimula sa pribadong kumusta.`,
      intro: `Sa Sigo, ang {label} ay hindi random na camera roulette. Titingnan mo muna ang malalapit na adult profile ayon sa tinatayang distansya, magse-send ng pribadong mensahe, at lumilipat sa voice o video call kapag pareho nang pumayag; tumutulong ang translation sa chat kapag magkaiba ang wika.`,
      sections: [
        [`Paano gumagana ang {label} sa Sigo`, `Buksan ang isang malapit na profile, tingnan ang common interests at magsimula sa simpleng kumusta. Ang feed, ang group room at ang matching ay opsyonal at opt-in: mananatili sa inyong dalawa ang usapan, at ang camera ay bubukas lamang mula sa existing chat kapag parehong sumagot ng oo.`],
        [`Pahintulot, privacy at hangganan ng 18+`, `Para sa mga adultong 18 pataas lamang ang Sigo. Hindi ipinapakita ang eksaktong lokasyon; tinatayang distansya lang ang ginagamit sa paghahanap. Laging available ang block at report sa profile, chat at call, at puwede kang tumanggi sa tawag, huwag buksan ang camera o tapusin ang usapan anumang oras.`],
        [`Libreng simula, pareho sa phone at web`, `Libre ang pag-download ng Sigo, pagtingin sa profile at pag-message. Opsyonal ang coins at para sa virtual gifts at ilang extras; kung may per-minute coin rate ang video call, ipinapakita ito bago magsimula. Gumagana ang parehong account sa iOS, Android at web, at may opsyonal na VIP subscription para sa dagdag na features.`],
      ],
      faqs: [
        [`Paano gumagana ang {label} sa Sigo?`, `Nagsisimula ito sa profile at pribadong mensahe, hindi sa random matching. Kapag parehong pumayag, puwedeng lumipat ang chat sa 1v1 voice o video call, at puwedeng i-translate ang mga mensahe sa usapan kapag magkaiba ang wika.`],
        [`Random roulette ba ang Sigo o anonymous chat?`, `Hindi. Ang Sigo ay profile-based at hindi anonymous: opsyonal ang feed, may group rooms na ikaw ang pumipili, at opt-in ang match. Ikaw ang pumipili ng malalapit na adult profile, nagme-message nang pribado at magkasama kayong nagpapasya kung tatawag.`],
        [`Libre ba ang {label} o kailangan ng coins?`, `Libre ang pag-download, pag-browse at pag-message. Opsyonal ang coins para sa virtual gifts at ilang extras; ipinapakita ang presyo bago mag-connect sa mga call na may coin rate, at may opsyonal na VIP subscription para sa dagdag na features.`],
      ],
    },
  },
  pt: {
    topics: {
      oneOnOneCall: { slug: 'chamada-de-video-1v1', label: `chamada de vídeo 1v1` },
      voiceCall: { slug: 'chamada-de-voz', label: `chamada de voz` },
      liveCall: { slug: 'videochamada-ao-vivo', label: `videochamada ao vivo` },
      chatNow: { slug: 'conversar-agora', label: `conversar agora` },
      languageExchange: { slug: 'intercambio-de-idiomas', label: `intercâmbio de idiomas` },
      newFriends: { slug: 'fazer-amigos-online', label: `fazer amigos online` },
    },
    t: {
      title: `{label} — privado e perto no Sigo`,
      description: `Procurando {label}? No Sigo você vê perfis adultos próximos, conversa em particular com tradução e passa para chamada de voz ou vídeo só quando os dois concordam. 18+.`,
      h1: `{label}: comece com um oi em particular.`,
      intro: `No Sigo, {label} não é uma roleta de câmera aleatória. Você explora perfis adultos próximos por distância aproximada, envia uma mensagem privada primeiro e só passa para uma chamada de voz ou vídeo quando os dois concordam; a tradução no chat ajuda quando os idiomas são diferentes.`,
      sections: [
        [`Como funciona {label} no Sigo`, `Abra um perfil próximo, veja o que vocês têm em comum e mande um oi simples. Não há mural público, sala em grupo nem pareamento instantâneo com estranhos: a conversa fica entre vocês e a câmera só abre dentro de um chat existente quando os dois dizem sim.`],
        [`Consentimento, privacidade e limites 18+`, `O Sigo é só para adultos de 18 anos ou mais. Sua localização exata nunca é mostrada; a descoberta usa distância aproximada. Bloquear e denunciar estão disponíveis em perfis, chats e chamadas, e você pode recusar uma chamada, manter a câmera fechada ou encerrar a conversa quando quiser.`],
        [`Comece grátis e continue no celular ou na web`, `Baixar o Sigo, navegar por perfis e enviar mensagens é grátis. As moedas são opcionais e servem para presentes virtuais e extras selecionados; se uma videochamada tiver tarifa por minuto em moedas, o valor aparece antes de conectar. A mesma conta funciona no iOS, Android e web e tem assinatura VIP opcional para recursos extras.`],
      ],
      faqs: [
        [`Como funciona {label} no Sigo?`, `Começa com um perfil e uma mensagem privada, não com pareamento aleatório. Quando as duas pessoas concordam, o chat pode virar uma chamada 1v1 de voz ou vídeo, e as mensagens podem ser traduzidas na conversa se os idiomas forem diferentes.`],
        [`O Sigo é uma roleta aleatória ou chat anônimo?`, `Não. O Sigo não tem mural público, salas em grupo nem roleta mundial aleatória. Você escolhe perfis adultos próximos, conversa em particular e decide junto se quer chamar.`],
        [`{label} é grátis ou precisa de moedas?`, `Baixar, navegar e enviar mensagens é grátis. As moedas são opcionais para presentes virtuais e alguns extras; chamadas com tarifa em moedas mostram o preço antes de conectar e há assinatura VIP opcional para recursos extras.`],
      ],
    },
  },
  fr: {
    topics: {
      oneOnOneCall: { slug: 'appel-video-1v1', label: `appel vidéo 1v1` },
      voiceCall: { slug: 'appel-vocal', label: `appel vocal` },
      liveCall: { slug: 'appel-video-en-direct', label: `appel vidéo en direct` },
      chatNow: { slug: 'discuter-maintenant', label: `discuter maintenant` },
      languageExchange: { slug: 'echange-linguistique', label: `échange linguistique` },
      newFriends: { slug: 'rencontrer-des-amis-en-ligne', label: `rencontrer des amis en ligne` },
    },
    t: {
      title: `{label} — privé et proche sur Sigo`,
      description: `Sur Sigo, {label} démarre par un profil et un message privé : profils adultes proches, discussion traduite et appel seulement quand vous êtes d’accord. 18+.`,
      h1: `{label} : commencez par un bonjour privé.`,
      intro: `Sur Sigo, {label} n’est pas une roulette caméra aléatoire. Vous parcourez des profils adultes proches par distance approximative, envoyez d’abord un message privé et passez à un appel vocal ou vidéo seulement quand vous êtes d’accord tous les deux ; la traduction dans le chat aide si vos langues diffèrent.`,
      sections: [
        [`Comment fonctionne {label} sur Sigo`, `Ouvrez un profil proche, regardez vos points communs et envoyez un simple bonjour. Le fil est optionnel, de salon de groupe ni de mise en relation instantanée avec des inconnus : la conversation reste entre vous deux et la caméra ne s’ouvre que depuis un chat existant, quand vous dites oui tous les deux.`],
        [`Consentement, vie privée et limites 18+`, `Sigo est réservé aux adultes de 18 ans et plus. Votre position exacte n’est jamais affichée ; la découverte utilise une distance approximative. Bloquer et signaler sont disponibles dans les profils, chats et appels, et vous pouvez refuser un appel, garder la caméra éteinte ou quitter la conversation à tout moment.`],
        [`Commencez gratuitement, sur mobile ou sur le web`, `Télécharger Sigo, parcourir les profils et envoyer des messages est gratuit. Les pièces sont facultatives et servent aux cadeaux virtuels et à certains extras ; si un appel vidéo a un tarif par minute en pièces, il s’affiche avant la connexion. Le même compte fonctionne sur iOS, Android et le web, avec un abonnement VIP facultatif pour des fonctions supplémentaires.`],
      ],
      faqs: [
        [`Comment fonctionne {label} sur Sigo ?`, `Cela commence par un profil et un message privé, pas par une mise en relation aléatoire. Quand les deux personnes sont d’accord, le chat peut passer à un appel vocal ou vidéo 1v1, et les messages peuvent être traduits dans la conversation si les langues diffèrent.`],
        [`Sigo est-il une roulette aléatoire ou un chat anonyme ?`, `Non. Sigo privilégie la discussion privée, avec un fil et des salons optionnels, et sans roulette mondiale aléatoire. Vous choisissez des profils adultes proches, écrivez en privé et décidez ensemble de l’appel.`],
        [`{label} est-il gratuit ou faut-il des pièces ?`, `Télécharger, parcourir et envoyer des messages est gratuit. Les pièces sont facultatives pour les cadeaux virtuels et certains extras ; les appels avec un tarif en pièces affichent le prix avant la connexion et un abonnement VIP facultatif est proposé pour des fonctions supplémentaires.`],
      ],
    },
  },
  de: {
    topics: {
      oneOnOneCall: { slug: '1v1-videoanruf', label: `1v1-Videoanruf` },
      voiceCall: { slug: 'sprachanruf', label: `Sprachanruf` },
      liveCall: { slug: 'live-videoanruf', label: `Live-Videoanruf` },
      chatNow: { slug: 'jetzt-chatten', label: `jetzt chatten` },
      languageExchange: { slug: 'sprachaustausch', label: `Sprachaustausch` },
      newFriends: { slug: 'online-freunde-finden', label: `online Freunde finden` },
    },
    t: {
      title: `{label} — privat und in der Nähe auf Sigo`,
      description: `{label} gesucht? Bei Sigo siehst du Profile Erwachsener in der Nähe, schreibst privat mit Übersetzung und startest Sprach- oder Videoanrufe nur wenn beide zustimmen. 18+.`,
      h1: `{label}: beginnt mit einem privaten Hallo.`,
      intro: `Bei Sigo ist {label} kein zufälliges Kamera-Roulette. Du siehst Profile von Erwachsenen in der Nähe nach ungefährer Entfernung, schreibst zuerst eine private Nachricht und startest einen Sprach- oder Videoanruf nur, wenn ihr beide zustimmt; die Übersetzung im Chat hilft bei verschiedenen Sprachen.`,
      sections: [
        [`So funktioniert {label} auf Sigo`, `Öffne ein Profil in deiner Nähe, sieh dir Gemeinsamkeiten an und schick ein einfaches Hallo. Es gibt einen optionalen Feed, keinen Gruppenraum und kein sofortiges Zufalls-Matching: Das Gespräch bleibt zwischen euch beiden, und die Kamera öffnet sich nur aus einem bestehenden Chat, wenn ihr beide zustimmt.`],
        [`Zustimmung, Privatsphäre und 18+-Grenzen`, `Sigo ist nur für Erwachsene ab 18 Jahren. Dein genauer Standort wird nie angezeigt; die Umgebungssuche nutzt eine ungefähre Entfernung. Blockieren und Melden sind in Profilen, Chats und Anrufen verfügbar, und du kannst einen Anruf ablehnen, die Kamera aus lassen oder das Gespräch jederzeit beenden.`],
        [`Kostenlos starten, auf Handy und Web weiter`, `Sigo herunterladen, Profile ansehen und Nachrichten senden ist kostenlos. Coins sind optional und dienen virtuellen Geschenken und ausgewählten Extras; hat ein Videoanruf einen Coin-Preis pro Minute, wird er vor dem Verbinden angezeigt. Dasselbe Konto funktioniert auf iOS, Android und im Web, mit optionalem VIP-Abo für Zusatzfunktionen.`],
      ],
      faqs: [
        [`Wie funktioniert {label} auf Sigo?`, `Es beginnt mit einem Profil und einer privaten Nachricht, nicht mit Zufalls-Matching. Wenn beide zustimmen, kann der Chat zu einem 1v1-Sprach- oder Videoanruf werden; Nachrichten lassen sich im Gespräch übersetzen, wenn die Sprachen verschieden sind.`],
        [`Ist Sigo ein Zufalls-Roulette oder anonymer Chat?`, `Nein. Sigo hat einen optionalen Feed, keine Party-Gruppenräume und kein zufälliges weltweites Roulette. Du wählst Profile von Erwachsenen in der Nähe, schreibst privat und entscheidet gemeinsam über einen Anruf.`],
        [`Ist {label} kostenlos oder brauche ich Coins?`, `Herunterladen, Stöbern und Nachrichten senden ist kostenlos. Coins sind optional für virtuelle Geschenke und einige Extras; Anrufe mit Coin-Preis zeigen den Preis vor dem Verbinden, und ein optionales VIP-Abo bietet Zusatzfunktionen.`],
      ],
    },
  },
  ru: {
    topics: {
      oneOnOneCall: { slug: 'videozvonok-1-na-1', label: `видеозвонок 1 на 1` },
      voiceCall: { slug: 'golosovoy-zvonok', label: `голосовой звонок` },
      liveCall: { slug: 'zhivoy-videozvonok', label: `живой видеозвонок` },
      chatNow: { slug: 'chat-seychas', label: `чат сейчас` },
      languageExchange: { slug: 'yazykovoy-obmen', label: `языковой обмен` },
      newFriends: { slug: 'nayti-druzey-onlayn', label: `найти друзей онлайн` },
    },
    t: {
      title: `{label} — приватно и рядом в Sigo`,
      description: `Ищете {label}? В Sigo вы видите профили взрослых рядом, переписываетесь приватно с переводом и переходите к голосовому или видеозвонку только по согласию обоих. 18+.`,
      h1: `{label}: начните с личного привета.`,
      intro: `В Sigo {label} — не случайная видеорулетка. Вы смотрите профили взрослых рядом по примерному расстоянию, сначала пишете личное сообщение и переходите к голосовому или видеозвонку только когда оба согласны; встроенный перевод помогает, если языки разные.`,
      sections: [
        [`Как работает {label} в Sigo`, `Откройте профиль рядом, посмотрите общие интересы и отправьте простое приветствие. Здесь публичная лента необязательна, групповых комнат и мгновенного случайного подбора: разговор остаётся между вами двумя, а камера открывается только из существующей переписки и после согласия обоих.`],
        [`Согласие, приватность и границы 18+`, `Sigo только для взрослых от 18 лет. Ваше точное местоположение никогда не показывается; поиск рядом использует примерное расстояние. Жалоба и блокировка доступны в профилях, чатах и звонках, а вы можете отклонить звонок, оставить камеру выключенной или завершить разговор в любой момент.`],
        [`Начните бесплатно, продолжайте на телефоне и в веб`, `Скачать Sigo, смотреть профили и отправлять сообщения можно бесплатно. Монеты необязательны и нужны для виртуальных подарков и отдельных дополнений; если у видеозвонка есть цена в монетах за минуту, она показывается до соединения. Один аккаунт работает на iOS, Android и в веб-версии, есть необязательная VIP-подписка с дополнительными возможностями.`],
      ],
      faqs: [
        [`Как работает {label} в Sigo?`, `Всё начинается с профиля и личного сообщения, а не со случайного подбора. Когда оба согласны, переписка может перейти в голосовой или видеозвонок 1 на 1, а сообщения можно переводить прямо в чате, если языки разные.`],
        [`Sigo — это случайная рулетка или анонимный чат?`, `Лента в Sigo — по желанию, групповые комнаты открыты по вашему выбору, а случайной мировой рулетки нет. Вы выбираете профили взрослых рядом, пишете приватно и вместе решаете, звонить ли.`],
        [`{label} бесплатен или нужны монеты?`, `Скачивание, просмотр профилей и сообщения бесплатны. Монеты необязательны и предназначены для виртуальных подарков и некоторых дополнений; у звонков с ценой в монетах стоимость видна до соединения, а VIP-подписка необязательна и даёт дополнительные возможности.`],
      ],
    },
  },
  hi: {
    topics: {
      oneOnOneCall: { slug: '1v1-video-call', label: `1v1 वीडियो कॉल` },
      voiceCall: { slug: 'voice-call', label: `वॉइस कॉल` },
      liveCall: { slug: 'live-video-call', label: `लाइव वीडियो कॉल` },
      chatNow: { slug: 'chat-now', label: `अभी चैट करें` },
      languageExchange: { slug: 'language-exchange', label: `भाषा एक्सचेंज चैट` },
      newFriends: { slug: 'make-friends-online', label: `ऑनलाइन दोस्त बनाएं` },
    },
    t: {
      title: `{label} — Sigo पर निजी और करीबी`,
      description: `{label} चाहिए? Sigo पर आस-पास के वयस्क प्रोफाइल देखें, ट्रांसलेशन के साथ निजी चैट करें और दोनों की सहमति पर ही वॉइस या वीडियो कॉल शुरू करें। 18+.`,
      h1: `{label}: एक निजी नमस्ते से शुरुआत।`,
      intro: `Sigo पर {label} कोई रैंडम कैमरा रूलेट नहीं है। आप आस-पास के वयस्क प्रोफाइल अनुमानित दूरी के आधार पर देखते हैं, पहले निजी मैसेज भेजते हैं और वॉइस या वीडियो कॉल पर तभी जाते हैं जब दोनों सहमत हों; भाषा अलग हो तो चैट में ट्रांसलेशन मदद करता है।`,
      sections: [
        [`Sigo पर {label} कैसे काम करता है`, `आस-पास का प्रोफाइल खोलें, साझा रुचियां देखें और सरल नमस्ते भेजें। यहां पब्लिक फीड और ग्रुप रूम वैकल्पिक हैं, तुरंत रैंडम मैचिंग नहीं है: बातचीत आप दोनों के बीच रहती है और कैमरा सिर्फ मौजूदा चैट से, दोनों की हां पर ही खुलता है।`],
        [`सहमति, प्राइवेसी और 18+ सीमाएं`, `Sigo केवल 18 वर्ष या उससे अधिक उम्र के वयस्कों के लिए है। आपकी सटीक लोकेशन कभी नहीं दिखाई जाती; खोज अनुमानित दूरी पर आधारित है। प्रोफाइल, चैट और कॉल में ब्लॉक और रिपोर्ट उपलब्ध है, और आप कॉल अस्वीकार कर सकते हैं, कैमरा बंद रख सकते हैं या बातचीत कभी भी छोड़ सकते हैं।`],
        [`मुफ्त शुरुआत, फोन और वेब दोनों पर`, `Sigo डाउनलोड करना, प्रोफाइल देखना और मैसेज भेजना मुफ्त है। सिक्के वैकल्पिक हैं और वर्चुअल गिफ्ट व कुछ एक्स्ट्रा के लिए हैं; अगर किसी वीडियो कॉल में प्रति मिनट सिक्कों का रेट है तो वह कनेक्ट होने से पहले दिखता है। एक ही अकाउंट iOS, Android और वेब पर चलता है, वैकल्पिक VIP सब्सक्रिप्शन अतिरिक्त सुविधाएं देता है।`],
      ],
      faqs: [
        [`Sigo पर {label} कैसे काम करता है?`, `शुरुआत प्रोफाइल और निजी मैसेज से होती है, रैंडम मैचिंग से नहीं। दोनों की सहमति पर चैट 1v1 वॉइस या वीडियो कॉल में बदल सकती है, और भाषा अलग होने पर मैसेज चैट में ही ट्रांसलेट हो सकते हैं।`],
        [`क्या Sigo रैंडम रूलेट या अनाम चैट है?`, `नहीं। Sigo में पब्लिक फीड और ग्रुप पार्टी रूम वैकल्पिक हैं, रैंडम वर्ल्डवाइड रूलेट नहीं है। आप आस-पास के वयस्क प्रोफाइल चुनते हैं, निजी मैसेज करते हैं और साथ मिलकर कॉल का फैसला लेते हैं।`],
        [`क्या {label} मुफ्त है या सिक्के चाहिए?`, `डाउनलोड, ब्राउजिंग और मैसेजिंग मुफ्त है। सिक्के वर्चुअल गिफ्ट और कुछ एक्स्ट्रा के लिए वैकल्पिक हैं; सिक्कों वाली कॉल में कीमत कनेक्ट से पहले दिखती है और वैकल्पिक VIP सब्सक्रिप्शन अतिरिक्त सुविधाएं देता है।`],
      ],
    },
  },
  id: {
    topics: {
      oneOnOneCall: { slug: 'panggilan-video-1v1', label: `panggilan video 1v1` },
      voiceCall: { slug: 'panggilan-suara', label: `panggilan suara` },
      liveCall: { slug: 'panggilan-video-langsung', label: `panggilan video langsung` },
      chatNow: { slug: 'chat-sekarang', label: `chat sekarang` },
      languageExchange: { slug: 'tukar-bahasa', label: `tukar bahasa` },
      newFriends: { slug: 'cari-teman-online', label: `cari teman online` },
    },
    t: {
      title: `{label} — privat dan dekat di Sigo`,
      description: `Cari {label}? Di Sigo kamu bisa melihat profil dewasa sekitar, chat privat dengan terjemahan, dan pindah ke panggilan suara atau video hanya saat keduanya setuju. 18+.`,
      h1: `{label}: mulai dari sapaan privat.`,
      intro: `Di Sigo, {label} bukan roulette kamera acak. Kamu melihat profil dewasa di sekitar berdasarkan perkiraan jarak, mengirim pesan privat dulu, dan baru pindah ke panggilan suara atau video saat keduanya setuju; terjemahan dalam chat membantu jika bahasanya berbeda.`,
      sections: [
        [`Cara kerja {label} di Sigo`, `Buka profil terdekat, lihat kesamaan kalian, dan kirim sapaan sederhana. Feed bersifat opsional, ruang grup, atau pencocokan acak instan: percakapan tetap di antara kalian berdua, dan kamera hanya terbuka dari chat yang sudah ada setelah keduanya setuju.`],
        [`Persetujuan, privasi, dan batas 18+`, `Sigo hanya untuk dewasa berusia 18 tahun ke atas. Lokasi persis kamu tidak pernah ditampilkan; penemuan memakai perkiraan jarak. Blokir dan laporkan tersedia di profil, chat, dan panggilan, dan kamu bisa menolak panggilan, membiarkan kamera mati, atau mengakhiri percakapan kapan saja.`],
        [`Mulai gratis, lanjut di ponsel dan web`, `Mengunduh Sigo, menjelajah profil, dan mengirim pesan itu gratis. Koin bersifat opsional untuk hadiah virtual dan beberapa ekstra; jika panggilan video punya tarif koin per menit, tarifnya tampil sebelum tersambung. Akun yang sama berjalan di iOS, Android, dan web dengan langganan VIP opsional untuk fitur tambahan.`],
      ],
      faqs: [
        [`Bagaimana {label} bekerja di Sigo?`, `Dimulai dari profil dan pesan privat, bukan pencocokan acak. Saat keduanya setuju, chat bisa beralih ke panggilan suara atau video 1v1, dan pesan bisa diterjemahkan di dalam percakapan jika bahasanya berbeda.`],
        [`Apakah Sigo roulette acak atau chat anonim?`, `Tidak. Sigo tidak punya feed publik, ruang grup, atau roulette dunia acak. Kamu memilih profil dewasa di sekitar, mengirim pesan privat, dan bersama-sama memutuskan untuk menelepon.`],
        [`Apakah {label} gratis atau butuh koin?`, `Mengunduh, menjelajah, dan mengirim pesan gratis. Koin opsional untuk hadiah virtual dan beberapa ekstra; panggilan dengan tarif koin menampilkan harga sebelum tersambung dan tersedia langganan VIP opsional untuk fitur tambahan.`],
      ],
    },
  },
  th: {
    topics: {
      oneOnOneCall: { slug: 'video-call-1v1', label: `วิดีโอคอล 1v1` },
      voiceCall: { slug: 'voice-call', label: `วอยซ์คอล` },
      liveCall: { slug: 'live-video-call', label: `วิดีโอคอลสด` },
      chatNow: { slug: 'chat-now', label: `แชทเลย` },
      languageExchange: { slug: 'language-exchange', label: `แลกเปลี่ยนภาษา` },
      newFriends: { slug: 'make-friends-online', label: `หาเพื่อนออนไลน์` },
    },
    t: {
      title: `{label} — เป็นส่วนตัวและใกล้ตัวบน Sigo`,
      description: `กำลังหา{label}อยู่ไหม? บน Sigo คุณดูโปรไฟล์ผู้ใหญ่ใกล้ตัว แชทส่วนตัวพร้อมแปลภาษา และเปลี่ยนเป็นวอยซ์หรือวิดีโอคอลเมื่อทั้งสองฝ่ายตกลงเท่านั้น 18+.`,
      h1: `{label}: เริ่มจากคำทักทายส่วนตัว`,
      intro: `บน Sigo {label} ไม่ใช่รูเล็ตกล้องสุ่ม คุณดูโปรไฟล์ผู้ใหญ่ใกล้ตัวตามระยะทางโดยประมาณ ส่งข้อความส่วนตัวก่อน แล้วจึงเปลี่ยนเป็นวอยซ์หรือวิดีโอคอลเมื่อทั้งสองฝ่ายตกลง และการแปลในแชทช่วยได้เมื่อคนละภาษา`,
      sections: [
        [`{label} ทำงานอย่างไรบน Sigo`, `เปิดโปรไฟล์ใกล้ตัว ดูสิ่งที่สนใจร่วมกัน แล้วส่งคำทักทายง่าย ๆ ฟีดสาธารณะเลือกได้ ห้องกลุ่ม หรือการจับคู่สุ่มทันที บทสนทนาอยู่ระหว่างคุณสองคน และกล้องจะเปิดจากแชทที่มีอยู่แล้วเมื่อทั้งสองฝ่ายตอบตกลงเท่านั้น`],
        [`ความยินยอม ความเป็นส่วนตัว และขอบเขต 18+`, `Sigo สำหรับผู้ใหญ่อายุ 18 ปีขึ้นไปเท่านั้น ตำแหน่งที่แน่นอนของคุณจะไม่แสดง การค้นหาใช้ระยะทางโดยประมาณ มีบล็อกและรายงานในโปรไฟล์ แชท และการโทร และคุณสามารถปฏิเสธสาย ปิดกล้อง หรือจบการสนทนาได้ทุกเมื่อ`],
        [`เริ่มฟรี ใช้ต่อได้ทั้งมือถือและเว็บ`, `ดาวน์โหลด Sigo ดูโปรไฟล์ และส่งข้อความได้ฟรี เหรียญเป็นตัวเลือกเสริมสำหรับของขวัญเสมือนและฟีเจอร์บางอย่าง หากวิดีโอคอลมีอัตราเหรียญต่อนาทีจะแสดงก่อนเชื่อมต่อ บัญชีเดียวใช้ได้บน iOS, Android และเว็บ และมีสมาชิก VIP แบบเลือกได้สำหรับฟีเจอร์เพิ่มเติม`],
      ],
      faqs: [
        [`{label} ทำงานอย่างไรบน Sigo`, `เริ่มจากโปรไฟล์และข้อความส่วนตัว ไม่ใช่การจับคู่สุ่ม เมื่อทั้งสองฝ่ายตกลง แชทสามารถเปลี่ยนเป็นวอยซ์หรือวิดีโอคอล 1v1 และข้อความแปลในบทสนทนาได้หากคนละภาษา`],
        [`Sigo เป็นรูเล็ตสุ่มหรือแชทนิรนามหรือไม่`, `ไม่ใช่ ใน Sigo การโพสต์เป็นตัวเลือก ห้องปาร์ตี้กลุ่ม หรือรูเล็ตสุ่มทั่วโลก คุณเลือกโปรไฟล์ผู้ใหญ่ใกล้ตัว แชทส่วนตัว และตัดสินใจร่วมกันว่าจะโทรหรือไม่`],
        [`{label} ฟรีหรือต้องใช้เหรียญ`, `ดาวน์โหลด ดูโปรไฟล์ และส่งข้อความฟรี เหรียญเป็นตัวเลือกสำหรับของขวัญเสมือนและส่วนเสริมบางอย่าง สายที่มีอัตราเหรียญจะแสดงราคาก่อนเชื่อมต่อ และมีสมาชิก VIP แบบเลือกได้สำหรับฟีเจอร์เพิ่มเติม`],
      ],
    },
  },
  ja: {
    topics: {
      oneOnOneCall: { slug: '1v1-bideo-tsuwa', label: `1v1ビデオ通話` },
      voiceCall: { slug: 'boisu-tsuwa', label: `ボイス通話` },
      liveCall: { slug: 'live-bideo-tsuwa', label: `ライブビデオ通話` },
      chatNow: { slug: 'ima-chatto', label: `今すぐチャット` },
      languageExchange: { slug: 'gengo-kouryuu', label: `言語交換チャット` },
      newFriends: { slug: 'online-tomodachi', label: `オンラインで友達作り` },
    },
    t: {
      title: `{label}｜Sigoで安全に`,
      description: `{label}をお探しですか？Sigoでは近くの大人のプロフィールを見て、翻訳付きの個別チャットを楽しみ、双方が同意したときだけ音声・ビデオ通話に進めます。18+。`,
      h1: `{label}は、個別のあいさつから。`,
      intro: `Sigoの{label}はランダムなカメラルーレットではありません。近くの大人のプロフィールをおよその距離で見て、まず個別メッセージを送り、双方が同意したときだけ音声・ビデオ通話に進みます。言語が違う場合はチャット内翻訳が助けになります。`,
      sections: [
        [`Sigoで{label}が始まる流れ`, `近くのプロフィールを開き、共通点を確認して簡単なあいさつを送ります。公開フィード、グループルーム、即時のランダムマッチングはありません。会話は二人の間にとどまり、カメラは既存のチャットから双方が同意したときだけ開きます。`],
        [`同意、プライバシー、18+の境界`, `Sigoは18歳以上の大人専用です。正確な位置情報は表示されず、検索にはおおよその距離を使用します。プロフィール、チャット、通話でブロックと通報ができ、通話を断る、カメラをオフのままにする、会話をいつでも終えることが可能です。`],
        [`無料で始めて、スマホでもWebでも`, `Sigoのダウンロード、プロフィール閲覧、メッセージ送信は無料です。コインは任意で、バーチャルギフトや一部の追加機能に使います。ビデオ通話に1分あたりのコイン料金がある場合は接続前に表示されます。同じアカウントでiOS、Android、Webが使え、定期購入は必須ではありません。`],
      ],
      faqs: [
        [`Sigoで{label}はどう使いますか？`, `ランダムマッチングではなく、プロフィールと個別メッセージから始まります。双方が同意すれば1v1の音声・ビデオ通話に進め、言語が違う場合は会話内でメッセージを翻訳できます。`],
        [`Sigoはランダムルーレットや匿名チャットですか？`, `いいえ。Sigoには公開フィード、グループパーティールーム、世界中のランダムルーレットはありません。近くの大人のプロフィールを選び、個別にメッセージし、通話するかどうかを二人で決めます。`],
        [`{label}は無料ですか、コインが必要ですか？`, `ダウンロード、閲覧、メッセージ送信は無料です。コインはバーチャルギフトや一部の追加機能のための任意のもので、コイン料金のある通話は接続前に料金が表示され、定期購入は不要です。`],
      ],
    },
  },
  ko: {
    topics: {
      oneOnOneCall: { slug: '1dae1-video-call', label: `1대1 화상통화` },
      voiceCall: { slug: 'eumseong-tonghwa', label: `음성 통화` },
      liveCall: { slug: 'live-video-tonghwa', label: `라이브 영상통화` },
      chatNow: { slug: 'jigeum-chat', label: `지금 채팅` },
      languageExchange: { slug: 'eoneo-gyohwan', label: `언어 교환 채팅` },
      newFriends: { slug: 'online-chingu', label: `온라인에서 친구 만들기` },
    },
    t: {
      title: `{label} — Sigo에서 안전하게`,
      description: `{label}를 찾고 계신가요? Sigo에서 근처 성인 프로필을 보고 번역이 되는 비공개 채팅을 나눈 뒤, 두 사람이 동의할 때만 음성·영상 통화로 넘어가세요. 18+.`,
      h1: `{label}, 비공개 인사로 시작하세요.`,
      intro: `Sigo의 {label}은 무작위 카메라 룰렛이 아닙니다. 근처 성인 프로필을 대략적인 거리로 살펴보고 먼저 비공개 메시지를 보낸 뒤, 두 사람 모두 동의할 때만 음성·영상 통화로 넘어갑니다. 언어가 다르면 채팅 내 번역이 도움이 됩니다.`,
      sections: [
        [`Sigo에서 {label}이 진행되는 방식`, `근처 프로필을 열고 공통점을 확인한 뒤 간단한 인사를 보내세요. 공개 피드, 그룹 룸, 즉각적인 무작위 매칭은 없습니다. 대화는 두 사람 사이에 머물고, 카메라는 기존 채팅에서 두 사람이 동의할 때만 열립니다.`],
        [`동의, 개인정보 보호, 18+ 경계`, `Sigo는 만 18세 이상 성인 전용입니다. 정확한 위치는 표시되지 않으며 검색에는 대략적인 거리만 사용합니다. 프로필, 채팅, 통화에서 차단과 신고가 가능하고, 통화를 거절하거나 카메라를 끈 채 유지하거나 대화를 언제든 끝낼 수 있습니다.`],
        [`무료로 시작하고 휴대폰과 웹에서 이어가세요`, `Sigo 다운로드, 프로필 탐색, 메시지 전송은 무료입니다. 코인은 선택 사항이며 가상 선물과 일부 추가 기능에 쓰입니다. 영상 통화에 분당 코인 요금이 있으면 연결 전에 표시됩니다. 같은 계정으로 iOS, Android, 웹을 이용할 수 있고 선택형 VIP 구독으로 추가 기능을 이용할 수 있습니다.`],
      ],
      faqs: [
        [`Sigo에서 {label}은 어떻게 사용하나요?`, `무작위 매칭이 아니라 프로필과 비공개 메시지로 시작합니다. 두 사람이 동의하면 채팅에서 1대1 음성·영상 통화로 넘어갈 수 있고, 언어가 다르면 대화 안에서 메시지를 번역할 수 있습니다.`],
        [`Sigo는 무작위 룰렛이나 익명 채팅인가요?`, `아니요. Sigo에는 공개 피드, 그룹 파티 룸, 전 세계 무작위 룰렛이 없습니다. 근처 성인 프로필을 선택해 비공개로 메시지하고 통화 여부를 함께 결정합니다.`],
        [`{label}은 무료인가요, 코인이 필요한가요?`, `다운로드, 탐색, 메시지 전송은 무료입니다. 코인은 가상 선물과 일부 추가 기능을 위한 선택 사항이며, 코인 요금이 있는 통화는 연결 전에 가격이 표시되고 선택형 VIP 구독으로 추가 기능을 이용할 수 있습니다.`],
      ],
    },
  },
  zh: {
    topics: {
      oneOnOneCall: { slug: '1v1-shipin-tonghua', label: `1v1视频通话` },
      voiceCall: { slug: 'yuyin-tonghua', label: `语音通话` },
      liveCall: { slug: 'zhibo-shipin-tonghua', label: `直播视频通话` },
      chatNow: { slug: 'liji-liaotian', label: `立即聊天` },
      languageExchange: { slug: 'yuyan-jiaohuan', label: `语言交换聊天` },
      newFriends: { slug: 'zaixian-jiao-pengyou', label: `在线交朋友` },
    },
    t: {
      title: `{label}｜Sigo 上安全私密`,
      description: `想找{label}？在 Sigo，你可以浏览附近成年人资料，用内置翻译私密聊天，只有在双方都同意后才开始语音或视频通话。应用免费下载，仅限 18+，动态和匹配都是可选功能。`,
      h1: `{label}：从私密问候开始。`,
      intro: `在 Sigo，{label}不是随机视频轮盘。你先按大致距离浏览附近的成年人资料，发送私密消息，只有双方都同意后才从现有聊天进入语音或视频通话；语言不同时，聊天内翻译可以帮忙。`,
      sections: [
        [`{label}在 Sigo 如何运作`, `打开附近的资料，看看共同兴趣，发一句简单的问候。这里的动态、群聊房间和即时匹配都是可选功能：对话只留在你们两人之间，摄像头也只能在双方同意后从已有聊天中开启。`],
        [`同意、隐私与 18+ 边界`, `Sigo 仅面向 18 岁及以上成年人。你的精确位置永远不会显示，附近发现只使用大致距离。资料、聊天和通话中都可以屏蔽和举报，你可以拒绝来电、保持摄像头关闭，或随时结束对话。`],
        [`免费开始，手机和网页同步使用`, `下载 Sigo、浏览资料和发送消息均免费。金币是可选的，用于虚拟礼物和部分附加功能；如果视频通话按分钟收取金币，会在接通前显示价格。同一账号可在 iOS、Android 和网页版使用，并可选择 VIP 订阅解锁额外功能。`],
      ],
      faqs: [
        [`{label}在 Sigo 上怎么用？`, `它从资料和私密消息开始，而不是随机匹配。双方同意后，聊天可以转为 1v1 语音或视频通话；如果语言不同，消息可以在对话中翻译。`],
        [`Sigo 是随机轮盘或匿名聊天吗？`, `不是。Sigo 的动态和群组派对房间都是可选功能，没有全球随机轮盘。你选择附近的成年人资料，私密发消息，并一起决定是否通话。`],
        [`{label}免费吗，需要金币吗？`, `下载、浏览和发送消息免费。金币是可选的，用于虚拟礼物和部分附加功能；有金币费率的通话会在接通前显示价格，还可选择 VIP 订阅解锁额外功能。`],
      ],
    },
  },
  ms: {
    topics: {
      oneOnOneCall: { slug: 'panggilan-video-1v1', label: `panggilan video 1v1` },
      voiceCall: { slug: 'panggilan-suara', label: `panggilan suara` },
      liveCall: { slug: 'panggilan-video-langsung', label: `panggilan video langsung` },
      chatNow: { slug: 'sembang-sekarang', label: `sembang sekarang` },
      languageExchange: { slug: 'tukar-bahasa', label: `tukar bahasa` },
      newFriends: { slug: 'cari-kawan-online', label: `cari kawan online` },
    },
    t: {
      title: `{label} — peribadi dan dekat di Sigo`,
      description: `Mencari {label}? Di Sigo, lihat profil dewasa berdekatan, bersembang peribadi dengan terjemahan dan beralih ke panggilan suara/video hanya jika kedua-dua setuju. 18+.`,
      h1: `{label}: mulakan dengan sapaan peribadi.`,
      intro: `Di Sigo, {label} bukan rolet kamera rawak. Anda melihat profil dewasa berdekatan mengikut jarak anggaran, menghantar mesej peribadi dahulu dan beralih ke panggilan suara atau video hanya apabila kedua-dua pihak bersetuju; terjemahan dalam sembang membantu jika bahasa berbeza.`,
      sections: [
        [`Cara {label} berfungsi di Sigo`, `Buka profil berdekatan, lihat minat bersama dan hantar sapaan ringkas. Suapan adalah pilihan, bilik kumpulan atau padanan rawak serta-merta: perbualan kekal antara anda berdua, dan kamera hanya dibuka daripada sembang sedia ada selepas kedua-dua pihak bersetuju.`],
        [`Persetujuan, privasi dan sempadan 18+`, `Sigo hanya untuk dewasa berumur 18 tahun ke atas. Lokasi tepat anda tidak pernah dipaparkan; penemuan menggunakan jarak anggaran. Blok dan lapor tersedia dalam profil, sembang dan panggilan, dan anda boleh menolak panggilan, membiarkan kamera dimatikan atau menamatkan perbualan pada bila-bila masa.`],
        [`Mula percuma, teruskan di telefon dan web`, `Muat turun Sigo, semak profil dan hantar mesej adalah percuma. Syiling adalah pilihan untuk hadiah maya dan beberapa tambahan; jika panggilan video mempunyai kadar syiling seminit, kadar dipaparkan sebelum bersambung. Akaun sama berfungsi di iOS, Android dan web dengan langganan VIP pilihan untuk ciri tambahan.`],
      ],
      faqs: [
        [`Bagaimana {label} berfungsi di Sigo?`, `Ia bermula dengan profil dan mesej peribadi, bukan padanan rawak. Apabila kedua-dua pihak bersetuju, sembang boleh beralih ke panggilan suara atau video 1v1, dan mesej boleh diterjemah dalam perbualan jika bahasa berbeza.`],
        [`Adakah Sigo rolet rawak atau sembang tanpa nama?`, `Tidak. Sigo suapan adalah pilihan, bilik parti kumpulan atau rolet dunia rawak. Anda memilih profil dewasa berdekatan, bersembang secara peribadi dan bersama-sama memutuskan sama ada mahu membuat panggilan.`],
        [`Adakah {label} percuma atau perlu syiling?`, `Muat turun, melayari dan menghantar mesej adalah percuma. Syiling adalah pilihan untuk hadiah maya dan beberapa tambahan; panggilan dengan kadar syiling memaparkan harga sebelum bersambung dan langganan VIP pilihan tersedia untuk ciri tambahan.`],
      ],
    },
  },
  fa: {
    topics: {
      oneOnOneCall: { slug: 'tamas-video-1v1', label: `تماس تصویری 1v1` },
      voiceCall: { slug: 'tamas-soti', label: `تماس صوتی` },
      liveCall: { slug: 'tamas-video-zende', label: `تماس تصویری زنده` },
      chatNow: { slug: 'chat-alan', label: `چت آنی` },
      languageExchange: { slug: 'tabadol-zaban', label: `تبادل زبان` },
      newFriends: { slug: 'doostan-online', label: `پیدا کردن دوستان آنلاین` },
    },
    t: {
      title: `{label} — خصوصی و نزدیک در Sigo`,
      description: `به دنبال {label} هستید؟ در Sigo پروفایل بزرگسالان نزدیک را ببینید، با ترجمه به‌صورت خصوصی چت کنید و فقط با موافقت دو طرف به تماس صوتی یا تصویری بروید. 18+.`,
      h1: `{label}: با یک سلام خصوصی شروع می‌شود.`,
      intro: `در Sigo، {label} یک گردونه تصویری تصادفی نیست. پروفایل بزرگسالان نزدیک را بر اساس فاصله تقریبی می‌بینید، ابتدا پیام خصوصی می‌فرستید و فقط وقتی هر دو موافق باشید از چت موجود به تماس صوتی یا تصویری می‌روید؛ اگر زبان‌ها متفاوت باشد ترجمه داخل چت کمک می‌کند.`,
      sections: [
        [`{label} در Sigo چگونه کار می‌کند`, `یک پروفایل نزدیک را باز کنید، نقاط مشترک را ببینید و سلامی ساده بفرستید. فید عمومی اختیاری، اتاق گروهی یا تطبیق تصادفی فوری وجود ندارد: گفتگو بین شما دو نفر می‌ماند و دوربین فقط از چت موجود و پس از موافقت هر دو باز می‌شود.`],
        [`رضایت، حریم خصوصی و مرزهای 18+`, `Sigo فقط برای بزرگسالان 18 سال به بالا است. موقعیت دقیق شما هرگز نمایش داده نمی‌شود؛ جستجو از فاصله تقریبی استفاده می‌کند. مسدود کردن و گزارش در پروفایل، چت و تماس در دسترس است و می‌توانید تماس را رد کنید، دوربین را خاموش نگه دارید یا گفتگو را هر زمان پایان دهید.`],
        [`شروع رایگان، ادامه در موبایل و وب`, `دانلود Sigo، دیدن پروفایل‌ها و ارسال پیام رایگان است. سکه‌ها اختیاری‌اند و برای هدایای مجازی و برخی امکانات اضافه استفاده می‌شوند؛ اگر تماس تصویری هزینه سکه‌ای در دقیقه داشته باشد پیش از اتصال نمایش داده می‌شود. همان حساب در iOS، Android و وب کار می‌کند و اشتراک VIP اختیاری امکانات بیشتری می‌دهد.`],
      ],
      faqs: [
        [`{label} در Sigo چگونه کار می‌کند؟`, `با پروفایل و پیام خصوصی شروع می‌شود، نه تطبیق تصادفی. وقتی هر دو موافق باشند، چت می‌تواند به تماس صوتی یا تصویری 1v1 تبدیل شود و اگر زبان‌ها متفاوت باشد پیام‌ها داخل گفتگو ترجمه می‌شوند.`],
        [`آیا Sigo گردونه تصادفی یا چت ناشناس است؟`, `خیر. Sigo فید عمومی، اتاق گروهی یا گردونه تصادفی جهانی ندارد. شما پروفایل بزرگسالان نزدیک را انتخاب می‌کنید، خصوصی پیام می‌فرستید و با هم درباره تماس تصمیم می‌گیرید.`],
        [`آیا {label} رایگان است یا به سکه نیاز دارد؟`, `دانلود، مرور و ارسال پیام رایگان است. سکه‌ها برای هدایای مجازی و برخی امکانات اختیاری‌اند؛ تماس‌های دارای هزینه سکه قیمت را پیش از اتصال نشان می‌دهند و اشتراک VIP اختیاری امکانات بیشتری می‌دهد.`],
      ],
    },
  },
};

export const CALL_EXTRA_LANDINGS = Object.entries(CALL_LANGS).flatMap(([language, cfg]) =>
  CALL_EXTRA_TOPICS.map((topic) => {
    const info = cfg.topics[topic];
    const fill = (text) => text.replaceAll('{label}', () => info.label);
    // Search results read better when the keyword phrase that opens a title or
    // heading is capitalised, while the same phrase stays lowercase inside body
    // sentences where it is used as a common noun.
    const fillLead = (text) => {
      const out = fill(text);
      return out.charAt(0).toLocaleUpperCase(language) + out.slice(1);
    };
    return {
      key: `${language}-${topic}`,
      language,
      topic,
      slug: info.slug,
      updated: '2026-12-15',
      meta: {
        title: fillLead(info.title || cfg.t.title),
        description: fill(info.description || cfg.t.description),
      },
      h1: fillLead(info.h1 || cfg.t.h1),
      intro: fill(cfg.t.intro),
      sections: cfg.t.sections.map(([h, p]) => ({ h: fill(h), p: fill(p) })),
      faqs: cfg.t.faqs.map(([q, a]) => ({ q: fill(q), a: fill(a) })),
    };
  }),
);
