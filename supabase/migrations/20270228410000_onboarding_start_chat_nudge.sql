-- Kayıt sonrası "ilk mesaj" teşviki için tek istekli sunucu fonksiyonu.
-- Ücretsiz coin verilmediği yeni hesap akışında kullanıcıyı son günlerde aktif
-- kişilere yönlendirir. Hesap yaşı, kullanıcının kendi gönderdiği mesaj sayısı ve
-- message_contacts önerileri (karşı cins → çevrimiçi sıralı) tek turda döner.
-- Salt-okunur; hiçbir tabloyu değiştirmez, coin/bakiye yazmaz.
-- Uygulandı: 2026-12-23 tarihinde canlı veritabanına (jcgrzizdcnelaitenczl)
-- uygulandı; grants, feature_controls kaydı ve gerçek kullanıcı testi doğrulandı.

begin;

create or replace function public.onboarding_start_chat_nudge(p_limit integer default 6)
returns jsonb
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $fn$
  select jsonb_build_object(
    'account_age_days',
      greatest(0, floor(extract(epoch from (now() - p.created_at)) / 86400)::int),
    'has_sent', exists (
      select 1
      from public.messages m
      where m.sender_id = p.id
        and m.created_at > now() - interval '30 days'
    ),
    'candidates', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', c.id,
        'username', c.username,
        'first_name', c.first_name,
        'avatar_url', c.avatar_url,
        'country_code', c.country_code,
        'identity_verified', c.identity_verified,
        'is_online', c.is_online,
        'last_seen_at', c.last_seen_at
      ))
      from public.message_contacts(
        null, false, true, least(greatest(coalesce(p_limit, 6), 1), 10), 0
      ) c
    ), '[]'::jsonb)
  )
  from public.profiles p
  where p.id = auth.uid();
$fn$;

revoke all on function public.onboarding_start_chat_nudge(integer) from public, anon;
grant execute on function public.onboarding_start_chat_nudge(integer) to authenticated;

-- Yönetim panelinden kapatılabilmesi için bayrak satırı (kapalıysa bant görünmez).
insert into public.feature_controls (feature_key, enabled)
values ('onboarding.start_chat', true)
on conflict (feature_key) do nothing;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270228410000', 'onboarding_start_chat_nudge')
on conflict (version) do update set name = excluded.name;

commit;
