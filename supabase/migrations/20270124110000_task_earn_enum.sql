-- Task & Earn: yeni koşul türleri.
--
-- PostgreSQL yeni enum değerini aynı transaction içinde güvenli biçimde
-- kullandırmadığı için değerler bu göçte commit edilir; tablo ve fonksiyonlar
-- sonraki göçlerde bu değerleri kullanır.

begin;

alter type public.task_condition add value if not exists 'first_post';
alter type public.task_condition add value if not exists 'manual_review';

commit;
