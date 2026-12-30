-- ---------------------------------------------------------------------------
-- SIGO Canlı Yayın — ortak yayın enum hazırlığı (1/3)
--
-- Yayıncı, izleyicisini yayına aldığında iki kişi ekranda olur. İzleyicinin
-- gönderdiği ödül artık iki cüzdana bölüşülür, yani ödül bir KAZANÇ üretir.
-- Kazancın kalemi `earnings_entry_type` enum'una yazılır.
--
-- Bu göç bilinçli olarak tek başına commit edilir: PostgreSQL bir enum
-- değerini eklediği transaction içinde KULLANMAYA izin vermez
-- (unsafe_use_of_new_enum_value). Değeri tüketen tablo ve fonksiyonlar
-- 20270230080100_live_cobroadcast_schema.sql içinde kalır.
-- ---------------------------------------------------------------------------

begin;

alter type public.earnings_entry_type add value if not exists 'gift_earning';

commit;
