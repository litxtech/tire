import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { adminRpc, adminErrorMessage } from '../api';
import { fmtDateTime, fmtNumber } from '../format';
import { useAdminQuery } from '../hooks';
import {
  ActionPill,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  Pager,
  StatusBadge,
} from '../ui';
import { FRAUD_STATUS, statusMeta } from './labels';
import { ActionSheet, RowCard, money } from './common';
import type { AgencyFraudRow } from './types';

const LIMIT = 30;

type FraudAction = 'review' | 'confirmed' | 'dismissed';

const ACTION_TITLE: Record<FraudAction, string> = {
  review: 'İnceleme başlat',
  confirmed: 'Sahteciliği doğrula',
  dismissed: 'Sinyali kapat',
};

export function FraudTab() {
  const [offset, setOffset] = useState(0);
  const [action, setAction] = useState<{ row: AgencyFraudRow; kind: FraudAction } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(
    () => adminRpc<{ rows: AgencyFraudRow[] }>('admin_agency_fraud', { p_limit: LIMIT, p_offset: offset }),
    [offset]
  );
  const query = useAdminQuery(load);

  const openAction = (row: AgencyFraudRow, kind: FraudAction) => {
    setAction({ row, kind });
    setReason('');
    setError(null);
    setNotice(null);
  };

  const apply = async () => {
    if (!action) return;
    if (action.kind === 'confirmed' && reason.trim().length < 3) {
      setError('Sahteciliği doğrulamak için gerekçe zorunludur.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_flag_attribution', {
        p_attribution_id: action.row.attribution_id,
        p_fraud_status: action.kind,
        p_reason: reason.trim() || null,
      });
      setNotice(
        action.kind === 'confirmed'
          ? 'Atıf reddedildi ve ilgili komisyonlar beklemeye alındı.'
          : 'Atıf inceleme durumu güncellendi.'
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
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && query.data.rows.length === 0 ? (
          <EmptyBlock title="Sinyal yok" hint="İnceleme bekleyen atıf bulunmuyor." />
        ) : null}
        {query.data?.rows.map((row) => {
          const meta = statusMeta(FRAUD_STATUS, row.fraud_status);
          return (
            <RowCard
              key={row.attribution_id}
              title={`${row.agency_name} · @${row.username}`}
              subtitle={`${row.country_code ?? '—'} · Risk ${fmtNumber(row.risk_score)} · Olay ${fmtNumber(
                row.event_count
              )} · Nitelik ${row.qualified ? 'Evet' : 'Hayır'} · ${fmtDateTime(row.attributed_at)}`}
              right={<StatusBadge label={meta.label} tone={meta.tone} />}
              footer={
                <View style={{ gap: spacing.xs }}>
                  <AppText variant="small" color={colors.textSecondary}>
                    Komisyon {money(row.commission_minor, row.currency_code)}
                  </AppText>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                    <ActionPill label="İncele" icon="search" tone="neutral" onPress={() => openAction(row, 'review')} />
                    <ActionPill
                      label="Doğrula"
                      icon="alert-circle"
                      tone="danger"
                      onPress={() => openAction(row, 'confirmed')}
                    />
                    <ActionPill
                      label="Kapat"
                      icon="close-circle"
                      tone="neutral"
                      onPress={() => openAction(row, 'dismissed')}
                    />
                  </View>
                </View>
              }
            />
          );
        })}
        {query.data ? (
          <Pager total={query.data.rows.length} limit={LIMIT} offset={offset} onChange={setOffset} />
        ) : null}
        {query.error && query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      </ScrollView>

      <ActionSheet
        visible={action !== null}
        title={action ? ACTION_TITLE[action.kind] : ''}
        subtitle={action ? `${action.row.agency_name} · @${action.row.username}` : undefined}
        description="Doğrulanan sahtecilik, ilgili komisyonları beklemeye alır ve denetim kaydına yazılır."
        confirmLabel="Uygula"
        danger={action?.kind === 'confirmed'}
        busy={busy}
        error={error}
        showReason={action?.kind === 'confirmed'}
        reasonRequired={action?.kind === 'confirmed'}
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
