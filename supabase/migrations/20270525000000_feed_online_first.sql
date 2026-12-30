begin;

-- 20270525000000_feed_online_first.sql
-- Ürün sahibi isteği (2026-12-29): "kadınlar erkek pencerelerinde resimli
-- resimsiz farketmez çevrimiçileri en üste görecekler" — Keşfet akışındaki
-- pencerelerin istemci sıralaması (feed/ranking.ts) yazarın çevrimiçi olmasını
-- artık en üst anahtar yapar. Akış ikili cinsiyet seçen izleyiciye karşı
-- cinsiyetin pencerelerini gösterdiği için kadın izleyici erkek pencerelerinde
-- çevrimiçi olanları resimli/resimsiz ayrımı yapmadan en üstte görür.
-- (Keşfet kişi listesinde bu kural 20270514000000 ile zaten yürürlükte.)
--
-- Çevrimiçi bilgisi için EK İSTEK YOKTUR: istemci zaten 30 saniyede bir
-- get_users_presence çağırıyor (canlı görüşme rozeti); yanıta tek kolon eklenir.
--
-- get_users_presence(): dönüş kolonu ekleniyor (is_online boolean). PostgreSQL
-- dönüş tipi değişimine izin vermediği için drop + create; 20270424000000'deki
-- yöntemin aynısı. Çevrimiçilik kuralı Keşfet listesiyle aynıdır: son 2 dakika
-- içinde kalp atışı yapan kullanıcı çevrimiçidir. Gizli hesaplar ve karşılıklı
-- bloklar burada da elenir. Kolon eklemek mevcut istemciler için geriye dönük
-- uyumludur (alan adıyla okurlar; bilinmeyen alan yok sayılır).

drop function if exists public.get_users_presence(uuid[]);

create or replace function public.get_users_presence(p_user_ids uuid[])
returns table (user_id uuid, in_call boolean, latency_ms integer, is_online boolean)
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
  )
  select
    i.user_id,
    exists (
      select 1
      from public.calls c
      where c.status = 'accepted'
        and (c.caller_id = i.user_id or c.callee_id = i.user_id)
        and (case when c.caller_id = i.user_id then c.callee_id else c.caller_id end)
            <> (select uid from viewer)
    ) as in_call,
    -- Yalnızca çevrimiçi kullanıcının "o anki" ms'inden söz edilebilir;
    -- aksi halde NULL döner ve kartta rozet çizilmez.
    case
      when up.latency_ms is not null
       and up.last_seen_at > now() - interval '2 minutes'
       and up.latency_at > now() - interval '3 minutes'
      then up.latency_ms
    end as latency_ms,
    -- Son 2 dakika içinde kalp atışı yapan kullanıcı çevrimiçi sayılır
    -- (discover_users_page / get_profile_presence ile aynı kural).
    coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online
  from ids i
  left join public.user_presence up on up.user_id = i.user_id
  where (select uid from viewer) is not null
    and not public.account_is_hidden(i.user_id)
    and not exists (
      select 1
      from public.blocks b
      where (b.blocker_id = (select uid from viewer) and b.blocked_id = i.user_id)
         or (b.blocker_id = i.user_id and b.blocked_id = (select uid from viewer))
    );
$$;

revoke all on function public.get_users_presence(uuid[]) from public;
grant execute on function public.get_users_presence(uuid[]) to anon, authenticated, service_role;

commit;
