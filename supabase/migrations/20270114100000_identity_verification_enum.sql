-- Kimlik doğrulama ödülü için yeni coin defteri türü.
-- Enum değeri eklendiği transaction içinde kullanılamaz; kısıt ve
-- fonksiyonlar bir sonraki migration'da güncellenir.

begin;

alter type public.coin_entry_type add value if not exists 'identity_reward';

commit;
