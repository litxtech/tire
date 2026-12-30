begin;

-- ---------------------------------------------------------------------------
-- SAKINCALI KELİME / PLATFORM TARAMASI — yalnızca kullanıcılar taranır
--
-- 20270605000000 yalnız resmî otomatik duyuru hesaplarını (sigo, fastcoin)
-- taramadan muaf tutuyordu. Bizim diğer hesaplarımız (destek hesabı
-- 'support'/sigooffical ve yönetici hesapları ör. 'yellow') hâlâ taranıyor,
-- kendi yazdığımız mesajlar "riskli" listelerine düşüyordu.
-- Yeni kural: official_accounts (her tür) ve admin_members içindeki tüm
-- hesaplar hiç taranmaz (hem sohbet mesajı hem arama içi sohbet). Yalnızca
-- normal kullanıcıların mesajları işaretlenir. Bu hesapların daha önce
-- yazılmış yanlış bayrakları da silinir.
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

    -- Bizim hesaplarımız (resmî hesaplar + yönetici/destek) taranmaz.
    if exists (
         select 1 from public.official_accounts o where o.user_id = new.sender_id
       )
       or exists (
         select 1 from public.admin_members am where am.user_id = new.sender_id
       )
    then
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

-- Arama içi sohbet: bizim hesaplarımızın yazıları kaydedilir (denetim kaydı)
-- ama bayraklanmaz.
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

    -- Bizim hesaplarımız (resmî hesaplar + yönetici/destek) bayraklanmaz.
    if exists (
         select 1 from public.official_accounts o where o.user_id = v_row.sender_id
       )
       or exists (
         select 1 from public.admin_members am where am.user_id = v_row.sender_id
       )
    then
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

-- Bizim hesapların mesajlarına daha önce yazılmış bayraklar silinir.
delete from public.admin_chat_message_flags f
using public.messages m
where m.id = f.message_id
  and (
    exists (select 1 from public.official_accounts o where o.user_id = m.sender_id)
    or exists (select 1 from public.admin_members am where am.user_id = m.sender_id)
  );

delete from public.call_chat_flags f
using public.call_chat_logs l
where l.id = f.call_message_id
  and (
    exists (select 1 from public.official_accounts o where o.user_id = l.sender_id)
    or exists (select 1 from public.admin_members am where am.user_id = l.sender_id)
  );

insert into supabase_migrations.schema_migrations (version, name)
values ('20270606000000', 'offplatform_our_accounts_exclusion')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
