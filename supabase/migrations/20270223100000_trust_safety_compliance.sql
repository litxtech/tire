-- Trust & Safety / adult-content compliance altyapısı (2026-12-18)
-- * Politika onay kayıtları ve yeniden onay sorgusu
-- * İçerik yükleme öncesi hak/rıza onayı (feed + özel fotoğraf)
-- * 18+ dışı bildirimler (hesabı olmayan kişiler dahil) için içerik kaldırma kuyruğu
-- * Şikâyet SLA (24 saat) alanları, öncelik ve değişiklik geçmişi
-- Mevcut tablo/fonksiyonların verisini silmez; yalnızca ekleme yapar.

begin;

-- ---------------------------------------------------------------------------
-- 1) Politika onayları (Terms / Privacy / Adult Content vb. yeniden onay)
-- ---------------------------------------------------------------------------
create table if not exists public.legal_policy_acceptances (
  user_id uuid not null references auth.users (id) on delete cascade,
  policy_slug text not null,
  locale text not null default 'en',
  version timestamptz not null,
  accepted_at timestamptz not null default now(),
  primary key (user_id, policy_slug)
);

alter table public.legal_policy_acceptances enable row level security;
revoke all on public.legal_policy_acceptances from public, anon, authenticated;

create or replace function public.accept_legal_policies(p_slugs text[])
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_slug text;
  v_policy public.legal_policies%rowtype;
  v_version timestamptz;
  v_locale text;
  v_accepted jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_slugs is null or array_length(p_slugs, 1) is null or array_length(p_slugs, 1) > 20 then
    raise exception 'invalid_policy_list';
  end if;

  foreach v_slug in array p_slugs loop
    v_slug := lower(btrim(coalesce(v_slug, '')));
    if v_slug !~ '^[a-z0-9][a-z0-9-]{1,63}$' then
      raise exception 'invalid_policy_slug';
    end if;
    select * into v_policy from public.legal_policies p
    where p.slug = v_slug and p.status = 'published';
    if not found then
      raise exception 'policy_not_found';
    end if;
    select coalesce(max(t.updated_at), v_policy.updated_at)
      into v_version
    from public.legal_policy_translations t
    where t.policy_id = v_policy.id;
    select coalesce((
      select t.locale from public.legal_policy_translations t
      where t.policy_id = v_policy.id and t.locale = coalesce(
        nullif(lower(btrim(coalesce(pp.language, ''))), ''), 'en'
      )
    ), 'en') into v_locale
    from (select (select language from public.profiles_private where user_id = v_uid) as language) pp;

    insert into public.legal_policy_acceptances (user_id, policy_slug, locale, version, accepted_at)
    values (v_uid, v_slug, v_locale, v_version, now())
    on conflict (user_id, policy_slug) do update
      set locale = excluded.locale,
          version = excluded.version,
          accepted_at = excluded.accepted_at;

    v_accepted := v_accepted || jsonb_build_array(v_slug);
  end loop;

  return jsonb_build_object('accepted', v_accepted, 'accepted_at', now());
end;
$$;
revoke all on function public.accept_legal_policies(text[]) from public, anon;
grant execute on function public.accept_legal_policies(text[]) to authenticated;

create or replace function public.get_pending_legal_consents()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with required(slug, ord) as (
    values
      ('terms', 1),
      ('privacy', 2),
      ('adult-content', 3),
      ('virtual-coins', 4),
      ('earnings-payout', 5),
      ('complaints-appeals', 6)
  ),
  current_policies as (
    select p.slug,
           r.ord,
           p.updated_at,
           coalesce((
             select max(t.updated_at) from public.legal_policy_translations t
             where t.policy_id = p.id
           ), p.updated_at) as version
    from public.legal_policies p
    join required r on r.slug = p.slug
    where p.status = 'published'
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'slug', c.slug,
      'title', coalesce((
        select t.title from public.legal_policy_translations t
        where t.policy_id = p.id
        order by case when t.locale = 'en' then 0 else 1 end, t.locale
        limit 1
      ), c.slug),
      'version', c.version
    ) order by c.ord
  ), '[]'::jsonb)
  from current_policies c
  join public.legal_policies p on p.slug = c.slug
  where (select auth.uid()) is not null
    and not exists (
      select 1 from public.legal_policy_acceptances a
      where a.user_id = (select auth.uid())
        and a.policy_slug = c.slug
        and a.version >= c.version
    );
$$;
revoke all on function public.get_pending_legal_consents() from public, anon;
grant execute on function public.get_pending_legal_consents() to authenticated;

-- ---------------------------------------------------------------------------
-- 2) İçerik yükleme rıza onayı (yükleme öncesi zorunlu beyan)
-- ---------------------------------------------------------------------------
create table if not exists public.content_consent_acceptances (
  user_id uuid primary key references auth.users (id) on delete cascade,
  version text not null check (char_length(version) between 1 and 32),
  accepted_at timestamptz not null default now()
);

alter table public.content_consent_acceptances enable row level security;
revoke all on public.content_consent_acceptances from public, anon, authenticated;

create or replace function public.accept_content_consent(p_version text default '2026-12-18')
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_version text := coalesce(nullif(btrim(coalesce(p_version, '')), ''), '2026-12-18');
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  insert into public.content_consent_acceptances (user_id, version, accepted_at)
  values (v_uid, v_version, now())
  on conflict (user_id) do update
    set version = excluded.version,
        accepted_at = excluded.accepted_at;
  return jsonb_build_object('version', v_version, 'accepted_at', now());
end;
$$;
revoke all on function public.accept_content_consent(text) from public, anon;
grant execute on function public.accept_content_consent(text) to authenticated;

create or replace function public.content_consent_required_version()
returns text
language sql
immutable
as $$ select '2026-12-18'::text $$;
revoke all on function public.content_consent_required_version() from public, anon, authenticated;

create or replace function public.enforce_content_consent()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  -- Sunucu tarafı (service_role / SQL) işlemleri etkilenmez; yalnızca
  -- kullanıcı oturumuyla yapılan yüklemelerde rıza kaydı aranır.
  if v_uid is null then
    return new;
  end if;
  -- Rıza zorunluluğu, onay ekranını içeren uygulama sürümü yayıldıktan sonra
  -- admin panelden etkinleştirilir (eski istemcilerde yükleme kırılmasın).
  if not coalesce(
    (select fc.enabled from public.feature_controls fc
      where fc.feature_key = 'trust.content_consent_required'),
    false
  ) then
    return new;
  end if;
  if not exists (
    select 1 from public.content_consent_acceptances c
    where c.user_id = v_uid
      and c.version >= '2026-12-18'
  ) then
    raise exception 'content_consent_required' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_content_consent() from public, anon, authenticated;

insert into public.feature_controls (feature_key, enabled)
values ('trust.content_consent_required', false)
on conflict (feature_key) do nothing;

drop trigger if exists feed_posts_content_consent on public.feed_posts;
create trigger feed_posts_content_consent
before insert on public.feed_posts
for each row execute function public.enforce_content_consent();

drop trigger if exists private_photos_content_consent on public.private_photos;
create trigger private_photos_content_consent
before insert on public.private_photos
for each row execute function public.enforce_content_consent();

-- ---------------------------------------------------------------------------
-- 3) Şikâyet SLA + değişiklik geçmişi
-- ---------------------------------------------------------------------------
alter table public.reports
  add column if not exists priority text not null default 'normal',
  add column if not exists due_at timestamptz,
  add column if not exists first_response_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'reports_priority_check'
  ) then
    alter table public.reports
      add constraint reports_priority_check
      check (priority in ('normal', 'high', 'critical'));
  end if;
end;
$$;

update public.reports
   set due_at = coalesce(due_at, created_at + interval '24 hours'),
       priority = case
         when reason::text in ('child_safety', 'minor_suspicion') and priority = 'normal' then 'critical'
         when reason::text in ('non_consensual', 'threats', 'fraud') and priority = 'normal' then 'high'
         else priority
       end
 where due_at is null
    or priority = 'normal';

create table if not exists public.report_events (
  id bigserial primary key,
  report_id uuid not null references public.reports (id) on delete cascade,
  event_type text not null,
  actor_id uuid,
  old_status text,
  new_status text,
  old_priority text,
  new_priority text,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists report_events_report_idx
  on public.report_events (report_id, created_at desc);

alter table public.report_events enable row level security;
revoke all on public.report_events from public, anon, authenticated;

create or replace function public.reports_sla_touch()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    if new.priority is null or new.priority = 'normal' then
      new.priority := case
        when new.reason::text in ('child_safety', 'minor_suspicion') then 'critical'
        when new.reason::text in ('non_consensual', 'threats', 'fraud') then 'high'
        else 'normal'
      end;
    end if;
    new.due_at := coalesce(new.due_at, now() + case when new.priority = 'critical' then interval '4 hours' else interval '24 hours' end);
    return new;
  end if;

  -- Durum ilk kez değiştiğinde ilk müdahale zamanı; kapanışta çözüm zamanı
  -- (resolved_at kolonunun mevcut kullanımı korunur).
  if new.status is distinct from old.status then
    if old.status = 'open' and new.status in ('reviewing', 'resolved', 'dismissed') then
      new.first_response_at := coalesce(new.first_response_at, now());
    end if;
    if new.status in ('resolved', 'dismissed') then
      new.resolved_at := coalesce(new.resolved_at, now());
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.reports_sla_touch() from public, anon, authenticated;

drop trigger if exists reports_sla_touch on public.reports;
create trigger reports_sla_touch
before insert or update on public.reports
for each row execute function public.reports_sla_touch();

create or replace function public.reports_event_log()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.report_events (report_id, event_type, actor_id, new_status, new_priority)
    values (new.id, 'created', (select auth.uid()), new.status::text, new.priority);
  elsif tg_op = 'UPDATE' then
    if new.status is distinct from old.status then
      insert into public.report_events (report_id, event_type, actor_id, old_status, new_status, note)
      values (new.id, 'status_changed', (select auth.uid()), old.status::text, new.status::text,
              coalesce(new.resolution, new.admin_note));
    end if;
    if new.priority is distinct from old.priority then
      insert into public.report_events (report_id, event_type, actor_id, old_priority, new_priority)
      values (new.id, 'priority_changed', (select auth.uid()), old.priority, new.priority);
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.reports_event_log() from public, anon, authenticated;

drop trigger if exists reports_event_log on public.reports;
create trigger reports_event_log
after insert or update on public.reports
for each row execute function public.reports_event_log();

-- Yönetici paneli için SLA özeti (geciken / yaklaşan / kritik açık şikâyetler)
create or replace function public.admin_report_sla_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_result jsonb;
begin
  perform public.admin_require('reports.view');
  select jsonb_build_object(
    'open_total', count(*) filter (where status in ('open', 'reviewing')),
    'overdue', count(*) filter (where status in ('open', 'reviewing') and due_at < now()),
    'due_soon', count(*) filter (where status in ('open', 'reviewing') and due_at >= now() and due_at < now() + interval '4 hours'),
    'critical_open', count(*) filter (where status in ('open', 'reviewing') and priority = 'critical'),
    'due_rows', coalesce(jsonb_agg(jsonb_build_object(
      'report_id', id,
      'status', status,
      'reason', reason,
      'priority', priority,
      'due_at', due_at,
      'overdue', due_at < now()
    ) order by due_at) filter (where status in ('open', 'reviewing') and due_at <= now() + interval '12 hours'), '[]'::jsonb)
  ) into v_result
  from public.reports;
  return v_result;
end;
$$;
revoke all on function public.admin_report_sla_overview() from public, anon;
grant execute on function public.admin_report_sla_overview() to authenticated;

-- ---------------------------------------------------------------------------
-- 4) İçerik kaldırma / rıza ihlali talepleri (hesabı olmayanlar dahil)
-- ---------------------------------------------------------------------------
create table if not exists public.content_takedown_requests (
  id uuid primary key default gen_random_uuid(),
  requester_user_id uuid references auth.users (id) on delete set null,
  requester_name text not null check (char_length(btrim(requester_name)) between 2 and 120),
  requester_email text not null check (char_length(requester_email) between 5 and 200),
  relationship text not null default 'content_subject'
    check (relationship in ('content_subject', 'authorized_representative', 'witness', 'other')),
  content_type text not null
    check (content_type in ('feed_post', 'private_photo', 'profile', 'call', 'message', 'other')),
  content_url text,
  reported_username text,
  reason_category text not null
    check (reason_category in ('non_consensual', 'minor_safety', 'trafficking', 'impersonation', 'harassment', 'copyright', 'other')),
  details text not null check (char_length(btrim(details)) between 10 and 4000),
  evidence_url text,
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'rejected')),
  priority text not null default 'normal' check (priority in ('normal', 'high', 'critical')),
  created_at timestamptz not null default now(),
  due_at timestamptz not null default now() + interval '24 hours',
  first_response_at timestamptz,
  resolved_at timestamptz,
  handled_by uuid,
  resolution_note text,
  admin_note text,
  check (content_url is not null or reported_username is not null or char_length(details) >= 10)
);

create index if not exists content_takedown_requests_status_idx
  on public.content_takedown_requests (status, created_at desc);
create index if not exists content_takedown_requests_email_idx
  on public.content_takedown_requests (lower(requester_email), created_at desc);

alter table public.content_takedown_requests enable row level security;
revoke all on public.content_takedown_requests from public, anon, authenticated;

create or replace function public.submit_takedown_request(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := btrim(coalesce(p_payload ->> 'requester_name', ''));
  v_email text := lower(btrim(coalesce(p_payload ->> 'requester_email', '')));
  v_relationship text := coalesce(nullif(btrim(coalesce(p_payload ->> 'relationship', '')), ''), 'content_subject');
  v_content_type text := coalesce(nullif(btrim(coalesce(p_payload ->> 'content_type', '')), ''), 'other');
  v_content_url text := nullif(btrim(coalesce(p_payload ->> 'content_url', '')), '');
  v_username text := nullif(lower(ltrim(btrim(coalesce(p_payload ->> 'reported_username', '')), '@')), '');
  v_category text := coalesce(nullif(btrim(coalesce(p_payload ->> 'reason_category', '')), ''), 'other');
  v_details text := btrim(coalesce(p_payload ->> 'details', ''));
  v_evidence text := nullif(btrim(coalesce(p_payload ->> 'evidence_url', '')), '');
  v_priority text := case
    when v_category in ('minor_safety', 'non_consensual', 'trafficking') then 'critical'
    when v_category in ('impersonation', 'harassment') then 'high'
    else 'normal'
  end;
  v_recent integer;
  v_existing uuid;
  v_id uuid;
begin
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'invalid_name';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 200 then
    raise exception 'invalid_email';
  end if;
  if v_relationship not in ('content_subject', 'authorized_representative', 'witness', 'other') then
    raise exception 'invalid_relationship';
  end if;
  if v_content_type not in ('feed_post', 'private_photo', 'profile', 'call', 'message', 'other') then
    raise exception 'invalid_content_type';
  end if;
  if v_category not in ('non_consensual', 'minor_safety', 'trafficking', 'impersonation', 'harassment', 'copyright', 'other') then
    raise exception 'invalid_reason_category';
  end if;
  if char_length(v_details) < 10 or char_length(v_details) > 4000 then
    raise exception 'invalid_details';
  end if;
  if v_content_url is not null and (char_length(v_content_url) > 1000 or v_content_url !~ '^https?://') then
    raise exception 'invalid_content_url';
  end if;
  if v_evidence is not null and (char_length(v_evidence) > 1000 or v_evidence !~ '^https?://') then
    raise exception 'invalid_evidence_url';
  end if;
  if v_username is not null and v_username !~ '^[a-z0-9_]{3,20}$' then
    raise exception 'invalid_username';
  end if;
  if v_content_url is null and v_username is null then
    raise exception 'content_reference_required';
  end if;

  -- Aynı e-posta + aynı içerik için 24 saat içinde açık talep varsa tekrar kayıt açma.
  select id into v_existing
  from public.content_takedown_requests r
  where lower(r.requester_email) = v_email
    and r.created_at > now() - interval '24 hours'
    and r.status in ('open', 'reviewing')
    and (
      (v_content_url is not null and r.content_url = v_content_url)
      or (v_content_url is null and r.reported_username = v_username)
    )
  limit 1;
  if v_existing is not null then
    return jsonb_build_object('id', v_existing, 'duplicate', true, 'due_at', (
      select due_at from public.content_takedown_requests where id = v_existing
    ));
  end if;

  select count(*) into v_recent
  from public.content_takedown_requests
  where lower(requester_email) = v_email
    and created_at > now() - interval '24 hours';
  if v_recent >= 5 then
    raise exception 'rate_limited';
  end if;

  insert into public.content_takedown_requests (
    requester_user_id, requester_name, requester_email, relationship,
    content_type, content_url, reported_username, reason_category,
    details, evidence_url, priority, due_at
  )
  values (
    v_uid, v_name, v_email, v_relationship,
    v_content_type, v_content_url, v_username, v_category,
    v_details, v_evidence, v_priority,
    now() + case when v_priority = 'critical' then interval '4 hours' else interval '24 hours' end
  )
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'duplicate', false, 'priority', v_priority,
    'due_at', (select due_at from public.content_takedown_requests where id = v_id));
end;
$$;
revoke all on function public.submit_takedown_request(jsonb) from public;
grant execute on function public.submit_takedown_request(jsonb) to anon, authenticated, service_role;

create or replace function public.get_my_takedown_requests()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id,
    'status', r.status,
    'reason_category', r.reason_category,
    'content_type', r.content_type,
    'created_at', r.created_at,
    'due_at', r.due_at,
    'resolved_at', r.resolved_at,
    'resolution_note', r.resolution_note
  ) order by r.created_at desc), '[]'::jsonb)
  from public.content_takedown_requests r
  where (select auth.uid()) is not null
    and r.requester_user_id = (select auth.uid());
$$;
revoke all on function public.get_my_takedown_requests() from public, anon;
grant execute on function public.get_my_takedown_requests() to authenticated;

create or replace function public.admin_list_takedown_requests(
  p_status text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_status text := nullif(btrim(coalesce(p_status, '')), '');
  v_items jsonb;
  v_total integer;
begin
  perform public.admin_require('reports.view');
  if v_status is not null and v_status not in ('open', 'reviewing', 'resolved', 'rejected') then
    raise exception 'invalid_status';
  end if;
  select count(*) into v_total
  from public.content_takedown_requests r
  where v_status is null or r.status = v_status;

  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb)
  into v_items
  from (
    select r.id, r.requester_user_id, r.requester_name, r.requester_email, r.relationship,
           r.content_type, r.content_url, r.reported_username, r.reason_category,
           r.details, r.evidence_url, r.status, r.priority, r.created_at, r.due_at,
           r.first_response_at, r.resolved_at, r.handled_by, r.resolution_note, r.admin_note,
           pr.username as handled_by_username
    from public.content_takedown_requests r
    left join public.profiles pr on pr.id = r.handled_by
    where v_status is null or r.status = v_status
    order by case r.priority when 'critical' then 0 when 'high' then 1 else 2 end,
             r.due_at asc, r.created_at desc
    limit v_limit offset v_offset
  ) x;

  return jsonb_build_object('items', v_items, 'total', v_total, 'limit', v_limit, 'offset', v_offset);
end;
$$;
revoke all on function public.admin_list_takedown_requests(text, integer, integer) from public, anon;
grant execute on function public.admin_list_takedown_requests(text, integer, integer) to authenticated;

create or replace function public.admin_decide_takedown_request(
  p_id uuid,
  p_status text,
  p_resolution_note text default null,
  p_admin_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row public.content_takedown_requests;
  v_note text := nullif(btrim(coalesce(p_resolution_note, '')), '');
  v_admin_note text := nullif(btrim(coalesce(p_admin_note, '')), '');
begin
  perform public.admin_require('reports.manage');
  if p_status not in ('reviewing', 'resolved', 'rejected') then
    raise exception 'invalid_status';
  end if;
  select * into v_row from public.content_takedown_requests where id = p_id for update;
  if not found then
    raise exception 'request_not_found';
  end if;
  if p_status in ('resolved', 'rejected') and (v_note is null or char_length(v_note) < 3) then
    raise exception 'resolution_required';
  end if;
  if v_row.status in ('resolved', 'rejected') and p_status <> v_row.status then
    raise exception 'request_already_closed';
  end if;

  update public.content_takedown_requests
     set status = p_status,
         first_response_at = coalesce(first_response_at, now()),
         resolved_at = case when p_status in ('resolved', 'rejected') then now() else null end,
         handled_by = (select auth.uid()),
         resolution_note = coalesce(v_note, resolution_note),
         admin_note = coalesce(v_admin_note, admin_note)
   where id = p_id;

  perform public.admin_log(
    'takedown.' || p_status,
    'content_takedown_requests',
    p_id::text,
    to_jsonb(v_row),
    jsonb_build_object('status', p_status, 'resolution_note', v_note, 'admin_note', v_admin_note),
    coalesce(v_note, v_admin_note)
  );

  return jsonb_build_object('id', p_id, 'status', p_status);
end;
$$;
revoke all on function public.admin_decide_takedown_request(uuid, text, text, text) from public, anon;
grant execute on function public.admin_decide_takedown_request(uuid, text, text, text) to authenticated;

-- admin_list_reports: SLA alanlarını (priority, due_at, first_response_at) döndür ve kritik/öncelikli sırala.
CREATE OR REPLACE FUNCTION public.admin_list_reports(p_status text DEFAULT NULL::text, p_reason text DEFAULT NULL::text, p_search text DEFAULT NULL::text, p_from timestamp with time zone DEFAULT NULL::timestamp with time zone, p_to timestamp with time zone DEFAULT NULL::timestamp with time zone, p_limit integer DEFAULT 25, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_total bigint;
  v_rows jsonb;
begin
  perform public.admin_require('reports.view');

  select count(*)
  into v_total
  from public.reports r
  join public.profiles rp on rp.id = r.reporter_id
  join public.profiles tp on tp.id = r.reported_user_id
  where (nullif(p_status, '') is null or r.status = p_status::public.report_status)
    and (nullif(p_reason, '') is null or r.reason = p_reason::public.report_reason)
    and (v_search is null
         or r.id::text ilike '%' || v_search || '%'
         or rp.username ilike '%' || v_search || '%'
         or tp.username ilike '%' || v_search || '%')
    and (p_from is null or r.created_at >= p_from)
    and (p_to is null or r.created_at <= p_to);

  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select
      r.id, r.status, r.reason, r.details, r.created_at, r.updated_at,
      r.priority, r.due_at, r.first_response_at,
      r.reporter_id, rp.username as reporter_username,
      r.reported_user_id, tp.username as reported_username,
      r.admin_note, r.resolution, r.handled_by, r.resolved_at,
      r.content_type, r.content_id,
      case
        when r.content_type = 'feed_post' then (
          select fp.status::text from public.feed_posts fp where fp.id = r.content_id
        )
        when r.content_type = 'feed_comment' then (
          case
            when exists (select 1 from public.feed_comments fc where fc.id = r.content_id)
              then 'visible'
            else 'deleted'
          end
        )
        when r.content_type = 'private_photo' then (
          select ph.status from public.private_photos ph where ph.id = r.content_id
        )
      end as content_status,
      case
        when r.content_type = 'feed_post' then (
          select left(coalesce(fp.caption, ''), 140) from public.feed_posts fp where fp.id = r.content_id
        )
        when r.content_type = 'feed_comment' then (
          select left(fc.body, 140) from public.feed_comments fc where fc.id = r.content_id
        )
        when r.content_type = 'private_photo' then (
          select coalesce(nullif(left(coalesce(ph.caption, ''), 140), ''), 'Özel Fotoğraf')
          from public.private_photos ph where ph.id = r.content_id
        )
      end as content_preview,
      (select p.username from public.profiles p where p.id = r.handled_by) as handled_by_username
    from public.reports r
    join public.profiles rp on rp.id = r.reporter_id
    join public.profiles tp on tp.id = r.reported_user_id
    where (nullif(p_status, '') is null or r.status = p_status::public.report_status)
      and (nullif(p_reason, '') is null or r.reason = p_reason::public.report_reason)
      and (v_search is null
           or r.id::text ilike '%' || v_search || '%'
           or rp.username ilike '%' || v_search || '%'
           or tp.username ilike '%' || v_search || '%')
      and (p_from is null or r.created_at >= p_from)
      and (p_to is null or r.created_at <= p_to)
    order by case r.priority when 'critical' then 0 when 'high' then 1 else 2 end, r.created_at desc
    limit v_limit offset v_offset
  ) t;

  return jsonb_build_object('total', v_total, 'limit', v_limit, 'offset', v_offset, 'rows', v_rows);
end;
$function$;


grant execute on function public.admin_list_reports(text,text,text,timestamptz,timestamptz,integer,integer) to authenticated;

notify pgrst, 'reload schema';

commit;
