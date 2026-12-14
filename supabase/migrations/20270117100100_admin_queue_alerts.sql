-- Yönetim kuyruğu bildirimleri: KYC, şikâyet ve çekim talepleri.
--
-- Mevcut hesap olayı bildirimleri (kayıt / silme) yalnızca users.view
-- yetkisine sahip yöneticilere gider. Bu göç aynı deseni kuyruğa giren yeni
-- veriler için genelleştirir:
--   * kyc_verifications -> pending      (kyc.view)        /admin/kyc?user_id=…
--   * reports           -> open         (reports.view)    /admin/moderation?report_id=…
--   * withdrawal_requests -> pending    (withdrawals.view) /admin/finance?tab=withdrawals
--
-- Kurallar:
--   * Normal kullanıcıya ASLA yazılmaz; yalnızca aktif, aktif profilli ve
--     ilgili izne sahip yöneticiler alır (süper yönetici her zaman alır).
--   * Bildirim yalnızca yönetici bildirim merkezine 'system' türünde yazılır;
--     data.source = 'admin_alert' ile işaretlenir ve metin alıcının dilinde
--     hazırlanır. Mobilit uygulamadaki "Yeni hareketler" şeridi bu satırları
--     okur ve deep_link ile ilgili kayda gider.
--   * actor_id = olayın öznesi kullanıcıdır; böylece şerit ve bildirim
--     merkezi avatar/kullanıcı adı gösterebilir.
--   * Aynı olay aynı yöneticiye iki kez yazılmaz (dedupe_key).
--   * Bildirim hatası asıl işlemi (KYC gönderimi, şikâyet, çekim talebi)
--     asla geri almaz; tetikleyiciler hatayı yutar.

begin;

-- ---------------------------------------------------------------------------
-- Yardımcı: izne göre yönetici alıcıları
-- ---------------------------------------------------------------------------

create or replace function public.admin_queue_recipients(p_permission text)
returns table (user_id uuid, language text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select am.user_id, pp.language
  from public.admin_members am
  join public.profiles_private pp on pp.user_id = am.user_id
  where am.active
    and pp.status = 'active'
    and (
      am.role = 'super_admin'
      or exists (
        select 1 from public.admin_role_permissions rp
         where rp.role = am.role and rp.permission = p_permission
      )
      or exists (
        select 1 from public.admin_member_permissions mp
         where mp.user_id = am.user_id and mp.permission = p_permission
      )
    );
$$;

revoke all on function public.admin_queue_recipients(text)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Yardımcı: yöneticilere kuyruk olayı bildirimi
-- ---------------------------------------------------------------------------

create or replace function public.notify_admins_queue_event(
  p_event text,
  p_permission text,
  p_title_tr text,
  p_title_en text,
  p_body_tr text,
  p_body_en text,
  p_deep_link text,
  p_entity_type text,
  p_entity_id uuid,
  p_subject_id uuid,
  p_extra jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin record;
  v_title text;
  v_body text;
  v_dedupe text;
begin
  if p_deep_link is null or p_deep_link not like '/admin%' then
    return;
  end if;

  v_dedupe := p_event || ':' || coalesce(p_entity_id::text, p_subject_id::text, '');

  for v_admin in
    select r.user_id, r.language
    from public.admin_queue_recipients(p_permission) r
    order by r.user_id
  loop
    if exists (
      select 1 from public.notifications n
       where n.user_id = v_admin.user_id
         and n.kind = 'system'
         and n.data ->> 'source' = 'admin_alert'
         and n.data ->> 'dedupe_key' = v_dedupe
    ) then
      continue;
    end if;

    if coalesce(v_admin.language, 'tr') = 'tr' then
      v_title := p_title_tr;
      v_body := p_body_tr;
    else
      v_title := p_title_en;
      v_body := p_body_en;
    end if;

    insert into public.notifications (
      user_id, kind, actor_id, entity_type, entity_id, data
    )
    values (
      v_admin.user_id,
      'system',
      p_subject_id,
      p_entity_type,
      p_entity_id,
      jsonb_build_object(
        'source', 'admin_alert',
        'event', p_event,
        'title', v_title,
        'body', v_body,
        'deep_link', p_deep_link,
        'dedupe_key', v_dedupe,
        'user_id', p_subject_id::text,
        'entity_id', p_entity_id::text
      ) || coalesce(p_extra, '{}'::jsonb)
    );

    if exists (
      select 1 from public.push_devices d
       where d.user_id = v_admin.user_id and not d.disabled
    ) then
      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_admin.user_id,
        'admin_alert',
        'admin_alert:' || v_dedupe || ':' || v_admin.user_id::text,
        jsonb_build_object(
          'title', v_title,
          'body', v_body,
          'data', jsonb_build_object(
            'deep_link', p_deep_link,
            'type', 'admin_alert',
            'event', p_event,
            'user_id', p_subject_id::text
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end loop;
end;
$$;

revoke all on function public.notify_admins_queue_event(
  text, text, text, text, text, text, text, text, uuid, uuid, jsonb
) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- KYC başvurusu (pending) tetikleyicisi
-- ---------------------------------------------------------------------------

create or replace function public.notify_admin_kyc_submitted()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_username text;
begin
  if new.status is distinct from 'pending' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'pending' then
    return new;
  end if;

  select pr.username into v_username
  from public.profiles pr
  where pr.id = new.user_id;

  perform public.notify_admins_queue_event(
    'kyc_pending',
    'kyc.view',
    'Kimlik doğrulama başvurusu',
    'Identity verification request',
    '@' || coalesce(v_username, 'Bir kullanıcı') || ' belgelerini gönderdi ve inceleme bekliyor.',
    '@' || coalesce(v_username, 'A user') || ' submitted identity documents and is awaiting review.',
    '/admin/kyc?user_id=' || new.user_id::text,
    'kyc',
    new.user_id,
    new.user_id,
    jsonb_build_object('kyc_status', new.status)
  );

  return new;
exception when others then
  -- Bildirim hatası KYC gönderimini geri almaz.
  return new;
end;
$$;

revoke all on function public.notify_admin_kyc_submitted() from public;

drop trigger if exists kyc_verifications_admin_notice on public.kyc_verifications;
create trigger kyc_verifications_admin_notice
after insert or update of status on public.kyc_verifications
for each row execute function public.notify_admin_kyc_submitted();

-- ---------------------------------------------------------------------------
-- Şikâyet tetikleyicisi
-- ---------------------------------------------------------------------------

create or replace function public.notify_admin_report_created()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reporter text;
  v_reported text;
begin
  select pr.username into v_reporter from public.profiles pr where pr.id = new.reporter_id;
  select pr.username into v_reported from public.profiles pr where pr.id = new.reported_user_id;

  perform public.notify_admins_queue_event(
    'report_created',
    'reports.view',
    'Yeni şikâyet',
    'New report',
    '@' || coalesce(v_reporter, 'Kullanıcı') || ' → @' || coalesce(v_reported, 'Kullanıcı')
      || ' · ' || new.reason::text,
    '@' || coalesce(v_reporter, 'User') || ' → @' || coalesce(v_reported, 'User')
      || ' · ' || new.reason::text,
    '/admin/moderation?report_id=' || new.id::text,
    'report',
    new.id,
    new.reported_user_id,
    jsonb_build_object('reason', new.reason::text, 'report_id', new.id::text)
  );

  return new;
exception when others then
  return new;
end;
$$;

revoke all on function public.notify_admin_report_created() from public;

drop trigger if exists reports_admin_notice on public.reports;
create trigger reports_admin_notice
after insert on public.reports
for each row execute function public.notify_admin_report_created();

-- ---------------------------------------------------------------------------
-- Çekim talebi tetikleyicisi
-- ---------------------------------------------------------------------------

create or replace function public.notify_admin_withdrawal_requested()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_username text;
  v_amount text;
begin
  if new.status is distinct from 'pending' then
    return new;
  end if;

  select pr.username into v_username from public.profiles pr where pr.id = new.user_id;
  v_amount := to_char(new.amount_minor / 100.0, 'FM9999999990.00') || ' ' || new.currency;

  perform public.notify_admins_queue_event(
    'withdrawal_requested',
    'withdrawals.view',
    'Yeni çekim talebi',
    'New withdrawal request',
    '@' || coalesce(v_username, 'Bir kullanıcı') || ' · ' || v_amount || ' çekim talebi oluşturdu.',
    '@' || coalesce(v_username, 'A user') || ' requested a withdrawal of ' || v_amount || '.',
    '/admin/finance?tab=withdrawals',
    'withdrawal',
    new.id,
    new.user_id,
    jsonb_build_object(
      'amount_minor', new.amount_minor,
      'currency', new.currency,
      'withdrawal_status', new.status::text
    )
  );

  return new;
exception when others then
  return new;
end;
$$;

revoke all on function public.notify_admin_withdrawal_requested() from public;

drop trigger if exists withdrawal_requests_admin_notice on public.withdrawal_requests;
create trigger withdrawal_requests_admin_notice
after insert on public.withdrawal_requests
for each row execute function public.notify_admin_withdrawal_requested();

commit;
