begin;

-- ---------------------------------------------------------------------------
-- SAKINCALI PLATFORM YÖNLENDİRMESİ — resmî duyuru hesapları hariç tutulur
--
-- 20270509000000 migration'ının geriye dönük taraması ve mesaj tetikleyicisi
-- resmî Sigo duyuru hesabının mesajlarını da bayrakladı (3.084 off_platform;
-- ayrıca daha eski duyurulardan 376 profanity + 189 blackmail). Nedenleri
-- yanlış pozitif: duyurulardaki Google Play bağlantısı, güvenlik uyarısında
-- geçen "Telegram / Instagram" kelimeleri ve "install" içindeki "insta".
-- Resmî otomatik hesaplar (official_accounts.kind: sigo, fastcoin) platform
-- dışına yönlendirme yapmaz; taranmaz ve yanlış bayrakları temizlenir.
-- Destek hesabı 'support' insan tarafından kullanılır; taranmaya devam eder.
-- ---------------------------------------------------------------------------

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

    -- Resmî otomatik duyuru hesapları (Sigo, Fastcoin) taranmaz.
    if exists (
      select 1
      from public.official_accounts o
      where o.user_id = new.sender_id
        and o.kind in ('sigo', 'fastcoin')
    ) then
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

-- 20270509000000 geriye dönük taramasının ve eski tetikleyicinin resmî
-- otomatik duyuru hesapları için yazdığı yanlış bayraklar silinir.
delete from public.admin_chat_message_flags f
using public.messages m
where m.id = f.message_id
  and exists (
    select 1
    from public.official_accounts o
    where o.user_id = m.sender_id
      and o.kind in ('sigo', 'fastcoin')
  );

insert into supabase_migrations.schema_migrations (version, name)
values ('20270605000000', 'offplatform_official_exclusion')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
