import { formatDateTime, formatNumber, relativeTime, shortId } from '../lib/format';
import { resolvePdfImages } from '../lib/pdfImages';
import { countryLabel, languageLabel, roleLabel } from '../lib/labels';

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
  logins_today: number;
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

export interface ContactsPdfPayload {
  blob: Blob;
  filename: string;
  shareText: string;
}

type PdfMakeApi = {
  addVirtualFileSystem(vfs: Record<string, string>): void;
  createPdf(definition: Record<string, unknown>): { getBlob(callback: (blob: Blob) => void): void };
};

const STATUS_LABELS: Record<string, string> = {
  active: 'Aktif',
  suspended: 'Askıda',
  banned: 'Banlı',
  deleted: 'Silinmiş',
  pending: 'Beklemede',
};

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
  const platform = platformLabel(contact.client_platform);
  if (contact.client_platform) parts.push(platform);
  const os = [contact.os_name, contact.os_version].filter(Boolean).join(' ');
  if (os) parts.push(os);
  if (contact.browser) parts.push(contact.browser);
  if (contact.app_version) parts.push(`Sigo ${contact.app_version}`);
  return parts.join(' · ') || platform;
}

function platformCountsText(contacts: MailPdfContact[]): string {
  const counts = { ios: 0, android: 0, web: 0, unknown: 0 };
  for (const contact of contacts) {
    const key = contact.client_platform;
    if (key === 'ios' || key === 'android' || key === 'web') counts[key] += 1;
    else counts.unknown += 1;
  }
  return `Android ${formatNumber(counts.android)} · iOS ${formatNumber(counts.ios)} · Web ${formatNumber(counts.web)} · Bilinmiyor ${formatNumber(counts.unknown)}`;
}

function contactDisplayName(contact: MailPdfContact): string {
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

function statusText(status: string | null): string {
  if (!status) return '—';
  return STATUS_LABELS[status] ?? status;
}

function fullNameText(contact: MailPdfContact): string {
  return [contact.first_name, contact.last_name].filter(Boolean).join(' ') || '—';
}

function phoneText(contact: MailPdfContact): string {
  return contact.phone || 'Kayıtlı değil';
}

function loginSummaryText(contact: MailPdfContact): string {
  return contact.last_login_at
    ? `${formatDateTime(contact.last_login_at)} (${relativeTime(contact.last_login_at)})`
    : 'Hiç giriş yapmadı';
}

async function loadPdfMake(): Promise<PdfMakeApi> {
  const pdfMakeModule = await import('pdfmake/build/pdfmake');
  const fontsModule = await import('pdfmake/build/vfs_fonts');
  const pdfMake = (pdfMakeModule as unknown as { default?: unknown }).default ?? pdfMakeModule;
  const fonts = (fontsModule as unknown as { default?: unknown }).default ?? fontsModule;
  const api = pdfMake as PdfMakeApi;
  api.addVirtualFileSystem(fonts as Record<string, string>);
  return api;
}

function createBlob(api: PdfMakeApi, definition: Record<string, unknown>): Promise<Blob> {
  return new Promise<Blob>((resolve) => {
    api.createPdf(definition).getBlob((blob) => resolve(blob));
  });
}

function buildSingleContent(
  contact: MailPdfContact,
  generatedBy: string,
  images: Map<string, string>,
): Record<string, unknown>[] {
  const name = contactDisplayName(contact);
  const rows: [string, string][] = [
    ['Ad Soyad', fullNameText(contact)],
    ['Kullanıcı adı', contact.username ? `@${contact.username}` : '—'],
    ['Kullanıcı ID', contact.id],
    ['Kısa ID', shortId(contact.id)],
    ['E-posta', contact.email || 'Kayıtlı değil'],
    ['E-posta doğrulama', contact.email_confirmed_at ? formatDateTime(contact.email_confirmed_at) : 'Doğrulanmadı'],
    ['Telefon', phoneText(contact)],
    ['Telefon doğrulama', contact.phone_confirmed_at ? formatDateTime(contact.phone_confirmed_at) : '—'],
    ['Durum', statusText(contact.status)],
    ['Ülke', contact.country_code ? `${countryLabel(contact.country_code)} (${contact.country_code})` : '—'],
    ['Dil', languageLabel(contact.language)],
    ['Son giriş', loginSummaryText(contact)],
    ['Bugünkü giriş', `${formatNumber(contact.logins_today ?? 0)} kez`],
    ['Toplam giriş', `${formatNumber(contact.login_count)} kez`],
    ['Platform', platformLabel(contact.client_platform)],
    ['İşletim sistemi', [contact.os_name, contact.os_version].filter(Boolean).join(' ') || '—'],
    ['Cihaz modeli', contact.device_model || '—'],
    ['Uygulama sürümü', contact.app_version || '—'],
    ['Tarayıcı', contact.browser || '—'],
    [
      'İstemci son görülme',
      contact.client_last_seen_at
        ? `${formatDateTime(contact.client_last_seen_at)} (${relativeTime(contact.client_last_seen_at)})`
        : '—',
    ],
    ['Son görülme', contact.last_seen_at ? formatDateTime(contact.last_seen_at) : '—'],
    ['Çevrimiçi', contact.online ? 'Evet' : 'Hayır'],
    ['Kayıt tarihi', formatDateTime(contact.created_at)],
    ['Yönetici rolü', contact.admin_role ? roleLabel(contact.admin_role) : '—'],
  ];

  const headLines: Record<string, unknown>[] = [
    { text: 'Sigo Chat', fontSize: 20, bold: true, color: '#7a2bd6', margin: [0, 0, 0, 2] },
    { text: 'Kullanıcı Mail Raporu', fontSize: 15, bold: true, color: '#241a33', margin: [0, 0, 0, 4] },
    {
      text: `Oluşturulma: ${formatDateTime(new Date().toISOString())}   ·   Oluşturan: ${generatedBy}`,
      fontSize: 8.5,
      color: '#6b7280',
      margin: [0, 0, 0, 12],
    },
  ];
  const avatar = contact.avatar_url ? images.get(contact.avatar_url.trim()) : undefined;

  return [
    ...(avatar
      ? [
          {
            columns: [
              { width: '*', stack: headLines },
              { width: 68, image: avatar, fit: [68, 68] },
            ],
            margin: [0, 0, 0, 0],
          },
        ]
      : headLines),
    {
      table: { widths: ['35%', '*'], body: rows.map(([label, value]) => [
        { text: label, fontSize: 9.5, bold: true, color: '#4b4560', fillColor: '#f7f5fc', margin: [8, 6, 8, 6] },
        { text: value, fontSize: 9.5, color: '#1f2333', margin: [8, 6, 8, 6] },
      ]) },
      layout: {
        hLineWidth: () => 0.5,
        vLineWidth: () => 0.5,
        hLineColor: () => '#e3def2',
        vLineColor: () => '#e3def2',
      },
    },
    {
      text: `Kullanıcı: ${name}${contact.username ? ` (@${contact.username})` : ''}`,
      fontSize: 8,
      color: '#8a849c',
      margin: [0, 10, 0, 0],
    },
  ];
}

function buildAllContent(
  contacts: MailPdfContact[],
  generatedBy: string,
  images: Map<string, string>,
): Record<string, unknown>[] {
  const totalToday = contacts.reduce((sum, c) => sum + (c.logins_today || 0), 0);
  const activeToday = contacts.filter((c) => (c.logins_today || 0) > 0).length;
  const withEmail = contacts.filter((c) => c.email && c.email.trim()).length;
  const withPhone = contacts.filter((c) => c.phone && c.phone.trim()).length;
  const totalLogins = contacts.reduce((sum, c) => sum + (c.login_count || 0), 0);

  const body: Record<string, unknown>[][] = [
    [
      { text: 'Kullanıcı', fontSize: 7.2, bold: true, color: '#3a2f66' },
      { text: 'Platform / İşletim sistemi', fontSize: 7.2, bold: true, color: '#3a2f66' },
      { text: 'E-posta', fontSize: 7.2, bold: true, color: '#3a2f66' },
      { text: 'Telefon', fontSize: 7.2, bold: true, color: '#3a2f66' },
      { text: 'Son giriş', fontSize: 7.2, bold: true, color: '#3a2f66' },
      { text: 'Toplam giriş', fontSize: 7.2, bold: true, color: '#3a2f66', alignment: 'center' },
      { text: 'Bugün', fontSize: 7.2, bold: true, color: '#3a2f66', alignment: 'center' },
      { text: 'Kayıt', fontSize: 7.2, bold: true, color: '#3a2f66' },
    ],
  ];

  for (const contact of contacts) {
    const name = contactDisplayName(contact);
    const platformTitle = platformLabel(contact.client_platform);
    const platformSub = [
      [contact.os_name, contact.os_version].filter(Boolean).join(' '),
      contact.browser,
      contact.app_version ? `Sigo ${contact.app_version}` : '',
    ]
      .filter(Boolean)
      .join(' · ') || platformOsText(contact);
    const avatar = contact.avatar_url ? images.get(contact.avatar_url.trim()) : undefined;
    const nameStack: Record<string, unknown>[] = [
      { text: name, fontSize: 7.4, bold: true, color: '#1f2333' },
      { text: contact.username ? `@${contact.username}` : shortId(contact.id), fontSize: 6.4, color: '#7a748f' },
    ];
    body.push([
      avatar
        ? { columns: [{ width: 15, image: avatar, fit: [15, 15] }, { width: '*', stack: nameStack, margin: [3, 0, 0, 0] }] }
        : { stack: nameStack },
      {
        stack: [
          { text: platformTitle, fontSize: 7.2, bold: true, color: contact.client_platform ? '#241a33' : '#9ca3af' },
          { text: platformSub, fontSize: 6.1, color: '#6b7280' },
        ],
      },
      { text: contact.email || 'Kayıtlı değil', fontSize: 7.1, color: contact.email ? '#1f2333' : '#9ca3af' },
      { text: contact.phone || '—', fontSize: 7.1, color: contact.phone ? '#1f2333' : '#9ca3af' },
      { text: loginSummaryText(contact), fontSize: 6.9, color: '#374151' },
      { text: formatNumber(contact.login_count), fontSize: 7.4, bold: true, alignment: 'center', color: '#1f2333' },
      {
        text: formatNumber(contact.logins_today ?? 0),
        fontSize: 7.4,
        bold: (contact.logins_today ?? 0) > 0,
        alignment: 'center',
        color: (contact.logins_today ?? 0) > 0 ? '#7a2bd6' : '#9ca3af',
      },
      { text: formatDateTime(contact.created_at), fontSize: 6.7, color: '#4b5563' },
    ]);
  }

  return [
    { text: 'Sigo Chat', fontSize: 18, bold: true, color: '#7a2bd6', margin: [0, 0, 0, 2] },
    { text: 'Kullanıcı Mail Listesi', fontSize: 14, bold: true, color: '#241a33', margin: [0, 0, 0, 4] },
    {
      text: `Oluşturulma: ${formatDateTime(new Date().toISOString())}   ·   Oluşturan: ${generatedBy}`,
      fontSize: 8,
      color: '#6b7280',
      margin: [0, 0, 0, 6],
    },
    {
      table: {
        widths: ['*'],
        body: [[{
          text: `Toplam ${formatNumber(contacts.length)} kişi   ·   ${formatNumber(withEmail)} e-posta   ·   ${formatNumber(withPhone)} telefon   ·   Bugün giriş yapan ${formatNumber(activeToday)} kişi (${formatNumber(totalToday)} giriş)   ·   Toplam ${formatNumber(totalLogins)} giriş\nPlatform: ${platformCountsText(contacts)}`,
          fontSize: 8,
          color: '#3a2f66',
          margin: [7, 5, 7, 5],
        }]],
      },
      layout: {
        hLineWidth: () => 0.5,
        vLineWidth: () => 0.5,
        hLineColor: () => '#dcd7f5',
        vLineColor: () => '#dcd7f5',
        fillColor: () => '#f5f3ff',
      },
      margin: [0, 0, 0, 8],
    },
    {
      table: {
        headerRows: 1,
        dontBreakRows: true,
        widths: [100, 112, 162, 76, 124, 40, 34, 90],
        body,
      },
      layout: {
        hLineWidth: () => 0.4,
        vLineWidth: () => 0.4,
        hLineColor: () => '#e6e2f2',
        vLineColor: () => '#efecf7',
        fillColor: (rowIndex: number) => (rowIndex === 0 ? '#f1edff' : rowIndex % 2 === 0 ? '#faf9fe' : null),
        paddingLeft: () => 4,
        paddingRight: () => 4,
        paddingTop: () => 4,
        paddingBottom: () => 4,
      },
    },
  ];
}

export async function buildContactsPdf(
  contacts: MailPdfContact[],
  options: { mode: 'single' | 'all'; generatedBy?: string },
): Promise<ContactsPdfPayload> {
  if (contacts.length === 0) throw new Error('PDF oluşturmak için kullanıcı bulunamadı.');
  const api = await loadPdfMake();
  const generatedBy = options.generatedBy || 'Yönetim';
  const stamp = dateStamp();

  if (options.mode === 'single') {
    const contact = contacts[0];
    const images = await resolvePdfImages([contact.avatar_url], 68);
    const name = contactDisplayName(contact);
    const filename = `sigo-kullanici-${safeSlug(contact.username || contact.email || contact.id)}-${stamp}.pdf`;
    const shareText = [
      `Sigo Chat kullanıcı raporu: ${name}`,
      contact.username ? `Kullanıcı adı: @${contact.username}` : null,
      `E-posta: ${contact.email || 'Kayıtlı değil'}`,
      `Telefon: ${contact.phone || 'Kayıtlı değil'}`,
      `Son giriş: ${loginSummaryText(contact)}`,
      `Bugünkü giriş: ${formatNumber(contact.logins_today ?? 0)}`,
      `Toplam giriş: ${formatNumber(contact.login_count)}`,
      `Platform: ${platformLabel(contact.client_platform)}`,
      `İşletim sistemi: ${[contact.os_name, contact.os_version].filter(Boolean).join(' ') || '—'}`,
      `Cihaz: ${contact.device_model || '—'}`,
      `Uygulama sürümü: ${contact.app_version || '—'}`,
      `Tarayıcı: ${contact.browser || '—'}`,
    ]
      .filter(Boolean)
      .join('\n');
    const definition: Record<string, unknown> = {
      info: { title: `Sigo Chat - ${name}`, author: 'Sigo Chat Yönetim' },
      pageSize: 'A4',
      pageMargins: [36, 36, 36, 40],
      content: buildSingleContent(contact, generatedBy, images),
      footer: (currentPage: number, pageCount: number) => ({
        text: `Sigo Chat · Kullanıcı Raporu · ${currentPage} / ${pageCount}`,
        alignment: 'center',
        fontSize: 7.5,
        color: '#9ca3af',
        margin: [0, 10, 0, 0],
      }),
      defaultStyle: { font: 'Roboto' },
    };
    const blob = await createBlob(api, definition);
    return { blob, filename, shareText };
  }

  const filename = `sigo-kullanici-mailleri-${stamp}.pdf`;
  const images = await resolvePdfImages(
    contacts.map((contact) => contact.avatar_url),
    26,
  );
  const totalToday = contacts.reduce((sum, c) => sum + (c.logins_today || 0), 0);
  const activeToday = contacts.filter((c) => (c.logins_today || 0) > 0).length;
  const shareText = `Sigo Chat kullanıcı listesi (${formatNumber(contacts.length)} kişi)\nBugün giriş yapan: ${formatNumber(activeToday)} kişi (${formatNumber(totalToday)} giriş)\nPlatform: ${platformCountsText(contacts)}\nPDF dosyası ektedir.`;
  const definition: Record<string, unknown> = {
    info: { title: 'Sigo Chat - Kullanıcı Mail Listesi', author: 'Sigo Chat Yönetim' },
    pageSize: 'A4',
    pageOrientation: 'landscape',
    pageMargins: [24, 30, 24, 34],
    content: buildAllContent(contacts, generatedBy, images),
    footer: (currentPage: number, pageCount: number) => ({
      text: `Sigo Chat · Kullanıcı Mail Listesi · ${currentPage} / ${pageCount}`,
      alignment: 'center',
      fontSize: 7.5,
      color: '#9ca3af',
      margin: [0, 8, 0, 0],
    }),
    defaultStyle: { font: 'Roboto' },
  };
  const blob = await createBlob(api, definition);
  return { blob, filename, shareText };
}

export function downloadPdfBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function canSharePdfFile(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & {
    canShare?: (data?: { files?: File[] }) => boolean;
    share?: (data: { files?: File[]; title?: string; text?: string }) => Promise<void>;
  };
  if (!nav.share || !nav.canShare || typeof File === 'undefined') return false;
  try {
    const probe = new File(['%PDF-1.4'], 'probe.pdf', { type: 'application/pdf' });
    return nav.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export async function sharePdfFile(payload: ContactsPdfPayload): Promise<'shared' | 'fallback'> {
  const file = new File([payload.blob], payload.filename, { type: 'application/pdf' });
  const nav = navigator as Navigator & {
    canShare?: (data?: { files?: File[] }) => boolean;
    share?: (data: { files?: File[]; title?: string; text?: string }) => Promise<void>;
  };
  if (nav.share && nav.canShare && nav.canShare({ files: [file] })) {
    await nav.share({ files: [file], title: payload.filename, text: payload.shareText });
    return 'shared';
  }
  downloadPdfBlob(payload.blob, payload.filename);
  return 'fallback';
}
