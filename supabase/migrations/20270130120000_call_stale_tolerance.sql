-- ---------------------------------------------------------------------------
-- Kabul edilmiş çağrılarda bayat kayıt toleransı:
--   Bağlantı kurulmuş (faturalama doğrulaması başlamış) bir çağrı, iki taraf da
--   kısa süre arka planda kalıp kalp atışı gönderemezse 2 dakikada kapatılıyordu.
--   Bu süre 10 dakikaya çıkarılır; böylece uygulamaya dönüşte aktif görüşme
--   yanlışlıkla connection_lost olarak sonlandırılmaz.
--   Faturalama güvenliği değişmez: finalize_accepted_call ücreti son doğrulanan
--   andan itibaren en fazla 2 dakika uzatır. Hiç doğrulanmamış (billing_started_at
--   null) kabul edilmiş çağrılar yine 2 dakikada temizlenir.
-- ---------------------------------------------------------------------------

begin;

create or replace function public.close_stale_calls()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  for v_id in
    select id
    from public.calls
    where status = 'ringing'
      and created_at < now() - interval '45 seconds'
      and (caller_id = v_uid or callee_id = v_uid)
    for update
  loop
    update public.calls
    set status = 'timeout', ended_at = now(), end_reason = 'timeout'
    where id = v_id;
  end loop;

  for v_id in
    select id
    from public.calls
    where status = 'accepted'
      and (caller_id = v_uid or callee_id = v_uid)
      and (
        (billing_started_at is null and answered_at < now() - interval '2 minutes')
        or (
          billing_started_at is not null
          and coalesce(billing_last_verified_at, billing_started_at) < now() - interval '10 minutes'
        )
        or answered_at < now() - interval '6 hours'
      )
    for update
  loop
    perform public.finalize_accepted_call(v_id, 'connection_lost');
  end loop;
end;
$$;

commit;
