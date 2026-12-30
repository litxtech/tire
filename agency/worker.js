/**
 * Sigo Ajans Portalı — agency.sigochat.com edge worker.
 *
 * Ajans paneli herkese açık bir giriş sayfasına sahiptir; bu yüzden yönetim
 * panelindeki HMAC kapı çerezi burada KULLANILMAZ. Tüm veriler Supabase
 * RPC'lerindedir ve her RPC `auth.uid()` üzerinden ajans üyeliğini/rolü
 * sunucuda doğrular (agency_require_member). Service role anahtarı istemcide
 * bulunmaz; bu worker yalnızca statik SPA dosyalarını güvenlik başlıklarıyla
 * sunar ve derin bağlantıları (/login, /payouts ...) index.html'e düşürür.
 */

const CSP = [
  "default-src 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  'upgrade-insecure-requests',
].join('; ');

const SECURITY_HEADERS = {
  'Content-Security-Policy': CSP,
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy':
    'accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()',
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
};

function applySecurity(headers) {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
  return headers;
}

function securedResponse(body, init = {}) {
  const headers = applySecurity(new Headers(init.headers || {}));
  return new Response(body, { ...init, headers });
}

function textResponse(body, status, extra = {}) {
  return securedResponse(body, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extra,
    },
  });
}

function isSpaRoute(pathname) {
  if (pathname.startsWith('/assets/')) return false;
  return !/\.[a-zA-Z0-9]+$/.test(pathname);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return securedResponse(null, { status: 204, headers: { Allow: 'GET, HEAD' } });
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return textResponse('Method Not Allowed', 405, { Allow: 'GET, HEAD' });
    }
    if (url.pathname === '/robots.txt') {
      return textResponse('User-agent: *\nDisallow: /\n', 200);
    }

    const spaRoute = isSpaRoute(url.pathname);
    let assetResponse;
    try {
      assetResponse = await env.ASSETS.fetch(request);
      if (assetResponse.status === 404 && spaRoute) {
        assetResponse = await env.ASSETS.fetch(new Request(new URL('/', url.origin).toString(), { method: 'GET' }));
      }
    } catch {
      return textResponse('Service Unavailable', 503);
    }

    if (assetResponse.status === 404) {
      return textResponse('Not Found', 404);
    }

    const headers = applySecurity(new Headers(assetResponse.headers));
    if (spaRoute || url.pathname === '/' || url.pathname === '/index.html') {
      headers.set('Cache-Control', 'no-store, max-age=0');
      headers.set('Pragma', 'no-cache');
      headers.delete('ETag');
      headers.delete('Last-Modified');
    } else if (url.pathname.startsWith('/assets/')) {
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    } else {
      headers.set('Cache-Control', 'no-store');
    }

    return new Response(request.method === 'HEAD' ? null : assetResponse.body, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers,
    });
  },
};
