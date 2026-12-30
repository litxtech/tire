// Live-streaming sector pages (18+ live rooms and going live to earn).
//
// Grounded in the shipped product (checked against live production data and
// the feature catalog on 2026-12-30):
//   * live_rooms directory at /live, a stage at /live/[id] with in-room chat,
//     in-room gifts, camera/mic toggles and viewer counts;
//   * PK battles between two hosts and co-broadcast, where the gift share is
//     written to both hosts' earning wallets (half each);
//   * gifts in every channel credit the recipient's share to the earnings
//     balance, which is released and withdrawn through the verified payout flow;
//   * the app is 18+ and every room is moderated.
// Copy stays suggestive-but-clean: adult, 18+, consent, camera on the host.
// It never uses the word "sex" and never promises a fixed income.

const LANGS = {
  en: {
    tail: '18+ live rooms on Sigo',
    desc: '{label} on Sigo: 18+ live video rooms with in-room chat and gifts, plus private 1v1 chat with adults nearby. Free to download, 18+.',
    h1: '{label} — adults only, moderated, and always your choice.',
    intro: 'Sigo is chat-first: private messages with nearby adults come before anything else, and {angle} Rooms are for adults 18 and over, moderated, and entered on purpose — a camera never switches on at random.',
    sections: [
      ['How {label} works', '{angle} A live room has one host on camera and viewers who can type in the room chat, react and send virtual gifts. The stage is the host\'s: they set the title, mute the mic, hide the camera or end the room whenever they want.'],
      ['Live rooms next to private chat', 'Sigo does not ask you to perform. You can use the app purely for 1v1 messaging and calls and never open a room or post at all. Nearby discovery still works by approximate distance, never your exact address.'],
      ['Gifts, coins and the host\'s share', 'Gifts are bought with coins, which are optional virtual credit. The host share of every gift is credited to the host\'s earnings balance inside the app, where the current rate, minimums and withdrawal rules are shown. Coins are not a bank balance and no income is guaranteed.'],
      ['PK battles, co-broadcast and control', 'Two hosts can meet in a timed PK battle while their viewers push gifts for their side, and a host can invite a viewer on screen: in a co-broadcast the gift share is split evenly between the two hosts. Block, report and remove-from-room stay available in every room.'],
    ],
    faqs: [
      ['Is {label} free on Sigo?', 'Downloading Sigo, watching a live room and typing in the room chat are free. Coins are optional virtual credit used for gifts and select extras, and the price is shown before you send anything.'],
      ['Do viewers have to show their face?', 'No. Viewers watch and chat without turning their own camera on. Going on screen only happens after a co-broadcast invitation is accepted, and either side can decline.'],
      ['Can a host actually earn from live rooms?', 'Where the feature is available, the host share of gifts is credited to the earnings balance and released on the normal schedule; withdrawal needs a verified payout profile. Rates and limits are shown in the app and no earnings are guaranteed.'],
      ['Who can watch a live room?', 'Sigo is an 18+ app and rooms are moderated: users must be adults, content is reviewed, and hosts plus moderators can remove people or end a room at any time.'],
    ],
    topics: {
      liveRooms: [
        'live-video-chat-rooms',
        'Live video chat rooms',
        'watch 18+ hosts on camera, chat inside the room and send gifts while you stay a viewer.',
      ],
      goLive: [
        'go-live-and-earn',
        'Go live and earn',
        'turn your phone into an 18+ live room, keep viewers with room chat and PK battles, and receive gifts that credit your earnings balance.',
      ],
    },
  },
  tr: {
    tail: 'Sigo’da 18+ canlı yayın odaları',
    desc: '{label} Sigo’da: oda içi sohbet ve hediyelerle 18+ canlı görüntülü yayın odaları, üstelik yakınındaki yetişkinlerle özel 1v1 sohbet. Ücretsiz indir, 18+.',
    h1: '{label} — yalnızca yetişkinlere, moderasyonlu ve tamamen senin isteğinle.',
    intro: 'Sigo önce sohbet demektir: yakınındaki yetişkinlerle özel mesajlaşma her şeyden önce gelir, {angle} Odalar 18 yaş ve üzeri içindir, moderasyon altındadır ve senin kararınla girilir; kamera rastgele açılmaz.',
    sections: [
      ['{label} Sigo’da nasıl işler?', '{angle} Canlı odada bir yayıncı kameradadır; izleyiciler oda sohbetine yazar, tepki verir ve sanal hediye gönderir. Sahne yayıncınındır: başlığı o belirler, mikrofonu susturur, kamerayı kapatır veya odayı istediği an bitirir.'],
      ['Canlı odalar, özel sohbetin yanında', 'Sigo senden yayın açmanı beklemez. Uygulamayı yalnızca 1v1 mesajlaşma ve arama için kullanabilir, hiç odaya girmeyebilirsin. Yakın keşif yine yaklaşık mesafeyle çalışır; tam adresin asla görünmez.'],
      ['Hediye, coin ve yayıncının payı', 'Hediyeler coin ile alınır; coin, isteğe bağlı sanal kredidir. Her hediyenin yayıncı payı uygulama içinde kazanç bakiyene işlenir; güncel oran, alt sınır ve çekim kuralları yine uygulamada yazar. Coin banka bakiyesi değildir ve kazanç garantisi verilmez.'],
      ['PK düellosu, ortak yayın ve kontroller', 'İki yayıncı süreli bir PK düellosunda karşılaşır, izleyiciler kendi tarafları için hediye gönderir. Yayıncı bir izleyiciyi ekrana alabilir; ortak yayında hediye payı iki yayıncı arasında yarı yarıya yazılır. Engelle, bildir ve odadan çıkar kontrolleri her odada erişilebilir.'],
    ],
    faqs: [
      ['{label} Sigo’da ücretsiz mi?', 'Sigo’yu indirmek, canlı odayı izlemek ve oda sohbetine yazmak ücretsizdir. Coinler hediyeler ve seçili ekstralar için isteğe bağlı sanal kredidir; göndermeden önce ücret uygulamada gösterilir.'],
      ['İzleyicinin kamerası açılır mı?', 'Hayır. İzleyici kendi kamerasını açmadan izler ve yazar. Ekrana çıkmak yalnızca ortak yayın daveti kabul edilirse olur; taraflardan biri daveti reddedebilir.'],
      ['Yayıncı canlı yayından gerçekten kazanabilir mi?', 'Özellik mevcutsa hediyelerin yayıncı payı kazanç bakiyene işlenir ve normal kapanış takviminde serbest bırakılır; çekim için doğrulanmış ödeme profili gerekir. Oran ve limitler uygulamada yazar, kazanç garantisi yoktur.'],
      ['Canlı odayı kim izleyebilir?', 'Sigo 18+ bir uygulamadır ve odalar moderasyon altındadır: kullanıcılar yetişkin olmak zorundadır, içerik incelenir ve yayıncı ile moderatörler kişileri çıkarıp odayı kapatabilir.'],
    ],
    topics: {
      liveRooms: [
        'canli-yayin-odasi',
        'Canlı yayın odası',
        '18+ yayıncıları kamerada izle, oda içinde yazış ve izleyici olarak kalırken hediye gönder.',
      ],
      goLive: [
        'canli-yayin-ac-kazan',
        'Canlı yayın aç, kazan',
        'telefonunu 18+ bir canlı odaya çevir; oda sohbeti ve PK düellosuyla izleyiciyi tut, hediyeleri kazanç bakiyene yazdır.',
      ],
    },
  },
  es: {
    tail: 'salas en vivo 18+ en Sigo',
    desc: '{label} en Sigo: salas de vídeo en vivo 18+ con chat y regalos dentro de la sala, más chat privado 1v1 con adultos cerca. Descarga gratis, 18+.',
    h1: '{label}: solo adultos, con moderación y solo si tú quieres.',
    intro: 'Sigo es chat-first: lo primero son los mensajes privados con adultos cercanos, y {angle} Cada sala es para mayores de 18, está moderada y se entra por decisión propia; ninguna cámara se enciende al azar.',
    sections: [
      ['Cómo funciona {label}', '{angle} En una sala en vivo hay un anfitrión con cámara y espectadores que escriben en el chat, reaccionan y envían regalos virtuales. El escenario es del anfitrión: elige el título, silencia el micro, apaga la cámara o cierra la sala cuando quiera.'],
      ['Salas en vivo junto al chat privado', 'Sigo no te pide que hagas directos. Puedes usar la app solo para mensajes y llamadas 1v1 sin entrar nunca en una sala. La búsqueda cercana sigue usando distancia aproximada, nunca tu dirección exacta.'],
      ['Regalos, coins y la parte del anfitrión', 'Los regalos se compran con coins, un crédito virtual opcional. La parte del anfitrión de cada regalo se acredita en su saldo de ganancias dentro de la app, donde aparecen la tarifa actual, los mínimos y las reglas de retiro. Los coins no son dinero de banco y no se garantiza ningún ingreso.'],
      ['Duelos PK, directo conjunto y control', 'Dos anfitriones pueden medirse en un duelo PK contrarreloj mientras sus espectadores envían regalos, y un anfitrión puede invitar a un espectador a cámara: en el directo conjunto la parte del regalo se reparte a partes iguales entre los dos. Bloquear, reportar y expulsar de la sala siguen disponibles.'],
    ],
    faqs: [
      ['¿{label} es gratis en Sigo?', 'Descargar Sigo, ver una sala en vivo y escribir en su chat es gratis. Los coins son crédito virtual opcional para regalos y extras seleccionados; el precio se muestra antes de enviar nada.'],
      ['¿El espectador tiene que mostrar la cara?', 'No. Se mira y se escribe sin encender la cámara propia. Salir en pantalla solo ocurre si aceptas una invitación a un directo conjunto, y cualquiera de las partes puede rechazarla.'],
      ['¿Un anfitrión puede ganar con los directos?', 'Donde la función está disponible, la parte de los regalos se acredita en el saldo de ganancias y se libera según el calendario habitual; para retirar hace falta un perfil de pago verificado. Las tarifas y límites están en la app y no se garantizan ingresos.'],
      ['¿Quién puede ver una sala en vivo?', 'Sigo es una app 18+ y las salas están moderadas: hay que ser adulto, el contenido se revisa y anfitrión y moderadores pueden expulsar personas o cerrar la sala en cualquier momento.'],
    ],
    topics: {
      liveRooms: [
        'salas-de-video-en-vivo',
        'Salas de vídeo en vivo',
        'mira anfitriones 18+ con cámara, escribe en el chat de la sala y envía regalos sin salir en pantalla.',
      ],
      goLive: [
        'haz-un-directo-y-gana',
        'Haz un directo y gana',
        'convierte tu móvil en una sala 18+, retén audiencia con chat y duelos PK y recibe regalos que van a tu saldo de ganancias.',
      ],
    },
  },
  ar: {
    tail: 'غرف بث مباشر 18+ على Sigo',
    desc: '{label} على Sigo: غرف فيديو مباشرة للبالغين 18+ مع دردشة وهدايا داخل الغرفة، بالإضافة إلى دردشة خاصة 1v1 مع البالغين القريبين. التنزيل مجاني، 18+.',
    h1: '{label} — للبالغين فقط، بإشراف، وقرارك دائماً بيدك.',
    intro: 'يبدأ Sigo من الخاص: الرسائل الفردية مع البالغين القريبين هي الأساس، {angle} كل غرفة مخصصة لمن هم 18+ وتخضع للإشراف، وأنت من يقرر الدخول إليها — لا كاميرا تُفتح بشكل عشوائي.',
    sections: [
      ['كيف تعمل {label}', '{angle} في غرفة البث المباشر يوجد مضيف على الكاميرا، ومشاهدون يكتبون في دردشة الغرفة ويرسلون هدايا افتراضية. المسرح للمضيف: يختار العنوان، يسكت الميكروفون، يغلق الكاميرا أو ينهي الغرفة متى شاء.'],
      ['غرف البث إلى جانب الدردشة الخاصة', 'لا يطلب منك Sigo أن تبث. يمكنك استخدام التطبيق للدردشة والمكالمات الفردية فقط دون دخول أي غرفة. يبقى الاكتشاف القريب بحسب مسافة تقريبية، ولا يظهر عنوانك الدقيق أبداً.'],
      ['الهدايا والعملات وحصة المضيف', 'تُشترى الهدايا بالعملات وهي رصيد افتراضي اختياري. تُضاف حصة المضيف من كل هدية إلى رصيد أرباحه داخل التطبيق، حيث تُعرض النسبة الحالية والحدود وقواعد السحب. العملات ليست رصيداً بنكياً ولا يُضمَن أي دخل.'],
      ['مبارزات PK والبث المشترك والتحكم', 'يمكن لمضيفين أن يتقابلا في مبارزة PK محسوبة بالوقت بينما يدفع المشاهدون الهدايا لجانبهم، ويستطيع المضيف دعوة أحد المشاهدين إلى الشاشة: في البث المشترك تُقسَّم حصة الهدية مناصفة بين المضيفين. تبقى أدوات الحظر والإبلاغ وإخراج الأشخاص متاحة في كل غرفة.'],
    ],
    faqs: [
      ['هل {label} مجاني على Sigo؟', 'تنزيل Sigo ومشاهدة غرفة مباشرة والكتابة في دردشتها مجاني. العملات رصيد افتراضي اختياري للهدايا وبعض الإضافات، ويظهر السعر قبل الإرسال.'],
      ['هل على المشاهد إظهار وجهه؟', 'لا. يشاهد ويكتب دون تشغيل كاميرته. لا تظهر على الشاشة إلا إذا قبلت دعوة لبث مشترك، ويمكن لأي طرف رفض الدعوة.'],
      ['هل يستطيع المضيف الربح من البث؟', 'حيث تتوفر الميزة، تُضاف حصة المضيف من الهدايا إلى رصيد الأرباح وتُحرَّر وفق الجدول المعتاد؛ ويتطلب السحب ملف دفع موثّقا. النسب والحدود موضحة في التطبيق ولا يُضمَن دخل.'],
      ['من يستطيع مشاهدة غرفة البث؟', 'Sigo تطبيق للبالغين 18+ وغرفه تحت الإشراف: يجب أن يكون المستخدم بالغاً، ويُراجَع المحتوى، ويستطيع المضيف والمشرفون إخراج أشخاص أو إنهاء الغرفة في أي وقت.'],
    ],
    topics: {
      liveRooms: [
        'ghurfat-bath-video-mubashir',
        'غرف بث فيديو مباشر',
        'شاهد المضيفين 18+ على الكاميرا، وادردش داخل الغرفة، وأرسل هدايا وبقيت مشاهدًا.',
      ],
      goLive: [
        'abdath-mubashir-warabih',
        'أبث مباشر واربح',
        'حوّل هاتفك إلى غرفة 18+، وأبقِ المشاهدين بدردشة الغرفة ومبارزات PK، واستقبل هدايا تُضاف إلى رصيد أرباحك.',
      ],
    },
  },
  pt: {
    tail: 'salas ao vivo 18+ no Sigo',
    desc: '{label} no Sigo: salas de vídeo ao vivo 18+ com chat e presentes na sala, além de chat privado 1v1 com adultos por perto. Baixar é grátis, 18+.',
    h1: '{label}: só adultos, com moderação e quando você quiser.',
    intro: 'O Sigo é chat-first: a conversa privada com adultos próximos vem antes de tudo, e {angle} Toda sala é para maiores de 18, moderada, e você entra por escolha — nenhuma câmera liga sozinha.',
    sections: [
      ['Como funciona {label}', '{angle} Na sala ao vivo um apresentador está na câmera e quem assiste escreve no chat da sala, reage e envia presentes virtuais. O palco é do apresentador: ele escolhe o título, silencia o micro, desliga a câmera ou encerra a sala quando quiser.'],
      ['Salas ao vivo ao lado do chat privado', 'O Sigo não exige que você faça live. Dá para usar o app só para mensagens e chamadas 1v1 sem entrar em nenhuma sala. A busca por proximidade continua usando distância aproximada, nunca o endereço exato.'],
      ['Presentes, coins e a parte do apresentador', 'Os presentes são comprados com coins, um crédito virtual opcional. A parte do apresentador em cada presente entra no saldo de ganhos dentro do app, onde aparecem a taxa atual, os mínimos e as regras de saque. Coin não é saldo bancário e nenhum rendimento é garantido.'],
      ['Batalhas PK, transmissão conjunta e controle', 'Dois apresentadores podem se enfrentar numa batalha PK contra o relógio enquanto o público envia presentes, e o apresentador pode chamar um espectador para a tela: na transmissão conjunta a parte do presente divide-se meio a meio entre os dois. Bloquear, denunciar e remover da sala continuam disponíveis.'],
    ],
    faqs: [
      ['{label} é grátis no Sigo?', 'Baixar o Sigo, assistir a uma sala ao vivo e escrever no chat da sala é grátis. Os coins são crédito virtual opcional para presentes e alguns extras; o preço aparece antes de você enviar.'],
      ['Quem assiste precisa mostrar o rosto?', 'Não. Você assiste e conversa sem ligar a própria câmera. Aparecer na tela só acontece se aceitar um convite de transmissão conjunta, e qualquer lado pode recusar.'],
      ['Dá para ganhar fazendo live?', 'Onde o recurso está disponível, a parte dos presentes entra no saldo de ganhos e é liberada no calendário normal; para sacar é preciso perfil de pagamento verificado. Taxas e limites estão no app e não há garantia de renda.'],
      ['Quem pode ver uma sala ao vivo?', 'O Sigo é um app 18+ e as salas são moderadas: é preciso ser adulto, o conteúdo é revisado e apresentador e moderação podem remover pessoas ou encerrar a sala a qualquer momento.'],
    ],
    topics: {
      liveRooms: [
        'salas-de-video-ao-vivo',
        'Salas de vídeo ao vivo',
        'assista a apresentadores 18+ na câmera, converse na sala e envie presentes sem aparecer.',
      ],
      goLive: [
        'faca-uma-live-e-ganhe',
        'Faça uma live e ganhe',
        'transforme o celular numa sala 18+, segure o público com chat e batalhas PK e receba presentes no seu saldo de ganhos.',
      ],
    },
  },
  fil: {
    tail: '18+ live rooms sa Sigo',
    desc: '{label} sa Sigo: 18+ live video rooms na may chat at gift sa loob ng room, plus pribadong 1v1 chat sa mga adultong malapit. Libre i-download, 18+.',
    h1: '{label} — adulto lang, may moderation, at ikaw ang nagdeside.',
    intro: 'Chat-first ang Sigo: ang pribadong mensahe sa mga adultong malapit ang una, at {angle} Ang bawat room ay para sa 18+, may moderation, at ikaw ang nagpapasok — walang camera na biglang bumubukas nang random.',
    sections: [
      ['Paano gumagana ang {label}', '{angle} Sa live room may isang host sa camera at mga manonood na nakakapag-type sa room chat, nakakareact at nakakapadala ng virtual gift. Taga-host ang entablado: siya ang may pamagat, siya ang pumipindot ng mute, nagsasara ng camera o nanghihinto sa room kahit kailan.'],
      ['Live rooms kasabay ng pribadong chat', 'Hindi pinipilit ng Sigo na mag-live ka. Pwede mong gamitin ang app para lang sa 1v1 na mensahe at tawagan, na hindi pumapasok sa kahit anong room. Ang malapit na discovery ay gumagamit pa rin ng bandang distansya, hindi ng eksaktong address mo.'],
      ['Gifts, coins at ang share ng host', 'Binibili ang gifts gamit ang coins, na opsyonal na virtual credit. Ang share ng host sa bawat gift ay nailalagay sa earnings balance niya sa loob ng app, kung saan nakalagay ang kasalukuyang rate, minimum at mga tuntunin ng withdrawal. Hindi banko ang coins at walang garantidong kita.'],
      ['PK battles, co-broadcast at kontrol', 'May dalawang host na pwedeng magharap sa timed PK battle habang nagpapadala ang mga manonood ng gift, at maaaring paupuin sa screen ng host ang isang manonood: sa co-broadcast, kalahati-kalahati ang share ng gift sa dalawang host. Nandiyan pa rin ang block, report at tanggal sa room.'],
    ],
    faqs: [
      ['Libre ba ang {label} sa Sigo?', 'Libre ang pag-download ng Sigo, ang panonood ng live room at ang pagsulat sa room chat. Ang coins ay opsyonal na virtual credit para sa gifts at ilang extras; nakikita ang presyo bago ka magpadala.'],
      ['Kailangan ba ipakita ng manonood ang mukha?', 'Hindi. Nanonood ka at nakikipag-chat nang hindi binubuksan ang camera mo. Sa screen ka lang lumalabas kung tatanggapin ang imbitasyon sa co-broadcast, at pwedeng tumanggi ang kahit alin sa dalawa.'],
      ['May kita ba talaga sa live?', 'Kung available ang feature, ang share ng host sa gifts ay nailalagay sa earnings balance at inilalabas sa normal na schedule; kailangan ng verified payout profile para tumanggap. Nakasulat ang rate at limitasyon sa app at walang garantidong kita.'],
      ['Sino ang pwedeng manood ng live room?', 'Ang Sigo ay 18+ na app at may moderation ang mga room: adultong user ang pinapayagan, sinusuri ang content, at ang host at moderators ay pwedeng magtanggal o magsara ng room kahit kailan.'],
    ],
    topics: {
      liveRooms: [
        'live-video-chat-rooms',
        'Live video chat rooms',
        'panuorin ang 18+ host sa camera, mag-chat sa loob ng room at magpadala ng gift nang manood ka lang.',
      ],
      goLive: [
        'mag-live-at-kumita',
        'Mag-live at kumita',
        'gawing 18+ live room ang telepono mo, panatilihin ang manonood sa room chat at PK battles, at kunin ang gifts sa earnings balance.',
      ],
    },
  },
  id: {
    tail: 'ruang live 18+ di Sigo',
    desc: '{label} di Sigo: ruang video live 18+ dengan chat dan hadiah di dalam ruang, plus chat privat 1v1 dengan dewasa terdekat. Gratis diunduh, 18+.',
    h1: '{label} — khusus dewasa, dimoderasi, dan atas pilihanmu.',
    intro: 'Sigo itu chat-first: pesan privat dengan dewasa terdekat tetap yang utama, dan {angle} Setiap ruang khusus 18+, dimoderasi, dan kamu yang memutuskan masuk — tidak ada kamera yang menyala sendiri secara acak.',
    sections: [
      ['Cara {label} bekerja', '{angle} Di ruang live ada satu host di kamera dan penonton yang bisa menulis di chat ruang, bereaksi, dan mengirim hadiah virtual. Panggung milik host: dia mengatur judul, membisukan mic, mematikan kamera, atau menutup ruang kapan pun.'],
      ['Ruang live di samping chat privat', 'Sigo tidak meminta kamu tampil. Kamu bisa memakai aplikasi hanya untuk pesan dan panggilan 1v1 tanpa pernah masuk ruang. Penemuan terdekat tetap memakai jarak perkiraan, bukan alamat tepatmu.'],
      ['Hadiah, coin, dan bagian host', 'Hadiah dibeli dengan coin, yaitu kredit virtual opsional. Bagian host dari setiap hadiah masuk ke saldo earnings di dalam aplikasi, tempat tarif saat ini, minimum, dan aturan penarikan ditampilkan. Coin bukan saldo bank dan tidak ada pendapatan yang dijamin.'],
      ['Battle PK, co-broadcast, dan kontrol', 'Dua host bisa bertemu di battle PK berbatas waktu sementara penonton mengirim hadiah, dan host bisa mengundang penonton naik layar: di co-broadcast bagian hadiah dibagi rata untuk kedua host. Blokir, lapor, dan keluarkan dari ruang tetap tersedia.'],
    ],
    faqs: [
      ['Apakah {label} gratis di Sigo?', 'Mengunduh Sigo, menonton ruang live, dan menulis di chat ruang itu gratis. Coin adalah kredit virtual opsional untuk hadiah dan sejumlah fitur tambahan; harganya tampil sebelum kamu mengirim.'],
      ['Haruskah penonton menampilkan wajah?', 'Tidak. Menonton dan chatting bisa tanpa menyalakan kamera sendiri. Tampil di layar hanya terjadi kalau kamu menerima undangan co-broadcast, dan salah satu pihak boleh menolaknya.'],
      ['Benarkah host bisa earning dari live?', 'Jika fiturnya tersedia, bagian host dari hadiah masuk ke saldo earnings dan dilepas sesuai jadwal normal; penarikan butuh profil pembayaran terverifikasi. Tarif dan batasannya ada di aplikasi dan tidak ada pendapatan yang dijamin.'],
      ['Siapa yang bisa menonton ruang live?', 'Sigo adalah aplikasi 18+ dan ruang dimoderasi: pengguna harus dewasa, konten ditinjau, dan host serta moderator bisa mengeluarkan orang atau mengakhiri ruang kapan saja.'],
    ],
    topics: {
      liveRooms: [
        'ruang-video-live',
        'Ruang video live',
        'tonton host 18+ di kamera, chat di dalam ruang, dan kirim hadiah sambil tetap jadi penonton.',
      ],
      goLive: [
        'live-dan-earning',
        'Live dan earning',
        'ubah ponselmu jadi ruang 18+, tahan penonton dengan chat ruang dan battle PK, dan terima hadiah ke saldo earnings.',
      ],
    },
  },
  ru: {
    tail: 'комнаты прямых эфиров 18+ в Sigo',
    desc: '{label} в Sigo: комнаты прямых видеоэфиров 18+ с чатом и подарками внутри комнаты и личный чат 1в1 со взрослыми рядом. Скачать бесплатно, 18+.',
    h1: '{label}: только для взрослых, с модерацией и по вашему решению.',
    intro: 'Sigo начинается с приватного чата: личные сообщения со взрослыми рядом в приоритете, а {angle} Каждая комната — 18+, под модерацией, и вы сами решаете заходить: камера случайно не включится.',
    sections: [
      ['Как работают {label}', '{angle} В комнате прямого эфира один ведущий в камере, а зрители пишут в чат комнаты, реагируют и дарят виртуальные подарки. Сцена принадлежит ведущему: он задаёт заголовок, глушит микрофон, выключает камеру или завершает комнату когда захочет.'],
      ['Комнаты рядом с личным чатом', 'Sigo не заставляет вас выходить в эфир. Можно пользоваться приложением только для личных переписок и звонков 1в1, не заходя ни в одну комнату. Поиск рядом по-прежнему показывает примерное расстояние, а не ваш точный адрес.'],
      ['Подарки, монеты и доля ведущего', 'Подарки покупаются за монеты — факультативный виртуальный баланс. Доля ведущего с каждого подарка зачисляется в баланс заработка в приложении, там же указаны текущая ставка, минимумы и правила вывода. Монеты — не банковский счёт, и доход не гарантируется.'],
      ['PK-баттлы, совместный эфир и контроль', 'Два ведущих могут сойтись в PK-баттле на время, а зрители в это время поддерживают свою сторону подарками; ведущий может позвать зрителя в кадр — при совместном эфире доля подарка делится между двумя ведущими поровну. Блок, жалоба и удаление из комнаты доступны в каждой комнате.'],
    ],
    faqs: [
      ['{label} — это бесплатно?', 'Скачать Sigo, смотреть комнату прямого эфира и писать в её чат — бесплатно. Монеты — факультативный виртуальный баланс для подарков и части дополнений; цена видна до отправки.'],
      ['Зритель обязан показывать лицо?', 'Нет. Можно смотреть и переписываться, не включая свою камеру. В кадре вы оказываетесь только если принимаете приглашение в совместный эфир, и любая сторона может отказаться.'],
      ['Может ли ведущий реально зарабатывать на эфирах?', 'Там, где функция доступна, доля ведущего с подарков зачисляется в баланс заработка и освобождается по обычному графику; для вывода нужен верифицированный платёжный профиль. Ставки и лимиты указаны в приложении, доход не гарантируется.'],
      ['Кто может смотреть комнату?', 'Sigo — приложение 18+, комнаты модерируются: пользователи обязаны быть взрослыми, контент проверяется, а ведущий и модераторы могут удалять людей и закрывать комнату в любой момент.'],
    ],
    topics: {
      liveRooms: [
        'komnaty-pryamyh-efirov',
        'Комнаты прямых эфиров',
        'смотрите ведущих 18+ в камере, пишите в чат комнаты и дарите подарки оставаясь зрителем.',
      ],
      goLive: [
        'zapis-efir-zarabatyvay',
        'Запиши эфир и зарабатывай',
        'превратите телефон в комнату 18+, удерживайте зрителей чатом и PK-баттлами и получайте подарки в баланс заработка.',
      ],
    },
  },
  th: {
    tail: 'ห้องไลฟ์ 18+ บน Sigo',
    desc: '{label} บน Sigo: ห้องวิดีโอไลฟ์สำหรับผู้ใหญ่ 18+ พร้อมแชตและของขวัญในห้อง บวกแชตส่วนตัว 1v1 กับผู้ใหญ่ใกล้เคียง ดาวน์โหลดฟรี 18+',
    h1: '{label} — สำหรับผู้ใหญ่ มีการตรวจดูแล และคุณเลือกเองเสมอ',
    intro: 'Sigo เริ่มจากแชตส่วนตัวเป็นหลัก {angle} ทุกห้องจำกัดผู้ใหญ่ 18+ มีการตรวจดูแล และมีคนเข้าเมื่อเต็มใจ กล้องจะไม่เปิดเองแบบสุ่ม',
    sections: [
      ['{label} ทำงานอย่างไร', '{angle} ในห้องไลฟ์จะมีโฮสต์อยู่บนกล้องหนึ่งคนและผู้ชมที่พิมพ์ในแชตห้อง ส่งรีแอค และให้ของขวัญเสมือน เวทีเป็นของโฮสต์: ตั้งหัวข้อ ปิดไมค์ ปิดกล้อง หรือปิดห้องเมื่อไหร่ก็ได้'],
      ['ห้องไลฟ์ที่อยู่ข้างแชตส่วนตัว', 'Sigo ไม่ได้บังคับให้คุณไลฟ์ จะใช้แอปเฉพาะแชตและโทร 1v1 โดยไม่เข้าห้องเลยก็ได้ การค้นหารอบตัวยังใช้ระยะโดยประมาณ ไม่แสดงที่อยู่จริงของคุณ'],
      ['ของขวัญ เหรียญ และส่วนของโฮสต์', 'ซื้อของขวัญด้วยเหรียญซึ่งเป็นเครดิตเสมือนแบบสมัครใจ ส่วนของโฮสต์จากทุกของขวัญจะถูกเข้ายอดรายได้ในแอป ซึ่งแสดงอัตราขั้นต่ำและกฎการถอนไว้ เหรียญไม่ใช่ยอดธนาคาร และไม่มีการรับประกันรายได้'],
      ['ดวล PK ไลฟ์ร่วมกัน และการควบคุม', 'โฮสต์สองคนดวล PK แบบจับเวลาขณะที่ผู้ชมส่งของขวัญให้ฝั่งตน และโฮสต์เชิญผู้ชมขึ้นกล้องได้ — เมื่อไลฟ์ร่วมกัน ส่วนของขวัญจะแบ่งครึ่งระหว่างโฮสต์สองคน ยังคงมีบล็อก รายงาน และนำออกจากห้องในทุกห้อง'],
    ],
    faqs: [
      ['{label} บน Sigo ฟรีไหม', 'ดาวน์โหลด Sigo ดูห้องไลฟ์ และพิมพ์ในแชตห้องได้ฟรี เหรียญเป็นเครดิตเสมือนสำหรับของขวัญและบางฟีเจอร์ จะเห็นราคาก่อนส่งเสมอ'],
      ['ผู้ชมต้องโชว์หน้าไหม', 'ไม่ต้อง ดูและพิมพ์ได้โดยไม่ต้องเปิดกล้องตัวเอง จะขึ้นจอก็ต่อเมื่อตอบรับคำเชิญไลฟ์ร่วมกัน ซึ่งปฏิเสธได้'],
      ['โฮสต์รายได้จากไลฟ์ได้จริงไหม', 'เมื่อฟีเจอร์เปิดใช้งาน ส่วนของขวัญจะถูกเข้ายอดรายได้และปลดปล่อยตามตารางปกติ การถอนต้องมีโปรไฟล์รับเงินที่ยืนยันแล้ว อัตราและจำกัดแสดงในแอป และไม่รับประกันรายได้'],
      ['ใครดูห้องไลฟ์ได้บ้าง', 'Sigo เป็นแอป 18+ และห้องอยู่ภายใต้การตรวจดูแล ผู้ใช้ต้องเป็นผู้ใหญ่ เนื้อหาถูกตรวจสอบ และโฮสต์กับทีมโมเดอเรตนำคนออกหรือปิดห้องได้ทุกเมื่อ'],
    ],
    topics: {
      liveRooms: [
        'hong-vidio-live',
        'ห้องวิดีโอไลฟ์',
        'ดูโฮสต์ 18+ บนกล้อง พิมพ์คุยในห้อง และส่งของขวัญโดยยังเป็นเพียงผู้ชม',
      ],
      goLive: [
        'ped-live-rab-radi',
        'เปิดไลฟ์รับรายได้',
        'เปลี่ยนมือถือเป็นห้อง 18+ ดึงคนดูด้วยแชตห้องและดวล PK แล้วให้ของขวัญเข้ายอดรายได้ของคุณ',
      ],
    },
  },
  ms: {
    tail: 'bilik langsung 18+ di Sigo',
    desc: '{label} di Sigo: bilik video langsung 18+ dengan sembang dan hadiah dalam bilik, serta sembang peribadi 1v1 dengan dewasa berdekatan. Muat turun percuma, 18+.',
    h1: '{label} — dewasa sahaja, bermoderasi, dan ikut pilihan anda.',
    intro: 'Sigo bermula dengan sembang peribadi: mesej sulit dengan dewasa terdekat lebih utama, dan {angle} Setiap bilik untuk 18+, bermoderasi, dan anda yang memilih untuk masuk — kamera tidak akan terbuka secara rawak.',
    sections: [
      ['Bagaimana {label} berfungsi', '{angle} Dalam bilik langsung ada seorang hos di kamera dan penonton yang boleh menulis dalam sembang bilik, memberi reaksi dan menghantar hadiah maya. Pentas milik hos: dia menentukan tajuk, membisukan mikrofon, mematikan kamera atau menutup bilik pada bila-bila masa.'],
      ['Bilik langsung bersama sembang peribadi', 'Sigo tidak meminta anda membuat siaran. Anda boleh menggunakan aplikasi hanya untuk mesej dan panggilan 1v1 tanpa memasuki mana-mana bilik. Penemuan berdekatan masih menggunakan jarak anggaran, bukan alamat tepat anda.'],
      ['Hadiah, coin dan bahagian hos', 'Hadiah dibeli dengan coin, iaitu kredit maya pilihan. Bahagian hos bagi setiap hadiah dikreditkan ke imbangan pendapatan dalam aplikasi, tempat kadar semasa, minimum dan peraturan pengeluaran dipaparkan. Coin bukan imbangan bank dan tiada pendapatan dijamin.'],
      ['Pertempuran PK, siaran bersama dan kawalan', 'Dua hos boleh bertanding dalam pertempuran PK berbatas masa sementara penonton menghantar hadiah, dan hos boleh menjemput penonton ke skrin: dalam siaran bersama, bahagian hadiah dibahagi sama rata antara dua hos. Sekat, lapor dan buang dari bilik kekal tersedia.'],
    ],
    faqs: [
      ['Adakah {label} percuma di Sigo?', 'Memuat turun Sigo, menonton bilik langsung dan menulis dalam sembang bilik adalah percuma. Coin ialah kredit maya pilihan untuk hadiah dan beberapa ciri tambahan; harga dipaparkan sebelum anda menghantar.'],
      ['Perlukah penonton menunjukkan muka?', 'Tidak. Anda boleh menonton dan bersembang tanpa menghidupkan kamera sendiri. Muncul di skrin hanya jika menerima jemputan siaran bersama, dan mana-mana pihak boleh menolaknya.'],
      ['Bolehkah hos benar-benar menjana pendapatan?', 'Jika ciri ini tersedia, bahagian hos daripada hadiah dikreditkan ke imbangan pendapatan dan dilepaskan mengikut jadual biasa; pengeluaran memerlukan profil pembayaran yang disahkan. Kadar dan had dipaparkan dalam aplikasi dan tiada pendapatan dijamin.'],
      ['Siapa boleh menonton bilik langsung?', 'Sigo ialah aplikasi 18+ dan bilik dimoderasi: pengguna mesti dewasa, kandungan disemak, dan hos serta moderator boleh membuang orang atau menutup bilik pada bila-bila masa.'],
    ],
    topics: {
      liveRooms: [
        'bilik-video-langsung',
        'Bilik video langsung',
        'tonton hos 18+ di kamera, bersembang dalam bilik dan hantar hadiah sambil kekal sebagai penonton.',
      ],
      goLive: [
        'buat-live-dan-jana',
        'Buat live dan jana',
        'jadikan telefon anda bilik 18+, kekalkan penonton dengan sembang bilik dan pertempuran PK, dan terima hadiah ke imbangan pendapatan.',
      ],
    },
  },
  de: {
    tail: '18+ Live-Räume bei Sigo',
    desc: '{label} bei Sigo: Live-Video-Räume ab 18 mit Chat und Geschenken im Raum, dazu privater 1v1-Chat mit Erwachsenen in der Nähe. Kostenlos laden, 18+.',
    h1: '{label} — nur für Erwachsene, moderiert und immer deine Wahl.',
    intro: 'Sigo ist chat-first: private Nachrichten mit Erwachsenen in der Nähe stehen vorn, und {angle} Jeder Raum ist ab 18, wird moderiert und man betritt ihn freiwillig – eine Kamera geht hier nicht zufällig an.',
    sections: [
      ['So funktioniert {label}', '{angle} In einem Live-Raum ist eine Person als Host vor der Kamera, Zuschauer schreiben im Raum-Chat, reagieren und senden virtuelle Geschenke. Die Bühne gehört dem Host: Titel, Mikro stumm, Kamera aus oder Raum beenden entscheidet er oder sie.'],
      ['Live-Räume neben dem privaten Chat', 'Sigo verlangt von niemandem, live zu gehen. Du kannst die App nur für 1v1-Nachrichten und Anrufe nutzen und keinen Raum betreten. Die Umkreissuche nutzt weiterhin eine ungefähre Distanz, nie deine genaue Adresse.'],
      ['Geschenke, Coins und der Host-Anteil', 'Geschenke werden mit Coins gekauft, einem optionalen virtuellen Guthaben. Der Host-Anteil jedes Gesichts wird dem Verdienst-Konto in der App gutgeschrieben; dort stehen auch aktuelle Rate, Mindestbeträge und Auszahlungsregeln. Coins sind kein Bankguthaben und ein Einkommen ist nicht garantiert.'],
      ['PK-Duelle, Gemeinsamer Stream und Kontrolle', 'Zwei Hosts können in einem zeitlimitierten PK-Duell gegeneinander antreten, während Zuschauer Geschenke für ihre Seite senden, und ein Host kann Zuschauer ins Bild holen: Beim gemeinsamen Stream wird der Geschenk-Anteil halbiert. Sperren, Melden und aus dem Raum entfernen bleibt überall verfügbar.'],
    ],
    faqs: [
      ['Ist {label} bei Sigo kostenlos?', 'Sigo herunterladen, einen Live-Raum ansehen und im Raum-Chat schreiben ist kostenlos. Coins sind optionales virtuelles Guthaben für Geschenke und ausgewählte Extras; der Preis steht vor dem Senden.'],
      ['Müssen Zuschauer ihr Gesicht zeigen?', 'Nein. Schauen und schreiben geht ohne eigene Kamera. Ins Bild kommst du nur, wenn du eine Einladung zum gemeinsamen Stream annimmst; beide Seiten können ablehnen.'],
      ['Kann ein Host mit Live-Räumen verdienen?', 'Wo die Funktion verfügbar ist, wird der Host-Anteil aus Geschenken dem Verdienst-Konto gutgeschrieben und nach dem üblichen Zeitplan freigegeben; für die Auszahlung brauchst du ein verifiziertes Auszahlungsprofil. Raten und Grenzen stehen in der App, ein Verdienst ist nicht garantiert.'],
      ['Wer darf einen Live-Raum sehen?', 'Sigo ist eine 18+ App und Räume werden moderiert: Nutzer müssen erwachsen sein, Inhalte werden geprüft, und Hosts sowie Moderatoren können Personen entfernen oder einen Raum jederzeit beenden.'],
    ],
    topics: {
      liveRooms: [
        'live-video-raeume',
        'Live-Video-Räume',
        'schaue 18+ Hosts vor der Kamera, schreibe im Raum-Chat und sende Geschenke, während du Zuschauer bleibst.',
      ],
      goLive: [
        'live-gehen-und-verdienen',
        'Live gehen und verdienen',
        'mache dein Handy zum 18+-Raum, halte Zuschauer mit Raum-Chat und PK-Duellen und erhalte Geschenke auf dein Verdienst-Konto.',
      ],
    },
  },
  fr: {
    tail: 'salons en direct 18+ sur Sigo',
    desc: '{label} sur Sigo : salons vidéo en direct 18+ avec chat et cadeaux dans le salon, plus chat privé 1v1 avec des adultes proches. Téléchargement gratuit, 18+.',
    h1: '{label} : adultes seulement, modéré, et toujours votre choix.',
    intro: 'Sigo est chat-first : les messages privés avec des adultes proches passent en premier, et {angle} Chaque salon est réservé aux 18+, modéré, et vous décidez d’y entrer — aucune caméra ne s’ouvre au hasard.',
    sections: [
      ['Comment fonctionne {label}', '{angle} Dans un salon en direct, un hôte est à la caméra et les spectateurs écrivent dans le chat du salon, réagissent et envoient des cadeaux virtuels. La scène appartient à l’hôte : titre, micro coupé, caméra éteinte ou salon fermé, quand il veut.'],
      ['Les salons à côté du chat privé', 'Sigo ne vous demande pas de diffuser. Vous pouvez utiliser l’app uniquement pour les messages et appels 1v1 sans jamais entrer dans un salon. La découverte à proximité continue d’utiliser une distance approximative, jamais votre adresse exacte.'],
      ['Cadeaux, coins et la part de l’hôte', 'Les cadeaux s’achètent avec des coins, un crédit virtuel optionnel. La part de l’hôte sur chaque cadeau est créditée sur son solde de gains dans l’app, où figurent le taux actuel, les minimums et les règles de retrait. Les coins ne sont pas un solde bancaire et aucun revenu n’est garanti.'],
      ['Duels PK, direct à deux et contrôle', 'Deux hôtes peuvent s’affronter dans un duel PK minuté pendant que leurs spectateurs envoient des cadeaux, et un hôte peut inviter un spectateur à l’écran : lors d’un direct à deux, la part du cadeau est partagée à parts égales. Bloquer, signaler et expulser du salon restent disponibles.'],
    ],
    faqs: [
      ['{label} est-il gratuit sur Sigo ?', 'Télécharger Sigo, regarder un salon en direct et écrire dans son chat est gratuit. Les coins sont un crédit virtuel optionnel pour les cadeaux et certains extras ; le prix s’affiche avant l’envoi.'],
      ['Le spectateur doit-il montrer son visage ?', 'Non. On regarde et on discute sans allumer sa propre caméra. On apparaît à l’écran seulement si on accepte une invitation à un direct à deux, et chaque partie peut refuser.'],
      ['Un hôte peut-il vraiment gagner avec les directs ?', 'Là où la fonction est disponible, la part de l’hôte sur les cadeaux est créditée sur le solde de gains puis libérée selon le calendrier habituel ; le retrait exige un profil de paiement vérifié. Les taux et limites sont dans l’app, aucun revenu n’est garanti.'],
      ['Qui peut regarder un salon en direct ?', 'Sigo est une app 18+ et les salons sont modérés : les utilisateurs doivent être adultes, le contenu est examiné, et l’hôte comme les modérateurs peuvent expulser des personnes ou fermer le salon à tout moment.'],
    ],
    topics: {
      liveRooms: [
        'salons-video-en-direct',
        'Salons vidéo en direct',
        'regardez les hôtes 18+ à la caméra, discutez dans le salon et offrez sans montrer votre visage.',
      ],
      goLive: [
        'lancer-un-direct-et-gagner',
        'Lancer un direct et gagner',
        'transformez votre téléphone en salon 18+, gardez l’audience avec le chat et les duels PK et recevez les cadeaux sur vos gains.',
      ],
    },
  },
};

function fill(text, label, angle) {
  return text.replaceAll('{label}', label).replaceAll('{angle}', angle);
}

export const LIVE_TOPICS = ['liveRooms', 'goLive'];

export const LIVE_LANDINGS = Object.entries(LANGS).flatMap(([language, t]) =>
  Object.entries(t.topics).map(([topic, [slug, label, angle]]) => ({
    key: `${language}-${topic}`,
    language,
    topic,
    slug,
    updated: '2026-12-30',
    meta: {
      title: `${label} — ${t.tail}`,
      description: fill(t.desc, label, angle),
    },
    h1: fill(t.h1, label, angle),
    intro: fill(t.intro, label, angle),
    sections: t.sections.map(([h, p]) => ({ h: fill(h, label, angle), p: fill(p, label, angle) })),
    faqs: t.faqs.map(([q, a]) => ({ q: fill(q, label, angle), a: fill(a, label, angle) })),
  })),
);
