import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { useAsync } from '../lib/hooks';
import { fetchAgencyDashboard, fetchAgencyReport } from '../lib/api';
import {
  dateLabel,
  daysAgoIso,
  money,
  numberLabel,
  percentFromBps,
  todayIso,
} from '../lib/format';
import { CALC_METHOD_LABELS, PLAN_TYPE_LABELS } from '../lib/labels';
import {
  Alert,
  Badge,
  Button,
  Card,
  Chips,
  Empty,
  ErrorBlock,
  Loading,
  PageHeader,
  Stat,
} from '../components/ui';
import type { AgencyReport } from '../lib/types';

type RangePreset = '7' | '30' | '90';

function ReportSection({ agencyId }: { agencyId: string }) {
  const [range, setRange] = useState<RangePreset>('30');
  const from = daysAgoIso(Number(range) - 1);
  const to = todayIso();
  const report = useAsync<AgencyReport>(() => fetchAgencyReport(agencyId, from, to), [agencyId, from, to]);

  const daily = report.data?.daily ?? [];
  const maxDaily = useMemo(() => Math.max(1, ...daily.map((d) => Number(d.referrals ?? 0))), [daily]);
  const countries = report.data?.countries ?? [];
  const codes = report.data?.codes ?? [];

  return (
    <Card
      title="Dönemsel rapor"
      subtitle={`${dateLabel(from)} – ${dateLabel(to)}`}
      actions={
        <Chips<RangePreset>
          value={range}
          onChange={setRange}
          options={[
            { value: '7', label: '7 gün' },
            { value: '30', label: '30 gün' },
            { value: '90', label: '90 gün' },
          ]}
        />
      }
    >
      {report.error && <ErrorBlock message={report.error} onRetry={report.reload} />}
      {!report.data && report.loading && <Loading />}
      {report.data && (
        <div className="stack">
          <div className="report-grid">
            <div className="report-block">
              <h4 className="mini-title">Günlük davetler</h4>
              {daily.length === 0 ? (
                <Empty icon="chart" title="Bu aralıkta veri yok." />
              ) : (
                <div className="bars">
                  {daily.map((d) => (
                    <div className="bar-col" key={`${d.date}-${d.currency_code}`} title={`${dateLabel(d.date)} · ${d.referrals} davet · ${d.qualified} nitelikli · ${money(d.commission_minor, d.currency_code)}`}>
                      <div className="bar-track">
                        <div
                          className="bar-fill"
                          style={{ height: `${Math.max(4, (Number(d.referrals ?? 0) / maxDaily) * 100)}%` }}
                        />
                      </div>
                      <span className="bar-label">{dateLabel(d.date).slice(0, 6)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="report-side">
              <div className="report-block">
                <h4 className="mini-title">Ülke dağılımı</h4>
                {countries.length === 0 ? (
                  <Empty icon="globe" title="Veri oluşmadı." />
                ) : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Ülke</th>
                          <th className="num">Davet</th>
                          <th className="num">Nitelikli</th>
                        </tr>
                      </thead>
                      <tbody>
                        {countries.slice(0, 8).map((c) => (
                          <tr key={c.country_code}>
                            <td>{c.country_code}</td>
                            <td className="num">{numberLabel(c.referrals)}</td>
                            <td className="num">{numberLabel(c.qualified)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
              <div className="report-block">
                <h4 className="mini-title">En iyi kodlar</h4>
                {codes.length === 0 ? (
                  <Empty icon="key" title="Veri oluşmadı." />
                ) : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Kod</th>
                          <th>Kampanya</th>
                          <th className="num">Davet</th>
                        </tr>
                      </thead>
                      <tbody>
                        {codes.slice(0, 8).map((c) => (
                          <tr key={c.code}>
                            <td className="mono">{c.code}</td>
                            <td>{c.campaign_name ?? '—'}</td>
                            <td className="num">{numberLabel(c.attributions)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th className="num">Davet</th>
                  <th className="num">Nitelikli</th>
                  <th className="num">Komisyon</th>
                </tr>
              </thead>
              <tbody>
                {[...daily].reverse().map((d) => (
                  <tr key={`${d.date}-${d.currency_code}`}>
                    <td>{dateLabel(d.date)}</td>
                    <td className="num">{numberLabel(d.referrals)}</td>
                    <td className="num">{numberLabel(d.qualified)}</td>
                    <td className="num">{money(d.commission_minor, d.currency_code)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Card>
  );
}

export default function Overview() {
  const { activeAgencyId, activeMembership, refreshMe } = useAuth();
  const agencyId = activeAgencyId as string;
  const dash = useAsync(() => fetchAgencyDashboard(agencyId), [agencyId]);

  if (!activeAgencyId) return null;
  const data = dash.data;

  const plan = data?.agency.commission_plan ?? null;
  const wallets = data?.wallets ?? [];
  const ledgerTotals = data?.ledger_totals ?? [];

  return (
    <div className="stack">
      <PageHeader
        title="Genel Bakış"
        subtitle={`${activeMembership?.agency_name ?? data?.agency.name ?? ''} — kazanım, ekip ve komisyon özeti`}
        actions={
          <>
            <Button variant="soft" icon="refresh" onClick={() => { dash.reload(); void refreshMe(); }} loading={dash.loading}>
              Yenile
            </Button>
          </>
        }
      />

      {dash.error && <ErrorBlock message={dash.error} onRetry={dash.reload} />}
      {!data && dash.loading && <Loading />}

      {data && (
        <>
          {data.agency.status !== 'active' && (
            <Alert kind="warning">Ajans durumu: {data.agency.status}. Bazı işlemler bu durumda kısıtlı olabilir.</Alert>
          )}

          <div className="stats-grid">
            <Stat label="Davetler" value={numberLabel(data.stats.referrals)} icon="key" />
            <Stat label="Kayıtlar" value={numberLabel(data.stats.registered)} icon="userPlus" tone="accent" />
            <Stat label="Nitelikli" value={numberLabel(data.stats.qualified)} icon="check" tone="success" />
            <Stat label="Aktif kullanıcı" value={numberLabel(data.stats.active_users)} icon="users" />
            <Stat label="Dönüşüm" value={percentFromBps(data.stats.conversion_rate_bps)} icon="chart" tone="primary" hint="Kayıt → nitelikli" />
            <Stat label="Temsilci" value={numberLabel(data.stats.active_representatives)} icon="user" />
            <Stat label="Üretici" value={numberLabel(data.stats.active_creators)} icon="users" tone="accent" hint={`${numberLabel(data.stats.pending_creator_invites)} bekleyen davet`} />
            <Stat
              label="Üretici gelir tabanı"
              value={money(data.stats.creator_commission_base_usd_minor, 'USD')}
              icon="card"
              tone="success"
              hint="USD · doğrulanmış taban"
            />
          </div>

          <div className="grid-2">
            <Card
              title="Cüzdanlar"
              subtitle="Komisyon bakiyeleri sunucuda hesaplanır"
              actions={
                <Link to="/wallet" className="btn btn-ghost btn-sm">
                  <span>Cüzdan & hareketler</span>
                </Link>
              }
            >
              {(wallets.length === 0 && ledgerTotals.length === 0) && (
                <Empty
                  icon="bank"
                  title="Henüz komisyon bakiyesi yok."
                  body="İlk dönüşümler onaylandığında bakiyeler burada görünecek."
                />
              )}
              <div className="stack-sm">
                {wallets.map((w) => (
                  <div className="wallet-card" key={`${w.agency_id}-${w.currency_code}`}>
                    <div className="wallet-cur">{w.currency_code}</div>
                    <div className="wallet-row">
                      <span className="kv-label">Kullanılabilir</span>
                      <strong>{money(w.available_balance_minor, w.currency_code)}</strong>
                    </div>
                    <div className="wallet-row">
                      <span className="kv-label">Beklemede</span>
                      <span>{money(w.pending_balance_minor, w.currency_code)}</span>
                    </div>
                    <div className="wallet-row">
                      <span className="kv-label">Bekletmede</span>
                      <span>{money(w.on_hold_balance_minor, w.currency_code)}</span>
                    </div>
                    <div className="wallet-row">
                      <span className="kv-label">Toplam ödenen</span>
                      <span>{money(w.lifetime_paid_minor, w.currency_code)}</span>
                    </div>
                  </div>
                ))}
                {wallets.length === 0 &&
                  ledgerTotals.map((t) => (
                    <div className="wallet-card" key={t.currency_code}>
                      <div className="wallet-cur">{t.currency_code}</div>
                      <div className="wallet-row">
                        <span className="kv-label">Kullanılabilir</span>
                        <strong>{money(t.available_minor, t.currency_code)}</strong>
                      </div>
                      <div className="wallet-row">
                        <span className="kv-label">Beklemede</span>
                        <span>{money(t.pending_minor, t.currency_code)}</span>
                      </div>
                      <div className="wallet-row">
                        <span className="kv-label">Bekletmede</span>
                        <span>{money(t.on_hold_minor, t.currency_code)}</span>
                      </div>
                      <div className="wallet-row">
                        <span className="kv-label">Ödenen</span>
                        <span>{money(t.paid_minor, t.currency_code)}</span>
                      </div>
                    </div>
                  ))}
              </div>
            </Card>

            <Card title="Komisyon planı" subtitle="Ajansınıza atanan güncel plan">
              {!plan ? (
                <Empty icon="file" title="Henüz komisyon planı atanmadı." />
              ) : (
                <div className="kv-grid">
                  <div className="kv">
                    <span className="kv-label">Plan</span>
                    <span className="kv-value">{plan.name}</span>
                  </div>
                  <div className="kv">
                    <span className="kv-label">Tür</span>
                    <span className="kv-value">
                      <Badge tone="accent">{PLAN_TYPE_LABELS[plan.plan_type] ?? plan.plan_type}</Badge>
                    </span>
                  </div>
                  <div className="kv">
                    <span className="kv-label">Hesaplama</span>
                    <span className="kv-value">{CALC_METHOD_LABELS[plan.calculation_method] ?? plan.calculation_method}</span>
                  </div>
                  <div className="kv">
                    <span className="kv-label">Oran</span>
                    <span className="kv-value">
                      {plan.commission_rate_bps != null ? percentFromBps(plan.commission_rate_bps) : '—'}
                    </span>
                  </div>
                  <div className="kv">
                    <span className="kv-label">Sabit tutar</span>
                    <span className="kv-value">
                      {plan.fixed_amount_minor != null ? money(plan.fixed_amount_minor, plan.currency_code) : '—'}
                    </span>
                  </div>
                  <div className="kv">
                    <span className="kv-label">Para birimi</span>
                    <span className="kv-value">{plan.currency_code}</span>
                  </div>
                  <div className="kv">
                    <span className="kv-label">Gelir tabanı</span>
                    <span className="kv-value">{plan.revenue_basis ?? '—'}</span>
                  </div>
                  <div className="kv">
                    <span className="kv-label">Sürüm</span>
                    <span className="kv-value">v{plan.version}</span>
                  </div>
                </div>
              )}
              <Alert kind="info">
                Komisyonlar sunucudaki komisyon motoru tarafından hesaplanır ve değiştirilemez defter kayıtlarına yazılır.
                Panel yalnızca sonuçları gösterir.
              </Alert>
            </Card>
          </div>

          <ReportSection agencyId={agencyId} />
        </>
      )}
    </div>
  );
}
