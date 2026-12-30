-- Hikâye rezervasyonu (seans ayır) için coin defteri hareket türleri.
--
--  * reservation_spend    : rezerve edenin kaporası düşer (escrow'a alınır).
--  * reservation_refund   : yazar gelmezse / iptal ederse kapora geri yatar.
--  * reservation_earning  : görüşme bağlanırsa kapora yazara coin olarak geçer.
--
-- Enum değeri aynı transaction içinde kullanılamadığı için ayrı göç
-- (avatar_bonus, call_voice_spend ... dosyalarındaki aynı desen).

begin;

alter type public.coin_entry_type add value if not exists 'reservation_spend';
alter type public.coin_entry_type add value if not exists 'reservation_refund';
alter type public.coin_entry_type add value if not exists 'reservation_earning';

commit;
