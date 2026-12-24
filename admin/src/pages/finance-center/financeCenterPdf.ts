import logoUrl from '../../assets/sigo-logo.png';
import { pdfImageDataUrl, resolvePdfImages } from '../../lib/pdfImages';

export interface PdfSummaryCard {
  label: string;
  value: string;
  hint?: string;
}

export interface PdfChartPoint {
  label: string;
  value: number;
  meta?: string;
}

export interface PdfChart {
  title: string;
  points: PdfChartPoint[];
  formatValue?: (value: number) => string;
  note?: string;
}

export interface PdfTableColumn {
  label: string;
  width?: string | number;
  align?: 'left' | 'right' | 'center';
}

/**
 * Tablo hücresi: düz metnin yanında küçük bir avatar göstermek istenirse nesne
 * verilir. CSV/XLSX dışa aktarımı nesnenin `text` alanını kullanır (pdfCellText).
 */
export interface PdfCellAvatar {
  text: string;
  avatar?: string | null;
}

export type PdfTableCell = string | number | null | undefined | PdfCellAvatar;

/** Belgenin konusu olan hesap: başlık bloğunda avatarı gösterilir. */
export interface PdfSubject {
  name?: string | null;
  meta?: string | null;
  avatarUrl?: string | null;
}

export interface PdfTable {
  title: string;
  columns: PdfTableColumn[];
  rows: PdfTableCell[][];
  totals?: PdfTableCell[];
  note?: string;
  landscape?: boolean;
}

/** Galerideki tek görsel: url çözülmezse altyazıyla birlikte atlanır. */
export interface PdfGalleryItem {
  url: string;
  caption?: string;
}

/**
 * Görsel kanıt sayfası: tablo yerine yan yana kareler basılır. pdfmake yalnız
 * belgeye gömülü data URL kabul ettiğinden indirme buildFinancePdfBlob içinde
 * yapılır; imzalı bağlantılar kısa ömürlü olduğu için üretim anında alınmalı.
 */
export interface PdfGallery {
  title: string;
  note?: string;
  items: PdfGalleryItem[];
}

export interface FinanceReportDoc {
  kind: string;
  title: string;
  subtitle?: string;
  fromDate: string;
  toDate: string;
  timezone: string;
  generatedAt: string;
  adminName: string;
  filtersSummary?: string;
  subject?: PdfSubject;
  summary: PdfSummaryCard[];
  charts: PdfChart[];
  tables: PdfTable[];
  gallery?: PdfGallery;
  notes?: string[];
}

/** Hücre içeriğini düz metne indirger (CSV/XLSX ve arama için). */
export function pdfCellText(cell: PdfTableCell): string {
  if (cell === null || cell === undefined) return '';
  if (typeof cell === 'object') return cell.text ?? '';
  return String(cell);
}

/** Avatarlı hücre üretir; avatar URL'i yoksa düz metne düşer (PDF asla avatar yüzünden bozulmaz). */
export function pdfPersonCell(text: string, avatar?: unknown): PdfTableCell {
  const url = typeof avatar === 'string' ? avatar.trim() : '';
  return url ? { text, avatar: url } : text;
}

let logoCache: Promise<string | null> | null = null;

/** Logo dosyasını (Vite asset URL) data URL (base64) olarak yükler; pdfmake gömme için. */
export function loadLogoDataUrl(): Promise<string | null> {
  if (logoCache) return logoCache;
  logoCache = (async () => {
    try {
      const res = await fetch(logoUrl);
      if (!res.ok) return null;
      const blob = await res.blob();
      return await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  })();
  return logoCache;
}

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildBarChartSvg(
  points: PdfChartPoint[],
  formatValue: (value: number) => string = (v) => String(Math.round(v)),
  width = 520,
  height = 168,
): string {
  const pad = { top: 12, right: 8, bottom: 26, left: 58 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = Math.max(1, ...points.map((p) => Math.max(0, p.value)));
  const step = points.length > 0 ? innerW / points.length : innerW;
  const barW = Math.max(2, Math.min(26, step * 0.64));
  const labelEvery = Math.max(1, Math.ceil(points.length / 10));
  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`);
  parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`);
  for (const ratio of [0, 0.5, 1]) {
    const gy = pad.top + innerH - ratio * innerH;
    parts.push(`<line x1="${pad.left}" y1="${gy.toFixed(1)}" x2="${width - pad.right}" y2="${gy.toFixed(1)}" stroke="#e6e3f2" stroke-width="0.8"/>`);
    parts.push(
      `<text x="${pad.left - 6}" y="${(gy + 3).toFixed(1)}" text-anchor="end" font-family="Helvetica, Arial, sans-serif" font-size="7.5" fill="#6b7280">${xmlEscape(formatValue(max * ratio))}</text>`,
    );
  }
  points.forEach((p, i) => {
    const value = Math.max(0, p.value);
    const h = (value / max) * innerH;
    const x = pad.left + i * step + (step - barW) / 2;
    const y = pad.top + innerH - h;
    if (value > 0) {
      parts.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" rx="2" fill="#5b45e0"/>`);
    } else {
      parts.push(`<rect x="${x.toFixed(1)}" y="${(pad.top + innerH - 1).toFixed(1)}" width="${barW.toFixed(1)}" height="1" fill="#c5bcf8"/>`);
    }
    if (i % labelEvery === 0) {
      const raw = p.label ?? '';
      const label = raw.length > 12 ? `${raw.slice(0, 11)}…` : raw;
      parts.push(
        `<text x="${(pad.left + i * step + step / 2).toFixed(1)}" y="${height - 8}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="7" fill="#4b5563">${xmlEscape(label)}</text>`,
      );
    }
  });
  parts.push('</svg>');
  return parts.join('');
}

function safeFilenamePart(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'rapor';
}

export function reportFilename(doc: Pick<FinanceReportDoc, 'kind' | 'fromDate' | 'toDate'>, format: 'pdf' | 'csv' | 'xlsx'): string {
  const stamp = new Date();
  const day = `${stamp.getFullYear()}${String(stamp.getMonth() + 1).padStart(2, '0')}${String(stamp.getDate()).padStart(2, '0')}`;
  return `sigo-finansal-${safeFilenamePart(doc.kind)}-${safeFilenamePart(doc.fromDate)}_${safeFilenamePart(doc.toDate)}-${day}.${format}`;
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('Dosya okunamadı'));
    reader.readAsDataURL(blob);
  });
  const index = dataUrl.indexOf(',');
  return index >= 0 ? dataUrl.slice(index + 1) : dataUrl;
}

interface PdfCellOptions {
  align: 'left' | 'right' | 'center';
  fillColor: string;
  color: string;
  bold: boolean;
  fontSize?: number;
  margin?: number[];
}

/** Tabloda geçen avatar URL'lerini tek seferde indirmek için toplar. */
function collectCellAvatars(tables: PdfTable[]): string[] {
  const urls: string[] = [];
  for (const table of tables) {
    for (const row of table.rows) {
      for (const cell of row) {
        if (cell && typeof cell === 'object' && cell.avatar) urls.push(cell.avatar);
      }
    }
    for (const cell of table.totals ?? []) {
      if (cell && typeof cell === 'object' && cell.avatar) urls.push(cell.avatar);
    }
  }
  return urls;
}

/** Hücreyi pdfmake düğümüne çevirir; avatar çözülemezse yalnız metin basılır. */
function pdfCellNode(
  cell: PdfTableCell,
  images: Map<string, string>,
  options: PdfCellOptions,
): Record<string, unknown> {
  const text = pdfCellText(cell);
  const base: Record<string, unknown> = {
    alignment: options.align,
    fontSize: options.fontSize ?? 7,
    fillColor: options.fillColor,
    color: options.color,
    margin: options.margin ?? [3, 2, 3, 2],
  };
  if (options.bold) base.bold = true;

  const avatar = cell && typeof cell === 'object' ? (cell.avatar ?? '').trim() : '';
  const image = avatar ? images.get(avatar) : undefined;
  if (!image) return { ...base, text };

  return {
    ...base,
    margin: options.margin ? [...options.margin] : [3, 1.5, 3, 1.5],
    columns: [
      { width: 13, image, fit: [13, 13], margin: [0, 1, 0, 0] },
      { width: '*', text, margin: [3, 0, 0, 0] },
    ],
  };
}

export async function buildFinancePdfBlob(doc: FinanceReportDoc): Promise<Blob> {
  const logo = await loadLogoDataUrl();
  const pdfMakeModule = await import('pdfmake/build/pdfmake');
  const fontsModule = await import('pdfmake/build/vfs_fonts');
  const pdfMake = (pdfMakeModule as unknown as { default?: unknown }).default ?? pdfMakeModule;
  const fonts = (fontsModule as unknown as { default?: unknown }).default ?? fontsModule;
  const api = pdfMake as {
    addVirtualFileSystem(vfs: Record<string, string>): void;
    createPdf(definition: Record<string, unknown>): { getBlob(callback: (blob: Blob) => void): void };
  };
  api.addVirtualFileSystem(fonts as Record<string, string>);

  const content: Record<string, unknown>[] = [];

  // ---- Avatarlar: pdfmake gömülü data URL ister, bu yüzden indirme burada yapılır.
  const subjectAvatar = doc.subject?.avatarUrl ? await pdfImageDataUrl(doc.subject.avatarUrl, 64) : null;
  const cellImages = await resolvePdfImages(collectCellAvatars(doc.tables), 32);

  // ---- Başlık bloğu (logo + rapor kimliği + konusu olan hesabın avatarı)
  const metaLines: Record<string, unknown>[] = [
    { text: doc.title, fontSize: 16, bold: true, color: '#2f235f', margin: [0, 0, 0, 3] },
  ];
  if (doc.subtitle) metaLines.push({ text: doc.subtitle, fontSize: 8.5, color: '#4b5563', margin: [0, 0, 0, 3] });
  metaLines.push({ text: `Rapor aralığı: ${doc.fromDate} – ${doc.toDate}   ·   Saat dilimi: ${doc.timezone}`, fontSize: 8.5, color: '#1f2333' });
  metaLines.push({ text: `Oluşturma: ${doc.generatedAt}   ·   Oluşturan admin: ${doc.adminName}`, fontSize: 8.5, color: '#1f2333' });

  const headColumns: Record<string, unknown>[] = [
    logo
      ? { width: 108, image: logo, fit: [108, 46] }
      : {
          width: 108,
          stack: [
            { text: 'SigoChat', fontSize: 16, bold: true, color: '#5b45e0' },
            { text: 'Finansal Kontrol Merkezi', fontSize: 7, color: '#6b7280' },
          ],
        },
    { width: '*', stack: metaLines, margin: [12, 0, 0, 0] },
  ];
  if (subjectAvatar) {
    headColumns.push({
      width: 64,
      margin: [6, 0, 0, 0],
      stack: [
        { image: subjectAvatar, fit: [56, 56], alignment: 'right' },
        ...(doc.subject?.name
          ? [{ text: doc.subject.name, fontSize: 7, bold: true, color: '#2f235f', alignment: 'right', margin: [0, 2, 0, 0] }]
          : []),
        ...(doc.subject?.meta
          ? [{ text: doc.subject.meta, fontSize: 6.4, color: '#8b8fa3', alignment: 'right' }]
          : []),
      ],
    });
  }
  content.push({ columns: headColumns, margin: [0, 0, 0, 8] });

  content.push({ canvas: [{ type: 'line', x1: 0, y1: 0, x2: 523, y2: 0, lineWidth: 1.2, lineColor: '#5b45e0' }], margin: [0, 0, 0, 8] });

  if (doc.filtersSummary) {
    content.push({
      table: { widths: ['*'], body: [[{ text: doc.filtersSummary, fontSize: 7.5, color: '#374151', margin: [6, 4, 6, 4] }]] },
      layout: {
        hLineWidth: () => 0.5,
        vLineWidth: () => 0.5,
        hLineColor: () => '#dcd7f5',
        vLineColor: () => '#dcd7f5',
        fillColor: () => '#f5f3ff',
      },
      margin: [0, 0, 0, 10],
    });
  }

  // ---- Özet kartları (3 sütunlu grid)
  if (doc.summary.length > 0) {
    content.push({ text: 'Özet', fontSize: 11, bold: true, color: '#2f235f', margin: [0, 0, 0, 4] });
    const rows: Record<string, unknown>[][] = [];
    for (let i = 0; i < doc.summary.length; i += 3) {
      const chunk = doc.summary.slice(i, i + 3);
      const cells: Record<string, unknown>[] = chunk.map((card) => ({
        stack: [
          { text: card.label, fontSize: 7, color: '#6b7280', margin: [0, 0, 0, 1] },
          { text: card.value, fontSize: 10.5, bold: true, color: '#1f2333' },
          ...(card.hint ? [{ text: card.hint, fontSize: 6.5, color: '#6b7280', margin: [0, 2, 0, 0] }] : []),
        ],
        margin: [5, 4, 5, 4],
      }));
      while (cells.length < 3) cells.push({ text: '', margin: [5, 4, 5, 4] });
      rows.push(cells);
    }
    content.push({
      table: { widths: ['*', '*', '*'], body: rows },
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

  // ---- Grafikler
  for (const chart of doc.charts) {
    content.push({ text: chart.title, fontSize: 10.5, bold: true, color: '#2f235f', margin: [0, 2, 0, 3] });
    if (!chart.points.length) {
      content.push({ text: 'Seçilen aralıkta veri yok.', fontSize: 8, color: '#6b7280', margin: [0, 0, 0, 8] });
      continue;
    }
    // Çok fazla nokta varsa haftalık/aylık özetlenmiş veri tercih edilir; yine de güvenlik için 120 nokta sınırı.
    const points = chart.points.length > 120 ? compactPoints(chart.points, 120) : chart.points;
    const svg = buildBarChartSvg(points, chart.formatValue);
    content.push({ svg, width: 523, margin: [0, 0, 0, 2] });
    if (chart.note) content.push({ text: chart.note, fontSize: 6.8, color: '#6b7280', margin: [0, 0, 0, 8] });
    else content.push({ text: '', margin: [0, 0, 0, 6] });
  }

  // ---- Tablolar
  for (const table of doc.tables) {
    content.push({ text: table.title, fontSize: 10.5, bold: true, color: '#2f235f', margin: [0, 4, 0, 3], keepWithNext: true });
    if (table.note) content.push({ text: table.note, fontSize: 7, color: '#6b7280', margin: [0, 0, 0, 3] });
    if (!table.rows.length) {
      content.push({ text: 'Kayıt bulunamadı.', fontSize: 8, color: '#6b7280', margin: [0, 0, 0, 8] });
      continue;
    }
    const widths = table.columns.map((c) => c.width ?? '*');
    const header = table.columns.map((c) => ({
      text: c.label,
      bold: true,
      color: '#ffffff',
      fontSize: 7,
      alignment: c.align ?? 'left',
      fillColor: '#33256b',
      margin: [3, 3, 3, 3],
    }));
    const body: Record<string, unknown>[][] = [header];
    table.rows.forEach((row, rowIndex) => {
      body.push(
        table.columns.map((c, colIndex) =>
          pdfCellNode(row[colIndex], cellImages, {
            align: c.align ?? 'left',
            fillColor: rowIndex % 2 === 0 ? '#ffffff' : '#f7f6fc',
            color: '#1f2333',
            bold: false,
          }),
        ),
      );
    });
    if (table.totals) {
      body.push(
        table.columns.map((c, colIndex) =>
          pdfCellNode(table.totals?.[colIndex], cellImages, {
            align: c.align ?? 'left',
            fillColor: '#ece8fb',
            color: '#231a52',
            bold: true,
            fontSize: 7.2,
            margin: [3, 3, 3, 3],
          }),
        ),
      );
    }

    content.push({
      table: { headerRows: 1, dontBreakRows: true, widths, body },
      layout: {
        hLineWidth: (i: number, node: { table: { body: unknown[] } }) => (i === 0 || i === 1 || i === node.table.body.length ? 0.7 : 0.35),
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

  // ---- Görsel galerisi (beyan belgeleri)
  if (doc.gallery && doc.gallery.items.length) {
    content.push({
      text: doc.gallery.title,
      fontSize: 10.5,
      bold: true,
      color: '#2f235f',
      margin: [0, 4, 0, 3],
      keepWithNext: true,
    });
    if (doc.gallery.note) {
      content.push({ text: doc.gallery.note, fontSize: 7, color: '#6b7280', margin: [0, 0, 0, 4] });
    }
    const galleryImages = await resolvePdfImages(
      doc.gallery.items.map((item) => item.url),
      300,
    );
    const tiles = doc.gallery.items
      .map((item) => ({ item, image: galleryImages.get(item.url) }))
      .filter((entry): entry is { item: PdfGalleryItem; image: string } => Boolean(entry.image));
    if (!tiles.length) {
      content.push({
        text: 'Görseler rapora gömülemedi (dosya silinmiş, erişilemiyor veya bağlantı süresi geçmiş olabilir).',
        fontSize: 7.5,
        color: '#6b7280',
        margin: [0, 0, 0, 8],
      });
    }
    // Satır başına üç kare: A4 portrait genişliği 523 pt.
    for (let index = 0; index < tiles.length; index += 3) {
      const columns: Record<string, unknown>[] = tiles
        .slice(index, index + 3)
        .map((tile) => ({
          width: '*',
          margin: [0, 0, 8, 6],
          stack: [
            { image: tile.image, fit: [160, 160], margin: [0, 0, 0, 2] },
            ...(tile.item.caption
              ? [{ text: tile.item.caption, fontSize: 6.2, color: '#4b5563' }]
              : []),
          ],
        }));
      while (columns.length < 3) columns.push({ width: '*' });
      content.push({ columns, margin: [0, 0, 0, 4] });
    }
  }

  // ---- Notlar / tanımlar
  if (doc.notes && doc.notes.length > 0) {
    content.push({ text: 'Notlar ve tanımlar', fontSize: 9, bold: true, color: '#2f235f', margin: [0, 4, 0, 2] });
    for (const note of doc.notes) {
      content.push({ text: `• ${note}`, fontSize: 7, color: '#4b5563', margin: [0, 0, 0, 1.5] });
    }
  }

  const definition: Record<string, unknown> = {
    info: {
      title: doc.title,
      author: 'SigoChat Finansal Kontrol Merkezi',
      subject: `${doc.fromDate} – ${doc.toDate} (${doc.timezone})`,
      creator: 'SigoChat Finansal Kontrol Merkezi',
    },
    pageSize: 'A4',
    pageMargins: [36, 36, 36, 44],
    defaultStyle: { font: 'Roboto', fontSize: 8.5, color: '#1f2333', lineHeight: 1.15 },
    header: (currentPage: number) => {
      if (currentPage <= 1) return undefined;
      return {
        margin: [36, 16, 36, 0],
        columns: [
          { text: 'SigoChat · Finansal Kontrol Merkezi', fontSize: 7, color: '#8b8fa3' },
          { text: doc.title, fontSize: 7, color: '#8b8fa3', alignment: 'right' },
        ],
      };
    },
    footer: (currentPage: number, pageCount: number) => ({
      margin: [36, 14, 36, 0],
      columns: [
        { text: `SigoChat Finansal Kontrol Merkezi · ${doc.fromDate} – ${doc.toDate} · ${doc.timezone} · Oluşturan: ${doc.adminName}`, fontSize: 6.8, color: '#8b8fa3' },
        { text: `Sayfa ${currentPage} / ${pageCount}`, fontSize: 7, color: '#4b5563', alignment: 'right' },
      ],
    }),
    content,
  };

  return await new Promise<Blob>((resolve, reject) => {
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

function compactPoints(points: PdfChartPoint[], target: number): PdfChartPoint[] {
  const groupSize = Math.ceil(points.length / target);
  const out: PdfChartPoint[] = [];
  for (let i = 0; i < points.length; i += groupSize) {
    const slice = points.slice(i, i + groupSize);
    const sum = slice.reduce((acc, p) => acc + (Number.isFinite(p.value) ? p.value : 0), 0);
    out.push({
      label: slice[0]?.label ?? '',
      value: sum,
      meta: `${slice[0]?.label ?? ''} – ${slice[slice.length - 1]?.label ?? ''} (${slice.length} nokta toplamı)`,
    });
  }
  return out;
}

/** Basit metin içerikli CSV baytları (BOM'lu UTF-8). */
export function buildCsvBytes(headers: string[], rows: (string | number | null | undefined)[][]): Uint8Array {
  const escape = (value: unknown): string => {
    if (value === null || value === undefined) return '';
    const s = String(value);
    if (/[";\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [headers.map(escape).join(';')];
  for (const row of rows) lines.push(row.map(escape).join(';'));
  const text = `\ufeff${lines.join('\r\n')}\r\n`;
  return new TextEncoder().encode(text);
}
