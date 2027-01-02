-- Kadınlara ilk mesaj açılışı için yeni coin defteri türü.
-- PostgreSQL yeni enum değerini aynı transaction içinde kullanamadığından bu
-- değer, tüketen şema/RPC migration'ından önce ayrı dosyada eklenir.

begin;

alter type public.coin_entry_type add value if not exists 'message_unlock_spend';

commit;
