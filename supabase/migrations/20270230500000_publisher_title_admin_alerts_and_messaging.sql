-- ---------------------------------------------------------------------------
-- Sigo yayıncıları: onaylı yayıncıya "Yayıncı" unvanı, yeni başvuru yönetici
-- uyarısı, yönetici kuyruk sayaçları ve yayıncılara özel mesaj gönderimi.
--
-- İstek (2026-12-26): "yayıncı olmak istiyorum, başvuruları admin paneline
-- gelmiyor, kabul edilen yayıncı unvanı alır, yayıncılar için özel mesajlar
-- admin panelinden atılır".
--
-- Tespit:
--   • Başvuru kuyruğu (admin_publishers) ve panel sayfası canlıda çalışıyordu
--     ancak publisher_apply yalnızca kullanıcıya dönüş yapıyor, yöneticilere
--     admin_alert (zil) bildirimi üretmiyordu. AdminAlertBell yalnızca
--     data.source='admin_alert' olaylarını gösterdiği için yeni başvuru
--     yöneticiye hiç haber verilmiyordu.
--   • profiles üzerinde yayıncı unvanı taşıyan bir alan yoktu.
--   • Resmî hesap toplu mesaj kitlesi yalnızca tüm/filtreli/seçili idi;
--     onaylı yayıncı kitlesi ve tekil yayıncı mesajı yoktu.
--
-- Değişiklikler:
--   1) profiles.is_publisher (public read) + publisher_applications durum
--      tetikleyicisiyle senkron; onay → true, yayıncılık sonlandırma → false.
--   2) Başvuru 'submitted' olduğunda notify_admins_queue_event ile zil uyarısı
--      (publishers.view izni; deep_link /admin/publishers?user_id=…).
--      Mevcut bekleyen başvurular için bir kez geriye dönük uyarı.
--   3) admin_publisher_counts(): panel/sidebar sayaçları.
--   4) official_broadcast_audience: 'publishers' kitlesi = yalnızca onaylı
--      Sigo yayıncıları. official_broadcasts.audience CHECK genişletilir.
--   5) admin_publisher_message(): tek onaylı yayıncıya @sigo hesabından özel
--      mesaj (official_deliver; yanıt Destek gelen kutusuna düşer).
--   6) Resmî hesap toplu mesaj paneli 'publishers' kitlesini destekler.
--
-- Canlı tanımlar okunarak yazıldı (2026-12-26): official_broadcast_audience,
-- admin_official_broadcast_create, admin_has_permission, admin_require,
-- admin_queue_recipients, notify_admins_queue_event.
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- 1) Yayıncı unvanı bayrağı
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists is_publisher boolean not null default false;

comment on column public.profiles.is_publisher is
  'Sigo yayıncılığı başvurusu onaylandı mı? Onaylı yayıncılara "Yayıncı" unvanı gösterilir.';

-- Uygulama herkese açık profili doğrudan profiles tablosundan okur; yeni kolon
-- için sütun düzeyi SELECT yetkisi gerekir (diğer rozet kolonlarındaki kalıp).
grant select (is_publisher) on public.profiles to authenticated;

create or replace function public.sync_profile_publisher_title()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := new.user_id;
  v_approved boolean;
begin
  select exists (
    select 1
      from public.publisher_applications pa
     where pa.user_id = v_uid
       and pa.status = 'approved'
  ) into v_approved;

  update public.profiles p
     set is_publisher = coalesce(v_approved, false)
   where p.id = v_uid
     and p.is_publisher is distinct from coalesce(v_approved, false);

  return new;
end;
$$;

revoke all on function public.sync_profile_publisher_title() from public, anon, authenticated;

drop trigger if exists publisher_applications_sync_title on public.publisher_applications;
create trigger publisher_applications_sync_title
after insert or update of status on public.publisher_applications
for each row execute function public.sync_profile_publisher_title();

-- Mevcut kayıtlar için tek seferlik hizalama (onaylı yayıncılar unvanını alsın,
-- onaylı olmayanlarda bayrak kapalı kalsın).
update public.profiles p
   set is_publisher = coalesce((
     select exists (
       select 1 from public.publisher_applications pa
        where pa.user_id = p.id and pa.status = 'approved'
     )
   ), false)
 where p.is_publisher is distinct from coalesce((
     select exists (
       select 1 from public.publisher_applications pa
        where pa.user_id = p.id and pa.status = 'approved'
     )
   ), false);

-- ---------------------------------------------------------------------------
-- 2) Yeni başvuru → yönetici zili uyarısı
-- ---------------------------------------------------------------------------
create or replace function public.notify_publisher_application_submitted()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_username text;
  v_photo_count integer;
  v_country text := coalesce(nullif(btrim(new.country_code), ''), '—');
begin
  if new.status is distinct from 'submitted' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'submitted' then
    return new;
  end if;

  select p.username into v_username
    from public.profiles p
   where p.id = new.user_id;

  select count(*)::integer into v_photo_count
    from public.publisher_photos ph
   where ph.application_id = new.id;

  perform public.notify_admins_queue_event(
    'publisher_application',
    'publishers.view',
    'Yeni yayıncı başvurusu',
    'New publisher application',
    '@' || coalesce(v_username, 'kullanıcı') || ' yayıncılık başvurusunu gönderdi · '
      || v_country || ' · ' || v_photo_count::text || ' fotoğraf',
    '@' || coalesce(v_username, 'user') || ' submitted a publisher application · '
      || v_country || ' · ' || v_photo_count::text || ' photos',
    '/admin/publishers?user_id=' || new.user_id::text,
    'publisher_application',
    new.id,
    new.user_id,
    jsonb_build_object(
      'application_id', new.id::text,
      'username', v_username,
      'country_code', new.country_code,
      'photo_count', v_photo_count
    )
  );

  return new;
end;
$$;

revoke all on function public.notify_publisher_application_submitted()
  from public, anon, authenticated;

drop trigger if exists publisher_applications_notify_admins on public.publisher_applications;
create trigger publisher_applications_notify_admins
after insert or update of status on public.publisher_applications
for each row execute function public.notify_publisher_application_submitted();

-- Bugün gönderilmiş ve henüz uyarısı olmayan başvurular için geriye dönük
-- bildirim. notify_admins_queue_event dedupe_key sayesinde tekrar üretmez.
do $$
declare
  r record;
  v_username text;
  v_photo_count integer;
  v_country text;
begin
  for r in
    select pa.id, pa.user_id, pa.country_code
      from public.publisher_applications pa
     where pa.status in ('submitted', 'under_review')
     order by pa.submitted_at nulls last
  loop
    select p.username into v_username from public.profiles p where p.id = r.user_id;
    select count(*)::integer into v_photo_count
      from public.publisher_photos ph where ph.application_id = r.id;
    v_country := coalesce(nullif(btrim(r.country_code), ''), '—');

    perform public.notify_admins_queue_event(
      'publisher_application',
      'publishers.view',
      'Yeni yayıncı başvurusu',
      'New publisher application',
      '@' || coalesce(v_username, 'kullanıcı') || ' yayıncılık başvurusunu gönderdi · '
        || v_country || ' · ' || v_photo_count::text || ' fotoğraf',
      '@' || coalesce(v_username, 'user') || ' submitted a publisher application · '
        || v_country || ' · ' || v_photo_count::text || ' photos',
      '/admin/publishers?user_id=' || r.user_id::text,
      'publisher_application',
      r.id,
      r.user_id,
      jsonb_build_object(
        'application_id', r.id::text,
        'username', v_username,
        'country_code', r.country_code,
        'photo_count', v_photo_count
      )
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3) Yönetici kuyruk sayaçları (sidebar + dashboard)
-- ---------------------------------------------------------------------------
create or replace function public.admin_publisher_counts()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_out jsonb;
begin
  perform public.admin_require('publishers.view');

  select jsonb_build_object(
    'draft', count(*) filter (where status = 'draft')::integer,
    'submitted', count(*) filter (where status = 'submitted')::integer,
    'under_review', count(*) filter (where status = 'under_review')::integer,
    'pending', count(*) filter (where status in ('submitted', 'under_review'))::integer,
    'approved', count(*) filter (where status = 'approved')::integer,
    'rejected', count(*) filter (where status = 'rejected')::integer,
    'withdrawn', count(*) filter (where status = 'withdrawn')::integer,
    'total', count(*)::integer
  )
  into v_out
  from public.publisher_applications;

  return coalesce(v_out, '{}'::jsonb);
end;
$$;

revoke all on function public.admin_publisher_counts() from public;
grant execute on function public.admin_publisher_counts() to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Resmî hesap toplu mesajına "onaylı yayıncılar" kitlesi
-- ---------------------------------------------------------------------------
alter table public.official_broadcasts
  drop constraint if exists official_broadcasts_audience_check;
alter table public.official_broadcasts
  add constraint official_broadcasts_audience_check
  check (audience in ('all', 'segment', 'selected', 'publishers'));

create or replace function public.official_broadcast_audience(
  p_audience text default 'all',
  p_user_ids uuid[] default null,
  p_filters jsonb default '{}'::jsonb
)
returns table (user_id uuid, eligible boolean, reason text, last_seen_at timestamptz)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with official as (
    select public.official_account_user('sigo') as id
  ),
  base as (
    select
      p.id as user_id,
      pp.status::text as status,
      pp.role::text as role,
      lower(btrim(p.country_code::text)) as country_code,
      lower(coalesce(pp.language, '')) as language,
      lower(btrim(p.gender)) as gender,
      up.last_seen_at,
      exists (
        select 1 from public.admin_members am where am.user_id = p.id
      ) as is_admin,
      exists (
        select 1
        from public.blocks b cross join official o
        where (b.blocker_id = o.id and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = o.id)
      ) as is_blocked
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    cross join official o
    where o.id is not null
      and p.id <> o.id
  ),
  wanted as (
    select b.*
    from base b
    where (
      case lower(coalesce(nullif(btrim(p_audience), ''), 'all'))
        when 'selected' then b.user_id = any (coalesce(p_user_ids, '{}'::uuid[]))
        when 'publishers' then exists (
          select 1
            from public.publisher_applications pa
           where pa.user_id = b.user_id
             and pa.status = 'approved'
        )
        else true
      end
    )
      and (
        nullif(btrim(coalesce(p_filters ->> 'country_code', '')), '') is null
        or b.country_code = lower(btrim(p_filters ->> 'country_code'))
      )
      and (
        nullif(btrim(coalesce(p_filters ->> 'language', '')), '') is null
        or b.language = lower(btrim(p_filters ->> 'language'))
      )
      and (
        nullif(btrim(coalesce(p_filters ->> 'gender', '')), '') is null
        or b.gender = lower(btrim(p_filters ->> 'gender'))
      )
      and (
        coalesce((p_filters ->> 'active_days')::integer, 0) <= 0
        or (b.last_seen_at is not null
            and b.last_seen_at > now() - make_interval(days => (p_filters ->> 'active_days')::integer))
      )
  )
  select
    w.user_id,
    w.status = 'active' and w.role = 'user' and not w.is_admin and not w.is_blocked,
    case
      when w.status <> 'active' then 'inactive_account'
      when w.role <> 'user' then 'admin_role'
      when w.is_admin then 'admin_member'
      when w.is_blocked then 'blocked'
    end,
    w.last_seen_at
  from wanted w;
$$;

revoke all on function public.official_broadcast_audience(text, uuid[], jsonb)
  from public, anon, authenticated;

create or replace function public.admin_official_broadcast_create(
  p_body text,
  p_audience text default 'all',
  p_user_ids uuid[] default null,
  p_filters jsonb default '{}'::jsonb,
  p_label text default null,
  p_max integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_audience text := lower(coalesce(nullif(btrim(p_audience), ''), 'all'));
  v_id uuid;
  v_total integer := 0;
  v_pending integer := 0;
  v_skipped integer := 0;
begin
  perform public.admin_require('official_messages.send');

  if v_body is null or char_length(v_body) > 4000 then
    raise exception 'invalid_message' using errcode = '22023';
  end if;

  if v_audience not in ('all', 'segment', 'selected', 'publishers') then
    raise exception 'invalid_audience' using errcode = '22023';
  end if;

  if v_audience = 'selected' and coalesce(array_length(p_user_ids, 1), 0) = 0 then
    raise exception 'invalid_recipients' using errcode = '22023';
  end if;

  insert into public.official_broadcasts (
    label, body, audience, filters, status, created_by
  )
  values (
    nullif(btrim(coalesce(p_label, '')), ''),
    v_body,
    v_audience,
    coalesce(nullif(p_filters, '{}'::jsonb), '{}'::jsonb),
    'draft',
    v_uid
  )
  returning id into v_id;

  -- p_max uygun hedefleri kırpar (en son görülen önce). Ne elenenler ne de
  -- kapıya takılanlar kaybolur: hepsi gerekçesiyle 'skipped' satırı olur.
  with ranked as (
    select
      a.user_id,
      a.eligible,
      a.reason,
      row_number() over (
        partition by a.eligible
        order by a.last_seen_at desc nulls last, a.user_id
      ) as rn
    from public.official_broadcast_audience(v_audience, p_user_ids, p_filters) a
  ),
  picked as (
    select
      r.user_id,
      r.eligible and (coalesce(p_max, 0) <= 0 or r.rn <= p_max) as send,
      case
        when not r.eligible then r.reason
        when coalesce(p_max, 0) > 0 and r.rn > p_max then 'over_cap'
      end as why
    from ranked r
  ),
  written as (
    insert into public.official_broadcast_recipients (broadcast_id, user_id, status, reason)
    select v_id,
           p.user_id,
           case when p.send then 'pending' else 'skipped' end,
           case when p.send then null else p.why end
    from picked p
    on conflict (broadcast_id, user_id) do nothing
    returning 1
  )
  select count(*)::integer into v_total from written;

  select count(*)::integer into v_pending
  from public.official_broadcast_recipients r
  where r.broadcast_id = v_id and r.status = 'pending';

  select count(*)::integer into v_skipped
  from public.official_broadcast_recipients r
  where r.broadcast_id = v_id and r.status = 'skipped';

  update public.official_broadcasts b
     set total = v_total, skipped = v_skipped
   where b.id = v_id;

  if v_pending = 0 then
    raise exception 'no_sendable_targets' using errcode = '20001';
  end if;

  perform public.admin_log(
    'official_message.broadcast_create',
    'official_broadcast',
    v_id::text,
    null,
    jsonb_build_object(
      'audience', v_audience,
      'filters', coalesce(p_filters, '{}'::jsonb),
      'total', v_total,
      'pending', v_pending,
      'skipped', v_skipped,
      'label', p_label,
      'body_preview', left(v_body, 160)
    ),
    'Resmî Sigo hesabından toplu mesaj kampanyası oluşturuldu'
  );

  return jsonb_build_object(
    'broadcast_id', v_id,
    'total', v_total,
    'pending', v_pending,
    'skipped', v_skipped
  );
end;
$$;

revoke all on function public.admin_official_broadcast_create(text, text, uuid[], jsonb, text, integer)
  from public;
grant execute on function public.admin_official_broadcast_create(text, text, uuid[], jsonb, text, integer)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Tek onaylı yayıncıya @sigo hesabından özel mesaj
-- ---------------------------------------------------------------------------
create or replace function public.admin_publisher_message(
  p_user_id uuid,
  p_body text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_app public.publisher_applications;
  v_delivered record;
begin
  if not (
    public.admin_has_permission('official_messages.send')
    or public.admin_has_permission('publishers.manage')
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_user_id is null then
    raise exception 'invalid_user_id' using errcode = '22023';
  end if;

  if v_body is null or char_length(v_body) > 4000 then
    raise exception 'invalid_message' using errcode = '22023';
  end if;

  select * into v_app
    from public.publisher_applications pa
   where pa.user_id = p_user_id
     and pa.status = 'approved'
   order by pa.created_at desc
   limit 1;
  if v_app.id is null then
    raise exception 'publisher_not_approved' using errcode = '22023';
  end if;

  select * into v_delivered
    from public.official_deliver(p_user_id, 'manual', v_body, 'publisher_message', v_uid);

  if v_delivered.delivered_message_id is null then
    raise exception 'message_not_delivered' using errcode = '22023';
  end if;

  perform public.admin_log(
    'publisher_message',
    'publisher_applications',
    v_app.id::text,
    null,
    jsonb_build_object(
      'user_id', p_user_id,
      'message_id', v_delivered.delivered_message_id,
      'conversation_id', v_delivered.delivered_conversation_id,
      'body_preview', left(v_body, 160)
    ),
    'Yayıncıya resmî Sigo hesabından özel mesaj gönderildi'
  );

  return jsonb_build_object(
    'message_id', v_delivered.delivered_message_id,
    'conversation_id', v_delivered.delivered_conversation_id
  );
end;
$$;

revoke all on function public.admin_publisher_message(uuid, text) from public;
grant execute on function public.admin_publisher_message(uuid, text) to authenticated;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230500000', 'publisher_title_admin_alerts_and_messaging')
on conflict (version) do nothing;

commit;
