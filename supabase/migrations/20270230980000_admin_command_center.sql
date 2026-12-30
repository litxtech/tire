-- =============================================================================
-- 20270230980000_admin_command_center.sql
-- Admin "komuta merkezi".
--
-- 20270230970000_signup_device_watch.sql ile üretilen "sorunlu hesap" sinyallerini
-- kazanç / harcama / şikâyet / destek / ülke / silinen verileriyle birlikte TEK
-- çağrıda, yana kaydırmalı avatar rayları halinde verir. Ayrıca karakter başına
-- öneri (admin_user_suggest) ve tek ekranlık insan dosyası (admin_person_view)
-- sağlar; destek konuşmasına yönetici tarafı resim ekler.
--
-- Kurallar:
--   * Her admin RPC'si public.admin_require('<yetki>') ile başlar (void — atanmaz).
--   * Yazan fonksiyon public.admin_log(...) bırakır.
--   * security definer + sabit search_path; anon'a hiçbir şey verilmez.
--   * Para tablolarında mutasyon yok (yalnızca okuma), finansal mutabakat bozulmaz.
--   * Arayüzde ham teknik metin görünmemesi için etiketler sunucuda çevrilir.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1) ETİKET YARDIMCILARI
-- ---------------------------------------------------------------------------

create or replace function public.admin_int_text(p_value numeric)
returns text
language sql
stable
set search_path = public, pg_temp
as $$
  select case when coalesce(p_value, 0) < 0 then '-' else '' end ||
         ltrim(
           reverse(
             regexp_replace(
               reverse(trim(to_char(floor(abs(coalesce(p_value, 0))), 'FM9999999999999999'))),
               '(...)', '\1.', 'g'
             )
           ),
           '.'
         );
$$;

comment on function public.admin_int_text(numeric) is
  'Sayıyı Türkçe binlik ayracıyla yazar (1.240).';

create or replace function public.admin_money_text(p_usd numeric)
returns text
language sql
stable
set search_path = public, pg_temp
as $$
  select case
    when p_usd is null then null
    else public.admin_int_text(floor(abs(p_usd))) || '.' ||
         lpad((round(abs(p_usd) * 100) - floor(abs(p_usd)) * 100)::text, 2, '0') || ' USD'
  end;
$$;

create or replace function public.admin_page_label(p_path text)
returns text
language plpgsql
stable
set search_path = public, pg_temp
as $$
declare
  v_path text := nullif(btrim(coalesce(p_path, '')), '');
  v_seg  text;
begin
  if v_path is null or v_path = '/' then
    return 'Ana sayfa';
  end if;
  v_seg := lower(split_part(ltrim(v_path, '/'), '/', 1));
  return case v_seg
    when 'messages'         then 'Mesajlar'
    when 'chat'             then 'Sohbet'
    when 'discover'         then 'Keşfet'
    when 'profile'          then 'Profili'
    when 'u'                then 'Başka profil'
    when 'wallet'           then 'Cüzdan'
    when 'earnings'         then 'Kazançlar'
    when 'withdrawals'      then 'Çekim talepleri'
    when 'payouts'          then 'Ödeme yöntemleri'
    when 'notifications'    then 'Bildirimler'
    when 'settings'         then 'Ayarlar'
    when 'feed'             then 'Akış'
    when 'post'             then 'Gönderi'
    when 'story'            then 'Hikâye'
    when 'stories'          then 'Hikâyeler'
    when 'live'             then 'Canlı yayın'
    when 'call'             then 'Görüşme'
    when 'calls'            then 'Arama geçmişi'
    when 'agency'           then 'Ajans paneli'
    when 'auth'             then 'Giriş ekranı'
    when 'login'            then 'Giriş ekranı'
    when 'signup'           then 'Kayıt ekranı'
    when 'complete-profile' then 'Kayıt adımı'
    when 'onboarding'       then 'Kayıt adımı'
    when 'support'          then 'Destek'
    when 'search'           then 'Arama'
    when 'shop'             then 'Mağaza'
    when 'tasks'            then 'Görevler'
    when 'friends'          then 'Arkadaşlar'
    when 'verify'           then 'Doğrulama'
    when 'kyc'              then 'Kimlik doğrulama'
    when 'frames'           then 'Avatar çerçeveleri'
    when 'gifts'            then 'Hediye'
    when 'referral'         then 'Davet programı'
    else initcap(replace(v_seg, '-', ' '))
  end;
end;
$$;

create or replace function public.admin_risk_reason_label(p_reason text)
returns text
language sql
stable
set search_path = public, pg_temp
as $$
  select case
    -- 'kalici-cihaz-hesap:3' gibi sayı taşıyan dinamik sebepler
    when lower(btrim(coalesce(p_reason, ''))) like 'kalici-cihaz-hesap:%'
      then 'Bu cihaz imzasında ' || split_part(lower(btrim(p_reason)), ':', 2) || ' hesap açılmış'
    else case lower(btrim(coalesce(p_reason, '')))
      when 'gecici-posta'           then 'Geçici e-posta adresi'
      when 'dogum-gunu-metadata'    then 'Kayıtta doğum tarihi otomatik doldurulmuş'
      when 'avatar-yok'             then 'Profil fotoğrafı yok'
      when 'emulator'               then 'Sahte (emulatör) cihaz'
      when 'kayit-cihazi'           then 'Kayıt bu cihazdan yapılmış'
      when 'ayni-cihaz-cok-hesap'   then 'Aynı cihazda birden çok hesap'
      when 'ayni-kalici-cihaz'      then 'Aynı kalıcı cihazdan açılmış'
      when 'donanim-kumesi'         then 'Aynı model + şehir dalgası'
      when '60-dk-3-kayit'          then 'Son bir saatte 3+ kayıt'
      when 'gecici-posta-dalgasi'   then 'Geçici e-posta dalgası'
      when 'ayni-ip'                then 'Aynı IP adresinden kayıt'
      when 'gecersiz-ajans-kodu'    then 'Var olmayan ajans kodu'
      when 'oturum-kaydi-yok'       then 'Uygulama kullanımı hiç görünmedi'
      when 'kullanici-adi-basit'    then 'Anlamsız kullanıcı adı'
      else nullif(btrim(coalesce(p_reason, '')), '')
    end
  end;
$$;

create or replace function public.admin_report_reason_label(p_reason text)
returns text
language sql
stable
set search_path = public, pg_temp
as $$
  select case lower(btrim(coalesce(p_reason, '')))
    when 'harassment'             then 'Taciz / rahatsız edici davranış'
    when 'fake_account'           then 'Sahte hesap'
    when 'minor_suspicion'        then 'Reşit olmadığı şüphesi'
    when 'inappropriate_behavior' then 'Uygunsuz davranış'
    when 'fraud'                  then 'Dolandırıcılık'
    when 'spam'                   then 'Spam'
    when 'child_safety'           then 'Çocuk güvenliği'
    when 'non_consensual'         then 'İzinsiz içerik paylaşımı'
    when 'sexual_content'         then 'Cinsel içerik'
    when 'threats'                then 'Tehdit'
    when 'other'                  then 'Diğer'
    else nullif(btrim(coalesce(p_reason, '')), '')
  end;
$$;

create or replace function public.admin_ticket_category_label(p_category text)
returns text
language sql
stable
set search_path = public, pg_temp
as $$
  select case lower(btrim(coalesce(p_category, '')))
    when 'technical'  then 'Teknik sorun'
    when 'kyc'        then 'Kimlik doğrulama'
    when 'abuse'      then 'Kullanıcı şikâyeti'
    when 'account'    then 'Hesap'
    when 'payment'    then 'Ödeme'
    when 'withdrawal' then 'Çekim'
    when 'other'      then 'Diğer'
    else nullif(btrim(coalesce(p_category, '')), '')
  end;
$$;

create or replace function public.admin_ticket_status_label(p_status text)
returns text
language sql
stable
set search_path = public, pg_temp
as $$
  select case lower(btrim(coalesce(p_status, '')))
    when 'open'         then 'Yeni'
    when 'in_progress'  then 'İlgileniliyor'
    when 'waiting_user' then 'Kullanıcı cevabı bekleniyor'
    when 'resolved'     then 'Çözüldü'
    when 'closed'       then 'Kapatıldı'
    else nullif(btrim(coalesce(p_status, '')), '')
  end;
$$;

create or replace function public.admin_account_status_label(p_status text)
returns text
language sql
stable
set search_path = public, pg_temp
as $$
  select case lower(btrim(coalesce(p_status, '')))
    when 'active'     then 'Normal'
    when 'restricted' then 'Kısıtlanmış'
    when 'suspended'  then 'Askıya alınmış'
    when 'closed'     then 'Silinmiş'
    else nullif(btrim(coalesce(p_status, '')), '')
  end;
$$;

create or replace function public.admin_platform_label(p_platform text)
returns text
language sql
stable
set search_path = public, pg_temp
as $$
  select case lower(btrim(coalesce(p_platform, '')))
    when 'android' then 'Android uygulama'
    when 'ios'     then 'iPhone uygulama'
    when 'iphone'  then 'iPhone uygulama'
    when 'web'     then 'Web'
    else nullif(btrim(coalesce(p_platform, '')), '')
  end;
$$;

-- Teknik cluster_key yerine yöneticinin anlayacağı küme başlığı.
create or replace function public.admin_risk_case_title(p_case public.signup_risk_cases)
returns text
language sql
stable
set search_path = public, pg_temp
as $$
  select case p_case.kind
    when 'disposable_wave' then
      'Geçici e-posta servisiyle toplu kayıt' ||
      coalesce(' · ' || (select string_agg(d, ', ') from unnest(p_case.email_domains) d limit 1), '')
    when 'hardware_cluster' then
      'Aynı cihaz modelinden toplu kayıt' ||
      coalesce(' · ' || nullif(btrim(coalesce(p_case.device_model, '')), ''), '') ||
      coalesce(' · ' || nullif(btrim(concat_ws(', ', nullif(btrim(coalesce(p_case.city, '')), ''),
                                                     (select c.name_tr from public.countries c
                                                       where c.code = upper(left(coalesce(p_case.country, ''), 2)))), ''), ''), '')
    when 'stable_device_multi_account' then 'Aynı cihazda birden çok hesap açılmış'
    when 'emulator_signup'             then 'Sahte cihazdan (emulatör) kayıt'
    when 'signup_farm'                 then 'Otomatik kayıt girişimi'
    else 'Şüpheli kayıt kümesi'
  end;
$$;

create or replace function public.admin_risk_case_action_text(p_case public.signup_risk_cases)
returns text
language sql
stable
set search_path = public, pg_temp
as $$
  select case p_case.kind
    when 'disposable_wave'  then 'Bu e-posta servisiyle açılan hesapları inceleyin; çoğu toplu kayıttır.'
    when 'hardware_cluster' then 'Aynı model ve konumdan kısa aralıklarla kayıt girmiş; cihaz çiftliği olabilir.'
    when 'stable_device_multi_account' then 'Aynı kişinin çok hesabı da olabilir, çiftlik de; hesaplara tek tek bakın.'
    when 'emulator_signup'  then 'Gerçek telefon değil; büyük olasılıkla otomasyon.'
    else 'Hesapları tek tek açıp davranışına karar verin.'
  end;
$$;

-- ---------------------------------------------------------------------------
-- 2) RAYLARIN TEK ÇAĞRISI
-- ---------------------------------------------------------------------------

create or replace function public.admin_command_rails(p_active_minutes integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_active integer := greatest(5, least(coalesce(p_active_minutes, 30), 240));
  v_rails  jsonb := '[]'::jsonb;
  v_usd    numeric := coalesce(
    (select usd_per_coin_micros::numeric / 1000000 from public.finance_settings where id = 1), 0.01);
begin
  perform public.admin_require('users.view');

  -- 2.1 ŞU ANDA AKTİF -------------------------------------------------------
  v_rails := v_rails || jsonb_build_object(
    'key', 'active_now',
    'title', 'Şu anda aktif',
    'title_en', 'Active right now',
    'hint', 'Son ' || v_active || ' dakikada uygulamada olan kişiler',
    'hint_en', 'People seen in the last ' || v_active || ' minutes',
    'tone', 'good',
    'kind', 'user',
    'items', coalesce((
      select jsonb_agg(x.j order by x.k desc)
        from (
          select jsonb_build_object(
                   'user_id', a.user_id,
                   'name', a.name,
                   'username', a.username,
                   'avatar', a.avatar_url,
                   'label', public.admin_page_label(a.current_page),
                   'sub', trim(both ' ·' from concat_ws(' ·',
                     public.admin_platform_label(a.platform),
                     nullif(btrim(coalesce(a.city, '')), ''),
                     coalesce(a.country_name, ''))),
                   'country_code', a.country_code,
                   'ts', a.last_seen_at,
                   'flag', case when a.registered_at >= current_date then 'bugün kayıt' else null end,
                   'metric', a.ago::numeric,
                   'metric_kind', 'minutes'
                 ) j,
                 a.last_seen_at k
            from (
              select s.user_id,
                     coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.username,
                              left(s.user_id::text, 8)) name,
                     p.username,
                     nullif(btrim(coalesce(p.avatar_url, '')), '') avatar_url,
                     p.country_code,
                     c.name_tr country_name,
                     s.current_page, s.platform, s.city, s.last_seen_at,
                     au.created_at registered_at,
                     greatest(1, round(extract(epoch from (now() - s.last_seen_at)) / 60))::int ago
                from (
                  select distinct on (vs.user_id) vs.user_id, vs.current_page, vs.platform,
                         vs.city, vs.country, vs.last_seen_at
                    from public.visitor_sessions vs
                   where vs.user_id is not null
                     and vs.last_seen_at >= now() - make_interval(mins => v_active)
                   order by vs.user_id, vs.last_seen_at desc
                ) s
                join public.profiles p on p.id = s.user_id
                left join public.countries c on c.code = s.country
                left join auth.users au on au.id = s.user_id
            ) a
           order by a.last_seen_at desc
           limit 60
        ) x
    ), '[]'::jsonb)
  );

  -- 2.2 BANLANMASI GEREKENLER ----------------------------------------------
  v_rails := v_rails || jsonb_build_object(
    'key', 'problem',
    'title', 'Banlanması gerekenler',
    'title_en', 'Should be banned',
    'hint', 'Cihaz ve e-posta kümesinde işaretlenmiş hesaplar',
    'hint_en', 'Accounts flagged by the device and e-mail clustering rules',
    'tone', 'bad',
    'kind', 'user',
    'items', coalesce((
      select jsonb_agg(x.j order by x.k desc, x.m desc)
        from (
          select jsonb_build_object(
                   'user_id', r.user_id,
                   'name', r.name,
                   'username', r.username,
                   'avatar', r.avatar_url,
                   'label', r.case_title,
                   'sub', trim(both ' ·' from concat_ws(' ·',
                     nullif(btrim(coalesce(r.city, '')), ''),
                     coalesce(r.country_name, ''),
                     nullif(btrim(coalesce(r.device_model, '')), ''),
                     nullif(btrim(coalesce(r.email_domain, '')), ''))),
                   'reasons', coalesce((
                     select jsonb_agg(public.admin_risk_reason_label(y))
                       from unnest(r.reasons) y
                      where coalesce(nullif(btrim(y), ''), '') <> ''
                   ), '[]'::jsonb),
                   'case_id', r.case_id,
                   'case_title', r.case_title,
                   'account_status', r.account_status,
                   'deleted', r.deleted,
                   'ts', r.updated_at,
                   'metric', r.score::numeric,
                   'metric_kind', 'risk'
                 ) j,
                 r.updated_at k,
                 r.score m
          from (
            select g.user_id,
                   coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''),
                            nullif(btrim(coalesce(g.username, '')), ''),
                            left(g.user_id::text, 8)) name,
                   p.username,
                   nullif(btrim(coalesce(p.avatar_url, '')), '') avatar_url,
                   g.email_domain,
                   g.device_model,
                   g.city,
                   cn.name_tr country_name,
                   g.reasons,
                   g.score,
                   g.case_id,
                   public.admin_risk_case_title(c3) case_title,
                   pp.status account_status,
                   g.updated_at,
                   (p.id is null) deleted
              from (
                select distinct on (a.user_id)
                       a.user_id, a.username, a.email_domain, a.device_model, a.city,
                       a.country, a.reasons, a.score, a.case_id, a.updated_at
                  from public.signup_risk_accounts a
                  join public.signup_risk_cases c on c.id = a.case_id
                 where a.status = 'flagged'
                   and c.status in ('open', 'reviewing')
                 order by a.user_id, a.score desc
              ) g
              join public.signup_risk_cases c3 on c3.id = g.case_id
              left join public.profiles p on p.id = g.user_id
              left join public.profiles_private pp on pp.user_id = g.user_id
              left join public.countries cn on cn.code = upper(left(coalesce(g.country, ''), 2))
          ) r
          order by r.score desc, r.updated_at desc
          limit 80
        ) x
    ), '[]'::jsonb)
  );

  -- 2.3 ŞÜPHELİ HESAPLAR ----------------------------------------------------
  v_rails := v_rails || jsonb_build_object(
    'key', 'suspects',
    'title', 'Şüpheli hesaplar',
    'title_en', 'Suspicious accounts',
    'hint', 'Son 3 günde açılmış, henüz kümelenmemiş sinyalli hesaplar',
    'hint_en', 'Recent accounts with fraud signals not yet clustered',
    'tone', 'warn',
    'kind', 'user',
    'items', coalesce((
      select jsonb_agg(x.j order by x.k desc, x.m desc)
        from (
          select jsonb_build_object(
                   'user_id', s.user_id,
                   'name', s.name,
                   'username', s.username,
                   'avatar', s.avatar_url,
                   'label', s.label,
                   'sub', trim(both ' ·' from concat_ws(' ·',
                     nullif(btrim(coalesce(s.signup_city, '')), ''),
                     coalesce(s.country_name, ''),
                     nullif(btrim(coalesce(s.device_model, '')), ''))),
                   'reasons', coalesce((
                     select jsonb_agg(public.admin_risk_reason_label(y)) from unnest(s.reasons) y
                   ), '[]'::jsonb),
                   'ts', s.registered_at,
                   'metric', s.score::numeric,
                   'metric_kind', 'risk'
                 ) j,
                 s.registered_at k,
                 s.score m
          from (
            select p.id user_id,
                   coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.username) name,
                   p.username,
                   nullif(btrim(coalesce(p.avatar_url, '')), '') avatar_url,
                   c.name_tr country_name,
                   ua.signup_city,
                   uc.device_model,
                   u.created_at registered_at,
                   greatest(
                     (case when public.email_domain_is_disposable(u.email) then 45 else 0 end),
                     (case when em.user_id is not null then 55 else 0 end),
                     (case when tw.user_id is not null then 40 else 0 end)
                   ) score,
                   (
                     case when public.email_domain_is_disposable(u.email) then array['gecici-posta'] else '{}'::text[] end ||
                     case when em.user_id is not null then array['emulator'] else '{}'::text[] end ||
                     case when tw.user_id is not null then array['ayni-cihaz-cok-hesap'] else '{}'::text[] end
                   ) reasons,
                   case
                     when em.user_id is not null then 'Sahte cihazdan (emulatör) açılmış'
                     when public.email_domain_is_disposable(u.email) then 'Geçici e-posta ile açılmış'
                     else 'Aynı cihazda birden çok hesap'
                   end label
              from public.profiles p
              join auth.users u on u.id = p.id
              left join public.countries c on c.code = p.country_code
              left join public.user_acquisition ua on ua.user_id = p.id
              left join lateral (
                select d.device_model
                  from public.user_device_stable d
                 where d.user_id = p.id
                 order by d.last_seen_at desc
                 limit 1
              ) uc on true
              left join lateral (
                select d.user_id
                  from public.user_device_stable d
                 where d.user_id = p.id and coalesce(d.is_emulator, false)
                 limit 1
              ) em on true
              left join lateral (
                select a1.user_id
                  from public.user_device_stable a1
                  join public.user_device_stable a2
                    on a2.stable_hash = a1.stable_hash and a2.user_id <> a1.user_id
                 where a1.user_id = p.id
                 limit 1
              ) tw on true
             where u.created_at >= now() - interval '3 days'
               and (public.email_domain_is_disposable(u.email)
                    or em.user_id is not null
                    or tw.user_id is not null)
               and not exists (
                 select 1
                   from public.signup_risk_accounts ra
                   join public.signup_risk_cases rc on rc.id = ra.case_id
                  where ra.user_id = p.id
                    and ra.status = 'flagged'
                    and rc.status in ('open', 'reviewing')
               )
          ) s
          where s.score >= 40
          order by s.score desc, s.registered_at desc
          limit 60
        ) x
    ), '[]'::jsonb)
  );

  -- 2.4 ŞİKÂYET EDİLENLER ---------------------------------------------------
  v_rails := v_rails || jsonb_build_object(
    'key', 'complaints',
    'title', 'Hakkında şikâyet olanlar',
    'title_en', 'Reported accounts',
    'hint', 'Avatare tıklayınca şikâyetin içeriği görünür',
    'hint_en', 'Tap an avatar to read the complaint',
    'tone', 'bad',
    'kind', 'report',
    'items', coalesce((
      select jsonb_agg(x.j order by x.k desc)
        from (
          select jsonb_build_object(
                   'report_id', r.id,
                   'user_id', r.reported_user_id,
                   'name', r.target_name,
                   'username', r.target_username,
                   'avatar', r.target_avatar,
                   'label', r.reason_label,
                   'sub', left(coalesce(nullif(btrim(r.details), ''), 'Açıklama bırakmamış'), 120),
                   'body', nullif(btrim(coalesce(r.details, '')), ''),
                   'reporter', r.reporter_name,
                   'reporter_id', r.reporter_id,
                   'status', r.status,
                   'ts', r.created_at,
                   'metric', null::numeric,
                   'metric_kind', null
                 ) j,
                 r.created_at k
            from (
              select rep.id, rep.reported_user_id, rep.details, rep.created_at, rep.status, rep.reporter_id,
                     public.admin_report_reason_label(rep.reason::text) reason_label,
                     coalesce(nullif(btrim(concat_ws(' ', tp.first_name, tp.last_name)), ''), tp.username,
                              'Silinmiş hesap') target_name,
                     tp.username target_username,
                     nullif(btrim(coalesce(tp.avatar_url, '')), '') target_avatar,
                     coalesce(nullif(btrim(concat_ws(' ', rp.first_name, rp.last_name)), ''), rp.username) reporter_name
                from public.reports rep
                left join public.profiles tp on tp.id = rep.reported_user_id
                left join public.profiles rp on rp.id = rep.reporter_id
               where rep.status in ('open', 'reviewing')
            ) r
           order by r.created_at desc
           limit 60
        ) x
    ), '[]'::jsonb)
  );

  -- 2.5 AÇIK DESTEK TALEPLERİ ----------------------------------------------
  v_rails := v_rails || jsonb_build_object(
    'key', 'support',
    'title', 'Destek bekleyenler',
    'title_en', 'Open support',
    'hint', 'Cevap bekleyen destek konuşmaları',
    'hint_en', 'Tickets still waiting for an answer',
    'tone', 'warn',
    'kind', 'ticket',
    'items', coalesce((
      select jsonb_agg(x.j order by x.k desc)
        from (
          select jsonb_build_object(
                   'ticket_id', t.id,
                   'user_id', t.user_id,
                   'name', t.name,
                   'username', t.username,
                   'avatar', t.avatar_url,
                   'label', left(btrim(coalesce(nullif(t.subject, ''), 'Destek talebi')), 90),
                   'sub', trim(both ' ·' from concat_ws(' ·',
                     public.admin_ticket_category_label(t.category::text),
                     public.admin_ticket_status_label(t.status::text),
                     case when t.has_attachment then 'ekli' else null end)),
                   'body', left(coalesce(nullif(btrim(t.last_body), ''), ''), 220),
                   'status', t.status,
                   'ts', t.last_message_at,
                   'metric', null::numeric,
                   'metric_kind', null
                 ) j,
                 t.last_message_at k
            from (
              select st.id, st.user_id, st.subject, st.category, st.status, st.last_message_at,
                     coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.username) name,
                     p.username,
                     nullif(btrim(coalesce(p.avatar_url, '')), '') avatar_url,
                     m.body last_body,
                     coalesce(jsonb_array_length(m.attachments), 0) > 0 has_attachment
                from public.support_tickets st
                join public.profiles p on p.id = st.user_id
                left join lateral (
                  select sm.body, sm.attachments
                    from public.support_ticket_messages sm
                   where sm.ticket_id = st.id
                   order by sm.created_at desc
                   limit 1
                ) m on true
               where st.status in ('open', 'in_progress', 'waiting_user')
            ) t
           order by t.last_message_at desc
           limit 60
        ) x
    ), '[]'::jsonb)
  );

  -- 2.6 HARCAYANLAR ---------------------------------------------------------
  v_rails := v_rails || jsonb_build_object(
    'key', 'spenders',
    'title', 'Harcama yapanlar',
    'title_en', 'Spending now',
    'hint', 'Son 24 saatte coin harcadıran hesaplar',
    'hint_en', 'Coin spenders in the last 24 hours',
    'tone', 'good',
    'kind', 'user',
    'items', coalesce((
      select jsonb_agg(x.j order by x.k desc)
        from (
          select jsonb_build_object(
                   'user_id', s.user_id,
                   'name', s.name,
                   'username', s.username,
                   'avatar', s.avatar_url,
                   'label', public.admin_int_text(s.coins) || ' coin harcadı',
                   'sub', trim(both ' ·' from concat_ws(' ·',
                     s.deals || ' işlem',
                     coalesce(s.country_name, ''),
                     nullif(btrim(coalesce(s.city, '')), ''))),
                   'ts', s.last_at,
                   'metric', s.coins::numeric,
                   'metric_kind', 'coins',
                   'usd', round(s.coins * v_usd, 2)
                 ) j,
                 s.coins k
            from (
              select l.user_id,
                     coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.username) name,
                     p.username,
                     nullif(btrim(coalesce(p.avatar_url, '')), '') avatar_url,
                     c.name_tr country_name,
                     vs.city,
                     sum(-l.delta) coins,
                     count(*)::int deals,
                     max(l.created_at) last_at
                from public.coin_ledger l
                join public.profiles p on p.id = l.user_id
                left join public.countries c on c.code = p.country_code
                left join lateral (
                  select v.city
                    from public.visitor_sessions v
                   where v.user_id = l.user_id and nullif(btrim(v.city), '') is not null
                   order by v.last_seen_at desc
                   limit 1
                ) vs on true
               where l.created_at >= now() - interval '24 hours'
                 and l.delta < 0
                 and l.entry_type in ('call_spend', 'gift_spend', 'private_photo_purchase',
                                      'frame_purchase', 'call_voice_spend', 'reservation_spend')
               group by l.user_id, p.first_name, p.last_name, p.username, p.avatar_url, c.name_tr, vs.city
            ) s
           order by s.coins desc
           limit 50
        ) x
    ), '[]'::jsonb)
  );

  -- 2.7 ANLIK KAZANÇ --------------------------------------------------------
  v_rails := v_rails || jsonb_build_object(
    'key', 'instant_earners',
    'title', 'Anlık kazanç',
    'title_en', 'Earning now',
    'hint', 'Son 1 saatte kazanç yazılan hesaplar',
    'hint_en', 'Accounts credited in the last hour',
    'tone', 'good',
    'kind', 'user',
    'items', coalesce((
      select jsonb_agg(x.j order by x.k desc)
        from (
          select jsonb_build_object(
                   'user_id', e.user_id,
                   'name', e.name,
                   'username', e.username,
                   'avatar', e.avatar_url,
                   'label', public.admin_int_text(e.coins) || ' coin kazandı',
                   'sub', trim(both ' ·' from concat_ws(' ·',
                     public.admin_money_text(e.usd),
                     e.deals || ' görüşme',
                     coalesce(e.country_name, ''))),
                   'ts', e.last_at,
                   'metric', e.coins::numeric,
                   'metric_kind', 'coins',
                   'usd', e.usd
                 ) j,
                 e.coins k
            from (
              select el.user_id,
                     coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.username) name,
                     p.username,
                     nullif(btrim(coalesce(p.avatar_url, '')), '') avatar_url,
                     c.name_tr country_name,
                     sum(greatest(el.net_coins, 0)) coins,
                     round(sum(greatest(el.net_minor, 0))::numeric / 100, 2) usd,
                     count(*)::int deals,
                     max(el.created_at) last_at
                from public.earnings_ledger el
                join public.profiles p on p.id = el.user_id
                left join public.countries c on c.code = p.country_code
               where el.created_at >= now() - interval '1 hour'
                 and el.entry_type <> 'reversal'
               group by el.user_id, p.first_name, p.last_name, p.username, p.avatar_url, c.name_tr
            ) e
           order by e.coins desc
           limit 50
        ) x
    ), '[]'::jsonb)
  );

  -- 2.8 EN ÇOK KAZANANLAR ---------------------------------------------------
  v_rails := v_rails || jsonb_build_object(
    'key', 'top_earners',
    'title', 'En çok kazananlar',
    'title_en', 'Top earners',
    'hint', 'Son 7 günün kazanç şampiyonları',
    'hint_en', 'Best earners of the last 7 days',
    'tone', 'good',
    'kind', 'user',
    'items', coalesce((
      select jsonb_agg(x.j order by x.k desc)
        from (
          select jsonb_build_object(
                   'user_id', e.user_id,
                   'name', e.name,
                   'username', e.username,
                   'avatar', e.avatar_url,
                   'label', public.admin_int_text(e.coins) || ' coin kazandı',
                   'sub', trim(both ' ·' from concat_ws(' ·',
                     public.admin_money_text(e.usd),
                     'cebinde ' || public.admin_money_text(e.available / 100),
                     coalesce(e.country_name, ''))),
                   'ts', e.last_at,
                   'metric', e.coins::numeric,
                   'metric_kind', 'coins',
                   'usd', e.usd,
                   'position', e.rn
                 ) j,
                 e.coins k
            from (
              select x2.*, row_number() over (order by x2.coins desc) rn
                from (
                  select el.user_id,
                         coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.username) name,
                         p.username,
                         nullif(btrim(coalesce(p.avatar_url, '')), '') avatar_url,
                         c.name_tr country_name,
                         sum(greatest(el.net_coins, 0)) coins,
                         round(sum(greatest(el.net_minor, 0))::numeric / 100, 2) usd,
                         coalesce(ew.available_minor, 0) available,
                         max(el.created_at) last_at
                    from public.earnings_ledger el
                    join public.profiles p on p.id = el.user_id
                    left join public.countries c on c.code = p.country_code
                    left join public.earnings_wallets ew on ew.user_id = el.user_id
                   where el.created_at >= now() - interval '7 days'
                     and el.entry_type <> 'reversal'
                   group by el.user_id, p.first_name, p.last_name, p.username, p.avatar_url,
                            c.name_tr, ew.available_minor
                ) x2
            ) e
           where e.coins > 0
           order by e.coins desc
           limit 50
        ) x
    ), '[]'::jsonb)
  );

  -- 2.9 YENİ KAYITLAR -------------------------------------------------------
  v_rails := v_rails || jsonb_build_object(
    'key', 'new_signups',
    'title', 'Yeni kayıtlar',
    'title_en', 'New signups',
    'hint', 'Son 24 saatte açılan hesaplar',
    'hint_en', 'Accounts opened in the last 24 hours',
    'tone', 'neutral',
    'kind', 'user',
    'items', coalesce((
      select jsonb_agg(x.j order by x.k desc)
        from (
          select jsonb_build_object(
                   'user_id', n.user_id,
                   'name', n.name,
                   'username', n.username,
                   'avatar', n.avatar_url,
                   'label', coalesce(n.country_name, 'Ülke belirtilmemiş'),
                   'sub', trim(both ' ·' from concat_ws(' ·',
                     nullif(btrim(coalesce(n.city, '')), ''),
                     case when n.disposable then 'geçici e-posta' else null end,
                     public.admin_platform_label(n.platform))),
                   'ts', n.registered_at,
                   'disposable', n.disposable,
                   'risk', n.risk_score,
                   'metric', n.risk_score::numeric,
                   'metric_kind', case when n.risk_score >= 40 then 'risk' else null end
                 ) j,
                 n.registered_at k
            from (
              select p.id user_id,
                     coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.username) name,
                     p.username,
                     nullif(btrim(coalesce(p.avatar_url, '')), '') avatar_url,
                     c.name_tr country_name,
                     coalesce(ua.signup_city, vs.city) city,
                     ua.platform,
                     public.email_domain_is_disposable(u.email) disposable,
                     coalesce(rs.score, 0) risk_score,
                     u.created_at registered_at
                from public.profiles p
                join auth.users u on u.id = p.id
                left join public.countries c on c.code = p.country_code
                left join public.user_acquisition ua on ua.user_id = p.id
                left join lateral (
                  select s.score
                    from public.signup_risk_accounts s
                   where s.user_id = p.id and s.status <> 'cleared'
                   order by s.score desc
                   limit 1
                ) rs on true
                left join lateral (
                  select v.city
                    from public.visitor_sessions v
                   where v.user_id = p.id and nullif(btrim(v.city), '') is not null
                   order by v.last_seen_at desc
                   limit 1
                ) vs on true
               where u.created_at >= now() - interval '24 hours'
            ) n
           order by n.registered_at desc
           limit 80
        ) x
    ), '[]'::jsonb)
  );

  -- 2.10 ÜLKELER ------------------------------------------------------------
  v_rails := v_rails || jsonb_build_object(
    'key', 'countries',
    'title', 'Ülkeler',
    'title_en', 'Countries',
    'hint', 'Tıklayınca o ülkenin kullanıcıları açılır',
    'hint_en', 'Tap a country to list its users',
    'tone', 'neutral',
    'kind', 'country',
    'items', coalesce((
      select jsonb_agg(x.j order by x.k desc)
        from (
          select jsonb_build_object(
                   'country_code', g.country_code,
                   'name', coalesce(g.country_name, g.country_code),
                   'label', public.admin_int_text(g.users) || ' kullanıcı',
                   'sub', trim(both ' ·' from concat_ws(' ·',
                     case when g.active > 0 then g.active || ' şu anda aktif' else null end,
                     case when g.today > 0 then 'bugün ' || g.today || ' kayıt' else null end,
                     case when g.disposable > 0 then g.disposable || ' geçici e-posta' else null end)),
                   'metric', g.users::numeric,
                   'metric_kind', 'users',
                   'avatars', g.avatars,
                   'flag', case when g.disposable >= 5 then 'yoğun geçici post' else null end
                 ) j,
                 g.users k
            from (
              select base.country_code,
                     cn.name_tr country_name,
                     base.users, base.active, base.today, base.disposable,
                     coalesce(av.json, '[]'::jsonb) avatars
                from (
                  select p.country_code,
                         count(*)::int users,
                         count(ls.user_id)::int active,
                         count(*) filter (where u.created_at >= current_date)::int today,
                         count(*) filter (where public.email_domain_is_disposable(u.email))::int disposable
                    from public.profiles p
                    join auth.users u on u.id = p.id
                    left join (
                      select distinct vs.user_id
                        from public.visitor_sessions vs
                       where vs.last_seen_at >= now() - interval '30 minutes'
                         and vs.user_id is not null
                    ) ls on ls.user_id = p.id
                   where nullif(btrim(coalesce(p.country_code, '')), '') is not null
                   group by p.country_code
                ) base
                left join public.countries cn on cn.code = base.country_code
                left join lateral (
                  select jsonb_agg(jsonb_build_object(
                           'user_id', z.id, 'username', z.username, 'avatar', z.avatar_url
                         )) json
                    from (
                      select p2.id, p2.username, nullif(btrim(coalesce(p2.avatar_url, '')), '') avatar_url
                        from public.profiles p2
                       where p2.country_code = base.country_code
                       order by (nullif(btrim(coalesce(p2.avatar_url, '')), '') is not null) desc,
                                p2.created_at desc
                       limit 5
                    ) z
                ) av on true
               order by base.users desc
               limit 24
            ) g
        ) x
    ), '[]'::jsonb)
  );

  -- 2.11 SİLİNEN HESAPLAR ---------------------------------------------------
  v_rails := v_rails || jsonb_build_object(
    'key', 'deleted',
    'title', 'Hesabını silenler',
    'title_en', 'Deleted accounts',
    'hint', 'Silinmiş hesaplar okunabilir kalır; tıklayın',
    'hint_en', 'Deleted accounts stay readable; tap one',
    'tone', 'neutral',
    'kind', 'deleted',
    'items', coalesce((
      select jsonb_agg(x.j order by x.k desc)
        from (
          select jsonb_build_object(
                   'user_id', d.user_id,
                   'archive_id', d.archive_id,
                   'name', d.name,
                   'username', d.username,
                   'avatar', d.avatar_url,
                   'email', d.email,
                   'label', case d.origin when 'admin' then 'Yönetici sildi' else 'Kendi hesabını sildi' end,
                   'sub', trim(both ' ·' from concat_ws(' ·',
                     coalesce(d.country_name, ''),
                     case when d.media_count > 0 then d.media_count || ' yedek görsel' else 'görsel yedeği yok' end,
                     nullif(btrim(coalesce(d.reason, '')), ''))),
                   'origin', d.origin,
                   'ts', d.deleted_at,
                   'registered_at', d.registered_at,
                   'media_count', d.media_count,
                   'metric', null::numeric,
                   'metric_kind', null
                 ) j,
                 d.deleted_at k
            from (
              select s.user_id,
                     s.id archive_id,
                     'user' origin,
                     coalesce(nullif(btrim(s.display_name), ''),
                              nullif(btrim(concat_ws(' ', s.first_name, s.last_name)), ''),
                              s.username, left(s.user_id::text, 8)) name,
                     s.username,
                     nullif(btrim(coalesce(s.avatar_url, '')), '') avatar_url,
                     s.email,
                     c.name_tr country_name,
                     s.registered_at,
                     s.deleted_at,
                     null::text reason,
                     coalesce(md.cnt, 0)::int media_count
                from public.self_deleted_users s
                left join public.countries c on c.code = upper(left(coalesce(s.country_code, ''), 2))
                left join lateral (
                  select count(*) cnt from public.deleted_user_media m where m.user_id = s.user_id
                ) md on true
              union all
              select a.user_id,
                     a.id,
                     'admin',
                     coalesce(nullif(btrim(a.display_name), ''), a.username, left(a.user_id::text, 8)),
                     a.username,
                     nullif(btrim(coalesce(a.avatar_url, '')), ''),
                     a.email,
                     null::text,
                     coalesce((select au.created_at from auth.users au where au.id = a.user_id), a.created_at),
                     a.created_at,
                     a.reason,
                     coalesce(md.cnt, 0)::int
                from public.admin_deleted_users a
                left join lateral (
                  select count(*) cnt from public.deleted_user_media m where m.user_id = a.user_id
                ) md on true
            ) d
           order by d.deleted_at desc nulls last
           limit 60
        ) x
    ), '[]'::jsonb)
  );

  return jsonb_build_object(
    'generated_at', now(),
    'active_minutes', v_active,
    'usd_per_coin', v_usd,
    'summary', jsonb_build_object(
      'total_users', (select count(*)::int from public.profiles),
      'active_now', jsonb_array_length(v_rails -> 0 -> 'items'),
      'problem_accounts', (select count(distinct a.user_id)::int
                             from public.signup_risk_accounts a
                             join public.signup_risk_cases c on c.id = a.case_id
                            where a.status = 'flagged' and c.status in ('open', 'reviewing')),
      'open_cases', (select count(*)::int from public.signup_risk_cases where status in ('open', 'reviewing')),
      'open_tickets', (select count(*)::int from public.support_tickets
                        where status in ('open', 'in_progress', 'waiting_user')),
      'open_reports', (select count(*)::int from public.reports where status in ('open', 'reviewing')),
      'signups_today', (select count(*)::int from auth.users where created_at >= current_date),
      'spend_today_coins', coalesce((select sum(-l.delta)::numeric from public.coin_ledger l
                                      where l.created_at >= current_date and l.delta < 0), 0),
      'earn_today_coins', coalesce((select sum(el.net_coins)::numeric from public.earnings_ledger el
                                     where el.created_at >= current_date and el.entry_type <> 'reversal'), 0),
      'deleted_total', (select (count(*)::int) + (select count(*)::int from public.self_deleted_users)
                          from public.admin_deleted_users)
    ),
    'rails', v_rails
  );
end;
$$;

comment on function public.admin_command_rails(integer) is
  'Admin ana ekranının tüm avatar raylarını tek turda döndürür.';

-- ---------------------------------------------------------------------------
-- 3) KARAKTER BAŞINA ÖNERİ (silinmiş hesaplar dahil)
-- ---------------------------------------------------------------------------

create or replace function public.admin_user_suggest(p_query text, p_limit integer default 12)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_q text := lower(btrim(coalesce(p_query, '')));
  v_limit integer := greatest(1, least(coalesce(p_limit, 12), 40));
  v_can_mail boolean := public.admin_has_permission('users.email.view');
  v_total integer := 0;
  v_rows jsonb := '[]'::jsonb;
begin
  perform public.admin_require('users.view');

  if v_q = '' then
    return jsonb_build_object('total', 0, 'rows', '[]'::jsonb, 'query', v_q);
  end if;

  with live as (
    select p.id user_id,
           coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.username) name,
           p.username,
           nullif(btrim(coalesce(p.avatar_url, '')), '') avatar_url,
           upper(left(nullif(p.country_code, ''), 2)) country_code,
           (case when v_q ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+$' and lower(coalesce(u.email, '')) = v_q then 100
                 when lower(coalesce(p.username, '')) = v_q then 95
                 when lower(coalesce(p.username, '')) like v_q || '%' then 85
                 when lower(coalesce(concat_ws(' ', p.first_name, p.last_name), '')) like v_q || '%' then 75
                 when lower(coalesce(p.username, '')) like '%' || v_q || '%' then 65
                 when lower(coalesce(concat_ws(' ', p.first_name, p.last_name), '')) like '%' || v_q || '%' then 55
                 when v_can_mail and position(v_q in lower(coalesce(u.email, ''))) > 0 then 45
                 else 0 end) score,
           'live' origin,
           u.email,
           pp.status account_status,
           u.created_at registered_at,
           coalesce(cw.total_coins, 0) coins
      from public.profiles p
      join auth.users u on u.id = p.id
      left join public.profiles_private pp on pp.user_id = p.id
      left join public.coin_wallets cw on cw.user_id = p.id
     where lower(coalesce(p.username, '')) like '%' || v_q || '%'
        or lower(coalesce(concat_ws(' ', p.first_name, p.last_name), '')) like '%' || v_q || '%'
        or (v_can_mail and position(v_q in lower(coalesce(u.email, ''))) > 0)
  ),
  gone as (
    select s.user_id,
           coalesce(nullif(btrim(s.display_name), ''),
                    nullif(btrim(concat_ws(' ', s.first_name, s.last_name)), ''),
                    s.username) name,
           s.username,
           nullif(btrim(coalesce(s.avatar_url, '')), '') avatar_url,
           upper(left(nullif(s.country_code, ''), 2)) country_code,
           (case when v_q ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+$' and lower(coalesce(s.email, '')) = v_q then 100
                 when lower(coalesce(s.username, '')) = v_q then 95
                 when lower(coalesce(s.username, '')) like v_q || '%' then 85
                 when lower(coalesce(concat_ws(' ', s.first_name, s.last_name, s.display_name), '')) like v_q || '%' then 75
                 when lower(coalesce(s.username, '')) like '%' || v_q || '%' then 60
                 when position(v_q in lower(coalesce(s.email, ''))) > 0 then 50
                 else 0 end) score,
           'user_deleted' origin,
           s.email,
           'closed'::public.account_status account_status,
           s.deleted_at registered_at,
           0::bigint coins
      from public.self_deleted_users s
     where lower(coalesce(s.username, '')) like '%' || v_q || '%'
        or lower(coalesce(concat_ws(' ', s.first_name, s.last_name, s.display_name), '')) like '%' || v_q || '%'
        or position(v_q in lower(coalesce(s.email, ''))) > 0
    union all
    select a.user_id,
           coalesce(nullif(btrim(a.display_name), ''), a.username) name,
           a.username,
           nullif(btrim(coalesce(a.avatar_url, '')), '') avatar_url,
           null::text country_code,
           (case when v_q ~ '^[a-z0-9._%+-]+@[a-z0-9.-]+$' and lower(coalesce(a.email, '')) = v_q then 100
                 when lower(coalesce(a.username, '')) = v_q then 95
                 when lower(coalesce(a.username, '')) like v_q || '%' then 85
                 when lower(coalesce(a.display_name, '')) like v_q || '%' then 75
                 when position(v_q in lower(coalesce(a.email, ''))) > 0 then 50
                 else 0 end) score,
           'admin_deleted' origin,
           a.email,
           'closed'::public.account_status,
           a.created_at,
           0::bigint
      from public.admin_deleted_users a
     where lower(coalesce(a.username, '')) like '%' || v_q || '%'
        or lower(coalesce(a.display_name, '')) like '%' || v_q || '%'
        or position(v_q in lower(coalesce(a.email, ''))) > 0
  ),
  merged as (
    select * from live where score > 0
    union all
    select * from gone where score > 0
  ),
  dedup as (
    select distinct on (user_id) *
      from merged
     order by user_id, score desc
  ),
  enriched as (
    select d.*,
           cn.name_tr country_name,
           coalesce(rs.score, 0) risk,
           count(*) over () total,
           row_number() over (order by d.score desc, d.registered_at desc nulls last) rn
      from dedup d
      left join public.countries cn on cn.code = d.country_code
      left join lateral (
        select s.score
          from public.signup_risk_accounts s
         where s.user_id = d.user_id and s.status <> 'cleared'
         order by s.score desc
         limit 1
      ) rs on true
  )
  select max(e.total)::int,
         coalesce(jsonb_agg(jsonb_build_object(
           'user_id', e.user_id,
           'name', coalesce(nullif(btrim(e.name), ''), left(e.user_id::text, 8)),
           'username', e.username,
           'avatar', e.avatar_url,
           'country_code', e.country_code,
           'country', e.country_name,
           'email', case when v_can_mail then e.email else null end,
           'account_status', e.account_status,
           'status_label', public.admin_account_status_label(e.account_status::text),
           'origin', e.origin,
           'deleted', e.origin <> 'live',
           'registered_at', e.registered_at,
           'coins', e.coins,
           'risk', e.risk
         ) order by e.rn), '[]'::jsonb)
    into v_total, v_rows
    from enriched e
   where e.rn <= v_limit;

  return jsonb_build_object(
    'total', coalesce(v_total, 0),
    'rows', coalesce(v_rows, '[]'::jsonb),
    'query', v_q
  );
end;
$$;

comment on function public.admin_user_suggest(text, integer) is
  'Yazılan her karakter için anlık kullanıcı önerisi; silinmiş hesap arşivlerini de tarar.';

-- ---------------------------------------------------------------------------
-- 4) ÜLKE KULLANICILARI
-- ---------------------------------------------------------------------------

create or replace function public.admin_country_users(p_code text, p_limit integer default 60, p_offset integer default 0)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_code text := upper(left(btrim(coalesce(p_code, '')), 2));
  v_limit integer := greatest(1, least(coalesce(p_limit, 60), 200));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_rows jsonb := '[]'::jsonb;
  v_total integer := 0;
begin
  perform public.admin_require('users.view');

  if char_length(v_code) <> 2 then
    raise exception 'invalid_country_code';
  end if;

  select count(*)::int into v_total
    from public.profiles p
   where upper(left(nullif(p.country_code, ''), 2)) = v_code;

  select coalesce(jsonb_agg(jsonb_build_object(
           'user_id', r.user_id,
           'name', r.name,
           'username', r.username,
           'avatar', r.avatar_url,
           'label', nullif(btrim(r.label), ''),
           'sub', nullif(btrim(r.sub), ''),
           'ts', r.last_seen_at,
           'registered_at', r.registered_at,
           'coins', r.coins,
           'earned_coins', r.earned_coins,
           'account_status', r.account_status,
           'status_label', public.admin_account_status_label(r.account_status::text),
           'risk', r.risk
         ) order by r.last_seen_at desc nulls last, r.registered_at desc), '[]'::jsonb)
    into v_rows
    from (
      select p.id user_id,
             coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.username) name,
             p.username,
             nullif(btrim(coalesce(p.avatar_url, '')), '') avatar_url,
             trim(both ' ·' from concat_ws(' ·',
               nullif(btrim(coalesce(loc.city, '')), ''),
               public.admin_platform_label(loc.platform),
               case when public.email_domain_is_disposable(u.email) then 'geçici e-posta' else null end)) label,
             trim(both ' ·' from concat_ws(' ·',
               case when pp.status is distinct from 'active'::public.account_status
                    then public.admin_account_status_label(pp.status::text) else null end,
               nullif(btrim(coalesce(p.gender, '')), ''),
               case when public.vip_active_for(p.id) then 'VIP' else null end)) sub,
             loc.last_seen_at,
             u.created_at registered_at,
             coalesce(cw.total_coins, 0) coins,
             coalesce(earn.coins, 0) earned_coins,
             pp.status account_status,
             coalesce(rs.score, 0) risk
        from public.profiles p
        join auth.users u on u.id = p.id
        left join public.profiles_private pp on pp.user_id = p.id
        left join public.coin_wallets cw on cw.user_id = p.id
        left join lateral (
          select sum(greatest(e.net_coins, 0)) coins
            from public.earnings_ledger e
           where e.user_id = p.id and e.entry_type <> 'reversal'
        ) earn on true
        left join lateral (
          select s.city, s.platform, s.last_seen_at
            from public.visitor_sessions s
           where s.user_id = p.id
           order by s.last_seen_at desc
           limit 1
        ) loc on true
        left join lateral (
          select a.score
            from public.signup_risk_accounts a
           where a.user_id = p.id and a.status <> 'cleared'
           order by a.score desc
           limit 1
        ) rs on true
       where upper(left(nullif(p.country_code, ''), 2)) = v_code
       order by loc.last_seen_at desc nulls last, u.created_at desc
       limit v_limit offset v_offset
    ) r;

  return jsonb_build_object(
    'total', coalesce(v_total, 0),
    'rows', coalesce(v_rows, '[]'::jsonb),
    'country', jsonb_build_object(
      'code', v_code,
      'name', coalesce((select name_tr from public.countries where code = v_code), v_code),
      'users', v_total,
      'today', (select count(*)::int
                  from public.profiles p2
                  join auth.users u2 on u2.id = p2.id
                 where upper(left(nullif(p2.country_code, ''), 2)) = v_code
                   and u2.created_at >= current_date),
      'active', (select count(distinct p3.id)::int
                   from public.profiles p3
                   join public.visitor_sessions vs on vs.user_id = p3.id
                  where upper(left(nullif(p3.country_code, ''), 2)) = v_code
                    and vs.last_seen_at >= now() - interval '30 minutes'),
      'disposable', (select count(*)::int
                       from public.profiles p4
                       join auth.users u4 on u4.id = p4.id
                      where upper(left(nullif(p4.country_code, ''), 2)) = v_code
                        and public.email_domain_is_disposable(u4.email))
    )
  );
end;
$$;

comment on function public.admin_country_users(text, integer, integer) is
  'Bir ülkenin kullanıcılarını son aktivite sırasıyla listeler.';

-- ---------------------------------------------------------------------------
-- 5) TEK EKRANLIK İNSAN DOSYASI
-- ---------------------------------------------------------------------------

create or replace function public.admin_person_view(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_usd numeric := coalesce((select usd_per_coin_micros::numeric / 1000000
                               from public.finance_settings where id = 1), 0.01);
  v_can_mail boolean := public.admin_has_permission('users.email.view');
  v_prof jsonb;
  v_priv jsonb;
  v_auth jsonb;
  v_arch jsonb;
  v_self jsonb;
  v_acc jsonb;
  v_risk jsonb;
  v_name text;
  v_gone boolean := false;
  v_rows jsonb;
begin
  perform public.admin_require('users.view');
  if p_user_id is null then
    raise exception 'invalid_user_id';
  end if;

  select to_jsonb(u) into v_auth from auth.users u where u.id = p_user_id;
  select to_jsonb(p) into v_prof from public.profiles p where p.id = p_user_id;
  select to_jsonb(pp) into v_priv from public.profiles_private pp where pp.user_id = p_user_id;
  select to_jsonb(a) into v_arch from public.admin_deleted_users a
   where a.user_id = p_user_id order by a.created_at desc limit 1;
  select to_jsonb(s) into v_self from public.self_deleted_users s
   where s.user_id = p_user_id order by s.created_at desc limit 1;
  -- Kullanıcının sildiği hesabın arşiv anı: profil alanlarının çoğu burada yaşar.
  v_acc := coalesce(nullif(v_self -> 'snapshot' -> 'account', 'null'::jsonb), '{}'::jsonb);

  if v_prof is null and v_arch is null and v_self is null and v_auth is null then
    raise exception 'user_not_found';
  end if;

  v_name := coalesce(
    nullif(btrim(concat_ws(' ', v_prof ->> 'first_name', v_prof ->> 'last_name')), ''),
    nullif(btrim(coalesce(v_self ->> 'display_name', v_acc ->> 'display_name', '')), ''),
    nullif(btrim(concat_ws(' ', v_self ->> 'first_name', v_self ->> 'last_name')), ''),
    nullif(btrim(coalesce(v_arch ->> 'display_name', '')), ''),
    nullif(btrim(coalesce(v_prof ->> 'username', v_self ->> 'username', v_arch ->> 'username', '')), ''),
    left(p_user_id::text, 8)
  );

  -- Silinmiş hesap tespiti: profili kalan "silinmiş" kayıtları da kapsar.
  v_gone := v_prof is null
         or v_self is not null
         or v_arch is not null
         or coalesce(v_priv ->> 'status', '') = 'closed'
         or left(coalesce(v_prof ->> 'username', ''), 8) = 'deleted_';

  v_risk := coalesce(public.signup_account_risk_score(p_user_id), '{}'::jsonb);

  -- 5.1 Kimlik satırları ----------------------------------------------------
  select coalesce(jsonb_agg(jsonb_build_object('label', r.label, 'value', r.value) order by r.ord), '[]'::jsonb)
    into v_rows
    from (
      select 1 ord, 'Ad soyad' label,
             coalesce(nullif(btrim(concat_ws(' ', v_prof ->> 'first_name', v_prof ->> 'last_name')), ''),
                      nullif(btrim(concat_ws(' ', v_acc ->> 'first_name', v_acc ->> 'last_name')), ''),
                      nullif(btrim(coalesce(v_self ->> 'display_name', v_acc ->> 'display_name',
                                            v_arch ->> 'display_name', '')), ''),
                      'Belirtilmemiş') value
      union all select 2, 'Kullanıcı adı',
             coalesce(nullif(btrim(coalesce(v_prof ->> 'username', v_self ->> 'username', v_arch ->> 'username', '')), ''), '—')
      union all select 3, 'E-posta',
             -- Silinmiş hesapta auth kaydı "deleted+…@deleted.invalid"e çevrildiği için
             -- önce arşiv anındaki gerçek adres denenir; yönetici users.email.view ile görür.
             case when v_can_mail
                  then coalesce(nullif(btrim(coalesce(v_arch -> 'snapshot' -> 'auth_user' ->> 'email', '')), ''),
                                nullif(btrim(coalesce(v_acc ->> 'email', '')), ''),
                                nullif(btrim(coalesce(v_self -> 'snapshot' -> 'account' ->> 'email', '')), ''),
                                v_auth ->> 'email', v_self ->> 'email', v_arch ->> 'email') end
      union all select 4, 'Kayıt tarihi',
             to_char((coalesce(v_auth ->> 'created_at', v_self ->> 'registered_at',
                               (v_arch -> 'snapshot' -> 'auth_user') ->> 'created_at'))::timestamptz, 'DD.MM.YYYY HH24:MI')
      union all select 5, 'En son görülme',
             to_char(greatest(
               (select max(last_seen_at) from public.visitor_sessions where user_id = p_user_id),
               (select max(last_seen_at) from public.user_client_info where user_id = p_user_id),
               nullif(btrim(coalesce(v_self ->> 'last_active_at', '')), '')::timestamptz,
               nullif(btrim(coalesce(v_self ->> 'last_sign_in_at', '')), '')::timestamptz
             ), 'DD.MM.YYYY HH24:MI')
      union all select 6, 'Hesap durumu',
             case when v_arch is not null then 'Admin tarafından silinmiş'
                  when v_self is not null then 'Kendi hesabını silmiş'
                  when v_prof is null then 'Silinmiş hesap'
                  else public.admin_account_status_label(v_priv ->> 'status') end
      union all select 7, 'Erişim engeli',
             case
               when (v_auth ->> 'banned_until') is not null
                    and (v_auth ->> 'banned_until')::timestamptz > now()
                    and date_part('year', (v_auth ->> 'banned_until')::timestamptz) >= 2100
                 then 'Süresiz kapalı'
               when (v_auth ->> 'banned_until') is not null
                    and (v_auth ->> 'banned_until')::timestamptz > now()
                 then 'Kapalı · ' || to_char((v_auth ->> 'banned_until')::timestamptz, 'DD.MM.YYYY HH24:MI') || ' sonuna kadar'
               when nullif(btrim(coalesce(v_priv ->> 'suspension_reason', '')), '') is not null
                 then 'Gerekçe: ' || (v_priv ->> 'suspension_reason')
               else 'Yok'
             end
      union all select 8, 'Doğum günü',
             case when nullif(coalesce(v_priv ->> 'birth_date', v_acc ->> 'birth_date'), '') is not null
                  then to_char(coalesce(v_priv ->> 'birth_date', v_acc ->> 'birth_date')::date, 'DD.MM.YYYY')
                       || ' · ' ||
                       (date_part('year', age(coalesce(v_priv ->> 'birth_date', v_acc ->> 'birth_date')::date)))::int
                       || ' yaşında' end
      union all select 9, 'Cinsiyet',
             case lower(coalesce(v_prof ->> 'gender', v_acc ->> 'gender', ''))
               when 'male' then 'Erkek' when 'female' then 'Kadın' when 'other' then 'Diğer'
               when 'bisexual' then 'Biseksüel'
               else nullif(btrim(coalesce(v_prof ->> 'gender', v_acc ->> 'gender', '')), '') end
      union all select 10, 'Ülke',
             coalesce(
               (select c.name_tr from public.countries c
                 where c.code = upper(left(coalesce(nullif(btrim(v_prof ->> 'country_code'), ''),
                                                    nullif(btrim(v_self ->> 'country_code'), ''),
                                                    nullif(btrim(v_acc ->> 'country_code'), '')), 2))),
               'Belirtilmemiş')
      union all select 11, 'Şehir',
             coalesce(
               (select nullif(btrim(vs.city), '') from public.visitor_sessions vs
                 where vs.user_id = p_user_id and nullif(btrim(vs.city), '') is not null
                 order by vs.last_seen_at desc limit 1),
               (select nullif(btrim(ds.signup_city), '') from public.user_device_stable ds
                 where ds.user_id = p_user_id and nullif(btrim(ds.signup_city), '') is not null limit 1))
      union all select 12, 'Tanıtım yazısı',
             nullif(btrim(coalesce(v_prof ->> 'bio', v_acc ->> 'bio', '')), '')
      union all select 13, 'Dakika ücreti',
             case when nullif(coalesce(v_prof ->> 'price_per_minute', v_acc ->> 'price_per_minute'), '') is not null
                  then public.admin_int_text(
                         coalesce(v_prof ->> 'price_per_minute', v_acc ->> 'price_per_minute')::int) || ' coin' end
      union all select 14, 'Kimlik doğrulama',
             case when coalesce((v_prof ->> 'identity_verified')::boolean,
                                (v_acc ->> 'identity_verified')::boolean, false) then 'Doğrulanmış'
                  else 'Doğrulanmamış' end
      union all select 15, 'Kayıt kanalı',
             trim(both ' ·' from concat_ws(' ·',
               nullif(btrim(coalesce(ua.signup_provider, v_acc -> 'providers' ->> 0,
                                     v_self ->> 'provider', '')), ''),
               nullif(btrim(coalesce(ua.channel, '')), ''),
               nullif(btrim(coalesce(ua.utm_source, '')), ''),
               case when nullif(btrim(coalesce(ua.agency_code, '')), '') is not null
                    then 'ajans kodu ' || ua.agency_code else null end,
               case when nullif(btrim(coalesce(ua.referrer_host, '')), '') is not null
                    then 'geliş: ' || ua.referrer_host else null end))
        from (
          select coalesce(ua.signup_provider, v_acc -> 'providers' ->> 0, v_self ->> 'provider') signup_provider,
                 ua.channel, ua.utm_source, ua.agency_code, ua.referrer_host
            from (select 1) d
            left join public.user_acquisition ua on ua.user_id = p_user_id
        ) ua
      union all select 16, 'Kayıt adresi',
             trim(both ' ·' from concat_ws(' ·',
               nullif(btrim(coalesce(ua.signup_region, '')), ''),
               nullif(btrim(coalesce(ua.signup_city, '')), ''),
               nullif(btrim(coalesce(ua.signup_ip::text, '')), ''),
               nullif(btrim(coalesce(ua.landing_path, '')), '')))
        from (
          select ua.signup_region,
                 coalesce(nullif(btrim(ua.signup_city), ''),
                          (select nullif(btrim(ds.signup_city), '') from public.user_device_stable ds
                            where ds.user_id = p_user_id limit 1)) signup_city,
                 ua.signup_ip, ua.landing_path
            from (select 1) d
            left join public.user_acquisition ua on ua.user_id = p_user_id
        ) ua
      union all select 17, 'Hesabı silme tarihi',
             coalesce(
               to_char((v_self ->> 'deleted_at')::timestamptz, 'DD.MM.YYYY HH24:MI'),
               to_char((v_acc ->> 'auth_deleted_at')::timestamptz, 'DD.MM.YYYY HH24:MI'),
               to_char((v_arch ->> 'created_at')::timestamptz, 'DD.MM.YYYY HH24:MI'))
      union all select 18, 'Silinme gerekçesi',
             nullif(btrim(coalesce(v_arch ->> 'reason', '')), '')
    ) r
   where coalesce(nullif(btrim(r.value), ''), '') <> '';

  return jsonb_build_object(
    'user_id', p_user_id,
    'name', v_name,
    'username', coalesce(nullif(btrim(coalesce(v_prof ->> 'username', v_self ->> 'username', v_arch ->> 'username', '')), ''), v_acc ->> 'username'),
    'avatar', coalesce(
      nullif(btrim(coalesce(v_prof ->> 'avatar_url', '')), ''),
      nullif(btrim(coalesce(v_self ->> 'avatar_url', '')), ''),
      nullif(btrim(coalesce(v_acc ->> 'avatar_url', '')), ''),
      nullif(btrim(coalesce(v_arch ->> 'avatar_url', '')), '')
    ),
    'deleted', v_gone,
    'origin', case when v_arch is not null then 'admin_deleted'
                   when v_self is not null then 'user_deleted'
                   when v_prof is not null then 'live'
                   else 'unknown' end,
    'status_label', case when v_arch is not null then 'Admin tarafından silinmiş'
                         when v_self is not null then 'Kendi hesabını silmiş'
                         when v_prof is null then 'Silinmiş hesap'
                         else public.admin_account_status_label(v_priv ->> 'status') end,
    'vip', coalesce(public.vip_active_for(p_user_id), false),
    'identity', v_rows,

    -- 5.2 Para --------------------------------------------------------------
    'money', jsonb_build_object(
      'wallet', jsonb_build_object(
        'purchased', coalesce((select cw.purchased_coins from public.coin_wallets cw where cw.user_id = p_user_id), 0),
        'bonus', coalesce((select cw.bonus_coins from public.coin_wallets cw where cw.user_id = p_user_id), 0),
        'total', coalesce((select cw.total_coins from public.coin_wallets cw where cw.user_id = p_user_id), 0),
        'lifetime_spent', coalesce((select cw.spent_coins from public.coin_wallets cw where cw.user_id = p_user_id), 0)
      ),
      'earnings', jsonb_build_object(
        'pending_usd', round(coalesce((select ew.pending_minor from public.earnings_wallets ew where ew.user_id = p_user_id), 0)::numeric / 100, 2),
        'available_usd', round(coalesce((select ew.available_minor from public.earnings_wallets ew where ew.user_id = p_user_id), 0)::numeric / 100, 2),
        'withdrawn_usd', round(coalesce((select ew.withdrawn_minor from public.earnings_wallets ew where ew.user_id = p_user_id), 0)::numeric / 100, 2),
        'in_transaction_usd', round(coalesce((select ew.in_transaction_minor from public.earnings_wallets ew where ew.user_id = p_user_id), 0)::numeric / 100, 2),
        'lifetime_coins', coalesce((select sum(greatest(e.net_coins, 0)) from public.earnings_ledger e
                                     where e.user_id = p_user_id and e.entry_type <> 'reversal'), 0)
      ),
      'purchases', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'ts', pu.created_at,
                 'coins', pu.total_coins,
                 'amount_usd', round(pu.amount_minor::numeric / 100, 2),
                 'status', pu.status
               ) order by pu.created_at desc)
          from (select * from public.payments py where py.user_id = p_user_id
                 order by py.created_at desc limit 12) pu
      ), '[]'::jsonb),
      'spend_by_kind', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'type', cl.entry_type,
                 'coins', -cl.coins,
                 'deals', cl.deals,
                 'usd', round((-cl.coins) * v_usd, 2)
               ) order by cl.coins asc)
          from (
            select l.entry_type, sum(l.delta) coins, count(*)::int deals
              from public.coin_ledger l
             where l.user_id = p_user_id and l.delta < 0
             group by l.entry_type
          ) cl
      ), '[]'::jsonb),
      'moves', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'ts', cl.created_at, 'type', cl.entry_type, 'delta', cl.delta,
                 'usd', round((cl.delta * v_usd)::numeric, 2)
               ) order by cl.created_at desc)
          from (select * from public.coin_ledger c2 where c2.user_id = p_user_id
                 order by c2.created_at desc limit 25) cl
      ), '[]'::jsonb)
    ),

    -- 5.3 Görüştüğü kişiler: kim, ne zaman, ne kadar -----------------------
    'partners', coalesce((
      select jsonb_agg(jsonb_build_object(
               'user_id', pt.peer_id,
               'name', coalesce(nullif(btrim(concat_ws(' ', pp.first_name, pp.last_name)), ''), pp.username,
                                nullif(btrim(coalesce(sd.display_name, ad.display_name, '')), ''),
                                'Silinmiş hesap'),
               'username', coalesce(pp.username, sd.username, ad.username),
               'avatar', nullif(btrim(coalesce(pp.avatar_url, sd.avatar_url, ad.avatar_url, '')), ''),
               'calls', pt.call_count,
               'minutes', round(pt.call_seconds::numeric / 60, 1),
               'spent_coins', pt.spent_coins,
               'spent_usd', round(pt.spent_coins * v_usd, 2),
               'they_earned_usd', round(pt.earned_minor::numeric / 100, 2),
               'gifts_sent', pt.gifts_sent,
               'gifts_received', pt.gifts_received,
               'messages', pt.message_count,
               'friends', pt.friends,
               'last_call_at', pt.last_call_at,
               'last_message_at', pt.last_message_at,
               'deleted', (pp.id is null or sd.user_id is not null or ad.user_id is not null
                           or left(coalesce(pp.username, ''), 8) = 'deleted_')
             ) order by pt.weight desc nulls last, pt.last_call_at desc nulls last)
        from (
          select peer_id,
                 sum(call_count) call_count,
                 sum(call_seconds) call_seconds,
                 sum(spent_coins) spent_coins,
                 sum(earned_minor) earned_minor,
                 sum(gifts_sent) gifts_sent,
                 sum(gifts_received) gifts_received,
                 sum(message_count) message_count,
                 bool_or(friends) friends,
                 max(last_call_at) last_call_at,
                 max(last_message_at) last_message_at,
                 greatest(sum(spent_coins), 0) + greatest(sum(gifts_sent), 0)
                   + greatest(sum(message_count), 0) / 10 weight
            from (
              select case when c.caller_id = p_user_id then c.callee_id else c.caller_id end peer_id,
                     1::int call_count,
                     coalesce(c.duration_seconds, 0)::bigint call_seconds,
                     case when c.caller_id = p_user_id then coalesce(c.charged_coins, 0)::bigint else 0::bigint end spent_coins,
                     case when c.caller_id = p_user_id
                          then coalesce((select sum(greatest(el.net_minor, 0)) from public.earnings_ledger el
                                          where el.call_charge_id = c.id), 0)::bigint
                          else 0::bigint end earned_minor,
                     0 gifts_sent, 0 gifts_received, 0 message_count,
                     false friends, c.created_at last_call_at, null::timestamptz last_message_at
                from public.calls c
               where (c.caller_id = p_user_id or c.callee_id = p_user_id)
                 and c.answered_at is not null
                 and c.created_at >= now() - interval '90 days'
              union all
              select case when g.sender_id = p_user_id then g.recipient_id else g.sender_id end,
                     0, 0,
                     case when g.sender_id = p_user_id then coalesce(g.total_coins, 0)::bigint else 0::bigint end,
                     0::bigint,
                     case when g.sender_id = p_user_id then coalesce(g.total_coins, 0)::int else 0 end,
                     case when g.recipient_id = p_user_id then coalesce(g.total_coins, 0)::int else 0 end,
                     0, false, null, null
                from public.gift_transactions g
               where (g.sender_id = p_user_id or g.recipient_id = p_user_id)
                 and g.created_at >= now() - interval '90 days'
              union all
              select cp2.user_id, 0, 0, 0::bigint, 0::bigint, 0, 0,
                     count(m.id)::int, false, null, max(m.created_at)
                from public.conversation_participants cp1
                join public.conversations cv on cv.id = cp1.conversation_id and cv.kind = 'direct'
                join public.conversation_participants cp2
                  on cp2.conversation_id = cp1.conversation_id and cp2.user_id <> cp1.user_id
                 and cp2.deleted_at is null
                left join public.messages m
                  on m.conversation_id = cp1.conversation_id and m.deleted_at is null
                where cp1.user_id = p_user_id and cp1.deleted_at is null
                group by cp2.user_id
              union all
              select case when f.requester_id = p_user_id then f.addressee_id else f.requester_id end,
                     0, 0, 0::bigint, 0::bigint, 0, 0, 0, true, null, null
                from public.friendships f
               where f.status = 'accepted'
                 and (f.requester_id = p_user_id or f.addressee_id = p_user_id)
            ) u
            where peer_id is not null
            group by peer_id
            order by greatest(sum(spent_coins), 0) + greatest(sum(gifts_sent), 0)
                       + greatest(sum(message_count), 0) / 10 desc nulls last,
                     max(last_call_at) desc nulls last
            limit 40
          ) pt
          left join public.profiles pp on pp.id = pt.peer_id
          left join public.self_deleted_users sd on sd.user_id = pt.peer_id
          left join public.admin_deleted_users ad on ad.user_id = pt.peer_id
    ), '[]'::jsonb),

    -- 5.4 Görüşme dökümü ----------------------------------------------------
    'calls', coalesce((
      select jsonb_agg(jsonb_build_object(
               'ts', cl.created_at,
               'with', coalesce(nullif(btrim(concat_ws(' ', pp.first_name, pp.last_name)), ''), pp.username, 'Silinmiş hesap'),
               'with_id', case when cl.caller_id = p_user_id then cl.callee_id else cl.caller_id end,
               'direction', case when cl.caller_id = p_user_id then 'Aramış' else 'Aranmış' end,
               'seconds', coalesce(cl.duration_seconds, 0),
               'charged_coins', coalesce(cl.charged_coins, 0),
               'charged_usd', round(coalesce(cl.charged_coins, 0) * v_usd, 2),
               'status', cl.status
             ) order by cl.created_at desc)
        from (select * from public.calls c
               where (c.caller_id = p_user_id or c.callee_id = p_user_id)
               order by c.created_at desc limit 40) cl
        left join public.profiles pp on pp.id = (case when cl.caller_id = p_user_id then cl.callee_id else cl.caller_id end)
    ), '[]'::jsonb),

    -- 5.5 İçerik ve görseller ----------------------------------------------
    'content', jsonb_build_object(
      'counts', jsonb_build_object(
        'posts', (select count(*)::int from public.feed_posts fp where fp.user_id = p_user_id),
        'removed_posts', (select count(*)::int from public.feed_posts fp
                           where fp.user_id = p_user_id and fp.removed_at is not null),
        'stories', (select count(*)::int from public.stories st where st.user_id = p_user_id),
        'private_photos', (select count(*)::int from public.private_photos ph where ph.seller_id = p_user_id),
        'photos_sold', (select count(*)::int from public.private_photos ph
                         where ph.seller_id = p_user_id and ph.status = 'sold')
      ),
      'media', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'url', m.url, 'thumb', m.thumb, 'kind', m.kind, 'source', m.source, 'ts', m.created_at
               ) order by m.created_at desc)
          from (
            select fm.url,
                   coalesce(nullif(btrim(coalesce(fm.thumb_url, '')), ''), fm.url) thumb,
                   case when fm.kind::text = 'video' then 'video' else 'image' end kind,
                   case when fm.kind::text = 'video' then 'video' else 'image' end source,
                   fp.created_at
              from public.feed_media fm
              join public.feed_posts fp on fp.id = fm.post_id
             where fp.user_id = p_user_id and fp.removed_at is null
            union all
            select sm.url,
                   coalesce(nullif(btrim(coalesce(sm.thumb_url, '')), ''), sm.url),
                   case when sm.kind::text = 'video' then 'video' else 'image' end,
                   'hikâye', st.created_at
              from public.story_media sm
              join public.stories st on st.id = sm.story_id
             where st.user_id = p_user_id and st.removed_at is null
            union all
            select pcm.url,
                   coalesce(nullif(btrim(coalesce(pcm.thumb_url, '')), ''), pcm.url),
                   'image', 'profil kartı', pcm.created_at
              from public.profile_card_media pcm
             where pcm.user_id = p_user_id
          ) m
         limit 30
      ), '[]'::jsonb),
      'captions', coalesce((
        select jsonb_agg(jsonb_build_object('text', left(btrim(c.text), 200), 'ts', c.created_at)
                         order by c.created_at desc)
          from (
            select c2.text, c2.created_at
              from (
                select fp.caption text, fp.created_at from public.feed_posts fp
                 where fp.user_id = p_user_id and nullif(btrim(coalesce(fp.caption, '')), '') is not null
                union all
                select st.caption, st.created_at from public.stories st
                 where st.user_id = p_user_id and nullif(btrim(coalesce(st.caption, '')), '') is not null
              ) c2
             order by c2.created_at desc
             limit 12
          ) c
      ), '[]'::jsonb),
      'archived', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'data_url', 'data:' || coalesce(nullif(d.content_type, ''), 'image/jpeg') || ';base64,' || encode(d.image, 'base64'),
                 'bytes', d.bytes_len, 'origin', d.origin, 'ts', d.created_at
               ) order by d.created_at desc)
          from (
            select * from public.deleted_user_media dm
             where dm.user_id = p_user_id and dm.image is not null and coalesce(dm.bytes_len, 0) <= 200000
             order by dm.created_at desc
             limit 6
          ) d
      ), '[]'::jsonb)
    ),

    -- 5.6 Destek ve şikâyetler ---------------------------------------------
    'tickets', coalesce((
      select jsonb_agg(jsonb_build_object(
               'ticket_id', t.id,
               'subject', t.subject,
               'category', public.admin_ticket_category_label(t.category::text),
               'status', t.status,
               'status_label', public.admin_ticket_status_label(t.status::text),
               'created_at', t.created_at,
               'first_message', left(coalesce(nullif(btrim(m.body), ''), ''), 600),
               'attachments', coalesce(m.attachments, '[]'::jsonb),
               'last_message', left(coalesce(nullif(btrim(m2.body), ''), ''), 600),
               'last_role', m2.author_role
             ) order by t.created_at desc)
        from public.support_tickets t
        left join lateral (
          select sm.body, sm.attachments from public.support_ticket_messages sm
           where sm.ticket_id = t.id order by sm.created_at asc limit 1
        ) m on true
        left join lateral (
          select sm.body, sm.author_role from public.support_ticket_messages sm
           where sm.ticket_id = t.id order by sm.created_at desc limit 1
        ) m2 on true
       where t.user_id = p_user_id
       limit 15
    ), '[]'::jsonb),
    'reports_about', coalesce((
      select jsonb_agg(jsonb_build_object(
               'report_id', r.id,
               'reason', public.admin_report_reason_label(r.reason::text),
               'details', nullif(btrim(coalesce(r.details, '')), ''),
               'status', r.status,
               'created_at', r.created_at,
               'reporter', (select coalesce(nullif(btrim(concat_ws(' ', f.first_name, f.last_name)), ''), f.username)
                              from public.profiles f where f.id = r.reporter_id),
               'reporter_id', r.reporter_id
             ) order by r.created_at desc)
        from public.reports r where r.reported_user_id = p_user_id limit 25
    ), '[]'::jsonb),
    'reports_made', coalesce((
      select jsonb_agg(jsonb_build_object(
               'report_id', r.id,
               'reason', public.admin_report_reason_label(r.reason::text),
               'details', nullif(btrim(coalesce(r.details, '')), ''),
               'status', r.status,
               'created_at', r.created_at,
               'target', (select coalesce(nullif(btrim(concat_ws(' ', f.first_name, f.last_name)), ''), f.username)
                            from public.profiles f where f.id = r.reported_user_id),
               'target_id', r.reported_user_id
             ) order by r.created_at desc)
        from public.reports r where r.reporter_id = p_user_id limit 25
    ), '[]'::jsonb),

    -- 5.7 Cihaz ve güvenlik -------------------------------------------------
    'devices', coalesce((
      select jsonb_agg(jsonb_build_object(
               'device_hash', d.device_hash,
               'label', case when d.accounts > 1
                             then 'Bu cihaz imzasında ' || d.accounts || ' hesap var'
                             else 'Tek hesap bu imzayı kullanmış' end,
               'accounts', d.accounts,
               'other_usernames', d.others,
               'first_seen_at', d.first_seen_at,
               'last_seen_at', d.last_seen_at
             ) order by d.accounts desc, d.last_seen_at desc)
        from (
          select d1.device_hash,
                 count(distinct d1.user_id)::int accounts,
                 min(d1.first_seen_at) first_seen_at,
                 max(d1.last_seen_at) last_seen_at,
                 coalesce((select jsonb_agg(jsonb_build_object(
                             'user_id', o2.user_id,
                             'name', coalesce(nullif(btrim(concat_ws(' ', p2.first_name, p2.last_name)), ''), p2.username)
                           ))
                             from (select distinct d3.user_id from public.user_devices d3
                                    where d3.device_hash = d1.device_hash and d3.user_id <> p_user_id
                                    limit 8) o2
                             left join public.profiles p2 on p2.id = o2.user_id), '[]'::jsonb) others
            from public.user_devices d1
           where d1.user_id = p_user_id
           group by d1.device_hash
        ) d
    ), '[]'::jsonb),
    'stable_devices', coalesce((
      select jsonb_agg(jsonb_build_object(
               'label', trim(both ' ·' from concat_ws(' ·',
                          nullif(btrim(coalesce(s.device_model, '')), ''),
                          nullif(btrim(concat_ws(' ', coalesce(s.os_name, ''), coalesce(s.os_version, ''))), ''),
                          case when s.is_emulator then 'sahte cihaz' else null end)),
               'device_model', s.device_model,
               'is_emulator', s.is_emulator,
               'accounts', s.accounts,
               'account_names', s.names,
               'signup_city', s.signup_city,
               'signup_ip', s.signup_ip,
               'first_seen_at', s.first_seen_at,
               'last_seen_at', s.last_seen_at
             ) order by s.accounts desc, s.last_seen_at desc)
        from (
          select sd.device_model, sd.os_name, sd.os_version, sd.is_emulator, sd.signup_city,
                 sd.signup_ip::text signup_ip,
                 count(distinct sd.user_id)::int accounts,
                 min(sd.first_seen_at) first_seen_at,
                 max(sd.last_seen_at) last_seen_at,
                 coalesce((select jsonb_agg(jsonb_build_object(
                             'user_id', o.user_id,
                             'name', coalesce(nullif(btrim(concat_ws(' ', op.first_name, op.last_name)), ''), op.username),
                             'email_domain', public.email_domain_of(au.email)
                           ))
                             from (select distinct s2.user_id from public.user_device_stable s2
                                    where s2.stable_hash = sd.stable_hash limit 10) o
                             left join public.profiles op on op.id = o.user_id
                             left join auth.users au on au.id = o.user_id), '[]'::jsonb) names
            from public.user_device_stable sd
           where sd.user_id = p_user_id
           group by sd.device_model, sd.os_name, sd.os_version, sd.is_emulator, sd.signup_city,
                    sd.signup_ip::text, sd.stable_hash
        ) s
    ), '[]'::jsonb),
    'screenshots', coalesce((
      select jsonb_agg(jsonb_build_object(
               'ts', sc.created_at,
               'target', (select coalesce(nullif(btrim(concat_ws(' ', tp.first_name, tp.last_name)), ''), tp.username)
                            from public.profiles tp where tp.id = sc.target_user_id),
               'target_id', sc.target_user_id,
               'where', sc.surface,
               'live_call', sc.live_call
             ) order by sc.created_at desc)
        from (select * from public.screenshot_attempts sa where sa.user_id = p_user_id
               order by sa.created_at desc limit 15) sc
    ), '[]'::jsonb),
    'risk', jsonb_build_object(
      'score', coalesce((v_risk ->> 'score')::int, 0),
      'reasons', coalesce((
        select jsonb_agg(public.admin_risk_reason_label(y))
          from jsonb_array_elements_text(coalesce(v_risk -> 'reasons', '[]'::jsonb)) y
         where coalesce(nullif(btrim(y), ''), '') <> ''
      ), '[]'::jsonb),
      'email_domain', v_risk ->> 'email_domain',
      'is_emulator', coalesce((v_risk ->> 'is_emulator')::boolean, false),
      'stable_device_accounts', coalesce((v_risk ->> 'stable_device_accounts')::int, 0),
      'session_count', coalesce((v_risk ->> 'session_count')::int, 0),
      'cases', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'case_id', c.id,
                 'title', public.admin_risk_case_title(c),
                 'advice', public.admin_risk_case_action_text(c),
                 'accounts', c.account_count,
                 'score', c.score,
                 'status', c.status,
                 'last_seen_at', c.last_seen_at
               ) order by c.score desc)
          from public.signup_risk_accounts a
          join public.signup_risk_cases c on c.id = a.case_id
         where a.user_id = p_user_id and c.status <> 'dismissed'
      ), '[]'::jsonb)
    ),
    'agency', coalesce((
      select jsonb_agg(jsonb_build_object(
               'agency_id', am.agency_id,
               'name', ag.name,
               'role', am.agency_role,
               'status', am.status,
               'since', am.joined_at
             ) order by am.joined_at desc)
        from public.agency_members am
        join public.agencies ag on ag.id = am.agency_id
       where am.user_id = p_user_id
    ), '[]'::jsonb),

    -- 5.8 Bu hesaba ne yapılmış --------------------------------------------
    'actions', coalesce((
      select jsonb_agg(jsonb_build_object(
               'ts', lg.created_at,
               'what', case lg.action
                 when 'user_banned' then 'Hesap askıya alındı'
                 when 'support_ticket_replied' then 'Destek cevabı yazıldı'
                 when 'coin_wallet_adjusted' then 'Coin bakiyesi düzeltildi'
                 when 'user_unbanned' then 'Kısıtlama kaldırıldı'
                 when 'user_status_changed' then 'Hesap durumu değiştirildi'
                 else lg.action end,
               'admin', (select coalesce(nullif(btrim(concat_ws(' ', ap.first_name, ap.last_name)), ''), ap.username)
                           from public.profiles ap where ap.id = lg.actor_id),
               'reason', nullif(btrim(coalesce(lg.reason, '')), '')
             ) order by lg.created_at desc)
        from (select * from public.admin_audit_log al
               where al.entity_id = p_user_id::text
               order by al.created_at desc limit 15) lg
    ), '[]'::jsonb)
  );
end;
$$;

comment on function public.admin_person_view(uuid) is
  'Bir hesapla ilgili her şeyi tek yanıtta verir: kimlik, para, görüştüğü kişiler (kim / ne zaman / ne kadar), içerik ve görseller, şikâyetler, cihazlar, risk, geçmiş işlemler.';

-- ---------------------------------------------------------------------------
-- 6) DESTEK MESAJINA EK (RESİM/VİDEO) — create_support_ticket ile aynı doğrulama
-- ---------------------------------------------------------------------------

create or replace function public.admin_support_send_message(
  p_ticket_id uuid,
  p_body text,
  p_new_status public.support_ticket_status default 'in_progress',
  p_assign_to_me boolean default true,
  p_attachments jsonb default '[]'::jsonb,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_body text := btrim(coalesce(p_body, ''));
  v_items jsonb := coalesce(nullif(p_attachments, 'null'::jsonb), '[]'::jsonb);
  v_clean jsonb := '[]'::jsonb;
  v_item jsonb;
  v_kind text;
  v_url text;
  v_ticket public.support_tickets;
  v_before jsonb;
  v_message jsonb;
begin
  perform public.admin_require('support.manage');

  if p_new_status not in ('in_progress', 'waiting_user', 'resolved', 'closed') then
    raise exception 'invalid_ticket_status';
  end if;
  if jsonb_typeof(v_items) <> 'array' then
    raise exception 'invalid_ticket_attachment';
  end if;
  if jsonb_array_length(v_items) > 4 then
    raise exception 'too_many_ticket_attachments';
  end if;
  if char_length(v_body) > 4000 then
    raise exception 'invalid_ticket_body';
  end if;
  if char_length(v_body) < 1 and jsonb_array_length(v_items) = 0 then
    raise exception 'invalid_ticket_body';
  end if;

  for v_item in select value from jsonb_array_elements(v_items) loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'invalid_ticket_attachment';
    end if;
    v_kind := lower(btrim(coalesce(v_item ->> 'kind', '')));
    if v_kind not in ('image', 'video') then
      raise exception 'invalid_ticket_attachment';
    end if;
    v_url := btrim(coalesce(v_item ->> 'url', ''));
    if char_length(v_url) < 8 or char_length(v_url) > 600 or v_url !~* '^https://[^\s]+$' then
      raise exception 'invalid_ticket_attachment';
    end if;
    v_clean := v_clean || jsonb_build_array(jsonb_build_object(
      'kind', v_kind,
      'url', v_url,
      'file_name', nullif(left(btrim(coalesce(v_item ->> 'file_name', '')), 160), ''),
      'width', case when coalesce(v_item ->> 'width', '') ~ '^[0-9]{1,5}$'
                     and (v_item ->> 'width')::integer between 1 and 10000
                   then (v_item ->> 'width')::integer else null end,
      'height', case when coalesce(v_item ->> 'height', '') ~ '^[0-9]{1,5}$'
                      and (v_item ->> 'height')::integer between 1 and 10000
                     then (v_item ->> 'height')::integer else null end,
      'from', 'admin'
    ));
  end loop;

  select to_jsonb(s) into v_before from public.support_tickets s where s.id = p_ticket_id;
  if v_before is null then
    raise exception 'ticket_not_found';
  end if;
  if v_before ->> 'status' = 'closed' then
    raise exception 'ticket_closed';
  end if;

  insert into public.support_ticket_messages (ticket_id, author_id, author_role, body, attachments)
  values (p_ticket_id, v_uid, 'admin',
          case when char_length(v_body) = 0 then 'Ek gönderildi.' else v_body end,
          v_clean)
  returning to_jsonb(support_ticket_messages) into v_message;

  update public.support_tickets
     set status = p_new_status,
         assigned_to = case when coalesce(p_assign_to_me, true) then v_uid else assigned_to end,
         last_message_at = now(),
         closed_at = case when p_new_status = 'closed' then now() else null end
   where id = p_ticket_id
   returning * into v_ticket;

  perform public.admin_log(
    'support_ticket_replied', 'support_tickets', p_ticket_id::text,
    v_before, to_jsonb(v_ticket),
    nullif(btrim(coalesce(p_reason, '')), '') ||
      case when jsonb_array_length(v_clean) > 0
           then ' · ' || jsonb_array_length(v_clean) || ' ek gönderildi' else '' end
  );

  return jsonb_build_object('message', v_message, 'ticket', to_jsonb(v_ticket));
end;
$$;

comment on function public.admin_support_send_message(uuid, text, public.support_ticket_status, boolean, jsonb, text) is
  'Destek konuşmasına yönetici cevabı yazar; kullanıcı tarafındaki gibi resim/video ek kabul eder.';

-- ---------------------------------------------------------------------------
-- 7) İNDEKSLER + YETKİLER
-- ---------------------------------------------------------------------------

create index if not exists profiles_country_code_idx on public.profiles (country_code);
create index if not exists reports_status_created_idx on public.reports (status, created_at desc);
create index if not exists support_tickets_status_last_idx on public.support_tickets (status, last_message_at desc);
create index if not exists earnings_ledger_created_desc_idx on public.earnings_ledger (created_at desc);

alter function public.admin_int_text(numeric)                          owner to postgres;
alter function public.admin_money_text(numeric)                         owner to postgres;
alter function public.admin_page_label(text)                            owner to postgres;
alter function public.admin_risk_reason_label(text)                     owner to postgres;
alter function public.admin_report_reason_label(text)                   owner to postgres;
alter function public.admin_ticket_category_label(text)                 owner to postgres;
alter function public.admin_ticket_status_label(text)                   owner to postgres;
alter function public.admin_account_status_label(text)                  owner to postgres;
alter function public.admin_platform_label(text)                        owner to postgres;
alter function public.admin_risk_case_title(public.signup_risk_cases)   owner to postgres;
alter function public.admin_risk_case_action_text(public.signup_risk_cases) owner to postgres;
alter function public.admin_command_rails(integer)                      owner to postgres;
alter function public.admin_user_suggest(text, integer)                 owner to postgres;
alter function public.admin_country_users(text, integer, integer)       owner to postgres;
alter function public.admin_person_view(uuid)                           owner to postgres;
alter function public.admin_support_send_message(uuid, text, public.support_ticket_status, boolean, jsonb, text)
  owner to postgres;

-- Etiket yardımcıları dışarıdan çağrılamaz; definer fonksiyonlar sahip olarak kullanır.
revoke all on function public.admin_int_text(numeric) from public, anon, authenticated;
revoke all on function public.admin_money_text(numeric) from public, anon, authenticated;
revoke all on function public.admin_page_label(text) from public, anon, authenticated;
revoke all on function public.admin_risk_reason_label(text) from public, anon, authenticated;
revoke all on function public.admin_report_reason_label(text) from public, anon, authenticated;
revoke all on function public.admin_ticket_category_label(text) from public, anon, authenticated;
revoke all on function public.admin_ticket_status_label(text) from public, anon, authenticated;
revoke all on function public.admin_account_status_label(text) from public, anon, authenticated;
revoke all on function public.admin_platform_label(text) from public, anon, authenticated;
revoke all on function public.admin_risk_case_title(public.signup_risk_cases) from public, anon, authenticated;
revoke all on function public.admin_risk_case_action_text(public.signup_risk_cases) from public, anon, authenticated;

revoke all on function public.admin_command_rails(integer) from public, anon;
revoke all on function public.admin_user_suggest(text, integer) from public, anon;
revoke all on function public.admin_country_users(text, integer, integer) from public, anon;
revoke all on function public.admin_person_view(uuid) from public, anon;
revoke all on function public.admin_support_send_message(uuid, text, public.support_ticket_status, boolean, jsonb, text)
  from public, anon;

grant execute on function public.admin_command_rails(integer) to authenticated, service_role;
grant execute on function public.admin_user_suggest(text, integer) to authenticated, service_role;
grant execute on function public.admin_country_users(text, integer, integer) to authenticated, service_role;
grant execute on function public.admin_person_view(uuid) to authenticated, service_role;
grant execute on function public.admin_support_send_message(uuid, text, public.support_ticket_status, boolean, jsonb, text)
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 8) SORUNLU HESAP LİSTELERİNİN DÜZELTİLMİŞ SÜRÜMLERİ
--
-- `admin_list_problem_accounts` ve `admin_list_signup_risk_cases` kayıt çiftliği
-- göçünde (20270230970000) yazıldı; ilki `grp` toplamalı sorgusundan `reasons`
-- çekmeye çalıştığı için çalıştığında 42703 veriyordu. İkinci olarak ham
-- sebep/ Tür kodları ekrana sızıyordu; admin panelinde kodsal metin
-- istenmediği için çeviriler burada eklendi.
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_problem_accounts(
  p_scope text default 'open',
  p_search text default null,
  p_min_score integer default 0,
  p_limit integer default 60,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_rows jsonb;
  v_total integer;
  v_q text := lower(btrim(coalesce(p_search, '')));
begin
  perform public.admin_require('users.view');

  with acc as (
    select a.user_id, a.score, a.reasons, a.case_id, a.updated_at, a.created_at,
           a.email, a.email_domain, a.device_model, a.stable_hash,
           a.signup_ip::text as signup_ip, a.country, a.city, a.status
      from public.signup_risk_accounts a
      join public.signup_risk_cases c on c.id = a.case_id
     where (
             p_scope is null
             or p_scope = 'all'
             or (p_scope = 'open' and c.status in ('open', 'reviewing'))
             or c.status = p_scope
           )
       and a.status <> 'cleared'
       and a.score >= coalesce(p_min_score, 0)
       and (
         v_q = ''
         or position(v_q in coalesce(a.username, '')) > 0
         or position(v_q in coalesce(a.email, '')) > 0
         or position(v_q in coalesce(a.city, '')) > 0
         or position(v_q in coalesce(a.device_model, '')) > 0
       )
  ),
  grp as (
    select user_id,
           max(score) as score,
           max(updated_at) as updated_at,
           min(created_at) as created_at,
           array_agg(distinct case_id) as case_ids,
           array_agg(distinct r) as reasons
      from acc
      left join lateral unnest(coalesce(acc.reasons, '{}')) as r on true
     group by user_id
  )
  select count(*)::int, jsonb_agg(j order by score desc, updated_at desc)
    into v_total, v_rows
    from (
      select jsonb_build_object(
               'user_id', g.user_id,
               'username', p.username,
               'display_name', coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.username, left(g.user_id::text, 8)),
               'avatar_url', nullif(btrim(coalesce(p.avatar_url, '')), ''),
               'email', a.email,
               'email_domain', a.email_domain,
               'country', coalesce(a.country, upper(left(nullif(p.country_code, ''), 2))),
               'country_name', (
                 select c.name_tr from public.countries c
                  where c.code = upper(left(coalesce(a.country, nullif(p.country_code, '')), 2))
               ),
               'city', a.city,
               'device_model', a.device_model,
               'signup_ip', a.signup_ip,
               'score', g.score,
               'reasons', coalesce(g.reasons, '{}'),
               'reasons_tr', coalesce((
                 select jsonb_agg(public.admin_risk_reason_label(rr) order by rr)
                   from unnest(coalesce(g.reasons, '{}')) as rr
                  where coalesce(rr, '') <> ''
               ), '[]'::jsonb),
               'status', a.status,
               'account_status', pp.status,
               'account_status_label', public.admin_account_status_label(pp.status::text),
               'banned_until', u.banned_until,
               'registered_at', coalesce(u.created_at, g.created_at),
               'last_seen_at', g.updated_at,
               'coins', coalesce(cw.total_coins, 0),
               'cases', coalesce((
                 select jsonb_agg(jsonb_build_object(
                          'case_id', cc.id,
                          'kind', cc.kind,
                          'status', cc.status,
                          'score', cc.score,
                          'title', public.admin_risk_case_title(cc),
                          'advice', public.admin_risk_case_action_text(cc)
                        ) order by cc.created_at desc)
                   from public.signup_risk_cases cc
                  where cc.id = any (g.case_ids)
               ), '[]'::jsonb)
             ) as j,
             g.score,
             g.updated_at
        from grp g
        left join lateral (
          select a.email, a.email_domain, a.device_model, a.signup_ip, a.country, a.city, a.status
            from acc a
           where a.user_id = g.user_id
           order by a.score desc
           limit 1
        ) a on true
        left join public.profiles p on p.id = g.user_id
        left join public.profiles_private pp on pp.user_id = g.user_id
        left join auth.users u on u.id = g.user_id
        left join public.coin_wallets cw on cw.user_id = g.user_id
       order by g.score desc, g.updated_at desc
       limit greatest(1, least(coalesce(p_limit, 60), 200))
      offset greatest(0, coalesce(p_offset, 0))
    ) z;

  return jsonb_build_object(
    'total', coalesce(v_total, 0),
    'rows', coalesce(v_rows, '[]'::jsonb),
    'summary', jsonb_build_object(
      'open_cases', (select count(*)::int from public.signup_risk_cases where status in ('open', 'reviewing')),
      'flagged_accounts', (select count(distinct a.user_id)::int
                             from public.signup_risk_accounts a
                             join public.signup_risk_cases c on c.id = a.case_id
                            where c.status in ('open', 'reviewing') and a.status <> 'cleared'),
      'high_risk', (select count(distinct a.user_id)::int
                      from public.signup_risk_accounts a
                      join public.signup_risk_cases c on c.id = a.case_id
                     where c.status in ('open', 'reviewing') and a.status <> 'cleared' and a.score >= 60)
    )
  );
end;
$$;

comment on function public.admin_list_problem_accounts(text, text, integer, integer, integer) is
  'Sorunlu hesap kuyruğu: nedenleri ve bağlı vakaları Türkçe etiketleriyle döndürür.';

create or replace function public.admin_list_signup_risk_cases(
  p_status text default 'open',
  p_search text default null,
  p_limit integer default 30,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_rows jsonb;
  v_total integer;
  v_q text := lower(btrim(coalesce(p_search, '')));
begin
  perform public.admin_require('users.view');

  select count(*)::int, jsonb_agg(j order by created_at desc)
    into v_total, v_rows
    from (
      select jsonb_build_object(
               'id', c.id,
               'kind', c.kind,
               'title', public.admin_risk_case_title(c),
               'advice', public.admin_risk_case_action_text(c),
               'account_count', (select count(distinct a.user_id)::int
                                   from public.signup_risk_accounts a
                                  where a.case_id = c.id and a.status <> 'cleared'),
               'flagged_count', (select count(distinct a.user_id)::int
                                   from public.signup_risk_accounts a
                                  where a.case_id = c.id and a.status in ('flagged', 'watching')),
               'score', c.score,
               'reasons', c.reasons,
               'reasons_tr', coalesce((
                 select jsonb_agg(public.admin_risk_reason_label(rr) order by rr)
                   from unnest(coalesce(c.reasons, '{}')) as rr
                  where coalesce(rr, '') <> ''
               ), '[]'::jsonb),
               'email_domains', c.email_domains,
               'device_model', c.device_model,
               'os_version', c.os_version,
               'country', c.country,
               'country_name', (
                 select cn.name_tr from public.countries cn
                  where cn.code = upper(left(coalesce(c.country, ''), 2))
               ),
               'city', c.city,
               'window_start', c.window_start,
               'window_end', c.window_end,
               'status', c.status,
               'notified_at', c.notified_at,
               'created_at', c.created_at,
               'accounts', (
                 select coalesce(jsonb_agg(r), '[]'::jsonb)
                   from (
                     select jsonb_build_object(
                              'user_id', a.user_id,
                              'username', p.username,
                              'display_name', coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), p.username, left(a.user_id::text, 8)),
                              'avatar_url', nullif(btrim(coalesce(p.avatar_url, '')), ''),
                              'email', a.email,
                              'score', a.score,
                              'reasons', a.reasons,
                              'reasons_tr', coalesce((
                                select jsonb_agg(public.admin_risk_reason_label(ar) order by ar)
                                  from unnest(coalesce(a.reasons, '{}')) as ar
                                 where coalesce(ar, '') <> ''
                              ), '[]'::jsonb),
                              'status', a.status,
                              'account_status', pp.status,
                              'account_status_label', public.admin_account_status_label(pp.status::text),
                              'created_at', a.created_at
                            ) as r
                       from public.signup_risk_accounts a
                       left join public.profiles p on p.id = a.user_id
                       left join public.profiles_private pp on pp.user_id = a.user_id
                      where a.case_id = c.id
                      order by a.score desc, a.created_at desc
                      limit 40
                   ) x
               )
             ) as j,
             c.created_at
        from public.signup_risk_cases c
       where (p_status is null or p_status = 'all' or c.status = p_status)
         and (
           v_q = ''
           or position(v_q in coalesce(lower(c.city), '')) > 0
           or position(v_q in coalesce(lower(c.device_model), '')) > 0
           or position(v_q in coalesce(lower(array_to_string(c.email_domains, ',')), '')) > 0
           or position(v_q in coalesce(public.admin_risk_case_title(c), '')) > 0
           or c.id::text = v_q
         )
       order by c.created_at desc
       limit greatest(1, least(coalesce(p_limit, 30), 100))
      offset greatest(0, coalesce(p_offset, 0))
    ) z;

  return jsonb_build_object('total', coalesce(v_total, 0), 'rows', coalesce(v_rows, '[]'::jsonb));
end;
$$;

comment on function public.admin_list_signup_risk_cases(text, text, integer, integer) is
  'Kayıt riski vakaları; başlık, öneri ve nedenler Türkçe metinle döner.';

alter function public.admin_list_problem_accounts(text, text, integer, integer, integer) owner to postgres;
alter function public.admin_list_signup_risk_cases(text, text, integer, integer) owner to postgres;
revoke all on function public.admin_list_problem_accounts(text, text, integer, integer, integer) from public, anon;
revoke all on function public.admin_list_signup_risk_cases(text, text, integer, integer) from public, anon;
grant execute on function public.admin_list_problem_accounts(text, text, integer, integer, integer)
  to authenticated, service_role;
grant execute on function public.admin_list_signup_risk_cases(text, text, integer, integer)
  to authenticated, service_role;
