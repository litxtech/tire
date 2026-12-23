-- Aşama 1 / madde 2 ekleri — ajans atıf geri doldurma (backfill) RPC'si.
--
-- Neden: Kullanıcı ajans koduyla (landing linki, QR, el ile giriş) kayıt olup uygulama
-- `agency_apply_code` çağrısını tamamlayamazsa (ör. web'den kayıt, ağ hatası, eski istemci)
-- `user_acquisition.agency_code` dolu kalır ama `agency_referral_attributions` satırı hiç
-- oluşmaz; ajansın kazanımı gözükmez. Bu fonksiyon o boşluğu, **mevcut** `agency_apply_code`
-- mantığını yeniden kullanarak kapatır (kendi kendine yönlendirme, ülke kilidi, geçerlilik
-- penceresi, first/last touch, denetim kaydı ve `registered` olayı aynı kapılardan geçer).
--
-- Güvenlik kuralları:
--   * Varsayılan `p_dry_run = true` → hiçbir satır yazmaz, yalnızca rapor üretir.
--   * Yalnızca `service_role` çağırabilir (istemci rollerine kapalı, panelde buton yok).
--   * Asıl yazma işlemi için yeni bir mantık kopyalanmaz; hedef kullanıcının JWT claims'i
--     işlem boyunca geçici olarak kurulur ve her satırın sonunda eski değerine döner.
--   * Komisyon, cüzdan veya ödeme tablosuna dokunmaz; yalnızca atıf + olay + denetim yazar.
--
-- (Not: claims ataması transaction-local'dir; fonksiyon hem normal hem hata yollarında
--  eski değeri geri koyar, bu yüzden aynı transaction'daki sonraki sorgular sahte kimlik görmez.)

-- ---------------------------------------------------------------------------
-- 1) Geri doldurma RPC'si
-- ---------------------------------------------------------------------------
create or replace function public.agency_backfill_attribution(
  p_dry_run boolean default true,
  p_limit integer default 200,
  p_since_days integer default 365
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row record;
  v_prev_claims text := coalesce(current_setting('request.jwt.claims', true), '');
  v_limit integer := greatest(1, least(coalesce(p_limit, 200), 1000));
  v_since integer := greatest(1, least(coalesce(p_since_days, 365), 1095));
  v_dry boolean := coalesce(p_dry_run, true);
  v_skip text;
  v_result jsonb;
  v_candidates integer := 0;
  v_would integer := 0;
  v_applied integer := 0;
  v_skipped integer := 0;
  v_failed integer := 0;
  v_items jsonb := '[]'::jsonb;
  v_owner uuid;
  v_self boolean;
begin
  for v_row in
    select
      ua.user_id,
      upper(btrim(ua.agency_code)) as agency_code,
      ua.channel as current_channel,
      ua.created_at as captured_at,
      rc.id as code_id,
      rc.agency_id,
      rc.status as code_status,
      rc.valid_from,
      rc.valid_until,
      rc.country_code as code_country,
      ag.status as agency_status,
      ag.name as agency_name,
      ag.owner_user_id,
      pr.country_code as user_country
    from public.user_acquisition ua
    join public.agency_referral_codes rc on rc.code = upper(btrim(ua.agency_code))
    join public.agencies ag on ag.id = rc.agency_id
    left join public.profiles pr on pr.id = ua.user_id
    where nullif(btrim(coalesce(ua.agency_code, '')), '') is not null
      and ua.created_at > now() - make_interval(days => v_since)
      and not exists (
        select 1 from public.agency_referral_attributions a
        where a.referred_user_id = ua.user_id
          and a.attribution_status = 'active'
      )
    order by ua.created_at
    limit v_limit
  loop
    v_candidates := v_candidates + 1;
    v_skip := null;

    -- agency_apply_code'un kapılarını kuru koşuda da aynı sırayla değerlendir.
    if not exists (select 1 from auth.users u where u.id = v_row.user_id) then
      v_skip := 'user_missing';
    elsif v_row.code_status <> 'active'
          or v_row.valid_from > now()
          or (v_row.valid_until is not null and v_row.valid_until <= now()) then
      v_skip := 'code_inactive';
    elsif v_row.agency_status <> 'active' then
      v_skip := 'agency_inactive';
    else
      v_self := v_row.owner_user_id = v_row.user_id
        or exists (select 1 from public.agency_representatives r
                   where r.agency_id = v_row.agency_id and r.user_id = v_row.user_id)
        or exists (select 1 from public.agency_creator_memberships cm
                   where cm.agency_id = v_row.agency_id and cm.creator_user_id = v_row.user_id);
      if v_self then
        v_skip := 'self_referral';
      elsif v_row.code_country is not null and v_row.user_country is not null
            and v_row.code_country <> v_row.user_country then
        v_skip := 'country_mismatch';
      end if;
    end if;

    if v_dry then
      v_items := v_items || jsonb_build_array(jsonb_build_object(
        'user_id', v_row.user_id,
        'code', v_row.agency_code,
        'agency_id', v_row.agency_id,
        'agency_name', v_row.agency_name,
        'captured_at', v_row.captured_at,
        'action', case when v_skip is null then 'would_attribute' else 'skip' end,
        'reason', v_skip
      ));
      if v_skip is null then v_would := v_would + 1; else v_skipped := v_skipped + 1; end if;
      continue;
    end if;

    if v_skip is not null then
      v_items := v_items || jsonb_build_array(jsonb_build_object(
        'user_id', v_row.user_id, 'code', v_row.agency_code,
        'action', 'skip', 'reason', v_skip
      ));
      v_skipped := v_skipped + 1;
      continue;
    end if;

    -- Yazma: hedef kullanıcının kimliğine bürünüp mevcut RPC'yi çağır.
    begin
      perform set_config('request.jwt.claims',
        json_build_object('sub', v_row.user_id::text, 'role', 'authenticated')::text, true);
      select public.agency_apply_code(v_row.agency_code, 'link') into v_result;
      perform set_config('request.jwt.claims', v_prev_claims, true);

      if coalesce(v_result ->> 'already_attributed', 'false') = 'true' then
        v_items := v_items || jsonb_build_array(jsonb_build_object(
          'user_id', v_row.user_id, 'code', v_row.agency_code,
          'action', 'already_attributed', 'attribution_id', v_result -> 'attribution_id'
        ));
        v_skipped := v_skipped + 1;
        continue;
      end if;

      -- Kanal etiketini ajans olarak düzelt; önceki değer denetim payloadsında saklı.
      update public.user_acquisition
        set channel = 'agency', updated_at = now()
        where user_id = v_row.user_id
          and coalesce(channel, '') <> 'agency';

      v_owner := v_row.owner_user_id;
      perform public.agency_audit(
        v_row.agency_id, 'referral_backfilled', 'user_acquisition', v_row.user_id::text,
        jsonb_build_object('previous_channel', v_row.current_channel, 'captured_at', v_row.captured_at),
        v_result || jsonb_build_object('code', v_row.agency_code, 'owner_user_id', v_owner),
        'backfill_from_user_acquisition', null
      );

      v_items := v_items || jsonb_build_array(jsonb_build_object(
        'user_id', v_row.user_id, 'code', v_row.agency_code,
        'agency_id', v_result -> 'agency_id',
        'attribution_id', v_result -> 'attribution_id',
        'action', 'attributed'
      ));
      v_applied := v_applied + 1;
    exception when others then
      -- Alt işlem geri alınır; claims'i açıkça eski değerine döndür.
      perform set_config('request.jwt.claims', v_prev_claims, true);
      v_items := v_items || jsonb_build_array(jsonb_build_object(
        'user_id', v_row.user_id, 'code', v_row.agency_code,
        'action', 'failed', 'reason', left(sqlerrm, 200)
      ));
      v_failed := v_failed + 1;
    end;
  end loop;

  -- Her yol için kimlik değerini geri koy (exception öncesi erken çıkışlar dahil).
  perform set_config('request.jwt.claims', v_prev_claims, true);

  return jsonb_build_object(
    'dry_run', v_dry,
    'scanned', v_candidates,
    'would_attribute', v_would,
    'applied', v_applied,
    'skipped', v_skipped,
    'failed', v_failed,
    'limit', v_limit,
    'since_days', v_since,
    'items', v_items
  );
end;
$$;

comment on function public.agency_backfill_attribution(boolean, integer, integer) is
  'user_acquisition.agency_code dolu ama etkin ajans atfı olmayan kullanıcıları mevcut agency_apply_code kapılarından geçirerek bağlar. Varsayılan kuru koşu; yalnız service_role.';

revoke all on function public.agency_backfill_attribution(boolean, integer, integer)
  from public, anon, authenticated;
grant execute on function public.agency_backfill_attribution(boolean, integer, integer)
  to service_role;

-- ---------------------------------------------------------------------------
-- 2) Göç kaydı
-- ---------------------------------------------------------------------------
insert into supabase_migrations.schema_migrations (version, name)
values ('20270228460000', 'agency_backfill_attribution')
on conflict (version) do update set name = excluded.name;
