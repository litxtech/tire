import { FeatureGuard } from '@/features/featureControls';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { AppText, BackHeader, Button, Card, Notice, Screen } from '@/features/agency/shell';
import { colors, spacing } from '@/features/agency/palette';
import { useI18n, type TranslationKey } from '@/i18n';
import { fetchAgencyAttributions } from '@/features/agency/api';
import { dateLabel, money } from '@/features/agency/format';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import {
  ATTRIBUTION_STATUS_KEYS,
  ATTRIBUTION_STATUS_TONES,
  FRAUD_STATUS_KEYS,
  FRAUD_STATUS_TONES,
} from '@/features/agency/labels';
import type { AgencyAttributionPage } from '@/features/agency/types';
import {
  ChoiceChip,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  SectionHeader,
  StatusBadge,
} from '@/features/agency/ui';

type Filter = 'all' | 'qualified' | 'pending' | 'review';
const FILTERS: Filter[] = ['all', 'qualified', 'pending', 'review'];

export default function AgencyPerformanceScreen() {
  return (
    <FeatureGuard feature="agency.performance">
      <AgencyPerformanceScreenInner />
    </FeatureGuard>
  );
}

function AgencyPerformanceScreenInner() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const { agencyId, membership, capabilities, loading: meLoading, error: meError, reload: reloadMe } =
    useAgencyContext(params.agencyId ?? null);

  const [filter, setFilter] = useState<Filter>('all');
  const loader = useCallback(
    async (): Promise<AgencyAttributionPage | null> =>
      agencyId ? fetchAgencyAttributions(agencyId, filter, 30, 0) : null,
    [agencyId, filter]
  );
  const { data, setData, loading, error, reload } = useAgencyResource(loader);

  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);

  const loadMore = async () => {
    if (!agencyId || !data || data.rows.length >= data.total) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const next = await fetchAgencyAttributions(agencyId, filter, 30, data.rows.length);
      setData({ ...next, rows: [...data.rows, ...next.rows] });
    } catch (err) {
      setMoreError(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setLoadingMore(false);
    }
  };

  if (meLoading && !membership) {
    return (
      <Screen scroll tab="performance">
        <BackHeader title={t('agency.performance.title')} fallbackHref="/agency" />
        <LoadingBlock />
      </Screen>
    );
  }
  if (meError) {
    return (
      <Screen scroll tab="performance">
        <BackHeader title={t('agency.performance.title')} fallbackHref="/agency" />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }
  if (!membership || !capabilities.viewDashboard) {
    return (
      <Screen scroll tab="performance">
        <BackHeader title={t('agency.performance.title')} fallbackHref="/agency" />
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

  const filterLabel: Record<Filter, TranslationKey> = {
    all: 'agency.performance.filterAll',
    qualified: 'agency.performance.filterQualified',
    pending: 'agency.performance.filterPending',
    review: 'agency.performance.filterReview',
  };

  return (
    <Screen scroll tab="performance">
      <BackHeader title={t('agency.performance.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.performance.subtitle')}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {FILTERS.map((value) => (
            <ChoiceChip
              key={value}
              label={t(filterLabel[value])}
              active={filter === value}
              onPress={() => setFilter(value)}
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
          <EmptyState icon="people-outline" title={t('agency.performance.empty')} />
        ) : null}

        {(data?.rows ?? []).map((row) => (
          <Card key={row.id} style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                  {row.username ? `@${row.username}` : row.user_id.slice(0, 8)}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {row.country_code ?? '—'} · {dateLabel(row.attributed_at, locale)}
                </AppText>
              </View>
              <StatusBadge status={row.status} keys={ATTRIBUTION_STATUS_KEYS} tones={ATTRIBUTION_STATUS_TONES} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, alignItems: 'center' }}>
              {row.code ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.performance.source')}: {row.code}
                </AppText>
              ) : null}
              {row.representative_username ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.codes.representative')}: @{row.representative_username}
                </AppText>
              ) : null}
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.performance.risk')}: {row.risk_score ?? 0}
              </AppText>
              <StatusBadge status={row.fraud_status} keys={FRAUD_STATUS_KEYS} tones={FRAUD_STATUS_TONES} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.performance.registered')}: {dateLabel(row.registered_at, locale)}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.performance.qualified')}: {dateLabel(row.qualified_at, locale)}
              </AppText>
              <AppText variant="caption" color={colors.accent} style={{ fontWeight: '600' }}>
                {t('agency.performance.commission')}:{' '}
                {money(row.commission_minor, row.currency_code ?? 'USD', locale)}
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
        <SectionHeader icon='stats-chart-outline' title={t('agency.performance.title')} />
      </View>
    </Screen>
  );
}
