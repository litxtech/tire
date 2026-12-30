import type { ReferralLinkInfo } from './types';

const CODE_PATTERN = /^[A-Z0-9]{6,12}$/;
const TOKEN_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/**
 * Davet bağlantılarının kabul edildiği alan adları. `sigochat.com` açılış
 * sayfası ve Digital Asset Links kayıtları yayına girdiği için iki alan adı da
 * üretilmiş bağlantıları çözer; paylaşım metni hangisini üretirse üretsin
 * atıf kaybı olmaz.
 */
export const INVITE_SHARE_HOSTS = [
  'litxtech.com',
  'www.litxtech.com',
  'sigochat.com',
  'www.sigochat.com',
];
export const CLIPBOARD_INVITE_PREFIX = 'SIGO-INVITE:';

function normalizeCode(value: string | null | undefined): string | null {
  const code = (value ?? '').trim().toUpperCase();
  return CODE_PATTERN.test(code) ? code : null;
}

function normalizeToken(value: string | null | undefined): string | null {
  const token = (value ?? '').trim();
  return TOKEN_PATTERN.test(token) ? token.toLowerCase() : null;
}

/**
 * Davet bağlantılarını çözer:
 * - https://sigochat.com/sigo/invite/<CODE>?cid=<token>
 * - https://litxtech.com/sigo/invite/<CODE>?cid=<token>
 * - https://www.litxtech.com/sigo/invite/<CODE>
 * - sigo://invite/<CODE>?cid=<token>
 * - six7://invite/<CODE>
 * Davet dışındaki bağlantılarda null döner; onları mevcut yönlendirici işler.
 */
export function parseReferralLink(url: string | null | undefined): ReferralLinkInfo | null {
  if (!url) return null;
  const raw = url.trim();
  if (!raw) return null;

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }

  const query = parsed.searchParams;
  const token = normalizeToken(
    query.get('cid') ?? query.get('t') ?? query.get('token')
  );

  const scheme = parsed.protocol.replace(':', '').toLowerCase();
  const host = parsed.hostname.toLowerCase();
  const segments = parsed.pathname.split('/').filter(Boolean);

  if (scheme === 'sigo' || scheme === 'six7') {
    if (host === 'invite' && segments.length >= 1) {
      const code = normalizeCode(segments[0]);
      return code ? { code, token } : null;
    }
    if (segments[0]?.toLowerCase() === 'invite' && segments[1]) {
      const code = normalizeCode(segments[1]);
      return code ? { code, token } : null;
    }
    return null;
  }

  if ((scheme === 'https' || scheme === 'http') && INVITE_SHARE_HOSTS.includes(host)) {
    const normalized = segments.map((segment) => segment.toLowerCase());
    const inviteIndex = normalized[0] === 'sigo' ? 1 : 0;
    if (normalized[inviteIndex] !== 'invite') return null;
    const code = normalizeCode(segments[inviteIndex + 1]);
    return code ? { code, token } : null;
  }

  return null;
}

/** Panodaki `SIGO-INVITE:<CODE>:<TOKEN>` metnini çözer. */
export function parseClipboardInvite(value: string | null | undefined): ReferralLinkInfo | null {
  if (!value) return null;
  const text = value.trim();
  if (!text.toUpperCase().startsWith(CLIPBOARD_INVITE_PREFIX)) return null;
  const rest = text.slice(CLIPBOARD_INVITE_PREFIX.length);
  const [codePart, tokenPart] = rest.split(':');
  const code = normalizeCode(codePart);
  if (!code) return null;
  return { code, token: normalizeToken(tokenPart) };
}

/** Paylaşılabilir davet bağlantısına kampanya tıklama token'ı ekler. */
export function buildReferralLink(baseUrl: string, code: string, token?: string | null): string {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const link = `${base}${code}`;
  return token ? `${link}?cid=${encodeURIComponent(token)}` : link;
}

/** Uygulama içinde açılacak davet rotası. */
export function referralInvitePath(code: string, token?: string | null): string {
  const query = token ? `?cid=${encodeURIComponent(token)}` : '';
  return `/invite/${code.toUpperCase()}${query}`;
}
