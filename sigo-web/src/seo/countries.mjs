// Country landing pages. Each entry is one crawlable page with its own
// localized copy and a regional hreflang value. Pages that share a cluster
// (e.g. the Philippines in English and Filipino) are mutual alternates.

export const COUNTRIES = [
  {
    key: 'tr-turkiye',
    cluster: 'turkiye',
    language: 'tr',
    slug: 'turkiye',
    hreflang: 'tr-TR',
    name: 'Türkiye',
    meta: {
      title: "Sigo Türkiye — Yakınındaki insanlarla tanış",
      description:
        "Sigo, Türkiye'de 18 yaş üstü yetişkinler için yakındaki insanlarla tanışma, özel mesajlaşma, sohbet çevirisi ve görüntülü arama. Ücretsiz indir.",
    },
    h1: "Türkiye'de yakınındaki insanlarla tanış.",
    intro:
      "İstanbul'dan İzmir'e, Ankara'dan Anadolu'nun dört bir yanına — Sigo, bulunduğun bölgedeki yetişkinlerle tanışmanın özel ve sakin bir yolunu sunar. Herkese açık bir akış, takipçi sayısı veya popülerlik yarışı yok. Sadece profiller, sohbet ve senin belirlediğin sınırlar.",
    sections: [
      {
        h: 'Yakınlık gösterilir, adresin gösterilmez',
        p: "Keşfet ekranı sana yaklaşık bir mesafe gösterir; tam konumun diğer kullanıcılara hiçbir zaman açılmaz. Şehir, mahalle veya sokak bilgisi paylaşmak zorunda değilsin. Konum iznini cihazından ve uygulama ayarlarından istediğin zaman değiştirebilirsin.",
      },
      {
        h: 'Türkçe sohbet, senin kuralların',
        p: "Uygulama arayüzü Türkçe kullanılabilir. Sana kimlerin mesaj atabileceğini seçebilir, rahatsız edici bir profili tek dokunuşla engelleyebilir veya bildirebilirsin. Engelleme anında iletişimi keser; bildirimler moderasyon ekibimize iletilir.",
      },
      {
        h: 'Görüntülü aramaya birlikte karar verin',
        p: "Arama, herkese açık bir profilden değil, sohbetin içinden başlatılır. İki taraf da hazır olduğunda tek dokunuşla görüntülü veya sesli aramaya geçebilirsiniz. Hazır değilsen yazışmaya devam etmek tamamen normaldir.",
      },
    ],
    faqs: [
      {
        q: "Sigo Türkiye'de kullanılabilir mi?",
        a: "Sigo iOS ve Android için geliştirildi ve mağaza sayfaları üzerinden indirilebilir. Uygulama mağazalarının ülke bazlı kullanılabilirliği değişebilir; indirme sayfasındaki mağaza bağlantılarını kullanabilirsin.",
      },
      {
        q: 'Arayüz Türkçe mi?',
        a: "Evet. Sigo arayüzü Türkçe, İngilizce ve İspanyolca dahil olmak üzere birden fazla dilde kullanılabilir. Sohbet mesajları ayrıca konuşma içinde çevrilebilir.",
      },
      {
        q: 'Tam konumum görünür mü?',
        a: 'Hayır. Keşfet yalnızca yaklaşık mesafe gösterir. Adresin veya kesin konumun diğer kullanıcılara gösterilmez.',
      },
    ],
  },
  {
    key: 'es-espana',
    cluster: 'espana',
    language: 'es',
    slug: 'espana',
    hreflang: 'es-ES',
    name: 'España',
    meta: {
      title: 'Sigo en España — Conoce gente cerca de ti',
      description:
        'Sigo es la app de descubrimiento social para mayores de 18 años en España: conoce gente cercana, chatea en privado, traduce conversaciones y haz videollamadas cuando ambos queráis.',
    },
    h1: 'Conoce gente cerca de ti en España.',
    intro:
      'Desde Madrid y Barcelona hasta Valencia, Sevilla o Bilbao: Sigo te permite descubrir perfiles cercanos y empezar una conversación privada sin un muro público ni un concurso de popularidad. Tú decides cuándo saludar, qué compartir y cuándo pasar a una videollamada.',
    sections: [
      {
        h: 'Distancia aproximada, nunca tu dirección',
        p: 'La sección Descubrir muestra una distancia aproximada para que encuentres a gente de tu zona sin revelar tu posición exacta. Puedes ajustar los permisos de ubicación en el móvil y en la app, y cambiar de opinión cuando quieras.',
      },
      {
        h: 'Conversaciones privadas y controles claros',
        p: 'Los mensajes, las fotos y los chats de grupo se quedan dentro de la conversación, no en un tablón público. Puedes elegir quién te escribe, bloquear a alguien al instante y enviar un reporte al equipo de moderación en pocos pasos.',
      },
      {
        h: 'Videollamada solo si los dos queréis',
        p: 'La llamada se inicia desde el chat, no desde un perfil público. Si prefieres seguir escribiendo, no pasa nada: ignorar una llamada o decir que todavía no es el momento es parte de usar Sigo con calma.',
      },
    ],
    faqs: [
      {
        q: '¿Sigo está disponible en España?',
        a: 'Sigo se distribuye para iOS y Android a través de App Store y Google Play. La disponibilidad puede variar según el país y la tienda; utiliza los botones de descarga de esta página para abrir la ficha de tu dispositivo.',
      },
      {
        q: '¿Puedo usar la app en español?',
        a: 'Sí. La interfaz de Sigo está disponible en español, inglés y turco, entre otros idiomas, y los mensajes del chat se pueden traducir dentro de la conversación.',
      },
      {
        q: '¿Se muestra mi ubicación exacta?',
        a: 'No. Descubrir utiliza una distancia aproximada. Tu dirección ni tu posición exacta se muestran a otras personas.',
      },
    ],
  },
  {
    key: 'es-venezuela',
    cluster: 'venezuela',
    language: 'es',
    slug: 'venezuela',
    hreflang: 'es-VE',
    name: 'Venezuela',
    meta: {
      title: 'Sigo en Venezuela — Conoce gente cerca de ti',
      description:
        'Sigo en Venezuela: descubre personas cercanas, conversa en privado, traduce mensajes y pasa a una videollamada solo cuando ambos queráis. Para mayores de 18 años.',
    },
    h1: 'Conoce gente cerca de ti en Venezuela.',
    intro:
      'Caracas, Maracaibo, Valencia, Barquisimeto y más allá: Sigo reúne descubrimiento por cercanía, mensajería privada y llamadas en una sola app, sin feed público. La idea es simple: encontrar personas reales de tu zona y hablar a tu ritmo.',
    sections: [
      {
        h: 'Cercanía sin exponer tu casa',
        p: 'Sigo muestra una distancia aproximada, no tu dirección ni tu punto exacto en el mapa. Así puedes ver quién está cerca sin compartir más de lo que quieres. Los permisos de ubicación se controlan desde el teléfono y desde la app.',
      },
      {
        h: 'Chat privado con traducción integrada',
        p: 'Puedes escribir en español y traducir los mensajes dentro de la conversación cuando hablas con alguien de otro idioma. El mensaje original sigue visible para que compruebes el significado antes de responder.',
      },
      {
        h: 'Seguridad y límites a tu manera',
        p: 'Elige quién puede escribirte, bloquea o reporta perfiles en pocos toques y decide cuándo una conversación termina. Sigo no muestra un contador público de seguidores ni una línea de tiempo abierta.',
      },
    ],
    faqs: [
      {
        q: '¿Sigo funciona en Venezuela?',
        a: 'Sigo está disponible para iOS y Android a través de las tiendas de aplicaciones. La disponibilidad puede variar según el país y la tienda; usa los botones de descarga de esta página para abrir la ficha correspondiente.',
      },
      {
        q: '¿Cómo se compran las monedas?',
        a: 'Las monedas son opcionales y se compran dentro de la app mediante Google Play o App Store. No hay suscripción y las monedas no tienen valor en efectivo.',
      },
      {
        q: '¿Puedo traducir los chats?',
        a: 'Sí. Los mensajes se pueden traducir dentro de la conversación, manteniendo el texto original visible.',
      },
    ],
  },
  {
    key: 'es-colombia',
    cluster: 'colombia',
    language: 'es',
    slug: 'colombia',
    hreflang: 'es-CO',
    name: 'Colombia',
    meta: {
      title: 'Sigo en Colombia — Conoce gente cerca de ti',
      description:
        'Sigo en Colombia: conoce personas cercanas en Bogotá, Medellín, Cali o Cartagena, chatea en privado, traduce conversaciones y haz videollamadas cuando ambos queráis.',
    },
    h1: 'Conoce gente cerca de ti en Colombia.',
    intro:
      'De Bogotá a Medellín, de Cali a Barranquilla o Cartagena: Sigo te ayuda a descubrir personas de tu zona y iniciar una conversación privada. Sin muro público, sin conteo de seguidores y sin presión para llamar antes de estar listo.',
    sections: [
      {
        h: 'Descubre por cercanía, no por dirección',
        p: 'La distancia que ves es aproximada. Sigo no comparte tu dirección ni tu posición exacta con otras personas, y puedes desactivar o ajustar la ubicación desde los ajustes del teléfono y de la app.',
      },
      {
        h: 'Mensajes que se quedan en la conversación',
        p: 'Fotos, videos y chats de grupo se mantienen dentro del chat privado. Tú eliges quién puede escribirte y puedes bloquear o reportar a cualquier perfil desde el menú de la conversación.',
      },
      {
        h: 'Videollamada cuando los dos estén de acuerdo',
        p: 'La llamada se inicia desde el chat con un toque. Si prefieres seguir por texto, puedes ignorar la llamada sin que la conversación termine. Durante la llamada, el chat interno te permite compartir un enlace o un detalle.',
      },
    ],
    faqs: [
      {
        q: '¿Sigo está disponible en Colombia?',
        a: 'Sigo se puede descargar para iOS y Android desde las tiendas de aplicaciones. La disponibilidad puede variar según el país y la tienda; usa los botones de esta página para abrir la ficha de tu dispositivo.',
      },
      {
        q: '¿La app está en español?',
        a: 'Sí. La interfaz de Sigo incluye español, inglés y turco, entre otros idiomas. Los mensajes también se pueden traducir dentro de la conversación.',
      },
      {
        q: '¿Necesito pagar para enviar mensajes?',
        a: 'No. Enviar mensajes y comenzar conversaciones es gratis. Las monedas son opcionales y se usan para regalos virtuales y extras seleccionados.',
      },
    ],
  },
  {
    key: 'en-philippines',
    cluster: 'philippines',
    language: 'en',
    slug: 'philippines',
    hreflang: 'en-PH',
    name: 'Philippines',
    meta: {
      title: 'Sigo in the Philippines — Meet people near you',
      description:
        'Sigo in the Philippines: discover people nearby in Manila, Cebu, Davao and beyond, chat privately, translate messages and start a video call only when you both want to.',
    },
    h1: 'Meet people near you in the Philippines.',
    intro:
      'From Metro Manila to Cebu, Davao and beyond, Sigo helps adults 18+ discover people in their area and start a private conversation. There is no public feed and no follower contest — just profiles, messages and calls at your own pace.',
    sections: [
      {
        h: 'Nearby means approximate, not your address',
        p: 'Discover shows a rough distance so you can find people around you without revealing your exact position. Location permissions can be adjusted on your phone and in the app, and you can change them whenever you like.',
      },
      {
        h: 'Private chat, with translation when you need it',
        p: 'Photos, videos and group chats stay inside your conversation. If you are talking to someone who speaks another language, messages can be translated inside the chat while the original stays visible.',
      },
      {
        h: 'Video calls only by agreement',
        p: 'Calls start from the conversation, not from a public profile. Keep texting if you are not ready, ignore a call, or move to video when you are comfortable. In-call chat lets you share a link without ending the conversation.',
      },
    ],
    faqs: [
      {
        q: 'Is Sigo available in the Philippines?',
        a: 'Sigo is built for iOS and Android and distributed through the App Store and Google Play. Availability can vary by country and store, so use the download buttons on this page to open the listing for your device.',
      },
      {
        q: 'Is there a Filipino version?',
        a: 'Yes. Sigo has a Filipino page and the app interface supports multiple languages. Chat messages can also be translated inside the conversation.',
      },
      {
        q: 'How much does Sigo cost?',
        a: 'Sigo is free to download and use. Coins are optional, bought inside the app for virtual gifts and extras, and there is no subscription.',
      },
    ],
  },
  {
    key: 'fil-pilipinas',
    cluster: 'philippines',
    language: 'fil',
    slug: 'pilipinas',
    hreflang: 'fil-PH',
    name: 'Pilipinas',
    meta: {
      title: 'Sigo sa Pilipinas — Makilala ang mga tao malapit sa iyo',
      description:
        'Sigo sa Pilipinas: tuklasin ang mga tao malapit sa Manila, Cebu, Davao at iba pa, mag-chat nang pribado, mag-translate ng mensahe at mag-video call kapag pareho kayong handa.',
    },
    h1: 'Makilala ang mga tao malapit sa iyo sa Pilipinas.',
    intro:
      'Mula Metro Manila hanggang Cebu, Davao at iba pang lugar, tinutulungan ng Sigo ang mga adultong 18+ na makilala ang mga tao sa kanilang lugar at magsimula ng pribadong usapan. Walang public feed at walang paligsahan sa followers — mga profile, mensahe at tawag lang sa sarili mong bilis.',
    sections: [
      {
        h: 'Ang “malapit” ay tantya, hindi ang address mo',
        p: 'Nagpapakita ang Discover ng tantyang distansya para makahanap ka ng mga tao sa paligid mo nang hindi ibinubunyag ang eksaktong lokasyon. Maaari mong baguhin ang location permission sa telepono at sa app anumang oras.',
      },
      {
        h: 'Pribadong chat, may translation kung kailangan',
        p: 'Mga larawan, video at group chat ay nananatili sa loob ng usapan. Kung kausap mo ang taong iba ang wika, maaaring i-translate ang mga mensahe sa loob ng chat habang nakikita pa rin ang orihinal.',
      },
      {
        h: 'Video call lang kapag parehong pumayag',
        p: 'Nagsisimula ang tawag sa usapan, hindi sa public profile. Maaari kang magpatuloy sa text kung hindi ka pa handa, balewalain ang tawag, o lumipat sa video kapag komportable ka na.',
      },
    ],
    faqs: [
      {
        q: 'Available ba ang Sigo sa Pilipinas?',
        a: 'Ginawa ang Sigo para sa iOS at Android at ipinamimigay sa App Store at Google Play. Maaaring mag-iba ang availability ayon sa bansa at store; gamitin ang download buttons sa page na ito para buksan ang listing ng device mo.',
      },
      {
        q: 'May Filipino na bersyon ba?',
        a: 'Oo. May Filipino na page ang Sigo at sinusuportahan ng app ang maraming wika. Maaari ring i-translate ang mga chat message sa loob ng usapan.',
      },
      {
        q: 'Magkano ang Sigo?',
        a: 'Libre ang pag-download at paggamit ng Sigo. Ang coins ay opsyonal, binibili sa loob ng app para sa virtual gifts at extras, at walang subscription.',
      },
    ],
  },
  {
    key: 'ar-saudi-arabia',
    cluster: 'saudi-arabia',
    language: 'ar',
    slug: 'saudi-arabia',
    hreflang: 'ar-SA',
    name: 'المملكة العربية السعودية',
    meta: {
      title: 'Sigo في السعودية — تعرّف على أشخاص قريبين منك',
      description:
        'Sigo في السعودية: اكتشف أشخاصًا قريبين منك في الرياض وجدة والدمام، تحدّث بخصوصية، ترجم الرسائل وابدأ مكالمة فيديو عندما تتفقان فقط. للبالغين 18+.',
    },
    h1: 'تعرّف على أشخاص قريبين منك في السعودية.',
    intro:
      'من الرياض إلى جدة والدمام: يساعدك Sigo على اكتشاف أشخاص بالغين في منطقتك وبدء محادثة خاصة، دون موجز عام أو سباق على المتابعين. أنت تقرر متى تبدأ الحديث، وماذا تشارك، ومتى تنتقل إلى مكالمة.',
    sections: [
      {
        h: 'مسافة تقريبية، وليس عنوانك',
        p: 'يعرض قسم الاستكشاف مسافة تقريبية فقط، حتى تجد أشخاصًا قريبين منك دون كشف موقعك الدقيق. يمكنك تعديل صلاحيات الموقع من هاتفك ومن التطبيق في أي وقت.',
      },
      {
        h: 'محادثة خاصة وتحكم واضح',
        p: 'تبقى الرسائل والصور ومحادثات المجموعة داخل المحادثة، وليس على لوحة عامة. يمكنك اختيار من يستطيع مراسلتك، وحظر أي حساب أو الإبلاغ عنه خلال خطوات قليلة.',
      },
      {
        h: 'مكالمة فيديو بموافقة الطرفين',
        p: 'تبدأ المكالمة من المحادثة وليس من ملف عام. إذا لم تكن مستعدًا، يمكنك متابعة الكتابة أو تجاهل المكالمة. وخلال المكالمة يتيح لك الدردشة الداخلية مشاركة رابط أو معلومة دون إنهاء الحديث.',
      },
    ],
    faqs: [
      {
        q: 'هل Sigo متاح في السعودية؟',
        a: 'صُمم Sigo لنظامي iOS وAndroid ويُوزّع عبر App Store وGoogle Play. قد تختلف الإتاحة حسب البلد والمتجر؛ استخدم أزرار التنزيل في هذه الصفحة لفتح صفحة جهازك.',
      },
      {
        q: 'هل الواجهة بالعربية؟',
        a: 'نعم. يدعم Sigo واجهة عربية مع اتجاه كتابة من اليمين إلى اليسار، إلى جانب لغات أخرى. ويمكن ترجمة رسائل الدردشة داخل المحادثة.',
      },
      {
        q: 'هل يظهر موقعي الدقيق؟',
        a: 'لا. يعرض الاستكشاف مسافة تقريبية فقط، ولا يُظهر عنوانك أو موقعك الدقيق للمستخدمين الآخرين.',
      },
    ],
  },
  {
    key: 'ar-kuwait',
    cluster: 'kuwait',
    language: 'ar',
    slug: 'kuwait',
    hreflang: 'ar-KW',
    name: 'الكويت',
    meta: {
      title: 'Sigo في الكويت — تعرّف على أشخاص قريبين منك',
      description:
        'Sigo في الكويت: اكتشف أشخاصًا قريبين منك في مدينة الكويت والسالمية وحولي، تحدّث بخصوصية، ترجم الرسائل وابدأ مكالمة عندما تتفقان فقط. للبالغين 18+.',
    },
    h1: 'تعرّف على أشخاص قريبين منك في الكويت.',
    intro:
      'في مدينة الكويت أو السالمية أو حولي: يتيح لك Sigo اكتشاف أشخاص بالغين في محيطك وبدء محادثة خاصة بهدوء. لا موجز عام ولا عدد متابعين علني — فقط ملفات ورسائل ومكالمات عندما تكون مستعدًا.',
    sections: [
      {
        h: 'الخصوصية أولًا',
        p: 'يعرض الاستكشاف مسافة تقريبية بدلًا من موقعك الدقيق. يمكنك إيقاف مشاركة الموقع أو تعديلها من إعدادات الهاتف والتطبيق، ولا يظهر عنوانك لأي مستخدم آخر.',
      },
      {
        h: 'محادثات تبقى بينكما',
        p: 'الصور والفيديوهات ومحادثات المجموعة تبقى داخل المحادثة الخاصة. اختر من يمكنه مراسلتك، واستخدم الحظر أو الإبلاغ عند الحاجة وسيصل البلاغ إلى فريق الإشراف.',
      },
      {
        h: 'المكالمة قرار مشترك',
        p: 'تبدأ المكالمة من المحادثة بلمسة واحدة. إذا كنت تفضل الكتابة، يمكنك تجاهل المكالمة ومتابعة الحديث. ولا حاجة للاستعجال: شارك رابطًا أو معلومة عبر دردشة المكالمة إن أردت.',
      },
    ],
    faqs: [
      {
        q: 'هل Sigo متاح في الكويت؟',
        a: 'يتوفر Sigo لنظامي iOS وAndroid عبر App Store وGoogle Play. قد تختلف الإتاحة حسب البلد والمتجر؛ استخدم أزرار التنزيل في هذه الصفحة.',
      },
      {
        q: 'هل يمكن استخدام التطبيق بالعربية؟',
        a: 'نعم. يدعم Sigo واجهة عربية باتجاه من اليمين إلى اليسار، ويمكن ترجمة رسائل الدردشة داخل المحادثة.',
      },
      {
        q: 'ما هي العملات داخل التطبيق؟',
        a: 'العملات اختيارية وتُشترى داخل التطبيق عبر Google Play أو App Store لاستخدامها في الهدايا الافتراضية وبعض الإضافات. لا توجد قيمة نقدية للعملات ولا اشتراك إلزامي.',
      },
    ],
  },
  {
    key: 'ar-syria',
    cluster: 'syria',
    language: 'ar',
    slug: 'syria',
    hreflang: 'ar-SY',
    name: 'سوريا',
    meta: {
      title: 'Sigo في سوريا — تعرّف على أشخاص قريبين منك',
      description:
        'Sigo في سوريا: اكتشف أشخاصًا قريبين منك في دمشق وحلب وحمص واللاذقية، تحدّث بخصوصية وترجم الرسائل، وابدأ مكالمة عندما تتفقان فقط. للبالغين 18+.',
    },
    h1: 'تعرّف على أشخاص قريبين منك في سوريا.',
    intro:
      'من دمشق إلى حلب وحمص واللاذقية: يوفّر Sigo طريقة خاصة وهادئة لاكتشاف أشخاص بالغين في محيطك وبدء محادثة. لا موجز عام ولا أرقام متابعين — أنت تحدد وتيرة التعارف وحدوده.',
    sections: [
      {
        h: 'قرب بلا كشف للعنوان',
        p: 'يعرض الاستكشاف مسافة تقريبية فقط. لا يظهر عنوانك أو موقعك الدقيق لأي مستخدم، ويمكنك التحكم بإذن الموقع من الهاتف ومن إعدادات التطبيق.',
      },
      {
        h: 'محادثة خاصة بلغتك',
        p: 'يدعم التطبيق واجهة عربية، ويمكن ترجمة الرسائل داخل المحادثة عند الحديث مع شخص بلغة أخرى. تبقى الرسالة الأصلية ظاهرة لتتحقق من المعنى.',
      },
      {
        h: 'حدودك تحت سيطرتك',
        p: 'اختر من يستطيع مراسلتك، واحظر أو أبلغ عن أي حساب خلال خطوات قليلة. المكالمة لا تبدأ إلا بموافقتكما، ويمكنك الاكتفاء بالكتابة إذا كنت تفضل ذلك.',
      },
    ],
    faqs: [
      {
        q: 'هل Sigo متاح في سوريا؟',
        a: 'يُوزّع Sigo عبر App Store وGoogle Play، وقد تختلف الإتاحة حسب البلد والمتجر. استخدم أزرار التنزيل في هذه الصفحة لفتح صفحة جهازك.',
      },
      {
        q: 'هل يمكن ترجمة المحادثات؟',
        a: 'نعم. يمكن ترجمة رسائل الدردشة داخل المحادثة مع إبقاء النص الأصلي ظاهرًا.',
      },
      {
        q: 'هل يظهر موقعي لأشخاص آخرين؟',
        a: 'لا. يقتصر الاستكشاف على مسافة تقريبية ولا يعرض عنوانك أو إحداثياتك الدقيقة.',
      },
    ],
  },
];

export function getCountryPage(language, slug) {
  return COUNTRIES.find((c) => c.language === language && c.slug === slug) || null;
}

export function countriesForLanguage(language) {
  return COUNTRIES.filter((c) => c.language === language);
}

export function countryCluster(country) {
  return COUNTRIES.filter((c) => c.cluster === country.cluster);
}
