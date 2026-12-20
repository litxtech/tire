// Country landing pages. Each entry is one crawlable page with its own
// localized copy and a regional hreflang value. Pages that share a cluster
// (e.g. the Philippines in English and Filipino) are mutual alternates.

import { WORLD_COUNTRIES } from './countries-world.mjs';
import { EXPANDED_COUNTRIES } from './countries-expanded.mjs';

export const COUNTRIES = [
  {
    key: 'tr-turkiye',
    cluster: 'turkiye',
    language: 'tr',
    slug: 'turkiye',
    hreflang: 'tr-TR',
    name: 'Türkiye',
    updated: '2026-12-20',
    meta: {
      title: "Sigo Türkiye — Canlı Sohbet ve Yakınındaki İnsanlarla Tanış",
      description:
        "Türkiye'de 18+ yetişkinlerle canlı sohbet et: yakınındaki gerçek profiller, özel mesaj, çeviri ve 1v1 görüntülü veya sesli arama. Ücretsiz indir.",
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
        a: 'Las monedas son opcionales y se compran mediante Google Play o App Store; la suscripción VIP es opcional y las monedas no tienen valor en efectivo.',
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
        a: 'Sigo is free to download and use. Coins are optional, bought inside the app for virtual gifts and extras, and an optional VIP subscription unlocks extra features where available.',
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
        a: 'Libre ang pag-download at paggamit ng Sigo. Ang coins ay opsyonal, binibili sa loob ng app para sa virtual gifts at extras, at may opsyonal na VIP subscription para sa dagdag na features.',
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
      title: 'Sigo السعودية — دردشة مباشرة ومكالمات فيديو',
      description:
        'لا تبقَ وحدك الليلة: دردشة خاصة مع بالغين قريبين منك في الرياض وجدة والدمام، ترجمة داخل المحادثة، وانتقل إلى مكالمة فيديو أو صوت عندما تتفقان. مجاني، 18+.',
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
      title: 'Sigo الكويت — دردشة مباشرة ومكالمات فيديو',
      description:
        'لا تبقَ وحدك الليلة: دردشة خاصة مع بالغين قريبين منك في مدينة الكويت والسالمية وحولي، ترجمة داخل المحادثة، ومكالمة فيديو أو صوت عندما تتفقان. مجاني، 18+.',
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
        a: 'العملات اختيارية وتُشترى داخل التطبيق عبر Google Play أو App Store لاستخدامها في الهدايا الافتراضية وبعض الإضافات. لا توجد قيمة نقدية للعملات واشتراك VIP اختياري.',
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
      title: 'Sigo سوريا — دردشة مباشرة ومكالمات فيديو',
      description:
        'دردشة خاصة في سوريا: تعرّف على بالغين قريبين منك في دمشق وحلب وحمص واللاذقية، ترجم الرسائل داخل المحادثة، وابدأ مكالمة فيديو أو صوت عندما تتفقان. مجاني، 18+.',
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
  {
    key: 'ar-qatar',
    cluster: 'qatar',
    language: 'ar',
    slug: 'qatar',
    hreflang: 'ar-QA',
    name: 'قطر',
    meta: {
      title: 'Sigo قطر — دردشة مباشرة ومكالمات فيديو',
      description:
        'لا تبقَ وحدك الليلة: دردشة خاصة مع بالغين قريبين منك في الدوحة والوكرة والريان، ترجمة داخل المحادثة، ومكالمة فيديو أو صوت عندما تتفقان. مجاني، 18+.',
    },
    h1: 'تعرّف على أشخاص قريبين منك في قطر.',
    intro:
      'في الدوحة أو الوكرة أو الريان: يمنحك Sigo مساحة خاصة لاكتشاف بالغين في محيطك وبدء حديث دون موجز عام أو سباق على المتابعين. اقرأ الملف، أرسل رسالة أولى، وانتقل إلى مكالمة فقط عندما تشعران بالاستعداد.',
    sections: [
      {
        h: 'ليلة هادئة تبدأ من الدوحة',
        p: 'يعرض الاستكشاف مسافة تقريبية فقط، فلا يظهر عنوانك أو موقعك الدقيق لأي مستخدم. يمكنك تعديل صلاحية الموقع من هاتفك ومن إعدادات التطبيق في أي وقت، والبقاء على اطلاع بمن يقترب منك.',
      },
      {
        h: 'دردشة خاصة مع ترجمة',
        p: 'تبقى رسائلك وصورك داخل المحادثة وليس على لوحة عامة. وإذا كان الطرف الآخر يتحدث لغة مختلفة، يمكن ترجمة الرسائل داخل المحادثة مع إبقاء النص الأصلي ظاهرًا للتحقق من المعنى.',
      },
      {
        h: 'مكالمة بموافقتكما',
        p: 'لا تبدأ المكالمة من ملف عام، بل من داخل الحديث. يمكنك اختيار الصوت بدل الفيديو، أو تجاهل المكالمة والاكتفاء بالكتابة، أو مشاركة رابط سريع عبر دردشة المكالمة دون إنهاء الاتصال.',
      },
    ],
    faqs: [
      {
        q: 'هل Sigo متاح في قطر؟',
        a: 'صُمم Sigo لنظامي iOS وAndroid ويُوزّع عبر App Store وGoogle Play. قد تختلف الإتاحة حسب البلد والمتجر؛ استخدم أزرار التنزيل في هذه الصفحة لفتح صفحة جهازك.',
      },
      {
        q: 'هل تدعم الواجهة العربية؟',
        a: 'نعم. يدعم Sigo واجهة عربية باتجاه من اليمين إلى اليسار إلى جانب لغات أخرى، ويمكن ترجمة رسائل الدردشة داخل المحادثة.',
      },
      {
        q: 'هل يمكنني إجراء مكالمة فيديو؟',
        a: 'نعم، عندما تتفقان يمكنك بدء مكالمة فيديو أو صوت فردية من المحادثة. تشغيل الكاميرا اختياري دائمًا، ويمكنك البقاء على الصوت أو النص.',
      },
    ],
  },
  {
    key: 'ar-uae',
    cluster: 'uae',
    language: 'ar',
    slug: 'uae',
    hreflang: 'ar-AE',
    name: 'الإمارات',
    meta: {
      title: 'Sigo الإمارات — دردشة مباشرة ومكالمات فيديو',
      description:
        'دردشة خاصة في الإمارات: تعرّف على بالغين قريبين منك في دبي وأبوظبي والشارقة، ترجم الرسائل داخل المحادثة، وابدأ مكالمة فيديو أو صوت عندما تتفقان. مجاني، 18+.',
    },
    h1: 'تعرّف على أشخاص قريبين منك في الإمارات.',
    intro:
      'من دبي وأبوظبي إلى الشارقة وعجمان: يجمع Sigo التعارف القريب والمحادثة الخاصة في تطبيق واحد. لا موجز عام ولا أرقام متابعين — ملفات حقيقية، رسائل بلغتك، ومكالمات لا تبدأ إلا عندما يكون الطرفان مستعدين.',
    sections: [
      {
        h: 'مسافة تقريبية بين المدن',
        p: 'يعرض الاستكشاف قربًا تقريبيًا بدل إحداثياتك الدقيقة. لا يرى أحد عنوانك، ويمكنك التحكم بإذن الموقع من الهاتف ومن التطبيق، مع إمكانية إيقافه في أي لحظة.',
      },
      {
        h: 'محادثة خاصة وتحكم كامل',
        p: 'الصور والفيديوهات والمحادثات الجماعية تبقى داخل المحادثة. اختر من يستطيع مراسلتك، واحظر أو أبلغ عن أي حساب خلال خطوات قليلة، وستُرسل البلاغات إلى فريق الإشراف.',
      },
      {
        h: 'فيديو أو صوت عند الاتفاق',
        p: 'تبدأ المكالمة من الحديث بلمسة واحدة وليس من ملف عام. إذا كنت تفضل الكتابة، تجاهل المكالمة وتابع الحديث. وخلال الاتصال تبقى دردشة المكالمة مفتوحة لمشاركة رابط أو سؤال سريع.',
      },
    ],
    faqs: [
      {
        q: 'هل Sigo متاح في الإمارات؟',
        a: 'يتوفر Sigo لنظامي iOS وAndroid عبر App Store وGoogle Play، وقد تختلف الإتاحة حسب البلد والمتجر. استخدم أزرار التنزيل في هذه الصفحة لفتح صفحة جهازك.',
      },
      {
        q: 'هل يمكن استخدام Sigo على الويب؟',
        a: 'نعم. يمكنك فتح تطبيق الويب من موقع Sigo وتسجيل الدخول بالحساب نفسه، لتبقى المحادثات والعملات متزامنة مع تطبيق الهاتف.',
      },
      {
        q: 'هل يظهر موقعي لأشخاص آخرين؟',
        a: 'لا. يعتمد الاستكشاف القريب على مسافة تقريبية فقط، ولا يُظهر عنوانك أو موقعك الدقيق للمستخدمين الآخرين.',
      },
    ],
  },
  {
    key: 'ar-bahrain',
    cluster: 'bahrain',
    language: 'ar',
    slug: 'bahrain',
    hreflang: 'ar-BH',
    name: 'البحرين',
    meta: {
      title: 'Sigo البحرين — دردشة مباشرة ومكالمات فيديو',
      description:
        'دردشة خاصة في البحرين: تعرّف على بالغين قريبين منك في المنامة والمحرق والرفاع، ترجم الرسائل داخل المحادثة، وابدأ مكالمة فيديو أو صوت عندما تتفقان. مجاني، 18+.',
    },
    h1: 'تعرّف على أشخاص قريبين منك في البحرين.',
    intro:
      'في المنامة أو المحرق أو الرفاع: يوفّر Sigo طريقة هادئة لاكتشاف بالغين في محيطك وبدء محادثة خاصة. لا موجز عام ولا سباق شعبية — فقط ملفات ورسائل ومكالمات تسير بالوتيرة التي تختارها.',
    sections: [
      {
        h: 'قرب بلا كشف للعنوان',
        p: 'يعرض الاستكشاف مسافة تقريبية لا موقعك الدقيق. لا يظهر عنوانك لأي مستخدم، ويمكنك تعديل صلاحية الموقع أو إيقافها من إعدادات الهاتف والتطبيق متى شئت.',
      },
      {
        h: 'محادثة خاصة بلغتك',
        p: 'تبقى الرسائل والصور والفيديوهات داخل المحادثة بدل النشر على لوحة عامة. وإذا كان الطرف الآخر بلغة أخرى، يمكن ترجمة الرسائل داخل الحديث مع بقاء النص الأصلي ظاهرًا.',
      },
      {
        h: 'المكالمة قراركما',
        p: 'تبدأ المكالمة من المحادثة وليس من ملف عام. يمكنك اختيار الصوت بدل الفيديو، أو رفض المكالمة والبقاء على الكتابة، أو استخدام دردشة المكالمة لمشاركة رابط دون إنهاء الاتصال.',
      },
    ],
    faqs: [
      {
        q: 'هل Sigo متاح في البحرين؟',
        a: 'صُمم Sigo لنظامي iOS وAndroid ويُوزّع عبر App Store وGoogle Play. قد تختلف الإتاحة حسب البلد والمتجر؛ استخدم أزرار التنزيل في هذه الصفحة.',
      },
      {
        q: 'هل يمكن ترجمة المحادثات؟',
        a: 'نعم. يمكن ترجمة رسائل الدردشة داخل المحادثة مع إبقاء النص الأصلي ظاهرًا للتحقق من المعنى.',
      },
      {
        q: 'ما هي العملات داخل التطبيق؟',
        a: 'العملات اختيارية وتُشترى داخل التطبيق لاستخدامها في الهدايا الافتراضية وبعض الإضافات. لا توجد قيمة نقدية للعملات واشتراك VIP اختياري.',
      },
    ],
  },
  {
    key: 'ar-oman',
    cluster: 'oman',
    language: 'ar',
    slug: 'oman',
    hreflang: 'ar-OM',
    name: 'عُمان',
    meta: {
      title: 'Sigo عُمان — دردشة مباشرة ومكالمات فيديو',
      description:
        'دردشة خاصة في عُمان: تعرّف على بالغين قريبين منك في مسقط وصلالة وصحار، ترجم الرسائل داخل المحادثة، وابدأ مكالمة فيديو أو صوت عندما تتفقان. مجاني، 18+.',
    },
    h1: 'تعرّف على أشخاص قريبين منك في عُمان.',
    intro:
      'من مسقط إلى صلالة وصحار: يجعل Sigo التعارف القريب بسيطًا وخاصًا. تصفّح ملفات بالغين في محيطك، اقرأ ما تشتركان فيه، وابدأ حديثًا هادئًا — دون موجز عام أو ضغط على أرقام المتابعين.',
    sections: [
      {
        h: 'استكشاف هادئ في عُمان',
        p: 'يعرض الاستكشاف مسافة تقريبية بدل موقعك الدقيق. لا يظهر عنوانك لأي مستخدم، ويمكنك التحكم بإذن الموقع من هاتفك ومن التطبيق وإيقافه متى أردت.',
      },
      {
        h: 'رسائل وترجمة داخل المحادثة',
        p: 'تبقى رسائلك ووسائطك داخل المحادثة الخاصة. وإذا تحدث الطرف الآخر لغة مختلفة، يمكن ترجمة الرسائل داخل الحديث مع إبقاء الأصل ظاهرًا لتتحقق من المعنى بنفسك.',
      },
      {
        h: 'حدود واضحة في كل محادثة',
        p: 'اختر من يمكنه مراسلتك، واحظر أو أبلغ عن أي حساب خلال خطوات قليلة. المكالمة لا تبدأ إلا بموافقة الطرفين، ويمكنك الاكتفاء بالكتابة أو اختيار الصوت بدل الفيديو.',
      },
    ],
    faqs: [
      {
        q: 'هل Sigo متاح في عُمان؟',
        a: 'يتوفر Sigo لنظامي iOS وAndroid عبر App Store وGoogle Play، وقد تختلف الإتاحة حسب البلد والمتجر. استخدم أزرار التنزيل في هذه الصفحة لفتح المتجر المناسب.',
      },
      {
        q: 'هل تدعم الواجهة العربية؟',
        a: 'نعم. يدعم Sigo واجهة عربية باتجاه من اليمين إلى اليسار إلى جانب لغات أخرى، ويمكن ترجمة رسائل الدردشة داخل المحادثة.',
      },
      {
        q: 'هل يظهر موقعي الدقيق؟',
        a: 'لا. يعرض الاستكشاف مسافة تقريبية فقط، ولا يكشف عنوانك أو إحداثياتك الدقيقة للمستخدمين الآخرين.',
      },
    ],
  },
  {
    key: 'ar-egypt',
    cluster: 'egypt',
    language: 'ar',
    slug: 'egypt',
    hreflang: 'ar-EG',
    name: 'مصر',
    meta: {
      title: 'Sigo مصر — دردشة خاصة وتعارف على بالغين قريبين منك',
      description:
        'في القاهرة والإسكندرية والجيزة: تعرّف على بالغين قريبين منك عبر دردشة خاصة، ترجم الرسائل، وانتقل لمكالمة صوت أو فيديو عندما تتفقان. مجاني، 18+.',
    },
    h1: 'تعرّف على أشخاص قريبين منك في مصر.',
    intro:
      'من القاهرة والإسكندرية إلى الجيزة والمنصورة وأسوان: يمنحك Sigo طريقة هادئة لاكتشاف بالغين في محيطك وبدء محادثة خاصة، بلا موجز عام ولا سباق متابعين. اقرأ الملف، اختر كلمة البداية المناسبة، ودع الحديث يأخذ وقته.',
    sections: [
      {
        h: 'قرب دون كشف عنوانك',
        p: 'يعرض قسم الاستكشاف مسافة تقريبية فقط، لا موقعك الدقيق. لا يظهر عنوانك أو منطقتك التفصيلية للمستخدمين الآخرين، ويمكنك تعديل صلاحية الموقع أو إيقافها من هاتفك ومن إعدادات التطبيق متى شئت.',
      },
      {
        h: 'دردشة عربية وخصوصية واضحة',
        p: 'تبقى رسائلك وصورك وملفاتك الصوتية داخل المحادثة الخاصة. اختر من يستطيع مراسلتك، واحظر أو أبلغ عن أي حساب بخطوات قليلة. وإذا كان الطرف الآخر يتحدث لغة مختلفة، يمكن ترجمة الرسائل داخل الحديث مع بقاء النص الأصلي ظاهرًا.',
      },
      {
        h: 'المكالمة بموافقة الطرفين',
        p: 'تبدأ المكالمة من داخل المحادثة وليس من ملف عام. يمكنك الاكتفاء بالكتابة، أو اختيار الصوت بدل الفيديو، أو رفض المكالمة دون أن تنتهي المحادثة. وخلال الاتصال تتيح لك دردشة المكالمة مشاركة رابط أو سؤال سريع.',
      },
    ],
    faqs: [
      {
        q: 'هل Sigo متاح في مصر؟',
        a: 'صُمم Sigo لنظامي iOS وAndroid ويُوزّع عبر App Store وGoogle Play. قد تختلف الإتاحة حسب البلد والمتجر؛ استخدم أزرار التنزيل في هذه الصفحة لفتح المتجر المناسب لجهازك.',
      },
      {
        q: 'هل يمكن استخدام التطبيق بالعربية؟',
        a: 'نعم. يدعم Sigo واجهة عربية باتجاه من اليمين إلى اليسار إلى جانب لغات أخرى، ويمكن ترجمة رسائل الدردشة داخل المحادثة.',
      },
      {
        q: 'هل يظهر موقعي الدقيق للآخرين؟',
        a: 'لا. يعرض الاستكشاف مسافة تقريبية فقط، ولا يُكشف عنوانك أو موقعك الدقيق لأي مستخدم آخر.',
      },
    ],
  },
  {
    key: 'ar-morocco',
    cluster: 'morocco',
    language: 'ar',
    slug: 'morocco',
    hreflang: 'ar-MA',
    name: 'المغرب',
    meta: {
      title: 'Sigo المغرب — دردشة خاصة وتعارف على بالغين قريبين منك',
      description:
        'من الدار البيضاء والرباط إلى مراكش وطنجة: اكتشف بالغين قريبين منك في المغرب عبر دردشة خاصة، ترجمة داخل المحادثة، ومكالمات بموافقة الطرفين. 18+.',
    },
    h1: 'تعرّف على أشخاص قريبين منك في المغرب.',
    intro:
      'من الدار البيضاء والرباط إلى مراكش وطنجة وأكادير: يساعدك Sigo على اكتشاف بالغين في مدينتك وبدء محادثة خاصة بهدوء، دون موجز عام أو ضغط على أرقام المتابعين. أنت تحدد متى تبدأ، وماذا تشارك، ومتى تنتقل إلى مكالمة.',
    sections: [
      {
        h: 'استكشاف محلي بمسافة تقريبية',
        p: 'يُظهر الاستكشاف مسافة تقريبية فقط حتى تجد أشخاصًا قريبين منك دون كشف موقعك الدقيق. لا يظهر عنوانك لأي مستخدم، ويمكنك تغيير صلاحية الموقع من إعدادات الهاتف والتطبيق في أي وقت.',
      },
      {
        h: 'محادثة خاصة وتحكم كامل',
        p: 'تبقى الرسائل والصور والمقاطع داخل المحادثة الخاصة وليس على لوحة عامة. يمكنك اختيار من يستطيع مراسلتك، وحظر أي حساب أو الإبلاغ عنه خلال خطوات بسيطة، مع ترجمة الرسائل داخل الحديث عند الحاجة.',
      },
      {
        h: 'مكالمة قراركما معًا',
        p: 'تبدأ المكالمة من المحادثة وليس من ملف عام. إذا لم تكن مستعدًا، ابقَ على الكتابة أو اختر الصوت بدل الفيديو أو ارفض المكالمة، وستستمر المحادثة كما هي. خلال الاتصال يمكنك مشاركة رابط أو سؤال سريع عبر دردشة المكالمة.',
      },
    ],
    faqs: [
      {
        q: 'هل Sigo متاح في المغرب؟',
        a: 'يتوفر Sigo لنظامي iOS وAndroid عبر App Store وGoogle Play، وقد تختلف الإتاحة حسب البلد والمتجر. استخدم أزرار التنزيل في هذه الصفحة لفتح صفحة جهازك.',
      },
      {
        q: 'هل تدعم الواجهة العربية؟',
        a: 'نعم. يوفر Sigo واجهة عربية باتجاه من اليمين إلى اليسار إلى جانب لغات أخرى، ويمكن ترجمة رسائل الدردشة داخل المحادثة.',
      },
      {
        q: 'هل Sigo مجاني؟',
        a: 'تنزيل التطبيق وتصفح الملفات وإرسال الرسائل مجاني. العملات اختيارية وتُشترى داخل التطبيق لاستخدامها في الهدايا الافتراضية وبعض الإضافات، ولا توجد قيمة نقدية لها.',
      },
    ],
  },
  {
    key: 'pt-brasil',
    cluster: 'brasil',
    language: 'pt',
    slug: 'brasil',
    hreflang: 'pt-BR',
    name: 'Brasil',
    meta: {
      title: 'Sigo no Brasil — Converse e conheça adultos perto de você',
      description:
        'Sigo no Brasil: descubra adultos perto de você em São Paulo, Rio e outras cidades, converse em privado, traduza mensagens e faça chamadas só quando os dois quiserem. 18+.',
    },
    h1: 'Conheça pessoas perto de você no Brasil.',
    intro:
      'De São Paulo ao Rio de Janeiro, de Belo Horizonte a Salvador, Recife ou Curitiba: o Sigo ajuda você a descobrir adultos 18+ na sua região e iniciar uma conversa privada, sem feed público e sem disputa por seguidores. Você decide quando dizer oi, o que compartilhar e quando passar para uma chamada.',
    sections: [
      {
        h: 'Perto de verdade, sem expor seu endereço',
        p: 'A aba Descobrir mostra apenas uma distância aproximada, para você encontrar gente da sua região sem revelar sua localização exata. Seu endereço nunca aparece para outras pessoas, e as permissões de localização podem ser ajustadas no celular e nas configurações do app.',
      },
      {
        h: 'Conversa privada com tradução integrada',
        p: 'Mensagens, fotos, vídeos e conversas em grupo ficam dentro do chat, não em um mural público. Você escolhe quem pode enviar mensagem, bloqueia ou denuncia em poucos toques e pode traduzir mensagens na conversa quando o outro fala outra língua, mantendo o texto original visível.',
      },
      {
        h: 'Chamada de vídeo só com consentimento',
        p: 'A chamada começa de dentro da conversa, nunca de um perfil público. Se preferir, continue só no texto, escolha chamada de voz ou recuse sem encerrar o chat. Durante a chamada, o chat interno permite compartilhar um link ou combinar algo rapidinho.',
      },
    ],
    faqs: [
      {
        q: 'O Sigo está disponível no Brasil?',
        a: 'O Sigo é feito para iOS e Android e distribuído pela App Store e Google Play. A disponibilidade pode variar por país e loja; use os botões de download desta página para abrir a ficha do seu aparelho.',
      },
      {
        q: 'O aplicativo funciona em português?',
        a: 'Sim. O Sigo tem interface em português, inglês, espanhol e outros idiomas, e as mensagens do chat podem ser traduzidas dentro da conversa.',
      },
      {
        q: 'Minha localização exata aparece?',
        a: 'Não. O Descobrir usa apenas uma distância aproximada; seu endereço e sua localização exata nunca são exibidos para outras pessoas.',
      },
    ],
  },
  {
    key: 'hi-india',
    cluster: 'india',
    language: 'hi',
    slug: 'india',
    hreflang: 'hi-IN',
    name: 'भारत',
    meta: {
      title: 'Sigo भारत — पास के वयस्कों से निजी चैट और वीडियो कॉल',
      description:
        'Sigo भारत में: मुंबई, दिल्ली, बेंगलुरु और अन्य शहरों में पास के वयस्कों को खोजें, प्राइवेट चैट करें, संदेशों का अनुवाद करें और दोनों की सहमति से ही कॉल करें। 18+.',
    },
    h1: 'भारत में अपने आस-पास के लोगों से मिलिए।',
    intro:
      'मुंबई, दिल्ली, बेंगलुरु, हैदराबाद, चेन्नई या कोलकाता — Sigo आपको आस-पास के वयस्कों को खोजने और निजी बातचीत शुरू करने का शांत तरीका देता है। कोई पब्लिक फ़ीड नहीं, फ़ॉलोअर की रेस नहीं और कैमरा ऑन करने का दबाव नहीं; सिर्फ़ प्रोफ़ाइल, संदेश और आपकी अपनी रफ़्तार।',
    sections: [
      {
        h: 'पास होना, पता उजागर हुए बिना',
        p: 'डिस्कवर केवल एक अनुमानित दूरी दिखाता है, ताकि आप अपने आस-पास के लोगों को ढूँढ सकें और आपका सटीक स्थान छिपा रहे। आपका पता कभी नहीं दिखता, और लोकेशन की अनुमति आप फ़ोन तथा ऐप की सेटिंग से कभी भी बदल सकते हैं।',
      },
      {
        h: 'निजी चैट और साफ़ नियंत्रण',
        p: 'संदेश, फ़ोटो, वीडियो और ग्रुप चैट बातचीत के अंदर ही रहते हैं, किसी पब्लिक दीवार पर नहीं। कौन आपको मैसेज कर सकता है यह आप तय करते हैं, कुछ ही टैप में ब्लॉक या रिपोर्ट कर सकते हैं, और दूसरी भाषा बोलने वाले से बात करते समय मैसेज का अनुवाद भी कर सकते हैं।',
      },
      {
        h: 'वीडियो कॉल दोनों की सहमति से',
        p: 'कॉल हमेशा बातचीत के अंदर से शुरू होती है, किसी पब्लिक प्रोफ़ाइल से नहीं। तैयार नहीं हैं? टेक्स्ट पर ही रहिए, वॉइस कॉल चुनिए या कॉल ठुकरा दीजिए — बातचीत वैसे ही चलती रहेगी। कॉल के दौरान इन-कॉल चैट से आप लिंक या छोटी बात साझा कर सकते हैं।',
      },
    ],
    faqs: [
      {
        q: 'क्या Sigo भारत में उपलब्ध है?',
        a: 'Sigo iOS और Android के लिए बनाया गया है और App Store तथा Google Play पर उपलब्ध है। देश और स्टोर के हिसाब से उपलब्धता बदल सकती है; अपने डिवाइस की लिस्टिंग खोलने के लिए इस पेज के डाउनलोड बटन इस्तेमाल करें।',
      },
      {
        q: 'क्या ऐप हिंदी में काम करता है?',
        a: 'हाँ। Sigo का इंटरफ़ेस हिंदी, अंग्रेज़ी और अन्य भाषाओं का समर्थन करता है, और चैट संदेशों का अनुवाद बातचीत के अंदर किया जा सकता है।',
      },
      {
        q: 'क्या मेरी सटीक लोकेशन दिखती है?',
        a: 'नहीं। डिस्कवर सिर्फ़ अनुमानित दूरी दिखाता है; आपका पता या सटीक स्थान कभी दूसरे उपयोगकर्ताओं को नहीं दिखाया जाता।',
      },
    ],
  },
  ...WORLD_COUNTRIES,
  ...EXPANDED_COUNTRIES,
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
