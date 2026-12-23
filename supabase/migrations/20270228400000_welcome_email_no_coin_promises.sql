-- Hoşgeldin e-postası artık ücretsiz coin vaadi içermiyor.
-- Kimlik doğrulaması ve ilk profil fotoğrafı karşılığı coin verilmeye
-- başlandığı için (20270228380000) e-posta metnindeki "bonus coins" ve
-- "100 coin bonus" cümleleri kaldırıldı. Gönderim mantığı, filtreler ve
-- konu satırı aynen korunur.
-- Uygulandı: 2026-12-23 tarihinde canlı veritabanına (jcgrzizdcnelaitenczl)
-- uygulandı ve fonksiyon tanımı canlıyla karşılaştırılarak doğrulandı.

begin;

create or replace function public.tg_auth_user_welcome_email()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $fn$
declare
  v_email text := lower(btrim(coalesce(new.email, '')));
  v_name text;
  v_subject text := 'Welcome to Sigo — we''re so happy to have you!';
  v_body text := $body$Welcome to Sigo — we're so happy to have you with us!

Sigo is where real conversations, new connections and fun moments come together. We're glad you joined our community.

Here are a few things you can do right away:
- Discover people: meet new people from around the world and find conversations that match your vibe.
- Private messages with translation: keep the conversation going, even across languages.
- Video and voice calls: turn a good chat into a face-to-face moment with consent-first video and voice calls.
- Share moments: post photos and updates so people can get to know the real you.

Make your profile stand out:
- Add a clear profile photo. Profiles with a photo appear higher in Discover, so a clear first photo makes it easier for people to say hello.
- Complete identity verification. Verified profiles show a verification badge, and verification helps keep Sigo safe for everyone.
- Be respectful and use the report and block tools if anything feels off.

Explore Sigo: https://sigochat.com

Welcome to the Sigo family,
Sigo Management

Sigo is for adults 18+.$body$;
begin
  if coalesce(new.is_anonymous, false) then
    return new;
  end if;
  if new.deleted_at is not null then
    return new;
  end if;
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return new;
  end if;
  if exists (
    select 1 from public.email_unsubscribes s where s.email = v_email
  ) then
    return new;
  end if;

  v_name := nullif(btrim(concat_ws(' ',
    coalesce(new.raw_user_meta_data ->> 'first_name', new.raw_user_meta_data ->> 'given_name'),
    new.raw_user_meta_data ->> 'last_name'
  )), '');
  if v_name is null then
    v_name := nullif(btrim(coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name'
    )), '');
  end if;

  begin
    insert into public.user_email_outbox (
      user_id, recipient_email, recipient_name,
      subject, body_text, body_html, kind
    )
    values (
      new.id, v_email, v_name,
      v_subject, v_body, null, 'welcome'
    )
    on conflict do nothing;
  exception
    when others then
      raise warning 'welcome email queue failed for %: %', new.id, sqlerrm;
  end;

  return new;
end;
$fn$;

insert into supabase_migrations.schema_migrations (version, name)
values ('20270228400000', 'welcome_email_no_coin_promises')
on conflict (version) do update set name = excluded.name;

commit;
