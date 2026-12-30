-- ============================================================================
-- Şikayet sonuç bildirimleri + "Mahkeme" sohbet odası
-- ============================================================================
--
-- A) Şikayet edene sonuç bilgisi (uygulama diline göre, 17 dil):
--    · Şikayet incelemeye alınınca: "izlemeye aldık, bu biraz zaman alabilir".
--    · Şikayet çözülünce: "yaptırım uygulandı, teşekkür ederiz".
--    · Şikayet edilen hesap banlanınca (şikayet aylar önce açılmış olsa bile):
--      "2 ay önce bildirdiğiniz @kisi hesabı yasaklandı, teşekkür ederiz".
--    · Şikayet edilen hesap silinince: "2 ay önce bildirdiğiniz @kisi hesabı
--      silindi, teşekkür ederiz".
--    Bildirimler `kind = 'system'` + sunucuda çevrilmiş data.title/body olarak
--    yazılır (eski istemciler de 'system' türünü güvenle çizer). push_queue
--    satırı açıkça eklenir; alıcı diline göre başlık/gövde içerir.
--    Dedupe: `notifications_report_outcome_uidx (user_id, group_key)` +
--    group_key `report:<olay>:<id>`.
--    Olaylar canlı paylaşılan fonksiyonlar yeniden tanımlanmadan EK tetikleyicilerle
--    yakalanır:
--      · reports AFTER UPDATE OF status   → reviewing / resolved (sanction)
--      · profiles_private AFTER UPDATE OF status ('suspended') → banned
--      · reports BEFORE DELETE             → deleted (hesap imhası bu satırları siler)
--    `actor_id` daima NULL'dır: erase_personal_data `actor_id = p_uid` satırlarını
--    da sildiği için başka kullanıcılara yazılan bildirimler etkilenmez.
--
-- B) Mahkeme odası: yönetici bir şikayette "Mahkeme kur" derse yönetici +
--    şikayet eden + şikayet edilen ile grup odası açılır (settings.court=true).
--    Yönetici odadan: şikayet edileni banlar (hesap hemen askıya alınır ve
--    odadan çıkarılır; taraflar sistem mesajıyla görür), hesabı siler (süper
--    yönetici + kurtarma arşivi), odayı kapatır (arşiv, salt okunur) veya
--    sohbeti siler. Mevcut `admin_ban_user` / `admin_hard_delete_user` yeniden
--    tanımlanmaz; onlara yetki ve hata sözleşmesiyle devredilir.
--
-- Yeni fonksiyonlar/Tablo; mevcut canlı tanımlar değiştirilmez.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Bildirim dedupe indeksi
-- ---------------------------------------------------------------------------
create unique index if not exists notifications_report_outcome_uidx
  on public.notifications (user_id, group_key)
  where group_key like 'report:%';

-- ---------------------------------------------------------------------------
-- 2) Çeviri yardımcıları
-- ---------------------------------------------------------------------------

-- "2 ay önce", "3 gün önce", "az önce" ... (rapor yaşı; kullanıcı dili).
create or replace function public.report_age_phrase(p_at timestamptz, p_lang text)
returns text
language plpgsql
stable
set search_path = public, pg_temp
as $$
declare
  v_lang text := coalesce(nullif(btrim(coalesce(p_lang, '')), ''), 'en');
  v_diff interval := greatest(interval '0', now() - coalesce(p_at, now()));
  v_n integer;
  v_secs double precision;
  v_unit text;
begin
  if v_diff < interval '1 hour' then
    return case v_lang
      when 'tr' then 'az önce'
      when 'ar' then 'قبل قليل'
      when 'de' then 'gerade eben'
      when 'es' then 'hace un momento'
      when 'fa' then 'لحظاتی پیش'
      when 'fil' then 'kanina lang'
      when 'fr' then 'à l’instant'
      when 'hi' then 'अभी-अभी'
      when 'id' then 'baru saja'
      when 'ja' then 'たった今'
      when 'ko' then '방금 전'
      when 'ms' then 'baru sahaja'
      when 'pt' then 'agora mesmo'
      when 'ru' then 'только что'
      when 'th' then 'เมื่อสักครู่'
      when 'zh' then '刚刚'
      else 'just now'
    end;
  end if;

  v_secs := extract(epoch from v_diff);
  if v_diff < interval '1 day' then
    v_unit := 'hour';
    v_n := greatest(1, floor(v_secs / 3600)::int);
  elsif v_diff < interval '30 days' then
    v_unit := 'day';
    v_n := greatest(1, floor(v_secs / 86400)::int);
  elsif v_diff < interval '365 days' then
    v_unit := 'month';
    v_n := greatest(1, floor(v_secs / 86400 / 30)::int);
  else
    v_unit := 'year';
    v_n := greatest(1, floor(v_secs / 86400 / 365)::int);
  end if;

  return case v_lang
    when 'tr' then v_n || case v_unit
      when 'hour' then ' saat önce'
      when 'day' then ' gün önce'
      when 'month' then ' ay önce'
      else ' yıl önce' end
    when 'en' then v_n || case v_unit
      when 'hour' then case when v_n = 1 then ' hour ago' else ' hours ago' end
      when 'day' then case when v_n = 1 then ' day ago' else ' days ago' end
      when 'month' then case when v_n = 1 then ' month ago' else ' months ago' end
      else case when v_n = 1 then ' year ago' else ' years ago' end end
    when 'ar' then 'قبل ' || v_n || case v_unit
      when 'hour' then ' ساعة'
      when 'day' then ' يوم'
      when 'month' then ' أشهر'
      else ' سنة' end
    when 'de' then 'vor ' || v_n || case v_unit
      when 'hour' then ' Stunden'
      when 'day' then ' Tagen'
      when 'month' then ' Monaten'
      else ' Jahren' end
    when 'es' then 'hace ' || v_n || case v_unit
      when 'hour' then ' horas'
      when 'day' then ' días'
      when 'month' then ' meses'
      else ' años' end
    when 'fa' then v_n || case v_unit
      when 'hour' then ' ساعت پیش'
      when 'day' then ' روز پیش'
      when 'month' then ' ماه پیش'
      else ' سال پیش' end
    when 'fil' then v_n || case v_unit
      when 'hour' then ' oras ang nakalipas'
      when 'day' then ' araw ang nakalipas'
      when 'month' then ' buwan ang nakalipas'
      else ' taon ang nakalipas' end
    when 'fr' then 'il y a ' || v_n || case v_unit
      when 'hour' then ' heures'
      when 'day' then ' jours'
      when 'month' then ' mois'
      else ' ans' end
    when 'hi' then v_n || case v_unit
      when 'hour' then ' घंटे पहले'
      when 'day' then ' दिन पहले'
      when 'month' then ' महीने पहले'
      else ' साल पहले' end
    when 'id' then v_n || case v_unit
      when 'hour' then ' jam yang lalu'
      when 'day' then ' hari yang lalu'
      when 'month' then ' bulan yang lalu'
      else ' tahun yang lalu' end
    when 'ja' then v_n || case v_unit
      when 'hour' then '時間前'
      when 'day' then '日前'
      when 'month' then 'か月前'
      else '年前' end
    when 'ko' then v_n || case v_unit
      when 'hour' then '시간 전'
      when 'day' then '일 전'
      when 'month' then '개월 전'
      else '년 전' end
    when 'ms' then v_n || case v_unit
      when 'hour' then ' jam lalu'
      when 'day' then ' hari lalu'
      when 'month' then ' bulan lalu'
      else ' tahun lalu' end
    when 'pt' then 'há ' || v_n || case v_unit
      when 'hour' then ' horas'
      when 'day' then ' dias'
      when 'month' then ' meses'
      else ' anos' end
    when 'ru' then v_n || case v_unit
      when 'hour' then ' ч. назад'
      when 'day' then ' дн. назад'
      when 'month' then ' мес. назад'
      else ' г. назад' end
    when 'th' then v_n || case v_unit
      when 'hour' then ' ชั่วโมงที่แล้ว'
      when 'day' then ' วันที่แล้ว'
      when 'month' then ' เดือนที่แล้ว'
      else ' ปีที่แล้ว' end
    when 'zh' then v_n || case v_unit
      when 'hour' then ' 小时前'
      when 'day' then ' 天前'
      when 'month' then ' 个月前'
      else ' 年前' end
    else v_n || case v_unit
      when 'hour' then case when v_n = 1 then ' hour ago' else ' hours ago' end
      when 'day' then case when v_n = 1 then ' day ago' else ' days ago' end
      when 'month' then case when v_n = 1 then ' month ago' else ' months ago' end
      else case when v_n = 1 then ' year ago' else ' years ago' end end
  end;
end;
$$;

-- Adı çözülemeyen (silinmiş/tombstone) hesaplar için dil-bazlı genel ad.
create or replace function public.report_outcome_generic_name(p_lang text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select case coalesce(nullif(btrim(coalesce(p_lang, '')), ''), 'en')
    when 'tr' then 'bildirdiğiniz kişi'
    when 'ar' then 'الشخص الذي أبلغت عنه'
    when 'de' then 'die von dir gemeldete Person'
    when 'es' then 'la persona que denunciaste'
    when 'fa' then 'فردی که گزارش دادید'
    when 'fil' then 'taong iniulat mo'
    when 'fr' then 'la personne que vous avez signalée'
    when 'hi' then 'जिस व्यक्ति की आपने रिपोर्ट की'
    when 'id' then 'orang yang kamu laporkan'
    when 'ja' then '通報された相手'
    when 'ko' then '신고한 사용자'
    when 'ms' then 'orang yang anda laporkan'
    when 'pt' then 'a pessoa que você denunciou'
    when 'ru' then 'пользователь, на которого вы пожаловались'
    when 'th' then 'ผู้ที่คุณรายงาน'
    when 'zh' then '你举报的用户'
    else 'the person you reported'
  end;
$$;

-- Şikayet edilen hesabın görünen adı: ad soyad → @kullanıcı adı → genel ad.
create or replace function public.report_outcome_display_name(p_uid uuid, p_lang text)
returns text
language plpgsql
stable
set search_path = public, pg_temp
as $$
declare
  v_name text;
begin
  select coalesce(
           nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''),
           case
             when p.username is not null and left(p.username, 8) <> 'deleted_' then '@' || p.username
           end
         )
    into v_name
    from public.profiles p
   where p.id = p_uid;
  return coalesce(nullif(btrim(coalesce(v_name, '')), ''), public.report_outcome_generic_name(p_lang));
end;
$$;

-- Şikayet sonucu bildirim metni (başlık + gövde), kullanıcının uygulama dilinde.
-- p_outcome: reviewing | sanction | banned | deleted
create or replace function public.report_outcome_message(
  p_outcome text,
  p_lang text,
  p_name text,
  p_at timestamptz
)
returns jsonb
language plpgsql
stable
set search_path = public, pg_temp
as $$
declare
  v_lang text := coalesce(nullif(btrim(coalesce(p_lang, '')), ''), 'en');
  v_outcome text := case when p_outcome in ('reviewing', 'sanction', 'banned', 'deleted') then p_outcome else 'sanction' end;
  v_name text := coalesce(nullif(btrim(coalesce(p_name, '')), ''), public.report_outcome_generic_name(v_lang));
  v_age text := public.report_age_phrase(p_at, v_lang);
  v_title text;
  v_body text;
begin
  if v_outcome = 'reviewing' then
    v_title := case v_lang
      when 'tr' then 'Şikayetiniz incelemede'
      when 'ar' then 'بلاغك قيد المراجعة'
      when 'de' then 'Deine Meldung wird geprüft'
      when 'es' then 'Tu denuncia está en revisión'
      when 'fa' then 'گزارش شما در حال بررسی است'
      when 'fil' then 'Sinusuri na ang iyong reklamo'
      when 'fr' then 'Votre signalement est en cours d’examen'
      when 'hi' then 'आपकी रिपोर्ट की समीक्षा हो रही है'
      when 'id' then 'Laporanmu sedang ditinjau'
      when 'ja' then '通報を確認中です'
      when 'ko' then '신고가 검토 중입니다'
      when 'ms' then 'Laporan anda sedang disemak'
      when 'pt' then 'Sua denúncia está em análise'
      when 'ru' then 'Ваша жалоба на рассмотрении'
      when 'th' then 'กำลังตรวจสอบรายงานของคุณ'
      when 'zh' then '你的举报正在审核中'
      else 'Your report is under review'
    end;
  else
    v_title := case v_lang
      when 'tr' then 'Şikayetiniz sonuçlandı'
      when 'ar' then 'تمت معالجة بلاغك'
      when 'de' then 'Deine Meldung wurde bearbeitet'
      when 'es' then 'Tu denuncia ha sido resuelta'
      when 'fa' then 'گزارش شما رسیدگی شد'
      when 'fil' then 'Naresolba na ang iyong reklamo'
      when 'fr' then 'Votre signalement a été traité'
      when 'hi' then 'आपकी रिपोर्ट का समाधान हो गया है'
      when 'id' then 'Laporanmu telah diselesaikan'
      when 'ja' then '通報への対応が完了しました'
      when 'ko' then '신고 처리가 완료되었습니다'
      when 'ms' then 'Laporan anda telah diselesaikan'
      when 'pt' then 'Sua denúncia foi resolvida'
      when 'ru' then 'Ваша жалоба рассмотрена'
      when 'th' then 'รายงานของคุณได้รับการดำเนินการแล้ว'
      when 'zh' then '你的举报已处理完成'
      else 'Your report has been resolved'
    end;
  end if;

  if v_outcome = 'reviewing' then
    v_body := case v_lang
      when 'tr' then '{name} hakkındaki şikayetinizi izlemeye aldık. Bu biraz zaman alabilir; sonuçlandığında sizi bilgilendireceğiz.'
      when 'ar' then 'أخذنا بلاغك عن {name} قيد المراجعة. قد يستغرق هذا بعض الوقت؛ وسنبلغك عند صدور النتيجة.'
      when 'de' then 'Wir haben deine Meldung über {name} in Prüfung genommen. Das kann etwas dauern; wir informieren dich, sobald sie bearbeitet ist.'
      when 'es' then 'Hemos puesto en revisión tu denuncia sobre {name}. Esto puede tardar un poco; te avisaremos cuando se resuelva.'
      when 'fa' then 'گزارش شما درباره {name} در حال بررسی است. این ممکن است کمی زمان ببرد؛ پس از نتیجه به شما اطلاع می‌دهیم.'
      when 'fil' then 'Isinailalim na sa pagsusuri ang reklamo mo tungkol kay {name}. Maaaring tumagal ito; aabisuhan ka namin kapag naresolba na.'
      when 'fr' then 'Votre signalement concernant {name} est en cours d’examen. Cela peut prendre un peu de temps ; nous vous préviendrons dès que ce sera résolu.'
      when 'hi' then '{name} के बारे में आपकी रिपोर्ट समीक्षा में ले ली गई है। इसमें कुछ समय लग सकता है; समाधान होने पर हम आपको सूचित करेंगे।'
      when 'id' then 'Laporanmu tentang {name} sedang kami tinjau. Ini mungkin memerlukan waktu; kami akan memberi tahu setelah selesai.'
      when 'ja' then '{name} に関する通報を確認中です。少し時間がかかる場合がありますが、解決次第お知らせします。'
      when 'ko' then '{name}에 대한 신고를 검토 중입니다. 다소 시간이 걸릴 수 있으며, 처리되면 알려드리겠습니다.'
      when 'ms' then 'Laporan anda tentang {name} sedang disemak. Ini mungkin mengambil sedikit masa; kami akan memaklumkan setelah selesai.'
      when 'pt' then 'Sua denúncia sobre {name} está em análise. Isso pode levar algum tempo; avisaremos quando for resolvida.'
      when 'ru' then 'Ваша жалоба на {name} принята на рассмотрение. Это может занять некоторое время; мы сообщим, когда будет результат.'
      when 'th' then 'เราได้รับรายงานเกี่ยวกับ {name} ไว้ตรวจสอบแล้ว อาจใช้เวลาสักพัก เราจะแจ้งให้ทราบเมื่อดำเนินการเสร็จ'
      when 'zh' then '你关于 {name} 的举报已进入审核。这可能需要一些时间，处理完成后我们会通知你。'
      else 'We have taken your report about {name} under review. This may take some time; we will let you know once it is resolved.'
    end;
  elsif v_outcome = 'sanction' then
    v_body := case v_lang
      when 'tr' then '{age} bildirdiğiniz {name} hakkında yaptırım uygulandı. Desteğiniz için teşekkür ederiz.'
      when 'ar' then 'تم اتخاذ إجراء ضد {name} الذي أبلغت عنه {age}. شكرًا لدعمك.'
      when 'de' then 'Gegen {name}, den du {age} gemeldet hast, wurde eine Maßnahme ergriffen. Danke für deine Unterstützung.'
      when 'es' then 'Se ha tomado una medida contra {name}, a quien denunciaste {age}. Gracias por tu apoyo.'
      when 'fa' then 'علیه {name} که {age} گزارش داده بودید اقدام شد. از حمایت شما سپاسگزاریم.'
      when 'fil' then 'May aksiyon nang ginawa laban kay {name}, na iniulat mo {age}. Salamat sa suporta.'
      when 'fr' then 'Une mesure a été prise contre {name}, que vous avez signalé {age}. Merci pour votre soutien.'
      when 'hi' then '{age} आपने जिस {name} की रिपोर्ट की थी, उसके खिलाफ कार्रवाई की गई है। आपके सहयोग के लिए धन्यवाद।'
      when 'id' then 'Tindakan telah diambil terhadap {name} yang kamu laporkan {age}. Terima kasih atas dukunganmu.'
      when 'ja' then '{age}通報された {name} に対して措置が取られました。ご協力ありがとうございます。'
      when 'ko' then '{age} 신고하신 {name}에 대해 조치가 취해졌습니다. 협조해 주셔서 감사합니다.'
      when 'ms' then 'Tindakan telah diambil terhadap {name} yang anda laporkan {age}. Terima kasih atas sokongan anda.'
      when 'pt' then 'Uma medida foi tomada contra {name}, que você denunciou {age}. Obrigado pelo seu apoio.'
      when 'ru' then 'Приняты меры в отношении пользователя {name}, на которого вы пожаловались {age}. Спасибо за поддержку.'
      when 'th' then 'มีการดำเนินการกับ {name} ที่คุณรายงานไว้ {age} ขอบคุณที่ช่วยดูแล'
      when 'zh' then '你{age}举报的 {name} 已被处理。感谢你的支持。'
      else 'Action has been taken against {name}, whom you reported {age}. Thank you for your support.'
    end;
  elsif v_outcome = 'banned' then
    v_body := case v_lang
      when 'tr' then '{age} bildirdiğiniz {name} hesabı yasaklandı. Desteğiniz için teşekkür ederiz.'
      when 'ar' then 'تم حظر حساب {name} الذي أبلغت عنه {age}. شكرًا لدعمك.'
      when 'de' then 'Das Konto {name}, das du {age} gemeldet hast, wurde gesperrt. Danke für deine Unterstützung.'
      when 'es' then 'La cuenta de {name}, a quien denunciaste {age}, ha sido bloqueada. Gracias por tu apoyo.'
      when 'fa' then 'حساب {name} که {age} گزارش داده بودید مسدود شد. از حمایت شما سپاسگزاریم.'
      when 'fil' then 'Na-ban na ang account ni {name}, na iniulat mo {age}. Salamat sa suporta.'
      when 'fr' then 'Le compte {name}, que vous avez signalé {age}, a été banni. Merci pour votre soutien.'
      when 'hi' then '{age} आपने जिस {name} की रिपोर्ट की थी, उसका अकाउंट बैन कर दिया गया है। आपके सहयोग के लिए धन्यवाद।'
      when 'id' then 'Akun {name} yang kamu laporkan {age} telah diblokir. Terima kasih atas dukunganmu.'
      when 'ja' then '{age}通報された {name} のアカウントは禁止されました。ご協力ありがとうございます。'
      when 'ko' then '{age} 신고하신 {name} 계정이 차단되었습니다. 협조해 주셔서 감사합니다.'
      when 'ms' then 'Akaun {name} yang anda laporkan {age} telah diharamkan. Terima kasih atas sokongan anda.'
      when 'pt' then 'A conta {name}, que você denunciou {age}, foi banida. Obrigado pelo seu apoio.'
      when 'ru' then 'Аккаунт {name}, на которого вы пожаловались {age}, заблокирован. Спасибо за поддержку.'
      when 'th' then 'บัญชี {name} ที่คุณรายงานไว้ {age} ถูกแบนแล้ว ขอบคุณที่ช่วยดูแล'
      when 'zh' then '你{age}举报的 {name} 账户已被封禁。感谢你的支持。'
      else 'The account {name}, whom you reported {age}, has been banned. Thank you for your support.'
    end;
  else
    v_body := case v_lang
      when 'tr' then '{age} bildirdiğiniz {name} hesabı silindi. Desteğiniz için teşekkür ederiz.'
      when 'ar' then 'تم حذف حساب {name} الذي أبلغت عنه {age}. شكرًا لدعمك.'
      when 'de' then 'Das Konto {name}, das du {age} gemeldet hast, wurde gelöscht. Danke für deine Unterstützung.'
      when 'es' then 'La cuenta de {name}, a quien denunciaste {age}, ha sido eliminada. Gracias por tu apoyo.'
      when 'fa' then 'حساب {name} که {age} گزارش داده بودید حذف شد. از حمایت شما سپاسگزاریم.'
      when 'fil' then 'Nabura na ang account ni {name}, na iniulat mo {age}. Salamat sa suporta.'
      when 'fr' then 'Le compte {name}, que vous avez signalé {age}, a été supprimé. Merci pour votre soutien.'
      when 'hi' then '{age} आपने जिस {name} की रिपोर्ट की थी, उसका अकाउंट हटा दिया गया है। आपके सहयोग के लिए धन्यवाद।'
      when 'id' then 'Akun {name} yang kamu laporkan {age} telah dihapus. Terima kasih atas dukunganmu.'
      when 'ja' then '{age}通報された {name} のアカウントは削除されました。ご協力ありがとうございます。'
      when 'ko' then '{age} 신고하신 {name} 계정이 삭제되었습니다. 협조해 주셔서 감사합니다.'
      when 'ms' then 'Akaun {name} yang anda laporkan {age} telah dipadam. Terima kasih atas sokongan anda.'
      when 'pt' then 'A conta {name}, que você denunciou {age}, foi excluída. Obrigado pelo seu apoio.'
      when 'ru' then 'Аккаунт {name}, на которого вы пожаловались {age}, удалён. Спасибо за поддержку.'
      when 'th' then 'บัญชี {name} ที่คุณรายงานไว้ {age} ถูกลบแล้ว ขอบคุณที่ช่วยดูแล'
      when 'zh' then '你{age}举报的 {name} 账户已被删除。感谢你的支持。'
      else 'The account {name}, whom you reported {age}, has been deleted. Thank you for your support.'
    end;
  end if;

  v_body := replace(replace(v_body, '{name}', v_name), '{age}', v_age);
  return jsonb_build_object('title', v_title, 'body', v_body);
end;
$$;

-- ---------------------------------------------------------------------------
-- 3) Sonuç bildirimi yazıcısı
--    Tek şikayet için bildirim + push kuyruğu yazar; yazarlandıysa 1 döner.
--    · reviewing: her şikayet için bir kez.
--    · sanction / banned / deleted: şikayet eden + şikayet edilen çifti için
--      tek nihai sonuç bildirimi (ban/silim zaten bildirildiyse "yaptırım
--      uygulandı" tekrarı yazılmaz; çözülmüş şikayeti olan şikayetçiye aynı
--      kişi için ban/silim bildirimi ikinci kez yazılmaz).
-- ---------------------------------------------------------------------------
create or replace function public.report_outcome_notify(
  p_report_id uuid,
  p_outcome text,
  p_name text default null
)
returns integer
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_report public.reports;
  v_reporter uuid;
  v_reported uuid;
  v_lang text;
  v_name text;
  v_msg jsonb;
  v_group text;
  v_link text;
  v_court uuid;
  v_inserted integer := 0;
  v_deep text;
begin
  if p_outcome is null or p_outcome not in ('reviewing', 'sanction', 'banned', 'deleted') then
    return 0;
  end if;
  if p_report_id is null then
    return 0;
  end if;

  select * into v_report from public.reports where id = p_report_id;
  if not found then
    return 0;
  end if;

  v_reporter := v_report.reporter_id;
  v_reported := v_report.reported_user_id;
  if v_reporter is null or v_reported is null or v_reporter = v_reported then
    return 0;
  end if;

  -- Reddedilmiş şikayet için ban/silim bildirimi yazılmaz (yönetici kararı:
  -- ihlal yok). "Yaptırım uygulandı" bildirimi yalnızca şikayet 'resolved'
  -- durumuna geçtiğinde tetiklenir; onun için durum kontrolü gerekmez.
  if p_outcome in ('banned', 'deleted') and v_report.status = 'dismissed' then
    return 0;
  end if;

  if p_outcome = 'reviewing' then
    v_group := 'report:reviewing:' || v_report.id::text;
  elsif p_outcome = 'sanction' then
    if exists (
      select 1 from public.notifications n
       where n.user_id = v_reporter
         and n.group_key in (
           'report:banned:' || v_reported::text,
           'report:deleted:' || v_reported::text
         )
    ) then
      return 0;
    end if;
    v_group := 'report:resolved:' || v_report.id::text;
  else
    -- banned / deleted: bu şikayet zaten sonuç bildirimi aldıysa tekrar yok.
    if exists (
      select 1 from public.notifications n
       where n.user_id = v_reporter
         and n.group_key = 'report:resolved:' || v_report.id::text
    ) then
      return 0;
    end if;
    -- Aynı şikayetçiye bu hesap için ban ya da silim sonucundan biri zaten
    -- bildirildiyse ikincisi yazılmaz (ban sonrası silimde çift bildirim olmaz).
    if exists (
      select 1 from public.notifications n
       where n.user_id = v_reporter
         and n.group_key in (
           'report:banned:' || v_reported::text,
           'report:deleted:' || v_reported::text
         )
    ) then
      return 0;
    end if;
    v_group := 'report:' || p_outcome || ':' || v_reported::text;
  end if;

  select coalesce(pp.language, 'en') into v_lang
    from public.profiles_private pp
   where pp.user_id = v_reporter;
  v_lang := coalesce(nullif(btrim(coalesce(v_lang, '')), ''), 'en');

  v_name := nullif(btrim(coalesce(p_name, '')), '');
  if v_name is null then
    v_name := public.report_outcome_display_name(v_reported, v_lang);
  end if;

  -- Mahkeme odası açıksa bildirim doğrudan o odaya götürür.
  select rc.conversation_id into v_court
    from public.report_court_rooms rc
   where rc.reported_user_id = v_reported
     and rc.status = 'open'
     and rc.conversation_id is not null
   order by rc.opened_at desc
   limit 1;
  v_link := case when v_court is not null then '/chat/' || v_court::text else '/notifications' end;

  v_msg := public.report_outcome_message(p_outcome, v_lang, v_name, v_report.created_at);

  insert into public.notifications (
    user_id, kind, actor_id, entity_type, entity_id, group_key, data
  )
  values (
    v_reporter,
    'system',
    null,
    'report',
    v_report.id,
    v_group,
    jsonb_build_object(
      'title', v_msg ->> 'title',
      'body', v_msg ->> 'body',
      'source', 'report_outcome',
      'outcome', p_outcome,
      'report_id', v_report.id,
      'reported_user_id', v_reported,
      'deep_link', v_link,
      'locale', v_lang
    )
  )
  on conflict (user_id, group_key) where group_key like 'report:%' do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return 0;
  end if;

  -- Push: yalnızca etkin cihazı olan şikayetçiye, şikayetçinin dilinde.
  insert into public.push_queue (user_id, kind, dedupe_key, payload)
  select
    v_reporter,
    'report_outcome',
    -- Dedupe anahtarı şikayetçiye özeldir: aynı hesap için birden fazla
    -- şikayetçi olabilir; her biri kendi push'unu alır.
    'report_outcome:' || v_reporter::text || ':' || v_group,
    jsonb_build_object(
      'title', v_msg ->> 'title',
      'body', v_msg ->> 'body',
      'data', jsonb_build_object(
        'type', 'report_outcome',
        'outcome', p_outcome,
        'report_id', v_report.id::text,
        'deep_link', v_link,
        'deep_link_v2', v_link
      )
    )
  where exists (
    select 1 from public.push_devices d
     where d.user_id = v_reporter
       and not d.disabled
  )
  on conflict (dedupe_key) do nothing;

  return v_inserted;
end;
$$;

revoke all on function public.report_outcome_notify(uuid, text, text) from public, anon, authenticated;
grant execute on function public.report_outcome_notify(uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 4) Tetikleyiciler
-- ---------------------------------------------------------------------------

-- Şikayet durumu: reviewing → "izlemeye aldık"; resolved → "yaptırım uygulandı".
create or replace function public.reports_outcome_on_status()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status is distinct from old.status then
    begin
      if new.status = 'reviewing' then
        perform public.report_outcome_notify(new.id, 'reviewing');
      elsif new.status = 'resolved' then
        perform public.report_outcome_notify(new.id, 'sanction');
      end if;
    exception when others then
      -- Bildirim hatası yönetici işlemini (şikayet güncellemesini) geri almaz.
      raise warning 'reports_outcome_on_status: %', sqlerrm;
    end;
  end if;
  return null;
end;
$$;

drop trigger if exists reports_outcome_on_status on public.reports;
create trigger reports_outcome_on_status
after update of status on public.reports
for each row execute function public.reports_outcome_on_status();

-- Hesap askıya alınınca (admin_ban_user / admin_set_user_status 'suspended'):
-- hesabı şikayet eden her şikayetçiye (dismissed hariç) ban bildirimi.
create or replace function public.reports_outcome_on_account_status()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  r record;
begin
  if new.status = 'suspended' and old.status is distinct from 'suspended' then
    for r in
      select id from public.reports
       where reported_user_id = new.user_id
         and status <> 'dismissed'
       order by created_at asc
       limit 200
    loop
      begin
        perform public.report_outcome_notify(r.id, 'banned');
      exception when others then
        raise warning 'reports_outcome_on_account_status: %', sqlerrm;
      end;
    end loop;
  end if;
  return null;
end;
$$;

drop trigger if exists reports_outcome_on_account_status on public.profiles_private;
create trigger reports_outcome_on_account_status
after update of status on public.profiles_private
for each row execute function public.reports_outcome_on_account_status();

-- Şikayet satırı silinince (erase_personal_data hesap imhası): şikayetçiye
-- "hesabı silindi" bildirimi. Şikayetçinin kendisi imha ediliyorsa aynı
-- işlem içinde notifications/push_queue satırları zaten temizlenir.
create or replace function public.reports_outcome_on_delete()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  begin
    perform public.report_outcome_notify(old.id, 'deleted');
  exception when others then
    raise warning 'reports_outcome_on_delete: %', sqlerrm;
  end;
  return old;
end;
$$;

drop trigger if exists reports_outcome_on_delete on public.reports;
create trigger reports_outcome_on_delete
before delete on public.reports
for each row execute function public.reports_outcome_on_delete();

-- ---------------------------------------------------------------------------
-- 5) Mahkeme odaları tablosu
--    Bir şikayet edilen için tek açık mahkeme odası bulunur; oda kapatılınca
--    (arşiv) veya silinince kayıt denetim izi olarak kalır.
-- ---------------------------------------------------------------------------
create table if not exists public.report_court_rooms (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references public.reports (id) on delete set null,
  conversation_id uuid unique references public.conversations (id) on delete set null,
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reported_user_id uuid not null references auth.users (id) on delete cascade,
  opened_by uuid references auth.users (id) on delete set null,
  status text not null default 'open' check (status in ('open', 'closed', 'deleted')),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  closed_by uuid references auth.users (id) on delete set null,
  deleted_at timestamptz,
  deleted_by uuid references auth.users (id) on delete set null,
  ban_applied_at timestamptz,
  updated_at timestamptz not null default now()
);

create unique index if not exists report_court_rooms_open_reported_uidx
  on public.report_court_rooms (reported_user_id)
  where status = 'open';

create unique index if not exists report_court_rooms_open_report_uidx
  on public.report_court_rooms (report_id)
  where status = 'open' and report_id is not null;

create index if not exists report_court_rooms_reporter_idx
  on public.report_court_rooms (reporter_id, opened_at desc);

create index if not exists report_court_rooms_reported_idx
  on public.report_court_rooms (reported_user_id, opened_at desc);

alter table public.report_court_rooms enable row level security;
revoke all on table public.report_court_rooms from public, anon, authenticated;
grant select on table public.report_court_rooms to service_role;

comment on table public.report_court_rooms is
  'Şikayet mahkemesi odaları: admin + şikayet eden + şikayet edilen. Erişim yalnız RPC ile.';

-- ---------------------------------------------------------------------------
-- 6) Mahkeme metinleri (şikayetçinin dilinde sistem mesajları)
-- ---------------------------------------------------------------------------
create or replace function public.report_court_word(p_lang text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select case coalesce(nullif(btrim(coalesce(p_lang, '')), ''), 'en')
    when 'tr' then 'Mahkeme'
    when 'ar' then 'المحكمة'
    when 'de' then 'Gericht'
    when 'es' then 'Tribunal'
    when 'fa' then 'دادگاه'
    when 'fil' then 'Korte'
    when 'fr' then 'Tribunal'
    when 'hi' then 'अदालत'
    when 'id' then 'Pengadilan'
    when 'ja' then '裁判所'
    when 'ko' then '법정'
    when 'ms' then 'Mahkamah'
    when 'pt' then 'Tribunal'
    when 'ru' then 'Суд'
    when 'th' then 'ศาล'
    when 'zh' then '法庭'
    else 'Court'
  end;
$$;

create or replace function public.report_court_party_label(p_uid uuid, p_lang text)
returns text
language plpgsql
stable
set search_path = public, pg_temp
as $$
declare
  v_label text;
begin
  select case
           when p.username is not null and left(p.username, 8) <> 'deleted_' then '@' || p.username
           when nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), '') is not null
             then btrim(concat_ws(' ', p.first_name, p.last_name))
           else null
         end
    into v_label
    from public.profiles p
   where p.id = p_uid;
  return coalesce(nullif(btrim(coalesce(v_label, '')), ''), public.report_outcome_generic_name(p_lang));
end;
$$;

-- Sistem mesajı metinleri: opened | banned | deleted | closed
create or replace function public.report_court_system_text(
  p_event text,
  p_lang text,
  p_reporter text,
  p_reported text,
  p_reason text
)
returns text
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v_lang text := coalesce(nullif(btrim(coalesce(p_lang, '')), ''), 'en');
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_reason_label text;
  v_text text;
begin
  if p_event = 'opened' then
    v_text := case v_lang
      when 'tr' then 'Şikayet mahkemesi açıldı. Şikayet eden: {reporter} · Şikayet edilen: {reported}. Taraflar sözlerini burada yazabilir.'
      when 'ar' then 'فُتحت محكمة البلاغ. المُبلِّغ: {reporter} · المُبلَّغ عنه: {reported}. يمكن للطرفين كتابة أقوالهما هنا.'
      when 'de' then 'Das Meldegericht wurde eröffnet. Melder: {reporter} · Gemeldet: {reported}. Beide Seiten können hier Stellung nehmen.'
      when 'es' then 'Se ha abierto el tribunal de denuncias. Denunciante: {reporter} · Denunciado: {reported}. Ambas partes pueden exponer su caso aquí.'
      when 'fa' then 'دادگاه گزارش باز شد. گزارش‌دهنده: {reporter} · گزارش‌شده: {reported}. هر دو طرف می‌توانند در اینجا صحبت کنند.'
      when 'fil' then 'Nabuksan na ang korte ng reklamo. Nagreklamo: {reporter} · Inireklamo: {reported}. Maaaring magpaliwanag ang dalawang panig dito.'
      when 'fr' then 'Le tribunal de signalement est ouvert. Signalant : {reporter} · Signalé : {reported}. Les deux parties peuvent s’exprimer ici.'
      when 'hi' then 'रिपोर्ट अदालत खुल गई है। शिकायतकर्ता: {reporter} · शिकायत प्राप्त: {reported}। दोनों पक्ष यहाँ अपनी बात रख सकते हैं।'
      when 'id' then 'Pengadilan laporan telah dibuka. Pelapor: {reporter} · Dilaporkan: {reported}. Kedua pihak dapat menjelaskan di sini.'
      when 'ja' then '通報審判が開かれました。通報者：{reporter} · 通報された側：{reported}。双方ともここで主張できます。'
      when 'ko' then '신고 법정이 열렸습니다. 신고자: {reporter} · 신고 대상: {reported}. 양측 모두 여기서 입장을 밝힐 수 있습니다.'
      when 'ms' then 'Mahkamah laporan telah dibuka. Pelapor: {reporter} · Dilaporkan: {reported}. Kedua-dua pihak boleh memberikan keterangan di sini.'
      when 'pt' then 'O tribunal de denúncias foi aberto. Denunciante: {reporter} · Denunciado: {reported}. Ambas as partes podem se manifestar aqui.'
      when 'ru' then 'Суд по жалобе открыт. Заявитель: {reporter} · На кого жалуются: {reported}. Обе стороны могут изложить свою позицию здесь.'
      when 'th' then 'ศาลร้องเรียนเปิดแล้ว ผู้ร้องเรียน: {reporter} · ผู้ถูกร้องเรียน: {reported} ทั้งสองฝ่ายสามารถชี้แจงได้ที่นี่'
      when 'zh' then '举报法庭已开启。举报人：{reporter} · 被举报人：{reported}。双方可在此陈述。'
      else 'Report court has opened. Reporter: {reporter} · Reported: {reported}. Both sides can state their case here.'
    end;
  elsif p_event = 'banned' then
    v_text := case v_lang
      when 'tr' then '{reported} hesabı yasaklandı ve odadan çıkarıldı.{reason}'
      when 'ar' then 'تم حظر حساب {reported} وإزالته من الغرفة.{reason}'
      when 'de' then '{reported} wurde verbannt und aus dem Raum entfernt.{reason}'
      when 'es' then 'La cuenta de {reported} ha sido bloqueada y retirada de la sala.{reason}'
      when 'fa' then 'حساب {reported} مسدود و از اتاق حذف شد.{reason}'
      when 'fil' then 'Na-ban na ang account ni {reported} at inalis sa silid.{reason}'
      when 'fr' then 'Le compte de {reported} a été banni et retiré de la salle.{reason}'
      when 'hi' then '{reported} का अकाउंट बैन कर दिया गया और कमरे से हटा दिया गया।{reason}'
      when 'id' then 'Akun {reported} telah diblokir dan dikeluarkan dari ruangan.{reason}'
      when 'ja' then '{reported} のアカウントは禁止され、この部屋から削除されました。{reason}'
      when 'ko' then '{reported} 계정이 차단되어 방에서 내보내졌습니다.{reason}'
      when 'ms' then 'Akaun {reported} telah diharamkan dan dikeluarkan dari bilik ini.{reason}'
      when 'pt' then 'A conta de {reported} foi banida e removida da sala.{reason}'
      when 'ru' then 'Аккаунт {reported} заблокирован и удалён из комнаты.{reason}'
      when 'th' then 'บัญชี {reported} ถูกแบนและนำออกจากห้องแล้ว{reason}'
      when 'zh' then '{reported} 的账户已被封禁并移出房间。{reason}'
      else '{reported} has been banned and removed from this room.{reason}'
    end;
  elsif p_event = 'deleted' then
    v_text := case v_lang
      when 'tr' then '{reported} hesabı silindi ve odadan çıkarıldı.'
      when 'ar' then 'تم حذف حساب {reported} وإزالته من الغرفة.'
      when 'de' then 'Das Konto {reported} wurde gelöscht und aus dem Raum entfernt.'
      when 'es' then 'La cuenta de {reported} ha sido eliminada y retirada de la sala.'
      when 'fa' then 'حساب {reported} حذف و از اتاق خارج شد.'
      when 'fil' then 'Nabura na ang account ni {reported} at inalis sa silid.'
      when 'fr' then 'Le compte {reported} a été supprimé et retiré de la salle.'
      when 'hi' then '{reported} का अकाउंट हटा दिया गया और कमरे से निकाल दिया गया।'
      when 'id' then 'Akun {reported} telah dihapus dan dikeluarkan dari ruangan.'
      when 'ja' then '{reported} のアカウントは削除され、この部屋から除外されました。'
      when 'ko' then '{reported} 계정이 삭제되어 방에서 제거되었습니다.'
      when 'ms' then 'Akaun {reported} telah dipadam dan dikeluarkan dari bilik ini.'
      when 'pt' then 'A conta {reported} foi excluída e removida da sala.'
      when 'ru' then 'Аккаунт {reported} удалён и исключён из комнаты.'
      when 'th' then 'บัญชี {reported} ถูกลบและนำออกจากห้องแล้ว'
      when 'zh' then '{reported} 的账户已被删除并移出房间。'
      else 'The account {reported} has been deleted and removed from this room.'
    end;
  else
    v_text := case v_lang
      when 'tr' then 'Mahkeme kapatıldı. Oda arşivlendi; yeni mesaj yazılamaz.'
      when 'ar' then 'أُغلقت المحكمة. تمت أرشفة الغرفة؛ لا يمكن إرسال رسائل جديدة.'
      when 'de' then 'Das Gericht wurde geschlossen. Der Raum ist archiviert; es können keine neuen Nachrichten gesendet werden.'
      when 'es' then 'El tribunal se ha cerrado. La sala quedó archivada; no se pueden enviar nuevos mensajes.'
      when 'fa' then 'دادگاه بسته شد. اتاق بایگانی شد؛ پیام جدیدی ارسال نمی‌شود.'
      when 'fil' then 'Isinara na ang korte. Naka-archive na ang silid; hindi na makakapagpadala ng bagong mensahe.'
      when 'fr' then 'Le tribunal est fermé. La salle est archivée ; aucun nouveau message ne peut être envoyé.'
      when 'hi' then 'अदालत बंद कर दी गई है। कमरा संग्रहीत कर दिया गया है; नए संदेश नहीं भेजे जा सकते।'
      when 'id' then 'Pengadilan ditutup. Ruangan diarsipkan; pesan baru tidak dapat dikirim.'
      when 'ja' then '裁判は終了しました。部屋はアーカイブされたため、新しいメッセージは送信できません。'
      when 'ko' then '법정이 종료되었습니다. 방이 보관 처리되어 새 메시지를 보낼 수 없습니다.'
      when 'ms' then 'Mahkamah telah ditutup. Bilik diarkibkan; mesej baharu tidak boleh dihantar.'
      when 'pt' then 'O tribunal foi encerrado. A sala foi arquivada; não é possível enviar novas mensagens.'
      when 'ru' then 'Суд закрыт. Комната архивирована; новые сообщения отправлять нельзя.'
      when 'th' then 'ศาลปิดแล้ว ห้องถูกเก็บถาวร ไม่สามารถส่งข้อความใหม่ได้'
      when 'zh' then '法庭已关闭。房间已归档，无法发送新消息。'
      else 'The court has been closed. The room is archived; no new messages can be sent.'
    end;
  end if;

  v_text := replace(v_text, '{reporter}', coalesce(nullif(btrim(coalesce(p_reporter, '')), ''), '—'));
  v_text := replace(v_text, '{reported}', coalesce(nullif(btrim(coalesce(p_reported, '')), ''), '—'));

  if v_reason is not null then
    v_reason_label := case v_lang
      when 'tr' then 'Gerekçe: '
      when 'ar' then 'السبب: '
      when 'de' then 'Grund: '
      when 'es' then 'Motivo: '
      when 'fa' then 'دلیل: '
      when 'fil' then 'Dahilan: '
      when 'fr' then 'Motif : '
      when 'hi' then 'कारण: '
      when 'id' then 'Alasan: '
      when 'ja' then '理由: '
      when 'ko' then '사유: '
      when 'ms' then 'Sebab: '
      when 'pt' then 'Motivo: '
      when 'ru' then 'Причина: '
      when 'th' then 'เหตุผล: '
      when 'zh' then '原因：'
      else 'Reason: '
    end;
    v_text := replace(v_text, '{reason}', ' ' || v_reason_label || left(v_reason, 200));
  else
    v_text := replace(v_text, '{reason}', '');
  end if;

  return left(btrim(v_text), 400);
end;
$$;

-- ---------------------------------------------------------------------------
-- 7) report_court_open: şikayet için mahkeme odasını açar (idempotent)
--    Şikayet edilen için açık mahkeme varsa o oda kullanılır; yoksa
--    settings.court=true taşıyan grup odası oluşturulur ve taraflar eklenir.
-- ---------------------------------------------------------------------------
create or replace function public.report_court_open(p_report_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_report public.reports;
  v_court public.report_court_rooms;
  v_conv uuid;
  v_created boolean := false;
  v_lang text;
  v_title text;
  v_username text;
  v_reporter_label text;
  v_reported_label text;
  v_author uuid;
begin
  perform public.admin_require('reports.manage');
  if p_report_id is null then
    raise exception 'report_not_found';
  end if;
  select * into v_report from public.reports where id = p_report_id;
  if not found then
    raise exception 'report_not_found';
  end if;
  if not exists (select 1 from public.profiles_private where user_id = v_report.reporter_id) then
    raise exception 'court_reporter_unavailable';
  end if;
  if not exists (select 1 from public.profiles_private where user_id = v_report.reported_user_id) then
    raise exception 'court_reported_unavailable';
  end if;

  -- Aynı şikayet edilen için açık mahkeme varsa yeniden kullan.
  select * into v_court
    from public.report_court_rooms
   where reported_user_id = v_report.reported_user_id
     and status = 'open'
   order by opened_at desc
   limit 1;

  if v_court.id is not null
     and v_court.conversation_id is not null
     and exists (select 1 from public.conversations c where c.id = v_court.conversation_id) then
    v_conv := v_court.conversation_id;

    -- Yönetici odaya katılır (owner'lığı başka yöneticiden almaz).
    insert into public.conversation_participants as cp
      (conversation_id, user_id, role, notif_mode, joined_via)
    values (v_conv, v_uid, 'admin', 'all', 'court_admin')
    on conflict (conversation_id, user_id) do update
      set left_at = null,
          deleted_at = null,
          role = case when cp.role = 'owner' then 'owner' else 'admin' end
      where cp.banned_at is null;

    -- Şikayetçi odada kalır (daha önce ayrılmış/silmiş olsa bile).
    insert into public.conversation_participants as cp
      (conversation_id, user_id, role, notif_mode, joined_via)
    values (v_conv, v_report.reporter_id, 'member', 'all', 'court')
    on conflict (conversation_id, user_id) do update
      set left_at = null,
          deleted_at = null
      where cp.banned_at is null;

    perform public.admin_log(
      'report_court_opened', 'report_court_rooms', v_court.id::text, null,
      jsonb_build_object(
        'conversation_id', v_conv,
        'report_id', p_report_id,
        'reported_user_id', v_court.reported_user_id,
        'reused', true
      ),
      null
    );

    return jsonb_build_object(
      'court_id', v_court.id,
      'conversation_id', v_conv,
      'report_id', v_court.report_id,
      'reporter_id', v_court.reporter_id,
      'reported_user_id', v_court.reported_user_id,
      'reused', true,
      'created', false,
      'status', 'open'
    );
  end if;

  -- Açık görünen ama odası kalmamış kayıt varsa kapat.
  if v_court.id is not null then
    update public.report_court_rooms
       set status = 'deleted',
           deleted_at = coalesce(deleted_at, now()),
           deleted_by = coalesce(deleted_by, v_uid),
           conversation_id = null,
           updated_at = now()
     where id = v_court.id;
  end if;

  select coalesce(pp.language, 'en') into v_lang
    from public.profiles_private pp
   where pp.user_id = v_report.reported_user_id;
  v_lang := coalesce(nullif(btrim(coalesce(v_lang, '')), ''), 'en');

  select p.username into v_username from public.profiles p where p.id = v_report.reported_user_id;
  v_title := public.report_court_word(v_lang);
  if v_username is not null and left(v_username, 8) <> 'deleted_' then
    v_title := v_title || ' · @' || v_username;
  end if;
  v_title := left(v_title, 80);

  insert into public.conversations (
    kind, title, owner_user_id, settings, is_primary, is_platform,
    member_limit, created_by_admin, created_by
  )
  values (
    'group',
    v_title,
    v_uid,
    jsonb_build_object(
      'can_send', 'all',
      'slow_mode_seconds', 0,
      'allow_media', false,
      'allow_member_list', true,
      'announcement_only', false,
      'court', true,
      'court_report_id', p_report_id,
      'court_reporter_id', v_report.reporter_id,
      'court_reported_id', v_report.reported_user_id
    ),
    false,
    false,
    50,
    true,
    v_uid
  )
  returning id into v_conv;

  insert into public.conversation_participants
    (conversation_id, user_id, role, notif_mode, joined_via)
  values
    (v_conv, v_uid, 'owner', 'all', 'court'),
    (v_conv, v_report.reporter_id, 'member', 'all', 'court'),
    (v_conv, v_report.reported_user_id, 'member', 'all', 'court')
  on conflict (conversation_id, user_id) do update
    set role = excluded.role,
        left_at = null,
        banned_at = null,
        deleted_at = null,
        notif_mode = 'all',
        joined_via = 'court';

  insert into public.report_court_rooms
    (report_id, conversation_id, reporter_id, reported_user_id, opened_by, status, opened_at)
  values
    (p_report_id, v_conv, v_report.reporter_id, v_report.reported_user_id, v_uid, 'open', now())
  returning * into v_court;

  v_created := true;

  perform public.messaging_room_audit(
    v_conv, v_uid, 'create', v_report.reported_user_id, null, null,
    jsonb_build_object('court', true, 'report_id', p_report_id)
  );

  -- Açılış sistem notu şikayetçinin dilinde yazılır; taraflar da burada görür.
  select coalesce(pp.language, 'en') into v_lang
    from public.profiles_private pp
   where pp.user_id = v_report.reporter_id;
  v_lang := coalesce(nullif(btrim(coalesce(v_lang, '')), ''), 'en');

  v_reporter_label := public.report_court_party_label(v_report.reporter_id, v_lang);
  v_reported_label := public.report_court_party_label(v_report.reported_user_id, v_lang);
  v_author := coalesce(public.official_account_user('sigo'), v_uid);

  perform public.messaging_room_system(
    v_conv,
    v_author,
    public.report_court_system_text('opened', v_lang, v_reporter_label, v_reported_label, null)
  );

  perform public.admin_log(
    'report_court_opened', 'report_court_rooms', v_court.id::text, null,
    jsonb_build_object(
      'conversation_id', v_conv,
      'report_id', p_report_id,
      'reporter_id', v_report.reporter_id,
      'reported_user_id', v_report.reported_user_id,
      'created', true
    ),
    null
  );

  return jsonb_build_object(
    'court_id', v_court.id,
    'conversation_id', v_conv,
    'report_id', p_report_id,
    'reporter_id', v_report.reporter_id,
    'reported_user_id', v_report.reported_user_id,
    'reused', false,
    'created', true,
    'status', 'open'
  );
end;
$$;

revoke all on function public.report_court_open(uuid) from public, anon;
grant execute on function public.report_court_open(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 8) admin_report_court: yönetici mahkeme ekranının tek çağrısı
-- ---------------------------------------------------------------------------
create or replace function public.admin_report_court(p_conversation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_court public.report_court_rooms;
  v_conv public.conversations;
  v_room jsonb;
  v_report jsonb;
begin
  perform public.admin_require('reports.view');
  if p_conversation_id is null then
    raise exception 'court_not_found';
  end if;

  select * into v_court from public.report_court_rooms where conversation_id = p_conversation_id;
  if not found then
    raise exception 'court_not_found';
  end if;
  select * into v_conv from public.conversations where id = p_conversation_id;
  if not found then
    raise exception 'court_not_found';
  end if;

  -- Mahkemeye sonradan bakan yönetici de odada yazabilsin.
  if v_uid is not null and not exists (
    select 1 from public.conversation_participants
     where conversation_id = p_conversation_id and user_id = v_uid
  ) then
    perform public.messaging_room_add(p_conversation_id, v_uid, 'admin', 'all', 'court_admin');
  end if;

  v_room := public.messaging_room_of(p_conversation_id, v_uid);

  if v_court.report_id is not null then
    select jsonb_build_object(
             'id', r.id,
             'status', r.status::text,
             'reason', r.reason::text,
             'details', r.details,
             'created_at', r.created_at,
             'resolution', r.resolution,
             'admin_note', r.admin_note,
             'reporter_id', r.reporter_id,
             'reported_user_id', r.reported_user_id,
             'reporter_username', rp.username,
             'reported_username', rdp.username
           )
      into v_report
      from public.reports r
      left join public.profiles rp on rp.id = r.reporter_id
      left join public.profiles rdp on rdp.id = r.reported_user_id
     where r.id = v_court.report_id;
  end if;

  return jsonb_build_object(
    'court', jsonb_build_object(
      'id', v_court.id,
      'report_id', v_court.report_id,
      'conversation_id', v_court.conversation_id,
      'reporter_id', v_court.reporter_id,
      'reported_user_id', v_court.reported_user_id,
      'opened_by', v_court.opened_by,
      'status', v_court.status,
      'opened_at', v_court.opened_at,
      'closed_at', v_court.closed_at,
      'deleted_at', v_court.deleted_at,
      'ban_applied_at', v_court.ban_applied_at,
      -- Hesap silinince katılımcı satırı da temizlenir; bu yüzden uygulanan
      -- ban/silim kararı hem katılımcı hem de mahkeme kaydı üzerinden okunur.
      'reported_banned', v_court.ban_applied_at is not null or exists (
        select 1 from public.conversation_participants cp
         where cp.conversation_id = p_conversation_id
           and cp.user_id = v_court.reported_user_id
           and cp.banned_at is not null
      )
    ),
    'room', v_room,
    'report', v_report,
    'can', jsonb_build_object(
      'manage_users', public.admin_has_permission(v_uid, 'users.manage'),
      'delete_users', public.admin_current_role() = 'super_admin'
    ),
    'now', now()
  );
end;
$$;

revoke all on function public.admin_report_court(uuid) from public, anon;
grant execute on function public.admin_report_court(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 9) report_court_action: mahkeme üstündeki yönetici işlemleri
--    p_action: 'ban' | 'delete_account' | 'close' | 'delete_chat'
--      ban            → admin_ban_user (süre + gerekçe), odadan çıkar, açık
--                       şikayetleri karara bağla, sistem notu düş.
--      delete_account → admin_hard_delete_user (süper yönetici, gerekçe ≥ 10),
--                       odadan çıkar, sistem notu düş. Şikayetçilere "hesabı
--                       silindi" bildirimi silme tetikleyicisiyle gider.
--      close          → oda arşivlenir (salt okunur), sistem notu düş.
--      delete_chat    → konuşma tamamen silinir; mahkeme kaydı 'deleted' kalır.
-- ---------------------------------------------------------------------------
create or replace function public.report_court_action(
  p_conversation_id uuid,
  p_action text,
  p_reason text default null,
  p_duration_hours integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_court public.report_court_rooms;
  v_action text := lower(btrim(coalesce(p_action, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_lang text;
  v_reported_label text;
  v_author uuid;
  v_ban jsonb;
  v_deleted jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_conversation_id is null then
    raise exception 'court_not_found';
  end if;
  if v_action not in ('ban', 'delete_account', 'close', 'delete_chat') then
    raise exception 'invalid_action';
  end if;

  select * into v_court from public.report_court_rooms where conversation_id = p_conversation_id;
  if not found then
    raise exception 'court_not_found';
  end if;
  if v_court.status = 'deleted' then
    raise exception 'court_not_found';
  end if;
  if v_action in ('ban', 'delete_account') and v_court.status <> 'open' then
    raise exception 'court_closed';
  end if;

  -- Sistem notu ve taraflar şikayetçinin dilinde yazılır.
  select coalesce(pp.language, 'en') into v_lang
    from public.profiles_private pp
   where pp.user_id = v_court.reporter_id;
  v_lang := coalesce(nullif(btrim(coalesce(v_lang, '')), ''), 'en');
  v_reported_label := public.report_court_party_label(v_court.reported_user_id, v_lang);
  v_author := coalesce(public.official_account_user('sigo'), v_uid);

  if v_action = 'ban' then
    -- Yetki (users.manage), gerekçe (≥ 3) ve süre (1..87600) admin_ban_user'dadır.
    v_ban := public.admin_ban_user(v_court.reported_user_id, p_duration_hours, v_reason);

    update public.conversation_participants
       set banned_at = coalesce(banned_at, now())
     where conversation_id = p_conversation_id
       and user_id = v_court.reported_user_id;

    update public.report_court_rooms
       set ban_applied_at = coalesce(ban_applied_at, now()),
           updated_at = now()
     where id = v_court.id;

    -- Açık şikayetler karara bağlanır. Ban bildirimi yukarıda (profil durumu
    -- tetikleyicisiyle) zaten yazıldığı için 'yaptırım uygulandı' tekrarı yazılmaz.
    update public.reports
       set status = 'resolved',
           resolution = coalesce(nullif(btrim(coalesce(resolution, '')), ''), left('Mahkeme: hesap askıya alındı', 500)),
           resolved_at = coalesce(resolved_at, now()),
           handled_by = coalesce(handled_by, v_uid)
     where reported_user_id = v_court.reported_user_id
       and status in ('open', 'reviewing');

    perform public.messaging_room_system(
      p_conversation_id,
      v_author,
      public.report_court_system_text('banned', v_lang, null, v_reported_label, v_reason)
    );

    perform public.messaging_room_audit(
      p_conversation_id, v_uid, 'ban', v_court.reported_user_id, null, v_reason,
      jsonb_build_object('court', true, 'duration_hours', p_duration_hours)
    );

    perform public.admin_log(
      'report_court_ban', 'report_court_rooms', v_court.id::text, null,
      jsonb_build_object(
        'conversation_id', p_conversation_id,
        'user_id', v_court.reported_user_id,
        'duration_hours', p_duration_hours,
        'permanent', p_duration_hours is null,
        'suspended_until', v_ban -> 'suspended_until',
        'notified', v_ban -> 'notified'
      ),
      v_reason
    );

    return jsonb_build_object(
      'action', 'ban',
      'conversation_id', p_conversation_id,
      'reported_user_id', v_court.reported_user_id,
      'banned', true,
      'permanent', p_duration_hours is null,
      'suspended_until', v_ban -> 'suspended_until',
      'notified', v_ban -> 'notified'
    );
  end if;

  if v_action = 'delete_account' then
    -- Süper yönetici + gerekçe (≥ 10) kontrolleri admin_hard_delete_user'dadır.
    -- Şikayetçilere "hesabı silindi" bildirimi, rapor satırları silinirken
    -- reports_outcome_on_delete tetikleyicisiyle yazılır (derin bağlantı bu
    -- açık mahkeme odasına gider).
    v_deleted := public.admin_hard_delete_user(v_court.reported_user_id, coalesce(v_reason, ''));

    update public.conversation_participants
       set banned_at = coalesce(banned_at, now())
     where conversation_id = p_conversation_id
       and user_id = v_court.reported_user_id;

    update public.report_court_rooms
       set ban_applied_at = coalesce(ban_applied_at, now()),
           updated_at = now()
     where id = v_court.id;

    perform public.messaging_room_system(
      p_conversation_id,
      v_author,
      public.report_court_system_text('deleted', v_lang, null, v_reported_label, null)
    );

    perform public.messaging_room_audit(
      p_conversation_id, v_uid, 'ban', v_court.reported_user_id, null, v_reason,
      jsonb_build_object('court', true, 'deleted_account', true)
    );

    perform public.admin_log(
      'report_court_delete_account', 'report_court_rooms', v_court.id::text, null,
      jsonb_build_object(
        'conversation_id', p_conversation_id,
        'user_id', v_court.reported_user_id,
        'archive_id', v_deleted -> 'archive_id'
      ),
      v_reason
    );

    return jsonb_build_object(
      'action', 'delete_account',
      'conversation_id', p_conversation_id,
      'reported_user_id', v_court.reported_user_id,
      'deleted', true,
      'archive_id', v_deleted -> 'archive_id'
    );
  end if;

  if v_action = 'close' then
    perform public.admin_require('reports.manage');
    if v_court.status = 'closed' then
      return jsonb_build_object(
        'action', 'close',
        'conversation_id', p_conversation_id,
        'closed', true,
        'already', true
      );
    end if;

    perform public.messaging_room_system(
      p_conversation_id,
      v_author,
      public.report_court_system_text('closed', v_lang, null, v_reported_label, null)
    );

    update public.conversations
       set archived_at = coalesce(archived_at, now()),
           settings = coalesce(settings, '{}'::jsonb)
             || jsonb_build_object('can_send', 'admins', 'court_closed_at', now())
     where id = p_conversation_id;

    update public.report_court_rooms
       set status = 'closed',
           closed_at = coalesce(closed_at, now()),
           closed_by = v_uid,
           updated_at = now()
     where id = v_court.id;

    perform public.messaging_room_audit(
      p_conversation_id, v_uid, 'archive', null, null, v_reason,
      jsonb_build_object('court', true)
    );

    perform public.admin_log(
      'report_court_closed', 'report_court_rooms', v_court.id::text, null,
      jsonb_build_object('conversation_id', p_conversation_id),
      v_reason
    );

    return jsonb_build_object(
      'action', 'close',
      'conversation_id', p_conversation_id,
      'closed', true
    );
  end if;

  -- delete_chat
  perform public.admin_require('reports.manage');
  update public.report_court_rooms
     set status = 'deleted',
         deleted_at = coalesce(deleted_at, now()),
         deleted_by = v_uid,
         conversation_id = null,
         updated_at = now()
   where id = v_court.id;

  delete from public.conversations where id = p_conversation_id;

  perform public.admin_log(
    'report_court_deleted', 'report_court_rooms', v_court.id::text,
    jsonb_build_object('conversation_id', p_conversation_id),
    jsonb_build_object('deleted', true),
    v_reason
  );

  return jsonb_build_object(
    'action', 'delete_chat',
    'conversation_id', p_conversation_id,
    'deleted', true
  );
end;
$$;

revoke all on function public.report_court_action(uuid, text, text, integer) from public, anon;
grant execute on function public.report_court_action(uuid, text, text, integer) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 10) Yorumlar
-- ---------------------------------------------------------------------------
comment on function public.report_age_phrase(timestamptz, text) is
  'Şikayet bildirimlerinde geçen süre ifadesi ("2 ay önce"), kullanıcı dilinde.';
comment on function public.report_outcome_message(text, text, text, timestamptz) is
  'Şikayet sonucu bildirim metni (başlık + gövde), 17 dil.';
comment on function public.report_outcome_notify(uuid, text, text) is
  'Şikayetçiye sonuç bildirimi + push yazar; reviewing/sanction/banned/deleted.';
comment on function public.report_court_open(uuid) is
  'Şikayet için mahkeme odasını açar (admin + şikayetçi + şikayet edilen); idempotent.';
comment on function public.admin_report_court(uuid) is
  'Yönetici mahkeme ekranı: mahkeme, oda, şikayet ve yetki özeti.';
comment on function public.report_court_action(uuid, text, text, integer) is
  'Mahkeme işlemleri: ban | delete_account | close | delete_chat.';

-- Sahiplik diğer admin migration'larıyla tutarlı olsun (SECURITY DEFINER
-- fonksiyonlar postgres adına çalışır).
alter function public.report_age_phrase(timestamptz, text) owner to postgres;
alter function public.report_outcome_generic_name(text) owner to postgres;
alter function public.report_outcome_display_name(uuid, text) owner to postgres;
alter function public.report_outcome_message(text, text, text, timestamptz) owner to postgres;
alter function public.report_outcome_notify(uuid, text, text) owner to postgres;
alter function public.report_court_word(text) owner to postgres;
alter function public.report_court_party_label(uuid, text) owner to postgres;
alter function public.report_court_system_text(text, text, text, text, text) owner to postgres;
alter function public.report_court_open(uuid) owner to postgres;
alter function public.admin_report_court(uuid) owner to postgres;
alter function public.report_court_action(uuid, text, text, integer) owner to postgres;

notify pgrst, 'reload schema';
