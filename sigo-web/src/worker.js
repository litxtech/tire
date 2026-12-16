import { SITE, ASSET_VERSION } from "./seo/config.mjs";
import { INLINE_HEAD_CSS_HASH } from "./seo/inline-css.mjs";
import { resolvePath, isSeoRoute } from "./seo/routes.mjs";
import { renderPage, renderNotFound } from "./seo/render.mjs";
import { buildSitemapIndex, sitemapXml, robotsTxt } from "./seo/sitemaps.mjs";
import { feedXml } from "./seo/feed.mjs";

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

// Ziyaretçi etkinliği: tarayıcı yalnızca kendi origin'ine konuşur; ülke/şehir
// Cloudflare request.cf'den eklenip tire.litxtech.com Worker'ına iletilir.
const ACTIVITY_SCRIPT_PATH = "/activity.js";
const ACTIVITY_PROXY_PATH = "/activity/web";
const ACTIVITY_API_URL = "https://tire.litxtech.com/activity/web";
const ACTIVITY_SCRIPT_TAG = `<script src="${ACTIVITY_SCRIPT_PATH}?v=${ASSET_VERSION}" defer></script>`;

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
      ? " https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com"
      : "",
    SITE.analytics.metrica ? " https://mc.yandex.ru https://mc.yandex.com" : "",
  ].join("");
  const img = [
    SITE.analytics.ga4 || SITE.analytics.gtm
      ? " https://www.google-analytics.com https://www.googletagmanager.com"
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
  // Cloudflare may inject its cookieless Web Analytics beacon at the edge.
  const edgeScript = " https://static.cloudflareinsights.com";
  const edgeConnect = " https://cloudflareinsights.com";
  const styleSources = styleHash ? `'self' 'sha256-${styleHash}'` : "'self'";
  return [
    "default-src 'self'",
    `img-src 'self' data: blob:${analytics.img}`,
    `style-src ${styleSources}`,
    `script-src ${scriptSources}${edgeScript}`,
    `connect-src 'self'${analytics.connect}${edgeConnect}`,
    "font-src 'self'",
    "media-src 'self' blob:",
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

function htmlResponse(html, { status = 200, hashes = [], styleHash = null, noindex = false, lang } = {}) {
  const headers = new Headers(SECURITY_HEADERS);
  headers.set("Content-Type", "text/html; charset=utf-8");
  headers.set("Cache-Control", status >= 400 ? "no-store" : "public, max-age=300, s-maxage=3600");
  headers.set("Content-Security-Policy", cspFor(hashes, styleHash));
  if (noindex) headers.set("X-Robots-Tag", "noindex, follow");
  if (lang) headers.set("Content-Language", lang);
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
async function proxyActivity(request, ctx) {
  const headers = new Headers(SECURITY_HEADERS);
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
  return htmlResponse(html, { status: 200, hashes, styleHash: INLINE_HEAD_CSS_HASH, lang: page.htmlLang });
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

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (LEGACY_HOSTS.has(url.hostname)) {
      return redirect(`https://${CANONICAL_HOST}${url.pathname}${url.search}`);
    }

    if (url.protocol === "http:") {
      return redirect(`https://${url.hostname}${url.pathname}${url.search}`);
    }

    if (url.pathname === APP_PREFIX) {
      return redirect(`https://${url.hostname}${APP_PREFIX}/${url.search}`);
    }

    const method = request.method;
    const isRead = method === "GET" || method === "HEAD";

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
      return xmlResponse(buildSitemapIndex());
    }

    if (isRead && url.pathname.startsWith("/sitemaps/")) {
      const name = url.pathname.slice("/sitemaps/".length);
      if (/^[a-z-]+\.xml$/.test(name)) {
        const xml = sitemapXml(name);
        if (xml) return xmlResponse(xml);
      }
      return new Response("Not found", { status: 404, headers: SECURITY_HEADERS });
    }

    if (isRead && isSeoRoute(url.pathname)) {
      if (!url.pathname.endsWith("/")) {
        return redirect(`https://${url.hostname}${url.pathname}/${url.search}`);
      }
      const page = resolvePath(url.pathname);
      if (page) return renderSeoPage(page);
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
