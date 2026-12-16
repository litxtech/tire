import { useEffect, useRef, useState } from 'react';
import { rpc } from '../../lib/rpc';
import { useAsync } from '../../lib/hooks';
import { Card, ErrorBox, InfoBanner, Loading, Stat } from '../../components/ui';
import { addMonthKey, lastDaysRangeFrom, monthLabel, monthRangeFor, todayInTz, useFinanceFilters } from './filters';
import type { FinanceSectionId } from './filters';
import { money, num, pct, StatusBadge, DataTable, Tiles } from './shared';
import type { Rec } from './shared';

export interface DrillOptions {
  preset?: string;
  status?: string;
  txnType?: string;
  userId?: string;
  country?: string;
  platform?: string;
  agencyId?: string;
  search?: string;
  sort?: string;
  group?: string;
  subTab?: string;
  withdrawalStatus?: string;
}

const SECTION_ALIAS: Record<string, string> = {
  revenue: 'income',
  refunds: 'payments',
  coin_spending: 'spending',
  private_photo_purchase: 'spending',
};

function resolveSection(raw: unknown): FinanceSectionId | null {
  const value = String(raw ?? '');
  if (value in SECTION_ALIAS) return SECTION_ALIAS[value] as FinanceSectionId;
  const valid = ['overview', 'live', 'income', 'users', 'calls', 'purchases', 'spending', 'agencies', 'payments', 'ledger', 'reports', 'audit'];
  return valid.includes(value) ? (value as FinanceSectionId) : null;
}

export type DrillFn = (section: FinanceSectionId, options?: DrillOptions) => void;

export interface SectionProps {
  drill: DrillFn;
  drillExtra: Record<string, any>;
}

function periodSummary(res: Rec | null | undefined): { txCount: number; amountMinor: number } {
  const breakdown = (res?.breakdown ?? {}) as Rec;
  return {
    txCount: Number(breakdown.tx_count ?? 0),
    amountMinor: Number(breakdown.gross_payments_minor ?? 0),
  };
}

export function OverviewSection({ drill }: SectionProps) {
  const { state, hFrom, hTo, filtersFor } = useFinanceFilters();
  const [today, setToday] = useState(() => todayInTz(state.timezone));
  const [selectedMonth, setSelectedMonth] = useState(() => today.slice(0, 7));
  const prevCurrentMonthRef = useRef(today.slice(0, 7));
  const currentMonth = today.slice(0, 7);
  const filtersJson = JSON.stringify(filtersFor());

  useEffect(() => {
    const refresh = () => {
      const next = todayInTz(state.timezone);
      setToday((prev) => (prev === next ? prev : next));
    };
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    const onVisibility = () => {
      if (!document.hidden) refresh();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [state.timezone]);

  useEffect(() => {
    const previousCurrent = prevCurrentMonthRef.current;
    if (previousCurrent === currentMonth) return;
    prevCurrentMonthRef.current = currentMonth;
    setSelectedMonth((prev) => (prev === previousCurrent ? currentMonth : prev));
  }, [currentMonth]);

  const last3Range = lastDaysRangeFrom(today, 3);
  const last7Range = lastDaysRangeFrom(today, 7);
  const selectedMonthRange = monthRangeFor(selectedMonth, today);

  const { data, loading, error, reload } = useAsync(
    () =>
      rpc<Rec>('finance_control_overview', {
        p_from: state.from,
        p_to: state.to,
        p_timezone: state.timezone,
        p_hour_from: hFrom,
        p_hour_to: hTo,
        p_filters: filtersFor(),
      }),
    [state.from, state.to, state.timezone, hFrom, hTo, filtersJson],
  );

  const summaryQuery = useAsync(
    async () => {
      const argsFor = (range: { from: string; to: string }) => ({
        p_from: range.from,
        p_to: range.to,
        p_timezone: state.timezone,
        p_hour_from: hFrom,
        p_hour_to: hTo,
        p_filters: filtersFor(),
      });
      const [last3, last7, month] = await Promise.all([
        rpc<Rec>('finance_control_overview', argsFor(lastDaysRangeFrom(today, 3))),
        rpc<Rec>('finance_control_overview', argsFor(lastDaysRangeFrom(today, 7))),
        rpc<Rec>('finance_control_overview', argsFor(monthRangeFor(selectedMonth, today))),
      ]);
      return { last3, last7, month };
    },
    [today, selectedMonth, state.timezone, hFrom, hTo, filtersJson],
  );

  if (loading && !data) return <Loading label="Finansal özet yükleniyor…" />;
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return null;

  const cards = (data.cards ?? []) as Rec[];
  const breakdown = (data.breakdown ?? {}) as Rec;
  const summaryData = summaryQuery.data;
  const summary3 = periodSummary(summaryData?.last3);
  const summary7 = periodSummary(summaryData?.last7);
  const summaryMonth = periodSummary(summaryData?.month);
  const range = data.range ?? {};
  const pending = data.pending_review ?? {};
  const costStatus = String(breakdown.cost_status ?? breakdown.platform_net_status ?? '');
  const missingCost = Number(breakdown.fees_missing_count ?? 0) > 0 || costStatus === 'missing_cost' || costStatus === 'incomplete';
  const estimatedCost = !missingCost && (
    costStatus === 'estimated_cost'
    || costStatus === 'estimated'
    || breakdown.platform_net_status === 'estimated_cost'
    || breakdown.platform_net_status === 'estimated'
    || Number(breakdown.fees_estimated_minor ?? 0) > 0
  );

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <InfoBanner title="Raporlama aralığı" tone="info">
        {range.from_date} – {range.to_date} · Saat dilimi: <strong>{range.timezone}</strong>
        {range.hour_from !== null && range.hour_from !== undefined ? ` · Saat filtresi: ${range.hour_from}–${range.hour_to ?? 23}` : ''}
        {' · '}Önceki karşılaştırma: {range.prev_from_date} – {range.prev_to_date}.
        Kartlara tıklayarak ilgili işlem listesine geçebilirsiniz.
      </InfoBanner>

      <Card
        title="Dönem özeti"
        subtitle="Son 3 gün, son 7 gün ve seçili ay için brüt ödeme tutarı (nakit) ve işlem sayısı. Ay değişince güncel ay otomatik olarak sıfırdan başlar."
        actions={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn small subtle"
              onClick={() => setSelectedMonth((prev) => addMonthKey(prev, -1))}
              aria-label="Önceki ay"
              title="Önceki ay"
            >
              ‹
            </button>
            <strong style={{ minWidth: 118, textAlign: 'center' }}>{monthLabel(selectedMonth)}</strong>
            <button
              type="button"
              className="btn small subtle"
              onClick={() => setSelectedMonth((prev) => addMonthKey(prev, 1))}
              aria-label="Sonraki ay"
              title="Sonraki ay"
            >
              ›
            </button>
            {selectedMonth !== currentMonth && (
              <button type="button" className="btn small" onClick={() => setSelectedMonth(currentMonth)}>
                Bu ay
              </button>
            )}
          </div>
        }
      >
        {summaryQuery.error ? (
          <ErrorBox error={summaryQuery.error} onRetry={summaryQuery.reload} />
        ) : summaryQuery.loading && !summaryData ? (
          <Loading label="Dönem özeti yükleniyor…" />
        ) : (
          <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
            <Stat
              label="Son 3 gün"
              value={money(summary3.amountMinor)}
              hint={`${num(summary3.txCount)} işlem · ${last3Range.from} – ${last3Range.to}`}
              tone="accent"
            />
            <Stat
              label="Son 7 gün"
              value={money(summary7.amountMinor)}
              hint={`${num(summary7.txCount)} işlem · ${last7Range.from} – ${last7Range.to}`}
            />
            <Stat
              label={selectedMonth === currentMonth ? `Bu ay · ${monthLabel(selectedMonth)}` : monthLabel(selectedMonth)}
              value={money(summaryMonth.amountMinor)}
              hint={`${num(summaryMonth.txCount)} işlem · ${selectedMonthRange.from} – ${selectedMonthRange.to}`}
              tone={selectedMonth === currentMonth ? 'positive' : 'default'}
            />
          </div>
        )}
      </Card>

      {missingCost || estimatedCost ? (
        <InfoBanner title={missingCost ? 'Eksik maliyet bilgisi' : 'Tahmini maliyet bilgisi'} tone="warning">
          {missingCost
            ? <>Bazı başarılı ödemelerde sağlayıcı kesintisi kayıtlı değil ({num(breakdown.fees_missing_count)} işlem). Net ödeme geliri ve platform net kazancı bu nedenle <strong>eksik maliyet bilgisi</strong> olarak işaretlenir; tahmini tutarlar gerçekleşmiş net kazanç sayılmaz. Gerçek kesinti veya ücret şeması eklemek için 9 Ödeme/İade → Ücret Kayıtları bölümünü kullanın.</>
            : <>Ödeme maliyetleri ücret şemasından tahmin ediliyor. Net ödeme geliri ve platform net kazancı <strong>tahmini</strong> olarak işaretlenir; gerçekleşmiş net gelir/kazanç sayılmaz. Kesinleştirmek için gerçek sağlayıcı kesintilerini 9 Ödeme/İade → Ücret Kayıtları bölümünden girin.</>}
        </InfoBanner>
      ) : null}

      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(215px, 1fr))' }}>
        {cards.map((card) => {
          const unit = card.unit === 'number' ? 'number' : 'money';
          const hasValue = card.value !== null && card.value !== undefined;
          const hasEst = card.estimated_value !== null && card.estimated_value !== undefined;
          const fmt = (v: unknown) => (unit === 'number' ? num(v as number | string | null | undefined) : money(v as number | string | null | undefined));
          const cardStatus = String(card.status ?? '');
          const cardMissing = cardStatus === 'missing_cost' || cardStatus === 'incomplete';
          const cardEst = cardStatus === 'estimated_cost' || cardStatus === 'estimated';
          const display = hasValue
            ? fmt(card.value)
            : cardMissing
              ? 'Eksik maliyet bilgisi'
              : hasEst
                ? fmt(card.estimated_value)
                : '—';
          const change = card.change_pct;
          const tone =
            cardMissing || cardEst || card.status === 'pending' ? 'warning' : 'default';
          const cardDrill = card.drill && typeof card.drill === 'object' ? card.drill : {};
          const cardTarget = resolveSection(cardDrill.section ?? 'overview');
          const buildCardDrill = (): DrillOptions => {
            const opts: DrillOptions = {};
            if (cardDrill.preset) opts.preset = cardDrill.preset;
            if (card.key === 'pending_payments' || card.key === 'completed_payments') {
              opts.subTab = 'withdrawals';
              opts.withdrawalStatus = card.key === 'pending_payments' ? 'pending' : 'completed';
              return opts;
            }
            if (card.key === 'payment_provider_fees') {
              opts.subTab = 'fees';
              return opts;
            }
            if (cardDrill.status) opts.status = cardDrill.status;
            if (cardDrill.txn_type) opts.txnType = cardDrill.txn_type;
            if (cardDrill.sort) opts.sort = cardDrill.sort;
            if (cardDrill.agency_id) opts.agencyId = cardDrill.agency_id;
            if (cardDrill.user_id) opts.userId = cardDrill.user_id;
            if (cardDrill.country) opts.country = cardDrill.country;
            if (cardDrill.platform) opts.platform = cardDrill.platform;
            if (cardDrill.search) opts.search = cardDrill.search;
            if (cardDrill.group) opts.group = cardDrill.group;
            if (cardDrill.withdrawal_status) opts.withdrawalStatus = cardDrill.withdrawal_status;
            return opts;
          };
          return (
            <button
              key={card.key}
              onClick={() => {
                if (!cardTarget || cardTarget === 'overview') return;
                drill(cardTarget, buildCardDrill());
              }}
              style={{
                textAlign: 'left',
                border: '1px solid var(--line)',
                borderRadius: 14,
                background: 'var(--surface)',
                padding: 0,
                cursor: cardTarget && cardTarget !== 'overview' ? 'pointer' : 'default',
              }}
              title={card.note ?? ''}
            >
              <div className={`stat ${tone === 'warning' ? 'warning' : card.key === 'total_gross_revenue' ? 'accent' : ''}`} style={{ height: '100%' }}>
                <span className="stat-label">{card.label}</span>
                <span className="stat-value" style={!hasValue ? { fontSize: 16, color: 'var(--amber, #b7791f)' } : undefined}>
                  {display}
                </span>
                {hasEst && !hasValue && cardMissing && (
                  <span className="stat-hint">
                    Tahmini: <strong>{fmt(card.estimated_value)}</strong> (gerçekleşmiş değil)
                  </span>
                )}
                {hasEst && !hasValue && !cardMissing && (
                  <span className="stat-hint">Kesinleşmedi · tahmini değer</span>
                )}
                {hasEst && hasValue && (
                  <span className="stat-hint">
                    {cardMissing || cardEst ? 'Tahmini kısım: ' : 'Tahmini değer: '}{fmt(card.estimated_value)}{cardMissing ? ' (gerçekleşmiş değil)' : cardEst ? ' (maliyet şeması)' : ''}
                  </span>
                )}
                {change !== null && change !== undefined && (
                  <span
                    className="stat-hint"
                    style={{ color: Number(change) >= 0 ? 'var(--green, #0f8f6c)' : 'var(--red, #c23b3b)', fontWeight: 650 }}
                  >
                    {Number(change) >= 0 ? '▲' : '▼'} {pct(Math.abs(Number(change)))} önceki döneme göre
                  </span>
                )}
                {card.status && card.status !== 'ok' && (
                  <span className="stat-hint">
                    <StatusBadge
                      status={card.status}
                      label={
                        card.status === 'missing_cost' || card.status === 'incomplete'
                          ? 'Eksik maliyet'
                          : card.status === 'estimated_cost' || card.status === 'estimated'
                            ? 'Tahmini'
                            : card.status === 'pending'
                              ? 'Bekleyen var'
                              : String(card.status)
                      }
                    />
                  </span>
                )}
                <span className="stat-hint" style={{ lineHeight: 1.35 }}>{card.note}</span>
              </div>
            </button>
          );
        })}
      </div>

      <Card title="Gerçekleşmiş gelir tanımları (A–G)" subtitle="Coin satış nakdi ile aynı coinin harcanması iki ayrı nakit geliri olarak toplanmaz.">
        <div style={{ display: 'grid', gap: 10 }}>
          <Tiles
            items={[
              { label: 'A · Brüt ödeme geliri', value: money(breakdown.gross_payments_minor), hint: `${num(breakdown.paid_payment_count)} başarılı ödeme` },
              { label: 'B · İade ve iptaller', value: money(breakdown.refunds_minor), hint: `${num(breakdown.refund_count)} iade kaydı`, tone: Number(breakdown.refunds_minor) > 0 ? 'warning' : 'default' },
              {
                label: 'C · Ödeme maliyetleri',
                value: missingCost
                  ? 'Eksik maliyet'
                  : estimatedCost
                    ? `Tahmini: ${money(Number(breakdown.fees_known_minor ?? 0) + Number(breakdown.fees_estimated_minor ?? 0))}`
                    : money(Number(breakdown.fees_known_minor ?? 0) + Number(breakdown.fees_estimated_minor ?? 0)),
                hint: `Gerçek ${money(breakdown.fees_known_minor)} + tahmini ${money(breakdown.fees_estimated_minor)} · Eksik: ${num(breakdown.fees_missing_count)} ödeme`,
                tone: missingCost || estimatedCost ? 'warning' : 'default',
              },
              {
                label: 'D · Net ödeme geliri (A−B−C)',
                value: missingCost
                  ? 'Eksik maliyet'
                  : estimatedCost
                    ? `Tahmini: ${money(breakdown.estimated_net_payment_revenue_minor)}`
                    : money(breakdown.net_payment_revenue_minor),
                hint: estimatedCost ? 'C ücret şeması tahmini — gerçekleşmiş değil' : 'A − B − C; C eksikse kesinleşmez',
                tone: missingCost || estimatedCost ? 'warning' : 'positive',
              },
              { label: 'E · Görüşme platform komisyonu', value: money(breakdown.call_commission_minor), hint: `${num(breakdown.call_commission_count)} tahakkuk` },
              { label: 'F · Ajans komisyonu', value: money(breakdown.agency_commission_minor), hint: `${num(breakdown.agency_commission_count)} kayıt` },
              {
                label: 'G · Platform net kazancı',
                value: missingCost
                  ? 'Eksik maliyet'
                  : breakdown.platform_net_status === 'realized' || breakdown.platform_net_status === 'complete'
                    ? money(breakdown.platform_net_earnings_minor)
                    : estimatedCost
                      ? `Tahmini: ${money(breakdown.estimated_platform_net_earnings_minor)}`
                      : money(breakdown.platform_net_earnings_minor),
                hint: `Tüketim geliri ${money(breakdown.platform_coin_revenue_minor)} + abonelik ${money(breakdown.subscription_revenue_minor)} − ajans ${money(breakdown.agency_commission_minor)} − maliyet${estimatedCost ? ' (tahmini)' : ''}`,
                tone: missingCost || estimatedCost ? 'warning' : 'positive',
              },
            ]}
          />
          <div className="row wrap gap">
            <Stat
              label="Bekleyen incelemeler"
              value={num(
                Number(pending.pending_payments_count ?? 0) +
                  Number(pending.pending_withdrawals_count ?? 0) +
                  Number(pending.paid_without_coin_credit_count ?? 0) +
                  Number(pending.pending_configuration_commissions_count ?? 0),
              )}
              hint={`Bekleyen ödeme ${num(pending.pending_payments_count)} · bekleyen çekim ${num(pending.pending_withdrawals_count)} · coin yüklenmemiş ödeme ${num(pending.paid_without_coin_credit_count)}`}
              tone="warning"
            />
            <Stat
              label="Bekleyen kullanıcı kazançları (ödenmemiş)"
              value={money(pending.pending_creator_earnings_minor)}
              hint={`${num(pending.pending_creator_earnings_count)} kazanç kaydı · bu tutar platform geliri değil, kullanıcıya ait yükümlülüktür`}
            />
            <Stat
              label="Bekleyen para çekme talepleri"
              value={money(data.withdrawals?.pending?.amount_minor)}
              hint={`${num(data.withdrawals?.pending?.count)} talep`}
            />
            <Stat
              label="Tamamlanan çekimler"
              value={money(data.withdrawals?.completed?.amount_minor)}
              hint={`${num(data.withdrawals?.completed?.count)} ödeme`}
            />
          </div>
        </div>
      </Card>

      <Card title="Gelir kaynakları" subtitle="Kaynak satırına tıklayarak ilgili işlem listesini açın.">
        <DataTable
          rows={(data.revenue_sources ?? []) as Rec[]}
          rowKey={(row) => String(row.key)}
          onRowClick={(row) => {
            const d = row.drill && typeof row.drill === 'object' ? row.drill : {};
            const target = resolveSection(d.section ?? 'income');
            if (!target) return;
            drill(target, {
              preset: d.preset,
              status: d.status,
              txnType: d.txn_type,
              platform: d.platform,
              sort: d.sort,
              agencyId: d.agency_id,
              country: d.country,
              userId: d.user_id,
              search: d.search,
              group: d.group,
            });
          }}
          columns={[
            { key: 'label', label: 'Kaynak', render: (r) => <strong>{r.label}</strong> },
            { key: 'kind', label: 'Tür', render: (r) => <StatusBadge status={r.kind === 'cash' ? 'actual' : 'info'} label={r.kind === 'cash' ? 'Nakit tahsilat' : 'Coin tüketim geliri'} /> },
            { key: 'amount', label: 'Tutar', align: 'right', render: (r) => money(r.amount_minor) },
            { key: 'count', label: 'İşlem', align: 'right', render: (r) => num(r.txn_count) },
            { key: 'status', label: 'Durum', render: (r) => <StatusBadge status={r.status} label={r.status === 'realized' ? 'Gerçekleşmiş' : String(r.status)} /> },
            { key: 'note', label: 'Not', render: (r) => <span className="muted" style={{ fontSize: 12 }}>{r.note}{r.valuation === 'current_coin_rate' ? ' (Güncel coin kuru ile değerlenir.)' : ''}</span> },
          ]}
        />
      </Card>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 18 }}>
        <Card title="Ülke bazlı gelir" subtitle="Ödeme yapan kullanıcıların ülkesine göre">
          <DataTable
            rows={(data.country_breakdown ?? []) as Rec[]}
            rowKey={(row, i) => `${row.country_code ?? 'x'}-${i}`}
            onRowClick={(row) => row.country_code && drill('users', { country: row.country_code, sort: 'spend_cash' })}
            columns={[
              { key: 'country', label: 'Ülke', render: (r) => <strong>{r.country_code ?? 'Bilinmiyor'}</strong> },
              { key: 'gross', label: 'Brüt ödeme', align: 'right', render: (r) => money(r.gross_payments_minor) },
              { key: 'pay', label: 'Ödeme', align: 'right', render: (r) => num(r.payment_count) },
              { key: 'users', label: 'Kullanıcı', align: 'right', render: (r) => num(r.paying_users) },
              { key: 'call', label: 'Görüşme komisyonu', align: 'right', render: (r) => money(r.call_commission_minor) },
              { key: 'refund', label: 'İade', align: 'right', render: (r) => money(r.refunds_minor) },
            ]}
          />
        </Card>
        <Card title="Platform karşılaştırması" subtitle="iOS / Android / Web">
          <DataTable
            rows={(data.platform_breakdown ?? []) as Rec[]}
            rowKey={(row, i) => `${row.platform ?? 'x'}-${i}`}
            onRowClick={(row) => row.platform && drill('purchases', { platform: row.platform })}
            columns={[
              { key: 'platform', label: 'Platform', render: (r) => <strong>{r.platform === 'ios' ? 'iOS' : r.platform === 'android' ? 'Android' : r.platform === 'web' ? 'Web' : r.platform ?? '—'}</strong> },
              { key: 'gross', label: 'Brüt ödeme', align: 'right', render: (r) => money(r.gross_payments_minor) },
              { key: 'pay', label: 'Ödeme', align: 'right', render: (r) => num(r.payment_count) },
              { key: 'users', label: 'Ödeyen kullanıcı', align: 'right', render: (r) => num(r.paying_users) },
              { key: 'refund', label: 'İade', align: 'right', render: (r) => money(r.refunds_minor) },
              { key: 'sub', label: 'Abonelik', align: 'right', render: (r) => money(r.subscription_revenue_minor) },
            ]}
          />
        </Card>
      </div>

      <InfoBanner title="Değerleme ve muhasebe notları" tone="info">
        <div style={{ display: 'grid', gap: 4 }}>
          {Object.entries((data.definitions ?? {}) as Record<string, string>).map(([key, text]) => (
            <div key={key}>
              <strong>{key === 'coin_measures' ? 'Coin ölçüleri' : key === 'cost_warning' ? 'Maliyet uyarısı' : key}:</strong> {text}
            </div>
          ))}
        </div>
      </InfoBanner>
    </div>
  );
}
