-- Keşfet pencerelerinin otomatik sırası: yazarın son 7 gündeki profil ziyaret
-- sayısı istemciye tek istekte açılsın.
--
-- feed_author_popularity: Keşfet ızgarasındaki en fazla 100 yazar için son
-- N günde "profilini ziyaret eden tekil kişi" sayısını döndürür. Ziyaret
-- sayıları yalnızca sayı olarak verilir; kimin ziyaret ettiği verilmez.
-- Gizli hesaplar ve karşılıklı blokajlar feed_list ile aynı şekilde elenir.
--
-- Bu dosya 2026-12-24 tarihinde canlıya alındı. Aynı dosyada planlanan
-- "feed_posts tablosunu realtime yayınına ekle" adımı bilinçli olarak
-- çıkarıldı: feed_posts tablosunda RLS açık ve hiç policy yok, bu yüzden
-- Supabase Realtime satır değişikliklerini aboneyle paylaşmıyor (önce RLS
-- seçimi gelir). Yayın değişikliği tek başına hiçbir şey kazandırmıyor; anlık
-- "yeni paylaşım" için RLS'i atlatmayan ayrı bir yayın kanalı gerekiyor.

begin;

create or replace function public.feed_author_popularity(
  p_user_ids uuid[],
  p_days integer default 7
)
returns table (user_id uuid, view_count integer)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with viewer as (
    select (select auth.uid()) as uid
  ),
  ids as (
    select distinct t.user_id
    from unnest((coalesce(p_user_ids, '{}'::uuid[]))[1:100]) as t(user_id)
  ),
  window_days as (
    select greatest(1, least(coalesce(p_days, 7), 30)) as days
  )
  select
    i.user_id,
    (
      select count(distinct pv.viewer_id)::integer
      from public.profile_views pv
      where pv.viewed_id = i.user_id
        and pv.viewer_id <> i.user_id
        and pv.day >= current_date - (w.days - 1)
    ) as view_count
  from ids i
  cross join viewer vw
  cross join window_days w
  where vw.uid is not null
    and not public.account_is_hidden(i.user_id)
    and not public.feed_blocked(vw.uid, i.user_id)
$$;

revoke all on function public.feed_author_popularity(uuid[], integer) from public;
revoke all on function public.feed_author_popularity(uuid[], integer) from anon;
grant execute on function public.feed_author_popularity(uuid[], integer) to authenticated;

commit;
