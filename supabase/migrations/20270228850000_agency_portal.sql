-- 20270228850000_agency_portal.sql
-- Ajans Portalı (web + uygulama) — iletişim / destek talepleri.
--
-- Ek-yönlü (additive) göç: yeni bir tablo ve RPC'ler ekler; mevcut ajans
-- tablolarına, komisyon planlarına, oranlara, defterlere ve RLS politikalarına
-- dokunmaz.
--
-- Kimlik doğrulama notu: Ajans paneli e-posta + şifre girişini ve e-posta OTP
-- doğrulamasını Supabase Auth üzerinden yürütür (uygulamayla aynı auth.users).
-- Ajans üyeliği `auth.uid()` ile mevcut `agency_*` RPC'lerinde çözülür; bu göç
-- ikinci bir kimlik veya ajans sistemi kurmaz. Yalnızca "Bize Ulaşın"
-- taleplerini saklar ve yönetim tarafına bildirir.
--
-- Tablo istemciye kapalıdır (RLS açık, politika yok; yalnızca service_role).
-- Tüm okuma/yazma SECURITY DEFINER RPC'lerle yapılır.

create table if not exists public.agency_contact_requests (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid references public.agencies (id) on delete set null,
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null default 'general'
    check (category in ('general', 'bank', 'payout', 'verification', 'technical')),
  subject text not null check (char_length(btrim(subject)) between 3 and 120),
  message text not null check (char_length(btrim(message)) between 10 and 2000),
  contact_email text,
  source text not null default 'web' check (source in ('web', 'app')),
  status text not null default 'new'
    check (status in ('new', 'in_progress', 'resolved', 'closed')),
  admin_note text check (admin_note is null or char_length(admin_note) <= 1000),
  resolved_by uuid references auth.users (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists agency_contact_requests_agency_idx
  on public.agency_contact_requests (agency_id, created_at desc);
create index if not exists agency_contact_requests_user_idx
  on public.agency_contact_requests (user_id, created_at desc);
create index if not exists agency_contact_requests_status_idx
  on public.agency_contact_requests (status, created_at desc);

drop trigger if exists agency_contact_requests_set_updated_at on public.agency_contact_requests;
create trigger agency_contact_requests_set_updated_at
before update on public.agency_contact_requests
for each row execute function public.set_updated_at();

alter table public.agency_contact_requests enable row level security;
revoke all on public.agency_contact_requests from public, anon, authenticated;
grant select, insert, update, delete on public.agency_contact_requests to service_role;

-- ---------------------------------------------------------------------------
-- 1) JSON görünümü (iç yardımcı; istemciye doğrudan açılmaz)
-- ---------------------------------------------------------------------------
create or replace function public.agency_contact_request_json(
  p_row public.agency_contact_requests,
  p_admin boolean default false
)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'id', p_row.id,
    'agency_id', p_row.agency_id,
    'agency_name', (select a.name from public.agencies a where a.id = p_row.agency_id),
    'category', p_row.category,
    'subject', p_row.subject,
    'message', p_row.message,
    'status', p_row.status,
    'source', p_row.source,
    'created_at', p_row.created_at,
    'updated_at', p_row.updated_at,
    'resolved_at', p_row.resolved_at,
    'admin_note', case when p_admin then p_row.admin_note else null end,
    'requester_email', case when p_admin
      then (select u.email from auth.users u where u.id = p_row.user_id) else p_row.contact_email end,
    'requester_username', case when p_admin
      then (select pr.username from public.profiles pr where pr.id = p_row.user_id) else null end
  );
$$;

revoke all on function public.agency_contact_request_json(public.agency_contact_requests, boolean) from public;
revoke all on function public.agency_contact_request_json(public.agency_contact_requests, boolean) from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) Talep oluşturma (uygulama + web ortak)
-- ---------------------------------------------------------------------------
create or replace function public.agency_contact_request_submit(
  p_agency_id uuid default null,
  p_category text default 'general',
  p_subject text default '',
  p_message text default '',
  p_source text default 'web'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_account public.account_status;
  v_category text := lower(btrim(coalesce(p_category, 'general')));
  v_subject text := btrim(coalesce(p_subject, ''));
  v_message text := btrim(coalesce(p_message, ''));
  v_source text := lower(btrim(coalesce(p_source, 'web')));
  v_email text;
  v_recent integer;
  v_row public.agency_contact_requests;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select pp.status into v_account from public.profiles_private pp where pp.user_id = v_uid;
  if v_account is distinct from 'active' then
    raise exception 'account_not_active' using errcode = '42501';
  end if;

  if p_agency_id is not null then
    perform public.agency_require_member(
      p_agency_id,
      array['owner', 'admin', 'manager', 'representative', 'finance', 'viewer']
    );
  end if;

  if v_category not in ('general', 'bank', 'payout', 'verification', 'technical') then
    raise exception 'invalid_category' using errcode = '22023';
  end if;
  if char_length(v_subject) < 3 or char_length(v_subject) > 120 then
    raise exception 'invalid_subject' using errcode = '22023';
  end if;
  if char_length(v_message) < 10 or char_length(v_message) > 2000 then
    raise exception 'invalid_message' using errcode = '22023';
  end if;
  if v_source not in ('web', 'app') then
    v_source := 'web';
  end if;

  -- Kullanıcı başına 24 saatte en fazla 10 talep (kötüye kullanım / spam sınırı).
  select count(*)::integer into v_recent
  from public.agency_contact_requests r
  where r.user_id = v_uid
    and r.created_at > now() - interval '24 hours';
  if v_recent >= 10 then
    raise exception 'contact_rate_limited' using errcode = '54000';
  end if;

  select u.email into v_email from auth.users u where u.id = v_uid;

  insert into public.agency_contact_requests (
    agency_id, user_id, category, subject, message, contact_email, source
  )
  values (
    p_agency_id, v_uid, v_category, v_subject, v_message, v_email, v_source
  )
  returning * into v_row;

  if p_agency_id is not null then
    perform public.agency_audit(
      p_agency_id, 'contact_request_created', 'agency_contact_requests', v_row.id::text,
      null, jsonb_build_object('category', v_category), null, v_uid
    );
  end if;

  perform public.agency_notify_admins(
    p_agency_id, 'agency_contact_request',
    'Yeni ajans iletişim talebi',
    left(v_subject || ' — ' || v_message, 500),
    jsonb_build_object('request_id', v_row.id, 'category', v_category, 'agency_id', p_agency_id)
  );

  perform public.agency_notify(
    v_uid, p_agency_id, 'contact_request_received',
    'Talebiniz alındı',
    'Ekibimiz talebinizi inceleyip sizinle iletişime geçecek.',
    jsonb_build_object('request_id', v_row.id, 'category', v_category),
    'agency:contact:' || v_row.id::text
  );

  return public.agency_contact_request_json(v_row, false)
    || jsonb_build_object('contact_email', v_email);
end;
$$;

revoke all on function public.agency_contact_request_submit(uuid, text, text, text, text) from public;
revoke all on function public.agency_contact_request_submit(uuid, text, text, text, text) from anon;
grant execute on function public.agency_contact_request_submit(uuid, text, text, text, text) to authenticated;
grant execute on function public.agency_contact_request_submit(uuid, text, text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 3) Talep listesi: ajans kapsamı (üyeler) veya kullanıcının kendi talepleri
-- ---------------------------------------------------------------------------
create or replace function public.agency_contact_requests(p_agency_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_scope uuid := p_agency_id;
  v_rows jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if v_scope is not null then
    perform public.agency_require_member(
      v_scope,
      array['owner', 'admin', 'manager', 'representative', 'finance', 'viewer']
    );
  end if;

  select coalesce(jsonb_agg(
    public.agency_contact_request_json(r, false) order by r.created_at desc
  ), '[]'::jsonb)
  into v_rows
  from (
    select *
    from public.agency_contact_requests r
    where (v_scope is not null and r.agency_id = v_scope)
       or (v_scope is null and r.user_id = v_uid)
    order by r.created_at desc
    limit 100
  ) r;

  return jsonb_build_object(
    'rows', v_rows,
    'total', jsonb_array_length(v_rows)
  );
end;
$$;

revoke all on function public.agency_contact_requests(uuid) from public;
revoke all on function public.agency_contact_requests(uuid) from anon;
grant execute on function public.agency_contact_requests(uuid) to authenticated;
grant execute on function public.agency_contact_requests(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 4) Yönetim: talep listesi
-- ---------------------------------------------------------------------------
create or replace function public.admin_agency_contact_requests(
  p_status text default null,
  p_agency_id uuid default null,
  p_search text default null,
  p_limit integer default 30,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_status text := nullif(lower(btrim(coalesce(p_status, ''))), '');
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 30), 100));
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_rows jsonb;
  v_total integer;
begin
  perform public.admin_require('agencies.view');

  if v_status = 'all' then
    v_status := null;
  end if;
  if v_status is not null and v_status not in ('new', 'in_progress', 'resolved', 'closed') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;

  with filtered as (
    select
      r.*,
      coalesce(a.name, '') as agency_name,
      coalesce(pr.username, '') as requester_username,
      coalesce(u.email, '') as requester_email
    from public.agency_contact_requests r
    left join public.agencies a on a.id = r.agency_id
    left join public.profiles pr on pr.id = r.user_id
    left join auth.users u on u.id = r.user_id
    where (v_status is null or r.status = v_status)
      and (p_agency_id is null or r.agency_id = p_agency_id)
      and (
        v_search is null
        or r.subject ilike '%' || v_search || '%'
        or r.message ilike '%' || v_search || '%'
        or coalesce(u.email, '') ilike '%' || v_search || '%'
        or coalesce(a.name, '') ilike '%' || v_search || '%'
      )
  ),
  counted as (
    select count(*)::integer as total from filtered
  ),
  page as (
    select *
    from filtered
    order by created_at desc
    limit v_limit offset v_offset
  )
  select
    (select total from counted),
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pg.id,
        'agency_id', pg.agency_id,
        'agency_name', nullif(pg.agency_name, ''),
        'user_id', pg.user_id,
        'requester_username', nullif(pg.requester_username, ''),
        'requester_email', nullif(pg.requester_email, ''),
        'category', pg.category,
        'subject', pg.subject,
        'message', pg.message,
        'source', pg.source,
        'status', pg.status,
        'admin_note', pg.admin_note,
        'resolved_at', pg.resolved_at,
        'created_at', pg.created_at,
        'updated_at', pg.updated_at
      ) order by pg.created_at desc)
      from page pg
    ), '[]'::jsonb)
  into v_total, v_rows;

  return jsonb_build_object('rows', v_rows, 'total', v_total, 'limit', v_limit, 'offset', v_offset);
end;
$$;

revoke all on function public.admin_agency_contact_requests(text, uuid, text, integer, integer) from public;
revoke all on function public.admin_agency_contact_requests(text, uuid, text, integer, integer) from anon;
grant execute on function public.admin_agency_contact_requests(text, uuid, text, integer, integer) to authenticated;
grant execute on function public.admin_agency_contact_requests(text, uuid, text, integer, integer) to service_role;

-- ---------------------------------------------------------------------------
-- 5) Yönetim: talep durumu / notu güncelleme
-- ---------------------------------------------------------------------------
create or replace function public.admin_agency_contact_request_update(
  p_request_id uuid,
  p_status text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.agency_contact_requests;
  v_before jsonb;
  v_status text := lower(btrim(coalesce(p_status, '')));
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 1000), '');
begin
  perform public.admin_require('agencies.manage');

  if v_status not in ('new', 'in_progress', 'resolved', 'closed') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;

  select * into v_row
  from public.agency_contact_requests
  where id = p_request_id
  for update;
  if not found then
    raise exception 'contact_request_not_found' using errcode = 'P0002';
  end if;

  v_before := jsonb_build_object('status', v_row.status, 'admin_note', v_row.admin_note);

  update public.agency_contact_requests
  set status = v_status,
      admin_note = coalesce(v_note, admin_note),
      resolved_by = case when v_status in ('resolved', 'closed') then (select auth.uid()) else null end,
      resolved_at = case when v_status in ('resolved', 'closed') then now() else null end
  where id = p_request_id
  returning * into v_row;

  perform public.admin_log(
    'agency_contact_request_updated', 'agency_contact_requests', v_row.id::text,
    v_before,
    jsonb_build_object('status', v_row.status, 'admin_note', v_row.admin_note),
    left(v_note, 500)
  );

  perform public.agency_notify(
    v_row.user_id, v_row.agency_id, 'contact_request_updated',
    'Destek talebiniz güncellendi',
    case v_row.status
      when 'in_progress' then 'Talebiniz ekibimiz tarafından inceleniyor.'
      when 'resolved' then 'Talebiniz çözüme kavuşturuldu.'
      when 'closed' then 'Talebiniz kapatıldı.'
      else 'Talebiniz yeniden açıldı.'
    end,
    jsonb_build_object('request_id', v_row.id, 'status', v_row.status),
    'agency:contact-status:' || v_row.id::text || ':' || v_row.status
  );

  return public.agency_contact_request_json(v_row, true);
end;
$$;

revoke all on function public.admin_agency_contact_request_update(uuid, text, text) from public;
revoke all on function public.admin_agency_contact_request_update(uuid, text, text) from anon;
grant execute on function public.admin_agency_contact_request_update(uuid, text, text) to authenticated;
grant execute on function public.admin_agency_contact_request_update(uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 6) Göç kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228850000', 'agency_portal')
on conflict (version) do update set name = excluded.name;
