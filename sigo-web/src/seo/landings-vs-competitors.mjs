// "Sigo vs Azar" and "Sigo vs OmeTV" comparison landing pages in 17 languages.
// Neutral, factual framing; non-affiliation is stated in body and FAQ.

function page(language, topic, slug, title, description, h1, intro, sections, faqs) {
  return {
    key: `${language}-${topic}`,
    language,
    topic,
    slug,
    meta: { title, description },
    h1,
    intro,
    sections: sections.map(([h, p]) => ({ h, p })),
    faqs: faqs.map(([q, a]) => ({ q, a })),
  };
}

export const VS_COMPETITOR_LANDINGS = [
  page('en', 'vsAzar', 'sigo-vs-azar',
    'Sigo vs Azar: private chat and random matching compared',
    'Sigo vs Azar: Azar is known for random video and voice matching, while Sigo is a profile-first private chat app for nearby adults 18+ with consent calls. Not affiliated.',
    'Sigo vs Azar: two different ways to meet someone online.',
    'Both apps are for adults who want to meet people, but they start from opposite ideas. Azar is built around random matching and live social features; Sigo starts from a nearby profile and a private message. Here is a neutral comparison.',
    [
      ['What Azar is known for', 'Azar is a social discovery app associated with random video and voice matching, filters and casual live conversations. Features and pricing can change, so check Azar’s own official store listing for current details. Sigo is not affiliated with Azar and does not use its logo or content.'],
      ['How Sigo differs', 'Sigo has no random roulette. You browse nearby adult profiles by approximate distance, open one and send a private message; voice or video calls start only from an existing chat when both agree. Messages can be translated in the chat, and there is no forced live room or group broadcast.'],
      ['Which one should you choose?', 'Choose Azar if you specifically want instant random matching and its live formats. Choose Sigo if you prefer a profile-first pace, private one-to-one conversation, nearby discovery by approximate distance and consent-based calls. Both are 18+ spaces; never send money or share your exact location with someone you just met.'],
    ],
    [
      ['Is Sigo the same company as Azar?', 'No. Sigo is an independent app by LitxTech and is not affiliated with Azar. App names and trademarks belong to their respective owners.'],
      ['Does Sigo have random video matching?', 'No. Sigo does not pair you randomly. You browse nearby profiles, start with a private message, and calls happen only from an existing chat with agreement from both people.'],
      ['Is Sigo free like Azar?', 'Sigo is free to download, browse and message; coins are optional for gifts and extras, and some calls may show a per-minute coin rate before connecting. Check Azar’s official listing for its own pricing.'],
    ]
  ),
  page('en', 'vsOmetv', 'sigo-vs-ometv',
    'Sigo vs OmeTV: profile-first chat vs random video camera',
    'Sigo vs OmeTV: OmeTV is known for random video chat with strangers, while Sigo is a private, profile-first app for nearby adults 18+ with consent-based calls. Not affiliated.',
    'Sigo vs OmeTV: random camera roulette or private chat first?',
    'OmeTV is usually associated with pressing a button and meeting a random person on camera. Sigo takes the opposite approach: you see a nearby adult profile, send a private message, and only start a call if both people agree.',
    [
      ['What OmeTV is known for', 'OmeTV is a video chat service associated with random one-to-one video meetings between strangers, with instant skip/next controls. Its features and availability vary by country and store listing; check OmeTV’s official pages for current details. Sigo is not affiliated with OmeTV.'],
      ['How Sigo works instead', 'Sigo is chat-first and adults-only 18+. You discover nearby profiles by approximate distance, read a little before writing, and keep the conversation private. Voice and video calls start only inside an existing chat when both accept, and in-chat translation helps when languages differ. There is no automatic camera and no anonymous roulette, and rooms are optional.'],
      ['Safety and pace', 'If you want instant surprise, a random video service fits that mood. If you want to know who you are writing to and control when the camera turns on, Sigo is built for that. In either case, keep exact address, workplace and payment details private, and report anyone who pressures you for money, photos or off-app contact.'],
    ],
    [
      ['Is Sigo an OmeTV alternative?', 'Sigo is an alternative for people who want private, profile-first conversation rather than random camera roulette. It is a separate app by LitxTech and is not affiliated with OmeTV.'],
      ['Does Sigo switch me to a random stranger automatically?', 'No. There is no random pairing. You choose a nearby profile, start with a message and decide together whether to call.'],
      ['Are calls on Sigo automatic?', 'No. Calls are optional and start only from an existing chat after both people accept. You can decline any request and stay in text.'],
    ]
  ),
  page('tr', 'vsAzar', 'azar-mi-sigo-mu',
    'Azar mı Sigo mu? İki uygulamanın farkları (tarafsız)',
    'Azar mı Sigo mu? Azar rastgele görüntülü/sesli eşleşmesiyle, Sigo ise yakınındaki 18+ yetişkinlerle profil odaklı özel sohbeti ve onaylı aramalarıyla bilinir. Bağlantı yoktur.',
    'Azar mı Sigo mu? İki farklı tanışma yolu.',
    'İki uygulama da yetişkinlerin insanlarla tanışması için var; ama başlangıç noktaları zıt. Azar rastgele eşleşme ve canlı sosyal formatlarla anılır; Sigo ise yakınındaki bir profil ve özel mesajla başlar. Tarafsız karşılaştırma aşağıda.',
    [
      ['Azar neyle bilinir?', 'Azar, rastgele görüntülü ve sesli eşleşme, filtreler ve canlı sohbet formatlarıyla anılan bir sosyal keşif uygulamasıdır. Özellikler ve fiyatlar değişebilir; güncel bilgi için Azar’ın kendi resmi mağaza sayfasına bak. Sigo, Azar ile bağlantılı değildir ve onun logosunu veya içeriğini kullanmaz.'],
      ['Sigo nasıl farklı?', 'Sigo’da rastgele rulet yoktur. Yakınındaki yetişkin profillerini yaklaşık mesafeyle görür, birini açar ve özel mesaj yazarsın; sesli veya görüntülü arama yalnızca mevcut sohbetten ve iki taraf da istediğinde başlar. Mesajlar sohbette çevrilebilir; isteğe bağlı paylaşım, canlı oda veya grup yayını yoktur.'],
      ['Hangisi size uygun?', 'Anında rastgele eşleşme ve canlı formatlarını özellikle istiyorsan Azar’a bak. Profil odaklı bir tempo, özel bire bir sohbet, yaklaşık mesafeyle yakın keşfi ve karşılıklı onaylı arama istiyorsan Sigo daha uygun. İkisi de 18+ alanlardır; yeni tanıştığın birine asla para gönderme veya tam konumunu paylaşma.'],
    ],
    [
      ['Sigo ile Azar aynı şirket mi?', 'Hayır. Sigo, LitxTech’in bağımsız uygulamasıdır ve Azar ile bağlantılı değildir. Uygulama isimleri ve markalar ilgili sahiplerine aittir.'],
      ['Sigo’da rastgele görüntülü eşleşme var mı?', 'Hayır. Sigo seni rastgele eşleştirmez. Yakınındaki profilleri görür, özel mesajla başlarsın; aramalar yalnızca mevcut sohbetten ve iki tarafın isteğiyle olur.'],
      ['Sigo da Azar gibi ücretsiz mi?', 'Sigo’yu indirmek, gezinmek ve mesajlaşmak ücretsizdir; coin’ler hediye ve ekstralar için isteğe bağlıdır, bazı aramalar bağlanmadan önce dakika başına coin ücreti gösterebilir. Azar’ın kendi fiyatları için resmi mağaza sayfasına bak.'],
    ]
  ),
  page('tr', 'vsOmetv', 'ometv-mi-sigo-mu',
    'OmeTV mi Sigo mu? Rastgele kamera mı, özel sohbet mi?',
    'OmeTV mi Sigo mu? OmeTV rastgele görüntülü sohbetiyle, Sigo yakınındaki 18+ yetişkinlerle özel, profil odaklı sohbeti ve onaylı aramalarıyla farklılaşır. Bağlantı yoktur.',
    'OmeTV mi Sigo mu? Rastgele kamera mı, önce özel sohbet mi?',
    'OmeTV genellikle bir düğmeye basıp kamerada rastgele biriyle tanışmakla anılır. Sigo tersini yapar: yakınındaki yetişkin profilini görürsün, özel mesaj gönderirsin ve aramaya yalnızca iki taraf da istediğinde geçersin.',
    [
      ['OmeTV neyle bilinir?', 'OmeTV, yabancılarla rastgele bire bir görüntülü görüşmeler ve anında geçme ekranlarıyla anılan bir görüntülü sohbet hizmetidir. Özellikleri ve erişilebilirliği ülkeye ve mağaza sayfasına göre değişir; güncel bilgi için OmeTV’nin resmi sayfalarına bak. Sigo, OmeTV ile bağlantılı değildir.'],
      ['Sigo bunun yerine nasıl çalışır?', 'Sigo sohbet önceliklidir ve 18+ yetişkinlere yöneliktir. Yakınındaki profilleri yaklaşık mesafeyle keşfeder, yazmadan önce biraz okur ve konuşmayı özel tutarsın. Sesli ve görüntülü arama yalnızca mevcut sohbetin içinden iki taraf da kabul edince başlar; diller farklıysa sohbet içi çeviri yardımcı olur. Otomatik kamera, rulet veya herkese açık oda yoktur.'],
      ['Güvenlik ve tempo', 'Anlık sürpriz istiyorsan rastgele görüntülü hizmet o ruh haline uyar. Kime yazdığını bilmek ve kameranın ne zaman açılacağını kontrol etmek istiyorsan Sigo bunun için kurulu. Her iki durumda da tam adresini, iş yerini ve ödeme bilgilerini gizli tut; para, fotoğraf veya uygulama dışı iletişim için baskı yapanı bildir.'],
    ],
    [
      ['Sigo bir OmeTV alternatifi mi?', 'Sigo, rastgele kamera ruleti yerine özel ve profil odaklı sohbet isteyenler için bir alternatiftir. LitxTech’in ayrı bir uygulamasıdır ve OmeTV ile bağlantılı değildir.'],
      ['Sigo beni otomatik olarak rastgele bir yabancıya mı bağlar?', 'Hayır. Rastgele eşleşme yoktur. Yakınındaki bir profili seçer, mesajla başlar ve arama yapıp yapmayacağınıza birlikte karar verirsiniz.'],
      ['Sigo’da aramalar otomatik mi?', 'Hayır. Aramalar isteğe bağlıdır ve yalnızca mevcut sohbetten iki taraf kabul edince başlar. Herhangi bir isteği reddedip yazışmada kalabilirsin.'],
    ]
  ),
  page('es', 'vsAzar', 'sigo-vs-azar',
    'Sigo vs Azar: chat privado y emparejamiento aleatorio comparados',
    'Sigo vs Azar: Azar es conocida por su emparejamiento aleatorio de vídeo y voz; Sigo es una app de chat privado por perfiles cercanos para adultos 18+ con llamadas consentidas.',
    'Sigo vs Azar: dos formas distintas de conocer a alguien online.',
    'Ambas apps son para adultos que quieren conocer gente, pero parten de ideas opuestas. Azar se centra en el emparejamiento aleatorio y funciones sociales en vivo; Sigo empieza por un perfil cercano y un mensaje privado. Comparación neutral a continuación.',
    [
      ['Qué caracteriza a Azar', 'Azar es una app de descubrimiento social asociada al emparejamiento aleatorio de vídeo y voz, filtros y conversaciones en vivo. Sus funciones y precios cambian, así que consulta su ficha oficial en la tienda para detalles actuales. Sigo no está afiliada a Azar ni usa su logo o contenido.'],
      ['Cómo se diferencia Sigo', 'Sigo no tiene ruleta aleatoria. Ves perfiles adultos cercanos por distancia aproximada, abres uno y envías un mensaje privado; las llamadas de voz o vídeo solo empiezan desde un chat existente y si ambos aceptan. Los mensajes pueden traducirse en el chat y no hay muro público, sala en vivo ni transmisión grupal.'],
      ['¿Cuál elegir?', 'Elige Azar si buscas emparejamiento aleatorio instantáneo y sus formatos en vivo. Elige Sigo si prefieres un ritmo basado en perfiles, conversación privada uno a uno, descubrimiento cercano por distancia aproximada y llamadas con consentimiento. Ambos son espacios 18+; nunca envíes dinero ni compartas tu ubicación exacta con alguien que acabas de conocer.'],
    ],
    [
      ['¿Sigo y Azar son la misma empresa?', 'No. Sigo es una app independiente de LitxTech y no está afiliada a Azar. Nombres y marcas pertenecen a sus respectivos dueños.'],
      ['¿Sigo tiene emparejamiento de vídeo aleatorio?', 'No. Sigo no te empareja al azar. Ves perfiles cercanos, empiezas con un mensaje privado y las llamadas solo ocurren desde un chat existente con acuerdo de ambos.'],
      ['¿Sigo es gratis como Azar?', 'Sigo es gratis para descargar, explorar y enviar mensajes; las monedas son opcionales para regalos y extras, y algunas llamadas pueden mostrar una tarifa por minuto en monedas antes de conectar. Consulta la ficha oficial de Azar para sus precios.'],
    ]
  ),
  page('es', 'vsOmetv', 'sigo-vs-ometv',
    'Sigo vs OmeTV: chat por perfiles o cámara aleatoria',
    'Sigo vs OmeTV: OmeTV es conocida por el vídeo aleatorio con desconocidos; Sigo es una app privada por perfiles cercanos para adultos 18+ con llamadas consentidas. Sin afiliación.',
    'Sigo vs OmeTV: ¿ruleta de cámara aleatoria o chat privado primero?',
    'OmeTV suele asociarse con pulsar un botón y encontrarte en cámara con una persona al azar. Sigo hace lo contrario: ves un perfil adulto cercano, envías un mensaje privado y solo inicias una llamada si ambos están de acuerdo.',
    [
      ['Qué caracteriza a OmeTV', 'OmeTV es un servicio de videochat asociado a encuentros de vídeo aleatorios uno a uno entre desconocidos, con controles de saltar/siguiente. Sus funciones y disponibilidad varían según país y tienda; consulta sus páginas oficiales para detalles actuales. Sigo no está afiliada a OmeTV.'],
      ['Cómo funciona Sigo en cambio', 'Sigo prioriza el chat y es solo para adultos 18+. Descubres perfiles cercanos por distancia aproximada, lees un poco antes de escribir y mantienes la conversación privada. Las llamadas de voz y vídeo solo empiezan dentro de un chat existente cuando ambos aceptan, y la traducción en el chat ayuda si los idiomas difieren. Sin cámara automática, sin ruleta y con salas públicas opcionales.'],
      ['Seguridad y ritmo', 'Si quieres sorpresa instantánea, un servicio de vídeo aleatorio encaja con ese ánimo. Si quieres saber a quién escribes y controlar cuándo se enciende la cámara, Sigo está hecha para eso. En ambos casos mantén privados dirección exacta, trabajo y datos de pago, y reporta a quien presione por dinero, fotos o contacto fuera de la app.'],
    ],
    [
      ['¿Sigo es una alternativa a OmeTV?', 'Sigo es una alternativa para quienes quieren conversación privada basada en perfiles en vez de ruleta de cámara aleatoria. Es una app separada de LitxTech y no está afiliada a OmeTV.'],
      ['¿Sigo me cambia automáticamente a un desconocido?', 'No. No hay emparejamiento aleatorio. Eliges un perfil cercano, empiezas con un mensaje y deciden juntos si llamar.'],
      ['¿Las llamadas en Sigo son automáticas?', 'No. Las llamadas son opcionales y solo empiezan desde un chat existente tras la aceptación de ambos. Puedes rechazar cualquier solicitud y seguir en texto.'],
    ]
  ),
  page('ar', 'vsAzar', 'sigo-aw-azar',
    'Sigo أم Azar؟ مقارنة بين الدردشة الخاصة والمطابقة العشوائية',
    'Sigo أم Azar؟ تشتهر Azar بالمطابقة العشوائية للفيديو والصوت، بينما Sigo تطبيق دردشة خاصة يعتمد على ملفات قريبة للبالغين 18+ مع مكالمات بموافقة. لا ارتباط بينهما.',
    'Sigo أم Azar؟ طريقتان مختلفتان للتعارف عبر الإنترنت.',
    'كلا التطبيقين للبالغين الذين يريدون التعرف على الناس، لكن نقطة البداية مختلفة. تعتمد Azar على المطابقة العشوائية والميزات الاجتماعية المباشرة؛ أما Sigo فيبدأ من ملف قريب ورسالة خاصة. هذه مقارنة محايدة.',
    [
      ['بماذا تُعرف Azar؟', 'Azar تطبيق اكتشاف اجتماعي يرتبط بالمطابقة العشوائية للفيديو والصوت والفلاتر والمحادثات المباشرة. تتغير الميزات والأسعار، لذا راجع صفحتها الرسمية في المتجر للتفاصيل الحالية. Sigo غير مرتبط بـ Azar ولا يستخدم شعاره أو محتواه.'],
      ['كيف يختلف Sigo؟', 'لا توجد عجلة عشوائية في Sigo. ترى ملفات البالغين القريبة حسب المسافة التقريبية، تفتح ملفاً وترسل رسالة خاصة؛ وتبدأ المكالمات الصوتية أو المرئية فقط من دردشة موجودة عندما يوافق الطرفان. يمكن ترجمة الرسائل داخل الدردشة، والحائط العام اختياري أو غرفة مباشرة أو بث جماعي.'],
      ['أيهما تختار؟', 'اختر Azar إذا أردت تحديداً مطابقة عشوائية فورية وصيغه المباشرة. واختر Sigo إذا فضلت إيقاعاً يعتمد على الملفات ومحادثة خاصة فردية واكتشافاً قريباً بالمسافة التقريبية ومكالمات بموافقة. كلاهما مساحات 18+؛ لا ترسل أموالاً ولا تشارك موقعك الدقيق مع من عرفته للتو.'],
    ],
    [
      ['هل Sigo وAzar نفس الشركة؟', 'لا. Sigo تطبيق مستقل من LitxTech وغير مرتبط بـ Azar. أسماء التطبيقات والعلامات ملك لأصحابها.'],
      ['هل لدى Sigo مطابقة فيديو عشوائية؟', 'لا. Sigo لا يطابقك عشوائياً. ترى الملفات القريبة، تبدأ برسالة خاصة، وتحدث المكالمات فقط من دردشة موجودة بموافقة الطرفين.'],
      ['هل Sigo مجاني مثل Azar؟', 'Sigo مجاني للتنزيل والتصفح والرسائل؛ العملات اختيارية للهدايا والإضافات، وقد تعرض بعض المكالمات سعر الدقيقة بالعملات قبل الاتصال. راجع صفحة Azar الرسمية لأسعاره.'],
    ]
  ),
  page('ar', 'vsOmetv', 'sigo-aw-ometv',
    'Sigo أم OmeTV؟ دردشة حسب الملف أم كاميرا عشوائية؟',
    'Sigo أم OmeTV؟ تشتهر OmeTV بدردشة الفيديو العشوائية مع الغرباء، بينما Sigo تطبيق خاص يعتمد على الملفات القريبة للبالغين 18+ مع مكالمات بموافقة. لا ارتباط بينهما.',
    'Sigo أم OmeTV؟ عجلة كاميرا عشوائية أم دردشة خاصة أولاً؟',
    'غالباً ما ترتبط OmeTV بالضغط على زر ولقاء شخص عشوائي أمام الكاميرا. يفعل Sigo العكس: ترى ملف بالغ قريباً، ترسل رسالة خاصة، ولا تبدأ مكالمة إلا إذا وافق الطرفان.',
    [
      ['بماذا تُعرف OmeTV؟', 'OmeTV خدمة دردشة فيديو ترتبط بلقاءات فيديو فردية عشوائية بين الغرباء مع زر تخطي/التالي الفوري. تختلف ميزاته وتوفره حسب البلد وصفحة المتجر؛ راجع صفحات OmeTV الرسمية للتفاصيل الحالية. Sigo غير مرتبط بـ OmeTV.'],
      ['كيف يعمل Sigo بدلاً من ذلك؟', 'Sigo يبدأ بالدردشة وللبالغين 18+ فقط. تكتشف الملفات القريبة حسب المسافة التقريبية، تقرأ قليلاً قبل الكتابة، وتبقي المحادثة خاصة. تبدأ المكالمات الصوتية والمرئية فقط داخل دردشة موجودة عندما يقبل الطرفان، وتساعد الترجمة داخل الدردشة عند اختلاف اللغة. لا كاميرا تلقائية ولا عجلة، والغرف العامة اختيارية.'],
      ['الأمان والإيقاع', 'إذا أردت مفاجأة فورية فخدمة الفيديو العشوائي تناسب ذلك المزاج. وإذا أردت معرفة من تراسل والتحكم في وقت تشغيل الكاميرا فـ Sigo مبني لذلك. في الحالتين احتفظ بالعنوان الدقيق ومكان العمل وبيانات الدفع خاصة، وأبلغ عن أي شخص يضغط من أجل المال أو الصور أو التواصل خارج التطبيق.'],
    ],
    [
      ['هل Sigo بديل لـ OmeTV؟', 'Sigo بديل لمن يريد محادثة خاصة تعتمد على الملفات بدلاً من عجلة الكاميرا العشوائية. إنه تطبيق منفصل من LitxTech وغير مرتبط بـ OmeTV.'],
      ['هل ينقلني Sigo تلقائياً إلى غريب عشوائي؟', 'لا. لا توجد مطابقة عشوائية. تختار ملفاً قريباً، تبدأ برسالة، وتقرران معاً هل تتحدثان بمكالمة.'],
      ['هل المكالمات في Sigo تلقائية؟', 'لا. المكالمات اختيارية وتبدأ فقط من دردشة موجودة بعد قبول الطرفين. يمكنك رفض أي طلب والبقاء في الرسائل.'],
    ]
  ),
  page('fil', 'vsAzar', 'sigo-vs-azar',
    'Sigo vs Azar: pribadong chat at random matching na ihinahambing',
    'Sigo vs Azar: kilala ang Azar sa random video at voice matching, habang ang Sigo ay profile-first na private chat para sa malapit na adultong 18+ na may consent calls. Walang kaugnayan.',
    'Sigo vs Azar: dalawang magkaibang paraan ng pagkikilala online.',
    'Parehong para sa mga adultong gustong makakilala ng tao ang dalawang app, pero magkasalungat ang simula. Nakatuon ang Azar sa random matching at live social features; ang Sigo ay nagsisimula sa malapit na profile at private message. Narito ang neutral na paghahambing.',
    [
      ['Ano ang kilala sa Azar', 'Ang Azar ay social discovery app na nauugnay sa random video at voice matching, filters at casual live conversations. Nagbabago ang features at presyo, kaya tingnan ang opisyal nitong store listing para sa kasalukuyang detalye. Walang kaugnayan ang Sigo sa Azar at hindi nito ginagamit ang logo o content nito.'],
      ['Paano naiiba ang Sigo', 'Walang random roulette sa Sigo. Tinitingnan mo ang malalapit na adult profile by approximate distance, bubuksan ang isa at magse-send ng private message; ang voice o video call ay nagsisimula lamang sa existing chat kapag parehong pumayag. Maaaring i-translate ang mensahe sa chat, at opsyonal ang feed, live room o group broadcast.'],
      ['Alin ang piliin?', 'Piliin ang Azar kung gusto mo talaga ng instant random matching at live formats nito. Piliin ang Sigo kung mas gusto mo ang profile-first na bilis, pribadong 1-on-1 na usapan, malapit na discovery by approximate distance at consent-based na tawag. Pareho silang 18+ spaces; huwag kailanman magpadala ng pera o ibahagi ang eksaktong lokasyon sa bagong kakilala.'],
    ],
    [
      ['Iisa ba ang kumpanya ng Sigo at Azar?', 'Hindi. Ang Sigo ay independenteng app ng LitxTech at walang kaugnayan sa Azar. Ang mga pangalan at trademark ay pag-aari ng kani-kanilang may-ari.'],
      ['May random video matching ba ang Sigo?', 'Wala. Hindi ka ipinapares ng Sigo nang random. Tumingin ka ng malalapit na profile, magsisimula sa private message, at ang tawag ay mula lamang sa existing chat kapag parehong pumayag.'],
      ['Libre ba ang Sigo tulad ng Azar?', 'Libre ang pag-download, pag-browse at pag-message sa Sigo; opsyonal ang coins para sa gifts at extras, at ang ilang tawag ay maaaring magpakita ng per-minute coin rate bago kumonekta. Tingnan ang opisyal na listing ng Azar para sa sarili nitong presyo.'],
    ]
  ),
  page('fil', 'vsOmetv', 'sigo-vs-ometv',
    'Sigo vs OmeTV: profile-first chat o random video camera?',
    'Sigo vs OmeTV: OmeTV ay random video chat sa mga estranghero; ang Sigo ay pribadong profile-first na app para sa malapit na adultong 18+ na may consent calls. Walang kaugnayan.',
    'Sigo vs OmeTV: random camera roulette o private chat muna?',
    'Ang OmeTV ay karaniwang nauugnay sa pagpindot ng button at pagkikita ng random na tao sa camera. Kabaligtaran ang ginagawa ng Sigo: makikita mo ang malapit na adult profile, magse-send ng private message, at magsisimula lang ng call kapag parehong pumayag.',
    [
      ['Ano ang kilala sa OmeTV', 'Ang OmeTV ay video chat service na nauugnay sa random na 1-on-1 video meeting ng mga estranghero, na may instant skip/next controls. Nag-iiba ang features at availability ayon sa bansa at store listing; tingnan ang opisyal na page ng OmeTV para sa kasalukuyang detalye. Walang kaugnayan ang Sigo sa OmeTV.'],
      ['Paano gumagana ang Sigo sa halip', 'Chat-first ang Sigo at para lamang sa adultong 18+. Tinitignan mo ang malalapit na profile by approximate distance, nagbabasa nang kaunti bago magsulat, at pinapanatiling pribado ang usapan. Ang voice at video call ay nagsisimula lamang sa loob ng existing chat kapag parehong pumayag, at tumutulong ang in-chat translation kapag magkaiba ang wika. Walang automatic camera, roulette o public room.'],
      ['Kaligtasan at bilis', 'Kung gusto mo ng instant sorpresa, bagay ang random video service sa ganoong mood. Kung gusto mong malaman kung sino ang sinusulatan mo at kontrolin kung kailan bumukas ang camera, para roon ang Sigo. Sa alinman, itago ang eksaktong address, trabaho at payment details, at i-report ang nanlalait para sa pera, litrato o contact sa labas ng app.'],
    ],
    [
      ['Alternatibo ba ang Sigo sa OmeTV?', 'Ang Sigo ay alternatibo para sa gustong pribado at profile-first na usapan kaysa random camera roulette. Hiwalay itong app ng LitxTech at walang kaugnayan sa OmeTV.'],
      ['Awtomatiko ba akong inililipat ng Sigo sa random na estranghero?', 'Hindi. Walang random pairing. Pumipili ka ng malapit na profile, magsisimula sa mensahe at magkasama ninyong dedesisyunan kung tatawag.'],
      ['Awtomatiko ba ang mga call sa Sigo?', 'Hindi. Opsyonal ang mga call at nagsisimula lamang mula sa existing chat pagkatapos pumayag ang dalawa. Maaari mong tanggihan ang anumang request at manatili sa text.'],
    ]
  ),
  page('pt', 'vsAzar', 'sigo-vs-azar',
    'Sigo vs Azar: chat privado e pareamento aleatório comparados',
    'Sigo vs Azar: o Azar é conhecido pelo pareamento aleatório de vídeo e voz; o Sigo é um chat privado por perfis próximos para adultos 18+ com chamadas consentidas. Sem afiliação.',
    'Sigo vs Azar: duas formas diferentes de conhecer alguém online.',
    'Os dois apps são para adultos que querem conhecer gente, mas partem de ideias opostas. O Azar gira em torno de pareamento aleatório e recursos sociais ao vivo; o Sigo começa por um perfil próximo e uma mensagem privada. Comparação neutra abaixo.',
    [
      ['Pelo que o Azar é conhecido', 'O Azar é um app de descoberta social associado a pareamento aleatório de vídeo e voz, filtros e conversas casuais ao vivo. Recursos e preços mudam, então confira a ficha oficial dele na loja para detalhes atuais. O Sigo não é afiliado ao Azar nem usa seu logo ou conteúdo.'],
      ['Como o Sigo se diferencia', 'O Sigo não tem roleta aleatória. Você vê perfis adultos próximos por distância aproximada, abre um e envia uma mensagem privada; chamadas de voz ou vídeo só começam de um chat existente quando ambos concordam. Mensagens podem ser traduzidas no chat e não há mural público, sala ao vivo ou transmissão em grupo.'],
      ['Qual escolher?', 'Escolha o Azar se quiser especificamente pareamento aleatório instantâneo e seus formatos ao vivo. Escolha o Sigo se preferir ritmo por perfis, conversa privada um a um, descoberta próxima por distância aproximada e chamadas com consentimento. Ambos são espaços 18+; nunca envie dinheiro nem compartilhe sua localização exata com quem acabou de conhecer.'],
    ],
    [
      ['Sigo e Azar são da mesma empresa?', 'Não. O Sigo é um app independente da LitxTech e não é afiliado ao Azar. Nomes e marcas pertencem aos seus respectivos donos.'],
      ['O Sigo tem pareamento de vídeo aleatório?', 'Não. O Sigo não pareia você ao acaso. Você vê perfis próximos, começa com uma mensagem privada e as chamadas só acontecem de um chat existente com acordo dos dois.'],
      ['O Sigo é grátis como o Azar?', 'O Sigo é grátis para baixar, navegar e enviar mensagens; moedas são opcionais para presentes e extras, e algumas chamadas podem mostrar uma tarifa por minuto em moedas antes de conectar. Confira a ficha oficial do Azar para os preços dele.'],
    ]
  ),
  page('pt', 'vsOmetv', 'sigo-vs-ometv',
    'Sigo vs OmeTV: chat por perfis ou câmera aleatória?',
    'Sigo vs OmeTV: o OmeTV é conhecido pela conversa de vídeo aleatória com estranhos; o Sigo é privado, por perfis próximos, para adultos 18+ com chamadas consentidas. Sem afiliação.',
    'Sigo vs OmeTV: roleta de câmera aleatória ou chat privado primeiro?',
    'O OmeTV costuma ser associado a apertar um botão e encontrar uma pessoa aleatória na câmera. O Sigo faz o oposto: você vê um perfil adulto próximo, envia uma mensagem privada e só inicia uma chamada se as duas pessoas concordarem.',
    [
      ['Pelo que o OmeTV é conhecido', 'O OmeTV é um serviço de videochat associado a encontros de vídeo aleatórios um a um entre estranhos, com controles de pular/próximo. Recursos e disponibilidade variam por país e loja; confira as páginas oficiais do OmeTV para detalhes atuais. O Sigo não é afiliado ao OmeTV.'],
      ['Como o Sigo funciona', 'O Sigo prioriza o chat e é só para adultos 18+. Você descobre perfis próximos por distância aproximada, lê um pouco antes de escrever e mantém a conversa privada. Chamadas de voz e vídeo só começam dentro de um chat existente quando ambos aceitam, e a tradução no chat ajuda quando os idiomas diferem. Sem câmera automática, sem roleta e sem sala pública.'],
      ['Segurança e ritmo', 'Se você quer surpresa instantânea, um serviço de vídeo aleatório combina com isso. Se quer saber com quem fala e controlar quando a câmera liga, o Sigo foi feito para isso. Em ambos os casos mantenha endereço exato, trabalho e dados de pagamento privados, e denuncie quem pressionar por dinheiro, fotos ou contato fora do app.'],
    ],
    [
      ['O Sigo é uma alternativa ao OmeTV?', 'O Sigo é uma alternativa para quem quer conversa privada por perfis em vez de roleta de câmera aleatória. É um app separado da LitxTech e não é afiliado ao OmeTV.'],
      ['O Sigo me troca automaticamente para um estranho aleatório?', 'Não. Não há pareamento aleatório. Você escolhe um perfil próximo, começa com uma mensagem e decidem juntos se vão ligar.'],
      ['As chamadas no Sigo são automáticas?', 'Não. As chamadas são opcionais e só começam de um chat existente depois que os dois aceitam. Você pode recusar qualquer pedido e ficar no texto.'],
    ]
  ),
  page('fr', 'vsAzar', 'sigo-vs-azar',
    'Sigo vs Azar : chat privé et appariement aléatoire comparés',
    'Sigo vs Azar : Azar est connu pour son appariement aléatoire vidéo et voix ; Sigo est une app de chat privé par profils proches pour adultes 18+ avec appels consentis. Sans affiliation.',
    'Sigo vs Azar : deux façons différentes de rencontrer quelqu’un en ligne.',
    'Les deux apps s’adressent aux adultes qui veulent rencontrer des gens, mais partent d’idées opposées. Azar tourne autour de l’appariement aléatoire et de fonctions sociales en direct ; Sigo commence par un profil proche et un message privé. Comparaison neutre ci-dessous.',
    [
      ['Ce qui caractérise Azar', 'Azar est une app de découverte sociale associée à l’appariement aléatoire vidéo et voix, aux filtres et aux conversations en direct. Ses fonctions et tarifs évoluent : consultez sa fiche officielle en magasin pour les détails actuels. Sigo n’est pas affiliée à Azar et n’utilise ni son logo ni son contenu.'],
      ['En quoi Sigo diffère', 'Sigo n’a pas de roulette aléatoire. Vous parcourez des profils adultes proches par distance approximative, en ouvrez un et envoyez un message privé ; les appels vocaux ou vidéo ne démarrent que depuis un chat existant si les deux acceptent. Les messages peuvent être traduits dans le chat et il n’y a ni fil public, ni salle en direct, ni diffusion de groupe.'],
      ['Lequel choisir ?', 'Choisissez Azar si vous voulez précisément un appariement aléatoire instantané et ses formats en direct. Choisissez Sigo si vous préférez un rythme par profils, une conversation privée en tête-à-tête, la découverte proche par distance approximative et des appels avec consentement. Les deux sont des espaces 18+ ; n’envoyez jamais d’argent et ne partagez pas votre position exacte avec une nouvelle connaissance.'],
    ],
    [
      ['Sigo et Azar appartiennent-ils à la même société ?', 'Non. Sigo est une app indépendante de LitxTech et n’est pas affiliée à Azar. Les noms et marques appartiennent à leurs propriétaires.'],
      ['Sigo propose-t-il un appariement vidéo aléatoire ?', 'Non. Sigo ne vous apparie pas au hasard. Vous voyez des profils proches, commencez par un message privé et les appels n’ont lieu que depuis un chat existant avec l’accord des deux.'],
      ['Sigo est-il gratuit comme Azar ?', 'Sigo est gratuit à télécharger, parcourir et pour envoyer des messages ; les pièces sont facultatives pour les cadeaux et extras, et certains appels peuvent afficher un tarif par minute en pièces avant connexion. Consultez la fiche officielle d’Azar pour ses tarifs.'],
    ]
  ),
  page('fr', 'vsOmetv', 'sigo-vs-ometv',
    'Sigo vs OmeTV : chat par profils ou caméra aléatoire ?',
    'Sigo vs OmeTV : OmeTV est connu pour le chat vidéo aléatoire avec des inconnus ; Sigo est une app privée par profils proches pour adultes 18+ avec appels consentis. Sans affiliation.',
    'Sigo vs OmeTV : roulette caméra aléatoire ou chat privé d’abord ?',
    'OmeTV est souvent associé à un bouton sur lequel on appuie pour rencontrer une personne au hasard face caméra. Sigo fait l’inverse : vous voyez un profil adulte proche, envoyez un message privé et ne lancez un appel que si les deux personnes sont d’accord.',
    [
      ['Ce qui caractérise OmeTV', 'OmeTV est un service de chat vidéo associé à des rencontres vidéo aléatoires en tête-à-tête entre inconnus, avec des commandes passer/suivant immédiates. Ses fonctions et sa disponibilité varient selon le pays et la boutique ; consultez ses pages officielles pour les détails actuels. Sigo n’est pas affiliée à OmeTV.'],
      ['Comment Sigo fonctionne à la place', 'Sigo privilégie le chat et s’adresse aux adultes 18+. Vous découvrez des profils proches par distance approximative, lisez un peu avant d’écrire et gardez la conversation privée. Les appels vocaux et vidéo ne démarrent que dans un chat existant quand les deux acceptent, et la traduction dans le chat aide si les langues diffèrent. Pas de caméra automatique, pas de roulette, pas de salon public.'],
      ['Sécurité et rythme', 'Si vous voulez une surprise instantanée, un service vidéo aléatoire correspond à cette envie. Si vous voulez savoir à qui vous écrivez et maîtriser le moment où la caméra s’allume, Sigo est faite pour cela. Dans les deux cas, gardez adresse exacte, travail et coordonnées de paiement privés, et signalez toute pression pour de l’argent, des photos ou un contact hors app.'],
    ],
    [
      ['Sigo est-il une alternative à OmeTV ?', 'Sigo est une alternative pour ceux qui veulent une conversation privée par profils plutôt qu’une roulette caméra aléatoire. C’est une app distincte de LitxTech, non affiliée à OmeTV.'],
      ['Sigo me bascule-t-il automatiquement sur un inconnu ?', 'Non. Il n’y a pas d’appariement aléatoire. Vous choisissez un profil proche, commencez par un message et décidez ensemble d’appeler ou non.'],
      ['Les appels sur Sigo sont-ils automatiques ?', 'Non. Les appels sont facultatifs et ne démarrent que depuis un chat existant après accord des deux. Vous pouvez refuser toute demande et rester par écrit.'],
    ]
  ),
  page('de', 'vsAzar', 'sigo-vs-azar',
    'Sigo vs Azar: privater Chat und Zufalls-Matching im Vergleich',
    'Sigo vs Azar: Azar ist für zufälliges Video- und Voice-Matching bekannt; Sigo ist eine profilorientierte Privatchat-App für Erwachsene in der Nähe (18+) mit Zustimmung. Nicht verbunden.',
    'Sigo vs Azar: zwei verschiedene Wege, jemanden online kennenzulernen.',
    'Beide Apps sind für Erwachsene, die Leute kennenlernen wollen, starten aber gegensätzlich. Azar dreht sich um Zufalls-Matching und Live-Sozialfunktionen; Sigo beginnt mit einem nahen Profil und einer privaten Nachricht. Hier der neutrale Vergleich.',
    [
      ['Wofür Azar bekannt ist', 'Azar ist eine Social-Discovery-App, die mit zufälligem Video- und Voice-Matching, Filtern und lockeren Live-Gesprächen verbunden wird. Funktionen und Preise ändern sich, prüfe daher den offiziellen Store-Eintrag von Azar für aktuelle Details. Sigo ist nicht mit Azar verbunden und nutzt weder Logo noch Inhalte.'],
      ['Wie Sigo sich unterscheidet', 'Sigo hat keine Zufalls-Roulette. Du browst nahe Erwachsenenprofile nach ungefährer Entfernung, öffnest eines und sendest eine private Nachricht; Sprach- oder Videoanrufe starten nur aus einem bestehenden Chat, wenn beide zustimmen. Nachrichten können im Chat übersetzt werden, und es gibt einen optionalen Feed sowie optionale Live-Räume und Gruppen-Broadcasts.'],
      ['Welche ist die richtige?', 'Wähle Azar, wenn du genau instantanes Zufalls-Matching und dessen Live-Formate willst. Wähle Sigo, wenn du ein profilorientiertes Tempo, private Eins-zu-eins-Gespräche, Entdeckung in der Nähe per ungefährer Entfernung und Anrufe mit Zustimmung bevorzugst. Beides sind 18+-Räume; sende nie Geld und teile deine genaue Adresse nicht mit neuen Bekanntschaften.'],
    ],
    [
      ['Gehören Sigo und Azar zur selben Firma?', 'Nein. Sigo ist eine unabhängige App von LitxTech und nicht mit Azar verbunden. Namen und Marken gehören ihren jeweiligen Inhabern.'],
      ['Hat Sigo zufälliges Video-Matching?', 'Nein. Sigo paart dich nicht zufällig. Du siehst nahe Profile, beginnst mit einer privaten Nachricht und Anrufe entstehen nur aus einem bestehenden Chat mit Zustimmung beider.'],
      ['Ist Sigo gratis wie Azar?', 'Sigo ist kostenlos zum Herunterladen, Browsen und Nachrichten senden; Coins sind optional für Geschenke und Extras, und manche Anrufe zeigen vor dem Verbinden einen Minutenpreis in Coins. Prüfe den offiziellen Azar-Eintrag für dessen Preise.'],
    ]
  ),
  page('de', 'vsOmetv', 'sigo-vs-ometv',
    'Sigo vs OmeTV: Profil-Chat oder zufällige Videokamera?',
    'Sigo vs OmeTV: OmeTV ist für zufälligen Videochat mit Fremden bekannt; Sigo ist eine private, profilorientierte App für Erwachsene in der Nähe (18+) mit Zustimmung. Nicht verbunden.',
    'Sigo vs OmeTV: zufällige Kamera-Roulette oder erst privater Chat?',
    'OmeTV wird oft mit einem Knopfdruck verbunden, nach dem man zufällig jemandem vor die Kamera gerät. Sigo macht das Gegenteil: Du siehst ein nahes Erwachsenenprofil, sendest eine private Nachricht und startest nur einen Anruf, wenn beide zustimmen.',
    [
      ['Wofür OmeTV bekannt ist', 'OmeTV ist ein Videochat-Dienst, der mit zufälligen Eins-zu-eins-Videobegegnungen zwischen Fremden und sofortigem Überspringen verbunden wird. Funktionen und Verfügbarkeit variieren je nach Land und Store; prüfe die offiziellen OmeTV-Seiten für aktuelle Details. Sigo ist nicht mit OmeTV verbunden.'],
      ['Wie Sigo stattdessen funktioniert', 'Sigo ist chat-first und nur für Erwachsene ab 18. Du entdeckst nahe Profile nach ungefährer Entfernung, liest etwas vor dem Schreiben und hältst das Gespräch privat. Sprach- und Videoanrufe starten nur innerhalb eines bestehenden Chats, wenn beide zustimmen, und die Chat-Übersetzung hilft bei verschiedenen Sprachen. Keine automatische Kamera, keine Roulette und kein öffentlicher Raum.'],
      ['Sicherheit und Tempo', 'Wenn du sofortige Überraschung willst, passt ein Zufalls-Videodienst dazu. Wenn du wissen willst, wem du schreibst, und steuern möchtest, wann die Kamera angeht, ist Sigo dafür gebaut. Halte in beiden Fällen genaue Adresse, Arbeitsplatz und Zahlungsdaten privat und melde jeden, der wegen Geld, Fotos oder Kontakt außerhalb der App drängt.'],
    ],
    [
      ['Ist Sigo eine OmeTV-Alternative?', 'Sigo ist eine Alternative für alle, die private, profilorientierte Gespräche statt zufälliger Kamera-Roulette wollen. Es ist eine separate App von LitxTech und nicht mit OmeTV verbunden.'],
      ['Wechselt Sigo mich automatisch zu einem zufälligen Fremden?', 'Nein. Es gibt kein Zufalls-Matching. Du wählst ein nahes Profil, beginnst mit einer Nachricht und entscheidet gemeinsam, ob ihr anruft.'],
      ['Sind Anrufe auf Sigo automatisch?', 'Nein. Anrufe sind optional und starten nur aus einem bestehenden Chat, nachdem beide zugestimmt haben. Du kannst jede Anfrage ablehnen und im Text bleiben.'],
    ]
  ),
  page('ru', 'vsAzar', 'sigo-protiv-azar',
    'Sigo или Azar: сравнение приватного чата и случайного подбора',
    'Sigo или Azar? Azar известен случайным подбором по видео и голосу, а Sigo — приватным чатом по анкетам взрослых рядом (18+) со звонками по согласию. Без связи.',
    'Sigo или Azar: два разных способа познакомиться онлайн.',
    'Оба приложения — для взрослых, которые хотят знакомиться, но начинают с противоположных принципов. Azar строится вокруг случайного подбора и живых соцфункций; Sigo начинается с анкеты рядом и личного сообщения. Ниже нейтральное сравнение.',
    [
      ['Чем известен Azar', 'Azar — приложение для социальных открытий, связанное со случайным подбором по видео и голосу, фильтрами и непринуждёнными прямыми разговорами. Функции и цены меняются, поэтому актуальные детали смотрите в официальной карточке Azar в магазине. Sigo не связан с Azar и не использует его логотип или контент.'],
      ['Чем отличается Sigo', 'В Sigo нет случайной рулетки. Вы смотрите анкеты взрослых рядом по примерному расстоянию, открываете одну и пишете личное сообщение; голосовые и видеозвонки начинаются только из существующего чата при согласии обоих. Сообщения можно переводить в чате, а публичной ленты, прямых комнат и групповых трансляций нет.'],
      ['Что выбрать?', 'Выбирайте Azar, если хотите именно мгновенный случайный подбор и его живые форматы. Выбирайте Sigo, если предпочитаете темп по анкетам, приватный разговор один на один, поиск рядом по примерному расстоянию и звонки с согласия. Оба пространства 18+; никогда не переводите деньги и не делитесь точным адресом с новым знакомым.'],
    ],
    [
      ['Sigo и Azar — одна компания?', 'Нет. Sigo — независимое приложение от LitxTech, не связанное с Azar. Названия и торговые марки принадлежат их владельцам.'],
      ['Есть ли в Sigo случайный видеоподбор?', 'Нет. Sigo не подбирает вас случайно. Вы смотрите анкеты рядом, начинаете с личного сообщения, а звонки происходят только из существующего чата по согласию обоих.'],
      ['Sigo бесплатный, как Azar?', 'Sigo бесплатен для скачивания, просмотра и сообщений; монеты необязательны для подарков и дополнений, а у некоторых звонков до соединения может показываться цена за минуту в монетах. Цены Azar смотрите в его официальной карточке.'],
    ]
  ),
  page('ru', 'vsOmetv', 'sigo-protiv-ometv',
    'Sigo или OmeTV: чат по анкетам или случайная камера?',
    'Sigo или OmeTV? OmeTV известен случайным видеочатом с незнакомцами, а Sigo — приватное приложение по анкетам взрослых рядом (18+) со звонками по согласию. Без связи.',
    'Sigo или OmeTV: случайная камера или сначала приватный чат?',
    'OmeTV обычно ассоциируется с нажатием кнопки и встречей со случайным человеком перед камерой. Sigo делает наоборот: вы видите анкету взрослого рядом, отправляете личное сообщение и начинаете звонок только при согласии обоих.',
    [
      ['Чем известен OmeTV', 'OmeTV — сервис видеочата, связанный со случайными видео-встречами один на один между незнакомцами и мгновенным пропуском. Функции и доступность зависят от страны и магазина; актуальные детали смотрите на официальных страницах OmeTV. Sigo не связан с OmeTV.'],
      ['Как работает Sigo', 'Sigo делает ставку на чат и предназначен для взрослых 18+. Вы находите анкеты рядом по примерному расстоянию, немного читаете перед письмом и сохраняете разговор приватным. Голосовые и видеозвонки начинаются только внутри существующего чата при согласии обоих, а перевод в чате помогает при разных языках. Автоматической камеры, рулетки и публичных комнат нет.'],
      ['Безопасность и темп', 'Если нужна мгновенная неожиданность, случайный видеосервис подходит под это настроение. Если важно знать, кому пишете, и контролировать момент включения камеры, Sigo создан для этого. В любом случае держите в тайне точный адрес, работу и платёжные данные и жалуйтесь на любого, кто давит из-за денег, фото или связи вне приложения.'],
    ],
    [
      ['Sigo — альтернатива OmeTV?', 'Sigo — альтернатива для тех, кто хочет приватный разговор по анкетам вместо случайной камеры-рулетки. Это отдельное приложение LitxTech, не связанное с OmeTV.'],
      ['Sigo автоматически переключает на случайного незнакомца?', 'Нет. Случайного подбора нет. Вы выбираете анкету рядом, начинаете с сообщения и вместе решаете, звонить ли.'],
      ['Звонки в Sigo автоматические?', 'Нет. Звонки необязательны и начинаются только из существующего чата после согласия обоих. Вы можете отклонить любую просьбу и остаться в тексте.'],
    ]
  ),
  page('hi', 'vsAzar', 'sigo-ya-azar',
    'Sigo या Azar? प्राइवेट चैट और रैंडम मैचिंग की तुलना',
    'Sigo या Azar? Azar रैंडम वीडियो और वॉइस मैचिंग के लिए जाना जाता है, जबकि Sigo आसपास के 18+ वयस्कों के लिए प्रोफ़ाइल-आधारित प्राइवेट चैट और सहमति वाले कॉल देता है। कोई संबंध नहीं।',
    'Sigo या Azar? ऑनलाइन मिलने के दो अलग तरीके।',
    'दोनों ऐप उन वयस्कों के लिए हैं जो लोगों से मिलना चाहते हैं, पर शुरुआत उलटी है। Azar रैंडम मैचिंग और लाइव सोशल फ़ीचर पर केंद्रित है; Sigo पास की प्रोफ़ाइल और प्राइवेट संदेश से शुरू होता है। नीचे तटस्थ तुलना है।',
    [
      ['Azar किस लिए जाना जाता है?', 'Azar एक सोशल डिस्कवरी ऐप है जिसे रैंडम वीडियो व वॉइस मैचिंग, फ़िल्टर और हल्की लाइव बातचीत से जोड़ा जाता है। फ़ीचर और कीमतें बदलती रहती हैं, इसलिए वर्तमान विवरण के लिए Azar की आधिकारिक स्टोर लिस्टिंग देखें। Sigo का Azar से कोई संबंध नहीं है और वह उसका लोगो या सामग्री उपयोग नहीं करता।'],
      ['Sigo कैसे अलग है?', 'Sigo में रैंडम रूलेट नहीं है। आप आसपास की वयस्क प्रोफ़ाइल अनुमानित दूरी से देखते हैं, एक खोलते हैं और प्राइवेट मैसेज भेजते हैं; वॉइस या वीडियो कॉल केवल मौजूदा चैट से और दोनों की सहमति पर शुरू होते हैं। संदेश चैट में अनुवाद किए जा सकते हैं, और पब्लिक फ़ीड, लाइव रूम या ग्रुप प्रसारण नहीं है।'],
      ['किसे चुनें?', 'अगर आपको तुरंत रैंडम मैचिंग और उसके लाइव फ़ॉर्मैट चाहिए तो Azar चुनें। अगर प्रोफ़ाइल-आधारित रफ़्तार, प्राइवेट वन-टू-वन बातचीत, अनुमानित दूरी से पास की खोज और सहमति वाले कॉल चाहिए तो Sigo चुनें। दोनों 18+ स्थान हैं; नए परिचय को कभी पैसे न भेजें और सटीक लोकेशन साझा न करें।'],
    ],
    [
      ['क्या Sigo और Azar एक ही कंपनी हैं?', 'नहीं। Sigo, LitxTech का स्वतंत्र ऐप है और Azar से जुड़ा नहीं है। नाम व ट्रेडमार्क अपने-अपने मालिकों के हैं।'],
      ['क्या Sigo में रैंडम वीडियो मैचिंग है?', 'नहीं। Sigo आपको बेतरतीब नहीं जोड़ता। आप पास की प्रोफ़ाइल देखते हैं, प्राइवेट मैसेज से शुरू करते हैं और कॉल मौजूदा चैट से दोनों की सहमति पर ही होती है।'],
      ['क्या Sigo, Azar की तरह मुफ़्त है?', 'Sigo डाउनलोड, ब्राउज़ और मैसेज के लिए मुफ़्त है; सिक्के उपहार और अतिरिक्त सुविधाओं के लिए वैकल्पिक हैं और कुछ कॉल कनेक्ट होने से पहले प्रति मिनट सिक्कों की दर दिखा सकते हैं। Azar की कीमतों के लिए उसकी आधिकारिक लिस्टिंग देखें।'],
    ]
  ),
  page('hi', 'vsOmetv', 'sigo-ya-ometv',
    'Sigo या OmeTV? प्रोफ़ाइल चैट या रैंडम कैमरा?',
    'Sigo या OmeTV? OmeTV रैंडम वीडियो चैट के लिए जाना जाता है, जबकि Sigo आसपास के 18+ वयस्कों के लिए प्राइवेट, प्रोफ़ाइल-आधारित ऐप और सहमति वाले कॉल देता है। कोई संबंध नहीं।',
    'Sigo या OmeTV: रैंडम कैमरा रूलेट या पहले प्राइवेट चैट?',
    'OmeTV आमतौर पर बटन दबाकर कैमरे पर अजनबी से मिलने से जुड़ा है। Sigo उल्टा करता है: आप पास की वयस्क प्रोफ़ाइल देखते हैं, प्राइवेट संदेश भेजते हैं और कॉल तभी शुरू करते हैं जब दोनों राज़ी हों।',
    [
      ['OmeTV किस लिए जाना जाता है?', 'OmeTV एक वीडियो चैट सेवा है जिसे अजनबियों के बीच रैंडम वन-टू-वन वीडियो मुलाकातों और तुरंत स्किप/नेक्स्ट से जोड़ा जाता है। इसके फ़ीचर और उपलब्धता देश व स्टोर के अनुसार बदलती है; वर्तमान विवरण के लिए OmeTV के आधिकारिक पृष्ठ देखें। Sigo का OmeTV से कोई संबंध नहीं है।'],
      ['Sigo इसके बजाय कैसे काम करता है?', 'Sigo चैट-फ़र्स्ट है और केवल 18+ वयस्कों के लिए। आप पास की प्रोफ़ाइल अनुमानित दूरी से खोजते हैं, लिखने से पहले थोड़ा पढ़ते हैं और बातचीत प्राइवेट रखते हैं। वॉइस व वीडियो कॉल मौजूदा चैट के अंदर से दोनों की सहमति पर ही शुरू होते हैं, और भाषा अलग होने पर चैट अनुवाद मदद करता है। कोई ऑटोमैटिक कैमरा, रूलेट या पब्लिक रूम नहीं।'],
      ['सुरक्षा और रफ़्तार', 'तुरंत सरप्राइज़ चाहिए तो रैंडम वीडियो सेवा उस मूड के लिए है। अगर आप जानना चाहते हैं कि किसे लिख रहे हैं और कैमरा कब खुलेगा यह नियंत्रित करना चाहते हैं, तो Sigo उसी के लिए बना है। दोनों में सटीक पता, कार्यस्थल और भुगतान विवरण निजी रखें और पैसे, फ़ोटो या ऐप के बाहर संपर्क का दबाव डालने वाले को रिपोर्ट करें।'],
    ],
    [
      ['क्या Sigo, OmeTV का विकल्प है?', 'Sigo उन लोगों के लिए विकल्प है जो रैंडम कैमरा रूलेट के बजाय प्राइवेट, प्रोफ़ाइल-आधारित बातचीत चाहते हैं। यह LitxTech का अलग ऐप है और OmeTV से जुड़ा नहीं है।'],
      ['क्या Sigo मुझे अपने आप किसी रैंडम अजनबी से जोड़ता है?', 'नहीं। रैंडम पेयरिंग नहीं है। आप पास की प्रोफ़ाइल चुनते हैं, संदेश से शुरू करते हैं और मिलकर तय करते हैं कि कॉल करना है या नहीं।'],
      ['क्या Sigo पर कॉल अपने आप होती हैं?', 'नहीं। कॉल वैकल्पिक हैं और मौजूदा चैट से दोनों की सहमति के बाद ही शुरू होती हैं। आप कोई भी अनुरोध अस्वीकार कर टेक्स्ट पर रह सकते हैं।'],
    ]
  ),
  page('id', 'vsAzar', 'sigo-vs-azar',
    'Sigo vs Azar: chat privat dan pencocokan acak dibandingkan',
    'Sigo vs Azar: Azar dikenal dengan pencocokan video dan suara acak; Sigo adalah chat privat berbasis profil untuk dewasa terdekat 18+ dengan panggilan persetujuan. Tidak berafiliasi.',
    'Sigo vs Azar: dua cara berbeda mengenal seseorang online.',
    'Kedua aplikasi untuk dewasa yang ingin mengenal orang, tetapi mulai dari gagasan berlawanan. Azar berpusat pada pencocokan acak dan fitur sosial langsung; Sigo dimulai dari profil terdekat dan pesan privat. Berikut perbandingan netral.',
    [
      ['Apa yang membuat Azar dikenal', 'Azar adalah aplikasi penemuan sosial yang dikaitkan dengan pencocokan video dan suara acak, filter, dan obrolan langsung santai. Fitur dan harga bisa berubah, jadi periksa halaman toko resmi Azar untuk detail terkini. Sigo tidak berafiliasi dengan Azar dan tidak memakai logo atau kontennya.'],
      ['Bedanya Sigo', 'Sigo tidak memiliki rolet acak. Anda melihat profil dewasa terdekat berdasarkan jarak perkiraan, membuka satu, dan mengirim pesan privat; panggilan suara atau video hanya dimulai dari chat yang ada saat keduanya setuju. Pesan dapat diterjemahkan di chat, dan feed bersifat opsional, ruang langsung, atau siaran grup.'],
      ['Mana yang dipilih?', 'Pilih Azar jika Anda memang ingin pencocokan acak instan dan format langsungnya. Pilih Sigo jika Anda lebih suka ritme berbasis profil, percakapan privat satu lawan satu, penemuan terdekat berdasarkan jarak perkiraan, dan panggilan dengan persetujuan. Keduanya ruang 18+; jangan pernah mengirim uang atau membagikan lokasi tepat kepada kenalan baru.'],
    ],
    [
      ['Apakah Sigo dan Azar perusahaan yang sama?', 'Tidak. Sigo adalah aplikasi independen dari LitxTech dan tidak berafiliasi dengan Azar. Nama dan merek milik pemiliknya masing-masing.'],
      ['Apakah Sigo memiliki pencocokan video acak?', 'Tidak. Sigo tidak memasangkan Anda secara acak. Anda melihat profil terdekat, mulai dengan pesan privat, dan panggilan hanya terjadi dari chat yang ada dengan persetujuan keduanya.'],
      ['Apakah Sigo gratis seperti Azar?', 'Sigo gratis untuk diunduh, dijelajahi, dan dikirimi pesan; koin opsional untuk hadiah dan tambahan, dan beberapa panggilan dapat menampilkan tarif per menit dalam koin sebelum tersambung. Periksa halaman resmi Azar untuk harganya sendiri.'],
    ]
  ),
  page('id', 'vsOmetv', 'sigo-vs-ometv',
    'Sigo vs OmeTV: chat berbasis profil atau kamera acak?',
    'Sigo vs OmeTV: OmeTV dikenal dengan video chat acak orang asing; Sigo adalah chat privat berbasis profil untuk dewasa terdekat 18+ dengan panggilan persetujuan. Tidak berafiliasi.',
    'Sigo vs OmeTV: rolet kamera acak atau chat privat dulu?',
    'OmeTV biasanya dikaitkan dengan menekan tombol lalu bertemu orang acak di kamera. Sigo melakukan sebaliknya: Anda melihat profil dewasa terdekat, mengirim pesan privat, dan hanya memulai panggilan bila keduanya setuju.',
    [
      ['Apa yang membuat OmeTV dikenal', 'OmeTV adalah layanan video chat yang dikaitkan dengan pertemuan video satu lawan satu acak antarorang asing, dengan kontrol lewati/berikutnya instan. Fitur dan ketersediaannya berbeda menurut negara dan halaman toko; periksa halaman resmi OmeTV untuk detail terkini. Sigo tidak berafiliasi dengan OmeTV.'],
      ['Cara Sigo bekerja', 'Sigo mengutamakan chat dan hanya untuk dewasa 18+. Anda menemukan profil terdekat berdasarkan jarak perkiraan, membaca sedikit sebelum menulis, dan menjaga percakapan tetap privat. Panggilan suara dan video hanya dimulai di dalam chat yang ada saat keduanya menerima, dan terjemahan di chat membantu bila bahasa berbeda. Tanpa kamera otomatis, rolet, atau ruang publik.'],
      ['Keamanan dan tempo', 'Jika Anda ingin kejutan instan, layanan video acak cocok dengan suasana itu. Jika Anda ingin tahu kepada siapa menulis dan mengatur kapan kamera menyala, Sigo dibuat untuk itu. Dalam kedua kasus, rahasiakan alamat tepat, tempat kerja, dan data pembayaran, serta laporkan siapa pun yang menekan untuk uang, foto, atau kontak di luar aplikasi.'],
    ],
    [
      ['Apakah Sigo alternatif OmeTV?', 'Sigo adalah alternatif bagi yang menginginkan percakapan privat berbasis profil daripada rolet kamera acak. Ini aplikasi terpisah dari LitxTech dan tidak berafiliasi dengan OmeTV.'],
      ['Apakah Sigo memindahkan saya otomatis ke orang asing acak?', 'Tidak. Tidak ada pencocokan acak. Anda memilih profil terdekat, mulai dengan pesan, dan kalian memutuskan bersama apakah menelepon.'],
      ['Apakah panggilan di Sigo otomatis?', 'Tidak. Panggilan opsional dan hanya dimulai dari chat yang ada setelah kedua orang menerima. Anda dapat menolak permintaan apa pun dan tetap di teks.'],
    ]
  ),
  page('th', 'vsAzar', 'sigo-vs-azar',
    'Sigo vs Azar: เปรียบเทียบแชทส่วนตัวกับการจับคู่แบบสุ่ม',
    'Sigo vs Azar: Azar ขึ้นชื่อเรื่องการจับคู่วิดีโอและเสียงแบบสุ่ม ส่วน Sigo เป็นแอปแชทส่วนตัวที่เริ่มจากโปรไฟล์ใกล้เคียงสำหรับผู้ใหญ่ 18+ และคอลเมื่อได้รับความยินยอม ไม่มีความเกี่ยวข้อง',
    'Sigo หรือ Azar: สองวิธีที่ต่างกันในการทำความรู้จักออนไลน์',
    'ทั้งสองแอปมีไว้ให้ผู้ใหญ่ที่อยากรู้จักผู้คน แต่เริ่มจากแนวคิดตรงข้าม Azar เน้นการจับคู่สุ่มและฟีเจอร์สังคมสด ส่วน Sigo เริ่มจากโปรไฟล์ใกล้เคียงและข้อความส่วนตัว ด้านล่างคือการเปรียบเทียบอย่างเป็นกลาง',
    [
      ['Azar ขึ้นชื่อเรื่องอะไร', 'Azar เป็นแอปค้นพบทางสังคมที่เชื่อมโยงกับการจับคู่วิดีโอและเสียงแบบสุ่ม ตัวกรอง และการสนทนาสดแบบสบาย ๆ ฟีเจอร์และราคาอาจเปลี่ยนได้ โปรดดูหน้าร้านอย่างเป็นทางการของ Azar สำหรับรายละเอียดล่าสุด Sigo ไม่มีความเกี่ยวข้องกับ Azar และไม่ใช้โลโก้หรือเนื้อหาของ Azar'],
      ['Sigo ต่างอย่างไร', 'Sigo ไม่มีรูเล็ตสุ่ม คุณดูโปรไฟล์ผู้ใหญ่ใกล้เคียงตามระยะทางโดยประมาณ เปิดหนึ่งโปรไฟล์ แล้วส่งข้อความส่วนตัว เสียงหรือวิดีโอคอลเริ่มจากแชทที่มีอยู่เฉพาะเมื่อทั้งสองฝ่ายตกลง ข้อความแปลในแชทได้ และฟีดสาธารณะเลือกได้ ห้องไลฟ์ หรือการออกอากาศกลุ่ม'],
      ['ควรเลือกอันไหน', 'เลือก Azar หากคุณต้องการการจับคู่สุ่มทันทีและรูปแบบไลฟ์ของมันโดยเฉพาะ เลือก Sigo หากคุณชอบจังหวะที่เริ่มจากโปรไฟล์ การคุยส่วนตัวหนึ่งต่อหนึ่ง การค้นพบใกล้เคียงตามระยะทางโดยประมาณ และคอลที่ต้องได้รับความยินยอม ทั้งสองเป็นพื้นที่ 18+ อย่าส่งเงินหรือแชร์ตำแหน่งจริงกับคนที่เพิ่งรู้จัก'],
    ],
    [
      ['Sigo กับ Azar เป็นบริษัทเดียวกันไหม', 'ไม่ Sigo เป็นแอปอิสระของ LitxTech และไม่เกี่ยวข้องกับ Azar ชื่อและเครื่องหมายการค้าเป็นของเจ้าของแต่ละราย'],
      ['Sigo มีการจับคู่วิดีโอแบบสุ่มไหม', 'ไม่ Sigo ไม่จับคู่คุณแบบสุ่ม คุณดูโปรไฟล์ใกล้เคียง เริ่มด้วยข้อความส่วนตัว และการโทรเกิดจากแชทที่มีอยู่เมื่อทั้งสองฝ่ายตกลง'],
      ['Sigo ฟรีเหมือน Azar ไหม', 'Sigo ฟรีสำหรับดาวน์โหลด เรียกดู และส่งข้อความ เหรียญเป็นทางเลือกสำหรับของขวัญและฟีเจอร์เสริม และบางคอลอาจแสดงอัตราเหรียญต่อนาทีก่อนเชื่อมต่อ ดูหน้าร้านอย่างเป็นทางการของ Azar สำหรับราคาของ Azar เอง'],
    ]
  ),
  page('th', 'vsOmetv', 'sigo-vs-ometv',
    'Sigo vs OmeTV: แชทตามโปรไฟล์หรือกล้องสุ่ม?',
    'Sigo vs OmeTV: OmeTV ขึ้นชื่อเรื่องวิดีโอแชทสุ่มกับคนแปลกหน้า ส่วน Sigo เป็นแอปส่วนตัวที่เริ่มจากโปรไฟล์ใกล้เคียงสำหรับผู้ใหญ่ 18+ และคอลเมื่อได้รับความยินยอม ไม่มีความเกี่ยวข้อง',
    'Sigo หรือ OmeTV: รูเล็ตกล้องสุ่มหรือคุยส่วนตัวก่อน?',
    'OmeTV มักเชื่อมโยงกับการกดปุ่มแล้วเจอคนสุ่มหน้ากล้อง Sigo ทำตรงกันข้าม คุณเห็นโปรไฟล์ผู้ใหญ่ใกล้เคียง ส่งข้อความส่วนตัว และเริ่มคอลเฉพาะเมื่อทั้งสองฝ่ายตกลง',
    [
      ['OmeTV ขึ้นชื่อเรื่องอะไร', 'OmeTV เป็นบริการวิดีโอแชทที่เชื่อมโยงกับการพบกันทางวิดีโอแบบหนึ่งต่อหนึ่งสุ่มระหว่างคนแปลกหน้า พร้อมปุ่มข้าม/ถัดไปทันที ฟีเจอร์และความพร้อมใช้งานแตกต่างตามประเทศและหน้าร้าน โปรดดูหน้าอย่างเป็นทางการของ OmeTV สำหรับรายละเอียดล่าสุด Sigo ไม่มีความเกี่ยวข้องกับ OmeTV'],
      ['Sigo ทำงานอย่างไรแทน', 'Sigo เน้นแชทก่อนและสำหรับผู้ใหญ่อายุ 18 ปีขึ้นไป คุณค้นพบโปรไฟล์ใกล้เคียงตามระยะทางโดยประมาณ อ่านสักหน่อยก่อนเขียน และเก็บการสนทนาเป็นส่วนตัว วิดีโอและเสียงคอลเริ่มเฉพาะในแชทที่มีอยู่เมื่อทั้งสองฝ่ายยอมรับ และการแปลในแชทช่วยเมื่อภาษาต่างกัน ไม่มีกล้องอัตโนมัติ ไม่มีรูเล็ต และห้องสาธารณะเป็นเรื่องเลือกเอง'],
      ['ความปลอดภัยและจังหวะ', 'หากคุณต้องการความประหลาดใจทันที บริการวิดีโอสุ่มเหมาะกับอารมณ์นั้น หากอยากรู้ว่ากำลังคุยกับใครและควบคุมเวลากล้องเปิด Sigo สร้างมาเพื่อสิ่งนั้น ในทั้งสองกรณีเก็บที่อยู่จริง ที่ทำงาน และข้อมูลการชำระเงินเป็นความลับ และรายงานคนที่กดดันเรื่องเงิน รูป หรือการติดต่อนอกแอป'],
    ],
    [
      ['Sigo เป็นทางเลือกแทน OmeTV ไหม', 'Sigo เป็นทางเลือกสำหรับคนที่ต้องการการสนทนาส่วนตัวที่เริ่มจากโปรไฟล์มากกว่ารูเล็ตกล้องสุ่ม เป็นแอปแยกของ LitxTech และไม่เกี่ยวข้องกับ OmeTV'],
      ['Sigo เปลี่ยนฉันไปหาคนแปลกหน้าแบบสุ่มอัตโนมัติไหม', 'ไม่ ไม่มีการจับคู่แบบสุ่ม คุณเลือกโปรไฟล์ใกล้เคียง เริ่มด้วยข้อความ และตัดสินใจด้วยกันว่าจะโทรหรือไม่'],
      ['การโทรใน Sigo เป็นอัตโนมัติไหม', 'ไม่ การโทรเป็นทางเลือกและเริ่มจากแชทที่มีอยู่หลังทั้งสองฝ่ายยอมรับ คุณปฏิเสธคำขอใดก็ได้และคุยต่อด้วยข้อความ'],
    ]
  ),
  page('ja', 'vsAzar', 'sigo-to-azar-no-hikaku',
    'SigoとAzarの比較：非公開チャットとランダムマッチング',
    'SigoとAzarを比較。Azarはランダムなビデオ・音声マッチングで知られ、Sigoは近くの18歳以上の大人向けにプロフィール重視の非公開チャットと同意ベースの通話を提供します。提携関係はありません。',
    'SigoかAzarか：オンラインで知り合う2つの異なる方法。',
    'どちらも大人が人と出会うためのアプリですが、出発点は正反対です。Azarはランダムマッチングとライブ系のソーシャル機能が中心。Sigoは近くのプロフィールと非公開メッセージから始まります。以下は中立な比較です。',
    [
      ['Azarの特徴', 'Azarはランダムなビデオ・音声マッチング、フィルター、気軽なライブ会話で知られるソーシャルディスカバリーアプリです。機能と料金は変更されるため、最新情報はAzar公式のストアページをご確認ください。SigoはAzarと提携しておらず、ロゴやコンテンツも使用しません。'],
      ['Sigoとの違い', 'Sigoにランダムルーレットはありません。近くの大人のプロフィールをおおよその距離で見て、開いて非公開メッセージを送ります。音声・ビデオ通話は既存のチャット内から双方の同意があるときだけ始まります。チャット内翻訳に対応し、公開フィード、ライブ配信、グループ配信はありません。'],
      ['どちらを選ぶ？', '即時のランダムマッチングとライブ形式を求めるならAzarが合います。プロフィール重視のペース、非公開の1対1会話、おおよその距離による近くの探索、同意ベースの通話を好むならSigoが合います。どちらも18歳以上の空間です。新しい相手にお金を送ったり、正確な位置を共有したりしないでください。'],
    ],
    [
      ['SigoとAzarは同じ会社ですか？', 'いいえ。SigoはLitxTechの独立したアプリで、Azarとは提携していません。名称と商標は各所有者に帰属します。'],
      ['Sigoにランダムなビデオマッチングはありますか？', 'いいえ。Sigoはランダムに相手を選びません。近くのプロフィールを見て非公開メッセージで始め、通話は既存のチャットから双方の同意があるときだけ行われます。'],
      ['SigoはAzarのように無料ですか？', 'Sigoはダウンロード、閲覧、メッセージ送信が無料です。コインはギフトや追加機能のための任意で、一部の通話は接続前に1分あたりのコイン料金を表示することがあります。Azarの料金は公式ストアページで確認してください。'],
    ]
  ),
  page('ja', 'vsOmetv', 'sigo-to-ometv-no-hikaku',
    'SigoとOmeTVの比較：プロフィール重視かランダムカメラか',
    'SigoとOmeTVを比較。OmeTVは見知らぬ人とのランダムなビデオチャットで知られ、Sigoは近くの18歳以上の大人向けの非公開・プロフィール重視アプリで同意ベースの通話を提供します。提携関係はありません。',
    'SigoかOmeTVか：ランダムなカメラルーレットか、まず非公開チャットか。',
    'OmeTVはボタンを押してカメラ越しにランダムな人と出会うイメージが一般的です。Sigoは逆を行きます。近くの大人のプロフィールを見て非公開メッセージを送り、双方が同意したときだけ通話を始めます。',
    [
      ['OmeTVの特徴', 'OmeTVは見知らぬ人同士のランダムな1対1ビデオ会話と、即時のスキップ機能で知られるビデオチャットサービスです。機能と提供状況は国やストアにより異なるため、最新情報はOmeTV公式ページをご確認ください。SigoはOmeTVと提携していません。'],
      ['Sigoの仕組み', 'Sigoはチャット優先で18歳以上の大人専用です。近くのプロフィールをおおよその距離で見つけ、書く前に少し読み、会話を非公開に保ちます。音声・ビデオ通話は既存のチャット内から双方が承諾したときだけ始まり、言語が違えばチャット内翻訳が役立ちます。自動カメラ、ルーレット、公開ルームはありません。'],
      ['安全性とペース', '即時の驚きが欲しいならランダムビデオサービスが合います。誰に書いているか知り、カメラがいつオンになるかを自分で決めたいならSigoがそのために作られています。どちらでも正確な住所、勤務先、支払い情報は非公開にし、お金や写真、アプリ外の連絡を強要する相手は通報しましょう。'],
    ],
    [
      ['SigoはOmeTVの代替ですか？', 'Sigoはランダムなカメラルーレットより、プロフィール重視の非公開会話を求める人向けの代替です。LitxTechの別アプリで、OmeTVとは提携していません。'],
      ['Sigoは自動的にランダムな他人に切り替わりますか？', 'いいえ。ランダムマッチングはありません。近くのプロフィールを選び、メッセージで始め、通話するかどうかを一緒に決めます。'],
      ['Sigoの通話は自動ですか？', 'いいえ。通話は任意で、既存のチャットから双方が承諾した後にだけ始まります。いつでも断ってテキストのまま続けられます。'],
    ]
  ),
  page('ko', 'vsAzar', 'sigo-vs-azar',
    'Sigo vs Azar: 비공개 채팅과 무작위 매칭 비교',
    'Sigo vs Azar: Azar는 무작위 영상·음성 매칭으로 알려졌고, Sigo는 가까운 18세 이상 성인을 위한 프로필 중심 비공개 채팅과 동의 기반 통화를 제공합니다. 제휴 없음.',
    'Sigo냐 Azar냐: 온라인에서 만나는 두 가지 다른 방식.',
    '두 앱 모두 사람을 만나고 싶은 성인을 위한 것이지만 출발점은 정반대입니다. Azar는 무작위 매칭과 라이브 소셜 기능에 초점을 두고, Sigo는 가까운 프로필과 비공개 메시지에서 시작합니다. 아래는 중립적 비교입니다.',
    [
      ['Azar로 알려진 것', 'Azar는 무작위 영상·음성 매칭, 필터, 가벼운 라이브 대화와 연결되는 소셜 디스커버리 앱입니다. 기능과 가격은 바뀔 수 있으니 최신 정보는 Azar의 공식 스토어 페이지를 확인하세요. Sigo는 Azar와 제휴하지 않으며 로고나 콘텐츠를 사용하지 않습니다.'],
      ['Sigo는 어떻게 다른가', 'Sigo에는 무작위 룰렛이 없습니다. 가까운 성인 프로필을 대략적인 거리로 보고, 하나를 열어 비공개 메시지를 보냅니다. 음성·영상 통화는 기존 채팅에서 두 사람이 동의할 때만 시작됩니다. 메시지는 채팅에서 번역할 수 있고 공개 피드, 라이브 방, 그룹 방송은 없습니다.'],
      ['무엇을 고를까', '즉각적인 무작위 매칭과 라이브 형식을 원하면 Azar가 맞습니다. 프로필 중심의 속도, 비공개 1대1 대화, 대략적 거리 기반의 가까운 탐색, 동의 기반 통화를 원하면 Sigo가 맞습니다. 둘 다 18세 이상 공간입니다. 새로 만난 사람에게 돈을 보내거나 정확한 위치를 공유하지 마세요.'],
    ],
    [
      ['Sigo와 Azar는 같은 회사인가요?', '아니요. Sigo는 LitxTech의 독립 앱이며 Azar와 제휴하지 않습니다. 이름과 상표는 각 소유자에게 있습니다.'],
      ['Sigo에 무작위 영상 매칭이 있나요?', '없습니다. Sigo는 무작위로 연결하지 않습니다. 가까운 프로필을 보고 비공개 메시지로 시작하며, 통화는 기존 채팅에서 두 사람의 동의가 있을 때만 이루어집니다.'],
      ['Sigo도 Azar처럼 무료인가요?', 'Sigo는 다운로드, 탐색, 메시지 전송이 무료입니다. 코인은 선물과 추가 기능을 위한 선택이며, 일부 통화는 연결 전 분당 코인 요금을 표시할 수 있습니다. Azar의 가격은 공식 스토어 페이지를 확인하세요.'],
    ]
  ),
  page('ko', 'vsOmetv', 'sigo-vs-ometv',
    'Sigo vs OmeTV: 프로필 채팅 vs 무작위 카메라',
    'Sigo vs OmeTV: OmeTV는 낯선 사람과의 무작위 영상 채팅으로 알려졌고, Sigo는 가까운 18세 이상 성인을 위한 비공개 프로필 중심 앱으로 동의 기반 통화를 제공합니다. 제휴 없음.',
    'Sigo냐 OmeTV냐: 무작위 카메라 룰렛 또는 먼저 비공개 채팅?',
    'OmeTV는 보통 버튼을 눌러 카메라 앞에서 무작위 사람을 만나는 것으로 알려져 있습니다. Sigo는 반대입니다. 가까운 성인 프로필을 보고 비공개 메시지를 보내며, 두 사람이 동의할 때만 통화를 시작합니다.',
    [
      ['OmeTV로 알려진 것', 'OmeTV는 낯선 사람 간의 무작위 1대1 영상 만남과 즉시 건너뛰기 기능으로 알려진 영상 채팅 서비스입니다. 기능과 제공 여부는 국가와 스토어에 따라 다르니 최신 정보는 OmeTV 공식 페이지를 확인하세요. Sigo는 OmeTV와 제휴하지 않습니다.'],
      ['Sigo의 작동 방식', 'Sigo는 채팅 우선이며 18세 이상 성인 전용입니다. 가까운 프로필을 대략적인 거리로 찾고, 쓰기 전에 조금 읽고, 대화를 비공개로 유지합니다. 음성·영상 통화는 기존 채팅 안에서 두 사람이 수락할 때만 시작되며 언어가 다르면 채팅 번역이 도움이 됩니다. 자동 카메라, 룰렛, 공개 방은 없습니다.'],
      ['안전과 속도', '즉각적인 놀라움을 원하면 무작위 영상 서비스가 어울립니다. 누구에게 쓰는지 알고 카메라가 켜지는 시점을 조절하고 싶다면 Sigo가 그 용도입니다. 어느 쪽이든 정확한 주소, 직장, 결제 정보는 비공개로 두고 돈, 사진, 앱 밖 연락을 강요하는 사람은 신고하세요.'],
    ],
    [
      ['Sigo는 OmeTV의 대안인가요?', 'Sigo는 무작위 카메라 룰렛보다 프로필 중심의 비공개 대화를 원하는 사람을 위한 대안입니다. LitxTech의 별도 앱이며 OmeTV와 제휴하지 않습니다.'],
      ['Sigo가 나를 자동으로 무작위 낯선 사람에게 연결하나요?', '아니요. 무작위 매칭이 없습니다. 가까운 프로필을 고르고 메시지로 시작해 통화 여부를 함께 정합니다.'],
      ['Sigo의 통화는 자동인가요?', '아니요. 통화는 선택이며 기존 채팅에서 두 사람이 수락한 뒤에만 시작됩니다. 어떤 요청도 거절하고 텍스트로 남을 수 있습니다.'],
    ]
  ),
  page('zh', 'vsAzar', 'sigo-he-azar',
    'Sigo 与 Azar 对比：私密聊天与随机匹配',
    'Sigo 与 Azar 对比：Azar 以随机视频和语音匹配闻名，Sigo 则是面向附近 18 岁以上成人的资料优先私密聊天应用，通话需双方同意。没有关联。独立应用。',
    'Sigo 还是 Azar：两种不同的在线相识方式。',
    '两款应用都面向想认识人的成年人，但出发点相反。Azar 侧重随机匹配和直播社交功能；Sigo 从附近资料和私密消息开始。以下是中立比较。',
    [
      ['Azar 以什么闻名', 'Azar 是一款社交发现应用，常与随机视频/语音匹配、筛选和轻松直播对话联系在一起。功能和价格可能变化，请查看 Azar 官方商店页面了解最新信息。Sigo 与 Azar 没有关联，也不使用其标志或内容。'],
      ['Sigo 有何不同', 'Sigo 没有随机轮盘。你按大致距离浏览附近的成人资料，打开一个并发送私密消息；语音或视频通话只能从已有聊天中、经双方同意发起。消息可在聊天内翻译，动态、直播房间和群组广播都是可选功能。'],
      ['该选哪个', '如果你明确想要即时随机匹配及其直播形式，选 Azar。如果你更喜欢资料优先的节奏、私密一对一聊天、按大致距离发现附近的人以及需要双方同意的通话，选 Sigo。两者都是 18+ 空间；绝不要向刚认识的人转钱或分享精确位置。'],
    ],
    [
      ['Sigo 和 Azar 是同一家公司吗？', '不是。Sigo 是 LitxTech 的独立应用，与 Azar 没有关联。名称和商标归各自所有者。'],
      ['Sigo 有随机视频匹配吗？', '没有。Sigo 不会随机配对。你查看附近资料，从私密消息开始，通话只能从已有聊天中经双方同意进行。'],
      ['Sigo 像 Azar 一样免费吗？', 'Sigo 下载、浏览和发消息免费；金币用于礼物和额外功能且可选，部分通话在接通前可能显示每分钟金币费率。Azar 的定价请查看其官方商店页面。'],
    ]
  ),
  page('zh', 'vsOmetv', 'sigo-he-ometv',
    'Sigo 与 OmeTV 对比：资料优先聊天还是随机镜头？',
    'Sigo 与 OmeTV 对比：OmeTV 以与陌生人的随机视频聊天闻名；Sigo 是面向附近 18 岁以上成人的私密、资料优先应用，通话需双方同意。没有关联。',
    'Sigo 还是 OmeTV：随机镜头轮盘，还是先私密聊天？',
    'OmeTV 通常让人联想到按下按钮就在镜头前遇到随机陌生人。Sigo 相反：你先看附近成人资料，发送私密消息，只有双方同意才发起通话。',
    [
      ['OmeTV 以什么闻名', 'OmeTV 是一项视频聊天服务，常与陌生人之间的随机一对一视频会面和即时跳过按钮联系在一起。其功能和可用性因国家和商店而异，请查看 OmeTV 官方页面了解最新信息。Sigo 与 OmeTV 没有关联。'],
      ['Sigo 如何运作', 'Sigo 以聊天为先，仅面向 18 岁以上成人。你按大致距离发现附近资料，写作前先读一点，并保持对话私密。语音和视频通话只能从已有聊天中、经双方接受后发起，语言不同时聊天内翻译可提供帮助。没有自动镜头、轮盘或公开房间。'],
      ['安全与节奏', '如果你想即时惊喜，随机视频服务符合那种心情。如果你想知道自己在给谁写信，并掌控镜头何时开启，Sigo 正是为此设计。无论如何，请对精确地址、工作地点和支付信息保密，并举报任何以金钱、照片或站外联系施压的人。'],
    ],
    [
      ['Sigo 是 OmeTV 的替代品吗？', 'Sigo 是给想要资料优先私密对话而非随机镜头轮盘的人的替代选择。它是 LitxTech 的另一款独立应用，与 OmeTV 没有关联。'],
      ['Sigo 会自动把我切换到随机陌生人吗？', '不会。没有随机配对。你选择附近资料，从消息开始，再一起决定是否通话。'],
      ['Sigo 的通话是自动的吗？', '不是。通话是可选的，只能在已有聊天中、双方接受后发起。你可以拒绝任何请求并继续文字聊天。'],
    ]
  ),
  page('ms', 'vsAzar', 'sigo-vs-azar',
    'Sigo vs Azar: chat peribadi dan padanan rawak dibandingkan',
    'Sigo vs Azar: Azar dikenali dengan padanan video dan suara rawak; Sigo ialah chat peribadi berasaskan profil untuk dewasa berdekatan 18+ dengan panggilan persetujuan. Tiada gabungan.',
    'Sigo atau Azar: dua cara berbeza untuk mengenali seseorang online.',
    'Kedua-dua apl untuk dewasa yang ingin mengenali orang, tetapi bermula daripada idea bertentangan. Azar berpusat pada padanan rawak dan ciri sosial langsung; Sigo bermula daripada profil berdekatan dan mesej peribadi. Perbandingan neutral di bawah.',
    [
      ['Apa yang dikenali tentang Azar', 'Azar ialah apl penemuan sosial yang dikaitkan dengan padanan video dan suara rawak, penapis dan perbualan langsung santai. Ciri dan harga boleh berubah, jadi semak halaman kedai rasminya untuk butiran semasa. Sigo tidak bergabung dengan Azar dan tidak menggunakan logo atau kandungannya.'],
      ['Bagaimana Sigo berbeza', 'Sigo tiada rolet rawak. Anda melihat profil dewasa berdekatan mengikut jarak anggaran, membuka satu dan menghantar mesej peribadi; panggilan suara atau video hanya bermula daripada chat sedia ada apabila kedua-dua bersetuju. Mesej boleh diterjemah dalam chat, dan suapan yang boleh dipilih, bilik langsung atau siaran kumpulan.'],
      ['Yang mana satu?', 'Pilih Azar jika anda mahukan padanan rawak serta-merta dan format langsungnya. Pilih Sigo jika anda lebih suka rentak berasaskan profil, perbualan peribadi satu lawan satu, penemuan berdekatan mengikut jarak anggaran dan panggilan dengan persetujuan. Kedua-duanya ruang 18+; jangan sekali-kali menghantar wang atau berkongsi lokasi tepat dengan orang yang baru dikenali.'],
    ],
    [
      ['Adakah Sigo dan Azar syarikat yang sama?', 'Tidak. Sigo ialah apl bebas daripada LitxTech dan tidak bergabung dengan Azar. Nama dan tanda dagangan milik pemilik masing-masing.'],
      ['Adakah Sigo mempunyai padanan video rawak?', 'Tidak. Sigo tidak memadankan anda secara rawak. Anda melihat profil berdekatan, mula dengan mesej peribadi dan panggilan hanya berlaku daripada chat sedia ada dengan persetujuan kedua-dua pihak.'],
      ['Adakah Sigo percuma seperti Azar?', 'Sigo percuma untuk dimuat turun, dilayari dan dihantar mesej; syiling adalah pilihan untuk hadiah dan tambahan, dan sebahagian panggilan mungkin memaparkan kadar syiling seminit sebelum bersambung. Semak halaman rasmi Azar untuk harganya sendiri.'],
    ]
  ),
  page('ms', 'vsOmetv', 'sigo-vs-ometv',
    'Sigo vs OmeTV: chat berasaskan profil atau kamera rawak?',
    'Sigo vs OmeTV: OmeTV dikenali dengan sembang video rawak orang asing; Sigo ialah chat peribadi ikut profil untuk dewasa berdekatan 18+ dengan panggilan persetujuan. Tiada gabungan.',
    'Sigo atau OmeTV: rolet kamera rawak atau chat peribadi dahulu?',
    'OmeTV selalunya dikaitkan dengan menekan butang lalu bertemu orang rawak di kamera. Sigo melakukan sebaliknya: anda melihat profil dewasa berdekatan, menghantar mesej peribadi dan hanya memulakan panggilan apabila kedua-dua bersetuju.',
    [
      ['Apa yang dikenali tentang OmeTV', 'OmeTV ialah perkhidmatan sembang video yang dikaitkan dengan pertemuan video satu lawan satu rawak antara orang asing, dengan kawalan langkau/seterusnya serta-merta. Ciri dan ketersediaannya berbeza mengikut negara dan halaman kedai; semak halaman rasmi OmeTV untuk butiran semasa. Sigo tidak bergabung dengan OmeTV.'],
      ['Bagaimana Sigo berfungsi', 'Sigo mengutamakan chat dan hanya untuk dewasa 18+. Anda menemui profil berdekatan mengikut jarak anggaran, membaca sedikit sebelum menulis dan menyimpan perbualan sebagai peribadi. Panggilan suara dan video hanya bermula dalam chat sedia ada apabila kedua-dua menerima, dan terjemahan dalam chat membantu jika bahasa berbeza. Tiada kamera automatik, rolet atau bilik awam.'],
      ['Keselamatan dan rentak', 'Jika anda mahukan kejutan serta-merta, perkhidmatan video rawak sesuai dengan suasana itu. Jika anda ingin tahu kepada siapa anda menulis dan mengawal bila kamera menyala, Sigo dibina untuk itu. Dalam kedua-dua kes, rahsiakan alamat tepat, tempat kerja dan butiran pembayaran, dan lapor sesiapa yang mendesak untuk wang, foto atau hubungan di luar apl.'],
    ],
    [
      ['Adakah Sigo alternatif kepada OmeTV?', 'Sigo ialah alternatif untuk mereka yang mahukan perbualan peribadi berasaskan profil daripada rolet kamera rawak. Ia apl berasingan daripada LitxTech dan tidak bergabung dengan OmeTV.'],
      ['Adakah Sigo menukar saya secara automatik kepada orang asing rawak?', 'Tidak. Tiada padanan rawak. Anda memilih profil berdekatan, mula dengan mesej dan bersama-sama memutuskan sama ada mahu menelefon.'],
      ['Adakah panggilan di Sigo automatik?', 'Tidak. Panggilan adalah pilihan dan hanya bermula daripada chat sedia ada selepas kedua-dua menerima. Anda boleh menolak apa-apa permintaan dan kekal dalam teks.'],
    ]
  ),
  page('fa', 'vsAzar', 'moqayese-sigo-va-azar',
    'Sigo یا Azar؟ مقایسه چت خصوصی و تطبیق تصادفی',
    'Sigo یا Azar؟ Azar با تطبیق تصادفی ویدیو و صدا شناخته می‌شود، اما Sigo برنامه چت خصوصی مبتنی بر پروفایل برای بزرگسالان نزدیک ۱۸+ با تماس رضایتی است. بدون ارتباط.',
    'Sigo یا Azar: دو راه متفاوت برای آشنایی آنلاین.',
    'هر دو برنامه برای بزرگسالانی هستند که می‌خواهند با مردم آشنا شوند، اما از نقطه مقابل شروع می‌کنند. Azar بر تطبیق تصادفی و امکانات اجتماعی زنده تمرکز دارد؛ Sigo از پروفایل نزدیک و پیام خصوصی شروع می‌شود. مقایسه بی‌طرفانه در ادامه آمده است.',
    [
      ['Azar به چه چیزی معروف است', 'Azar یک برنامه کشف اجتماعی است که با تطبیق تصادفی ویدیو و صدا، فیلترها و گفت‌وگوهای زنده خودمانی شناخته می‌شود. امکانات و قیمت‌ها تغییر می‌کنند، پس برای جزئیات روز صفحه رسمی فروشگاه Azar را ببینید. Sigo با Azar ارتباطی ندارد و از لوگو یا محتوای آن استفاده نمی‌کند.'],
      ['تفاوت Sigo چیست', 'Sigo چرخ‌فلک تصادفی ندارد. پروفایل بزرگسالان نزدیک را بر اساس فاصله تقریبی می‌بینید، یکی را باز می‌کنید و پیام خصوصی می‌فرستید؛ تماس صوتی یا ویدیویی فقط از داخل چت موجود و با موافقت دو طرف شروع می‌شود. پیام‌ها در چت ترجمه می‌شوند و فید عمومی، اتاق زنده یا پخش گروهی وجود ندارد.'],
      ['کدام را انتخاب کنیم', 'اگر دقیقاً تطبیق تصادفی فوری و قالب‌های زنده آن را می‌خواهید Azar را انتخاب کنید. اگر ریتم مبتنی بر پروفایل، گفت‌وگوی خصوصی یک‌به‌یک، کشف نزدیک بر اساس فاصله تقریبی و تماس با رضایت دوطرفه را ترجیح می‌دهید Sigo را انتخاب کنید. هر دو فضای ۱۸+ هستند؛ هرگز به فرد تازه‌آشنا پول نفرستید یا موقعیت دقیق را به اشتراک نگذارید.'],
    ],
    [
      ['آیا Sigo و Azar یک شرکت‌اند؟', 'نه. Sigo برنامه‌ای مستقل از LitxTech است و با Azar ارتباطی ندارد. نام‌ها و نشان‌های تجاری متعلق به مالکانشان است.'],
      ['آیا Sigo تطبیق ویدیویی تصادفی دارد؟', 'نه. Sigo شما را تصادفی جفت نمی‌کند. پروفایل‌های نزدیک را می‌بینید، با پیام خصوصی شروع می‌کنید و تماس فقط از چت موجود و با موافقت دو طرف رخ می‌دهد.'],
      ['آیا Sigo مانند Azar رایگان است؟', 'Sigo برای دانلود، مرور و ارسال پیام رایگان است؛ سکه‌ها برای هدایا و امکانات اضافه اختیاری‌اند و برخی تماس‌ها پیش از اتصال نرخ سکه در هر دقیقه را نشان می‌دهند. قیمت‌های Azar را در صفحه رسمی آن ببینید.'],
    ]
  ),
  page('fa', 'vsOmetv', 'moqayese-sigo-va-ometv',
    'Sigo یا OmeTV؟ چت مبتنی بر پروفایل یا دوربین تصادفی؟',
    'Sigo یا OmeTV؟ OmeTV با چت ویدیویی تصادفی با غریبه‌ها شناخته می‌شود، اما Sigo برنامه خصوصی مبتنی بر پروفایل برای بزرگسالان نزدیک ۱۸+ با تماس رضایتی است. بدون ارتباط.',
    'Sigo یا OmeTV: چرخ‌فلک دوربین تصادفی یا اول چت خصوصی؟',
    'OmeTV معمولاً با فشردن یک دکمه و دیدن فرد تصادفی مقابل دوربین همراه است. Sigo برعکس عمل می‌کند: پروفایل بزرگسال نزدیک را می‌بینید، پیام خصوصی می‌فرستید و فقط با موافقت دو طرف تماس را شروع می‌کنید.',
    [
      ['OmeTV به چه چیزی معروف است', 'OmeTV یک سرویس چت ویدیویی است که با دیدارهای ویدیویی تصادفی یک‌به‌یک بین غریبه‌ها و دکمه ردکردن فوری شناخته می‌شود. امکانات و دسترسی آن بسته به کشور و فروشگاه متفاوت است؛ برای جزئیات روز صفحات رسمی OmeTV را ببینید. Sigo با OmeTV ارتباطی ندارد.'],
      ['روش کار Sigo', 'Sigo چت‌محور و مخصوص بزرگسالان ۱۸+ است. پروفایل‌های نزدیک را بر اساس فاصله تقریبی پیدا می‌کنید، پیش از نوشتن کمی می‌خوانید و گفت‌وگو را خصوصی نگه می‌دارید. تماس صوتی و ویدیویی فقط داخل چت موجود و با پذیرش دو طرف شروع می‌شود و ترجمه در چت هنگام تفاوت زبان کمک می‌کند. دوربین خودکار، چرخ‌فلک و اتاق عمومی وجود ندارد.'],
      ['امنیت و ریتم', 'اگر غافلگیری فوری می‌خواهید، سرویس ویدیویی تصادفی مناسب آن حال‌وهواست. اگر می‌خواهید بدانید به چه کسی می‌نویسید و زمان روشن شدن دوربین را کنترل کنید، Sigo برای همین ساخته شده است. در هر دو حالت نشانی دقیق، محل کار و اطلاعات پرداخت را خصوصی نگه دارید و هر کسی را که برای پول، عکس یا ارتباط بیرون از برنامه فشار می‌آورد گزارش کنید.'],
    ],
    [
      ['آیا Sigo جایگزین OmeTV است؟', 'Sigo جایگزینی برای کسانی است که به‌جای چرخ‌فلک دوربین تصادفی، گفت‌وگوی خصوصی مبتنی بر پروفایل می‌خواهند. این برنامه جداگانه LitxTech است و با OmeTV ارتباطی ندارد.'],
      ['آیا Sigo مرا خودکار به یک غریبه تصادفی وصل می‌کند؟', 'نه. تطبیق تصادفی وجود ندارد. پروفایل نزدیک را انتخاب می‌کنید، با پیام شروع می‌کنید و با هم تصمیم می‌گیرید تماس بگیرید یا نه.'],
      ['آیا تماس‌ها در Sigo خودکار هستند؟', 'نه. تماس‌ها اختیاری‌اند و فقط از چت موجود پس از پذیرش دو طرف شروع می‌شوند. می‌توانید هر درخواستی را رد کنید و در متن بمانید.'],
    ]
  ),
];
