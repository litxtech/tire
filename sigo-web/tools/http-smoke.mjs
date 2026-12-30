// HTTP smoke test against a running Worker (local dev or production).
// Usage: node tools/http-smoke.mjs [baseUrl]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { ASSET_VERSION } from '../src/seo/config.mjs';
import { refundPolicyPathFor } from '../src/seo/refund-policy-copy.mjs';

const base = (process.argv[2] || 'https://sigochat.com').replace(/\/$/, '');
let checks = 0;

function ok(condition, message) {
  checks += 1;
  assert.ok(condition, message);
}

async function get(path, init = {}) {
  const response = await fetch(`${base}${path}`, { redirect: 'manual', ...init });
  const text = await response.text();
  return { response, text, status: response.status, headers: response.headers };
}

function sha256Base64(text) {
  return createHash('sha256').update(text, 'utf8').digest('base64');
}

function jsonLdOf(html) {
  const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  ok(match, 'inline JSON-LD script exists');
  return JSON.parse(match[1]);
}

// ---------------------------------------------------------------- redirects
{
  const { status, headers } = await get('/');
  ok([301, 308].includes(status), `root redirects (${status})`);
  ok((headers.get('location') || '').endsWith('/en/'), `root redirects to /en/ (${headers.get('location')})`);

  const noSlash = await get('/en/features');
  ok([301, 308].includes(noSlash.status), 'missing trailing slash redirects');
  ok((noSlash.headers.get('location') || '').endsWith('/en/features/'), 'redirect adds trailing slash');

  for (const [path, target] of [
    ['/en/world-clock/united-states/', '/en/world-clock/'],
    ['/tr/dunya-saati/united-states/', '/tr/dunya-saati/'],
    ['/es/reloj-mundial/argentina/', '/es/reloj-mundial/'],
    ['/en/philippines/manila/ermita/', '/en/philippines/manila/'],
    ['/en/philippines/manila/ermita/padre-faura/', '/en/philippines/manila/'],
    ['/tr/turkiye/istanbul/kadikoy/', '/tr/turkiye/istanbul/'],
    ['/tr/turkiye/istanbul/gece-sohbeti/', '/tr/turkiye/istanbul/'],
    ['/fr/senegal/dakar/chat-nocturne/', '/fr/senegal/dakar/'],
    ['/pt/brasil/belo-horizonte/pampulha/videochamada/', '/pt/brasil/belo-horizonte/'],
    ['/tr/turkiye/trabzon/ortahisar/degirmendere/', '/tr/turkiye/trabzon/'],
    // Pruned identity city pages (crawl-budget scope) and the retired English
    // clone application locales must answer 301 to a live page, never 404.
    ['/tr/kadinlarla-sohbet/turkiye/mersin/', '/tr/kadinlarla-sohbet/turkiye/'],
    ['/en/chat-with-men/united-states/miami/', '/en/chat-with-men/united-states/'],
    ['/fr/candidature/agency/', '/en/apply/agency/'],
    ['/de/bewerbung/creator/', '/en/apply/creator/'],
    ['/ja/apply/creator-agency/', '/en/apply/creator-agency/'],
  ]) {
    const legacy = await get(path);
    ok(legacy.status === 301, `${path} legacy redirect 301 (${legacy.status})`);
    ok((legacy.headers.get('location') || '').endsWith(target), `${path} redirects to ${target} (${legacy.headers.get('location')})`);
  }
}

// ---------------------------------------------------------------- social sso
{
  const authorize =
    "https://jcgrzizdcnelaitenczl.supabase.co/auth/v1/authorize?provider=x&redirect_to=sigo%3A%2F%2Fauth%2Fcallback";
  const { status, headers } = await get(`/auth/start?to=${encodeURIComponent(authorize)}`);
  ok(status === 302, `sso start redirects (${status})`);
  ok(headers.get("location") === authorize, "sso start forwards to supabase authorize");

  const foreign = await get(
    `/auth/start?to=${encodeURIComponent("https://evil.example/auth/v1/authorize?provider=x")}`,
  );
  ok(foreign.status === 404, "sso start rejects foreign hosts");

  const missing = await get("/auth/start");
  ok(missing.status === 404, "sso start requires target");
}

// ---------------------------------------------------------------- pages
const HOME_PAGES = [
  ['/en/', 'en', 'ltr'],
  ['/tr/', 'tr', 'ltr'],
  ['/ar/', 'ar', 'rtl'],
  ['/fa/', 'fa', 'rtl'],
  ['/ja/', 'ja', 'ltr'],
];
for (const [path, code, dir] of HOME_PAGES) {
  const { status, text, headers } = await get(path);
  ok(status === 200, `${path} returns 200 (${status})`);
  const htmlTag = text.match(/<html[^>]*>/)?.[0] || '';
  ok(htmlTag.includes(`lang="${code}"`), `${path} html lang`);
  ok(htmlTag.includes(`dir="${dir}"`), `${path} dir ${dir}`);
  ok(
    text.includes(`<link rel="canonical" href="https://sigochat.com${path}">`),
    `${path} canonical`,
  );
  ok((text.match(/<h1[\s>]/g) || []).length === 1, `${path} single h1`);
  ok((text.match(/rel="alternate" hreflang=/g) || []).length === 18, `${path} 17 hreflangs + x-default`);
  ok(text.includes('hreflang="x-default"'), `${path} x-default`);
  ok(text.includes('https://apps.apple.com/app/sigo-video-call/id6845802520'), `${path} App Store link`);
  ok(text.includes('https://play.google.com/store/apps/details?id=com.sigo.litxtech'), `${path} Play link`);
  ok((headers.get('content-language') || '').startsWith(code), `${path} Content-Language`);
  ok((headers.get('content-security-policy') || '').includes("default-src 'self'"), `${path} CSP`);
  // GA4 posts hits to analytics.google.com, www.google.com and doubleclick; if a
  // host drops out of connect-src every page_view is silently blocked by the CSP.
  for (const host of [
    'https://www.google-analytics.com',
    'https://analytics.google.com',
    'https://*.analytics.google.com',
    'https://www.google.com',
    'https://stats.g.doubleclick.net',
  ]) {
    ok((headers.get('content-security-policy') || '').includes(host), `${path} CSP allows ${host}`);
  }
  ok(!/aggregateRating/.test(text), `${path} no fake ratings`);
  ok(text.includes('id="coins"'), `${path} coin packages section present`);
  ok((text.match(/class="coin-card/g) || []).length === 6, `${path} six coin package cards`);
  ok(text.includes('class="coin-note"'), `${path} coin note present`);
  ok(text.includes(`href="${refundPolicyPathFor(code)}"`), `${path} coin note refund link`);
  const schema = jsonLdOf(text);
  const types = schema['@graph'].flatMap((node) => node['@type']);
  for (const type of ['Organization', 'WebSite', 'WebPage', 'FAQPage']) {
    ok(types.includes(type), `${path} ${type} schema`);
  }
}

// ---------------------------------------------------------------- content types
const contentPages = [
  ['/en/features/', 'WebPage'],
  ['/tr/turkiye/', 'WebPage', 'FAQPage'],
  ['/es/espana/', 'WebPage', 'FAQPage'],
  ['/fil/pilipinas/', 'WebPage', 'FAQPage'],
  ['/en/philippines/', 'WebPage', 'FAQPage'],
  ['/ar/saudi-arabia/', 'WebPage', 'FAQPage'],
  ['/ar/qatar/', 'WebPage', 'FAQPage'],
  ['/ar/uae/', 'WebPage', 'FAQPage'],
  ['/ar/bahrain/', 'WebPage', 'FAQPage'],
  ['/ar/oman/', 'WebPage', 'FAQPage'],
  ['/en/night-chat/', 'WebPage', 'FAQPage'],
  ['/es/chat-nocturno/', 'WebPage', 'FAQPage'],
  ['/ar/dardasha-layliya/', 'WebPage', 'FAQPage'],
  ['/fil/chat-sa-gabi/', 'WebPage', 'FAQPage'],
  ['/pt/chat-noturno/', 'WebPage', 'FAQPage'],
  ['/en/video-chat/', 'WebPage', 'FAQPage'],
  ['/es/videollamada/', 'WebPage', 'FAQPage'],
  ['/en/blog/', 'WebPage'],
  ['/en/blog/how-to-send-a-first-message/', 'BlogPosting', 'BreadcrumbList'],
  ['/en/blog/language-exchange-chat-tips/', 'BlogPosting', 'BreadcrumbList'],
  ['/tr/rehberler/dil-degisimi-sohbeti-nasil-yapilir/', 'BlogPosting', 'BreadcrumbList'],
  ['/es/guias/consentimiento-y-limites-en-chat-privado/', 'BlogPosting', 'BreadcrumbList'],
  ['/ar/mudawana/kayfa-tursil-awwal-risala/', 'BlogPosting', 'BreadcrumbList'],
  ['/fil/mga-gabay/paano-magsimula-ng-unang-mensabe/', 'BlogPosting', 'BreadcrumbList'],
  ['/pt/guias/como-enviar-a-primeira-mensagem/', 'BlogPosting', 'BreadcrumbList'],
  ['/hi/blog/pehla-message-kaise-bhejein/', 'BlogPosting', 'BreadcrumbList'],
  ['/tr/rehberler/turkiye-ulke-rehberi/', 'BlogPosting', 'BreadcrumbList'],
  ['/ar/mudawana/saudi-arabia-dalil-al-balad/', 'BlogPosting', 'BreadcrumbList'],
  ['/en/new-app/', 'WebPage', 'FAQPage'],
  ['/tr/yeni-uygulama/', 'WebPage', 'FAQPage'],
  ['/es/app-nueva/', 'WebPage', 'FAQPage'],
  ['/ar/app-jadid/', 'WebPage', 'FAQPage'],
  ['/fil/bagong-app/', 'WebPage', 'FAQPage'],
  ['/pt/app-novo/', 'WebPage', 'FAQPage'],
  ['/en/flirt-chat/', 'WebPage', 'FAQPage'],
  ['/tr/flort-sohbeti/', 'WebPage', 'FAQPage'],
  ['/es/chat-de-flirteo/', 'WebPage', 'FAQPage'],
  ['/ar/dardasha-ghazal/', 'WebPage', 'FAQPage'],
  ['/fil/flirty-chat/', 'WebPage', 'FAQPage'],
  ['/pt/chat-de-flerte/', 'WebPage', 'FAQPage'],
  ['/hi/flirt-chat/', 'WebPage', 'FAQPage'],
  ['/id/chat-flirty/', 'WebPage', 'FAQPage'],
  ['/fr/chat-flirt/', 'WebPage', 'FAQPage'],
  ['/de/flirtchat/', 'WebPage', 'FAQPage'],
  ['/en/intimate-chat/', 'WebPage', 'FAQPage'],
  ['/tr/gizli-sohbet/', 'WebPage', 'FAQPage'],
  ['/es/chat-intimo/', 'WebPage', 'FAQPage'],
  ['/ar/dardasha-hamimiya/', 'WebPage', 'FAQPage'],
  ['/fil/intimate-chat/', 'WebPage', 'FAQPage'],
  ['/pt/chat-intimo/', 'WebPage', 'FAQPage'],
  ['/ar/egypt/', 'WebPage', 'FAQPage'],
  ['/ar/morocco/', 'WebPage', 'FAQPage'],
  ['/pt/brasil/', 'WebPage', 'FAQPage'],
  ['/hi/india/', 'WebPage', 'FAQPage'],
  ['/tr/turkiye/istanbul/', 'WebPage', 'FAQPage'],
  ['/tr/turkiye/eskisehir/', 'WebPage', 'FAQPage'],
  ['/es/espana/madrid/', 'WebPage', 'FAQPage'],
  ['/es/venezuela/caracas/', 'WebPage', 'FAQPage'],
  ['/es/colombia/bogota/', 'WebPage', 'FAQPage'],
  ['/en/philippines/manila/', 'WebPage', 'FAQPage'],
  ['/fil/pilipinas/manila/', 'WebPage', 'FAQPage'],
  ['/ar/saudi-arabia/riyadh/', 'WebPage', 'FAQPage'],
  ['/ar/egypt/cairo/', 'WebPage', 'FAQPage'],
  ['/ar/morocco/casablanca/', 'WebPage', 'FAQPage'],
  ['/pt/brasil/sao-paulo/', 'WebPage', 'FAQPage'],
  ['/hi/india/mumbai/', 'WebPage', 'FAQPage'],
  ['/hi/india/chennai/', 'WebPage', 'FAQPage'],
  ['/en/philippines/cagayan-de-oro/', 'WebPage', 'FAQPage'],
  ['/ar/uae/fujairah/', 'WebPage', 'FAQPage'],
  ['/en/sigo-chat/', 'WebPage', 'FAQPage'],
  // Bare-brand hub and the two footer anchors that feed it.
  ['/en/sigo/', 'WebPage', 'FAQPage'],
  ['/tr/sigo/', 'WebPage', 'FAQPage'],
  ['/ja/sigo/', 'WebPage', 'FAQPage'],
  ['/tr/sigo-mu-sugo-mu/', 'WebPage', 'FAQPage'],
  ['/es/alternativa-a-sugo/', 'WebPage', 'FAQPage'],
  ['/ar/badil-sugo/', 'WebPage', 'FAQPage'],
  ['/fil/sugo-alternatibo/', 'WebPage', 'FAQPage'],
  ['/pt/sigo-ou-sugo/', 'WebPage', 'FAQPage'],
  ['/hi/sigo-ya-sugo/', 'WebPage', 'FAQPage'],
  ['/en/blog/what-is-sigo-chat-app/', 'BlogPosting', 'BreadcrumbList'],
  ['/tr/rehberler/sigo-ve-sugo-farki/', 'BlogPosting', 'BreadcrumbList'],
  ['/es/guias/que-es-sigo-chat/', 'BlogPosting', 'BreadcrumbList'],
  ['/ar/mudawana/ma-huwa-sigo-chat/', 'BlogPosting', 'BreadcrumbList'],
  ['/fil/mga-gabay/ano-ang-sigo-chat/', 'BlogPosting', 'BreadcrumbList'],
  ['/pt/guias/diferenca-entre-sigo-e-sugo/', 'BlogPosting', 'BreadcrumbList'],
  ['/hi/blog/sigo-chat-kya-hai/', 'BlogPosting', 'BreadcrumbList'],
  ['/en/blog/sigo-chat-guide-private-messaging/', 'BlogPosting', 'BreadcrumbList'],
  ['/en/blog/online-chat-guide-keep-conversation-going/', 'BlogPosting', 'BreadcrumbList'],
  ['/tr/rehberler/sigo-chat-kullanimi-rehberi/', 'BlogPosting', 'BreadcrumbList'],
  ['/fr/guides/', 'WebPage'],
  ['/fr/guides/quest-ce-que-sigo-chat/', 'BlogPosting', 'BreadcrumbList'],
  ['/de/ratgeber/was-ist-sigo-chat/', 'BlogPosting', 'BreadcrumbList'],
  ['/ru/blog/chto-takoe-sigo-chat/', 'BlogPosting', 'BreadcrumbList'],
  ['/id/panduan/apa-itu-sigo-chat/', 'BlogPosting', 'BreadcrumbList'],
  ['/th/blog/sigo-chat-khuen-arai/', 'BlogPosting', 'BreadcrumbList'],
  ['/ja/blog/sigo-chat-towa/', 'BlogPosting', 'BreadcrumbList'],
  ['/ko/blog/sigo-chat-neun-mueot/', 'BlogPosting', 'BreadcrumbList'],
  ['/zh/blog/sigo-chat-shi-shenme/', 'BlogPosting', 'BreadcrumbList'],
  ['/ms/panduan/apa-itu-sigo-chat/', 'BlogPosting', 'BreadcrumbList'],
  ['/fa/blog/sigo-chat-chist/', 'BlogPosting', 'BreadcrumbList'],
  ['/de/deutschland/', 'WebPage', 'FAQPage'],
  ['/de/online-chat/', 'WebPage', 'FAQPage'],
  ['/de/private-nachrichten/', 'WebPage', 'FAQPage'],
  ['/de/deutschland/berlin/', 'WebPage', 'FAQPage'],
  ['/fr/france/', 'WebPage', 'FAQPage'],
  ['/fr/chat-en-ligne/', 'WebPage', 'FAQPage'],
  ['/fr/france/paris/', 'WebPage', 'FAQPage'],
  ['/ru/rossiya/', 'WebPage', 'FAQPage'],
  ['/ru/onlayn-chat/', 'WebPage', 'FAQPage'],
  ['/ru/rossiya/moskva/', 'WebPage', 'FAQPage'],
  ['/id/indonesia/', 'WebPage', 'FAQPage'],
  ['/id/obrolan-online/', 'WebPage', 'FAQPage'],
  ['/id/indonesia/jakarta/', 'WebPage', 'FAQPage'],
  ['/th/thailand/', 'WebPage', 'FAQPage'],
  ['/th/chat-online/', 'WebPage', 'FAQPage'],
  ['/th/thailand/bangkok/', 'WebPage', 'FAQPage'],
  ['/ja/japan/', 'WebPage', 'FAQPage'],
  ['/ja/online-chat/', 'WebPage', 'FAQPage'],
  ['/ja/japan/tokyo/', 'WebPage', 'FAQPage'],
  ['/ko/south-korea/', 'WebPage', 'FAQPage'],
  ['/ko/private-message/', 'WebPage', 'FAQPage'],
  ['/ko/south-korea/seoul/', 'WebPage', 'FAQPage'],
  ['/zh/zhongguo/', 'WebPage', 'FAQPage'],
  ['/zh/zaixian-liaotian/', 'WebPage', 'FAQPage'],
  ['/zh/zhongguo/beijing/', 'WebPage', 'FAQPage'],
  ['/ms/malaysia/', 'WebPage', 'FAQPage'],
  ['/ms/sembang-online/', 'WebPage', 'FAQPage'],
  ['/ms/malaysia/kuala-lumpur/', 'WebPage', 'FAQPage'],
  ['/fa/iran/', 'WebPage', 'FAQPage'],
  ['/fa/chat-online/', 'WebPage', 'FAQPage'],
  ['/fa/iran/tehran/', 'WebPage', 'FAQPage'],
  ['/en/united-states/', 'WebPage', 'FAQPage'],
  ['/en/united-states/new-york/', 'WebPage', 'FAQPage'],
  ['/en/blog/united-states-country-guide/', 'BlogPosting', 'BreadcrumbList'],
  ['/es/mexico/', 'WebPage', 'FAQPage'],
  ['/es/mexico/ciudad-de-mexico/', 'WebPage', 'FAQPage'],
  ['/fr/belgique/', 'WebPage', 'FAQPage'],
  ['/de/oesterreich/', 'WebPage', 'FAQPage'],
  ['/ru/kazakhstan/', 'WebPage', 'FAQPage'],
  ['/ar/jordan/', 'WebPage', 'FAQPage'],
  ['/pt/portugal/', 'WebPage', 'FAQPage'],
  ['/zh/taiwan/', 'WebPage', 'FAQPage'],
  ['/ms/brunei/', 'WebPage', 'FAQPage'],
  ['/fa/afghanistan/', 'WebPage', 'FAQPage'],
  ['/en/agency-program/', 'WebPage', 'FAQPage'],
  ['/en/earn-money/', 'WebPage', 'FAQPage'],
  ['/tr/para-kazan/', 'WebPage', 'FAQPage'],
  ['/es/ganar-dinero/', 'WebPage', 'FAQPage'],
  ['/ar/kasb-almal/', 'WebPage', 'FAQPage'],
  ['/fil/kumita-ng-pera/', 'WebPage', 'FAQPage'],
  ['/pt/ganhar-dinheiro/', 'WebPage', 'FAQPage'],
  ['/fr/programme-agences/', 'WebPage', 'FAQPage'],
  ['/fr/gagner-de-largent/', 'WebPage', 'FAQPage'],
  ['/de/agenturprogramm/', 'WebPage', 'FAQPage'],
  ['/de/geld-verdienen/', 'WebPage', 'FAQPage'],
  ['/ru/agentskaya-programma/', 'WebPage', 'FAQPage'],
  ['/ru/zarabotok/', 'WebPage', 'FAQPage'],
  ['/hi/agency-program/', 'WebPage', 'FAQPage'],
  ['/hi/paisa-kamaye/', 'WebPage', 'FAQPage'],
  ['/id/program-agensi/', 'WebPage', 'FAQPage'],
  ['/id/cari-uang/', 'WebPage', 'FAQPage'],
  ['/th/program-agnet/', 'WebPage', 'FAQPage'],
  ['/th/hai-ngoen/', 'WebPage', 'FAQPage'],
  ['/ja/agency-program/', 'WebPage', 'FAQPage'],
  ['/ja/kasegu/', 'WebPage', 'FAQPage'],
  ['/ko/agency-peurogeuraem/', 'WebPage', 'FAQPage'],
  ['/ko/don-beolgi/', 'WebPage', 'FAQPage'],
  ['/zh/dailishang-jihua/', 'WebPage', 'FAQPage'],
  ['/zh/zhuanqian/', 'WebPage', 'FAQPage'],
  ['/ms/program-agensi/', 'WebPage', 'FAQPage'],
  ['/ms/jana-wang/', 'WebPage', 'FAQPage'],
  ['/fa/barnameh-agence/', 'WebPage', 'FAQPage'],
  ['/fa/kasb-daramad/', 'WebPage', 'FAQPage'],
  ['/en/invite-friends-earn/', 'WebPage', 'FAQPage'],
  ['/tr/arkadasini-davet-et-para-kazan/', 'WebPage', 'FAQPage'],
  ['/en/blog/video-call-guide-chat-to-safe-call/', 'BlogPosting', 'BreadcrumbList'],
  ['/en/blog/agency-earn-guide-invite-friends-and-grow-with-sigo/', 'BlogPosting', 'BreadcrumbList'],
  ['/tr/rehberler/ajans-ve-para-kazanma-rehberi-arkadasini-davet-et/', 'BlogPosting', 'BreadcrumbList'],
  ['/zh/blog/dailishang-zhuanqian-zhinan-yaoqing-haoyou-sigo/', 'BlogPosting', 'BreadcrumbList'],
  ['/fr/chat-nocturne/', 'WebPage', 'FAQPage'],
  ['/de/nachtchat/', 'WebPage', 'FAQPage'],
  ['/ja/yakan-chatto/', 'WebPage', 'FAQPage'],
  ['/fr/sigo-chat/', 'WebPage', 'FAQPage'],
  ['/de/sigo-oder-sugo/', 'WebPage', 'FAQPage'],
  ['/ja/sugo-no-daitai/', 'WebPage', 'FAQPage'],
  ['/tr/bigo-live-alternatifi/', 'WebPage', 'FAQPage'],
  ['/es/omegle-alternativa/', 'WebPage', 'FAQPage'],
  ['/ja/bigo-live-no-daitai/', 'WebPage', 'FAQPage'],
  ['/en/bigo-live-alternative/', 'WebPage', 'FAQPage'],
  ['/tr/rehberler/sigo-coin-cuzdan-banka-odeme-sistemi/', 'BlogPosting', 'BreadcrumbList'],
  ['/fr/guides/pieces-sigo-portefeuille-paiements-comment-ca-marche/', 'BlogPosting', 'BreadcrumbList'],
  ['/ja/blog/sigo-coin-wallet-to-shiharai-no-shikumi/', 'BlogPosting', 'BreadcrumbList'],
  ['/fr/guides/difference-entre-sigo-et-sugo/', 'BlogPosting', 'BreadcrumbList'],
  ['/ja/blog/sugo-no-daitai-shisei-chatto/', 'BlogPosting', 'BreadcrumbList'],
  ['/en/blog/sigo-vs-sugo-bigo-azar-ometv-comparison/', 'BlogPosting', 'BreadcrumbList'],
  ['/tr/rehberler/sigo-sugo-bigo-azar-ometv-karsilastirma/', 'BlogPosting', 'BreadcrumbList'],
  ['/ja/blog/sigo-sugo-bigo-azar-ometv-hikaku/', 'BlogPosting', 'BreadcrumbList'],
  ['/en/best-video-chat-apps/', 'WebPage', 'FAQPage'],
  ['/tr/en-iyi-goruntulu-sohbet-uygulamalari/', 'WebPage', 'FAQPage'],
  ['/es/mejores-apps-de-videochat/', 'WebPage', 'FAQPage'],
  ['/en/international-video-chat/', 'WebPage', 'FAQPage'],
  ['/tr/uluslararasi-goruntulu-sohbet/', 'WebPage', 'FAQPage'],
  ['/ar/dardasha-fidyv-duwaliya/', 'WebPage', 'FAQPage'],
  ['/en/talk-to-strangers-online/', 'WebPage', 'FAQPage'],
  ['/tr/yabancilarla-sohbet/', 'WebPage', 'FAQPage'],
  ['/fil/makipag-usap-sa-mga-estranghero/', 'WebPage', 'FAQPage'],
  ['/en/free-video-chat/', 'WebPage', 'FAQPage'],
  ['/tr/ucretsiz-goruntulu-sohbet/', 'WebPage', 'FAQPage'],
  ['/ja/muryo-bideo-chatto/', 'WebPage', 'FAQPage'],
  ['/en/1v1-video-call/', 'WebPage', 'FAQPage'],
  ['/tr/birebir-goruntulu-gorusme/', 'WebPage', 'FAQPage'],
  ['/es/videollamada-1v1/', 'WebPage', 'FAQPage'],
  ['/ar/mukalama-fidyu-fardiya/', 'WebPage', 'FAQPage'],
  ['/fil/1v1-video-call/', 'WebPage', 'FAQPage'],
  ['/pt/chamada-de-video-1v1/', 'WebPage', 'FAQPage'],
  ['/fr/appel-video-1v1/', 'WebPage', 'FAQPage'],
  ['/de/1v1-videoanruf/', 'WebPage', 'FAQPage'],
  ['/ru/videozvonok-1-na-1/', 'WebPage', 'FAQPage'],
  ['/hi/1v1-video-call/', 'WebPage', 'FAQPage'],
  ['/id/panggilan-video-1v1/', 'WebPage', 'FAQPage'],
  ['/th/video-call-1v1/', 'WebPage', 'FAQPage'],
  ['/ja/1v1-bideo-tsuwa/', 'WebPage', 'FAQPage'],
  ['/ko/1dae1-video-call/', 'WebPage', 'FAQPage'],
  ['/zh/1v1-shipin-tonghua/', 'WebPage', 'FAQPage'],
  ['/ms/panggilan-video-1v1/', 'WebPage', 'FAQPage'],
  ['/fa/tamas-video-1v1/', 'WebPage', 'FAQPage'],
  ['/en/voice-chat/', 'WebPage', 'FAQPage'],
  ['/tr/sesli-sohbet/', 'WebPage', 'FAQPage'],
  ['/en/chat-now/', 'WebPage', 'FAQPage'],
  ['/ja/ima-chatto/', 'WebPage', 'FAQPage'],
  ['/en/language-exchange-chat/', 'WebPage', 'FAQPage'],
  ['/de/sprachaustausch/', 'WebPage', 'FAQPage'],
  ['/en/make-friends-online/', 'WebPage', 'FAQPage'],
  ['/zh/zaixian-jiao-pengyou/', 'WebPage', 'FAQPage'],
  ['/hi/nayi-app/', 'WebPage', 'FAQPage'],
  ['/hi/online-chat/', 'WebPage', 'FAQPage'],
  ['/ja/furitto-chatto/', 'WebPage', 'FAQPage'],
  ['/zh/qinmi-liaotian/', 'WebPage', 'FAQPage'],
  ['/fa/chat-samimi/', 'WebPage', 'FAQPage'],
  ['/ms/sembang-flirt/', 'WebPage', 'FAQPage'],
  ['/en/sigo-vs-azar/', 'WebPage', 'FAQPage'],
  ['/tr/azar-mi-sigo-mu/', 'WebPage', 'FAQPage'],
  ['/ar/sigo-aw-azar/', 'WebPage', 'FAQPage'],
  ['/en/sigo-vs-ometv/', 'WebPage', 'FAQPage'],
  ['/tr/ometv-mi-sigo-mu/', 'WebPage', 'FAQPage'],
  ['/ko/sigo-vs-ometv/', 'WebPage', 'FAQPage'],
  ['/en/monkey-alternative/', 'WebPage', 'FAQPage'],
  ['/tr/monkey-alternatifi/', 'WebPage', 'FAQPage'],
  ['/en/chatspin-alternative/', 'WebPage', 'FAQPage'],
  ['/tr/chatspin-alternatifi/', 'WebPage', 'FAQPage'],
  ['/en/camsurf-alternative/', 'WebPage', 'FAQPage'],
  ['/tr/camsurf-alternatifi/', 'WebPage', 'FAQPage'],
  ['/en/shagle-alternative/', 'WebPage', 'FAQPage'],
  ['/tr/shagle-alternatifi/', 'WebPage', 'FAQPage'],
  ['/en/flingster-alternative/', 'WebPage', 'FAQPage'],
  ['/tr/flingster-alternatifi/', 'WebPage', 'FAQPage'],
  ['/en/coomeet-alternative/', 'WebPage', 'FAQPage'],
  ['/tr/coomeet-alternatifi/', 'WebPage', 'FAQPage'],
  ['/en/emerald-chat-alternative/', 'WebPage', 'FAQPage'],
  ['/tr/emerald-chat-alternatifi/', 'WebPage', 'FAQPage'],
  ['/en/holla-alternative/', 'WebPage', 'FAQPage'],
  ['/tr/holla-alternatifi/', 'WebPage', 'FAQPage'],
  ['/tr/azar-alternatifi/', 'WebPage', 'FAQPage'],
  ['/tr/ometv-alternatifi/', 'WebPage', 'FAQPage'],
  ['/tr/sugo-alternatifi/', 'WebPage', 'FAQPage'],
  ['/tr/litmatch-alternatifi/', 'WebPage', 'FAQPage'],
  ['/en/world-clock/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/tr/dunya-saati/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/es/reloj-mundial/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/ar/waqt-al-alam/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/ja/sekai-tokei/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/fr/horloge-mondiale/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/ms/waktu-dunia/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/en/sigo-coins/', 'WebPage', 'FAQPage'],
  ['/tr/sigo-coin/', 'WebPage', 'FAQPage'],
  ['/en/sigo-coin-gifts/', 'WebPage', 'FAQPage'],
  ['/en/sigo-coin-wallet/', 'WebPage', 'FAQPage'],
  ['/en/adult-video-chat/', 'WebPage', 'FAQPage'],
  ['/en/webcam-chat/', 'WebPage', 'FAQPage'],
  ['/en/safe-video-chat/', 'WebPage', 'FAQPage'],
  ['/tr/guvenli-goruntulu-sohbet/', 'WebPage', 'FAQPage'],
  ['/en/world-comes-to-sigo/', 'WebPage', 'FAQPage'],
  ['/tr/tum-dunya-sigoya-geliyor/', 'WebPage', 'FAQPage'],
  ['/tr/sigo-arkadas-ve-sohbet/', 'WebPage', 'FAQPage'],
  ['/es/el-mundo-llega-a-sigo/', 'WebPage', 'FAQPage'],
  ['/tr/turkiye/sigo-insanlari/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/tr/turkiye/sigo-arkadaslik/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/tr/turkiye/sigo-ceviri-sohbet/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/tr/turkiye/sigo-coin-bilgileri/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/en/united-states/sigo-people-chat/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/ja/japan/sigo-coin-annai/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/en/how-to-use-sigo/', 'WebPage', 'FAQPage', 'HowTo'],
  ['/en/how-to-start-a-call-on-sigo/', 'WebPage', 'FAQPage', 'HowTo'],
  ['/en/how-to-buy-sigo-coins/', 'WebPage', 'FAQPage', 'HowTo'],
  ['/tr/sigo-nasil-kullanilir/', 'WebPage', 'FAQPage', 'HowTo'],
  ['/tr/sigoda-sohbet-cevirisi-nasil-kullanilir/', 'WebPage', 'FAQPage', 'HowTo'],
  ['/en/safety-center/', 'WebPage', 'FAQPage'],
  ['/en/sigo-wiki/', 'WebPage', 'FAQPage'],
  ['/tr/guvenlik-merkezi/', 'WebPage', 'FAQPage'],
  ['/es/centro-de-seguridad/', 'WebPage', 'FAQPage'],
  ['/ar/markaz-al-aman/', 'WebPage', 'FAQPage'],
  ['/ja/sigo-wiki/', 'WebPage', 'FAQPage'],
  ['/ms/cara-menggunakan-sigo/', 'WebPage', 'FAQPage', 'HowTo'],
  ['/fa/markaz-amaniat/', 'WebPage', 'FAQPage'],
  ['/tr/erkeklerle-sohbet/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/tr/erkeklerle-sohbet/turkiye/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/tr/erkeklerle-sohbet/turkiye/istanbul/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/en/gay-chat/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/en/chat-with-women/united-states/new-york/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/ar/dardasha-maa-al-rijal/saudi-arabia/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/ja/gei-chatto/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/en/gay-friends-worldwide-chat/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/en/lesbian-friends-worldwide-chat/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/tr/gay-arkadas-bul/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/tr/lezbiyen-arkadas-bul/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/ja/gei-tomodachi-chatto/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/ar/asdiqa-mithli-al-jins/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/es/chat-gay-lesbico-espana/', 'WebPage', 'FAQPage', 'BreadcrumbList', 'HowTo'],
  ['/es/amistad-gay-lesbica-mexico/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/pt/chat-gay-lesbico-brasil/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/pt/chat-gay-lesbico-portugal/', 'WebPage', 'FAQPage', 'BreadcrumbList', 'HowTo'],
  ['/fr/rencontres-gay-lesbiennes-france/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/de/gay-lesben-chat-deutschland/', 'WebPage', 'FAQPage', 'BreadcrumbList', 'HowTo'],
  ['/en/gay-lesbian-chat-usa/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/en/gay-lesbian-chat-uk/', 'WebPage', 'FAQPage', 'BreadcrumbList', 'HowTo'],
  ['/en/gay-lesbian-chat-canada/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/en/gay-lesbian-chat-australia/', 'WebPage', 'FAQPage', 'BreadcrumbList', 'HowTo'],
  ['/th/chat-gay-lesbian-thailand/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/fil/kaibigang-gay-lesbian-pilipinas/', 'WebPage', 'FAQPage', 'BreadcrumbList', 'HowTo'],
  ['/es/chat-gay-lesbico-argentina/', 'WebPage', 'FAQPage', 'BreadcrumbList', 'HowTo'],
  ['/es/chat-gay-lesbico-colombia/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/es/chat-gay-lesbico-chile/', 'WebPage', 'FAQPage', 'BreadcrumbList', 'HowTo'],
  ['/es/chat-gay-lesbico-uruguay/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/fr/rencontres-gay-lesbiennes-belgique/', 'WebPage', 'FAQPage', 'BreadcrumbList', 'HowTo'],
  ['/de/gay-lesben-chat-schweiz/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/de/gay-lesben-chat-oesterreich/', 'WebPage', 'FAQPage', 'BreadcrumbList', 'HowTo'],
  ['/en/gay-lesbian-chat-netherlands/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/en/gay-lesbian-chat-ireland/', 'WebPage', 'FAQPage', 'BreadcrumbList', 'HowTo'],
  ['/en/gay-lesbian-chat-new-zealand/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  // Global Agency & Partner Ecosystem (hub + four tracks × en/tr/es).
  ['/en/global-partners/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/en/global-partners/become-a-host/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/en/global-partners/become-an-agency/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/en/global-partners/country-manager/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/en/global-partners/business-partners/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/tr/kuresel-partnerler/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/tr/kuresel-partnerler/yayinci-ol/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/tr/kuresel-partnerler/ajans-ol/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/tr/kuresel-partnerler/ulke-muduru/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/tr/kuresel-partnerler/yatirimci-ortaklar/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/es/socios-globales/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/es/socios-globales/hazte-anfitrion/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/es/socios-globales/hazte-agencia/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/es/socios-globales/director-de-pais/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
  ['/es/socios-globales/socios-inversores/', 'WebPage', 'FAQPage', 'BreadcrumbList'],
];
// Gay and lesbian worldwide friend guides expose quick facts, four prose
// blocks, FAQs and contextual links to the identity hub and sibling guide.
for (const path of ['/en/gay-friends-worldwide-chat/', '/tr/lezbiyen-arkadas-bul/']) {
  const { text } = await get(path);
  ok(text.includes('class="hero-note guide-facts"'), `${path} guide quick facts`);
  ok((text.match(/class="prose-block"/g) || []).length === 4, `${path} guide sections`);
  ok((text.match(/<details/g) || []).length >= 5, `${path} guide FAQs`);
}
{
  const enGay = await get('/en/gay-friends-worldwide-chat/');
  ok(enGay.text.includes('href="/en/gay-chat/"'), 'English gay guide links gay hub');
  ok(enGay.text.includes('href="/en/lesbian-friends-worldwide-chat/"'), 'English gay guide links sibling guide');
  const trHub = await get('/tr/lezbiyen-sohbet/');
  ok(trHub.text.includes('href="/tr/lezbiyen-arkadas-bul/"'), 'Turkish lesbian hub links worldwide guide');
}
// Country-specific gay/lesbian guides are distinct pages with local copy,
// quick facts, prose, FAQs, safety links and reciprocal identity links.
for (const path of ['/es/chat-gay-lesbico-espana/', '/pt/chat-gay-lesbico-brasil/', '/en/gay-lesbian-chat-usa/', '/th/chat-gay-lesbian-thailand/', '/fil/kaibigang-gay-lesbian-pilipinas/', '/es/chat-gay-lesbico-argentina/', '/fr/rencontres-gay-lesbiennes-belgique/', '/de/gay-lesben-chat-schweiz/', '/en/gay-lesbian-chat-netherlands/', '/en/gay-lesbian-chat-new-zealand/']) {
  const { text } = await get(path);
  ok(text.includes('class="hero-note guide-facts"'), `${path} country guide quick facts`);
  ok(text.includes('class="wrap prose"'), `${path} country guide prose`);
  ok((text.match(/class="prose-block"/g) || []).length >= 4, `${path} country guide sections`);
  ok((text.match(/<details/g) || []).length >= 4, `${path} country guide FAQs`);
  ok(text.includes('href="/legal/privacy"') && text.includes('href="/legal/child-safety"'), `${path} country guide safety links`);
}
{
  const esGuide = await get('/es/chat-gay-lesbico-espana/');
  ok(esGuide.text.includes('href="/es/chat-gay/espana/"'), 'Spain guide links gay identity country page');
  ok(esGuide.text.includes('href="/es/chat-lesbico/espana/"'), 'Spain guide links lesbian identity country page');
  ok(esGuide.text.includes('class="steps guide-steps"'), 'Spain guide has steps section');
  const usGuide = await get('/en/gay-lesbian-chat-usa/');
  ok(usGuide.text.includes('class="check-list guide-checklist"'), 'USA guide has checklist');
  ok((usGuide.text.match(/class="prose-block"/g) || []).length === 5, 'USA guide has five prose blocks');
  const esHub = await get('/es/chat-gay/');
  ok(esHub.text.includes('href="/es/chat-gay-lesbico-espana/"'), 'Spanish gay hub links Spain guide');
  ok(esHub.text.includes('href="/es/amistad-gay-lesbica-mexico/"'), 'Spanish gay hub links Mexico guide');
  const esCountry = await get('/es/chat-gay/espana/');
  ok(esCountry.text.includes('href="/es/chat-gay-lesbico-espana/"'), 'Spain gay identity country page links Spain guide');
  const arGuide = await get('/es/chat-gay-lesbico-argentina/');
  ok(arGuide.text.includes('href="/es/chat-gay/argentina/"'), 'Argentina guide links gay identity country page');
  ok(arGuide.text.includes('class="steps guide-steps"'), 'Argentina guide has steps section');
  const nlGuide = await get('/en/gay-lesbian-chat-netherlands/');
  ok(nlGuide.text.includes('class="check-list guide-checklist"'), 'Netherlands guide has checklist');
  const enWorld = await get('/en/gay-friends-worldwide-chat/');
  ok(enWorld.text.includes('href="/en/gay-lesbian-chat-netherlands/"'), 'worldwide guide links country guides in same language');
  ok(enWorld.text.includes('href="/en/gay-lesbian-chat-new-zealand/"'), 'worldwide guide links New Zealand guide');
}
// Identity pages additionally expose quick facts, prose sections and FAQ markup.
for (const [path, sections] of [['/tr/erkeklerle-sohbet/turkiye/istanbul/', 4], ['/en/gay-chat/', 3]]) {
  const { text } = await get(path);
  ok(text.includes('class="hero-note guide-facts"'), `${path} identity quick facts`);
  ok(text.includes('class="wrap prose"'), `${path} identity prose`);
  ok((text.match(/class="prose-block"/g) || []).length === sections, `${path} identity sections`);
}
{
  const restricted = await get('/ar/dardasha-mithli-al-jins/saudi-arabia/');
  ok(restricted.status === 404, `restricted identity geo page returns 404 (${restricted.status})`);
  const hub = await get('/ar/dardasha-mithli-al-jins/');
  ok(hub.status === 200, 'restricted identity global hub still returns 200');
}
for (const [path, ...types] of contentPages) {
  const { status, text } = await get(path);
  ok(status === 200, `${path} returns 200 (${status})`);
  const schema = jsonLdOf(text);
  // `@type` may be a string or an array (the partner hub is WebPage + CollectionPage).
  const found = schema['@graph'].flatMap((node) => node['@type']);
  for (const type of types) ok(found.includes(type), `${path} ${type} schema`);
  ok(!/undefined|\[object Object\]|NaN/.test(text), `${path} renders no undefined`);
  ok(text.includes('class="section section--tight app-showcase"'), `${path} shows app showcase`);
  ok(text.includes('https://apps.apple.com/app/sigo-video-call/id6845802520'), `${path} App Store button`);
  ok(text.includes('https://play.google.com/store/apps/details?id=com.sigo.litxtech'), `${path} Google Play button`);
  ok(text.includes('class="store-status"'), `${path} store status`);
  ok(text.includes('property="og:image:alt"'), `${path} og:image:alt`);
}

// Türkiye country page carries its dedicated WebP visual, Turkish SEO caption
// and matching Open Graph, Twitter and structured-data image metadata.
{
  const turkey = await get('/tr/turkiye/');
  ok(turkey.status === 200, `/tr/turkiye/ returns 200 (${turkey.status})`);
  const text = turkey.text;
  ok(text.includes('<figure class="country-figure">'), '/tr/turkiye/ shows Türkiye regional figure');
  ok(text.includes('src="/assets/turkiye-goruntulu-sohbet-sigochat.webp"'), '/tr/turkiye/ main Türkiye WebP');
  ok(
    text.includes(
      'srcset="/assets/turkiye-goruntulu-sohbet-sigochat-480.webp 480w, /assets/turkiye-goruntulu-sohbet-sigochat-800.webp 800w, /assets/turkiye-goruntulu-sohbet-sigochat.webp 1254w"',
    ),
    '/tr/turkiye/ responsive srcset',
  );
  ok(text.includes('sizes="(max-width: 848px) calc(100vw - 48px), 800px"'), '/tr/turkiye/ figure sizes');
  ok(text.includes('alt="Türkiye’den insanlarla SigoChat üzerinden görüntülü sohbet."'), '/tr/turkiye/ Türkiye image alt');
  ok(text.includes('title="Türkiye Görüntülü Sohbet – SigoChat"'), '/tr/turkiye/ Türkiye image title');
  ok(text.includes('width="1254" height="706" loading="lazy" decoding="async"'), '/tr/turkiye/ image dimensions and lazy loading');
  ok(
    text.includes('<figcaption>Türkiye&#39;nin dört bir yanından insanlarla SigoChat üzerinden görüntülü sohbet edin.'),
    '/tr/turkiye/ Turkish SEO caption',
  );
  ok(
    text.includes('<meta property="og:image" content="https://sigochat.com/assets/turkiye-goruntulu-sohbet-sigochat.webp">'),
    '/tr/turkiye/ og:image',
  );
  ok(text.includes('<meta property="og:image:type" content="image/webp">'), '/tr/turkiye/ og:image:type');
  ok(text.includes('<meta property="og:image:width" content="1254">'), '/tr/turkiye/ og:image:width');
  ok(text.includes('<meta property="og:image:height" content="706">'), '/tr/turkiye/ og:image:height');
  ok(
    text.includes('<meta property="og:image:alt" content="Türkiye’den insanlarla SigoChat üzerinden görüntülü sohbet.">'),
    '/tr/turkiye/ og:image:alt',
  );
  ok(
    text.includes('<meta name="twitter:image" content="https://sigochat.com/assets/turkiye-goruntulu-sohbet-sigochat.webp">'),
    '/tr/turkiye/ twitter:image',
  );
  ok(
    text.includes('<meta name="twitter:image:alt" content="Türkiye’den insanlarla SigoChat üzerinden görüntülü sohbet.">'),
    '/tr/turkiye/ twitter:image:alt',
  );
  const schema = jsonLdOf(text);
  const webPage = schema['@graph'].find((node) => node['@type'] === 'WebPage');
  ok(
    webPage.primaryImageOfPage.url === 'https://sigochat.com/assets/turkiye-goruntulu-sohbet-sigochat.webp',
    '/tr/turkiye/ primaryImageOfPage',
  );
  ok(webPage.primaryImageOfPage.encodingFormat === 'image/webp', '/tr/turkiye/ primaryImageOfPage format');
  ok(
    text.includes('<link rel="canonical" href="https://sigochat.com/tr/turkiye/">'),
    '/tr/turkiye/ canonical unchanged',
  );
  const otherCountry = await get('/es/espana/');
  ok(!otherCountry.text.includes('<figure class="country-figure">'), '/es/espana/ has no Türkiye figure');
  ok(
    otherCountry.text.includes('<meta property="og:image" content="https://sigochat.com/assets/og-sigo.jpg">'),
    '/es/espana/ keeps default og:image',
  );
}

// Agency application ("Ajans Başvuru") pages and hamburger menu label.
{
  const trApply = await get('/tr/basvuru/agency/');
  ok(trApply.status === 200, `/tr/basvuru/agency/ 200 (${trApply.status})`);
  ok(trApply.text.includes('<title>Sigo Ajans Başvuru — Ajans Programına Katıl</title>'), 'TR agency apply title');
  ok(trApply.text.includes('<h1>Sigo Ajans Başvurusu</h1>'), 'TR agency apply h1');
  ok(trApply.text.includes('<a href="/tr/basvuru/agency/">Ajans Başvuru</a>'), 'TR Ajans Başvuru link');
  ok(trApply.text.includes('<legend>İletişim Bilgileri</legend>'), 'TR apply form localized');
  ok(trApply.text.includes('>Başvuruyu Gönder</button>'), 'TR apply submit localized');
  ok(trApply.text.includes('Ajans başvurusu nasıl yapılır?'), 'TR agency apply steps');
  ok(trApply.text.includes('<h2>Sigo Ajans Programı nedir?</h2>'), 'TR agency apply program section');
  // Geniş ajans başvurusu: ad/soyad, zorunlu WhatsApp/Telegram, üç kısa soru, fotoğraflar.
  ok(trApply.text.includes('name="first_name"'), 'TR agency apply asks first name');
  ok(trApply.text.includes('name="agency_title"'), 'TR agency apply asks agency name');
  ok(trApply.text.includes('name="whatsapp" required'), 'TR agency apply WhatsApp required');
  ok(trApply.text.includes('E-posta (opsiyonel)'), 'TR agency apply email optional');
  ok(trApply.text.includes('<legend>Üç Kısa Soru</legend>'), 'TR agency apply Q&A block');
  ok(trApply.text.includes('name="photo_selfie"'), 'TR agency apply selfie upload');
  ok(trApply.text.includes('name="photo_full_body"'), 'TR agency apply full body upload');
  const trApplySchema = jsonLdOf(trApply.text);
  ok(trApplySchema['@graph'].some((node) => node['@type'] === 'FAQPage'), 'TR agency apply FAQPage');
  ok(
    trApplySchema['@graph'].some((node) => node['@type'] === 'HowTo' && node.step.length === 4),
    'TR agency apply HowTo',
  );
  const trApplyCrumb = trApplySchema['@graph'].find((node) => node['@type'] === 'BreadcrumbList');
  ok(trApplyCrumb && trApplyCrumb.itemListElement[1].name === 'Sigo Ajans Başvurusu', 'TR agency apply breadcrumb name');

  const trHome = await get('/tr/');
  ok(trHome.text.includes('<a href="/tr/basvuru/agency/">Ajans Başvuru</a>'), 'TR homepage menu shows Ajans Başvuru');
  ok(!trHome.text.includes('<a href="/tr/basvuru/agency/">Başvuru</a>'), 'TR generic Başvuru label removed');

  const enApply = await get('/en/apply/agency/');
  ok(enApply.status === 200, `/en/apply/agency/ 200 (${enApply.status})`);
  ok(enApply.text.includes('<a href="/en/apply/agency/">Agency Application</a>'), 'EN Agency Application label');
  ok(enApply.text.includes('<h1>Sigo Agency Application</h1>'), 'EN agency apply h1');
  const enApplySchema = jsonLdOf(enApply.text);
  ok(enApplySchema['@graph'].some((node) => node['@type'] === 'FAQPage'), 'EN agency apply FAQPage');
  ok(enApplySchema['@graph'].some((node) => node['@type'] === 'HowTo'), 'EN agency apply HowTo');

  const applySitemap = await get('/sitemaps/apply.xml');
  ok(applySitemap.text.includes('<loc>https://sigochat.com/tr/basvuru/agency/</loc>'), 'apply sitemap lists TR agency apply');
  ok(applySitemap.text.includes('<lastmod>2026-12-20</lastmod>'), 'apply sitemap lastmod updated');
}

// ---------------------------------------------------------------- global partners
// SigoChat Global Agency & Partner Ecosystem: hub + four application tracks.
{
  const trHub = await get('/tr/kuresel-partnerler/');
  ok(trHub.status === 200, `/tr/kuresel-partnerler/ 200 (${trHub.status})`);
  ok(trHub.text.includes('<h1>SigoChat Küresel Ajans ve Partner Ekosistemi</h1>'), 'TR partner hub h1');
  ok((trHub.text.match(/class="partner-card"/g) || []).length === 4, 'TR hub lists four partner tracks');
  ok(trHub.text.includes('<a href="/tr/kuresel-partnerler/">Küresel Partnerler</a>'), 'TR header menu links the hub');
  ok(!trHub.text.includes('kazanç garantisi'), 'TR hub promises no earnings');

  const trAgency = await get('/tr/kuresel-partnerler/ajans-ol/');
  ok(trAgency.status === 200, `/tr/kuresel-partnerler/ajans-ol/ 200 (${trAgency.status})`);
  ok(trAgency.text.includes('id="apply-form"') || trAgency.text.includes('class="apply-form partner-form"'), 'TR agency form renders');
  ok(trAgency.text.includes('name="program" value="agency"'), 'TR agency form submits the agency program');
  ok(trAgency.text.includes('name="consent_terms" required'), 'TR agency form requires terms consent');
  ok(trAgency.text.includes('hreflang="tr"' ), 'TR agency form has Turkish hreflang');

  const enCountry = await get('/en/global-partners/country-manager/');
  ok(enCountry.status === 200, `/en/global-partners/country-manager/ 200 (${enCountry.status})`);
  ok(enCountry.text.includes('name="program" value="country_manager"'), 'EN country manager program value');
  const enInvestor = await get('/en/global-partners/business-partners/');
  ok(enInvestor.status === 200, `/en/global-partners/business-partners/ 200 (${enInvestor.status})`);
  ok(enInvestor.text.includes('name="program" value="investor"'), 'EN investor program value');
  const esHost = await get('/es/socios-globales/hazte-anfitrion/');
  ok(esHost.status === 200, `/es/socios-globales/hazte-anfitrion/ 200 (${esHost.status})`);
  ok(esHost.text.includes('name="program" value="creator"'), 'ES host program value');

  // Locales without localized partner copy must not get an untranslated clone.
  const deHub = await get('/de/global-partners/');
  ok(deHub.status === 404, `/de/global-partners/ stays 404 (${deHub.status})`);

  const partnerSitemap = await get('/sitemaps/global-partners.xml');
  ok(partnerSitemap.status === 200, `global-partners.xml 200 (${partnerSitemap.status})`);
  ok(
    partnerSitemap.text.includes('<loc>https://sigochat.com/tr/kuresel-partnerler/ajans-ol/</loc>'),
    'partner sitemap lists the TR agency track',
  );
  ok(partnerSitemap.text.includes('<lastmod>2026-12-23</lastmod>'), 'partner sitemap lastmod');
  ok(
    [...partnerSitemap.text.matchAll(/<url>/g)].length === 15,
    `partner sitemap has 15 URLs (${[...partnerSitemap.text.matchAll(/<url>/g)].length})`,
  );
}

// Footer world-clock link must be present on every page.
{
  const samples = [
    ['/en/', '/en/world-clock/'],
    ['/tr/', '/tr/dunya-saati/'],
    ['/es/', '/es/reloj-mundial/'],
    ['/ar/', '/ar/waqt-al-alam/'],
    ['/fil/', '/fil/oras-sa-buong-mundo/'],
    ['/pt/', '/pt/relogio-mundial/'],
    ['/fr/', '/fr/horloge-mondiale/'],
    ['/de/', '/de/weltzeituhr/'],
    ['/ru/', '/ru/mirovye-chasy/'],
    ['/hi/', '/hi/duniya-ka-samay/'],
    ['/id/', '/id/jam-dunia/'],
    ['/th/', '/th/nalika-lok/'],
    ['/ja/', '/ja/sekai-tokei/'],
    ['/ko/', '/ko/segye-sigye/'],
    ['/zh/', '/zh/shijie-shizhong/'],
    ['/ms/', '/ms/waktu-dunia/'],
    ['/fa/', '/fa/saaat-jahani/'],
    ['/tr/birebir-goruntulu-gorusme/', '/tr/dunya-saati/'],
    ['/en/1v1-video-call/', '/en/world-clock/'],
  ];
  for (const [path, hub] of samples) {
    const { status, text } = await get(path);
    ok(status === 200, `${path} footer sample 200 (${status})`);
    const footer = text.slice(text.indexOf('<footer class="site-footer"'));
    ok(footer.includes(`href="${hub}"`), `${path} footer links ${hub}`);
  }
}

// CSP hash must match the exact inline JSON-LD body.
{
  const { text, headers } = await get('/en/');
  const match = text.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  const hash = sha256Base64(match[1]);
  const csp = headers.get('content-security-policy') || '';
  ok(csp.includes(`'sha256-${hash}'`), `CSP hash matches JSON-LD (${hash})`);
  const styleMatch = text.match(/<style>([\s\S]*?)<\/style>/);
  ok(Boolean(styleMatch), 'home has inline critical styles');
  const styleHash = styleMatch ? sha256Base64(styleMatch[1]) : '';
  ok(csp.includes(`'sha256-${styleHash}'`), `CSP hash matches inline CSS (${styleHash})`);
  ok(!text.includes('rel="stylesheet" href="/seo.css"'), 'home has no render-blocking seo.css');
  ok(text.includes('srcset="/assets/phone-discover-300.webp 300w'), 'home serves responsive hero images');
  ok(!text.includes("'unsafe-inline'"), 'CSP has no unsafe-inline without GTM');
}

// ---------------------------------------------------------------- world clock
for (const [path, tz] of [
  ['/en/world-clock/', null],
  ['/tr/dunya-saati/', null],
  ['/ar/waqt-al-alam/', null],
  ['/ja/sekai-tokei/', null],
  ['/ms/waktu-dunia/', null],
]) {
  const { status, text, headers } = await get(path);
  ok(status === 200, `${path} world clock 200 (${status})`);
  ok((text.match(/<h1[\s>]/g) || []).length === 1, `${path} single h1`);
  ok(/<script src="\/world-clock\.js\?v=[^"]+" defer><\/script>/.test(text), `${path} loads world-clock.js`);
  ok(text.includes('data-clock-zone='), `${path} live clock zone attribute`);
  ok(text.includes('data-clock-date-zone='), `${path} live date attribute`);
  ok(text.includes('data-clock-offset='), `${path} live offset attribute`);
  if (tz) ok(text.includes(`data-clock-zone="${tz}"`), `${path} live zone ${tz}`);
  if (path === '/tr/dunya-saati/') {
    ok(text.includes('data-local-clock'), 'world hub local clock');
    ok(text.includes('data-local-date'), 'world hub local date');
    ok(text.includes('data-local-zone'), 'world hub local zone');
  }
  ok(text.includes('data-app-card'), `${path} app download card`);
  ok(text.includes('data-app-card-close'), `${path} app card close`);
  ok(text.includes('https://apps.apple.com/app/sigo-video-call/id6845802520'), `${path} Apple button`);
  ok(text.includes('https://play.google.com/store/apps/details?id=com.sigo.litxtech'), `${path} Google Play button`);
  ok((text.match(/rel="alternate" hreflang=/g) || []).length === 18, `${path} 17 hreflangs + x-default`);
  ok((headers.get('content-type') || '').includes('text/html'), `${path} html content type`);
}

// ---------------------------------------------------------------- sitemaps
const sitemapLocs = [];
let sitemapImageLocs = 0;
{
  const index = await get('/sitemap.xml');
  ok(index.status === 200, 'sitemap index 200');
  ok(index.text.includes('<sitemapindex'), 'sitemap index root');
  ok((index.headers.get('content-type') || '').includes('xml'), 'sitemap content type');
  for (const name of ['languages.xml', 'pages.xml', 'countries.xml', 'cities.xml', 'country-topics.xml', 'landing-pages.xml', 'world-time.xml', 'blog.xml', 'apply.xml', 'global-partners.xml', 'identities.xml']) {
    const child = await get(`/sitemaps/${name}`);
    ok(child.status === 200, `${name} 200`);
    ok(child.text.includes('<urlset'), `${name} urlset`);
    ok(child.text.includes('xmlns:xhtml='), `${name} xhtml namespace`);
    ok(child.text.includes('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'), `${name} image namespace`);
    sitemapImageLocs += [...child.text.matchAll(/<image:loc>/g)].length;
    ok([...child.text.matchAll(/<image:caption>/g)].length === [...child.text.matchAll(/<image:loc>/g)].length, `${name} image captions`);
    ok(!/&(?!amp;|lt;|gt;|quot;|apos;)/.test(child.text), `${name} XML escaping`);
    for (const match of child.text.matchAll(/<loc>([^<]+)<\/loc>/g)) sitemapLocs.push(match[1]);
  }
  // Published announcements come from the CMS, so the live sitemap can only grow
  // past the static page budget; assert the floor instead of an exact number.
  // 8,387 = every indexable page except the 17 feed-driven announcement pages,
  // which only appear once the CMS publishes them.
  ok(sitemapLocs.length >= 8387, `sitemap lists at least 8387 URLs (${sitemapLocs.length})`);
  ok(sitemapImageLocs >= 6256, `sitemap lists at least 6256 selective image entries (${sitemapImageLocs})`);
  const countriesSitemap = await get('/sitemaps/countries.xml');
  ok(countriesSitemap.text.includes('<loc>https://sigochat.com/tr/turkiye/</loc>'), 'countries sitemap lists Türkiye URL');
  ok(
    countriesSitemap.text.includes('<image:loc>https://sigochat.com/assets/turkiye-goruntulu-sohbet-sigochat.webp</image:loc>'),
    'countries sitemap ties Türkiye image to its country URL',
  );
  ok(
    countriesSitemap.text.includes('<image:title>Türkiye Görüntülü Sohbet – SigoChat</image:title>'),
    'countries sitemap carries Türkiye image title',
  );
  ok([...countriesSitemap.text.matchAll(/<image:loc>/g)].length === 1, 'countries sitemap has exactly one image entry');
  ok(new Set(sitemapLocs).size === sitemapLocs.length, 'sitemap URLs are unique');
  ok(
    !sitemapLocs.some((loc) => {
      const pathname = new URL(loc).pathname;
      return pathname === '/app/' || pathname.startsWith('/app/');
    }),
    'sitemap excludes the app',
  );
  const missing = await get('/sitemaps/missing.xml');
  ok(missing.status === 404, 'unknown sitemap 404');
  for (const name of ['districts.xml', 'neighborhoods.xml', 'local-intents.xml']) {
    const legacySitemap = await get(`/sitemaps/${name}`);
    ok(legacySitemap.status === 301, `${name} redirects 301 (${legacySitemap.status})`);
    ok((legacySitemap.headers.get('location') || '').endsWith('/sitemap.xml'), `${name} redirects to sitemap index`);
  }
  const altIndex = await get('/sitemap_index.xml');
  ok(altIndex.status === 200, 'sitemap_index.xml alias 200');
}

// Every URL advertised in the sitemaps must be a live 200 with a self-canonical.
{
  const fetchLive = async (loc) => {
    let response = null;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      response = await fetch(loc, { redirect: 'manual' });
      if (response.status === 200) return response;
      await response.text();
      await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
    }
    return response;
  };
  const concurrency = Number(process.env.SMOKE_CONCURRENCY || 12);
  const queue = [...sitemapLocs];
  let crawled = 0;
  while (queue.length) {
    const batch = queue.splice(0, concurrency);
    const results = await Promise.all(batch.map((loc) => fetchLive(loc)));
    for (let i = 0; i < batch.length; i += 1) {
      const response = results[i];
      const html = await response.text();
      ok(response.status === 200, `sitemap URL live: ${batch[i]} (${response.status})`);
      ok(html.includes(`<link rel="canonical" href="${batch[i]}">`), `self canonical: ${batch[i]}`);
      ok(!/name="robots" content="[^"]*noindex/.test(html), `indexable: ${batch[i]}`);
    }
    crawled += batch.length;
    if (process.env.SMOKE_PROGRESS && crawled % 2000 < concurrency) {
      console.log(`sitemap crawl progress: ${crawled}/${sitemapLocs.length}`);
    }
  }
}

// ---------------------------------------------------------------- robots + private
{
  const robots = await get('/robots.txt');
  ok(robots.status === 200, 'robots 200');
  ok(robots.text.includes('Sitemap: https://sigochat.com/sitemap.xml'), 'robots sitemap');
  ok(robots.text.includes('Disallow: /app/'), 'robots disallows /app/');

  const app = await get('/app/');
  ok(app.status === 200, '/app/ 200');
  ok((app.headers.get('x-robots-tag') || '').includes('noindex'), '/app/ noindex header');

  const appDeep = await get('/app/chat/123', { headers: { accept: 'text/html' } });
  ok(appDeep.status === 200, '/app/ deep link 200');
  ok((appDeep.headers.get('x-robots-tag') || '').includes('noindex'), '/app/ deep link noindex');
}

// ---------------------------------------------------------------- legal pages
{
  const policies = [
    ['/legal', 'Legal &amp; policies'],
    ['/legal/privacy', 'Privacy Policy'],
    ['/legal/terms', 'Terms of Service'],
    ['/legal/child-safety', 'Child Safety Policy'],
    ['/legal/delete-account', 'Delete your account'],
    ['/legal/cashback', 'Cashback Policy'],
    ['/refunds', 'Cancellation &amp; Refund Policy'],
    ['/en/cancellation-refund-policy/', 'Cancellation &amp; Refund Policy'],
    ['/contact', 'Contact'],
  ];
  for (const [path, marker] of policies) {
    const page = await get(path);
    ok(page.status === 200, `${path} 200 (${page.status})`);
    ok(page.text.includes(marker), `${path} contains "${marker}"`);
    ok(
      page.text.includes(`<link rel="canonical" href="https://sigochat.com${path}">`),
      `${path} canonical`,
    );
    ok(!/name="robots" content="[^"]*noindex/.test(page.text), `${path} indexable`);
    ok(page.text.includes('https://apps.apple.com/app/sigo-video-call/id6845802520'), `${path} App Store button`);
    ok(page.text.includes('https://play.google.com/store/apps/details?id=com.sigo.litxtech'), `${path} Google Play button`);
    ok(page.text.includes('static-store-status'), `${path} store status`);
  }
}

// ---------------------------------------------------------------- 404
{
  const notFound = await get('/en/does-not-exist/');
  ok(notFound.status === 404, '404 status');
  ok((notFound.headers.get('x-robots-tag') || '').includes('noindex'), '404 noindex header');
  ok(notFound.text.includes('noindex'), '404 noindex meta');
  ok(notFound.text.includes('404'), '404 marker');

  const unknownLang = await get('/xx/');
  ok(unknownLang.status === 404, 'unknown language 404');
}

// ---------------------------------------------------------------- assets
for (const path of [
  '/styles.css', '/styles.min.css', '/seo.css', '/seo.min.css', '/seo.js', '/world-clock.js', '/favicon.svg',
  '/assets/sigo-logo-round.png', '/assets/og-sigo.jpg', '/assets/apple-touch-icon.png',
  '/assets/sigo-app-discover.webp', '/assets/sigo-app-messages.webp',
  '/assets/phone-chat.webp', '/assets/phone-discover.webp',
  '/assets/phone-chat-300.webp', '/assets/phone-chat-400.webp', '/assets/phone-chat-640.webp',
  '/assets/phone-discover-300.webp', '/assets/phone-discover-400.webp', '/assets/phone-discover-640.webp',
  '/assets/turkiye-goruntulu-sohbet-sigochat.webp',
  '/assets/turkiye-goruntulu-sohbet-sigochat-800.webp',
  '/assets/turkiye-goruntulu-sohbet-sigochat-480.webp',
]) {
  const asset = await get(path);
  ok(asset.status === 200, `${path} 200`);
}
{
  const responsive = await get('/assets/phone-discover-400.webp');
  ok((responsive.headers.get('cache-control') || '').includes('max-age=31536000'), 'hero variant cached for one year');
  const turkeyImage = await get('/assets/turkiye-goruntulu-sohbet-sigochat.webp');
  ok((turkeyImage.headers.get('content-type') || '').includes('image/webp'), 'Türkiye image webp content type');
  ok((turkeyImage.headers.get('cache-control') || '').includes('max-age=31536000'), 'Türkiye image cached for one year');
  const seoScript = await get(`/seo.js?v=${ASSET_VERSION}`);
  ok(seoScript.status === 200, 'versioned seo.js 200');
  ok((seoScript.headers.get('cache-control') || '').includes('max-age=31536000'), 'versioned seo.js cached for one year');
}

// ---------------------------------------------------------------- discovery files
{
  const llms = await get('/llms.txt');
  ok(llms.status === 200, '/llms.txt 200');
  ok(llms.text.includes('Sigo'), '/llms.txt mentions Sigo');
  ok(llms.text.includes('https://sigochat.com/sitemap.xml'), '/llms.txt links sitemap');
  const manifest = await get('/site.webmanifest');
  ok(manifest.status === 200, '/site.webmanifest 200');
  const parsed = JSON.parse(manifest.text);
  ok(parsed.name && parsed.short_name === 'Sigo', 'manifest names Sigo');
  ok(Array.isArray(parsed.icons) && parsed.icons.length >= 1, 'manifest icons present');
  const home = await get('/en/');
  ok(home.text.includes('rel="manifest" href="/site.webmanifest"'), 'home links manifest');
  const post = await get('/en/blog/online-chat-guide-keep-conversation-going/');
  ok(post.status === 200, 'sample post 200');
  ok(post.text.includes('class="article-figure"'), 'post has in-article figure');
  const world = await get('/en/blog/sigo-around-the-world-country-guide/');
  ok(world.status === 200, 'world guide post 200');
  ok(world.text.includes('country-links'), 'world guide links country pages');
  ok(world.text.includes('united-states/'), 'world guide links United States page');
  const clockJs = await get('/world-clock.js');
  ok(clockJs.status === 200, '/world-clock.js 200');
  ok(clockJs.text.includes('data-clock-zone'), 'world-clock.js updates clock zones');
  const seoJs = await get('/seo.js');
  ok(seoJs.status === 200, '/seo.js 200');
  ok(seoJs.text.includes('sigo-app-card-dismissed'), 'seo.js persists app-card dismissal');
  const llmsWorld = await get('/llms.txt');
  ok(llmsWorld.text.includes('https://sigochat.com/en/world-clock/'), 'llms.txt lists world clock hub');
  ok(llmsWorld.text.includes('https://sigochat.com/sitemaps/world-time.xml'), 'llms.txt lists world-time sitemap');
  ok(llmsWorld.text.includes('https://sigochat.com/en/1v1-video-call/'), 'llms.txt lists 1v1 video call page');
  ok(llmsWorld.text.includes('https://sigochat.com/en/voice-chat/'), 'llms.txt lists voice chat page');
  ok(llmsWorld.text.includes('https://sigochat.com/en/sigo-coins/'), 'llms.txt lists coins page');
  ok(llmsWorld.text.includes('8,893'), 'llms.txt reports 8,893 pages');
  ok(llmsWorld.text.includes('3,567'), 'llms.txt reports 3,567 identity pages');
  ok(llmsWorld.text.includes('https://sigochat.com/en/about/'), 'llms.txt lists the company page');
  ok(llmsWorld.text.includes('16745093'), 'llms.txt states the company number');
  ok(!/Soner|Toprak/.test(llmsWorld.text), 'llms.txt names no individual');
  ok(!llmsWorld.text.includes('LLC'), 'llms.txt names only LITXTECH LTD');
  ok(llmsWorld.text.includes('https://sigochat.com/sitemaps/identities.xml'), 'llms.txt lists identities sitemap');
  ok(llmsWorld.text.includes('https://sigochat.com/tr/erkeklerle-sohbet/'), 'llms.txt lists Turkish men identity hub');
  ok(llmsWorld.text.includes('https://sigochat.com/en/gay-chat/'), 'llms.txt lists English gay identity hub');
  ok(llmsWorld.text.includes('https://sigochat.com/en/gay-friends-worldwide-chat/'), 'llms.txt lists gay friends worldwide guide');
  ok(llmsWorld.text.includes('https://sigochat.com/tr/lezbiyen-arkadas-bul/'), 'llms.txt lists Turkish lesbian friends guide');
  ok(llmsWorld.text.includes('https://sigochat.com/es/chat-gay-lesbico-espana/'), 'llms.txt lists Spain gay/lesbian guide');
  ok(llmsWorld.text.includes('https://sigochat.com/th/chat-gay-lesbian-thailand/'), 'llms.txt lists Thailand gay/lesbian guide');
  ok(llmsWorld.text.includes('https://sigochat.com/es/chat-gay-lesbico-argentina/'), 'llms.txt lists Argentina gay/lesbian guide');
  ok(llmsWorld.text.includes('https://sigochat.com/en/gay-lesbian-chat-new-zealand/'), 'llms.txt lists New Zealand gay/lesbian guide');
  ok(llmsWorld.text.includes('2,928'), 'llms.txt reports 2,928 landing pages');
  ok(llmsWorld.text.includes('https://sigochat.com/es/ganar-dinero-desde-casa-venezuela-mujeres/'), 'llms.txt lists Venezuela earning hub');
  ok(llmsWorld.text.includes('https://sigochat.com/es/retiro-ganancias-venezuela-mujeres/'), 'llms.txt lists Venezuela withdrawal guide');
  ok(seoJs.text.includes('data-earn-calc'), 'seo.js initialises the earnings calculator');
  ok(seoJs.text.includes("data-share"), 'seo.js tracks WhatsApp share clicks');
  ok(seoJs.text.includes('/apply/upload'), 'seo.js uploads agency application photos');
  const veEarnLive = await get('/es/ganar-dinero-desde-casa-venezuela-mujeres/');
  ok(veEarnLive.status === 200, '/es/ganar-dinero-desde-casa-venezuela-mujeres/ live');
  ok(veEarnLive.text.includes('data-earn-calc'), 'Venezuela hub live calculator markup');
  ok(veEarnLive.text.includes('transferencia bancaria o cripto (USDT o USDC)'), 'Venezuela hub live payout copy');
  ok(veEarnLive.text.includes('data-calc-creator>$199.52</strong>'), 'Venezuela hub live server-rendered example');
  const veSafetyLive = await get('/es/barquisimeto-mujeres/');
  ok(veSafetyLive.status === 200, '/es/barquisimeto-mujeres/ live');
  ok(veSafetyLive.text.includes('href="/es/venezuela-barquisimeto-mujeres-ganancias/"'), 'Barquisimeto safety page links city earning page');
  ok(llmsWorld.text.includes('https://sigochat.com/en/cancellation-refund-policy/'), 'llms.txt lists cancellation and refund policy');
  ok(llmsWorld.text.includes('https://sigochat.com/en/how-to-use-sigo/'), 'llms.txt lists how-to-use-Sigo guide');
  ok(llmsWorld.text.includes('https://sigochat.com/en/safety-center/'), 'llms.txt lists safety center');
  ok(llmsWorld.text.includes('https://sigochat.com/en/sigo-wiki/'), 'llms.txt lists Sigo wiki');
  ok(llmsWorld.text.includes('https://sigochat.com/tr/sigo-nasil-kullanilir/'), 'llms.txt lists Turkish how-to guide');
  ok(llmsWorld.text.includes('https://sigochat.com/tr/guvenlik-merkezi/'), 'llms.txt lists Turkish safety center');
  ok(llmsWorld.text.includes('https://sigochat.com/en/translated-video-chat/'), 'llms.txt lists translated video chat');
  ok(llmsWorld.text.includes('https://sigochat.com/en/love-of-your-life-online/'), 'llms.txt lists love of your life page');
    ok(llmsWorld.text.includes('https://sigochat.com/sitemaps/country-topics.xml'), 'llms.txt lists country topics sitemap');
  ok(llmsWorld.text.includes('https://sigochat.com/en/world-comes-to-sigo/'), 'llms.txt lists world comes to Sigo page');
  ok(llmsWorld.text.includes('https://sigochat.com/tr/turkiye/sigo-coin-bilgileri/'), 'llms.txt lists Turkish coin topic example');
  ok(llmsWorld.text.includes('https://sigochat.com/en/is-sigo-safe/'), 'llms.txt lists thematic safety page');
  const feed = await get('/feed.xml');
  ok(feed.status === 200, '/feed.xml 200');
  ok((feed.headers.get('content-type') || '').includes('application/rss+xml'), '/feed.xml rss content type');
  ok(feed.text.includes('<rss version="2.0"'), '/feed.xml rss root');
  ok((feed.text.match(/<item>/g) || []).length >= 10, '/feed.xml has feed items');
  ok(feed.text.includes('https://sigochat.com/en/blog/'), '/feed.xml links English guides');
  const jaUs = await get('/ja/amerika/');
  ok(jaUs.status === 200, '/ja/amerika/ live');
  ok((jaUs.text.match(/rel="alternate" hreflang=/g) || []).length >= 3, '/ja/amerika/ alternates');
  const safetyFr = await get('/fr/guides/securite-et-consentement-en-chat/');
  ok(safetyFr.status === 200, 'French safety guide live');
  ok(safetyFr.text.includes('application/rss+xml'), 'pages link RSS feed');
  const guideFr = await get('/fr/guides/premier-message-qui-recoit-une-reponse/');
  ok(guideFr.status === 200, 'French first-message guide live');
  ok((guideFr.text.match(/rel="alternate" hreflang=/g) || []).length >= 17, 'new guide has 17 language alternates');
  const guideJa = await get('/ja/blog/henji-ga-kuru-shoki-message/');
  ok(guideJa.status === 200, 'Japanese first-message guide live');
}

// ------------------------------------------------ agency contact band + cross links
{
  const province = await get('/tr/ajans-programi/istanbul/');
  ok(province.status === 200, `/tr/ajans-programi/istanbul/ live (${province.status})`);
  ok(province.text.includes('id="agency-contact"'), 'live province page renders the contact band');
  ok(
    province.text.includes('class="btn btn--primary" href="mailto:support@litxtech.com?subject=Sigo%20Ajans'),
    'live province page offers the pre-filled Turkish mail draft',
  );
  const draftMarker = 'class="btn btn--primary" href="mailto:support@litxtech.com?subject=';
  const draftStart = province.text.indexOf(draftMarker);
  const draftRaw = draftStart < 0 ? '' : province.text.slice(draftStart + draftMarker.length).split('"')[0];
  ok(draftRaw.includes('%C4%B0stanbul'), 'live province subject names the place');
  ok(
    decodeURIComponent(draftRaw.split('&amp;body=')[0]).includes('Sigo Ajans Program')
      && !decodeURIComponent(draftRaw.split('&amp;body=')[0]).includes('{'),
    'live province subject decodes cleanly with no placeholder',
  );
  ok(province.text.includes('href="mailto:support@litxtech.com">'), 'live province page repeats the plain address');
  ok(province.text.includes('AdministrativeArea'), 'live province page keeps the AdministrativeArea entity');

  const countryPage = await get('/en/agency-program/united-states/');
  ok(countryPage.status === 200, `/en/agency-program/united-states/ live (${countryPage.status})`);
  ok(countryPage.text.includes('id="agency-contact"'), 'live country agency page renders the contact band');
  ok(countryPage.text.includes('Sigo%20Agency%20Program'), 'live country agency page uses the English subject');

  const hub = await get('/tr/ajans-programi/');
  ok(hub.text.includes('id="agency-contact"'), 'live Turkish agency hub renders the contact band');
  const jaHub = await get('/ja/agency-program/');
  ok(jaHub.text.includes('id="agency-contact"'), 'live Japanese agency hub renders the contact band');
  const agencyApply = await get('/en/apply/agency/');
  ok(agencyApply.text.includes('id="agency-contact"'), 'live agency application renders the contact band');

  // Cross-cluster authority must be reachable on the live site too.
  const city = await get('/tr/turkiye/istanbul/');
  ok(city.text.includes('href="/tr/ajans-programi/istanbul/"'), 'live Istanbul city page links its agency page');
  const usa = await get('/en/united-states/');
  ok(usa.text.includes('href="/en/agency-program/united-states/"'), 'live United States page links its agency page');

  const cluster = await get('/sitemaps/agency-local.xml');
  ok(cluster.status === 200, `/sitemaps/agency-local.xml live (${cluster.status})`);
  ok((cluster.text.match(/<url>/g) || []).length === 179, 'agency location sitemap ships 179 URLs');
  const index = await get('/sitemap.xml');
  ok(index.text.includes('sitemaps/agency-local.xml'), 'sitemap index lists the agency location cluster');

  const policy = await get('/legal/agency');
  ok(policy.status === 200, '/legal/agency live');
  ok(policy.text.includes('mailto:support@litxtech.com?subject='), 'live agency policy offers a prefilled mail draft');
  const llmsAgency = await get('/llms.txt');
  ok(llmsAgency.text.includes('Agency location pages'), 'llms.txt documents the agency location cluster');
  ok(llmsAgency.text.includes('support@litxtech.com'), 'llms.txt publishes the agency contact address');

  // The band is agency-scoped; unrelated pages stay clean.
  const blog = await get('/en/blog/');
  ok(!blog.text.includes('id="agency-contact"'), 'blog index has no agency contact band');
}

console.log(`HTTP smoke checks passed: ${checks} against ${base}`);
