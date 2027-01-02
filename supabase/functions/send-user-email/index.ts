import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import nodemailer from 'https://esm.sh/nodemailer@6.9.8';
import { escapeHtml, renderEmailBody, renderSigoAccountDeletedEmail, renderSigoEmail, renderSigoMissedCallEmail, renderSigoWelcomeEmail } from '../_shared/email-theme.ts';

const PARTNER_DISPATCH_SECRET = Deno.env.get('PARTNER_EMAIL_DISPATCH_SECRET');
const USER_DISPATCH_SECRET = Deno.env.get('USER_EMAIL_DISPATCH_SECRET');
const SMTP_HOST = Deno.env.get('SMTP_HOST');
const SMTP_PORT = parseInt(Deno.env.get('SMTP_PORT') || '465');
const SMTP_USER = Deno.env.get('SMTP_USER') || 'noreply@litxtech.com';
const SMTP_PASS = Deno.env.get('SMTP_PASS');
const FROM_EMAIL = Deno.env.get('FROM_EMAIL') || 'noreply@litxtech.com';
const FROM_NAME = Deno.env.get('FROM_NAME') || 'Sigo';
const MAX_ROUNDS = 5;
const BATCH_SIZE = 10;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-dispatch-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

// Replaces {{first_name}} with the recipient's first name (escaped for HTML)
// or a friendly fallback so templates stay grammatical when no name exists.
function personalizeEmailText(
  template: string | null | undefined,
  recipientName: string | null | undefined,
  html: boolean,
): string {
  const raw = String(template ?? '');
  if (!raw.includes('{{')) return raw;
  const firstToken = String(recipientName ?? '').trim().split(/\s+/)[0] || '';
  const cleaned = firstToken.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40);
  const safeName = /^\p{L}[\p{L}\p{M}'’\-]*$/u.test(cleaned) ? cleaned : '';
  const value = safeName || 'there';
  return raw.replace(/\{\{\s*first_name\s*\}\}/gi, html ? escapeHtml(value) : value);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const authHeader = req.headers.get('Authorization') || '';
  const hasUserJwt = authHeader.toLowerCase().startsWith('bearer ');
  const secret = req.headers.get('x-dispatch-secret');
  const hasDispatchSecret =
    (Boolean(USER_DISPATCH_SECRET) && secret === USER_DISPATCH_SECRET) ||
    (Boolean(PARTNER_DISPATCH_SECRET) && secret === PARTNER_DISPATCH_SECRET);

  if (!hasUserJwt && !hasDispatchSecret) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  try {
    const body = await req.json().catch(() => ({}));
    if (body?.action !== 'flush') {
      return jsonResponse({ error: 'Invalid action' }, 400);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // User JWT: RPCs enforce admin permission (users.mail.send) server-side.
    // Dispatch secret: service-role client is allowed by the claim/mark RPCs.
    const supabase = hasUserJwt
      ? createClient(supabaseUrl, supabaseAnonKey, {
          global: { headers: { Authorization: authHeader } },
        })
      : createClient(supabaseUrl, supabaseServiceKey);

    const transporter = nodemailer.createTransport({
      host: SMTP_HOST || 'smtp.hostinger.com',
      port: SMTP_PORT,
      secure: SMTP_PORT === 465,
      auth: {
        user: SMTP_USER,
        pass: SMTP_PASS || '',
      },
    });

    let sent = 0;
    let failed = 0;
    let processed = 0;

    for (let round = 0; round < MAX_ROUNDS; round++) {
      const { data: claimData, error: claimError } = await supabase.rpc('admin_claim_user_email_batch', {
        p_limit: BATCH_SIZE,
      });
      if (claimError) {
        console.error('Claim error:', claimError);
        if (round === 0) throw claimError;
        break;
      }

      const emails = claimData?.emails || [];
      if (emails.length === 0) break;

      for (const email of emails) {
        try {
          const isAgencyPortal = email.kind === 'agency_portal_credentials';
          const token = isAgencyPortal ? null : email.unsubscribe_token;
          const unsubscribeUrl = token
            ? `https://sigochat.com/unsubscribe/?token=${encodeURIComponent(token)}`
            : undefined;
          const oneClickUrl = token
            ? `${supabaseUrl}/functions/v1/email-unsubscribe?token=${encodeURIComponent(token)}`
            : undefined;
          const isWelcome = email.kind === 'welcome';
          const isAccountDeleted = email.kind === 'account_deleted';
          const isMissedCall = email.kind === 'missed_call';
          const sendSubject = isAgencyPortal
            ? email.subject
            : personalizeEmailText(email.subject, email.recipient_name, false);
          const plainTextBase = unsubscribeUrl
            ? `${email.body_text}\n\n--\nIf you don't want to receive emails from Sigo, unsubscribe here: ${unsubscribeUrl}`
            : email.body_text;
          const sendText = isAgencyPortal
            ? email.body_text
            : personalizeEmailText(plainTextBase, email.recipient_name, false);
          const html = isAgencyPortal
            ? (email.body_html || renderSigoEmail({
                preheader: `${email.subject} — Sigo`,
                badge: 'AGENCY PORTAL',
                title: email.subject,
                bodyHtml: renderEmailBody(email.body_text, null),
                footerNote: 'This transactional email was sent by the Sigo Agency Portal.',
                showStoreBadges: false,
              }))
            : isWelcome
            ? renderSigoWelcomeEmail({
                firstName: email.recipient_name,
                unsubscribeUrl,
              })
            : isAccountDeleted
            ? renderSigoAccountDeletedEmail({
                firstName: email.recipient_name,
                unsubscribeUrl,
              })
            : isMissedCall
            ? renderSigoMissedCallEmail({
                firstName: email.recipient_name,
                unsubscribeUrl,
              })
            : renderSigoEmail({
                preheader: `${sendSubject} — Sigo`,
                badge: 'MESSAGE FROM SIGO',
                title: sendSubject,
                bodyHtml: renderEmailBody(
                  personalizeEmailText(email.body_text, email.recipient_name, false),
                  email.body_html ? personalizeEmailText(email.body_html, email.recipient_name, true) : null,
                ),
                footerNote: 'This email was sent by Sigo Management.',
                unsubscribeUrl,
              });

          const info = await transporter.sendMail({
            from: `"${FROM_NAME}" <${FROM_EMAIL}>`,
            to: email.recipient_name
              ? { name: email.recipient_name, address: email.recipient }
              : email.recipient,
            subject: sendSubject,
            text: sendText,
            html,
            headers: oneClickUrl
              ? {
                  'List-Unsubscribe': `<${oneClickUrl}>`,
                  'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
                }
              : undefined,
          });

          const { error: markError } = await supabase.rpc('admin_mark_user_email_sent', {
            p_id: email.id,
            p_provider_message_id: `nodemailer-${info.messageId}`,
          });
          if (markError) {
            console.error('Mark sent error for', email.id, ':', markError);
          }
          sent++;
        } catch (err) {
          console.error('Send error for', email.id, ':', err);
          const message = err instanceof Error ? err.message : String(err);
          const { error: markError } = await supabase.rpc('admin_mark_user_email_failed', {
            p_id: email.id,
            p_error: message,
          });
          if (markError) {
            console.error('Mark failed error for', email.id, ':', markError);
          }
          failed++;
        }
        processed++;
      }

      if (emails.length < BATCH_SIZE) break;
    }

    transporter.close();

    return jsonResponse({ sent, failed, processed, total: processed });
  } catch (err) {
    console.error('Edge function error:', err);
    // Do not leak detailed database/JWT internals; permission failures surface as 403.
    const message = err instanceof Error ? err.message : 'Internal error';
    if (/forbidden/i.test(message)) {
      return jsonResponse({ error: 'forbidden' }, 403);
    }
    return jsonResponse({ error: message }, 500);
  }
});
