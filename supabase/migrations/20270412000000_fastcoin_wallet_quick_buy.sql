-- 20270412000000_fastcoin_wallet_quick_buy.sql
-- Cüzdan > Coin sekmesindeki "Fastcoin" hızlı satın alma kartı.
--
-- Alıcı, sohbete girmeden cüzdan ekranında paketi ve ödeme yöntemini seçip
-- ödemeye geçebilir. Bunun için alıcıya açık iki okuma RPC'si eklenir:
--
--   1) seller_public_offer(p_seller_id) : yetkili satıcının teklif belgesi
--      (paketler + ödeme yöntemleri). Satıcı tablolarının RLS'i alıcıya kapalı
--      olduğundan mevcut seller_custom_offer_json belgesi buradan, satıcının
--      aktif ve profili etkin olduğunda döner.
--
--   2) seller_my_open_order(p_seller_id) : çağıran kullanıcının bu satıcıda
--      ödeme bekleyen (awaiting_payment) ya da dekont gönderilmiş
--      (receipt_sent) en güncel siparişi; sipariş belgesine konuşma ve satıcı
--      kimlikleri eklenir. Böylece "sipariş oluştu, ödeme bekliyor" durumu
--      uygulama yeniden açıldığında da korunur. Ödeme onaylanmadan sipariş
--      burada completed'a dönmez; coin yalnız merkezî apply_payment_capture
--      akışıyla yüklenir.
--
-- Sipariş oluşturma (seller_start_order) ve ödeme başlatma
-- (startSellerOrderPayment -> /payments/seller-order) mevcut yoldan
-- değişmeden kullanılmaya devam eder.

begin;

-- -----------------------------------------------------------------------------
-- 1) Alıcıya açık satıcı teklifi
-- -----------------------------------------------------------------------------
create or replace function public.seller_public_offer(p_seller_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.seller_custom_offer_json(s.id, null)
  from public.sellers s
  join public.profiles_private pp on pp.user_id = s.user_id and pp.status = 'active'
  where s.id = p_seller_id
    and s.active;
$$;

revoke all on function public.seller_public_offer(uuid) from public, anon;
grant execute on function public.seller_public_offer(uuid) to authenticated;

comment on function public.seller_public_offer(uuid) is
  'Cüzdan hızlı satın alma: yetkili satıcının paket ve ödeme yöntemi teklif belgesi (alıcıya açık).';

-- -----------------------------------------------------------------------------
-- 2) Çağıranın bekleyen siparişi
-- -----------------------------------------------------------------------------
create or replace function public.seller_my_open_order(p_seller_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.seller_order_payload(o.id) || jsonb_build_object(
    'conversation_id', o.conversation_id,
    'seller_id', o.seller_id
  )
  from public.seller_orders o
  where o.seller_id = p_seller_id
    and o.buyer_id = (select auth.uid())
    and o.status in ('awaiting_payment', 'receipt_sent')
  order by o.created_at desc
  limit 1;
$$;

revoke all on function public.seller_my_open_order(uuid) from public, anon;
grant execute on function public.seller_my_open_order(uuid) to authenticated;

comment on function public.seller_my_open_order(uuid) is
  'Cüzdan hızlı satın alma: çağıran kullanıcının bu satıcıda ödeme bekleyen en güncel siparişi (konuşma kimliğiyle).';

-- -----------------------------------------------------------------------------
-- 3) Migration kaydı ve şema tazeleme
-- -----------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270412000000', 'fastcoin_wallet_quick_buy')
on conflict (version) do nothing;

notify pgrst, 'reload schema';

commit;
