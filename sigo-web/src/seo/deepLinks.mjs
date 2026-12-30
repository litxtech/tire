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

import { LANDING_COPY, RTL_LANGUAGES } from './landingCopy.mjs';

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
  // Paylaşılan hikâye bağlantıları (`/sigo/story/<kimlik>`): yol düşerse
  // açılış sayfası uygulamayı hikâyesiz (kök ekranda) çağırıyordu.
  'story',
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
const INVITE_CODE = /^invite\/([A-Za-z0-9]{4,32})$/;

const LANDING_LANG_SET = new Set(Object.keys(LANDING_COPY));
const LANDING_LANG_ALIASES = {
  tl: 'fil',
  'zh-cn': 'zh',
  'zh-tw': 'zh',
  'zh-hans': 'zh',
  'zh-hant': 'zh',
  'zh-hk': 'zh',
  'zh-sg': 'zh',
  'pt-br': 'pt',
  'pt-pt': 'pt',
  in: 'id',
};

function landingLangFromTag(tag) {
  const clean = String(tag || '').trim().toLowerCase().replace(/_/g, '-');
  if (!clean) return null;
  const base = clean.split('-')[0];
  if (LANDING_LANG_SET.has(base)) return base;
  if (LANDING_LANG_ALIASES[base]) return LANDING_LANG_ALIASES[base];
  if (LANDING_LANG_SET.has(clean)) return clean;
  return LANDING_LANG_ALIASES[clean] || null;
}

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
      .btn { display: inline-block; margin: 6px 0 10px; padding: 16px 34px; border-radius: 999px; background-color: #FF1685; background-image: linear-gradient(135deg, #FF4FA0 0%, #FF1685 55%, #D90F6F 100%); color: #FFFFFF; font-size: 16px; line-height: 1.2; font-weight: 800; text-decoration: none; box-shadow: 0 10px 24px rgba(255, 22, 133, 0.24); }
      .stores { padding: 18px 26px 26px; }
      .stores p { font-size: 13px; color: #9A6179; margin-bottom: 12px; }
      .badges { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }
      .badges img { display: block; height: 48px; width: auto; }
      .hint { font-size: 13px; line-height: 1.6; color: #9A6179; }
      .copy { padding: 0 26px 22px; font-size: 11px; color: #B47A90; }
      .section { padding: 8px 26px 6px; }
      .section h2 { margin: 14px 0 12px; font-size: 17px; line-height: 1.3; font-weight: 800; color: #2A0A18; text-align: start; }
      .steps, .rules { list-style: none; margin: 0; padding: 0; }
      .steps li { display: flex; gap: 10px; align-items: flex-start; margin: 0 0 12px; text-align: start; }
      .steps .num { flex: 0 0 24px; width: 24px; height: 24px; border-radius: 50%; background: #FFE3EF; color: #D90F6F; font-size: 13px; line-height: 24px; font-weight: 800; text-align: center; }
      .steps .st { display: block; font-size: 14px; line-height: 1.4; font-weight: 800; color: #2A0A18; }
      .steps .sd { display: block; font-size: 13px; line-height: 1.55; color: #7A4259; margin-top: 2px; }
      .rules li { position: relative; margin: 0 0 9px; padding: 0 0 0 18px; font-size: 13px; line-height: 1.6; color: #5B2439; text-align: start; }
      .rules li::before { content: ''; position: absolute; left: 2px; top: 7px; width: 6px; height: 6px; border-radius: 50%; background: #FF1685; }
      [dir="rtl"] .rules li { padding: 0 18px 0 0; }
      [dir="rtl"] .rules li::before { left: auto; right: 2px; }
      .code-box { margin: 4px 0 18px; padding: 14px 16px; border: 1px dashed #FF9CC4; border-radius: 16px; background: #FFF4F9; }
      .code-label { font-size: 12px; line-height: 1.5; font-weight: 700; color: #9A6179; margin-bottom: 6px; }
      .code-row { display: flex; align-items: center; justify-content: center; gap: 10px; flex-wrap: wrap; }
      .code-value { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 22px; line-height: 1.3; font-weight: 800; letter-spacing: 2px; color: #2A0A18; direction: ltr; unicode-bidi: isolate; }
      .copy-btn { border: 0; border-radius: 999px; padding: 8px 14px; background: #FFE3EF; color: #C40D63; font-size: 13px; line-height: 1.2; font-weight: 800; font-family: inherit; cursor: pointer; }
      .code-hint { font-size: 12px; line-height: 1.55; color: #9A6179; margin-top: 8px; }
      .note { font-size: 13px; line-height: 1.6; color: #5B2439; background: #FFF4F9; border-radius: 14px; padding: 12px 14px; margin: 4px 0 0; text-align: start; }
      .notice { font-size: 13px; line-height: 1.6; color: #9A6179; margin-top: 10px; }
      .offscreen { position: fixed; top: 0; left: 0; opacity: 0; pointer-events: none; }
      [hidden] { display: none !important; }
`;

export const SIGO_LANDING_SCRIPT = `
      (function () {
        var PKG = '${ANDROID_PACKAGE}';
        var PLAY = '${PLAY_URL}';
        var copyTimer = null;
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
        // Play rozetinin sunucudan gelen bağlantısı davet kodunu (referrer)
        // taşıyabilir; yoksa düz mağaza adresi kullanılır.
        var playLink = document.getElementById('play-link');
        var play = (playLink && playLink.getAttribute('href')) || PLAY;
        // Ajans davet bağlantısı (?ag=KOD): uygulama yüklü değilse Play yönlendirmesi
        // kodu install referrer ile taşır; uygulama ilk açılışta kodu yakalayıp bağlar.
        var agency = /[?&](?:ag|agency_code)=([A-Za-z0-9]{6,16})(?:&|$)/.exec(query);
        if (agency) {
          play = PLAY + '&referrer=' + encodeURIComponent(
            'agency_code=' + agency[1].toUpperCase() + '&utm_source=agency&utm_medium=play'
          );
          if (playLink) playLink.setAttribute('href', play);
        }
        var intentUrl = 'intent://' + path + query +
          '#Intent;scheme=sigo;package=' + PKG +
          ';S.browser_fallback_url=' + encodeURIComponent(play) +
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
        // Davet kodu kopyalama: pano API'si yoksa eski yöntem kullanılır.
        var copyBtn = document.getElementById('copy-btn');
        var codeEl = document.getElementById('invite-code');
        if (copyBtn && codeEl) {
          var showCopied = function () {
            var label = copyBtn.getAttribute('data-label') || '';
            var copied = copyBtn.getAttribute('data-copied-label') || label;
            copyBtn.textContent = copied;
            if (copyTimer) clearTimeout(copyTimer);
            copyTimer = setTimeout(function () { copyBtn.textContent = label; }, 2000);
          };
          var legacyCopy = function (text) {
            var area = document.createElement('textarea');
            area.value = text;
            area.className = 'offscreen';
            area.setAttribute('readonly', '');
            document.body.appendChild(area);
            area.select();
            try { document.execCommand('copy'); } catch (err) {}
            document.body.removeChild(area);
            showCopied();
          };
          copyBtn.addEventListener('click', function () {
            var text = (codeEl.textContent || '').trim();
            if (!text) return;
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(text).then(showCopied, function () { legacyCopy(text); });
            } else {
              legacyCopy(text);
            }
          });
        }
        // Android'de sayfa geldiğinde deneme yapılır; iOS universal link ile
        // uygulamayı zaten açtıysa açar, açmadıysa buton ve rozetler kalır.
        if (isAndroid) {
          setTimeout(function () { window.location.assign(intentUrl); }, 250);
        }
      })();
`;

/**
 * Sayfanın gösterileceği dil: `?lang=` → Accept-Language (q sırasına göre)
 * → İngilizce. Uygulama dilleriyle aynı 17 dil desteklenir.
 */
export function pickLandingLanguage(request, url) {
  const explicit = landingLangFromTag(url && url.searchParams ? url.searchParams.get('lang') : '');
  if (explicit) return explicit;
  const header = (request && request.headers && request.headers.get('accept-language')) || '';
  const ranked = [];
  header.split(',').forEach((part, index) => {
    const pieces = part.trim().split(';');
    const tag = pieces[0];
    let q = 1;
    for (const raw of pieces.slice(1)) {
      const m = /^\s*q=([0-9.]+)\s*$/.exec(raw);
      if (m) q = Number(m[1]);
    }
    if (tag && q > 0) ranked.push({ tag, q, index });
  });
  ranked.sort((a, b) => (b.q - a.q) || (a.index - b.index));
  for (const item of ranked) {
    const lang = landingLangFromTag(item.tag);
    if (lang) return lang;
  }
  return 'en';
}

function sigoLandingMarkup(appPath, lang) {
  const resolvedLang = LANDING_COPY[lang] ? lang : 'en';
  const copy = LANDING_COPY[resolvedLang];
  const target = appPath ? `/sigo/${appPath.split('/').map(encodeURIComponent).join('/')}` : '/sigo';
  const androidApp = appPath ? `android-app://${ANDROID_PACKAGE}/https/sigochat.com${target}` : '';
  const inviteMatch = INVITE_CODE.exec(appPath || '');
  const inviteCode = inviteMatch ? inviteMatch[1].toUpperCase() : '';
  const invitePath = appPath === 'invite' || (appPath || '').startsWith('invite/');
  const dir = RTL_LANGUAGES.has(resolvedLang) ? 'rtl' : 'ltr';
  const heading = inviteCode ? copy.inviteTitle : copy.openTitle;
  const playHref = inviteCode
    ? `${PLAY_URL}&referrer=${encodeURIComponent(
        `invite_code=${inviteCode}&utm_source=invite&utm_medium=play&utm_campaign=invite`,
      )}`
    : PLAY_URL;
  const schemeHref = appPath ? `sigo://${appPath}` : 'sigo://';

  let bodyHtml = '';
  let sectionsHtml = '';
  if (inviteCode) {
    bodyHtml = `
          <h1>${escapeHtml(copy.inviteTitle)}</h1>
          <p>${escapeHtml(copy.inviteBody)}</p>
          <div class="code-box">
            <div class="code-label">${escapeHtml(copy.codeLabel)}</div>
            <div class="code-row">
              <span class="code-value" id="invite-code">${escapeHtml(inviteCode)}</span>
              <button type="button" class="copy-btn" id="copy-btn" data-label="${escapeHtml(copy.copy)}" data-copied-label="${escapeHtml(copy.copied)}">${escapeHtml(copy.copy)}</button>
            </div>
            <div class="code-hint">${escapeHtml(copy.copyHint)}</div>
          </div>`;
  } else {
    bodyHtml = `
          <h1>${escapeHtml(copy.openTitle)}</h1>`;
  }
  if (inviteCode) {
    const stepsHtml = copy.stepTitles
      .map(
        (stepTitle, index) =>
          `<li><span class="num">${index + 1}</span><span><span class="st">${escapeHtml(stepTitle)}</span><span class="sd">${escapeHtml(copy.stepDescs[index])}</span></span></li>`,
      )
      .join('');
    const rulesHtml = copy.rules.map((rule) => `<li>${escapeHtml(rule)}</li>`).join('');
    sectionsHtml = `
        <div class="section">
          <h2>${escapeHtml(copy.howTitle)}</h2>
          <ol class="steps">${stepsHtml}</ol>
        </div>
        <div class="section">
          <h2>${escapeHtml(copy.rulesTitle)}</h2>
          <ul class="rules">${rulesHtml}</ul>
          <p class="note">${escapeHtml(copy.note)}</p>
        </div>`;
  }
  const invalidNotice = invitePath && !inviteCode
    ? `\n          <p class="notice">${escapeHtml(copy.invalidCode)}</p>`
    : '';

  return `<!doctype html>
<html lang="${resolvedLang}" dir="${dir}">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#FF1685">
    <meta name="robots" content="noindex, follow">
    <meta name="color-scheme" content="light only">
    <title>${escapeHtml(heading)}</title>
    <link rel="canonical" href="https://sigochat.com${escapeHtml(target)}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="Sigo">
    <meta property="og:title" content="${escapeHtml(heading)}">
    <meta property="og:description" content="Sigo is a free live video chat app for adults 18+.">
    <meta property="og:image" content="https://sigochat.com/assets/og-sigo.jpg">
    <meta property="og:url" content="https://sigochat.com${escapeHtml(target)}">
    <meta name="apple-itunes-app" content="app-id=6845802520, app-argument=https://sigochat.com${escapeHtml(target)}">
${androidApp ? `    <link rel="alternate" href="${escapeHtml(androidApp)}">\n` : ''}    <link rel="icon" type="image/png" href="/assets/apple-touch-icon.png">
    <style>${SIGO_LANDING_STYLE}</style>
  </head>
  <body>
    <div id="sigo-target" data-app-path="${escapeHtml(appPath || '')}" data-lang="${resolvedLang}" hidden></div>
    <div class="wrap">
      <div class="card">
        <div class="head">
          <img src="/assets/sigo-logo-round.png" width="72" height="72" alt="Sigo">
          <div class="brand">Sigo</div>
        </div>
        <div class="body">${bodyHtml}${invalidNotice}
          <a class="btn" id="open-btn" href="${escapeHtml(schemeHref)}">${escapeHtml(copy.openApp)}</a>
          <p class="hint">${escapeHtml(copy.openHint)}</p>
          <p class="hint" id="desktop-hint" hidden>${escapeHtml(copy.desktopHint)}</p>
        </div>${sectionsHtml}
        <div class="stores">
          <p>${escapeHtml(copy.noApp)}</p>
          <div class="badges">
            <a href="${APP_STORE_URL}"><img src="/assets/email/app-store-badge.png" alt="${escapeHtml(copy.appStore)}" height="48"></a>
            <a href="${escapeHtml(playHref)}" id="play-link"><img src="/assets/email/google-play-badge.png" alt="${escapeHtml(copy.googlePlay)}" height="48"></a>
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

/**
 * Sunucuda üretilen, bağımlılıksız açılış sayfası. Hedef yol JavaScript içinde
 * `location`'dan okunur (davet token'ı `?cid=` korunur); HTML'e yalnızca
 * doğrulanmış yol gömülür, böylece botlar ve `android-app://` etiketi de
 * hedefi görür. Metinler istek diline göre (17 dil) sunucuda yazılır.
 */
export function sigoLandingHtml(appPath, lang = 'en') {
  return sigoLandingMarkup(appPath, lang);
}
