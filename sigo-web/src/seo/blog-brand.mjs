// Brand-intent editorial guides. Each language has its own copy explaining
// Sigo, the difference from similarly named apps, private-chat alternatives
// and safe official downloads. No affiliation with other brands is implied.

function make(language, topic, slug, title, description, h1, intro, sections, tips) {
  return {
    key: `${language}-${topic}`,
    language,
    topic,
    slug,
    date: '2026-12-15',
    updated: '2026-12-15',
    title,
    description,
    h1,
    intro,
    sections: sections.map(([h, p]) => ({ h, p })),
    tips,
  };
}

export const BRAND_POSTS = [
  // ---------------------------------------------------------------- English
  make(
    'en', 'brand-guide', 'what-is-sigo-chat-app',
    'What is Sigo Chat? The private 18+ chat app explained',
    'A clear guide to Sigo Chat: what the app does, how nearby discovery works, what is free, which calls are optional and how to verify the official download.',
    'What is Sigo Chat? The private 18+ chat app explained.',
    'Sigo Chat is the name many people use for Sigo, an adult social discovery app built around private one-to-one conversations. This guide covers what it does, what it deliberately leaves out and how to tell the official app apart from similar names.',
    [
      ['What Sigo is designed for', 'Sigo is for adults 18 and over who want to meet people nearby with an optional feed and no follower competition. You browse profiles by approximate distance, open one that interests you and start a private chat. Messages, photos, videos and voice notes stay inside that conversation.'],
      ['Features that shape the experience', 'Built-in translation helps when you speak different languages, and optional voice or video calls start only from inside an existing chat. The same account works on iOS, Android and the web app, while location stays approximate rather than an exact address.'],
      ['How to confirm it is the official app', 'Download only from the links on sigochat.com. On iOS the listing is "Sigo Video Call" by LitxTech; on Android the package is com.sigo.litxtech. Similar-sounding names such as SUGO belong to separate apps from other developers.'],
    ],
    [
      'Look for LitxTech as the publisher in the store listing.',
      'Download from sigochat.com rather than search ads.',
      'Remember Sigo has no follower ranking.',
      'Check that the Android package is com.sigo.litxtech.',
    ],
  ),
  make(
    'en', 'brand-vs-sugo', 'sigo-vs-sugo-difference',
    'Sigo vs Sugo: the difference between the two apps',
    'Confused by Sigo and Sugo? Learn how the two apps differ in purpose, publisher, features and official listings, and why the similar names appear together in search.',
    'Sigo vs Sugo: the difference between the two apps.',
    'Sigo and Sugo sound almost identical, so people often assume they are the same product. They are not. Here is a straightforward comparison based on what each app says about itself and how to verify you are downloading the right one.',
    [
      ['Two different apps and publishers', 'Sigo is a private chat and optional video-call app from LitxTech at sigochat.com. SUGO is a separate voice-chat and party app from another developer. They do not share a publisher, an account system or a company.'],
      ['Private 1v1 chats versus voice rooms', 'Sigo centres on nearby adult profiles, private one-to-one messages and calls that begin inside a chat. SUGO\'s store description focuses on voice chat and party rooms with group features. If you want group rooms, check SUGO\'s own listing; if you want private chats, choose Sigo.'],
      ['Why search results mix the names', 'The names differ by one letter, so search engines and app stores can return both. Checking the developer name, package ID and official website removes the confusion quickly. Never download a lookalike from an unofficial mirror.'],
    ],
    [
      'Compare the publisher: LitxTech for Sigo.',
      'Compare the Android package: com.sigo.litxtech for Sigo.',
      'Decide whether you want private 1v1 chat or group voice rooms.',
      'Use sigochat.com for official Sigo links only.',
    ],
  ),
  make(
    'en', 'brand-sugo-alt', 'sugo-alternative-private-chat',
    'Looking for a Sugo alternative? Why Sigo takes a private approach',
    'If group voice rooms are not your style, Sigo is a Sugo alternative built for private 1v1 chat, nearby adult profiles, optional calls and built-in translation.',
    'Looking for a Sugo alternative? Why Sigo takes a private approach.',
    'People searching for a Sugo alternative usually want something calmer than busy group voice rooms. Sigo is a separate app that makes that trade: fewer shared stages, more one-to-one conversation and clear controls over who can reach you.',
    [
      ['One conversation instead of a crowded room', 'Sigo replaces party rooms with a single private chat. You open a profile, read the bio and send a message. Photos, voice notes and translations remain between the two of you instead of being shared with a room.'],
      ['Calls with consent built in', 'Voice and video calls start from inside a chat, never from a public profile or room invitation. Either person can decline, end the call or stay on text, and blocking or reporting takes only a few taps.'],
      ['Privacy and distance by default', 'Nearby discovery uses approximate distance rather than an exact address, and there is no public follower count. Download is free on iOS and Android, and the same account opens in the web app.'],
    ],
    [
      'Choose Sigo if private 1v1 messaging is your priority.',
      'Choose SUGO if you specifically need group voice rooms.',
      'Sigo is not affiliated with SUGO in any way.',
      'Use the official sigochat.com links to download Sigo.',
    ],
  ),
  make(
    'en', 'brand-download', 'download-sigo-safely-ios-android',
    'How to download Sigo safely on iPhone, Android and the web',
    'A safe download checklist for Sigo: official App Store and Google Play identifiers, web app access, what to verify before installing and how to spot lookalike apps.',
    'How to download Sigo safely on iPhone, Android and the web.',
    'Because several apps have similar names, the safest way to install Sigo is to start from the official source instead of a search result or random mirror. This checklist takes less than a minute and prevents most lookalike mistakes.',
    [
      ['Start from sigochat.com', 'The official site links directly to the App Store and Google Play listings. On iPhone the app is "Sigo Video Call" by LitxTech, and on Android the package ID is com.sigo.litxtech. If a listing shows a different developer or package, stop and go back to sigochat.com.'],
      ['Check before you install', 'Read the publisher line, app icon and screenshots before tapping install. Sigo is an 18+ social discovery app with private messaging, translation and optional calls — not a group voice-room party app. A mismatch means you found a different product.'],
      ['Use the web app without installing', 'You can sign in with the same account at sigochat.com/app on a phone or computer. Conversations stay in sync between mobile and web, so you can pick up a chat on a larger screen without another download.'],
    ],
    [
      'Download only from links on sigochat.com.',
      'Verify LitxTech as the iOS publisher.',
      'Verify com.sigo.litxtech as the Android package.',
      'Never trust unofficial APK mirrors or lookalike names.',
    ],
  ),

  // ---------------------------------------------------------------- Turkish
  make(
    'tr', 'brand-guide', 'sigo-nedir-ne-ise-yarar',
    'Sigo nedir? 18+ özel sohbet uygulaması ne işe yarar?',
    'Sigo Chat nedir, nasıl çalışır ve ne işe yarar? Yakındaki profiller, özel mesajlaşma, isteğe bağlı görüntülü arama, çeviri ve resmi indirme rehberi tek yazıda.',
    'Sigo nedir? 18+ özel sohbet uygulaması ne işe yarar?',
    'Sigo Chat, birçok kişinin Sigo uygulaması için kullandığı isimdir. 18 yaş üstü yetişkinlerin yakınındaki insanlarla özel sohbet etmesi için tasarlanmış bir sosyal keşif uygulamasıdır. Bu yazı ne yaptığını, neleri bilinçli olarak dışarıda bıraktığını ve resmi uygulamayı benzer isimlerden nasıl ayıracağını anlatır.',
    [
      ['Sigo ne için tasarlandı?', 'Sigo, herkese açık bir akış veya takipçi yarışı olmadan yakınındaki yetişkinlerle tanışmak isteyenler içindir. Profilleri yaklaşık mesafeye göre görür, ilgini çeken birini açar ve özel sohbet başlatırsın. Mesajlar, fotoğraflar, videolar ve sesli notlar o sohbetin içinde kalır.'],
      ['Deneyimi şekillendiren özellikler', 'Farklı dillerde konuşuyorsanız yerleşik çeviri yardımcı olur; sesli veya görüntülü arama yalnızca mevcut sohbetin içinden başlar. Aynı hesap iOS, Android ve web uygulamasında çalışır; konum tam adres olarak değil yaklaşık mesafe olarak gösterilir.'],
      ['Resmi uygulama olduğunu nasıl anlarım?', 'Yalnızca sigochat.com üzerindeki bağlantılardan indir. iOS\'ta liste "Sigo Video Call" (LitxTech), Android\'de paket adı com.sigo.litxtech olarak görünür. SUGO gibi benzer isimli uygulamalar başka geliştiricilere aittir.'],
    ],
    [
      'Mağazada yayıncı olarak LitxTech adını kontrol et.',
      'Reklam yerine sigochat.com bağlantısını kullan.',
      'Sigo\'da isteğe bağlı paylaşım veya takipçi sıralaması yoktur.',
      'Android paket adının com.sigo.litxtech olduğunu doğrula.',
    ],
  ),
  make(
    'tr', 'brand-vs-sugo', 'sigo-ve-sugo-farki',
    'Sigo ve Sugo farkı: iki benzer isimli uygulama arasındaki ayrım',
    'Sigo mu Sugo mu karışıyor? İki uygulamanın amacı, yayıncısı, özellikleri ve resmi mağaza kayıtları arasındaki farkı tüm ayrıntılarıyla öğren.',
    'Sigo ve Sugo farkı: iki benzer isimli uygulama arasındaki ayrım.',
    'Sigo ile Sugo neredeyse aynı okunur, bu yüzden sık sık aynı ürün sanılırlar. Aynı değiller. Aşağıda iki uygulamanın kendi açıklamalarına dayanan doğrudan bir karşılaştırma var.',
    [
      ['Farklı uygulamalar ve yayıncılar', 'Sigo, LitxTech\'in sigochat.com adresindeki özel sohbet ve isteğe bağlı görüntülü arama uygulamasıdır. SUGO ise başka bir geliştiricinin sesli sohbet ve parti uygulamasıdır. Ortak bir yayıncıları, hesap sistemleri veya şirket bağları yoktur.'],
      ['Özel 1v1 sohbet mi, sesli odalar mı?', 'Sigo yakındaki yetişkin profillerine, özel bire bir mesajlara ve sohbet içinden başlayan aramalara odaklanır. SUGO\'nun mağaza açıklaması sesli sohbet ve grup özellikli parti odalarını öne çıkarır. Grup odası istiyorsan SUGO\'nun kendi sayfasına, özel sohbet istiyorsan Sigo\'ya bak.'],
      ['Arama sonuçları neden karışıyor?', 'İsimler tek harf farklı olduğu için arama motorları ve mağazalar ikisini birlikte gösterebilir. Geliştirici adı, paket kimliği ve resmi web sitesini kontrol etmek karışıklığı hızla giderir. Resmi olmayan aynalardan kopya uygulama indirme.'],
    ],
    [
      'Yayıncıyı karşılaştır: Sigo\'da LitxTech yazar.',
      'Android paketini karşılaştır: Sigo için com.sigo.litxtech.',
      'Özel 1v1 sohbet mi grup sesli odası mı istediğine karar ver.',
      'Resmi Sigo indirmesi için yalnızca sigochat.com\'u kullan.',
    ],
  ),
  make(
    'tr', 'brand-sugo-alt', 'sugo-alternatifi-ozel-sohbet',
    'Sugo alternatifi arıyorsan: Sigo neden özel sohbeti seçiyor?',
    'Grup sesli odaları sana göre değilse Sigo özel 1v1 sohbet, yakındaki yetişkin profilleri, isteğe bağlı arama ve yerleşik çeviri için tasarlanmış bir Sugo alternatifidir.',
    'Sugo alternatifi arıyorsan: Sigo neden özel sohbeti seçiyor?',
    'Sugo alternatifi arayanlar genellikle kalabalık sesli odalardan daha sakin bir şey ister. Sigo ayrı bir uygulamadır ve bu dengeyi başka türlü kurar: daha az ortak sahne, daha çok bire bir sohbet ve kimin sana ulaşabileceği üzerinde net kontrol.',
    [
      ['Kalabalık oda yerine tek bir sohbet', 'Sigo parti odalarının yerine tek bir özel sohbeti koyar. Bir profili açar, biyografiyi okur ve mesaj gönderirsin. Fotoğraf, sesli not ve çeviri odada değil, sadece ikinizin arasında kalır.'],
      ['Rıza üzerine kurulu arama', 'Sesli ve görüntülü aramalar herkese açık profilden veya oda davetinden değil, sohbetin içinden başlar. İki taraftan biri reddedebilir, bitirebilir ya da yazışmada kalabilir; engelleme ve bildirme birkaç dokunuş sürer.'],
      ['Varsayılan gizlilik ve yaklaşık mesafe', 'Yakındaki kişiler ekranı tam adres yerine yaklaşık mesafe kullanır; isteğe bağlı paylaşım veya takipçi sayısı yoktur. iOS ve Android indirmesi ücretsizdir, aynı hesap web uygulamasında da açılır.'],
    ],
    [
      'Önceliğin özel 1v1 mesajlaşmaysa Sigo\'yu seç.',
      'Özellikle grup sesli odası gerekiyorsa SUGO\'ya bak.',
      'Sigo hiçbir şekilde SUGO ile bağlantılı değildir.',
      'Sigo indirmesi için resmi sigochat.com bağlantılarını kullan.',
    ],
  ),
  make(
    'tr', 'brand-download', 'sigo-guvenli-indirme-ios-android',
    'Sigo güvenli indirme: iPhone, Android ve web için kontrol listesi',
    'Sigo güvenli indirme rehberi: resmi App Store ve Google Play kimlikleri, web uygulaması erişimi, kurulum öncesi kontrol ve sahte uygulamayı ayırt etme yöntemleri.',
    'Sigo güvenli indirme: iPhone, Android ve web için kontrol listesi.',
    'Benzer isimli birkaç uygulama olduğu için Sigo\'yu güvenle kurmanın en iyi yolu arama sonucundan veya rastgele bir aynadan değil, resmi kaynaktan başlamaktır. Bu kontrol listesi bir dakikadan kısa sürer ve benzer isimli uygulama hatalarının çoğunu önler.',
    [
      ['sigochat.com ile başla', 'Resmi site doğrudan App Store ve Google Play sayfalarına bağlanır. iPhone\'da uygulama LitxTech\'in "Sigo Video Call" listesidir; Android\'de paket adı com.sigo.litxtech\'tir. Farklı bir geliştirici veya paket görürsen durup sigochat.com\'a dön.'],
      ['Kurulumdan önce kontrol et', 'İndir\'e basmadan önce yayıncı satırını, uygulama simgesini ve ekran görüntülerini oku. Sigo; özel mesajlaşma, çeviri ve isteğe bağlı aramalar sunan 18+ bir sosyal keşif uygulamasıdır, grup sesli odası uygulaması değildir. Uyuşmazlık varsa yanlış üründesin.'],
      ['Kurulum yapmadan web uygulamasını kullan', 'sigochat.com/app adresine telefon veya bilgisayardan aynı hesapla giriş yapabilirsin. Sohbetler mobil ve web arasında eşitlenir; başka bir indirme yapmadan büyük ekrandan sohbete devam edebilirsin.'],
    ],
    [
      'Sadece sigochat.com bağlantılarından indir.',
      'iOS\'ta yayıncının LitxTech olduğunu doğrula.',
      'Android\'de paketin com.sigo.litxtech olduğunu doğrula.',
      'Resmi olmayan APK sitelerine veya benzer isimlere güvenme.',
    ],
  ),

  // ---------------------------------------------------------------- Spanish
  make(
    'es', 'brand-guide', 'que-es-sigo-chat',
    '¿Qué es Sigo Chat? La app de chat privado para adultos 18+',
    'Guía clara de Sigo Chat: qué hace la app, cómo funciona el descubrimiento cercano, qué es gratis, cuándo las llamadas son opcionales y cómo verificar la descarga oficial.',
    '¿Qué es Sigo Chat? La app de chat privado para adultos 18+.',
    'Sigo Chat es el nombre con el que mucha gente busca a Sigo, una app de descubrimiento social para adultos basada en conversaciones privadas uno a uno. Aquí explicamos qué hace, qué deja fuera a propósito y cómo distinguir la app oficial de nombres parecidos.',
    [
      ['Para qué está diseñado Sigo', 'Sigo es para mayores de 18 años que quieren conocer gente cercana sin un muro público ni competencia por seguidores. Exploras perfiles por distancia aproximada, abres uno que te interesa y empiezas un chat privado. Mensajes, fotos, vídeos y notas de voz se quedan dentro de esa conversación.'],
      ['Funciones que marcan la experiencia', 'La traducción integrada ayuda si habláis idiomas distintos, y las llamadas de voz o vídeo solo empiezan desde un chat ya abierto. La misma cuenta funciona en iOS, Android y la web, mientras la ubicación se muestra como distancia aproximada, no como dirección exacta.'],
      ['Cómo confirmar que es la app oficial', 'Descarga solo desde los enlaces de sigochat.com. En iOS la ficha es "Sigo Video Call" de LitxTech; en Android el paquete es com.sigo.litxtech. Nombres parecidos como SUGO pertenecen a apps separadas de otros desarrolladores.'],
    ],
    [
      'Comprueba que LitxTech aparece como editor en la tienda.',
      'Descarga desde sigochat.com y no desde anuncios de búsqueda.',
      'Recuerda que en Sigo el feed es opcional y no hay ranking de seguidores.',
      'Verifica que el paquete de Android es com.sigo.litxtech.',
    ],
  ),
  make(
    'es', 'brand-vs-sugo', 'diferencia-entre-sigo-y-sugo',
    'Sigo vs Sugo: diferencias entre dos apps de nombre parecido',
    '¿Confundes Sigo con Sugo? Descubre en qué se diferencian en propósito, editor, funciones y fichas oficiales, y por qué los nombres aparecen juntos en las búsquedas.',
    'Sigo vs Sugo: diferencias entre dos apps de nombre parecido.',
    'Sigo y Sugo suenan casi igual, así que muchas personas creen que son el mismo producto. No lo son. Aquí tienes una comparación directa basada en lo que cada app dice de sí misma y en cómo comprobar que descargas la correcta.',
    [
      ['Dos apps y editores diferentes', 'Sigo es una app de chat privado y videollamadas opcionales de LitxTech en sigochat.com. SUGO es una app separada de chat de voz y fiestas de otro desarrollador. No comparten editor, sistema de cuentas ni empresa.'],
      ['Chat privado 1 a 1 frente a salas de voz', 'Sigo se centra en perfiles adultos cercanos, mensajes privados uno a uno y llamadas que nacen dentro del chat. La ficha de SUGO se enfoca en chat de voz y salas de fiesta con funciones grupales. Si quieres salas grupales, mira la ficha de SUGO; si quieres chats privados, elige Sigo.'],
      ['Por qué se mezclan en los resultados', 'Los nombres difieren en una letra, así que buscadores y tiendas pueden mostrar ambos. Revisar el desarrollador, el paquete y la web oficial resuelve la duda en segundos. Nunca instales una copia desde un espejo no oficial.'],
    ],
    [
      'Compara el editor: LitxTech para Sigo.',
      'Compara el paquete Android: com.sigo.litxtech para Sigo.',
      'Decide si buscas chat privado 1 a 1 o salas de voz grupales.',
      'Usa sigochat.com para los enlaces oficiales de Sigo.',
    ],
  ),
  make(
    'es', 'brand-sugo-alt', 'alternativa-a-sugo-chat-privado',
    '¿Buscas alternativa a Sugo? Sigo apuesta por el chat privado',
    'Si las salas de voz grupales no son lo tuyo, Sigo es una alternativa a Sugo centrada en chat privado 1 a 1, perfiles adultos cercanos, llamadas opcionales y traducción integrada.',
    '¿Buscas alternativa a Sugo? Sigo apuesta por el chat privado.',
    'Quien busca una alternativa a Sugo suele querer algo más tranquilo que salas de voz llenas de gente. Sigo es una app independiente que hace otro intercambio: menos escenarios compartidos, más conversación uno a uno y controles claros sobre quién puede escribirte.',
    [
      ['Una conversación en vez de una sala llena', 'Sigo cambia las salas de fiesta por un único chat privado. Abres un perfil, lees la bio y envías un mensaje. Fotos, notas de voz y traducciones se quedan entre vosotros dos, no en una sala compartida.'],
      ['Llamadas con consentimiento', 'Las llamadas de voz y vídeo empiezan dentro de un chat existente, nunca desde un perfil público o una invitación a sala. Cualquiera puede rechazar, colgar o seguir escribiendo; bloquear y reportar está a unos pocos toques.'],
      ['Privacidad y distancia por defecto', 'El descubrimiento cercano usa distancia aproximada, no una dirección exacta, y no hay muro público ni contador de seguidores. La descarga es gratis en iOS y Android, y la misma cuenta abre en la app web.'],
    ],
    [
      'Elige Sigo si te importa más el mensaje privado 1 a 1.',
      'Elige SUGO si necesitas específicamente salas de voz grupales.',
      'Sigo no tiene ningún vínculo con SUGO.',
      'Usa los enlaces oficiales de sigochat.com para descargar Sigo.',
    ],
  ),
  make(
    'es', 'brand-download', 'descargar-sigo-seguro-ios-android',
    'Cómo descargar Sigo con seguridad en iPhone, Android y web',
    'Lista segura para descargar Sigo: identificadores oficiales de App Store y Google Play, acceso a la app web, qué comprobar antes de instalar y cómo detectar apps imitadoras.',
    'Cómo descargar Sigo con seguridad en iPhone, Android y web.',
    'Como hay varias apps con nombres parecidos, la forma más segura de instalar Sigo es empezar por la fuente oficial y no por un resultado de búsqueda o un espejo aleatorio. Esta lista tarda menos de un minuto y evita la mayoría de errores con imitaciones.',
    [
      ['Empieza en sigochat.com', 'La web oficial enlaza directamente a App Store y Google Play. En iPhone la app es "Sigo Video Call" de LitxTech y en Android el paquete es com.sigo.litxtech. Si ves otro desarrollador o paquete, detente y vuelve a sigochat.com.'],
      ['Comprueba antes de instalar', 'Lee el editor, el icono y las capturas antes de pulsar instalar. Sigo es una app de descubrimiento social 18+ con mensajería privada, traducción y llamadas opcionales, no una app de salas de voz grupales. Si no coincide, encontraste otro producto.'],
      ['Usa la app web sin instalar nada', 'Puedes iniciar sesión con la misma cuenta en sigochat.com/app desde el móvil o el ordenador. Las conversaciones se sincronizan entre móvil y web, así que puedes continuar un chat en una pantalla grande sin otra descarga.'],
    ],
    [
      'Descarga solo desde los enlaces de sigochat.com.',
      'Verifica LitxTech como editor en iOS.',
      'Verifica com.sigo.litxtech como paquete en Android.',
      'No confíes en espejos APK no oficiales ni en nombres parecidos.',
    ],
  ),

  // ---------------------------------------------------------------- Arabic
  make(
    'ar', 'brand-guide', 'ma-huwa-sigo-chat',
    'ما هو سيغو شات؟ دليل تطبيق الدردشة الخاصة 18+',
    'دليل واضح لـ سيغو شات: ماذا يفعل التطبيق، وكيف يعمل اكتشاف الأشخاص القريبين، وما المجاني، ومتى تكون المكالمات اختيارية، وكيف تتحقق من التحميل الرسمي.',
    'ما هو سيغو شات؟ دليل تطبيق الدردشة الخاصة 18+.',
    'سيغو شات هو الاسم الذي يبحث به كثيرون عن تطبيق Sigo، وهو تطبيق اكتشاف اجتماعي للبالغين يقوم على المحادثات الخاصة الفردية. نشرح هنا ما يقدمه، وما يستبعده عمداً، وكيف تميز التطبيق الرسمي عن الأسماء المتشابهة.',
    [
      ['لماذا صُمم Sigo؟', 'Sigo مخصص للبالغين 18 عاماً فأكثر الذين يريدون التعرف على أشخاص قريبين دون منشور عام أو منافسة على المتابعين. تتصفح الملفات حسب مسافة تقريبية، وتفتح ملفاً يثير اهتمامك وتبدأ دردشة خاصة. تبقى الرسائل والصور والفيديو والرسائل الصوتية داخل تلك المحادثة.'],
      ['ميزات تصنع التجربة', 'تساعد الترجمة المدمجة عند اختلاف اللغة، وتبدأ المكالمات الصوتية أو المرئية الاختيارية من داخل دردشة قائمة فقط. يعمل الحساب نفسه على iOS وأندرويد والويب، ويظهر الموقع كمسافة تقريبية لا كعنوان دقيق.'],
      ['كيف تتأكد أنه التطبيق الرسمي؟', 'حمّل فقط من الروابط الموجودة على sigochat.com. في iOS تظهر القائمة باسم "Sigo Video Call" من LitxTech، وفي أندرويد يكون معرّف الحزمة com.sigo.litxtech. الأسماء المشابهة مثل SUGO تخص تطبيقات منفصلة لمطورين آخرين.'],
    ],
    [
      'تأكد من ظهور LitxTech كناشر في صفحة المتجر.',
      'حمّل من sigochat.com لا من إعلانات البحث.',
      'تذكّر أن Sigo بلا منشور عام أو ترتيب متابعين.',
      'تحقق من أن حزمة أندرويد هي com.sigo.litxtech.',
    ],
  ),
  make(
    'ar', 'brand-vs-sugo', 'farq-sigo-wa-sugo',
    'الفرق بين Sigo وSugo: تطبيقان مختلفان بأسماء متشابهة',
    'هل تحتار بين Sigo وSugo؟ تعرّف على الفروق في الهدف والناشر والميزات وصفحات المتاجر الرسمية، ولماذا يظهر الاسمان معاً في نتائج البحث.',
    'الفرق بين Sigo وSugo: تطبيقان مختلفان بأسماء متشابهة.',
    'يبدو الاسمان Sigo وSugo متطابقين تقريباً، لذلك يظن كثيرون أنهما المنتج نفسه. لكنهما مختلفان. إليك مقارنة مباشرة مبنية على وصف كل تطبيق لنفسه وعلى طريقة التحقق من التطبيق الصحيح.',
    [
      ['تطبيقان وناشران مختلفان', 'Sigo هو تطبيق دردشة خاصة ومكالمات فيديو اختيارية من LitxTech على sigochat.com. أما SUGO فهو تطبيق منفصل للدردشة الصوتية والحفلات من مطور آخر. لا يشتركان في ناشر ولا نظام حسابات ولا شركة.'],
      ['دردشة خاصة فردية مقابل غرف صوتية', 'يركز Sigo على الملفات القريبة للبالغين والرسائل الخاصة الفردية والمكالمات التي تبدأ من داخل الدردشة. أما وصف SUGO في المتاجر فيركّز على الدردشة الصوتية وغرف الحفلات بميزات جماعية. للغرف الجماعية راجع صفحة SUGO، وللدردشة الخاصة اختر Sigo.'],
      ['لماذا تختلط الأسماء في البحث؟', 'يختلف الاسمان بحرف واحد، لذلك قد تعرض محركات البحث والمتاجر كليهما. فحص اسم المطور ومعرّف الحزمة والموقع الرسمي يحسم الأمر سريعاً. لا تحمّل نسخة من موقع غير رسمي.'],
    ],
    [
      'قارن الناشر: LitxTech لتطبيق Sigo.',
      'قارن حزمة أندرويد: com.sigo.litxtech لتطبيق Sigo.',
      'حدد ما إذا أردت دردشة خاصة فردية أم غرف صوتية جماعية.',
      'استخدم sigochat.com فقط لروابط Sigo الرسمية.',
    ],
  ),
  make(
    'ar', 'brand-sugo-alt', 'badil-sugo-lildardasha-alakhasiya',
    'تبحث عن بديل Sugo؟ لماذا يختار Sigo الدردشة الخاصة',
    'إن لم تكن غرف الصوت الجماعية أسلوبك، فإن Sigo بديل لـ Sugo قائم على الدردشة الخاصة الفردية والملفات القريبة والمكالمات الاختيارية والترجمة المدمجة.',
    'تبحث عن بديل Sugo؟ لماذا يختار Sigo الدردشة الخاصة.',
    'من يبحث عن بديل لـ Sugo يريد عادة شيئاً أهدأ من غرف الصوت المزدحمة. Sigo تطبيق منفصل يقدم مقايضة مختلفة: مسارح مشتركة أقل، ومحادثة فردية أكثر، وتحكماً واضحاً بمن يستطيع التواصل معك.',
    [
      ['محادثة واحدة بدل غرفة مزدحمة', 'يستبدل Sigo غرف الحفلات بدردشة خاصة واحدة. تفتح ملفاً وتقرأ نبذته وترسل رسالة. تبقى الصور والرسائل الصوتية والترجمة بينكما فقط بدلاً من مشاركتها مع غرفة كاملة.'],
      ['مكالمات قائمة على الموافقة', 'تبدأ المكالمات الصوتية والمرئية من داخل دردشة قائمة، لا من ملف عام أو دعوة لغرفة. يستطيع أي طرف الرفض أو الإنهاء أو البقاء على الكتابة، والحجب والإبلاغ متاحان بلمسات قليلة.'],
      ['خصوصية افتراضية ومسافة تقريبية', 'يستخدم اكتشاف القريب مسافة تقريبية لا عنواناً دقيقاً، ولا يوجد منشور عام أو عدد متابعين. التحميل مجاني على iOS وأندرويد، ويفتح الحساب نفسه في تطبيق الويب.'],
    ],
    [
      'اختر Sigo إذا كانت أولويتك الرسائل الخاصة الفردية.',
      'اختر SUGO إذا كنت تحتاج تحديداً غرف صوت جماعية.',
      'Sigo غير تابع لـ SUGO بأي شكل من الأشكال.',
      'استخدم روابط sigochat.com الرسمية لتحميل Sigo.',
    ],
  ),
  make(
    'ar', 'brand-download', 'tahmil-sigo-biaman-ios-android',
    'كيف تحمّل Sigo بأمان على iPhone وأندرويد والويب',
    'قائمة تحميل آمنة لـ Sigo: معرّفات App Store وGoogle Play الرسمية، والوصول إلى تطبيق الويب، وما يجب فحصه قبل التثبيت، وكيف تكتشف التطبيقات المقلدة.',
    'كيف تحمّل Sigo بأمان على iPhone وأندرويد والويب.',
    'لوجود عدة تطبيقات بأسماء متشابهة، فإن أضمن طريقة لتثبيت Sigo هي البدء من المصدر الرسمي لا من نتيجة بحث أو موقع مرآة عشوائي. تستغرق هذه القائمة أقل من دقيقة وتمنع معظم أخطاء التطبيقات المشابهة.',
    [
      ['ابدأ من sigochat.com', 'يربط الموقع الرسمي مباشرة بصفحتي App Store وGoogle Play. في iPhone التطبيق هو "Sigo Video Call" من LitxTech، وفي أندرويد معرّف الحزمة com.sigo.litxtech. إذا ظهر مطور أو معرّف مختلف فتوقف وارجع إلى sigochat.com.'],
      ['تحقق قبل التثبيت', 'اقرأ اسم الناشر والأيقونة ولقطات الشاشة قبل الضغط على تثبيت. Sigo تطبيق اكتشاف اجتماعي 18+ فيه رسائل خاصة وترجمة ومكالمات اختيارية، وليس تطبيق غرف صوت جماعية. أي اختلاف يعني أنك وجدت منتجاً آخر.'],
      ['استخدم تطبيق الويب بلا تثبيت', 'يمكنك تسجيل الدخول بالحساب نفسه على sigochat.com/app من الهاتف أو الكمبيوتر. تتزامن المحادثات بين الجوال والويب، ويمكنك متابعة الدردشة على شاشة أكبر دون تحميل آخر.'],
    ],
    [
      'حمّل فقط من الروابط الموجودة على sigochat.com.',
      'تأكد من LitxTech كناشر على iOS.',
      'تأكد من com.sigo.litxtech كحزمة على أندرويد.',
      'لا تثق بمواقع APK غير الرسمية أو الأسماء المشابهة.',
    ],
  ),

  // ---------------------------------------------------------------- Filipino
  make(
    'fil', 'brand-guide', 'ano-ang-sigo-chat',
    'Ano ang Sigo Chat? Gabay sa pribadong 18+ chat app',
    'Malinaw na gabay sa Sigo Chat: ano ang ginagawa nito, paano gumagana ang nearby discovery, ano ang libre, kailan opsyonal ang tawag at paano i-verify ang opisyal na download.',
    'Ano ang Sigo Chat? Gabay sa pribadong 18+ chat app.',
    'Ang Sigo Chat ay ang pangalang madalas gamitin sa Sigo, isang social discovery app para sa mga adulto na nakabatay sa pribadong isa-sa-isang usapan. Ipaliwanag dito ang ginagawa nito, ang sadyang hindi kasama at kung paano makikilala ang opisyal na app sa mga katunog na pangalan.',
    [
      ['Para saan ang Sigo?', 'Ang Sigo ay para sa 18 pataas na gustong makakilala ng malapit na tao nang opsyonal ang feed, walang follower competition. Mag-browse ka ng profile sa tinatayang distansya, buksan ang interesado at magsimula ng pribadong chat. Ang mensahe, litrato, video at voice note ay nasa loob lang ng usapang iyon.'],
      ['Mga tampok na humuhubog sa karanasan', 'Nakakatulong ang built-in translation kapag magkaiba ang wika, at ang opsyonal na voice o video call ay nagsisimula lang sa loob ng kasalukuyang chat. Gumagana ang parehong account sa iOS, Android at web app, at tinatayang distansya lang ang lokasyon.'],
      ['Paano makumpirmang opisyal na app ito', 'Mag-download lang mula sa mga link sa sigochat.com. Sa iOS ang listing ay "Sigo Video Call" ng LitxTech; sa Android ang package ay com.sigo.litxtech. Ang mga katunog na pangalan tulad ng SUGO ay hiwalay na app ng ibang developer.'],
    ],
    [
      'Tingnan kung LitxTech ang publisher sa store listing.',
      'Mag-download mula sa sigochat.com, hindi sa search ads.',
      'Opsyonal ang feed, walang follower ranking ang Sigo.',
      'I-verify na com.sigo.litxtech ang Android package.',
    ],
  ),
  make(
    'fil', 'brand-vs-sugo', 'pagkakaiba-ng-sigo-at-sugo',
    'Sigo vs Sugo: pagkakaiba ng dalawang magkatunog na app',
    'Nalilito ka ba sa Sigo at Sugo? Alamin ang pagkakaiba sa layunin, publisher, features at opisyal na listing, at bakit sabay silang lumalabas sa search.',
    'Sigo vs Sugo: pagkakaiba ng dalawang magkatunog na app.',
    'Halos pareho ang tunog ng Sigo at Sugo kaya madalas silang isipin na iisang produkto. Hindi pala. Narito ang direktang paghahambing batay sa sariling paglalarawan ng bawat app at kung paano tiyakin ang tamang download.',
    [
      ['Magkaibang app at publisher', 'Ang Sigo ay private chat at opsyonal na video-call app ng LitxTech sa sigochat.com. Ang SUGO ay hiwalay na voice-chat at party app ng ibang developer. Wala silang iisang publisher, account system o kumpanya.'],
      ['Pribadong 1v1 chat kumpara sa voice rooms', 'Nakatuon ang Sigo sa malapit na adult profile, pribadong isa-sa-isang mensahe at tawag na nagsisimula sa loob ng chat. Ang listing ng SUGO ay nakatuon sa voice chat at party rooms na may group features. Para sa group rooms, tingnan ang SUGO; para sa private chat, piliin ang Sigo.'],
      ['Bakit naghahalo sa search results', 'Isang letra lang ang pagkakaiba kaya parehong lumilitaw sa search at app stores. Ang pagtingin sa developer, package ID at opisyal na website ay malinaw agad ang sagot. Huwag mag-download ng kopya mula sa hindi opisyal na mirror.'],
    ],
    [
      'Ihambing ang publisher: LitxTech para sa Sigo.',
      'Ihambing ang Android package: com.sigo.litxtech para sa Sigo.',
      'Magpasya kung private 1v1 chat o group voice rooms ang hanap mo.',
      'Gamitin ang sigochat.com para sa opisyal na link ng Sigo.',
    ],
  ),
  make(
    'fil', 'brand-sugo-alt', 'sugo-alternatibo-pribadong-chat',
    'Naghahanap ng Sugo alternative? Bakit pribadong chat ang pili ng Sigo',
    'Kung hindi para sa iyo ang group voice rooms, ang Sigo ay Sugo alternative na nakasentro sa pribadong 1v1 chat, malapit na adult profile, opsyonal na tawag at built-in translation.',
    'Naghahanap ng Sugo alternative? Bakit pribadong chat ang pili ng Sigo.',
    'Ang mga naghahanap ng Sugo alternative ay kadalasang gusto ng mas kalmadong karanasan kaysa sa abalang group voice rooms. Hiwalay na app ang Sigo at iba ang ginagawa nitong balanse: mas kaunting shared stage, mas maraming usapang isa-sa-isa at malinaw na kontrol sa kung sino ang makakapag-message sa iyo.',
    [
      ['Isang usapan sa halip na siksikang room', 'Pinapalitan ng Sigo ang party rooms ng isang pribadong chat. Magbubukas ka ng profile, babasahin ang bio at magpapadala ng mensahe. Ang litrato, voice note at translation ay nananatili sa inyong dalawa, hindi sa isang shared room.'],
      ['Tawag na may consent', 'Nagsisimula ang voice at video call sa loob ng kasalukuyang chat, hindi sa public profile o room invite. Puwedeng tumanggi, ibaba o manatili sa text ang sinuman, at ang block o report ay ilang tap lang.'],
      ['Pribado at tinatayang distansya bilang default', 'Gumagamit ang nearby discovery ng tinatayang distansya, hindi eksaktong address, at opsyonal ang feed, walang follower count. Libre ang download sa iOS at Android, at bumubukas ang parehong account sa web app.'],
    ],
    [
      'Piliin ang Sigo kung pribadong 1v1 mensahe ang prayoridad mo.',
      'Piliin ang SUGO kung kailangan mo talaga ng group voice rooms.',
      'Hindi konektado ang Sigo sa SUGO sa anumang paraan.',
      'Gamitin ang opisyal na link sa sigochat.com para mag-download ng Sigo.',
    ],
  ),
  make(
    'fil', 'brand-download', 'ligtas-na-download-ng-sigo',
    'Paano mag-download ng Sigo nang ligtas sa iPhone, Android at web',
    'Ligtas na checklist sa pag-download ng Sigo: opisyal na App Store at Google Play identifier, web app access, ano ang i-verify bago mag-install at paano makilala ang pekeng app.',
    'Paano mag-download ng Sigo nang ligtas sa iPhone, Android at web.',
    'Dahil maraming app na magkatunog ang pangalan, ang pinakaligtas na pag-install ng Sigo ay magsimula sa opisyal na source at hindi sa search result o random na mirror. Wala pang isang minuto ang checklist na ito at napipigilan ang karamihan ng pagkakamali.',
    [
      ['Magsimula sa sigochat.com', 'Direktang naka-link ang opisyal na site sa App Store at Google Play. Sa iPhone ang app ay "Sigo Video Call" ng LitxTech, at sa Android ang package ID ay com.sigo.litxtech. Kung iba ang developer o package na nakita, huminto at bumalik sa sigochat.com.'],
      ['Tingnan bago mag-install', 'Basahin ang publisher, icon at screenshots bago pindutin ang install. Ang Sigo ay 18+ social discovery app na may pribadong mensahe, translation at opsyonal na tawag — hindi group voice-room party app. Kapag hindi tugma, ibang produkto ang nahanap mo.'],
      ['Gamitin ang web app nang walang install', 'Puwede kang mag-sign in sa parehong account sa sigochat.com/app gamit ang telepono o computer. Nag-sync ang usapan sa mobile at web kaya puwede mong ipagpatuloy ang chat sa mas malaking screen nang walang bagong download.'],
    ],
    [
      'Mag-download lang mula sa mga link sa sigochat.com.',
      'I-verify na LitxTech ang publisher sa iOS.',
      'I-verify na com.sigo.litxtech ang package sa Android.',
      'Huwag magtiwala sa hindi opisyal na APK mirror o katunog na pangalan.',
    ],
  ),

  // ---------------------------------------------------------------- Portuguese
  make(
    'pt', 'brand-guide', 'o-que-e-o-sigo-chat',
    'O que é o Sigo Chat? Guia do app de chat privado 18+',
    'Guia claro do Sigo Chat: o que o app faz, como funciona a descoberta por perto, o que é grátis, quando as chamadas são opcionais e como verificar o download oficial.',
    'O que é o Sigo Chat? Guia do app de chat privado 18+.',
    'Sigo Chat é o nome que muita gente usa para buscar o Sigo, um app de descoberta social para adultos baseado em conversas privadas um a um. Este guia explica o que ele faz, o que deixa de fora de propósito e como diferenciar o app oficial de nomes parecidos.',
    [
      ['Para que o Sigo foi criado', 'O Sigo é para maiores de 18 anos que querem conhecer pessoas por perto com feed opcional e sem disputa por seguidores. Você explora perfis por distância aproximada, abre um que interessa e começa um chat privado. Mensagens, fotos, vídeos e notas de voz ficam dentro daquela conversa.'],
      ['Recursos que definem a experiência', 'A tradução integrada ajuda quando os idiomas são diferentes, e chamadas de voz ou vídeo só começam de dentro de um chat já aberto. A mesma conta funciona no iOS, Android e web, enquanto a localização aparece como distância aproximada, não como endereço exato.'],
      ['Como confirmar que é o app oficial', 'Baixe apenas pelos links de sigochat.com. No iOS a ficha é "Sigo Video Call" da LitxTech; no Android o pacote é com.sigo.litxtech. Nomes parecidos como SUGO pertencem a apps separados de outros desenvolvedores.'],
    ],
    [
      'Confira LitxTech como publicador na página da loja.',
      'Baixe pelo sigochat.com e não por anúncios de busca.',
      'Lembre que o Sigo não tem feed público nem ranking de seguidores.',
      'Verifique que o pacote Android é com.sigo.litxtech.',
    ],
  ),
  make(
    'pt', 'brand-vs-sugo', 'diferenca-entre-sigo-e-sugo',
    'Sigo ou Sugo? A diferença entre dois apps de nome parecido',
    'Confundindo Sigo com Sugo? Veja como os apps differem em propósito, publicador, recursos e fichas oficiais, e por que os nomes aparecem juntos nas buscas.',
    'Sigo ou Sugo? A diferença entre dois apps de nome parecido.',
    'Sigo e Sugo soam quase iguais, por isso muita gente acha que são o mesmo produto. Não são. Aqui vai uma comparação direta baseada no que cada app diz sobre si e em como garantir que você baixou o certo.',
    [
      ['Dois apps e dois publicadores', 'O Sigo é um app de chat privado e chamadas de vídeo opcionais da LitxTech em sigochat.com. O SUGO é um app separado de chat de voz e festas de outro desenvolvedor. Não compartilham publicador, sistema de contas nem empresa.'],
      ['Chat privado 1 a 1 versus salas de voz', 'O Sigo foca em perfis adultos próximos, mensagens privadas um a um e chamadas iniciadas dentro do chat. A ficha do SUGO destaca chat de voz e salas de festa com recursos em grupo. Se quer salas em grupo, veja o SUGO; se quer conversas privadas, escolha o Sigo.'],
      ['Por que as buscas misturam os nomes', 'Os nomes diferem por uma letra, então buscadores e lojas podem mostrar os dois. Conferir o desenvolvedor, o pacote e o site oficial resolve a dúvida rapidamente. Nunca instale uma cópia de espelho não oficial.'],
    ],
    [
      'Compare o publicador: LitxTech para o Sigo.',
      'Compare o pacote Android: com.sigo.litxtech para o Sigo.',
      'Decida entre chat privado 1 a 1 ou salas de voz em grupo.',
      'Use o sigochat.com para links oficiais do Sigo.',
    ],
  ),
  make(
    'pt', 'brand-sugo-alt', 'alternativa-ao-sugo-chat-privado',
    'Alternativa ao Sugo? Por que o Sigo escolhe o chat privado',
    'Se salas de voz em grupo não são o seu estilo, o Sigo é uma alternativa ao Sugo feita para chat privado 1 a 1, perfis adultos próximos, chamadas opcionais e tradução integrada.',
    'Alternativa ao Sugo? Por que o Sigo escolhe o chat privado.',
    'Quem procura uma alternativa ao Sugo geralmente quer algo mais calmo do que salas de voz cheias. O Sigo é um app separado que faz uma troca diferente: menos palcos compartilhados, mais conversa individual e controle claro sobre quem pode falar com você.',
    [
      ['Uma conversa em vez de uma sala cheia', 'O Sigo troca as salas de festa por um único chat privado. Você abre um perfil, lê a bio e envia uma mensagem. Fotos, notas de voz e traduções ficam entre vocês dois, não em uma sala compartilhada.'],
      ['Chamadas com consentimento', 'Chamadas de voz e vídeo começam de dentro de um chat existente, nunca de um perfil público ou convite de sala. Qualquer pessoa pode recusar, encerrar ou continuar no texto, e bloquear ou denunciar leva poucos toques.'],
      ['Privacidade e distância como padrão', 'A descoberta próxima usa distância aproximada, não endereço exato, e o feed é opcional e não há contador de seguidores. O download é grátis no iOS e Android, e a mesma conta abre no app web.'],
    ],
    [
      'Escolha o Sigo se mensagens privadas 1 a 1 são prioridade.',
      'Escolha o SUGO se precisa especificamente de salas de voz em grupo.',
      'O Sigo não tem nenhum vínculo com o SUGO.',
      'Use os links oficiais do sigochat.com para baixar o Sigo.',
    ],
  ),
  make(
    'pt', 'brand-download', 'baixar-sigo-com-seguranca',
    'Como baixar o Sigo com segurança no iPhone, Android e web',
    'Checklist seguro para baixar o Sigo: identificadores oficiais da App Store e Google Play, acesso ao app web, o que verificar antes de instalar e como detectar apps parecidos.',
    'Como baixar o Sigo com segurança no iPhone, Android e web.',
    'Como existem vários apps com nomes parecidos, a forma mais segura de instalar o Sigo é começar pela fonte oficial, não por um resultado de busca ou espelho aleatório. Esta lista leva menos de um minuto e evita a maioria dos erros com imitações.',
    [
      ['Comece por sigochat.com', 'O site oficial leva direto às fichas da App Store e do Google Play. No iPhone o app é "Sigo Video Call" da LitxTech; no Android o pacote é com.sigo.litxtech. Se aparecer outro desenvolvedor ou pacote, pare e volte a sigochat.com.'],
      ['Confira antes de instalar', 'Leia o publicador, o ícone e as capturas antes de tocar em instalar. O Sigo é um app de descoberta social 18+ com mensagens privadas, tradução e chamadas opcionais — não um app de salas de voz em grupo. Se não bater, você achou outro produto.'],
      ['Use o app web sem instalar', 'Você pode entrar com a mesma conta em sigochat.com/app pelo celular ou computador. As conversas ficam sincronizadas entre mobile e web, então dá para continuar um chat numa tela maior sem outro download.'],
    ],
    [
      'Baixe apenas pelos links do sigochat.com.',
      'Verifique LitxTech como publicadora no iOS.',
      'Verifique com.sigo.litxtech como pacote no Android.',
      'Não confie em espelhos de APK não oficiais ou nomes parecidos.',
    ],
  ),

  // ---------------------------------------------------------------- Hindi
  make(
    'hi', 'brand-guide', 'sigo-chat-kya-hai',
    'Sigo Chat क्या है? 18+ प्राइवेट चैट ऐप की पूरी जानकारी',
    'Sigo Chat की साफ़ गाइड: ऐप क्या करता है, नियरबाय डिस्कवरी कैसे काम करती है, क्या मुफ़्त है, कॉल कब वैकल्पिक हैं और आधिकारिक डाउनलोड को कैसे जाँचें।',
    'Sigo Chat क्या है? 18+ प्राइवेट चैट ऐप की पूरी जानकारी।',
    'Sigo Chat उस ऐप को कहने का आम तरीका है जिसे लोग Sigo नाम से भी जानते हैं — वयस्कों के लिए प्राइवेट एक-से-एक बातचीत पर बना सोशल डिस्कवरी ऐप। यह गाइड बताती है कि यह क्या करता है, क्या जानबूझकर नहीं करता और असली ऐप को मिलते-जुलते नामों से कैसे अलग करें।',
    [
      ['Sigo किसके लिए बना है', 'Sigo 18 वर्ष या अधिक के वयस्कों के लिए है जो वैकल्पिक पब्लिक फीड और फॉलोअर मुकाबले के आसपास के लोगों से मिलना चाहते हैं। आप अनुमानित दूरी से प्रोफाइल देखते हैं, पसंद आने वाली प्रोफाइल खोलते हैं और प्राइवेट चैट शुरू करते हैं। मैसेज, फोटो, वीडियो और वॉइस नोट उसी बातचीत में रहते हैं।'],
      ['अनुभव को आकार देने वाले फीचर', 'अलग भाषाओं में बिल्ट-इन ट्रांसलेशन मदद करता है, और वैकल्पिक वॉइस या वीडियो कॉल मौजूदा चैट के अंदर से ही शुरू होती हैं। वही अकाउंट iOS, Android और वेब ऐप पर चलता है, और लोकेशन सटीक पते की जगह अनुमानित दूरी के रूप में दिखती है।'],
      ['आधिकारिक ऐप की पुष्टि कैसे करें', 'केवल sigochat.com के लिंक से डाउनलोड करें। iOS पर लिस्टिंग "Sigo Video Call" (LitxTech) है और Android पर पैकेज com.sigo.litxtech है। SUGO जैसे मिलते-जुलते नाम दूसरे डेवलपर्स के अलग ऐप हैं।'],
    ],
    [
      'स्टोर लिस्टिंग में पब्लिशर के रूप में LitxTech देखें।',
      'सर्च विज्ञापन की जगह sigochat.com से डाउनलोड करें।',
      'याद रखें Sigo में पब्लिक फीड या फॉलोअर रैंकिंग नहीं है।',
      'जाँचें कि Android पैकेज com.sigo.litxtech है।',
    ],
  ),
  make(
    'hi', 'brand-vs-sugo', 'sigo-aur-sugo-mein-farak',
    'Sigo बनाम Sugo: मिलते-जुलते नाम वाले दो अलग ऐप का फ़र्क',
    'Sigo और Sugo में कन्फ्यूज़न है? दोनों ऐप के उद्देश्य, पब्लिशर, फीचर और आधिकारिक लिस्टिंग का फ़र्क जानें, और सर्च में दोनों नाम साथ क्यों दिखते हैं।',
    'Sigo बनाम Sugo: मिलते-जुलते नाम वाले दो अलग ऐप का फ़र्क।',
    'Sigo और Sugo लगभग एक जैसे सुनाई देते हैं, इसलिए लोग अक्सर इन्हें एक ही प्रोडक्ट मान लेते हैं। ऐसा नहीं है। नीचे दोनों ऐप के अपने विवरण पर आधारित सीधी तुलना है ताकि आप सही ऐप डाउनलोड कर सकें।',
    [
      ['अलग ऐप और अलग पब्लिशर', 'Sigo, LitxTech का sigochat.com पर प्राइवेट चैट और वैकल्पिक वीडियो-कॉल ऐप है। SUGO किसी दूसरे डेवलपर का अलग वॉइस-चैट और पार्टी ऐप है। दोनों का पब्लिशर, अकाउंट सिस्टम या कंपनी साझा नहीं है।'],
      ['प्राइवेट 1-1 चैट बनाम वॉइस रूम', 'Sigo आसपास की वयस्क प्रोफाइल, प्राइवेट एक-से-एक मैसेज और चैट के अंदर से शुरू होने वाली कॉल पर केंद्रित है। SUGO की लिस्टिंग वॉइस चैट और ग्रुप फीचर वाले पार्टी रूम पर केंद्रित है। ग्रुप रूम चाहिए तो SUGO देखें; प्राइवेट चैट चाहिए तो Sigo चुनें।'],
      ['सर्च रिज़ल्ट में नाम क्यों मिलते हैं', 'नामों में एक अक्षर का फ़र्क है, इसलिए सर्च इंजन और स्टोर दोनों दिखा सकते हैं। डेवलपर का नाम, पैकेज आईडी और आधिकारिक वेबसाइट देखने से भ्रम तुरंत दूर होता है। गैर-आधिकारिक मिरर से कभी कॉपी डाउनलोड न करें।'],
    ],
    [
      'पब्लिशर की तुलना करें: Sigo के लिए LitxTech।',
      'Android पैकेज की तुलना करें: Sigo के लिए com.sigo.litxtech।',
      'तय करें कि प्राइवेट 1-1 चैट चाहिए या ग्रुप वॉइस रूम।',
      'आधिकारिक Sigo लिंक के लिए केवल sigochat.com का उपयोग करें।',
    ],
  ),
  make(
    'hi', 'brand-sugo-alt', 'sugo-vikalp-private-chat',
    'Sugo का विकल्प ढूँढ रहे हैं? Sigo प्राइवेट चैट क्यों चुनता है',
    'अगर ग्रुप वॉइस रूम आपकी पसंद नहीं, तो Sigo प्राइवेट 1-1 चैट, आसपास की वयस्क प्रोफाइल, वैकल्पिक कॉल और बिल्ट-इन ट्रांसलेशन के लिए बना Sugo विकल्प है।',
    'Sugo का विकल्प ढूँढ रहे हैं? Sigo प्राइवेट चैट क्यों चुनता है।',
    'Sugo का विकल्प खोजने वाले अक्सर भीड़भाड़ वाले ग्रुप वॉइस रूम से ज़्यादा शांत अनुभव चाहते हैं। Sigo एक अलग ऐप है और यह अलग संतुलन बनाता है: कम साझा मंच, ज़्यादा एक-से-एक बातचीत और यह साफ़ नियंत्रण कि कौन आप से बात कर सकता है।',
    [
      ['भीड़भाड़ वाले रूम की जगह एक बातचीत', 'Sigo पार्टी रूम की जगह एक प्राइवेट चैट देता है। आप प्रोफाइल खोलते हैं, बायो पढ़ते हैं और मैसेज भेजते हैं। फोटो, वॉइस नोट और ट्रांसलेशन साझा रूम के बजाय सिर्फ आप दोनों के बीच रहते हैं।'],
      ['सहमति पर आधारित कॉल', 'वॉइस और वीडियो कॉल मौजूदा चैट के अंदर से शुरू होती हैं, किसी पब्लिक प्रोफाइल या रूम निमंत्रण से नहीं। कोई भी मना कर सकता है, कॉल खत्म कर सकता है या टेक्स्ट पर रह सकता है; ब्लॉक और रिपोर्ट कुछ टैप दूर हैं।'],
      ['डिफ़ॉल्ट प्राइवेसी और अनुमानित दूरी', 'नियरबाय डिस्कवरी सटीक पते की जगह अनुमानित दूरी दिखाती है, और पब्लिक फीड वैकल्पिक है, फॉलोअर काउंट नहीं है। iOS और Android पर डाउनलोड मुफ़्त है और वही अकाउंट वेब ऐप में खुलता है।'],
    ],
    [
      'प्राइवेट 1-1 मैसेज ज़रूरी हो तो Sigo चुनें।',
      'खास तौर पर ग्रुप वॉइस रूम चाहिए तो SUGO देखें।',
      'Sigo किसी भी तरह से SUGO से जुड़ा नहीं है।',
      'Sigo डाउनलोड के लिए sigochat.com के आधिकारिक लिंक ব্যবহার करें।',
    ],
  ),
  make(
    'hi', 'brand-download', 'sigo-safely-download-kaise-karein',
    'Sigo को सुरक्षित तरीके से iPhone, Android और वेब पर कैसे डाउनलोड करें',
    'Sigo की सुरक्षित डाउनलोड चेकलिस्ट: आधिकारिक App Store और Google Play पहचान, वेब ऐप एक्सेस, इंस्टॉल से पहले क्या जाँचें और नकली ऐप कैसे पहचानें।',
    'Sigo को सुरक्षित तरीके से iPhone, Android और वेब पर कैसे डाउनलोड करें।',
    'मिलते-जुलते नाम वाले कई ऐप होने के कारण Sigo इंस्टॉल करने का सबसे सुरक्षित तरीका आधिकारिक स्रोत से शुरू करना है, किसी सर्च रिज़ल्ट या रैंडम मिरर से नहीं। यह चेकलिस्ट एक मिनट से कम लेती है और नकली नामों की ज़्यादातर गलतियाँ रोक देती है।',
    [
      ['sigochat.com से शुरू करें', 'आधिकारिक साइट सीधे App Store और Google Play पेज से लिंक करती है। iPhone पर ऐप LitxTech का "Sigo Video Call" है और Android पर पैकेज आईडी com.sigo.litxtech है। अगर कोई अलग डेवलपर या पैकेज दिखे तो रुकें और sigochat.com पर वापस जाएँ।'],
      ['इंस्टॉल से पहले जाँचें', 'इंस्टॉल दबाने से पहले पब्लिशर, आइकन और स्क्रीनशॉट पढ़ें। Sigo प्राइवेट मैसेजिंग, ट्रांसलेशन और वैकल्पिक कॉल वाला 18+ सोशल डिस्कवरी ऐप है, ग्रुप वॉइस-रूम पार्टी ऐप नहीं। मेल न खाए तो आपको दूसरा प्रोडक्ट मिला है।'],
      ['बिना इंस्टॉल वेब ऐप इस्तेमाल करें', 'आप फोन या कंप्यूटर से sigochat.com/app पर वही अकाउंट बनाकर साइन इन कर सकते हैं। बातचीत मोबाइल और वेब में सिंक रहती है, इसलिए बिना नया डाउनलोड किए बड़ी स्क्रीन पर चैट जारी रख सकते हैं।'],
    ],
    [
      'केवल sigochat.com के लिंक से डाउनलोड करें।',
      'iOS पर LitxTech के पब्लिशर होने की पुष्टि करें।',
      'Android पर com.sigo.litxtech पैकेज की पुष्टि करें।',
      'गैर-आधिकारिक APK मिरर या मिलते-जुलते नामों पर भरोसा न करें।',
    ],
  ),
];
