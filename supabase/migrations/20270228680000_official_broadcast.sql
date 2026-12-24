-- Resmî Sigo hesabından toplu mesaj (broadcast) + gelen kutusunun tamamlanması.
--
-- İstek (2026-12-24): "sigo official hesabından tüm kullanıcılara veya seçilen
-- kullanıcılara toplu mesaj gönderme de olsun, cevap verebilsin".
--
-- CANLI bağlam (proje jcgrzizdcnelaitenczl, 2026-12-24 ölçümü):
--   • 672 etkin hesap (651'i son 30 günde görülmüş), @sigo = 5160c0de-…0001.
--   • official_deliver tek hedefe yazar; kind yalnızca ('welcome','manual'),
--     engelleme kontrolü yapar, hesap durumuna bakmaz → hedef listesi
--     oluştururken durum/rol/admin/blok filtreleri burada zorunlu.
--   • Resmî hesaptan giden balon messages_official_inbox_alert tetikleyicisini
--     çalıştırır ama gönderen @sigo olduğu için anında çıkar → bildirim seli yok.
--
-- Neden tek RPC değil de kampanya tablosu?
--   • 670+ hedefte tek istemci çağrısı resmi_deliver başına ~8 yazma demek;
--     HTTP isteği zaman aşımına uğrar ve yarıda kalan iş tekrar edilemez olur.
--   • Kampanya + hedef satırları modeli, partiler hâlinde ilerlemeye (run),
--     iptale, "kim neden atlandı" raporuna ve çift tıklamaya karşı kilitlemeye
--     izin verir. Her parti kendi transaction'ında atomiktir: çökerse hedef
--     satırları 'pending' kalır, tekrar denenabilir.
--
-- Cevap verebilme: balon normal bir sohbet mesajı olduğu için kullanıcı
-- yanıtladığında 20270228670000_official_inbox.sql'deki tetikleyici devreye
-- girer; sohbet tüm yetkililerin gelen kutusuna düşer.
--
-- Bu migration yalnızca yeni nesneleri ekler; mevcut fonksiyonları değiştirmez.

-- ---------------------------------------------------------------------------
-- 1) Kampanya tablosu
-- ---------------------------------------------------------------------------
create table if not exists public.official_broadcasts (
  id uuid primary key default gen_random_uuid(),
  label text,
  body text not null check (char_length(body) between 1 and 4000),
  audience text not null default 'all'
    check (audience in ('all', 'segment', 'selected')),
  filters jsonb not null default '{}'::jsonb,
  status text not null default 'draft'
    check (status in ('draft', 'running', 'done', 'cancelled', 'failed')),
  total integer not null default 0,
  sent integer not null default 0,
  skipped integer not null default 0,
  failed integer not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);

create index if not exists official_broadcasts_created_idx
  on public.official_broadcasts (created_at desc);

comment on table public.official_broadcasts is
  'Resmî Sigo hesabından toplu mesaj kampanyaları (taslak → parti parti gönderim).';

create table if not exists public.official_broadcast_recipients (
  broadcast_id uuid not null references public.official_broadcasts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'skipped', 'failed')),
  reason text,
  message_id uuid references public.messages (id) on delete set null,
  conversation_id uuid references public.conversations (id) on delete set null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  primary key (broadcast_id, user_id)
);

create index if not exists official_broadcast_recipients_pending_idx
  on public.official_broadcast_recipients (broadcast_id, status, user_id);

comment on table public.official_broadcast_recipients is
  'Kampanya hedef listesi; atlananlar gerekçesiyle birlikte kalır.';

alter table public.official_broadcasts enable row level security;
alter table public.official_broadcast_recipients enable row level security;
revoke all on public.official_broadcasts from public, anon, authenticated;
revoke all on public.official_broadcast_recipients from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) Hedef seçimi (tek doğruluk kaynağı: tahmin, oluşturma ve panel aynı
--    predikatı kullanır). Yalnızca security definer fonksiyonlar çağırır.
--
--    Uygun olmayanlar 'skipped' + gerekçe ile döner; 'selected' hedef listesi
--    dışında kalan kullanıcılar listeye hiç girmez.
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- 3) Kaç kişiye gidecek? (gönderim öncesi önizleme)
-- ---------------------------------------------------------------------------
create or replace function public.admin_official_broadcast_estimate(
  p_audience text default 'all',
  p_user_ids uuid[] default null,
  p_filters jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_out jsonb;
begin
  perform public.admin_require('official_messages.view');

  with audience as materialized (
    select * from public.official_broadcast_audience(p_audience, p_user_ids, p_filters)
  )
  select jsonb_build_object(
    'total', count(*)::integer,
    'eligible', count(*) filter (where a.eligible)::integer,
    'skipped', count(*) filter (where not a.eligible)::integer,
    'reasons', coalesce(
      (
        select jsonb_object_agg(r.reason, r.n)
        from (
          select a2.reason, count(*)::integer as n
          from audience a2
          where not a2.eligible
          group by 1
        ) r
      ),
      '{}'::jsonb
    )
  )
  into v_out
  from audience a;

  return coalesce(v_out, '{"total":0,"eligible":0,"skipped":0,"reasons":{}}'::jsonb);
end;
$$;

revoke all on function public.admin_official_broadcast_estimate(text, uuid[], jsonb) from public;
grant execute on function public.admin_official_broadcast_estimate(text, uuid[], jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Kampanya oluştur: hedef listesini yaz, gönderimi başlatMA.
-- ---------------------------------------------------------------------------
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

  if v_audience not in ('all', 'segment', 'selected') then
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

  -- p_max uygun hedefleri kırpır (en son görülen önce). Ne elenenler ne de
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
-- 5) Parti parti gönderim. İstemci pending kalmayana kadar tekrar çağırır.
-- ---------------------------------------------------------------------------
create or replace function public.admin_official_broadcast_run(
  p_broadcast_id uuid,
  p_batch integer default 40
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_campaign public.official_broadcasts%rowtype;
  v_target record;
  v_delivered record;
  v_batch integer := least(greatest(coalesce(p_batch, 40), 1), 100);
  v_sent integer := 0;
  v_skipped integer := 0;
  v_failed integer := 0;
  v_pending integer := 0;
begin
  perform public.admin_require('official_messages.send');

  if p_broadcast_id is null then
    raise exception 'broadcast_not_found' using errcode = 'P0002';
  end if;

  select * into v_campaign
  from public.official_broadcasts b
  where b.id = p_broadcast_id
  for update;

  if not found then
    raise exception 'broadcast_not_found' using errcode = 'P0002';
  end if;

  if v_campaign.status in ('cancelled', 'done') then
    return jsonb_build_object(
      'broadcast_id', p_broadcast_id,
      'status', v_campaign.status,
      'processed', 0,
      'sent', v_campaign.sent,
      'skipped', v_campaign.skipped,
      'failed', v_campaign.failed,
      'pending', 0
    );
  end if;

  update public.official_broadcasts b
     set status = 'running', started_at = coalesce(b.started_at, now())
   where b.id = p_broadcast_id;

  for v_target in
    select r.user_id
    from public.official_broadcast_recipients r
    where r.broadcast_id = p_broadcast_id
      and r.status = 'pending'
    order by r.user_id
    limit v_batch
    for update of r skip locked
  loop
    begin
      select * into v_delivered
      from public.official_deliver(
        v_target.user_id,
        'manual',
        v_campaign.body,
        'broadcast',
        v_uid
      );

      if v_delivered.delivered_message_id is null then
        update public.official_broadcast_recipients r
           set status = 'skipped',
               reason = coalesce(r.reason, 'not_delivered'),
               sent_at = now()
         where r.broadcast_id = p_broadcast_id and r.user_id = v_target.user_id;
        v_skipped := v_skipped + 1;
      else
        update public.official_broadcast_recipients r
           set status = 'sent',
               message_id = v_delivered.delivered_message_id,
               conversation_id = v_delivered.delivered_conversation_id,
               reason = null,
               sent_at = now()
         where r.broadcast_id = p_broadcast_id and r.user_id = v_target.user_id;
        v_sent := v_sent + 1;
      end if;
    exception when others then
      update public.official_broadcast_recipients r
         set status = 'failed',
             reason = left(sqlerrm, 120),
             sent_at = now()
       where r.broadcast_id = p_broadcast_id and r.user_id = v_target.user_id;
      v_failed := v_failed + 1;
    end;
  end loop;

  update public.official_broadcasts b
     set sent = b.sent + v_sent,
         skipped = b.skipped + v_skipped,
         failed = b.failed + v_failed
   where b.id = p_broadcast_id;

  select count(*)::integer into v_pending
  from public.official_broadcast_recipients r
  where r.broadcast_id = p_broadcast_id and r.status = 'pending';

  if v_pending = 0 then
    update public.official_broadcasts b
       set status = 'done', finished_at = now()
     where b.id = p_broadcast_id;

    perform public.admin_log(
      'official_message.broadcast_done',
      'official_broadcast',
      p_broadcast_id::text,
      null,
      jsonb_build_object(
        'sent', v_campaign.sent + v_sent,
        'skipped', v_campaign.skipped + v_skipped,
        'failed', v_campaign.failed + v_failed
      ),
      'Resmî Sigo toplu mesaj kampanyası tamamlandı'
    );
  end if;

  return jsonb_build_object(
    'broadcast_id', p_broadcast_id,
    'status', case when v_pending = 0 then 'done' else 'running' end,
    'processed', v_sent + v_skipped + v_failed,
    'batch_sent', v_sent,
    'batch_skipped', v_skipped,
    'batch_failed', v_failed,
    'sent', v_campaign.sent + v_sent,
    'skipped', v_campaign.skipped + v_skipped,
    'failed', v_campaign.failed + v_failed,
    'pending', v_pending
  );
end;
$$;

revoke all on function public.admin_official_broadcast_run(uuid, integer) from public;
grant execute on function public.admin_official_broadcast_run(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 6) İptal: bekleyen hedefler 'skipped' olarak kapatılır.
-- ---------------------------------------------------------------------------
create or replace function public.admin_official_broadcast_cancel(p_broadcast_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_count integer := 0;
begin
  perform public.admin_require('official_messages.send');

  if not exists (select 1 from public.official_broadcasts b where b.id = p_broadcast_id) then
    raise exception 'broadcast_not_found' using errcode = 'P0002';
  end if;

  update public.official_broadcast_recipients r
     set status = 'skipped', reason = 'cancelled', sent_at = now()
   where r.broadcast_id = p_broadcast_id and r.status = 'pending';

  get diagnostics v_count = row_count;

  update public.official_broadcasts b
     set status = 'cancelled',
         finished_at = coalesce(b.finished_at, now()),
         skipped = b.skipped + v_count
   where b.id = p_broadcast_id;

  perform public.admin_log(
    'official_message.broadcast_cancel',
    'official_broadcast',
    p_broadcast_id::text,
    null,
    jsonb_build_object('cancelled_recipients', v_count),
    'Resmî Sigo toplu mesaj kampanyası iptal edildi'
  );

  return jsonb_build_object('broadcast_id', p_broadcast_id, 'cancelled', v_count);
end;
$$;

revoke all on function public.admin_official_broadcast_cancel(uuid) from public;
grant execute on function public.admin_official_broadcast_cancel(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 7) Geçmiş + hedef dökümü (panel ekranları için)
-- ---------------------------------------------------------------------------
create or replace function public.admin_official_broadcasts(p_limit integer default 20)
returns table (
  id uuid,
  label text,
  body text,
  audience text,
  filters jsonb,
  status text,
  total integer,
  sent integer,
  skipped integer,
  failed integer,
  created_by uuid,
  creator_username text,
  created_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  pending integer
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.admin_require('official_messages.view');

  return query
  select
    b.id,
    b.label,
    b.body,
    b.audience,
    b.filters,
    b.status,
    b.total,
    b.sent,
    b.skipped,
    b.failed,
    b.created_by,
    c.username,
    b.created_at,
    b.started_at,
    b.finished_at,
    (
      select count(*)::integer
      from public.official_broadcast_recipients r
      where r.broadcast_id = b.id and r.status = 'pending'
    )
  from public.official_broadcasts b
  left join public.profiles c on c.id = b.created_by
  order by b.created_at desc, b.id
  limit least(greatest(coalesce(p_limit, 20), 1), 100);
end;
$$;

revoke all on function public.admin_official_broadcasts(integer) from public;
grant execute on function public.admin_official_broadcasts(integer) to authenticated;

create or replace function public.admin_official_broadcast_recipients(
  p_broadcast_id uuid,
  p_status text default null,
  p_limit integer default 50,
  p_offset integer default 0
)
returns table (
  user_id uuid,
  username text,
  first_name text,
  last_name text,
  avatar_url text,
  country_code text,
  status text,
  reason text,
  sent_at timestamptz,
  message_id uuid,
  conversation_id uuid,
  total bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.admin_require('official_messages.view');

  if not exists (select 1 from public.official_broadcasts b where b.id = p_broadcast_id) then
    raise exception 'broadcast_not_found' using errcode = 'P0002';
  end if;

  return query
  select
    r.user_id,
    p.username,
    p.first_name,
    p.last_name,
    p.avatar_url,
    p.country_code::text,
    r.status,
    r.reason,
    r.sent_at,
    r.message_id,
    r.conversation_id,
    count(*) over ()
  from public.official_broadcast_recipients r
  join public.profiles p on p.id = r.user_id
  where r.broadcast_id = p_broadcast_id
    and (
      nullif(btrim(coalesce(p_status, '')), '') is null
      or r.status = lower(btrim(p_status))
    )
  order by r.status, r.sent_at desc nulls last, r.user_id
  limit least(greatest(coalesce(p_limit, 50), 1), 200)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

revoke all on function public.admin_official_broadcast_recipients(uuid, text, integer, integer)
  from public;
grant execute on function public.admin_official_broadcast_recipients(uuid, text, integer, integer)
  to authenticated;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228680000', 'official_broadcast')
on conflict (version) do nothing;
