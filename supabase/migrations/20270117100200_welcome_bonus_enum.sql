-- Hoş geldin hediyesi: yeni kayıt olan kullanıcıya 60 bonus coin.
--
-- Enum değeri aynı transaction içinde kullanılamadığı için bu göç yalnızca
-- yeni değeri ekler. Kredi fonksiyonu ve kısıt güncellemesi bir sonraki
-- göçte (20270117100300_welcome_bonus_credit.sql) gelir.

begin;

alter type public.coin_entry_type add value if not exists 'welcome_bonus';

commit;
