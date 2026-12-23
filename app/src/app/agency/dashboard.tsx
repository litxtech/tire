import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Screen } from '@/components/ui/Screen';
import { colors, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { fetchAgencyDashboard } from '@/features/agency/api';
import { money, percentFromBps } from '@/features/agency/format';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import { AGENCY_ROLE_KEYS, CALC_METHOD_KEYS, PLAN_TYPE_KEYS, VERIFICATION_STATUS_KEYS } from '@/features/agency/labels';
import {
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  Metric,
  MetricsGrid,
  QuickLink,
  SectionHeader,
} from '@/features/agency/ui';

export default function AgencyDashboardScreen() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const context = useAgencyContext(params.agencyId ?? null);
  const { agencyId, membership, role, capabilities, loading: meLoading, error: meError, reload: reloadMe } =
    context;

  const loader = useCallback(
    async () => (agencyId ? fetchAgencyDashboard(agencyId) : null),
    [agencyId]
  );
  const { data, loading, error, reload } = useAgencyResource(loader);

  const open = (path: '/agency/team' | '/agency/creators' | '/agency/codes' | '/agency/campaigns' | '/agency/performance' | '/agency/earnings' | '/agency/wallet' | '/agency/payouts' | '/agency/settings' | '/agency/agreements' | '/agency/notifications' | '/agency/verification') =>
    agencyId ? router.push({ pathname: path, params: { agencyId } }) : undefined;

  if (meLoading && !context.me) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.dashboard.title')} fallbackHref="/agency" />
        <LoadingBlock />
      </Screen>
    );
  }

  if (meError) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.dashboard.title')} fallbackHref="/agency" />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }

  if (!membership) {
    return (
      <Screen scroll>
        <BackHeader title={t('agency.dashboard.title')} fallbackHref="/agency" />
        <EmptyState
          icon="lock-closed-outline"
          title={t('agency.hub.noAccessTitle')}
          body={t('agency.hub.noAccessBody')}
          actionLabel={t('agency.hub.becomeAgency')}
          onAction={() => router.push('/agency/apply')}
        />
      </Screen>
    );
  }

  const stats = data?.stats;
  const plan = data?.agency.commission_plan ?? null;
  const wallets = data?.wallets ?? [];
  const monthly = data?.monthly ?? [];
  const countries = data?.countries ?? [];
  const maxMonthly = Math.max(1, ...monthly.map((row) => row.referrals));

  return (
    <Screen scroll>
      <BackHeader title={data?.agency.name ?? membership.agency_name} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
            {t('agency.dashboard.subtitle')}
          </AppText>
          {role ? <AppText variant="caption" color={colors.accent}>{t(AGENCY_ROLE_KEYS[role])}</AppText> : null}
        </View>

        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}
        {loading && !data ? <LoadingBlock /> : null}

        {data && data.agency.verification_status !== 'verified' ? (
          <Card style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Ionicons name="documents-outline" size={18} color={colors.accent} />
              <AppText variant="caption" style={{ flex: 1, fontWeight: '600' }}>
                {t(VERIFICATION_STATUS_KEYS[data.agency.verification_status] ?? 'agency.verification.unverified')}
              </AppText>
            </View>
            <AppText variant="small" color={colors.textSecondary}>
              {t('agency.verification.subtitle')}
            </AppText>
            <Button
              label={t('agency.verification.title')}
              variant="secondary"
              onPress={() => open('/agency/verification')}
            />
          </Card>
        ) : null}

        {stats ? (
          <MetricsGrid>
            <Metric label={t('agency.dashboard.statReferrals')} value={String(stats.referrals)} />
            <Metric label={t('agency.dashboard.statRegistered')} value={String(stats.registered)} />
            <Metric label={t('agency.dashboard.statQualified')} value={String(stats.qualified)} tone="success" />
            <Metric label={t('agency.dashboard.statActiveUsers')} value={String(stats.active_users)} />
            <Metric label={t('agency.dashboard.statReps')} value={String(stats.active_representatives)} />
            <Metric label={t('agency.dashboard.statCreators')} value={String(stats.active_creators)} />
            <Metric label={t('agency.dashboard.statInvites')} value={String(stats.pending_creator_invites)} tone="warning" />
            <Metric
              label={t('agency.dashboard.statConversion')}
              value={percentFromBps(stats.conversion_rate_bps)}
            />
          </MetricsGrid>
        ) : null}

        {data ? (
          <View style={{ gap: spacing.sm }}>
            <SectionHeader title={t('agency.dashboard.wallets')} />
            {wallets.length === 0 ? (
              <Card>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('agency.dashboard.emptyWallet')}
                </AppText>
              </Card>
            ) : (
              wallets.map((wallet) => (
                <Card key={`${wallet.agency_id}-${wallet.currency_code}`} style={{ gap: spacing.sm }}>
                  <AppText variant="body" style={{ fontWeight: '700' }}>
                    {wallet.currency_code}
                  </AppText>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg }}>
                    <Metric
                      label={t('agency.dashboard.available')}
                      value={money(wallet.available_balance_minor, wallet.currency_code, locale)}
                      tone="success"
                    />
                    <Metric
                      label={t('agency.dashboard.pending')}
                      value={money(wallet.pending_balance_minor, wallet.currency_code, locale)}
                      tone="warning"
                    />
                    <Metric
                      label={t('agency.dashboard.onHold')}
                      value={money(wallet.on_hold_balance_minor, wallet.currency_code, locale)}
                    />
                    <Metric
                      label={t('agency.dashboard.lifetimePaid')}
                      value={money(wallet.lifetime_paid_minor, wallet.currency_code, locale)}
                    />
                  </View>
                </Card>
              ))
            )}
          </View>
        ) : null}

        <View style={{ gap: spacing.sm }}>
          <SectionHeader title={t('agency.dashboard.plan')} />
          <Card style={{ gap: spacing.sm }}>
            {plan ? (
              <>
                <AppText variant="body" style={{ fontWeight: '700' }}>
                  {plan.name}
                </AppText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {t(PLAN_TYPE_KEYS[plan.plan_type] ?? 'agency.dashboard.plan')}
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {t(CALC_METHOD_KEYS[plan.calculation_method] ?? 'agency.dashboard.plan')}
                  </AppText>
                  <AppText variant="caption" color={colors.accent} style={{ fontWeight: '600' }}>
                    {plan.commission_rate_bps != null
                      ? `${t('agency.dashboard.rate')}: ${percentFromBps(plan.commission_rate_bps)}`
                      : plan.fixed_amount_minor != null
                        ? `${t('agency.dashboard.fixed')}: ${money(plan.fixed_amount_minor, plan.currency_code, locale)}`
                        : ''}
                  </AppText>
                </View>
              </>
            ) : (
              <AppText variant="caption" color={colors.textSecondary}>
                {t('agency.dashboard.noPlan')}
              </AppText>
            )}
          </Card>
        </View>

        {monthly.length > 0 ? (
          <View style={{ gap: spacing.sm }}>
            <SectionHeader title={t('agency.dashboard.monthly')} />
            <Card style={{ gap: spacing.md }}>
              {monthly.map((row) => (
                <View key={row.month} style={{ gap: spacing.xs }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
                      {row.month}
                    </AppText>
                    <AppText variant="caption">
                      {row.referrals} · {row.qualified}
                    </AppText>
                  </View>
                  <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.border }}>
                    <View
                      style={{
                        height: 6,
                        borderRadius: 3,
                        width: `${Math.max(4, Math.round((row.referrals / maxMonthly) * 100))}%`,
                        backgroundColor: colors.accent,
                      }}
                    />
                  </View>
                </View>
              ))}
            </Card>
          </View>
        ) : null}

        {countries.length > 0 ? (
          <View style={{ gap: spacing.sm }}>
            <SectionHeader title={t('agency.dashboard.countries')} />
            <Card style={{ gap: spacing.sm }}>
              {countries.map((row) => (
                <View key={row.country_code} style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <AppText variant="caption" style={{ flex: 1 }}>
                    {row.country_code}
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {row.referrals} / {row.qualified}
                  </AppText>
                </View>
              ))}
            </Card>
          </View>
        ) : null}

        <SectionHeader title={t('agency.dashboard.quickActions')} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {capabilities.viewTeam ? (
            <>
              <QuickLink icon="people-outline" label={t('agency.dashboard.team')} onPress={() => open('/agency/team')} />
              <QuickLink icon="stats-chart-outline" label={t('agency.dashboard.performance')} onPress={() => open('/agency/performance')} />
              <QuickLink icon="pie-chart-outline" label={t('agency.earnings.title')} onPress={() => open('/agency/earnings')} />
            </>
          ) : null}
          {capabilities.viewCodes ? (
            <QuickLink icon="pricetags-outline" label={t('agency.dashboard.codes')} onPress={() => open('/agency/codes')} />
          ) : null}
          {capabilities.viewCampaigns ? (
            <QuickLink icon="megaphone-outline" label={t('agency.dashboard.campaigns')} onPress={() => open('/agency/campaigns')} />
          ) : null}
          {capabilities.manageCreators ? (
            <QuickLink icon="star-outline" label={t('agency.creators.title')} onPress={() => open('/agency/creators')} />
          ) : null}
          {capabilities.viewFinance ? (
            <>
              <QuickLink icon="wallet-outline" label={t('agency.dashboard.wallet')} onPress={() => open('/agency/wallet')} />
              <QuickLink icon="cash-outline" label={t('agency.payouts.title')} onPress={() => open('/agency/payouts')} />
            </>
          ) : null}
          {capabilities.viewAgreements ? (
            <QuickLink icon="document-lock-outline" label={t('agency.dashboard.agreements')} onPress={() => open('/agency/agreements')} />
          ) : null}
          {capabilities.viewSettings ? (
            <QuickLink icon="shield-checkmark-outline" label={t('agency.verification.title')} onPress={() => open('/agency/verification')} />
          ) : null}
          {capabilities.viewSettings ? (
            <QuickLink icon="settings-outline" label={t('agency.dashboard.settings')} onPress={() => open('/agency/settings')} />
          ) : null}
          <QuickLink icon="notifications-outline" label={t('agency.dashboard.notifications')} onPress={() => open('/agency/notifications')} />
        </View>
      </View>
    </Screen>
  );
}
