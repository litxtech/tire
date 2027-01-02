import { useCallback, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { useAdminTabGate } from '@/features/admin/tabGate';
import {
  adminErrorMessage,
  adminRpc,
  newIdempotencyKey,
  type FinanceOverview,
  type Paged,
  type PaymentRow,
  type WithdrawalRow,
} from '@/features/admin/api';
import {
  pickWalletDocumentImage,
  removeWalletDocumentObject,
  uploadWalletDocumentImage,
  type PickedWalletDocument,
  type UploadedWalletDocument,
} from '@/features/admin/walletDocumentUpload';
import { fmtMoney, fmtNumber, fmtPercentBps, fmtDateTime, isoDaysAgo, shortId } from '@/features/admin/format';
import { BankPayoutUsers, BankUserSheet } from '@/features/admin/BankPayoutUsers';
import { ManualPayout } from '@/features/admin/ManualPayout';
import { cryptoNetworkLabel } from '@/features/earnings/crypto';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { PAYMENT_STATUS_OPTIONS, WITHDRAWAL_STATUS_OPTIONS, paymentStatus, withdrawalStatus } from '@/features/admin/labels';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  Pager,
  ReasonSheet,
  SearchField,
  SectionCard,
  SectionTitle,
  StatGrid,
  StatTile,
  StatusBadge,
  Sheet,
  TabsBar,
} from '@/features/admin/ui';

const WEEKDAY_NAMES: Record<number, string> = {
  1: 'Pazartesi',
  2: 'Salı',
  3: 'Çarşamba',
  4: 'Perşembe',
  5: 'Cuma',
  6: 'Cumartesi',
  7: 'Pazar',
};

const TABS = [
  // Kullanıcıların çekim talepleri en üstte ve varsayılan sekmedir.
  { key: 'withdrawals', label: 'Çekimler' },
  { key: 'overview', label: 'Genel' },
  { key: 'manual', label: 'Manuel Ödeme' },
  { key: 'bank', label: 'Banka Bilgisi Verenler' },
  { key: 'payments', label: 'Ödemeler' },
];

/**
 * Çekim listesindeki aksiyon düğmeleri durum adını değil yapılacak işi
 * söyler: "İşleme alındı", "Onayla", "Gönderiliyor", "Gönderildi" vb.
 */
const WITHDRAWAL_ACTION_LABELS: Record<string, string> = {
  pending: 'Beklemeye al',
  under_review: 'İşleme alındı',
  approved: 'Onayla',
  processing: 'Gönderiliyor',
  completed: 'Gönderildi',
  rejected: 'Reddet',
  failed: 'Başarısız işaretle',
  cancelled: 'İptal et',
};

const RANGES = [
  { value: '30', label: '30 gün' },
  { value: '90', label: '90 gün' },
  { value: '365', label: '1 yıl' },
];

const NEXT_WITHDRAWAL_STATUS: Record<string, string[]> = {
  pending: ['under_review', 'approved', 'rejected', 'cancelled'],
  under_review: ['approved', 'rejected', 'cancelled'],
  approved: ['processing', 'rejected', 'cancelled'],
  // 'completed' yalnızca "Ücret gönderildi" akışıyla (belge eklenebilir) yapılır.
  processing: ['failed'],
};

/** "Ücret gönderildi" ile kapatılabilecek açık çekim durumları. */
const COMPLETABLE_STATUSES = ['pending', 'under_review', 'approved', 'processing'];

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

export default function AdminFinanceScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const initialTab =
    typeof params.tab === 'string' && TABS.some((item) => item.key === params.tab)
      ? params.tab
      : 'withdrawals';
  const [rawTab, setTab] = useState(initialTab);
  const canTab = useAdminTabGate('finance');
  const visibleTabs = TABS.filter((item) => canTab(item.key));
  // Sekme bazlı yasak (Admin Yetkileri > Ekran sekmeleri). Tümü kapatılırsa
  // ekran tek sekmeyle çalışmaya devam eder; tamamen kapatmak için ana
  // özellik iznini kaldırın.
  const tab = (canTab(rawTab) ? rawTab : visibleTabs[0]?.key ?? rawTab);

  return (
    <AdminPage>
      <AdminHeader title="Finans ve Kazançlar" subtitle="Ödemeler, çekimler, komisyon" />
      <TabsBar tabs={visibleTabs} value={tab} onChange={setTab} />
      <View style={{ flex: 1 }}>
        {tab === 'withdrawals' ? (
          <Withdrawals />
        ) : tab === 'overview' ? (
          <Overview />
        ) : tab === 'manual' ? (
          <ManualPayout />
        ) : tab === 'bank' ? (
          <BankPayoutUsers />
        ) : (
          <Payments />
        )}
      </View>
    </AdminPage>
  );
}

function Overview() {
  const { has } = useAdmin();
  const [range, setRange] = useState('30');
  const load = useCallback(
    () =>
      adminRpc<FinanceOverview>('admin_finance_overview', {
        p_from: isoDaysAgo(Number(range)),
        p_to: new Date().toISOString(),
      }),
    [range]
  );
  const query = useAdminQuery(load);

  if (!has('finance.view')) return <InfoBanner>Finans verileri için yetki gerekir.</InfoBanner>;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }}>
      <ChipBar options={RANGES} value={range} onChange={setRange} />
      {query.loading && !query.data ? <LoadingBlock /> : null}
      {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {query.data ? (
        <>
          <StatGrid>
            <StatTile label="Brüt satış" value={fmtMoney(query.data.payments.gross_sales_minor)} hint={`${fmtNumber(query.data.payments.paid_count)} ödeme`} tone="accent" />
            <StatTile label="İade" value={fmtMoney(query.data.refunds.refunded_minor)} hint={`${fmtNumber(query.data.refunds.refund_count)} iade`} tone="danger" />
            <StatTile label="Net kazanç" value={fmtMoney(query.data.earnings.net_minor)} hint={`${fmtNumber(query.data.earnings.net_coins)} coin`} tone="success" />
            <StatTile label="Komisyon oranı" value={fmtPercentBps(query.data.settings.commission_rate_bps)} hint={query.data.settings.configured ? 'yapılandırıldı' : 'tanımsız'} />
            <StatTile label="Bekleyen ödemeler" value={fmtNumber(query.data.payments.pending_count)} />
            <StatTile label="Başarısız ödeme" value={fmtNumber(query.data.payments.failed_count)} tone={query.data.payments.failed_count > 0 ? 'danger' : 'default'} />
          </StatGrid>

          <SectionCard title="Cüzdan toplamları">
            <KeyValueList
              rows={[
                { label: 'Bekleyen kazanç', value: fmtMoney(query.data.earnings.pending_minor_current) },
                { label: 'Kullanılabilir', value: fmtMoney(query.data.earnings.available_minor_current) },
                { label: 'İşlemde', value: fmtMoney(query.data.earnings.in_transaction_minor_current) },
                { label: 'Çekilen', value: fmtMoney(query.data.earnings.withdrawn_minor_current) },
                { label: 'Satın alınan coin bakiyesi', value: fmtNumber(query.data.coins.purchased_balance_total) },
                { label: 'Bonus coin bakiyesi', value: fmtNumber(query.data.coins.bonus_balance_total) },
                { label: 'Harcanan coin', value: fmtNumber(query.data.coins.spent_coins) },
                { label: 'İade edilen coin', value: fmtNumber(query.data.coins.refunded_coins) },
              ]}
            />
          </SectionCard>

          <SectionCard title="Çekim kuyruğu">
            {Object.entries(query.data.withdrawals).length === 0 ? (
              <AppText variant="caption" color={colors.textSecondary}>
                Kayıt yok.
              </AppText>
            ) : (
              <KeyValueList
                rows={Object.entries(query.data.withdrawals).map(([status, value]) => ({
                  label: withdrawalStatus(status).label,
                  value: `${fmtNumber(value.count)} · ${fmtMoney(value.amount_minor)}`,
                }))}
              />
            )}
          </SectionCard>

          <SectionCard title="Finans ayarları" subtitle="Sistem Ayarları ekranından güncellenir.">
            <KeyValueList
              rows={[
                { label: 'USD / coin', value: query.data.settings.usd_per_coin_micros ? `$${(query.data.settings.usd_per_coin_micros / 1_000_000).toFixed(4)}` : 'tanımsız' },
                { label: 'Min. çekim', value: fmtMoney(query.data.settings.min_withdrawal_minor) },
                { label: 'Maks. çekim', value: query.data.settings.max_withdrawal_minor ? fmtMoney(query.data.settings.max_withdrawal_minor) : 'sınırsız' },
                { label: 'Ödeme sağlayıcısı', value: query.data.settings.payout_provider ?? 'tanımsız' },
                { label: 'Bonus önce harcanır', value: query.data.settings.bonus_spend_first ? 'Evet' : 'Hayır' },
              ]}
            />
          </SectionCard>

          {query.data.exchange_rates.length > 0 ? (
            <SectionCard title="Döviz kurları">
              <KeyValueList
                rows={query.data.exchange_rates.map((rate) => ({
                  label: `${rate.base}/${rate.quote}`,
                  value: (rate.rate_micros / 1_000_000).toFixed(4),
                }))}
              />
            </SectionCard>
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}

function Withdrawals() {
  const { has } = useAdmin();
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const [target, setTarget] = useState<{ row: WithdrawalRow; next: string } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // "Hesap kapandı · ücret gönderildi" akışı: isteğe bağlı referans ve belge.
  const [completeTarget, setCompleteTarget] = useState<WithdrawalRow | null>(null);
  const [completeRef, setCompleteRef] = useState('');
  const [completeDocTitle, setCompleteDocTitle] = useState('');
  const [completeDocNote, setCompleteDocNote] = useState('');
  const [completeDoc, setCompleteDoc] = useState<PickedWalletDocument | null>(null);
  const [completeBusy, setCompleteBusy] = useState(false);
  const [completeError, setCompleteError] = useState<string | null>(null);
  // Talep satırından ödeme bilgisini düzenleme/sayfası (BankUserSheet).
  const [editUserId, setEditUserId] = useState<string | null>(null);

  const load = useCallback(
    () => adminRpc<Paged<WithdrawalRow>>('admin_list_withdrawals', { p_status: status || null, p_limit: 25, p_offset: offset }),
    [status, offset]
  );
  const query = useAdminQuery(load);
  const schedule = useAdminQuery(
    useCallback(
      () =>
        adminRpc<{
          cadence: 'weekly' | 'monthly';
          weekday: number;
          batch_day: number;
          next_payout_date: string;
          is_batch_day: boolean;
        }>('admin_get_payout_schedule'),
      []
    )
  );
  const canManage = has('withdrawals.manage');
  const canAttachDoc = has('users.wallet_documents.manage');

  /** Talep anında donmuş ödeme hedefi; kullanıcı adresini sonradan değiştirse de sabit kalır. */
  const snapshotOf = (row: WithdrawalRow): Record<string, unknown> | null =>
    row.payout_snapshot && typeof row.payout_snapshot === 'object'
      ? (row.payout_snapshot as Record<string, unknown>)
      : null;
  const snapText = (value: unknown) => (typeof value === 'string' ? value : '');
  const completeSnap = completeTarget ? snapshotOf(completeTarget) : null;
  const completeCrypto = snapText(completeSnap?.method) === 'crypto';
  const completeCustom = snapText(completeSnap?.method) === 'custom';
  const completeTxHashLooksOff =
    completeCrypto &&
    completeRef.trim().length >= 3 &&
    !/^[0-9a-fA-F]{64}$/.test(completeRef.trim());

  const run = async () => {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_transition_withdrawal', {
        p_withdrawal_id: target.row.id,
        p_status: target.next,
        p_reason: reason.trim() || null,
        p_idempotency_key: newIdempotencyKey(),
      });
      setBusy(false);
      setTarget(null);
      setReason('');
      query.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  const openComplete = (row: WithdrawalRow) => {
    setCompleteError(null);
    setCompleteRef('');
    setCompleteDocTitle('');
    setCompleteDocNote('');
    setCompleteDoc(null);
    setCompleteTarget(row);
  };

  const closeComplete = () => {
    if (completeBusy) return;
    setCompleteTarget(null);
    setCompleteDoc(null);
    setCompleteError(null);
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

  const runComplete = async () => {
    if (!completeTarget) return;
    setCompleteBusy(true);
    setCompleteError(null);
    let uploaded: UploadedWalletDocument | null = null;
    try {
      if (completeDoc) {
        uploaded = await uploadWalletDocumentImage(completeTarget.user_id, completeDoc);
      }
      await adminRpc('admin_complete_withdrawal', {
        p_withdrawal_id: completeTarget.id,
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
      setCompleteTarget(null);
      setCompleteDoc(null);
      query.reload();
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

  if (!has('withdrawals.view')) return <InfoBanner>Çekim kayıtları için yetki gerekir.</InfoBanner>;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ gap: spacing.sm, paddingBottom: spacing.sm }}>
        <ChipBar
          options={[{ value: '', label: 'Tümü' }, ...WITHDRAWAL_STATUS_OPTIONS]}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setOffset(0);
          }}
        />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.data.rows.length === 0 ? <EmptyBlock title="Çekim talebi yok" /> : null}
        {query.data?.rows.map((row) => {
          const meta = withdrawalStatus(row.status);
          const nextStatuses = canManage ? NEXT_WITHDRAWAL_STATUS[row.status] ?? [] : [];
          const canComplete = canManage && COMPLETABLE_STATUSES.includes(row.status);
          const snap = snapshotOf(row);
          const rowCrypto = snapText(snap?.method) === 'crypto';
          const rowCustom = snapText(snap?.method) === 'custom';
          return (
            <SectionCard
              key={row.id}
              title={`@${row.username} · ${fmtMoney(row.amount_minor, row.currency)}`}
              subtitle={`${fmtDateTime(row.requested_at)} · ${shortId(row.id)}`}
              right={<StatusBadge label={meta.label} tone={meta.tone} />}
            >
              {row.resolved_at ? (
                <AppText variant="small" color={colors.textSecondary}>
                  Sonuçlandı: {fmtDateTime(row.resolved_at)}
                </AppText>
              ) : null}
              {rowCrypto ? (
                <AppText variant="small" color={colors.textSecondary}>
                  Kripto varış:{' '}
                  {(snapText(snap?.asset) || 'usdt').toUpperCase()} ·{' '}
                  {cryptoNetworkLabel(snapText(snap?.network))}
                  {snapText(snap?.address_last4) ? ` · ••••${snapText(snap?.address_last4)}` : ''}
                </AppText>
              ) : null}
              {rowCustom ? (
                <AppText variant="small" color={colors.textSecondary}>
                  Ödeme bilgileri: {snapText(snap?.payout_details) || '—'}
                </AppText>
              ) : null}
              {nextStatuses.length > 0 || canComplete || canManage ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  {nextStatuses.map((next) => (
                    <ActionPill
                      key={next}
                      label={WITHDRAWAL_ACTION_LABELS[next] ?? withdrawalStatus(next).label}
                      tone={next === 'rejected' || next === 'failed' ? 'danger' : 'accent'}
                      onPress={() => {
                        setError(null);
                        setReason('');
                        setTarget({ row, next });
                      }}
                    />
                  ))}
                  {canComplete ? (
                    <ActionPill
                      label="Gönderildi"
                      icon="checkmark-circle-outline"
                      onPress={() => openComplete(row)}
                    />
                  ) : null}
                  {canManage ? (
                    <ActionPill
                      label="Ödeme bilgisini düzenle"
                      icon="create-outline"
                      tone="neutral"
                      onPress={() => setEditUserId(row.user_id)}
                    />
                  ) : null}
                </View>
              ) : null}
            </SectionCard>
          );
        })}
        {query.data ? <Pager total={query.data.total} limit={query.data.limit} offset={query.data.offset} onChange={setOffset} /> : null}
      </ScrollView>

      <ReasonSheet
        visible={target !== null}
        title={
          target
            ? `Çekimi “${WITHDRAWAL_ACTION_LABELS[target.next] ?? withdrawalStatus(target.next).label}” olarak işaretle`
            : ''
        }
        description="Durum geçişi kullanıcı cüzdanına ve denetim kaydına işlenir."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Uygula"
        danger={target?.next === 'rejected' || target?.next === 'failed'}
        busy={busy}
        error={error}
        confirmDisabled={
          target?.next === 'rejected' || target?.next === 'failed' ? reason.trim().length < 3 : false
        }
        onCancel={() => {
          if (!busy) {
            setTarget(null);
            setReason('');
          }
        }}
        onConfirm={run}
      >
        {target?.next === 'failed' || target?.next === 'rejected' ? (
          <AppText variant="caption" color={colors.textSecondary}>
            Tutar kullanıcının çekilebilir bakiyesine iade edilir ve kullanıcıya bilgi gider.
          </AppText>
        ) : null}
      </ReasonSheet>

      <Sheet
        visible={completeTarget !== null}
        title={completeTarget ? `Ücret gönderildi · @${completeTarget.username}` : ''}
        subtitle="Hesap kapanır, tutar çekilenlere aktarılır ve kullanıcıya bilgi gider."
        onClose={closeComplete}
        footer={
          <View style={{ gap: spacing.sm }}>
            {completeError ? (
              <AppText variant="caption" color={colors.danger}>
                {completeError}
              </AppText>
            ) : null}
            <Button
              label={completeBusy ? 'İşleniyor…' : 'Hesap kapandı · ücret gönderildi'}
              loading={completeBusy}
              onPress={() => void runComplete()}
            />
            <Button label="Vazgeç" variant="secondary" disabled={completeBusy} onPress={closeComplete} />
          </View>
        }
      >
        {completeTarget ? (
          <AppText variant="caption" color={colors.textSecondary}>
            @{completeTarget.username} · {fmtMoney(completeTarget.amount_minor, completeTarget.currency)} ·{' '}
            {shortId(completeTarget.id)}
          </AppText>
        ) : null}
        {schedule.data && !schedule.data.is_batch_day ? (
          <AppText variant="caption" color={colors.warning}>
            {schedule.data.cadence === 'weekly'
              ? `Toplu ödeme günü her hafta ${WEEKDAY_NAMES[schedule.data.weekday] ?? schedule.data.weekday}.`
              : `Toplu ödeme günü ayın ${schedule.data.batch_day}.`}{' '}
            Bugün o gün değil; erken gönderimde kullanıcıya yine ödeme gönderildi bildirimi gider.
          </AppText>
        ) : null}

        {completeCustom ? (
          <>
            <AppText variant="caption" color={colors.textSecondary}>
              Kullanıcının yazdığı ödeme bilgileri
            </AppText>
            <AppText selectable variant="body">
              {snapText(completeSnap?.payout_details) || '—'}
            </AppText>
            <AppText variant="small" color={colors.muted}>
              Alıcı: {snapText(completeSnap?.account_holder) || '—'}
              {snapText(completeSnap?.bank_name) ? ` · ${snapText(completeSnap?.bank_name)}` : ''}
              {snapText(completeSnap?.bank_country) ? ` · ${snapText(completeSnap?.bank_country)}` : ''}
            </AppText>
          </>
        ) : null}

        {completeCrypto ? (
          <>
            <AppText variant="caption" color={colors.textSecondary}>
              Kripto varış adresi ·{' '}
              {(snapText(completeSnap?.asset) || 'usdt').toUpperCase()} ·{' '}
              {cryptoNetworkLabel(snapText(completeSnap?.network))}
            </AppText>
            <AppText selectable variant="small" style={{ fontFamily: 'monospace', lineHeight: 18 }}>
              {snapText(completeSnap?.address) || '—'}
            </AppText>
            <AppText variant="small" color={colors.muted}>
              Adresi kopyalamak için üzerinde basılı tut. Ödemeyi bu adrese gönderdikten sonra
              işlem adresini (tx hash) aşağıdaki alana yazabilirsin.
            </AppText>
          </>
        ) : null}

        <AppText variant="caption" color={colors.textSecondary}>
          {completeCrypto
            ? 'İşlem adresi / tx hash (isteğe bağlı)'
            : 'Sağlayıcı işlem referansı (isteğe bağlı)'}
        </AppText>
        <TextInput
          value={completeRef}
          onChangeText={setCompleteRef}
          placeholder={completeCrypto ? 'Örn. 3f9c… (64 karakter)' : 'Örn. PAY-123456'}
          placeholderTextColor={colors.muted}
          autoCapitalize="characters"
          style={DOC_INPUT_STYLE}
        />
        {completeTxHashLooksOff ? (
          <AppText variant="small" color={colors.warning}>
            Bu değer 64 haneli işlem adresine benzemiyor. Yine de kaydedebilirsin.
          </AppText>
        ) : null}

        <AppText variant="caption" color={colors.textSecondary} style={{ fontWeight: '600' }}>
          Gönderim belgesi (isteğe bağlı)
        </AppText>
        {!canAttachDoc ? (
          <InfoBanner tone="warning">
            Belge eklemek için cüzdan belgeleri yetkisi (users.wallet_documents.manage) gerekir.
            Belgesiz olarak ödemeyi yine işaretleyebilirsin.
          </InfoBanner>
        ) : (
          <>
            {completeDoc ? (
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
                  <Pressable accessibilityRole="button" onPress={() => setCompleteDoc(null)} hitSlop={8}>
                    <AppText variant="small" color={colors.danger}>
                      Belgeyi kaldır
                    </AppText>
                  </Pressable>
                </View>
              </View>
            ) : (
              <Button label="PDF / görsel seç" variant="secondary" onPress={() => void pickDocument()} />
            )}
            {completeDoc ? (
              <>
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
            ) : null}
          </>
        )}

        <InfoBanner>
          Kullanıcıya “Paranız gönderildi. Bankanın işlem süresine göre hesabınıza iletilecektir.”
          bildirimi gider. Belge eklediysen bildirime dokununca cüzdandaki Belgeler sekmesinde o
          belge açılır.
        </InfoBanner>
      </Sheet>

      {editUserId ? (
        <BankUserSheet
          key={editUserId}
          userId={editUserId}
          onClose={() => setEditUserId(null)}
          onChanged={query.reload}
        />
      ) : null}
    </View>
  );
}

function Payments() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search);
  const load = useCallback(
    () =>
      adminRpc<Paged<PaymentRow>>('admin_list_payments', {
        p_search: debounced || null,
        p_status: status || null,
        p_limit: 25,
        p_offset: offset,
      }),
    [debounced, status, offset]
  );
  const query = useAdminQuery(load);

  return (
    <View style={{ flex: 1, gap: spacing.sm }}>
      <SearchField value={search} onChangeText={(value) => { setSearch(value); setOffset(0); }} placeholder="Kullanıcı, ödeme no veya e-posta" />
      <ChipBar
        options={[{ value: '', label: 'Tümü' }, ...PAYMENT_STATUS_OPTIONS]}
        value={status}
        onChange={(value) => {
          setStatus(value);
          setOffset(0);
        }}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.data.rows.length === 0 ? <EmptyBlock title="Ödeme kaydı yok" /> : null}
        {query.data?.rows.map((row) => {
          const meta = paymentStatus(row.status);
          return (
            <SectionCard
              key={row.id}
              title={`@${row.username} · ${fmtMoney(row.amount_minor, row.currency)}`}
              subtitle={`${row.provider} · ${row.package_code ?? '—'} · ${fmtDateTime(row.created_at)}`}
              right={<StatusBadge label={meta.label} tone={meta.tone} />}
            >
              <AppText variant="small" color={colors.textSecondary}>
                {fmtNumber(row.total_coins)} coin ({fmtNumber(row.base_coins)} + {fmtNumber(row.bonus_coins)} bonus) · {shortId(row.id)}
              </AppText>
              {row.failure_code ? (
                <AppText variant="small" color={colors.danger}>
                  Hata: {row.failure_code}
                </AppText>
              ) : null}
            </SectionCard>
          );
        })}
        {query.data ? <Pager total={query.data.total} limit={query.data.limit} offset={query.data.offset} onChange={setOffset} /> : null}
      </ScrollView>
    </View>
  );
}
