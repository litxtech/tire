import { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { useAdminQuery } from '@/features/admin/hooks';
import { cryptoNetworkLabel } from '@/features/earnings/crypto';
import { fcRpc, logFinanceAction, type Rec } from './api';
import { buildFilters, hourValue, type FinanceDrillExtra } from './filters';
import { fCoins, fDate, fMin, fNum, fText, FieldInput, ListRow, RefreshPill, rpcRange, TonePill, type FinanceTabProps } from './common';
import { ChipBar, EmptyBlock, ErrorBlock, InfoBanner, KeyValueList, LoadingBlock, Pager, SectionCard, SectionTitle, StatGrid, StatTile } from '@/features/admin/ui';

const LIMIT = 50;

const SUB_TABS = [
  { value: 'refunds', label: 'Ödemeler ve İadeler' },
  { value: 'withdrawals', label: 'Para Çekme' },
  { value: 'reconciliation', label: 'Mutabakat' },
  { value: 'fees', label: 'Ücret Kayıtları' },
  { value: 'anomalies', label: 'Anomali Uyarıları' },
];

const WITHDRAWAL_STATUSES = [
  { value: '', label: 'Tümü' },
  { value: 'pending', label: 'Bekleyen' },
  { value: 'completed', label: 'Tamamlanan' },
  { value: 'failed', label: 'Başarısız / iptal' },
];

const WITHDRAWAL_STATUS_LABEL: Record<string, string> = {
  pending: 'Bekliyor',
  under_review: 'İnceleniyor',
  approved: 'Onaylandı',
  processing: 'İşlemde',
  completed: 'Tamamlandı',
  failed: 'Başarısız',
  rejected: 'Reddedildi',
  cancelled: 'İptal edildi',
};

const ALERT_LABEL: Record<string, string> = {
  large_payment: 'Büyük ödeme',
  failed_payment_spike: 'Başarısız ödeme artışı',
  revenue_drop: 'Gelir düşüşü',
  refund_spike: 'İade artışı',
  suspicious_coin_movement: 'Şüpheli coin hareketi',
  abnormal_coin_velocity: 'Anormal işlem hızı',
  call_coin_inconsistency: 'Görüşme–coin tutarsızlığı',
  spend_without_call: 'Görüşme kaydı olmadan harcama',
  paid_without_coins: 'Ödeme başarılı, coin yüklenmemiş',
  coin_credit_mismatch: 'Coin yükleme uyuşmazlığı',
  orphan_credit: 'Sahipsiz coin yüklemesi',
};

export function PaymentsTab({ state, drillExtra }: FinanceTabProps & { drillExtra?: FinanceDrillExtra }) {
  const initialTab = drillExtra?.subTab && SUB_TABS.some((t) => t.value === drillExtra.subTab) ? drillExtra.subTab : 'refunds';
  const [tab, setTab] = useState(initialTab);
  const [withdrawalStatus, setWithdrawalStatus] = useState(drillExtra?.withdrawalStatus ?? '');

  useEffect(() => {
    if (tab === 'reconciliation') logFinanceAction('view_reconciliation', 'finance_center', null, { section: 'payments' });
    if (tab === 'anomalies') logFinanceAction('view_anomalies', 'finance_center', null, { section: 'payments' });
    if (tab === 'withdrawals') logFinanceAction('view_withdrawals', 'finance_center', null, { section: 'payments' });
  }, [tab]);

  return (
    <View style={{ gap: spacing.md }}>
      <ChipBar options={SUB_TABS} value={tab} onChange={setTab} />
      {tab === 'refunds' ? <RefundsView state={state} /> : null}
      {tab === 'withdrawals' ? (
        <WithdrawalsView key={JSON.stringify([statusFilterKey(withdrawalStatus), state])} state={state} statusFilter={withdrawalStatus} onStatusFilterChange={setWithdrawalStatus} />
      ) : null}
      {tab === 'reconciliation' ? <ReconciliationView state={state} /> : null}
      {tab === 'fees' ? <FeesView /> : null}
      {tab === 'anomalies' ? <AnomaliesView state={state} /> : null}
    </View>
  );
}

function statusFilterKey(value: string): string {
  return value;
}

function WithdrawalsView({
  state,
  statusFilter,
  onStatusFilterChange,
}: {
  state: FinanceTabProps['state'];
  statusFilter: string;
  onStatusFilterChange: (value: string) => void;
}) {
  const [offset, setOffset] = useState(0);
  const key = JSON.stringify([state, statusFilter, offset]);
  const q = useAdminQuery(
    useCallback(() => {
      const extra: Record<string, unknown> = {};
      if (statusFilter) extra.withdrawal_status = statusFilter;
      return fcRpc<Rec>('finance_withdrawals', {
        ...rpcRange(state, extra),
        p_limit: LIMIT,
        p_offset: offset,
      });
    }, [key]),
  );
  const rows = (q.data?.rows ?? []) as Rec[];
  const totals = (q.data?.totals ?? {}) as Rec;

  return (
    <View style={{ gap: spacing.md }}>
      <InfoBanner>
        Para çekme talepleri gerçek withdrawal_requests kayıtlarından listelenir. Bekleyen durumlar pending, under_review, approved ve processing statülerini kapsar; tutarlar ödenecek yükümlülüktür.
      </InfoBanner>
      <ChipBar options={WITHDRAWAL_STATUSES} value={statusFilter} onChange={onStatusFilterChange} />
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
        <RefreshPill onPress={q.reload} loading={q.loading} />
      </View>
      {q.loading && !q.data ? <LoadingBlock label="Para çekme talepleri yükleniyor…" /> : null}
      {q.error && !q.data ? <ErrorBlock message={q.error} onRetry={q.reload} /> : null}
      {q.data ? (
        <>
          <StatGrid>
            <StatTile label="Bekleyen çekim" value={fMin(totals.pending_minor)} hint={`${fNum(totals.pending_count)} talep`} tone={Number(totals.pending_count ?? 0) > 0 ? 'accent' : 'default'} />
            <StatTile label="Tamamlanan çekim" value={fMin(totals.completed_minor)} hint={`${fNum(totals.completed_count)} talep`} tone={Number(totals.completed_minor ?? 0) > 0 ? 'success' : 'default'} />
            <StatTile label="Başarısız / iptal" value={fMin(totals.failed_minor)} hint={`${fNum(totals.failed_count)} talep`} />
            <StatTile label="Toplam" value={fMin(totals.amount_minor)} hint={`${fNum(totals.count)} talep`} />
          </StatGrid>
          <SectionTitle>Çekim talepleri ({fNum(q.data.total_count)})</SectionTitle>
          <SectionCard>
            {rows.length === 0 ? <EmptyBlock title="Çekim talebi bulunamadı" hint="Seçilen tarih ve filtrelerle eşleşen para çekme talebi yok." /> : null}
            {rows.map((r) => {
              const cur = fText(r.currency ?? 'USD');
              const st = String(r.status ?? '');
              const snapshot = r.payout_snapshot && typeof r.payout_snapshot === 'object' ? (r.payout_snapshot as Rec) : null;
              const isCrypto = snapshot?.method === 'crypto';
              const bank = snapshot
                ? isCrypto
                  ? [
                      String(snapshot.asset ?? 'usdt').toUpperCase(),
                      cryptoNetworkLabel(snapshot.network),
                      snapshot.address_masked ?? snapshot.address,
                      snapshot.account_holder,
                    ].filter(Boolean).join(' · ')
                  : [
                      snapshot.bank_name,
                      snapshot.iban_masked ?? snapshot.iban_last4,
                      snapshot.account_holder,
                    ].filter(Boolean).join(' · ')
                : '';
              return (
                <ListRow
                  key={String(r.withdrawal_id)}
                  title={`@${fText(r.username)} · ${fMin(r.amount_minor, cur)}`}
                  subtitle={`Talep: ${fDate(r.requested_at)} · Durum: ${WITHDRAWAL_STATUS_LABEL[st] ?? fText(st)}${r.resolved_at ? ` · Sonuç: ${fDate(r.resolved_at)}` : ''}\nSağlayıcı: ${fText(r.provider)}${r.provider_reference ? ` · Ref: ${fText(r.provider_reference)}` : ''}${bank ? `\n${isCrypto ? 'Kripto varış: ' : 'Hesap: '}${bank}` : ''}${r.failure_reason ? `\nHata: ${fText(r.failure_reason)}` : ''}${r.client_reference ? `\nTalep ref: ${fText(r.client_reference)}` : ''}`}
                  right={<TonePill label={WITHDRAWAL_STATUS_LABEL[st] ?? fText(st)} tone={st === 'completed' ? 'success' : st === 'failed' || st === 'rejected' || st === 'cancelled' ? 'danger' : 'warning'} />}
                />
              );
            })}
          </SectionCard>
          <Pager total={Number(q.data.total_count ?? 0)} limit={LIMIT} offset={offset} onChange={setOffset} />
          {q.data.note ? <AppText variant="small" color={colors.textSecondary}>{fText(q.data.note)}</AppText> : null}
        </>
      ) : null}
    </View>
  );
}

function RefundsView({ state }: { state: FinanceTabProps['state'] }) {
  const [offset, setOffset] = useState(0);
  const key = JSON.stringify([state, offset]);
  const q = useAdminQuery(
    useCallback(
      () => fcRpc<Rec>('finance_refunds', { ...rpcRange(state), p_limit: LIMIT, p_offset: offset }),
      [key],
    ),
  );
  const rows = (q.data?.rows ?? []) as Rec[];
  const totals = (q.data?.totals ?? {}) as Rec;
  const ps = (q.data?.payments_summary ?? {}) as Rec;

  return (
    <View style={{ gap: spacing.md }}>
      <InfoBanner>
        Ödeme sağlayıcısı kayıtlarındaki gerçek iadeler; başarılı, başarısız, bekleyen ve iade edilmiş ödemelerin özeti. İadeler brüt gelirden düşülür (B bileşeni) ve ayrı hareket olarak izlenir.
      </InfoBanner>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
        <RefreshPill onPress={q.reload} loading={q.loading} />
      </View>
      {q.loading && !q.data ? <LoadingBlock label="Ödeme ve iade kayıtları yükleniyor…" /> : null}
      {q.error && !q.data ? <ErrorBlock message={q.error} onRetry={q.reload} /> : null}
      {q.data ? (
        <>
          <StatGrid>
            <StatTile label="İade sayısı / tutarı" value={`${fNum(totals.refund_count)} / ${fMin(totals.refunds_minor)}`} hint={`Tam ${fNum(totals.full_refund_count)} · kısmi ${fNum(totals.partial_refund_count)} · iade edilen ödeme ${fNum(totals.refunded_payments_count)}`} tone={Number(totals.refunds_minor) > 0 ? 'danger' : 'default'} />
            <StatTile label="Başarılı ödemeler" value={fMin(ps.paid_minor)} hint={`${fNum(ps.paid_count)} ödeme`} tone="accent" />
            <StatTile label="Başarısız ödemeler" value={fMin(ps.failed_minor)} hint={`${fNum(ps.failed_count)} işlem`} />
            <StatTile label="Bekleyen ödemeler" value={fMin(ps.pending_minor)} hint={`${fNum(ps.pending_count)} işlem`} />
            <StatTile label="İade edilmiş ödemeler" value={fMin(ps.refunded_payment_minor)} hint={`${fNum(ps.refunded_payment_count)} ödeme`} />
          </StatGrid>

          <SectionTitle>Ödeme ve iade kayıtları</SectionTitle>
          <SectionCard>
            {rows.length === 0 ? <EmptyBlock title="İade kaydı bulunamadı" /> : null}
            {rows.map((r) => {
              const cur = fText(r.currency ?? 'USD');
              return (
                <ListRow
                  key={String(r.refund_id)}
                  title={`@${fText(r.username)} · ${fText(r.package_name)} (${fText(r.package_code)})`}
                  subtitle={`İade: ${fDate(r.refunded_at)} · ${fText(r.provider)} / ${fText(r.platform)} · ${fText(r.payment_status)}\nÖdeme: ${fMin(r.payment_amount_minor, cur)} · İade türü: ${r.refund_type === 'full' ? 'Tam iade' : r.refund_type === 'partial' ? 'Kısmi iade' : fText(r.refund_type)} · Sağlayıcı iade: ${String(r.provider_refund_id ?? '—').slice(0, 20)}\nKesinti: ${r.fee_minor === null || r.fee_minor === undefined ? 'Eksik maliyet' : fMin(r.fee_minor, cur)} · ${fText(r.country_code)}`}
                  right={fMin(r.refund_amount_minor, cur)}
                  rightSub="İade tutarı"
                />
              );
            })}
          </SectionCard>
          <Pager total={Number(q.data.total_count ?? 0)} limit={LIMIT} offset={offset} onChange={setOffset} />
          {q.data.note ? <AppText variant="small" color={colors.textSecondary}>{fText(q.data.note)}</AppText> : null}
        </>
      ) : null}
    </View>
  );
}

function ReconciliationView({ state }: { state: FinanceTabProps['state'] }) {
  const key = JSON.stringify([state]);
  const q = useAdminQuery(
    useCallback(
      () =>
        fcRpc<Rec>('finance_reconciliation', {
          p_from: state.from,
          p_to: state.to,
          p_timezone: state.timezone,
          p_filters: buildFilters(state, { hour_from: hourValue(state.hourFrom), hour_to: hourValue(state.hourTo) }),
        }),
      [key],
    ),
  );

  if (q.loading && !q.data) return <LoadingBlock label="Mutabakat hesaplanıyor…" />;
  if (q.error && !q.data) return <ErrorBlock message={q.error} onRetry={q.reload} />;
  if (!q.data) return null;

  const data = q.data;
  const counts = (data.counts ?? {}) as Rec;
  const provider = (data.provider_summary ?? []) as Rec[];
  const missing = (data.missing_coin_credits ?? []) as Rec[];
  const mismatch = (data.mismatched_coin_credits ?? []) as Rec[];
  const orphan = (data.orphan_credits ?? []) as Rec[];
  const refundIssues = (data.refund_issues ?? []) as Rec[];
  const failedWithCredit = (data.failed_with_credit ?? []) as Rec[];
  const isClean =
    counts.is_clean === true ||
    (Number(counts.missing_coin_credits ?? 0) === 0 &&
      Number(counts.mismatched_coin_credits ?? 0) === 0 &&
      Number(counts.orphan_credits ?? 0) === 0 &&
      Number(counts.refund_issues ?? 0) === 0 &&
      Number(counts.failed_with_credit ?? 0) === 0);

  return (
    <View style={{ gap: spacing.md }}>
      <InfoBanner tone={isClean ? 'info' : 'warning'}>
        {isClean ? 'Mutabakat temiz. ' : 'Mutabakat sorunları bulundu. '}
        Sağlayıcı ödeme kayıtları ile SigoChat iç kayıtları (ödeme durumu, coin yüklemesi, iade, kesinti) karşılaştırılır. {fText(data.note)}
      </InfoBanner>
      <StatGrid>
        <StatTile label="Sağlayıcı grubu" value={fNum(counts.provider_groups)} tone="accent" />
        <StatTile label="Coin yüklenmemiş ödeme" value={fNum(counts.missing_coin_credits)} tone={Number(counts.missing_coin_credits) > 0 ? 'danger' : 'default'} />
        <StatTile label="Tutarsız coin yüklemesi" value={fNum(counts.mismatched_coin_credits)} tone={Number(counts.mismatched_coin_credits) > 0 ? 'danger' : 'default'} />
        <StatTile label="Sahipsiz yükleme" value={fNum(counts.orphan_credits)} tone={Number(counts.orphan_credits) > 0 ? 'danger' : 'default'} />
        <StatTile label="İade sorunu" value={fNum(counts.refund_issues)} tone={Number(counts.refund_issues) > 0 ? 'danger' : 'default'} />
        <StatTile label="Başarısız ama coin yüklü" value={fNum(counts.failed_with_credit)} tone={Number(counts.failed_with_credit) > 0 ? 'danger' : 'default'} />
      </StatGrid>

      <SectionTitle>Sağlayıcı özeti</SectionTitle>
      <SectionCard>
        {provider.length === 0 ? <EmptyBlock title="Sağlayıcı kaydı yok" /> : null}
        {provider.map((r, i) => {
          const cur = fText(r.currency ?? 'USD');
          return (
            <ListRow
              key={`${fText(r.provider)}-${fText(r.platform)}-${cur}-${i}`}
              title={`${fText(r.provider)} · ${fText(r.platform)} · ${cur}`}
              subtitle={`Başarılı: ${fNum(r.paid_count)} (${fMin(r.paid_gross_minor, cur)}) · Başarısız/bekleyen: ${fNum(r.failed_count)} / ${fNum(r.pending_count)}\nİade: ${fNum(r.refunded_payment_count)} ödeme / ${fNum(r.refund_count)} iade (${fMin(r.refunds_minor, cur)})\nCoin beklenen/yüklenen: ${fNum(r.expected_coins)} / ${fNum(r.credited_coins)}\nKesinti gerçek/tahmini: ${fMin(r.fees_known_minor, cur)} / ${fMin(r.fees_estimated_minor, cur)} · eksik ${fNum(r.fees_missing_count)}`}
              right={<TonePill label={r.reconciled ? 'Temiz' : 'Sorunlu'} tone={r.reconciled ? 'success' : 'danger'} />}
            />
          );
        })}
      </SectionCard>

      {missing.length > 0 ? (
        <>
          <SectionTitle>Ödeme başarılı, coin yüklenmemiş ({missing.length})</SectionTitle>
          <SectionCard>
            {missing.map((r) => (
              <ListRow
                key={String(r.payment_id)}
                title={`@${fText(r.username)} · ${fText(r.provider)} / ${fText(r.platform)}`}
                subtitle={`${fDate(r.paid_at)} · beklenen/yüklenen coin: ${fNum(r.total_coins)} / ${fNum(r.credited_coins)} · sağlayıcı: ${String(r.provider_payment_id ?? '—')}`}
                right={fMin(r.amount_minor, fText(r.currency ?? 'USD'))}
              />
            ))}
          </SectionCard>
        </>
      ) : null}

      {mismatch.length > 0 ? (
        <>
          <SectionTitle>Tutarsız coin yüklemesi ({mismatch.length})</SectionTitle>
          <SectionCard>
            {mismatch.map((r) => (
              <ListRow
                key={String(r.payment_id)}
                title={`@${fText(r.username)}`}
                subtitle={`${fDate(r.paid_at)} · beklenen ${fNum(r.total_coins)} · yüklenen ${fNum(r.credited_coins)} · fark ${fNum(r.coin_diff)}`}
                right={fMin(r.amount_minor, fText(r.currency ?? 'USD'))}
              />
            ))}
          </SectionCard>
        </>
      ) : null}

      {orphan.length > 0 ? (
        <>
          <SectionTitle>Sahipsiz coin yüklemeleri ({orphan.length})</SectionTitle>
          <SectionCard>
            {orphan.map((r) => (
              <ListRow
                key={String(r.ledger_id)}
                title={`@${fText(r.username)} · ${fText(r.entry_type)}`}
                subtitle={`${fDate(r.created_at)} · ödeme durumu: ${fText(r.payment_status)} · idempotency: ${fText(r.idempotency_key)}`}
                right={fCoins(r.delta)}
              />
            ))}
          </SectionCard>
        </>
      ) : null}

      {refundIssues.length > 0 ? (
        <>
          <SectionTitle>İade sorunları ({refundIssues.length})</SectionTitle>
          <SectionCard>
            {refundIssues.map((r, i) => (
              <ListRow
                key={`${fText(r.refund_id)}-${i}`}
                title={`@${fText(r.username)} · ${fText(r.issue_type)}`}
                subtitle={`${fDate(r.created_at)} · ödeme durumu: ${fText(r.payment_status)} · sağlayıcı iade: ${fText(r.provider_refund_id)}`}
                right={fMin(r.amount_minor, fText(r.currency ?? 'USD'))}
              />
            ))}
          </SectionCard>
        </>
      ) : null}

      {failedWithCredit.length > 0 ? (
        <>
          <SectionTitle>Başarısız ödeme ama coin yüklenmiş ({failedWithCredit.length})</SectionTitle>
          <SectionCard>
            {failedWithCredit.map((r) => (
              <ListRow
                key={String(r.payment_id)}
                title={`@${fText(r.username)} · ${fText(r.status)}`}
                subtitle={`${fDate(r.created_at)} · yüklenen coin: ${fNum(r.credited_coins)} · hata kodu: ${fText(r.failure_code)}`}
                right={fMin(r.amount_minor, fText(r.currency ?? 'USD'))}
              />
            ))}
          </SectionCard>
        </>
      ) : null}
    </View>
  );
}

function FeesView() {
  const { has, isSuper } = useAdmin();
  const canManage = isSuper || has('finance.center.manage');
  const q = useAdminQuery(useCallback(() => fcRpc<Rec>('finance_list_fee_schedules'), []));
  const [provider, setProvider] = useState('apple');
  const [platform, setPlatform] = useState('ios');
  const [currency, setCurrency] = useState('USD');
  const [feeBps, setFeeBps] = useState('');
  const [fixedFee, setFixedFee] = useState('');
  const [active, setActive] = useState('true');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [payId, setPayId] = useState('');
  const [feeMajor, setFeeMajor] = useState('');
  const [feeNote, setFeeNote] = useState('');
  const [recMsg, setRecMsg] = useState<string | null>(null);
  const [recErr, setRecErr] = useState<string | null>(null);
  const [recBusy, setRecBusy] = useState(false);

  if (q.loading && !q.data) return <LoadingBlock label="Ücret kayıtları yükleniyor…" />;
  if (q.error && !q.data) return <ErrorBlock message={q.error} onRetry={q.reload} />;
  if (!q.data) return null;

  const schedules = (q.data.fee_schedules ?? []) as Rec[];
  const entries = (q.data.recent_entries ?? []) as Rec[];

  const saveSchedule = async () => {
    setErr(null);
    setMsg(null);
    const bps = Number(feeBps.replace(',', '.'));
    if (!provider.trim() || !platform.trim() || !currency.trim()) {
      setErr('Sağlayıcı, platform ve para birimi zorunludur.');
      return;
    }
    if (!Number.isFinite(bps) || bps < 0 || bps > 10000) {
      setErr('Geçerli bir komisyon oranı (bps, 0–10000) girin.');
      return;
    }
    const fixedMinor = Math.round(Number((fixedFee || '0').replace(',', '.')) * 100);
    if (!Number.isFinite(fixedMinor) || fixedMinor < 0) {
      setErr('Geçerli bir sabit kesinti tutarı girin.');
      return;
    }
    setBusy(true);
    try {
      await fcRpc('finance_save_fee_schedule', {
        p_provider: provider.trim(),
        p_platform: platform.trim(),
        p_currency: currency.trim().toUpperCase(),
        p_fee_bps: Math.round(bps),
        p_fixed_fee_minor: fixedMinor,
        p_active: active === 'true',
        p_note: note.trim() || null,
      });
      setMsg('Ücret şeması kaydedildi.');
      setFeeBps('');
      setFixedFee('');
      setNote('');
      q.reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const removeSchedule = (id: string) => {
    Alert.alert('Ücret şeması silinsin mi?', 'Geçmiş ücret kayıtları korunur.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          setErr(null);
          setMsg(null);
          try {
            await fcRpc('finance_delete_fee_schedule', { p_id: id });
            setMsg('Ücret şeması silindi.');
            q.reload();
          } catch (e) {
            setErr(e instanceof Error ? e.message : String(e));
          }
        },
      },
    ]);
  };

  const recordFee = async () => {
    setRecErr(null);
    setRecMsg(null);
    if (!payId.trim()) {
      setRecErr('Ödeme ID (UUID) zorunludur.');
      return;
    }
    const minor = Math.round(Number(feeMajor.replace(',', '.')) * 100);
    if (!Number.isFinite(minor) || minor < 0 || minor > 1000000000) {
      setRecErr('Geçerli bir kesinti tutarı girin (ör. 1.25).');
      return;
    }
    setRecBusy(true);
    try {
      await fcRpc('finance_record_payment_fee', {
        p_payment_id: payId.trim(),
        p_fee_minor: minor,
        p_note: feeNote.trim() || null,
      });
      setRecMsg('Gerçek ödeme kesintisi kaydedildi.');
      setPayId('');
      setFeeMajor('');
      setFeeNote('');
      q.reload();
    } catch (e) {
      setRecErr(e instanceof Error ? e.message : String(e));
    } finally {
      setRecBusy(false);
    }
  };

  return (
    <View style={{ gap: spacing.md }}>
      <InfoBanner>
        Gerçek kesinti kayıtları (payment_fee_entries) değiştirilemez/silinemez; yalnızca yeni kayıt eklenir. Şema tanımları eksik ödemeler için tahmini kesinti hesaplanmasında kullanılır. {fText(q.data.note)}
      </InfoBanner>
      {!canManage ? (
        <InfoBanner tone="warning">
          Ücret şeması ve gerçek kesinti kaydı eklemek/silmek için finance.center.manage yetkisi gerekir.
        </InfoBanner>
      ) : null}
      {msg ? <InfoBanner>{msg}</InfoBanner> : null}
      {err ? <InfoBanner tone="danger">{err}</InfoBanner> : null}
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
        <RefreshPill onPress={q.reload} loading={q.loading} />
      </View>

      {canManage ? (
        <>
          <SectionTitle>Ücret şeması ekle / güncelle</SectionTitle>
          <SectionCard subtitle="Gerçek ödeme kesintisi bilinmiyorsa sağlayıcı/platform/para birimi için geçerli oran ve sabit kesinti tanımlanır; net tutarlar bu şemayla tahmin edilir.">
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <FieldInput label="Sağlayıcı" value={provider} onChangeText={setProvider} placeholder="apple / google / stripe" />
              </View>
              <View style={{ flex: 1 }}>
                <FieldInput label="Para birimi" value={currency} onChangeText={setCurrency} placeholder="USD" />
              </View>
            </View>
            <AppText variant="small" color={colors.textSecondary}>Platform</AppText>
            <ChipBar
              options={[
                { value: 'ios', label: 'iOS' },
                { value: 'android', label: 'Android' },
                { value: 'web', label: 'Web' },
              ]}
              value={platform}
              onChange={setPlatform}
            />
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <FieldInput label="Oran (bps, ör. 250 = %2.5)" value={feeBps} onChangeText={setFeeBps} placeholder="0" keyboardType="numeric" />
              </View>
              <View style={{ flex: 1 }}>
                <FieldInput label="Sabit kesinti (ana birim)" value={fixedFee} onChangeText={setFixedFee} placeholder="0.00" keyboardType="decimal-pad" />
              </View>
            </View>
            <AppText variant="small" color={colors.textSecondary}>Durum</AppText>
            <ChipBar
              options={[
                { value: 'true', label: 'Aktif' },
                { value: 'false', label: 'Pasif' },
              ]}
              value={active}
              onChange={setActive}
            />
            <FieldInput label="Not" value={note} onChangeText={setNote} placeholder="ör. App Store komisyon oranı" />
            <Button label="Şemayı kaydet" onPress={saveSchedule} loading={busy} />
          </SectionCard>

          <SectionTitle>Gerçek ödeme kesintisi kaydet</SectionTitle>
          <SectionCard subtitle="Sağlayıcı ekstresindeki gerçek kesinti tutarını ödeme bazında kaydeder. Kayıt değiştirilemez; yalnızca eksik olan ödemeler için eklenebilir.">
            <FieldInput label="Ödeme ID (UUID)" value={payId} onChangeText={setPayId} placeholder="uuid" />
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <FieldInput label="Kesinti tutarı (ana birim)" value={feeMajor} onChangeText={setFeeMajor} placeholder="ör. 0.85" keyboardType="decimal-pad" />
              </View>
              <View style={{ flex: 1 }}>
                <FieldInput label="Not" value={feeNote} onChangeText={setFeeNote} placeholder="opsiyonel" />
              </View>
            </View>
            {recMsg ? <InfoBanner>{recMsg}</InfoBanner> : null}
            {recErr ? <InfoBanner tone="danger">{recErr}</InfoBanner> : null}
            <Button label="Gerçek kesintiyi kaydet" onPress={recordFee} loading={recBusy} />
          </SectionCard>
        </>
      ) : null}

      <SectionTitle>Tanımlı ücret şemaları</SectionTitle>
      <SectionCard>
        {schedules.length === 0 ? <EmptyBlock title="Ücret şeması yok" hint="Şema tanımlandığında net gelir tahmini hesaplanır; gerçek kesinti kaydı yoksa sonuç kesinleşmiş sayılmaz." /> : null}
        {schedules.map((r) => {
          const cur = fText(r.currency ?? 'USD');
          return (
            <View key={String(r.id)} style={{ gap: spacing.xs }}>
              <ListRow
                title={`${fText(r.provider)} · ${fText(r.platform)} · ${cur}`}
                subtitle={`Oran: ${fNum(r.fee_bps)} bps · Sabit: ${fMin(r.fixed_fee_minor, cur)} · Not: ${fText(r.note)} · Güncelleme: ${fDate(r.updated_at)}`}
                right={<TonePill label={r.active ? 'Aktif' : 'Pasif'} tone={r.active ? 'success' : 'neutral'} />}
              />
              {canManage ? (
                <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
                  <Button label="Şemayı sil" variant="danger" onPress={() => removeSchedule(String(r.id))} style={{ height: 36, paddingHorizontal: spacing.md }} />
                </View>
              ) : null}
            </View>
          );
        })}
      </SectionCard>

      <SectionTitle>Son ücret kayıtları ({entries.length})</SectionTitle>
      <SectionCard>
        {entries.length === 0 ? <EmptyBlock title="Ücret kaydı yok" /> : null}
        {entries.map((r) => {
          const cur = fText(r.currency ?? 'USD');
          return (
            <ListRow
              key={String(r.id)}
              title={`@${fText(r.username)} · ${fText(r.provider)} / ${fText(r.platform)}`}
              subtitle={`${fDate(r.created_at)} · ödeme tutarı: ${fMin(r.payment_amount_minor, fText(r.payment_currency ?? cur))} · ödeme: ${String(r.payment_id ?? '').slice(0, 8)}… · ${fText(r.payment_status)} · kaynak: ${r.source === 'actual' ? 'Gerçek' : fText(r.source)} · not: ${fText(r.note)}`}
              right={fMin(r.fee_minor, cur)}
            />
          );
        })}
      </SectionCard>
    </View>
  );
}

function AnomaliesView({ state }: { state: FinanceTabProps['state'] }) {
  const key = JSON.stringify([state]);
  const q = useAdminQuery(
    useCallback(
      () =>
        fcRpc<Rec>('finance_anomalies', {
          p_from: state.from,
          p_to: state.to,
          p_timezone: state.timezone,
          p_filters: buildFilters(state, { hour_from: hourValue(state.hourFrom), hour_to: hourValue(state.hourTo) }),
          p_limit: 100,
        }),
      [key],
    ),
  );

  if (q.loading && !q.data) return <LoadingBlock label="Anomali taraması yapılıyor…" />;
  if (q.error && !q.data) return <ErrorBlock message={q.error} onRetry={q.reload} />;
  if (!q.data) return null;

  const alerts = (q.data.alerts ?? []) as Rec[];
  const settings = (q.data.settings ?? {}) as Rec;
  const definitions = (q.data.definitions ?? {}) as Record<string, string>;

  return (
    <View style={{ gap: spacing.md }}>
      <InfoBanner>
        Büyük ödeme, başarısız ödeme artışı, gelir düşüşü, iade artışı, şüpheli coin hareketi, anormal işlem hızı, görüşme–coin tutarsızlığı, ödeme başarılı ama coin yüklenmemiş ve görüşme kaydı olmadan harcama gibi durumlar gerçek kayıtlardan türetilir.
        {q.data.alert_count !== undefined ? ` Seçilen aralıkta ${fNum(q.data.alert_count)} uyarı bulundu.` : ''}
      </InfoBanner>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
        <RefreshPill onPress={q.reload} loading={q.loading} />
      </View>
      <StatGrid>
        <StatTile label="Uyarı sayısı" value={fNum(q.data.alert_count)} tone={Number(q.data.alert_count) > 0 ? 'danger' : 'success'} />
        <StatTile label="Büyük ödeme eşiği" value={fMin(settings.large_payment_minor)} />
        <StatTile label="Başarısız ödeme eşiği" value={`${fNum(settings.failed_payment_count_threshold)} / ${fNum(settings.failed_payment_window_minutes)} dk`} />
        <StatTile label="Gelir düşüşü eşiği" value={`%${fNum(settings.revenue_drop_pct)}`} />
        <StatTile label="İade artışı eşiği" value={`${fMin(settings.refund_spike_minor)} veya ${fNum(settings.refund_spike_count)} adet`} />
        <StatTile label="Coin hızı eşiği" value={`${fNum(settings.velocity_count)} hareket / ${fNum(settings.velocity_window_minutes)} dk`} hint={`Büyük coin hareketi: ${fNum(settings.large_coin_delta)}`} />
      </StatGrid>

      <SectionTitle>Uyarı listesi</SectionTitle>
      <SectionCard>
        {alerts.length === 0 ? <EmptyBlock title="Anomali uyarısı yok" hint="Seçilen dönemde eşikleri aşan finansal anomali tespit edilmedi." /> : null}
        {alerts.map((r, i) => (
          <ListRow
            key={`${fText(r.alert_type)}-${fText(r.ref_id)}-${i}`}
            title={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <TonePill label={r.severity === 'critical' ? 'Kritik' : r.severity === 'warning' ? 'Uyarı' : fText(r.severity)} tone={r.severity === 'critical' ? 'danger' : 'warning'} />
                <AppText variant="caption" style={{ fontWeight: '600' }}>{ALERT_LABEL[String(r.alert_type)] ?? fText(r.alert_type)}</AppText>
              </View>
            }
            subtitle={`${fDate(r.occurred_at)} · ${fText(r.message)}${r.username ? ` · @${fText(r.username)}` : ''}${r.ref_id ? ` · ${fText(r.ref_type)}: ${String(r.ref_id).slice(0, 12)}…` : ''}`}
            right={r.amount_minor !== null && r.amount_minor !== undefined ? fMin(r.amount_minor, fText(r.currency ?? 'USD')) : r.coin_amount !== null && r.coin_amount !== undefined ? `${fNum(r.coin_amount)} coin` : '—'}
          />
        ))}
      </SectionCard>

      <SectionCard title="Anomali eşikleri" subtitle="Eşikler yalnızca yetkili yönetici tarafından web panelinden değiştirilebilir.">
        <KeyValueList
          rows={[
            { label: 'Büyük ödeme eşiği', value: fMin(settings.large_payment_minor) },
            { label: 'Başarısız ödeme sayısı / pencere', value: `${fNum(settings.failed_payment_count_threshold)} / ${fNum(settings.failed_payment_window_minutes)} dk` },
            { label: 'Gelir düşüşü', value: `%${fNum(settings.revenue_drop_pct)}` },
            { label: 'İade artışı tutar / adet', value: `${fMin(settings.refund_spike_minor)} / ${fNum(settings.refund_spike_count)}` },
            { label: 'Büyük coin hareketi', value: fNum(settings.large_coin_delta) },
            { label: 'Hızlı işlem adet / pencere', value: `${fNum(settings.velocity_count)} / ${fNum(settings.velocity_window_minutes)} dk` },
          ]}
        />
      </SectionCard>

      {Object.keys(definitions).length > 0 ? (
        <SectionCard title="Tanımlar">
          {Object.entries(definitions).map(([k, v]) => (
            <AppText key={k} variant="small" color={colors.textSecondary}>
              {ALERT_LABEL[k] ?? k}: {v}
            </AppText>
          ))}
        </SectionCard>
      ) : null}
    </View>
  );
}
