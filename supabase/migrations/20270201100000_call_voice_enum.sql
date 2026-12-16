-- SIGO Görüşme İçi Sesle Yazma: mikrofon açma defter türü.
--
-- PostgreSQL yeni enum değerini aynı transaction içinde güvenli biçimde
-- kullandırmadığı için değer bu göçte commit edilir; tablo ve fonksiyonlar
-- sonraki göçte bu değeri kullanır.

begin;

alter type public.coin_entry_type add value if not exists 'call_voice_spend';

commit;
