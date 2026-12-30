// World-language guides for fr, de, ru, id, th, ja, ko, zh, ms and fa.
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

export const WORLD_POSTS = [
  // ---------------------------------------------------------------- French
  post(
    'fr', 'brand-guide', 'quest-ce-que-sigo-chat',
    "Qu'est-ce que Sigo Chat ? L'appli de chat privé 18+",
    "Guide clair de Sigo Chat : à quoi sert l’application, comment fonctionne la découverte à proximité, ce qui est gratuit, les appels optionnels et le téléchargement officiel.",
    "Qu'est-ce que Sigo Chat ? L'appli de chat privé 18+.",
    "Sigo Chat est le nom que beaucoup utilisent pour Sigo, une application de découverte sociale réservée aux adultes et centrée sur les conversations privées en tête-à-tête. Voici ce qu’elle fait, ce qu’elle laisse volontairement de côté et comment reconnaître l’application officielle.",
    [
      ['Ce pour quoi Sigo est conçu', 'Sigo s’adresse aux adultes de 18 ans et plus qui veulent rencontrer des gens à proximité avec un fil optionnel ni course aux abonnés. Vous parcourez des profils par distance approximative, ouvrez celui qui vous intéresse et démarrez une discussion privée.'],
      ['Des fonctions qui gardent le contrôle', 'La traduction intégrée aide quand les langues diffèrent, et les appels vocaux ou vidéo ne démarrent que depuis une discussion existante. Le même compte fonctionne sur iOS, Android et le web, tandis que la localisation reste approximative.'],
      ['Comment reconnaître l’application officielle', 'Téléchargez uniquement depuis les liens de sigochat.com. Sur iOS, l’application s’appelle « Sigo Video Call » par LitxTech ; sur Android, le paquet est com.sigo.litxtech. Des noms proches comme SUGO appartiennent à d’autres éditeurs.'],
    ],
    [
      'Téléchargez uniquement depuis sigochat.com.',
      'Vérifiez LitxTech comme éditeur dans la boutique.',
      'Sigo traite le fil comme optionnel et n’a pas de classement d’abonnés.',
      'Sur Android, le paquet officiel est com.sigo.litxtech.',
    ],
  ),
  post(
    'fr', 'sigo-chat-guide', 'guide-sigo-chat-messagerie-privee',
    "Guide Sigo Chat : messagerie privée, appels et sécurité",
    "Guide pratique de Sigo Chat : créez un profil qui donne envie de répondre, utilisez messages privés et traduction, lancez des appels optionnels en gardant le contrôle.",
    "Guide Sigo Chat : messagerie privée, appels et sécurité.",
    "Sigo Chat garde volontairement une expérience simple : un profil, une conversation privée et un appel seulement quand il a du sens. Ce guide présente les usages quotidiens pour que vos premiers jours restent faciles et sûrs.",
    [
      ['Créer un profil qui donne envie de répondre', 'Ajoutez une photo nette, une courte bio et quelques centres d’intérêt pour donner à l’autre une vraie prise. Inutile de partager votre employeur, votre adresse ou votre emploi du temps : la découverte à proximité utilise déjà une distance approximative.'],
      ['Messages privés, photos et traduction', 'Chaque conversation reste entre les deux personnes concernées. Envoyez du texte, des photos, des vidéos ou des notes vocales et activez la traduction si vos langues diffèrent. Il n’y a ni fil public, ni nombre d’abonnés, ni scène de groupe.'],
      ['Des appels à vos conditions', 'Les appels vocaux et vidéo ne commencent que depuis une discussion existante : personne ne peut vous appeler à l’improviste. Si un échange vous met mal à l’aise, bloquez ou signalez depuis la conversation. Le même compte marche sur iOS, Android et le web.'],
    ],
    [
      'N’utilisez que les liens officiels de sigochat.com.',
      'Gardez votre adresse exacte hors des premiers échanges.',
      'Essayez un appel vidéo court avant de prévoir plus long.',
      'Bloquez ou signalez tôt si vos limites sont ignorées.',
    ],
  ),
  post(
    'fr', 'chat-guide', 'guide-chat-en-ligne-conversation',
    "Guide du chat en ligne : faire durer une conversation",
    "Guide simple du chat en ligne pour adultes : ouvrir avec un détail précis, équilibrer les échanges, lire le rythme et terminer poliment quand l’intérêt retombe.",
    "Guide du chat en ligne : faire durer une conversation.",
    "Une bonne conversation n’est pas un spectacle. C’est un échange de petites attentions sincères entre deux personnes. Ces habitudes marchent sur Sigo comme sur n’importe quelle messagerie et rendent le début comme la fin plus faciles.",
    [
      ['Ouvrir par une observation, pas par un script', 'Repérez un détail du profil — un lieu, une passion, une photo — et dites-en quelque chose de sincère. Les ouvertures précises sont faciles à recevoir et montrent que vous avez vu une personne, pas une fiche.'],
      ['Demander et partager à parts égales', 'La discussion s’essouffle quand l’un interroge et que l’autre répond par monosyllabes. Accompagnez chaque question d’un petit morceau de votre histoire pour laisser à l’autre une prise pour relancer.'],
      ['Lire le rythme et conclure avec tact', 'Réponses lentes, mots isolés ou questions sans retour sont des signaux pour ralentir. Si l’intérêt retombe, souhaitez bonne continuation et arrêtez ; inutile de négocier une fin. Si le courant passe, proposez un appel ou un nouveau sujet quand tous deux êtes prêts.'],
    ],
    [
      'Ouvrez sur un détail précis du profil.',
      'Équilibrez questions et réponses personnelles courtes.',
      'N’envoyez pas de relances répétées après un silence.',
      'Terminez par une phrase aimable plutôt que disparaître.',
    ],
  ),

  // ---------------------------------------------------------------- German
  post(
    'de', 'brand-guide', 'was-ist-sigo-chat',
    'Was ist Sigo Chat? Die private Chat-App ab 18 erklärt',
    'Verständlicher Überblick zu Sigo Chat: wofür die App gedacht ist, wie die Umgebungssuche funktioniert, was kostenlos ist, wann Anrufe optional sind und wie der offizielle Download klappt.',
    'Was ist Sigo Chat? Die private Chat-App ab 18 erklärt.',
    'Sigo Chat nennen viele Sigo, eine App für soziale Entdeckung für Erwachsene, die auf private Einzelgespräche setzt. Dieser Überblick zeigt, was sie macht, was sie bewusst weglässt und wie Sie die offizielle App von ähnlichen Namen unterscheiden.',
    [
      ['Wofür Sigo gedacht ist', 'Sigo ist für Erwachsene ab 18, die Menschen in der Nähe mit optionalem Feed oder Follower-Wettbewerb kennenlernen wollen. Sie sehen Profile nach ungefährer Entfernung, öffnen ein interessantes und starten einen privaten Chat.'],
      ['Funktionen mit klaren Grenzen', 'Eingebaute Übersetzung hilft bei verschiedenen Sprachen, und Sprach- oder Videoanrufe starten nur aus einem bestehenden Chat. Dasselbe Konto funktioniert auf iOS, Android und im Web; der Standort bleibt ungefähr statt exakt.'],
      ['So erkennen Sie die offizielle App', 'Laden Sie nur über die Links auf sigochat.com herunter. Unter iOS heißt der Eintrag „Sigo Video Call“ von LitxTech, unter Android lautet das Paket com.sigo.litxtech. Ähnlich klingende Namen wie SUGO gehören zu anderen Anbietern.'],
    ],
    [
      'Laden Sie nur über sigochat.com herunter.',
      'Prüfen Sie LitxTech als Herausgeber im Store.',
      'Sigo hat einen optionalen Feed und kein Follower-Ranking.',
      'Unter Android lautet das offizielle Paket com.sigo.litxtech.',
    ],
  ),
  post(
    'de', 'sigo-chat-guide', 'sigo-chat-anleitung-privater-chat',
    'Sigo Chat Anleitung: privater Chat, Anrufe und Sicherheit',
    'Praxis-Anleitung zu Sigo Chat: ein Profil erstellen, auf das man gern antwortet, Nachrichten und Übersetzung nutzen, optionale Anrufe starten und die Kontrolle behalten.',
    'Sigo Chat Anleitung: privater Chat, Anrufe und Sicherheit.',
    'Sigo Chat hält die Erfahrung absichtlich klein: ein Profil, ein privater Chat und ein Anruf nur dann, wenn er sinnvoll ist. Diese Anleitung erklärt den Alltag, damit die ersten Tage einfach und sicher bleiben.',
    [
      ['Ein Profil, auf das man gern antwortet', 'Nutzen Sie ein klares Foto, eine kurze Bio und einige Interessen, damit die andere Person einen echten Anknüpfungspunkt hat. Arbeitgeber, Adresse und Tagesablauf müssen nicht hinein — die Umgebungssuche arbeitet ohnehin mit ungefährer Entfernung.'],
      ['Private Nachrichten, Fotos und Übersetzung', 'Jedes Gespräch bleibt zwischen den beiden Beteiligten. Senden Sie Text, Fotos, Videos oder Sprachnachrichten und aktivieren Sie die Übersetzung bei verschiedenen Sprachen. Der Feed ist optional, es gibt keine Followerzahl, und Gruppenbühnen sind optional.'],
      ['Anrufe zu Ihren Bedingungen', 'Sprach- und Videoanrufe starten nur aus einem bestehenden Chat, sodass niemand Sie aus dem Nichts anrufen kann. Fühlt sich ein Gespräch unangenehm an, blockieren oder melden Sie direkt im Chat. Dasselbe Konto läuft auf iOS, Android und im Web.'],
    ],
    [
      'Nutzen Sie nur offizielle Links auf sigochat.com.',
      'Lassen Sie genaue Adresse und Arbeitgeber früh außen vor.',
      'Testen Sie einen kurzen Videoanruf vor längeren Plänen.',
      'Blockieren oder melden Sie früh, wenn Grenzen ignoriert werden.',
    ],
  ),
  post(
    'de', 'chat-guide', 'online-chat-ratgeber-gespraech',
    'Online-Chat-Ratgeber: So bleibt ein Gespräch lebendig',
    'Einfacher Online-Chat-Ratgeber für Erwachsene: mit einer konkreten Beobachtung beginnen, Fragen und Erzählen ausbalancieren, das Tempo lesen und freundlich beenden.',
    'Online-Chat-Ratgeber: So bleibt ein Gespräch lebendig.',
    'Ein gutes Gespräch ist keine Vorstellung. Zwei Menschen tauschen kleine, ehrliche Aufmerksamkeiten aus. Diese Gewohnheiten funktionieren auf Sigo wie in jeder Messaging-App und machen Anfang wie Ende leichter.',
    [
      ['Mit einer Beobachtung beginnen, nicht mit einem Skript', 'Suchen Sie ein Detail im Profil — einen Ort, ein Hobby, ein Foto — und sagen Sie etwas Ehrliches dazu. Konkrete Einstiege sind leicht zu beantworten und zeigen, dass Sie eine Person gesehen haben.'],
      ['Fragen und Erzählen im Gleichgewicht', 'Das Gespräch stockt, wenn einer nur fragt und der andere einsilbig antwortet. Ergänzen Sie jede Frage um ein kleines Stück eigener Geschichte, damit die andere Person anknüpfen kann.'],
      ['Tempo lesen und freundlich beenden', 'Langsame Antworten, Einzelwörter oder fehlende Rückfragen sind Zeichen, es ruhiger angehen zu lassen. Lässt das Interesse nach, wünschen Sie alles Gute und hören auf; ein Abschluss muss nicht ausgehandelt werden. Läuft es gut, schlagen Sie einen Anruf oder neues Thema vor, wenn beide bereit sind.'],
    ],
    [
      'Beginnen Sie mit einem konkreten Profildetail.',
      'Balancieren Sie Fragen mit kurzen persönlichen Antworten.',
      'Keine wiederholten Nachfragen nach einer kühlen Antwort.',
      'Beenden Sie mit einem freundlichen Satz statt zu verschwinden.',
    ],
  ),

  // ---------------------------------------------------------------- Russian
  post(
    'ru', 'brand-guide', 'chto-takoe-sigo-chat',
    'Что такое Sigo Chat? Приватный чат для взрослых 18+',
    'Понятный обзор Sigo Chat: для чего нужно приложение, как работает поиск людей рядом, что бесплатно, когда видеозвонки по желанию и как скачать официальную версию.',
    'Что такое Sigo Chat? Приватный чат для взрослых 18+.',
    'Sigo Chat — так многие называют Sigo, приложение для социального знакомства взрослых с акцентом на личные разговоры один на один. Здесь коротко о том, что оно умеет, чего сознательно избегает и как отличить официальную версию от похожих названий.',
    [
      ['Для чего создан Sigo', 'Sigo рассчитан на взрослых старше 18, которым хочется знакомиться с людьми рядом публичная лента — по желанию и гонки за подписчиками. Вы смотрите анкеты по примерному расстоянию, открываете интересную и начинаете личный чат.'],
      ['Функции с понятными границами', 'Встроенный перевод помогает, когда языки различаются, а голосовые и видеозвонки начинаются только из уже открытого чата. Один аккаунт работает на iOS, Android и в веб-версии, а местоположение остаётся приблизительным.'],
      ['Как убедиться, что приложение официальное', 'Скачивайте только по ссылкам на sigochat.com. В iOS приложение называется «Sigo Video Call» от LitxTech, в Android пакет — com.sigo.litxtech. Похожие имена вроде SUGO принадлежат другим разработчикам.'],
    ],
    [
      'Скачивайте приложение только с sigochat.com.',
      'Проверяйте разработчика LitxTech в магазине.',
      'В Sigo публичная лента необязательна, и нет рейтинга подписчиков.',
      'В Android официальный пакет — com.sigo.litxtech.',
    ],
  ),
  post(
    'ru', 'sigo-chat-guide', 'sigo-chat-kak-polzovatsya',
    'Sigo Chat: личные сообщения, звонки и безопасность',
    'Практическая инструкция по Sigo Chat: как оформить анкету, использовать личные сообщения и перевод, начинать звонки по желанию и сохранять контроль над общением.',
    'Sigo Chat: личные сообщения, звонки и безопасность.',
    'Sigo Chat намеренно держит опыт простым: одна анкета, один личный чат и звонок только тогда, когда он уместен. Эта инструкция разбирает повседневные шаги, чтобы первые дни были спокойными и безопасными.',
    [
      ['Анкета, на которую хочется ответить', 'Добавьте чёткое фото, короткое описание и несколько интересов, чтобы собеседнику было за что зацепиться. Работу, точный адрес и распорядок указывать не нужно — поиск рядом и так показывает примерное расстояние.'],
      ['Личные сообщения, фото и перевод', 'Каждый разговор остаётся между двумя людьми. Отправляйте текст, фото, видео или голосовые заметки и включайте перевод, если языки разные. Публичной ленты, счётчика подписчиков и групповых комнат здесь нет.'],
      ['Звонки на ваших условиях', 'Голосовые и видеозвонки начинаются только из существующего чата, поэтому внезапно позвонить вам никто не сможет. Если общение настораживает, заблокируйте или пожалуйтесь прямо в чате. Тот же аккаунт работает на iOS, Android и в вебе.'],
    ],
    [
      'Пользуйтесь только официальными ссылками на sigochat.com.',
      'Не делитесь точным адресом и местом работы в начале.',
      'Попробуйте короткий видеозвонок до долгих планов.',
      'Блокируйте или жалуйтесь раньше, если границы нарушают.',
    ],
  ),
  post(
    'ru', 'chat-guide', 'gid-online-chat-kak-vesti-besedu',
    'Гид по онлайн-чату: как поддерживать разговор',
    'Простой гид по онлайн-чату для взрослых: начинать с конкретного наблюдения, держать баланс вопросов и историй, чувствовать темп и вежливо завершать беседу.',
    'Гид по онлайн-чату: как поддерживать разговор.',
    'Хороший разговор — не представление, а обмен небольшими искренними порциями внимания. Эти привычки работают и в Sigo, и в любом мессенджере: начать и закончить становится легче.',
    [
      ['Начните с наблюдения, а не со скрипта', 'Найдите в анкете одну деталь — место, увлечение, фото — и скажите о ней что-то честное. Конкретное начало легко продолжить, и оно показывает, что вы увидели человека, а не карточку.'],
      ['Спрашивайте и рассказывайте поровну', 'Разговор вянет, когда один только задаёт вопросы, а другой отвечает односложно. Дополняйте каждый вопрос небольшим кусочком своей истории, чтобы собеседнику было за что зацепиться.'],
      ['Чувствуйте темп и завершайте вежливо', 'Медленные ответы, односложные реплики или отсутствие встречных вопросов — повод сбавить шаг. Если интерес угас, пожелайте доброго и остановитесь; договариваться о финале не нужно. Если идёт легко, предложите звонок или новую тему, когда оба готовы.'],
    ],
    [
      'Начинайте с конкретной детали анкеты.',
      'Балансируйте вопросы короткими личными ответами.',
      'Не отправляйте повторные сообщения после холодного ответа.',
      'Завершайте доброй фразой, а не исчезновением.',
    ],
  ),

  // ---------------------------------------------------------------- Indonesian
  post(
    'id', 'brand-guide', 'apa-itu-sigo-chat',
    'Apa itu Sigo Chat? Aplikasi obrolan privat 18+',
    'Panduan jelas tentang Sigo Chat: fungsi aplikasi, cara kerja jelajah sekitar, apa yang gratis, panggilan opsional dan cara memastikan unduhan resmi.',
    'Apa itu Sigo Chat? Aplikasi obrolan privat 18+.',
    'Sigo Chat adalah nama yang sering dipakai untuk Sigo, aplikasi penemuan sosial dewasa yang berfokus pada percakapan pribadi satu lawan satu. Berikut ringkasan fungsinya, hal yang sengaja tidak ada, dan cara membedakan aplikasi resmi dari nama yang mirip.',
    [
      ['Untuk apa Sigo dirancang', 'Sigo ditujukan bagi dewasa 18 tahun ke atas yang ingin bertemu orang di sekitar dengan feed yang opsional dan tanpa perlombaan pengikut. Anda melihat profil berdasarkan jarak perkiraan, membuka yang menarik, lalu memulai obrolan pribadi.'],
      ['Fitur dengan batas yang jelas', 'Terjemahan bawaan membantu saat bahasa berbeda, dan panggilan suara atau video hanya dimulai dari obrolan yang sudah ada. Akun yang sama berfungsi di iOS, Android dan web, sementara lokasi tetap perkiraan.'],
      ['Cara memastikan aplikasi resmi', 'Unduh hanya dari tautan di sigochat.com. Di iOS namanya “Sigo Video Call” oleh LitxTech; di Android paketnya com.sigo.litxtech. Nama mirip seperti SUGO milik pengembang lain.'],
    ],
    [
      'Unduh hanya melalui sigochat.com.',
      'Periksa LitxTech sebagai penerbit di toko aplikasi.',
      'Sigo tidak punya feed publik atau peringkat pengikut.',
      'Di Android paket resminya com.sigo.litxtech.',
    ],
  ),
  post(
    'id', 'sigo-chat-guide', 'panduan-sigo-chat-obrolan-pribadi',
    'Panduan Sigo Chat: obrolan pribadi, panggilan dan keamanan',
    'Panduan praktis Sigo Chat: buat profil yang mudah dijawab, gunakan pesan pribadi dan terjemahan, mulai panggilan opsional dan tetap pegang kendali.',
    'Panduan Sigo Chat: obrolan pribadi, panggilan dan keamanan.',
    'Sigo Chat sengaja membuat pengalamannya sederhana: satu profil, satu obrolan pribadi, dan panggilan hanya saat masuk akal. Panduan ini membahas pemakaian sehari-hari agar hari-hari pertama tetap mudah dan aman.',
    [
      ['Buat profil yang mengundang balasan', 'Tambahkan foto yang jelas, bio singkat dan beberapa minat agar orang lain punya hal nyata untuk ditanggapi. Anda tidak perlu membagikan kantor, alamat atau jadwal harian — jelajah sekitar sudah memakai jarak perkiraan.'],
      ['Pesan pribadi, foto dan terjemahan', 'Setiap percakapan hanya antara dua orang di dalamnya. Kirim teks, foto, video atau pesan suara, dan aktifkan terjemahan jika bahasanya berbeda. Feed bersifat opsional, jumlah pengikut atau panggung grup.'],
      ['Panggilan sesuai keinginan Anda', 'Panggilan suara dan video hanya dimulai dari obrolan yang sudah ada, jadi tidak ada yang bisa menelepon tiba-tiba. Jika percakapan terasa tidak nyaman, blokir atau laporkan dari obrolan. Akun yang sama bekerja di iOS, Android dan web.'],
    ],
    [
      'Gunakan hanya tautan resmi di sigochat.com.',
      'Jangan bagikan alamat lengkap dan kantor di awal obrolan.',
      'Coba panggilan video singkat sebelum rencana panjang.',
      'Blokir atau laporkan lebih awal jika batas Anda diabaikan.',
    ],
  ),
  post(
    'id', 'chat-guide', 'panduan-chat-online-menjaga-obrolan',
    'Panduan chat online: cara menjaga obrolan tetap hidup',
    'Panduan chat online sederhana untuk dewasa: mulai dengan pengamatan spesifik, seimbangkan bertanya dan berbagi, baca ritme lalu akhiri dengan sopan.',
    'Panduan chat online: cara menjaga obrolan tetap hidup.',
    'Obrolan yang baik bukan pertunjukan. Itu dua orang yang bertukar perhatian kecil dan tulus. Kebiasaan ini berlaku di Sigo atau aplikasi pesan lain, dan membuat awal maupun akhir percakapan lebih mudah.',
    [
      ['Mulai dengan pengamatan, bukan skrip', 'Pilih satu detail dari profil — tempat, hobi, foto — dan katakan sesuatu yang jujur tentangnya. Pembuka spesifik mudah dijawab dan menunjukkan bahwa Anda melihat seorang pribadi, bukan sekadar kartu.'],
      ['Bertanya dan berbagi sama porsi', 'Percakapan macet ketika satu pihak hanya wawancara dan pihak lain menjawab singkat. Sertakan sedikit cerita Anda di setiap pertanyaan agar orang lain punya ruang untuk menanggapi.'],
      ['Baca ritme dan akhiri dengan baik', 'Balasan lambat, jawaban satu kata atau tanpa pertanyaan balik adalah isyarat untuk melambat. Jika minat memudar, ucapkan baik-baik lalu berhenti; tidak perlu menegosiasikan penutup. Jika mengalir, usulkan panggilan atau topik baru saat keduanya siap.'],
    ],
    [
      'Buka dengan detail spesifik dari profil.',
      'Seimbangkan pertanyaan dengan jawaban pribadi singkat.',
      'Jangan kirim pesan beruntun setelah balasan dingin.',
      'Akhiri dengan kalimat ramah daripada menghilang.',
    ],
  ),

  // ---------------------------------------------------------------- Thai
  post(
    'th', 'brand-guide', 'sigo-chat-khuen-arai',
    'Sigo Chat คืออะไร? แอปแชทส่วนตัวสำหรับ 18+',
    'คู่มือชัดเจนเกี่ยวกับ Sigo Chat: แอปนี้ทำอะไร ค้นหาคนใกล้เคียงอย่างไร ส่วนไหนฟรี วิดีโอคอลเป็นตัวเลือก และวิธีตรวจสอบการดาวน์โหลดอย่างเป็นทางการ',
    'Sigo Chat คืออะไร? แอปแชทส่วนตัวสำหรับ 18+.',
    'Sigo Chat คือชื่อที่หลายคนใช้เรียก Sigo แอปค้นหาสังคมสำหรับผู้ใหญ่ที่เน้นการสนทนาส่วนตัวแบบหนึ่งต่อหนึ่ง บทความนี้สรุปว่าแอปทำอะไร ตั้งใจละอะไรไว้ และจะแยกแอปทางการจากชื่อที่คล้ายกันได้อย่างไร',
    [
      ['Sigo ถูกออกแบบมาเพื่ออะไร', 'Sigo สำหรับผู้ใหญ่อายุ 18 ปีขึ้นไปที่อยากรู้จักคนใกล้ตัวโดยฟีดสาธารณะเลือกได้หรือการแข่งกันเรื่องผู้ติดตาม คุณดูโปรไฟล์ตามระยะทางโดยประมาณ เปิดคนที่น่าสนใจ แล้วเริ่มแชทส่วนตัว'],
      ['ฟีเจอร์ที่กำหนดขอบเขตชัดเจน', 'ระบบแปลในตัวช่วยเมื่อพูดต่างภาษา และการโทรด้วยเสียงหรือวิดีโอจะเริ่มจากแชทที่มีอยู่แล้วเท่านั้น บัญชีเดียวใช้ได้บน iOS, Android และเว็บ โดยตำแหน่งยังเป็นเพียงระยะทางโดยประมาณ'],
      ['วิธีตรวจสอบว่าเป็นแอปทางการ', 'ดาวน์โหลดจากลิงก์บน sigochat.com เท่านั้น บน iOS ชื่อแอปคือ “Sigo Video Call” โดย LitxTech ส่วน Android แพ็กเกจคือ com.sigo.litxtech ชื่อใกล้เคียงอย่าง SUGO เป็นของนักพัฒนารายอื่น'],
    ],
    [
      'ดาวน์โหลดจาก sigochat.com เท่านั้น',
      'ตรวจชื่อผู้เผยแพร่ LitxTech ในสโตร์',
      'ใน Sigo การโพสต์เป็นตัวเลือกหรือการจัดอันดับผู้ติดตาม',
      'บน Android แพ็กเกจทางการคือ com.sigo.litxtech',
    ],
  ),
  post(
    'th', 'sigo-chat-guide', 'khu-meu-sigo-chat-privat',
    'คู่มือ Sigo Chat: แชทส่วนตัว การโทร และความปลอดภัย',
    'คู่มือใช้งาน Sigo Chat: สร้างโปรไฟล์ที่คนอยากตอบ ใช้ข้อความส่วนตัวและระบบแปล เริ่มการโทรตามสมัครใจ และควบคุมได้เสมอ',
    'คู่มือ Sigo Chat: แชทส่วนตัว การโทร และความปลอดภัย.',
    'Sigo Chat ตั้งใจให้ประสบการณ์เรียบง่าย: โปรไฟล์เดียว แชทส่วนตัวหนึ่งห้อง และการโทรเฉพาะเมื่อเหมาะสม คู่มือนี้พาดูการใช้งานประจำวันเพื่อให้วันแรกของคุณง่ายและปลอดภัย',
    [
      ['สร้างโปรไฟล์ที่ชวนให้ตอบ', 'ใส่รูปชัดเจน ประวัติสั้น ๆ และความสนใจไม่กี่อย่าง เพื่อให้อีกฝ่ายมีเรื่องจริงให้ตอบ ไม่จำเป็นต้องบอกที่ทำงาน ที่อยู่ หรือตารางประจำวัน เพราะการค้นหาใกล้เคียงใช้ระยะทางโดยประมาณอยู่แล้ว'],
      ['ข้อความส่วนตัว รูปภาพ และการแปล', 'ทุกบทสนทนาอยู่ระหว่างสองคนเท่านั้น ส่งข้อความ รูป วิดีโอ หรือข้อความเสียง และเปิดระบบแปลเมื่อคนละภาษา ฟีดสาธารณะเลือกได้ จำนวนผู้ติดตาม หรือเวทีกลุ่มให้ดูแล'],
      ['การโทรตามเงื่อนไขของคุณ', 'การโทรเสียงและวิดีโอเริ่มจากแชทที่มีอยู่เท่านั้น จึงไม่มีใครโทรมาหาคุณแบบไม่ทันตั้งตัว หากบทสนทนาทำให้อึดอัด ให้บล็อกหรือรายงานจากในแชท บัญชีเดียวใช้ได้บน iOS, Android และเว็บ'],
    ],
    [
      'ใช้เฉพาะลิงก์ทางการบน sigochat.com',
      'อย่าให้ที่อยู่ละเอียดหรือที่ทำงานในช่วงแรก',
      'ลองวิดีโอคอลสั้น ๆ ก่อนนัดหมายยาว',
      'บล็อกหรือรายงานทันทีเมื่อมีคนไม่เคารพขอบเขต',
    ],
  ),
  post(
    'th', 'chat-guide', 'khu-meu-chat-online-bot-san-thana',
    'คู่มือแชทออนไลน์: วิธีทำให้บทสนทนายาวขึ้น',
    'คู่มือแชทออนไลน์ง่าย ๆ สำหรับผู้ใหญ่: เริ่มจากการสังเกตที่เจาะจง ถามและเล่าให้สมดุล อ่านจังหวะ แล้วจบอย่างสุภาพ',
    'คู่มือแชทออนไลน์: วิธีทำให้บทสนทนายาวขึ้น.',
    'บทสนทนาที่ดีไม่ใช่การแสดง แต่คือการแลกเปลี่ยนความใส่ใจเล็ก ๆ อย่างจริงใจระหว่างสองคน นิสัยเหล่านี้ใช้ได้ทั้งบน Sigo และแอปแชทอื่น และทำให้เริ่มและจบง่ายขึ้น',
    [
      ['เริ่มด้วยการสังเกต ไม่ใช่สคริปต์', 'เลือกหนึ่งรายละเอียดจากโปรไฟล์ — สถานที่ งานอดิเรก หรือรูปภาพ — แล้วพูดอะไรที่จริงใจเกี่ยวกับสิ่งนั้น จุดเปิดที่เจาะจงตอบง่ายและแสดงว่าคุณเห็นคน ไม่ใช่แค่การ์ด'],
      ['ถามและเล่าให้พอดีกัน', 'บทสนทนาจะหยุดนิ่งเมื่อฝ่ายหนึ่งเอาแต่ถาม อีกฝ่ายตอบสั้น ๆ ให้เล่าเรื่องเล็ก ๆ ของคุณประกอบทุกคำถาม เพื่อเปิดที่ให้อีกฝ่ายต่อบทสนทนาได้'],
      ['อ่านจังหวะและจบอย่างนุ่มนวล', 'ตอบช้า ตอบคำเดียว หรือไม่ถามกลับคือสัญญาณให้ผ่อนลง หากความสนใจลดลง ให้อวยพรและหยุดได้ ไม่จำเป็นต้องต่อรองการจบ หากไปได้ดี ค่อยเสนอการโทรหรือหัวข้อใหม่เมื่อทั้งสองพร้อม'],
    ],
    [
      'เปิดด้วยรายละเอียดเฉพาะจากโปรไฟล์',
      'สมดุลคำถามกับคำตอบส่วนตัวสั้น ๆ',
      'ไม่ส่งข้อความตามซ้ำหลังได้คำตอบเย็น ๆ',
      'จบด้วยประโยคสุภาพแทนการหายไป',
    ],
  ),

  // ---------------------------------------------------------------- Japanese
  post(
    'ja', 'brand-guide', 'sigo-chat-towa',
    'Sigo Chatとは？18歳以上のためのプライベートチャットアプリ',
    'Sigo Chatのわかりやすい解説：アプリの目的、近くの人を探す仕組み、無料でできること、任意のビデオ通話、公式ダウンロードの確認方法。',
    'Sigo Chatとは？18歳以上のためのプライベートチャットアプリ。',
    'Sigo Chatは、アプリSigoを指す呼び方の一つです。大人同士の1対1の会話を中心にしたソーシャル発見アプリで、できること、あえて持たせていない機能、似た名前のアプリと見分ける方法をまとめました。',
    [
      ['Sigoの目的', 'Sigoは18歳以上の大人が、公開フィードやフォロワー競争なしで近くの人と出会うためのアプリです。おおよその距離からプロフィールを見て、気になる相手を開き、プライベートチャットを始めます。'],
      ['体験を形づくる機能', '言語が違うときは内蔵の翻訳が助けになり、音声・ビデオ通話は既存のチャット内からしか始まりません。同じアカウントがiOS、Android、Webで使え、位置情報は正確な住所ではなくおおよその距離のままです。'],
      ['公式アプリの確認方法', 'ダウンロードはsigochat.comのリンクからのみ行ってください。iOSではLitxTechの「Sigo Video Call」、Androidではパッケージcom.sigo.litxtechが公式です。SUGOのような似た名前は別の開発者のアプリです。'],
    ],
    [
      'ダウンロードはsigochat.comからのみ。',
      'ストアで開発元がLitxTechか確認する。',
      'Sigoに公開フィードやフォロワー順位はない。',
      'Androidの公式パッケージはcom.sigo.litxtech。',
    ],
  ),
  post(
    'ja', 'sigo-chat-guide', 'sigo-chat-tsukaikata',
    'Sigo Chatガイド：プライベートチャット、通話、安全',
    'Sigo Chatの実践ガイド：返信されやすいプロフィールを作り、個人メッセージと翻訳を使い、必要なら通話を始めて主導権を保つ方法。',
    'Sigo Chatガイド：プライベートチャット、通話、安全。',
    'Sigo Chatは体験をあえて小さく保っています。プロフィールは一つ、会話はプライベートに一つ、通話は意味があるときだけ。毎日の使い方を押さえて、最初の数日をシンプルで安全にしましょう。',
    [
      ['返信したくなるプロフィールを作る', 'はっきりした写真、短い自己紹介、いくつかの興味を入れると、相手が返しやすい具体的な材料になります。勤務先や住所、毎日の予定まで書く必要はありません。近くの検索はおおよその距離を使います。'],
      ['プライベートメッセージ、写真、翻訳', '会話はその二人の間だけに残ります。テキスト、写真、動画、ボイスメモを送り、言語が違えば翻訳をオンにできます。公開フィードやフォロワー数、グループの舞台はありません。'],
      ['自分の条件で通話する', '音声・ビデオ通話は既存のチャット内からしか始まらないので、突然電話がかかってくることはありません。違和感があればチャットからブロックか報告を。同じアカウントがiOS、Android、Webで動きます。'],
    ],
    [
      'sigochat.comの公式リンクだけを使う。',
      '最初の会話で正確な住所や勤務先を明かさない。',
      '長い約束の前に短いビデオ通話を試す。',
      '境界を無視する相手は早めにブロックか報告。',
    ],
  ),
  post(
    'ja', 'chat-guide', 'online-chat-kaiwa-tsuzukeru',
    'オンラインチャット入門：会話を続けるコツ',
    '大人のためのシンプルなオンラインチャット術：具体的な観察から始め、質問と自己開示のバランスをとり、ペースを読み、丁寧に終える方法。',
    'オンラインチャット入門：会話を続けるコツ。',
    '良い会話はショーではありません。二人が小さく誠実な関心を交換することです。この習慣はSigoでも他のメッセージアプリでも使え、始め方も終わり方も楽になります。',
    [
      ['台本ではなく観察から始める', 'プロフィールから場所、趣味、写真など一つ選び、それについて正直な感想を伝えます。具体的な切り出しは返信しやすく、リストの一行ではなく人を見たことが伝わります。'],
      ['質問と共有を同じくらいに', '片方だけが質問し、もう片方が一言で返すと会話は止まります。質問ごとに自分の話を少し添えると、相手が続けやすい余白ができます。'],
      ['ペースを読み、穏やかに終える', '遅い返信、一言だけの返答、質問の返しがないのは、少し引くサインです。関心が薄れたら相手の幸運を願って止めましょう。終わりを交渉する必要はありません。流れが良ければ、双方が整ったとき通話や新しい話題を提案します。'],
    ],
    [
      'プロフィールの具体的な点から始める。',
      '質問には短い自己開示を添える。',
      '冷たい返信のあとに連続で追いメッセージしない。',
      '消えるのではなく、やさしい一文で締める。',
    ],
  ),

  // ---------------------------------------------------------------- Korean
  post(
    'ko', 'brand-guide', 'sigo-chat-neun-mueot',
    'Sigo Chat란? 18+ 비공개 채팅 앱 소개',
    'Sigo Chat을 쉽게 설명합니다: 앱의 목적, 근처 사람 찾기 방식, 무료 기능, 선택형 영상 통화와 공식 다운로드 확인 방법.',
    'Sigo Chat란? 18+ 비공개 채팅 앱 소개.',
    'Sigo Chat은 Sigo 앱을 부르는 이름 중 하나입니다. 성인 간 1:1 대화에 집중한 소셜 발견 앱으로, 무엇을 하고 무엇을 의도적으로 빼놓았는지, 비슷한 이름의 앱과 어떻게 구별하는지 정리했습니다.',
    [
      ['Sigo의 목적', 'Sigo는 공개 피드나 팔로워 경쟁 없이 가까운 사람을 만나고 싶은 18세 이상 성인을 위한 앱입니다. 대략적인 거리로 프로필을 살펴보고 관심 가는 사람을 열어 비공개 채팅을 시작합니다.'],
      ['경험을 만드는 기능', '언어가 다르면 내장 번역이 도움이 되고, 음성·영상 통화는 이미 열린 채팅 안에서만 시작됩니다. 같은 계정이 iOS, Android, 웹에서 작동하며 위치는 정확한 주소가 아닌 대략적인 거리로 표시됩니다.'],
      ['공식 앱인지 확인하는 방법', '다운로드는 sigochat.com의 링크에서만 하세요. iOS는 LitxTech의 “Sigo Video Call”, Android는 패키지 com.sigo.litxtech가 공식입니다. SUGO처럼 비슷한 이름은 다른 개발자의 앱입니다.'],
    ],
    [
      '다운로드는 sigochat.com에서만 받으세요.',
      '스토어에서 게시자가 LitxTech인지 확인하세요.',
      'Sigo에는 공개 피드나 팔로워 순위가 없습니다.',
      'Android 공식 패키지는 com.sigo.litxtech입니다.',
    ],
  ),
  post(
    'ko', 'sigo-chat-guide', 'sigo-chat-sayong-beop',
    'Sigo Chat 가이드: 비공개 채팅, 통화, 안전',
    'Sigo Chat 실전 가이드: 답장을 부르는 프로필 만들기, 개인 메시지와 번역 사용, 원할 때만 통화 시작하고 주도권 지키기.',
    'Sigo Chat 가이드: 비공개 채팅, 통화, 안전.',
    'Sigo Chat은 경험을 의도적으로 단순하게 유지합니다. 프로필 하나, 비공개 대화 하나, 그리고 의미 있을 때만 통화를 시작합니다. 일상적인 사용법을 알아 두면 첫 며칠이 쉬우면서도 안전합니다.',
    [
      ['답장을 부르는 프로필 만들기', '선명한 사진, 짧은 소개, 몇 가지 관심사를 넣으면 상대가 반응할 실제 거리가 생깁니다. 직장, 주소, 일과표를 공개할 필요는 없습니다. 근처 탐색은 이미 대략적인 거리를 사용합니다.'],
      ['개인 메시지, 사진, 번역', '모든 대화는 그 두 사람 사이에만 남습니다. 문자, 사진, 영상, 음성 메시지를 보내고 언어가 다르면 번역을 켜세요. 공개 피드, 팔로워 수, 그룹 무대는 없습니다.'],
      ['내 조건대로 통화하기', '음성·영상 통화는 기존 채팅 안에서만 시작되므로 누구도 갑자기 전화할 수 없습니다. 불편한 대화는 채팅에서 차단하거나 신고하세요. 같은 계정이 iOS, Android, 웹에서 작동합니다.'],
    ],
    [
      'sigochat.com의 공식 링크만 사용하세요.',
      '초기 대화에서 정확한 주소와 직장을 밝히지 마세요.',
      '긴 약속 전에 짧은 영상 통화를 먼저 해 보세요.',
      '경계를 무시하면 일찍 차단하거나 신고하세요.',
    ],
  ),
  post(
    'ko', 'chat-guide', 'online-chat-daewha-ihae',
    '온라인 채팅 가이드: 대화를 이어가는 방법',
    '성인을 위한 쉬운 온라인 채팅 안내: 구체적인 관찰로 시작하고, 질문과 이야기의 균형을 맞추고, 속도를 읽고 정중하게 마무리하는 법.',
    '온라인 채팅 가이드: 대화를 이어가는 방법.',
    '좋은 대화는 공연이 아닙니다. 두 사람이 작고 솔직한 관심을 주고받는 일입니다. 이 습관은 Sigo든 다른 메신저든 통하며, 시작과 끝을 모두 수월하게 만듭니다.',
    [
      ['대본이 아니라 관찰로 시작하세요', '프로필에서 한 가지 세부를 고르세요. 장소, 취미, 사진처럼 구체적인 것에 진심 어린 말을 건네면 상대가 답하기 쉽고, 목록이 아닌 한 사람을 봤다는 느낌을 줍니다.'],
      ['묻기와 나누기를 비슷하게', '한쪽만 묻고 다른 쪽이 단답하면 대화는 멈춥니다. 질문마다 자신의 이야기를 조금씩 덧붙이면 상대가 이어 갈 여지가 생깁니다.'],
      ['속도를 읽고 부드럽게 마무리하세요', '늦은 답장, 한 단어 응답, 되묻는 질문이 없는 것은 속도를 늦추라는 신호입니다. 관심이 식으면 안부를 전하고 멈추세요. 마무리를 협상할 필요는 없습니다. 흐름이 좋으면 둘 다 준비됐을 때 통화나 새 주제를 제안하세요.'],
    ],
    [
      '프로필의 구체적인 세부로 시작하세요.',
      '질문에는 짧은 개인 이야기를 곁들이세요.',
      '차가운 답장 뒤에 연달아 재촉하지 마세요.',
      '사라지는 대신 다정한 한 문장으로 끝내세요.',
    ],
  ),

  // ---------------------------------------------------------------- Chinese
  post(
    'zh', 'brand-guide', 'sigo-chat-shi-shenme',
    'Sigo Chat 是什么？18+ 私密聊天应用介绍',
    '清晰了解 Sigo Chat：应用用途、附近发现如何工作、哪些功能免费、视频通话为何可选，以及如何确认官方下载。',
    'Sigo Chat 是什么？18+ 私密聊天应用介绍。',
    'Sigo Chat 是很多人对 Sigo 应用的称呼。它是一款面向成年人的社交发现应用，核心是一对一的私密对话。本文说明它能做什么、有意省略了什么，以及如何把官方应用与相似名称区分开。',
    [
      ['Sigo 的用途', 'Sigo 面向 18 岁以上的成年人，让你在私密氛围中认识附近的人：动态可选，也没有粉丝竞争。你按大致距离浏览资料，打开感兴趣的人并开始私密聊天。'],
      ['塑造体验的功能', '语言不同时可以使用内置翻译；语音和视频通话只能从已有聊天中发起。同一账号可在 iOS、Android 和网页端使用，位置只显示大致距离，而不是精确地址。'],
      ['如何确认官方应用', '只从 sigochat.com 上的链接下载。iOS 上应用名为 LitxTech 的“Sigo Video Call”，Android 包名为 com.sigo.litxtech。SUGO 等相似名称属于其他开发者。'],
    ],
    [
      '只从 sigochat.com 下载。',
      '在商店核对发布者是否为 LitxTech。',
      'Sigo 的动态是可选的，也没有粉丝排行榜。',
      'Android 官方包名是 com.sigo.litxtech。',
    ],
  ),
  post(
    'zh', 'sigo-chat-guide', 'sigo-chat-shiyong-zhinan',
    'Sigo Chat 指南：私密聊天、通话与安全',
    'Sigo Chat 实用指南：打造容易获得回复的资料，使用私密消息与翻译，在双方愿意时发起通话并保持主动控制。',
    'Sigo Chat 指南：私密聊天、通话与安全。',
    'Sigo Chat 有意让体验保持简单：一个资料、一段私密对话，只在合适时才进行通话。这份指南带你了解日常用法，让最初几天既轻松又安全。',
    [
      ['打造容易获得回复的资料', '放一张清晰照片、简短简介和几项兴趣，让对方有真实的话题可以回应。不必公开单位、住址或日程——附近发现本来就使用大致距离。'],
      ['私密消息、照片与翻译', '每段对话只留在两个人之间。可以发送文字、照片、视频或语音，语言不同时打开翻译。动态是可选的，没有粉丝数，也不必打理群组舞台。'],
      ['按你的条件通话', '语音和视频通话只能从已有聊天中开始，所以没人能突然打给你。如果对话让你不适，直接在聊天中屏蔽或举报。同一账号可在 iOS、Android 和网页端使用。'],
    ],
    [
      '只使用 sigochat.com 上的官方链接。',
      '初期聊天不要透露精确住址和工作单位。',
      '安排较长交流前先试一次简短视频通话。',
      '对方无视边界时尽早屏蔽或举报。',
    ],
  ),
  post(
    'zh', 'chat-guide', 'zaixian-liaotian-zhinan',
    '在线聊天指南：如何让对话继续下去',
    '面向成年人的简洁在线聊天指南：从具体观察开始，平衡提问与分享，读懂对方节奏，并在兴趣减退时礼貌结束。',
    '在线聊天指南：如何让对话继续下去。',
    '好的对话不是表演，而是两个人交换细小而真诚的关注。这些习惯在 Sigo 或其他聊天应用中都适用，让开始和结束都更轻松。',
    [
      ['从观察开始，而不是话术', '从资料里挑一个细节——地点、爱好或照片——就它说一句真诚的话。具体的开场更容易回答，也能让对方感到你看的是一个人，而不是一条列表。'],
      ['提问与分享保持平衡', '一方只提问、另一方只回几个字时，对话就会停住。每个问题都配上一点自己的经历，给对方留下接话的空间。'],
      ['读懂节奏，礼貌收尾', '回复变慢、只回一两个字或不再反问，都是该放慢的信号。兴趣变淡时祝对方顺利并停下，不必勉强谈一个结局。聊得顺畅时，等双方都准备好再提议通话或新话题。'],
    ],
    [
      '用资料中的具体细节开场。',
      '提问时搭配简短的个人分享。',
      '对方回复冷淡后不要连续追问。',
      '用一句友善的话结束，而不是直接消失。',
    ],
  ),

  // ---------------------------------------------------------------- Malay
  post(
    'ms', 'brand-guide', 'apa-itu-sigo-chat',
    'Apa itu Sigo Chat? Aplikasi sembang peribadi 18+',
    'Panduan jelas tentang Sigo Chat: fungsi aplikasi, cara penemuan berdekatan berfungsi, apa yang percuma, panggilan pilihan dan cara memastikan muat turun rasmi.',
    'Apa itu Sigo Chat? Aplikasi sembang peribadi 18+.',
    'Sigo Chat ialah nama yang ramai gunakan untuk Sigo, aplikasi penemuan sosial dewasa yang bertumpu pada perbualan peribadi satu lawan satu. Ini ringkasan fungsinya, perkara yang sengaja tidak disertakan dan cara membezakan aplikasi rasmi daripada nama yang serupa.',
    [
      ['Untuk apa Sigo dibina', 'Sigo untuk dewasa 18 tahun ke atas yang mahu berjumpa orang berdekatan dengan feed yang opsional dan tanpa persaingan pengikut. Anda melihat profil mengikut jarak anggaran, membuka yang menarik dan memulakan sembang peribadi.'],
      ['Ciri yang memberi kawalan', 'Terjemahan terbina dalam membantu jika bahasa berbeza, dan panggilan suara atau video hanya bermula dari sembang sedia ada. Akaun sama berfungsi di iOS, Android dan web, manakala lokasi kekal anggaran.'],
      ['Cara mengenal pasti aplikasi rasmi', 'Muat turun hanya melalui pautan di sigochat.com. Di iOS namanya “Sigo Video Call” oleh LitxTech; di Android pakejnya com.sigo.litxtech. Nama serupa seperti SUGO milik pembangun lain.'],
    ],
    [
      'Muat turun hanya melalui sigochat.com.',
      'Semak LitxTech sebagai penerbit di stor aplikasi.',
      'Sigo tiada feed awam atau kedudukan pengikut.',
      'Di Android pakej rasminya com.sigo.litxtech.',
    ],
  ),
  post(
    'ms', 'sigo-chat-guide', 'panduan-sigo-chat-sembang-peribadi',
    'Panduan Sigo Chat: sembang peribadi, panggilan dan keselamatan',
    'Panduan praktikal Sigo Chat: bina profil yang mudah dibalas, gunakan mesej peribadi dan terjemahan, mulakan panggilan pilihan dan kekalkan kawalan.',
    'Panduan Sigo Chat: sembang peribadi, panggilan dan keselamatan.',
    'Sigo Chat sengaja mengekalkan pengalaman yang ringkas: satu profil, satu sembang peribadi dan panggilan hanya apabila munasabah. Panduan ini merangkumi penggunaan harian supaya hari pertama anda mudah dan selamat.',
    [
      ['Bina profil yang mengundang balasan', 'Tambah foto yang jelas, bio pendek dan beberapa minat supaya orang lain mempunyai perkara nyata untuk ditanggapi. Anda tidak perlu berkongsi tempat kerja, alamat atau jadual harian — penemuan berdekatan sudah menggunakan jarak anggaran.'],
      ['Mesej peribadi, foto dan terjemahan', 'Setiap perbualan kekal antara dua orang di dalamnya. Hantar teks, foto, video atau nota suara dan hidupkan terjemahan apabila bahasa berbeza. Tiada feed awam, jumlah pengikut atau pentas kumpulan.'],
      ['Panggilan mengikut syarat anda', 'Panggilan suara dan video hanya bermula dari sembang sedia ada, jadi tiada siapa boleh menelefon secara tiba-tiba. Jika perbualan terasa tidak selesa, sekat atau laporkan dari sembang. Akaun sama berfungsi di iOS, Android dan web.'],
    ],
    [
      'Gunakan hanya pautan rasmi di sigochat.com.',
      'Jangan kongsi alamat tepat dan tempat kerja di awal.',
      'Cuba panggilan video singkat sebelum rancangan panjang.',
      'Sekat atau laporkan lebih awal jika batas anda diabaikan.',
    ],
  ),
  post(
    'ms', 'chat-guide', 'panduan-sembang-online-perbualan',
    'Panduan sembang online: cara mengekalkan perbualan',
    'Panduan sembang online mudah untuk dewasa: mulakan dengan pemerhatian khusus, seimbangkan bertanya dan berkongsi, baca rentak dan akhiri dengan sopan.',
    'Panduan sembang online: cara mengekalkan perbualan.',
    'Perbualan yang baik bukan persembahan. Ia dua orang bertukar perhatian kecil yang jujur. Kebiasaan ini berkesan di Sigo atau mana-mana aplikasi mesej lain dan memudahkan permulaan serta pengakhiran.',
    [
      ['Mulakan dengan pemerhatian, bukan skrip', 'Pilih satu butiran dari profil — tempat, hobi, foto — dan katakan sesuatu yang jujur mengenainya. Pembuka khusus mudah dibalas dan menunjukkan anda melihat seseorang, bukan sekadar kad.'],
      ['Tanya dan kongsi sama banyak', 'Perbualan tersekat apabila satu pihak hanya menyoal dan pihak lain menjawab pendek. Sertakan sedikit cerita sendiri pada setiap soalan supaya orang lain ada ruang untuk menyambung.'],
      ['Baca rentak dan akhiri dengan baik', 'Balasan lambat, jawapan satu perkataan atau tiada soalan balas ialah isyarat untuk perlahan. Jika minat pudar, ucapkan baik-baik dan berhenti; tidak perlu berunding tentang penutup. Jika mengalir, cadangkan panggilan atau topik baharu apabila kedua-duanya bersedia.'],
    ],
    [
      'Buka dengan butiran khusus daripada profil.',
      'Seimbangkan soalan dengan jawapan peribadi pendek.',
      'Jangan hantar mesej susulan berulang selepas balasan dingin.',
      'Akhiri dengan ayat mesra daripada terus hilang.',
    ],
  ),

  // ---------------------------------------------------------------- Persian
  post(
    'fa', 'brand-guide', 'sigo-chat-chist',
    'Sigo Chat چیست؟ معرفی اپلیکیشن چت خصوصی ۱۸+',
    'راهنمای روشن Sigo Chat: کاربرد اپلیکیشن، شیوه کشف افراد نزدیک، امکانات رایگان، اختیاری بودن تماس ویدیویی و راه اطمینان از دانلود رسمی.',
    'Sigo Chat چیست؟ معرفی اپلیکیشن چت خصوصی ۱۸+.',
    'Sigo Chat نامی است که بسیاری برای اپلیکیشن Sigo به کار می‌برند؛ اپلیکیشنی برای کشف اجتماعی بزرگسالان که بر گفتگوی خصوصی دو نفره تمرکز دارد. این راهنما می‌گوید چه می‌کند، چه چیزهایی را عمداً ندارد و چطور نسخه رسمی را از نام‌های مشابه تشخیص دهید.',
    [
      ['Sigo برای چه ساخته شده', 'Sigo برای بزرگسالان بالای ۱۸ سال است که می‌خواهند فید عمومی اختیاری و بدون رقابت فالوور با افراد نزدیک آشنا شوند. نمایه‌ها را بر اساس فاصله تقریبی می‌بینید، مورد دلخواه را باز می‌کنید و چت خصوصی را شروع می‌کنید.'],
      ['امکاناتی که کنترل را حفظ می‌کنند', 'ترجمه داخلی وقتی زبان‌ها متفاوت باشد کمک می‌کند، و تماس صوتی یا ویدیویی فقط از داخل چت موجود آغاز می‌شود. یک حساب روی iOS، اندروید و وب کار می‌کند و موقعیت همچنان تقریبی می‌ماند.'],
      ['چگونه اپلیکیشن رسمی را بشناسیم', 'فقط از پیوندهای sigochat.com دانلود کنید. در iOS نام اپلیکیشن «Sigo Video Call» از LitxTech و در اندروید بسته com.sigo.litxtech است. نام‌های مشابه مثل SUGO متعلق به توسعه‌دهندگان دیگری هستند.'],
    ],
    [
      'فقط از sigochat.com دانلود کنید.',
      'نام ناشر LitxTech را در فروشگاه بررسی کنید.',
      'Sigo فید عمومی یا رتبه‌بندی فالوور ندارد.',
      'در اندروید بسته رسمی com.sigo.litxtech است.',
    ],
  ),
  post(
    'fa', 'sigo-chat-guide', 'rahnamaye-sigo-chat',
    'راهنمای Sigo Chat: چت خصوصی، تماس و امنیت',
    'راهنمای کاربردی Sigo Chat: ساخت نمایه‌ای که پاسخ بگیرد، استفاده از پیام خصوصی و ترجمه، شروع تماس اختیاری و حفظ کنترل گفتگو.',
    'راهنمای Sigo Chat: چت خصوصی، تماس و امنیت.',
    'Sigo Chat تجربه را عمداً ساده نگه می‌دارد: یک نمایه، یک گفتگوی خصوصی و تماس فقط وقتی منطقی باشد. این راهنما کارهای روزمره را مرور می‌کند تا روزهای اول ساده و امن بماند.',
    [
      ['نمایه‌ای بسازید که دعوت به پاسخ کند', 'عکس واضح، بیوگرافی کوتاه و چند علاقه اضافه کنید تا طرف مقابل موضوع واقعی برای پاسخ داشته باشد. لازم نیست محل کار، نشانی یا برنامه روزانه را بگویید؛ کشف نزدیک از فاصله تقریبی استفاده می‌کند.'],
      ['پیام خصوصی، عکس و ترجمه', 'هر گفتگو فقط بین همان دو نفر می‌ماند. متن، عکس، ویدیو یا پیام صوتی بفرستید و اگر زبان‌ها متفاوت است ترجمه را روشن کنید. فید عمومی، تعداد فالوور یا صحنه گروهی وجود ندارد.'],
      ['تماس با شرایط خودتان', 'تماس صوتی و ویدیویی فقط از داخل چت موجود شروع می‌شود، پس کسی نمی‌تواند ناگهانی تماس بگیرد. اگر گفتگو ناخوشایند بود، از همان چت مسدود یا گزارش کنید. همان حساب روی iOS، اندروید و وب کار می‌کند.'],
    ],
    [
      'فقط از پیوندهای رسمی sigochat.com استفاده کنید.',
      'در گفتگوهای اولیه نشانی دقیق و محل کار را نگویید.',
      'پیش از برنامه طولانی، یک تماس ویدیویی کوتاه امتحان کنید.',
      'اگر کسی مرزها را نادیده گرفت زودتر مسدود یا گزارش کنید.',
    ],
  ),
  post(
    'fa', 'chat-guide', 'rahnamaye-chat-online',
    'راهنمای چت آنلاین: چگونه گفتگو را ادامه دهیم',
    'راهنمای ساده چت آنلاین برای بزرگسالان: شروع با یک مشاهده دقیق، تعادل پرسیدن و گفتن، خواندن ریتم و پایان مؤدبانه وقتی علاقه کم می‌شود.',
    'راهنمای چت آنلاین: چگونه گفتگو را ادامه دهیم.',
    'گفتگوی خوب نمایش نیست؛ تبادل توجه‌های کوچک و صادقانه میان دو نفر است. این عادت‌ها در Sigo یا هر پیام‌رسان دیگری جواب می‌دهد و شروع و پایان را آسان‌تر می‌کند.',
    [
      ['با مشاهده شروع کنید، نه متن آماده', 'از نمایه یک جزئیات انتخاب کنید — مکان، سرگرمی یا عکس — و چیزی صادقانه درباره‌اش بگویید. شروع‌های دقیق آسان پاسخ داده می‌شوند و نشان می‌دهند آدمی را دیده‌اید نه یک کارت.'],
      ['به یک اندازه بپرسید و بگویید', 'وقتی یک طرف فقط سؤال می‌پرسد و دیگری کوتاه جواب می‌دهد گفتگو می‌خوابد. کنار هر سؤال تکه‌ای کوچک از داستان خودتان را اضافه کنید تا طرف مقابل جای ادامه داشته باشد.'],
      ['ریتم را بخوانید و محترمانه تمام کنید', 'پاسخ دیرهنگام، جواب یک‌کلمه‌ای یا نبود سؤال متقابل نشانه کم کردن سرعت است. اگر علاقه کم شد، خوش‌آمد بگویید و بس کنید؛ لازم نیست برای پایان چانه بزنید. اگر خوب پیش رفت، وقتی هر دو آماده بودید تماس یا موضوع تازه پیشنهاد دهید.'],
    ],
    [
      'با یک جزئیات دقیق از نمایه شروع کنید.',
      'سؤال‌ها را با پاسخ‌های کوتاه شخصی متعادل کنید.',
      'پس از پاسخ سرد، پیام پی‌درپی نفرستید.',
      'به جای ناپدید شدن، با جمله‌ای مهربان تمام کنید.',
    ],
  ),
];
