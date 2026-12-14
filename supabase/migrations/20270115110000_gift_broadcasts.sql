begin;

-- ---------------------------------------------------------------------------
-- Büyük hediye duyuruları (uygulama içi pırıltılı bildirim)
--
-- Hediye gönderildiğinde yalnızca alıcıya bildirim gitmesi yerine, belirli bir
-- coin eşiğinin üzerindeki hediyeler tüm kullanıcılara canlı duyurulur.
-- Duyuru satırı sunucuda üretilir; istemci yalnızca Realtime ile dinler.
-- Görüntülü görüşme ekranında gösterilip gösterilmemesi istemci kararıdır.
-- ---------------------------------------------------------------------------

create table if not exists public.gift_broadcast_settings (
  id smallint primary key default 1 check (id = 1),
  enabled boolean not null default true,
  leaderboard_enabled boolean not null default true,
  min_coins integer not null default 500
    check (min_coins between 1 and 1000000),
  updated_at timestamptz not null default now()
);

insert into public.gift_broadcast_settings (id)
values (1)
on conflict (id) do nothing;

alter table public.gift_broadcast_settings enable row level security;
revoke all on table public.gift_broadcast_settings from public, anon, authenticated;

create table if not exists public.gift_broadcasts (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null unique
    references public.gift_transactions (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  recipient_id uuid not null references auth.users (id) on delete cascade,
  sender_username text not null,
  sender_display_name text not null,
  recipient_username text not null,
  recipient_display_name text not null,
  gift_id text not null,
  gift_name_tr text not null,
  gift_name_en text not null,
  animation_asset_key text not null,
  quantity smallint not null check (quantity between 1 and 10),
  total_coins integer not null check (total_coins >= 1),
  created_at timestamptz not null default now()
);

create index if not exists gift_broadcasts_created_idx
  on public.gift_broadcasts (created_at desc);

alter table public.gift_broadcasts enable row level security;
revoke all on table public.gift_broadcasts from public, anon, authenticated;
grant select on table public.gift_broadcasts to authenticated;

drop policy if exists gift_broadcasts_select_authenticated on public.gift_broadcasts;
create policy gift_broadcasts_select_authenticated
  on public.gift_broadcasts for select to authenticated
  using (true);

-- Realtime: yeni duyurular anında istemciye düşer.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'gift_broadcasts'
     ) then
    alter publication supabase_realtime add table public.gift_broadcasts;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Hediye işleminden duyuru üretimi
-- ---------------------------------------------------------------------------

create or replace function public.gift_broadcast_on_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_enabled boolean;
  v_min integer;
begin
  if new.status <> 'sent' then
    return new;
  end if;

  select enabled, min_coins
    into v_enabled, v_min
  from public.gift_broadcast_settings
  where id = 1;

  if not coalesce(v_enabled, true) then
    return new;
  end if;
  if new.total_coins < coalesce(v_min, 500) then
    return new;
  end if;

  insert into public.gift_broadcasts (
    transaction_id, sender_id, recipient_id,
    sender_username, sender_display_name,
    recipient_username, recipient_display_name,
    gift_id, gift_name_tr, gift_name_en, animation_asset_key,
    quantity, total_coins, created_at
  )
  select
    g.id,
    g.sender_id,
    g.recipient_id,
    coalesce(s.username, 'sigo'),
    coalesce(
      nullif(btrim(concat_ws(' ', s.first_name, s.last_name)), ''),
      s.username,
      'SIGO'
    ),
    coalesce(r.username, 'sigo'),
    coalesce(
      nullif(btrim(concat_ws(' ', r.first_name, r.last_name)), ''),
      r.username,
      'SIGO'
    ),
    g.gift_id,
    gc.name_tr,
    gc.name_en,
    g.animation_asset_key,
    g.quantity,
    g.total_coins,
    g.created_at
  from public.gift_transactions g
  join public.gift_catalog gc on gc.id = g.gift_id
  left join public.profiles s on s.id = g.sender_id
  left join public.profiles r on r.id = g.recipient_id
  where g.id = new.id
  on conflict (transaction_id) do nothing;

  return new;
end;
$$;

revoke all on function public.gift_broadcast_on_insert() from public, anon, authenticated;

drop trigger if exists gift_transactions_broadcast on public.gift_transactions;
create trigger gift_transactions_broadcast
after insert on public.gift_transactions
for each row execute function public.gift_broadcast_on_insert();

-- ---------------------------------------------------------------------------
-- Okuma / temizlik
-- ---------------------------------------------------------------------------

create or replace function public.get_recent_gift_broadcasts(p_limit integer default 5)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(x.item order by x.created_at desc), '[]'::jsonb)
  from (
    select
      g.created_at,
      jsonb_build_object(
        'id', g.id,
        'transaction_id', g.transaction_id,
        'sender_id', g.sender_id,
        'sender_username', g.sender_username,
        'sender_display_name', g.sender_display_name,
        'recipient_id', g.recipient_id,
        'recipient_username', g.recipient_username,
        'recipient_display_name', g.recipient_display_name,
        'gift_id', g.gift_id,
        'gift_name_tr', g.gift_name_tr,
        'gift_name_en', g.gift_name_en,
        'animation_asset_key', g.animation_asset_key,
        'quantity', g.quantity,
        'total_coins', g.total_coins,
        'created_at', g.created_at
      ) as item
    from public.gift_broadcasts g
    order by g.created_at desc
    limit greatest(least(coalesce(p_limit, 5), 20), 1)
  ) x;
$$;

revoke all on function public.get_recent_gift_broadcasts(integer) from public, anon;
grant execute on function public.get_recent_gift_broadcasts(integer)
  to authenticated, service_role;

create or replace function public.prune_gift_broadcasts()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_deleted integer;
begin
  delete from public.gift_broadcasts
  where created_at < now() - interval '7 days';
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.prune_gift_broadcasts() from public, anon, authenticated;
grant execute on function public.prune_gift_broadcasts() to service_role;

notify pgrst, 'reload schema';

commit;
