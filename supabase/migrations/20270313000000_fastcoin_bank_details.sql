-- Fastcoin banka havalesi bilgileri (USD / LitxTech Ltd hesabı) ve sipariş
-- mesajındaki bilgi satırlarının insan okur etiketlerle yazılması.
-- Sipariş kartındaki yapılandırılmış bilgiler bu ayrı alanlardan okunur;
-- metin gövdesi eski istemcilerin (kart desteklemeyen sürümler) okuması içindir.
begin;

update public.seller_payment_methods m
set
  details = jsonb_build_object(
    'account_holder_name', 'LITXTECH LTD',
    'account_number', '20000043527443',
    'ach_routing_number', '028000024',
    'wire_route_number', '02100021',
    'swift_bic', 'CHASUS33',
    'currency', 'USD',
    'bank_name', 'JP MORGAN CHASE BANK, N.A.',
    'bank_address', '383 MADISON AVENUE, NEW YORK, NY10179',
    'bank_region', 'US',
    'account_nickname', 'USD receive account'
  ),
  instructions = 'Pay by bank transfer using the account details on this card. After the transfer, send a photo or PDF of your receipt in this chat. Your coins are loaded once the receipt is verified.',
  updated_at = now()
from public.sellers s
where s.id = m.seller_id
  and s.slug = 'fastcoin'
  and m.method = 'bank_transfer';

create or replace function public.seller_format_details(p_details jsonb)
returns text
language sql
immutable
security definer
set search_path = public, pg_temp
as $$
  with rows as (
    select
      kv.key,
      btrim(kv.value) as value,
      array_position(
        array[
          'account_holder_name', 'iban', 'account_number', 'ach_routing_number',
          'wire_route_number', 'swift_bic', 'sort_code', 'currency',
          'bank_name', 'bank_address', 'bank_region', 'account_nickname'
        ],
        kv.key
      ) as pos
    from jsonb_each_text(
      case when jsonb_typeof(p_details) = 'object' then p_details else '{}'::jsonb end
    ) as kv
    where nullif(btrim(kv.value), '') is not null
  )
  select nullif(
    string_agg(
      case key
        when 'account_holder_name' then 'Account holder name'
        when 'iban' then 'IBAN'
        when 'account_number' then 'Account number'
        when 'ach_routing_number' then 'ACH routing number'
        when 'wire_route_number' then 'Wire remittance route number'
        when 'swift_bic' then 'SWIFT/BIC'
        when 'sort_code' then 'Sort code'
        when 'currency' then 'Currency'
        when 'bank_name' then 'Bank name'
        when 'bank_address' then 'Bank address'
        when 'bank_region' then 'Bank region'
        when 'account_nickname' then 'Account nickname'
        else key
      end || ': ' || value,
      E'\n'
      order by pos nulls last, key
    ),
    ''
  )
  from rows;
$$;

revoke all on function public.seller_format_details(jsonb) from public, anon, authenticated;

insert into supabase_migrations.schema_migrations (version, name, statements)
values ('20270313000000', 'fastcoin_bank_details', array['select 1'])
on conflict (version) do nothing;

commit;

notify pgrst, 'reload schema';
