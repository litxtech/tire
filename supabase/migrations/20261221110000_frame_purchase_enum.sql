-- frame_purchase enum değeri ayrı işlemde eklenir; aynı transaction içinde
-- yeni enum değeri kullanılamadığı için bu dosya ana migration'dan önce çalışır.
alter type public.coin_entry_type add value if not exists 'frame_purchase';
