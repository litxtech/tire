import { SIGO_LOGO_DATA_URL } from './logoBase64';
import { pdfAvatarHtml } from '../pdfImages';

export interface PdfSummaryCard {
  label: string;
  value: string;
  hint?: string;
}

export interface PdfChartPoint {
  label: string;
  value: number;
}

export interface PdfChart {
  title: string;
  points: PdfChartPoint[];
  formatValue: (value: number) => string;
  note?: string;
}

export interface PdfTableColumn {
  label: string;
  width?: number;
  align?: 'left' | 'right' | 'center';
}

export interface PdfCellAvatar {
  text: string;
  avatar?: string | null;
}

export type PdfTableCell = string | number | null | undefined | PdfCellAvatar;

export interface PdfTable {
  title: string;
  columns: PdfTableColumn[];
  rows: PdfTableCell[][];
  totals?: PdfTableCell[];
  note?: string;
}

/** Belgenin konusu olan hesap; başlık bloğunda avatarı gösterilir. */
export interface PdfSubject {
  name?: string | null;
  meta?: string | null;
  avatarUrl?: string | null;
}

export interface MobileReportDoc {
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
  notes?: string[];
}

/** Hücre metnini düz stringe indirger (dışa aktarma ve kesme için). */
export function pdfCellText(cell: PdfTableCell): string {
  if (cell === null || cell === undefined) return '';
  if (typeof cell === 'object') return cell.text ?? '';
  return String(cell);
}

/** Avatarı olan hücre: avatar yoksa düz metin olarak kalır (PDF asla avatar yüzünden bozulmaz). */
export function pdfPersonCell(text: string, avatar?: unknown): PdfTableCell {
  const url = typeof avatar === 'string' ? avatar.trim() : '';
  return url ? { text, avatar: url } : text;
}

export function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, Math.max(1, max - 1))}…`;
}

export function safeFilenamePart(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'rapor';
}

export function reportFilename(doc: Pick<MobileReportDoc, 'kind' | 'fromDate' | 'toDate'>, ext = 'pdf'): string {
  const stamp = new Date();
  const day = `${stamp.getFullYear()}${String(stamp.getMonth() + 1).padStart(2, '0')}${String(stamp.getDate()).padStart(2, '0')}`;
  return `sigo-finansal-${safeFilenamePart(doc.kind)}-${safeFilenamePart(doc.fromDate)}_${safeFilenamePart(doc.toDate)}-${day}.${ext}`;
}

interface FlowPage {
  blocks: string[];
  used: number;
}

const PAGE_WIDTH = 793;
const PAGE_HEIGHT = 1122;
const PAGE_PADDING_TOP = 34;
const PAGE_PADDING_BOTTOM = 46;
const PAGE_PADDING_X = 34;
const USABLE_HEIGHT = PAGE_HEIGHT - PAGE_PADDING_TOP - PAGE_PADDING_BOTTOM; // 1042
const FIRST_HEADER_HEIGHT = 86;
const CONT_HEADER_HEIGHT = 38;

function buildChartHtml(chart: PdfChart): string {
  const points = chart.points.length > 60 ? compactChartPoints(chart.points, 60) : chart.points;
  if (points.length === 0) {
    return `<div class="chart-block"><div class="block-title">${esc(chart.title)}</div><div class="muted-box">Seçilen aralıkta veri yok.</div></div>`;
  }
  const max = Math.max(1, ...points.map((p) => Math.max(0, Number.isFinite(p.value) ? p.value : 0)));
  const labelEvery = Math.max(1, Math.ceil(points.length / 12));
  const bars: string[] = [];
  points.forEach((point, index) => {
    const safeValue = Number.isFinite(point.value) ? Math.max(0, point.value) : 0;
    const pct = Math.max(0, Math.min(100, (safeValue / max) * 100));
    const showLabel = index % labelEvery === 0;
    const label = showLabel ? esc(truncate(String(point.label ?? ''), 10)) : '&nbsp;';
    bars.push(
      `<div class="bar-col"><div class="bar-value">${showLabel && safeValue > 0 ? esc(truncate(chart.formatValue(safeValue), 12)) : '&nbsp;'}</div><div class="bar-track"><div class="bar-fill" style="height:${pct.toFixed(1)}%"></div></div><div class="bar-label">${label}</div></div>`
    );
  });
  return `<div class="chart-block"><div class="block-title">${esc(chart.title)}</div><div class="chart-grid"><div class="chart-max">${esc(chart.formatValue(max))}</div><div class="chart-bars">${bars.join('')}</div></div>${chart.note ? `<div class="chart-note">${esc(chart.note)}</div>` : ''}</div>`;
}

function compactChartPoints(points: PdfChartPoint[], target: number): PdfChartPoint[] {
  const groupSize = Math.ceil(points.length / target);
  const out: PdfChartPoint[] = [];
  for (let i = 0; i < points.length; i += groupSize) {
    const slice = points.slice(i, i + groupSize);
    out.push({
      label: slice[0]?.label ?? '',
      value: slice.reduce((acc, p) => acc + (Number.isFinite(p.value) ? p.value : 0), 0),
    });
  }
  return out;
}

function renderSummaryGrid(cards: PdfSummaryCard[]): string {
  const cells: string[] = [];
  cards.forEach((card) => {
    cells.push(
      `<div class="sum-card"><div class="sum-label">${esc(card.label)}</div><div class="sum-value">${esc(card.value)}</div>${card.hint ? `<div class="sum-hint">${esc(card.hint)}</div>` : ''}</div>`
    );
  });
  while (cells.length % 3 !== 0) cells.push('<div class="sum-card empty"></div>');
  return `<div class="sum-grid">${cells.join('')}</div>`;
}

function renderTableChunk(
  table: PdfTable,
  rows: PdfTableCell[][],
  images: Map<string, string>,
  options: { continuation: boolean; includeNote: boolean; includeTotals: boolean }
): string {
  const columnCount = Math.max(1, table.columns.length);
  const totalWidth = table.columns.reduce((acc, c) => acc + (c.width ?? 10), 0) || columnCount;
  const cols = table.columns
    .map((c) => `<col style="width:${(((c.width ?? 10) / totalWidth) * 100).toFixed(2)}%" />`)
    .join('');
  const head = table.columns
    .map((c) => `<th class="ta-${c.align ?? 'left'}">${esc(c.label)}</th>`)
    .join('');
  const maxChars = Math.max(8, Math.floor(96 / columnCount));
  const cellHtml = (cell: PdfTableCell): string => {
    const text = esc(truncate(pdfCellText(cell), maxChars + 6));
    const avatar =
      cell && typeof cell === 'object'
        ? pdfAvatarHtml(images, cell.avatar, { px: 16 })
        : '';
    return avatar ? `<span class="peer">${avatar} ${text}</span>` : text;
  };
  const bodyRows = rows
    .map(
      (row) =>
        `<tr>${table.columns
          .map((c, i) => `<td class="ta-${c.align ?? 'left'}">${cellHtml(row[i])}</td>`)
          .join('')}</tr>`
    )
    .join('');
  const totalsRow =
    options.includeTotals && table.totals
      ? `<tr class="totals-row">${table.columns
          .map((c, i) => `<td class="ta-${c.align ?? 'left'}">${cellHtml(table.totals?.[i])}</td>`)
          .join('')}</tr>`
      : '';
  return `<div class="table-block">
    <div class="block-title">${esc(table.title)}${options.continuation ? ' <span class="cont">(devam)</span>' : ''}</div>
    ${options.includeNote && table.note ? `<div class="table-note">${esc(table.note)}</div>` : ''}
    <table class="data-table ${columnCount > 8 ? 'dense' : ''}"><colgroup>${cols}</colgroup><thead><tr>${head}</tr></thead><tbody>${bodyRows}${totalsRow}</tbody></table>
  </div>`;
}

export function buildReportHtml(
  doc: MobileReportDoc,
  images: Map<string, string> = new Map(),
): string {
  const pages: FlowPage[] = [];
  let current: FlowPage = { blocks: [], used: FIRST_HEADER_HEIGHT };
  const subjectAvatar = pdfAvatarHtml(images, doc.subject?.avatarUrl, {
    px: 58,
    name: doc.subject?.name,
  });

  const newPage = () => {
    pages.push(current);
    current = { blocks: [], used: CONT_HEADER_HEIGHT };
  };

  const pushBlock = (html: string, height: number) => {
    if (current.blocks.length > 0 && current.used + height > USABLE_HEIGHT) newPage();
    current.blocks.push(html);
    current.used += height;
  };

  // Filtre özeti
  if (doc.filtersSummary) {
    const lines = Math.min(7, Math.max(1, Math.ceil(doc.filtersSummary.length / 118)));
    const height = lines * 12 + 16;
    pushBlock(`<div class="filter-box">${esc(doc.filtersSummary)}</div>`, height);
  }

  // Özet kartları
  if (doc.summary.length > 0) {
    const titleH = 22;
    const cards = doc.summary;
    const rows: PdfSummaryCard[][] = [];
    for (let i = 0; i < cards.length; i += 3) rows.push(cards.slice(i, i + 3));
    // Kart satırlarını sayfa sınırında böl.
    if (current.used + titleH + 60 > USABLE_HEIGHT) newPage();
    current.blocks.push('<div class="block-title">Özet</div>');
    current.used += titleH;
    let chunk: PdfSummaryCard[] = [];
    const flush = () => {
      if (chunk.length === 0) return;
      const html = renderSummaryGrid(chunk);
      const gridH = Math.ceil(chunk.length / 3) * 58;
      current.blocks.push(html);
      current.used += gridH;
      chunk = [];
    };
    for (const card of cards) {
      const extraRow = chunk.length % 3 === 0 && chunk.length > 0;
      if (extraRow && current.used + 58 > USABLE_HEIGHT) {
        flush();
        newPage();
      } else if (chunk.length % 3 === 0 && current.used + 58 > USABLE_HEIGHT) {
        flush();
        newPage();
      }
      chunk.push(card);
    }
    flush();
  }

  // Grafikler
  for (const chart of doc.charts) {
    const height = 176;
    pushBlock(buildChartHtml(chart), height);
  }

  // Tablolar — satırları sayfa yüksekliğine göre böl
  for (const table of doc.tables) {
    const columnCount = Math.max(1, table.columns.length);
    // Avatarlı satırlar ~5 px daha yüksek basılır; sayfa bölme hesabı da öyle yapılır.
    const hasAvatars = table.rows.some((row) =>
      row.some((cell) => cell && typeof cell === 'object' && cell.avatar),
    );
    const rowH = (columnCount > 8 ? 17 : columnCount > 5 ? 21 : 24) + (hasAvatars ? 5 : 0);
    const headerH = 20 + (table.note ? 14 : 0) + 24;
    if (table.rows.length === 0) {
      pushBlock(
        `<div class="table-block"><div class="block-title">${esc(table.title)}</div><div class="muted-box">Kayıt bulunamadı.</div></div>`,
        64
      );
      continue;
    }
    let rowIndex = 0;
    let chunkIndex = 0;
    while (rowIndex < table.rows.length) {
      if (current.blocks.length > 0 && current.used + headerH + rowH > USABLE_HEIGHT) newPage();
      const available = USABLE_HEIGHT - current.used - headerH;
      const totalsReserve = table.totals ? 22 : 0;
      let rowsPerPage = Math.max(2, Math.floor((available - totalsReserve) / rowH));
      let sliceCount = Math.min(rowsPerPage, table.rows.length - rowIndex);
      const includeTotals = Boolean(table.totals) && sliceCount === table.rows.length - rowIndex;
      if (!includeTotals && sliceCount === table.rows.length - rowIndex && table.rows.length - rowIndex > 1) {
        // Sonuç sığmıyorsa en az bir satırı sonraki sayfaya bırak.
        sliceCount = Math.max(1, sliceCount - 1);
      }
      const slice = table.rows.slice(rowIndex, rowIndex + sliceCount);
      const chunkHtml = renderTableChunk(table, slice, images, {
        continuation: chunkIndex > 0,
        includeNote: chunkIndex === 0,
        includeTotals,
      });
      const height = headerH + slice.length * rowH + (includeTotals ? 20 : 0);
      current.blocks.push(chunkHtml);
      current.used += height;
      rowIndex += slice.length;
      chunkIndex += 1;
      if (rowIndex < table.rows.length) newPage();
    }
  }

  // Notlar
  if (doc.notes && doc.notes.length > 0) {
    const titleH = 22;
    if (current.used + titleH + 26 > USABLE_HEIGHT) newPage();
    current.blocks.push('<div class="block-title">Notlar ve tanımlar</div>');
    current.used += titleH;
    for (const note of doc.notes) {
      const lines = Math.max(1, Math.ceil(note.length / 132));
      const h = lines * 11 + 4;
      if (current.used + h > USABLE_HEIGHT) newPage();
      current.blocks.push(`<div class="note-line">• ${esc(note)}</div>`);
      current.used += h;
    }
  }

  pages.push(current);
  const totalPages = pages.length;

  const renderHeader = (pageIndex: number): string => {
    if (pageIndex === 0) {
      return `<div class="page-header first">
        <img class="logo" src="${SIGO_LOGO_DATA_URL}" alt="SigoChat" />
        <div class="head-meta">
          <div class="head-title">${esc(doc.title)}</div>
          ${doc.subtitle ? `<div class="head-sub">${esc(doc.subtitle)}</div>` : ''}
          <div class="head-line">Rapor aralığı: <strong>${esc(doc.fromDate)} – ${esc(doc.toDate)}</strong> · Saat dilimi: <strong>${esc(doc.timezone)}</strong></div>
          <div class="head-line">Oluşturma: ${esc(doc.generatedAt)} · Oluşturan admin: <strong>${esc(doc.adminName)}</strong></div>
        </div>
        ${
          subjectAvatar
            ? `<div class="head-subject">${subjectAvatar}${
                doc.subject?.name ? `<span class="who">${esc(doc.subject.name)}</span>` : ''
              }${doc.subject?.meta ? `<span class="who-sub">${esc(doc.subject.meta)}</span>` : ''}</div>`
            : ''
        }
      </div>
      <div class="header-rule"></div>`;
    }
    return `<div class="page-header cont">
      <div class="cont-left">SigoChat · Finansal Kontrol Merkezi</div>
      <div class="cont-right">${esc(doc.title)}</div>
    </div>`;
  };

  const body = pages
    .map(
      (page, index) => `<div class="page">
        ${renderHeader(index)}
        <div class="page-content">${page.blocks.join('')}</div>
        <div class="page-footer">
          <span>SigoChat Finansal Kontrol Merkezi · ${esc(doc.fromDate)} – ${esc(doc.toDate)} · ${esc(doc.timezone)} · Oluşturan: ${esc(doc.adminName)}</span>
          <span>Sayfa ${index + 1} / ${totalPages}</span>
        </div>
      </div>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(doc.title)}</title>
<style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #ffffff; }
  body { font-family: -apple-system, "Roboto", "Helvetica Neue", Arial, sans-serif; color: #1f2333; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { position: relative; width: ${PAGE_WIDTH}px; height: ${PAGE_HEIGHT}px; padding: ${PAGE_PADDING_TOP}px ${PAGE_PADDING_X}px ${PAGE_PADDING_BOTTOM}px; overflow: hidden; page-break-after: always; break-after: page; background: #ffffff; }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .page-header.first { display: flex; flex-direction: row; align-items: center; gap: 14px; height: 76px; }
  .page-header .logo { width: 88px; height: 68px; object-fit: contain; }
  .head-subject { margin-left: auto; text-align: center; font-size: 9px; color: #2f235f; max-width: 92px; }
  .head-subject .who { display: block; margin-top: 3px; font-weight: 700; color: #2f235f; }
  .head-subject .who-sub { display: block; color: #8b8fa3; font-size: 7.5px; }
  .peer { white-space: nowrap; }
  .head-meta { flex: 1; min-width: 0; }
  .head-title { font-size: 19px; font-weight: 700; color: #2f235f; line-height: 1.15; }
  .head-sub { font-size: 10px; color: #4b5563; margin-top: 2px; }
  .head-line { font-size: 10px; color: #1f2333; margin-top: 2px; }
  .header-rule { height: 2px; background: #5b45e0; margin: 2px 0 10px; }
  .page-header.cont { display: flex; justify-content: space-between; align-items: center; height: 26px; border-bottom: 1px solid #dcd7f5; margin-bottom: 8px; font-size: 9px; color: #8b8fa3; }
  .cont-right { font-weight: 600; color: #4b5563; }
  .page-content { font-size: 10px; }
  .page-footer { position: absolute; left: ${PAGE_PADDING_X}px; right: ${PAGE_PADDING_X}px; bottom: 16px; display: flex; justify-content: space-between; gap: 16px; font-size: 8px; color: #8b8fa3; border-top: 1px solid #e6e3f2; padding-top: 5px; }
  .filter-box { background: #f5f3ff; border: 1px solid #dcd7f5; border-radius: 5px; padding: 6px 8px; font-size: 9px; color: #374151; line-height: 1.35; margin-bottom: 10px; }
  .block-title { font-size: 13px; font-weight: 700; color: #2f235f; margin: 2px 0 5px; }
  .block-title .cont { font-size: 9px; font-weight: 400; color: #6b7280; }
  .sum-grid { display: flex; flex-wrap: wrap; margin: 0 -3px 8px; }
  .sum-card { width: calc(33.333% - 6px); margin: 3px; min-height: 50px; padding: 6px 8px; background: #f4f2fc; border-radius: 5px; vertical-align: top; }
  .sum-card.empty { background: transparent; }
  .sum-label { font-size: 8.5px; color: #6b7280; }
  .sum-value { font-size: 13px; font-weight: 700; color: #1f2333; margin-top: 1px; }
  .sum-hint { font-size: 7.5px; color: #6b7280; margin-top: 1px; }
  .chart-block { margin-bottom: 8px; }
  .chart-grid { display: flex; align-items: stretch; gap: 6px; background: #ffffff; border: 1px solid #e6e3f2; border-radius: 6px; padding: 6px 8px 4px; height: 138px; }
  .chart-max { width: 46px; font-size: 8px; color: #6b7280; display: flex; align-items: flex-start; justify-content: flex-end; padding-top: 2px; }
  .chart-bars { flex: 1; display: flex; align-items: flex-end; gap: 2px; min-width: 0; }
  .bar-col { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; height: 100%; min-width: 0; }
  .bar-value { font-size: 7px; color: #6b7280; height: 10px; line-height: 10px; white-space: nowrap; }
  .bar-track { width: 100%; flex: 1; display: flex; align-items: flex-end; justify-content: center; }
  .bar-fill { width: 72%; max-width: 26px; min-height: 1px; background: #5b45e0; border-radius: 2px 2px 0 0; }
  .bar-label { font-size: 7px; color: #4b5563; height: 12px; line-height: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
  .chart-note { font-size: 8px; color: #6b7280; margin-top: 2px; }
  .muted-box { font-size: 9px; color: #6b7280; padding: 8px; background: #f7f6fc; border-radius: 5px; }
  .table-block { margin-bottom: 8px; }
  .table-note { font-size: 8.5px; color: #6b7280; margin-bottom: 3px; }
  table.data-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  table.data-table th { background: #33256b; color: #ffffff; font-size: 8.5px; font-weight: 600; padding: 4px 4px; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  table.data-table td { font-size: 8.5px; padding: 3px 4px; border-bottom: 1px solid #e6e3f2; color: #1f2333; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  table.data-table.dense th, table.data-table.dense td { font-size: 7.5px; padding: 2px 3px; }
  table.data-table tbody tr:nth-child(even) td { background: #f7f6fc; }
  table.data-table tr.totals-row td { background: #ece8fb !important; font-weight: 700; color: #231a52; border-top: 1px solid #cfc7ef; }
  .ta-left { text-align: left; }
  .ta-right { text-align: right; }
  .ta-center { text-align: center; }
  .note-line { font-size: 8.5px; color: #4b5563; margin-bottom: 2px; line-height: 1.3; }
</style>
</head>
<body>${body}</body>
</html>`;
}
