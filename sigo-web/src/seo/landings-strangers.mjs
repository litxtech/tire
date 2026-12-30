// "Talk to strangers online" landing pages in all 17 languages.
// Profile-first, adults-only 18+, no random roulette or public rooms.

function page(language, slug, title, description, h1, intro, sections, faqs) {
  return {
    key: `${language}-strangers`,
    language,
    topic: 'strangers',
    slug,
    meta: { title, description },
    h1,
    intro,
    sections: sections.map(([h, p]) => ({ h, p })),
    faqs: faqs.map(([q, a]) => ({ q, a })),
  };
}

export const STRANGERS_LANDINGS = [
  page('en', 'talk-to-strangers-online',
    'Talk to strangers online safely: profile-first, not random roulette',
    'How to talk to strangers online without a random roulette. See how Sigo keeps the first step profile-based, why calls need consent, and the basic safety rules for adults 18+.',
    'Talk to strangers online without being dropped into a random camera call.',
    'Talking to strangers online can be fun and low-pressure, but random roulette often puts your camera in front of someone before you know anything about them. Sigo flips the order: you see a nearby adult profile first, start with a private message, and only move to a call when both people agree.',
    [
      ['Profile first, message second, camera last', 'In Sigo you browse nearby profiles by approximate distance, open one that looks interesting and send a private message. Nothing opens your camera automatically: matches come from real profiles, calls start from a chat, and the feed and live rooms are optional. The pace is yours: if a conversation does not feel right, you can stop and block.'],
      ['Calls happen only with consent', 'A voice or video call starts from inside an existing chat, and both people need to accept. If your languages differ, the chat can translate messages first so you can decide whether a call makes sense. You can decline any request without explaining why.'],
      ['Safety rules for talking to strangers', 'Never send money, gift cards or codes to someone you just met, and keep your exact address, workplace and live location private. You must be 18 or older to use Sigo. Use report and block in profiles, chats and calls if someone pressures you for photos, money or off-app contact.'],
    ],
    [
      ['Is Sigo a random stranger chat?', 'No. Sigo is not a random roulette or anonymous chatroom. You choose a nearby adult profile, send a private message and calls start only from an existing chat with consent.'],
      ['Can I refuse a camera call?', 'Yes. Calls are never automatic. You can decline any voice or video request and keep the conversation in text; nobody is penalized for saying no.'],
      ['What should I never share with a stranger?', 'Never share bank details, verification codes, gift cards, your exact home address or live location. Keep the conversation in the app and report anyone who pressures you.'],
    ]
  ),
  page('tr', 'yabancilarla-sohbet',
    'Yabancılarla sohbet: rastgele rulet değil, güvenli ilk adım',
    'Yabancılarla sohbet ederken rastgele kameraya düşmeden nasıl başlanır? Sigo’da ilk adımın profil olduğunu, aramanın neden onay gerektirdiğini ve 18+ güvenlik kurallarını öğren.',
    'Rastgele kameralı aramaya düşmeden yabancılarla sohbet.',
    'Yabancılarla çevrimiçi sohbet eğlenceli olabilir; ancak rastgele rulet kameranı daha karşındakini tanımadan açabilir. Sigo sırayı değiştirir: önce yakınındaki yetişkin profilini görürsün, özel mesajla başlarsın ve aramaya yalnızca iki taraf da istediğinde geçersin.',
    [
      ['Önce profil, sonra mesaj, en son kamera', 'Sigo’da yakınındaki profilleri yaklaşık mesafeyle görür, ilgini çekenle özel mesaj başlatırsın. Kameranı kimse otomatik açmaz; rastgele eşleşme yoktur; akış, canlı yayın ve grup odası ise isteğe bağlıdır. Tempoyu sen belirlersin; sohbet sana iyi gelmezse durdurup engelleyebilirsin.'],
      ['Arama yalnızca karşılıklı onayla başlar', 'Sesli veya görüntülü arama mevcut sohbetin içinden başlar ve iki tarafın da kabul etmesi gerekir. Dilleriniz farklıysa sohbet, aramanın mantıklı olup olmadığına karar vermen için önce mesajları çevirebilir. Gerekçe açıklamadan herhangi bir isteği reddedebilirsin.'],
      ['Yabancılarla sohbet güvenlik kuralları', 'Yeni tanıştığın birine asla para, hediye kartı veya kod gönderme; tam adresini, iş yerini ve canlı konumunu gizli tut. Sigo’yu kullanmak için 18 yaşında veya daha büyük olmalısın. Fotoğraf, para ya da uygulama dışı iletişim için baskı yapılırsa profil, sohbet ve aramalardaki bildir ve engelle araçlarını kullan.'],
    ],
    [
      ['Sigo rastgele yabancı sohbeti mi?', 'Hayır. Sigo rastgele rulet veya anonim sohbet odası değildir. Yakınındaki yetişkin profilini seçer, özel mesaj yazarsın ve aramalar yalnızca mevcut sohbetten karşılıklı onayla başlar.'],
      ['Kameralı aramayı reddedebilir miyim?', 'Evet. Aramalar asla otomatik değildir. Herhangi bir sesli veya görüntülü isteği reddedip sohbete yazıyla devam edebilirsin; hayır demek için kimse cezalandırılmaz.'],
      ['Bir yabancıyla asla ne paylaşmamalıyım?', 'Banka bilgilerini, doğrulama kodlarını, hediye kartlarını, tam ev adresini veya canlı konumunu asla paylaşma. Sohbeti uygulama içinde tut ve baskı yapan kişiyi bildir.'],
    ]
  ),
  page('es', 'hablar-con-desconocidos-online',
    'Hablar con desconocidos online sin ruleta aleatoria: cómo empezar',
    '¿Cómo hablar con desconocidos online sin entrar en una videollamada aleatoria? En Sigo el perfil va primero, las llamadas necesitan consentimiento y hay reglas claras para 18+.',
    'Hablar con desconocidos online sin caer en una llamada de cámara aleatoria.',
    'Hablar con desconocidos online puede ser entretenido, pero la ruleta aleatoria a veces abre tu cámara antes de saber nada de la otra persona. Sigo invierte el orden: primero ves un perfil adulto cercano, empiezas con un mensaje privado y solo pasas a una llamada cuando ambos quieren.',
    [
      ['Perfil primero, mensaje después, cámara al final', 'En Sigo exploras perfiles cercanos por distancia aproximada, abres el que te interesa y envías un mensaje privado. Nadie abre tu cámara automáticamente y no hay emparejamiento aleatorio, muro público, transmisión en vivo ni salas de grupo. Tú marcas el ritmo: si la conversación no va bien, puedes parar y bloquear.'],
      ['Las llamadas solo con consentimiento', 'La llamada de voz o vídeo empieza dentro de un chat existente y ambas personas deben aceptar. Si los idiomas son distintos, el chat puede traducir los mensajes primero para que decidas si la llamada tiene sentido. Puedes rechazar cualquier solicitud sin explicar por qué.'],
      ['Reglas de seguridad con desconocidos', 'Nunca envíes dinero, tarjetas regalo ni códigos a alguien que acabas de conocer, y mantén privadas tu dirección exacta, trabajo y ubicación en vivo. Debes tener 18 años o más para usar Sigo. Usa reportar y bloquear en perfiles, chats y llamadas si alguien presiona por fotos, dinero o contacto fuera de la app.'],
    ],
    [
      ['¿Sigo es chat aleatorio con desconocidos?', 'No. Sigo no es una ruleta aleatoria ni una sala anónima. Eliges un perfil adulto cercano, escribes en privado y las llamadas solo empiezan desde un chat existente con consentimiento.'],
      ['¿Puedo rechazar una videollamada?', 'Sí. Las llamadas nunca son automáticas. Puedes rechazar cualquier solicitud de voz o vídeo y seguir por texto; nadie te penaliza por decir no.'],
      ['¿Qué no debo compartir nunca con un desconocido?', 'Nunca compartas datos bancarios, códigos de verificación, tarjetas regalo, tu dirección exacta ni tu ubicación en vivo. Mantén la conversación en la app y reporta a quien presione.'],
    ]
  ),
  page('ar', 'tahaduth-maa-ghurabaa-online',
    'التحدث مع الغرباء عبر الإنترنت دون عجلة عشوائية: كيف تبدأ',
    'كيف تتحدث مع غرباء عبر الإنترنت دون الوقوع في مكالمة كاميرا عشوائية؟ اكتشف لماذا يبدأ Sigo بالملف، ولماذا تحتاج المكالمات إلى موافقة، وقواعد الأمان لعمر 18+.',
    'تحدث مع الغرباء عبر الإنترنت دون أن تُرمى في مكالمة كاميرا عشوائية.',
    'يمكن أن يكون التحدث مع الغرباء عبر الإنترنت ممتعاً، لكن العجلة العشوائية تفتح كاميرتك أحياناً قبل أن تعرف شيئاً عن الطرف الآخر. يعكس Sigo الترتيب: ترى أولاً ملف بالغ قريب، تبدأ برسالة خاصة، ولا تنتقل إلى المكالمة إلا عندما يريد الطرفان.',
    [
      ['الملف أولاً، ثم الرسالة، والكاميرا أخيراً', 'في Sigo تتصفح الملفات القريبة حسب المسافة التقريبية، تفتح ما يعجبك وترسل رسالة خاصة. لا أحد يفتح كاميرتك تلقائياً ولا توجد مطابقة عشوائية أو حائط عام أو بث مباشر أو غرف جماعية. الإيقاع بيدك: إذا لم تكن المحادثة مناسبة يمكنك التوقف والحظر.'],
      ['المكالمات بموافقة فقط', 'تبدأ المكالمة الصوتية أو المرئية من داخل دردشة موجودة ويجب أن يوافق الطرفان. إذا اختلفت اللغة يمكن للدردشة ترجمة الرسائل أولاً لتقرر إن كانت المكالمة مناسبة. يمكنك رفض أي طلب دون شرح السبب.'],
      ['قواعد الأمان مع الغرباء', 'لا ترسل أبداً أموالاً أو بطاقات هدايا أو رموزاً لشخص عرفته للتو، واحتفظ بعنوانك الدقيق ومكان عملك وموقعك المباشر خاصة. يجب أن يكون عمرك 18 عاماً أو أكثر لاستخدام Sigo. استخدم الإبلاغ والحظر في الملفات والدردشات والمكالمات إذا ضغط عليك أحد طلباً لصور أو أموال أو تواصل خارج التطبيق.'],
    ],
    [
      ['هل Sigo دردشة عشوائية مع الغرباء؟', 'لا. Sigo ليس عجلة عشوائية ولا غرفة مجهولة. تختار ملف بالغ قريباً وترسل رسالة خاصة، والمكالمات تبدأ فقط من دردشة موجودة وبموافقة.'],
      ['هل يمكنني رفض مكالمة الكاميرا؟', 'نعم. المكالمات ليست تلقائية أبداً. يمكنك رفض أي طلب صوتي أو مرئي ومتابعة المحادثة كتابياً؛ لا يُعاقب أحد على قول لا.'],
      ['ما الذي يجب ألا أشاركه أبداً مع غريب؟', 'لا تشارك بيانات البنك أو رموز التحقق أو بطاقات الهدايا أو عنوان منزلك الدقيق أو موقعك المباشر. أبقِ المحادثة داخل التطبيق وأبلغ عن أي شخص يمارس الضغط.'],
    ]
  ),
  page('fil', 'makipag-usap-sa-mga-estranghero',
    'Makipag-usap sa mga estranghero online nang walang random roulette',
    'Paano makipag-usap sa mga estranghero online nang hindi basta nahuhulog sa random camera call? Alamin kung bakit profile muna sa Sigo, bakit may consent ang tawag, at ang 18+ rules.',
    'Makipag-usap sa mga estranghero online nang hindi basta nasa random camera call.',
    'Maaaring masaya ang pakikipag-usap sa mga estranghero online, ngunit minsan binubuksan ng random roulette ang camera mo bago mo pa makilala ang kausap. Binabaligtad ng Sigo ang ayos: makikita mo muna ang malalapit na adult profile, magsisimula sa pribadong mensahe, at lalipat lang sa call kapag parehong pumayag.',
    [
      ['Profile muna, mensahe pagkatapos, camera sa huli', 'Sa Sigo, tinitingnan mo ang malalapit na profile by approximate distance, bubuksan ang gusto mo at magse-send ng private message. Walang automatic na pagbukas ng camera at walang random pairing, public feed, live stream o group room. Ikaw ang may kontrol sa bilis: kung hindi maganda ang usapan, puwede kang tumigil at mag-block.'],
      ['May consent bago ang tawag', 'Nagsisimula ang voice o video call sa loob ng existing chat at kailangang pumayag ang dalawa. Kung magkaiba ang wika, maaaring i-translate muna ng chat ang mga mensahe para makapagdesisyon ka kung bagay ang call. Maaari mong tanggihan ang anumang request nang hindi nagpapaliwanag.'],
      ['Safety rules sa pakikipag-usap sa estranghero', 'Huwag kailanman magpadala ng pera, gift card o code sa kakikilala pa lang, at itago ang eksaktong address, trabaho at live location. Kailangan mong 18 o higit pa para gamitin ang Sigo. Gamitin ang report at block sa profile, chat at call kung may namimilit ng litrato, pera o contact sa labas ng app.'],
    ],
    [
      ['Random stranger chat ba ang Sigo?', 'Hindi. Ang Sigo ay hindi random roulette o anonymous chatroom. Pumipili ka ng malalapit na adult profile, nagme-message nang pribado, at nagsisimula lang ang call mula sa existing chat kapag may consent.'],
      ['Maaari ba akong tumanggi sa camera call?', 'Oo. Hindi automatic ang mga call. Maaari mong tanggihan ang anumang voice o video request at magpatuloy sa text; walang pinaparusahan sa pagsabi ng hindi.'],
      ['Ano ang hindi ko dapat ibahagi sa estranghero?', 'Huwag ibahagi ang bank details, verification codes, gift cards, eksaktong home address o live location. Panatilihin ang usapan sa app at i-report ang naniningil ng pressure.'],
    ]
  ),
  page('pt', 'conversar-com-desconhecidos-online',
    'Conversar com desconhecidos online sem roleta aleatória: como começar',
    'Como conversar com desconhecidos online sem cair numa chamada de câmera aleatória? Veja por que no Sigo o perfil vem primeiro, as chamadas exigem consentimento e as regras 18+.',
    'Conversar com desconhecidos online sem entrar numa chamada de câmera aleatória.',
    'Conversar com desconhecidos online pode ser divertido, mas a roleta aleatória às vezes abre sua câmera antes de você saber qualquer coisa sobre a outra pessoa. O Sigo inverte a ordem: primeiro você vê um perfil adulto próximo, começa com uma mensagem privada e só passa para uma chamada quando ambos concordam.',
    [
      ['Perfil primeiro, mensagem depois, câmera por último', 'No Sigo você explora perfis próximos por distância aproximada, abre o que interessa e envia uma mensagem privada. Ninguém abre sua câmera automaticamente e não há pareamento aleatório, mural público, transmissão ao vivo ou sala em grupo. O ritmo é seu: se a conversa não estiver boa, pode parar e bloquear.'],
      ['Chamadas só com consentimento', 'A chamada de voz ou vídeo começa dentro de um chat existente e as duas pessoas precisam aceitar. Se os idiomas forem diferentes, o chat pode traduzir as mensagens primeiro para você decidir se a chamada faz sentido. Você pode recusar qualquer pedido sem explicar.'],
      ['Regras de segurança com desconhecidos', 'Nunca envie dinheiro, cartões-presente ou códigos para alguém que acabou de conhecer, e mantenha privados seu endereço exato, trabalho e localização ao vivo. Você precisa ter 18 anos ou mais para usar o Sigo. Use denunciar e bloquear em perfis, chats e chamadas se alguém pressionar por fotos, dinheiro ou contato fora do app.'],
    ],
    [
      ['O Sigo é chat aleatório com desconhecidos?', 'Não. O Sigo não é roleta aleatória nem sala anônima. Você escolhe um perfil adulto próximo, envia mensagem privada e as chamadas só começam de um chat existente com consentimento.'],
      ['Posso recusar uma videochamada?', 'Sim. As chamadas nunca são automáticas. Você pode recusar qualquer pedido de voz ou vídeo e continuar por texto; ninguém é penalizado por dizer não.'],
      ['O que nunca devo compartilhar com um desconhecido?', 'Nunca compartilhe dados bancários, códigos de verificação, cartões-presente, endereço exato ou localização ao vivo. Mantenha a conversa no app e denuncie quem pressionar.'],
    ]
  ),
  page('fr', 'parler-a-des-inconnus-en-ligne',
    'Parler à des inconnus en ligne sans roulette aléatoire : comment démarrer',
    'Comment parler à des inconnus en ligne sans tomber sur un appel caméra aléatoire ? Pourquoi Sigo commence par le profil, pourquoi les appels demandent un consentement et les règles 18+.',
    'Parler à des inconnus en ligne sans être jeté dans un appel caméra aléatoire.',
    'Parler à des inconnus en ligne peut être agréable, mais la roulette aléatoire ouvre parfois votre caméra avant que vous sachiez quoi que ce soit de l’autre personne. Sigo inverse l’ordre : vous voyez d’abord un profil adulte proche, commencez par un message privé et ne passez à un appel que si les deux sont d’accord.',
    [
      ['Profil d’abord, message ensuite, caméra en dernier', 'Dans Sigo, vous parcourez des profils proches par distance approximative, ouvrez celui qui vous intéresse et envoyez un message privé. Rien n’ouvre votre caméra automatiquement et il n’y a ni appariement aléatoire, ni fil public, ni direct, ni salon de groupe. Vous fixez le rythme : si la conversation ne vous convient pas, vous pouvez arrêter et bloquer.'],
      ['Les appels seulement avec consentement', 'L’appel vocal ou vidéo démarre depuis un chat existant et les deux personnes doivent accepter. Si les langues diffèrent, le chat peut traduire les messages d’abord pour décider si l’appel a du sens. Vous pouvez refuser toute demande sans vous justifier.'],
      ['Règles de sécurité avec des inconnus', 'N’envoyez jamais d’argent, de cartes cadeaux ou de codes à quelqu’un que vous venez de rencontrer, et gardez votre adresse exacte, votre travail et votre position en direct privés. Vous devez avoir 18 ans ou plus pour utiliser Sigo. Utilisez signaler et bloquer dans profils, chats et appels si quelqu’un insiste pour des photos, de l’argent ou un contact hors app.'],
    ],
    [
      ['Sigo est-il un chat aléatoire avec des inconnus ?', 'Non. Sigo n’est pas une roulette aléatoire ni un salon anonyme. Vous choisissez un profil adulte proche, écrivez en privé et les appels ne démarrent que depuis un chat existant avec consentement.'],
      ['Puis-je refuser un appel caméra ?', 'Oui. Les appels ne sont jamais automatiques. Vous pouvez refuser toute demande vocale ou vidéo et continuer par texte ; personne n’est pénalisé pour avoir dit non.'],
      ['Que ne faut-il jamais partager avec un inconnu ?', 'Ne partagez jamais coordonnées bancaires, codes de vérification, cartes cadeaux, votre adresse exacte ni votre position en direct. Gardez la conversation dans l’app et signalez toute pression.'],
    ]
  ),
  page('de', 'mit-fremden-online-chatten',
    'Mit Fremden online chatten ohne Zufalls-Roulette: der sichere Einstieg',
    'Wie chatte ich mit Fremden online, ohne in einen zufälligen Kameraanruf zu geraten? Warum bei Sigo das Profil zuerst kommt, Anrufe Zustimmung brauchen und die Regeln für 18+.',
    'Mit Fremden online chatten, ohne in einen zufälligen Videoanruf geworfen zu werden.',
    'Mit Fremden online zu chatten kann Spaß machen, doch die Zufalls-Roulette öffnet manchmal deine Kamera, bevor du irgendetwas über dein Gegenüber weißt. Sigo dreht die Reihenfolge um: Du siehst zuerst ein nahes Erwachsenenprofil, beginnst mit einer privaten Nachricht und wechselst nur zum Anruf, wenn beide zustimmen.',
    [
      ['Profil zuerst, Nachricht dann, Kamera zuletzt', 'In Sigo browst du nahe Profile nach ungefährer Entfernung, öffnest ein passendes und sendest eine private Nachricht. Nichts öffnet deine Kamera automatisch, und es gibt kein Zufalls-Matching, dafür einen optionalen Feed sowie optionale Live-Sendungen und Gruppenräume. Du bestimmst das Tempo: Fühlt sich ein Gespräch nicht gut an, kannst du stoppen und blockieren.'],
      ['Anrufe nur mit Zustimmung', 'Sprach- oder Videoanrufe starten aus einem bestehenden Chat und beide Personen müssen zustimmen. Sind die Sprachen verschieden, kann der Chat Nachrichten zuerst übersetzen, damit du entscheiden kannst, ob ein Anruf passt. Du kannst jede Anfrage ohne Begründung ablehnen.'],
      ['Sicherheitsregeln mit Fremden', 'Sende niemals Geld, Geschenkkarten oder Codes an jemanden, den du gerade kennengelernt hast, und halte genaue Adresse, Arbeitsplatz und Live-Standort privat. Du musst mindestens 18 Jahre alt sein, um Sigo zu nutzen. Nutze Melden und Blockieren in Profilen, Chats und Anrufen, wenn jemand auf Fotos, Geld oder Kontakt außerhalb der App drängt.'],
    ],
    [
      ['Ist Sigo ein Zufalls-Chat mit Fremden?', 'Nein. Sigo ist keine Zufalls-Roulette und kein anonymer Chatroom. Du wählst ein nahes Erwachsenenprofil, schreibst privat und Anrufe starten nur aus einem bestehenden Chat mit Zustimmung.'],
      ['Kann ich einen Videoanruf ablehnen?', 'Ja. Anrufe sind nie automatisch. Du kannst jede Sprach- oder Videoanfrage ablehnen und im Text bleiben; niemand wird für ein Nein bestraft.'],
      ['Was sollte ich nie mit einem Fremden teilen?', 'Teile nie Bankdaten, Bestätigungscodes, Geschenkkarten, deine genaue Wohnadresse oder deinen Live-Standort. Bleibe mit dem Gespräch in der App und melde jeden, der Druck ausübt.'],
    ]
  ),
  page('ru', 'obshchenie-s-neznakomtsami-onlayn',
    'Общение с незнакомцами онлайн без случайной рулетки: с чего начать',
    'Как общаться с незнакомцами онлайн и не попасть в случайный видеозвонок? Почему в Sigo сначала профиль, зачем звонкам согласие и правила безопасности для 18+.',
    'Общение с незнакомцами онлайн без внезапного звонка с камерой.',
    'Общаться с незнакомцами онлайн бывает интересно, но случайная рулетка иногда открывает вашу камеру раньше, чем вы что-то узнаете о человеке. Sigo меняет порядок: сначала вы видите профиль взрослого рядом, начинаете с личного сообщения и переходите к звонку только по согласию обоих.',
    [
      ['Сначала профиль, потом сообщение, камера в конце', 'В Sigo вы смотрите профили рядом по примерному расстоянию, открываете интересный и отправляете личное сообщение. Ничто не включает камеру автоматически; здесь нет случайного подбора, а лента, прямые эфиры и групповые комнаты — по желанию. Темп задаёте вы: если разговор не нравится, можно остановиться и заблокировать.'],
      ['Звонки только по согласию', 'Голосовой или видеозвонок начинается внутри существующего чата, и согласие должны дать оба. Если языки разные, чат сначала может перевести сообщения, чтобы вы решили, уместен ли звонок. Отказать в любой просьбе можно без объяснений.'],
      ['Правила безопасности с незнакомцами', 'Никогда не отправляйте деньги, подарочные карты или коды человеку, которого только что встретили, и держите в тайне точный адрес, работу и геолокацию в реальном времени. Для Sigo нужно быть старше 18 лет. Используйте жалобы и блокировку в профилях, чатах и звонках, если кто-то давит из-за фото, денег или связи вне приложения.'],
    ],
    [
      ['Sigo — случайный чат с незнакомцами?', 'Нет. Sigo — не случайная рулетка и не анонимный чат. Вы выбираете профиль взрослого рядом, пишете приватно, а звонки начинаются только из существующего чата по согласию.'],
      ['Можно ли отказаться от видеозвонка?', 'Да. Звонки никогда не автоматические. Вы можете отклонить любую просьбу о голосовом или видеозвонке и остаться в тексте; за отказ никто не наказывает.'],
      ['Что нельзя сообщать незнакомцу?', 'Не сообщайте банковские данные, коды подтверждения, подарочные карты, точный домашний адрес и геолокацию. Ведите разговор в приложении и жалуйтесь на любого, кто давит.'],
    ]
  ),
  page('hi', 'ajnabiyon-se-online-baat-karein',
    'अजनबियों से ऑनलाइन बात करें, रैंडम रूलेट के बिना सुरक्षित शुरुआत',
    'रैंडम कैमरा कॉल में फँसे बिना अजनबियों से ऑनलाइन बात कैसे करें? जानें Sigo में पहले प्रोफ़ाइल क्यों, कॉल के लिए सहमति क्यों ज़रूरी और 18+ सुरक्षा नियम क्या हैं।',
    'अजनबियों से ऑनलाइन बात करें, बिना रैंडम कैमरा कॉल में फँसे।',
    'अजनबियों से ऑनलाइन बात करना मज़ेदार हो सकता है, लेकिन रैंडम रूलेट कभी-कभी सामने वाले के बारे में कुछ जानने से पहले ही कैमरा खोल देता है। Sigo क्रम बदल देता है: पहले आसपास की वयस्क प्रोफ़ाइल दिखती है, आप प्राइवेट संदेश से शुरू करते हैं और कॉल पर तभी जाते हैं जब दोनों राज़ी हों।',
    [
      ['पहले प्रोफ़ाइल, फिर संदेश, कैमरा सबसे अंत में', 'Sigo में आप आसपास की प्रोफ़ाइल अनुमानित दूरी से देखते हैं, पसंदीदा खोलते हैं और प्राइवेट मैसेज भेजते हैं। कैमरा अपने आप नहीं खुलता और यहाँ रैंडम पेयरिंग, पब्लिक फ़ीड, लाइव प्रसारण या ग्रुप रूम नहीं हैं। गति आपके हाथ में है: बातचीत ठीक न लगे तो रुक सकते हैं और ब्लॉक कर सकते हैं।'],
      ['कॉल केवल सहमति से', 'वॉइस या वीडियो कॉल मौजूदा चैट के अंदर से शुरू होती है और दोनों को मानना ज़रूरी है। भाषा अलग हो तो चैट पहले संदेशों का अनुवाद कर सकता है ताकि आप तय कर सकें कि कॉल सही है या नहीं। किसी भी अनुरोध को बिना कारण बताए अस्वीकार कर सकते हैं।'],
      ['अजनबियों से बात करने के सुरक्षा नियम', 'अभी-अभी मिले किसी को कभी पैसे, गिफ़्ट कार्ड या कोड न भेजें और सटीक पता, कार्यस्थल व लाइव लोकेशन निजी रखें। Sigo इस्तेमाल करने के लिए आपकी उम्र 18 या अधिक होनी चाहिए। फ़ोटो, पैसे या ऐप के बाहर संपर्क का दबाव हो तो प्रोफ़ाइल, चैट और कॉल में रिपोर्ट व ब्लॉक का उपयोग करें।'],
    ],
    [
      ['क्या Sigo रैंडम अजनबी चैट है?', 'नहीं। Sigo रैंडम रूलेट या गुमनाम चैटरूम नहीं है। आप आसपास की वयस्क प्रोफ़ाइल चुनते हैं, प्राइवेट मैसेज करते हैं और कॉल मौजूदा चैट से सहमति पर ही शुरू होती है।'],
      ['क्या मैं कैमरा कॉल अस्वीकार कर सकता हूँ?', 'हाँ। कॉल कभी अपने आप नहीं होतीं। आप कोई भी वॉइस या वीडियो अनुरोध अस्वीकार कर टेक्स्ट पर रह सकते हैं; ना कहने पर किसी को दंडित नहीं किया जाता।'],
      ['मुझे अजनबी से क्या कभी साझा नहीं करना चाहिए?', 'बैंक विवरण, वेरिफ़िकेशन कोड, गिफ़्ट कार्ड, सटीक घर का पता या लाइव लोकेशन कभी साझा न करें। बातचीत ऐप में रखें और दबाव डालने वाले को रिपोर्ट करें।'],
    ]
  ),
  page('id', 'obrolan-dengan-orang-asing-online',
    'Mengobrol dengan orang asing online tanpa rolet acak: mulai dengan aman',
    'Bagaimana mengobrol dengan orang asing online tanpa masuk panggilan kamera acak? Pahami kenapa profil didahulukan di Sigo, kenapa panggilan perlu persetujuan, dan aturan 18+.',
    'Mengobrol dengan orang asing online tanpa terlempar ke panggilan kamera acak.',
    'Mengobrol dengan orang asing online bisa menyenangkan, tetapi rolet acak kadang membuka kamera Anda sebelum tahu apa pun tentang lawan bicara. Sigo membalik urutannya: Anda melihat profil dewasa terdekat dulu, mulai dengan pesan privat, dan beralih ke panggilan hanya bila keduanya setuju.',
    [
      ['Profil dulu, pesan kemudian, kamera terakhir', 'Di Sigo Anda menjelajah profil terdekat berdasarkan jarak perkiraan, membuka yang menarik, dan mengirim pesan privat. Tidak ada yang membuka kamera otomatis dan tidak ada pencocokan acak, feed publik, siaran langsung, atau ruang grup. Anda yang mengatur tempo: jika obrolan terasa tidak nyaman, Anda bisa berhenti dan memblokir.'],
      ['Panggilan hanya dengan persetujuan', 'Panggilan suara atau video dimulai dari dalam chat yang ada dan kedua orang harus menerima. Jika bahasa berbeda, chat dapat menerjemahkan pesan dulu agar Anda memutuskan apakah panggilan cocok. Anda boleh menolak permintaan apa pun tanpa menjelaskan alasannya.'],
      ['Aturan keamanan dengan orang asing', 'Jangan pernah mengirim uang, kartu hadiah, atau kode kepada orang yang baru dikenal, dan rahasiakan alamat tepat, tempat kerja, serta lokasi langsung. Anda harus berusia 18 tahun ke atas untuk memakai Sigo. Gunakan laporkan dan blokir di profil, chat, dan panggilan jika ada yang menekan untuk foto, uang, atau kontak di luar aplikasi.'],
    ],
    [
      ['Apakah Sigo chat acak dengan orang asing?', 'Bukan. Sigo bukan rolet acak atau ruang obrolan anonim. Anda memilih profil dewasa terdekat, mengirim pesan privat, dan panggilan hanya dimulai dari chat yang ada dengan persetujuan.'],
      ['Bisakah saya menolak panggilan kamera?', 'Bisa. Panggilan tidak pernah otomatis. Anda dapat menolak permintaan suara atau video apa pun dan tetap lewat teks; tidak ada yang dihukum karena berkata tidak.'],
      ['Apa yang tidak boleh saya bagikan kepada orang asing?', 'Jangan pernah membagikan data bank, kode verifikasi, kartu hadiah, alamat rumah tepat, atau lokasi langsung. Tetap di dalam aplikasi dan laporkan siapa pun yang menekan.'],
    ]
  ),
  page('th', 'khui-kap-khon-plaek-bon-ek',
    'คุยกับคนแปลกหน้าออนไลน์อย่างปลอดภัย ไม่ใช่รูเล็ตสุ่ม',
    'คุยกับคนแปลกหน้าออนไลน์อย่างไรไม่ให้ถูกโยนเข้าวิดีโอคอลสุ่ม? ดูว่าทำไม Sigo เริ่มจากโปรไฟล์ ทำไมการโทรต้องได้รับความยินยอม และกฎความปลอดภัย 18+',
    'คุยกับคนแปลกหน้าออนไลน์โดยไม่ถูกโยนเข้าห้องกล้องแบบสุ่ม',
    'การคุยกับคนแปลกหน้าออนไลน์สนุกได้ แต่รูเล็ตสุ่มบางครั้งเปิดกล้องก่อนที่คุณจะรู้จักอีกฝ่าย Sigo สลับลำดับ: คุณเห็นโปรไฟล์ผู้ใหญ่ใกล้เคียงก่อน เริ่มด้วยข้อความส่วนตัว และจะเปลี่ยนเป็นการโทรเมื่อทั้งสองฝ่ายตกลงเท่านั้น',
    [
      ['โปรไฟล์ก่อน ข้อความต่อ กล้องท้ายสุด', 'ใน Sigo คุณดูโปรไฟล์ใกล้เคียงตามระยะทางโดยประมาณ เปิดที่สนใจ แล้วส่งข้อความส่วนตัว ไม่มีระบบเปิดกล้องอัตโนมัติ และไม่มีการจับคู่สุ่ม ฟีดสาธารณะ ไลฟ์สด หรือห้องกลุ่ม จังหวะอยู่ที่คุณ หากบทสนทนาไม่โอเคก็หยุดและบล็อกได้'],
      ['การโทรต้องได้รับความยินยอม', 'เสียงหรือวิดีโอคอลเริ่มจากแชทที่มีอยู่และทั้งสองฝ่ายต้องยอมรับ หากภาษาต่างกัน แชทแปลข้อความก่อนได้เพื่อให้คุณตัดสินใจว่าควรโทรไหม คุณปฏิเสธคำขอใดก็ได้โดยไม่ต้องอธิบาย'],
      ['กฎความปลอดภัยกับคนแปลกหน้า', 'อย่าส่งเงิน บัตรของขวัญ หรือรหัสให้คนที่เพิ่งรู้จัก และเก็บที่อยู่จริง ที่ทำงาน และตำแหน่งสดเป็นความลับ คุณต้องมีอายุ 18 ปีขึ้นไปจึงใช้ Sigo ได้ ใช้รายงานและบล็อกในโปรไฟล์ แชท และการโทร หากมีคนกดดันเรื่องรูป เงิน หรือช่องทางนอกแอป'],
    ],
    [
      ['Sigo เป็นแชทสุ่มกับคนแปลกหน้าหรือไม่', 'ไม่ Sigo ไม่ใช่รูเล็ตสุ่มหรือห้องแชทนิรนาม คุณเลือกโปรไฟล์ผู้ใหญ่ใกล้เคียง ส่งข้อความส่วนตัว และการโทรเริ่มจากแชทที่มีอยู่เมื่อได้รับความยินยอม'],
      ['ฉันปฏิเสธวิดีโอคอลได้ไหม', 'ได้ การโทรไม่เคยเป็นอัตโนมัติ คุณปฏิเสธคำขอเสียงหรือวิดีโอใดก็ได้และคุยต่อด้วยข้อความ ไม่มีใครถูกลงโทษที่ปฏิเสธ'],
      ['สิ่งใดที่ไม่ควรแชร์กับคนแปลกหน้าเด็ดขาด', 'อย่าแชร์ข้อมูลธนาคาร รหัสยืนยัน บัตรของขวัญ ที่อยู่บ้านจริง หรือตำแหน่งสด เก็บการสนทนาไว้ในแอปและรายงานคนที่กดดัน'],
    ]
  ),
  page('ja', 'shiranai-hito-to-onrain-chatto',
    '知らない人とオンラインで安全に話す：ランダムルーレットに頼らない方法',
    'ランダムなカメラ通話に飛び込まずに知らない人とオンラインで話すには？Sigoがプロフィールを先にする理由、通話に同意が必要な理由、18歳以上の安全ルールを解説します。',
    'ランダムなカメラ通話に放り込まれずに、知らない人とオンラインで話す。',
    '知らない人とオンラインで話すのは楽しい経験ですが、ランダムルーレットは相手のことを何も知らないうちにカメラを開いてしまうことがあります。Sigoは順番を逆にします。まず近くの大人のプロフィールを見て、非公開メッセージから始め、双方が同意したときだけ通話に進みます。',
    [
      ['まずプロフィール、次にメッセージ、カメラは最後', 'Sigoでは近くのプロフィールをおおよその距離で見て、気になる一人を開いて非公開メッセージを送ります。カメラが自動で開くことはなく、ランダムマッチング、公開フィード、ライブ配信、グループルームもありません。ペースはあなた次第で、話が合わなければ止めてブロックできます。'],
      ['通話は同意があるときだけ', '音声・ビデオ通話は既存のチャット内から始まり、両方の同意が必要です。言語が違う場合はチャットが先にメッセージを翻訳し、通話が適切か判断できます。理由を説明せずにどんな依頼も断れます。'],
      ['知らない人と話すときの安全ルール', '知り合ったばかりの人に現金、ギフトカード、コードを送ってはいけません。正確な住所、勤務先、現在地は非公開にしてください。Sigoの利用は18歳以上です。写真やお金、アプリ外の連絡を強要されたら、プロフィール・チャット・通話の通報とブロックを使ってください。'],
    ],
    [
      ['Sigoは知らない人とのランダムチャットですか？', 'いいえ。Sigoはランダムルーレットでも匿名チャットルームでもありません。近くの大人のプロフィールを選び、非公開メッセージを送り、通話は既存のチャットから同意を得て初めて始まります。'],
      ['カメラ通話を断れますか？', 'はい。通話が自動で始まることはありません。音声・ビデオの依頼はいつでも断り、テキストで続けられます。断ったからといって罰則はありません。'],
      ['知らない人と絶対に共有してはいけないものは？', '銀行情報、認証コード、ギフトカード、正確な自宅住所、現在地は絶対に共有しないでください。会話はアプリ内に保ち、強要する相手は通報しましょう。'],
    ]
  ),
  page('ko', 'moreuneun-saramgwa-onrain-chaeting',
    '낯선 사람과 온라인에서 안전하게 대화하기: 무작위 룰렛 대신',
    '무작위 카메라 통화에 끌려가지 않고 낯선 사람과 온라인 대화하는 방법은? Sigo가 프로필을 먼저 보는 이유, 통화 동의가 필요한 이유, 18세 이상 안전 수칙을 확인하세요.',
    '무작위 카메라 통화에 던져지지 않고 낯선 사람과 온라인 대화.',
    '낯선 사람과 온라인 대화는 재미있을 수 있지만 무작위 룰렛은 상대를 알기도 전에 카메라를 열어 버릴 때가 있습니다. Sigo는 순서를 바꿉니다. 먼저 가까운 성인 프로필을 보고 비공개 메시지로 시작하며, 두 사람이 동의할 때만 통화로 넘어갑니다.',
    [
      ['프로필 먼저, 메시지 다음, 카메라는 마지막', 'Sigo에서는 가까운 프로필을 대략적인 거리로 보고, 관심 가는 프로필을 열어 비공개 메시지를 보냅니다. 카메라가 자동으로 열리지 않으며 무작위 매칭, 공개 피드, 라이브 방송, 그룹 방이 없습니다. 속도는 본인이 정하고 대화가 불편하면 멈추고 차단할 수 있습니다.'],
      ['통화는 동의가 있을 때만', '음성·영상 통화는 기존 채팅 안에서 시작되며 두 사람 모두 수락해야 합니다. 언어가 다르면 채팅이 먼저 메시지를 번역해 통화가 맞는지 판단할 수 있습니다. 이유를 설명하지 않고 어떤 요청도 거절할 수 있습니다.'],
      ['낯선 사람과 대화할 때 안전 수칙', '방금 알게 된 사람에게 돈, 기프트 카드, 코드를 절대 보내지 말고 정확한 주소, 직장, 실시간 위치는 비공개로 두세요. Sigo는 18세 이상만 이용할 수 있습니다. 사진, 돈, 앱 밖 연락을 강요하면 프로필·채팅·통화의 신고와 차단을 사용하세요.'],
    ],
    [
      ['Sigo는 낯선 사람과 무작위 채팅인가요?', '아니요. Sigo는 무작위 룰렛이나 익명 채팅방이 아닙니다. 가까운 성인 프로필을 선택해 비공개 메시지를 보내고, 통화는 기존 채팅에서 동의가 있을 때만 시작됩니다.'],
      ['카메라 통화를 거절할 수 있나요?', '네. 통화는 절대 자동이 아닙니다. 어떤 음성·영상 요청도 거절하고 텍스트로 계속할 수 있으며 거절했다고 불이익은 없습니다.'],
      ['낯선 사람과 절대 공유하지 말아야 할 것은?', '은행 정보, 인증 코드, 기프트 카드, 정확한 집 주소, 실시간 위치는 절대 공유하지 마세요. 대화는 앱 안에서 유지하고 압박하는 사람은 신고하세요.'],
    ]
  ),
  page('zh', 'yu-moshengren-zaixian-liaotian',
    '与陌生人安全地在线聊天：不以随机轮盘开始',
    '如何与陌生人聊天而不被丢进随机视频通话？了解 Sigo 为什么先看资料、通话为什么需要双方同意，以及面向 18 岁以上成年人的安全规则。Sigo 是资料优先的私密聊天应用，不提供随机配对或公开直播房间。',
    '不被丢进随机镜头通话，也能与陌生人安全在线聊天。',
    '与陌生人在线聊天可以很有趣，但随机轮盘有时会在你还完全不了解对方时打开你的摄像头。Sigo 调换了顺序：先看附近的成人资料，用私密消息开始，只有双方同意才进入通话。',
    [
      ['先资料，再消息，最后才是镜头', '在 Sigo 中，你按大致距离浏览附近资料，打开感兴趣的一个并发送私密消息。没有任何功能会自动打开摄像头，也没有随机匹配、公开动态、直播或群组房间。节奏由你掌握：如果对话让你不舒服，可以停止并屏蔽。'],
      ['通话必须双方同意', '语音或视频通话从已有聊天内发起，需要双方都接受。如果语言不同，聊天可以先翻译消息，帮你判断通话是否合适。你可以不解释理由拒绝任何请求。'],
      ['与陌生人聊天的安全规则', '绝不要向刚认识的人发送钱、礼品卡或验证码，并请对精确住址、工作地点和实时位置保密。使用 Sigo 必须年满 18 岁。如有人施压索要照片、钱或要求站外联系，请使用资料、聊天和通话中的举报与屏蔽功能。'],
    ],
    [
      ['Sigo 是随机陌生人聊天吗？', '不是。Sigo 不是随机轮盘或匿名聊天室。你选择附近的成人资料，发送私密消息，通话只能从已有聊天中经同意发起。'],
      ['我可以拒绝视频通话吗？', '可以。通话绝不会自动发起。你可以拒绝任何语音或视频请求并继续文字聊天，说不会受到惩罚。'],
      ['什么绝不能和陌生人分享？', '绝不要分享银行信息、验证码、礼品卡、精确家庭住址或实时位置。把对话留在应用内，并举报任何施压的人。'],
    ]
  ),
  page('ms', 'sembang-dengan-orang-asing-online',
    'Sembang dengan orang asing online tanpa rolet rawak: mula dengan selamat',
    'Bagaimana berbual dengan orang asing online tanpa masuk panggilan kamera rawak? Kenali sebab Sigo utamakan profil, mengapa panggilan perlu persetujuan dan peraturan keselamatan 18+.',
    'Berbual dengan orang asing online tanpa dicampak ke panggilan kamera rawak.',
    'Berbual dengan orang asing online boleh menyeronokkan, tetapi rolet rawak kadang membuka kamera anda sebelum anda tahu apa-apa tentang orang itu. Sigo membalikkan urutan: anda lihat profil dewasa berdekatan dahulu, mula dengan mesej peribadi dan beralih kepada panggilan hanya bila kedua-dua bersetuju.',
    [
      ['Profil dahulu, mesej kemudian, kamera terakhir', 'Di Sigo anda melayari profil berdekatan mengikut jarak anggaran, membuka yang menarik dan menghantar mesej peribadi. Tiada apa-apa membuka kamera secara automatik dan tiada padanan rawak, suapan awam, siaran langsung atau bilik kumpulan. Anda tentukan rentak: jika perbualan tidak selesa, berhenti dan sekat.'],
      ['Panggilan hanya dengan persetujuan', 'Panggilan suara atau video bermula dalam chat sedia ada dan kedua-dua orang mesti menerima. Jika bahasa berbeza, chat boleh menterjemah mesej dahulu supaya anda menilai sama ada panggilan sesuai. Anda boleh menolak apa-apa permintaan tanpa menjelaskan sebab.'],
      ['Peraturan keselamatan dengan orang asing', 'Jangan sekali-kali menghantar wang, kad hadiah atau kod kepada orang yang baru dikenali, dan rahsiakan alamat tepat, tempat kerja serta lokasi langsung. Anda mesti berumur 18 tahun ke atas untuk menggunakan Sigo. Gunakan lapor dan sekat dalam profil, chat dan panggilan jika ada yang mendesak untuk foto, wang atau hubungan di luar apl.'],
    ],
    [
      ['Adakah Sigo sembang rawak dengan orang asing?', 'Tidak. Sigo bukan rolet rawak atau bilik sembang tanpa nama. Anda memilih profil dewasa berdekatan, menghantar mesej peribadi dan panggilan hanya bermula daripada chat sedia ada dengan persetujuan.'],
      ['Bolehkah saya menolak panggilan kamera?', 'Boleh. Panggilan tidak pernah automatik. Anda boleh menolak apa-apa permintaan suara atau video dan teruskan dengan teks; tiada sesiapa dihukum kerana berkata tidak.'],
      ['Apa yang tidak boleh dikongsi dengan orang asing?', 'Jangan kongsi butiran bank, kod pengesahan, kad hadiah, alamat rumah tepat atau lokasi langsung. Kekalkan perbualan dalam apl dan lapor sesiapa yang mendesak.'],
    ]
  ),
  page('fa', 'chat-ba-gharibeh-online',
    'گفت‌وگو با غریبه‌ها به‌صورت آنلاین بدون چرخ‌فلک تصادفی',
    'چگونه بدون افتادن در تماس ویدیویی تصادفی با غریبه‌ها آنلاین صحبت کنیم؟ بدانید چرا Sigo ابتدا پروفایل را نشان می‌دهد، چرا تماس رضایت می‌خواهد و قوانین امنیتی ۱۸+ چیست.',
    'با غریبه‌ها آنلاین صحبت کنید بدون اینکه در تماس دوربین تصادفی بیفتید.',
    'گفت‌وگو با غریبه‌ها آنلاین می‌تواند سرگرم‌کننده باشد، اما چرخ‌فلک تصادفی گاهی پیش از شناختن طرف مقابل دوربین را باز می‌کند. Sigo ترتیب را برعکس می‌کند: ابتدا پروفایل یک بزرگسال نزدیک را می‌بینید، با پیام خصوصی شروع می‌کنید و فقط وقتی هر دو موافق باشند به تماس می‌روید.',
    [
      ['اول پروفایل، بعد پیام، دوربین در آخر', 'در Sigo پروفایل‌های نزدیک را بر اساس فاصله تقریبی مرور می‌کنید، مورد جالب را باز می‌کنید و پیام خصوصی می‌فرستید. دوربین به‌طور خودکار باز نمی‌شود و تطبیق تصادفی، فید عمومی، پخش زنده یا اتاق گروهی وجود ندارد. ریتم دست شماست: اگر گفت‌وگو مناسب نبود می‌توانید متوقف کنید و مسدود کنید.'],
      ['تماس فقط با رضایت', 'تماس صوتی یا ویدیویی از داخل چت موجود شروع می‌شود و هر دو طرف باید بپذیرند. اگر زبان‌ها متفاوت باشد چت ابتدا پیام‌ها را ترجمه می‌کند تا تصمیم بگیرید تماس مناسب است یا نه. می‌توانید هر درخواستی را بدون توضیح رد کنید.'],
      ['قوانین امنیتی گفت‌وگو با غریبه', 'هرگز به فردی که تازه شناخته‌اید پول، کارت هدیه یا کد نفرستید و نشانی دقیق، محل کار و موقعیت زنده را خصوصی نگه دارید. برای استفاده از Sigo باید ۱۸ سال یا بیشتر داشته باشید. اگر کسی برای عکس، پول یا ارتباط بیرون از برنامه فشار آورد از گزارش و مسدودسازی در پروفایل، چت و تماس استفاده کنید.'],
    ],
    [
      ['آیا Sigo چت تصادفی با غریبه‌هاست؟', 'نه. Sigo چرخ‌فلک تصادفی یا چت‌روم ناشناس نیست. پروفایل بزرگسال نزدیک را انتخاب می‌کنید، پیام خصوصی می‌فرستید و تماس فقط از چت موجود و با رضایت شروع می‌شود.'],
      ['آیا می‌توانم تماس تصویری را رد کنم؟', 'بله. تماس‌ها هرگز خودکار نیستند. می‌توانید هر درخواست صوتی یا ویدیویی را رد کنید و در متن ادامه دهید؛ کسی به‌خاطر گفتن نه مجازات نمی‌شود.'],
      ['هرگز چه چیزی را با غریبه به اشتراک نگذارم؟', 'هرگز اطلاعات بانکی، کد تأیید، کارت هدیه، نشانی دقیق خانه یا موقعیت زنده را به اشتراک نگذارید. گفت‌وگو را در برنامه نگه دارید و فشارآورنده را گزارش کنید.'],
    ]
  ),
];
