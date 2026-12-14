-- Mini coin paketi 2,00 USD -> 1,99 USD.
-- Diğer tüm paketler zaten .99 bittiği için fiyat basamağı tutarlı hale geliyor.
-- Yalnız fiyat değişir; coin miktarları (base_coins/bonus_coins) korunur.
--
-- ÖNEMLİ: Android'de mağaza fiyatı Google Play ürününden (coins_mini) okunur;
-- istemci playPrice.displayPrice öncelikli gösterdiği için Play Console tarafında
-- da 1,99 USD tanımlı olmalıdır. Veritabanı tek başına Play üzerinden ödenen
-- tutarı değiştirmez.
update public.coin_packages
set price_minor = 199,
    currency = 'USD'
where code = 'mini';
