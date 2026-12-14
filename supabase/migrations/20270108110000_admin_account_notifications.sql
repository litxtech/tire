-- Yönetici hesap olayı bildirimleri.
--
-- Yeni kayıt ve kullanıcının kendi hesabını silmesi yalnızca yönetici
-- yetkisi olan hesaplara bildirilir. Alıcı listesi admin_members tablosundan
-- gelir; pasif yöneticiler, pasif profiller ve users.view izni olmayanlar
-- dışlanır. Bildirimler normal bildirim merkezine 'system' türünde yazılır
-- (data.title/data.body hazır metin, data.deep_link yönetici ekranı).
--
-- Her bildirimde güncel toplamlar da taşınır:
--   * toplam kayıtlı hesap: public.profiles satır sayısı (silinenlerin
--     tombstone satırı da kayıt sayılır)
--   * toplam silinmiş hesap: account_deletions içinde iptal edilmemiş satırlar
--
-- Güvenlik/veri ilkeleri:
--   * Bildirim hatası kayıt veya hesap silme akışını asla durdurmaz; tetikleyici
--     hataları yutulur.
--   * Kayıt bildirimi kullanıcı adını taşır. Kullanıcı hesabını silince bu
--     bildirimler tüm yöneticilerden temizlenir; silme bildirimi yalnızca
--     anonim tombstone kullanıcı adını (deleted_...) gösterir.
--   * actor_id kullanılmaz: silme rutini actor_id = kullanıcı olan satırları
--     temizlediğinden yönetici bildirimi yanlışlıkla düşmesin.

begin;

-- ---------------------------------------------------------------------------
-- Yardımcı: yöneticilere hesap olayı bildirimi
-- ---------------------------------------------------------------------------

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
  v_total_registered integer;
  v_total_deleted integer;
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

  -- Silinen hesabın kayıt bildirimleri kişisel veri taşımasın.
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

  select count(*)::int into v_total_registered from public.profiles;
  select count(*)::int into v_total_deleted
    from public.account_deletions
   where phase <> 'cancelled';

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
        v_body := '@' || coalesce(v_username, 'Bir kullanıcı') || ' kayıt oldu'
          || ' · Toplam hesap: ' || v_total_registered
          || ' · Silinen hesap: ' || v_total_deleted;
      else
        v_title := 'Hesap silindi';
        v_body := '@' || coalesce(v_username, 'Bir kullanıcı') || ' hesabını sildi'
          || ' · Toplam hesap: ' || v_total_registered
          || ' · Silinen hesap: ' || v_total_deleted;
      end if;
    else
      if p_event = 'registered' then
        v_title := 'New user registration';
        v_body := '@' || coalesce(v_username, 'A user') || ' signed up'
          || ' · Total accounts: ' || v_total_registered
          || ' · Deleted accounts: ' || v_total_deleted;
      else
        v_title := 'Account deleted';
        v_body := '@' || coalesce(v_username, 'A user') || ' deleted their account'
          || ' · Total accounts: ' || v_total_registered
          || ' · Deleted accounts: ' || v_total_deleted;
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
        'user_id', p_user_id::text,
        'total_registered', v_total_registered,
        'total_deleted', v_total_deleted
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

-- ---------------------------------------------------------------------------
-- Yeni kayıt tetikleyicisi
-- ---------------------------------------------------------------------------

create or replace function public.notify_admin_new_account()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.notify_admins_account_event('registered', new.id);
  return new;
exception when others then
  -- Bildirim hatası kayıt işlemini geri almaz.
  return new;
end;
$$;

revoke all on function public.notify_admin_new_account() from public;

drop trigger if exists profiles_admin_signup_notice on public.profiles;
create trigger profiles_admin_signup_notice
after insert on public.profiles
for each row execute function public.notify_admin_new_account();

-- ---------------------------------------------------------------------------
-- Hesap silme tetikleyicisi
-- ---------------------------------------------------------------------------
--
-- account_deletions satırı, kişisel veri silindikten SONRA güncellenir. Bu
-- yüzden bildirimde profil satırının tombstone kullanıcı adı görünür. İlk
-- INSERT'te tetiklenmez; böylece kişisel veri silinmeden bildirim yazılmaz.

create or replace function public.notify_admin_account_deleted()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.phase = 'cancelled' then
    return new;
  end if;

  -- Kullanıcının kendi silmesi: kişisel özet bu güncellemede yazılır
  -- (phase 'personal_erased' olarak kalır). Yönetici silmesi ve 30 gün
  -- sonraki purge ise phase'i 'erased' yapar; onlar yalnızca kayıt
  -- bildirimlerini temizler, yeni bildirim üretmez.
  if new.phase = 'erased' then
    perform public.notify_admins_account_event('deleted', new.user_id, 'admin');
    return new;
  end if;

  if new.phase = 'personal_erased'
     and new.personal_summary is distinct from old.personal_summary then
    perform public.notify_admins_account_event('deleted', new.user_id, new.actor);
  end if;

  return new;
exception when others then
  -- Bildirim hatası hesap silme işlemini geri almaz.
  return new;
end;
$$;

revoke all on function public.notify_admin_account_deleted() from public;

drop trigger if exists account_deletions_admin_notice on public.account_deletions;
create trigger account_deletions_admin_notice
after update on public.account_deletions
for each row execute function public.notify_admin_account_deleted();

commit;
