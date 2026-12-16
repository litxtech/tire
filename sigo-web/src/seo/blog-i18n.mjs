// Localized guides for Sigo, Sigo Chat and online chat across every
// language the site supports. Written per locale for real readers.
import { WORLD_POSTS } from './blog-i18n-world.mjs';

function post(language, topic, slug, title, description, h1, intro, sections, tips) {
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

export const EXTRA_BLOG_INDEXES = {
  fr: {
    title: "Guides Sigo — Meilleures conversations, échanges plus sûrs",
    description:
      "Guides pratiques sur Sigo Chat : premiers messages, sécurité en ligne, chat privé, appels vidéo optionnels et rencontres près de chez vous. Pour adultes 18+.",
    h1: "Des guides pour de meilleures conversations.",
    intro:
      "Des textes courts et pratiques pour rencontrer des gens en ligne sans perdre ni votre temps ni vos limites. Pas d’astuces de croissance ni de scripts à copier — juste des conseils utilisables.",
  },
  de: {
    title: "Sigo Ratgeber — Bessere Gespräche, sicherere Kontakte",
    description:
      "Praxisratgeber zu Sigo Chat: erste Nachricht, Online-Sicherheit, private Chats, optionale Videoanrufe und Menschen in der Nähe. Für Erwachsene ab 18.",
    h1: "Ratgeber für bessere Gespräche.",
    intro:
      "Kurze, praktische Texte darüber, wie man Menschen online kennenlernt, ohne Zeit oder Grenzen zu verlieren. Keine Growth-Hacks, keine Kopiervorlagen — nur Tipps, die wirklich helfen.",
  },
  ru: {
    title: "Гайды Sigo — Лучшие разговоры и безопасные знакомства",
    description:
      "Практические гайды по Sigo Chat: первое сообщение, безопасность онлайн, личные чаты, видеозвонки по желанию и люди рядом. Для взрослых 18+.",
    h1: "Гайды для лучших разговоров.",
    intro:
      "Короткие практические материалы о том, как знакомиться онлайн, не теряя время и границы. Без ростовых уловок и готовых скриптов — только советы, которые пригодятся.",
  },
  id: {
    title: "Panduan Sigo — Obrolan lebih baik, koneksi lebih aman",
    description:
      "Panduan praktis Sigo Chat: pesan pertama, keamanan online, obrolan pribadi, panggilan video opsional dan orang di sekitar. Untuk dewasa 18+.",
    h1: "Panduan untuk obrolan yang lebih baik.",
    intro:
      "Bacaan singkat dan praktis tentang bertemu orang online tanpa kehilangan waktu atau batasan. Tanpa trik pertumbuhan atau skrip salinan — hanya saran yang bisa dipakai.",
  },
  th: {
    title: "คู่มือ Sigo — บทสนทนาดีขึ้นและความสัมพันธ์ที่ปลอดภัย",
    description:
      "คู่มือใช้งาน Sigo Chat: ข้อความแรก ความปลอดภัยออนไลน์ แชทส่วนตัว วิดีโอคอลตามสมัครใจ และคนใกล้คุณ สำหรับผู้ใหญ่ 18+",
    h1: "คู่มือสำหรับบทสนทนาที่ดีขึ้น",
    intro:
      "บทความสั้นและใช้ได้จริงเกี่ยวกับการพบปะผู้คนออนไลน์โดยไม่เสียเวลาและไม่ข้ามขอบเขตของคุณ ไม่มีสูตรไร้สาระหรือสคริปต์ให้ลอก แค่คำแนะนำที่นำไปใช้ได้",
  },
  ja: {
    title: "Sigoガイド — より良い会話と安全な出会いのために",
    description:
      "Sigo Chatの実践ガイド：最初のメッセージ、オンラインの安全、プライベートチャット、任意のビデオ通話、近くの人との出会い。18歳以上向け。",
    h1: "より良い会話のためのガイド。",
    intro:
      "時間も境界線も失わずにオンラインで人と出会うための短く実用的な読み物。成長ハックやコピペ用の台本はなし — すぐ使えるアドバイスだけ。",
  },
  ko: {
    title: "Sigo 가이드 — 더 나은 대화, 더 안전한 만남",
    description:
      "Sigo Chat 실용 가이드: 첫 메시지, 온라인 안전, 비공개 채팅, 선택형 영상 통화, 근처 사람과의 만남. 18세 이상 성인용.",
    h1: "더 나은 대화를 위한 가이드.",
    intro:
      "시간과 경계를 잃지 않고 온라인에서 사람을 만나는 짧고 실용적인 글. 성장 꿀팁이나 복사할 스크립트 없이 실제로 쓸 수 있는 조언만 담았습니다.",
  },
  zh: {
    title: "Sigo 指南 — 更好的对话，更安全的联系",
    description:
      "Sigo Chat 实用指南：第一条消息、在线安全、私密聊天、可选视频通话以及发现附近的人。面向 18+ 成年人。",
    h1: "让对话更顺畅的指南。",
    intro:
      "围绕在线认识新朋友而写的简短实用文章，帮你节省时间、守住边界。没有增长技巧或照搬话术，只有真正可用的建议。",
  },
  ms: {
    title: "Panduan Sigo — Sembang lebih baik, hubungan lebih selamat",
    description:
      "Panduan praktikal Sigo Chat: mesej pertama, keselamatan dalam talian, sembang peribadi, panggilan video pilihan dan orang berdekatan. Untuk dewasa 18+.",
    h1: "Panduan untuk sembang yang lebih baik.",
    intro:
      "Bacaan pendek dan praktikal tentang berkenalan dalam talian tanpa membuang masa atau melanggar batas anda. Tiada helah pertumbuhan atau skrip salinan — hanya nasihat yang boleh digunakan.",
  },
  fa: {
    title: "راهنمای Sigo — گفتگوهای بهتر، ارتباط امن‌تر",
    description:
      "راهنمای کاربردی Sigo Chat: پیام اول، امنیت آنلاین، چت خصوصی، تماس ویدیویی اختیاری و آشنایی با افراد نزدیک. برای بزرگسالان ۱۸+.",
    h1: "راهنماهایی برای گفتگوهای بهتر.",
    intro:
      "مطالب کوتاه و کاربردی برای آشنایی آنلاین بدون از دست دادن زمان و مرزهایتان. بدون ترفند رشد یا متن آماده — فقط توصیه‌هایی که واقعاً به کار می‌آیند.",
  },
};

export const EXTRA_POSTS = [
  // ---------------------------------------------------------------- English
  post(
    'en', 'sigo-chat-guide', 'sigo-chat-guide-private-messaging',
    'Sigo Chat guide: private messaging, calls and safety',
    'A practical Sigo Chat guide: set up a profile people can reply to, use private messages and translation, start optional calls and stay in control.',
    'Sigo Chat guide: private messaging, calls and safety.',
    'Sigo Chat keeps the experience small on purpose: one profile, one private conversation, and a call only when it makes sense. This guide walks through the everyday parts so your first days feel simple and safe.',
    [
      ['Build a profile that invites replies', 'Add a clear photo, a short bio and a few interests so people have something real to respond to. You do not need to share your workplace, address or daily schedule — nearby discovery already uses approximate distance.'],
      ['Private messages, photos and translation', 'Every conversation stays between the two people in it. Send text, photos, videos or voice notes, and turn on translation when you speak different languages. There is no public feed, follower count or group stage to manage.'],
      ['Calls on your terms, with controls', 'Voice and video calls start only from inside an existing chat, so nobody can ring you out of nowhere. If a conversation feels off, block or report from the chat; both are quick, normal tools. The same account works on iOS, Android and the web app.'],
    ],
    [
      'Download only from the official links on sigochat.com.',
      'Keep your exact address and workplace out of early chats.',
      'Try a short video call before planning a longer one.',
      'Block or report early if someone ignores your boundaries.',
    ],
  ),
  post(
    'en', 'chat-guide', 'online-chat-guide-keep-conversation-going',
    'Online chat guide: how to keep a conversation going',
    'A simple online chat guide for adults: open with something specific, keep the exchange balanced, read the pace and end politely when interest fades.',
    'Online chat guide: how to keep a conversation going.',
    'A good chat is not a performance. It is two people trading small, honest pieces of attention. These habits work on Sigo or any other messaging app, and they make conversations easier to start and easier to leave.',
    [
      ['Start with an observation, not a script', 'Pick one detail from the profile — a place, a hobby, a photo — and say something genuine about it. Specific openings are easy to answer and show that you noticed a person rather than a list entry.'],
      ['Ask and share in equal measure', 'A conversation stalls when one side only interviews and the other only gives short answers. Pair each question with a small piece of your own story so the other person has room to follow up.'],
      ['Read the pace and end gracefully', 'Slow replies, one-word answers or no questions back are signals to ease off. If interest fades, wish the person well and stop; there is no need to negotiate closure. When it flows, suggest a call or another topic when both are ready.'],
    ],
    [
      'Open with something specific from the profile.',
      'Balance questions with short personal answers.',
      'Do not send repeated follow-ups after a quiet reply.',
      'End with a kind sentence instead of disappearing.',
    ],
  ),

  // ---------------------------------------------------------------- Turkish
  post(
    'tr', 'sigo-chat-guide', 'sigo-chat-kullanimi-rehberi',
    'Sigo Chat rehberi: özel mesaj, arama ve güvenlik',
    'Sigo Chat rehberi: cevap alacak profil hazırla, özel mesaj ve çeviriyi kullan, isteğe bağlı aramayı başlat ve kontrol sende kalsın.',
    'Sigo Chat rehberi: özel mesaj, arama ve güvenlik.',
    'Sigo Chat deneyimi bilerek sade tutulur: tek profil, tek özel sohbet ve yalnızca mantıklı olduğunda bir arama. Bu rehber günlük kullanımı anlatır; ilk günlerin kolay ve güvenli geçsin diye.',
    [
      ['Cevapları davet eden bir profil hazırla', 'Net bir fotoğraf, kısa bir biyografi ve birkaç ilgi alanı ekle; böylece karşındaki cevaplayacağı gerçek bir şey bulur. İş yerini, adresini veya günlük programını paylaşmak zorunda değilsin — yakındaki keşif yaklaşık mesafeyi kullanır.'],
      ['Özel mesaj, fotoğraf ve çeviri', 'Her konuşma yalnızca o iki kişi arasında kalır. Metin, fotoğraf, video veya sesli not gönder; farklı dillerde konuşuyorsanız çeviriyi aç. Herkese açık akış, takipçi sayısı veya grup sahnesi yok.'],
      ['Aramalar senin kontrolünde', 'Sesli ve görüntülü arama yalnızca mevcut bir sohbetin içinden başlar; kimse seni durup dururken arayamaz. Sohbet tuhaf hissettiriyorsa engelle veya şikayet et; ikisi de hızlı ve sıradan araçlardır. Aynı hesap iOS, Android ve web uygulamasında çalışır.'],
    ],
    [
      'Yalnızca sigochat.com üzerindeki resmi bağlantıları kullan.',
      'İlk sohbetlerde tam adresini ve iş yerini paylaşma.',
      'Uzun plan yapmadan önce kısa bir görüntülü arama dene.',
      'Biri sınırlarını yok sayarsa erken engelle veya şikayet et.',
    ],
  ),
  post(
    'tr', 'chat-guide', 'cevrimici-sohbet-rehberi',
    'Çevrimiçi sohbet rehberi: konuşmayı canlı tutmak',
    'Yetişkinler için sade çevrimiçi sohbet rehberi: belirgin bir şeyle başla, karşılıklı dengeyi koru, hızı oku ve nazikçe bitir.',
    'Çevrimiçi sohbet rehberi: konuşmayı canlı tutmak.',
    'İyi bir sohbet gösteri değildir. İki kişinin birbirine küçük ve samimi ilgi parçaları vermesidir. Bu alışkanlıklar Sigo’da ya da başka herhangi bir mesaj uygulamasında işe yarar; sohbeti başlatmayı da bitirmeyi de kolaylaştırır.',
    [
      ['Senaryoyla değil, gözlemle başla', 'Profilden tek bir ayrıntı seç — bir yer, bir hobi, bir fotoğraf — ve ona samimi bir şey söyle. Belirgin açılışlar cevaplanması kolaydır ve karşındakinin bir kişi olduğunu gösterir.'],
      ['Soru sor ve paylaş: dengeyi koru', 'Bir taraf sürekli soru sorup diğeri kısa cevaplar verdiğinde sohbet durur. Her sorunun yanına kendi hikâyenden küçük bir parça ekle; karşındakinin devam etmesi için alan açılır.'],
      ['Hızı oku ve nazikçe bitir', 'Yavaş yanıtlar, tek kelimelik cevaplar veya karşılık gelmeyen sorular geri çekilme sinyalidir. İlgi azalırsa iyi dileklerle bitir; kapanış için ısrar etmeye gerek yok. Akış iyiyse ikiniz de hazır olduğunuzda arama veya yeni bir konu öner.'],
    ],
    [
      'Profile dair belirgin bir ayrıntıyla başla.',
      'Soruları kısa kişisel cevaplarla dengede tut.',
      'Sessiz kalan mesaja art arda takip mesajı atma.',
      'Kaybolmak yerine nazik bir cümleyle bitir.',
    ],
  ),

  // ---------------------------------------------------------------- Spanish
  post(
    'es', 'sigo-chat-guide', 'guia-sigo-chat-mensajes-llamadas',
    'Guía de Sigo Chat: mensajes privados, llamadas y seguridad',
    'Guía práctica de Sigo Chat: prepara un perfil que invite a responder, usa mensajes privados y traducción, inicia llamadas opcionales y mantén el control.',
    'Guía de Sigo Chat: mensajes privados, llamadas y seguridad.',
    'Sigo Chat mantiene la experiencia pequeña a propósito: un perfil, una conversación privada y una llamada solo cuando tiene sentido. Esta guía repasa lo cotidiano para que tus primeros días sean simples y seguros.',
    [
      ['Prepara un perfil que invite a responder', 'Añade una foto clara, una biografía breve y algunos intereses para que la otra persona tenga algo real que decir. No necesitas compartir tu trabajo, dirección u horario: la búsqueda cercana ya usa distancia aproximada.'],
      ['Mensajes privados, fotos y traducción', 'Cada conversación queda entre las dos personas. Envía texto, fotos, vídeos o notas de voz y activa la traducción si habláis idiomas distintos. No hay feed público, seguidores ni salas de grupo que gestionar.'],
      ['Llamadas a tu ritmo y con controles', 'Las llamadas de voz y vídeo solo empiezan desde un chat existente, así nadie puede llamarte de la nada. Si algo no te cuadra, bloquea o denuncia desde la conversación; son herramientas rápidas y normales. La misma cuenta funciona en iOS, Android y la web.'],
    ],
    [
      'Descarga solo desde los enlaces oficiales de sigochat.com.',
      'No compartas tu dirección exacta ni tu trabajo al principio.',
      'Prueba una videollamada corta antes de planear algo más largo.',
      'Bloquea o denuncia pronto si alguien ignora tus límites.',
    ],
  ),
  post(
    'es', 'chat-guide', 'guia-chat-online-conversacion',
    'Guía de chat online: cómo mantener viva una conversación',
    'Guía sencilla de chat online para adultos: abre con algo concreto, mantén el intercambio equilibrado, lee el ritmo y despídete con educación.',
    'Guía de chat online: cómo mantener viva una conversación.',
    'Una buena conversación no es una actuación. Son dos personas intercambiando pequeñas dosis honestas de atención. Estos hábitos sirven en Sigo o en cualquier app de mensajería, y hacen que empezar y terminar sea más fácil.',
    [
      ['Empieza con una observación, no con un guion', 'Elige un detalle del perfil —un lugar, una afición, una foto— y di algo sincero al respecto. Los inicios concretos son fáciles de responder y demuestran que viste a una persona, no una ficha.'],
      ['Pregunta y comparte por igual', 'La charla se atasca cuando una parte solo entrevista y la otra responde con monosílabos. Acompaña cada pregunta con un pequeño detalle de tu historia para que la otra persona tenga por dónde seguir.'],
      ['Lee el ritmo y cierra con amabilidad', 'Respuestas lentas, monosílabos o preguntas sin devolución son señales para aflojar. Si el interés baja, despídete bien y para; no hace falta negociar un cierre. Si fluye, propón una llamada o un tema nuevo cuando ambos estéis listos.'],
    ],
    [
      'Abre con algo concreto de su perfil.',
      'Equilibra preguntas con respuestas personales breves.',
      'No insistas con mensajes seguidos tras una respuesta fría.',
      'Termina con una frase amable en vez de desaparecer.',
    ],
  ),

  // ---------------------------------------------------------------- Arabic
  post(
    'ar', 'sigo-chat-guide', 'dalil-sigo-chat-khass',
    'دليل سيغو شات: الرسائل الخاصة والمكالمات والأمان',
    'دليل عملي لسيغو شات: جهّز ملفاً يشجع على الرد، استخدم الرسائل الخاصة والترجمة، وابدأ مكالمات اختيارية مع بقاء التحكم بيدك.',
    'دليل سيغو شات: الرسائل الخاصة والمكالمات والأمان.',
    'يُبقي تطبيق سيغو شات التجربة بسيطة عن قصد: ملف واحد، محادثة خاصة واحدة، ومكالمة فقط عندما يكون ذلك منطقياً. يستعرض هذا الدليل الاستخدام اليومي لتبقى أيامك الأولى سهلة وآمنة.',
    [
      ['جهّز ملفاً يشجع على الرد', 'أضف صورة واضحة ونبذة قصيرة وبعض الاهتمامات ليجد الطرف الآخر شيئاً حقيقياً يرد عليه. لست مضطراً لمشاركة عملك أو عنوانك أو جدولك اليومي؛ فميزة القريب تستخدم مسافة تقريبية.'],
      ['رسائل خاصة وصور وترجمة', 'تبقى كل محادثة بين الشخصين فقط. أرسل نصوصاً وصوراً ومقاطع أو رسائل صوتية، وفعّل الترجمة عند اختلاف اللغة. لا يوجد منشور عام ولا عدد متابعين ولا غرف جماعية لإدارتها.'],
      ['مكالمات بشروطك ومع أدوات تحكم', 'لا تبدأ مكالمات الصوت والفيديو إلا من داخل محادثة قائمة، فلا يستطيع أحد الاتصال بك فجأة. إذا أزعجك شيء فاحظر أو أبلغ من داخل المحادثة؛ فكلاهما أداة سريعة وطبيعية. يعمل الحساب نفسه على iOS وأندرويد والويب.'],
    ],
    [
      'حمّل التطبيق فقط من الروابط الرسمية على sigochat.com.',
      'لا تشارك عنوانك الدقيق أو مكان عملك في المحادثات الأولى.',
      'جرّب مكالمة فيديو قصيرة قبل ترتيب لقاء أطول.',
      'احظر أو أبلغ مبكراً إذا تجاهل أحدهم حدودك.',
    ],
  ),
  post(
    'ar', 'chat-guide', 'dalil-dardasha-online',
    'دليل الدردشة عبر الإنترنت: كيف تحافظ على الحوار',
    'دليل مبسط للدردشة عبر الإنترنت للبالغين: ابدأ بملاحظة محددة، حافظ على توازن الحديث، اقرأ الإيقاع واختم بلطف عند تراجع الاهتمام.',
    'دليل الدردشة عبر الإنترنت: كيف تحافظ على الحوار.',
    'المحادثة الجيدة ليست عرضاً مسرحياً، بل تبادل صغير وصادق للاهتمام بين شخصين. تصلح هذه العادات على سيغو أو أي تطبيق مراسلة آخر، وتجعل بدء الحديث وإنهاءه أسهل.',
    [
      ['ابدأ بملاحظة لا بنص جاهز', 'اختر تفصيلاً واحداً من الملف — مكاناً أو هواية أو صورة — وقل عنه شيئاً صادقاً. البدايات المحددة يسهل الرد عليها وتُظهر أنك رأيت شخصاً لا مجرد بطاقة.'],
      ['اسأل وشارك بالتساوي', 'تتعثر المحادثة عندما يسأل طرف فقط ويجيب الآخر بكلمات قليلة. أرفق كل سؤال بجزء صغير من قصتك ليجد الطرف الآخر مساحة للمتابعة.'],
      ['اقرأ الإيقاع واختم بلطف', 'الردود البطيئة أو الكلمة الواحدة أو غياب الأسئلة إشارات للتراجع. إذا خف الاهتمام فتمنَّ الخير للطرف الآخر وتوقف؛ لا حاجة للتفاوض على النهاية. وإذا انساب الحديث فاقترح مكالمة أو موضوعاً جديداً عندما يصبح الطرفان مستعدين.'],
    ],
    [
      'ابدأ بتفصيل محدد من الملف الشخصي.',
      'وازن أسئلتك بإجابات شخصية قصيرة.',
      'لا تكرر المتابعة بعد رد بارد أو صامت.',
      'اختم بجملة طيبة بدلاً من الاختفاء.',
    ],
  ),

  // ---------------------------------------------------------------- Filipino
  post(
    'fil', 'sigo-chat-guide', 'gabay-sigo-chat-mensahe',
    'Gabay sa Sigo Chat: pribadong mensahe, tawag at kaligtasan',
    'Praktikal na gabay sa Sigo Chat: gumawa ng profile na madaling sagutin, gamitin ang pribadong mensahe at translation, at simulan ang opsyonal na tawag.',
    'Gabay sa Sigo Chat: pribadong mensahe, tawag at kaligtasan.',
    'Sadyang maliit ang karanasan sa Sigo Chat: isang profile, isang pribadong usapan, at tawag lang kapag may saysay ito. Tinutulungan ka ng gabay na ito sa araw-araw na paggamit para simple at ligtas ang mga unang araw mo.',
    [
      ['Gumawa ng profile na imbitasyon sa sagot', 'Magdagdag ng malinaw na litrato, maikling bio at ilang interes para may tunay na bagay na masagot ang iba. Hindi mo kailangang ibahagi ang trabaho, tirahan o araw-araw na iskedyul — gumagamit na ang nearby discovery ng tinatayang distansya.'],
      ['Pribadong mensahe, litrato at translation', 'Nananatili ang bawat usapan sa dalawang tao lang. Magpadala ng text, litrato, video o voice note, at buksan ang translation kapag magkaiba ang wika ninyo. Walang public feed, follower count o group stage na aalagaan.'],
      ['Tawag sa iyong mga tuntunin', 'Nagsisimula lang ang voice at video call mula sa umiiral na chat, kaya walang biglaang tawag mula sa wala. Kung hindi komportable ang usapan, i-block o i-report mula sa chat; mabilis at normal na tool ang dalawa. Gumagana ang parehong account sa iOS, Android at web app.'],
    ],
    [
      'Mag-download lang mula sa opisyal na link sa sigochat.com.',
      'Huwag ibahagi ang eksaktong address o trabaho sa unang usapan.',
      'Subukan ang maikling video call bago ang mas mahabang plano.',
      'Mag-block o mag-report agad kapag hindi iginagalang ang boundaries mo.',
    ],
  ),
  post(
    'fil', 'chat-guide', 'gabay-online-chat-usapan',
    'Gabay sa online chat: paano panatilihing buhay ang usapan',
    'Simpleng gabay sa online chat para sa mga adult: magsimula sa tiyak na detalye, panatilihing balanse ang usapan, basahin ang bilis at magpaalam nang mahinahon.',
    'Gabay sa online chat: paano panatilihing buhay ang usapan.',
    'Ang magandang usapan ay hindi palabas. Ito ay dalawang taong nagpapalitan ng maliliit at tapat na atensyon. Gumagana ang mga gawi na ito sa Sigo o sa ibang messaging app, at ginagawang mas madali ang pagsimula at pagtatapos.',
    [
      ['Magsimula sa obserbasyon, hindi sa script', 'Pumili ng isang detalye sa profile — lugar, hobby, litrato — at magsabi ng taos-pusong bagay tungkol dito. Mas madaling sagutin ang tiyak na simula at ipinapakita nitong tao ang nakita mo, hindi lang entry sa listahan.'],
      ['Magtanong at magbahagi nang pantay', 'Humihinto ang usapan kapag isang panig lang ang nagtatanong at puro maikling sagot ang isa. Samahan ang bawat tanong ng maliit na bahagi ng sarili mong kuwento para may mapagpatuloy ang iba.'],
      ['Basahin ang bilis at magtapos nang maayos', 'Ang mabagal na sagot, isang salitang reply o walang tanong pabalik ay senyales na maghinay-hinay. Kapag lumamig ang interes, magpaalam nang mabuti at tumigil; hindi kailangang magpilit ng closure. Kapag maayos ang daloy, magmungkahi ng tawag o bagong paksa kapag pareho nang ready.'],
    ],
    [
      'Magsimula sa tiyak na detalye mula sa profile.',
      'Ibalanse ang tanong at maikling personal na sagot.',
      'Huwag magsunod-sunod na follow-up sa tahimik na reply.',
      'Tapusin sa mabait na pangungusap kaysa mawala na lang.',
    ],
  ),

  // ---------------------------------------------------------------- Portuguese
  post(
    'pt', 'sigo-chat-guide', 'guia-sigo-chat-mensagens',
    'Guia do Sigo Chat: mensagens privadas, chamadas e segurança',
    'Guia prático do Sigo Chat: monte um perfil que convida a responder, use mensagens privadas e tradução, inicie chamadas opcionais e mantenha o controle.',
    'Guia do Sigo Chat: mensagens privadas, chamadas e segurança.',
    'O Sigo Chat mantém a experiência pequena de propósito: um perfil, uma conversa privada e uma chamada só quando faz sentido. Este guia cobre o dia a dia para que seus primeiros dias sejam simples e seguros.',
    [
      ['Monte um perfil que convida a responder', 'Adicione uma foto nítida, uma bio curta e alguns interesses para a outra pessoa ter algo real para comentar. Você não precisa compartilhar trabalho, endereço ou rotina — a descoberta por perto já usa distância aproximada.'],
      ['Mensagens privadas, fotos e tradução', 'Cada conversa fica só entre as duas pessoas. Envie texto, fotos, vídeos ou áudios e ative a tradução quando falarem idiomas diferentes. Não há feed público, contagem de seguidores ou sala de grupo para administrar.'],
      ['Chamadas do seu jeito, com controles', 'Chamadas de voz e vídeo só começam de dentro de um chat existente, então ninguém liga do nada. Se algo parecer estranho, bloqueie ou denuncie no chat; são ferramentas rápidas e normais. A mesma conta funciona no iOS, Android e na web.'],
    ],
    [
      'Baixe apenas pelos links oficiais em sigochat.com.',
      'Evite compartilhar endereço exato e local de trabalho no início.',
      'Experimente uma videochamada curta antes de combinar algo longo.',
      'Bloqueie ou denuncie cedo se alguém ignorar seus limites.',
    ],
  ),
  post(
    'pt', 'chat-guide', 'guia-chat-online-conversa',
    'Guia de chat online: como manter uma conversa viva',
    'Guia simples de chat online para adultos: comece com algo específico, mantenha a troca equilibrada, leia o ritmo e encerre com respeito quando o interesse cair.',
    'Guia de chat online: como manter uma conversa viva.',
    'Uma boa conversa não é uma apresentação. São duas pessoas trocando pequenas doses honestas de atenção. Esses hábitos funcionam no Sigo ou em qualquer app de mensagens e tornam o começo e o fim mais fáceis.',
    [
      ['Comece com uma observação, não com um roteiro', 'Escolha um detalhe do perfil — um lugar, um hobby, uma foto — e diga algo sincero sobre ele. Aberturas específicas são fáceis de responder e mostram que você viu uma pessoa, não uma ficha.'],
      ['Pergunte e compartilhe na mesma medida', 'A conversa trava quando um lado só entrevista e o outro responde em monossílabos. Acompanhe cada pergunta com um pequeno trecho da sua história para a outra pessoa ter espaço de continuar.'],
      ['Leia o ritmo e encerre com gentileza', 'Respostas lentas, monossílabos ou perguntas sem retorno são sinais para desacelerar. Se o interesse sumir, deseje tudo de bom e pare; não é preciso negociar um fechamento. Se fluir, proponha uma chamada ou novo assunto quando ambos estiverem prontos.'],
    ],
    [
      'Abra com algo específico do perfil.',
      'Equilibre perguntas com respostas pessoais curtas.',
      'Não mande mensagens seguidas após uma resposta fria.',
      'Termine com uma frase gentil em vez de sumir.',
    ],
  ),

  // ---------------------------------------------------------------- Hindi
  post(
    'hi', 'sigo-chat-guide', 'sigo-chat-guide-private-message',
    'Sigo Chat गाइड: प्राइवेट मैसेज, कॉल और सुरक्षा',
    'Sigo Chat की व्यावहारिक गाइड: ऐसी प्रोफाइल बनाएं जिसका जवाब देना आसान हो, प्राइवेट मैसेज और ट्रांसलेशन चलाएं और ऑप्शनल कॉल अपनी शर्तों पर करें।',
    'Sigo Chat गाइड: प्राइवेट मैसेज, कॉल और सुरक्षा।',
    'Sigo Chat अनुभव को जानबूझकर सरल रखता है: एक प्रोफाइल, एक प्राइवेट बातचीत और कॉल सिर्फ तब जब दोनों राज़ी हों। यह गाइड रोज़मर्रा के इस्तेमाल को समझाती है ताकि पहले दिन आसान और सुरक्षित रहें।',
    [
      ['ऐसी प्रोफाइल बनाएं जिसका जवाब देना आसान हो', 'साफ फोटो, छोटी बायो और कुछ रुचियां जोड़ें ताकि सामने वाले को जवाब देने के लिए कुछ असली मिले। काम की जगह, पता या रोज़ का शेड्यूल बताना ज़रूरी नहीं — नियरबाय डिस्कवरी पहले से अनुमानित दूरी दिखाती है।'],
      ['प्राइवेट मैसेज, फोटो और ट्रांसलेशन', 'हर बातचीत सिर्फ उन दो लोगों के बीच रहती है। टेक्स्ट, फोटो, वीडियो या वॉइस नोट भेजें और भाषा अलग हो तो ट्रांसलेशन ऑन करें। यहां कोई पब्लिक फीड, फॉलोअर काउंट या ग्रुप मंच नहीं है।'],
      ['कॉल आपके नियंत्रण में', 'वॉइस और वीडियो कॉल सिर्फ पहले से चल रही चैट के अंदर से शुरू होती हैं, इसलिए कोई अचानक कॉल नहीं कर सकता। बातचीत अजीब लगे तो ब्लॉक या रिपोर्ट करें; दोनों तेज़ और सामान्य टूल हैं। वही अकाउंट iOS, Android और वेब पर चलता है।'],
    ],
    [
      'सिर्फ sigochat.com के आधिकारिक लिंक से डाउनलोड करें।',
      'शुरुआती चैट में सटीक पता और काम की जगह न बताएं।',
      'लंबा प्लान बनाने से पहले छोटा वीडियो कॉल आज़माएं।',
      'सीमाओं की अनदेखी हो तो जल्दी ब्लॉक या रिपोर्ट करें।',
    ],
  ),
  post(
    'hi', 'chat-guide', 'online-chat-guide-baat-cheet',
    'ऑनलाइन चैट गाइड: बातचीत को जीवित कैसे रखें',
    'वयस्कों के लिए आसान ऑनलाइन चैट गाइड: किसी खास बात से शुरू करें, बातचीत में बराबरी रखें, रफ़्तार पढ़ें और दिलचस्पी घटने पर विनम्रता से समाप्त करें।',
    'ऑनलाइन चैट गाइड: बातचीत को जीवित कैसे रखें।',
    'अच्छी बातचीत कोई शो नहीं होती। इसमें दो लोग छोटे-छोटे सच्चे ध्यान का आदान-प्रदान करते हैं। ये आदतें Sigo या किसी भी मैसेजिंग ऐप पर काम करती हैं और शुरुआत व अंत दोनों को आसान बनाती हैं।',
    [
      ['स्क्रिप्ट नहीं, अवलोकन से शुरू करें', 'प्रोफाइल से एक खास बात चुनें — जगह, शौक या फोटो — और उस पर कुछ सच्चा कहें। खास शुरुआत का जवाब देना आसान होता है और पता चलता है कि आपने व्यक्ति को देखा है।'],
      ['पूछें और बताएं, दोनों बराबर', 'जब एक ही सवाल पूछता रहे और दूसरा एक शब्द में जवाब दे तो बातचीत रुक जाती है। हर सवाल के साथ अपनी कहानी का छोटा हिस्सा भी जोड़ें ताकि सामने वाले के पास आगे बढ़ने की जगह हो।'],
      ['रफ़्तार समझें और शालीनता से समाप्त करें', 'धीमे जवाब, एक शब्द के उत्तर या वापस सवाल न आना यह संकेत है कि पीछे हटें। दिलचस्पी कम हो तो शुभकामनाएं देकर रुक जाएं; बंद करने की मोलभाव ज़रूरी नहीं। बात अच्छी चले तो दोनों के तैयार होने पर कॉल या नया विषय सुझाएं।'],
    ],
    [
      'प्रोफाइल की किसी खास बात से शुरुआत करें।',
      'सवालों के साथ छोटे निजी जवाब भी दें।',
      'ठंडे जवाब के बाद बार-बार फॉलो-अप न भेजें।',
      'गायब होने की जगह एक विनम्र वाक्य से बात खत्म करें।',
    ],
  ),

  ...WORLD_POSTS,
];
