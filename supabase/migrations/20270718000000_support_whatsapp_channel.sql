-- WhatsApp destek hattı numarası: `support_channels` tablosuna `whatsapp`
-- kanalı eklenir ve `admin_update_support_channel` bu kanalı wa.me numarası
-- biçiminde doğrular. Böylece yönetici panelinden (Ayarlar > Destek
-- kanalları) numara dilediği zaman değiştirilebilir; uygulama yeni numarayı
-- realtime + önbellek ile anında alır.
--
-- Kanal değeri `https://wa.me/<ülke kodu><numara>` biçiminde saklanır.
-- `support.whatsapp` özellik anahtarı (görünürlük) değiştirilmez.

begin;

insert into public.support_channels (channel, url)
values ('whatsapp', 'https://wa.me/905324494374')
on conflict (channel) do nothing;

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
  elsif v_channel = 'whatsapp' then
    if char_length(v_url) > 80
       or v_url !~ '^https://wa\.me/[1-9][0-9]{7,14}/?$' then
      raise exception 'invalid_whatsapp_url' using errcode = '22023';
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

insert into supabase_migrations.schema_migrations (version, name)
values ('20270718000000', 'support_whatsapp_channel')
on conflict (version) do update set name = excluded.name;

commit;
