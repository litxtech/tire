-- Özel fotoğrafların R2 arşiv kovasındaki `private/<uid>/` öneki hesap
-- silmede media_purge_queue'ya yazılır; kapsam kısıtına `r2-private` eklenir.

begin;

alter table public.media_purge_queue
  drop constraint if exists media_purge_queue_scope_check;

alter table public.media_purge_queue
  add constraint media_purge_queue_scope_check
  check (scope in ('r2-avatars', 'r2-chat', 'r2-private', 'storage-kyc'));

notify pgrst, 'reload schema';

commit;
