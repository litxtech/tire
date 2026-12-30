-- 20270228830000_play_integrity_attestation.sql
-- Play Integrity cihaz beyanı (Android) — ölçüm katmanı.
--
-- Durum: HAZIRLANDI, UYGULANMADI. Uygulanmadan önce onay gerekir.
-- Offline doğrulama: .tmp/star-check/play-integrity-check.mjs → 69/69 PASS
-- (tam migration zinciri + grant/RLS sınırı + davranış eşitliği kanıtı).
--
-- Ne yapar:
--   1) user_device_integrity: Worker'ın Google'dan çözdüğü yargıyı kullanıcı
--      başına tek satır tutar. Yalnızca service_role yazar (RLS açık, politika
--      yok); istemci okuyamaz/yazamaz.
--   2) play_integrity_config: tek satırlık bayrak. Varsayılan skor katkıları 0
--      olduğu için, tablo dolu olsa bile görev risk skoru VE risk_flags DEĞİŞMEZ;
--      bayrak yalnızca ilgili skor > 0 iken yazılır (risk_flags admin ekranına
--      ve uyarı yüküne düştüğü için skor kadar sessiz olmalı). Eşik ancak
--      yönetici fail_score/unknown_score girerse hareket eder.
--   3) task_earn_risk: mevcut canlı tanımın birebir kopyasına (bkz. md5 aşağıda)
--      yalnızca sinyal bloğu eklenir; imza ve dönüş şekli aynı kalır.
--
-- Ödül etkisi: 20270206100000 sonrası submit_task_earn hiçbir otomatik ödeme
--   yapmaz; coin yalnızca admin_review_task_earn_submission ile yazılır ve o yol
--   risk_score'a bakmaz. Bu yüzden sinyal, canlı akışta coin miktarını değil
--   yöneticinin gördüğü risk anotunu (risk_score/risk_flags/suspicious) etkiler.
--   Bu iki önerme doğrulayıcıda C2-04/C2-05/C2-06 ile ölçüldü.
--
-- Canlı taban doğrulaması (2026-12-25, proje jcgrzizdcnelaitenczl):
--   select md5(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
--    where n.nspname='public' and p.proname='task_earn_risk';
--   → 005905c0c8d85eb767c522073924f6b8
-- Bu md5 değiştiyse aşağıdaki kopya eski demektir; canlı tanımdan yeniden üretilmeli.

-- ---------------------------------------------------------------------------
-- 1) Beyan tablosu
-- ---------------------------------------------------------------------------
create table if not exists public.user_device_integrity (
  user_id uuid primary key references auth.users (id) on delete cascade,
  platform text not null default 'android' check (platform in ('android', 'ios', 'web')),
  verdict text not null check (verdict in ('pass', 'fail', 'unknown')),
  licensing text,
  recognition text,
  device_labels text,
  reason text,
  attested_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_device_integrity_verdict_idx
  on public.user_device_integrity (verdict, attested_at);

alter table public.user_device_integrity enable row level security;

-- service_role RLS'i baypas eder; istemci rollerine hiçbir erişim verilmez.
revoke all on table public.user_device_integrity from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) Tek satırlık ayar (skor katkıları varsayılan 0 = davranış değişmez)
-- ---------------------------------------------------------------------------
create table if not exists public.play_integrity_config (
  id boolean primary key default true check (id),
  fail_score smallint not null default 0 check (fail_score between 0 and 100),
  unknown_score smallint not null default 0 check (unknown_score between 0 and 100),
  max_age_hours integer not null default 72 check (max_age_hours between 1 and 720),
  note text,
  updated_at timestamptz not null default now()
);

insert into public.play_integrity_config (id)
values (true)
on conflict (id) do nothing;

alter table public.play_integrity_config enable row level security;
revoke all on table public.play_integrity_config from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3) Sinyal okuyucu (yalnızca definer fonksiyonlarından çağrılır)
-- ---------------------------------------------------------------------------
create or replace function public.play_integrity_signal(p_uid uuid)
returns table (verdict text, age_hours numeric)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select i.verdict,
         extract(epoch from (now() - i.attested_at)) / 3600.0
    from public.user_device_integrity i
   where i.user_id = p_uid;
$$;

revoke all on function public.play_integrity_signal(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4) task_earn_risk — canlı tanıma eklenen sinyal bloğu
-- ---------------------------------------------------------------------------
create or replace function public.task_earn_risk(
  p_uid uuid,
  p_task_id uuid,
  p_body text,
  p_device_hash text
)
returns table (score smallint, flags jsonb)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_text text := lower(btrim(coalesce(p_body, '')));
  v_flags jsonb := '{}'::jsonb;
  v_score integer := 0;
  v_dup boolean := false;
  v_shared boolean := false;
  v_fail integer;
  v_unknown integer;
  v_max_age integer;
  v_verdict text;
  v_age_hours numeric;
begin
  if char_length(v_text) >= 40 then
    select exists (
      select 1 from public.task_submissions s
      where s.task_id = p_task_id
        and s.user_id <> p_uid
        and s.status not in ('cancelled', 'rejected')
        and lower(btrim(coalesce(s.body, ''))) = v_text
    ) into v_dup;
  end if;

  if v_dup then
    v_flags := v_flags || jsonb_build_object('reused_text', true);
    v_score := v_score + 40;
  end if;

  if p_device_hash is not null and p_device_hash ~ '^[a-f0-9]{64}$' then
    select exists (
      select 1 from public.user_devices d
      where d.device_hash = p_device_hash and d.user_id <> p_uid
    ) into v_shared;
  else
    v_shared := public.task_earn_shared_device(p_uid, null);
  end if;

  if v_shared then
    v_flags := v_flags || jsonb_build_object('shared_device', true);
    v_score := v_score + 50;
  end if;

  -- Play Integrity sinyali. Satır yoksa ya da bayrak tanımlı değilse hiçbir şey
  -- eklenmez. Skor katkıları varsayılan 0 olduğu için bu blok tek başına hiçbir
  -- ödül kararını VEYA risk_flags içeriğini değiştirmez: bayrak yalnızca ilgili
  -- skor > 0 ise yazılır, çünkü risk_flags admin ekranına ve uyarı yüküne düşer.
  -- Eşik hareketi yönetici skoru doldurursa başlar.
  select coalesce(fail_score, 0), coalesce(unknown_score, 0), coalesce(max_age_hours, 72)
    into v_fail, v_unknown, v_max_age
    from public.play_integrity_config
   where id is true;

  if v_max_age is not null and (v_fail > 0 or v_unknown > 0) then
    select s.verdict, s.age_hours into v_verdict, v_age_hours
      from public.play_integrity_signal(p_uid) as s;

    if v_verdict is not null
       and (v_age_hours is null or v_age_hours <= v_max_age) then
      if v_verdict = 'fail' and v_fail > 0 then
        v_flags := v_flags || jsonb_build_object('untrusted_device', true);
        v_score := v_score + v_fail;
      elsif v_verdict = 'unknown' and v_unknown > 0 then
        v_flags := v_flags || jsonb_build_object('unattested_device', true);
        v_score := v_score + v_unknown;
      end if;
    end if;
  end if;

  return query select least(v_score, 100)::smallint, v_flags;
end;
$$;

revoke all on function public.task_earn_risk(uuid, uuid, text, text)
  from public, anon, authenticated;
