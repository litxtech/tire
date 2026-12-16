import { useEffect, useState } from 'react';
import { rpc } from '../../lib/rpc';
import { useAsync } from '../../lib/hooks';
import { useAuth } from '../../auth/AuthProvider';
import { Card, ErrorBox, InfoBanner, Loading, Pager, Tabs } from '../../components/ui';
import { useFinanceFilters } from './filters';
import { DataTable, StatusBadge, Tiles, dt, exportTableCsv, exportTableXlsx, logFinanceAction, money, num } from './shared';
import type { Rec } from './shared';
import type { SectionProps } from './OverviewSection';

const LIMIT = 50;

type PayTab = 'refunds' | 'withdrawals' | 'reconciliation' | 'fees' | 'anomalies';

const PAY_TABS: PayTab[] = ['refunds', 'withdrawals', 'reconciliation', 'fees', 'anomalies'];

const WITHDRAWAL_STATUSES: { id: string; label: string }[] = [
  { id: '', label: 'Tümü' },
  { id: 'pending', label: 'Bekleyen' },
  { id: 'completed', label: 'Tamamlanan' },
  { id: 'failed', label: 'Başarısız / iptal' },
];

const WITHDRAWAL_STATUS_LABEL: Record<string, string> = {
  pending: 'Bekleyen',
  under_review: 'İncelemede',
  approved: 'Onaylı',
  processing: 'İşlemde',
  completed: 'Tamamlandı',
  failed: 'Başarısız',
  rejected: 'Reddedildi',
  cancelled: 'İptal edildi',
};

const ALERT_SETTING_FIELDS: { key: string; label: string; hint?: string }[] = [
  { key: 'large_payment_minor', label: 'Büyük ödeme eşiği (minor)', hint: 'Örn. 10000 = 100.00' },
  { key: 'failed_payment_count_threshold', label: 'Başarısız ödeme sayısı eşiği', hint: 'Pencere içinde kaç başarısız ödeme uyarı üretir' },
  { key: 'failed_payment_window_minutes', label: 'Başarısız ödeme penceresi (dk)' },
  { key: 'revenue_drop_pct', label: 'Gelir düşüşü eşiği (%)', hint: 'Önceki döneme göre yüzde düşüş' },
  { key: 'refund_spike_minor', label: 'İade artışı tutar eşiği (minor)' },
  { key: 'refund_spike_count', label: 'İade artışı adet eşiği' },
  { key: 'large_coin_delta', label: 'Büyük coin hareketi eşiği (coin)' },
  { key: 'velocity_count', label: 'Hızlı işlem adet eşiği', hint: 'Aynı kullanıcı için pencere içindeki hareket sayısı' },
  { key: 'velocity_window_minutes', label: 'Hızlı işlem penceresi (dk)' },
];

const ALERT_LABEL: Record<string, string> = {
  large_payment: 'Büyük ödeme',
  failed_payment_spike: 'Başarısız ödeme artışı',
  revenue_drop: 'Gelir düşüşü',
  refund_spike: 'İade artışı',
  suspicious_coin_movement: 'Şüpheli coin hareketi',
  abnormal_coin_velocity: 'Anormal işlem hızı',
  call_coin_inconsistency: 'Görüşme–coin tutarsızlığı',
  spend_without_call: 'Görüşme kaydı olmadan harcama',
  paid_without_coins: 'Ödeme başarılı, coin yüklenmemiş',
  coin_credit_mismatch: 'Coin yükleme uyuşmazlığı',
  orphan_credit: 'Sahipsiz coin yüklemesi',
};

export function PaymentsRefundsSection({ drillExtra }: SectionProps) {
  const initialSub = typeof drillExtra?.subTab === 'string' && PAY_TABS.includes(drillExtra.subTab as PayTab)
    ? (drillExtra.subTab as PayTab)
    : 'refunds';
  const initialWithdrawalStatus = typeof drillExtra?.withdrawalStatus === 'string' ? drillExtra.withdrawalStatus : '';
  const [tab, setTab] = useState<PayTab>(initialSub);
  const [withdrawalStatus, setWithdrawalStatus] = useState(initialWithdrawalStatus);

  useEffect(() => {
    if (!drillExtra) return;
    if (typeof drillExtra.subTab === 'string' && PAY_TABS.includes(drillExtra.subTab as PayTab)) {
      setTab(drillExtra.subTab as PayTab);
    }
    if (typeof drillExtra.withdrawalStatus === 'string') {
      setWithdrawalStatus(drillExtra.withdrawalStatus);
    } else if (drillExtra.subTab === 'withdrawals') {
      setWithdrawalStatus('');
    }
  }, [drillExtra]);

  useEffect(() => {
    if (tab === 'withdrawals') logFinanceAction('view_withdrawals', 'finance_center', null, { section: 'payments' });
    if (tab === 'reconciliation') logFinanceAction('view_reconciliation', 'finance_center', null, { section: 'payments' });
    if (tab === 'anomalies') logFinanceAction('view_anomalies', 'finance_center', null, { section: 'payments' });
  }, [tab]);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Tabs<PayTab>
        tabs={[
          { id: 'refunds', label: 'Ödemeler ve İadeler' },
          { id: 'withdrawals', label: 'Para Çekme' },
          { id: 'reconciliation', label: 'Mutabakat (sağlayıcı ↔ iç kayıt)' },
          { id: 'fees', label: 'Ücret Kayıtları' },
          { id: 'anomalies', label: 'Finansal Anomali Uyarıları' },
        ]}
        active={tab}
        onChange={setTab}
      />
      {tab === 'refunds' && <RefundsTab />}
      {tab === 'withdrawals' && <WithdrawalsTab statusFilter={withdrawalStatus} onStatusFilterChange={setWithdrawalStatus} />}
      {tab === 'reconciliation' && <ReconciliationTab />}
      {tab === 'fees' && <FeesTab />}
      {tab === 'anomalies' && <AnomaliesTab />}
    </div>
  );
}

/* --------------------------------------------------------------- withdrawals */

function WithdrawalsTab({ statusFilter, onStatusFilterChange }: { statusFilter: string; onStatusFilterChange: (value: string) => void }) {
  const { state, filtersFor, hFrom, hTo } = useFinanceFilters();
  const [offset, setOffset] = useState(0);
  const filterKey = JSON.stringify([state.from, state.to, state.timezone, hFrom, hTo, filtersFor(), statusFilter]);
  useEffect(() => setOffset(0), [filterKey]);

  const q = useAsync(
    () => {
      const extra: Record<string, unknown> = {};
      if (statusFilter) extra.withdrawal_status = statusFilter;
      return rpc<Rec>('finance_withdrawals', {
        p_from: state.from,
        p_to: state.to,
        p_timezone: state.timezone,
        p_hour_from: hFrom,
        p_hour_to: hTo,
        p_filters: filtersFor(extra),
        p_limit: LIMIT,
        p_offset: offset,
      });
    },
    [filterKey, offset],
  );
  const rows = (q.data?.rows ?? []) as Rec[];
  const totals = (q.data?.totals ?? {}) as Rec;

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <InfoBanner title="Para çekme talepleri" tone="info">
        Kullanıcı ve ajans para çekme taleplerinin gerçek kayıtları. Bekleyen, işlemde, tamamlanan ve başarısız talepler tarih aralığı ve birleşik filtrelerle listelenir.
      </InfoBanner>
      <div className="row wrap gap">
        {WITHDRAWAL_STATUSES.map((s) => (
          <button
            key={s.id || 'all'}
            type="button"
            className={`btn small ${statusFilter === s.id ? '' : 'subtle'}`}
            onClick={() => onStatusFilterChange(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>
      {q.loading && !q.data && <Loading label="Para çekme talepleri yükleniyor…" />}
      {q.error && <ErrorBox error={q.error} onRetry={q.reload} />}
      {q.data && (
        <Card
          title={`Para çekme talepleri (${num(q.data.total_count)})`}
          actions={
            <div className="row wrap gap">
              <button
                className="btn small"
                disabled={!rows.length}
                onClick={() =>
                  exportTableCsv(
                    'sigo-para-cekme-talepleri.csv',
                    [
                      { label: 'Talep ID', value: (r) => r.withdrawal_id },
                      { label: 'Kullanıcı ID', value: (r) => r.user_id },
                      { label: 'Kullanıcı', value: (r) => r.username },
                      { label: 'Public ID', value: (r) => r.public_id },
                      { label: 'Ülke', value: (r) => r.country_code },
                      { label: 'Tutar (minor)', value: (r) => r.amount_minor },
                      { label: 'Para birimi', value: (r) => r.currency },
                      { label: 'Durum', value: (r) => r.status },
                      { label: 'Sağlayıcı', value: (r) => r.provider },
                      { label: 'Sağlayıcı referansı', value: (r) => r.provider_reference },
                      { label: 'Müşteri referansı', value: (r) => r.client_reference },
                      { label: 'Hata nedeni', value: (r) => r.failure_reason },
                      { label: 'Talep zamanı', value: (r) => r.requested_at },
                      { label: 'Çözüm zamanı', value: (r) => r.resolved_at },
                      { label: 'Güncelleme', value: (r) => r.updated_at },
                    ],
                    rows,
                    { report: 'withdrawals' },
                  )
                }
              >
                CSV indir
              </button>
              <button
                className="btn small"
                disabled={!rows.length}
                onClick={() =>
                  exportTableXlsx(
                    'sigo-para-cekme-talepleri.xlsx',
                    'Para Çekme',
                    [
                      ['Talep ID', 'Kullanıcı', 'Ülke', 'Tutar (minor)', 'Para birimi', 'Durum', 'Sağlayıcı', 'Sağlayıcı referansı', 'Talep zamanı', 'Çözüm zamanı'],
                      ...rows.map((r) => [r.withdrawal_id, r.username, r.country_code, Number(r.amount_minor ?? 0), r.currency, r.status, r.provider, r.provider_reference, r.requested_at, r.resolved_at ?? '']),
                    ],
                    { report: 'withdrawals' },
                  )
                }
              >
                Excel indir
              </button>
            </div>
          }
        >
          <div style={{ display: 'grid', gap: 14 }}>
            <Tiles
              items={[
                { label: 'Toplam talep', value: `${num(totals.count)} / ${money(totals.amount_minor)}`, tone: 'accent' },
                { label: 'Bekleyen', value: `${num(totals.pending_count)} / ${money(totals.pending_minor)}`, tone: Number(totals.pending_count ?? 0) > 0 ? 'warning' : 'default' },
                { label: 'Tamamlanan', value: `${num(totals.completed_count)} / ${money(totals.completed_minor)}`, tone: 'positive' },
                { label: 'Başarısız / iptal', value: `${num(totals.failed_count)} / ${money(totals.failed_minor)}`, tone: Number(totals.failed_count ?? 0) > 0 ? 'warning' : 'default' },
              ]}
            />
            <DataTable
              rows={rows}
              rowKey={(r) => String(r.withdrawal_id)}
              maxHeight={580}
              emptyTitle="Para çekme talebi bulunamadı"
              columns={[
                { key: 'requested', label: 'Talep zamanı', render: (r) => dt(r.requested_at) },
                {
                  key: 'user',
                  label: 'Kullanıcı',
                  render: (r) => (
                    <div>
                      <strong>@{r.username ?? '—'}</strong>
                      <div className="muted" style={{ fontSize: 10.5 }}>{r.country_code ?? '—'} · {r.public_id ?? '—'}</div>
                    </div>
                  ),
                },
                { key: 'amount', label: 'Tutar', align: 'right', render: (r) => money(r.amount_minor, r.currency ?? 'USD') },
                {
                  key: 'status',
                  label: 'Durum',
                  render: (r) => (
                    <div>
                      <StatusBadge status={r.status} label={WITHDRAWAL_STATUS_LABEL[r.status] ?? r.status} />
                      {r.failure_reason && <div className="muted" style={{ fontSize: 10.5, marginTop: 2 }}>{r.failure_reason}</div>}
                    </div>
                  ),
                },
                {
                  key: 'method',
                  label: 'Sağlayıcı / referans',
                  render: (r) => (
                    <div>
                      <div>{r.provider ?? '—'}</div>
                      <div className="muted" style={{ fontSize: 10.5 }}>{r.provider_reference ?? r.client_reference ?? '—'}</div>
                      {r.payout_snapshot && <div className="muted" style={{ fontSize: 10.5 }}>{typeof r.payout_snapshot === 'string' ? r.payout_snapshot : JSON.stringify(r.payout_snapshot).slice(0, 90)}</div>}
                    </div>
                  ),
                },
                { key: 'resolved', label: 'Çözüm / güncelleme', render: (r) => (
                  <div>
                    <div>{dt(r.resolved_at)}</div>
                    <div className="muted" style={{ fontSize: 10.5 }}>{dt(r.updated_at)}</div>
                  </div>
                ) },
              ]}
            />
            <Pager total={Number(q.data.total_count ?? 0)} limit={LIMIT} offset={offset} onChange={setOffset} />
            {q.data.note && <div className="muted" style={{ fontSize: 11.5 }}>{q.data.note}</div>}
          </div>
        </Card>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ refunds */

function RefundsTab() {
  const { state, filtersFor, hFrom, hTo } = useFinanceFilters();
  const [offset, setOffset] = useState(0);
  const filterKey = JSON.stringify([state.from, state.to, state.timezone, hFrom, hTo, filtersFor()]);
  useEffect(() => setOffset(0), [filterKey]);

  const q = useAsync(
    () =>
      rpc<Rec>('finance_refunds', {
        p_from: state.from,
        p_to: state.to,
        p_timezone: state.timezone,
        p_hour_from: hFrom,
        p_hour_to: hTo,
        p_filters: filtersFor(),
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [filterKey, offset],
  );
  const rows = (q.data?.rows ?? []) as Rec[];
  const totals = (q.data?.totals ?? {}) as Rec;
  const ps = (q.data?.payments_summary ?? {}) as Rec;

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <InfoBanner title="İadeler ve iptaller" tone="info">
        Ödeme sağlayıcısı kayıtlarındaki gerçek iadeler; başarılı, başarısız, bekleyen ve iade edilmiş ödemelerin özeti. İadeler brüt gelirden düşülür (B bileşeni) ve ayrı hareket olarak izlenir.
      </InfoBanner>
      <Card
        title="Ödeme ve iade kayıtları"
        actions={
          <div className="row wrap gap">
            <button
              className="btn small"
              disabled={!q.data}
              onClick={() =>
                exportTableCsv(
                  'sigo-odeme-ve-iadeler.csv',
                  [
                    { label: 'İade ID', value: (r) => r.refund_id },
                    { label: 'Ödeme ID', value: (r) => r.payment_id },
                    { label: 'Kullanıcı', value: (r) => r.username },
                    { label: 'Kullanıcı ID', value: (r) => r.user_id },
                    { label: 'Ülke', value: (r) => r.country_code },
                    { label: 'Paket', value: (r) => r.package_name },
                    { label: 'Sağlayıcı', value: (r) => r.provider },
                    { label: 'Platform', value: (r) => r.platform },
                    { label: 'Ödeme durumu', value: (r) => r.payment_status },
                    { label: 'Para birimi', value: (r) => r.currency },
                    { label: 'Ödeme tutarı (minor)', value: (r) => r.payment_amount_minor },
                    { label: 'İade tutarı (minor)', value: (r) => r.refund_amount_minor },
                    { label: 'İade türü', value: (r) => r.refund_type },
                    { label: 'Sağlayıcı iade ID', value: (r) => r.provider_refund_id },
                    { label: 'Sağlayıcı ödeme ID', value: (r) => r.provider_payment_id },
                    { label: 'Ödeme zamanı', value: (r) => r.payment_paid_at ?? '' },
                    { label: 'İade zamanı', value: (r) => r.refunded_at ?? '' },
                    { label: 'Kesinti (minor)', value: (r) => r.fee_minor },
                    { label: 'Kesinti kaynağı', value: (r) => r.fee_source },
                  ],
                  rows,
                  { report: 'refunds_payments' },
                )
              }
            >
              CSV indir
            </button>
            <button
              className="btn small"
              disabled={!q.data}
              onClick={() =>
                exportTableXlsx(
                  'sigo-odeme-ve-iadeler.xlsx',
                  'Ödeme ve İadeler',
                  [
                    ['İade ID', 'Ödeme ID', 'Kullanıcı', 'Kullanıcı ID', 'Ülke', 'Paket', 'Sağlayıcı', 'Platform', 'Ödeme durumu', 'Para birimi', 'Ödeme tutarı (minor)', 'İade tutarı (minor)', 'İade türü', 'Sağlayıcı iade ID', 'Sağlayıcı ödeme ID', 'İade zamanı'],
                    ...rows.map((r) => [
                      r.refund_id,
                      r.payment_id,
                      r.username,
                      r.user_id,
                      r.country_code,
                      r.package_name,
                      r.provider,
                      r.platform,
                      r.payment_status,
                      r.currency,
                      Number(r.payment_amount_minor ?? 0),
                      Number(r.refund_amount_minor ?? 0),
                      r.refund_type,
                      r.provider_refund_id,
                      r.provider_payment_id,
                      r.refunded_at ?? '',
                    ]),
                  ],
                  { report: 'refunds_payments' },
                )
              }
            >
              Excel indir
            </button>
          </div>
        }
      >
        {q.loading && !q.data && <Loading label="Ödeme ve iade kayıtları yükleniyor…" />}
        {q.error && <ErrorBox error={q.error} onRetry={q.reload} />}
        {q.data && (
          <div style={{ display: 'grid', gap: 14 }}>
            <Tiles
              items={[
                { label: 'İade sayısı / tutarı', value: `${num(totals.refund_count)} / ${money(totals.refunds_minor)}`, hint: `Tam ${num(totals.full_refund_count)} · kısmi ${num(totals.partial_refund_count)} · iade edilen ödeme ${num(totals.refunded_payments_count)}`, tone: Number(totals.refunds_minor) > 0 ? 'warning' : 'default' },
                { label: 'Başarılı ödemeler', value: money(ps.paid_minor), hint: `${num(ps.paid_count)} ödeme`, tone: 'accent' },
                { label: 'Başarısız ödemeler', value: money(ps.failed_minor), hint: `${num(ps.failed_count)} işlem` },
                { label: 'Bekleyen ödemeler', value: money(ps.pending_minor), hint: `${num(ps.pending_count)} işlem` },
                { label: 'İade edilmiş ödemeler', value: money(ps.refunded_payment_minor), hint: `${num(ps.refunded_payment_count)} ödeme` },
              ]}
            />
            <DataTable
              rows={rows}
              rowKey={(r) => String(r.refund_id)}
              maxHeight={580}
              emptyTitle="İade kaydı bulunamadı"
              columns={[
                { key: 'time', label: 'İade zamanı', render: (r) => dt(r.refunded_at) },
                {
                  key: 'user',
                  label: 'Kullanıcı',
                  render: (r) => (
                    <div>
                      <strong>@{r.username ?? '—'}</strong>
                      <div className="muted" style={{ fontSize: 10.5 }}>{r.country_code ?? '—'} · {r.public_id ?? '—'}</div>
                    </div>
                  ),
                },
                { key: 'package', label: 'Paket', render: (r) => `${r.package_name ?? '—'} (${r.package_code ?? '—'})` },
                { key: 'method', label: 'Sağlayıcı / platform', render: (r) => `${r.provider ?? '—'} / ${r.platform ?? '—'}` },
                { key: 'payment', label: 'Ödeme tutarı', align: 'right', render: (r) => money(r.payment_amount_minor, r.currency ?? 'USD') },
                {
                  key: 'refund',
                  label: 'İade tutarı',
                  align: 'right',
                  render: (r) => (
                    <div>
                      <div><strong>{money(r.refund_amount_minor, r.currency ?? 'USD')}</strong></div>
                      <div className="muted" style={{ fontSize: 10.5 }}>{r.refund_type === 'full' ? 'Tam iade' : r.refund_type === 'partial' ? 'Kısmi iade' : r.refund_type ?? '—'}</div>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  label: 'Durum',
                  render: (r) => (
                    <div>
                      <StatusBadge status={r.payment_status} />
                      <div className="muted" style={{ fontSize: 10.5, marginTop: 2 }}>{String(r.provider_refund_id ?? '—').slice(0, 20)}</div>
                    </div>
                  ),
                },
                { key: 'fee', label: 'Kesinti', align: 'right', render: (r) => r.fee_minor === null || r.fee_minor === undefined ? <StatusBadge status="missing_cost" label="Eksik" /> : money(r.fee_minor, r.currency ?? 'USD') },
              ]}
            />
            <Pager total={Number(q.data.total_count ?? 0)} limit={LIMIT} offset={offset} onChange={setOffset} />
            <div className="muted" style={{ fontSize: 11.5 }}>{q.data.note}</div>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ----------------------------------------------------------- reconciliation */

function ReconciliationTab() {
  const { state, filtersFor, hFrom, hTo } = useFinanceFilters();
  const q = useAsync(
    () =>
      rpc<Rec>('finance_reconciliation', {
        p_from: state.from,
        p_to: state.to,
        p_timezone: state.timezone,
        p_filters: filtersFor({ hour_from: hFrom, hour_to: hTo }),
      }),
    [JSON.stringify([state.from, state.to, state.timezone, hFrom, hTo, filtersFor()])],
  );

  if (q.loading && !q.data) return <Loading label="Mutabakat hesaplanıyor…" />;
  if (q.error) return <ErrorBox error={q.error} onRetry={q.reload} />;
  if (!q.data) return null;

  const data = q.data;
  const counts = (data.counts ?? {}) as Rec;
  const provider = (data.provider_summary ?? []) as Rec[];
  const missing = (data.missing_coin_credits ?? []) as Rec[];
  const mismatch = (data.mismatched_coin_credits ?? []) as Rec[];
  const orphan = (data.orphan_credits ?? []) as Rec[];
  const refundIssues = (data.refund_issues ?? []) as Rec[];
  const failedWithCredit = (data.failed_with_credit ?? []) as Rec[];
  const isClean = counts.is_clean === true || (Number(counts.missing_coin_credits ?? 0) === 0 && Number(counts.mismatched_coin_credits ?? 0) === 0 && Number(counts.orphan_credits ?? 0) === 0 && Number(counts.refund_issues ?? 0) === 0 && Number(counts.failed_with_credit ?? 0) === 0);

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <InfoBanner title={isClean ? 'Mutabakat temiz' : 'Mutabakat sorunları bulundu'} tone={isClean ? 'info' : 'warning'}>
        Sağlayıcı ödeme kayıtları ile SigoChat iç kayıtları (ödeme durumu, coin yüklemesi, iade, kesinti) karşılaştırılır. Eksik, fazla, eşleşmeyen veya başarısız işlemler aşağıda listelenir. {data.note}
      </InfoBanner>
      <Tiles
        items={[
          { label: 'Sağlayıcı grubu', value: num(counts.provider_groups), tone: 'accent' },
          { label: 'Coin yüklenmemiş ödeme', value: num(counts.missing_coin_credits), tone: Number(counts.missing_coin_credits) > 0 ? 'danger' : 'default' },
          { label: 'Tutarsız coin yüklemesi', value: num(counts.mismatched_coin_credits), tone: Number(counts.mismatched_coin_credits) > 0 ? 'warning' : 'default' },
          { label: 'Sahipsiz yükleme', value: num(counts.orphan_credits), tone: Number(counts.orphan_credits) > 0 ? 'warning' : 'default' },
          { label: 'İade sorunu', value: num(counts.refund_issues), tone: Number(counts.refund_issues) > 0 ? 'warning' : 'default' },
          { label: 'Başarısız ama coin yüklü', value: num(counts.failed_with_credit), tone: Number(counts.failed_with_credit) > 0 ? 'danger' : 'default' },
        ]}
      />
      <Card title="Sağlayıcı özeti" padded>
        <DataTable
          rows={provider}
          rowKey={(r, i) => `${r.provider}-${r.platform}-${r.currency}-${i}`}
          emptyTitle="Sağlayıcı kaydı yok"
          columns={[
            { key: 'provider', label: 'Sağlayıcı', render: (r) => <strong>{r.provider ?? '—'}</strong> },
            { key: 'platform', label: 'Platform', render: (r) => r.platform ?? '—' },
            { key: 'cur', label: 'Para birimi', render: (r) => r.currency ?? '—' },
            { key: 'paid', label: 'Başarılı', align: 'right', render: (r) => `${num(r.paid_count)} · ${money(r.paid_gross_minor, r.currency ?? 'USD')}` },
            { key: 'refund', label: 'İade', align: 'right', render: (r) => `${num(r.refunded_payment_count)} ödeme / ${num(r.refund_count)} iade · ${money(r.refunds_minor, r.currency ?? 'USD')}` },
            { key: 'fail', label: 'Başarısız / bekleyen', align: 'right', render: (r) => `${num(r.failed_count)} / ${num(r.pending_count)}` },
            { key: 'coins', label: 'Beklenen / yüklenen coin', align: 'right', render: (r) => `${num(r.expected_coins)} / ${num(r.credited_coins)}` },
            { key: 'fees', label: 'Kesinti (gerçek / tahmini)', align: 'right', render: (r) => `${money(r.fees_known_minor, r.currency ?? 'USD')} / ${money(r.fees_estimated_minor, r.currency ?? 'USD')} · eksik ${num(r.fees_missing_count)}` },
            { key: 'reconciled', label: 'Mutabık', render: (r) => <StatusBadge status={r.reconciled ? 'clean' : 'failed'} label={r.reconciled ? 'Temiz' : 'Sorunlu'} /> },
          ]}
        />
      </Card>

      {missing.length > 0 && (
        <Card title={`Ödeme başarılı, coin yüklenmemiş (${missing.length})`} padded>
          <DataTable
            rows={missing}
            rowKey={(r) => String(r.payment_id)}
            emptyTitle="Yok"
            columns={[
              { key: 'paid', label: 'Ödeme zamanı', render: (r) => dt(r.paid_at) },
              { key: 'user', label: 'Kullanıcı', render: (r) => `@${r.username ?? '—'}` },
              { key: 'method', label: 'Sağlayıcı / platform', render: (r) => `${r.provider ?? '—'} / ${r.platform ?? '—'}` },
              { key: 'amount', label: 'Tutar', align: 'right', render: (r) => money(r.amount_minor, r.currency ?? 'USD') },
              { key: 'coins', label: 'Beklenen / yüklenen', align: 'right', render: (r) => `${num(r.total_coins)} / ${num(r.credited_coins)}` },
              { key: 'ref', label: 'Sağlayıcı ödeme ID', render: (r) => <span className="muted" style={{ fontSize: 11 }}>{r.provider_payment_id ?? '—'}</span> },
            ]}
          />
        </Card>
      )}

      {mismatch.length > 0 && (
        <Card title={`Tutarsız coin yüklemesi (${mismatch.length})`} padded>
          <DataTable
            rows={mismatch}
            rowKey={(r) => String(r.payment_id)}
            columns={[
              { key: 'paid', label: 'Ödeme zamanı', render: (r) => dt(r.paid_at) },
              { key: 'user', label: 'Kullanıcı', render: (r) => `@${r.username ?? '—'}` },
              { key: 'amount', label: 'Tutar', align: 'right', render: (r) => money(r.amount_minor, r.currency ?? 'USD') },
              { key: 'expected', label: 'Beklenen', align: 'right', render: (r) => num(r.total_coins) },
              { key: 'credited', label: 'Yüklenen', align: 'right', render: (r) => num(r.credited_coins) },
              { key: 'diff', label: 'Fark', align: 'right', render: (r) => num(r.coin_diff) },
            ]}
          />
        </Card>
      )}

      {orphan.length > 0 && (
        <Card title={`Sahipsiz coin yüklemeleri (${orphan.length})`} padded>
          <DataTable
            rows={orphan}
            rowKey={(r) => String(r.ledger_id)}
            columns={[
              { key: 'time', label: 'Zaman', render: (r) => dt(r.created_at) },
              { key: 'user', label: 'Kullanıcı', render: (r) => `@${r.username ?? '—'}` },
              { key: 'type', label: 'Tür', render: (r) => r.entry_type },
              { key: 'delta', label: 'Coin', align: 'right', render: (r) => num(r.delta) },
              { key: 'payment', label: 'Ödeme durumu', render: (r) => r.payment_status ?? '—' },
              { key: 'idem', label: 'Idempotency', render: (r) => <span className="muted" style={{ fontSize: 11 }}>{r.idempotency_key ?? '—'}</span> },
            ]}
          />
        </Card>
      )}

      {refundIssues.length > 0 && (
        <Card title={`İade sorunları (${refundIssues.length})`} padded>
          <DataTable
            rows={refundIssues}
            rowKey={(r, i) => `${r.refund_id}-${r.issue_type}-${i}`}
            columns={[
              { key: 'issue', label: 'Sorun', render: (r) => <StatusBadge status="warning" label={String(r.issue_type)} /> },
              { key: 'time', label: 'Zaman', render: (r) => dt(r.created_at) },
              { key: 'user', label: 'Kullanıcı', render: (r) => `@${r.username ?? '—'}` },
              { key: 'amount', label: 'Tutar', align: 'right', render: (r) => money(r.amount_minor, r.currency ?? 'USD') },
              { key: 'status', label: 'Ödeme durumu', render: (r) => r.payment_status ?? '—' },
              { key: 'ref', label: 'Sağlayıcı iade ID', render: (r) => <span className="muted" style={{ fontSize: 11 }}>{r.provider_refund_id ?? '—'}</span> },
            ]}
          />
        </Card>
      )}

      {failedWithCredit.length > 0 && (
        <Card title={`Başarısız ödeme ama coin yüklenmiş (${failedWithCredit.length})`} padded>
          <DataTable
            rows={failedWithCredit}
            rowKey={(r) => String(r.payment_id)}
            columns={[
              { key: 'time', label: 'Zaman', render: (r) => dt(r.created_at) },
              { key: 'user', label: 'Kullanıcı', render: (r) => `@${r.username ?? '—'}` },
              { key: 'status', label: 'Ödeme durumu', render: (r) => <StatusBadge status={r.status} /> },
              { key: 'amount', label: 'Tutar', align: 'right', render: (r) => money(r.amount_minor, r.currency ?? 'USD') },
              { key: 'coins', label: 'Yüklenen coin', align: 'right', render: (r) => num(r.credited_coins) },
              { key: 'fail', label: 'Hata kodu', render: (r) => r.failure_code ?? '—' },
            ]}
          />
        </Card>
      )}
    </div>
  );
}

/* --------------------------------------------------------------------- fees */

function FeesTab() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('finance.center.manage');
  const q = useAsync(() => rpc<Rec>('finance_list_fee_schedules'), []);

  const [provider, setProvider] = useState('apple');
  const [platform, setPlatform] = useState('ios');
  const [currency, setCurrency] = useState('USD');
  const [feeBps, setFeeBps] = useState('');
  const [fixedFee, setFixedFee] = useState('');
  const [active, setActive] = useState(true);
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [payId, setPayId] = useState('');
  const [feeMinor, setFeeMinor] = useState('');
  const [feeNote, setFeeNote] = useState('');
  const [recMsg, setRecMsg] = useState<string | null>(null);
  const [recErr, setRecErr] = useState<string | null>(null);
  const [recBusy, setRecBusy] = useState(false);

  if (q.loading && !q.data) return <Loading label="Ücret kayıtları yükleniyor…" />;
  if (q.error) return <ErrorBox error={q.error} onRetry={q.reload} />;
  if (!q.data) return null;

  const schedules = (q.data.fee_schedules ?? []) as Rec[];
  const entries = (q.data.recent_entries ?? []) as Rec[];
  const providers = (q.data.providers ?? []) as Rec[];

  const saveSchedule = async () => {
    setErr(null);
    setMsg(null);
    const bps = Number(feeBps.replace(',', '.'));
    if (!provider.trim() || !platform.trim() || !currency.trim()) {
      setErr('Sağlayıcı, platform ve para birimi zorunludur.');
      return;
    }
    if (!Number.isFinite(bps) || bps < 0) {
      setErr('Geçerli bir komisyon oranı (bps) girin.');
      return;
    }
    const fixedMinor = Math.round(Number((fixedFee || '0').replace(',', '.')) * 100);
    if (!Number.isFinite(fixedMinor) || fixedMinor < 0) {
      setErr('Geçerli bir sabit kesinti tutarı girin.');
      return;
    }
    setBusy(true);
    try {
      await rpc('finance_save_fee_schedule', {
        p_provider: provider.trim(),
        p_platform: platform.trim(),
        p_currency: currency.trim().toUpperCase(),
        p_fee_bps: Math.round(bps),
        p_fixed_fee_minor: fixedMinor,
        p_active: active,
        p_note: note.trim() || null,
      });
      setMsg('Ücret şeması kaydedildi.');
      setFeeBps('');
      setFixedFee('');
      setNote('');
      q.reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const removeSchedule = async (id: string) => {
    if (!window.confirm('Bu ücret şeması silinsin mi? Geçmiş ücret kayıtları korunur.')) return;
    setErr(null);
    setMsg(null);
    try {
      await rpc('finance_delete_fee_schedule', { p_id: id });
      setMsg('Ücret şeması silindi.');
      q.reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  };

  const recordFee = async () => {
    setRecErr(null);
    setRecMsg(null);
    if (!payId.trim()) {
      setRecErr('Ödeme ID (UUID) zorunludur.');
      return;
    }
    const minor = Math.round(Number(feeMinor.replace(',', '.')) * 100);
    if (!Number.isFinite(minor) || minor < 0) {
      setRecErr('Geçerli bir kesinti tutarı girin (ör. 1.25).');
      return;
    }
    setRecBusy(true);
    try {
      await rpc('finance_record_payment_fee', {
        p_payment_id: payId.trim(),
        p_fee_minor: minor,
        p_note: feeNote.trim() || null,
      });
      setRecMsg('Gerçek ödeme kesintisi kaydedildi.');
      setPayId('');
      setFeeMinor('');
      setFeeNote('');
      q.reload();
    } catch (e) {
      setRecErr(e instanceof Error ? e.message : String(e));
    } finally {
      setRecBusy(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <InfoBanner title="Ödeme sağlayıcı kesintileri" tone="info">
        Gerçek kesinti kayıtları (payment_fee_entries) değiştirilemez/silinemez; yalnızca yeni kayıt eklenir. Şema tanımları eksik ödemeler için tahmini kesinti hesaplanmasında kullanılır. {q.data.note}
      </InfoBanner>
      {!canManage && (
        <InfoBanner title="Salt okunur" tone="warning">
          Ücret şeması ve gerçek kesinti kaydı eklemek/silmek için finance.center.manage yetkisi gerekir.
        </InfoBanner>
      )}
      {msg && <div className="alert">{msg}</div>}
      {err && <div className="alert danger">{err}</div>}

      {canManage && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 14 }}>
          <Card title="Ücret şeması ekle / güncelle" subtitle="Aynı sağlayıcı + platform + para birimi varsa güncellenir" padded>
            <div style={{ display: 'grid', gap: 10 }}>
              <div className="row wrap gap">
                <label className="inline-field">
                  <span>Sağlayıcı</span>
                  <input value={provider} onChange={(e) => setProvider(e.target.value)} list="fc-provider-list" placeholder="apple / google / stripe" />
                </label>
                <label className="inline-field">
                  <span>Platform</span>
                  <select value={platform} onChange={(e) => setPlatform(e.target.value)}>
                    <option value="ios">iOS</option>
                    <option value="android">Android</option>
                    <option value="web">Web</option>
                    <option value="unknown">Diğer</option>
                  </select>
                </label>
                <label className="inline-field">
                  <span>Para birimi</span>
                  <input value={currency} onChange={(e) => setCurrency(e.target.value)} placeholder="USD" style={{ width: 90 }} />
                </label>
              </div>
              <div className="row wrap gap">
                <label className="inline-field">
                  <span>Oran (bps)</span>
                  <input value={feeBps} onChange={(e) => setFeeBps(e.target.value)} placeholder="ör. 3000 = %30" />
                </label>
                <label className="inline-field">
                  <span>Sabit kesinti ({currency || 'USD'})</span>
                  <input value={fixedFee} onChange={(e) => setFixedFee(e.target.value)} placeholder="ör. 0.30" />
                </label>
                <label className="inline-field" style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
                  <span>Aktif</span>
                </label>
              </div>
              <label className="inline-field">
                <span>Not</span>
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="kaynak / açıklama" />
              </label>
              <datalist id="fc-provider-list">
                {providers.map((p, i) => (
                  <option key={i} value={String(p.provider)} />
                ))}
              </datalist>
              <div>
                <button className="btn small primary" disabled={busy} onClick={() => void saveSchedule()}>{busy ? 'Kaydediliyor…' : 'Şemayı kaydet'}</button>
              </div>
              {providers.length > 0 && (
                <div className="muted" style={{ fontSize: 11.5 }}>
                  Mevcut sağlayıcılar: {providers.map((p) => `${p.provider}/${p.platform}/${p.currency} (${p.count})`).join(' · ')}
                </div>
              )}
            </div>
          </Card>
          <Card title="Gerçek ödeme kesintisi kaydet" subtitle="Ödeme başarılıysa ve gerçek kesinti henüz girilmediyse" padded>
            <div style={{ display: 'grid', gap: 10 }}>
              <label className="inline-field">
                <span>Ödeme ID (UUID)</span>
                <input value={payId} onChange={(e) => setPayId(e.target.value)} placeholder="ödeme (payments) ID" />
              </label>
              <div className="row wrap gap">
                <label className="inline-field">
                  <span>Kesinti (para birimi)</span>
                  <input value={feeMinor} onChange={(e) => setFeeMinor(e.target.value)} placeholder="ör. 1.25" />
                </label>
                <label className="inline-field" style={{ flex: 1, minWidth: 180 }}>
                  <span>Not</span>
                  <input value={feeNote} onChange={(e) => setFeeNote(e.target.value)} placeholder="sağlayıcı ekstre referansı" />
                </label>
              </div>
              {recMsg && <div className="alert">{recMsg}</div>}
              {recErr && <div className="alert danger">{recErr}</div>}
              <div>
                <button className="btn small primary" disabled={recBusy} onClick={() => void recordFee()}>{recBusy ? 'Kaydediliyor…' : 'Kesintiyi kaydet'}</button>
              </div>
            </div>
          </Card>
        </div>
      )}

      <Card title="Tanımlı ücret şemaları" padded>
        <DataTable
          rows={schedules}
          rowKey={(r) => String(r.id)}
          emptyTitle="Ücret şeması yok"
          columns={[
            { key: 'provider', label: 'Sağlayıcı', render: (r) => <strong>{r.provider}</strong> },
            { key: 'platform', label: 'Platform', render: (r) => r.platform },
            { key: 'currency', label: 'Para birimi', render: (r) => r.currency },
            { key: 'bps', label: 'Oran (bps)', align: 'right', render: (r) => num(r.fee_bps) },
            { key: 'fixed', label: 'Sabit kesinti', align: 'right', render: (r) => money(r.fixed_fee_minor, r.currency ?? 'USD') },
            { key: 'active', label: 'Aktif', render: (r) => <StatusBadge status={r.active ? 'active' : 'cancelled'} label={r.active ? 'Aktif' : 'Pasif'} /> },
            { key: 'note', label: 'Not', render: (r) => r.note ?? '—' },
            { key: 'time', label: 'Güncelleme', render: (r) => dt(r.updated_at) },
            {
              key: 'action',
              label: '',
              render: (r) => canManage ? (
                <button className="btn small danger" onClick={() => void removeSchedule(String(r.id))}>Sil</button>
              ) : null,
            },
          ]}
        />
      </Card>

      <Card title={`Son ücret kayıtları (${entries.length})`} padded>
        <DataTable
          rows={entries}
          rowKey={(r) => String(r.id)}
          emptyTitle="Ücret kaydı yok"
          columns={[
            { key: 'time', label: 'Zaman', render: (r) => dt(r.created_at) },
            { key: 'payment', label: 'Ödeme', render: (r) => <span style={{ fontSize: 11 }}><strong>@{r.username ?? '—'}</strong><div className="muted">{String(r.payment_id ?? '').slice(0, 8)}… · {r.payment_status ?? '—'}</div></span> },
            { key: 'method', label: 'Sağlayıcı / platform', render: (r) => `${r.provider ?? '—'} / ${r.platform ?? '—'}` },
            { key: 'paymentAmount', label: 'Ödeme tutarı', align: 'right', render: (r) => money(r.payment_amount_minor, r.payment_currency ?? r.currency ?? 'USD') },
            { key: 'fee', label: 'Kesinti', align: 'right', render: (r) => <strong>{money(r.fee_minor, r.currency ?? 'USD')}</strong> },
            { key: 'source', label: 'Kaynak', render: (r) => <StatusBadge status={r.source === 'actual' ? 'actual' : 'estimated'} label={r.source === 'actual' ? 'Gerçek' : String(r.source ?? '—')} /> },
            { key: 'note', label: 'Not', render: (r) => r.note ?? '—' },
          ]}
        />
      </Card>
    </div>
  );
}

/* ---------------------------------------------------------------- anomalies */

function AnomaliesTab() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('finance.center.manage');
  const { state, filtersFor, hFrom, hTo } = useFinanceFilters();
  const q = useAsync(
    () =>
      rpc<Rec>('finance_anomalies', {
        p_from: state.from,
        p_to: state.to,
        p_timezone: state.timezone,
        p_filters: filtersFor({ hour_from: hFrom, hour_to: hTo }),
        p_limit: 100,
      }),
    [JSON.stringify([state.from, state.to, state.timezone, hFrom, hTo, filtersFor()])],
  );
  const settingsQ = useAsync(() => rpc<Rec>('finance_get_alert_settings'), []);
  const [form, setForm] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const s = (settingsQ.data?.settings ?? {}) as Rec;
    const next: Record<string, string> = {};
    for (const f of ALERT_SETTING_FIELDS) {
      if (s[f.key] !== undefined && s[f.key] !== null) next[f.key] = String(s[f.key]);
    }
    setForm(next);
  }, [settingsQ.data]);

  const saveSettings = async () => {
    setMsg(null);
    setErr(null);
    const payload: Record<string, number> = {};
    for (const f of ALERT_SETTING_FIELDS) {
      const raw = form[f.key] ?? '';
      const val = Number(String(raw).replace(',', '.'));
      if (!Number.isFinite(val) || val < 0) {
        setErr(`Geçerli bir değer girin: ${f.label}`);
        return;
      }
      payload[f.key] = Math.round(val);
    }
    setBusy(true);
    try {
      await rpc('finance_set_alert_settings', { p_settings: payload });
      setMsg('Anomali uyarı eşikleri güncellendi.');
      settingsQ.reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const alerts = (q.data?.alerts ?? []) as Rec[];
  const settings = (q.data?.settings ?? settingsQ.data?.settings ?? {}) as Rec;
  const definitions = (q.data?.definitions ?? {}) as Record<string, string>;

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <InfoBanner title="Finansal anomali uyarıları" tone="info">
        Büyük ödeme, başarısız ödeme artışı, gelir düşüşü, iade artışı, şüpheli coin hareketi, anormal işlem hızı, görüşme–coin tutarsızlığı, ödeme başarılı ama coin yüklenmemiş ve görüşme kaydı olmadan harcama gibi durumlar gerçek kayıtlardan türetilir. {q.data?.alert_count !== undefined ? `Seçilen aralıkta ${num(q.data.alert_count)} uyarı bulundu.` : ''}
      </InfoBanner>

      {q.loading && !q.data && <Loading label="Anomali taraması yapılıyor…" />}
      {q.error && <ErrorBox error={q.error} onRetry={q.reload} />}
      {q.data && (
        <>
          <Tiles
            items={[
              { label: 'Uyarı sayısı', value: num(q.data.alert_count), tone: Number(q.data.alert_count) > 0 ? 'warning' : 'positive' },
              { label: 'Büyük ödeme eşiği', value: money(settings.large_payment_minor), hint: 'settings' },
              { label: 'Başarısız ödeme eşiği', value: `${num(settings.failed_payment_count_threshold)} / ${num(settings.failed_payment_window_minutes)} dk` },
              { label: 'Gelir düşüşü eşiği', value: `%${num(settings.revenue_drop_pct)}` },
              { label: 'İade artışı eşiği', value: `${money(settings.refund_spike_minor)} veya ${num(settings.refund_spike_count)} adet` },
              { label: 'Coin hızı eşiği', value: `${num(settings.velocity_count)} hareket / ${num(settings.velocity_window_minutes)} dk`, hint: `Büyük coin hareketi: ${num(settings.large_coin_delta)}` },
            ]}
          />

          <Card title="Uyarı listesi" padded>
            <DataTable
              rows={alerts}
              rowKey={(r, i) => `${r.alert_type}-${r.ref_id ?? i}-${i}`}
              emptyTitle="Anomali uyarısı yok"
              emptyHint="Seçilen dönemde eşikleri aşan finansal anomali tespit edilmedi."
              columns={[
                { key: 'time', label: 'Zaman', render: (r) => dt(r.occurred_at) },
                { key: 'type', label: 'Uyarı', render: (r) => <div><StatusBadge status={r.severity} label={r.severity === 'critical' ? 'Kritik' : r.severity === 'warning' ? 'Uyarı' : String(r.severity)} /><div style={{ fontSize: 11, marginTop: 2 }}>{ALERT_LABEL[r.alert_type] ?? r.alert_type}</div></div> },
                { key: 'message', label: 'Açıklama', render: (r) => <span style={{ fontSize: 11.5 }}>{r.message}</span> },
                { key: 'user', label: 'Kullanıcı', render: (r) => r.username ? `@${r.username}` : '—' },
                { key: 'amount', label: 'Tutar / Coin', align: 'right', render: (r) => <div>{r.amount_minor !== null && r.amount_minor !== undefined && <div>{money(r.amount_minor, r.currency ?? 'USD')}</div>}{r.coin_amount !== null && r.coin_amount !== undefined && <div className="muted" style={{ fontSize: 10.5 }}>{num(r.coin_amount)} coin</div>}</div> },
                { key: 'ref', label: 'Referans', render: (r) => <span className="muted" style={{ fontSize: 10.5 }}>{r.ref_type ?? '—'}{r.ref_id ? `: ${String(r.ref_id).slice(0, 12)}…` : ''}</span> },
              ]}
            />
          </Card>

          <Card title="Anomali eşikleri" subtitle={canManage ? 'Eşikleri değiştirip kaydedin; değişiklikler denetim kaydına yazılır.' : 'Eşikleri değiştirmek için yönetim yetkisi gerekir.'} padded>
            {canManage ? (
              <div style={{ display: 'grid', gap: 10 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
                  {ALERT_SETTING_FIELDS.map((f) => (
                    <label key={f.key} className="field">
                      <span>{f.label}</span>
                      <input value={form[f.key] ?? ''} onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))} inputMode="numeric" />
                      {f.hint && <small>{f.hint}</small>}
                    </label>
                  ))}
                </div>
                {msg && <div className="alert">{msg}</div>}
                {err && <div className="alert danger">{err}</div>}
                <div>
                  <button className="btn small primary" disabled={busy} onClick={() => void saveSettings()}>{busy ? 'Kaydediliyor…' : 'Eşikleri kaydet'}</button>
                </div>
              </div>
            ) : (
              <div className="muted" style={{ fontSize: 12 }}>Salt okunur görünüm.</div>
            )}
          </Card>

          {Object.keys(definitions).length > 0 && (
            <div className="muted" style={{ fontSize: 11.5 }}>
              {Object.entries(definitions).map(([k, v]) => (
                <div key={k}><strong>{ALERT_LABEL[k] ?? k}:</strong> {v}</div>
              ))}
            </div>
          )}
        </>
      )}
      {settingsQ.error && <ErrorBox error={settingsQ.error} onRetry={settingsQ.reload} />}
    </div>
  );
}
