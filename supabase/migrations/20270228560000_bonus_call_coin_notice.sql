-- 2026-12-24 — Görüşme sırasında "hediye coin" uyarısı (yalnızca sunucu tarafı).
--
-- Amac: kendi hediye (bonus) kasasindan odenen bir gorushme sirasinda, arayan
-- tarafa tek seferlik, kisa ve yonlendirici bir bilgi verilmesi. Uyarinin
-- gostermesi icin istemcide yeni bir metin veya bilesen YOK; mevcut iki yuzey
-- kullanilir:
--   * kind='system' bildirim satiri -> uygulama zil listesi sunucunun
--     title/body metnini oldugu gibi gosteriyor (features/notifications/describe.ts).
--   * push_queue satiri -> Worker payload metnini dogrudan iletıyor, tur
--     whitelist'i yok.
-- Yani yeni derleme (build) gerektirmez; kurulu surumlerde calisir.
--
-- Guvenlik ilkeleri (bu migration gorushme akisina dokunmaz):
--   * calls tablosuna tetikleyici EKLENMEZ, guncelleme/insert yapilmaz;
--     fonksiyon calls uzerinden yalnizca okuma yapar. Bir hata durumunda
--     yalnizca uyarinin kendisi dusur, aramanin kendisi etkilenmez.
--   * Her gorushme icin en fazla bir uyar, her kullanici icin gunde en fazla
--     iki uyar (ayni satir tekrar edilmez; hem push_queue dedupe_key hem de
--     notifications kaydi ile korunur).
--   * Kapanis anahtari feature_controls 'calls.bonus_coin_notice' satiridir;
--     false yazildigi anda cron hicbir sey yazmayi birakir.
--   * 'announcements' tercihi kapali olan kullanicilara hicbir sey yazilmaz.
--   * Yalnizca baglanmis, hala surerken kabul edilen (status='accepted') ve
--     hediye kasasi gorushmenin yaklasik 15 dakikasini karsilamayan cagrilarda
--     uyar; baskisi olmayan, gercek bir bilgi anidir.

-- ---------------------------------------------------------------------------
-- 1) Kapanis anahtari (istemci kataloglarinda olmayan sunucu tarafi anahtari)
-- ---------------------------------------------------------------------------

insert into public.feature_controls (feature_key, enabled, updated_at)
values ('calls.bonus_coin_notice', true, now())
on conflict (feature_key) do nothing;

-- ---------------------------------------------------------------------------
-- 2) Tarama/uyari fonksiyonu
-- ---------------------------------------------------------------------------

create or replace function public.enqueue_bonus_call_notice()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row record;
  v_title text;
  v_body text;
  v_note uuid;
  v_sent integer := 0;
  v_checked integer := 0;
begin
  if not public.feature_enabled('calls.bonus_coin_notice') then
    return jsonb_build_object('sent', 0, 'status', 'disabled');
  end if;

  for v_row in
    select
      c.id as call_id,
      c.caller_id,
      c.price_per_minute,
      cw.bonus_coins,
      pp.language
    from public.calls c
    join public.coin_wallets cw on cw.user_id = c.caller_id
    join public.profiles_private pp on pp.user_id = c.caller_id
    where c.status = 'accepted'
      and c.answered_at is not null
      and c.answered_at <= now() - interval '40 seconds'
      and c.answered_at >= now() - interval '3 hours'
      and cw.bonus_coins > 0
      and cw.bonus_coins < c.price_per_minute * 15
      and not exists (
        select 1 from public.push_queue q
        where q.dedupe_key = 'bonus-call-notice:' || c.id::text
      )
      and not exists (
        select 1 from public.notifications n
        where n.user_id = c.caller_id
          and n.kind = 'system'
          and n.entity_type = 'call'
          and n.entity_id = c.id
          and n.data ->> 'source' = 'bonus_call'
      )
    order by c.answered_at
    limit 25
  loop
    v_checked := v_checked + 1;

    continue when not coalesce(
      (select p.announcements from public.push_preferences p where p.user_id = v_row.caller_id),
      true
    );

    continue when (
      select count(*)::int
      from public.notifications n
      where n.user_id = v_row.caller_id
        and n.kind = 'system'
        and n.data ->> 'source' = 'bonus_call'
        and n.created_at >= date_trunc('day', now())
    ) >= 2;

    if v_row.language = 'tr' then
      v_title := 'Hediye coinin azalıyor';
      v_body := 'Bu görüşme hediye coinlerle işliyor. Bitince kalan süre gerçek coin '
        || 'bakiyenden düşer; bakiye yetmezse görüşme sona erer.';
    else
      v_title := 'Bonus coins running low';
      v_body := 'This call is using bonus coins. When they run out, the remaining time is '
        || 'paid from your coin balance and the call ends if it is not enough.';
    end if;

    insert into public.notifications (user_id, kind, entity_type, entity_id, data)
    values (
      v_row.caller_id,
      'system',
      'call',
      v_row.call_id,
      jsonb_build_object(
        'source', 'bonus_call',
        'title', v_title,
        'body', v_body,
        'deep_link', '/wallet?tab=packages',
        'call_id', v_row.call_id::text
      )
    )
    returning id into v_note;

    if exists (
      select 1 from public.push_devices d
      where d.user_id = v_row.caller_id and not d.disabled
    ) then
      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_row.caller_id,
        'system',
        'bonus-call-notice:' || v_row.call_id::text,
        jsonb_build_object(
          'title', v_title,
          'body', v_body,
          'data', jsonb_build_object(
            'deep_link', '/wallet?tab=packages',
            'type', 'system',
            'notification_id', v_note::text,
            'call_id', v_row.call_id::text,
            'collapse_key', 'bonus-call-notice:' || v_row.call_id::text
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;

    v_sent := v_sent + 1;
  end loop;

  return jsonb_build_object('sent', v_sent, 'checked', v_checked);
end;
$$;

comment on function public.enqueue_bonus_call_notice() is
  'Surmekte olan ve hediye kasasindan odenen gorusmelerde arayan tarafa tek seferlik sistem bildirimi + push yazar. calls uzerinde yazma yapmaz.';

revoke all on function public.enqueue_bonus_call_notice() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3) Ucuz tarama icin kismi indeks
-- ---------------------------------------------------------------------------

create index if not exists calls_accepted_answered_idx
  on public.calls (answered_at)
  where status = 'accepted';

-- ---------------------------------------------------------------------------
-- 4) Zamanlama: dakikada bir, tamamen veritabanı içinde
-- ---------------------------------------------------------------------------

do $$
begin
  perform cron.unschedule('bonus_call_notice');
exception
  when others then null;
end;
$$;

do $$
begin
  perform cron.schedule('bonus_call_notice', '* * * * *',
    'select public.enqueue_bonus_call_notice()');
exception
  when others then
    raise warning 'bonus_call_notice cron schedule atlandi: %', sqlerrm;
end;
$$;

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228560000', 'bonus_call_coin_notice')
on conflict (version) do nothing;
