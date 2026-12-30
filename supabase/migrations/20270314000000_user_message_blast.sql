-- ---------------------------------------------------------------------------
-- Kadın kullanıcılara toplu mesaj (toplu gönderim / blast).
--
-- İstenen: Mesajlar bölümünde kadın hesaplar, hesabı gizli olsa bile, tüm
-- aktif erkeklere tek dokunuşla mesaj gönderebilsin. Butona basıldığında ya
-- önceden kaydettiği mesaj ya da o an yazdığı mesaj gönderilir.
--
-- Kurallar (ürün kararı):
--   * Gönderen: kaydı tamamlanmış, durumu aktif, cinsiyeti kadın
--     (female / trans_woman) olan her hesap. Ek yetki gerekmez.
--   * Kitle: son 30 günde aktif olmuş erkek hesaplar. "Gizli hesap"
--     (profiles.discoverable = false) yalnızca keşifte görünmemeyi etkiler,
--     doğrudan mesajı engellemez; bu yüzden kitlede discoverable filtresi
--     YOKTUR.
--   * Sıklık: aynı kadın 3 günde bir gönderebilir, aynı anda tek açık
--     kampanyası olabilir, tek kampanyada en fazla 1000 kişi.
--   * İçerik: en fazla 500 karakter, bağlantı (http/https) kabul edilmez.
--
-- Teslimat mevcut start_direct_conversation + send_message RPC'lerini kullanır;
-- engelleme, gizli/gayriaktif hesap, günlük kota, teslim makbuzu ve push
-- bildirimi davranışı normal özel mesajla birebir aynı tek kaynaktan gelir.
-- Yeni bir ham INSERT yolu yazılmaz.
--
-- Uygulama kapanırsa mesajlar yarıda kalmasın diye dakikada bir çalışan
-- user_blast_jobs zamanlayıcısı eklenir. Zamanlayıcı tek turda en fazla 3
-- kampanyayı, kampanya başına 120 kişiyi işler; böylece bildirim altyapısına
-- ani yığın gitmez.
-- ---------------------------------------------------------------------------

begin;

-- ---------------------------------------------------------------------------
-- Tablolar
-- ---------------------------------------------------------------------------
create table if not exists public.user_blast_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_blast_templates_body_check
    check (char_length(btrim(body)) between 1 and 500)
);

comment on table public.user_blast_templates is
  'Kadın kullanıcıların toplu mesaj için sakladığı hazır metinler (en fazla 5).';

create index if not exists user_blast_templates_user_idx
  on public.user_blast_templates (user_id, updated_at desc);

create table if not exists public.user_blasts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  body text not null,
  audience text not null default 'active_males_30d',
  status text not null default 'queued',
  total integer not null default 0,
  sent integer not null default 0,
  skipped integer not null default 0,
  failed integer not null default 0,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_blasts_body_check
    check (char_length(btrim(body)) between 1 and 500),
  constraint user_blasts_audience_check
    check (audience = 'active_males_30d'),
  constraint user_blasts_status_check
    check (status in ('queued', 'running', 'paused', 'done', 'canceled', 'failed'))
);

comment on table public.user_blasts is
  'Kadın kullanıcıların tüm aktif erkeklere gönderdiği toplu mesaj kampanyaları.';

-- Aynı anda tek açık kampanya; iptal/bitiş sonrası slot boşalır.
create unique index if not exists user_blasts_one_active_idx
  on public.user_blasts (user_id)
  where status in ('queued', 'running', 'paused');

create index if not exists user_blasts_user_idx
  on public.user_blasts (user_id, created_at desc);

create index if not exists user_blasts_pending_idx
  on public.user_blasts (updated_at)
  where status in ('queued', 'running');

create table if not exists public.user_blast_recipients (
  blast_id uuid not null references public.user_blasts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'queued',
  conversation_id uuid,
  message_id uuid,
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  primary key (blast_id, user_id),
  constraint user_blast_recipients_status_check
    check (status in ('queued', 'sent', 'skipped', 'failed'))
);

comment on table public.user_blast_recipients is
  'Bir toplu mesaj kampanyasının anlık alıcı listesi ve tek tek sonucu.';

create index if not exists user_blast_recipients_pending_idx
  on public.user_blast_recipients (blast_id, status, user_id);

alter table public.user_blast_templates enable row level security;
alter table public.user_blasts enable row level security;
alter table public.user_blast_recipients enable row level security;

-- Tablolara doğrudan erişim yoktur; yalnızca aşağıdaki RPC'ler kullanılır.
revoke all on public.user_blast_templates from anon, authenticated, service_role;
revoke all on public.user_blasts from anon, authenticated, service_role;
revoke all on public.user_blast_recipients from anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Yardımcı: gönderen uygun mu?
-- ---------------------------------------------------------------------------
create or replace function public.user_blast_sender_ok(p_uid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select p_uid is not null
    and exists (
      select 1
      from public.profiles p
      join public.profiles_private pp on pp.user_id = p.id
      where p.id = p_uid
        and pp.status = 'active'
        and pp.onboarding_completed
        and lower(coalesce(p.gender, '')) in ('female', 'trans_woman')
        and not public.account_is_hidden(p_uid)
    );
$function$;

comment on function public.user_blast_sender_ok(uuid) is
  'Toplu mesaj gönderebilir mi: aktif, kaydı tamamlanmış, kadın cinsiyetli hesap.';

-- ---------------------------------------------------------------------------
-- Arayüz kapısı: tek ve ucuz sorgu ile "bu kullanıcıya gösterilsin mi?".
-- ---------------------------------------------------------------------------
create or replace function public.user_blast_access()
returns boolean
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select public.feature_enabled('messages.bulk_send')
    and public.user_blast_sender_ok(auth.uid());
$function$;

comment on function public.user_blast_access() is
  'Toplu mesaj kısayolu bu kullanıcı için görünür mü (özellik açık + kadın hesap).';

-- ---------------------------------------------------------------------------
-- Yardımcı: kitle. Tahmin ve gerçek alıcı listesi aynı predicate'i kullanır.
-- ---------------------------------------------------------------------------
create or replace function public.user_blast_audience(
  p_sender uuid,
  p_limit integer default 1000
)
returns table (user_id uuid, last_seen_at timestamptz)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select p.id, coalesce(up.last_seen_at, p.created_at)
  from public.profiles p
  join public.profiles_private pp on pp.user_id = p.id
  left join public.user_presence up on up.user_id = p.id
  where p.id <> p_sender
    and pp.status = 'active'
    and pp.onboarding_completed
    and lower(coalesce(p.gender, '')) = 'male'
    and coalesce(up.last_seen_at, p.created_at) > now() - interval '30 days'
    and not public.account_is_hidden(p.id)
    and not exists (
      select 1
      from public.blocks b
      where (b.blocker_id = p_sender and b.blocked_id = p.id)
         or (b.blocker_id = p.id and b.blocked_id = p_sender)
    )
  order by coalesce(up.last_seen_at, p.created_at) desc
  limit greatest(coalesce(p_limit, 1000), 0);
$function$;

comment on function public.user_blast_audience(uuid, integer) is
  'Son 30 günde aktif, engelleme bağı olmayan erkek hesaplar (gizli hesap dahil).';

-- Kampanya sayım durumu (hem RPC dönüşü hem liste için tek kaynak).
create or replace function public.user_blast_result(p_blast_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  select jsonb_build_object(
    'blast_id', b.id,
    'status', b.status,
    'total', b.total,
    'sent', b.sent,
    'skipped', b.skipped,
    'failed', b.failed,
    'remaining', greatest(b.total - b.sent - b.skipped - b.failed, 0),
    'body', left(b.body, 120),
    'created_at', b.created_at,
    'started_at', b.started_at,
    'finished_at', b.finished_at
  )
  from public.user_blasts b
  where b.id = p_blast_id;
$function$;

-- ---------------------------------------------------------------------------
-- Gövde: bir parti alıcıya gönderir. Kimlik/aitlik kontrolü üst RPC'lerde
-- yapılır; zamanlayıcı bu iç fonksiyonu çağırır.
-- ---------------------------------------------------------------------------
create or replace function public.user_blast_drain(
  p_blast_id uuid,
  p_batch integer default 120
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_blast public.user_blasts;
  v_rec public.user_blast_recipients;
  v_batch integer := least(greatest(coalesce(p_batch, 120), 1), 200);
  v_conv uuid;
  v_client uuid;
  v_stop boolean := false;
begin
  select * into v_blast from public.user_blasts where id = p_blast_id;
  if v_blast.id is null then
    raise exception 'bulk_send_not_found' using errcode = 'P0001';
  end if;

  if v_blast.status not in ('queued', 'running', 'paused') then
    return public.user_blast_result(v_blast.id);
  end if;

  -- start_direct_conversation ve send_message auth.uid() okur; kampanya sahibi
  -- adına çalıştığımızı işlem bitene kadar kimlik claim'i olarak bildiririz.
  perform set_config(
    'request.jwt.claims',
    jsonb_build_object(
      'sub', v_blast.user_id::text,
      'role', 'authenticated',
      'aal', 'aal2'
    )::text,
    true
  );

  update public.user_blasts
     set status = 'running',
         started_at = coalesce(started_at, now()),
         updated_at = now()
   where id = p_blast_id;

  for v_rec in
    select r.*
    from public.user_blast_recipients r
    where r.blast_id = p_blast_id
      and r.status = 'queued'
    order by r.user_id
    limit v_batch
    for update of r skip locked
  loop
    begin
      -- Aynı (kampanya, alıcı) çifti her denemede aynı client_id'yi kullanır;
      -- yarıda kesilen parti tekrarlandığında mesaj çoğalmaz.
      v_client := md5(p_blast_id::text || ':' || v_rec.user_id::text)::uuid;
      v_conv := (public.start_direct_conversation(v_rec.user_id)
                 ->> 'conversation_id')::uuid;

      perform public.send_message(v_conv, v_client, v_blast.body, 'text', null, null);

      update public.user_blast_recipients r
         set status = 'sent',
             conversation_id = v_conv,
             message_id = (select m.id from public.messages m
                            where m.conversation_id = v_conv
                              and m.sender_id = v_blast.user_id
                              and m.client_id = v_client),
             sent_at = now(),
             error = null
       where r.blast_id = p_blast_id and r.user_id = v_rec.user_id;
    exception when others then
      if sqlerrm = 'message_daily_limit_reached' or sqlstate = '54000' then
        -- Kota/hız engeli: bu alıcı gönderilmedi, sıradaki tura kalsın.
        update public.user_blast_recipients r
           set status = 'queued', error = left(sqlerrm, 120)
         where r.blast_id = p_blast_id and r.user_id = v_rec.user_id;
        v_stop := true;
      elsif sqlstate in ('42501', '22023', '28000') then
        -- Engelleme, kapalı/gizli hesap, katılımcı olmama: kalıcı olarak atlandı.
        update public.user_blast_recipients r
           set status = 'skipped', error = left(sqlerrm, 120)
         where r.blast_id = p_blast_id and r.user_id = v_rec.user_id;
      else
        update public.user_blast_recipients r
           set status = 'failed', error = left(sqlerrm, 120)
         where r.blast_id = p_blast_id and r.user_id = v_rec.user_id;
      end if;
    end;

    exit when v_stop;
  end loop;

  update public.user_blasts b
     set sent = (select count(*) from public.user_blast_recipients
                  where blast_id = b.id and status = 'sent'),
         skipped = (select count(*) from public.user_blast_recipients
                     where blast_id = b.id and status = 'skipped'),
         failed = (select count(*) from public.user_blast_recipients
                    where blast_id = b.id and status = 'failed'),
         total = (select count(*) from public.user_blast_recipients
                   where blast_id = b.id),
         updated_at = now()
   where b.id = p_blast_id;

  if v_stop then
    -- Kota bugünkü pencereyi doldurdu: kendini tekrar denemesin, kullanıcı
    -- uygulamadan ilerletsin.
    update public.user_blasts
       set status = 'paused', updated_at = now()
     where id = p_blast_id;
  elsif not exists (
    select 1 from public.user_blast_recipients
    where blast_id = p_blast_id and status = 'queued'
  ) then
    update public.user_blasts
       set status = 'done',
           finished_at = coalesce(finished_at, now()),
           updated_at = now()
     where id = p_blast_id;
  end if;

  return public.user_blast_result(p_blast_id);
end;
$function$;

-- ---------------------------------------------------------------------------
-- Durum: uygunluk, soğuma, kitle büyüklüğü, şablonlar, açık kampanya.
-- ---------------------------------------------------------------------------
create or replace function public.user_blast_state()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_next_at timestamptz;
  v_active public.user_blasts;
  v_audience integer;
  v_reason text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select max(created_at) + interval '3 days' into v_next_at
  from public.user_blasts
  where user_id = v_uid
    and status <> 'canceled';

  select * into v_active
  from public.user_blasts
  where user_id = v_uid
    and status in ('queued', 'running', 'paused')
  order by created_at desc
  limit 1;

  select count(*) into v_audience from public.user_blast_audience(v_uid, 1000);

  if not public.feature_enabled('messages.bulk_send') then
    v_reason := 'feature_disabled';
  elsif not public.user_blast_sender_ok(v_uid) then
    v_reason := 'not_eligible';
  elsif v_active.id is not null then
    v_reason := 'blast_active';
  elsif v_next_at is not null and v_next_at > now() then
    v_reason := 'cooling_down';
  end if;

  return jsonb_build_object(
    'allowed', v_reason is null,
    'reason', v_reason,
    'next_at', case when v_next_at is not null and v_next_at > now()
                    then v_next_at else null end,
    'audience', v_audience,
    'audience_limit', 1000,
    'body_max', 500,
    'template_limit', 5,
    'active', case when v_active.id is null then null else jsonb_build_object(
      'blast_id', v_active.id,
      'status', v_active.status,
      'total', v_active.total,
      'sent', v_active.sent,
      'skipped', v_active.skipped,
      'failed', v_active.failed,
      'remaining', greatest(v_active.total - v_active.sent - v_active.skipped - v_active.failed, 0),
      'created_at', v_active.created_at
    ) end,
    'templates', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', t.id,
               'body', t.body,
               'updated_at', t.updated_at
             ) order by t.updated_at desc)
      from public.user_blast_templates t
      where t.user_id = v_uid
    ), '[]'::jsonb),
    'saved_body', (
      select m.body
      from public.friend_auto_messages m
      where m.user_id = v_uid
        and nullif(btrim(coalesce(m.body, '')), '') is not null
      limit 1
    )
  );
end;
$function$;

-- ---------------------------------------------------------------------------
-- Şablonlar
-- ---------------------------------------------------------------------------
create or replace function public.user_blast_templates()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  return jsonb_build_object(
    'templates', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', t.id,
               'body', t.body,
               'updated_at', t.updated_at
             ) order by t.updated_at desc)
      from public.user_blast_templates t
      where t.user_id = v_uid
    ), '[]'::jsonb)
  );
end;
$function$;

create or replace function public.user_blast_template_save(
  p_body text,
  p_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_row public.user_blast_templates;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if v_body is null then
    raise exception 'bulk_send_empty' using errcode = '22023';
  end if;
  if char_length(v_body) > 500 then
    raise exception 'bulk_send_too_long' using errcode = '22023';
  end if;
  if not public.user_blast_sender_ok(v_uid) then
    raise exception 'bulk_send_not_eligible' using errcode = '42501';
  end if;

  if p_id is not null then
    update public.user_blast_templates
       set body = v_body, updated_at = now()
     where id = p_id and user_id = v_uid
     returning * into v_row;
    if not found then
      raise exception 'bulk_send_template_not_found' using errcode = 'P0001';
    end if;
  else
    if (select count(*) from public.user_blast_templates
         where user_id = v_uid) >= 5 then
      raise exception 'bulk_send_template_limit' using errcode = '42501';
    end if;
    insert into public.user_blast_templates (user_id, body)
    values (v_uid, v_body)
    returning * into v_row;
  end if;

  return jsonb_build_object(
    'id', v_row.id,
    'body', v_row.body,
    'updated_at', v_row.updated_at
  );
end;
$function$;

create or replace function public.user_blast_template_delete(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  delete from public.user_blast_templates
  where id = p_id and user_id = v_uid;

  return jsonb_build_object('deleted', found);
end;
$function$;

-- ---------------------------------------------------------------------------
-- Kampanya oluştur: alıcıları snapshot al, ilk partiyi hemen gönder.
-- ---------------------------------------------------------------------------
create or replace function public.user_blast_create(p_body text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_blast public.user_blasts;
  v_last timestamptz;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.feature_enabled('messages.bulk_send') then
    raise exception 'bulk_send_disabled' using errcode = '42501';
  end if;
  if not public.user_blast_sender_ok(v_uid) then
    raise exception 'bulk_send_not_eligible' using errcode = '42501';
  end if;
  if v_body is null then
    raise exception 'bulk_send_empty' using errcode = '22023';
  end if;
  if char_length(v_body) > 500 then
    raise exception 'bulk_send_too_long' using errcode = '22023';
  end if;
  if position('http://' in lower(v_body)) > 0
     or position('https://' in lower(v_body)) > 0 then
    raise exception 'bulk_send_link_not_allowed' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.user_blasts
    where user_id = v_uid and status in ('queued', 'running', 'paused')
  ) then
    raise exception 'bulk_send_active' using errcode = '42501';
  end if;

  select max(created_at) into v_last
  from public.user_blasts
  where user_id = v_uid
    and status <> 'canceled';

  if v_last is not null and v_last > now() - interval '3 days' then
    raise exception 'bulk_send_cooling_down' using errcode = '42501',
      detail = (v_last + interval '3 days')::text;
  end if;

  insert into public.user_blasts (user_id, body, status)
  values (v_uid, v_body, 'queued')
  returning * into v_blast;

  insert into public.user_blast_recipients (blast_id, user_id)
  select v_blast.id, a.user_id
  from public.user_blast_audience(v_uid, 1000) a
  on conflict (blast_id, user_id) do nothing;

  -- Butona basıldığı anda ilk parti gitsin; kalanını zamanlayıcı bitirir.
  return public.user_blast_drain(v_blast.id, 60);
end;
$function$;

-- ---------------------------------------------------------------------------
-- İstemci tarafı ilerletme ve iptal
-- ---------------------------------------------------------------------------
create or replace function public.user_blast_run(
  p_blast_id uuid,
  p_batch integer default 60
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.user_blasts
    where id = p_blast_id and user_id = v_uid
  ) then
    raise exception 'bulk_send_not_found' using errcode = 'P0001';
  end if;
  if not public.feature_enabled('messages.bulk_send') then
    raise exception 'bulk_send_disabled' using errcode = '42501';
  end if;

  return public.user_blast_drain(p_blast_id, p_batch);
end;
$function$;

create or replace function public.user_blast_cancel(p_blast_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  update public.user_blasts
     set status = 'canceled',
         finished_at = now(),
         updated_at = now()
   where id = p_blast_id
     and user_id = v_uid
     and status in ('queued', 'running', 'paused');

  if not found then
    raise exception 'bulk_send_not_found' using errcode = 'P0001';
  end if;

  return public.user_blast_result(p_blast_id);
end;
$function$;

-- Ekran yeniden açıldığında devam eden veya son kampanya.
create or replace function public.user_blast_status(p_blast_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select b.id into v_id
  from public.user_blasts b
  where b.user_id = v_uid
    and (p_blast_id is null or b.id = p_blast_id)
  order by (b.status in ('queued', 'running', 'paused')) desc,
           b.created_at desc
  limit 1;

  if p_blast_id is not null and v_id is null then
    raise exception 'bulk_send_not_found' using errcode = 'P0001';
  end if;
  if v_id is null then
    return jsonb_build_object('blast', null);
  end if;

  return jsonb_build_object('blast', public.user_blast_result(v_id));
end;
$function$;

-- ---------------------------------------------------------------------------
-- Zamanlayıcı: uygulama kapalıyken kampanyayı bitirir.
-- ---------------------------------------------------------------------------
create or replace function public.user_blast_jobs()
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_blast public.user_blasts;
  v_done integer := 0;
begin
  if not public.feature_enabled('messages.bulk_send') then
    return 0;
  end if;

  for v_blast in
    select b.*
    from public.user_blasts b
    where b.status in ('queued', 'running')
    order by b.updated_at asc
    limit 3
  loop
    begin
      v_done := v_done + coalesce(
        ((public.user_blast_drain(v_blast.id, 120) ->> 'sent')::integer), 0
      );
    exception when others then
      raise warning 'user_blast_jobs failed for %: %', v_blast.id, sqlerrm;
    end;
  end loop;

  return v_done;
end;
$function$;

-- ---------------------------------------------------------------------------
-- Yetkiler
-- ---------------------------------------------------------------------------
revoke all on function public.user_blast_sender_ok(uuid) from public, anon, authenticated;
revoke all on function public.user_blast_access() from public;
revoke all on function public.user_blast_audience(uuid, integer) from public, anon, authenticated;
revoke all on function public.user_blast_result(uuid) from public, anon, authenticated;
revoke all on function public.user_blast_drain(uuid, integer) from public, anon, authenticated;
revoke all on function public.user_blast_jobs() from public, anon, authenticated;

grant execute on function public.user_blast_access() to authenticated, service_role;

grant execute on function public.user_blast_state() to authenticated, service_role;
grant execute on function public.user_blast_templates() to authenticated, service_role;
grant execute on function public.user_blast_template_save(text, uuid) to authenticated, service_role;
grant execute on function public.user_blast_template_delete(uuid) to authenticated, service_role;
grant execute on function public.user_blast_create(text) to authenticated, service_role;
grant execute on function public.user_blast_run(uuid, integer) to authenticated, service_role;
grant execute on function public.user_blast_cancel(uuid) to authenticated, service_role;
grant execute on function public.user_blast_status(uuid) to authenticated, service_role;

grant execute on function public.user_blast_sender_ok(uuid) to service_role;
grant execute on function public.user_blast_audience(uuid, integer) to service_role;
grant execute on function public.user_blast_result(uuid) to service_role;
grant execute on function public.user_blast_drain(uuid, integer) to service_role;
grant execute on function public.user_blast_jobs() to service_role;

-- ---------------------------------------------------------------------------
-- Özellik anahtarı ve zamanlayıcı
-- ---------------------------------------------------------------------------
insert into public.feature_controls (feature_key, enabled)
values ('messages.bulk_send', true)
on conflict (feature_key) do nothing;

do $$
begin
  perform cron.unschedule('user_blast_jobs');
exception when others then
  null;
end
$$;

select cron.schedule('user_blast_jobs', '* * * * *', 'select public.user_blast_jobs()');

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20270314000000', 'user_message_blast', array['select 1'])
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
