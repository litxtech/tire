-- 20270229620000_agreement_translations.sql
-- Ajans ve içerik üreticisi sözleşme metinlerini çok dilli sunar.
--
-- Tasarım kararı: agency_agreement_versions / creator_agreement_versions satırları
-- (yani kanonik body_md + terms_hash) DEĞİŞMEZ. Kabul kaydı hâlâ İngilizce kanonik
-- sürüme bağlanır; çeviriler yan tabloda tutulur ve yalnız sunumu etkiler. Böylece
-- current_version_id, agreement_acceptances ve terms_hash denetimi bozulmaz.
--
-- Dil çözümleme sırası: istenen locale -> aynı dilin taban hâli (tr-TR -> tr) -> 'en'.
-- Hiçbiri yoksa NULL döner ve RPC sürüm satırındaki kanonik İngilizce metni kullanır.
-- legal_policies resolver'inden tek fark sonundaki "herhangi bir satır" adımıdır:
-- burada o adım istenmez, aksi hâlde çevirisi olmayan bir dil yanlış rasgele bir
-- dile düşer; sürüm tablosu her zaman İngilizce kanonik metni zaten taşır.

create table if not exists public.agreement_translations (
  id uuid primary key default gen_random_uuid(),
  agency_version_id uuid references public.agency_agreement_versions (id) on delete cascade,
  creator_version_id uuid references public.creator_agreement_versions (id) on delete cascade,
  locale text not null check (locale ~ '^[a-z]{2}(-[a-z]{2})?$'),
  title text not null check (char_length(title) between 1 and 200),
  body_md text not null check (char_length(body_md) between 1 and 200000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint agreement_translations_one_version_check
    check ((agency_version_id is not null) <> (creator_version_id is not null))
);

create unique index if not exists agreement_translations_agency_locale_uidx
  on public.agreement_translations (agency_version_id, locale)
  where agency_version_id is not null;

create unique index if not exists agreement_translations_creator_locale_uidx
  on public.agreement_translations (creator_version_id, locale)
  where creator_version_id is not null;

drop trigger if exists agreement_translations_set_updated_at on public.agreement_translations;
create trigger agreement_translations_set_updated_at
  before update on public.agreement_translations
  for each row execute function public.set_updated_at();

-- Sözleşme metinleri yalnız RPC üzerinden okunur; istemciye açık bir politika yoktur.
alter table public.agreement_translations enable row level security;

revoke all on public.agreement_translations from public, anon, authenticated;

-- Yönetim paneli ve Worker çeviri yazabilsin diye yalnız service_role'e açık.
grant select, insert, update, delete on public.agreement_translations to service_role;

-- ---------------------------------------------------------------------------
-- 1) Türkçe kanonik metin: agency_agreement_body() ile aynı madde yapısı.
-- ---------------------------------------------------------------------------

create or replace function public.agency_agreement_body_tr()
returns text
language sql
immutable
as $$
  select $body$# Sigo Ajans Ortaklık Sözleşmesi

Bu sözleşme, SigoChat Global Ajans Programı'na katılımınızı yönetir.

1. **Kapsam.** Ajans; kullanıcı yönlendirebilir ve davet ettiği içerik üreticilerini yalnızca Sigo onaylı araçlar üzerinden yönetebilir. Ajans özel mesajlara, görüşme içeriklerine veya hassas kullanıcı verilerine erişemez.
2. **Uyumluluk.** Ajans, faaliyet gösterdiği her ülkede geçerli pazarlama, vergi, tüketici hakları ve veri koruma mevzuatına uyar; yanıltıcı, teşvikli sahteciliğe dayalı veya spam niteliğindeki tanıtımları kullanamaz.
3. **Komisyonlar.** Uygun dönüşümler, nitelendirici olayın gerçekleştiği anda yürürlükte olan komisyon planına göre sunucu tarafında belirlenir. Oranlar, para birimleri ve uygunluk kuralları ajans panelinde gösterilir. Geçmiş komisyonlar geriye dönük olarak yeniden hesaplanmaz.
4. **İçerik üreticisi ilişkileri.** Üreticinin katılımı, üreticinin açık kabulünü gerektirir. Münhasır düzenlemeler açıklanmalıdır ve başka bir münhasır ajansla çakışamaz. Üretici geliri üreticiye her zaman görünür kalır.
5. **Ödemeler.** Ödemeler, finans incelemesinin ardından yalnızca doğrulanmış hesaplara yapılır. Asgari tutarlar ile desteklenen ülke ve para birimleri geçerlidir. Sigo sizden asla kart numarası veya banka parolası istemez.
6. **Sahtecilik ve ters kayıtlar.** Kendi kendine yönlendirme, mükerrer hesaplar, teşvik edilmiş sahte etkinlik ve benzeri kötüye kullanmalar yasaktır. Doğrulanan sahtecilik; askıya almaya ve komisyon defterinde ters kayıtlara yol açabilir.
7. **Fesih.** Taraflardan her biri bildirimde bulunarak ilişkiyi sonlandırabilir. Tahakkuk etmiş uygun komisyonlar doğrulama ve yasal bekletmelere tabidir olarak ödenmeye devam eder; geleceğe yönelik tahakkuk durur.
8. **Kayıtlar.** Sunucu tarafındaki denetim kayıtları esastır. Sigo bu sözleşmeyi güncelleyebilir; bildirimden sonra katılımın sürmesi yeni sürümün kabulü sayılır.

Sürüm: 2026-12. SigoChat by Litxtech.
$body$;
$$;

revoke all on function public.agency_agreement_body_tr() from public;

-- ---------------------------------------------------------------------------
-- 2) Çeviri çözümleyici.
-- ---------------------------------------------------------------------------

create or replace function public.agreement_translation(
  p_kind text,
  p_version_id uuid,
  p_locale text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_kind text := lower(btrim(coalesce(p_kind, 'agency')));
  v_requested text := lower(btrim(coalesce(nullif(btrim(coalesce(p_locale, '')), ''), 'en')));
  v_base text := lower(split_part(v_requested, '-', 1));
  v_row public.agreement_translations;
begin
  if p_version_id is null then
    return null;
  end if;

  if v_kind = 'creator' then
    select * into v_row from public.agreement_translations t
      where t.creator_version_id = p_version_id and t.locale = v_requested
      order by t.updated_at desc limit 1;
    if not found then
      select * into v_row from public.agreement_translations t
        where t.creator_version_id = p_version_id and t.locale = v_base
        order by t.updated_at desc limit 1;
    end if;
    if not found then
      select * into v_row from public.agreement_translations t
        where t.creator_version_id = p_version_id and t.locale = 'en'
        order by t.updated_at desc limit 1;
    end if;
  else
    select * into v_row from public.agreement_translations t
      where t.agency_version_id = p_version_id and t.locale = v_requested
      order by t.updated_at desc limit 1;
    if not found then
      select * into v_row from public.agreement_translations t
        where t.agency_version_id = p_version_id and t.locale = v_base
        order by t.updated_at desc limit 1;
    end if;
    if not found then
      select * into v_row from public.agreement_translations t
        where t.agency_version_id = p_version_id and t.locale = 'en'
        order by t.updated_at desc limit 1;
    end if;
  end if;

  if v_row.id is null then
    return null;
  end if;

  return jsonb_build_object(
    'locale', v_row.locale,
    'requested_locale', v_requested,
    'fallback', v_row.locale <> v_requested,
    'title', v_row.title,
    'body_md', v_row.body_md
  );
end;
$$;

revoke all on function public.agreement_translation(text, uuid, text) from public;
grant execute on function public.agreement_translation(text, uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3) Yeni kanonik sürüm üretildiğinde Türkçe çeviriyi otomatik bağla.
--    Ajans kendi metnini düzenlerse (body_md farklıysa) çeviri üretilmez;
--    RPC İngilizce kanonik metne düşer. Hata akışı asla onayı engellemez.
--    Başlık türe göre ayrılır (ajans / içerik üreticisi), gövde ise İngilizce
--    kanonikte olduğu gibi iki türde de aynı metindir: agency_agreement_body()
--    hem ajans hem üretici sürümlerine yazılır. Bu yüzden üretici çevirisinin
--    H1 satırı ajans başlığını taşır; 100400 tohumundaki İngilizce davranışın
--    birebir karşılığıdır, yeni bir hukuki metin uydurulmaz.
-- ---------------------------------------------------------------------------

create or replace function public.agreement_translation_seed_tr()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.body_md is distinct from public.agency_agreement_body() then
    return new;
  end if;

  if tg_table_name = 'agency_agreement_versions' then
    insert into public.agreement_translations (agency_version_id, locale, title, body_md)
    values (new.id, 'tr', 'Sigo Ajans Ortaklık Sözleşmesi', public.agency_agreement_body_tr())
    on conflict do nothing;
  else
    insert into public.agreement_translations (creator_version_id, locale, title, body_md)
    values (new.id, 'tr', 'Sigo İçerik Üreticisi Ajans Sözleşmesi', public.agency_agreement_body_tr())
    on conflict do nothing;
  end if;

  return new;
exception when others then
  return new;
end;
$$;

revoke all on function public.agreement_translation_seed_tr() from public;

drop trigger if exists agreement_versions_seed_tr on public.agency_agreement_versions;
create trigger agreement_versions_seed_tr
  after insert on public.agency_agreement_versions
  for each row execute function public.agreement_translation_seed_tr();

drop trigger if exists creator_versions_seed_tr on public.creator_agreement_versions;
create trigger creator_versions_seed_tr
  after insert on public.creator_agreement_versions
  for each row execute function public.agreement_translation_seed_tr();

-- ---------------------------------------------------------------------------
-- 4) RPC artık dili kabul ediyor. Tek argümanlı eski imza kaldırılır; çağıran
--    taraf p_agency_id göndermeye devam ederse varsayılan 'en' ile çalışır.
-- ---------------------------------------------------------------------------

drop function if exists public.agency_agreements_for(uuid);

create or replace function public.agency_agreements_for(
  p_agency_id uuid,
  p_locale text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_member public.agency_members;
  v_agency_agreement public.agency_agreements;
  v_agency_version public.agency_agreement_versions;
  v_creator_agreement public.creator_agreements;
  v_creator_version public.creator_agreement_versions;
  v_ag_tr jsonb;
  v_cr_tr jsonb;
begin
  v_member := public.agency_require_member(
    p_agency_id, array['owner', 'admin', 'manager', 'finance', 'viewer', 'representative']
  );

  select * into v_agency_agreement from public.agency_agreements where agency_id = p_agency_id;
  select * into v_agency_version from public.agency_agreement_versions
  where id = v_agency_agreement.current_version_id;

  select * into v_creator_agreement from public.creator_agreements
  where agency_id = p_agency_id or agency_id is null
  order by agency_id nulls last
  limit 1;
  select * into v_creator_version from public.creator_agreement_versions
  where id = v_creator_agreement.current_version_id;

  v_ag_tr := public.agreement_translation('agency', v_agency_version.id, p_locale);
  v_cr_tr := public.agreement_translation('creator', v_creator_version.id, p_locale);

  return jsonb_build_object(
    'agency_agreement', case when v_agency_version.id is null then null else jsonb_build_object(
      'version_id', v_agency_version.id,
      'version', v_agency_version.version,
      'title', coalesce(v_ag_tr ->> 'title', v_agency_agreement.title),
      'body_md', coalesce(v_ag_tr ->> 'body_md', v_agency_version.body_md),
      'locale', coalesce(v_ag_tr ->> 'locale', 'en'),
      'fallback', coalesce((v_ag_tr ->> 'fallback')::boolean, false),
      'terms_hash', v_agency_version.terms_hash,
      'effective_from', v_agency_version.effective_from,
      'accepted', exists (
        select 1 from public.agreement_acceptances aa
        where aa.agreement_kind = 'agency'
          and aa.agency_version_id = v_agency_version.id
          and aa.user_id = v_uid
      )
    ) end,
    'creator_agreement', case when v_creator_version.id is null then null else jsonb_build_object(
      'version_id', v_creator_version.id,
      'version', v_creator_version.version,
      'title', coalesce(v_cr_tr ->> 'title', v_creator_agreement.title),
      'body_md', coalesce(v_cr_tr ->> 'body_md', v_creator_version.body_md),
      'locale', coalesce(v_cr_tr ->> 'locale', 'en'),
      'fallback', coalesce((v_cr_tr ->> 'fallback')::boolean, false),
      'terms_hash', v_creator_version.terms_hash,
      'effective_from', v_creator_version.effective_from
    ) end
  );
end;
$$;

revoke all on function public.agency_agreements_for(uuid, text) from public;
grant execute on function public.agency_agreements_for(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Var olan kanonik sürümler için Türkçe çeviri tohumu. Ajansa özel yazılmış
--    metinler (farklı body_md) kasıtlı olarak atlanır; onlar İngilizce kalır.
-- ---------------------------------------------------------------------------

insert into public.agreement_translations (agency_version_id, locale, title, body_md)
select v.id, 'tr', 'Sigo Ajans Ortaklık Sözleşmesi', public.agency_agreement_body_tr()
from public.agency_agreement_versions v
where v.body_md = public.agency_agreement_body()
  and not exists (
    select 1 from public.agreement_translations t
    where t.agency_version_id = v.id and t.locale = 'tr'
  );

insert into public.agreement_translations (creator_version_id, locale, title, body_md)
select v.id, 'tr', 'Sigo İçerik Üreticisi Ajans Sözleşmesi', public.agency_agreement_body_tr()
from public.creator_agreement_versions v
where v.body_md = public.agency_agreement_body()
  and not exists (
    select 1 from public.agreement_translations t
    where t.creator_version_id = v.id and t.locale = 'tr'
  );

-- ---------------------------------------------------------------------------
-- Göç kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270229620000', 'agreement_translations')
on conflict (version) do update set name = excluded.name;
