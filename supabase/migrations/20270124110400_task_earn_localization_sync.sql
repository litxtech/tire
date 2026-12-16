begin;

-- ---------------------------------------------------------------------------
-- 1) task_localizations -> tasks jsonb senkronu
--    Yönetici paneli çevirileri task_localizations'a yazar; uygulama ise
--    tasks.title/description/instructions/cta_label/share_text jsonb alanlarını
--    okur. Bu tetikleyici iki kaynağı tek yönlü olarak birleştirir.
-- ---------------------------------------------------------------------------

create or replace function public.task_localizations_sync_task()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.tasks t
  set title = case
        when new.title is not null
          then coalesce(t.title, '{}'::jsonb) || jsonb_build_object(new.language, new.title)
        else t.title
      end,
      description = case
        when coalesce(new.description, new.short_description) is not null
          then coalesce(t.description, '{}'::jsonb)
            || jsonb_build_object(new.language, coalesce(new.description, new.short_description))
        else t.description
      end,
      instructions = case
        when new.instructions is not null
          then coalesce(t.instructions, '{}'::jsonb) || jsonb_build_object(new.language, new.instructions)
        else t.instructions
      end,
      cta_label = case
        when new.cta_label is not null
          then coalesce(t.cta_label, '{}'::jsonb) || jsonb_build_object(new.language, new.cta_label)
        else t.cta_label
      end,
      share_text = case
        when new.share_text is not null
          then coalesce(t.share_text, '{}'::jsonb) || jsonb_build_object(new.language, new.share_text)
        else t.share_text
      end,
      updated_at = now()
  where t.id = new.task_id;
  return new;
end;
$$;

drop trigger if exists task_localizations_sync_task on public.task_localizations;
create trigger task_localizations_sync_task
after insert or update on public.task_localizations
for each row execute function public.task_localizations_sync_task();

-- Mevcut çeviri kayıtlarını tek seferde tasks jsonb alanlarına işle
update public.tasks t
set title = coalesce(t.title, '{}'::jsonb) || coalesce(agg.title, '{}'::jsonb),
    description = coalesce(t.description, '{}'::jsonb) || coalesce(agg.description, '{}'::jsonb),
    instructions = coalesce(t.instructions, '{}'::jsonb) || coalesce(agg.instructions, '{}'::jsonb),
    cta_label = coalesce(t.cta_label, '{}'::jsonb) || coalesce(agg.cta_label, '{}'::jsonb),
    share_text = coalesce(t.share_text, '{}'::jsonb) || coalesce(agg.share_text, '{}'::jsonb),
    updated_at = now()
from (
  select task_id,
         jsonb_object_agg(language, title) filter (where title is not null) as title,
         jsonb_object_agg(language, coalesce(description, short_description))
           filter (where coalesce(description, short_description) is not null) as description,
         jsonb_object_agg(language, instructions) filter (where instructions is not null) as instructions,
         jsonb_object_agg(language, cta_label) filter (where cta_label is not null) as cta_label,
         jsonb_object_agg(language, share_text) filter (where share_text is not null) as share_text
  from public.task_localizations
  group by task_id
) agg
where agg.task_id = t.id;

-- ---------------------------------------------------------------------------
-- 2) Yeni/aktif görev bildirimi (task_available)
-- ---------------------------------------------------------------------------

create or replace function public.tasks_notify_available()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_task public.tasks := new;
begin
  if v_task.active is not true
     or v_task.archived_at is not null
     or v_task.earn_category is null
     or coalesce(v_task.reward_coins, 0) <= 0
     or (v_task.starts_at is not null and v_task.starts_at > now())
     or (v_task.ends_at is not null and v_task.ends_at <= now()) then
    return new;
  end if;

  -- Yalnızca pasiften aktife geçişte veya ilk yayında bildir
  if tg_op = 'UPDATE' and old.active is true and old.archived_at is null then
    return new;
  end if;

  insert into public.task_notifications (user_id, kind, payload, dedupe_key)
  select p.id,
         'task_available',
         jsonb_build_object(
           'task_id', v_task.id,
           'title', v_task.title,
           'coins', v_task.reward_coins,
           'deep_link', '/task/' || v_task.id::text
         ),
         'task_available:' || v_task.id::text || ':' || p.id::text
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  where pp.status = 'active'
    and (
      v_task.language_codes is null
      or coalesce(array_length(v_task.language_codes, 1), 0) = 0
      or pp.language = any(v_task.language_codes)
    )
    and (
      v_task.country_codes is null
      or coalesce(array_length(v_task.country_codes, 1), 0) = 0
      or upper(coalesce(p.country_code, '')) = any(v_task.country_codes)
    )
  limit 5000
  on conflict (dedupe_key) do nothing;

  return new;
end;
$$;

drop trigger if exists tasks_notify_available on public.tasks;
create trigger tasks_notify_available
after insert or update of active, archived_at, earn_category on public.tasks
for each row execute function public.tasks_notify_available();

-- ---------------------------------------------------------------------------
-- 3) Instagram görevi için resmî tanıtım görseli
-- ---------------------------------------------------------------------------

update public.tasks
set image_url = 'https://sigochat.com/assets/og-sigo.jpg',
    updated_at = now()
where code = 'earn_instagram_story'
  and (image_url is null or btrim(image_url) = '');

-- ---------------------------------------------------------------------------
-- 3b) Yönetici düzenlemesi diğer dilleri silmesin (jsonb birleştirme)
-- ---------------------------------------------------------------------------

create or replace function public.admin_upsert_task_earn_task(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
  v_id uuid := nullif(v_payload ->> 'id', '')::uuid;
  v_code text := lower(btrim(coalesce(v_payload ->> 'code', '')));
  v_before jsonb;
  v_task public.tasks;
  v_rules jsonb;
  v_loc jsonb;
  v_evidence_kinds text[];
  v_languages text[];
begin
  perform public.admin_require('tasks.manage');

  if jsonb_typeof(v_payload) <> 'object' then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;

  if v_id is null then
    if v_code !~ '^[a-z0-9_]{3,40}$' then
      raise exception 'invalid_task_code' using errcode = '22023';
    end if;
    if coalesce(v_payload ->> 'earn_category', '') not in ('instagram', 'referral', 'feedback', 'bug', 'onboarding') then
      raise exception 'invalid_task_category' using errcode = '22023';
    end if;
    if jsonb_typeof(v_payload -> 'title') <> 'object'
       or coalesce(char_length(btrim(v_payload -> 'title' ->> 'en')), 0) = 0 then
      raise exception 'task_title_required' using errcode = '22023';
    end if;

    v_evidence_kinds := case
      when v_payload ? 'evidence_kinds' then array(
        select jsonb_array_elements_text(v_payload -> 'evidence_kinds')
      )
      else '{image}'::text[]
    end;
    v_languages := case
      when v_payload ? 'language_codes' and jsonb_array_length(v_payload -> 'language_codes') > 0 then array(
        select jsonb_array_elements_text(v_payload -> 'language_codes')
      )
      else null
    end;

    insert into public.tasks (
      code, task_type, condition_type, title, description, target_count,
      reward_coins, active, sort_order, earn_category, earn_mode, earn_action,
      icon, image_url, instructions, requires_evidence, evidence_kinds,
      review_required, language_codes, country_codes, cta_label, cta_route, share_text,
      share_url, campaign_id, starts_at, ends_at
    )
    values (
      v_code,
      'special',
      coalesce(
        nullif(v_payload ->> 'condition_type', '')::public.task_condition,
        case when coalesce(v_payload ->> 'mode', 'evidence') = 'evidence'
          then 'manual_review'::public.task_condition
          else 'profile_complete'::public.task_condition
        end
      ),
      v_payload -> 'title',
      coalesce(v_payload -> 'description', '{}'::jsonb),
      greatest(1, coalesce((v_payload ->> 'target_count')::int, 1)),
      greatest(1, least(coalesce((v_payload ->> 'reward_coins')::int, 10), 100000)),
      coalesce((v_payload ->> 'active')::boolean, true),
      coalesce((v_payload ->> 'sort_order')::int, 100),
      v_payload ->> 'earn_category',
      coalesce(nullif(v_payload ->> 'mode', ''), 'evidence'),
      coalesce(nullif(v_payload ->> 'action', ''), 'submit'),
      nullif(v_payload ->> 'icon', ''),
      nullif(v_payload ->> 'image_url', ''),
      coalesce(v_payload -> 'instructions', '{}'::jsonb),
      coalesce((v_payload ->> 'requires_evidence')::boolean, true),
      v_evidence_kinds,
      coalesce((v_payload ->> 'review_required')::boolean, true),
      v_languages,
      case
        when v_payload ? 'country_codes' and jsonb_array_length(v_payload -> 'country_codes') > 0 then array(
          select upper(jsonb_array_elements_text(v_payload -> 'country_codes'))
        )
        else null
      end,
      coalesce(v_payload -> 'cta_label', '{}'::jsonb),
      nullif(v_payload ->> 'cta_route', ''),
      coalesce(v_payload -> 'share_text', '{}'::jsonb),
      nullif(v_payload ->> 'share_url', ''),
      nullif(v_payload ->> 'campaign_id', '')::uuid,
      coalesce((v_payload ->> 'starts_at')::timestamptz, now()),
      nullif(v_payload ->> 'ends_at', '')::timestamptz
    )
    returning * into v_task;

    insert into public.task_reward_rules (task_id) values (v_task.id)
    on conflict (task_id) do nothing;
  else
    select * into v_task from public.tasks where id = v_id;
    if not found or v_task.earn_category is null then
      raise exception 'task_not_found' using errcode = '22023';
    end if;
    v_before := to_jsonb(v_task);

    update public.tasks
    set title = case when v_payload ? 'title' then coalesce(title, '{}'::jsonb) || (v_payload -> 'title') else title end,
        description = case when v_payload ? 'description' then coalesce(description, '{}'::jsonb) || (v_payload -> 'description') else description end,
        target_count = coalesce((v_payload ->> 'target_count')::int, target_count),
        reward_coins = coalesce((v_payload ->> 'reward_coins')::int, reward_coins),
        active = coalesce((v_payload ->> 'active')::boolean, active),
        sort_order = coalesce((v_payload ->> 'sort_order')::int, sort_order),
        earn_category = coalesce(nullif(v_payload ->> 'earn_category', ''), earn_category),
        earn_mode = coalesce(nullif(v_payload ->> 'mode', ''), earn_mode),
        earn_action = coalesce(nullif(v_payload ->> 'action', ''), earn_action),
        condition_type = coalesce(
          nullif(v_payload ->> 'condition_type', '')::public.task_condition,
          condition_type
        ),
        icon = case when v_payload ? 'icon' then nullif(v_payload ->> 'icon', '') else icon end,
        image_url = case when v_payload ? 'image_url' then nullif(v_payload ->> 'image_url', '') else image_url end,
        instructions = case when v_payload ? 'instructions' then coalesce(instructions, '{}'::jsonb) || (v_payload -> 'instructions') else instructions end,
        requires_evidence = coalesce((v_payload ->> 'requires_evidence')::boolean, requires_evidence),
        evidence_kinds = case
          when v_payload ? 'evidence_kinds' then array(
            select jsonb_array_elements_text(v_payload -> 'evidence_kinds')
          )
          else evidence_kinds
        end,
        review_required = coalesce((v_payload ->> 'review_required')::boolean, review_required),
        language_codes = case
          when v_payload ? 'language_codes' then case
            when jsonb_array_length(v_payload -> 'language_codes') = 0 then null
            else array(select jsonb_array_elements_text(v_payload -> 'language_codes'))
          end
          else language_codes
        end,
        country_codes = case
          when v_payload ? 'country_codes' then case
            when jsonb_array_length(v_payload -> 'country_codes') = 0 then null
            else array(select upper(jsonb_array_elements_text(v_payload -> 'country_codes')))
          end
          else country_codes
        end,
        cta_label = case when v_payload ? 'cta_label' then coalesce(cta_label, '{}'::jsonb) || (v_payload -> 'cta_label') else cta_label end,
        cta_route = case when v_payload ? 'cta_route' then nullif(v_payload ->> 'cta_route', '') else cta_route end,
        share_text = case when v_payload ? 'share_text' then coalesce(share_text, '{}'::jsonb) || (v_payload -> 'share_text') else share_text end,
        share_url = case when v_payload ? 'share_url' then nullif(v_payload ->> 'share_url', '') else share_url end,
        campaign_id = case when v_payload ? 'campaign_id' then nullif(v_payload ->> 'campaign_id', '')::uuid else campaign_id end,
        starts_at = coalesce((v_payload ->> 'starts_at')::timestamptz, starts_at),
        ends_at = case when v_payload ? 'ends_at' then nullif(v_payload ->> 'ends_at', '')::timestamptz else ends_at end,
        updated_at = now()
    where id = v_id
    returning * into v_task;
  end if;

  v_rules := v_payload -> 'rules';
  if jsonb_typeof(v_rules) = 'object' then
    insert into public.task_reward_rules (task_id) values (v_task.id)
    on conflict (task_id) do nothing;

    update public.task_reward_rules
    set daily_submission_limit = coalesce((v_rules ->> 'daily_submission_limit')::int, daily_submission_limit),
        monthly_submission_limit = coalesce((v_rules ->> 'monthly_submission_limit')::int, monthly_submission_limit),
        lifetime_submission_limit = coalesce((v_rules ->> 'lifetime_submission_limit')::int, lifetime_submission_limit),
        daily_reward_coins_limit = coalesce((v_rules ->> 'daily_reward_coins_limit')::int, daily_reward_coins_limit),
        monthly_reward_coins_limit = coalesce((v_rules ->> 'monthly_reward_coins_limit')::int, monthly_reward_coins_limit),
        lifetime_reward_coins_limit = coalesce((v_rules ->> 'lifetime_reward_coins_limit')::int, lifetime_reward_coins_limit),
        hold_hours = coalesce((v_rules ->> 'hold_hours')::int, hold_hours),
        max_per_hour = coalesce((v_rules ->> 'max_per_hour')::int, max_per_hour),
        min_text_length = coalesce((v_rules ->> 'min_text_length')::int, min_text_length),
        max_text_length = coalesce((v_rules ->> 'max_text_length')::int, max_text_length),
        max_evidence_count = coalesce((v_rules ->> 'max_evidence_count')::int, max_evidence_count),
        auto_approve = coalesce((v_rules ->> 'auto_approve')::boolean, auto_approve),
        allow_appeal = coalesce((v_rules ->> 'allow_appeal')::boolean, allow_appeal),
        appeal_window_days = coalesce((v_rules ->> 'appeal_window_days')::int, appeal_window_days),
        updated_at = now()
    where task_id = v_task.id;
  end if;

  for v_loc in
    select value from jsonb_array_elements(coalesce(v_payload -> 'localizations', '[]'::jsonb))
  loop
    if coalesce(char_length(btrim(v_loc ->> 'title')), 0) > 0 then
      insert into public.task_localizations (
        task_id, language, title, short_description, description,
        instructions, cta_label, share_text
      )
      values (
        v_task.id,
        v_loc ->> 'language',
        v_loc ->> 'title',
        nullif(v_loc ->> 'short_description', ''),
        nullif(v_loc ->> 'description', ''),
        nullif(v_loc ->> 'instructions', ''),
        nullif(v_loc ->> 'cta_label', ''),
        nullif(v_loc ->> 'share_text', '')
      )
      on conflict (task_id, language) do update
      set title = excluded.title,
          short_description = excluded.short_description,
          description = excluded.description,
          instructions = excluded.instructions,
          cta_label = excluded.cta_label,
          share_text = excluded.share_text,
          updated_at = now();
    end if;
  end loop;

  perform public.admin_log(
    case when v_id is null then 'task_earn_create' else 'task_earn_update' end,
    'task',
    v_task.id::text,
    v_before,
    to_jsonb(v_task),
    null
  );

  return jsonb_build_object(
    'ok', true,
    'task', to_jsonb(v_task),
    'rules', to_jsonb(public.task_earn_rule(v_task.id))
  );
end;
$$;

revoke all on function public.admin_upsert_task_earn_task(jsonb) from public;
grant execute on function public.admin_upsert_task_earn_task(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Sekiz hazır görevin 13 ek dilde içeriği (en/tr zaten mevcut)
-- ---------------------------------------------------------------------------

insert into public.task_localizations
  (task_id, language, title, short_description, description, instructions, cta_label, share_text)
select t.id, v.language, v.title, v.short_description, v.short_description,
       v.instructions, v.cta_label, v.share_text
from public.tasks t
join (values
  ('earn_instagram_story', 'es',
   'Comparte nuestra historia',
   'Comparte la historia de Sigo en tu Instagram y gana 100 monedas.',
   E'Abre Sigo y copia el texto de la historia.\nDescarga la imagen de la historia con el botón de abajo.\nPublica una historia real en tu cuenta de Instagram con esa imagen y el texto copiado.\nCaptura una imagen de tu historia publicada, de tu perfil de Instagram o del enlace de la historia.\nSube la captura aquí. La revisión suele tardar poco.',
   'Empezar',
   'Estoy en Sigo, la app de chat y videollamadas donde puedes conocer gente nueva y ganar monedas. Únete con mi enlace: https://sigochat.com'),
  ('earn_instagram_story', 'ar',
   'شارك قصتنا',
   'شارك قصة Sigo على إنستغرام واكسب 100 عملة.',
   E'افتح Sigo وانسخ نص القصة.\nنزّل صورة القصة بالزر أدناه.\nانشر قصة حقيقية على حسابك في إنستغرام بهذه الصورة والنص المنسوخ.\nالتقط صورة لقصتك المنشورة أو لملفك في إنستغرام أو لرابط القصة.\nارفع اللقطة هنا. تستغرق المراجعة وقتًا قصيرًا عادةً.',
   'ابدأ',
   'أنا على Sigo، تطبيق الدردشة ومكالمات الفيديو حيث يمكنك التعرف على أشخاص جدد وكسب العملات. انضم عبر رابطي: https://sigochat.com'),
  ('earn_instagram_story', 'fil',
   'I-share ang aming story',
   'I-share ang Sigo story sa iyong Instagram at kumita ng 100 coins.',
   E'Buksan ang Sigo at kopyahin ang story text.\nI-download ang story image gamit ang button sa ibaba.\nMag-post ng tunay na story sa iyong Instagram account gamit ang image at nakopyang text.\nI-screenshot ang naipost na story, ang iyong Instagram profile, o ang story link.\nI-upload ang screenshot dito. Mabilis lang ang review.',
   'Simulan',
   'Nasa Sigo ako, ang chat at video call app kung saan makakilala ka ng bagong tao at kumita ng coins. Sumali gamit ang link ko: https://sigochat.com'),
  ('earn_instagram_story', 'fr',
   'Partagez notre story',
   'Partagez la story Sigo sur votre Instagram et gagnez 100 pièces.',
   E'Ouvrez Sigo et copiez le texte de la story.\nTéléchargez l''image de la story avec le bouton ci-dessous.\nPubliez une story réelle sur votre compte Instagram avec cette image et le texte copié.\nFaites une capture de votre story publiée, de votre profil Instagram ou du lien de la story.\nTéléversez la capture ici. La vérification est rapide.',
   'Commencer',
   'Je suis sur Sigo, l''app de chat et d''appels vidéo où tu peux rencontrer de nouvelles personnes et gagner des pièces. Rejoins-moi avec mon lien : https://sigochat.com'),
  ('earn_instagram_story', 'de',
   'Teile unsere Story',
   'Teile die Sigo-Story auf deinem Instagram und erhalte 100 Coins.',
   E'Öffne Sigo und kopiere den Story-Text.\nLade das Story-Bild über den Button unten herunter.\nPoste eine echte Story auf deinem Instagram-Konto mit dem Bild und dem kopierten Text.\nMach einen Screenshot deiner veröffentlichten Story, deines Instagram-Profils oder des Story-Links.\nLade den Screenshot hier hoch. Die Prüfung geht schnell.',
   'Loslegen',
   'Ich bin auf Sigo, der Chat- und Video-Call-App, mit der du neue Leute kennenlernst und Coins verdienst. Tritt über meinen Link bei: https://sigochat.com'),
  ('earn_instagram_story', 'pt',
   'Compartilhe nosso story',
   'Compartilhe o story do Sigo no seu Instagram e ganhe 100 moedas.',
   E'Abra o Sigo e copie o texto do story.\nBaixe a imagem do story com o botão abaixo.\nPublique um story real na sua conta do Instagram com a imagem e o texto copiado.\nTire um print do story publicado, do seu perfil do Instagram ou do link do story.\nEnvie o print aqui. A análise costuma ser rápida.',
   'Começar',
   'Estou no Sigo, o app de chat e chamadas de vídeo onde você conhece gente nova e ganha moedas. Entre com meu link: https://sigochat.com'),
  ('earn_instagram_story', 'ru',
   'Поделись нашей историей',
   'Поделись историей Sigo в своём Instagram и получи 100 монет.',
   E'Открой Sigo и скопируй текст истории.\nСкачай картинку истории по кнопке ниже.\nОпубликуй настоящую историю в своём аккаунте Instagram с этой картинкой и скопированным текстом.\nСделай скриншот опубликованной истории, своего профиля Instagram или ссылки на историю.\nЗагрузи скриншот сюда. Проверка обычно занимает немного времени.',
   'Начать',
   'Я в Sigo — приложении для чатов и видеозвонков, где можно знакомиться с новыми людьми и зарабатывать монеты. Присоединяйся по моей ссылке: https://sigochat.com'),
  ('earn_instagram_story', 'hi',
   'हमारी स्टोरी साझा करें',
   'Sigo स्टोरी अपने Instagram पर साझा करें और 100 कॉइन कमाएं।',
   E'Sigo खोलें और स्टोरी टेक्स्ट कॉपी करें।\nनीचे दिए बटन से स्टोरी इमेज डाउनलोड करें।\nउस इमेज और कॉपी किए टेक्स्ट के साथ अपने Instagram अकाउंट पर असली स्टोरी पोस्ट करें।\nअपनी पोस्ट की गई स्टोरी, अपनी Instagram प्रोफ़ाइल या स्टोरी लिंक का स्क्रीनशॉट लें।\nस्क्रीनशॉट यहां अपलोड करें। समीक्षा में थोड़ा समय लगता है।',
   'शुरू करें',
   'मैं Sigo पर हूं — चैट और वीडियो कॉल ऐप जहां आप नए लोगों से मिल सकते हैं और कॉइन कमा सकते हैं। मेरे लिंक से जुड़ें: https://sigochat.com'),
  ('earn_instagram_story', 'id',
   'Bagikan cerita kami',
   'Bagikan cerita Sigo di Instagram-mu dan dapatkan 100 koin.',
   E'Buka Sigo dan salin teks cerita.\nUnduh gambar cerita dengan tombol di bawah.\nPosting cerita asli di akun Instagram-mu dengan gambar dan teks yang disalin.\nTangkap layar cerita yang sudah diposting, profil Instagram-mu, atau tautan cerita.\nUnggah tangkapan layar di sini. Peninjauan biasanya cepat.',
   'Mulai',
   'Aku di Sigo, aplikasi chat dan panggilan video tempat kamu bisa kenalan dengan orang baru dan dapat koin. Gabung lewat tautanku: https://sigochat.com'),
  ('earn_instagram_story', 'th',
   'แชร์สตอรี่ของเรา',
   'แชร์สตอรี่ Sigo บน Instagram ของคุณและรับ 100 เหรียญ',
   E'เปิด Sigo และคัดลอกข้อความสตอรี่\nดาวน์โหลดภาพสตอรี่ด้วยปุ่มด้านล่าง\nโพสต์สตอรี่จริงบนบัญชี Instagram ของคุณด้วยภาพและข้อความที่คัดลอก\nแคปหน้าจอสตอรี่ที่โพสต์ โปรไฟล์ Instagram หรือลิงก์สตอรี่\nอัปโหลดภาพหน้าจอที่นี่ การตรวจสอบใช้เวลาไม่นาน',
   'เริ่ม',
   'ฉันอยู่บน Sigo แอปแชทและวิดีโอคอลที่คุณรู้จักคนใหม่และรับเหรียญได้ เข้าร่วมด้วยลิงก์ของฉัน: https://sigochat.com'),
  ('earn_instagram_story', 'ja',
   'ストーリーをシェア',
   'SigoのストーリーをInstagramでシェアして100コイン獲得。',
   E'Sigoを開き、ストーリーのテキストをコピーします。\n下のボタンでストーリー画像をダウンロードします。\nその画像とコピーしたテキストで、自分のInstagramアカウントに実際のストーリーを投稿します。\n投稿したストーリー、Instagramプロフィール、またはストーリーリンクのスクリーンショットを撮ります。\nスクリーンショットをここにアップロードします。確認は通常すぐに終わります。',
   '開始',
   'Sigoは新しい人と出会いながらコインを稼げるチャット＆ビデオ通話アプリです。私のリンクから参加してね: https://sigochat.com'),
  ('earn_instagram_story', 'ko',
   '스토리 공유하기',
   'Sigo 스토리를 Instagram에 공유하고 100코인을 받으세요.',
   E'Sigo를 열고 스토리 문구를 복사하세요.\n아래 버튼으로 스토리 이미지를 다운로드하세요.\n이미지와 복사한 문구로 내 Instagram 계정에 실제 스토리를 게시하세요.\n게시한 스토리, 내 Instagram 프로필 또는 스토리 링크 화면을 캡처하세요.\n캡처 이미지를 여기에 업로드하세요. 검토는 보통 빠르게 끝납니다.',
   '시작하기',
   '나는 새 사람을 만나고 코인도 버는 채팅·영상통화 앱 Sigo를 쓰고 있어요. 내 링크로 함께해요: https://sigochat.com'),
  ('earn_instagram_story', 'zh',
   '分享我们的故事',
   '在 Instagram 上分享 Sigo 故事，赢取 100 金币。',
   E'打开 Sigo 并复制故事文案。\n点击下方按钮下载故事图片。\n用该图片和复制的文案在你的 Instagram 账号发布一条真实故事。\n截图已发布的故事、你的 Instagram 主页或故事链接。\n在这里上传截图。审核通常很快完成。',
   '开始',
   '我在用 Sigo，一款可以认识新朋友、赚取金币的聊天和视频通话应用。用我的链接加入：https://sigochat.com'),

  ('earn_invite_friend', 'es',
   'Invita a un amigo',
   E'Invita a un amigo que verifique su cuenta y complete su perfil. Ganas 150 monedas cuando se confirma la invitación.',
   E'Abre tu pantalla de invitación y comparte tu enlace personal.\nTu amigo debe registrarse con el enlace, verificar su contacto y completar su perfil.\nNunca se paga solo por registrarse y las autoinvitaciones están bloqueadas.',
   'Invitar',
   'Únete a Sigo. Regístrate con mi enlace de invitación y gana tus monedas de bienvenida.'),
  ('earn_invite_friend', 'ar',
   'ادعُ صديقًا',
   E'ادعُ صديقًا يوثّق حسابه ويكمل ملفه الشخصي. تحصل على 150 عملة بعد تأكيد الدعوة.',
   E'افتح شاشة الدعوة وشارك رابطك الشخصي.\nيجب أن يسجّل صديقك عبر الرابط ويوثّق وسيلة تواصله ويكمل ملفه.\nلا تُمنح المكافآت لمجرد التسجيل، والدعوة الذاتية محظورة.',
   'دعوة',
   'انضم إليّ في Sigo. سجّل عبر رابط دعوتي واحصل على عملات الترحيب.'),
  ('earn_invite_friend', 'fil',
   'Mag-imbita ng kaibigan',
   E'Mag-imbita ng kaibigang magbe-verify ng account at kukumpleto ng profile. Makakakuha ka ng 150 coins kapag nakumpirma ang imbitasyon.',
   E'Buksan ang invite screen at ibahagi ang personal na link.\nDapat magrehistro ang kaibigan gamit ang link, i-verify ang contact at kumpletuhin ang profile.\nWalang reward sa pagrehistro lang at bawal ang self-invite.',
   'Mag-imbita',
   'Sumali sa Sigo. Magrehistro gamit ang invite link ko at kunin ang welcome coins mo.'),
  ('earn_invite_friend', 'fr',
   'Invitez un ami',
   E'Invitez un ami qui vérifie son compte et complète son profil. Vous gagnez 150 pièces une fois l''invitation confirmée.',
   E'Ouvrez votre écran d''invitation et partagez votre lien personnel.\nVotre ami doit s''inscrire avec le lien, vérifier son contact et compléter son profil.\nAucune récompense n''est versée pour la seule inscription et les auto-invitations sont bloquées.',
   'Inviter',
   'Rejoins-moi sur Sigo. Inscris-toi avec mon lien d''invitation et gagne tes pièces de bienvenue.'),
  ('earn_invite_friend', 'de',
   'Lade einen Freund ein',
   E'Lade einen Freund ein, der sein Konto verifiziert und sein Profil vervollständigt. Du erhältst 150 Coins, sobald die Einladung bestätigt ist.',
   E'Öffne deinen Einladungsbildschirm und teile deinen persönlichen Link.\nDein Freund muss sich über den Link registrieren, seinen Kontakt verifizieren und sein Profil vervollständigen.\nNur für die Registrierung gibt es keine Belohnung, Selbst-Einladungen sind gesperrt.',
   'Einladen',
   'Komm zu Sigo. Registriere dich mit meinem Einladungslink und sichere dir deine Willkommens-Coins.'),
  ('earn_invite_friend', 'pt',
   'Convide um amigo',
   E'Convide um amigo que verifique a conta e complete o perfil. Você ganha 150 moedas quando o convite é confirmado.',
   E'Abra a tela de convite e compartilhe seu link pessoal.\nSeu amigo precisa se registrar com o link, verificar o contato e completar o perfil.\nNão há recompensa apenas pelo cadastro e autoindicações são bloqueadas.',
   'Convidar',
   'Venha para o Sigo. Cadastre-se com meu link de convite e ganhe suas moedas de boas-vindas.'),
  ('earn_invite_friend', 'ru',
   'Пригласи друга',
   E'Пригласи друга, который подтвердит аккаунт и заполнит профиль. Ты получишь 150 монет после подтверждения приглашения.',
   E'Открой экран приглашений и поделись личной ссылкой.\nДруг должен зарегистрироваться по ссылке, подтвердить контакт и заполнить профиль.\nЗа одну регистрацию награда не начисляется, само-приглашения заблокированы.',
   'Пригласить',
   'Присоединяйся к Sigo. Зарегистрируйся по моей пригласительной ссылке и получи приветственные монеты.'),
  ('earn_invite_friend', 'hi',
   'दोस्त को आमंत्रित करें',
   E'ऐसे दोस्त को आमंत्रित करें जो अपना खाता सत्यापित करे और प्रोफ़ाइल पूरी करे। आमंत्रण पुष्ट होने पर आपको 150 कॉइन मिलते हैं।',
   E'अपनी आमंत्रण स्क्रीन खोलें और अपना व्यक्तिगत लिंक साझा करें।\nआपके दोस्त को लिंक से पंजीकरण करना, संपर्क सत्यापित करना और प्रोफ़ाइल पूरी करनी होगी।\nकेवल पंजीकरण पर इनाम नहीं मिलता और स्वयं को आमंत्रित करना अवरुद्ध है।',
   'आमंत्रित करें',
   'Sigo पर मेरे साथ जुड़ें। मेरे आमंत्रण लिंक से पंजीकरण करें और वेलकम कॉइन पाएं।'),
  ('earn_invite_friend', 'id',
   'Undang teman',
   E'Undang teman yang memverifikasi akun dan melengkapi profil. Kamu mendapat 150 koin setelah undangan dikonfirmasi.',
   E'Buka layar undangan dan bagikan tautan pribadimu.\nTemanmu harus mendaftar dengan tautan, memverifikasi kontak, dan melengkapi profil.\nTidak ada hadiah hanya karena mendaftar dan undangan diri sendiri diblokir.',
   'Undang',
   'Ayo bergabung di Sigo. Daftar dengan tautan undanganku dan dapatkan koin selamat datang.'),
  ('earn_invite_friend', 'th',
   'เชิญเพื่อน',
   E'เชิญเพื่อนที่ยืนยันบัญชีและกรอกโปรไฟล์ครบ คุณจะได้ 150 เหรียญเมื่อการเชิญได้รับการยืนยัน',
   E'เปิดหน้าจอเชิญและแชร์ลิงก์ส่วนตัวของคุณ\nเพื่อนต้องสมัครผ่านลิงก์ ยืนยันการติดต่อ และกรอกโปรไฟล์ให้ครบ\nไม่มีการให้รางวัลเพียงแค่สมัคร และการเชิญตัวเองถูกบล็อก',
   'เชิญ',
   'มาร่วม Sigo กับฉัน สมัครด้วยลิงก์เชิญของฉันแล้วรับเหรียญต้อนรับ'),
  ('earn_invite_friend', 'ja',
   '友だちを招待',
   E'アカウント認証とプロフィール入力が完了した友だちを招待しましょう。招待が確認されると150コイン獲得です。',
   E'招待画面を開き、あなたのリンクを共有します。\n友だちはリンクから登録し、連絡先を認証してプロフィールを完了する必要があります。\n登録だけでは報酬は支払われず、自己招待はブロックされます。',
   '招待',
   'Sigoに来てね。私の招待リンクで登録して、ウェルカムコインをゲットしよう。'),
  ('earn_invite_friend', 'ko',
   '친구 초대하기',
   E'계정 인증과 프로필 작성을 완료한 친구를 초대하세요. 초대가 확인되면 150코인을 받습니다.',
   E'초대 화면을 열고 개인 링크를 공유하세요.\n친구가 링크로 가입하고 연락처를 인증하고 프로필을 완성해야 합니다.\n가입만으로는 보상이 지급되지 않으며 자기 초대는 차단됩니다.',
   '초대',
   'Sigo에 함께해요. 제 초대 링크로 가입하고 웰컴 코인을 받아요.'),
  ('earn_invite_friend', 'zh',
   '邀请好友',
   E'邀请完成账号验证和资料填写的好友。邀请确认后你可获得 150 金币。',
   E'打开邀请页面并分享你的专属链接。\n好友需通过链接注册、验证联系方式并完善资料。\n仅注册不会获得奖励，自我邀请会被阻止。',
   '邀请',
   '来 Sigo 和我一起玩。用我的邀请链接注册，领取欢迎金币。'),

  ('earn_invite_welcome', 'es',
   'Recompensa de bienvenida',
   E'Los nuevos usuarios que se registran con una invitación válida, verifican su cuenta y completan su perfil reciben 50 monedas de bienvenida.',
   E'Regístrate con el enlace de invitación de un amigo.\nVerifica tu contacto y completa tu perfil.\nTus monedas de bienvenida se acreditan una vez, cuando se confirma la invitación.',
   'Detalles', null),
  ('earn_invite_welcome', 'ar',
   'مكافأة ترحيب للمدعوين',
   E'يحصل المستخدمون الجدد الذين يسجلون بدعوة صالحة ويوثّقون حسابهم ويكملون ملفهم على 50 عملة ترحيبية.',
   E'سجّل عبر رابط دعوة صديق.\nوثّق وسيلة تواصلك وأكمل ملفك.\nتُضاف عملات الترحيب مرة واحدة بعد تأكيد الدعوة.',
   'التفاصيل', null),
  ('earn_invite_welcome', 'fil',
   'Welcome reward ng inanyayahan',
   E'Ang mga bagong user na magrehistro gamit ang valid na invite, magbe-verify ng account at kukumpleto ng profile ay makakakuha ng 50 welcome coins.',
   E'Magrehistro gamit ang invite link ng kaibigan.\nI-verify ang contact at kumpletuhin ang profile.\nAng welcome coins ay idadagdag nang isang beses, pagkatapos makumpirma ang imbitasyon.',
   'Detalye', null),
  ('earn_invite_welcome', 'fr',
   'Récompense de bienvenue',
   E'Les nouveaux utilisateurs qui s''inscrivent avec une invitation valide, vérifient leur compte et complètent leur profil reçoivent 50 pièces de bienvenue.',
   E'Inscrivez-vous avec le lien d''invitation d''un ami.\nVérifiez votre contact et complétez votre profil.\nVos pièces de bienvenue sont créditées une seule fois, après confirmation de l''invitation.',
   'Détails', null),
  ('earn_invite_welcome', 'de',
   'Willkommensbonus',
   E'Neue Nutzer, die sich mit einer gültigen Einladung registrieren, ihr Konto verifizieren und ihr Profil vervollständigen, erhalten 50 Willkommens-Coins.',
   E'Registriere dich mit dem Einladungslink eines Freundes.\nVerifiziere deinen Kontakt und vervollständige dein Profil.\nDeine Willkommens-Coins werden einmalig nach Bestätigung der Einladung gutgeschrieben.',
   'Details', null),
  ('earn_invite_welcome', 'pt',
   'Recompensa de boas-vindas',
   E'Novos usuários que se registram com um convite válido, verificam a conta e completam o perfil recebem 50 moedas de boas-vindas.',
   E'Cadastre-se com o link de convite de um amigo.\nVerifique seu contato e complete seu perfil.\nSuas moedas de boas-vindas são creditadas uma única vez, após a confirmação do convite.',
   'Detalhes', null),
  ('earn_invite_welcome', 'ru',
   'Приветственная награда',
   E'Новые пользователи, зарегистрировавшиеся по действующему приглашению, подтвердившие аккаунт и заполнившие профиль, получают 50 приветственных монет.',
   E'Зарегистрируйся по пригласительной ссылке друга.\nПодтверди контакт и заполни профиль.\nПриветственные монеты начисляются один раз после подтверждения приглашения.',
   'Подробнее', null),
  ('earn_invite_welcome', 'hi',
   'वेलकम इनाम',
   E'जो नए उपयोगकर्ता मान्य आमंत्रण से पंजीकरण करते हैं, खाता सत्यापित करते हैं और प्रोफ़ाइल पूरी करते हैं उन्हें 50 वेलकम कॉइन मिलते हैं।',
   E'किसी मित्र के आमंत्रण लिंक से पंजीकरण करें।\nअपना संपर्क सत्यापित करें और प्रोफ़ाइल पूरी करें।\nआमंत्रण पुष्ट होने के बाद वेलकम कॉइन एक बार जोड़े जाते हैं।',
   'विवरण', null),
  ('earn_invite_welcome', 'id',
   'Hadiah selamat datang',
   E'Pengguna baru yang mendaftar dengan undangan valid, memverifikasi akun, dan melengkapi profil menerima 50 koin selamat datang.',
   E'Daftar dengan tautan undangan teman.\nVerifikasi kontak dan lengkapi profilmu.\nKoin selamat datang dikreditkan sekali setelah undangan dikonfirmasi.',
   'Detail', null),
  ('earn_invite_welcome', 'th',
   'รางวัลต้อนรับ',
   E'ผู้ใช้ใหม่ที่สมัครด้วยคำเชิญที่ถูกต้อง ยืนยันบัญชี และกรอกโปรไฟล์ครบจะได้รับ 50 เหรียญต้อนรับ',
   E'สมัครด้วยลิงก์เชิญของเพื่อน\nยืนยันการติดต่อและกรอกโปรไฟล์ให้ครบ\nเหรียญต้อนรับจะเข้าหนึ่งครั้งหลังการเชิญได้รับการยืนยัน',
   'รายละเอียด', null),
  ('earn_invite_welcome', 'ja',
   'ウェルカム報酬',
   E'有効な招待で登録し、アカウント認証とプロフィール入力を完了した新規ユーザーに50コインを進呈します。',
   E'友だちの招待リンクから登録します。\n連絡先を認証し、プロフィールを完了します。\nウェルカムコインは招待の確認後に一度だけ付与されます。',
   '詳細', null),
  ('earn_invite_welcome', 'ko',
   '웰컴 보상',
   E'유효한 초대로 가입하고 계정 인증과 프로필 작성을 마친 신규 사용자에게 50 웰컴 코인을 지급합니다.',
   E'친구의 초대 링크로 가입하세요.\n연락처를 인증하고 프로필을 완성하세요.\n웰컴 코인은 초대가 확인된 후 한 번만 지급됩니다.',
   '자세히', null),
  ('earn_invite_welcome', 'zh',
   '欢迎奖励',
   E'通过有效邀请注册、完成账号验证并完善资料的新用户可获得 50 欢迎金币。',
   E'通过好友的邀请链接注册。\n验证联系方式并完善资料。\n邀请确认后，欢迎金币仅发放一次。',
   '详情', null),

  ('earn_feedback', 'es',
   'Comentarios en la app',
   E'Cuéntanos qué te gusta, qué mejorar y qué te gustaría ver después. Los comentarios útiles ganan 30 monedas.',
   E'Responde el breve formulario con opiniones reales.\nLas respuestas vacías, copiadas o spam son rechazadas.\nEsto no es una reseña de tienda; las reseñas de App Store y Google Play nunca se recompensan.',
   'Dar opinión', null),
  ('earn_feedback', 'ar',
   'ملاحظات داخل التطبيق',
   E'أخبرنا بما تحبه وما يجب تحسينه وما تريد إضافته. الملاحظات المفيدة تمنحك 30 عملة.',
   E'أجب عن نموذج الملاحظات القصير برأيك الحقيقي.\nتُرفض الإجابات الفارغة أو المنسوخة أو المزعجة.\nهذه ليست مراجعة متجر؛ مراجعات App Store وGoogle Play لا تُكافأ أبدًا.',
   'شارك برأيك', null),
  ('earn_feedback', 'fil',
   'Feedback sa app',
   E'Sabihin kung ano ang gusto mo, ano ang dapat pagbutihin at ano ang susunod na gawin. Ang makabuluhang feedback ay may 30 coins.',
   E'Sagutin ang maikling form gamit ang tunay na opinyon.\nTinatanggihan ang blangko, kinopya o spam na sagot.\nHindi ito review sa store; walang reward sa App Store at Google Play review.',
   'Magbigay ng feedback', null),
  ('earn_feedback', 'fr',
   'Avis dans l''app',
   E'Dites-nous ce que vous aimez, ce qu''il faut améliorer et ce que vous voulez ensuite. Un avis utile rapporte 30 pièces.',
   E'Répondez au court formulaire avec de vraies opinions.\nLes réponses vides, copiées ou spam sont refusées.\nCe n''est pas un avis de magasin ; les avis App Store et Google Play ne sont jamais récompensés.',
   'Donner un avis', null),
  ('earn_feedback', 'de',
   'Feedback in der App',
   E'Sag uns, was dir gefällt, was besser werden soll und was als Nächstes kommt. Hilfreiches Feedback bringt 30 Coins.',
   E'Beantworte das kurze Formular mit ehrlichen Meinungen.\nLeere, kopierte oder Spam-Antworten werden abgelehnt.\nDas ist kein Store-Review; App-Store- und Google-Play-Bewertungen werden niemals belohnt.',
   'Feedback geben', null),
  ('earn_feedback', 'pt',
   'Feedback no app',
   E'Diga o que você gosta, o que melhorar e o que quer ver depois. Feedback útil rende 30 moedas.',
   E'Responda ao formulário curto com opiniões reais.\nRespostas vazias, copiadas ou spam são recusadas.\nIsto não é uma avaliação de loja; avaliações da App Store e do Google Play nunca são recompensadas.',
   'Dar feedback', null),
  ('earn_feedback', 'ru',
   'Обратная связь',
   E'Расскажи, что тебе нравится, что улучшить и что добавить. Полезная обратная связь приносит 30 монет.',
   E'Ответь на короткую форму своими реальными мыслями.\nПустые, скопированные или спам-ответы отклоняются.\nЭто не отзыв в магазине; отзывы в App Store и Google Play никогда не оплачиваются.',
   'Оставить отзыв', null),
  ('earn_feedback', 'hi',
   'ऐप में फ़ीडबैक',
   E'बताएं कि आपको क्या पसंद है, क्या सुधारना है और आगे क्या चाहिए। सार्थक फ़ीडबैक से 30 कॉइन मिलते हैं।',
   E'छोटा फ़ॉर्म अपनी वास्तविक राय से भरें।\nखाली, कॉपी किए गए या स्पैम उत्तर अस्वीकार होते हैं।\nयह स्टोर समीक्षा नहीं है; App Store और Google Play समीक्षाओं पर कभी इनाम नहीं मिलता।',
   'फ़ीडबैक दें', null),
  ('earn_feedback', 'id',
   'Umpan balik di aplikasi',
   E'Ceritakan yang kamu suka, yang perlu ditingkatkan, dan yang ingin kamu lihat berikutnya. Umpan balik bermakna mendapat 30 koin.',
   E'Isi formulir singkat dengan pendapat nyata.\nJawaban kosong, salinan, atau spam ditolak.\nIni bukan ulasan toko; ulasan App Store dan Google Play tidak pernah diberi hadiah.',
   'Beri umpan balik', null),
  ('earn_feedback', 'th',
   'แสดงความคิดเห็นในแอป',
   E'บอกสิ่งที่คุณชอบ สิ่งที่ควรปรับปรุง และสิ่งถัดไปที่ต้องการ ความคิดเห็นที่มีประโยชน์รับ 30 เหรียญ',
   E'ตอบแบบฟอร์มสั้นด้วยความคิดเห็นจริง\nคำตอบว่าง คัดลอก หรือสแปมจะถูกปฏิเสธ\nนี่ไม่ใช่รีวิวร้านค้า รีวิว App Store และ Google Play ไม่มีรางวัล',
   'ให้ความคิดเห็น', null),
  ('earn_feedback', 'ja',
   'アプリ内フィードバック',
   E'好きな点、改善してほしい点、次に欲しい機能を教えてください。意味のあるフィードバックで30コイン獲得です。',
   E'短いフォームに本音で回答します。\n空欄・コピー・スパム回答は却下されます。\nこれはストアレビューではありません。App StoreやGoogle Playのレビューに報酬は出ません。',
   'フィードバックする', null),
  ('earn_feedback', 'ko',
   '앱 내 피드백',
   E'좋은 점, 개선할 점, 다음에 원하는 기능을 알려주세요. 의미 있는 피드백은 30코인을 드립니다.',
   E'짧은 설문에 솔직한 의견을 작성하세요.\n빈 답변, 복사 또는 스팸 답변은 거부됩니다.\n이것은 스토어 리뷰가 아닙니다. App Store와 Google Play 리뷰에는 절대 보상이 없습니다.',
   '피드백 보내기', null),
  ('earn_feedback', 'zh',
   '应用内反馈',
   E'告诉我们你喜欢什么、哪里需要改进、接下来想要什么。有意义的反馈可获得 30 金币。',
   E'用真实想法填写简短表单。\n空白、复制或垃圾回答将被拒绝。\n这不是商店评价；App Store 和 Google Play 评价永远不会获得奖励。',
   '提交反馈', null),

  ('earn_bug_report', 'es',
   'Reportar un error',
   E'Reporta un error reproducible con una captura. Los reportes verificados ganan 50 monedas.',
   E'Describe qué ocurrió, qué esperabas y la pantalla exacta.\nAdjunta una captura; una grabación corta es opcional.\nLos errores duplicados o ya conocidos no se recompensan de nuevo.',
   'Reportar error', null),
  ('earn_bug_report', 'ar',
   'الإبلاغ عن خطأ',
   E'أبلغ عن خطأ قابل للتكرار مع لقطة شاشة. البلاغات الموثّقة تمنحك 50 عملة.',
   E'اشرح ما حدث وما كنت تتوقعه والشاشة بالضبط.\nأرفق لقطة شاشة؛ تسجيل قصير للشاشة اختياري.\nالأخطاء المكررة أو المعروفة مسبقًا لا تُكافأ مجددًا.',
   'أبلغ عن خطأ', null),
  ('earn_bug_report', 'fil',
   'Iulat ang bug',
   E'Iulat ang bug na mauulit kasama ang screenshot. Ang verified na ulat ay may 50 coins.',
   E'Ilarawan ang nangyari, ang inaasahan at ang eksaktong screen.\nMaglakip ng screenshot; opsyonal ang maikling screen recording.\nAng doble o kilalang bug ay hindi na binibigyan muli ng reward.',
   'Iulat ang bug', null),
  ('earn_bug_report', 'fr',
   'Signaler un bug',
   E'Signalez un bug reproductible avec une capture. Les signalements vérifiés rapportent 50 pièces.',
   E'Décrivez ce qui s''est passé, ce que vous attendiez et l''écran exact.\nJoignez une capture ; un court enregistrement est facultatif.\nLes bugs en double ou déjà connus ne sont pas récompensés à nouveau.',
   'Signaler un bug', null),
  ('earn_bug_report', 'de',
   'Bug melden',
   E'Melde einen reproduzierbaren Bug mit Screenshot. Bestätigte Meldungen bringen 50 Coins.',
   E'Beschreibe, was passiert ist, was du erwartet hast und den genauen Bildschirm.\nFüge einen Screenshot bei; eine kurze Bildschirmaufnahme ist optional.\nDoppelte oder bereits bekannte Bugs werden nicht erneut belohnt.',
   'Bug melden', null),
  ('earn_bug_report', 'pt',
   'Reportar um bug',
   E'Reporte um bug reproduzível com captura de tela. Relatos verificados ganham 50 moedas.',
   E'Descreva o que aconteceu, o que você esperava e a tela exata.\nAnexe uma captura; uma gravação curta é opcional.\nBugs duplicados ou já conhecidos não são recompensados novamente.',
   'Reportar bug', null),
  ('earn_bug_report', 'ru',
   'Сообщить об ошибке',
   E'Сообщи о воспроизводимой ошибке со скриншотом. Подтверждённые сообщения приносят 50 монет.',
   E'Опиши, что произошло, что ожидалось и точный экран.\nПриложи скриншот; короткая запись экрана необязательна.\nПовторные или уже известные ошибки повторно не оплачиваются.',
   'Сообщить об ошибке', null),
  ('earn_bug_report', 'hi',
   'बग रिपोर्ट करें',
   E'स्क्रीनशॉट के साथ दोबारा होने वाला बग रिपोर्ट करें। सत्यापित रिपोर्ट से 50 कॉइन मिलते हैं।',
   E'क्या हुआ, आपको क्या उम्मीद थी और सटीक स्क्रीन बताएं।\nस्क्रीनशॉट संलग्न करें; छोटा स्क्रीन रिकॉर्डिंग वैकल्पिक है।\nडुप्लिकेट या पहले से ज्ञात बग पर दोबारा इनाम नहीं मिलता।',
   'बग रिपोर्ट करें', null),
  ('earn_bug_report', 'id',
   'Laporkan bug',
   E'Laporkan bug yang dapat direproduksi dengan tangkapan layar. Laporan terverifikasi mendapat 50 koin.',
   E'Jelaskan apa yang terjadi, apa yang diharapkan, dan layar persisnya.\nLampirkan tangkapan layar; rekaman layar singkat opsional.\nBug duplikat atau yang sudah diketahui tidak diberi hadiah lagi.',
   'Laporkan bug', null),
  ('earn_bug_report', 'th',
   'รายงานบั๊ก',
   E'รายงานบั๊กที่เกิดซ้ำพร้อมภาพหน้าจอ รายงานที่ตรวจสอบแล้วรับ 50 เหรียญ',
   E'อธิบายว่าเกิดอะไรขึ้น คาดหวังอะไร และหน้าจอใด\nแนบภาพหน้าจอ การอัดหน้าจอสั้นๆ เป็นทางเลือก\nบั๊กซ้ำหรือที่รู้อยู่แล้วจะไม่ได้รับรางวัลอีก',
   'รายงานบั๊ก', null),
  ('earn_bug_report', 'ja',
   'バグを報告',
   E'再現できるバグをスクリーンショット付きで報告してください。確認された報告には50コインを進呈します。',
   E'何が起きたか、期待した動作、正確な画面を説明します。\nスクリーンショットを添付します。短い画面録画は任意です。\n重複したバグや既知のバグには再度報酬は出ません。',
   'バグを報告', null),
  ('earn_bug_report', 'ko',
   '버그 신고',
   E'재현 가능한 버그를 스크린샷과 함께 신고하세요. 확인된 신고에는 50코인을 드립니다.',
   E'무슨 일이 발생했는지, 기대한 동작과 정확한 화면을 설명하세요.\n스크린샷을 첨부하세요. 짧은 화면 녹화는 선택 사항입니다.\n중복되거나 이미 알려진 버그는 다시 보상하지 않습니다.',
   '버그 신고', null),
  ('earn_bug_report', 'zh',
   '报告问题',
   E'附带截图报告可复现的问题。核实后的问题报告可获得 50 金币。',
   E'描述发生了什么、你的预期以及具体页面。\n附上截图；可选提供简短录屏。\n重复或已知的问题不会再次获得奖励。',
   '报告问题', null),

  ('earn_bug_critical', 'es',
   'Hallazgo crítico',
   E'Reporta un error de seguridad, pago o pérdida de datos. Los hallazgos críticos confirmados se recompensan hasta con 150 monedas.',
   E'Explica el impacto y los pasos exactos de reproducción.\nAdjunta evidencia que no exponga datos privados de otros usuarios.\nLa gravedad la confirma el equipo de revisión; la IA por sí sola nunca decide.',
   'Reportar error crítico', null),
  ('earn_bug_critical', 'ar',
   'اكتشاف خطأ حرج',
   E'أبلغ عن خطأ أمني أو في الدفع أو فقدان بيانات. تُكافأ الاكتشافات الحرجة المؤكدة بما يصل إلى 150 عملة.',
   E'اشرح التأثير وخطوات إعادة الإنتاج بدقة.\nأرفق أدلة لا تكشف بيانات المستخدمين الآخرين الخاصة.\nفريق المراجعة يؤكد الخطورة؛ الذكاء الاصطناعي وحده لا يتخذ القرار النهائي.',
   'أبلغ عن خطأ حرج', null),
  ('earn_bug_critical', 'fil',
   'Kritikal na bug',
   E'Iulat ang bug sa seguridad, pagbabayad o pagkawala ng data. Ang kumpirmadong kritikal na bug ay may hanggang 150 coins.',
   E'Ipaliwanag ang epekto at eksaktong hakbang sa pag-reproduce.\nMaglakip ng ebidensyang hindi naglalantad ng pribadong data ng ibang user.\nKinukumpirma ng review team ang severity; hindi nag-iisa ang AI sa desisyon.',
   'Iulat ang kritikal na bug', null),
  ('earn_bug_critical', 'fr',
   'Bug critique',
   E'Signalez un bug de sécurité, de paiement ou de perte de données. Les découvertes critiques confirmées rapportent jusqu''à 150 pièces.',
   E'Expliquez l''impact et les étapes exactes de reproduction.\nJoignez des preuves qui n''exposent pas les données privées d''autres utilisateurs.\nLa gravité est confirmée par l''équipe de validation ; l''IA ne décide jamais seule.',
   'Signaler un bug critique', null),
  ('earn_bug_critical', 'de',
   'Kritischer Bug',
   E'Melde einen Sicherheits-, Zahlungs- oder Datenverlust-Bug. Bestätigte kritische Funde werden mit bis zu 150 Coins belohnt.',
   E'Erkläre die Auswirkung und die genauen Reproduktionsschritte.\nFüge Nachweise bei, die keine privaten Daten anderer Nutzer offenlegen.\nDie Schwere wird vom Prüfteam bestätigt; KI allein entscheidet nie.',
   'Kritischen Bug melden', null),
  ('earn_bug_critical', 'pt',
   'Bug crítico',
   E'Reporte um bug de segurança, pagamento ou perda de dados. Achados críticos confirmados são recompensados com até 150 moedas.',
   E'Explique o impacto e os passos exatos de reprodução.\nAnexe evidências que não exponham dados privados de outros usuários.\nA gravidade é confirmada pela equipe de revisão; a IA sozinha nunca decide.',
   'Reportar bug crítico', null),
  ('earn_bug_critical', 'ru',
   'Критическая ошибка',
   E'Сообщи об ошибке безопасности, оплаты или потери данных. Подтверждённые критические находки вознаграждаются до 150 монет.',
   E'Опиши последствия и точные шаги воспроизведения.\nПриложи доказательства, не раскрывающие личные данные других пользователей.\nКритичность подтверждает команда проверки; ИИ никогда не решает сам.',
   'Сообщить о критической ошибке', null),
  ('earn_bug_critical', 'hi',
   'गंभीर बग',
   E'सुरक्षा, भुगतान या डेटा हानि का बग रिपोर्ट करें। पुष्ट गंभीर समस्याओं पर 150 कॉइन तक इनाम मिलता है।',
   E'प्रभाव और सटीक पुनरुत्पादन चरण बताएं।\nऐसा प्रमाण संलग्न करें जिससे अन्य उपयोगकर्ताओं का निजी डेटा उजागर न हो।\nगंभीरता समीक्षा टीम तय करती है; AI अकेले अंतिम निर्णय नहीं लेता।',
   'गंभीर बग रिपोर्ट करें', null),
  ('earn_bug_critical', 'id',
   'Bug kritis',
   E'Laporkan bug keamanan, pembayaran, atau kehilangan data. Temuan kritis yang terkonfirmasi diberi hingga 150 koin.',
   E'Jelaskan dampak dan langkah reproduksi yang tepat.\nLampirkan bukti yang tidak membocorkan data pribadi pengguna lain.\nTingkat keparahan dikonfirmasi tim peninjau; AI saja tidak pernah memutuskan.',
   'Laporkan bug kritis', null),
  ('earn_bug_critical', 'th',
   'พบบั๊กร้ายแรง',
   E'รายงานบั๊กด้านความปลอดภัย การชำระเงิน หรือข้อมูลสูญหาย บั๊กร้ายแรงที่ยืนยันแล้วรับได้ถึง 150 เหรียญ',
   E'อธิบายผลกระทบและขั้นตอนทำซ้ำให้ชัดเจน\nแนบหลักฐานที่ไม่เปิดเผยข้อมูลส่วนตัวของผู้ใช้อื่น\nทีมตรวจสอบยืนยันความรุนแรง AI เพียงอย่างเดียวไม่ตัดสิน',
   'รายงานบั๊กร้ายแรง', null),
  ('earn_bug_critical', 'ja',
   '重大バグを発見',
   E'セキュリティ・決済・データ損失のバグを報告してください。確認された重大な報告には最大150コインを進呈します。',
   E'影響と正確な再現手順を説明します。\n他のユーザーの個人データを露出しない証拠を添付します。\n重大度はレビューチームが確認します。AIだけで最終判断はしません。',
   '重大バグを報告', null),
  ('earn_bug_critical', 'ko',
   '심각한 버그 발견',
   E'보안, 결제 또는 데이터 손실 버그를 신고하세요. 확인된 심각한 발견에는 최대 150코인을 드립니다.',
   E'영향과 정확한 재현 단계를 설명하세요.\n다른 사용자의 개인 데이터를 노출하지 않는 증거를 첨부하세요.\n심각도는 검토 팀이 확인하며 AI만으로는 최종 결정하지 않습니다.',
   '심각한 버그 신고', null),
  ('earn_bug_critical', 'zh',
   '发现严重问题',
   E'报告安全、支付或数据丢失问题。经核实的严重问题最高可获得 150 金币。',
   E'说明影响和准确的复现步骤。\n附上不会泄露其他用户隐私数据的证据。\n严重程度由审核团队确认，AI 不会单独做出最终决定。',
   '报告严重问题', null),

  ('earn_profile_complete', 'es',
   'Completa tu perfil',
   E'Añade tu foto, biografía e intereses. Los perfiles completos ganan 25 monedas una vez.',
   E'Abre la edición de perfil y completa todos los campos obligatorios.\nVuelve a Tareas y Gana y reclama tu recompensa única.\nEditar los mismos campos otra vez no paga dos veces.',
   'Completar perfil', null),
  ('earn_profile_complete', 'ar',
   'أكمل ملفك الشخصي',
   E'أضف صورتك ونبذتك واهتماماتك. الملفات المكتملة تمنح 25 عملة مرة واحدة.',
   E'افتح تعديل الملف واملأ كل الحقول المطلوبة.\nعُد إلى المهام والكسب واطلب مكافأتك لمرة واحدة.\nتعديل الحقول نفسها مرة أخرى لا يمنح دفعًا إضافيًا.',
   'أكمل الملف', null),
  ('earn_profile_complete', 'fil',
   'Kumpletuhin ang profile',
   E'Idagdag ang photo, bio at interests. Ang kumpletong profile ay may 25 coins isang beses.',
   E'Buksan ang pag-edit ng profile at punan ang lahat ng required.\nBumalik sa Task & Earn at kunin ang one-time reward.\nAng muling pag-edit ng parehong fields ay hindi nagbabayad muli.',
   'Kumpletuhin ang profile', null),
  ('earn_profile_complete', 'fr',
   'Complétez votre profil',
   E'Ajoutez votre photo, votre bio et vos centres d''intérêt. Un profil complet rapporte 25 pièces une fois.',
   E'Ouvrez la modification du profil et remplissez tous les champs requis.\nRevenez dans Tâches et gains et réclamez votre récompense unique.\nModifier à nouveau les mêmes champs ne paie pas deux fois.',
   'Compléter le profil', null),
  ('earn_profile_complete', 'de',
   'Profil vervollständigen',
   E'Füge Foto, Bio und Interessen hinzu. Vollständige Profile bringen einmalig 25 Coins.',
   E'Öffne die Profilbearbeitung und fülle alle Pflichtfelder aus.\nKehre zu Aufgaben & Verdienen zurück und hole deine einmalige Belohnung.\nErneutes Bearbeiten derselben Felder zahlt nicht doppelt.',
   'Profil vervollständigen', null),
  ('earn_profile_complete', 'pt',
   'Complete seu perfil',
   E'Adicione foto, bio e interesses. Perfis completos ganham 25 moedas uma vez.',
   E'Abra a edição de perfil e preencha todos os campos obrigatórios.\nVolte a Tarefas e Ganhos e resgate sua recompensa única.\nEditar os mesmos campos novamente não paga duas vezes.',
   'Completar perfil', null),
  ('earn_profile_complete', 'ru',
   'Заполни профиль',
   E'Добавь фото, описание и интересы. Заполненный профиль приносит 25 монет один раз.',
   E'Открой редактирование профиля и заполни все обязательные поля.\nВернись в «Задания и заработок» и забери разовую награду.\nПовторное редактирование тех же полей не оплачивается дважды.',
   'Заполнить профиль', null),
  ('earn_profile_complete', 'hi',
   'अपनी प्रोफ़ाइल पूरी करें',
   E'अपनी फ़ोटो, बायो और रुचियां जोड़ें। पूरी प्रोफ़ाइल पर एक बार 25 कॉइन मिलते हैं।',
   E'प्रोफ़ाइल संपादन खोलें और सभी आवश्यक फ़ील्ड भरें।\nगोरा और कमाएं पर लौटें और अपना एकमुश्त इनाम लें।\nवही फ़ील्ड दोबारा संपादित करने पर दोबारा भुगतान नहीं होता।',
   'प्रोफ़ाइल पूरी करें', null),
  ('earn_profile_complete', 'id',
   'Lengkapi profilmu',
   E'Tambahkan foto, bio, dan minatmu. Profil lengkap mendapat 25 koin sekali.',
   E'Buka edit profil dan isi semua kolom wajib.\nKembali ke Tugas & Hasilkan dan klaim hadiah sekali.\nMengedit kolom yang sama lagi tidak dibayar dua kali.',
   'Lengkapi profil', null),
  ('earn_profile_complete', 'th',
   'กรอกโปรไฟล์ให้ครบ',
   E'เพิ่มรูปภาพ ประวัติ และความสนใจ โปรไฟล์ที่ครบจะได้รับ 25 เหรียญครั้งเดียว',
   E'เปิดแก้ไขโปรไฟล์และกรอกข้อมูลที่จำเป็นทั้งหมด\nกลับไปที่ภารกิจและรับรางวัลแบบครั้งเดียว\nแก้ไขช่องเดิมซ้ำจะไม่จ่ายอีกครั้ง',
   'กรอกโปรไฟล์ให้ครบ', null),
  ('earn_profile_complete', 'ja',
   'プロフィールを完成',
   E'写真・自己紹介・興味を追加しましょう。完成したプロフィールには25コインを1回進呈します。',
   E'プロフィール編集を開き、必須項目をすべて入力します。\nタスク＆獲得に戻り、一度だけの報酬を受け取ります。\n同じ項目を再編集しても二重には支払われません。',
   'プロフィールを完成', null),
  ('earn_profile_complete', 'ko',
   '프로필 완성하기',
   E'사진, 소개, 관심사를 추가하세요. 프로필을 완성하면 25코인을 한 번 지급합니다.',
   E'프로필 편집을 열고 모든 필수 항목을 입력하세요.\n미션 & 적립으로 돌아와 일회성 보상을 받으세요.\n같은 항목을 다시 수정해도 두 번 지급되지 않습니다.',
   '프로필 완성', null),
  ('earn_profile_complete', 'zh',
   '完善个人资料',
   E'添加照片、简介和兴趣。完善资料可一次性获得 25 金币。',
   E'打开资料编辑并填写所有必填项。\n返回任务与赚取页面领取一次性奖励。\n再次编辑相同内容不会重复发放。',
   '完善资料', null),

  ('earn_first_post', 'es',
   'Comparte tu primera publicación',
   E'Publica tu primera publicación real en el feed. Tu primera publicación aprobada gana 20 monedas.',
   E'Crea una publicación real desde el feed.\nVuelve a Tareas y Gana y reclama la recompensa única.\nLas publicaciones eliminadas o vacías no cuentan.',
   'Crear publicación', null),
  ('earn_first_post', 'ar',
   'شارك أول منشور لك',
   E'انشر أول منشور حقيقي في التغذية. أول منشور معتمد يمنحك 20 عملة.',
   E'أنشئ منشورًا حقيقيًا من التغذية.\nعُد إلى المهام والكسب واطلب المكافأة لمرة واحدة.\nالمنشورات المحذوفة أو الفارغة لا تُحتسب.',
   'أنشئ منشورًا', null),
  ('earn_first_post', 'fil',
   'Ibahagi ang unang post',
   E'Mag-publish ng unang tunay na post sa feed. Ang unang aprubadong post ay may 20 coins.',
   E'Gumawa ng tunay na post mula sa feed.\nBumalik sa Task & Earn at kunin ang one-time reward.\nAng tinanggal o walang laman na post ay hindi kwalipikado.',
   'Gumawa ng post', null),
  ('earn_first_post', 'fr',
   'Publiez votre première publication',
   E'Publiez votre première vraie publication dans le fil. Votre première publication validée rapporte 20 pièces.',
   E'Créez une vraie publication depuis le fil.\nRevenez dans Tâches et gains et réclamez la récompense unique.\nLes publications supprimées ou vides ne comptent pas.',
   'Créer une publication', null),
  ('earn_first_post', 'de',
   'Teile deinen ersten Beitrag',
   E'Veröffentliche deinen ersten echten Feed-Beitrag. Dein erster freigegebener Beitrag bringt 20 Coins.',
   E'Erstelle einen echten Beitrag im Feed.\nKehre zu Aufgaben & Verdienen zurück und hole die einmalige Belohnung.\nGelöschte oder leere Beiträge zählen nicht.',
   'Beitrag erstellen', null),
  ('earn_first_post', 'pt',
   'Compartilhe sua primeira publicação',
   E'Publique sua primeira publicação real no feed. Sua primeira publicação aprovada rende 20 moedas.',
   E'Crie uma publicação real no feed.\nVolte a Tarefas e Ganhos e resgate a recompensa única.\nPublicações excluídas ou vazias não contam.',
   'Criar publicação', null),
  ('earn_first_post', 'ru',
   'Опубликуй первый пост',
   E'Опубликуй первый настоящий пост в ленте. Первый одобренный пост приносит 20 монет.',
   E'Создай настоящий пост в ленте.\nВернись в «Задания и заработок» и забери разовую награду.\nУдалённые или пустые посты не учитываются.',
   'Создать пост', null),
  ('earn_first_post', 'hi',
   'अपनी पहली पोस्ट साझा करें',
   E'फ़ीड में अपनी पहली असली पोस्ट प्रकाशित करें। पहली स्वीकृत पोस्ट से 20 कॉइन मिलते हैं।',
   E'फ़ीड से एक असली पोस्ट बनाएं।\nगोरा और कमाएं पर लौटें और एकमुश्त इनाम लें।\nहटाई गई या खाली पोस्ट मान्य नहीं हैं।',
   'पोस्ट बनाएं', null),
  ('earn_first_post', 'id',
   'Bagikan postingan pertamamu',
   E'Terbitkan postingan feed pertamamu yang asli. Postingan pertama yang disetujui mendapat 20 koin.',
   E'Buat postingan asli dari feed.\nKembali ke Tugas & Hasilkan dan klaim hadiah sekali.\nPostingan yang dihapus atau kosong tidak dihitung.',
   'Buat postingan', null),
  ('earn_first_post', 'th',
   'แชร์โพสต์แรกของคุณ',
   E'เผยแพร่โพสต์ฟีดจริงโพสต์แรกของคุณ โพสต์แรกที่อนุมัติรับ 20 เหรียญ',
   E'สร้างโพสต์จริงจากฟีด\nกลับไปที่ภารกิจและรับรางวัลแบบครั้งเดียว\nโพสต์ที่ลบหรือว่างเปล่าไม่นับ',
   'สร้างโพสต์', null),
  ('earn_first_post', 'ja',
   '最初の投稿をシェア',
   E'フィードに最初の本物の投稿を公開しましょう。最初の承認された投稿で20コイン獲得です。',
   E'フィードから実際の投稿を作成します。\nタスク＆獲得に戻り、一度だけの報酬を受け取ります。\n削除済みまたは空の投稿は対象外です。',
   '投稿を作成', null),
  ('earn_first_post', 'ko',
   '첫 게시물 공유하기',
   E'피드에 첫 실제 게시물을 올리세요. 첫 게시물이 승인되면 20코인을 받습니다.',
   E'피드에서 실제 게시물을 작성하세요.\n미션 & 적립으로 돌아와 일회성 보상을 받으세요.\n삭제되었거나 빈 게시물은 인정되지 않습니다.',
   '게시물 작성', null),
  ('earn_first_post', 'zh',
   '分享你的第一条动态',
   E'在动态中发布你的第一条真实内容。首条通过审核的动态可获得 20 金币。',
   E'从动态页创建一条真实内容。\n返回任务与赚取页面领取一次性奖励。\n已删除或空动态不符合条件。',
   '创建动态', null)
) as v(code, language, title, short_description, instructions, cta_label, share_text)
  on v.code = t.code
on conflict (task_id, language) do update
set title = excluded.title,
    short_description = excluded.short_description,
    description = excluded.description,
    instructions = excluded.instructions,
    cta_label = excluded.cta_label,
    share_text = excluded.share_text,
    updated_at = now();

commit;
