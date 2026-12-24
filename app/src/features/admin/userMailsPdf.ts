import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { fmtDateTime, fmtNumber, fmtRelative, shortId } from './format';
import { pdfAvatarHtml, pdfImageDataUrl, resolvePdfImages } from './pdfImages';

export interface MailPdfContact {
  id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  full_name: string | null;
  avatar_url?: string | null;
  email: string | null;
  email_confirmed_at: string | null;
  phone: string | null;
  phone_confirmed_at: string | null;
  country_code: string | null;
  language: string | null;
  status: string | null;
  created_at: string;
  last_login_at: string | null;
  login_count: number;
  logins_today?: number;
  online: boolean;
  last_seen_at: string | null;
  admin_role: string | null;
  client_platform?: string | null;
  os_name?: string | null;
  os_version?: string | null;
  device_model?: string | null;
  app_version?: string | null;
  browser?: string | null;
  client_last_seen_at?: string | null;
}

const PLATFORM_LABELS: Record<string, string> = {
  ios: 'iOS',
  android: 'Android',
  web: 'Web',
  other: 'Diğer',
  unknown: 'Bilinmiyor',
};

function platformLabel(platform: string | null | undefined): string {
  if (!platform) return 'Bilinmiyor';
  return PLATFORM_LABELS[platform] ?? platform;
}

function platformOsText(contact: MailPdfContact): string {
  const parts: string[] = [];
  const os = [contact.os_name, contact.os_version].filter(Boolean).join(' ');
  if (os) parts.push(os);
  if (contact.browser) parts.push(contact.browser);
  if (contact.app_version) parts.push(`Sigo ${contact.app_version}`);
  if (contact.device_model) parts.push(contact.device_model);
  return parts.join(' · ') || '—';
}

function platformCountsText(contacts: MailPdfContact[]): string {
  const counts = { ios: 0, android: 0, web: 0, unknown: 0 };
  for (const contact of contacts) {
    const key = contact.client_platform;
    if (key === 'ios' || key === 'android' || key === 'web') counts[key] += 1;
    else counts.unknown += 1;
  }
  return `Android ${fmtNumber(counts.android)} · iOS ${fmtNumber(counts.ios)} · Web ${fmtNumber(counts.web)} · Bilinmiyor ${fmtNumber(counts.unknown)}`;
}

function esc(value: string | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function displayName(contact: MailPdfContact): string {
  const full = (contact.full_name || '').trim();
  if (full) return full;
  if (contact.username) return contact.username;
  if (contact.email) return contact.email;
  return 'İsimsiz kullanıcı';
}

function safeSlug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'kullanici'
  );
}

function dateStamp(): string {
  const now = new Date();
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
}

function loginSummary(contact: MailPdfContact): string {
  return contact.last_login_at
    ? `${fmtDateTime(contact.last_login_at)} (${fmtRelative(contact.last_login_at)})`
    : 'Hiç giriş yapmadı';
}

function buildSingleHtml(contact: MailPdfContact, images: Map<string, string>): string {
  const headAvatar = pdfAvatarHtml(images, contact.avatar_url, { px: 68, name: displayName(contact) });
  const rows: [string, string][] = [
    ['Ad Soyad', [contact.first_name, contact.last_name].filter(Boolean).join(' ') || '—'],
    ['Kullanıcı adı', contact.username ? `@${contact.username}` : '—'],
    ['Kullanıcı ID', contact.id],
    ['Kısa ID', shortId(contact.id)],
    ['E-posta', contact.email || 'Kayıtlı değil'],
    ['E-posta doğrulama', contact.email_confirmed_at ? fmtDateTime(contact.email_confirmed_at) : 'Doğrulanmadı'],
    ['Telefon', contact.phone || 'Kayıtlı değil'],
    ['Telefon doğrulama', contact.phone_confirmed_at ? fmtDateTime(contact.phone_confirmed_at) : '—'],
    ['Durum', contact.status || '—'],
    ['Ülke', contact.country_code ? contact.country_code.toUpperCase() : '—'],
    ['Dil', contact.language ? contact.language.toUpperCase() : '—'],
    ['Son giriş', loginSummary(contact)],
    ['Bugünkü giriş', `${fmtNumber(contact.logins_today ?? 0)} kez`],
    ['Toplam giriş', `${fmtNumber(contact.login_count)} kez`],
    ['Platform', platformLabel(contact.client_platform)],
    ['İşletim sistemi', [contact.os_name, contact.os_version].filter(Boolean).join(' ') || '—'],
    ['Cihaz modeli', contact.device_model || '—'],
    ['Uygulama sürümü', contact.app_version || '—'],
    ['Tarayıcı', contact.browser || '—'],
    [
      'İstemci son görülme',
      contact.client_last_seen_at
        ? `${fmtDateTime(contact.client_last_seen_at)} (${fmtRelative(contact.client_last_seen_at)})`
        : '—',
    ],
    ['Son görülme', contact.last_seen_at ? fmtDateTime(contact.last_seen_at) : '—'],
    ['Çevrimiçi', contact.online ? 'Evet' : 'Hayır'],
    ['Kayıt tarihi', fmtDateTime(contact.created_at)],
    ['Yönetici rolü', contact.admin_role || '—'],
  ];
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><style>
    @page { margin: 24px; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #241a33; margin: 0; }
    .brand { color: #7a2bd6; font-size: 20px; font-weight: 800; }
    h1 { font-size: 17px; margin: 4px 0; }
    .meta { color: #6b7280; font-size: 11px; margin-bottom: 14px; }
    table { width: 100%; border-collapse: collapse; }
    td { border: 1px solid #e3def2; padding: 8px 10px; font-size: 12px; vertical-align: top; }
    td.k { width: 34%; background: #f7f5fc; font-weight: 700; color: #4b4560; }
    .foot { margin-top: 12px; color: #8a849c; font-size: 10px; }
    .headrow { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; }
    .headright { text-align: center; font-size: 10px; color: #4b4560; max-width: 100px; }
    .headright .who { display: block; margin-top: 4px; font-weight: 700; color: #3a2f66; }
  </style></head><body>
    <div class="headrow">
      <div>
        <div class="brand">Sigo Chat</div>
        <h1>Kullanıcı Mail Raporu</h1>
        <div class="meta">Oluşturulma: ${esc(fmtDateTime(new Date().toISOString()))}</div>
      </div>
      ${
        headAvatar
          ? `<div class="headright">${headAvatar}<span class="who">${esc(
              contact.username ? `@${contact.username}` : displayName(contact),
            )}</span></div>`
          : ''
      }
    </div>
    <table>${rows.map(([k, v]) => `<tr><td class="k">${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>
    <div class="foot">Kullanıcı: ${esc(displayName(contact))}${contact.username ? ` (@${esc(contact.username)})` : ''}</div>
  </body></html>`;
}

function buildAllHtml(contacts: MailPdfContact[], images: Map<string, string>): string {
  const totalToday = contacts.reduce((sum, c) => sum + (c.logins_today ?? 0), 0);
  const activeToday = contacts.filter((c) => (c.logins_today ?? 0) > 0).length;
  const totalLogins = contacts.reduce((sum, c) => sum + (c.login_count || 0), 0);
  const withEmail = contacts.filter((c) => c.email && c.email.trim()).length;
  const withPhone = contacts.filter((c) => c.phone && c.phone.trim()).length;
  const body = contacts
    .map((contact) => {
      const today = contact.logins_today ?? 0;
      const platformTitle = platformLabel(contact.client_platform);
      const platformSub = platformOsText(contact);
      return `<tr>
        <td class="peer">${pdfAvatarHtml(images, contact.avatar_url, { px: 20, name: displayName(contact) })} <strong>${esc(
          displayName(contact),
        )}</strong><br><span class="sub">${contact.username ? `@${esc(contact.username)}` : esc(shortId(contact.id))}</span></td>
        <td><strong>${esc(platformTitle)}</strong><br><span class="sub">${esc(platformSub)}</span></td>
        <td>${esc(contact.email || 'Kayıtlı değil')}</td>
        <td>${esc(contact.phone || '—')}</td>
        <td>${esc(loginSummary(contact))}</td>
        <td class="num">${esc(fmtNumber(contact.login_count))}</td>
        <td class="num ${today > 0 ? 'today' : ''}">${esc(fmtNumber(today))}</td>
        <td>${esc(fmtDateTime(contact.created_at))}</td>
      </tr>`;
    })
    .join('');
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><style>
    @page { size: A4 landscape; margin: 18px; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #241a33; margin: 0; }
    .brand { color: #7a2bd6; font-size: 18px; font-weight: 800; }
    h1 { font-size: 15px; margin: 3px 0; }
    .meta { color: #6b7280; font-size: 10px; margin-bottom: 8px; }
    .summary { background: #f5f3ff; border: 1px solid #dcd7f5; border-radius: 6px; padding: 7px 9px; font-size: 10px; color: #3a2f66; margin-bottom: 8px; }
    table { width: 100%; border-collapse: collapse; }
    th { background: #f1edff; color: #3a2f66; font-size: 9.5px; text-align: left; padding: 6px 5px; border: 1px solid #e6e2f2; }
    td { font-size: 9.5px; padding: 5px; border: 1px solid #efecf7; vertical-align: top; }
    tr:nth-child(even) td { background: #faf9fe; }
    .sub { color: #7a748f; font-size: 8.5px; }
    .peer { white-space: nowrap; }
    .num { text-align: center; font-weight: 700; }
    .today { color: #7a2bd6; font-weight: 800; }
    .foot { margin-top: 8px; color: #9ca3af; font-size: 9px; text-align: center; }
  </style></head><body>
    <div class="brand">Sigo Chat</div>
    <h1>Kullanıcı Mail Listesi</h1>
    <div class="meta">Oluşturulma: ${esc(fmtDateTime(new Date().toISOString()))}</div>
    <div class="summary">Toplam ${esc(fmtNumber(contacts.length))} kişi · ${esc(fmtNumber(withEmail))} e-posta · ${esc(fmtNumber(withPhone))} telefon · Bugün giriş yapan ${esc(fmtNumber(activeToday))} kişi (${esc(fmtNumber(totalToday))} giriş) · Toplam ${esc(fmtNumber(totalLogins))} giriş<br>Platform: ${esc(platformCountsText(contacts))}</div>
    <table>
      <thead><tr><th style="width:13%">Kullanıcı</th><th style="width:16%">Platform / İşletim sistemi</th><th style="width:19%">E-posta</th><th style="width:10%">Telefon</th><th style="width:17%">Son giriş</th><th style="width:6%;text-align:center">Toplam</th><th style="width:6%;text-align:center">Bugün</th><th style="width:13%">Kayıt</th></tr></thead>
      <tbody>${body}</tbody>
    </table>
  </body></html>`;
}

export async function createMailPdf(
  contacts: MailPdfContact[],
  mode: 'single' | 'all',
): Promise<{ uri: string; filename: string; shareText: string }> {
  if (contacts.length === 0) throw new Error('PDF oluşturmak için kullanıcı bulunamadı.');
  const images =
    mode === 'single'
      ? new Map<string, string>()
      : await resolvePdfImages(
          contacts.map((contact) => contact.avatar_url),
          22,
        );
  if (mode === 'single') {
    // Başlıktaki avatar daha büyük basılır; liste satırlarından ayrı çözülür.
    const subjectUrl = contacts[0].avatar_url?.trim() ?? '';
    const subjectImage = await pdfImageDataUrl(subjectUrl, 72);
    if (subjectUrl && subjectImage) images.set(subjectUrl, subjectImage);
  }
  const html =
    mode === 'single' ? buildSingleHtml(contacts[0], images) : buildAllHtml(contacts, images);
  const stamp = dateStamp();
  const filename =
    mode === 'single'
      ? `sigo-kullanici-${safeSlug(contacts[0].username || contacts[0].email || contacts[0].id)}-${stamp}.pdf`
      : `sigo-kullanici-mailleri-${stamp}.pdf`;
  const result = await Print.printToFileAsync({
    html,
    base64: true,
    width: mode === 'all' ? 842 : 595,
    height: mode === 'all' ? 595 : 842,
  });
  let uri = result.uri;
  if (result.base64) {
    const FileSystem = await import('expo-file-system/legacy');
    const directory = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
    if (directory) {
      const target = `${directory}${filename}`;
      await FileSystem.writeAsStringAsync(target, result.base64, { encoding: 'base64' });
      uri = target;
    }
  }
  let shareText: string;
  if (mode === 'single') {
    const c = contacts[0];
    shareText = [
      `Sigo Chat kullanıcı raporu: ${displayName(c)}`,
      c.username ? `Kullanıcı adı: @${c.username}` : '',
      `E-posta: ${c.email || 'Kayıtlı değil'}`,
      `Telefon: ${c.phone || 'Kayıtlı değil'}`,
      `Son giriş: ${loginSummary(c)}`,
      `Bugünkü giriş: ${fmtNumber(c.logins_today ?? 0)}`,
      `Toplam giriş: ${fmtNumber(c.login_count)}`,
      `Platform: ${platformLabel(c.client_platform)}`,
      `İşletim sistemi: ${[c.os_name, c.os_version].filter(Boolean).join(' ') || '—'}`,
      `Cihaz: ${c.device_model || '—'}`,
      `Uygulama sürümü: ${c.app_version || '—'}`,
      `Tarayıcı: ${c.browser || '—'}`,
    ]
      .filter(Boolean)
      .join('\n');
  } else {
    const totalToday = contacts.reduce((sum, c) => sum + (c.logins_today ?? 0), 0);
    const activeToday = contacts.filter((c) => (c.logins_today ?? 0) > 0).length;
    shareText = `Sigo Chat kullanıcı listesi (${fmtNumber(contacts.length)} kişi)\nBugün giriş yapan: ${fmtNumber(activeToday)} kişi (${fmtNumber(totalToday)} giriş)\nPlatform: ${platformCountsText(contacts)}\nPDF dosyası ektedir.`;
  }
  return { uri, filename, shareText };
}

export async function shareMailPdf(uri: string, dialogTitle: string): Promise<void> {
  const available = await Sharing.isAvailableAsync();
  if (!available) throw new Error('Bu cihazda dosya paylaşımı kullanılamıyor.');
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle,
  });
}
