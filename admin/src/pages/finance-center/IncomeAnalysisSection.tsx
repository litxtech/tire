import { useMemo, useState } from 'react';
import { rpc } from '../../lib/rpc';
import { useAsync } from '../../lib/hooks';
import { useAuth } from '../../auth/AuthProvider';
import { ActionMenu, Card, ErrorBox, Loading, Modal, Note, Pager, Tabs } from '../../components/ui';
import { formatTimeInTz, useFinanceFilters } from './filters';
import {
  BarChart,
  DataTable,
  StatusBadge,
  Tiles,
  dt,
  d,
  duration,
  exportTableCsv,
  exportTableXlsx,
  logFinanceAction,
  money,
  num,
  toneFor,
} from './shared';
import type { Rec } from './shared';
import type { SectionProps } from './OverviewSection';

type Granularity = 'hour' | 'day' | 'week' | 'month' | 'year';

const GRANULARITIES: { id: Granularity; label: string }[] = [
  { id: 'hour', label: 'Saatlik' },
  { id: 'day', label: 'Günlük' },
  { id: 'week', label: 'Haftalık' },
  { id: 'month', label: 'Aylık' },
  { id: 'year', label: 'Yıllık' },
];

const METRICS: { key: string; label: string; kind: 'money' | 'coins' | 'count' }[] = [
  { key: 'gross_payments_minor', label: 'Brüt ödeme geliri', kind: 'money' },
  { key: 'coin_sales_minor', label: 'Coin satışı (nakit)', kind: 'money' },
  { key: 'call_commission_minor', label: 'Görüşme komisyonu', kind: 'money' },
  { key: 'platform_coin_revenue_minor', label: 'Coin tüketim geliri', kind: 'money' },
  { key: 'platform_net_earnings_minor', label: 'Platform net kazancı', kind: 'money' },
  { key: 'estimated_platform_net_earnings_minor', label: 'Tahmini platform net kazancı', kind: 'money' },
  { key: 'refunds_minor', label: 'İadeler', kind: 'money' },
  { key: 'fees_known_minor', label: 'Ödeme kesintileri (gerçek)', kind: 'money' },
  { key: 'agency_commission_minor', label: 'Ajans komisyonları', kind: 'money' },
  { key: 'coins_purchased', label: 'Satın alınan coin', kind: 'coins' },
  { key: 'coins_spent', label: 'Harcanan coin', kind: 'coins' },
  { key: 'call_count', label: 'Görüşme sayısı', kind: 'count' },
];

function addDays(dateStr: string, days: number): string {
  const [y, m, dd] = dateStr.slice(0, 10).split('-').map(Number);
  const dtObj = new Date(Date.UTC(y, m - 1, dd + days));
  return dtObj.toISOString().slice(0, 10);
}

function bucketDateRange(bucket: Rec, granularity: Granularity, tz: string): { from: string; to: string; hourFrom: number | null; hourTo: number | null } {
  const base = String(bucket.date ?? bucket.bucket ?? '').slice(0, 10);
  if (granularity === 'hour') {
    const ts = bucket.timestamp ? formatTimeInTz(bucket.timestamp, tz) : '';
    const hour = ts ? Number(ts.split(':')[0]) : null;
    return { from: base, to: base, hourFrom: Number.isFinite(hour as number) ? hour : null, hourTo: Number.isFinite(hour as number) ? hour : null };
  }
  if (granularity === 'week') return { from: base, to: addDays(base, 6), hourFrom: null, hourTo: null };
  if (granularity === 'month') {
    const [y, m] = base.split('-').map(Number);
    const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    return { from: base, to: last, hourFrom: null, hourTo: null };
  }
  if (granularity === 'year') return { from: `${base.slice(0, 4)}-01-01`, to: `${base.slice(0, 4)}-12-31`, hourFrom: null, hourTo: null };
  return { from: base, to: base, hourFrom: null, hourTo: null };
}

export function IncomeAnalysisSection({}: SectionProps) {
  const { state, filtersFor, hFrom, hTo } = useFinanceFilters();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('finance.center.manage');
  const [granularity, setGranularity] = useState<Granularity>('day');
  const [metric, setMetric] = useState('gross_payments_minor');
  const [selectedBucket, setSelectedBucket] = useState<Rec | null>(null);
  const [closureDate, setClosureDate] = useState('');
  const [closureBusy, setClosureBusy] = useState(false);
  const [closureMsg, setClosureMsg] = useState<string | null>(null);

  const filterKey = JSON.stringify([state.from, state.to, state.timezone, hFrom, hTo, filtersFor()]);

  const series = useAsync(
    () =>
      rpc<Rec>('finance_income_series', {
        p_from: state.from,
        p_to: state.to,
        p_granularity: granularity,
        p_timezone: state.timezone,
        p_hour_from: hFrom,
        p_hour_to: hTo,
        p_filters: filtersFor(),
      }),
    [filterKey, granularity],
  );

  const daily = useAsync(
    () =>
      rpc<Rec>('finance_daily_report', {
        p_from: state.from,
        p_to: state.to,
        p_timezone: state.timezone,
        p_hour_from: hFrom,
        p_hour_to: hTo,
        p_filters: filtersFor(),
      }),
    [filterKey],
  );

  const rankings = useAsync(
    () =>
      rpc<Rec>('finance_rankings', {
        p_from: state.from,
        p_to: state.to,
        p_timezone: state.timezone,
        p_hour_from: hFrom,
        p_hour_to: hTo,
        p_filters: filtersFor(),
        p_limit: 10,
      }),
    [filterKey],
  );

  const closures = useAsync(
    () =>
      rpc<Rec>('finance_daily_closures_list', {
        p_from: state.from,
        p_to: state.to,
        p_limit: 200,
        p_offset: 0,
      }),
    [state.from, state.to],
  );

  const bucketDetail = useAsync(
    () => {
      if (!selectedBucket) return Promise.resolve(null);
      const range = bucketDateRange(selectedBucket, granularity, state.timezone);
      return rpc<Rec>('finance_ledger', {
        p_from: range.from,
        p_to: range.to,
        p_timezone: state.timezone,
        p_hour_from: range.hourFrom,
        p_hour_to: range.hourTo,
        p_filters: filtersFor(),
        p_limit: 100,
        p_offset: 0,
      });
    },
    [selectedBucket, granularity, state.timezone, filterKey],
  );

  const metricDef = METRICS.find((m) => m.key === metric) ?? METRICS[0];
  const fmtMetric = (v: number) => (metricDef.kind === 'money' ? money(v) : num(v));

  const points = useMemo(
    () =>
      ((series.data?.buckets ?? []) as Rec[]).map((b) => ({
        label: b.label ?? b.date ?? b.bucket,
        sublabel: b.short_label ?? b.label ?? b.date,
        value: Number(b[metric] ?? 0),
        meta: `Brüt: ${money(b.gross_payments_minor)} · Coin tüketim geliri: ${money(b.platform_coin_revenue_minor)}`,
        raw: b,
      })),
    [series.data, metric],
  );

  const buckets = (series.data?.buckets ?? []) as Rec[];
  const totals = (daily.data?.totals ?? {}) as Rec;

  const runClosure = async (fn: () => Promise<Rec>) => {
    setClosureBusy(true);
    setClosureMsg(null);
    try {
      const res = await fn();
      setClosureMsg(JSON.stringify(res));
      closures.reload();
    } catch (err) {
      setClosureMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setClosureBusy(false);
    }
  };

  const rankingLists = (rankings.data?.lists ?? {}) as Record<string, Rec>;

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <Card
        title="Gelir grafikleri"
        subtitle="Saatlik, günlük, haftalık, aylık ve yıllık gelir serileri — yalnızca gerçek kayıtlardan. Bir çubuğa tıklayarak o dönemin işlem defterini açın."
        actions={
          <div className="row wrap gap" style={{ alignItems: 'center' }}>
            <label className="inline-field">
              <span>Kırılım</span>
              <select value={granularity} onChange={(e) => setGranularity(e.target.value as Granularity)}>
                {GRANULARITIES.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="inline-field">
              <span>Gösterge</span>
              <select value={metric} onChange={(e) => setMetric(e.target.value)}>
                {METRICS.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        }
      >
        <Tabs
          tabs={GRANULARITIES.map((g) => ({ id: g.id, label: g.label }))}
          active={granularity}
          onChange={(id) => setGranularity(id)}
        />
        {series.loading && !series.data && <Loading label="Gelir serisi yükleniyor…" />}
        {series.error && <ErrorBox error={series.error} onRetry={series.reload} />}
        {series.data && (
          <div style={{ marginTop: 12 }}>
            <Note tone="info" icon="info" title={`${metricDef.label} · ${series.data.range?.from_date} – ${series.data.range?.to_date} · ${series.data.range?.timezone}`}>
              Para birimi USD ağırlıklıdır; farklı para birimleri karıştırılmaz. Platform net kazancı, maliyet verisi eksikse kesinleşmez ve boş görünebilir.
            </Note>
            <BarChart
              points={points}
              height={250}
              formatValue={(v) => fmtMetric(v)}
              onSelect={(_point, index) => {
                const raw = buckets[index];
                if (raw) setSelectedBucket(raw);
              }}
            />
            <div className="row wrap gap" style={{ marginTop: 10 }}>
              {(series.data.totals ?? null) && (
                <>
                  <span className="badge gray">Toplam brüt: {money(series.data.totals.gross_payments_minor)}</span>
                  <span className="badge gray">Toplam coin tüketim geliri: {money(series.data.totals.platform_coin_revenue_minor)}</span>
                  <span className="badge gray">Toplam iade: {money(series.data.totals.refunds_minor)}</span>
                  <span className="badge gray">Toplam coin satışı: {money(series.data.totals.coin_sales_minor)}</span>
                </>
              )}
              <span className="muted" style={{ fontSize: 12 }}>Toplam {num(buckets.length)} dönem</span>
            </div>
          </div>
        )}
      </Card>

      <Card
        title="Günlük gelir raporu"
        subtitle="Tarih | Coin Satışı | Görüşme Geliri | Diğer Gelir | Net Platform Geliri — seçilen saat dilimine göre"
        actions={
          <ActionMenu
            disabled={!daily.data}
            items={[
              {
                id: 'csv',
                label: 'CSV',
                icon: 'download',
                onSelect: () =>
                  exportTableCsv(
                    `sigo-gunluk-gelir-${state.from}_${state.to}.csv`,
                    [
                      { label: 'Tarih', value: (r) => r.date },
                      { label: 'Coin satışı (USD cent)', value: (r) => r.coin_sales_minor },
                      { label: 'Görüşme geliri (USD cent)', value: (r) => r.call_commission_minor },
                      { label: 'Diğer gelir (USD cent)', value: (r) => r.other_revenue_minor },
                      { label: 'Platform coin tüketim geliri (USD cent)', value: (r) => r.platform_coin_revenue_minor },
                      { label: 'İade (USD cent)', value: (r) => r.refunds_minor },
                      { label: 'Net ödeme geliri (USD cent)', value: (r) => r.net_payment_revenue_minor ?? '' },
                      { label: 'Platform net kazancı (USD cent)', value: (r) => r.platform_net_earnings_minor ?? '' },
                      { label: 'Tahmini net (USD cent)', value: (r) => r.estimated_platform_net_earnings_minor },
                      { label: 'Coin satın alınan', value: (r) => r.coins_purchased },
                      { label: 'Coin harcanan', value: (r) => r.coins_spent },
                    ],
                    (daily.data?.rows ?? []) as Rec[],
                    { report: 'daily' },
                  ),
              },
              {
                id: 'xlsx',
                label: 'Excel',
                icon: 'download',
                onSelect: () =>
                  exportTableXlsx(
                    `sigo-gunluk-gelir-${state.from}_${state.to}.xlsx`,
                    'Günlük Gelir',
                    [
                      ['Tarih', 'Coin Satışı (minor)', 'Görüşme Geliri (minor)', 'Diğer Gelir (minor)', 'Coin Tüketim Geliri (minor)', 'İade (minor)', 'Net Ödeme Geliri (minor)', 'Platform Net Kazanç (minor)', 'Tahmini Net (minor)', 'Coin Satın Alınan', 'Coin Harcanan'],
                      ...((daily.data?.rows ?? []) as Rec[]).map((r) => [
                        r.date,
                        Number(r.coin_sales_minor ?? 0),
                        Number(r.call_commission_minor ?? 0),
                        Number(r.other_revenue_minor ?? 0),
                        Number(r.platform_coin_revenue_minor ?? 0),
                        Number(r.refunds_minor ?? 0),
                        r.net_payment_revenue_minor === null || r.net_payment_revenue_minor === undefined ? 'Eksik maliyet' : Number(r.net_payment_revenue_minor),
                        r.platform_net_earnings_minor === null || r.platform_net_earnings_minor === undefined ? 'Eksik maliyet' : Number(r.platform_net_earnings_minor),
                        Number(r.estimated_platform_net_earnings_minor ?? 0),
                        Number(r.coins_purchased ?? 0),
                        Number(r.coins_spent ?? 0),
                      ]),
                    ],
                    { report: 'daily' },
                  ),
              },
            ]}
          />
        }
      >
        {daily.loading && !daily.data && <Loading label="Günlük rapor hazırlanıyor…" />}
        {daily.error && <ErrorBox error={daily.error} onRetry={daily.reload} />}
        {daily.data && (
          <div style={{ display: 'grid', gap: 14 }}>
            <Tiles
              items={[
                { label: 'Coin satışı (nakit)', value: money(totals.coin_sales_minor), hint: `${num(totals.payments_count)} başarılı ödeme`, tone: 'accent' },
                { label: 'Görüşme komisyonu', value: money(totals.call_commission_minor), hint: 'Gerçekleşmiş platform komisyonu' },
                { label: 'Diğer gelir (hediye/çerçeve/fotoğraf)', value: money(totals.other_revenue_minor), hint: `Hediye ${money(totals?.other_breakdown?.gifts_minor)} · Çerçeve ${money(totals?.other_breakdown?.frames_minor)} · Fotoğraf ${money(totals?.other_breakdown?.private_photos_minor)}` },
                { label: 'Coin tüketim geliri', value: money(totals.platform_coin_revenue_minor), hint: 'Görüşme + diğer platform payı' },
                { label: 'İadeler', value: money(totals.refunds_minor), tone: Number(totals.refunds_minor) > 0 ? 'warning' : 'default' },
                {
                  label: 'Net ödeme geliri',
                  value: totals.net_payment_revenue_minor === null || totals.net_payment_revenue_minor === undefined ? 'Eksik maliyet bilgisi' : money(totals.net_payment_revenue_minor),
                  hint: `Tahmini: ${money(totals.estimated_net_payment_revenue_minor)} · Eksik kayıt: ${num(totals.fees_missing_count)}`,
                  tone: totals.net_payment_revenue_minor === null ? 'warning' : 'positive',
                },
                {
                  label: 'Platform net kazancı',
                  value: totals.platform_net_earnings_minor === null || totals.platform_net_earnings_minor === undefined ? 'Eksik maliyet bilgisi' : money(totals.platform_net_earnings_minor),
                  hint: `Tahmini: ${money(totals.estimated_platform_net_earnings_minor)}`,
                  tone: totals.platform_net_earnings_minor === null ? 'warning' : 'positive',
                },
                { label: 'Coin hareketi (alınan / harcanan)', value: `${num(totals.coins_purchased)} / ${num(totals.coins_spent)}`, hint: `Bonus: ${num(totals.coins_bonus)}` },
              ]}
            />
            <DataTable
              rows={(daily.data.rows ?? []) as Rec[]}
              rowKey={(r) => String(r.date)}
              maxHeight={520}
              columns={[
                { key: 'date', label: 'Tarih', render: (r) => <strong>{d(r.date)}</strong> },
                { key: 'coin_sales', label: 'Coin satışı', align: 'right', render: (r) => money(r.coin_sales_minor) },
                { key: 'call', label: 'Görüşme geliri', align: 'right', render: (r) => money(r.call_commission_minor) },
                { key: 'other', label: 'Diğer gelir', align: 'right', render: (r) => money(r.other_revenue_minor) },
                { key: 'platform_coin', label: 'Coin tüketim geliri', align: 'right', render: (r) => money(r.platform_coin_revenue_minor) },
                { key: 'refund', label: 'İade', align: 'right', render: (r) => money(r.refunds_minor) },
                {
                  key: 'net',
                  label: 'Net platform geliri',
                  align: 'right',
                  render: (r) =>
                    r.platform_net_earnings_minor === null || r.platform_net_earnings_minor === undefined ? (
                      <StatusBadge status="missing_cost" label="Eksik maliyet" />
                    ) : (
                      <span>
                        <strong>{money(r.platform_net_earnings_minor)}</strong>
                        <div className="muted" style={{ fontSize: 11 }}>Tahmini: {money(r.estimated_platform_net_earnings_minor)}</div>
                      </span>
                    ),
                },
                { key: 'coins', label: 'Coin (alınan / harcanan)', align: 'right', render: (r) => `${num(r.coins_purchased)} / ${num(r.coins_spent)}` },
              ]}
            />
            {daily.data.definitions && (
              <div className="muted" style={{ fontSize: 12 }}>
                {Object.entries(daily.data.definitions as Record<string, string>).map(([k, v]) => (
                  <div key={k}>
                    <strong>{k}:</strong> {v}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Card>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 18 }}>
        <Card
          title="Sıralamalar"
          subtitle="Coin harcaması ile nakit gelir sıralamaları ayrı hesaplanır; birbirine eklenmez."
          actions={
            <button className="btn small" onClick={rankings.reload}>
              Yenile
            </button>
          }
        >
          {rankings.loading && !rankings.data && <Loading label="Sıralamalar yükleniyor…" />}
          {rankings.error && <ErrorBox error={rankings.error} onRetry={rankings.reload} />}
          {rankings.data && (
            <div style={{ display: 'grid', gap: 16 }}>
              {Object.entries(rankingLists).map(([key, list]) => {
                const rows = (list.rows ?? []) as Rec[];
                const unit = 'minor';
                const fmt = (v: unknown) => {
                  const u = list.unit;
                  if (u === 'minor') return money(v as number);
                  if (u === 'seconds') return duration(Number(v));
                  if (u === 'coins') return `${num(v as number)} coin`;
                  return num(v as number);
                };
                void unit;
                return (
                  <div key={key}>
                    <h3 style={{ margin: '0 0 4px', fontSize: 14 }}>{list.title}</h3>
                    <div className="muted" style={{ fontSize: 11.5, marginBottom: 6 }}>{list.definition}</div>
                    {rows.length === 0 ? (
                      <div className="muted" style={{ fontSize: 12 }}>Bu dönemde veri yok.</div>
                    ) : (
                      <DataTable
                        rows={rows}
                        rowKey={(r) => `${key}-${r.rank}`}
                        columns={[
                          { key: 'rank', label: '#', render: (r) => <strong>{r.rank}</strong> },
                          {
                            key: 'user',
                            label: key === 'highest_commission_calls' ? 'Görüşme' : key === 'top_agencies' ? 'Ajans' : 'Kullanıcı',
                            render: (r) => {
                              if (key === 'highest_commission_calls') {
                                return (
                                  <div>
                                    <div>@{r.caller_username ?? '—'} → @{r.callee_username ?? '—'}</div>
                                    <div className="muted" style={{ fontSize: 11 }}>{dt(r.created_at)} · {duration(r.duration_seconds)}</div>
                                  </div>
                                );
                              }
                              if (key === 'top_agencies') return <strong>{r.name}</strong>;
                              return (
                                <div>
                                  <div><strong>@{r.username ?? '—'}</strong></div>
                                  <div className="muted" style={{ fontSize: 11 }}>{r.country_code ?? '—'}</div>
                                </div>
                              );
                            },
                          },
                          { key: 'value', label: list.metric ?? 'Değer', align: 'right', render: (r) => <strong>{fmt(r.value)}</strong> },
                        ]}
                      />
                    )}
                  </div>
                );
              })}
              <div className="muted" style={{ fontSize: 12 }}>
                {(rankings.data.notes?.currency ?? '')} {(rankings.data.notes?.mixing_warning ?? '')}
              </div>
            </div>
          )}
        </Card>

        <Card
          title="Günlük otomatik finansal kapanış"
          subtitle="Kapanmış günlük raporlar değiştirilemez/silinemez. Sonradan gelen iadeler veya düzeltmeler ayrı hareket olarak gerçekleştiği günün raporuna yansır."
          actions={
            <button className="btn small" onClick={closures.reload}>
              Yenile
            </button>
          }
        >
          {closures.loading && !closures.data && <Loading label="Kapanışlar yükleniyor…" />}
          {closures.error && <ErrorBox error={closures.error} onRetry={closures.reload} />}
          {closures.data && (
            <div style={{ display: 'grid', gap: 12 }}>
              <div className="row wrap gap" style={{ alignItems: 'center' }}>
                <span className="badge blue">Rapor saat dilimi: {closures.data.reporting_timezone}</span>
                {((closures.data.cron_job ?? []) as Rec[]).map((j) => (
                  <span key={j.jobname} className={`badge ${j.active ? 'green' : 'red'}`}>
                    Cron: {j.jobname} · {j.schedule} · {j.active ? 'aktif' : 'pasif'}
                  </span>
                ))}
              </div>
              {closures.data.notes && (
                <div className="muted" style={{ fontSize: 12 }}>
                  <div><strong>Değişmezlik:</strong> {closures.data.notes.immutable}</div>
                  <div><strong>Net durumu:</strong> {closures.data.notes.net_status}</div>
                </div>
              )}
              {!canManage && <Note tone="info" icon="lock">Kapanış oluşturma yalnızca finans yönetimi yetkisine sahip adminler tarafından yapılabilir.</Note>}
              {canManage && (
                <div className="row wrap gap" style={{ alignItems: 'flex-end' }}>
                  <label className="inline-field">
                    <span>Gün</span>
                    <input type="date" value={closureDate} max={state.to} onChange={(e) => setClosureDate(e.target.value)} />
                  </label>
                  <button
                    className="btn small primary"
                    disabled={closureBusy || !closureDate}
                    onClick={() => runClosure(() => rpc<Rec>('finance_run_daily_closure', { p_date: closureDate, p_timezone: state.timezone }))}
                  >
                    Kapanışı çalıştır
                  </button>
                  <button
                    className="btn small"
                    disabled={closureBusy}
                    onClick={() => runClosure(() => rpc<Rec>('finance_ensure_daily_closures', { p_days: 90 }))}
                  >
                    Son 90 günü kapat
                  </button>
                </div>
              )}
              {closureMsg && <div className="alert">{closureMsg}</div>}
              <Tiles
                items={[
                  { label: 'Kapanan gün', value: num(closures.data.totals?.days), hint: `${closures.data.range?.from_date} – ${closures.data.range?.to_date}` },
                  { label: 'Brüt tahsilat', value: money(closures.data.totals?.gross_payments_minor), tone: 'accent' },
                  { label: 'İadeler', value: money(closures.data.totals?.refunds_minor) },
                  { label: 'Net ödeme geliri (gerçekleşen)', value: money(closures.data.totals?.net_payment_revenue_minor), hint: `Eksik maliyet kaydı: ${num(closures.data.totals?.fees_missing_count)} · Tahmini: ${money(closures.data.totals?.fees_estimated_minor)}` },
                  { label: 'Görüşme komisyonu', value: money(closures.data.totals?.call_commission_minor) },
                  { label: 'Ajans komisyonu', value: money(closures.data.totals?.agency_commission_minor) },
                  { label: 'Coin hareketi (alınan / harcanan)', value: `${num(closures.data.totals?.coins_purchased)} / ${num(closures.data.totals?.coins_spent)}` },
                ]}
              />
              <DataTable
                rows={(closures.data.rows ?? []) as Rec[]}
                rowKey={(r) => String(r.summary_date)}
                maxHeight={360}
                emptyTitle="Henüz kapanış kaydı yok"
                emptyHint="Cron her saat başı son günü kapatmayı dener. Yetkili admin manuel kapanış çalıştırabilir."
                columns={[
                  { key: 'date', label: 'Gün', render: (r) => <strong>{d(r.summary_date)}</strong> },
                  { key: 'gross', label: 'Brüt', align: 'right', render: (r) => money(r.gross_payments_minor) },
                  { key: 'refund', label: 'İade', align: 'right', render: (r) => money(r.refunds_minor) },
                  {
                    key: 'net',
                    label: 'Net tahsilat',
                    align: 'right',
                    render: (r) =>
                      r.net_payment_revenue_minor === null || r.net_payment_revenue_minor === undefined ? (
                        <StatusBadge status="missing_cost" label="Eksik maliyet" />
                      ) : (
                        money(r.net_payment_revenue_minor)
                      ),
                  },
                  { key: 'call', label: 'Görüşme kom.', align: 'right', render: (r) => money(r.call_commission_minor) },
                  { key: 'agency', label: 'Ajans kom.', align: 'right', render: (r) => money(r.agency_commission_minor) },
                  { key: 'coins', label: 'Coin (alınan / harcanan)', align: 'right', render: (r) => `${num(r.coins_purchased)} / ${num(r.coins_spent)}` },
                  { key: 'tx', label: 'İşlem', align: 'right', render: (r) => num(r.tx_count) },
                  { key: 'closed', label: 'Kapanış', render: (r) => <span className="muted" style={{ fontSize: 11 }}>{dt(r.created_at ?? r.closed_at)}</span> },
                ]}
              />
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={!!selectedBucket}
        title={`Dönem detayı: ${selectedBucket?.label ?? selectedBucket?.date ?? ''}`}
        subtitle={`Bu dönemdeki finansal işlem defteri kayıtları · ${state.from} – ${state.to} filtreleriyle uyumlu`}
        onClose={() => setSelectedBucket(null)}
        wide
      >
        {selectedBucket && (
          <div style={{ display: 'grid', gap: 12 }}>
            <Tiles
              items={[
                { label: 'Brüt ödeme', value: money(selectedBucket.gross_payments_minor) },
                { label: 'Coin satışı', value: money(selectedBucket.coin_sales_minor) },
                { label: 'Görüşme komisyonu', value: money(selectedBucket.call_commission_minor) },
                { label: 'Platform coin tüketim geliri', value: money(selectedBucket.platform_coin_revenue_minor) },
                { label: 'İade', value: money(selectedBucket.refunds_minor) },
                {
                  label: 'Platform net kazancı',
                  value: selectedBucket.platform_net_earnings_minor === null || selectedBucket.platform_net_earnings_minor === undefined ? 'Eksik maliyet bilgisi' : money(selectedBucket.platform_net_earnings_minor),
                  hint: `Tahmini: ${money(selectedBucket.estimated_platform_net_earnings_minor)}`,
                },
                { label: 'Coin (satın alınan / harcanan)', value: `${num(selectedBucket.coins_purchased)} / ${num(selectedBucket.coins_spent)}`, hint: `Bonus: ${num(selectedBucket.coins_bonus)}` },
              ]}
            />
            {bucketDetail.loading && !bucketDetail.data && <Loading label="İşlemler yükleniyor…" />}
            {bucketDetail.error && <ErrorBox error={bucketDetail.error} onRetry={bucketDetail.reload} />}
            {bucketDetail.data && (
              <DataTable
                rows={(bucketDetail.data.rows ?? []) as Rec[]}
                rowKey={(r) => String(r.entry_id)}
                maxHeight={420}
                columns={[
                  { key: 'time', label: 'Zaman', render: (r) => <span style={{ fontSize: 12 }}>{formatTimeInTz(r.occurred_at, state.timezone)}</span> },
                  { key: 'group', label: 'Grup', render: (r) => <StatusBadge status={r.entry_group} label={r.entry_group} /> },
                  { key: 'type', label: 'Tür', render: (r) => <span style={{ fontSize: 11.5 }}>{r.txn_type}</span> },
                  { key: 'user', label: 'Kullanıcı', render: (r) => <span>@{r.user_name ?? '—'}</span> },
                  {
                    key: 'amount',
                    label: 'Tutar / Coin',
                    align: 'right',
                    render: (r) => (
                      <div>
                        {r.amount_minor !== null && r.amount_minor !== undefined && <div>{money(r.amount_minor, r.currency ?? 'USD')}</div>}
                        {r.coin_amount !== null && r.coin_amount !== undefined && <div className="muted" style={{ fontSize: 11 }}>{Number(r.coin_amount) > 0 ? '+' : ''}{num(r.coin_amount)} coin</div>}
                      </div>
                    ),
                  },
                  { key: 'status', label: 'Durum', render: (r) => <StatusBadge status={r.status} /> },
                  { key: 'desc', label: 'Açıklama', render: (r) => <span style={{ fontSize: 11.5 }}>{r.description ?? '—'}</span> },
                ]}
              />
            )}
            <div className="muted" style={{ fontSize: 12 }}>
              Not: Yalnızca ilk 100 kayıt gösterilir. Saatlik kırılımda ilgili saat dilimi (admin panelinde seçilen IANA saat dilimi) kullanılır.
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
