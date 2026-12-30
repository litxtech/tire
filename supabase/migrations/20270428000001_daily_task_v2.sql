-- 20270428000001_daily_task_v2.sql
-- Günlük görev sisteminin yeni tasarımı (2026-12-29 isteği):
--
--   1. Günün ilk girişi     10 coin   (login_day)
--   2. Günün ilk mesajı      5 coin   (first_message)  — yeni koşul
--   3. Bir story paylaş      5 coin   (story_share)    — yeni koşul
--   4. Yorum yap             5 coin   (feed_comment)   — yeni koşul
--   5. Gönderi beğen         5 coin   (feed_like)      — yeni koşul
--
-- GÜVENİLİR ÖLÇÜM: ilerleme daima sunucudaki gerçek satırlardan sayılır.
-- İstemci "yaptım" dediği için ödül yazılmaz; yeni bir istek veya alan
-- kullanılmaz. Böylece günlük tavan 30 coin'dir ve her görev gerçek bir
-- etkileşim davranışına bağlıdır.
--
-- İSTİSMAR KURALLARI (yeni dalların hepsinde):
--   - mesajlar: kind text/image/video; silinmiş, sistem/hediye/çağrı ve ajans
--     adına gönderilen mesajlar sayılmaz; sohbette senden başka aktif bir
--     katılımcı olmak zorundadır.
--   - hikâyeler: yalnızca status = 'visible' (moderasyondan geçmiş, yayında).
--   - yorumlar: başkasının silinmemiş gönderisine, en az 2 karakterlik metin.
--   - beğeniler: başkasının silinmemiş gönderisi; kendi gönderine dokunmak
--     sayılmaz.
--
-- KAPATILANLAR (canlıdaki mevcut günlük set): günün ilk girişi 5 coin
-- 10 coin'e çıkarılır; e-posta doğrulama 7 coin ve 3 günlük giriş serisi
-- 15 coin satırları kapatılır, çünkü e-posta bir kez doğrulandıktan sonra
-- bile satır günlük olarak yeniden ödül verebiliyordu ve seri koşulu
-- yalnızca "giriş yapmayı" tekrar ödüllendiriyordu. Günlük tasarım artık
-- yalnızca bu beş görevdir; diğer daily satırları active = false yapılır.
-- Satırlar silinmez: admin panelden tekrar açılabilir.
--
-- Haftalık/özel satırlara dokunulmaz; tasks.legacy açılırsa eski liste geri
-- gelir. Mevcut bakiyelere ve geçmiş ödüllerin hiçbirine dokunulmaz.
begin;

-- 1) İlerleme sayacı: canlı tanımın dört yeni dallı hâli.
create or replace function public.task_progress_count(
  p_task public.tasks,
  p_uid uuid,
  p_start timestamptz,
  p_end timestamptz
)
returns integer
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_today date := (now() at time zone 'UTC')::date;
  v_start_date date := (p_start at time zone 'UTC')::date;
  v_end_date date := (p_end at time zone 'UTC')::date;
  v_count integer := 0;
begin
  if p_task.condition_type = 'login_day' then
    select count(*)::int into v_count
    from public.user_activity_days
    where user_id = p_uid and day = v_today;

  elsif p_task.condition_type = 'login_days' then
    select count(*)::int into v_count
    from public.user_activity_days
    where user_id = p_uid and day >= v_start_date and day < v_end_date;

  elsif p_task.condition_type = 'login_streak' then
    select count(*)::int into v_count
    from (
      select day, row_number() over (order by day desc) as rn
      from public.user_activity_days
      where user_id = p_uid and day <= v_today
    ) d
    where d.day = v_today - (d.rn - 1)::int;

  elsif p_task.condition_type = 'profile_complete' then
    select case when
      btrim(coalesce(p.first_name, '')) <> ''
      and btrim(coalesce(p.last_name, '')) <> ''
      and btrim(coalesce(p.bio, '')) <> ''
      and btrim(coalesce(p.avatar_url, '')) <> ''
    then 1 else 0 end
    into v_count
    from public.profiles p
    where p.id = p_uid;

  elsif p_task.condition_type = 'email_verified' then
    select case when u.email_confirmed_at is not null then 1 else 0 end
    into v_count
    from auth.users u
    where u.id = p_uid;

  elsif p_task.condition_type = 'first_call' then
    select case when
      exists (
        select 1 from public.calls c
        where (c.caller_id = p_uid or c.callee_id = p_uid)
          and c.status = 'ended'
          and c.answered_at is not null
          and c.answered_at >= p_start
          and c.answered_at < p_end
      )
      and not exists (
        select 1 from public.calls c
        where (c.caller_id = p_uid or c.callee_id = p_uid)
          and c.answered_at is not null
          and c.answered_at < p_start
      )
    then 1 else 0 end
    into v_count;

  elsif p_task.condition_type = 'profile_views' then
    select count(distinct viewed_id)::int into v_count
    from public.profile_views
    where viewer_id = p_uid
      and created_at >= p_start
      and created_at < p_end;

  elsif p_task.condition_type = 'invite_verified' then
    select count(*)::int into v_count
    from public.invites
    where inviter_id = p_uid
      and campaign_id is null
      and not flagged
      and verified_at is not null
      and verified_at >= p_start
      and verified_at < p_end;

  -- v2 · günün ilk mesajı: gerçekten karşı tarafa ulaşan mesajlar.
  elsif p_task.condition_type = 'first_message' then
    select count(*)::int into v_count
    from public.messages m
    where m.sender_id = p_uid
      and m.created_at >= p_start
      and m.created_at < p_end
      and m.deleted_at is null
      and m.sent_as_agency is null
      and m.kind in ('text', 'image', 'video')
      and exists (
        select 1
        from public.conversation_participants cp
        where cp.conversation_id = m.conversation_id
          and cp.user_id <> p_uid
          and cp.deleted_at is null
          and cp.left_at is null
          and cp.banned_at is null
      );

  -- v2 · hikâye paylaş: moderasyondan geçmiş ve yayındaki hikâyeler.
  elsif p_task.condition_type = 'story_share' then
    select count(*)::int into v_count
    from public.stories s
    where s.user_id = p_uid
      and s.created_at >= p_start
      and s.created_at < p_end
      and s.status = 'visible';

  -- v2 · yorum yap: başkasının gönderine, boş olmayan yorum.
  elsif p_task.condition_type = 'feed_comment' then
    select count(*)::int into v_count
    from public.feed_comments fc
    join public.feed_posts fp on fp.id = fc.post_id
    where fc.user_id = p_uid
      and fc.created_at >= p_start
      and fc.created_at < p_end
      and char_length(btrim(fc.body)) >= 2
      and fp.user_id <> p_uid
      and fp.status <> 'deleted';

  -- v2 · gönderi beğen: kendi gönderine dokunmak sayılmaz.
  elsif p_task.condition_type = 'feed_like' then
    select count(*)::int into v_count
    from public.feed_likes fl
    join public.feed_posts fp on fp.id = fl.post_id
    where fl.user_id = p_uid
      and fl.created_at >= p_start
      and fl.created_at < p_end
      and fp.user_id <> p_uid
      and fp.status <> 'deleted';
  end if;

  return greatest(coalesce(v_count, 0), 0);
end;
$$;

-- 2) Günlük set: beş görev, 17 dilde metin.
update public.tasks
set title = jsonb_build_object(
      'en', 'First login of the day',
      'tr', 'Günün ilk girişi',
      'es', 'Primer acceso del dia',
      'fr', 'Premiere connexion du jour',
      'de', 'Erster Login heute',
      'pt', 'Primeiro acesso do dia',
      'ru', 'Первый вход за день',
      'hi', 'आज की पहली लॉगिन',
      'id', 'Login pertama hari ini',
      'ms', 'Log masuk pertama hari ini',
      'fil', 'Unang pag-login ngayon',
      'ja', '今日の初ログイン',
      'ko', '오늘 첫 로그인',
      'zh', '今日首次登录',
      'th', 'เข้าสู่ระบบครั้งแรกของวัน',
      'ar', 'أول تسجيل دخول اليوم',
      'fa', 'اولین ورود امروز'
    ),
    description = jsonb_build_object(
      'en', 'Open Sigo for the first time today.',
      'tr', 'Uygulamayı bugün ilk kez açtığında ödül hazır.',
      'es', 'Abre Sigo por primera vez hoy.',
      'fr', 'Ouvre Sigo pour la premiere fois aujourd''hui.',
      'de', 'Oeffne Sigo heute zum ersten Mal.',
      'pt', 'Abra o Sigo pela primeira vez hoje.',
      'ru', 'Откройте Sigo впервые сегодня.',
      'hi', 'आज Sigo को पहली बार खोलें।',
      'id', 'Buka Sigo untuk pertama kalinya hari ini.',
      'ms', 'Buka Sigo buat kali pertama hari ini.',
      'fil', 'Buksan ang Sigo sa unang pagkakataon ngayon.',
      'ja', '今日最初に Sigo を開くと獲得できます。',
      'ko', '오늘 처음으로 Sigo를 열면 받을 수 있어요.',
      'zh', '今天第一次打开 Sigo 即可获得。',
      'th', 'เปิดใช้ Sigo ครั้งแรกของวันนี้',
      'ar', 'افتح Sigo لأول مرة اليوم.',
      'fa', 'امروز برای اولین بار Sigo را باز کنید.'
    ),
    reward_coins = 10,
    target_count = 1,
    auto_claim = true,
    active = true,
    sort_order = 10,
    daily_budget_coins = 500,
    segment = 'all',
    icon = 'log-in-outline',
    updated_at = now()
where code = 'daily_login';

insert into public.tasks as t (
  code, task_type, condition_type, title, description,
  target_count, reward_coins, auto_claim, active,
  segment, daily_budget_coins, sort_order, icon
)
values
(
  'daily_first_message', 'daily', 'first_message',
  jsonb_build_object(
    'en', 'First message of the day',
    'tr', 'Günün ilk mesajı',
    'es', 'Primer mensaje del dia',
    'fr', 'Premier message du jour',
    'de', 'Erste Nachricht heute',
    'pt', 'Primeira mensagem do dia',
    'ru', 'Первое сообщение за день',
    'hi', 'आज का पहला संदेश',
    'id', 'Pesan pertama hari ini',
    'ms', 'Mesej pertama hari ini',
    'fil', 'Unang mensahe ngayon',
    'ja', '今日の最初のメッセージ',
    'ko', '오늘 첫 메시지',
    'zh', '今日第一条消息',
    'th', 'ข้อความแรกของวัน',
    'ar', 'أول رسالة اليوم',
    'fa', 'اولین پیام امروز'
  ),
  jsonb_build_object(
    'en', 'Send a real message to someone today.',
    'tr', 'Bugün birine gerçek bir mesaj gönder.',
    'es', 'Envia hoy un mensaje real a alguien.',
    'fr', 'Envoie aujourd''hui un vrai message a quelqu''un.',
    'de', 'Sende heute eine echte Nachricht an jemanden.',
    'pt', 'Envie hoje uma mensagem real para alguem.',
    'ru', 'Отправьте сегодня настоящее сообщение кому-нибудь.',
    'hi', 'आज किसी को असली संदेश भेजें।',
    'id', 'Kirim pesan nyata kepada seseorang hari ini.',
    'ms', 'Hantar mesej sebenar kepada sesiapa hari ini.',
    'fil', 'Magpadala ng tunay na mensahe ngayon.',
    'ja', '今日だれかに実際のメッセージを送りましょう。',
    'ko', '오늘 누군가에게 진짜 메시지를 보내보세요.',
    'zh', '今天给某人发一条真实消息。',
    'th', 'ส่งข้อความจริงหาใครสักคนในวันนี้',
    'ar', 'أرسل رسالة حقيقية لشخص ما اليوم.',
    'fa', 'امروز به کسی یک پیام واقعی بفرستید.'
  ),
  1, 5, true, true, 'all', 500, 20, 'chatbubble-ellipses-outline'
),
(
  'daily_story', 'daily', 'story_share',
  jsonb_build_object(
    'en', 'Share a story',
    'tr', 'Bir story paylaş',
    'es', 'Comparte una historia',
    'fr', 'Partage une story',
    'de', 'Teile eine Story',
    'pt', 'Compartilhe um story',
    'ru', 'Поделитесь историей',
    'hi', 'एक स्टोरी शेयर करें',
    'id', 'Bagikan sebuah story',
    'ms', 'Kongsi sebuah cerita',
    'fil', 'Mag-share ng story',
    'ja', 'ストーリーを投稿する',
    'ko', '스토리 올리기',
    'zh', '发布一条快拍',
    'th', 'แชร์หนึ่งสตอรี่',
    'ar', 'شارك قصة',
    'fa', 'یک استوری منتشر کنید'
  ),
  jsonb_build_object(
    'en', 'Publish one story that goes live today.',
    'tr', 'Bugün yayına giren bir hikâye paylaş.',
    'es', 'Publica una historia que entre hoy.',
    'fr', 'Publie une story en ligne aujourd''hui.',
    'de', 'Veröffentliche heute eine Story.',
    'pt', 'Publique um story que vá ao ar hoje.',
    'ru', 'Опубликуйте историю, которая выйдет сегодня.',
    'hi', 'आज प्रकाशित होने वाली एक स्टोरी शेयर करें।',
    'id', 'Terbitkan satu story yang tayang hari ini.',
    'ms', 'Siarkan satu cerita yang tayang hari ini.',
    'fil', 'Mag-post ng isang story na live ngayon.',
    'ja', '今日公開されるストーリーを1件投稿しましょう。',
    'ko', '오늘 게시되는 스토리를 하나 올려보세요.',
    'zh', '发布一条今天上线的快拍。',
    'th', 'เผยแพร่สตอรี่หนึ่งเรื่องที่ออกวันนี้',
    'ar', 'انشر قصة تظهر اليوم.',
    'fa', 'یک استوری منتشر کنید که امروز نمایش داده شود.'
  ),
  1, 5, true, true, 'all', 500, 30, 'film-outline'
),
(
  'daily_comment', 'daily', 'feed_comment',
  jsonb_build_object(
    'en', 'Leave a comment',
    'tr', 'Yorum yap',
    'es', 'Deja un comentario',
    'fr', 'Laisse un commentaire',
    'de', 'Hinterlasse einen Kommentar',
    'pt', 'Deixe um comentario',
    'ru', 'Оставьте комментарий',
    'hi', 'टिप्पणी करें',
    'id', 'Tulis sebuah komentar',
    'ms', 'Tinggalkan satu komen',
    'fil', 'Mag-iwan ng komento',
    'ja', 'コメントを書く',
    'ko', '댓글 남기기',
    'zh', '发表一条评论',
    'th', 'เขียนหนึ่งคอมเมนต์',
    'ar', 'اكتب تعليقًا',
    'fa', 'یک نظر بنویسید'
  ),
  jsonb_build_object(
    'en', 'Comment on someone else''s post.',
    'tr', 'Başkasının gönderine yorum yaz.',
    'es', 'Comenta la publicacion de otra persona.',
    'fr', 'Commente la publication de quelqu''un d''autre.',
    'de', 'Kommentiere den Beitrag einer anderen Person.',
    'pt', 'Comente a publicacao de outra pessoa.',
    'ru', 'Прокомментируйте чужой пост.',
    'hi', 'किसी और की पोस्ट पर टिप्पणी लिखें.',
    'id', 'Komentari postingan orang lain.',
    'ms', 'Beri komen pada hantaran orang lain.',
    'fil', 'Magkomento sa post ng iba.',
    'ja', '他人の投稿にコメントしましょう。',
    'ko', '다른 사람의 게시물에 댓글을 남겨보세요.',
    'zh', '评论他人的帖子。',
    'th', 'คอมเมนต์โพสต์ของผู้อื่น',
    'ar', 'علّق على منشور شخص آخر.',
    'fa', 'زیر پست یک نفر دیگر نظر بنویسید.'
  ),
  1, 5, true, true, 'all', 500, 40, 'chatbox-ellipses-outline'
),
(
  'daily_like', 'daily', 'feed_like',
  jsonb_build_object(
    'en', 'Like a post',
    'tr', 'Gönderi beğen',
    'es', 'Da me gusta a una publicacion',
    'fr', 'Aime une publication',
    'de', 'Like einen Beitrag',
    'pt', 'Curta uma publicacao',
    'ru', 'Поставьте лайк посту',
    'hi', 'पोस्ट पसंद करें',
    'id', 'Sukai sebuah postingan',
    'ms', 'Suka satu hantaran',
    'fil', 'Mag-like ng post',
    'ja', '投稿にいいねする',
    'ko', '게시물 좋아요',
    'zh', '给帖子点赞',
    'th', 'กดไลก์หนึ่งโพสต์',
    'ar', 'أعجب بمنشور',
    'fa', 'یک پست را لایک کنید'
  ),
  jsonb_build_object(
    'en', 'Like someone else''s post in the feed.',
    'tr', 'Akışta başkasının gönderisini beğen.',
    'es', 'Dale me gusta a la publicacion de otra persona.',
    'fr', 'Aime la publication de quelqu''un d''autre dans le fil.',
    'de', 'Like den Beitrag einer anderen Person im Feed.',
    'pt', 'Curta a publicacao de outra pessoa no feed.',
    'ru', 'Поставьте лайк чужому посту в ленте.',
    'hi', 'फ़ीड में किसी और की पोस्ट को लाइक करें.',
    'id', 'Sukai postingan orang lain di umpan.',
    'ms', 'Suka hantaran orang lain dalam suapan.',
    'fil', 'Mag-like ng post ng iba sa feed.',
    'ja', 'フィードで他人の投稿にいいねしましょう。',
    'ko', '피드에서 다른 사람의 게시물에 좋아요를 눌러보세요.',
    'zh', '在动态中给他人帖子点赞。',
    'th', 'กดไลก์โพสต์ของผู้อื่นในฟีด',
    'ar', 'أعجب بمنشور لشخص آخر في الخلاصة.',
    'fa', 'پست یک نفر دیگر را در فید لایک کنید.'
  ),
  1, 5, true, true, 'all', 500, 50, 'heart-outline'
)
on conflict (code) do update
set task_type = excluded.task_type,
    condition_type = excluded.condition_type,
    title = excluded.title,
    description = excluded.description,
    target_count = excluded.target_count,
    reward_coins = excluded.reward_coins,
    auto_claim = excluded.auto_claim,
    active = excluded.active,
    segment = excluded.segment,
    daily_budget_coins = excluded.daily_budget_coins,
    sort_order = excluded.sort_order,
    icon = excluded.icon,
    updated_at = now();

-- 3) Eski günlük satırlar kapatılır (silinmez, admin panelde tekrar açılabilir).
update public.tasks
set active = false, updated_at = now()
where task_type = 'daily'
  and code not in ('daily_login', 'daily_first_message', 'daily_story', 'daily_comment', 'daily_like')
  and active;

-- 4) Özellik bayrakları: görev ekranı + profil kısayolu yeniden açık.
do $$
declare
  v_admin constant uuid := '75e65104-52d6-45b5-800e-fbf30162a190';
begin
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_admin, 'role', 'authenticated')::text,
    true
  );

  perform public.admin_set_feature_control('tasks.screen', true);
  perform public.admin_set_feature_control('profile.tasks', true);
end $$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270428000001', 'daily_task_v2')
on conflict (version) do update set name = excluded.name;

notify pgrst, 'reload schema';

commit;
