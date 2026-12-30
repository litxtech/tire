import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { renderSigoAgencyPortalCredentialsEmail } from '../_shared/email-theme.ts';

const PORTAL_URL = 'https://agency.sigochat.com/login';
const PASSWORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type ErrorBody = { error: string; message?: string };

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

function generatePassword(length = 12): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += PASSWORD_ALPHABET[bytes[i] % PASSWORD_ALPHABET.length];
  }
  return out;
}

function mapRpcError(message: string): { code: string; status: number } {
  const lower = String(message || '').toLowerCase();
  if (lower.includes('contact_email_in_use') || lower.includes('already been registered') || lower.includes('already exists')) {
    return { code: 'contact_email_in_use', status: 409 };
  }
  if (lower.includes('contact_email_required')) return { code: 'contact_email_required', status: 422 };
  if (lower.includes('invalid_contact_email')) return { code: 'invalid_contact_email', status: 422 };
  if (lower.includes('contact_email_locked')) return { code: 'contact_email_locked', status: 409 };
  if (lower.includes('application_not_found')) return { code: 'application_not_found', status: 404 };
  if (lower.includes('invalid_state_transition')) return { code: 'invalid_state_transition', status: 409 };
  if (lower.includes('forbidden') || lower.includes('not allowed')) return { code: 'forbidden', status: 403 };
  if (lower.includes('password should be at least') || lower.includes('weak password')) {
    return { code: 'weak_password', status: 422 };
  }
  if (lower.includes('same password') || lower.includes('should be different')) {
    return { code: 'same_password', status: 422 };
  }
  return { code: 'internal_error', status: 500 };
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function cleanSubjectName(value: unknown): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
}

function buildTextEmail(params: {
  tr: boolean;
  agencyName: string;
  displayName: string;
  email: string;
  password: string;
}): string {
  const { tr, agencyName, displayName, email, password } = params;
  const greeting = tr
    ? `Merhaba ${displayName || agencyName},`
    : `Hello ${displayName || agencyName},`;
  const lines = tr
    ? [
        greeting,
        '',
        `${agencyName} ajans başvurunuz için ajans paneli giriş hesabınız oluşturuldu.`,
        '',
        `E-posta: ${email}`,
        `Geçici şifre: ${password}`,
        '',
        `Giriş adresi: ${PORTAL_URL}`,
        '',
        'Güvenliğiniz için ilk girişte yeni şifrenizi iki kez yazmanız istenir. Sonraki girişlerde şifre değiştirme kartı bir daha açılmaz.',
        '',
        'Bu şifre yalnızca sizin içindir. Siz istemediyseniz bu e-postayı dikkate almayın ve destek ekibine bildirin.',
        '',
        'Sigo Ajans Paneli',
      ]
    : [
        greeting,
        '',
        `Your agency portal sign-in account is ready for the ${agencyName} agency application.`,
        '',
        `Email: ${email}`,
        `Temporary password: ${password}`,
        '',
        `Sign-in page: ${PORTAL_URL}`,
        '',
        'For your security, you will be asked to enter your new password twice on first sign-in. The password change card will not open again on later sign-ins.',
        '',
        'This password is only for you. If you did not request it, ignore this email and notify support.',
        '',
        'Sigo Agency Portal',
      ];
  return lines.join('\n');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return errorResponse('method_not_allowed', 405);
  }

  const authHeader = req.headers.get('Authorization') || '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    return errorResponse('not_authenticated', 401);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  try {
    const body = await req.json().catch(() => ({}));
    const action = body?.action;

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    const caller = userData?.user;
    if (userError || !caller) {
      return errorResponse('not_authenticated', 401);
    }

    const service = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    if (action === 'change_password') {
      const password = typeof body?.password === 'string' ? body.password : '';
      if (password.length < 8 || password.length > 72) {
        return errorResponse('weak_password', 422);
      }

      const { data: existing, error: getError } = await service.auth.admin.getUserById(caller.id);
      if (getError || !existing?.user) {
        return errorResponse('user_not_found', 404);
      }
      const currentMeta =
        existing.user.app_metadata && typeof existing.user.app_metadata === 'object'
          ? existing.user.app_metadata
          : {};
      const { error: updateError } = await service.auth.admin.updateUserById(caller.id, {
        password,
        app_metadata: { ...currentMeta, must_change_password: false },
      });
      if (updateError) {
        const mapped = mapRpcError(updateError.message);
        return errorResponse(mapped.code, mapped.status);
      }

      await service.rpc('agency_portal_mark_password_set', { p_user_id: caller.id });
      return jsonResponse({ ok: true });
    }

    if (action === 'invite') {
      const applicationId = body?.application_id;
      if (!isUuid(applicationId)) {
        return errorResponse('application_not_found', 404);
      }

      const { data: prep, error: prepError } = await service.rpc('agency_portal_invite_prepare', {
        p_application_id: applicationId,
        p_caller_user_id: caller.id,
      });
      if (prepError) {
        const mapped = mapRpcError(prepError.message);
        console.error('portal invite prepare failed:', prepError.message);
        return errorResponse(mapped.code, mapped.status);
      }

      const mode = String(prep?.mode || '');
      const email = String(prep?.portal_email || '').toLowerCase();
      const agencyName = cleanSubjectName(prep?.agency_name) || 'Sigo Agency';
      const displayName = cleanSubjectName(prep?.display_name) || agencyName;
      const language = String(prep?.language || 'en').toLowerCase();
      const tr = language.startsWith('tr');
      const countryCode = String(prep?.country_code || '').toUpperCase();
      const markAgencyIdentity = prep?.mark_agency_identity === true;
      const temporaryPassword = generatePassword(12);

      let portalUserId: string | null = null;
      let createdNewUser = false;

      if (mode === 'create') {
        const username = String(prep?.username || '').trim();
        const { data: created, error: createError } = await service.auth.admin.createUser({
          email,
          password: temporaryPassword,
          email_confirm: true,
          user_metadata: {
            username,
            full_name: displayName,
            birth_date: '1990-01-01',
            country_code: /^[A-Z]{2}$/.test(countryCode) ? countryCode : 'US',
            language: tr ? 'tr' : 'en',
            account_kind: 'agency',
          },
          app_metadata: {
            account_kind: 'agency',
            must_change_password: true,
          },
        });
        if (createError || !created?.user?.id) {
          const message = createError?.message || 'create_user_failed';
          console.error('portal user create failed:', message);
          const mapped = mapRpcError(message);
          return errorResponse(mapped.status === 500 ? 'credentials_failed' : mapped.code, mapped.status);
        }
        portalUserId = created.user.id;
        createdNewUser = true;
      } else if (mode === 'existing_self' || mode === 'existing_agency') {
        const existingId = typeof prep?.existing_user_id === 'string' ? prep.existing_user_id : '';
        if (!isUuid(existingId)) {
          return errorResponse('credentials_failed', 500);
        }
        const { data: existing, error: getError } = await service.auth.admin.getUserById(existingId);
        if (getError || !existing?.user) {
          return errorResponse('credentials_failed', 500);
        }
        const currentMeta =
          existing.user.app_metadata && typeof existing.user.app_metadata === 'object'
            ? existing.user.app_metadata
            : {};
        const nextMeta: Record<string, unknown> = {
          ...currentMeta,
          must_change_password: true,
        };
        if (markAgencyIdentity) nextMeta.account_kind = 'agency';
        const { error: updateError } = await service.auth.admin.updateUserById(existingId, {
          password: temporaryPassword,
          email_confirm: true,
          app_metadata: nextMeta,
        });
        if (updateError) {
          const mapped = mapRpcError(updateError.message);
          console.error('portal user password update failed:', updateError.message);
          return errorResponse(mapped.status === 500 ? 'credentials_failed' : mapped.code, mapped.status);
        }
        portalUserId = existingId;
      } else {
        return errorResponse('credentials_failed', 500);
      }

      const { data: committed, error: commitError } = await service.rpc('agency_portal_invite_commit', {
        p_application_id: applicationId,
        p_caller_user_id: caller.id,
        p_portal_user_id: portalUserId,
        p_portal_email: email,
        p_mark_agency_identity: markAgencyIdentity,
        p_display_name: displayName,
        p_country_code: countryCode || null,
        p_language: tr ? 'tr' : 'en',
      });
      if (commitError) {
        console.error('portal invite commit failed:', commitError.message);
        if (createdNewUser && portalUserId) {
          try {
            await service.auth.admin.deleteUser(portalUserId);
          } catch (cleanupError) {
            console.error('portal user cleanup failed:', cleanupError);
          }
        }
        const mapped = mapRpcError(commitError.message);
        return errorResponse(mapped.status === 500 ? 'credentials_failed' : mapped.code, mapped.status);
      }

      const subject = tr
        ? `Ajans paneli giriş bilgileriniz — ${agencyName}`
        : `Your agency portal sign-in details — ${agencyName}`;
      const bodyText = buildTextEmail({
        tr,
        agencyName,
        displayName,
        email,
        password: temporaryPassword,
      });
      const bodyHtml = renderSigoAgencyPortalCredentialsEmail({
        locale: tr ? 'tr' : 'en',
        agencyName,
        email,
        password: temporaryPassword,
        portalUrl: PORTAL_URL,
      });

      // Aynı adrese bekleyen eski geçici şifre e-postaları geçersizdir; tekrar gönderilmez.
      await service
        .from('user_email_outbox')
        .update({
          status: 'failed',
          error: 'superseded_by_new_credentials',
          updated_at: new Date().toISOString(),
        })
        .eq('kind', 'agency_portal_credentials')
        .eq('recipient_email', email)
        .in('status', ['queued', 'failed']);

      const { error: queueError } = await service.from('user_email_outbox').insert({
        user_id: portalUserId,
        recipient_email: email,
        recipient_name: displayName,
        subject: subject.slice(0, 200),
        body_text: bodyText,
        body_html: bodyHtml,
        kind: 'agency_portal_credentials',
        created_by: caller.id,
      });
      if (queueError) {
        console.error('portal credentials email queue failed:', queueError.message);
        return errorResponse('credentials_failed', 500);
      }

      // Kuyruğu hemen boşaltmayı dene; olmazsa dakikalık zamanlayıcı gönderir.
      try {
        const flushResponse = await fetch(`${supabaseUrl}/functions/v1/send-user-email`, {
          method: 'POST',
          headers: {
            apikey: supabaseServiceKey,
            Authorization: `Bearer ${supabaseServiceKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ action: 'flush' }),
        });
        if (!flushResponse.ok) {
          console.error('portal credentials flush returned', flushResponse.status);
        }
      } catch (flushError) {
        console.error('portal credentials flush failed:', flushError);
      }

      return jsonResponse({
        ok: true,
        mode,
        portal_email: email,
        application: committed,
      });
    }

    return errorResponse('invalid_action', 400);
  } catch (err) {
    console.error('agency-portal-credentials error:', err);
    return errorResponse('internal_error', 500);
  }
});
