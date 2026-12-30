import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { AppText, Avatar, BackHeader, Button, Card, Notice, Screen } from '@/features/agency/shell';
import { colors, spacing } from '@/features/agency/palette';
import { useI18n, type TranslationKey } from '@/i18n';
import { fetchAgencyInCallSales } from '@/features/agency/api';
import {
  dateTimeLabel,
  durationClock,
  money,
  numberLabel,
  numericIsolate,
} from '@/features/agency/format';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import type { AgencyInCallSalesPage } from '@/features/agency/types';
import { FeatureGuard } from '@/features/featureControls';
import {
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  Metric,
  MetricsGrid,
  SearchField,
  SectionHeader,
} from '@/features/agency/ui';

const PAGE_SIZE = 20;

/**
 * Görüşme içi coin paketi satışları.
 *
 * Kaynak `agency_in_call_sales` RPC'sidir: yalnızca ajansın aktif/duraklatılmış
 * üreticilerinin 1:1 görüntülü görüşmeleri sırasında yaptırdığı, canlı ortamda
 * ödenmiş paketler döner. Özet tüm zamanı (son 30 gün ayrıca) kapsar; tarih ve
 * arama filtreleri yalnızca listeyi süzer. Para birimi sunucudan gelir.
 */
export default function AgencyCallSalesScreen() {
  return (
    <FeatureGuard feature="agency.call_sales">
      <AgencyCallSalesScreenInner />
    </FeatureGuard>
  );
}

function AgencyCallSalesScreenInner() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const { agencyId, membership, capabilities, loading: meLoading, error: meError, reload: reloadMe } =
    useAgencyContext(params.agencyId ?? null);

  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(searchInput.trim()), 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loader = useCallback(
    async (): Promise<AgencyInCallSalesPage | null> =>
      agencyId ? fetchAgencyInCallSales(agencyId, { search: query || null, limit: PAGE_SIZE, offset: 0 }) : null,
    [agencyId, query]
  );
  const { data, setData, loading, error, reload } = useAgencyResource(loader);

  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);

  const loadMore = async () => {
    if (!agencyId || !data || data.rows.length >= data.total) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const next = await fetchAgencyInCallSales(agencyId, {
        search: query || null,
        limit: PAGE_SIZE,
        offset: data.rows.length,
      });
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
        <BackHeader title={t('agency.callSales.title')} fallbackHref="/agency" />
        <LoadingBlock />
      </Screen>
    );
  }
  if (meError) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.callSales.title')} fallbackHref="/agency" />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }
  if (!membership || !capabilities.viewDashboard) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.callSales.title')} fallbackHref="/agency" />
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

  const currency = data?.summary.currency ?? data?.currency ?? 'USD';

  return (
    <Screen scroll>
      <BackHeader title={t('agency.callSales.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.callSales.subtitle')}
        </AppText>

        <SearchField
          value={searchInput}
          onChangeText={setSearchInput}
          placeholder={t('agency.callSales.searchPlaceholder')}
        />

        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}
        {moreError ? <Notice tone="error" message={moreError} /> : null}
        {loading && !data ? <LoadingBlock /> : null}

        {data ? (
          <MetricsGrid>
            <Metric
              label={t('agency.callSales.paidCount')}
              value={numericIsolate(numberLabel(data.summary.paid_count, locale))}
              hint={t('agency.callSales.last30Value', {
                value: numberLabel(data.summary.paid_count_30d, locale),
              })}
            />
            <Metric
              label={t('agency.callSales.paidAmount')}
              value={money(data.summary.paid_amount_minor, currency, locale)}
              tone="success"
              hint={t('agency.callSales.last30Value', {
                value: money(data.summary.paid_amount_minor_30d, currency, locale),
              })}
            />
            <Metric
              label={t('agency.callSales.paidCoins')}
              value={numericIsolate(numberLabel(data.summary.paid_coins, locale))}
              hint={t('agency.callSales.last30Value', {
                value: numberLabel(data.summary.paid_coins_30d, locale),
              })}
            />
            <Metric
              label={t('agency.callSales.sellers')}
              value={numericIsolate(numberLabel(data.summary.creator_count, locale))}
            />
          </MetricsGrid>
        ) : null}

        <SectionHeader
          icon="bag-handle-outline"
          title={t('agency.callSales.title')}
          subtitle={
            data ? t('agency.callSales.total', { count: numberLabel(data.total, locale) }) : undefined
          }
        />

        {data && data.rows.length === 0 ? (
          <EmptyState icon="bag-handle-outline" title={t('agency.callSales.empty')} />
        ) : null}

        {(data?.rows ?? []).map((row) => (
          <Card key={row.id} style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Avatar
                uri={row.host_avatar_url}
                name={row.host_username ?? row.host_id}
                userId={row.host_id}
                size={38}
              />
              <View style={{ flex: 1, gap: 1 }}>
                <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                  @{row.host_username ?? row.host_id.slice(0, 8)}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                  {t('agency.callSales.buyer')}: @{row.buyer_username ?? row.buyer_id.slice(0, 8)}
                </AppText>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 1 }}>
                <AppText variant="body" color={colors.success} style={{ fontWeight: '700' }}>
                  {money(row.amount_minor, row.currency, locale)}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {dateTimeLabel(row.paid_at ?? row.created_at, locale)}
                </AppText>
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.callSales.package')}: {row.package_name || row.package_code}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.callSales.coins')}: {numericIsolate(numberLabel(row.total_coins, locale))}{' '}
                {t('wallet.coinUnit')}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.callSales.duration')}:{' '}
                {numericIsolate(durationClock(row.call_duration_seconds, locale))}
              </AppText>
              {row.call_price_per_minute != null ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.callSales.perMinute')}:{' '}
                  {t('agency.callSales.perMinuteValue', {
                    coins: numberLabel(row.call_price_per_minute, locale),
                  })}
                </AppText>
              ) : null}
            </View>
          </Card>
        ))}

        {data && data.rows.length < data.total ? (
          <Button
            label={t('agency.callSales.loadMore')}
            variant="secondary"
            loading={loadingMore}
            onPress={() => void loadMore()}
          />
        ) : null}
      </View>
    </Screen>
  );
}
