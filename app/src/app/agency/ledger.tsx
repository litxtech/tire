import { FeatureGuard } from '@/features/featureControls';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { AppText, BackHeader, Button, Card, Notice, Screen } from '@/features/agency/shell';
import { colors, spacing } from '@/features/agency/palette';
import { useI18n, type TranslationKey } from '@/i18n';
import { fetchAgencyLedger } from '@/features/agency/api';
import { dateLabel, money, numericIsolate, percentFromBps } from '@/features/agency/format';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import { COMMISSION_TYPE_KEYS, LEDGER_STATUS_KEYS, LEDGER_STATUS_TONES } from '@/features/agency/labels';
import type { AgencyLedgerPage } from '@/features/agency/types';
import {
  ChoiceChip,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  SectionHeader,
  StatusBadge,
} from '@/features/agency/ui';

const STATUSES = ['all', 'pending', 'approved', 'available', 'on_hold', 'paid', 'reversed', 'rejected'];

export default function AgencyLedgerScreen() {
  return (
    <FeatureGuard feature="agency.wallet" fallback="/agency">
    <FeatureGuard feature="agency.ledger" fallback="/agency">
      <AgencyLedgerScreenInner />
    </FeatureGuard>
    </FeatureGuard>
  );
}

function AgencyLedgerScreenInner() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const { agencyId, membership, capabilities, loading: meLoading, error: meError, reload: reloadMe } =
    useAgencyContext(params.agencyId ?? null);

  const [status, setStatus] = useState('all');
  const loader = useCallback(
    async (): Promise<AgencyLedgerPage | null> =>
      agencyId ? fetchAgencyLedger(agencyId, status, 30, 0) : null,
    [agencyId, status]
  );
  const { data, setData, loading, error, reload } = useAgencyResource(loader);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);

  const loadMore = async () => {
    if (!agencyId || !data || data.rows.length >= data.total) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const next = await fetchAgencyLedger(agencyId, status, 30, data.rows.length);
      setData({ ...next, rows: [...data.rows, ...next.rows] });
    } catch (err) {
      setMoreError(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setLoadingMore(false);
    }
  };

  if (meLoading && !membership) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.wallet.ledgerTitle')} fallbackHref="/agency" />
        <LoadingBlock />
      </Screen>
    );
  }
  if (meError) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.wallet.ledgerTitle')} fallbackHref="/agency" />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }
  if (!membership || !capabilities.viewFinance) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.wallet.ledgerTitle')} fallbackHref="/agency" />
        <EmptyState
          icon="lock-closed-outline"
          title={t('agency.hub.noAccessTitle')}
          body={t('agency.hub.noAccessBody')}
          actionLabel={t('common.back')}
          onAction={() => router.replace('/agency')}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <BackHeader title={t('agency.wallet.ledgerTitle')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {STATUSES.map((value) => (
            <ChoiceChip
              key={value}
              label={
                value === 'all'
                  ? t('agency.wallet.allStatuses')
                  : t(LEDGER_STATUS_KEYS[value] ?? 'agency.wallet.status')
              }
              active={status === value}
              onPress={() => setStatus(value)}
            />
          ))}
        </View>
        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}
        {moreError ? <Notice tone="error" message={moreError} /> : null}
        {loading && !data ? <LoadingBlock /> : null}
        {data ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {t('agency.performance.total', { count: data.total })}
          </AppText>
        ) : null}
        {data && data.rows.length === 0 ? (
          <EmptyState icon="receipt-outline" title={t('agency.wallet.ledgerEmpty')} />
        ) : null}

        {(data?.rows ?? []).map((row) => (
          <Card key={row.id} style={{ gap: spacing.xs }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <AppText variant="body" style={{ flex: 1, fontWeight: '700' }} numberOfLines={1}>
                {money(row.commission_amount_minor, row.currency_code, locale)}
              </AppText>
              <StatusBadge status={row.ledger_status} keys={LEDGER_STATUS_KEYS} tones={LEDGER_STATUS_TONES} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.wallet.gross')}: {money(row.gross_amount_minor, row.currency_code, locale)}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.wallet.base')}: {money(row.eligible_base_minor, row.currency_code, locale)}
              </AppText>
              {row.commission_rate_bps != null ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.wallet.rate')}: {numericIsolate(percentFromBps(row.commission_rate_bps, locale))}
                </AppText>
              ) : null}
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.wallet.period')}: {row.reference_period ?? dateLabel(row.created_at, locale)}
              </AppText>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
              {row.plan_name ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.wallet.plan')}: {row.plan_name}
                </AppText>
              ) : null}
              {row.creator_username ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.wallet.creator')}: @{row.creator_username}
                </AppText>
              ) : null}
              {row.representative_username ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.wallet.rep')}: @{row.representative_username}
                </AppText>
              ) : null}
              <AppText variant="caption" color={colors.muted}>
                {t('agency.wallet.type')}:{' '}
                {COMMISSION_TYPE_KEYS[row.commission_type]
                  ? t(COMMISSION_TYPE_KEYS[row.commission_type])
                  : row.commission_type}
              </AppText>
            </View>
          </Card>
        ))}

        {data && data.rows.length < data.total ? (
          <Button
            label={t('agency.performance.loadMore')}
            variant="secondary"
            loading={loadingMore}
            onPress={() => void loadMore()}
          />
        ) : null}
        <SectionHeader icon='swap-vertical-outline' title={t('agency.wallet.title')} />
      </View>
    </Screen>
  );
}
