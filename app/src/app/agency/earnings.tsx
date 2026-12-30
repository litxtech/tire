import { FeatureGuard } from '@/features/featureControls';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { View } from 'react-native';
import { AppText, BackHeader, Card, Notice, Screen } from '@/features/agency/shell';
import { colors, spacing } from '@/features/agency/palette';
import { useI18n } from '@/i18n';
import { fetchAgencyEarningsSummary } from '@/features/agency/api';
import { dateLabel, dateTimeLabel, money } from '@/features/agency/format';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import {
  CREATOR_STATUS_KEYS,
  CREATOR_STATUS_TONES,
  MEMBER_STATUS_KEYS,
  MEMBER_STATUS_TONES,
} from '@/features/agency/labels';
import type { AgencyCommissionBucket } from '@/features/agency/types';
import {
  Divider,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  Metric,
  SectionHeader,
  StatusBadge,
} from '@/features/agency/ui';

function bucketLine(
  bucket: AgencyCommissionBucket,
  locale: string,
  labels: { pending: string; available: string; onHold: string; paid: string }
) {
  return (
    <AppText key={bucket.currency_code} variant="caption" color={colors.textSecondary}>
      {money(bucket.total_minor, bucket.currency_code, locale)} · {labels.pending}:{' '}
      {money(bucket.pending_minor, bucket.currency_code, locale)} · {labels.available}:{' '}
      {money(bucket.available_minor, bucket.currency_code, locale)} · {labels.onHold}:{' '}
      {money(bucket.on_hold_minor, bucket.currency_code, locale)} · {labels.paid}:{' '}
      {money(bucket.paid_minor, bucket.currency_code, locale)}
    </AppText>
  );
}

export default function AgencyEarningsScreen() {
  return (
    <FeatureGuard feature="agency.earnings">
      <AgencyEarningsScreenInner />
    </FeatureGuard>
  );
}

function AgencyEarningsScreenInner() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const {
    agencyId,
    membership,
    capabilities,
    loading: meLoading,
    error: meError,
    reload: reloadMe,
  } = useAgencyContext(params.agencyId ?? null);

  const loader = useCallback(
    async () => (agencyId ? fetchAgencyEarningsSummary(agencyId) : null),
    [agencyId]
  );
  const { data, loading, error, reload } = useAgencyResource(loader);

  if (meLoading && !membership) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.earnings.title')} fallbackHref="/agency" />
        <LoadingBlock />
      </Screen>
    );
  }
  if (meError) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.earnings.title')} fallbackHref="/agency" />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }
  if (!membership || !capabilities.viewTeam) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.earnings.title')} fallbackHref="/agency" />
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

  const totals = data?.totals ?? null;
  const shareLabels = {
    pending: t('agency.earnings.pending'),
    available: t('agency.earnings.available'),
    onHold: t('agency.earnings.onHold'),
    paid: t('agency.earnings.paid'),
  };

  return (
    <Screen scroll>
      <BackHeader title={t('agency.earnings.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.earnings.subtitle')}
        </AppText>
        <Notice tone="info" message={t('agency.earnings.note')} />
        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}
        {loading && !data ? <LoadingBlock /> : null}

        {totals ? (
          <>
            <Card style={{ gap: spacing.lg }}>
              <AppText variant="body" style={{ fontWeight: '700' }}>
                {t('agency.earnings.totalsTitle')}
              </AppText>
              <View style={{ gap: spacing.xs }}>
                <AppText variant="caption" color={colors.muted}>
                  {t('agency.earnings.allTime')}
                </AppText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg, rowGap: spacing.lg }}>
                  <Metric
                    label={t('agency.earnings.gross')}
                    value={money(totals.gross_all_time_minor, 'USD', locale)}
                  />
                  <Metric
                    label={t('agency.earnings.platformCommission')}
                    value={money(totals.platform_commission_all_time_minor, 'USD', locale)}
                    tone="warning"
                  />
                  <Metric
                    label={t('agency.earnings.memberNet')}
                    value={money(totals.net_all_time_minor, 'USD', locale)}
                    tone="success"
                  />
                </View>
              </View>
              <Divider />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg, rowGap: spacing.lg }}>
                <Metric
                  label={`${t('agency.earnings.last30')} · ${t('agency.earnings.gross')}`}
                  value={money(totals.gross_30d_minor, 'USD', locale)}
                />
                <Metric
                  label={`${t('agency.earnings.last30')} · ${t('agency.earnings.memberNet')}`}
                  value={money(totals.net_30d_minor, 'USD', locale)}
                  tone="success"
                />
                <Metric
                  label={`${t('agency.earnings.today')} · ${t('agency.earnings.memberNet')}`}
                  value={money(totals.net_today_minor, 'USD', locale)}
                  tone="accent"
                />
              </View>
            </Card>

            <Card style={{ gap: spacing.sm }}>
              <AppText variant="body" style={{ fontWeight: '700' }}>
                {t('agency.earnings.agencyShare')}
              </AppText>
              {totals.agency_commission.length === 0 ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.earnings.noCommission')}
                </AppText>
              ) : (
                totals.agency_commission.map((bucket) => (
                  <View key={bucket.currency_code} style={{ gap: 2 }}>
                    <AppText variant="body" style={{ fontWeight: '700' }}>
                      {bucket.currency_code} · {money(bucket.total_minor, bucket.currency_code, locale)}
                    </AppText>
                    {bucketLine(bucket, locale, shareLabels)}
                  </View>
                ))
              )}
              <AppText variant="caption" color={colors.muted}>
                {t('agency.earnings.agencyShareNote')}
              </AppText>
            </Card>
          </>
        ) : null}

        <SectionHeader
          icon='people-outline'
          title={t('agency.earnings.creatorsTitle', { count: totals?.creator_count ?? 0 })}
        />
        {data && data.creators.length === 0 ? (
          <EmptyState icon="star-outline" title={t('agency.earnings.creatorsEmpty')} />
        ) : null}

        {(data?.creators ?? []).map((creator) => (
          <Card key={creator.membership_id} style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                  {creator.username ? `@${creator.username}` : creator.creator_user_id.slice(0, 8)}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
                  {creator.plan_name ?? t('agency.earnings.noPlan')}
                  {creator.start_date
                    ? ` · ${t('agency.earnings.memberSince')}: ${dateLabel(creator.start_date, locale)}`
                    : ''}
                </AppText>
              </View>
              <StatusBadge
                status={creator.creator_status}
                keys={CREATOR_STATUS_KEYS}
                tones={CREATOR_STATUS_TONES}
              />
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg, rowGap: spacing.lg }}>
              <Metric
                label={t('agency.earnings.grossAllTime')}
                value={money(creator.gross_all_time_minor, 'USD', locale)}
              />
              <Metric
                label={t('agency.earnings.platformCommission')}
                value={money(creator.platform_commission_all_time_minor, 'USD', locale)}
                tone="warning"
              />
              <Metric
                label={t('agency.earnings.netAllTime')}
                value={money(creator.net_all_time_minor, 'USD', locale)}
                tone="success"
              />
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.earnings.net30d')}: {money(creator.net_30d_minor, 'USD', locale)}
              </AppText>
              {creator.agency_commission.length === 0 ? (
                <AppText variant="caption" color={colors.muted}>
                  {t('agency.earnings.agencyShare')}: —
                </AppText>
              ) : (
                creator.agency_commission.map((bucket) => (
                  <AppText
                    key={bucket.currency_code}
                    variant="caption"
                    color={colors.textSecondary}
                  >
                    {t('agency.earnings.agencyShare')}:{' '}
                    {money(bucket.total_minor, bucket.currency_code, locale)} ·{' '}
                    {t('agency.earnings.available')}:{' '}
                    {money(bucket.available_minor, bucket.currency_code, locale)}
                  </AppText>
                ))
              )}
            </View>

            <AppText variant="caption" color={colors.textSecondary}>
              {t('agency.team.lastActive')}:{' '}
              {creator.last_active_at ? dateTimeLabel(creator.last_active_at, locale) : '—'}
            </AppText>
          </Card>
        ))}

        <SectionHeader
          icon='key-outline'
          title={t('agency.earnings.repsTitle', { count: totals?.representative_count ?? 0 })}
        />
        {data && data.representatives.length === 0 ? (
          <EmptyState icon="people-outline" title={t('agency.earnings.repsEmpty')} />
        ) : null}

        {(data?.representatives ?? []).map((rep) => (
          <Card key={rep.user_id} style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
                  {rep.username ? `@${rep.username}` : rep.user_id.slice(0, 8)}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.earnings.repCode')}: {rep.representative_code ?? '—'} ·{' '}
                  {t('agency.team.attributions')}: {rep.attributions} ·{' '}
                  {t('agency.team.qualified')}: {rep.qualified}
                </AppText>
              </View>
              <StatusBadge
                status={rep.status}
                keys={MEMBER_STATUS_KEYS}
                tones={MEMBER_STATUS_TONES}
              />
            </View>

            {rep.commission.length === 0 ? (
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.earnings.noCommission')}
              </AppText>
            ) : (
              rep.commission.map((bucket) => (
                <View key={bucket.currency_code} style={{ gap: 2 }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {t('agency.earnings.repCommission')}:{' '}
                    {money(bucket.total_minor, bucket.currency_code, locale)}
                  </AppText>
                  {bucketLine(bucket, locale, shareLabels)}
                </View>
              ))
            )}

            <AppText variant="caption" color={colors.textSecondary}>
              {t('agency.team.lastActive')}:{' '}
              {rep.last_active_at ? dateTimeLabel(rep.last_active_at, locale) : '—'}
            </AppText>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
