import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { EarningsAdjustModal } from '../components/EarningsAdjustModal';
import { EarningsBankUsersTab } from './EarningsBankUsers';
import {
  Badge,
  Card,
  CopyText,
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
import { formatBytes } from '../lib/stories';
import {
  MAX_DOCUMENT_BYTES,
  MIME_BY_TYPE,
  WALLET_DOCUMENTS_BUCKET,
  randomId,
  resolveMimeType,
} from '../lib/walletDocuments';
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
  cryptoAssetLabel,
  cryptoNetworkLabel,
  earningsStatus,
  kycStatus,
  withdrawalStatus,
} from '../lib/labels';
import type { Paged } from '../lib/types';

/** Haftalık ödeme günü: ISO 1=Pazartesi ... 7=Pazar. */
const PAYOUT_WEEKDAY_NAMES: Record<number, string> = {
  1: 'Pazartesi',
  2: 'Salı',
  3: 'Çarşamba',
  4: 'Perşembe',
  5: 'Cuma',
  6: 'Cumartesi',
  7: 'Pazar',
};

function payoutCycleLabel(schedule: {
  cadence?: 'weekly' | 'monthly';
  payout_cadence?: 'weekly' | 'monthly';
  weekday?: number;
  payout_weekday?: number;
  batch_day?: number;
  payout_batch_day?: number;
}): string {
  const cadence = schedule.cadence ?? schedule.payout_cadence;
  const weekday = schedule.weekday ?? schedule.payout_weekday ?? 1;
  const day = schedule.batch_day ?? schedule.payout_batch_day ?? 1;
  return cadence === 'weekly'
    ? `her hafta ${PAYOUT_WEEKDAY_NAMES[weekday] ?? weekday}`
    : `her ayın ${day}. günü`;
}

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

/**
 * withdrawal_requests.payout_snapshot talep anında dondurulur (bkz.
 * 20270228860000_crypto_payout_rail.sql). Kripto satırlarında method='crypto'
 * ile asset/network/address taşır; banka satırlarında bu alanlar yoktur. Hepsi
 * opsiyoneldir: migration öncesi kayıtlar ve silme akışındaki 'REDACTED'
 * değerleri burada normal banka görünümüyle işlenmeye devam eder.
 */
interface PayoutSnapshot {
  method?: string | null;
  account_holder?: string | null;
  bank_name?: string | null;
  bank_country?: string | null;
  currency?: string | null;
  iban_masked?: string | null;
  account_last4?: string | null;
  asset?: string | null;
  network?: string | null;
  address?: string | null;
  address_masked?: string | null;
  address_last4?: string | null;
  /** Serbest ödeme türünde kullanıcının yazdığı bilgiler (donmuş hali). */
  payout_details?: string | null;
}

function readSnapshot(value: unknown): PayoutSnapshot {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as PayoutSnapshot)
    : {};
}

/** İşlem kanıtı: zincir üstü tx hash (0x öneki isteğe bağlı). */
const TX_HASH_PATTERN = /^(0x)?[0-9a-fA-F]{64}$/;

/** "Hesap kapandı · ücret gönderildi" ile kapatılabilecek açık çekim durumları. */
const COMPLETABLE_STATUSES = ['pending', 'under_review', 'approved', 'processing'];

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
  payout_cadence: 'weekly' | 'monthly';
  payout_weekday: number;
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
    ...(canWithdrawals ? (['bank'] as const) : []),
  ];
  const defaultTab: 'earnings' | 'withdrawals' | 'live' | 'bank' =
    focusUserId && canWithdrawals ? 'live' : canWithdrawals ? 'withdrawals' : 'earnings';
  const [tab, setTab] = useTabParam<'earnings' | 'withdrawals' | 'live' | 'bank'>(
    availableTabs,
    defaultTab,
  );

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
          ...(canWithdrawals ? [{ id: 'bank' as const, label: 'Banka Bilgisi Verenler' }] : []),
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'live' && <LiveEarningsTab focusUserId={focusUserId} />}
      {tab === 'earnings' && <EarningsTab from={from} to={to} />}
      {tab === 'withdrawals' && <WithdrawalsTab from={from} to={to} />}
      {tab === 'bank' && <EarningsBankUsersTab />}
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
        Ödeme gönderildi işaretlemesi talep detayındaki “Hesap kapandı · ücret gönderildi” düğmesiyle
        yapılır; isteğe bağlı olarak PDF/görsel eklenebilir. Kullanıcıya “Paranız gönderildi…”
        bildirimi gider; eklenen belge bildirime dokununca cüzdanında açılır.
        {payout.data
          ? ` Minimum çekim ${formatMoneyMinor(payout.data.min_withdrawal_minor)}; ödemeler ${payoutCycleLabel(payout.data)} birlikte gönderilir.`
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
  const { hasPermission } = useAuth();
  const canAttachDoc = hasPermission('users.wallet_documents.manage');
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
  const [completeBusy, setCompleteBusy] = useState(false);
  const [completeError, setCompleteError] = useState<string | null>(null);
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docTitle, setDocTitle] = useState('');
  const [docNote, setDocNote] = useState('');
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const schedule = useAsync<{
    cadence: 'weekly' | 'monthly';
    weekday: number;
    batch_day: number;
    next_payout_date: string;
    is_batch_day: boolean;
  }>(() => rpc('admin_get_payout_schedule'), [withdrawalId]);

  async function transition() {
    if (!data) return;
    if (!nextStatus) {
      setActionError('Hedef durum seçin.');
      return;
    }
    if ((nextStatus === 'failed' || nextStatus === 'rejected') && reason.trim().length < 3) {
      setActionError('Red veya başarısızlık için gerekçe zorunludur.');
      return;
    }
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await rpc('admin_transition_withdrawal', {
        p_withdrawal_id: withdrawalId,
        p_status: nextStatus,
        p_reason: reason.trim() || null,
        p_provider_reference: null,
        p_idempotency_key: `ui-${crypto.randomUUID()}`,
      });
      setNotice('Durum güncellendi ve denetim kaydına yazıldı.');
      setNextStatus('');
      setReason('');
      reload();
      onChanged();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  function pickDocFile(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!picked) {
      setDocFile(null);
      return;
    }
    const mime = resolveMimeType(picked);
    if (!mime) {
      setDocFile(null);
      setCompleteError('Yalnızca PDF, JPEG, PNG veya WebP dosyaları yüklenebilir.');
      return;
    }
    if (picked.size < 1 || picked.size > MAX_DOCUMENT_BYTES) {
      setDocFile(null);
      setCompleteError('Dosya boyutu en fazla 10 MB olabilir.');
      return;
    }
    setCompleteError(null);
    setDocFile(picked);
    if (!docTitle.trim()) setDocTitle('Ödeme gönderim belgesi');
  }

  /**
   * "Hesap kapandı · ücret gönderildi": talep tamamlanır, isteğe bağlı
   * referans ve PDF/görsel cüzdana eklenir. Belge yüklenip RPC başarısız
   * olursa kovadaki sahipsiz dosya geri temizlenir.
   */
  async function completeWithdrawal() {
    if (!data) return;
    const req = data.request;
    const refValue = providerRef.trim();
    if (refValue && (refValue.length < 3 || refValue.length > 200)) {
      setCompleteError('Referans 3-200 karakter arasında olmalı ya da boş bırakılmalı.');
      return;
    }
    const titleValue = docTitle.trim();
    if (docFile && titleValue && (titleValue.length < 2 || titleValue.length > 120)) {
      setCompleteError('Belge başlığı 2 ile 120 karakter arasında olmalıdır.');
      return;
    }
    if (docFile && docNote.trim().length > 500) {
      setCompleteError('Not en fazla 500 karakter olabilir.');
      return;
    }
    setCompleteBusy(true);
    setCompleteError(null);
    setNotice(null);
    let uploadedPath: string | null = null;
    try {
      const documentArgs: Record<string, unknown> = {
        p_document_storage_path: null,
        p_document_mime_type: null,
        p_document_size_bytes: null,
        p_document_original_name: null,
        p_document_title: null,
        p_document_note: null,
      };
      if (docFile) {
        const mime = resolveMimeType(docFile);
        if (!mime) throw new Error('Yalnızca PDF, JPEG, PNG veya WebP dosyaları yüklenebilir.');
        const extension = MIME_BY_TYPE[mime];
        const storagePath = `${req.user_id}/${randomId()}.${extension}`;
        const upload = await supabase.storage
          .from(WALLET_DOCUMENTS_BUCKET)
          .upload(storagePath, docFile, { contentType: mime, upsert: false });
        if (upload.error) throw upload.error;
        uploadedPath = storagePath;
        documentArgs.p_document_storage_path = storagePath;
        documentArgs.p_document_mime_type = mime;
        documentArgs.p_document_size_bytes = docFile.size;
        documentArgs.p_document_original_name = (docFile.name || `belge.${extension}`).slice(0, 160);
        documentArgs.p_document_title = titleValue || null;
        documentArgs.p_document_note = docNote.trim() || null;
      }
      try {
        await rpc('admin_complete_withdrawal', {
          p_withdrawal_id: withdrawalId,
          p_provider_reference: refValue || null,
          p_idempotency_key: `ui-${crypto.randomUUID()}`,
          ...documentArgs,
        });
      } catch (rpcError) {
        if (uploadedPath) {
          await supabase.storage.from(WALLET_DOCUMENTS_BUCKET).remove([uploadedPath]);
        }
        throw rpcError;
      }
      setNotice(
        docFile
          ? 'Hesap kapandı, ücret gönderildi ve belge kullanıcının cüzdanına eklendi.'
          : 'Hesap kapandı ve ücret gönderildi; kullanıcıya bilgi gönderildi.',
      );
      setProviderRef('');
      setDocFile(null);
      setDocTitle('');
      setDocNote('');
      reload();
      onChanged();
    } catch (caught) {
      setCompleteError(friendlyError(caught));
    } finally {
      setCompleteBusy(false);
    }
  }

  const req = data?.request;
  const current = req ? withdrawalStatus(req.status) : null;
  const snapshot = readSnapshot(req?.payout_snapshot);
  const isCrypto = snapshot.method === 'crypto';
  const isCustom = snapshot.method === 'custom';
  const canComplete = canManage && req ? COMPLETABLE_STATUSES.includes(req.status) : false;
  // Hesap silme akışı adresi 'REDACTED' yapar; o satırda kopyalanacak bir hedef yoktur.
  const cryptoAddress =
    snapshot.address && snapshot.address !== 'REDACTED' ? snapshot.address : null;
  const customDetails =
    snapshot.payout_details && snapshot.payout_details !== 'REDACTED'
      ? snapshot.payout_details
      : null;
  const refValue = providerRef.trim();
  // Uyarı düzeyinde: mevcut akış her biçimi kabul ediyor, gönderimi engellemez.
  const hashMismatch =
    isCrypto && refValue.length >= 3 && !TX_HASH_PATTERN.test(refValue);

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
              {isCrypto && (
                <div className="sub-block bordered">
                  <h3>Kripto varış adresi</h3>
                  <KeyValue
                    rows={[
                      ['Varlık', cryptoAssetLabel(snapshot.asset)],
                      ['Ağ', cryptoNetworkLabel(snapshot.network)],
                      [
                        'Adres',
                        cryptoAddress ? (
                          <CopyText value={cryptoAddress} />
                        ) : (
                          <span className="mono">{snapshot.address_masked ?? '—'}</span>
                        ),
                      ],
                      ['Son 4', <span className="mono">{snapshot.address_last4 ?? '—'}</span>],
                      ['Tutar', formatMoneyMinor(req.amount_minor, req.currency)],
                    ]}
                  />
                  <p className="muted small">
                    Donmuş hedef: talep oluşturulduktan sonra kullanıcı adresini değiştirirse bu kayıt
                    değişmez. Kazanç USD olarak hesaplandı; adres yalnızca ödemenin ulaşacağı hedeftir.
                  </p>
                </div>
              )}
              {isCustom && (
                <div className="sub-block bordered">
                  <h3>Kullanıcının ödeme bilgileri</h3>
                  <KeyValue
                    rows={[
                      ['Alıcı', snapshot.account_holder ?? '—'],
                      [
                        'Ödeme bilgileri',
                        customDetails ? (
                          <CopyText value={customDetails} />
                        ) : (
                          <span>{snapshot.payout_details ?? '—'}</span>
                        ),
                      ],
                      ['Banka / kurum', snapshot.bank_name ?? '—'],
                      ['Ülke', snapshot.bank_country ?? '—'],
                      ['Tutar', formatMoneyMinor(req.amount_minor, req.currency)],
                    ]}
                  />
                  <p className="muted small">
                    Kullanıcı bu bilgileri kendi cümleleriyle yazdı; talep anında donduruldu ve
                    sonradan değiştirilse bile bu kayıt sabit kalır.
                  </p>
                </div>
              )}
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
                Mevcut durum: {current?.label}. Geçişler sunucuda doğrulanır. Ödeme gönderildi
                işaretlemesi aşağıdaki “Hesap kapandı · ücret gönderildi” düğmesiyle yapılır.
              </p>
              <div className="form-grid two">
                <Field label="Yeni durum" required>
                  <select value={nextStatus} onChange={(event) => setNextStatus(event.target.value)}>
                    <option value="">Seçin…</option>
                    {WITHDRAWAL_STATUS_OPTIONS.filter(
                      (option) => option.value !== req.status && option.value !== 'completed',
                    ).map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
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

          {canComplete && (
            <div className="sub-block bordered">
              <h3>Hesap kapandı · ücret gönderildi</h3>
              <p className="muted small">
                Talep tamamlanır, tutar çekilenlere aktarılır ve kullanıcıya “Paranız gönderildi.
                Bankanın işlem süresine göre hesabınıza iletilecektir.” bildirimi gider. İsteğe bağlı
                olarak PDF/görsel ekleyebilirsin; eklediğin belge bildirime dokununca kullanıcının
                cüzdanındaki Belgeler sekmesinde açılır.
              </p>

              {isCustom && (
                <div className="sub-block bordered">
                  <h3>Ödeme yapılacak bilgiler</h3>
                  <KeyValue
                    rows={[
                      ['Alıcı', snapshot.account_holder ?? '—'],
                      [
                        'Ödeme bilgileri',
                        customDetails ? (
                          <CopyText value={customDetails} />
                        ) : (
                          <span>{snapshot.payout_details ?? '—'}</span>
                        ),
                      ],
                      ['Banka / kurum', snapshot.bank_name ?? '—'],
                      ['Ülke', snapshot.bank_country ?? '—'],
                    ]}
                  />
                </div>
              )}

              {isCrypto && (
                <div className="sub-block bordered">
                  <h3>Kripto varış adresi</h3>
                  <KeyValue
                    rows={[
                      ['Varlık', cryptoAssetLabel(snapshot.asset)],
                      ['Ağ', cryptoNetworkLabel(snapshot.network)],
                      [
                        'Adres',
                        cryptoAddress ? (
                          <CopyText value={cryptoAddress} />
                        ) : (
                          <span className="mono">{snapshot.address_masked ?? '—'}</span>
                        ),
                      ],
                    ]}
                  />
                </div>
              )}

              <div className="form-grid two">
                <Field
                  label={isCrypto ? 'İşlem adresi / tx hash (isteğe bağlı)' : 'Sağlayıcı işlem referansı (isteğe bağlı)'}
                  hint={
                    isCrypto
                      ? 'Adrese gönderdikten sonra 64 haneli tx hash değerini yazabilirsin; boş bırakılabilir.'
                      : 'Sağlayıcıdan gelen referans; boş bırakılabilir.'
                  }
                >
                  <input
                    value={providerRef}
                    onChange={(event) => setProviderRef(event.target.value)}
                    placeholder={isCrypto ? 'Örn. 3f9c… (64 karakter)' : 'Örn. PAY-123456'}
                    disabled={completeBusy}
                  />
                </Field>
                <Field
                  label="Gönderim belgesi (isteğe bağlı)"
                  hint="PDF, JPEG, PNG veya WebP; en fazla 10 MB. Zorunlu değildir."
                >
                  <div className="row gap wrap">
                    <input
                      ref={docInputRef}
                      type="file"
                      accept="application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp"
                      style={{ display: 'none' }}
                      onChange={pickDocFile}
                    />
                    <button
                      type="button"
                      className="btn small"
                      onClick={() => docInputRef.current?.click()}
                      disabled={completeBusy || !canAttachDoc}
                    >
                      {docFile ? 'Dosyayı değiştir' : 'Dosya seç'}
                    </button>
                    {docFile ? (
                      <>
                        <span className="small">
                          {docFile.name} · {formatBytes(docFile.size)}
                        </span>
                        <button
                          type="button"
                          className="btn tiny subtle"
                          onClick={() => setDocFile(null)}
                          disabled={completeBusy}
                        >
                          Kaldır
                        </button>
                      </>
                    ) : (
                      <span className="muted small">Belge eklenmeyecek.</span>
                    )}
                  </div>
                </Field>
              </div>

              {!canAttachDoc && (
                <Note tone="warning" icon="info" title="Belge ekleme yetkisi yok">
                  Belge eklemek için cüzdan belgeleri yetkisi (users.wallet_documents.manage) gerekir.
                  Belgesiz olarak ödemeyi yine işaretleyebilirsin.
                </Note>
              )}

              {hashMismatch && (
                <Note tone="warning" icon="shield" title="İşlem kimliği biçimi tanınmadı">
                  Yazdığın değer 64 haneli işlem kimliği (tx hash) biçiminde değil. Ödemeyi ağ
                  üzerinde doğrulayıp işlem kimliğini yapıştır; yine de kaydedilebilir, fakat bu
                  değer ileride kanıt olarak okunamaz.
                </Note>
              )}

              {schedule.data && !schedule.data.is_batch_day ? (
                <Note
                  tone="warning"
                  icon="clock"
                  title={schedule.data.cadence === 'weekly' ? 'Haftalık ödeme günü' : 'Aylık ödeme günü'}
                >
                  Toplu ödeme günü {payoutCycleLabel(schedule.data)}. Bugün o gün değil; erken
                  gönderimde kullanıcıya yine “Paranız gönderildi…” bildirimi gider.
                </Note>
              ) : null}

              {docFile && (
                <div className="form-grid two">
                  <Field
                    label="Belge başlığı"
                    hint="Boş bırakılırsa “Ödeme gönderim belgesi” yazılır."
                  >
                    <input
                      value={docTitle}
                      maxLength={120}
                      onChange={(event) => setDocTitle(event.target.value)}
                      placeholder="Örn. Ödeme gönderim belgesi"
                      disabled={completeBusy}
                    />
                  </Field>
                  <Field label="Belge notu (isteğe bağlı)" hint={`${docNote.trim().length}/500 karakter`}>
                    <input
                      value={docNote}
                      maxLength={500}
                      onChange={(event) => setDocNote(event.target.value)}
                      placeholder="Kullanıcıya gösterilecek kısa not"
                      disabled={completeBusy}
                    />
                  </Field>
                </div>
              )}

              {completeError && <div className="alert error">{completeError}</div>}
              <div className="row gap end">
                <button
                  className="btn small primary"
                  onClick={() => void completeWithdrawal()}
                  disabled={completeBusy}
                >
                  {completeBusy ? 'Kaydediliyor…' : 'Hesap kapandı · ücret gönderildi'}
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
  const thresholdMinor = summary?.threshold_minor ?? 1000;
  const minMinor = summary?.min_withdrawal_minor ?? 2000;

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
          ? ` Minimum çekim ${formatMoneyMinor(minMinor)}; ödemeler ${payoutCycleLabel(summary)} birlikte gönderilir.`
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
            label={`${formatMoneyMinor(thresholdMinor)} üzeri`}
            value={formatNumber(summary.near_count)}
            hint={`Sonraki ödeme: ${summary.next_payout_date}`}
            tone={summary.near_count > 0 ? 'accent' : 'default'}
          />
          <Stat compact label="Açık talep tutarı" value={formatMoneyMinor(summary.open_request_minor)} />
          <Stat
            compact
            label="Ödeme günü"
            value={
              summary.payout_cadence === 'weekly'
                ? PAYOUT_WEEKDAY_NAMES[summary.payout_weekday] ?? `${summary.payout_weekday}. gün`
                : `${summary.payout_batch_day}. gün`
            }
            hint={summary.payout_cadence === 'weekly' ? 'Her hafta · Europe/Istanbul' : 'Her ay · Europe/Istanbul'}
          />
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
