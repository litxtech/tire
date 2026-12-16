-- SIGO Özel Koleksiyon: özel fotoğraf satışı defter türleri.
--
-- PostgreSQL yeni enum değerini aynı transaction içinde güvenli biçimde
-- kullandırmadığı için değerler bu göçte commit edilir; tablo ve fonksiyonlar
-- sonraki göçte bu değerleri kullanır.

begin;

alter type public.coin_entry_type add value if not exists 'private_photo_purchase';
alter type public.coin_entry_type add value if not exists 'private_photo_sale';

commit;
