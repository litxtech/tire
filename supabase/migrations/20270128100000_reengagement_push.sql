-- ---------------------------------------------------------------------------
-- 2 gündür uygulamaya girmeyen kullanıcılara geri kazanım (re-engagement)
-- push bildirimi.
--
-- Akış:
--   1. Worker zamanlanmış görevi (10 dakikada bir) enqueue_inactive_reengagement
--      RPC'sini çağırır.
--   2. Son uygulama etkinliği 2 günden eski olan, aktif hesap + etkin push
--      cihazı + sistem duyuruları tercihi açık kullanıcılar seçilir.
--   3. Metin alıcının hesap/uygulama diline (profiles_private.language) göre
--      hazırlanır; desteklenen 17 dilin tamamı vardır, bilinmeyen dil İngilizceye
--      düşer.
--   4. push_queue'ya 'reengagement' türüyle yazılır. dedupe_key aynı hareketsizlik
--      döneminde (son etkinlik zamanı sabitken) tekrar gönderimi engeller;
--      kullanıcı geri dönüp yeniden 2 gün uzak kaldığında yeni dönem için yeni
--      anahtar oluşur.
--
-- Etkinlik sinyalleri (en yenisi alınır):
--   * user_presence.last_seen_at            (uygulama ön planda nabız)
--   * user_activity_days.last_seen_at       (günlük oturum kaydı)
--   * visitor_sessions.last_seen_at (app)   (uygulama ziyaret oturumları)
--   * push_devices.last_seen_at             (uygulama açılışında token tazeleme)
--   * auth.users.last_sign_in_at            (oturum açma)
--   * profiles_private.created_at           (hiç etkinlik yoksa taban değer)
--
-- Kuyruk kapasitesi: Worker turu başına varsayılan 24 satır eklenir; dağıtım
-- dakikada 12 satır işlediği için kuyruk 20 dakikalık bayatlama sınırına takılmaz.
-- ---------------------------------------------------------------------------

begin;

create or replace function public.enqueue_inactive_reengagement(p_limit integer default 24)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 24), 1), 100);
  v_cutoff timestamptz := now() - interval '2 days';
  v_row record;
  v_title text;
  v_body text;
  v_key text;
  v_rows integer;
  v_queued integer := 0;
begin
  perform pg_advisory_xact_lock(hashtext('reengagement_push:enqueue')::bigint);

  for v_row in
    with device_users as (
      select pd.user_id, max(pd.last_seen_at) as last_device_seen
      from public.push_devices pd
      where not pd.disabled
      group by pd.user_id
    ),
    days as (
      select d.user_id, max(d.last_seen_at) as last_day_seen
      from public.user_activity_days d
      where d.user_id in (select user_id from device_users)
      group by d.user_id
    ),
    sessions as (
      select s.user_id, max(s.last_seen_at) as last_session_seen
      from public.visitor_sessions s
      where s.source = 'app'
        and s.user_id in (select user_id from device_users)
      group by s.user_id
    ),
    candidates as (
      select
        du.user_id,
        coalesce(nullif(pp.language, ''), 'en') as language,
        greatest(
          coalesce(up.last_seen_at, 'epoch'::timestamptz),
          coalesce(u.last_sign_in_at, 'epoch'::timestamptz),
          coalesce(d.last_day_seen, 'epoch'::timestamptz),
          coalesce(s.last_session_seen, 'epoch'::timestamptz),
          coalesce(du.last_device_seen, 'epoch'::timestamptz),
          coalesce(pp.created_at, 'epoch'::timestamptz)
        ) as last_active_at
      from device_users du
      join public.profiles_private pp on pp.user_id = du.user_id
      join public.profiles pr on pr.id = du.user_id
      join auth.users u on u.id = du.user_id
      left join public.user_presence up on up.user_id = du.user_id
      left join days d on d.user_id = du.user_id
      left join sessions s on s.user_id = du.user_id
      where pp.status = 'active'
        and coalesce(pp.onboarding_completed, false)
        and not exists (
          select 1 from public.official_accounts oa
          where oa.user_id = du.user_id
        )
        and public.notifications_enabled(du.user_id, 'system')
    )
    select c.user_id, c.language, c.last_active_at
    from candidates c
    where c.last_active_at <= v_cutoff
      and not exists (
        select 1 from public.push_queue q
        where q.dedupe_key = 'reengage_2d:' || c.user_id::text || ':'
          || to_char(c.last_active_at at time zone 'UTC', 'YYYYMMDDHH24MISS')
      )
    order by c.last_active_at desc
    limit v_limit
  loop
    v_key := 'reengage_2d:' || v_row.user_id::text || ':'
      || to_char(v_row.last_active_at at time zone 'UTC', 'YYYYMMDDHH24MISS');

    case v_row.language
      when 'tr' then
        v_title := 'Nerdesin sen?';
        v_body := 'Sen yokken yeni insanlar geldi, ortam efsane! Hadi gel, seni bekliyoruz.';
      when 'es' then
        v_title := '¿Dónde estás?';
        v_body := '¡Mientras no estabas llegaron personas nuevas y el ambiente está increíble! Vuelve, te estamos esperando.';
      when 'fr' then
        v_title := 'Où es-tu ?';
        v_body := 'De nouvelles personnes sont arrivées pendant ton absence et l''ambiance est géniale ! Reviens, on t''attend.';
      when 'de' then
        v_title := 'Wo bist du?';
        v_body := 'Während du weg warst, sind neue Leute gekommen – die Stimmung ist der Wahnsinn! Komm zurück, wir warten auf dich.';
      when 'pt' then
        v_title := 'Cadê você?';
        v_body := 'Chegaram pessoas novas enquanto você não estava e o clima está incrível! Volta, estamos te esperando.';
      when 'ru' then
        v_title := 'Ты где?';
        v_body := 'Пока тебя не было, пришли новые люди, и атмосфера просто супер! Возвращайся, мы тебя ждём.';
      when 'ar' then
        v_title := 'أين أنت؟';
        v_body := 'وصل أشخاص جدد أثناء غيابك والأجواء رائعة! تعال، نحن بانتظارك.';
      when 'fa' then
        v_title := 'کجایی؟';
        v_body := 'وقتی نبودی آدم‌های جدید اومدن و فضا فوق‌العاده‌ست! بیا، منتظرت هستیم.';
      when 'hi' then
        v_title := 'तुम कहाँ हो?';
        v_body := 'तुम्हारे बिना नए लोग आए और माहौल कमाल का है! आओ, हम तुम्हारा इंतज़ार कर रहे हैं।';
      when 'id' then
        v_title := 'Kamu di mana?';
        v_body := 'Ada orang-orang baru berdatangan saat kamu pergi dan suasananya seru banget! Ayo balik, kami menunggumu.';
      when 'ms' then
        v_title := 'Awak pergi mana?';
        v_body := 'Ada orang baharu datang semasa awak tiada dan suasananya memang hebat! Ayuh kembali, kami menunggu awak.';
      when 'fil' then
        v_title := 'Nasaan ka?';
        v_body := 'May mga bagong tao na dumating habang wala ka at sobrang saya ng vibe! Halika na, hinihintay ka namin.';
      when 'ja' then
        v_title := 'どこにいるの？';
        v_body := 'あなたがいない間に新しい人がたくさん来て、雰囲気が最高だよ！早く戻ってきてね、みんな待ってるよ。';
      when 'ko' then
        v_title := '어디 있어?';
        v_body := '너 없는 사이에 새로운 사람들이 많이 왔어, 분위기 진짜 좋아! 얼른 돌아와, 다들 기다리고 있어.';
      when 'zh' then
        v_title := '你在哪里？';
        v_body := '你不在的时候来了好多新朋友，气氛超棒！快回来吧，大家都在等你。';
      when 'th' then
        v_title := 'คุณอยู่ไหน?';
        v_body := 'ช่วงที่คุณไม่อยู่มีคนใหม่เข้ามาเพียบ บรรยากาศปังมาก! กลับมาเถอะ เรารอคุณอยู่';
      else
        v_title := 'Where are you?';
        v_body := 'New people arrived while you were gone — the atmosphere is amazing! Come on back, we''re waiting for you.';
    end case;

    insert into public.push_queue (user_id, kind, dedupe_key, payload)
    values (
      v_row.user_id,
      'reengagement',
      v_key,
      jsonb_build_object(
        'title', v_title,
        'body', v_body,
        'data', jsonb_build_object(
          'deep_link', '/',
          'type', 'reengagement'
        )
      )
    )
    on conflict (dedupe_key) do nothing;

    get diagnostics v_rows = row_count;
    v_queued := v_queued + v_rows;
  end loop;

  return jsonb_build_object('ok', true, 'queued', v_queued);
end;
$$;

revoke all on function public.enqueue_inactive_reengagement(integer) from public, anon, authenticated;
grant execute on function public.enqueue_inactive_reengagement(integer) to service_role;

commit;
