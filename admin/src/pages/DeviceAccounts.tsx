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
import { formatDate, formatDateTime, formatMoneyMinor, formatNumber, initials, relativeTime, shortId } from '../lib/format';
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

/** Hesap odaklı görünümde cihaz grubu listesi yüklenmez; boş sonuç kullanılır. */
const EMPTY_GROUPS: DeviceGroupsResponse = {
  total: 0,
  total_accounts: 0,
  limit: LIMIT,
  offset: 0,
  min_accounts: 2,
  rows: [],
};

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

/** Aynı kalıcı cihaz imzasını paylaşan hesaplar ve aktiviteleri (`admin_list_device_siblings`). */
interface SiblingAccount {
  user_id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  email_domain: string | null;
  device_country: string | null;
  country_name: string | null;
  profile_country: string | null;
  city: string | null;
  device_model: string | null;
  is_emulator: boolean | null;
  signup_ip: string | null;
  registered_at: string | null;
  device_first_seen_at: string | null;
  device_last_seen_at: string | null;
  account_status: string | null;
  account_status_label: string | null;
  banned_until: string | null;
  suspended_until: string | null;
  is_self: boolean;
  is_official: boolean;
  official_kind: string | null;
  is_admin: boolean;
  out_calls: number | null;
  out_seconds: number | null;
  out_coins: number | null;
  in_calls: number | null;
  in_seconds: number | null;
  in_coins: number | null;
  messages: number | null;
  coins_balance: number | null;
  coins_purchased: number | null;
  coins_spent: number | null;
  task_coins: number | null;
  earnings_usd_minor: number | null;
  screenshots: number | null;
  posts: number | null;
  risk_score: number | null;
  risk_status: string | null;
}

interface SiblingGroup {
  kind: 'stable' | 'install';
  kind_label: string | null;
  hash: string;
  hash_short: string | null;
  device_model: string | null;
  os_name: string | null;
  os_version: string | null;
  platform: string | null;
  is_emulator: boolean | null;
  first_seen_at: string | null;
  last_seen_at: string | null;
  account_count: number | null;
  distinct_countries: number | null;
  accounts: SiblingAccount[];
}

interface SiblingsResponse {
  user_id: string;
  account: { username: string | null; display_name: string | null } | null;
  groups: SiblingGroup[];
  summary: { stable_groups: number; install_groups: number; total_accounts: number } | null;
}

function siblingMetric(label: string, value: string, tone?: 'amber' | 'red') {
  return (
    <span
      key={label}
      className={`badge ${tone === 'red' ? 'red' : tone === 'amber' ? 'amber' : 'slate'}`}
      title={label}
    >
      <strong>{value}</strong> {label}
    </span>
  );
}

function SiblingCard({ account }: { account: SiblingAccount }) {
  const name = account.display_name ?? account.username ?? 'Adsız hesap';
  const minutes = Math.round(Number(account.out_seconds ?? 0) / 60);
  const restricted = Boolean(account.banned_until) || Boolean(account.account_status && account.account_status !== 'active');
  const countryMismatch =
    Boolean(account.device_country) &&
    Boolean(account.profile_country) &&
    account.device_country !== account.profile_country;

  return (
    <div className="row gap wrap" style={{ alignItems: 'flex-start', gap: 12 }}>
      {account.avatar_url ? (
        <img src={account.avatar_url} alt="" className="avatar small" loading="lazy" />
      ) : (
        <span className="avatar placeholder small">{initials(name)}</span>
      )}
      <div style={{ flex: 1, minWidth: 220 }}>
        <div className="row gap wrap" style={{ alignItems: 'center' }}>
          <Link to={`/users/${account.user_id}`}>
            <strong>{name}</strong>
          </Link>
          {account.username ? <span className="muted small">@{account.username}</span> : null}
          {account.is_self ? <Badge tone="blue">Bu hesap</Badge> : null}
          {account.is_official ? (
            <Badge tone="green">Resmi{account.official_kind ? ` · ${account.official_kind}` : ''}</Badge>
          ) : null}
          {account.is_admin ? <Badge tone="amber">Yönetici</Badge> : null}
          {account.is_emulator ? <Badge tone="red">Sahte cihaz</Badge> : null}
          {restricted ? <Badge tone="red">{account.account_status_label ?? 'Engelli'}</Badge> : null}
          {account.risk_score ? <Badge tone="red">Risk {account.risk_score}</Badge> : null}
        </div>
        <div className="muted small">
          {[
            countryMismatch
              ? `cihaz ${account.device_country} · profil ${account.profile_country}`
              : account.device_country ?? account.country_name ?? account.profile_country,
            account.email_domain,
            account.registered_at ? `Kayıt ${formatDate(account.registered_at)}` : null,
            account.device_last_seen_at ? `Son ${relativeTime(account.device_last_seen_at)}` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </div>
        <div className="row gap wrap" style={{ marginTop: 6 }}>
          {siblingMetric('arama', `${formatNumber(account.out_calls)} · ${formatNumber(minutes)} dk`)}
          {siblingMetric(
            'aramada harcadı',
            `${formatNumber(account.out_coins)} coin`,
            account.out_coins ? 'amber' : undefined,
          )}
          {siblingMetric('gelen arama', formatNumber(account.in_calls))}
          {siblingMetric('kazandığı', `${formatNumber(account.in_coins)} coin`)}
          {siblingMetric('mesaj', formatNumber(account.messages))}
          {siblingMetric('bakiye', `${formatNumber(account.coins_balance)} coin`)}
          {siblingMetric(
            'satın aldı',
            `${formatNumber(account.coins_purchased)} coin`,
            account.coins_purchased ? 'red' : undefined,
          )}
          {siblingMetric('toplam harcadı', `${formatNumber(account.coins_spent)} coin`)}
          {siblingMetric('görev kazancı', `${formatNumber(account.task_coins)} coin`)}
          {siblingMetric('çekilebilir', formatMoneyMinor(account.earnings_usd_minor ?? 0))}
          {siblingMetric(
            'ekran görüntüsü',
            formatNumber(account.screenshots),
            account.screenshots ? 'amber' : undefined,
          )}
          {siblingMetric('gönderi', formatNumber(account.posts))}
        </div>
      </div>
    </div>
  );
}

function SiblingsView({ userId }: { userId: string }) {
  const { data, loading, error, reload } = useAsync<SiblingsResponse>(
    () => rpc('admin_list_device_siblings', { p_user_id: userId, p_limit: 60 }),
    [userId],
  );

  const groups = data?.groups ?? [];
  const summary = data?.summary;
  const stableCount = groups.find((group) => group.kind === 'stable')?.account_count ?? 0;
  const accountName = data?.account
    ? `${data.account.display_name ?? ''}${data.account.username ? ` @${data.account.username}` : ''}`.trim()
    : '';

  return (
    <>
      <PageHeader
        title="Aynı cihazdaki hesaplar"
        subtitle={
          data
            ? `${accountName || userId} · ${formatNumber(summary?.total_accounts)} hesap`
            : 'Bu hesabın kullandığı cihazlarda açılmış diğer hesaplar ve her birinin aktivitesi.'
        }
        actions={
          <div className="row gap">
            <Link className="btn small" to={`/users/${userId}`}>
              Kişi dosyası
            </Link>
            <button className="btn small subtle" onClick={reload} disabled={loading}>
              <Icon name="refresh" size={15} /> Yenile
            </button>
          </div>
        }
      />

      <div className="stack">
        <Link className="btn small subtle" to="/device-accounts">
          ← Tüm çoklu hesap cihazları
        </Link>

        {error && <ErrorBox error={error} onRetry={reload} />}
        {loading && !data && <Loading label="Cihazdaki hesaplar yükleniyor…" />}
        {data && groups.length === 0 && (
          <Empty
            title="Cihaz kaydı yok"
            hint="Bu hesabın kalıcı cihaz imzası ya da kurulum cihazı kaydı bulunamadı. Eski sürüm kayıtlarında cihaz izi tutulmamış olabilir."
          />
        )}

        {groups.length > 0 && (
          <>
            <div className="stats-grid">
              <Stat
                label="Kalıcı imza"
                value={formatNumber(summary?.stable_groups)}
                hint={`${formatNumber(stableCount)} hesap`}
                tone="accent"
              />
              <Stat
                label="Kurulum cihazı"
                value={formatNumber(summary?.install_groups)}
                hint="uygulama yeniden kurulunca değişir"
              />
              <Stat
                label="Toplam hesap"
                value={formatNumber(summary?.total_accounts)}
                hint="bu cihazlarda görülen"
                tone="danger"
              />
            </div>

            <InfoBanner title="Nasıl okumalı?">
              Kalıcı cihaz imzası donanım bilgilerinden üretilir; aynı model ve ayarlardaki iki
              telefon aynı imzayı verebilir. Ülke farkı, cihazın değil profilin bildirdiği konumu
              gösterir.
            </InfoBanner>

            {groups.map((group, index) => (
              <Card
                key={`${group.kind}-${group.hash}-${index}`}
                title={
                  <span className="row gap wrap" style={{ alignItems: 'center' }}>
                    <span>{group.kind_label ?? 'Cihaz'}</span>
                    <Badge tone={(group.account_count ?? 0) >= 3 ? 'red' : 'amber'}>
                      {formatNumber(group.account_count)} hesap
                    </Badge>
                    {group.is_emulator ? <Badge tone="red">Sahte cihaz</Badge> : null}
                  </span>
                }
                subtitle={
                  [
                    [
                      group.device_model,
                      group.os_name ? `${group.os_name} ${group.os_version ?? ''}`.trim() : null,
                      group.hash_short ? `imza ${group.hash_short}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · '),
                    group.distinct_countries
                      ? `${group.distinct_countries} farklı ülke bildirimi`
                      : null,
                    group.last_seen_at ? `Son kullanım ${relativeTime(group.last_seen_at)}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                }
              >
                <div className="stack">
                  {(group.accounts ?? []).map((account, subIndex) => (
                    <SiblingCard key={`${account.user_id}-${subIndex}`} account={account} />
                  ))}
                </div>
              </Card>
            ))}
          </>
        )}
      </div>
    </>
  );
}

export function DeviceAccounts() {
  const { hasPermission } = useAuth();
  const canSeeEmail = hasPermission('users.email.view');
  const [searchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const focusUser = searchParams.get('user');
  const legacyTab = rawTab === 'auto-banned' ? 'device' : rawTab === 'call-banned' ? 'call' : null;
  const [search, setSearch] = useState('');
  const [minAccounts, setMinAccounts] = useState('2');
  const [offset, setOffset] = useState(0);
  const debouncedSearch = useDebouncedValue(search);

  const { data, loading, error, reload } = useAsync<DeviceGroupsResponse>(
    () =>
      focusUser
        ? Promise.resolve(EMPTY_GROUPS)
        : rpc('admin_list_device_accounts', {
            p_search: debouncedSearch.trim() || null,
            p_min_accounts: Number(minAccounts) || 2,
            p_limit: LIMIT,
            p_offset: offset,
          }),
    [debouncedSearch, minAccounts, offset, focusUser],
  );

  const rows = data?.rows ?? [];
  const topAccountCount = rows.reduce(
    (best, group) => Math.max(best, Number(group.account_count) || 0),
    0,
  );

  // Hesap bazlı inceleme: "bu cihazdaki hesaplar ne yapmış?" ekranı.
  if (focusUser) {
    return <SiblingsView userId={focusUser} />;
  }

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
