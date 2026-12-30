-- Ad rozetleri — 17 dilde unvan/açıklama çevirisi ve hazır makam unvanları.
--
-- 1) `admin_upsert_name_badge` yalnızca tr/en saklıyordu; uygulama 17 dili
--    desteklediğinden unvan metni ve bilgi kartı açıklaması artık aynı 17 dil
--    anahtarıyla saklanır (boş değerler kayda yazılmaz; uygulama eksik dili
--    İngilizce → Türkçe → ilk dolu değer sırasıyla çözer).
-- 2) Ağır çerçeveli, eğlenceli hazır makam unvanları eklenir. Yeni rozet
--    tasarımları (`heavy_royal`, `heavy_comic`, `heavy_pop`, `heavy_tech`,
--    `heavy_blaze`) istemci kodunda tanımlıdır; bu migration yalnızca hazır
--    kayıtları 17 dilde çevirisiyle birlikte tohumlar. Yönetici bunları
--    Kullanıcılar sayfasından atayabilir ya da kendi unvanını yazabilir.

begin;

create or replace function public.admin_upsert_name_badge(
  p_id uuid default null::uuid,
  p_code text default null::text,
  p_kind text default 'tick'::text,
  p_label jsonb default '{}'::jsonb,
  p_description jsonb default '{}'::jsonb,
  p_design text default 'plain'::text,
  p_icon text default null::text,
  p_color text default '#7C3AED'::text,
  p_color_secondary text default null::text,
  p_text_color text default null::text,
  p_placement_profile text default 'after'::text,
  p_placement_feed text default 'after'::text,
  p_placement_list text default 'after'::text,
  p_tick_order text default 'after'::text,
  p_sort_order smallint default null::smallint,
  p_is_active boolean default true,
  p_reason text default null::text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  -- Uygulamanın desteklediği diller (app/src/i18n/languages.ts ile birebir).
  v_locales text[] := array[
    'tr', 'en', 'es', 'fil', 'ko', 'zh', 'ar', 'pt', 'hi',
    'ja', 'fr', 'de', 'ru', 'id', 'th', 'ms', 'fa'
  ];
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_kind text := lower(btrim(coalesce(p_kind, 'tick')));
  v_design text := lower(btrim(coalesce(p_design, 'plain')));
  v_icon text := nullif(btrim(coalesce(p_icon, '')), '');
  v_color text := lower(btrim(coalesce(p_color, '')));
  v_secondary text := nullif(lower(btrim(coalesce(p_color_secondary, ''))), '');
  v_text_color text := nullif(lower(btrim(coalesce(p_text_color, ''))), '');
  v_pp text := lower(btrim(coalesce(p_placement_profile, 'after')));
  v_pf text := lower(btrim(coalesce(p_placement_feed, 'after')));
  v_pl text := lower(btrim(coalesce(p_placement_list, 'after')));
  v_tick_order text := lower(btrim(coalesce(p_tick_order, 'after')));
  v_label jsonb := '{}'::jsonb;
  v_description jsonb := '{}'::jsonb;
  v_lang text;
  v_text text;
  v_row public.name_badges;
  v_before jsonb;
  v_sort smallint;
begin
  perform public.admin_require('name_badges.manage');

  if v_code !~ '^[a-z0-9_]{3,40}$' then
    raise exception 'invalid_name_badge_code';
  end if;
  if v_kind not in ('tick', 'title') then
    raise exception 'invalid_name_badge_kind';
  end if;
  if p_label is not null and jsonb_typeof(p_label) <> 'object' then
    raise exception 'invalid_name_badge_label';
  end if;
  foreach v_lang in array v_locales loop
    v_text := left(btrim(coalesce(p_label ->> v_lang, '')), 40);
    if v_text <> '' then
      v_label := v_label || jsonb_build_object(v_lang, v_text);
    end if;
  end loop;
  if v_kind = 'title' and v_label = '{}'::jsonb then
    raise exception 'invalid_name_badge_label';
  end if;
  if p_description is not null and jsonb_typeof(p_description) <> 'object' then
    raise exception 'invalid_name_badge_description';
  end if;
  foreach v_lang in array v_locales loop
    v_text := left(btrim(coalesce(p_description ->> v_lang, '')), 240);
    if v_text <> '' then
      v_description := v_description || jsonb_build_object(v_lang, v_text);
    end if;
  end loop;
  if v_design !~ '^[a-z0-9_]{2,40}$' then
    raise exception 'invalid_name_badge_design';
  end if;
  if v_icon is not null and v_icon !~ '^[a-z0-9-]{2,40}$' then
    raise exception 'invalid_name_badge_icon';
  end if;
  if v_color !~ '^#[0-9a-f]{6}$' then
    raise exception 'invalid_name_badge_color';
  end if;
  if v_secondary is not null and v_secondary !~ '^#[0-9a-f]{6}$' then
    raise exception 'invalid_name_badge_color';
  end if;
  if v_text_color is not null and v_text_color !~ '^#[0-9a-f]{6}$' then
    raise exception 'invalid_name_badge_color';
  end if;
  if v_pp not in ('before', 'after')
     or v_pf not in ('before', 'after')
     or v_pl not in ('before', 'after') then
    raise exception 'invalid_name_badge_placement';
  end if;
  if v_tick_order not in ('before', 'after') then
    raise exception 'invalid_name_badge_placement';
  end if;
  if p_sort_order is not null and (p_sort_order < 1 or p_sort_order > 1000) then
    raise exception 'invalid_name_badge_sort';
  end if;

  if exists (
    select 1 from public.name_badges b
    where b.code = v_code and (p_id is null or b.id <> p_id)
  ) then
    raise exception 'name_badge_code_exists';
  end if;

  if p_id is null then
    v_sort := coalesce(
      p_sort_order,
      (select (coalesce(max(sort_order), 0) + 10)::smallint from public.name_badges)
    );

    insert into public.name_badges (
      code, kind, label, description, design, icon, color, color_secondary, text_color,
      placement_profile, placement_feed, placement_list, tick_order,
      sort_order, is_active
    )
    values (
      v_code, v_kind, v_label, v_description, v_design, v_icon, v_color, v_secondary, v_text_color,
      v_pp, v_pf, v_pl, v_tick_order, v_sort, coalesce(p_is_active, true)
    )
    returning * into v_row;

    perform public.admin_log(
      'name_badge_created', 'name_badges', v_row.id::text,
      null, to_jsonb(v_row), nullif(btrim(coalesce(p_reason, '')), '')
    );
  else
    select to_jsonb(b) into v_before from public.name_badges b where b.id = p_id;
    if v_before is null then
      raise exception 'name_badge_not_found';
    end if;

    update public.name_badges
    set
      code = v_code,
      kind = v_kind,
      label = v_label,
      description = v_description,
      design = v_design,
      icon = v_icon,
      color = v_color,
      color_secondary = v_secondary,
      text_color = v_text_color,
      placement_profile = v_pp,
      placement_feed = v_pf,
      placement_list = v_pl,
      tick_order = v_tick_order,
      sort_order = coalesce(
        p_sort_order,
        (select sort_order from public.name_badges where id = p_id)
      ),
      is_active = coalesce(p_is_active, true),
      updated_at = now()
    where id = p_id
    returning * into v_row;

    perform public.admin_log(
      'name_badge_updated', 'name_badges', v_row.id::text,
      v_before, to_jsonb(v_row), nullif(btrim(coalesce(p_reason, '')), '')
    );
  end if;

  return to_jsonb(v_row);
end;
$function$;

revoke all on function public.admin_upsert_name_badge(
  uuid, text, text, jsonb, jsonb, text, text, text, text, text, text, text, text, text, smallint, boolean, text
) from public;
revoke all on function public.admin_upsert_name_badge(
  uuid, text, text, jsonb, jsonb, text, text, text, text, text, text, text, text, text, smallint, boolean, text
) from anon;
grant execute on function public.admin_upsert_name_badge(
  uuid, text, text, jsonb, jsonb, text, text, text, text, text, text, text, text, text, smallint, boolean, text
) to authenticated;

-- ---------------------------------------------------------------------------
-- Hazır makam unvanları (17 dilde unvan + açıklama).
-- Kod daha önce elle oluşturulduysa dokunulmaz (on conflict do nothing).
-- ---------------------------------------------------------------------------
insert into public.name_badges (
  code, kind, label, description, design, icon, color, color_secondary, text_color,
  placement_profile, placement_feed, placement_list, tick_order, sort_order, is_active
)
values
  (
    'platform_owner',
    'title',
    $j${
      "tr": "Platformun Sahibi",
      "en": "Platform Owner",
      "es": "Dueño de la plataforma",
      "fil": "May-ari ng Platform",
      "ko": "플랫폼 소유자",
      "zh": "平台所有者",
      "ar": "مالك المنصة",
      "pt": "Dono da Plataforma",
      "hi": "प्लेटफ़ॉर्म का मालिक",
      "ja": "プラットフォーム所有者",
      "fr": "Propriétaire de la plateforme",
      "de": "Plattforminhaber",
      "ru": "Владелец платформы",
      "id": "Pemilik Platform",
      "th": "เจ้าของแพลตฟอร์ม",
      "ms": "Pemilik Platform",
      "fa": "مالک پلتفرم"
    }$j$::jsonb,
    $j${
      "tr": "Sigo platformunun sahibi ve kurucusu. Platformun geleceğine yön veren isim.",
      "en": "Owner and founder of the Sigo platform. The person shaping the future of the platform.",
      "es": "Dueño y fundador de la plataforma Sigo. La persona que marca el futuro de la plataforma.",
      "fil": "May-ari at tagapagtatag ng Sigo platform. Ang taong humuhubog sa kinabukasan ng platform.",
      "ko": "Sigo 플랫폼의 소유자이자 창립자입니다. 플랫폼의 미래를 이끄는 사람입니다.",
      "zh": "Sigo 平台的所有者兼创始人，决定平台未来方向的人。",
      "ar": "مالك ومؤسس منصة Sigo. الشخص الذي يرسم مستقبل المنصة.",
      "pt": "Dono e fundador da plataforma Sigo. A pessoa que define o futuro da plataforma.",
      "hi": "Sigo प्लेटफ़ॉर्म के मालिक और संस्थापक। प्लेटफ़ॉर्म के भविष्य को दिशा देने वाला व्यक्ति।",
      "ja": "Sigoプラットフォームのオーナー兼創設者。プラットフォームの未来を決める人物です。",
      "fr": "Propriétaire et fondateur de la plateforme Sigo. La personne qui façonne l'avenir de la plateforme.",
      "de": "Inhaber und Gründer der Sigo-Plattform. Die Person, die die Zukunft der Plattform gestaltet.",
      "ru": "Владелец и основатель платформы Sigo. Человек, определяющий будущее платформы.",
      "id": "Pemilik dan pendiri platform Sigo. Orang yang menentukan masa depan platform.",
      "th": "เจ้าของและผู้ก่อตั้งแพลตฟอร์ม Sigo ผู้กำหนดทิศทางอนาคตของแพลตฟอร์ม",
      "ms": "Pemilik dan pengasas platform Sigo. Individu yang menentukan masa depan platform.",
      "fa": "مالک و بنیان‌گذار پلتفرم Sigo. فردی که آینده پلتفرم را رقم می‌زند."
    }$j$::jsonb,
    'heavy_royal', 'diamond', '#ffc93c', '#d97706', '#ffe9a8',
    'after', 'after', 'after', 'after', 2, true
  ),
  (
    'platform_dev',
    'title',
    $j${
      "tr": "Platformun Yazılımcısı",
      "en": "Platform Developer",
      "es": "Desarrollador de la plataforma",
      "fil": "Developer ng Platform",
      "ko": "플랫폼 개발자",
      "zh": "平台开发者",
      "ar": "مطوّر المنصة",
      "pt": "Desenvolvedor da Plataforma",
      "hi": "प्लेटफ़ॉर्म डेवलपर",
      "ja": "プラットフォーム開発者",
      "fr": "Développeur de la plateforme",
      "de": "Plattformentwickler",
      "ru": "Разработчик платформы",
      "id": "Pengembang Platform",
      "th": "นักพัฒนาแพลตฟอร์ม",
      "ms": "Pembangun Platform",
      "fa": "توسعه‌دهنده پلتفرم"
    }$j$::jsonb,
    $j${
      "tr": "Sigo platformunu geliştiren yazılımcı. Uygulamanın perde arkasındaki mimarı.",
      "en": "The developer who builds the Sigo platform. The architect behind the scenes.",
      "es": "El desarrollador que construye la plataforma Sigo. El arquitecto detrás de escena.",
      "fil": "Ang developer na bumubuo ng Sigo platform. Ang arkitekto sa likod ng mga eksena.",
      "ko": "Sigo 플랫폼을 만드는 개발자입니다. 무대 뒤의 설계자입니다.",
      "zh": "打造 Sigo 平台的开发者，幕后的架构师。",
      "ar": "المطوّر الذي يبني منصة Sigo. المهندس المعماري خلف الكواليس.",
      "pt": "O desenvolvedor que constrói a plataforma Sigo. O arquiteto por trás das cenas.",
      "hi": "Sigo प्लेटफ़ॉर्म बनाने वाला डेवलपर। पर्दे के पीछे का वास्तुकार।",
      "ja": "Sigoプラットフォームを作る開発者。舞台裏の設計者です。",
      "fr": "Le développeur qui construit la plateforme Sigo. L'architecte en coulisses.",
      "de": "Der Entwickler, der die Sigo-Plattform baut. Der Architekt hinter den Kulissen.",
      "ru": "Разработчик, создающий платформу Sigo. Архитектор за кулисами.",
      "id": "Pengembang yang membangun platform Sigo. Arsitek di balik layar.",
      "th": "นักพัฒนาที่สร้างแพลตฟอร์ม Sigo สถาปนิกเบื้องหลัง",
      "ms": "Pembangun yang membina platform Sigo. Arkitek di sebalik tabir.",
      "fa": "توسعه‌دهنده‌ای که پلتفرم Sigo را می‌سازد. معمار پشت صحنه."
    }$j$::jsonb,
    'heavy_tech', 'code-slash', '#14f195', '#06b6d4', null,
    'after', 'after', 'after', 'after', 3, true
  ),
  (
    'staff',
    'title',
    $j${
      "tr": "Yetkili",
      "en": "Official",
      "es": "Oficial",
      "fil": "Opisyal",
      "ko": "운영 요원",
      "zh": "官方人员",
      "ar": "مسؤول رسمي",
      "pt": "Oficial",
      "hi": "आधिकारिक",
      "ja": "公式担当",
      "fr": "Officiel",
      "de": "Offiziell",
      "ru": "Официальный сотрудник",
      "id": "Resmi",
      "th": "เจ้าหน้าที่",
      "ms": "Rasmi",
      "fa": "مسئول رسمی"
    }$j$::jsonb,
    $j${
      "tr": "Sigo ekibinin yetkili üyesi. Resmî işlemlerde ve destek taleplerinde sana yardımcı olur.",
      "en": "An official member of the Sigo team. Helps you with official matters and support requests.",
      "es": "Miembro oficial del equipo de Sigo. Te ayuda con trámites oficiales y solicitudes de soporte.",
      "fil": "Opisyal na miyembro ng Sigo team. Tumutulong sa mga opisyal na usapin at kahilingan sa suporta.",
      "ko": "Sigo 팀의 공식 멤버입니다. 공식 업무와 지원 요청을 도와드립니다.",
      "zh": "Sigo 团队的官方成员，协助处理官方事务与支持请求。",
      "ar": "عضو رسمي في فريق Sigo. يساعدك في الأمور الرسمية وطلبات الدعم.",
      "pt": "Membro oficial da equipe Sigo. Ajuda em assuntos oficiais e pedidos de suporte.",
      "hi": "Sigo टीम का आधिकारिक सदस्य। आधिकारिक कामों और सहायता अनुरोधों में मदद करता है।",
      "ja": "Sigoチームの公式メンバー。公式の手続きやサポート依頼をサポートします。",
      "fr": "Membre officiel de l'équipe Sigo. Vous aide pour les démarches officielles et les demandes d'assistance.",
      "de": "Offizielles Mitglied des Sigo-Teams. Hilft bei offiziellen Anliegen und Support-Anfragen.",
      "ru": "Официальный представитель команды Sigo. Помогает в официальных вопросах и обращениях в поддержку.",
      "id": "Anggota resmi tim Sigo. Membantu urusan resmi dan permintaan dukungan.",
      "th": "สมาชิกอย่างเป็นทางการของทีม Sigo ช่วยเหลือเรื่องทางการและคำขอความช่วยเหลือ",
      "ms": "Anggota rasmi pasukan Sigo. Membantu urusan rasmi dan permintaan sokongan.",
      "fa": "عضو رسمی تیم Sigo. در امور رسمی و درخواست‌های پشتیبانی به شما کمک می‌کند."
    }$j$::jsonb,
    'heavy_blaze', 'shield-checkmark', '#2563eb', '#22d3ee', null,
    'after', 'after', 'after', 'after', 4, true
  ),
  (
    'sigo_girl',
    'title',
    $j${
      "tr": "Sigo Kızı",
      "en": "Sigo Girl",
      "es": "Chica Sigo",
      "fil": "Sigo Girl",
      "ko": "시고 걸",
      "zh": "Sigo 女孩",
      "ar": "فتاة Sigo",
      "pt": "Garota Sigo",
      "hi": "Sigo गर्ल",
      "ja": "Sigoガール",
      "fr": "Sigo Girl",
      "de": "Sigo-Mädchen",
      "ru": "Девушка Sigo",
      "id": "Gadis Sigo",
      "th": "สาว Sigo",
      "ms": "Gadis Sigo",
      "fa": "دختر Sigo"
    }$j$::jsonb,
    $j${
      "tr": "Sigo'nun neşeli resmî yüzü. Sorularında, etkinliklerde ve sohbette sana eşlik eder.",
      "en": "The cheerful official face of Sigo. Joins you in questions, events and chat.",
      "es": "El rostro oficial y alegre de Sigo. Te acompaña en preguntas, eventos y chats.",
      "fil": "Ang masayahing opisyal na mukha ng Sigo. Kasama mo sa mga tanong, event at chat.",
      "ko": "Sigo의 밝은 공식 얼굴입니다. 질문, 이벤트, 채팅에서 함께합니다.",
      "zh": "Sigo 开朗的官方形象，在提问、活动和聊天中陪伴你。",
      "ar": "الوجه الرسمي المرح لـ Sigo. ترافقك في الأسئلة والفعاليات والدردشة.",
      "pt": "O rosto oficial e alegre do Sigo. Acompanha você em perguntas, eventos e conversas.",
      "hi": "Sigo का हँसमुख आधिकारिक चेहरा। सवालों, इवेंट्स और चैट में आपके साथ रहती है।",
      "ja": "Sigoの明るい公式キャラクター。質問やイベント、チャットであなたと一緒にいます。",
      "fr": "Le visage officiel et joyeux de Sigo. Vous accompagne dans les questions, les événements et le chat.",
      "de": "Das fröhliche offizielle Gesicht von Sigo. Begleitet dich bei Fragen, Events und im Chat.",
      "ru": "Весёлое официальное лицо Sigo. Сопровождает тебя в вопросах, событиях и чате.",
      "id": "Wajah resmi Sigo yang ceria. Menemanimu dalam pertanyaan, acara, dan obrolan.",
      "th": "ใบหน้าอย่างเป็นทางการที่ร่าเริงของ Sigo อยู่เคียงข้างคุณในคำถาม กิจกรรม และแชท",
      "ms": "Wajah rasmi Sigo yang ceria. Menemani anda dalam soalan, acara dan sembang.",
      "fa": "چهره رسمی و شاد Sigo. در پرسش‌ها، رویدادها و گفتگو همراه شماست."
    }$j$::jsonb,
    'heavy_pop', 'heart', '#ff2d95', '#a855f7', null,
    'after', 'after', 'after', 'after', 5, true
  )
on conflict (code) do nothing;

-- ---------------------------------------------------------------------------
-- Migration version row
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230760000', 'name_badge_role_titles')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
