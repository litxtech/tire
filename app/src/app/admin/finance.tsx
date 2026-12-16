import { useCallback, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ScrollView, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import {
  adminRpc,
  newIdempotencyKey,
  type FinanceOverview,
  type Paged,
  type PaymentRow,
  type WithdrawalRow,
} from '@/features/admin/api';
import { fmtMoney, fmtNumber, fmtPercentBps, fmtDateTime, isoDaysAgo, shortId } from '@/features/admin/format';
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
  TabsBar,
} from '@/features/admin/ui';

const TABS = [
  { key: 'overview', label: 'Genel' },
  { key: 'withdrawals', label: 'Çekimler' },
  { key: 'payments', label: 'Ödemeler' },
];

const RANGES = [
  { value: '30', label: '30 gün' },
  { value: '90', label: '90 gün' },
  { value: '365', label: '1 yıl' },
];

const NEXT_WITHDRAWAL_STATUS: Record<string, string[]> = {
  pending: ['under_review', 'approved', 'rejected', 'cancelled'],
  under_review: ['approved', 'rejected', 'cancelled'],
  approved: ['processing', 'rejected', 'cancelled'],
  processing: ['completed', 'failed'],
};

export default function AdminFinanceScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const initialTab =
    typeof params.tab === 'string' && TABS.some((item) => item.key === params.tab)
      ? params.tab
      : 'overview';
  const [tab, setTab] = useState(initialTab);
  return (
    <AdminPage>
      <AdminHeader title="Finans ve Kazançlar" subtitle="Ödemeler, çekimler, komisyon" />
      <TabsBar tabs={TABS} value={tab} onChange={setTab} />
      <View style={{ flex: 1 }}>{tab === 'overview' ? <Overview /> : tab === 'withdrawals' ? <Withdrawals /> : <Payments />}</View>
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
  const [providerRef, setProviderRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () => adminRpc<Paged<WithdrawalRow>>('admin_list_withdrawals', { p_status: status || null, p_limit: 25, p_offset: offset }),
    [status, offset]
  );
  const query = useAdminQuery(load);
  const schedule = useAdminQuery(
    useCallback(
      () =>
        adminRpc<{ batch_day: number; next_payout_date: string; is_batch_day: boolean }>(
          'admin_get_payout_schedule'
        ),
      []
    )
  );
  const canManage = has('withdrawals.manage');

  const run = async () => {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_transition_withdrawal', {
        p_withdrawal_id: target.row.id,
        p_status: target.next,
        p_reason: reason.trim() || null,
        p_provider_reference: providerRef.trim() || null,
        p_idempotency_key: newIdempotencyKey(),
      });
      setBusy(false);
      setTarget(null);
      setReason('');
      setProviderRef('');
      query.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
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
              {nextStatuses.length > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  {nextStatuses.map((next) => (
                    <ActionPill
                      key={next}
                      label={withdrawalStatus(next).label}
                      tone={next === 'rejected' || next === 'failed' ? 'danger' : 'accent'}
                      onPress={() => {
                        setError(null);
                        setReason('');
                        setProviderRef('');
                        setTarget({ row, next });
                      }}
                    />
                  ))}
                </View>
              ) : null}
            </SectionCard>
          );
        })}
        {query.data ? <Pager total={query.data.total} limit={query.data.limit} offset={query.data.offset} onChange={setOffset} /> : null}
      </ScrollView>

      <ReasonSheet
        visible={target !== null}
        title={target ? `Çekimi "${withdrawalStatus(target.next).label}" yap` : ''}
        description="Durum geçişi kullanıcı cüzdanına ve denetim kaydına işlenir."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Uygula"
        danger={target?.next === 'rejected' || target?.next === 'failed'}
        busy={busy}
        error={error}
        confirmDisabled={
          (target?.next === 'rejected' || target?.next === 'failed' ? reason.trim().length < 3 : false) ||
          (target?.next === 'completed' && providerRef.trim().length < 3)
        }
        onCancel={() => {
          if (!busy) {
            setTarget(null);
            setReason('');
            setProviderRef('');
          }
        }}
        onConfirm={run}
      >
        {target?.next === 'completed' ? (
          <>
            {schedule.data && !schedule.data.is_batch_day ? (
              <AppText variant="caption" color={colors.warning}>
                Toplu ödeme günü ayın {schedule.data.batch_day}. Bugün o gün değil; erken gönderimde
                kullanıcıya yine “Ödemen gönderildi” bildirimi gider ve havale süreleri bankasına
                ait olarak iletilir.
              </AppText>
            ) : null}
            <AppText variant="caption" color={colors.textSecondary}>
              Sağlayıcı işlem referansı (zorunlu)
            </AppText>
            <TextInput
              value={providerRef}
              onChangeText={setProviderRef}
              placeholder="Örn. PAY-123456"
              placeholderTextColor={colors.muted}
              autoCapitalize="characters"
              style={{
                height: 46,
                borderRadius: radius.md,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
                paddingHorizontal: spacing.md,
                color: colors.text,
                fontSize: 15,
              }}
            />
          </>
        ) : null}
      </ReasonSheet>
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
