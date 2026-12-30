-- =============================================================================
-- 20270230070000_room_bubble_color_and_viewers.sql
--
-- Oda sohbetindeki iki gösterge talebi (§11.6):
--   A) Balonun altında "kimler gördü": Instagram gibi üç avatarlı önizleme ve
--      dokununca açılan tam liste.
--   B) Ajansın kendi baloncuk rengini seçebilmesi.
--
-- A) NEDEN GÖÇ GEREKİYOR
--   Makbuzlar (`messages` → `message_receipts`) zaten mesajla birlikte istemciye
--   geliyor, yani SAYI için hiçbir şey gerekmiyor. Ad/avatar listesi ise
--   `group_read_list`'te ve o fonksiyon listeyi yalnız `sender_id = auth.uid()`
--   olana veriyor. Ajans damgalı mesajda `sender_id` AJANS HESABIdir; insan o
--   hesapla oturum açmadığı için anahtarı çeviren lider veya oda yöneticisi
--   listeyi hiç alamıyordu. Kural genişliyor: ajans gönderisinde yazan kişi ve
--   odanın yöneticisi de listeyi görür. Kişisel mesajlarda eski kural aynen
--   durur — başkasının özel mesajını kimin okuduğu hâlâ yalnız yazanda görünür.
--
-- B) NEREDE SAKLANIYOR
--   `conversations.settings.bubble_color`. Oda ayarları zaten `messaging_room_of`
--   ve `group_info` çıktısında ham haliyle istemciye geçtiği için yeni kolon,
--   yeni payload alanı veya liste sorgularında değişiklik gerekmez; balon rengi
--   odanın ajansına değil odanın kendisine aittir (aynı ajansın ikinci odası
--   farklı renk taşıyabilir). Değer serbest HEX değil, istemcideki
--   `ROOM_BUBBLE_COLORS` paletiyle birebir aynı anahtarlardan biri olmak
--   zorundadır: palet beyaz yazıyla okunur koyu tonlardan oluştuğu için kontrast
--   riski veri tabanına hiç inmez.
--
-- Bu göç hiçbir veriyi silmez, hiçbir politikayı (RLS/GRANT) değiştirmez ve iki
-- fonksiyonun imzasını korur — canlıdaki tanımlar okunup üzerine yazıldı.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1) group_update_settings: `bubble_color` beyaz listeye ekleniyor.
-- -----------------------------------------------------------------------------
create or replace function public.group_update_settings(
  p_conversation_id uuid,
  p_patch jsonb
)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_is_leader boolean;
  v_next jsonb;
  v_can_send text;
  v_slow integer;
  v_limit integer;
  v_bubble text;
begin
  v_room := public.messaging_room_assert(p_conversation_id, v_uid, 'admin');
  if jsonb_typeof(p_patch) is distinct from 'object' then
    raise exception 'invalid_patch' using errcode = '22023';
  end if;
  v_is_leader := public.messaging_role_rank(v_room ->> 'role') >= 4;

  v_can_send := nullif(btrim(coalesce(p_patch ->> 'can_send', '')), '');
  if v_can_send is not null and v_can_send not in ('all', 'members', 'admins') then
    raise exception 'invalid_can_send' using errcode = '22023';
  end if;

  v_slow := nullif(coalesce(p_patch ->> 'slow_mode_seconds', ''), '')::int;
  if v_slow is not null and (v_slow < 0 or v_slow > 3600) then
    raise exception 'invalid_slow_mode' using errcode = '22023';
  end if;

  -- Palet anahtarları: istemcideki `ROOM_BUBBLE_COLORS` ile aynı liste.
  -- Bilinmeyen değer sessizce yutulmaz; arayüz hatayı `rooms.settingsFailed`
  -- olarak gösterir. Sıfırlama 'default' anahtarıyla yapılır (jsonb_strip_nulls
  -- null'ı tamamen düşürdüğü için "anahtarı sil" anlamına gelirdi).
  v_bubble := nullif(btrim(coalesce(p_patch ->> 'bubble_color', '')), '');
  if v_bubble is not null and v_bubble not in (
    'default', 'violet', 'azure', 'teal', 'green', 'amber', 'rose', 'graphite'
  ) then
    raise exception 'invalid_bubble_color' using errcode = '22023';
  end if;

  v_limit := nullif(coalesce(p_patch ->> 'member_limit', ''), '')::int;
  if v_limit is not null then
    if not v_is_leader then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    if v_limit < 1 or v_limit > 5000 then
      raise exception 'invalid_member_limit' using errcode = '22023';
    end if;
  end if;

  update public.conversations c
  set settings = coalesce(c.settings, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object(
        'can_send', v_can_send,
        'slow_mode_seconds', v_slow,
        'allow_media', case when p_patch ? 'allow_media'
                            then coalesce((p_patch ->> 'allow_media')::boolean, true) end,
        'allow_member_list', case when p_patch ? 'allow_member_list'
                            then coalesce((p_patch ->> 'allow_member_list')::boolean, true) end,
        'announcement_only', case when p_patch ? 'announcement_only'
                            then coalesce((p_patch ->> 'announcement_only')::boolean, false) end,
        'bubble_color', v_bubble
      ))
  where c.id = p_conversation_id;

  if v_limit is not null then
    update public.conversations set member_limit = v_limit where id = p_conversation_id;
  end if;

  select coalesce(settings, '{}'::jsonb) into v_next
  from public.conversations where id = p_conversation_id;

  perform public.messaging_room_audit(p_conversation_id, v_uid, 'settings', null, null, null, v_next);
  return jsonb_build_object('ok', true, 'settings', v_next,
    'room', public.messaging_room_of(p_conversation_id, v_uid));
end;
$$;

-- -----------------------------------------------------------------------------
-- 2) group_read_list: ajans gönderisinin görenleri yazan kişiye ve yöneticiye açık.
-- -----------------------------------------------------------------------------
create or replace function public.group_read_list(
  p_conversation_id uuid,
  p_message_id uuid,
  p_limit integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_uid uuid := (select auth.uid());
  v_room jsonb;
  v_limit integer := greatest(1, least(coalesce(p_limit, 50), 100));
  v_allowed boolean;
begin
  v_room := public.messaging_room_assert(p_conversation_id, v_uid, 'member');

  -- Kim tam listeyi görür?
  --   * mesajı yazan hesap (özel mesajda kişinin kendisi) — eski kural,
  --   * ajans damgalı mesajda anahtarı çeviren kişi (`sent_by_person`),
  --   * ajans damgalı mesajda oda sahibi/yöneticisi (rank >= 3).
  -- Ajans hesabı insan olarak oturum açmadığı için ikinci ve üçüncü dal olmadan
  -- lider kendi duyurusunun kimler tarafından görüldüğünü hiç göremezdi.
  select coalesce(bool_or(
           m.sender_id = v_uid
           or (
             m.sent_as_agency is not null
             and (
               m.sent_by_person = v_uid
               or public.messaging_role_rank(v_room ->> 'role') >= 3
             )
           )
         ), false)
    into v_allowed
    from public.messages m
    where m.id = p_message_id and m.conversation_id = p_conversation_id;

  if not v_allowed then
    -- Yalnız gönderen tam listeyi görür; diğerleri sayıyı görür (gizlilik tercihi).
    return jsonb_build_object(
      'ok', true,
      'restricted', true,
      'read_count', (
        select count(*)::int from public.message_receipts rc
        where rc.message_id = p_message_id and rc.read_at is not null
      )
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'read_count', (
      select count(*)::int from public.message_receipts rc
      where rc.message_id = p_message_id and rc.read_at is not null
    ),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
               'user_id', rc.user_id,
               'read_at', rc.read_at,
               'username', pr.username,
               'first_name', pr.first_name,
               'last_name', pr.last_name,
               'avatar_url', pr.avatar_url
             ) order by rc.read_at asc)
      from public.message_receipts rc
      left join public.profiles pr on pr.id = rc.user_id
      where rc.message_id = p_message_id
        and rc.read_at is not null
        and rc.user_id <> v_uid
      limit v_limit
    ), '[]'::jsonb)
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- 3) Göç kaydı
-- -----------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230070000', 'room_bubble_color_and_viewers')
on conflict (version) do update set name = excluded.name;
