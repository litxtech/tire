/**
 * sigochat.com üzerindeki Digital Asset Links kayıtları ve "/sigo/*"
 * açılış sayfası.
 *
 * Android (App Links) ve iOS (Universal Links) şu zinciri okur:
 *   1. Uygulama manifesti `android:autoVerify` + `ios.associatedDomains`
 *      (app/app.json) bu domaini ilan eder.
 *   2. Domain, `/.well-known/assetlinks.json` içinde paket adı + imza
 *      parmak izi, `/.well-known/apple-app-site-association` içinde App ID
 *      + yol deseni döner.
 *   3. Web tarafı `/sigo/*` yollarında uygulama rotasına çevrilen bir
 *      bağlantı üretir (uygulamada src/app/sigo/[...path].tsx aynı yolu
 *      `/<yol>` rotasına maps).
 *
 * Parmak izleri 2026-12-25 tarihinde Play Console > Derin bağlantılar >
 * "Düzeltme yöntemi" panosundan alındı: ilki EAS/local upload key
 * (credentials/dev.keystore), diğerleri Google Play App Signing sertifikaları.
 * Play App Signing aktif olduğu için Play'den kurulan uygulama bu
 * sertifikalardan biriyle imzalıdır; assetlinks içinde app signing parmak izi
 * olmadan alan doğrulaması "Digital Asset Links JSON dosyası başarısız oldu"
 * hatası verir.
 */

export const ANDROID_PACKAGE = 'com.sigo.litxtech';
export const APPLE_TEAM_APP_ID = '9W6CR7KXM7.com.sigo.litxtech';
export const APP_STORE_URL = 'https://apps.apple.com/app/sigo-video-call/id6845802520';
export const PLAY_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;

export const ANDROID_SHA256_FINGERPRINTS = [
  '70:BB:D9:5D:68:42:B7:AE:CE:3E:2A:5D:C3:06:CC:E1:F2:E8:70:AE:D3:57:52:FD:39:9A:FD:E7:7F:F2:56:F0',
  '14:81:2E:5D:61:C7:13:F4:8F:7F:44:8C:96:F8:4B:88:3F:C0:57:BF:CF:0E:59:DA:48:1D:03:A7:BE:BB:C9:4C',
  '05:C2:DD:E3:B4:7E:C5:87:C5:46:29:07:52:06:34:39:D4:B0:B7:15:B9:56:D7:68:96:4B:51:04:E2:88:9B:9E',
  '16:DF:EA:99:B3:BB:6E:7C:BC:27:32:CE:20:FC:3E:63:CD:7F:14:FE:30:CB:F7:04:B5:F6:9F:5D:CF:29:7F:0D',
];

export const ASSET_LINKS = [
  {
    relation: ['delegate_permission/common.handle_all_urls'],
    target: {
      namespace: 'android_app',
      package_name: ANDROID_PACKAGE,
      sha256_cert_fingerprints: ANDROID_SHA256_FINGERPRINTS,
    },
  },
];

/**
 * `/sigo/*` tamamı uygulamaya delege edilir: uygulamanın catch-all rotası
 * bilinmeyen alt yolları kendi 404 ekranına düşürür, dolayısıyla burada tek
 * tek yol listelemek (eski litxtechweb kaydı `/sigo/u/*` ile sınırlıydı)
 * legal/agency gibi bağlantıları dışarıda bırakırdı.
 */
export const APPLE_ASSOCIATION = {
  applinks: {
    apps: [],
    details: [
      {
        appIDs: [APPLE_TEAM_APP_ID],
        components: [
          { '/': '/sigo', comment: 'Sigo app landing' },
          { '/': '/sigo/*', comment: 'Profiles, posts, invites, agency, legal' },
        ],
      },
    ],
  },
};

/**
 * AASA'nın güvenceye aldığı alt yolların ilk segmentleri. Yalnızca liste
 * dışı bir segmenti engellemek için değil, `android-app://` etiketine
 * rastgele bir yolu taşımamak için kullanılıyor. Liste, uygulamanın
 * `src/app` altındaki gerçek, paylaşılabilir rotalarından alınır; oturum,
 * yönetim ve iç akış yolları (`auth`, `admin`, `info-requests`,
 * `update-required`) bilinçli olarak dışarıda.
 */
export const DEEP_LINK_SECTIONS = new Set([
  'u',
  'post',
  'invite',
  'agency',
  'legal',
  'call',
  'calls',
  'chat',
  'task',
  'tasks',
  'frames',
  'private-photos',
  'notification',
  'notifications',
  'messages',
  'profile',
  'feed',
  'friends',
  'wallet',
  'vip',
  'earnings',
  'settings',
  'report',
  'help',
  'safety',
  'star',
  'wealth',
  'announcements',
  'world-clock',
]);

const SAFE_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._~-]{0,63}$/;

/**
 * `/sigo/uygulama/yolu` -> `uygulama/yolu`. Beklenmeyen bir karakter ya da
 * liste dışı ilk segment varsa null döner; çağıran genel açılış sayfasını
 * göstermeye devam eder ama derin bağlantı hedefi üretmez.
 */
export function sigoAppPath(pathname) {
  const decoded = (() => {
    try {
      return decodeURIComponent(pathname);
    } catch {
      return null;
    }
  })();
  if (!decoded || !decoded.startsWith('/sigo')) return null;
  const rest = decoded.slice('/sigo'.length);
  if (rest && !rest.startsWith('/')) return null;
  const segments = rest.split('/').filter(Boolean);
  if (!segments.length) return '';
  if (segments.length > 6) return null;
  if (!segments.every((segment) => SAFE_SEGMENT.test(segment))) return null;
  if (!DEEP_LINK_SECTIONS.has(segments[0])) return null;
  return segments.join('/');
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Satırlar worker'in CSP hash'ini hesaplayabilmesi için sabit tutulur;
 * hedef yol HTML içinde `data-app-path` olarak taşınır.
 */
export const SIGO_LANDING_STYLE = `
      * { box-sizing: border-box; }
      html, body { margin: 0; padding: 0; }
      body {
        background: #FFF7FB;
        color: #5B2439;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
        -webkit-text-size-adjust: 100%;
        min-height: 100vh;
      }
      .wrap { max-width: 520px; margin: 0 auto; padding: 30px 14px 36px; }
      .card { background: #FFFFFF; border: 1px solid #FFD3E3; border-radius: 24px; box-shadow: 0 18px 44px rgba(255, 22, 133, 0.10); overflow: hidden; text-align: center; }
      .head { background-color: #FF1685; background-image: linear-gradient(135deg, #FF4FA0 0%, #FF1685 55%, #D90F6F 100%); padding: 30px 24px 26px; }
      .head img { width: 72px; height: 72px; border-radius: 50%; background: #FFFFFF; display: block; margin: 0 auto 12px; box-shadow: 0 8px 20px rgba(42, 10, 24, 0.18); }
      .brand { color: #FFFFFF; font-size: 24px; line-height: 1.1; font-weight: 800; letter-spacing: -0.4px; }
      .body { padding: 28px 26px 10px; }
      h1 { margin: 0 0 12px; font-size: 24px; line-height: 1.25; font-weight: 800; letter-spacing: -0.5px; color: #2A0A18; }
      p { margin: 0 0 14px; font-size: 15px; line-height: 1.7; color: #5B2439; }
      .btn { display: inline-block; margin: 6px 0 4px; padding: 16px 34px; border-radius: 999px; background-color: #FF1685; background-image: linear-gradient(135deg, #FF4FA0 0%, #FF1685 55%, #D90F6F 100%); color: #FFFFFF; font-size: 16px; line-height: 1.2; font-weight: 800; text-decoration: none; box-shadow: 0 10px 24px rgba(255, 22, 133, 0.24); }
      .stores { padding: 18px 26px 26px; }
      .stores p { font-size: 13px; color: #9A6179; margin-bottom: 12px; }
      .badges { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }
      .badges img { display: block; height: 48px; width: auto; }
      .hint { font-size: 13px; color: #9A6179; }
      .copy { padding: 0 26px 22px; font-size: 11px; color: #B47A90; }
      [hidden] { display: none !important; }
`;

export const SIGO_LANDING_SCRIPT = `
      (function () {
        var PKG = '${ANDROID_PACKAGE}';
        var PLAY = '${PLAY_URL}';
        var holder = document.getElementById('sigo-target');
        var path = holder ? (holder.getAttribute('data-app-path') || '') : '';
        // Sunucunun doğruladığı ilk segmentin altına başka bir yol yazılmasın
        // diye adres çubuğu aynı segment sayısını ve güvenli karakterleri
        // taşıdığında yol oradan alınır; aksi halde sunucu değeri kalır.
        var segments = location.pathname.split('/').filter(Boolean);
        if (segments[0] === 'sigo') {
          var tail = segments.slice(1).filter(function (s) { return /^[A-Za-z0-9._~-]{1,64}$/.test(s); });
          if (tail.length === path.split('/').filter(Boolean).length) path = tail.join('/');
        }
        var query = location.search || '';
        var schemeUrl = 'sigo://' + path + query;
        var intentUrl = 'intent://' + path + query +
          '#Intent;scheme=sigo;package=' + PKG +
          ';S.browser_fallback_url=' + encodeURIComponent(PLAY) +
          ';end';
        var ua = navigator.userAgent || '';
        var isAndroid = /Android/i.test(ua);
        var isIOS = /iPhone|iPad|iPod/i.test(ua) ||
          (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        var btn = document.getElementById('open-btn');
        if (btn) btn.setAttribute('href', isAndroid ? intentUrl : schemeUrl);
        if (!isAndroid && !isIOS) {
          var hint = document.getElementById('desktop-hint');
          if (hint) hint.hidden = false;
        }
        // Android'de sayfa geldiğinde deneme yapılır; iOS universal link ile
        // uygulamayı zaten açtıysa açar, açmadıysa buton ve rozetler kalır.
        if (isAndroid) {
          setTimeout(function () { window.location.assign(intentUrl); }, 250);
        }
      })();
`;

/**
 * Sunucuda üretilen, bağımlılıksız açılış sayfası. Hedef yol JavaScript içinde
 * `location`'dan okunur (davet token'ı `?cid=` korunur); HTML'e yalnızca
 * doğrulanmış yol gömülür, böylece botlar ve `android-app://` etiketi de
 * hedefi görür.
 */
export function sigoLandingHtml(appPath) {
  const target = appPath ? `/sigo/${appPath.split('/').map(encodeURIComponent).join('/')}` : '/sigo';
  const androidApp = appPath ? `android-app://${ANDROID_PACKAGE}/https/sigochat.com${target}` : '';
  const ogTitle = appPath ? 'Open this in Sigo' : 'Sigo — live video chat and new friends';
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#FF1685">
    <meta name="robots" content="noindex, follow">
    <meta name="color-scheme" content="light only">
    <title>Open in Sigo</title>
    <link rel="canonical" href="https://sigochat.com${escapeHtml(target)}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="Sigo">
    <meta property="og:title" content="${escapeHtml(ogTitle)}">
    <meta property="og:description" content="Sigo is a free live video chat app for adults 18+.">
    <meta property="og:image" content="https://sigochat.com/assets/og-sigo.jpg">
    <meta property="og:url" content="https://sigochat.com${escapeHtml(target)}">
    <meta name="apple-itunes-app" content="app-id=6845802520, app-argument=https://sigochat.com${escapeHtml(target)}">
${androidApp ? `    <link rel="alternate" href="${escapeHtml(androidApp)}">` : ''}
    <link rel="icon" type="image/png" href="/assets/apple-touch-icon.png">
    <style>${SIGO_LANDING_STYLE}</style>
  </head>
  <body>
    <div id="sigo-target" data-app-path="${escapeHtml(appPath || '')}" hidden></div>
    <div class="wrap">
      <div class="card">
        <div class="head">
          <img src="/assets/sigo-logo-round.png" width="72" height="72" alt="Sigo">
          <div class="brand">Sigo</div>
        </div>
        <div class="body">
          <h1>Open this in the Sigo app</h1>
          <p>If Sigo does not open automatically, tap the button below.</p>
          <a class="btn" id="open-btn" href="sigo://">Open Sigo app</a>
          <p class="hint" id="desktop-hint" hidden>Open this link on the phone where Sigo is installed, or download the app below.</p>
        </div>
        <div class="stores">
          <p>Don't have Sigo yet? Download the app:</p>
          <div class="badges">
            <a href="${APP_STORE_URL}"><img src="/assets/email/app-store-badge.png" alt="Download on the App Store" height="48"></a>
            <a href="${PLAY_URL}"><img src="/assets/email/google-play-badge.png" alt="Get it on Google Play" height="48"></a>
          </div>
        </div>
        <div class="copy">Sigo is for adults 18+. &copy; 2026 LITXTECH LTD</div>
      </div>
    </div>
    <script>${SIGO_LANDING_SCRIPT}</script>
  </body>
</html>
`;
}
