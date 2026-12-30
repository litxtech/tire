// Women-focused safety + earning landing pages generated for every country
// and city on the site, in the language of that place page, plus English and
// French variants for the priority Arabic-speaking markets (Morocco, Egypt,
// Syria, Lebanon). Every page carries real earning terms from
// finance_settings: 60% creator share, 40% commission, 20–70 coin per-minute
// range, $20 minimum withdrawal, 72h hold, weekly batch on Monday, KYC and a
// supported payout method. Nothing here promises income or instant payouts.

import { COUNTRIES } from './countries.mjs';
import { CITIES } from './cities.mjs';
import { getLanguage } from './languages/index.mjs';
import { HELP_LANDINGS } from './landings-help.mjs';
import { WOMEN_EARN_LANDINGS } from './landings-women-earn.mjs';
import { VE_EARN_CALCULATOR } from './landings-women-ve-earn.mjs';

const UPDATED = '2026-12-20';

const COPY = {
  // ------------------------------------------------------------------ English
  en: {
    suffix: 'women-earn',
    defaultNote: 'A simple hello about local life often starts a friendly conversation.',
    titleCountry: 'Women in {place}: private chat & call earnings | Sigo',
    titleCity: 'Women in {place}: private chat & call earnings | Sigo',
    shortTitleCountry: 'Women in {place} — Sigo',
    shortTitleCity: 'Women in {place} — Sigo',
    descCountry: 'Women in {place}: chat privately with nearby adults with an optional feed, and earn from paid calls you accept. 60% share, $20 minimum withdrawal with KYC. 18+.',
    shortDescCountry: 'Women in {place}: private 18+ chat with an optional feed and paid-call earnings on your terms. Approximate location and instant blocking.',
    descCity: 'Women in {city}, {country}: chat privately with adults nearby and earn from paid calls you choose. 60% share, $20 payout minimum with KYC. 18+.',
    shortDescCity: 'Women in {city}: private 18+ chat with nearby adults and paid-call earnings. An optional feed, approximate distance, instant block and report.',
    h1Country: 'Chat safely and earn on your terms in {country}.',
    h1City: 'Private chat and call earnings for women in {city}.',
    introCountry: 'Sigo is an 18+ app built for private conversation, not public performance. In {country}, including {cities}, women can meet nearby adults with an optional feed, keep their exact location private and decide whether to accept paid calls that can earn real money. You set your boundaries, pace and price; nothing here is a promise of income.',
    introCity: 'In {city}, around {areas}, Sigo gives women a private space to meet nearby adults with an optional feed and no follower race. {note} You control your visibility and location, and you can earn from paid calls you choose to accept once you complete the required verification.',
    sections: [
      {
        h: 'A private space, not a public stage',
        p: 'Sigo has no public follower count. In {place}, your profile appears in discovery only as you allow, and nearby distances stay approximate — never your address or exact coordinates. If a conversation feels wrong, stop replying, block or report; the other person is not told you blocked them.',
      },
      {
        h: 'How earning works in {place}',
        p: 'You earn only when another adult spends coins on a paid call you accept. You set your per-minute price within the 20–70 coin range; Sigo keeps 40% and the remaining 60% is recorded for you in US dollars in a separate earnings wallet. Downloading and joining are free. Gifts, messages and time online do not earn money.',
      },
      {
        h: 'Withdrawal terms you should know',
        p: 'The minimum withdrawal is $20. You must complete identity verification (KYC) and add a payout method supported in {country}; methods and country availability vary. Earnings are held for 72 hours before they can be requested, payouts are processed in a weekly batch on Monday, and requests are marked paid only after the transfer is actually made. No income is guaranteed.',
      },
      {
        h: 'Start with clear boundaries',
        p: 'Add a photo and a short bio you are comfortable sharing, choose when you are available and set a price you can sustain in {place}. Only accept calls you want, and end any call whenever you need. Sigo is for adults 18 and over; location is optional and approximate, and Sigo is not an emergency service.',
      },
    ],
    faqs: [
      {
        q: 'Is Sigo free to use in {place}?',
        a: 'Yes. Downloading Sigo and sending private messages is free. Coins are optional and bought only inside the app through the App Store or Google Play; an optional VIP subscription is also available.',
      },
      {
        q: 'How do women earn money on Sigo?',
        a: 'You earn when another adult spends coins on a paid call you accept and you complete the required verification. There is no sign-up fee and no payment for invites or time spent online.',
      },
      {
        q: 'Is income guaranteed in {place}?',
        a: 'No. There is no guaranteed income or promised minimum. What you earn depends on real demand for calls, your availability and your per-minute price; many accounts earn little or nothing.',
      },
      {
        q: 'How can I withdraw my earnings?',
        a: 'You can request a withdrawal once you reach $20, verify your identity (KYC) and choose bank transfer or crypto (USDT or USDC) as your payout method (availability may vary by country). Funds are held for 72 hours, reviewed and paid in a weekly batch on Monday when the payout is made.',
      },
      {
        q: 'Is Sigo safe and only for adults?',
        a: 'Sigo is strictly 18+. Location is optional and distances are approximate, calls start only when both adults agree, and you can block or report anyone from a profile or chat. Tax rules on earnings are your responsibility.',
      },
    ],
    labels: {
      parentCountry: 'Women in {country}',
      baseCountry: 'Sigo in {country}',
      baseCity: 'Sigo in {city}',
      earn: 'Earning on Sigo',
      safety: 'Safety Center',
      privacy: 'Privacy Policy',
      childSafety: 'Child Safety',
      deleteAccount: 'Delete my account',
      openWeb: 'Open Sigo on the web',
      existingHub: 'Safety guide for women',
    },
    linksTitleCountry: 'Cities in {country}, earning and safety',
    linksTitleCity: 'More in {country} and safety guides',
  },

  // ------------------------------------------------------------------- Spanish
  es: {
    suffix: 'mujeres-ganancias',
    defaultNote: 'Un saludo sencillo sobre la vida local suele bastar para empezar.',
    titleCountry: 'Mujeres en {place}: chat privado y ganancias | Sigo',
    titleCity: 'Mujeres en {place}: chat privado y ganancias | Sigo',
    shortTitleCountry: 'Mujeres en {place} — Sigo',
    shortTitleCity: 'Mujeres en {place} — Sigo',
    descCountry:
      'Mujeres en {place}: chatea en privado con feed opcional y gana en llamadas pagadas que aceptes. 60% para ti y pagos por transferencia o cripto (USDT o USDC). Sigo 18+.',
    shortDescCountry:
      'Mujeres en {place}: chat privado 18+ con feed opcional y ganancias por llamadas que tú decides aceptar. Pagos por transferencia o cripto (USDT o USDC).',
    descCity:
      'Mujeres en {city}, {country}: chat privado, feed opcional, y gana en llamadas que aceptes. 60% para ti y pagos por transferencia o cripto (USDT o USDC). 18+.',
    shortDescCity:
      'Mujeres en {city}: chat privado 18+ con adultos cercanos y ganancias por llamadas. Feed opcional y pagos por transferencia o cripto (USDT o USDC).',
    h1Country: 'Conversa, gana dinero y decide a tu ritmo en {country}.',
    h1City: 'Gana dinero desde casa con llamadas pagadas en {city}.',
    introCountry:
      'Sigo es una app para adultos 18+ pensada para conversar en privado, no para actuar ante una audiencia. En {country}, incluidas ciudades como {cities}, las mujeres pueden conocer adultos cercanos con feed opcional, mantener su ubicación exacta en privado y decidir si aceptan llamadas pagadas con las que pueden ganar dinero real. Ganas el 60 % de cada llamada que aceptas y los pagos se realizan por transferencia bancaria o cripto (USDT o USDC), tras KYC y retiro desde 20 USD. Tú marcas los límites, el ritmo y tu precio; ninguna página promete ingresos.',
    introCity:
      'En {city}, especialmente por {areas}, Sigo ofrece a las mujeres un espacio privado para conocer adultos cercanos con el feed opcional y sin carrera de seguidores. {note} Activa las llamadas pagadas cuando quieras ganar dinero desde casa: tú fijas tu precio, ganas el 60 % y cobras por transferencia bancaria o cripto (USDT o USDC) con KYC. Los ingresos no están garantizados.',
    sections: [
      {
        h: 'Un espacio privado, no una vitrina pública',
        p: 'Sigo el feed es opcional y no hay contador de seguidores. En {place} tu perfil aparece en el descubrimiento solo como tú permitas, y las distancias cercanas son aproximadas: nunca tu dirección ni tu ubicación exacta. Si una conversación te incomoda, deja de responder, bloquea o reporta; la otra persona no recibe aviso de que la bloqueaste.',
      },
      {
        h: 'Cómo se gana en {place}',
        p: 'Ganas solo cuando otro adulto gasta coins en una llamada pagada que aceptas. Tú fijas tu precio por minuto dentro del rango de 20 a 70 coins; Sigo retiene un 40% y el 60% restante se registra a tu favor en dólares estadounidenses en una cartera de ganancias separada. Descargar y participar es gratis. Los regalos, mensajes y el tiempo conectada no generan ingresos.',
      },
      {
        h: 'Condiciones de retiro que debes conocer',
        p: 'El retiro mínimo es de 20 USD. Debes completar la verificación de identidad (KYC) y elegir transferencia bancaria o cripto (USDT o USDC) como método de cobro; la disponibilidad puede variar según el país. Las ganancias quedan retenidas 72 horas antes de poder solicitarse, los pagos se procesan en un lote semanal del lunes y la solicitud se marca como pagada solo cuando el pago se realiza de verdad. No hay ingresos garantizados.',
      },
      {
        h: 'Empieza con límites claros',
        p: 'Añade una foto y una biografía breve con las que te sientas cómoda, elige cuándo estás disponible y fija un precio que puedas sostener en {place}. Acepta solo las llamadas que quieras y termina cualquier llamada cuando lo necesites. Sigo es solo para mayores de 18 años; la ubicación es opcional y aproximada, y Sigo no es un servicio de emergencias.',
      },
    ],
    faqs: [
      {
        q: '¿Sigo es gratis en {place}?',
        a: 'Sí. Descargar Sigo y enviar mensajes privados es gratis. Los coins son opcionales y se compran solo dentro de la app en App Store o Google Play; también existe una suscripción VIP opcional.',
      },
      {
        q: '¿Cómo ganan dinero las mujeres en Sigo?',
        a: 'Ganas cuando otro adulto gasta coins en una llamada pagada que aceptas y completas la verificación requerida. No hay cuota de inscripción ni pagos por invitar o por estar conectada.',
      },
      {
        q: '¿Hay ingresos garantizados en {place}?',
        a: 'No. No hay ingresos garantizados ni mínimo prometido. Lo que ganas depende de la demanda real de llamadas, tu disponibilidad y tu precio por minuto; muchas cuentas ganan poco o nada.',
      },
      {
        q: '¿Cómo puedo retirar mis ganancias?',
        a: 'Puedes solicitar un retiro al llegar a 20 USD, verificar tu identidad (KYC) y elegir transferencia bancaria o cripto (USDT o USDC) como método de cobro. Los fondos se retienen 72 horas, se revisan y se pagan en el lote semanal del lunes; la solicitud se marca pagada solo cuando el pago se realiza de verdad.',
      },
      {
        q: '¿Es seguro y solo para adultos?',
        a: 'Sigo es estrictamente para mayores de 18 años. La ubicación es opcional y las distancias aproximadas, las llamadas empiezan solo si ambos adultos quieren y puedes bloquear o reportar a cualquier persona. Las obligaciones fiscales sobre tus ingresos son responsabilidad tuya.',
      },
    ],
    labels: {
      parentCountry: 'Mujeres en {country}',
      baseCountry: 'Sigo en {country}',
      baseCity: 'Sigo en {city}',
      earn: 'Ganar en Sigo',
      safety: 'Centro de seguridad',
      privacy: 'Política de privacidad',
      childSafety: 'Seguridad infantil',
      deleteAccount: 'Eliminar mi cuenta',
      openWeb: 'Abrir Sigo en la web',
      existingHub: 'Guía de seguridad para mujeres',
    },
    linksTitleCountry: 'Ciudades de {country}, ganancias y seguridad',
    linksTitleCity: 'Más en {country} y guías de seguridad',
  },

  // ------------------------------------------------------------------- Turkish
  tr: {
    suffix: 'kadinlar-kazanc',
    defaultNote: 'Şehirde tanışmak için sade ve doğrudan bir ilk mesaj çoğu zaman yeterli.',
    titleCountry: '{place} kadınları: özel sohbet ve kazanç | Sigo',
    titleCity: '{place} kadınları: özel sohbet ve kazanç | Sigo',
    shortTitleCountry: '{place} kadınları — Sigo',
    shortTitleCity: '{place} kadınları — Sigo',
    descCountry: '{place} kadınları için Sigo: istediğinde paylaşarak özel sohbet ve kabul ettiğin ücretli aramalardan kazanç imkânı. Gelirin %60\'ı senin, 20 USD alt sınır, KYC. 18+.',
    shortDescCountry: '{place} kadınları: 18+ özel sohbet, paylaşım isteğe bağlı, konum yaklaşık; ücretli aramalardan kazanç senin seçimin. İstediğin an engelle.',
    descCity: '{city}, {country} kadınları için Sigo: yakındaki yetişkinlerle özel sohbet ve seçtiğin ücretli aramalardan kazanç. %60 senin, 20 USD alt sınır, KYC. 18+.',
    shortDescCity: '{city} kadınları: 18+ özel sohbet, paylaşım isteğe bağlı, yaklaşık mesafe ve anında engelleme; ücretli aramalardan kazanç imkânı.',
    h1Country: '{country} içinde güvenle sohbet et, kendi ritminde kazan.',
    h1City: '{city} kadınları için özel sohbet ve aramalardan kazanç.',
    introCountry: 'Sigo, 18 yaş üstü yetişkinler için herkese açık bir sahne değil, özel sohbet uygulamasıdır. {country} genelinde, {cities} gibi şehirlerde kadınlar istediğinde paylaşarak yakındaki yetişkinlerle tanışabilir, tam konumunu gizli tutabilir ve gerçek para kazanabilecekleri ücretli aramaları kabul edip etmeyeceğine kendisi karar verebilir. Sınırlarını, temponu ve fiyatını sen belirlersin; buradaki hiçbir ifade gelir garantisi değildir.',
    introCity: '{city} içinde, özellikle {areas} çevresinde Sigo kadınlara isteğe bağlı paylaşım ve takipçi yarışı olmadan yakındaki yetişkinlerle tanışabileceği özel bir alan sunar. {note} Görünürlüğünü ve konumunu sen kontrol edersin; gerekli doğrulamayı tamamladıktan sonra kabul ettiğin ücretli aramalardan kazanç sağlayabilirsin.',
    sections: [
      {
        h: 'Herkese açık sahne değil, özel alan',
        p: "Sigo'da herkese açık bir akış ve takipçi sayısı yoktur. {place} için profilinin keşifte görünmesi senin iznine bağlıdır; yakınlık mesafeleri her zaman yaklaşıktır, adresin veya kesin koordinatların asla gösterilmez. Bir sohbet sana iyi gelmiyorsa yanıt vermeyi bırakabilir, engelleyebilir veya bildirebilirsin; karşı tarafa engellediğin söylenmez.",
      },
      {
        h: '{place} için kazanç nasıl işler',
        p: "Yalnızca başka bir yetişkin kabul ettiğin ücretli bir aramada coin harcadığında kazanırsın. Dakikalık fiyatını 20–70 coin aralığında sen belirlersin; Sigo %40 komisyon alır, kalan %60 ABD doları olarak ayrı bir kazanç cüzdanına kaydedilir. İndirmek ve katılmak ücretsizdir. Hediyeler, mesajlar ve çevrimiçi geçirilen süre para kazandırmaz.",
      },
      {
        h: 'Bilmen gereken para çekme koşulları',
        p: "Minimum çekim 20 USD'dir. Kimlik doğrulamasını (KYC) tamamlaman ve {country} için desteklenen bir ödeme yöntemi eklemen gerekir; yöntemler ve ülke kapsamı değişebilir. Kazançlar talep edilmeden önce 72 saat bekletilir, ödemeler her pazartesi haftalık toplu olarak işlenir ve talep ancak transfer gerçekten yapıldıktan sonra ödendi olarak işaretlenir. Gelir garantisi yoktur.",
      },
      {
        h: 'Net sınırlarla başla',
        p: 'Paylaşmaktan rahat olduğun bir fotoğraf ve kısa biyografi ekle, müsait olduğun zamanları seç ve {place} için sürdürebileceğin bir fiyat belirle. Yalnızca istediğin aramaları kabul et ve gerektiğinde her aramayı bitir. Sigo 18 yaş ve üstü yetişkinler içindir; konum isteğe bağlıdır ve yaklaşıktır, Sigo acil durum hizmeti değildir.',
      },
    ],
    faqs: [
      {
        q: '{place} için Sigo ücretsiz mi?',
        a: "Evet. Sigo'yu indirmek ve özel mesaj göndermek ücretsizdir. Coinlar isteğe bağlıdır ve yalnızca uygulama içinden App Store veya Google Play üzerinden satın alınır; isteğe bağlı VIP abonelik de vardır.",
      },
      {
        q: "Kadınlar Sigo'da nasıl para kazanır?",
        a: 'Başka bir yetişkin kabul ettiğin ücretli bir aramada coin harcadığında ve gerekli doğrulamayı tamamladığında kazanırsın. Katılım ücreti ya da davet veya çevrimiçi kalma başına ödeme yoktur.',
      },
      {
        q: '{place} için gelir garantili mi?',
        a: 'Hayır. Garantili gelir ya da vaat edilen bir alt sınır yoktur. Kazancın gerçek arama talebine, müsaitliğine ve dakikalık fiyatına bağlıdır; birçok hesap az ya da hiç kazanmaz.',
      },
      {
        q: 'Kazancımı nasıl çekerim?',
        a: "20 USD'ye ulaşınca, kimlik doğrulamasını (KYC) tamamlayıp desteklenen bir ödeme yöntemi eklediğinde çekim talep edebilirsin. Tutarlar 72 saat bekletilir, incelenir ve transfer yapıldığında pazartesi günkü haftalık toplu ödemeyle ödenir.",
      },
      {
        q: 'Sigo güvenli mi ve sadece yetişkinler için mi?',
        a: 'Sigo kesinlikle 18 yaş ve üstü içindir. Konum isteğe bağlı, mesafeler yaklaşıktır; aramalar yalnızca iki yetişkin de isterse başlar ve profil ya da sohbetten herkesi engelleyebilir veya bildirebilirsin. Kazançlarınla ilgili vergi yükümlülükleri sana aittir.',
      },
    ],
    labels: {
      parentCountry: '{country} kadınları',
      baseCountry: '{country} için Sigo',
      baseCity: '{city} için Sigo',
      earn: "Sigo'da kazanç",
      safety: 'Güvenlik Merkezi',
      privacy: 'Gizlilik Politikası',
      childSafety: 'Çocuk Güvenliği',
      deleteAccount: 'Hesabımı sil',
      openWeb: "Sigo'yu webde aç",
      existingHub: 'Kadınlar için güvenlik rehberi',
    },
    linksTitleCountry: '{country} şehirleri, kazanç ve güvenlik',
    linksTitleCity: '{country} ve güvenlik rehberleri',
  },

  // -------------------------------------------------------------------- Arabic
  ar: {
    suffix: 'nisa-kasb',
    defaultNote: 'رسالة ترحيب بسيطة عن الحياة اليومية غالبًا ما تفتح باب الحديث.',
    titleCountry: 'نساء {place}: محادثة خاصة وأرباح من المكالمات | Sigo',
    titleCity: 'نساء {place}: محادثة خاصة وأرباح من المكالمات | Sigo',
    shortTitleCountry: 'نساء {place} — Sigo',
    shortTitleCity: 'نساء {place} — Sigo',
    descCountry: 'نساء {place} على Sigo: محادثة خاصة بلا جدول عام، وربح من المكالمات المدفوعة التي تقبلينها. 60% لك، حد سحب 20 دولارًا مع KYC. للبالغين 18+.',
    shortDescCountry: 'نساء {place}: محادثة خاصة 18+ بلا جدول عام، مسافة تقريبية وحظر فوري، وفرصة للربح من المكالمات التي تختارينها.',
    descCity: 'نساء {city}، {country}: تعرّفي على بالغين قريبين بخصوصية واربحِي من المكالمات المدفوعة التي تقبلينها. 60% لك، سحب من 20 دولارًا مع KYC. 18+.',
    shortDescCity: 'نساء {city}: محادثة خاصة 18+ مع بالغين قريبين وربح من المكالمات المدفوعة. بلا جدول عام، مسافة تقريبية وحظر فوري.',
    h1Country: 'تحدّثي بأمان واربحِي وفق شروطك في {country}.',
    h1City: 'محادثة خاصة وأرباح من المكالمات لنساء {city}.',
    introCountry: 'Sigo تطبيق للبالغين من عمر 18 عامًا فأكثر، صُمم للمحادثات الخاصة لا للعرض أمام جمهور. في {country}، بما في ذلك مدن مثل {cities}، تستطيع النساء التعرف على بالغين قريبين بلا جدول عام، والحفاظ على موقعهن الدقيق خاصًا، وتحديد ما إذا كنت تقبلين مكالمات مدفوعة يمكن أن تدرّ مالًا حقيقيًا. أنتِ من يضع الحدود والإيقاع والسعر؛ ولا شيء هنا يضمن دخلًا.',
    introCity: 'في {city}، وتحديدًا حول {areas}، تمنح Sigo النساء مساحة خاصة للتعرف على بالغين قريبين بلا جدول عام ولا سباق متابعين. {note} أنتِ تتحكمين في ظهورك وموقعك، ويمكنك الربح من المكالمات المدفوعة التي تقبلينها بعد إكمال التحقق المطلوب.',
    sections: [
      {
        h: 'مساحة خاصة لا منصة عرض عامة',
        p: 'لا يوجد في Sigo جدول عام ولا عدّاد متابعين. في {place} يظهر ملفك في الاكتشاف وفق ما تسمحين به فقط، وتبقى المسافات القريبة تقريبية — لا عنوانك ولا إحداثياتك الدقيقة. إذا أزعجتك محادثة فتوقفي عن الرد أو احظري أو أبلغي؛ لا يُخبَر الطرف الآخر بأنك حظرته.',
      },
      {
        h: 'كيف يعمل الربح في {place}',
        p: 'تربحين فقط عندما ينفق بالغ آخر عملات على مكالمة مدفوعة تقبلينها. تحددين سعر الدقيقة ضمن نطاق 20 إلى 70 عملة؛ تحتفظ Sigo بـ40% ويُسجَّل الـ60% المتبقي لك بالدولار الأمريكي في محفظة أرباح منفصلة. التحميل والانضمام مجانيان. الهدايا والرسائل والوقت المتصل لا تدرّ مالًا.',
      },
      {
        h: 'شروط السحب التي يجب أن تعرفيها',
        p: 'الحد الأدنى للسحب 20 دولارًا. يجب إكمال التحقق من الهوية (KYC) وإضافة وسيلة دفع مدعومة في {country}؛ تختلف الوسائل وتوفرها حسب البلد. تُحتجز الأرباح 72 ساعة قبل طلب السحب، وتُعالَج المدفوعات دفعة أسبوعية في اليوم الخامس، ولا يُعتبر الطلب مدفوعًا إلا بعد تنفيذ التحويل فعلًا. لا يوجد دخل مضمون.',
      },
      {
        h: 'ابدئي بحدود واضحة',
        p: 'أضيفي صورة ونبذة قصيرة ترتاحين لمشاركتهما، واختاري أوقات توفرك، وضعي سعرًا تستطيعين الالتزام به في {place}. اقبلي فقط المكالمات التي تريدينها وأنهي أي مكالمة عند الحاجة. Sigo للبالغين من 18 عامًا فأكثر؛ الموقع اختياري وتقريبي، وSigo ليس خدمة طوارئ.',
      },
    ],
    faqs: [
      {
        q: 'هل Sigo مجاني في {place}؟',
        a: 'نعم. تحميل Sigo وإرسال الرسائل الخاصة مجانيان. العملات اختيارية وتُشترى فقط داخل التطبيق عبر App Store أو Google Play؛ ويتوفر أيضًا اشتراك VIP اختياري.',
      },
      {
        q: 'كيف تربح النساء المال على Sigo؟',
        a: 'تربحين عندما ينفق بالغ آخر عملات على مكالمة مدفوعة تقبلينها وتكملين التحقق المطلوب. لا توجد رسوم تسجيل ولا أجر على الدعوات أو الوقت المتصل.',
      },
      {
        q: 'هل الدخل مضمون في {place}؟',
        a: 'لا. لا يوجد دخل مضمون ولا حد أدنى موعود. يعتمد ما تكسبينه على الطلب الحقيقي للمكالمات وتوفرك وسعرك بالدقيقة؛ وكثير من الحسابات تكسب قليلًا أو لا شيء.',
      },
      {
        q: 'كيف أسحب أرباحي؟',
        a: 'يمكنك طلب السحب عند بلوغ 20 دولارًا بعد التحقق من الهوية (KYC) وإضافة وسيلة دفع مدعومة. تُحتجز الأموال 72 ساعة وتُراجع وتُدفع ضمن الدفعة الشهرية في اليوم الخامس عند تنفيذ التحويل.',
      },
      {
        q: 'هل Sigo آمن وللبالغين فقط؟',
        a: 'Sigo مخصص حصرًا لمن هم في سن 18 عامًا فأكثر. الموقع اختياري والمسافات تقريبية، والمكالمات تبدأ فقط بموافقة الطرفين، ويمكنك حظر أو الإبلاغ عن أي شخص. الالتزامات الضريبية على أرباحك مسؤوليتك.',
      },
    ],
    labels: {
      parentCountry: 'نساء {country}',
      baseCountry: 'Sigo في {country}',
      baseCity: 'Sigo في {city}',
      earn: 'الربح على Sigo',
      safety: 'مركز الأمان',
      privacy: 'سياسة الخصوصية',
      childSafety: 'سلامة الأطفال',
      deleteAccount: 'حذف حسابي',
      openWeb: 'فتح Sigo على الويب',
      existingHub: 'دليل السلامة للنساء',
    },
    linksTitleCountry: 'مدن {country}، الربح والسلامة',
    linksTitleCity: 'المزيد في {country} وأدلة السلامة',
  },

  // ------------------------------------------------------------------ Filipino
  fil: {
    suffix: 'kababaihan-kumita',
    defaultNote: 'Ang simpleng kumusta tungkol sa buhay sa lungsod ay madalas sapat na.',
    titleCountry: 'Kababaihan sa {place}: pribadong chat at kita sa tawag | Sigo',
    titleCity: 'Kababaihan sa {place}: pribadong chat at kita sa tawag | Sigo',
    shortTitleCountry: 'Kababaihan sa {place} — Sigo',
    shortTitleCity: 'Kababaihan sa {place} — Sigo',
    descCountry: 'Kababaihan sa {place}: pribadong chat na opsyonal ang feed at kumita sa mga bayad na tawag na tatanggapin mo. 60% sa iyo, $20 minimum withdrawal at KYC. 18+.',
    shortDescCountry: 'Kababaihan sa {place}: pribadong 18+ chat na opsyonal ang feed at kita sa mga tawag na ikaw ang pipili. Approximate distance at instant block.',
    descCity: 'Kababaihan sa {city}, {country}: pribadong makipag-chat sa mga adult malapit at kumita sa mga tawag na pipiliin mo. 60% sa iyo, $20 minimum at KYC. 18+.',
    shortDescCity: 'Kababaihan sa {city}: pribadong 18+ chat sa mga adult malapit at kita sa bayad na tawag. Opsyonal ang feed, approximate distance at instant block.',
    h1Country: 'Makipag-chat nang ligtas at kumita ayon sa sarili mong paraan sa {country}.',
    h1City: 'Pribadong chat at kita sa tawag para sa kababaihan sa {city}.',
    introCountry: 'Ang Sigo ay app para sa 18+ na ginawa para sa pribadong usapan, hindi para sa pagpapasikat sa publiko. Sa {country}, kasama ang mga lungsod tulad ng {cities}, puwedeng makipagkita sa mga adult na malapit ang kababaihan nang opsyonal ang feed, itago ang eksaktong lokasyon at piliin kung tatanggapin ang bayad na tawag na puwedeng kumita ng totoong pera. Ikaw ang nagtatakda ng hangganan, bilis at presyo; walang garantiya ng kita dito.',
    introCity: 'Sa {city}, lalo na sa {areas}, binibigyan ng Sigo ang kababaihan ng pribadong espasyo para makipagkita sa mga adult na malapit nang opsyonal ang feed, walang paglilihis sa followers. {note} Ikaw ang may kontrol sa visibility at lokasyon mo, at puwede kang kumita sa mga bayad na tawag na pipiliin mong tanggapin kapag natapos mo ang kinakailangang verification.',
    sections: [
      {
        h: 'Pribadong espasyo, hindi pampublikong tanghalan',
        p: 'Opsyonal ang feed at walang follower count ang Sigo. Sa {place}, lumalabas lang ang profile mo sa discovery ayon sa pinapayagan mo, at approximate lang ang mga distansya — hindi kailanman ang address o eksaktong coordinates mo. Kung hindi maganda ang pakiramdam sa isang usapan, tumigil sa pagsagot, i-block o i-report; hindi ipinapaalam sa ibang tao na na-block mo siya.',
      },
      {
        h: 'Paano kumikita sa {place}',
        p: 'Kumikita ka lang kapag may ibang adult na gumastos ng coins sa bayad na tawag na tinanggap mo. Ikaw ang pumipili ng presyo kada minuto sa loob ng 20–70 coins; kumukuha ang Sigo ng 40% at ang natitirang 60% ay naitala para sa iyo sa US dollars sa hiwalay na earnings wallet. Libre ang pag-download at pagsali. Hindi kumikita ang regalo, mensahe o oras na online.',
      },
      {
        h: 'Mga tuntunin sa withdrawal na dapat mong malaman',
        p: 'Ang minimum withdrawal ay $20. Kailangang tapusin ang identity verification (KYC) at magdagdag ng payout method na sinusuportahan sa {country}; nag-iiba ang mga method at availability ayon sa bansa. Hinahawakan ang kita nang 72 oras bago ito ma-request, pinoproseso ang payout sa minggu-mingging batch tuwing Lunes, at minamarkahan lang na bayad ang request kapag naisagawa na talaga ang transfer. Walang garantiya ng kita.',
      },
      {
        h: 'Magsimula nang may malinaw na hangganan',
        p: 'Magdagdag ng larawan at maikling bio na komportable mong ipakita, piliin kung kailan ka available at magtakda ng presyong kaya mong panatilihin sa {place}. Tanggapin lang ang mga tawag na gusto mo at tapusin ang anumang tawag kapag kailangan. Para sa 18+ ang Sigo; opsyonal at approximate ang lokasyon, at hindi emergency service ang Sigo.',
      },
    ],
    faqs: [
      {
        q: 'Libre ba ang Sigo sa {place}?',
        a: 'Oo. Libre ang pag-download ng Sigo at pagpapadala ng pribadong mensahe. Opsyonal ang coins at binibili lang sa loob ng app sa App Store o Google Play; may opsyonal na VIP subscription din.',
      },
      {
        q: 'Paano kumikita ng pera ang kababaihan sa Sigo?',
        a: 'Kumikita ka kapag may ibang adult na gumastos ng coins sa bayad na tawag na tinanggap mo at natapos mo ang kinakailangang verification. Walang bayad sa pag-sign up at walang bayad sa pag-imbita o oras na online.',
      },
      {
        q: 'May garantiya ba ang kita sa {place}?',
        a: 'Wala. Walang garantiyang kita at walang ipinapangakong minimum. Depende ang kita sa totoong demand ng tawag, availability mo at presyo kada minuto; maraming account ang kumikita ng kaunti o wala.',
      },
      {
        q: 'Paano ako makakapag-withdraw ng kita?',
        a: 'Puwede kang mag-request ng withdrawal kapag umabot ka sa $20, na-verify ang identidad (KYC) at nakapagdagdag ng suportadong payout method. Hinahawakan ang pondo nang 72 oras, sinusuri at binabayaran sa minggu-mingging batch tuwing Lunes kapag naisagawa na ang transfer.',
      },
      {
        q: 'Ligtas ba ang Sigo at para sa adult lang?',
        a: 'Para lang sa 18+ ang Sigo. Opsyonal ang lokasyon at approximate ang distansya, nagsisimula lang ang tawag kapag parehong pumayag ang mga adult, at puwede mong i-block o i-report ang sinuman. Responsibilidad mo ang buwis sa kita.',
      },
    ],
    labels: {
      parentCountry: 'Kababaihan sa {country}',
      baseCountry: 'Sigo sa {country}',
      baseCity: 'Sigo sa {city}',
      earn: 'Kumita sa Sigo',
      safety: 'Safety Center',
      privacy: 'Privacy Policy',
      childSafety: 'Kaligtasan ng Bata',
      deleteAccount: 'I-delete ang account',
      openWeb: 'Buksan ang Sigo sa web',
      existingHub: 'Gabay sa kaligtasan para sa kababaihan',
    },
    linksTitleCountry: 'Mga lungsod sa {country}, kita at kaligtasan',
    linksTitleCity: 'Higit pa sa {country} at mga gabay sa kaligtasan',
  },

  // ---------------------------------------------------------------- Portuguese
  pt: {
    suffix: 'mulheres-ganhos',
    defaultNote: 'Um oi simples sobre a vida local costuma bastar para começar.',
    titleCountry: 'Mulheres em {place}: chat privado e ganhos por chamadas | Sigo',
    titleCity: 'Mulheres em {place}: chat privado e ganhos por chamadas | Sigo',
    shortTitleCountry: 'Mulheres em {place} — Sigo',
    shortTitleCity: 'Mulheres em {place} — Sigo',
    descCountry: 'Mulheres em {place}: converse em privado com feed opcional e ganhe com chamadas pagas que aceitar. 60% para você, saque mínimo de US$ 20 com KYC. Sigo 18+.',
    shortDescCountry: 'Mulheres em {place}: chat privado 18+ com feed opcional e ganhos por chamadas que você escolhe aceitar. Distância aproximada e bloqueio imediato.',
    descCity: 'Mulheres em {city}, {country}: converse em privado com adultos próximos e ganhe com as chamadas que aceitar. 60% para você, saque mínimo de US$ 20 com KYC. 18+.',
    shortDescCity: 'Mulheres em {city}: chat privado 18+ com adultos próximos e ganhos por chamadas pagas. Feed opcional, distância aproximada e bloqueio imediato.',
    h1Country: 'Converse com segurança e ganhe no seu ritmo em {country}.',
    h1City: 'Chat privado e ganhos por chamadas para mulheres em {city}.',
    introCountry: 'O Sigo é um app para adultos 18+ feito para conversas privadas, não para se exibir em público. Em {country}, incluindo cidades como {cities}, mulheres podem conhecer adultos próximos com feed opcional, manter a localização exata em sigilo e decidir se aceitam chamadas pagas que podem gerar dinheiro real. Você define limites, ritmo e preço; nada aqui é promessa de renda.',
    introCity: 'Em {city}, especialmente por {areas}, o Sigo oferece às mulheres um espaço privado para conhecer adultos próximos com o feed opcional e sem corrida por seguidores. {note} Você controla sua visibilidade e localização, e pode ganhar com chamadas pagas que escolher aceitar depois de concluir a verificação exigida.',
    sections: [
      {
        h: 'Um espaço privado, não um palco público',
        p: 'O Sigo não tem feed público nem contador de seguidores. Em {place}, seu perfil aparece na descoberta apenas conforme você permitir, e as distâncias próximas são aproximadas — nunca seu endereço ou coordenadas exatas. Se uma conversa não fizer bem, pare de responder, bloqueie ou denuncie; a outra pessoa não é avisada de que você bloqueou.',
      },
      {
        h: 'Como funciona o ganho em {place}',
        p: 'Você ganha apenas quando outro adulto gasta coins em uma chamada paga que você aceita. Você define seu preço por minuto entre 20 e 70 coins; o Sigo fica com 40% e os 60% restantes são registrados em seu nome em dólares americanos numa carteira de ganhos separada. Baixar e participar é grátis. Presentes, mensagens e tempo online não geram renda.',
      },
      {
        h: 'Regras de saque que você deve conhecer',
        p: 'O saque mínimo é de US$ 20. É preciso concluir a verificação de identidade (KYC) e adicionar um método de pagamento aceito em {country}; métodos e disponibilidade variam por país. Os ganhos ficam retidos por 72 horas antes do pedido, os pagamentos são processados em lote semanal de segunda-feira e o pedido só é marcado como pago quando a transferência é realmente feita. Não há renda garantida.',
      },
      {
        h: 'Comece com limites claros',
        p: 'Adicione uma foto e uma bio curta com as quais você se sinta confortável, escolha quando está disponível e defina um preço que consiga manter em {place}. Aceite apenas as chamadas que quiser e encerre qualquer chamada quando precisar. O Sigo é para maiores de 18 anos; a localização é opcional e aproximada, e o Sigo não é um serviço de emergência.',
      },
    ],
    faqs: [
      {
        q: 'O Sigo é grátis em {place}?',
        a: 'Sim. Baixar o Sigo e enviar mensagens privadas é grátis. Os coins são opcionais e comprados apenas dentro do app na App Store ou no Google Play; também existe assinatura VIP opcional.',
      },
      {
        q: 'Como as mulheres ganham dinheiro no Sigo?',
        a: 'Você ganha quando outro adulto gasta coins em uma chamada paga que você aceita e conclui a verificação exigida. Não há taxa de inscrição nem pagamento por convites ou tempo online.',
      },
      {
        q: 'A renda é garantida em {place}?',
        a: 'Não. Não há renda garantida nem mínimo prometido. O que você ganha depende da demanda real por chamadas, da sua disponibilidade e do seu preço por minuto; muitas contas ganham pouco ou nada.',
      },
      {
        q: 'Como posso sacar meus ganhos?',
        a: 'Você pode pedir saque ao atingir US$ 20, verificar sua identidade (KYC) e adicionar um método de pagamento aceito. Os valores ficam retidos por 72 horas, são revisados e pagos no lote semanal do de segunda-feira quando a transferência é realizada.',
      },
      {
        q: 'O Sigo é seguro e só para adultos?',
        a: 'O Sigo é estritamente 18+. A localização é opcional e as distâncias são aproximadas, as chamadas só começam quando ambos os adultos concordam e você pode bloquear ou denunciar qualquer pessoa. As obrigações fiscais sobre seus ganhos são de sua responsabilidade.',
      },
    ],
    labels: {
      parentCountry: 'Mulheres em {country}',
      baseCountry: 'Sigo em {country}',
      baseCity: 'Sigo em {city}',
      earn: 'Ganhar no Sigo',
      safety: 'Central de segurança',
      privacy: 'Política de privacidade',
      childSafety: 'Segurança infantil',
      deleteAccount: 'Excluir minha conta',
      openWeb: 'Abrir o Sigo na web',
      existingHub: 'Guia de segurança para mulheres',
    },
    linksTitleCountry: 'Cidades em {country}, ganhos e segurança',
    linksTitleCity: 'Mais em {country} e guias de segurança',
  },

  // -------------------------------------------------------------------- French
  fr: {
    suffix: 'femmes-gains',
    defaultNote: 'Un simple bonjour sur la vie locale suffit souvent à lancer la discussion.',
    titleCountry: 'Femmes sur Sigo — {place} : chat privé et gains',
    titleCity: 'Femmes sur Sigo — {place} : chat privé et gains',
    shortTitleCountry: 'Femmes sur Sigo — {place}',
    shortTitleCity: 'Femmes sur Sigo — {place}',
    descCountry: 'Femmes à {place} : discutez en privé avec un fil optionnel et gagnez avec les appels payants acceptés. 60 % pour vous, retrait minimum 20 USD avec KYC. Sigo 18+.',
    shortDescCountry: 'Femmes à {place} : chat privé 18+ avec un fil optionnel et gains sur les appels que vous choisissez. Distance approximative et blocage immédiat.',
    descCity: 'Femmes à {city}, {country} : discutez en privé avec des adultes proches et gagnez avec les appels que vous acceptez. 60 % pour vous, 20 USD minimum, KYC. 18+.',
    shortDescCity: 'Femmes à {city} : chat privé 18+ avec des adultes proches et gains sur appels payants. Fil optionnel, distance approximative et blocage immédiat.',
    h1Country: 'Discuter en sécurité et gagner à votre rythme : {country}.',
    h1City: 'Chat privé et gains d’appels pour les femmes à {city}.',
    introCountry: 'Sigo est une app pour adultes de 18 ans et plus, pensée pour la conversation privée et non pour la scène publique. {country} : dans des villes comme {cities}, les femmes peuvent rencontrer des adultes proches avec un fil optionnel, garder leur position exacte privée et choisir d’accepter des appels payants qui peuvent rapporter de l’argent réel. Vous fixez vos limites, votre rythme et votre prix ; rien ici ne promet un revenu.',
    introCity: 'À {city}, notamment autour de {areas}, Sigo offre aux femmes un espace privé pour rencontrer des adultes proches avec un fil optionnel ni course aux abonnés. {note} Vous contrôlez votre visibilité et votre position, et vous pouvez gagner sur les appels payants que vous choisissez d’accepter après la vérification requise.',
    sections: [
      {
        h: 'Un espace privé, pas une scène publique',
        p: 'Sigo traite le fil comme optionnel et n’a pas de compteur d’abonnés. À {place}, votre profil apparaît dans la découverte seulement comme vous l’autorisez, et les distances restent approximatives — jamais votre adresse ni vos coordonnées exactes. Si une conversation vous met mal à l’aise, arrêtez de répondre, bloquez ou signalez ; l’autre personne n’est pas prévenue de votre blocage.',
      },
      {
        h: 'Comment fonctionnent les gains à {place}',
        p: 'Vous gagnez uniquement lorsqu’un autre adulte dépense des coins pour un appel payant que vous acceptez. Vous fixez votre prix à la minute entre 20 et 70 coins ; Sigo garde 40 % et les 60 % restants sont enregistrés à votre nom en dollars US dans un portefeuille de gains séparé. Le téléchargement et l’inscription sont gratuits. Cadeaux, messages et temps en ligne ne rapportent rien.',
      },
      {
        h: 'Règles de retrait à connaître',
        p: 'Le retrait minimum est de 20 USD. Vous devez terminer la vérification d’identité (KYC) et ajouter un moyen de paiement pris en charge dans {country} ; les moyens et leur disponibilité varient selon le pays. Les gains sont retenus 72 heures avant la demande, les paiements sont traités en un lot hebdomadaire du lundi et une demande n’est marquée payée qu’après le transfert réel. Aucun revenu n’est garanti.',
      },
      {
        h: 'Commencer avec des limites claires',
        p: 'Ajoutez une photo et une courte bio avec lesquelles vous êtes à l’aise, choisissez vos disponibilités et fixez un prix tenable à {place}. N’acceptez que les appels que vous voulez et terminez un appel quand vous en avez besoin. Sigo est réservé aux 18 ans et plus ; la localisation est facultative et approximative, et Sigo n’est pas un service d’urgence.',
      },
    ],
    faqs: [
      {
        q: 'Sigo est-il gratuit à {place} ?',
        a: 'Oui. Télécharger Sigo et envoyer des messages privés est gratuit. Les coins sont facultatifs et s’achètent uniquement dans l’app via l’App Store ou Google Play ; un abonnement VIP facultatif existe aussi.',
      },
      {
        q: 'Comment les femmes gagnent-elles de l’argent sur Sigo ?',
        a: 'Vous gagnez lorsqu’un autre adulte dépense des coins pour un appel payant que vous acceptez et que vous terminez la vérification requise. Il n’y a ni frais d’inscription ni paiement pour les invitations ou le temps en ligne.',
      },
      {
        q: 'Le revenu est-il garanti à {place} ?',
        a: 'Non. Aucun revenu n’est garanti et aucun minimum n’est promis. Ce que vous gagnez dépend de la demande réelle d’appels, de vos disponibilités et de votre prix à la minute ; beaucoup de comptes gagnent peu ou rien.',
      },
      {
        q: 'Comment retirer mes gains ?',
        a: 'Vous pouvez demander un retrait dès 20 USD après vérification d’identité (KYC) et ajout d’un moyen de paiement pris en charge. Les fonds sont retenus 72 heures, examinés et payés dans le lot hebdomadaire du lundi lorsque le transfert est effectué.',
      },
      {
        q: 'Sigo est-il sûr et réservé aux adultes ?',
        a: 'Sigo est strictement réservé aux 18 ans et plus. La localisation est facultative et les distances approximatives, les appels ne commencent qu’avec l’accord des deux adultes et vous pouvez bloquer ou signaler toute personne. Les obligations fiscales sur vos gains vous incombent.',
      },
    ],
    labels: {
      parentCountry: 'Femmes — {country}',
      baseCountry: 'Sigo — {country}',
      baseCity: 'Sigo à {city}',
      earn: 'Gagner sur Sigo',
      safety: 'Centre de sécurité',
      privacy: 'Politique de confidentialité',
      childSafety: 'Sécurité des enfants',
      deleteAccount: 'Supprimer mon compte',
      openWeb: 'Ouvrir Sigo sur le web',
      existingHub: 'Guide de sécurité pour les femmes',
    },
    linksTitleCountry: 'Villes — {country}, gains et sécurité',
    linksTitleCity: 'Plus sur {country} et guides de sécurité',
  },

  // -------------------------------------------------------------------- German
  de: {
    suffix: 'frauen-verdienen',
    defaultNote: 'Ein einfaches Hallo über das Leben vor Ort reicht oft für den Anfang.',
    titleCountry: 'Frauen in {place}: privater Chat & Verdienst | Sigo',
    titleCity: 'Frauen in {place}: privater Chat & Verdienst | Sigo',
    shortTitleCountry: 'Frauen in {place} — Sigo',
    shortTitleCity: 'Frauen in {place} — Sigo',
    descCountry: 'Frauen in {place}: privat chatten mit optionalem Feed und mit angenommenen Bezahlanrufen Geld verdienen. 60 % für dich, ab 20 USD Auszahlung mit KYC. Sigo 18+.',
    shortDescCountry: 'Frauen in {place}: privater 18+-Chat mit optionalem Feed und Verdienst über Anrufe, die du wählst. Ungefährer Standort und sofortiges Blockieren.',
    descCity: 'Frauen in {city}, {country}: privat mit Erwachsenen in der Nähe chatten und mit gewählten Bezahlanrufen verdienen. 60 % für dich, ab 20 USD mit KYC. 18+.',
    shortDescCity: 'Frauen in {city}: privater 18+-Chat mit Erwachsenen in der Nähe und Verdienst über Bezahlanrufe. Feed ist optional, ungefähre Distanz und Blockieren.',
    h1Country: 'Sicher chatten und in {country} nach eigenen Regeln verdienen.',
    h1City: 'Privater Chat und Anruf-Verdienst für Frauen in {city}.',
    introCountry: 'Sigo ist eine App für Erwachsene ab 18 für private Gespräche, nicht für die öffentliche Bühne. In {country}, etwa in {cities}, können Frauen Erwachsene in der Nähe mit optionalem Feed kennenlernen, den genauen Standort privat halten und entscheiden, ob sie Bezahlanrufe annehmen, die echtes Geld einbringen können. Grenzen, Tempo und Preis bestimmst du; nichts hier verspricht ein Einkommen.',
    introCity: 'In {city}, besonders rund um {areas}, bietet Sigo Frauen einen privaten Raum, Erwachsene in der Nähe mit optionalem Feed und Follower-Wettlauf kennenzulernen. {note} Du kontrollierst Sichtbarkeit und Standort und kannst mit Bezahlanrufen verdienen, die du nach der nötigen Verifizierung annimmst.',
    sections: [
      {
        h: 'Ein privater Raum, keine öffentliche Bühne',
        p: 'Sigo hat einen optionalen Feed und keine Follower-Zahl. In {place} erscheint dein Profil nur in der Entdeckung, wie du es erlaubst, und Entfernungen bleiben ungefähr — nie deine Adresse oder genauen Koordinaten. Fühlt sich ein Gespräch falsch an, antworte nicht weiter, blockiere oder melde; die andere Person wird nicht informiert.',
      },
      {
        h: 'So funktioniert der Verdienst in {place}',
        p: 'Du verdienst nur, wenn ein anderer Erwachsener Coins für einen Bezahlanruf ausgibt, den du annimmst. Deinen Minutenpreis legst du zwischen 20 und 70 Coins fest; Sigo behält 40 % und die restlichen 60 % werden dir in US-Dollar in einem separaten Verdienst-Wallet gutgeschrieben. Download und Teilnahme sind kostenlos. Geschenke, Nachrichten und Online-Zeit bringen kein Geld.',
      },
      {
        h: 'Auszahlungsregeln, die du kennen solltest',
        p: 'Die Mindestauszahlung beträgt 20 USD. Du musst die Identitätsprüfung (KYC) abschließen und eine in {country} unterstützte Auszahlungsmethode hinzufügen; Methoden und Verfügbarkeit variieren je nach Land. Verdienste werden 72 Stunden gehalten, Auszahlungen laufen wöchentlich als Sammelauftrag am Montag, und als bezahlt gilt eine Anfrage erst nach tatsächlicher Überweisung. Einkommen ist nicht garantiert.',
      },
      {
        h: 'Mit klaren Grenzen starten',
        p: 'Füge ein Foto und eine kurze Bio hinzu, mit denen du dich wohlfühlst, wähle deine Verfügbarkeit und setze in {place} einen Preis, den du halten kannst. Nimm nur Anrufe an, die du möchtest, und beende jeden Anruf, wenn nötig. Sigo ist für Erwachsene ab 18; der Standort ist optional und ungefähr, und Sigo ist kein Notdienst.',
      },
    ],
    faqs: [
      {
        q: 'Ist Sigo in {place} kostenlos?',
        a: 'Ja. Download und private Nachrichten sind kostenlos. Coins sind optional und werden nur in der App über App Store oder Google Play gekauft; ein optionales VIP-Abo ist ebenfalls verfügbar.',
      },
      {
        q: 'Wie verdienen Frauen auf Sigo Geld?',
        a: 'Du verdienst, wenn ein anderer Erwachsener Coins für einen Bezahlanruf ausgibt, den du annimmst, und du die nötige Verifizierung abschließt. Es gibt keine Anmeldegebühr und keine Zahlung für Einladungen oder Online-Zeit.',
      },
      {
        q: 'Ist das Einkommen in {place} garantiert?',
        a: 'Nein. Es gibt kein garantiertes Einkommen und kein versprochenes Minimum. Was du verdienst, hängt von echter Anrufnachfrage, deiner Verfügbarkeit und deinem Minutenpreis ab; viele Konten verdienen wenig oder nichts.',
      },
      {
        q: 'Wie kann ich meine Einnahmen auszahlen?',
        a: 'Du kannst ab 20 USD eine Auszahlung beantragen, nachdem du deine Identität (KYC) verifiziert und eine unterstützte Methode hinzugefügt hast. Gelder werden 72 Stunden gehalten, geprüft und am 5. im monatlichen Sammelauftrag ausgezahlt, wenn die Überweisung erfolgt.',
      },
      {
        q: 'Ist Sigo sicher und nur für Erwachsene?',
        a: 'Sigo ist strikt ab 18. Der Standort ist optional und Distanzen sind ungefähr, Anrufe starten nur mit Zustimmung beider Erwachsenen und du kannst jeden blockieren oder melden. Steuerpflichten auf deine Einnahmen liegen bei dir.',
      },
    ],
    labels: {
      parentCountry: 'Frauen in {country}',
      baseCountry: 'Sigo in {country}',
      baseCity: 'Sigo in {city}',
      earn: 'Verdienen auf Sigo',
      safety: 'Sicherheitszentrum',
      privacy: 'Datenschutzerklärung',
      childSafety: 'Kindersicherheit',
      deleteAccount: 'Mein Konto löschen',
      openWeb: 'Sigo im Web öffnen',
      existingHub: 'Sicherheitsratgeber für Frauen',
    },
    linksTitleCountry: 'Städte in {country}, Verdienst und Sicherheit',
    linksTitleCity: 'Mehr zu {country} und Sicherheitsratgeber',
  },

  // ------------------------------------------------------------------- Russian
  ru: {
    suffix: 'zhenshchiny-zarabotok',
    defaultNote: 'Простого приветствия и вопроса о местной жизни обычно достаточно.',
    titleCountry: '{place}: приватный чат и доход для женщин | Sigo',
    titleCity: '{place}: приватный чат и доход для женщин | Sigo',
    shortTitleCountry: '{place} — Sigo',
    shortTitleCity: '{place} — Sigo',
    descCountry: 'Страница «{place}»: женщины 18+ общаются приватно публичная лента — по желанию и зарабатывают на принятых платных звонках. 60% вам, вывод от 20 USD с KYC. Sigo.',
    shortDescCountry: '«{place}»: приватный чат 18+ публичная лента — по желанию и доход на звонках по вашему выбору. Приблизительное расстояние и мгновенная блокировка.',
    descCity: '«{city}», {country}: приватное общение с взрослыми рядом и доход на платных звонках, которые вы принимаете. 60% вам, вывод от 20 USD с KYC. 18+.',
    shortDescCity: '«{city}»: приватный чат 18+ с взрослыми рядом и доход на платных звонках. Без публичной ленты, приблизительное расстояние и блокировка.',
    h1Country: 'Безопасное общение и доход на ваших условиях — {country}.',
    h1City: 'Приватный чат и доход со звонков для женщин — {city}.',
    introCountry: 'Sigo — приложение для взрослых 18+ для приватных разговоров, а не публичной сцены. Страница «{country}», включая города {cities}: женщины могут знакомиться с взрослыми рядом публичная лента — по желанию, скрывать точное местоположение и сами решать, принимать ли платные звонки, которые могут приносить реальные деньги. Границы, темп и цену вы устанавливаете сами; гарантии дохода здесь нет.',
    introCity: 'Город «{city}», районы {areas}: Sigo даёт женщинам приватное пространство для знакомства с взрослыми рядом публичная лента — по желанию и гонки за подписчиками. {note} Видимость и местоположение под вашим контролем, а после необходимой проверки можно зарабатывать на платных звонках, которые вы принимаете.',
    sections: [
      {
        h: 'Приватное пространство, а не публичная сцена',
        p: 'В Sigo публичная лента необязательна, и нет счётчика подписчиков. «{place}»: профиль появляется в поиске только с вашего разрешения, а расстояния остаются приблизительными — адрес и точные координаты не показываются. Если разговор неприятен, перестаньте отвечать, заблокируйте или пожалуйтесь; собеседник не узнает о блокировке.',
      },
      {
        h: 'Как работает доход — {place}',
        p: 'Вы зарабатываете, только когда другой взрослый тратит монеты на платный звонок, который вы приняли. Цену за минуту вы задаёте в диапазоне 20–70 монет; Sigo удерживает 40%, а оставшиеся 60% записываются вам в долларах США на отдельный кошелёк дохода. Скачивание и участие бесплатны. Подарки, сообщения и время онлайн дохода не приносят.',
      },
      {
        h: 'Условия вывода, которые важно знать',
        p: 'Минимальная сумма вывода — 20 USD. Нужно пройти проверку личности (KYC) и добавить поддерживаемый в {country} способ выплаты; способы и доступность зависят от страны. Доход удерживается 72 часа перед запросом, выплаты обрабатываются еженедельным пакетом по понедельникам, а запрос считается оплаченным только после фактического перевода. Доход не гарантирован.',
      },
      {
        h: 'Начните с ясных границ',
        p: 'Добавьте фото и короткое описание, которые вам комфортно показывать, выберите время доступности и цену, которую сможете поддерживать — {place}. Принимайте только те звонки, которые хотите, и завершайте любой звонок при необходимости. Sigo для взрослых 18+; геолокация необязательна и приблизительна, Sigo не служба экстренной помощи.',
      },
    ],
    faqs: [
      {
        q: 'Sigo бесплатен — {place}?',
        a: 'Да. Скачивание Sigo и личные сообщения бесплатны. Монеты необязательны и покупаются только внутри приложения через App Store или Google Play; также есть необязательная подписка VIP.',
      },
      {
        q: 'Как женщины зарабатывают на Sigo?',
        a: 'Вы зарабатываете, когда другой взрослый тратит монеты на платный звонок с вами и вы проходите необходимую проверку. Регистрация бесплатна, оплаты за приглашения или время онлайн нет.',
      },
      {
        q: 'Гарантирован ли доход — {place}?',
        a: 'Нет. Гарантированного дохода и обещанного минимума нет. Заработок зависит от реального спроса на звонки, вашей доступности и цены за минуту; многие аккаунты зарабатывают мало или ничего.',
      },
      {
        q: 'Как вывести заработок?',
        a: 'Запросить вывод можно с 20 USD после проверки личности (KYC) и добавления поддерживаемого способа выплаты. Средства удерживаются 72 часа, проверяются и выплачиваются еженедельным пакетом по понедельникам после перевода.',
      },
      {
        q: 'Sigo безопасен и только для взрослых?',
        a: 'Sigo строго для 18+. Геолокация необязательна, расстояния приблизительны, звонки начинаются только с согласия обоих взрослых, а любого можно заблокировать или пожаловаться. Налоговые обязательства по доходу — ваша ответственность.',
      },
    ],
    labels: {
      parentCountry: 'Женщины — {country}',
      baseCountry: 'Sigo — {country}',
      baseCity: 'Sigo — {city}',
      earn: 'Заработок на Sigo',
      safety: 'Центр безопасности',
      privacy: 'Политика конфиденциальности',
      childSafety: 'Безопасность детей',
      deleteAccount: 'Удалить аккаунт',
      openWeb: 'Открыть Sigo в веб-версии',
      existingHub: 'Гид по безопасности для женщин',
    },
    linksTitleCountry: 'Города — {country}, доход и безопасность',
    linksTitleCity: 'Больше о {country} и гиды по безопасности',
  },

  // --------------------------------------------------------------------- Hindi
  hi: {
    suffix: 'mahila-kamai',
    defaultNote: 'शहर की रोज़मर्रा की बातों से शुरू हुआ सादा नमस्ते अक्सर काफ़ी होता है।',
    titleCountry: '{place} की महिलाएँ: प्राइवेट चैट और कमाई | Sigo',
    titleCity: '{place} की महिलाएँ: प्राइवेट चैट और कमाई | Sigo',
    shortTitleCountry: '{place} — Sigo',
    shortTitleCity: '{place} — Sigo',
    descCountry: '{place} की महिलाओं के लिए Sigo: बिना पब्लिक फ़ीड प्राइवेट चैट करें और स्वीकार की गई पेड कॉल से कमाएँ। 60% आपका, 20 USD न्यूनतम निकासी, KYC ज़रूरी। 18+।',
    shortDescCountry: '{place} की महिलाएँ: 18+ प्राइवेट चैट, पब्लिक फ़ीड वैकल्पिक है, अनुमानित दूरी और तुरंत ब्लॉक; चुनी हुई पेड कॉल से कमाई की सुविधा।',
    descCity: '{city}, {country} की महिलाओं के लिए Sigo: पास के वयस्कों से प्राइवेट चैट और चुनी हुई पेड कॉल से कमाई। 60% आपका, 20 USD न्यूनतम, KYC। 18+।',
    shortDescCity: '{city} की महिलाएँ: 18+ प्राइवेट चैट, पब्लिक फ़ीड नहीं, अनुमानित दूरी और तुरंत ब्लॉक; पेड कॉल से कमाई का विकल्प।',
    h1Country: '{country} में सुरक्षित चैट करें और अपनी गति से कमाएँ।',
    h1City: '{city} की महिलाओं के लिए प्राइवेट चैट और कॉल से कमाई।',
    introCountry: 'Sigo 18+ वयस्कों के लिए प्राइवेट बातचीत का ऐप है, सार्वजनिक मंच नहीं। {country} में, {cities} जैसे शहरों में महिलाएँ बिना पब्लिक फ़ीड के पास के वयस्कों से जुड़ सकती हैं, अपनी सटीक लोकेशन निजी रख सकती हैं और तय कर सकती हैं कि पेड कॉल स्वीकार करें या नहीं, जिनसे असली पैसे की कमाई हो सकती है। सीमाएँ, गति और कीमत आप तय करती हैं; यहाँ आय की कोई गारंटी नहीं।',
    introCity: '{city} में, खासकर {areas} के आसपास, Sigo महिलाओं को बिना पब्लिक फ़ीड और फ़ॉलोअर की दौड़ के पास के वयस्कों से मिलने की निजी जगह देता है। {note} दृश्यता और लोकेशन आपके नियंत्रण में है, और ज़रूरी सत्यापन पूरा करने के बाद आप अपनी चुनी हुई पेड कॉल से कमा सकती हैं।',
    sections: [
      {
        h: 'निजी जगह, सार्वजनिक मंच नहीं',
        p: 'Sigo में पब्लिक फ़ीड वैकल्पिक, या फ़ॉलोअर गिनती नहीं है। {place} में आपकी प्रोफ़ाइल डिस्कवर में सिर्फ़ आपकी अनुमति से दिखती है, और दूरियाँ अनुमानित रहती हैं — आपका पता या सटीक लोकेशन कभी नहीं। बातचीत ठीक न लगे तो जवाब देना बंद करें, ब्लॉक करें या रिपोर्ट करें; दूसरे व्यक्ति को ब्लॉक की सूचना नहीं दी जाती।',
      },
      {
        h: '{place} में कमाई कैसे होती है',
        p: 'आप तभी कमाती हैं जब कोई दूसरा वयस्क आपकी स्वीकार की गई पेड कॉल पर coins खर्च करता है। आप प्रति मिनट कीमत 20–70 coins के बीच तय करती हैं; Sigo 40% रखता है और बाकी 60% अमेरिकी डॉलर में अलग अर्निंग वॉलेट में आपके नाम दर्ज होता है। डाउनलोड और जुड़ना मुफ़्त है। गिफ़्ट, मैसेज या ऑनलाइन समय से कमाई नहीं होती।',
      },
      {
        h: 'निकासी के नियम जो जानने चाहिए',
        p: 'न्यूनतम निकासी 20 USD है। पहचान सत्यापन (KYC) पूरा करना और {country} में समर्थित भुगतान तरीका जोड़ना ज़रूरी है; तरीके और देश-वार उपलब्धता अलग हो सकती है। कमाई अनुरोध से पहले 72 घंटे रोकी जाती है, भुगतान हर सोमवार को साप्ताहिक बैच में होते हैं, और अनुरोध तभी भुगतान हुआ माना जाता है जब ट्रांसफ़र वाकई हो जाए। आय की गारंटी नहीं है।',
      },
      {
        h: 'स्पष्ट सीमाओं के साथ शुरुआत करें',
        p: 'ऐसी फ़ोटो और छोटी बायो जोड़ें जिसे दिखाने में आप सहज हों, अपनी उपलब्धता चुनें और {place} में ऐसी कीमत रखें जिसे आप निभा सकें। सिर्फ़ वही कॉल स्वीकारें जो आप चाहती हैं और ज़रूरत पड़ने पर कॉल खत्म करें। Sigo 18+ वयस्कों के लिए है; लोकेशन वैकल्पिक और अनुमानित है, और Sigo आपातकालीन सेवा नहीं है।',
      },
    ],
    faqs: [
      {
        q: 'क्या {place} में Sigo मुफ़्त है?',
        a: 'हाँ। Sigo डाउनलोड करना और प्राइवेट मैसेज भेजना मुफ़्त है। coins वैकल्पिक हैं और सिर्फ़ ऐप के अंदर App Store या Google Play से खरीदे जाते हैं; वैकल्पिक VIP सदस्यता भी है।',
      },
      {
        q: 'महिलाएँ Sigo पर पैसे कैसे कमाती हैं?',
        a: 'जब कोई दूसरा वयस्क आपकी स्वीकार की गई पेड कॉल पर coins खर्च करता है और आप ज़रूरी सत्यापन पूरा करती हैं, तब आप कमाती हैं। जुड़ने का शुल्क या निमंत्रण या ऑनलाइन समय का भुगतान नहीं है।',
      },
      {
        q: 'क्या {place} में आय गारंटीड है?',
        a: 'नहीं। कोई गारंटीड आय या वादा किया गया न्यूनतम नहीं है। कमाई असली कॉल माँग, आपकी उपलब्धता और प्रति मिनट कीमत पर निर्भर करती है; कई अकाउंट बहुत कम या कुछ नहीं कमाते।',
      },
      {
        q: 'मैं अपनी कमाई कैसे निकालूँ?',
        a: '20 USD पूरे होने पर पहचान सत्यापन (KYC) और समर्थित भुगतान तरीका जोड़कर निकासी का अनुरोध कर सकती हैं। राशि 72 घंटे रोकी जाती है, समीक्षा होती है और ट्रांसफ़र होने पर हर सोमवार के साप्ताहिक बैच में भुगतान होता है।',
      },
      {
        q: 'क्या Sigo सुरक्षित है और सिर्फ़ वयस्कों के लिए?',
        a: 'Sigo सिर्फ़ 18+ के लिए है। लोकेशन वैकल्पिक और दूरियाँ अनुमानित हैं, कॉल दोनों वयस्कों की सहमति से ही शुरू होती है, और किसी को भी ब्लॉक या रिपोर्ट किया जा सकता है। कमाई पर कर दायित्व आपकी ज़िम्मेदारी है।',
      },
    ],
    labels: {
      parentCountry: '{country} की महिलाएँ',
      baseCountry: '{country} में Sigo',
      baseCity: '{city} में Sigo',
      earn: 'Sigo पर कमाई',
      safety: 'सुरक्षा केंद्र',
      privacy: 'गोपनीयता नीति',
      childSafety: 'बाल सुरक्षा',
      deleteAccount: 'मेरा खाता हटाएँ',
      openWeb: 'Sigo वेब पर खोलें',
      existingHub: 'महिलाओं के लिए सुरक्षा गाइड',
    },
    linksTitleCountry: '{country} के शहर, कमाई और सुरक्षा',
    linksTitleCity: '{country} में और सुरक्षा गाइड',
  },

  // ---------------------------------------------------------------- Indonesian
  id: {
    suffix: 'wanita-penghasilan',
    defaultNote: 'Sapaan sederhana tentang keseharian kota biasanya sudah cukup untuk memulai.',
    titleCountry: 'Wanita di {place}: chat pribadi & penghasilan | Sigo',
    titleCity: 'Wanita di {place}: chat pribadi & penghasilan | Sigo',
    shortTitleCountry: 'Wanita di {place} — Sigo',
    shortTitleCity: 'Wanita di {place} — Sigo',
    descCountry: 'Wanita di {place}: chat pribadi dengan feed opsional dan dapatkan penghasilan dari panggilan berbayar yang kamu terima. 60% untukmu, minimal tarik $20 dengan KYC. 18+.',
    shortDescCountry: 'Wanita di {place}: chat privat 18+ dengan feed opsional dan penghasilan dari panggilan pilihanmu. Jarak perkiraan dan blokir instan.',
    descCity: 'Wanita di {city}, {country}: chat pribadi dengan orang dewasa terdekat dan dapatkan penghasilan dari panggilan yang kamu pilih. 60% untukmu, minimal $20 dengan KYC. 18+.',
    shortDescCity: 'Wanita di {city}: chat privat 18+ dengan orang dewasa terdekat dan penghasilan dari panggilan berbayar. Tanpa feed publik dan blokir instan.',
    h1Country: 'Chat dengan aman dan hasilkan uang dengan caramu di {country}.',
    h1City: 'Chat pribadi dan penghasilan panggilan untuk wanita di {city}.',
    introCountry: 'Sigo adalah aplikasi 18+ untuk percakapan pribadi, bukan panggung publik. Di {country}, termasuk kota seperti {cities}, wanita dapat bertemu orang dewasa terdekat dengan feed opsional, menjaga lokasi tepat tetap privat, dan memilih apakah menerima panggilan berbayar yang bisa menghasilkan uang nyata. Kamu menentukan batas, ritme, dan harga; tidak ada jaminan penghasilan di sini.',
    introCity: 'Di {city}, terutama di sekitar {areas}, Sigo memberi wanita ruang pribadi untuk bertemu orang dewasa terdekat dengan feed yang opsional dan tanpa perlombaan pengikut. {note} Kamu mengatur visibilitas dan lokasi, dan bisa mendapatkan penghasilan dari panggilan berbayar yang kamu pilih terima setelah verifikasi yang diperlukan.',
    sections: [
      {
        h: 'Ruang pribadi, bukan panggung publik',
        p: 'Sigo tidak memiliki feed publik maupun jumlah pengikut. Di {place}, profilmu muncul di jelajahi hanya sesuai izinmu, dan jarak tetap perkiraan — bukan alamat atau koordinat tepatmu. Jika percakapan terasa tidak nyaman, berhenti membalas, blokir, atau laporkan; orang lain tidak diberi tahu bahwa kamu memblokir.',
      },
      {
        h: 'Cara penghasilan bekerja di {place}',
        p: 'Kamu hanya mendapatkan penghasilan saat orang dewasa lain menghabiskan coins pada panggilan berbayar yang kamu terima. Kamu menetapkan harga per menit dalam rentang 20–70 coins; Sigo mengambil 40% dan 60% sisanya dicatat untukmu dalam dolar AS di dompet penghasilan terpisah. Mengunduh dan bergabung gratis. Hadiah, pesan, dan waktu online tidak menghasilkan uang.',
      },
      {
        h: 'Ketentuan penarikan yang perlu diketahui',
        p: 'Minimal penarikan $20. Kamu harus menyelesaikan verifikasi identitas (KYC) dan menambahkan metode pembayaran yang didukung di {country}; metode dan ketersediaan berbeda per negara. Penghasilan ditahan 72 jam sebelum bisa diminta, pembayaran diproses dalam batch mingguan pada hari Senin, dan permintaan ditandai lunas hanya setelah transfer benar-benar dilakukan. Tidak ada jaminan penghasilan.',
      },
      {
        h: 'Mulai dengan batasan yang jelas',
        p: 'Tambahkan foto dan bio singkat yang nyaman kamu bagikan, pilih kapan kamu tersedia, dan tetapkan harga yang bisa kamu jalani di {place}. Terima hanya panggilan yang kamu mau dan akhiri panggilan kapan pun perlu. Sigo untuk dewasa 18+; lokasi opsional dan perkiraan, dan Sigo bukan layanan darurat.',
      },
    ],
    faqs: [
      {
        q: 'Apakah Sigo gratis di {place}?',
        a: 'Ya. Mengunduh Sigo dan mengirim pesan pribadi gratis. Coins opsional dan hanya dibeli di dalam aplikasi melalui App Store atau Google Play; langganan VIP opsional juga tersedia.',
      },
      {
        q: 'Bagaimana wanita mendapatkan uang di Sigo?',
        a: 'Kamu mendapat penghasilan saat orang dewasa lain menghabiskan coins pada panggilan berbayar yang kamu terima dan kamu menyelesaikan verifikasi yang diperlukan. Tidak ada biaya pendaftaran maupun bayaran untuk undangan atau waktu online.',
      },
      {
        q: 'Apakah penghasilan dijamin di {place}?',
        a: 'Tidak. Tidak ada jaminan penghasilan atau minimum yang dijanjikan. Penghasilan bergantung pada permintaan panggilan nyata, ketersediaanmu, dan harga per menit; banyak akun hanya mendapat sedikit atau tidak sama sekali.',
      },
      {
        q: 'Bagaimana cara menarik penghasilan?',
        a: 'Kamu bisa meminta penarikan setelah mencapai $20, memverifikasi identitas (KYC), dan menambahkan metode pembayaran yang didukung. Dana ditahan 72 jam, ditinjau, dan dibayarkan dalam batch mingguan hari Senin saat transfer dilakukan.',
      },
      {
        q: 'Apakah Sigo aman dan hanya untuk dewasa?',
        a: 'Sigo khusus 18+. Lokasi opsional dan jarak perkiraan, panggilan hanya dimulai jika kedua dewasa setuju, dan kamu bisa memblokir atau melaporkan siapa pun. Kewajiban pajak atas penghasilan menjadi tanggung jawabmu.',
      },
    ],
    labels: {
      parentCountry: 'Wanita di {country}',
      baseCountry: 'Sigo di {country}',
      baseCity: 'Sigo di {city}',
      earn: 'Menghasilkan di Sigo',
      safety: 'Pusat Keamanan',
      privacy: 'Kebijakan Privasi',
      childSafety: 'Keamanan Anak',
      deleteAccount: 'Hapus akun saya',
      openWeb: 'Buka Sigo di web',
      existingHub: 'Panduan keamanan untuk wanita',
    },
    linksTitleCountry: 'Kota di {country}, penghasilan, dan keamanan',
    linksTitleCity: 'Lebih lanjut tentang {country} dan panduan keamanan',
  },

  // ---------------------------------------------------------------------- Thai
  th: {
    suffix: 'phu-ying-rairai',
    defaultNote: 'คำทักทายง่าย ๆ เกี่ยวกับชีวิตในเมืองมักเพียงพอที่จะเริ่มบทสนทนา',
    titleCountry: 'ผู้หญิงใน{place}: แชตส่วนตัวและรายได้จากสาย | Sigo',
    titleCity: 'ผู้หญิงใน{place}: แชตส่วนตัวและรายได้จากสาย | Sigo',
    shortTitleCountry: 'ผู้หญิงใน{place} — Sigo',
    shortTitleCity: 'ผู้หญิงใน{place} — Sigo',
    descCountry: 'ผู้หญิงใน{place}: แชตส่วนตัวโดยฟีดสาธารณะเลือกได้ และมีรายได้จากสายเรียกแบบชำระเงินที่คุณเลือกรับ ส่วนแบ่ง 60% ถอนขั้นต่ำ 20 USD พร้อม KYC อายุ 18+',
    shortDescCountry: 'ผู้หญิงใน{place}: แชตส่วนตัว 18+ ฟีดสาธารณะเลือกได้ ระยะทางโดยประมาณ บล็อกได้ทันที และมีโอกาสสร้างรายได้จากสายที่คุณเลือก',
    descCity: 'ผู้หญิงใน{city} {country}: แชตส่วนตัวกับผู้ใหญ่ใกล้เคียง และมีรายได้จากสายชำระเงินที่คุณเลือก ส่วนแบ่ง 60% ถอนขั้นต่ำ 20 USD พร้อม KYC อายุ 18+',
    shortDescCity: 'ผู้หญิงใน{city}: แชตส่วนตัว 18+ กับผู้ใหญ่ใกล้เคียง และรายได้จากสายชำระเงิน ฟีดสาธารณะเลือกได้ ระยะทางโดยประมาณ บล็อกได้ทันที',
    h1Country: 'แชตอย่างปลอดภัยและสร้างรายได้ตามจังหวะของคุณใน{country}',
    h1City: 'แชตส่วนตัวและรายได้จากสายสำหรับผู้หญิงใน{city}',
    introCountry: 'Sigo เป็นแอปสำหรับผู้ใหญ่อายุ 18 ปีขึ้นไปที่เน้นการสนทนาเป็นส่วนตัว ไม่ใช่เวทีสาธารณะ ใน{country} รวมถึงเมืองอย่าง {cities} ผู้หญิงสามารถพบผู้ใหญ่ใกล้เคียงได้โดยฟีดสาธารณะเลือกได้ เก็บตำแหน่งที่แน่นอนเป็นความลับ และเลือกเองว่าจะรับสายชำระเงินที่สร้างรายได้จริงหรือไม่ คุณกำหนดขอบเขต จังหวะ และราคาเอง ไม่มีการรับประกันรายได้ในหน้านี้',
    introCity: 'ใน{city} โดยเฉพาะรอบ {areas} Sigo ให้พื้นที่ส่วนตัวกับผู้หญิงในการพบผู้ใหญ่ใกล้เคียงโดยฟีดสาธารณะเลือกได้หรือการไล่ตามผู้ติดตาม {note} คุณควบคุมการมองเห็นและตำแหน่งเอง และมีรายได้จากสายชำระเงินที่เลือกหลังผ่านการยืนยันที่จำเป็น',
    sections: [
      {
        h: 'พื้นที่ส่วนตัว ไม่ใช่เวทีสาธารณะ',
        p: 'ใน Sigo การโพสต์เป็นตัวเลือกและไม่มีจำนวนผู้ติดตาม ใน{place} โปรไฟล์ของคุณจะปรากฏในการค้นพบตามที่คุณอนุญาต และระยะทางเป็นเพียงค่าประมาณ——ไม่ใช่ที่อยู่หรือพิกัดที่แน่นอน หากการสนทนาไม่สบายใจ คุณหยุดตอบ บล็อก หรือรายงานได้ โดยอีกฝ่ายจะไม่ได้รับการแจ้งว่าถูกบล็อก',
      },
      {
        h: 'รายได้ทำงานอย่างไรใน{place}',
        p: 'คุณมีรายได้เฉพาะเมื่อผู้ใหญ่อีกคนใช้ coins กับสายชำระเงินที่คุณรับ คุณกำหนดราคาต่อนาทีในช่วง 20–70 coins Sigo เก็บ 40% และอีก 60% บันทึกให้คุณเป็นดอลลาร์สหรัฐในกระเป๋ารายได้แยกต่างหาก ดาวน์โหลดและสมัครฟรี ของขวัญ ข้อความ และเวลาออนไลน์ไม่สร้างรายได้',
      },
      {
        h: 'เงื่อนไขการถอนที่ควรทราบ',
        p: 'ถอนขั้นต่ำ 20 USD ต้องยืนยันตัวตน (KYC) และเพิ่มวิธีรับเงินที่รองรับใน{country} ซึ่งแตกต่างกันตามประเทศ รายได้จะถูกพัก 72 ชั่วโมงก่อนขอถอน การจ่ายเงินดำเนินการเป็นรอบรายเดือนวันที่ 5 และคำขอจะถือว่าจ่ายแล้วเมื่อโอนจริงเท่านั้น ไม่มีการรับประกันรายได้',
      },
      {
        h: 'เริ่มต้นด้วยขอบเขตที่ชัดเจน',
        p: 'เพิ่มรูปและประวัติสั้น ๆ ที่คุณสบายใจจะแสดง เลือกเวลาว่าง และตั้งราคาที่คุณรักษาได้ใน{place} รับเฉพาะสายที่คุณต้องการและวางสายได้ทุกเมื่อที่จำเป็น Sigo สำหรับผู้ใหญ่อายุ 18 ปีขึ้นไป ตำแหน่งเป็นตัวเลือกและเป็นค่าประมาณ และ Sigo ไม่ใช่บริการฉุกเฉิน',
      },
    ],
    faqs: [
      {
        q: 'Sigo ใช้ฟรีใน{place}หรือไม่',
        a: 'ฟรี ดาวน์โหลด Sigo และส่งข้อความส่วนตัวฟรี coins เป็นตัวเลือกและซื้อได้เฉพาะในแอปผ่าน App Store หรือ Google Play และมีสมาชิก VIP แบบเลือกได้',
      },
      {
        q: 'ผู้หญิงสร้างรายได้บน Sigo อย่างไร',
        a: 'คุณมีรายได้เมื่อผู้ใหญ่อีกคนใช้ coins กับสายชำระเงินที่คุณรับและคุณผ่านการยืนยันที่จำเป็น ไม่มีค่าสมัครและไม่มีการจ่ายเงินจากการชวนหรือเวลาออนไลน์',
      },
      {
        q: 'รายได้ใน{place}มีการรับประกันหรือไม่',
        a: 'ไม่มีการรับประกันรายได้หรือขั้นต่ำที่สัญญาไว้ รายได้ขึ้นกับความต้องการสายจริง ความพร้อมของคุณ และราคาต่อนาที หลายบัญชีได้น้อยหรือไม่ได้เลย',
      },
      {
        q: 'ฉันจะถอนรายได้อย่างไร',
        a: 'ขอถอนได้เมื่อถึง 20 USD หลังยืนยันตัวตน (KYC) และเพิ่มวิธีรับเงินที่รองรับ เงินจะถูกพัก 72 ชั่วโมง ตรวจสอบ และจ่ายในรอบรายเดือนวันที่ 5 เมื่อมีการโอนจริง',
      },
      {
        q: 'Sigo ปลอดภัยและสำหรับผู้ใหญ่เท่านั้นหรือไม่',
        a: 'Sigo สำหรับอายุ 18 ปีขึ้นไปเท่านั้น ตำแหน่งเป็นตัวเลือกและระยะทางเป็นค่าประมาณ สายเริ่มเมื่อผู้ใหญ่ทั้งสองฝ่ายยินยอม และบล็อกหรือรายงานใครก็ได้ ภาษีจากรายได้เป็นความรับผิดชอบของคุณ',
      },
    ],
    labels: {
      parentCountry: 'ผู้หญิงใน{country}',
      baseCountry: 'Sigo ใน{country}',
      baseCity: 'Sigo ใน{city}',
      earn: 'สร้างรายได้บน Sigo',
      safety: 'ศูนย์ความปลอดภัย',
      privacy: 'นโยบายความเป็นส่วนตัว',
      childSafety: 'ความปลอดภัยของเด็ก',
      deleteAccount: 'ลบบัญชีของฉัน',
      openWeb: 'เปิด Sigo บนเว็บ',
      existingHub: 'คู่มือความปลอดภัยสำหรับผู้หญิง',
    },
    linksTitleCountry: 'เมืองใน{country} รายได้และความปลอดภัย',
    linksTitleCity: 'เพิ่มเติมเกี่ยวกับ{country}และคู่มือความปลอดภัย',
  },

  // ------------------------------------------------------------------- Japanese
  ja: {
    suffix: 'josei-shunyu',
    defaultNote: '街の暮らしについての簡単な挨拶が、会話を始めるきっかけになります。',
    titleCountry: '{place}の女性向け：プライベートチャットと通話収入 | Sigo',
    titleCity: '{place}の女性向け：プライベートチャットと通話収入 | Sigo',
    shortTitleCountry: '{place}の女性向け — Sigo',
    shortTitleCity: '{place}の女性向け — Sigo',
    descCountry: '{place}の女性向けSigo活用法：公開フィードは任意の非公開チャットと、承諾した有料通話による収入。取り分60%、最低出金20ドル、KYC必須。18歳以上。',
    shortDescCountry: '{place}の女性向け：18歳以上の非公開チャット。公開フィードは任意、おおよその距離表示、即時ブロック。選んだ有料通話で収入を得る機会も。',
    descCity: '{city}（{country}）の女性向け：近くの大人と非公開チャット、選んだ有料通話で収入。取り分60%、最低出金20ドル、KYC必須。18歳以上。',
    shortDescCity: '{city}の女性向け：18歳以上の非公開チャットと有料通話による収入。公開フィードは任意、おおよその距離、即時ブロックに対応。',
    h1Country: '{country}で安全に話し、自分のペースで収入を得る。',
    h1City: '{city}で暮らす女性のための非公開チャットと通話収入。',
    introCountry: 'Sigoは公開の場ではなく、非公開の会話のために作られた18歳以上向けアプリです。{country}では{cities}などの都市でも、女性は公開フィードは任意で近くの大人と出会い、正確な位置を非公開にし、実際のお金になる有料通話を承諾するか自分で選べます。境界線もペースも料金も自分で決められます。収入を保証するものではありません。',
    introCity: '{city}の{areas}周辺では、Sigoが公開フィードやフォロワー競争なしで近くの大人と会える非公開の場を女性に提供します。{note} 表示や位置情報は自分で管理でき、必要な確認を完了した後は承諾した有料通話で収入を得られます。',
    sections: [
      {
        h: '公開の舞台ではなく、非公開の場',
        p: 'Sigoには公開フィードもフォロワー数もありません。{place}ではプロフィールは許可した範囲でのみ発見に表示され、距離はあくまでおおよそで、住所や正確な座標は表示されません。会話が不快なら返信をやめ、ブロックや報告ができます。ブロックしたことは相手に通知されません。',
      },
      {
        h: '{place}での収入の仕組み',
        p: '収入が発生するのは、別の大人があなたの承諾した有料通話にコインを使ったときだけです。1分あたりの料金は20〜70コインの範囲で設定でき、Sigoが40%を引き、残りの60%が米ドル建ての別の収益ウォレットに記録されます。ダウンロードと参加は無料です。ギフト、メッセージ、オンライン時間では収入になりません。',
      },
      {
        h: '知っておきたい出金条件',
        p: '最低出金は20米ドルです。本人確認（KYC）を完了し、{country}で対応する受取方法を追加する必要があります。方法や対応国は異なります。収益は申請前に72時間保留され、支払いは毎週月曜日の週次バッチで処理され、実際に送金された後にのみ支払い済みとなります。収入は保証されません。',
      },
      {
        h: '明確な境界線から始める',
        p: '見せてもよい写真と短い自己紹介を追加し、対応できる時間を選び、{place}で無理なく続けられる料金を設定しましょう。受け取りたい通話だけを承諾し、必要ならいつでも通話を終了できます。Sigoは18歳以上の大人向けです。位置情報は任意でおおよその表示となり、緊急サービスではありません。',
      },
    ],
    faqs: [
      {
        q: '{place}でSigoは無料ですか？',
        a: 'はい。Sigoのダウンロードと非公開メッセージは無料です。コインは任意で、アプリ内のApp StoreまたはGoogle Playからのみ購入できます。任意のVIPサブスクリプションもあります。',
      },
      {
        q: '女性はSigoでどうやって収入を得ますか？',
        a: '別の大人があなたの承諾した有料通話にコインを使い、必要な確認を完了すると収入が記録されます。登録料や、招待・オンライン時間への報酬はありません。',
      },
      {
        q: '{place}で収入は保証されますか？',
        a: 'いいえ。収入の保証や最低額の約束はありません。収入は実際の通話需要、対応時間、1分あたりの料金によって変わります。ほとんど稼げないアカウントも多くあります。',
      },
      {
        q: '収益はどうやって出金しますか？',
        a: '20米ドルに達し、本人確認（KYC）と対応する受取方法の追加が済むと出金を申請できます。資金は72時間保留され、確認後、送金が行われた週次バッチ（毎週月曜日）で支払われます。',
      },
      {
        q: 'Sigoは安全で大人専用ですか？',
        a: 'Sigoは18歳以上限定です。位置情報は任意で距離はおおよそ、通話は両方の大人が同意したときだけ始まり、誰でもブロックや報告ができます。収入にかかる税務上の責任はご自身にあります。',
      },
    ],
    labels: {
      parentCountry: '{country}の女性向け',
      baseCountry: '{country}のSigo',
      baseCity: '{city}のSigo',
      earn: 'Sigoで収入を得る',
      safety: 'セーフティセンター',
      privacy: 'プライバシーポリシー',
      childSafety: '子どもの安全',
      deleteAccount: 'アカウントを削除',
      openWeb: 'WebでSigoを開く',
      existingHub: '女性のための安全ガイド',
    },
    linksTitleCountry: '{country}の都市・収入・安全',
    linksTitleCity: '{country}の詳細と安全ガイド',
  },

  // --------------------------------------------------------------------- Korean
  ko: {
    suffix: 'yeoseong-sueik',
    defaultNote: '도시의 일상에 관한 간단한 인사가 대화를 시작하기에 충분합니다.',
    titleCountry: '{place} 여성을 위한 비공개 채팅·통화 수익 | Sigo',
    titleCity: '{place} 여성을 위한 비공개 채팅·통화 수익 | Sigo',
    shortTitleCountry: '{place} 여성 — Sigo',
    shortTitleCity: '{place} 여성 — Sigo',
    descCountry: '{place} 여성을 위한 Sigo: 공개 피드는 선택이고 비공개 채팅하고, 수락한 유료 통화로 수익을 얻으세요. 수익 배분 60%, 최소 $20 출금, KYC 필요. 18+.',
    shortDescCountry: '{place} 여성: 18+ 비공개 채팅, 공개 피드는 선택, 대략적 거리와 즉시 차단. 원하는 유료 통화로 수익을 얻을 기회도 있습니다.',
    descCity: '{city}, {country} 여성을 위한 Sigo: 가까운 성인과 비공개 채팅, 선택한 유료 통화로 수익. 수익 60%, 최소 $20, KYC 필요. 18+.',
    shortDescCity: '{city} 여성: 18+ 비공개 채팅과 유료 통화 수익. 공개 피드는 선택으로 대략적 거리 표시, 즉시 차단·신고 가능.',
    h1Country: '{country}에서 안전하게 대화하고 내 속도로 수익을 얻으세요.',
    h1City: '{city} 여성을 위한 비공개 채팅과 통화 수익.',
    introCountry: 'Sigo는 공개 무대가 아닌 비공개 대화를 위해 만든 18세 이상 앱입니다. {country}의 {cities} 같은 도시에서도 여성은 공개 피드는 선택으로 가까운 성인을 만나고, 정확한 위치를 비공개로 유지하며, 실제 돈이 될 수 있는 유료 통화를 수락할지 스스로 정할 수 있습니다. 경계와 속도, 가격은 직접 정하며 수익을 보장하지 않습니다.',
    introCity: '{city}, 특히 {areas} 주변에서 Sigo는 공개 피드나 팔로워 경쟁 없이 가까운 성인을 만날 비공개 공간을 제공합니다. {note} 노출과 위치는 직접 관리하며, 필요한 인증을 마치면 선택한 유료 통화로 수익을 얻을 수 있습니다.',
    sections: [
      {
        h: '공개 무대가 아닌 비공개 공간',
        p: 'Sigo에는 공개 피드도 팔로워 수치도 없습니다. {place}에서 프로필은 허용한 범위에서만 둘러보기에 표시되고 거리는 대략적으로만 표시되며 주소나 정확한 좌표는 공개되지 않습니다. 대화가 불편하면 답장을 멈추고 차단하거나 신고하세요. 차단 사실은 상대에게 알려지지 않습니다.',
      },
      {
        h: '{place}에서 수익이 생기는 방식',
        p: '다른 성인이 내가 수락한 유료 통화에 코인을 사용할 때만 수익이 기록됩니다. 분당 가격은 20~70코인 범위에서 설정하며 Sigo가 40%를 가져가고 나머지 60%는 별도 수익 지갑에 미국 달러로 기록됩니다. 다운로드와 가입은 무료입니다. 선물, 메시지, 온라인 시간은 수익이 되지 않습니다.',
      },
      {
        h: '꼭 알아야 할 출금 조건',
        p: '최소 출금액은 20달러입니다. 신원 확인(KYC)을 완료하고 {country}에서 지원되는 수령 방법을 추가해야 하며 방법과 국가별 지원 여부는 다릅니다. 수익은 요청 전 72시간 보류되고, 지급은 매주 월요일 주간 배치로 처리되며, 실제 송금이 완료된 뒤에만 지급 완료로 표시됩니다. 수익은 보장되지 않습니다.',
      },
      {
        h: '명확한 경계로 시작하세요',
        p: '보여줘도 편한 사진과 짧은 소개를 추가하고, 가능한 시간대를 고르며 {place}에서 감당할 수 있는 가격을 정하세요. 원하는 통화만 수락하고 필요할 때 언제든 통화를 끝낼 수 있습니다. Sigo는 18세 이상 성인용이며 위치는 선택 사항이고 대략적입니다. Sigo는 응급 서비스가 아닙니다.',
      },
    ],
    faqs: [
      {
        q: '{place}에서 Sigo는 무료인가요?',
        a: '네. Sigo 다운로드와 비공개 메시지는 무료입니다. 코인은 선택 사항이며 앱 안에서 App Store 또는 Google Play로만 구매합니다. 선택적 VIP 구독도 있습니다.',
      },
      {
        q: '여성은 Sigo에서 어떻게 수익을 얻나요?',
        a: '다른 성인이 수락한 유료 통화에 코인을 사용하고 필요한 인증을 마치면 수익이 기록됩니다. 가입비가 없고 초대나 온라인 시간에 대한 지급도 없습니다.',
      },
      {
        q: '{place}에서 수익이 보장되나요?',
        a: '아니요. 보장된 수익이나 약속된 최소 금액은 없습니다. 수익은 실제 통화 수요, 가능 시간, 분당 가격에 따라 달라지며 많은 계정이 적게 또는 전혀 벌지 못합니다.',
      },
      {
        q: '수익은 어떻게 출금하나요?',
        a: '20달러에 도달하고 신원 확인(KYC)과 지원되는 수령 방법을 추가하면 출금을 요청할 수 있습니다. 자금은 72시간 보류 후 검토되며 실제 송금 시 매주 월요일 주간 배치로 지급됩니다.',
      },
      {
        q: 'Sigo는 안전하고 성인 전용인가요?',
        a: 'Sigo는 18세 이상만 이용할 수 있습니다. 위치는 선택 사항이고 거리는 대략적이며, 통화는 두 성인이 동의할 때만 시작되고 누구든 차단·신고할 수 있습니다. 수익에 대한 세금 책임은 본인에게 있습니다.',
      },
    ],
    labels: {
      parentCountry: '{country} 여성',
      baseCountry: '{country}의 Sigo',
      baseCity: '{city}의 Sigo',
      earn: 'Sigo에서 수익 얻기',
      safety: '안전 센터',
      privacy: '개인정보 처리방침',
      childSafety: '아동 안전',
      deleteAccount: '내 계정 삭제',
      openWeb: '웹에서 Sigo 열기',
      existingHub: '여성을 위한 안전 가이드',
    },
    linksTitleCountry: '{country} 도시, 수익과 안전',
    linksTitleCity: '{country} 더 보기와 안전 가이드',
  },

  // ------------------------------------------------------------------- Chinese
  zh: {
    suffix: 'nvxing-shouru',
    defaultNote: '一句关于当地生活的简单问候，往往就足以开始交谈。',
    titleCountry: '{place}女性：私密聊天与通话收益 | Sigo',
    titleCity: '{place}女性：私密聊天与通话收益 | Sigo',
    shortTitleCountry: '{place}女性 — Sigo',
    shortTitleCity: '{place}女性 — Sigo',
    descCountry: '{place}女性使用Sigo：公开动态可选，私密聊天更安心；设定每分钟价格，接受付费通话即可获得收入，平台抽成40%，你保留60%，满20美元可申请提现并需完成身份验证。仅限18岁以上使用。',
    shortDescCountry: '{place}女性：18+私密聊天，公开动态可选，距离仅为大致显示，可即时屏蔽和举报；也可选择接受付费通话获取收入。',
    descCity: '{city}（{country}）女性使用Sigo：与附近成年人私密聊天，接受自己选择的付费通话获取收入。你保留60%，满20美元可提现，需完成身份验证。仅限18岁以上。',
    shortDescCity: '{city}女性：18+私密聊天与付费通话收益。公开动态可选，距离仅为大致显示，支持即时屏蔽与举报。',
    h1Country: '在{country}安全聊天，按自己的节奏获得收入。',
    h1City: '为{city}女性提供的私密聊天与通话收益。',
    introCountry: 'Sigo 是面向18岁以上成年人的私密聊天应用，而不是公开表演的舞台。在{country}，包括{cities}等城市，女性可以在公开动态可选的情况下认识附近成年人，隐藏精确位置，并自行决定是否接受可能带来真实收入的付费通话。边界、节奏和价格由你决定；这里不保证收入。',
    introCity: '在{city}，尤其是{areas}一带，Sigo为女性提供动态可选、没有粉丝竞赛的私密空间，认识附近成年人。{note} 你可以控制自己的可见范围和位置；完成所需验证后，可选择接受付费通话并获取收入。',
    sections: [
      {
        h: '私密空间，而非公开舞台',
        p: 'Sigo公开动态可选，也没有粉丝数。在{place}，你的资料只会按你的许可出现在发现中，附近距离只显示大致范围，绝不会显示地址或精确坐标。如果对话让你不舒服，可以停止回复、屏蔽或举报；对方不会收到被屏蔽通知。',
      },
      {
        h: '{place}的收益如何产生',
        p: '只有当另一位成年人使用金币拨打你接受的付费通话时，你才会产生收益。你可以在20至70金币范围内设定每分钟价格；Sigo收取40%，剩余60%以美元记入独立的收益钱包。下载和加入均免费。礼物、消息和在线时间不会产生收入。',
      },
      {
        h: '需要了解的提现条件',
        p: '最低提现金额为20美元。你必须完成身份验证（KYC）并添加{country}支持的收款方式；不同国家支持的方式和范围不同。收益在申请前需保留72小时，付款在每周一按批次处理，只有实际转账完成后申请才会标记为已支付。不保证收入。',
      },
      {
        h: '从清晰的边界开始',
        p: '添加你愿意分享的照片和简短介绍，选择可用时间，并在{place}设定能长期坚持的价格。只接受你愿意接听的电话，需要时随时结束通话。Sigo仅面向18岁以上成年人；位置为可选项且只显示大致范围，Sigo不是紧急服务机构。',
      },
    ],
    faqs: [
      {
        q: '{place}使用Sigo免费吗？',
        a: '免费。下载Sigo和发送私信均免费。金币为可选项，只能在应用内通过App Store或Google Play购买；也有可选的VIP订阅。',
      },
      {
        q: '女性在Sigo如何赚钱？',
        a: '当另一位成年人在你接受的付费通话上使用金币，并且你完成所需验证时，收益会记录下来。没有注册费，也没有邀请或在线时间报酬。',
      },
      {
        q: '{place}的收益有保证吗？',
        a: '没有。不保证收入，也没有承诺最低金额。收入取决于真实通话需求、可用时间和每分钟价格；许多账号收入很少或没有收入。',
      },
      {
        q: '如何提现收益？',
        a: '达到20美元后，完成身份验证（KYC）并添加支持的收款方式即可申请提现。资金保留72小时并审核，在每周一的批次中实际转账后支付。',
      },
      {
        q: 'Sigo安全吗？是否仅限成年人？',
        a: 'Sigo严格限18岁以上使用。位置可选择，距离为大致范围；通话仅在双方成年人同意后开始，你可以屏蔽或举报任何人。收益涉及的税务责任由你自行承担。',
      },
    ],
    labels: {
      parentCountry: '{country}女性',
      baseCountry: '{country}的Sigo',
      baseCity: '{city}的Sigo',
      earn: '在Sigo赚钱',
      safety: '安全中心',
      privacy: '隐私政策',
      childSafety: '儿童安全',
      deleteAccount: '删除我的账户',
      openWeb: '在网页打开Sigo',
      existingHub: '女性安全指南',
    },
    linksTitleCountry: '{country}城市、收益与安全',
    linksTitleCity: '{country}更多内容与安全指南',
  },

  // ------------------------------------------------------------------- Malay
  ms: {
    suffix: 'wanita-pendapatan',
    defaultNote: 'Sapaan mudah tentang kehidupan tempatan biasanya cukup untuk memulakan perbualan.',
    titleCountry: 'Wanita di {place}: sembang peribadi & pendapatan | Sigo',
    titleCity: 'Wanita di {place}: sembang peribadi & pendapatan | Sigo',
    shortTitleCountry: 'Wanita di {place} — Sigo',
    shortTitleCity: 'Wanita di {place} — Sigo',
    descCountry: 'Wanita di {place}: bersembang peribadi dengan suapan yang boleh dipilih dan jana pendapatan daripada panggilan berbayar yang anda terima. 60% untuk anda, minimum $20 dengan KYC. 18+.',
    shortDescCountry: 'Wanita di {place}: sembang peribadi 18+ dengan suapan yang boleh dipilih dan pendapatan daripada panggilan pilihan anda. Jarak anggaran dan sekatan segera.',
    descCity: 'Wanita di {city}, {country}: bersembang peribadi dengan orang dewasa berdekatan dan jana pendapatan daripada panggilan pilihan anda. 60% untuk anda, $20 minimum, KYC. 18+.',
    shortDescCity: 'Wanita di {city}: sembang peribadi 18+ dengan orang dewasa berdekatan dan pendapatan panggilan berbayar. Tanpa suapan awam, jarak anggaran, sekatan segera.',
    h1Country: 'Bersembang dengan selamat dan jana pendapatan ikut rentak anda di {country}.',
    h1City: 'Sembang peribadi dan pendapatan panggilan untuk wanita di {city}.',
    introCountry: 'Sigo ialah aplikasi 18+ untuk perbualan peribadi, bukan pentas awam. Di {country}, termasuk bandar seperti {cities}, wanita boleh bertemu orang dewasa berdekatan dengan suapan yang boleh dipilih, menyimpan lokasi tepat secara peribadi dan memilih sama ada menerima panggilan berbayar yang boleh menjana wang sebenar. Anda menetapkan sempadan, rentak dan harga; tiada jaminan pendapatan di sini.',
    introCity: 'Di {city}, terutamanya sekitar {areas}, Sigo memberi wanita ruang peribadi untuk bertemu orang dewasa berdekatan dengan suapan yang boleh dipilih atau perlumbaan pengikut. {note} Anda mengawal keterlihatan dan lokasi sendiri, dan boleh menjana pendapatan daripada panggilan berbayar yang anda pilih terima selepas pengesahan yang diperlukan.',
    sections: [
      {
        h: 'Ruang peribadi, bukan pentas awam',
        p: 'Sigo suapan adalah pilihan dan tiada kiraan pengikut. Di {place}, profil anda muncul dalam penerokaan hanya seperti yang anda benarkan, dan jarak kekal anggaran — bukan alamat atau koordinat tepat anda. Jika perbualan tidak selesa, berhenti membalas, sekat atau laporkan; orang lain tidak diberitahu bahawa anda menyekatnya.',
      },
      {
        h: 'Cara pendapatan berfungsi di {place}',
        p: 'Anda hanya memperoleh pendapatan apabila orang dewasa lain membelanjakan coins untuk panggilan berbayar yang anda terima. Anda menetapkan harga seminit dalam julat 20–70 coins; Sigo mengambil 40% dan baki 60% direkodkan untuk anda dalam dolar AS di dompet pendapatan berasingan. Muat turun dan menyertai adalah percuma. Hadiah, mesej dan masa dalam talian tidak menghasilkan wang.',
      },
      {
        h: 'Syarat pengeluaran yang perlu diketahui',
        p: 'Pengeluaran minimum ialah $20. Anda perlu melengkapkan pengesahan identiti (KYC) dan menambah kaedah pembayaran yang disokong di {country}; kaedah dan ketersediaan berbeza mengikut negara. Pendapatan ditahan 72 jam sebelum diminta, pembayaran diproses dalam kelompok mingguan pada hari Isnin, dan permintaan ditanda dibayar hanya selepas pemindahan benar-benar dibuat. Tiada jaminan pendapatan.',
      },
      {
        h: 'Mulakan dengan sempadan yang jelas',
        p: 'Tambah foto dan bio ringkas yang anda selesa kongsikan, pilih masa anda tersedia dan tetapkan harga yang mampu anda kekalkan di {place}. Terima hanya panggilan yang anda mahu dan tamatkan panggilan bila-bila masa perlu. Sigo untuk dewasa 18+; lokasi pilihan dan anggaran, dan Sigo bukan perkhidmatan kecemasan.',
      },
    ],
    faqs: [
      {
        q: 'Adakah Sigo percuma di {place}?',
        a: 'Ya. Memuat turun Sigo dan menghantar mesej peribadi adalah percuma. Coins adalah pilihan dan dibeli hanya dalam aplikasi melalui App Store atau Google Play; langganan VIP pilihan juga tersedia.',
      },
      {
        q: 'Bagaimana wanita menjana wang di Sigo?',
        a: 'Anda memperoleh pendapatan apabila orang dewasa lain membelanjakan coins untuk panggilan berbayar yang anda terima dan anda melengkapkan pengesahan yang diperlukan. Tiada yuran pendaftaran dan tiada bayaran untuk jemputan atau masa dalam talian.',
      },
      {
        q: 'Adakah pendapatan dijamin di {place}?',
        a: 'Tidak. Tiada jaminan pendapatan atau minimum yang dijanjikan. Pendapatan bergantung pada permintaan panggilan sebenar, ketersediaan anda dan harga seminit; banyak akaun memperoleh sedikit atau tiada.',
      },
      {
        q: 'Bagaimana saya boleh mengeluarkan pendapatan?',
        a: 'Anda boleh meminta pengeluaran setelah mencapai $20, mengesahkan identiti (KYC) dan menambah kaedah pembayaran yang disokong. Dana ditahan 72 jam, disemak dan dibayar dalam kelompok mingguan pada hari Isnin apabila pemindahan dibuat.',
      },
      {
        q: 'Adakah Sigo selamat dan hanya untuk dewasa?',
        a: 'Sigo hanya untuk 18+. Lokasi pilihan dan jarak anggaran, panggilan bermula hanya dengan persetujuan kedua-dua dewasa dan anda boleh menyekat atau melaporkan sesiapa sahaja. Tanggungjawab cukai atas pendapatan adalah di pihak anda.',
      },
    ],
    labels: {
      parentCountry: 'Wanita di {country}',
      baseCountry: 'Sigo di {country}',
      baseCity: 'Sigo di {city}',
      earn: 'Menjana pendapatan di Sigo',
      safety: 'Pusat Keselamatan',
      privacy: 'Dasar Privasi',
      childSafety: 'Keselamatan Kanak-kanak',
      deleteAccount: 'Padam akaun saya',
      openWeb: 'Buka Sigo di web',
      existingHub: 'Panduan keselamatan untuk wanita',
    },
    linksTitleCountry: 'Bandar di {country}, pendapatan dan keselamatan',
    linksTitleCity: 'Lebih banyak tentang {country} dan panduan keselamatan',
  },

  // ------------------------------------------------------------------ Persian
  fa: {
    suffix: 'zanan-daramad',
    defaultNote: 'یک سلام ساده و پرسش درباره زندگی محلی معمولاً برای شروع گفتگو کافی است.',
    titleCountry: 'زنان {place}: چت خصوصی و درآمد تماس | Sigo',
    titleCity: 'زنان {place}: چت خصوصی و درآمد تماس | Sigo',
    shortTitleCountry: 'زنان {place} — Sigo',
    shortTitleCity: 'زنان {place} — Sigo',
    descCountry: 'زنان {place} در Sigo: چت خصوصی فید عمومی اختیاری و درآمد از تماس‌های پرداختی که می‌پذیرید. سهم ۶۰٪ شما، حداقل برداشت ۷۵ دلار با KYC. ویژه ۱۸+.',
    shortDescCountry: 'زنان {place}: چت خصوصی ۱۸+ با فید اختیاری، فاصله تقریبی و مسدودسازی فوری؛ امکان درآمد از تماس‌های پرداختی به انتخاب شما.',
    descCity: 'زنان {city}، {country} در Sigo: چت خصوصی با بزرگسالان نزدیک و درآمد از تماس‌های پرداختی که انتخاب می‌کنید. سهم ۶۰٪، حداقل ۷۵ دلار با KYC. ۱۸+.',
    shortDescCity: 'زنان {city}: چت خصوصی ۱۸+ با بزرگسالان نزدیک و درآمد از تماس‌های پرداختی. فید عمومی اختیاری، فاصله تقریبی و مسدودسازی فوری.',
    h1Country: 'در {country} امن گفتگو کنید و با سرعت خودتان درآمد داشته باشید.',
    h1City: 'چت خصوصی و درآمد تماس برای زنان {city}.',
    introCountry: 'Sigo اپلیکیشنی برای بزرگسالان ۱۸ سال به بالاست که برای گفتگوی خصوصی ساخته شده، نه صحنه عمومی. در {country} و شهرهایی مانند {cities}، زنان می‌توانند فید عمومی اختیاری با بزرگسالان نزدیک آشنا شوند، موقعیت دقیق خود را خصوصی نگه دارند و خودشان تصمیم بگیرند تماس‌های پرداختی را بپذیرند یا نه؛ تماس‌هایی که می‌توانند درآمد واقعی بسازند. مرزها، سرعت و قیمت را شما تعیین می‌کنید؛ هیچ تضمینی برای درآمد وجود ندارد.',
    introCity: 'در {city}، به‌ویژه اطراف {areas}، Sigo فضایی خصوصی برای زنان فراهم می‌کند تا فید عمومی اختیاری و رقابت دنبال‌کننده با بزرگسالان نزدیک آشنا شوند. {note} نمایانی و موقعیت را خودتان کنترل می‌کنید و پس از تأیید لازم می‌توانید از تماس‌های پرداختی مورد قبول خود درآمد کسب کنید.',
    sections: [
      {
        h: 'فضای خصوصی، نه صحنه عمومی',
        p: 'Sigo فید عمومی و شمار دنبال‌کننده ندارد. در {place} پروفایل شما فقط به اندازه مجوزی که می‌دهید در کاوش دیده می‌شود و فاصله‌ها تقریبی می‌مانند — هرگز نشانی یا مختصات دقیق شما نمایش داده نمی‌شود. اگر گفتگویی ناخوشایند بود، پاسخ دهید نه، مسدود یا گزارش کنید؛ به طرف مقابل اطلاع داده نمی‌شود که مسدود شده است.',
      },
      {
        h: 'درآمد در {place} چگونه کار می‌کند',
        p: 'شما فقط زمانی درآمد دارید که بزرگسال دیگری روی تماس پرداختی که می‌پذیرید سکه خرج کند. قیمت هر دقیقه را در بازه ۲۰ تا ۷۰ سکه تعیین می‌کنید؛ Sigo ۴۰٪ برمی‌دارد و ۶۰٪ باقی‌مانده به دلار آمریکا در کیف درآمد جداگانه برای شما ثبت می‌شود. دانلود و عضویت رایگان است. هدیه، پیام و زمان آنلاین درآمد نمی‌سازند.',
      },
      {
        h: 'شرایط برداشت که باید بدانید',
        p: 'حداقل برداشت ۷۵ دلار است. باید احراز هویت (KYC) را کامل کنید و روش دریافت پشتیبانی‌شده در {country} را اضافه کنید؛ روش‌ها و پوشش کشورها متفاوت است. درآمد پیش از درخواست ۷۲ ساعت نگه داشته می‌شود، پرداخت‌ها در دسته ماهانه روز پنجم انجام می‌شود و درخواست فقط پس از انتقال واقعی پرداخت‌شده علامت می‌خورد. درآمد تضمینی نیست.',
      },
      {
        h: 'با مرزهای روشن شروع کنید',
        p: 'عکس و معرفی کوتاهی که با آن راحتید اضافه کنید، زمان‌های دسترسی خود را انتخاب کنید و در {place} قیمتی بگذارید که بتوانید حفظ کنید. فقط تماس‌هایی را بپذیرید که می‌خواهید و هر زمان لازم شد آن را پایان دهید. Sigo برای بزرگسالان ۱۸ سال به بالاست؛ موقعیت اختیاری و تقریبی است و Sigo سرویس اضطراری نیست.',
      },
    ],
    faqs: [
      {
        q: 'آیا Sigo در {place} رایگان است؟',
        a: 'بله. دانلود Sigo و ارسال پیام خصوصی رایگان است. سکه‌ها اختیاری‌اند و فقط داخل برنامه از App Store یا Google Play خریداری می‌شوند؛ اشتراک VIP اختیاری نیز وجود دارد.',
      },
      {
        q: 'زنان در Sigo چگونه پول درمی‌آورند؟',
        a: 'وقتی بزرگسال دیگری روی تماس پرداختی مورد قبول شما سکه خرج کند و تأیید لازم را انجام دهید، درآمد ثبت می‌شود. هزینه ثبت‌نام و پرداختی برای دعوت یا زمان آنلاین وجود ندارد.',
      },
      {
        q: 'آیا درآمد در {place} تضمینی است؟',
        a: 'خیر. درآمد تضمینی یا حداقل وعده‌داده‌شده وجود ندارد. درآمد به تقاضای واقعی تماس، زمان دسترسی و قیمت هر دقیقه بستگی دارد؛ بسیاری از حساب‌ها کم یا هیچ درآمدی ندارند.',
      },
      {
        q: 'چگونه درآمدم را برداشت کنم؟',
        a: 'با رسیدن به ۷۵ دلار، احراز هویت (KYC) و افزودن روش دریافت پشتیبانی‌شده می‌توانید درخواست برداشت دهید. وجوه ۷۲ ساعت نگه داشته و بررسی می‌شود و هنگام انتقال در دسته ماهانه روز پنجم پرداخت می‌شود.',
      },
      {
        q: 'آیا Sigo امن است و فقط برای بزرگسالان؟',
        a: 'Sigo فقط برای ۱۸ سال به بالاست. موقعیت اختیاری و فاصله‌ها تقریبی است، تماس فقط با رضایت دو بزرگسال شروع می‌شود و می‌توانید هر کسی را مسدود یا گزارش کنید. مسئولیت مالیاتی درآمد با خودتان است.',
      },
    ],
    labels: {
      parentCountry: 'زنان {country}',
      baseCountry: 'Sigo در {country}',
      baseCity: 'Sigo در {city}',
      earn: 'درآمد در Sigo',
      safety: 'مرکز امنیت',
      privacy: 'سیاست حفظ حریم خصوصی',
      childSafety: 'امنیت کودکان',
      deleteAccount: 'حذف حساب من',
      openWeb: 'باز کردن Sigo در وب',
      existingHub: 'راهنمای امنیت برای زنان',
    },
    linksTitleCountry: 'شهرهای {country}، درآمد و امنیت',
    linksTitleCity: 'بیشتر درباره {country} و راهنماهای امنیت',
  },
};

// ---------------------------------------------------------------------------
// Priority English/French variants for Arabic-first markets
// ---------------------------------------------------------------------------

const PRIORITY_MARKETS = {
  morocco: {
    slugs: { en: 'morocco', fr: 'maroc' },
    existingFrHub: '/fr/maroc-rencontres-securisees/',
    names: { en: 'Morocco', fr: 'Maroc' },
    cities: [
      ['casablanca', 'Casablanca', 'Casablanca', 'Maarif, Anfa, Ain Diab'],
      ['rabat', 'Rabat', 'Rabat', 'Agdal, Hassan, Hay Riad'],
      ['marrakech', 'Marrakech', 'Marrakech', 'Gueliz, Medina, Hivernage'],
      ['tangier', 'Tangier', 'Tanger', 'Malabata, Marshan, City Center'],
      ['agadir', 'Agadir', 'Agadir', 'Marina, Talborjt, Founty'],
      ['fes', 'Fes', 'Fès', 'Medina, Ville Nouvelle, Atlas'],
      ['meknes', 'Meknes', 'Meknès', 'Hamria, Ville Nouvelle, Agdal'],
      ['oujda', 'Oujda', 'Oujda', 'City Center, Sidi Yahya, Hay Al Qods'],
      ['kenitra', 'Kenitra', 'Kénitra', 'Maamora, City Center, Val Fleuri'],
      ['tetouan', 'Tetouan', 'Tétouan', 'Medina, Martil Road, Mhannech'],
    ],
  },
  egypt: {
    slugs: { en: 'egypt', fr: 'egypte' },
    existingFrHub: null,
    names: { en: 'Egypt', fr: 'Égypte' },
    cities: [
      ['cairo', 'Cairo', 'Le Caire', 'Zamalek, Maadi, Nasr City'],
      ['alexandria', 'Alexandria', 'Alexandrie', 'Stanley, Smouha, Corniche'],
      ['giza', 'Giza', 'Gizeh', 'Dokki, Mohandessin, Haram'],
      ['mansoura', 'Mansoura', 'Mansourah', 'City Center, Toriel, University District'],
      ['aswan', 'Aswan', 'Assouan', 'Corniche, Nubian Side, City Center'],
      ['luxor', 'Luxor', 'Louxor', 'Corniche, West Bank, City Center'],
      ['port-said', 'Port Said', 'Port-Saïd', 'Corniche, Sheraton, El Manakh'],
      ['suez', 'Suez', 'Suez', 'Corniche, Arbaeen, Faisal'],
      ['ismailia', 'Ismailia', 'Ismaïlia', 'Corniche, Hay Salam, City Center'],
      ['tanta', 'Tanta', 'Tanta', 'City Center, Saeed, El Geish'],
    ],
  },
  syria: {
    slugs: { en: 'syria', fr: 'syrie' },
    existingFrHub: null,
    names: { en: 'Syria', fr: 'Syrie' },
    cities: [
      ['damascus', 'Damascus', 'Damas', 'Mazzeh, Kafr Sousa, Shaalan'],
      ['aleppo', 'Aleppo', 'Alep', 'New Aleppo, Aziziyeh, Old City'],
      ['homs', 'Homs', 'Homs', 'Inshaat, Wadi, Old City'],
      ['latakia', 'Latakia', 'Lattaquié', 'Corniche, Zeraa, Blue Beach'],
      ['hama', 'Hama', 'Hama', 'City Center, Al-Jamia, Al-Mreza'],
      ['tartus', 'Tartus', 'Tartous', 'Corniche, Al-Rimal, New Town'],
      ['deir-ez-zor', 'Deir ez-Zor', 'Deir ez-Zor', 'City Center, Corniche, Al-Jura'],
      ['raqqa', 'Raqqa', 'Raqqa', 'City Center, Al-Mansour, Al-Rashid'],
      ['idlib', 'Idlib', 'Idlib', 'City Center, Al-Thawra, Al-Qusour'],
      ['daraa', 'Daraa', 'Deraa', 'City Center, Al-Sahari, Al-Matar'],
    ],
  },
  lebanon: {
    slugs: { en: 'lebanon', fr: 'liban' },
    existingFrHub: null,
    names: { en: 'Lebanon', fr: 'Liban' },
    cities: [
      ['beirut', 'Beirut', 'Beyrouth', 'Hamra, Achrafieh, Verdun'],
      ['tripoli', 'Tripoli', 'Tripoli', 'El Mina, Azmi, Old Souk'],
      ['sidon', 'Sidon', 'Saïda', 'Old Souk, Abra, Haret Saida'],
      ['tyre', 'Tyre', 'Tyr', 'Corniche, Ras el-Ain, Abbassiyeh'],
      ['zahle', 'Zahle', 'Zahlé', 'Berdawni, Maallaka, Karak'],
    ],
  },
};

// ---------------------------------------------------------------------------
// Builders
// ---------------------------------------------------------------------------

function charWidth(char) {
  return /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/.test(char) ? 2 : 1;
}

function displayWidth(text) {
  let width = 0;
  for (const char of text) width += charWidth(char);
  return width;
}

function fill(text, vars) {
  return String(text).replace(/\{(\w+)\}/g, (_, key) => (vars[key] === undefined ? '' : String(vars[key])));
}

function truncateToFit(text, maxLen, maxWidth) {
  let out = '';
  let width = 0;
  for (const char of text) {
    const w = charWidth(char);
    if (out.length + 1 > maxLen || width + w > maxWidth) break;
    out += char;
    width += w;
  }
  return out.trimEnd();
}

function buildDescription(cfg, candidates, suffix) {
  for (const text of candidates) {
    const len = text.length;
    const width = displayWidth(text);
    if (len >= 80 && len <= 185 && width >= 70 && width <= 190) return text;
  }
  for (const raw of candidates) {
    let text = raw;
    if (text.length > 185 || displayWidth(text) > 190) {
      text = truncateToFit(text, 185, 190);
      const cut = Math.max(text.lastIndexOf(' '), text.lastIndexOf('،'), text.lastIndexOf('。'), text.lastIndexOf('؟'));
      if (cut > text.length * 0.7) text = text.slice(0, cut).trimEnd();
    }
    if (text.length < 80) {
      let padded = text;
      for (let i = 0; i < 6 && padded.length < 80; i += 1) padded += suffix;
      text = padded;
    }
    const len = text.length;
    const width = displayWidth(text);
    if (len >= 80 && len <= 185 && width >= 70 && width <= 190) return text;
  }
  throw new Error(`Unable to fit description: ${candidates[0]}`);
}

function makeTitle(cfg, kind, places, vars, usedTitles) {
  const templates =
    kind === 'country'
      ? [cfg.titleCountry, cfg.shortTitleCountry]
      : [cfg.titleCity, cfg.shortTitleCity];
  for (const template of templates) {
    for (const place of places) {
      const title = fill(template, { ...vars, place }).trim();
      if (title.length > 80 || displayWidth(title) > 80) continue;
      const key = title.toLowerCase();
      if (usedTitles.has(key)) continue;
      usedTitles.add(key);
      return title;
    }
  }
  const basePlace = places[places.length - 1];
  const fallback = `${basePlace} — Sigo`.trim();
  if (fallback.length <= 80 && displayWidth(fallback) <= 80 && !usedTitles.has(fallback.toLowerCase())) {
    usedTitles.add(fallback.toLowerCase());
    return fallback;
  }
  throw new Error(`Unable to choose unique title for ${basePlace}`);
}

function safetyPathFor(language) {
  const page = HELP_LANDINGS.find((item) => item.language === language && item.topic === 'safetyCenter');
  return page ? `/${language}/${page.slug}/` : null;
}

function womenEarnPathFor(language) {
  const page = WOMEN_EARN_LANDINGS.find((item) => item.language === language);
  return page ? `/${language}/${page.slug}/` : null;
}

function dedupeLinks(links, selfPath) {
  const seen = new Set();
  const out = [];
  for (const item of links) {
    if (!item || !item.href || item.href === selfPath || seen.has(item.href)) continue;
    seen.add(item.href);
    out.push(item);
  }
  return out;
}

function buildGroups() {
  const groups = [];
  for (const country of COUNTRIES) {
    const cities = CITIES.filter((city) => city.countryKey === country.key);
    groups.push({
      cluster: country.cluster,
      language: country.language,
      countryName: country.name,
      countrySlug: country.slug,
      baseCountryPath: `/${country.language}/${country.slug}/`,
      existingHubPath: null,
      cities: cities.map((city) => ({
        key: city.slug,
        cityKey: city.cityKey,
        name: city.name,
        areas: city.areas,
        note: city.note,
        basePath: `/${city.language}/${city.countrySlug}/${city.slug}/`,
      })),
    });
  }
  for (const [cluster, market] of Object.entries(PRIORITY_MARKETS)) {
    for (const language of ['en', 'fr']) {
      groups.push({
        cluster,
        language,
        countryName: market.names[language],
        countrySlug: market.slugs[language],
        baseCountryPath: null,
        existingHubPath: language === 'fr' ? market.existingFrHub : null,
        cities: market.cities.map(([slug, enName, frName, areas]) => {
          const baseCity = CITIES.find((city) => city.countryCluster === cluster && city.slug === slug);
          return {
            key: slug,
            cityKey: baseCity ? baseCity.cityKey : `${cluster}-${slug}`,
            name: language === 'en' ? enName : frName,
            areas,
            note: null,
            basePath: null,
          };
        }),
      });
    }
  }
  return groups;
}

const LIST_SEP = {
  ar: '، ',
  fa: '، ',
  zh: '、',
  ja: '・',
  ko: ', ',
  th: ', ',
};

function sectionVars(group, city) {
  const sep = LIST_SEP[group.language] || ', ';
  return {
    place: city ? city.name : group.countryName,
    city: city ? city.name : group.countryName,
    country: group.countryName,
    areas: city ? city.areas : '',
    note: city ? city.note || COPY[group.language].defaultNote : '',
    cities: group.cities
      .slice(0, 3)
      .map((item) => item.name)
      .join(sep),
  };
}

const VE_SAFETY_CITY_SLUGS = {
  caracas: 'caracas-mujeres',
  maracaibo: 'maracaibo-mujeres',
  valencia: 'valencia-venezuela-mujeres',
};

const VE_COUNTRY_EXTRAS = [
  { href: '/es/venezuela-mujeres/', label: 'Mujeres en Venezuela: chat privado y ganancias' },
  { href: '/es/ganar-dinero-desde-casa-venezuela-mujeres/', label: 'Ganar dinero desde casa en Venezuela' },
  { href: '/es/trabajar-desde-casa-venezuela-mujeres/', label: 'Trabajar desde casa paso a paso' },
  { href: '/es/videollamadas-pagadas-venezuela-mujeres/', label: 'Videollamadas pagadas' },
  { href: '/es/retiro-ganancias-venezuela-mujeres/', label: 'Retirar por transferencia o cripto (USDT o USDC)' },
  { href: '/es/venezuela-mujeres-ganancias/', label: 'Ganancias para mujeres en Venezuela' },
];

const VE_QUICK_FACTS = [
  '60 % para ti',
  'Pago por transferencia o cripto (USDT o USDC)',
  'Retiro desde 20 USD con KYC',
  'Feed opcional',
  'Solo adultos 18+',
];

const VE_STEPS = [
  {
    h: 'Descarga Sigo gratis',
    p: 'Instálala desde App Store o Google Play, o abre la versión web. Crear tu perfil no cuesta nada y las monedas para regalos son opcionales.',
  },
  {
    h: 'Activa llamadas pagadas y pon tu precio',
    p: 'Fija tu tarifa por minuto entre 20 y 70 coins. Tú decides cuándo conectarte y qué llamadas aceptas; la cámara es opcional.',
  },
  {
    h: 'Verifica tu identidad y solicita el retiro',
    p: 'Al llegar a 20 USD completa el KYC y elige transferencia bancaria o cripto (USDT o USDC). Las ganancias se retienen 72 horas.',
  },
  {
    h: 'Cobra en el lote semanal del lunes',
    p: 'Los pagos se procesan el lunes y solo se marcan como pagados cuando se realizan de verdad. Los ingresos no están garantizados.',
  },
];

function buildLandingCards() {
  const usedTitles = new Set();
  const pages = [];
  const groups = buildGroups();
  const descriptions = {};
  for (const group of groups) {
    const cfg = COPY[group.language];
    if (!cfg) throw new Error(`Missing women world copy for ${group.language}`);
    if (!descriptions[group.language]) {
      const suffix =
        group.language === 'zh'
          ? ' Sigo 18+。'
          : group.language === 'ja'
            ? ' Sigo 18+。'
            : group.language === 'ko'
              ? ' Sigo 18+.'
              : group.language === 'ar'
                ? ' Sigo 18+.'
                : ' Sigo 18+.';
      descriptions[group.language] = suffix;
    }
    const descSuffix = descriptions[group.language];
    const lang = getLanguage(group.language);
    const earnPath = `/${group.language}/${lang.slugs.earn}/`;
    const earnWomenPath = womenEarnPathFor(group.language);
    const safetyPath = safetyPathFor(group.language);
    const isVe = group.language === 'es' && group.cluster === 'venezuela';
    const legalLinks = [
      cfg.labels.safety && safetyPath ? { href: safetyPath, label: cfg.labels.safety } : null,
      { href: '/legal/privacy', label: cfg.labels.privacy },
      { href: '/legal/child-safety', label: cfg.labels.childSafety },
      { href: '/legal/delete-account', label: cfg.labels.deleteAccount },
      { href: '/app/', label: cfg.labels.openWeb },
    ];

    // Country page
    const countrySlug = `${group.countrySlug}-${cfg.suffix}`;
    const countryPath = `/${group.language}/${countrySlug}/`;
    const countryTitle = makeTitle(
      cfg,
      'country',
      [group.countryName],
      { country: group.countryName, city: group.countryName },
      usedTitles,
    );
    const countryDesc = buildDescription(
      cfg,
      [
        fill(cfg.descCountry, { place: group.countryName, country: group.countryName }),
        fill(cfg.shortDescCountry, { place: group.countryName, country: group.countryName }),
      ],
      descSuffix,
    );
    const countryVars = sectionVars(group, null);
    const countryIntro = fill(cfg.introCountry, countryVars);
    const countryLinks = dedupeLinks(
      [
        group.baseCountryPath
          ? { href: group.baseCountryPath, label: fill(cfg.labels.baseCountry, countryVars) }
          : group.existingHubPath
            ? { href: group.existingHubPath, label: cfg.labels.existingHub }
            : null,
        // Every city in the group is listed: the country page doubles as the
        // index of its province guides, so none of them is an orphan URL in the
        // sitemap (Turkey alone has 81 provinces).
        ...group.cities.map((city) => ({
          href: `/${group.language}/${group.countrySlug}-${city.key}-${cfg.suffix}/`,
          label: city.name,
        })),
        ...(isVe ? VE_COUNTRY_EXTRAS : []),
        earnWomenPath ? { href: earnWomenPath, label: cfg.labels.earn } : { href: earnPath, label: cfg.labels.earn },
        ...legalLinks,
      ],
      countryPath,
    );
    pages.push({
      key: `women-world-${group.language}-${group.countrySlug}`,
      language: group.language,
      topic: `women-world-${group.cluster}`,
      slug: countrySlug,
      meta: { title: countryTitle, description: countryDesc },
      h1: fill(cfg.h1Country, countryVars),
      intro: countryIntro,
      sections: cfg.sections.map((section) => ({
        h: fill(section.h, countryVars),
        p: fill(section.p, countryVars),
      })),
      faqs: cfg.faqs.map((faq) => ({
        q: fill(faq.q, countryVars),
        a: fill(faq.a, countryVars),
      })),
      links: countryLinks,
      linksTitle: fill(cfg.linksTitleCountry, countryVars),
      ...(isVe
        ? {
            quickFacts: VE_QUICK_FACTS,
            calculator: VE_EARN_CALCULATOR,
            share: {
              label: 'Compartir esta oportunidad por WhatsApp',
              text: 'Mujeres en Venezuela: chat privado y llamadas pagadas que tú aceptas en Sigo. 60 % para ti y pagos por transferencia bancaria o cripto (USDT o USDC).',
            },
            stepsKicker: 'Empieza hoy',
            stepsTitle: 'Cómo ganar dinero desde casa en Venezuela',
            steps: VE_STEPS,
          }
        : {}),
      updated: UPDATED,
    });

    // City pages
    for (const city of group.cities) {
      const cityVars = sectionVars(group, city);
      const citySlug = `${group.countrySlug}-${city.key}-${cfg.suffix}`;
      const cityPath = `/${group.language}/${citySlug}/`;
      const cityTitle = makeTitle(
        cfg,
        'city',
        [city.name, `${city.name}, ${group.countryName}`],
        {
          place: city.name,
          city: city.name,
          country: group.countryName,
        },
        usedTitles,
      );
      const cityDesc = buildDescription(
        cfg,
        [
          fill(cfg.descCity, { ...cityVars, place: city.name }),
          fill(cfg.shortDescCity, { ...cityVars, place: city.name }),
        ],
        descSuffix,
      );
      // Sibling cities are a rotating window instead of the first N of the
      // country: taking a fixed prefix left every province outside the top ten
      // with a single inbound link, which is how the Turkish earn pages ended up
      // "Crawled – currently not indexed". Ten neighbours keeps the cluster
      // inside one country while every page both sends and receives links.
      const others = group.cities.filter((item) => item.key !== city.key);
      const ownIndex = group.cities.findIndex((item) => item.key === city.key);
      const siblingCities = [];
      for (let step = 0; step < Math.min(10, others.length); step += 1) {
        const candidate = others[(ownIndex + step) % others.length];
        if (candidate && !siblingCities.some((item) => item.key === candidate.key)) siblingCities.push(candidate);
      }
      const cityLinks = dedupeLinks(
        [
          {
            href: countryPath,
            label: fill(cfg.labels.parentCountry, { ...cityVars, country: group.countryName }),
          },
          city.basePath
            ? { href: city.basePath, label: fill(cfg.labels.baseCity, cityVars) }
            : group.existingHubPath
              ? { href: group.existingHubPath, label: cfg.labels.existingHub }
              : null,
          ...siblingCities.map((item) => ({
            href: `/${group.language}/${group.countrySlug}-${item.key}-${cfg.suffix}/`,
            label: item.name,
          })),
          ...(isVe
            ? [
                {
                  href: `/es/${VE_SAFETY_CITY_SLUGS[city.key] || `${city.key}-mujeres`}/`,
                  label: `Guía de seguridad en ${city.name}`,
                },
                { href: '/es/venezuela-mujeres/', label: 'Mujeres en Venezuela: chat privado y ganancias' },
                { href: '/es/ganar-dinero-desde-casa-venezuela-mujeres/', label: 'Ganar dinero desde casa en Venezuela' },
                { href: '/es/retiro-ganancias-venezuela-mujeres/', label: 'Retirar por transferencia o cripto (USDT o USDC)' },
              ]
            : []),
          earnWomenPath ? { href: earnWomenPath, label: cfg.labels.earn } : { href: earnPath, label: cfg.labels.earn },
          ...legalLinks,
        ],
        cityPath,
      );
      pages.push({
        key: `women-world-${group.language}-${group.countrySlug}-${city.key}`,
        language: group.language,
        topic: `women-world-${city.cityKey}`,
        slug: citySlug,
        meta: { title: cityTitle, description: cityDesc },
        h1: fill(cfg.h1City, cityVars),
        intro: fill(cfg.introCity, cityVars),
        sections: cfg.sections.map((section) => ({
          h: fill(section.h, cityVars),
          p: fill(section.p, cityVars),
        })),
        faqs: cfg.faqs.map((faq) => ({
          q: fill(faq.q, cityVars),
          a: fill(faq.a, cityVars),
        })),
        links: cityLinks,
        linksTitle: fill(cfg.linksTitleCity, cityVars),
        ...(isVe
          ? {
              quickFacts: VE_QUICK_FACTS,
              calculator: VE_EARN_CALCULATOR,
              share: {
                label: 'Compartir esta oportunidad por WhatsApp',
                text: `Mujeres en ${city.name}: chat privado y llamadas pagadas que tú aceptas en Sigo. 60 % para ti y pagos por transferencia bancaria o cripto (USDT o USDC).`,
              },
            }
          : {}),
        updated: UPDATED,
      });
    }
  }
  return pages;
}

export const WOMEN_WORLD_LANDINGS = buildLandingCards();

export const WOMEN_WORLD_LANDING_TOPICS = [...new Set(WOMEN_WORLD_LANDINGS.map((page) => page.topic))];
