-- =============================================================================
-- 20270230060000_agency_room_auto_identity.sql
--
-- "Ajans grubunda sahip/yönetici yazdığı şey otomatik olarak ajans adına
-- yayınlanır" kararı (WhatsApp kanalları modeli).
--
-- Ne değişiyor
--   * Ajans paylaşımlarındaki GÜNLÜK KOTA (20 paylaşım/gün) ve ajansa özel
--     3 saniyelik bekleme kaldırılıyor. Yerine odanın normal sınırları geçiyor:
--     kişinin kendi günlük mesaj kotası (`assert_message_quota`), aynı
--     kimliğe uygulanan 10 mesaj/10 saniye hız sınırı ve odanın
--     `settings.slow_mode_seconds` ayarı — `send_message`'ın oda dalıyla aynı
--     sözleşme.
--   * `agencies.posting_enabled` anahtarı DURUYOR: ajans kapatılıksa hiçbir
--     lider ajans adına yazamaz (tek acil durdurma düğmesi).
--   * Kapı sertleşti: odası arşivlenmiş, kendisi yasaklı veya odadan ayrılmış
--     bir yönetici artık ajans adına yazamaz. Eskiden yalnız `my_rank >= 3`
--     bakılıyordu; `messaging_room_of` ban/çıkışı `can_send` içinde eritse de
--     kapı o alanı hiç okumuyordu.
--
-- Neden `send_message`'a dokunulmadı
--   Ajans adına yazma ayrı bir sözleşmedir (`group_post_as_agency`). DM ve
--   sıradan üye yolu `send_message`'ta kaldığı için en sıcak fonksiyonun
--   imzası, hakları ve davranışı birebir korunur; PostgREST overload
--   belirsizliği de doğmaz. Medya (fotoğraf/video) kararı gereği HER ZAMAN
--   kişinin kendi kimliğiyle `send_message`/`send_media_message` üzerinden
--   gider; ajans damgası yalnız metindedir.
--
-- Eski davranıştan farkı olan tek uç: 20/gün ve 3 sn sınırına takılan
--   yazılar artık geçer. Kota ve bekleme anahtarları yanıtta 0 döner
--   (0 = sınırsız), eski istemci sürümleri bu alanları yalnız bilgilendirme
--   metninde kullanıyordu.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1) Kapı: ban/çıkış kontrolü + "kota yok" sinyali
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.agency_room_post_gate(p_conversation_id uuid, p_write boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_rank integer;
  v_agency uuid;
  v_agencies public.agencies;
  v_identity uuid;
  v_state text;
  v_used integer;
  v_allowed boolean := false;
  v_reason text;
begin
  if v_uid is null then
    return jsonb_build_object('allowed', false, 'reason', 'not_authenticated');
  end if;

  v_room := public.messaging_room_of(p_conversation_id, v_uid);
  if v_room is null then
    return jsonb_build_object('allowed', false, 'reason', 'conversation_not_found');
  end if;

  v_rank := coalesce((v_room ->> 'my_rank')::int, 0);
  v_agency := nullif(v_room ->> 'agency_id', '')::uuid;

  if coalesce((v_room ->> 'archived')::boolean, false) then
    v_reason := 'room_archived';
  elsif coalesce((v_room ->> 'banned')::boolean, false) then
    -- Yasaklı yönetici odada söz hakkı olmayan bir katılımcıdır.
    v_reason := 'room_banned';
  elsif coalesce((v_room ->> 'left')::boolean, false) then
    -- Ayrılma kaydı (`left_at`) silinmeden ajans adına yazılamaz.
    v_reason := 'room_left';
  elsif v_rank < 3 then
    -- Odada konuğu/üyesi olan kişi ajans adına yazamaz (§karar: sahip + yönetici).
    v_reason := 'not_room_admin';
  elsif v_agency is null then
    -- Serbest gruplarda ajans kimliği yoktur; anahtar anlamsız.
    v_reason := 'not_agency_room';
  else
    v_allowed := true;
  end if;

  if v_allowed then
    select * into v_agencies from public.agencies a where a.id = v_agency;
    if v_agencies.id is null then
      v_allowed := false; v_reason := 'agency_missing';
    elsif v_agencies.agency_user_id is null then
      v_allowed := false; v_reason := 'agency_identity_missing';
    elsif v_agencies.status::text <> 'active' then
      v_allowed := false; v_reason := 'agency_inactive';
    elsif not coalesce(v_agencies.posting_enabled, true) then
      v_allowed := false; v_reason := 'agency_posting_disabled';
    elsif public.agency_room_actor_agency(v_uid, v_agency, 'manage') is null then
      -- Ajans kadrosundaki rol yitirilmişse oda rolü tek başına yetmez.
      v_allowed := false; v_reason := 'forbidden';
    else
      v_identity := v_agencies.agency_user_id;
      if p_write then
        -- Ajans kimliği odada değilse yönetici olarak alınır; ban/taşma engellenir.
        v_state := public.messaging_room_add(p_conversation_id, v_identity, 'admin', 'all', 'identity');
        if v_state = 'banned' then
          v_allowed := false; v_reason := 'agency_identity_banned';
        elsif v_state = 'overflow' then
          v_allowed := false; v_reason := 'room_full';
        end if;
      else
        -- Okuma yolunda yazma yapılmaz: kimlik henüz odada değilse sorun değil,
        -- ilk yazımda messaging_room_add onu yönetici olarak alır.
        v_state := case when exists (
          select 1 from public.conversation_participants cp
          where cp.conversation_id = p_conversation_id
            and cp.user_id = v_identity
            and cp.left_at is null
            and cp.banned_at is null
        ) then 'existing' else 'not_in_room' end;
      end if;

      if v_allowed and v_state in ('banned', 'overflow') then
        v_allowed := false;
        v_reason := case when v_state = 'banned' then 'agency_identity_banned' else 'room_full' end;
      end if;
    end if;
  end if;

  -- Bilgi amaçlı sayım: kota olmadığı için yalnız "bugün kaç paylaşım" gösterilir.
  select count(*)::int into v_used
  from public.messages m
  where m.conversation_id = p_conversation_id
    and m.sent_as_agency = v_agency
    and m.created_at >= public.user_day_start();

  return jsonb_build_object(
    'allowed', v_allowed,
    'reason', case when v_allowed then null else v_reason end,
    'conversation_id', p_conversation_id,
    'agency_id', v_agency,
    'agency_user_id', v_identity,
    'agency_name', v_agencies.name,
    'agency_logo_url', case when v_agencies.logo_url like 'https://%' then v_agencies.logo_url else null end,
    'identity_in_room', v_state in ('added', 'promoted', 'existing', 'revived'),
    'my_rank', v_rank,
    -- 0 = sınırsız. Kotalar kaldırıldı; istemci bu alanları artık eşik olarak
    -- değil, yalnızca "0 ise sınır yok" biçiminde okur.
    'daily_cap', 0,
    'daily_used', coalesce(v_used, 0),
    'min_seconds', 0
  );
end;
$function$;

-- -----------------------------------------------------------------------------
-- 2) Ajans adına metin: oda sınırları + kota yok
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.group_post_as_agency(p_conversation_id uuid, p_client_id uuid, p_body text, p_reply_to uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_gate jsonb;
  v_agency uuid;
  v_identity uuid;
  v_body text := nullif(btrim(coalesce(p_body, '')), '');
  v_id uuid;
  v_reply_author uuid;
  v_last timestamptz;
  v_recent integer;
  v_slow integer;
  v_mentions jsonb;
  v_everyone boolean := false;
  v_users uuid[];
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_client_id is null then
    -- client_id olmadan yeniden gönderim tek satırda birleşmez.
    raise exception 'missing_client_id' using errcode = '22023';
  end if;
  if v_body is null or char_length(v_body) > 4000 then
    raise exception 'invalid_body' using errcode = '22023';
  end if;
  if not public.feature_enabled('chat.groups') then
    raise exception 'feature_disabled' using errcode = '42501';
  end if;

  v_gate := public.agency_room_post_gate(p_conversation_id, true);
  if coalesce((v_gate ->> 'allowed')::boolean, false) is not true then
    raise exception '%', coalesce(v_gate ->> 'reason', 'forbidden') using errcode = '42501';
  end if;

  v_agency := (v_gate ->> 'agency_id')::uuid;
  v_identity := (v_gate ->> 'agency_user_id')::uuid;

  -- Günlük ajans kotası ve ajansa özel bekleme süresi kaldırıldı. Yürürlükte
  -- olan tek sınırlar şunlar: kişinin kendi hesabına yönetimin koyduğu günlük
  -- mesaj kotası, odanın hız sınırı ve odanın yavaş modu.

  -- Kişinin günlük kotası: aynı client_id ile yeniden deneme sayacı şişirmesin
  -- diye satır zaten varsa atlanır (send_message'taki kuralın aynısı).
  if not exists (
    select 1 from public.messages
    where conversation_id = p_conversation_id
      and sender_id = v_identity
      and client_id = p_client_id
  ) then
    perform public.assert_message_quota(v_uid);
  end if;

  -- Oda hız sınırı: bir kimlik aynı odada 10 saniyede en fazla 10 mesaj yazar.
  select count(*) into v_recent
  from public.messages m
  where m.conversation_id = p_conversation_id
    and m.sender_id = v_identity
    and m.created_at > now() - interval '10 seconds';
  if v_recent >= 10 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;

  -- Oda yavaş modu: ayar odadadır, ajans kimliği de aynı kurala tabidir.
  v_slow := coalesce(
    (public.messaging_room_of(p_conversation_id, v_uid) ->> 'slow_mode_seconds')::int,
    0
  );
  if v_slow > 0 then
    select max(m.created_at) into v_last
    from public.messages m
    where m.conversation_id = p_conversation_id
      and m.sender_id = v_identity;
    if v_last is not null
       and v_last > now() - make_interval(secs => v_slow) then
      raise exception 'slow_down' using errcode = '54000';
    end if;
  end if;

  if p_reply_to is not null then
    select m.sender_id into v_reply_author
    from public.messages m
    where m.id = p_reply_to
      and m.conversation_id = p_conversation_id
      and m.deleted_at is null;
    if v_reply_author is null then
      raise exception 'invalid_reply_to' using errcode = '22023';
    end if;
  end if;

  -- @bahsetme: send_message'ın oda dalıyle aynı sözleşme. Ajans adına yazarken
  -- de bahsedilen kişi bildirilir; fan-out `mentions` jsonb'sini okur. Anahtarı
  -- çeviren kişi ile ajans kimliği kendinden bahsetmiş sayılmaz.
  if lower(v_body) ~ '@(everyone|herkes|tüm ekip|tüm_ekip)' then
    v_everyone := true;
  end if;

  select coalesce(array_agg(m.user_id), '{}'::uuid[]) into v_users
  from public.profiles pr
  join public.conversation_participants m
    on m.user_id = pr.id and m.conversation_id = p_conversation_id
  where pr.username is not null
    and char_length(pr.username) >= 3
    and m.user_id <> v_uid
    and m.user_id <> v_identity
    and m.left_at is null
    and m.banned_at is null
    and position('@' || pr.username in v_body) > 0;

  if v_reply_author is not null
     and v_reply_author <> v_uid and v_reply_author <> v_identity then
    v_users := array_append(v_users, v_reply_author);
  end if;

  if v_everyone or coalesce(array_length(v_users, 1), 0) > 0 then
    v_mentions := jsonb_build_object(
      'all', v_everyone,
      'users', coalesce((select jsonb_agg(distinct u)
                         from unnest(v_users) as u), '[]'::jsonb)
    );
  end if;

  insert into public.messages (
    conversation_id, sender_id, client_id, body, kind, reply_to_id, mentions,
    sent_as_agency, sent_by_person
  )
  values (
    p_conversation_id, v_identity, p_client_id, v_body, 'text', p_reply_to, v_mentions,
    v_agency, v_uid
  )
  on conflict (conversation_id, sender_id, client_id) do nothing
  returning id into v_id;

  if v_id is null then
    -- Aynı client_id ile ikinci çağrı: yeni satır açılmaz, mevcut döner.
    select m.id into v_id
    from public.messages m
    where m.conversation_id = p_conversation_id
      and m.sender_id = v_identity
      and m.client_id = p_client_id;
  end if;

  -- Bahsedilen kişiler (rows) — @tüm ekip satır üretmez, fan-out mentions jsonb okur.
  if v_mentions is not null and jsonb_typeof(v_mentions -> 'users') = 'array' then
    insert into public.message_mentions (message_id, user_id, kind)
    select v_id, mu::uuid, 'user'
    from jsonb_array_elements_text(v_mentions -> 'users') as mm(mu)
    on conflict (message_id, user_id) do nothing;
  end if;

  perform public.messaging_room_audit(
    p_conversation_id, v_uid, 'post_as_agency', null, v_id, null,
    jsonb_build_object('agency_id', v_agency, 'chars', char_length(v_body))
  );

  insert into public.message_receipts (message_id, user_id)
  select v_id, user_id
  from public.conversation_participants
  where conversation_id = p_conversation_id
  on conflict do nothing;

  update public.message_receipts
  set delivered_at = coalesce(delivered_at, now()),
      read_at = coalesce(read_at, now())
  where message_id = v_id and user_id = v_identity;

  update public.conversations
  set last_message_at = (select created_at from public.messages where id = v_id),
      last_message_preview = left(v_body, 140),
      last_message_kind = 'text'
  where id = p_conversation_id;

  return public.messaging_message_json(v_id);
end;
$function$;

-- -----------------------------------------------------------------------------
-- 3) Göç kaydı
-- -----------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230060000', 'agency_room_auto_identity')
on conflict (version) do update set name = excluded.name;
