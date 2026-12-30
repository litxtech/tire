// Brand and name-disambiguation landing pages. These pages explain what Sigo
// is and how it differs from unrelated apps with similar names (such as the
// voice-chat app SUGO). Facts stay neutral and verifiable; no affiliation or
// imitation of other brands is implied.

function page(language, topic, slug, meta, h1, intro, sections, faqs) {
  return {
    key: `${language}-${topic}`,
    language,
    topic,
    slug,
    meta,
    h1,
    intro,
    sections,
    faqs,
  };
}

export const BRAND_LANDINGS = [
  // ---------------------------------------------------------------- English
  page(
    'en',
    'brand',
    'sigo-chat',
    {
      title: 'Sigo Chat — Private 18+ chat, nearby people & video calls',
      description:
        'Sigo Chat (sigochat.com) is a private 18+ social discovery app: nearby profiles, one-to-one messages, optional video or voice calls and built-in translation. Not Sugo.',
    },
    'Sigo Chat: private conversations with people nearby.',
    'Sigo Chat is the web and mobile home of Sigo — an 18+ app for meeting adults nearby and talking privately. Chats stay between two people, there is no public follower race and no pressure to turn on the camera; posting and live rooms are optional. Official apps are listed at sigochat.com and published by LitxTech.',
    [
      {
        h: 'What you can do on Sigo Chat',
        p: 'Browse nearby profiles by approximate distance, read a short bio and start a private one-to-one conversation. Share photos, videos and voice notes inside the chat, use built-in translation when you speak different languages, and move to a voice or video call only when both people agree.',
      },
      {
        h: 'Why chat comes before the feed',
        p: 'Sigo is built around private messaging first. The feed and live rooms are there when you want them, but there is no public follower count or trending leaderboard, so conversations stay calmer and saying hello happens at your own pace.',
      },
      {
        h: 'Is Sigo the same as Sugo?',
        p: 'No. Sigo (sigochat.com) is a private chat and optional video-call app from LitxTech. SUGO is a separate voice-chat and party app from another developer. The names are similar, but the apps, publishers and stores listings are different. Download Sigo only from the official App Store or Google Play listing linked on sigochat.com.',
      },
    ],
    [
      {
        q: 'What is Sigo Chat?',
        a: 'Sigo Chat is Sigo — a free 18+ social discovery app for private messaging, nearby profiles, optional voice and video calls, and chat translation, available on iOS, Android and the web.',
      },
      {
        q: 'Is Sigo free to use?',
        a: 'Yes. Browsing, messaging and calls are free. Optional coins are used only for virtual gifts and select extras.',
      },
      {
        q: 'How do I make sure I downloaded the right Sigo?',
        a: 'Use the official links on sigochat.com. The iOS app is "Sigo Video Call" by LitxTech and the Android package is com.sigo.litxtech.',
      },
    ],
  ),
  page(
    'en',
    'vsSugo',
    'sigo-vs-sugo',
    {
      title: 'Sigo vs Sugo — Two different apps with similar names',
      description:
        'Sigo and Sugo are separate apps: Sigo focuses on private 1v1 chat and optional video calls; SUGO is a voice-chat and party app. Compare features, names and official download links.',
    },
    'Sigo vs Sugo: similar names, different apps.',
    'Searching for "Sigo" can surface SUGO because the names look alike. They are not the same product. Here is a clear, factual comparison so you can find the app you actually want — without confusion or fake lookalike downloads.',
    [
      {
        h: 'Different apps, different publishers',
        p: 'Sigo is published by LitxTech and lives at sigochat.com, with the iOS listing "Sigo Video Call" and the Android package com.sigo.litxtech. SUGO is a separate voice-chat and party app from another developer. Neither company operates the other app, and neither is affiliated with the other.',
      },
      {
        h: 'Sigo is built for private one-to-one chat',
        p: 'Sigo centres on nearby adult profiles, private messages, optional voice and video calls started from inside a chat, and built-in translation. There is no follower ranking, and the app is built around one-to-one chat rather than crowded party rooms.',
      },
      {
        h: 'SUGO is built around voice chat rooms',
        p: 'Store listings describe SUGO as a voice chat and party app with rooms and group features. If you specifically want group voice rooms, check SUGO\'s own listing. If you want a calmer private chat with people nearby, Sigo is the different app with the other name.',
      },
    ],
    [
      {
        q: 'Is Sigo the same as Sugo?',
        a: 'No. Sigo is a private chat and optional video-call app by LitxTech at sigochat.com. SUGO is an unrelated voice-chat and party app from another developer.',
      },
      {
        q: 'Why does Sugo show up when I search Sigo?',
        a: 'The names differ by one letter, so search engines and app stores can mix results. Checking the developer name, package ID and official website quickly tells the two apart.',
      },
      {
        q: 'Which app should I download?',
        a: 'It depends on what you want. For private 1v1 messaging, nearby discovery and optional calls, choose Sigo from the official links on sigochat.com. For voice party rooms, check SUGO\'s listing directly.',
      },
    ],
  ),
  page(
    'en',
    'sugoAlt',
    'sugo-alternative',
    {
      title: 'Sugo alternative — A private, 1v1 alternative called Sigo',
      description:
        'Looking for a Sugo alternative? Sigo offers private one-to-one chat, nearby adult profiles, optional video calls and built-in translation — chat first, not party rooms.',
    },
    'A Sugo alternative built around private chat.',
    'If group voice rooms are not what you need, Sigo is a separate app that takes a quieter route: private conversations with people nearby, optional calls and clear privacy controls. It is not Su-go and it is not affiliated with SUGO.',
    [
      {
        h: 'From rooms to one conversation',
        p: 'Sigo replaces busy party rooms with a single private chat. Open a profile you find interesting, read the bio and send a message. Photos, voice notes and translation stay inside your conversation instead of a shared room.',
      },
      {
        h: 'Calls only when you both want them',
        p: 'Voice and video calls start from inside an existing chat, never from a public profile or a room invitation. You can decline, end or stay on text at any time, and blocking or reporting is available in a few taps.',
      },
      {
        h: 'Private by default, nearby by design',
        p: 'Nearby discovery shows an approximate distance, not your exact location, and there is no public follower count. Sigo is free to download on iOS and Android, and the same account works in the web app.',
      },
    ],
    [
      {
        q: 'Is Sigo a replacement for SUGO?',
        a: 'They are different apps with different features. If you want group voice rooms, SUGO may fit that use case; if you prefer private 1v1 chat with people nearby, Sigo is built for that.',
      },
      {
        q: 'Is this an official Sugo page?',
        a: 'No. This is the official website of Sigo by LitxTech. It is not affiliated with, endorsed by or operated by SUGO.',
      },
      {
        q: 'Can I use Sigo on the web?',
        a: 'Yes. The same Sigo account works on iOS, Android and the web app at sigochat.com/app.',
      },
    ],
  ),

  // ---------------------------------------------------------------- Turkish
  page(
    'tr',
    'brand',
    'sigo-chat',
    {
      title: 'Sigo Chat — 18+ Özel Sohbet, Yakındaki Kişiler ve Görüntülü Arama',
      description:
        'Sigo Chat (sigochat.com), 18+ yetişkinler için özel mesajlaşma, yakındaki profiller, isteğe bağlı görüntülü veya sesli arama ve yerleşik çeviri sunan bir uygulamadır. Sugo değildir.',
    },
    'Sigo Chat: yakınındaki insanlarla özel sohbet.',
    'Sigo Chat, Sigo\'nun web ve mobil uygulamasıdır. 18 yaş üstü yetişkinlerin yanındaki kişilerle tanışıp özel sohbet ettiği; sohbetin iki kişi arasında kaldığı, takipçi yarışının olmadığı, paylaşım ve canlı odaların isteğe bağlı olduğu bir uygulamadır. Resmi uygulamalar sigochat.com\'da listelenir ve LitxTech tarafından yayımlanır.',
    [
      {
        h: 'Sigo Chat\'te neler yapabilirsin?',
        p: 'Yaklaşık mesafeye göre yakındaki profillere göz at, kısa biyografiyi oku ve bire bir özel sohbete başla. Sohbet içinde fotoğraf, video ve sesli not paylaş; farklı dillerdeyseniz yerleşik çeviriyi kullan; görüntülü ya da sesli aramaya yalnızca iki taraf da istediğinde geç.',
      },
      {
        h: 'Neden önce özel sohbet?',
        p: 'Sigo sahne alma değil, özel mesajlaşma üzerine kurulu. İsteyenler için isteğe bağlı paylaşım ve canlı odalar var; ama herkese açık takipçi sıralaması yok. Bu da sohbeti sakinleştirir ve "merhaba" demeyi kendi temposuna bırakır.',
      },
      {
        h: 'Sigo ile Sugo aynı şey mi?',
        p: 'Hayır. Sigo (sigochat.com), LitxTech tarafından yayımlanan özel sohbet ve isteğe bağlı görüntülü arama uygulamasıdır. SUGO ise başka bir geliştiricinin sesli sohbet ve parti uygulamasıdır. İsimler benzerdir; uygulamalar, yayıncılar ve mağaza kayıtları farklıdır. Sigo\'yu yalnızca sigochat.com\'daki resmi App Store veya Google Play bağlantısından indir.',
      },
    ],
    [
      {
        q: 'Sigo Chat nedir?',
        a: 'Sigo Chat, Sigo uygulamasının web ve mobil adıdır: 18+ yetişkinler için özel mesajlaşma, yakındaki profiller, isteğe bağlı sesli/görüntülü arama ve sohbet çevirisi sunar.',
      },
      {
        q: 'Sigo ücretsiz mi?',
        a: 'Evet. Profil inceleme, mesajlaşma ve aramalar ücretsizdir. İsteğe bağlı jetonlar yalnızca sanal hediyeler ve bazı ek özellikler için kullanılır.',
      },
      {
        q: 'Doğru Sigo uygulamasını indirdiğimi nasıl anlarım?',
        a: 'sigochat.com\'daki resmi bağlantıları kullan. iOS\'ta "Sigo Video Call" (LitxTech), Android\'de paket adı com.sigo.litxtech olan uygulama doğru olandır.',
      },
    ],
  ),
  page(
    'tr',
    'vsSugo',
    'sigo-mu-sugo-mu',
    {
      title: 'Sigo mu Sugo mu? — Benzer İsimli İki Farklı Uygulama',
      description:
        'Sigo ile Sugo farklıdır: Sigo özel 1v1 sohbet ve isteğe bağlı görüntülü aramaya odaklanır; SUGO sesli sohbet ve parti uygulamasıdır. Farkları ve resmi linkleri karşılaştır.',
    },
    'Sigo mu Sugo mu? İsimler benzer, uygulamalar farklı.',
    'Sigo ararken karşına SUGO çıkabiliyor çünkü isimler tek harf farklı. Aynı ürün değiller. Hangi uygulamayı indirmek istediğini netleştirmen için iki uygulamayı olduğu gibi, abartısız ve doğrulanabilir bilgilerle karşılaştırıyoruz.',
    [
      {
        h: 'Farklı uygulamalar, farklı yayıncılar',
        p: 'Sigo, LitxTech tarafından yayımlanır ve sigochat.com adresindedir; iOS\'ta "Sigo Video Call", Android\'de com.sigo.litxtech paketiyle listelenir. SUGO ise başka bir geliştiricinin sesli sohbet ve parti uygulamasıdır. İki şirket birbirinin uygulamasını işletmez ve aralarında bağ yoktur.',
      },
      {
        h: 'Sigo özel bire bir sohbet için kurulmuş',
        p: 'Sigo; yakındaki yetişkin profilleri, özel mesajları, sohbet içinden başlatılan isteğe bağlı sesli/görüntülü aramayı ve yerleşik çeviriyi merkeze alır. Takipçi sıralaması yoktur; kalabalık parti odaları yerine iki kişilik sohbet ön planda, paylaşım ve canlı yayın isteğe bağlı.',
      },
      {
        h: 'SUGO sesli sohbet odalarına odaklanır',
        p: 'Mağaza açıklamalarında SUGO sesli sohbet ve parti uygulaması olarak, oda ve grup özellikleriyle anlatılır. Özellikle grup sesli odaları istiyorsan SUGO\'nun kendi sayfasına bak. Daha sakin, yakınındaki kişilerle özel sohbet istiyorsan adı diğer olan uygulama Sigo\'dur.',
      },
    ],
    [
      {
        q: 'Sigo ile Sugo aynı mı?',
        a: 'Hayır. Sigo, LitxTech\'in sigochat.com adresindeki özel sohbet ve isteğe bağlı görüntülü arama uygulamasıdır. SUGO, başka bir geliştiricinin sesli sohbet ve parti uygulamasıdır.',
      },
      {
        q: 'Sigo yazınca neden Sugo çıkıyor?',
        a: 'İsimler tek harf farklı olduğu için arama motorları ve mağazalar sonuçları karıştırabilir. Geliştirici adı, paket kimliği ve resmi web sitesi kontrol edilerek ikisi kolayca ayrılır.',
      },
      {
        q: 'Hangisini indirmeliyim?',
        a: 'İhtiyacına bağlı. Özel 1v1 sohbet, yakındaki kişileri keşfetme ve isteğe bağlı arama için sigochat.com\'daki resmi bağlantılardan Sigo\'yu indir. Sesli parti odaları için doğrudan SUGO\'nun mağaza sayfasını kontrol et.',
      },
    ],
  ),
  page(
    'tr',
    'sugoAlt',
    'sugo-alternatifi',
    {
      title: 'Sugo Alternatifi: Global Video Chat | Sigo',
      description:
        'Sugo alternatifi olarak Sigo: yakındaki yetişkin profilleri, isteğe bağlı görüntülü arama, yerleşik çeviri ve gizlilik kontrolü; grup odası değil bire bir sohbet.',
    },
    'Grup odaları yerine özel sohbete odaklanan bir Sugo alternatifi.',
    'Sesli parti odaları aradığın şey değilse Sigo farklı bir yol seçer: yakınındaki kişilerle özel sohbet, isteğe bağlı arama ve net gizlilik kontrolleri. Sigo SUGO ile bağlantılı değildir; kendi yayıncısı ve kendi mağaza kaydı vardır.',
    [
      {
        h: 'Kalabalık odalar yerine tek bir sohbet',
        p: 'Sigo, kalabalık parti odalarının yerine tek bir özel sohbeti koyar. Beğendiğin profili aç, biyografiyi oku ve mesaj gönder. Fotoğraf, sesli not ve çeviri paylaşılan bir odada değil, sadece sizin sohbetinizde kalır.',
      },
      {
        h: 'Arama yalnızca iki taraf isteyince',
        p: 'Sesli ve görüntülü aramalar herkese açık profilden veya oda davetinden değil, mevcut sohbetin içinden başlar. İstediğin an reddedebilir, bitirebilir ya da yazışmaya devam edebilirsin; engelleme ve bildirme birkaç dokunuşta hazır.',
      },
      {
        h: 'Varsayılan olarak gizli, tasarım gereği yakın',
        p: 'Yakındaki kişiler ekranı tam konumunu değil yaklaşık mesafeyi gösterir; herkese açık takipçi sayısı yoktur. Sigo iOS ve Android\'e ücretsiz indirilir, aynı hesap web uygulamasında da çalışır.',
      },
    ],
    [
      {
        q: 'Sigo, SUGO\'nun alternatifi mi?',
        a: 'İki uygulama farklı özelliklere sahip. Grup sesli odaları istiyorsan SUGO o kullanım için uygun olabilir; yakınındaki kişilerle özel 1v1 sohbet istiyorsan Sigo bunun için tasarlandı.',
      },
      {
        q: 'Bu sayfa resmi bir Sugo sayfası mı?',
        a: 'Hayır. Burası LitxTech\'in resmi Sigo web sitesidir. SUGO ile bağlantılı değildir, SUGO tarafından desteklenmez ve onun tarafından işletilmez.',
      },
      {
        q: 'Sigo\'yu webde kullanabilir miyim?',
        a: 'Evet. Aynı Sigo hesabı iOS, Android ve sigochat.com/app adresindeki web uygulamasında çalışır.',
      },
    ],
  ),

  // ---------------------------------------------------------------- Spanish
  page(
    'es',
    'brand',
    'sigo-chat',
    {
      title: 'Sigo Chat — Chat privado 18+, gente cerca y videollamadas',
      description:
        'Sigo Chat (sigochat.com) es una app de descubrimiento social para adultos 18+: perfiles cercanos, mensajes privados uno a uno, llamadas opcionales y traducción integrada. No es Sugo.',
    },
    'Sigo Chat: conversaciones privadas con gente cerca de ti.',
    'Sigo Chat es la versión web y móvil de Sigo, una app para mayores de 18 años que quieren conocer a personas cercanas y hablar en privado. Sin muro público, sin carrera de seguidores y sin presión para activar la cámara. Las apps oficiales se enlazan en sigochat.com y las publica LitxTech.',
    [
      {
        h: 'Qué puedes hacer en Sigo Chat',
        p: 'Explora perfiles cercanos por distancia aproximada, lee la biografía y empieza una conversación privada uno a uno. Comparte fotos, vídeos y notas de voz dentro del chat, usa la traducción integrada si habláis idiomas distintos y pasa a llamada de voz o vídeo solo cuando ambos queráis.',
      },
      {
        h: 'Por qué no hay un muro público',
        p: 'Sigo se construye alrededor de los mensajes privados y no de la actuación pública. No hay una cronología que desplazar, ni página de tendencias, ni contador público de seguidores. Así las conversaciones son más tranquilas y puedes saludar a tu ritmo.',
      },
      {
        h: '¿Sigo es lo mismo que Sugo?',
        p: 'No. Sigo (sigochat.com) es la app de chat privado y videollamadas opcionales de LitxTech. SUGO es una app independiente de chat de voz y fiestas de otro desarrollador. Los nombres se parecen, pero las apps, editores y fichas de tienda son distintos. Descarga Sigo solo desde los enlaces oficiales de App Store o Google Play que aparecen en sigochat.com.',
      },
    ],
    [
      {
        q: '¿Qué es Sigo Chat?',
        a: 'Sigo Chat es Sigo: una app gratuita de descubrimiento social para adultos 18+ con mensajes privados, perfiles cercanos, llamadas de voz y vídeo opcionales y traducción integrada en iOS, Android y web.',
      },
      {
        q: '¿Sigo es gratis?',
        a: 'Sí. Explorar, enviar mensajes y llamar es gratis. Las monedas opcionales solo sirven para regalos virtuales y algunos extras.',
      },
      {
        q: '¿Cómo sé que descargué el Sigo correcto?',
        a: 'Usa los enlaces oficiales de sigochat.com. En iOS la app es "Sigo Video Call" de LitxTech y en Android el paquete es com.sigo.litxtech.',
      },
    ],
  ),
  page(
    'es',
    'vsSugo',
    'sigo-o-sugo',
    {
      title: 'Sigo o Sugo — Dos apps diferentes con nombres parecidos',
      description:
        'Sigo y Sugo son apps distintas: Sigo se centra en chat privado 1v1 y videollamadas opcionales; SUGO es una app de chat de voz y fiestas. Compara funciones y descargas oficiales.',
    },
    'Sigo o Sugo: nombres parecidos, apps diferentes.',
    'Si buscas "Sigo" puede aparecer SUGO porque los nombres son casi iguales. No son el mismo producto. Aquí tienes una comparación clara y sin exageraciones para que descargues la app que realmente quieres y evites imitaciones.',
    [
      {
        h: 'Apps distintas, editores distintos',
        p: 'Sigo lo publica LitxTech en sigochat.com, como "Sigo Video Call" en iOS y con el paquete com.sigo.litxtech en Android. SUGO es una app separada de chat de voz y fiestas de otro desarrollador. Ninguna empresa opera la app de la otra ni mantiene relación con ella.',
      },
      {
        h: 'Sigo apuesta por el chat privado uno a uno',
        p: 'Sigo gira en torno a perfiles adultos cercanos, mensajes privados, llamadas de voz y vídeo opcionales que nacen dentro del chat y traducción integrada. No hay muro público, ni ranking de seguidores, ni salas de fiesta grupales.',
      },
      {
        h: 'SUGO se centra en salas de voz',
        p: 'Las fichas de tienda describen SUGO como una app de chat de voz y fiestas con salas y funciones grupales. Si buscas salas de voz grupales, consulta la ficha oficial de SUGO. Si prefieres un chat privado y tranquilo con gente cercana, Sigo es la otra app.',
      },
    ],
    [
      {
        q: '¿Sigo es lo mismo que Sugo?',
        a: 'No. Sigo es la app de chat privado y videollamadas opcionales de LitxTech en sigochat.com. SUGO es una app independiente de chat de voz y fiestas de otro desarrollador.',
      },
      {
        q: '¿Por qué aparece Sugo al buscar Sigo?',
        a: 'Los nombres se diferencian en una letra, así que los buscadores y tiendas pueden mezclar resultados. Revisar el desarrollador, el paquete y la web oficial aclara la duda en segundos.',
      },
      {
        q: '¿Cuál debería descargar?',
        a: 'Depende de lo que busques. Para chat privado 1v1, gente cercana y llamadas opcionales, elige Sigo desde los enlaces oficiales de sigochat.com. Para salas de voz grupales, mira directamente la ficha de SUGO.',
      },
    ],
  ),
  page(
    'es',
    'sugoAlt',
    'alternativa-a-sugo',
    {
      title: 'Alternativa a Sugo — Sigo, chat privado y llamadas opcionales',
      description:
        '¿Buscas una alternativa a Sugo? Sigo ofrece chat privado uno a uno, perfiles adultos cercanos, videollamadas opcionales y traducción integrada, sin muro público ni salas grupales.',
    },
    'Una alternativa a Sugo centrada en el chat privado.',
    'Si las salas de voz grupales no son lo que necesitas, Sigo propone algo más tranquilo: conversaciones privadas con gente cercana, llamadas opcionales y controles de privacidad claros. Sigo no está afiliada a SUGO ni es una copia de ella.',
    [
      {
        h: 'De las salas a una sola conversación',
        p: 'Sigo cambia las salas de fiesta por un chat privado. Abre un perfil que te interese, lee la biografía y envía un mensaje. Las fotos, notas de voz y traducciones se quedan en vuestra conversación, no en una sala compartida.',
      },
      {
        h: 'Llamadas solo cuando ambos queréis',
        p: 'Las llamadas de voz y vídeo se inician desde un chat existente, nunca desde un perfil público ni desde una invitación a una sala. Puedes rechazar, colgar o seguir escribiendo; bloquear y reportar está a unos toques.',
      },
      {
        h: 'Privado por defecto, cercano por diseño',
        p: 'El descubrimiento cercano muestra una distancia aproximada, no tu ubicación exacta, y no existe muro público ni contador de seguidores. Sigo es gratis en iOS y Android, y la misma cuenta funciona en la web.',
      },
    ],
    [
      {
        q: '¿Sigo sustituye a SUGO?',
        a: 'Son apps diferentes. Si quieres salas de voz grupales, SUGO puede encajar en ese caso; si prefieres chat privado 1v1 con gente cercana, Sigo está hecha para eso.',
      },
      {
        q: '¿Esta página es oficial de Sugo?',
        a: 'No. Esta es la web oficial de Sigo, de LitxTech. No está afiliada a SUGO ni cuenta con su respaldo o gestión.',
      },
      {
        q: '¿Puedo usar Sigo en la web?',
        a: 'Sí. La misma cuenta de Sigo funciona en iOS, Android y la app web en sigochat.com/app.',
      },
    ],
  ),

  // ---------------------------------------------------------------- Arabic
  page(
    'ar',
    'brand',
    'sigo-chat',
    {
      title: 'سيغو شات Sigo Chat — دردشة خاصة 18+ ومكالمات فيديو',
      description:
        'سيغو شات (sigochat.com) تطبيق تعارف اجتماعي للبالغين 18+: ملفات قريبة، رسائل خاصة فردية، مكالمات صوت وفيديو اختيارية وترجمة مدمجة. ليس تطبيق Sugo.',
    },
    'سيغو شات: محادثات خاصة مع أشخاص قريبين منك.',
    'سيغو شات هو الاسم العربي لموقع وتطبيق Sigo، منصة للبالغين 18 عاماً فأكثر للتعرف على أشخاص قريبين والتحدث بشكل خاص. تبقى الرسائل بين شخصين، ولا يوجد سباق متابعين ولا ضغط لتشغيل الكاميرا؛ النشر وغرف البث اختيارية. التطبيقات الرسمية مدرجة على sigochat.com وتنشرها LitxTech.',
    [
      {
        h: 'ماذا يمكنك أن تفعل في سيغو شات؟',
        p: 'تصفح الملفات القريبة حسب المسافة التقريبية، واقرأ نبذة قصيرة وابدأ محادثة خاصة فردية. شارك الصور والفيديو والرسائل الصوتية داخل الدردشة، واستخدم الترجمة المدمجة عند اختلاف اللغة، وانتقل إلى مكالمة صوتية أو فيديو فقط عندما يوافق الطرفان.',
      },
      {
        h: 'لماذا تبدأ المحادثة برسالة خاصة؟',
        p: 'صُمم Sigo حول الرسائل الخاصة لا حول الاستعراض العلني. شريط المنشورات وغرف البث متاحة عند رغبتك، لكن لا يوجد عدد متابعين علني ولا لوحة صدارة. هذا يجعل المحادثات أهدأ ويترك لك حرية بدء الحديث بسرعتك.',
      },
      {
        h: 'هل Sigo هو نفسه Sugo؟',
        p: 'لا. Sigo (sigochat.com) هو تطبيق دردشة خاصة ومكالمات فيديو اختيارية من LitxTech. أما SUGO فهو تطبيق منفصل للدردشة الصوتية والحفلات من مطور آخر. الأسماء متشابهة لكن التطبيقات والناشرين وصفحات المتاجر مختلفة. حمّل Sigo فقط من روابط App Store أو Google Play الرسمية المنشورة على sigochat.com.',
      },
    ],
    [
      {
        q: 'ما هو سيغو شات؟',
        a: 'سيغو شات هو تطبيق Sigo: منصة مجانية للبالغين 18+ لاكتشاف ملفات قريبة، وإرسال رسائل خاصة، وإجراء مكالمات صوت وفيديو اختيارية، مع ترجمة مدمجة على iOS وأندرويد والويب.',
      },
      {
        q: 'هل Sigo مجاني؟',
        a: 'نعم. تصفح الملفات وإرسال الرسائل والمكالمات مجانية. العملات الاختيارية تُستخدم فقط للهدايا الافتراضية وبعض الإضافات.',
      },
      {
        q: 'كيف أتأكد أنني حمّلت تطبيق Sigo الصحيح؟',
        a: 'استخدم الروابط الرسمية على sigochat.com. تطبيق iOS اسمه "Sigo Video Call" من LitxTech، ومعرّف أندرويد هو com.sigo.litxtech.',
      },
    ],
  ),
  page(
    'ar',
    'vsSugo',
    'sigo-aw-sugo',
    {
      title: 'Sigo أم Sugo؟ — تطبيقان مختلفان بأسماء متشابهة',
      description:
        'Sigo وSugo تطبيقان منفصلان: Sigo يركز على الدردشة الخاصة الفردية ومكالمات الفيديو الاختيارية، وSUGO تطبيق دردشة صوتية وحفلات. تعرّف على الفروق وروابط التحميل الرسمية.',
    },
    'Sigo أم Sugo؟ الأسماء متشابهة والتطبيقات مختلفة.',
    'عند البحث عن Sigo قد يظهر SUGO لأن الاسمين متقاربان جداً. لكنهما ليسا المنتج نفسه. إليك مقارنة واضحة وواقعية تساعدك على تحميل التطبيق الذي تريده فعلاً بعيداً عن النسخ المقلدة.',
    [
      {
        h: 'تطبيقات مختلفة وناشرون مختلفون',
        p: 'ينشر تطبيق Sigo ناشر LitxTech على sigochat.com، باسم "Sigo Video Call" على iOS ومعرّف com.sigo.litxtech على أندرويد. أما SUGO فهو تطبيق منفصل للدردشة الصوتية والحفلات من مطور آخر. لا تشغّل أي شركة تطبيق الأخرى ولا توجد بينهما شراكة.',
      },
      {
        h: 'Sigo مبني للدردشة الخاصة الفردية',
        p: 'يركز Sigo على الملفات القريبة للبالغين، والرسائل الخاصة، ومكالمات الصوت والفيديو الاختيارية التي تبدأ من داخل الدردشة، والترجمة المدمجة. لا يوجد ترتيب متابعين، والتطبيق مبني على المحادثة الفردية أكثر من غرف الحفلات الجماعية.',
      },
      {
        h: 'SUGO يركز على غرف الدردشة الصوتية',
        p: 'تصف صفحات المتاجر SUGO بأنه تطبيق دردشة صوتية وحفلات يوفر غرفاً وميزات جماعية. إن كنت تبحث تحديداً عن غرف صوتية جماعية فراجع صفحة SUGO الرسمية. وإن أردت دردشة خاصة هادئة مع أشخاص قريبين فالتطبيق الآخر هو Sigo.',
      },
    ],
    [
      {
        q: 'هل Sigo هو Sugo؟',
        a: 'لا. Sigo هو تطبيق الدردشة الخاصة ومكالمات الفيديو الاختيارية من LitxTech على sigochat.com. SUGO تطبيق منفصل للدردشة الصوتية والحفلات من مطور آخر.',
      },
      {
        q: 'لماذا يظهر Sugo عند البحث عن Sigo؟',
        a: 'لأن الاسمين يختلفان بحرف واحد، فقد تخلط محركات البحث والمتاجر النتائج. التحقق من اسم المطور ومعرّف الحزمة والموقع الرسمي يوضح الفرق بسرعة.',
      },
      {
        q: 'أي تطبيق يجب أن أحمّل؟',
        a: 'يعتمد على ما تريده. للدردشة الخاصة الفردية واكتشاف أشخاص قريبين والمكالمات الاختيارية اختر Sigo من روابط sigochat.com الرسمية. ولغرف الصوت الجماعية راجع صفحة SUGO مباشرة.',
      },
    ],
  ),
  page(
    'ar',
    'sugoAlt',
    'badil-sugo',
    {
      title: 'بديل Sugo — Sigo للدردشة الخاصة والمكالمات الاختيارية',
      description:
        'تبحث عن بديل Sugo؟ يقدم Sigo دردشة خاصة فردية وملفات قريبة للبالغين ومكالمات فيديو اختيارية وترجمة مدمجة، مع منشور اختياري وغرف جماعية عند الرغبة. ليس تابعاً لـ SUGO.',
    },
    'بديل Sugo يقوم على الدردشة الخاصة.',
    'إن لم تكن غرف الصوت الجماعية ما تبحث عنه، فـ Sigo يقترح طريقاً أهدأ: محادثات خاصة مع أشخاص قريبين، ومكالمات اختيارية، وأدوات خصوصية واضحة. Sigo تطبيق منفصل وغير تابع لـ SUGO ولا يدّعي تمثيله.',
    [
      {
        h: 'من الغرف المزدحمة إلى محادثة واحدة',
        p: 'يستبدل Sigo غرف الحفلات الصاخبة بمحادثة خاصة واحدة. افتح ملفاً أعجبك، اقرأ نبذته وأرسل رسالة. الصور والرسائل الصوتية والترجمة تبقى داخل محادثتكما بدلاً من غرفة مشتركة.',
      },
      {
        h: 'مكالمات فقط عندما يرغب الطرفان',
        p: 'تبدأ مكالمات الصوت والفيديو من داخل دردشة قائمة، لا من ملف عام ولا من دعوة لغرفة. يمكنك الرفض أو الإنهاء أو البقاء على الكتابة في أي وقت، والحجب والإبلاغ متاحان بلمسات قليلة.',
      },
      {
        h: 'خصوصية افتراضية وقرب مصمم بعناية',
        p: 'يعرض اكتشاف الأشخاص القريبين مسافة تقريبية لا موقعك الدقيق، ولا يوجد عدد متابعين علني. التحميل مجاني على iOS وأندرويد، ونفس الحساب يعمل على تطبيق الويب.',
      },
    ],
    [
      {
        q: 'هل Sigo بديل لـ SUGO؟',
        a: 'التطبيقان مختلفان. إن أردت غرف صوتية جماعية فقد يناسبك SUGO؛ وإن أردت دردشة خاصة فردية مع أشخاص قريبين فـ Sigo مصمم لذلك.',
      },
      {
        q: 'هل هذه صفحة رسمية لـ Sugo؟',
        a: 'لا. هذه الصفحة الرسمية لتطبيق Sigo من LitxTech، وليست تابعة لـ SUGO ولا معتمدة منه ولا تديرها الشركة.',
      },
      {
        q: 'هل يمكنني استخدام Sigo على الويب؟',
        a: 'نعم. نفس حساب Sigo يعمل على iOS وأندرويد وتطبيق الويب على sigochat.com/app.',
      },
    ],
  ),

  // ---------------------------------------------------------------- Filipino
  page(
    'fil',
    'brand',
    'sigo-chat',
    {
      title: 'Sigo Chat — Pribadong 18+ chat, malapit na tao at video call',
      description:
        'Ang Sigo Chat (sigochat.com) ay social discovery app para sa 18+: malapit na profile, pribadong 1v1 mensahe, opsyonal na video o voice call at built-in translation. Hindi ito Sugo.',
    },
    'Sigo Chat: pribadong usapan sa mga taong malapit sa iyo.',
    'Ang Sigo Chat ay ang web at mobile na bahay ng Sigo — isang 18+ app para makilala ang mga adultong malapit sa iyo at makipag-usap nang pribado. Opsyonal ang feed, walang takbuhan sa followers at walang pilit na magbukas ng camera. Ang mga opisyal na app ay nakalista sa sigochat.com at inilalathala ng LitxTech.',
    [
      {
        h: 'Ano ang kaya mong gawin sa Sigo Chat',
        p: 'Mag-browse ng malapit na profile gamit ang tinatayang distansya, basahin ang maikling bio at magsimula ng pribadong 1v1 usapan. Magpadala ng litrato, video at voice note sa loob ng chat, gamitin ang built-in translation kapag magkaiba ang wika, at lumipat sa voice o video call kapag pareho ninyong gusto.',
      },
      {
        h: 'Bakit chat-first ang Sigo',
        p: 'Nakatuon ang Sigo sa pribadong mensahe, hindi sa pagpapasikat. Walang timeline na i-scroll, walang trending page at walang pampublikong bilang ng followers. Mas kalmado ang usapan at makakapag-hello ka sa sarili mong bilis.',
      },
      {
        h: 'Sigo ba ang Sugo?',
        p: 'Hindi. Ang Sigo (sigochat.com) ay private chat at opsyonal na video-call app ng LitxTech. Ang SUGO ay hiwalay na voice-chat at party app ng ibang developer. Magkatunog ang pangalan, pero magkaiba ang app, publisher at store listing. I-download lang ang Sigo mula sa opisyal na App Store o Google Play link sa sigochat.com.',
      },
    ],
    [
      {
        q: 'Ano ang Sigo Chat?',
        a: 'Ang Sigo Chat ay ang Sigo — libreng 18+ social discovery app para sa pribadong mensahe, malapit na profile, opsyonal na voice at video call, at chat translation sa iOS, Android at web.',
      },
      {
        q: 'Libre ba ang Sigo?',
        a: 'Oo. Libre ang pag-browse, pag-message at pagtawag. Opsyonal lang ang coins para sa virtual gifts at ilang extra.',
      },
      {
        q: 'Paano ko malalaman na tamang Sigo ang na-download ko?',
        a: 'Gamitin ang opisyal na link sa sigochat.com. Ang iOS app ay "Sigo Video Call" ng LitxTech at ang Android package ay com.sigo.litxtech.',
      },
    ],
  ),
  page(
    'fil',
    'vsSugo',
    'sigo-vs-sugo',
    {
      title: 'Sigo vs Sugo — Dalawang magkaibang app na magkatunog',
      description:
        'Magkaibang app ang Sigo at Sugo: pribadong 1v1 chat at opsyonal na video call ang Sigo; voice-chat at party app ang SUGO. Ihambing ang features at opisyal na download link.',
    },
    'Sigo vs Sugo: magkatunog na pangalan, magkaibang app.',
    'Kapag nag-search ka ng "Sigo", puwedeng lumabas ang SUGO dahil halos pareho ang pangalan. Hindi sila iisang produkto. Narito ang malinaw at tapat na paghahambing para malaman mo kung aling app ang gusto mong i-download at maiwasan ang fake na kopya.',
    [
      {
        h: 'Magkaibang app, magkaibang publisher',
        p: 'Ang Sigo ay inilalathala ng LitxTech sa sigochat.com, may iOS listing na "Sigo Video Call" at Android package na com.sigo.litxtech. Ang SUGO ay hiwalay na voice-chat at party app ng ibang developer. Hindi pinapatakbo ng isang kumpanya ang app ng isa at walang koneksyon sila.',
      },
      {
        h: 'Ang Sigo ay para sa pribadong 1v1 chat',
        p: 'Nakasentro ang Sigo sa malapit na adult profile, pribadong mensahe, opsyonal na voice at video call na nagsisimula sa loob ng chat, at built-in translation. Walang ranking ng followers; ang feed at ang group rooms ay opsyonal.',
      },
      {
        h: 'Ang SUGO ay nakasentro sa voice chat rooms',
        p: 'Inilalarawan ng store listing ang SUGO bilang voice chat at party app na may rooms at group features. Kung gusto mo talaga ng group voice rooms, tingnan ang sariling listing ng SUGO. Kung mas gusto mo ang kalmadong pribadong usapan sa mga malapit, Sigo ang ibang app.',
      },
    ],
    [
      {
        q: 'Sigo ba ang Sugo?',
        a: 'Hindi. Ang Sigo ay private chat at opsyonal na video-call app ng LitxTech sa sigochat.com. Ang SUGO ay hiwalay na voice-chat at party app ng ibang developer.',
      },
      {
        q: 'Bakit lumalabas ang Sugo kapag nag-search ng Sigo?',
        a: 'Isang letra lang ang pagkakaiba ng pangalan kaya nagkakalituhan ang search at app stores. Malalaman agad ang pagkakaiba sa developer, package ID at opisyal na website.',
      },
      {
        q: 'Alin ang dapat kong i-download?',
        a: 'Depende sa kailangan mo. Para sa pribadong 1v1 chat, malapit na tao at opsyonal na tawag, piliin ang Sigo sa opisyal na link sa sigochat.com. Para sa group voice rooms, tingnan mismo ang listing ng SUGO.',
      },
    ],
  ),
  page(
    'fil',
    'sugoAlt',
    'sugo-alternatibo',
    {
      title: 'Sugo alternative — Sigo para sa pribadong 1v1 chat',
      description:
        'Naghahanap ng Sugo alternative? Nag-aalok ang Sigo ng pribadong 1v1 chat, malapit na adult profile, opsyonal na video call at built-in translation, opsyonal ang feed at ang group rooms.',
    },
    'Isang Sugo alternative na nakasentro sa pribadong chat.',
    'Kung hindi group voice rooms ang kailangan mo, may ibang daan ang Sigo: pribadong usapan sa mga taong malapit, opsyonal na tawag at malinaw na privacy controls. Hiwalay ang Sigo at hindi ito konektado sa SUGO.',
    [
      {
        h: 'Mula sa makakapal na room tungo sa isang usapan',
        p: 'Pinapalitan ng Sigo ang party rooms ng isang pribadong chat. Buksan ang profile na gusto mo, basahin ang bio at magpadala ng mensahe. Ang litrato, voice note at translation ay nasa loob lang ng usapan ninyo, hindi sa shared room.',
      },
      {
        h: 'Tawag lang kapag pareho ninyong gusto',
        p: 'Nagsisimula ang voice at video call sa loob ng kasalukuyang chat, hindi sa public profile o room invite. Puwede mong tanggihan, tapusin o manatili sa text anumang oras, at handa ang block at report sa ilang tap.',
      },
      {
        h: 'Pribado bilang default, malapit bilang disenyo',
        p: 'Tinatayang distansya lang ang ipinapakita ng nearby discovery, hindi ang eksaktong lokasyon, at opsyonal ang feed, walang follower count. Libre ang Sigo sa iOS at Android, at gumagana ang parehong account sa web app.',
      },
    ],
    [
      {
        q: 'Kapalit ba ng SUGO ang Sigo?',
        a: 'Magkaibang app sila. Kung group voice rooms ang hanap mo, maaaring bagay ang SUGO; kung pribadong 1v1 chat sa mga malapit ang gusto mo, para doon ginawa ang Sigo.',
      },
      {
        q: 'Opisyal ba itong page ng Sugo?',
        a: 'Hindi. Ito ang opisyal na website ng Sigo ng LitxTech. Hindi ito konektado sa SUGO, hindi nito ineendorso at hindi nito pinapatakbo.',
      },
      {
        q: 'Puwede ba ang Sigo sa web?',
        a: 'Oo. Gumagana ang parehong Sigo account sa iOS, Android at web app sa sigochat.com/app.',
      },
    ],
  ),

  // ---------------------------------------------------------------- Portuguese
  page(
    'pt',
    'brand',
    'sigo-chat',
    {
      title: 'Sigo Chat — Chat privado 18+, gente perto e chamadas de vídeo',
      description:
        'O Sigo Chat (sigochat.com) é um app de descoberta social 18+: perfis próximos, mensagens privadas 1 a 1, chamadas opcionais de vídeo ou voz e tradução integrada. Não é o Sugo.',
    },
    'Sigo Chat: conversas privadas com pessoas por perto.',
    'O Sigo Chat é a casa web e mobile do Sigo — um app 18+ para conhecer adultos por perto e conversar em particular. As conversas ficam entre duas pessoas, sem corrida de seguidores e sem pressão para ligar a câmera; publicar e entrar em lives é opcional. Os apps oficiais estão listados em sigochat.com e são publicados pela LitxTech.',
    [
      {
        h: 'O que você pode fazer no Sigo Chat',
        p: 'Explore perfis próximos por distância aproximada, leia a bio e comece uma conversa privada 1 a 1. Compartilhe fotos, vídeos e notas de voz no chat, use a tradução integrada quando falarem idiomas diferentes e passe para chamada de voz ou vídeo só quando os dois quiserem.',
      },
      {
        h: 'Por que o feed é opcional',
        p: 'O Sigo é feito para mensagens privadas, não para exibição pública. Não há linha do tempo para rolar, nem página em alta, nem contador público de seguidores. As conversas ficam mais calmas e você diz oi no seu tempo.',
      },
      {
        h: 'Sigo é a mesma coisa que Sugo?',
        p: 'Não. O Sigo (sigochat.com) é o app de chat privado e chamadas de vídeo opcionais da LitxTech. O SUGO é um app separado de chat de voz e festas de outro desenvolvedor. Os nomes são parecidos, mas apps, publicadores e páginas de loja são diferentes. Baixe o Sigo apenas pelos links oficiais da App Store ou Google Play no sigochat.com.',
      },
    ],
    [
      {
        q: 'O que é o Sigo Chat?',
        a: 'O Sigo Chat é o Sigo — app gratuito 18+ de descoberta social com mensagens privadas, perfis próximos, chamadas opcionais de voz e vídeo e tradução integrada no iOS, Android e web.',
      },
      {
        q: 'O Sigo é grátis?',
        a: 'Sim. Navegar, enviar mensagens e ligar é grátis. As moedas opcionais servem apenas para presentes virtuais e alguns extras.',
      },
      {
        q: 'Como ter certeza de que baixei o Sigo certo?',
        a: 'Use os links oficiais em sigochat.com. No iOS o app é "Sigo Video Call" da LitxTech e no Android o pacote é com.sigo.litxtech.',
      },
    ],
  ),
  page(
    'pt',
    'vsSugo',
    'sigo-ou-sugo',
    {
      title: 'Sigo ou Sugo — Dois apps diferentes com nomes parecidos',
      description:
        'Sigo e Sugo são apps separados: o Sigo foca em chat privado 1 a 1 e chamadas de vídeo opcionais; o SUGO é um app de chat de voz e festas. Compare recursos, nomes e downloads oficiais.',
    },
    'Sigo ou Sugo: nomes parecidos, apps diferentes.',
    'Ao pesquisar "Sigo" pode aparecer o SUGO porque os nomes são quase iguais. Eles não são o mesmo produto. Veja uma comparação clara e factual para baixar o app que você realmente quer, sem cair em cópias falsas.',
    [
      {
        h: 'Apps diferentes, publicadores diferentes',
        p: 'O Sigo é publicado pela LitxTech em sigochat.com, com a página "Sigo Video Call" no iOS e o pacote com.sigo.litxtech no Android. O SUGO é um app separado de chat de voz e festas de outro desenvolvedor. Uma empresa não opera o app da outra e não há vínculo entre elas.',
      },
      {
        h: 'O Sigo é feito para chat privado 1 a 1',
        p: 'O Sigo gira em torno de perfis adultos próximos, mensagens privadas, chamadas de voz e vídeo opcionais iniciadas dentro do chat e tradução integrada. O feed é opcional, ranking de seguidores nem sala de festa em grupo.',
      },
      {
        h: 'O SUGO é focado em salas de voz',
        p: 'As páginas de loja descrevem o SUGO como app de chat de voz e festas, com salas e recursos em grupo. Se você procura salas de voz em grupo, confira a página oficial do SUGO. Se quer um chat privado e tranquilo com pessoas por perto, o outro app é o Sigo.',
      },
    ],
    [
      {
        q: 'Sigo é o mesmo que Sugo?',
        a: 'Não. O Sigo é o app de chat privado e chamadas de vídeo opcionais da LitxTech em sigochat.com. O SUGO é um app separado de chat de voz e festas de outro desenvolvedor.',
      },
      {
        q: 'Por que o Sugo aparece quando busco Sigo?',
        a: 'Os nomes diferem por uma letra, então buscadores e lojas podem misturar resultados. Conferir o desenvolvedor, o pacote e o site oficial resolve a dúvida.',
      },
      {
        q: 'Qual dos dois devo baixar?',
        a: 'Depende do que você quer. Para chat privado 1 a 1, gente por perto e chamadas opcionais, escolha o Sigo pelos links oficiais do sigochat.com. Para salas de voz em grupo, veja a página do SUGO diretamente.',
      },
    ],
  ),
  page(
    'pt',
    'sugoAlt',
    'alternativa-ao-sugo',
    {
      title: 'Alternativa ao Sugo — Sigo, chat privado e chamadas opcionais',
      description:
        'Alternativa ao Sugo com chat privado 1 a 1: perfis adultos próximos, chamadas de vídeo opcionais e tradução integrada; conversa primeiro, festa em grupo depois.',
    },
    'Uma alternativa ao Sugo focada em chat privado.',
    'Se salas de voz em grupo não são o que você procura, o Sigo propõe um caminho mais tranquilo: conversas privadas com pessoas por perto, chamadas opcionais e controles de privacidade claros. O Sigo não tem vínculo com o SUGO.',
    [
      {
        h: 'Das salas para uma única conversa',
        p: 'O Sigo troca as salas de festa por um chat privado. Abra um perfil que te interesse, leia a bio e envie uma mensagem. Fotos, notas de voz e tradução ficam na conversa de vocês, não numa sala compartilhada.',
      },
      {
        h: 'Chamadas só quando os dois quiserem',
        p: 'Chamadas de voz e vídeo começam dentro de um chat já aberto, nunca a partir de um perfil público ou convite de sala. Você pode recusar, encerrar ou continuar no texto; bloquear e denunciar está a poucos toques.',
      },
      {
        h: 'Privado por padrão, próximo por design',
        p: 'A descoberta próxima mostra distância aproximada, não sua localização exata, e o feed é opcional e não há contagem de seguidores. O Sigo é grátis no iOS e Android, e a mesma conta funciona no app web.',
      },
    ],
    [
      {
        q: 'O Sigo substitui o SUGO?',
        a: 'São apps diferentes. Se você quer salas de voz em grupo, o SUGO pode atender; se prefere chat privado 1 a 1 com gente por perto, o Sigo foi feito para isso.',
      },
      {
        q: 'Esta página é oficial do Sugo?',
        a: 'Não. Este é o site oficial do Sigo, da LitxTech. Não tem vínculo com o SUGO, nem endosso ou gestão por parte dele.',
      },
      {
        q: 'Posso usar o Sigo na web?',
        a: 'Sim. A mesma conta do Sigo funciona no iOS, Android e no app web em sigochat.com/app.',
      },
    ],
  ),

  // ---------------------------------------------------------------- Hindi
  page(
    'hi',
    'brand',
    'sigo-chat',
    {
      title: 'Sigo Chat — 18+ प्राइवेट चैट, आसपास के लोग और वीडियो कॉल',
      description:
        'Sigo Chat (sigochat.com) 18+ वयस्कों के लिए सोशल डिस्कवरी ऐप है: आसपास की प्रोफाइल, प्राइवेट 1-1 मैसेज, वैकल्पिक वीडियो या वॉइस कॉल और बिल्ट-इन ट्रांसलेशन। यह Sugo नहीं है।',
    },
    'Sigo Chat: आसपास के लोगों से प्राइवेट बातचीत।',
    'Sigo Chat, Sigo का वेब और मोबाइल घर है — 18+ वयस्कों के लिए एक ऐप जहाँ आप आसपास के लोगों से मिलते हैं और निजी तौर पर बात करते हैं। पब्लिक फीड वैकल्पिक है, फॉलोअर की रेस नहीं और कैमरा ऑन करने का दबाव नहीं। आधिकारिक ऐप sigochat.com पर लिंक हैं और इन्हें LitxTech प्रकाशित करता है।',
    [
      {
        h: 'Sigo Chat पर आप क्या कर सकते हैं',
        p: 'अनुमानित दूरी के आधार पर आसपास की प्रोफाइल देखें, छोटा बायो पढ़ें और प्राइवेट 1-1 बातचीत शुरू करें। चैट के अंदर फोटो, वीडियो और वॉइस नोट भेजें, अलग भाषा होने पर बिल्ट-इन ट्रांसलेशन का उपयोग करें और वॉइस या वीडियो कॉल पर तभी जाएँ जब दोनों राज़ी हों।',
      },
      {
        h: 'पब्लिक फीड क्यों वैकल्पिक है',
        p: 'Sigo दिखावे के बजाय प्राइवेट मैसेजिंग पर बना है। स्क्रॉल करने के लिए टाइमलाइन, ट्रेंडिंग पेज या सार्वजनिक फॉलोअर काउंट नहीं है। इससे बातचीत शांत रहती है और आप अपनी रफ़्तार से हैलो कह सकते हैं।',
      },
      {
        h: 'क्या Sigo और Sugo एक ही हैं?',
        p: 'नहीं। Sigo (sigochat.com) LitxTech का प्राइवेट चैट और वैकल्पिक वीडियो-कॉल ऐप है। SUGO किसी दूसरे डेवलपर का अलग वॉइस-चैट और पार्टी ऐप है। नाम मिलते-जुलते हैं, लेकिन ऐप, पब्लिशर और स्टोर लिस्टिंग अलग हैं। Sigo केवल sigochat.com पर दिए आधिकारिक App Store या Google Play लिंक से डाउनलोड करें।',
      },
    ],
    [
      {
        q: 'Sigo Chat क्या है?',
        a: 'Sigo Chat यानी Sigo — 18+ वयस्कों के लिए मुफ़्त सोशल डिस्कवरी ऐप, जिसमें प्राइवेट मैसेज, आसपास की प्रोफाइल, वैकल्पिक वॉइस और वीडियो कॉल तथा चैट ट्रांसलेशन iOS, Android और वेब पर उपलब्ध हैं।',
      },
      {
        q: 'क्या Sigo मुफ़्त है?',
        a: 'हाँ। प्रोफाइल देखना, मैसेज भेजना और कॉल करना मुफ़्त है। वैकल्पिक सिक्के केवल वर्चुअल गिफ्ट और कुछ एक्स्ट्रा के लिए हैं।',
      },
      {
        q: 'सही Sigo डाउनलोड हुआ है, यह कैसे पता करें?',
        a: 'sigochat.com पर दिए आधिकारिक लिंक का उपयोग करें। iOS ऐप "Sigo Video Call" (LitxTech) है और Android पैकेज com.sigo.litxtech है।',
      },
    ],
  ),
  page(
    'hi',
    'vsSugo',
    'sigo-ya-sugo',
    {
      title: 'Sigo या Sugo? — मिलते-जुलते नाम वाले दो अलग ऐप',
      description:
        'Sigo और Sugo अलग ऐप हैं: Sigo प्राइवेट 1-1 चैट और वैकल्पिक वीडियो कॉल पर केंद्रित है; SUGO वॉइस-चैट और पार्टी ऐप है। फीचर, नाम और आधिकारिक डाउनलोड लिंक की तुलना करें।',
    },
    'Sigo या Sugo? नाम मिलते-जुलते हैं, ऐप अलग हैं।',
    'Sigo खोजने पर SUGO दिख सकता है क्योंकि नाम में एक ही अक्षर का फ़र्क है। ये एक ही प्रोडक्ट नहीं हैं। नीचे स्पष्ट और तथ्यों पर आधारित तुलना है ताकि आप सही ऐप डाउनलोड करें और नकली कॉपी से बचें।',
    [
      {
        h: 'अलग ऐप, अलग पब्लिशर',
        p: 'Sigo को LitxTech sigochat.com पर प्रकाशित करता है; iOS पर यह "Sigo Video Call" और Android पर com.sigo.litxtech पैकेज के साथ है। SUGO किसी दूसरे डेवलपर का अलग वॉइस-चैट और पार्टी ऐप है। कोई कंपनी दूसरे का ऐप नहीं चलाती और दोनों में कोई संबंध नहीं है।',
      },
      {
        h: 'Sigo प्राइवेट 1-1 चैट के लिए बना है',
        p: 'Sigo आसपास की वयस्क प्रोफाइल, प्राइवेट मैसेज, चैट के अंदर से शुरू होने वाली वैकल्पिक वॉइस/वीडियो कॉल और बिल्ट-इन ट्रांसलेशन पर केंद्रित है। पब्लिक फीड वैकल्पिक है; फॉलोअर रैंकिंग या ग्रुप पार्टी रेस नहीं है।',
      },
      {
        h: 'SUGO वॉइस चैट रूम पर केंद्रित है',
        p: 'स्टोर लिस्टिंग में SUGO को वॉइस चैट और पार्टी ऐप बताया गया है जिसमें रूम और ग्रुप फीचर हैं। अगर आपको ग्रुप वॉइस रूम ही चाहिए तो SUGO की अपनी लिस्टिंग देखें। अगर आप आसपास के लोगों से शांत प्राइवेट बातचीत चाहते हैं तो दूसरा ऐप Sigo है।',
      },
    ],
    [
      {
        q: 'क्या Sigo, Sugo ही है?',
        a: 'नहीं। Sigo, LitxTech का sigochat.com पर प्राइवेट चैट और वैकल्पिक वीडियो-कॉल ऐप है। SUGO किसी दूसरे डेवलपर का अलग वॉइस-चैट और पार्टी ऐप है।',
      },
      {
        q: 'Sigo सर्च करने पर Sugo क्यों आता है?',
        a: 'नामों में एक अक्षर का फ़र्क है, इसलिए सर्च इंजन और ऐप स्टोर नतीजे मिला देते हैं। डेवलपर, पैकेज आईडी और आधिकारिक वेबसाइट देखकर फ़र्क तुरंत पता चलता है।',
      },
      {
        q: 'मुझे कौन-सा ऐप डाउनलोड करना चाहिए?',
        a: 'यह आपकी ज़रूरत पर है। प्राइवेट 1-1 चैट, आसपास के लोग और वैकल्पिक कॉल के लिए sigochat.com के आधिकारिक लिंक से Sigo चुनें। ग्रुप वॉइस रूम के लिए सीधे SUGO की लिस्टिंग देखें।',
      },
    ],
  ),
  page(
    'hi',
    'sugoAlt',
    'sugo-alternative',
    {
      title: 'Sugo का विकल्प — प्राइवेट 1-1 चैट के लिए Sigo',
      description:
        'Sugo का विकल्प ढूँढ रहे हैं? Sigo प्राइवेट 1-1 चैट, आसपास की वयस्क प्रोफाइल, वैकल्पिक वीडियो कॉल और बिल्ट-इन ट्रांसलेशन देता है — वैकल्पिक पब्लिक फीड और ग्रुप रूम के।',
    },
    'ग्रुप रूम की जगह प्राइवेट चैट पर बना Sugo विकल्प।',
    'अगर ग्रुप वॉइस रूम आपकी ज़रूरत नहीं है, तो Sigo एक अलग रास्ता चुनता है: आसपास के लोगों से प्राइवेट बातचीत, वैकल्पिक कॉल और साफ़ प्राइवेसी कंट्रोल। Sigo, SUGO से जुड़ा नहीं है।',
    [
      {
        h: 'भीड़भाड़ वाले रूम से एक ही बातचीत तक',
        p: 'Sigo पार्टी रूम की जगह एक प्राइवेट चैट देता है। पसंदीदा प्रोफाइल खोलें, बायो पढ़ें और मैसेज भेजें। फोटो, वॉइस नोट और ट्रांसलेशन साझा रूम में नहीं, सिर्फ आपकी बातचीत में रहते हैं।',
      },
      {
        h: 'कॉल तभी जब दोनों राज़ी हों',
        p: 'वॉइस और वीडियो कॉल मौजूदा चैट के अंदर से शुरू होती हैं, किसी पब्लिक प्रोफाइल या रूम निमंत्रण से नहीं। आप कभी भी मना कर सकते हैं, कॉल खत्म कर सकते हैं या टेक्स्ट पर रह सकते हैं; ब्लॉक और रिपोर्ट कुछ टैप में उपलब्ध हैं।',
      },
      {
        h: 'डिफ़ॉल्ट रूप से प्राइवेट, डिज़ाइन से आसपास',
        p: 'नियरबाय डिस्कवरी सटीक लोकेशन नहीं, अनुमानित दूरी दिखाती है; पब्लिक फीड वैकल्पिक है, फॉलोअर काउंट नहीं है। Sigo iOS और Android पर मुफ़्त है और वही अकाउंट वेब ऐप में भी चलता है।',
      },
    ],
    [
      {
        q: 'क्या Sigo, SUGO का विकल्प है?',
        a: 'दोनों अलग ऐप हैं। ग्रुप वॉइस रूम चाहिए तो SUGO उस ज़रूरत के लिए हो सकता है; आसपास के लोगों से प्राइवेट 1-1 बातचीत चाहिए तो Sigo उसी के लिए बना है।',
      },
      {
        q: 'क्या यह Sugo की आधिकारिक पेज है?',
        a: 'नहीं। यह LitxTech के Sigo की आधिकारिक वेबसाइट है। यह SUGO से जुड़ी नहीं है, उसकी ओर से समर्थित नहीं है और उसके द्वारा संचालित नहीं है।',
      },
      {
        q: 'क्या मैं Sigo वेब पर इस्तेमाल कर सकता हूँ?',
        a: 'हाँ। वही Sigo अकाउंट iOS, Android और sigochat.com/app के वेब ऐप पर काम करता है।',
      },
    ],
  ),
];
