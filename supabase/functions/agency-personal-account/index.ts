import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const SYNTHETIC_EMAIL_DOMAIN = 'agency.sigochat.com';
const ALLOWED_GENDERS = new Set([
  'female', 'male', 'gay', 'lesbian', 'bisexual',
  'trans_woman', 'trans_man', 'non_binary', 'other', 'prefer_not_to_say',
]);

type ErrorBody = { error: string; message?: string };

type SessionPayload = {
  access_token: string;
  refresh_token: string;
  user_id: string;
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function errorResponse(code: string, status: number, message?: string) {
  const body: ErrorBody = message ? { error: code, message } : { error: code };
  return jsonResponse(body, status);
}

function mapRpcError(message: string): { code: string; status: number } {
  const lower = String(message || '').toLowerCase();
  if (lower.includes('personal_account_exists')) return { code: 'personal_account_exists', status: 409 };
  if (lower.includes('agency_identity_required')) return { code: 'agency_identity_required', status: 403 };
  if (lower.includes('not_authenticated')) return { code: 'not_authenticated', status: 401 };
  if (lower.includes('agency_not_found') || lower.includes('user_not_found')) {
    return { code: 'agency_not_found', status: 404 };
  }
  if (lower.includes('agency_email_required') || lower.includes('invalid_agency_email')) {
    return { code: 'agency_email_required', status: 422 };
  }
  if (lower.includes('invalid_personal_user')) return { code: 'invalid_personal_user', status: 422 };
  if (lower.includes('invalid_first_name')) return { code: 'invalid_input', status: 422 };
  if (lower.includes('invalid_avatar')) return { code: 'invalid_avatar', status: 422 };
  if (lower.includes('forbidden')) return { code: 'forbidden', status: 403 };
  if (lower.includes('rate_limited') || lower.includes('rate limit')) {
    return { code: 'rate_limited', status: 429 };
  }
  if (lower.includes('password should be at least') || lower.includes('weak password')) {
    return { code: 'weak_password', status: 422 };
  }
  return { code: 'internal_error', status: 500 };
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function randomHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function cleanFullName(value: unknown): { first: string; last: string | null; full: string } | null {
  const raw = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (raw.length < 2 || raw.length > 80) return null;
  const parts = raw.split(' ').filter(Boolean);
  if (!parts.length) return null;
  const first = parts[0].slice(0, 60);
  const last = parts.length > 1 ? parts.slice(1).join(' ').slice(0, 60) : null;
  return { first, last, full: raw };
}

function validBirthDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) {
    return null;
  }
  const now = new Date();
  let age = now.getUTCFullYear() - year;
  const monthDiff = now.getUTCMonth() - (month - 1);
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < day)) age -= 1;
  if (age < 18 || age > 120) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

function validPassword(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (value.length < 8 || value.length > 72) return null;
  if (!/[\p{L}]/u.test(value) || !/\d/.test(value)) return null;
  return value;
}

function cleanAvatarUrl(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > 1000 || !/^https?:\/\//i.test(trimmed)) return undefined;
  return trimmed;
}

function cleanAvatarKey(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > 300) return undefined;
  return trimmed;
}

async function passwordGrantSession(
  supabaseUrl: string,
  anonKey: string,
  email: string,
  password: string,
  expectedUserId: string
): Promise<{ status: 'ok'; session: SessionPayload } | { status: 'rate_limited' } | { status: 'invalid' }> {
  let response: Response;
  try {
    response = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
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
  } | null;
  if (
    !response.ok
    || !data?.access_token
    || !data?.refresh_token
    || data.user?.id !== expectedUserId
  ) {
    return { status: 'invalid' };
  }
  return {
    status: 'ok',
    session: {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      user_id: expectedUserId,
    },
  };
}

async function magicLinkSession(
  supabaseUrl: string,
  serviceKey: string,
  email: string,
  expectedUserId: string
): Promise<SessionPayload | null> {
  try {
    const linkRes = await fetch(`${supabaseUrl}/auth/v1/admin/generate_link`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ type: 'magiclink', email }),
    });
    const link = await linkRes.json().catch(() => null) as { hashed_token?: string } | null;
    const hashed = link?.hashed_token ?? null;
    if (!linkRes.ok || !hashed) return null;

    const verifyRes = await fetch(`${supabaseUrl}/auth/v1/verify`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ type: 'magiclink', token_hash: hashed }),
    });
    const session = await verifyRes.json().catch(() => null) as {
      access_token?: string;
      refresh_token?: string;
      user?: { id?: string };
    } | null;
    if (
      !verifyRes.ok
      || !session?.access_token
      || !session.refresh_token
      || session.user?.id !== expectedUserId
    ) {
      return null;
    }
    return {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      user_id: expectedUserId,
    };
  } catch {
    return null;
  }
}

async function createUsername(service: SupabaseClient): Promise<string | null> {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = `pr_${randomHex(6)}`;
    const { data, error } = await service
      .from('profiles')
      .select('id')
      .eq('username_lower', candidate)
      .limit(1);
    if (error) {
      console.error('username availability check failed:', error.message);
      return null;
    }
    if (!data || data.length === 0) return candidate;
  }
  return null;
}

function statusFromLookupRow(row: any) {
  return {
    linked: true,
    viewer_role: 'personal',
    can_create: false,
    login_email: row?.login_email ?? null,
    personal: {
      user_id: row?.personal_user_id ?? null,
      username: row?.username ?? null,
      first_name: row?.first_name ?? null,
      last_name: row?.last_name ?? null,
      full_name: row?.full_name ?? null,
      avatar_url: row?.avatar_url ?? null,
    },
    agency: {
      id: row?.agency_id ?? null,
      name: row?.agency_name ?? null,
      slug: row?.agency_slug ?? null,
      logo_url: null,
      agency_user_id: row?.agency_user_id ?? null,
    },
  };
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

  try {
    const body = await req.json().catch(() => ({}));
    const action = body?.action;

    const service = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Ajans e-postası + bireysel şifre ile giriş: Authorization başlığı gerekmez.
    if (action === 'login') {
      const loginEmail = String(body?.email ?? '').trim().toLowerCase();
      const password = typeof body?.password === 'string' ? body.password : '';
      if (!loginEmail || !password) {
        return errorResponse('invalid_credentials', 401);
      }

      const { data: lookup, error: lookupError } = await service.rpc('agency_personal_login_lookup', {
        p_login_email: loginEmail,
      });
      if (lookupError) {
        console.error('personal login lookup failed:', lookupError.message);
        return errorResponse('internal_error', 500);
      }
      const rows: any[] = Array.isArray(lookup?.rows) ? lookup.rows : [];
      if (!rows.length) {
        return errorResponse('invalid_credentials', 401);
      }

      for (const row of rows) {
        const personalUserId = String(row?.personal_user_id ?? '');
        const personalEmail = String(row?.personal_email ?? '').trim().toLowerCase();
        if (!isUuid(personalUserId) || !personalEmail) continue;
        const attempt = await passwordGrantSession(
          supabaseUrl,
          supabaseAnonKey,
          personalEmail,
          password,
          personalUserId
        );
        if (attempt.status === 'rate_limited') {
          return errorResponse('rate_limited', 429);
        }
        if (attempt.status === 'ok') {
          return jsonResponse({
            ok: true,
            status: statusFromLookupRow(row),
            session: attempt.session,
          });
        }
      }
      return errorResponse('invalid_credentials', 401);
    }

    const authHeader = req.headers.get('Authorization') || '';
    if (!authHeader.toLowerCase().startsWith('bearer ')) {
      return errorResponse('not_authenticated', 401);
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    const caller = userData?.user;
    if (userError || !caller?.id) {
      return errorResponse('not_authenticated', 401);
    }

    if (action === 'status') {
      const { data: status, error: statusError } = await service.rpc('agency_personal_status', {
        p_caller_user_id: caller.id,
      });
      if (statusError) {
        console.error('personal status failed:', statusError.message);
        const mapped = mapRpcError(statusError.message);
        return errorResponse(mapped.code, mapped.status);
      }
      return jsonResponse({ ok: true, status });
    }

    if (action === 'create') {
      const name = cleanFullName(body?.full_name ?? body?.fullName);
      if (!name) return errorResponse('invalid_input', 422);
      const birthDate = validBirthDate(body?.birth_date ?? body?.birthDate);
      if (!birthDate) return errorResponse('invalid_birth_date', 422);
      const gender = String(body?.gender ?? '').trim().toLowerCase();
      if (!ALLOWED_GENDERS.has(gender)) return errorResponse('invalid_input', 422);
      const password = validPassword(body?.password);
      if (!password) return errorResponse('weak_password', 422);
      const avatarUrl = cleanAvatarUrl(body?.avatar_url ?? body?.avatarUrl);
      if (avatarUrl === undefined) return errorResponse('invalid_avatar', 422);
      const avatarKey = cleanAvatarKey(body?.avatar_key ?? body?.avatarKey);
      if (avatarKey === undefined) return errorResponse('invalid_avatar', 422);

      const { data: prep, error: prepError } = await service.rpc('agency_personal_prepare', {
        p_agency_user_id: caller.id,
      });
      if (prepError) {
        console.error('personal prepare failed:', prepError.message);
        const mapped = mapRpcError(prepError.message);
        return errorResponse(mapped.code, mapped.status);
      }
      if (prep?.mode === 'existing' || prep?.linked === true) {
        return errorResponse('personal_account_exists', 409);
      }
      if (prep?.mode !== 'create') {
        return errorResponse('internal_error', 500);
      }

      const loginEmail = String(prep?.login_email ?? '').trim().toLowerCase();
      if (!loginEmail) return errorResponse('agency_email_required', 422);
      const agencyId = prep?.agency?.id;
      const countryCodeRaw = String(prep?.agency?.country_code ?? '').toUpperCase();
      const countryCode = /^[A-Z]{2}$/.test(countryCodeRaw) ? countryCodeRaw : 'US';
      const language = String(prep?.language ?? 'en').toLowerCase().startsWith('tr') ? 'tr' : 'en';

      const username = await createUsername(service);
      if (!username) return errorResponse('create_failed', 500);

      const syntheticEmail = `personal+${randomHex(12)}@${SYNTHETIC_EMAIL_DOMAIN}`;

      const { data: created, error: createError } = await service.auth.admin.createUser({
        email: syntheticEmail,
        password,
        email_confirm: true,
        user_metadata: {
          username,
          first_name: name.first,
          last_name: name.last ?? '',
          full_name: name.full,
          birth_date: birthDate,
          country_code: countryCode,
          language,
          gender,
          avatar_url: avatarUrl,
          login_email: loginEmail,
          created_via: 'agency_personal',
        },
        app_metadata: {
          created_via: 'agency_personal',
        },
      });
      if (createError || !created?.user?.id) {
        console.error('personal user create failed:', createError?.message);
        return errorResponse('create_failed', 500);
      }
      const personalUserId = created.user.id;

      const { data: committed, error: commitError } = await service.rpc('agency_personal_commit', {
        p_agency_user_id: caller.id,
        p_personal_user_id: personalUserId,
        p_personal_email: syntheticEmail,
        p_first_name: name.first,
        p_last_name: name.last,
        p_avatar_url: avatarUrl,
        p_avatar_key: avatarUrl ? avatarKey : null,
      });
      if (commitError) {
        console.error('personal commit failed:', commitError.message);
        try {
          await service.auth.admin.deleteUser(personalUserId);
        } catch (cleanupError) {
          console.error('personal user cleanup failed:', cleanupError);
        }
        const mapped = mapRpcError(commitError.message);
        return errorResponse(mapped.status === 500 ? 'create_failed' : mapped.code, mapped.status);
      }

      let session: SessionPayload | null = null;
      const pwAttempt = await passwordGrantSession(
        supabaseUrl,
        supabaseAnonKey,
        syntheticEmail,
        password,
        personalUserId
      );
      if (pwAttempt.status === 'ok') {
        session = pwAttempt.session;
      } else {
        session = await magicLinkSession(supabaseUrl, supabaseServiceKey, syntheticEmail, personalUserId);
        if (!session) {
          console.error('personal session mint unavailable after create for agency', agencyId);
        }
      }

      return jsonResponse({
        ok: true,
        mode: 'created',
        status: committed,
        session,
      });
    }

    if (action === 'switch') {
      const target = String(body?.target ?? '').trim().toLowerCase();
      if (target !== 'personal' && target !== 'agency') {
        return errorResponse('invalid_input', 422);
      }

      const query = service
        .from('agency_personal_accounts')
        .select('agency_id, agency_user_id, personal_user_id, login_email');
      const { data: link, error: linkError } = target === 'personal'
        ? await query.eq('agency_user_id', caller.id).maybeSingle()
        : await query.eq('personal_user_id', caller.id).maybeSingle();
      if (linkError) {
        console.error('personal switch link lookup failed:', linkError.message);
        return errorResponse('internal_error', 500);
      }
      if (!link) return errorResponse('not_linked', 404);

      const targetUserId = target === 'personal'
        ? String(link.personal_user_id ?? '')
        : String(link.agency_user_id ?? '');
      if (!isUuid(targetUserId)) return errorResponse('not_linked', 404);

      const { data: targetUser, error: targetError } = await service.auth.admin.getUserById(targetUserId);
      const targetEmail = String(targetUser?.user?.email ?? '').trim().toLowerCase();
      if (targetError || !targetEmail) {
        console.error('personal switch target lookup failed:', targetError?.message);
        return errorResponse('switch_session_unavailable', 503);
      }

      const session = await magicLinkSession(supabaseUrl, supabaseServiceKey, targetEmail, targetUserId);
      if (!session) {
        return errorResponse('switch_session_unavailable', 503);
      }

      const { data: status, error: statusError } = await service.rpc('agency_personal_status', {
        p_caller_user_id: caller.id,
      });
      if (statusError) {
        console.error('personal switch status failed:', statusError.message);
        return errorResponse('internal_error', 500);
      }

      return jsonResponse({ ok: true, target, status, session });
    }

    return errorResponse('invalid_action', 400);
  } catch (err) {
    console.error('agency-personal-account error:', err);
    return errorResponse('internal_error', 500);
  }
});
