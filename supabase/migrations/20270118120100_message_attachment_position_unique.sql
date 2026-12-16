-- Medya grubu gönderimi yeniden denendiğinde eklerin ikinci kez yazılmasını
-- engeller. `send_message` ve `send_media_message` zaten `on conflict do
-- nothing` kullanıyor; bu tekil indeks o ifadeyi gerçekten etkin kılar.
-- (mevcut mesajlarda tek ek ve position 0 olduğundan çakışma yoktur.)

begin;

create unique index if not exists message_attachments_message_position_unique
  on public.message_attachments (message_id, position);

commit;
