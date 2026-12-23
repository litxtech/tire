-- 20270228350000_gate_task_rewards_and_notifications.sql
--
-- Görevler (tasks / task-earn) modülü arayüzde feature_controls ile gizlendi
-- (tasks.screen=false, profile.tasks=false, tasks.earn=false, tasks.legacy=false).
-- Bu migration aynı modülü SUNUCU tarafında da kapatır:
--   1) Yeni görev ödülü coini coin defterine yazılmaz.
--   2) Yeni görev bildirimi oluşmaz (notifications INSERT engellenince
--      notifications_push_enqueue tetikleyicisi de çalışmaz → push da gitmez).
--   3) Kullanıcının bildirim listesinde/rozetinde duran ESKİ görev bildirimleri
--      gizlenir. Satırlar silinmez; tasks.screen geri açılırsa kendiliklerinden
--      görünür olur.
--
-- DAVET (referral) SİSTEMİNE DOKUNMAZ:
--   • referral_credit_reward → coin_ledger entry_type 'bonus'  (guard yalnızca
--     'task_reward' yakalar, 'bonus' serbest)
--   • referral_notify        → notifications entity_type 'referral'
--     (gizleme filtresi yalnızca entity_type='task' satırlarını keser)
--   • profil davet kartı (profile.invite) ve tasks.invite bayrakları olduğu gibi kalır.
--
-- ÇERÇEVE DIŞI BIRAKILANLAR (bilerek dokunulmadı):
--   • sync_avatar_level_rewards → kind='reward_credited' ama payload->>'type'
--     ='avatar_level' ve task_id TAŞIMIYOR → bildirim olarak geçmeye devam eder.
--   • identity_reward / admin_adjustment / purchase / star / wealth / agency yolları.
--
-- Geri alma: update public.feature_controls set enabled=true where feature_key='tasks.screen';
-- (Tüm kontroller bu tek bayrağa bağlı.) Tam geri alma için dosyanın sonundaki
-- DROP bloğunu çalıştır.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1) Ortak bayra okuyucu — satır yoksa özellik AÇIK sayılır (mevcut useFeature
--    davranışıyla aynı varsayılan).
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.feature_enabled(p_key text)
returns boolean
language sql
stable
set search_path to 'public', 'pg_temp'
as $fn$
  select coalesce(
    (select fc.enabled from public.feature_controls fc where fc.feature_key = p_key),
    true
  );
$fn$;

comment on function public.feature_enabled(text) is 'feature_controls tek satir okuyucusu; kayitli degilse true doner. Guard tetikleyicileri kullanir.';

-- ─────────────────────────────────────────────────────────────────────────────
-- 2) Görev ödülü coin yazmasını kes.
--    Kapsanan yollar (hepsi entry_type='task_reward' yazar):
--      claim_task_reward, claim_task_earn → task_earn_credit,
--      admin_review_task_earn_submission, admin_release_task_earn_reward,
--      admin_resolve_task_earn_appeal, task_earn_process_invite.
--    BEFORE INSERT olduğu için cüzdan balance_after/finance_events/push
--    zincirine hiç girilmez; referral ('bonus') ve diğer entry_type'lar etkilenmez.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.guard_task_reward_credit()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $fn$
begin
  if new.entry_type = 'task_reward' and not public.feature_enabled('tasks.screen') then
    raise exception 'tasks_disabled' using errcode = '25000';
  end if;
  return new;
end;
$fn$;

drop trigger if exists coin_ledger_guard_task_reward on public.coin_ledger;
create trigger coin_ledger_guard_task_reward
  before insert on public.coin_ledger
  for each row execute function public.guard_task_reward_credit();

-- ─────────────────────────────────────────────────────────────────────────────
-- 3) Yeni görev bildirimlerini kes (orijinal semantik korunur, tek ekleme yapılır).
--    task_notifications satırı YAZILMAYA devam eder (denetim/istisna izi),
--    yalnızca kullanıcıya giden notifications satırı üretilmez.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.notifications_on_task()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $fn$
begin
  -- Görevler kapalıysa görev kaynaklı bildirimleri kullanıcıya iletme.
  if not public.feature_enabled('tasks.screen')
     and (
       new.kind in ('daily_tasks', 'weekly_expiring', 'submission_approved', 'invite_completed')
       or (new.kind = 'reward_credited' and new.payload ? 'task_id')
     ) then
    return new;
  end if;

  if public.notifications_enabled(new.user_id, 'task') then
    insert into public.notifications (
      user_id, kind, entity_type, entity_id, data
    )
    values (
      new.user_id, 'task', 'task', new.id,
      coalesce(new.payload, '{}'::jsonb) || jsonb_build_object('task_kind', new.kind)
    );
  end if;
  return new;
end;
$fn$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4) Eski görev bildirimlerini liste + rozet + sayaçtan gizle.
--    Filtre: kind='task' AND entity_type='task'  → davet bildirimleri
--    (entity_type='referral') görünmeye devam eder.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.notifications_list(
  p_limit integer default 40,
  p_before timestamp with time zone default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_uid uuid := (select auth.uid());
  v_profile_views_enabled boolean;
  v_tasks_enabled boolean;
  v_items jsonb;
  v_unread integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select coalesce(fc.enabled, true)
  into v_profile_views_enabled
  from (select 1) one
  left join public.feature_controls fc
    on fc.feature_key = 'notifications.profile_views';

  v_tasks_enabled := public.feature_enabled('tasks.screen');

  select coalesce(jsonb_agg(item order by created_at desc), '[]'::jsonb)
  into v_items
  from (
    select n.created_at, jsonb_build_object(
      'id', n.id,
      'kind', n.kind,
      'created_at', n.created_at,
      'read_at', n.read_at,
      'group_key', n.group_key,
      'preview_url', n.preview_url,
      'actor_id', n.actor_id,
      'actor_username', pr.username,
      'actor_first_name', pr.first_name,
      'actor_last_name', pr.last_name,
      'actor_avatar_url', pr.avatar_url,
      'data', n.data
    ) as item
    from public.notifications n
    left join public.profiles pr on pr.id = n.actor_id
    where n.user_id = v_uid
      and (p_before is null or n.created_at < p_before)
      and (v_profile_views_enabled or n.kind <> 'profile_view')
      and (v_tasks_enabled or not (n.kind = 'task' and n.entity_type = 'task'))
    order by n.created_at desc
    limit greatest(1, least(coalesce(p_limit, 40), 100))
  ) s;

  select count(*)::int into v_unread
  from public.notifications n
  where n.user_id = v_uid
    and n.read_at is null
    and (v_profile_views_enabled or n.kind <> 'profile_view')
    and (v_tasks_enabled or not (n.kind = 'task' and n.entity_type = 'task'));

  return jsonb_build_object('items', v_items, 'unread', v_unread);
end;
$fn$;

create or replace function public.notifications_unread_count()
returns integer
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $fn$
  select count(*)::int
  from public.notifications n
  where n.user_id = (select auth.uid())
    and n.read_at is null
    and (
      n.kind <> 'profile_view'
      or coalesce((
        select fc.enabled
        from public.feature_controls fc
        where fc.feature_key = 'notifications.profile_views'
      ), true)
    )
    and (
      not (n.kind = 'task' and n.entity_type = 'task')
      or public.feature_enabled('tasks.screen')
    );
$fn$;

create or replace function public.unread_badge_total(p_user_id uuid default null)
returns integer
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_caller uuid := (select auth.uid());
  v_uid uuid := coalesce(p_user_id, (select auth.uid()));
  v_profile_views_enabled boolean;
  v_tasks_enabled boolean;
  v_notifications integer;
  v_messages integer;
begin
  if v_uid is null then
    return 0;
  end if;
  -- Oturum sahibi yalnızca kendi sayısını okuyabilir; servis rolü her kullanıcıyı.
  if v_caller is not null and v_caller <> v_uid then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select coalesce(fc.enabled, true)
  into v_profile_views_enabled
  from (select 1) one
  left join public.feature_controls fc
    on fc.feature_key = 'notifications.profile_views';

  v_tasks_enabled := public.feature_enabled('tasks.screen');

  select count(*)::int into v_notifications
  from public.notifications n
  where n.user_id = v_uid
    and n.read_at is null
    and (v_profile_views_enabled or n.kind <> 'profile_view')
    and (v_tasks_enabled or not (n.kind = 'task' and n.entity_type = 'task'));

  select count(*)::int into v_messages
  from public.conversation_participants cp
  join public.messages m
    on m.conversation_id = cp.conversation_id
  where cp.user_id = v_uid
    and m.sender_id <> v_uid
    and m.deleted_at is null
    and m.created_at > coalesce(cp.last_read_at, 'epoch'::timestamptz)
    and m.created_at > coalesce(cp.deleted_at, 'epoch'::timestamptz)
    and not exists (
      select 1
      from public.message_deletions md
      where md.message_id = m.id and md.user_id = v_uid
    );

  return coalesce(v_notifications, 0) + coalesce(v_messages, 0);
end;
$fn$;

-- ─────────────────────────────────────────────────────────────────────────────
-- 5) Yüzey temizliği: görev RPC'leri anonim çağrılamaz (hepsi auth.uid() ile
--    çalıştığı için oturumlu davranış değişmez), ve artık sunucu da bayrağa bakar.
-- ─────────────────────────────────────────────────────────────────────────────
revoke execute on function public.claim_task_reward(uuid) from anon;
revoke execute on function public.claim_task_earn(uuid) from anon;
revoke execute on function public.submit_task_earn(uuid, uuid, text, text, jsonb, text, text, jsonb) from anon;
revoke execute on function public.add_task_earn_evidence(uuid, jsonb) from anon;
revoke execute on function public.request_task_earn_appeal(uuid, text) from anon;
revoke execute on function public.get_my_task_earn_board() from anon;
revoke execute on function public.record_daily_activity() from anon;

-- ─────────────────────────────────────────────────────────────────────────────
-- Doğrulama (çalıştırıldıktan sonra, salt-okunur):
--   select public.feature_enabled('tasks.screen');                     -- false
--   select count(*) from public.task_notifications;                    -- artar (denetim izi)
--   select count(*) from public.notifications
--     where kind='task' and entity_type='task'
--       and created_at > now() - interval '1 hour';                    -- 0 olmalı
--   select count(*) from public.coin_ledger
--     where entry_type='task_reward' and created_at > now() - interval '1 hour';  -- 0 olmalı
--   select count(*) from public.coin_ledger
--     where entry_type='bonus' and created_at > now() - interval '7 days';        -- davet ödülleri akmaya devam eder
--
-- Tam geri alma:
--   drop trigger coin_ledger_guard_task_reward on public.coin_ledger;
--   drop function public.guard_task_reward_credit();
--   drop function public.feature_enabled(text);
--   -- notifications_on_task / notifications_list / notifications_unread_count /
--   -- unread_badge_total önceki tanımlarına eski migration dosyalarıyla döndürülür.
-- ─────────────────────────────────────────────────────────────────────────────
