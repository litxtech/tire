-- İlk profil fotoğrafı ödülü için coin defteri hareket türü.
-- Enum değeri aynı transaction içinde kullanılamadığı için ayrı göç.

begin;

alter type public.coin_entry_type add value if not exists 'avatar_bonus';

commit;
