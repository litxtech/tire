import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Card,
  DateRange,
  Empty,
  ErrorBox,
  Loading,
  PageHeader,
  Pager,
  Stat,
  Tabs,
} from '../components/ui';
import { TrendChart } from '../components/Chart';
import { useAsync, useDebouncedValue, useTabParam } from '../lib/hooks';
import { rpc } from '../lib/rpc';
import {
  dateInputValue,
  formatCoins,
  formatDateTime,
  formatMoneyMinor,
  formatNumber,
  formatPercentBps,
  shortId,
  toIsoEnd,
  toIsoStart,
} from '../lib/format';
import {
  COIN_ENTRY_OPTIONS,
  PAYMENT_STATUS_OPTIONS,
  coinEntry,
  coinKindLabel,
  coinStatusLabel,
  commissionStatus,
  packageLabel,
  paymentProviderLabel,
  paymentStatus,
  withdrawalStatus,
} from '../lib/labels';
import type { Paged, SeriesPoint } from '../lib/types';

interface FinanceOverview {
  settings: {
    commission_rate_bps: number | null;
    configured: boolean;
    usd_per_coin_micros: number | null;
    bonus_spend_first: boolean;
    min_withdrawal_minor: number;
    max_withdrawal_minor: number | null;
    payout_provider: string | null;
  };
  payments: {
    paid_count: number;
    gross_sales_minor: number;
    purchased_coins_sold: number;
    bonus_coins_distributed: number;
    pending_count: number;
    failed_count: number;
    refunded_count: number;
  };
  refunds: { refund_count: number; refunded_minor: number };
  coins: {
    spent_coins: number;
    refunded_coins: number;
    admin_adjustments: number;
    purchased_balance_total: number;
    bonus_balance_total: number;
  };
  calls: { billed_seconds: number; charged_coins: number; shortfall_coins: number; charged_calls: number };
  earnings: {
    net_minor: number;
    net_coins: number;
    pending_configuration_entries: number;
    pending_minor_current: number;
    available_minor_current: number;
    in_transaction_minor_current: number;
    withdrawn_minor_current: number;
  };
  withdrawals: Record<string, { count: number; amount_minor: number }>;
  exchange_rates: { base: string; quote: string; rate_micros: number; source: string; fetched_at: string }[];
  series: SeriesPoint[];
}

interface PaymentRow {
  id: string;
  user_id: string;
  username: string;
  email: string | null;
  package_code: string | null;
  amount_minor: number;
  currency: string;
  base_coins: number;
  bonus_coins: number;
  total_coins: number;
  provider: string;
  status: string;
  provider_payment_id: string | null;
  failure_code: string | null;
  created_at: string;
  paid_at: string | null;
  refunded_at: string | null;
}

interface LedgerRow {
  id: string;
  user_id: string;
  username: string | null;
  entry_type: string;
  coin_kind: string;
  delta: number;
  balance_before: number;
  balance_after: number;
  status: string;
  payment_id: string | null;
  call_charge_id: string | null;
  created_at: string;
}

interface CommissionRow {
  id: string;
  callee_id: string;
  callee_username: string | null;
  call_charge_id: string | null;
  gross_coins: number;
  commission_coins: number;
  commission_rate_bps: number | null;
  gross_minor: number;
  commission_minor: number;
  status: string;
  created_at: string;
}

type TabId = 'overview' | 'payments' | 'ledger' | 'commissions';

const LIMIT = 25;

export function Finance() {
  const [from, setFrom] = useState(dateInputValue(29));
  const [to, setTo] = useState(dateInputValue(0));
  const [tab, setTab] = useTabParam<TabId>(
    ['overview', 'payments', 'ledger', 'commissions'],
    'overview',
  );

  const overview = useAsync<FinanceOverview>(
    () => rpc('admin_finance_overview', { p_from: toIsoStart(from), p_to: toIsoEnd(to) }),
    [from, to],
  );

  return (
    <>
      <PageHeader
        title="Finans"
        subtitle="Satış, coin dağıtımı, harcama, komisyon ve çekim verileri. Doğrudan düzenleme yoktur."
        actions={<DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />}
      />

      <Tabs
        className="compact"
        tabs={[
          { id: 'overview', label: 'Özet' },
          { id: 'payments', label: 'Ödemeler' },
          { id: 'ledger', label: 'Coin Hareketleri' },
          { id: 'commissions', label: 'Komisyon Kayıtları' },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'overview' && (
        <>
          {overview.loading && !overview.data && <Loading />}
          {overview.error && <ErrorBox error={overview.error} onRetry={overview.reload} />}
          {overview.data && <Overview data={overview.data} />}
        </>
      )}
      {tab === 'payments' && <PaymentsTab from={from} to={to} />}
      {tab === 'ledger' && <LedgerTab from={from} to={to} />}
      {tab === 'commissions' && <CommissionsTab from={from} to={to} />}
    </>
  );
}

function Overview({ data }: { data: FinanceOverview }) {
  return (
    <div className="stack">
      <div className="stats-grid compact">
        <Stat
          compact
          label="Brüt satış"
          value={formatMoneyMinor(data.payments.gross_sales_minor)}
          hint={`${formatNumber(data.payments.paid_count)} ödenen işlem`}
          tone="positive"
        />
        <Stat
          compact
          label="Satılan coin"
          value={formatCoins(data.payments.purchased_coins_sold)}
          hint={`${formatCoins(data.payments.bonus_coins_distributed)} bonus dağıtıldı`}
        />
        <Stat
          compact
          label="Görüşme harcaması"
          value={formatCoins(data.coins.spent_coins)}
          hint={`${formatCoins(data.coins.refunded_coins)} iade`}
        />
        <Stat
          compact
          label="Komisyon"
          value={formatPercentBps(data.settings.commission_rate_bps)}
          hint={data.settings.configured ? 'Dağıtım hazır' : 'Dağıtım yapılandırma bekliyor'}
          tone={data.settings.configured ? 'positive' : 'warning'}
        />
        <Stat
          compact
          label="Bekleyen ödeme"
          value={formatNumber(data.payments.pending_count)}
          hint={`${formatNumber(data.payments.failed_count)} başarısız · ${formatNumber(
            data.payments.refunded_count,
          )} iade`}
        />
        <Stat
          compact
          label="İade tutarı"
          value={formatMoneyMinor(data.refunds.refunded_minor)}
          hint={`${formatNumber(data.refunds.refund_count)} iade`}
        />
        <Stat
          compact
          label="Net kazanç (dönem)"
          value={formatMoneyMinor(data.earnings.net_minor)}
          hint={`${formatCoins(data.earnings.net_coins)} coin`}
        />
        <Stat
          compact
          label="Yapılandırma bekleyen kazanç"
          value={formatNumber(data.earnings.pending_configuration_entries)}
          hint="Oran/USD tanımlanana kadar dağıtılmaz"
          tone="warning"
        />
      </div>

      <div className="charts-grid">
        <Card title="Satışlar" subtitle="Günlük ödenen satış">
          <TrendChart
            points={data.series}
            metric="sales_minor"
            color="#0f9d76"
            formatValue={(value) => formatMoneyMinor(value)}
          />
        </Card>
        <Card title="Harcama" subtitle="Günlük görüşme harcaması (coin)">
          <TrendChart points={data.series} metric="spent_coins" color="#5b45e0" />
        </Card>
        <Card title="Komisyon" subtitle="Günlük tahakkuk (USD)" className="wide-chart">
          <TrendChart
            points={data.series}
            metric="commission_minor"
            color="#b07a10"
            formatValue={(value) => formatMoneyMinor(value)}
          />
        </Card>
      </div>

      <div className="two-col">
        <Card title="Cüzdan durumu" subtitle="Mevcut toplam bakiyeler">
          <div className="mini-stats">
            <div>
              <span>Satın alınmış coin bakiyesi</span>
              <strong>{formatCoins(data.coins.purchased_balance_total)}</strong>
            </div>
            <div>
              <span>Bonus coin bakiyesi</span>
              <strong>{formatCoins(data.coins.bonus_balance_total)}</strong>
            </div>
            <div>
              <span>Bekleyen kazanç</span>
              <strong>{formatMoneyMinor(data.earnings.pending_minor_current)}</strong>
            </div>
            <div>
              <span>Çekilebilir kazanç</span>
              <strong>{formatMoneyMinor(data.earnings.available_minor_current)}</strong>
            </div>
            <div>
              <span>İşlemde</span>
              <strong>{formatMoneyMinor(data.earnings.in_transaction_minor_current)}</strong>
            </div>
            <div>
              <span>Çekilen</span>
              <strong>{formatMoneyMinor(data.earnings.withdrawn_minor_current)}</strong>
            </div>
          </div>
        </Card>
        <Card title="Çekim durumları" subtitle="Tüm talepler">
          {Object.keys(data.withdrawals).length === 0 ? (
            <p className="muted">Çekim talebi yok.</p>
          ) : (
            <ul className="plain-list">
              {Object.entries(data.withdrawals).map(([status, value]) => {
                const meta = withdrawalStatus(status);
                return (
                  <li key={status}>
                    <div className="row gap">
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                      <span>{formatNumber(value.count)} talep</span>
                    </div>
                    <strong>{formatMoneyMinor(value.amount_minor)}</strong>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="sub-block">
            <Link className="btn xs" to="/earnings">
              Çekim yönetimine git
            </Link>
          </div>
        </Card>
      </div>

      <div className="two-col">
        <Card title="Görüşme faturalama" subtitle="Dönem içi">
          <div className="mini-stats">
            <div>
              <span>Ücretlendirilen görüşme</span>
              <strong>{formatNumber(data.calls.charged_calls)}</strong>
            </div>
            <div>
              <span>Faturalanan süre</span>
              <strong>{formatNumber(data.calls.billed_seconds)} sn</strong>
            </div>
            <div>
              <span>Tahsil edilen coin</span>
              <strong>{formatCoins(data.calls.charged_coins)}</strong>
            </div>
            <div>
              <span>Bakiye yetersizliği</span>
              <strong>{formatCoins(data.calls.shortfall_coins)}</strong>
            </div>
          </div>
        </Card>
        <Card title="Döviz kurları" subtitle="Mevcut kurlar (bilgilendirme)">
          {data.exchange_rates.length === 0 ? (
            <p className="muted">Kur kaydı yok. Bu tablo yalnızca mevcut veriyi gösterir.</p>
          ) : (
            <ul className="plain-list">
              {data.exchange_rates.map((rate) => (
                <li key={`${rate.base}-${rate.quote}`}>
                  <span>
                    {rate.base}/{rate.quote}
                  </span>
                  <span className="mono">{(rate.rate_micros / 1_000_000).toFixed(4)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function PaymentsTab({ from, to }: { from: string; to: string }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search);
  const { data, loading, error, reload } = useAsync<Paged<PaymentRow>>(
    () =>
      rpc('admin_list_payments', {
        p_search: debounced || null,
        p_status: status || null,
        p_from: toIsoStart(from) ?? null,
        p_to: toIsoEnd(to) ?? null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debounced, status, from, to, offset],
  );

  return (
    <Card padded={false}>
      <div className="toolbar compact">
        <label className="search-box">
          <input
            placeholder="Ödeme ID, kullanıcı, sağlayıcı referansı…"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setOffset(0);
            }}
          />
        </label>
        <select
          className="input"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setOffset(0);
          }}
        >
          <option value="">Tüm durumlar</option>
          {PAYMENT_STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      {error && (
        <div className="pad">
          <ErrorBox error={error} onRetry={reload} />
        </div>
      )}
      {loading && !data && <Loading />}
      {data && (
        <>
          <div className="table-wrap compact">
            <table>
              <thead>
                <tr>
                  <th>Ödeme</th>
                  <th>Kullanıcı</th>
                  <th>Paket</th>
                  <th>Tutar</th>
                  <th>Coin</th>
                  <th>Sağlayıcı</th>
                  <th>Durum</th>
                  <th>Oluşturma</th>
                  <th>Ödeme</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => {
                  const meta = paymentStatus(row.status);
                  return (
                    <tr key={row.id}>
                      <td>
                        <span className="mono">{shortId(row.id)}</span>
                        {row.failure_code && (
                          <small className="muted block">Hata kodu: {row.failure_code}</small>
                        )}
                      </td>
                      <td>
                        <Link to={`/users/${row.user_id}`}>@{row.username}</Link>
                        {row.email && <small className="block muted">{row.email}</small>}
                      </td>
                      <td>{packageLabel(row.package_code)}</td>
                      <td>{formatMoneyMinor(row.amount_minor, row.currency)}</td>
                      <td>
                        {formatNumber(row.total_coins)}
                        <small className="muted block">
                          {formatNumber(row.base_coins)} + {formatNumber(row.bonus_coins)}
                        </small>
                      </td>
                      <td>{paymentProviderLabel(row.provider)}</td>
                      <td>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </td>
                      <td>{formatDateTime(row.created_at)}</td>
                      <td>{formatDateTime(row.paid_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {data.rows.length === 0 ? (
            <Empty title="Ödeme bulunamadı" hint="Tarih aralığını veya filtreleri değiştirin." />
          ) : (
            <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
          )}
        </>
      )}
    </Card>
  );
}

function LedgerTab({ from, to }: { from: string; to: string }) {
  const [entryType, setEntryType] = useState('');
  const [offset, setOffset] = useState(0);
  const { data, loading, error, reload } = useAsync<Paged<LedgerRow>>(
    () =>
      rpc('admin_list_coin_ledger', {
        p_entry_type: entryType || null,
        p_from: toIsoStart(from) ?? null,
        p_to: toIsoEnd(to) ?? null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [entryType, from, to, offset],
  );

  return (
    <Card padded={false}>
      <div className="toolbar compact">
        <select
          className="input"
          value={entryType}
          onChange={(event) => {
            setEntryType(event.target.value);
            setOffset(0);
          }}
        >
          <option value="">Tüm hareket tipleri</option>
          {COIN_ENTRY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      {error && (
        <div className="pad">
          <ErrorBox error={error} onRetry={reload} />
        </div>
      )}
      {loading && !data && <Loading />}
      {data && (
        <>
          <div className="table-wrap compact">
            <table>
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>Kullanıcı</th>
                  <th>Tip</th>
                  <th>Coin türü</th>
                  <th>Değişim</th>
                  <th>Önce</th>
                  <th>Sonra</th>
                  <th>Durum</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => {
                  const meta = coinEntry(row.entry_type);
                  return (
                    <tr key={row.id}>
                      <td>{formatDateTime(row.created_at)}</td>
                      <td>{row.username ? <Link to={`/users/${row.user_id}`}>@{row.username}</Link> : '—'}</td>
                      <td>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </td>
                      <td>{coinKindLabel(row.coin_kind)}</td>
                      <td className={row.delta >= 0 ? 'positive-text' : 'negative-text'}>
                        {row.delta > 0 ? '+' : ''}
                        {formatNumber(row.delta)}
                      </td>
                      <td>{formatNumber(row.balance_before)}</td>
                      <td>{formatNumber(row.balance_after)}</td>
                      <td>{coinStatusLabel(row.status)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {data.rows.length === 0 ? (
            <Empty title="Hareket bulunamadı" />
          ) : (
            <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
          )}
        </>
      )}
    </Card>
  );
}

function CommissionsTab({ from, to }: { from: string; to: string }) {
  const [offset, setOffset] = useState(0);
  const { data, loading, error, reload } = useAsync<Paged<CommissionRow>>(
    () =>
      rpc('admin_list_commissions', {
        p_from: toIsoStart(from) ?? null,
        p_to: toIsoEnd(to) ?? null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [from, to, offset],
  );

  return (
    <Card padded={false} title="Komisyon tahakkukları" subtitle="Kayıtlar değiştirilemez; düzeltme yalnızca yeni ters kayıtla yapılır.">
      {error && (
        <div className="pad">
          <ErrorBox error={error} onRetry={reload} />
        </div>
      )}
      {loading && !data && <Loading />}
      {data && (
        <>
          <div className="table-wrap compact">
            <table>
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>Kazanç sahibi</th>
                  <th>Brüt coin</th>
                  <th>Oran</th>
                  <th>Komisyon coin</th>
                  <th>Komisyon</th>
                  <th>Durum</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => {
                  const meta = commissionStatus(row.status);
                  return (
                    <tr key={row.id}>
                      <td>{formatDateTime(row.created_at)}</td>
                      <td>{row.callee_username ? `@${row.callee_username}` : '—'}</td>
                      <td>{formatNumber(row.gross_coins)}</td>
                      <td>{formatPercentBps(row.commission_rate_bps)}</td>
                      <td>{formatNumber(row.commission_coins)}</td>
                      <td>{formatMoneyMinor(row.commission_minor)}</td>
                      <td>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {data.rows.length === 0 ? (
            <Empty title="Komisyon kaydı yok" />
          ) : (
            <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
          )}
        </>
      )}
    </Card>
  );
}
