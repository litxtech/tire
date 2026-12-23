-- Karşılama mesajı (resmî hesap DM'i) artık kazanç/erken erişim vaadi içermiyor.
--
-- Neden: 2026-12-23 ödüllendirme kararı sonrası yeni kullanıcıya ücretsiz coin
-- verilmiyor. Resmî hesabın otomatik karşılama mesajı ise hâlâ
--   * "hesabın erken erişim listesine alındı" (gerçek olmayan bir durum) ve
--   * "kolay kazanç fırsatları" (ödül/gelir vaadi)
-- cümlelerini içeriyor. Canlıda bu mesaj son 30 günde 447 kullanıcıya gitmiş,
-- 2026-12-22 tek günde 99 kez gönderilmiş. Metin, ödül vermeyen ürün akışıyla
-- çeliştiği için dürüst teşvik metniyle değiştirilir.
--
-- Yapılan: public.official_welcome_templates tablosundaki 17 dilin body alanı
-- güncellenir. Başlıklar, tetikleyiciler, gönderim mantığı ve tablo yapısı
-- değişmez; yalnızca metin değişir. Gönderilmiş eski mesajlar düzenlenmez
-- (sohbet geçmişi olduğu gibi kalır), yalnızca bundan sonraki DM'ler yeni metni alır.
--
-- Uygulandı: 2026-12-23 tarihinde kullanıcı onayıyla canlı veritabanına
-- (jcgrzizdcnelaitenczl) uygulandı. 17 satırın updated_at değeri 2026-12-23 ve
-- erken erişim/kazanç ifadesi taraması tüm dillerde boş döndü.
-- Eski metin yedeği: .tmp/welcome-templates-backup-20270228420000.json
-- Gönderim zinciri doğrulandı: official_welcome_on_onboarding() tetikleyicisi
-- send_official_welcome(uuid) çağırıyor ve o fonksiyon şablonları gönderim
-- anında okuyor; yani yeni DM'ler otomatik olarak güncel metni alır.
-- Aynı metin admin panelindeki Resmî Hesap sayfasından da girilebilir
-- (admin/src/pages/Official.tsx); bu dosya toplu ve denetlenebilir yol içindir.

begin;

update public.official_welcome_templates set body = $b$Merhaba! Sigo'ya hoş geldin. Her geçen gün büyüyen yeni bir topluluğuz; senin yerin de burada.

İlk adım çok kolay: profil fotoğrafını ekle, sonra son günlerde aktif olan birine ilk mesajını yaz — mesajlaşmak ücretsiz. Kimlik doğrulamanı tamamladığında profilinde doğrulama rozeti görünür.

İstersen arkadaşlarını da davet et, birlikte sohbet edin. — Sigo Ekibi$b$,
    updated_at = now()
  where locale = 'tr';

update public.official_welcome_templates set body = $b$Hello! Welcome to Sigo. We are a new community growing every day, and your place here is ready.

The first step is simple: add a profile photo, then send the first message to someone who has been active recently — chatting is free. Finish identity verification and a verification badge appears on your profile.

Feel free to invite friends and chat together. — The Sigo Team$b$,
    updated_at = now()
  where locale = 'en';

update public.official_welcome_templates set body = $b$¡Hola! Te damos la bienvenida a Sigo. Somos una comunidad nueva que crece cada día, y ya tienes tu lugar aquí.

El primer paso es sencillo: añade una foto de perfil y escribe el primer mensaje a alguien activo recientemente; chatear es gratis. Completa la verificación de identidad y tu perfil mostrará la insignia de verificación.

Si quieres, invita a tus amigos a chatear juntos. — El equipo de Sigo$b$,
    updated_at = now()
  where locale = 'es';

update public.official_welcome_templates set body = $b$Bonjour ! Bienvenue sur Sigo. Nous sommes une nouvelle communauté qui grandit chaque jour, et tu as déjà ta place ici.

Le premier pas est simple : ajoute une photo de profil, puis écris le premier message à quelqu'un d'actif récemment — discuter est gratuit. Termine la vérification d'identité pour afficher le badge de vérification sur ton profil.

Tu peux aussi inviter tes amis pour discuter ensemble. — L'équipe Sigo$b$,
    updated_at = now()
  where locale = 'fr';

update public.official_welcome_templates set body = $b$Hallo! Willkommen bei Sigo. Wir sind eine neue Community, die jeden Tag wächst — dein Platz ist hier.

Der erste Schritt ist einfach: füge ein Profilfoto hinzu und schreibe jemandem, der in letzter Zeit aktiv war, die erste Nachricht — Chatten ist kostenlos. Schließe die Identitätsverifizierung ab, dann zeigt dein Profil das Verifizierungsabzeichen.

Lade gern auch deine Freunde zum gemeinsamen Chatten ein. — Das Sigo-Team$b$,
    updated_at = now()
  where locale = 'de';

update public.official_welcome_templates set body = $b$Olá! Boas-vindas ao Sigo. Somos uma comunidade nova que cresce todos os dias, e o seu lugar já está aqui.

O primeiro passo é simples: adicione uma foto de perfil e mande a primeira mensagem para alguém que esteve ativo recentemente — conversar é grátis. Conclua a verificação de identidade para que o selo de verificação apareça no seu perfil.

Se quiser, convide seus amigos para conversar juntos. — Equipe Sigo$b$,
    updated_at = now()
  where locale = 'pt';

update public.official_welcome_templates set body = $b$Привет! Добро пожаловать в Sigo. Мы новое сообщество, которое растёт каждый день, и твоё место уже здесь.

Первый шаг прост: добавь фото профиля и напиши первым тому, кто недавно был активен — общение в чате бесплатно. Пройди проверку личности, и на профиле появится значок подтверждения.

Можешь пригласить друзей, чтобы общаться вместе. — Команда Sigo$b$,
    updated_at = now()
  where locale = 'ru';

update public.official_welcome_templates set body = $b$مرحبًا! أهلاً بك في Sigo. نحن مجتمع جديد ينمو كل يوم، وقد حصلت على مكانك هنا.

الخطوة الأولى بسيطة: أضف صورة واضحة لملفك الشخصي، ثم ابدأ أنت بالرسالة الأولى مع شخص كان نشطًا مؤخرًا — فالمحادثات مجانية. وأكمل التحقق من هويتك لتظهر علامة التوثيق في ملفك.

يمكنك أيضًا دعوة أصدقائك للحديث معًا. — فريق Sigo$b$,
    updated_at = now()
  where locale = 'ar';

update public.official_welcome_templates set body = $b$سلام! به Sigo خوش آمدی. ما جامعه‌ای تازه هستیم که هر روز بزرگ‌تر می‌شود و جای تو هم اینجا است.

اولین قدم ساده است: یک عکس پروفایل اضافه کن و به کسی که اخیراً فعال بوده اولین پیام را بفرست — گفت‌وگو رایگان است. احراز هویتت را کامل کن تا نشان تأیید روی پروفایلت دیده شود.

اگر خواستی دوستانت را هم دعوت کن تا با هم گفت‌وگو کنید. — تیم Sigo$b$,
    updated_at = now()
  where locale = 'fa';

update public.official_welcome_templates set body = $b$Kumusta! Maligayang pagdating sa Sigo. Bagong komunidad kami na lumalaki araw-araw — at nasa tamang lugar ka na rito.

Madali lang ang unang hakbang: magdagdag ng larawan sa profile, tapos ikaw na ang unang magsabi ng hello sa sinumang aktibo kamakailan — libre ang chat. Kumpletuhin ang identity verification para lumitaw ang badge nito sa iyong profile.

Maaari mo ring imbitahan ang mga kaibigan para makapag-usap kayo. — Ang Sigo Team$b$,
    updated_at = now()
  where locale = 'fil';

update public.official_welcome_templates set body = $b$Halo! Selamat datang di Sigo. Kami komunitas baru yang tumbuh setiap hari — tempatmu sudah ada di sini.

Langkah pertama mudah: tambahkan foto profil, lalu kirim pesan pertama ke orang yang aktif baru-baru ini — chatting itu gratis. Selesaikan verifikasi identitas agar lencana verifikasi muncul di profilmu.

Silakan undang temanmu juga supaya bisa ngobrol bersama. — Tim Sigo$b$,
    updated_at = now()
  where locale = 'id';

update public.official_welcome_templates set body = $b$你好！欢迎来到 Sigo。我们是一个每天都在成长的新社区，你已经有了自己的位置。

第一步很简单：添加头像，然后主动给最近活跃的人发出第一条消息——聊天是免费的。完成身份验证后，你的资料会显示认证徽章。

也欢迎邀请朋友一起来聊。— Sigo 团队$b$,
    updated_at = now()
  where locale = 'zh';

update public.official_welcome_templates set body = $b$こんにちは！Sigo へようこそ。私たちは日々成長している新しいコミュニティです。あなたの居場所もここにあります。

最初のステップは簡単です。プロフィール写真を設定し、最近アクティブな人にまずメッセージを送ってみましょう。チャットは無料です。本人確認を完了すると、プロフィールに認証バッジが表示されます。

友だちを招待して一緒に話すこともできます。— Sigo チーム$b$,
    updated_at = now()
  where locale = 'ja';

update public.official_welcome_templates set body = $b$안녕하세요! Sigo에 오신 것을 환영합니다. 우리는 매일 성장하는 새로운 커뮤니티이고, 당신의 자리도 여기 있습니다.

첫 단계는 간단합니다. 프로필 사진을 추가하고, 최근 활동한 사람에게 먼저 메시지를 보내 보세요 — 대화는 무료입니다. 본인 인증을 마치면 프로필에 확인 배지가 표시됩니다.

친구를 초대해 함께 대화해도 좋아요. — Sigo 팀$b$,
    updated_at = now()
  where locale = 'ko';

update public.official_welcome_templates set body = $b$नमस्ते! Sigo में आपका स्वागत है। हम एक नया समुदाय हैं जो हर दिन बढ़ रहा है — आपकी जगह भी यहाँ है।

पहला क़दम आसान है: प्रोफ़ाइल फ़ोटो जोड़ें और हाल में सक्रिय रहे व्यक्ति को पहला संदेश भेजें — चैट करना मुफ़्त है। पहचान सत्यापन पूरा करें तो आपके प्रोफ़ाइल में verified बैज दिखेगा।

चाहें तो दोस्तों को भी आमंत्रित करें और साथ में बात करें। — Sigo टीम$b$,
    updated_at = now()
  where locale = 'hi';

update public.official_welcome_templates set body = $b$สวัสดี! ยินดีต้อนรับสู่ Sigo เราคือชุมชนใหม่ที่เติบโตทุกวัน และคุณมีที่นั่งของตัวเองที่นี่แล้ว

ก้าวแรกง่ายมาก: เพิ่มรูปโปรไฟล์ แล้วเป็นคนเริ่มส่งข้อความหาคนที่ใช้งานเมื่อไม่นานนี้ — การแชทฟรี โปรดยืนยันตัวตนให้ครบเพื่อให้เห็นป้ายยืนยันในโปรไฟล์ของคุณ

จะชวนเพื่อนมาใช้พร้อมกันก็ได้ — ทีมงาน Sigo$b$,
    updated_at = now()
  where locale = 'th';

update public.official_welcome_templates set body = $b$Helo! Selamat datang ke Sigo. Kami komuniti baharu yang berkembang setiap hari — dan tempat anda sudah ada di sini.

Langkah pertama mudah: tambahkan gambar profil, kemudian hantar mesej pertama kepada orang yang aktif baru-baru ini — sembang adalah percuma. Selesaikan pengesahan identiti untuk memaparkan lencana pada profil anda.

Anda juga boleh menjemput kawan untuk bersembang bersama. — Pasukan Sigo$b$,
    updated_at = now()
  where locale = 'ms';

commit;

-- Doğrulama (uyguladıktan sonra çalıştırılır):
-- select locale, left(body, 60) as head,
--        body ilike '%kazanç%' or body ilike '%earning%' as still_promises_earnings
--   from public.official_welcome_templates order by locale;
