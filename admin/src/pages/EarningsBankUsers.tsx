import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import {
  Badge,
  Card,
  CopyText,
  Empty,
  ErrorBox,
  Field,
  IconButton,
  KeyValue,
  Loading,
  Modal,
  Note,
  Pager,
  Stat,
  type BadgeTone,
} from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { supabase } from '../lib/supabase';
import { formatBytes } from '../lib/stories';
import { formatDateTime, formatMoneyMinor, formatNumber, initials, shortId } from '../lib/format';
import {
  MAX_DOCUMENT_BYTES,
  MIME_BY_TYPE,
  WALLET_DOCUMENTS_BUCKET,
  randomId,
  resolveMimeType,
} from '../lib/walletDocuments';
import { cryptoAssetLabel, cryptoNetworkLabel, kycStatus, withdrawalStatus } from '../lib/labels';

/**
 * "Banka Bilgisi Verenler" sekmesi — payout_methods tablosuna banka/ödeme
 * bilgisi kaydetmiş kullanıcılar. Amaç: yönetici tek ekranda kullanıcının
 * GÜNCEL cüzdanını görebilsin, ödemeyi başlatıp ("İşleme alındı"), durumu
 * ilerletip ("Ödeme yapıldı" + belge) kapatabilsin.
 *
 * Sunucu RPC'leri (20270324000000_payout_center.sql):
 *  - admin_list_bank_method_users: canlı cüzdan özeti + yöntemler + açık talep
 *  - admin_get_payout_user: tek kullanıcı detayı (yöntemler, talepler, özet)
 *  - admin_start_payout: kullanıcı adına ödeme başlat (available -> in_transaction)
 * Durum ilerletme/tamamlama mevcut admin_transition_withdrawal /
 * admin_complete_withdrawal RPC'leriyle yapılır.
 */

const LIMIT = 25;
const COMPLETABLE_STATUSES = ['pending', 'under_review', 'approved', 'processing'];

interface PayoutSnapshot {
  method?: string | null;
  account_holder?: string | null;
  bank_name?: string | null;
  bank_country?: string | null;
  currency?: string | null;
  iban?: string | null;
  iban_masked?: string | null;
  account_number?: string | null;
  account_last4?: string | null;
  bank_address?: string | null;
  asset?: string | null;
  network?: string | null;
  address?: string | null;
  address_masked?: string | null;
  address_last4?: string | null;
  payout_details?: string | null;
  note?: string | null;
}

function readSnapshot(value: unknown): PayoutSnapshot {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as PayoutSnapshot)
    : {};
}

interface BankMethod {
  id: string;
  method: string;
  account_holder: string;
  bank_name: string | null;
  iban: string | null;
  account_number: string | null;
  bank_country: string;
  bank_address: string | null;
  payout_details: string | null;
  note: string | null;
  currency: string;
  is_default: boolean;
  active: boolean;
  asset: string | null;
  network: string | null;
  address: string | null;
  address_last4: string | null;
  created_at: string;
  updated_at: string;
}

interface OpenWithdrawalLite {
  id: string;
  amount_minor: number;
  status: string;
  requested_at: string;
  provider: string | null;
  provider_reference: string | null;
}

interface BankUserRow {
  user_id: string;
  username: string | null;
  email: string | null;
  avatar_url: string | null;
  country_code: string | null;
  account_status: string | null;
  member_since: string;
  kyc_status: string;
  pending_minor: number;
  available_minor: number;
  in_transaction_minor: number;
  withdrawn_minor: number;
  wallet_updated_at: string | null;
  paid_total_minor: number;
  paid_count: number;
  open_withdrawal: OpenWithdrawalLite | null;
  last_withdrawal_at: string | null;
  methods_count: number;
  bank_methods_count: number;
  methods: BankMethod[];
  latest_activity_at: string | null;
}

interface BankUsersSummary {
  users: number;
  bank_users: number;
  crypto_users: number;
  open_count: number;
  open_minor: number;
  available_minor: number;
  in_transaction_minor: number;
  withdrawn_minor: number;
  ready_count: number;
  kyc_verified: number;
  min_withdrawal_minor: number | null;
}

interface BankUsersPage {
  scope: string;
  filter: string;
  summary: BankUsersSummary;
  total: number;
  limit: number;
  offset: number;
  rows: BankUserRow[];
}

interface OpenWithdrawalDetail extends OpenWithdrawalLite {
  currency: string;
  payout_method_id: string | null;
  payout_snapshot: unknown;
  client_reference: string;
  failure_reason: string | null;
  resolved_at: string | null;
  updated_at: string;
}

interface WithdrawalItem {
  id: string;
  amount_minor: number;
  currency: string;
  status: string;
  payout_snapshot: unknown;
  provider: string | null;
  provider_reference: string | null;
  failure_reason: string | null;
  requested_at: string;
  resolved_at: string | null;
}

interface PayoutUserDetail {
  profile: {
    user_id: string;
    username: string | null;
    email: string | null;
    avatar_url: string | null;
    country_code: string | null;
    gender: string | null;
    account_status: string | null;
    language: string | null;
    identity_verified: boolean;
    member_since: string;
  };
  wallet: {
    pending_minor: number;
    available_minor: number;
    in_transaction_minor: number;
    withdrawn_minor: number;
    receivable_minor: number;
    updated_at: string | null;
  };
  kyc: {
    status: string;
    decision_reason: string | null;
    submitted_at: string | null;
    reviewed_at: string | null;
  };
  methods: BankMethod[];
  open_withdrawal: OpenWithdrawalDetail | null;
  withdrawals: WithdrawalItem[];
  summary: {
    paid_total_minor: number;
    paid_count: number;
    open_minor: number;
    withdrawals_count: number;
    documents_count: number;
    kyc_verified: boolean;
    min_withdrawal_minor: number | null;
    payout_provider: string | null;
  };
}

interface WalletDocumentRow {
  id: string;
  kind: string;
  title: string;
  note: string | null;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  original_name: string | null;
  created_at: string;
  uploaded_by: string | null;
  uploader_username: string | null;
}

const METHOD_META: Record<string, { label: string; tone: BadgeTone }> = {
  iban: { label: 'IBAN', tone: 'blue' },
  local_transfer: { label: 'Yerel hesap', tone: 'violet' },
  custom: { label: 'Serbest ödeme bilgisi', tone: 'amber' },
  crypto: { label: 'Kripto adresi', tone: 'slate' },
};

function methodMeta(kind: string): { label: string; tone: BadgeTone } {
  return METHOD_META[kind] ?? { label: kind, tone: 'gray' };
}

function compactText(value: string | null | undefined, max = 46): string {
  const compact = (value ?? '').replace(/\s+/g, ' ').trim();
  if (!compact) return '—';
  return compact.length <= max ? compact : `${compact.slice(0, max - 1).trimEnd()}…`;
}

function maskedDestination(m: BankMethod): string {
  if (m.method === 'crypto') {
    return `${(m.asset ?? 'usdt').toUpperCase()} · ${m.network ?? ''} · •••• ${m.address_last4 ?? ''}`;
  }
  if (m.method === 'iban') {
    return m.iban ? `•••• ${m.iban.slice(-4)}` : '—';
  }
  if (m.method === 'custom') {
    return compactText(m.payout_details, 40);
  }
  return m.account_number ? `•••• ${m.account_number.slice(-4)}` : '—';
}

function methodTitle(m: BankMethod): string {
  if (m.method === 'crypto') {
    return `${cryptoAssetLabel(m.asset)} · ${cryptoNetworkLabel(m.network)}`;
  }
  return m.bank_name || methodMeta(m.method).label;
}

function rowState(
  row: BankUserRow,
  minMinor: number,
): { label: string; tone: BadgeTone; hint?: string } {
  if (row.open_withdrawal) {
    return {
      label: `İşlemde · ${withdrawalStatus(row.open_withdrawal.status).label}`,
      tone: 'amber',
      hint: formatMoneyMinor(row.open_withdrawal.amount_minor),
    };
  }
  if (row.available_minor > 0) {
    return {
      label: 'Ödemeye hazır',
      tone: 'green',
      hint:
        row.available_minor < minMinor
          ? `minimuma ${formatMoneyMinor(minMinor - row.available_minor)} kaldı`
          : undefined,
    };
  }
  if (row.paid_count > 0) {
    return { label: 'Ödendi', tone: 'green', hint: `${formatNumber(row.paid_count)} ödeme` };
  }
  return { label: 'Bakiye yok', tone: 'gray' };
}

function parseAmountMinor(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s/g, '').replace(',', '.');
  if (!cleaned) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100);
}

export function EarningsBankUsersTab() {
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState<'bank' | 'crypto' | 'all'>('bank');
  const [filter, setFilter] = useState('all');
  const [offset, setOffset] = useState(0);
  const [detailUserId, setDetailUserId] = useState<string | null>(null);
  const [conn, setConn] = useState<'connecting' | 'live' | 'polling'>('connecting');
  const debounced = useDebouncedValue(search);

  const { data, loading, error, reload } = useAsync<BankUsersPage>(
    () =>
      rpc<BankUsersPage>('admin_list_bank_method_users', {
        p_search: debounced || null,
        p_scope: scope,
        p_filter: filter,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debounced, scope, filter, offset],
  );

  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  // Cüzdan / yöntem / talep değişimleri canlı gelsin; bağlantı yoksa 15
  // saniyede bir tazeleme devrede kalır ("güncel cüzdan" garantisi).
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
      }, 1000);
    };
    const cleanupChannel = () => {
      if (channel) {
        void supabase.removeChannel(channel);
        channel = null;
      }
    };
    const onChange = () => {
      if (active) scheduleReload();
    };
    const connect = () => {
      if (!active) return;
      cleanupChannel();
      setConn('connecting');
      channel = supabase
        .channel(`web-admin-bank-methods-${Date.now()}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'payout_methods' },
          onChange,
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'earnings_wallets' },
          onChange,
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'withdrawal_requests' },
          onChange,
        )
        .subscribe((status) => {
          if (!active) return;
          if (status === 'SUBSCRIBED') {
            setConn('live');
            reloadRef.current();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            setConn('polling');
            if (retry !== null) window.clearTimeout(retry);
            retry = window.setTimeout(() => {
              if (active) connect();
            }, 6000);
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

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') reloadRef.current();
    };
    const timer = window.setInterval(tick, 15_000);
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
  const minMinor = summary?.min_withdrawal_minor ?? 2000;

  return (
    <>
      <Note tone="info" icon="info" title="Profesyonel ödeme takibi">
        Banka veya ödeme bilgisi kaydetmiş kullanıcılar burada listelenir. Kullanıcının canlı
        cüzdanı (çekilebilir / bekleyen / işlemde / ödenen) satıra tıklayınca açılır. Ödeme akışı:
        <strong> İşleme alındı</strong> (tutar cüzdanda işlemde olarak kilitlenir) → onay /
        gönderiliyor → <strong>Ödeme yapıldı</strong> (isteğe bağlı dekont belgesi cüzdana eklenir,
        kullanıcıya “Paranız gönderildi” bildirimi gider ve çekim cüzdanda yeşil görünür). Reddedilen
        veya başarısız talepte tutar kullanıcının çekilebilir bakiyesine geri döner. Tüm adımlar
        denetim kaydına yazılır.
      </Note>

      {summary && (
        <div className="stats-grid compact" style={{ marginBottom: 14 }}>
          <Stat
            compact
            label="Kayıtlı kullanıcı"
            value={formatNumber(summary.users)}
            hint={`${formatNumber(summary.bank_users)} banka · ${formatNumber(summary.crypto_users)} kripto`}
            tone="accent"
          />
          <Stat
            compact
            label="Çekilebilir toplam"
            value={formatMoneyMinor(summary.available_minor)}
            hint={`${formatNumber(summary.ready_count)} kullanıcıda ödemeye hazır`}
          />
          <Stat
            compact
            label="Açık talep"
            value={formatMoneyMinor(summary.open_minor)}
            hint={`${formatNumber(summary.open_count)} talep işlemde`}
            tone={summary.open_count > 0 ? 'warning' : 'default'}
          />
          <Stat
            compact
            label="İşlemde toplam"
            value={formatMoneyMinor(summary.in_transaction_minor)}
          />
          <Stat
            compact
            label="Şimdiye kadar ödenen"
            value={formatMoneyMinor(summary.withdrawn_minor)}
            tone={summary.withdrawn_minor > 0 ? 'positive' : 'default'}
          />
          <Stat
            compact
            label="KYC doğrulanmış"
            value={formatNumber(summary.kyc_verified)}
            hint={`${formatNumber(summary.users)} kullanıcı içinde`}
          />
        </div>
      )}

      <Card padded={false}>
        <div className="toolbar compact">
          <label className="search-box">
            <input
              placeholder="Kullanıcı, alıcı, banka, IBAN, not ara…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
              }}
            />
          </label>
          <select
            className="input"
            value={scope}
            onChange={(event) => {
              setScope(event.target.value as 'bank' | 'crypto' | 'all');
              setOffset(0);
            }}
          >
            <option value="bank">Banka bilgisi verenler</option>
            <option value="crypto">Kripto adresi verenler</option>
            <option value="all">Tümü</option>
          </select>
          <select
            className="input"
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
              setOffset(0);
            }}
          >
            <option value="all">Tüm durumlar</option>
            <option value="open">Açık talep</option>
            <option value="ready">Ödemeye hazır</option>
            <option value="paid">Ödenmiş</option>
          </select>
          <span className="toolbar-spacer" />
          <Badge tone={conn === 'live' ? 'green' : 'amber'}>
            {conn === 'live' ? 'Canlı' : conn === 'connecting' ? 'Bağlanıyor…' : '15 sn yenileme'}
          </Badge>
          <IconButton icon="refresh" label="Listeyi yenile" size="sm" tone="outline" onClick={reload} />
        </div>
        {error && (
          <div className="pad">
            <ErrorBox error={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <Loading label="Ödeme bilgileri yükleniyor…" />}
        {data && (
          <>
            <div className="table-wrap compact">
              <table>
                <thead>
                  <tr>
                    <th>Kullanıcı</th>
                    <th>Ödeme bilgisi</th>
                    <th className="right">Çekilebilir</th>
                    <th className="right">Bekleyen</th>
                    <th className="right">İşlemde</th>
                    <th className="right">Ödenen</th>
                    <th>KYC</th>
                    <th>Durum</th>
                    <th>Son hareket</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const label = row.username ?? shortId(row.user_id);
                    const kyc = kycStatus(row.kyc_status);
                    const state = rowState(row, minMinor);
                    const bankMethods = row.methods.filter((m) => m.method !== 'crypto');
                    const shownMethods = (bankMethods.length ? bankMethods : row.methods).slice(0, 2);
                    const extraMethods = row.methods.length - shownMethods.length;
                    return (
                      <tr key={row.user_id}>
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
                                {[row.email, row.country_code].filter(Boolean).join(' · ') || '—'}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td>
                          {shownMethods.map((m) => (
                            <div key={m.id} className="small">
                              <Badge tone={methodMeta(m.method).tone}>
                                {methodMeta(m.method).label}
                              </Badge>{' '}
                              {methodTitle(m)}
                              <span className="cell-sub"> · {maskedDestination(m)}</span>
                            </div>
                          ))}
                          {extraMethods > 0 && (
                            <span className="cell-sub">+{extraMethods} ödeme bilgisi daha</span>
                          )}
                        </td>
                        <td className="right num">
                          <strong>{formatMoneyMinor(row.available_minor)}</strong>
                        </td>
                        <td className="right num">{formatMoneyMinor(row.pending_minor)}</td>
                        <td className="right num">
                          {formatMoneyMinor(row.in_transaction_minor)}
                          {row.open_withdrawal && (
                            <span className="cell-sub">
                              {withdrawalStatus(row.open_withdrawal.status).label}
                            </span>
                          )}
                        </td>
                        <td className="right num">
                          {formatMoneyMinor(row.withdrawn_minor)}
                          {row.paid_count > 0 && (
                            <span className="cell-sub">{formatNumber(row.paid_count)} ödeme</span>
                          )}
                        </td>
                        <td>
                          <Badge tone={kyc.tone}>{kyc.label}</Badge>
                        </td>
                        <td>
                          <Badge tone={state.tone}>{state.label}</Badge>
                          {state.hint && <span className="cell-sub">{state.hint}</span>}
                        </td>
                        <td>
                          {row.latest_activity_at ? formatDateTime(row.latest_activity_at) : '—'}
                          <span className="cell-sub">
                            Cüzdan: {row.wallet_updated_at ? formatDateTime(row.wallet_updated_at) : '—'}
                          </span>
                        </td>
                        <td className="right">
                          <div className="row-actions">
                            <button
                              className="btn tiny primary"
                              onClick={() => setDetailUserId(row.user_id)}
                            >
                              Aç
                            </button>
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
                title="Ödeme bilgisi kaydeden kullanıcı bulunamadı"
                hint="Arama veya filtreyle eşleşen kullanıcı yok. Kullanıcılar cüzdandaki “Nasıl ödeme almak istiyorsun?” formundan banka bilgilerini kaydeder."
              />
            ) : (
              <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
            )}
          </>
        )}
      </Card>

      {detailUserId && (
        <BankUserModal
          userId={detailUserId}
          onClose={() => setDetailUserId(null)}
          onChanged={reload}
        />
      )}
    </>
  );
}

function SnapshotDetails({
  snapshot,
  amountMinor,
  currency,
}: {
  snapshot: PayoutSnapshot;
  amountMinor?: number;
  currency?: string;
}) {
  const isCrypto = snapshot.method === 'crypto';
  const rows: [ReactNode, ReactNode][] = [
    ['Alıcı', snapshot.account_holder ?? '—'],
    ['Yöntem', methodMeta(snapshot.method ?? '').label],
    ['Banka / kurum', snapshot.bank_name ?? '—'],
  ];
  if (!isCrypto) {
    rows.push([
      'IBAN',
      snapshot.iban && snapshot.iban !== 'REDACTED' ? (
        <CopyText value={snapshot.iban} />
      ) : (
        <span className="mono">{snapshot.iban_masked ?? '—'}</span>
      ),
    ]);
    rows.push([
      'Hesap numarası',
      snapshot.account_number && snapshot.account_number !== 'REDACTED' ? (
        <CopyText value={snapshot.account_number} />
      ) : snapshot.account_last4 ? (
        <span className="mono">•••• {snapshot.account_last4}</span>
      ) : (
        '—'
      ),
    ]);
    rows.push(['Banka adresi', snapshot.bank_address ?? '—']);
    rows.push([
      'Ödeme bilgileri',
      snapshot.payout_details && snapshot.payout_details !== 'REDACTED' ? (
        <CopyText value={snapshot.payout_details} />
      ) : (
        (snapshot.payout_details ?? '—')
      ),
    ]);
    rows.push([
      'Not',
      snapshot.note && snapshot.note !== 'REDACTED' ? <CopyText value={snapshot.note} /> : '—',
    ]);
    rows.push(['Ülke', snapshot.bank_country ?? '—']);
  } else {
    const address =
      snapshot.address && snapshot.address !== 'REDACTED' ? snapshot.address : null;
    rows.push(['Varlık', cryptoAssetLabel(snapshot.asset)]);
    rows.push(['Ağ', cryptoNetworkLabel(snapshot.network)]);
    rows.push([
      'Adres',
      address ? <CopyText value={address} /> : <span className="mono">{snapshot.address_masked ?? '—'}</span>,
    ]);
    rows.push(['Son 4', <span className="mono">{snapshot.address_last4 ?? '—'}</span>]);
  }
  if (amountMinor !== undefined) {
    rows.push(['Tutar', formatMoneyMinor(amountMinor, currency ?? 'USD')]);
  }
  return <KeyValue rows={rows} />;
}

function methodDetailRows(m: BankMethod): [ReactNode, ReactNode][] {
  const rows: [ReactNode, ReactNode][] = [
    ['Alıcı', m.account_holder],
    ['Banka / kurum', m.bank_name ?? '—'],
  ];
  if (m.method === 'crypto') {
    rows.push(['Varlık', cryptoAssetLabel(m.asset)]);
    rows.push(['Ağ', cryptoNetworkLabel(m.network)]);
    rows.push([
      'Adres',
      m.address ? <CopyText value={m.address} /> : <span className="mono">•••• {m.address_last4 ?? ''}</span>,
    ]);
  } else {
    rows.push([
      'IBAN',
      m.iban ? <CopyText value={m.iban} /> : <span className="muted">—</span>,
    ]);
    rows.push([
      'Hesap numarası',
      m.account_number ? <CopyText value={m.account_number} /> : <span className="muted">—</span>,
    ]);
    rows.push(['Banka adresi', m.bank_address ?? '—']);
    rows.push([
      'Ödeme bilgileri',
      m.payout_details ? <CopyText value={m.payout_details} /> : <span className="muted">—</span>,
    ]);
    rows.push(['Not', m.note ? <CopyText value={m.note} /> : <span className="muted">—</span>]);
  }
  rows.push(['Ülke', m.bank_country]);
  rows.push(['Son güncelleme', formatDateTime(m.updated_at)]);
  return rows;
}

function BankUserModal({
  userId,
  onClose,
  onChanged,
}: {
  userId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('withdrawals.manage');
  const canAttachDoc = hasPermission('users.wallet_documents.manage');

  const { data, loading, error, reload } = useAsync<PayoutUserDetail>(
    () => rpc<PayoutUserDetail>('admin_get_payout_user', { p_user_id: userId }),
    [userId],
  );
  const docs = useAsync<{ items: WalletDocumentRow[] }>(
    () => rpc<{ items: WalletDocumentRow[] }>('admin_list_wallet_documents', { p_user_id: userId }),
    [userId],
  );

  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [startAmount, setStartAmount] = useState('');
  const [startMethodId, setStartMethodId] = useState('');

  const [completeOpen, setCompleteOpen] = useState(false);
  const [providerRef, setProviderRef] = useState('');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docTitle, setDocTitle] = useState('');
  const [docNote, setDocNote] = useState('');
  const [completeError, setCompleteError] = useState<string | null>(null);
  const [completeBusy, setCompleteBusy] = useState(false);
  const docInputRef = useRef<HTMLInputElement | null>(null);

  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const [openingDocId, setOpeningDocId] = useState<string | null>(null);

  function refreshAll() {
    reload();
    docs.reload();
    onChanged();
  }

  async function advance(next: 'under_review' | 'approved' | 'processing') {
    if (!data?.open_withdrawal || busy) return;
    setBusy(next);
    setActionError(null);
    setNotice(null);
    try {
      await rpc('admin_transition_withdrawal', {
        p_withdrawal_id: data.open_withdrawal.id,
        p_status: next,
        p_reason: null,
        p_provider_reference: null,
        p_idempotency_key: `ui-${crypto.randomUUID()}`,
      });
      setNotice(`Durum güncellendi: ${withdrawalStatus(next).label}.`);
      refreshAll();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(null);
    }
  }

  async function startPayout() {
    if (!data || busy) return;
    const available = data.wallet.available_minor;
    if (available <= 0) {
      setActionError('Kullanıcının çekilebilir bakiyesi yok.');
      return;
    }
    const minor = startAmount.trim() ? parseAmountMinor(startAmount) : available;
    if (minor === null || minor < 1) {
      setActionError('Geçerli bir tutar gir (en fazla 2 ondalık).');
      return;
    }
    if (minor > available) {
      setActionError(
        `Tutar çekilebilir bakiyeden (${formatMoneyMinor(available)}) fazla olamaz.`,
      );
      return;
    }
    setBusy('start');
    setActionError(null);
    setNotice(null);
    try {
      await rpc('admin_start_payout', {
        p_user_id: userId,
        p_amount_minor: minor,
        p_payout_method_id: startMethodId || null,
        p_idempotency_key: `ui-${crypto.randomUUID()}`,
      });
      setNotice(
        `Ödeme işleme alındı: ${formatMoneyMinor(minor)} tutar kullanıcının cüzdanında “işlemde” olarak kilitlendi. Kullanıcıya “İncelemede” bildirimi gönderildi.`,
      );
      setStartAmount('');
      refreshAll();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(null);
    }
  }

  async function rejectOrFail() {
    const req = data?.open_withdrawal;
    if (!req || busy) return;
    const target = req.status === 'processing' ? 'failed' : 'rejected';
    if (rejectReason.trim().length < 3) {
      setRejectError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(target);
    setRejectError(null);
    setActionError(null);
    setNotice(null);
    try {
      await rpc('admin_transition_withdrawal', {
        p_withdrawal_id: req.id,
        p_status: target,
        p_reason: rejectReason.trim(),
        p_provider_reference: null,
        p_idempotency_key: `ui-${crypto.randomUUID()}`,
      });
      setNotice(
        target === 'failed'
          ? 'Ödeme başarısız işaretlendi; tutar kullanıcının çekilebilir bakiyesine geri döndü.'
          : 'Talep reddedildi; tutar kullanıcının çekilebilir bakiyesine geri döndü ve kullanıcıya bilgi gitti.',
      );
      setRejectOpen(false);
      setRejectReason('');
      setCompleteOpen(false);
      refreshAll();
    } catch (caught) {
      setRejectError(friendlyError(caught));
    } finally {
      setBusy(null);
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

  async function completeWithdrawal() {
    const req = data?.open_withdrawal;
    if (!req || completeBusy) return;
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
        const storagePath = `${userId}/${randomId()}.${extension}`;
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
          p_withdrawal_id: req.id,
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
          ? 'Ödeme yapıldı, ücret gönderildi ve belge kullanıcının cüzdanına eklendi. Çekim kullanıcının cüzdanında yeşil görünür.'
          : 'Ödeme yapıldı ve kullanıcıya “Paranız gönderildi” bildirimi gitti. Çekim kullanıcının cüzdanında yeşil görünür.',
      );
      setProviderRef('');
      setDocFile(null);
      setDocTitle('');
      setDocNote('');
      setCompleteOpen(false);
      setRejectOpen(false);
      refreshAll();
    } catch (caught) {
      setCompleteError(friendlyError(caught));
    } finally {
      setCompleteBusy(false);
    }
  }

  async function openDocument(row: WalletDocumentRow) {
    if (openingDocId) return;
    setOpeningDocId(row.id);
    setActionError(null);
    try {
      const { data: signed, error: signError } = await supabase.storage
        .from(WALLET_DOCUMENTS_BUCKET)
        .createSignedUrl(row.storage_path, 600);
      if (signError || !signed?.signedUrl) {
        throw new Error(signError?.message || 'Belge bağlantısı oluşturulamadı.');
      }
      window.open(signed.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setOpeningDocId(null);
    }
  }

  const d = data;
  const profile = d?.profile;
  const wallet = d?.wallet;
  const open = d?.open_withdrawal ?? null;
  const openSnapshot = open ? readSnapshot(open.payout_snapshot) : {};
  const kyc = kycStatus(d?.kyc.status);
  const canComplete = canManage && open ? COMPLETABLE_STATUSES.includes(open.status) : false;
  const isProcessing = open?.status === 'processing';
  const canReject = canManage && open !== null;
  const canAdvance =
    canManage && open
      ? open.status === 'pending'
        ? 'under_review'
        : open.status === 'under_review'
          ? 'approved'
          : open.status === 'approved'
            ? 'processing'
            : null
      : null;

  return (
    <Modal
      open
      wide
      title={
        profile
          ? `Ödeme takibi · @${profile.username ?? shortId(profile.user_id)}`
          : 'Ödeme takibi'
      }
      subtitle={
        profile
          ? `${profile.email ? `${profile.email} · ` : ''}Üye: ${formatDateTime(profile.member_since)}`
          : undefined
      }
      onClose={onClose}
      footer={
        <div className="row gap end">
          <button className="btn small subtle" onClick={onClose}>
            Kapat
          </button>
        </div>
      }
    >
      {loading && !data && <Loading label="Kullanıcı cüzdanı yükleniyor…" />}
      {error && <ErrorBox error={error} onRetry={reload} />}
      {d && profile && wallet && (
        <div className="stack">
          {notice && <div className="alert success">{notice}</div>}
          {actionError && <div className="alert error">{actionError}</div>}

          <div className="split-grid">
            <KeyValue
              rows={[
                [
                  'Kullanıcı',
                  <Link to={`/users/${profile.user_id}`} onClick={onClose}>
                    @{profile.username ?? shortId(profile.user_id)}
                  </Link>,
                ],
                ['E-posta', profile.email ?? '—'],
                ['Ülke / dil', `${profile.country_code ?? '—'} · ${profile.language ?? '—'}`],
                [
                  'Hesap durumu',
                  <Badge
                    tone={
                      profile.account_status === 'active' || profile.account_status === null
                        ? 'green'
                        : profile.account_status === 'suspended' || profile.account_status === 'closed'
                          ? 'red'
                          : 'amber'
                    }
                  >
                    {profile.account_status ?? 'active'}
                  </Badge>,
                ],
                ['KYC', <Badge tone={kyc.tone}>{kyc.label}</Badge>],
                ['KYC notu', d.kyc.decision_reason ?? '—'],
                ['Ödeme sağlayıcısı', d.summary.payout_provider ?? <span className="muted">tanımsız</span>],
              ]}
            />
            <div className="stack">
              <div className="mini-stats">
                <div>
                  <span>Çekilebilir</span>
                  <strong>{formatMoneyMinor(wallet.available_minor)}</strong>
                </div>
                <div>
                  <span>Beklemede</span>
                  <strong>{formatMoneyMinor(wallet.pending_minor)}</strong>
                </div>
                <div>
                  <span>İşlemde</span>
                  <strong>{formatMoneyMinor(wallet.in_transaction_minor)}</strong>
                </div>
                <div>
                  <span>Ödenen</span>
                  <strong>{formatMoneyMinor(wallet.withdrawn_minor)}</strong>
                </div>
              </div>
              <p className="muted small">
                Cüzdan güncellemesi: {wallet.updated_at ? formatDateTime(wallet.updated_at) : '—'} ·
                Toplam tamamlanan {formatNumber(d.summary.paid_count)} ödeme (
                {formatMoneyMinor(d.summary.paid_total_minor)})
                {d.summary.min_withdrawal_minor !== null &&
                  ` · Kullanıcı çekim minimumu ${formatMoneyMinor(d.summary.min_withdrawal_minor)}`}
              </p>
              {d.kyc.status !== 'verified' && (
                <Note tone="warning" icon="shield" title="KYC doğrulanmamış">
                  Bu kullanıcı kimlik doğrulamasını tamamlamadı. Kullanıcı kendi çekim talebini
                  açamaz; yönetici ödemesi yine de başlatılabilir ve denetim kaydına KYC durumu
                  yazılır. Ödemeden önce bilgileri iki kez kontrol et.
                </Note>
              )}
            </div>
          </div>

          <div>
            <h3>Ödeme bilgileri ({d.methods.length})</h3>
            {d.methods.length === 0 ? (
              <p className="muted">Kayıtlı ödeme yöntemi yok.</p>
            ) : (
              <div className="stack">
                {d.methods.map((m) => {
                  const meta = methodMeta(m.method);
                  return (
                    <div key={m.id} className="sub-block bordered">
                      <h3>
                        {methodTitle(m)}{' '}
                        <Badge tone={meta.tone}>{meta.label}</Badge>{' '}
                        {m.is_default && <Badge tone="green">Varsayılan</Badge>}{' '}
                        {!m.active && <Badge tone="gray">Pasif</Badge>}
                      </h3>
                      <KeyValue rows={methodDetailRows(m)} />
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {open ? (
            <div className="sub-block bordered">
              <h3>
                Açık ödeme talebi{' '}
                <Badge tone={withdrawalStatus(open.status).tone}>
                  {withdrawalStatus(open.status).label}
                </Badge>
              </h3>
              <KeyValue
                rows={[
                  ['Talep ID', <span className="mono">{open.id}</span>],
                  ['Tutar', <strong>{formatMoneyMinor(open.amount_minor, open.currency)}</strong>],
                  ['Talep zamanı', formatDateTime(open.requested_at)],
                  ['Sağlayıcı', open.provider ?? '—'],
                  ['Sağlayıcı referansı', open.provider_reference ?? '—'],
                  ['Hata nedeni', open.failure_reason ?? '—'],
                ]}
              />
              <div className="sub-block bordered">
                <h3>Ödeme yapılacak hedef (talep anında donduruldu)</h3>
                <SnapshotDetails
                  snapshot={openSnapshot}
                  amountMinor={open.amount_minor}
                  currency={open.currency}
                />
              </div>

              {canManage && (
                <>
                  <div className="row gap wrap" style={{ marginTop: 10 }}>
                    {canAdvance === 'under_review' && (
                      <button
                        className="btn small"
                        disabled={busy !== null}
                        onClick={() => void advance('under_review')}
                      >
                        {busy === 'under_review' ? 'Kaydediliyor…' : 'İşleme alındı'}
                      </button>
                    )}
                    {canAdvance === 'approved' && (
                      <button
                        className="btn small"
                        disabled={busy !== null}
                        onClick={() => void advance('approved')}
                      >
                        {busy === 'approved' ? 'Kaydediliyor…' : 'Onayla'}
                      </button>
                    )}
                    {canAdvance === 'processing' && (
                      <button
                        className="btn small"
                        disabled={busy !== null}
                        onClick={() => void advance('processing')}
                      >
                        {busy === 'processing' ? 'Kaydediliyor…' : 'Gönderiliyor'}
                      </button>
                    )}
                    {canComplete && (
                      <button
                        className="btn small primary"
                        disabled={completeBusy}
                        onClick={() => {
                          setCompleteOpen((prev) => !prev);
                          setRejectOpen(false);
                        }}
                      >
                        {completeOpen ? 'Ödeme formunu kapat' : 'Ödeme yapıldı'}
                      </button>
                    )}
                    {canReject && (
                      <button
                        className="btn small subtle"
                        disabled={busy !== null}
                        onClick={() => {
                          setRejectOpen((prev) => !prev);
                          setCompleteOpen(false);
                        }}
                      >
                        {isProcessing ? 'Başarısız işaretle' : 'Reddet'}
                      </button>
                    )}
                  </div>

                  {rejectOpen && (
                    <div className="sub-block bordered" style={{ marginTop: 10 }}>
                      <h3>{isProcessing ? 'Ödemeyi başarısız işaretle' : 'Talebi reddet'}</h3>
                      <Field
                        label="Gerekçe"
                        required
                        hint="Kullanıcıya gösterilir. Tutar çekilebilir bakiyeye geri döner."
                      >
                        <textarea
                          rows={2}
                          value={rejectReason}
                          onChange={(event) => setRejectReason(event.target.value)}
                          placeholder="Örn. Hesap bilgileri eksik / IBAN geçersiz"
                          disabled={busy !== null}
                        />
                      </Field>
                      {rejectError && <div className="alert error">{rejectError}</div>}
                      <div className="row gap end">
                        <button
                          className="btn small"
                          disabled={busy !== null}
                          onClick={() => void rejectOrFail()}
                        >
                          {busy === 'rejected' || busy === 'failed'
                            ? 'Kaydediliyor…'
                            : isProcessing
                              ? 'Başarısız işaretle'
                              : 'Reddet ve bakiyeyi iade et'}
                        </button>
                      </div>
                    </div>
                  )}

                  {completeOpen && canComplete && (
                    <div className="sub-block bordered" style={{ marginTop: 10 }}>
                      <h3>Ödeme yapıldı · ücret gönderildi</h3>
                      <p className="muted small">
                        Talep tamamlanır, tutar “ödenen”e aktarılır, kullanıcıya “Paranız gönderildi.
                        Bankanın işlem süresine göre hesabınıza iletilecektir.” bildirimi gider ve
                        çekim kullanıcının cüzdanında yeşil görünür. İsteğe bağlı dekont/gönderim
                        belgesi (PDF/görsel) kullanıcının cüzdanındaki Belgeler sekmesine eklenir.
                      </p>
                      <div className="form-grid two">
                        <Field
                          label={
                            openSnapshot.method === 'crypto'
                              ? 'İşlem adresi / tx hash (isteğe bağlı)'
                              : 'Sağlayıcı işlem referansı (isteğe bağlı)'
                          }
                          hint="Boş bırakılabilir; ödeme makbuzu için referans önerilir."
                        >
                          <input
                            value={providerRef}
                            onChange={(event) => setProviderRef(event.target.value)}
                            placeholder={
                              openSnapshot.method === 'crypto'
                                ? 'Örn. 3f9c… (64 karakter)'
                                : 'Örn. PAY-123456'
                            }
                            disabled={completeBusy}
                          />
                        </Field>
                        <Field
                          label="Gönderim belgesi (isteğe bağlı)"
                          hint="PDF, JPEG, PNG veya WebP; en fazla 10 MB."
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
                          Belge eklemek için cüzdan belgeleri yetkisi
                          (users.wallet_documents.manage) gerekir. Belgesiz olarak ödemeyi yine
                          işaretleyebilirsin.
                        </Note>
                      )}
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
                          <Field
                            label="Belge notu (isteğe bağlı)"
                            hint={`${docNote.trim().length}/500 karakter`}
                          >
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
                          {completeBusy ? 'Kaydediliyor…' : 'Ödeme yapıldı · ücret gönderildi'}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : canManage ? (
            <div className="sub-block bordered">
              <h3>Ödeme başlat</h3>
              <p className="muted small">
                Kullanıcının çekilebilir bakiyesinden tutar seçip ödeme başlat. Tutar anında
                “işlemde”ye kilitlebilir, kullanıcıya inceleme bildirimi gider; sonra “Ödeme yapıldı”
                ile kapatırsın. Varsayılan olarak tüm çekilebilir bakiye önerilir.
              </p>
              {wallet.available_minor <= 0 ? (
                <Note tone="info" icon="info" title="Çekilebilir bakiye yok">
                  {wallet.pending_minor > 0
                    ? `Kullanıcının ${formatMoneyMinor(wallet.pending_minor)} bekleyen kazancı var; çekilebilir hale gelince ödeme başlatabilirsin.`
                    : 'Bu kullanıcı için ödenecek bakiye bulunmuyor.'}
                </Note>
              ) : (
                <>
                  <div className="form-grid two">
                    <Field
                      label="Ödenecek tutar (USD)"
                      required
                      hint={`Çekilebilir: ${formatMoneyMinor(wallet.available_minor)} · boş bırakılırsa tüm bakiye`}
                    >
                      <input
                        value={startAmount}
                        onChange={(event) => setStartAmount(event.target.value)}
                        placeholder={(wallet.available_minor / 100).toFixed(2)}
                        inputMode="decimal"
                        disabled={busy !== null}
                      />
                    </Field>
                    <Field label="Ödeme yöntemi" hint="Hedef bilgi talep anında dondurulur.">
                      <select
                        value={startMethodId}
                        onChange={(event) => setStartMethodId(event.target.value)}
                        disabled={busy !== null}
                      >
                        <option value="">Varsayılan yöntem (otomatik)</option>
                        {d.methods
                          .filter((m) => m.active)
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              {methodTitle(m)} · {methodMeta(m.method).label} · {maskedDestination(m)}
                              {m.is_default ? ' (varsayılan)' : ''}
                            </option>
                          ))}
                      </select>
                    </Field>
                  </div>
                  <div className="row gap end">
                    <button
                      className="btn small primary"
                      onClick={() => void startPayout()}
                      disabled={busy !== null}
                    >
                      {busy === 'start' ? 'Başlatılıyor…' : 'İşleme alındı olarak başlat'}
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : open === null ? (
            <Note tone="info" icon="lock" title="Salt görüntüleme">
              Ödeme başlatmak ve durum değiştirmek için çekimleri yönetme yetkisi
              (withdrawals.manage) gerekir.
            </Note>
          ) : null}

          <div>
            <h3>Çekim geçmişi ({d.withdrawals.length})</h3>
            {d.withdrawals.length === 0 ? (
              <p className="muted">Henüz çekim talebi yok.</p>
            ) : (
              <div className="table-wrap compact">
                <table>
                  <thead>
                    <tr>
                      <th>Tarih</th>
                      <th className="right">Tutar</th>
                      <th>Durum</th>
                      <th>Hedef</th>
                      <th>Referans</th>
                      <th>Sonuçlanma</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.withdrawals.map((w) => {
                      const snap = readSnapshot(w.payout_snapshot);
                      const meta = withdrawalStatus(w.status);
                      return (
                        <tr key={w.id}>
                          <td>
                            {formatDateTime(w.requested_at)}
                            <span className="cell-sub mono">#{shortId(w.id)}</span>
                          </td>
                          <td className="right num">
                            <strong>{formatMoneyMinor(w.amount_minor, w.currency)}</strong>
                          </td>
                          <td>
                            <Badge tone={meta.tone}>{meta.label}</Badge>
                            {w.failure_reason && <span className="cell-sub">{w.failure_reason}</span>}
                          </td>
                          <td>
                            {compactText(
                              snap.method === 'custom'
                                ? snap.payout_details
                                : snap.method === 'crypto'
                                  ? `${(snap.asset ?? '').toUpperCase()} ${snap.network ?? ''} ${snap.address_masked ?? ''}`
                                  : `${snap.bank_name ?? ''} ${snap.iban_masked ?? (snap.account_last4 ? `•••• ${snap.account_last4}` : '')}`,
                              36,
                            )}
                            {snap.note && <span className="cell-sub">Not: {compactText(snap.note, 36)}</span>}
                          </td>
                          <td>
                            {w.provider_reference ?? '—'}
                            {w.provider && <span className="cell-sub">{w.provider}</span>}
                          </td>
                          <td>{w.resolved_at ? formatDateTime(w.resolved_at) : '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div>
            <h3>Cüzdan belgeleri ({docs.data?.items.length ?? 0})</h3>
            {docs.error && <ErrorBox error={docs.error} onRetry={docs.reload} />}
            {docs.loading && !docs.data && <Loading label="Belgeler yükleniyor…" />}
            {docs.data && docs.data.items.length === 0 ? (
              <p className="muted">
                Belge yok. Ödeme yapıldı işaretlenirken dekont/gönderim belgesi eklersen burada ve
                kullanıcının cüzdanında görünür.
              </p>
            ) : null}
            {docs.data && docs.data.items.length > 0 && (
              <div className="table-wrap compact">
                <table>
                  <thead>
                    <tr>
                      <th>Belge</th>
                      <th>Tür</th>
                      <th>Not</th>
                      <th>Ekleyen</th>
                      <th>Tarih</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {docs.data.items.map((doc) => (
                      <tr key={doc.id}>
                        <td>
                          <strong>{doc.title}</strong>
                          <span className="cell-sub">
                            {doc.original_name ?? doc.mime_type} · {formatBytes(doc.size_bytes)}
                          </span>
                        </td>
                        <td>
                          <Badge tone={doc.kind === 'transfer' ? 'blue' : 'gray'}>{doc.kind}</Badge>
                        </td>
                        <td>{doc.note ?? '—'}</td>
                        <td>
                          {doc.uploader_username ? `@${doc.uploader_username}` : '—'}
                        </td>
                        <td>{formatDateTime(doc.created_at)}</td>
                        <td className="right">
                          <button
                            className="btn tiny subtle"
                            disabled={openingDocId === doc.id}
                            onClick={() => void openDocument(doc)}
                          >
                            {openingDocId === doc.id ? 'Açılıyor…' : 'Belgeyi aç'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

