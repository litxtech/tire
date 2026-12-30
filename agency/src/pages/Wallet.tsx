import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import {
  Alert,
  Button,
  Card,
  Empty,
  ErrorBlock,
  Loading,
  PageHeader,
  Stat,
} from '../components/ui';
import { fetchAgencyWallet } from '../lib/api';
import { dateTimeLabel, money, numberLabel } from '../lib/format';
import { useAsync } from '../lib/hooks';
import { WALLET_TX_LABELS } from '../lib/labels';

function txLabel(type: string): string {
  return WALLET_TX_LABELS[type] ?? type;
}

export default function Wallet() {
  const { activeAgencyId, capabilities } = useAuth();
  const agencyId = activeAgencyId as string;

  const query = useAsync(() => fetchAgencyWallet(agencyId), [agencyId]);
  const wallets = query.data?.wallets ?? [];
  const transactions = query.data?.transactions ?? [];
  const minMinor = query.data?.min_payout_minor ?? null;
  const minCurrency = query.data?.min_payout_currency ?? wallets[0]?.currency_code ?? 'USD';

  return (
    <div className="stack">
      <PageHeader
        title="Cüzdan"
        subtitle="Ajans komisyon bakiyeleri ve para hareketleri."
        actions={
          <>
            <Button variant="soft" icon="refresh" onClick={query.reload} loading={query.loading}>
              Yenile
            </Button>
            {capabilities.managePayouts && (
              <Link to="/payouts" className="btn btn-primary">
                <span>Ödeme talebi</span>
              </Link>
            )}
          </>
        }
      />

      {query.error && <ErrorBlock message={query.error} onRetry={query.reload} />}
      {!query.data && query.loading && <Loading />}

      {query.data && (
        <>
          {wallets.length === 0 ? (
            <Card>
              <Empty
                icon="bank"
                title="Henüz komisyon bakiyesi yok."
                body="Nitelikli kullanıcı ve üretici geliri komisyonları onaylandıkça cüzdan bakiyesi oluşur."
              />
            </Card>
          ) : (
            <div className="grid-2">
              {wallets.map((w) => (
                <Card key={`${w.agency_id}-${w.currency_code}`} className="wallet-card">
                  <div className="wallet-cur">{w.currency_code} cüzdanı</div>
                  <div className="stats-grid stats-grid-2">
                    <Stat
                      label="Kullanılabilir bakiye"
                      value={money(w.available_balance_minor, w.currency_code)}
                      icon="bank"
                      tone="success"
                    />
                    <Stat
                      label="Bekleyen"
                      value={money(w.pending_balance_minor, w.currency_code)}
                      icon="clock"
                      tone="warning"
                    />
                    <Stat
                      label="Bekletmede"
                      value={money(w.on_hold_balance_minor, w.currency_code)}
                      icon="alert"
                      tone={w.on_hold_balance_minor > 0 ? 'warning' : 'primary'}
                    />
                    <Stat
                      label="Toplam ödenen"
                      value={money(w.lifetime_paid_minor, w.currency_code)}
                      icon="check"
                    />
                  </div>
                  <div className="wallet-row">
                    <span className="muted-sm">Son güncelleme: {dateTimeLabel(w.updated_at)}</span>
                    {minMinor != null && minCurrency === w.currency_code && (
                      <span className="muted-sm">Minimum ödeme: {money(minMinor, w.currency_code)}</span>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}

          {minMinor != null && wallets.length > 0 && (
            <Alert kind="info">
              Minimum ödeme tutarı {money(minMinor, minCurrency)}. Ödeme talepleri yalnızca doğrulanmış banka/ödeme hesabına
              ve kullanılabilir bakiyeden oluşturulabilir.
            </Alert>
          )}

          <Card title="Cüzdan hareketleri" subtitle="Son para hareketleri; kayıtlar silinmez, düzeltmeler ters kayıtla yapılır." noPadding>
            {transactions.length === 0 ? (
              <Empty icon="card" title="Henüz cüzdan hareketi yok." body="Komisyonlar onaylandığında hareketler burada görünür." />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Tarih</th>
                      <th>Hareket</th>
                      <th>Referans</th>
                      <th>Not</th>
                      <th className="num">Tutar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.map((t) => {
                      const positive = Number(t.amount_minor) >= 0;
                      return (
                        <tr key={t.id}>
                          <td className="nowrap">{dateTimeLabel(t.created_at)}</td>
                          <td>{txLabel(t.transaction_type)}</td>
                          <td>
                            {t.reference_type ?? '—'}
                            {t.reference_id && <div className="muted-sm mono">{t.reference_id.slice(0, 8)}…</div>}
                          </td>
                          <td>{t.note ?? '—'}</td>
                          <td className="num">
                            <strong>
                              {positive ? '+' : '−'}
                              {money(Math.abs(Number(t.amount_minor)), t.currency_code)}
                            </strong>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Alert kind="info">
            Bu görünümde {numberLabel(wallets.length)} para birimi cüzdanı ve {numberLabel(transactions.length)} hareket
            listeleniyor. Ayrıntılı komisyon kırılımı için <Link to="/earnings">Kazançlar</Link> sayfasına bakın.
          </Alert>
        </>
      )}
    </div>
  );
}
