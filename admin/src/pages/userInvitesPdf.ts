import { formatDateTime, formatNumber } from '../lib/format';
import { resolvePdfImages } from '../lib/pdfImages';
import { loadLogoDataUrl } from './finance-center/financeCenterPdf';
import {
  INVITE_PDF_COLUMNS,
  formatRewardValue,
  inviteCellValue,
  inviterName,
  minutesText,
  shareWhereText,
  totalsSummaryRows,
  type InviteColumnKey,
  type InvitePdfCell,
  type InviterSummary,
  type UserInviteRow,
  type UserInviteTotals,
} from './userInvitesShared';

export interface UserInvitesPdfOptions {
  columns: InviteColumnKey[];
  includeSummary: boolean;
  includeInviters: boolean;
  includeAvatars: boolean;
  rows: UserInviteRow[];
  totalCount: number;
  inviters: InviterSummary[];
  totals: UserInviteTotals;
  filtersSummary: string;
  adminName: string;
  generatedAt?: string;
}

export interface UserInvitesPdfPayload {
  blob: Blob;
  filename: string;
  shareText: string;
}

type PdfMakeApi = {
  addVirtualFileSystem(vfs: Record<string, string>): void;
  createPdf(definition: Record<string, unknown>): { getBlob(callback: (blob: Blob) => void): void };
};

const LANDSCAPE_WIDTH = 793; // A4 landscape 841.89pt - 2*24pt kenar boşluğu
const MAIN_TABLE_MARGIN = [24, 30, 24, 34];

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
  return new Promise<Blob>((resolve, reject) => {
    try {
      api.createPdf(definition).getBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('PDF oluşturulamadı'));
      });
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

function dateStamp(withTime = false): string {
  const now = new Date();
  const day = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  if (!withTime) return day;
  const time = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  return `${day}-${time}`;
}

function mainFontSize(columnCount: number): number {
  if (columnCount <= 7) return 7.4;
  if (columnCount <= 10) return 6.7;
  if (columnCount <= 13) return 6.0;
  if (columnCount <= 16) return 5.4;
  if (columnCount <= 19) return 4.9;
  return 4.5;
}

function mainCell(
  cell: InvitePdfCell,
  images: Map<string, string>,
  options: {
    fontSize: number;
    includeAvatars: boolean;
    fillColor: string;
    color?: string;
    bold?: boolean;
    alignment?: 'left' | 'right' | 'center';
  },
): Record<string, unknown> {
  const base: Record<string, unknown> = {
    fontSize: options.fontSize,
    fillColor: options.fillColor,
    color: options.color ?? '#1f2333',
    margin: [2.5, 1.5, 2.5, 1.5],
    alignment: options.alignment ?? 'left',
  };
  if (options.bold) base.bold = true;

  const avatarUrl = cell.avatar ? cell.avatar.trim() : '';
  const image = options.includeAvatars && avatarUrl ? images.get(avatarUrl) : undefined;
  if (!image) return { ...base, text: cell.text };

  return {
    ...base,
    columns: [
      { width: 14, image, fit: [14, 14], margin: [0, 1, 0, 0] },
      {
        width: '*',
        text: cell.text,
        fontSize: options.fontSize,
        color: base.color,
        ...(options.bold ? { bold: true } : {}),
      },
    ],
  };
}

/** Davet edenler özeti tablosunun hücreleri (düz metin). */
function inviterRowCells(inviter: InviterSummary): InvitePdfCell[] {
  const name = `${inviterName(inviter)}${inviter.username ? `\n@${inviter.username}` : ''}`;
  return [
    { text: name, avatar: inviter.avatar_url },
    { text: inviter.code ?? '—' },
    { text: formatDateTime(inviter.code_created_at) },
    { text: shareWhereText(inviter) },
    { text: `${formatNumber(inviter.invited)} davet\n${formatNumber(inviter.active)} aktif · ${formatNumber(inviter.suspended)} askıda\n${formatNumber(inviter.deleted)} silinen` },
    { text: `${minutesText(inviter.minutes)}\n${formatNumber(inviter.messages_sent)} mesaj\n${formatNumber(inviter.contacts)} hesap` },
    { text: `${formatNumber(inviter.balance_coins)} bakiye\n${formatNumber(inviter.purchased_coins)} alınan · ${formatNumber(inviter.bonus_coins)} bonus\n${formatNumber(inviter.spent_coins)} harcanan` },
    { text: `${formatRewardValue(inviter.reward_minor, inviter.reward_coins)}\n${formatNumber(inviter.paid_coins)} satın alınan\n${formatNumber(inviter.paid_amount_minor / 100)} ${inviter.paid_amount_minor ? 'ödeme' : ''}`.trim() },
  ];
}

export async function buildUserInvitesPdf(options: UserInvitesPdfOptions): Promise<UserInvitesPdfPayload> {
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const selected = new Set(options.columns);
  const columns = INVITE_PDF_COLUMNS.filter((column) => selected.has(column.key));
  if (columns.length === 0) {
    throw new Error('PDF için en az bir sütun seçmelisiniz.');
  }

  const api = await loadPdfMake();
  const logo = await loadLogoDataUrl();

  // ---- Avatarlar: seçili sütunlarda ve davet edenler tablosunda kullanılanlar
  const avatarUrls: string[] = [];
  const needInviteeAvatar = selected.has('invitee');
  const needInviterAvatar = selected.has('inviter');
  for (const row of options.rows) {
    if (needInviteeAvatar && row.invitee_avatar_url) avatarUrls.push(row.invitee_avatar_url);
    if (needInviterAvatar && row.inviter.avatar_url) avatarUrls.push(row.inviter.avatar_url);
  }
  if (options.includeInviters) {
    for (const inviter of options.inviters) {
      if (inviter.avatar_url) avatarUrls.push(inviter.avatar_url);
    }
  }
  const images = options.includeAvatars ? await resolvePdfImages(avatarUrls, 32) : new Map<string, string>();

  const content: Record<string, unknown>[] = [];

  // ---- Başlık bloğu
  const metaLines: Record<string, unknown>[] = [
    { text: 'Kullanıcı Davetleri Raporu', fontSize: 16, bold: true, color: '#2f235f', margin: [0, 0, 0, 3] },
    {
      text: 'Kullanıcı davet koduyla gelen kişiler, aktivite, coin, iletişim ve hesap durumu',
      fontSize: 8.5,
      color: '#4b5563',
      margin: [0, 0, 0, 3],
    },
    {
      text: `Oluşturma: ${formatDateTime(generatedAt)}   ·   Oluşturan admin: ${options.adminName}`,
      fontSize: 8.5,
      color: '#1f2333',
    },
  ];
  content.push({
    columns: [
      logo
        ? { width: 108, image: logo, fit: [108, 46] }
        : {
            width: 108,
            stack: [
              { text: 'SigoChat', fontSize: 16, bold: true, color: '#5b45e0' },
              { text: 'Yönetim Paneli', fontSize: 7, color: '#6b7280' },
            ],
          },
      { width: '*', stack: metaLines, margin: [12, 0, 0, 0] },
    ],
    margin: [0, 0, 0, 8],
  });

  content.push({
    canvas: [{ type: 'line', x1: 0, y1: 0, x2: LANDSCAPE_WIDTH, y2: 0, lineWidth: 1.2, lineColor: '#5b45e0' }],
    margin: [0, 0, 0, 8],
  });

  // ---- Filtre özeti
  content.push({
    table: {
      widths: ['*'],
      body: [[{ text: options.filtersSummary, fontSize: 7.5, color: '#374151', margin: [6, 4, 6, 4] }]],
    },
    layout: {
      hLineWidth: () => 0.5,
      vLineWidth: () => 0.5,
      hLineColor: () => '#dcd7f5',
      vLineColor: () => '#dcd7f5',
      fillColor: () => '#f5f3ff',
    },
    margin: [0, 0, 0, 10],
  });

  // ---- Özet kartları (4 sütunlu grid)
  if (options.includeSummary) {
    const summaryRows = totalsSummaryRows(options.totals);
    const gridRows: Record<string, unknown>[][] = [];
    for (let i = 0; i < summaryRows.length; i += 4) {
      const chunk = summaryRows.slice(i, i + 4);
      const cells: Record<string, unknown>[] = chunk.map((item) => ({
        stack: [
          { text: item.label, fontSize: 7, color: '#6b7280', margin: [0, 0, 0, 1] },
          { text: item.value, fontSize: 10, bold: true, color: '#1f2333' },
        ],
        margin: [5, 4, 5, 4],
      }));
      while (cells.length < 4) cells.push({ text: '', margin: [5, 4, 5, 4] });
      gridRows.push(cells);
    }
    content.push({ text: 'Özet', fontSize: 11, bold: true, color: '#2f235f', margin: [0, 0, 0, 4] });
    content.push({
      table: { widths: ['*', '*', '*', '*'], body: gridRows },
      layout: {
        hLineWidth: () => 1,
        vLineWidth: () => 1,
        hLineColor: () => '#ffffff',
        vLineColor: () => '#ffffff',
        fillColor: () => '#f4f2fc',
      },
      margin: [0, 0, 0, 10],
    });
  }

  // ---- Davet edilenler tablosu
  const fontSize = mainFontSize(columns.length);
  const headerFontSize = Math.min(7, Math.max(4.8, fontSize));
  const totalWeight = columns.reduce((sum, column) => sum + column.weight, 0);
  const scale = LANDSCAPE_WIDTH / totalWeight;
  const widths = columns.map((column) => Number((column.weight * scale).toFixed(2)));

  content.push({
    text: `Davet Edilen Kullanıcılar (${formatNumber(options.rows.length)} / ${formatNumber(options.totalCount)} kişi)`,
    fontSize: 11,
    bold: true,
    color: '#2f235f',
    margin: [0, 2, 0, 3],
    keepWithNext: true,
  });
  if (options.totalCount > options.rows.length) {
    content.push({
      text: `Not: Filtreye uyan toplam ${formatNumber(options.totalCount)} kayıttan ilk ${formatNumber(options.rows.length)} tanesi listelenmiştir.`,
      fontSize: 7,
      color: '#6b7280',
      margin: [0, 0, 0, 3],
    });
  }

  if (options.rows.length === 0) {
    content.push({ text: 'Seçilen filtrelere uygun davetli bulunamadı.', fontSize: 8.5, color: '#6b7280', margin: [0, 0, 0, 10] });
  } else {
    const header = columns.map((column) => ({
      text: column.label,
      bold: true,
      color: '#ffffff',
      fontSize: headerFontSize,
      fillColor: '#33256b',
      margin: [2.5, 3, 2.5, 3],
    }));
    const body: Record<string, unknown>[][] = [header];
    options.rows.forEach((row, rowIndex) => {
      const fillColor = rowIndex % 2 === 0 ? '#ffffff' : '#f7f6fc';
      body.push(
        columns.map((column) =>
          mainCell(inviteCellValue(row, column.key), images, {
            fontSize,
            includeAvatars: options.includeAvatars,
            fillColor,
          }),
        ),
      );
    });
    content.push({
      table: { headerRows: 1, dontBreakRows: true, widths, body },
      layout: {
        hLineWidth: (i: number, node: { table: { body: unknown[] } }) =>
          i === 0 || i === 1 || i === node.table.body.length ? 0.7 : 0.35,
        vLineWidth: () => 0,
        hLineColor: () => '#cfc7ef',
        paddingLeft: () => 0,
        paddingRight: () => 0,
        paddingTop: () => 0,
        paddingBottom: () => 0,
      },
      margin: [0, 0, 0, 12],
    });
  }

  // ---- Davet edenler özeti
  if (options.includeInviters) {
    content.push({
      text: `Davet Edenler Özeti (${formatNumber(options.inviters.length)} kişi)`,
      fontSize: 11,
      bold: true,
      color: '#2f235f',
      margin: [0, 4, 0, 3],
      keepWithNext: true,
    });
    if (options.inviters.length === 0) {
      content.push({ text: 'Davet eden kaydı yok.', fontSize: 8, color: '#6b7280', margin: [0, 0, 0, 8] });
    } else {
      const inviterColumns = [
        { label: 'Davet eden', width: 132 },
        { label: 'Kod', width: 48 },
        { label: 'Kod oluşturma', width: 62 },
        { label: 'Paylaşım zamanı ve yeri', width: 172 },
        { label: 'Davetler', width: 68 },
        { label: 'Aktivite', width: 82 },
        { label: 'Coin', width: 78 },
        { label: 'Ödül / ödeme', width: 74 },
      ];
      const inviterFont = 6.2;
      const inviterHeader = inviterColumns.map((column) => ({
        text: column.label,
        bold: true,
        color: '#ffffff',
        fontSize: 6.4,
        fillColor: '#33256b',
        margin: [2.5, 3, 2.5, 3],
      }));
      const inviterBody: Record<string, unknown>[][] = [inviterHeader];
      options.inviters.forEach((inviter, index) => {
        const fillColor = index % 2 === 0 ? '#ffffff' : '#f7f6fc';
        const cells = inviterRowCells(inviter);
        inviterBody.push(
          cells.map((cell) =>
            mainCell(cell, images, {
              fontSize: inviterFont,
              includeAvatars: options.includeAvatars,
              fillColor,
            }),
          ),
        );
      });
      content.push({
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: inviterColumns.map((column) => column.width),
          body: inviterBody,
        },
        layout: {
          hLineWidth: (i: number, node: { table: { body: unknown[] } }) =>
            i === 0 || i === 1 || i === node.table.body.length ? 0.7 : 0.35,
          vLineWidth: () => 0,
          hLineColor: () => '#cfc7ef',
          paddingLeft: () => 0,
          paddingRight: () => 0,
          paddingTop: () => 0,
          paddingBottom: () => 0,
        },
        margin: [0, 0, 0, 10],
      });
    }
  }

  // ---- Notlar ve tanımlar
  const notes = [
    'Uygulamada dakika: uygulama oturumlarının (visitor_sessions, source=app) başlangıç-bitiş süreleri toplamıdır.',
    'Aktif gün: kullanıcının uygulamada görüldüğü farklı gün sayısıdır (user_activity_days).',
    'İletişim kurduğu hesap: sohbetlerindeki diğer katılımcılar ile aradığı/arandığı farklı hesapların birleşimidir.',
    'Coin bakiyesi cüzdandaki güncel kalan coindir; satın alınan, bonus ve harcanan alanları kümülatiftir.',
    "Satın aldığı coin: yalnızca 'paid' durumundaki ödemeler; test sağlayıcısı (qa_test) hariç tutulur.",
    'Paylaşım zamanı ve yeri: uygulamada Paylaş/Kopyala aksiyonları (kanal, platform, ülke) kaydedilir; kayıt yoksa kod sahibinin platform/ülkesi ve bağlantı tıklamaları gösterilir.',
    'Aktif: hesap durumu active; Askıda: restricted/suspended/closed; Silindi: self/admin/account_deletion kaydı olan veya profili bulunmayan hesaplar.',
    'Tüm tarih ve saatler Türkiye saati (Europe/Istanbul) ile gösterilir. Veriler raporun üretildiği andaki veritabanı görünümüdür; en fazla 1000 kayıt tek PDF\'e aktarılır.',
  ];
  content.push({ text: 'Notlar ve tanımlar', fontSize: 9, bold: true, color: '#2f235f', margin: [0, 4, 0, 2] });
  for (const note of notes) {
    content.push({ text: `• ${note}`, fontSize: 6.8, color: '#4b5563', margin: [0, 0, 0, 1.5] });
  }

  const definition: Record<string, unknown> = {
    info: {
      title: 'SigoChat - Kullanıcı Davetleri Raporu',
      author: 'SigoChat Yönetim Paneli',
      subject: options.filtersSummary,
      creator: 'SigoChat Yönetim Paneli',
    },
    pageSize: 'A4',
    pageOrientation: 'landscape',
    pageMargins: MAIN_TABLE_MARGIN,
    defaultStyle: { font: 'Roboto', fontSize: 8, color: '#1f2333', lineHeight: 1.12 },
    header: (currentPage: number) => {
      if (currentPage <= 1) return undefined;
      return {
        margin: [24, 14, 24, 0],
        columns: [
          { text: 'SigoChat · Kullanıcı Davetleri', fontSize: 7, color: '#8b8fa3' },
          { text: `Oluşturma: ${formatDateTime(generatedAt)}`, fontSize: 7, color: '#8b8fa3', alignment: 'right' },
        ],
      };
    },
    footer: (currentPage: number, pageCount: number) => ({
      margin: [24, 12, 24, 0],
      columns: [
        {
          text: `SigoChat Yönetim · Kullanıcı Davetleri Raporu · Oluşturan: ${options.adminName}`,
          fontSize: 6.6,
          color: '#8b8fa3',
        },
        { text: `Sayfa ${currentPage} / ${pageCount}`, fontSize: 7, color: '#4b5563', alignment: 'right' },
      ],
    }),
    content,
  };

  const blob = await createBlob(api, definition);
  const filename = `sigo-kullanici-davetleri-${dateStamp(true)}.pdf`;
  const unseen = options.totalCount - options.rows.length;
  const shareText = [
    `SigoChat Kullanıcı Davetleri Raporu`,
    `Toplam davetli: ${formatNumber(options.totals.invites)} · Aktif: ${formatNumber(options.totals.active)} · Askıda: ${formatNumber(options.totals.suspended)} · Silinen: ${formatNumber(options.totals.deleted)}`,
    `Uygulamada toplam süre: ${formatNumber(options.totals.total_minutes)} dk · Mesaj: ${formatNumber(options.totals.total_messages)} · İletişim hesabı: ${formatNumber(options.totals.total_contacts)}`,
    unseen > 0 ? `Not: İlk ${formatNumber(options.rows.length)} kayıt PDF'e eklendi (toplam ${formatNumber(options.totalCount)}).` : null,
  ]
    .filter(Boolean)
    .join('\n');

  return { blob, filename, shareText };
}

export function downloadUserInvitesPdf(payload: UserInvitesPdfPayload): void {
  const url = URL.createObjectURL(payload.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = payload.filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}
