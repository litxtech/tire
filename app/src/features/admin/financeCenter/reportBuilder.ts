import { fmtCoins, fmtDateTime, fmtMoney, fmtNumber } from '@/features/admin/format';
import { fcRpc, type Rec } from './api';
import { buildFilters, filterSummaryText, hourValue, type FinanceFiltersState } from './filters';
import { pdfPersonCell, type MobileReportDoc, type PdfChart, type PdfSummaryCard, type PdfTable } from './pdf';

export const MOBILE_REPORT_KINDS: { key: string; label: string; archiveKind: string; description: string }[] = [
  { key: 'overview', label: 'Genel platform geliri', archiveKind: 'overview', description: '15 temel finans kartı, gelir kaynakları, ülke ve platform dağılımı.' },
  { key: 'daily', label: 'Günlük gelir', archiveKind: 'daily', description: 'Gün gün coin satışı, görüşme komisyonu, diğer gelir, iade/kesinti ve net kazanç.' },
  { key: 'monthly', label: 'Aylık gelir', archiveKind: 'monthly', description: 'Aylık toplam gelir serisi ve tablo.' },
  { key: 'yearly', label: 'Yıllık gelir', archiveKind: 'yearly', description: 'Yıllık toplam gelir serisi ve tablo.' },
  { key: 'user', label: 'Kullanıcı bazlı', archiveKind: 'user', description: 'Doğrulanmış net katkı sıralı kullanıcı finans tablosu.' },
  { key: 'calls', label: 'Görüşme bazlı', archiveKind: 'calls', description: 'Görüşme kimliği, taraflar, süre ve finansal sonuç (ses/görüntü verisi içermez).' },
  { key: 'user_pair_calls', label: 'İki kullanıcı görüşmeleri', archiveKind: 'user_pair_calls', description: 'Seçilen iki kullanıcının tüm görüşme geçmişi.' },
  { key: 'coin_purchases', label: 'Coin satın alımları', archiveKind: 'coin_purchases', description: 'Ödeme, paket, coin, sağlayıcı, platform ve iade durumu.' },
  { key: 'coin_spending', label: 'Coin harcamaları', archiveKind: 'coin_spending', description: 'Harcama türü, kazanan kullanıcı, komisyon ve net kazanç.' },
  { key: 'agency_commissions', label: 'Ajans komisyonları', archiveKind: 'agency_commissions', description: 'Ajans bazlı tahakkuk, bekleyen, ödenen komisyon ve payout.' },
  { key: 'refunds_payments', label: 'İadeler ve ödemeler', archiveKind: 'refunds_payments', description: 'İade hareketleri ve ödeme özeti.' },
  { key: 'platform_net', label: 'Platform net kazancı', archiveKind: 'platform_net', description: 'A–G gerçek gelir tanımları; eksik maliyet varsa uyarı.' },
];

export function archiveKindFor(kind: string): string {
  return MOBILE_REPORT_KINDS.find((item) => item.key === kind)?.archiveKind ?? 'custom';
}

export interface GatherContext {
  state: FinanceFiltersState;
  adminName: string;
}

function baseArgs(state: FinanceFiltersState, extraFilters: Record<string, unknown> = {}) {
  return {
    p_from: state.from,
    p_to: state.to,
    p_timezone: state.timezone,
    p_hour_from: hourValue(state.hourFrom),
    p_hour_to: hourValue(state.hourTo),
    p_filters: buildFilters(state, extraFilters),
  };
}

function minorText(value: unknown, missingCount = 0): string {
  if (missingCount > 0) return 'Eksik maliyet bilgisi';
  if (value === null || value === undefined || value === '') return '—';
  return fmtMoney(Number(value));
}

function n(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  return fmtNumber(Number(value));
}

function s(value: unknown): string {
  return value === null || value === undefined || value === '' ? '—' : String(value);
}

function autoGranularity(days: number): 'day' | 'week' | 'month' | 'year' {
  if (days <= 62) return 'day';
  if (days <= 1090) return 'week';
  if (days <= 3650) return 'month';
  return 'year';
}

function rangeDays(from: string, to: string): number {
  const start = new Date(`${from}T00:00:00Z`).getTime();
  const end = new Date(`${to}T00:00:00Z`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 30;
  return Math.round((end - start) / 86400000) + 1;
}

function stackSummaryCards(cards: PdfSummaryCard[]): PdfSummaryCard[] {
  return cards.slice(0, 15);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function gatherMobileReport(
  ctx: GatherContext,
  kind: string,
  pairA = '',
  pairB = ''
): Promise<MobileReportDoc> {
  const { state, adminName } = ctx;
  const meta = {
    title: MOBILE_REPORT_KINDS.find((k) => k.key === kind)?.label ?? 'Finansal Rapor',
    fromDate: state.from,
    toDate: state.to,
    timezone: state.timezone,
    generatedAt: fmtDateTime(new Date().toISOString()),
    adminName,
    filtersSummary: filterSummaryText(state),
  };

  if (kind === 'overview') {
    const ov = await fcRpc<Rec>('finance_control_overview', baseArgs(state));
    const cards = ((ov.cards ?? []) as Rec[]).map((c) => ({
      label: s(c.label),
      value: c.unit === 'money' ? minorText(c.value) : n(c.value),
      hint: c.status && c.status !== 'realized' ? `Durum: ${s(c.status)}` : c.note ? String(c.note).slice(0, 80) : undefined,
    }));
    const series = await fcRpc<Rec>('finance_income_series', {
      ...baseArgs(state),
      p_granularity: autoGranularity(rangeDays(state.from, state.to)),
    });
    const buckets = (series.buckets ?? []) as Rec[];
    const charts: PdfChart[] = [
      {
        title: 'Brüt ödeme tahsilatı',
        points: buckets.map((b) => ({ label: s(b.short_label ?? b.label), value: Number(b.gross_payments_minor ?? 0) })),
        formatValue: (v) => fmtMoney(v),
      },
      {
        title: 'Platform coin tüketim geliri',
        points: buckets.map((b) => ({ label: s(b.short_label ?? b.label), value: Number(b.platform_coin_revenue_minor ?? 0) })),
        formatValue: (v) => fmtMoney(v),
      },
    ];
    const bd = (ov.breakdown ?? {}) as Rec;
    const notes = [
      'A Brüt ödeme geliri: başarıyla tahsil edilen gerçek ödemeler.',
      'B İadeler: iade edilen tutarlar.',
      `C Ödeme maliyetleri: bilinen ${fmtMoney(Number(bd.fees_known_minor ?? 0))}, tahmini ${fmtMoney(Number(bd.fees_estimated_minor ?? 0))}, maliyeti eksik ödeme: ${n(bd.fees_missing_count)}.`,
      `D Net ödeme geliri: ${bd.fees_missing_count > 0 ? 'eksik maliyet bilgisi' : fmtMoney(Number(bd.net_payment_revenue_minor ?? 0))}.`,
      `E Görüşme komisyonu (gerçekleşen): ${fmtMoney(Number(bd.call_commission_minor ?? 0))}.`,
      `F Ajans komisyonu: ${fmtMoney(Number(bd.agency_commission_minor ?? 0))}.`,
      `G Platform net kazancı: ${bd.platform_net_status === 'realized' ? fmtMoney(Number(bd.platform_net_earnings_minor ?? 0)) : 'eksik maliyet bilgisi nedeniyle kesinleşmedi'}.`,
      'Coin satışı (nakit tahsilat) ile aynı coinlerin harcanması (tüketim geliri) iki ayrı nakit gelir olarak toplanmaz.',
    ];
    return {
      kind,
      ...meta,
      subtitle: '15 temel finansal gösterge ve gerçek işlem kayıtlarından gelir özeti',
      summary: stackSummaryCards(cards),
      charts,
      tables: [
        {
          title: 'Gelir kaynakları',
          columns: [{ label: 'Kaynak', width: 18 }, { label: 'Tutar', width: 12, align: 'right' }, { label: 'Adet', width: 8, align: 'right' }, { label: 'Pay', width: 8, align: 'right' }],
          rows: ((ov.revenue_sources ?? []) as Rec[]).map((r) => [s(r.label ?? r.source), fmtMoney(Number(r.amount_minor ?? 0)), n(r.count), r.share_pct !== undefined ? `%${n(r.share_pct)}` : '—']),
        },
        {
          title: 'Ülke bazlı gelir',
          columns: [{ label: 'Ülke', width: 14 }, { label: 'Ödeme', width: 14, align: 'right' }, { label: 'İade', width: 12, align: 'right' }, { label: 'Net ödeme', width: 14, align: 'right' }, { label: 'Kullanıcı', width: 10, align: 'right' }],
          rows: ((ov.country_breakdown ?? []) as Rec[]).map((r) => [s(r.country_code ?? r.country ?? '—'), fmtMoney(Number(r.gross_payments_minor ?? r.gross_minor ?? 0)), fmtMoney(Number(r.refunds_minor ?? 0)), minorText(r.net_payment_revenue_minor ?? r.net_minor, Number(r.fees_missing_count ?? 0)), n(r.active_users ?? r.user_count)]),
        },
        {
          title: 'Platform karşılaştırması',
          columns: [{ label: 'Platform', width: 12 }, { label: 'Ödeme', width: 14, align: 'right' }, { label: 'Coin satışı', width: 14, align: 'right' }, { label: 'İşlem', width: 8, align: 'right' }],
          rows: ((ov.platform_breakdown ?? []) as Rec[]).map((r) => [s(r.platform ?? '—'), fmtMoney(Number(r.gross_payments_minor ?? r.gross_minor ?? 0)), fmtMoney(Number(r.coin_sales_minor ?? 0)), n(r.count ?? r.payment_count)]),
        },
      ],
      notes,
    };
  }

  if (kind === 'daily') {
    const rep = await fcRpc<Rec>('finance_daily_report', baseArgs(state));
    const rows = (rep.rows ?? []) as Rec[];
    const totals = (rep.totals ?? {}) as Rec;
    const charts: PdfChart[] = [
      {
        title: 'Günlük coin satışı (nakit tahsilat)',
        points: rows.map((r) => ({ label: String(r.date ?? ''), value: Number(r.coin_sales_minor ?? 0) })),
        formatValue: (v) => fmtMoney(v),
      },
      {
        title: 'Günlük görüşme komisyonu',
        points: rows.map((r) => ({ label: String(r.date ?? ''), value: Number(r.call_commission_minor ?? 0) })),
        formatValue: (v) => fmtMoney(v),
      },
    ];
    const summary: PdfSummaryCard[] = [
      { label: 'Coin satışı (nakit)', value: fmtMoney(Number(totals.coin_sales_minor ?? 0)) },
      { label: 'Görüşme komisyonu', value: fmtMoney(Number(totals.call_commission_minor ?? 0)) },
      { label: 'Diğer gelir', value: fmtMoney(Number(totals.other_revenue_minor ?? 0)) },
      { label: 'Platform coin geliri', value: fmtMoney(Number(totals.platform_coin_revenue_minor ?? 0)) },
      { label: 'İadeler', value: fmtMoney(Number(totals.refunds_minor ?? 0)) },
      { label: 'Net ödeme geliri', value: minorText(totals.net_payment_revenue_minor, Number(totals.fees_missing_count ?? 0)) },
      { label: 'Platform net kazancı', value: Number(totals.fees_missing_count ?? 0) > 0 ? 'Eksik maliyet bilgisi' : fmtMoney(Number(totals.platform_net_earnings_minor ?? 0)) },
      { label: 'Aktif kullanıcı', value: n(totals.active_users) },
      { label: 'Coin harcanan', value: fmtCoins(Number(totals.coins_spent ?? 0)) },
    ];
    return {
      kind,
      ...meta,
      subtitle: 'Tarih | Coin Satışı | Görüşme Geliri | Diğer Gelir | Net Platform Geliri',
      summary,
      charts,
      tables: [
        {
          title: 'Günlük gelir dökümü',
          note: 'Tutarlar seçilen saat dilimine göre günlük sınırlarla hesaplanır. Coin satışı nakit tahsilattır; platform coin geliri aynı coinlerin tüketiminden doğan gelirdir.',
          columns: [
            { label: 'Tarih', width: 11 },
            { label: 'Coin Satışı', width: 11, align: 'right' },
            { label: 'Görüşme Geliri', width: 11, align: 'right' },
            { label: 'Diğer Gelir', width: 10, align: 'right' },
            { label: 'İade', width: 9, align: 'right' },
            { label: 'Net Ödeme', width: 10, align: 'right' },
            { label: 'Net Platform', width: 11, align: 'right' },
            { label: 'Aktif Kul.', width: 6, align: 'right' },
            { label: 'Coin Alınan', width: 9, align: 'right' },
            { label: 'Coin Harcanan', width: 9, align: 'right' },
          ],
          rows: rows.map((r) => [
            s(r.date),
            fmtMoney(Number(r.coin_sales_minor ?? 0)),
            fmtMoney(Number(r.call_commission_minor ?? 0)),
            fmtMoney(Number(r.other_revenue_minor ?? 0)),
            fmtMoney(Number(r.refunds_minor ?? 0)),
            Number(r.fees_missing_count ?? 0) > 0 ? 'Eksik maliyet' : fmtMoney(Number(r.net_payment_revenue_minor ?? 0)),
            Number(r.fees_missing_count ?? 0) > 0 ? 'Eksik maliyet' : fmtMoney(Number(r.platform_net_earnings_minor ?? 0)),
            n(r.active_users),
            n(r.coins_purchased),
            n(r.coins_spent),
          ]),
          totals: [
            'TOPLAM',
            fmtMoney(Number(totals.coin_sales_minor ?? 0)),
            fmtMoney(Number(totals.call_commission_minor ?? 0)),
            fmtMoney(Number(totals.other_revenue_minor ?? 0)),
            fmtMoney(Number(totals.refunds_minor ?? 0)),
            Number(totals.fees_missing_count ?? 0) > 0 ? 'Eksik maliyet' : fmtMoney(Number(totals.net_payment_revenue_minor ?? 0)),
            Number(totals.fees_missing_count ?? 0) > 0 ? 'Eksik maliyet' : fmtMoney(Number(totals.platform_net_earnings_minor ?? 0)),
            n(totals.active_users),
            n(totals.coins_purchased),
            n(totals.coins_spent),
          ],
        },
      ],
      notes: [
        'Net ödeme geliri = brüt ödeme − iade − ödeme sağlayıcı kesintisi. Kesinti verisi eksikse tutar kesinleşmiş sayılmaz.',
        'Platform net kazancı = net ödeme geliri + gerçekleşen görüşme komisyonu + diğer coin tüketim geliri + abonelik gelirleri − gerçekleşen ajans komisyonu (mevcut finans modeli).',
      ],
    };
  }

  if (kind === 'monthly' || kind === 'yearly') {
    const granularity = kind === 'monthly' ? 'month' : 'year';
    const series = await fcRpc<Rec>('finance_income_series', { ...baseArgs(state), p_granularity: granularity });
    const buckets = (series.buckets ?? []) as Rec[];
    const totals = (series.totals ?? {}) as Rec;
    const charts: PdfChart[] = [
      { title: 'Platform coin tüketim geliri', points: buckets.map((b) => ({ label: s(b.short_label ?? b.label), value: Number(b.platform_coin_revenue_minor ?? 0) })), formatValue: (v) => fmtMoney(v) },
      { title: 'Brüt ödeme tahsilatı', points: buckets.map((b) => ({ label: s(b.short_label ?? b.label), value: Number(b.gross_payments_minor ?? 0) })), formatValue: (v) => fmtMoney(v) },
      { title: 'Platform net kazancı', points: buckets.map((b) => ({ label: s(b.short_label ?? b.label), value: Number(b.platform_net_earnings_minor ?? 0) })), formatValue: (v) => fmtMoney(v), note: 'Kesinti verisi eksik dönemlerde değer kısmi olabilir.' },
    ];
    const summary: PdfSummaryCard[] = [
      { label: 'Brüt ödeme', value: fmtMoney(Number(totals.gross_payments_minor ?? 0)) },
      { label: 'İadeler', value: fmtMoney(Number(totals.refunds_minor ?? 0)) },
      { label: 'Net ödeme geliri', value: minorText(totals.net_payment_revenue_minor, Number(totals.fees_missing_count ?? 0)) },
      { label: 'Görüşme komisyonu', value: fmtMoney(Number(totals.call_commission_minor ?? 0)) },
      { label: 'Platform coin geliri', value: fmtMoney(Number(totals.platform_coin_revenue_minor ?? 0)) },
      { label: 'Ajans komisyonu', value: fmtMoney(Number(totals.agency_commission_minor ?? 0)) },
      { label: 'Platform net kazancı', value: Number(totals.fees_missing_count ?? 0) > 0 ? 'Eksik maliyet bilgisi' : fmtMoney(Number(totals.platform_net_earnings_minor ?? 0)) },
      { label: 'Coin satın alınan', value: fmtCoins(Number(totals.coins_purchased ?? 0)) },
      { label: 'Coin harcanan', value: fmtCoins(Number(totals.coins_spent ?? 0)) },
    ];
    return {
      kind,
      ...meta,
      subtitle: kind === 'monthly' ? 'Aylık gelir ve tüketim geliri özeti' : 'Yıllık gelir ve tüketim geliri özeti',
      summary,
      charts,
      tables: [
        {
          title: kind === 'monthly' ? 'Aylık gelir tablosu' : 'Yıllık gelir tablosu',
          columns: [
            { label: 'Dönem', width: 12 },
            { label: 'Brüt Ödeme', width: 11, align: 'right' },
            { label: 'İade', width: 9, align: 'right' },
            { label: 'Net Ödeme', width: 11, align: 'right' },
            { label: 'Görüşme Kom.', width: 11, align: 'right' },
            { label: 'Coin Geliri', width: 11, align: 'right' },
            { label: 'Ajans Kom.', width: 10, align: 'right' },
            { label: 'Net Kazanç', width: 11, align: 'right' },
            { label: 'Coin Satış', width: 10, align: 'right' },
          ],
          rows: buckets.map((b) => [
            s(b.label ?? b.bucket ?? b.date),
            fmtMoney(Number(b.gross_payments_minor ?? 0)),
            fmtMoney(Number(b.refunds_minor ?? 0)),
            Number(b.fees_missing_count ?? 0) > 0 ? 'Eksik maliyet' : fmtMoney(Number(b.net_payment_revenue_minor ?? 0)),
            fmtMoney(Number(b.call_commission_minor ?? 0)),
            fmtMoney(Number(b.platform_coin_revenue_minor ?? 0)),
            fmtMoney(Number(b.agency_commission_minor ?? 0)),
            Number(b.fees_missing_count ?? 0) > 0 ? 'Eksik maliyet' : fmtMoney(Number(b.platform_net_earnings_minor ?? 0)),
            Number(b.coins_purchased ?? 0) > 0 ? fmtCoins(Number(b.coins_purchased ?? 0)) : '—',
          ]),
          totals: [
            'TOPLAM',
            fmtMoney(Number(totals.gross_payments_minor ?? 0)),
            fmtMoney(Number(totals.refunds_minor ?? 0)),
            Number(totals.fees_missing_count ?? 0) > 0 ? 'Eksik maliyet' : fmtMoney(Number(totals.net_payment_revenue_minor ?? 0)),
            fmtMoney(Number(totals.call_commission_minor ?? 0)),
            fmtMoney(Number(totals.platform_coin_revenue_minor ?? 0)),
            fmtMoney(Number(totals.agency_commission_minor ?? 0)),
            Number(totals.fees_missing_count ?? 0) > 0 ? 'Eksik maliyet' : fmtMoney(Number(totals.platform_net_earnings_minor ?? 0)),
            fmtCoins(Number(totals.coins_purchased ?? 0)),
          ],
        },
      ],
      notes: [
        'Haftalık/aylık/yıllık değerler seçilen saat dilimine göre gruplanır.',
        'Coin satışı nakit tahsilat, platform coin geliri ise harcanan coinlerden doğan tüketim geliridir; aynı gelir iki kez sayılmaz.',
      ],
    };
  }

  if (kind === 'user') {
    const res = await fcRpc<Rec>('finance_users', { ...baseArgs(state), p_sort: 'net_contribution', p_limit: 200, p_offset: 0 });
    const rows = (res.rows ?? []) as Rec[];
    const charts: PdfChart[] = [
      {
        title: 'En yüksek doğrulanmış net katkı (ilk 15)',
        points: rows.slice(0, 15).map((r) => ({ label: `@${s(r.username ?? r.user_id).slice(0, 14)}`, value: Number(r.verified_net_contribution_minor ?? r.net_payment_contribution_minor ?? 0) })),
        formatValue: (v) => fmtMoney(v),
      },
    ];
    return {
      kind,
      ...meta,
      subtitle: 'Kullanıcı bazlı gerçek finansal hareketler ve yaşam boyu değer',
      summary: [
        { label: 'Listelenen kullanıcı', value: n(rows.length) },
        { label: 'Toplam ödeme', value: fmtMoney(rows.reduce((a, r) => a + Number(r.gross_payments_minor ?? 0), 0)) },
        { label: 'Toplam iade', value: fmtMoney(rows.reduce((a, r) => a + Number(r.refunds_minor ?? 0), 0)) },
        { label: 'Coin harcanan', value: fmtCoins(rows.reduce((a, r) => a + Number(r.coins_spent ?? 0), 0)) },
        { label: 'Görüşme sayısı', value: n(rows.reduce((a, r) => a + Number(r.call_count_total ?? 0), 0)) },
        { label: 'Üretici net kazancı', value: fmtMoney(rows.reduce((a, r) => a + Number(r.creator_net_minor ?? 0), 0)) },
      ],
      charts,
      tables: [
        {
          title: 'Kullanıcı finans tablosu (ilk 200)',
          columns: [
            { label: 'Kullanıcı', width: 12 },
            { label: 'Ülke', width: 6 },
            { label: 'Ödeme', width: 10, align: 'right' },
            { label: 'İade', width: 8, align: 'right' },
            { label: 'Net Katkı', width: 10, align: 'right' },
            { label: 'Coin Alınan', width: 8, align: 'right' },
            { label: 'Coin Harcanan', width: 8, align: 'right' },
            { label: 'Görüşme', width: 6, align: 'right' },
            { label: 'Süre', width: 6, align: 'right' },
            { label: 'Üretici Net', width: 9, align: 'right' },
            { label: 'Son İşlem', width: 12 },
          ],
          rows: rows.map((r) => [
            r.username ? `@${r.username}` : s(r.user_id),
            s(r.country_code),
            fmtMoney(Number(r.gross_payments_minor ?? 0)),
            fmtMoney(Number(r.refunds_minor ?? 0)),
            r.verified_net_contribution_status && r.verified_net_contribution_status !== 'realized'
              ? 'Eksik maliyet'
              : fmtMoney(Number(r.verified_net_contribution_minor ?? 0)),
            n(r.coins_purchased),
            n(r.coins_spent),
            n(r.call_count_total),
            `${Math.round(Number(r.call_duration_seconds ?? 0) / 60)} dk`,
            fmtMoney(Number(r.creator_net_minor ?? 0)),
            fmtDateTime(r.last_transaction_at as string | undefined),
          ]),
        },
      ],
      notes: [
        'Doğrulanmış net katkı: kullanıcının gerçek ödemesi − iadesi − bilinen ödeme kesintileri. Ödeme kesintisi eksikse tutar kesinleşmiş sayılmaz.',
        'Coin alınan/harcanan değerleri nakit gelir değildir; farklı finansal ölçülerdir.',
      ],
    };
  }

  if (kind === 'calls' || kind === 'user_pair_calls') {
    let extra: Record<string, unknown> = {};
    let pairUsernames = '';
    if (kind === 'user_pair_calls') {
      const a = pairA.trim();
      const b = pairB.trim();
      if (!UUID_RE.test(a) || !UUID_RE.test(b)) throw new Error('İki kullanıcı için geçerli kullanıcı UUID değerleri girin.');
      if (a.toLowerCase() === b.toLowerCase()) throw new Error('Aynı kullanıcı iki taraf olarak seçilemez.');
      extra = { user_a: a, user_b: b };
    }
    const res = await fcRpc<Rec>('finance_calls', { ...baseArgs(state, extra), p_limit: 200, p_offset: 0 });
    const rows = (res.rows ?? []) as Rec[];
    const totals = (res.totals ?? {}) as Rec;
    if (kind === 'user_pair_calls' && rows.length > 0) {
      const first = rows[0];
      const a = pairA.trim().toLowerCase();
      const nameA = first.caller_id === a ? first.caller_username : first.callee_id === a ? first.callee_username : null;
      const nameB = first.caller_id === pairB.trim().toLowerCase() ? first.caller_username : first.callee_id === pairB.trim().toLowerCase() ? first.callee_username : null;
      pairUsernames = `${nameA ? `@${nameA}` : pairA.trim()} ↔ ${nameB ? `@${nameB}` : pairB.trim()}`;
    }
    const charts: PdfChart[] = [
      {
        title: 'İlk 20 görüşmenin platform komisyonu',
        points: rows.slice(0, 20).map((r) => ({ label: fmtDateTime(r.created_at as string | undefined).slice(0, 6), value: Number(r.commission_minor ?? 0) })),
        formatValue: (v) => fmtMoney(v),
      },
    ];
    return {
      kind,
      ...meta,
      title: kind === 'user_pair_calls' ? 'İki kullanıcı arasındaki görüşmeler' : 'Görüşme işlemleri raporu',
      subtitle: kind === 'user_pair_calls' ? `Kullanıcılar: ${pairUsernames || `${pairA.trim()} ↔ ${pairB.trim()}`}` : 'Görüşme metaverisi ve finansal sonuçları (ses/görüntü/mesaj içeriği yoktur)',
      summary: [
        { label: 'Görüşme sayısı', value: n(totals.call_count ?? rows.length) },
        { label: 'Yanıtlanan', value: n(totals.answered_count) },
        { label: 'Toplam süre', value: `${n(Math.round(Number(totals.total_duration_seconds ?? 0) / 60))} dk` },
        { label: 'Harcanan coin', value: fmtCoins(Number(totals.total_charged_coins ?? 0)) },
        { label: 'Brüt görüşme bedeli', value: fmtMoney(Number(totals.total_gross_minor ?? 0)) },
        { label: 'Platform komisyonu', value: fmtMoney(Number(totals.total_commission_minor ?? 0)) },
        { label: 'Üretici net', value: fmtMoney(Number(totals.total_creator_net_minor ?? 0)) },
        { label: 'Ajans komisyonu', value: fmtMoney(Number(totals.total_agency_commission_minor ?? 0)) },
      ],
      charts,
      tables: [
        {
          title: kind === 'user_pair_calls' ? 'Görüşme geçmişi' : 'Görüşme işlem listesi (ilk 200)',
          note: 'Gizlilik: yalnızca çağrı kimliği, taraflar, süre, durum ve finansal hareketler raporlanır.',
          columns: [
            { label: 'Görüşme ID', width: 12 },
            { label: 'Başlatan', width: 10 },
            { label: 'Karşı taraf', width: 10 },
            { label: 'Başlangıç', width: 12 },
            { label: 'Süre', width: 6, align: 'right' },
            { label: 'Coin', width: 6, align: 'right' },
            { label: 'Brüt', width: 8, align: 'right' },
            { label: 'Komisyon', width: 8, align: 'right' },
            { label: 'Üretici Net', width: 8, align: 'right' },
            { label: 'Durum', width: 9 },
          ],
          rows: rows.map((r) => [
            s(r.call_id),
            r.caller_username ? `@${r.caller_username}` : s(r.caller_id),
            r.callee_username ? `@${r.callee_username}` : s(r.callee_id),
            fmtDateTime(r.created_at as string | undefined),
            `${Math.round(Number(r.duration_seconds ?? 0) / 60)} dk`,
            n(r.charged_coins),
            fmtMoney(Number(r.gross_minor ?? 0)),
            fmtMoney(Number(r.commission_minor ?? 0)),
            fmtMoney(Number(r.creator_net_minor ?? 0)),
            s(r.call_status ?? r.status),
          ]),
          totals: [
            'TOPLAM',
            '',
            '',
            '',
            `${n(Math.round(Number(totals.total_duration_seconds ?? 0) / 60))} dk`,
            n(totals.total_charged_coins),
            fmtMoney(Number(totals.total_gross_minor ?? 0)),
            fmtMoney(Number(totals.total_commission_minor ?? 0)),
            fmtMoney(Number(totals.total_creator_net_minor ?? 0)),
            '',
          ],
        },
      ],
      notes: [
        'Gizlilik: görüşmelerin sesi, görüntüsü veya özel mesaj içerikleri finansal raporlamaya kaydedilmez ve bu raporda yer almaz.',
        'Bu rapora erişim yalnızca yetkili finans yöneticilerine açıktır ve denetim kaydına yazılır.',
      ],
    };
  }

  if (kind === 'coin_purchases') {
    const res = await fcRpc<Rec>('finance_coin_purchases', { ...baseArgs(state), p_limit: 200, p_offset: 0 });
    const rows = (res.rows ?? []) as Rec[];
    const totals = (res.totals ?? {}) as Rec;
    return {
      kind,
      ...meta,
      subtitle: 'Coin satın alma işlemleri (nakit tahsilat) — coin harcamasından ayrı ölçü',
      summary: [
        { label: 'Ödeme sayısı', value: n(totals.payment_count) },
        { label: 'Başarılı', value: n(totals.paid_count) },
        { label: 'Tahsilat', value: fmtMoney(Number(totals.paid_amount_minor ?? 0)) },
        { label: 'İade', value: fmtMoney(Number(totals.refunds_minor ?? 0)) },
        { label: 'Yüklenen coin', value: fmtCoins(Number(totals.credited_coins ?? 0)) },
        { label: 'Coin yüklenmeyen ödeme', value: n(totals.payments_missing_coin_credit), hint: 'Mutabakat gerektirir' },
      ],
      charts: [
        {
          title: 'İlk 20 satın alma tutarı',
          points: rows.slice(0, 20).map((r) => ({ label: fmtDateTime(r.created_at as string | undefined).slice(0, 6), value: Number(r.amount_minor ?? 0) })),
          formatValue: (v) => fmtMoney(v),
        },
      ],
      tables: [
        {
          title: 'Coin satın alımları (ilk 200)',
          columns: [
            { label: 'Zaman', width: 11 },
            { label: 'Kullanıcı', width: 10 },
            { label: 'Paket', width: 11 },
            { label: 'Tutar', width: 9, align: 'right' },
            { label: 'Coin', width: 8, align: 'right' },
            { label: 'Platform', width: 7 },
            { label: 'Sağlayıcı', width: 8 },
            { label: 'Durum', width: 8 },
            { label: 'İade', width: 8, align: 'right' },
            { label: 'Kesinti', width: 9, align: 'right' },
            { label: 'İşlem ID', width: 12 },
          ],
          rows: rows.map((r) => [
            fmtDateTime(r.created_at as string | undefined),
            pdfPersonCell(r.username ? `@${r.username}` : s(r.user_id), r.avatar_url),
            s(r.package_name ?? r.package_code),
            fmtMoney(Number(r.amount_minor ?? 0), String(r.currency ?? 'USD')),
            n(r.total_coins),
            s(r.platform),
            s(r.provider),
            s(r.payment_status),
            fmtMoney(Number(r.refunds_minor ?? 0)),
            Number(r.fee_minor ?? 0) > 0 ? fmtMoney(Number(r.fee_minor ?? 0)) : r.fee_source === 'estimated' ? 'Tahmini' : 'Eksik',
            s(r.provider_payment_id ?? r.payment_id),
          ]),
          totals: [
            'TOPLAM',
            '',
            '',
            fmtMoney(Number(totals.paid_amount_minor ?? 0)),
            fmtCoins(Number(totals.credited_coins ?? 0)),
            '',
            '',
            '',
            fmtMoney(Number(totals.refunds_minor ?? 0)),
            '',
            '',
          ],
        },
      ],
      notes: [
        'Coin satın alma nakit tahsilattır; aynı coinlerin harcanması ayrı bir tüketim geliri ölçüsüdür ve iki kez gelir sayılmaz.',
        'Ödeme sağlayıcı kesintisi eksik olan işlemlerde net tutar kesinleşmiş sayılmaz.',
      ],
    };
  }

  if (kind === 'coin_spending') {
    const res = await fcRpc<Rec>('finance_coin_spending', { ...baseArgs(state), p_limit: 200, p_offset: 0 });
    const rows = (res.rows ?? []) as Rec[];
    const totals = (res.totals ?? {}) as Rec;
    const byType = (res.by_type ?? []) as Rec[];
    return {
      kind,
      ...meta,
      subtitle: 'Coin harcama işlemleri (tüketim geliri) — coin satışından ayrı ölçü',
      summary: [
        { label: 'Harcama sayısı', value: n(totals.spend_count) },
        { label: 'Harcanan coin', value: fmtCoins(Number(totals.total_coins_spent ?? 0)) },
        { label: 'Tüketim değeri', value: fmtMoney(Number(totals.total_value_minor ?? 0)) },
        { label: 'Platform komisyonu', value: fmtMoney(Number(totals.platform_commission_minor ?? 0)) },
        { label: 'Üretici net kazancı', value: fmtMoney(Number(totals.creator_net_minor ?? 0)) },
        { label: 'Ajans komisyonu', value: fmtMoney(Number(totals.agency_commission_minor ?? 0)) },
      ],
      charts: [
        {
          title: 'Türe göre harcanan coin',
          points: byType.map((t) => ({ label: s(t.spend_type), value: Number(t.coins ?? 0) })),
          formatValue: (v) => fmtCoins(v),
        },
      ],
      tables: [
        {
          title: 'Harcama türleri',
          columns: [{ label: 'Tür', width: 14 }, { label: 'Adet', width: 8, align: 'right' }, { label: 'Coin', width: 10, align: 'right' }, { label: 'Değer', width: 12, align: 'right' }, { label: 'Platform Kom.', width: 12, align: 'right' }],
          rows: byType.map((t) => [s(t.spend_type), n(t.count), n(t.coins), fmtMoney(Number(t.value_minor ?? 0)), fmtMoney(Number(t.platform_commission_minor ?? 0))]),
        },
        {
          title: 'Coin harcamaları (ilk 200)',
          columns: [
            { label: 'Zaman', width: 11 },
            { label: 'Harcayan', width: 10 },
            { label: 'Tür', width: 9 },
            { label: 'Coin', width: 7, align: 'right' },
            { label: 'Değer', width: 9, align: 'right' },
            { label: 'Kazanan', width: 10 },
            { label: 'Platform Kom.', width: 9, align: 'right' },
            { label: 'Kazanan Net', width: 9, align: 'right' },
            { label: 'Ajans Kom.', width: 8, align: 'right' },
            { label: 'İlgili Görüşme', width: 11 },
          ],
          rows: rows.map((r) => [
            fmtDateTime(r.occurred_at as string | undefined),
            r.spender_username ? `@${r.spender_username}` : s(r.spender_id),
            s(r.spend_type),
            n(r.coin_amount),
            fmtMoney(Number(r.coins_value_minor ?? 0)),
            r.earner_username ? `@${r.earner_username}` : '—',
            fmtMoney(Number(r.platform_commission_minor ?? 0)),
            fmtMoney(Number(r.earner_net_minor ?? 0)),
            fmtMoney(Number(r.agency_commission_minor ?? 0)),
            s(r.related_call_id),
          ]),
          totals: [
            'TOPLAM',
            '',
            '',
            n(totals.total_coins_spent),
            fmtMoney(Number(totals.total_value_minor ?? 0)),
            '',
            fmtMoney(Number(totals.platform_commission_minor ?? 0)),
            fmtMoney(Number(totals.creator_net_minor ?? 0)),
            fmtMoney(Number(totals.agency_commission_minor ?? 0)),
            '',
          ],
        },
      ],
      notes: ['Coin harcaması tüketim geliridir; coin satışı (nakit tahsilat) ile aynı gelir olarak toplanmaz.'],
    };
  }

  if (kind === 'agency_commissions') {
    const res = await fcRpc<Rec>('finance_agencies', { p_from: state.from, p_to: state.to, p_timezone: state.timezone, p_filters: buildFilters(state), p_limit: 200, p_offset: 0 });
    const rows = (res.rows ?? []) as Rec[];
    const totals = (res.totals ?? {}) as Rec;
    const definitions = (res.definitions ?? {}) as Rec;
    return {
      kind,
      ...meta,
      subtitle: 'Ajans bazlı gerçekleşen komisyon, cüzdan ve ödeme özeti',
      summary: [
        { label: 'Ajans sayısı', value: n(totals.agency_count) },
        { label: 'Tahakkuk eden komisyon', value: fmtMoney(Number(totals.accrued_commission_minor ?? 0)) },
        { label: 'Bekleyen komisyon', value: fmtMoney(Number(totals.pending_commission_minor ?? 0)) },
        { label: 'Ödenen komisyon', value: fmtMoney(Number(totals.paid_commission_minor ?? 0)) },
        { label: 'Ters kayıt', value: fmtMoney(Number(totals.reversed_commission_minor ?? 0)) },
        { label: 'Tamamlanan payout', value: fmtMoney(Number(totals.paid_payouts_minor ?? 0)) },
        { label: 'Bekleyen payout', value: fmtMoney(Number(totals.pending_payouts_minor ?? 0)) },
      ],
      charts: [
        {
          title: 'İlk 15 ajans komisyonu (tahakkuk)',
          points: rows.slice(0, 15).map((r) => ({ label: s(r.name).slice(0, 14), value: Number(r.accrued_commission_minor ?? 0) })),
          formatValue: (v) => fmtMoney(v),
        },
      ],
      tables: [
        {
          title: 'Ajans komisyon tablosu',
          columns: [
            { label: 'Ajans', width: 14 },
            { label: 'Üye', width: 6, align: 'right' },
            { label: 'Komisyon Matrahı', width: 11, align: 'right' },
            { label: 'Tahakkuk', width: 10, align: 'right' },
            { label: 'Bekleyen', width: 10, align: 'right' },
            { label: 'Ödenen', width: 9, align: 'right' },
            { label: 'Cüzdan Uygun', width: 10, align: 'right' },
            { label: 'Payout', width: 9, align: 'right' },
          ],
          rows: rows.map((r) => [
            s(r.name),
            n(r.active_members ?? r.total_members),
            fmtMoney(Number(r.eligible_base_minor ?? 0)),
            fmtMoney(Number(r.accrued_commission_minor ?? 0)),
            fmtMoney(Number(r.pending_commission_minor ?? 0)),
            fmtMoney(Number(r.paid_commission_minor ?? 0)),
            fmtMoney(Number(r.wallet_available_minor ?? 0)),
            fmtMoney(Number(r.paid_payouts_minor ?? 0)),
          ]),
          totals: [
            'TOPLAM',
            n(totals.total_members),
            '',
            fmtMoney(Number(totals.accrued_commission_minor ?? 0)),
            fmtMoney(Number(totals.pending_commission_minor ?? 0)),
            fmtMoney(Number(totals.paid_commission_minor ?? 0)),
            fmtMoney(Number(totals.wallet_available_minor ?? 0)),
            fmtMoney(Number(totals.paid_payouts_minor ?? 0)),
          ],
        },
      ],
      notes: Object.values(definitions).filter((v): v is string => typeof v === 'string').slice(0, 8),
    };
  }

  if (kind === 'refunds_payments') {
    const res = await fcRpc<Rec>('finance_refunds', { ...baseArgs(state), p_limit: 200, p_offset: 0 });
    const rows = (res.rows ?? []) as Rec[];
    const totals = (res.totals ?? {}) as Rec;
    const ps = (res.payments_summary ?? {}) as Rec;
    return {
      kind,
      ...meta,
      subtitle: 'İade hareketleri ve ödeme durum özeti',
      summary: [
        { label: 'İade sayısı', value: n(totals.refund_count) },
        { label: 'Toplam iade', value: fmtMoney(Number(totals.refunds_minor ?? 0)) },
        { label: 'Tam iade', value: n(totals.full_refund_count) },
        { label: 'Kısmi iade', value: n(totals.partial_refund_count) },
        { label: 'Başarılı ödeme', value: `${n(ps.paid_count)} · ${fmtMoney(Number(ps.paid_minor ?? 0))}` },
        { label: 'Başarısız ödeme', value: `${n(ps.failed_count)} · ${fmtMoney(Number(ps.failed_minor ?? 0))}` },
      ],
      charts: [
        {
          title: 'İlk 20 iade tutarı',
          points: rows.slice(0, 20).map((r) => ({ label: fmtDateTime(r.refunded_at as string | undefined).slice(0, 6), value: Number(r.refund_amount_minor ?? 0) })),
          formatValue: (v) => fmtMoney(v),
        },
      ],
      tables: [
        {
          title: 'İade hareketleri (ilk 200)',
          columns: [
            { label: 'İade Zamanı', width: 12 },
            { label: 'Kullanıcı', width: 11 },
            { label: 'Paket', width: 11 },
            { label: 'Ödeme', width: 9, align: 'right' },
            { label: 'İade', width: 9, align: 'right' },
            { label: 'Platform', width: 7 },
            { label: 'Sağlayıcı', width: 8 },
            { label: 'Tür', width: 8 },
            { label: 'Ödeme ID', width: 12 },
            { label: 'İade ID', width: 12 },
          ],
          rows: rows.map((r) => [
            fmtDateTime(r.refunded_at as string | undefined),
            r.username ? `@${r.username}` : s(r.user_id),
            s(r.package_name ?? r.package_code),
            fmtMoney(Number(r.payment_amount_minor ?? 0), String(r.currency ?? 'USD')),
            fmtMoney(Number(r.refund_amount_minor ?? 0), String(r.currency ?? 'USD')),
            s(r.platform),
            s(r.provider),
            s(r.refund_type),
            s(r.payment_id),
            s(r.provider_refund_id ?? r.refund_id),
          ]),
          totals: ['TOPLAM', '', '', '', fmtMoney(Number(totals.refunds_minor ?? 0)), '', '', '', '', ''],
        },
      ],
      notes: ['İadeler nakit tahsilattan düşülür; sonradan yapılan iade ve düzeltmeler ayrı hareket olarak izlenir.'],
    };
  }

  // platform_net — A..G gerçek gelir tanımları
  const [ov, series, daily] = await Promise.all([
    fcRpc<Rec>('finance_control_overview', baseArgs(state)),
    fcRpc<Rec>('finance_income_series', { ...baseArgs(state), p_granularity: autoGranularity(rangeDays(state.from, state.to)) }),
    fcRpc<Rec>('finance_daily_report', baseArgs(state)),
  ]);
  const bd = (ov.breakdown ?? {}) as Rec;
  const missing = Number(bd.fees_missing_count ?? 0);
  const missingLabel = missing > 0 ? 'Eksik maliyet bilgisi' : '';
  const buckets = (series.buckets ?? []) as Rec[];
  const dailyRows = (daily.rows ?? []) as Rec[];
  const dailyTotals = (daily.totals ?? {}) as Rec;
  const summary: PdfSummaryCard[] = [
    { label: 'A · Brüt ödeme geliri', value: fmtMoney(Number(bd.gross_payments_minor ?? 0)) },
    { label: 'B · İade ve iptaller', value: fmtMoney(Number(bd.refunds_minor ?? 0)) },
    { label: 'C · Ödeme maliyetleri', value: `Bilinen ${fmtMoney(Number(bd.fees_known_minor ?? 0))} · Tahmini ${fmtMoney(Number(bd.fees_estimated_minor ?? 0))}` },
    { label: 'D · Net ödeme geliri', value: missing > 0 ? missingLabel : fmtMoney(Number(bd.net_payment_revenue_minor ?? 0)) },
    { label: 'E · Görüşme komisyonu', value: fmtMoney(Number(bd.call_commission_minor ?? 0)) },
    { label: 'F · Ajans komisyonu', value: fmtMoney(Number(bd.agency_commission_minor ?? 0)) },
    { label: 'Platform coin tüketim geliri', value: fmtMoney(Number(bd.platform_coin_revenue_minor ?? 0)) },
    { label: 'Abonelik gelirleri', value: fmtMoney(Number(bd.subscription_revenue_minor ?? 0)) },
    { label: 'G · Platform net kazancı', value: bd.platform_net_status === 'realized' ? fmtMoney(Number(bd.platform_net_earnings_minor ?? 0)) : missingLabel || 'Kesinleşmedi' },
  ];
  const breakdownTable: PdfTable = {
    title: 'Gelir tanımları (A–G)',
    columns: [{ label: 'Kalem', width: 30 }, { label: 'Tutar', width: 16, align: 'right' }, { label: 'Açıklama', width: 34 }],
    rows: [
      ['A · Brüt ödeme geliri', fmtMoney(Number(bd.gross_payments_minor ?? 0)), `Başarılı ödeme: ${n(bd.paid_payment_count)}`],
      ['B · İade ve iptaller', fmtMoney(Number(bd.refunds_minor ?? 0)), `İade: ${n(bd.refund_count)}`],
      ['C · Ödeme maliyetleri (bilinen)', fmtMoney(Number(bd.fees_known_minor ?? 0)), 'Sağlayıcı kesintisi kaydedilmiş'],
      ['C · Ödeme maliyetleri (tahmini)', fmtMoney(Number(bd.fees_estimated_minor ?? 0)), 'Tahmini oranlarla hesaplandı; kesinleşmiş değil'],
      ['Maliyeti eksik ödeme sayısı', n(missing), 'Varsa net kazanç kesinleşmez'],
      ['D · Net ödeme geliri', missing > 0 ? missingLabel : fmtMoney(Number(bd.net_payment_revenue_minor ?? 0)), 'A − B − C'],
      ['E · Görüşme komisyonu', fmtMoney(Number(bd.call_commission_minor ?? 0)), `Gerçekleşen · ${n(bd.call_commission_count)} kayıt`],
      ['F · Ajans komisyonu', fmtMoney(Number(bd.agency_commission_minor ?? 0)), `Gerçekleşen · ${n(bd.agency_commission_count)} kayıt`],
      ['Platform coin tüketim geliri', fmtMoney(Number(bd.platform_coin_revenue_minor ?? 0)), 'Görüşme dışı coin tüketim geliri (hediye, çerçeve, foto)'],
      ['Abonelik gelirleri', fmtMoney(Number(bd.subscription_revenue_minor ?? 0)), 'VIP vb. varsa'],
      ['G · Platform net kazancı', bd.platform_net_status === 'realized' ? fmtMoney(Number(bd.platform_net_earnings_minor ?? 0)) : missingLabel || 'Kesinleşmedi', 'D + E + coin tüketim geliri + abonelik − F'],
    ],
  };
  return {
    kind,
    ...meta,
    subtitle: 'A–G gerçek gelir tanımları; tahmini/eksik maliyetli tutarlar net kazanç olarak sunulmaz',
    summary,
    charts: [
      {
        title: 'Platform coin tüketim geliri',
        points: buckets.map((b) => ({ label: s(b.short_label ?? b.label), value: Number(b.platform_coin_revenue_minor ?? 0) })),
        formatValue: (v) => fmtMoney(v),
      },
      {
        title: 'Gerçekleşen platform net kazancı',
        points: buckets.map((b) => ({ label: s(b.short_label ?? b.label), value: Number(b.platform_net_earnings_minor ?? 0) })),
        formatValue: (v) => fmtMoney(v),
        note: 'Kesinti verisi eksik dönemlerde net kazanç kesinleşmiş sayılmaz.',
      },
    ],
    tables: [
      breakdownTable,
      {
        title: 'Günlük kalem dökümü',
        columns: [
          { label: 'Tarih', width: 11 },
          { label: 'Brüt Ödeme', width: 11, align: 'right' },
          { label: 'İade', width: 9, align: 'right' },
          { label: 'Kesinti', width: 10, align: 'right' },
          { label: 'Net Ödeme', width: 10, align: 'right' },
          { label: 'Görüşme Kom.', width: 10, align: 'right' },
          { label: 'Coin Geliri', width: 10, align: 'right' },
          { label: 'Ajans Kom.', width: 9, align: 'right' },
          { label: 'Net Kazanç', width: 10, align: 'right' },
        ],
        rows: dailyRows.map((r) => {
          const miss = Number(r.fees_missing_count ?? 0) > 0;
          const fees = miss
            ? 'Eksik maliyet'
            : fmtMoney(Number(r.fees_known_minor ?? 0) + Number(r.fees_estimated_minor ?? 0));
          return [
            s(r.date),
            fmtMoney(Number(r.coin_sales_minor ?? 0)),
            fmtMoney(Number(r.refunds_minor ?? 0)),
            fees,
            miss ? 'Eksik maliyet' : fmtMoney(Number(r.net_payment_revenue_minor ?? 0)),
            fmtMoney(Number(r.call_commission_minor ?? 0)),
            fmtMoney(Number(r.platform_coin_revenue_minor ?? 0)),
            fmtMoney(Number(r.agency_commission_minor ?? 0)),
            miss ? 'Eksik maliyet' : fmtMoney(Number(r.platform_net_earnings_minor ?? 0)),
          ];
        }),
        totals: [
          'TOPLAM',
          fmtMoney(Number(dailyTotals.coin_sales_minor ?? 0)),
          fmtMoney(Number(dailyTotals.refunds_minor ?? 0)),
          Number(dailyTotals.fees_missing_count ?? 0) > 0 ? 'Eksik maliyet' : fmtMoney(Number(dailyTotals.fees_known_minor ?? 0) + Number(dailyTotals.fees_estimated_minor ?? 0)),
          Number(dailyTotals.fees_missing_count ?? 0) > 0 ? 'Eksik maliyet' : fmtMoney(Number(dailyTotals.net_payment_revenue_minor ?? 0)),
          fmtMoney(Number(dailyTotals.call_commission_minor ?? 0)),
          fmtMoney(Number(dailyTotals.platform_coin_revenue_minor ?? 0)),
          fmtMoney(Number(dailyTotals.agency_commission_minor ?? 0)),
          Number(dailyTotals.fees_missing_count ?? 0) > 0 ? 'Eksik maliyet' : fmtMoney(Number(dailyTotals.platform_net_earnings_minor ?? 0)),
        ],
      },
    ],
    notes: [
      'Coin satışı (nakit tahsilat) ile aynı coinlerin harcanması (tüketim geliri) iki ayrı nakit geliri olarak toplanmaz.',
      'Coin bakiyeleri, kazanılan/harcanan coinler ve gerçek para tahsilatları farklı finansal ölçülerdir.',
      'Henüz kesinleşmemiş, bekleyen veya tahmini tutarlar gerçekleşmiş net kazanç olarak gösterilmez; ödeme kesintisi eksikse "Eksik maliyet bilgisi" uyarısı verilir.',
      'Mevcut coin ekonomisi ve komisyon oranları bu raporlama katmanında değiştirilmez.',
    ],
  };
}
