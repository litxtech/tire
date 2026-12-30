-- Otomatik güvenlik banlarının gerekçeleri kullanıcının uygulama diline göre
-- yazılır. Önceden gerekçe metni yalnızca Türkçeydi: push bildiriminin başlığı
-- ve gövdesi 17 dildeydi ama "Gerekçe:" satırı Türkçe kalıyordu; uygulama içi
-- ban ekranı da yöneticinin girdiği gerekçeyi olduğu gibi gösteriyordu.
--
-- Çözüm:
--   * account_reason_code(text): otomatik ban gerekçesi metnini koda çevirir
--     (call_pattern_auto_ban, device_auto_ban, signup_ip_block). Yöneticinin
--     yazdığı serbest gerekçelerde null döner.
--   * account_notice_reason(code, language): gerekçe kodunu 17 dilde yazar.
--   * account_notify: gerekçe otomatikse Türkçe metin yerine kullanıcının
--     profildeki dilindeki gerekçeyi ekler (başlık/gövde zaten diline göreydi).
--   * my_account_state: uygulama içi ban ekranının kendi dilinde yazabilmesi
--     için suspension_code sütunu eklenir.
-- Ban uygulayan fonksiyonların (call_pattern_auto_ban_apply,
-- device_auto_ban_on_link, signup_ip_block_check) imzası ve davranışı
-- değişmez; profildeki suspension_reason yönetici kayıtları için Türkçe kalır.

begin;

-- 1) Otomatik ban gerekçe metni → gerekçe kodu ------------------------------
create or replace function public.account_reason_code(p_reason text)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select case
    when p_reason is null then null
    when btrim(p_reason) like 'Yeni hesap hiçbir etkinlik yapmadan aynı yayıncıyı 3 kez aradı%'
      then 'call_pattern_auto_ban'
    when btrim(p_reason) like 'Aynı cihazdan 3 veya daha fazla hesap açıldı%'
      then 'device_auto_ban'
    when btrim(p_reason) like 'Kayıt engeli (IP)%'
      then 'signup_ip_block'
    else null
  end
$$;

comment on function public.account_reason_code(text) is
  'Otomatik güvenlik banı gerekçesi metnini gerekçe koduna çevirir; elle yazılan gerekçelerde null. Yeni otomatik ban türü eklenirse buraya ve account_notice_reason''a da eklenmeli.';

-- 2) Gerekçe kodu → 17 dilde gerekçe metni -----------------------------------
create or replace function public.account_notice_reason(
  p_code text,
  p_language text default null
)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select case p_code
    when 'call_pattern_auto_ban' then case coalesce(nullif(btrim(coalesce(p_language, '')), ''), 'en')
      when 'tr' then 'Yeni hesap hiçbir etkinlik yapmadan aynı yayıncıyı 3 kez aradı (otomatik güvenlik banı).'
      when 'ar' then 'حساب جديد اتصل بنفس البثّاف 3 مرات دون أي نشاط (حظر أمني تلقائي).'
      when 'de' then 'Ein neues Konto hat denselben Broadcaster 3-mal ohne jegliche Aktivität angerufen (automatischer Sicherheitsbann).'
      when 'es' then 'Una cuenta nueva llamó 3 veces al mismo creador sin ninguna actividad (baneo automático de seguridad).'
      when 'fa' then 'یک حساب جدید بدون هیچ فعالیتی ۳ بار با همان پخش‌کننده تماس گرفت (مسدودی خودکار امنیتی).'
      when 'fil' then 'Tumawag ang isang bagong account sa parehong broadcaster nang 3 beses nang walang anumang aktibidad (awtomatikong security ban).'
      when 'fr' then 'Un nouveau compte a appelé 3 fois le même diffuseur sans aucune activité (bannissement de sécurité automatique).'
      when 'hi' then 'एक नए अकाउंट ने बिना किसी गतिविधि के उसी ब्रॉडकास्टर को 3 बार कॉल किया (स्वचालित सुरक्षा प्रतिबंध)।'
      when 'id' then 'Akun baru menelepon penyiar yang sama 3 kali tanpa aktivitas apa pun (blokir keamanan otomatis).'
      when 'ja' then '新規アカウントが何の活動もなく同じ配信者に3回電話しました（自動セキュリティ制限）。'
      when 'ko' then '새 계정이 아무 활동 없이 같은 방송자에게 3번 전화했습니다(자동 보안 차단).'
      when 'ms' then 'Akaun baharu memanggil penyiar yang sama 3 kali tanpa sebarang aktiviti (sekatan keselamatan automatik).'
      when 'pt' then 'Uma conta nova ligou 3 vezes para o mesmo transmissor sem qualquer atividade (bloqueio de segurança automático).'
      when 'ru' then 'Новый аккаунт 3 раза позвонил тому же стримеру без какой-либо активности (автоматическая блокировка безопасности).'
      when 'th' then 'บัญชีใหม่โทรหาผู้ถ่ายทอดรายเดิม 3 ครั้งโดยไม่มีกิจกรรมใด ๆ (แบนความปลอดภัยอัตโนมัติ)'
      when 'zh' then '新账户在没有任何活动的情况下3次拨打同一主播（自动安全封禁）。'
      else 'A new account called the same broadcaster 3 times without any activity (automatic security ban).'
    end
    when 'device_auto_ban' then case coalesce(nullif(btrim(coalesce(p_language, '')), ''), 'en')
      when 'tr' then 'Aynı cihazdan 3 veya daha fazla hesap açıldı (otomatik güvenlik banı).'
      when 'ar' then 'تم إنشاء 3 حسابات أو أكثر على نفس الجهاز (حظر أمني تلقائي).'
      when 'de' then 'Auf demselben Gerät wurden 3 oder mehr Konten erstellt (automatischer Sicherheitsbann).'
      when 'es' then 'Se crearon 3 o más cuentas en el mismo dispositivo (baneo automático de seguridad).'
      when 'fa' then '۳ یا بیشتر حساب روی یک دستگاه ساخته شد (مسدودی خودکار امنیتی).'
      when 'fil' then '3 o higit pang account ang ginawa sa parehong device (awtomatikong security ban).'
      when 'fr' then '3 comptes ou plus ont été créés sur le même appareil (bannissement de sécurité automatique).'
      when 'hi' then 'एक ही डिवाइस पर 3 या अधिक अकाउंट बनाए गए (स्वचालित सुरक्षा प्रतिबंध)।'
      when 'id' then '3 atau lebih akun dibuat di perangkat yang sama (blokir keamanan otomatis).'
      when 'ja' then '同じ端末で3つ以上のアカウントが作成されました（自動セキュリティ制限）。'
      when 'ko' then '같은 기기에서 3개 이상의 계정이 생성되었습니다(자동 보안 차단).'
      when 'ms' then '3 atau lebih akaun dicipta pada peranti yang sama (sekatan keselamatan automatik).'
      when 'pt' then '3 ou mais contas foram criadas no mesmo dispositivo (bloqueio de segurança automático).'
      when 'ru' then 'На одном устройстве создано 3 или более аккаунтов (автоматическая блокировка безопасности).'
      when 'th' then 'มีการสร้าง 3 บัญชีขึ้นไปบนอุปกรณ์เดียวกัน (แบนความปลอดภัยอัตโนมัติ)'
      when 'zh' then '同一设备上创建了3个或更多账户（自动安全封禁）。'
      else '3 or more accounts were created on the same device (automatic security ban).'
    end
    when 'signup_ip_block' then case coalesce(nullif(btrim(coalesce(p_language, '')), ''), 'en')
      when 'tr' then 'Hesap, kayıt güvenlik kuralı (IP engeli) nedeniyle askıya alındı (otomatik güvenlik banı).'
      when 'ar' then 'تم حظر هذا الحساب بواسطة قاعدة أمان للتسجيل (حظر IP) (حظر أمني تلقائي).'
      when 'de' then 'Dieses Konto wurde durch eine Registrierungssicherheitsregel (IP-Sperre) blockiert (automatischer Sicherheitsbann).'
      when 'es' then 'Esta cuenta fue bloqueada por una regla de seguridad de registro (bloqueo de IP) (baneo automático de seguridad).'
      when 'fa' then 'این حساب توسط یک قاعده امنیتی ثبت‌نام (مسدودی IP) مسدود شد (مسدودی خودکار امنیتی).'
      when 'fil' then 'Na-block ang account na ito ng isang panuntunan sa seguridad ng pag-sign up (IP block) (awtomatikong security ban).'
      when 'fr' then 'Ce compte a été bloqué par une règle de sécurité d''inscription (blocage IP) (bannissement de sécurité automatique).'
      when 'hi' then 'यह अकाउंट साइन-अप सुरक्षा नियम (IP ब्लॉक) द्वारा ब्लॉक किया गया (स्वचालित सुरक्षा प्रतिबंध)।'
      when 'id' then 'Akun ini diblokir oleh aturan keamanan pendaftaran (blokir IP) (blokir keamanan otomatis).'
      when 'ja' then 'このアカウントは登録セキュリティルール（IPブロック）によりブロックされました（自動セキュリティ制限）。'
      when 'ko' then '이 계정은 가입 보안 규칙(IP 차단)에 의해 차단되었습니다(자동 보안 차단).'
      when 'ms' then 'Akaun ini disekat oleh peraturan keselamatan pendaftaran (sekatan IP) (sekatan keselamatan automatik).'
      when 'pt' then 'Esta conta foi bloqueada por uma regra de segurança de cadastro (bloqueio de IP) (bloqueio de segurança automático).'
      when 'ru' then 'Этот аккаунт заблокирован правилом безопасности регистрации (блокировка по IP) (автоматическая блокировка безопасности).'
      when 'th' then 'บัญชีนี้ถูกบล็อกโดยกฎความปลอดภัยการสมัคร (บล็อก IP) (แบนความปลอดภัยอัตโนมัติ)'
      when 'zh' then '此账户被注册安全规则（IP封禁）拦截（自动安全封禁）。'
      else 'This account was blocked by a sign-up security rule (IP block) (automatic security ban).'
    end
    else null
  end
$$;

comment on function public.account_notice_reason(text, text) is
  'Otomatik ban gerekçe kodunu kullanıcının dilinde (17 dil, varsayılan en) gerekçe metnine çevirir.';

revoke all on function public.account_reason_code(text) from public, anon;
revoke all on function public.account_notice_reason(text, text) from public, anon;
grant execute on function public.account_reason_code(text) to service_role;
grant execute on function public.account_notice_reason(text, text) to service_role;

-- 3) account_notify: otomatik gerekçeyi kullanıcının diline çevir ------------
-- (Pencere: bu migration'dan önceki canlı tanımın aynısı; tek fark gerekçenin
--  kod biliniyorsa diline çevrilmesi.)
create or replace function public.account_notify(
  p_user_id uuid,
  p_kind text,
  p_until timestamptz default null,
  p_reason text default null,
  p_language text default null,
  p_direct_devices jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_language text := p_language;
  v_text jsonb;
  v_body text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_reason_code text;
  v_devices jsonb := p_direct_devices;
  v_pushed boolean := false;
begin
  if p_user_id is null then
    return jsonb_build_object('pushed', false);
  end if;

  if v_language is null then
    select pp.language into v_language
    from public.profiles_private pp
    where pp.user_id = p_user_id;
  end if;

  v_text := public.account_notice_text(p_kind, v_language, p_until);
  v_body := v_text ->> 'body';

  -- Otomatik güvenlik banı gerekçesi kullanıcının diline çevrilir; yöneticinin
  -- yazdığı serbest gerekçe (kod yok) olduğu gibi eklenir.
  v_reason_code := public.account_reason_code(v_reason);
  if v_reason_code is not null then
    v_reason := coalesce(public.account_notice_reason(v_reason_code, v_language), v_reason);
  end if;

  if v_reason is not null then
    v_body := v_body || E'\n' || replace(case coalesce(v_language, 'en')
      when 'tr' then 'Gerekçe: {reason}'
      when 'ar' then 'السبب: {reason}'
      when 'de' then 'Grund: {reason}'
      when 'es' then 'Motivo: {reason}'
      when 'fa' then 'دلیل: {reason}'
      when 'fil' then 'Dahilan: {reason}'
      when 'fr' then 'Motif : {reason}'
      when 'hi' then 'कारण: {reason}'
      when 'id' then 'Alasan: {reason}'
      when 'ja' then '理由: {reason}'
      when 'ko' then '사유: {reason}'
      when 'ms' then 'Sebab: {reason}'
      when 'pt' then 'Motivo: {reason}'
      when 'ru' then 'Причина: {reason}'
      when 'th' then 'เหตุผล: {reason}'
      when 'zh' then '原因：{reason}'
      else 'Reason: {reason}'
    end, '{reason}', v_reason);
  end if;

  if v_devices is null then
    select coalesce(jsonb_agg(jsonb_build_object(
      'token', d.token,
      'platform', d.platform,
      'environment', d.environment
    )), '[]'::jsonb)
    into v_devices
    from public.push_devices d
    where d.user_id = p_user_id
      and not d.disabled;
  end if;

  if public.notifications_enabled(p_user_id, 'account_notice')
     and v_devices is not null and jsonb_array_length(v_devices) > 0 then
    insert into public.push_queue (user_id, kind, dedupe_key, payload, direct_devices)
    values (
      p_user_id,
      'account_notice',
      'account_notice:' || p_kind || ':' || gen_random_uuid()::text,
      jsonb_build_object(
        'title', v_text ->> 'title',
        'body', v_body,
        'data', jsonb_build_object(
          'type', 'account_notice',
          'kind', p_kind,
          'until', p_until
        )
      ),
      case when p_direct_devices is null then null else v_devices end
    );
    v_pushed := true;
  end if;

  return jsonb_build_object(
    'pushed', v_pushed,
    'title', v_text ->> 'title',
    'body', v_body
  );
end;
$function$;

-- 4) my_account_state: uygulama içi ban ekranı için gerekçe kodu ------------
-- Dönüş sütunu değiştiği için fonksiyon yeniden oluşturulur; eski uygulama
-- yapıları fazladan sütunu yok sayar.
drop function if exists public.my_account_state();

create function public.my_account_state()
returns table(
  status text,
  role text,
  banned boolean,
  has_profile boolean,
  suspended_until timestamptz,
  suspension_reason text,
  suspension_code text
)
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $function$
  select
    coalesce(pp.status::text, 'unknown') as status,
    coalesce(pp.role::text, 'user') as role,
    (u.banned_until is not null and u.banned_until > now()) as banned,
    pp.user_id is not null as has_profile,
    pp.suspended_until,
    pp.suspension_reason,
    public.account_reason_code(pp.suspension_reason) as suspension_code
  from auth.users u
  left join public.profiles_private pp on pp.user_id = u.id
  where u.id = auth.uid();
$function$;

revoke all on function public.my_account_state() from public;
grant execute on function public.my_account_state() to authenticated, service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270607000000', 'localized_auto_ban_reasons')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
