// Global people, translated calls and real-connection landing pages in all
// 17 languages. Copy is written per language and grounded in real Sigo
// behaviour: adults 18+, profile-first nearby discovery (no random worldwide
// roulette), private chat first, in-chat translation for messages and in-call
// chat, consent-only voice/video calls, optional coins and VIP. Spoken audio
// is never claimed to be translated automatically, and no page promises love
// or marriage.

const FILL = (text, label, angle) =>
  text.replaceAll('{label}', label).replaceAll('{angle}', angle);

const LANGS = {
  en: {
    topics: {
      translatedCall: {
        slug: 'translated-video-chat',
        label: 'Translated video chat',
        angle: 'You can type in your own language while you talk on camera; Sigo translates the messages in the conversation and keeps the original text visible.',
      },
      worldPeople: {
        slug: 'chat-with-people-from-every-country',
        label: 'chat with people from every country',
        angle: 'Sigo brings together adults who speak different languages and live in different countries, while discovery still puts nearby profiles first.',
      },
      loveMaybe: {
        slug: 'love-of-your-life-online',
        label: 'love of your life online',
        angle: 'Some conversations stay friendly, and some can slowly turn into something more serious — maybe even the love of your life or marriage, but only if both adults genuinely want it.',
      },
    },
    title: `{label} — languages, safety and Sigo`,
    desc: `{label} on Sigo: private 18+ chat, in-chat translation during video calls and messages, and calls only with consent. Free to download.`,
    h1: `{label}: start with a hello, not a language barrier.`,
    intro: `Sigo is a private social discovery app for adults 18 and over, and this page explains how {label} works in practice: {angle} You choose who to message, keep the pace in your hands and move to a voice or video call only when both people agree.`,
    sections: [
      [
        `How {label} starts on Sigo`,
        `{angle} Open a profile, read the bio and interests, and send a simple hello in any language. There is no public wall to perform on, no follower score and no random camera roulette; your first contact is a private conversation with someone you chose, and messages can be translated as the chat moves forward.`,
      ],
      [
        `Translation that keeps the human part`,
        `When you write in your own language, the other person can read a translation inside the same chat while your original message stays visible. The same in-chat translation works for messages sent during a video or voice call, so you can share a link, ask a quick question or explain a joke without leaving the call. Translation quality depends on the language and text, and the original is always there to check meaning.`,
      ],
      [
        `Calls happen only when both say yes`,
        `A voice or video call starts from an existing chat, never from a public profile or an automatic match. You can ignore a call, decline it and keep writing, keep your camera off or end a conversation at any time without explaining why. Sigo is strictly for adults 18+, and consent is the rule for every step, including sharing photos or switching the camera on.`,
      ],
      [
        `People from every country and every language`,
        `Sigo has adults from many countries and language backgrounds, and profiles carry enough context to start a respectful conversation. The Discover feed is profile-first and favours nearby people by approximate distance rather than a worldwide random roulette, so location is never shown exactly. When you meet someone who speaks another language, translation helps bridge the gap; good intentions, clear boundaries and patience still matter more than any feature.`,
      ],
      [
        `Love, friendship or something in between`,
        `Some people open Sigo looking for company, some for friends, some for dating and some quietly wondering whether this could be the love of their life or even lead to marriage. Sigo does not promise romance or marriage and does not sell a match score; it simply gives adults a calmer place to talk. Take your time, watch how the other person treats you, never send money or identity documents to someone you just met, and let a connection grow at a pace you both enjoy.`,
      ],
    ],
    faqs: [
      [
        `Is {label} free on Sigo?`,
        `Downloading Sigo, browsing profiles and sending private messages is free. Coins are optional and used for virtual gifts and select extras; if a video call has a per-minute coin rate, Sigo shows it before connecting. An optional VIP subscription unlocks extra features where available.`,
      ],
      [
        `Does Sigo translate spoken audio during a video call?`,
        `No. The spoken voice itself is not converted into automatic speech translation. In-chat translation works on written messages, including messages sent in the chat panel during a video or voice call, and the original text remains visible so you can check the meaning.`,
      ],
      [
        `Can I really meet people from other countries and languages?`,
        `Sigo is for adults from many countries and language backgrounds, and in-chat translation helps when you do not share a fluent language. Discovery is profile-first and prioritises nearby people with approximate distance instead of random worldwide matching; your exact location is never shown.`,
      ],
      [
        `Does Sigo guarantee love or marriage?`,
        `No. Sigo is a social discovery app, not a matchmaking or marriage service, and it does not promise a relationship. Some conversations become friendships, some become romance and some stay short chats. Both people must be 18+ and genuinely willing, and block or report is available at any step.`,
      ],
    ],
  },

  tr: {
    topics: {
      translatedCall: {
        slug: 'cevirili-goruntulu-sohbet',
        label: 'Çevirili görüntülü sohbet',
        angle: 'Görüntülü konuşurken kendi dilinde yazabilirsin; Sigo sohbet içindeki mesajları çevirir ve orijinal metni görünür tutar.',
      },
      worldPeople: {
        slug: 'her-ulkeden-insanlarla-sohbet',
        label: 'her ülkeden insanlarla sohbet',
        angle: 'Sigo farklı ülkelerden ve dillerden yetişkinleri bir araya getirir; keşif yine de yakınındaki profilleri öne çıkarır.',
      },
      loveMaybe: {
        slug: 'hayatinin-aski-online',
        label: 'hayatının aşkı online',
        angle: 'Bazı sohbetler arkadaşça kalır, bazıları zamanla daha ciddi bir bağa dönüşebilir — belki hayatının aşkı, belki evliliğe giden bir ilişki; ama yalnızca iki yetişkin de gerçekten isterse.',
      },
    },
    title: `{label} — dil, güven ve Sigo`,
    desc: `Sigo'da {label}: özel 18+ sohbet, görüntülü görüşmede ve mesajlarda sohbet içi çeviri, yalnızca rızayla arama. Ücretsiz indir.`,
    h1: `{label}: dil engeli değil, bir merhabayla başlar.`,
    intro: `Sigo 18 yaş ve üzeri yetişkinler için özel bir sosyal keşif uygulamasıdır; bu sayfa {label} deneyiminin pratikte nasıl işlediğini anlatır: {angle} Kiminle mesajlaşacağını sen seçer, tempoyu elinde tutar ve sesli ya da görüntülü görüşmeye yalnızca iki taraf da istediğinde geçersin.`,
    sections: [
      [
        `Sigo'da {label} nasıl başlar?`,
        `{angle} Bir profili aç, biyografisini ve ilgi alanlarını oku, kendi dilinde sade bir merhaba yaz. Herkese açık bir duvarda gösteri yapmak, takipçi yarışı ya da rastgele kamera ruleti yoktur; ilk temas senin seçtiğin biriyle özel bir sohbettir ve yazışma ilerledikçe mesajlar çevrilebilir.`,
      ],
      [
        `İnsani tarafı koruyan çeviri`,
        `Kendi dilinde yazdığında karşındaki kişi aynı sohbetin içinde çeviriyi okuyabilir, senin orijinal mesajın ise görünür kalır. Aynı sohbet içi çeviri görüntülü ya da sesli görüşme sırasında yazdığın mesajlarda da çalışır; böylece aramayı bırakmadan link paylaşabilir, kısa bir soru sorabilir veya bir espriyi açıklayabilirsin. Çeviri kalitesi dile ve metne göre değişir; anlamı kontrol edebilmen için orijinal metin her zaman yerinde durur.`,
      ],
      [
        `Arama yalnızca iki taraf da isterse`,
        `Sesli veya görüntülü arama mevcut bir sohbetin içinden başlar; herkese açık profilden ya da otomatik eşleşmeyle asla açılmaz. Aramayı görmezden gelebilir, reddedip yazışmaya devam edebilir, kameranı kapalı tutabilir veya sohbeti istediğin an açıklama yapmadan bitirebilirsin. Sigo yalnızca 18+ yetişkinler içindir ve fotoğraf paylaşmak ya da kamerayı açmak dahil her adımda rıza esastır.`,
      ],
      [
        `Her ülkeden, her dilden insanlar`,
        `Sigo'da birçok ülkeden ve dil geçmişinden yetişkinler vardır; profiller saygılı bir sohbete başlamak için yeterli bağlamı taşır. Keşfet akışı profil önceliklidir ve dünya çapında rastgele eşleştirme yerine yaklaşık mesafeyle yakındaki kişileri öne çıkarır; kesin konumun asla gösterilmez. Farklı bir dil konuşan biriyle tanıştığında çeviri köprü kurar; iyi niyet, net sınırlar ve sabır yine de her özellikten daha önemlidir.`,
      ],
      [
        `Aşk, arkadaşlık ya da ikisinin arası`,
        `Bazıları Sigo'ya sohbet arıyor, bazıları arkadaşlık, bazıları flört için geliyor; bazıları da sessizce bunun hayatının aşkı olup olamayacağını, belki evliliğe varabilir mi diye düşünüyor. Sigo romantizm ya da evlilik vaat etmez ve uyum puanı satmaz; yalnızca yetişkinlere daha sakin bir konuşma alanı sunar. Acele etme, karşındakinin sana nasıl davrandığına bak, yeni tanıştığın birine asla para ya da kimlik belgesi gönderme ve bağın ikinizin de rahat ettiği bir hızda büyümesine izin ver.`,
      ],
    ],
    faqs: [
      [
        `{label} Sigo'da ücretsiz mi?`,
        `Sigo'yu indirmek, profilleri görmek ve özel mesajlaşmak ücretsizdir. Coin'ler isteğe bağlıdır; sanal hediyeler ve seçili ekstralar için kullanılır. Dakika başına coin ücreti olan görüntülü aramalarda Sigo ücreti bağlanmadan önce gösterir. İsteğe bağlı VIP abonelik mevcut özelliklere ek çıkarımlar sunar.`,
      ],
      [
        `Sigo görüntülü görüşmede konuşulan sesi çevirir mi?`,
        `Hayır. Konuşma sesinin kendisi otomatik konuşma çevirisine dönüştürülmez. Sohbet içi çeviri yazılı mesajlarda çalışır; görüntülü veya sesli görüşme sırasında sohbet paneline yazdığın mesajlar da buna dahildir ve anlamı kontrol edebilmen için orijinal metin görünür kalır.`,
      ],
      [
        `Farklı ülkelerden ve dillerden insanlarla gerçekten tanışabilir miyim?`,
        `Sigo birçok ülkeden ve dil geçmişinden yetişkinler içindir; ortak bir dil konuşmadığınızda sohbet içi çeviri yardımcı olur. Keşif profil önceliklidir ve rastgele dünya eşleştirmesi yerine yaklaşık mesafeyle yakındaki kişilere öncelik verir; kesin konumun asla gösterilmez.`,
      ],
      [
        `Sigo aşk ya da evlilik garantisi verir mi?`,
        `Hayır. Sigo bir sosyal keşif uygulamasıdır; çöpçatanlık ya da evlilik hizmeti değildir ve ilişki vaat etmez. Bazı sohbetler arkadaşlığa dönüşür, bazıları romantizm olur, bazıları kısa bir sohbet olarak kalır. İki taraf da 18+ ve gerçekten istekli olmalıdır; her adımda engelle ve bildir seçenekleri elinin altındadır.`,
      ],
    ],
  },

  es: {
    topics: {
      translatedCall: {
        slug: 'videollamada-con-traduccion',
        label: 'videollamada con traducción',
        angle: 'Puedes escribir en tu idioma mientras habláis por cámara; Sigo traduce los mensajes de la conversación y mantiene visible el texto original.',
      },
      worldPeople: {
        slug: 'chatear-con-gente-de-todos-los-paises',
        label: 'chatear con gente de todos los países',
        angle: 'Sigo reúne a adultos de distintos países y lenguas, aunque el descubrimiento sigue dando prioridad a perfiles cercanos.',
      },
      loveMaybe: {
        slug: 'amor-de-tu-vida-online',
        label: 'amor de tu vida online',
        angle: 'Algunas conversaciones siguen siendo amistad y otras pueden convertirse poco a poco en algo más serio: quizá el amor de tu vida o incluso matrimonio, pero solo si ambos adultos lo quieren de verdad.',
      },
    },
    title: `{label} — idiomas, seguridad y Sigo`,
    desc: `En Sigo, {label}: chat privado 18+, traducción dentro del chat en videollamadas y mensajes, y llamadas solo con consentimiento. Gratis.`,
    h1: `{label}: empieza con un hola, no con una barrera de idioma.`,
    intro: `Sigo es una app de descubrimiento social privada para adultos de 18 años o más, y esta página explica cómo funciona {label} en la práctica: {angle} Tú eliges con quién escribir, marcas el ritmo y pasas a una llamada de voz o vídeo solo cuando ambos estáis de acuerdo.`,
    sections: [
      [
        `Cómo empieza {label} en Sigo`,
        `{angle} Abre un perfil, lee su biografía e intereses y envía un saludo sencillo en cualquier idioma. No hay muro público para actuar, ni carrera de seguidores, ni ruleta aleatoria de cámaras; el primer contacto es una conversación privada con alguien que elegiste, y los mensajes se pueden traducir a medida que avanza el chat.`,
      ],
      [
        `Traducción que mantiene lo humano`,
        `Cuando escribes en tu idioma, la otra persona puede leer la traducción dentro del mismo chat mientras tu mensaje original sigue visible. La misma traducción funciona en los mensajes enviados durante una videollamada o llamada de voz, así puedes compartir un enlace, hacer una pregunta rápida o explicar una broma sin salir de la llamada. La calidad depende del idioma y del texto, y el original siempre está ahí para comprobar el sentido.`,
      ],
      [
        `Las llamadas solo ocurren si ambos dicen sí`,
        `Una llamada de voz o vídeo empieza desde un chat existente, nunca desde un perfil público ni por emparejamiento automático. Puedes ignorar una llamada, rechazarla y seguir escribiendo, mantener la cámara apagada o terminar la conversación cuando quieras sin dar explicaciones. Sigo es solo para adultos 18+ y el consentimiento manda en cada paso, también al compartir fotos o encender la cámara.`,
      ],
      [
        `Personas de todos los países y todas las lenguas`,
        `En Sigo hay adultos de muchos países y entornos lingüísticos, y los perfiles dan contexto suficiente para empezar una conversación respetuosa. El feed de Descubrir prioriza perfiles y personas cercanas por distancia aproximada en vez de una ruleta mundial aleatoria, así que tu ubicación exacta nunca se muestra. Cuando conoces a alguien que habla otro idioma, la traducción ayuda a tender un puente; la buena intención, los límites claros y la paciencia siguen importando más que cualquier función.`,
      ],
      [
        `Amor, amistad o algo intermedio`,
        `Algunas personas abren Sigo buscando compañía, otras amistad, otras citas y algunas se preguntan en silencio si esto podría ser el amor de su vida o incluso acabar en matrimonio. Sigo no promete romance ni matrimonio ni vende una puntuación de compatibilidad; solo ofrece a los adultos un lugar más tranquilo para hablar. Tómate tu tiempo, observa cómo te trata la otra persona, nunca envíes dinero ni documentos de identidad a alguien que acabas de conocer y deja que la conexión crezca al ritmo que ambos disfrutéis.`,
      ],
    ],
    faqs: [
      [
        `¿{label} es gratis en Sigo?`,
        `Descargar Sigo, ver perfiles y enviar mensajes privados es gratis. Las monedas son opcionales y sirven para regalos virtuales y extras seleccionados; si una videollamada tiene tarifa por minuto en monedas, Sigo la muestra antes de conectar. La suscripción VIP opcional añade funciones extra donde esté disponible.`,
      ],
      [
        `¿Sigo traduce el audio hablado durante una videollamada?`,
        `No. La voz hablada no se convierte automáticamente en traducción de voz. La traducción dentro del chat funciona con mensajes escritos, incluidos los que envías en el panel del chat durante una videollamada o llamada de voz, y el texto original queda visible para que compruebes el significado.`,
      ],
      [
        `¿Puedo conocer de verdad a personas de otros países e idiomas?`,
        `Sigo es para adultos de muchos países y entornos lingüísticos, y la traducción en el chat ayuda cuando no compartís un idioma fluido. El descubrimiento es primero por perfil y prioriza a personas cercanas con distancia aproximada en lugar de emparejamiento mundial aleatorio; tu ubicación exacta nunca se muestra.`,
      ],
      [
        `¿Sigo garantiza amor o matrimonio?`,
        `No. Sigo es una app de descubrimiento social, no un servicio de citas concertadas ni de matrimonio, y no promete una relación. Algunas conversaciones se vuelven amistad, otras romance y otras quedan en un chat breve. Ambos deben ser mayores de 18 y quererlo de verdad; bloquear y reportar están disponibles en cualquier momento.`,
      ],
    ],
  },

  ar: {
    topics: {
      translatedCall: {
        slug: 'mukalama-fidyu-mutarjama',
        label: 'مكالمة فيديو مترجمة',
        angle: 'يمكنك الكتابة بلغتك أثناء الحديث عبر الكاميرا؛ يترجم Sigo رسائل المحادثة ويبقي النص الأصلي ظاهرًا.',
      },
      worldPeople: {
        slug: 'dardasha-ma-nas-min-kulli-al-duwal',
        label: 'الدردشة مع أشخاص من كل الدول',
        angle: 'يجمع Sigo بالغين من دول ولغات مختلفة، مع بقاء الاكتشاف أولًا للعناوين القريبة.',
      },
      loveMaybe: {
        slug: 'hub-al-hayat-awdhaan',
        label: 'حب العمر ربما يبدأ أونلاين',
        angle: 'بعض المحادثات تبقى صداقة وبعضها قد يتحول ببطء إلى شيء أعمق، ربما حب العمر أو حتى الزواج، لكن فقط إذا أراد البالغان ذلك فعلًا.',
      },
    },
    title: `{label} — اللغات والأمان وSigo`,
    desc: `{label} على Sigo: دردشة خاصة 18+، ترجمة داخل الدردشة أثناء مكالمات الفيديو والرسائل، ومكالمات بموافقة الطرفين. تحميل مجاني.`,
    h1: `{label}: ابدأ بتحية لا بحاجز اللغة.`,
    intro: `Sigo تطبيق اكتشاف اجتماعي خاص للبالغين من عمر 18 عامًا فأكثر، وتوضح هذه الصفحة كيف يعمل {label} عمليًا: {angle} أنت تختار مع من تتحدث، وتبقي الإيقاع بيدك، ولا تنتقل إلى مكالمة صوتية أو مرئية إلا عندما يوافق الطرفان.`,
    sections: [
      [
        `كيف يبدأ {label} على Sigo`,
        `{angle} افتح ملفًا واقرأ نبذته واهتماماته وأرسل تحية بسيطة بأي لغة. لا يوجد حائط عام للاستعراض ولا سباق متابعين ولا عجلة كاميرا عشوائية؛ أول تواصل هو محادثة خاصة مع شخص اخترته أنت، ويمكن ترجمة الرسائل مع تقدم الدردشة.`,
      ],
      [
        `ترجمة تحافظ على الجانب الإنساني`,
        `عندما تكتب بلغتك يمكن للطرف الآخر قراءة الترجمة داخل الدردشة نفسها بينما تبقى رسالتك الأصلية ظاهرة. الترجمة داخل الدردشة تعمل أيضًا للرسائل التي ترسلها أثناء مكالمة فيديو أو صوت، لتشارك رابطًا أو تطرح سؤالًا سريعًا أو تشرح دعابة دون مغادرة المكالمة. جودة الترجمة تعتمد على اللغة والنص، والنص الأصلي موجود دائمًا للتحقق من المعنى.`,
      ],
      [
        `المكالمة تحدث فقط عندما يوافق الطرفان`,
        `تبدأ المكالمة الصوتية أو المرئية من دردشة موجودة، وليس من ملف عام أو مطابقة تلقائية. يمكنك تجاهل المكالمة أو رفضها ومتابعة الكتابة، أو إبقاء الكاميرا مغلقة، أو إنهاء المحادثة في أي وقت دون تفسير. Sigo للبالغين 18 عامًا فأكثر فقط، والموافقة شرط في كل خطوة بما فيها مشاركة الصور أو تشغيل الكاميرا.`,
      ],
      [
        `أشخاص من كل دولة وكل لغة`,
        `يضم Sigo بالغين من دول وخلفيات لغوية كثيرة، وتحتوي الملفات على سياق كافٍ لبدء محادثة محترمة. اكتشف يعتمد أولًا على الملفات ويعطي الأولوية للأشخاص القريبين حسب مسافة تقريبية بدل عجلة عالمية عشوائية، لذلك لا يظهر موقعك الدقيق أبدًا. عندما تلتقي شخصًا يتحدث لغة أخرى تساعد الترجمة على جسر الفجوة؛ وتبقى النوايا الطيبة والحدود الواضحة والصبر أهم من أي ميزة.`,
      ],
      [
        `حب أو صداقة أو شيء بينهما`,
        `بعض الأشخاص يفتحون Sigo بحثًا عن صحبة، وبعضهم عن صداقة، وبعضهم عن مواعدة، وبعضهم يتساءل بهدوء إن كان هذا قد يكون حب العمر أو يقود إلى الزواج. Sigo لا يعد بالرومانسية أو الزواج ولا يبيع درجة توافق؛ يمنح البالغين فقط مساحة أهدأ للحديث. خذ وقتك، ولاحظ كيف يعاملك الطرف الآخر، ولا ترسل أبدًا أموالًا أو وثائق هوية لشخص تعرفت عليه للتو، ودع العلاقة تنمو بالوتيرة التي يرتاح لها الطرفان.`,
      ],
    ],
    faqs: [
      [
        `هل {label} مجانية على Sigo؟`,
        `تنزيل Sigo وتصفح الملفات وإرسال الرسائل الخاصة مجاني. العملات اختيارية وتستخدم للهدايا الافتراضية وبعض الإضافات؛ إذا كانت مكالمة الفيديو بسعر عملات لكل دقيقة يعرض Sigo السعر قبل الاتصال. الاشتراك الاختياري VIP يضيف مزايا إضافية حيث تتوفر.`,
      ],
      [
        `هل يترجم Sigo الصوت المنطوق أثناء مكالمة الفيديو؟`,
        `لا. الصوت المنطوق نفسه لا يتحول تلقائيًا إلى ترجمة كلامية. الترجمة داخل الدردشة تعمل على الرسائل المكتوبة، بما فيها الرسائل التي ترسلها في لوحة الدردشة أثناء مكالمة فيديو أو صوت، ويبقى النص الأصلي ظاهرًا للتحقق من المعنى.`,
      ],
      [
        `هل يمكنني فعلًا التعرف على أشخاص من دول ولغات أخرى؟`,
        `Sigo مخصص لبالغين من دول وخلفيات لغوية كثيرة، وتساعد الترجمة داخل الدردشة عندما لا تشاركان لغة مشتركة بطلاقة. الاكتشاف يعتمد على الملفات أولًا ويعطي الأولوية للأشخاص القريبين بمسافة تقريبية بدل المطابقة العالمية العشوائية؛ ولا يظهر موقعك الدقيق أبدًا.`,
      ],
      [
        `هل يضمن Sigo الحب أو الزواج؟`,
        `لا. Sigo تطبيق اكتشاف اجتماعي وليس خدمة توفيق أو زواج، ولا يعد بعلاقة. بعض المحادثات تصبح صداقة وبعضها رومانسية وبعضها يبقى دردشة قصيرة. يجب أن يكون الطرفان 18 عامًا فأكثر وراغبين فعلًا؛ والحظر والإبلاغ متاحان في أي خطوة.`,
      ],
    ],
  },

  fil: {
    topics: {
      translatedCall: {
        slug: 'translated-video-chat',
        label: 'translated na video chat',
        angle: 'Maaari kang mag-type sa sariling wika habang nag-uusap sa camera; isinasalin ng Sigo ang mga mensahe sa usapan at nananatiling nakikita ang orihinal na teksto.',
      },
      worldPeople: {
        slug: 'chat-sa-mga-tao-mula-sa-lahat-ng-bansa',
        label: 'chat sa mga tao mula sa lahat ng bansa',
        angle: 'Pinagsasama ng Sigo ang mga adultong may iba’t ibang wika at bansa, habang inuuna pa rin ng Discover ang mga malalapit na profile.',
      },
      loveMaybe: {
        slug: 'love-of-your-life-online',
        label: 'love of your life online',
        angle: 'May usapang nananatiling pagkakaibigan at may unti-unting nagiging mas seryoso — marahil ang love of your life o maging kasal, pero kung parehong tunay na gusto ito ng dalawang adulto.',
      },
    },
    title: `{label} — wika, kaligtasan at Sigo`,
    desc: `{label} sa Sigo: pribadong 18+ chat, translation sa chat habang may video call at sa mga mensahe, at call lamang kapag pumayag pareho. Libre.`,
    h1: `{label}: magsimula sa kumusta, hindi sa hadlang ng wika.`,
    intro: `Ang Sigo ay pribadong social discovery app para sa mga adultong 18 pataas, at ipinapaliwanag ng pahinang ito kung paano gumagana ang {label} sa totoong buhay: {angle} Ikaw ang pumipili kung sino ang i-message, hawak mo ang bilis ng usapan, at lumilipat ka sa voice o video call kapag pareho kayong pumayag.`,
    sections: [
      [
        `Paano nagsisimula ang {label} sa Sigo`,
        `{angle} Buksan ang isang profile, basahin ang bio at interests at magpadala ng simpleng kumusta sa kahit anong wika. Walang public wall na pagpapasikatan, walang follower race at walang random camera roulette; ang unang contact ay pribadong usapan sa taong pinili mo, at puwedeng isalin ang mga mensahe habang tumatagal ang chat.`,
      ],
      [
        `Translation na nagpapanatili ng tao`,
        `Kapag nagsusulat ka sa sariling wika, mababasa ng kabilang tao ang translation sa loob ng parehong chat habang nakikita pa rin ang orihinal mong mensahe. Gumagana rin ang translation sa chat para sa mga mensaheng ipinapadala habang may video o voice call, kaya puwede kang magpadala ng link, magtanong nang mabilis o magpaliwanag ng biro nang hindi umaalis sa call. Depende sa wika at teksto ang kalidad ng translation, at nandiyan lagi ang orihinal para suriin ang kahulugan.`,
      ],
      [
        `Ang call ay nangyayari lamang kapag parehong oo`,
        `Nagsisimula ang voice o video call mula sa existing chat, hindi mula sa public profile o automatic matching. Puwede mong huwag pansinin o tanggihan ang call at magpatuloy sa pag-chat, itago ang camera o tapusin ang usapan anumang oras nang walang paliwanag. Para sa mga adultong 18+ lamang ang Sigo, at konsentimento ang tuntunin sa bawat hakbang pati sa pagpapadala ng litrato o pagbukas ng camera.`,
      ],
      [
        `Mga tao mula sa lahat ng bansa at wika`,
        `May mga adulto sa Sigo mula sa maraming bansa at wikang pinagmulan, at may sapat na konteksto ang mga profile para sa magalang na usapan. Ang Discover ay profile-first at inuuna ang malalapit na tao ayon sa tinatayang distansya kaysa random worldwide roulette, kaya hindi ipinapakita ang eksaktong lokasyon. Kapag nakatagpo ka ng ibang wika, tumutulong ang translation; mas mahalaga pa rin ang mabuting intensyon, malinaw na hangganan at pagtitiis kaysa anumang feature.`,
      ],
      [
        `Pag-ibig, pagkakaibigan o sa pagitan`,
        `May mga nagbubukas ng Sigo para sa kausap, may para sa pagkakaibigan, may para sa date, at may tahimik na nag-iisip kung ito na kaya ang love of their life o baka mauwi sa kasal. Hindi nangangako ang Sigo ng romance o kasal at hindi nagbebenta ng match score; binibigyan lang nito ang mga adulto ng mas kalmadong lugar para mag-usap. Magbigay ng oras, pansinin kung paano ka tinatrato ng iba, huwag kailanman magpadala ng pera o ID sa taong kakalangkilala lang, at hayaang lumago ang ugnayan sa bilis na komportable sa inyong dalawa.`,
      ],
    ],
    faqs: [
      [
        `Libre ba ang {label} sa Sigo?`,
        `Libre ang pag-download ng Sigo, pagtingin sa profile at pagpapadala ng pribadong mensahe. Opsyonal ang coins para sa virtual gifts at ilang extras; kung may per-minute coin rate ang video call, ipinapakita ito ng Sigo bago mag-connect. May opsyonal na VIP subscription para sa dagdag na features kung available.`,
      ],
      [
        `Isinasalin ba ng Sigo ang spoken audio sa video call?`,
        `Hindi. Ang spoken voice mismo ay hindi awtomatikong nagiging speech translation. Gumagana ang in-chat translation sa mga nakasulat na mensahe, kabilang ang ipinapadala sa chat panel habang may video o voice call, at nananatiling nakikita ang orihinal na teksto para masuri ang kahulugan.`,
      ],
      [
        `Puwede ba talaga akong makakilala ng tao mula sa ibang bansa at wika?`,
        `Para sa mga adultong mula sa maraming bansa at wikang pinagmulan ang Sigo, at tumutulong ang translation sa chat kapag hindi kayo magkapareho ng fluent na wika. Profile-first ang Discover at inuuna ang malalapit na tao na may tinatayang distansya kaysa random worldwide matching; hindi ipinapakita ang eksaktong lokasyon.`,
      ],
      [
        `Nangangako ba ang Sigo ng pag-ibig o kasal?`,
        `Hindi. Social discovery app ang Sigo, hindi matchmaking o marriage service, at hindi ito nangangako ng relasyon. May usapang nagiging pagkakaibigan, may nagiging romance at may nananatiling maikling chat. Dapat 18+ at tunay na willing ang dalawa, at laging available ang block at report sa bawat hakbang.`,
      ],
    ],
  },

  pt: {
    topics: {
      translatedCall: {
        slug: 'videochamada-com-traducao',
        label: 'videochamada com tradução',
        angle: 'Você pode escrever no seu idioma enquanto conversa por vídeo; o Sigo traduz as mensagens da conversa e mantém o texto original visível.',
      },
      worldPeople: {
        slug: 'conversar-com-pessoas-de-todos-os-paises',
        label: 'conversar com pessoas de todos os países',
        angle: 'O Sigo reúne adultos de diferentes países e idiomas, mas a descoberta continua dando prioridade a perfis próximos.',
      },
      loveMaybe: {
        slug: 'amor-da-sua-vida-online',
        label: 'amor da sua vida online',
        angle: 'Algumas conversas continuam sendo amizade e outras podem virar algo mais sério aos poucos — talvez o amor da sua vida ou até casamento, mas só se os dois adultos quiserem de verdade.',
      },
    },
    title: `{label} — idiomas, segurança e Sigo`,
    desc: `No Sigo, {label}: chat privado 18+, tradução no chat durante videochamadas e mensagens, e chamadas só com consentimento. Grátis.`,
    h1: `{label}: comece com um oi, não com uma barreira de idioma.`,
    intro: `O Sigo é um app privado de descoberta social para adultos de 18 anos ou mais, e esta página explica como {label} funciona na prática: {angle} Você escolhe com quem falar, mantém o ritmo nas suas mãos e só passa para uma chamada de voz ou vídeo quando os dois concordam.`,
    sections: [
      [
        `Como {label} começa no Sigo`,
        `{angle} Abra um perfil, leia a bio e os interesses e envie um oi simples em qualquer idioma. Não há mural público para se exibir, corrida por seguidores nem roleta aleatória de câmeras; o primeiro contato é uma conversa privada com alguém que você escolheu, e as mensagens podem ser traduzidas conforme o chat avança.`,
      ],
      [
        `Tradução que preserva o lado humano`,
        `Quando você escreve no seu idioma, a outra pessoa pode ler a tradução dentro do mesmo chat enquanto sua mensagem original continua visível. A mesma tradução no chat funciona para mensagens enviadas durante uma videochamada ou chamada de voz, então você pode compartilhar um link, fazer uma pergunta rápida ou explicar uma piada sem sair da chamada. A qualidade depende do idioma e do texto, e o original sempre fica ali para conferir o sentido.`,
      ],
      [
        `Chamadas só acontecem quando os dois dizem sim`,
        `Uma chamada de voz ou vídeo começa a partir de um chat existente, nunca de um perfil público ou de um match automático. Você pode ignorar ou recusar uma chamada e continuar escrevendo, manter a câmera desligada ou encerrar a conversa a qualquer momento sem explicações. O Sigo é só para adultos 18+ e o consentimento vale em cada passo, inclusive ao compartilhar fotos ou ligar a câmera.`,
      ],
      [
        `Pessoas de todos os países e idiomas`,
        `No Sigo há adultos de muitos países e origens linguísticas, e os perfis trazem contexto suficiente para começar uma conversa respeitosa. O feed Descobrir é primeiro por perfil e prioriza pessoas próximas pela distância aproximada em vez de uma roleta mundial aleatória, então sua localização exata nunca é mostrada. Quando você conhece alguém que fala outra língua, a tradução ajuda a criar uma ponte; boa intenção, limites claros e paciência continuam mais importantes que qualquer recurso.`,
      ],
      [
        `Amor, amizade ou algo entre os dois`,
        `Algumas pessoas abrem o Sigo buscando companhia, outras amizade, outras dates e algumas se perguntam em silêncio se isso pode ser o amor da sua vida ou até levar ao casamento. O Sigo não promete romance nem casamento e não vende nota de compatibilidade; só oferece aos adultos um lugar mais calmo para conversar. Vá com calma, observe como a outra pessoa trata você, nunca envie dinheiro ou documentos de identidade para alguém que acabou de conhecer e deixe a conexão crescer no ritmo que os dois curtirem.`,
      ],
    ],
    faqs: [
      [
        `O {label} é grátis no Sigo?`,
        `Baixar o Sigo, ver perfis e enviar mensagens privadas é grátis. As moedas são opcionais e servem para presentes virtuais e extras selecionados; se uma videochamada tiver tarifa por minuto em moedas, o Sigo mostra antes de conectar. A assinatura VIP opcional adiciona recursos extras onde disponível.`,
      ],
      [
        `O Sigo traduz o áudio falado durante uma videochamada?`,
        `Não. A voz falada em si não vira tradução automática de fala. A tradução no chat funciona em mensagens escritas, incluindo as enviadas no painel do chat durante uma chamada de vídeo ou voz, e o texto original fica visível para você conferir o sentido.`,
      ],
      [
        `Dá para conhecer pessoas de outros países e idiomas de verdade?`,
        `O Sigo é para adultos de muitos países e origens linguísticas, e a tradução no chat ajuda quando vocês não falam com fluência a mesma língua. A descoberta é primeiro por perfil e prioriza pessoas próximas com distância aproximada em vez de matching mundial aleatório; sua localização exata nunca é mostrada.`,
      ],
      [
        `O Sigo garante amor ou casamento?`,
        `Não. O Sigo é um app de descoberta social, não um serviço de matchmaking ou casamento, e não promete um relacionamento. Algumas conversas viram amizade, outras romance e outras ficam em um chat curto. Os dois precisam ter 18+ e querer de verdade; bloquear e denunciar estão disponíveis em qualquer etapa.`,
      ],
    ],
  },

  fr: {
    topics: {
      translatedCall: {
        slug: 'chat-video-traduit',
        label: 'chat vidéo traduit',
        angle: 'Vous pouvez écrire dans votre langue pendant un appel vidéo ; Sigo traduit les messages de la conversation et garde le texte d’origine visible.',
      },
      worldPeople: {
        slug: 'discuter-avec-des-gens-de-tous-les-pays',
        label: 'discuter avec des gens de tous les pays',
        angle: 'Sigo réunit des adultes de pays et de langues différents, même si la découverte privilégie toujours les profils proches.',
      },
      loveMaybe: {
        slug: 'amour-de-sa-vie-en-ligne',
        label: 'amour de sa vie en ligne',
        angle: 'Certaines conversations restent amicales et d’autres peuvent devenir plus sérieuses avec le temps — peut-être l’amour de votre vie ou même un mariage, mais seulement si les deux adultes le veulent vraiment.',
      },
    },
    title: `{label} — langues, sécurité et Sigo`,
    desc: `{label} sur Sigo : chat privé 18+, traduction dans le chat pendant les appels vidéo et les messages, appels seulement avec accord. Gratuit.`,
    h1: `{label} : commencez par un bonjour, pas par la barrière de la langue.`,
    intro: `Sigo est une application privée de découverte sociale pour adultes de 18 ans et plus, et cette page explique comment {label} fonctionne en pratique : {angle} Vous choisissez à qui écrire, gardez le rythme en main et passez à un appel vocal ou vidéo seulement quand vous êtes tous les deux d’accord.`,
    sections: [
      [
        `Comment {label} commence sur Sigo`,
        `{angle} Ouvrez un profil, lisez la bio et les centres d’intérêt, puis envoyez un simple bonjour dans n’importe quelle langue. Pas de mur public pour se produire, pas de course aux abonnés ni de roulette aléatoire des caméras ; le premier contact est une conversation privée avec quelqu’un que vous avez choisi, et les messages peuvent être traduits au fil du chat.`,
      ],
      [
        `Une traduction qui préserve l’humain`,
        `Quand vous écrivez dans votre langue, l’autre personne peut lire la traduction dans le même chat pendant que votre message d’origine reste visible. La même traduction fonctionne pour les messages envoyés pendant un appel vidéo ou vocal : vous pouvez partager un lien, poser une question rapide ou expliquer une blague sans quitter l’appel. La qualité dépend de la langue et du texte, et l’original reste toujours là pour vérifier le sens.`,
      ],
      [
        `Les appels n’ont lieu que si les deux disent oui`,
        `Un appel vocal ou vidéo démarre depuis un chat existant, jamais depuis un profil public ni par un matching automatique. Vous pouvez ignorer ou refuser un appel et continuer à écrire, garder la caméra éteinte ou terminer la conversation à tout moment sans vous justifier. Sigo est réservé aux adultes 18+ et le consentement s’applique à chaque étape, y compris pour partager des photos ou allumer la caméra.`,
      ],
      [
        `Des gens de tous les pays et de toutes les langues`,
        `Sigo compte des adultes de nombreux pays et horizons linguistiques, et les profils donnent assez de contexte pour commencer une conversation respectueuse. Le fil Découvrir est d’abord basé sur les profils et privilégie les personnes proches par distance approximative plutôt qu’une roulette mondiale aléatoire ; votre position exacte n’est jamais montrée. Quand vous rencontrez quelqu’un qui parle une autre langue, la traduction aide à faire le pont ; la bonne intention, les limites claires et la patience comptent toujours plus que n’importe quelle fonction.`,
      ],
      [
        `Amour, amitié ou quelque chose entre les deux`,
        `Certaines personnes ouvrent Sigo pour de la compagnie, d’autres pour de l’amitié, d’autres pour des rencontres, et certaines se demandent en silence si cela pourrait être l’amour de leur vie ou même mener au mariage. Sigo ne promet ni romance ni mariage et ne vend pas de score de compatibilité ; il offre simplement aux adultes un endroit plus calme pour parler. Prenez votre temps, observez comment l’autre vous traite, n’envoyez jamais d’argent ni de documents d’identité à quelqu’un que vous venez de rencontrer et laissez le lien grandir au rythme qui vous convient à tous les deux.`,
      ],
    ],
    faqs: [
      [
        `{label} est-il gratuit sur Sigo ?`,
        `Télécharger Sigo, parcourir les profils et envoyer des messages privés est gratuit. Les pièces sont facultatives et servent aux cadeaux virtuels et à certains extras ; si un appel vidéo a un tarif par minute en pièces, Sigo l’affiche avant la connexion. L’abonnement VIP facultatif ajoute des fonctions supplémentaires selon les disponibilités.`,
      ],
      [
        `Sigo traduit-il l’audio parlé pendant un appel vidéo ?`,
        `Non. La voix parlée elle-même n’est pas convertie en traduction vocale automatique. La traduction dans le chat fonctionne sur les messages écrits, y compris ceux envoyés dans le panneau de chat pendant un appel vidéo ou vocal, et le texte d’origine reste visible pour vérifier le sens.`,
      ],
      [
        `Puis-je vraiment rencontrer des gens d’autres pays et langues ?`,
        `Sigo est destiné aux adultes de nombreux pays et horizons linguistiques, et la traduction dans le chat aide quand vous ne partagez pas une langue fluide. La découverte est d’abord par profil et privilégie les personnes proches avec une distance approximative plutôt qu’un matching mondial aléatoire ; votre position exacte n’est jamais montrée.`,
      ],
      [
        `Sigo garantit-il l’amour ou le mariage ?`,
        `Non. Sigo est une application de découverte sociale, pas un service de matchmaking ou de mariage, et ne promet pas de relation. Certaines conversations deviennent des amitiés, d’autres des histoires romantiques et d’autres restent des échanges courts. Les deux personnes doivent avoir 18 ans ou plus et être vraiment partantes ; bloquer et signaler sont disponibles à chaque étape.`,
      ],
    ],
  },

  de: {
    topics: {
      translatedCall: {
        slug: 'uebersetzter-videochat',
        label: 'übersetzter Videochat',
        angle: 'Du kannst in deiner Sprache schreiben, während ihr per Kamera sprecht; Sigo übersetzt die Nachrichten im Gespräch und lässt den Originaltext sichtbar.',
      },
      worldPeople: {
        slug: 'mit-menschen-aus-allen-laendern-chatten',
        label: 'mit Menschen aus allen Ländern chatten',
        angle: 'Sigo bringt Erwachsene aus verschiedenen Ländern und Sprachen zusammen, während Entdecken weiterhin Profile in der Nähe bevorzugt.',
      },
      loveMaybe: {
        slug: 'grosse-liebe-online',
        label: 'große Liebe online',
        angle: 'Manche Gespräche bleiben freundschaftlich, andere werden mit der Zeit ernster — vielleicht die große Liebe oder sogar eine Ehe, aber nur wenn beide Erwachsenen es wirklich wollen.',
      },
    },
    title: `{label} — Sprachen, Sicherheit und Sigo`,
    desc: `{label} auf Sigo: privater 18+-Chat, Chat-Übersetzung während Videoanrufen und Nachrichten, Anrufe nur mit Zustimmung. Kostenlos.`,
    h1: `{label}: beginne mit Hallo statt mit einer Sprachbarriere.`,
    intro: `Sigo ist eine private Social-Discovery-App für Erwachsene ab 18, und diese Seite erklärt, wie {label} in der Praxis funktioniert: {angle} Du wählst, wem du schreibst, behältst das Tempo in der Hand und wechselst nur dann zu einem Sprach- oder Videoanruf, wenn beide zustimmen.`,
    sections: [
      [
        `So beginnt {label} auf Sigo`,
        `{angle} Öffne ein Profil, lies Bio und Interessen und schick ein einfaches Hallo in irgendeiner Sprache. Es gibt keine öffentliche Wand für eine Show, kein Follower-Rennen und keine zufällige Kamera-Roulette; der erste Kontakt ist ein privates Gespräch mit jemandem, den du ausgewählt hast, und Nachrichten können übersetzt werden, während der Chat läuft.`,
      ],
      [
        `Übersetzung, die den Menschen bewahrt`,
        `Wenn du in deiner Sprache schreibst, kann die andere Person die Übersetzung im selben Chat lesen, während deine Originalnachricht sichtbar bleibt. Dieselbe Chat-Übersetzung funktioniert für Nachrichten während eines Video- oder Sprachanrufs, sodass du einen Link teilen, eine kurze Frage stellen oder einen Witz erklären kannst, ohne den Anruf zu verlassen. Die Qualität hängt von Sprache und Text ab, und das Original bleibt immer da, um die Bedeutung zu prüfen.`,
      ],
      [
        `Anrufe nur, wenn beide Ja sagen`,
        `Ein Sprach- oder Videoanruf startet aus einem bestehenden Chat, nie aus einem öffentlichen Profil oder einem automatischen Matching. Du kannst einen Anruf ignorieren oder ablehnen und weiterschreiben, die Kamera aus lassen oder ein Gespräch jederzeit ohne Erklärung beenden. Sigo ist nur für Erwachsene ab 18, und Zustimmung gilt bei jedem Schritt, auch beim Teilen von Fotos oder beim Einschalten der Kamera.`,
      ],
      [
        `Menschen aus allen Ländern und Sprachen`,
        `Bei Sigo sind Erwachsene aus vielen Ländern und Sprachhintergründen, und Profile geben genug Kontext für ein respektvolles Gespräch. Entdecken ist profilorientiert und bevorzugt Menschen in der Nähe anhand der ungefähren Entfernung statt einer zufälligen weltweiten Roulette; dein genauer Standort wird nie angezeigt. Wenn du jemanden mit einer anderen Sprache kennenlernst, hilft die Übersetzung eine Brücke zu bauen; gute Absichten, klare Grenzen und Geduld bleiben wichtiger als jede Funktion.`,
      ],
      [
        `Liebe, Freundschaft oder etwas dazwischen`,
        `Manche öffnen Sigo für Gesellschaft, andere für Freundschaft, manche für Dates, und einige fragen sich still, ob das vielleicht die große Liebe ist oder sogar zu einer Ehe führen könnte. Sigo verspricht weder Romantik noch Ehe und verkauft keinen Match-Score; die App gibt Erwachsenen einfach einen ruhigeren Ort zum Reden. Nimm dir Zeit, achte darauf, wie dich die andere Person behandelt, schick niemals Geld oder Ausweisdokumente an jemanden, den du gerade erst kennst, und lass die Verbindung in eurem gemeinsamen Tempo wachsen.`,
      ],
    ],
    faqs: [
      [
        `Ist {label} auf Sigo kostenlos?`,
        `Sigo herunterladen, Profile ansehen und private Nachrichten senden ist kostenlos. Coins sind optional und dienen virtuellen Geschenken und einigen Extras; hat ein Videoanruf einen Coin-Preis pro Minute, zeigt Sigo ihn vor dem Verbinden. Das optionale VIP-Abo schaltet zusätzliche Funktionen frei, wo verfügbar.`,
      ],
      [
        `Übersetzt Sigo gesprochene Sprache während eines Videoanrufs?`,
        `Nein. Die gesprochene Stimme selbst wird nicht automatisch in eine Sprachübersetzung umgewandelt. Die Chat-Übersetzung funktioniert für geschriebene Nachrichten, auch für Nachrichten im Chat-Panel während eines Video- oder Sprachanrufs, und der Originaltext bleibt sichtbar, damit du die Bedeutung prüfen kannst.`,
      ],
      [
        `Kann ich wirklich Menschen aus anderen Ländern und Sprachen kennenlernen?`,
        `Sigo richtet sich an Erwachsene aus vielen Ländern und Sprachhintergründen, und die Chat-Übersetzung hilft, wenn ihr keine gemeinsame flüssige Sprache sprecht. Entdecken ist profilorientiert und bevorzugt nahe Personen mit ungefährer Entfernung statt zufälligem weltweiten Matching; dein genauer Standort wird nie angezeigt.`,
      ],
      [
        `Garantiert Sigo Liebe oder Ehe?`,
        `Nein. Sigo ist eine Social-Discovery-App, kein Matchmaking- oder Eheservice, und verspricht keine Beziehung. Manche Gespräche werden Freundschaft, manche Romanze und manche bleiben ein kurzer Chat. Beide müssen 18+ sein und es wirklich wollen; Blockieren und Melden sind bei jedem Schritt verfügbar.`,
      ],
    ],
  },

  ru: {
    topics: {
      translatedCall: {
        slug: 'videochat-s-perevodom',
        label: 'видеочат с переводом',
        angle: 'Вы можете писать на своём языке во время разговора по камере; Sigo переводит сообщения в беседе и оставляет оригинальный текст видимым.',
      },
      worldPeople: {
        slug: 'obshchenie-s-lyudmi-iz-vseh-stran',
        label: 'общение с людьми из всех стран',
        angle: 'Sigo объединяет взрослых из разных стран и с разными языками, но в разделе «Обзор» по-прежнему выше профили поблизости.',
      },
      loveMaybe: {
        slug: 'lyubov-vsey-zhizni-onlayn',
        label: 'любовь всей жизни онлайн',
        angle: 'Какие-то разговоры остаются дружескими, а какие-то постепенно становятся серьёзнее — возможно, это любовь всей жизни или даже брак, но только если оба взрослых действительно этого хотят.',
      },
    },
    title: `{label} — языки, безопасность и Sigo`,
    desc: `{label} в Sigo: приватный чат 18+, перевод в чате во время видеозвонков и сообщений, звонки только по согласию. Бесплатно.`,
    h1: `{label}: начните с приветствия, а не с языкового барьера.`,
    intro: `Sigo — приватное приложение для социальных знакомств для взрослых от 18 лет, и эта страница объясняет, как {label} работает на практике: {angle} Вы сами выбираете, кому написать, держите темп в своих руках и переходите к голосовому или видеозвонку только когда оба согласны.`,
    sections: [
      [
        `Как {label} начинается в Sigo`,
        `{angle} Откройте профиль, прочитайте био и интересы и отправьте простое приветствие на любом языке. Здесь нет публичной стены для выступлений, гонки за подписчиками и случайной камеры-рулетки; первый контакт — это личная беседа с тем, кого выбрали вы, а сообщения можно переводить по ходу чата.`,
      ],
      [
        `Перевод, который сохраняет человеческое`,
        `Когда вы пишете на своём языке, собеседник может прочитать перевод в том же чате, а ваше исходное сообщение остаётся видимым. Тот же перевод в чате работает для сообщений во время видеозвонка или голосового вызова, поэтому можно отправить ссылку, быстро спросить или объяснить шутку, не выходя из звонка. Качество зависит от языка и текста, а оригинал всегда под рукой, чтобы проверить смысл.`,
      ],
      [
        `Звонок только когда оба говорят «да»`,
        `Голосовой или видеозвонок начинается из уже существующего чата, а не из публичного профиля и не по автоматическому подбору. Вы можете проигнорировать или отклонить звонок и продолжить переписку, держать камеру выключенной или закончить разговор в любой момент без объяснений. Sigo только для взрослых 18+, и согласие действует на каждом шаге, включая отправку фото и включение камеры.`,
      ],
      [
        `Люди из всех стран и со всеми языками`,
        `В Sigo есть взрослые из многих стран и с разным языковым опытом, а профили дают достаточно контекста для уважительного разговора. Лента «Обзор» устроена вокруг профилей и отдаёт приоритет людям поблизости по приблизительному расстоянию вместо случайного мирового подбора; точное местоположение никогда не показывается. Когда вы знакомитесь с человеком, говорящим на другом языке, перевод помогает построить мост; добрые намерения, ясные границы и терпение всё равно важнее любой функции.`,
      ],
      [
        `Любовь, дружба или что-то между`,
        `Кто-то открывает Sigo ради компании, кто-то ради дружбы, кто-то ради свиданий, а кто-то тихо думает, не станет ли это любовью всей жизни или даже не приведёт ли к браку. Sigo не обещает романтику или брак и не продаёт оценку совместимости; он просто даёт взрослым более спокойное место для общения. Не спешите, смотрите, как к вам относится собеседник, никогда не отправляйте деньги или документы человеку, с которым только что познакомились, и позволяйте связи расти в комфортном для обоих темпе.`,
      ],
    ],
    faqs: [
      [
        `{label} в Sigo бесплатный?`,
        `Скачивание Sigo, просмотр профилей и личные сообщения бесплатны. Монеты необязательны и нужны для виртуальных подарков и отдельных дополнений; если у видеозвонка есть цена в монетах за минуту, Sigo показывает её до соединения. Необязательная подписка VIP открывает дополнительные функции там, где доступна.`,
      ],
      [
        `Переводит ли Sigo звук речи во время видеозвонка?`,
        `Нет. Сама звучащая речь не превращается в автоматический речевой перевод. Перевод в чате работает с письменными сообщениями, включая сообщения в панели чата во время видеозвонка или голосового вызова, а исходный текст остаётся видимым, чтобы проверить смысл.`,
      ],
      [
        `Можно ли действительно познакомиться с людьми из других стран и языков?`,
        `Sigo создан для взрослых из многих стран и с разным языковым опытом, а перевод в чате помогает, когда вы не говорите на одном языке свободно. Обзор основан на профилях и отдаёт приоритет людям поблизости с приблизительным расстоянием вместо случайного мирового подбора; точное местоположение никогда не показывается.`,
      ],
      [
        `Гарантирует ли Sigo любовь или брак?`,
        `Нет. Sigo — приложение для социальных знакомств, а не служба сватовства или брака, и оно не обещает отношений. Одни разговоры становятся дружбой, другие романтикой, третьи остаются коротким чатом. Оба должны быть старше 18 и действительно хотеть общения; блокировка и жалоба доступны на каждом шаге.`,
      ],
    ],
  },

  hi: {
    topics: {
      translatedCall: {
        slug: 'anuvadit-video-chat',
        label: 'अनुवाद सहित वीडियो चैट',
        angle: 'कैमरे पर बात करते समय आप अपनी भाषा में टाइप कर सकते हैं; Sigo बातचीत के मैसेज का अनुवाद करता है और मूल टेक्स्ट दिखता रहता है।',
      },
      worldPeople: {
        slug: 'har-desh-ke-log-se-chat',
        label: 'हर देश के लोगों से चैट',
        angle: 'Sigo अलग-अलग देशों और भाषाओं के वयस्कों को जोड़ता है, जबकि डिस्कवर अब भी आस-पास के प्रोफाइल को प्राथमिकता देता है।',
      },
      loveMaybe: {
        slug: 'zindagi-ki-mohabbat-online',
        label: 'ज़िंदगी की मोहब्बत ऑनलाइन',
        angle: 'कुछ बातचीत दोस्ती रह जाती हैं और कुछ धीरे-धीरे गंभीर हो सकती हैं — शायद ज़िंदगी की मोहब्बत या शादी तक, लेकिन तभी जब दोनों वयस्क सच में चाहें।',
      },
    },
    title: `{label} — भाषा, सुरक्षा और Sigo`,
    desc: `Sigo पर {label}: निजी 18+ चैट, वीडियो कॉल और मैसेज में चैट अनुवाद, और सहमति पर ही कॉल। मुफ्त डाउनलोड।`,
    h1: `{label}: भाषा की दीवार नहीं, एक नमस्ते से शुरुआत।`,
    intro: `Sigo 18 वर्ष और उससे अधिक उम्र के वयस्कों के लिए निजी सोशल डिस्कवरी ऐप है, और यह पेज बताता है कि {label} असल में कैसे काम करता है: {angle} किसे मैसेज करना है यह आप तय करते हैं, बातचीत की रफ्तार आपके हाथ में रहती है और वॉइस या वीडियो कॉल पर तभी जाते हैं जब दोनों सहमत हों।`,
    sections: [
      [
        `Sigo पर {label} कैसे शुरू होता है`,
        `{angle} प्रोफाइल खोलें, बायो और रुचियां पढ़ें और किसी भी भाषा में सरल नमस्ते भेजें। कोई पब्लिक दीवार नहीं जहां दिखावा हो, न फॉलोअर की दौड़ और न रैंडम कैमरा रूलेट; पहला संपर्क उसी व्यक्ति से निजी बातचीत है जिसे आपने चुना, और चैट आगे बढ़ने के साथ मैसेज का अनुवाद हो सकता है।`,
      ],
      [
        `इंसान को बनाए रखने वाला अनुवाद`,
        `जब आप अपनी भाषा में लिखते हैं, तो सामने वाला उसी चैट में अनुवाद पढ़ सकता है और आपका मूल संदेश भी दिखता रहता है। यही चैट अनुवाद वीडियो या वॉइस कॉल के दौरान भेजे गए मैसेज पर भी काम करता है, इसलिए आप कॉल छोड़े बिना लिंक साझा कर सकते हैं, जल्दी सवाल पूछ सकते हैं या कोई मजाक समझा सकते हैं। अनुवाद की गुणवत्ता भाषा और टेक्स्ट पर निर्भर करती है, और अर्थ जांचने के लिए मूल संदेश हमेशा मौजूद रहता है।`,
      ],
      [
        `कॉल तभी जब दोनों हां कहें`,
        `वॉइस या वीडियो कॉल मौजूदा चैट से शुरू होता है, किसी पब्लिक प्रोफाइल या ऑटोमैटिक मैचिंग से नहीं। आप कॉल अनदेखा कर सकते हैं, मना करके लिखना जारी रख सकते हैं, कैमरा बंद रख सकते हैं या बिना कारण बताए कभी भी बातचीत खत्म कर सकते हैं। Sigo केवल 18+ वयस्कों के लिए है और फोटो साझा करने या कैमरा खोलने सहित हर कदम पर सहमति जरूरी है।`,
      ],
      [
        `हर देश, हर भाषा के लोग`,
        `Sigo में कई देशों और भाषाई पृष्ठभूमियों के वयस्क हैं, और प्रोफाइल में सम्मानजनक बातचीत शुरू करने लायक जानकारी होती है। डिस्कवर फीड प्रोफाइल-फर्स्ट है और दुनिया भर की रैंडम रूलेट के बजाय अनुमानित दूरी से आस-पास के लोगों को प्राथमिकता देता है, इसलिए आपकी सटीक लोकेशन कभी नहीं दिखती। जब आप किसी दूसरी भाषा वाले व्यक्ति से मिलते हैं, तो अनुवाद पुल का काम करता है; अच्छी नीयत, स्पष्ट सीमाएं और धैर्य फिर भी किसी भी फीचर से ज्यादा मायने रखते हैं।`,
      ],
      [
        `प्यार, दोस्ती या बीच का रास्ता`,
        `कुछ लोग Sigo में साथ के लिए आते हैं, कुछ दोस्ती के लिए, कुछ डेटिंग के लिए और कुछ चुपचाप सोचते हैं कि कहीं यही ज़िंदगी की मोहब्बत हो या शादी तक पहुंच जाए। Sigo रोमांस या शादी का वादा नहीं करता और न ही मैच स्कोर बेचता है; यह वयस्कों को बात करने की शांत जगह देता है। जल्दबाजी न करें, देखें कि दूसरा व्यक्ति आपके साथ कैसा व्यवहार करता है, अभी-अभी मिले किसी व्यक्ति को कभी पैसे या पहचान पत्र न भेजें, और रिश्ते को दोनों की सहूलियत वाली रफ्तार से बढ़ने दें।`,
      ],
    ],
    faqs: [
      [
        `क्या Sigo पर {label} मुफ्त है?`,
        `Sigo डाउनलोड करना, प्रोफाइल देखना और निजी मैसेज भेजना मुफ्त है। सिक्के वैकल्पिक हैं और वर्चुअल गिफ्ट व कुछ एक्स्ट्रा के लिए हैं; यदि वीडियो कॉल में प्रति मिनट सिक्के की दर है तो Sigo कनेक्ट होने से पहले दिखाता है। वैकल्पिक VIP सदस्यता उपलब्ध जगहों पर अतिरिक्त सुविधाएं देती है।`,
      ],
      [
        `क्या Sigo वीडियो कॉल में बोले जाने वाले ऑडियो का अनुवाद करता है?`,
        `नहीं। बोली जाने वाली आवाज अपने आप स्पीच अनुवाद में नहीं बदलती। चैट अनुवाद लिखित संदेशों पर काम करता है, जिनमें वीडियो या वॉइस कॉल के दौरान चैट पैनल में भेजे संदेश भी शामिल हैं, और अर्थ जांचने के लिए मूल टेक्स्ट दिखता रहता है।`,
      ],
      [
        `क्या मैं सचमुच दूसरे देशों और भाषाओं के लोगों से मिल सकता हूं?`,
        `Sigo कई देशों और भाषाई पृष्ठभूमियों के वयस्कों के लिए है, और जब आपकी कोई साझा धाराप्रवाह भाषा न हो तो चैट अनुवाद मदद करता है। डिस्कवर प्रोफाइल-फर्स्ट है और रैंडम दुनिया भर की मैचिंग के बजाय अनुमानित दूरी वाले आस-पास के लोगों को प्राथमिकता देता है; सटीक लोकेशन कभी नहीं दिखती।`,
      ],
      [
        `क्या Sigo प्यार या शादी की गारंटी देता है?`,
        `नहीं। Sigo एक सोशल डिस्कवरी ऐप है, मैट्रिमोनियल या शादी की सेवा नहीं, और रिश्ते का वादा नहीं करता। कुछ बातचीत दोस्ती बनती है, कुछ रोमांस और कुछ छोटी चैट रह जाती हैं। दोनों 18+ और सच में इच्छुक होने चाहिए; हर कदम पर ब्लॉक और रिपोर्ट उपलब्ध हैं।`,
      ],
    ],
  },

  id: {
    topics: {
      translatedCall: {
        slug: 'video-chat-dengan-terjemahan',
        label: 'video chat dengan terjemahan',
        angle: 'Kamu bisa mengetik dalam bahasamu saat mengobrol lewat kamera; Sigo menerjemahkan pesan di percakapan dan tetap menampilkan teks aslinya.',
      },
      worldPeople: {
        slug: 'chat-dengan-orang-dari-semua-negara',
        label: 'chat dengan orang dari semua negara',
        angle: 'Sigo mempertemukan orang dewasa dari berbagai negara dan bahasa, meski Discover tetap mengutamakan profil terdekat.',
      },
      loveMaybe: {
        slug: 'cinta-sejati-online',
        label: 'cinta sejati online',
        angle: 'Ada percakapan yang tetap berteman dan ada yang perlahan menjadi serius — mungkin cinta sejati atau bahkan pernikahan, tetapi hanya jika kedua orang dewasa benar-benar menginginkannya.',
      },
    },
    title: `{label} — bahasa, keamanan, dan Sigo`,
    desc: `{label} di Sigo: chat privat 18+, terjemahan dalam chat saat video call dan pesan, serta panggilan hanya dengan persetujuan. Gratis.`,
    h1: `{label}: mulai dengan sapaan, bukan tembok bahasa.`,
    intro: `Sigo adalah aplikasi penemuan sosial privat untuk orang dewasa 18 tahun ke atas, dan halaman ini menjelaskan cara {label} bekerja dalam praktik: {angle} Kamu memilih siapa yang diajak bicara, memegang tempo percakapan, dan beralih ke panggilan suara atau video hanya saat kedua orang setuju.`,
    sections: [
      [
        `Bagaimana {label} dimulai di Sigo`,
        `{angle} Buka profil, baca bio dan minat, lalu kirim sapaan sederhana dalam bahasa apa pun. Tidak ada dinding publik untuk pamer, tidak ada perlombaan pengikut, dan tidak ada roulette kamera acak; kontak pertama adalah percakapan privat dengan seseorang yang kamu pilih, dan pesan bisa diterjemahkan seiring chat berjalan.`,
      ],
      [
        `Terjemahan yang menjaga sisi manusia`,
        `Saat kamu menulis dalam bahasamu, orang lain bisa membaca terjemahan di chat yang sama sementara pesan aslimu tetap terlihat. Terjemahan dalam chat yang sama juga bekerja untuk pesan yang dikirim selama video atau panggilan suara, jadi kamu bisa membagikan tautan, bertanya singkat, atau menjelaskan lelucon tanpa keluar dari panggilan. Kualitas terjemahan bergantung pada bahasa dan teks, dan teks asli selalu ada untuk memeriksa makna.`,
      ],
      [
        `Panggilan hanya terjadi jika keduanya setuju`,
        `Panggilan suara atau video dimulai dari chat yang sudah ada, bukan dari profil publik atau pencocokan otomatis. Kamu bisa mengabaikan atau menolak panggilan dan tetap menulis, membiarkan kamera mati, atau mengakhiri percakapan kapan saja tanpa penjelasan. Sigo khusus untuk orang dewasa 18+ dan persetujuan berlaku di setiap langkah, termasuk saat berbagi foto atau menyalakan kamera.`,
      ],
      [
        `Orang dari semua negara dan semua bahasa`,
        `Di Sigo ada orang dewasa dari banyak negara dan latar bahasa, dan profil memberi konteks cukup untuk memulai percakapan yang sopan. Feed Discover mengutamakan profil dan orang terdekat berdasarkan perkiraan jarak alih-alih roulette dunia acak, jadi lokasi persis kamu tidak pernah ditampilkan. Saat bertemu seseorang yang berbicara bahasa lain, terjemahan membantu menjembatani perbedaan; niat baik, batas yang jelas, dan kesabaran tetap lebih penting daripada fitur apa pun.`,
      ],
      [
        `Cinta, persahabatan, atau di antaranya`,
        `Sebagian orang membuka Sigo untuk teman bicara, sebagian untuk persahabatan, sebagian untuk kencan, dan sebagian diam-diam bertanya-tanya apakah ini bisa menjadi cinta sejati atau bahkan berujung pernikahan. Sigo tidak menjanjikan romansa atau pernikahan dan tidak menjual skor kecocokan; aplikasi ini memberi orang dewasa tempat yang lebih tenang untuk berbicara. Beri waktu, perhatikan bagaimana orang lain memperlakukanmu, jangan pernah mengirim uang atau dokumen identitas ke orang yang baru dikenal, dan biarkan hubungan tumbuh dengan tempo yang nyaman bagi kalian berdua.`,
      ],
    ],
    faqs: [
      [
        `Apakah {label} gratis di Sigo?`,
        `Mengunduh Sigo, melihat profil, dan mengirim pesan privat itu gratis. Coin bersifat opsional dan dipakai untuk hadiah virtual serta beberapa ekstra; jika video call punya tarif coin per menit, Sigo menampilkannya sebelum tersambung. Langganan VIP opsional menambah fitur ekstra di mana tersedia.`,
      ],
      [
        `Apakah Sigo menerjemahkan audio ucapan saat video call?`,
        `Tidak. Suara yang diucapkan tidak otomatis diubah menjadi terjemahan suara. Terjemahan dalam chat bekerja pada pesan tertulis, termasuk pesan yang dikirim di panel chat selama video atau panggilan suara, dan teks asli tetap terlihat agar kamu bisa memeriksa makna.`,
      ],
      [
        `Apakah aku benar-benar bisa bertemu orang dari negara dan bahasa lain?`,
        `Sigo untuk orang dewasa dari banyak negara dan latar bahasa, dan terjemahan di chat membantu saat kalian tidak berbagi bahasa yang lancar. Discover mengutamakan profil dan memprioritaskan orang terdekat dengan perkiraan jarak alih-alih pencocokan dunia acak; lokasi persis kamu tidak pernah ditampilkan.`,
      ],
      [
        `Apakah Sigo menjamin cinta atau pernikahan?`,
        `Tidak. Sigo adalah aplikasi penemuan sosial, bukan layanan jodoh atau pernikahan, dan tidak menjanjikan hubungan. Sebagian percakapan menjadi persahabatan, sebagian romansa, dan sebagian tetap chat singkat. Keduanya harus 18+ dan benar-benar mau; blokir dan laporkan tersedia di setiap langkah.`,
      ],
    ],
  },

  th: {
    topics: {
      translatedCall: {
        slug: 'widieochat-phrom-plae',
        label: 'วิดีโอแชทพร้อมแปล',
        angle: 'คุณพิมพ์เป็นภาษาของตัวเองได้ระหว่างคุยผ่านกล้อง Sigo จะแปลข้อความในบทสนทนาและยังคงให้ข้อความต้นฉบับมองเห็นได้',
      },
      worldPeople: {
        slug: 'chatt-kap-khon-thuk-prathet',
        label: 'แชทกับคนจากทุกประเทศ',
        angle: 'Sigo รวมผู้ใหญ่จากหลายประเทศและหลายภาษามาไว้ด้วยกัน ขณะที่การค้นพบยังให้ความสำคัญกับโปรไฟล์ใกล้ตัวก่อน',
      },
      loveMaybe: {
        slug: 'khwam-rak-khxng-chiwit-online',
        label: 'ความรักของชีวิตออนไลน์',
        angle: 'بعضบทสนทนากลายเป็นมิตรภาพ และบางบทสนทนาค่อย ๆ กลายเป็นจริงจังขึ้น — อาจเป็นความรักของชีวิตหรือถึงขั้นแต่งงาน แต่เฉพาะเมื่อผู้ใหญ่ทั้งสองคนต้องการจริง ๆ',
      },
    },
    title: `{label} — ภาษา ความปลอดภัย และ Sigo`,
    desc: `{label} บน Sigo: แชทส่วนตัว 18+ แปลข้อความในแชทระหว่างวิดีโอคอลและข้อความ และโทรเฉพาะเมื่อทั้งสองฝ่ายยินยอม ดาวน์โหลดฟรี`,
    h1: `{label}: เริ่มด้วยคำทักทาย ไม่ใช่กำแพงภาษา`,
    intro: `Sigo คือแอปค้นพบสังคมส่วนตัวสำหรับผู้ใหญ่อายุ 18 ปีขึ้นไป และหน้านี้อธิบายว่า {label} ทำงานอย่างไรจริง ๆ: {angle} คุณเลือกเองว่าจะคุยกับใคร ควบคุมจังหวะการคุยได้เอง และจะเปลี่ยนไปโทรเสียงหรือวิดีโอเมื่อทั้งสองฝ่ายตกลงกันเท่านั้น`,
    sections: [
      [
        `{label} เริ่มต้นอย่างไรบน Sigo`,
        `{angle} เปิดโปรไฟล์ อ่านประวัติและความสนใจ แล้วส่งคำทักทายง่าย ๆ ในภาษาใดก็ได้ ไม่มีผนังสาธารณะให้แสดงตัว ไม่มีการแข่งกันผู้ติดตาม และไม่มีรูเล็ตกล้องสุ่ม; การติดต่อครั้งแรกคือบทสนทนาส่วนตัวกับคนที่คุณเลือก และข้อความสามารถแปลได้ขณะแชทดำเนินไป`,
      ],
      [
        `การแปลที่ยังคงความเป็นมนุษย์`,
        `เมื่อคุณเขียนเป็นภาษาของตัวเอง อีกฝ่ายอ่านคำแปลได้ในแชทเดียวกันโดยที่ข้อความต้นฉบับของคุณยังมองเห็นได้ การแปลในแชทแบบเดียวกันยังใช้ได้กับข้อความที่ส่งระหว่างวิดีโอคอลหรือเสียงคอล คุณจึงแชร์ลิงก์ ถามสั้น ๆ หรืออธิบายมุกได้โดยไม่ต้องออกจากการโทร คุณภาพการแปลขึ้นอยู่กับภาษาและข้อความ และต้นฉบับยังอยู่ให้ตรวจความหมายเสมอ`,
      ],
      [
        `การโทรเกิดเมื่อทั้งสองฝ่ายตอบตกลง`,
        `การโทรเสียงหรือวิดีโอเริ่มจากแชทที่มีอยู่แล้ว ไม่ใช่จากโปรไฟล์สาธารณะหรือการจับคู่อัตโนมัติ คุณเพิกเฉยหรือปฏิเสธสายแล้วพิมพ์ต่อได้ ปิดกล้องไว้ได้ หรือจบการสนทนาเมื่อไหร่ก็ได้โดยไม่ต้องอธิบาย Sigo สำหรับผู้ใหญ่อายุ 18+ เท่านั้น และต้องได้รับความยินยอมในทุกขั้นตอน รวมถึงการแชร์รูปหรือเปิดกล้อง`,
      ],
      [
        `ผู้คนจากทุกประเทศและทุกภาษา`,
        `Sigo มีผู้ใหญ่จากหลายประเทศและหลายภูมิหลังทางภาษา และโปรไฟล์มีข้อมูลพอให้เริ่มบทสนทนาอย่างสุภาพ ฟีดค้นพบเน้นโปรไฟล์และให้ความสำคัญกับคนใกล้ตัวตามระยะทางโดยประมาณแทนรูเล็ตทั่วโลกแบบสุ่ม ตำแหน่งที่แน่นอนของคุณจึงไม่ถูกแสดง เมื่อพบคนที่พูดภาษาอื่น การแปลช่วยเชื่อมช่องว่าง แต่เจตนาดี ขอบเขตชัดเจน และความอดทนยังสำคัญกว่าฟีเจอร์ใด ๆ`,
      ],
      [
        `ความรัก มิตรภาพ หรือระหว่างนั้น`,
        `บางคนเปิด Sigo เพื่อหาเพื่อนคุย บางคนหาเพื่อนสนิท บางคนหาคนเดต และบางคนแอบคิดว่านี่อาจเป็นความรักของชีวิตหรือนำไปสู่การแต่งงาน Sigo ไม่ได้สัญญาความโรแมนติกหรือการแต่งงาน และไม่ได้ขายคะแนนความเข้ากัน มันแค่ให้พื้นที่สงบ ๆ กับผู้ใหญ่ในการคุยกัน ใช้เวลาค่อย ๆ ดูว่าอีกฝ่ายปฏิบัติต่อคุณอย่างไร อย่าส่งเงินหรือเอกสารยืนยันตัวตนให้คนที่เพิ่งรู้จัก และปล่อยให้ความสัมพันธ์เติบโตในจังหวะที่ทั้งสองคนสบายใจ`,
      ],
    ],
    faqs: [
      [
        `{label} ฟรีบน Sigo ไหม`,
        `ดาวน์โหลด Sigo ดูโปรไฟล์ และส่งข้อความส่วนตัวฟรี เหรียญเป็นตัวเลือกเสริมและใช้สำหรับของขวัญเสมือนและฟีเจอร์บางอย่าง หากวิดีโอคอลมีอัตราเหรียญต่อนาที Sigo จะแสดงก่อนเชื่อมต่อ การสมัคร VIP เป็นตัวเลือกเสริมและเพิ่มฟีเจอร์บางอย่างตามที่มีให้`,
      ],
      [
        `Sigo แปลเสียงพูดระหว่างวิดีโอคอลไหม`,
        `ไม่ เสียงพูดเองจะไม่ถูกแปลงเป็นการแปลเสียงอัตโนมัติ การแปลในแชทใช้กับข้อความที่พิมพ์ รวมถึงข้อความในแผงแชทระหว่างวิดีโอคอลหรือเสียงคอล และข้อความต้นฉบับยังมองเห็นได้เพื่อตรวจสอบความหมาย`,
      ],
      [
        `ฉันจะได้รู้จักคนจากประเทศและภาษาอื่นจริง ๆ ไหม`,
        `Sigo สำหรับผู้ใหญ่จากหลายประเทศและหลายภูมิหลังทางภาษา และการแปลในแชทช่วยเมื่อคุณไม่มีความคล่องในภาษาที่ใช้ร่วมกัน การค้นพบเน้นโปรไฟล์และให้ความสำคัญกับคนใกล้ตัวด้วยระยะทางโดยประมาณแทนการจับคู่ทั่วโลกแบบสุ่ม ตำแหน่งที่แน่นอนของคุณไม่ถูกแสดง`,
      ],
      [
        `Sigo รับประกันความรักหรือการแต่งงานไหม`,
        `ไม่ Sigo เป็นแอปค้นพบสังคม ไม่ใช่บริการจับคู่หรือแต่งงาน และไม่สัญญาความสัมพันธ์ บางบทสนทนากลายเป็นมิตรภาพ บางบทสนทนาเป็นความรัก และบางบทสนทนาเป็นแค่แชทสั้น ๆ ทั้งสองฝ่ายต้องอายุ 18+ และเต็มใจจริง ๆ และมีบล็อกกับรายงานได้ในทุกขั้นตอน`,
      ],
    ],
  },

  ja: {
    topics: {
      translatedCall: {
        slug: 'honyaku-tsuki-bideo-chatto',
        label: '翻訳付きビデオチャット',
        angle: 'カメラ越しに話しながら自分の言語で入力できます。Sigo は会話内のメッセージを翻訳し、原文も見えるままにします。',
      },
      worldPeople: {
        slug: 'sekai-no-hito-to-chatto',
        label: '世界中の人とチャット',
        angle: 'Sigo はさまざまな国や言語の大人をつなぎますが、Discover は今も近くのプロフィールを優先します。',
      },
      loveMaybe: {
        slug: 'unmei-no-koibito-online',
        label: '運命の人をオンラインで',
        angle: '友情のままの会話もあれば、少しずつ真剣になっていく会話もあります。運命の人や結婚につながるかもしれませんが、それは二人の大人が本当に望んだときだけです。',
      },
    },
    title: `{label} — 言語、安全、Sigo`,
    desc: `Sigo の{label}：18+ のプライベートチャット、ビデオ通話中とメッセージのチャット内翻訳、同意したときだけの通話。無料ダウンロードして安心して始めよう。`,
    h1: `{label}：言葉の壁ではなく、こんにちはから。`,
    intro: `Sigo は18歳以上の大人向けのプライベートなソーシャルディスカバリーアプリです。このページでは{label}が実際にどう動くかを説明します：{angle} 誰にメッセージするかを選び、ペースを自分で決め、二人が同意したときだけ音声通話やビデオ通話に進めます。`,
    sections: [
      [
        `Sigo で{label}が始まるまで`,
        `{angle} プロフィールを開いて自己紹介や興味を読み、どの言語でも簡単な挨拶を送ります。見せびらかす公開ウォールも、フォロワー競争も、ランダムなカメラルーレットもありません。最初の接触は自分で選んだ相手とのプライベートな会話で、チャットが進むにつれてメッセージを翻訳できます。`,
      ],
      [
        `人間らしさを残す翻訳`,
        `自分の言語で書くと、相手は同じチャット内で翻訳を読め、あなたの原文も見えたままになります。同じチャット内翻訳はビデオ通話や音声通話中に送るメッセージにも使えるので、通話を離れずにリンクを共有したり、簡単な質問をしたり、冗談を説明したりできます。翻訳の品質は言語や文章によって異なり、意味を確認できるよう原文は常に残ります。`,
      ],
      [
        `通話は二人が「はい」と言ったときだけ`,
        `音声通話やビデオ通話は既存のチャットから始まり、公開プロフィールや自動マッチングからは始まりません。通話を無視・拒否してチャットを続けたり、カメラをオフにしたり、理由を言わずにいつでも会話を終えたりできます。Sigo は18歳以上の大人専用で、写真の共有やカメラのオンを含め、すべてのステップで同意がルールです。`,
      ],
      [
        `あらゆる国、あらゆる言語の人々`,
        `Sigo には多くの国や言語背景の大人が参加しており、プロフィールには敬意ある会話を始めるための情報があります。Discover はプロフィール優先で、世界規模のランダムなルーレットではなく、おおよその距離で近くの人を優先するため、正確な位置は表示されません。別の言語を話す人と出会ったときは翻訳が橋渡しをしますが、善意、明確な境界、そして忍耐はどんな機能よりも大切です。`,
      ],
      [
        `恋愛、友情、そのあいだの何か`,
        `話し相手を求めて Sigo を開く人もいれば、友情やデートを求める人もいて、静かに「これは運命の人かもしれない」「結婚につながるかもしれない」と考える人もいます。Sigo はロマンスや結婚を約束せず、相性スコアも売りません。ただ大人に落ち着いて話せる場所を提供します。急がず、相手が自分をどう扱うかを見て、知り合ったばかりの人にお金や身分証明書を送らず、二人が心地よいペースで関係を育ててください。`,
      ],
    ],
    faqs: [
      [
        `Sigo の{label}は無料ですか？`,
        `Sigo のダウンロード、プロフィール閲覧、プライベートメッセージは無料です。コインは任意で、バーチャルギフトや一部の追加機能に使います。ビデオ通話に1分あたりのコイン料金がある場合は接続前に表示されます。任意の VIP サブスクリプションは対応地域で追加機能を提供します。`,
      ],
      [
        `ビデオ通話中の音声も Sigo が翻訳しますか？`,
        `いいえ。話し声そのものが自動の音声翻訳に変わるわけではありません。チャット内翻訳は書き込んだメッセージに適用され、ビデオ通話や音声通話中にチャット欄に送るメッセージも含まれます。意味を確認できるよう原文も表示されたままです。`,
      ],
      [
        `本当に他の国や言語の人と出会えますか？`,
        `Sigo は多くの国や言語背景の大人向けで、共通の流暢な言語がないときはチャット内翻訳が役立ちます。Discover はプロフィール優先で、ランダムな世界規模マッチングではなく、おおよその距離で近くの人を優先します。正確な位置は表示されません。`,
      ],
      [
        `Sigo は恋愛や結婚を保証しますか？`,
        `いいえ。Sigo はソーシャルディスカバリーアプリで、結婚相談所やマッチングサービスではなく、関係を約束しません。友情になる会話も、ロマンスになる会話も、短いチャットで終わる会話もあります。二人とも18歳以上で本当に望んでいる必要があり、ブロックと通報はいつでも使えます。`,
      ],
    ],
  },

  ko: {
    topics: {
      translatedCall: {
        slug: 'beonyeok-bidieo-chaeting',
        label: '번역 영상 채팅',
        angle: '카메라로 대화하면서 내 언어로 입력할 수 있습니다. Sigo가 대화 속 메시지를 번역하고 원문도 그대로 보여 줍니다.',
      },
      worldPeople: {
        slug: 'jeon-segye-saramdeul-gwa-chaeting',
        label: '전 세계 사람들과 채팅',
        angle: 'Sigo는 다양한 국가와 언어의 성인을 연결하지만, 둘러보기는 여전히 가까운 프로필을 우선합니다.',
      },
      loveMaybe: {
        slug: 'unmyeong-ui-sarang-online',
        label: '운명의 사랑 온라인',
        angle: '어떤 대화는 친구로 남고 어떤 대화는 조금씩 진지해집니다. 운명의 사랑이나 결혼으로 이어질 수도 있지만, 두 성인이 정말로 원할 때만 가능합니다.',
      },
    },
    title: `{label} — 언어, 안전, Sigo`,
    desc: `Sigo의 {label}: 18+ 비공개 채팅, 영상 통화와 메시지의 채팅 내 번역, 합의할 때만 통화. 무료 다운로드하고 편안하게 시작하세요.`,
    h1: `{label}: 언어 장벽이 아닌 인사로 시작하세요.`,
    intro: `Sigo는 18세 이상 성인을 위한 비공개 소셜 디스커버리 앱이며, 이 페이지는 {label}이 실제로 어떻게 작동하는지 설명합니다: {angle} 누구에게 메시지를 보낼지 선택하고 대화 속도를 스스로 조절하며, 두 사람이 모두 동의할 때만 음성 또는 영상 통화로 넘어갑니다.`,
    sections: [
      [
        `Sigo에서 {label} 시작하기`,
        `{angle} 프로필을 열어 소개와 관심사를 읽고 어떤 언어로든 간단히 인사해 보세요. 과시할 공개 타임라인도, 팔로워 경쟁도, 무작위 카메라 룰렛도 없습니다. 첫 연락은 내가 선택한 사람과의 비공개 대화이며, 채팅이 진행되면서 메시지를 번역할 수 있습니다.`,
      ],
      [
        `사람다움을 지키는 번역`,
        `내 언어로 쓰면 상대방은 같은 채팅 안에서 번역을 읽을 수 있고 내 원문은 계속 보입니다. 같은 채팅 내 번역은 영상 통화나 음성 통화 중에 보내는 메시지에도 작동하므로, 통화를 나가지 않고 링크를 공유하거나 짧게 질문하거나 농담을 설명할 수 있습니다. 번역 품질은 언어와 문장에 따라 달라지며, 의미를 확인할 수 있도록 원문이 항상 남아 있습니다.`,
      ],
      [
        `통화는 둘 다 동의할 때만`,
        `음성 또는 영상 통화는 기존 채팅에서 시작하며, 공개 프로필이나 자동 매칭에서 시작되지 않습니다. 통화를 무시하거나 거절하고 계속 채팅할 수 있고, 카메라를 꺼 둘 수 있으며, 이유 없이 언제든 대화를 끝낼 수 있습니다. Sigo는 18세 이상 성인 전용이며, 사진 공유나 카메라 켜기까지 모든 단계에서 동의가 원칙입니다.`,
      ],
      [
        `모든 나라, 모든 언어의 사람들`,
        `Sigo에는 다양한 국가와 언어 배경의 성인이 있으며, 프로필에는 존중하는 대화를 시작할 만한 정보가 있습니다. 둘러보기는 프로필 중심이며 전 세계 무작위 룰렛 대신 대략적인 거리로 가까운 사람을 우선하므로 정확한 위치는 표시되지 않습니다. 다른 언어를 쓰는 사람을 만나면 번역이 다리를 놓아 주지만, 선한 의도와 분명한 경계, 인내는 어떤 기능보다 중요합니다.`,
      ],
      [
        `사랑, 우정, 그 사이의 무언가`,
        `어떤 사람은 대화 상대를 위해, 어떤 사람은 친구를 위해, 어떤 사람은 데이트를 위해 Sigo를 열고, 어떤 사람은 조용히 이 사람이 운명의 사랑일지 결혼까지 이어질지 생각합니다. Sigo는 로맨스나 결혼을 약속하지 않고 궁합 점수를 팔지도 않습니다. 그저 성인에게 더 차분하게 대화할 공간을 줍니다. 서두르지 말고 상대가 나를 어떻게 대하는지 살피고, 방금 만난 사람에게 돈이나 신분증을 절대 보내지 말며, 두 사람이 편안한 속도로 관계를 키워 가세요.`,
      ],
    ],
    faqs: [
      [
        `Sigo에서 {label}은 무료인가요?`,
        `Sigo 다운로드, 프로필 보기, 비공개 메시지 보내기는 무료입니다. 코인은 선택 사항이며 가상 선물과 일부 추가 기능에 사용됩니다. 영상 통화에 분당 코인 요금이 있으면 연결 전에 표시됩니다. 선택형 VIP 구독은 제공되는 지역에서 추가 기능을 제공합니다.`,
      ],
      [
        `영상 통화 중 말소리도 Sigo가 번역하나요?`,
        `아니요. 말소리 자체가 자동 음성 번역으로 바뀌지는 않습니다. 채팅 내 번역은 작성한 메시지에 작동하며, 영상 또는 음성 통화 중 채팅 패널에 보내는 메시지도 포함됩니다. 의미를 확인할 수 있도록 원문은 계속 표시됩니다.`,
      ],
      [
        `다른 나라와 언어의 사람을 실제로 만날 수 있나요?`,
        `Sigo는 다양한 국가와 언어 배경의 성인을 위한 앱이며, 유창하게 통하는 공통 언어가 없을 때 채팅 내 번역이 도움이 됩니다. 둘러보기는 프로필 중심이고 무작위 전 세계 매칭 대신 대략적인 거리로 가까운 사람을 우선합니다. 정확한 위치는 표시되지 않습니다.`,
      ],
      [
        `Sigo가 사랑이나 결혼을 보장하나요?`,
        `아니요. Sigo는 소셜 디스커버리 앱이며 중매나 결혼 서비스가 아니고 관계를 약속하지 않습니다. 어떤 대화는 우정이 되고 어떤 대화는 로맨스가 되며 어떤 대화는 짧게 끝납니다. 두 사람 모두 18세 이상이어야 하고 진심으로 원해야 하며, 차단과 신고는 언제든 가능합니다.`,
      ],
    ],
  },

  zh: {
    topics: {
      translatedCall: {
        slug: 'fanyi-shipin-liaotian',
        label: '翻译视频聊天',
        angle: '视频通话时你可以用自己的语言打字；Sigo 会翻译对话中的消息，并保留原文可见。',
      },
      worldPeople: {
        slug: 'he-shijie-geguo-de-ren-liaotian',
        label: '和世界各国的人聊天',
        angle: 'Sigo 汇集来自不同国家和语言的成年人，而发现页仍优先展示附近的人。',
      },
      loveMaybe: {
        slug: 'zhenai-yu-hunyin-online',
        label: '真爱与婚姻在线',
        angle: '有些对话停留在友情，有些会慢慢变成更认真的关系——也许是真爱甚至婚姻，但前提是两位成年人都真心愿意。',
      },
    },
    title: `{label} — 语言、安全与 Sigo`,
    desc: `Sigo 的{label}：18+ 私密聊天，视频通话和消息中的聊天内翻译，仅在双方同意时通话。免费下载，在私密空间里安心开始对话，随时可以停止或离开，无需公开动态。`,
    h1: `{label}：从一句你好开始，而不是语言障碍。`,
    intro: `Sigo 是一款面向 18 岁及以上成年人的私密社交发现应用。本页说明{label}在实践中如何运作：{angle} 你选择给谁发消息，自己掌控节奏，并且只有双方都同意时才进入语音或视频通话。`,
    sections: [
      [
        `在 Sigo 上{label}如何开始`,
        `{angle} 打开一个资料，读读简介和兴趣，用任何语言发一句简单的你好。没有需要表演的公开墙，没有粉丝竞赛，也没有随机摄像头轮盘；第一次接触是你选择的人之间的私密对话，聊天推进时消息可以翻译。`,
      ],
      [
        `保留人情味的翻译`,
        `当你用自己的语言写信时，对方可以在同一个聊天里读译文，而你的原文仍然可见。同样的聊天内翻译也适用于视频或语音通话期间发送的消息，因此你不用离开通话就能分享链接、快速提问或解释一个笑话。翻译质量取决于语言和文本，原文始终保留，方便你核对意思。`,
      ],
      [
        `只有双方同意才会通话`,
        `语音或视频通话从已有聊天开始，绝不会从公开资料或自动匹配发起。你可以忽略或拒绝来电并继续打字，可以保持摄像头关闭，也可以随时结束对话而无需解释。Sigo 仅限 18 岁以上成年人，每一步都需要同意，包括分享照片或打开摄像头。`,
      ],
      [
        `来自各个国家和语言的人`,
        `Sigo 上有许多国家和语言背景的成年人，资料中有足够的信息来开始一段有礼貌的对话。发现页以资料为先，按大致距离优先展示附近的人，而不是全球随机轮盘，因此你的精确位置永远不会显示。当你遇到说另一种语言的人时，翻译能帮助搭桥；但善意、清晰的边界和耐心仍然比任何功能都重要。`,
      ],
      [
        `爱情、友情或介于两者之间`,
        `有人打开 Sigo 是为了找陪伴，有人为了交朋友，有人为了约会，也有人悄悄想着这是不是真爱，甚至会走向婚姻。Sigo 不承诺恋爱或婚姻，也不卖匹配分数；它只是给成年人一个更安静的说话空间。慢慢来，观察对方如何对待你，绝不要向刚认识的人发送钱财或身份证件，让关系以你们两个都舒服的速度成长。`,
      ],
    ],
    faqs: [
      [
        `Sigo 上的{label}免费吗？`,
        `下载 Sigo、浏览资料和发送私信免费。金币是可选的，用于虚拟礼物和部分额外功能；如果视频通话有每分钟金币费率，Sigo 会在接通前显示。可选的 VIP 订阅在可用地区提供额外功能。`,
      ],
      [
        `Sigo 会翻译视频通话中的语音吗？`,
        `不会。说话的声音本身不会自动变成语音翻译。聊天内翻译作用于文字消息，包括视频或语音通话期间在聊天面板发送的消息，原文保持可见，方便你核对含义。`,
      ],
      [
        `我真的可以认识其他国家和语言的人吗？`,
        `Sigo 面向许多国家和语言背景的成年人，当你们没有共同流利语言时，聊天内翻译会有帮助。发现页以资料为先，按大致距离优先展示附近的人，而不是全球随机匹配；你的精确位置永远不会显示。`,
      ],
      [
        `Sigo 保证爱情或婚姻吗？`,
        `不。Sigo 是社交发现应用，不是婚介或婚姻服务，也不承诺关系。有些对话成为友情，有些成为恋爱，有些只是短暂聊天。双方都必须年满 18 岁并真心愿意；每一步都可以拉黑和举报。`,
      ],
    ],
  },

  ms: {
    topics: {
      translatedCall: {
        slug: 'sembang-video-dengan-terjemahan',
        label: 'sembang video dengan terjemahan',
        angle: 'Anda boleh menaip dalam bahasa sendiri semasa bercakap di kamera; Sigo menterjemah mesej dalam perbualan dan mengekalkan teks asal kelihatan.',
      },
      worldPeople: {
        slug: 'bersembang-dengan-orang-dari-semua-negara',
        label: 'bersembang dengan orang dari semua negara',
        angle: 'Sigo menghimpunkan golongan dewasa daripada negara dan bahasa berbeza, manakala Discover masih mengutamakan profil berdekatan.',
      },
      loveMaybe: {
        slug: 'cinta-sejati-online',
        label: 'cinta sejati online',
        angle: 'Ada perbualan yang kekal sebagai persahabatan dan ada yang perlahan-lahan menjadi lebih serius — mungkin cinta sejati atau perkahwinan, tetapi hanya jika kedua-dua dewasa benar-benar mahu.',
      },
    },
    title: `{label} — bahasa, keselamatan dan Sigo`,
    desc: `{label} di Sigo: sembang peribadi 18+, terjemahan dalam sembang semasa panggilan video dan mesej, panggilan hanya dengan persetujuan. Percuma.`,
    h1: `{label}: mulakan dengan hai, bukan tembok bahasa.`,
    intro: `Sigo ialah aplikasi penemuan sosial peribadi untuk dewasa berumur 18 tahun ke atas, dan halaman ini menerangkan cara {label} berfungsi dalam praktik: {angle} Anda memilih siapa untuk dihubungi, memegang rentak perbualan, dan beralih ke panggilan suara atau video hanya apabila kedua-dua orang bersetuju.`,
    sections: [
      [
        `Bagaimana {label} bermula di Sigo`,
        `{angle} Buka profil, baca bio dan minat, kemudian hantar hai mudah dalam apa-apa bahasa. Tiada dinding awam untuk menunjuk-nunjuk, tiada perlumbaan pengikut dan tiada rolet kamera rawak; hubungan pertama ialah perbualan peribadi dengan seseorang yang anda pilih, dan mesej boleh diterjemah semasa sembang berjalan.`,
      ],
      [
        `Terjemahan yang mengekalkan sisi manusia`,
        `Apabila anda menulis dalam bahasa sendiri, orang lain boleh membaca terjemahan dalam sembang yang sama sementara mesej asal anda kekal kelihatan. Terjemahan dalam sembang yang sama juga berfungsi untuk mesej yang dihantar semasa panggilan video atau suara, jadi anda boleh kongsi pautan, bertanya soalan pantas atau menjelaskan jenaka tanpa keluar daripada panggilan. Kualiti terjemahan bergantung pada bahasa dan teks, dan teks asal sentiasa ada untuk menyemak maksud.`,
      ],
      [
        `Panggilan hanya berlaku apabila kedua-dua setuju`,
        `Panggilan suara atau video bermula daripada sembang sedia ada, bukan daripada profil awam atau padanan automatik. Anda boleh abaikan atau tolak panggilan dan terus menaip, biarkan kamera tertutup, atau tamatkan perbualan bila-bila masa tanpa penjelasan. Sigo hanya untuk dewasa 18+ dan persetujuan adalah peraturan pada setiap langkah, termasuk berkongsi foto atau menghidupkan kamera.`,
      ],
      [
        `Orang dari semua negara dan bahasa`,
        `Di Sigo terdapat golongan dewasa daripada banyak negara dan latar bahasa, dan profil membawa konteks yang cukup untuk memulakan perbualan sopan. Suapan Discover mengutamakan profil dan orang berdekatan berdasarkan jarak anggaran, bukan rolet dunia rawak, jadi lokasi tepat anda tidak pernah ditunjukkan. Apabila bertemu seseorang yang bercakap bahasa lain, terjemahan membantu merapatkan jurang; niat baik, batas jelas dan kesabaran tetap lebih penting daripada apa-apa ciri.`,
      ],
      [
        `Cinta, persahabatan atau di antaranya`,
        `Sebahagian orang membuka Sigo untuk teman berbual, sebahagian untuk persahabatan, sebahagian untuk dating dan sebahagian lagi diam-diam tertanya-tanya sama ada ini cinta sejati atau mungkin membawa kepada perkahwinan. Sigo tidak menjanjikan romantik atau perkahwinan dan tidak menjual skor padanan; ia hanya memberi golongan dewasa tempat yang lebih tenang untuk bercakap. Ambil masa, perhatikan bagaimana orang lain melayan anda, jangan sekali-kali hantar wang atau dokumen pengenalan kepada orang yang baru dikenali, dan biarkan hubungan berkembang pada rentak yang selesa untuk kedua-dua pihak.`,
      ],
    ],
    faqs: [
      [
        `Adakah {label} percuma di Sigo?`,
        `Memuat turun Sigo, melihat profil dan menghantar mesej peribadi adalah percuma. Syiling adalah pilihan dan digunakan untuk hadiah maya serta beberapa tambahan; jika panggilan video mempunyai kadar syiling seminit, Sigo menunjukkannya sebelum bersambung. Langganan VIP pilihan menambah ciri tambahan di mana tersedia.`,
      ],
      [
        `Adakah Sigo menterjemah audio pertuturan semasa panggilan video?`,
        `Tidak. Suara yang diucapkan tidak ditukar secara automatik kepada terjemahan suara. Terjemahan dalam sembang berfungsi pada mesej bertulis, termasuk mesej yang dihantar dalam panel sembang semasa panggilan video atau suara, dan teks asal kekal kelihatan untuk anda menyemak maksud.`,
      ],
      [
        `Bolehkah saya benar-benar berjumpa orang dari negara dan bahasa lain?`,
        `Sigo untuk golongan dewasa daripada banyak negara dan latar bahasa, dan terjemahan dalam sembang membantu apabila anda tidak berkongsi bahasa yang fasih. Discover mengutamakan profil dan mengutamakan orang berdekatan dengan jarak anggaran, bukan padanan dunia rawak; lokasi tepat anda tidak pernah ditunjukkan.`,
      ],
      [
        `Adakah Sigo menjamin cinta atau perkahwinan?`,
        `Tidak. Sigo ialah aplikasi penemuan sosial, bukan perkhidmatan jodoh atau perkahwinan, dan tidak menjanjikan hubungan. Ada perbualan menjadi persahabatan, ada menjadi romantik dan ada kekal sembang pendek. Kedua-dua mesti 18+ dan benar-benar sanggup; sekat dan lapor tersedia pada setiap langkah.`,
      ],
    ],
  },

  fa: {
    topics: {
      translatedCall: {
        slug: 'chat-video-ba-tarjome',
        label: 'چت ویدیویی با ترجمه',
        angle: 'هنگام صحبت مقابل دوربین می‌توانید به زبان خودتان تایپ کنید؛ Sigo پیام‌های گفتگو را ترجمه می‌کند و متن اصلی را قابل مشاهده نگه می‌دارد.',
      },
      worldPeople: {
        slug: 'goftogu-ba-mardom-hame-keshvarha',
        label: 'گفتگو با مردم همه کشورها',
        angle: 'Sigo بزرگسالان را از کشورها و زبان‌های مختلف گرد هم می‌آورد، هرچند بخش کشف همچنان پروفایل‌های نزدیک را در اولویت قرار می‌دهد.',
      },
      loveMaybe: {
        slug: 'eshq-zendegi-online',
        label: 'عشق زندگی آنلاین',
        angle: 'بعضی گفتگوها دوستانه می‌مانند و بعضی کم‌کم جدی‌تر می‌شوند — شاید عشق زندگی یا حتی ازدواج، اما فقط اگر هر دو بزرگسال واقعاً بخواهند.',
      },
    },
    title: `{label} — زبان، امنیت و Sigo`,
    desc: `{label} در Sigo: چت خصوصی 18+، ترجمه داخل چت هنگام تماس تصویری و پیام‌ها، و تماس فقط با رضایت طرفین. دانلود رایگان.`,
    h1: `{label}: با یک سلام شروع کنید، نه با دیوار زبان.`,
    intro: `Sigo یک اپلیکیشن خصوصی کشف اجتماعی برای بزرگسالان 18 سال به بالا است و این صفحه توضیح می‌دهد {label} در عمل چگونه کار می‌کند: {angle} شما انتخاب می‌کنید به چه کسی پیام بدهید، ریتم گفتگو را در دست دارید و تنها وقتی هر دو نفر موافق باشند به تماس صوتی یا تصویری می‌روید.`,
    sections: [
      [
        `{label} در Sigo چگونه شروع می‌شود`,
        `{angle} یک پروفایل را باز کنید، بیو و علایقش را بخوانید و به هر زبانی یک سلام ساده بفرستید. دیوار عمومی برای خودنمایی، مسابقه دنبال‌کننده و چرخ‌فلک تصویری تصادفی وجود ندارد؛ اولین تماس یک گفتگوی خصوصی با کسی است که خودتان انتخاب کرده‌اید و پیام‌ها می‌توانند با پیش رفتن چت ترجمه شوند.`,
      ],
      [
        `ترجمه‌ای که وجه انسانی را حفظ می‌کند`,
        `وقتی به زبان خودتان می‌نویسید، طرف مقابل می‌تواند ترجمه را در همان چت بخواند و پیام اصلی شما نیز قابل مشاهده بماند. همین ترجمه داخل چت برای پیام‌هایی که هنگام تماس تصویری یا صوتی می‌فرستید هم کار می‌کند، پس می‌توانید بدون خروج از تماس لینک بفرستید، سؤال کوتاهی بپرسید یا شوخی را توضیح دهید. کیفیت ترجمه به زبان و متن بستگی دارد و متن اصلی همیشه برای بررسی معنا در دسترس است.`,
      ],
      [
        `تماس فقط وقتی هر دو بگویند بله`,
        `تماس صوتی یا تصویری از یک چت موجود شروع می‌شود، نه از پروفایل عمومی یا تطبیق خودکار. می‌توانید تماس را نادیده بگیرید یا رد کنید و به نوشتن ادامه دهید، دوربین را خاموش نگه دارید یا هر زمان بدون توضیح گفتگو را تمام کنید. Sigo فقط برای بزرگسالان 18 سال به بالاست و رضایت در هر مرحله لازم است، از جمله اشتراک عکس یا روشن کردن دوربین.`,
      ],
      [
        `مردم از همه کشورها و همه زبان‌ها`,
        `در Sigo بزرگسالانی از کشورها و پیشینه‌های زبانی مختلف حضور دارند و پروفایل‌ها زمینه کافی برای شروع یک گفتگوی محترمانه دارند. بخش کشف پروفایل‌محور است و به‌جای چرخه تصادفی جهانی، افراد نزدیک را بر اساس فاصله تقریبی در اولویت قرار می‌دهد؛ بنابراین موقعیت دقیق شما هرگز نمایش داده نمی‌شود. وقتی با کسی آشنا می‌شوید که زبان دیگری دارد، ترجمه به پل زدن کمک می‌کند؛ اما نیت خوب، مرزهای روشن و صبر همچنان از هر قابلیتی مهم‌ترند.`,
      ],
      [
        `عشق، دوستی یا چیزی میان آن دو`,
        `بعضی افراد Sigo را برای هم‌صحبتی باز می‌کنند، بعضی برای دوستی، بعضی برای قرار عاشقانه و بعضی آرام با خود فکر می‌کنند شاید این عشق زندگی باشد یا حتی به ازدواج برسد. Sigo به عشق یا ازدواج وعده نمی‌دهد و امتیاز سازگاری نمی‌فروشد؛ فقط جای آرام‌تری برای گفتگوی بزرگسالان فراهم می‌کند. عجله نکنید، ببینید طرف مقابل چگونه با شما رفتار می‌کند، هرگز برای کسی که تازه آشنا شده‌اید پول یا مدارک شناسایی نفرستید و بگذارید رابطه با سرعتی که هر دو راحت هستید رشد کند.`,
      ],
    ],
    faqs: [
      [
        `آیا {label} در Sigo رایگان است؟`,
        `دانلود Sigo، دیدن پروفایل‌ها و ارسال پیام خصوصی رایگان است. سکه‌ها اختیاری‌اند و برای هدایای مجازی و برخی امکانات اضافه استفاده می‌شوند؛ اگر تماس تصویری نرخ سکه در دقیقه دارد Sigo پیش از اتصال نشان می‌دهد. اشتراک VIP اختیاری در جاهایی که موجود باشد امکانات بیشتری می‌دهد.`,
      ],
      [
        `آیا Sigo صدای گفتار را در تماس تصویری ترجمه می‌کند؟`,
        `نه. صدای گفتار به‌طور خودکار به ترجمه گفتاری تبدیل نمی‌شود. ترجمه داخل چت روی پیام‌های نوشتاری کار می‌کند، از جمله پیام‌هایی که هنگام تماس تصویری یا صوتی در پنل چت می‌فرستید، و متن اصلی برای بررسی معنا قابل مشاهده می‌ماند.`,
      ],
      [
        `آیا واقعاً می‌توانم با مردم کشورها و زبان‌های دیگر آشنا شوم؟`,
        `Sigo برای بزرگسالان از کشورها و پیشینه‌های زبانی مختلف است و وقتی زبان مشترک روانی ندارید ترجمه داخل چت کمک می‌کند. بخش کشف پروفایل‌محور است و افراد نزدیک را با فاصله تقریبی در اولویت قرار می‌دهد، نه تطبیق جهانی تصادفی؛ موقعیت دقیق شما هرگز نمایش داده نمی‌شود.`,
      ],
      [
        `آیا Sigo تضمینی برای عشق یا ازدواج می‌دهد؟`,
        `نه. Sigo یک اپلیکیشن کشف اجتماعی است، نه سرویس همسریابی یا ازدواج، و رابطه‌ای را وعده نمی‌دهد. بعضی گفتگوها دوستی می‌شوند، بعضی عاشقانه و بعضی چتی کوتاه می‌مانند. هر دو نفر باید 18 سال به بالا باشند و واقعاً بخواهند؛ مسدود کردن و گزارش در هر مرحله در دسترس است.`,
      ],
    ],
  },
};

export const WORLD_HEART_TOPICS = ['translatedCall', 'worldPeople', 'loveMaybe'];

export const WORLD_HEART_LANDINGS = Object.entries(LANGS).flatMap(([language, t]) =>
  Object.entries(t.topics).map(([topic, { slug, label, angle }]) => ({
    key: `${language}-${topic}`,
    language,
    topic,
    slug,
    updated: '2026-12-16',
    meta: {
      title: FILL(t.title, label, angle),
      description: FILL(t.desc, label, angle),
    },
    h1: FILL(t.h1, label, angle),
    intro: FILL(t.intro, label, angle),
    sections: t.sections.map(([h, p]) => ({
      h: FILL(h, label, angle),
      p: FILL(p, label, angle),
    })),
    faqs: t.faqs.map(([q, a]) => ({
      q: FILL(q, label, angle),
      a: FILL(a, label, angle),
    })),
  })),
);
