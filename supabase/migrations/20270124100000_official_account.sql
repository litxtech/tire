-- ---------------------------------------------------------------------------
-- Resmî Sigo hesabı ve karşılama şablonları.
--
-- Uygulamaya yeni katılan her kullanıcıya, kendi hesap dilinde bir karşılama
-- mesajı ve sistem bildirimi gönderilir. Mesajlar `sigo` adlı resmî hesaptan
-- gelir; hesap normal bir profildir (avatar, ad, biyografi, ülke) ve yönetici
-- panelinden bu hesapla manuel mesaj gönderilebilir.
--
-- Bu migration yalnızca tabloları, şablonları ve resmî hesabı oluşturur.
-- Mesaj gönderim mantığı ve tetikleyiciler bir sonraki migration'dadır; böylece
-- hesap hazırlanırken karşılama tetikleyicisi henüz yoktur.
--
-- Gelir iddiaları: karşılama metni "kazanç garantisi" vermez; kazanç
-- fırsatlarının etkinliğe ve topluluğun büyümesine bağlı olduğunu açıkça
-- belirtir. Bu, mağaza politikaları ve dürüstlük ilkesi gereğidir.
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- Resmî hesap kaydı: profil UUID'sini tür adıyla eşler.
-- ---------------------------------------------------------------------------
create table if not exists public.official_accounts (
  kind text primary key check (kind ~ '^[a-z_]{3,32}$'),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  created_at timestamptz not null default now()
);

comment on table public.official_accounts is
  'Resmî (sistem) hesapların profil UUID eşlemesi. Uygulamaya doğrudan açılmaz.';

alter table public.official_accounts enable row level security;
revoke all on public.official_accounts from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Karşılama şablonları: 17 destekli dilde başlık + gövde.
-- Gövde `{name}` yer tutucusu içerebilir; gönderimde ilk ad ile değiştirilir.
-- ---------------------------------------------------------------------------
create table if not exists public.official_welcome_templates (
  locale text primary key,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  updated_at timestamptz not null default now()
);

comment on table public.official_welcome_templates is
  'Yeni kullanıcıya gönderilecek dilli karşılama mesajı ve bildirim başlığı.';

alter table public.official_welcome_templates enable row level security;
revoke all on public.official_welcome_templates from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Gönderim kaydı: karşılama tekilliği ve yönetici gönderimleri.
-- Karşılama için (hedef, şablon) tekildir; aynı kullanıcıya ikinci kez
-- karşılama yazılmaz (tetikleyici tekrar çalışsa bile).
-- ---------------------------------------------------------------------------
create table if not exists public.official_message_log (
  id uuid primary key default gen_random_uuid(),
  message_id uuid unique references public.messages (id) on delete set null,
  target_user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('welcome', 'manual')),
  template text,
  sent_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists official_message_log_target_idx
  on public.official_message_log (target_user_id, created_at desc);

create index if not exists official_message_log_created_idx
  on public.official_message_log (created_at desc);

create unique index if not exists official_message_log_welcome_uidx
  on public.official_message_log (target_user_id, template)
  where kind = 'welcome';

comment on table public.official_message_log is
  'Resmî hesaptan gönderilen karşılama ve manuel mesajların denetim kaydı.';

alter table public.official_message_log enable row level security;
revoke all on public.official_message_log from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Resmî hesabın kendisi.
--
-- auth.users satırı doğrudan eklenir; mevcut `handle_new_user` tetikleyicisi
-- sağlayıcı 'sigo' olduğu için kilitli bir profil açar (user_xxx, onboarding
-- kapalı). Aşağıdaki upsert'ler bu profili resmî hesaba dönüştürür.
-- Sabit UUID, uygulama ve testlerde hesabı tanımlamayı kolaylaştırır.
-- ---------------------------------------------------------------------------
insert into auth.users (
  id, email, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at
)
values (
  '5160c0de-0000-4000-8000-000000000001'::uuid,
  'sigo@sigochat.com',
  now(),
  jsonb_build_object('provider', 'sigo', 'providers', jsonb_build_array('sigo')),
  '{}'::jsonb,
  now(),
  now()
)
on conflict (id) do nothing;

-- handle_new_user'ın açtığı satırı resmî profile çevirir; yoksa oluşturur.
insert into public.profiles (
  id, username, first_name, last_name, bio, avatar_url, country_code, discoverable
)
values (
  '5160c0de-0000-4000-8000-000000000001'::uuid,
  'sigo',
  'Sigo',
  'Official',
  'Resmî Sigo hesabı · Official Sigo account',
  'https://sigochat.com/assets/apple-touch-icon.png',
  'TR',
  false
)
on conflict (id) do update
  set username = excluded.username,
      first_name = excluded.first_name,
      last_name = excluded.last_name,
      bio = excluded.bio,
      avatar_url = excluded.avatar_url,
      country_code = excluded.country_code,
      discoverable = excluded.discoverable,
      updated_at = now();

insert into public.profiles_private (
  user_id, birth_date, language, role, status, onboarding_completed
)
values (
  '5160c0de-0000-4000-8000-000000000001'::uuid,
  '1990-01-01'::date,
  'tr',
  'user',
  'active',
  true
)
on conflict (user_id) do update
  set birth_date = excluded.birth_date,
      language = excluded.language,
      role = excluded.role,
      status = excluded.status,
      onboarding_completed = true,
      updated_at = now();

insert into public.official_accounts (kind, user_id, display_name)
values ('sigo', '5160c0de-0000-4000-8000-000000000001'::uuid, 'Sigo')
on conflict (kind) do update
  set user_id = excluded.user_id,
      display_name = excluded.display_name;

-- auth.users insert'i `notify_admin_new_account` tetikleyicisini çalıştırır ve
-- tüm yöneticilere "@user_x kayıt oldu" bildirimi yazar. Resmî hesap kurulumu
-- bir kullanıcı kaydı değildir; bu yan etki aynı işlem içinde temizlenir ki
-- push kuyruğuna da düşmesin.
delete from public.notifications n
 where n.kind = 'system'
   and n.data ->> 'source' = 'admin_alert'
   and n.data ->> 'event' = 'registered'
   and n.data ->> 'user_id' = '5160c0de-0000-4000-8000-000000000001';

delete from public.push_queue q
 where q.dedupe_key like
   'admin_alert:registered:5160c0de-0000-4000-8000-000000000001:%';

-- ---------------------------------------------------------------------------
-- Karşılama şablonları (17 dil). Metinler:
--   * yeni ve büyüyen topluluk vurgusu
--   * hesabın işaretlendiği / erken erişim listesine alındığı bilgisi
--   * yeni özellikler ve kolay kazanç fırsatlarının önce paylaşılacağı
--   * arkadaş daveti ve birlikte kazanma çağrısı
--   * kazanç garantisi verilmediğine dair açık cümle
-- ---------------------------------------------------------------------------
insert into public.official_welcome_templates (locale, title, body)
values
  (
    'tr',
    $t$Sigo'ya hoş geldin$t$,
    $b$Merhaba! Sigo'ya hoş geldin. Her geçen gün büyüyen yeni bir topluluğuz; sen de artık yerini aldın ve hesabın sistemimiz tarafından işaretlenerek erken erişim listesine eklendi.

Yakında yeni özellikleri ve kolay kazanç fırsatlarını ilk seninle paylaşacağız. Şimdilik arkadaşlarını Sigo'ya davet et: birlikte keşfedin, birlikte kazanın. Kazanç fırsatları etkinliğine ve topluluğun büyümesine göre artar; bu mesaj bir kazanç garantisi değildir.

Seni aramızda görmek güzel. — Sigo Ekibi$b$
  ),
  (
    'en',
    $t$Welcome to Sigo$t$,
    $b$Hello! Welcome to Sigo. We are a new community growing every day — you have taken your place here, and your account has been marked and added to our early-access list.

Soon we will share new features and easy earning opportunities with you first. For now, invite your friends to Sigo: explore together and earn together. Earning opportunities grow with your activity and the community; this message is not a guarantee of earnings.

Glad to have you with us. — The Sigo Team$b$
  ),
  (
    'es',
    $t$Bienvenido a Sigo$t$,
    $b$¡Hola! Te damos la bienvenida a Sigo. Somos una comunidad nueva que crece cada día: ya has ocupado tu lugar y tu cuenta ha sido marcada y añadida a nuestra lista de acceso anticipado.

Pronto compartiremos contigo, antes que con nadie, nuevas funciones y oportunidades sencillas de ganar. Por ahora, invita a tus amigos a Sigo: explorad juntos y ganad juntos. Las oportunidades de ganar aumentan con tu actividad y el crecimiento de la comunidad; este mensaje no garantiza ganancias.

Nos alegra tenerte con nosotros. — El equipo de Sigo$b$
  ),
  (
    'fr',
    $t$Bienvenue sur Sigo$t$,
    $b$Bonjour ! Bienvenue sur Sigo. Nous sommes une nouvelle communauté qui grandit chaque jour : tu as désormais ta place et ton compte a été repéré et ajouté à notre liste d'accès anticipé.

Bientôt, nous te présenterons en priorité de nouvelles fonctionnalités et des opportunités de gains faciles. Pour l'instant, invite tes amis sur Sigo : explorez ensemble, gagnez ensemble. Les opportunités de gains augmentent avec ton activité et la croissance de la communauté ; ce message ne constitue pas une garantie de gains.

Ravi de t'avoir parmi nous. — L'équipe Sigo$b$
  ),
  (
    'de',
    $t$Willkommen bei Sigo$t$,
    $b$Hallo! Willkommen bei Sigo. Wir sind eine neue Community, die jeden Tag wächst – du hast deinen Platz gefunden, und dein Konto wurde markiert und in unsere Early-Access-Liste aufgenommen.

Bald zeigen wir dir neue Funktionen und einfache Verdienstmöglichkeiten zuerst. Lade jetzt deine Freunde zu Sigo ein: entdeckt gemeinsam, verdient gemeinsam. Verdienstmöglichkeiten wachsen mit deiner Aktivität und dem Wachstum der Community; diese Nachricht ist keine Verdienstgarantie.

Schön, dass du dabei bist. — Das Sigo-Team$b$
  ),
  (
    'pt',
    $t$Boas-vindas ao Sigo$t$,
    $b$Olá! Boas-vindas ao Sigo. Somos uma comunidade nova que cresce todos os dias: você já garantiu o seu lugar e a sua conta foi marcada e adicionada à nossa lista de acesso antecipado.

Em breve, compartilharemos com você, em primeira mão, novos recursos e oportunidades fáceis de ganhar. Por enquanto, convide seus amigos para o Sigo: explorem juntos e ganhem juntos. As oportunidades de ganho aumentam com a sua atividade e o crescimento da comunidade; esta mensagem não é uma garantia de ganhos.

Que bom ter você com a gente. — Equipe Sigo$b$
  ),
  (
    'ru',
    $t$Добро пожаловать в Sigo$t$,
    $b$Привет! Добро пожаловать в Sigo. Мы новое сообщество, которое растёт каждый день: ты уже занял своё место, а твой аккаунт отмечен и добавлен в список раннего доступа.

Скоро мы первыми поделимся с тобой новыми функциями и простыми возможностями заработка. А пока приглашай друзей в Sigo: исследуйте и зарабатывайте вместе. Возможности заработка растут с твоей активностью и ростом сообщества; это сообщение не является гарантией дохода.

Рады видеть тебя с нами. — Команда Sigo$b$
  ),
  (
    'ar',
    $t$أهلاً بك في Sigo$t$,
    $b$مرحبًا! أهلاً بك في Sigo. نحن مجتمع جديد ينمو كل يوم، وقد أخذت مكانك فيه، وتم تمييز حسابك وإضافته إلى قائمة الوصول المبكر.

قريبًا سنشاركك أولًا الميزات الجديدة وفرص الكسب السهلة. الآن، ادعُ أصدقاءك إلى Sigo: استكشفوا واكسبوا معًا. تزداد فرص الكسب مع نشاطك ونمو المجتمع؛ هذه الرسالة ليست ضمانًا للأرباح.

يسعدنا انضمامك إلينا. — فريق Sigo$b$
  ),
  (
    'fa',
    $t$به Sigo خوش آمدی$t$,
    $b$سلام! به Sigo خوش آمدی. ما جامعه‌ای تازه هستیم که هر روز رشد می‌کند؛ تو جای خودت را گرفته‌ای و حساب تو علامت‌گذاری و به فهرست دسترسی زودهنگام اضافه شده است.

به‌زودی ویژگی‌های جدید و فرصت‌های آسان کسب درآمد را اول با تو به اشتراک می‌گذاریم. فعلاً دوستانت را به Sigo دعوت کن: با هم کشف کنید و با هم درآمد داشته باشید. فرصت‌های درآمد با فعالیت تو و رشد جامعه بیشتر می‌شود؛ این پیام تضمین درآمد نیست.

خوشحالیم که با ما هستی. — تیم Sigo$b$
  ),
  (
    'hi',
    $t$Sigo में आपका स्वागत है$t$,
    $b$नमस्ते! Sigo में आपका स्वागत है। हम एक नया समुदाय हैं जो हर दिन बढ़ रहा है — आपने अपनी जगह बना ली है और आपका खाता चिह्नित करके हमारी अर्ली-एक्सेस सूची में जोड़ दिया गया है।

जल्द ही हम नई सुविधाएँ और आसान कमाई के अवसर सबसे पहले आपके साथ साझा करेंगे। अभी अपने दोस्तों को Sigo पर आमंत्रित करें: साथ में खोजें, साथ में कमाएँ। कमाई के अवसर आपकी गतिविधि और समुदाय के विकास के साथ बढ़ते हैं; यह संदेश कमाई की गारंटी नहीं है।

आपका साथ पाकर खुशी हुई। — Sigo टीम$b$
  ),
  (
    'id',
    $t$Selamat datang di Sigo$t$,
    $b$Halo! Selamat datang di Sigo. Kami komunitas baru yang tumbuh setiap hari — kamu sudah menempati tempatmu, dan akunmu telah ditandai serta ditambahkan ke daftar akses awal kami.

Segera kami akan membagikan fitur baru dan peluang penghasilan mudah lebih dulu kepadamu. Untuk sekarang, undang teman-temanmu ke Sigo: jelajahi dan hasilkan bersama. Peluang penghasilan tumbuh seiring aktivitasmu dan pertumbuhan komunitas; pesan ini bukan jaminan penghasilan.

Senang kamu bergabung. — Tim Sigo$b$
  ),
  (
    'ms',
    $t$Selamat datang ke Sigo$t$,
    $b$Helo! Selamat datang ke Sigo. Kami komuniti baharu yang berkembang setiap hari — anda sudah mengambil tempat anda, dan akaun anda telah ditanda serta ditambah ke senarai akses awal kami.

Tidak lama lagi kami akan berkongsi ciri baharu dan peluang pendapatan mudah dengan anda dahulu. Buat masa ini, jemput rakan anda ke Sigo: teroka dan jana bersama. Peluang pendapatan meningkat dengan aktiviti anda dan pertumbuhan komuniti; mesej ini bukan jaminan pendapatan.

Gembira anda bersama kami. — Pasukan Sigo$b$
  ),
  (
    'fil',
    $t$Maligayang pagdating sa Sigo$t$,
    $b$Kumusta! Maligayang pagdating sa Sigo. Bagong komunidad kami na lumalaki araw-araw — may lugar ka na rito, at ang account mo ay minarkahan at idinagdag sa aming early-access list.

Malapit na naming ibahagi sa iyo nang una ang mga bagong feature at madaling pagkakataon kumita. Sa ngayon, anyayahan ang mga kaibigan mo sa Sigo: mag-explore at kumita nang sama-sama. Lumalaki ang mga pagkakataon kumita kasabay ng aktibidad mo at paglago ng komunidad; ang mensaheng ito ay hindi garantiya ng kita.

Natutuwa kaming kasama ka namin. — Sigo Team$b$
  ),
  (
    'ja',
    $t$Sigo へようこそ$t$,
    $b$こんにちは！Sigo へようこそ。私たちは日々成長している新しいコミュニティです。あなたの居場所はもうここにあり、アカウントはマークされ、アーリーアクセスリストに追加されました。

まもなく、新機能や簡単に稼げる機会を誰よりも先にお届けします。今は友だちを Sigo に招待して、一緒に探検し、一緒に稼ぎましょう。稼げる機会はあなたの活動とコミュニティの成長に応じて増えます。このメッセージは収益を保証するものではありません。

一緒にいられてうれしいです。 — Sigo チーム$b$
  ),
  (
    'ko',
    $t$Sigo에 오신 것을 환영합니다$t$,
    $b$안녕하세요! Sigo에 오신 것을 환영합니다. 우리는 매일 성장하는 새로운 커뮤니티이며, 당신은 이미 자리를 잡았고 계정은 표시되어 얼리 액세스 목록에 추가되었습니다.

곧 새로운 기능과 쉬운 수익 기회를 가장 먼저 알려 드리겠습니다. 지금은 친구를 Sigo에 초대해 함께 탐험하고 함께 수익을 만들어 보세요. 수익 기회는 활동과 커뮤니티 성장에 따라 늘어나며, 이 메시지는 수익 보장이 아닙니다.

함께하게 되어 기쁩니다. — Sigo 팀$b$
  ),
  (
    'zh',
    $t$欢迎来到 Sigo$t$,
    $b$你好！欢迎来到 Sigo。我们是一个每天都在成长的新社区——你已经占有一席之地，你的账户已被标记并加入我们的抢先体验名单。

很快我们会第一时间与你分享新功能和轻松的赚取机会。现在，邀请你的朋友加入 Sigo：一起探索，一起赚取。赚取机会会随着你的活跃度和社区成长而增加；此消息不构成收益保证。

很高兴你加入我们。—— Sigo 团队$b$
  ),
  (
    'th',
    $t$ยินดีต้อนรับสู่ Sigo$t$,
    $b$สวัสดี! ยินดีต้อนรับสู่ Sigo เราคือชุมชนใหม่ที่เติบโตทุกวัน คุณมีที่ของคุณแล้ว และบัญชีของคุณถูกทำเครื่องหมายและเพิ่มในรายการเข้าถึงก่อนใคร

เร็ว ๆ นี้ เราจะแบ่งปันฟีเจอร์ใหม่และโอกาสสร้างรายได้ง่าย ๆ ให้คุณก่อนใคร ตอนนี้ชวนเพื่อนมาที่ Sigo: สำรวจและสร้างรายได้ไปด้วยกัน โอกาสสร้างรายได้จะเพิ่มขึ้นตามกิจกรรมของคุณและการเติบโตของชุมชน ข้อความนี้ไม่ใช่การรับประกันรายได้

ดีใจที่มีคุณอยู่กับเรา — ทีม Sigo$b$
  )
on conflict (locale) do update
  set title = excluded.title,
      body = excluded.body,
      updated_at = now();

commit;
