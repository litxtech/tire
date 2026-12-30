begin;

-- ---------------------------------------------------------------------------
-- Admin sohbet denetimi (2026-12-27)
--
-- Amaç:
--   * Yetkili yöneticiler tüm kullanıcı sohbetlerini salt okunur görüntüler.
--   * Küfür, hakaret, şantaj ve tehdit içeren kelimeler dereceye göre
--     listelenir; kelimeye tıklanınca o kelimeyi içeren sohbetler filtrelenir.
--   * Sohbet açmak mesaj göndermez, değiştirmez, silmez; yalnızca denetim
--     kaydına `chat_audit.view` olayı yazar.
--   * Okuma yükü kontrollü kalsın diye risk taraması mesaj yazılırken
--     (trigger) önceden hesaplanır; listeleme sayfalanır, mesajlar parça
--     parça (before imleciyle) çekilir.
--
-- Güvenlik:
--   * Yeni `chats.view` izni yalnızca süper admin (otomatik), admin ve
--     moderatör rollerine verilir; izin kataloğu/rol tablosu üzerinden
--     yönetici başına ayrıca verilebilir/kaldırılabilir.
--   * Risk sözlüğü ve mesaj bayrakları tabloları istemciye tamamen kapalıdır
--     (RLS açık + tablo yetkileri geri alınmış); erişim yalnızca izin
--     kontrollü SECURITY DEFINER RPC'lerden yapılır.
--   * Tetikleyici hata fırlatsa bile normal mesaj gönderimi asla düşmez.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 1) Yetki kataloğu + rol atamaları
-- ---------------------------------------------------------------------------
insert into public.admin_permissions_catalog (permission, description)
values (
  'chats.view',
  'Sohbet denetimi: tüm kullanıcı sohbetlerini salt okunur görüntüleme, risk kelimelerini inceleme'
)
on conflict (permission) do nothing;

insert into public.admin_role_permissions (role, permission)
values
  ('super_admin', 'chats.view'),
  ('admin', 'chats.view'),
  ('moderator', 'chats.view')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 2) Türkçe duyarlı normalize fonksiyonu
--    "İ/ı/ş/ğ/ü/ö/ç" ve yaygın aksanlar sadeleştirilir; noktalama boşluğa
--    döner. Hem risk kelimeleri hem arama eşleşmesi aynı dili konuşur.
-- ---------------------------------------------------------------------------
create or replace function public.admin_chat_norm(p_text text)
returns text
language sql
immutable
parallel safe
set search_path = public, pg_temp
as $$
  select btrim(
    regexp_replace(
      translate(
        lower(translate(coalesce(p_text, ''), 'İIŞĞÜÖÇ', 'iisguoc')),
        'ışğüöçâáàäãåéèëêíìïîóòôõúùûñýÿ',
        'isguocaaaaaaeeeeiiiioooouuunyy'
      ),
      '[^a-z0-9]+',
      ' ',
      'g'
    )
  );
$$;

revoke all on function public.admin_chat_norm(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) Risk kelime sözlüğü
--    severity: 4 kritik, 3 yüksek, 2 orta, 1 düşük.
--    match_prefix=true ise kelime başı eşleşir (çekim eklerini yakalar);
--    false ise tam kelime/ifade eşleşir (yanlış pozitifi azaltır).
-- ---------------------------------------------------------------------------
create table public.admin_chat_risk_terms (
  term text primary key check (char_length(term) between 2 and 80),
  normalized text generated always as (public.admin_chat_norm(term)) stored,
  category text not null check (
    category in ('threat', 'blackmail', 'profanity', 'insult', 'sexual', 'hate', 'scam', 'other')
  ),
  severity smallint not null check (severity between 1 and 4),
  match_prefix boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index admin_chat_risk_terms_normalized_key
  on public.admin_chat_risk_terms (normalized);
create index admin_chat_risk_terms_severity_idx
  on public.admin_chat_risk_terms (severity desc, active);

insert into public.admin_chat_risk_terms (term, category, severity, match_prefix)
values
  -- KRİTİK (4): ölüm, ciddi yaralama, cinsel şiddet tehditleri
  ('öldür', 'threat', 4, true),
  ('gebert', 'threat', 4, true),
  ('bıçakla', 'threat', 4, true),
  ('seni keserim', 'threat', 4, false),
  ('seni keseceğim', 'threat', 4, false),
  ('seni doğra', 'threat', 4, true),
  ('kafanı kır', 'threat', 4, true),
  ('burnunu kır', 'threat', 4, true),
  ('ağzını kır', 'threat', 4, true),
  ('seni sakat bırak', 'threat', 4, true),
  ('seni vur', 'threat', 4, true),
  ('seni boğ', 'threat', 4, true),
  ('seni kaçır', 'threat', 4, true),
  ('seni rehin', 'threat', 4, true),
  ('seni asarım', 'threat', 4, false),
  ('evini basarım', 'threat', 4, false),
  ('evini basacağım', 'threat', 4, false),
  ('evini yakarım', 'threat', 4, false),
  ('evini yakacağım', 'threat', 4, false),
  ('seni yok edeceğim', 'threat', 4, false),
  ('seni yok ederim', 'threat', 4, false),
  ('canını alırım', 'threat', 4, false),
  ('canını alacağım', 'threat', 4, false),
  ('canına okurum', 'threat', 4, false),
  ('canına okuyacağım', 'threat', 4, false),
  ('kanını dökeceğim', 'threat', 4, false),
  ('kanını dökerim', 'threat', 4, false),
  ('pişman edeceğim', 'threat', 4, false),
  ('seni bitireceğim', 'threat', 4, false),
  ('seni bitiririm', 'threat', 4, false),
  ('seni mahvedeceğim', 'threat', 4, false),
  ('seni mahvederim', 'threat', 4, false),
  ('seni yakacağım', 'threat', 4, false),
  ('seni yakarım', 'threat', 4, false),
  ('vururum seni', 'threat', 4, false),
  ('tecavüz', 'sexual', 4, true),
  ('ırzına geç', 'sexual', 4, true),
  ('kill you', 'threat', 4, false),
  ('murder you', 'threat', 4, false),
  ('shoot you', 'threat', 4, false),
  ('stab you', 'threat', 4, false),
  ('rape you', 'sexual', 4, false),

  -- YÜKSEK (3): şantaj, ifşa, tehdit, taciz
  ('şantaj', 'blackmail', 3, true),
  ('ifşa', 'blackmail', 3, true),
  ('fotoğraflarını yayarım', 'blackmail', 3, false),
  ('fotoğraflarını yayacağım', 'blackmail', 3, false),
  ('fotoğraflarını dağıtırım', 'blackmail', 3, false),
  ('fotoğraflarını herkese gönderirim', 'blackmail', 3, false),
  ('videonu yayarım', 'blackmail', 3, false),
  ('videonu yayacağım', 'blackmail', 3, false),
  ('videonu herkese gönderirim', 'blackmail', 3, false),
  ('görüntülerini yayarım', 'blackmail', 3, false),
  ('görüntülerini yayacağım', 'blackmail', 3, false),
  ('görüntülerini herkese gönderirim', 'blackmail', 3, false),
  ('herkese gönderirim', 'blackmail', 3, false),
  ('herkese atarım', 'blackmail', 3, false),
  ('para vermezsen', 'blackmail', 3, false),
  ('para göndermezsen', 'blackmail', 3, false),
  ('para yatırmazsan', 'blackmail', 3, false),
  ('ödeme yapmazsan', 'blackmail', 3, false),
  ('ödemezsen', 'blackmail', 3, false),
  ('rezil ederim', 'blackmail', 3, false),
  ('rezil edeceğim', 'blackmail', 3, false),
  ('ailene söylerim', 'blackmail', 3, false),
  ('ailene gönderirim', 'blackmail', 3, false),
  ('ailene atarım', 'blackmail', 3, false),
  ('blackmail', 'blackmail', 3, false),
  ('expose you', 'blackmail', 3, false),
  ('i will expose', 'blackmail', 3, false),
  ('share your photos', 'blackmail', 3, false),
  ('rahatsız edeceğim', 'threat', 3, false),
  ('seni döverim', 'threat', 3, false),
  ('seni döveceğim', 'threat', 3, false),
  ('döverim seni', 'threat', 3, false),
  ('suratını dağıtırım', 'threat', 3, false),
  ('suratını dağıtacağım', 'threat', 3, false),
  ('seni bulurum', 'threat', 3, false),
  ('seni bulacağım', 'threat', 3, false),
  ('beat you', 'threat', 3, false),
  ('taciz edeceğim', 'sexual', 3, false),
  ('taciz ederim', 'sexual', 3, false),

  -- ORTA (2): ağır küfür ve hakaretler
  ('orospu', 'profanity', 2, true),
  ('piç', 'profanity', 2, true),
  ('şerefsiz', 'profanity', 2, true),
  ('namussuz', 'profanity', 2, true),
  ('kahpe', 'profanity', 2, true),
  ('kaltak', 'profanity', 2, true),
  ('sürtük', 'profanity', 2, true),
  ('fahişe', 'profanity', 2, true),
  ('pezevenk', 'profanity', 2, true),
  ('gavat', 'profanity', 2, true),
  ('ibne', 'profanity', 2, true),
  ('yavşak', 'profanity', 2, true),
  ('puşt', 'profanity', 2, true),
  ('siktir', 'profanity', 2, true),
  ('sike', 'profanity', 2, true),
  ('sikim', 'profanity', 2, true),
  ('sikik', 'profanity', 2, true),
  ('sikilmiş', 'profanity', 2, true),
  ('siktiğimin', 'profanity', 2, true),
  ('sikmiş', 'profanity', 2, true),
  ('sikti', 'profanity', 2, false),
  ('amına koy', 'profanity', 2, true),
  ('amcık', 'profanity', 2, true),
  ('yarrak', 'profanity', 2, true),
  ('taşak', 'profanity', 2, true),
  ('taşşak', 'profanity', 2, true),
  ('hassiktir', 'profanity', 2, true),
  ('hassikome', 'profanity', 2, true),
  ('fuck', 'profanity', 2, true),
  ('motherfucker', 'profanity', 2, true),
  ('bitch', 'profanity', 2, true),
  ('asshole', 'profanity', 2, true),
  ('cunt', 'profanity', 2, true),
  ('whore', 'profanity', 2, true),
  ('slut', 'profanity', 2, true),
  ('bastard', 'profanity', 2, true),
  ('dickhead', 'profanity', 2, true),

  -- DÜŞÜK (1): hafif hakaret / kaba söz
  ('bok', 'profanity', 1, false),
  ('boktan', 'profanity', 1, true),
  ('aptal', 'insult', 1, true),
  ('salak', 'insult', 1, true),
  ('gerizekalı', 'insult', 1, true),
  ('beyinsiz', 'insult', 1, true),
  ('cahil', 'insult', 1, true),
  ('hıyar', 'insult', 1, true),
  ('şapşal', 'insult', 1, true),
  ('dangalak', 'insult', 1, true),
  ('ezik', 'insult', 1, true),
  ('keko', 'insult', 1, true),
  ('hödük', 'insult', 1, true),
  ('terbiyesiz', 'insult', 1, true),
  ('ahlaksız', 'insult', 1, true),
  ('densiz', 'insult', 1, true),
  ('küstah', 'insult', 1, true),
  ('köpek herif', 'insult', 1, false),
  ('hayvan herif', 'insult', 1, false),
  ('idiot', 'insult', 1, true),
  ('stupid', 'insult', 1, true),
  ('moron', 'insult', 1, true),
  ('loser', 'insult', 1, true),
  ('dumb', 'insult', 1, true)
on conflict (normalized) do nothing;

-- ---------------------------------------------------------------------------
-- 4) Mesaj risk bayrakları
--    Her mesaj için eşleşen kelimeler bir kez hesaplanır; listeleme ve
--    sayımlar bu tablodan okunur (tam mesaj taraması yapılmaz).
-- ---------------------------------------------------------------------------
create table public.admin_chat_message_flags (
  message_id uuid not null references public.messages (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  term text not null,
  normalized text not null,
  category text not null,
  severity smallint not null check (severity between 1 and 4),
  created_at timestamptz not null default now(),
  primary key (message_id, term)
);

create index admin_chat_message_flags_conv_idx
  on public.admin_chat_message_flags (conversation_id, severity desc);
create index admin_chat_message_flags_norm_idx
  on public.admin_chat_message_flags (normalized, conversation_id);
create index admin_chat_message_flags_term_idx
  on public.admin_chat_message_flags (term);

create or replace function public.admin_chat_flag_message()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
      and (
        (t.match_prefix and (' ' || v_norm) like '% ' || t.normalized || '%')
        or (not t.match_prefix and (' ' || v_norm || ' ') like '% ' || t.normalized || ' %')
      )
    on conflict (message_id, term) do nothing;
  exception when others then
    -- Denetim taraması hiçbir koşulda kullanıcı mesajlaşmasını düşürmez.
    raise warning 'admin chat flag failed for message %: %', new.id, sqlerrm;
  end;

  return new;
end;
$$;

revoke all on function public.admin_chat_flag_message() from public, anon, authenticated;

drop trigger if exists admin_chat_flag_message_trg on public.messages;
create trigger admin_chat_flag_message_trg
after insert or update of body on public.messages
for each row execute function public.admin_chat_flag_message();

-- Mevcut mesajlar için tek seferlik tarama (dry-run sırasında da çalışır).
-- Normalize metin mesaj başına bir kez hesaplanır; kelime sözlüğüyle
-- eşleştirme önceden hesaplanmış metin üzerinden yapılır.
with norms as materialized (
  select
    m.id,
    m.conversation_id,
    public.admin_chat_norm(m.body) as norm
  from public.messages m
  where m.body is not null
)
insert into public.admin_chat_message_flags (
  message_id, conversation_id, term, normalized, category, severity
)
select
  n.id, n.conversation_id, t.term, t.normalized, t.category, t.severity
from norms n
join public.admin_chat_risk_terms t
  on t.active
  and t.normalized <> ''
  and (
    (t.match_prefix and (' ' || n.norm) like '% ' || t.normalized || '%')
    or (not t.match_prefix and (' ' || n.norm || ' ') like '% ' || t.normalized || ' %')
  )
where n.norm <> ''
on conflict (message_id, term) do nothing;

-- Risk tabloları yalnızca sunucu RPC'lerine açıktır.
alter table public.admin_chat_risk_terms enable row level security;
alter table public.admin_chat_message_flags enable row level security;
revoke all on public.admin_chat_risk_terms from anon, authenticated;
revoke all on public.admin_chat_message_flags from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5) Risk kelime özeti (dereceye göre sıralı, eşleşme sayılarıyla)
-- ---------------------------------------------------------------------------
create or replace function public.admin_chat_risk_terms()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_out jsonb;
begin
  perform public.admin_require('chats.view');

  select coalesce(jsonb_agg(row_data order by severity desc, message_count desc, term), '[]'::jsonb)
  into v_out
  from (
    select
      t.term,
      t.category,
      t.severity,
      t.match_prefix,
      coalesce(count(f.message_id), 0)::int as message_count,
      count(distinct f.conversation_id)::int as conversation_count,
      max(m.created_at) as last_matched_at,
      jsonb_build_object(
        'term', t.term,
        'category', t.category,
        'severity', t.severity,
        'match_prefix', t.match_prefix,
        'message_count', coalesce(count(f.message_id), 0)::int,
        'conversation_count', count(distinct f.conversation_id)::int,
        'last_matched_at', max(m.created_at)
      ) as row_data
    from public.admin_chat_risk_terms t
    left join public.admin_chat_message_flags f
      on f.term = t.term and f.normalized = t.normalized
    left join public.messages m on m.id = f.message_id
    where t.active
    group by t.term, t.category, t.severity, t.match_prefix
  ) s;

  return v_out;
end;
$$;

revoke all on function public.admin_chat_risk_terms() from public, anon;
grant execute on function public.admin_chat_risk_terms() to authenticated;

-- ---------------------------------------------------------------------------
-- 6) Sohbet listesi (sayfalı, aranabilir, risk/detay filtreli)
-- ---------------------------------------------------------------------------
create or replace function public.admin_chat_conversations(
  p_search text default null,
  p_user_id uuid default null,
  p_kind text default null,
  p_risk_term text default null,
  p_min_severity smallint default null,
  p_message_kind text default null,
  p_has_media boolean default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_sort text default 'recent',
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_like text;
  v_norm_search text;
  v_risk_norm text := nullif(public.admin_chat_norm(coalesce(p_risk_term, '')), '');
  v_kind text := nullif(btrim(coalesce(p_kind, '')), '');
  v_message_kind text := nullif(btrim(coalesce(p_message_kind, '')), '');
  v_sort text := coalesce(nullif(btrim(coalesce(p_sort, '')), ''), 'recent');
  v_limit integer := least(greatest(coalesce(p_limit, 25), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_tsq tsquery;
  v_total integer;
  v_rows jsonb;
begin
  perform public.admin_require('chats.view');

  if v_search is not null then
    if char_length(v_search) > 200 then
      v_search := left(v_search, 200);
    end if;
    v_like := '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
    v_norm_search := public.admin_chat_norm(v_search);
    begin
      v_tsq := websearch_to_tsquery('simple', v_search);
    exception when others then
      v_tsq := null;
    end;
  end if;

  with risk_all as (
    select
      f.conversation_id,
      max(f.severity)::int as risk_max,
      count(*)::int as risk_hits
    from public.admin_chat_message_flags f
    group by f.conversation_id
  ),
  base as (
    select
      c.id,
      c.kind,
      c.title,
      c.avatar_url,
      c.last_message_at,
      c.last_message_preview,
      c.last_message_kind,
      c.created_at,
      coalesce(r.risk_max, 0) as risk_max,
      coalesce(r.risk_hits, 0) as risk_hits
    from public.conversations c
    left join risk_all r on r.conversation_id = c.id
    where
      (v_kind is null or c.kind = v_kind)
      and (p_from is null or c.last_message_at >= p_from)
      and (p_to is null or c.last_message_at <= p_to)
      and (
        p_user_id is null
        or exists (
          select 1 from public.conversation_participants cp
          where cp.conversation_id = c.id and cp.user_id = p_user_id
        )
      )
      and (
        v_risk_norm is null
        or exists (
          select 1 from public.admin_chat_message_flags f
          where f.conversation_id = c.id and f.normalized = v_risk_norm
        )
      )
      and (
        p_min_severity is null or p_min_severity <= 0
        or coalesce(r.risk_max, 0) >= p_min_severity
      )
      and (
        v_message_kind is null
        or exists (
          select 1 from public.messages m
          where m.conversation_id = c.id and m.kind = v_message_kind
        )
      )
      and (
        p_has_media is not true
        or exists (
          select 1
          from public.messages m
          join public.message_attachments a on a.message_id = m.id
          where m.conversation_id = c.id
        )
      )
      and (
        v_search is null
        or c.id::text ilike v_like
        or coalesce(c.title, '') ilike v_like
        or coalesce(c.last_message_preview, '') ilike v_like
        or (
          v_norm_search is not null and v_norm_search <> ''
          and position(
            v_norm_search in public.admin_chat_norm(
              coalesce(c.title, '') || ' ' || coalesce(c.last_message_preview, '')
            )
          ) > 0
        )
        or exists (
          select 1
          from public.conversation_participants cp
          left join public.profiles p on p.id = cp.user_id
          where cp.conversation_id = c.id
            and (
              coalesce(p.username, '') ilike v_like
              or coalesce(p.username_lower, '') ilike v_like
              or coalesce(p.first_name, '') ilike v_like
              or coalesce(p.last_name, '') ilike v_like
              or (
                coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')
              ) ilike v_like
              or (
                v_norm_search is not null and v_norm_search <> ''
                and position(
                  v_norm_search in public.admin_chat_norm(
                    coalesce(p.username, '') || ' ' || coalesce(p.first_name, '') || ' ' ||
                    coalesce(p.last_name, '') || ' ' || cp.user_id::text
                  )
                ) > 0
              )
            )
        )
        or exists (
          select 1 from public.messages m
          where m.conversation_id = c.id
            and (
              (v_tsq is not null and m.search_vector @@ v_tsq)
              or coalesce(m.body, '') ilike v_like
            )
        )
        or exists (
          select 1 from public.admin_chat_message_flags f
          where f.conversation_id = c.id
            and (
              f.term ilike v_like
              or (
                v_norm_search is not null and v_norm_search <> ''
                and f.normalized like '%' || v_norm_search || '%'
              )
            )
        )
      )
  )
  select count(*)::int into v_total from base;

  with risk_all as (
    select
      f.conversation_id,
      max(f.severity)::int as risk_max,
      count(*)::int as risk_hits
    from public.admin_chat_message_flags f
    group by f.conversation_id
  ),
  base as (
    select
      c.id,
      c.kind,
      c.title,
      c.avatar_url,
      c.last_message_at,
      c.last_message_preview,
      c.last_message_kind,
      c.created_at,
      coalesce(r.risk_max, 0) as risk_max,
      coalesce(r.risk_hits, 0) as risk_hits
    from public.conversations c
    left join risk_all r on r.conversation_id = c.id
    where
      (v_kind is null or c.kind = v_kind)
      and (p_from is null or c.last_message_at >= p_from)
      and (p_to is null or c.last_message_at <= p_to)
      and (
        p_user_id is null
        or exists (
          select 1 from public.conversation_participants cp
          where cp.conversation_id = c.id and cp.user_id = p_user_id
        )
      )
      and (
        v_risk_norm is null
        or exists (
          select 1 from public.admin_chat_message_flags f
          where f.conversation_id = c.id and f.normalized = v_risk_norm
        )
      )
      and (
        p_min_severity is null or p_min_severity <= 0
        or coalesce(r.risk_max, 0) >= p_min_severity
      )
      and (
        v_message_kind is null
        or exists (
          select 1 from public.messages m
          where m.conversation_id = c.id and m.kind = v_message_kind
        )
      )
      and (
        p_has_media is not true
        or exists (
          select 1
          from public.messages m
          join public.message_attachments a on a.message_id = m.id
          where m.conversation_id = c.id
        )
      )
      and (
        v_search is null
        or c.id::text ilike v_like
        or coalesce(c.title, '') ilike v_like
        or coalesce(c.last_message_preview, '') ilike v_like
        or (
          v_norm_search is not null and v_norm_search <> ''
          and position(
            v_norm_search in public.admin_chat_norm(
              coalesce(c.title, '') || ' ' || coalesce(c.last_message_preview, '')
            )
          ) > 0
        )
        or exists (
          select 1
          from public.conversation_participants cp
          left join public.profiles p on p.id = cp.user_id
          where cp.conversation_id = c.id
            and (
              coalesce(p.username, '') ilike v_like
              or coalesce(p.username_lower, '') ilike v_like
              or coalesce(p.first_name, '') ilike v_like
              or coalesce(p.last_name, '') ilike v_like
              or (
                coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')
              ) ilike v_like
              or (
                v_norm_search is not null and v_norm_search <> ''
                and position(
                  v_norm_search in public.admin_chat_norm(
                    coalesce(p.username, '') || ' ' || coalesce(p.first_name, '') || ' ' ||
                    coalesce(p.last_name, '') || ' ' || cp.user_id::text
                  )
                ) > 0
              )
            )
        )
        or exists (
          select 1 from public.messages m
          where m.conversation_id = c.id
            and (
              (v_tsq is not null and m.search_vector @@ v_tsq)
              or coalesce(m.body, '') ilike v_like
            )
        )
        or exists (
          select 1 from public.admin_chat_message_flags f
          where f.conversation_id = c.id
            and (
              f.term ilike v_like
              or (
                v_norm_search is not null and v_norm_search <> ''
                and f.normalized like '%' || v_norm_search || '%'
              )
            )
        )
      )
  ),
  paged as (
    select
      b.*,
      row_number() over (
        order by
          case when v_sort = 'risk' then b.risk_max end desc nulls last,
          case when v_sort = 'risk' then b.risk_hits end desc nulls last,
          case when v_sort = 'oldest' then b.last_message_at end asc nulls last,
          case when v_sort = 'recent' then b.last_message_at end desc nulls last,
          b.last_message_at desc nulls last,
          b.id
      ) as page_order
    from base b
    order by
      case when v_sort = 'risk' then b.risk_max end desc nulls last,
      case when v_sort = 'risk' then b.risk_hits end desc nulls last,
      case when v_sort = 'oldest' then b.last_message_at end asc nulls last,
      case when v_sort = 'recent' then b.last_message_at end desc nulls last,
      b.last_message_at desc nulls last,
      b.id
    limit v_limit offset v_offset
  )
  select coalesce(jsonb_agg(row_obj order by page_order), '[]'::jsonb)
  into v_rows
  from (
    select
      b.page_order,
      jsonb_build_object(
        'id', b.id,
        'kind', b.kind,
        'title', b.title,
        'avatar_url', b.avatar_url,
        'last_message_at', b.last_message_at,
        'last_message_preview', b.last_message_preview,
        'last_message_kind', b.last_message_kind,
        'created_at', b.created_at,
        'risk_max', b.risk_max,
        'risk_hits', b.risk_hits,
        'member_count', (
          select count(*)::int from public.conversation_participants cp
          where cp.conversation_id = b.id
        ),
        'message_count', (
          select count(*)::int from public.messages m
          where m.conversation_id = b.id
        ),
        'media_count', (
          select count(*)::int
          from public.messages m
          join public.message_attachments a on a.message_id = m.id
          where m.conversation_id = b.id
        ),
        'participants', (
          select coalesce(
            jsonb_agg(
              jsonb_build_object(
                'id', x.user_id,
                'username', x.username,
                'first_name', x.first_name,
                'last_name', x.last_name,
                'avatar_url', x.avatar_url,
                'status', x.status,
                'role', x.role,
                'left_at', x.left_at
              )
              order by x.sort_active desc, x.joined_at
            ),
            '[]'::jsonb
          )
          from (
            select
              cp.user_id,
              cp.joined_at,
              cp.role,
              cp.left_at,
              (cp.left_at is null) as sort_active,
              p.username,
              p.first_name,
              p.last_name,
              p.avatar_url,
              pp.status
            from public.conversation_participants cp
            left join public.profiles p on p.id = cp.user_id
            left join public.profiles_private pp on pp.user_id = cp.user_id
            where cp.conversation_id = b.id
            order by (cp.left_at is null) desc, cp.joined_at
            limit 8
          ) x
        ),
        'risk_terms', (
          select coalesce(
            jsonb_agg(
              jsonb_build_object(
                'term', t.term,
                'severity', t.severity,
                'category', t.category
              )
              order by t.severity desc, t.hits desc, t.term
            ),
            '[]'::jsonb
          )
          from (
            select f.term, f.severity, f.category, count(*)::int as hits
            from public.admin_chat_message_flags f
            where f.conversation_id = b.id
            group by f.term, f.severity, f.category
            order by f.severity desc, count(*) desc, f.term
            limit 6
          ) t
        )
      ) as row_obj
    from paged b
  ) out;

  return jsonb_build_object(
    'total', v_total,
    'limit', v_limit,
    'offset', v_offset,
    'rows', v_rows
  );
end;
$$;

revoke all on function public.admin_chat_conversations(
  text, uuid, text, text, smallint, text, boolean, timestamptz, timestamptz, text, integer, integer
) from public, anon;
grant execute on function public.admin_chat_conversations(
  text, uuid, text, text, smallint, text, boolean, timestamptz, timestamptz, text, integer, integer
) to authenticated;

-- ---------------------------------------------------------------------------
-- 7) Tek sohbet salt okunur detayı (parçalı mesaj geçmişi + medya + bayraklar)
--    p_before verilirse daha eski mesajların bir önceki sayfası döner.
--    İlk açılış (p_before null) denetim kaydına yazılır.
-- ---------------------------------------------------------------------------
create or replace function public.admin_get_chat_conversation(
  p_conversation_id uuid,
  p_before timestamptz default null,
  p_limit integer default 60,
  p_before_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 60), 10), 120);
  v_conv public.conversations;
  v_conv_json jsonb;
  v_participants jsonb;
  v_ids uuid[];
  v_messages jsonb;
  v_has_more boolean := false;
  v_next_before timestamptz;
  v_next_before_id uuid;
  v_total_messages integer;
  v_risk_max integer;
  v_risk_hits integer;
begin
  perform public.admin_require('chats.view');

  if p_conversation_id is null then
    raise exception 'chat_not_found' using errcode = 'P0002';
  end if;

  select * into v_conv
  from public.conversations
  where id = p_conversation_id;

  if not found then
    raise exception 'chat_not_found' using errcode = 'P0002';
  end if;

  select
    count(distinct m.id)::int,
    coalesce(max(f.severity), 0)::int,
    count(f.message_id)::int
  into v_total_messages, v_risk_max, v_risk_hits
  from public.messages m
  left join public.admin_chat_message_flags f on f.message_id = m.id
  where m.conversation_id = p_conversation_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', x.user_id,
        'username', x.username,
        'first_name', x.first_name,
        'last_name', x.last_name,
        'avatar_url', x.avatar_url,
        'status', x.status,
        'role', x.role,
        'banned_at', x.banned_at,
        'left_at', x.left_at,
        'joined_at', x.joined_at
      )
      order by x.joined_at
    ),
    '[]'::jsonb
  )
  into v_participants
  from (
    select
      cp.user_id,
      cp.role,
      cp.banned_at,
      cp.left_at,
      cp.joined_at,
      p.username,
      p.first_name,
      p.last_name,
      p.avatar_url,
      pp.status
    from public.conversation_participants cp
    left join public.profiles p on p.id = cp.user_id
    left join public.profiles_private pp on pp.user_id = cp.user_id
    where cp.conversation_id = p_conversation_id
    order by cp.joined_at
  ) x;

  v_conv_json := jsonb_build_object(
    'id', v_conv.id,
    'kind', v_conv.kind,
    'title', v_conv.title,
    'avatar_url', v_conv.avatar_url,
    'created_at', v_conv.created_at,
    'last_message_at', v_conv.last_message_at,
    'last_message_preview', v_conv.last_message_preview,
    'last_message_kind', v_conv.last_message_kind,
    'owner_user_id', v_conv.owner_user_id,
    'agency_id', v_conv.agency_id,
    'is_platform', v_conv.is_platform,
    'archived_at', v_conv.archived_at,
    'message_count', v_total_messages,
    'media_count', (
      select count(*)::int
      from public.messages m
      join public.message_attachments a on a.message_id = m.id
      where m.conversation_id = p_conversation_id
    ),
    'risk_max', v_risk_max,
    'risk_hits', v_risk_hits,
    'risk_terms', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object('term', t.term, 'severity', t.severity, 'category', t.category)
          order by t.severity desc, t.hits desc, t.term
        ),
        '[]'::jsonb
      )
      from (
        select f.term, f.severity, f.category, count(*)::int as hits
        from public.admin_chat_message_flags f
        where f.conversation_id = p_conversation_id
        group by f.term, f.severity, f.category
        order by f.severity desc, count(*) desc, f.term
      ) t
    )
  );

  -- Sayfanın mesaj kimlikleri: en yeniden eskiye limit+1 aday al, en eski
  -- adayı "daha eski var" işareti olarak kullan. İmleç (created_at, id)
  -- çiftidir; aynı saniyeye düşen iki mesaj arasında atlama/tekrar olmaz.
  select coalesce(array_agg(picked.id order by picked.created_at desc, picked.id desc), '{}'::uuid[])
  into v_ids
  from (
    select m.id, m.created_at
    from public.messages m
    where m.conversation_id = p_conversation_id
      and (
        p_before is null
        or m.created_at < p_before
        or (m.created_at = p_before and (p_before_id is null or m.id < p_before_id))
      )
    order by m.created_at desc, m.id desc
    limit v_limit + 1
  ) picked;

  if cardinality(v_ids) > v_limit then
    v_has_more := true;
    v_ids := v_ids[1:v_limit];
  end if;

  if cardinality(v_ids) > 0 and v_has_more then
    select m.created_at, m.id
    into v_next_before, v_next_before_id
    from public.messages m
    where m.id = v_ids[cardinality(v_ids)];
  else
    v_next_before := null;
    v_next_before_id := null;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', x.id,
        'conversation_id', x.conversation_id,
        'sender_id', x.sender_id,
        'sender_username', x.sender_username,
        'sender_first_name', x.sender_first_name,
        'sender_last_name', x.sender_last_name,
        'sender_avatar_url', x.sender_avatar_url,
        'sender_status', x.sender_status,
        'kind', x.kind,
        'body', x.body,
        'created_at', x.created_at,
        'edited_at', x.edited_at,
        'deleted_at', x.deleted_at,
        'deleted_for_all', x.deleted_for_all,
        'deleted_by_moderator', x.deleted_by_moderator,
        'reply_to_id', x.reply_to_id,
        'reply_to_body', x.reply_to_body,
        'reply_to_sender_username', x.reply_to_sender_username,
        'forwarded_from', x.forwarded_from,
        'sent_as_agency', x.sent_as_agency,
        'gift', x.gift,
        'call', x.call,
        'attachments', x.attachments,
        'risk_terms', x.risk_terms
      )
      order by x.created_at asc, x.id asc
    ),
    '[]'::jsonb
  )
  into v_messages
  from (
    select
      m.id,
      m.conversation_id,
      m.sender_id,
      p.username as sender_username,
      p.first_name as sender_first_name,
      p.last_name as sender_last_name,
      p.avatar_url as sender_avatar_url,
      pp.status as sender_status,
      m.kind,
      m.body,
      m.created_at,
      m.edited_at,
      m.deleted_at,
      m.deleted_for_all,
      m.deleted_by_moderator,
      m.reply_to_id,
      rm.body as reply_to_body,
      rp.username as reply_to_sender_username,
      m.forwarded_from,
      m.sent_as_agency,
      m.gift,
      m.call,
      (
        select coalesce(
          jsonb_agg(
            jsonb_build_object(
              'id', a.id,
              'kind', a.kind,
              'url', a.url,
              'file_name', a.file_name,
              'content_type', a.content_type,
              'size_bytes', a.size_bytes,
              'duration_ms', a.duration_ms,
              'width', a.width,
              'height', a.height,
              'metadata', a.metadata
            )
            order by a.position, a.created_at, a.id
          ),
          '[]'::jsonb
        )
        from public.message_attachments a
        where a.message_id = m.id
      ) as attachments,
      (
        select coalesce(
          jsonb_agg(
            jsonb_build_object(
              'term', f.term,
              'severity', f.severity,
              'category', f.category
            )
            order by f.severity desc, f.term
          ),
          '[]'::jsonb
        )
        from public.admin_chat_message_flags f
        where f.message_id = m.id
      ) as risk_terms
    from public.messages m
    left join public.profiles p on p.id = m.sender_id
    left join public.profiles_private pp on pp.user_id = m.sender_id
    left join public.messages rm on rm.id = m.reply_to_id
    left join public.profiles rp on rp.id = rm.sender_id
    where m.id = any(v_ids)
  ) x;

  if p_before is null then
    perform public.admin_log(
      'chat_audit.view',
      'conversation',
      p_conversation_id::text,
      null,
      jsonb_build_object(
        'kind', v_conv.kind,
        'title', v_conv.title,
        'risk_max', v_risk_max,
        'risk_hits', v_risk_hits,
        'message_count', v_total_messages
      ),
      null
    );
  end if;

  return jsonb_build_object(
    'conversation', v_conv_json,
    'participants', v_participants,
    'messages', v_messages,
    'has_more', v_has_more,
    'next_before', v_next_before,
    'next_before_id', v_next_before_id,
    'total_messages', v_total_messages
  );
end;
$$;

revoke all on function public.admin_get_chat_conversation(uuid, timestamptz, integer, uuid) from public, anon;
grant execute on function public.admin_get_chat_conversation(uuid, timestamptz, integer, uuid) to authenticated;

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230850000', 'admin_chat_audit')
on conflict (version) do nothing;

commit;
