import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/icons';
import {
  Badge,
  Card,
  CopyText,
  Empty,
  ErrorBox,
  KeyValue,
  Loading,
  Modal,
  PageHeader,
  Pager,
  Stat,
  Tabs,
} from '../components/ui';
import { useAuth } from '../auth/AuthProvider';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { friendlyError } from '../lib/rpc';
import {
  formatCoins,
  formatDateTime,
  formatMoneyMinor,
  formatNumber,
  relativeTime,
  shortId,
  toIsoEnd,
  toIsoStart,
} from '../lib/format';
import { ACCOUNT_STATUS_OPTIONS, accountStatus, countryLabel } from '../lib/labels';
import {
  SORT_OPTIONS,
  coinsWithKind,
  directionLabel,
  fetchBalances,
  fetchProvenance,
  giftTargetLabel,
  leaderboardPdfDoc,
  movementReason,
  provenancePdfDoc,
  sourceLabel,
  type BalancesResult,
  type CoinBalanceRow,
  type Provenance,
  type SortKey,
} from '../lib/walletCoins';
import { buildFinancePdfBlob, reportFilename } from './finance-center/financeCenterPdf';
import { downloadBlob, logFinanceAction } from './finance-center/shared';

const LIMIT_OPTIONS = [25, 50, 100, 200];
const REFRESH_OPTIONS = [
  { value: 0, label: 'Kapalı' },
  { value: 5000, label: '5 sn' },
  { value: 10000, label: '10 sn' },
  { value: 30000, label: '30 sn' },
];

type PanelTab = 'summary' | 'movements' | 'earnings' | 'calls' | 'gifts' | 'withdrawals';

/**
 * Güncel Cüzdan Coin: en yüksek bakiyeden en düşüğe anlık liste + tek tuşla
 * "bu coinler nasıl bulundu" dökümü ve PDF'i.
 */
export function WalletCoins() {
  const { me } = useAuth();
  const [params, setParams] = useSearchParams();

  const [search, setSearch] = useState(params.get('search') ?? '');
  const [country, setCountry] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState<SortKey>((params.get('sort') as SortKey) ?? 'coins_desc');
  const [onlyPositive, setOnlyPositive] = useState(true);
  const [limit, setLimit] = useState(50);
  const [offset, setOffset] = useState(0);
  const [refreshMs, setRefreshMs] = useState(10000);
  const [openUserId, setOpenUserId] = useState<string | null>(params.get('user_id'));
  const [busyPdf, setBusyPdf] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const debouncedSearch = useDebouncedValue(search);
  const debouncedCountry = useDebouncedValue(country);

  const { data, loading, error, reload } = useAsync<BalancesResult>(
    () =>
      fetchBalances({
        search: debouncedSearch,
        country: debouncedCountry,
        status: status || null,
        onlyPositive,
        sort,
        limit,
        offset,
      }),
    [debouncedSearch, debouncedCountry, status, onlyPositive, sort, limit, offset],
  );

  // Otomatik yenileme: sekme görünmüyorken veya bir döküm açıkken durur.
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const openRef = useRef(openUserId);
  openRef.current = openUserId;
  useEffect(() => {
    if (!refreshMs) return;
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      if (openRef.current) return;
      reloadRef.current();
    };
    const timer = window.setInterval(tick, refreshMs);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') reloadRef.current();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshMs]);

  // ?user_id=… ile yeni sekmede açıldığında döküm hazır gelsin.
  useEffect(() => {
    setOpenUserId(params.get('user_id'));
  }, [params]);

  function updateParam(key: string, value: string | null) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  }

  async function exportRowPdf(row: CoinBalanceRow) {
    setBusyPdf(row.user_id);
    setPdfError(null);
    try {
      const prov = await fetchProvenance(row.user_id, { limit: 300 });
      const blob = await buildFinancePdfBlob(provenancePdfDoc(prov, me?.username ?? '—'));
      downloadBlob(blob, reportFilename(provenancePdfDoc(prov, me?.username ?? '—'), 'pdf'));
      logFinanceAction('download_report', 'wallet_coins', row.user_id, { username: row.username });
    } catch (err) {
      setPdfError(friendlyError(err));
    } finally {
      setBusyPdf(null);
    }
  }

  async function exportLeaderboardPdf() {
    if (!data) return;
    setBusyPdf('leaderboard');
    setPdfError(null);
    try {
      const doc = leaderboardPdfDoc(
        data,
        me?.username ?? '—',
        { search: debouncedSearch, country: debouncedCountry, status, onlyPositive, sort, limit },
      );
      const blob = await buildFinancePdfBlob(doc);
      downloadBlob(blob, reportFilename(doc, 'pdf'));
      logFinanceAction('download_report', 'wallet_coins', null, { rows: data.rows.length });
    } catch (err) {
      setPdfError(friendlyError(err));
    } finally {
      setBusyPdf(null);
    }
  }

  const stats = data?.stats ?? {};

  return (
    <>
      <PageHeader
        title="Güncel Cüzdan Coin"
        subtitle="Canlı bakiye sıralaması; her hesabın coinleri nereden geldi ve nereye harcandı, tek bakışta."
        actions={
          <div className="row gap">
            <label className="row gap" style={{ gap: 6 }}>
              <span className="muted">Otomatik</span>
              <select
                className="input narrow"
                value={refreshMs}
                onChange={(event) => setRefreshMs(Number(event.target.value))}
              >
                {REFRESH_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <button className="btn subtle" onClick={reload} disabled={loading}>
              <Icon name="refresh" size={15} /> Yenile
            </button>
            <button
              className="btn subtle"
              onClick={() => void exportLeaderboardPdf()}
              disabled={!data || busyPdf === 'leaderboard'}
            >
              <Icon name="print" size={15} /> Liste PDF
            </button>
            <button
              className="btn subtle"
              onClick={() => window.open('/wallet-coins', '_blank', 'noopener,noreferrer')}
              title="Yeni sekmede aç"
            >
              <Icon name="external" size={15} /> Yeni sekme
            </button>
          </div>
        }
      />

      {pdfError && (
        <div className="alert error" style={{ marginBottom: 12 }}>
          {pdfError}
        </div>
      )}

      <div className="stats-grid">
        <Stat
          label="Dolaşımdaki coin"
          value={formatCoins(stats.coins_in_circulation ?? 0)}
          hint={`${formatNumber(stats.total_count ?? 0)} hesap süzüldü`}
          tone="accent"
        />
        <Stat label="En yüksek bakiye" value={formatCoins(stats.top_balance ?? 0)} />
        <Stat label="Satın alınan" value={formatCoins(stats.purchased_total ?? 0)} />
        <Stat label="Bonus" value={formatCoins(stats.bonus_total ?? 0)} />
        <Stat label="Ömür boyu harcanan" value={formatCoins(stats.lifetime_spent_total ?? 0)} />
        <Stat
          label="Pozitif bakiyeli"
          value={formatNumber(stats.positive_count ?? 0)}
          hint={data ? `Son veri ${relativeTime(data.generated_at)}` : undefined}
        />
      </div>

      <Card padded={false}>
        <div className="toolbar">
          <label className="search-box">
            <Icon name="search" size={17} />
            <input
              placeholder="Kullanıcı adı veya isim ara…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
                updateParam('search', event.target.value || null);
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
            <option value="">Tüm hesap durumları</option>
            {ACCOUNT_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            className="input"
            value={sort}
            onChange={(event) => {
              setSort(event.target.value as SortKey);
              setOffset(0);
              updateParam('sort', event.target.value);
            }}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            className="input narrow"
            value={limit}
            onChange={(event) => {
              setLimit(Number(event.target.value));
              setOffset(0);
            }}
            aria-label="Sayfa boyutu"
          >
            {LIMIT_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option} / sayfa
              </option>
            ))}
          </select>
          <label className="row gap" style={{ gap: 6 }}>
            <input
              type="checkbox"
              checked={onlyPositive}
              onChange={(event) => {
                setOnlyPositive(event.target.checked);
                setOffset(0);
              }}
            />
            <span className="muted">Yalnız bakiyesi olanlar</span>
          </label>
          <button
            className="btn tiny subtle"
            onClick={() => {
              setSearch('');
              setCountry('');
              setStatus('');
              setSort('coins_desc');
              setOnlyPositive(true);
              setOffset(0);
              updateParam('search', null);
              updateParam('sort', null);
            }}
          >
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
                    <th>#</th>
                    <th>Kullanıcı</th>
                    <th>Ülke</th>
                    <th>Durum</th>
                    <th className="right">Coin</th>
                    <th className="right">Satın alınan</th>
                    <th className="right">Bonus</th>
                    <th className="right">Harcanan</th>
                    <th className="right">Kazanç</th>
                    <th>Son hareket</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => {
                    const acc = accountStatus(row.account_status);
                    return (
                      <tr key={row.user_id}>
                        <td className="mono">{row.rank}</td>
                        <td>
                          <div className="user-cell">
                            <span className={`presence ${row.online ? 'online' : ''}`} />
                            <div>
                              <Link className="strong-link" to={`/users/${row.user_id}`}>
                                @{row.username}
                              </Link>
                              <small className="mono">{shortId(row.user_id)}</small>
                            </div>
                          </div>
                        </td>
                        <td title={countryLabel(row.country_code)}>{row.country_code ?? '—'}</td>
                        <td>
                          <Badge tone={acc.tone}>{acc.label}</Badge>
                        </td>
                        <td className="right mono">{formatNumber(row.total_coins)}</td>
                        <td className="right mono">{formatNumber(row.purchased_coins)}</td>
                        <td className="right mono">{formatNumber(row.bonus_coins)}</td>
                        <td className="right mono">{formatNumber(row.lifetime_spent_coins)}</td>
                        <td className="right mono" title={`Bekleyen ${formatMoneyMinor(
                          row.earnings_pending_minor,
                          row.earnings_currency ?? 'USD',
                        )} · Çekilen ${formatMoneyMinor(
                          row.earnings_withdrawn_minor,
                          row.earnings_currency ?? 'USD',
                        )}`}>
                          {formatMoneyMinor(row.earnings_available_minor, row.earnings_currency ?? 'USD')}
                        </td>
                        <td title={formatDateTime(row.wallet_updated_at)}>
                          {relativeTime(row.wallet_updated_at)}
                        </td>
                        <td className="right">
                          <div className="row gap tiny" style={{ justifyContent: 'flex-end' }}>
                            <button
                              className="btn tiny"
                              onClick={() => {
                                setOpenUserId(row.user_id);
                                updateParam('user_id', row.user_id);
                              }}
                            >
                              Kaynağı
                            </button>
                            <button
                              className="btn tiny subtle"
                              onClick={() => void exportRowPdf(row)}
                              disabled={busyPdf === row.user_id}
                              title="Bu kullanıcının tam coin dökümünü PDF indir"
                            >
                              {busyPdf === row.user_id ? '…' : 'PDF'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {data.rows.length === 0 ? (
              <Empty title="Bu filtrelerle coin cüzdanı yok" hint="“Yalnız bakiyesi olanlar” kapalıyken deneyin." />
            ) : (
              <Pager total={data.stats.total_count ?? 0} limit={data.limit} offset={data.offset} onChange={setOffset} />
            )}
          </>
        )}
      </Card>

      {openUserId && (
        <ProvenanceModal
          userId={openUserId}
          adminName={me?.username ?? '—'}
          onClose={() => {
            setOpenUserId(null);
            updateParam('user_id', null);
          }}
        />
      )}
    </>
  );
}

/* ------------------------------------------------------------- döküm paneli */

function ProvenanceModal({
  userId,
  adminName,
  onClose,
}: {
  userId: string;
  adminName: string;
  onClose: () => void;
}) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [limit, setLimit] = useState(300);
  const [tab, setTab] = useState<PanelTab>('summary');
  const [busy, setBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const load = useCallback(
    () => fetchProvenance(userId, { from: toIsoStart(from) ?? null, to: toIsoEnd(to) ?? null, limit }),
    [userId, from, to, limit],
  );
  const { data, loading, error, reload } = useAsync<Provenance>(load, [userId, from, to, limit]);

  async function exportPdf() {
    if (!data) return;
    setBusy(true);
    setPdfError(null);
    try {
      const doc = provenancePdfDoc(data, adminName);
      const blob = await buildFinancePdfBlob(doc);
      downloadBlob(blob, reportFilename(doc, 'pdf'));
      logFinanceAction('download_report', 'wallet_coins', userId, { username: data.identity.username });
    } catch (err) {
      setPdfError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  const identity = data?.identity;
  const wallet = data?.wallet;
  const earnings = data?.earnings_wallet;
  const recon = data?.reconciliation;
  const perms = data?.permissions;

  const tabs: { id: PanelTab; label: string; count?: number }[] = [
    { id: 'summary', label: 'Özet' },
    { id: 'movements', label: 'Coin hareketleri', count: data?.movements.length },
    { id: 'earnings', label: 'Kazanç', count: perms?.earnings ? data?.earnings.length : undefined },
    { id: 'calls', label: 'Görüşmeler', count: perms?.calls ? data?.calls.length : undefined },
    { id: 'gifts', label: 'Hediye', count: data?.gifts.length },
    { id: 'withdrawals', label: 'Çekimler', count: perms?.earnings ? data?.withdrawals.length : undefined },
  ];

  return (
    <Modal
      open
      wide
      title={identity ? `Coin kaynağı · @${identity.username}` : 'Coin kaynağı'}
      subtitle={
        identity
          ? `${identity.display_name ?? '—'} · ${countryLabel(identity.country_code)} · güncel ${formatCoins(
              wallet?.total_coins ?? 0,
            )} coin`
          : undefined
      }
      onClose={onClose}
      footer={
        <div className="row gap end" style={{ justifyContent: 'space-between', width: '100%' }}>
          <span className="muted">
            {data ? `Sunucu üretimi ${formatDateTime(data.generated_at)}` : ''}
          </span>
          <div className="row gap">
            <button className="btn subtle" onClick={reload} disabled={loading}>
              Yenile
            </button>
            <button className="btn primary" onClick={() => void exportPdf()} disabled={!data || busy}>
              {busy ? 'Hazırlanıyor…' : 'PDF indir'}
            </button>
          </div>
        </div>
      }
    >
      <div className="toolbar">
        <input
          className="input"
          type="date"
          value={from}
          max={to || undefined}
          onChange={(event) => setFrom(event.target.value)}
          aria-label="Başlangıç"
        />
        <input
          className="input"
          type="date"
          value={to}
          min={from || undefined}
          onChange={(event) => setTo(event.target.value)}
          aria-label="Bitiş"
        />
        <select className="input narrow" value={limit} onChange={(event) => setLimit(Number(event.target.value))}>
          {[100, 300, 500].map((option) => (
            <option key={option} value={option}>
              {option} satır
            </option>
          ))}
        </select>
        <Link className="btn tiny subtle" to={`/users/${userId}`} target="_blank" rel="noreferrer">
          Kullanıcı detayı
        </Link>
      </div>

      {pdfError && <div className="alert error">{pdfError}</div>}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data && <Loading />}

      {data && identity && wallet && earnings && recon && (
        <>
          <Tabs tabs={tabs} active={tab} onChange={setTab} />

          {tab === 'summary' && (
            <>
              <div className="stats-grid tight">
                <Stat label="Güncel coin" value={formatCoins(wallet.total_coins)} tone="accent" compact />
                <Stat label="Satın alınan" value={formatCoins(wallet.purchased_coins)} compact />
                <Stat label="Bonus" value={formatCoins(wallet.bonus_coins)} compact />
                <Stat label="Ömür boyu harcanan" value={formatCoins(wallet.lifetime_spent_coins)} compact />
                <Stat
                  label="Kullanılabilir kazanç"
                  value={formatMoneyMinor(earnings.available_minor, earnings.currency ?? 'USD')}
                  compact
                />
                <Stat
                  label="Bekleyen kazanç"
                  value={formatMoneyMinor(earnings.pending_minor, earnings.currency ?? 'USD')}
                  compact
                />
                <Stat
                  label="Çekilen"
                  value={formatMoneyMinor(earnings.withdrawn_minor, earnings.currency ?? 'USD')}
                  compact
                />
                <Stat
                  label="İşlemdekiler"
                  value={formatMoneyMinor(earnings.in_transaction_minor, earnings.currency ?? 'USD')}
                  compact
                />
              </div>

              <KeyValue
                rows={[
                  ['Kullanıcı ID', <CopyText value={identity.user_id} />],
                  ['Kullanıcı adı', identity.username],
                  ['Görünen ad', identity.display_name ?? '—'],
                  ['Ülke / dil', `${countryLabel(identity.country_code)} · ${identity.language ?? '—'}`],
                  ['Hesap durumu', accountStatus(identity.account_status).label],
                  ['Kayıt', formatDateTime(identity.created_at)],
                  ['Cüzdan güncelleme', formatDateTime(wallet.updated_at)],
                  [
                    'Defter uzlaşması',
                    (recon.drift ?? 0) === 0 ? (
                      <Badge tone="green">örtüşüyor</Badge>
                    ) : (
                      <Badge tone="red">
                        {formatNumber(recon.drift ?? 0)} coin sapma
                      </Badge>
                    ),
                  ],
                  [
                    'Defter özeti',
                    `${formatNumber(recon.ledger_count ?? 0)} kayıt · +${formatNumber(
                      recon.total_in ?? 0,
                    )} / −${formatNumber(recon.total_out ?? 0)} · net ${formatNumber(recon.net ?? 0)}`,
                  ],
                ]}
              />

              <h4 style={{ margin: '14px 0 6px' }}>Coinler nasıl birikti?</h4>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Kaynak türü</th>
                      <th className="right">Kayıt</th>
                      <th className="right">Gelen</th>
                      <th className="right">Giden</th>
                      <th className="right">Net</th>
                      <th>İlk</th>
                      <th>Son</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.breakdown.map((row) => (
                      <tr key={row.entry_type}>
                        <td>{sourceLabel(row.entry_type)}</td>
                        <td className="right mono">{formatNumber(row.count)}</td>
                        <td className="right mono">+{formatNumber(row.in_coins)}</td>
                        <td className="right mono">−{formatNumber(row.out_coins)}</td>
                        <td className="right mono">{coinsWithKind(row.net_coins)}</td>
                        <td>{formatDateTime(row.first_at)}</td>
                        <td>{formatDateTime(row.last_at)}</td>
                      </tr>
                    ))}
                    {!data.breakdown.length && (
                      <tr>
                        <td colSpan={7} className="muted">
                          Bu aralıkta defter kaydı yok.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {tab === 'movements' && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tarih</th>
                    <th>Kaynak</th>
                    <th>Açıklama</th>
                    <th>Kiminle</th>
                    <th className="right">Değişim</th>
                    <th className="right">Sonraki bakiye</th>
                  </tr>
                </thead>
                <tbody>
                  {data.movements.map((row) => (
                    <tr key={row.id}>
                      <td title={formatDateTime(row.created_at)}>{relativeTime(row.created_at)}</td>
                      <td>{sourceLabel(row.source)}</td>
                      <td>
                        {movementReason(row)}
                        {row.status && row.status !== 'completed' && (
                          <Badge tone="amber">{row.status}</Badge>
                        )}
                      </td>
                      <td>{row.counterparty_username ? `@${row.counterparty_username}` : '—'}</td>
                      <td className={`right mono ${row.delta > 0 ? 'positive-text' : 'negative-text'}`}>
                        {coinsWithKind(row.delta)}
                      </td>
                      <td className="right mono">{formatNumber(row.balance_after)}</td>
                    </tr>
                  ))}
                  {!data.movements.length && (
                    <tr>
                      <td colSpan={6} className="muted">
                        Kayıt bulunamadı.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              {data.movements.length >= data.limit && (
                <p className="muted pad">
                  {data.limit} satır gösterildi; tamamı için aralığı daraltın veya PDF indirin.
                </p>
              )}
            </div>
          )}

          {tab === 'earnings' &&
            (perms?.earnings ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Tarih</th>
                      <th>Tür</th>
                      <th>Kimden</th>
                      <th className="right">Brüt</th>
                      <th className="right">Komisyon</th>
                      <th className="right">Net coin</th>
                      <th className="right">Net para</th>
                      <th>Durum</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.earnings.map((row) => (
                      <tr key={row.id}>
                        <td>{formatDateTime(row.created_at)}</td>
                        <td>{sourceLabel(row.entry_type)}</td>
                        <td>{row.peer_username ? `@${row.peer_username}` : '—'}</td>
                        <td className="right mono">{formatNumber(row.gross_coins ?? 0)}</td>
                        <td className="right mono">{formatNumber(row.commission_coins ?? 0)}</td>
                        <td className="right mono">{formatNumber(row.net_coins ?? 0)}</td>
                        <td className="right mono">
                          {formatMoneyMinor(row.net_minor ?? 0, row.currency ?? 'USD')}
                        </td>
                        <td>{row.status}</td>
                      </tr>
                    ))}
                    {!data.earnings.length && (
                      <tr>
                        <td colSpan={8} className="muted">
                          Kazanç kaydı yok.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty title="Kazanç verisi görünüm yetkiniz dışında" hint="earnings.view yetkisi gerekir." />
            ))}

          {tab === 'calls' &&
            (perms?.calls ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Tarih</th>
                      <th>Yön</th>
                      <th>Kiminle</th>
                      <th className="right">Süre</th>
                      <th className="right">Faturalanan sn</th>
                      <th className="right">Harcanan coin</th>
                      <th className="right">Dk ücreti</th>
                      <th>Durum</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.calls.map((row) => (
                      <tr key={row.id}>
                        <td>{formatDateTime(row.created_at)}</td>
                        <td>{directionLabel(row.direction)}</td>
                        <td>{row.peer_username ? `@${row.peer_username}` : '—'}</td>
                        <td className="right mono">{formatNumber(row.duration_seconds ?? 0)} sn</td>
                        <td className="right mono">{formatNumber(row.billed_seconds ?? 0)}</td>
                        <td className="right mono">{formatNumber(row.charged_coins ?? 0)}</td>
                        <td className="right mono">{formatNumber(row.price_per_minute ?? 0)}</td>
                        <td>{row.status}</td>
                      </tr>
                    ))}
                    {!data.calls.length && (
                      <tr>
                        <td colSpan={8} className="muted">
                          Görüşme kaydı yok.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty title="Görüşme verisi görünüm yetkiniz dışında" hint="calls.view yetkisi gerekir." />
            ))}

          {tab === 'gifts' && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tarih</th>
                    <th>Yön</th>
                    <th>Hediye</th>
                    <th>Kiminle</th>
                    <th>Nereye</th>
                    <th className="right">Adet</th>
                    <th className="right">Birim</th>
                    <th className="right">Toplam coin</th>
                  </tr>
                </thead>
                <tbody>
                  {data.gifts.map((row) => (
                    <tr key={row.id}>
                      <td>{formatDateTime(row.created_at)}</td>
                      <td>{directionLabel(row.direction)}</td>
                      <td>{row.gift_name ?? '—'}</td>
                      <td>{row.peer_username ? `@${row.peer_username}` : '—'}</td>
                      <td>{giftTargetLabel(row.target)}</td>
                      <td className="right mono">{formatNumber(row.quantity ?? 0)}</td>
                      <td className="right mono">{formatNumber(row.unit_price ?? 0)}</td>
                      <td className="right mono">{formatNumber(row.total_coins ?? 0)}</td>
                    </tr>
                  ))}
                  {!data.gifts.length && (
                    <tr>
                      <td colSpan={8} className="muted">
                        Hediye kaydı yok.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'withdrawals' &&
            (perms?.earnings ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Talep</th>
                      <th>Sonuç</th>
                      <th className="right">Tutar</th>
                      <th>Sağlayıcı</th>
                      <th>Durum</th>
                      <th>Red gerekçesi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.withdrawals.map((row) => (
                      <tr key={row.id}>
                        <td>{formatDateTime(row.requested_at)}</td>
                        <td>{row.resolved_at ? formatDateTime(row.resolved_at) : '—'}</td>
                        <td className="right mono">
                          {formatMoneyMinor(row.amount_minor, row.currency ?? 'USD')}
                        </td>
                        <td>{row.provider ?? '—'}</td>
                        <td>{row.status}</td>
                        <td className="muted">{row.failure_reason ?? '—'}</td>
                      </tr>
                    ))}
                    {!data.withdrawals.length && (
                      <tr>
                        <td colSpan={6} className="muted">
                          Çekim talebi yok.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty title="Çekim verisi görünüm yetkiniz dışında" hint="earnings.view yetkisi gerekir." />
            ))}
        </>
      )}
    </Modal>
  );
}
