-- ===========================================================================
-- SESLİ SOHBET: KATILIM SINIRI 39 (40. KİŞİ ALINMAZ)
--
-- İstek (2027-01-01): Odaya 40. kişi alınmasın; doluysa kullanıcıya
-- "Koltuk boşalırsa alacağız seni" mesajı gösterilsin.
--
-- `room_voice_join` son tanımı (20270628000000_room_voice_admin_moderation.sql)
-- korunur; yalnızca kapasite eşiği 40'tan 39'a çekilir. Böylece en fazla 39
-- katılımcı odada bulunur, 40. kişi `room_full` (54000) ile reddedilir.
-- İstemci `room_full` hatasını `roomVoice.errorFull` anahtarına çevirir; bu
-- anahtarın metni "Koltuk boşalırsa alacağız seni" olarak güncellendi.
--
-- Not: Canlı tanım 2027-01-01'de okundu; canlıda henüz
-- 20270628000000 uygulanmamış (moderasyon sürümü öncesi tanım). Bu migration
-- sırayla 20270628000000 ve 20270712000000'den SONRA uygulanmalıdır;
-- `room_voice_moderation` tablosuna ve `room_voice_member_ok` yer kapısına
-- atıf yapan güncel gövdeyi taşır.
-- ===========================================================================

begin;

create or replace function public.room_voice_join(p_conversation_id uuid, p_muted boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_muted boolean := coalesce(p_muted, false);
  v_active integer;
  v_admin_muted boolean := false;
  v_kicked boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not public.room_voice_member_ok(p_conversation_id, v_uid) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  select
    coalesce(bool_or(m.muted_by_admin), false),
    coalesce(bool_or(m.kicked_until > now()), false)
  into v_admin_muted, v_kicked
  from public.room_voice_moderation m
  where m.conversation_id = p_conversation_id
    and m.user_id = v_uid;

  if v_kicked then
    raise exception 'room_kicked' using errcode = '42501';
  end if;
  if v_admin_muted then
    v_muted := true;
  end if;

  perform public.room_voice_prune(p_conversation_id);

  select count(*)::int into v_active
  from public.room_voice_participants rv
  where rv.conversation_id = p_conversation_id
    and rv.user_id <> v_uid;
  -- En fazla 39 katılımcı: 40. kişi reddedilir.
  if v_active >= 39 then
    raise exception 'room_full' using errcode = '54000';
  end if;

  insert into public.room_voice_participants (
    conversation_id, user_id, muted, muted_by_admin, joined_at, last_seen_at
  )
  values (p_conversation_id, v_uid, v_muted, v_admin_muted, now(), now())
  on conflict (conversation_id, user_id) do update
    set muted = excluded.muted,
        muted_by_admin = excluded.muted_by_admin,
        last_seen_at = now(),
        speaking = false,
        on_floor = case
          when excluded.muted_by_admin then false
          else public.room_voice_participants.on_floor
        end,
        queued_at = case
          when excluded.muted_by_admin then null
          else public.room_voice_participants.queued_at
        end;

  return public.room_voice_payload(p_conversation_id);
end;
$function$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270714000000', 'room_voice_join_cap_39')
on conflict (version) do update set name = excluded.name;

commit;
