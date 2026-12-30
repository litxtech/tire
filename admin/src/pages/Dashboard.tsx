import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Card, DateRange, ErrorBox, InfoBanner, Loading, PageHeader, Stat } from '../components/ui';
import { TrendChart } from '../components/Chart';
import { useAsync } from '../lib/hooks';
import { rpc } from '../lib/rpc';
import {
  dateInputValue,
  formatCoins,
  formatMoneyMinor,
  formatNumber,
  toIsoEnd,
  toIsoStart,
} from '../lib/format';
import type { SeriesPoint } from '../lib/types';

interface DashboardData {
  generated_at: string;
  range: { from: string; to: string };
  users: { total: number; new_in_range: number; active_24h: number; online_now: number };
  calls: { completed_in_range: number; total_minutes_in_range: number; started_in_range: number };
  coins: {
    paid_sales_minor: number;
    purchased_coins_sold_in_range: number;
    bonus_coins_distributed_in_range: number;
    spent_in_range: number;
    refunded_in_range: number;
  };
  commission: { accrued_minor_in_range: number; accrued_coins_in_range: number };
  earnings: { pending_minor_current: number; available_minor_current: number };
  queues: {
    pending_withdrawals: number;
    pending_withdrawal_minor: number;
    failed_payments_in_range: number;
    pending_kyc: number;
    open_reports: number;
  };
  series: SeriesPoint[];
}

interface PublisherCounts {
  pending?: number;
  approved?: number;
}

export function Dashboard() {
  const { hasPermission } = useAuth();
  const canViewPublishers = hasPermission('publishers.view');
  const [from, setFrom] = useState(dateInputValue(6));
  const [to, setTo] = useState(dateInputValue(0));
  const { data, loading, error, reload } = useAsync<DashboardData>(
    () => rpc('admin_dashboard', { p_from: toIsoStart(from), p_to: toIsoEnd(to) }),
    [from, to],
  );
  const publisherCounts = useAsync<PublisherCounts | null>(
    () =>
      canViewPublishers
        ? rpc<PublisherCounts>('admin_publisher_counts')
        : Promise.resolve(null),
    [canViewPublishers],
  );
  const pendingPublishers = Number(publisherCounts.data?.pending) || 0;
  const approvedPublishers = Number(publisherCounts.data?.approved) || 0;

  return (
    <>
      <PageHeader
        title="Genel Bakış"
        subtitle="Platformun seçilen dönemdeki gerçek kullanım ve finans verileri."
        actions={<DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />}
      />

      {loading && !data && <Loading label="Dashboard verileri yükleniyor…" />}
      {error && <ErrorBox error={error} onRetry={reload} />}

      {data && (
        <div className="stack">
          <div className="stats-grid">
            <Stat
              label="Toplam kullanıcı"
              value={formatNumber(data.users.total)}
              hint={`${formatNumber(data.users.new_in_range)} yeni kayıt (dönem)`}
            />
            <Stat
              label="Son 24 saat aktif"
              value={formatNumber(data.users.active_24h)}
              hint={`${formatNumber(data.users.online_now)} şu anda çevrimiçi`}
              tone="accent"
            />
            <Stat
              label="Tamamlanan görüşme"
              value={formatNumber(data.calls.completed_in_range)}
              hint={`${formatNumber(data.calls.total_minutes_in_range)} dakika · ${formatNumber(
                data.calls.started_in_range,
              )} başlatılan`}
            />
            <Stat
              label="Ödenen satış"
              value={formatMoneyMinor(data.coins.paid_sales_minor)}
              hint={`${formatCoins(data.coins.purchased_coins_sold_in_range)} satıldı`}
              tone="positive"
            />
            <Stat
              label="Görüşme harcaması"
              value={formatCoins(data.coins.spent_in_range)}
              hint={`${formatCoins(data.coins.refunded_in_range)} iade`}
            />
            <Stat
              label="Komisyon (tahakkuk)"
              value={formatMoneyMinor(data.commission.accrued_minor_in_range)}
              hint={`${formatCoins(data.commission.accrued_coins_in_range)} karşılığı`}
            />
            <Stat
              label="Bekleyen kazanç"
              value={formatMoneyMinor(data.earnings.pending_minor_current)}
              hint="Platform geneli mevcut bakiye"
            />
            <Stat
              label="Çekilebilir kazanç"
              value={formatMoneyMinor(data.earnings.available_minor_current)}
              hint="Platform geneli mevcut bakiye"
              tone="positive"
            />
          </div>

          {data.queues.pending_withdrawals > 0 && (
            <InfoBanner title="Bekleyen para çekme talepleri" tone="warning">
              {formatNumber(data.queues.pending_withdrawals)} talep, toplam{' '}
              {formatMoneyMinor(data.queues.pending_withdrawal_minor)} tutarında işlem bekliyor.{' '}
              <Link to="/earnings">Çekim kuyruğuna git</Link>
            </InfoBanner>
          )}

          {pendingPublishers > 0 && (
            <InfoBanner title="Bekleyen yayıncı başvuruları" tone="warning">
              {formatNumber(pendingPublishers)} yayıncı başvurusu inceleme bekliyor.{' '}
              <Link to="/publishers">Yayıncı kuyruğuna git</Link>
            </InfoBanner>
          )}

          <div className="queue-grid">
            <Link to="/earnings" className="queue-card">
              <span>Bekleyen çekim</span>
              <strong>{formatNumber(data.queues.pending_withdrawals)}</strong>
              <small>{formatMoneyMinor(data.queues.pending_withdrawal_minor)}</small>
            </Link>
            <Link to="/finance" className="queue-card">
              <span>Başarısız ödeme</span>
              <strong>{formatNumber(data.queues.failed_payments_in_range)}</strong>
              <small>Seçilen dönemde</small>
            </Link>
            <Link to="/kyc" className="queue-card">
              <span>Bekleyen KYC</span>
              <strong>{formatNumber(data.queues.pending_kyc)}</strong>
              <small>İnceleme sırası</small>
            </Link>
            <Link to="/reports" className="queue-card">
              <span>Açık şikayet</span>
              <strong>{formatNumber(data.queues.open_reports)}</strong>
              <small>Yeni + inceleniyor</small>
            </Link>
            {canViewPublishers && (
              <Link to="/publishers" className="queue-card">
                <span>Bekleyen yayıncı başvurusu</span>
                <strong>{formatNumber(pendingPublishers)}</strong>
                <small>{formatNumber(approvedPublishers)} onaylı yayıncı</small>
              </Link>
            )}
          </div>

          <div className="charts-grid">
            <Card title="Yeni kayıtlar" subtitle="Günlük kayıt sayısı">
              <TrendChart points={data.series} metric="signups" color="#5b45e0" />
            </Card>
            <Card title="Görüşmeler" subtitle="Günlük başlatılan görüşme">
              <TrendChart points={data.series} metric="calls" color="#0f9d76" />
            </Card>
            <Card
              title="Satışlar"
              subtitle="Günlük ödenen satış (USD)"
              className="wide-chart"
            >
              <TrendChart
                points={data.series}
                metric="sales_minor"
                color="#b07a10"
                formatValue={(value) => formatMoneyMinor(value)}
              />
            </Card>
          </div>

          <Card title="Dönem özeti" subtitle="Ham sayaçlar">
            <div className="mini-stats">
              <div>
                <span>Dağıtılan bonus coin</span>
                <strong>{formatCoins(data.coins.bonus_coins_distributed_in_range)}</strong>
              </div>
              <div>
                <span>Ödenen satış adedi</span>
                <strong>{formatNumber(data.coins.purchased_coins_sold_in_range)} coin paketi</strong>
              </div>
              <div>
                <span>Komisyon (coin)</span>
                <strong>{formatCoins(data.commission.accrued_coins_in_range)}</strong>
              </div>
              <div>
                <span>Bekleyen çekim tutarı</span>
                <strong>{formatMoneyMinor(data.queues.pending_withdrawal_minor)}</strong>
              </div>
            </div>
            <p className="muted small">
              Veriler sunucudaki canlı tablolardan anlık hesaplanır. Bakiye alanları dönemden bağımsız,
              mevcut durumu gösterir.
            </p>
          </Card>
        </div>
      )}
    </>
  );
}
