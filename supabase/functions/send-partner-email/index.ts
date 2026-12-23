import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import nodemailer from 'https://esm.sh/nodemailer@6.9.8';
import { renderEmailBody, renderSigoEmail } from '../_shared/email-theme.ts';

const DISPATCH_SECRET = Deno.env.get('PARTNER_EMAIL_DISPATCH_SECRET');
const SMTP_HOST = Deno.env.get('SMTP_HOST');
const SMTP_PORT = parseInt(Deno.env.get('SMTP_PORT') || '465');
const SMTP_USER = Deno.env.get('SMTP_USER') || 'noreply@litxtech.com';
const SMTP_PASS = Deno.env.get('SMTP_PASS');
const FROM_EMAIL = Deno.env.get('FROM_EMAIL') || 'noreply@litxtech.com';
const FROM_NAME = Deno.env.get('FROM_NAME') || 'Sigo';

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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const secret = req.headers.get('x-dispatch-secret');
  if (!DISPATCH_SECRET || secret !== DISPATCH_SECRET) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  try {
    const body = await req.json();
    if (body.action !== 'flush') {
      return jsonResponse({ error: 'Invalid action' }, 400);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const { data: claimData, error: claimError } = await supabase.rpc('partner_email_claim_batch', { p_limit: 10 });
    if (claimError) {
      console.error('Claim error:', claimError);
      throw claimError;
    }

    const emails = claimData?.emails || [];
    if (emails.length === 0) {
      return jsonResponse({ sent: 0, failed: 0, total: 0 });
    }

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

    for (const email of emails) {
      try {
        const html = renderSigoEmail({
          preheader: `${email.subject} — Sigo`,
          badge: 'PARTNER NOTIFICATION',
          title: email.subject,
          bodyHtml: renderEmailBody(email.body_text, email.body_html),
          footerNote: 'This email was sent by the Sigo Partner Team.',
        });

        const info = await transporter.sendMail({
          from: `"${FROM_NAME}" <${FROM_EMAIL}>`,
          to: email.recipient,
          subject: email.subject,
          text: email.body_text,
          html,
        });

        await supabase.rpc('partner_email_mark_sent', {
          p_id: email.id,
          p_provider_message_id: `nodemailer-${info.messageId}`,
        });
        sent++;
      } catch (err) {
        console.error('Send error for', email.id, ':', err);
        await supabase.rpc('partner_email_mark_failed', {
          p_id: email.id,
          p_error: err instanceof Error ? err.message : String(err),
        });
        failed++;
      }
    }

    transporter.close();

    return jsonResponse({ sent, failed, total: emails.length });
  } catch (err) {
    console.error('Edge function error:', err);
    return jsonResponse({ error: err instanceof Error ? err.message : 'Internal error' }, 500);
  }
});
