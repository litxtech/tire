-- =============================================================================
-- 20270230960000_agency_owner_profile_tag.sql
--
-- Talep: profil sayfasında ajans sahibinin ajans adı modern bir etiket olarak
-- görünsün ve etikete dokununca ajans profili açılsın.
--
-- NE EKSİKTİ
--   * agency_public_profile(p_user_id) yalnızca ajansın kimlik hesabını
--     (agencies.agency_user_id) çözebiliyordu. İnsan ajans sahipleri ise
--     agency_members tablosunda owner rolüyle durur; onların kişisel
--     profilleri için RPC null dönüyordu.
--   * Bu yüzden ajans sahibinin profilinde ajans verisi yüklenemiyor,
--     dolayısıyla ajans etiketi çizilemiyor ve ajans profili açılamıyordu.
--   * agency_user_id alanı boş olan (kimlik hesabı henüz bağlanmamış) eski
--     ajanslar da hiçbir profilden açılamıyordu.
--
-- ÇÖZÜM
--   * RPC artık p_user_id'yi iki yoldan çözer:
--       1) ajansın kimlik hesabı (mevcut davranış, aynen korunur),
--       2) aktif ajans sahibi (agency_members: role=owner, status=active).
--     İkisi de eşleşirse kimlik hesabı önceliklidir.
--   * Ajansın kimlik hesabı varsa eski görünürlük kapıları (aktif ajans,
--     keşfedilebilir/aktif kimlik profili, engel yok) aynen uygulanır. Kimlik
--     hesabı olmayan ajanslarda yalnızca aktif ajans + engel kapısı işler.
--   * Payload'a iki alan eklenir:
--       owner_user_id     : ajansın birincil aktif sahibi (kimlik yoksa da
--                           ajans sayfasına giden profil kimliği),
--       is_owner_profile  : istenen profil aktif bir ajans sahibi mi? (istemci
--                           ajans adı etiketini yalnız sahip profillerinde çizer)
--   * viewer.is_self ajansın kimlik hesabı tanımı olarak kalır; insan sahibi
--     owner olarak zaten is_member=true ve can_manage=true görür.
--
-- Yetki imzası ve mevcut tüm alanlar/görünürlük kapıları korunur. Tanım
-- canlıdaki güncel sürümden türetilmiştir (pg_get_functiondef).
-- =============================================================================

begin;

create or replace function public.agency_public_profile(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_as_of timestamptz := now();
  v_agency public.agencies;
  v_owner_id uuid;
  v_is_owner_profile boolean := false;
  v_is_member boolean := false;
  v_can_manage boolean := false;
  v_pending boolean := false;
  v_pending_id uuid;
  v_self boolean := false;
  v_show_team boolean;
  v_show_rates boolean;
  v_show_volume boolean;
  v_roster jsonb;
  v_volume jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_user_id is null then
    return null;
  end if;

  -- Ajansı hem kimlik hesabından hem de aktif sahip profilinden çöz.
  -- Kimlik eşleşmesi varsa önceliklidir (aynı kişi iki rolü taşıyabilir).
  select a.* into v_agency
    from public.agencies a
   where a.status = 'active'
     and (
       a.agency_user_id = p_user_id
       or exists (
         select 1
           from public.agency_members m
          where m.agency_id = a.id
            and m.user_id = p_user_id
            and m.status = 'active'
            and m.agency_role::text = 'owner'
       )
     )
     and (
       a.agency_user_id is null
       or exists (
         select 1
           from public.profiles pr
           join public.profiles_private pp on pp.user_id = pr.id
          where pr.id = a.agency_user_id
            and pr.discoverable
            and pp.status = 'active'
       )
     )
     and not exists (
       select 1 from public.blocks b
        where (b.blocker_id = v_uid and b.blocked_id = p_user_id)
           or (b.blocker_id = p_user_id and b.blocked_id = v_uid)
           or (
             a.agency_user_id is not null
             and (
               (b.blocker_id = v_uid and b.blocked_id = a.agency_user_id)
               or (b.blocker_id = a.agency_user_id and b.blocked_id = v_uid)
             )
           )
     )
   order by (a.agency_user_id = p_user_id) desc, a.id
   limit 1;

  if v_agency.id is null then
    return null;
  end if;

  v_show_team := coalesce(v_agency.show_team, true);
  v_show_rates := coalesce(v_agency.show_rates, true);
  v_show_volume := coalesce(v_agency.show_volume, true);
  v_self := coalesce(v_agency.agency_user_id = v_uid, false);

  select count(*) > 0 into v_is_owner_profile
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.user_id = p_user_id
     and m.status = 'active'
     and m.agency_role::text = 'owner';

  select m.user_id into v_owner_id
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.status = 'active'
     and m.agency_role::text = 'owner'
   order by m.joined_at nulls last, m.created_at nulls last, m.id
   limit 1;

  select count(*) > 0 into v_is_member
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.user_id = v_uid
     and m.status = 'active';

  -- Vitrindeki "ismi düzenle" girişi yalnızca ajans sahibi/yöneticisi için çizilir.
  -- Kapı agency_update_settings'tekiyle birebir aynı (owner + admin): düğme
  -- göründüğü her durumda kayıt da tutar, tersi durumda düğme hiç yok.
  select count(*) > 0 into v_can_manage
    from public.agency_members m
   where m.agency_id = v_agency.id
     and m.user_id = v_uid
     and m.status = 'active'
     and m.agency_role::text in ('owner', 'admin');

  -- Bekleyen başvurunun kimliği de taşınır: profil panelindeki "Başvuruyu geri
  -- çek" düğmesi iptal RPC'sine bu id'yi verir. İkinci bir istek açtırmamak
  -- için burada birlikte okunur.
  select jr.id into v_pending_id
    from public.agency_join_requests jr
   where jr.agency_id = v_agency.id
     and jr.user_id = v_uid
     and jr.status = 'pending'
   order by jr.created_at desc
   limit 1;
  v_pending := v_pending_id is not null;

  -- Hacim: ajansın aktif üreticilerinin son 30 günü. Yalnızca dakika, çağrı
  -- sayısı ve coin cirosu; net kazanç/komisyon/bakiye hiç okunmaz.
  if v_show_volume then
    select jsonb_build_object(
      'minutes_30d', coalesce((
        select (sum(c.billed_seconds) / 60)::bigint
          from public.calls c
         where c.callee_id in (
                 select cm.creator_user_id from public.agency_creator_memberships cm
                  where cm.agency_id = v_agency.id and cm.creator_status = 'active'
               )
           and c.ended_at >= v_as_of - interval '30 days'
           and coalesce(c.billed_seconds, 0) > 0
      ), 0),
      'calls_30d', coalesce((
        select count(*)::int
          from public.calls c
         where c.callee_id in (
                 select cm.creator_user_id from public.agency_creator_memberships cm
                  where cm.agency_id = v_agency.id and cm.creator_status = 'active'
               )
           and c.ended_at >= v_as_of - interval '30 days'
      ), 0),
      'coins_30d', coalesce((
        select sum(el.gross_coins)::bigint
          from public.earnings_ledger el
         where el.user_id in (
                 select cm.creator_user_id from public.agency_creator_memberships cm
                  where cm.agency_id = v_agency.id and cm.creator_status = 'active'
               )
           and el.created_at >= v_as_of - interval '30 days'
           and el.status in ('pending', 'available', 'paid')
      ), 0)
    ) into v_volume;
  else
    v_volume := null;
  end if;

  if v_show_team then
    select coalesce(jsonb_agg(jsonb_build_object(
             'user_id', c.id,
             'username', c.username,
             'display_name', c.first_name,
             'avatar_url', c.avatar_url,
             'is_online', c.is_online,
             'price_per_minute', c.price_per_minute,
             'minutes_30d', c.minutes_30d,
             'calls_30d', c.calls_30d,
             'coins_30d', c.coins_30d
           ) order by c.is_online desc, c.seen_at desc nulls last), '[]'::jsonb)
      into v_roster
      from (
        select p.id, p.username, p.first_name, p.avatar_url,
               coalesce(up.last_seen_at > v_as_of - interval '2 minutes', false) as is_online,
               up.last_seen_at as seen_at,
               case when v_show_rates then p.price_per_minute else null::smallint end as price_per_minute,
               case when v_show_volume then coalesce((
                      select (sum(cc.billed_seconds) / 60)::bigint
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.ended_at >= v_as_of - interval '30 days'
                         and coalesce(cc.billed_seconds, 0) > 0
                    ), 0) else null end as minutes_30d,
               case when v_show_volume then coalesce((
                      select count(*)::int
                        from public.calls cc
                       where cc.callee_id = p.id
                         and cc.ended_at >= v_as_of - interval '30 days'
                    ), 0) else null end as calls_30d,
               case when v_show_volume then coalesce((
                      select sum(el.gross_coins)::bigint
                        from public.earnings_ledger el
                       where el.user_id = p.id
                         and el.created_at >= v_as_of - interval '30 days'
                         and el.status in ('pending', 'available', 'paid')
                    ), 0) else null end as coins_30d
          from public.agency_creator_memberships cm
          join public.profiles p on p.id = cm.creator_user_id
          join public.profiles_private pp on pp.user_id = p.id
          left join public.user_presence up on up.user_id = p.id
         where cm.agency_id = v_agency.id
           and cm.creator_status = 'active'
           and p.discoverable
           and pp.status = 'active'
           and not exists (
             select 1 from public.blocks b
              where (b.blocker_id = v_uid and b.blocked_id = p.id)
                 or (b.blocker_id = p.id and b.blocked_id = v_uid)
           )
         order by up.last_seen_at desc nulls last
         limit 24
      ) c;
  else
    v_roster := null;
  end if;

  return jsonb_build_object(
    'agency_id', v_agency.id,
    'agency_user_id', v_agency.agency_user_id,
    'owner_user_id', v_owner_id,
    'is_owner_profile', v_is_owner_profile,
    'name', v_agency.name,
    'slug', v_agency.slug,
    'username', (select pr.username from public.profiles pr where pr.id = v_agency.agency_user_id),
    'logo_url', v_agency.logo_url,
    'cover_url', v_agency.cover_url,
    'public_bio', nullif(btrim(coalesce(nullif(btrim(coalesce(v_agency.public_bio, '')), ''),
                                        coalesce(v_agency.description, ''), '')), ''),
    'website_url', v_agency.website_url,
    'country_code', v_agency.country_code,
    'agency_level', v_agency.agency_level,
    'verification_status', v_agency.verification_status::text,
    'listing_enabled', coalesce(v_agency.listing_enabled, true),
    'applications_open', coalesce(v_agency.applications_open, true),
    'visibility', jsonb_build_object(
      'show_team', v_show_team,
      'show_rates', v_show_rates,
      'show_volume', v_show_volume
    ),
    'highlights', coalesce(v_agency.highlights, '[]'::jsonb),
    'metrics', jsonb_build_object(
      'active_creators', (
        select count(*)::int from public.agency_creator_memberships cm
         where cm.agency_id = v_agency.id and cm.creator_status = 'active'
      ),
      'recent_creators', (
        select count(*)::int from public.agency_creator_memberships cm
          join public.user_presence up on up.user_id = cm.creator_user_id
         where cm.agency_id = v_agency.id
           and cm.creator_status = 'active'
           and up.last_seen_at > v_as_of - interval '30 days'
      ),
      'online_creators', (
        select count(*)::int from public.agency_creator_memberships cm
          join public.user_presence up on up.user_id = cm.creator_user_id
         where cm.agency_id = v_agency.id
           and cm.creator_status = 'active'
           and up.last_seen_at > v_as_of - interval '2 minutes'
      ),
      'team_size', (
        select count(*)::int from public.agency_members m
         where m.agency_id = v_agency.id and m.status = 'active'
      )
    ),
    'volume', v_volume,
    'viewer', jsonb_build_object(
      'is_member', v_is_member,
      'is_self', v_self,
      'can_manage', v_can_manage,
      'has_pending_request', v_pending,
      'pending_request_id', v_pending_id,
      'can_apply', (
        not v_self
        and not v_is_member
        -- Bekleyen başvurusu olan yeniden başvurmaz: agency_join_apply onu
        -- join_request_pending ile reddediyor, payload da aynı şeyi söylemeli.
        and not v_pending
        and coalesce(v_agency.applications_open, true)
        and public.account_is_person(v_uid)
      )
    ),
    'creators', v_roster
  );
end;
$function$;

revoke all on function public.agency_public_profile(uuid) from public, anon;
grant execute on function public.agency_public_profile(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';

-- ============================================================================
-- Migration version row
-- ============================================================================
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230960000', 'agency_owner_profile_tag')
on conflict (version) do nothing;

commit;
