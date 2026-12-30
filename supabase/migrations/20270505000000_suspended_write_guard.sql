-- ---------------------------------------------------------------------------
-- ASKIDAKİ HESAP SUNUCU TARAFINDA DA DURDURULSUN (2026-12-29)
--
-- Denetim sonucu: banlama auth tarafında çalışıyor (73 askıdaki hesabın
-- 72'sinde auth.users.banned_until dolu, oturumları silinmiş, ban sonrası
-- mesaj yazmamışlar), ANCAK:
--   1) auth.users.banned_until NULL bırakılıp yalnızca profiles_private.status
--      'suspended' yapılan bir hesap oturumunu tazeleyebiliyor;
--   2) kullanıcı yazma yolları hesap durumuna bakmıyordu (askıdaki hesap
--      bildirim ayarını yazabildi).
--
-- Bu migration durumun tek doğru kaynağını bir yardımcıya toplar ve en çok
-- istismar edilen yazma tablolarına tetikleyici koyar. Tetikleyiciler
-- security definer'dır: istemci rolleri yardımcıları doğrudan çağıramaz,
-- böylece "kim yasaklı" sorgusu dışarıya veri sızdırmaz.
--
-- Kapsam dışı bilerek: ödeme/coin düzeltme ve silme (erasure) akışları —
-- orada satırları yönetici/cron yazar, engellemek para kaybına yol açardı.
-- ---------------------------------------------------------------------------
begin;

-- ─── Tek kaynak: hesap engelli mi? ────────────────────────────────────────
-- Dönen değer: 'banned' | 'suspended' | 'closed' | null (engelli değil).
-- suspended_until geçmişse süre dolmuş sayılır (otomatik açma işi beklenmez).
create or replace function public.account_block_reason(p_user_id uuid)
returns text
language sql
stable
security definer
set search_path = 'public', 'auth', 'pg_temp'
as $fn$
  select case
    when au.banned_until is not null and au.banned_until > now() then 'banned'
    when pp.status = 'closed' then 'closed'
    when pp.status = 'suspended'
         and (pp.suspended_until is null or pp.suspended_until > now()) then 'suspended'
    else null
  end
  from auth.users au
  left join public.profiles_private pp on pp.user_id = au.id
  where au.id = p_user_id;
$fn$;

create or replace function public.assert_account_active(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = 'public', 'auth', 'pg_temp'
as $fn$
begin
  if public.account_block_reason(p_user_id) is not null then
    raise exception 'account_not_active' using errcode = '42501';
  end if;
end;
$fn$;

-- ─── Yazma tetikleyicisi ────────────────────────────────────────────────────
-- Yazar kolonu boşsa (istemcisiz/cron yazımı) işlem yapan oturuma bakılır;
-- oturum yoksa svc/cron yazımı engellenmez.
create or replace function public.guard_row_author_active()
returns trigger
language plpgsql
security definer
set search_path = 'public', 'auth', 'pg_temp'
as $fn$
declare
  v_column text := coalesce(TG_ARGV[0], 'user_id');
  v_uid uuid;
begin
  begin
    v_uid := nullif(to_jsonb(NEW) ->> v_column, '')::uuid;
  exception when others then
    v_uid := null;
  end;

  if v_uid is null then
    v_uid := (select auth.uid());
  end if;
  if v_uid is null then
    return NEW;
  end if;

  if public.account_block_reason(v_uid) is not null then
    raise exception 'account_not_active' using errcode = '42501';
  end if;
  return NEW;
end;
$fn$;

drop trigger if exists guard_row_author_active on public.messages;
create trigger guard_row_author_active
  before insert on public.messages
  for each row execute function public.guard_row_author_active('sender_id');

drop trigger if exists guard_row_author_active on public.calls;
create trigger guard_row_author_active
  before insert on public.calls
  for each row execute function public.guard_row_author_active('caller_id');

drop trigger if exists guard_row_author_active on public.gift_transactions;
create trigger guard_row_author_active
  before insert on public.gift_transactions
  for each row execute function public.guard_row_author_active('sender_id');

drop trigger if exists guard_row_author_active on public.feed_posts;
create trigger guard_row_author_active
  before insert on public.feed_posts
  for each row execute function public.guard_row_author_active('user_id');

drop trigger if exists guard_row_author_active on public.stories;
create trigger guard_row_author_active
  before insert on public.stories
  for each row execute function public.guard_row_author_active('user_id');

alter function public.account_block_reason(uuid) owner to postgres;
alter function public.assert_account_active(uuid) owner to postgres;
alter function public.guard_row_author_active() owner to postgres;

-- İstemci rolleri durum sorgusunu doğrudan çağıramaz; yalnızca arka plan
-- anahtarı (Worker ban kontrolü) ve sahip postgres kullanır.
revoke all on function public.account_block_reason(uuid) from public, anon, authenticated;
revoke all on function public.assert_account_active(uuid) from public, anon, authenticated;
revoke all on function public.guard_row_author_active() from public, anon, authenticated;
grant execute on function public.account_block_reason(uuid) to service_role;
grant execute on function public.assert_account_active(uuid) to service_role;
grant execute on function public.guard_row_author_active() to service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270505000000', 'suspended_write_guard')
on conflict (version) do nothing;

commit;
