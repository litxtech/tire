/**
 * Uygulamayı paylaş sayfası: `https://sigochat.com/sigo/app`.
 *
 * Kullanıcıların arkadaşlarıyla paylaştığı tanıtım adresi. Bağımlılıksız,
 * sunucuda üretilen tek sayfa: modern tanıtım görseli, uygulama adı,
 * özellik kartları, App Store / Google Play rozetleri ve bağlantıyı paylaşma
 * düğmesi. Metinler Türkçe ve İngilizce taşınır; sayfa açılışta cihaz diline
 * (ya da `?lang=tr`) göre doğru dili gösterir. Satır içi stil ve betik sabit
 * tutulur, worker CSP hash'ini bu sabitlerden hesaplar.
 */

import { APP_STORE_URL, PLAY_URL } from './deepLinks.mjs';

export const APP_SHARE_PATH = '/sigo/app';
export const APP_SHARE_URL = 'https://sigochat.com/sigo/app';
export const APP_SHARE_OG_IMAGE = 'https://sigochat.com/assets/app-share-hero-og.jpg';

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Çift dilli düğüm: varsayılan İngilizce metin + iki dil için data öznitelikleri. */
function bi(tag, attrs, en, tr) {
  return `<${tag}${attrs ? ` ${attrs}` : ''} data-en="${esc(en)}" data-tr="${esc(tr)}">${esc(en)}</${tag}>`;
}

const ICONS = {
  live: '<path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/>',
  video: '<rect x="2.5" y="6" width="13.5" height="12" rx="3"/><path d="M16 10.5 21 7.5v9l-5-3"/>',
  messages: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  discover: '<circle cx="12" cy="12" r="9.5"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
  stories: '<circle cx="12" cy="12" r="9.5"/><path d="M12 7v5.2l3.2 1.9"/>',
  gifts: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8s1-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
};

const FEATURES = [
  {
    icon: 'live',
    titleEn: 'Live streams and PK',
    titleTr: 'Canlı yayın ve PK',
    bodyEn: 'Go live, meet viewers and join PK battles.',
    bodyTr: 'Yayın aç, izleyicilerle buluş, PK yarışına çık.',
  },
  {
    icon: 'video',
    titleEn: 'Video chat',
    titleTr: 'Görüntülü sohbet',
    bodyEn: 'Meet new people face to face with one tap.',
    bodyTr: 'Tek dokunuşla yeni insanlarla yüz yüze tanış.',
  },
  {
    icon: 'messages',
    titleEn: 'Messages and calls',
    titleTr: 'Mesajlar ve aramalar',
    bodyEn: 'Keep chatting with text, voice and video.',
    bodyTr: 'Sohbeti yazı, ses ve videoyla sürdür.',
  },
  {
    icon: 'discover',
    titleEn: 'Discover',
    titleTr: 'Keşfet',
    bodyEn: 'Find people and streams that match your vibe.',
    bodyTr: 'Sana uygun kişileri ve yayınları keşfet.',
  },
  {
    icon: 'stories',
    titleEn: 'Stories',
    titleTr: 'Hikâyeler',
    bodyEn: 'Share your day with 24-hour stories.',
    bodyTr: 'Gününü 24 saatlik hikâyelerle paylaş.',
  },
  {
    icon: 'gifts',
    titleEn: 'Gifts and Coins',
    titleTr: 'Hediyeler ve Coin',
    bodyEn: 'Send virtual gifts to the people you like.',
    bodyTr: 'Sevdiğin insanlara sanal hediyeler gönder.',
  },
];

export const APP_SHARE_STYLE = `
      :root { color-scheme: dark; }
      * { box-sizing: border-box; }
      html, body { margin: 0; padding: 0; }
      body {
        background: #0C0416;
        color: #FFFFFF;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
        -webkit-font-smoothing: antialiased;
        -webkit-text-size-adjust: 100%;
        min-height: 100vh;
        overflow-x: hidden;
      }
      .bg {
        position: fixed;
        inset: 0;
        z-index: -1;
        background-color: #0C0416;
        background-image:
          radial-gradient(900px 620px at 86% -12%, rgba(255, 22, 133, 0.34), transparent 62%),
          radial-gradient(720px 520px at -12% 28%, rgba(124, 58, 237, 0.30), transparent 62%),
          radial-gradient(640px 520px at 52% 112%, rgba(230, 7, 111, 0.24), transparent 62%);
      }
      .wrap { max-width: 1080px; margin: 0 auto; padding: 0 22px; }
      a { color: inherit; }
      .top { display: flex; align-items: center; justify-content: space-between; padding: 22px 0; }
      .brand { display: inline-flex; align-items: center; gap: 10px; text-decoration: none; font-weight: 800; font-size: 21px; letter-spacing: -0.3px; }
      .brand img { width: 40px; height: 40px; border-radius: 50%; background: #FFFFFF; display: block; box-shadow: 0 6px 18px rgba(255, 22, 133, 0.35); }
      .age { font-size: 12px; font-weight: 700; letter-spacing: 0.6px; color: #FFB8DA; border: 1px solid rgba(255, 120, 180, 0.4); background: rgba(255, 22, 133, 0.14); padding: 5px 11px; border-radius: 999px; }
      .hero { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; align-items: center; padding: 22px 0 38px; }
      .eyebrow { display: inline-flex; align-items: center; gap: 8px; margin: 0 0 16px; font-size: 13px; font-weight: 700; letter-spacing: 0.3px; color: #FF9DCC; background: rgba(255, 22, 133, 0.12); border: 1px solid rgba(255, 90, 160, 0.28); padding: 7px 13px; border-radius: 999px; }
      .eyebrow i { width: 7px; height: 7px; border-radius: 50%; background: #FF1685; box-shadow: 0 0 10px #FF1685; }
      h1 {
        margin: 0;
        font-size: clamp(58px, 8.4vw, 92px);
        line-height: 0.95;
        letter-spacing: -0.04em;
        font-weight: 900;
        background-image: linear-gradient(118deg, #FFFFFF 22%, #FFB8DA 62%, #FF1685 98%);
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
      }
      .lead { margin: 16px 0 26px; font-size: clamp(17px, 2vw, 20px); line-height: 1.55; color: rgba(255, 255, 255, 0.82); max-width: 34ch; }
      .stores { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
      .store { display: inline-flex; border-radius: 12px; box-shadow: 0 10px 28px rgba(0, 0, 0, 0.35); transition: transform 0.15s ease; }
      .store:hover { transform: translateY(-2px); }
      .store img { display: block; height: 54px; width: auto; border-radius: 10px; }
      .store-note { margin: 14px 0 0; font-size: 13px; color: rgba(255, 255, 255, 0.55); }
      .hero-art { position: relative; }
      .hero-art img {
        display: block;
        width: 100%;
        height: auto;
        border-radius: 26px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        box-shadow: 0 30px 70px rgba(0, 0, 0, 0.55);
      }
      .features { padding: 18px 0 6px; }
      .section-head { text-align: center; max-width: 620px; margin: 0 auto 26px; }
      .section-head h2 { margin: 0 0 8px; font-size: clamp(24px, 3.4vw, 34px); letter-spacing: -0.02em; }
      .section-head p { margin: 0; color: rgba(255, 255, 255, 0.62); font-size: 15.5px; line-height: 1.6; }
      .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
      .card {
        background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.075), rgba(255, 255, 255, 0.035));
        background-color: rgba(255, 255, 255, 0.01);
        border: 1px solid rgba(255, 255, 255, 0.10);
        border-radius: 20px;
        padding: 20px 18px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .ico {
        width: 42px;
        height: 42px;
        border-radius: 13px;
        display: flex;
        align-items: center;
        justify-content: center;
        background-image: linear-gradient(135deg, #7C3AED, #E6076F);
        box-shadow: 0 8px 20px rgba(230, 7, 111, 0.28);
      }
      .ico svg, .share-btn svg { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
      .ico svg { width: 22px; height: 22px; color: #FFFFFF; }
      .card h3 { margin: 0; font-size: 16.5px; letter-spacing: -0.01em; }
      .card p { margin: 0; font-size: 14px; line-height: 1.55; color: rgba(255, 255, 255, 0.64); }
      .share {
        margin: 34px 0 8px;
        background-image: linear-gradient(120deg, rgba(124, 58, 237, 0.36), rgba(230, 7, 111, 0.34));
        background-color: rgba(124, 58, 237, 0.12);
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 24px;
        padding: 26px 24px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 18px;
        flex-wrap: wrap;
      }
      .share h2 { margin: 0 0 6px; font-size: 21px; letter-spacing: -0.01em; }
      .share p { margin: 0; font-size: 14.5px; color: rgba(255, 255, 255, 0.74); }
      .share-btn {
        appearance: none;
        border: 0;
        cursor: pointer;
        font: inherit;
        font-weight: 800;
        font-size: 15px;
        color: #2A0A18;
        background-color: #FFFFFF;
        padding: 14px 24px;
        border-radius: 999px;
        display: inline-flex;
        align-items: center;
        gap: 9px;
        box-shadow: 0 10px 26px rgba(0, 0, 0, 0.3);
        transition: transform 0.15s ease;
        white-space: nowrap;
      }
      .share-btn:hover { transform: translateY(-2px); }
      .share-btn svg { width: 18px; height: 18px; }
      .copy-area { position: fixed; top: 0; left: 0; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
      footer { padding: 30px 0 40px; text-align: center; color: rgba(255, 255, 255, 0.45); font-size: 12.5px; line-height: 1.7; }
      footer p { margin: 0 0 4px; }
      footer a { color: rgba(255, 255, 255, 0.68); text-decoration: none; }
      @media (max-width: 880px) {
        .hero { grid-template-columns: 1fr; gap: 26px; padding-top: 8px; }
        .lead { max-width: none; }
        .grid { grid-template-columns: 1fr 1fr; }
      }
      @media (max-width: 560px) {
        .wrap { padding: 0 16px; }
        .grid { grid-template-columns: 1fr; }
        .hero-art img { border-radius: 20px; }
        .store img { height: 46px; }
        .share { flex-direction: column; align-items: stretch; }
        .share-btn { justify-content: center; }
      }
`;

export const APP_SHARE_SCRIPT = `
      (function () {
        var SHARE_URL = '${APP_SHARE_URL}';
        var META = {
          en: {
            title: 'Sigo — Live video chat app',
            description: 'Meet new people, chat and go live on Sigo. Free on the App Store and Google Play.',
            shareTitle: 'Sigo — Live video chat app',
            shareText: 'Meet new people, chat and go live on Sigo.',
            share: 'Share the app',
            copied: 'Link copied',
            copyFallback: 'Copy link'
          },
          tr: {
            title: 'Sigo — Canlı video sohbet uygulaması',
            description: 'Sigo ile yeni insanlarla tanış, sohbet et ve canlı yayın yap. App Store ve Google Play’de ücretsiz.',
            shareTitle: 'Sigo — Canlı video sohbet uygulaması',
            shareText: 'Sigo ile yeni insanlarla tanış, sohbet et ve canlı yayın yap.',
            share: 'Uygulamayı paylaş',
            copied: 'Bağlantı kopyalandı',
            copyFallback: 'Bağlantıyı kopyala'
          }
        };
        var params = new URLSearchParams(location.search || '');
        var forced = (params.get('lang') || params.get('l') || '').toLowerCase();
        var device = (navigator.language || (navigator.languages && navigator.languages[0]) || 'en').toLowerCase();
        var lang = forced ? (forced.indexOf('tr') === 0 ? 'tr' : 'en') : (device.indexOf('tr') === 0 ? 'tr' : 'en');
        var meta = META[lang];
        document.documentElement.lang = lang;
        document.title = meta.title;
        var desc = document.querySelector('meta[name="description"]');
        if (desc) desc.setAttribute('content', meta.description);
        var nodes = document.querySelectorAll('[data-en]');
        for (var i = 0; i < nodes.length; i++) {
          var value = nodes[i].getAttribute('data-' + lang);
          if (value !== null) nodes[i].textContent = value;
        }
        var shareLabel = document.getElementById('share-label');
        var shareBtn = document.getElementById('share-btn');
        if (!shareBtn) return;
        if (shareLabel) shareLabel.textContent = meta.share;
        shareBtn.setAttribute('aria-label', meta.share);
        shareBtn.addEventListener('click', function () {
          var reset = null;
          function flash(text) {
            if (shareLabel) shareLabel.textContent = text;
            if (reset) clearTimeout(reset);
            reset = setTimeout(function () {
              if (shareLabel) shareLabel.textContent = meta.share;
            }, 2200);
          }
          if (navigator.share) {
            navigator.share({ title: meta.shareTitle, text: meta.shareText, url: SHARE_URL }).catch(function () {});
            return;
          }
          function legacyCopy() {
            var area = document.createElement('textarea');
            area.value = SHARE_URL;
            area.className = 'copy-area';
            area.setAttribute('readonly', '');
            document.body.appendChild(area);
            area.select();
            var ok = false;
            try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
            document.body.removeChild(area);
            flash(ok ? meta.copied : meta.copyFallback);
          }
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(SHARE_URL).then(function () { flash(meta.copied); }, legacyCopy);
          } else {
            legacyCopy();
          }
        });
      })();
`;

function featureCard(feature) {
  return `          <article class="card">
            <div class="ico" aria-hidden="true"><svg viewBox="0 0 24 24">${ICONS[feature.icon]}</svg></div>
            ${bi('h3', '', feature.titleEn, feature.titleTr)}
            ${bi('p', '', feature.bodyEn, feature.bodyTr)}
          </article>`;
}

export function appShareHtml() {
  const cards = FEATURES.map(featureCard).join('\n');
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#0C0416">
    <meta name="color-scheme" content="dark">
    <title>Sigo — Live video chat app</title>
    <meta name="description" content="Meet new people, chat and go live on Sigo. Free on the App Store and Google Play.">
    <link rel="canonical" href="${APP_SHARE_URL}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="Sigo">
    <meta property="og:title" content="Sigo — Live video chat app">
    <meta property="og:description" content="Meet new people, chat and go live on Sigo. Free on the App Store and Google Play.">
    <meta property="og:image" content="${APP_SHARE_OG_IMAGE}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:url" content="${APP_SHARE_URL}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="Sigo — Live video chat app">
    <meta name="twitter:description" content="Meet new people, chat and go live on Sigo. Free on the App Store and Google Play.">
    <meta name="twitter:image" content="${APP_SHARE_OG_IMAGE}">
    <meta name="apple-itunes-app" content="app-id=6845802520, app-argument=${APP_SHARE_URL}">
    <link rel="icon" type="image/png" href="/assets/apple-touch-icon.png">
    <style>${APP_SHARE_STYLE}</style>
  </head>
  <body>
    <div class="bg" aria-hidden="true"></div>
    <div class="wrap">
      <header class="top">
        <a class="brand" href="/en/"><img src="/assets/sigo-logo-round.png" width="40" height="40" alt=""><span>Sigo</span></a>
        <span class="age">18+</span>
      </header>
      <main>
        <section class="hero">
          <div class="hero-copy">
            <p class="eyebrow"><i aria-hidden="true"></i>${bi('span', '', 'Live video chat app', 'Canlı video sohbet uygulaması')}</p>
            <h1>Sigo</h1>
            ${bi('p', 'class="lead"', 'Meet new people, chat and go live — safely and privately.', 'Yeni insanlarla tanış, sohbet et ve canlı yayın yap — güvenli ve gizli.')}
            <div class="stores">
              <a class="store" href="${esc(APP_STORE_URL)}" target="_blank" rel="noopener" aria-label="Download on the App Store">
                <img src="/assets/email/app-store-badge.png" width="287" height="96" alt="Download on the App Store">
              </a>
              <a class="store" href="${esc(PLAY_URL)}" target="_blank" rel="noopener" aria-label="Get it on Google Play">
                <img src="/assets/email/google-play-badge.png" width="322" height="96" alt="Get it on Google Play">
              </a>
            </div>
            ${bi('p', 'class="store-note"', 'Free · iOS and Android · 18+', 'Ücretsiz · iOS ve Android · 18+')}
          </div>
          <div class="hero-art">
            <img src="/assets/app-share-hero.jpg" width="1200" height="686" alt="Sigo live video chat app" fetchpriority="high">
          </div>
        </section>
        <section class="features" aria-labelledby="features-title">
          <div class="section-head">
            ${bi('h2', 'id="features-title"', 'What is inside Sigo?', 'Sigo’da neler var?')}
            ${bi('p', '', 'Live video chat, messages, stories and gifts in one app.', 'Canlı görüntülü sohbet, mesajlar, hikâyeler ve hediyeler tek uygulamada.')}
          </div>
          <div class="grid">
${cards}
          </div>
        </section>
        <section class="share">
          <div>
            ${bi('h2', '', 'Share Sigo with your friends', 'Sigo’yu arkadaşlarınla paylaş')}
            ${bi('p', '', 'Send the link and let your friends join you on Sigo.', 'Bağlantıyı gönder, arkadaşların da Sigo’ya katılsın.')}
          </div>
          <button type="button" class="share-btn" id="share-btn" aria-label="Share the app">
            <svg viewBox="0 0 24 24" aria-hidden="true">${ICONS.share}</svg>
            <span id="share-label" data-en="Share the app" data-tr="Uygulamayı paylaş">Share the app</span>
          </button>
        </section>
      </main>
      <footer>
        ${bi('p', '', 'Sigo is intended for adults 18 and over.', 'Sigo 18 yaş ve üzeri yetişkinlere yöneliktir.')}
        <p><a href="https://sigochat.com">sigochat.com</a> &copy; 2026 LITXTECH LTD</p>
      </footer>
    </div>
    <script>${APP_SHARE_SCRIPT}</script>
  </body>
</html>
`;
}
