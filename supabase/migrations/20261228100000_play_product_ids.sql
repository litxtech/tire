-- Google Play tek seferlik ürün kimlikleri.
-- Play Console'da ürünler bu kimliklerle oluşturulur; istemci ve Worker eşlemeyi
-- yalnızca bu değerler üzerinden yapar (bkz. app/src/features/payments/playProducts.ts).
update public.coin_packages set store_product_id = 'coins_mini' where code = 'mini';
update public.coin_packages set store_product_id = 'coins_starter' where code = 'starter';
update public.coin_packages set store_product_id = 'coins_standard' where code = 'standard';
update public.coin_packages set store_product_id = 'coins_popular' where code = 'popular';
update public.coin_packages set store_product_id = 'coins_premium' where code = 'premium';
update public.coin_packages set store_product_id = 'coins_vip' where code = 'vip';

create unique index if not exists coin_packages_store_product_uidx
  on public.coin_packages (store_product_id)
  where store_product_id is not null;
