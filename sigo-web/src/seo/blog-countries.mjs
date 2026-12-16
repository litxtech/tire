// Country-specific editorial guides generated from the same country/city data
// that powers the country and city landing pages. Two articles per country,
// written in that country page's language, each linking back to its hub.
import { COUNTRIES } from './countries.mjs';
import { citiesForCountry, cityPath } from './cities.mjs';

const SUFFIX = {
  tr: { guide: 'ulke-rehberi', local: 'guvenli-tanisna' },
  en: { guide: 'country-guide', local: 'safe-meeting' },
  es: { guide: 'guia-del-pais', local: 'conocer-seguro' },
  ar: { guide: 'dalil-al-balad', local: 'liqa-amin' },
  fil: { guide: 'gabay-sa-bansa', local: 'ligtas-na-pagkikita' },
  pt: { guide: 'guia-do-pais', local: 'encontro-seguro' },
  hi: { guide: 'desh-guide', local: 'surakshit-milan' },
};

const T = {
  tr: {
    guide: (c, cities) => ({
      title: `Sigo ${c.name} rehberi: güvenli sohbet ve tanışma`,
      description: `${c.name} için Sigo rehberi: yakınındaki yetişkinlerle özel sohbet, mesaj çevirisi, güvenli tanışma ve yalnızca karşılıklı rızayla görüntülü arama ipuçları.`,
      h1: `${c.name} için Sigo sohbet rehberi.`,
      intro: `${c.name} içinde ${cities[0].name}, ${cities[1].name} ve ${cities[2].name} gibi şehirlerde insanlarla tanışırken işe yarayan temel alışkanlıkları tek sayfada topladık.`,
      sections: [
        {
          h: 'Yakınlığı kullan, adresini paylaşma',
          p: `${cities[0].name} çevresinde ${cities[0].areas} gibi bölgeler öne çıkar. ${cities[0].note} Sigo yaklaşık mesafe gösterir; mahalle veya sokak adresini paylaşmak zorunda değilsin.`,
        },
        {
          h: 'İlk mesajı yerelleştir',
          p: `${cities[1].name} için "${cities[1].note}" gibi günlük detaylar sohbet başlatmayı kolaylaştırır. Kısa, somut ve tek soru içeren bir mesaj gönder; ${cities[2].name} gibi başka şehirlerden biriyle yazışırken de aynı kural geçerli.`,
        },
        {
          h: 'Sınırlar ve kontroller senin elinde',
          p: '18+ yetişkinlerle sohbet ederken engelleme, bildirme ve aramayı reddetme her zaman kullanılabilir. Görüntülü veya sesli arama sohbetin içinden başlar; iki taraf da hazır değilse yazışmaya devam etmek normaldir.',
        },
      ],
      tips: [
        'Kesin konum yerine yaklaşık mesafeyi kullan.',
        'İlk mesajda şehirden veya günlük bir detaydan söz et.',
        'Görüntülü aramayı teklif olarak sun.',
        'Rahatsız edici profili engelle veya bildir.',
      ],
      hubTitle: `${c.name} sayfası`,
      hubBody: `${c.name} şehirleri, SSS ve indirme bağlantıları.`,
    }),
    local: (c, cities) => ({
      title: `${c.name} için güvenli ilk buluşma ve sohbet ipuçları`,
      description: `${c.name} çevresinde tanışırken güvenli ilk buluşma, konum gizliliği, görüntülü arama ve sınır koyma üzerine pratik bir rehber.`,
      h1: `${c.name} içinde güvenli tanışma ve ilk buluşma.`,
      intro: `${cities[0].name} veya ${cities[3].name} gibi şehirlerde biriyle buluşmaya karar vermeden önce sohbeti yavaşça ilerletmek ve planı netleştirmek güveni artırır.`,
      sections: [
        {
          h: 'Sohbetten buluşmaya geçiş',
          p: `${cities[2].name} gibi şehirlerde tanıştığın biriyle önce yazış, iki taraf da isterse kısa bir görüntülü arama yap. ${cities[3].name} çevresinde ${cities[3].areas} gibi bölgelerden söz ederken yalnızca genel yer adları paylaş.`,
        },
        {
          h: 'İlk buluşmayı halka açık planla',
          p: `${cities[0].name} içinde kafe, park veya kalabalık bir cadde seç; ulaşımını kendin ayarla ve bir arkadaşına nerede olduğunu söyle. ${cities[0].note} Planı kısa tutmak istediğin an ayrılmanı kolaylaştırır.`,
        },
        {
          h: 'Para ve özel bilgi konusunda net ol',
          p: `${c.name} içinde tanıştığın biri acil borç, hediye kartı veya özel fotoğraf isterse bunu bir uyarı olarak gör. Engelleme iletişimi anında durdurur; bildirimler moderasyon ekibine iletilir.`,
        },
      ],
      tips: [
        'Buluşmadan önce kısa bir görüntülü arama yap.',
        'İlk buluşmayı halka açık bir yerde planla.',
        'Ulaşımını kendin ayarla ve birine haber ver.',
        'Para veya özel bilgi isteyen profili bildir.',
      ],
      hubTitle: `${c.name} şehir rehberi`,
      hubBody: `${c.name} içindeki şehir sayfaları ve güvenlik bilgileri.`,
    }),
  },
  en: {
    guide: (c, cities) => ({
      title: `Sigo guide to ${c.name}: chatting safely nearby`,
      description: `A practical Sigo guide for ${c.name}: private messages, chat translation, consent-first calls and safe habits for meeting adults nearby.`,
      h1: `Your Sigo chat guide for ${c.name}.`,
      intro: `${cities[0].name}, ${cities[1].name}, ${cities[2].name} and the rest of ${c.name} use the same simple idea: meet nearby people privately, at your own pace, with clear controls.`,
      sections: [
        {
          h: 'Use approximate distance, not your address',
          p: `${cities[0].name} is a good place to start, with ${cities[0].areas} among the familiar areas. ${cities[0].note} Sigo shows an approximate distance so you never need to share an exact street or home address.`,
        },
        {
          h: 'Make the first message local and specific',
          p: `In ${cities[1].name}, small everyday details work better than a generic hello. ${cities[1].note} Try one short question about something in the profile, and remember that people in ${cities[2].name} use the same simple rules.`,
        },
        {
          h: 'Keep control of calls and boundaries',
          p: `Chat is for adults 18+. Video and voice calls start inside a conversation only when both people are ready, and declining a call is always fine. Block or report anyone who ignores your limits on Sigo.`,
        },
      ],
      tips: [
        'Share an approximate area, never your exact address.',
        'Use one local detail in your first message.',
        'Offer a call as an option, not a requirement.',
        'Block or report anyone who pushes your boundaries.',
      ],
      hubTitle: `${c.name} guide page`,
      hubBody: `Cities, FAQs and download links for ${c.name}.`,
    }),
    local: (c, cities) => ({
      title: `Staying safe when meeting people in ${c.name}`,
      description: `Practical safety advice for meeting people in ${c.name}: public first dates, keeping your location private, consent on video calls and avoiding money scams.`,
      h1: `Staying safe when meeting people in ${c.name}.`,
      intro: `Whether you are in ${cities[0].name} or ${cities[3].name}, moving from chat to a real meeting works best when the plan is public, short and entirely yours to leave.`,
      sections: [
        {
          h: 'From chat to a short video call',
          p: `Before agreeing to meet someone in ${cities[2].name}, spend time texting and try a short video call if you both want one. In ${cities[3].name}, talk about general areas such as ${cities[3].areas} instead of exact streets.`,
        },
        {
          h: 'Plan a public first meeting',
          p: `Choose a cafe, park or busy street in ${cities[0].name}, arrange your own transport and tell a friend where you will be. ${cities[0].note} A short plan is easier to end whenever you want.`,
        },
        {
          h: 'Draw a clear line on money and privacy',
          p: `If someone in ${c.name} asks for an urgent loan, gift cards or private photos, treat it as a warning sign. Blocking ends contact immediately on Sigo and reports go to the moderation team.`,
        },
      ],
      tips: [
        'Video call before agreeing to meet in person.',
        'Choose a public place for the first meeting.',
        'Arrange your own transport and tell a friend.',
        'Report requests for money or private photos.',
      ],
      hubTitle: `${c.name} cities and safety`,
      hubBody: `City pages and safety basics for ${c.name}.`,
    }),
  },
  es: {
    guide: (c, cities) => ({
      title: `Guía de Sigo en ${c.name}: chatear cerca y con calma`,
      description: `Guía práctica de Sigo para ${c.name}: mensajes privados, traducción en el chat, videollamadas con consentimiento y hábitos seguros para conocer adultos cerca.`,
      h1: `Guía de chat de Sigo para ${c.name}.`,
      intro: `${cities[0].name}, ${cities[1].name}, ${cities[2].name} y el resto de ${c.name} comparten la misma idea: conocer gente cercana en privado, a tu ritmo y con controles claros.`,
      sections: [
        {
          h: 'Distancia aproximada, nunca tu dirección',
          p: `${cities[0].name} es un buen punto de partida, con zonas como ${cities[0].areas}. ${cities[0].note} Sigo muestra una distancia aproximada, así que no necesitas compartir tu calle ni tu casa.`,
        },
        {
          h: 'Un primer mensaje local y concreto',
          p: `En ${cities[1].name} funcionan mejor los detalles cotidianos que un "hola" genérico. ${cities[1].note} Prueba una pregunta corta sobre el perfil; en ${cities[2].name} aplican las mismas reglas sencillas.`,
        },
        {
          h: 'Tú controlas las llamadas y los límites',
          p: `El chat es para adultos 18+. Las videollamadas y llamadas de voz se inician desde la conversación cuando ambos quieren, y rechazar una llamada siempre está bien. Bloquea o reporta a quien ignore tus límites.`,
        },
      ],
      tips: [
        'Comparte una zona aproximada, no tu dirección exacta.',
        'Usa un detalle local en el primer mensaje.',
        'Ofrece la llamada como opción, no como requisito.',
        'Bloquea o reporta a quien presione tus límites.',
      ],
      hubTitle: `Página de ${c.name}`,
      hubBody: `Ciudades, preguntas frecuentes y descargas para ${c.name}.`,
    }),
    local: (c, cities) => ({
      title: `Conocer gente en ${c.name} con seguridad`,
      description: `Consejos prácticos para conocer gente en ${c.name}: primera cita en público, privacidad de ubicación, consentimiento en videollamadas y cómo evitar estafas.`,
      h1: `Conocer gente en ${c.name} con seguridad.`,
      intro: `Estés en ${cities[0].name} o en ${cities[3].name}, pasar del chat a un encuentro real funciona mejor cuando el plan es público, corto y puedes terminarlo cuando quieras.`,
      sections: [
        {
          h: 'Del chat a una videollamada corta',
          p: `Antes de quedar con alguien de ${cities[2].name}, dedica tiempo a escribir y prueba una videollamada breve si ambos quieren. En ${cities[3].name}, habla de zonas generales como ${cities[3].areas}, no de calles exactas.`,
        },
        {
          h: 'Planea la primera cita en público',
          p: `Elige un café, parque o calle concurrida en ${cities[0].name}, organiza tu propio transporte y avisa a una amistad. ${cities[0].note} Un plan corto es más fácil de terminar en cualquier momento.`,
        },
        {
          h: 'Línea clara con el dinero y la privacidad',
          p: `Si alguien en ${c.name} pide un préstamo urgente, tarjetas regalo o fotos privadas, tómalo como señal de alerta. Bloquear corta el contacto al instante en Sigo y los reportes llegan a moderación.`,
        },
      ],
      tips: [
        'Haz una videollamada antes de quedar en persona.',
        'Elige un lugar público para la primera cita.',
        'Organiza tu transporte y avisa a alguien.',
        'Reporta peticiones de dinero o fotos privadas.',
      ],
      hubTitle: `Ciudades y seguridad en ${c.name}`,
      hubBody: `Páginas de ciudades y seguridad básica para ${c.name}.`,
    }),
  },
  fil: {
    guide: (c, cities) => ({
      title: `Gabay sa Sigo sa ${c.name}: ligtas na chat sa malapit`,
      description: `Praktikal na gabay sa Sigo para sa ${c.name}: private message, translation sa chat, consent-first na tawag at ligtas na paraan para makilala ang mga adult na malapit.`,
      h1: `Gabay sa chat ng Sigo para sa ${c.name}.`,
      intro: `Ang ${cities[0].name}, ${cities[1].name}, ${cities[2].name} at iba pang bahagi ng ${c.name} ay may iisang simpleng ideya: makipagkilala sa malapit nang pribado, sa sariling bilis at may malinaw na controls.`,
      sections: [
        {
          h: 'Approximate distance, hindi ang address mo',
          p: `Magandang simula ang ${cities[0].name}, kasama ang mga lugar na ${cities[0].areas}. ${cities[0].note} Nagpapakita ang Sigo ng approximate distance kaya hindi kailangang ibahagi ang eksaktong kalye o bahay.`,
        },
        {
          h: 'Gawing lokal at partikular ang unang mensahe',
          p: `Sa ${cities[1].name}, mas gumagana ang maliliit na detalye ng araw kaysa sa simpleng "hi". ${cities[1].note} Subukan ang isang maikling tanong tungkol sa profile; pareho rin ang simpleng tuntunin sa ${cities[2].name}.`,
        },
        {
          h: 'Ikaw ang may kontrol sa tawag at limits',
          p: `Para sa mga adultong 18+ ang chat. Nagsisimula ang video at voice call sa loob ng usapan kapag ready ang dalawa, at okay lang tumanggi sa tawag. I-block o i-report ang lumalampas sa limits mo sa Sigo.`,
        },
      ],
      tips: [
        'Magbahagi ng pangkalahatang lugar, hindi eksaktong address.',
        'Gumamit ng isang lokal na detalye sa unang mensahe.',
        'Ialok ang tawag bilang opsyon, hindi requirement.',
        'I-block o i-report ang namimilit sa boundaries mo.',
      ],
      hubTitle: `Pahina ng ${c.name}`,
      hubBody: `Mga lungsod, FAQ at download link para sa ${c.name}.`,
    }),
    local: (c, cities) => ({
      title: `Ligtas na pakikipagkita sa mga tao sa ${c.name}`,
      description: `Praktikal na payo sa kaligtasan sa ${c.name}: public na unang date, privacy ng lokasyon, consent sa video call at pag-iwas sa scam sa pera.`,
      h1: `Ligtas na pakikipagkita sa mga tao sa ${c.name}.`,
      intro: `Nasaan ka man sa ${cities[0].name} o ${cities[3].name}, mas maayos ang paglipat mula chat tungo sa personal na pagkikita kapag public, maikli at kontrolado mo ang plano.`,
      sections: [
        {
          h: 'Mula chat tungo sa maikling video call',
          p: `Bago makipagkita sa taong mula sa ${cities[2].name}, maglaan ng oras sa pag-text at subukan ang maikling video call kung gusto ng dalawa. Sa ${cities[3].name}, mag-usap tungkol sa pangkalahatang lugar gaya ng ${cities[3].areas}, hindi eksaktong kalye.`,
        },
        {
          h: 'Magplano ng public na unang pagkikita',
          p: `Pumili ng cafe, park o abalang kalye sa ${cities[0].name}, ayusin ang sariling transportasyon at sabihin sa kaibigan kung nasaan ka. ${cities[0].note} Mas madaling tapusin ang maikling plano anumang oras.`,
        },
        {
          h: 'Malinaw na linya sa pera at privacy',
          p: `Kung may humingi sa ${c.name} ng agarang utang, gift card o pribadong litrato, ituring itong warning sign. Agad na tumitigil ang contact kapag nag-block sa Sigo at napupunta sa moderation ang report.`,
        },
      ],
      tips: [
        'Mag-video call bago magkita nang personal.',
        'Pumili ng public na lugar para sa unang date.',
        'Ayusin ang sariling transportasyon at magsabi sa kaibigan.',
        'I-report ang paghingi ng pera o pribadong litrato.',
      ],
      hubTitle: `Mga lungsod at kaligtasan sa ${c.name}`,
      hubBody: `Mga pahina ng lungsod at basic na kaligtasan para sa ${c.name}.`,
    }),
  },
  ar: {
    guide: (c, cities) => ({
      title: `دليل Sigo في ${c.name}: دردشة آمنة مع القريبين`,
      description: `دليل عملي من Sigo لـ${c.name}: رسائل خاصة، ترجمة داخل المحادثة، مكالمات بموافقة الطرفين وعادات آمنة للتعرّف على البالغين القريبين.`,
      h1: `دليل الدردشة في Sigo لـ${c.name}.`,
      intro: `تشترك ${cities[0].name} و${cities[1].name} و${cities[2].name} وبقية مدن ${c.name} في فكرة بسيطة: تعرّف على القريبين منك بخصوصية وبوتيرتك ومع أدوات تحكم واضحة.`,
      sections: [
        {
          h: 'استخدم المسافة التقريبية لا عنوانك',
          p: `تُعد ${cities[0].name} نقطة بداية جيدة، ومن أحيائها ${cities[0].areas}. ${cities[0].note} يعرض Sigo مسافة تقريبية، فلا تحتاج لمشاركة شارعك أو منزلك.`,
        },
        {
          h: 'اجعل أول رسالة محلية ومحددة',
          p: `في ${cities[1].name} تنجح التفاصيل اليومية أكثر من "مرحباً" العامة. ${cities[1].note} جرّب سؤالاً قصيراً عن الملف الشخصي، وتنطبق القواعد نفسها في ${cities[2].name}.`,
        },
        {
          h: 'القرار بيدك في المكالمات والحدود',
          p: `الدردشة للبالغين 18 عاماً فأكثر. تبدأ مكالمات الفيديو والصوت من داخل المحادثة عندما يكون الطرفان مستعدين، ورفض المكالمة حق دائم. احظر أو أبلغ من يتجاهل حدودك على Sigo.`,
        },
      ],
      tips: [
        'شارك منطقة تقريبية لا عنوانك الدقيق.',
        'استخدم تفصيلاً محلياً في أول رسالة.',
        'اعرض المكالمة كخيار لا كشرط.',
        'احظر أو أبلغ من يتجاوز حدودك.',
      ],
      hubTitle: `صفحة ${c.name}`,
      hubBody: `مدن ${c.name} والأسئلة الشائعة وروابط التنزيل.`,
    }),
    local: (c, cities) => ({
      title: `اللقاء الآمن مع الناس في ${c.name}`,
      description: `نصائح عملية للسلامة عند التعرف على الناس في ${c.name}: لقاء أول عام، خصوصية الموقع، الموافقة في مكالمات الفيديو وتجنب الاحتيال المالي.`,
      h1: `اللقاء الآمن مع الناس في ${c.name}.`,
      intro: `سواء كنت في ${cities[0].name} أو ${cities[3].name}، فإن الانتقال من الدردشة إلى لقاء حقيقي ينجح أكثر عندما تكون الخطة عامة وقصيرة وتستطيع إنهاءها في أي وقت.`,
      sections: [
        {
          h: 'من الدردشة إلى مكالمة فيديو قصيرة',
          p: `قبل اللقاء بشخص من ${cities[2].name}، خصصا وقتاً للكتابة وجرّبا مكالمة فيديو قصيرة إن رغب الطرفان. في ${cities[3].name} تحدثا عن مناطق عامة مثل ${cities[3].areas} لا عن شوارع دقيقة.`,
        },
        {
          h: 'خطط للقاء الأول في مكان عام',
          p: `اختر مقهى أو حديقة أو شارعاً مزدحماً في ${cities[0].name}، ورتّب مواصلاتك بنفسك وأخبر صديقاً بمكانك. ${cities[0].note} الخطة القصيرة أسهل في إنهائها في أي لحظة.`,
        },
        {
          h: 'خط واضح في المال والخصوصية',
          p: `إذا طلب شخص في ${c.name} قرضاً عاجلاً أو بطاقات هدايا أو صوراً خاصة فاعتبره علامة تحذير. الحظر يوقف التواصل فوراً في Sigo والبلاغات تصل إلى فريق الإشراف.`,
        },
      ],
      tips: [
        'أجرِ مكالمة فيديو قبل اللقاء شخصياً.',
        'اختر مكاناً عاماً للقاء الأول.',
        'رتّب مواصلاتك وأخبر صديقاً.',
        'أبلغ عن طلبات المال أو الصور الخاصة.',
      ],
      hubTitle: `مدن وسلامة ${c.name}`,
      hubBody: `صفحات المدن وأساسيات السلامة في ${c.name}.`,
    }),
  },
  pt: {
    guide: (c, cities) => ({
      title: `Guia do Sigo no ${c.name}: conversar perto com calma`,
      description: `Guia prático do Sigo para o ${c.name}: mensagens privadas, tradução no chat, chamadas com consentimento e hábitos seguros para conhecer adultos por perto.`,
      h1: `Guia de conversa do Sigo para o ${c.name}.`,
      intro: `${cities[0].name}, ${cities[1].name}, ${cities[2].name} e o resto do ${c.name} seguem a mesma ideia simples: conhecer gente próxima em privado, no seu ritmo e com controles claros.`,
      sections: [
        {
          h: 'Distância aproximada, nunca seu endereço',
          p: `${cities[0].name} é um bom começo, com regiões como ${cities[0].areas}. ${cities[0].note} O Sigo mostra uma distância aproximada, então você não precisa compartilhar sua rua ou casa.`,
        },
        {
          h: 'Primeira mensagem local e específica',
          p: `Em ${cities[1].name}, detalhes do dia a dia funcionam melhor que um "oi" genérico. ${cities[1].note} Faça uma pergunta curta sobre o perfil; em ${cities[2].name} valem as mesmas regras simples.`,
        },
        {
          h: 'Você controla chamadas e limites',
          p: `O chat é para adultos 18+. Chamadas de vídeo e voz começam dentro da conversa quando os dois querem, e recusar uma chamada é sempre permitido. Bloqueie ou denuncie quem ignorar seus limites no Sigo.`,
        },
      ],
      tips: [
        'Compartilhe uma região aproximada, não seu endereço exato.',
        'Use um detalhe local na primeira mensagem.',
        'Ofereça a chamada como opção, não exigência.',
        'Bloqueie ou denuncie quem pressionar seus limites.',
      ],
      hubTitle: `Página do ${c.name}`,
      hubBody: `Cidades, perguntas frequentes e downloads para o ${c.name}.`,
    }),
    local: (c, cities) => ({
      title: `Conhecer gente no ${c.name} com segurança`,
      description: `Dicas de segurança para conhecer gente no ${c.name}: primeiro encontro público, privacidade de localização, consentimento em videochamadas e prevenção de golpes.`,
      h1: `Conhecer gente no ${c.name} com segurança.`,
      intro: `Esteja em ${cities[0].name} ou em ${cities[3].name}, passar do chat para um encontro real funciona melhor quando o plano é público, curto e totalmente seu para encerrar.`,
      sections: [
        {
          h: 'Do chat para uma videochamada curta',
          p: `Antes de marcar com alguém de ${cities[2].name}, troque mensagens por um tempo e tente uma videochamada curta se os dois quiserem. Em ${cities[3].name}, fale de regiões gerais como ${cities[3].areas}, não de ruas exatas.`,
        },
        {
          h: 'Planeje o primeiro encontro em público',
          p: `Escolha um café, parque ou rua movimentada em ${cities[0].name}, organize seu transporte e avise um amigo onde você está. ${cities[0].note} Um plano curto é mais fácil de encerrar a qualquer momento.`,
        },
        {
          h: 'Linha clara para dinheiro e privacidade',
          p: `Se alguém no ${c.name} pedir empréstimo urgente, cartões-presente ou fotos privadas, trate como sinal de alerta. O bloqueio encerra o contato na hora no Sigo e as denúncias vão para a moderação.`,
        },
      ],
      tips: [
        'Faça videochamada antes de marcar em pessoa.',
        'Escolha um lugar público para o primeiro encontro.',
        'Organize seu transporte e avise alguém.',
        'Denuncie pedidos de dinheiro ou fotos privadas.',
      ],
      hubTitle: `Cidades e segurança no ${c.name}`,
      hubBody: `Páginas de cidades e segurança básica para o ${c.name}.`,
    }),
  },
  hi: {
    guide: (c, cities) => ({
      title: `${c.name} में Sigo गाइड: आस-पास सुरक्षित बातचीत`,
      description: `${c.name} के लिए Sigo की व्यावहारिक गाइड: निजी चैट, संदेशों का अनुवाद, दोनों की सहमति से कॉल और आस-पास के वयस्कों से सुरक्षित तरीके से मिलने के सुझाव।`,
      h1: `${c.name} के लिए Sigo चैट गाइड।`,
      intro: `${cities[0].name}, ${cities[1].name}, ${cities[2].name} और ${c.name} के अन्य शहरों में एक ही सरल विचार है: आस-पास के लोगों से निजी तौर पर, अपनी रफ़्तार से और साफ नियंत्रण के साथ बात करें।`,
      sections: [
        {
          h: 'लगभग दूरी उपयोग करें, पता नहीं',
          p: `${cities[0].name} अच्छी शुरुआत है, जहां ${cities[0].areas} जैसे इलाके लोकप्रिय हैं। ${cities[0].note} Sigo लगभग दूरी दिखाता है, इसलिए सटीक सड़क या घर का पता साझा करने की ज़रूरत नहीं।`,
        },
        {
          h: 'पहला संदेश स्थानीय और ठोस रखें',
          p: `${cities[1].name} में सामान्य "हैलो" से बेहतर रोज़मर्रा की छोटी बातें काम करती हैं। ${cities[1].note} प्रोफ़ाइल के बारे में एक छोटा सवाल पूछें; ${cities[2].name} में भी यही सरल नियम लागू होते हैं।`,
        },
        {
          h: 'कॉल और सीमाओं पर नियंत्रण आपका',
          p: `चैट 18+ वयस्कों के लिए है। वीडियो और वॉइस कॉल बातचीत के भीतर से तभी शुरू होती हैं जब दोनों तैयार हों, और कॉल मना करना हमेशा ठीक है। सीमा न मानने वाले को Sigo पर ब्लॉक या रिपोर्ट करें।`,
        },
      ],
      tips: [
        'सटीक पते के बजाय लगभग इलाका बताएं।',
        'पहले संदेश में एक स्थानीय बात रखें।',
        'कॉल को विकल्प बनाएं, शर्त नहीं।',
        'सीमा पार करने वाले को ब्लॉक या रिपोर्ट करें।',
      ],
      hubTitle: `${c.name} पेज`,
      hubBody: `${c.name} के शहर, सामान्य सवाल और डाउनलोड लिंक।`,
    }),
    local: (c, cities) => ({
      title: `${c.name} में लोगों से सुरक्षित तरीके से मिलना`,
      description: `${c.name} में लोगों से मिलते समय सुरक्षा के सुझाव: सार्वजनिक पहली मुलाकात, लोकेशन की निजता, वीडियो कॉल में सहमति और पैसे की धोखाधड़ी से बचाव।`,
      h1: `${c.name} में लोगों से सुरक्षित तरीके से मिलना।`,
      intro: `${cities[0].name} में हों या ${cities[3].name} में, चैट से असली मुलाकात की ओर बढ़ना तब बेहतर होता है जब योजना सार्वजनिक, छोटी और पूरी तरह आपके नियंत्रण में हो।`,
      sections: [
        {
          h: 'चैट से छोटी वीडियो कॉल तक',
          p: `${cities[2].name} के किसी व्यक्ति से मिलने से पहले कुछ समय मैसेज करें और दोनों चाहें तो छोटी वीडियो कॉल करें। ${cities[3].name} में ${cities[3].areas} जैसे सामान्य इलाकों की बात करें, सटीक सड़कों की नहीं।`,
        },
        {
          h: 'पहली मुलाकात सार्वजनिक जगह पर',
          p: `${cities[0].name} में कैफ़े, पार्क या भीड़ वाली सड़क चुनें, अपना सफ़र खुद तय करें और दोस्त को बताएं कि आप कहां हैं। ${cities[0].note} छोटी योजना कभी भी खत्म करना आसान होता है।`,
        },
        {
          h: 'पैसे और निजता पर साफ लकीर',
          p: `${c.name} में कोई तुरंत कर्ज़, गिफ्ट कार्ड या निजी फोटो मांगे तो उसे चेतावनी मानें। Sigo पर ब्लॉक करते ही संपर्क बंद हो जाता है और रिपोर्ट मॉडरेशन टीम तक जाती है।`,
        },
      ],
      tips: [
        'व्यक्तिगत मुलाकात से पहले वीडियो कॉल करें।',
        'पहली मुलाकात के लिए सार्वजनिक जगह चुनें।',
        'अपना सफ़र तय करें और किसी को बताएं।',
        'पैसे या निजी फोटो की मांग रिपोर्ट करें।',
      ],
      hubTitle: `${c.name} शहर और सुरक्षा`,
      hubBody: `${c.name} के शहर पेज और बुनियादी सुरक्षा।`,
    }),
  },
};

export function countryPosts() {
  const posts = [];
  for (const country of COUNTRIES) {
    const cities = citiesForCountry(country.key).slice();
    if (cities.length < 4) continue;
    const t = T[country.language];
    const suffix = SUFFIX[country.language];
    if (!t || !suffix) continue;
    for (const kind of ['guide', 'local']) {
      const data = t[kind](country, cities);
      const hubHref = `/${country.language}/${country.slug}/`;
      const cityHref = cityPath(cities[0]);
      posts.push({
        key: `${country.language}-${country.cluster}-${kind}`,
        language: country.language,
        slug: `${country.slug}-${suffix[kind]}`,
        date: '2026-12-15',
        updated: '2026-12-15',
        ...data,
        hub: {
          href: hubHref,
          title: data.hubTitle,
          body: data.hubBody,
          cityHref,
          cityTitle: cities[0].name,
        },
      });
    }
  }
  return posts;
}
