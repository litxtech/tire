-- Destek kanalları: uygulamadaki (yardım merkezi ve ayarlar) harici destek
-- bağlantıları. Bağlantı veritabanında tutulur; yönetici panelinden
-- değiştirildiğinde uygulama realtime + önbellek ile yeni adresi alır.
--
-- Ayrıca WhatsApp destek hattı yayından kaldırılır; yönetici "Özellik
-- Kontrolü" ekranından (support.whatsapp) dilediği zaman yeniden açabilir.

create table if not exists public.support_channels (
  channel text primary key check (
    char_length(channel) between 3 and 32
    and channel ~ '^[a-z][a-z0-9_]+$'
  ),
  url text not null check (char_length(url) between 10 and 300),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.support_channels enable row level security;

drop policy if exists support_channels_read on public.support_channels;
create policy support_channels_read on public.support_channels
  for select to anon, authenticated using (true);

revoke all on table public.support_channels from public, anon, authenticated;
grant select on table public.support_channels to anon, authenticated;

-- Realtime: bağlantı değişikliği açık uygulamalara anında yansır.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'support_channels'
     ) then
    alter publication supabase_realtime add table public.support_channels;
  end if;
end $$;

insert into public.support_channels (channel, url)
values ('telegram', 'https://t.me/+xYwxJbFptYxkNzc0')
on conflict (channel) do nothing;

-- WhatsApp destek hattını gizle (kayıt yoksa özellik açık sayılır).
insert into public.feature_controls (feature_key, enabled)
values ('support.whatsapp', false)
on conflict (feature_key) do nothing;

create or replace function public.admin_get_support_channels()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_result jsonb;
begin
  perform public.admin_require('settings.view');

  select jsonb_build_object(
    'channels',
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'channel', sc.channel,
          'url', sc.url,
          'updated_at', sc.updated_at,
          'updated_by', sc.updated_by
        )
        order by sc.channel
      ),
      '[]'::jsonb
    )
  )
  into v_result
  from public.support_channels sc;

  return v_result;
end;
$$;

revoke all on function public.admin_get_support_channels() from public, anon;
grant execute on function public.admin_get_support_channels() to authenticated;

create or replace function public.admin_update_support_channel(
  p_channel text,
  p_url text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_channel text := lower(btrim(coalesce(p_channel, '')));
  v_url text := btrim(coalesce(p_url, ''));
  v_reason text := btrim(coalesce(p_reason, ''));
  v_before public.support_channels;
  v_after public.support_channels;
begin
  perform public.admin_require('settings.manage');

  if v_channel = '' or char_length(v_channel) > 32 or v_channel !~ '^[a-z][a-z0-9_]+$' then
    raise exception 'invalid_support_channel' using errcode = '22023';
  end if;

  if char_length(v_reason) < 3 then
    raise exception 'reason_required' using errcode = '22023';
  end if;

  if v_channel = 'telegram' then
    if char_length(v_url) > 200
       or v_url !~ '^https://(t\.me|telegram\.me)/(\+[A-Za-z0-9_-]{5,}|[A-Za-z0-9_]{3,})/?$' then
      raise exception 'invalid_telegram_url' using errcode = '22023';
    end if;
  else
    if char_length(v_url) > 300 or v_url !~ '^https://[^\s]{5,}$' then
      raise exception 'invalid_support_url' using errcode = '22023';
    end if;
  end if;

  select * into v_before
  from public.support_channels
  where channel = v_channel
  for update;

  insert into public.support_channels (channel, url, updated_by, updated_at)
  values (v_channel, v_url, (select auth.uid()), now())
  on conflict (channel) do update
    set url = excluded.url,
        updated_by = excluded.updated_by,
        updated_at = now()
  returning * into v_after;

  perform public.admin_log(
    'support_channel.updated',
    'support_channel',
    v_channel,
    case when v_before.channel is null then null
         else jsonb_build_object('url', v_before.url) end,
    jsonb_build_object('url', v_after.url),
    v_reason
  );

  return jsonb_build_object(
    'channel', v_after.channel,
    'url', v_after.url,
    'updated_at', v_after.updated_at,
    'updated_by', v_after.updated_by
  );
end;
$$;

revoke all on function public.admin_update_support_channel(text, text, text) from public, anon;
grant execute on function public.admin_update_support_channel(text, text, text) to authenticated;
