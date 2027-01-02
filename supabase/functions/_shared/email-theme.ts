// Sigo transactional & administrative e-mail theme.
// Sweet-pink palette mirrors the app brand (#FF1685 / #FF4FA0 / #FCE8F1).
// All styles are inline for broad e-mail client support.

export const SIGO_STORE = {
  appStoreUrl: 'https://apps.apple.com/app/sigo-video-call/id6845802520',
  googlePlayUrl: 'https://play.google.com/store/apps/details?id=com.sigo.litxtech',
  appStoreBadgeUrl: 'https://sigochat.com/assets/email/app-store-badge.png',
  googlePlayBadgeUrl: 'https://sigochat.com/assets/email/google-play-badge.png',
} as const;

export const SIGO_EMAIL = {
  pink: '#FF1685',
  pinkLight: '#FF4FA0',
  pinkDeep: '#D90F6F',
  soft: '#FCE8F1',
  softStrong: '#FFE3F0',
  bg: '#FFF7FB',
  card: '#FFFFFF',
  ink: '#2A0A18',
  body: '#5B2439',
  muted: '#9A6179',
  border: '#FFD3E3',
  supportUrl: 'https://litxtech.com/sigo',
  siteUrl: 'https://sigochat.com',
  logoUrl: 'https://sigochat.com/assets/sigo-logo-round.png',
  // Uygulamayı açan köprü sayfası (Android intent:// / iOS sigo:// + mağaza yedeği).
  openAppUrl: 'https://sigochat.com/open/',
  openCallsUrl: 'https://sigochat.com/open/?to=calls',
} as const;

export function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function textToParagraphs(text: string): string {
  const normalized = String(text ?? '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return '';
  return normalized
    .split(/\n{2,}/)
    .map((part) => `<p style="margin:0 0 14px;line-height:1.75;font-size:15px;color:${SIGO_EMAIL.body};">${escapeHtml(part).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

export function renderEmailBody(bodyText: string, bodyHtml?: string | null): string {
  const html = String(bodyHtml ?? '').trim();
  if (html) {
    return `<div style="font-size:15px;line-height:1.75;color:${SIGO_EMAIL.body};">${html}</div>`;
  }
  return textToParagraphs(bodyText);
}

export interface SigoEmailOptions {
  preheader?: string;
  badge?: string;
  title: string;
  intro?: string[];
  bodyHtml?: string;
  token?: string;
  tokenLabel?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  fallbackUrl?: string;
  note?: string;
  fallbackText?: string;
  supportText?: string;
  supportLabel?: string;
  footerNote?: string;
  unsubscribeUrl?: string;
  showStoreBadges?: boolean;
}

export function renderSigoEmail(options: SigoEmailOptions): string {
  const {
    preheader,
    badge = 'SIGO',
    title,
    intro = [],
    bodyHtml = '',
    token,
    tokenLabel = 'VERIFICATION CODE',
    ctaLabel,
    ctaUrl,
    fallbackUrl,
    note,
    fallbackText = 'If the button does not work, paste this link into your browser:',
    supportText = 'Need help?',
    supportLabel = 'Sigo Support',
    footerNote = 'Sigo is a live video chat app developed by LITXTECH LTD.',
    unsubscribeUrl,
    showStoreBadges = true,
  } = options;

  const preheaderHtml = preheader
    ? `<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;color:${SIGO_EMAIL.bg};">${escapeHtml(preheader)}</div>`
    : '';

  const introHtml = intro
    .filter(Boolean)
    .map((line) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.75;color:${SIGO_EMAIL.body};">${escapeHtml(line)}</p>`)
    .join('');

  const tokenHtml = token
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 8px;">
        <tr>
          <td align="center" style="background-color:#FFF0F7;border:1px dashed #FF9ACD;border-radius:18px;padding:20px 16px;">
            <div style="font-size:11px;font-weight:800;letter-spacing:1.6px;text-transform:uppercase;color:${SIGO_EMAIL.muted};margin-bottom:8px;">${escapeHtml(tokenLabel)}</div>
            <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:34px;line-height:1.2;font-weight:800;letter-spacing:8px;color:${SIGO_EMAIL.pinkDeep};">${escapeHtml(token)}</div>
          </td>
        </tr>
      </table>`
    : '';

  const ctaHtml = ctaLabel && ctaUrl
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 6px;">
        <tr>
          <td align="center" bgcolor="${SIGO_EMAIL.pink}" style="border-radius:999px;background-color:${SIGO_EMAIL.pink};box-shadow:0 10px 24px rgba(255,22,133,0.24);">
            <a href="${escapeHtml(ctaUrl)}" target="_blank" style="display:inline-block;padding:15px 30px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.2;font-weight:800;color:#FFFFFF;text-decoration:none;border-radius:999px;">${escapeHtml(ctaLabel)}</a>
          </td>
        </tr>
      </table>`
    : '';

  const fallbackUrlValue = fallbackUrl ?? ctaUrl;
  const fallbackHtml = fallbackUrlValue
    ? `<p style="margin:16px 0 0;font-size:12px;line-height:1.65;color:${SIGO_EMAIL.muted};">
        ${escapeHtml(fallbackText)}<br>
        <a href="${escapeHtml(fallbackUrlValue)}" target="_blank" style="color:${SIGO_EMAIL.pink};word-break:break-all;text-decoration:underline;">${escapeHtml(fallbackUrlValue)}</a>
      </p>`
    : '';

  const noteHtml = note
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 0;">
        <tr>
          <td style="background-color:#FFF7FB;border:1px solid ${SIGO_EMAIL.border};border-radius:14px;padding:13px 16px;font-size:13px;line-height:1.6;color:${SIGO_EMAIL.body};">
            ${escapeHtml(note)}
          </td>
        </tr>
      </table>`
    : '';

  const unsubscribeHtml = unsubscribeUrl
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:18px auto 0;">
        <tr>
          <td align="center" bgcolor="#FFF7FB" style="border:1px solid ${SIGO_EMAIL.border};border-radius:999px;background-color:#FFF7FB;">
            <a href="${escapeHtml(unsubscribeUrl)}" target="_blank" style="display:inline-block;padding:11px 22px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:1.2;font-weight:800;color:${SIGO_EMAIL.pinkDeep};text-decoration:none;border-radius:999px;">Unsubscribe</a>
          </td>
        </tr>
      </table>
      <p style="margin:8px 0 0;font-size:11px;line-height:1.6;color:${SIGO_EMAIL.muted};text-align:center;">If you don't want to receive emails from Sigo, press the Unsubscribe button above. You can opt out at any time.</p>`
    : '';

  const storeBadgesHtml = showStoreBadges
    ? `<div style="margin:22px 0 0;text-align:center;">
        <p style="margin:0 0 10px;font-size:12px;line-height:1.6;font-weight:700;color:${SIGO_EMAIL.muted};">Get Sigo on your phone</p>
        <div style="line-height:0;font-size:0;">
          <a href="${SIGO_STORE.appStoreUrl}" target="_blank" style="display:inline-block;margin:0 4px 8px;text-decoration:none;">
            <img src="${SIGO_STORE.appStoreBadgeUrl}" width="143" height="48" alt="Download on the App Store" style="display:block;width:143px;height:48px;border:0;outline:none;text-decoration:none;">
          </a>
          <a href="${SIGO_STORE.googlePlayUrl}" target="_blank" style="display:inline-block;margin:0 4px 8px;text-decoration:none;">
            <img src="${SIGO_STORE.googlePlayBadgeUrl}" width="161" height="48" alt="Get it on Google Play" style="display:block;width:161px;height:48px;border:0;outline:none;text-decoration:none;">
          </a>
        </div>
      </div>`
    : '';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light only">
    <meta name="supported-color-schemes" content="light only">
    <title>${escapeHtml(title)}</title>
    <style>
      @media only screen and (max-width: 620px) {
        .sigo-shell { padding: 12px 8px !important; }
        .sigo-card-body { padding: 26px 20px 6px !important; }
        .sigo-card-footer { padding: 20px 20px 22px !important; }
        .sigo-header { padding: 22px 20px !important; }
        .sigo-title { font-size: 24px !important; }
        .sigo-token { font-size: 29px !important; letter-spacing: 6px !important; }
      }
    </style>
  </head>
  <body style="margin:0;padding:0;background-color:${SIGO_EMAIL.bg};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
    ${preheaderHtml}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${SIGO_EMAIL.bg};">
      <tr>
        <td align="center" class="sigo-shell" style="padding:30px 14px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;background-color:${SIGO_EMAIL.card};border:1px solid ${SIGO_EMAIL.border};border-radius:24px;border-collapse:separate;box-shadow:0 18px 44px rgba(255,22,133,0.10);overflow:hidden;">
            <tr>
              <td class="sigo-header" bgcolor="${SIGO_EMAIL.pink}" style="padding:26px 30px;background-color:${SIGO_EMAIL.pink};background-image:linear-gradient(135deg,${SIGO_EMAIL.pinkLight} 0%,${SIGO_EMAIL.pink} 55%,${SIGO_EMAIL.pinkDeep} 100%);">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td valign="middle" style="padding:0 14px 0 0;">
                      <img src="${SIGO_EMAIL.logoUrl}" width="56" height="56" alt="Sigo" style="display:block;width:56px;height:56px;border-radius:50%;border:0;outline:none;text-decoration:none;background-color:#FFFFFF;">
                    </td>
                    <td valign="middle">
                      <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:23px;line-height:1.1;font-weight:800;letter-spacing:-0.4px;color:#FFFFFF;">Sigo</div>
                      <div style="margin-top:4px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:10px;line-height:1.2;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;color:#FFE3F0;">${escapeHtml(badge)}</div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td class="sigo-card-body" style="padding:32px 30px 8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
                <h1 class="sigo-title" style="margin:0 0 16px;font-size:28px;line-height:1.2;font-weight:800;letter-spacing:-0.6px;color:${SIGO_EMAIL.ink};">${escapeHtml(title)}</h1>
                ${introHtml}
                ${tokenHtml}
                ${bodyHtml}
                ${ctaHtml}
                ${fallbackHtml}
                ${noteHtml}
              </td>
            </tr>
            <tr>
              <td class="sigo-card-footer" style="padding:24px 30px 26px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
                <div style="height:1px;line-height:1px;font-size:0;background-color:#FFE6F1;margin-bottom:16px;">&nbsp;</div>
                <p style="margin:0 0 8px;font-size:12px;line-height:1.6;color:${SIGO_EMAIL.muted};">${escapeHtml(footerNote)}</p>
                <p style="margin:0;font-size:12px;line-height:1.6;color:${SIGO_EMAIL.muted};">
                  ${escapeHtml(supportText)}
                  <a href="${SIGO_EMAIL.supportUrl}" target="_blank" style="color:${SIGO_EMAIL.pink};font-weight:700;text-decoration:underline;">${escapeHtml(supportLabel)}</a>
                </p>
                ${unsubscribeHtml}
                ${storeBadgesHtml}
                <p style="margin:14px 0 0;font-size:11px;line-height:1.5;color:#B47A90;">© 2026 LITXTECH LTD · Sigo</p>
              </td>
            </tr>
          </table>
          <div style="margin-top:14px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:11px;line-height:1.5;color:#B47A90;text-align:center;">
            This email was sent via <a href="${SIGO_EMAIL.siteUrl}" target="_blank" style="color:${SIGO_EMAIL.pink};text-decoration:none;font-weight:700;">sigochat.com</a>.
          </div>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export interface SigoWelcomeEmailOptions {
  firstName?: string | null;
  unsubscribeUrl?: string;
}

function welcomeCard(title: string, text: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 10px;">
    <tr>
      <td style="background-color:#FFF7FB;border:1px solid ${SIGO_EMAIL.border};border-radius:14px;padding:13px 15px;">
        <div style="font-size:15px;line-height:1.35;font-weight:800;color:${SIGO_EMAIL.ink};margin-bottom:3px;">${escapeHtml(title)}</div>
        <div style="font-size:13px;line-height:1.65;color:${SIGO_EMAIL.body};">${escapeHtml(text)}</div>
      </td>
    </tr>
  </table>`;
}

function welcomeSectionLabel(label: string): string {
  return `<p style="margin:22px 0 10px;font-size:11px;line-height:1.4;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;color:${SIGO_EMAIL.muted};">${escapeHtml(label)}</p>`;
}

export function renderSigoWelcomeEmail(options: SigoWelcomeEmailOptions = {}): string {
  const firstName = String(options.firstName ?? '').trim().split(/\s+/)[0] || '';
  const title = firstName ? `Welcome to Sigo, ${firstName}!` : 'Welcome to Sigo!';
  const preheader = firstName
    ? `${firstName}, we're so happy to have you with us — welcome to Sigo!`
    : "We're so happy to have you with us — welcome to Sigo!";

  const bodyHtml = `
    ${welcomeSectionLabel('What you can do on Sigo')}
    ${welcomeCard('Discover people', 'Meet new people from around the world and find conversations that match your vibe.')}
    ${welcomeCard('Private messages with translation', 'Chat one-to-one and keep the conversation going, even across languages.')}
    ${welcomeCard('Video and voice calls', 'Turn a good chat into a face-to-face moment with consent-first video and voice calls.')}
    ${welcomeCard('Share your moments', 'Post photos and updates so people can get to know the real you.')}
    ${welcomeSectionLabel('Make your profile stand out')}
    ${welcomeCard('Add a clear profile photo', 'Profiles with a photo appear higher in Discover, so a clear first photo makes it much easier for people to say hello.')}
    ${welcomeCard('Complete identity verification', 'Verified profiles show a verification badge, and verification helps keep Sigo safe for everyone.')}
    ${welcomeCard('Keep Sigo kind and safe', 'Be respectful, follow the community rules, and use the report and block tools whenever something feels off.')}
  `;

  return renderSigoEmail({
    preheader,
    badge: 'WELCOME TO SIGO',
    title,
    intro: [
      "We're so happy to have you with us! Sigo is where real conversations, new connections and fun moments come together.",
      "Your account is ready. Here's a quick look at what you can do on Sigo:",
    ],
    bodyHtml,
    ctaLabel: 'Explore Sigo',
    ctaUrl: SIGO_EMAIL.openAppUrl,
    footerNote: 'This email was sent by Sigo Management. Welcome to the Sigo family!',
    unsubscribeUrl: options.unsubscribeUrl,
  });
}

export interface SigoAccountDeletedEmailOptions {
  firstName?: string | null;
  unsubscribeUrl?: string;
}

export function renderSigoAccountDeletedEmail(options: SigoAccountDeletedEmailOptions = {}): string {
  const firstName = String(options.firstName ?? '').trim().split(/\s+/)[0] || '';
  const title = "We're sorry to see you go";
  const preheader = "Your Sigo account has been deleted. We're sorry to see you go.";

  const bodyHtml = `
    ${welcomeCard('Your account has been deleted', 'Your profile and personal information have been removed, and your active sessions have been closed.')}
    ${welcomeCard('Limited record retention', 'Some records may be kept for a limited period where required for legal, tax, fraud-prevention, or payment obligations. These records are stored with your identity anonymized.')}
    ${welcomeCard('Would you like to come back?', "You're always welcome on Sigo. If you'd like to return, you can download our app from the App Store or Google Play using the links at the bottom of this email.")}
    ${welcomeCard('Need help?', 'If you did not request this deletion, contact us immediately at support@litxtech.com.')}
  `;

  return renderSigoEmail({
    preheader,
    badge: 'ACCOUNT DELETED',
    title,
    intro: [
      firstName
        ? `Hi ${firstName}, your Sigo account has been permanently deleted. We're sorry to see you go.`
        : "Your Sigo account has been permanently deleted. We're sorry to see you go.",
      'Here is what happens now:',
    ],
    bodyHtml,
    footerNote: 'This email was sent by Sigo Management.',
    unsubscribeUrl: options.unsubscribeUrl,
  });
}

export interface SigoAgencyPortalCredentialsEmailOptions {
  locale?: string | null;
  agencyName?: string | null;
  email: string;
  password: string;
  portalUrl?: string;
}

export function renderSigoAgencyPortalCredentialsEmail(
  options: SigoAgencyPortalCredentialsEmailOptions
): string {
  const tr = String(options.locale ?? '').toLowerCase().startsWith('tr');
  const agencyName = String(options.agencyName ?? '').trim();
  const portalUrl = options.portalUrl || 'https://agency.sigochat.com/login';
  const email = escapeHtml(options.email);
  const password = escapeHtml(options.password);
  const displayAgency = agencyName ? escapeHtml(agencyName) : '';

  const boxLabel = (label: string, value: string, size: number, spacing: string) => `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px;">
      <tr>
        <td style="background-color:#FFF7FB;border:1px solid ${SIGO_EMAIL.border};border-radius:16px;padding:14px 18px;">
          <div style="font-size:10px;line-height:1.4;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;color:${SIGO_EMAIL.muted};margin-bottom:6px;">${escapeHtml(label)}</div>
          <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:${size}px;line-height:1.35;font-weight:800;letter-spacing:${spacing};color:${SIGO_EMAIL.pinkDeep};word-break:break-all;">${value}</div>
        </td>
      </tr>
    </table>`;

  const bodyHtml = tr
    ? `
      ${boxLabel('E-posta adresi', email, 17, '0')}
      ${boxLabel('Geçici şifre', password, 22, '2px')}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 0;">
        <tr>
          <td style="background-color:#FFF0F7;border:1px solid ${SIGO_EMAIL.border};border-radius:14px;padding:13px 16px;font-size:13px;line-height:1.65;color:${SIGO_EMAIL.body};">
            Güvenliğiniz için ilk girişte yeni şifrenizi iki kez yazmanız istenir. Sonraki girişlerde şifre değiştirme kartı bir daha açılmaz.
          </td>
        </tr>
      </table>`
    : `
      ${boxLabel('Email address', email, 17, '0')}
      ${boxLabel('Temporary password', password, 22, '2px')}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 0;">
        <tr>
          <td style="background-color:#FFF0F7;border:1px solid ${SIGO_EMAIL.border};border-radius:14px;padding:13px 16px;font-size:13px;line-height:1.65;color:${SIGO_EMAIL.body};">
            For your security, you will be asked to enter your new password twice on first sign-in. The password change card will not open again on later sign-ins.
          </td>
        </tr>
      </table>`;

  return renderSigoEmail({
    preheader: tr
      ? 'Ajans paneli giriş bilgileriniz hazır.'
      : 'Your agency portal sign-in details are ready.',
    badge: 'AGENCY PORTAL',
    title: tr ? 'Ajans paneli giriş bilgileriniz' : 'Your agency portal sign-in details',
    intro: tr
      ? [
          displayAgency
            ? `${displayAgency} ajans başvurunuz için panel giriş hesabınız oluşturuldu.`
            : 'Ajans başvurunuz için panel giriş hesabınız oluşturuldu.',
          'Aşağıdaki e-posta adresi ve geçici şifre ile ajans panelinize giriş yapabilirsiniz.',
        ]
      : [
          displayAgency
            ? `Your portal sign-in account is ready for the ${displayAgency} agency application.`
            : 'Your portal sign-in account is ready for your agency application.',
          'Use the email address and temporary password below to sign in to the agency portal.',
        ],
    bodyHtml,
    ctaLabel: tr ? 'Ajans paneline giriş yap' : 'Sign in to the agency portal',
    ctaUrl: portalUrl,
    fallbackText: tr
      ? 'Düğme çalışmazsa bu bağlantıyı tarayıcınıza yapıştırın:'
      : 'If the button does not work, paste this link into your browser:',
    note: tr
      ? 'Bu şifre yalnızca sizin içindir. Siz istemediyseniz bu e-postayı dikkate almayın ve destek ekibine bildirin.'
      : 'This password is only for you. If you did not request it, ignore this email and notify support.',
    footerNote: tr
      ? 'Bu işlemsel e-posta Sigo Ajans Paneli tarafından gönderildi.'
      : 'This transactional email was sent by the Sigo Agency Portal.',
    showStoreBadges: false,
  });
}

export interface SigoMissedCallEmailOptions {
  firstName?: string | null;
  unsubscribeUrl?: string;
}

export function renderSigoMissedCallEmail(options: SigoMissedCallEmailOptions = {}): string {
  const firstName = String(options.firstName ?? '').trim().split(/\s+/)[0] || '';
  const title = "You're being called on Sigo";
  const preheader = 'Someone is trying to reach you — come back now, see who called you, and start earning.';

  const bodyHtml = `
    ${welcomeCard('See who called', 'Open Sigo to see who tried to call you and call them back.')}
    ${welcomeCard('Come back now', 'Someone is waiting to hear from you. Return to the app and reconnect right away.')}
    ${welcomeCard('Start earning', 'Stay active on Sigo, answer calls, and start earning on the app.')}
  `;

  return renderSigoEmail({
    preheader,
    badge: 'YOU HAVE MISSED CALLS',
    title,
    intro: [
      firstName
        ? `Hi ${firstName}, you have missed calls on Sigo and someone is trying to reach you.`
        : 'You have missed calls on Sigo and someone is trying to reach you.',
      'Here is what you can do right now:',
    ],
    bodyHtml,
    ctaLabel: 'Back to Sigo',
    ctaUrl: SIGO_EMAIL.openCallsUrl,
    note: "Don't keep them waiting — see who called you and call back now.",
    footerNote: 'This email was sent by Sigo Management.',
    unsubscribeUrl: options.unsubscribeUrl,
  });
}
