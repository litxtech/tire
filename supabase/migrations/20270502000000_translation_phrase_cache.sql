-- ---------------------------------------------------------------------------
-- ÇEVİRİ İFADE ÖNBELLEĞİ (2026-12-29)
--
-- Sohbet çevirisi bugün iki yere kaydediliyor: mesajın çevirisi (satır sahibi
-- kullanıcıya özel) ve Worker'ın iş belleği (200 kayıt / 10 dk / isolate başına).
-- Aynı kısa metin bu yüzden her yeni mesajda ve her yeni kullanıcıda yeniden
-- modele gidiyor. Üretim ölçümü (son 3 gün, alıcının dili + normalize metin):
-- 13.701 olası çeviri çağrısı, 7.762 benzersiz metin → çağrıların ~%43'ü tekrar.
-- En ağır tekrarlar hazır metinler: çevrimdışıysan otomatik gönderilen
-- "seni aradım, yoktun…" (1173x) ve "arama kaydı" (620x).
--
-- Bu tablo o tekrarları keser: (hedef dil, metin özeti) → çeviri satırı.
--
-- GİZLİLİK: kaynak metin hiçbir zaman saklanmaz; anahtar onun SHA-256 özetidir
-- ve satırda yazar/okuyucu/sohbet kimliği yoktur. Yazma politikası Worker'dadır:
-- bir metin YALNIZCA İKİNCİ kez görüldüğünde önbelleğe alınır, böylece tek
-- seferlik özel cümleler tabloya hiç girmez. Satırlar 30 günde düşer.
--
-- ERİŞİM: yalnız service_role (Worker RPC'si). RLS açık, politika yok →
-- istemci PostgREST üzerinden bu tabloyu okuyamaz/yazamaz.
-- ---------------------------------------------------------------------------
begin;

create table if not exists public.translation_cache (
  language   text        not null check (language ~ '^[a-z]{2,3}(-[a-z0-9]+)*$'),
  text_key   text        not null check (char_length(text_key) = 64),
  body       text        not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  primary key (language, text_key)
);

comment on table public.translation_cache is
  'Kısa sohbet metinlerinin kalıcı çeviri önbelleği. Anahtar: hedef dil + kaynak metnin SHA-256 özeti; kaynak metin saklanmaz.';
comment on column public.translation_cache.text_key is
  'Normalize edilmiş kaynak metnin SHA-256 özeti (küçük harf, boşluklar tekilleştirilmiş).';
comment on column public.translation_cache.expires_at is
  'Satır bu tarihten sonra okunmaz ve temizlik işi tarafından silinir.';

alter table public.translation_cache enable row level security;
revoke all on public.translation_cache from public, anon, authenticated, service_role;
grant select, insert, update on public.translation_cache to service_role;

-- ─── Okuma ──────────────────────────────────────────────────────────────────
-- Tek bir indexli satır okuması; süresi dolmuş satır hiç dönmez.
create or replace function public.translation_cache_get(p_language text, p_text_key text)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.body
  from public.translation_cache c
  where c.language = lower(btrim(coalesce(p_language, '')))
    and c.text_key = lower(btrim(coalesce(p_text_key, '')))
    and c.expires_at > now()
  limit 1;
$$;

-- ─── Yazma ──────────────────────────────────────────────────────────────────
-- Aynı metne yeni bir çeviri gelirse satır tazelenir ve ömrü uzatılır.
create or replace function public.translation_cache_put(
  p_language text,
  p_text_key text,
  p_body text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_language text := lower(btrim(coalesce(p_language, '')));
  v_key text := lower(btrim(coalesce(p_text_key, '')));
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
begin
  if char_length(v_key) <> 64 or v_body is null or char_length(v_body) > 4000 then
    return;
  end if;
  if v_language !~ '^[a-z]{2,3}(-[a-z0-9]+)*$' then
    return;
  end if;

  insert into public.translation_cache (language, text_key, body)
  values (v_language, v_key, v_body)
  on conflict (language, text_key) do update
    set body = excluded.body,
        updated_at = now(),
        expires_at = now() + interval '30 days';
end;
$$;

-- ─── Temizlik ───────────────────────────────────────────────────────────────
-- Süresi düşen satırları siler; Worker'ın saatlik cron'u çağırır. Dönen değer
-- silinen satır sayısıdır (panel/teşhis için).
create or replace function public.translation_cache_prune()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_deleted integer;
begin
  delete from public.translation_cache where expires_at < now();
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

alter function public.translation_cache_get(text, text) owner to postgres;
alter function public.translation_cache_put(text, text, text) owner to postgres;
alter function public.translation_cache_prune() owner to postgres;

revoke all on function public.translation_cache_get(text, text) from public, anon, authenticated;
revoke all on function public.translation_cache_put(text, text, text) from public, anon, authenticated;
revoke all on function public.translation_cache_prune() from public, anon, authenticated;

grant execute on function public.translation_cache_get(text, text) to service_role;
grant execute on function public.translation_cache_put(text, text, text) to service_role;
grant execute on function public.translation_cache_prune() to service_role;

-- Saatlik temizlik. pg_cron yoksa (test/yerel) sessizce geçilir.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'translation_cache_prune',
      '20 * * * *',
      $job$select public.translation_cache_prune();$job$
    );
  end if;
exception when others then
  raise notice 'translation_cache_prune zamanlanamadı: %', sqlerrm;
end $$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270502000000', 'translation_phrase_cache')
on conflict (version) do nothing;

commit;
