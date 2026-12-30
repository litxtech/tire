import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  Chips,
  Empty,
  ErrorBlock,
  Loading,
  PageHeader,
  Pagination,
  Stat,
} from '../components/ui';
import { fetchAgencyEarningsSummary, fetchAgencyLedger } from '../lib/api';
import { dateTimeLabel, money, numberLabel, percentFromBps } from '../lib/format';
import { useAsync } from '../lib/hooks';
import {
  CREATOR_STATUS,
  LEDGER_STATUS,
  PLAN_TYPE_LABELS,
  ROLE_LABELS,
  lookup,
} from '../lib/labels';
import type { AgencyCommissionBucket } from '../lib/types';

const SOURCE_LABELS: Record<string, string> = {
  call_earning: 'Arama kazancı',
  gift: 'Hediye',
  subscription: 'Abonelik',
  coin_purchase: 'Coin satın alma',
  adjustment: 'Düzeltme',
  reversal: 'Ters kayıt',
};

const LEDGER_FILTERS: { value: string; label: string }[] = [
  { value: 'all', label: 'Tümü' },
  { value: 'pending', label: 'Beklemede' },
  { value: 'approved', label: 'Onaylandı' },
  { value: 'available', label: 'Kullanılabilir' },
  { value: 'on_hold', label: 'Bekletmede' },
  { value: 'paid', label: 'Ödendi' },
  { value: 'reversed', label: 'Geri alındı' },
  { value: 'rejected', label: 'Reddedildi' },
];

const PAGE_SIZE = 25;

function BucketList({ buckets, empty = '—' }: { buckets: AgencyCommissionBucket[]; empty?: string }) {
  if (buckets.length === 0) return <span className="muted-sm">{empty}</span>;
  return (
    <div className="stack-sm">
      {buckets.map((b) => (
        <div key={b.currency_code}>
          <div>
            <strong>{money(b.total_minor, b.currency_code)}</strong>
          </div>
          <div className="muted-sm">
            Kullanılabilir {money(b.available_minor, b.currency_code)} · Beklemede {money(b.pending_minor, b.currency_code)}
            {b.on_hold_minor > 0 ? ` · Bekletmede ${money(b.on_hold_minor, b.currency_code)}` : ''}
            {b.paid_minor > 0 ? ` · Ödenen ${money(b.paid_minor, b.currency_code)}` : ''}
          </div>
        </div>
      ))}
    </div>
  );
}

function BucketTotals({ buckets }: { buckets: AgencyCommissionBucket[] }) {
  if (buckets.length === 0) {
    return <Stat label="Ajans komisyonu" value="—" icon="bank" hint="Henüz tahakkuk yok" />;
  }
  return (
    <>
      {buckets.map((b) => (
        <Stat
          key={b.currency_code}
          label={`Ajans komisyonu (${b.currency_code})`}
          value={money(b.total_minor, b.currency_code)}
          icon="bank"
          tone="success"
          hint={`Kullanılabilir ${money(b.available_minor, b.currency_code)} · Beklemede ${money(b.pending_minor, b.currency_code)}`}
        />
      ))}
    </>
  );
}

export default function Earnings() {
  const { activeAgencyId } = useAuth();
  const agencyId = activeAgencyId as string;

  const [status, setStatus] = useState('all');
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    setOffset(0);
  }, [status]);

  const query = useAsync(
    async () => {
      const [summary, ledger] = await Promise.all([
        fetchAgencyEarningsSummary(agencyId),
        fetchAgencyLedger(agencyId, status, PAGE_SIZE, offset),
      ]);
      return { summary, ledger };
    },
    [agencyId, status, offset]
  );

  const summary = query.data?.summary;
  const ledger = query.data?.ledger;
  const totals = summary?.totals;
  const creators = summary?.creators ?? [];
  const representatives = summary?.representatives ?? [];

  return (
    <div className="stack">
      <PageHeader
        title="Kazançlar"
        subtitle="Doğrulanmış defterden üretici gelirleri, ajans komisyonları ve temsilci performansı."
        actions={
          <Button variant="soft" icon="refresh" onClick={query.reload} loading={query.loading}>
            Yenile
          </Button>
        }
      />

      {query.error && <ErrorBlock message={query.error} onRetry={query.reload} />}
      {!query.data && query.loading && <Loading />}

      {summary && totals && (
        <>
          <div className="stats-grid">
            <Stat
              label="Brüt gelir (tüm zamanlar)"
              value={money(totals.gross_all_time_minor, 'USD')}
              icon="chart"
              hint={`Son 30 gün ${money(totals.gross_30d_minor, 'USD')} · Bugün ${money(totals.gross_today_minor, 'USD')}`}
            />
            <Stat
              label="Platform payı"
              value={money(totals.platform_commission_all_time_minor, 'USD')}
              icon="card"
              hint={`Son 30 gün ${money(totals.platform_commission_30d_minor, 'USD')}`}
            />
            <Stat
              label="Üretici net geliri"
              value={money(totals.net_all_time_minor, 'USD')}
              icon="user"
              tone="accent"
              hint={`Son 30 gün ${money(totals.net_30d_minor, 'USD')} · Bugün ${money(totals.net_today_minor, 'USD')}`}
            />
            <Stat
              label="Üretici sayısı"
              value={`${numberLabel(totals.active_creator_count)} / ${numberLabel(totals.creator_count)}`}
              icon="users"
              tone="success"
              hint={`${numberLabel(totals.representative_count)} temsilci`}
            />
          </div>

          <div className="stats-grid">
            <BucketTotals buckets={totals.agency_commission} />
          </div>
          <div className="stats-grid">
            {totals.agency_creator_commission.length === 0 ? (
              <Stat label="Üretici geliri komisyonu" value="—" icon="bank" hint="Henüz tahakkuk yok" />
            ) : (
              totals.agency_creator_commission.map((b) => (
                <Stat
                  key={b.currency_code}
                  label={`Üretici geliri komisyonu (${b.currency_code})`}
                  value={money(b.total_minor, b.currency_code)}
                  icon="bank"
                  tone="accent"
                  hint={`Kullanılabilir ${money(b.available_minor, b.currency_code)} · Beklemede ${money(b.pending_minor, b.currency_code)}`}
                />
              ))
            )}
          </div>

          <Card title="Üretici gelirleri" subtitle="Üretici başına brüt/net gelir ve ajans komisyonu." noPadding>
            {creators.length === 0 ? (
              <Empty icon="users" title="Henüz üretici yok." body="İçerik üreticisi davet ettiğinizde gelirleri burada görünür." />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Üretici</th>
                      <th>Durum</th>
                      <th>Plan</th>
                      <th className="num">Brüt (tüm zamanlar)</th>
                      <th className="num">Net (tüm zamanlar)</th>
                      <th className="num">Brüt (30 gün)</th>
                      <th className="num">Net (30 gün)</th>
                      <th>Ajans komisyonu</th>
                    </tr>
                  </thead>
                  <tbody>
                    {creators.map((c) => {
                      const st = lookup(CREATOR_STATUS, c.creator_status, CREATOR_STATUS.invited);
                      return (
                        <tr key={c.membership_id}>
                          <td>
                            <div className="cell-user">
                              <Avatar src={c.avatar_url} name={c.username} size={34} />
                              <div>
                                <strong>@{c.username ?? '—'}</strong>
                                <div className="muted-sm">{c.country_code ?? '—'}</div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <Badge tone={st.tone}>{st.label}</Badge>
                          </td>
                          <td>{c.plan_name ?? <span className="muted-sm">Plan yok</span>}</td>
                          <td className="num">{money(c.gross_all_time_minor, 'USD')}</td>
                          <td className="num">{money(c.net_all_time_minor, 'USD')}</td>
                          <td className="num">{money(c.gross_30d_minor, 'USD')}</td>
                          <td className="num">{money(c.net_30d_minor, 'USD')}</td>
                          <td>
                            <BucketList buckets={c.agency_commission} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card title="Temsilci performansı" subtitle="Temsilci davetleri, nitelikli kayıtlar ve komisyonları." noPadding>
            {representatives.length === 0 ? (
              <Empty icon="userPlus" title="Henüz temsilci yok." body="Ekip sayfasından temsilci rolüyle üye davet edin." />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Temsilci</th>
                      <th>Kod</th>
                      <th>Durum</th>
                      <th className="num">Davet</th>
                      <th className="num">Nitelikli</th>
                      <th>Komisyon</th>
                      <th>Son aktif</th>
                    </tr>
                  </thead>
                  <tbody>
                    {representatives.map((r) => (
                      <tr key={r.user_id}>
                        <td>
                          <div className="cell-user">
                            <Avatar src={r.avatar_url} name={r.username} size={34} />
                            <div>
                              <strong>@{r.username ?? '—'}</strong>
                            </div>
                          </div>
                        </td>
                        <td className="mono">{r.representative_code ?? '—'}</td>
                        <td>
                          <Badge tone={r.status === 'active' ? 'success' : 'neutral'}>
                            {r.status === 'active' ? 'Aktif' : r.status === 'suspended' ? 'Askıda' : r.status}
                          </Badge>
                        </td>
                        <td className="num">{numberLabel(r.attributions)}</td>
                        <td className="num">{numberLabel(r.qualified)}</td>
                        <td>
                          <BucketList buckets={r.commission} />
                        </td>
                        <td className="nowrap">{dateTimeLabel(r.last_active_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      <Card title="Komisyon defteri" subtitle="Değiştirilemez kayıtlar; düzeltmeler ters kayıt veya düzeltme hareketiyle yapılır." noPadding>
        <div className="card-pad">
          <div className="filters-wrap">
            <Chips options={LEDGER_FILTERS} value={status} onChange={setStatus} />
          </div>
        </div>
        {ledger && ledger.rows.length === 0 ? (
          <Empty icon="file" title="Bu filtreye uyan defter kaydı yok." body="Komisyonlar onaylanıp yazıldıkça burada görünür." />
        ) : ledger ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>Tür</th>
                  <th>Hesap</th>
                  <th className="num">Brüt</th>
                  <th className="num">Esas taban</th>
                  <th className="num">Oran</th>
                  <th className="num">Komisyon</th>
                  <th>Durum</th>
                  <th>Dönem</th>
                </tr>
              </thead>
              <tbody>
                {ledger.rows.map((e) => {
                  const st = lookup(LEDGER_STATUS, e.ledger_status, LEDGER_STATUS.pending);
                  const actors = [
                    e.creator_username ? `@${e.creator_username}` : null,
                    e.representative_username ? `@${e.representative_username}` : null,
                  ].filter(Boolean);
                  return (
                    <tr key={e.id}>
                      <td className="nowrap">{dateTimeLabel(e.created_at)}</td>
                      <td>
                        <div>{PLAN_TYPE_LABELS[e.commission_type] ?? e.commission_type}</div>
                        <div className="muted-sm">{e.plan_name ?? '—'}</div>
                      </td>
                      <td>
                        <div>{SOURCE_LABELS[e.source_type] ?? e.source_type}</div>
                        {actors.length > 0 && <div className="muted-sm">{actors.join(' · ')}</div>}
                      </td>
                      <td className="num">{money(e.gross_amount_minor, e.currency_code)}</td>
                      <td className="num">{money(e.eligible_base_minor, e.currency_code)}</td>
                      <td className="num">
                        {e.commission_rate_bps != null ? percentFromBps(e.commission_rate_bps) : '—'}
                      </td>
                      <td className="num">
                        <strong>{money(e.commission_amount_minor, e.currency_code)}</strong>
                      </td>
                      <td>
                        <Badge tone={st.tone}>{st.label}</Badge>
                      </td>
                      <td>{e.reference_period ?? '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Loading />
        )}
        {ledger && ledger.total > PAGE_SIZE && (
          <Pagination total={ledger.total} limit={PAGE_SIZE} offset={offset} onChange={setOffset} />
        )}
      </Card>

      {summary && (
        <Alert kind="info">
          Bu sayfadaki tutarlar sunucudaki doğrulanmış gelir defterinden hesaplanır ({ROLE_LABELS[summary.role] ?? summary.role}{' '}
          görünümü). Coin hareketleri tek başına nakit kazanç sayılmaz; ödeme talebi için Cüzdan sayfasını kullanın.
        </Alert>
      )}
    </div>
  );
}
