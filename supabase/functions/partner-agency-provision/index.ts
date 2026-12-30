import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { renderSigoAgencyPortalCredentialsEmail } from '../_shared/email-theme.ts';

// Web ajans başvurusunu onaylayıp sahibine hesap açan yönetici akışı.
// prepare  → SQL (kullanıcı adı, giriş e-postası, ajans adı önerisi)
// createUser → GoTrue admin API (şifre SQL'den üretilemez)
// commit   → SQL (ajans + owner üyelik + anlaşma + başvuru bağı)
// Şifre yalnızca yönetici arayüzüne döner; gerçek e-posta varsa kuyruğa da yazılır.

const PORTAL_URL = 'https://agency.sigochat.com/login';
const SYNTHETIC_DOMAIN = 'accounts.sigochat.com';
const PASSWORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function errorResponse(code: string, status: number, extra: Record<string, unknown> = {}) {
  return jsonResponse({ error: code, ...extra }, status);
}

function generatePassword(length = 12): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) out += PASSWORD_ALPHABET[bytes[i] % PASSWORD_ALPHABET.length];
  return out;
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function cleanText(value: unknown, max: number): string {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function mapRpcError(message: string): { code: string; status: number } {
  const lower = String(message || '').toLowerCase();
  if (lower.includes('contact_email_in_use')) return { code: 'contact_email_in_use', status: 409 };
  if (lower.includes('agency_approve_requires_provision')) return { code: 'agency_approve_requires_provision', status: 409 };
  if (lower.includes('application_not_found')) return { code: 'application_not_found', status: 404 };
  if (lower.includes('not_an_agency_application')) return { code: 'not_an_agency_application', status: 422 };
  if (lower.includes('rejected_application')) return { code: 'rejected_application', status: 409 };
  if (lower.includes('invalid_username')) return { code: 'invalid_username', status: 422 };
  if (lower.includes('username_taken')) return { code: 'username_taken', status: 409 };
  if (lower.includes('owner_user_not_found')) return { code: 'owner_user_not_found', status: 404 };
  if (lower.includes('already been registered') || lower.includes('already exists')) return { code: 'contact_email_in_use', status: 409 };
  if (lower.includes('forbidden') || lower.includes('not allowed')) return { code: 'forbidden', status: 403 };
  if (lower.includes('permission denied')) return { code: 'forbidden', status: 403 };
  return { code: 'internal_error', status: 500 };
}

function buildTextEmail(params: {
  tr: boolean;
  agencyName: string;
  displayName: string;
  email: string;
  password: string;
}): string {
  const { tr, agencyName, displayName, email, password } = params;
  const lines = tr
    ? [
        `Merhaba ${displayName || agencyName},`,
        '',
        `${agencyName} başvurunuz onaylandı. Ajans paneli giriş hesabınız hazır.`,
        '',
        `E-posta: ${email}`,
        `Geçici şifre: ${password}`,
        '',
        `Giriş adresi: ${PORTAL_URL}`,
        '',
        'Güvenliğiniz için ilk girişte yeni şifrenizi iki kez yazmanız istenir.',
        '',
        'Bu şifre yalnızca sizin içindir. Siz istemediyseniz destek ekibine bildirin.',
        '',
        'Sigo Ajans Paneli',
      ]
    : [
        `Hello ${displayName || agencyName},`,
        '',
        `Your application for ${agencyName} was approved. The agency portal account is ready.`,
        '',
        `Email: ${email}`,
        `Temporary password: ${password}`,
        '',
        `Sign-in page: ${PORTAL_URL}`,
        '',
        'For your security, you will be asked to set a new password on first sign-in.',
        '',
        'This password is only for you. If you did not apply, notify support.',
        '',
        'Sigo Agency Portal',
      ];
  return lines.join('\n');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'POST') return errorResponse('method_not_allowed', 405);

  const authHeader = req.headers.get('Authorization') || '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    return errorResponse('not_authenticated', 401);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  let createdUserId: string | null = null;
  let service: ReturnType<typeof createClient> | null = null;

  try {
    const body = await req.json().catch(() => ({}));
    const applicationId = body?.application_id;
    if (!isUuid(applicationId)) return errorResponse('application_not_found', 404);

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    const caller = userData?.user;
    if (userError || !caller) return errorResponse('not_authenticated', 401);

    service = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: prep, error: prepError } = await service.rpc('admin_partner_agency_provision_prepare', {
      p_id: applicationId,
      p_caller_user_id: caller.id,
      p_use_synthetic_email: body?.use_synthetic_email === true,
    });
    if (prepError) {
      const mapped = mapRpcError(prepError.message);
      console.error('partner agency provision prepare failed:', prepError.message);
      return errorResponse(mapped.code, mapped.status,
        mapped.code === 'contact_email_in_use' ? { hint: 'set use_synthetic_email to true to open a separate agency account' } : {});
    }

    // Zaten açılmışsa ikinci kez hesap oluşturulmaz; yöneticiye mevcut bilgi döner.
    if (prep?.mode === 'provisioned') {
      return jsonResponse({
        ok: true,
        mode: 'provisioned',
        already_provisioned: true,
        login_email: prep.login_email ?? null,
        username: prep.username ?? null,
        agency: { id: prep.agency_id, name: prep.agency_name, slug: prep.slug },
      });
    }

    const username = cleanText(prep?.suggested_username, 20).toLowerCase();
    const loginEmail = String(prep?.login_email || '').toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(username) || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(loginEmail)) {
      console.error('partner agency provision prepare returned unusable values:', JSON.stringify(prep));
      return errorResponse('provision_failed', 500);
    }

    const agencyName = cleanText(prep?.agency_name, 120) || 'Sigo Agency';
    const displayName = cleanText(prep?.display_name, 120) || agencyName;
    const language = String(prep?.language || 'en').toLowerCase();
    const tr = language.startsWith('tr');
    const countryCode = String(prep?.country_code || '').toUpperCase();
    const temporaryPassword = generatePassword(12);

    const { data: created, error: createError } = await service.auth.admin.createUser({
      email: loginEmail,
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
        partner_application_id: applicationId,
      },
    });
    if (createError || !created?.user?.id) {
      const mapped = mapRpcError(createError?.message || 'create_user_failed');
      console.error('partner agency owner create failed:', createError?.message);
      return errorResponse(mapped.status === 500 ? 'provision_failed' : mapped.code, mapped.status);
    }
    createdUserId = created.user.id;

    const { data: committed, error: commitError } = await service.rpc('admin_partner_agency_provision_commit', {
      p_application_id: applicationId,
      p_caller_user_id: caller.id,
      p_owner_user_id: createdUserId,
      p_username: username,
      p_agency_name: cleanText(body?.agency_name, 120) || agencyName,
      p_login_email: loginEmail,
    });
    if (commitError) {
      // Bağlar kurulmadıysa açılan hesap yetim kalmasın.
      console.error('partner agency provision commit failed:', commitError.message);
      try {
        await service.auth.admin.deleteUser(createdUserId);
        createdUserId = null;
      } catch (cleanupError) {
        console.error('partner agency owner cleanup failed:', cleanupError);
      }
      const mapped = mapRpcError(commitError.message);
      return errorResponse(mapped.status === 500 ? 'provision_failed' : mapped.code, mapped.status);
    }

    // Sentetik adres posta kutusu olmadığı için e-posta yalnızca gerçek adrese gider;
    // aksi halde şifre WhatsApp/Telegram üzerinden yönetici tarafından iletilir.
    const isSynthetic = loginEmail.endsWith(`@${SYNTHETIC_DOMAIN}`);
    let emailQueued = false;
    if (!isSynthetic) {
      const subject = tr
        ? `Ajans paneli giriş bilgileriniz — ${agencyName}`
        : `Your agency portal sign-in details — ${agencyName}`;
      await service
        .from('user_email_outbox')
        .update({ status: 'failed', error: 'superseded_by_new_credentials', updated_at: new Date().toISOString() })
        .eq('kind', 'agency_portal_credentials')
        .eq('recipient_email', loginEmail)
        .in('status', ['queued', 'failed']);

      const { error: queueError } = await service.from('user_email_outbox').insert({
        user_id: createdUserId,
        recipient_email: loginEmail,
        recipient_name: displayName,
        subject: subject.slice(0, 200),
        body_text: buildTextEmail({ tr, agencyName, displayName, email: loginEmail, password: temporaryPassword }),
        body_html: renderSigoAgencyPortalCredentialsEmail({
          locale: tr ? 'tr' : 'en',
          agencyName,
          email: loginEmail,
          password: temporaryPassword,
          portalUrl: PORTAL_URL,
        }),
        kind: 'agency_portal_credentials',
        created_by: caller.id,
      });
      if (queueError) {
        // Gönderim başarısız olsa da hesap açıktır; yönetici şifreyi elle iletir.
        console.error('partner agency credentials email queue failed:', queueError.message);
      } else {
        emailQueued = true;
      }
    }

    if (emailQueued) {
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
        if (!flushResponse.ok) console.error('partner agency credentials flush returned', flushResponse.status);
      } catch (flushError) {
        console.error('partner agency credentials flush failed:', flushError);
      }
    }

    return jsonResponse({
      ok: true,
      mode: 'create',
      username,
      login_email: loginEmail,
      password: temporaryPassword,
      synthetic_email: isSynthetic,
      email_queued: emailQueued,
      portal_url: PORTAL_URL,
      application: committed,
    });
  } catch (err) {
    console.error('partner-agency-provision error:', err);
    if (createdUserId && service) {
      try {
        await service.auth.admin.deleteUser(createdUserId);
      } catch (cleanupError) {
        console.error('partner agency owner cleanup failed:', cleanupError);
      }
    }
    return errorResponse('internal_error', 500);
  }
});
