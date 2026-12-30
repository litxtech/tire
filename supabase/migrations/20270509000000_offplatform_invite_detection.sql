begin;

-- ---------------------------------------------------------------------------
-- SAKINCALI PLATFORM YÖNLENDİRMESİ (2026-12-29)
--
-- Kullanıcıları Telegram / WhatsApp / Instagram vb. platformlara taşımaya
-- çalışan davetleri iki yüzeyde de tespit eder:
--
--   1) KAYITLI MESAJLAR — mesaj yazılırken mevcut admin_chat_flag_message
--      tetikleyicisi çalışır; bu migration ona "off_platform" kategorisini ve
--      desen taramasını ekler. Sözlük tek başına yetmez (ör. "+90 555 123 45
--      67", "@kullanici", "t.me/..." gibi biçimler kelime listesine sığmaz),
--      bu yüzden admin_offplatform_scan() sözlük + desen eşleşmesini birlikte
--      üretir. Tetikleyici hata fırlatsa bile mesaj gönderimi asla düşmez
--      (mevcut sözleşme korunur).
--
--   2) ARAMA İÇİ SOHBET — görüşme sırasındaki sohbet LiveKit veri kanalıyla
--      anlık taşınır; sunucu görmez. Yeni sürüm istemci her gönderdiği/aldığı
--      metni log_call_chat_message() ile arka planda bildirir (görüşme akışını
--      beklemez, hata olsa bile gönderim etkilenmez). Sunucu aynı taramayı
--      yapar; kayıtlar 30 gün sonra pg_cron ile düşer.
--
-- ADMIN GÖRÜNÜMÜ — yeni "Sakıncalı Platform Yönlendirmesi" ekranı
-- admin_platform_invites() ile iki kaynağı tek listede gösterir; mesaj satırı
-- mevcut sohbet odasına (ChatAudit ?conversation=...), arama satırı
-- admin_call_chat_log() ile o aramanın TÜM yazılarına gider. Tüm tablolar
-- RLS kapalı ve yalnız chat denetimi RPC'lerinden (chats.view) erişilir.
--
-- SÖZLÜK — yeni kategori 'off_platform' (mevcut kategori CHECK'i genişletilir).
-- Mevcut admin_chat_risk_terms() RPC'si tüm kategorileri döndürdüğü için web
-- Sohbet Denetimi'ndeki risk paneli bu kelimeleri otomatik görür.
-- ---------------------------------------------------------------------------

-- 1) Kategori kısıtına 'off_platform' eklenir.
alter table public.admin_chat_risk_terms
  drop constraint if exists admin_chat_risk_terms_category_check;
alter table public.admin_chat_risk_terms
  add constraint admin_chat_risk_terms_category_check
  check (
    category in ('threat', 'blackmail', 'profanity', 'insult', 'sexual', 'hate', 'scam', 'other', 'off_platform')
  );

-- 2) Sözlük: platform adları + doğrudan iletişim kalıpları.
--    severity 3 = doğrudan dışarı çıkarma (adres kısaltması, numara sözcüğü,
--    "başka platform" kalıbı), severity 2 = platform adının geçmesi.
insert into public.admin_chat_risk_terms (term, category, severity, match_prefix)
values
  -- Doğrudan dışarı çıkarma (3)
  ('t.me', 'off_platform', 3, true),
  ('wa.me', 'off_platform', 3, true),
  ('telegram.me', 'off_platform', 3, true),
  ('chat.whatsapp.com', 'off_platform', 3, true),
  ('discord.gg', 'off_platform', 3, true),
  ('discord.com', 'off_platform', 3, true),
  ('wp', 'off_platform', 3, false),
  ('tg', 'off_platform', 3, false),
  ('numaram', 'off_platform', 3, true),
  ('numaran', 'off_platform', 3, true),
  ('telefon numaram', 'off_platform', 3, true),
  ('telefon numaran', 'off_platform', 3, true),
  ('telefon numarasi', 'off_platform', 3, true),
  ('baska platform', 'off_platform', 3, false),
  ('baska uygulama', 'off_platform', 3, false),
  ('disarida konusalim', 'off_platform', 3, false),
  ('disardan konusalim', 'off_platform', 3, false),
  ('disaridan yaz', 'off_platform', 3, false),
  ('buradan konusmayalim', 'off_platform', 3, false),
  ('wp ver', 'off_platform', 3, false),
  ('wp at', 'off_platform', 3, false),
  ('wp yaz', 'off_platform', 3, false),
  -- Platform adları (2)
  ('telegram', 'off_platform', 2, true),
  ('telgram', 'off_platform', 2, true),
  ('whatsapp', 'off_platform', 2, true),
  ('watsapp', 'off_platform', 2, true),
  ('whatsap', 'off_platform', 2, true),
  ('wasap', 'off_platform', 2, true),
  ('instagram', 'off_platform', 2, true),
  ('insta', 'off_platform', 2, true),
  ('snap', 'off_platform', 2, true),
  ('discord', 'off_platform', 2, true),
  ('viber', 'off_platform', 2, true),
  ('tiktok', 'off_platform', 2, true),
  ('onlyfans', 'off_platform', 2, true),
  ('fansly', 'off_platform', 2, true),
  ('twitter', 'off_platform', 2, true),
  ('facebook', 'off_platform', 2, true),
  ('messenger', 'off_platform', 2, true),
  ('wechat', 'off_platform', 2, true),
  ('botim', 'off_platform', 2, true),
  ('skype', 'off_platform', 2, true)
on conflict do nothing;

-- 3) Ortak tarayıcı: sözlük (off_platform) + desen eşleşmesi.
--    admin_chat_norm noktalama işaretlerini boşluğa çevirir; bu yüzden
--    "+90 555 123 45 67", "@kullanici", "t.me/..." gibi biçimler HAM metin
--    üzerinde yakalanır. Dönen satırlar (term, normalized, severity).
create or replace function public.admin_offplatform_scan(p_body text)
returns table (term text, normalized text, severity smallint)
language plpgsql
stable
set search_path = public, pg_temp
as $fn$
declare
  v_raw text;
  v_norm text := public.admin_chat_norm(p_body);
  v_m text[];
  v_t text;
  v_digits text;
begin
  v_raw := translate(
    lower(translate(coalesce(p_body, ''), 'İIŞĞÜÖÇ', 'iisguoc')),
    'ışğüöçâáàäãåéèëêíìïîóòôõúùûñýÿ',
    'isguocaaaaaaeeeeiiiioooouuunyy'
  );

  if coalesce(v_norm, '') = '' or coalesce(v_raw, '') = '' then
    return;
  end if;

  -- Sözlük eşleşmeleri (platform adları, kalıplar).
  return query
    select t.term, t.normalized, t.severity
    from public.admin_chat_risk_terms t
    where t.active
      and t.category = 'off_platform'
      and t.normalized <> ''
      and (
        (t.match_prefix and (' ' || v_norm) like '% ' || t.normalized || '%')
        or (not t.match_prefix and (' ' || v_norm || ' ') like '% ' || t.normalized || ' %')
      );

  -- E-posta adresleri.
  for v_m in select regexp_matches(v_raw, '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}', 'g') loop
    v_t := left(v_m[1], 80);
    term := v_t;
    normalized := public.admin_chat_norm(v_t);
    severity := 3;
    return next;
  end loop;

  -- @kullanıcı adları (e-posta içindeki @ hariç).
  for v_m in select regexp_matches(v_raw, '(^|[^a-z0-9._%+-])@([a-z0-9_.]{3,32})', 'g') loop
    v_t := '@' || rtrim(v_m[2], '.');
    if char_length(v_t) >= 4 then
      term := left(v_t, 80);
      normalized := public.admin_chat_norm(term);
      severity := 3;
      return next;
    end if;
  end loop;

  -- Bilinen platform alan adları (şemalı veya şemasız).
  for v_m in select regexp_matches(
    v_raw,
    '(t\.me|telegram\.me|wa\.me|chat\.whatsapp\.com|discord\.gg|discord\.com|instagr\.am|instagram\.com|snapchat\.com|tiktok\.com|onlyfans\.com|viber\.com|signal\.me|telegram\.org)(/[^[:space:]]*)?',
    'g'
  ) loop
    v_t := left(v_m[1] || coalesce(v_m[2], ''), 80);
    term := v_t;
    normalized := public.admin_chat_norm(v_t);
    severity := 3;
    return next;
  end loop;

  -- Genel dış bağlantılar (kendi alan adlarımız hariç).
  for v_m in select regexp_matches(v_raw, '(https?://[^[:space:]]+|www\.[^[:space:]]+)', 'g') loop
    v_t := left(v_m[1], 80);
    continue when v_t like '%sigochat.com%' or v_t like '%litxtech.com%';
    term := v_t;
    normalized := public.admin_chat_norm(v_t);
    severity := 2;
    return next;
  end loop;

  -- Telefon numaraları: ayraçlı/ayraçsız 10-15 hane (tutar biçimleri hariç).
  for v_m in select regexp_matches(v_raw, '(\+?[0-9][0-9[:space:].()-]{7,}[0-9])', 'g') loop
    v_t := btrim(v_m[1]);
    continue when position(':' in v_t) > 0;
    continue when v_t ~ '^[0-9.]+$';
    v_digits := regexp_replace(v_t, '[^0-9]', '', 'g');
    continue when char_length(v_digits) < 10 or char_length(v_digits) > 15;
    term := left(v_t, 80);
    normalized := v_digits;
    severity := 3;
    return next;
  end loop;
end;
$fn$;

revoke all on function public.admin_offplatform_scan(text) from public, anon, authenticated;

-- 4) Mesaj tetikleyicisi: mevcut sözlük taraması korunur; off_platform
--    satırları artık tarayıcıdan (sözlük + desen) tek yerde gelir.
create or replace function public.admin_chat_flag_message()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_norm text;
begin
  begin
    delete from public.admin_chat_message_flags
    where message_id = new.id;

    if new.body is null then
      return new;
    end if;

    v_norm := public.admin_chat_norm(new.body);
    if v_norm = '' then
      return new;
    end if;

    insert into public.admin_chat_message_flags (
      message_id, conversation_id, term, normalized, category, severity
    )
    select
      new.id, new.conversation_id, t.term, t.normalized, t.category, t.severity
    from public.admin_chat_risk_terms t
    where t.active
      and t.normalized <> ''
      and t.category <> 'off_platform'
      and (
        (t.match_prefix and (' ' || v_norm) like '% ' || t.normalized || '%')
        or (not t.match_prefix and (' ' || v_norm || ' ') like '% ' || t.normalized || ' %')
      )
    on conflict (message_id, term) do nothing;

    insert into public.admin_chat_message_flags (
      message_id, conversation_id, term, normalized, category, severity
    )
    select
      new.id, new.conversation_id, s.term, s.normalized, 'off_platform', s.severity
    from public.admin_offplatform_scan(new.body) s
    on conflict (message_id, term) do nothing;
  exception when others then
    -- Denetim taraması hiçbir koşulda kullanıcı mesajlaşmasını düşürmez.
    raise warning 'admin chat flag failed for message %: %', new.id, sqlerrm;
  end;

  return new;
end;
$fn$;

-- Mevcut mesajlar için tek seferlik desen taraması (sözlük satırları zaten
-- tetikleyiciyle yazılmıştı; on conflict yineleri tekrarlamaz).
insert into public.admin_chat_message_flags (
  message_id, conversation_id, term, normalized, category, severity
)
select m.id, m.conversation_id, s.term, s.normalized, 'off_platform', s.severity
from public.messages m
cross join lateral public.admin_offplatform_scan(m.body) s
where m.body is not null
on conflict (message_id, term) do nothing;

create index if not exists admin_chat_message_flags_category_idx
  on public.admin_chat_message_flags (category, created_at desc);

-- 5) Arama içi sohbet kayıtları (ephemeral sohbetin sunucudaki denetim kopyası).
create table if not exists public.call_chat_logs (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references public.calls (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  client_id uuid not null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  unique (call_id, client_id)
);

create index if not exists call_chat_logs_call_idx on public.call_chat_logs (call_id, created_at, id);
create index if not exists call_chat_logs_time_idx on public.call_chat_logs (created_at desc);

alter table public.call_chat_logs enable row level security;
revoke all on public.call_chat_logs from anon, authenticated;

create table if not exists public.call_chat_flags (
  call_message_id uuid not null references public.call_chat_logs (id) on delete cascade,
  call_id uuid not null references public.calls (id) on delete cascade,
  sender_id uuid not null,
  term text not null,
  normalized text not null,
  category text not null,
  severity smallint not null check (severity between 1 and 4),
  created_at timestamptz not null default now(),
  primary key (call_message_id, term)
);

create index if not exists call_chat_flags_time_idx on public.call_chat_flags (created_at desc);
create index if not exists call_chat_flags_call_idx on public.call_chat_flags (call_id, severity desc);

alter table public.call_chat_flags enable row level security;
revoke all on public.call_chat_flags from anon, authenticated;

-- 6) İstemci bildirimi: arama içi sohbet metnini kaydeder + tarar.
--    p_sender_id: mesajı yazan taraf. Gönderen kendi kimliğini, alıcı karşı
--    tarafın kimliğini bildirir; iki taraf da aynı client_id'yi yollar, tek
--    satır oluşur (call_id, client_id benzersiz). Hata asla çağıranın arama
--    akışına yansımaz.
create or replace function public.log_call_chat_message(
  p_call_id uuid,
  p_client_id uuid,
  p_sender_id uuid,
  p_body text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_uid uuid := auth.uid();
  v_body text := btrim(coalesce(p_body, ''));
  v_sender uuid := coalesce(p_sender_id, auth.uid());
  v_row public.call_chat_logs;
begin
  if v_uid is null or p_call_id is null or p_client_id is null then
    return;
  end if;
  if v_body = '' then
    return;
  end if;
  v_body := left(v_body, 1000);

  begin
    if not exists (
      select 1 from public.calls c
      where c.id = p_call_id and (c.caller_id = v_uid or c.callee_id = v_uid)
    ) then
      return;
    end if;
    if not exists (
      select 1 from public.calls c
      where c.id = p_call_id
        and (c.caller_id = v_sender or c.callee_id = v_sender)
    ) then
      return;
    end if;

    insert into public.call_chat_logs as l (call_id, sender_id, client_id, body)
    values (p_call_id, v_sender, p_client_id, v_body)
    on conflict (call_id, client_id) do nothing
    returning l.* into v_row;

    if v_row.id is null then
      return;
    end if;

    insert into public.call_chat_flags (
      call_message_id, call_id, sender_id, term, normalized, category, severity
    )
    select v_row.id, p_call_id, v_row.sender_id, s.term, s.normalized, 'off_platform', s.severity
    from public.admin_offplatform_scan(v_row.body) s
    on conflict (call_message_id, term) do nothing;
  exception when others then
    raise warning 'call chat log failed for call %: %', p_call_id, sqlerrm;
  end;
end;
$fn$;

revoke all on function public.log_call_chat_message(uuid, uuid, uuid, text) from public, anon;
grant execute on function public.log_call_chat_message(uuid, uuid, uuid, text) to authenticated;

-- 7) Admin: Sakıncalı Platform Yönlendirmesi listesi (iki kaynak bir arada).
create or replace function public.admin_platform_invites(
  p_source text default null,
  p_search text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 40,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_source text := nullif(btrim(lower(coalesce(p_source, ''))), '');
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_like text;
  v_limit integer := least(greatest(coalesce(p_limit, 40), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_total integer;
  v_counts jsonb;
  v_rows jsonb;
begin
  perform public.admin_require('chats.view');

  if v_source is not null and v_source not in ('message', 'call') then
    v_source := null;
  end if;
  if v_search is not null then
    if char_length(v_search) > 200 then
      v_search := left(v_search, 200);
    end if;
    v_like := '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  with flags as (
    select
      'message'::text as source,
      f.message_id as ref_id,
      f.conversation_id,
      null::uuid as call_id,
      m.sender_id,
      m.body,
      m.created_at as message_at,
      f.created_at as flagged_at,
      f.term,
      f.severity
    from public.admin_chat_message_flags f
    join public.messages m on m.id = f.message_id
    where f.category = 'off_platform'
      and (p_from is null or f.created_at >= p_from)
      and (p_to is null or f.created_at <= p_to)
    union all
    select
      'call'::text,
      l.id,
      null::uuid,
      f.call_id,
      l.sender_id,
      l.body,
      l.created_at,
      f.created_at,
      f.term,
      f.severity
    from public.call_chat_flags f
    join public.call_chat_logs l on l.id = f.call_message_id
    where (p_from is null or f.created_at >= p_from)
      and (p_to is null or f.created_at <= p_to)
  ),
  searched as (
    select fl.*
    from flags fl
    where v_like is null
      or fl.term ilike v_like
      or coalesce(fl.body, '') ilike v_like
      or fl.ref_id::text ilike v_like
      or coalesce(fl.conversation_id::text, '') ilike v_like
      or coalesce(fl.call_id::text, '') ilike v_like
      or fl.sender_id::text ilike v_like
      or exists (
        select 1 from public.profiles p
        where p.id = fl.sender_id
          and (
            coalesce(p.username, '') ilike v_like
            or coalesce(p.first_name, '') ilike v_like
            or coalesce(p.last_name, '') ilike v_like
          )
      )
  ),
  scoped as (
    select s.*
    from searched s
    where v_source is null or s.source = v_source
  ),
  grouped as (
    select
      source,
      ref_id,
      conversation_id,
      call_id,
      sender_id,
      body,
      message_at,
      max(flagged_at) as flagged_at,
      max(severity)::int as max_severity,
      jsonb_agg(
        jsonb_build_object('term', term, 'severity', severity)
        order by severity desc, term
      ) as terms
    from scoped
    group by source, ref_id, conversation_id, call_id, sender_id, body, message_at
  ),
  ranked as (
    select g.*, row_number() over (order by g.flagged_at desc, g.ref_id) as rn
    from grouped g
  ),
  page as (
    select r.*, p.username, p.first_name, p.last_name, p.avatar_url
    from ranked r
    left join public.profiles p on p.id = r.sender_id
    where r.rn > v_offset and r.rn <= v_offset + v_limit
  )
  select
    (select count(*)::int from ranked),
    (
      select jsonb_build_object(
        'message', count(*) filter (where source = 'message'),
        'call', count(*) filter (where source = 'call'),
        'total', count(*)
      )
      from (select distinct source, ref_id from searched) c
    ),
    (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'source', page.source,
            'ref_id', page.ref_id,
            'conversation_id', page.conversation_id,
            'call_id', page.call_id,
            'sender_id', page.sender_id,
            'sender_username', page.username,
            'sender_first_name', page.first_name,
            'sender_last_name', page.last_name,
            'sender_avatar_url', page.avatar_url,
            'body', left(coalesce(page.body, ''), 1000),
            'message_at', page.message_at,
            'flagged_at', page.flagged_at,
            'max_severity', page.max_severity,
            'terms', page.terms
          )
          order by page.rn
        ),
        '[]'::jsonb
      )
      from page
    )
  into v_total, v_counts, v_rows;

  return jsonb_build_object(
    'total', v_total,
    'counts', v_counts,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$fn$;

revoke all on function public.admin_platform_invites(text, text, timestamptz, timestamptz, integer, integer) from public, anon;
grant execute on function public.admin_platform_invites(text, text, timestamptz, timestamptz, integer, integer) to authenticated;

-- 8) Admin: bir aramanın TÜM sohbet yazıları (işaretli olanlar dahil).
create or replace function public.admin_call_chat_log(p_call_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_call jsonb;
  v_messages jsonb;
begin
  perform public.admin_require('chats.view');

  if p_call_id is null then
    raise exception 'call_not_found' using errcode = 'P0002';
  end if;

  select jsonb_build_object(
    'id', c.id,
    'room_name', c.room_name,
    'status', c.status::text,
    'caller_id', c.caller_id,
    'callee_id', c.callee_id,
    'created_at', c.created_at,
    'answered_at', c.answered_at,
    'ended_at', c.ended_at,
    'duration_seconds', c.duration_seconds,
    'end_reason', c.end_reason::text
  )
  into v_call
  from public.calls c
  where c.id = p_call_id;

  if v_call is null then
    raise exception 'call_not_found' using errcode = 'P0002';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', x.id,
        'sender_id', x.sender_id,
        'sender_username', x.username,
        'sender_first_name', x.first_name,
        'sender_last_name', x.last_name,
        'sender_avatar_url', x.avatar_url,
        'body', x.body,
        'created_at', x.created_at,
        'flags', x.flags
      )
      order by x.created_at, x.id
    ),
    '[]'::jsonb
  )
  into v_messages
  from (
    select
      l.id,
      l.sender_id,
      p.username,
      p.first_name,
      p.last_name,
      p.avatar_url,
      l.body,
      l.created_at,
      (
        select coalesce(
          jsonb_agg(
            jsonb_build_object('term', f.term, 'severity', f.severity)
            order by f.severity desc, f.term
          ),
          '[]'::jsonb
        )
        from public.call_chat_flags f
        where f.call_message_id = l.id
      ) as flags
    from public.call_chat_logs l
    left join public.profiles p on p.id = l.sender_id
    where l.call_id = p_call_id
  ) x;

  return jsonb_build_object('call', v_call, 'messages', v_messages);
end;
$fn$;

revoke all on function public.admin_call_chat_log(uuid) from public, anon;
grant execute on function public.admin_call_chat_log(uuid) to authenticated;

-- 9) 30 günlük saklama: eski arama içi sohbet kayıtları saatlik düşer.
create or replace function public.call_chat_logs_prune()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_deleted integer;
begin
  delete from public.call_chat_logs
  where created_at < now() - interval '30 days';
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$fn$;

revoke all on function public.call_chat_logs_prune() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'call_chat_logs_prune',
      '40 * * * *',
      $job$select public.call_chat_logs_prune();$job$
    );
  end if;
exception when others then
  raise notice 'call_chat_logs_prune zamanlanamadı: %', sqlerrm;
end $$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270509000000', 'offplatform_invite_detection')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
