begin;

-- ---------------------------------------------------------------------------
-- Ban / silme bildirimi ve görünürlük sertleştirmesi.
--
-- 1) Yönetici banladığında veya hesabı kalıcı sildiğinde kullanıcıya, yöneticinin
--    girdiği süre ve gerekçe ile bildirim gönderilir (push). Silinen hesapta
--    push_devices satırları da silindiği için cihaz listesi silmeden önce
--    yakalanır ve push_queue.direct_devices ile tek seferlik gönderilir.
-- 2) my_account_state süre ve gerekçeyi döndürür; uygulama lobiye dönerken
--    aynı metni cihazda saklar.
-- 3) Yasaklı / kapatılmış / silinmiş hesaplar ve içerikleri hiçbir okuma
--    yolunda görünmez (sohbet, akış, çağrı geçmişi, hediye yayını, sıralamalar,
--    profil kartı, varlık bilgisi ve doğrudan tablo okumaları).
-- ---------------------------------------------------------------------------

alter table public.profiles_private
  add column if not exists suspension_reason text;

comment on column public.profiles_private.suspension_reason is
  'Yöneticinin girdiği ban / kapatma gerekçesi; ban kalkınca NULL olur.';

alter table public.push_queue
  add column if not exists direct_devices jsonb;

comment on column public.push_queue.direct_devices is
  'Silinen hesabın tek seferlik push cihaz listesi (token/platform/environment). Satır terminal duruma geçince temizlenir.';

-- ---------------------------------------------------------------------------
-- 1) Merkezi görünürlük kuralı
-- ---------------------------------------------------------------------------

create or replace function public.account_is_hidden(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $$
  select p_user_id is not null and exists (
    select 1
    from auth.users u
    left join public.profiles_private pp on pp.user_id = u.id
    where u.id = p_user_id
      and (
        -- Kalıcı silinen hesap kabuğu
        u.deleted_at is not null
        -- Aktif auth banı (süreli banın süresi dolunca kendiliğinden görünür olur)
        or (u.banned_until is not null and u.banned_until > now())
        or pp.status = 'closed'
        or (
          pp.status = 'suspended'
          and (pp.suspended_until is null or pp.suspended_until > now())
        )
      )
  );
$$;

revoke all on function public.account_is_hidden(uuid) from public, anon;
grant execute on function public.account_is_hidden(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2) Bildirim metni (17 dil)
-- ---------------------------------------------------------------------------

create or replace function public.account_notice_text(
  p_kind text,
  p_language text default null,
  p_until timestamptz default null
)
returns jsonb
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  v_lang text := coalesce(nullif(btrim(coalesce(p_language, '')), ''), 'en');
  v_until text := case
    when p_until is null then null
    else to_char(p_until at time zone 'UTC', 'YYYY-MM-DD HH24:MI') || ' UTC'
  end;
  v_title text;
  v_body text;
begin
  if p_kind = 'deleted' then
    v_title := case v_lang
      when 'tr' then 'Hesap silindi'
      when 'ar' then 'تم حذف الحساب'
      when 'de' then 'Konto gelöscht'
      when 'es' then 'Cuenta eliminada'
      when 'fa' then 'حساب حذف شد'
      when 'fil' then 'Binura ang account'
      when 'fr' then 'Compte supprimé'
      when 'hi' then 'अकाउंट हटाया गया'
      when 'id' then 'Akun dihapus'
      when 'ja' then 'アカウント削除済み'
      when 'ko' then '계정이 삭제되었습니다'
      when 'ms' then 'Akaun dipadam'
      when 'pt' then 'Conta excluída'
      when 'ru' then 'Аккаунт удалён'
      when 'th' then 'บัญชีถูกลบ'
      when 'zh' then '账户已删除'
      else 'Account deleted'
    end;
    v_body := case v_lang
      when 'tr' then 'Bu hesap kalıcı olarak silindiği için oturumun kapatıldı.'
      when 'ar' then 'تم حذف هذا الحساب نهائيًا؛ وتم إغلاق جلستك.'
      when 'de' then 'Dieses Konto wurde dauerhaft gelöscht; deine Sitzung wurde beendet.'
      when 'es' then 'Esta cuenta se eliminó de forma permanente; tu sesión se cerró.'
      when 'fa' then 'این حساب برای همیشه حذف شد؛ نشست شما بسته شد.'
      when 'fil' then 'Permanenteng binura ang account na ito; naisara ang session mo.'
      when 'fr' then 'Ce compte a été supprimé définitivement ; votre session a été fermée.'
      when 'hi' then 'यह अकाउंट स्थायी रूप से हटाया गया है; आपका सेशन बंद कर दिया गया।'
      when 'id' then 'Akun ini dihapus permanen; sesimu telah ditutup.'
      when 'ja' then 'このアカウントは永久に削除されたため、セッションが終了しました。'
      when 'ko' then '이 계정은 영구적으로 삭제되어 세션이 종료되었습니다.'
      when 'ms' then 'Akaun ini telah dipadam secara kekal; sesi anda telah ditutup.'
      when 'pt' then 'Esta conta foi excluída permanentemente; sua sessão foi encerrada.'
      when 'ru' then 'Этот аккаунт удалён навсегда; ваш сеанс закрыт.'
      when 'th' then 'บัญชีนี้ถูกลบอย่างถาวร เซสชันของคุณถูกปิดแล้ว'
      when 'zh' then '此账户已被永久删除，你的会话已关闭。'
      else 'This account was permanently deleted; your session was closed.'
    end;
  elsif p_kind = 'closed' then
    v_title := case v_lang
      when 'tr' then 'Hesap kapatıldı'
      when 'ar' then 'الحساب مغلق'
      when 'de' then 'Konto geschlossen'
      when 'es' then 'Cuenta cerrada'
      when 'fa' then 'حساب بسته شد'
      when 'fil' then 'Sarado ang account'
      when 'fr' then 'Compte fermé'
      when 'hi' then 'अकाउंट बंद है'
      when 'id' then 'Akun ditutup'
      when 'ja' then 'アカウント閉鎖'
      when 'ko' then '계정 종료됨'
      when 'ms' then 'Akaun ditutup'
      when 'pt' then 'Conta encerrada'
      when 'ru' then 'Аккаунт закрыт'
      when 'th' then 'บัญชีถูกปิด'
      when 'zh' then '账户已关闭'
      else 'Account closed'
    end;
    v_body := case v_lang
      when 'tr' then 'Bu hesap kapatıldığı için oturumun sonlandırıldı.'
      when 'ar' then 'انتهت جلستك لأن هذا الحساب مغلق.'
      when 'de' then 'Deine Sitzung wurde beendet, weil dieses Konto geschlossen ist.'
      when 'es' then 'Tu sesión terminó porque esta cuenta está cerrada.'
      when 'fa' then 'نشست شما پایان یافت زیرا این حساب بسته شده است.'
      when 'fil' then 'Nagwakas ang session mo dahil sarado na ang account na ito.'
      when 'fr' then 'Votre session a pris fin car ce compte est fermé.'
      when 'hi' then 'यह अकाउंट बंद होने के कारण आपका सेशन समाप्त हो गया।'
      when 'id' then 'Sesimu berakhir karena akun ini ditutup.'
      when 'ja' then 'このアカウントが閉鎖されたため、セッションが終了しました。'
      when 'ko' then '이 계정이 종료되어 세션이 끝났습니다.'
      when 'ms' then 'Sesi anda tamat kerana akaun ini ditutup.'
      when 'pt' then 'Sua sessão terminou porque esta conta está encerrada.'
      when 'ru' then 'Ваш сеанс завершён, так как этот аккаунт закрыт.'
      when 'th' then 'เซสชันของคุณสิ้นสุดลงเนื่องจากบัญชีนี้ถูกปิด'
      when 'zh' then '由于此账户已关闭，你的会话已结束。'
      else 'Your session ended because this account is closed.'
    end;
  else
    v_title := case v_lang
      when 'tr' then 'Hesap yasaklandı'
      when 'ar' then 'الحساب محظور'
      when 'de' then 'Konto verbannt'
      when 'es' then 'Cuenta bloqueada'
      when 'fa' then 'حساب مسدود شد'
      when 'fil' then 'Na-ban ang account'
      when 'fr' then 'Compte banni'
      when 'hi' then 'अकाउंट बैन है'
      when 'id' then 'Akun diblokir'
      when 'ja' then 'アカウント禁止'
      when 'ko' then '계정 차단됨'
      when 'ms' then 'Akaun diharamkan'
      when 'pt' then 'Conta banida'
      when 'ru' then 'Аккаунт заблокирован'
      when 'th' then 'บัญชีถูกแบน'
      when 'zh' then '账户已封禁'
      else 'Account banned'
    end;
    if v_until is null then
      v_body := case v_lang
        when 'tr' then 'Bu hesap kalıcı olarak yasaklandı; oturumun kapatıldı.'
        when 'ar' then 'هذا الحساب محظور نهائيًا؛ وتم إغلاق جلستك.'
        when 'de' then 'Dieses Konto ist dauerhaft verbannt; deine Sitzung wurde beendet.'
        when 'es' then 'Esta cuenta está bloqueada de forma permanente; tu sesión se cerró.'
        when 'fa' then 'این حساب برای همیشه مسدود شد؛ نشست شما بسته شد.'
        when 'fil' then 'Permanenteng na-ban ang account na ito; naisara ang session mo.'
        when 'fr' then 'Ce compte est banni définitivement ; votre session a été fermée.'
        when 'hi' then 'यह अकाउंट स्थायी रूप से बैन है; आपका सेशन बंद कर दिया गया।'
        when 'id' then 'Akun ini diblokir permanen; sesimu telah ditutup.'
        when 'ja' then 'このアカウントは永久に禁止されています。セッションが終了しました。'
        when 'ko' then '이 계정은 영구적으로 차단되었습니다. 세션이 종료되었습니다.'
        when 'ms' then 'Akaun ini diharamkan secara kekal; sesi anda telah ditutup.'
        when 'pt' then 'Esta conta está banida permanentemente; sua sessão foi encerrada.'
        when 'ru' then 'Этот аккаунт заблокирован навсегда; ваш сеанс закрыт.'
        when 'th' then 'บัญชีนี้ถูกแบนถาวร เซสชันของคุณถูกปิดแล้ว'
        when 'zh' then '此账户已被永久封禁，你的会话已关闭。'
        else 'This account is permanently banned; your session was closed.'
      end;
    else
      v_body := replace(case v_lang
        when 'tr' then 'Bu hesap {until} tarihine kadar yasaklandı; oturumun kapatıldı.'
        when 'ar' then 'هذا الحساب محظور حتى {until}؛ وتم إغلاق جلستك.'
        when 'de' then 'Dieses Konto ist bis {until} verbannt; deine Sitzung wurde beendet.'
        when 'es' then 'Esta cuenta está bloqueada hasta el {until}; tu sesión se cerró.'
        when 'fa' then 'این حساب تا {until} مسدود است؛ نشست شما بسته شد.'
        when 'fil' then 'Na-ban ang account na ito hanggang {until}; naisara ang session mo.'
        when 'fr' then 'Ce compte est banni jusqu''au {until} ; votre session a été fermée.'
        when 'hi' then 'यह अकाउंट {until} तक बैन है; आपका सेशन बंद कर दिया गया।'
        when 'id' then 'Akun ini diblokir hingga {until}; sesimu telah ditutup.'
        when 'ja' then 'このアカウントは {until} まで禁止されています。セッションが終了しました。'
        when 'ko' then '이 계정은 {until}까지 차단되었습니다. 세션이 종료되었습니다.'
        when 'ms' then 'Akaun ini diharamkan sehingga {until}; sesi anda telah ditutup.'
        when 'pt' then 'Esta conta está banida até {until}; sua sessão foi encerrada.'
        when 'ru' then 'Этот аккаунт заблокирован до {until}; ваш сеанс закрыт.'
        when 'th' then 'บัญชีนี้ถูกแบนจนถึง {until} เซสชันของคุณถูกปิดแล้ว'
        when 'zh' then '此账户已封禁至 {until}，你的会话已关闭。'
        else 'This account is banned until {until}; your session was closed.'
      end, '{until}', v_until);
    end if;
  end if;

  return jsonb_build_object('title', v_title, 'body', v_body);
end;
$$;

revoke all on function public.account_notice_text(text, text, timestamptz) from public, anon;
grant execute on function public.account_notice_text(text, text, timestamptz) to service_role;

-- ---------------------------------------------------------------------------
-- 3) Push gönderimi (canlı hesap: push_devices; silinen hesap: direct_devices)
-- ---------------------------------------------------------------------------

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
as $$
declare
  v_language text := p_language;
  v_text jsonb;
  v_body text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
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

  if v_devices is not null and jsonb_array_length(v_devices) > 0 then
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
$$;

revoke all on function public.account_notify(uuid, text, timestamptz, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.account_notify(uuid, text, timestamptz, text, text, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- 4) Ban / durum değişimi: gerekçe saklanır, kullanıcıya bildirim gider
-- ---------------------------------------------------------------------------

create or replace function public.admin_set_user_status(
  p_user_id uuid,
  p_status public.account_status,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_before public.account_status;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_is_admin boolean;
  v_notice jsonb := null;
begin
  perform public.admin_require('users.manage');
  if p_user_id is null or p_status is null then
    raise exception 'invalid_user_update';
  end if;
  if p_user_id = v_uid then
    raise exception 'cannot_modify_self';
  end if;

  select exists (
    select 1 from public.admin_members where user_id = p_user_id
  ) into v_is_admin;
  if v_is_admin and public.admin_current_role() <> 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select status into v_before from public.profiles_private where user_id = p_user_id;
  if not found then
    raise exception 'user_not_found';
  end if;
  if v_before = p_status then
    return jsonb_build_object('user_id', p_user_id, 'status', p_status);
  end if;

  if p_status in ('suspended', 'restricted', 'closed')
     and (v_reason is null or char_length(v_reason) < 3) then
    raise exception 'reason_required';
  end if;

  if p_status = 'closed' and exists (
    select 1 from public.withdrawal_requests
    where user_id = p_user_id
      and status in ('pending', 'under_review', 'approved', 'processing')
  ) then
    raise exception 'user_has_pending_withdrawals';
  end if;

  update public.profiles_private
  set status = p_status,
      suspended_until = null,
      suspension_reason = case
        when p_status in ('suspended', 'closed') then v_reason
        else null
      end
  where user_id = p_user_id;

  if p_status = 'suspended' then
    update auth.users
       set banned_until = now() + interval '100 years',
           updated_at = now()
     where id = p_user_id;
  else
    update auth.users
       set banned_until = null,
           updated_at = now()
     where id = p_user_id;
  end if;

  if p_status in ('suspended', 'closed') then
    delete from auth.sessions where user_id = p_user_id;
    v_notice := public.account_notify(
      p_user_id,
      case when p_status = 'closed' then 'closed' else 'banned' end,
      null,
      v_reason
    );
  end if;

  perform public.admin_log(
    'user_status_changed',
    'profiles_private',
    p_user_id::text,
    jsonb_build_object('status', v_before::text),
    jsonb_build_object('status', p_status::text, 'notified', coalesce((v_notice ->> 'pushed')::boolean, false)),
    v_reason
  );

  return jsonb_build_object('user_id', p_user_id, 'status', p_status);
end;
$$;

revoke all on function public.admin_set_user_status(uuid, public.account_status, text) from public, anon;
grant execute on function public.admin_set_user_status(uuid, public.account_status, text) to authenticated;

create or replace function public.admin_ban_user(
  p_user_id uuid,
  p_duration_hours integer default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_before public.account_status;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_is_admin boolean;
  v_until timestamptz;
  v_auth_until timestamptz;
  v_notice jsonb;
begin
  perform public.admin_require('users.manage');
  if p_user_id is null then
    raise exception 'invalid_user_id';
  end if;
  if p_user_id = v_uid then
    raise exception 'cannot_modify_self';
  end if;

  select exists (
    select 1 from public.admin_members where user_id = p_user_id
  ) into v_is_admin;
  if v_is_admin and public.admin_current_role() <> 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select status into v_before from public.profiles_private where user_id = p_user_id;
  if not found then
    raise exception 'user_not_found';
  end if;
  if v_before = 'closed' then
    raise exception 'invalid_user_status';
  end if;

  if v_reason is null or char_length(v_reason) < 3 then
    raise exception 'reason_required';
  end if;

  if p_duration_hours is not null and (p_duration_hours < 1 or p_duration_hours > 87600) then
    raise exception 'invalid_ban_duration';
  end if;

  v_until := case
    when p_duration_hours is null then null
    else now() + make_interval(hours => p_duration_hours)
  end;
  v_auth_until := coalesce(v_until, now() + interval '100 years');

  update public.profiles_private
     set status = 'suspended',
         suspended_until = v_until,
         suspension_reason = left(v_reason, 500)
   where user_id = p_user_id;

  update auth.users
     set banned_until = v_auth_until,
         updated_at = now()
   where id = p_user_id;

  delete from auth.sessions where user_id = p_user_id;

  -- Kullanıcıya yöneticinin girdiği süre ve gerekçe ile bildirim gider.
  v_notice := public.account_notify(p_user_id, 'banned', v_until, v_reason);

  perform public.admin_log(
    'user_banned',
    'profiles_private',
    p_user_id::text,
    jsonb_build_object('status', v_before::text),
    jsonb_build_object(
      'status', 'suspended',
      'suspended_until', v_until,
      'duration_hours', p_duration_hours,
      'permanent', p_duration_hours is null,
      'notified', coalesce((v_notice ->> 'pushed')::boolean, false)
    ),
    v_reason
  );

  return jsonb_build_object(
    'user_id', p_user_id,
    'status', 'suspended',
    'suspended_until', v_until,
    'duration_hours', p_duration_hours,
    'permanent', p_duration_hours is null,
    'notified', coalesce((v_notice ->> 'pushed')::boolean, false)
  );
end;
$$;

revoke all on function public.admin_ban_user(uuid, integer, text) from public, anon;
grant execute on function public.admin_ban_user(uuid, integer, text) to authenticated;

create or replace function public.admin_expire_user_bans()
returns integer
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_uid uuid;
  v_count integer := 0;
begin
  for v_uid in
    select user_id
    from public.profiles_private
    where status = 'suspended'
      and suspended_until is not null
      and suspended_until <= now()
    for update skip locked
  loop
    update public.profiles_private
       set status = 'active',
           suspended_until = null,
           suspension_reason = null
     where user_id = v_uid;

    update auth.users
       set banned_until = null,
           updated_at = now()
     where id = v_uid;

    insert into public.admin_audit_log (
      actor_id, actor_role, action, entity, entity_id,
      before_data, after_data, reason
    )
    values (
      null, null, 'user_ban_expired', 'profiles_private', v_uid::text,
      jsonb_build_object('status', 'suspended'),
      jsonb_build_object('status', 'active'),
      'Süreli ban süresi doldu.'
    );

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

revoke all on function public.admin_expire_user_bans() from public, anon, authenticated;
grant execute on function public.admin_expire_user_bans() to service_role;

-- Ban süresi yalnızca pg_cron ile doluyor; iş tanımı kaybolmuşsa yeniden kurulur.
do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron kurulu değil; admin_expire_user_bans zamanlanmadı.';
    return;
  end if;
  begin
    perform cron.unschedule('admin_expire_user_bans');
  exception when others then
    null;
  end;
  perform cron.schedule(
    'admin_expire_user_bans',
    '* * * * *',
    $job$select public.admin_expire_user_bans()$job$
  );
exception when others then
  raise notice 'admin_expire_user_bans zamanlanamadı: %', sqlerrm;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5) Uygulama oturum koruması: süre + gerekçe
-- ---------------------------------------------------------------------------

drop function if exists public.my_account_state();

create function public.my_account_state()
returns table(
  status text,
  role text,
  banned boolean,
  has_profile boolean,
  suspended_until timestamptz,
  suspension_reason text
)
language sql
stable security definer
set search_path to 'public', 'auth', 'pg_temp'
as $function$
  select
    coalesce(pp.status::text, 'unknown') as status,
    coalesce(pp.role::text, 'user') as role,
    (u.banned_until is not null and u.banned_until > now()) as banned,
    pp.user_id is not null as has_profile,
    pp.suspended_until,
    pp.suspension_reason
  from auth.users u
  left join public.profiles_private pp on pp.user_id = u.id
  where u.id = auth.uid();
$function$;

revoke all on function public.my_account_state() from public;
grant execute on function public.my_account_state() to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Admin detayı: ban bitişi ve gerekçesi
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_get_user(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_email_ok boolean := public.admin_has_permission('users.email.view');
  v_finance_ok boolean := public.admin_has_permission('finance.view');
  v_profile public.profiles;
  v_private public.profiles_private;
  v_email text;
  v_confirmed timestamptz;
  v_presence timestamptz;
  v_wallet jsonb;
  v_earnings jsonb;
  v_methods jsonb := '[]'::jsonb;
  v_counts jsonb;
begin
  perform public.admin_require('users.view');

  select * into v_profile from public.profiles where id = p_user_id;
  if not found then
    raise exception 'user_not_found';
  end if;
  select * into v_private from public.profiles_private where user_id = p_user_id;

  begin
    select email, email_confirmed_at into v_email, v_confirmed
    from auth.users where id = p_user_id;
  exception when others then
    v_email := null;
    v_confirmed := null;
  end;

  select last_seen_at into v_presence from public.user_presence where user_id = p_user_id;

  select jsonb_build_object(
    'purchased_coins', cw.purchased_coins,
    'bonus_coins', cw.bonus_coins,
    'spent_coins', cw.spent_coins,
    'total_coins', cw.purchased_coins + cw.bonus_coins
  )
  into v_wallet
  from public.coin_wallets cw where cw.user_id = p_user_id;

  select jsonb_build_object(
    'pending_minor', ew.pending_minor,
    'available_minor', ew.available_minor,
    'in_transaction_minor', ew.in_transaction_minor,
    'withdrawn_minor', ew.withdrawn_minor
  )
  into v_earnings
  from public.earnings_wallets ew where ew.user_id = p_user_id;

  if v_finance_ok then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', pm.id,
      'method', pm.method,
      'account_holder', pm.account_holder,
      'bank_name', pm.bank_name,
      'bank_country', pm.bank_country,
      'iban', pm.iban,
      'account_number', pm.account_number,
      'bank_address', pm.bank_address,
      'iban_last4', case when pm.iban is not null then right(pm.iban, 4) else null end,
      'account_last4', case when pm.account_number is not null then right(pm.account_number, 4) else null end,
      'is_default', pm.is_default,
      'active', pm.active,
      'created_at', pm.created_at
    ) order by pm.created_at desc), '[]'::jsonb)
    into v_methods
    from public.payout_methods pm
    where pm.user_id = p_user_id;
  end if;

  select jsonb_build_object(
    'calls_total', (select count(*) from public.calls c where c.caller_id = p_user_id or c.callee_id = p_user_id),
    'reports_against', (select count(*) from public.reports r where r.reported_user_id = p_user_id),
    'open_reports_against', (select count(*) from public.reports r where r.reported_user_id = p_user_id and r.status in ('open', 'reviewing')),
    'blocks_made', (select count(*) from public.blocks b where b.blocker_id = p_user_id),
    'withdrawals_total', (select count(*) from public.withdrawal_requests w where w.user_id = p_user_id),
    'pending_withdrawals', (select count(*) from public.withdrawal_requests w where w.user_id = p_user_id and w.status in ('pending', 'under_review', 'approved', 'processing')),
    'support_tickets_open', (select count(*) from public.support_tickets s where s.user_id = p_user_id and s.status in ('open', 'in_progress', 'waiting_user'))
  )
  into v_counts;

  return jsonb_build_object(
    'user_id', v_profile.id,
    'username', v_profile.username,
    'first_name', v_profile.first_name,
    'last_name', v_profile.last_name,
    'bio', v_profile.bio,
    'avatar_url', v_profile.avatar_url,
    'country_code', v_profile.country_code,
    'created_at', v_profile.created_at,
    'updated_at', v_profile.updated_at,
    'price_per_minute', v_profile.price_per_minute,
    'discoverable', v_profile.discoverable,
    'email', case when v_email_ok then v_email else null end,
    'email_confirmed_at', case when v_email_ok then v_confirmed else null end,
    'birth_date', v_private.birth_date,
    'language', v_private.language,
    'status', v_private.status,
    'suspended_until', v_private.suspended_until,
    'suspension_reason', v_private.suspension_reason,
    'legacy_role', v_private.role,
    'show_last_seen', v_private.show_last_seen,
    'age_verification', (
      select jsonb_build_object('status', av.status, 'provider', av.provider, 'reviewed_at', av.reviewed_at)
      from public.age_verifications av where av.user_id = p_user_id
    ),
    'kyc', (
      select jsonb_build_object(
        'status', kv.status,
        'provider', kv.provider,
        'provider_reference', kv.provider_reference,
        'decision_reason', kv.decision_reason,
        'submitted_at', kv.submitted_at,
        'reviewed_at', kv.reviewed_at
      )
      from public.kyc_verifications kv where kv.user_id = p_user_id
    ),
    'admin_member', (
      select jsonb_build_object(
        'role', am.role, 'active', am.active, 'mfa_required', am.mfa_required,
        'display_name', am.display_name, 'created_at', am.created_at
      )
      from public.admin_members am where am.user_id = p_user_id
    ),
    'last_seen_at', v_presence,
    'online', coalesce(v_presence >= now() - interval '5 minutes', false),
    'coin_wallet', coalesce(v_wallet, jsonb_build_object(
      'purchased_coins', 0, 'bonus_coins', 0, 'spent_coins', 0, 'total_coins', 0
    )),
    'earnings_wallet', coalesce(v_earnings, jsonb_build_object(
      'pending_minor', 0, 'available_minor', 0, 'in_transaction_minor', 0, 'withdrawn_minor', 0
    )),
    'payout_methods', v_methods,
    'counts', v_counts
  );
end;
$function$;

-- ---------------------------------------------------------------------------
-- 7) Kalıcı silme: cihazlar silinmeden önce yakalanır, kullanıcıya bildirim gider
-- ---------------------------------------------------------------------------

create or replace function public.admin_hard_delete_user(
  p_user_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, storage, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_reason text := btrim(coalesce(p_reason, ''));
  v_snapshot jsonb;
  v_archive_id uuid;
  v_deleter text;
  v_personal jsonb;
  v_financial jsonb;
  v_remaining integer;
  v_email text;
  v_constraint text;
  v_devices jsonb := '[]'::jsonb;
  v_language text;
  v_notice jsonb;
begin
  perform public.admin_deleted_require_super();

  if p_user_id is null then
    raise exception 'invalid_user';
  end if;
  if char_length(v_reason) < 10 then
    raise exception 'delete_reason_too_short';
  end if;
  if p_user_id = v_uid then
    raise exception 'cannot_delete_self';
  end if;

  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'user_not_found';
  end if;

  if exists (
    select 1 from public.admin_members where user_id = p_user_id
  ) then
    raise exception 'user_is_admin';
  end if;

  if exists (
    select 1 from public.official_accounts where user_id = p_user_id
  ) then
    raise exception 'user_is_official';
  end if;

  if exists (
    select 1 from public.agencies where owner_user_id = p_user_id
  ) then
    raise exception 'agency_owner';
  end if;

  if exists (
    select 1 from public.withdrawal_requests
     where user_id = p_user_id
       and status in ('pending', 'under_review', 'approved', 'processing')
  ) then
    raise exception 'pending_withdrawals';
  end if;

  if exists (
    select 1 from public.admin_deleted_users where user_id = p_user_id
  ) then
    raise exception 'deletion_in_progress';
  end if;

  v_snapshot := public.admin_deleted_snapshot_user(p_user_id);
  v_email := v_snapshot ->> 'email';

  select username into v_deleter from public.profiles where id = v_uid;

  -- Silme push_devices ve profiles_private satırlarını da kaldıracağı için
  -- cihaz listesi ve dil silmeden önce yakalanır.
  select coalesce(jsonb_agg(jsonb_build_object(
    'token', d.token,
    'platform', d.platform,
    'environment', d.environment
  )), '[]'::jsonb)
  into v_devices
  from public.push_devices d
  where d.user_id = p_user_id
    and not d.disabled;

  select pp.language into v_language
  from public.profiles_private pp
  where pp.user_id = p_user_id;

  -- Kişisel veri ve içerik; profil satırı anonim kabuk olarak kalır.
  v_personal := public.erase_personal_data(p_user_id, 'admin');

  -- Task/refund zinciri mali silmeden önce temizlenir.
  perform public.admin_deleted_cleanup_extensions(p_user_id);
  v_financial := public.erase_financial_records(p_user_id);

  -- erase_personal_data medya silme kuyruğu açar; arşiv işçisi devralacağı
  -- için bu satırlar aynı işlemde iptal edilir.
  delete from public.media_purge_queue where user_id = p_user_id;
  delete from public.account_deletions where user_id = p_user_id;

  -- Kalan kişisel user_id satırları (şema ilerledikçe otomatik).
  v_remaining := public.admin_deleted_delete_remaining(p_user_id);

  insert into public.admin_deleted_users (
    user_id, deleted_by, deleted_by_username, reason, email, username,
    display_name, avatar_url, snapshot, row_counts, media_status
  )
  values (
    p_user_id, v_uid, v_deleter, left(v_reason, 500), v_email,
    v_snapshot ->> 'username',
    v_snapshot ->> 'display_name',
    v_snapshot ->> 'avatar_url',
    v_snapshot,
    coalesce(v_snapshot -> 'counts', '{}'::jsonb),
    'pending'
  )
  returning id into v_archive_id;

  insert into public.admin_deleted_media_jobs (archive_id, user_id, direction)
  values (v_archive_id, p_user_id, 'archive');

  -- Kullanıcıya "hesabın silindi" bildirimi; cihazlar artık tabloda olmadığı
  -- için tek seferlik cihaz listesiyle gönderilir.
  v_notice := public.account_notify(
    p_user_id,
    'deleted',
    null,
    null,
    v_language,
    v_devices
  );

  perform public.admin_log(
    'admin_hard_delete_user',
    'user',
    p_user_id::text,
    null,
    jsonb_build_object(
      'archive_id', v_archive_id,
      'email', v_email,
      'username', v_snapshot ->> 'username',
      'personal', v_personal,
      'financial', v_financial,
      'remaining_rows_deleted', v_remaining,
      'notified', coalesce((v_notice ->> 'pushed')::boolean, false)
    ),
    left(v_reason, 500)
  );

  return jsonb_build_object(
    'archive_id', v_archive_id,
    'personal', v_personal,
    'financial', v_financial,
    'remaining_rows_deleted', v_remaining,
    'notified', coalesce((v_notice ->> 'pushed')::boolean, false)
  );
exception
  when foreign_key_violation then
    get stacked diagnostics v_constraint = constraint_name;
    raise exception 'delete_conflict:%', coalesce(v_constraint, 'unknown')
      using errcode = 'P0001';
end;
$$;

revoke all on function public.admin_hard_delete_user(uuid, text) from public, anon;
grant execute on function public.admin_hard_delete_user(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 8) Görünürlük: yasaklı / kapatılmış / silinmiş hesap ve içeriği hiçbir yerde görünmez
-- ---------------------------------------------------------------------------

-- Sohbet listesi: karşı taraf gizliyse sohbet listede yok.
create or replace function public.list_conversations(p_conversation_id uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with me as (
    select (select auth.uid()) as uid
  ),
  rows as (
    select
      jsonb_build_object(
        'id', c.id,
        'peer', jsonb_build_object(
          'id', p.id,
          'username', p.username,
          'first_name', p.first_name,
          'last_name', p.last_name,
          'avatar_url', p.avatar_url,
          'country_code', p.country_code,
          'language', pv.language
        ),
        'online', (up.last_seen_at is not null
          and up.last_seen_at > now() - interval '90 seconds'),
        'last_seen_at', case
          when coalesce(pv.show_last_seen, true) then up.last_seen_at
          else null
        end,
        'unread_count', (
          select count(*)
          from public.messages m
          where m.conversation_id = c.id
            and m.sender_id <> me.uid
            and m.deleted_at is null
            and m.created_at > coalesce(cp.last_read_at, 'epoch'::timestamptz)
            and m.created_at > coalesce(cp.deleted_at, 'epoch'::timestamptz)
            and not exists (
              select 1 from public.message_deletions md
              where md.message_id = m.id and md.user_id = me.uid
            )
        ),
        'pinned', cp.pinned,
        'archived', cp.archived,
        'muted', cp.muted,
        'last_read_at', cp.last_read_at,
        'last_message_at', c.last_message_at,
        'last_message_preview', c.last_message_preview,
        'last_message_kind', c.last_message_kind
      ) as item,
      c.last_message_at
    from public.conversation_participants cp
    cross join me
    join public.conversations c on c.id = cp.conversation_id
    join public.conversation_participants other
      on other.conversation_id = c.id and other.user_id <> me.uid
    join public.profiles p on p.id = other.user_id
    left join public.profiles_private pv on pv.user_id = other.user_id
    left join public.user_presence up on up.user_id = other.user_id
    where cp.user_id = me.uid
      and (p_conversation_id is null or c.id = p_conversation_id)
      -- Yasaklı / silinmiş karşı tarafla sohbet hiçbir yerde görünmez.
      and not public.account_is_hidden(other.user_id)
      -- Silinen sohbet, karşı taraf yeni bir mesaj gönderene kadar gizli kalır.
      and (
        p_conversation_id is not null
        or cp.deleted_at is null
        or (c.last_message_at is not null and c.last_message_at > cp.deleted_at)
      )
  )
  select coalesce(jsonb_agg(item order by last_message_at desc nulls last), '[]'::jsonb)
  from rows;
$$;

revoke all on function public.list_conversations(uuid) from public;
grant execute on function public.list_conversations(uuid) to authenticated;

-- Sohbet geçmişi: karşı taraf gizliyse sohbet bulunamaz.
create or replace function public.get_messages(
  p_conversation_id uuid,
  p_before timestamptz default null,
  p_limit integer default 30
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 50));
  v_hidden_from timestamptz;
  v_peer uuid;
begin
  perform public.messaging_assert_participant(p_conversation_id, v_uid);

  v_peer := public.messaging_peer_of(p_conversation_id, v_uid);
  if v_peer is not null and public.account_is_hidden(v_peer) then
    raise exception 'conversation_not_found' using errcode = 'P0002';
  end if;

  select coalesce(deleted_at, 'epoch'::timestamptz) into v_hidden_from
  from public.conversation_participants
  where conversation_id = p_conversation_id and user_id = v_uid;

  return (
    with picked as (
      select m.id, m.created_at
      from public.messages m
      where m.conversation_id = p_conversation_id
        and m.created_at > coalesce(v_hidden_from, 'epoch'::timestamptz)
        and (p_before is null or m.created_at < p_before)
        and not public.account_is_hidden(m.sender_id)
        and not exists (
          select 1 from public.message_deletions md
          where md.message_id = m.id and md.user_id = v_uid
        )
      order by m.created_at desc
      limit v_limit + 1
    ),
    trimmed as (
      select id, created_at from picked order by created_at desc limit v_limit
    )
    select jsonb_build_object(
      'messages', coalesce((
        select jsonb_agg(public.messaging_message_json(id) order by created_at desc)
        from trimmed
      ), '[]'::jsonb),
      'has_more', (select count(*) > v_limit from picked)
    )
  );
end;
$$;

revoke all on function public.get_messages(uuid, timestamptz, integer) from public;
grant execute on function public.get_messages(uuid, timestamptz, integer) to authenticated;

create or replace function public.search_messages(
  p_query text,
  p_conversation_id uuid default null,
  p_limit integer default 30
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_query text := btrim(coalesce(p_query, ''));
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 50));
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if char_length(v_query) < 2 then
    raise exception 'query_too_short' using errcode = '22023';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'conversation_id', m.conversation_id,
      'message', public.messaging_message_json(m.id)
    ) order by m.created_at desc)
    from (
      select m.id, m.conversation_id, m.created_at
      from public.messages m
      join public.conversation_participants cp
        on cp.conversation_id = m.conversation_id and cp.user_id = v_uid
      where m.deleted_at is null
        and m.body is not null
        and m.created_at > coalesce(cp.deleted_at, 'epoch'::timestamptz)
        and position(lower(v_query) in lower(m.body)) > 0
        and (p_conversation_id is null or m.conversation_id = p_conversation_id)
        and not public.account_is_hidden(m.sender_id)
        and not exists (
          select 1 from public.message_deletions md
          where md.message_id = m.id and md.user_id = v_uid
        )
      order by m.created_at desc
      limit v_limit
    ) m
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.search_messages(text, uuid, integer) from public;
grant execute on function public.search_messages(text, uuid, integer) to authenticated;

-- Mesaj gönderimi: karşı taraf gizliyse gönderim reddedilir.
CREATE OR REPLACE FUNCTION public.send_message(p_conversation_id uuid, p_client_id uuid, p_body text DEFAULT NULL::text, p_kind text DEFAULT 'text'::text, p_reply_to uuid DEFAULT NULL::uuid, p_attachment jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_peer uuid;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_id uuid;
  v_recent integer;
  v_attachment_kind text;
  v_attachment_url text;
  v_metadata jsonb;
  v_latitude double precision;
  v_longitude double precision;
begin
  perform public.messaging_assert_participant(p_conversation_id, v_uid);
  v_peer := public.messaging_peer_of(p_conversation_id, v_uid);
  if v_peer is null then
    raise exception 'invalid_conversation' using errcode = '22023';
  end if;
  if public.account_is_hidden(v_peer) then
    raise exception 'peer_unavailable' using errcode = '22023';
  end if;
  perform public.messaging_assert_not_blocked(v_uid, v_peer);

  if p_client_id is null then
    raise exception 'client_id_required' using errcode = '22023';
  end if;
  if p_kind not in ('text', 'image', 'video', 'audio', 'file', 'location') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  if p_kind = 'text' and (v_body is null or char_length(v_body) < 1) then
    raise exception 'empty_message' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.messages
    where conversation_id = p_conversation_id
      and sender_id = v_uid
      and client_id = p_client_id
  ) then
    perform public.assert_message_quota(v_uid);
  end if;

  if p_kind = 'location' then
    if p_attachment is null
       or jsonb_typeof(p_attachment) <> 'object'
       or p_attachment ->> 'kind' is distinct from 'location' then
      raise exception 'location_required' using errcode = '22023';
    end if;
    begin
      v_latitude := (p_attachment ->> 'latitude')::double precision;
      v_longitude := (p_attachment ->> 'longitude')::double precision;
    exception when others then
      raise exception 'invalid_location' using errcode = '22023';
    end;
    if v_latitude is null or v_longitude is null
       or v_latitude < -90 or v_latitude > 90
       or v_longitude < -180 or v_longitude > 180 then
      raise exception 'invalid_location' using errcode = '22023';
    end if;
    v_metadata := jsonb_build_object(
      'latitude', v_latitude,
      'longitude', v_longitude,
      'label', nullif(btrim(coalesce(p_attachment ->> 'label', '')), '')
    );
  end if;

  select count(*) into v_recent
  from public.messages
  where sender_id = v_uid
    and conversation_id = p_conversation_id
    and created_at > now() - interval '10 seconds';
  if v_recent >= 20 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;

  if p_reply_to is not null and not exists (
    select 1 from public.messages
    where id = p_reply_to and conversation_id = p_conversation_id
  ) then
    raise exception 'invalid_reply' using errcode = '22023';
  end if;

  insert into public.messages (
    conversation_id, sender_id, client_id, body, kind, reply_to_id
  )
  values (p_conversation_id, v_uid, p_client_id, v_body, p_kind, p_reply_to)
  on conflict (conversation_id, sender_id, client_id) do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_id
    from public.messages
    where conversation_id = p_conversation_id
      and sender_id = v_uid
      and client_id = p_client_id;
  end if;

  if p_attachment is not null and jsonb_typeof(p_attachment) = 'object' then
    v_attachment_kind := p_attachment ->> 'kind';
    v_attachment_url := p_attachment ->> 'url';
    if v_attachment_kind in ('image', 'video', 'audio', 'file', 'location')
       and v_attachment_url like 'https://%' then
      insert into public.message_attachments (
        message_id, kind, url, storage_key, file_name,
        content_type, size_bytes, duration_ms, width, height, metadata
      )
      values (
        v_id,
        v_attachment_kind,
        v_attachment_url,
        nullif(p_attachment ->> 'storage_key', ''),
        nullif(p_attachment ->> 'file_name', ''),
        nullif(p_attachment ->> 'content_type', ''),
        nullif(p_attachment ->> 'size_bytes', '')::bigint,
        nullif(p_attachment ->> 'duration_ms', '')::integer,
        nullif(p_attachment ->> 'width', '')::integer,
        nullif(p_attachment ->> 'height', '')::integer,
        v_metadata
      )
      on conflict do nothing;
    end if;
  end if;

  insert into public.message_receipts (message_id, user_id)
  select v_id, user_id
  from public.conversation_participants
  where conversation_id = p_conversation_id
  on conflict do nothing;

  update public.message_receipts
  set delivered_at = coalesce(delivered_at, now()),
      read_at = coalesce(read_at, now())
  where message_id = v_id and user_id = v_uid;

  update public.conversations
  set last_message_at = (select created_at from public.messages where id = v_id),
      last_message_preview = left(
        coalesce(v_body, nullif(p_attachment ->> 'label', ''), '[' || p_kind || ']'),
        140
      ),
      last_message_kind = p_kind
  where id = p_conversation_id;

  return public.messaging_message_json(v_id);
end;
$function$;

grant execute on function public.send_message(uuid, uuid, text, text, uuid, jsonb) to authenticated;

-- Akış: gönderi detayı ve yorumlar
CREATE OR REPLACE FUNCTION public.feed_post_get(p_post_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_post public.feed_posts;
  v_json jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_post from public.feed_posts where id = p_post_id;
  if not found then
    raise exception 'post_not_found';
  end if;
  if v_post.status = 'deleted' then
    raise exception 'post_not_found';
  end if;
  if public.account_is_hidden(v_post.user_id) then
    raise exception 'post_not_found';
  end if;
  if v_post.archived_at is not null and v_post.user_id <> v_uid then
    raise exception 'post_not_found';
  end if;
  if public.feed_is_restricted(v_uid)
     and not v_post.review_safe
     and v_post.user_id <> v_uid then
    raise exception 'post_not_found';
  end if;
  if v_post.status = 'removed'
     and not exists (
       select 1 from public.reports r
       where r.reporter_id = v_uid
         and r.content_type = 'feed_post'
         and r.content_id = p_post_id
     ) then
    raise exception 'post_not_found';
  end if;
  if v_post.status = 'under_review'
     and v_post.user_id <> v_uid
     and not exists (
       select 1 from public.reports r
       where r.reporter_id = v_uid
         and r.content_type = 'feed_post'
         and r.content_id = p_post_id
     ) then
    raise exception 'post_not_found';
  end if;
  if v_post.user_id <> v_uid and public.feed_blocked(v_uid, v_post.user_id) then
    raise exception 'post_not_found';
  end if;
  v_json := public.feed_post_json(p_post_id, v_uid);
  if v_json is null then
    raise exception 'post_not_found';
  end if;
  return v_json;
end;
$function$;

revoke all on function public.feed_post_get(uuid) from public, anon;
grant execute on function public.feed_post_get(uuid) to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.feed_post_json(p_post_id uuid, p_viewer uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select jsonb_build_object(
    'id', p.id,
    'user_id', p.user_id,
    'username', pr.username,
    'avatar_url', pr.avatar_url,
    'caption', p.caption,
    'status', p.status,
    'report_count', p.report_count,
    'country_code', p.country_code,
    'created_at', p.created_at,
    'like_count', (select count(*) from public.feed_likes l where l.post_id = p.id),
    'comment_count', (select count(*) from public.feed_comments c where c.post_id = p.id),
    'view_count', (select count(*) from public.feed_post_views v where v.post_id = p.id),
    'liked_by_me', coalesce((
      select exists (
        select 1 from public.feed_likes l
        where l.post_id = p.id and l.user_id = p_viewer
      )
    ), false),
    'is_owner', p.user_id = p_viewer,
    'removal_reason', p.removal_reason,
    'my_report', (
      select jsonb_build_object(
        'status', r.status,
        'reason', r.reason,
        'created_at', r.created_at,
        'resolution', r.resolution,
        'resolved_at', r.resolved_at
      )
      from public.reports r
      where r.reporter_id = p_viewer
        and r.content_type = 'feed_post'
        and r.content_id = p.id
      order by r.created_at desc
      limit 1
    ),
    'star_rating_count', coalesce(s.rating_count, 0),
    'star_average', s.average_rating,
    'star_weighted', s.weighted_score,
    'star_my_rating', (
      select r.rating
      from public.star_ratings r
      where r.post_id = p.id
        and r.user_id = p_viewer
        and r.status = 'valid'
      limit 1
    ),
    'media', case
      when p.user_id <> p_viewer
        and (p.status = 'removed' or p.archived_at is not null) then '[]'::jsonb
      else coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', m.id,
            'kind', m.kind,
            'url', m.url,
            'thumb_url', m.thumb_url,
            'width', m.width,
            'height', m.height,
            'duration_ms', m.duration_ms,
            'position', m.position
          )
          order by m.position
        )
        from public.feed_media m
        where m.post_id = p.id
      ), '[]'::jsonb)
    end
  )
  from public.feed_posts p
  join public.profiles pr on pr.id = p.user_id
  left join public.star_rating_stats s on s.post_id = p.id
  where p.id = p_post_id
    and not public.account_is_hidden(p.user_id)
    and not public.feed_blocked(p.user_id, p_viewer)
    and (
      p.user_id = p_viewer
      or p.review_safe
      or not public.feed_is_restricted(p_viewer)
    );
$function$;

create or replace function public.feed_list_comments(p_post_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_author uuid;
  v_status public.feed_post_status;
  v_archived timestamptz;
  v_items jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select user_id, status, archived_at into v_author, v_status, v_archived
  from public.feed_posts where id = p_post_id;
  if not found then
    raise exception 'post_not_found';
  end if;
  if public.account_is_hidden(v_author) then
    raise exception 'post_not_found';
  end if;
  if v_status <> 'visible' and v_author <> v_uid then
    raise exception 'post_not_found';
  end if;
  if v_archived is not null and v_author <> v_uid then
    raise exception 'post_not_found';
  end if;
  if v_author <> v_uid and public.feed_blocked(v_uid, v_author) then
    raise exception 'post_not_found';
  end if;

  select coalesce(jsonb_agg(item order by created_at asc, id asc), '[]'::jsonb)
  into v_items
  from (
    select c.created_at, c.id,
      jsonb_build_object(
        'id', c.id,
        'user_id', c.user_id,
        'username', pr.username,
        'avatar_url', pr.avatar_url,
        'body', c.body,
        'parent_id', c.parent_id,
        'is_owner', c.user_id = v_uid,
        'created_at', c.created_at
      ) as item
    from public.feed_comments c
    join public.profiles pr on pr.id = c.user_id
    where c.post_id = p_post_id
      and not public.account_is_hidden(c.user_id)
      and (
        c.user_id = v_uid
        or not public.feed_blocked(v_uid, c.user_id)
      )
  ) s;

  return jsonb_build_object('items', v_items);
end;
$$;

revoke all on function public.feed_list_comments(uuid) from public, anon;
grant execute on function public.feed_list_comments(uuid) to authenticated, service_role;

-- Çağrı geçmişi: taraflardan biri gizliyse kayıt görünmez.
create or replace function public.get_call_history(
  p_limit integer default 30,
  p_offset integer default 0
)
returns setof public.calls
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.*
  from public.calls c
  where (select auth.uid()) is not null
    and (
      c.caller_id = (select auth.uid())
      or c.callee_id = (select auth.uid())
    )
    and not public.account_is_hidden(c.caller_id)
    and not public.account_is_hidden(c.callee_id)
    and not exists (
      select 1
      from public.call_history_hidden h
      where h.call_id = c.id
        and h.user_id = (select auth.uid())
    )
  order by c.created_at desc
  limit greatest(coalesce(p_limit, 30), 1)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.get_call_history(integer, integer) from public, anon;
grant execute on function public.get_call_history(integer, integer) to authenticated;

-- Hediye yayını: gönderen veya alan gizliyse gösterilmez.
create or replace function public.get_recent_gift_broadcasts(p_limit integer default 5)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(x.item order by x.created_at desc), '[]'::jsonb)
  from (
    select
      g.created_at,
      jsonb_build_object(
        'id', g.id,
        'transaction_id', g.transaction_id,
        'sender_id', g.sender_id,
        'sender_username', g.sender_username,
        'sender_display_name', g.sender_display_name,
        'recipient_id', g.recipient_id,
        'recipient_username', g.recipient_username,
        'recipient_display_name', g.recipient_display_name,
        'gift_id', g.gift_id,
        'gift_name_tr', g.gift_name_tr,
        'gift_name_en', g.gift_name_en,
        'animation_asset_key', g.animation_asset_key,
        'quantity', g.quantity,
        'total_coins', g.total_coins,
        'created_at', g.created_at
      ) as item
    from public.gift_broadcasts g
    where not public.account_is_hidden(g.sender_id)
      and not public.account_is_hidden(g.recipient_id)
    order by g.created_at desc
    limit greatest(least(coalesce(p_limit, 5), 20), 1)
  ) x;
$$;

revoke all on function public.get_recent_gift_broadcasts(integer) from public, anon;
grant execute on function public.get_recent_gift_broadcasts(integer)
  to authenticated, service_role;

-- Davet sıralaması: gizli davet edenler listeden düşer.
create or replace function public.get_referral_leaderboard(
  p_period text default 'week',
  p_limit integer default 20
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_camp public.referral_campaigns;
  v_period text := lower(btrim(coalesce(p_period, 'week')));
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 100);
  v_start timestamptz;
begin
  select * into v_camp from public.referral_active_campaign();

  if v_camp.id is null or not v_camp.leaderboard_enabled then
    return jsonb_build_object(
      'enabled', false,
      'period', v_period,
      'rows', '[]'::jsonb,
      'me', null,
      'total_participants', 0
    );
  end if;

  if v_period = 'month' then
    v_start := date_trunc('month', now() at time zone 'Europe/Istanbul')
      at time zone 'Europe/Istanbul';
  elsif v_period = 'all' then
    v_start := null;
  else
    v_period := 'week';
    v_start := date_trunc('week', now() at time zone 'Europe/Istanbul')
      at time zone 'Europe/Istanbul';
  end if;

  return (
    with valid as (
      select i.invitee_id, i.inviter_id
      from public.invites i
      where i.campaign_id = v_camp.id
        and i.status in ('COMPLETED', 'REWARD_DISTRIBUTED')
        and not i.flagged
        and i.review_status <> 'rejected'
        and i.risk_score < v_camp.risk_hold_threshold
        and (v_start is null or i.completed_at >= v_start)
        and not public.account_is_hidden(i.inviter_id)
    ),
    agg as (
      select
        v.inviter_id,
        count(*)::int as completed_referrals,
        coalesce((
          select sum(r.coins)
          from public.referral_rewards r
          where r.invite_id = v.invitee_id and r.status = 'credited'
        ), 0)::bigint as earned_coins
      from valid v
      group by v.inviter_id
    ),
    ranked as (
      select
        a.inviter_id,
        a.completed_referrals,
        a.earned_coins,
        row_number() over (
          order by a.completed_referrals desc, a.earned_coins desc, a.inviter_id
        ) as rank,
        count(*) over () as total
      from agg a
    )
    select jsonb_build_object(
      'enabled', true,
      'period', v_period,
      'prize_coins', v_camp.leaderboard_prize_coins,
      'rows', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'rank', rr.rank,
            'username', p.username,
            'avatar_url', p.avatar_url,
            'completed', rr.completed_referrals,
            'coins', rr.earned_coins,
            'is_me', rr.inviter_id = v_uid
          )
          order by rr.rank
        )
        from (
          select * from ranked order by rank limit v_limit
        ) rr
        join public.profiles p on p.id = rr.inviter_id
      ), '[]'::jsonb),
      'me', (
        select jsonb_build_object(
          'rank', rr.rank,
          'completed', rr.completed_referrals,
          'coins', rr.earned_coins
        )
        from ranked rr
        where rr.inviter_id = v_uid
      ),
      'total_participants', coalesce((select max(total) from ranked), 0)
    )
  );
end;
$$;

revoke all on function public.get_referral_leaderboard(text, integer)
  from public, anon, authenticated;
grant execute on function public.get_referral_leaderboard(text, integer) to authenticated;

-- Yıldız sıralaması: canlı liste ve son kazananlar.
create or replace function public.star_public_leaderboard(p_limit integer default 50)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_settings public.star_settings;
  v_contest_id uuid;
  v_contest public.star_weekly_contests;
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_entries jsonb := '[]'::jsonb;
  v_me jsonb;
  v_latest public.star_weekly_contests;
  v_winners jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select * into v_settings from public.star_settings where id = 1;
  if not coalesce(v_settings.enabled, false) then
    return jsonb_build_object(
      'enabled', false,
      'contest', null,
      'entries', '[]'::jsonb,
      'me', null,
      'latest_contest', null,
      'winners', '[]'::jsonb
    );
  end if;

  -- Süresi dolmuş yarışma açık kaldıysa önce resmî olarak kapatılır; aksi
  -- hâlde yeni haftanın listesi açılmaz ve eski yarışma "canlı" görünürdü.
  perform public.star_maintain();

  v_contest_id := public.star_ensure_weekly_contest();

  if v_contest_id is not null then
    select * into v_contest
    from public.star_weekly_contests
    where id = v_contest_id;

    select
      coalesce(
        jsonb_agg(x.item order by x.rank_position)
          filter (where x.rank_position <= v_limit),
        '[]'::jsonb
      ),
      (jsonb_agg(x.item order by x.rank_position)
        filter (where x.user_id = v_uid)) -> 0
    into v_entries, v_me
    from (
      select
        r.rank_position,
        r.user_id,
        jsonb_build_object(
          'rank', r.rank_position,
          'post_id', r.post_id,
          'user_id', r.user_id,
          'username', pr.username,
          'avatar_url', pr.avatar_url,
          'final_score', r.final_score,
          'rating_count', r.rating_count,
          'badge_type', case r.rank_position
            when 1 then 'gold'
            when 2 then 'silver'
            when 3 then 'bronze'
            else null
          end
        ) as item
      from public.star_contest_rank_rows(v_contest_id) r
      join public.profiles pr on pr.id = r.user_id
      where not public.feed_blocked(v_uid, r.user_id)
        and not public.account_is_hidden(r.user_id)
    ) x;
  end if;

  select * into v_latest
  from public.star_weekly_contests
  where status = 'finalized'
  order by finalized_at desc
  limit 1;

  if v_latest.id is not null then
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'rank', r.rank_position,
          'post_id', r.post_id,
          'user_id', r.user_id,
          'username', pr.username,
          'avatar_url', pr.avatar_url,
          'final_score', r.final_score,
          'rating_count', r.rating_count,
          'badge_type', case r.rank_position
            when 1 then 'gold'
            when 2 then 'silver'
            when 3 then 'bronze'
            else null
          end
        )
        order by r.rank_position
      ),
      '[]'::jsonb
    )
    into v_winners
    from public.star_weekly_results r
    join public.profiles pr on pr.id = r.user_id
    where r.contest_id = v_latest.id
      and not public.feed_blocked(v_uid, r.user_id)
      and not public.account_is_hidden(r.user_id)
      and not exists (
        select 1 from public.star_moderation_events e
        where e.post_id = r.post_id
          and e.event_type in ('disqualification', 'manipulation_confirmed')
          and (e.contest_id is null or e.contest_id = v_latest.id)
      );
  end if;

  return jsonb_build_object(
    'enabled', true,
    'contest', case when v_contest.id is null then null else jsonb_build_object(
      'id', v_contest.id,
      'title', v_contest.title,
      'starts_at', v_contest.starts_at,
      'ends_at', v_contest.ends_at,
      'timezone', v_contest.timezone,
      'status', v_contest.status,
      'minimum_ratings', v_contest.minimum_ratings,
      'minimum_account_age_days', v_contest.minimum_account_age_days,
      'minimum_content_age_hours', v_contest.minimum_content_age_hours,
      'winners_count', v_contest.winners_count,
      'gold_coins', v_contest.gold_coins,
      'silver_coins', v_contest.silver_coins,
      'bronze_coins', v_contest.bronze_coins,
      'featured_days', v_contest.featured_days,
      'finalized_at', v_contest.finalized_at
    ) end,
    'entries', v_entries,
    'me', v_me,
    'latest_contest', case when v_latest.id is null then null else jsonb_build_object(
      'id', v_latest.id,
      'title', v_latest.title,
      'starts_at', v_latest.starts_at,
      'ends_at', v_latest.ends_at,
      'timezone', v_latest.timezone,
      'status', v_latest.status,
      'winners_count', v_latest.winners_count,
      'finalized_at', v_latest.finalized_at
    ) end,
    'winners', v_winners
  );
end;
$$;

revoke all on function public.star_public_leaderboard(integer) from public, anon;
grant execute on function public.star_public_leaderboard(integer) to authenticated, service_role;

-- Haftalık servet sıralaması (canlı + arşiv): gizli hesaplar düşer.
create or replace function public.wealth_entries_visible(p_entries jsonb, p_viewer uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(t.e order by t.ord), '[]'::jsonb)
  from jsonb_array_elements(coalesce(p_entries, '[]'::jsonb)) with ordinality as t(e, ord)
  where (
    t.e ->> 'user_id' is null
    -- Anonimleştirilmiş arşiv girdileri (user_id yoksa) filtresiz geçer.
    or t.e ->> 'user_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
    or (
      not public.feed_blocked((t.e ->> 'user_id')::uuid, p_viewer)
      and not public.account_is_hidden((t.e ->> 'user_id')::uuid)
    )
  );
$$;

revoke all on function public.wealth_entries_visible(jsonb, uuid) from public, anon;
grant execute on function public.wealth_entries_visible(jsonb, uuid) to authenticated, service_role;

-- Varlık bilgisi: gizli hesap için satır dönmez.
create or replace function public.get_profile_presence(p_user_id uuid)
returns table (is_online boolean, last_seen_at timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
    case when pp.show_last_seen then up.last_seen_at else null end as last_seen_at
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  left join public.user_presence up on up.user_id = p.id
  where p.id = p_user_id
    and (select auth.uid()) is not null
    and not public.account_is_hidden(p.id)
    and not exists (
      select 1
      from public.blocks b
      where (b.blocker_id = (select auth.uid()) and b.blocked_id = p.id)
         or (b.blocker_id = p.id and b.blocked_id = (select auth.uid()))
    );
$$;

revoke all on function public.get_profile_presence(uuid) from public;
grant execute on function public.get_profile_presence(uuid) to authenticated;

-- Profil kartı medyası: gizli hesabın kartı açılmaz.
create or replace function public.get_profile_card_media(p_user_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_viewer uuid := (select auth.uid());
  v_owner uuid := coalesce(p_user_id, (select auth.uid()));
  v_custom boolean := false;
begin
  if v_viewer is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_owner is null then
    return jsonb_build_object('customized', false, 'items', '[]'::jsonb);
  end if;

  if v_owner <> v_viewer and public.account_is_hidden(v_owner) then
    return jsonb_build_object('customized', false, 'items', '[]'::jsonb);
  end if;

  if v_owner <> v_viewer and public.feed_blocked(v_viewer, v_owner) then
    return jsonb_build_object('customized', false, 'items', '[]'::jsonb);
  end if;

  select coalesce(pp.preview_card_custom, false)
    into v_custom
  from public.profiles_private pp
  where pp.user_id = v_owner;

  if not found then
    return jsonb_build_object('customized', false, 'items', '[]'::jsonb);
  end if;

  return jsonb_build_object(
    'customized', v_custom,
    'items',
    case
      when v_custom then public.profile_card_media_items(v_owner)
      else '[]'::jsonb
    end
  );
end;
$$;

revoke all on function public.get_profile_card_media(uuid) from public, anon;
grant execute on function public.get_profile_card_media(uuid) to authenticated, service_role;

-- Doğrudan tablo okumaları (PostgREST): profil, çağrı, mesaj ve hediye yayını.
drop policy if exists profiles_select_authenticated on public.profiles;
create policy profiles_select_authenticated
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or public.is_admin()
    or (
      not public.i_am_blocked_by(profiles.id)
      and not public.account_is_hidden(profiles.id)
    )
  );

drop policy if exists calls_select_participants on public.calls;
create policy calls_select_participants
  on public.calls for select to authenticated
  using (
    (caller_id = (select auth.uid()) or callee_id = (select auth.uid()))
    and not public.i_am_blocked_by(caller_id)
    and not public.i_am_blocked_by(callee_id)
    and not public.account_is_hidden(caller_id)
    and not public.account_is_hidden(callee_id)
  );

drop policy if exists messages_select_participant on public.messages;
create policy messages_select_participant
  on public.messages for select to authenticated
  using (
    exists (
      select 1 from public.conversation_participants p
      where p.conversation_id = messages.conversation_id
        and p.user_id = (select auth.uid())
    )
    and not public.account_is_hidden(messages.sender_id)
    and not exists (
      select 1 from public.conversation_participants p2
      where p2.conversation_id = messages.conversation_id
        and p2.user_id <> (select auth.uid())
        and public.account_is_hidden(p2.user_id)
    )
  );

drop policy if exists gift_broadcasts_select_authenticated on public.gift_broadcasts;
create policy gift_broadcasts_select_authenticated
  on public.gift_broadcasts for select to authenticated
  using (
    not public.account_is_hidden(sender_id)
    and not public.account_is_hidden(recipient_id)
  );

notify pgrst, 'reload schema';

commit;
