import { useEffect, useState } from 'react';
import { rpc } from '../../lib/rpc';
import { useAsync } from '../../lib/hooks';
import { useAuth } from '../../auth/AuthProvider';
import { ActionMenu, Card, ErrorBox, IconButton, Loading, Note, Pager } from '../../components/ui';
import { formatTimeInTz, useFinanceFilters } from './filters';
import { DataTable, StatusBadge, Tiles, base64ToBytes, downloadBlob, dt, duration, formatDateTime, logFinanceAction, money, num, printPdfBlob, shareFile } from './shared';
import type { Rec } from './shared';
import { buildXlsx } from './xlsx';
import {
  blobToBase64,
  buildCsvBytes,
  buildFinancePdfBlob,
  pdfCellText,
  pdfPersonCell,
  reportFilename,
} from './financeCenterPdf';
import type { FinanceReportDoc, PdfTable } from './financeCenterPdf';
import type { SectionProps } from './OverviewSection';

interface ReportKindDef {
  id: string;
  label: string;
  archiveKind: string;
  description: string;
}

const REPORT_KINDS: ReportKindDef[] = [
  { id: 'overview', label: 'Genel platform gelir raporu', archiveKind: 'overview', description: '15 özet kart, gerçekleşmiş gelir tanımları (A–G), gelir kaynakları, ülke ve platform kırılımı.' },
  { id: 'daily', label: 'Günlük gelir raporu', archiveKind: 'daily', description: 'Tarih | Coin satışı | Görüşme geliri | Diğer gelir | Net platform geliri ve tüm günlük kalemler.' },
  { id: 'monthly', label: 'Aylık gelir raporu', archiveKind: 'monthly', description: 'Aylık gelir serisi, coin satışları, görüşme komisyonu, tüketim geliri ve net kazanç.' },
  { id: 'yearly', label: 'Yıllık gelir raporu', archiveKind: 'yearly', description: 'Yıllık gelir serisi ve kalem kırılımı.' },
  { id: 'user', label: 'Kullanıcı bazlı finansal rapor', archiveKind: 'user', description: 'Kullanıcıların nakit ödemeleri, coin hareketleri, görüşmeleri, kazançları, ajans bağlantısı ve LTV.' },
  { id: 'calls', label: 'Görüşme bazlı finansal rapor', archiveKind: 'calls', description: 'Kim kiminle görüşmüş: taraflar, süre, coin, platform komisyonu, üretici net kazancı, ajans komisyonu.' },
  { id: 'user_pair_calls', label: 'İki kullanıcı arasındaki görüşmeler', archiveKind: 'user_pair_calls', description: 'Seçilen iki kullanıcı ID’si arasındaki tüm görüşme geçmişi ve finansal sonuçları.' },
  { id: 'coin_purchases', label: 'Coin satın alma raporu', archiveKind: 'coin_purchases', description: 'Gerçek para ile coin yükleme işlemleri, paketler, ödeme durumları, iadeler ve kesintiler.' },
  { id: 'coin_spending', label: 'Coin harcama raporu', archiveKind: 'coin_spending', description: 'Görüşme/hediye/çerçeve/fotoğraf coin harcamaları; kazanan, platform ve ajans payları.' },
  { id: 'agency_commissions', label: 'Ajans komisyon raporu', archiveKind: 'agency_commissions', description: 'Ajans bazında tahakkuk, bekleyen, ödenen komisyonlar ve payout/cüzdan durumları.' },
  { id: 'refunds_payments', label: 'İade ve ödeme raporu', archiveKind: 'refunds_payments', description: 'İadeler, başarılı/başarısız/bekleyen ödemeler ve iade edilmiş ödemeler özeti.' },
  { id: 'platform_net', label: 'Platform net kazanç raporu', archiveKind: 'platform_net', description: 'A–G gerçekleşmiş gelir tanımları, maliyet uyarıları, günlük ve dönemsel net kazanç.' },
];

const ARCHIVE_KINDS = REPORT_KINDS.map((k) => ({ id: k.archiveKind, label: k.label }));

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sumField(rows: Rec[], key: string): number {
  return rows.reduce((acc, row) => acc + Number(row[key] ?? 0), 0);
}

function mimeForFormat(format: string): string {
  if (format === 'pdf') return 'application/pdf';
  if (format === 'csv') return 'text/csv;charset=utf-8';
  return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
}

function bytesToBlob(bytes: Uint8Array, type: string): Blob {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return new Blob([buffer], { type });
}

function formatBytes(n: number | null | undefined): string {
  const value = Number(n ?? 0);
  if (!Number.isFinite(value) || value <= 0) return '—';
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}

function rangeDays(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 30;
  return Math.max(1, Math.round((b - a) / 86400000) + 1);
}

function autoGranularity(from: string, to: string): 'day' | 'week' | 'month' {
  const days = rangeDays(from, to);
  if (days <= 62) return 'day';
  if (days <= 1090) return 'week';
  return 'month';
}

function moneyOrMissing(value: number | string | null | undefined, currency = 'USD'): string {
  if (value === null || value === undefined) return 'Eksik maliyet bilgisi';
  return money(value, currency);
}

const ROW_LIMIT = 200;

export function ReportsSection({}: SectionProps) {
  const { state, hFrom, hTo, filtersFor } = useFinanceFilters();
  const { me, hasPermission } = useAuth();
  const canExport = hasPermission('finance.center.export');
  const adminName = me?.display_name || me?.username || me?.email || 'Admin';

  const [kind, setKind] = useState('overview');
  const [pairA, setPairA] = useState('');
  const [pairB, setPairB] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; filename: string; doc: FinanceReportDoc; archiveId?: string; archiveError?: string } | null>(null);

  const [archiveKind, setArchiveKind] = useState('');
  const [archiveOffset, setArchiveOffset] = useState(0);
  const [archiveBusyId, setArchiveBusyId] = useState<string | null>(null);

  const archive = useAsync(
    () =>
      rpc<Rec>('finance_list_reports', {
        p_from: null,
        p_to: null,
        p_kind: archiveKind || null,
        p_limit: 25,
        p_offset: archiveOffset,
      }),
    [archiveKind, archiveOffset],
  );

  useEffect(() => {
    logFinanceAction('view_report_archive', 'finance_center', null, { section: 'reports' });
  }, []);

  useEffect(() => {
    setArchiveOffset(0);
  }, [archiveKind]);

  const selectedKind = REPORT_KINDS.find((k) => k.id === kind) ?? REPORT_KINDS[0];

  const filtersSummary = (): string => {
    const parts: string[] = [];
    if (state.search.trim()) parts.push(`Arama: ${state.search.trim()}`);
    if (state.userId.trim()) parts.push(`Kullanıcı ID: ${state.userId.trim()}`);
    if (state.txnId.trim()) parts.push(`İşlem ID: ${state.txnId.trim()}`);
    if (state.callId.trim()) parts.push(`Görüşme ID: ${state.callId.trim()}`);
    if (state.txnType.trim()) parts.push(`İşlem türü: ${state.txnType.trim()}`);
    if (state.currency.trim()) parts.push(`Para birimi: ${state.currency.trim().toUpperCase()}`);
    if (state.country.trim()) parts.push(`Ülke: ${state.country.trim().toUpperCase()}`);
    if (state.platform) parts.push(`Platform: ${state.platform}`);
    if (state.provider.trim()) parts.push(`Sağlayıcı: ${state.provider.trim()}`);
    if (state.status.trim()) parts.push(`Durum: ${state.status.trim()}`);
    if (state.agencyId.trim()) parts.push(`Ajans ID: ${state.agencyId.trim()}`);
    if (hFrom !== null && hFrom !== undefined) parts.push(`Saat filtresi: ${hFrom}–${hTo ?? 23}`);
    return parts.length ? `Uygulanan birleşik filtreler — ${parts.join(' · ')}` : 'Uygulanan birleşik filtre yok (tüm kayıtlar).';
  };

  const gather = async (): Promise<FinanceReportDoc> => {
    const from = state.from;
    const to = state.to;
    const tz = state.timezone;
    const filters = filtersFor();
    const common = {
      p_from: from,
      p_to: to,
      p_timezone: tz,
      p_hour_from: hFrom,
      p_hour_to: hTo,
    };
    const generatedAt = formatDateTime(new Date().toISOString());
    const baseDoc = {
      fromDate: from,
      toDate: to,
      timezone: tz,
      generatedAt,
      adminName,
      filtersSummary: filtersSummary(),
    };

    if (kind === 'overview') {
      const ov = await rpc<Rec>('finance_control_overview', { ...common, p_filters: filters });
      const gran = autoGranularity(from, to);
      const series = await rpc<Rec>('finance_income_series', { ...common, p_granularity: gran, p_filters: filters });
      const buckets = (series.buckets ?? []) as Rec[];
      const cards = (ov.cards ?? []) as Rec[];
      const breakdown = (ov.breakdown ?? {}) as Rec;
      const summary = cards.map((c) => {
        const hasValue = c.value !== null && c.value !== undefined;
        const value = hasValue ? (c.unit === 'number' ? num(c.value) : money(c.value)) : 'Eksik maliyet bilgisi';
        const hints: string[] = [];
        if (c.change_pct !== null && c.change_pct !== undefined) hints.push(`Önceki döneme göre ${Number(c.change_pct) >= 0 ? '+' : '-'}%${Math.abs(Number(c.change_pct)).toFixed(1)}`);
        if (c.estimated_value !== null && c.estimated_value !== undefined && !hasValue) hints.push(`Tahmini: ${money(c.estimated_value)} (gerçekleşmiş değil)`);
        return { label: String(c.label ?? c.key), value, hint: hints.join(' · ') || undefined };
      });
      const sources = (ov.revenue_sources ?? []) as Rec[];
      const countries = (ov.country_breakdown ?? []) as Rec[];
      const platforms = (ov.platform_breakdown ?? []) as Rec[];
      const notes: string[] = [];
      if (ov.definitions) {
        for (const [k, v] of Object.entries(ov.definitions as Record<string, unknown>)) notes.push(`${k}: ${String(v)}`);
      }
      return {
        ...baseDoc,
        kind,
        title: 'Genel Platform Gelir Raporu',
        subtitle: 'Finansal Kontrol Merkezi · Tüm gelir kalemleri, gerçekleşmiş gelir tanımları ve kırılımlar',
        summary,
        charts: [
          {
            title: `Brüt ödeme geliri (${gran === 'day' ? 'günlük' : gran === 'week' ? 'haftalık' : 'aylık'})`,
            points: buckets.map((b) => ({ label: String(b.short_label ?? b.label ?? b.bucket), value: Number(b.gross_payments_minor ?? 0), meta: `İade: ${money(b.refunds_minor)}` })),
            formatValue: (v) => money(v),
            note: 'Nakit tahsilat (A bileşeni) — coin tüketim geliriyle toplanmaz.',
          },
          {
            title: 'Platform coin tüketim geliri (görüşme komisyonu + hediye/çerçeve/fotoğraf payı)',
            points: buckets.map((b) => ({ label: String(b.short_label ?? b.label ?? b.bucket), value: Number(b.platform_coin_revenue_minor ?? 0), meta: `Görüşme kom.: ${money(b.call_commission_minor)} · Ajans: ${money(b.agency_commission_minor)}` })),
            formatValue: (v) => money(v),
          },
        ],
        tables: [
          {
            title: 'Gelir kaynakları',
            columns: [
              { label: 'Kaynak' },
              { label: 'Tür' },
              { label: 'Tutar', align: 'right' },
              { label: 'İşlem', align: 'right' },
              { label: 'Durum' },
              { label: 'Not' },
            ],
            rows: sources.map((r) => [
              String(r.label ?? '—'),
              r.kind === 'cash' ? 'Nakit tahsilat' : 'Coin tüketim geliri',
              money(r.amount_minor),
              num(r.txn_count),
              String(r.status ?? '—'),
              String(r.note ?? ''),
            ]),
          },
          {
            title: 'Ülke bazlı gelir (ödeme yapan kullanıcıların ülkesi)',
            columns: [
              { label: 'Ülke' },
              { label: 'Brüt ödeme', align: 'right' },
              { label: 'Ödeme', align: 'right' },
              { label: 'Ödeyen kullanıcı', align: 'right' },
              { label: 'Görüşme komisyonu', align: 'right' },
              { label: 'İade', align: 'right' },
            ],
            rows: countries.map((r) => [
              String(r.country_code ?? 'Bilinmiyor'),
              money(r.gross_payments_minor),
              num(r.payment_count),
              num(r.paying_users),
              money(r.call_commission_minor),
              money(r.refunds_minor),
            ]),
          },
          {
            title: 'Platform karşılaştırması (iOS / Android / Web)',
            columns: [
              { label: 'Platform' },
              { label: 'Brüt ödeme', align: 'right' },
              { label: 'Ödeme', align: 'right' },
              { label: 'Ödeyen kullanıcı', align: 'right' },
              { label: 'İade', align: 'right' },
              { label: 'Abonelik', align: 'right' },
            ],
            rows: platforms.map((r) => [
              r.platform === 'ios' ? 'iOS' : r.platform === 'android' ? 'Android' : r.platform === 'web' ? 'Web' : String(r.platform ?? '—'),
              money(r.gross_payments_minor),
              num(r.payment_count),
              num(r.paying_users),
              money(r.refunds_minor),
              money(r.subscription_revenue_minor),
            ]),
          },
        ],
        notes: [
          `A · Brüt ödeme geliri: ${money(breakdown.gross_payments_minor)} (${num(breakdown.paid_payment_count)} başarılı ödeme)`,
          `B · İade ve iptaller: ${money(breakdown.refunds_minor)} (${num(breakdown.refund_count)} iade)`,
          `C · Ödeme maliyetleri: gerçek ${money(breakdown.fees_known_minor)} + tahmini ${money(breakdown.fees_estimated_minor)} · eksik kayıt: ${num(breakdown.fees_missing_count)}`,
          `D · Net ödeme geliri: ${moneyOrMissing(breakdown.net_payment_revenue_minor)} · Tahmini: ${money(breakdown.estimated_net_payment_revenue_minor)}`,
          `E · Görüşme platform komisyonu: ${money(breakdown.call_commission_minor)}`,
          `F · Ajans komisyonu: ${money(breakdown.agency_commission_minor)}`,
          `G · Platform net kazancı: ${moneyOrMissing(breakdown.platform_net_earnings_minor)} · Tahmini: ${money(breakdown.estimated_platform_net_earnings_minor)} · Durum: ${String(breakdown.platform_net_status ?? '—')}`,
          ...notes,
        ],
      };
    }

    if (kind === 'daily') {
      const rep = await rpc<Rec>('finance_daily_report', { ...common, p_filters: filters });
      const rows = (rep.rows ?? []) as Rec[];
      const totals = (rep.totals ?? {}) as Rec;
      const limited = rows.slice(0, ROW_LIMIT);
      const totalsRow = (r: Rec): (string | number)[] => [
        String(r.date ?? 'Toplam'),
        money(r.coin_sales_minor),
        money(r.call_commission_minor),
        money(r.other_revenue_minor),
        money(r.platform_coin_revenue_minor),
        money(r.refunds_minor),
        money(Number(r.fees_known_minor ?? 0) + Number(r.fees_estimated_minor ?? 0)),
        moneyOrMissing(r.net_payment_revenue_minor),
        moneyOrMissing(r.platform_net_earnings_minor),
        num(r.active_users),
        num(r.coins_purchased),
        num(r.coins_spent),
      ];
      return {
        ...baseDoc,
        kind,
        title: 'Günlük Gelir Raporu',
        subtitle: 'Tarih | Coin satışı | Görüşme geliri | Diğer gelir | Net platform geliri',
        summary: [
          { label: 'Coin satışı (nakit)', value: money(totals.coin_sales_minor), hint: `${num(totals.payments_count)} başarılı ödeme` },
          { label: 'Görüşme platform komisyonu', value: money(totals.call_commission_minor), hint: `${num(totals.call_count)} görüşme · brüt ${money(totals.call_gross_minor)}` },
          { label: 'Diğer tüketim geliri', value: money(totals.other_revenue_minor), hint: 'Hediye + çerçeve + özel fotoğraf' },
          { label: 'Platform coin tüketim geliri', value: money(totals.platform_coin_revenue_minor), hint: `Abonelik: ${money(totals.subscription_revenue_minor)}` },
          { label: 'İadeler', value: money(totals.refunds_minor), hint: `${num(totals.refund_count)} iade` },
          { label: 'Ödeme kesintileri', value: money(Number(totals.fees_known_minor ?? 0) + Number(totals.fees_estimated_minor ?? 0)), hint: `Gerçek ${money(totals.fees_known_minor)} + tahmini ${money(totals.fees_estimated_minor)} · eksik ${num(totals.fees_missing_count)}` },
          { label: 'Net ödeme geliri (A−B−C)', value: moneyOrMissing(totals.net_payment_revenue_minor), hint: `Tahmini: ${money(totals.estimated_net_payment_revenue_minor)}` },
          { label: 'Platform net kazancı', value: moneyOrMissing(totals.platform_net_earnings_minor), hint: `Tahmini: ${money(totals.estimated_platform_net_earnings_minor)} · Durum: ${String(totals.cost_status ?? '—')}` },
          { label: 'Aktif ödeme yapan kullanıcı', value: num(totals.active_users), hint: `Coin alınan ${num(totals.coins_purchased)} · harcanan ${num(totals.coins_spent)}` },
        ],
        charts: [
          {
            title: 'Günlük coin satışı (nakit tahsilat)',
            points: limited.map((r) => ({ label: String(r.date), value: Number(r.coin_sales_minor ?? 0), meta: `${num(r.payments_count)} ödeme` })),
            formatValue: (v) => money(v),
          },
          {
            title: 'Günlük görüşme platform komisyonu',
            points: limited.map((r) => ({ label: String(r.date), value: Number(r.call_commission_minor ?? 0), meta: `${num(r.call_count)} görüşme` })),
            formatValue: (v) => money(v),
          },
        ],
        tables: [
          {
            title: 'Günlük gelir dökümü',
            note: rows.length > ROW_LIMIT ? `Toplam ${rows.length} gün; ilk ${ROW_LIMIT} gün listelenmiştir.` : undefined,
            columns: [
              { label: 'Tarih', width: 52 },
              { label: 'Coin satışı', align: 'right' },
              { label: 'Görüşme kom.', align: 'right' },
              { label: 'Diğer gelir', align: 'right' },
              { label: 'Tüketim geliri', align: 'right' },
              { label: 'İade', align: 'right' },
              { label: 'Kesinti', align: 'right' },
              { label: 'Net ödeme geliri', align: 'right' },
              { label: 'Net platform kaz.', align: 'right' },
              { label: 'Aktif kul.', align: 'right', width: 40 },
              { label: 'Coin alınan', align: 'right', width: 42 },
              { label: 'Coin harcanan', align: 'right', width: 44 },
            ],
            rows: limited.map((r) => totalsRow(r)),
            totals: totalsRow({ ...totals, date: 'TOPLAM' }),
          },
        ],
        notes: [
          'Coin satışı (nakit) ile aynı coinin harcanması iki ayrı nakit geliri olarak toplanmaz.',
          'Eksik maliyet varsa net ödeme geliri / platform net kazancı gerçekleşmiş sayılmaz; "Eksik maliyet bilgisi" gösterilir.',
          rep.range ? `Rapor aralığı: ${rep.range.from_date} – ${rep.range.to_date} · ${rep.range.timezone}` : '',
        ].filter(Boolean),
      };
    }

    if (kind === 'monthly' || kind === 'yearly') {
      const granularity = kind === 'monthly' ? 'month' : 'year';
      const series = await rpc<Rec>('finance_income_series', { ...common, p_granularity: granularity, p_filters: filters });
      const buckets = (series.buckets ?? []) as Rec[];
      const limited = buckets.slice(0, ROW_LIMIT);
      const sum = (key: string) => sumField(buckets, key);
      const netStatus = buckets.some((b) => b.cost_status && b.cost_status !== 'complete' && b.cost_status !== 'ok');
      const rowOf = (b: Rec): (string | number)[] => [
        String(b.label ?? b.bucket ?? ''),
        money(b.coin_sales_minor),
        money(b.call_commission_minor),
        money(b.platform_coin_revenue_minor),
        money(b.agency_commission_minor),
        money(b.refunds_minor),
        moneyOrMissing(b.net_payment_revenue_minor),
        moneyOrMissing(b.platform_net_earnings_minor),
        num(b.coins_purchased),
        num(b.coins_spent),
        num(b.call_count),
      ];
      return {
        ...baseDoc,
        kind,
        title: kind === 'monthly' ? 'Aylık Gelir Raporu' : 'Yıllık Gelir Raporu',
        subtitle: kind === 'monthly' ? 'Aylık gelir serisi ve kalem kırılımı' : 'Yıllık gelir serisi ve kalem kırılımı',
        summary: [
          { label: 'Brüt ödeme geliri (A)', value: money(sum('gross_payments_minor')), hint: `${num(sum('payments_count'))} başarılı ödeme` },
          { label: 'Coin satışı (nakit)', value: money(sum('coin_sales_minor')) },
          { label: 'Görüşme platform komisyonu (E)', value: money(sum('call_commission_minor')), hint: `${num(sum('call_count'))} görüşme · ${duration(sum('call_seconds'))}` },
          { label: 'Platform coin tüketim geliri', value: money(sum('platform_coin_revenue_minor')), hint: `Hediye ${money(sum('gift_value_minor'))} · Çerçeve ${money(sum('frame_value_minor'))} · Fotoğraf ${money(sum('photo_commission_value_minor'))}` },
          { label: 'İade ve iptaller (B)', value: money(sum('refunds_minor')), hint: `${num(sum('refunds_count'))} iade` },
          { label: 'Ödeme kesintileri (C)', value: money(sum('fees_known_minor') + sum('fees_estimated_minor')), hint: `Gerçek ${money(sum('fees_known_minor'))} + tahmini ${money(sum('fees_estimated_minor'))} · eksik ${num(sum('fees_missing_count'))} kayıt` },
          { label: 'Net ödeme geliri (D)', value: netStatus ? 'Eksik maliyet bilgisi' : money(sum('net_payment_revenue_minor')), hint: `Tahmini: ${money(sum('estimated_net_payment_revenue_minor'))}` },
          { label: 'Ajans komisyonu (F)', value: money(sum('agency_commission_minor')) },
          { label: 'Platform net kazancı (G)', value: netStatus ? 'Eksik maliyet bilgisi' : money(sum('platform_net_earnings_minor')), hint: `Tahmini: ${money(sum('estimated_platform_net_earnings_minor'))}` },
          { label: 'Coin hareketleri', value: `+${num(sum('coins_purchased'))} / -${num(sum('coins_spent'))}`, hint: `Bonus: ${num(sum('coins_bonus'))}` },
          { label: 'Tüketilen / satılan coin', value: `${num(sum('coins_spent'))} / ${num(sum('coins_sold'))}` },
          { label: 'Üretici kazancı', value: money(sum('creator_earnings_minor')), hint: `Brüt: ${money(sum('creator_gross_minor'))}` },
        ],
        charts: [
          {
            title: kind === 'monthly' ? 'Aylık platform coin tüketim geliri' : 'Yıllık platform coin tüketim geliri',
            points: limited.map((b) => ({ label: String(b.short_label ?? b.label ?? b.bucket), value: Number(b.platform_coin_revenue_minor ?? 0), meta: `Görüşme kom.: ${money(b.call_commission_minor)}` })),
            formatValue: (v) => money(v),
          },
          {
            title: kind === 'monthly' ? 'Aylık brüt ödeme geliri (nakit)' : 'Yıllık brüt ödeme geliri (nakit)',
            points: limited.map((b) => ({ label: String(b.short_label ?? b.label ?? b.bucket), value: Number(b.gross_payments_minor ?? 0), meta: `İade: ${money(b.refunds_minor)}` })),
            formatValue: (v) => money(v),
          },
          {
            title: kind === 'monthly' ? 'Aylık platform net kazancı (gerçekleşmiş)' : 'Yıllık platform net kazancı (gerçekleşmiş)',
            points: limited.map((b) => ({ label: String(b.short_label ?? b.label ?? b.bucket), value: Number(b.platform_net_earnings_minor ?? 0), meta: `Tahmini: ${money(b.estimated_platform_net_earnings_minor)}` })),
            formatValue: (v) => money(v),
            note: netStatus ? 'Bazı dönemlerde maliyet bilgisi eksik; net kazanç gerçekleşmiş kabul edilmez, grafik yalnızca mevcut değerleri gösterir.' : undefined,
          },
        ],
        tables: [
          {
            title: kind === 'monthly' ? 'Aylık gelir dökümü' : 'Yıllık gelir dökümü',
            note: buckets.length > ROW_LIMIT ? `Toplam ${buckets.length} dönem; ilk ${ROW_LIMIT} dönem listelenmiştir.` : undefined,
            columns: [
              { label: kind === 'monthly' ? 'Ay' : 'Yıl', width: 62 },
              { label: 'Coin satışı', align: 'right' },
              { label: 'Görüşme kom.', align: 'right' },
              { label: 'Tüketim geliri', align: 'right' },
              { label: 'Ajans kom.', align: 'right' },
              { label: 'İade', align: 'right' },
              { label: 'Net ödeme geliri', align: 'right' },
              { label: 'Net platform kaz.', align: 'right' },
              { label: 'Coin alınan', align: 'right', width: 42 },
              { label: 'Coin harcanan', align: 'right', width: 44 },
              { label: 'Görüşme', align: 'right', width: 36 },
            ],
            rows: limited.map(rowOf),
            totals: [
              'TOPLAM',
              money(sum('coin_sales_minor')),
              money(sum('call_commission_minor')),
              money(sum('platform_coin_revenue_minor')),
              money(sum('agency_commission_minor')),
              money(sum('refunds_minor')),
              netStatus ? 'Eksik maliyet' : money(sum('net_payment_revenue_minor')),
              netStatus ? 'Eksik maliyet' : money(sum('platform_net_earnings_minor')),
              num(sum('coins_purchased')),
              num(sum('coins_spent')),
              num(sum('call_count')),
            ],
          },
        ],
        notes: [
          'Nakit tahsilat (coin satışı), coin tüketim geliri ve coin bakiyeleri ayrı ölçülerdir; birbirine karıştırılmaz.',
          'Net kazanç yalnızca tüm maliyet verileri gerçekse "gerçekleşmiş" olarak gösterilir.',
        ],
      };
    }

    if (kind === 'user') {
      const [users, ov] = await Promise.all([
        rpc<Rec>('finance_users', { ...common, p_filters: filters, p_sort: 'net_contribution', p_limit: ROW_LIMIT, p_offset: 0 }),
        rpc<Rec>('finance_control_overview', { ...common, p_filters: filters }),
      ]);
      const rows = (users.rows ?? []) as Rec[];
      const breakdown = (ov.breakdown ?? {}) as Rec;
      return {
        ...baseDoc,
        kind,
        title: 'Kullanıcı Bazlı Finansal Rapor',
        subtitle: 'Kullanıcıların nakit ödemeleri, coin hareketleri, görüşmeleri, kazançları ve ajans bağlantıları',
        summary: [
          { label: 'Toplam kullanıcı', value: num(users.total_count), hint: `Sıralama: doğrulanmış net katkı · ilk ${rows.length} kayıt listelendi` },
          { label: 'Brüt ödeme geliri (A)', value: money(breakdown.gross_payments_minor), hint: `${num(breakdown.paid_payment_count)} başarılı ödeme` },
          { label: 'İade (B)', value: money(breakdown.refunds_minor), hint: `${num(breakdown.refund_count)} iade` },
          { label: 'Ödeme maliyetleri (C)', value: money(Number(breakdown.fees_known_minor ?? 0) + Number(breakdown.fees_estimated_minor ?? 0)), hint: `Eksik kayıt: ${num(breakdown.fees_missing_count)}` },
          { label: 'Net ödeme geliri (D)', value: moneyOrMissing(breakdown.net_payment_revenue_minor), hint: `Tahmini: ${money(breakdown.estimated_net_payment_revenue_minor)}` },
          { label: 'Platform net kazancı (G)', value: moneyOrMissing(breakdown.platform_net_earnings_minor), hint: `Tahmini: ${money(breakdown.estimated_platform_net_earnings_minor)}` },
        ],
        charts: [],
        tables: [
          {
            title: 'Kullanıcı finansal tablosu',
            note: users.total_count > ROW_LIMIT ? `Toplam ${num(users.total_count)} kullanıcıdan ilk ${ROW_LIMIT} tanesi listelenmiştir.` : undefined,
            columns: [
              { label: 'Kullanıcı', width: 66 },
              { label: 'Ülke', width: 26 },
              { label: 'Brüt ödeme', align: 'right' },
              { label: 'İade', align: 'right' },
              { label: 'Net ödeme katkısı', align: 'right' },
              { label: 'Doğrulama', width: 44 },
              { label: 'Doğrulanmış net', align: 'right' },
              { label: 'Coin alınan', align: 'right', width: 42 },
              { label: 'Coin harcanan', align: 'right', width: 44 },
              { label: 'Görüşme', align: 'right', width: 34 },
              { label: 'Süre', align: 'right', width: 46 },
              { label: 'Üretici net', align: 'right' },
              { label: 'Ajans', width: 54 },
              { label: 'LTV', align: 'right' },
            ],
            rows: rows.map((r) => [
              `@${r.username ?? '—'}`,
              String(r.country_code ?? '—'),
              money(r.gross_payments_minor),
              money(r.refunds_minor),
              moneyOrMissing(r.net_payment_contribution_minor),
              String(r.verified_net_contribution_status ?? '—'),
              r.verified_net_contribution_status === 'complete' || r.verified_net_contribution_status === 'verified' ? money(r.verified_net_contribution_minor) : 'Eksik maliyet',
              num(r.coins_purchased),
              num(r.coins_spent),
              num(r.call_count_total),
              duration(r.call_duration_seconds),
              money(r.creator_net_minor),
              String(r.agency_name ?? '—'),
              money(r.ltv_gross_paid_minor),
            ]),
          },
        ],
        notes: [
          users.definitions ? `Doğrulanmış net katkı: ${String((users.definitions as Record<string, unknown>).verified_net_contribution ?? '')}` : '',
          'Kullanıcı detaylarına erişim (görüşme çifti, kullanıcı detayı) denetim kaydına yazılır. Görüşme ses/görüntü/mesaj içeriği raporlanmaz.',
        ].filter(Boolean),
      };
    }

    if (kind === 'calls' || kind === 'user_pair_calls') {
      const extra: Record<string, unknown> = {};
      if (kind === 'user_pair_calls') {
        const a = pairA.trim();
        const b = pairB.trim();
        if (!UUID_RE.test(a) || !UUID_RE.test(b)) {
          throw new Error('İki kullanıcı arasındaki görüşmeler raporu için her iki kullanıcının da geçerli profil ID (UUID) değerleri girilmelidir.');
        }
        if (a === b) throw new Error('Aynı kullanıcı iki taraf olarak girilemez.');
        extra.user_a = a;
        extra.user_b = b;
      }
      const calls = await rpc<Rec>('finance_calls', { ...common, p_filters: filtersFor(extra), p_limit: ROW_LIMIT, p_offset: 0 });
      const rows = (calls.rows ?? []) as Rec[];
      const totals = (calls.totals ?? {}) as Rec;
      const pairNames: string[] = [];
      if (kind === 'user_pair_calls' && rows.length > 0) {
        const a = pairA.trim().toLowerCase();
        const b = pairB.trim().toLowerCase();
        const row = rows[0];
        const nameForA = String(row.caller_id).toLowerCase() === a ? row.caller_username : row.callee_id && String(row.callee_id).toLowerCase() === a ? row.callee_username : null;
        const nameForB = String(row.caller_id).toLowerCase() === b ? row.caller_username : row.callee_id && String(row.callee_id).toLowerCase() === b ? row.callee_username : null;
        if (nameForA) pairNames.push(`Kullanıcı A: @${nameForA}`);
        if (nameForB) pairNames.push(`Kullanıcı B: @${nameForB}`);
      }
      return {
        ...baseDoc,
        kind,
        title: kind === 'user_pair_calls' ? 'İki Kullanıcı Arasındaki Görüşmeler Raporu' : 'Görüşme Bazlı Finansal Rapor',
        subtitle: kind === 'user_pair_calls'
          ? `Seçili iki kullanıcı arasındaki tüm görüşmeler · A: ${pairA.trim()} · B: ${pairB.trim()}${pairNames.length ? ` (${pairNames.join(', ')})` : ''}`
          : 'Kim kiminle görüşmüş: taraflar, süre, coin, komisyonlar ve kazançlar',
        filtersSummary: `${filtersSummary()}${kind === 'user_pair_calls' ? ` · Kullanıcı A: ${pairA.trim()} · Kullanıcı B: ${pairB.trim()}` : ''}`,
        summary: [
          { label: 'Görüşme sayısı', value: num(totals.call_count), hint: `${num(totals.answered_count)} cevaplanan` },
          { label: 'Toplam süre', value: duration(totals.total_duration_seconds), hint: `Faturalanan: ${duration(totals.total_billed_seconds)}` },
          { label: 'Tahsil edilen coin', value: num(totals.total_charged_coins), hint: `Hesaplanan: ${num(totals.total_computed_coins)} · eksik: ${num(totals.total_shortfall_coins)}` },
          { label: 'Brüt görüşme tutarı', value: money(totals.total_gross_minor), hint: `${num(totals.charged_call_count)} ücretlendirilen · ${num(totals.uncharged_answered_count)} ücretsiz cevaplanan` },
          { label: 'Platform komisyonu', value: money(totals.total_commission_minor), hint: `${num(totals.total_commission_coins)} coin` },
          { label: 'Üretici net kazancı', value: money(totals.total_creator_net_minor) },
          { label: 'Ajans komisyonu', value: money(totals.total_agency_commission_minor) },
        ],
        charts: [],
        tables: [
          {
            title: kind === 'user_pair_calls' ? 'İki kullanıcı arasındaki görüşme işlemleri' : 'Görüşme işlem listesi',
            note: Number(calls.total_count ?? 0) > ROW_LIMIT ? `Toplam ${num(calls.total_count)} görüşmeden ilk ${ROW_LIMIT} tanesi listelenmiştir.` : 'Yalnızca görüşme metadata’sı ve finansal hareketler gösterilir; ses, görüntü ve mesaj içerikleri raporlanmaz.',
            columns: [
              { label: 'Tarih / saat', width: 66 },
              { label: 'Arayan → Aranan', width: 86 },
              { label: 'Durum', width: 48 },
              { label: 'Süre', align: 'right', width: 36 },
              { label: 'Tahsil coin', align: 'right', width: 40 },
              { label: 'Hesap coin', align: 'right', width: 40 },
              { label: 'Brüt', align: 'right' },
              { label: 'Platform kom.', align: 'right' },
              { label: 'Üretici net', align: 'right' },
              { label: 'Ajans kom.', align: 'right' },
              { label: 'Ajans', width: 44 },
            ],
            rows: rows.map((r) => [
              dt(r.created_at),
              `@${r.caller_username ?? '—'} → @${r.callee_username ?? '—'}`,
              `${r.call_status ?? '—'}${r.end_reason ? ` / ${r.end_reason}` : ''}`,
              duration(r.duration_seconds),
              num(r.charged_coins),
              num(r.computed_coins),
              money(r.gross_minor, r.currency ?? 'USD'),
              money(r.commission_minor, r.currency ?? 'USD'),
              money(r.creator_net_minor, r.currency ?? 'USD'),
              money(r.agency_commission_minor, r.currency ?? 'USD'),
              String(r.agency_name ?? '—'),
            ]),
            totals: [
              'TOPLAM',
              `${num(totals.call_count)} görüşme`,
              '',
              duration(totals.total_duration_seconds),
              num(totals.total_charged_coins),
              num(totals.total_computed_coins),
              money(totals.total_gross_minor),
              money(totals.total_commission_minor),
              money(totals.total_creator_net_minor),
              money(totals.total_agency_commission_minor),
              '',
            ],
          },
        ],
        notes: [
          'Gizlilik: Görüşmelerin sesi, görüntüsü veya özel mesaj içerikleri finansal raporlamaya kaydedilmez; yalnızca metadata ve finansal hareketler listelenir.',
          String(calls.privacy_note ?? ''),
        ].filter(Boolean),
      };
    }

    if (kind === 'coin_purchases') {
      const p = await rpc<Rec>('finance_coin_purchases', { ...common, p_filters: filters, p_limit: ROW_LIMIT, p_offset: 0 });
      const rows = (p.rows ?? []) as Rec[];
      const totals = (p.totals ?? {}) as Rec;
      return {
        ...baseDoc,
        kind,
        title: 'Coin Satın Alma Raporu',
        subtitle: 'Gerçek para ile coin yükleme işlemleri — coin harcaması ile karıştırılmaz',
        summary: [
          { label: 'Başarılı ödeme tutarı (A)', value: money(totals.paid_amount_minor), hint: `${num(totals.paid_count)} başarılı / ${num(totals.payment_count)} toplam işlem` },
          { label: 'İade tutarı (B)', value: money(totals.refunds_minor), hint: `${num(totals.refunded_count)} iade · başarısız ${num(totals.failed_count)} · bekleyen ${num(totals.pending_count)}` },
          { label: 'Satılan coin', value: num(totals.paid_coins_total), hint: `Temel ${num(totals.paid_coins_base)} + bonus ${num(totals.paid_coins_bonus)}` },
          { label: 'Yüklenen coin', value: num(totals.credited_coins), hint: `${num(totals.payments_missing_coin_credit)} ödemede coin yüklemesi eksik` },
          { label: 'Gerçek kesinti (C)', value: money(totals.fees_known_minor), hint: `Tahmini: ${money(totals.fees_estimated_minor)} · eksik kayıt: ${num(totals.fees_missing_count)}` },
        ],
        charts: [],
        tables: [
          {
            title: 'Coin satın alma işlemleri',
            note: Number(p.total_count ?? 0) > ROW_LIMIT ? `Toplam ${num(p.total_count)} işlemden ilk ${ROW_LIMIT} tanesi listelenmiştir.` : undefined,
            columns: [
              { label: 'Tarih / saat', width: 64 },
              { label: 'Alıcı', width: 58 },
              { label: 'Ülke', width: 24 },
              { label: 'Paket', width: 52 },
              { label: 'Sağlayıcı', width: 40 },
              { label: 'Platform', width: 36 },
              { label: 'Durum', width: 42 },
              { label: 'Tutar', align: 'right' },
              { label: 'Coin (temel+bonus)', align: 'right' },
              { label: 'İade', align: 'right' },
              { label: 'Kesinti', align: 'right' },
              { label: 'Kesinti kaynağı', width: 40 },
            ],
            rows: rows.map((r) => [
              dt(r.created_at),
              pdfPersonCell(`@${r.username ?? '—'}`, r.avatar_url),
              String(r.country_code ?? '—'),
              String(r.package_name ?? r.package_code ?? '—'),
              String(r.provider ?? '—'),
              String(r.platform ?? '—'),
              String(r.payment_status ?? '—'),
              money(r.amount_minor, r.currency ?? 'USD'),
              `${num(r.base_coins)}+${num(r.bonus_coins)}=${num(r.total_coins)}`,
              money(r.refunds_minor, r.currency ?? 'USD'),
              r.fee_minor === null || r.fee_minor === undefined ? 'Eksik' : money(r.fee_minor, r.currency ?? 'USD'),
              String(r.fee_source ?? '—'),
            ]),
            totals: [
              'TOPLAM',
              `${num(totals.payment_count)} işlem`,
              '',
              '',
              '',
              '',
              '',
              money(totals.paid_amount_minor),
              num(totals.paid_coins_total),
              money(totals.refunds_minor),
              money(totals.fees_known_minor),
              '',
            ],
          },
        ],
        notes: [
          'Coin satın alma nakit geliri, aynı coinlerin sonradan harcanması ise ayrı bir tüketim geliri ölçüsüdür; bu raporda ikinci kez nakit gelir olarak sayılmaz.',
          String(p.privacy_note ?? ''),
        ].filter(Boolean),
      };
    }

    if (kind === 'coin_spending') {
      const s = await rpc<Rec>('finance_coin_spending', { ...common, p_filters: filters, p_limit: ROW_LIMIT, p_offset: 0 });
      const rows = (s.rows ?? []) as Rec[];
      const totals = (s.totals ?? {}) as Rec;
      const byType = (s.by_type ?? []) as Rec[];
      return {
        ...baseDoc,
        kind,
        title: 'Coin Harcama Raporu',
        subtitle: 'Görüşme, hediye, çerçeve ve özel fotoğraf coin harcamaları; platform/kullanıcı/ajans payları',
        summary: [
          { label: 'Harcama işlemi', value: num(totals.spend_count) },
          { label: 'Harcanan coin', value: num(totals.total_coins_spent), hint: `Görüşme ${num(totals.call_spend_coins)} · Hediye ${num(totals.gift_spend_coins)} · Çerçeve ${num(totals.frame_spend_coins)} · Fotoğraf ${num(totals.private_photo_spend_coins)}` },
          { label: 'Tüketim değeri', value: money(totals.total_value_minor) },
          { label: 'Platform komisyonu', value: money(totals.platform_commission_minor) },
          { label: 'Kullanıcı net kazancı', value: money(totals.creator_net_minor), hint: `Brüt: ${money(totals.creator_gross_minor)}` },
          { label: 'Ajans komisyonu', value: money(totals.agency_commission_minor) },
        ],
        charts: [],
        tables: [
          {
            title: 'Türe göre coin harcama dağılımı',
            columns: [
              { label: 'Harcama türü' },
              { label: 'İşlem', align: 'right' },
              { label: 'Coin', align: 'right' },
              { label: 'Değer', align: 'right' },
              { label: 'Platform komisyonu', align: 'right' },
              { label: 'Kullanıcı net', align: 'right' },
            ],
            rows: byType.map((r) => [
              String(r.spend_type ?? '—'),
              num(r.count),
              num(r.coins),
              money(r.value_minor),
              money(r.platform_commission_minor),
              money(r.creator_net_minor),
            ]),
          },
          {
            title: 'Coin harcama hareketleri',
            note: Number(s.total_count ?? 0) > ROW_LIMIT ? `Toplam ${num(s.total_count)} hareketten ilk ${ROW_LIMIT} tanesi listelenmiştir.` : undefined,
            columns: [
              { label: 'Zaman', width: 64 },
              { label: 'Tür', width: 52 },
              { label: 'Harcayan', width: 56 },
              { label: 'Kazanan', width: 56 },
              { label: 'Coin', align: 'right', width: 36 },
              { label: 'Değer', align: 'right' },
              { label: 'Platform kom.', align: 'right' },
              { label: 'Kazanan net', align: 'right' },
              { label: 'Ajans kom.', align: 'right' },
              { label: 'Ajans', width: 44 },
              { label: 'Durum', width: 42 },
            ],
            rows: rows.map((r) => [
              dt(r.occurred_at),
              String(r.spend_type ?? '—'),
              `@${r.spender_username ?? '—'}`,
              r.earner_username ? `@${r.earner_username}` : '—',
              num(r.coin_amount),
              money(r.coins_value_minor),
              money(r.platform_commission_minor),
              money(r.earner_net_minor),
              money(r.agency_commission_minor),
              String(r.agency_name ?? '—'),
              String(r.spend_status ?? '—'),
            ]),
            totals: [
              'TOPLAM',
              `${num(totals.spend_count)} işlem`,
              '',
              '',
              num(totals.total_coins_spent),
              money(totals.total_value_minor),
              money(totals.platform_commission_minor),
              money(totals.creator_net_minor),
              money(totals.agency_commission_minor),
              '',
              '',
            ],
          },
        ],
        notes: [
          'Bu tutarlar coin tüketim değeridir; coin satın alma nakit geliriyle toplanmaz.',
          String(s.note ?? ''),
        ].filter(Boolean),
      };
    }

    if (kind === 'agency_commissions') {
      const a = await rpc<Rec>('finance_agencies', { ...common, p_filters: filters, p_limit: ROW_LIMIT, p_offset: 0 });
      const rows = (a.rows ?? []) as Rec[];
      const totals = (a.totals ?? {}) as Rec;
      return {
        ...baseDoc,
        kind,
        title: 'Ajans Komisyon Raporu',
        subtitle: 'Ajans bazında tahakkuk eden, bekleyen, ödenen ve iptal edilen komisyonlar',
        summary: [
          { label: 'Ajans sayısı', value: num(totals.agency_count), hint: `${num(totals.active_members)} aktif / ${num(totals.total_members)} toplam üye` },
          { label: 'Tahakkuk eden komisyon', value: money(totals.accrued_commission_minor) },
          { label: 'Bekleyen komisyon', value: money(totals.pending_commission_minor) },
          { label: 'Ödenen komisyon', value: money(totals.paid_commission_minor) },
          { label: 'İptal edilen komisyon', value: money(totals.reversed_commission_minor) },
          { label: 'Ödenen payout', value: money(totals.paid_payouts_minor), hint: `Bekleyen: ${money(totals.pending_payouts_minor)}` },
          { label: 'Cüzdan kullanılabilir', value: money(totals.wallet_available_minor) },
        ],
        charts: [],
        tables: [
          {
            title: 'Ajans gelir ve performans tablosu',
            note: Number(a.total_count ?? 0) > ROW_LIMIT ? `Toplam ${num(a.total_count)} ajandan ilk ${ROW_LIMIT} tanesi listelenmiştir.` : undefined,
            columns: [
              { label: 'Ajans', width: 72 },
              { label: 'Durum', width: 38 },
              { label: 'Ülke', width: 26 },
              { label: 'Seviye', width: 34 },
              { label: 'Aktif üye', align: 'right', width: 34 },
              { label: 'Toplam üye', align: 'right', width: 36 },
              { label: 'Defter brüt', align: 'right' },
              { label: 'Uygun taban', align: 'right' },
              { label: 'Tahakkuk', align: 'right' },
              { label: 'Bekleyen', align: 'right' },
              { label: 'Ödenen', align: 'right' },
              { label: 'İptal', align: 'right' },
              { label: 'Ödenen payout', align: 'right' },
              { label: 'Bekleyen payout', align: 'right' },
              { label: 'Cüzdan kullanılabilir', align: 'right' },
            ],
            rows: rows.map((r) => [
              String(r.name ?? '—'),
              String(r.status ?? '—'),
              String(r.country_code ?? '—'),
              String(r.agency_level ?? '—'),
              num(r.active_members),
              num(r.total_members),
              money(r.ledger_gross_minor),
              money(r.eligible_base_minor),
              money(r.accrued_commission_minor),
              money(r.pending_commission_minor),
              money(r.paid_commission_minor),
              money(r.reversed_commission_minor),
              money(r.paid_payouts_minor),
              money(r.pending_payouts_minor),
              money(r.wallet_available_minor),
            ]),
            totals: [
              'TOPLAM',
              `${num(totals.agency_count)} ajans`,
              '',
              '',
              num(totals.active_members),
              num(totals.total_members),
              '',
              '',
              money(totals.accrued_commission_minor),
              money(totals.pending_commission_minor),
              money(totals.paid_commission_minor),
              money(totals.reversed_commission_minor),
              money(totals.paid_payouts_minor),
              money(totals.pending_payouts_minor),
              money(totals.wallet_available_minor),
            ],
          },
        ],
        notes: [
          a.definitions ? Object.entries(a.definitions as Record<string, unknown>).map(([k, v]) => `${k}: ${String(v)}`).join(' · ') : '',
          'Ajanslar yalnızca kendi yetkileri kapsamındaki gelirlerini görebilir.',
        ].filter(Boolean),
      };
    }

    if (kind === 'refunds_payments') {
      const r = await rpc<Rec>('finance_refunds', { ...common, p_filters: filters, p_limit: ROW_LIMIT, p_offset: 0 });
      const rows = (r.rows ?? []) as Rec[];
      const totals = (r.totals ?? {}) as Rec;
      const ps = (r.payments_summary ?? {}) as Rec;
      return {
        ...baseDoc,
        kind,
        title: 'İade ve Ödeme Raporu',
        subtitle: 'İadeler, başarılı/başarısız/bekleyen ödemeler ve iade edilmiş ödemeler',
        summary: [
          { label: 'İade sayısı', value: num(totals.refund_count), hint: `Tam ${num(totals.full_refund_count)} · kısmi ${num(totals.partial_refund_count)}` },
          { label: 'İade tutarı (B)', value: money(totals.refunds_minor), hint: `${num(totals.refunded_payments_count)} ödeme iade edildi` },
          { label: 'Başarılı ödemeler (A)', value: money(ps.paid_minor), hint: `${num(ps.paid_count)} ödeme` },
          { label: 'Başarısız ödemeler', value: money(ps.failed_minor), hint: `${num(ps.failed_count)} işlem` },
          { label: 'Bekleyen ödemeler', value: money(ps.pending_minor), hint: `${num(ps.pending_count)} işlem` },
          { label: 'İade edilmiş ödemeler', value: money(ps.refunded_payment_minor), hint: `${num(ps.refunded_payment_count)} ödeme` },
        ],
        charts: [],
        tables: [
          {
            title: 'İade kayıtları',
            note: Number(r.total_count ?? 0) > ROW_LIMIT ? `Toplam ${num(r.total_count)} iadeden ilk ${ROW_LIMIT} tanesi listelenmiştir.` : undefined,
            columns: [
              { label: 'İade zamanı', width: 64 },
              { label: 'Kullanıcı', width: 60 },
              { label: 'Ülke', width: 24 },
              { label: 'Paket', width: 56 },
              { label: 'Sağlayıcı', width: 40 },
              { label: 'Platform', width: 36 },
              { label: 'Ödeme tutarı', align: 'right' },
              { label: 'İade tutarı', align: 'right' },
              { label: 'İade türü', width: 38 },
              { label: 'Ödeme durumu', width: 46 },
              { label: 'Sağlayıcı iade ID', width: 70 },
            ],
            rows: rows.map((rr) => [
              dt(rr.refunded_at),
              `@${rr.username ?? '—'}`,
              String(rr.country_code ?? '—'),
              String(rr.package_name ?? rr.package_code ?? '—'),
              String(rr.provider ?? '—'),
              String(rr.platform ?? '—'),
              money(rr.payment_amount_minor, rr.currency ?? 'USD'),
              money(rr.refund_amount_minor, rr.currency ?? 'USD'),
              rr.refund_type === 'full' ? 'Tam' : rr.refund_type === 'partial' ? 'Kısmi' : String(rr.refund_type ?? '—'),
              String(rr.payment_status ?? '—'),
              String(rr.provider_refund_id ?? '—'),
            ]),
            totals: [
              'TOPLAM',
              `${num(totals.refund_count)} iade`,
              '',
              '',
              '',
              '',
              money(ps.paid_minor),
              money(totals.refunds_minor),
              '',
              '',
              '',
            ],
          },
        ],
        notes: [
          'İadeler brüt gelirden düşülür (B bileşeni) ve ayrı hareket olarak izlenir; geçmiş kayıtlar değiştirilmez.',
          String(r.note ?? ''),
        ].filter(Boolean),
      };
    }

    // platform_net
    const [ov, series, daily] = await Promise.all([
      rpc<Rec>('finance_control_overview', { ...common, p_filters: filters }),
      rpc<Rec>('finance_income_series', { ...common, p_granularity: autoGranularity(from, to), p_filters: filters }),
      rpc<Rec>('finance_daily_report', { ...common, p_filters: filters }),
    ]);
    const breakdown = (ov.breakdown ?? {}) as Rec;
    const buckets = (series.buckets ?? []) as Rec[];
    const dailyRows = (daily.rows ?? []) as Rec[];
    const dailyTotals = (daily.totals ?? {}) as Rec;
    const missingCost = breakdown.net_payment_revenue_minor === null || breakdown.net_payment_revenue_minor === undefined
      || breakdown.platform_net_earnings_minor === null || breakdown.platform_net_earnings_minor === undefined;
    const gran = autoGranularity(from, to);
    return {
      ...baseDoc,
      kind,
      title: 'Platform Net Kazanç Raporu',
      subtitle: 'Gerçekleşmiş gelir tanımları (A–G), maliyet uyarıları ve dönemsel net kazanç',
      summary: [
        { label: 'A · Brüt ödeme geliri', value: money(breakdown.gross_payments_minor), hint: `${num(breakdown.paid_payment_count)} başarılı ödeme` },
        { label: 'B · İade ve iptaller', value: money(breakdown.refunds_minor), hint: `${num(breakdown.refund_count)} iade kaydı` },
        { label: 'C · Ödeme maliyetleri', value: money(Number(breakdown.fees_known_minor ?? 0) + Number(breakdown.fees_estimated_minor ?? 0)), hint: `Gerçek ${money(breakdown.fees_known_minor)} + tahmini ${money(breakdown.fees_estimated_minor)} · eksik kayıt: ${num(breakdown.fees_missing_count)}` },
        { label: 'D · Net ödeme geliri (A−B−C)', value: moneyOrMissing(breakdown.net_payment_revenue_minor), hint: `Tahmini: ${money(breakdown.estimated_net_payment_revenue_minor)}` },
        { label: 'E · Görüşme platform komisyonu', value: money(breakdown.call_commission_minor), hint: `${num(breakdown.call_commission_count)} tahakkuk` },
        { label: 'F · Ajans komisyonu', value: money(breakdown.agency_commission_minor), hint: `${num(breakdown.agency_commission_count)} kayıt` },
        { label: 'Platform coin tüketim geliri', value: money(breakdown.platform_coin_revenue_minor), hint: `Abonelik: ${money(breakdown.subscription_revenue_minor)}` },
        { label: 'G · Platform net kazancı', value: moneyOrMissing(breakdown.platform_net_earnings_minor), hint: `Tahmini: ${money(breakdown.estimated_platform_net_earnings_minor)} · Durum: ${String(breakdown.platform_net_status ?? '—')}` },
        { label: 'Bekleyen kullanıcı kazançları', value: money((ov.pending_review ?? {}).pending_creator_earnings_minor), hint: `${num((ov.pending_review ?? {}).pending_creator_earnings_count)} kazanç kaydı · platform geliri değil, kullanıcı yükümlülüğü` },
      ],
      charts: [
        {
          title: `Platform coin tüketim geliri (${gran === 'day' ? 'günlük' : gran === 'week' ? 'haftalık' : 'aylık'})`,
          points: buckets.map((b) => ({ label: String(b.short_label ?? b.label ?? b.bucket), value: Number(b.platform_coin_revenue_minor ?? 0), meta: `Ajans kom.: ${money(b.agency_commission_minor)}` })),
          formatValue: (v) => money(v),
        },
        {
          title: `Platform net kazancı — gerçekleşmiş (${gran === 'day' ? 'günlük' : gran === 'week' ? 'haftalık' : 'aylık'})`,
          points: buckets.map((b) => ({ label: String(b.short_label ?? b.label ?? b.bucket), value: Number(b.platform_net_earnings_minor ?? 0), meta: `Tahmini: ${money(b.estimated_platform_net_earnings_minor)}` })),
          formatValue: (v) => money(v),
          note: missingCost ? 'Eksik maliyet bilgisi var; net kazanç gerçekleşmiş olarak kabul edilmemelidir, yalnızca mevcut kesinleşmiş değerler gösterilir.' : undefined,
        },
      ],
      tables: [
        {
          title: 'A–G gerçekleşmiş gelir tablosu',
          columns: [
            { label: 'Bileşen', width: 130 },
            { label: 'Tutar', align: 'right', width: 85 },
            { label: 'Açıklama / durum' },
          ],
          rows: [
            ['A · Brüt ödeme geliri', money(breakdown.gross_payments_minor), `${num(breakdown.paid_payment_count)} başarılı ödeme`],
            ['B · İade ve iptaller', money(breakdown.refunds_minor), `${num(breakdown.refund_count)} iade kaydı`],
            ['C · Ödeme maliyetleri', money(Number(breakdown.fees_known_minor ?? 0) + Number(breakdown.fees_estimated_minor ?? 0)), `Gerçek ${money(breakdown.fees_known_minor)} + tahmini ${money(breakdown.fees_estimated_minor)} · eksik kayıt: ${num(breakdown.fees_missing_count)}`],
            ['D · Net ödeme geliri (A−B−C)', moneyOrMissing(breakdown.net_payment_revenue_minor), `Tahmini: ${money(breakdown.estimated_net_payment_revenue_minor)}`],
            ['E · Görüşme platform komisyonu', money(breakdown.call_commission_minor), `${num(breakdown.call_commission_count)} tahakkuk`],
            ['F · Ajans komisyonu', money(breakdown.agency_commission_minor), `${num(breakdown.agency_commission_count)} kayıt`],
            ['Platform coin tüketim geliri', money(breakdown.platform_coin_revenue_minor), 'Görüşme komisyonu + hediye/çerçeve/fotoğraf payı'],
            ['VIP abonelik geliri', money(breakdown.subscription_revenue_minor), 'Abonelik gerçekleşmiş gelir'],
            ['G · Platform net kazancı', moneyOrMissing(breakdown.platform_net_earnings_minor), `Tahmini: ${money(breakdown.estimated_platform_net_earnings_minor)} · Durum: ${String(breakdown.platform_net_status ?? '—')}`],
          ],
        },
        {
          title: 'Günlük kalem dökümü',
          note: dailyRows.length > ROW_LIMIT ? `Toplam ${dailyRows.length} gün; ilk ${ROW_LIMIT} gün listelenmiştir.` : undefined,
          columns: [
            { label: 'Tarih', width: 54 },
            { label: 'Brüt ödeme', align: 'right' },
            { label: 'İade', align: 'right' },
            { label: 'Kesinti', align: 'right' },
            { label: 'Net ödeme geliri', align: 'right' },
            { label: 'Görüşme kom.', align: 'right' },
            { label: 'Tüketim geliri', align: 'right' },
            { label: 'Ajans kom.', align: 'right' },
            { label: 'Platform net kaz.', align: 'right' },
          ],
          rows: dailyRows.slice(0, ROW_LIMIT).map((r) => [
            String(r.date),
            money(r.gross_payments_minor),
            money(r.refunds_minor),
            money(Number(r.fees_known_minor ?? 0) + Number(r.fees_estimated_minor ?? 0)),
            moneyOrMissing(r.net_payment_revenue_minor),
            money(r.call_commission_minor),
            money(r.platform_coin_revenue_minor),
            money(r.agency_commission_minor),
            moneyOrMissing(r.platform_net_earnings_minor),
          ]),
          totals: [
            'TOPLAM',
            money(Number(dailyTotals.gross_payments_minor ?? 0)),
            money(Number(dailyTotals.refunds_minor ?? 0)),
            money(Number(dailyTotals.fees_known_minor ?? 0) + Number(dailyTotals.fees_estimated_minor ?? 0)),
            moneyOrMissing(dailyTotals.net_payment_revenue_minor),
            money(Number(dailyTotals.call_commission_minor ?? 0)),
            money(Number(dailyTotals.platform_coin_revenue_minor ?? 0)),
            money(Number(dailyTotals.agency_commission_minor ?? 0)),
            moneyOrMissing(dailyTotals.platform_net_earnings_minor),
          ],
        },
      ],
      notes: [
        missingCost ? 'UYARI: Eksik maliyet bilgisi — net ödeme geliri ve/veya platform net kazancı gerçekleşmiş net kazanç olarak gösterilmiyor; yalnızca tahmini değer ayrıca sunuluyor.' : 'Tüm maliyet verileri gerçek kayıtlarla mevcut; net kazanç gerçekleşmiş olarak hesaplandı.',
        'Coin satın alma nakdi ile aynı coinin harcanması iki ayrı nakit geliri olarak toplanmaz.',
        'Bekleyen/tahmini tutarlar gerçekleşmiş net kazanç olarak sunulmaz. Mevcut coin ekonomisi ve komisyon oranları değiştirilmez.',
        ov.definitions ? Object.entries(ov.definitions as Record<string, unknown>).map(([k, v]) => `${k}: ${String(v)}`).join(' · ') : '',
      ].filter(Boolean),
    };
  };

  const archivePdf = async (doc: FinanceReportDoc, blob: Blob, filename: string): Promise<{ archiveId?: string; archiveError?: string }> => {
    try {
      const base64 = await blobToBase64(blob);
      const saved = await rpc<Rec>('finance_save_report', {
        p_report_kind: selectedKind.archiveKind,
        p_title: doc.title,
        p_format: 'pdf',
        p_from_date: state.from,
        p_to_date: state.to,
        p_timezone: state.timezone,
        p_parameters: {
          report_selector: kind,
          hour_from: hFrom,
          hour_to: hTo,
          filters: filtersFor(),
          pair_a: kind === 'user_pair_calls' ? pairA.trim() : null,
          pair_b: kind === 'user_pair_calls' ? pairB.trim() : null,
          admin_name: adminName,
        },
        p_summary: { cards: doc.summary.slice(0, 8) },
        p_filename: filename,
        p_content_base64: base64,
      });
      return { archiveId: saved.report?.id ? String(saved.report.id) : undefined };
    } catch (err) {
      return { archiveError: err instanceof Error ? err.message : String(err) };
    }
  };

  const handlePdf = async () => {
    setBusy('pdf');
    setError(null);
    setMessage(null);
    try {
      const doc = await gather();
      const blob = await buildFinancePdfBlob(doc);
      const filename = reportFilename(doc, 'pdf');
      const archived = await archivePdf(doc, blob, filename);
      setResult({ blob, filename, doc, ...archived });
      archive.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  const handleSpreadsheet = async (format: 'csv' | 'xlsx') => {
    setBusy(format);
    setError(null);
    setMessage(null);
    try {
      const doc = await gather();
      const table: PdfTable | undefined = doc.tables[0];
      if (!table) throw new Error('Bu rapor için dışa aktarılabilir tablo bulunamadı.');
      const headers = table.columns.map((c) => c.label);
      const dataRows: (string | number | null | undefined)[][] = table.rows.map((r) =>
        r.map((cell) => pdfCellText(cell)),
      );
      if (table.totals) dataRows.push(table.totals.map((cell) => pdfCellText(cell)));
      let bytes: Uint8Array;
      let mime: string;
      if (format === 'csv') {
        bytes = buildCsvBytes(headers, dataRows);
        mime = 'text/csv;charset=utf-8';
      } else {
        bytes = buildXlsx([headers, ...dataRows.map((r) => r.map((v) => (v === null || v === undefined ? '' : v)))], table.title.slice(0, 30) || 'Rapor');
        mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      }
      const blob = bytesToBlob(bytes, mime);
      const filename = reportFilename(doc, format);
      // Arşive kaydet (format csv/xlsx destekli)
      try {
        const base64 = await blobToBase64(blob);
        await rpc<Rec>('finance_save_report', {
          p_report_kind: selectedKind.archiveKind,
          p_title: doc.title,
          p_format: format,
          p_from_date: state.from,
          p_to_date: state.to,
          p_timezone: state.timezone,
          p_parameters: { report_selector: kind, table: table.title, admin_name: adminName },
          p_summary: { cards: doc.summary.slice(0, 8) },
          p_filename: filename,
          p_content_base64: base64,
        });
      } catch {
        // arşivleme başarısız olsa bile indirme çalışır
      }
      downloadBlob(blob, filename);
      logFinanceAction(format === 'csv' ? 'export_csv' : 'export_xlsx', 'finance_center', null, { filename, report: kind, rows: table.rows.length });
      setMessage(`${format === 'csv' ? 'CSV' : 'Excel'} dosyası indirildi: ${filename}`);
      archive.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  const logReportAction = (action: 'download_report' | 'print_report' | 'share_report', entityId: string | null, details: Record<string, unknown>) => {
    logFinanceAction(action, 'finance_report', entityId, details);
  };

  const handleResultDownload = () => {
    if (!result) return;
    downloadBlob(result.blob, result.filename);
    logReportAction('download_report', result.archiveId ?? null, { filename: result.filename, report: kind, source: 'generated' });
    setMessage(`PDF indirildi: ${result.filename}`);
  };

  const handleResultPrint = () => {
    if (!result) return;
    printPdfBlob(result.blob);
    logReportAction('print_report', result.archiveId ?? null, { filename: result.filename, report: kind, source: 'generated' });
    setMessage('Yazdırma penceresi açıldı.');
  };

  const handleResultShare = async () => {
    if (!result) return;
    const outcome = await shareFile(result.blob, result.filename, result.doc.title, `${result.doc.title} · ${state.from} – ${state.to}`);
    if (outcome === 'cancelled') return;
    logReportAction('share_report', result.archiveId ?? null, { filename: result.filename, report: kind, method: outcome === 'shared' ? 'native_file_share' : 'download_fallback' });
    setMessage(
      outcome === 'shared'
        ? 'PDF dosyası paylaşım ekranına aktarıldı. WhatsApp yüklüyse listede görünür.'
        : 'Tarayıcı dosya paylaşımını desteklemediği için PDF indirildi; dosyayı WhatsApp’tan ek olarak gönderebilirsiniz.',
    );
  };

  const loadArchivedBlob = async (reportRow: Rec): Promise<{ blob: Blob; filename: string }> => {
    const res = await rpc<Rec>('finance_get_report', { p_id: reportRow.id });
    const base64 = String(res.content_base64 ?? '');
    const bytes = base64ToBytes(base64);
    const format = String(res.report?.format ?? reportRow.format ?? 'pdf');
    const blob = bytesToBlob(bytes, mimeForFormat(format));
    const filename = String(res.report?.filename ?? reportRow.filename ?? `sigo-rapor.${format}`);
    return { blob, filename };
  };

  const handleArchiveAction = async (row: Rec, action: 'download' | 'print' | 'share') => {
    const id = String(row.id);
    setArchiveBusyId(`${id}-${action}`);
    setError(null);
    setMessage(null);
    try {
      if (action === 'print' && String(row.format) !== 'pdf') {
        throw new Error('Yalnızca PDF formatındaki raporlar yazdırılabilir.');
      }
      const { blob, filename } = await loadArchivedBlob(row);
      if (action === 'download') {
        downloadBlob(blob, filename);
        setMessage(`Arşivden indirildi: ${filename}`);
      } else if (action === 'print') {
        printPdfBlob(blob);
        logReportAction('print_report', id, { filename, report_kind: row.report_kind, source: 'archive' });
        setMessage('Yazdırma penceresi açıldı.');
      } else {
        const outcome = await shareFile(blob, filename, String(row.title ?? 'SigoChat Finansal Rapor'), `${row.title ?? ''} · ${row.from_date ?? ''} – ${row.to_date ?? ''}`);
        if (outcome === 'cancelled') {
          setMessage('Paylaşım iptal edildi.');
        } else {
          logReportAction('share_report', id, { filename, report_kind: row.report_kind, method: outcome === 'shared' ? 'native_file_share' : 'download_fallback', source: 'archive' });
          setMessage(
            outcome === 'shared'
              ? 'PDF dosyası paylaşım ekranına aktarıldı. WhatsApp yüklüyse listede görünür.'
              : 'Tarayıcı dosya paylaşımını desteklemediği için PDF indirildi; dosyayı WhatsApp’tan ek olarak gönderebilirsiniz.',
          );
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setArchiveBusyId(null);
    }
  };

  const archiveRows = (archive.data?.rows ?? []) as Rec[];

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <Note tone="info" icon="info" title="Gerçek PDF raporları · WhatsApp’a dosya olarak paylaşım">
        Raporlar gerçek, indirilebilir ve yazdırılabilir PDF belgesi olarak üretilir (logo, başlık, oluşturma tarihi, aralık, saat dilimi, özet kartları, grafikler, detay tabloları, toplamlar, sayfa numaraları ve oluşturan admin adı ile). Paylaşımda yönlendirme linki değil, gerçek PDF dosyası paylaşım ekranına aktarılır; desteklenen tarayıcılarda dosya olarak paylaşılır, desteklenmiyorsa dosya indirilir. Oluşturulan tüm raporlar arşive kaydedilir ve denetim kaydına yazılır.
      </Note>

      {!canExport && (
        <Note tone="warning" icon="lock" title="Dışa aktarma yetkisi gerekli">
          Rapor oluşturmak, indirmek, yazdırmak veya paylaşmak için <strong>finance.center.export</strong> yetkisi gerekir. Arşiv listesini görüntüleyebilirsiniz; indirme/paylaşma için yetkili bir yöneticiye başvurun.
        </Note>
      )}

      <Card title="PDF raporu oluştur" subtitle={`Rapor aralığı: ${state.from} – ${state.to} · Saat dilimi: ${state.timezone} · Oluşturan admin: ${adminName}`}>
        <div style={{ display: 'grid', gap: 12 }}>
          <div className="row wrap gap" style={{ alignItems: 'flex-end' }}>
            <label className="inline-field" style={{ flex: 1, minWidth: 280 }}>
              <span>Rapor türü ({REPORT_KINDS.length})</span>
              <select value={kind} onChange={(e) => { setKind(e.target.value); setResult(null); setError(null); setMessage(null); }}>
                {REPORT_KINDS.map((k) => (
                  <option key={k.id} value={k.id}>{k.label}</option>
                ))}
              </select>
            </label>
            <button className="btn small primary" disabled={!canExport || busy !== null} onClick={() => void handlePdf()}>
              {busy === 'pdf' ? 'PDF oluşturuluyor…' : 'PDF oluştur (arşivle)'}
            </button>
            <ActionMenu
              label={busy === 'csv' || busy === 'xlsx' ? 'Hazırlanıyor…' : 'Tablo olarak indir'}
              disabled={!canExport || busy !== null}
              items={[
                { id: 'csv', label: 'CSV', icon: 'download', onSelect: () => void handleSpreadsheet('csv') },
                { id: 'xlsx', label: 'Excel', icon: 'download', onSelect: () => void handleSpreadsheet('xlsx') },
              ]}
            />
          </div>
          <div className="muted" style={{ fontSize: 12 }}>{selectedKind.description}</div>
          {kind === 'user_pair_calls' && (
            <div style={{ display: 'grid', gap: 6 }}>
              <div className="row wrap gap" style={{ alignItems: 'flex-end' }}>
                <label className="inline-field">
                  <span>Kullanıcı A (profil ID)</span>
                  <input value={pairA} onChange={(e) => setPairA(e.target.value)} placeholder="uuid" style={{ minWidth: 270 }} />
                </label>
                <label className="inline-field">
                  <span>Kullanıcı B (profil ID)</span>
                  <input value={pairB} onChange={(e) => setPairB(e.target.value)} placeholder="uuid" style={{ minWidth: 270 }} />
                </label>
              </div>
              <div className="muted" style={{ fontSize: 11.5 }}>
                İki kullanıcı ID’si girilmelidir; rapor yalnızca bu iki kullanıcı arasındaki görüşmeleri (metadata + finansal hareketler) listeler. Erişim denetim kaydına yazılır.
              </div>
            </div>
          )}
          {error && <div className="alert danger">{error}</div>}
          {message && <div className="alert">{message}</div>}
          {selectedKind && (
            <div className="muted" style={{ fontSize: 11.5 }}>
              {filtersSummary()}
            </div>
          )}
        </div>
      </Card>

      {result && (
        <Card title="Oluşturulan rapor hazır" subtitle={`${result.doc.title} · ${result.doc.fromDate} – ${result.doc.toDate} · ${result.doc.timezone}`}>
          <div style={{ display: 'grid', gap: 12 }}>
            <Tiles
              items={[
                { label: 'Dosya adı', value: <span style={{ fontSize: 13, wordBreak: 'break-all' }}>{result.filename}</span>, tone: 'accent' },
                { label: 'Dosya boyutu', value: formatBytes(result.blob.size), hint: `Oluşturuldu: ${result.doc.generatedAt}` },
                { label: 'Arşiv kaydı', value: result.archiveId ? `#${String(result.archiveId).slice(0, 8)}` : 'Kaydedilemedi', hint: result.archiveError ?? (result.archiveId ? 'Rapor arşivine kaydedildi ve generate_report denetim kaydı oluşturuldu.' : 'Arşivleme hatası') },
                { label: 'Oluşturan admin', value: result.doc.adminName, hint: `Sayfa sayısı PDF içinde numaralandırılmıştır` },
              ]}
            />
            <div className="row wrap gap">
              <button className="btn small primary" onClick={handleResultDownload}>PDF indir</button>
              <button className="btn small" onClick={handleResultPrint}>Yazdır</button>
              <button className="btn small" onClick={() => void handleResultShare()}>WhatsApp / Diğer uygulamalar ile paylaş</button>
            </div>
            <div className="muted" style={{ fontSize: 11.5 }}>
              Paylaş butonu gerçek PDF dosyasını işletim sisteminin paylaşım ekranına aktarır (dosya paylaşımı destekleniyorsa). Bağlantı gönderilmez.
            </div>
          </div>
        </Card>
      )}

      <Card
        title="Rapor arşivi"
        subtitle="Oluşturulan raporlar tarih, tür ve formatta arşivlenir; yetkili adminler yeniden indirebilir, yazdırabilir veya paylaşabilir. Her indirme/yazdırma/paylaşım denetim kaydına yazılır."
        actions={
          <div className="row wrap gap" style={{ alignItems: 'center' }}>
            <label className="inline-field">
              <span>Rapor türü</span>
              <select value={archiveKind} onChange={(e) => setArchiveKind(e.target.value)}>
                <option value="">Tümü</option>
                {ARCHIVE_KINDS.map((k) => (
                  <option key={k.id} value={k.id}>{k.label}</option>
                ))}
              </select>
            </label>
            <button className="btn small" onClick={() => archive.reload()}>Yenile</button>
          </div>
        }
      >
        {archive.loading && !archive.data && <Loading label="Rapor arşivi yükleniyor…" />}
        {archive.error && <ErrorBox error={archive.error} onRetry={archive.reload} />}
        {archive.data && (
          <div style={{ display: 'grid', gap: 12 }}>
            <DataTable
              rows={archiveRows}
              rowKey={(r) => String(r.id)}
              maxHeight={560}
              emptyTitle="Arşivde rapor yok"
              emptyHint="Yukarıdan bir rapor oluşturduğunuzda otomatik olarak burada listelenir."
              columns={[
                { key: 'created', label: 'Oluşturma', render: (r) => <div><strong style={{ fontSize: 12 }}>{dt(r.created_at ?? r.generated_at)}</strong><div className="muted" style={{ fontSize: 10.5 }}>#{String(r.id).slice(0, 8)}</div></div> },
                {
                  key: 'report',
                  label: 'Rapor',
                  render: (r) => (
                    <div>
                      <strong style={{ fontSize: 12 }}>{r.title}</strong>
                      <div className="muted" style={{ fontSize: 10.5 }}>{ARCHIVE_KINDS.find((k) => k.id === r.report_kind)?.label ?? r.report_kind}</div>
                    </div>
                  ),
                },
                { key: 'format', label: 'Format', render: (r) => <StatusBadge status="info" label={String(r.format ?? '—').toUpperCase()} /> },
                { key: 'range', label: 'Aralık / saat dilimi', render: (r) => <span style={{ fontSize: 11.5 }}>{r.from_date} – {r.to_date}<div className="muted" style={{ fontSize: 10.5 }}>{r.timezone}</div></span> },
                { key: 'size', label: 'Boyut', align: 'right', render: (r) => formatBytes(r.size_bytes) },
                { key: 'by', label: 'Oluşturan admin', render: (r) => <span style={{ fontSize: 11.5 }}>{r.created_by_name ?? '—'}<div className="muted" style={{ fontSize: 10.5 }}>{r.created_by_role ?? ''}</div></span> },
                { key: 'file', label: 'Dosya', render: (r) => <span className="muted" style={{ fontSize: 10.5, wordBreak: 'break-all' }}>{r.filename}<div>sha256: {String(r.sha256 ?? '').slice(0, 12)}…</div></span> },
                {
                  key: 'actions',
                  label: 'İşlemler',
                  render: (r) => {
                    const id = String(r.id);
                    const isPdf = String(r.format) === 'pdf';
                    const disabled = !canExport || archiveBusyId !== null;
                    return (
                      <div className="row-actions">
                        <IconButton
                          icon="download"
                          size="sm"
                          tone="outline"
                          disabled={disabled}
                          label={archiveBusyId === `${id}-download` ? 'İndiriliyor…' : 'İndir'}
                          onClick={() => void handleArchiveAction(r, 'download')}
                        />
                        {isPdf && (
                          <>
                            <IconButton
                              icon="print"
                              size="sm"
                              tone="outline"
                              disabled={disabled}
                              label={archiveBusyId === `${id}-print` ? 'Yazdırılıyor…' : 'Yazdır'}
                              onClick={() => void handleArchiveAction(r, 'print')}
                            />
                            <IconButton
                              icon="share"
                              size="sm"
                              tone="outline"
                              disabled={disabled}
                              label={archiveBusyId === `${id}-share` ? 'Paylaşılıyor…' : 'Paylaş'}
                              onClick={() => void handleArchiveAction(r, 'share')}
                            />
                          </>
                        )}
                      </div>
                    );
                  },
                },
              ]}
            />
            <Pager total={Number(archive.data.total_count ?? 0)} limit={25} offset={archiveOffset} onChange={setArchiveOffset} />
            <div className="muted" style={{ fontSize: 11.5 }}>{archive.data.note}</div>
          </div>
        )}
      </Card>
    </div>
  );
}
