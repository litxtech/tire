-- refund_payment sarmalayıcısı bileşik satır döndürürken `return (select * from ...)`
-- kullanıyordu; PostgreSQL bunu "subquery must return only one column" hatasıyla
-- reddediyor ve yönetici iadesi geri alınıyordu. Satırı değişkene alıp döndür.
create or replace function public.refund_payment(
  p_payment_id uuid,
  p_provider_refund_id text
)
returns public.payments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_payment public.payments;
begin
  if current_user not in ('postgres', 'service_role') and not public.is_admin() then
    raise exception 'not_admin';
  end if;
  perform public.admin_refund_coin_payment(
    p_payment_id, p_provider_refund_id, 'refund_payment'
  );
  select * into v_payment from public.payments where id = p_payment_id;
  return v_payment;
end;
$$;

revoke all on function public.refund_payment(uuid, text) from public, anon, authenticated;
grant execute on function public.refund_payment(uuid, text) to service_role;
