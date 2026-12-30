/**
 * Sigo Yönetim Paneli — admin.sigochat.com edge worker.
 *
 * 1) admin/dist içindeki SPA dosyalarını güvenlik başlıklarıyla sunar.
 * 2) Yönetim sayfalarını (HTML gezinmelerini) HMAC imzalı, HttpOnly kapı
 *    çerezine bağlar. Çerez yalnızca Supabase oturumu sunucuda admin_me ile
 *    doğrulandıktan sonra verilir.
 *    Böylece yetkili yönetici hesabı olmayan hiç kimse panel kabuğunu bile
 *    açamaz; tüm veri çağrıları ayrıca Supabase RPC'lerinde admin_require
 *    ile korunmaya devam eder.
 */

const COOKIE_NAME = 'sigo_admin_gate';
const GATE_TTL_SECONDS = 12 * 60 * 60;
const PUBLIC_ROUTES = new Set(['/login', '/reset-password']);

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
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://tire.litxtech.com wss://*.livekit.cloud https://*.livekit.cloud",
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

function encodeBase64Url(bytes) {
  let binary = '';
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (const byte of view) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Url(value) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function applySecurity(headers) {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
  return headers;
}

function securedResponse(body, init = {}) {
  const headers = applySecurity(new Headers(init.headers || {}));
  return new Response(body, { ...init, headers });
}

function jsonResponse(payload, status) {
  return securedResponse(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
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

function parseCookies(header) {
  const result = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (name) result[name] = value;
  }
  return result;
}

function decodeJwtPayload(token) {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    return JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[1])));
  } catch {
    return null;
  }
}

async function hmacKey(secret) {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function issueGateToken(secret, uid) {
  const expires = Math.floor(Date.now() / 1000) + GATE_TTL_SECONDS;
  const payload = encodeBase64Url(new TextEncoder().encode(`${uid}|${expires}`));
  const key = await hmacKey(secret);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return `${payload}.${encodeBase64Url(new Uint8Array(signature))}`;
}

async function verifyGateToken(secret, token) {
  if (!secret || !token || token.length > 512) return false;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return false;
  try {
    const key = await hmacKey(secret);
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      decodeBase64Url(signature),
      new TextEncoder().encode(payload)
    );
    if (!valid) return false;
    const decoded = new TextDecoder().decode(decodeBase64Url(payload));
    const [uid, expiresRaw] = decoded.split('|');
    const expires = Number(expiresRaw);
    if (!uid || !Number.isFinite(expires) || expires <= Math.floor(Date.now() / 1000)) return false;
    return /^[0-9a-f-]{36}$/i.test(uid);
  } catch {
    return false;
  }
}

function isSpaRoute(pathname) {
  if (pathname.startsWith('/assets/')) return false;
  if (pathname.startsWith('/__gate/')) return false;
  return !/\.[a-zA-Z0-9]+$/.test(pathname);
}

async function handleGateSession(request, env) {
  const header = request.headers.get('authorization') || '';
  if (!header.toLowerCase().startsWith('bearer ')) return jsonResponse({ error: 'unauthorized' }, 401);
  const accessToken = header.slice(7).trim();
  if (!accessToken || accessToken.length > 4096) return jsonResponse({ error: 'unauthorized' }, 401);

  const claims = decodeJwtPayload(accessToken);
  if (!claims || typeof claims.sub !== 'string' || !claims.sub) {
    return jsonResponse({ error: 'unauthorized' }, 401);
  }
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    return jsonResponse({ error: 'gate_not_configured' }, 503);
  }
  if (!env.ADMIN_GATE_SECRET) {
    return jsonResponse({ error: 'gate_not_configured' }, 503);
  }

  let supabaseResponse;
  try {
    supabaseResponse = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/admin_me`, {
      method: 'POST',
      headers: {
        apikey: env.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
    });
  } catch {
    return jsonResponse({ error: 'verification_unavailable' }, 503);
  }

  if (!supabaseResponse.ok) {
    return jsonResponse({ error: 'forbidden' }, supabaseResponse.status === 401 ? 401 : 403);
  }

  let me;
  try {
    me = await supabaseResponse.json();
  } catch {
    return jsonResponse({ error: 'forbidden' }, 403);
  }

  if (!me || me.user_id !== claims.sub || me.active !== true) {
    return jsonResponse({ error: 'forbidden' }, 403);
  }

  const gateToken = await issueGateToken(env.ADMIN_GATE_SECRET, claims.sub);
  return securedResponse(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Set-Cookie': `${COOKIE_NAME}=${gateToken}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${GATE_TTL_SECONDS}`,
    },
  });
}

function handleGateLogout() {
  return securedResponse(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Set-Cookie': `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`,
    },
  });
}

/**
 * Özel fotoğraf orijinalini aynı köken üzerinden medya işçisine aktarır.
 * Tarayıcı admin.sigochat.com dışına yetkili GET yaparken CORS engeline
 * takılmasın diye kullanılır; yetki, kapı çerezi + yöneticinin Supabase
 * jetonu ile medya işçisinde ayrıca doğrulanır.
 */
async function handlePrivatePhotoProxy(request, env, url) {
  const cookies = parseCookies(request.headers.get('cookie'));
  const allowed = await verifyGateToken(env.ADMIN_GATE_SECRET, cookies[COOKIE_NAME]);
  if (!allowed) return jsonResponse({ error: 'unauthorized' }, 401);

  const header = request.headers.get('authorization') || '';
  if (!header.toLowerCase().startsWith('bearer ')) {
    return jsonResponse({ error: 'unauthorized' }, 401);
  }
  const photoId = url.pathname.slice('/__media/private-photo/'.length).replace(/\/+$/, '');
  if (!/^[0-9a-f-]{36}$/i.test(photoId)) return textResponse('Not Found', 404);

  const baseUrl = (env.MEDIA_API_URL || 'https://tire.litxtech.com').replace(/\/+$/, '');
  let upstream;
  try {
    upstream = await fetch(`${baseUrl}/admin/private-photo/${photoId}`, {
      method: request.method,
      headers: { authorization: header },
    });
  } catch {
    return jsonResponse({ error: 'media_unavailable' }, 502);
  }
  if (!upstream.ok) {
    const status = [400, 401, 403, 404, 503].includes(upstream.status) ? upstream.status : 502;
    return jsonResponse({ error: 'media_unavailable' }, status);
  }

  const headers = new Headers();
  for (const name of ['content-type', 'content-length', 'etag', 'accept-ranges']) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  headers.set('Cache-Control', 'private, no-store');
  applySecurity(headers);
  return new Response(request.method === 'HEAD' ? null : upstream.body, {
    status: 200,
    headers,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return securedResponse(null, { status: 204, headers: { Allow: 'GET, HEAD, POST' } });
    }

    if (url.pathname === '/__gate/session') {
      if (request.method !== 'POST') return textResponse('Method Not Allowed', 405, { Allow: 'POST' });
      return handleGateSession(request, env);
    }
    if (url.pathname === '/__gate/logout') {
      if (request.method !== 'POST') return textResponse('Method Not Allowed', 405, { Allow: 'POST' });
      return handleGateLogout();
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return textResponse('Method Not Allowed', 405, { Allow: 'GET, HEAD' });
    }

    if (url.pathname.startsWith('/__media/private-photo/')) {
      return handlePrivatePhotoProxy(request, env, url);
    }

    if (url.pathname === '/robots.txt') {
      return textResponse('User-agent: *\nDisallow: /\n', 200);
    }

    const spaRoute = isSpaRoute(url.pathname);
    if (spaRoute && !PUBLIC_ROUTES.has(url.pathname)) {
      const cookies = parseCookies(request.headers.get('cookie'));
      const allowed = await verifyGateToken(env.ADMIN_GATE_SECRET, cookies[COOKIE_NAME]);
      if (!allowed) {
        return securedResponse(null, {
          status: 302,
          headers: { Location: '/login', 'Cache-Control': 'no-store' },
        });
      }
    }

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
