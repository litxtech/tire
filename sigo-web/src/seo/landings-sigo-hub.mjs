// Canonical brand page for the bare word "Sigo": /{language}/sigo/.
//
// Why this file exists: the site already explains Sigo through /{lang}/sigo-chat/
// (the "Sigo Chat" name), /en/sigo-app/ (name variants), why-sigo, is-sigo-safe,
// is-sigo-free and the how-to guides, but nothing was the single page that
// answers "what is Sigo" and the footer never linked to any of it. People search
// the bare brand with an intent modifier ("sigo app", "sigo nedir", "is sigo
// safe"), so this hub defines the entity, names the publisher, separates it from
// similarly named apps and then hands readers to the specific pages.
//
// Copy rules kept identical to the rest of the SEO site: adults 18+, no sexual
// wording, no invented reviews or ratings, approximate distance only, consent-only
// calls, written-message translation only, optional coins/VIP, explicit
// non-affiliation with SUGO/BIGO and other similar names.

export const SIGO_HUB_TOPIC = 'sigoHub';

// Footer and cluster anchor labels. The bare brand anchor stays "Sigo" in every
// language (that is the word we are trying to attach to the domain), while the
// second entry carries the local "what is Sigo" question.
export const SIGO_HUB_NAV = {
  en: { brand: 'Sigo', what: 'What is Sigo?' },
  tr: { brand: 'Sigo', what: 'Sigo nedir?' },
  es: { brand: 'Sigo', what: '¿Qué es Sigo?' },
  ar: { brand: 'Sigo', what: 'ما هو Sigo؟' },
  fil: { brand: 'Sigo', what: 'Ano ang Sigo?' },
  pt: { brand: 'Sigo', what: 'O que é o Sigo?' },
  fr: { brand: 'Sigo', what: 'Qu’est-ce que Sigo ?' },
  de: { brand: 'Sigo', what: 'Was ist Sigo?' },
  ru: { brand: 'Sigo', what: 'Что такое Sigo?' },
  hi: { brand: 'Sigo', what: 'Sigo क्या है?' },
  id: { brand: 'Sigo', what: 'Apa itu Sigo?' },
  th: { brand: 'Sigo', what: 'Sigo คืออะไร' },
  ja: { brand: 'Sigo', what: 'Sigo とは' },
  ko: { brand: 'Sigo', what: 'Sigo란?' },
  zh: { brand: 'Sigo', what: 'Sigo 是什么' },
  ms: { brand: 'Sigo', what: 'Apa itu Sigo?' },
  fa: { brand: 'Sigo', what: 'سیگو چیست؟' },
};

const COPY = {
  en: {
    title: 'Sigo — What the App Is, Who Makes It and How It Works',
    desc: 'Sigo is a free 18+ private chat and optional video-call app at sigochat.com, published by LITXTECH LTD. What it does, what it costs and how to recognise the real app.',
    h1: 'Sigo: what the app actually is.',
    intro:
      'Sigo is a free social discovery app for adults 18 and over: browse nearby adult profiles, send private one-to-one messages, translate them inside the chat and start a voice or video call only when both people agree. This page states what Sigo is, who builds it, what it is not and how to spot the official app.',
    facts: ['Adults 18+', 'Published by LITXTECH LTD', 'Free to download', 'iOS, Android and web'],
    sections: [
      {
        h: 'What you can do on Sigo',
        p: 'Open profiles ordered by approximate distance, read a short bio and interests, then send a private hello. Photos, videos and voice notes stay inside that conversation, written messages can be translated in chat while the original text remains visible, and a voice or video call begins only when both adults agree to it.',
      },
      {
        h: 'Who makes Sigo',
        p: 'Sigo is built, published and operated by LITXTECH LTD, a private limited company registered in England and Wales, company number 16745093, incorporated on 26 September 2025. Support and moderation are handled by the same team through support@litxtech.com. The iOS listing is published as Sigo: Video Call and the Android package name is com.sigo.litxtech.',
      },
      {
        h: 'What Sigo is not',
        p: 'Sigo is not a live-streaming platform, not a random camera roulette and it promises no dates, relationships or earnings. It is also a separate product from similarly named apps such as SUGO, BIGO Live, Azar, OmeTV, Tigo or Litmatch: the names can sound alike, the companies, developers and store listings are unrelated.',
      },
      {
        h: 'How to recognise the official Sigo',
        p: 'Download only from the App Store and Google Play links on sigochat.com, or use the web app at sigochat.com/app with the same account. The names Sigo, Sigo Chat, Sigochat and sigochat.com all describe this one product; Siggo and Sigo Cat are common misspellings of it. A listing under a different publisher is not this app.',
      },
    ],
    faqs: [
      {
        q: 'What is Sigo?',
        a: 'Sigo is a free 18+ social discovery app for private messaging with adults nearby or abroad, with in-chat translation and optional one-to-one voice or video calls. There is no trending page and no public follower count.',
      },
      {
        q: 'Is Sigo free to use?',
        a: 'Yes. Downloading Sigo, creating a profile, browsing and sending private messages are free. Coins for virtual gifts and select extras are optional, and any per-minute call rate is displayed before you connect.',
      },
      {
        q: 'Is Sigo safe?',
        a: 'Sigo is restricted to adults 18+, keeps conversations private by default, shares approximate distance only and gives you block and report controls on profiles, chats and call screens. No app removes risk completely, so never send money or identity documents to someone you just met.',
      },
      {
        q: 'Is Sigo the same as SUGO?',
        a: 'No. SUGO is an independent voice-chat and party app from another developer. Sigo is published by LITXTECH LTD at sigochat.com and is not affiliated with, endorsed by, sponsored by or connected to SUGO or any other similar-named app.',
      },
      {
        q: 'Where can I download the real Sigo app?',
        a: 'From the official App Store and Google Play listings linked on this page and on sigochat.com, or from the web app at sigochat.com/app. The Android package is com.sigo.litxtech and the iOS app is published by LITXTECH LTD.',
      },
    ],
  },

  tr: {
    title: 'Sigo Nedir? 18+ Özel Sohbet ve Görüntülü Arama Uygulaması',
    desc: 'Sigo, sigochat.com üzerinde yayımlanan, LITXTECH LTD tarafından geliştirilen ücretsiz 18+ özel sohbet ve isteğe bağlı görüntülü arama uygulaması. Ne yapar, nasıl indirilir.',
    h1: 'Sigo: uygulamanın gerçekte ne olduğu.',
    intro:
      'Sigo, 18 yaş ve üzeri yetişkinler için tasarlanmış ücretsiz bir sosyal keşif uygulamasıdır: yakındaki yetişkin profillerine göz atar, özel mesajlaşır, yazdıklarını sohbet içinde çevirir ve yalnızca iki taraf da isterse sesli ya da görüntülü görüşürsün. Bu sayfa Sigo’nun ne olduğunu, kimin geliştirdiğini, ne olmadığını ve resmî uygulamayı nasıl ayırt edeceğini anlatır.',
    facts: ['Yalnızca 18+', 'Yayıncı: LITXTECH LTD', 'İndirme ücretsiz', 'iOS, Android ve web'],
    sections: [
      {
        h: 'Sigo’da neler yapabilirsin',
        p: 'Yakınlığa göre sıralanmış profilleri aç, kısa biyografi ve ilgi alanlarını oku, sonra özel bir merhaba gönder. Fotoğraf, video ve ses kayıtları yalnızca o sohbetin içinde kalır; yazılı mesajlar çevrilir ama orijinal metin de görünür durur. Sesli veya görüntülü arama iki yetişkin de kabul ettiğinde başlar.',
      },
      {
        h: 'Sigo’yu kim geliştiriyor',
        p: 'Sigo, İngiltere ve Galler’de 16745093 numarasıyla kayıtlı, 26 Eylül 2025’te kurulmuş özel limited şirketi LITXTECH LTD tarafından geliştirilir, yayımlanır ve işletilir. Destek ve moderasyonu aynı ekip support@litxtech.com üzerinden yürütür. iOS listesi Sigo: Video Call adıyla yayında, Android paket adı com.sigo.litxtech’tir.',
      },
      {
        h: 'Sigo ne değildir',
        p: 'Sigo bir canlı yayın platformu değildir, rastgele kamera ruleti değildir ve buluşma, ilişki ya da kazanç vaat etmez. SUGO, BIGO Live, Azar, OmeTV, Tigo veya Litmatch gibi benzer adlı uygulamalardan da ayrı bir üründür: isimler benzeyebilir, şirketler, geliştiriciler ve mağaza kayıtları alakasızdır.',
      },
      {
        h: 'Resmî Sigo uygulamasını nasıl tanırsın',
        p: 'Uygulamayı yalnızca sigochat.com üzerindeki App Store ve Google Play bağlantılarından indir ya da aynı hesapla sigochat.com/app adresindeki web sürümünü kullan. Sigo, Sigo Chat, Sigochat ve sigochat.com adlarının hepsi bu tek ürünü anlatır; Siggo ve Sigo Cat yaygın yazım hatalarıdır. Başka bir yayıncı adı altında yayımlanan liste bu uygulama değildir.',
      },
    ],
    faqs: [
      {
        q: 'Sigo nedir?',
        a: 'Sigo, yakındaki veya uzaktaki yetişkinlerle özel mesajlaşma, sohbet içi yazılı çeviri ve isteğe bağlı bire bir sesli ya da görüntülü arama için tasarlanmış ücretsiz 18+ bir sosyal keşif uygulamasıdır. Akış isteğe bağlıdır; gündem sayfası veya takipçi sayısı yoktur.',
      },
      {
        q: 'Sigo ücretsiz mi?',
        a: 'Evet. İndirmek, profil oluşturmak, göz atmak ve özel mesaj göndermek ücretsizdir. Sanal hediyeler ve bazı ek özellikler için coin isteğe bağlıdır; dakikalık arama ücreti varsa bağlantı kurulmadan önce ekranda gösterilir.',
      },
      {
        q: 'Sigo güvenli mi?',
        a: 'Sigo 18 yaş ve üzerine açıktır, sohbetler varsayılan olarak özeldir, yalnızca yaklaşık mesafe paylaşılır ve profillerde, sohbetlerde ve arama ekranlarında engelleyip raporlama araçları bulunur. Hiçbir uygulama riski tamamen kaldırmaz; yeni tanıdığın birine para veya kimlik belgesi gönderme.',
      },
      {
        q: 'Sigo ile SUGO aynı mı?',
        a: 'Hayır. SUGO başka bir geliştiricinin bağımsız ses sohbeti ve parti uygulamasıdır. Sigo, LITXTECH LTD tarafından sigochat.com adresinde yayımlanır; SUGO veya benzer adlı diğer uygulamalarla bağlantısı, sponsorluğu ya da ortaklığı yoktur.',
      },
      {
        q: 'Gerçek Sigo uygulamasını nereden indiririm?',
        a: 'Bu sayfadaki ve sigochat.com üzerindeki resmî App Store ve Google Play kayıtlarından, ya da sigochat.com/app adresindeki web uygulamasından. Android paket adı com.sigo.litxtech, iOS yayıncısı LITXTECH LTD’dir.',
      },
    ],
  },

  es: {
    title: 'Sigo — Qué es la app, quién la hace y cómo funciona',
    desc: 'Sigo es una app gratuita de chat privado 18+ con videollamada opcional en sigochat.com, publicada por LITXTECH LTD. Qué hace, qué cuesta y cómo reconocer la app real.',
    h1: 'Sigo: qué es exactamente la aplicación.',
    intro:
      'Sigo es una app gratuita de descubrimiento social para adultos de 18 años o más: perfiles cercanos, mensajes privados uno a uno, traducción dentro del chat y llamadas de voz o vídeo solo cuando ambas personas aceptan. Esta página explica qué es Sigo, quién lo desarrolla, qué no es y cómo identificar la app oficial.',
    facts: ['Solo mayores de 18', 'Publica LITXTECH LTD', 'Descarga gratuita', 'iOS, Android y web'],
    sections: [
      {
        h: 'Qué puedes hacer en Sigo',
        p: 'Abre perfiles ordenados por distancia aproximada, lee una biografía breve y sus intereses y envía un hola privado. Las fotos, vídeos y notas de voz quedan dentro de esa conversación; los mensajes escritos se traducen en el chat y el texto original sigue visible. La llamada empieza solo si ambos adultos aceptan.',
      },
      {
        h: 'Quién desarrolla Sigo',
        p: 'Sigo lo desarrolla, publica y opera LITXTECH LTD, una sociedad limitada registrada en Inglaterra y Gales, número 16745093, constituida el 26 de septiembre de 2025. El mismo equipo gestiona soporte y moderación vía support@litxtech.com. En App Store aparece como Sigo: Video Call y el paquete de Android es com.sigo.litxtech.',
      },
      {
        h: 'Qué no es Sigo',
        p: 'Sigo no es una plataforma de directos, ni un ruleta de cámara aleatoria, y no promete citas, relaciones ni ingresos. También es un producto distinto de apps con nombres parecidos como SUGO, BIGO Live, Azar, OmeTV, Tigo o Litmatch: los nombres se parecen, las empresas y fichas de tienda no tienen relación.',
      },
      {
        h: 'Cómo reconocer el Sigo oficial',
        p: 'Descarga solo desde los enlaces de App Store y Google Play en sigochat.com, o usa la app web en sigochat.com/app con la misma cuenta. Sigo, Sigo Chat, Sigochat y sigochat.com describen este mismo producto; Siggo y Sigo Cat son errores comunes de escritura. Una ficha con otro editor no es esta app.',
      },
    ],
    faqs: [
      {
        q: '¿Qué es Sigo?',
        a: 'Sigo es una app gratuita de descubrimiento social para adultos 18+ centrada en mensajes privados con gente cercana o de otros países, traducción en el chat y llamadas opcionales de uno en uno. No tiene feed público, ni tendencias, ni contador de seguidores.',
      },
      {
        q: '¿Sigo es gratis?',
        a: 'Sí. Descargar, crear perfil, navegar y enviar mensajes privados es gratis. Las monedas para regalos virtuales y extras son opcionales y cualquier tarifa por minuto se muestra antes de conectar la llamada.',
      },
      {
        q: '¿Sigo es seguro?',
        a: 'Sigo es solo para mayores de 18, mantiene las conversaciones en privado por defecto, muestra distancia aproximada y ofrece bloquear y reportar desde perfiles, chats y pantallas de llamada. Ninguna app elimina todo el riesgo: nunca envíes dinero ni documentos de identidad a alguien recién conocido.',
      },
      {
        q: '¿Sigo es lo mismo que SUGO?',
        a: 'No. SUGO es una app independiente de chat de voz y fiestas de otro desarrollador. Sigo la publica LITXTECH LTD en sigochat.com y no está afiliada, patrocinada ni conectada con SUGO ni con otras apps de nombre similar.',
      },
      {
        q: '¿Dónde descargo la app Sigo auténtica?',
        a: 'Desde los fichajes oficiales de App Store y Google Play enlazados aquí y en sigochat.com, o desde la app web en sigochat.com/app. El paquete de Android es com.sigo.litxtech y el editor de iOS es LITXTECH LTD.',
      },
    ],
  },

  ar: {
    title: 'سيغو — ما التطبيق، ومن يطوّره، وكيف يعمل',
    desc: 'سيغو تطبيق مجاني للدردشة الخاصة 18+ مع مكالمات فيديو اختيارية على sigochat.com، تنشره شركة LITXTECH LTD. ما يفعله وكيف تعرف التطبيق الرسمي.',
    h1: 'سيغو: ما هو التطبيق فعلاً.',
    intro:
      'سيغو تطبيق مجاني للتعرّف على أشخاص بالغين من عمر 18 فما فوق: ملفات قريبة منك، رسائل خاصة فرديّة، ترجمة داخل المحادثة، ومكالمات صوتية أو فيديو تبدأ فقط بموافقة الطرفين. تشرح هذه الصفحة ما هو سيغو، ومن يطوّره، وما ليس عليه، وكيف تميّز التطبيق الرسمي.',
    facts: ['للبالغين 18+', 'تنشره LITXTECH LTD', 'التحميل مجاني', 'iOS وAndroid والويب'],
    sections: [
      {
        h: 'ما الذي تفعله في سيغو',
        p: 'افتح الملفات مرتّبة حسب المسافة التقريبية، اقرأ نبذة قصيرة واهتمامات، ثم أرسل رسالة خاصة. الصور والفيديو والمقاطع الصوتية تبقى داخل المحادثة، والترجمة تعمل على الرسائل المكتوبة مع إبقاء النص الأصلي ظاهرًا. تبدأ المكالمة فقط عندما يوافق الطرفان.',
      },
      {
        h: 'من يطوّر سيغو',
        p: 'سيغو من تطوير ونشر وتشغيل شركة LITXTECH LTD، شركة خاصة محدودة مسجّلة في إنجلترا وويلز، رقم 16745093، تأسست في 26 سبتمبر 2025. فريق الدعم والتعديل هو نفسه عبر support@litxtech.com. يظهر تطبيق iOS باسم Sigo: Video Call، وحزمة أندرويد هي com.sigo.litxtech.',
      },
      {
        h: 'ما ليس عليه سيغو',
        p: 'سيغو ليس منصة بث مباشر، وليس دائرة كاميرا عشوائية، ولا يعد بمواعيد أو علاقات أو أرباح. وهو أيضًا منتج منفصل عن تطبيقات ذات أسماء مشابهة مثل SUGO وBIGO Live وAzar وOmeTV وTigo وLitmatch: الأسماء قد تتشابه، لكن الشركات والمتاجر غير مرتبطة.',
      },
      {
        h: 'كيف تتعرّف على سيغو الرسمي',
        p: 'حمّل فقط من روابط App Store وGoogle Play الموجودة على sigochat.com، أو استخدم تطبيق الويب على sigochat.com/app بالحساب نفسه. أسماء سيغو وسيغو شات وسيغوتشات وsigochat.com كلّها تصف هذا المنتج نفسه، أما Siggo وSigo Cat فهي أخطاء شائعة في الكتابة.',
      },
    ],
    faqs: [
      {
        q: 'ما هو سيغو؟',
        a: 'سيغو تطبيق مجاني للتعرّف على البالغين 18+ يعتمد على الرسائل الخاصة مع أشخاص قريبين أو في الخارج، مع ترجمة داخل المحادثة ومكالمات فردية اختيارية. لا يوجد فيه منشور عام ولا صفحة رائجة ولا عدّاد متابعين.',
      },
      {
        q: 'هل سيغو مجاني؟',
        a: 'نعم. التحميل وإنشاء الملف وتصفّح الرسائل الخاصة كلها مجانية. العملات الافتراضية للهدايا وبعض الإضافات اختيارية، وأي رسوم للدقائق تُعرض قبل بدء المكالمة.',
      },
      {
        q: 'هل سيغو آمن؟',
        a: 'سيغو مخصّص للبالغين 18+، والمحادثات خاصة بشكل افتراضي، ويشارك مسافة تقريبية فقط، مع أدوات حظر وإبلاغ في الملفات والمحادثات وشاشات المكالمة. لا يزيل أي تطبيق المخاطر كليًا، لذلك لا ترسل مالًا أو وثائق هوية لمن تعرفت عليه للتو.',
      },
      {
        q: 'هل سيغو هو نفسه SUGO؟',
        a: 'لا. SUGO تطبيق مستقل لدردشة صوتية وحفلات من مطوّر آخر. سيغو تنشره LITXTECH LTD على sigochat.com، وهو غير مرتبط أو مدعوم أو مموّل من SUGO أو من أي تطبيق مشابه الاسم.',
      },
      {
        q: 'من أين أحمّل تطبيق سيغو الأصلي؟',
        a: 'من القائمتين الرسميتين في App Store وGoogle Play المرتبطتين بهذه الصفحة وبعنوان sigochat.com، أو من تطبيق الويب على sigochat.com/app. حزمة أندرويد هي com.sigo.litxtech وناشر iOS هو LITXTECH LTD.',
      },
    ],
  },

  fil: {
    title: 'Sigo — Ano ang app, sino ang gumagawa, at paano ito gumagana',
    desc: 'Ang Sigo ay libreng 18+ private chat app na may optional na video call sa sigochat.com, inilathala ng LITXTECH LTD. Ano ang magagawa, magkano, at paano makilala ang totoong app.',
    h1: 'Sigo: ano talaga ang app na ito.',
    intro:
      'Ang Sigo ay libreng social discovery app para sa mga adultong 18 pataas: mag-browse ng profiles sa malapit, mag-message nang pribado, mag-translate ng sulat sa loob ng chat, at tumawag lamang kapag pumayag ang dalawa. Ipinaliliwanag ng pahinang ito kung ano ang Sigo, sino ang gumagawa, ano ang hindi ito, at paano makilala ang opisyal na app.',
    facts: ['18+ lang', 'Inilathala ng LITXTECH LTD', 'Libre i-download', 'iOS, Android, web'],
    sections: [
      {
        h: 'Ano ang magagawa sa Sigo',
        p: 'Buksan ang mga profile na ayon sa tinatayang layo, basahin ang maikling bio at interests, tapos magpadala ng pribadong hi. Nananatili ang mga larawan, video at voice note sa loob ng usapan; nasasalin ang mga sulat habang nakikita pa rin ang orihinal. Nagsisimula ang tawag kapag pumayag ang dalawang adulto.',
      },
      {
        h: 'Sino ang gumagawa ng Sigo',
        p: 'Ang Sigo ay binuo, inilathala at pinapatakbo ng LITXTECH LTD, isang private limited company na rehistrado sa England and Wales, numerong 16745093, itinatag noong Setyembre 26, 2025. Ang support at moderation ay ng parehong team sa support@litxtech.com. Sa App Store ay Sigo: Video Call ang listahan, at com.sigo.litxtech ang Android package.',
      },
      {
        h: 'Ang hindi kahulugan ng Sigo',
        p: 'Ang Sigo ay hindi live-streaming platform, hindi random camera roulette, at hindi nangangako ng date, relasyon o kita. Hiwalay din ito sa mga app na kahawig ng pangalan tulad ng SUGO, BIGO Live, Azar, OmeTV, Tigo at Litmatch: magkapareho ang tunog, walang kinalaman ang mga kompanya at listing.',
      },
      {
        h: 'Paano makikilala ang opisyal na Sigo',
        p: 'Mag-download lamang mula sa App Store at Google Play links sa sigochat.com, o gamitin ang web app sa sigochat.com/app na may parehong account. Ang Sigo, Sigo Chat, Sigochat at sigochat.com ay parehong produkto; ang Siggo at Sigo Cat ay karaniwang maling baybay. Kung ibang publisher ang nakalagay, hindi ito ang app na ito.',
      },
    ],
    faqs: [
      {
        q: 'Ano ang Sigo?',
        a: 'Ang Sigo ay libreng 18+ social discovery app para sa pribadong messaging sa mga adulto sa malapit o ibang bansa, may in-chat translation at opsyonal na one-to-one voice o video call. Opsyonal ang feed, walang trending page, walang follower count.',
      },
      {
        q: 'Libre ba ang Sigo?',
        a: 'Oo. Libre ang pag-download, pag-gawa ng profile, pag-browse at pag-send ng pribadong message. Opsyonal ang coins para sa virtual gifts at ilang extras, at ipinapakita ang bawat per-minute rate bago kumonekta.',
      },
      {
        q: 'Ligtas ba ang Sigo?',
        a: 'Para sa 18+ ang Sigo, pribado ang mga usapan by default, tinatayang layo lang ang ipinapakita, at may block at report sa profile, chat at call screen. Walang app na nawawala ang lahat ng panganib — huwag magpadala ng pera o ID sa bagong kakilala.',
      },
      {
        q: 'Pareho ba ang Sigo at SUGO?',
        a: 'Hindi. Ang SUGO ay hiwalay na voice-chat at party app ng ibang developer. Ang Sigo ay inilathala ng LITXTECH LTD sa sigochat.com at hindi kaugnay, sinponsoran o konektado sa SUGO o sa ibang magkatulad na pangalan.',
      },
      {
        q: 'Saan i-download ang totoong Sigo?',
        a: 'Sa opisyal na App Store at Google Play listings na nakalink dito at sa sigochat.com, o sa web app sa sigochat.com/app. Ang Android package ay com.sigo.litxtech at ang iOS publisher ay LITXTECH LTD.',
      },
    ],
  },

  pt: {
    title: 'Sigo — o que é o app, quem o faz e como funciona',
    desc: 'Sigo é um app gratuito de chat privado 18+ com chamada de vídeo opcional em sigochat.com, publicado pela LITXTECH LTD. O que faz, quanto custa e como reconhecer o app oficial.',
    h1: 'Sigo: o que o aplicativo realmente é.',
    intro:
      'Sigo é um app gratuito de descoberta social para adultos de 18 anos ou mais: perfis por perto, mensagens privadas um a um, tradução dentro do chat e chamadas de voz ou vídeo que começam só quando os dois concordam. Esta página diz o que é o Sigo, quem o desenvolve, o que ele não é e como identificar o app oficial.',
    facts: ['Somente 18+', 'Publicado pela LITXTECH LTD', 'Download gratuito', 'iOS, Android e web'],
    sections: [
      {
        h: 'O que você pode fazer no Sigo',
        p: 'Abra perfis ordenados por distância aproximada, leia uma bio curta e os interesses e mande um oi privado. Fotos, vídeos e áudios ficam dentro daquela conversa; mensagens escritas podem ser traduzidas no chat enquanto o texto original continua visível. A chamada só começa se os dois adultos aceitarem.',
      },
      {
        h: 'Quem desenvolve o Sigo',
        p: 'O Sigo é criado, publicado e operado pela LITXTECH LTD, uma private limited company registrada na Inglaterra e País de Gales, número 16745093, fundada em 26 de setembro de 2025. Suporte e moderação são do mesmo time pelo e-mail support@litxtech.com. Na App Store aparece como Sigo: Video Call e o pacote Android é com.sigo.litxtech.',
      },
      {
        h: 'O que o Sigo não é',
        p: 'Sigo não é plataforma de transmissões ao vivo, não é roleta de câmera aleatória e não promete encontros, relacionamentos ou renda. Também é um produto separado de apps com nomes parecidos, como SUGO, BIGO Live, Azar, OmeTV, Tigo e Litmatch: os nomes soam parecidos, as empresas e as fichas das lojas não têm ligação.',
      },
      {
        h: 'Como reconhecer o Sigo oficial',
        p: 'Baixe apenas pelos links da App Store e do Google Play em sigochat.com, ou use o app web em sigochat.com/app com a mesma conta. Sigo, Sigo Chat, Sigochat e sigochat.com descrevem o mesmo produto; Siggo e Sigo Cat são grafias erradas comuns. Uma ficha com outro editor não é este app.',
      },
    ],
    faqs: [
      {
        q: 'O que é o Sigo?',
        a: 'Sigo é um app gratuito de descoberta social 18+ para conversar em privado com adultos por perto ou em outros países, com tradução no chat e chamadas individuais opcionais. O feed é opcional, página de tendências nem contador de seguidores.',
      },
      {
        q: 'O Sigo é grátis?',
        a: 'Sim. Baixar, criar perfil, navegar e enviar mensagens privadas é gratuito. Moedas para presentes virtuais e alguns extras são opcionais, e qualquer tarifa por minuto aparece antes de você conectar.',
      },
      {
        q: 'O Sigo é seguro?',
        a: 'O Sigo é só para maiores de 18, mantém as conversas privadas por padrão, mostra apenas distância aproximada e oferece bloquear e denunciar em perfis, chats e telas de chamada. Nenhum app elimina todo o risco: nunca envie dinheiro ou documentos a alguém que você acabou de conhecer.',
      },
      {
        q: 'Sigo é o mesmo que SUGO?',
        a: 'Não. SUGO é um app independente de chat de voz e festas de outro desenvolvedor. O Sigo é publicado pela LITXTECH LTD em sigochat.com e não é afiliado, patrocinado nem conectado ao SUGO ou a outros apps de nome parecido.',
      },
      {
        q: 'Onde baixo o app Sigo verdadeiro?',
        a: 'Nas fichas oficiais da App Store e do Google Play vinculadas nesta página e em sigochat.com, ou no app web sigochat.com/app. O pacote Android é com.sigo.litxtech e o editor do iOS é LITXTECH LTD.',
      },
    ],
  },

  fr: {
    title: 'Sigo — ce qu’est l’application, qui la développe et comment elle marche',
    desc: 'Sigo est une application gratuite de messagerie privée 18+ avec appel vidéo optionnel, publiée par LITXTECH LTD. Ce qu’elle fait, son prix, et comment la reconnaître.',
    h1: 'Sigo : ce que l’application est réellement.',
    intro:
      'Sigo est une application gratuite de découverte sociale réservée aux adultes de 18 ans et plus : profils à proximité, messages privés un à un, traduction dans la conversation et appels vocaux ou vidéo uniquement si les deux personnes sont d’accord. Cette page explique ce que Sigo est, qui le développe, ce qu’il n’est pas et comment reconnaître l’application officielle.',
    facts: ['18+ uniquement', 'Publié par LITXTECH LTD', 'Téléchargement gratuit', 'iOS, Android et web'],
    sections: [
      {
        h: 'Ce que vous pouvez faire sur Sigo',
        p: 'Ouvrez des profils classés par distance approximative, lisez une bio courte et les intérêts, puis envoyez un premier message privé. Les photos, vidéos et messages vocaux restent dans la conversation, les messages écrits sont traduits tandis que le texte original demeure visible, et l’appel démarre seulement si les deux adultes acceptent.',
      },
      {
        h: 'Qui développe Sigo',
        p: 'Sigo est conçu, publié et exploité par LITXTECH LTD, une société privée à responsabilité limitée enregistrée en Angleterre et au pays de Galles, numéro 16745093, immatriculée le 26 septembre 2025. Le support et la modération sont assurés par la même équipe via support@litxtech.com. Sur l’App Store, la fiche s’appelle Sigo: Video Call et le package Android est com.sigo.litxtech.',
      },
      {
        h: 'Ce que Sigo n’est pas',
        p: 'Sigo n’est pas une plateforme de directs, pas une roulette caméra aléatoire, et ne promet ni rendez-vous, ni relation, ni revenus. C’est aussi un produit distinct des applications au nom proche comme SUGO, BIGO Live, Azar, OmeTV, Tigo ou Litmatch : les noms se ressemblent, les sociétés et les fiches des magasins n’ont aucun lien.',
      },
      {
        h: 'Comment reconnaître le vrai Sigo',
        p: 'Téléchargez uniquement depuis les liens App Store et Google Play présents sur sigochat.com, ou utilisez l’application web sur sigochat.com/app avec le même compte. Sigo, Sigo Chat, Sigochat et sigochat.com désignent tous ce seul produit ; Siggo et Sigo Cat sont des fautes de frappe courantes. Une fiche publiée par un autre éditeur n’est pas cette application.',
      },
    ],
    faqs: [
      {
        q: 'Qu’est-ce que Sigo ?',
        a: 'Sigo est une application gratuite de découverte sociale 18+ pour échanger en privé avec des adultes proches ou à l’étranger, avec traduction dans la messagerie et appels individuels optionnels. Il n’y a un fil optionnel, pas de page tendance et pas de compteur d’abonnés.',
      },
      {
        q: 'Sigo est-il gratuit ?',
        a: 'Oui. Télécharger Sigo, créer un profil, parcourir les profils et envoyer des messages privés est gratuit. Les pièces offertes en cadeau virtuel et certains extras sont optionnels, et tout tarif par minute est affiché avant la connexion.',
      },
      {
        q: 'Sigo est-il sûr ?',
        a: 'Sigo est réservé aux 18 ans et plus, garde les conversations privées par défaut, ne partage qu’une distance approximative et propose bloquer et signaler depuis les profils, les discussions et les écrans d’appel. Aucune application ne supprime tout risque : n’envoyez jamais d’argent ni de pièce d’identité à une personne que vous venez de rencontrer.',
      },
      {
        q: 'Sigo est-il la même chose que SUGO ?',
        a: 'Non. SUGO est une application indépendante de chat vocal et de salons développée par un autre éditeur. Sigo est publié par LITXTECH LTD sur sigochat.com et n’est affilié, parrainé ni lié à SUGO ni aux autres applications au nom similaire.',
      },
      {
        q: 'Où télécharger le vrai Sigo ?',
        a: 'Depuis les fiches officielles App Store et Google Play reliées sur cette page et sur sigochat.com, ou depuis l’application web sigochat.com/app. Le package Android est com.sigo.litxtech et l’éditeur iOS est LITXTECH LTD.',
      },
    ],
  },

  de: {
    title: 'Sigo — was die App ist, wer sie macht und wie sie funktioniert',
    desc: 'Sigo ist eine kostenlose 18+ Privat-Chat-App mit optionalen Videoanrufen, veröffentlicht von LITXTECH LTD. Was sie kann, was sie kostet und woran du das Original erkennst.',
    h1: 'Sigo: was hinter der App steckt.',
    intro:
      'Sigo ist eine kostenlose Social-Discovery-App für Erwachsene ab 18 Jahren: Profile in der Nähe ansehen, private Eins-zu-eins-Nachrichten schreiben, Texte im Chat übersetzen und Anrufe nur starten, wenn beide zustimmen. Diese Seite erklärt, was Sigo ist, wer dahintersteht, was Sigo nicht ist und woran du die offizielle App erkennst.',
    facts: ['Erst ab 18', 'Herausgeber: LITXTECH LTD', 'Kostenloser Download', 'iOS, Android und Web'],
    sections: [
      {
        h: 'Was du mit Sigo machen kannst',
        p: 'Öffne Profile sortiert nach ungefährer Entfernung, lies eine kurze Bio mit Interessen und sende dann ein privates Hallo. Fotos, Videos und Sprachnachrichten bleiben in dieser Unterhaltung, Textnachrichten werden im Chat übersetzt während der Originaltext sichtbar bleibt, und ein Anruf beginnt erst, wenn beide Erwachsene zustimmen.',
      },
      {
        h: 'Wer Sigo entwickelt',
        p: 'Sigo wird von LITXTECH LTD entwickelt, veröffentlicht und betrieben, einer privaten Limited mit Registrierung in England und Wales, Firmennummer 16745093, gegründet am 26. September 2025. Support und Moderation übernimmt dasselbe Team über support@litxtech.com. Im App Store steht die App als Sigo: Video Call, das Android-Paket heißt com.sigo.litxtech.',
      },
      {
        h: 'Was Sigo nicht ist',
        p: 'Sigo ist in erster Linie eine Chat-App, keine reine Live-Streaming-Plattform und kein Zufalls-Videochat und verspricht keine Verabredungen, Beziehungen oder Einkommen. Es ist auch ein eigenes Produkt im Vergleich zu ähnlich klingenden Apps wie SUGO, BIGO Live, Azar, OmeTV, Tigo oder Litmatch: Die Namen klingen ähnlich, Unternehmen und Store-Einträge haben nichts miteinander zu tun.',
      },
      {
        h: 'So erkennst du das echte Sigo',
        p: 'Lade nur über die App-Store- und Google-Play-Links auf sigochat.com herunter oder nutze die Web-App auf sigochat.com/app mit demselben Konto. Sigo, Sigo Chat, Sigochat und sigochat.com beschreiben dasselbe Produkt; Siggo und Sigo Cat sind häufige Tippfehler. Ein Eintrag unter einem anderen Herausgeber ist nicht diese App.',
      },
    ],
    faqs: [
      {
        q: 'Was ist Sigo?',
        a: 'Sigo ist eine kostenlose Social-Discovery-App ab 18 Jahren für private Nachrichten mit Erwachsenen in der Nähe oder im Ausland, mit Chat-Übersetzung und optionalen Eins-zu-eins-Sprach- oder Videoanrufen. Es gibt einen optionalen Feed, keine Trendseite und keine Follower-Zahl.',
      },
      {
        q: 'Ist Sigo kostenlos?',
        a: 'Ja. Download, Profil anlegen, Stöbern und private Nachrichten schreiben sind kostenlos. Münzen für virtuelle Geschenke und einige Extras sind optional, und jede Minutenrate wird vor dem Verbindungsaufbau angezeigt.',
      },
      {
        q: 'Ist Sigo sicher?',
        a: 'Sigo richtet sich an Erwachsene ab 18, unterhält Unterhaltungen standardmäßig privat, zeigt nur ungefähre Entfernungen und bietet Sperren und Melden in Profilen, Chats und Anrufbildschirmen. Keine App schließt alle Risiken aus: Sende niemals Geld oder Ausweisdokumente an jemanden, den du gerade erst kennengelernt hast.',
      },
      {
        q: 'Ist Sigo dasselbe wie SUGO?',
        a: 'Nein. SUGO ist eine unabhängige Sprach-Chat- und Party-App eines anderen Entwicklers. Sigo wird von LITXTECH LTD auf sigochat.com veröffentlicht und steht in keiner Verbindung zu SUGO oder anderen ähnlich benannten Apps.',
      },
      {
        q: 'Wo lade ich die echte Sigo-App herunter?',
        a: 'Über die offiziellen App-Store- und Google-Play-Einträge, die auf dieser Seite und auf sigochat.com verlinkt sind, oder über die Web-App auf sigochat.com/app. Das Android-Paket ist com.sigo.litxtech, der iOS-Herausgeber ist LITXTECH LTD.',
      },
    ],
  },

  ru: {
    title: 'Sigo — что это за приложение, кто его делает и как оно работает',
    desc: 'Sigo — бесплатное приложение 18+ для личных переписок с необязательными видеозвонками на sigochat.com от LITXTECH LTD. Что умеет, сколько стоит и как найти настоящую версию.',
    h1: 'Sigo: что это приложение на самом деле.',
    intro:
      'Sigo — бесплатное приложение для знакомств взрослых людей 18+: профили рядом, личные переписки один на один, перевод сообщений прямо в чате и голосовые или видеозвонки, которые начинаются только по согласию обеих сторон. Здесь описано, что такое Sigo, кто его разрабатывает, чем оно не является и как распознать официальное приложение.',
    facts: ['Только 18+', 'Издатель LITXTECH LTD', 'Бесплатная загрузка', 'iOS, Android и веб'],
    sections: [
      {
        h: 'Что можно делать в Sigo',
        p: 'Открывайте профили, отсортированные по примерному расстоянию, читайте короткое описание и интересы, затем пишите личное приветствие. Фото, видео и голосовые сообщения остаются внутри переписки, текстовые сообщения переводятся, а оригинал продолжает быть виден. Звонок начинается, только если оба взрослых согласны.',
      },
      {
        h: 'Кто создаёт Sigo',
        p: 'Sigo разрабатывает, издаёт и поддерживает LITXTECH LTD — частная компания с ограниченной ответственностью, зарегистрированная в Англии и Уэльсе под номером 16745093, основанная 26 сентября 2025 года. Поддержка и модерация идут через ту же команду на support@litxtech.com. В App Store приложение указано как Sigo: Video Call, а пакет Android — com.sigo.litxtech.',
      },
      {
        h: 'Чем Sigo не является',
        p: 'Sigo — это не платформа прямых эфиров, не случайная видеорулетка и не обещание свиданий, отношений или дохода. Это также отдельный продукт от приложений с похожими названиями — SUGO, BIGO Live, Azar, OmeTV, Tigo и Litmatch: названия созвучны, а компании, разработчики и страницы в магазинах не связаны.',
      },
      {
        h: 'Как распознать официальный Sigo',
        p: 'Скачивайте только по ссылкам App Store и Google Play на sigochat.com или используйте веб-приложение на sigochat.com/app с тем же аккаунтом. Названия Sigo, Sigo Chat, Sigochat и sigochat.com описывают один и тот же продукт; Siggo и Sigo Cat — распространённые опечатки. Страница с другим издателем относится не к этому приложению.',
      },
    ],
    faqs: [
      {
        q: 'Что такое Sigo?',
        a: 'Sigo — бесплатное приложение 18+ для личных переписок со взрослыми рядом или в других странах, с переводом в чате и необязательными звонками один на один. Публичной ленты, трендов и счётчика подписчиков в нём нет.',
      },
      {
        q: 'Sigo бесплатное?',
        a: 'Да. Скачивание, создание профиля, просмотр и личные сообщения бесплатны. Монеты для виртуальных подарков и некоторых опций необязательны, а любая поминутная стоимость звонка показывается до соединения.',
      },
      {
        q: 'Sigo безопасно?',
        a: 'Sigo доступно только с 18 лет, переписки по умолчанию личные, показывается лишь примерное расстояние, а блокировка и жалоба доступны в профиле, чате и на экране звонка. Ни одно приложение не убирает риски полностью: не отправляйте деньги и документы человеку, с которым вы только что познакомились.',
      },
      {
        q: 'Sigo и SUGO — это одно и то же?',
        a: 'Нет. SUGO — самостоятельное голосовое приложение от другого разработчика. Sigo издаётся LITXTECH LTD на sigochat.com и не связано с SUGO и другими приложениями с похожими названиями, не спонсируется и не одобрено ими.',
      },
      {
        q: 'Где скачать настоящий Sigo?',
        a: 'По официальным ссылкам App Store и Google Play на этой странице и на sigochat.com либо в веб-приложении sigochat.com/app. Пакет Android — com.sigo.litxtech, издатель в iOS — LITXTECH LTD.',
      },
    ],
  },

  hi: {
    title: 'Sigo — ऐप क्या है, इसे कौन बनाता है और कैसे चलता है',
    desc: 'Sigo sigochat.com पर LITXTECH LTD द्वारा प्रकाशित 18+ निजी चैट और वैकल्पिक वीडियो कॉल ऐप है। यह क्या करता है, कितना खर्च है और असली ऐप कैसे पहचानें।',
    h1: 'Sigo: वास्तव में यह ऐप क्या है।',
    intro:
      'Sigo वयस्कों 18+ के लिए एक मुफ़्त सोशल डिस्कवरी ऐप है: पास की प्रोफ़ाइल देखें, निजी संदेश भेजें, चैट में लिखित अनुवाद पाएँ और कॉल तभी करें जब दोनों राज़ी हों। यह पेज बताता है कि Sigo क्या है, इसे कौन बनाता है, यह क्या नहीं है और आधिकारिक ऐप कैसे पहचानें।',
    facts: ['केवल 18+', 'प्रकाशक: LITXTECH LTD', 'डाउनलोड मुफ़्त', 'iOS, Android और वेब'],
    sections: [
      {
        h: 'Sigo में आप क्या कर सकते हैं',
        p: 'अनुमानित दूरी के अनुसार सजी प्रोफ़ाइलें खोलें, छोटा बायो और रुचियाँ पढ़ें, फिर निजी संदेश भेजें। फ़ोटो, वीडियो और वॉइस नोट उसी चैट तक सीमित रहते हैं, लिखित संदेश अनुवादित होते हैं, जबकि मूल पाठ दिखता रहता है, और कॉल तभी शुरू होती है जब दोनों वयस्क राज़ी हों।',
      },
      {
        h: 'Sigo को किसने बनाया',
        p: 'Sigo को LITXTECH LTD बनाता, प्रकाशित और संचालित करता है — इंग्लैंड और वेल्स में पंजीकित एक प्राइवेट लिमिटेड कंपनी, संख्या 16745093, स्थापना 26 सितंबर 2025। सहायता और मॉडरेशन यही टीम support@litxtech.com से संभालती है। iOS पर यह Sigo: Video Call नाम से है और Android पैकेज com.sigo.litxtech है।',
      },
      {
        h: 'Sigo क्या नहीं है',
        p: 'Sigo लाइव-स्ट्रीमिंग प्लेटफ़ॉर्म नहीं है, रैंडम कैमरा रूलेट नहीं है, और न ही यह डेट, रिश्ते या कमाई का वादा करता है। SUGO, BIGO Live, Azar, OmeTV, Tigo या Litmatch जैसे मिलते-जुलते नामों वाले ऐप्स से यह अलग उत्पाद है: नाम समान लग सकते हैं, कंपनियाँ और स्टोर पेज असंबंधित हैं।',
      },
      {
        h: 'आधिकारिक Sigo कैसे पहचानें',
        p: 'केवल sigochat.com पर दिए App Store और Google Play लिंक से डाउनलोड करें, या उसी अकाउंट से sigochat.com/app पर वेब ऐप इस्तेमाल करें। Sigo, Sigo Chat, Sigochat और sigochat.com सभी इसी उत्पाद को बताते हैं; Siggo और Sigo Cat आम वर्तनी ग़लतियाँ हैं। प्रकाशक का नाम अलग हो तो वह यह ऐप नहीं है।',
      },
    ],
    faqs: [
      {
        q: 'Sigo क्या है?',
        a: 'Sigo वयस्कों 18+ के लिए मुफ़्त सोशल डिस्कवरी ऐप है — पास या दूसरे देशों के वयस्कों से निजी चैट, चैट में अनुवाद और वैकल्पिक वन-टू-वन वॉइस या वीडियो कॉल। इसमें सार्वजनिक फ़ीड, ट्रेंडिंग पेज या फ़ॉलोअर संख्या नहीं है।',
      },
      {
        q: 'क्या Sigo मुफ़्त है?',
        a: 'हाँ। डाउनलोड, प्रोफ़ाइल बनाना, ब्राउज़ करना और निजी संदेश भेजना मुफ़्त है। आभासी उपहारों और कुछ अतिरिक्त सुविधाओं के लिए कॉइन वैकल्पिक हैं, और मिनट दर हो तो वह कनेक्ट होने से पहले दिखाई जाती है।',
      },
      {
        q: 'क्या Sigo सुरक्षित है?',
        a: 'Sigo केवल 18+ के लिए है, बातचीत डिफ़ॉल्ट रूप से निजी रहती है, केवल अनुमानित दूरी दिखती है, और प्रोफ़ाइल, चैट व कॉल स्क्रीन पर ब्लॉक व रिपोर्ट उपलब्ध हैं। कोई ऐप जोखिम पूरी तरह ख़त्म नहीं करता — नए परिचित को पैसा या पहचान पत्र न भेजें।',
      },
      {
        q: 'क्या Sigo और SUGO एक ही हैं?',
        a: 'नहीं। SUGO किसी अन्य डेवलपर का स्वतंत्र वॉइस-चैट और पार्टी ऐप है। Sigo LITXTECH LTD द्वारा sigochat.com पर प्रकाशित है और SUGO या मिलते-जुलते नामों वाले अन्य ऐप्स से संबद्ध, प्रायोजित या जुड़ा नहीं है।',
      },
      {
        q: 'असली Sigo ऐप कहाँ से डाउनलोड करें?',
        a: 'इस पेज और sigochat.com पर लिंक आधिकारिक App Store व Google Play पेजों से, या sigochat.com/app पर वेब ऐप से। Android पैकेज com.sigo.litxtech है और iOS प्रकाशक LITXTECH LTD है।',
      },
    ],
  },

  id: {
    title: 'Sigo — Apa aplikasinya, siapa pembuatnya, dan bagaimana cara kerjanya',
    desc: 'Sigo adalah aplikasi obrolan pribadi 18+ gratis dengan panggilan video opsional di sigochat.com, diterbitkan LITXTECH LTD. Fitur, biaya, dan cara mengenali aplikasi resminya.',
    h1: 'Sigo: apa sebenarnya aplikasi ini.',
    intro:
      'Sigo adalah aplikasi penemuan sosial gratis untuk dewasa 18 tahun ke atas: lihat profil terdekat, kirim pesan pribadi satu-satu, terjemahkan tulisan di dalam obrolan, dan lakukan panggilan hanya bila kedua pihak setuju. Halaman ini menjelaskan apa itu Sigo, siapa pembuatnya, apa bukan Sigo, dan cara mengenali aplikasi resmi.',
    facts: ['Hanya 18+', 'Diterbitkan LITXTECH LTD', 'Unduh gratis', 'iOS, Android, web'],
    sections: [
      {
        h: 'Yang bisa Anda lakukan di Sigo',
        p: 'Buka profil yang diurutkan berdasarkan perkiraan jarak, baca bio singkat dan minatnya, lalu kirim sapaan pribadi. Foto, video, dan pesan suara tetap berada di dalam percakapan itu; pesan teks dapat diterjemahkan sementara teks aslinya tetap terlihat. Panggilan dimulai hanya jika kedua orang dewasa setuju.',
      },
      {
        h: 'Siapa pembuat Sigo',
        p: 'Sigo dibuat, diterbitkan, dan dioperasikan oleh LITXTECH LTD, perusahaan terbatas pribadi yang terdaftar di Inggris dan Wales, nomor perusahaan 16745093, didirikan 26 September 2025. Dukungan dan moderasi ditangani tim yang sama melalui support@litxtech.com. Di App Store tampil sebagai Sigo: Video Call dan paket Android-nya com.sigo.litxtech.',
      },
      {
        h: 'Apa yang bukan Sigo',
        p: 'Sigo bukan platform siaran langsung, bukan roulette kamera acak, dan tidak menjanjikan kencan, hubungan, atau penghasilan. Sigo juga produk terpisah dari aplikasi bernama mirip seperti SUGO, BIGO Live, Azar, OmeTV, Tigo, dan Litmatch: namanya terdengar serupa, perusahaan dan daftar tokonya tidak berhubungan.',
      },
      {
        h: 'Cara mengenali Sigo resmi',
        p: 'Unduh hanya dari tautan App Store dan Google Play di sigochat.com, atau pakai aplikasi web di sigochat.com/app dengan akun yang sama. Nama Sigo, Sigo Chat, Sigochat, dan sigochat.com merujuk pada satu produk ini; Siggo dan Sigo Cat adalah salah ejaan umum. Jika nama penerbitnya berbeda, itu bukan aplikasi ini.',
      },
    ],
    faqs: [
      {
        q: 'Apa itu Sigo?',
        a: 'Sigo adalah aplikasi penemuan sosial 18+ gratis untuk mengirim pesan pribadi dengan dewasa terdekat atau dari negara lain, dengan terjemahan dalam obrolan dan panggilan suara atau video opsional satu-satu. Tidak ada umpan publik, halaman tren, atau penghitung pengikut.',
      },
      {
        q: 'Apakah Sigo gratis?',
        a: 'Ya. Mengunduh, membuat profil, menjelajah, dan mengirim pesan pribadi gratis. Koin untuk hadiah virtual dan sejumlah ekstra bersifat opsional, dan biaya per menit apa pun ditampilkan sebelum Anda tersambung.',
      },
      {
        q: 'Apakah Sigo aman?',
        a: 'Sigo khusus dewasa 18+, percakapan bersifat privat secara bawaan, hanya menampilkan perkiraan jarak, dan menyediakan blokir serta lapor di profil, obrolan, dan layar panggilan. Tidak ada aplikasi yang menghapus semua risiko, jadi jangan kirim uang atau dokumen identitas kepada orang yang baru dikenal.',
      },
      {
        q: 'Apakah Sigo sama dengan SUGO?',
        a: 'Tidak. SUGO adalah aplikasi obrolan suara dan pesta milik pengembang lain. Sigo diterbitkan LITXTECH LTD di sigochat.com dan tidak berafiliasi, disponsori, atau terhubung dengan SUGO maupun aplikasi bernama mirip lainnya.',
      },
      {
        q: 'Di mana mengunduh aplikasi Sigo asli?',
        a: 'Dari daftar resmi App Store dan Google Play yang ditautkan di halaman ini dan di sigochat.com, atau dari aplikasi web di sigochat.com/app. Paket Android adalah com.sigo.litxtech dan penerbit iOS adalah LITXTECH LTD.',
      },
    ],
  },

  th: {
    title: 'Sigo — แอปนี้คืออะไร ใครทำ และใช้งานอย่างไร',
    desc: 'Sigo คือแอปแชทส่วนตัว 18+ ดาวน์โหลดฟรีบน sigochat.com มีโทรคุยแบบเห็นหน้าตามสมัครใจ พัฒนาโดย LITXTECH LTD ทำอะไรได้บ้าง จ่ายเท่าไร และดูอย่างไรว่าใช่แอปจริง',
    h1: 'Sigo: แอปนี้คืออะไรจริง ๆ',
    intro:
      'Sigo คือแอปค้นหาเพื่อนใหม่ฟรีสำหรับผู้ใหญ่อายุ 18 ปีขึ้นไป ดูโปรไฟล์ใกล้เคียง ส่งข้อความส่วนตัวทีละคน แปลข้อความในห้องแชท และโทรเสียงหรือวิดีโอเมื่อทั้งสองฝ่ายยินยอม หน้านี้บอกชัดว่า Sigo คืออะไร ใครพัฒนา ไม่ใช่สิ่งใด และจะรู้ได้อย่างไรว่าคือแอปทางการ',
    facts: ['สำหรับผู้ใหญ่ 18+', 'เผยแพร่โดย LITXTECH LTD', 'ดาวน์โหลดฟรี', 'iOS Android และเว็บ'],
    sections: [
      {
        h: 'ทำอะไรได้บ้างใน Sigo',
        p: 'เปิดโปรไฟล์ที่เรียงตามระยะโดยประมาณ อ่านประวัติสั้น ๆ และความสนใจ แล้วทักทายแบบส่วนตัว รูปภาพ วิดีโอ และข้อความเสียงอยู่ในบทสนทนานั้นเท่านั้น ข้อความที่พิมพ์ถูกแปลได้โดยยังแสดงต้นฉบับไว้ และการโทรจะเริ่มเมื่อผู้ใหญ่ทั้งสองฝ่ายตกลง',
      },
      {
        h: 'ใครเป็นผู้พัฒนา Sigo',
        p: 'Sigo พัฒนา เผยแพร่ และดำเนินงานโดย LITXTECH LTD บริษัทจำกัดที่จดทะเบียนในอังกฤษและเวลส์ เลขทะเบียน 16745093 ก่อตั้งเมื่อ 26 กันยายน 2025 ฝ่ายซัพพอร์ตและตรวจสอบเนื้อหาเป็นทีมเดิมผ่าน support@litxtech.com บน iOS ใช้ชื่อ Sigo: Video Call และแพ็กเกจ Android คือ com.sigo.litxtech',
      },
      {
        h: 'Sigo ไม่ใช่สิ่งใด',
        p: 'Sigo ไม่ใช่แพลตฟอร์มไลฟ์สด ไม่ใช่รูเล็ตกล้องแบบสุ่ม และไม่สัญญาเรื่องการนัดพบ ความสัมพันธ์ หรือรายได้ และยังคนละผลิตภัณฑ์กับแอปที่ชื่อคล้ายกัน เช่น SUGO, BIGO Live, Azar, OmeTV, Tigo และ Litmatch ชื่ออาจคล้าย แต่บริษัทและรายการในร้านไม่เกี่ยวข้องกัน',
      },
      {
        h: 'วิธีดูว่าใช่ Sigo ตัวจริง',
        p: 'ดาวน์โหลดจากลิงก์ App Store และ Google Play บน sigochat.com เท่านั้น หรือใช้แอปเว็บที่ sigochat.com/app ด้วยบัญชีเดิม ชื่อ Sigo, Sigo Chat, Sigochat และ sigochat.com หมายถึงผลิตภัณฑ์เดียวกัน ส่วน Siggo และ Sigo Cat เป็นการสะกดที่พบบ่อยผิด หากผู้เผยแพร่ชื่อต่างออกไป นั่นไม่ใช่แอปนี้',
      },
    ],
    faqs: [
      {
        q: 'Sigo คืออะไร',
        a: 'Sigo คือแอปค้นหาเพื่อนใหม่ 18+ ฟรีสำหรับการแชทส่วนตัวกับผู้ใหญ่ใกล้เคียงหรือจากต่างประเทศ แปลข้อความในห้องแชทได้ และโทรทีละคนแบบสมัครใจ ฟีดสาธารณะเลือกได้ ไม่มีหน้ามาแรง และไม่มีตัวนับผู้ติดตาม',
      },
      {
        q: 'Sigo ฟรีไหม',
        a: 'ฟรี ดาวน์โหลด สร้างโปรไฟล์ ดูโปรไฟล์ และส่งข้อความส่วนตัวไม่เสียเงิน เหรียญสำหรับของขวัญเสมือนและส่วนเสริมบางอย่างเป็นทางเลือก และถ้ามีการคิดค่าโทรเป็นนาที จะแสดงก่อนเชื่อมต่อ',
      },
      {
        q: 'Sigo ปลอดภัยไหม',
        a: 'Sigo เปิดให้ผู้ใหญ่ 18+ เท่านั้น บทสนทนาเป็นส่วนตัวโดยค่าเริ่มต้น แสดงเฉพาะระยะโดยประมาณ และมีปุ่มบล็อก/รายงานในโปรไฟล์ แชท และหน้าจอโทร ไม่มีแอปใดขจัดความเสี่ยงได้หมด จึงไม่ควรส่งเงินหรือเอกสารยืนยันตัวตนให้คนที่เพิ่งรู้จัก',
      },
      {
        q: 'Sigo กับ SUGO เป็นตัวเดียวกันไหม',
        a: 'ไม่ใช่ SUGO เป็นแอปแชทเสียงและปาร์ตี้แยกต่างหากของผู้พัฒนารายอื่น Sigo เผยแพร่โดย LITXTECH LTD บน sigochat.com และไม่มีความเกี่ยวข้อง การสนับสนุน หรือการรับรองจาก SUGO หรือแอปชื่อคล้ายกัน',
      },
      {
        q: 'ดาวน์โหลดแอป Sigo ของจริงจากไหน',
        a: 'จากรายการทางการของ App Store และ Google Play ที่ลิงก์ในหน้านี้และบน sigochat.com หรือจากแอปเว็บ sigochat.com/app แพ็กเกจ Android คือ com.sigo.litxtech ส่วนผู้เผยแพร่บน iOS คือ LITXTECH LTD',
      },
    ],
  },

  ja: {
    title: 'Sigo とは？18+のプライベートチャットアプリを解説',
    desc: 'Sigo は sigochat.com にある LITXTECH LTD 公開の 18+ 向けプライベートチャットアプリ。できること、料金、公式アプリの見分け方をまとめます。',
    h1: 'Sigo：このアプリの本当の中身。',
    intro:
      'Sigo は18歳以上の大人向けの無料ソーシャルディスカバリーアプリです。近くの成人プロフィールを閲覧し、1対1のプライベートメッセージを送り、チャット内で文章を翻訳し、双方が合意したときだけ音声・ビデオ通話ができます。ここでは Sigo の概要、開発元、そうでないもの、公式アプリの見分け方を説明します。',
    facts: ['18歳以上のみ', '公開元 LITXTECH LTD', 'ダウンロード無料', 'iOS・Android・ウェブ'],
    sections: [
      {
        h: 'Sigo でできること',
        p: 'おおよその距離順に成人プロフィールを開き、短い自己紹介と興味を確認してからプライベートな最初のメッセージを送ります。写真・動画・ボイスメッセージはその会話の中に留まり、文章は翻訳しつつ原文も表示されます。通話は双方の成人が同意したときに始まります。',
      },
      {
        h: '開発元について',
        p: 'Sigo はイングランドおよびウェールズ登記の私有有限公司 LITXTECH LTD（会社番号 16745093、2025年9月26日設立）が開発・公開・運営しています。サポートとモデレーションも同じチームが support@litxtech.com で担当します。App Store では Sigo: Video Call、Android のパッケージ名は com.sigo.litxtech です。',
      },
      {
        h: 'Sigo ではないもの',
        p: 'Sigo はライブ配信プラットフォームでも、ランダムなビデオマッチングでもなく、デートや恋愛、収入を保証もしません。名前が似た SUGO、BIGO Live、Azar、OmeTV、Tigo、Litmatch などとも別の製品です。呼び方は似ていても、企業も開発者もストア掲載も無関係です。',
      },
      {
        h: '公式アプリの見分け方',
        p: 'sigochat.com にある App Store と Google Play のリンクからのみダウンロードするか、同じアカウントで sigochat.com/app のウェブアプリをご利用ください。Sigo、Sigo Chat、Sigochat、sigochat.com はいずれも同一製品を指し、Siggo や Sigo Cat はよくある綴り違いです。公開元が異なる掲載は本アプリではありません。',
      },
    ],
    faqs: [
      {
        q: 'Sigo とは何ですか？',
        a: 'Sigo は18歳以上向けの無料ソーシャルディスカバリーアプリで、近くの成人や海外の人とプライベートにメッセージし、チャット内で翻訳し、希望すれば1対1の通話ができます。公開フィードは任意で、トレンドページやフォロワー数はありません。',
      },
      {
        q: 'Sigo は無料ですか？',
        a: 'はい。ダウンロード、プロフィール作成、閲覧、プライベートメッセージ送信は無料です。ギフトなど用のコインは任意で、分単位の内容料がかかる場合は接続前に表示されます。',
      },
      {
        q: 'Sigo は安全ですか？',
        a: 'Sigo は18歳以上限定で、会話は既定でプライベート、距離はおおまかにだけ表示し、プロフィール・チャット・通話画面でブロックと通報ができます。リスクを完全になくすアプリはないため、知りたての人に現金や身分証を送らないでください。',
      },
      {
        q: 'Sigo と SUGO は同じですか？',
        a: 'いいえ。SUGO は別の開発者による音声チャット・パーティアプリです。Sigo は LITXTECH LTD が sigochat.com で公開しており、SUGO や類似名のアプリとは提携・後援・関連がありません。',
      },
      {
        q: '本物の Sigo アプリはどこで入手できますか？',
        a: 'このページと sigochat.com にリンクされた公式 App Store / Google Play の掲載、または sigochat.com/app のウェブアプリから入手できます。Android は com.sigo.litxtech、iOS の公開元は LITXTECH LTD です。',
      },
    ],
  },

  ko: {
    title: 'Sigo란? 18+ 개인 채팅·영상 통화 앱 정리',
    desc: 'Sigo는 sigochat.com에 있고 LITXTECH LTD가 배포하는 18+ 무료 개인 채팅 앱입니다. 기능, 비용, 공식 앱 구별 방법을 한 페이지에 정리했습니다.',
    h1: 'Sigo: 이 앱의 정확한 정체.',
    intro:
      'Sigo는 만 18세 이상 성인을 위한 무료 소셜 디스커버리 앱입니다. 주변 프로필을 살펴보고, 1:1 개인 메시지를 보내고, 채팅 안에서 글을 번역하고, 양쪽이 동의할 때만 음성·영상 통화를 시작합니다. 이 페이지는 Sigo가 무엇인지, 누가 만드는지, 무엇이 아닌지, 공식 앱은 어떻게 구분하는지 설명합니다.',
    facts: ['18세 이상만', '배포사 LITXTECH LTD', '다운로드 무료', 'iOS·Android·웹'],
    sections: [
      {
        h: 'Sigo에서 할 수 있는 일',
        p: '대략적인 거리 순으로 정리된 성인 프로필을 열고 짧은 소개와 관심사를 읽은 뒤 개인 인사를 보냅니다. 사진, 영상, 음성 메시지는 그 대화 안에만 남고, 텍스트는 번역되면서 원문도 계속 보입니다. 통화는 두 성인 모두 동의할 때 시작됩니다.',
      },
      {
        h: 'Sigo를 만드는 곳',
        p: 'Sigo는 잉글랜드 웨일스 등록 민법상 주식회사 LITXTECH LTD(회사번호 16745093, 2025년 9월 26일 설립)가 개발, 배포, 운영합니다. 상담과 모니터링도 같은 팀이 support@litxtech.com 으로 처리합니다. 앱스토어에는 Sigo: Video Call 로 올라 있고, Android 패키지명은 com.sigo.litxtech 입니다.',
      },
      {
        h: 'Sigo가 아닌 것',
        p: 'Sigo는 라이브 스트리밍 플랫폼도, 랜덤 카메라 룰렛도 아니며, 만남·연애·수익을 약속하지도 않습니다. 이름이 비슷한 SUGO, BIGO Live, Azar, OmeTV, Tigo, Litmatch 와도 별개 제품입니다. 발음은 닮았을 수 있어도 회사와 개발자, 스토어 등록 정보는 무관합니다.',
      },
      {
        h: '공식 Sigo 구별 방법',
        p: 'sigochat.com 에 있는 앱스토어와 Google Play 링크로만 설치하거나, 같은 계정으로 sigochat.com/app 웹 버전을 이용하세요. Sigo, Sigo Chat, Sigochat, sigochat.com 은 모두 같은 제품을 가리키며, Siggo 와 Sigo Cat 은 흔한 철자 실수입니다. 배포사가 다르면 이 앱이 아닙니다.',
      },
    ],
    faqs: [
      {
        q: 'Sigo가 무엇인가요?',
        a: 'Sigo는 가까운 성인이나 해외 이용자와 개인 메시지를 주고받고 채팅 번역과 1:1 음성·영상 통화를 선택할 수 있는 18+ 무료 소셜 디스커버리 앱입니다. 공개 피드는 선택 사항이고, 인기 페이지나 팔로워 수는 없습니다.',
      },
      {
        q: 'Sigo는 무료인가요?',
        a: '네. 다운로드, 프로필 만들기, 둘러보기, 개인 메시지 전송은 무료입니다. 가상 선물용 코인 등은 선택 사항이며, 분당 요금이 있는 통화는 연결 전에 표시됩니다.',
      },
      {
        q: 'Sigo는 안전한가요?',
        a: 'Sigo는 18세 이상만 사용하며 대화는 기본적으로 비공개이고 대략 거리만 표시되며, 프로필·채팅·통화 화면에서 차단과 신고를 할 수 있습니다. 어떤 앱도 위험을 완전히 없애지 못하니 막 알게 된 사람에게 돈이나 신분 서류를 보내지 마세요.',
      },
      {
        q: 'Sigo와 SUGO가 같은 앱인가요?',
        a: '아닙니다. SUGO는 다른 개발사의 독립 음성 채팅·파티 앱입니다. Sigo는 LITXTECH LTD가 sigochat.com 으로 배포하며 SUGO나 유사 이름 앱과 제휴·후원·연관 관계가 없습니다.',
      },
      {
        q: '진짜 Sigo 앱은 어디서 받나요?',
        a: '이 페이지와 sigochat.com 에 링크된 공식 앱스토어, Google Play 등록 페이지, 또는 sigochat.com/app 웹앱에서 받을 수 있습니다. Android 패키지는 com.sigo.litxtech, iOS 배포사는 LITXTECH LTD 입니다.',
      },
    ],
  },

  zh: {
    title: 'Sigo 是什么？18+ 私密聊天与视频通话应用',
    desc: 'Sigo 是 sigochat.com 上由 LITXTECH LTD 发布的 18+ 私密聊天应用，可选语音与视频通话。这里说明它的功能、费用，以及如何识别官方应用。',
    h1: 'Sigo：这款应用的真实定位。',
    intro:
      'Sigo 是一款面向 18 岁以上成年人的免费社交发现应用：浏览附近的成人资料、发送一对一私密消息、在聊天内翻译文字，并在双方同意后才进行语音或视频通话。本页说明 Sigo 是什么、由谁开发、不是什么，以及如何识别官方应用。',
    facts: ['仅限 18+', '发布方 LITXTECH LTD', '免费下载', 'iOS、Android 与网页'],
    sections: [
      {
        h: '你能在 Sigo 做什么',
        p: '按大致距离排序打开成人资料，阅读简短简介与兴趣，然后发送一条私密问候。照片、视频和语音只留在那段对话里；文字消息可翻译，同时仍显示原文；通话需要双方成年人都同意才开始。',
      },
      {
        h: 'Sigo 由谁开发',
        p: 'Sigo 由 LITXTECH LTD 开发、发布并运营，这是一家注册于英格兰和威尔士的私人有限公司，公司编号 16745093，2025 年 9 月 26 日注册成立。客服与内容审核由同一团队通过 support@litxtech.com 处理。App Store 上架名称为 Sigo: Video Call，Android 包名为 com.sigo.litxtech。',
      },
      {
        h: 'Sigo 不是什么',
        p: 'Sigo 不是直播平台，不是随机视频轮盘，也不承诺约会、恋爱或收入。它与名称相近的 SUGO、BIGO Live、Azar、OmeTV、Tigo、Litmatch 也是不同产品：名字可能相似，公司、开发者和商店页面互不关联。',
      },
      {
        h: '如何识别官方 Sigo',
        p: '请只通过 sigochat.com 上的 App Store 与 Google Play 链接下载，或用同一账号访问 sigochat.com/app 网页版。Sigo、Sigo Chat、Sigochat 和 sigochat.com 指的都是同一款产品；Siggo 和 Sigo Cat 是常见拼写错误。若发布方名称不同，则不是本应用。',
      },
    ],
    faqs: [
      {
        q: 'Sigo 是什么？',
        a: 'Sigo 是一款 18+ 免费社交发现应用，用于与附近或海外的成年人私密聊天，支持聊天内文字翻译，并可选择进行一对一语音或视频通话。它的动态是可选功能，也没有粉丝计数。',
      },
      {
        q: 'Sigo 免费吗？',
        a: '是的。下载、创建资料、浏览和发送私密消息都免费。虚拟礼物等的金币为可选消费；如通话按分钟计费，连接前会显示费用。',
      },
      {
        q: 'Sigo 安全吗？',
        a: 'Sigo 仅限 18 岁以上使用，对话默认私密，只显示大致距离，并在资料、聊天和通话页面提供拉黑与举报功能。任何应用都无法完全消除风险，请不要向刚认识的人转账或发送身份证件。',
      },
      {
        q: 'Sigo 和 SUGO 是同一个吗？',
        a: '不是。SUGO 是另一家开发者的独立语音聊天与派对应用。Sigo 由 LITXTECH LTD 在 sigochat.com 发布，与 SUGO 及其他名称相似的应用没有从属、赞助或关联关系。',
      },
      {
        q: '在哪里下载真正的 Sigo？',
        a: '从本页与 sigochat.com 链接的 App Store 和 Google Play 官方页面下载，或使用 sigochat.com/app 网页版。Android 包名是 com.sigo.litxtech，iOS 发布方是 LITXTECH LTD。',
      },
    ],
  },

  ms: {
    title: 'Sigo — Apa aplikasi ini, siapa buat dan bagaimana ia berfungsi',
    desc: 'Sigo ialah aplikasi sembang peribadi 18+ percuma dengan panggilan video pilihan di sigochat.com, diterbitkan oleh LITXTECH LTD. Apa yang boleh dibuat dan cara kenali aplikasi sebenar.',
    h1: 'Sigo: apa sebenarnya aplikasi ini.',
    intro:
      'Sigo ialah aplikasi penemuan sosial percuma untuk dewasa 18 tahun ke atas: lihat profil berdekatan, hantar mesej peribadi satu-satu, terjemahkan tulisan dalam sembang, dan lakukan panggilan hanya apabila kedua-dua pihak bersetuju. Halaman ini menjelaskan apa itu Sigo, siapa pembuatnya, apa bukan Sigo, dan cara mengenali aplikasi rasmi.',
    facts: ['Hanya 18+', 'Diterbitkan LITXTECH LTD', 'Muat turun percuma', 'iOS, Android dan web'],
    sections: [
      {
        h: 'Apa yang boleh anda buat dalam Sigo',
        p: 'Buka profil yang disusun mengikut jarak anggaran, baca bio ringkas dan minat, kemudian hantar sapaan peribadi. Gambar, video dan nota suara kekal dalam perbualan itu; mesej teks boleh diterjemah sambil teks asal kekal kelihatan. Panggilan bermula hanya jika kedua-dua dewasa bersetuju.',
      },
      {
        h: 'Siapa pembuat Sigo',
        p: 'Sigo dibina, diterbitkan dan dikendalikan oleh LITXTECH LTD, sebuah syarikat berhad swasta yang berdaftar di England dan Wales, nombor syarikat 16745093, ditubuhkan pada 26 September 2025. Sokongan dan penyelianya dilakukan pasukan yang sama melalui support@litxtech.com. Dalam App Store ia disenaraikan sebagai Sigo: Video Call dan pakej Android ialah com.sigo.litxtech.',
      },
      {
        h: 'Apa yang bukan Sigo',
        p: 'Sigo bukan platform penstriman langsung, bukan rolet kamera rawak, dan tidak menjanjikan pertemuan, hubungan atau pendapatan. Ia juga produk berasingan daripada aplikasi bernama serupa seperti SUGO, BIGO Live, Azar, OmeTV, Tigo dan Litmatch: namanya mungkin seakan-akan, syarikat dan catatan kedainya tidak berkait.',
      },
      {
        h: 'Cara mengenali Sigo rasmi',
        p: 'Muat turun hanya daripada pautan App Store dan Google Play di sigochat.com, atau guna aplikasi web di sigochat.com/app dengan akaun yang sama. Nama Sigo, Sigo Chat, Sigochat dan sigochat.com merujuk kepada produk yang sama; Siggo dan Sigo Cat ialah ejaan salah yang biasa. Jika penerbitnya berbeza, itu bukan aplikasi ini.',
      },
    ],
    faqs: [
      {
        q: 'Apa itu Sigo?',
        a: 'Sigo ialah aplikasi penemuan sosial 18+ percuma untuk bersembang secara peribadi dengan dewasa berdekatan atau dari luar negara, dengan terjemahan dalam sembang dan panggilan suara atau video satu-satu yang pilihan. Suapan adalah pilihan, halaman trending atau pengikut.',
      },
      {
        q: 'Adakah Sigo percuma?',
        a: 'Ya. Memuat turun, membuat profil, melayari dan menghantar mesej peribadi adalah percuma. Koin untuk hadiah maya dan beberapa ciri tambahan adalah pilihan, dan sebarang kadar seminit dipaparkan sebelum anda bersambung.',
      },
      {
        q: 'Adakah Sigo selamat?',
        a: 'Sigo hanya untuk dewasa 18+, perbualan adalah peribadi secara lalai, hanya jarak anggaran dipaparkan, dan anda boleh menyekat serta melaporkan daripada profil, sembang dan skrin panggilan. Tiada aplikasi menghapus semua risiko, jadi jangan hantar wang atau dokumen identiti kepada orang baharu dikenali.',
      },
      {
        q: 'Adakah Sigo sama dengan SUGO?',
        a: 'Tidak. SUGO ialah aplikasi sembang suara dan parti bebas daripada pembangun lain. Sigo diterbitkan oleh LITXTECH LTD di sigochat.com dan tidak bersekutu, ditaja atau dihubungkan dengan SUGO atau aplikasi bernama serupa.',
      },
      {
        q: 'Di mana memuat turun aplikasi Sigo sebenar?',
        a: 'Daripada catatan rasmi App Store dan Google Play yang dipautkan di halaman ini dan di sigochat.com, atau melalui aplikasi web sigochat.com/app. Pakej Android ialah com.sigo.litxtech dan penerbit iOS ialah LITXTECH LTD.',
      },
    ],
  },

  fa: {
    title: 'سیگو چیست؟ برنامهٔ گفت‌وگوی خصوصی ۱۸+ و تماس تصویری',
    desc: 'سیگو یک برنامهٔ رایگان گفت‌وگوی خصوصی ۱۸+ با تماس تصویری اختیاری در sigochat.com است که LITXTECH LTD آن را منتشر کرده. چه کاری می‌کند، هزینه‌اش چقدر است و نسخهٔ اصلی را چگونه بشناسیم.',
    h1: 'سیگو: این برنامه واقعاً چیست.',
    intro:
      'سیگو یک برنامهٔ رایگان برای آشنایی با بزرگسالان ۱۸ سال به بالاست: مرور پروفایل‌های نزدیک، پیام خصوصی دوتایی، ترجمهٔ نوشته در همان گفت‌وگو و تماس صوتی یا تصویری تنها با رضایت هر دو طرف. این صفحه می‌گوید سیگو چیست، چه کسی آن را ساخته، چه چیزی نیست و چگونه نسخهٔ رسمی را بشناسیم.',
    facts: ['فقط بزرگسالان ۱۸+', 'منتشرشده توسط LITXTECH LTD', 'دانلود رایگان', 'iOS، اندروید و وب'],
    sections: [
      {
        h: 'در سیگو چه کارهایی می‌توانید بکنید',
        p: 'پروفایل‌ها را بر پایهٔ فاصلهٔ تقریبی باز کنید، معرفی کوتاه و علاقه‌مندی‌ها را بخوانید و سپس یک سلام خصوصی بفرستید. عکس، ویدیو و پیام صوتی فقط در همان گفت‌وگو می‌مانند؛ پیام‌های نوشتاری ترجمه می‌شوند و متن اصلی هم قابل دیدن است. تماس تنها وقتی آغاز می‌شود که هر دو بزرگسال راضی باشند.',
      },
      {
        h: 'سازندهٔ سیگو کیست',
        p: 'سیگو را شرکت LITXTECH LTD ساخته، منتشر و اداره می‌کند؛ یک شرکت خصوصی با مسئولیت محدود ثبت‌شده در انگلستان و ولز، شمارهٔ ۱۶۷۴۵۰۹۳، تأسیس ۲۶ سپتامبر ۲۰۲۵. پشتیبانی و نظارت هم با همان تیم و از راه support@litxtech.com انجام می‌شود. در App Store با نام Sigo: Video Call منتشر شده و بستهٔ اندروید آن com.sigo.litxtech است.',
      },
      {
        h: 'سیگو چه چیزی نیست',
        p: 'سیگو بستر پخش زنده نیست، رولت دوربین تصادفی نیست، و قول قرار ملاقات، رابطه یا درآمد نمی‌دهد. از برنامه‌های هم‌نام مانند SUGO، BIGO Live، Azar، OmeTV، Tigo و Litmatch هم جداست: نام‌ها ممکن است شبیه به نظر برسند، اما شرکت‌ها، توسعه‌دهندگان و صفحهٔ فروشگاه‌ها هیچ ربطی به هم ندارند.',
      },
      {
        h: 'چگونه سیگو رسمی را بشناسیم',
        p: 'فقط از پیوندهای App Store و Google Play در sigochat.com دانلود کنید، یا با همان حساب از برنامهٔ وب در sigochat.com/app استفاده کنید. نام‌های Sigo، Sigo Chat، Sigochat و sigochat.com همه به همین یک محصول اشاره دارند؛ Siggo و Sigo Cat غلط‌های رایج املایی‌اند. اگر نام منتشرکننده فرق داشت، آن برنامه همین نیست.',
      },
    ],
    faqs: [
      {
        q: 'سیگو چیست؟',
        a: 'سیگو یک برنامهٔ رایگان آشنایی برای بزرگسالان ۱۸+ است برای گفت‌وگوی خصوصی با افراد نزدیک یا از کشورهای دیگر، با ترجمه در چت و تماس صوتی یا تصویری دوتایی و اختیاری. فید عمومی، صفحهٔ ترند و شمارندهٔ دنبال‌کننده ندارد.',
      },
      {
        q: 'آیا سیگو رایگان است؟',
        a: 'بله. دانلود، ساخت پروفایل، مرور و فرستادن پیام خصوصی رایگان است. سکه‌ها برای هدیه‌های مجازی و چند امکان اضافه اختیاری‌اند و هر نرخ دقیقه‌ای پیش از برقراری تماس نشان داده می‌شود.',
      },
      {
        q: 'آیا سیگو امن است؟',
        a: 'سیگو فقط برای بزرگسالان ۱۸+ است، گفت‌وگوها به‌طور پیش‌فرض خصوصی‌اند، تنها فاصلهٔ تقریبی نمایش داده می‌شود و ابزار مسدود کردن و گزارش در پروفایل، چت و صفحهٔ تماس در دسترس است. هیچ برنامه‌ای خطر را کامل از بین نمی‌برد، پس به کسی که تازه با او آشنا شده‌اید پول یا مدرک هویتی نفرستید.',
      },
      {
        q: 'آیا سیگو همان SUGO است؟',
        a: 'خیر. SUGO یک برنامهٔ مستقل گفت‌وگوی صوتی و مهمانی از توسعه‌دهنده‌ای دیگر است. سیگو را LITXTECH LTD در sigochat.com منتشر می‌کند و هیچ وابستگی، حمایت یا ارتباطی با SUGO و برنامه‌های هم‌نام ندارد.',
      },
      {
        q: 'برنامهٔ واقعی سیگو را از کجا دانلود کنیم؟',
        a: 'از فهرست‌های رسمی App Store و Google Play که در همین صفحه و در sigochat.com پیوند شده‌اند، یا از برنامهٔ وب در sigochat.com/app. بستهٔ اندروید com.sigo.litxtech و منتشرکنندهٔ iOS شرکت LITXTECH LTD است.',
      },
    ],
  },
};

export const SIGO_HUB_LANDINGS = Object.entries(COPY).map(([language, cfg]) => ({
  key: `${language}-${SIGO_HUB_TOPIC}`,
  language,
  topic: SIGO_HUB_TOPIC,
  slug: 'sigo',
  updated: '2026-12-30',
  meta: { title: cfg.title, description: cfg.desc },
  h1: cfg.h1,
  intro: cfg.intro,
  quickFacts: cfg.facts,
  sections: cfg.sections.map(({ h, p }) => ({ h, p })),
  faqs: cfg.faqs.map(({ q, a }) => ({ q, a })),
}));

// Pill labels for the brand-family pages the hub hands readers to. The targets
// are existing topics (see landings-brand*.mjs), so nothing new is invented
// here — only the anchor text, localised.
export const SIGO_HUB_LINK_LABELS = {
  en: { brand: 'Sigo Chat', app: 'Sigo app', why: 'Why Sigo', safe: 'Is Sigo safe?', free: 'Is Sigo free?', wiki: 'Sigo guides', live: 'Live video chat rooms', golive: 'Go live and earn' },
  tr: { brand: 'Sigo Chat', app: 'Sigo uygulaması', why: 'Neden Sigo?', safe: 'Sigo güvenli mi?', free: 'Sigo ücretsiz mi?', wiki: 'Sigo kılavuzları', live: 'Canlı yayın odaları', golive: 'Canlı yayına geç, kazan' },
  es: { brand: 'Sigo Chat', app: 'la app de Sigo', why: 'por qué elegir Sigo', safe: '¿Sigo es seguro?', free: '¿Sigo es gratis?', wiki: 'guías de Sigo', live: 'Salas de vídeo en directo', golive: 'Haz un directo y gana' },
  ar: { brand: 'Sigo Chat', app: 'تطبيق سيغو', why: 'لماذا سيغو؟', safe: 'هل سيغو آمن؟', free: 'هل سيغو مجاني؟', wiki: 'أدلة سيغو', live: 'غرف بث فيديو مباشرة', golive: 'أبث مباشرة واربح' },
  fil: { brand: 'Sigo Chat', app: 'Sigo app', why: 'bakit Sigo', safe: 'ligtas ba ang Sigo?', free: 'libre ba ang Sigo?', wiki: 'gabay sa Sigo', live: 'Live video chat rooms', golive: 'Mag-live at kumita' },
  pt: { brand: 'Sigo Chat', app: 'app do Sigo', why: 'por que o Sigo', safe: 'O Sigo é seguro?', free: 'O Sigo é grátis?', wiki: 'guias do Sigo', live: 'Salas de vídeo ao vivo', golive: 'Faça uma live e ganhe' },
  fr: { brand: 'Sigo Chat', app: 'l’application Sigo', why: 'pourquoi choisir Sigo', safe: 'Sigo est-il sûr ?', free: 'Sigo est-il gratuit ?', wiki: 'guides Sigo', live: 'Salons vidéo en direct', golive: 'Lancer un direct et gagner' },
  de: { brand: 'Sigo Chat', app: 'Sigo-App', why: 'Warum Sigo?', safe: 'Ist Sigo sicher?', free: 'Ist Sigo kostenlos?', wiki: 'Sigo-Anleitungen', live: 'Live-Video-Räume', golive: 'Live gehen und verdienen' },
  ru: { brand: 'Sigo Chat', app: 'приложение Sigo', why: 'почему Sigo', safe: 'безопасен ли Sigo?', free: 'бесплатен ли Sigo?', wiki: 'гиды Sigo', live: 'Комнаты прямых эфиров', golive: 'Эфиры и заработок' },
  hi: { brand: 'Sigo Chat', app: 'Sigo ऐप', why: 'Sigo क्यों', safe: 'क्या Sigo सुरक्षित है?', free: 'क्या Sigo मुफ़्त है?', wiki: 'Sigo मार्गदर्शिका' },
  id: { brand: 'Sigo Chat', app: 'aplikasi Sigo', why: 'kenapa Sigo', safe: 'apakah Sigo aman?', free: 'apakah Sigo gratis?', wiki: 'panduan Sigo', live: 'Ruang video live', golive: 'Mulai live, mulai earning' },
  th: { brand: 'Sigo Chat', app: 'แอป Sigo', why: 'ทำไมต้อง Sigo', safe: 'Sigo ปลอดภัยไหม', free: 'Sigo ฟรีไหม', wiki: 'คู่มือ Sigo', live: 'ห้องวิดีโอไลฟ์สด', golive: 'เปิดไลฟ์แล้วรับรางวัล' },
  ja: { brand: 'Sigo Chat', app: 'Sigo アプリ', why: 'Sigo が選ばれる理由', safe: 'Sigo は安全？', free: 'Sigo は無料？', wiki: 'Sigo 使い方ガイド' },
  ko: { brand: 'Sigo Chat', app: 'Sigo 앱', why: 'Sigo를 선택하는 이유', safe: 'Sigo는 안전할까?', free: 'Sigo는 무료일까?', wiki: 'Sigo 사용 가이드' },
  zh: { brand: 'Sigo Chat', app: 'Sigo 应用', why: '为什么选 Sigo', safe: 'Sigo 安全吗', free: 'Sigo 免费吗', wiki: 'Sigo 使用指南' },
  ms: { brand: 'Sigo Chat', app: 'aplikasi Sigo', why: 'kenapa Sigo', safe: 'adakah Sigo selamat?', free: 'adakah Sigo percuma?', wiki: 'panduan Sigo', live: 'Bilik video langsung', golive: 'Buat live dan jana' },
  fa: { brand: 'Sigo Chat', app: 'برنامهٔ سیگو', why: 'چرا سیگو؟', safe: 'آیا سیگو امن است؟', free: 'آیا سیگو رایگان است؟', wiki: 'راهنماهای سیگو' },
};

// Topics the hub links out to, in display order.
export const SIGO_HUB_LINK_TOPICS = [
  ['brand', 'brand'],
  ['sigoBrand', 'app'],
  ['whySigo', 'why'],
  ['sigoTrust', 'safe'],
  ['sigoFree', 'free'],
  ['liveRooms', 'live'],
  ['goLive', 'golive'],
  ['sigoWiki', 'wiki'],
];

// Slugs a crawler or an old link would naturally try for "what is Sigo" in each
// locale. They are never built as pages; they 301 to the local brand hub so the
// accumulated links land somewhere useful instead of a 404. ASCII
// transliterations only — the worker sees percent-encoded pathnames.
export const SIGO_HUB_GUESS_SLUGS = {
  en: ['what-is-sigo', 'sigo-what-is', 'about-sigo-app'],
  tr: ['sigo-nedir', 'sigo-nedir-ne', 'nedir-sigo', 'sigo-app'],
  es: ['que-es-sigo', 'que-es-sigo-chat', 'sigo-app'],
  pt: ['o-que-e-sigo', 'app-sigo'],
  fr: ['quest-ce-que-sigo', 'quest-ce-que-le-sigo', 'application-sigo'],
  de: ['was-ist-sigo', 'sigo-app'],
  ru: ['chto-takoe-sigo', 'sigo-prilozhenie'],
  hi: ['sigo-kya-hai', 'sigo-app'],
  id: ['apa-itu-sigo', 'sigo-app'],
  th: ['sigo-khue-arai', 'aeb-sigo'],
  ja: ['sigo-toha', 'sigo-apuri'],
  ko: ['sigo-lan', 'sigo-aeb'],
  zh: ['sigo-shi-shenme', 'sigo-yingyong'],
  ms: ['apa-itu-sigo', 'sigo-app'],
  fil: ['ano-ang-sigo', 'sigo-app'],
  ar: ['ma-huwa-sigo', 'tatbiq-sigo'],
  fa: ['sigo-chist', 'ap-e-sigo'],
};
