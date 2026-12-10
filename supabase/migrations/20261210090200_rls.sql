begin;

alter table public.profiles enable row level security;
alter table public.profiles_private enable row level security;
alter table public.age_verifications enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;

-- Varsayılan Supabase izinlerini daralt
revoke all on public.profiles from anon, authenticated;
revoke all on public.profiles_private from anon, authenticated;
revoke all on public.age_verifications from anon, authenticated;
revoke all on public.blocks from anon, authenticated;
revoke all on public.reports from anon, authenticated;

-- profiles: herkese açık alanlar okunur, yalnızca izinli alanlar güncellenir
grant select (id, username, first_name, last_name, bio, avatar_url, avatar_key, country_code, created_at, updated_at)
  on public.profiles to authenticated;
grant update (username, first_name, last_name, bio, avatar_url, avatar_key, country_code, updated_at)
  on public.profiles to authenticated;

-- profiles_private: sahibi tüm satırı okur; yalnızca dil alanını değiştirebilir
grant select (user_id, birth_date, language, role, status, created_at, updated_at)
  on public.profiles_private to authenticated;
grant update (language) on public.profiles_private to authenticated;

-- age_verifications: sahibi durumu okur; yazma yalnızca sunucu tarafında
grant select (user_id, status, provider, reviewed_at, created_at, updated_at)
  on public.age_verifications to authenticated;

grant select (blocker_id, blocked_id, created_at) on public.blocks to authenticated;
grant insert (blocker_id, blocked_id) on public.blocks to authenticated;
grant delete on public.blocks to authenticated;

grant select (id, reporter_id, reported_user_id, reason, details, status, created_at, updated_at)
  on public.reports to authenticated;
grant insert (reporter_id, reported_user_id, reason, details) on public.reports to authenticated;
grant update (status, updated_at) on public.reports to authenticated;

-- profiles
create policy profiles_select_authenticated
  on public.profiles for select to authenticated
  using (true);

create policy profiles_update_own
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- profiles_private
create policy profiles_private_select_own_or_admin
  on public.profiles_private for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create policy profiles_private_update_own
  on public.profiles_private for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- age_verifications
create policy age_verifications_select_own_or_admin
  on public.age_verifications for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

-- blocks: yalnızca engelleyen kullanıcı (ve yönetici) görebilir
create policy blocks_select_own_or_admin
  on public.blocks for select to authenticated
  using (blocker_id = (select auth.uid()) or public.is_admin());

create policy blocks_insert_own
  on public.blocks for insert to authenticated
  with check (blocker_id = (select auth.uid()));

create policy blocks_delete_own
  on public.blocks for delete to authenticated
  using (blocker_id = (select auth.uid()));

-- reports: şikayet eden kendi kayıtlarını görür, yönetici tümünü yönetir
create policy reports_insert_own
  on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()));

create policy reports_select_own_or_admin
  on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) or public.is_admin());

create policy reports_update_admin
  on public.reports for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

commit;
