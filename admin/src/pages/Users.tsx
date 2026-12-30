import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  Loading,
  PageHeader,
  Pager,
} from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { rpc } from '../lib/rpc';
import { formatDate, formatDateTime, relativeTime, shortId, toIsoEnd, toIsoStart } from '../lib/format';
import { accountStatus, ageStatus, kycStatus, AGE_STATUS_OPTIONS, ACCOUNT_STATUS_OPTIONS } from '../lib/labels';
import type { Paged } from '../lib/types';

interface UserRow {
  id: string;
  username: string;
  email: string | null;
  country_code: string | null;
  avatar_url: string | null;
  created_at: string;
  status: string;
  language: string;
  email_confirmed_at: string | null;
  age_status: string | null;
  kyc_status: string | null;
  online: boolean;
  last_seen_at: string | null;
  admin_role: string | null;
  account_affiliation: 'agency_personal' | 'agency' | null;
  agency_id: string | null;
  agency_name: string | null;
  agency_login_email: string | null;
}

const LIMIT = 25;

export function Users() {
  const { hasPermission } = useAuth();
  const [params] = useSearchParams();
  const [search, setSearch] = useState(() => params.get('search') ?? '');
  /**
   * Komuta merkezindeki ülke kartları `?country=` ile açar; filtre kutusu URL'den
   * doldurulur ki yönetici tek dokunuşla o ülkenin kullanıcılarını görsün.
   */
  const [country, setCountry] = useState(() => (params.get('country') ?? '').toUpperCase());
  const [status, setStatus] = useState('');
  const [ageFilter, setAgeFilter] = useState('');
  const [verified, setVerified] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [offset, setOffset] = useState(0);
  const debouncedSearch = useDebouncedValue(search);
  const debouncedCountry = useDebouncedValue(country);

  const { data, loading, error, reload } = useAsync<Paged<UserRow>>(
    () =>
      rpc('admin_list_users', {
        p_search: debouncedSearch || null,
        p_country: debouncedCountry || null,
        p_status: status || null,
        p_age_status: ageFilter || null,
        p_email_verified: verified === '' ? null : verified === 'true',
        p_from: toIsoStart(from) ?? null,
        p_to: toIsoEnd(to) ?? null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debouncedSearch, debouncedCountry, status, ageFilter, verified, from, to, offset],
  );

  function resetFilters() {
    setSearch('');
    setCountry('');
    setStatus('');
    setAgeFilter('');
    setVerified('');
    setFrom('');
    setTo('');
    setOffset(0);
  }

  return (
    <>
      <PageHeader
        title="Kullanıcılar"
        subtitle="Arama, ülke, durum ve yaş doğrulamasına göre filtreleyin."
        actions={
          <button className="btn subtle" onClick={reload} disabled={loading}>
            Yenile
          </button>
        }
      />

      <Card padded={false}>
        <div className="toolbar">
          <label className="search-box">
            <Icon name="search" size={17} />
            <input
              placeholder="Kullanıcı adı, e-posta, ajans veya ID ara…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
              }}
            />
          </label>
          <input
            className="input narrow"
            placeholder="Ülke (TR)"
            maxLength={2}
            value={country}
            onChange={(event) => {
              setCountry(event.target.value.toUpperCase());
              setOffset(0);
            }}
          />
          <select
            className="input"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">Tüm durumlar</option>
            {ACCOUNT_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            className="input"
            value={ageFilter}
            onChange={(event) => {
              setAgeFilter(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">Yaş durumu</option>
            {AGE_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            className="input"
            value={verified}
            onChange={(event) => {
              setVerified(event.target.value);
              setOffset(0);
            }}
          >
            <option value="">E-posta doğrulaması</option>
            <option value="true">Doğrulanmış</option>
            <option value="false">Doğrulanmamış</option>
          </select>
          <input
            className="input"
            type="date"
            value={from}
            max={to || undefined}
            onChange={(event) => {
              setFrom(event.target.value);
              setOffset(0);
            }}
            aria-label="Kayıt başlangıç"
          />
          <input
            className="input"
            type="date"
            value={to}
            min={from || undefined}
            onChange={(event) => {
              setTo(event.target.value);
              setOffset(0);
            }}
            aria-label="Kayıt bitiş"
          />
          <button className="btn tiny subtle" onClick={resetFilters}>
            Temizle
          </button>
        </div>

        {error && (
          <div className="pad">
            <ErrorBox error={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <Loading />}
        {data && (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Kullanıcı</th>
                    <th>E-posta</th>
                    <th>Ülke</th>
                    <th>Durum</th>
                    <th>Yaş</th>
                    <th>KYC</th>
                    <th>Son görülme</th>
                    <th>Kayıt</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => {
                    const acc = accountStatus(row.status);
                    const age = ageStatus(row.age_status);
                    const kyc = kycStatus(row.kyc_status);
                    return (
                      <tr key={row.id}>
                        <td>
                          <div className="user-cell">
                            <span className={`presence ${row.online ? 'online' : ''}`} />
                            <div>
                              <Link className="strong-link" to={`/users/${row.id}`}>
                                @{row.username}
                              </Link>
                              <small className="mono">{shortId(row.id)}</small>
                              {row.admin_role && <Badge tone="violet">Yönetici</Badge>}
                              {row.account_affiliation && (
                                <div className="row gap wrap" style={{ marginTop: 4 }}>
                                  <Badge tone={row.account_affiliation === 'agency' ? 'violet' : 'blue'}>
                                    {row.agency_name ?? 'Ajans'}
                                  </Badge>
                                  <Badge tone="slate">
                                    {row.account_affiliation === 'agency'
                                      ? 'ajans hesabı'
                                      : 'ajansın bireysel hesabı'}
                                  </Badge>
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>
                          {row.email ? (
                            <span>
                              {row.email}
                              {row.account_affiliation === 'agency_personal' && (
                                <small className="muted"> · ajans girişi</small>
                              )}
                              {!row.email_confirmed_at && <Badge tone="amber">doğrulanmadı</Badge>}
                            </span>
                          ) : (
                            <span className="muted">gizli</span>
                          )}
                        </td>
                        <td>{row.country_code ?? '—'}</td>
                        <td>
                          <Badge tone={acc.tone}>{acc.label}</Badge>
                        </td>
                        <td>
                          <Badge tone={age.tone}>{age.label}</Badge>
                        </td>
                        <td>
                          <Badge tone={kyc.tone}>{kyc.label}</Badge>
                        </td>
                        <td title={formatDateTime(row.last_seen_at)}>{relativeTime(row.last_seen_at)}</td>
                        <td>{formatDate(row.created_at)}</td>
                        <td className="right">
                          <Link className="btn tiny" to={`/users/${row.id}`}>
                            Detay
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {data.rows.length === 0 ? (
              <Empty
                title="Kullanıcı bulunamadı"
                hint={
                  debouncedSearch ? (
                    <span style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <span>
                        Hesabını silen veya yönetici tarafından silinen kullanıcılar canlı
                        listede görünmez; kimlikleri arşivde durur.
                      </span>
                      <span className="row gap wrap" style={{ justifyContent: 'center' }}>
                        <Link
                          className="btn tiny"
                          to={`/self-deleted-users?q=${encodeURIComponent(debouncedSearch)}`}
                        >
                          Kendi silenlerde ara
                        </Link>
                        {hasPermission('users.manage') && (
                          <Link
                            className="btn tiny subtle"
                            to={`/deleted-users?q=${encodeURIComponent(debouncedSearch)}`}
                          >
                            Yönetici silmelerinde ara
                          </Link>
                        )}
                      </span>
                    </span>
                  ) : (
                    'Filtreleri değiştirerek tekrar deneyin.'
                  )
                }
              />
            ) : (
              <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
            )}
          </>
        )}
      </Card>
    </>
  );
}
