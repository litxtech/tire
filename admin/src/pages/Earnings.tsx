import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { EarningsAdjustModal } from '../components/EarningsAdjustModal';
import {
  Badge,
  Card,
  DateRange,
  Empty,
  ErrorBox,
  Field,
  IconButton,
  JsonBlock,
  KeyValue,
  Loading,
  Modal,
  Note,
  PageHeader,
  Pager,
  Stat,
  Tabs,
} from '../components/ui';
import { useAsync, useDebouncedValue, useTabParam } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { supabase } from '../lib/supabase';
import {
  dateInputValue,
  formatCoins,
  formatDateTime,
  formatMoneyMinor,
  formatNumber,
  initials,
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

interface CreatorEarningsRow {
  user_id: string;
  username: string | null;
  avatar_url: string | null;
  country_code: string | null;
  account_status: string;
  pending_minor: number;
  available_minor: number;
  in_transaction_minor: number;
  withdrawn_minor: number;
  updated_at: string;
  kyc_status: string;
  lifetime_net_minor: number;
  lifetime_entries: number;
  last_earning_at: string | null;
  open_withdrawal: {
    id: string;
    amount_minor: number;
    status: string;
    requested_at: string;
  } | null;
}

interface CreatorEarningsSummary {
  threshold_minor: number;
  min_withdrawal_minor: number;
  payout_batch_day: number;
  next_payout_date: string;
  creators: number;
  available_minor: number;
  pending_minor: number;
  in_transaction_minor: number;
  withdrawn_minor: number;
  ready_count: number;
  near_count: number;
  pending_count: number;
  open_requests: number;
  open_request_minor: number;
}

interface CreatorEarningsPage {
  summary: CreatorEarningsSummary;
  filter: string;
  total: number;
  limit: number;
  offset: number;
  rows: CreatorEarningsRow[];
}

const LIMIT = 25;

export function Earnings() {
  const { hasPermission } = useAuth();
  const canEarnings = hasPermission('earnings.view');
  const canWithdrawals = hasPermission('withdrawals.view');
  const [searchParams] = useSearchParams();
  const focusUserId = searchParams.get('user_id');
  const [from, setFrom] = useState(dateInputValue(29));
  const [to, setTo] = useState(dateInputValue(0));
  const availableTabs = [
    ...(canWithdrawals ? (['live'] as const) : []),
    ...(canEarnings ? (['earnings'] as const) : []),
    ...(canWithdrawals ? (['withdrawals'] as const) : []),
  ];
  const defaultTab: 'earnings' | 'withdrawals' | 'live' =
    focusUserId && canWithdrawals ? 'live' : canWithdrawals ? 'withdrawals' : 'earnings';
  const [tab, setTab] = useTabParam<'earnings' | 'withdrawals' | 'live'>(availableTabs, defaultTab);

  return (
    <>
      <PageHeader
        title="Kazanç ve Çekimler"
        subtitle="Yaratıcı bakiyeleri, kazanç kayıtları ve para çekme talepleri. Ödeme yalnızca sağlayıcı sonucuyla tamamlanır."
        actions={<DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />}
      />

      <Tabs
        className="compact"
        tabs={[
          ...(canWithdrawals ? [{ id: 'live' as const, label: 'Canlı Kazançlar' }] : []),
          ...(canEarnings ? [{ id: 'earnings' as const, label: 'Kazanç Kayıtları' }] : []),
          ...(canWithdrawals ? [{ id: 'withdrawals' as const, label: 'Çekim Talepleri' }] : []),
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'live' && <LiveEarningsTab focusUserId={focusUserId} />}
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
      <div className="toolbar compact">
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
        {data && <span className="toolbar-note">{formatNumber(data.total)} kayıt</span>}
        <span className="toolbar-spacer" />
        <IconButton icon="refresh" label="Listeyi yenile" size="sm" tone="outline" onClick={reload} />
      </div>
      {error && (
        <div className="pad">
          <ErrorBox error={error} onRetry={reload} />
        </div>
      )}
      {loading && !data && <Loading />}
      {data && (
        <>
          <div className="table-wrap compact">
            <table>
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>Kullanıcı</th>
                  <th className="right">Brüt</th>
                  <th className="right">Komisyon</th>
                  <th className="right">Net</th>
                  <th className="right">Net (USD)</th>
                  <th>Durum</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => {
                  const meta = earningsStatus(row.status);
                  return (
                    <tr key={row.id}>
                      <td>
                        {formatDateTime(row.created_at)}
                        {row.commission_rate_bps !== null && (
                          <span className="cell-sub">%{(row.commission_rate_bps / 100).toFixed(0)} komisyon</span>
                        )}
                      </td>
                      <td>
                        {row.username ? <Link to={`/users/${row.user_id}`}>@{row.username}</Link> : '—'}
                      </td>
                      <td className="right num">{formatCoins(row.gross_coins)}</td>
                      <td className="right num muted">{formatCoins(row.commission_coins)}</td>
                      <td className="right num">
                        <strong>{formatCoins(row.net_coins)}</strong>
                      </td>
                      <td className="right num">{formatMoneyMinor(row.net_minor)}</td>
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

  // Ödeme kuralındaki tutar ve gün, sabit metin yerine canlı ayardan okunur.
  const payout = useAsync(
    () =>
      rpc<CreatorEarningsPage>('admin_list_creator_earnings', {
        p_search: null,
        p_filter: 'all',
        p_limit: 1,
        p_offset: 0,
      }).then((res) => res.summary),
    [],
  );

  return (
    <>
      <Note tone="warning" icon="info" title="Ödeme kuralı">
        “Tamamlandı” yalnızca doğrulanmış sağlayıcı referansıyla girilebilir; butona basmak tek
        başına ödeme sonucu sayılmaz.
        {payout.data
          ? ` Minimum çekim ${formatMoneyMinor(payout.data.min_withdrawal_minor)}; ödemeler her ayın ${payout.data.payout_batch_day}. günü toplanır.`
          : ''}
      </Note>

      <Card padded={false}>
        <div className="toolbar compact">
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
          {data && <span className="toolbar-note">{formatNumber(data.total)} talep</span>}
          <span className="toolbar-spacer" />
          <IconButton icon="refresh" label="Listeyi yenile" size="sm" tone="outline" onClick={reload} />
        </div>
        {error && (
          <div className="pad">
            <ErrorBox error={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <Loading />}
        {data && (
          <>
            <div className="table-wrap compact">
              <table>
                <thead>
                  <tr>
                    <th>Talep</th>
                    <th>Kullanıcı</th>
                    <th className="right">Tutar</th>
                    <th>KYC</th>
                    <th>Sağlayıcı</th>
                    <th>Durum</th>
                    <th>Talep zamanı</th>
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
                          {row.email && <span className="cell-sub">{row.email}</span>}
                        </td>
                        <td className="right num">
                          <strong>{formatMoneyMinor(row.amount_minor, row.currency)}</strong>
                        </td>
                        <td>
                          <Badge tone={kyc.tone}>{kyc.label}</Badge>
                        </td>
                        <td>
                          {row.provider ?? '—'}
                          {row.provider_reference && <span className="cell-sub">{row.provider_reference}</span>}
                        </td>
                        <td>
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                          {row.failure_reason && <span className="cell-sub">{row.failure_reason}</span>}
                        </td>
                        <td>{formatDateTime(row.requested_at)}</td>
                        <td className="right">
                          <div className="row-actions">
                            <IconButton
                              icon="eye"
                              label="Talep detayı"
                              size="sm"
                              tone="outline"
                              onClick={() => setDetailId(row.id)}
                            />
                          </div>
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
  const schedule = useAsync<{ batch_day: number; next_payout_date: string; is_batch_day: boolean }>(
    () => rpc('admin_get_payout_schedule'),
    [withdrawalId],
  );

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
          <button className="btn small subtle" onClick={onClose}>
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

          <div className="split-grid">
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
            <div className="stack">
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
              <details className="disclosure">
                <summary>Ödeme bilgisi (maskeli)</summary>
                <JsonBlock value={req.payout_snapshot} />
              </details>
            </div>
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
              {nextStatus === 'completed' && schedule.data && !schedule.data.is_batch_day ? (
                <Note tone="warning" icon="clock" title="Aylık ödeme günü">
                  Toplu ödeme günü ayın {schedule.data.batch_day}. Bugün o gün değil; erken gönderimde
                  kullanıcıya yine “Ödemen gönderildi” bildirimi gider ve havale süreleri bankasına
                  ait olarak iletilir.
                </Note>
              ) : null}
              <Field label="Gerekçe / not" hint="Red veya başarısızlık için zorunlu.">
                <textarea rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />
              </Field>
              {actionError && <div className="alert error">{actionError}</div>}
              <div className="row gap end">
                <button className="btn small primary" onClick={transition} disabled={busy}>
                  {busy ? 'Uygulanıyor…' : 'Durumu uygula'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function creatorState(
  row: CreatorEarningsRow,
  minMinor: number,
  thresholdMinor: number,
): { label: string; tone: 'green' | 'amber' | 'blue' | 'gray' } {
  if (row.open_withdrawal) return { label: 'Çekimde', tone: 'amber' };
  if (row.available_minor >= minMinor) return { label: 'Ödeme hazır', tone: 'green' };
  if (row.available_minor >= thresholdMinor) return { label: '$50 eşiğinde', tone: 'blue' };
  if (row.pending_minor > 0) return { label: 'Birikiyor', tone: 'gray' };
  return { label: 'Hareketsiz', tone: 'gray' };
}

function LiveEarningsTab({ focusUserId }: { focusUserId: string | null }) {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const canAdjust = hasPermission('finance.adjust');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [offset, setOffset] = useState(0);
  const [adjustTarget, setAdjustTarget] = useState<CreatorEarningsRow | null>(null);
  const [conn, setConn] = useState<'connecting' | 'live' | 'reconnecting'>('connecting');
  const [lastSignalAt, setLastSignalAt] = useState<string | null>(null);
  const [signalCount, setSignalCount] = useState(0);
  const debounced = useDebouncedValue(search);

  const { data, loading, error, reload } = useAsync<CreatorEarningsPage>(
    () =>
      rpc('admin_list_creator_earnings', {
        p_search: debounced || null,
        p_filter: filter,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debounced, filter, offset],
  );

  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  // Cüzdan değişimleri Supabase Realtime ile anlık gelir; olay fırtınasında
  // tek istek atılır. Bağlantı koparsa 5 saniye sonra yeniden kurulur.
  useEffect(() => {
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let retry: number | null = null;
    let scheduled: number | null = null;

    const scheduleReload = () => {
      if (scheduled !== null) window.clearTimeout(scheduled);
      scheduled = window.setTimeout(() => {
        scheduled = null;
        if (active) reloadRef.current();
      }, 800);
    };

    const cleanupChannel = () => {
      if (channel) {
        void supabase.removeChannel(channel);
        channel = null;
      }
    };

    const onChange = () => {
      if (!active) return;
      setLastSignalAt(new Date().toISOString());
      setSignalCount((count) => count + 1);
      scheduleReload();
    };

    const connect = () => {
      if (!active) return;
      cleanupChannel();
      setConn((prev) => (prev === 'live' ? 'reconnecting' : 'connecting'));
      channel = supabase
        .channel(`web-admin-creator-earnings-${Date.now()}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'earnings_wallets' },
          onChange,
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'earnings_wallets' },
          onChange,
        )
        .subscribe((status) => {
          if (!active) return;
          if (status === 'SUBSCRIBED') {
            setConn('live');
            reloadRef.current();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            setConn('reconnecting');
            if (retry !== null) window.clearTimeout(retry);
            retry = window.setTimeout(() => {
              if (active) connect();
            }, 5000);
          }
        });
    };

    connect();
    return () => {
      active = false;
      if (retry !== null) window.clearTimeout(retry);
      if (scheduled !== null) window.clearTimeout(scheduled);
      cleanupChannel();
    };
  }, []);

  // Yedek tazeleme: sayfa görünürken 30 saniyede bir ve sekmeye dönünce bir kez.
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') reloadRef.current();
    };
    const timer = window.setInterval(tick, 30_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') reloadRef.current();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const summary = data?.summary ?? null;
  const rows = data?.rows ?? [];
  const thresholdMinor = summary?.threshold_minor ?? 5000;
  const minMinor = summary?.min_withdrawal_minor ?? 7500;

  return (
    <>
      <Note tone="info" icon="info" title="Otomatik bildirim">
        Çekilebilir kazancı {formatMoneyMinor(thresholdMinor)} eşiğine ulaşan her yaratıcı için çekim
        yetkililerine bir kez bildirim gider. Liste canlı güncellenir; bağlantı koparsa 30 saniyede bir
        yenilenir.
        {canAdjust
          ? ' “Kazanç bakiyesini düzenle” bir kullanıcının çekilebilir bakiyesini mutlak değere ayarlar; gerekçe zorunludur, düzeltme denetim kaydına işlenir ve kullanıcıya hesabının dilinde bildirim gider.'
          : ''}
        {summary
          ? ` Minimum çekim ${formatMoneyMinor(minMinor)}; ödemeler her ayın ${summary.payout_batch_day}. günü toplanır.`
          : ''}
      </Note>

      {focusUserId && (
        <Note tone="info" icon="users" title="Bildirimden açıldı">
          İlgili kullanıcı listede işaretlenmediyse doğrudan açabilirsiniz:{' '}
          <Link to={`/users/${focusUserId}`}>Kullanıcı detayı</Link>
        </Note>
      )}

      {summary && (
        <div className="stats-grid compact" style={{ marginBottom: 14 }}>
          <Stat
            compact
            label="Çekilebilir toplam"
            value={formatMoneyMinor(summary.available_minor)}
            hint={`${formatNumber(summary.creators)} yaratıcı`}
            tone="accent"
          />
          <Stat
            compact
            label="Bekleyen kazanç"
            value={formatMoneyMinor(summary.pending_minor)}
            hint={`${formatNumber(summary.pending_count)} yaratıcıda`}
          />
          <Stat
            compact
            label="Çekimde"
            value={formatMoneyMinor(summary.in_transaction_minor)}
            hint={`${formatNumber(summary.open_requests)} açık talep`}
            tone={summary.open_requests > 0 ? 'warning' : 'default'}
          />
          <Stat compact label="Şimdiye kadar ödenen" value={formatMoneyMinor(summary.withdrawn_minor)} />
          <Stat
            compact
            label="Ödeme hazır"
            value={formatNumber(summary.ready_count)}
            hint={`≥ ${formatMoneyMinor(summary.min_withdrawal_minor)}`}
            tone={summary.ready_count > 0 ? 'positive' : 'default'}
          />
          <Stat
            compact
            label="$50 eşiğinde"
            value={formatNumber(summary.near_count)}
            hint={`Sonraki ödeme: ${summary.next_payout_date}`}
            tone={summary.near_count > 0 ? 'accent' : 'default'}
          />
          <Stat compact label="Açık talep tutarı" value={formatMoneyMinor(summary.open_request_minor)} />
          <Stat compact label="Ödeme günü" value={`${summary.payout_batch_day}. gün`} hint="Europe/Istanbul" />
        </div>
      )}

      <Card padded={false}>
        <div className="toolbar compact">
          <label className="search-box">
            <input
              placeholder="Kullanıcı adı ara…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
              }}
            />
          </label>
          <select
            className="input"
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
              setOffset(0);
            }}
          >
            <option value="all">Tümü</option>
            <option value="ready">Ödeme hazır</option>
            <option value="near">$50 eşiği</option>
            <option value="pending">Bekleyen</option>
            <option value="request">Açık talep</option>
          </select>
          <span className="toolbar-spacer" />
          <Badge tone={conn === 'live' ? 'green' : 'amber'}>
            {conn === 'live'
              ? 'Canlı'
              : conn === 'connecting'
                ? 'Bağlanıyor…'
                : 'Yeniden bağlanıyor…'}
          </Badge>
          <span className="toolbar-note">
            {lastSignalAt
              ? `Son sinyal ${formatDateTime(lastSignalAt)} · ${signalCount} olay`
              : 'Sinyal bekleniyor'}
          </span>
          <IconButton icon="refresh" label="Listeyi yenile" size="sm" tone="outline" onClick={reload} />
        </div>
        {error && (
          <div className="pad">
            <ErrorBox error={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <Loading label="Kazançlar yükleniyor…" />}
        {data && (
          <>
            <div className="table-wrap compact">
              <table>
                <thead>
                  <tr>
                    <th>Yaratıcı</th>
                    <th className="right">Çekilebilir</th>
                    <th className="right">Bekleyen</th>
                    <th className="right">Çekimde</th>
                    <th className="right">Toplam net</th>
                    <th>KYC</th>
                    <th>Durum</th>
                    <th>Güncelleme</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const state = creatorState(row, minMinor, thresholdMinor);
                    const kyc = kycStatus(row.kyc_status);
                    const focused = focusUserId === row.user_id;
                    const label = row.username ?? shortId(row.user_id);
                    return (
                      <tr
                        key={row.user_id}
                        style={focused ? { background: 'var(--accent-soft)' } : undefined}
                      >
                        <td>
                          <div className="user-cell">
                            {row.avatar_url ? (
                              <img src={row.avatar_url} alt="" className="avatar small" />
                            ) : (
                              <span className="avatar small placeholder">{initials(label)}</span>
                            )}
                            <div>
                              <Link to={`/users/${row.user_id}`}>@{label}</Link>
                              <span className="cell-sub">
                                {focused ? 'Bildirimdeki kullanıcı' : row.country_code ?? '—'}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="right num">
                          <strong>{formatMoneyMinor(row.available_minor)}</strong>
                          {row.available_minor < minMinor && (
                            <span className="cell-sub">
                              minimuma {formatMoneyMinor(minMinor - row.available_minor)} kaldı
                            </span>
                          )}
                        </td>
                        <td className="right num">{formatMoneyMinor(row.pending_minor)}</td>
                        <td className="right num">{formatMoneyMinor(row.in_transaction_minor)}</td>
                        <td className="right num">
                          {formatMoneyMinor(row.lifetime_net_minor)}
                          <span className="cell-sub">{formatNumber(row.lifetime_entries)} kayıt</span>
                        </td>
                        <td>
                          <Badge tone={kyc.tone}>{kyc.label}</Badge>
                        </td>
                        <td>
                          <Badge tone={state.tone}>{state.label}</Badge>
                          {row.open_withdrawal && (
                            <span className="cell-sub">
                              {formatMoneyMinor(row.open_withdrawal.amount_minor)} ·{' '}
                              {withdrawalStatus(row.open_withdrawal.status).label}
                            </span>
                          )}
                        </td>
                        <td>{formatDateTime(row.updated_at)}</td>
                        <td className="right">
                          <div className="row-actions">
                            {canAdjust && (
                              <IconButton
                                icon="edit"
                                label="Kazanç bakiyesini düzenle"
                                size="sm"
                                tone="outline"
                                onClick={() => setAdjustTarget(row)}
                              />
                            )}
                            <IconButton
                              icon="external"
                              label="Kullanıcı detayını aç"
                              size="sm"
                              tone="outline"
                              onClick={() => navigate(`/users/${row.user_id}`)}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {rows.length === 0 ? (
              <Empty
                title="Kazanç kaydı bulunamadı"
                hint="Arama veya filtreyle eşleşen yaratıcı yok."
              />
            ) : (
              <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
            )}
          </>
        )}
      </Card>

      {adjustTarget && (
        <EarningsAdjustModal
          userId={adjustTarget.user_id}
          username={adjustTarget.username ?? shortId(adjustTarget.user_id)}
          wallet={{
            pending_minor: adjustTarget.pending_minor,
            available_minor: adjustTarget.available_minor,
            in_transaction_minor: adjustTarget.in_transaction_minor,
            withdrawn_minor: adjustTarget.withdrawn_minor,
          }}
          onClose={() => setAdjustTarget(null)}
          onAdjusted={reload}
        />
      )}
    </>
  );
}
