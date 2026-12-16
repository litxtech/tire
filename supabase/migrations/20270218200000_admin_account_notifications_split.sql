-- Yönetici hesap olayı bildirimleri: kayıt ve silme ayrı, sade içerik.
--
-- Önceki sürüm her iki bildirime de "Toplam hesap" ve "Silinen hesap"
-- sayaçlarını ekliyordu; kayıt bildiriminde silinen hesap sayısı istenmiyor.
-- Artık:
--   * registered: yalnızca yeni kayıt olan hesabı bildirir.
--   * deleted: yalnızca hesabını silen kullanıcıyı ayrı bir bildirimle iletir.
--
-- Kişisel veri ilkesi korunur: kullanıcı hesabını silince eski kayıt
-- bildirimleri (kullanıcı adı taşıdıkları için) temizlenir; silme bildirimi
-- anonim tombstone kullanıcı adıyla yazılır. Yönetici panelinden yapılan
-- silmeler yalnızca eski kayıt bildirimlerini temizler, yeni bildirim üretmez.
--
-- Eski kayıtlarda kalmış sayaç metinleri de bu migration'da sadeleştirilir.

begin;

create or replace function public.notify_admins_account_event(
  p_event text,
  p_user_id uuid,
  p_actor text default 'self'
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin record;
  v_username text;
  v_title text;
  v_body text;
  v_link text;
  v_kind_event text := case when p_event = 'registered' then 'registered' else 'deleted' end;
begin
  if p_user_id is null then
    return;
  end if;
  if p_event not in ('registered', 'deleted') then
    return;
  end if;

  select pr.username into v_username
  from public.profiles pr
  where pr.id = p_user_id;

  -- Silinen hesabın kayıt bildirimleri kişisel veri taşımasın; silme olayı
  -- aşağıda ayrı bir bildirim olarak yöneticilere iletilir.
  if p_event = 'deleted' then
    delete from public.notifications n
     where n.kind = 'system'
       and n.data ->> 'source' = 'admin_alert'
       and n.data ->> 'event' = 'registered'
       and n.data ->> 'user_id' = p_user_id::text;
  end if;

  -- Yönetici panelinden silinen hesaplar için ayrıca bildirim üretilmez;
  -- yalnızca kullanıcının kendi silme işlemi bildirilir.
  if p_event = 'deleted' and p_actor is distinct from 'self' then
    return;
  end if;

  for v_admin in
    select am.user_id, pp.language
      from public.admin_members am
      join public.profiles_private pp on pp.user_id = am.user_id
     where am.active
       and pp.status = 'active'
       and (
         am.role = 'super_admin'
         or exists (
           select 1 from public.admin_role_permissions rp
            where rp.role = am.role and rp.permission = 'users.view'
         )
         or exists (
           select 1 from public.admin_member_permissions mp
            where mp.user_id = am.user_id and mp.permission = 'users.view'
         )
       )
     order by am.user_id
  loop
    -- Aynı olay aynı yöneticiye iki kez yazılmasın (tekrar denemeler,
    -- ilerideki faz güncellemeleri).
    if exists (
      select 1 from public.notifications n
       where n.user_id = v_admin.user_id
         and n.kind = 'system'
         and n.data ->> 'source' = 'admin_alert'
         and n.data ->> 'event' = v_kind_event
         and n.data ->> 'user_id' = p_user_id::text
    ) then
      continue;
    end if;

    if v_admin.language = 'tr' then
      if p_event = 'registered' then
        v_title := 'Yeni kullanıcı kaydı';
        v_body := '@' || coalesce(v_username, 'Bir kullanıcı') || ' kayıt oldu';
      else
        v_title := 'Hesap silindi';
        v_body := '@' || coalesce(v_username, 'Bir kullanıcı') || ' hesabını sildi';
      end if;
    else
      if p_event = 'registered' then
        v_title := 'New user registration';
        v_body := '@' || coalesce(v_username, 'A user') || ' signed up';
      else
        v_title := 'Account deleted';
        v_body := '@' || coalesce(v_username, 'A user') || ' deleted their account';
      end if;
    end if;

    v_link := case
      when p_event = 'registered' then '/admin/users/' || p_user_id::text
      else '/admin/dashboard'
    end;

    insert into public.notifications (
      user_id, kind, entity_type, entity_id, data
    )
    values (
      v_admin.user_id,
      'system',
      'account',
      p_user_id,
      jsonb_build_object(
        'source', 'admin_alert',
        'event', v_kind_event,
        'title', v_title,
        'body', v_body,
        'deep_link', v_link,
        'user_id', p_user_id::text
      )
    );

    -- Kayıtlı ve etkin cihazı olan yöneticiye push da kuyruklanır.
    if exists (
      select 1 from public.push_devices d
       where d.user_id = v_admin.user_id and not d.disabled
    ) then
      insert into public.push_queue (user_id, kind, dedupe_key, payload)
      values (
        v_admin.user_id,
        'admin_alert',
        'admin_alert:' || v_kind_event || ':' || p_user_id::text
          || ':' || v_admin.user_id::text,
        jsonb_build_object(
          'title', v_title,
          'body', v_body,
          'data', jsonb_build_object(
            'deep_link', v_link,
            'type', 'admin_alert',
            'event', v_kind_event,
            'user_id', p_user_id::text
          )
        )
      )
      on conflict (dedupe_key) do nothing;
    end if;
  end loop;
end;
$$;

revoke all on function public.notify_admins_account_event(text, uuid, text)
  from public, anon, authenticated;

-- Mevcut bildirimlerdeki eski "Toplam hesap / Silinen hesap" eklerini temizle.
update public.notifications n
   set data = (n.data - 'total_registered' - 'total_deleted')
       || jsonb_build_object(
            'body',
            case
              when n.data ->> 'body' like '% · Toplam hesap:%'
                then split_part(n.data ->> 'body', ' · Toplam hesap:', 1)
              when n.data ->> 'body' like '% · Total accounts:%'
                then split_part(n.data ->> 'body', ' · Total accounts:', 1)
              else n.data ->> 'body'
            end
          )
 where n.kind = 'system'
   and n.data ->> 'source' = 'admin_alert'
   and n.data ->> 'event' in ('registered', 'deleted');

commit;
