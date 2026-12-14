import { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { adminRpc, adminErrorMessage } from '../api';
import { fmtDateTime, fmtPercentBps } from '../format';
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
import { COMMISSION_TYPE, LEDGER_STATUS, statusMeta } from './labels';
import { ActionSheet, RowCard, money } from './common';
import type { AgencyLedgerRow, Paged } from './types';

const LIMIT = 30;

type LedgerAction = 'approve' | 'release' | 'hold' | 'reject' | 'reverse';

const ACTION_TITLE: Record<LedgerAction, string> = {
  approve: 'Komisyonu onayla',
  release: 'Komisyonu serbest bırak',
  hold: 'Komisyonu beklet',
  reject: 'Komisyonu reddet',
  reverse: 'Ters kayıt oluştur',
};

export function LedgerTab() {
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [offset, setOffset] = useState(0);
  const [action, setAction] = useState<{ row: AgencyLedgerRow; kind: LedgerAction } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(
    () =>
      adminRpc<Paged<AgencyLedgerRow>>('admin_agency_ledger', {
        p_agency_id: null,
        p_status: status || null,
        p_type: type || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [status, type, offset]
  );
  const query = useAdminQuery(load);

  const statusOptions = useMemo(
    () => [
      { value: '', label: 'Tüm durumlar' },
      ...Object.entries(LEDGER_STATUS).map(([value, meta]) => ({ value, label: meta.label })),
    ],
    []
  );
  const typeOptions = useMemo(
    () => [
      { value: '', label: 'Tüm türler' },
      ...Object.entries(COMMISSION_TYPE).map(([value, label]) => ({ value, label })),
    ],
    []
  );

  const needsReason = action !== null && action.kind !== 'approve' && action.kind !== 'release';

  const openAction = (row: AgencyLedgerRow, kind: LedgerAction) => {
    setAction({ row, kind });
    setReason('');
    setError(null);
    setNotice(null);
  };

  const apply = async () => {
    if (!action) return;
    if (needsReason && reason.trim().length < 3) {
      setError('Bu işlem için gerekçe zorunludur (en az 3 karakter).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_set_ledger_status', {
        p_id: action.row.id,
        p_action: action.kind,
        p_reason: reason.trim() || null,
      });
      setNotice(
        action.kind === 'reverse'
          ? 'Ters kayıt oluşturuldu; orijinal satır geçmişte korunuyor.'
          : 'Komisyon durumu güncellendi ve cüzdan yeniden hesaplandı.'
      );
      setAction(null);
      setReason('');
      query.reload();
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const actionsFor = (row: AgencyLedgerRow) => {
    const pills = [];
    if (row.ledger_status === 'pending') {
      pills.push(
        <ActionPill key="approve" label="Onayla" icon="checkmark" onPress={() => openAction(row, 'approve')} />
      );
    }
    if (row.ledger_status === 'approved') {
      pills.push(
        <ActionPill key="release" label="Serbest bırak" icon="arrow-up-circle" onPress={() => openAction(row, 'release')} />
      );
    }
    if (['pending', 'approved', 'available'].includes(row.ledger_status)) {
      pills.push(
        <ActionPill
          key="hold"
          label="Beklet"
          icon="pause-circle"
          tone="neutral"
          onPress={() => openAction(row, 'hold')}
        />
      );
    }
    if (['pending', 'approved', 'on_hold'].includes(row.ledger_status)) {
      pills.push(
        <ActionPill
          key="reject"
          label="Reddet"
          icon="close-circle"
          tone="danger"
          onPress={() => openAction(row, 'reject')}
        />
      );
    }
    if (['pending', 'approved', 'available', 'on_hold'].includes(row.ledger_status)) {
      pills.push(
        <ActionPill
          key="reverse"
          label="Ters kayıt"
          icon="swap-horizontal"
          tone="neutral"
          onPress={() => openAction(row, 'reverse')}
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
        <ChipBar
          options={typeOptions}
          value={type}
          style={{ flexGrow: 0 }}
          onChange={(value) => {
            setType(value);
            setOffset(0);
          }}
        />
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.data.rows.length === 0 ? (
          <EmptyBlock title="Kayıt yok" hint="Bu filtrelerle eşleşen komisyon yok." />
        ) : null}
        {query.data?.rows.map((row) => {
          const meta = statusMeta(LEDGER_STATUS, row.ledger_status);
          return (
            <RowCard
              key={row.id}
              title={row.agency_name}
              subtitle={`${row.commission_type} · ${COMMISSION_TYPE[row.commission_type] ?? row.source_type} · Matrah ${money(
                row.eligible_base_minor,
                row.currency_code
              )} · ${fmtPercentBps(row.commission_rate_bps)}`}
              right={<StatusBadge label={meta.label} tone={meta.tone} />}
              footer={
                <View style={{ gap: spacing.xs }}>
                  <AppText variant="small" color={colors.textSecondary}>
                    {money(row.commission_amount_minor, row.currency_code)} · {fmtDateTime(row.created_at)}
                    {row.creator_username ? ` · Üretici @${row.creator_username}` : ''}
                    {row.representative_username ? ` · Temsilci @${row.representative_username}` : ''}
                  </AppText>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>{actionsFor(row)}</View>
                </View>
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
        subtitle={action ? `${action.row.agency_name} · ${money(action.row.commission_amount_minor, action.row.currency_code)}` : undefined}
        description={
          action?.kind === 'reverse'
            ? 'Orijinal kayıt silinmez; negatif tutarlı yeni bir kayıt oluşturulur ve cüzdan yeniden hesaplanır.'
            : 'Durum değişikliği denetim kaydına yazılır ve ajans cüzdanı yeniden hesaplanır. Eski kayıtlar değiştirilmez.'
        }
        confirmLabel="Uygula"
        danger={action?.kind === 'reject' || action?.kind === 'reverse'}
        busy={busy}
        error={error}
        showReason={needsReason}
        reasonRequired={needsReason}
        reason={reason}
        onChangeReason={setReason}
        onCancel={() => {
          if (!busy) {
            setAction(null);
            setReason('');
            setError(null);
          }
        }}
        onConfirm={() => void apply()}
      />
    </>
  );
}
