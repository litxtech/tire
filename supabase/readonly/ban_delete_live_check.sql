-- Canlı okuma doğrulaması (salt okunur). Hiçbir satır değiştirmez.
-- Her blok tek başına çalıştırılabilir; pg_cron yoksa 1. blok hata verir, diğerleri etkilenmez.

-- 1) pg_cron: ban süresi işi kayıtlı mı
select jobid, jobname, schedule, active, left(command, 120) as command
from cron.job
where jobname = 'admin_expire_user_bans';

-- 2) Uygulanan migration sürümleri (son 6)
select version, name
from supabase_migrations.schema_migrations
order by version desc
limit 6;

-- 3) Yeni nesneler zaten var mı (kısmi uygulama izi)
select
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('account_is_hidden','account_notice_text','account_notify')) as new_functions,
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles_private'
      and column_name = 'suspension_reason') as suspension_reason_col,
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'push_queue'
      and column_name = 'direct_devices') as direct_devices_col;

-- 4) my_account_state dönüş sütunları
select p.proname, pg_get_function_result(p.oid) as returns
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'my_account_state';

-- 5) Süresi dolduğu hâlde açık kalmış banlar (cron çalışmıyorsa birikir)
select pp.user_id, pp.status, pp.suspended_until, now() - pp.suspended_until as overdue
from public.profiles_private pp
where pp.status = 'suspended'
  and pp.suspended_until is not null
  and pp.suspended_until <= now()
order by pp.suspended_until;

-- 6) Ban durumu özeti
select
  count(*) filter (where status = 'suspended' and suspended_until is null) as permanent_bans,
  count(*) filter (where status = 'suspended' and suspended_until > now()) as active_timed_bans,
  count(*) filter (where status = 'closed') as closed_accounts,
  count(*) filter (where status = 'restricted') as restricted_accounts
from public.profiles_private;

-- 7) Profil durumu ile auth banı uyuşmayan hesaplar
select u.id as user_id, pp.status, u.banned_until, u.deleted_at
from auth.users u
left join public.profiles_private pp on pp.user_id = u.id
where (u.banned_until is not null and u.banned_until > now()
       and coalesce(pp.status::text, 'unknown') <> 'suspended')
   or (pp.status = 'suspended' and (u.banned_until is null or u.banned_until <= now()))
order by u.banned_until desc nulls last
limit 50;

-- 8) Kalıcı silinen hesaplar (arşiv)
select user_id, username, reason, media_status, restore_status, created_at
from public.admin_deleted_users
order by created_at desc
limit 20;

-- 9) Silme medya işleri
select direction, status, count(*) as jobs, max(updated_at) as last_update
from public.admin_deleted_media_jobs
group by direction, status
order by direction, status;

-- 10) Son ban / durum / silme denetim kayıtları
select action, entity_id, created_at, after_data, reason
from public.admin_audit_log
where action in ('user_banned','user_status_changed','admin_hard_delete_user','user_ban_expired')
order by created_at desc
limit 20;

-- 11) Push kuyruğu sağlığı
select status, count(*) as rows, min(created_at) as oldest, max(created_at) as newest
from public.push_queue
group by status
order by status;

-- 12) Görünürlük policy durumu (uygulama öncesi)
select tablename, policyname,
       coalesce(qual like '%account_is_hidden%', false) as has_hidden_guard
from pg_policies
where schemaname = 'public'
  and tablename in ('profiles','calls','messages','gift_broadcasts')
  and policyname in ('profiles_select_authenticated','calls_select_participants',
                     'messages_select_participant','gift_broadcasts_select_authenticated')
order by tablename;

-- 13) Şu an gizlenmesi gereken hesap sayısı
select
  count(*) filter (where u.deleted_at is not null) as deleted_shells,
  count(*) filter (where u.banned_until is not null and u.banned_until > now()) as auth_banned
from auth.users u;
