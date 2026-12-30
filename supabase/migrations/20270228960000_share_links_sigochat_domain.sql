-- ---------------------------------------------------------------------------
-- Paylaşım bağlantıları Sigo alan adından üretilsin
--
-- * `referral_campaigns.share_base_url` kampanya RPC'lerinin döndürdüğü
--   `link` alanının köküdür (20270116100100: `share_base_url || kod`).
--   Varsayılan `litxtech.com` olduğu için yeni kampanyalar şirket alan adıyla
--   doğuyor, kullanıcıya "litxtech" linki paylaşılıyordu.
-- * Varsayılan `https://sigochat.com/sigo/invite/` olur; bu yol hem
--   uygulamanın manifestinde (`app/app.json`: sigochat.com + www, pathPrefix
--   `/sigo`, autoVerify) hem `sigo-web` worker'ının assetlinks/AASA
--   kayıtlarında ve `/sigo/*` açılış sayfasında karşılığı olan gerçek bir
--   derin bağlantıdır. `parseReferralLink` iki alan adını da çözdüğü için
--   eski litxtech bağlantıları çalışmaya devam eder, atıf kaybı olmaz.
-- * Mevcut kampanya satırları da taşınır; yalnızca eski kökü taşıyanlar
--   güncellenir, operatörün elle yazdığı başka bir alan adı korunur.
-- ---------------------------------------------------------------------------

begin;

alter table public.referral_campaigns
  alter column share_base_url set default 'https://sigochat.com/sigo/invite/';

update public.referral_campaigns
set share_base_url = replace(share_base_url, 'https://litxtech.com/sigo/', 'https://sigochat.com/sigo/'),
    updated_at = now()
where share_base_url like 'https://litxtech.com/sigo/%'
   or share_base_url like 'https://www.litxtech.com/sigo/%';

commit;
