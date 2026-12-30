// Localized intent landing pages for the ten newer languages (fr, de, ru, id,
// th, ja, ko, zh, ms, fa). Each page is written in its own language; the
// renderer never machine-translates these.

export const WORLD_LANDINGS = [
  // ------------------------------------------------------------------ French
  {
    key: 'fr-onlineChat',
    language: 'fr',
    topic: 'onlineChat',
    meta: {
      title: 'Chat en ligne Sigo — des conversations privées, avec un fil optionnel',
      description:
        'Discutez en ligne avec des adultes près de chez vous sur Sigo : messages privés, traduction intégrée et appels vidéo uniquement avec accord. Gratuit, 18+.',
    },
    h1: 'Un chat en ligne qui reste entre vous deux.',
    intro:
      'Sigo est une façon simple de discuter avec des adultes près de chez vous. Le fil est optionnel sur lequel se donner en spectacle, pas de course aux abonnés : juste une conversation privée que vous commencez quand vous le souhaitez.',
    sections: [
      {
        h: 'Commencez par un message, pas par une vitrine',
        p: 'Ouvrez un profil, regardez ce que vous avez en commun et dites simplement bonjour. La conversation est privée dès le premier message. Photos, vidéos et notes vocales restent dans le chat au lieu d’apparaître sur un mur public.',
      },
      {
        h: 'La traduction fait avancer la discussion',
        p: 'Vous parlez avec quelqu’un d’une autre langue ? Les messages peuvent être traduits dans la conversation pendant que l’original reste visible. Vous vérifiez le sens avant de répondre, sans quitter l’application.',
      },
      {
        h: 'Sur mobile ou dans le navigateur',
        p: 'Connectez-vous sur iOS, Android ou l’application web avec le même compte. Vos conversations et vos pièces restent synchronisées, et vous reprenez un échange sur ordinateur sans perdre le fil.',
      },
    ],
    faqs: [
      {
        q: 'Le chat en ligne sur Sigo est-il gratuit ?',
        a: 'Oui. Envoyer des messages et démarrer une conversation est gratuit. Les pièces sont facultatives et servent aux cadeaux virtuels et à quelques extras.',
      },
      {
        q: 'Qui peut utiliser Sigo ?',
        a: 'Sigo est réservé aux adultes de 18 ans et plus. Les profils doivent respecter les règles de la communauté, et vous pouvez bloquer ou signaler un compte à tout moment.',
      },
      {
        q: 'Puis-je appeler en vidéo depuis le chat ?',
        a: 'Oui, mais uniquement depuis la conversation et lorsque les deux personnes sont d’accord. Si vous préférez le texte, la discussion continue normalement.',
      },
    ],
  },
  {
    key: 'fr-meet',
    language: 'fr',
    topic: 'meet',
    meta: {
      title: 'Rencontrer des personnes près de chez vous avec Sigo',
      description:
        'Rencontrez des adultes 18+ près de chez vous sur Sigo : profils à distance approximative, messages privés et appels vidéo consentis. Téléchargement gratuit.',
    },
    h1: 'Rencontrez des adultes près de chez vous, sans exposer votre adresse.',
    intro:
      'Sigo vous montre des profils autour de vous avec une distance approximative, pour lancer une conversation sans publier votre position exacte. Vous choisissez qui contacter et à quel rythme.',
    sections: [
      {
        h: 'Une distance approximative, jamais votre adresse',
        p: 'L’onglet Découvrir affiche une distance approximative et non votre position précise. Votre rue ou votre adresse n’est jamais partagée avec les autres utilisateurs. Vous pouvez modifier l’autorisation de localisation dans votre téléphone et dans l’application.',
      },
      {
        h: 'De la découverte au message privé',
        p: 'Lisez le profil, trouvez un point commun et commencez par un bonjour. Les messages, photos et notes vocales restent dans votre conversation privée, et vous pouvez signaler ou bloquer un compte en quelques gestes.',
      },
      {
        h: 'Un appel vidéo seulement quand vous êtes prêt',
        p: 'L’appel vidéo ou vocal démarre depuis le chat, jamais depuis un profil public. Refuser un appel ne met pas fin à la conversation : vous pouvez continuer par écrit, avec la traduction si besoin.',
      },
    ],
    faqs: [
      {
        q: 'Comment rencontrer des gens près de moi sur Sigo ?',
        a: 'Activez la localisation si vous le souhaitez, parcourez les profils proches dans Découvrir et envoyez un message privé à la personne qui vous intéresse. L’application est réservée aux 18 ans et plus.',
      },
      {
        q: 'Ma position exacte est-elle visible ?',
        a: 'Non. Sigo affiche uniquement une distance approximative. Vous pouvez mentionner un quartier dans votre bio, mais votre adresse précise n’est jamais communiquée.',
      },
      {
        q: 'Que faire si un profil me met mal à l’aise ?',
        a: 'Bloquez ou signalez le compte depuis le profil ou la conversation. Le blocage coupe aussitôt le contact, et les signalements sont envoyés à notre équipe de modération.',
      },
    ],
  },
  {
    key: 'fr-privateMsg',
    language: 'fr',
    topic: 'privateMsg',
    meta: {
      title: 'Messages privés sur Sigo — photos, vocaux et traduction',
      description:
        'Envoyez des messages privés sur Sigo : photos, vidéos et notes vocales restent dans la discussion, avec traduction intégrée. App pour adultes 18+, gratuite.',
    },
    h1: 'Des messages privés qui restent dans votre conversation.',
    intro:
      'Avec Sigo, vos échanges n’ont pas besoin d’être vus par tout le monde. Les messages privés sont au centre de l’application : vous décidez avec qui parler et de quoi partager.',
    sections: [
      {
        h: 'Texte, photos, vidéos et notes vocales',
        p: 'Envoyez des messages, partagez des photos ou des vidéos et enregistrez une note vocale dans la même conversation. Tout reste dans le chat privé, sans mur public ni galerie visible par d’autres.',
      },
      {
        h: 'Traduisez sans quitter la discussion',
        p: 'Si votre correspondant parle une autre langue, activez la traduction du message dans la conversation. Le message d’origine reste visible, ce qui vous permet de vérifier le sens avant de répondre.',
      },
      {
        h: 'Gardez le contrôle de vos limites',
        p: 'Vous pouvez ignorer, bloquer ou signaler un compte à tout moment. Les règles de la communauté rappellent que Sigo est réservé aux adultes de 18 ans et plus et que le consentement est indispensable, y compris pour les appels.',
      },
    ],
    faqs: [
      {
        q: 'Mes messages privés sont-ils visibles sur un fil public ?',
        a: 'Non. Sigo a un fil optionnel : vos messages restent dans la conversation privée avec la personne concernée.',
      },
      {
        q: 'Puis-je échanger des photos et des vocaux ?',
        a: 'Oui, vous pouvez envoyer des photos, des vidéos et des notes vocales dans le chat. Ne partagez jamais d’informations sensibles avec quelqu’un que vous connaissez peu.',
      },
      {
        q: 'Comment fonctionne la traduction des messages ?',
        a: 'La traduction est proposée dans la conversation : le texte traduit s’affiche avec le message d’origine. La qualité dépend de la langue et du texte.',
      },
    ],
  },

  // ------------------------------------------------------------------- German
  {
    key: 'de-onlineChat',
    language: 'de',
    topic: 'onlineChat',
    meta: {
      title: 'Sigo Online-Chat — private Gespräche mit optionalem Feed',
      description:
        'Chatte online mit Erwachsenen in deiner Nähe: private Nachrichten, eingebaute Übersetzung und Videoanrufe nur mit gegenseitigem Einverständnis. Kostenlos, 18+.',
    },
    h1: 'Online-Chat, der zwischen euch beiden bleibt.',
    intro:
      'Sigo ist ein unkomplizierter Weg, mit Erwachsenen in deiner Nähe zu schreiben. Feed ist optional, kein Wettlauf um Follower — nur ein privates Gespräch, das du beginnst, wann du willst.',
    sections: [
      {
        h: 'Erste Nachricht statt großer Bühne',
        p: 'Öffne ein Profil, schau, was ihr gemeinsam habt, und schreib einfach Hallo. Dein Gespräch ist ab der ersten Nachricht privat. Fotos, Videos und Sprachnachrichten bleiben im Chat und landen nicht auf einer öffentlichen Pinnwand.',
      },
      {
        h: 'Übersetzung hält das Gespräch am Laufen',
        p: 'Du schreibst mit jemandem, der eine andere Sprache spricht? Nachrichten lassen sich direkt im Chat übersetzen, während das Original sichtbar bleibt. So prüfst du die Bedeutung, bevor du antwortest.',
      },
      {
        h: 'Am Handy oder im Browser',
        p: 'Melde dich auf iOS, Android oder in der Web-App mit demselben Konto an. Chats und Coins bleiben synchron, sodass du ein Gespräch am Laptop weiterführen kannst, ohne den Faden zu verlieren.',
      },
    ],
    faqs: [
      {
        q: 'Ist der Online-Chat auf Sigo kostenlos?',
        a: 'Ja. Nachrichten senden und Gespräche starten ist kostenlos. Coins sind optional und dienen virtuellen Geschenken und ausgewählten Extras.',
      },
      {
        q: 'Für wen ist Sigo gedacht?',
        a: 'Sigo ist ausschließlich für Erwachsene ab 18 Jahren. Profile müssen die Community-Regeln einhalten, und du kannst Konten jederzeit blockieren oder melden.',
      },
      {
        q: 'Kann ich aus dem Chat einen Videoanruf starten?',
        a: 'Ja, aber nur aus der laufenden Unterhaltung und wenn beide zustimmen. Wenn du lieber schreiben möchtest, geht das Gespräch normal weiter.',
      },
    ],
  },
  {
    key: 'de-meet',
    language: 'de',
    topic: 'meet',
    meta: {
      title: 'Neue Leute in der Nähe kennenlernen mit Sigo',
      description:
        'Lerne Erwachsene ab 18 in deiner Nähe kennen: Profile mit ungefährer Entfernung, private Nachrichten und Videoanrufe nur mit Zustimmung. Kostenloser Download.',
    },
    h1: 'Lerne Erwachsene in deiner Nähe kennen, ohne deine Adresse zu zeigen.',
    intro:
      'Sigo zeigt dir Profile in deiner Umgebung mit einer ungefähren Entfernung, damit du ein Gespräch beginnen kannst, ohne deinen genauen Standort zu veröffentlichen. Du entscheidest, wen du anschreibst und wie schnell.',
    sections: [
      {
        h: 'Ungefähre Entfernung statt genauer Adresse',
        p: 'Der Entdecken-Bereich zeigt eine ungefähre Entfernung, niemals deinen genauen Standort. Straße und Adresse werden anderen Nutzern nicht angezeigt. Die Standortberechtigung kannst du jederzeit in den Telefon- und App-Einstellungen ändern.',
      },
      {
        h: 'Von der Entdeckung zur privaten Nachricht',
        p: 'Lies das Profil, finde eine Gemeinsamkeit und schreib ein einfaches Hallo. Nachrichten, Fotos und Sprachnachrichten bleiben in eurem privaten Chat, und du kannst ein Konto mit wenigen Tipps blockieren oder melden.',
      },
      {
        h: 'Videoanruf nur, wenn du bereit bist',
        p: 'Video- oder Sprachanrufe starten immer aus dem Chat, nie aus einem öffentlichen Profil. Du kannst einen Anruf ablehnen und trotzdem weiterschreiben, bei Bedarf mit Übersetzung.',
      },
    ],
    faqs: [
      {
        q: 'Wie lerne ich in meiner Nähe Leute auf Sigo kennen?',
        a: 'Erlaube die Standortnutzung, wenn du möchtest, schau dir Profile in der Nähe im Entdecken-Bereich an und sende eine private Nachricht. Die App ist nur für Erwachsene ab 18 Jahren.',
      },
      {
        q: 'Ist mein genauer Standort sichtbar?',
        a: 'Nein. Sigo zeigt nur eine ungefähre Entfernung. Du kannst in deiner Bio ein Viertel nennen, aber deine genaue Adresse wird nie geteilt.',
      },
      {
        q: 'Was mache ich, wenn sich ein Profil unangenehm anfühlt?',
        a: 'Blockiere oder melde das Konto direkt im Profil oder Chat. Eine Blockierung beendet den Kontakt sofort, Meldungen gehen an unser Moderationsteam.',
      },
    ],
  },
  {
    key: 'de-privateMsg',
    language: 'de',
    topic: 'privateMsg',
    meta: {
      title: 'Private Nachrichten in Sigo — Fotos, Sprachnachrichten, Übersetzung',
      description:
        'Sende private Nachrichten in Sigo: Fotos, Videos und Sprachnachrichten bleiben im Chat, mit Übersetzung direkt in der Unterhaltung. Für Erwachsene ab 18, kostenlos.',
    },
    h1: 'Private Nachrichten, die in eurem Chat bleiben.',
    intro:
      'Bei Sigo müssen deine Gespräche nicht für alle sichtbar sein. Private Nachrichten stehen im Mittelpunkt: Du bestimmst, mit wem du schreibst und was du teilst.',
    sections: [
      {
        h: 'Text, Fotos, Videos und Sprachnachrichten',
        p: 'Schreibe Nachrichten, teile Fotos oder Videos und nimm eine Sprachnachricht im selben Gespräch auf. Alles bleibt im privaten Chat, ohne öffentliche Pinnwand und ohne Galerie für andere.',
      },
      {
        h: 'Übersetzen, ohne den Chat zu verlassen',
        p: 'Spricht dein Gegenüber eine andere Sprache, lass die Nachricht direkt im Gespräch übersetzen. Das Original bleibt sichtbar, damit du die Bedeutung prüfen kannst, bevor du antwortest.',
      },
      {
        h: 'Deine Grenzen bleiben bei dir',
        p: 'Du kannst Konten jederzeit ignorieren, blockieren oder melden. Die Community-Regeln machen klar: Sigo ist für Erwachsene ab 18, und Zustimmung ist Pflicht — auch bei Anrufen.',
      },
    ],
    faqs: [
      {
        q: 'Sind meine privaten Nachrichten auf einem öffentlichen Feed sichtbar?',
        a: 'Nein. Sigo hat einen optionalen Feed: Deine Nachrichten bleiben im privaten Gespräch mit der jeweiligen Person.',
      },
      {
        q: 'Kann ich Fotos und Sprachnachrichten senden?',
        a: 'Ja, im Chat kannst du Fotos, Videos und Sprachnachrichten senden. Teile keine sensiblen Daten mit Menschen, die du kaum kennst.',
      },
      {
        q: 'Wie funktioniert die Nachrichtenübersetzung?',
        a: 'Die Übersetzung wird im Gespräch angeboten und erscheint zusammen mit dem Originaltext. Die Qualität hängt von Sprache und Text ab.',
      },
    ],
  },

  // ------------------------------------------------------------------ Russian
  {
    key: 'ru-onlineChat',
    language: 'ru',
    topic: 'onlineChat',
    meta: {
      title: 'Онлайн-чат Sigo — личные беседы публичная лента — по желанию',
      description:
        'Общайтесь онлайн со взрослыми рядом: личные сообщения, встроенный перевод и видеозвонки только по взаимному согласию. Бесплатная загрузка, 18+.',
    },
    h1: 'Онлайн-чат, который остаётся между вами двумя.',
    intro:
      'Sigo — простой способ переписываться со взрослыми людьми поблизости. Здесь публичная лента необязательна, и нет гонки за подписчиками — только личная беседа, которую вы начинаете, когда сами готовы.',
    sections: [
      {
        h: 'Начните с сообщения, а не с выступления',
        p: 'Откройте анкету, найдите общее и просто поздоровайтесь. Переписка остаётся личной с первого сообщения. Фото, видео и голосовые записи хранятся в чате, а не выкладываются на всеобщее обозрение.',
      },
      {
        h: 'Перевод помогает не терять нить',
        p: 'Собеседник говорит на другом языке? Сообщения можно перевести прямо в беседе, а оригинал останется видимым. Вы успеете проверить смысл, прежде чем ответить, и не переключаетесь между приложениями.',
      },
      {
        h: 'На телефоне или в браузере',
        p: 'Войдите в аккаунт на iOS, Android или в веб-приложении. Беседы и монеты синхронизируются, поэтому разговор можно продолжить на компьютере с того же места.',
      },
    ],
    faqs: [
      {
        q: 'Онлайн-чат в Sigo бесплатный?',
        a: 'Да. Отправка сообщений и начало переписки бесплатны. Монеты нужны только для виртуальных подарков и отдельных дополнительных функций.',
      },
      {
        q: 'Кому доступен Sigo?',
        a: 'Sigo предназначен только для взрослых от 18 лет. Анкеты должны соблюдать правила сообщества, а заблокировать или пожаловаться на аккаунт можно в любой момент.',
      },
      {
        q: 'Можно ли позвонить по видео из чата?',
        a: 'Да, но только из беседы и когда оба человека согласны. Если вам удобнее переписываться, разговор просто продолжится.',
      },
    ],
  },
  {
    key: 'ru-meet',
    language: 'ru',
    topic: 'meet',
    meta: {
      title: 'Новые знакомства рядом с вами в Sigo',
      description:
        'Знакомьтесь со взрослыми 18+ поблизости: анкеты с примерным расстоянием, личные сообщения и видеозвонки только с согласия. Бесплатное приложение.',
    },
    h1: 'Знакомьтесь со взрослыми рядом, не показывая свой адрес.',
    intro:
      'Sigo показывает анкеты поблизости с примерным расстоянием, чтобы вы могли начать разговор, не публикуя точное местоположение. Вы сами выбираете, кому написать и в каком темпе общаться.',
    sections: [
      {
        h: 'Примерное расстояние, а не точный адрес',
        p: 'Раздел «Поиск» показывает примерное расстояние, но не вашу точную геопозицию. Ваша улица и адрес никогда не видны другим пользователям. Разрешение на геолокацию можно изменить в настройках телефона и приложения.',
      },
      {
        h: 'От анкеты — к личному сообщению',
        p: 'Прочитайте анкету, найдите общую тему и начните с простого приветствия. Сообщения, фото и голосовые остаются в личной беседе, а аккаунт можно заблокировать или отметить жалобой в пару касаний.',
      },
      {
        h: 'Видеозвонок — только когда вы готовы',
        p: 'Видео- или голосовой звонок начинается из чата, а не с публичной анкеты. Отклонённый звонок не прекращает переписку: можно продолжить писать и при необходимости переводить сообщения.',
      },
    ],
    faqs: [
      {
        q: 'Как познакомиться с людьми рядом в Sigo?',
        a: 'Разрешите геолокацию, если хотите, просмотрите анкеты рядом в разделе «Поиск» и отправьте личное сообщение. Приложение только для взрослых от 18 лет.',
      },
      {
        q: 'Видно ли моё точное местоположение?',
        a: 'Нет. Sigo показывает только примерное расстояние. В описании можно указать район, но точный адрес никогда не раскрывается.',
      },
      {
        q: 'Что делать, если анкета вызывает дискомфорт?',
        a: 'Заблокируйте или пожалуйтесь на аккаунт из анкеты или чата. Блокировка сразу прекращает общение, а жалобы попадают к команде модерации.',
      },
    ],
  },
  {
    key: 'ru-privateMsg',
    language: 'ru',
    topic: 'privateMsg',
    meta: {
      title: 'Личные сообщения в Sigo — фото, голосовые и перевод',
      description:
        'Отправляйте личные сообщения в Sigo: фото, видео и голосовые записи остаются в чате, перевод работает прямо в беседе. Для взрослых 18+, бесплатно.',
    },
    h1: 'Личные сообщения, которые остаются в вашем чате.',
    intro:
      'В Sigo общение не нужно выставлять напоказ. Личные сообщения — основа приложения: вы решаете, с кем говорить и чем делиться.',
    sections: [
      {
        h: 'Текст, фото, видео и голосовые',
        p: 'Пишите сообщения, делитесь фото и видео, записывайте голосовые в той же беседе. Всё остаётся в личном чате — без публичной стены и общей галереи.',
      },
      {
        h: 'Перевод без выхода из чата',
        p: 'Если собеседник говорит на другом языке, переведите сообщение прямо в переписке. Оригинал остаётся видимым, чтобы вы могли проверить смысл перед ответом.',
      },
      {
        h: 'Ваши границы под контролем',
        p: 'Любой аккаунт можно игнорировать, заблокировать или отметить жалобой. Правила сообщества напоминают: Sigo — для взрослых от 18 лет, а согласие обязательно, в том числе для звонков.',
      },
    ],
    faqs: [
      {
        q: 'Видны ли мои личные сообщения в публичной ленте?',
        a: 'В Sigo публичная лента — по желанию: сообщения остаются в личной беседе с конкретным человеком.',
      },
      {
        q: 'Можно ли отправлять фото и голосовые?',
        a: 'Да, в чате можно отправлять фото, видео и голосовые записи. Не делитесь чувствительными данными с малознакомыми людьми.',
      },
      {
        q: 'Как работает перевод сообщений?',
        a: 'Перевод доступен в беседе и показывается рядом с оригиналом. Качество зависит от языка и текста.',
      },
    ],
  },

  // ---------------------------------------------------------------- Indonesian
  {
    key: 'id-onlineChat',
    language: 'id',
    topic: 'onlineChat',
    meta: {
      title: 'Obrolan online Sigo — percakapan pribadi dengan feed opsional',
      description:
        'Mengobrol online dengan dewasa di sekitarmu: pesan pribadi, terjemahan bawaan, dan panggilan video hanya dengan kesepakatan kedua pihak. Gratis, 18+.',
    },
    h1: 'Obrolan online yang tetap di antara kalian berdua.',
    intro:
      'Sigo adalah cara sederhana untuk mengobrol dengan orang dewasa di sekitarmu. Feed bersifat opsional, bukan untuk pamer, dan tidak ada perlombaan pengikut — hanya percakapan pribadi yang kamu mulai saat sudah siap.',
    sections: [
      {
        h: 'Mulai dari pesan, bukan panggung',
        p: 'Buka profil, lihat kesamaan kalian, lalu ucapkan halo. Percakapan sudah pribadi sejak pesan pertama. Foto, video, dan pesan suara tetap di dalam obrolan dan tidak muncul di dinding publik.',
      },
      {
        h: 'Terjemahan menjaga obrolan tetap lancar',
        p: 'Sedang mengobrol dengan orang yang bahasanya berbeda? Pesan bisa diterjemahkan langsung di dalam percakapan sementara teks asli tetap terlihat. Kamu bisa memeriksa artinya sebelum membalas tanpa berpindah aplikasi.',
      },
      {
        h: 'Di ponsel atau browser',
        p: 'Masuk di iOS, Android, atau aplikasi web dengan akun yang sama. Percakapan dan koin tetap tersinkron, jadi kamu bisa melanjutkan obrolan di laptop tanpa kehilangan alurnya.',
      },
    ],
    faqs: [
      {
        q: 'Apakah obrolan online di Sigo gratis?',
        a: 'Ya. Mengirim pesan dan memulai percakapan gratis. Koin bersifat opsional dan hanya untuk hadiah virtual serta beberapa fitur tambahan.',
      },
      {
        q: 'Siapa yang boleh menggunakan Sigo?',
        a: 'Sigo hanya untuk orang dewasa berusia 18 tahun ke atas. Profil harus mematuhi aturan komunitas, dan kamu bisa memblokir atau melaporkan akun kapan saja.',
      },
      {
        q: 'Bisakah memulai panggilan video dari obrolan?',
        a: 'Bisa, tetapi hanya dari dalam percakapan dan setelah kedua orang setuju. Jika kamu lebih nyaman menulis, obrolan tetap berlanjut seperti biasa.',
      },
    ],
  },
  {
    key: 'id-meet',
    language: 'id',
    topic: 'meet',
    meta: {
      title: 'Kenalan baru di sekitar Anda dengan Sigo',
      description:
        'Kenalan dengan orang dewasa 18+ di sekitarmu: profil dengan jarak perkiraan, pesan pribadi, dan panggilan video hanya dengan persetujuan. Unduh gratis.',
    },
    h1: 'Kenalan dengan orang dewasa di sekitarmu tanpa membagikan alamat.',
    intro:
      'Sigo menampilkan profil di sekitarmu dengan jarak perkiraan, supaya kamu bisa memulai percakapan tanpa memublikasikan lokasi tepat. Kamu yang memilih siapa yang dihubungi dan seberapa cepat.',
    sections: [
      {
        h: 'Jarak perkiraan, bukan alamat lengkap',
        p: 'Tab Jelajahi menampilkan jarak perkiraan, bukan lokasi tepatmu. Nama jalan dan alamatmu tidak pernah ditampilkan ke pengguna lain. Izin lokasi bisa kamu ubah kapan saja di pengaturan ponsel dan aplikasi.',
      },
      {
        h: 'Dari profil ke pesan pribadi',
        p: 'Baca profilnya, temukan kesamaan, lalu mulai dengan sapaan sederhana. Pesan, foto, dan pesan suara tetap di dalam obrolan pribadi, dan kamu bisa memblokir atau melaporkan akun dalam beberapa ketukan.',
      },
      {
        h: 'Panggilan video hanya saat siap',
        p: 'Panggilan video atau suara selalu dimulai dari dalam obrolan, bukan dari profil publik. Menolak panggilan tidak mengakhiri percakapan: kamu bisa terus menulis, dengan terjemahan bila perlu.',
      },
    ],
    faqs: [
      {
        q: 'Bagaimana cara kenalan dengan orang di sekitarku di Sigo?',
        a: 'Izinkan lokasi jika kamu mau, lihat profil di sekitar pada tab Jelajahi, lalu kirim pesan pribadi. Aplikasi ini hanya untuk orang dewasa 18 tahun ke atas.',
      },
      {
        q: 'Apakah lokasi tepatku terlihat?',
        a: 'Tidak. Sigo hanya menampilkan jarak perkiraan. Kamu bisa menyebut kawasan di bio, tetapi alamat dan lokasi tepatmu tidak pernah dibagikan.',
      },
      {
        q: 'Apa yang harus dilakukan jika profil terasa tidak nyaman?',
        a: 'Blokir atau laporkan akun itu dari profil atau obrolan. Pemblokiran langsung memutus kontak, dan laporan diteruskan ke tim moderasi kami.',
      },
    ],
  },
  {
    key: 'id-privateMsg',
    language: 'id',
    topic: 'privateMsg',
    meta: {
      title: 'Pesan pribadi Sigo — foto, pesan suara, dan terjemahan',
      description:
        'Kirim pesan pribadi di Sigo: foto, video, dan pesan suara tetap di dalam obrolan, dengan terjemahan langsung di percakapan. Untuk dewasa 18+, gratis.',
    },
    h1: 'Pesan pribadi yang tetap di dalam obrolanmu.',
    intro:
      'Di Sigo, percakapanmu tidak perlu dilihat semua orang. Pesan pribadi menjadi inti aplikasi: kamu menentukan dengan siapa bicara dan apa yang dibagikan.',
    sections: [
      {
        h: 'Teks, foto, video, dan pesan suara',
        p: 'Kirim pesan, bagikan foto atau video, dan rekam pesan suara dalam percakapan yang sama. Semuanya tetap di obrolan pribadi, tanpa dinding publik dan tanpa galeri yang bisa dilihat orang lain.',
      },
      {
        h: 'Terjemahkan tanpa keluar dari obrolan',
        p: 'Jika lawan bicaramu memakai bahasa lain, terjemahkan pesan langsung di percakapan. Teks asli tetap terlihat sehingga kamu bisa memeriksa artinya sebelum membalas.',
      },
      {
        h: 'Kendalikan batasanmu',
        p: 'Kamu bisa mengabaikan, memblokir, atau melaporkan akun kapan saja. Aturan komunitas menegaskan bahwa Sigo untuk orang dewasa 18 tahun ke atas dan persetujuan wajib, termasuk untuk panggilan.',
      },
    ],
    faqs: [
      {
        q: 'Apakah pesan pribadiku terlihat di feed publik?',
        a: 'Tidak. Sigo tidak punya feed publik: pesanmu tetap di percakapan pribadi dengan orang yang bersangkutan.',
      },
      {
        q: 'Bisakah mengirim foto dan pesan suara?',
        a: 'Bisa. Di obrolan kamu dapat mengirim foto, video, dan pesan suara. Jangan bagikan data sensitif kepada orang yang belum kamu kenal.',
      },
      {
        q: 'Bagaimana cara kerja terjemahan pesan?',
        a: 'Terjemahan tersedia di dalam percakapan dan ditampilkan bersama teks asli. Kualitasnya bergantung pada bahasa dan isi pesan.',
      },
    ],
  },

  // ------------------------------------------------------------------- Thai
  {
    key: 'th-onlineChat',
    language: 'th',
    topic: 'onlineChat',
    meta: {
      title: 'Sigo แชตออนไลน์ — บทสนทนาส่วนตัว, ฟีดสาธารณะเลือกได้',
      description:
        'คุยออนไลน์กับผู้ใหญ่ใกล้คุณผ่าน Sigo ส่งข้อความส่วนตัว แปลข้อความในแชต และวิดีโอคอลเฉพาะเมื่อทั้งสองฝ่ายยินยอม ดาวน์โหลดฟรีสำหรับอายุ 18 ปีขึ้นไป',
    },
    h1: 'แชตออนไลน์ที่เก็บอยู่ระหว่างคุณสองคน',
    intro:
      'Sigo เป็นวิธีง่าย ๆ ในการคุยกับผู้ใหญ่ที่อยู่ใกล้คุณ ฟีดสาธารณะเลือกได้ให้ต้องโชว์ตัว และไม่มีการไล่ตามจำนวนผู้ติดตาม มีเพียงบทสนทนาส่วนตัวที่คุณเริ่มได้เมื่อพร้อม',
    sections: [
      {
        h: 'เริ่มจากข้อความ ไม่ใช่การแสดง',
        p: 'เปิดโปรไฟล์ ดูสิ่งที่คุณมีร่วมกัน แล้วทักทายง่าย ๆ บทสนทนาเป็นเรื่องส่วนตัวตั้งแต่ข้อความแรก รูปภาพ วิดีโอ และข้อความเสียงเก็บอยู่ในแชต ไม่ได้ขึ้นไปอยู่บนหน้าสาธารณะ',
      },
      {
        h: 'การแปลช่วยให้คุยต่อเนื่อง',
        p: 'หากคู่สนทนาพูดอีกภาษา สามารถแปลข้อความในบทสนทนาได้ทันที โดยข้อความต้นฉบับยังแสดงอยู่ คุณจึงตรวจสอบความหมายก่อนตอบได้โดยไม่ต้องสลับแอป',
      },
      {
        h: 'ใช้บนมือถือหรือเบราว์เซอร์',
        p: 'เข้าสู่ระบบบน iOS, Android หรือเว็บแอปด้วยบัญชีเดียวกัน บทสนทนาและเหรียญซิงก์กัน คุณจึงคุยต่อบนคอมพิวเตอร์ได้โดยไม่หลุดประเด็น',
      },
    ],
    faqs: [
      {
        q: 'แชตออนไลน์บน Sigo ใช้ฟรีไหม',
        a: 'ใช่ การส่งข้อความและเริ่มบทสนทนาใช้ฟรี เหรียญเป็นตัวเลือกเสริมสำหรับของขวัญเสมือนและฟีเจอร์พิเศษบางอย่าง',
      },
      {
        q: 'ใครสามารถใช้ Sigo ได้',
        a: 'Sigo สำหรับผู้ใหญ่ตั้งแต่อายุ 18 ปีขึ้นไปเท่านั้น โปรไฟล์ต้องเป็นไปตามกฎของชุมชน และคุณสามารถบล็อกหรือรายงานบัญชีได้ทุกเมื่อ',
      },
      {
        q: 'เริ่มวิดีโอคอลจากแชตได้ไหม',
        a: 'ได้ แต่ต้องเริ่มจากในบทสนทนาและเมื่อทั้งสองฝ่ายยินยอม หากสะดวกพิมพ์มากกว่า บทสนทนาก็ดำเนินต่อได้ตามปกติ',
      },
    ],
  },
  {
    key: 'th-meet',
    language: 'th',
    topic: 'meet',
    meta: {
      title: 'พบคนใหม่ใกล้คุณด้วย Sigo — แชตส่วนตัวสำหรับผู้ใหญ่ 18+',
      description:
        'ทำความรู้จักผู้ใหญ่ 18 ปีขึ้นไปใกล้คุณผ่าน Sigo ดูโปรไฟล์ด้วยระยะทางโดยประมาณ ส่งข้อความส่วนตัว และวิดีโอคอลเมื่อยินยอมทั้งสองฝ่าย ดาวน์โหลดฟรี',
    },
    h1: 'พบผู้ใหญ่ใกล้คุณโดยไม่ต้องเปิดเผยที่อยู่จริง',
    intro:
      'Sigo แสดงโปรไฟล์รอบตัวคุณพร้อมระยะทางโดยประมาณ เพื่อให้เริ่มบทสนทนาได้โดยไม่ต้องประกาศตำแหน่งที่แน่นอน คุณเลือกเองว่าจะติดต่อใครและช้าเร็วแค่ไหน',
    sections: [
      {
        h: 'ระยะทางโดยประมาณ ไม่ใช่ที่อยู่จริง',
        p: 'แท็บสำรวจแสดงระยะทางโดยประมาณ ไม่ใช่ตำแหน่งที่แน่นอนของคุณ ชื่อถนนและที่อยู่จะไม่แสดงให้ผู้ใช้อื่นเห็น คุณเปลี่ยนสิทธิ์การเข้าถึงตำแหน่งได้ทุกเมื่อในการตั้งค่าโทรศัพท์และแอป',
      },
      {
        h: 'จากโปรไฟล์สู่ข้อความส่วนตัว',
        p: 'อ่านโปรไฟล์ มองหาสิ่งที่เหมือนกัน แล้วเริ่มด้วยคำทักทายง่าย ๆ ข้อความ รูปภาพ และข้อความเสียงอยู่ในแชตส่วนตัว และคุณบล็อกหรือรายงานบัญชีได้ในไม่กี่แตะ',
      },
      {
        h: 'วิดีโอคอลเมื่อคุณพร้อมเท่านั้น',
        p: 'การโทรวิดีโอหรือเสียงเริ่มจากในแชตเสมอ ไม่ใช่จากโปรไฟล์สาธารณะ ปฏิเสธสายได้โดยที่บทสนทนายัง ادامهได้ และใช้การแปลข้อความเมื่อจำเป็น',
      },
    ],
    faqs: [
      {
        q: 'จะทำความรู้จักคนใกล้ตัวบน Sigo ได้อย่างไร',
        a: 'อนุญาตตำแหน่งหากคุณต้องการ ดูโปรไฟล์ใกล้คุณในแท็บสำรวจ แล้วส่งข้อความส่วนตัว แอปนี้สำหรับผู้ใหญ่ตั้งแต่อายุ 18 ปีขึ้นไปเท่านั้น',
      },
      {
        q: 'ตำแหน่งที่แน่นอนของฉันถูกแสดงไหม',
        a: 'ไม่ Sigo แสดงเฉพาะระยะทางโดยประมาณ คุณระบุย่านในโปรไฟล์ได้ แต่ที่อยู่และตำแหน่งที่แน่นอนจะไม่ถูกแชร์',
      },
      {
        q: 'ควรทำอย่างไรหากรู้สึกไม่สบายใจกับโปรไฟล์หนึ่ง',
        a: 'บล็อกหรือรายงานบัญชีนั้นจากโปรไฟล์หรือแชต การบล็อกจะตัดการติดต่อทันที และรายงานจะถูกส่งให้ทีมตรวจสอบของเรา',
      },
    ],
  },
  {
    key: 'th-privateMsg',
    language: 'th',
    topic: 'privateMsg',
    meta: {
      title: 'ข้อความส่วนตัวใน Sigo — รูปภาพ เสียง และการแปลภาษา',
      description:
        'ส่งข้อความส่วนตัวใน Sigo รูปภาพ วิดีโอ และข้อความเสียงเก็บอยู่ในแชต พร้อมแปลข้อความในบทสนทนา สำหรับผู้ใหญ่อายุ 18 ปีขึ้นไป ใช้งานฟรี',
    },
    h1: 'ข้อความส่วนตัวที่เก็บอยู่ในบทสนทนาของคุณ',
    intro:
      'บน Sigo บทสนทนาของคุณไม่จำเป็นต้องให้ทุกคนเห็น ข้อความส่วนตัวคือหัวใจของแอป คุณเลือกเองว่าจะคุยกับใครและจะแชร์อะไร',
    sections: [
      {
        h: 'ข้อความ รูปภาพ วิดีโอ และเสียง',
        p: 'พิมพ์ข้อความ แชร์รูปหรือวิดีโอ และอัดข้อความเสียงในบทสนทนาเดียวกัน ทุกอย่างอยู่ในแชตส่วนตัว ไม่มีหน้าสาธารณะและไม่มีแกลเลอรีที่คนอื่นมองเห็น',
      },
      {
        h: 'แปลภาษาโดยไม่ต้องออกจากแชต',
        p: 'หากคู่สนทนาใช้อีกภาษา คุณแปลข้อความได้ในบทสนทนา ข้อความต้นฉบับยังแสดงอยู่เพื่อให้ตรวจสอบความหมายก่อนตอบ',
      },
      {
        h: 'ควบคุมขอบเขตของคุณเอง',
        p: 'คุณละเว้น บล็อก หรือรายงานบัญชีได้ทุกเมื่อ กฎชุมชนระบุชัดว่า Sigo สำหรับผู้ใหญ่อายุ 18 ปีขึ้นไป และการยินยอมเป็นสิ่งจำเป็น รวมถึงการโทรด้วย',
      },
    ],
    faqs: [
      {
        q: 'ข้อความส่วนตัวของฉันแสดงบนฟีดสาธารณะไหม',
        a: 'ไม่, ใน Sigo การโพสต์เป็นตัวเลือก ข้อความของคุณอยู่ในบทสนทนาส่วนตัวกับคู่สนทนาเท่านั้น',
      },
      {
        q: 'ส่งรูปภาพและข้อความเสียงได้ไหม',
        a: 'ได้ ในแชตคุณส่งรูปภาพ วิดีโอ และข้อความเสียงได้ อย่าแชร์ข้อมูลอ่อนไหวกับคนที่คุณเพิ่งรู้จัก',
      },
      {
        q: 'การแปลข้อความทำงานอย่างไร',
        a: 'ระบบแปลมีให้ใช้ในบทสนทนาและแสดงคู่กับข้อความต้นฉบับ คุณภาพขึ้นอยู่กับภาษาและเนื้อหา',
      },
    ],
  },

  // ---------------------------------------------------------------- Japanese
  {
    key: 'ja-onlineChat',
    language: 'ja',
    topic: 'onlineChat',
    meta: {
      title: 'Sigo オンラインチャット — 公開フィードは任意のプライベートな会話',
      description:
        'Sigoは18歳以上の大人が近くの相手と非公開でやり取りできるアプリです。翻訳付きチャットと同意の上でのビデオ通話に対応し、無料でダウンロードして今すぐ始められます。',
    },
    h1: 'ふたりの間だけに残るオンラインチャット。',
    intro:
      'Sigoは、近くにいる大人と気軽にやり取りできる方法です。公開フィードで見せ合う必要も、フォロワー数を競う必要もありません。準備ができたときに始められる、プライベートな会話だけがあります。',
    sections: [
      {
        h: '見せ合うのではなく、メッセージから始める',
        p: 'プロフィールを開き、共通点を見つけて「こんにちは」と送るだけ。会話は最初のメッセージから非公開です。写真・動画・ボイスメッセージはチャットの中に残り、公開の場に表示されることはありません。',
      },
      {
        h: '翻訳が会話を途切れさせない',
        p: '相手が別の言語を使っていても、メッセージを会話の中で翻訳できます。原文も表示されるので、返信する前に意味を確認できます。アプリを切り替える必要もありません。',
      },
      {
        h: 'スマホでもブラウザでも',
        p: 'iOS・Android・ウェブアプリのどれでも同じアカウントでログインできます。会話とコインは同期されるので、パソコンに切り替えても会話の続きをすぐに再開できます。',
      },
    ],
    faqs: [
      {
        q: 'Sigoのオンラインチャットは無料ですか？',
        a: 'はい。メッセージの送信と会話の開始は無料です。コインは任意で、仮想ギフトや一部の追加機能に使います。',
      },
      {
        q: 'Sigoを利用できるのは誰ですか？',
        a: 'Sigoは18歳以上の大人専用です。プロフィールはコミュニティルールに従う必要があり、アカウントはいつでもブロックや報告ができます。',
      },
      {
        q: 'チャットからビデオ通話できますか？',
        a: 'はい。ただし会話の中から、双方が同意した場合に限ります。文字でのやり取りを続けたい場合は、そのまま会話を続けられます。',
      },
    ],
  },
  {
    key: 'ja-meet',
    language: 'ja',
    topic: 'meet',
    meta: {
      title: 'Sigoで近くの新しい人と出会う — 18歳以上の大人向け',
      description:
        '近くにいる18歳以上の大人とSigoでつながれます。おおよその距離でプロフィールを探し、非公開メッセージや同意の上でのビデオ通話が可能。無料でダウンロードして始めましょう。',
    },
    h1: '住所を明かさず、近くの大人と出会う。',
    intro:
      'Sigoは周囲のプロフィールをおおよその距離で表示するので、正確な位置を公開せずに会話を始められます。誰に連絡するか、どんなペースで進めるかはあなたが選べます。',
    sections: [
      {
        h: '正確な住所ではなく、おおよその距離',
        p: '「探す」タブに表示されるのはおおよその距離で、正確な現在地ではありません。通りや住所が他のユーザーに表示されることはありません。位置情報の許可は端末とアプリの設定でいつでも変更できます。',
      },
      {
        h: 'プロフィールから非公開メッセージへ',
        p: 'プロフィールを読み、共通点を見つけて簡単な挨拶から始めましょう。メッセージ・写真・ボイスメッセージは非公開のチャットに残り、アカウントのブロックや報告も数回のタップで行えます。',
      },
      {
        h: 'ビデオ通話は準備ができてから',
        p: 'ビデオ通話や音声通話は公開プロフィールからではなく、必ずチャットの中から始まります。通話を断っても会話は終わらず、必要なら翻訳を使って文字で続けられます。',
      },
    ],
    faqs: [
      {
        q: 'Sigoで近くの人と出会うには？',
        a: '必要に応じて位置情報を許可し、「探す」タブで近くのプロフィールを見て、非公開メッセージを送ります。アプリは18歳以上の大人専用です。',
      },
      {
        q: '正確な位置情報は表示されますか？',
        a: 'いいえ。Sigoはおおよその距離だけを表示します。自己紹介に地域名を書くことはできますが、住所や正確な位置が共有されることはありません。',
      },
      {
        q: '気になるプロフィールがいたらどうすればいいですか？',
        a: 'プロフィールやチャットからブロックまたは報告してください。ブロックすると連絡はすぐに遮断され、報告はモデレーションチームに届きます。',
      },
    ],
  },
  {
    key: 'ja-privateMsg',
    language: 'ja',
    topic: 'privateMsg',
    meta: {
      title: 'Sigoのプライベートメッセージ — 写真・ボイス・翻訳',
      description:
        'Sigoで非公開メッセージを送りましょう。写真・動画・ボイスメッセージはチャット内に残り、翻訳も会話の中で使えます。18歳以上の大人向け、無料でダウンロードできます。',
    },
    h1: '会話の中だけに残るプライベートメッセージ。',
    intro:
      'Sigoでは、やり取りをみんなに見せる必要はありません。プライベートメッセージがアプリの中心です。誰と話すか、何を共有するかはあなたが決めます。',
    sections: [
      {
        h: 'テキスト・写真・動画・ボイスメッセージ',
        p: 'メッセージを送り、写真や動画を共有し、同じ会話の中でボイスメッセージを録音できます。すべて非公開のチャット内に残り、公開の壁や他の人に見えるギャラリーはありません。',
      },
      {
        h: 'チャットを離れずに翻訳',
        p: '相手が別の言語を使っている場合は、会話の中でメッセージを翻訳できます。原文も表示されるので、返信する前に意味を確認できます。',
      },
      {
        h: '自分の境界線を守る',
        p: 'アカウントはいつでもミュート・ブロック・報告ができます。コミュニティルールでは、Sigoが18歳以上の大人専用であること、通話を含めて同意が必須であることを定めています。',
      },
    ],
    faqs: [
      {
        q: 'プライベートメッセージは公開フィードに表示されますか？',
        a: 'いいえ。投稿は任意で、メッセージは相手との非公開の会話にだけ残ります。',
      },
      {
        q: '写真やボイスメッセージを送れますか？',
        a: 'はい。チャット内で写真・動画・ボイスメッセージを送れます。よく知らない相手に機密情報を共有しないでください。',
      },
      {
        q: 'メッセージの翻訳はどう動きますか？',
        a: '翻訳は会話の中で利用でき、原文と一緒に表示されます。品質は言語や内容によって異なります。',
      },
    ],
  },

  // ------------------------------------------------------------------- Korean
  {
    key: 'ko-onlineChat',
    language: 'ko',
    topic: 'onlineChat',
    meta: {
      title: 'Sigo 온라인 채팅 — 공개 피드는 선택, 대화는 비공개',
      description:
        'Sigo는 18세 이상 성인이 주변 사람과 비공개로 대화할 수 있는 앱입니다. 번역 채팅과 양측 동의 하의 영상 통화를 지원하며 무료로 다운로드할 수 있습니다.',
    },
    h1: '두 사람 사이에만 남는 온라인 채팅.',
    intro:
      'Sigo는 주변의 성인들과 편하게 대화하는 방법입니다. 공개 피드에 보여 줄 필요도, 팔로워 수를 경쟁할 필요도 없습니다. 준비가 되었을 때 시작하는 비공개 대화만 있습니다.',
    sections: [
      {
        h: '보여 주기가 아닌 메시지로 시작',
        p: '프로필을 열고 공통점을 찾은 뒤 가볍게 인사해 보세요. 대화는 첫 메시지부터 비공개입니다. 사진, 영상, 음성 메시지는 채팅 안에 남고 공개 공간에 게시되지 않습니다.',
      },
      {
        h: '번역이 대화를 이어 줍니다',
        p: '상대가 다른 언어를 사용해도 대화 안에서 메시지를 번역할 수 있습니다. 원문도 함께 표시되므로 답장하기 전에 의미를 확인할 수 있고, 앱을 오갈 필요도 없습니다.',
      },
      {
        h: '휴대폰에서도 브라우저에서도',
        p: 'iOS, Android, 웹 앱 어디서든 같은 계정으로 로그인하세요. 대화와 코인이 동기화되어 노트북으로 옮겨도 흐름을 잃지 않고 이어서 대화할 수 있습니다.',
      },
    ],
    faqs: [
      {
        q: 'Sigo 온라인 채팅은 무료인가요?',
        a: '네. 메시지 전송과 대화 시작은 무료입니다. 코인은 선택 사항이며 가상 선물과 일부 추가 기능에 사용됩니다.',
      },
      {
        q: 'Sigo는 누가 사용할 수 있나요?',
        a: 'Sigo는 만 18세 이상 성인 전용입니다. 프로필은 커뮤니티 규칙을 지켜야 하며, 계정은 언제든 차단하거나 신고할 수 있습니다.',
      },
      {
        q: '채팅에서 영상 통화를 할 수 있나요?',
        a: '네. 다만 대화 안에서 두 사람이 모두 동의할 때만 시작됩니다. 문자로 계속 대화하고 싶다면 그대로 이어가면 됩니다.',
      },
    ],
  },
  {
    key: 'ko-meet',
    language: 'ko',
    topic: 'meet',
    meta: {
      title: 'Sigo로 주변의 새로운 사람 만나기 — 18세 이상 성인',
      description:
        'Sigo에서 주변의 18세 이상 성인과 연결되세요. 대략적인 거리로 프로필을 찾고, 비공개 메시지와 동의 후 영상 통화를 이용할 수 있습니다. 무료 다운로드.',
    },
    h1: '주소를 밝히지 않고 주변의 성인을 만나세요.',
    intro:
      'Sigo는 주변 프로필을 대략적인 거리로 보여 주므로 정확한 위치를 공개하지 않고 대화를 시작할 수 있습니다. 누구에게 연락할지, 어떤 속도로 진행할지는 당신이 정합니다.',
    sections: [
      {
        h: '정확한 주소가 아닌 대략적인 거리',
        p: '둘러보기 탭에는 정확한 현재 위치가 아닌 대략적인 거리만 표시됩니다. 거리 이름이나 주소는 다른 사용자에게 표시되지 않습니다. 위치 권한은 휴대폰과 앱 설정에서 언제든 바꿀 수 있습니다.',
      },
      {
        h: '프로필에서 비공개 메시지로',
        p: '프로필을 읽고 공통점을 찾아 간단히 인사해 보세요. 메시지, 사진, 음성 메시지는 비공개 채팅에 남으며, 몇 번의 탭으로 계정을 차단하거나 신고할 수 있습니다.',
      },
      {
        h: '준비되었을 때만 영상 통화',
        p: '영상 또는 음성 통화는 공개 프로필이 아니라 항상 채팅 안에서 시작됩니다. 통화를 거절해도 대화는 이어지며, 필요하면 번역을 켜고 문자로 계속할 수 있습니다.',
      },
    ],
    faqs: [
      {
        q: 'Sigo에서 주변 사람을 어떻게 만나나요?',
        a: '원하면 위치 권한을 허용하고 둘러보기 탭에서 주변 프로필을 본 뒤 비공개 메시지를 보내세요. 이 앱은 만 18세 이상 성인 전용입니다.',
      },
      {
        q: '정확한 위치가 표시되나요?',
        a: '아니요. Sigo는 대략적인 거리만 보여 줍니다. 자기소개에 지역 이름을 적을 수는 있지만 주소와 정확한 위치는 공유되지 않습니다.',
      },
      {
        q: '불편한 프로필이 있으면 어떻게 하나요?',
        a: '프로필이나 채팅에서 차단하거나 신고하세요. 차단하면 연락이 즉시 끊기고, 신고는 운영 팀에 전달됩니다.',
      },
    ],
  },
  {
    key: 'ko-privateMsg',
    language: 'ko',
    topic: 'privateMsg',
    meta: {
      title: 'Sigo 비공개 메시지 — 사진, 음성, 번역까지',
      description:
        'Sigo에서 비공개 메시지를 보내세요. 사진, 영상, 음성 메시지는 채팅 안에 남고 번역도 대화에서 바로 사용할 수 있습니다. 18세 이상 성인용, 무료.',
    },
    h1: '대화 안에만 남는 비공개 메시지.',
    intro:
      'Sigo에서는 대화를 모두에게 보여 줄 필요가 없습니다. 비공개 메시지가 앱의 중심이며, 누구와 이야기하고 무엇을 공유할지는 당신이 결정합니다.',
    sections: [
      {
        h: '텍스트, 사진, 영상, 음성 메시지',
        p: '메시지를 보내고 사진과 영상을 공유하며 같은 대화에서 음성 메시지를 녹음할 수 있습니다. 모든 내용은 비공개 채팅에 남고 공개 벽이나 다른 사람이 보는 갤러리는 없습니다.',
      },
      {
        h: '채팅을 떠나지 않고 번역',
        p: '상대가 다른 언어를 사용하면 대화 안에서 메시지를 번역할 수 있습니다. 원문도 함께 표시되어 답장하기 전에 의미를 확인할 수 있습니다.',
      },
      {
        h: '내 경계는 내가 지킵니다',
        p: '계정은 언제든 무시, 차단, 신고할 수 있습니다. 커뮤니티 규칙은 Sigo가 만 18세 이상 성인 전용이며 통화를 포함해 동의가 필수라고 명시합니다.',
      },
    ],
    faqs: [
      {
        q: '비공개 메시지가 공개 피드에 보이나요?',
        a: '아니요. Sigo에는 공개 피드에 올리는 것은 선택이고 메시지는 상대와의 비공개 대화에만 남습니다.',
      },
      {
        q: '사진과 음성 메시지를 보낼 수 있나요?',
        a: '네. 채팅에서 사진, 영상, 음성 메시지를 보낼 수 있습니다. 잘 모르는 사람에게는 민감한 정보를 공유하지 마세요.',
      },
      {
        q: '메시지 번역은 어떻게 동작하나요?',
        a: '번역은 대화 안에서 제공되며 원문과 함께 표시됩니다. 품질은 언어와 내용에 따라 달라질 수 있습니다.',
      },
    ],
  },

  // ----------------------------------------------------------------- Chinese
  {
    key: 'zh-onlineChat',
    language: 'zh',
    topic: 'onlineChat',
    meta: {
      title: 'Sigo 在线聊天——公开动态可选的私人对话',
      description:
        'Sigo 是面向 18 岁以上成年人的社交应用，可与附近的人私信聊天、翻译消息，并在双方同意后视频通话。免费下载，公开动态可选，也没有粉丝攀比，让聊天更自在，欢迎下载体验。',
    },
    h1: '只留在你们两个人之间的在线聊天。',
    intro:
      'Sigo 是一种与附近成年人轻松交流的方式。这里动态是可选的，不需要为它表演，也没有粉丝数量的竞争，只有你准备好时开始的私人对话。',
    sections: [
      {
        h: '从一条消息开始，而不是一场表演',
        p: '打开资料，找到共同点，然后简单打个招呼。对话从第一条消息起就是私密的。照片、视频和语音消息都留在聊天里，不会出现在公开页面上。',
      },
      {
        h: '翻译让聊天继续下去',
        p: '对方说另一种语言？消息可以直接在对话中翻译，原文仍然可见。你可以在回复前确认意思，不必切换到其他应用。',
      },
      {
        h: '手机或浏览器都能用',
        p: '在 iOS、Android 或网页应用上用同一个账号登录。对话和金币保持同步，换到电脑上也能接着聊，不会丢失上下文。',
      },
    ],
    faqs: [
      {
        q: 'Sigo 的在线聊天免费吗？',
        a: '是的。发送消息和开始对话免费。金币是可选的，只用于虚拟礼物和部分额外功能。',
      },
      {
        q: '谁可以使用 Sigo？',
        a: 'Sigo 仅限 18 岁以上成年人使用。资料必须遵守社区规则，你可以随时屏蔽或举报账号。',
      },
      {
        q: '可以从聊天里发起视频通话吗？',
        a: '可以，但只能从对话中发起，并且需要双方都同意。如果你更喜欢文字交流，对话会照常继续。',
      },
    ],
  },
  {
    key: 'zh-meet',
    language: 'zh',
    topic: 'meet',
    meta: {
      title: '用 Sigo 认识附近的新朋友——仅限 18 岁以上成年人',
      description:
        '在 Sigo 上认识附近 18 岁以上的成年人：通过大致距离浏览资料，发送私信，并在双方同意后视频通话。应用免费下载，公开动态可选，也不用公开住址，现在就可以了解。',
    },
    h1: '不公开住址，认识附近的成年人。',
    intro:
      'Sigo 用大致距离展示你周围的资料，让你不必公布精确位置就能开始对话。和谁联系、聊得多快，都由你自己决定。',
    sections: [
      {
        h: '显示大致距离，而不是精确地址',
        p: '“发现”页面只显示大致距离，不会显示你的精确位置。街道和住址不会展示给其他用户。你可以随时在手机和应用的设置里更改位置权限。',
      },
      {
        h: '从资料到私信',
        p: '阅读资料，找到共同话题，然后简单地问声好。消息、照片和语音都留在私人聊天中，几次点击就能屏蔽或举报账号。',
      },
      {
        h: '准备好再视频通话',
        p: '视频或语音通话始终从聊天中发起，而不是从公开资料发起。拒绝通话不会结束对话，你仍可以继续文字交流，需要时还能使用翻译。',
      },
    ],
    faqs: [
      {
        q: '如何在 Sigo 上认识附近的人？',
        a: '如果愿意可以允许位置权限，在“发现”页面浏览附近的资料，然后发送私信。本应用仅限 18 岁以上成年人使用。',
      },
      {
        q: '我的精确位置会显示吗？',
        a: '不会。Sigo 只显示大致距离。你可以在简介里写所在区域，但住址和精确位置不会与他人分享。',
      },
      {
        q: '如果某个资料让我不舒服怎么办？',
        a: '在资料或聊天中屏蔽或举报该账号。屏蔽会立即切断联系，举报会发送给我们的审核团队。',
      },
    ],
  },
  {
    key: 'zh-privateMsg',
    language: 'zh',
    topic: 'privateMsg',
    meta: {
      title: 'Sigo 私信——照片、语音和翻译都在聊天里',
      description:
        '在 Sigo 发送私信：照片、视频和语音消息都留在聊天中，翻译直接在对话里完成。仅限 18 岁以上成年人使用，可免费下载，动态可选，相册不强制公开，适合日常交流。',
    },
    h1: '只留在你的聊天里的私信。',
    intro:
      '在 Sigo，你的交流不必展示给所有人看。私信是应用的核心：和谁聊、分享什么，都由你决定。',
    sections: [
      {
        h: '文字、照片、视频和语音',
        p: '发送消息、分享照片或视频，还可以在同一对话里录制语音。所有内容都留在私人聊天中，没有公开墙，也没有别人能看到的相册。',
      },
      {
        h: '不离开聊天就能翻译',
        p: '如果对方使用另一种语言，可以直接在对话中翻译消息。原文仍然显示，方便你在回复前确认意思。',
      },
      {
        h: '守住自己的边界',
        p: '你可以随时忽略、屏蔽或举报账号。社区规则明确说明：Sigo 仅限 18 岁以上成年人，包括通话在内都必须得到同意。',
      },
    ],
    faqs: [
      {
        q: '我的私信会出现在公开动态里吗？',
        a: '不会。Sigo 公开动态可选，你的消息只留在与对方的私人对话中。',
      },
      {
        q: '可以发送照片和语音吗？',
        a: '可以。在聊天中你可以发送照片、视频和语音消息。不要向不熟悉的人分享敏感信息。',
      },
      {
        q: '消息翻译是怎么工作的？',
        a: '翻译在对话中提供，并与原文一起显示。质量会因语言和内容而有所不同。',
      },
    ],
  },

  // ------------------------------------------------------------------- Malay
  {
    key: 'ms-onlineChat',
    language: 'ms',
    topic: 'onlineChat',
    meta: {
      title: 'Sembang dalam talian Sigo — perbualan peribadi dengan suapan yang boleh dipilih',
      description:
        'Sembang dalam talian dengan orang dewasa berdekatan di Sigo: mesej peribadi, terjemahan terbina dalam dan panggilan video hanya dengan persetujuan bersama. Percuma, 18+.',
    },
    h1: 'Sembang dalam talian yang kekal antara kamu berdua.',
    intro:
      'Sigo ialah cara mudah untuk berbual dengan orang dewasa berdekatan. Suapan adalah pilihan untuk ditunjuk-tunjuk dan tiada perlumbaan pengikut — hanya perbualan peribadi yang kamu mulakan apabila bersedia.',
    sections: [
      {
        h: 'Mulakan dengan mesej, bukan pertunjukan',
        p: 'Buka profil, lihat persamaan kamu, kemudian ucapkan helo. Perbualan bersifat peribadi sejak mesej pertama. Foto, video dan nota suara kekal dalam sembang dan tidak muncul di dinding awam.',
      },
      {
        h: 'Terjemahan memastikan sembang berterusan',
        p: 'Bercakap dengan seseorang yang menggunakan bahasa lain? Mesej boleh diterjemahkan terus dalam perbualan sementara teks asal kekal kelihatan. Kamu boleh semak maksud sebelum membalas tanpa menukar aplikasi.',
      },
      {
        h: 'Di telefon atau pelayar',
        p: 'Log masuk di iOS, Android atau aplikasi web dengan akaun yang sama. Perbualan dan syiling kekal disegerakkan, jadi kamu boleh menyambung sembang di komputer riba tanpa kehilangan jalan cerita.',
      },
    ],
    faqs: [
      {
        q: 'Adakah sembang dalam talian di Sigo percuma?',
        a: 'Ya. Menghantar mesej dan memulakan perbualan adalah percuma. Syiling adalah pilihan dan hanya untuk hadiah maya serta beberapa ciri tambahan.',
      },
      {
        q: 'Siapa yang boleh menggunakan Sigo?',
        a: 'Sigo hanya untuk orang dewasa berumur 18 tahun ke atas. Profil mesti mematuhi peraturan komuniti, dan kamu boleh menyekat atau melaporkan akaun pada bila-bila masa.',
      },
      {
        q: 'Bolehkah memulakan panggilan video dari sembang?',
        a: 'Boleh, tetapi hanya dari dalam perbualan dan selepas kedua-dua pihak bersetuju. Jika kamu lebih selesa menulis, perbualan akan terus berjalan seperti biasa.',
      },
    ],
  },
  {
    key: 'ms-meet',
    language: 'ms',
    topic: 'meet',
    meta: {
      title: 'Kenalan baharu berdekatan dengan Sigo — untuk dewasa 18+',
      description:
        'Kenali orang dewasa 18+ berdekatan melalui Sigo: profil dengan jarak anggaran, mesej peribadi dan panggilan video hanya dengan persetujuan. Muat turun percuma.',
    },
    h1: 'Kenali orang dewasa berdekatan tanpa mendedahkan alamat kamu.',
    intro:
      'Sigo memaparkan profil di sekeliling kamu dengan jarak anggaran, supaya kamu boleh memulakan perbualan tanpa mengumumkan lokasi tepat. Kamu yang memilih siapa untuk dihubungi dan seberapa pantas.',
    sections: [
      {
        h: 'Jarak anggaran, bukan alamat penuh',
        p: 'Tab Terokai memaparkan jarak anggaran, bukan lokasi tepat kamu. Nama jalan dan alamat tidak pernah dipaparkan kepada pengguna lain. Kamu boleh menukar kebenaran lokasi pada bila-bila masa dalam tetapan telefon dan aplikasi.',
      },
      {
        h: 'Dari profil ke mesej peribadi',
        p: 'Baca profil, cari persamaan dan mulakan dengan sapaan mudah. Mesej, foto dan nota suara kekal dalam sembang peribadi, dan kamu boleh menyekat atau melaporkan akaun dalam beberapa ketikan.',
      },
      {
        h: 'Panggilan video hanya apabila bersedia',
        p: 'Panggilan video atau suara sentiasa bermula dari dalam sembang, bukan dari profil awam. Menolak panggilan tidak menamatkan perbualan: kamu boleh terus menulis, dengan terjemahan jika perlu.',
      },
    ],
    faqs: [
      {
        q: 'Bagaimana hendak berkenalan dengan orang berdekatan di Sigo?',
        a: 'Benarkan lokasi jika kamu mahu, lihat profil berdekatan dalam tab Terokai, kemudian hantar mesej peribadi. Aplikasi ini hanya untuk orang dewasa 18 tahun ke atas.',
      },
      {
        q: 'Adakah lokasi tepat saya kelihatan?',
        a: 'Tidak. Sigo hanya memaparkan jarak anggaran. Kamu boleh menyebut kawasan dalam bio, tetapi alamat dan lokasi tepat tidak pernah dikongsi.',
      },
      {
        q: 'Apa perlu dilakukan jika profil membuatkan saya tidak selesa?',
        a: 'Sekat atau laporkan akaun itu dari profil atau sembang. Sekatan terus memutuskan hubungan, dan laporan dihantar kepada pasukan moderasi kami.',
      },
    ],
  },
  {
    key: 'ms-privateMsg',
    language: 'ms',
    topic: 'privateMsg',
    meta: {
      title: 'Mesej peribadi Sigo — foto, nota suara dan terjemahan',
      description:
        'Hantar mesej peribadi di Sigo: foto, video dan nota suara kekal dalam sembang, dengan terjemahan terus dalam perbualan. Untuk dewasa 18+, percuma dimuat turun.',
    },
    h1: 'Mesej peribadi yang kekal dalam sembang kamu.',
    intro:
      'Di Sigo, perbualan kamu tidak perlu dilihat semua orang. Mesej peribadi ialah teras aplikasi: kamu menentukan dengan siapa berbual dan apa yang dikongsi.',
    sections: [
      {
        h: 'Teks, foto, video dan nota suara',
        p: 'Hantar mesej, kongsi foto atau video dan rakam nota suara dalam perbualan yang sama. Semuanya kekal dalam sembang peribadi, tanpa dinding awam dan tanpa galeri yang boleh dilihat orang lain.',
      },
      {
        h: 'Terjemah tanpa keluar dari sembang',
        p: 'Jika teman bicara menggunakan bahasa lain, terjemahkan mesej terus dalam perbualan. Teks asal kekal kelihatan supaya kamu boleh menyemak maksud sebelum membalas.',
      },
      {
        h: 'Kawal batas kamu sendiri',
        p: 'Kamu boleh mengabaikan, menyekat atau melaporkan akaun pada bila-bila masa. Peraturan komuniti menegaskan Sigo untuk orang dewasa 18 tahun ke atas dan persetujuan wajib, termasuk untuk panggilan.',
      },
    ],
    faqs: [
      {
        q: 'Adakah mesej peribadi saya kelihatan di suapan awam?',
        a: 'Tidak. di Sigo suapan adalah pilihan: mesej kamu kekal dalam perbualan peribadi dengan orang berkenaan.',
      },
      {
        q: 'Bolehkah saya menghantar foto dan nota suara?',
        a: 'Boleh. Dalam sembang kamu boleh menghantar foto, video dan nota suara. Jangan kongsi maklumat sensitif dengan orang yang belum kamu kenali.',
      },
      {
        q: 'Bagaimana terjemahan mesej berfungsi?',
        a: 'Terjemahan tersedia dalam perbualan dan dipaparkan bersama teks asal. Kualitinya bergantung pada bahasa dan kandungan mesej.',
      },
    ],
  },

  // ------------------------------------------------------------------ Persian
  {
    key: 'fa-onlineChat',
    language: 'fa',
    topic: 'onlineChat',
    meta: {
      title: 'چت آنلاین Sigo — گفتگوهای خصوصی با فید عمومی اختیاری',
      description:
        'در Sigo با بزرگسالان نزدیک خود آنلاین گفتگو کنید: پیام خصوصی، ترجمه درون‌برنامه‌ای و تماس تصویری تنها با توافق طرفین. دانلود رایگان، فقط ۱۸ سال به بالا.',
    },
    h1: 'چت آنلاینی که بین خودتان می‌ماند.',
    intro:
      'Sigo راهی ساده برای گفتگو با بزرگسالان نزدیک شماست. نه فید عمومی برای خودنمایی وجود دارد و نه رقابت برای دنبال‌کننده — فقط گفتگویی خصوصی که هر وقت آماده بودید شروع می‌کنید.',
    sections: [
      {
        h: 'با یک پیام شروع کنید، نه با نمایش',
        p: 'پروفایل را باز کنید، نقطه‌های مشترک را ببینید و ساده سلام کنید. گفتگو از همان اولین پیام خصوصی است. عکس، ویدیو و پیام صوتی داخل چت می‌ماند و روی دیوار عمومی منتشر نمی‌شود.',
      },
      {
        h: 'ترجمه گفتگو را روان نگه می‌دارد',
        p: 'با کسی حرف می‌زنید که زبان دیگری دارد؟ پیام‌ها را می‌توانید داخل گفتگو ترجمه کنید و متن اصلی هم دیده می‌شود. پیش از پاسخ، معنا را بررسی می‌کنید و لازم نیست بین برنامه‌ها جابه‌جا شوید.',
      },
      {
        h: 'روی گوشی یا در مرورگر',
        p: 'با همان حساب در iOS، اندروید یا نسخه وب وارد شوید. گفتگوها و سکه‌ها همگام می‌مانند تا بتوانید گفتگو را روی رایانه بدون از دست دادن رشته ادامه دهید.',
      },
    ],
    faqs: [
      {
        q: 'آیا چت آنلاین در Sigo رایگان است؟',
        a: 'بله. ارسال پیام و شروع گفتگو رایگان است. سکه‌ها اختیاری هستند و فقط برای هدایای مجازی و برخی امکانات اضافه استفاده می‌شوند.',
      },
      {
        q: 'چه کسانی می‌توانند از Sigo استفاده کنند؟',
        a: 'Sigo فقط برای بزرگسالان ۱۸ سال به بالا است. پروفایل‌ها باید قوانین انجمن را رعایت کنند و می‌توانید هر زمان حساب را مسدود یا گزارش کنید.',
      },
      {
        q: 'می‌توان از داخل چت تماس تصویری گرفت؟',
        a: 'بله، اما فقط از داخل گفتگو و زمانی که هر دو طرف موافق باشند. اگر ترجیح می‌دهید بنویسید، گفتگو به‌طور عادی ادامه پیدا می‌کند.',
      },
    ],
  },
  {
    key: 'fa-meet',
    language: 'fa',
    topic: 'meet',
    meta: {
      title: 'آشنایی با افراد جدید نزدیک شما در Sigo — فقط بزرگسالان ۱۸+',
      description:
        'در Sigo با بزرگسالان ۱۸ سال به بالای نزدیک خود آشنا شوید: پروفایل با فاصله تقریبی، پیام خصوصی و تماس تصویری فقط با رضایت طرفین. دانلود رایگان.',
    },
    h1: 'بدون نمایش نشانی، با بزرگسالان نزدیک خود آشنا شوید.',
    intro:
      'Sigo پروفایل‌های اطراف شما را با فاصله تقریبی نشان می‌دهد تا بدون اعلام موقعیت دقیق گفتگو را شروع کنید. شما انتخاب می‌کنید با چه کسی صحبت کنید و با چه سرعتی.',
    sections: [
      {
        h: 'فاصله تقریبی، نه نشانی دقیق',
        p: 'بخش کاوش فقط فاصله تقریبی را نشان می‌دهد، نه موقعیت دقیق شما را. نام خیابان و نشانی هرگز برای دیگران نمایش داده نمی‌شود و می‌توانید مجوز مکان را هر زمان در تنظیمات گوشی و برنامه تغییر دهید.',
      },
      {
        h: 'از پروفایل تا پیام خصوصی',
        p: 'پروفایل را بخوانید، وجه مشترک پیدا کنید و با یک سلام ساده شروع کنید. پیام‌ها، عکس‌ها و پیام‌های صوتی در چت خصوصی می‌مانند و می‌توانید با چند ضربه حساب را مسدود یا گزارش کنید.',
      },
      {
        h: 'تماس تصویری فقط وقتی آماده‌اید',
        p: 'تماس تصویری یا صوتی همیشه از داخل چت شروع می‌شود، نه از پروفایل عمومی. رد کردن تماس گفتگو را پایان نمی‌دهد؛ می‌توانید به نوشتن ادامه دهید و در صورت نیاز از ترجمه استفاده کنید.',
      },
    ],
    faqs: [
      {
        q: 'چطور در Sigo با افراد نزدیک آشنا شوم؟',
        a: 'اگر مایل هستید مجوز مکان را فعال کنید، پروفایل‌های نزدیک را در بخش کاوش ببینید و پیام خصوصی بفرستید. این برنامه فقط برای بزرگسالان ۱۸ سال به بالاست.',
      },
      {
        q: 'آیا موقعیت دقیق من نمایش داده می‌شود؟',
        a: 'خیر. Sigo فقط فاصله تقریبی را نمایش می‌دهد. می‌توانید نام محله را در معرفی بنویسید، اما نشانی و موقعیت دقیق هرگز به اشتراک گذاشته نمی‌شود.',
      },
      {
        q: 'اگر پروفایلی ناراحتم کرد چه کنم؟',
        a: 'حساب را از پروفایل یا چت مسدود یا گزارش کنید. مسدود کردن بلافاصله ارتباط را قطع می‌کند و گزارش‌ها به تیم نظارت ما می‌رسد.',
      },
    ],
  },
  {
    key: 'fa-privateMsg',
    language: 'fa',
    topic: 'privateMsg',
    meta: {
      title: 'پیام‌های خصوصی در Sigo — عکس، ویس و ترجمه',
      description:
        'در Sigo پیام خصوصی بفرستید: عکس، ویدیو و پیام صوتی داخل چت می‌ماند و ترجمه هم داخل گفتگو در دسترس است. مخصوص بزرگسالان ۱۸+، دانلود رایگان.',
    },
    h1: 'پیام‌های خصوصی که داخل گفتگوی شما می‌مانند.',
    intro:
      'در Sigo لازم نیست گفتگوهایتان را به همه نشان دهید. پیام‌های خصوصی هسته برنامه‌اند: شما تعیین می‌کنید با چه کسی صحبت کنید و چه چیزی را به اشتراک بگذارید.',
    sections: [
      {
        h: 'متن، عکس، ویدیو و پیام صوتی',
        p: 'پیام بفرستید، عکس یا ویدیو به اشتراک بگذارید و در همان گفتگو پیام صوتی ضبط کنید. همه چیز داخل چت خصوصی می‌ماند؛ بدون دیوار عمومی و بدون گالری قابل مشاهده برای دیگران.',
      },
      {
        h: 'ترجمه بدون ترک چت',
        p: 'اگر طرف مقابل زبان دیگری دارد، پیام را داخل گفتگو ترجمه کنید. متن اصلی هم دیده می‌شود تا پیش از پاسخ معنا را بررسی کنید.',
      },
      {
        h: 'مرزهای خود را کنترل کنید',
        p: 'می‌توانید هر حساب را نادیده بگیرید، مسدود یا گزارش کنید. قوانین انجمن تصریح می‌کند که Sigo برای بزرگسالان ۱۸ سال به بالاست و رضایت — از جمله برای تماس‌ها — الزامی است.',
      },
    ],
    faqs: [
      {
        q: 'آیا پیام‌های خصوصی من در فید عمومی دیده می‌شود؟',
        a: 'خیر. فید عمومی در Sigo اختیاری است و پیام‌های شما فقط در گفتگوی خصوصی با همان شخص می‌ماند.',
      },
      {
        q: 'می‌توانم عکس و پیام صوتی بفرستم؟',
        a: 'بله. در چت می‌توانید عکس، ویدیو و پیام صوتی بفرستید. اطلاعات حساس را با افراد غریبه به اشتراک نگذارید.',
      },
      {
        q: 'ترجمه پیام‌ها چگونه کار می‌کند؟',
        a: 'ترجمه داخل گفتگو در دسترس است و همراه با متن اصلی نمایش داده می‌شود. کیفیت آن به زبان و محتوا بستگی دارد.',
      },
    ],
  },
];
