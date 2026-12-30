import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  InfoBanner,
  Loading,
  PageHeader,
  Pager,
  Stat,
} from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { rpc } from '../lib/rpc';
import { formatDate, formatDateTime, formatNumber, relativeTime, shortId } from '../lib/format';
import { accountStatus, ageStatus, kycStatus, roleLabel } from '../lib/labels';

/**
 * Aynı Cihazdaki Hesaplar — `public.user_devices` tablosunda aynı cihaz
 * parmak izine (device_hash) sahip 2+ hesabı cihaz başına gruplar.
 *
 * Sunucu sözleşmesi: supabase/migrations/20270230890000_admin_device_accounts.sql
 * (admin_list_device_accounts; users.view izni ister, e-posta yalnızca
 * users.email.view yetkisiyle döner).
 */

interface DeviceAccount {
  id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  country_code: string | null;
  avatar_url: string | null;
  created_at: string | null;
  status: string | null;
  role: string | null;
  admin_role: string | null;
  email_confirmed_at: string | null;
  kyc_status: string | null;
  age_status: string | null;
  last_seen_at: string | null;
  online: boolean;
  device_first_seen_at: string | null;
  device_last_seen_at: string | null;
  platform: string | null;
  os_name: string | null;
  os_version: string | null;
  device_model: string | null;
  app_version: string | null;
  client_last_seen_at: string | null;
}

interface DeviceGroup {
  device_hash: string;
  account_count: number;
  first_seen_at: string | null;
  last_seen_at: string | null;
  accounts: DeviceAccount[];
}

interface DeviceGroupsResponse {
  total: number;
  total_accounts: number;
  limit: number;
  offset: number;
  min_accounts: number;
  rows: DeviceGroup[];
}

const LIMIT = 20;

const PLATFORM_LABELS: Record<string, string> = {
  ios: 'iOS',
  android: 'Android',
  web: 'Web',
};

function platformText(value: string | null | undefined): string {
  if (!value) return 'Bilinmiyor';
  return PLATFORM_LABELS[value.toLowerCase()] ?? value;
}

function fullName(account: DeviceAccount): string {
  return [account.first_name, account.last_name].filter(Boolean).join(' ').trim();
}

function accountDeviceText(account: DeviceAccount): string {
  const text = [
    platformText(account.platform),
    account.device_model,
    account.os_name && account.os_version
      ? `${account.os_name} ${account.os_version}`
      : account.os_name,
    account.app_version ? `v${account.app_version}` : null,
  ]
    .filter((part): part is string => Boolean(part && String(part).trim()))
    .join(' · ');
  return text || '—';
}

function groupPlatforms(group: DeviceGroup): string[] {
  const values = new Set<string>();
  for (const account of group.accounts) {
    if (account.platform) values.add(platformText(account.platform));
  }
  return [...values];
}

function groupModels(group: DeviceGroup): string[] {
  const values = new Set<string>();
  for (const account of group.accounts) {
    if (account.device_model) values.add(account.device_model);
  }
  return [...values];
}

function groupOs(group: DeviceGroup): string[] {
  const values = new Set<string>();
  for (const account of group.accounts) {
    const os = [account.os_name, account.os_version].filter(Boolean).join(' ').trim();
    if (os) values.add(os);
  }
  return [...values];
}

function groupAppVersions(group: DeviceGroup): string[] {
  const values = new Set<string>();
  for (const account of group.accounts) {
    if (account.app_version) values.add(`v${account.app_version}`);
  }
  return [...values];
}

function groupStatusText(group: DeviceGroup): string {
  let active = 0;
  let restricted = 0;
  let suspended = 0;
  let closed = 0;
  for (const account of group.accounts) {
    if (account.status === 'active') active += 1;
    else if (account.status === 'restricted') restricted += 1;
    else if (account.status === 'suspended') suspended += 1;
    else if (account.status === 'closed') closed += 1;
  }
  const parts = [
    active ? `${active} aktif` : null,
    restricted ? `${restricted} kısıtlı` : null,
    suspended ? `${suspended} askıda` : null,
    closed ? `${closed} kapatıldı` : null,
  ].filter(Boolean);
  return parts.join(' · ') || '—';
}

function shortHash(hash: string): string {
  return `${hash.slice(0, 12)}…`;
}

export function DeviceAccounts() {
  const { hasPermission } = useAuth();
  const canSeeEmail = hasPermission('users.email.view');
  const [searchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const legacyTab = rawTab === 'auto-banned' ? 'device' : rawTab === 'call-banned' ? 'call' : null;
  const [search, setSearch] = useState('');
  const [minAccounts, setMinAccounts] = useState('2');
  const [offset, setOffset] = useState(0);
  const debouncedSearch = useDebouncedValue(search);

  const { data, loading, error, reload } = useAsync<DeviceGroupsResponse>(
    () =>
      rpc('admin_list_device_accounts', {
        p_search: debouncedSearch.trim() || null,
        p_min_accounts: Number(minAccounts) || 2,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debouncedSearch, minAccounts, offset],
  );

  const rows = data?.rows ?? [];
  const topAccountCount = rows.reduce(
    (best, group) => Math.max(best, Number(group.account_count) || 0),
    0,
  );

  // Eski bağlantılar (Aynı Cihazdaki Hesaplar sekmeleri) Ban Merkezi'ne gider.
  if (legacyTab) {
    const caseId = searchParams.get('case');
    const next = new URLSearchParams();
    next.set('tab', legacyTab);
    if (caseId) next.set('case', caseId);
    return <Navigate replace to={`/bans?${next.toString()}`} />;
  }

  function resetFilters() {
    setSearch('');
    setMinAccounts('2');
    setOffset(0);
  }

  return (
    <>
      <PageHeader
        title="Aynı Cihazdaki Hesaplar"
        subtitle="Aynı telefondan açılan hesapları, cihaz bilgilerini ve otomatik banlananları tek ekranda inceleyin."
        actions={
          <button className="btn subtle" onClick={reload} disabled={loading}>
            <Icon name="refresh" size={15} /> Yenile
          </button>
        }
      />

      <div className="stack">
        <InfoBanner title="Bu ekran ne gösteriyor?">
              Uygulama her cihaz için bir <strong>cihaz kodu</strong> oluşturur. Aynı kodla giriş
              yapan hesaplar <strong>aynı cihazda</strong> sayılır. Bir cihazda 2 veya daha fazla
              hesap varsa aşağıda gruplanır; en çok hesabı olan cihaz en üstte yer alır.
              <br />
              <strong>2 hesap:</strong> takip et. <strong>3+ hesap:</strong> otomatik ban eşiğidir
              (yönetici veya resmi hesap içeren gruplar hariç). Hesapları incelemek için karttaki
              hesap adına veya “Kullanıcı detayını aç” butonuna basabilirsin.
            </InfoBanner>

            <div className="stats-grid">
              <Stat
                label="Çoklu hesap cihazı"
                value={data ? formatNumber(data.total) : '—'}
                hint={
                  search.trim() || minAccounts !== '2'
                    ? 'Filtreyle eşleşen cihaz grubu'
                    : '2 veya daha fazla hesabı olan cihaz'
                }
                tone="accent"
              />
              <Stat
                label="Bu cihazlardaki hesap"
                value={data ? formatNumber(data.total_accounts) : '—'}
                hint="Listelenen gruplardaki toplam hesap"
                tone="warning"
              />
              <Stat
                label="En fazla hesap"
                value={topAccountCount > 0 ? formatNumber(topAccountCount) : '—'}
                hint="Bu sayfadaki en kalabalık cihaz"
              />
            </div>

            <Card padded={false}>
              <div className="toolbar">
                <label className="search-box">
                  <Icon name="search" size={17} />
                  <input
                    placeholder={
                      canSeeEmail
                        ? 'Hesap adı, ad soyad, e-posta, kullanıcı ID veya cihaz kodu ara…'
                        : 'Hesap adı, ad soyad, kullanıcı ID veya cihaz kodu ara…'
                    }
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      setOffset(0);
                    }}
                  />
                </label>
                <select
                  className="input"
                  value={minAccounts}
                  onChange={(event) => {
                    setMinAccounts(event.target.value);
                    setOffset(0);
                  }}
                  aria-label="En az hesap sayısı"
                >
                  <option value="2">En az 2 hesap</option>
                  <option value="3">En az 3 hesap</option>
                </select>
                <button className="btn tiny subtle" onClick={resetFilters}>
                  Temizle
                </button>
                <span className="muted small">
                  {data
                    ? `${formatNumber(data.total)} cihaz · ${formatNumber(data.total_accounts)} hesap`
                    : ''}
                </span>
              </div>

              {error && (
                <div className="pad">
                  <ErrorBox error={error} onRetry={reload} />
                </div>
              )}
              {loading && !data && <Loading label="Cihaz grupları yükleniyor…" />}
              {data && rows.length === 0 && (
                <Empty
                  title="Çoklu hesap bulunamadı"
                  hint={
                    debouncedSearch.trim() || minAccounts !== '2'
                      ? 'Arama veya filtreyle eşleşen cihaz grubu yok.'
                      : 'Şu anda aynı cihazda birden fazla hesabı olan kullanıcı yok.'
                  }
                />
              )}
            </Card>

            {data && rows.length > 0 && (
              <div className="stack">
                {rows.map((group, index) => {
                  const platforms = groupPlatforms(group);
                  const models = groupModels(group);
                  const osList = groupOs(group);
                  const appVersions = groupAppVersions(group);
                  const onlineCount = group.accounts.filter((account) => account.online).length;
                  const hasAdmin = group.accounts.some((account) => Boolean(account.admin_role));
                  const isRisk = group.account_count >= 3;
                  return (
                    <Card
                      key={group.device_hash}
                      title={
                        <span className="row gap wrap" style={{ alignItems: 'center' }}>
                          <span>Cihaz Grubu #{offset + index + 1}</span>
                          <Badge tone={isRisk ? 'red' : 'amber'}>
                            {isRisk
                              ? `${group.account_count} hesap · Riskli (3+)`
                              : `${group.account_count} hesap · Takip`}
                          </Badge>
                          {platforms.map((platform) => (
                            <Badge key={platform} tone="blue">
                              {platform}
                            </Badge>
                          ))}
                          {hasAdmin && <Badge tone="violet">Yönetici hesabı var</Badge>}
                          {onlineCount > 0 && (
                            <Badge tone="green">{onlineCount} çevrimiçi</Badge>
                          )}
                        </span>
                      }
                      subtitle={
                        <>
                          <span className="mono" title={group.device_hash}>
                            {shortHash(group.device_hash)}
                          </span>
                          {' · '}
                          Son görülme: {relativeTime(group.last_seen_at)}
                        </>
                      }
                      padded={false}
                    >
                      <div className="device-group-meta">
                        <div>
                          <span>Cihaz kodu (parmak izi)</span>
                          <strong className="mono" title={group.device_hash}>
                            {shortHash(group.device_hash)}
                          </strong>
                          <small>Aynı kod = aynı cihaz</small>
                        </div>
                        <div>
                          <span>Platform</span>
                          <strong>{platforms.length ? platforms.join(' / ') : '—'}</strong>
                        </div>
                        <div>
                          <span>Cihaz modeli</span>
                          <strong>{models.length ? models.join(', ') : '—'}</strong>
                        </div>
                        <div>
                          <span>İşletim sistemi</span>
                          <strong>{osList.length ? osList.join(', ') : '—'}</strong>
                        </div>
                        <div>
                          <span>Uygulama sürümü</span>
                          <strong>{appVersions.length ? appVersions.join(', ') : '—'}</strong>
                        </div>
                        <div>
                          <span>Hesap durumu</span>
                          <strong>{groupStatusText(group)}</strong>
                          <small>
                            {onlineCount > 0
                              ? `${onlineCount} hesap şu anda çevrimiçi`
                              : 'Şu anda çevrimiçi hesap yok'}
                          </small>
                        </div>
                        <div>
                          <span>İlk görülme</span>
                          <strong>{formatDateTime(group.first_seen_at)}</strong>
                        </div>
                        <div>
                          <span>Son görülme</span>
                          <strong>{relativeTime(group.last_seen_at)}</strong>
                          <small>{formatDateTime(group.last_seen_at)}</small>
                        </div>
                      </div>

                      <div className="device-accounts-list">
                        {group.accounts.map((account, accountIndex) => {
                          const acc = accountStatus(account.status);
                          const age = ageStatus(account.age_status);
                          const kyc = kycStatus(account.kyc_status);
                          const name = fullName(account);
                          return (
                            <div className="device-account-card" key={account.id}>
                              <div className="device-account-head">
                                <div className="device-account-title">
                                  <span
                                    className={`presence ${account.online ? 'online' : ''}`}
                                    title={account.online ? 'Çevrimiçi' : 'Çevrimdışı'}
                                  />
                                  <div className="device-account-name">
                                    <span className="device-account-index">
                                      Hesap {accountIndex + 1}
                                      {account.online ? ' · Çevrimiçi' : ''}
                                    </span>
                                    <Link
                                      className="strong-link"
                                      to={`/users/${account.id}`}
                                    >
                                      @{account.username ?? shortId(account.id)}
                                    </Link>
                                    {name && <small className="muted">{name}</small>}
                                    <small className="mono muted" title={account.id}>
                                      {shortId(account.id)}
                                    </small>
                                  </div>
                                </div>
                                <div className="device-account-badges">
                                  <Badge tone={acc.tone}>{acc.label}</Badge>
                                  {account.admin_role && (
                                    <Badge tone="violet">Yönetici</Badge>
                                  )}
                                  {account.role && account.role !== 'user' && (
                                    <Badge tone="violet">{roleLabel(account.role)}</Badge>
                                  )}
                                  {account.email_confirmed_at ? (
                                    <Badge tone="green">E-posta doğrulandı</Badge>
                                  ) : account.email ? (
                                    <Badge tone="amber">E-posta doğrulanmadı</Badge>
                                  ) : null}
                                  <Badge tone={age.tone}>Yaş: {age.label}</Badge>
                                  <Badge tone={kyc.tone}>KYC: {kyc.label}</Badge>
                                </div>
                              </div>

                              <div className="device-account-fields">
                                <div className="device-account-field">
                                  <span>E-posta</span>
                                  <strong>
                                    {account.email
                                      ? account.email
                                      : canSeeEmail
                                        ? '—'
                                        : 'gizli'}
                                  </strong>
                                </div>
                                <div className="device-account-field">
                                  <span>Ülke</span>
                                  <strong>{account.country_code || '—'}</strong>
                                </div>
                                <div className="device-account-field">
                                  <span>Kayıt tarihi</span>
                                  <strong>{formatDate(account.created_at)}</strong>
                                  <small>{relativeTime(account.created_at)}</small>
                                </div>
                                <div className="device-account-field">
                                  <span>Son görülme</span>
                                  <strong title={formatDateTime(account.last_seen_at)}>
                                    {account.online
                                      ? 'Çevrimiçi'
                                      : relativeTime(account.last_seen_at)}
                                  </strong>
                                  <small>{formatDateTime(account.last_seen_at)}</small>
                                </div>
                                <div className="device-account-field">
                                  <span>Bu cihazda ilk görülme</span>
                                  <strong>
                                    {formatDateTime(account.device_first_seen_at)}
                                  </strong>
                                </div>
                                <div className="device-account-field">
                                  <span>Bu cihazda son görülme</span>
                                  <strong>
                                    {formatDateTime(account.device_last_seen_at)}
                                  </strong>
                                  <small>{relativeTime(account.device_last_seen_at)}</small>
                                </div>
                                <div className="device-account-field">
                                  <span>Cihaz / uygulama</span>
                                  <strong>{accountDeviceText(account)}</strong>
                                </div>
                              </div>

                              <div className="device-account-footer">
                                <span className="muted small">
                                  Kullanıcı ID:{' '}
                                  <span className="mono">{account.id}</span>
                                </span>
                                <Link className="btn tiny" to={`/users/${account.id}`}>
                                  Kullanıcı detayını aç
                                </Link>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </Card>
                  );
                })}
                <Card>
                  <Pager
                    total={data.total}
                    limit={LIMIT}
                    offset={offset}
                    onChange={(next) => setOffset(next)}
                  />
                </Card>
              </div>
            )}
      </div>
    </>
  );
}
