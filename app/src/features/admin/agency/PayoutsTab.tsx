import { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { adminRpc, adminErrorMessage } from '../api';
import { fmtDateTime } from '../format';
import { useAdminQuery } from '../hooks';
import {
  ActionPill,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  Pager,
  StatusBadge,
} from '../ui';
import { PAYOUT_STATUS, statusMeta } from './labels';
import { ActionSheet, Field, RowCard, TextBox, money } from './common';
import type { AgencyPayoutRow, Paged } from './types';

const LIMIT = 30;

type PayoutAction = 'review' | 'approve' | 'processing' | 'paid' | 'reject' | 'fail';

const ACTION_TITLE: Record<PayoutAction, string> = {
  review: 'İncelemeye al',
  approve: 'Ödemeyi onayla',
  processing: 'İşleme al',
  paid: 'Ödendi olarak işaretle',
  reject: 'Ödemeyi reddet',
  fail: 'Ödemeyi başarısız işaretle',
};

export function PayoutsTab() {
  const [status, setStatus] = useState('open');
  const [offset, setOffset] = useState(0);
  const [action, setAction] = useState<{ row: AgencyPayoutRow; kind: PayoutAction } | null>(null);
  const [reason, setReason] = useState('');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(
    () =>
      adminRpc<Paged<AgencyPayoutRow>>('admin_agency_payouts', {
        p_status: status,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [status, offset]
  );
  const query = useAdminQuery(load);

  const statusOptions = useMemo(
    () => [
      { value: 'open', label: 'Açık' },
      { value: 'all', label: 'Tümü' },
      ...Object.entries(PAYOUT_STATUS).map(([value, meta]) => ({ value, label: meta.label })),
    ],
    []
  );

  const needsReason = action?.kind === 'reject' || action?.kind === 'fail';

  const openAction = (row: AgencyPayoutRow, kind: PayoutAction) => {
    setAction({ row, kind });
    setReason('');
    setReference('');
    setError(null);
    setNotice(null);
  };

  const apply = async () => {
    if (!action) return;
    if (action.kind === 'paid' && reference.trim().length < 3) {
      setError('Ödendi olarak işaretlemek için sağlayıcı/transfer referansı zorunludur.');
      return;
    }
    if ((action.kind === 'reject' || action.kind === 'fail') && reason.trim().length < 3) {
      setError('Reddetme ve başarısızlık için gerekçe zorunludur.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_agency_payout_action', {
        p_payout_id: action.row.id,
        p_action: action.kind,
        p_reason: reason.trim() || null,
        p_reference: reference.trim() || null,
      });
      setNotice('Ödeme talebi güncellendi.');
      setAction(null);
      setReason('');
      setReference('');
      query.reload();
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const actionsFor = (row: AgencyPayoutRow) => {
    const pills = [];
    if (row.payout_status === 'requested') {
      pills.push(
        <ActionPill key="review" label="İncelemeye al" icon="search" onPress={() => openAction(row, 'review')} />
      );
    }
    if (row.payout_status === 'under_review') {
      pills.push(
        <ActionPill key="approve" label="Onayla" icon="checkmark" onPress={() => openAction(row, 'approve')} />
      );
    }
    if (row.payout_status === 'approved') {
      pills.push(
        <ActionPill key="processing" label="İşleme al" icon="sync" onPress={() => openAction(row, 'processing')} />
      );
    }
    if (row.payout_status === 'processing') {
      pills.push(
        <ActionPill key="paid" label="Ödendi işaretle" icon="cash" onPress={() => openAction(row, 'paid')} />
      );
    }
    if (!['paid', 'rejected', 'failed', 'cancelled'].includes(row.payout_status)) {
      pills.push(
        <ActionPill
          key="reject"
          label="Reddet"
          icon="close-circle"
          tone="danger"
          onPress={() => openAction(row, 'reject')}
        />
      );
      pills.push(
        <ActionPill
          key="fail"
          label="Başarısız"
          icon="alert-circle"
          tone="neutral"
          onPress={() => openAction(row, 'fail')}
        />
      );
    }
    return pills;
  };

  return (
    <>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
        {notice ? (
          <View style={{ backgroundColor: colors.successSoft, borderRadius: radius.md, padding: spacing.md }}>
            <AppText variant="small" color={colors.success}>
              {notice}
            </AppText>
          </View>
        ) : null}
        <ChipBar
          options={statusOptions}
          value={status}
          style={{ flexGrow: 0 }}
          onChange={(value) => {
            setStatus(value);
            setOffset(0);
          }}
        />
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.data.rows.length === 0 ? (
          <EmptyBlock title="Ödeme talebi yok" hint="Bu durumda açık talep bulunmuyor." />
        ) : null}
        {query.data?.rows.map((row) => {
          const meta = statusMeta(PAYOUT_STATUS, row.payout_status);
          return (
            <RowCard
              key={row.id}
              title={`${row.agency_name} · ${money(row.amount_minor, row.currency_code)}`}
              subtitle={`${row.payout_method} · ${row.account_holder_name} · ${row.country_code} · ${fmtDateTime(
                row.requested_at
              )}${row.payout_reference ? ` · Ref ${row.payout_reference}` : ''}`}
              right={<StatusBadge label={meta.label} tone={meta.tone} />}
              footer={
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>{actionsFor(row)}</View>
              }
            />
          );
        })}
        {query.data ? (
          <Pager total={query.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
        ) : null}
        {query.error && query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      </ScrollView>

      <ActionSheet
        visible={action !== null}
        title={action ? ACTION_TITLE[action.kind] : ''}
        subtitle={action ? `${action.row.agency_name} · ${money(action.row.amount_minor, action.row.currency_code)}` : undefined}
        description={
          action?.kind === 'paid'
            ? 'Yalnızca sağlayıcı veya doğrulanmış manuel transfer referansı girdiğinizde kayıt ödendi olur. Referanssız işlem sunucu tarafından reddedilir.'
            : 'Ödeme durumu denetim kaydına yazılır; butona basmak tek başına transfer yapmaz.'
        }
        confirmLabel={action?.kind === 'paid' ? 'Ödendi işaretle' : 'Uygula'}
        danger={action?.kind === 'reject' || action?.kind === 'fail'}
        busy={busy}
        error={error}
        showReason={Boolean(needsReason)}
        reasonRequired={Boolean(needsReason)}
        reason={reason}
        onChangeReason={setReason}
        onCancel={() => {
          if (!busy) {
            setAction(null);
            setReason('');
            setReference('');
            setError(null);
          }
        }}
        onConfirm={() => void apply()}
      >
        {action?.kind === 'paid' ? (
          <Field label="Sağlayıcı / transfer referansı" hint="Zorunlu; örn. TRX-2026-000123">
            <TextBox
              value={reference}
              onChangeText={setReference}
              placeholder="TRX-2026-000123"
              autoCapitalize="characters"
            />
          </Field>
        ) : null}
      </ActionSheet>
    </>
  );
}
