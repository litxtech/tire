import { SITE, ASSET_VERSION } from "./seo/config.mjs";
import { INLINE_HEAD_CSS_HASH } from "./seo/inline-css.mjs";
import { resolvePath, isSeoRoute, legacyRedirectTarget } from "./seo/routes.mjs";
import { renderPage, renderNotFound } from "./seo/render.mjs";
import { buildSitemapIndex, sitemapXml, robotsTxt } from "./seo/sitemaps.mjs";
import { feedXml } from "./seo/feed.mjs";
import {
  ANNOUNCEMENT_LANG_CODES,
  announcementRouteLocale,
  setAnnouncementIndex,
  setAnnouncements,
} from "./seo/announcements.mjs";
import {
  ASSET_LINKS,
  APPLE_ASSOCIATION,
  SIGO_LANDING_SCRIPT,
  SIGO_LANDING_STYLE,
  pickLandingLanguage,
  sigoAppPath,
  sigoLandingHtml,
} from "./seo/deepLinks.mjs";
import {
  APP_SHARE_PATH,
  APP_SHARE_SCRIPT,
  APP_SHARE_STYLE,
  appShareHtml,
} from "./seo/appShare.mjs";

const CANONICAL_HOST = "sigochat.com";
const LEGACY_HOSTS = new Set(["sigo.litxtech.com", "www.sigochat.com"]);
const APP_PREFIX = "/app";
const ANALYTICS_ENABLED = Boolean(SITE.analytics.ga4 || SITE.analytics.gtm || SITE.analytics.metrica);

// Sosyal giriş (OAuth) başlangıcı kendi domainimizden açılır. iOS'un
// ASWebAuthenticationSession onay penceresi URL'nin domainini gösterdiği için
// bu sayede "…supabase.co" yerine "sigochat.com" görünür. Sadece kendi
// Supabase projemizin authorize adresine yönlendirme yapılır (open redirect yok).
const SSO_START_PATH = "/auth/start";
const SSO_ALLOWED_HOST = "jcgrzizdcnelaitenczl.supabase.co";
const SSO_ALLOWED_PATH = "/auth/v1/authorize";

// Android App Links ve iOS Universal Links doğrulama dosyaları. Kanonik host
// yönlendirmesinden ÖNCE cevaplanır; Play ve Apple hem apex hem www için
// doğrulama yapabiliyor ve 200 + application/json bekliyor.
const WELL_KNOWN_JSON = {
  "/.well-known/assetlinks.json": ASSET_LINKS,
  "/.well-known/apple-app-site-association": APPLE_ASSOCIATION,
};
const DEEP_LINK_PREFIX = "/sigo";

// Ziyaretçi etkinliği: tarayıcı yalnızca kendi origin'ine konuşur; ülke/şehir
// Cloudflare request.cf'den eklenip tire.litxtech.com Worker'ına iletilir.
const ACTIVITY_SCRIPT_PATH = "/activity.js";
const ACTIVITY_PROXY_PATH = "/activity/web";
const ACTIVITY_API_URL = "https://tire.litxtech.com/activity/web";
const ACTIVITY_SCRIPT_TAG = `<script src="${ACTIVITY_SCRIPT_PATH}?v=${ASSET_VERSION}" defer></script>`;
const LEGACY_SITEMAPS = new Set(["districts.xml", "neighborhoods.xml", "local-intents.xml"]);

// Web duyuruları: yayınlanmış içerik Supabase'ten izole başına 5 dk önbellekle
// çekilir; hata halinde eski veri korunur ve 30 sn sonra yeniden denenir.
const MEDIA_ORIGIN = "https://jcgrzizdcnelaitenczl.supabase.co";
const ANNOUNCEMENTS_TTL_MS = 5 * 60 * 1000;
const ANNOUNCEMENTS_RETRY_MS = 30 * 1000;
const GEO_ANNOUNCEMENT_TYPES = new Set(["country", "city", "countryTopic"]);
const announcementCache = { indexAt: 0, indexOk: false, locales: new Map() };
const announcementPending = { index: null, locales: new Map() };

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "geolocation=(), camera=(self), microphone=(self)",
  "Strict-Transport-Security": "max-age=31536000",
};

function base64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

async function sha256(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return base64(new Uint8Array(digest));
}

function analyticsDirectives() {
  if (!ANALYTICS_ENABLED) {
    return { script: "", connect: "", img: "" };
  }
  const script = [
    SITE.analytics.ga4 || SITE.analytics.gtm ? " https://www.googletagmanager.com" : "",
    SITE.analytics.metrica ? " https://mc.yandex.ru" : "",
  ].join("");
  const connect = [
    SITE.analytics.ga4 || SITE.analytics.gtm
      ? // GA4 (gtag.js) posts hits to four hosts. `*.analytics.google.com` does not
        // match the bare `analytics.google.com`, and the newer tag also uses
        // www.google.com/g|ccm/collect plus stats.g.doubleclick.net, so all four
        // must be listed or every page_view is silently blocked by this CSP.
        " https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://analytics.google.com https://www.google.com https://stats.g.doubleclick.net https://www.googletagmanager.com"
      : "",
    SITE.analytics.metrica ? " https://mc.yandex.ru https://mc.yandex.com" : "",
  ].join("");
  const img = [
    SITE.analytics.ga4 || SITE.analytics.gtm
      ? " https://www.google-analytics.com https://www.googletagmanager.com https://www.google.com https://stats.g.doubleclick.net"
      : "",
    SITE.analytics.metrica ? " https://mc.yandex.ru https://mc.yandex.com" : "",
  ].join("");
  return { script, connect, img };
}

function cspFor(hashes = [], styleHash = null) {
  const analytics = analyticsDirectives();
  // GTM injects inline tags, so when a GTM container is configured the
  // policy falls back to 'unsafe-inline' for that container only.
  const scriptSources = SITE.analytics.gtm
    ? `'self' 'unsafe-inline'${analytics.script}`
    : `'self'${hashes.map((hash) => ` 'sha256-${hash}'`).join("")}${analytics.script}`;
  // Cloudflare Insights'un beacon'ı harici bir dosya olduğu için 'self' dışı
  // kaynak olarak burada izin verilir. Bot Fight Mode'un uçta enjekte ettiği
  // challenge-platform JSD bloğu ise satır içidir ve her cevapta farklı bir
  // ray taşıdığı için hash ile izinlendirilemez; o script bu politika altında
  // engellenir. Uyarı yalnızca bot algılama sinyalini etkiler, sayfanın veya
  // kendi betiklerimizin çalışmasını etkilemez.
  const edgeScript = " https://static.cloudflareinsights.com";
  // UTOPAY public checkout sorgusu (Coins sayfası kart sağlayıcı kontrolü).
  const edgeConnect = " https://cloudflareinsights.com https://api.utopay.app";
  const styleSources = styleHash ? `'self' 'sha256-${styleHash}'` : "'self'";
  return [
    "default-src 'self'",
    `img-src 'self' data: blob: ${MEDIA_ORIGIN}${analytics.img}`,
    `style-src ${styleSources}`,
    `script-src ${scriptSources}${edgeScript}`,
    `connect-src 'self'${analytics.connect}${edgeConnect}`,
    "font-src 'self'",
    `media-src 'self' blob: ${MEDIA_ORIGIN}`,
    "frame-src https://www.youtube-nocookie.com https://player.vimeo.com",
    "manifest-src 'self'",
    "worker-src 'self' blob:",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}

function injectActivity(html) {
  if (html.includes(ACTIVITY_SCRIPT_PATH)) return html;
  if (html.includes("</body>")) {
    return html.replace("</body>", `${ACTIVITY_SCRIPT_TAG}\n</body>`);
  }
  return `${html}\n${ACTIVITY_SCRIPT_TAG}`;
}

function htmlResponse(
  html,
  { status = 200, hashes = [], styleHash = null, noindex = false, lang, sMaxAge = 3600, vary = null, cacheControl = null } = {},
) {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set(
    "Cache-Control",
    cacheControl || (status >= 400 ? "no-store" : `public, max-age=300, s-maxage=${sMaxAge}`),
  );
  headers.set("Content-Security-Policy", cspFor(hashes, styleHash));
  if (noindex) headers.set("X-Robots-Tag", "noindex, follow");
  if (lang) headers.set("Content-Language", lang);
  if (vary) headers.set("Vary", vary);
  return new Response(injectActivity(html), { status, headers });
}

async function injectActivityIntoResponse(response) {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/html")) return response;
  const html = await response.text();
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  headers.delete("content-encoding");
  return new Response(injectActivity(html), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/** Same-origin beacon proxy: tarayıcıdan gelen sınırlı alanları coğrafi bilgiyle iletir. */
/**
 * UTOPAY webhook'u ham gövde ve imza başlıklarıyla tire Worker'ına iletilir.
 * Gövde yeniden serileştirilmez; HMAC doğrulaması bozulmaz.
 */
const UTOPAY_WEBHOOK_PATH = "/api/webhooks/utopay";
const UTOPAY_WEBHOOK_TARGET = "https://tire.litxtech.com/payments/utopay/webhook";

async function proxyUtopayWebhook(request) {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set("Cache-Control", "no-store");
  if (request.method !== "POST") {
    headers.set("Allow", "POST");
    headers.set("Content-Type", "application/json; charset=utf-8");
    return new Response(JSON.stringify({ error: "method_not_allowed" }), { status: 405, headers });
  }

  const body = await request.arrayBuffer();
  if (body.byteLength === 0 || body.byteLength > 262144) {
    headers.set("Content-Type", "application/json; charset=utf-8");
    return new Response(JSON.stringify({ error: "invalid_body" }), { status: 400, headers });
  }

  const forwardHeaders = new Headers();
  for (const name of ["content-type", "x-utopay-signature", "x-utopay-event", "user-agent"]) {
    const value = request.headers.get(name);
    if (value) forwardHeaders.set(name, value);
  }
  forwardHeaders.set("content-type", "application/json");

  let upstream;
  try {
    upstream = await fetch(UTOPAY_WEBHOOK_TARGET, {
      method: "POST",
      headers: forwardHeaders,
      body,
    });
  } catch {
    headers.set("Content-Type", "application/json; charset=utf-8");
    return new Response(JSON.stringify({ error: "upstream_unreachable" }), { status: 502, headers });
  }

  const responseHeaders = new Headers(SECURITY_HEADERS);
  responseHeaders.set("Cache-Control", "no-store");
  responseHeaders.set(
    "Content-Type",
    upstream.headers.get("content-type") ?? "application/json; charset=utf-8"
  );
  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}

async function proxyActivity(request, ctx) {  const headers = new Headers(SECURITY_HEADERS);
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405, headers });
  }
  let payload = null;
  try {
    const text = await request.text();
    if (text.length > 4096) {
      return new Response("Payload too large", { status: 413, headers });
    }
    payload = JSON.parse(text);
  } catch {
    return new Response("Bad request", { status: 400, headers });
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return new Response("Bad request", { status: 400, headers });
  }
  const forward = {
    visitorId: payload.visitorId,
    type: payload.type,
    path: payload.path,
    // Birinci taraf aksiyonları (store_click gibi): ad ve küçük meta yükü
    // beyaz listede tutulur; alan sınırı 4096 baytlık gövde ile zaten sınırlı.
    name: typeof payload.name === "string" ? payload.name.slice(0, 60) : "",
    meta:
      payload.meta && typeof payload.meta === "object" && !Array.isArray(payload.meta)
        ? payload.meta
        : payload.metadata && typeof payload.metadata === "object" && !Array.isArray(payload.metadata)
          ? payload.metadata
          : {},
    durationMs: payload.durationMs,
    visitMs: payload.visitMs,
    pageChange: payload.pageChange === true,
    referrer: payload.referrer,
    query: payload.query,
    userAgent: request.headers.get("user-agent") ?? "",
    country: request.cf?.country ?? "",
    city: request.cf?.city ?? "",
  };
  const upstreamPromise = fetch(ACTIVITY_API_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(forward),
  }).catch(() => null);
  // İstemci sayfadan ayrılsa bile isteği tamamla; bildirim yarıda kesilmesin.
  if (ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(upstreamPromise);
    return new Response(null, { status: 204, headers });
  }
  const upstream = await upstreamPromise;
  return new Response(null, { status: upstream && upstream.ok ? 204 : 502, headers });
}

async function renderSeoPage(page) {
  const { html, jsonLd } = renderPage(page);
  const hashes = jsonLd ? [await sha256(jsonLd)] : [];
  // Duyuru sayfaları yayından hemen sonra tazelensin; geo sayfalarındaki
  // "Yeni duyurular" modülü de kısa sürede güncellensin.
  const sMaxAge =
    page.type === "announcements" || page.type === "announcement"
      ? 300
      : GEO_ANNOUNCEMENT_TYPES.has(page.type)
        ? 600
        : 3600;
  return htmlResponse(html, { status: 200, hashes, styleHash: INLINE_HEAD_CSS_HASH, lang: page.htmlLang, sMaxAge });
}

async function supabaseRpc(env, fn, body) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!env.SUPABASE_URL || !key) throw new Error("Supabase service not configured");
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: key, Authorization: `Bearer ${key}` },
    body: JSON.stringify(body || {}),
  });
  if (!res.ok) throw new Error(`RPC ${fn} failed: ${res.status}`);
  return res.json();
}

function refreshAnnouncementIndex(env) {
  const now = Date.now();
  const wait = announcementCache.indexOk ? ANNOUNCEMENTS_TTL_MS : ANNOUNCEMENTS_RETRY_MS;
  if (announcementCache.indexAt && now - announcementCache.indexAt < wait) return Promise.resolve();
  if (announcementPending.index) return announcementPending.index;
  const job = (async () => {
    try {
      const list = await supabaseRpc(env, "get_public_site_announcement_index", {});
      setAnnouncementIndex(Array.isArray(list) ? list : []);
      announcementCache.indexOk = true;
    } catch (err) {
      announcementCache.indexOk = false;
      console.error("announcement index sync failed", err && err.message ? err.message : err);
    } finally {
      announcementCache.indexAt = Date.now();
      announcementPending.index = null;
    }
  })();
  announcementPending.index = job;
  return job;
}

function refreshAnnouncementLocale(env, locale) {
  if (!ANNOUNCEMENT_LANG_CODES.includes(locale)) return Promise.resolve();
  const now = Date.now();
  const entry = announcementCache.locales.get(locale);
  const wait = entry && entry.ok ? ANNOUNCEMENTS_TTL_MS : ANNOUNCEMENTS_RETRY_MS;
  if (entry && now - entry.at < wait) return Promise.resolve();
  const pending = announcementPending.locales.get(locale);
  if (pending) return pending;
  const job = (async () => {
    let ok = false;
    try {
      const list = await supabaseRpc(env, "get_public_site_announcements", { p_locale: locale });
      setAnnouncements(locale, Array.isArray(list) ? list : []);
      ok = true;
    } catch (err) {
      console.error("announcement locale sync failed", locale, err && err.message ? err.message : err);
    } finally {
      announcementCache.locales.set(locale, { at: Date.now(), ok });
      announcementPending.locales.delete(locale);
    }
  })();
  announcementPending.locales.set(locale, job);
  return job;
}

async function syncAllAnnouncements(env) {
  await refreshAnnouncementIndex(env);
  await Promise.all(ANNOUNCEMENT_LANG_CODES.map((code) => refreshAnnouncementLocale(env, code)));
}

function xmlResponse(xml, { cache = "public, max-age=3600, s-maxage=86400" } = {}) {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set("Content-Type", "application/xml; charset=utf-8");
  headers.set("Cache-Control", cache);
  return new Response(xml, { status: 200, headers });
}

function textResponse(text) {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set("Content-Type", "text/plain; charset=utf-8");
  headers.set("Cache-Control", "public, max-age=3600, s-maxage=86400");
  return new Response(text, { status: 200, headers });
}

function feedResponse(xml) {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set("Content-Type", "application/rss+xml; charset=utf-8");
  headers.set("Cache-Control", "public, max-age=1800, s-maxage=3600");
  return new Response(xml, { status: 200, headers });
}

/** Yalnızca okuma istekleri açılış/JSON yollarına cevap üretir. */
function isReadMethod(method) {
  return method === "GET" || method === "HEAD";
}

/**
 * Digital Asset Links dosyaları: Google ve Apple yalnızca 200 + JSON ister,
 * sıkı cache başlığı doğrulama sonrası yeniden kontrolü yavaşlatmasın diye
 * kısa tutulur.
 */
function assetJsonResponse(body) {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set("Content-Type", "application/json");
  headers.set("Cache-Control", "public, max-age=300");
  return new Response(JSON.stringify(body, null, 2), { status: 200, headers });
}

// Açılış sayfasının satır içi script/style blokları CSP'ye hash ile girer.
// İçerik sabit olduğu için tek sefer hesaplanır.
let deepLinkHashes = null;
let appShareHashes = null;

/** Uygulamayı paylaş sayfası: tanıtım görseli, özellikler, mağaza rozetleri. */
async function appShareResponse() {
  if (!appShareHashes) {
    appShareHashes = [await sha256(APP_SHARE_SCRIPT), await sha256(APP_SHARE_STYLE)];
  }
  return htmlResponse(appShareHtml(), {
    hashes: [appShareHashes[0]],
    styleHash: appShareHashes[1],
    sMaxAge: 3600,
  });
}

async function sigoLandingResponse(request, pathname) {
  const url = new URL(request.url);
  const appPath = sigoAppPath(pathname) ?? "";
  // Açılış sayfası istek diline göre sunucuda yazılır; dil her cihaza
  // bağlama göre değiştiğinden yanıt uç önbelleğe alınmaz.
  const lang = pickLandingLanguage(request, url);
  if (!deepLinkHashes) {
    deepLinkHashes = [await sha256(SIGO_LANDING_SCRIPT), await sha256(SIGO_LANDING_STYLE)];
  }
  return htmlResponse(sigoLandingHtml(appPath, lang), {
    noindex: true,
    hashes: [deepLinkHashes[0]],
    styleHash: deepLinkHashes[1],
    lang,
    vary: "Accept-Language",
    cacheControl: "private, no-store",
    sMaxAge: 86400,
  });
}

function redirect(url, status = 301) {
  return new Response(null, {
    status,
    headers: {
      Location: url,
      "Cache-Control": "public, max-age=3600",
    },
  });
}

function withNoindex(response) {
  const headers = new Headers(response.headers);
  headers.set("X-Robots-Tag", "noindex, nofollow");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/** Sosyal giriş başlangıç noktası: yalnızca kendi Supabase authorize adresine 302. */
function ssoStart(rawTarget) {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set("Cache-Control", "no-store");
  let target = null;
  try {
    target = new URL(rawTarget ?? "");
  } catch {
    target = null;
  }
  if (
    !target ||
    target.protocol !== "https:" ||
    target.hostname !== SSO_ALLOWED_HOST ||
    target.pathname !== SSO_ALLOWED_PATH
  ) {
    return new Response("Not found", { status: 404, headers });
  }
  headers.set("Location", target.toString());
  return new Response(null, { status: 302, headers });
}

// ============================================================================
// Partner application handlers
// ============================================================================

// Halka açık başvuru uçları için izole başına basit sabit pencere sınırı.
// Amaç, anon erişimli form uçlarının depolama/kota doldurmak için seri
// çağrılarla kullanılmasını yavaşlatmak; normal başvuru hızını etkilemez.
const APPLY_RATE = new Map();
function allowApplyRate(request, action, limit, windowMs) {
  const ip = (
    request.headers.get("cf-connecting-ip") ||
    (request.headers.get("x-forwarded-for") || "").split(",")[0] ||
    "unknown"
  ).trim();
  const now = Date.now();
  if (APPLY_RATE.size > 5000) {
    for (const [key, entry] of APPLY_RATE) {
      if (entry.resetAt <= now) APPLY_RATE.delete(key);
    }
    if (APPLY_RATE.size > 5000) APPLY_RATE.clear();
  }
  const key = `${action}:${ip}`;
  const entry = APPLY_RATE.get(key);
  if (!entry || entry.resetAt <= now) {
    APPLY_RATE.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= limit) return false;
  entry.count += 1;
  return true;
}

const PARTNER_UPLOAD_EXT = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

async function handlePartnerApplicationSubmit(request, env) {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set("Content-Type", "application/json");

  if (!allowApplyRate(request, "apply-submit", 10, 10 * 60 * 1000)) {
    return new Response(JSON.stringify({ error: "Too many requests. Please try again later." }), { status: 429, headers });
  }

  if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    return new Response(JSON.stringify({ error: "Service not configured" }), { status: 503, headers });
  }

  let payload;
  try {
    const text = await request.text();
    if (text.length > 65536) {
      return new Response(JSON.stringify({ error: "Payload too large" }), { status: 413, headers });
    }
    payload = JSON.parse(text);
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), { status: 400, headers });
  }

  // Honeypot
  if (payload.website || payload._honeypot) {
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
  }

  const documents = Array.isArray(payload.documents) ? payload.documents : [];
  const ip = request.headers.get("cf-connecting-ip");
  const meta = {
    source_page: payload.source_page || null,
    utm: payload.utm || {},
    ip_hash: ip ? await sha256(ip) : null,
    user_agent: request.headers.get("user-agent") || "",
    cf_country: request.cf?.country || "",
    cf_city: request.cf?.city || "",
  };

  try {
    const rpcUrl = `${env.SUPABASE_URL}/rest/v1/rpc/submit_partner_application`;
    const res = await fetch(rpcUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      },
      body: JSON.stringify({
        p_payload: payload,
        p_documents: documents,
        p_meta: meta,
      }),
    });

    if (!res.ok) {
      console.error("Partner application RPC error:", res.status, await res.text().catch(() => ""));
      return new Response(JSON.stringify({ error: "Submission failed" }), { status: 500, headers });
    }

    const result = await res.json();
    return new Response(JSON.stringify(result), { status: 201, headers });
  } catch (err) {
    console.error("Partner application submit error:", err);
    return new Response(JSON.stringify({ error: "Internal error" }), { status: 500, headers });
  }
}

async function handlePartnerApplicationUpload(request, env) {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set("Content-Type", "application/json");

  if (!allowApplyRate(request, "apply-upload", 20, 10 * 60 * 1000)) {
    return new Response(JSON.stringify({ error: "Too many requests. Please try again later." }), { status: 429, headers });
  }

  if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    return new Response(JSON.stringify({ error: "Service not configured" }), { status: 503, headers });
  }

  const contentType = request.headers.get("content-type") || "";
  if (!contentType.includes("multipart/form-data")) {
    return new Response(JSON.stringify({ error: "Multipart required" }), { status: 400, headers });
  }

  // Gövdeyi ayrıştırmadan önce bildirilen boyutu sınırla: 5 MB dosya +
  // multipart başlıkları için makul üst sınır.
  const declared = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(declared) && declared > 6 * 1024 * 1024) {
    return new Response(JSON.stringify({ error: "File too large (max 5MB)" }), { status: 413, headers });
  }

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid multipart" }), { status: 400, headers });
  }

  const file = formData.get("file");
  if (!file || !(file instanceof File)) {
    return new Response(JSON.stringify({ error: "File required" }), { status: 400, headers });
  }

  if (file.size > 5 * 1024 * 1024) {
    return new Response(JSON.stringify({ error: "File too large (max 5MB)" }), { status: 413, headers });
  }

  const ext = PARTNER_UPLOAD_EXT[file.type];
  if (!ext) {
    return new Response(JSON.stringify({ error: "Invalid file type" }), { status: 400, headers });
  }

  const path = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;

  try {
    const arrayBuffer = await file.arrayBuffer();
    const uploadRes = await fetch(`${env.SUPABASE_URL}/storage/v1/object/partner-application-documents/${path}`, {
      method: "POST",
      headers: {
        "Content-Type": file.type,
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      },
      body: arrayBuffer,
    });

    if (!uploadRes.ok) {
      const errText = await uploadRes.text();
      console.error("Storage upload error:", errText);
      return new Response(JSON.stringify({ error: "Upload failed" }), { status: 500, headers });
    }

    return new Response(JSON.stringify({
      path,
      name: String(file.name || "").slice(0, 200),
      mime_type: file.type,
      size_bytes: file.size,
    }), { status: 201, headers });
  } catch (err) {
    console.error("Upload handler error:", err);
    return new Response(JSON.stringify({ error: "Internal error" }), { status: 500, headers });
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // UTOPAY panelinde kayıtlı adres www.sigochat.com'dur. Bu yol kanonik
    // host yönlendirmesinden önce işlenir; POST gövdesi korunur.
    if (url.pathname === UTOPAY_WEBHOOK_PATH || url.pathname === `${UTOPAY_WEBHOOK_PATH}/`) {
      return proxyUtopayWebhook(request);
    }

    // Doğrulama dosyaları her host'tan 200 döner; kanonik yönlendirmeden önce
    // gelir çünkü Google ve Apple dosyayı ilanın yapıldığı host'ta arar.
    if (isReadMethod(request.method) && WELL_KNOWN_JSON[url.pathname]) {
      return assetJsonResponse(WELL_KNOWN_JSON[url.pathname]);
    }

    if (LEGACY_HOSTS.has(url.hostname)) {
      return redirect(`https://${CANONICAL_HOST}${url.pathname}${url.search}`);
    }

    if (url.protocol === "http:") {
      return redirect(`https://${url.hostname}${url.pathname}${url.search}`);
    }

    if (url.pathname === APP_PREFIX) {
      return redirect(`https://${url.hostname}${APP_PREFIX}/${url.search}`);
    }

    // Uygulamayı paylaş sayfası. `/sigo/*` açılış sayfasından önce gelir:
    // paylaşılan bağlantı uygulamayı açmaya çalışmaz, tanıtım sayfasını
    // gösterir. Uygulama kurulu cihazlarda universal/app link yine uygulamayı
    // açar; uygulama `/sigo/app` yolunu kendi paylaş sayfasına yönlendirir.
    if (url.pathname === APP_SHARE_PATH || url.pathname === `${APP_SHARE_PATH}/`) {
      if (!isReadMethod(request.method)) {
        return new Response("Method Not Allowed", {
          status: 405,
          headers: { ...SECURITY_HEADERS, Allow: "GET, HEAD" },
        });
      }
      return appShareResponse();
    }

    // /sigo/* uygulama açılış sayfası. Yol eşleşmesi sunucuda doğrulanır;
    // tanınmayan alt yollar genel açılış sayfasına düşer (uygulamanın kendi
    // catch-all rotası oradan devam eder), 404 üretmez.
    if (url.pathname === DEEP_LINK_PREFIX || url.pathname.startsWith(`${DEEP_LINK_PREFIX}/`)) {
      if (!isReadMethod(request.method)) {
        return new Response("Method Not Allowed", {
          status: 405,
          headers: { ...SECURITY_HEADERS, Allow: "GET, HEAD" },
        });
      }
      return sigoLandingResponse(request, url.pathname);
    }

    const method = request.method;
    const isRead = method === "GET" || method === "HEAD";

    // Partner application endpoints
    if (url.pathname === "/apply/submit" && method === "POST") {
      return handlePartnerApplicationSubmit(request, env);
    }
    if (url.pathname === "/apply/upload" && method === "POST") {
      return handlePartnerApplicationUpload(request, env);
    }

    if (url.pathname === ACTIVITY_PROXY_PATH) {
      return proxyActivity(request, ctx);
    }

    if (isRead && url.pathname === SSO_START_PATH) {
      return ssoStart(url.searchParams.get("to"));
    }

    // Root always points at the English homepage (x-default). There is no
    // IP- or Accept-Language-based redirect; every locale stays crawlable.
    if (url.pathname === "/") {
      return redirect(`https://${url.hostname}/en/${url.search}`);
    }

    if (isRead && url.pathname === "/robots.txt") {
      return textResponse(robotsTxt());
    }

    if (isRead && url.pathname === "/feed.xml") {
      return feedResponse(feedXml());
    }

    if (isRead && (url.pathname === "/sitemap.xml" || url.pathname === "/sitemap_index.xml")) {
      await syncAllAnnouncements(env);
      return xmlResponse(buildSitemapIndex());
    }

    if (isRead && url.pathname.startsWith("/sitemaps/")) {
      const name = url.pathname.slice("/sitemaps/".length);
      if (LEGACY_SITEMAPS.has(name)) {
        return redirect(`https://${url.hostname}/sitemap.xml`);
      }
      if (/^[a-z-]+\.xml$/.test(name)) {
        if (name === "announcements.xml") await syncAllAnnouncements(env);
        const xml = sitemapXml(name);
        if (xml) return xmlResponse(xml);
      }
      return new Response("Not found", { status: 404, headers: SECURITY_HEADERS });
    }

    // Duyuru bölümü yolları için veriyi sayfa çözümlemesinden önce yükle.
    const announcementLocale = isRead ? announcementRouteLocale(url.pathname) : null;
    if (announcementLocale) {
      await refreshAnnouncementIndex(env);
      await refreshAnnouncementLocale(env, announcementLocale);
    }

    if (isRead && isSeoRoute(url.pathname)) {
      if (!url.pathname.endsWith("/")) {
        return redirect(`https://${url.hostname}${url.pathname}/${url.search}`);
      }
      const page = resolvePath(url.pathname);
      if (page) {
        if (GEO_ANNOUNCEMENT_TYPES.has(page.type)) {
          await refreshAnnouncementLocale(env, page.lang.code);
        }
        return renderSeoPage(page);
      }
    }

    if (isRead) {
      const legacyTarget = legacyRedirectTarget(url.pathname);
      if (legacyTarget) {
        return redirect(`https://${url.hostname}${legacyTarget}${url.search}`);
      }
    }

    const response = await env.ASSETS.fetch(request);
    const isAppPath = url.pathname === APP_PREFIX || url.pathname.startsWith(`${APP_PREFIX}/`);

    // Client-side routes inside the web app fall back to its SPA shell.
    if (
      response.status === 404 &&
      isRead &&
      url.pathname.startsWith(`${APP_PREFIX}/`) &&
      !/\/[^/]+\.[^/]+$/.test(url.pathname) &&
      (request.headers.get("accept") ?? "").includes("text/html")
    ) {
      const shellUrl = new URL(`${APP_PREFIX}/index.html`, url);
      const shell = await env.ASSETS.fetch(
        new Request(shellUrl.toString(), {
          method: "GET",
          headers: request.headers,
        }),
      );
      return injectActivityIntoResponse(withNoindex(shell));
    }

    if (isAppPath) {
      const noindexed = withNoindex(response);
      if (isRead) return injectActivityIntoResponse(noindexed);
      return noindexed;
    }

    if (
      response.status === 404 &&
      isRead &&
      ((request.headers.get("accept") ?? "").includes("text/html") ||
        (response.headers.get("content-type") ?? "").includes("text/html"))
    ) {
      return htmlResponse(renderNotFound(url.pathname), {
        status: 404,
        noindex: true,
        styleHash: INLINE_HEAD_CSS_HASH,
      });
    }

    if (isRead && (response.headers.get("content-type") ?? "").includes("text/html")) {
      return await injectActivityIntoResponse(response);
    }

    return response;
  },
};
