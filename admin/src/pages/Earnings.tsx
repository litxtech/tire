import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import {
  Badge,
  Card,
  DateRange,
  Empty,
  ErrorBox,
  Field,
  InfoBanner,
  JsonBlock,
  KeyValue,
  Loading,
  Modal,
  PageHeader,
  Pager,
  Tabs,
} from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import {
  dateInputValue,
  formatCoins,
  formatDateTime,
  formatMoneyMinor,
  formatNumber,
  shortId,
  toIsoEnd,
  toIsoStart,
} from '../lib/format';
import {
  EARNINGS_STATUS_OPTIONS,
  WITHDRAWAL_STATUS_OPTIONS,
  earningsStatus,
  kycStatus,
  withdrawalStatus,
} from '../lib/labels';
import type { Paged } from '../lib/types';

interface EarningsRow {
  id: string;
  user_id: string;
  username: string | null;
  call_charge_id: string | null;
  entry_type: string;
  gross_coins: number;
  commission_coins: number;
  net_coins: number;
  gross_minor: number;
  commission_minor: number;
  net_minor: number;
  commission_rate_bps: number | null;
  usd_per_coin_micros: number | null;
  status: string;
  created_at: string;
}

interface WithdrawalRow {
  id: string;
  user_id: string;
  username: string;
  email: string | null;
  amount_minor: number;
  currency: string;
  status: string;
  payout_snapshot: unknown;
  provider: string | null;
  provider_reference: string | null;
  failure_reason: string | null;
  requested_at: string;
  resolved_at: string | null;
  kyc_status: string | null;
}

interface WithdrawalDetail {
  request: WithdrawalRow & {
    updated_at: string;
    kyc_reason: string | null;
    available_minor: number | null;
    pending_minor: number | null;
    in_transaction_minor: number | null;
    withdrawn_minor: number | null;
  };
  events: {
    id: string;
    event_type: string;
    status: string | null;
    actor_id: string | null;
    provider_reference: string | null;
    reason: string | null;
    created_at: string;
  }[];
}

const LIMIT = 25;

export function Earnings() {
  const { hasPermission } = useAuth();
  const canEarnings = hasPermission('earnings.view');
  const canWithdrawals = hasPermission('withdrawals.view');
  const [from, setFrom] = useState(dateInputValue(29));
  const [to, setTo] = useState(dateInputValue(0));
  const [tab, setTab] = useState<'earnings' | 'withdrawals'>(canWithdrawals ? 'withdrawals' : 'earnings');

  return (
    <>
      <PageHeader
        title="Kazanç ve Çekimler"
        subtitle="Kazanç kayıtları ve para çekme talepleri. Ödeme yalnızca sağlayıcı sonucuyla tamamlanır."
        actions={<DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />}
      />

      <Tabs
        tabs={[
          ...(canEarnings ? [{ id: 'earnings' as const, label: 'Kazanç Kayıtları' }] : []),
          ...(canWithdrawals ? [{ id: 'withdrawals' as const, label: 'Çekim Talepleri' }] : []),
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'earnings' && <EarningsTab from={from} to={to} />}
      {tab === 'withdrawals' && <WithdrawalsTab from={from} to={to} />}
    </>
  );
}

function EarningsTab({ from, to }: { from: string; to: string }) {
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const { data, loading, error, reload } = useAsync<Paged<EarningsRow>>(
    () =>
      rpc('admin_list_earnings', {
        p_status: status || null,
        p_from: toIsoStart(from) ?? null,
        p_to: toIsoEnd(to) ?? null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [status, from, to, offset],
  );

  return (
    <Card padded={false}>
      <div className="toolbar">
        <select
          className="input"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setOffset(0);
          }}
        >
          <option value="">Tüm durumlar</option>
          {EARNINGS_STATUS_OPTIONS.map((option) => (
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
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>Kullanıcı</th>
                  <th>Brüt</th>
                  <th>Komisyon</th>
                  <th>Net</th>
                  <th>Net (USD)</th>
                  <th>Durum</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => {
                  const meta = earningsStatus(row.status);
                  return (
                    <tr key={row.id}>
                      <td>{formatDateTime(row.created_at)}</td>
                      <td>
                        {row.username ? <Link to={`/users/${row.user_id}`}>@{row.username}</Link> : '—'}
                      </td>
                      <td>{formatCoins(row.gross_coins)}</td>
                      <td>{formatCoins(row.commission_coins)}</td>
                      <td>
                        <strong>{formatCoins(row.net_coins)}</strong>
                      </td>
                      <td>{formatMoneyMinor(row.net_minor)}</td>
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
            <Empty title="Kazanç kaydı bulunamadı" />
          ) : (
            <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
          )}
        </>
      )}
    </Card>
  );
}

function WithdrawalsTab({ from, to }: { from: string; to: string }) {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('withdrawals.manage');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search);
  const { data, loading, error, reload } = useAsync<Paged<WithdrawalRow>>(
    () =>
      rpc('admin_list_withdrawals', {
        p_search: debounced || null,
        p_status: status || null,
        p_from: toIsoStart(from) ?? null,
        p_to: toIsoEnd(to) ?? null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debounced, status, from, to, offset],
  );
  const [detailId, setDetailId] = useState<string | null>(null);

  return (
    <>
      <InfoBanner title="Ödeme kuralı" tone="warning">
        “Tamamlandı” durumu yalnızca gerçek ödeme sağlayıcısının doğrulanmış referansıyla girilebilir.
        Yönetici butonuna basmak tek başına ödeme sonucu sayılmaz. Minimum çekim 20 USD, üst limit
        tanımsızdır.
      </InfoBanner>

      <Card padded={false}>
        <div className="toolbar">
          <label className="search-box">
            <input
              placeholder="Talep ID, kullanıcı, sağlayıcı referansı…"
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
            {WITHDRAWAL_STATUS_OPTIONS.map((option) => (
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
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Talep</th>
                    <th>Kullanıcı</th>
                    <th>Tutar</th>
                    <th>KYC</th>
                    <th>Sağlayıcı</th>
                    <th>Durum</th>
                    <th>Talep</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => {
                    const meta = withdrawalStatus(row.status);
                    const kyc = kycStatus(row.kyc_status);
                    return (
                      <tr key={row.id}>
                        <td className="mono">{shortId(row.id)}</td>
                        <td>
                          <Link to={`/users/${row.user_id}`}>@{row.username}</Link>
                          {row.email && <small className="block muted">{row.email}</small>}
                        </td>
                        <td>
                          <strong>{formatMoneyMinor(row.amount_minor, row.currency)}</strong>
                        </td>
                        <td>
                          <Badge tone={kyc.tone}>{kyc.label}</Badge>
                        </td>
                        <td>{row.provider ?? '—'}</td>
                        <td>
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                        </td>
                        <td>{formatDateTime(row.requested_at)}</td>
                        <td className="right">
                          <button className="btn tiny" onClick={() => setDetailId(row.id)}>
                            Detay
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {data.rows.length === 0 ? (
              <Empty title="Çekim talebi bulunamadı" />
            ) : (
              <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
            )}
          </>
        )}
      </Card>

      {detailId && (
        <WithdrawalModal
          withdrawalId={detailId}
          canManage={canManage}
          onClose={() => setDetailId(null)}
          onChanged={() => {
            reload();
          }}
        />
      )}
    </>
  );
}

function WithdrawalModal({
  withdrawalId,
  canManage,
  onClose,
  onChanged,
}: {
  withdrawalId: string;
  canManage: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { data, loading, error, reload } = useAsync<WithdrawalDetail>(
    () => rpc('admin_get_withdrawal', { p_withdrawal_id: withdrawalId }),
    [withdrawalId],
  );
  const [nextStatus, setNextStatus] = useState('');
  const [reason, setReason] = useState('');
  const [providerRef, setProviderRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function transition() {
    if (!data) return;
    if (!nextStatus) {
      setActionError('Hedef durum seçin.');
      return;
    }
    if ((nextStatus === 'completed') && providerRef.trim().length < 3) {
      setActionError('Tamamlanma için sağlayıcı doğrulama referansı zorunludur.');
      return;
    }
    if ((nextStatus === 'failed' || nextStatus === 'rejected') && reason.trim().length < 3) {
      setActionError('Red veya başarısızlık için gerekçe zorunludur.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_transition_withdrawal', {
        p_withdrawal_id: withdrawalId,
        p_status: nextStatus,
        p_reason: reason.trim() || null,
        p_provider_reference: providerRef.trim() || null,
        p_idempotency_key: `ui-${crypto.randomUUID()}`,
      });
      setNotice('Durum güncellendi ve denetim kaydına yazıldı.');
      setNextStatus('');
      setReason('');
      setProviderRef('');
      reload();
      onChanged();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  const req = data?.request;
  const current = req ? withdrawalStatus(req.status) : null;

  return (
    <Modal
      open
      wide
      title={req ? `Çekim talebi · ${formatMoneyMinor(req.amount_minor, req.currency)}` : 'Çekim talebi'}
      subtitle={req ? `@${req.username} · ${formatDateTime(req.requested_at)}` : undefined}
      onClose={onClose}
      footer={
        <div className="row gap end">
          <button className="btn subtle" onClick={onClose}>
            Kapat
          </button>
        </div>
      }
    >
      {loading && !data && <Loading />}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {data && req && (
        <div className="stack">
          {notice && <div className="alert success">{notice}</div>}
          <KeyValue
            rows={[
              ['Talep ID', <span className="mono">{req.id}</span>],
              [
                'Kullanıcı',
                <Link to={`/users/${req.user_id}`} onClick={onClose}>
                  @{req.username}
                </Link>,
              ],
              ['Durum', current ? <Badge tone={current.tone}>{current.label}</Badge> : '—'],
              ['KYC', <Badge tone={kycStatus(req.kyc_status).tone}>{kycStatus(req.kyc_status).label}</Badge>],
              ['KYC notu', req.kyc_reason ?? '—'],
              ['Ödeme sağlayıcısı', req.provider ?? <span className="muted">tanımsız</span>],
              ['Sağlayıcı referansı', req.provider_reference ?? '—'],
              ['Hata nedeni', req.failure_reason ?? '—'],
              ['Talep', formatDateTime(req.requested_at)],
              ['Sonuçlanma', formatDateTime(req.resolved_at)],
            ]}
          />
          <div className="mini-stats">
            <div>
              <span>Çekilebilir</span>
              <strong>{formatMoneyMinor(req.available_minor)}</strong>
            </div>
            <div>
              <span>Beklemede</span>
              <strong>{formatMoneyMinor(req.pending_minor)}</strong>
            </div>
            <div>
              <span>İşlemde</span>
              <strong>{formatMoneyMinor(req.in_transaction_minor)}</strong>
            </div>
            <div>
              <span>Çekilen</span>
              <strong>{formatMoneyMinor(req.withdrawn_minor)}</strong>
            </div>
          </div>

          <div>
            <h3>Ödeme bilgisi (maskeli)</h3>
            <JsonBlock value={req.payout_snapshot} />
          </div>

          <div>
            <h3>Olay geçmişi</h3>
            {data.events.length === 0 ? (
              <p className="muted">Olay kaydı yok.</p>
            ) : (
              <ul className="timeline">
                {data.events.map((event) => (
                  <li key={event.id}>
                    <span className="dot" />
                    <div>
                      <strong>{event.event_type}</strong>
                      {event.status && <Badge tone={withdrawalStatus(event.status).tone}>{withdrawalStatus(event.status).label}</Badge>}
                      <div className="muted small">
                        {formatDateTime(event.created_at)}
                        {event.provider_reference && ` · ref: ${event.provider_reference}`}
                      </div>
                      {event.reason && <div className="small">{event.reason}</div>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {canManage && (
            <div className="sub-block bordered">
              <h3>Durum işlemi</h3>
              <p className="muted small">
                Mevcut durum: {current?.label}. Geçişler sunucuda doğrulanır. Ödeme sağlayıcısı tanımlı
                değilse işlem başlatılamaz/tamamlanamaz.
              </p>
              <div className="form-grid two">
                <Field label="Yeni durum" required>
                  <select value={nextStatus} onChange={(event) => setNextStatus(event.target.value)}>
                    <option value="">Seçin…</option>
                    {WITHDRAWAL_STATUS_OPTIONS.filter((option) => option.value !== req.status).map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field
                  label="Sağlayıcı referansı"
                  hint="Yalnızca tamamlanma için zorunlu; sağlayıcıdan gelen doğrulanmış referans."
                >
                  <input value={providerRef} onChange={(event) => setProviderRef(event.target.value)} />
                </Field>
              </div>
              <Field label="Gerekçe / not" hint="Red veya başarısızlık için zorunlu.">
                <textarea rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />
              </Field>
              {actionError && <div className="alert error">{actionError}</div>}
              <button className="btn primary" onClick={transition} disabled={busy}>
                {busy ? 'Uygulanıyor…' : 'Durumu uygula'}
              </button>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
