-- Push kuyruğuna etkileşimli bir bildirim girdiğinde Worker'ı cron'u beklemeden
-- uyandır. Worker /push/wake uç noktası yalnızca Vault'taki push_wake_token ile
-- doğrulanır; cron her dakika yedek olarak çalışmaya devam eder.

create schema if not exists extensions;
create extension if not exists pg_net with schema extensions;

create or replace function public.push_queue_wake_worker()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_token text;
begin
  -- Haftalık servet işi tek turda çok sayıda satır yazar; bunlar zaten 10
  -- dakikalık iş döngüsünde gönderilir ve her satır için ayrı uyandırma gerekmez.
  if new.kind = 'weekly_wealth' then
    return null;
  end if;

  -- Aynı transaction içinde toplu push yazılırsa tek uyandırma yeterli.
  if not pg_try_advisory_xact_lock(hashtext('push_queue_wake')::bigint) then
    return null;
  end if;

  select s.decrypted_secret
    into v_token
    from vault.decrypted_secrets s
   where s.name = 'push_wake_token'
   limit 1;

  if v_token is null or length(v_token) < 16 then
    return null;
  end if;

  perform net.http_post(
    url := 'https://tire.litxtech.com/push/wake',
    body := '{}'::jsonb,
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-push-token', v_token
    ),
    timeout_milliseconds := 5000
  );

  return null;
exception
  when others then
    -- Ağ/uyandırma hatası kullanıcı işlemini geri almamalı; cron yedeği var.
    raise warning 'push_queue_wake_worker: %', sqlerrm;
    return null;
end;
$$;

revoke all on function public.push_queue_wake_worker() from public, anon, authenticated;
grant execute on function public.push_queue_wake_worker() to service_role;

comment on function public.push_queue_wake_worker() is
  'push_queue INSERT sonrası Worker /push/wake uç noktasını Vault tokenı ile çağırır.';

drop trigger if exists push_queue_wake_worker on public.push_queue;

create trigger push_queue_wake_worker
after insert on public.push_queue
for each row
when (new.kind is distinct from 'weekly_wealth')
execute function public.push_queue_wake_worker();
