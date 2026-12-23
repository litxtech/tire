-- İki takılı hoş geldin e-postasının yeniden gönderilmesi.
--
-- Durum: 2026-12-22 tarihinde kuyruğa giren iki 'welcome' satırı 'sending'
-- durumunda takılı kalmış (attempts=1). Yönetici kuyruk alma fonksiyonu
-- admin_claim_user_email_batch() yalnızca 'queued' ve 'failed' satırlarını
-- seçtiği için bu iki e-posta hiçbir zaman gönderilmedi ve yeniden denenmedi.
-- Ayrıca satırların gövdesi, hoş geldin e-postasından coin vaatlerinin
-- kaldırılmasından (20270228400000) ÖNCEki eski metni içeriyor.
--
-- Yapılan: yalnız bu iki satırın konusu ve gövdesi, canlıdaki fonksiyonun
-- güncel İngilizce (coin vaat etmeyen) metniyle değiştirilir ve satırlar
-- 'queued' durumuna alınır; pg_cron normal akışta gönderir. Başka hiçbir
-- satıra dokunulmaz, yeni e-posta türü eklenmez, alıcı listesi değişmez.
-- Hoş geldin e-postası zaten tüm kullanıcılara İngilizce gidiyor
-- (tg_auth_user_welcome_email içinde sabit İngilizce metin; dil seçimi yok).

begin;

update public.user_email_outbox o
  set subject = 'Welcome to Sigo — we''re so happy to have you!',
      body_text = 'Welcome to Sigo — we''re so happy to have you with us!

Sigo is where real conversations, new connections and fun moments come together. We''re glad you joined our community.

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

Sigo is for adults 18+.',
      body_html = null,
      status = 'queued',
      error = null,
      updated_at = now()
  where o.id in (
    'fa976424-1c81-41f0-a0c3-4ee4a10b35bd',
    '822b870d-823b-47af-9118-29645a4aa210'
  )
    and o.kind = 'welcome'
    and o.status = 'sending';

commit;

-- Doğrulama:
-- select id, status, attempts, (body_text ilike '%bonus coins%') as old_promise
--   from public.user_email_outbox
--  where id in ('fa976424-1c81-41f0-a0c3-4ee4a10b35bd',
--               '822b870d-823b-47af-9118-29645a4aa210');
