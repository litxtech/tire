// Additional localized safety and consent guides for the ten world-language
// editions. Each article is written natively for its language and follows the
// same 18+, consent, privacy and no-public-feed rules as the rest of the blog.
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

export const WORLD_EXTRA_POSTS = [
  // ---------------------------------------------------------------- French
  post(
    'fr', 'safety-guide', 'securite-et-consentement-en-chat',
    'Sécurité et consentement dans un chat privé 18+',
    'Guide pratique de sécurité et de consentement pour adultes sur Sigo : limites annoncées tôt, caméra optionnelle, blocage et signalement, pièges à éviter.',
    'Sécurité et consentement dans un chat privé 18+.',
    'Un échange agréable repose sur deux bases simples : chacun sait où sont ses limites et personne ne force la suite. Ce guide résume les réflexes utiles sur Sigo, du premier message à un éventuel appel.',
    [
      ['Annoncer ses limites tôt et clairement', 'Dites simplement ce que vous cherchez et ce que vous ne voulez pas partager : adresse exacte, travail, photos intimes ou appel immédiat. Une limite formulée sans agressivité est plus facile à respecter, et si elle est ignorée, il est inutile de négocier.'],
      ['La caméra et les appels restent un choix', 'Les appels vocaux et vidéo démarrent uniquement depuis une conversation existante, jamais depuis un profil public. Vous pouvez refuser un appel, couper votre caméra ou continuer par écrit sans avoir à vous justifier. Les pièces sont facultatives, et l’abonnement VIP l’est aussi.'],
      ['Bloquer, signaler et prendre soin de ses données', 'Bloquez ou signalez depuis la conversation dès qu’un comportement vous met mal à l’aise. Ne partagez jamais de code de vérification, ne cliquez pas sur des liens de paiement externes et gardez vos photos personnelles pour des personnes de confiance. La découverte affiche seulement une distance approximative.'],
    ],
    [
      'Formulez vos limites avant que la pression ne monte.',
      'Refusez un appel sans devoir expliquer pourquoi.',
      'Utilisez bloquer et signaler dès les premiers signaux.',
      'Ne partagez jamais de code de vérification ni d’adresse exacte.',
    ],
  ),
  // ---------------------------------------------------------------- German
  post(
    'de', 'safety-guide', 'sicherheit-und-zustimmung-im-chat',
    'Sicherheit und Zustimmung im privaten 18+-Chat',
    'Praktischer Leitfaden zu Sicherheit und Zustimmung für Erwachsene auf Sigo: Grenzen früh nennen, Kamera freiwillig, Blockieren und Melden, Datenschutz-Tipps.',
    'Sicherheit und Zustimmung im privaten 18+-Chat.',
    'Ein gutes Gespräch lebt von zwei einfachen Grundlagen: Beide kennen ihre Grenzen und niemand drängt auf den nächsten Schritt. Hier sind die wichtigsten Gewohnheiten auf Sigo – vom ersten Hallo bis zu einem möglichen Anruf.',
    [
      ['Grenzen früh und freundlich benennen', 'Sag klar, was du suchst und was du nicht teilen möchtest: genaue Adresse, Arbeitsplatz, private Fotos oder einen sofortigen Anruf. Eine ruhig formulierte Grenze lässt sich leichter respektieren; wird sie ignoriert, musst du nicht weiter verhandeln.'],
      ['Kamera und Anrufe bleiben deine Entscheidung', 'Sprach- und Videoanrufe starten nur aus einem bestehenden Chat, nie direkt aus einem öffentlichen Profil. Du kannst einen Anruf ablehnen, die Kamera aus lassen oder einfach weiterschreiben. Coins sind optional, und ein VIP-Abo ist ebenfalls optional.'],
      ['Blockieren, melden und Daten schützen', 'Blockiere oder melde ein Konto direkt im Chat, sobald sich etwas unangenehm anfühlt. Gib niemals Bestätigungscodes weiter, öffne keine externen Zahlungslinks und teile persönliche Aufnahmen nur mit Menschen, denen du vertraust. Die Entdeckung zeigt nur eine ungefähre Entfernung.'],
    ],
    [
      'Nenne deine Grenzen, bevor Druck entsteht.',
      'Lehne einen Anruf ab, ohne dich zu rechtfertigen.',
      'Nutze Blockieren und Melden schon bei ersten Warnsignalen.',
      'Teile nie Bestätigungscodes oder deine genaue Adresse.',
    ],
  ),
  // ----------------------------------------------------------------- Russian
  post(
    'ru', 'safety-guide', 'bezopasnost-i-soglasiye-v-chate',
    'Безопасность и согласие в личном чате 18+',
    'Практическое руководство по безопасности и согласию для взрослых в Sigo: заранее обозначить границы, камера по желанию, блокировка и жалобы, защита данных.',
    'Безопасность и согласие в личном чате 18+.',
    'Приятный разговор держится на двух простых вещах: каждый знает свои границы, и никто не давит на следующий шаг. Вот основные привычки для Sigo — от первого сообщения до возможного звонка.',
    [
      ['Обозначьте границы сразу и спокойно', 'Скажите, что ищете и чем не хотите делиться: точным адресом, местом работы, личными фото или немедленным звонком. Спокойно сформулированную границу легче уважать; если её игнорируют, не нужно торговаться.'],
      ['Камера и звонки — ваш выбор', 'Аудио- и видеозвонки начинаются только из существующего чата, а не с публичной анкеты. Вы можете отклонить звонок, выключить камеру или продолжить переписку без объяснений. Монеты необязательны, VIP-подписка тоже необязательна.'],
      ['Блокировка, жалобы и защита данных', 'Блокируйте или жалуйтесь прямо из чата, если поведение собеседника вызывает дискомфорт. Никогда не передавайте коды подтверждения, не открывайте внешние платёжные ссылки и делитесь личными снимками только с теми, кому доверяете. Раздел «Поиск» показывает лишь примерное расстояние.'],
    ],
    [
      'Говорите о границах до того, как появится давление.',
      'Отклоняйте звонок без оправданий.',
      'Используйте блокировку и жалобу при первых тревожных знаках.',
      'Не сообщайте коды подтверждения и точный адрес.',
    ],
  ),
  // ------------------------------------------------------------- Indonesian
  post(
    'id', 'safety-guide', 'keamanan-dan-persetujuan-dalam-chat',
    'Keamanan dan persetujuan dalam chat pribadi 18+',
    'Panduan praktis keamanan dan persetujuan untuk dewasa di Sigo: tetapkan batas sejak awal, kamera opsional, blokir dan lapor, serta menjaga data pribadi.',
    'Keamanan dan persetujuan dalam chat pribadi 18+.',
    'Percakapan yang nyaman bertumpu pada dua hal sederhana: masing-masing tahu batasnya dan tidak ada yang memaksa langkah berikutnya. Berikut kebiasaan penting di Sigo, dari pesan pertama hingga panggilan bila sama-sama siap.',
    [
      ['Sampaikan batas sejak awal dengan tenang', 'Katakan apa yang kamu cari dan apa yang tidak ingin dibagikan: alamat tepat, tempat kerja, foto pribadi, atau panggilan langsung. Batas yang disampaikan tanpa agresi lebih mudah dihormati; jika diabaikan, tidak perlu terus bernegosiasi.'],
      ['Kamera dan panggilan tetap pilihanmu', 'Panggilan suara dan video hanya dimulai dari obrolan yang sudah ada, bukan dari profil publik. Kamu bisa menolak panggilan, mematikan kamera, atau lanjut menulis tanpa harus menjelaskan. Koin bersifat opsional, dan langganan VIP juga opsional.'],
      ['Blokir, laporkan, dan jaga data', 'Blokir atau laporkan akun langsung dari obrolan begitu ada perilaku yang membuatmu tidak nyaman. Jangan pernah membagikan kode verifikasi, jangan buka tautan pembayaran eksternal, dan simpan foto pribadi hanya untuk orang yang kamu percaya. Tab Jelajahi hanya menampilkan jarak perkiraan.'],
    ],
    [
      'Tentukan batas sebelum muncul tekanan.',
      'Tolak panggilan tanpa merasa perlu memberi alasan.',
      'Gunakan blokir dan lapor sejak tanda bahaya pertama.',
      'Jangan berikan kode verifikasi atau alamat tepat.',
    ],
  ),
  // ------------------------------------------------------------------- Thai
  post(
    'th', 'safety-guide', 'khwam-plod-phai-lae-khwam-yin-yom-nai-kan-chat',
    'ความปลอดภัยและการยินยอมในแชตส่วนตัว 18+',
    'คู่มือความปลอดภัยและการยินยอมสำหรับผู้ใหญ่ใน Sigo: กำหนดขอบเขตตั้งแต่ต้น กล้องเป็นตัวเลือก บล็อกและรายงาน และการดูแลข้อมูลส่วนตัว',
    'ความปลอดภัยและการยินยอมในแชตส่วนตัว 18+',
    'บทสนทนาที่ดีตั้งอยู่บนสองพื้นฐานง่าย ๆ คือ แต่ละคนรู้ขอบเขตของตัวเอง และไม่มีใครบังคับให้ไปต่อ นี่คือแนวปฏิบัติสำคัญใน Sigo ตั้งแต่ข้อความแรกจนถึงการโทรเมื่อทั้งสองฝ่ายพร้อม',
    [
      ['บอกขอบเขตตั้งแต่ต้นอย่างสุภาพ', 'บอกว่าคุณกำลังมองหาอะไรและไม่ต้องการแชร์อะไร เช่น ที่อยู่จริง ที่ทำงาน รูปส่วนตัว หรือการโทรทันที ขอบเขตที่พูดอย่างสงบมักได้รับการเคารพง่ายกว่า และถ้าอีกฝ่ายเพิกเฉยก็ไม่จำเป็นต้องต่อรอง'],
      ['กล้องและการโทรเป็นทางเลือกของคุณ', 'การโทรด้วยเสียงและวิดีโอเริ่มได้จากแชตที่มีอยู่เท่านั้น ไม่ใช่จากโปรไฟล์สาธารณะ คุณปฏิเสธสาย ปิดกล้อง หรือคุยต่อด้วยข้อความโดยไม่ต้องชี้แจงได้ เหรียญเป็นทางเลือก และสมาชิก VIP ก็เป็นทางเลือกเช่นกัน'],
      ['บล็อก รายงาน และดูแลข้อมูล', 'บล็อกหรือรายงานบัญชีจากในแชตทันทีเมื่อรู้สึกไม่สบายใจ อย่าให้รหัสยืนยันตัวตน อย่าเปิดลิงก์ชำระเงินภายนอก และส่งรูปส่วนตัวให้เฉพาะคนที่ไว้ใจ แท็บสำรวจแสดงเพียงระยะทางโดยประมาณ'],
    ],
    [
      'กำหนดขอบเขตก่อนที่จะมีแรงกดดัน',
      'ปฏิเสธสายได้โดยไม่ต้องหาเหตุผล',
      'ใช้บล็อกและรายงานเมื่อเห็นสัญญาณเตือนแรก',
      'ไม่ให้รหัสยืนยันหรือที่อยู่จริงกับใคร',
    ],
  ),
  // --------------------------------------------------------------- Japanese
  post(
    'ja', 'safety-guide', 'anzen-to-doi-no-chat-guide',
    '18+の非公開チャットにおける安全と同意',
    'Sigoで大人が安心して使うための安全・同意ガイド。境界線を早めに伝える、カメラは任意、ブロックと通報、個人情報を守るコツを解説します。',
    '18+の非公開チャットにおける安全と同意。',
    '気持ちのよい会話は二つの基本の上に成り立ちます。お互いが自分の境界線を知っていること、そして誰も次の行動を強要しないことです。最初のメッセージから通話まで、Sigoで役立つ習慣をまとめました。',
    [
      ['境界線は早めに、穏やかに伝える', '何を求めていて、何を共有したくないのかをはっきり伝えましょう。正確な住所、勤務先、個人的な写真、突然の通話などです。落ち着いて示された境界線は尊重されやすく、無視された場合に交渉を続ける必要はありません。'],
      ['カメラと通話はあなたの選択', '音声通話とビデオ通話は公開プロフィールからではなく、既存のチャットからしか始まりません。通話を断る、カメラをオフにする、理由を説明せずに文字で続けることができます。コインは任意で、VIPサブスクリプションも任意です。'],
      ['ブロック・通報・データの保護', '不快な態度があればチャット内からすぐにブロックまたは通報しましょう。認証コードは絶対に渡さず、外部の支払いリンクは開かず、個人的な写真は信頼できる相手にだけ送ってください。「探す」はおおよその距離だけを表示します。'],
    ],
    [
      '圧力を感じる前に境界線を伝えましょう。',
      '理由を述べずに通話を断って構いません。',
      '違和感の段階でブロックと通報を使いましょう。',
      '認証コードや正確な住所は誰にも伝えないでください。',
    ],
  ),
  // ----------------------------------------------------------------- Korean
  post(
    'ko', 'safety-guide', 'anejeon-gwa-dong-ui-chaeting',
    '18+ 비공개 채팅의 안전과 동의',
    'Sigo에서 성인이 안전하게 대화하는 방법: 경계를 일찍 알리기, 카메라 선택, 차단과 신고, 개인정보 보호 요령을 정리한 실용 가이드입니다.',
    '18+ 비공개 채팅의 안전과 동의.',
    '편안한 대화는 두 가지 기초 위에 서 있습니다. 각자 자신의 경계를 알고, 누구도 다음 단계를 강요하지 않는 것입니다. 첫 메시지부터 통화까지 Sigo에서 유용한 습관을 정리했습니다.',
    [
      ['경계는 일찍, 차분하게 알리기', '무엇을 찾고 무엇을 공유하고 싶지 않은지 분명히 말하세요. 정확한 주소, 직장, 개인 사진, 갑작스러운 통화 등입니다. 차분히 표현된 경계는 존중받기 쉽고, 무시된다면 더 협상할 필요가 없습니다.'],
      ['카메라와 통화는 선택입니다', '음성·영상 통화는 공개 프로필이 아니라 이미 열린 채팅에서만 시작됩니다. 통화를 거절하거나 카메라를 끄거나 설명 없이 문자로 계속할 수 있습니다. 코인은 선택 사항이며 VIP 구독도 선택 사항입니다.'],
      ['차단, 신고, 데이터 보호', '불편한 행동이 보이면 채팅에서 바로 차단하거나 신고하세요. 인증 코드를 절대 넘기지 말고, 외부 결제 링크를 열지 말며, 개인 사진은 신뢰하는 사람에게만 보내세요. 둘러보기는 대략적인 거리만 표시합니다.'],
    ],
    [
      '압박이 생기기 전에 경계를 말하세요.',
      '이유를 대지 않고 통화를 거절해도 됩니다.',
      '이상 신호가 보이면 바로 차단과 신고를 사용하세요.',
      '인증 코드와 정확한 주소는 누구에게도 알려주지 마세요.',
    ],
  ),
  // ---------------------------------------------------------------- Chinese
  post(
    'zh', 'safety-guide', 'anquan-yu-tongyi-siliao',
    '18+ 私聊中的安全与同意指南',
    '面向成年人的 Sigo 安全与同意实用指南：尽早说明边界、摄像头可选、屏蔽与举报、保护个人资料，让私密聊天更安心。',
    '18+ 私聊中的安全与同意。',
    '愉快的交流建立在两个简单基础上：双方都清楚自己的边界，也没有人强迫对方进入下一步。从第一条消息到可能的通话，这里整理了在 Sigo 上值得养成的习惯。',
    [
      ['尽早、平静地说明边界', '清楚说出你在寻找什么，以及不想分享什么：详细住址、工作单位、个人照片或立刻通话。平静表达的边界更容易被尊重；如果对方无视，不必继续讨价还价。'],
      ['摄像头和通话由你决定', '语音和视频通话只能从已有聊天中发起，不能从公开资料直接拨打。你可以拒绝通话、关闭摄像头，或不做解释继续文字交流。金币是可选项，VIP 订阅也是可选项。'],
      ['屏蔽、举报与保护资料', '只要对方的行为让你不舒服，就在聊天中屏蔽或举报。不要交出验证码，不要打开外部付款链接，个人照片只发给信任的人。“发现”页面只显示大致距离。'],
    ],
    [
      '在感到压力之前先说明边界。',
      '拒绝通话不需要给出理由。',
      '出现不适信号时及时屏蔽和举报。',
      '不要向任何人透露验证码或详细住址。',
    ],
  ),
  // ------------------------------------------------------------------ Malay
  post(
    'ms', 'safety-guide', 'keselamatan-dan-persetujuan-dalam-sembang',
    'Keselamatan dan persetujuan dalam sembang peribadi 18+',
    'Panduan praktikal keselamatan dan persetujuan untuk dewasa di Sigo: tetapkan batas awal, kamera pilihan, sekat dan lapor, serta jaga data peribadi.',
    'Keselamatan dan persetujuan dalam sembang peribadi 18+.',
    'Perbualan yang selesa berdiri di atas dua asas mudah: setiap orang tahu batas sendiri dan tiada sesiapa memaksa langkah seterusnya. Ini tabiat penting di Sigo, dari mesej pertama hingga panggilan apabila kedua-duanya bersedia.',
    [
      ['Nyatakan batas awal dengan tenang', 'Katakan apa yang kamu cari dan apa yang tidak mahu dikongsi: alamat tepat, tempat kerja, foto peribadi atau panggilan serta-merta. Batas yang disampaikan dengan tenang lebih mudah dihormati; jika diabaikan, tidak perlu terus berunding.'],
      ['Kamera dan panggilan kekal pilihan kamu', 'Panggilan suara dan video hanya bermula dari sembang sedia ada, bukan dari profil awam. Kamu boleh menolak panggilan, mematikan kamera atau terus menulis tanpa perlu memberi alasan. Syiling adalah pilihan, dan langganan VIP juga pilihan.'],
      ['Sekat, lapor dan jaga data', 'Sekat atau lapor akaun terus dari sembang sebaik sahaja tingkah laku membuatkan kamu tidak selesa. Jangan sekali-kali berkongsi kod pengesahan, jangan buka pautan pembayaran luar dan simpan foto peribadi hanya untuk orang yang dipercayai. Tab Terokai hanya memaparkan jarak anggaran.'],
    ],
    [
      'Tetapkan batas sebelum tekanan muncul.',
      'Tolak panggilan tanpa perlu memberi alasan.',
      'Gunakan sekat dan lapor pada tanda bahaya pertama.',
      'Jangan kongsi kod pengesahan atau alamat tepat.',
    ],
  ),
  // ---------------------------------------------------------------- Persian
  post(
    'fa', 'safety-guide', 'amniyat-va-rezayat-dar-chat',
    'امنیت و رضایت در چت خصوصی ۱۸+',
    'راهنمای کاربردی امنیت و رضایت برای بزرگسالان در Sigo: مرزها را زود بگویید، دوربین اختیاری است، مسدود و گزارش کنید و از اطلاعات شخصی محافظت کنید.',
    'امنیت و رضایت در چت خصوصی ۱۸+.',
    'گفتگوی دلپذیر بر دو پایه ساده استوار است: هر کس مرزهای خود را می‌داند و هیچ‌کس برای قدم بعدی فشار نمی‌آورد. این‌ها عادت‌های مهم در Sigo هستند، از اولین پیام تا تماس وقتی هر دو آماده‌اید.',
    [
      ['مرزها را زود و آرام بگویید', 'روشن بگویید دنبال چه هستید و چه چیزی را نمی‌خواهید به اشتراک بگذارید: نشانی دقیق، محل کار، عکس‌های شخصی یا تماس فوری. مرزی که آرام بیان شود آسان‌تر رعایت می‌شود؛ اگر نادیده گرفته شد، لازم نیست چانه بزنید.'],
      ['دوربین و تماس انتخاب شماست', 'تماس صوتی و ویدیویی فقط از چت موجود شروع می‌شود، نه از پروفایل عمومی. می‌توانید تماس را رد کنید، دوربین را خاموش بگذارید یا بدون توضیح به نوشتن ادامه دهید. سکه‌ها اختیاری هستند و اشتراک VIP هم اختیاری است.'],
      ['مسدود کنید، گزارش دهید و از داده‌ها مراقبت کنید', 'هرگاه رفتاری ناخوشایند دیدید همان‌جا در چت مسدود یا گزارش کنید. هرگز کد تأیید را به کسی ندهید، پیوندهای پرداخت بیرونی را باز نکنید و عکس‌های شخصی را فقط برای افراد مورد اعتماد بفرستید. بخش کاوش فقط فاصله تقریبی را نشان می‌دهد.'],
    ],
    [
      'پیش از ایجاد فشار، مرزهای خود را بگویید.',
      'رد کردن تماس نیازی به توضیح ندارد.',
      'در نخستین نشانه ناراحتی مسدود و گزارش کنید.',
      'کد تأیید یا نشانی دقیق را با هیچ‌کس به اشتراک نگذارید.',
    ],
  ),
];
