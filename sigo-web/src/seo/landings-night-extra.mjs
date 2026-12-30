// Additional localized night-chat landing pages for the remaining languages.
// Each page is written in its own language and focuses on live 1v1 night
// conversations, consent-first calls, privacy and built-in translation.

function page(language, title, description, h1, intro, sections, faqs) {
  return {
    key: `${language}-nightChat`,
    language,
    topic: 'nightChat',
    meta: { title, description },
    h1,
    intro,
    sections: sections.map(([h, p]) => ({ h, p })),
    faqs: faqs.map(([q, a]) => ({ q, a })),
  };
}

export const NIGHT_CHAT_EXTRA_LANDINGS = [
  // ---------------------------------------------------------------- French
  page(
    'fr',
    'Chat nocturne — Appels vidéo et discussions 1v1 en direct',
    'Reste éveillé avec quelqu’un : discute en direct avec des adultes en ligne la nuit, garde le chat privé et passe à un appel vidéo ou vocal 1v1 quand vous voulez. Gratuit, 18+.',
    'Un chat nocturne qui commence avant la fin de la journée.',
    'Quand la maison est calme et que le sommeil ne vient pas, Sigo t’offre un espace privé pour parler. Parcours des profils d’adultes près de toi, ouvre-en un et envoie un premier message. Si le courant passe, passez à un appel vidéo ou vocal individuel en direct, seulement quand vous êtes prêts tous les deux.',
    [
      ['Un rythme plus calme après la tombée du jour', 'Le fil est optionnel, pas de compteur d’abonnés ni de course à la popularité à suivre la nuit. Tu vois des profils proches, tu lis ce que vous avez en commun et tu commences une conversation privée. Si la réponse tarde, le rythme vous appartient.'],
      ['En direct et en tête-à-tête, pas une roulette', 'Sigo n’est pas une roulette de vidéo aléatoire ; les salles de fête y sont optionnelles. Tu choisis un profil, tu ouvres un chat privé et vous décidez ensemble de passer à l’appel. La traduction intégrée aide quand vous ne parlez pas la même langue.'],
      ['Les appels nocturnes, uniquement avec accord', 'Les appels démarrent dans la conversation, jamais depuis un profil public. Tu peux choisir la voix plutôt que la vidéo, refuser un appel ou rester au texte. Le chat reste ouvert pendant l’appel et allumer la caméra reste toujours facultatif.'],
      ['Tes limites restent éveillées', 'Signaler et bloquer fonctionnent à toute heure sur les profils, les chats et les appels. Ta position exacte n’est jamais affichée ; la découverte à proximité utilise une distance approximative. Sigo est réservé aux adultes de 18 ans et plus.'],
    ],
    [
      ['Le chat nocturne sur Sigo est-il gratuit ?', 'Oui. Parcourir les profils, envoyer des messages et lancer un appel est gratuit. Les pièces sont optionnelles et servent uniquement aux cadeaux virtuels et à certains extras.'],
      ['Puis-je faire un appel vidéo en direct la nuit ?', 'Oui, quand vous êtes prêts tous les deux, tu peux lancer un appel vidéo ou vocal 1v1 depuis le chat. Activer la caméra reste facultatif.'],
      ['Que faire si je me sens seul la nuit ?', 'Tu peux parcourir des profils par centres d’intérêt et écrire à quelqu’un de nouveau. En cas d’urgence ou de problème de santé, contacte les services d’urgence locaux.'],
    ],
  ),

  // ---------------------------------------------------------------- German
  page(
    'de',
    'Nachtchat — Live-Videoanrufe und 1v1-Chats in der Nacht',
    'Bleib nachts nicht allein wach: Chatte live mit Erwachsenen online, halte das Gespräch privat und starte einen 1v1-Video- oder Sprachanruf, wenn ihr beide wollt. Kostenlos, 18+.',
    'Nachtchat, der beginnt, bevor der Tag endet.',
    'Wenn es im Haus still wird und du noch nicht müde bist, gibt dir Sigo einen privaten Ort zum Reden. Sieh dir Profile von Erwachsenen in deiner Nähe an, öffne eines und schreibe eine erste Nachricht. Wenn ihr euch versteht, wechselt zu einem Live-Video- oder Sprachanruf unter vier Augen – erst wenn ihr beide bereit seid.',
    [
      ['Ein ruhigerer Rhythmus nach Einbruch der Dunkelheit', 'In Sigo gibt es einen optionalen Feed, keine Follower-Zahl und keinen Beliebtheitswettbewerb für die Nacht. Du siehst nahe Profile, liest Gemeinsamkeiten und beginnst ein privates Gespräch. Antwortet jemand nicht sofort, gehört das Tempo euch beiden.'],
      ['Live und eins zu eins statt Zufallsrunde', 'Sigo ist keine zufällige Video-Roulette; Party-Räume sind optional. Du wählst ein Profil, öffnest einen privaten Chat und entscheidet gemeinsam, ob ihr live sprecht. Die eingebaute Übersetzung hilft, wenn ihr verschiedene Sprachen sprecht.'],
      ['Nächtliche Anrufe nur mit Zustimmung', 'Anrufe starten im Gespräch, nie von einem öffentlichen Profil aus. Du kannst Sprache statt Video wählen, einen Anruf ablehnen oder beim Text bleiben. Der In-Call-Chat bleibt offen, und die Kamera einzuschalten ist immer freiwillig.'],
      ['Grenzen bleiben auch nachts sichtbar', 'Melden und Blockieren funktionieren rund um die Uhr in Profilen, Chats und Anrufen. Dein genauer Standort wird nie angezeigt; die Umgebungssuche nutzt eine ungefähre Entfernung. Sigo ist nur für Erwachsene ab 18 Jahren.'],
    ],
    [
      ['Ist der Nachtchat auf Sigo kostenlos?', 'Ja. Profile ansehen, Nachrichten senden und einen Anruf starten ist kostenlos. Coins sind optional und dienen nur virtuellen Geschenken und ausgewählten Extras.'],
      ['Kann ich nachts einen Live-Videoanruf machen?', 'Ja, wenn ihr beide bereit seid, kannst du aus dem Chat einen 1v1-Video- oder Sprachanruf starten. Die Kamera einzuschalten ist immer optional.'],
      ['Was kann ich tun, wenn ich mich nachts einsam fühle?', 'Du kannst Profile nach Interessen durchsuchen und jemand Neues anschreiben. Bei einem Notfall oder gesundheitlichen Problem wende dich an die örtlichen Notdienste.'],
    ],
  ),

  // ---------------------------------------------------------------- Russian
  page(
    'ru',
    'Ночной чат — живые видеозвонки и переписка 1 на 1',
    'Не оставайтесь ночью одни: общайтесь вживую со взрослыми онлайн, сохраняйте переписку приватной и переходите к видео- или голосовому звонку 1 на 1, когда захотите оба. Бесплатно, 18+.',
    'Ночной чат, который начинается до конца дня.',
    'Когда дом затихает, а спать ещё не хочется, Sigo даёт приватное место для разговора. Посмотрите профили взрослых рядом, откройте подходящий и напишите первое сообщение. Если общение заладилось, переходите к живому видео- или голосовому звонку один на один — только когда оба готовы.',
    [
      ['Спокойный ритм после наступления темноты', 'В Sigo публичная лента необязательна, счётчика подписчиков и гонки популярности, за которой нужно следить ночью. Вы видите профили рядом, читаете общие интересы и начинаете приватный разговор. Если ответ приходит не сразу, темп принадлежит вам обоим.'],
      ['Вживую один на один, а не рулетка', 'Sigo — не случайная видеорулетка, и здесь комнаты необязательны для вечеринок. Вы сами выбираете профиль, открываете личный чат и вместе решаете, готовы ли говорить голосом или видео. Встроенный перевод помогает, если вы говорите на разных языках.'],
      ['Ночные звонки только по согласию', 'Звонки начинаются из переписки, а не с публичного профиля. Можно выбрать голос вместо видео, отклонить входящий звонок или остаться в тексте. Чат остаётся открытым во время звонка, а включать камеру всегда необязательно.'],
      ['Личные границы не спят', 'Пожаловаться и заблокировать можно в любое время в профилях, чатах и звонках. Точное местоположение никогда не показывается: поиск рядом использует примерное расстояние. Sigo предназначен только для взрослых от 18 лет.'],
    ],
    [
      ['Ночной чат в Sigo бесплатный?', 'Да. Просмотр профилей, отправка сообщений и начало звонка бесплатны. Монеты необязательны и нужны только для виртуальных подарков и отдельных дополнений.'],
      ['Можно ли ночью совершить живой видеозвонок?', 'Да, когда оба готовы, вы можете начать видео- или голосовой звонок 1 на 1 прямо из чата. Включать камеру всегда необязательно.'],
      ['Что делать, если ночью одиноко?', 'Можно искать профили по интересам и написать кому-то новому. При чрезвычайной ситуации или проблеме со здоровьем обратитесь в местные экстренные службы.'],
    ],
  ),

  // ---------------------------------------------------------------- Hindi
  page(
    'hi',
    'रात की चैट — लाइव वीडियो कॉल और 1v1 बातचीत',
    'रात में अकेले मत जागिए: ऑनलाइन वयस्कों से लाइव चैट करें, बातचीत प्राइवेट रखें और दोनों की मर्ज़ी होने पर 1v1 वीडियो या वॉइस कॉल पर जाएँ। मुफ़्त, 18+।',
    'रात की चैट, जो दिन खत्म होने से पहले शुरू होती है।',
    'जब घर शांत हो और नींद न आ रही हो, तो Sigo आपको बात करने के लिए एक प्राइवेट जगह देता है। अपने आसपास के वयस्कों की प्रोफ़ाइल देखें, एक को खोलें और पहला संदेश भेजें। अगर बात जम जाए, तो दोनों के तैयार होने पर ही लाइव 1v1 वीडियो या वॉइस कॉल पर जाएँ।',
    [
      ['रात में सुकून भरा रिदम', 'Sigo में पब्लिक फ़ीड वैकल्पिक है, फ़ॉलोअर काउंट या लोकप्रियता की दौड़ नहीं है। आप आसपास की प्रोफ़ाइल देखते हैं, साझा रुचियाँ पढ़ते हैं और प्राइवेट बातचीत शुरू करते हैं। जवाब देर से आए तो समय दोनों का है।'],
      ['लाइव वन-टू-वन, कोई रूलेट नहीं', 'Sigo रैंडम वीडियो रूलेट नहीं है और यहाँ पब्लिक पार्टी रूम भी वैकल्पिक हैं। आप प्रोफ़ाइल चुनते हैं, प्राइवेट चैट खोलते हैं और साथ में तय करते हैं कि लाइव बात करनी है या नहीं। अलग भाषा हो तो चैट के अंदर अनुवाद मदद करता है।'],
      ['रात के कॉल, सिर्फ़ आपसी सहमति से', 'कॉल बातचीत के अंदर से शुरू होते हैं, किसी पब्लिक प्रोफ़ाइल से नहीं। आप वीडियो की जगह वॉइस चुन सकते हैं, कॉल ठुकरा सकते हैं या टेक्स्ट पर ही रह सकते हैं। कॉल के दौरान चैट खुली रहती है और कैमरा हमेशा वैकल्पिक है।'],
      ['रात में भी सीमाएँ साफ़ रहती हैं', 'प्रोफ़ाइल, चैट और कॉल में किसी भी समय ब्लॉक और रिपोर्ट काम करते हैं। आपकी सटीक लोकेशन कभी नहीं दिखती; आसपास की खोज अनुमानित दूरी पर चलती है। Sigo केवल 18 वर्ष या उससे अधिक उम्र के वयस्कों के लिए है।'],
    ],
    [
      ['क्या Sigo पर रात की चैट मुफ़्त है?', 'हाँ। प्रोफ़ाइल देखना, संदेश भेजना और कॉल शुरू करना मुफ़्त है। सिक्के वैकल्पिक हैं और केवल वर्चुअल गिफ़्ट व कुछ अतिरिक्त सुविधाओं के लिए हैं।'],
      ['क्या मैं रात में लाइव वीडियो कॉल कर सकता हूँ?', 'हाँ, दोनों के तैयार होने पर आप चैट से 1v1 वीडियो या वॉइस कॉल शुरू कर सकते हैं। कैमरा चालू करना हमेशा वैकल्पिक है।'],
      ['रात में अकेलापन लगे तो क्या करें?', 'रुचियों के हिसाब से प्रोफ़ाइल देखें और किसी नए व्यक्ति को संदेश भेजें। आपात स्थिति या स्वास्थ्य समस्या में स्थानीय आपातकालीन सेवाओं से संपर्क करें।'],
    ],
  ),

  // ---------------------------------------------------------------- Indonesian
  page(
    'id',
    'Obrolan malam — Video call live dan chat 1v1',
    'Jangan begadang sendirian: ngobrol live dengan orang dewasa online di malam hari, jaga chat tetap privat, dan lanjut ke video atau voice call 1v1 saat kalian berdua mau. Gratis, 18+.',
    'Obrolan malam yang dimulai sebelum hari berakhir.',
    'Saat rumah sudah sunyi dan kamu belum mengantuk, Sigo memberi ruang privat untuk berbicara. Lihat profil orang dewasa di dekatmu, buka satu profil, dan kirim pesan pertama. Jika obrolan nyambung, lanjut ke panggilan video atau suara berdua secara live hanya saat kalian berdua siap.',
    [
      ['Ritme yang lebih tenang setelah gelap', 'Di Sigo feed bersifat opsional, jumlah pengikut, atau perlombaan popularitas yang harus dikejar di malam hari. Kamu melihat profil terdekat, membaca kesamaan minat, lalu memulai percakapan privat. Jika balasan belum datang, waktunya milik kalian berdua.'],
      ['Live satu lawan satu, bukan rolet', 'Sigo bukan rolet video acak dan tidak punya ruang pesta publik. Kamu memilih profil sendiri, membuka chat privat, lalu kalian memutuskan bersama untuk bicara live. Terjemahan bawaan membantu jika bahasa kalian berbeda.'],
      ['Panggilan malam hanya dengan persetujuan', 'Panggilan dimulai dari dalam percakapan, tidak pernah dari profil publik. Kamu bisa memilih suara daripada video, menolak panggilan, atau tetap menulis. Chat tetap terbuka selama panggilan dan menyalakan kamera selalu opsional.'],
      ['Batas pribadi tetap terjaga di malam hari', 'Blokir dan laporkan berfungsi kapan saja di profil, chat, dan panggilan. Lokasi persis tidak pernah ditampilkan; pencarian sekitar memakai jarak perkiraan. Sigo hanya untuk orang dewasa berusia 18 tahun ke atas.'],
    ],
    [
      ['Apakah obrolan malam di Sigo gratis?', 'Ya. Melihat profil, mengirim pesan, dan memulai panggilan gratis. Koin bersifat opsional dan hanya untuk hadiah virtual serta fitur tambahan tertentu.'],
      ['Bisakah saya melakukan video call live di malam hari?', 'Bisa, saat kalian berdua siap kamu dapat memulai video atau voice call 1v1 dari chat. Menyalakan kamera selalu opsional.'],
      ['Apa yang bisa saya lakukan jika merasa kesepian di malam hari?', 'Kamu bisa menelusuri profil berdasarkan minat dan menyapa seseorang yang baru. Jika ada keadaan darurat atau masalah kesehatan, hubungi layanan darurat setempat.'],
    ],
  ),

  // ---------------------------------------------------------------- Thai
  page(
    'th',
    'แชทตอนดึก — วิดีโอคอลสดและคุย 1 ต่อ 1',
    'ไม่ต้องนอนเหงาคนเดียว: คุยสดกับผู้ใหญ่ที่ออนไลน์ตอนดึก รักษาบทสนทนาให้เป็นส่วนตัว และเปลี่ยนเป็นวิดีโอหรือเสียง 1 ต่อ 1 เมื่อทั้งสองฝ่ายพร้อม ฟรี 18+.',
    'แชทตอนดึกที่เริ่มก่อนวันจะจบลง',
    'เมื่อบ้านเงียบและยังไม่อยากนอน Sigo มีพื้นที่ส่วนตัวให้คุณได้พูดคุย ดูโปรไฟล์ผู้ใหญ่ที่อยู่ใกล้คุณ เปิดโปรไฟล์ที่สนใจแล้วส่งข้อความแรก หากเข้ากันได้ ค่อยเปลี่ยนเป็นวิดีโอคอลหรือโทรศัพท์เสียงแบบตัวต่อตัวสด ๆ เมื่อทั้งสองฝ่ายพร้อมเท่านั้น',
    [
      ['จังหวะที่สงบกว่าเมื่อกลางคืนมาถึง', 'ใน ใน Sigo การโพสต์เป็นตัวเลือก ไม่มีจำนวนผู้ติดตาม และไม่มีการแข่งขันความนิยมให้ต้องวิ่งตามตอนดึก คุณเห็นโปรไฟล์ใกล้เคียง อ่านสิ่งที่สนใจร่วมกัน แล้วเริ่มบทสนทนาส่วนตัว หากคำตอบยังไม่มา จังหวะเวลาก็เป็นของทั้งสองฝ่าย'],
      ['คุยสดแบบหนึ่งต่อหนึ่ง ไม่ใช่รูเล็ต', 'Sigo ไม่ใช่รูเล็ตวิดีโอสุ่ม และห้องปาร์ตี้เป็นเรื่องเลือกเอง คุณเลือกโปรไฟล์เอง เปิดแชทส่วนตัว แล้วตกลงร่วมกันว่าจะคุยสดหรือไม่ หากพูดต่างภาษา ระบบแปลในแชทช่วยให้เข้าใจกันได้'],
      ['คอลตอนดึกต้องได้รับความยินยอม', 'การโทรเริ่มจากในบทสนทนาเท่านั้น ไม่ได้เริ่มจากโปรไฟล์สาธารณะ คุณเลือกเสียงแทนวิดีโอ ปฏิเสธสาย หรือคุยผ่านข้อความต่อได้ แชทระหว่างคอลยังเปิดอยู่ และการเปิดกล้องเป็นเรื่องสมัครใจเสมอ'],
      ['ขอบเขตยังชัดเจนแม้ในยามดึก', 'การบล็อกและการรายงานใช้ได้ทุกเวลาทั้งในโปรไฟล์ แชท และคอล ตำแหน่งที่แน่นอนของคุณจะไม่แสดง การค้นหาคนใกล้เคียงใช้ระยะทางโดยประมาณ Sigo สำหรับผู้ใหญ่อายุ 18 ปีขึ้นไปเท่านั้น'],
    ],
    [
      ['แชทตอนดึกใน Sigo ฟรีไหม', 'ฟรี การดูโปรไฟล์ ส่งข้อความ และเริ่มคอลไม่มีค่าใช้จ่าย เหรียญเป็นตัวเลือกเสริมและใช้สำหรับของขวัญเสมือนกับฟีเจอร์พิเศษบางอย่างเท่านั้น'],
      ['ตอนดึกสามารถวิดีโอคอลสดได้ไหม', 'ได้ เมื่อทั้งสองฝ่ายพร้อม คุณสามารถเริ่มวิดีโอหรือเสียง 1 ต่อ 1 จากแชทได้ การเปิดกล้องเป็นเรื่องสมัครใจเสมอ'],
      ['รู้สึกเหงาตอนดึกควรทำอย่างไร', 'คุณดูโปรไฟล์ตามความสนใจและเริ่มบทสนทนากับคนใหม่ได้ หากเป็นเหตุฉุกเฉินหรือปัญหาสุขภาพ ให้ติดต่อบริการฉุกเฉินในท้องถิ่น'],
    ],
  ),

  // ---------------------------------------------------------------- Japanese
  page(
    'ja',
    '夜間チャット — ライブビデオ通話と1対1の会話',
    '夜もひとりで起きていなくて大丈夫。夜にオンラインの大人とライブで話し、会話は非公開のまま、二人とも望むときに1対1のビデオ通話や音声通話へ。無料で使えます、18歳以上。',
    '一日が終わる前に始まる、夜のチャット。',
    '家が静かになり、まだ眠くないとき、Sigoは話すためのプライベートな場所を用意します。近くの大人のプロフィールを見て、気になる人を開き、最初のメッセージを送りましょう。話が合えば、二人とも準備ができたときだけ、ライブの1対1ビデオ通話や音声通話に切り替えられます。',
    [
      ['夜だからこそ落ち着いたペースで', 'Sigoは公開フィードが任意で、フォロワー数も、夜に追いかける人気競争もありません。近くのプロフィールを見て、共通点を読み、非公開の会話を始めます。返信がすぐに来なくても、ペースは二人のものです。'],
      ['ライブでも1対1、ルーレットではない', 'Sigoはランダムなビデオルーレットではなく、公開パーティールームもありません。自分でプロフィールを選び、非公開チャットを開き、ライブで話すかどうかを二人で決めます。言語が違うときはチャット内の翻訳が役立ちます。'],
      ['夜の通話は合意があるときだけ', '通話は会話の中から始まり、公開プロフィールから始まることはありません。ビデオの代わりに音声を選んだり、着信を断ったり、テキストのまま続けたりできます。通話中のチャットも開いたままで、カメラをオンにするかはいつでも任意です。'],
      ['夜も境界線は保たれる', 'プロフィール、チャット、通話のどこでも、いつでもブロックと通報が使えます。正確な位置情報は表示されず、近くの検索にはおおよその距離だけを使います。Sigoは18歳以上の大人専用です。'],
    ],
    [
      ['Sigoの夜間チャットは無料ですか？', 'はい。プロフィールの閲覧、メッセージ送信、通話の開始は無料です。コインは任意で、バーチャルギフトや一部の追加機能にのみ使います。'],
      ['夜にライブビデオ通話はできますか？', 'はい。二人とも準備ができていれば、チャットから1対1のビデオ通話または音声通話を始められます。カメラのオンはいつでも任意です。'],
      ['夜に寂しいときはどうすればいいですか？', '興味でプロフィールを探し、新しい人にメッセージを送ってみましょう。緊急時や健康上の不安がある場合は、地域の緊急窓口に連絡してください。'],
    ],
  ),

  // ---------------------------------------------------------------- Korean
  page(
    'ko',
    '밤 채팅 — 라이브 영상통화와 1대1 대화',
    '밤에 혼자 깨어 있지 마세요. 밤에 접속한 성인과 실시간으로 대화하고, 대화는 비공개로 유지하며, 둘 다 원할 때 1대1 영상통화나 음성통화로 넘어가세요. 무료, 18세 이상.',
    '하루가 끝나기 전에 시작하는 밤 채팅.',
    '집이 조용해지고 아직 잠이 오지 않을 때, Sigo는 대화할 수 있는 개인적인 공간을 제공합니다. 가까운 성인의 프로필을 살펴보고 마음에 드는 사람을 열어 첫 메시지를 보내세요. 대화가 잘 통하면 둘 다 준비되었을 때만 실시간 1대1 영상통화나 음성통화로 이어가면 됩니다.',
    [
      ['밤에 더 차분한 리듬', 'Sigo는 공개 피드가 선택이고, 팔로워 수나 밤에 쫓아야 할 인기 경쟁도 없습니다. 가까운 프로필을 보고 공통 관심사를 읽은 뒤 비공개 대화를 시작하세요. 답장이 조금 늦어도 속도는 두 사람의 몫입니다.'],
      ['실시간 1대1, 룰렛이 아닙니다', 'Sigo는 무작위 영상 룰렛이 아니며 공개 파티룸도 없습니다. 직접 프로필을 고르고 비공개 채팅을 연 뒤, 실시간으로 이야기할지 함께 정합니다. 언어가 다르면 채팅 안의 번역 기능이 도움이 됩니다.'],
      ['밤 통화는 서로 동의할 때만', '통화는 대화 안에서 시작되며 공개 프로필에서는 걸 수 없습니다. 영상 대신 음성을 선택하거나, 걸려온 전화를 거절하거나, 문자로 계속 대화할 수 있습니다. 통화 중에도 채팅은 열려 있고 카메라 켜기는 항상 선택입니다.'],
      ['밤에도 지켜지는 경계', '프로필, 채팅, 통화 어디서든 언제든 차단과 신고가 작동합니다. 정확한 위치는 절대 표시되지 않고, 주변 탐색은 대략적인 거리만 사용합니다. Sigo는 18세 이상 성인만을 위한 서비스입니다.'],
    ],
    [
      ['Sigo 밤 채팅은 무료인가요?', '네. 프로필 보기, 메시지 보내기, 통화 시작은 무료입니다. 코인은 선택 사항이며 가상 선물과 일부 추가 기능에만 사용합니다.'],
      ['밤에 라이브 영상통화를 할 수 있나요?', '네. 둘 다 준비되면 채팅에서 1대1 영상통화나 음성통화를 시작할 수 있습니다. 카메라 켜기는 언제나 선택입니다.'],
      ['밤에 외로울 때는 어떻게 하나요?', '관심사로 프로필을 찾아보고 새로운 사람에게 메시지를 보내 보세요. 응급 상황이나 건강 문제가 있다면 지역 응급 서비스에 연락하세요.'],
    ],
  ),

  // ---------------------------------------------------------------- Chinese
  page(
    'zh',
    '夜间聊天 — 真人视频通话与 1 对 1 私聊',
    '夜里不必独自醒着：和深夜在线的成年人实时私聊，用内置翻译跨语言沟通，只有双方都愿意时才切换到 1 对 1 视频或语音通话。免费使用，仅限 18 岁及以上的成年人。',
    '在一天结束之前开始的夜间聊天。',
    '当家里安静下来、你还没有睡意时，Sigo 为你提供一个私密的聊天空间。浏览附近的成年人资料，打开感兴趣的人并发送第一条消息。如果聊得来，只要双方都准备好，就可以切换到实时的 1 对 1 视频或语音通话。',
    [
      ['入夜后更从容的节奏', 'Sigo 公开动态可选，没有粉丝数量，也没有深夜需要追赶的人气竞赛。你查看附近的资料，阅读共同兴趣，然后开始私密对话。如果对方没有立刻回复，节奏由你们两个人决定。'],
      ['真人 1 对 1，不是随机轮盘', 'Sigo 不是随机视频轮盘，也没有公开派对房间。你亲自选择资料，打开私聊，再一起决定是否实时通话。如果语言不同，聊天内置翻译能帮助你们互相理解。'],
      ['深夜通话必须双方同意', '通话从对话内部发起，绝不会从公开资料直接打来。你可以选择语音而不是视频、拒接来电，或继续文字聊天。通话期间聊天窗口保持打开，打开摄像头始终是自愿的。'],
      ['深夜也要守住边界', '资料、聊天和通话中随时都能使用屏蔽和举报。你的精确位置不会显示，附近发现只使用大致距离。Sigo 仅面向 18 岁及以上的成年人。'],
    ],
    [
      ['Sigo 的夜间聊天免费吗？', '免费。浏览资料、发送消息和发起通话都不收费。金币是可选的，只用于虚拟礼物和部分额外功能。'],
      ['深夜可以进行真人视频通话吗？', '可以。双方都准备好后，你可以从聊天中发起 1 对 1 视频或语音通话。打开摄像头始终是可选的。'],
      ['深夜感到孤独时该怎么办？', '你可以按兴趣浏览资料，主动给新朋友发消息。如果遇到紧急情况或健康问题，请联系当地紧急服务。'],
    ],
  ),

  // ---------------------------------------------------------------- Malay
  page(
    'ms',
    'Sembang malam — Panggilan video langsung dan chat 1v1',
    'Jangan berjaga sendirian: berbual langsung dengan orang dewasa online pada malam hari, kekalkan chat peribadi dan beralih ke video atau suara 1v1 bila berdua mahu. Percuma, 18+.',
    'Sembang malam yang bermula sebelum hari berakhir.',
    'Apabila rumah menjadi sunyi dan anda belum mengantuk, Sigo memberi ruang peribadi untuk berbual. Lihat profil orang dewasa berdekatan, buka satu dan hantar mesej pertama. Jika serasi, beralih ke panggilan video atau suara langsung 1v1 hanya apabila anda berdua sudah bersedia.',
    [
      ['Rentak yang lebih tenang selepas gelap', 'Suapan adalah pilihan, tiada bilangan pengikut dan tiada perlumbaan populariti untuk dikejar pada waktu malam di Sigo. Anda melihat profil berdekatan, membaca minat bersama dan memulakan perbualan peribadi. Jika balasan lambat, masanya milik anda berdua.'],
      ['Langsung satu lawan satu, bukan rolet', 'Sigo bukan rolet video rawak dan tidak mempunyai bilik parti awam. Anda memilih profil sendiri, membuka chat peribadi dan memutuskan bersama sama ada mahu bercakap secara langsung. Terjemahan terbina dalam membantu jika bahasa anda berbeza.'],
      ['Panggilan malam hanya dengan persetujuan', 'Panggilan bermula di dalam perbualan, tidak pernah dari profil awam. Anda boleh memilih suara daripada video, menolak panggilan atau kekal menaip. Chat kekal terbuka semasa panggilan dan menghidupkan kamera sentiasa pilihan.'],
      ['Batasan tetap terjaga pada waktu malam', 'Sekat dan lapor berfungsi pada bila-bila masa dalam profil, chat dan panggilan. Lokasi tepat anda tidak pernah dipaparkan; penemuan berdekatan menggunakan jarak anggaran. Sigo hanya untuk orang dewasa berumur 18 tahun ke atas.'],
    ],
    [
      ['Adakah sembang malam di Sigo percuma?', 'Ya. Melihat profil, menghantar mesej dan memulakan panggilan adalah percuma. Syiling adalah pilihan dan hanya untuk hadiah maya serta tambahan terpilih.'],
      ['Bolehkah saya membuat panggilan video langsung pada waktu malam?', 'Boleh, apabila anda berdua bersedia anda boleh memulakan panggilan video atau suara 1v1 dari chat. Menghidupkan kamera sentiasa pilihan.'],
      ['Apa yang boleh saya lakukan jika berasa sunyi pada waktu malam?', 'Anda boleh melihat profil mengikut minat dan mula berbual dengan seseorang yang baharu. Jika berlaku kecemasan atau masalah kesihatan, hubungi perkhidmatan kecemasan tempatan.'],
    ],
  ),

  // ---------------------------------------------------------------- Persian
  page(
    'fa',
    'چت شبانه — تماس ویدیویی زنده و گفت‌وگوی ۱ به ۱',
    'شب‌ها تنها بیدار نمانید: با بزرگسالان آنلاین در شب به‌صورت زنده گفت‌وگو کنید، مکالمه را خصوصی نگه دارید و وقتی هر دو خواستید به تماس ویدیویی یا صوتی ۱ به ۱ بروید. رایگان، ۱۸+.',
    'چت شبانه‌ای که پیش از پایان روز شروع می‌شود.',
    'وقتی خانه ساکت می‌شود و هنوز خوابتان نمی‌برد، Sigo فضایی خصوصی برای صحبت کردن به شما می‌دهد. پروفایل بزرگسالان نزدیک خود را ببینید، یکی را باز کنید و اولین پیام را بفرستید. اگر گفت‌وگو خوب پیش رفت، فقط وقتی هر دو آماده بودید به تماس زنده ویدیویی یا صوتی یک‌به‌یک بروید.',
    [
      ['ریتمی آرام‌تر پس از تاریکی', 'در Sigo فید عمومی اختیاری است و در شب شمارنده دنبال‌کننده یا رقابت محبوبیتی برای دنبال کردن در شب وجود ندارد. شما پروفایل‌های نزدیک را می‌بینید، علاقه‌های مشترک را می‌خوانید و گفت‌وگوی خصوصی را شروع می‌کنید. اگر پاسخ دیر آمد، زمان‌بندی به هر دوی شما مربوط است.'],
      ['زنده و یک‌به‌یک، نه قرعه‌کشی تصادفی', 'Sigo یک چرخ‌فلک ویدیویی تصادفی نیست و اتاق مهمانی عمومی ندارد. شما خودتان پروفایل را انتخاب می‌کنید، چت خصوصی را باز می‌کنید و با هم تصمیم می‌گیرید زنده صحبت کنید یا نه. اگر زبانتان متفاوت است، ترجمه داخلی چت کمک می‌کند.'],
      ['تماس شبانه فقط با رضایت دو طرف', 'تماس‌ها از داخل گفت‌وگو شروع می‌شوند، نه از پروفایل عمومی. می‌توانید به‌جای ویدیو صدا را انتخاب کنید، تماس ورودی را رد کنید یا در متن بمانید. چت هنگام تماس باز می‌ماند و روشن کردن دوربین همیشه اختیاری است.'],
      ['مرزها در شب هم روشن می‌مانند', 'گزارش و مسدود کردن در هر ساعتی روی پروفایل‌ها، چت‌ها و تماس‌ها کار می‌کند. موقعیت دقیق شما هرگز نمایش داده نمی‌شود؛ جست‌وجوی اطراف از فاصله تقریبی استفاده می‌کند. Sigo فقط برای بزرگسالان ۱۸ سال به بالا است.'],
    ],
    [
      ['آیا چت شبانه در Sigo رایگان است؟', 'بله. دیدن پروفایل‌ها، ارسال پیام و شروع تماس رایگان است. سکه‌ها اختیاری هستند و فقط برای هدایای مجازی و برخی امکانات اضافه استفاده می‌شوند.'],
      ['آیا شب می‌توانم تماس ویدیویی زنده بگیرم؟', 'بله، وقتی هر دو آماده هستید می‌توانید از داخل چت تماس ویدیویی یا صوتی ۱ به ۱ شروع کنید. روشن کردن دوربین همیشه اختیاری است.'],
      ['اگر شب احساس تنهایی کردم چه کنم؟', 'می‌توانید پروفایل‌ها را بر اساس علاقه‌مندی ببینید و با فرد جدیدی گفت‌وگو را شروع کنید. در موارد اضطراری یا مشکل سلامتی با خدمات اورژانس محلی تماس بگیرید.'],
    ],
  ),
];
