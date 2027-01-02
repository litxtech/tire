import { FeatureGuard } from '@/features/featureControls';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import { AppText, BackHeader, Button, Card, Notice, Screen } from '@/features/agency/shell';
import { colors, spacing } from '@/features/agency/palette';
import { useI18n, type TranslationKey } from '@/i18n';
import {
  fetchCreatorDashboard,
  fetchCreatorEarnings,
  leaveCreatorMembership,
  respondCreatorInvite,
} from '@/features/agency/api';
import { dateLabel, money } from '@/features/agency/format';
import { useAgencyResource } from '@/features/agency/hooks';
import { CREATOR_STATUS_KEYS, CREATOR_STATUS_TONES } from '@/features/agency/labels';
import {
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  Metric,
  MetricsGrid,
  SectionHeader,
  StatusBadge,
} from '@/features/agency/ui';

export default function CreatorDashboardScreen() {
  return (
    <FeatureGuard feature="agency.creator" fallback="/agency">
      <CreatorDashboardScreenInner />
    </FeatureGuard>
  );
}

function CreatorDashboardScreenInner() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const loader = useCallback(async () => {
    const [dashboard, earnings] = await Promise.all([
      fetchCreatorDashboard(),
      fetchCreatorEarnings(20, 0).catch(() => ({ rows: [], total: 0, limit: 20, offset: 0 })),
    ]);
    return { dashboard, earnings };
  }, []);
  const { data, loading, error, reload } = useAgencyResource(loader);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const respond = async (membershipId: string, accept: boolean, willTransfer = false) => {
    setBusy(membershipId);
    setNotice(null);
    try {
      await respondCreatorInvite(membershipId, accept);
      setNotice(
        accept
          ? t(willTransfer ? 'agency.creator.transferred' : 'agency.creator.accepted')
          : t('agency.creator.declined')
      );
      await reload();
    } catch (err) {
      setNotice(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
    } finally {
      setBusy(null);
    }
  };

  const leave = async (membershipId: string) => {
    const run = async () => {
      setBusy(membershipId);
      setNotice(null);
      try {
        await leaveCreatorMembership(membershipId);
        setNotice(t('agency.creator.left'));
        await reload();
      } catch (err) {
        setNotice(t((err as { messageKey?: TranslationKey }).messageKey ?? 'agency.errors.generic'));
      } finally {
        setBusy(null);
      }
    };
    Alert.alert(t('agency.creator.leave'), t('agency.creator.leaveConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('agency.creator.leave'), style: 'destructive', onPress: () => void run() },
    ]);
  };

  const dashboard = data?.dashboard ?? null;
  const earnings = data?.earnings ?? null;
  const invitations = dashboard?.invitations ?? [];
  const memberships = dashboard?.memberships ?? [];
  const daily = dashboard?.daily ?? [];
  const maxDaily = Math.max(1, ...daily.map((row) => row.gross_minor));

  return (
    <Screen scroll>
      <BackHeader title={t('agency.creator.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.creator.subtitle')}
        </AppText>
        {notice ? <Notice tone="success" message={notice} /> : null}
        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}
        {loading && !data ? <LoadingBlock /> : null}

        {dashboard ? (
          <>
            {dashboard.membership ? (
              <Card style={{ gap: spacing.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
                    {t('agency.creator.currentAgency')}
                  </AppText>
                  <StatusBadge
                    status={dashboard.membership.creator_status}
                    keys={CREATOR_STATUS_KEYS}
                    tones={CREATOR_STATUS_TONES}
                  />
                </View>
                <AppText variant="heading">{dashboard.membership.agency_name}</AppText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
                  {dashboard.membership.commission_plan ? (
                    <AppText variant="caption" color={colors.textSecondary}>
                      {t('agency.creator.plan')}: {dashboard.membership.commission_plan.name}
                    </AppText>
                  ) : null}
                  <AppText variant="caption" color={colors.textSecondary}>
                    {dashboard.membership.exclusive
                      ? t('agency.creators.exclusiveYes')
                      : t('agency.creators.exclusiveNo')}
                  </AppText>
                  {dashboard.membership.start_date ? (
                    <AppText variant="caption" color={colors.textSecondary}>
                      {t('agency.creator.start')}: {dateLabel(dashboard.membership.start_date, locale)}
                    </AppText>
                  ) : null}
                </View>
                {!dashboard.membership.commission_plan &&
                ['active', 'paused'].includes(dashboard.membership.creator_status) ? (
                  <Notice tone="info" message={t('agency.creator.noPlanNote')} />
                ) : null}
                {dashboard.membership.creator_status === 'paused' ? (
                  <Notice tone="info" message={t('agency.creator.pausedNote')} />
                ) : null}
                {['active', 'paused'].includes(dashboard.membership.creator_status) ? (
                  <Button
                    label={t('agency.creator.leave')}
                    variant="danger"
                    loading={busy === dashboard.membership.membership_id}
                    onPress={() => void leave(dashboard.membership!.membership_id)}
                  />
                ) : null}
              </Card>
            ) : (
              <EmptyState
                icon="star-outline"
                title={t('agency.creator.empty')}
                body={t('agency.hub.creatorSubtitle')}
                actionLabel={t('agency.hub.becomeAgency')}
                onAction={() => router.push('/agency')}
              />
            )}

            <MetricsGrid>
              <Metric
                label={t('agency.creator.gross')}
                value={money(dashboard.revenue.gross_minor, dashboard.revenue.currency, locale)}
              />
              <Metric
                label={t('agency.creator.net')}
                value={money(dashboard.revenue.net_minor, dashboard.revenue.currency, locale)}
                tone="success"
              />
              <Metric
                label={t('agency.creator.walletPending')}
                value={money(dashboard.wallet.pending_minor, dashboard.wallet.currency, locale)}
                tone="warning"
              />
              <Metric
                label={t('agency.creator.walletAvailable')}
                value={money(dashboard.wallet.available_minor, dashboard.wallet.currency, locale)}
                tone="accent"
              />
              <Metric
                label={t('agency.creator.walletWithdrawn')}
                value={money(dashboard.wallet.withdrawn_minor, dashboard.wallet.currency, locale)}
              />
            </MetricsGrid>

            <Button
              label={t('agency.creator.openWallet')}
              variant="secondary"
              onPress={() => router.push('/wallet')}
            />

            {(dashboard.agency_share ?? []).length > 0 ? (
              <View style={{ gap: spacing.sm }}>
                <SectionHeader icon='pie-chart-outline' title={t('agency.creator.agencyShare')} />
                <Card style={{ gap: spacing.sm }}>
                  {(dashboard.agency_share ?? []).map((share) => (
                    <View
                      key={share.currency_code}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
                    >
                      <AppText variant="caption" style={{ flex: 1 }}>
                        {share.currency_code}
                      </AppText>
                      <AppText variant="caption" color={colors.textSecondary}>
                        {money(share.available_minor, share.currency_code, locale)} /{' '}
                        {money(share.total_minor, share.currency_code, locale)}
                      </AppText>
                    </View>
                  ))}
                </Card>
              </View>
            ) : null}

            {daily.length > 0 ? (
              <View style={{ gap: spacing.sm }}>
                <SectionHeader icon='flame-outline' title={t('agency.creator.daily')} />
                <Card style={{ gap: spacing.md }}>
                  {daily.map((row) => (
                    <View key={row.date} style={{ gap: spacing.xs }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
                          {dateLabel(row.date, locale)}
                        </AppText>
                        <AppText variant="caption">{money(row.net_minor, dashboard.revenue.currency, locale)}</AppText>
                      </View>
                      <View style={{ height: 5, borderRadius: 3, backgroundColor: colors.border }}>
                        <View
                          style={{
                            height: 5,
                            borderRadius: 3,
                            width: `${Math.max(4, Math.round((row.gross_minor / maxDaily) * 100))}%`,
                            backgroundColor: colors.accent,
                          }}
                        />
                      </View>
                    </View>
                  ))}
                </Card>
              </View>
            ) : null}

            {invitations.length > 0 ? (
              <View style={{ gap: spacing.sm }}>
                <SectionHeader icon='mail-unread-outline' title={t('agency.creator.invitations')} />
                {invitations.map((invitation) => (
                  <Card key={invitation.membership_id} style={{ gap: spacing.sm }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <AppText variant="body" style={{ flex: 1, fontWeight: '700' }}>
                        {invitation.agency_name}
                      </AppText>
                      <StatusBadge
                        status={invitation.creator_status}
                        keys={CREATOR_STATUS_KEYS}
                        tones={CREATOR_STATUS_TONES}
                      />
                    </View>
                    <AppText variant="caption" color={colors.textSecondary}>
                      {t('agency.hub.creatorInvitedBody', { agency: invitation.agency_name })}
                    </AppText>
                    {dashboard.membership && dashboard.membership.agency_id !== invitation.agency_id ? (
                      <AppText variant="caption" color={colors.accent} style={{ fontWeight: '600' }}>
                        {t('agency.creator.transferAcceptHint', {
                          current: dashboard.membership.agency_name,
                          agency: invitation.agency_name,
                        })}
                      </AppText>
                    ) : null}
                    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                      <Button
                        label={t('agency.hub.accept')}
                        style={{ flex: 1 }}
                        loading={busy === invitation.membership_id}
                        onPress={() =>
                          void respond(
                            invitation.membership_id,
                            true,
                            Boolean(
                              dashboard.membership &&
                                dashboard.membership.agency_id !== invitation.agency_id
                            )
                          )
                        }
                      />
                      <Button
                        label={t('agency.hub.decline')}
                        variant="secondary"
                        style={{ flex: 1 }}
                        disabled={busy === invitation.membership_id}
                        onPress={() => void respond(invitation.membership_id, false)}
                      />
                    </View>
                  </Card>
                ))}
              </View>
            ) : null}

            {memberships.length > 0 ? (
              <View style={{ gap: spacing.sm }}>
                <SectionHeader icon='people-outline' title={t('agency.creator.memberships')} />
                {memberships.map((item) => (
                  <Card key={item.membership_id} style={{ gap: spacing.xs }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <AppText variant="body" style={{ flex: 1, fontWeight: '700' }}>
                        {item.agency_name}
                      </AppText>
                      <StatusBadge status={item.creator_status} keys={CREATOR_STATUS_KEYS} tones={CREATOR_STATUS_TONES} />
                    </View>
                    <AppText variant="caption" color={colors.textSecondary}>
                      {item.exclusive ? t('agency.creators.exclusiveYes') : t('agency.creators.exclusiveNo')}
                      {item.start_date ? ` · ${dateLabel(item.start_date, locale)}` : ''}
                    </AppText>
                  </Card>
                ))}
              </View>
            ) : null}

            <SectionHeader icon='wallet-outline' title={t('agency.creator.earnings')} />
            {earnings && earnings.rows.length === 0 ? (
              <EmptyState icon="trending-up-outline" title={t('agency.creator.earningsEmpty')} />
            ) : null}
            {(earnings?.rows ?? []).map((row) => (
              <Card key={row.id} style={{ gap: spacing.xs }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <AppText variant="body" style={{ flex: 1, fontWeight: '700' }}>
                    {money(row.net_minor, row.currency, locale)}
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {row.status}
                  </AppText>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {t('agency.creator.gross')}: {money(row.gross_minor, row.currency, locale)}
                  </AppText>
                  {row.agency_commission_minor != null ? (
                    <AppText variant="caption" color={colors.textSecondary}>
                      {t('agency.creator.agencyCommission')}:{' '}
                      {money(
                        row.agency_commission_minor,
                        row.agency_commission_currency ?? row.currency,
                        locale
                      )}
                    </AppText>
                  ) : null}
                  <AppText variant="caption" color={colors.muted}>
                    {dateLabel(row.created_at, locale)}
                  </AppText>
                </View>
              </Card>
            ))}
          </>
        ) : null}
      </View>
    </Screen>
  );
}
