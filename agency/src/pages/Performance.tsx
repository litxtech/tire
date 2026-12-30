import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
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
  Pagination,
  Stat,
} from '../components/ui';
import { fetchAgencyAttributions } from '../lib/api';
import { dateLabel, dateTimeLabel, money, numberLabel } from '../lib/format';
import { useAsync } from '../lib/hooks';
import { ATTRIBUTION_STATUS, FRAUD_STATUS, lookup } from '../lib/labels';
import type { AgencyAttribution } from '../lib/types';

type FilterKey = 'all' | 'qualified' | 'pending' | 'review';

const FILTERS: { value: FilterKey; label: string }[] = [
  { value: 'all', label: 'Tümü' },
  { value: 'qualified', label: 'Nitelikli' },
  { value: 'pending', label: 'Bekleyen' },
  { value: 'review', label: 'İncelemede' },
];

const PAGE_SIZE = 25;

export default function Performance() {
  const { activeAgencyId } = useAuth();
  const agencyId = activeAgencyId as string;

  const [filter, setFilter] = useState<FilterKey>('all');
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    setOffset(0);
  }, [filter]);

  const query = useAsync(
    () => fetchAgencyAttributions(agencyId, filter, PAGE_SIZE, offset),
    [agencyId, filter, offset]
  );
  const rows = query.data?.rows ?? [];
  const total = Number(query.data?.total ?? 0);

  return (
    <div className="stack">
      <PageHeader
        title="Performans"
        subtitle="Davet koduyla bağlanan kullanıcılar, nitelik durumları ve komisyon tutarları."
        actions={
          <Button variant="soft" icon="refresh" onClick={query.reload} loading={query.loading}>
            Yenile
          </Button>
        }
      />

      {query.error && <ErrorBlock message={query.error} onRetry={query.reload} />}

      <Card>
        <div className="filters-wrap">
          <Chips
            options={FILTERS}
            value={filter}
            onChange={(v) => setFilter(v as FilterKey)}
          />
          <span className="muted-sm">{numberLabel(total)} kayıt</span>
        </div>
      </Card>

      {!query.data && query.loading && <Loading />}

      {query.data && (
        <>
          <div className="stats-grid">
            <Stat label="Bu görünümdeki kayıt" value={numberLabel(total)} icon="users" />
            <Stat label="Sayfadaki kayıt" value={numberLabel(rows.length)} icon="chart" tone="accent" />
          </div>

          <Card noPadding>
            {rows.length === 0 ? (
              <Empty
                icon="users"
                title="Bu filtreye uyan kayıt yok."
                body="Davet kodunuzu kullanan yeni kullanıcılar burada listelenir."
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Kullanıcı</th>
                      <th>Durum</th>
                      <th>Risk</th>
                      <th>Kod / Temsilci</th>
                      <th>Kaynak</th>
                      <th>Bağlanma</th>
                      <th>Kayıt / Nitelik</th>
                      <th className="num">Komisyon</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <AttributionRow key={row.id} row={row} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {total > PAGE_SIZE && (
            <Pagination total={total} limit={PAGE_SIZE} offset={offset} onChange={setOffset} />
          )}

          <Alert kind="info">
            Nitelikli kayıt, kullanıcının sunucudaki nitelik kurallarını tamamlamasıyla oluşur. Sahtecilik incelemesindeki
            kayıtlar için komisyon tahakkuk etmez; tutarlar yalnızca doğrulanmış defterden gelir.
          </Alert>
        </>
      )}
    </div>
  );
}

function AttributionRow({ row }: { row: AgencyAttribution }) {
  const statusInfo = lookup(ATTRIBUTION_STATUS, row.status, ATTRIBUTION_STATUS.active);
  const fraudInfo = lookup(FRAUD_STATUS, row.fraud_status, FRAUD_STATUS.clear);
  return (
    <tr>
      <td>
        <div>
          <strong>@{row.username ?? '—'}</strong>
        </div>
        <div className="muted-sm">{row.country_code ?? '—'}</div>
      </td>
      <td>
        <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
      </td>
      <td>
        <div className="cell-badges">
          <Badge tone={fraudInfo.tone}>{fraudInfo.label}</Badge>
          {row.risk_score != null && <span className="muted-sm">Risk: {row.risk_score}</span>}
        </div>
      </td>
      <td>
        {row.code ? <span className="mono">{row.code}</span> : '—'}
        {row.representative_username && <div className="muted-sm">@{row.representative_username}</div>}
      </td>
      <td>{row.acquisition_source ?? '—'}</td>
      <td className="nowrap">
        <div>{dateLabel(row.attributed_at)}</div>
        <div className="muted-sm">{row.expires_at ? `Bitiş: ${dateLabel(row.expires_at)}` : 'Süresiz'}</div>
      </td>
      <td className="nowrap">
        <div>{row.registered_at ? dateTimeLabel(row.registered_at) : '—'}</div>
        <div className="muted-sm">{row.qualified_at ? `Nitelik: ${dateTimeLabel(row.qualified_at)}` : 'Henüz nitelikli değil'}</div>
      </td>
      <td className="num">
        {row.commission_minor != null && row.currency_code
          ? money(row.commission_minor, row.currency_code)
          : '—'}
      </td>
    </tr>
  );
}
