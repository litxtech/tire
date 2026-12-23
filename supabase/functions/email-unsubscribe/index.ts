import { renderSigoEmail } from '../_shared/email-theme.ts';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, accept',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UNSUBSCRIBE_PAGE = 'https://sigochat.com/unsubscribe/';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function htmlResponse(html: string, status = 200) {
  return new Response(html, {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function page(title: string, intro: string[], note?: string) {
  return renderSigoEmail({
    preheader: `${title} — Sigo`,
    badge: 'EMAIL PREFERENCES',
    title,
    intro,
    note,
    footerNote: 'This page is provided so you can manage your Sigo email preferences.',
    supportText: 'Need help?',
    supportLabel: 'Sigo Support',
  });
}

async function applyUnsubscribe(token: string) {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const res = await fetch(`${supabaseUrl}/rest/v1/rpc/email_unsubscribe_with_token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
    },
    body: JSON.stringify({ p_token: token }),
  });
  let payload: Record<string, unknown> | null = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }
  if (!res.ok) {
    console.error('Unsubscribe RPC error:', res.status, payload);
    return { ok: false, reason: 'error' } as {
      ok?: boolean;
      reason?: string;
      masked_email?: string;
      already?: boolean;
    };
  }
  return (payload || { ok: false, reason: 'error' }) as {
    ok?: boolean;
    reason?: string;
    masked_email?: string;
    already?: boolean;
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  const url = new URL(req.url);
  let token = url.searchParams.get('token') || '';

  // Public links and e-mail clients land on the branded page on sigochat.com.
  if (req.method === 'GET') {
    const target = new URL(UNSUBSCRIBE_PAGE);
    if (UUID_RE.test(token.trim())) target.searchParams.set('token', token.trim());
    const lang = (url.searchParams.get('lang') || '').toLowerCase();
    if (lang === 'en' || lang === 'tr') target.searchParams.set('lang', lang);
    return new Response(null, {
      status: 302,
      headers: { ...CORS_HEADERS, Location: target.toString(), 'Cache-Control': 'no-store' },
    });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, reason: 'method_not_allowed' }, 405);
  }

  let isOneClick = false;
  let wantsJson = false;
  const raw = await req.text().catch(() => '');
  const contentType = (req.headers.get('content-type') || '').toLowerCase();
  const accept = (req.headers.get('accept') || '').toLowerCase();

  if (contentType.includes('application/json') || raw.trim().startsWith('{')) {
    wantsJson = true;
    try {
      const parsed = JSON.parse(raw);
      if (!token && parsed && typeof parsed.token === 'string') token = parsed.token;
    } catch {
      return jsonResponse({ ok: false, reason: 'invalid_request' }, 400);
    }
  } else {
    isOneClick = /List-Unsubscribe=One-Click/i.test(raw);
    if (!token) {
      try {
        const params = new URLSearchParams(raw);
        token = params.get('token') || '';
      } catch {
        // ignore malformed bodies
      }
    }
  }

  if (accept.includes('application/json')) wantsJson = true;

  token = token.trim();
  if (!UUID_RE.test(token)) {
    if (wantsJson) return jsonResponse({ ok: false, reason: 'invalid_token' }, 400);
    return htmlResponse(page('Invalid link', ['The email mute link appears to be missing or invalid. You can try the button in the email again or contact us.']), 400);
  }

  const result = await applyUnsubscribe(token);

  if (isOneClick && !accept.includes('text/html')) {
    if (!result.ok) return new Response('Mute failed', { status: 500, headers: CORS_HEADERS });
    return new Response('Muted', {
      status: 200,
      headers: { ...CORS_HEADERS, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  if (wantsJson) {
    if (!result.ok) {
      if (result.reason === 'not_found') return jsonResponse({ ok: false, reason: 'not_found' }, 404);
      if (result.reason === 'invalid_token') return jsonResponse({ ok: false, reason: 'invalid_token' }, 400);
      return jsonResponse({ ok: false, reason: 'error' }, 500);
    }
    return jsonResponse({
      ok: true,
      already: Boolean(result.already),
      masked_email: result.masked_email || null,
    });
  }

  if (!result.ok) {
    if (result.reason === 'not_found') {
      return htmlResponse(page('Invalid link', ['This email mute link is no longer valid. You can try reopening the link from the email.']), 404);
    }
    return htmlResponse(page('Something went wrong', ['We could not save your email preference right now. Please try again in a few minutes.']), 500);
  }

  const masked = result.masked_email ? ` (${result.masked_email})` : '';
  return htmlResponse(page(
    result.already ? 'Emails are already muted' : 'These emails are muted',
    [
      result.already
        ? `The email address${masked} was already muted for Sigo emails.`
        : `The email address${masked} has been muted for Sigo promotional and informational emails.`,
      'You will no longer receive these automatic emails. Security and verification emails related to your account will continue to be sent.',
    ],
  ));
});
