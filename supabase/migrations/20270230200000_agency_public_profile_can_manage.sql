-- =============================================================================
-- 20270230200000_agency_public_profile_can_manage.sql
--
-- Talep: "ajans lideri profil isim değişebilir" — ajans vitrininde (/agencies/
-- <kullanıcı>) lidere, ajansın adını doğrudan değiştirebileceği bir giriş.
--
-- NE EKSİKTİ
--   * Adın kendisi zaten değiştirilebiliyordu: agency_update_settings (owner +
--     admin) agencies.name'i güncelliyor.
--   * Ajansın sohbet/profil hesabına yansıması zaten vardı: agency_identity_sync
--     tetikleyicisi AFTER UPDATE OF name ... ile profiles.first_name/bio/
--     avatar_url/country_code'u ajans satırından besliyor; agency_room_after_
--     agency_update ise birincil odanın başlığını eşitliyor (title_locked ise
--     dokunmuyor). Canlı dump ile doğrulandı, bu göç onlara dokunmaz.
--   * Eksik olan tek şey vitrinin "bu izleyici yönetebilir mi?" bilgisini
--     taşımamasıydı: agency_public_profile.viewer'da yalnız is_member/is_self
--     vardı. is_self ajansın KENDİ hesabı demek (agency_user_id = auth.uid());
--     insan lider o hesapla oturum açmadığı için hiç true olmaz, is_member ise
--     rol ayırt etmez. Yani lider, yönetme yetkisi olsa bile arayüzde
--     görünmüyordu.
--
-- Bu göç yalnız payload'a bir boolean anahtar ekler: viewer.can_manage. İmza,
-- görünürlük kapıları, diğer anahtarlar ve RLS/GRANT hiç değişmez. Tanım
-- canlıdan okunan metnin üzerine yazıldı (pg_get_functiondef), tek fark üç
-- ek satırdır.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.agency_public_profile(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_as_of timestamptz := now();
  v_agency public.agencies;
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

  select a.* into v_agency
    from public.agencies a
    join public.profiles pr on pr.id = a.agency_user_id
    join public.profiles_private pp on pp.user_id = a.agency_user_id
   where a.agency_user_id = p_user_id
     and a.status = 'active'
     and pr.discoverable
     and pp.status = 'active'
     and not exists (
       select 1 from public.blocks b
        where (b.blocker_id = v_uid and b.blocked_id = a.agency_user_id)
           or (b.blocker_id = a.agency_user_id and b.blocked_id = v_uid)
     );

  if v_agency.id is null then
    return null;
  end if;

  v_show_team := coalesce(v_agency.show_team, true);
  v_show_rates := coalesce(v_agency.show_rates, true);
  v_show_volume := coalesce(v_agency.show_volume, true);
  v_self := v_agency.agency_user_id = v_uid;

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

comment on function public.agency_public_profile(uuid) is
  'Kamuya açık ajans profil sayfası: kimlik, vurgular, görünürlük anahtarlarıyla ekip listesi ve 30 günlük hacim.';

-- -----------------------------------------------------------------------------
-- Göç kaydı
-- -----------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270230200000', 'agency_public_profile_can_manage')
on conflict (version) do update set name = excluded.name;
