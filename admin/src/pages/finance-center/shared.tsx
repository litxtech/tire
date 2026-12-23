import { useState } from 'react';
import type { ReactNode } from 'react';
import { rpc } from '../../lib/rpc';
import {
  formatMoneyMinor,
  formatNumber,
  formatDateTime,
  formatDate,
  shortId,
} from '../../lib/format';
import type { BadgeTone } from '../../components/ui';
import { Badge, Empty, Spinner } from '../../components/ui';
import { buildXlsx } from './xlsx';

export type Rec = Record<string, any>;

export function money(minor: number | string | null | undefined, currency = 'USD'): string {
  if (minor === null || minor === undefined || minor === '') return '—';
  const n = Number(minor);
  if (Number.isNaN(n)) return '—';
  return formatMoneyMinor(n, currency || 'USD');
}

export function num(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  return formatNumber(Number(value));
}

export function pct(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return `%${new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(n)}`;
}

export function dt(iso: string | null | undefined): string {
  return iso ? formatDateTime(iso) : '—';
}

export function d(iso: string | null | undefined): string {
  return iso ? formatDate(iso) : '—';
}

export function duration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || Number(seconds) <= 0) return '—';
  const total = Math.round(Number(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}sa ${m}dk ${s}sn`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

const TONE_MAP: Record<string, BadgeTone> = {
  ok: 'green',
  success: 'green',
  paid: 'green',
  completed: 'green',
  active: 'green',
  verified: 'green',
  realized: 'green',
  settled: 'green',
  accrued: 'green',
  available: 'green',
  clean: 'green',
  passed: 'green',
  missing_cost: 'amber',
  missing: 'amber',
  estimated: 'amber',
  schedule: 'amber',
  pending: 'amber',
  pending_configuration: 'amber',
  warning: 'amber',
  info: 'blue',
  partial: 'amber',
  refunded: 'violet',
  refund: 'violet',
  failed: 'red',
  rejected: 'red',
  error: 'red',
  critical: 'red',
  reversed: 'red',
  cancelled: 'red',
  danger: 'red',
  actual: 'green',
  manual: 'green',
};

export function toneFor(status: string | null | undefined): BadgeTone {
  if (!status) return 'gray';
  return TONE_MAP[String(status).toLowerCase()] ?? 'gray';
}

export function StatusBadge({ status, label }: { status: string | null | undefined; label?: string }) {
  if (!status) return <span className="muted">—</span>;
  return <Badge tone={toneFor(status)}>{label ?? status}</Badge>;
}

export interface Column<T = Rec> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  align?: 'left' | 'right';
  width?: string;
}

export function DataTable<T = Rec>({
  columns,
  rows,
  rowKey,
  onRowClick,
  loading,
  emptyTitle,
  emptyHint,
  maxHeight,
  dense = true,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey?: (row: T, index: number) => string;
  onRowClick?: (row: T) => void;
  loading?: boolean;
  emptyTitle?: string;
  emptyHint?: ReactNode;
  maxHeight?: number;
  dense?: boolean;
}) {
  if (loading && rows.length === 0) {
    return (
      <div className="loading-block">
        <Spinner />
        <span>Yükleniyor…</span>
      </div>
    );
  }
  if (rows.length === 0) {
    return <Empty title={emptyTitle ?? 'Kayıt bulunamadı'} hint={emptyHint} />;
  }
  return (
    <div
      className={`table-wrap ${dense ? 'compact' : ''}`}
      style={maxHeight ? { maxHeight, overflowY: 'auto' } : undefined}
    >
      <table>
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} style={{ textAlign: col.align ?? 'left', width: col.width }}>
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={rowKey ? rowKey(row, index) : index}
              className={onRowClick ? 'clickable' : undefined}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
            >
              {columns.map((col) => (
                <td key={col.key} style={{ textAlign: col.align ?? 'left' }}>
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Tiles({
  items,
  compact = true,
}: {
  items: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'default' | 'accent' | 'positive' | 'warning' | 'danger' }[];
  compact?: boolean;
}) {
  return (
    <div className={`stats-grid ${compact ? 'compact' : 'tight'}`}>
      {items.map((item, index) => (
        <div
          key={index}
          className={`stat ${item.tone && item.tone !== 'default' ? item.tone : ''} ${compact ? 'compact' : ''}`.trim()}
        >
          <span className="stat-label">{item.label}</span>
          <span className="stat-value">{item.value}</span>
          {item.hint && <span className="stat-hint">{item.hint}</span>}
        </div>
      ))}
    </div>
  );
}

export interface BarPoint {
  label: string;
  value: number;
  sublabel?: string;
  meta?: string;
}

export function BarChart({
  points,
  color = '#5b45e0',
  height = 220,
  formatValue,
  onSelect,
  secondaryColor = '#c5bcf8',
}: {
  points: BarPoint[];
  color?: string;
  height?: number;
  formatValue?: (value: number) => string;
  onSelect?: (point: BarPoint, index: number) => void;
  secondaryColor?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const fmt = formatValue ?? ((v: number) => formatNumber(v));
  if (!points.length) return <div className="chart-empty">Seçilen aralıkta veri yok.</div>;
  const width = 760;
  const pad = { top: 16, right: 10, bottom: 34, left: 64 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = Math.max(1, ...points.map((p) => Math.max(0, p.value)));
  const step = innerW / points.length;
  const barW = Math.max(2, Math.min(34, step * 0.66));
  const labelEvery = Math.max(1, Math.ceil(points.length / 12));
  return (
    <div className="chart" style={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Finansal gelir grafiği" style={{ width: '100%', height: 'auto' }}>
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const gy = pad.top + innerH - ratio * innerH;
          return (
            <g key={ratio}>
              <line x1={pad.left} x2={width - pad.right} y1={gy} y2={gy} className="chart-grid" />
              <text x={pad.left - 8} y={gy + 4} textAnchor="end" className="chart-axis">
                {fmt(max * ratio)}
              </text>
            </g>
          );
        })}
        {points.map((p, i) => {
          const value = Math.max(0, p.value);
          const h = (value / max) * innerH;
          const x = pad.left + i * step + (step - barW) / 2;
          const y = pad.top + innerH - h;
          const active = hover === i;
          return (
            <g
              key={`${p.label}-${i}`}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onClick={onSelect ? () => onSelect(p, i) : undefined}
              style={{ cursor: onSelect ? 'pointer' : 'default' }}
            >
              <title>{`${p.label}: ${fmt(p.value)}${p.meta ? ` · ${p.meta}` : ''}`}</title>
              <rect x={pad.left + i * step} y={pad.top} width={step} height={innerH} fill="transparent" />
              {value > 0 && (
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={Math.max(1, h)}
                  rx={Math.min(4, barW / 3)}
                  fill={active ? '#3d2bc4' : color}
                  opacity={value === 0 ? 0.2 : 1}
                />
              )}
              {points.length - i <= 1 && value === 0 && (
                <rect x={x} y={pad.top + innerH - 1} width={barW} height={1} fill={secondaryColor} />
              )}
              {i % labelEvery === 0 && (
                <text
                  x={pad.left + i * step + step / 2}
                  y={height - 12}
                  textAnchor="middle"
                  className="chart-axis"
                  fontSize={9}
                >
                  {p.sublabel ?? p.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {hover !== null && points[hover] && (
        <div
          style={{
            position: 'absolute',
            top: 6,
            right: 8,
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 10,
            padding: '6px 10px',
            fontSize: 12,
            boxShadow: '0 6px 18px rgba(20,18,40,0.08)',
            pointerEvents: 'none',
          }}
        >
          <strong>{points[hover].label}</strong> · {fmt(points[hover].value)}
          {points[hover].meta ? <div className="muted">{points[hover].meta}</div> : null}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------ dosya indirme / yazdırma */

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1500);
}

export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^;]+;base64,/, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...Array.from(bytes.subarray(i, i + chunk)));
  }
  return btoa(binary);
}

export function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  if (/[";\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildCsv(columns: { label: string; value: (row: Rec) => unknown }[], rows: Rec[]): string {
  const lines = [columns.map((c) => csvEscape(c.label)).join(';')];
  for (const row of rows) {
    lines.push(columns.map((c) => csvEscape(c.value(row))).join(';'));
  }
  return `\ufeff${lines.join('\r\n')}\r\n`;
}

export function exportCsv(
  filename: string,
  columns: { label: string; value: (row: Rec) => unknown }[],
  rows: Rec[],
): void {
  const csv = buildCsv(columns, rows);
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), filename);
}

export function printPdfBlob(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.src = url;
  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      window.open(url, '_blank', 'noopener');
    }
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      URL.revokeObjectURL(url);
    }, 60000);
  };
  document.body.appendChild(iframe);
}

export async function shareFile(
  blob: Blob,
  filename: string,
  title: string,
  text: string,
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const nav = navigator as Navigator & {
    canShare?: (data: { files?: File[] }) => boolean;
    share?: (data: { files?: File[]; title?: string; text?: string }) => Promise<void>;
  };
  const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
  if (nav.share && nav.canShare && nav.canShare({ files: [file] })) {
    try {
      await nav.share({ files: [file], title, text });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
    }
  }
  downloadBlob(blob, filename);
  return 'downloaded';
}

export function exportTableCsv(
  filename: string,
  columns: { label: string; value: (row: Rec) => unknown }[],
  rows: Rec[],
  meta?: Record<string, unknown>,
): void {
  exportCsv(filename, columns, rows);
  logFinanceAction('export_csv', 'finance_center', null, { filename, rows: rows.length, ...(meta ?? {}) });
}

export function exportTableXlsx(
  filename: string,
  sheetName: string,
  rows: (string | number | null | undefined)[][],
  meta?: Record<string, unknown>,
): void {
  const bytes = buildXlsx(rows, sheetName);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  downloadBlob(
    new Blob([copy.buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    filename,
  );
  logFinanceAction('export_xlsx', 'finance_center', null, { filename, rows: Math.max(0, rows.length - 1), ...(meta ?? {}) });
}

export function logFinanceAction(
  action: string,
  entity?: string | null,
  entityId?: string | null,
  details?: Record<string, unknown>,
): void {
  void rpc('finance_log_action', {
    p_action: action,
    p_entity: entity ?? null,
    p_entity_id: entityId ?? null,
    p_details: details ?? {},
  }).catch(() => undefined);
}

export function JsonPretty({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <span className="muted">—</span>;
  return <pre className="json">{JSON.stringify(value, null, 2)}</pre>;
}

export { formatDateTime, formatDate, formatMoneyMinor, formatNumber, shortId };
