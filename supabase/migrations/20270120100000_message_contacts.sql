-- "Yeni mesaj" ekranı için kişi arama ve öneri kaynağı.
-- Kurallar keşfet ile aynıdır: 18+, aktif hesap, engel yok, tam konum yok.
-- Önerilerde yalnızca kadın profiller istenebilir; bu bir güzellik sıralaması
-- değildir, sunucudaki `profiles.gender` değerine göre filtrelenir.
-- Görünürlüğünü kapatan kullanıcılar yalnızca zaten sohbeti olan kişilerce
-- bulunabilir.

begin;

create index if not exists profiles_gender_idx
  on public.profiles (gender)
  where gender is not null;

create or replace function public.message_contacts(
  p_search text default null,
  p_female_only boolean default false,
  p_exclude_existing boolean default false,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id uuid,
  username text,
  first_name text,
  last_name text,
  avatar_url text,
  country_code text,
  gender text,
  identity_verified boolean,
  is_online boolean,
  last_seen_at timestamptz,
  has_conversation boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with me as (
    select (select auth.uid()) as uid
  ),
  term as (
    select nullif(lower(trim(both '@' from btrim(coalesce(p_search, '')))), '') as q
  ),
  candidates as (
    select
      p.id,
      p.username,
      p.first_name,
      p.last_name,
      p.avatar_url,
      p.country_code::text as country_code,
      p.gender,
      p.identity_verified,
      coalesce(up.last_seen_at > now() - interval '2 minutes', false) as is_online,
      case when pp.show_last_seen then up.last_seen_at else null end as last_seen_at,
      up.last_seen_at as raw_last_seen,
      exists (
        select 1
        from public.conversations c
        where c.pair_key =
          least(me.uid::text, p.id::text) || ':' || greatest(me.uid::text, p.id::text)
      ) as has_conversation
    from public.profiles p
    join public.profiles_private pp on pp.user_id = p.id
    left join public.age_verifications av on av.user_id = p.id
    left join public.user_presence up on up.user_id = p.id
    cross join me
    cross join term t
    where me.uid is not null
      and p.id <> me.uid
      and pp.status = 'active'
      and pp.birth_date <= (current_date - interval '18 years')::date
      and coalesce(av.status::text, 'declared') not in ('failed', 'restricted')
      and not exists (
        select 1
        from public.blocks b
        where (b.blocker_id = me.uid and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = me.uid)
      )
      and (
        p.discoverable
        or exists (
          select 1
          from public.conversations c2
          where c2.pair_key =
            least(me.uid::text, p.id::text) || ':' || greatest(me.uid::text, p.id::text)
        )
      )
      and (not coalesce(p_female_only, false) or p.gender = 'female')
      and (
        t.q is null
        or p.username_lower like '%' || t.q || '%'
        or lower(coalesce(p.first_name, '')) like '%' || t.q || '%'
        or lower(coalesce(p.last_name, '')) like '%' || t.q || '%'
      )
  )
  select
    c.id,
    c.username,
    c.first_name,
    c.last_name,
    c.avatar_url,
    c.country_code,
    c.gender,
    c.identity_verified,
    c.is_online,
    c.last_seen_at,
    c.has_conversation
  from candidates c
  cross join term t
  where not (coalesce(p_exclude_existing, false) and c.has_conversation)
  order by
    case
      when t.q is null then 0
      when c.username = t.q then 0
      when c.username like t.q || '%' then 1
      when lower(coalesce(c.first_name, '')) like t.q || '%' then 2
      else 3
    end,
    c.is_online desc,
    c.raw_last_seen desc nulls last,
    c.username
  limit least(greatest(coalesce(p_limit, 20), 1), 30)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.message_contacts(text, boolean, boolean, integer, integer)
  from public;
grant execute on function public.message_contacts(text, boolean, boolean, integer, integer)
  to authenticated;

commit;
