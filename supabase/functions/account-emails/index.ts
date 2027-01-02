import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import nodemailer from 'https://esm.sh/nodemailer@6.9.8';
import { renderSigoEmail } from '../_shared/email-theme.ts';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const CODE_TTL_MS = 10 * 60 * 1000;
const CODE_WINDOW_MS = 15 * 60 * 1000;
const MAX_CODES_PER_WINDOW = 5;
const MAX_CODE_ATTEMPTS = 5;
const SYNTHETIC_EMAIL_RE = /^(personal\+[a-z0-9]{16,32}@agency\.sigochat\.com|unlinked\+[a-z0-9]{16,32}@id\.sigochat\.com)$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CODE_RE = /^\d{6}$/;

const SMTP_HOST = Deno.env.get('SMTP_HOST') || 'smtp.hostinger.com';
const SMTP_PORT = parseInt(Deno.env.get('SMTP_PORT') || '465');
const SMTP_USER = Deno.env.get('SMTP_USER') || 'noreply@litxtech.com';
const SMTP_PASS = Deno.env.get('SMTP_PASS') || '';
const FROM_EMAIL = Deno.env.get('FROM_EMAIL') || 'noreply@litxtech.com';
const FROM_NAME = Deno.env.get('FROM_NAME') || 'Sigo';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function errorResponse(code: string, status: number) {
  return jsonResponse({ error: code }, status);
}

function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length < 3 || email.length > 254) return null;
  if (!EMAIL_RE.test(email)) return null;
  if (SYNTHETIC_EMAIL_RE.test(email)) return null;
  return email;
}

function isSyntheticEmail(value: string | null | undefined): boolean {
  return Boolean(value && SYNTHETIC_EMAIL_RE.test(value.trim().toLowerCase()));
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function cleanLanguage(value: unknown): 'tr' | 'en' {
  return typeof value === 'string' && value.toLowerCase().startsWith('tr') ? 'tr' : 'en';
}

function generateCode(): string {
  const buffer = new Uint32Array(1);
  crypto.getRandomValues(buffer);
  return String(100000 + (buffer[0] % 900000));
}

function generateUnlinkedPlaceholderEmail(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `unlinked+${hex}@id.sigochat.com`;
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashCode(pepper: string, purpose: string, email: string, userId: string, code: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(pepper),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(`${purpose}:${email}:${userId}:${code}`)
  );
  return toHex(signature);
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

type MailPurpose = 'link' | 'reset';

let transporter: ReturnType<typeof nodemailer.createTransport> | null = null;

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_PORT === 465,
      auth: {
        user: SMTP_USER,
        pass: SMTP_PASS,
      },
    });
  }
  return transporter;
}

async function sendCodeEmail(email: string, code: string, purpose: MailPurpose, language: 'tr' | 'en') {
  const isLink = purpose === 'link';
  const copy = language === 'tr'
    ? {
        subject: isLink ? 'Sigo — E-posta doğrulama kodunuz' : 'Sigo — Şifre sıfırlama kodunuz',
        preheader: '6 haneli kodunuz hazır.',
        badge: isLink ? 'E-POSTA DOĞRULAMA' : 'ŞİFRE SIFIRLAMA',
        title: isLink ? 'E-posta adresinizi doğrulayın' : 'Şifrenizi sıfırlayın',
        intro: isLink
          ? [
              'Bu e-posta adresini Sigo hesabınıza bağlamak için aşağıdaki 6 haneli kodu uygulamadaki alana girin.',
            ]
          : [
              'Sigo hesabınızın şifresini sıfırlamak için aşağıdaki 6 haneli kodu uygulamadaki alana girin.',
            ],
        tokenLabel: isLink ? 'DOĞRULAMA KODU' : 'SIFIRLAMA KODU',
        note: isLink
          ? 'Kod 10 dakika geçerlidir. Bu isteği siz yapmadıysanız bu e-postayı yok sayabilirsiniz.'
          : 'Kod 10 dakika geçerlidir. Bu isteği siz yapmadıysanız şifreniz değişmeyecektir.',
        footerNote: 'Bu işlemsel e-posta Sigo tarafından gönderildi.',
      }
    : {
        subject: isLink ? 'Sigo — Your email verification code' : 'Sigo — Your password reset code',
        preheader: 'Your 6-digit code is ready.',
        badge: isLink ? 'EMAIL VERIFICATION' : 'PASSWORD RESET',
        title: isLink ? 'Verify your email address' : 'Reset your password',
        intro: isLink
          ? [
              'Enter the 6-digit code below in the app to link this email address to your Sigo account.',
            ]
          : [
              'Enter the 6-digit code below in the app to reset the password for your Sigo account.',
            ],
        tokenLabel: isLink ? 'VERIFICATION CODE' : 'RESET CODE',
        note: isLink
          ? 'This code is valid for 10 minutes. If you did not request this, you can ignore this email.'
          : 'This code is valid for 10 minutes. If you did not request this, your password will not change.',
        footerNote: 'This transactional email was sent by Sigo.',
      };

  const html = renderSigoEmail({
    preheader: `${copy.preheader} — Sigo`,
    badge: copy.badge,
    title: copy.title,
    intro: copy.intro,
    token: code,
    tokenLabel: copy.tokenLabel,
    note: copy.note,
    footerNote: copy.footerNote,
    showStoreBadges: false,
  });

  const text = `${copy.title}\n\n${copy.intro[0]}\n\n${code}\n\n${copy.note}`;

  await getTransporter().sendMail({
    from: `${FROM_NAME} <${FROM_EMAIL}>`,
    to: email,
    subject: copy.subject,
    html,
    text,
  });
}

interface LinkedEmailRow {
  id: string;
  user_id: string;
  email: string;
  verified_at: string | null;
  created_at: string;
}

interface CodeRow {
  id: string;
  user_id: string;
  email: string;
  purpose: string;
  code_hash: string;
  expires_at: string;
  attempts: number;
  created_at: string;
}

type AdminUser = {
  id: string;
  email?: string | null;
  banned_until?: string | null;
  identities?: Array<{
    id?: string;
    identity_id?: string;
    provider?: string;
    identity_data?: Record<string, unknown> | null;
    created_at?: string;
    last_sign_in_at?: string | null;
  }> | null;
};

type SessionTokens = { access_token: string; refresh_token: string };

async function passwordGrant(
  supabaseUrl: string,
  anonKey: string,
  email: string,
  password: string,
  expectedUserId: string
): Promise<{ status: 'ok'; tokens: SessionTokens } | { status: 'rate_limited' } | { status: 'email_not_confirmed' } | { status: 'user_banned' } | { status: 'invalid' }> {
  let response: Response;
  try {
    response = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });
  } catch {
    return { status: 'invalid' };
  }
  if (response.status === 429) return { status: 'rate_limited' };
  const data = await response.json().catch(() => null) as {
    access_token?: string;
    refresh_token?: string;
    user?: { id?: string };
    error_code?: string;
    error?: string;
    msg?: string;
    error_description?: string;
  } | null;
  if (response.ok && data?.access_token && data?.refresh_token && data.user?.id === expectedUserId) {
    return {
      status: 'ok',
      tokens: { access_token: data.access_token, refresh_token: data.refresh_token },
    };
  }
  const combined = `${data?.error_code ?? ''} ${data?.error ?? ''} ${data?.msg ?? ''} ${data?.error_description ?? ''}`.toLowerCase();
  if (combined.includes('rate limit') || combined.includes('over_request_rate_limit')) return { status: 'rate_limited' };
  if (combined.includes('email_not_confirmed') || combined.includes('email not confirmed')) return { status: 'email_not_confirmed' };
  if (combined.includes('user_banned') || combined.includes('banned')) return { status: 'user_banned' };
  return { status: 'invalid' };
}

async function loadAuthUser(admin: SupabaseClient, userId: string): Promise<AdminUser | null> {
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data?.user) return null;
  return data.user as unknown as AdminUser;
}

function identityUsername(identityData: Record<string, unknown> | null | undefined): string | null {
  if (!identityData) return null;
  const candidates = [
    identityData.user_name,
    identityData.preferred_username,
    identityData.username,
    identityData.name,
    identityData.full_name,
  ];
  for (const value of candidates) {
    if (typeof value === 'string' && value.trim()) return value.trim().slice(0, 80);
  }
  return null;
}

function identityEmail(identityData: Record<string, unknown> | null | undefined): string | null {
  if (!identityData) return null;
  const candidates = [identityData.email, identityData.preferred_email];
  for (const value of candidates) {
    if (typeof value === 'string' && value.trim()) return value.trim().toLowerCase();
  }
  return null;
}

async function buildState(admin: SupabaseClient, userId: string) {
  const authUser = await loadAuthUser(admin, userId);
  if (!authUser) return null;

  const { data: emailRows, error: emailError } = await admin
    .from('account_emails')
    .select('id, user_id, email, verified_at, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });
  if (emailError) throw emailError;

  const rows = (emailRows ?? []) as LinkedEmailRow[];
  const primaryEmail = normalizeEmail(authUser.email ?? '') ?? '';
  const emails = rows
    .filter((row) => !isSyntheticEmail(row.email))
    .map((row) => ({
      id: row.id,
      email: row.email,
      verified: Boolean(row.verified_at),
      isPrimary: primaryEmail !== '' && row.email === primaryEmail,
      createdAt: row.created_at,
    }));

  const seenIdentityIds = new Set<string>();
  const identities = (authUser.identities ?? [])
    .filter((identity) => {
      const provider = typeof identity.provider === 'string' ? identity.provider : '';
      return provider !== '' && provider !== 'email';
    })
    .filter((identity) => {
      const id = String(identity.identity_id || identity.id || '');
      if (!id || seenIdentityIds.has(id)) return false;
      seenIdentityIds.add(id);
      return true;
    })
    .map((identity) => {
      const data = identity.identity_data ?? null;
      return {
        id: String(identity.identity_id || identity.id || ''),
        provider: String(identity.provider || ''),
        email: identityEmail(data),
        username: identityUsername(data),
        createdAt: identity.created_at ?? null,
        lastSignInAt: identity.last_sign_in_at ?? null,
      };
    });

  const accountIdentities = identities.filter((identity) => identity.id !== '');
  const methodCount = emails.length + accountIdentities.length;

  return {
    ok: true as const,
    emails,
    identities: accountIdentities,
    methodCount,
    canRemoveAny: methodCount > 1,
  };
}

async function requireUser(req: Request, admin: SupabaseClient): Promise<{ id: string } | Response> {
  const authHeader = req.headers.get('Authorization') || '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    return errorResponse('unauthorized', 401);
  }
  const token = authHeader.slice(7).trim();
  if (!token) return errorResponse('unauthorized', 401);
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user?.id) return errorResponse('unauthorized', 401);
  return { id: data.user.id };
}

async function countRecentCodes(
  admin: SupabaseClient,
  userId: string,
  purpose: MailPurpose
): Promise<number> {
  const threshold = new Date(Date.now() - CODE_WINDOW_MS).toISOString();
  const { count, error } = await admin
    .from('account_email_codes')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('purpose', purpose)
    .gte('created_at', threshold);
  if (error) throw error;
  return count ?? 0;
}

async function deleteCodes(
  admin: SupabaseClient,
  userId: string,
  purpose: MailPurpose,
  email?: string
) {
  let query = admin
    .from('account_email_codes')
    .delete()
    .eq('user_id', userId)
    .eq('purpose', purpose);
  if (email) query = query.eq('email', email);
  const { error } = await query;
  if (error) throw error;
}

async function latestCode(
  admin: SupabaseClient,
  userId: string,
  email: string,
  purpose: MailPurpose
): Promise<CodeRow | null> {
  const { data, error } = await admin
    .from('account_email_codes')
    .select('id, user_id, email, purpose, code_hash, expires_at, attempts, created_at')
    .eq('user_id', userId)
    .eq('email', email)
    .eq('purpose', purpose)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data as CodeRow | null) ?? null;
}

async function registerCodeFailure(
  admin: SupabaseClient,
  row: CodeRow
): Promise<Response> {
  const nextAttempts = Number(row.attempts || 0) + 1;
  if (nextAttempts >= MAX_CODE_ATTEMPTS) {
    await admin.from('account_email_codes').delete().eq('id', row.id);
    return errorResponse('too_many_attempts', 429);
  }
  await admin
    .from('account_email_codes')
    .update({ attempts: nextAttempts })
    .eq('id', row.id);
  return errorResponse('invalid_code', 400);
}

async function deleteOwnedCode(admin: SupabaseClient, row: CodeRow) {
  await admin.from('account_email_codes').delete().eq('id', row.id);
}

async function insertCode(
  admin: SupabaseClient,
  userId: string,
  email: string,
  purpose: MailPurpose,
  codeHash: string
): Promise<CodeRow | null> {
  const now = new Date();
  const { data, error } = await admin
    .from('account_email_codes')
    .insert({
      user_id: userId,
      email,
      purpose,
      code_hash: codeHash,
      expires_at: new Date(now.getTime() + CODE_TTL_MS).toISOString(),
      attempts: 0,
      created_at: now.toISOString(),
    })
    .select('id, user_id, email, purpose, code_hash, expires_at, attempts, created_at')
    .maybeSingle();
  if (error) throw error;
  return (data as CodeRow | null) ?? null;
}

async function upsertLinkedEmail(
  admin: SupabaseClient,
  userId: string,
  email: string
): Promise<'ok' | 'email_in_use'> {
  const { data: existing, error: existingError } = await admin
    .from('account_emails')
    .select('id, user_id, verified_at')
    .eq('email', email)
    .maybeSingle();
  if (existingError) throw existingError;

  const now = new Date().toISOString();
  if (existing) {
    if (existing.user_id !== userId) return 'email_in_use';
    if (!existing.verified_at) {
      const { error } = await admin
        .from('account_emails')
        .update({ verified_at: now })
        .eq('id', existing.id);
      if (error) throw error;
    }
    return 'ok';
  }

  const { error } = await admin
    .from('account_emails')
    .insert({ user_id: userId, email, verified_at: now, created_at: now });
  if (error) {
    if ((error as { code?: string }).code === '23505') return 'email_in_use';
    throw error;
  }
  return 'ok';
}

async function promotePrimaryEmail(
  admin: SupabaseClient,
  userId: string,
  email: string
): Promise<boolean> {
  const { error } = await admin.auth.admin.updateUserById(userId, {
    email,
    email_confirm: true,
  });
  if (error) {
    console.error('Primary email update failed:', error.message);
    return false;
  }
  return true;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return errorResponse('method_not_allowed', 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
    return errorResponse('server_misconfigured', 500);
  }
  const admin = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    body = parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return errorResponse('invalid_request', 400);
  }
  const action = typeof body.action === 'string' ? body.action : '';
  const language = cleanLanguage(body.language);

  try {
    // ------------------------------------------------------------------
    // Kimliği doğrulanmış işlemler
    // ------------------------------------------------------------------
    if (
      action === 'list'
      || action === 'request-link'
      || action === 'verify-link'
      || action === 'remove-email'
      || action === 'unlink-social'
    ) {
      const auth = await requireUser(req, admin);
      if (auth instanceof Response) return auth;
      const userId = auth.id;

      if (action === 'list') {
        const state = await buildState(admin, userId);
        if (!state) return errorResponse('user_not_found', 404);
        return jsonResponse(state);
      }

      if (action === 'request-link') {
        const email = normalizeEmail(body.email);
        if (!email) return errorResponse('invalid_email', 400);

        const { data: ownRow, error: ownError } = await admin
          .from('account_emails')
          .select('id, verified_at')
          .eq('user_id', userId)
          .eq('email', email)
          .maybeSingle();
        if (ownError) throw ownError;
        if (ownRow?.verified_at) return errorResponse('email_already_linked', 409);

        const { data: inUse, error: inUseError } = await admin.rpc('account_email_in_use', {
          p_email: email,
          p_user_id: userId,
        });
        if (inUseError) throw inUseError;
        if (inUse === true) return errorResponse('email_in_use', 409);

        const recent = await countRecentCodes(admin, userId, 'link');
        if (recent >= MAX_CODES_PER_WINDOW) return errorResponse('rate_limited', 429);

        await deleteCodes(admin, userId, 'link', email);
        const code = generateCode();
        const codeHash = await hashCode(supabaseServiceKey, 'link', email, userId, code);
        const inserted = await insertCode(admin, userId, email, 'link', codeHash);
        if (!inserted) return errorResponse('internal_error', 500);

        try {
          await sendCodeEmail(email, code, 'link', language);
        } catch (sendError) {
          console.error('Link code email failed:', (sendError as Error)?.message ?? 'unknown');
          await deleteOwnedCode(admin, inserted);
          return errorResponse('email_send_failed', 502);
        }
        return jsonResponse({ ok: true, email, expiresIn: Math.floor(CODE_TTL_MS / 1000) });
      }

      if (action === 'verify-link') {
        const email = normalizeEmail(body.email);
        const code = typeof body.code === 'string' ? body.code.trim() : '';
        if (!email) return errorResponse('invalid_email', 400);
        if (!CODE_RE.test(code)) return errorResponse('invalid_code', 400);

        const row = await latestCode(admin, userId, email, 'link');
        if (!row) return errorResponse('code_expired', 400);
        if (new Date(row.expires_at).getTime() <= Date.now()) {
          await deleteOwnedCode(admin, row);
          return errorResponse('code_expired', 400);
        }
        if (Number(row.attempts || 0) >= MAX_CODE_ATTEMPTS) {
          await deleteOwnedCode(admin, row);
          return errorResponse('too_many_attempts', 429);
        }

        const codeHash = await hashCode(supabaseServiceKey, 'link', email, userId, code);
        if (!safeEqual(codeHash, row.code_hash)) {
          return registerCodeFailure(admin, row);
        }

        const { data: inUse, error: inUseError } = await admin.rpc('account_email_in_use', {
          p_email: email,
          p_user_id: userId,
        });
        if (inUseError) throw inUseError;
        if (inUse === true) return errorResponse('email_in_use', 409);

        const authUser = await loadAuthUser(admin, userId);
        if (!authUser) return errorResponse('user_not_found', 404);

        const { data: currentEmails, error: currentError } = await admin
          .from('account_emails')
          .select('email')
          .eq('user_id', userId);
        if (currentError) throw currentError;
        const currentPrimary = normalizeEmail(authUser.email ?? '') ?? '';
        const hasVisiblePrimary = currentPrimary !== ''
          && !isSyntheticEmail(currentPrimary)
          && (currentEmails ?? []).some((item) => item.email === currentPrimary);

        if (!hasVisiblePrimary) {
          const promoted = await promotePrimaryEmail(admin, userId, email);
          if (!promoted) return errorResponse('email_update_failed', 502);
        }

        const linked = await upsertLinkedEmail(admin, userId, email);
        if (linked === 'email_in_use') return errorResponse('email_in_use', 409);

        await deleteCodes(admin, userId, 'link', email);
        const state = await buildState(admin, userId);
        if (!state) return errorResponse('user_not_found', 404);
        return jsonResponse(state);
      }

      if (action === 'remove-email') {
        const email = normalizeEmail(body.email);
        if (!email) return errorResponse('invalid_email', 400);

        const stateBefore = await buildState(admin, userId);
        if (!stateBefore) return errorResponse('user_not_found', 404);
        const target = stateBefore.emails.find((item) => item.email === email);
        if (!target) return errorResponse('email_not_found', 404);
        if (stateBefore.methodCount <= 1) return errorResponse('last_sign_in_method', 409);

        const authUser = await loadAuthUser(admin, userId);
        if (!authUser) return errorResponse('user_not_found', 404);
        const primary = normalizeEmail(authUser.email ?? '') ?? '';

        if (primary === email) {
          const alternatives = stateBefore.emails.filter((item) => item.email !== email);
          const next = alternatives.find((item) => item.verified) ?? alternatives[0];
          const nextPrimary = next ? next.email : generateUnlinkedPlaceholderEmail();
          const promoted = await promotePrimaryEmail(admin, userId, nextPrimary);
          if (!promoted) return errorResponse('email_update_failed', 502);
        }

        const { error: deleteError } = await admin
          .from('account_emails')
          .delete()
          .eq('user_id', userId)
          .eq('email', email);
        if (deleteError) throw deleteError;
        await deleteCodes(admin, userId, 'link', email);

        const state = await buildState(admin, userId);
        if (!state) return errorResponse('user_not_found', 404);
        return jsonResponse(state);
      }

      if (action === 'unlink-social') {
        const identityId = body.identityId;
        if (!isUuid(identityId)) return errorResponse('identity_not_found', 404);

        const stateBefore = await buildState(admin, userId);
        if (!stateBefore) return errorResponse('user_not_found', 404);
        const target = stateBefore.identities.find((item) => item.id === identityId);
        if (!target) return errorResponse('identity_not_found', 404);
        if (stateBefore.methodCount <= 1) return errorResponse('last_sign_in_method', 409);

        const { error } = await admin.rpc('account_unlink_identity', {
          p_user_id: userId,
          p_identity_id: identityId,
        });
        if (error) {
          const lower = String(error.message || '').toLowerCase();
          if (lower.includes('identity_not_found')) return errorResponse('identity_not_found', 404);
          if (lower.includes('email_identity_not_removable')) return errorResponse('not_removable', 400);
          throw error;
        }

        const state = await buildState(admin, userId);
        if (!state) return errorResponse('user_not_found', 404);
        return jsonResponse(state);
      }
    }

    // ------------------------------------------------------------------
    // Herkese açık giriş / şifre sıfırlama işlemleri
    // ------------------------------------------------------------------
    if (action === 'login') {
      const email = normalizeEmail(body.email);
      const password = typeof body.password === 'string' ? body.password : '';
      if (!email || !password || password.length > 200) {
        return errorResponse('invalid_credentials', 401);
      }

      const { data: linked, error: linkedError } = await admin
        .from('account_emails')
        .select('user_id')
        .eq('email', email)
        .maybeSingle();
      if (linkedError) throw linkedError;
      if (!linked?.user_id) return errorResponse('invalid_credentials', 401);

      const authUser = await loadAuthUser(admin, linked.user_id);
      if (!authUser?.email) return errorResponse('invalid_credentials', 401);

      const grant = await passwordGrant(
        supabaseUrl,
        supabaseAnonKey,
        authUser.email,
        password,
        linked.user_id
      );
      if (grant.status === 'ok') {
        return jsonResponse({
          ok: true,
          access_token: grant.tokens.access_token,
          refresh_token: grant.tokens.refresh_token,
        });
      }
      if (grant.status === 'rate_limited') return errorResponse('rate_limited', 429);
      if (grant.status === 'email_not_confirmed') return errorResponse('email_not_confirmed', 403);
      if (grant.status === 'user_banned') return errorResponse('account_banned', 403);
      return errorResponse('invalid_credentials', 401);
    }

    if (action === 'request-reset') {
      const email = normalizeEmail(body.email);
      if (!email) return errorResponse('invalid_email', 400);

      const { data: linked, error: linkedError } = await admin
        .from('account_emails')
        .select('user_id')
        .eq('email', email)
        .maybeSingle();
      if (linkedError) throw linkedError;
      if (!linked?.user_id) {
        return jsonResponse({ ok: true });
      }
      const userId = linked.user_id as string;

      const recent = await countRecentCodes(admin, userId, 'reset');
      if (recent >= MAX_CODES_PER_WINDOW) {
        return jsonResponse({ ok: true });
      }

      await deleteCodes(admin, userId, 'reset', email);
      const code = generateCode();
      const codeHash = await hashCode(supabaseServiceKey, 'reset', email, userId, code);
      const inserted = await insertCode(admin, userId, email, 'reset', codeHash);
      if (!inserted) return errorResponse('internal_error', 500);

      try {
        await sendCodeEmail(email, code, 'reset', language);
      } catch (sendError) {
        console.error('Reset code email failed:', (sendError as Error)?.message ?? 'unknown');
        await deleteOwnedCode(admin, inserted);
        return errorResponse('email_send_failed', 502);
      }
      return jsonResponse({ ok: true });
    }

    if (action === 'verify-reset-code') {
      const email = normalizeEmail(body.email);
      const code = typeof body.code === 'string' ? body.code.trim() : '';
      if (!email) return errorResponse('invalid_email', 400);
      if (!CODE_RE.test(code)) return errorResponse('invalid_code', 400);

      const { data: linked, error: linkedError } = await admin
        .from('account_emails')
        .select('user_id')
        .eq('email', email)
        .maybeSingle();
      if (linkedError) throw linkedError;
      if (!linked?.user_id) return errorResponse('invalid_code', 400);

      const userId = linked.user_id as string;
      const row = await latestCode(admin, userId, email, 'reset');
      if (!row) return errorResponse('code_expired', 400);
      if (new Date(row.expires_at).getTime() <= Date.now()) {
        await deleteOwnedCode(admin, row);
        return errorResponse('code_expired', 400);
      }
      if (Number(row.attempts || 0) >= MAX_CODE_ATTEMPTS) {
        await deleteOwnedCode(admin, row);
        return errorResponse('too_many_attempts', 429);
      }

      const codeHash = await hashCode(supabaseServiceKey, 'reset', email, userId, code);
      if (!safeEqual(codeHash, row.code_hash)) {
        return registerCodeFailure(admin, row);
      }
      return jsonResponse({ ok: true });
    }

    if (action === 'complete-reset') {
      const email = normalizeEmail(body.email);
      const code = typeof body.code === 'string' ? body.code.trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      if (!email) return errorResponse('invalid_email', 400);
      if (!CODE_RE.test(code)) return errorResponse('invalid_code', 400);
      if (
        password.length < 8
        || password.length > 72
        || !/\p{L}/u.test(password)
        || !/\d/.test(password)
      ) {
        return errorResponse('weak_password', 422);
      }

      const { data: linked, error: linkedError } = await admin
        .from('account_emails')
        .select('user_id')
        .eq('email', email)
        .maybeSingle();
      if (linkedError) throw linkedError;
      if (!linked?.user_id) return errorResponse('invalid_code', 400);
      const userId = linked.user_id as string;

      const row = await latestCode(admin, userId, email, 'reset');
      if (!row) return errorResponse('code_expired', 400);
      if (new Date(row.expires_at).getTime() <= Date.now()) {
        await deleteOwnedCode(admin, row);
        return errorResponse('code_expired', 400);
      }
      if (Number(row.attempts || 0) >= MAX_CODE_ATTEMPTS) {
        await deleteOwnedCode(admin, row);
        return errorResponse('too_many_attempts', 429);
      }

      const codeHash = await hashCode(supabaseServiceKey, 'reset', email, userId, code);
      if (!safeEqual(codeHash, row.code_hash)) {
        return registerCodeFailure(admin, row);
      }

      const authUser = await loadAuthUser(admin, userId);
      if (!authUser?.email) return errorResponse('user_not_found', 404);

      const updatePayload: { password: string; email?: string; email_confirm?: boolean } = { password };
      if (authUser.email) {
        updatePayload.email = authUser.email;
        updatePayload.email_confirm = true;
      }
      const { error: updateError } = await admin.auth.admin.updateUserById(userId, updatePayload);
      if (updateError) {
        const lower = String(updateError.message || '').toLowerCase();
        if (lower.includes('password')) return errorResponse('weak_password', 422);
        console.error('Password update failed:', updateError.message);
        return errorResponse('password_update_failed', 500);
      }

      await deleteCodes(admin, userId, 'reset', email);

      const grant = await passwordGrant(
        supabaseUrl,
        supabaseAnonKey,
        authUser.email,
        password,
        userId
      );
      if (grant.status === 'ok') {
        return jsonResponse({
          ok: true,
          access_token: grant.tokens.access_token,
          refresh_token: grant.tokens.refresh_token,
        });
      }
      // Şifre güncellendi; oturum token'ı alınamadıysa istemci yeni şifreyle giriş dener.
      return jsonResponse({ ok: true, access_token: null, refresh_token: null });
    }

    return errorResponse('invalid_action', 400);
  } catch (error) {
    console.error('account-emails error:', (error as Error)?.message ?? 'unknown');
    return errorResponse('internal_error', 500);
  }
});
