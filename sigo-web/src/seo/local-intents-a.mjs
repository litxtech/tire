// Local intent pages (part A: en, tr, es, ar, fil, pt, fr, de, ru). Each
// config renders unique city and neighbourhood pages for night chat and video
// chat using real place names, local notes and nearby areas.

export const LOCAL_INTENT_A = {
  en: {
    topics: {
      night: {
        slug: 'night-chat',
        label: 'Night chat',
        title: '{place} Night Chat — Sigo 18+ Nearby Chat',
        shortTitle: '{place} night chat | Sigo',
        desc: 'Night chat in {place}: meet adults 18+ nearby on Sigo with private messages, in-chat translation and consent-only calls. Free to download.',
        shortDesc: 'Night chat in {place}, {country}: private 18+ messaging on Sigo with translation and optional calls. Free download.',
        h1: 'Night chat in {place}: private 18+ conversation after dark.',
        lead: '{note} In {place}, Sigo shows nearby adult profiles with approximate distance only, so you can start a private conversation first and decide together if and when a call makes sense.',
        sections: [
          { h: 'How night chat works in {place}', p: 'Open Sigo near {place}, browse profiles and send a friendly first message. There is no public feed or random camera roulette; conversations stay private and you can ignore, block or report at any time.' },
          { h: 'Translation and calls when you are ready', p: 'Written messages can be translated inside the chat while the original text stays visible. Spoken audio is not auto-translated. Voice or video calls start only from an existing chat and only when both adults agree; the camera is always optional.' },
          { h: 'Local context without exact location', p: 'Around {areas}, profiles are ordered by approximate distance, never by your exact address. {place} is your local starting point, not a public location broadcast; location permission can be changed in your phone and in the app.' },
        ],
        faqs: [
          { q: 'Is night chat in {place} free?', a: 'Yes. Downloading Sigo, browsing profiles and sending private messages is free; coins are optional for virtual gifts and extras, and any per-minute call rate is shown before connecting.' },
          { q: 'Does Sigo show my exact location in {place}?', a: 'No. Nearby discovery uses approximate distance only and never shares your address or exact position with other users.' },
          { q: 'Can I use night chat without a camera?', a: 'Yes. Text chat and voice calls work without switching your camera on, and the other person controls their own camera.' },
        ],
      },
      video: {
        slug: 'video-chat',
        label: 'Video chat',
        title: '{place} Video Chat — Sigo 18+ Calls Nearby',
        shortTitle: '{place} video chat | Sigo',
        desc: 'Video chat in {place}: talk with adults 18+ nearby on Sigo after a private chat, with consent-only video calls, in-chat translation and approximate distance.',
        shortDesc: 'Video chat in {place}, {country}: Sigo starts calls only from private chats when both adults agree. Free download.',
        h1: 'Video chat in {place}: start with a message, call only when both agree.',
        lead: '{note} In {place}, Sigo keeps video optional: read a profile, send a hello and move to a call only after a reply and mutual agreement.',
        sections: [
          { h: 'From a {place} hello to a video call', p: 'Nearby adult profiles appear with approximate distance near {areas}. You choose who to message first; no random camera room opens automatically.' },
          { h: 'Camera optional, consent required', p: 'Either side can decline a call, keep the camera off, switch to voice or end the conversation without explaining. Reports and blocks work from the profile, chat and call screens.' },
          { h: 'Translation before and during your chat', p: 'In-chat translation helps with written messages in different languages and keeps the original visible; speech is not auto-translated. {place} stays local context, and your exact location is never shown.' },
        ],
        faqs: [
          { q: 'How does video chat work near {place}?', a: 'Discover nearby adult profiles, send a private message and start a video or voice call from the chat only when both people agree. Sigo is for adults 18+.' },
          { q: 'Is a video call mandatory in {place}?', a: 'No. You can keep chatting by text or voice, ignore a call or keep your camera off at any time.' },
          { q: 'Is video chat in {place} free?', a: 'Downloading Sigo and messaging are free; coins for virtual gifts or extras are optional and any per-minute call rate is shown before connecting.' },
        ],
      },
    },
  },

  tr: {
    topics: {
      night: {
        slug: 'gece-sohbeti',
        label: 'Gece sohbeti',
        title: '{place} Gece Sohbeti — Sigo 18+ Yakınındaki Sohbet',
        shortTitle: '{place} gece sohbeti | Sigo',
        desc: '{place} gece sohbeti: yakınındaki 18+ yetişkinlerle Sigo’da özel mesaj, çeviri ve karşılıklı rızayla arama. Ücretsiz indir.',
        shortDesc: '{place}, {country} gece sohbeti: Sigo’da 18+ özel yazışma, mesaj çevirisi ve isteğe bağlı arama. Ücretsiz indir.',
        h1: '{place} gece sohbeti: geç saatte özel 18+ yazışma.',
        lead: '{note} {place} çevresinde Sigo yakınındaki yetişkin profillerini yalnızca yaklaşık mesafeyle gösterir; önce özel mesajla tanışır, aramanın zamanına birlikte karar verirsin.',
        sections: [
          { h: '{place} içinde gece sohbeti nasıl işler?', p: '{place} yakınında Sigo’yu aç, profilleri oku ve dostça bir ilk mesaj gönder. Herkese açık akış ya da rastgele kamera odası yoktur; konuşmalar özel kalır, istediğin an engelleyebilir veya bildirebilirsin.' },
          { h: 'Hazır olunca çeviri ve arama', p: 'Yazılı mesajlar sohbet içinde çevrilebilir ve orijinal metin görünür kalır. Konuşma sesi otomatik çevrilmez. Sesli veya görüntülü arama yalnızca mevcut sohbetin içinden ve iki yetişkin de onaylayınca başlar; kamera her zaman isteğe bağlıdır.' },
          { h: 'Tam konum olmadan yerel bağlam', p: '{areas} çevresindeki profiller yaklaşık mesafeye göre listelenir; tam adresin asla gösterilmez. {place} senin yerel başlangıç noktandır, herkese açık konum yayını değildir; konum iznini telefonundan ve uygulamadan değiştirebilirsin.' },
        ],
        faqs: [
          { q: '{place} gece sohbeti ücretsiz mi?', a: 'Evet. Sigo’yu indirmek, profil gezmek ve özel mesaj göndermek ücretsizdir; sikkeler sanal hediyeler ve ekstralar için isteğe bağlıdır, dakika başına arama ücreti varsa bağlanmadan önce gösterilir.' },
          { q: '{place} içinde tam konumum görünür mü?', a: 'Hayır. Keşfet yalnızca yaklaşık mesafe kullanır ve adresin veya kesin konumun diğer kullanıcılarla paylaşılmaz.' },
          { q: 'Gece sohbetini kamera açmadan kullanabilir miyim?', a: 'Evet. Yazışma ve sesli arama kamera açmadan da çalışır; karşındaki kişi kendi kamerasını kendisi yönetir.' },
        ],
      },
      video: {
        slug: 'goruntulu-sohbet',
        label: 'Görüntülü sohbet',
        title: '{place} Görüntülü Sohbet — Sigo 18+ Yakındaki Aramalar',
        shortTitle: '{place} görüntülü sohbet | Sigo',
        desc: '{place} görüntülü sohbet: Sigo’da yakınındaki 18+ yetişkinlerle önce özel yazışma, sonra karşılıklı rızayla görüntülü veya sesli arama. Önce yaz, istersen ara.',
        shortDesc: '{place}, {country} görüntülü sohbet: Sigo’da 18+ kişilerle özel yazışma ve isteğe bağlı görüntülü arama. Ücretsiz indir.',
        h1: '{place} görüntülü sohbet: önce mesaj yaz, aramayı birlikte seç.',
        lead: '{note} {place} çevresinde Sigo görüntülüyü isteğe bırakır: profili oku, bir merhaba gönder ve aramaya ancak cevap gelip iki taraf da isterse geç.',
        sections: [
          { h: '{place} merhabasından görüntülü aramaya', p: '{areas} yakınındaki yetişkin profilleri yaklaşık mesafeyle listelenir. Önce kime yazacağını sen seçersin; kendiliğinden açılan rastgele bir kamera odası yoktur.' },
          { h: 'Kamera isteğe bağlı, rıza şart', p: 'İki taraftan biri aramayı reddedebilir, kamerayı kapalı tutabilir, sesliye geçebilir ya da açıklama olmadan konuşmayı bitirebilir. Engelleme ve bildirme profil, sohbet ve arama ekranlarından çalışır.' },
          { h: 'Sohbet öncesi ve sırasında çeviri', p: 'Sohbet içi çeviri, farklı dillerdeki yazılı mesajları anlamaya yardım eder ve orijinal metni görünür tutar; konuşma sesi otomatik çevrilmez. {place} yalnızca yerel bağlamdır, kesin konumun hiçbir zaman gösterilmez.' },
        ],
        faqs: [
          { q: '{place} yakınında görüntülü sohbet nasıl çalışır?', a: 'Yakınındaki 18+ profilleri keşfet, özel mesaj gönder ve görüntülü ya da sesli aramayı yalnızca iki taraf da isterse sohbetin içinden başlat. Sigo 18+ yetişkinlere yöneliktir.' },
          { q: '{place} içinde görüntülü arama zorunlu mu?', a: 'Hayır. Yazılı veya sesli yazışmaya devam edebilir, aramayı yok sayabilir ya da kameranı her zaman kapalı tutabilirsin.' },
          { q: '{place} görüntülü sohbeti ücretsiz mi?', a: 'Sigo’yu indirmek ve mesaj yazmak ücretsizdir; sanal hediye ya da ekstra için sikkeler isteğe bağlıdır ve dakika başına arama ücreti varsa bağlanmadan önce gösterilir.' },
        ],
      },
    },
  },

  es: {
    topics: {
      night: {
        slug: 'chat-nocturno',
        label: 'Chat nocturno',
        title: '{place} Chat Nocturno — Sigo chat 18+ cerca',
        shortTitle: '{place} chat nocturno | Sigo',
        desc: 'Chat nocturno en {place}: conoce a adultos 18+ cerca en Sigo con mensajes privados, traducción en el chat y llamadas solo con acuerdo. Descarga gratis.',
        shortDesc: 'Chat nocturno en {place}, {country}: mensajes privados 18+ en Sigo con traducción y llamadas opcionales. Descarga gratis.',
        h1: 'Chat nocturno en {place}: conversación privada 18+ después de anochecer.',
        lead: '{note} En {place}, Sigo muestra perfiles adultos cercanos solo con distancia aproximada, para que primero hables en privado y decidan juntos cuándo una llamada tiene sentido.',
        sections: [
          { h: 'Cómo funciona el chat nocturno en {place}', p: 'Abre Sigo cerca de {place}, lee perfiles y envía un primer mensaje amable. No hay feed público ni ruleta aleatoria de cámaras; las conversaciones son privadas y puedes bloquear o denunciar en cualquier momento.' },
          { h: 'Traducción y llamadas cuando quieras', p: 'Los mensajes escritos se pueden traducir dentro del chat y el texto original sigue visible. El audio hablado no se traduce automáticamente. Las llamadas de voz o vídeo empiezan solo desde un chat existente y cuando ambos adultos están de acuerdo; la cámara siempre es opcional.' },
          { h: 'Contexto local sin ubicación exacta', p: 'Por {areas}, los perfiles se ordenan por distancia aproximada, nunca por tu dirección exacta. {place} es tu punto de partida local, no un anuncio público de ubicación; puedes cambiar el permiso de ubicación en el teléfono y en la app.' },
        ],
        faqs: [
          { q: '¿El chat nocturno en {place} es gratis?', a: 'Sí. Descargar Sigo, ver perfiles y enviar mensajes privados es gratis; las monedas para regalos virtuales y extras son opcionales y cualquier tarifa por minuto se muestra antes de conectar.' },
          { q: '¿Sigo muestra mi ubicación exacta en {place}?', a: 'No. El descubrimiento cercano usa solo distancia aproximada y nunca comparte tu dirección ni tu posición exacta con otros usuarios.' },
          { q: '¿Puedo usar el chat nocturno sin cámara?', a: 'Sí. El chat de texto y las llamadas de voz funcionan sin encender la cámara, y la otra persona controla su propia cámara.' },
        ],
      },
      video: {
        slug: 'videollamada',
        label: 'Videollamada',
        title: '{place} Videollamada — Sigo chat y llamada 18+',
        shortTitle: '{place} videollamada | Sigo',
        desc: 'Videollamada en {place}: habla con adultos 18+ cerca en Sigo después de un chat privado, con llamadas solo por acuerdo, traducción y distancia aproximada.',
        shortDesc: 'Videollamada en {place}, {country}: Sigo inicia llamadas solo desde chats privados y con acuerdo mutuo. Descarga gratis.',
        h1: 'Videollamada en {place}: empieza con un mensaje y llama solo cuando ambos quieran.',
        lead: '{note} En {place}, Sigo deja el vídeo como opción: lee un perfil, manda un saludo y pasa a la llamada solo si hay respuesta y los dos están de acuerdo.',
        sections: [
          { h: 'De un saludo en {place} a la videollamada', p: 'Los perfiles adultos cercanos aparecen con distancia aproximada cerca de {areas}. Tú eliges a quién escribir primero; no se abre ninguna sala de cámara aleatoria.' },
          { h: 'Cámara opcional, acuerdo obligatorio', p: 'Cualquiera de los dos puede rechazar una llamada, mantener la cámara apagada, pasar a voz o terminar la conversación sin explicar nada. Bloqueos y denuncias funcionan desde el perfil, el chat y la llamada.' },
          { h: 'Traducción antes y durante el chat', p: 'La traducción en el chat ayuda con mensajes escritos en distintos idiomas y mantiene visible el original; el habla no se traduce automáticamente. {place} es solo contexto local y tu ubicación exacta nunca se muestra.' },
        ],
        faqs: [
          { q: '¿Cómo funciona la videollamada cerca de {place}?', a: 'Descubre perfiles adultos cercanos, envía un mensaje privado e inicia una llamada de vídeo o voz desde el chat solo cuando ambos estén de acuerdo. Sigo es para adultos 18+.' },
          { q: '¿Es obligatoria la videollamada en {place}?', a: 'No. Puedes seguir chateando por texto o voz, ignorar una llamada o mantener la cámara apagada en cualquier momento.' },
          { q: '¿La videollamada en {place} es gratis?', a: 'Descargar Sigo y enviar mensajes es gratis; las monedas para regalos virtuales o extras son opcionales y cualquier tarifa por minuto se muestra antes de conectar.' },
        ],
      },
    },
  },

  ar: {
    topics: {
      night: {
        slug: 'dardasha-layliya',
        label: 'دردشة ليلية',
        title: '{place} دردشة ليلية — Sigo دردشة 18+ قريبة',
        shortTitle: '{place} دردشة ليلية | Sigo',
        desc: 'دردشة ليلية في {place}: تعرّف على بالغين 18+ قريبين على Sigo برسائل خاصة وترجمة داخل الدردشة ومكالمات بموافقة الطرفين. تنزيل مجاني.',
        shortDesc: 'دردشة ليلية في {place}، {country}: رسائل خاصة 18+ على Sigo مع ترجمة ومكالمات اختيارية. تنزيل مجاني.',
        h1: 'دردشة ليلية في {place}: محادثة خاصة 18+ بعد منتصف الليل.',
        lead: '{note} في {place} يعرض Sigo ملفات البالغين القريبة بمسافة تقريبية فقط، لتتحدث أولًا بشكل خاص وتقررا معًا متى تكون المكالمة مناسبة.',
        sections: [
          { h: 'كيف تعمل الدردشة الليلية في {place}', p: 'افتح Sigo قرب {place} واقرأ الملفات وأرسل أول رسالة بلطف. لا يوجد موجز عام ولا غرفة كاميرا عشوائية؛ المحادثات تبقى خاصة ويمكنك الحظر أو الإبلاغ في أي وقت.' },
          { h: 'الترجمة والمكالمات عندما تكون جاهزًا', p: 'يمكن ترجمة الرسائل المكتوبة داخل الدردشة مع بقاء النص الأصلي ظاهرًا. الصوت المنطوق لا يُترجم تلقائيًا. تبدأ المكالمات الصوتية والفيديو من دردشة موجودة فقط وبموافقة الطرفين، والكاميرا دائمًا اختيارية.' },
          { h: 'سياق محلي دون موقع دقيق', p: 'قرب {areas} تظهر الملفات حسب المسافة التقريبية وليس عنوانك الدقيق أبدًا. {place} نقطة انطلاق محلية وليست بثًا علنيًا للموقع؛ يمكنك تغيير إذن الموقع من هاتفك ومن التطبيق.' },
        ],
        faqs: [
          { q: 'هل الدردشة الليلية في {place} مجانية؟', a: 'نعم. تنزيل Sigo وتصفح الملفات وإرسال الرسائل الخاصة مجاني؛ العملات للهدايا الافتراضية والإضافات اختيارية وأي سعر بالدقيقة يظهر قبل الاتصال.' },
          { q: 'هل يعرض Sigo موقعي الدقيق في {place}؟', a: 'لا. يستخدم الاكتشاف القريب المسافة التقريبية فقط ولا يشارك عنوانك أو موقعك الدقيق مع المستخدمين الآخرين.' },
          { q: 'هل يمكنني استخدام الدردشة الليلية بدون كاميرا؟', a: 'نعم. الدردشة النصية والمكالمات الصوتية تعمل دون تشغيل الكاميرا، والطرف الآخر يتحكم بكاميرته الخاصة.' },
        ],
      },
      video: {
        slug: 'mukalama-fidyu',
        label: 'مكالمة فيديو',
        title: '{place} مكالمة فيديو — Sigo دردشة ومكالمة 18+',
        shortTitle: '{place} مكالمة فيديو | Sigo',
        desc: 'مكالمة فيديو في {place}: تحدث مع بالغين 18+ قريبين على Sigo بعد دردشة خاصة، بمكالمات بموافقة الطرفين وترجمة ومسافة تقريبية.',
        shortDesc: 'مكالمة فيديو في {place}، {country}: يبدأ Sigo المكالمات من الدردشة الخاصة فقط وبموافقة متبادلة. تنزيل مجاني.',
        h1: 'مكالمة فيديو في {place}: ابدأ برسالة واتصل فقط عندما يتفق الطرفان.',
        lead: '{note} في {place} يبقي Sigo الفيديو اختياريًا: اقرأ الملف وأرسل تحية وانتقل إلى المكالمة فقط بعد الرد والاتفاق المتبادل.',
        sections: [
          { h: 'من تحية في {place} إلى مكالمة فيديو', p: 'تظهر ملفات البالغين القريبة بمسافة تقريبية قرب {areas}. أنت تختار من تراسل أولًا؛ ولا تُفتح غرفة كاميرا عشوائية تلقائيًا.' },
          { h: 'الكاميرا اختيارية والموافقة مطلوبة', p: 'يمكن لأي طرف رفض المكالمة أو إبقاء الكاميرا مغلقة أو التحويل إلى الصوت أو إنهاء المحادثة دون توضيح. الحظر والإبلاغ يعملان من الملف والدردشة وشاشة المكالمة.' },
          { h: 'الترجمة قبل الدردشة وأثناءها', p: 'تساعد الترجمة داخل الدردشة على فهم الرسائل المكتوبة بلغات مختلفة مع إبقاء النص الأصلي ظاهرًا؛ الكلام المنطوق لا يُترجم تلقائيًا. {place} سياق محلي فقط وموقعك الدقيق لا يظهر أبدًا.' },
        ],
        faqs: [
          { q: 'كيف تعمل مكالمة الفيديو قرب {place}؟', a: 'اكتشف ملفات البالغين القريبة وأرسل رسالة خاصة وابدأ مكالمة فيديو أو صوت من الدردشة فقط عندما يوافق الطرفان. Sigo للبالغين 18+.' },
          { q: 'هل مكالمة الفيديو إلزامية في {place}؟', a: 'لا. يمكنك متابعة الدردشة نصيًا أو صوتيًا أو تجاهل المكالمة أو إبقاء الكاميرا مغلقة في أي وقت.' },
          { q: 'هل مكالمة الفيديو في {place} مجانية؟', a: 'تنزيل Sigo وإرسال الرسائل مجاني؛ العملات للهدايا الافتراضية أو الإضافات اختيارية وأي سعر بالدقيقة يظهر قبل الاتصال.' },
        ],
      },
    },
  },

  fil: {
    topics: {
      night: {
        slug: 'night-chat',
        label: 'Night chat',
        title: '{place} Night Chat — Sigo 18+ Na Chat Malapit',
        shortTitle: '{place} night chat | Sigo',
        desc: 'Night chat sa {place}: makipag-usap sa mga adultong 18+ na malapit sa Sigo gamit ang pribadong mensahe, translation sa chat at call na may pagsang-ayon. Libreng download.',
        shortDesc: 'Night chat sa {place}, {country}: pribadong 18+ na mensahe sa Sigo na may translation at opsyonal na call. Libreng download.',
        h1: 'Night chat sa {place}: pribadong usapan ng 18+ kapag gabi na.',
        lead: '{note} Sa {place}, ipinapakita ng Sigo ang mga adultong profile na malapit gamit lamang ang tinatayang distansya, para makapag-usap muna nang pribado at magkasama kayong magpasyang mag-call.',
        sections: [
          { h: 'Paano gumagana ang night chat sa {place}', p: 'Buksan ang Sigo malapit sa {place}, basahin ang mga profile at magpadala ng magiliw na unang mensahe. Walang pampublikong feed o random na camera room; pribado ang usapan at puwede kang mag-block o mag-report anumang oras.' },
          { h: 'Translation at call kapag handa ka na', p: 'Puwedeng i-translate ang mga nakasulat na mensahe sa loob ng chat habang nakikita pa rin ang orihinal. Hindi awtomatikong isinasalin ang boses na sinasalita. Nagsisimula ang voice o video call mula sa umiiral na chat lamang kapag parehong pumayag ang nasa hustong gulang; opsyonal lagi ang camera.' },
          { h: 'Lokal na konteksto nang walang eksaktong lokasyon', p: 'Malapit sa {areas}, ang mga profile ay nakabatay sa tinatayang distansya at hindi sa eksaktong address. Panimulang lokal na lugar lang ang {place}, hindi pampublikong lokasyon; puwedeng baguhin ang pahintulot sa lokasyon sa telepono at app.' },
        ],
        faqs: [
          { q: 'Libre ba ang night chat sa {place}?', a: 'Oo. Libre ang pag-download ng Sigo, pagtingin sa profile at pagpapadala ng pribadong mensahe; opsyonal ang coins para sa virtual gift at extras, at ipinapakita bago kumonekta ang bayad kada minuto kung mayroon.' },
          { q: 'Ipinapakita ba ng Sigo ang eksaktong lokasyon ko sa {place}?', a: 'Hindi. Gumagamit lang ng tinatayang distansya ang nearby discovery at hindi kailanman ibinabahagi ang address o eksaktong posisyon sa ibang user.' },
          { q: 'Puwede bang gamitin ang night chat nang walang camera?', a: 'Oo. Gumagana ang text chat at voice call nang hindi binubuksan ang camera, at ang kabila ang humahawak sa sarili niyang camera.' },
        ],
      },
      video: {
        slug: 'video-chat',
        label: 'Video chat',
        title: '{place} Video Chat — Sigo 18+ Call Malapit',
        shortTitle: '{place} video chat | Sigo',
        desc: 'Video chat sa {place}: makipag-usap sa mga adultong 18+ na malapit sa Sigo pagkatapos ng pribadong chat, may consent-only na video call, translation at tinatayang distansya.',
        shortDesc: 'Video chat sa {place}, {country}: video call sa Sigo mula sa pribadong chat kapag parehong pumayag ang adults. Libreng download.',
        h1: 'Video chat sa {place}: magsimula sa mensahe, mag-call kapag pareho nang sang-ayon.',
        lead: '{note} Sa {place}, opsyonal ang video sa Sigo: basahin ang profile, magpadala ng hi at pumunta sa call kapag may sagot at pareho kayong pumayag.',
        sections: [
          { h: 'Mula sa hi sa {place} hanggang video call', p: 'Lumalabas ang mga adultong profile na malapit na may tinatayang distansya sa {areas}. Ikaw ang pumipili kung sino ang unang memessage; walang random na camera room na bumubukas nang kusa.' },
          { h: 'Opsyonal ang camera, kailangan ang pagsang-ayon', p: 'Puwedeng tumanggi sa call ang alinmang panig, hayaang nakapatay ang camera, lumipat sa voice o tapusin ang usapan nang walang paliwanag. Gumagana ang block at report mula sa profile, chat at call screen.' },
          { h: 'Translation bago at habang nagcha-chat', p: 'Nakakatulong ang translation sa chat sa mga nakasulat na mensahe sa ibang wika at nananatiling nakikita ang orihinal; hindi awtomatikong isinasalin ang sinasalitang boses. Kontekstong lokal lang ang {place} at hindi ipinapakita ang eksaktong lokasyon mo.' },
        ],
        faqs: [
          { q: 'Paano gumagana ang video chat malapit sa {place}?', a: 'Tuklasin ang malapit na adult profile, magpadala ng pribadong mensahe at simulan ang video o voice call mula sa chat kapag parehong pumayag. Para sa adults 18+ ang Sigo.' },
          { q: 'Obligado ba ang video call sa {place}?', a: 'Hindi. Puwede kang magpatuloy sa text o voice, huwag pansinin ang call o hayaang nakapatay ang camera anumang oras.' },
          { q: 'Libre ba ang video chat sa {place}?', a: 'Libre ang pag-download ng Sigo at pagmemensahe; opsyonal ang coins para sa virtual gift o extras at ipinapakita bago kumonekta ang bayad kada minuto kung mayroon.' },
        ],
      },
    },
  },

  pt: {
    topics: {
      night: {
        slug: 'chat-noturno',
        label: 'Chat noturno',
        title: '{place} Chat Noturno — Sigo chat 18+ por perto',
        shortTitle: '{place} chat noturno | Sigo',
        desc: 'Chat noturno em {place}: conheça adultos 18+ por perto no Sigo com mensagens privadas, tradução no chat e chamadas só com acordo. Baixe grátis.',
        shortDesc: 'Chat noturno em {place}, {country}: mensagens privadas 18+ no Sigo com tradução e chamadas opcionais. Baixe grátis.',
        h1: 'Chat noturno em {place}: conversa privada 18+ após a meia-noite.',
        lead: '{note} Em {place}, o Sigo mostra perfis adultos próximos apenas com distância aproximada, para você conversar em privado primeiro e decidir juntos quando uma chamada faz sentido.',
        sections: [
          { h: 'Como funciona o chat noturno em {place}', p: 'Abra o Sigo perto de {place}, leia perfis e envie uma primeira mensagem amigável. Não há feed público nem roleta aleatória de câmeras; as conversas ficam privadas e você pode bloquear ou denunciar quando quiser.' },
          { h: 'Tradução e chamadas quando estiver pronto', p: 'Mensagens escritas podem ser traduzidas dentro do chat e o texto original continua visível. Áudio falado não é traduzido automaticamente. Chamadas de voz ou vídeo começam só a partir de um chat existente e quando os dois adultos concordam; a câmera é sempre opcional.' },
          { h: 'Contexto local sem localização exata', p: 'Perto de {areas}, os perfis aparecem por distância aproximada, nunca pelo seu endereço exato. {place} é seu ponto de partida local, não uma transmissão pública de localização; o permissão de localização pode ser alterado no celular e no app.' },
        ],
        faqs: [
          { q: 'O chat noturno em {place} é grátis?', a: 'Sim. Baixar o Sigo, ver perfis e enviar mensagens privadas é grátis; moedas para presentes virtuais e extras são opcionais e qualquer tarifa por minuto aparece antes de conectar.' },
          { q: 'O Sigo mostra minha localização exata em {place}?', a: 'Não. A descoberta por perto usa apenas distância aproximada e nunca compartilha seu endereço ou posição exata com outros usuários.' },
          { q: 'Posso usar o chat noturno sem câmera?', a: 'Sim. O chat de texto e as chamadas de voz funcionam sem ligar a câmera, e a outra pessoa controla a própria câmera.' },
        ],
      },
      video: {
        slug: 'videochamada',
        label: 'Videochamada',
        title: '{place} Videochamada — Sigo chat e chamada 18+',
        shortTitle: '{place} videochamada | Sigo',
        desc: 'Videochamada em {place}: fale com adultos 18+ por perto no Sigo depois de um chat privado, com chamadas só com acordo, tradução e distância aproximada.',
        shortDesc: 'Videochamada em {place}, {country}: o Sigo inicia chamadas só de chats privados e com acordo mútuo. Baixe grátis.',
        h1: 'Videochamada em {place}: comece com uma mensagem e ligue só quando os dois concordarem.',
        lead: '{note} Em {place}, o Sigo deixa o vídeo como opção: leia um perfil, mande um oi e passe para a chamada só quando houver resposta e acordo dos dois.',
        sections: [
          { h: 'De um oi em {place} para a videochamada', p: 'Perfis adultos próximos aparecem com distância aproximada perto de {areas}. Você escolhe para quem escrever primeiro; nenhuma sala de câmera aleatória abre sozinha.' },
          { h: 'Câmera opcional, acordo necessário', p: 'Qualquer lado pode recusar uma chamada, deixar a câmera desligada, trocar para voz ou encerrar a conversa sem explicar. Bloqueios e denúncias funcionam no perfil, no chat e na tela de chamada.' },
          { h: 'Tradução antes e durante o chat', p: 'A tradução no chat ajuda com mensagens escritas em idiomas diferentes e mantém o original visível; a fala não é traduzida automaticamente. {place} é só contexto local e sua localização exata nunca é exibida.' },
        ],
        faqs: [
          { q: 'Como funciona a videochamada perto de {place}?', a: 'Descubra perfis adultos próximos, envie uma mensagem privada e inicie uma chamada de vídeo ou voz pelo chat só quando os dois concordarem. O Sigo é para adultos 18+.' },
          { q: 'A videochamada em {place} é obrigatória?', a: 'Não. Você pode continuar conversando por texto ou voz, ignorar uma chamada ou manter a câmera desligada a qualquer momento.' },
          { q: 'A videochamada em {place} é grátis?', a: 'Baixar o Sigo e trocar mensagens é grátis; moedas para presentes virtuais ou extras são opcionais e qualquer tarifa por minuto aparece antes de conectar.' },
        ],
      },
    },
  },

  fr: {
    topics: {
      night: {
        slug: 'chat-nocturne',
        label: 'Chat nocturne',
        title: '{place} Chat nocturne — Sigo chat 18+ à proximité',
        shortTitle: '{place} chat nocturne | Sigo',
        desc: 'Chat nocturne à {place} : rencontrez des adultes 18+ à proximité sur Sigo avec messages privés, traduction dans le chat et appels uniquement avec accord. Téléchargement gratuit.',
        shortDesc: 'Chat nocturne à {place}, {country} : messages privés 18+ sur Sigo avec traduction et appels optionnels. Téléchargement gratuit.',
        h1: 'Chat nocturne à {place} : conversation privée 18+ après la tombée de la nuit.',
        lead: '{note} À {place}, Sigo affiche les profils adultes proches avec une distance approximative seulement, pour discuter d’abord en privé et décider ensemble quand un appel a du sens.',
        sections: [
          { h: 'Comment fonctionne le chat nocturne à {place}', p: 'Ouvrez Sigo près de {place}, lisez les profils et envoyez un premier message amical. Pas de fil public ni de roulette de caméras aléatoire ; les conversations restent privées et vous pouvez bloquer ou signaler à tout moment.' },
          { h: 'Traduction et appels quand vous êtes prêt', p: 'Les messages écrits peuvent être traduits dans le chat et le texte original reste visible. La voix parlée n’est pas traduite automatiquement. Les appels voix ou vidéo démarrent seulement depuis un chat existant et quand les deux adultes sont d’accord ; la caméra reste toujours optionnelle.' },
          { h: 'Contexte local sans position exacte', p: 'Autour de {areas}, les profils sont classés par distance approximative, jamais par votre adresse exacte. {place} est votre point de départ local, pas une diffusion publique de position ; l’autorisation de localisation se modifie dans le téléphone et l’application.' },
        ],
        faqs: [
          { q: 'Le chat nocturne à {place} est-il gratuit ?', a: 'Oui. Télécharger Sigo, parcourir les profils et envoyer des messages privés est gratuit ; les pièces pour cadeaux virtuels et extras sont optionnelles et tout tarif par minute s’affiche avant la connexion.' },
          { q: 'Sigo affiche-t-il ma position exacte à {place} ?', a: 'Non. La découverte à proximité utilise seulement une distance approximative et ne partage jamais votre adresse ni votre position exacte avec d’autres utilisateurs.' },
          { q: 'Puis-je utiliser le chat nocturne sans caméra ?', a: 'Oui. Le chat texte et les appels vocaux fonctionnent sans allumer la caméra, et l’autre personne gère sa propre caméra.' },
        ],
      },
      video: {
        slug: 'appel-video',
        label: 'Appel vidéo',
        title: '{place} Appel vidéo — Sigo chat et appel 18+',
        shortTitle: '{place} appel vidéo | Sigo',
        desc: 'Appel vidéo à {place} : échangez avec des adultes 18+ proches sur Sigo après un chat privé, appels uniquement avec accord, traduction et distance approximative.',
        shortDesc: 'Appel vidéo à {place}, {country} : Sigo lance les appels depuis un chat privé et avec accord mutuel. Téléchargement gratuit.',
        h1: 'Appel vidéo à {place} : commencez par un message, appelez seulement quand les deux sont d’accord.',
        lead: '{note} À {place}, Sigo laisse la vidéo en option : lisez un profil, envoyez un bonjour et passez à l’appel seulement après une réponse et un accord mutuel.',
        sections: [
          { h: 'D’un bonjour à {place} à l’appel vidéo', p: 'Les profils adultes proches apparaissent avec une distance approximative près de {areas}. Vous choisissez à qui écrire en premier ; aucune salle caméra aléatoire ne s’ouvre automatiquement.' },
          { h: 'Caméra optionnelle, accord obligatoire', p: 'Chaque côté peut refuser un appel, garder la caméra éteinte, passer en voix ou terminer la conversation sans se justifier. Les blocages et signalements fonctionnent depuis le profil, le chat et l’écran d’appel.' },
          { h: 'Traduction avant et pendant le chat', p: 'La traduction dans le chat aide pour les messages écrits en langues différentes et garde l’original visible ; la parole n’est pas traduite automatiquement. {place} reste un contexte local et votre position exacte n’est jamais affichée.' },
        ],
        faqs: [
          { q: 'Comment fonctionne l’appel vidéo près de {place} ?', a: 'Découvrez des profils adultes proches, envoyez un message privé et lancez un appel vidéo ou vocal depuis le chat seulement quand les deux sont d’accord. Sigo est réservé aux adultes 18+.' },
          { q: 'L’appel vidéo à {place} est-il obligatoire ?', a: 'Non. Vous pouvez continuer par texte ou voix, ignorer un appel ou garder la caméra éteinte à tout moment.' },
          { q: 'L’appel vidéo à {place} est-il gratuit ?', a: 'Télécharger Sigo et envoyer des messages est gratuit ; les pièces pour cadeaux virtuels ou extras sont optionnelles et tout tarif par minute s’affiche avant la connexion.' },
        ],
      },
    },
  },

  de: {
    topics: {
      night: {
        slug: 'nacht-chat',
        label: 'Nachtchat',
        title: '{place} Nachtchat — Sigo 18+ Chat in der Nähe',
        shortTitle: '{place} Nachtchat | Sigo',
        desc: 'Nachtchat in {place}: Triff Erwachsene ab 18 in der Nähe auf Sigo mit privaten Nachrichten, Chat-Übersetzung und Anrufen nur mit Zustimmung. Gratis herunterladen.',
        shortDesc: 'Nachtchat in {place}, {country}: private 18+-Nachrichten auf Sigo mit Übersetzung und optionalen Anrufen. Gratis herunterladen.',
        h1: 'Nachtchat in {place}: private Unterhaltung ab 18 nach Einbruch der Dunkelheit.',
        lead: '{note} In {place} zeigt Sigo nahe Profile von Erwachsenen nur mit ungefährer Entfernung, damit du zuerst privat schreibst und gemeinsam entscheidest, wann ein Anruf passt.',
        sections: [
          { h: 'So funktioniert der Nachtchat in {place}', p: 'Öffne Sigo in der Nähe von {place}, lies Profile und schicke eine freundliche erste Nachricht. Es gibt keinen öffentlichen Feed und kein zufälliges Kamera-Roulette; Gespräche bleiben privat und du kannst jederzeit blockieren oder melden.' },
          { h: 'Übersetzung und Anrufe, wenn du bereit bist', p: 'Geschriebene Nachrichten lassen sich im Chat übersetzen und der Originaltext bleibt sichtbar. Gesprochenes Audio wird nicht automatisch übersetzt. Sprach- oder Videoanrufe starten nur aus einem bestehenden Chat und nur wenn beide Erwachsenen zustimmen; die Kamera ist immer optional.' },
          { h: 'Lokaler Kontext ohne genauen Standort', p: 'Rund um {areas} werden Profile nach ungefährer Entfernung sortiert, nie nach deiner genauen Adresse. {place} ist dein lokaler Ausgangspunkt, keine öffentliche Standortmeldung; die Standortfreigabe kannst du im Telefon und in der App ändern.' },
        ],
        faqs: [
          { q: 'Ist der Nachtchat in {place} kostenlos?', a: 'Ja. Sigo herunterladen, Profile ansehen und private Nachrichten senden ist kostenlos; Münzen für virtuelle Geschenke und Extras sind optional und ein Minutenpreis für Anrufe wird vor dem Verbinden angezeigt.' },
          { q: 'Zeigt Sigo in {place} meinen genauen Standort?', a: 'Nein. Die Umgebungssuche nutzt nur die ungefähre Entfernung und teilt deine Adresse oder genaue Position nie mit anderen Nutzern.' },
          { q: 'Kann ich den Nachtchat ohne Kamera nutzen?', a: 'Ja. Textchat und Sprachanrufe funktionieren, ohne die Kamera einzuschalten, und die andere Person verwaltet ihre eigene Kamera.' },
        ],
      },
      video: {
        slug: 'videochat',
        label: 'Videochat',
        title: '{place} Videochat — Sigo 18+ Anrufe in der Nähe',
        shortTitle: '{place} Videochat | Sigo',
        desc: 'Videochat in {place}: Sprich mit Erwachsenen ab 18 in der Nähe auf Sigo nach einem privaten Chat, mit Videoanrufen nur mit Zustimmung, Übersetzung und ungefährer Entfernung.',
        shortDesc: 'Videochat in {place}, {country}: Sigo startet Anrufe nur aus privaten Chats und mit beidseitiger Zustimmung. Gratis herunterladen.',
        h1: 'Videochat in {place}: beginne mit einer Nachricht, rufe nur an, wenn beide zustimmen.',
        lead: '{note} In {place} bleibt Video auf Sigo optional: Lies ein Profil, schick ein Hallo und gehe erst nach einer Antwort und gemeinsamer Zustimmung zum Anruf über.',
        sections: [
          { h: 'Von einem Hallo in {place} zum Videoanruf', p: 'Nahe Profile von Erwachsenen erscheinen mit ungefährer Entfernung rund um {areas}. Du wählst, wem du zuerst schreibst; kein zufälliger Kameraraum öffnet sich automatisch.' },
          { h: 'Kamera optional, Zustimmung nötig', p: 'Beide Seiten können einen Anruf ablehnen, die Kamera aus lassen, auf Sprache wechseln oder das Gespräch ohne Erklärung beenden. Blockieren und Melden funktionieren im Profil, Chat und Anrufbildschirm.' },
          { h: 'Übersetzung vor und während des Chats', p: 'Die Chat-Übersetzung hilft bei geschriebenen Nachrichten in verschiedenen Sprachen und hält den Originaltext sichtbar; Sprache wird nicht automatisch übersetzt. {place} bleibt lokaler Kontext und dein genauer Standort wird nie angezeigt.' },
        ],
        faqs: [
          { q: 'Wie funktioniert Videochat in der Nähe von {place}?', a: 'Entdecke nahe Profile von Erwachsenen, sende eine private Nachricht und starte einen Video- oder Sprachanruf aus dem Chat nur, wenn beide zustimmen. Sigo ist für Erwachsene ab 18.' },
          { q: 'Ist ein Videoanruf in {place} Pflicht?', a: 'Nein. Du kannst per Text oder Sprache weiterchatten, einen Anruf ignorieren oder die Kamera jederzeit aus lassen.' },
          { q: 'Ist Videochat in {place} kostenlos?', a: 'Sigo herunterladen und Nachrichten senden ist kostenlos; Münzen für virtuelle Geschenke oder Extras sind optional und ein Minutenpreis wird vor dem Verbinden angezeigt.' },
        ],
      },
    },
  },

  ru: {
    topics: {
      night: {
        slug: 'nochnoy-chat',
        label: 'Ночной чат',
        title: '{place} Ночной чат — Sigo 18+ рядом',
        shortTitle: '{place} ночной чат | Sigo',
        desc: 'Ночной чат в {place}: знакомьтесь со взрослыми 18+ рядом в Sigo, личные сообщения, перевод в чате и звонки только по согласию. Бесплатно.',
        shortDesc: 'Ночной чат в {place}, {country}: личные сообщения 18+ в Sigo с переводом и звонками по желанию. Бесплатно.',
        h1: 'Ночной чат в {place}: личный разговор 18+ после наступления темноты.',
        lead: '{note} В {place} Sigo показывает ближайшие профили взрослых только с приблизительным расстоянием, чтобы вы сначала писали лично и вместе решали, когда уместен звонок.',
        sections: [
          { h: 'Как устроен ночной чат в {place}', p: 'Откройте Sigo рядом с {place}, изучите профили и отправьте дружеское первое сообщение. Публичной ленты и случайной рулетки камер нет; разговоры остаются личными, а заблокировать или пожаловаться можно в любой момент.' },
          { h: 'Перевод и звонки, когда вы готовы', p: 'Письменные сообщения можно переводить прямо в чате, оригинал остаётся видимым. Звук речи не переводится автоматически. Голосовые и видеозвонки начинаются только из существующего чата и когда оба взрослых согласны; камера всегда по желанию.' },
          { h: 'Местный контекст без точного адреса', p: 'Рядом с {areas} профили сортируются по приблизительному расстоянию, а не по вашему точному адресу. {place} — лишь местная отправная точка, а не публичная трансляция геолокации; разрешение можно изменить в телефоне и приложении.' },
        ],
        faqs: [
          { q: 'Ночной чат в {place} бесплатный?', a: 'Да. Скачивание Sigo, просмотр профилей и личные сообщения бесплатны; монеты для виртуальных подарков и дополнений необязательны, а цена за минуту звонка показывается до соединения.' },
          { q: 'Показывает ли Sigo моё точное местоположение в {place}?', a: 'Нет. Поиск рядом использует только приблизительное расстояние и никогда не передаёт другим пользователям ваш адрес или точную позицию.' },
          { q: 'Можно ли пользоваться ночным чатом без камеры?', a: 'Да. Текстовый чат и голосовые звонки работают без включения камеры, а собеседник сам управляет своей камерой.' },
        ],
      },
      video: {
        slug: 'videochat',
        label: 'Видеочат',
        title: '{place} Видеочат — Sigo 18+ звонки рядом',
        shortTitle: '{place} видеочат | Sigo',
        desc: 'Видеочат в {place}: общайтесь со взрослыми 18+ рядом в Sigo после личного чата, видеозвонки только по согласию, перевод и приблизительное расстояние.',
        shortDesc: 'Видеочат в {place}, {country}: Sigo начинает звонки только из личного чата и с общего согласия. Бесплатно.',
        h1: 'Видеочат в {place}: начните сообщением и звоните только по взаимному согласию.',
        lead: '{note} В {place} Sigo оставляет видео на выбор: прочитайте профиль, напишите привет и переходите к звонку только после ответа и общего согласия.',
        sections: [
          { h: 'От приветствия в {place} к видеозвонку', p: 'Ближайшие профили взрослых показываются с приблизительным расстоянием рядом с {areas}. Вы сами выбираете, кому написать первым; случайная комната с камерой не открывается автоматически.' },
          { h: 'Камера по желанию, согласие обязательно', p: 'Любая сторона может отклонить звонок, оставить камеру выключенной, перейти на голос или завершить разговор без объяснений. Блокировка и жалобы доступны в профиле, чате и на экране звонка.' },
          { h: 'Перевод до и во время общения', p: 'Перевод в чате помогает с письменными сообщениями на разных языках и оставляет оригинал видимым; речь не переводится автоматически. {place} — только местный контекст, а точное местоположение никогда не показывается.' },
        ],
        faqs: [
          { q: 'Как работает видеочат рядом с {place}?', a: 'Найдите профили взрослых рядом, отправьте личное сообщение и начните видеозвонок или голосовой звонок из чата только когда оба согласны. Sigo создан для взрослых 18+.' },
          { q: 'Обязателен ли видеозвонок в {place}?', a: 'Нет. Вы можете продолжать общение текстом или голосом, игнорировать звонок или держать камеру выключенной в любой момент.' },
          { q: 'Видеочат в {place} бесплатный?', a: 'Скачивание Sigo и переписка бесплатны; монеты для виртуальных подарков или дополнений необязательны, а цена за минуту показывается до соединения.' },
        ],
      },
    },
  },
};
