import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Image, Linking, Pressable, ScrollView, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminErrorMessage, adminRpc, newIdempotencyKey } from '@/features/admin/api';
import { fmtBytes, fmtDateTime, fmtMoney, fmtNumber, shortId } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import {
  cryptoAssetLabel,
  cryptoNetworkLabel,
  kycStatus,
  withdrawalStatus,
  type Tone,
} from '@/features/admin/labels';
import {
  pickWalletDocumentImage,
  removeWalletDocumentObject,
  uploadWalletDocumentImage,
  type PickedWalletDocument,
  type UploadedWalletDocument,
} from '@/features/admin/walletDocumentUpload';
import { PayoutMethodForm } from '@/features/admin/PayoutMethodForm';
import {
  ActionPill,
  ChipBar,
  CopyValue,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  Pager,
  SearchField,
  SectionCard,
  SectionTitle,
  Sheet,
  StatGrid,
  StatTile,
  StatusBadge,
} from '@/features/admin/ui';
import { WALLET_DOCUMENTS_BUCKET } from '@/features/wallet/api';
import { supabase } from '@/services/supabase';

/**
 * "Banka Bilgisi Verenler" — payout_methods tablosuna banka/ödeme bilgisi
 * kaydetmiş kullanıcılar. Amaç: yönetici telefonundan tek ekranda kullanıcının
 * GÜNCEL cüzdanını görsün; ödemeyi başlatıp ("İşleme alındı"), durumu
 * ilerletip ("Ödeme yapıldı" + belge) kapatabilsin.
 *
 * Sunucu RPC'leri (20270324000000_payout_center.sql):
 *  - admin_list_bank_method_users: canlı cüzdan özeti + yöntemler + açık talep
 *  - admin_get_payout_user: tek kullanıcı detayı (yöntemler, talepler, özet)
 *  - admin_start_payout: kullanıcı adına ödeme başlat
 * Durum ilerletme/tamamlama mevcut admin_transition_withdrawal /
 * admin_complete_withdrawal RPC'leriyle yapılır.
 */

const LIMIT = 25;
const COMPLETABLE_STATUSES = ['pending', 'under_review', 'approved', 'processing'];

const SCOPE_OPTIONS = [
  { value: 'bank', label: 'Banka bilgisi' },
  { value: 'crypto', label: 'Kripto adresi' },
  { value: 'all', label: 'Tümü' },
];

const FILTER_OPTIONS = [
  { value: 'all', label: 'Tümü' },
  { value: 'open', label: 'Açık talep' },
  { value: 'ready', label: 'Ödemeye hazır' },
  { value: 'paid', label: 'Ödenmiş' },
];

const METHOD_LABELS: Record<string, string> = {
  iban: 'IBAN',
  local_transfer: 'Yerel hesap',
  custom: 'Serbest ödeme bilgisi',
  crypto: 'Kripto adresi',
};

const DOC_INPUT_STYLE = {
  height: 46,
  borderRadius: radius.md,
  borderWidth: 1,
  borderColor: colors.border,
  backgroundColor: colors.surface,
  paddingHorizontal: spacing.md,
  color: colors.text,
  fontSize: 15,
} as const;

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

function methodLabel(kind: string | null | undefined): string {
  if (!kind) return 'Ödeme bilgisi';
  return METHOD_LABELS[kind] ?? kind;
}

function compactText(value: string | null | undefined, max = 44): string {
  const compact = (value ?? '').replace(/\s+/g, ' ').trim();
  if (!compact) return '—';
  return compact.length <= max ? compact : `${compact.slice(0, max - 1).trimEnd()}…`;
}

function methodTitle(m: BankMethod): string {
  if (m.method === 'crypto') {
    return `${cryptoAssetLabel(m.asset)} · ${cryptoNetworkLabel(m.network)}`;
  }
  return m.bank_name || methodLabel(m.method);
}

function maskedDestination(m: BankMethod): string {
  if (m.method === 'crypto') {
    return `${(m.asset ?? 'usdt').toUpperCase()} · •••• ${m.address_last4 ?? ''}`;
  }
  if (m.method === 'iban') {
    return m.iban ? `•••• ${m.iban.slice(-4)}` : '—';
  }
  if (m.method === 'custom') {
    return compactText(m.payout_details, 38);
  }
  return m.account_number ? `•••• ${m.account_number.slice(-4)}` : '—';
}

function rowStatus(row: BankUserRow): { label: string; tone: Tone } {
  if (row.open_withdrawal) {
    return {
      label: `İşlemde · ${withdrawalStatus(row.open_withdrawal.status).label}`,
      tone: 'warning',
    };
  }
  if (row.available_minor > 0) return { label: 'Ödemeye hazır', tone: 'success' };
  if (row.paid_count > 0) return { label: 'Ödendi', tone: 'success' };
  return { label: 'Bakiye yok', tone: 'neutral' };
}

function parseAmountMinor(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s/g, '').replace(',', '.');
  if (!cleaned) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100);
}

export function BankPayoutUsers() {
  const { has } = useAdmin();
  const canView = has('withdrawals.view');
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState('bank');
  const [filter, setFilter] = useState('all');
  const [offset, setOffset] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const debounced = useDebouncedValue(search);

  const load = useCallback(
    () =>
      adminRpc<BankUsersPage>('admin_list_bank_method_users', {
        p_search: debounced || null,
        p_scope: scope,
        p_filter: filter,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debounced, scope, filter, offset]
  );
  const query = useAdminQuery(load, canView);
  const { reload } = query;

  // Detay açıkken liste arka planda 15 saniyede bir tazelenir; detay paneli
  // kendi 10 saniyelik tazelemesini yapar ("güncel cüzdan").
  useEffect(() => {
    if (!canView || selectedId) return;
    const timer = setInterval(() => reload(), 15_000);
    return () => clearInterval(timer);
  }, [canView, selectedId, reload]);

  if (!canView) return <InfoBanner>Ödeme bilgileri için yetki gerekir.</InfoBanner>;

  const summary = query.data?.summary ?? null;
  const rows = query.data?.rows ?? [];

  return (
    <View style={{ flex: 1 }}>
      <View style={{ gap: spacing.sm, paddingBottom: spacing.sm }}>
        <SearchField
          value={search}
          onChangeText={(value) => {
            setSearch(value);
            setOffset(0);
          }}
          placeholder="Kullanıcı, alıcı, banka, IBAN, not ara"
        />
        <ChipBar
          options={SCOPE_OPTIONS}
          value={scope}
          onChange={(value) => {
            setScope(value);
            setOffset(0);
          }}
        />
        <ChipBar
          options={FILTER_OPTIONS}
          value={filter}
          onChange={(value) => {
            setFilter(value);
            setOffset(0);
          }}
        />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
        <InfoBanner>
          Banka veya ödeme bilgisi kaydetmiş kullanıcılar. Kullanıcıya dokununca canlı cüzdanı açılır:
          ödeme başlat (“İşleme alındı”), onayla / gönderiliyor, “Ödeme yapıldı” (belge eklenebilir;
          çekim kullanıcının cüzdanında yeşil görünür) veya reddet. Tüm adımlar denetim kaydına
          yazılır.
        </InfoBanner>

        {summary ? (
          <StatGrid>
            <StatTile
              label="Kayıtlı kullanıcı"
              value={fmtNumber(summary.users)}
              hint={`${fmtNumber(summary.bank_users)} banka · ${fmtNumber(summary.crypto_users)} kripto`}
              tone="accent"
            />
            <StatTile
              label="Çekilebilir toplam"
              value={fmtMoney(summary.available_minor)}
              hint={`${fmtNumber(summary.ready_count)} kullanıcı ödemeye hazır`}
            />
            <StatTile
              label="Açık talep"
              value={fmtMoney(summary.open_minor)}
              hint={`${fmtNumber(summary.open_count)} talep işlemde`}
              tone={summary.open_count > 0 ? 'accent' : 'default'}
            />
            <StatTile
              label="Şimdiye kadar ödenen"
              value={fmtMoney(summary.withdrawn_minor)}
              hint={`${fmtNumber(summary.kyc_verified)} KYC doğrulanmış`}
              tone={summary.withdrawn_minor > 0 ? 'success' : 'default'}
            />
          </StatGrid>
        ) : null}

        {query.loading && !query.data ? <LoadingBlock label="Ödeme bilgileri yükleniyor…" /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && rows.length === 0 ? (
          <EmptyBlock
            title="Ödeme bilgisi kaydeden kullanıcı yok"
            hint="Kullanıcılar cüzdandaki ödeme bilgileri formunu kaydettiğinde burada görünür."
          />
        ) : null}
        {rows.map((row) => {
          const status = rowStatus(row);
          const label = row.username ?? shortId(row.user_id);
          const bankMethods = row.methods.filter((m) => m.method !== 'crypto');
          const shown = (bankMethods.length ? bankMethods : row.methods).slice(0, 2);
          const extra = row.methods.length - shown.length;
          return (
            <SectionCard
              key={row.user_id}
              title={`@${label}`}
              subtitle={`${[row.country_code, kycStatus(row.kyc_status).label].filter(Boolean).join(' · ')} · Son hareket: ${
                row.latest_activity_at ? fmtDateTime(row.latest_activity_at) : '—'
              }`}
              right={<StatusBadge label={status.label} tone={status.tone} />}
            >
              <KeyValueList
                rows={[
                  { label: 'Çekilebilir', value: fmtMoney(row.available_minor) },
                  { label: 'Bekleyen', value: fmtMoney(row.pending_minor) },
                  {
                    label: 'İşlemde',
                    value: `${fmtMoney(row.in_transaction_minor)}${
                      row.open_withdrawal ? ` · ${withdrawalStatus(row.open_withdrawal.status).label}` : ''
                    }`,
                  },
                  {
                    label: 'Ödenen',
                    value: `${fmtMoney(row.withdrawn_minor)}${
                      row.paid_count > 0 ? ` · ${fmtNumber(row.paid_count)} ödeme` : ''
                    }`,
                  },
                ]}
              />
              {shown.map((m) => (
                <AppText key={m.id} variant="small" color={colors.textSecondary}>
                  {methodLabel(m.method)} · {methodTitle(m)} · {maskedDestination(m)}
                </AppText>
              ))}
              {extra > 0 ? (
                <AppText variant="small" color={colors.muted}>
                  +{extra} ödeme bilgisi daha
                </AppText>
              ) : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                <ActionPill label="Cüzdanı aç" onPress={() => setSelectedId(row.user_id)} />
                {row.available_minor > 0 && !row.open_withdrawal ? (
                  <ActionPill
                    label="Ödemeye hazır"
                    tone="neutral"
                    onPress={() => setSelectedId(row.user_id)}
                  />
                ) : null}
              </View>
              <AppText variant="small" color={colors.muted}>
                Cüzdan güncellemesi: {row.wallet_updated_at ? fmtDateTime(row.wallet_updated_at) : '—'}
              </AppText>
            </SectionCard>
          );
        })}
        {query.data ? (
          <Pager
            total={query.data.total}
            limit={query.data.limit}
            offset={query.data.offset}
            onChange={setOffset}
          />
        ) : null}
      </ScrollView>

      {selectedId ? (
        <BankUserSheet
          key={selectedId}
          userId={selectedId}
          onClose={() => setSelectedId(null)}
          onChanged={query.reload}
        />
      ) : null}
    </View>
  );
}

function SnapshotBlock({
  snapshot,
  title,
}: {
  snapshot: PayoutSnapshot;
  title: string;
}) {
  const isCrypto = snapshot.method === 'crypto';
  const rows: { label: string; value: ReactNode }[] = [];
  if (isCrypto) {
    rows.push({ label: 'Alıcı', value: snapshot.account_holder ?? '—' });
    rows.push({ label: 'Varlık / ağ', value: `${cryptoAssetLabel(snapshot.asset)} · ${cryptoNetworkLabel(snapshot.network)}` });
    rows.push({
      label: 'Adres',
      value:
        snapshot.address && snapshot.address !== 'REDACTED' ? (
          <CopyValue value={snapshot.address} label="Kripto adresi" />
        ) : (
          snapshot.address_masked ?? '—'
        ),
    });
    rows.push({ label: 'Son 4', value: snapshot.address_last4 ?? '—' });
  } else {
    rows.push({ label: 'Alıcı', value: snapshot.account_holder ?? '—' });
    rows.push({ label: 'Yöntem', value: methodLabel(snapshot.method) });
    rows.push({ label: 'Banka / kurum', value: snapshot.bank_name ?? '—' });
    rows.push({
      label: 'IBAN',
      value:
        snapshot.iban && snapshot.iban !== 'REDACTED' ? (
          <CopyValue value={snapshot.iban} label="IBAN" />
        ) : (
          snapshot.iban_masked ?? '—'
        ),
    });
    rows.push({
      label: 'Hesap numarası',
      value:
        snapshot.account_number && snapshot.account_number !== 'REDACTED' ? (
          <CopyValue value={snapshot.account_number} label="Hesap numarası" />
        ) : snapshot.account_last4 ? (
          `•••• ${snapshot.account_last4}`
        ) : (
          '—'
        ),
    });
    rows.push({ label: 'Banka adresi', value: snapshot.bank_address ?? '—' });
    rows.push({
      label: 'Ödeme bilgileri',
      value:
        snapshot.payout_details && snapshot.payout_details !== 'REDACTED' ? (
          <CopyValue value={snapshot.payout_details} label="Ödeme bilgileri" />
        ) : (
          (snapshot.payout_details ?? '—')
        ),
    });
    rows.push({
      label: 'Not',
      value:
        snapshot.note && snapshot.note !== 'REDACTED' ? (
          <CopyValue value={snapshot.note} label="Not" />
        ) : (
          '—'
        ),
    });
    rows.push({ label: 'Ülke', value: snapshot.bank_country ?? '—' });
  }
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="caption" color={colors.textSecondary} style={{ fontWeight: '600' }}>
        {title}
      </AppText>
      <KeyValueList rows={rows} />
    </View>
  );
}

export function BankUserSheet({
  userId,
  onClose,
  onChanged,
}: {
  userId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { has } = useAdmin();
  const canManage = has('withdrawals.manage');
  const canAttachDoc = has('users.wallet_documents.manage');

  const load = useCallback(
    () => adminRpc<PayoutUserDetail>('admin_get_payout_user', { p_user_id: userId }),
    [userId]
  );
  const query = useAdminQuery(load);
  const docsLoad = useCallback(
    () => adminRpc<{ items: WalletDocumentRow[] }>('admin_list_wallet_documents', { p_user_id: userId }),
    [userId]
  );
  const docs = useAdminQuery(docsLoad);
  const { reload } = query;
  const { reload: reloadDocs } = docs;

  useEffect(() => {
    const timer = setInterval(() => {
      reload();
      reloadDocs();
    }, 10_000);
    return () => clearInterval(timer);
  }, [reload, reloadDocs]);

  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [startAmount, setStartAmount] = useState('');
  const [startMethodId, setStartMethodId] = useState<string>('');

  const [completeOpen, setCompleteOpen] = useState(false);
  const [completeRef, setCompleteRef] = useState('');
  const [completeDocTitle, setCompleteDocTitle] = useState('');
  const [completeDocNote, setCompleteDocNote] = useState('');
  const [completeDoc, setCompleteDoc] = useState<PickedWalletDocument | null>(null);
  const [completeBusy, setCompleteBusy] = useState(false);
  const [completeError, setCompleteError] = useState<string | null>(null);

  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  const [openingDocId, setOpeningDocId] = useState<string | null>(null);
  // Yönetici ödeme bilgisi ekleme/düzenleme formu (admin_upsert_payout_method).
  const [methodFormOpen, setMethodFormOpen] = useState(false);
  const [editingMethod, setEditingMethod] = useState<BankMethod | null>(null);

  const refreshAll = () => {
    reload();
    reloadDocs();
    onChanged();
  };

  const d = query.data;
  const open = d?.open_withdrawal ?? null;
  const openSnapshot = open ? readSnapshot(open.payout_snapshot) : {};
  const isCrypto = openSnapshot.method === 'crypto';

  const advance = async (next: 'under_review' | 'approved' | 'processing') => {
    if (!open || busy) return;
    setBusy(next);
    setActionError(null);
    setNotice(null);
    try {
      await adminRpc('admin_transition_withdrawal', {
        p_withdrawal_id: open.id,
        p_status: next,
        p_reason: null,
        p_provider_reference: null,
        p_idempotency_key: newIdempotencyKey(),
      });
      setNotice(`Durum güncellendi: ${withdrawalStatus(next).label}.`);
      refreshAll();
    } catch (caught) {
      setActionError(adminErrorMessage(caught));
    } finally {
      setBusy(null);
    }
  };

  const startPayout = async () => {
    if (!d || busy) return;
    const available = d.wallet.available_minor;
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
      setActionError(`Tutar çekilebilir bakiyeden (${fmtMoney(available)}) fazla olamaz.`);
      return;
    }
    setBusy('start');
    setActionError(null);
    setNotice(null);
    try {
      await adminRpc('admin_start_payout', {
        p_user_id: userId,
        p_amount_minor: minor,
        p_payout_method_id: startMethodId || null,
        p_idempotency_key: newIdempotencyKey(),
      });
      setNotice(
        `Ödeme işleme alındı: ${fmtMoney(minor)} kullanıcının cüzdanında “işlemde” olarak kilitlendi.`
      );
      setStartAmount('');
      refreshAll();
    } catch (caught) {
      setActionError(adminErrorMessage(caught));
    } finally {
      setBusy(null);
    }
  };

  const pickDocument = async () => {
    setCompleteError(null);
    try {
      const picked = await pickWalletDocumentImage();
      if (!picked) return;
      setCompleteDoc(picked);
      if (!completeDocTitle.trim()) setCompleteDocTitle('Ödeme gönderim belgesi');
    } catch (caught) {
      const code = caught instanceof Error ? caught.message : '';
      setCompleteError(
        code === 'library_permission'
          ? 'Galeriye erişim izni verilmedi.'
          : code === 'unsupported_document_type'
            ? 'Yalnızca JPG, PNG veya WebP görselleri eklenebilir.'
            : 'Belge seçilemedi. Tekrar deneyin.'
      );
    }
  };

  const completeWithdrawal = async () => {
    if (!open || completeBusy) return;
    setCompleteBusy(true);
    setCompleteError(null);
    setNotice(null);
    let uploaded: UploadedWalletDocument | null = null;
    try {
      if (completeDoc) {
        uploaded = await uploadWalletDocumentImage(userId, completeDoc);
      }
      await adminRpc('admin_complete_withdrawal', {
        p_withdrawal_id: open.id,
        p_provider_reference: completeRef.trim() || null,
        p_idempotency_key: newIdempotencyKey(),
        p_document_storage_path: uploaded?.storagePath ?? null,
        p_document_mime_type: uploaded?.mimeType ?? null,
        p_document_size_bytes: uploaded?.sizeBytes ?? null,
        p_document_original_name: uploaded?.originalName ?? null,
        p_document_title: uploaded ? completeDocTitle.trim() || null : null,
        p_document_note: uploaded ? completeDocNote.trim() || null : null,
      });
      setCompleteBusy(false);
      setCompleteOpen(false);
      setCompleteRef('');
      setCompleteDoc(null);
      setCompleteDocTitle('');
      setCompleteDocNote('');
      setRejectOpen(false);
      setNotice(
        uploaded
          ? 'Ödeme yapıldı, ücret gönderildi ve belge kullanıcının cüzdanına eklendi. Çekim cüzdanda yeşil görünür.'
          : 'Ödeme yapıldı ve kullanıcıya “Paranız gönderildi” bildirimi gitti. Çekim cüzdanda yeşil görünür.'
      );
      refreshAll();
    } catch (caught) {
      if (uploaded) await removeWalletDocumentObject(uploaded.storagePath);
      setCompleteBusy(false);
      const code = caught instanceof Error ? caught.message : '';
      setCompleteError(
        code === 'file_too_large'
          ? 'Belge boyutu en fazla 10 MB olabilir.'
          : code === 'upload_failed' || code === 'read_failed' || code === 'empty_file'
            ? 'Belge yüklenemedi. Tekrar deneyin.'
            : adminErrorMessage(caught)
      );
    }
  };

  const rejectOrFail = async () => {
    if (!open || busy) return;
    const target = open.status === 'processing' ? 'failed' : 'rejected';
    if (rejectReason.trim().length < 3) {
      setRejectError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(target);
    setRejectError(null);
    setActionError(null);
    setNotice(null);
    try {
      await adminRpc('admin_transition_withdrawal', {
        p_withdrawal_id: open.id,
        p_status: target,
        p_reason: rejectReason.trim(),
        p_provider_reference: null,
        p_idempotency_key: newIdempotencyKey(),
      });
      setNotice(
        target === 'failed'
          ? 'Ödeme başarısız işaretlendi; tutar kullanıcının çekilebilir bakiyesine geri döndü.'
          : 'Talep reddedildi; tutar kullanıcının çekilebilir bakiyesine geri döndü ve kullanıcıya bilgi gitti.'
      );
      setRejectOpen(false);
      setRejectReason('');
      setCompleteOpen(false);
      refreshAll();
    } catch (caught) {
      setRejectError(adminErrorMessage(caught));
    } finally {
      setBusy(null);
    }
  };

  const openDocument = async (row: WalletDocumentRow) => {
    if (openingDocId) return;
    setOpeningDocId(row.id);
    setActionError(null);
    try {
      const { data: signed, error } = await supabase.storage
        .from(WALLET_DOCUMENTS_BUCKET)
        .createSignedUrl(row.storage_path, 600);
      if (error || !signed?.signedUrl) throw new Error('Belge bağlantısı oluşturulamadı.');
      await Linking.openURL(signed.signedUrl);
    } catch (caught) {
      setActionError(adminErrorMessage(caught));
    } finally {
      setOpeningDocId(null);
    }
  };

  const canComplete = canManage && open ? COMPLETABLE_STATUSES.includes(open.status) : false;
  const isProcessing = open?.status === 'processing';
  const canAdvance: 'under_review' | 'approved' | 'processing' | null =
    canManage && open
      ? open.status === 'pending'
        ? 'under_review'
        : open.status === 'under_review'
          ? 'approved'
          : open.status === 'approved'
            ? 'processing'
            : null
      : null;
  const activeMethods = d ? d.methods.filter((m) => m.active) : [];

  return (
    <Sheet
      visible
      title={d?.profile ? `Ödeme takibi · @${d.profile.username ?? shortId(userId)}` : 'Ödeme takibi'}
      subtitle={d?.profile ? `${d.profile.email ? `${d.profile.email} · ` : ''}Üye: ${fmtDateTime(d.profile.member_since)}` : 'Canlı cüzdan'}
      onClose={onClose}
      footer={<Button label="Kapat" variant="secondary" onPress={onClose} />}
    >
      {query.loading && !d ? <LoadingBlock label="Kullanıcı cüzdanı yükleniyor…" /> : null}
      {query.error && !d ? <ErrorBlock message={query.error} onRetry={reload} /> : null}
      {d ? (
        <View style={{ gap: spacing.md }}>
          {notice ? <InfoBanner>{notice}</InfoBanner> : null}
          {actionError ? <InfoBanner tone="danger">{actionError}</InfoBanner> : null}

          <SectionCard title="Cüzdan (canlı)">
            <KeyValueList
              rows={[
                { label: 'Çekilebilir', value: <AppText variant="body" style={{ fontWeight: '700' }}>{fmtMoney(d.wallet.available_minor)}</AppText> },
                { label: 'Beklemede', value: fmtMoney(d.wallet.pending_minor) },
                { label: 'İşlemde', value: fmtMoney(d.wallet.in_transaction_minor) },
                { label: 'Ödenen', value: fmtMoney(d.wallet.withdrawn_minor) },
                { label: 'Son güncelleme', value: d.wallet.updated_at ? fmtDateTime(d.wallet.updated_at) : '—' },
                {
                  label: 'KYC',
                  value: (
                    <StatusBadge
                      label={kycStatus(d.kyc.status).label}
                      tone={kycStatus(d.kyc.status).tone}
                    />
                  ),
                },
                { label: 'Ülke / dil', value: `${d.profile.country_code ?? '—'} · ${d.profile.language ?? '—'}` },
                { label: 'Hesap', value: d.profile.account_status ?? 'active' },
                {
                  label: 'Tamamlanan ödeme',
                  value: `${fmtNumber(d.summary.paid_count)} · ${fmtMoney(d.summary.paid_total_minor)}`,
                },
                { label: 'Ödeme sağlayıcısı', value: d.summary.payout_provider ?? 'tanımsız' },
              ]}
            />
          </SectionCard>

          {d.kyc.status !== 'verified' ? (
            <InfoBanner tone="warning">
              Bu kullanıcı kimlik doğrulamasını (KYC) tamamlamadı. Kullanıcı kendi çekim talebini açamaz;
              yönetici ödemesini yine başlatabilirsin. Denetim kaydına KYC durumu yazılır, bilgileri iki kez
              kontrol et.
            </InfoBanner>
          ) : null}

          <SectionTitle>Ödeme bilgileri ({d.methods.length})</SectionTitle>
          {methodFormOpen || editingMethod ? (
            <PayoutMethodForm
              key={editingMethod?.id ?? 'new'}
              userId={userId}
              existing={editingMethod}
              defaultCountry={d.profile.country_code}
              onSaved={(result) => {
                setMethodFormOpen(false);
                setEditingMethod(null);
                setNotice(result.created ? 'Ödeme bilgisi eklendi.' : 'Ödeme bilgisi güncellendi.');
                refreshAll();
              }}
              onCancel={() => {
                setMethodFormOpen(false);
                setEditingMethod(null);
              }}
            />
          ) : null}
          {d.methods.length === 0 && !methodFormOpen ? (
            <AppText variant="small" color={colors.muted}>
              Kayıtlı ödeme yöntemi yok.
            </AppText>
          ) : (
            d.methods.map((m) => (
              <SectionCard
                key={m.id}
                title={methodTitle(m)}
                subtitle={`${methodLabel(m.method)}${m.is_default ? ' · Varsayılan' : ''}${m.active ? '' : ' · Pasif'}`}
                right={
                  editingMethod?.id === m.id ? (
                    <StatusBadge label="Düzenleniyor" tone="accent" />
                  ) : undefined
                }
              >
                {m.method === 'crypto' ? (
                  <KeyValueList
                    rows={[
                      { label: 'Alıcı', value: m.account_holder },
                      { label: 'Varlık / ağ', value: `${cryptoAssetLabel(m.asset)} · ${cryptoNetworkLabel(m.network)}` },
                      {
                        label: 'Adres',
                        value: m.address ? (
                          <CopyValue value={m.address} label="Kripto adresi" />
                        ) : (
                          `•••• ${m.address_last4 ?? ''}`
                        ),
                      },
                      { label: 'Ülke', value: m.bank_country },
                    ]}
                  />
                ) : (
                  <KeyValueList
                    rows={[
                      { label: 'Alıcı', value: m.account_holder },
                      { label: 'Banka / kurum', value: m.bank_name ?? '—' },
                      { label: 'IBAN', value: m.iban ? <CopyValue value={m.iban} label="IBAN" /> : '—' },
                      {
                        label: 'Hesap numarası',
                        value: m.account_number ? (
                          <CopyValue value={m.account_number} label="Hesap numarası" />
                        ) : (
                          '—'
                        ),
                      },
                      { label: 'Banka adresi', value: m.bank_address ?? '—' },
                      {
                        label: 'Ödeme bilgileri',
                        value: m.payout_details ? (
                          <CopyValue value={m.payout_details} label="Ödeme bilgileri" />
                        ) : (
                          '—'
                        ),
                      },
                      { label: 'Not', value: m.note ? <CopyValue value={m.note} label="Not" /> : '—' },
                      { label: 'Ülke', value: m.bank_country },
                    ]}
                  />
                )}
                {canManage && !methodFormOpen && !editingMethod ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                    <ActionPill
                      label="Düzenle"
                      tone="neutral"
                      onPress={() => {
                        setMethodFormOpen(false);
                        setEditingMethod(m);
                      }}
                    />
                  </View>
                ) : null}
              </SectionCard>
            ))
          )}
          {canManage && !methodFormOpen && !editingMethod ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              <ActionPill
                label="Ödeme bilgisi ekle"
                icon="add-circle-outline"
                onPress={() => {
                  setEditingMethod(null);
                  setMethodFormOpen(true);
                }}
              />
            </View>
          ) : null}

          {open ? (
            <SectionCard
              title="Açık ödeme talebi"
              subtitle={`${fmtMoney(open.amount_minor, open.currency)} · ${fmtDateTime(open.requested_at)} · ${shortId(open.id)}`}
              right={
                <StatusBadge
                  label={withdrawalStatus(open.status).label}
                  tone={withdrawalStatus(open.status).tone}
                />
              }
            >
              <KeyValueList
                rows={[
                  { label: 'Sağlayıcı', value: open.provider ?? '—' },
                  { label: 'Referans', value: open.provider_reference ?? '—' },
                  ...(open.failure_reason ? [{ label: 'Hata nedeni', value: open.failure_reason }] : []),
                ]}
              />
              <SnapshotBlock snapshot={openSnapshot} title="Ödeme yapılacak hedef (talep anında donduruldu)" />

              {canManage ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  {canAdvance === 'under_review' ? (
                    <ActionPill
                      label={busy === 'under_review' ? 'Kaydediliyor…' : 'İşleme alındı'}
                      disabled={busy !== null}
                      onPress={() => void advance('under_review')}
                    />
                  ) : null}
                  {canAdvance === 'approved' ? (
                    <ActionPill
                      label={busy === 'approved' ? 'Kaydediliyor…' : 'Onayla'}
                      disabled={busy !== null}
                      onPress={() => void advance('approved')}
                    />
                  ) : null}
                  {canAdvance === 'processing' ? (
                    <ActionPill
                      label={busy === 'processing' ? 'Kaydediliyor…' : 'Gönderiliyor'}
                      disabled={busy !== null}
                      onPress={() => void advance('processing')}
                    />
                  ) : null}
                  {canComplete ? (
                    <ActionPill
                      label={completeOpen ? 'Formu kapat' : 'Ödeme yapıldı'}
                      icon="checkmark-circle-outline"
                      disabled={completeBusy}
                      onPress={() => {
                        setCompleteError(null);
                        setCompleteOpen((prev) => !prev);
                        setRejectOpen(false);
                      }}
                    />
                  ) : null}
                  <ActionPill
                    label={isProcessing ? 'Başarısız işaretle' : 'Reddet'}
                    tone="danger"
                    disabled={busy !== null}
                    onPress={() => {
                      setRejectError(null);
                      setRejectOpen((prev) => !prev);
                      setCompleteOpen(false);
                    }}
                  />
                </View>
              ) : (
                <InfoBanner>Durum değiştirmek için çekimleri yönetme yetkisi gerekir.</InfoBanner>
              )}

              {canManage && rejectOpen ? (
                <View style={{ gap: spacing.sm }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {isProcessing ? 'Başarısız işaretleme gerekçesi (zorunlu)' : 'Red gerekçesi (zorunlu)'}
                  </AppText>
                  <TextInput
                    value={rejectReason}
                    onChangeText={setRejectReason}
                    placeholder="Örn. Hesap bilgileri eksik / IBAN geçersiz"
                    placeholderTextColor={colors.muted}
                    multiline
                    maxLength={400}
                    style={{
                      minHeight: 70,
                      borderRadius: radius.md,
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.surface,
                      padding: spacing.md,
                      fontSize: 15,
                      color: colors.text,
                      textAlignVertical: 'top',
                    }}
                  />
                  {rejectError ? (
                    <AppText variant="caption" color={colors.danger}>
                      {rejectError}
                    </AppText>
                  ) : null}
                  <Button
                    label={
                      busy === 'rejected' || busy === 'failed'
                        ? 'Kaydediliyor…'
                        : isProcessing
                          ? 'Başarısız işaretle'
                          : 'Reddet ve bakiyeyi iade et'
                    }
                    variant="danger"
                    loading={busy === 'rejected' || busy === 'failed'}
                    disabled={busy !== null || rejectReason.trim().length < 3}
                    onPress={() => void rejectOrFail()}
                  />
                  <AppText variant="small" color={colors.textSecondary}>
                    Tutar kullanıcının çekilebilir bakiyesine iade edilir ve kullanıcıya bilgi gider.
                  </AppText>
                </View>
              ) : null}

              {canManage && canComplete && completeOpen ? (
                <View style={{ gap: spacing.sm }}>
                  <AppText variant="caption" color={colors.textSecondary} style={{ fontWeight: '600' }}>
                    Ödeme yapıldı · ücret gönderildi
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary}>
                    Talep tamamlanır, tutar “ödenen”e aktarılır, kullanıcıya bildirim gider ve çekim
                    kullanıcının cüzdanında yeşil görünür. İsteğe bağlı dekont belgesi kullanıcının
                    cüzdanındaki Belgeler sekmesine eklenir.
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {isCrypto ? 'İşlem adresi / tx hash (isteğe bağlı)' : 'Sağlayıcı işlem referansı (isteğe bağlı)'}
                  </AppText>
                  <TextInput
                    value={completeRef}
                    onChangeText={setCompleteRef}
                    placeholder={isCrypto ? 'Örn. 3f9c… (64 karakter)' : 'Örn. PAY-123456'}
                    placeholderTextColor={colors.muted}
                    autoCapitalize="characters"
                    style={DOC_INPUT_STYLE}
                  />
                  <AppText variant="caption" color={colors.textSecondary} style={{ fontWeight: '600' }}>
                    Gönderim belgesi (isteğe bağlı)
                  </AppText>
                  {!canAttachDoc ? (
                    <InfoBanner tone="warning">
                      Belge eklemek için cüzdan belgeleri yetkisi (users.wallet_documents.manage) gerekir.
                      Belgesiz olarak ödemeyi yine işaretleyebilirsin.
                    </InfoBanner>
                  ) : completeDoc ? (
                    <>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                        <Image
                          source={{ uri: completeDoc.uri }}
                          style={{
                            width: 64,
                            height: 64,
                            borderRadius: radius.md,
                            backgroundColor: colors.surfaceStrong,
                          }}
                        />
                        <View style={{ flex: 1, gap: 2 }}>
                          <AppText variant="small" numberOfLines={1}>
                            {completeDoc.originalName}
                          </AppText>
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => setCompleteDoc(null)}
                            hitSlop={8}
                          >
                            <AppText variant="small" color={colors.danger}>
                              Belgeyi kaldır
                            </AppText>
                          </Pressable>
                        </View>
                      </View>
                      <AppText variant="small" color={colors.muted}>
                        Bu uygulamadan görsel (JPG/PNG/WebP) yüklenir; PDF için web yönetim panelini kullan.
                      </AppText>
                      <TextInput
                        value={completeDocTitle}
                        onChangeText={setCompleteDocTitle}
                        placeholder="Belge başlığı (örn. Ödeme gönderim belgesi)"
                        placeholderTextColor={colors.muted}
                        maxLength={120}
                        style={DOC_INPUT_STYLE}
                      />
                      <TextInput
                        value={completeDocNote}
                        onChangeText={setCompleteDocNote}
                        placeholder="Not (isteğe bağlı)"
                        placeholderTextColor={colors.muted}
                        maxLength={500}
                        style={DOC_INPUT_STYLE}
                      />
                    </>
                  ) : (
                    <Button
                      label="PDF / görsel seç"
                      variant="secondary"
                      onPress={() => void pickDocument()}
                    />
                  )}
                  {completeError ? (
                    <AppText variant="caption" color={colors.danger}>
                      {completeError}
                    </AppText>
                  ) : null}
                  <Button
                    label={completeBusy ? 'İşleniyor…' : 'Ödeme yapıldı · ücret gönderildi'}
                    loading={completeBusy}
                    onPress={() => void completeWithdrawal()}
                  />
                  <AppText variant="small" color={colors.textSecondary}>
                    Kullanıcıya “Paranız gönderildi. Bankanın işlem süresine göre hesabınıza
                    iletilecektir.” bildirimi gider.
                  </AppText>
                </View>
              ) : null}
            </SectionCard>
          ) : canManage ? (
            <SectionCard title="Ödeme başlat" subtitle="Tutar anında “işlemde”ye kilitlenir">
              {d.wallet.available_minor <= 0 ? (
                <InfoBanner>
                  {d.wallet.pending_minor > 0
                    ? `Kullanıcının ${fmtMoney(d.wallet.pending_minor)} bekleyen kazancı var; çekilebilir hale gelince ödeme başlatabilirsin.`
                    : 'Bu kullanıcı için ödenecek çekilebilir bakiye yok.'}
                </InfoBanner>
              ) : (
                <>
                  <AppText variant="caption" color={colors.textSecondary}>
                    Ödenecek tutar (USD) · boş bırakılırsa tüm bakiye ({fmtMoney(d.wallet.available_minor)})
                  </AppText>
                  <TextInput
                    value={startAmount}
                    onChangeText={setStartAmount}
                    placeholder={(d.wallet.available_minor / 100).toFixed(2)}
                    placeholderTextColor={colors.muted}
                    keyboardType="decimal-pad"
                    style={DOC_INPUT_STYLE}
                  />
                  <AppText variant="caption" color={colors.textSecondary}>
                    Ödeme yöntemi (hedef talep anında dondurulur)
                  </AppText>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                    <ActionPill
                      label="Varsayılan yöntem"
                      tone={startMethodId === '' ? 'accent' : 'neutral'}
                      onPress={() => setStartMethodId('')}
                    />
                    {activeMethods.map((m) => (
                      <ActionPill
                        key={m.id}
                        label={`${methodLabel(m.method)} · ${maskedDestination(m)}`}
                        tone={startMethodId === m.id ? 'accent' : 'neutral'}
                        onPress={() => setStartMethodId(m.id)}
                      />
                    ))}
                  </View>
                  <Button
                    label={busy === 'start' ? 'Başlatılıyor…' : 'İşleme alındı olarak başlat'}
                    loading={busy === 'start'}
                    disabled={busy !== null}
                    onPress={() => void startPayout()}
                  />
                </>
              )}
            </SectionCard>
          ) : (
            <InfoBanner>Ödeme başlatmak için çekimleri yönetme yetkisi gerekir.</InfoBanner>
          )}

          <SectionTitle>Çekim geçmişi ({d.withdrawals.length})</SectionTitle>
          {d.withdrawals.length === 0 ? (
            <AppText variant="small" color={colors.muted}>
              Henüz çekim talebi yok.
            </AppText>
          ) : (
            d.withdrawals.map((w) => {
              const snap = readSnapshot(w.payout_snapshot);
              const meta = withdrawalStatus(w.status);
              const destination =
                snap.method === 'custom'
                  ? snap.payout_details
                  : snap.method === 'crypto'
                    ? `${(snap.asset ?? '').toUpperCase()} ${cryptoNetworkLabel(snap.network)} ${snap.address_masked ?? ''}`
                    : `${snap.bank_name ?? ''} ${snap.iban_masked ?? (snap.account_last4 ? `•••• ${snap.account_last4}` : '')}`;
              return (
                <SectionCard
                  key={w.id}
                  title={`${fmtMoney(w.amount_minor, w.currency)} · ${fmtDateTime(w.requested_at)}`}
                  subtitle={`${shortId(w.id)} · ${w.provider_reference ?? 'referans yok'}${w.provider ? ` · ${w.provider}` : ''}`}
                  right={<StatusBadge label={meta.label} tone={meta.tone} />}
                >
                  <AppText variant="small" color={colors.textSecondary}>
                    Hedef: {compactText(destination, 80)}
                  </AppText>
                  {snap.note ? (
                    <AppText variant="small" color={colors.textSecondary}>
                      Not: {compactText(snap.note, 80)}
                    </AppText>
                  ) : null}
                  {w.failure_reason ? (
                    <AppText variant="small" color={colors.danger}>
                      Neden: {w.failure_reason}
                    </AppText>
                  ) : null}
                  {w.status === 'completed' ? (
                    <AppText variant="small" color={colors.success}>
                      Ödeme gönderildi · kullanıcının cüzdanında yeşil görünür
                      {w.resolved_at ? ` · ${fmtDateTime(w.resolved_at)}` : ''}
                    </AppText>
                  ) : w.resolved_at ? (
                    <AppText variant="small" color={colors.muted}>
                      Sonuçlandı: {fmtDateTime(w.resolved_at)}
                    </AppText>
                  ) : null}
                </SectionCard>
              );
            })
          )}

          <SectionTitle>Cüzdan belgeleri ({docs.data?.items.length ?? 0})</SectionTitle>
          {docs.loading && !docs.data ? <LoadingBlock label="Belgeler yükleniyor…" /> : null}
          {docs.error && !docs.data ? <ErrorBlock message={docs.error} onRetry={docs.reload} /> : null}
          {docs.data && docs.data.items.length === 0 ? (
            <AppText variant="small" color={colors.muted}>
              Belge yok. Ödeme yapıldı işaretlenirken dekont/gönderim belgesi eklersen burada ve
              kullanıcının cüzdanında görünür.
            </AppText>
          ) : null}
          {docs.data?.items.map((doc) => (
            <SectionCard
              key={doc.id}
              title={doc.title}
              subtitle={`${doc.original_name ?? doc.mime_type} · ${fmtBytes(doc.size_bytes)} · ${fmtDateTime(doc.created_at)}`}
            >
              {doc.note ? (
                <AppText variant="small" color={colors.textSecondary}>
                  {doc.note}
                </AppText>
              ) : null}
              <AppText variant="small" color={colors.muted}>
                Ekleyen: {doc.uploader_username ? `@${doc.uploader_username}` : '—'}
              </AppText>
              <View style={{ flexDirection: 'row' }}>
                <ActionPill
                  label={openingDocId === doc.id ? 'Açılıyor…' : 'Belgeyi aç'}
                  tone="neutral"
                  disabled={openingDocId !== null}
                  onPress={() => void openDocument(doc)}
                />
              </View>
            </SectionCard>
          ))}
        </View>
      ) : null}
    </Sheet>
  );
}
