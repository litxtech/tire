// Localized video-call guides for all 17 languages. Each post is written in
// its own language and reinforces consent-first video calls that start only
// from a private chat, with safety, privacy and translation tips.

function post(language, slug, title, description, h1, intro, sections, tips) {
  return {
    key: `${language}-video-call-guide`,
    language,
    topic: 'video-call-guide',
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

export const VIDEO_GUIDE_POSTS = [
  // ---------------------------------------------------------------- English
  post(
    'en', 'video-call-guide-chat-to-safe-call',
    'Video call guide: from private chat to a safe call',
    'How to move from private chat to a video call on Sigo: ask for consent, protect your background and location, use translation and know when to end the call.',
    'Video call guide: from private chat to a safe call.',
    'A video call is a step up from text, not a test. On Sigo, calls start only from an existing private chat, so you can build trust first, ask directly whether the other person wants to talk live, and keep the pace comfortable for both of you.',
    [
      ['Ask before you call', 'Consent is the first step, not a formality. Send a message asking whether they want to try a video call and when. Because calls begin from the conversation, nobody is surprised by a ring from a stranger. If the answer is “not yet”, keep chatting or simply try another day.'],
      ['Set the scene for privacy', 'Pick a quiet place and check what the camera will show behind you. Keep documents, house numbers, workplaces and family photos out of frame. Nearby discovery runs on approximate distance, so never share your exact address or live location during a call.'],
      ['Language, safety and ending the call', 'If you speak different languages, translate messages in the chat before the call so expectations are clear, and keep the original text visible when you need to check meaning. If anything feels uncomfortable, end the call, switch the camera off or block and report from the conversation. Sigo never broadcasts a call anywhere, so.'],
    ],
    [
      'Ask “would you like to video call?” before dialling.',
      'Tidy the background instead of showing your address.',
      'Agree on a short first call before a long one.',
      'End the call whenever you want; you do not owe an explanation.',
    ],
  ),

  // ---------------------------------------------------------------- Turkish
  post(
    'tr', 'goruntulu-arama-rehberi-sohbetten-guvenli-arama',
    'Görüntülü arama rehberi: sohbetten güvenli aramaya',
    'Sigo’da özel sohbetten görüntülü aramaya geçiş: rıza istemek, arka planı ve konumu korumak, çeviri kullanmak ve aramayı ne zaman bitireceğini bilmek.',
    'Görüntülü arama rehberi: sohbetten güvenli aramaya.',
    'Görüntülü arama metinden bir adım ötedir, sınav değildir. Sigo’da aramalar yalnızca mevcut bir özel sohbetten başlar; böylece önce güven kurabilir, karşındakinin canlı konuşmak isteyip istemediğini doğrudan sorabilir ve iki taraf için de rahat bir hız tutabilirsin.',
    [
      ['Aramadan önce sor', 'Rıza ilk adımdır, formalite değil. Karşındakine görüntülü arama denemek isteyip istemediğini ve ne zaman müsait olduğunu mesajla sor. Aramalar sohbetten başladığı için kimse yabancı bir zilden irkilmez. Cevap “henüz değil” ise yazışmaya devam et veya başka bir gün tekrar dene.'],
      ['Gizlilik için ortamı hazırla', 'Sessiz bir yer seç ve kameranın arkanızdaki göreceklerini kontrol et. Belgeleri, kapı numarasını, iş yerini ve aile fotoğraflarını kadraj dışında tut. Yakındaki keşif yaklaşık mesafeyle çalışır; arama sırasında tam adresini veya canlı konumunu asla paylaşma.'],
      ['Dil, güvenlik ve aramayı bitirmek', 'Farklı diller konuşuyorsanız beklentiler netleşsin diye aramadan önce sohbetteki mesajları çevir, anlamı kontrol etmek istediğinde orijinal metni görünür tut. Bir şey rahatsız ederse aramayı bitir, kamerayı kapat veya sohbetten engelle ve bildir. Sigo’da akış isteğe bağlıdır; araman hiçbir yere yayınlanmaz.'],
    ],
    [
      'Aramadan önce “görüntülü konuşmak ister misin?” diye sor.',
      'Adresini göstermek yerine arka planı düzenle.',
      'Uzun aramadan önce kısa bir ilk arama için anlaş.',
      'İstediğin an aramayı bitir; açıklama borçlu değilsin.',
    ],
  ),

  // ---------------------------------------------------------------- Spanish
  post(
    'es', 'guia-videollamada-del-chat-a-una-llamada-segura',
    'Guía de videollamada: del chat privado a una llamada segura',
    'Cómo pasar del chat privado a una videollamada en Sigo: pedir consentimiento, cuidar el fondo y la ubicación, usar la traducción y saber cuándo colgar.',
    'Guía de videollamada: del chat privado a una llamada segura.',
    'Una videollamada es un paso más allá del texto, no una prueba. En Sigo las llamadas solo empiezan desde un chat privado existente, así que puedes crear confianza primero, preguntar directamente si la otra persona quiere hablar en vivo y mantener un ritmo cómodo para ambos.',
    [
      ['Pregunta antes de llamar', 'El consentimiento es el primer paso, no un trámite. Escribe preguntando si quiere probar una videollamada y cuándo le viene bien. Como las llamadas nacen de la conversación, nadie recibe una llamada sorpresa de un desconocido. Si la respuesta es «todavía no», sigue charlando o prueba otro día.'],
      ['Prepara el escenario para tu privacidad', 'Elige un lugar tranquilo y mira qué verá la cámara detrás de ti. Deja fuera documentos, número de casa, lugar de trabajo y fotos familiares. El descubrimiento cercano usa distancia aproximada, así que nunca compartas tu dirección exacta ni tu ubicación en vivo durante una llamada.'],
      ['Idioma, seguridad y colgar', 'Si hablan idiomas distintos, traduce los mensajes en el chat antes de la llamada para aclarar expectativas y mantén visible el texto original cuando quieras comprobar el sentido. Si algo te incomoda, corta la llamada, apaga la cámara o bloquea y denuncia desde la conversación. Sigo no tiene muro público, así que tu llamada no se transmite en ningún sitio.'],
    ],
    [
      'Pregunta «¿quieres una videollamada?» antes de llamar.',
      'Ordena el fondo en lugar de mostrar tu dirección.',
      'Acuerda una primera llamada corta antes de una larga.',
      'Cuelga cuando quieras; no debes ninguna explicación.',
    ],
  ),

  // ---------------------------------------------------------------- Arabic
  post(
    'ar', 'dalil-mukalama-video-min-aldardasha-ila-mukalama-amina',
    'دليل مكالمة الفيديو: من الدردشة الخاصة إلى مكالمة آمنة',
    'كيف تنتقل من الدردشة الخاصة إلى مكالمة فيديو في Sigo: اطلب الموافقة، واحمِ خلفيتك وموقعك، واستخدم الترجمة، واعرف متى تنهي المكالمة.',
    'دليل مكالمة الفيديو: من الدردشة الخاصة إلى مكالمة آمنة.',
    'مكالمة الفيديو خطوة أبعد من النص وليست اختباراً. في Sigo تبدأ المكالمات فقط من دردشة خاصة قائمة، لذا يمكنك بناء الثقة أولاً، وسؤال الطرف الآخر مباشرة إن كان يرغب في التحدث المباشر، والحفاظ على وتيرة مريحة لكليكما.',
    [
      ['اسأل قبل الاتصال', 'الموافقة هي الخطوة الأولى لا إجراء شكلي. أرسل رسالة تسأل فيها إن كان يريد تجربة مكالمة فيديو ومتى يناسبه ذلك. لأن المكالمات تنطلق من المحادثة فلن يفاجأ أحد باتصال من غريب. إن كان الجواب «ليس الآن» فتابع الدردشة أو حاول يوماً آخر.'],
      ['هيّئ المكان لخصوصيتك', 'اختر مكاناً هادئاً وتفقد ما ستظهره الكاميرا خلفك. أبعد المستندات ورقم المنزل ومكان العمل وصور العائلة عن الإطار. يعتمد الاكتشاف القريب على مسافة تقريبية، لذلك لا تشارك عنوانك الدقيق أو موقعك المباشر أثناء المكالمة أبداً.'],
      ['اللغة والسلامة وإنهاء المكالمة', 'إذا اختلفت لغتيكما فترجم الرسائل في الدردشة قبل المكالمة لتوضيح التوقعات، وأبقِ النص الأصلي ظاهراً عندما تريد التحقق من المعنى. إن شعرت بأي إزعاج فأنهِ المكالمة أو أطفئ الكاميرا أو احظر وأبلغ من المحادثة. لا يوجد في Sigo فيد عام، لذا لا تُبث مكالمتك في أي مكان.'],
    ],
    [
      'اسأل «هل ترغب في مكالمة فيديو؟» قبل الاتصال.',
      'رتّب الخلفية بدلاً من إظهار عنوانك.',
      'اتفقا على مكالمة أولى قصيرة قبل مكالمة طويلة.',
      'أنهِ المكالمة متى شئت؛ لست مضطراً لتبرير ذلك.',
    ],
  ),

  // ---------------------------------------------------------------- Filipino
  post(
    'fil', 'gabay-video-call-mula-private-chat-sa-ligtas-na-tawag',
    'Gabay sa video call: mula private chat tungo sa ligtas na tawag',
    'Paano lumipat mula private chat tungo sa video call sa Sigo: humingi ng consent, protektahan ang background at lokasyon, gamitin ang translation at malaman kung kailan tatapusin.',
    'Gabay sa video call: mula private chat tungo sa ligtas na tawag.',
    'Ang video call ay isang hakbang mula sa text, hindi pagsusulit. Sa Sigo, nagsisimula lamang ang tawag mula sa existing na private chat, kaya makakabuo ka muna ng tiwala, magtanong nang diretso kung gustong mag-usap nang live ang kabila, at panatilihin ang komportableng bilis para sa inyong dalawa.',
    [
      ['Magtanong bago tumawag', 'Ang consent ang unang hakbang, hindi pormalidad. Magpadala ng mensahe na nagtatanong kung gusto nilang subukan ang video call at kung kailan sila available. Dahil sa conversation nagsisimula ang tawag, walang nagugulat sa ring mula sa estranghero. Kung ang sagot ay “hindi pa”, magpatuloy sa chat o subukan sa ibang araw.'],
      ['Ihanda ang lugar para sa privacy', 'Pumili ng tahimik na lugar at tingnan kung ano ang makikita ng camera sa likod mo. Ilayo sa frame ang dokumento, house number, workplace at family photos. Ang nearby discovery ay gumagamit ng approximate distance, kaya huwag ibahagi ang eksaktong address o live location habang tumatawag.'],
      ['Wika, kaligtasan at pagtapos', 'Kung magkaiba ang wika ninyo, i-translate ang mga mensahe sa chat bago ang tawag para malinaw ang inaasahan, at panatilihing nakikita ang orihinal na text kapag kailangang suriin ang kahulugan. Kung may hindi komportable, tapusin ang tawag, patayin ang camera o i-block at i-report mula sa conversation. Hindi ibinobroadcast ang personal mong tawag sa Sigo; ang live rooms ay hiwalay at opt-in.'],
    ],
    [
      'Magtanong ng “gusto mo bang mag-video call?” bago tumawag.',
      'Ayusin ang background sa halip na ipakita ang address.',
      'Magkasundo sa maikling unang tawag bago ang mahaba.',
      'Tapusin ang tawag kahit kailan; hindi mo kailangang magpaliwanag.',
    ],
  ),

  // ---------------------------------------------------------------- Portuguese
  post(
    'pt', 'guia-videochamada-do-chat-privado-para-uma-chamada-segura',
    'Guia de videochamada: do chat privado a uma chamada segura',
    'Como passar do chat privado para uma videochamada no Sigo: peça consentimento, proteja o fundo e a localização, use a tradução e saiba quando encerrar.',
    'Guia de videochamada: do chat privado a uma chamada segura.',
    'Uma videochamada é um passo além do texto, não uma prova. No Sigo, as chamadas só começam a partir de um chat privado existente, então você pode criar confiança primeiro, perguntar diretamente se a outra pessoa quer falar ao vivo e manter um ritmo confortável para os dois.',
    [
      ['Pergunte antes de ligar', 'Consentimento é o primeiro passo, não formalidade. Envie uma mensagem perguntando se a pessoa quer tentar uma videochamada e quando fica bem. Como as chamadas nascem da conversa, ninguém é surpreendido por um toque de um desconhecido. Se a resposta for “ainda não”, continue conversando ou tente outro dia.'],
      ['Prepare o cenário para sua privacidade', 'Escolha um lugar silencioso e veja o que a câmera mostrará atrás de você. Deixe documentos, número da casa, local de trabalho e fotos de família fora do enquadramento. A descoberta próxima usa distância aproximada, então nunca compartilhe seu endereço exato ou localização ao vivo durante a chamada.'],
      ['Idioma, segurança e encerramento', 'Se falam idiomas diferentes, traduza as mensagens no chat antes da chamada para deixar as expectativas claras e mantenha o texto original visível quando precisar conferir o sentido. Se algo incomodar, encerre a chamada, desligue a câmera ou bloqueie e denuncie pela conversa. O Sigo não tem feed público, então sua chamada não é transmitida em lugar nenhum.'],
    ],
    [
      'Pergunte “quer fazer uma videochamada?” antes de ligar.',
      'Organize o fundo em vez de mostrar seu endereço.',
      'Combine uma primeira chamada curta antes de uma longa.',
      'Encerre a chamada quando quiser; você não deve explicações.',
    ],
  ),

  // ---------------------------------------------------------------- French
  post(
    'fr', 'guide-appel-video-du-chat-prive-a-un-appel-sur',
    'Guide d’appel vidéo : du chat privé à un appel serein',
    'Comment passer du chat privé à un appel vidéo sur Sigo : demander le consentement, protéger votre arrière-plan et votre position, utiliser la traduction et savoir raccrocher.',
    'Guide d’appel vidéo : du chat privé à un appel serein.',
    'Un appel vidéo est une étape au-delà du texte, pas un examen. Sur Sigo, les appels ne démarrent que depuis un chat privé existant : vous créez la confiance d’abord, demandez directement si l’autre personne souhaite parler en direct et gardez un rythme confortable pour vous deux.',
    [
      ["Demandez avant d'appeler", "Le consentement est la première étape, pas une formalité. Envoyez un message demandant si la personne veut essayer un appel vidéo et quand cela lui convient. Comme les appels partent de la conversation, personne n'est surpris par une sonnerie d'inconnu. Si la réponse est « pas encore », continuez à discuter ou réessayez un autre jour."],
      ['Préparez le décor pour votre vie privée', "Choisissez un endroit calme et regardez ce que la caméra montrera derrière vous. Laissez hors champ documents, numéro de rue, lieu de travail et photos de famille. La découverte à proximité utilise une distance approximative : ne partagez jamais votre adresse exacte ni votre position en direct pendant l'appel."],
      ['Langue, sécurité et fin d’appel', "Si vous parlez des langues différentes, traduisez les messages dans le chat avant l'appel pour clarifier les attentes et gardez le texte original visible quand vous vérifiez le sens. Si quelque chose vous met mal à l'aise, raccrochez, coupez la caméra ou bloquez et signalez depuis la conversation. Sigo n'a un fil optionnel : votre appel n'est diffusé nulle part."],
    ],
    [
      'Demandez « on essaie un appel vidéo ? » avant d’appeler.',
      'Rangez l’arrière-plan plutôt que d’afficher votre adresse.',
      'Convenez d’un premier appel court avant un long.',
      'Raccrochez quand vous voulez ; vous ne devez aucune explication.',
    ],
  ),

  // ---------------------------------------------------------------- German
  post(
    'de', 'videoanruf-ratgeber-vom-privaten-chat-zum-sicheren-anruf',
    'Videoanruf-Ratgeber: vom privaten Chat zum sicheren Anruf',
    'So wechseln Sie auf Sigo vom privaten Chat zum Videoanruf: Zustimmung fragen, Hintergrund und Standort schützen, Übersetzung nutzen und wissen, wann Sie auflegen.',
    'Videoanruf-Ratgeber: vom privaten Chat zum sicheren Anruf.',
    'Ein Videoanruf ist ein Schritt weiter als Text, keine Prüfung. Auf Sigo starten Anrufe nur aus einem bestehenden privaten Chat, sodass Sie zuerst Vertrauen aufbauen, direkt fragen können, ob die andere Person live sprechen möchte, und ein angenehmes Tempo für beide halten.',
    [
      ['Vor dem Anruf fragen', 'Zustimmung ist der erste Schritt, keine Formsache. Schreiben Sie, ob die Person einen Videoanruf ausprobieren möchte und wann es passt. Da Anrufe aus der Unterhaltung entstehen, wird niemand von einem fremden Klingeln überrascht. Lautet die Antwort „noch nicht“, chatten Sie weiter oder versuchen Sie es an einem anderen Tag.'],
      ['Die Umgebung für Ihre Privatsphäre vorbereiten', 'Wählen Sie einen ruhigen Ort und prüfen Sie, was die Kamera hinter Ihnen zeigt. Halten Sie Dokumente, Hausnummer, Arbeitsplatz und Familienfotos aus dem Bild. Die Umgebungssuche arbeitet mit ungefährer Entfernung, daher teilen Sie während des Anrufs niemals Ihre genaue Adresse oder Ihren Live-Standort.'],
      ['Sprache, Sicherheit und Auflegen', 'Sprechen Sie verschiedene Sprachen, übersetzen Sie Nachrichten vor dem Anruf im Chat, um Erwartungen zu klären, und lassen Sie den Originaltext sichtbar, wenn Sie die Bedeutung prüfen. Wenn sich etwas unangenehm anfühlt, beenden Sie den Anruf, schalten Sie die Kamera aus oder blockieren und melden Sie aus der Unterhaltung. Sigo hat einen optionalen Feed, Ihr Anruf wird nirgendwo übertragen.'],
    ],
    [
      'Fragen Sie „Möchtest du videochatten?“ vor dem Anruf.',
      'Räumen Sie den Hintergrund auf, statt Ihre Adresse zu zeigen.',
      'Verabreden Sie einen kurzen ersten Anruf vor einem langen.',
      'Beenden Sie den Anruf jederzeit; Sie schulden keine Erklärung.',
    ],
  ),

  // ---------------------------------------------------------------- Russian
  post(
    'ru', 'gid-po-videozvonkam-ot-chata-k-bezopasnomu-zvonku',
    'Гид по видеозвонкам: от чата к безопасному звонку',
    'Как перейти от личного чата к видеозвонку в Sigo: спросить согласие, защитить фон и местоположение, использовать перевод и вовремя завершить разговор.',
    'Гид по видеозвонкам: от чата к безопасному звонку.',
    'Видеозвонок — шаг дальше текста, а не экзамен. В Sigo звонки начинаются только из существующего личного чата, поэтому вы сначала создаёте доверие, прямо спрашиваете, хочет ли собеседник говорить вживую, и держите комфортный темп для обоих.',
    [
      ['Спросите перед звонком', 'Согласие — первый шаг, а не формальность. Напишите, хочет ли человек попробовать видеозвонок и когда ему удобно. Поскольку звонок идёт из переписки, никто не получает неожиданный вызов от незнакомца. Если ответ «ещё нет», продолжайте общаться или попробуйте в другой день.'],
      ['Подготовьте фон для приватности', 'Выберите тихое место и проверьте, что камера покажет позади вас. Уберите из кадра документы, номер дома, рабочее место и семейные фото. Поиск рядом использует приблизительное расстояние, поэтому никогда не делитесь точным адресом или геолокацией во время звонка.'],
      ['Язык, безопасность и завершение', 'Если вы говорите на разных языках, переведите сообщения в чате до звонка, чтобы прояснить ожидания, и оставляйте исходный текст видимым, когда проверяете смысл. Если что-то некомфортно, завершите звонок, выключите камеру или заблокируйте и пожалуйтесь из переписки. В Sigo публичная лента необязательна, ваш звонок нигде не транслируется.'],
    ],
    [
      'Спросите «хочешь видеозвонок?» перед набором.',
      'Приберите фон вместо того, чтобы показывать адрес.',
      'Договоритесь о коротком первом звонке до долгого.',
      'Завершайте звонок когда угодно; вы не обязаны объясняться.',
    ],
  ),

  // ---------------------------------------------------------------- Hindi
  post(
    'hi', 'video-call-guide-chat-se-safe-call-tak',
    'वीडियो कॉल गाइड: प्राइवेट चैट से सुरक्षित कॉल तक',
    'Sigo पर प्राइवेट चैट से वीडियो कॉल तक कैसे जाएँ: सहमति लें, बैकग्राउंड और लोकेशन सुरक्षित रखें, अनुवाद का उपयोग करें और कॉल कब खत्म करना है जानें।',
    'वीडियो कॉल गाइड: प्राइवेट चैट से सुरक्षित कॉल तक।',
    'वीडियो कॉल टेक्स्ट से आगे का कदम है, परीक्षा नहीं। Sigo पर कॉल केवल मौजूदा प्राइवेट चैट से शुरू होती है, इसलिए आप पहले भरोसा बना सकते हैं, सामने वाले से सीधे पूछ सकते हैं कि वह लाइव बात करना चाहता है या नहीं, और दोनों के लिए आरामदायक रफ्तार रख सकते हैं।',
    [
      ['कॉल से पहले पूछें', 'सहमति पहला कदम है, औपचारिकता नहीं। संदेश भेजकर पूछें कि क्या वह वीडियो कॉल आज़माना चाहता है और कब सुविधा है। चूँकि कॉल बातचीत से शुरू होती है, किसी अजनबी की घंटी से कोई चौंकता नहीं। जवाब “अभी नहीं” हो तो चैट जारी रखें या किसी और दिन कोशिश करें।'],
      ['प्राइवेसी के लिए माहौल तैयार करें', 'शांत जगह चुनें और देखें कि कैमरे के पीछे क्या दिखेगा। दस्तावेज़, घर का नंबर, कार्यस्थल और पारिवारिक तस्वीरें फ्रेम से बाहर रखें। नज़दीकी खोज अनुमानित दूरी पर चलती है, इसलिए कॉल के दौरान अपना सटीक पता या लाइव लोकेशन कभी साझा न करें।'],
      ['भाषा, सुरक्षा और कॉल समाप्त करना', 'अगर भाषाएँ अलग हैं तो कॉल से पहले चैट में संदेशों का अनुवाद करके उम्मीदें साफ करें और अर्थ जाँचते समय मूल पाठ दिखता रखें। कुछ असहज लगे तो कॉल खत्म करें, कैमरा बंद करें या बातचीत से ब्लॉक और रिपोर्ट करें। Sigo में सार्वजनिक फ़ीड नहीं है, इसलिए आपकी कॉल कहीं प्रसारित नहीं होती।'],
    ],
    [
      'डायल करने से पहले पूछें “क्या वीडियो कॉल करें?”',
      'पता दिखाने के बजाय बैकग्राउंड साफ करें।',
      'लंबी कॉल से पहले छोटी पहली कॉल तय करें।',
      'जब चाहें कॉल खत्म करें; सफाई देना जरूरी नहीं।',
    ],
  ),

  // ---------------------------------------------------------------- Indonesian
  post(
    'id', 'panduan-panggilan-video-dari-obrolan-ke-panggilan-aman',
    'Panduan panggilan video: dari obrolan privat ke panggilan aman',
    'Cara beralih dari obrolan privat ke panggilan video di Sigo: minta persetujuan, lindungi latar dan lokasi, gunakan terjemahan, dan tahu kapan mengakhiri panggilan.',
    'Panduan panggilan video: dari obrolan privat ke panggilan aman.',
    'Panggilan video adalah langkah lebih jauh dari teks, bukan ujian. Di Sigo, panggilan hanya dimulai dari obrolan privat yang sudah ada, jadi Anda bisa membangun kepercayaan dulu, bertanya langsung apakah lawan bicara ingin berbicara langsung, dan menjaga ritme yang nyaman untuk keduanya.',
    [
      ['Tanyakan sebelum menelepon', 'Persetujuan adalah langkah pertama, bukan formalitas. Kirim pesan menanyakan apakah dia ingin mencoba panggilan video dan kapan waktu yang pas. Karena panggilan berasal dari percakapan, tak ada yang kaget oleh deringan orang asing. Jika jawabannya “belum”, lanjutkan mengobrol atau coba hari lain.'],
      ['Siapkan latar untuk privasi', 'Pilih tempat tenang dan periksa apa yang akan terlihat kamera di belakang Anda. Jauhkan dokumen, nomor rumah, tempat kerja, dan foto keluarga dari bingkai. Penemuan terdekat memakai jarak perkiraan, jadi jangan pernah membagikan alamat tepat atau lokasi langsung saat menelepon.'],
      ['Bahasa, keamanan, dan mengakhiri panggilan', 'Jika bahasa berbeda, terjemahkan pesan di obrolan sebelum panggilan agar ekspektasi jelas dan biarkan teks asli tetap terlihat saat memeriksa makna. Jika ada yang tidak nyaman, akhiri panggilan, matikan kamera, atau blokir dan laporkan dari percakapan. Sigo tidak punya feed publik, jadi panggilan Anda tidak disiarkan di mana pun.'],
    ],
    [
      'Tanyakan “mau panggilan video?” sebelum menelepon.',
      'Rapikan latar daripada menunjukkan alamat Anda.',
      'Sepakati panggilan pertama yang singkat sebelum yang panjang.',
      'Akhiri panggilan kapan saja; Anda tidak perlu memberi alasan.',
    ],
  ),

  // ---------------------------------------------------------------- Thai
  post(
    'th', 'khu-mue-video-call-jak-chat-suan-tua-thueng-karphopthi-thi-plodphai',
    'คู่มือวิดีโอคอล: จากแชทส่วนตัวสู่การคุยที่ปลอดภัย',
    'วิธีเปลี่ยนจากแชทส่วนตัวเป็นวิดีโอคอลบน Sigo: ขอความยินยอม ปกป้องฉากหลังและตำแหน่ง ใช้การแปล และรู้ว่าจะวางสายเมื่อไหร่',
    'คู่มือวิดีโอคอล: จากแชทส่วนตัวสู่การคุยที่ปลอดภัย',
    'วิดีโอคอลเป็นอีกก้าวจากข้อความ ไม่ใช่การสอบ บน Sigo การโทรเริ่มได้จากแชทส่วนตัวที่มีอยู่เท่านั้น คุณจึงสร้างความไว้วางใจก่อน ถามตรง ๆ ว่าอีกฝ่ายอยากคุยสดไหม และรักษาจังหวะที่สบายสำหรับทั้งสองคน',
    [
      ['ถามก่อนโทร', 'ความยินยอมคือขั้นตอนแรก ไม่ใช่พิธีการ ส่งข้อความถามว่าอยากลองวิดีโอคอลไหมและสะดวกเมื่อไหร่ เพราะการโทรมาจากบทสนทนา จึงไม่มีใครตกใจกับเสียงเรียกจากคนแปลกหน้า หากคำตอบคือ “ยังไม่พร้อม” ก็คุยต่อหรือลองวันอื่น'],
      ['จัดฉากเพื่อความเป็นส่วนตัว', 'เลือกที่เงียบและดูว่ากล้องจะเห็นอะไรด้านหลังคุณ เก็บเอกสาร บ้านเลขที่ ที่ทำงาน และรูปครอบครัวออกจากเฟรม การค้นหาคนใกล้เคียงใช้ระยะทางโดยประมาณ จึงไม่ควรแชร์ที่อยู่จริงหรือตำแหน่งสดระหว่างโทร'],
      ['ภาษา ความปลอดภัย และการวางสาย', 'หากพูดคนละภาษา ให้แปลข้อความในแชทก่อนโทรเพื่อให้เข้าใจตรงกัน และเปิดข้อความต้นฉบับไว้เมื่อต้องตรวจสอบความหมาย หากรู้สึกไม่สบายใจ ให้วางสาย ปิดกล้อง หรือบล็อกและรายงานจากบทสนทนา ใน Sigo การโพสต์เป็นตัวเลือก การโทรของคุณจึงไม่ถูกออกอากาศที่ใด'],
    ],
    [
      'ถามว่า “อยากวิดีโอคอลไหม” ก่อนกดโทร',
      'จัดฉากหลังแทนการโชว์ที่อยู่',
      'ตกลงคอลแรกให้สั้นก่อนคอลยาว',
      'วางสายเมื่อไหร่ก็ได้ ไม่ต้องหาคำอธิบาย',
    ],
  ),

  // ---------------------------------------------------------------- Japanese
  post(
    'ja', 'video-call-guide-chat-kara-anzen-na-tsuwa-e',
    'ビデオ通話ガイド：チャットから安全な通話へ',
    'Sigo のチャットからビデオ通話へ進む方法。同意を確かめ、背景と位置情報を守り、翻訳を活用し、切るタイミングを知るための実践ガイドです。',
    'ビデオ通話ガイド：チャットから安全な通話へ。',
    'ビデオ通話はテキストの次の一歩で、試験ではありません。Sigo では既存のプライベートチャットからしか通話を始められないため、まず信頼を築き、相手がライブで話したいか直接尋ね、二人にとって心地よいペースを保てます。',
    [
      ['かける前に尋ねる', '同意が最初の一歩で、形式的なものではありません。「ビデオ通話を試してみない？」と都合をメッセージで聞きます。会話から始まるので、見知らぬ人からの突然の着信に驚くことはありません。「まだいい」という返事なら、チャットを続けるか別の日に試しましょう。'],
      ['プライバシーのために背景を整える', '静かな場所を選び、カメラの後ろに何が映るか確認します。書類、自宅番号、職場、家族写真を枠の外に置きましょう。近くの検索はおおよその距離を使うので、通話中に正確な住所や現在地を共有しないでください。'],
      ['言語・安全・通話の終え方', '言語が違う場合は通話前にチャットでメッセージを翻訳して期待をそろえ、意味を確認するときは原文も表示しておきます。少しでも不安なら通話を切り、カメラをオフにし、会話画面からブロックや報告をします。Sigo には公開フィードがないため、通話が配信されることはありません。'],
    ],
    [
      'かける前に「ビデオ通話する？」と確認する。',
      '住所を見せる代わりに背景を片付ける。',
      '長い通話の前に短い初回通話を決める。',
      'いつ切ってもいい。理由を説明する必要はない。',
    ],
  ),

  // ---------------------------------------------------------------- Korean
  post(
    'ko', 'video-call-guide-chaeting-eseo-anjeonhan-tonghwa',
    '영상 통화 가이드: 채팅에서 안전한 통화까지',
    'Sigo 채팅에서 영상 통화로 넘어가는 방법: 동의를 구하고 배경과 위치를 지키고 번역을 활용하며 통화를 끝낼 때를 아는 실전 안내.',
    '영상 통화 가이드: 채팅에서 안전한 통화까지.',
    '영상 통화는 문자보다 한 단계 나아간 것이지 시험이 아닙니다. Sigo 통화는 이미 있는 비공개 채팅에서만 시작되므로 먼저 신뢰를 쌓고, 상대가 실시간 대화를 원하는지 직접 묻고, 둘 다 편한 속도를 유지할 수 있습니다.',
    [
      ['걸기 전에 묻기', '동의는 형식이 아니라 첫 단계입니다. 영상 통화를 해볼지, 언제 괜찮은지 메시지로 물어보세요. 통화가 대화에서 시작되므로 낯선 사람의 벨 소리에 놀랄 일은 없습니다. “아직은”이라는 답이면 채팅을 이어가거나 다른 날 다시 시도하세요.'],
      ['개인정보를 위해 배경 정리', '조용한 곳을 고르고 카메라 뒤에 무엇이 보이는지 확인하세요. 서류, 집 번호, 직장, 가족 사진을 화면 밖으로 치우세요. 근처 탐색은 대략적인 거리를 사용하므로 통화 중 정확한 주소나 실시간 위치를 절대 공유하지 마세요.'],
      ['언어, 안전, 통화 종료', '언어가 다르면 통화 전에 채팅에서 메시지를 번역해 기대를 맞추고 의미를 확인할 때 원문도 보이게 두세요. 불편하면 통화를 끊거나 카메라를 끄거나 대화에서 차단·신고하세요. Sigo에는 공개 피드가 없으므로 통화가 어디에도 방송되지 않습니다.'],
    ],
    [
      '걸기 전에 “영상 통화할래?”라고 묻는다.',
      '주소를 보여주기보다 배경을 정리한다.',
      '긴 통화 전에 짧은 첫 통화를 약속한다.',
      '원할 때 끊어도 된다. 설명할 의무는 없다.',
    ],
  ),

  // ---------------------------------------------------------------- Chinese
  post(
    'zh', 'shipin-tonghua-zhinan-cong-siliao-dao-anquan-tonghua',
    '视频通话指南：从私密聊天到安全通话',
    '如何在 Sigo 从私密聊天进入视频通话：先征得同意，保护背景与位置，善用翻译，并知道何时结束通话。',
    '视频通话指南：从私密聊天到安全通话。',
    '视频通话是文字聊天的下一步，而不是考试。在 Sigo，通话只能从已有的私密聊天发起，因此你可以先建立信任，直接询问对方是否愿意实时聊天，并保持双方都舒服的节奏。',
    [
      ['通话前先询问', '同意是第一步，不是形式。先发消息询问对方是否想试试视频通话以及何时方便。因为通话从对话发起，没人会被陌生人的来电吓到。如果回答是“还不方便”，就继续聊天或改天再试。'],
      ['为隐私布置环境', '选择安静的地方，检查镜头后方会拍到什么。把文件、门牌号、工作场所和家人照片移出画面。附近发现只使用大致距离，所以通话时绝不要分享精确地址或实时位置。'],
      ['语言、安全与结束通话', '如果语言不同，通话前先在聊天里翻译消息以明确预期，核对意思时保留原文可见。如果感到不适，可以结束通话、关闭摄像头，或在对话中拉黑并举报。你在 Sigo 的通话默认私密，除非自己开直播，否则不会被广播出去。'],
    ],
    [
      '拨打前先问“要不要视频通话？”',
      '整理背景，而不是展示你的住址。',
      '长时间通话前先约定一次简短通话。',
      '想结束就结束，不需要解释理由。',
    ],
  ),

  // ---------------------------------------------------------------- Malay
  post(
    'ms', 'panduan-panggilan-video-dari-sembang-ke-panggilan-selamat',
    'Panduan panggilan video: dari sembang peribadi ke panggilan selamat',
    'Cara beralih dari sembang peribadi ke panggilan video di Sigo: minta persetujuan, lindungi latar dan lokasi, guna terjemahan dan tahu bila perlu menamatkan.',
    'Panduan panggilan video: dari sembang peribadi ke panggilan selamat.',
    'Panggilan video ialah langkah selepas teks, bukan ujian. Di Sigo, panggilan hanya bermula daripada sembang peribadi yang sedia ada, jadi anda boleh bina kepercayaan dahulu, tanya terus sama ada pasangan mahu bercakap langsung dan kekalkan rentak selesa untuk kedua-dua pihak.',
    [
      ['Tanya sebelum memanggil', 'Persetujuan ialah langkah pertama, bukan formaliti. Hantar mesej bertanya sama ada dia mahu mencuba panggilan video dan bila sesuai. Kerana panggilan bermula daripada perbualan, tiada sesiapa terkejut dengan bunyi loceng orang asing. Jika jawapannya “belum lagi”, teruskan sembang atau cuba hari lain.'],
      ['Sediakan latar untuk privasi', 'Pilih tempat tenang dan periksa apa yang kamera akan tunjukkan di belakang anda. Jauhkan dokumen, nombor rumah, tempat kerja dan gambar keluarga daripada bingkai. Penemuan berdekatan menggunakan jarak anggaran, jadi jangan sekali-kali kongsi alamat tepat atau lokasi langsung semasa panggilan.'],
      ['Bahasa, keselamatan dan menamatkan panggilan', 'Jika bahasa berbeza, terjemah mesej dalam sembang sebelum panggilan supaya jangkaan jelas dan biarkan teks asal kelihatan apabila menyemak makna. Jika ada rasa tidak selesa, tamatkan panggilan, matikan kamera atau sekat dan laporkan daripada perbualan. Sigo suapan adalah pilihan, jadi panggilan anda tidak disiarkan di mana-mana.'],
    ],
    [
      'Tanya “nak buat panggilan video?” sebelum mendail.',
      'Kemaskan latar daripada menunjukkan alamat anda.',
      'Setuju panggilan pertama yang pendek sebelum yang panjang.',
      'Tamatkan panggilan bila-bila masa; anda tidak perlu memberi alasan.',
    ],
  ),

  // ---------------------------------------------------------------- Persian
  post(
    'fa', 'rahnamaye-tamas-video-az-goftogo-ta-tamase-amin',
    'راهنمای تماس ویدیویی: از گفتگوی خصوصی تا تماس امن',
    'چگونه در Sigo از گفتگوی خصوصی به تماس ویدیویی بروید: رضایت بگیرید، پس‌زمینه و موقعیت را محافظت کنید، از ترجمه استفاده کنید و بدانید چه زمانی تماس را تمام کنید.',
    'راهنمای تماس ویدیویی: از گفتگوی خصوصی تا تماس امن.',
    'تماس ویدیویی یک قدم فراتر از متن است، نه یک آزمون. در Sigo تماس‌ها فقط از گفتگوی خصوصی موجود شروع می‌شوند، بنابراین می‌توانید ابتدا اعتماد بسازید، مستقیم بپرسید طرف مقابل می‌خواهد زنده صحبت کند یا نه و ریتمی راحت برای هر دو نگه دارید.',
    [
      ['قبل از تماس بپرسید', 'رضایت اولین قدم است، نه تشریفات. پیام بفرستید و بپرسید آیا می‌خواهد تماس ویدیویی را امتحان کند و چه زمانی مناسب است. چون تماس از گفتگو شروع می‌شود کسی با زنگ غریبه غافلگیر نمی‌شود. اگر پاسخ «هنوز نه» بود، گفتگو را ادامه دهید یا روز دیگری امتحان کنید.'],
      ['صحنه را برای حریم خصوصی آماده کنید', 'جای آرامی انتخاب کنید و ببینید دوربین پشت شما چه چیزی را نشان می‌دهد. مدارک، شماره خانه، محل کار و عکس‌های خانوادگی را از کادر دور کنید. کاوش نزدیک از فاصله تقریبی استفاده می‌کند، پس هرگز آدرس دقیق یا موقعیت زنده خود را در تماس به اشتراک نگذارید.'],
      ['زبان، امنیت و پایان تماس', 'اگر زبانتان متفاوت است پیش از تماس پیام‌ها را در گفتگو ترجمه کنید تا انتظارات روشن شود و هنگام بررسی معنا متن اصلی را قابل مشاهده نگه دارید. اگر چیزی ناخوشایند بود تماس را قطع کنید، دوربین را خاموش کنید یا از گفتگو مسدود و گزارش دهید. Sigo فید عمومی اختیاری است، پس تماس شما جایی پخش نمی‌شود.'],
    ],
    [
      'پیش از تماس بپرسید «تماس ویدیویی می‌خواهی؟»',
      'به‌جای نشان دادن آدرس، پس‌زمینه را مرتب کنید.',
      'قبل از تماس طولانی، اولین تماس کوتاه را توافق کنید.',
      'هر وقت خواستید قطع کنید؛ لازم نیست توضیح دهید.',
    ],
  ),
];
