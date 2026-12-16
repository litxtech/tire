-- finance_events_on_call içinde call_end_reason enum değeri status text ile
-- COALESCE edilirken tür uyuşmazlığı oluşuyordu; bu hata çağrı sonlanınca
-- (end_call, cancel_call, timeout, close_stale_calls) tüm UPDATE işlemini
-- geri alıyor ve çağrılar sunucuda 'accepted' olarak takılı kalıyordu.
begin;

create or replace function public.finance_events_on_call()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_payload jsonb;
begin
  v_payload := jsonb_build_object(
    'call_id', new.id, 'room_name', new.room_name, 'caller_id', new.caller_id, 'callee_id', new.callee_id,
    'price_per_minute', new.price_per_minute, 'duration_seconds', new.duration_seconds,
    'billed_seconds', new.billed_seconds, 'charged_coins', new.charged_coins,
    'end_reason', new.end_reason, 'billing_status', new.billing_status
  );
  if tg_op = 'INSERT' then
    perform public.finance_emit_event(
      'call_started', 'info', new.caller_id, new.callee_id, 'calls', new.id::text,
      null, null, null, null, null, new.status::text, 'Görüşme başlatıldı', v_payload
    );
  else
    if new.answered_at is not null and old.answered_at is null then
      perform public.finance_emit_event(
        'call_answered', 'info', new.caller_id, new.callee_id, 'calls', new.id::text,
        null, null, null, null, null, new.status::text, 'Görüşme yanıtlandı', v_payload
      );
    end if;
    if new.ended_at is not null and old.ended_at is null then
      perform public.finance_emit_event(
        'call_ended', 'info', new.caller_id, new.callee_id, 'calls', new.id::text,
        null, null, null, null, null, new.status::text,
        'Görüşme sonlandı (' || coalesce(new.end_reason::text, new.status::text, '-') || ')', v_payload
      );
    end if;
  end if;
  return new;
end;
$$;

commit;
