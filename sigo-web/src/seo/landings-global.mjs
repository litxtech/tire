// "International / global video chat" landing pages in all 17 languages.
// Honest framing: Sigo is profile-first nearby discovery with chat translation,
// not a random worldwide roulette; the same account works on phone and web.

function page(language, slug, title, description, h1, intro, sections, faqs) {
  return {
    key: `${language}-globalVideo`,
    language,
    topic: 'globalVideo',
    slug,
    meta: { title, description },
    h1,
    intro,
    sections: sections.map(([h, p]) => ({ h, p })),
    faqs: faqs.map(([q, a]) => ({ q, a })),
  };
}

export const GLOBAL_VIDEO_LANDINGS = [
  page('en', 'international-video-chat',
    'International video chat: languages, safety and how Sigo works',
    'Looking for international video chat? See how Sigo handles different languages with in-chat translation, why matching is profile-first and nearby, and how to stay safe.',
    'International video chat without random worldwide roulette.',
    'International video chat usually means talking to people from other countries or in other languages. Sigo takes a different route from random global roulette: you discover nearby adult profiles first, chat privately, and only start a call when both sides agree. Translation helps when your languages differ.',
    [
      ['Nearby discovery, not random worldwide pairing', 'Sigo shows profiles around you by approximate distance; it does not measure your exact address and it is not a random worldwide roulette. That means international conversations happen with people who are nearby or travelling, or who speak a language you want to practise, rather than with a random stranger on another continent.'],
      ['Translation when languages differ', 'If you match with someone who speaks another language, the chat can translate messages so you can understand each other before a call. Voice and video calls are optional and start only inside an existing chat when both people accept, so nobody is dropped into an unexpected camera call.'],
      ['Same account on phone and web', 'Your Sigo account works in the iOS and Android apps and in the web app at sigochat.com, which is useful when you travel or change devices. Keep your exact address, workplace and travel plans private, use block and report if anything feels wrong, and remember the app is for adults 18+.'],
    ],
    [
      ['Does Sigo randomly connect me with people worldwide?', 'No. Sigo is not a random global roulette. It is profile-first: you browse nearby adult profiles by approximate distance, message privately, and calls start only from an existing chat with consent.'],
      ['Can I chat with someone who speaks another language?', 'Yes. Messages can be translated inside the chat when you and your match speak different languages, so you can get to know each other before choosing a voice or video call.'],
      ['Is my location shared exactly?', 'No. Discovery uses approximate distance, not your exact address. Still, avoid sharing your home address, workplace or live location in messages or calls.'],
    ]
  ),
  page('tr', 'uluslararasi-goruntulu-sohbet',
    'Uluslararası görüntülü sohbet: dil, güvenlik ve Sigo nasıl çalışır?',
    'Uluslararası görüntülü sohbet mi arıyorsun? Sigo’nun farklı dilleri sohbet içi çeviriyle nasıl ele aldığını, eşleşmenin neden profil öncelikli ve yakın olduğunu ve güvenliği öğren.',
    'Rastgele dünya ruleti olmadan uluslararası görüntülü sohbet.',
    'Uluslararası görüntülü sohbet genellikle başka ülkelerden veya farklı dillerdeki insanlarla konuşmak demektir. Sigo, rastgele küresel ruletten farklı bir yol izler: önce yakınındaki yetişkin profillerini keşfedersin, özel mesajlaşırsın ve aramayı yalnızca iki taraf da istediğinde başlatırsın. Diller farklıysa çeviri yardımcı olur.',
    [
      ['Yakın keşif, rastgele dünya eşleşmesi değil', 'Sigo çevrendeki profilleri yaklaşık mesafeyle gösterir; tam adresini ölçmez ve rastgele küresel bir rulet değildir. Yani uluslararası sohbetler, başka kıtadaki rastgele bir yabancıyla değil; yakınındaki veya seyahat eden insanlarla ya da pratik yapmak istediğin dilde konuşan kişilerle yaşanır.'],
      ['Diller farklıysa çeviri', 'Başka bir dil konuşan biriyle eşleşirsen sohbet, aramadan önce birbirinizi anlamanız için mesajları çevirebilir. Sesli ve görüntülü arama isteğe bağlıdır ve yalnızca mevcut sohbet içinden iki taraf kabul ettiğinde başlar; böylece kimse istemediği bir kameralı aramaya düşmez.'],
      ['Telefon ve webde aynı hesap', 'Sigo hesabın iOS ve Android uygulamalarında ve sigochat.com web uygulamasında çalışır; seyahatte veya cihaz değiştirdiğinde bu işe yarar. Tam adresini, iş yerini ve seyahat planlarını gizli tut, rahatsız edici bir durumda engelle ve bildir araçlarını kullan ve uygulamanın 18+ yetişkinler için olduğunu unutma.'],
    ],
    [
      ['Sigo beni rastgele dünyanın her yerinden insanlarla mı eşleştirir?', 'Hayır. Sigo rastgele küresel bir rulet değildir. Profil önceliklidir: yakınındaki yetişkin profillerini yaklaşık mesafeyle görür, özel mesaj yazarsın ve aramalar yalnızca mevcut sohbetten karşılıklı onayla başlar.'],
      ['Farklı dil konuşan biriyle sohbet edebilir miyim?', 'Evet. Sen ve eşleştiğin kişi farklı diller konuşuyorsa mesajlar sohbet içinde çevrilebilir; böylece sesli veya görüntülü arama seçmeden önce birbirinizi tanırsınız.'],
      ['Konumum tam olarak paylaşılır mı?', 'Hayır. Keşif tam adresini değil yaklaşık mesafeyi kullanır. Yine de ev adresini, iş yerini veya canlı konumunu mesajlarda ve aramalarda paylaşmaktan kaçın.'],
    ]
  ),
  page('es', 'videochat-internacional',
    'Videochat internacional: idiomas, seguridad y cómo funciona Sigo',
    '¿Buscas videochat internacional? Mira cómo Sigo maneja otros idiomas con traducción en el chat, por qué el matching es por perfiles cercanos y cómo mantenerte seguro.',
    'Videochat internacional sin ruleta aleatoria mundial.',
    'El videochat internacional suele significar hablar con personas de otros países o idiomas. Sigo sigue un camino distinto a la ruleta global aleatoria: primero descubres perfiles adultos cercanos por distancia aproximada, chateas en privado y solo inicias una llamada cuando ambos aceptan. La traducción ayuda si sus idiomas son distintos.',
    [
      ['Descubrimiento cercano, no emparejamiento mundial aleatorio', 'Sigo muestra perfiles a tu alrededor por distancia aproximada; no mide tu dirección exacta y no es una ruleta aleatoria mundial. Las conversaciones internacionales ocurren con personas cercanas o que viajan, o que hablan el idioma que quieres practicar, no con un desconocido al azar en otro continente.'],
      ['Traducción cuando cambian los idiomas', 'Si coincides con alguien que habla otro idioma, el chat puede traducir los mensajes para entenderse antes de una llamada. Las llamadas de voz o vídeo son opcionales y solo empiezan dentro de un chat existente cuando ambas personas aceptan, así nadie entra en una videollamada inesperada.'],
      ['La misma cuenta en móvil y web', 'Tu cuenta de Sigo funciona en las apps iOS y Android y en la web sigochat.com, útil si viajas o cambias de dispositivo. Mantén privados tu dirección exacta, tu trabajo y tus planes de viaje, usa bloquear y reportar si algo te incomoda y recuerda que la app es para adultos 18+.'],
    ],
    [
      ['¿Sigo me conecta al azar con personas de todo el mundo?', 'No. Sigo no es una ruleta global aleatoria. Primero van los perfiles: ves adultos cercanos por distancia aproximada, escribes en privado y las llamadas solo empiezan desde un chat existente con consentimiento.'],
      ['¿Puedo chatear con alguien que habla otro idioma?', 'Sí. Los mensajes pueden traducirse dentro del chat cuando tú y tu coincidencia hablan idiomas distintos, para conocerse antes de elegir una llamada de voz o vídeo.'],
      ['¿Se comparte mi ubicación exacta?', 'No. El descubrimiento usa distancia aproximada, no tu dirección exacta. Aun así, evita compartir tu domicilio, trabajo o ubicación en vivo en mensajes y llamadas.'],
    ]
  ),
  page('ar', 'dardasha-fidyv-duwaliya',
    'دردشة فيديو دولية: اللغات والأمان وكيف يعمل Sigo',
    'تبحث عن دردشة فيديو دولية؟ تعرف على ترجمة الرسائل داخل دردشة Sigo، ولماذا تعتمد المطابقة على الملفات القريبة، وكيف تحافظ على أمانك.',
    'دردشة فيديو دولية دون عجلة عالمية عشوائية.',
    'دردشة الفيديو الدولية تعني عادةً الحديث مع أشخاص من بلدان أو لغات أخرى. يسلك Sigo طريقاً مختلفاً عن العجلة العالمية العشوائية: تكتشف أولاً ملفات البالغين القريبة حسب المسافة التقريبية، وتدردش بخصوصية، وتبدأ المكالمة فقط عندما يوافق الطرفان. تساعد الترجمة عند اختلاف اللغة.',
    [
      ['اكتشاف قريب لا مطابقة عالمية عشوائية', 'يعرض Sigo الملفات حولك حسب المسافة التقريبية؛ لا يقيس عنوانك الدقيق وليس عجلة عالمية عشوائية. لذلك تحدث المحادثات الدولية مع أشخاص قريبين أو مسافرين أو يتحدثون اللغة التي تريد ممارستها، لا مع غريب عشوائي في قارة أخرى.'],
      ['الترجمة عند اختلاف اللغات', 'إذا تطابقت مع شخص يتحدث لغة أخرى، يمكن للدردشة ترجمة الرسائل لتفهموا بعضكم قبل المكالمة. المكالمات الصوتية والمرئية اختيارية وتبدأ فقط من دردشة موجودة عندما يقبل الطرفان، فلا يُدفع أحد إلى مكالمة كاميرا غير متوقعة.'],
      ['الحساب نفسه على الهاتف والويب', 'يعمل حساب Sigo في تطبيقي iOS وAndroid وفي تطبيق الويب sigochat.com، وهو مفيد عند السفر أو تغيير الجهاز. احتفظ بعنوانك الدقيق ومكان عملك وخطط سفرك خاصة، واستخدم الحظر والإبلاغ عند أي إزعاج، وتذكر أن التطبيق للبالغين 18+.'],
    ],
    [
      ['هل يربطني Sigo عشوائياً بأشخاص حول العالم؟', 'لا. Sigo ليس عجلة عالمية عشوائية. البداية بالملفات: ترى بالغين قريبين حسب المسافة التقريبية، تراسل بخصوصية، وتبدأ المكالمات فقط من دردشة موجودة وبموافقة.'],
      ['هل يمكنني الدردشة مع شخص يتحدث لغة أخرى؟', 'نعم. يمكن ترجمة الرسائل داخل الدردشة عندما تتحدث أنت وشخص آخر بلغتين مختلفتين، لتتعارفا قبل اختيار مكالمة صوتية أو مرئية.'],
      ['هل يُشارك موقعي الدقيق؟', 'لا. يستخدم الاكتشاف المسافة التقريبية لا عنوانك الدقيق. ومع ذلك تجنب مشاركة عنوان منزلك أو عملك أو موقعك المباشر في الرسائل والمكالمات.'],
    ]
  ),
  page('fil', 'international-video-chat',
    'International video chat: wika, kaligtasan at paano gumagana ang Sigo',
    'Naghahanap ng international video chat? Tingnan kung paano hinahandle ng Sigo ang ibang wika sa chat translation, bakit profile-first ang matching at paano manatiling ligtas.',
    'International video chat na walang random worldwide roulette.',
    'Ang international video chat ay karaniwang pakikipag-usap sa mga tao mula sa ibang bansa o wika. Ibang landas ang Sigo kaysa random global roulette: tumitingin ka muna ng malalapit na adult profile by approximate distance, nagcha-chat nang pribado, at nagsisimula lang ng call kapag parehong pumayag. Nakakatulong ang translation kapag magkaiba ang wika.',
    [
      ['Malapit na discovery, hindi random worldwide pairing', 'Ipinapakita ng Sigo ang mga profile sa paligid mo by approximate distance; hindi nito sinusukat ang eksaktong address mo at hindi ito random worldwide roulette. Kaya ang international na usapan ay sa mga malapit o naglalakbay, o nagsasalita ng wikang gusto mong sanayin, hindi sa random na estranghero sa ibang kontinente.'],
      ['Translation kapag magkaiba ang wika', 'Kung nakatapat ka ng taong iba ang wika, maaaring i-translate ng chat ang mga mensahe para magkaintindihan bago ang call. Opsyonal ang voice at video call at nagsisimula lamang sa loob ng existing chat kapag parehong pumayag, kaya walang biglaang camera call.'],
      ['Isang account sa phone at web', 'Gumagana ang Sigo account mo sa iOS at Android apps at sa web app na sigochat.com, kapaki-pakinabang kapag naglalakbay o nagpalit ng device. Itago ang eksaktong address, trabaho at travel plans, gamitin ang block at report kapag may hindi komportable, at tandaan na para sa adultong 18+ ang app.'],
    ],
    [
      ['Random ba akong ikinokonekta ng Sigo sa mga tao sa buong mundo?', 'Hindi. Hindi global roulette ang Sigo. Profile-first ito: tinitingnan mo ang malalapit na adult profile by approximate distance, nagme-message nang pribado, at nagsisimula lang ang call mula sa existing chat kapag may pagsang-ayon.'],
      ['Maaari ba akong mag-chat sa taong iba ang wika?', 'Oo. Maaaring i-translate ang mga mensahe sa chat kapag magkaiba ang wika ninyo, para makilala ang isa’t isa bago pumili ng voice o video call.'],
      ['Eksakto bang ibinabahagi ang lokasyon ko?', 'Hindi. Approximate distance ang ginagamit sa discovery, hindi ang eksaktong address. Gayunpaman, iwasang ibahagi ang home address, trabaho o live location sa messages at calls.'],
    ]
  ),
  page('pt', 'videochat-internacional',
    'Videochat internacional: idiomas, segurança e como o Sigo funciona',
    'Procurando videochat internacional? Veja como o Sigo lida com outros idiomas com tradução no chat, por que o pareamento é por perfis próximos e como se manter seguro.',
    'Videochat internacional sem roleta global aleatória.',
    'Videochat internacional geralmente significa conversar com pessoas de outros países ou idiomas. O Sigo segue um caminho diferente da roleta global aleatória: você descobre perfis adultos próximos por distância aproximada, conversa em particular e só inicia uma chamada quando ambos aceitam. A tradução ajuda quando os idiomas diferem.',
    [
      ['Descoberta próxima, não pareamento global aleatório', 'O Sigo mostra perfis ao seu redor por distância aproximada; não mede seu endereço exato e não é uma roleta global aleatória. Assim, conversas internacionais acontecem com pessoas próximas ou viajando, ou que falam o idioma que você quer praticar, e não com um estranho aleatório em outro continente.'],
      ['Tradução quando os idiomas diferem', 'Se você combinar com alguém que fala outro idioma, o chat pode traduzir as mensagens para vocês se entenderem antes de uma chamada. Chamadas de voz ou vídeo são opcionais e só começam dentro de um chat existente quando as duas pessoas aceitam, sem colocar ninguém em uma videochamada inesperada.'],
      ['A mesma conta no celular e na web', 'Sua conta Sigo funciona nos apps iOS e Android e na web sigochat.com, útil quando você viaja ou troca de aparelho. Mantenha privados seu endereço exato, trabalho e planos de viagem, use bloquear e denunciar se algo incomodar e lembre-se de que o app é para adultos 18+.'],
    ],
    [
      ['O Sigo me conecta aleatoriamente com pessoas do mundo todo?', 'Não. O Sigo não é uma roleta global aleatória. É primeiro perfil: você vê adultos próximos por distância aproximada, envia mensagens privadas e as chamadas só começam de um chat existente com consentimento.'],
      ['Posso conversar com alguém que fala outro idioma?', 'Sim. As mensagens podem ser traduzidas no chat quando você e seu par falam idiomas diferentes, para se conhecerem antes de escolher uma chamada de voz ou vídeo.'],
      ['Minha localização exata é compartilhada?', 'Não. A descoberta usa distância aproximada, não seu endereço exato. Ainda assim, evite compartilhar casa, trabalho ou localização ao vivo em mensagens e chamadas.'],
    ]
  ),
  page('fr', 'chat-video-international',
    'Chat vidéo international : langues, sécurité et fonctionnement de Sigo',
    'Vous cherchez un chat vidéo international ? Découvrez la traduction dans le chat Sigo, pourquoi le matching se fait par profils proches et comment rester en sécurité.',
    'Chat vidéo international sans roulette mondiale aléatoire.',
    'Le chat vidéo international consiste souvent à parler avec des personnes d’autres pays ou langues. Sigo suit une autre voie que la roulette mondiale aléatoire : vous découvrez d’abord des profils adultes proches par distance approximative, discutez en privé et ne lancez un appel que si les deux acceptent. La traduction aide quand les langues diffèrent.',
    [
      ['Découverte de proximité, pas d’appariement mondial aléatoire', 'Sigo montre des profils autour de vous par distance approximative ; il ne mesure pas votre adresse exacte et n’est pas une roulette mondiale aléatoire. Les conversations internationales se font donc avec des personnes proches ou en voyage, ou qui parlent la langue que vous voulez pratiquer, pas avec un inconnu au hasard sur un autre continent.'],
      ['Traduction quand les langues diffèrent', 'Si vous échangez avec quelqu’un qui parle une autre langue, le chat peut traduire les messages pour vous comprendre avant un appel. Les appels vocaux ou vidéo sont facultatifs et ne démarrent que depuis un chat existant quand les deux personnes acceptent : personne n’est jeté dans un appel caméra imprévu.'],
      ['Le même compte sur mobile et web', 'Votre compte Sigo fonctionne dans les apps iOS et Android et dans la web app sigochat.com, pratique en voyage ou lors d’un changement d’appareil. Gardez votre adresse exacte, votre travail et vos projets de voyage privés, utilisez bloquer et signaler en cas de gêne et rappelez-vous que l’app est réservée aux 18+.'],
    ],
    [
      ['Sigo me met-il en relation au hasard avec le monde entier ?', 'Non. Sigo n’est pas une roulette mondiale aléatoire. Le profil vient d’abord : vous voyez des adultes proches par distance approximative, écrivez en privé et les appels ne démarrent que depuis un chat existant avec consentement.'],
      ['Puis-je discuter avec quelqu’un qui parle une autre langue ?', 'Oui. Les messages peuvent être traduits dans le chat lorsque vous et votre correspondant parlez des langues différentes, afin de vous connaître avant un appel vocal ou vidéo.'],
      ['Ma position exacte est-elle partagée ?', 'Non. La découverte utilise une distance approximative, pas votre adresse exacte. Évitez tout de même de partager domicile, travail ou position en direct dans les messages et appels.'],
    ]
  ),
  page('de', 'internationaler-videochat',
    'Internationaler Videochat: Sprachen, Sicherheit und wie Sigo funktioniert',
    'Du suchst internationalen Videochat? Sieh, wie Sigo andere Sprachen per Chat-Übersetzung behandelt, warum Matching über nahe Profile läuft und wie du sicher bleibst.',
    'Internationaler Videochat ohne weltweite Zufalls-Roulette.',
    'Internationaler Videochat bedeutet meist, mit Menschen aus anderen Ländern oder Sprachen zu sprechen. Sigo geht einen anderen Weg als die weltweite Zufalls-Roulette: Du entdeckst zuerst nahe Erwachsenenprofile nach ungefährer Entfernung, schreibst privat und startest einen Anruf nur, wenn beide zustimmen. Übersetzung hilft bei verschiedenen Sprachen.',
    [
      ['Entdeckung in der Nähe, kein weltweites Zufalls-Matching', 'Sigo zeigt Profile in deiner Umgebung nach ungefährer Entfernung; die genaue Adresse wird nicht gemessen und es ist keine weltweite Zufalls-Roulette. Internationale Gespräche entstehen daher mit Menschen in der Nähe oder auf Reisen, oder die eine Sprache sprechen, die du üben willst, nicht mit einem zufälligen Fremden auf einem anderen Kontinent.'],
      ['Übersetzung bei verschiedenen Sprachen', 'Wenn du mit jemandem schreibst, der eine andere Sprache spricht, kann der Chat Nachrichten übersetzen, damit ihr euch vor einem Anruf versteht. Sprach- und Videoanrufe sind optional und starten nur aus einem bestehenden Chat, wenn beide zustimmen – niemand landet in einem unerwarteten Videoanruf.'],
      ['Dasselbe Konto auf Handy und Web', 'Dein Sigo-Konto funktioniert in den iOS- und Android-Apps sowie in der Web-App sigochat.com, praktisch auf Reisen oder beim Gerätewechsel. Halte genaue Adresse, Arbeitsplatz und Reisepläne privat, nutze Blockieren und Melden bei Unbehagen und beachte, dass die App für Erwachsene ab 18 ist.'],
    ],
    [
      ['Verbindet Sigo mich zufällig mit Menschen weltweit?', 'Nein. Sigo ist keine weltweite Zufalls-Roulette. Profile stehen vorn: Du siehst Erwachsene in der Nähe nach ungefährer Entfernung, schreibst privat und Anrufe starten nur aus einem bestehenden Chat mit Zustimmung.'],
      ['Kann ich mit jemandem in einer anderen Sprache chatten?', 'Ja. Nachrichten können im Chat übersetzt werden, wenn du und dein Gegenüber verschiedene Sprachen sprechen, damit ihr euch vor einem Sprach- oder Videoanruf kennenlernt.'],
      ['Wird mein genauer Standort geteilt?', 'Nein. Die Entdeckung nutzt ungefähre Entfernung, nicht deine genaue Adresse. Teile trotzdem nie Wohnadresse, Arbeitsplatz oder Live-Standort in Nachrichten und Anrufen.'],
    ]
  ),
  page('ru', 'mezhdunarodnyy-videochat',
    'Международный видеочат: языки, безопасность и как работает Sigo',
    'Ищете международный видеочат? Узнайте, как Sigo переводит сообщения в чате, почему подбор идёт по ближайшим профилям и как оставаться в безопасности.',
    'Международный видеочат без мировой случайной рулетки.',
    'Международный видеочат обычно означает общение с людьми из других стран или на других языках. Sigo идёт другим путём, чем мировая случайная рулетка: сначала вы находите профили взрослых рядом по примерному расстоянию, общаетесь приватно и начинаете звонок только по согласию обоих. Перевод помогает при разных языках.',
    [
      ['Поиск рядом, а не случайный мировой подбор', 'Sigo показывает профили вокруг по примерному расстоянию; он не измеряет точный адрес и не является мировой случайной рулеткой. Поэтому международные беседы случаются с людьми рядом или в поездке, либо говорящими на языке, который вы хотите практиковать, а не со случайным незнакомцем на другом континенте.'],
      ['Перевод при разных языках', 'Если вы общаетесь с человеком на другом языке, чат может переводить сообщения, чтобы понять друг друга до звонка. Голосовые и видеозвонки необязательны и начинаются только из существующего чата по согласию обоих — никто не попадает в неожиданный видеозвонок.'],
      ['Один аккаунт на телефоне и в веб', 'Ваш аккаунт Sigo работает в приложениях iOS и Android и в веб-приложении sigochat.com — удобно в поездке или при смене устройства. Не раскрывайте точный адрес, работу и планы поездок, используйте блокировку и жалобы при дискомфорте и помните, что приложение для взрослых 18+.'],
    ],
    [
      ['Sigo случайно соединяет меня с людьми по всему миру?', 'Нет. Sigo — не мировая случайная рулетка. Сначала профили: вы видите взрослых рядом по примерному расстоянию, пишете приватно, а звонки начинаются только из существующего чата по согласию.'],
      ['Можно ли общаться с человеком на другом языке?', 'Да. Сообщения могут переводиться в чате, когда вы и собеседник говорите на разных языках, чтобы познакомиться до голосового или видеозвонка.'],
      ['Передаётся ли моё точное местоположение?', 'Нет. Поиск использует примерное расстояние, а не точный адрес. Всё же не делитесь домашним адресом, работой или геолокацией в реальном времени в сообщениях и звонках.'],
    ]
  ),
  page('hi', 'antarrashtriya-video-chat',
    'अंतरराष्ट्रीय वीडियो चैट: भाषा, सुरक्षा और Sigo कैसे काम करता है',
    'अंतरराष्ट्रीय वीडियो चैट खोज रहे हैं? जानें Sigo चैट में अनुवाद कैसे करता है, मैचिंग पास के प्रोफ़ाइल पर क्यों आधारित है और सुरक्षित कैसे रहें।',
    'वैश्विक रैंडम रूलेट के बिना अंतरराष्ट्रीय वीडियो चैट।',
    'अंतरराष्ट्रीय वीडियो चैट का मतलब आमतौर पर दूसरे देशों या भाषाओं के लोगों से बात करना है। Sigo वैश्विक रैंडम रूलेट से अलग रास्ता अपनाता है: पहले आसपास के वयस्क प्रोफ़ाइल अनुमानित दूरी से देखते हैं, प्राइवेट मैसेज करते हैं और कॉल केवल दोनों की सहमति पर मौजूदा चैट से शुरू होती है। भाषा अलग होने पर अनुवाद मदद करता है।',
    [
      ['पास की खोज, वैश्विक रैंडम मैचिंग नहीं', 'Sigo आपके आसपास की प्रोफ़ाइल अनुमानित दूरी से दिखाता है; सटीक पता नहीं मापता और यह वैश्विक रैंडम रूलेट नहीं है। इसलिए अंतरराष्ट्रीय बातचीत पास के या यात्रा करने वाले लोगों से, या उस भाषा के लोगों से होती है जिसका आप अभ्यास करना चाहते हैं, किसी दूसरे महाद्वीप के अजनबी से नहीं।'],
      ['भाषा अलग होने पर अनुवाद', 'यदि आपकी मुलाकात किसी अन्य भाषा बोलने वाले से होती है, तो चैट कॉल से पहले संदेशों का अनुवाद कर सकता है। वॉइस और वीडियो कॉल वैकल्पिक हैं और केवल मौजूदा चैट से दोनों की सहमति पर शुरू होते हैं, ताकि कोई अचानक कैमरा कॉल में न गिरे।'],
      ['फ़ोन और वेब पर एक ही खाता', 'आपका Sigo खाता iOS व Android ऐप्स और sigochat.com वेब ऐप में चलता है, जो यात्रा या डिवाइस बदलने पर उपयोगी है। सटीक पता, कार्यस्थल और यात्रा योजनाएँ निजी रखें, असहजता पर ब्लॉक और रिपोर्ट करें और याद रखें कि ऐप 18+ वयस्कों के लिए है।'],
    ],
    [
      ['क्या Sigo मुझे दुनिया भर के लोगों से बेतरतीब जोड़ता है?', 'नहीं। Sigo वैश्विक रैंडम रूलेट नहीं है। पहले प्रोफ़ाइल: आप पास के वयस्कों को अनुमानित दूरी से देखते हैं, प्राइवेट मैसेज करते हैं और कॉल मौजूदा चैट से सहमति पर ही शुरू होती है।'],
      ['क्या मैं दूसरी भाषा बोलने वाले से चैट कर सकता हूँ?', 'हाँ। जब आप और सामने वाला अलग भाषाएँ बोलते हैं तो संदेश चैट में अनुवाद किए जा सकते हैं, जिससे वॉइस या वीडियो कॉल चुनने से पहले एक-दूसरे को जान सकें।'],
      ['क्या मेरा सटीक स्थान साझा होता है?', 'नहीं। खोज अनुमानित दूरी का उपयोग करती है, सटीक पता नहीं। फिर भी संदेशों और कॉल में घर का पता, कार्यस्थल या लाइव लोकेशन साझा न करें।'],
    ]
  ),
  page('id', 'video-chat-internasional',
    'Video chat internasional: bahasa, keamanan, dan cara kerja Sigo',
    'Mencari video chat internasional? Lihat cara Sigo menangani bahasa lain dengan terjemahan di chat, mengapa pencocokan berbasis profil terdekat, dan cara tetap aman.',
    'Video chat internasional tanpa rolet acak seluruh dunia.',
    'Video chat internasional biasanya berarti berbicara dengan orang dari negara atau bahasa lain. Sigo mengambil jalur berbeda dari rolet global acak: Anda menemukan profil dewasa terdekat berdasarkan jarak perkiraan, mengobrol privat, dan memulai panggilan hanya saat keduanya setuju. Terjemahan membantu jika bahasa berbeda.',
    [
      ['Penemuan terdekat, bukan pencocokan global acak', 'Sigo menampilkan profil di sekitar berdasarkan jarak perkiraan; tidak mengukur alamat tepat Anda dan bukan rolet acak global. Jadi percakapan internasional terjadi dengan orang terdekat atau yang bepergian, atau yang berbicara bahasa yang ingin Anda latih, bukan orang asing acak di benua lain.'],
      ['Terjemahan saat bahasa berbeda', 'Jika Anda cocok dengan seseorang yang berbicara bahasa lain, chat dapat menerjemahkan pesan agar saling paham sebelum panggilan. Panggilan suara dan video opsional dan hanya dimulai dari chat yang ada saat kedua orang setuju, sehingga tidak ada yang masuk panggilan kamera mendadak.'],
      ['Akun sama di ponsel dan web', 'Akun Sigo Anda berfungsi di aplikasi iOS dan Android serta web app sigochat.com, berguna saat bepergian atau ganti perangkat. Rahasiakan alamat tepat, tempat kerja, dan rencana perjalanan, gunakan blokir dan laporkan jika tidak nyaman, dan ingat aplikasi ini untuk dewasa 18+.'],
    ],
    [
      ['Apakah Sigo menghubungkan saya secara acak dengan orang seluruh dunia?', 'Tidak. Sigo bukan rolet global acak. Profil didahulukan: Anda melihat dewasa terdekat berdasarkan jarak perkiraan, mengirim pesan privat, dan panggilan hanya dimulai dari chat yang ada dengan persetujuan.'],
      ['Bisakah saya mengobrol dengan orang yang berbicara bahasa lain?', 'Bisa. Pesan dapat diterjemahkan di chat saat Anda dan pasangan chat berbicara bahasa berbeda, untuk saling kenal sebelum memilih panggilan suara atau video.'],
      ['Apakah lokasi tepat saya dibagikan?', 'Tidak. Penemuan memakai jarak perkiraan, bukan alamat tepat. Tetap hindari membagikan alamat rumah, kantor, atau lokasi langsung dalam pesan dan panggilan.'],
    ]
  ),
  page('th', 'widieochat-rawang-prathet',
    'วิดีโอแชทระหว่างประเทศ: ภาษา ความปลอดภัย และวิธีทำงานของ Sigo',
    'กำลังมองหาวิดีโอแชทระหว่างประเทศใช่ไหม ดูว่า Sigo จัดการภาษาอื่นด้วยการแปลในแชทอย่างไร ทำไมการจับคู่จึงเริ่มจากโปรไฟล์ใกล้เคียง และจะปลอดภัยได้อย่างไร',
    'วิดีโอแชทระหว่างประเทศโดยไม่ใช่รูเล็ตสุ่มทั่วโลก',
    'วิดีโอแชทระหว่างประเทศมักหมายถึงการคุยกับคนต่างประเทศหรือต่างภาษา Sigo ใช้เส้นทางต่างจากรูเล็ตสุ่มทั่วโลก คุณสำรวจโปรไฟล์ผู้ใหญ่ใกล้เคียงตามระยะทางโดยประมาณก่อน แชทแบบส่วนตัว และเริ่มโทรเฉพาะเมื่อทั้งสองฝ่ายตกลง การแปลช่วยเมื่อภาษาอย่างกัน',
    [
      ['ค้นพบใกล้เคียง ไม่ใช่จับคู่สุ่มทั่วโลก', 'Sigo แสดงโปรไฟล์รอบตัวตามระยะทางโดยประมาณ ไม่ได้วัดที่อยู่จริง และไม่ใช่รูเล็ตสุ่มทั่วโลก การสนทนาระหว่างประเทศจึงเกิดกับคนใกล้เคียงหรือกำลังเดินทาง หรือคนที่พูดภาษาที่คุณอยากฝึก ไม่ใช่คนแปลกหน้าสุ่มในอีกทวีป'],
      ['แปลข้อความเมื่อภาษาต่างกัน', 'หากคุณจับคู่กับคนที่พูดภาษาอื่น แชทสามารถแปลข้อความให้เข้าใจกันก่อนโทร เสียงและวิดีโอคอลเป็นทางเลือกและเริ่มจากแชทที่มีอยู่เมื่อทั้งสองฝ่ายยอมรับเท่านั้น ไม่มีใครถูกดึงเข้าวิดีโอคอลโดยไม่คาดคิด'],
      ['บัญชีเดียวบนมือถือและเว็บ', 'บัญชี Sigo ใช้งานได้ในแอป iOS และ Android และเว็บแอป sigochat.com เหมาะเมื่อเดินทางหรือเปลี่ยนอุปกรณ์ เก็บที่อยู่จริง ที่ทำงาน และแผนเดินทางเป็นความลับ ใช้บล็อกและรายงานเมื่อไม่สบายใจ และจำไว้ว่าแอปนี้สำหรับผู้ใหญ่อายุ 18 ปีขึ้นไป'],
    ],
    [
      ['Sigo จับคู่ฉันแบบสุ่มกับคนทั่วโลกหรือไม่', 'ไม่ Sigo ไม่ใช่รูเล็ตสุ่มทั่วโลก เริ่มจากโปรไฟล์ก่อน คุณเห็นผู้ใหญ่ใกล้เคียงตามระยะทางโดยประมาณ ส่งข้อความส่วนตัว และการโทรเริ่มจากแชทที่มีอยู่เมื่อได้รับความยินยอม'],
      ['ฉันแชทกับคนที่พูดภาษาอื่นได้ไหม', 'ได้ ข้อความสามารถแปลในแชทเมื่อคุณกับอีกฝ่ายพูดต่างภาษา เพื่อทำความรู้จักก่อนเลือกวิดีโอคอลหรือเสียง'],
      ['ตำแหน่งจริงของฉันถูกแชร์หรือไม่', 'ไม่ การค้นพบใช้ระยะทางโดยประมาณ ไม่ใช่ที่อยู่จริง อย่างไรก็ตาม หลีกเลี่ยงการแชร์ที่บ้าน ที่ทำงาน หรือตำแหน่งสดในข้อความและการโทร'],
    ]
  ),
  page('ja', 'kokusai-bideo-chatto',
    '国際ビデオチャット：言語・安全性・Sigoの仕組み',
    '国際ビデオチャットをお探しですか？Sigoがチャット内翻訳で言語の違いに対応する方法、近くのプロフィール優先の理由、安全に使うコツを解説します。プロフィール重視の18歳以上向けアプリです。',
    '世界のランダムルーレットではない国際ビデオチャット。',
    '国際ビデオチャットは通常、他国の人や別の言語の人と話すことを指します。Sigoは世界のランダムルーレットとは別の道を取ります。まず近くの大人のプロフィールをおおよその距離で見つけ、非公開でチャットし、双方が同意したときだけ既存のチャットから通話を始めます。言語が違えば翻訳が役立ちます。',
    [
      ['近くの探索であり、世界のランダムマッチングではない', 'Sigoは周囲のプロフィールをおおよその距離で表示し、正確な住所は測りません。世界のランダムルーレットでもありません。そのため国際的な会話は、近くにいる人や旅行中の人、練習したい言語を話す人との間で生まれ、別大陸のランダムな他人とはつながりません。'],
      ['言語が違うときの翻訳', '別の言語を話す人とマッチした場合、通話の前にチャットでメッセージを翻訳して理解し合えます。音声・ビデオ通話は任意で、既存のチャット内から双方が承諾したときだけ始まるので、突然カメラ通話に引き込まれることはありません。'],
      ['スマホとウェブで同じアカウント', 'SigoのアカウントはiOS・Androidアプリとsigochat.comのウェブアプリで使え、旅行や機種変更に便利です。正確な住所、勤務先、旅行計画は非公開にし、不快なときはブロックと通報を使い、18歳以上向けであることを忘れないでください。'],
    ],
    [
      ['Sigoは世界中の人とランダムにつながりますか？', 'いいえ。Sigoは世界のランダムルーレットではありません。プロフィール優先で、近くの大人をおおよその距離で見て非公開メッセージを送り、通話は既存のチャットから同意を得て初めて始まります。'],
      ['別の言語の人とチャットできますか？', 'はい。あなたと相手の言語が違うときはチャット内でメッセージを翻訳でき、音声・ビデオ通話を選ぶ前に互いを知ることができます。'],
      ['正確な位置情報は共有されますか？', 'いいえ。探索にはおおよその距離のみを使い、正確な住所は使いません。それでもメッセージや通話で自宅住所、勤務先、現在地を共有しないでください。'],
    ]
  ),
  page('ko', 'gukje-bidieo-chaeting',
    '국제 영상 채팅: 언어, 안전, Sigo 작동 방식',
    '국제 영상 채팅을 찾고 계신가요? Sigo가 채팅 번역으로 다른 언어를 다루는 방식, 가까운 프로필 중심 매칭의 이유, 안전하게 쓰는 법을 확인하세요.',
    '전 세계 무작위 룰렛이 아닌 국제 영상 채팅.',
    '국제 영상 채팅은 보통 다른 나라나 다른 언어의 사람과 대화하는 것을 뜻합니다. Sigo는 전 세계 무작위 룰렛과 다른 길을 갑니다. 먼저 가까운 성인 프로필을 대략적인 거리로 찾고 비공개로 채팅하며, 두 사람이 동의할 때만 기존 채팅에서 통화를 시작합니다. 언어가 다르면 번역이 도움이 됩니다.',
    [
      ['가까운 탐색이며 전 세계 무작위 매칭이 아님', 'Sigo는 주변 프로필을 대략적인 거리로 보여 주며 정확한 주소를 측정하지 않고 전 세계 무작위 룰렛도 아닙니다. 따라서 국제 대화는 가까이 있거나 여행 중인 사람, 또는 연습하고 싶은 언어를 쓰는 사람과 이루어지며 다른 대륙의 무작위 낯선 사람과 연결되지 않습니다.'],
      ['언어가 다를 때 번역', '다른 언어를 쓰는 사람과 매칭되면 통화 전에 채팅에서 메시지를 번역해 서로 이해할 수 있습니다. 음성·영상 통화는 선택이며 기존 채팅에서 두 사람이 수락할 때만 시작되므로 갑자기 카메라 통화에 들어가지 않습니다.'],
      ['휴대폰과 웹에서 같은 계정', 'Sigo 계정은 iOS·Android 앱과 sigochat.com 웹 앱에서 작동해 여행이나 기기 변경 시 편리합니다. 정확한 주소, 직장, 여행 계획은 비공개로 두고 불편하면 차단과 신고를 사용하며 18세 이상 성인용임을 기억하세요.'],
    ],
    [
      ['Sigo가 나를 전 세계 사람과 무작위로 연결하나요?', '아니요. Sigo는 전 세계 무작위 룰렛이 아닙니다. 프로필 중심으로 가까운 성인을 대략적 거리로 보고 비공개 메시지를 보내며, 통화는 기존 채팅에서 동의가 있을 때만 시작됩니다.'],
      ['다른 언어를 쓰는 사람과 채팅할 수 있나요?', '네. 두 사람의 언어가 다르면 채팅 안에서 메시지를 번역해 음성·영상 통화를 고르기 전에 서로 알아 갈 수 있습니다.'],
      ['정확한 위치가 공유되나요?', '아니요. 탐색에는 정확한 주소가 아니라 대략적인 거리를 사용합니다. 그래도 메시지와 통화에서 집 주소, 직장, 실시간 위치를 공유하지 마세요.'],
    ]
  ),
  page('zh', 'guoji-shipin-liaotian',
    '国际视频聊天：语言、安全与 Sigo 如何运作',
    '寻找国际视频聊天？了解 Sigo 如何用聊天内翻译处理不同语言、为什么匹配基于附近资料，以及如何保护安全。Sigo 是面向 18 岁以上成年人的资料优先应用，支持聊天翻译与双方同意通话。',
    '没有全球随机轮盘的国际视频聊天。',
    '国际视频聊天通常指与来自其他国家或使用其他语言的人交流。Sigo 走的是不同于全球随机轮盘的路：你先按大致距离发现附近的成人资料，私密聊天，只有双方同意后才从已有聊天发起通话。语言不同时翻译可以帮忙。',
    [
      ['附近发现，而非全球随机匹配', 'Sigo 按大致距离显示你周围的资料，不测量你的精确地址，也不是全球随机轮盘。因此国际交流对象是附近或旅行中的人，或说你想练习语言的人，而不是另一个大洲的随机陌生人。'],
      ['语言不同时的翻译', '如果你匹配到说另一种语言的人，聊天可以翻译消息，让你们在通话前互相理解。语音和视频通话是可选的，只能从已有聊天中经双方同意发起，不会有人被突然拉进镜头通话。'],
      ['手机与网页同一账号', '你的 Sigo 账号可在 iOS、Android 应用和 sigochat.com 网页应用中使用，旅行或更换设备时很方便。请对精确地址、工作地点和行程保密，遇到不适使用屏蔽和举报，并记住应用面向 18 岁以上成年人。'],
    ],
    [
      ['Sigo 会随机把我与世界各地的人连接吗？', '不会。Sigo 不是全球随机轮盘，而是资料优先：你按大致距离查看附近成人，发送私密消息，通话只能从已有聊天中经同意发起。'],
      ['我可以和说另一种语言的人聊天吗？', '可以。当你和对方语言不同时，聊天内可以翻译消息，方便在选择语音或视频通话前互相了解。'],
      ['我的精确位置会被分享吗？', '不会。发现功能使用大致距离而非精确地址。不过仍请不要在消息和通话中分享家庭住址、工作地点或实时位置。'],
    ]
  ),
  page('ms', 'sembang-video-antarabangsa',
    'Sembang video antarabangsa: bahasa, keselamatan dan cara Sigo berfungsi',
    'Mencari sembang video antarabangsa? Lihat cara Sigo mengendalikan bahasa lain dengan terjemahan dalam chat, sebab padanan berasaskan profil berdekatan dan cara kekal selamat.',
    'Sembang video antarabangsa tanpa rolet rawak sedunia.',
    'Sembang video antarabangsa biasanya bermaksud bercakap dengan orang dari negara atau bahasa lain. Sigo mengambil laluan berbeza daripada rolet global rawak: anda menemui profil dewasa berdekatan mengikut jarak anggaran, berbual secara peribadi dan hanya memulakan panggilan apabila kedua-dua bersetuju. Terjemahan membantu jika bahasa berbeza.',
    [
      ['Penemuan berdekatan, bukan padanan global rawak', 'Sigo memaparkan profil di sekeliling mengikut jarak anggaran; ia tidak mengukur alamat tepat anda dan bukan rolet global rawak. Jadi perbualan antarabangsa berlaku dengan orang berdekatan atau dalam perjalanan, atau yang bertutur bahasa yang ingin anda latih, bukan orang asing rawak di benua lain.'],
      ['Terjemahan apabila bahasa berbeza', 'Jika anda sepadan dengan seseorang yang bertutur bahasa lain, chat boleh menterjemah mesej supaya saling faham sebelum panggilan. Panggilan suara dan video adalah pilihan dan bermula hanya daripada chat sedia ada apabila kedua-dua bersetuju, jadi tiada sesiapa masuk panggilan kamera secara mengejut.'],
      ['Akaun sama di telefon dan web', 'Akaun Sigo anda berfungsi dalam apl iOS dan Android serta apl web sigochat.com, berguna semasa mengembara atau menukar peranti. Rahsiakan alamat tepat, tempat kerja dan rancangan perjalanan, gunakan sekat dan lapor jika tidak selesa, dan ingat apl ini untuk dewasa 18+.'],
    ],
    [
      ['Adakah Sigo menyambung saya secara rawak dengan orang seluruh dunia?', 'Tidak. Sigo bukan rolet global rawak. Profil didahulukan: anda melihat dewasa berdekatan mengikut jarak anggaran, menghantar mesej peribadi dan panggilan hanya bermula daripada chat sedia ada dengan persetujuan.'],
      ['Bolehkah saya berbual dengan orang yang bertutur bahasa lain?', 'Boleh. Mesej boleh diterjemah dalam chat apabila anda dan pasangan chat bertutur bahasa berbeza, untuk saling mengenali sebelum memilih panggilan suara atau video.'],
      ['Adakah lokasi tepat saya dikongsi?', 'Tidak. Penemuan menggunakan jarak anggaran, bukan alamat tepat. Namun elakkan berkongsi alamat rumah, tempat kerja atau lokasi langsung dalam mesej dan panggilan.'],
    ]
  ),
  page('fa', 'chat-video-beinulmeli',
    'چت ویدیویی بین‌المللی: زبان، امنیت و نحوه کار Sigo',
    'دنبال چت ویدیویی بین‌المللی هستید؟ ببینید Sigo چگونه زبان‌های مختلف را با ترجمه در چت مدیریت می‌کند، چرا تطبیق بر اساس پروفایل‌های نزدیک است و چگونه امن بمانید.',
    'چت ویدیویی بین‌المللی بدون چرخ‌فلک تصادفی جهانی.',
    'چت ویدیویی بین‌المللی معمولاً به معنای گفت‌وگو با افراد کشورها یا زبان‌های دیگر است. Sigo مسیری متفاوت از چرخ‌فلک تصادفی جهانی دارد: ابتدا پروفایل بزرگسالان نزدیک را بر اساس فاصله تقریبی می‌بینید، خصوصی چت می‌کنید و فقط با موافقت دو طرف از چت موجود تماس شروع می‌شود. اگر زبان‌ها متفاوت باشد ترجمه کمک می‌کند.',
    [
      ['کشف نزدیک، نه تطبیق تصادفی جهانی', 'Sigo پروفایل‌های اطراف را بر اساس فاصله تقریبی نشان می‌دهد؛ نشانی دقیق شما را اندازه نمی‌گیرد و چرخ‌فلک تصادفی جهانی نیست. بنابراین گفت‌وگوهای بین‌المللی با افراد نزدیک یا در سفر، یا کسانی که زبان موردعلاقه شما را صحبت می‌کنند شکل می‌گیرد، نه با غریبه‌ای تصادفی در قاره‌ای دیگر.'],
      ['ترجمه هنگام تفاوت زبان', 'اگر با کسی که زبان دیگری صحبت می‌کند تطبیق پیدا کنید، چت می‌تواند پیام‌ها را پیش از تماس ترجمه کند تا یکدیگر را بفهمید. تماس صوتی و ویدیویی اختیاری است و فقط از چت موجود و با پذیرش دو طرف شروع می‌شود تا کسی وارد تماس دوربین ناخواسته نشود.'],
      ['یک حساب در گوشی و وب', 'حساب Sigo شما در برنامه‌های iOS و Android و وب‌اپ sigochat.com کار می‌کند که در سفر یا تغییر دستگاه مفید است. نشانی دقیق، محل کار و برنامه سفر را خصوصی نگه دارید، هنگام ناراحتی از مسدودسازی و گزارش استفاده کنید و بدانید برنامه برای بزرگسالان ۱۸+ است.'],
    ],
    [
      ['آیا Sigo مرا تصادفی با افراد سراسر جهان وصل می‌کند؟', 'نه. Sigo چرخ‌فلک تصادفی جهانی نیست. ابتدا پروفایل: بزرگسالان نزدیک را بر اساس فاصله تقریبی می‌بینید، پیام خصوصی می‌فرستید و تماس فقط از چت موجود و با موافقت آغاز می‌شود.'],
      ['آیا می‌توانم با کسی که زبان دیگری صحبت می‌کند چت کنم؟', 'بله. وقتی شما و طرف مقابل به زبان‌های متفاوت صحبت می‌کنید پیام‌ها در چت ترجمه می‌شوند تا پیش از انتخاب تماس صوتی یا ویدیویی یکدیگر را بشناسید.'],
      ['آیا موقعیت دقیق من به اشتراک گذاشته می‌شود؟', 'نه. کشف از فاصله تقریبی استفاده می‌کند نه نشانی دقیق. با این حال از اشتراک نشانی خانه، محل کار یا موقعیت زنده در پیام‌ها و تماس‌ها پرهیز کنید.'],
    ]
  ),
];
