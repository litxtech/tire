import { useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { cryptoNetworkLabel } from '@/features/earnings/crypto';
import { adminRpc, adminErrorMessage } from '../api';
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
import { PROFILE_STATUS, statusMeta } from './labels';
import { ActionSheet, RowCard } from './common';
import type { AgencyPayoutProfileRow, Paged } from './types';

const LIMIT = 30;

type ProfileStatus = 'verified' | 'rejected' | 'expired';

const ACTION_TITLE: Record<ProfileStatus, string> = {
  verified: 'Ödeme profilini doğrula',
  rejected: 'Ödeme profilini reddet',
  expired: 'Profili süresi dolmuş işaretle',
};

export function ProfilesTab() {
  const [status, setStatus] = useState('pending');
  const [offset, setOffset] = useState(0);
  const [action, setAction] = useState<{ row: AgencyPayoutProfileRow; kind: ProfileStatus } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(
    () =>
      adminRpc<Paged<AgencyPayoutProfileRow>>('admin_agency_payout_profiles', {
        p_status: status,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [status, offset]
  );
  const query = useAdminQuery(load);

  const statusOptions = useMemo(
    () => [
      { value: 'pending', label: 'Bekleyen' },
      { value: 'verified', label: 'Doğrulanmış' },
      { value: 'rejected', label: 'Reddedilmiş' },
      { value: 'expired', label: 'Süresi dolmuş' },
      { value: 'all', label: 'Tümü' },
    ],
    []
  );

  const openAction = (row: AgencyPayoutProfileRow, kind: ProfileStatus) => {
    setAction({ row, kind });
    setReason('');
    setError(null);
    setNotice(null);
  };

  const apply = async () => {
    if (!action) return;
    if (action.kind === 'rejected' && reason.trim().length < 3) {
      setError('Reddetmek için gerekçe zorunludur.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_verify_payout_profile', {
        p_id: action.row.id,
        p_status: action.kind,
        p_reason: reason.trim() || null,
      });
      setNotice('Ödeme profili güncellendi.');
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
          <EmptyBlock title="Profil yok" hint="Bu durumda ödeme profili bulunmuyor." />
        ) : null}
        {query.data?.rows.map((row) => {
          const meta = statusMeta(PROFILE_STATUS, row.verification_status);
          return (
            <RowCard
              key={row.id}
              title={`${row.agency_name} · ${row.account_holder_name}`}
              subtitle={`${row.payout_method} · ${row.country_code} · ${row.currency_code}${
                row.bank_name ? ` · ${row.bank_name}` : ''
              }${
                row.crypto_address
                  ? ` · ${(row.crypto_asset ?? 'usdt').toUpperCase()} · ${cryptoNetworkLabel(
                      row.crypto_network
                    )} · ${row.crypto_address}`
                  : ''
              }${row.provider_reference ? ` · Ref ${row.provider_reference}` : ''}`}
              right={<StatusBadge label={meta.label} tone={meta.tone} />}
              footer={
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  {row.verification_status !== 'verified' ? (
                    <ActionPill
                      label="Doğrula"
                      icon="checkmark-circle"
                      onPress={() => openAction(row, 'verified')}
                    />
                  ) : null}
                  {row.verification_status !== 'rejected' ? (
                    <ActionPill
                      label="Reddet"
                      icon="close-circle"
                      tone="danger"
                      onPress={() => openAction(row, 'rejected')}
                    />
                  ) : null}
                  {row.verification_status !== 'expired' ? (
                    <ActionPill
                      label="Süresi doldu"
                      icon="time-outline"
                      tone="neutral"
                      onPress={() => openAction(row, 'expired')}
                    />
                  ) : null}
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
        subtitle={action ? `${action.row.agency_name} · ${action.row.account_holder_name}` : undefined}
        description="Ödeme talepleri doğrulanmış hesaplarda da işler; bu alan isteğe bağlı kayıttır. Ham banka/kart bilgisi saklanmaz."
        confirmLabel={action?.kind === 'verified' ? 'Doğrula' : 'Uygula'}
        danger={action?.kind === 'rejected'}
        busy={busy}
        error={error}
        showReason={action?.kind === 'rejected'}
        reasonRequired={action?.kind === 'rejected'}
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
