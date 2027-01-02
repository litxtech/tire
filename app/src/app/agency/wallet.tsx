import { FeatureGuard, useFeature } from '@/features/featureControls';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { View } from 'react-native';
import { AppText, BackHeader, Button, Card, Screen } from '@/features/agency/shell';
import { colors, spacing } from '@/features/agency/palette';
import { useI18n } from '@/i18n';
import { fetchAgencyWallet } from '@/features/agency/api';
import { dateTimeLabel, money } from '@/features/agency/format';
import { useAgencyContext, useAgencyResource } from '@/features/agency/hooks';
import { WALLET_TX_KEYS } from '@/features/agency/labels';
import {
  Divider,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  Metric,
  SectionHeader,
} from '@/features/agency/ui';

export default function AgencyWalletScreen() {
  return (
    <FeatureGuard feature="agency.wallet">
      <AgencyWalletScreenInner />
    </FeatureGuard>
  );
}

function AgencyWalletScreenInner() {
  const { t, locale } = useI18n();
  const ledgerOn = useFeature('agency.ledger');
  const payoutsOn = useFeature('agency.payouts');
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const { agencyId, membership, capabilities, loading: meLoading, error: meError, reload: reloadMe } =
    useAgencyContext(params.agencyId ?? null);

  const loader = useCallback(
    async () => (agencyId ? fetchAgencyWallet(agencyId) : null),
    [agencyId]
  );
  const { data, loading, error, reload } = useAgencyResource(loader);

  if (meLoading && !membership) {
    return (
      <Screen scroll tab="wallet">
        <BackHeader title={t('agency.wallet.title')} fallbackHref="/agency" />
        <LoadingBlock />
      </Screen>
    );
  }
  if (meError) {
    return (
      <Screen scroll tab="wallet">
        <BackHeader title={t('agency.wallet.title')} fallbackHref="/agency" />
        <ErrorBlock message={t(meError)} onRetry={() => void reloadMe()} />
      </Screen>
    );
  }
  if (!membership || !capabilities.viewFinance) {
    return (
      <Screen scroll tab="wallet">
        <BackHeader title={t('agency.wallet.title')} fallbackHref="/agency" />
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

  const wallets = data?.wallets ?? [];
  const transactions = data?.transactions ?? [];

  return (
    <Screen scroll tab="wallet">
      <BackHeader title={t('agency.wallet.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.wallet.subtitle')}
        </AppText>
        {error ? <ErrorBlock message={t(error)} onRetry={() => void reload()} /> : null}
        {loading && !data ? <LoadingBlock /> : null}

        {data ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {capabilities.managePayouts && payoutsOn ? (
              <Button
                label={t('agency.wallet.requestPayout')}
                onPress={() => router.push({ pathname: '/agency/payouts', params: { agencyId: agencyId ?? '' } })}
                style={{ flexGrow: 1 }}
              />
            ) : null}
            {ledgerOn ? (
              <Button
                label={t('agency.wallet.viewLedger')}
                variant="secondary"
                onPress={() => router.push({ pathname: '/agency/ledger', params: { agencyId: agencyId ?? '' } })}
                style={{ flexGrow: 1 }}
              />
            ) : null}
          </View>
        ) : null}

        {data && wallets.length === 0 ? (
          <Card>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('agency.dashboard.emptyWallet')}
            </AppText>
          </Card>
        ) : null}

        {wallets.map((wallet) => (
          <Card key={`${wallet.agency_id}-${wallet.currency_code}`} style={{ gap: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <AppText variant="heading" style={{ flex: 1 }}>
                {wallet.currency_code}
              </AppText>
              <AppText variant="caption" color={colors.muted}>
                {dateTimeLabel(wallet.updated_at, locale)}
              </AppText>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg }}>
              <Metric
                label={t('agency.wallet.available')}
                value={money(wallet.available_balance_minor, wallet.currency_code, locale)}
                tone="success"
              />
              <Metric
                label={t('agency.wallet.pending')}
                value={money(wallet.pending_balance_minor, wallet.currency_code, locale)}
                tone="warning"
              />
              <Metric
                label={t('agency.wallet.onHold')}
                value={money(wallet.on_hold_balance_minor, wallet.currency_code, locale)}
              />
              <Metric
                label={t('agency.wallet.lifetimePaid')}
                value={money(wallet.lifetime_paid_minor, wallet.currency_code, locale)}
              />
            </View>
          </Card>
        ))}

        {data?.min_payout_minor ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {t('agency.wallet.minimum')}: {money(data.min_payout_minor, data.min_payout_currency ?? 'USD', locale)}
          </AppText>
        ) : null}

        <SectionHeader icon='swap-horizontal-outline' title={t('agency.wallet.transactions')} />
        {data && transactions.length === 0 ? (
          <EmptyState icon="swap-vertical-outline" title={t('agency.wallet.emptyTransactions')} />
        ) : null}
        {transactions.map((tx) => (
          <Card key={tx.id} style={{ gap: spacing.xs }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <AppText variant="caption" style={{ flex: 1, fontWeight: '600' }}>
                {tx.transaction_type && WALLET_TX_KEYS[tx.transaction_type]
                  ? t(WALLET_TX_KEYS[tx.transaction_type])
                  : tx.transaction_type}
              </AppText>
              <AppText
                variant="caption"
                color={tx.amount_minor >= 0 ? colors.success : colors.danger}
                style={{ fontWeight: '700' }}
              >
                {money(tx.amount_minor, tx.currency_code, locale)}
              </AppText>
            </View>
            <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
              {dateTimeLabel(tx.created_at, locale)}
              {tx.note ? ` · ${tx.note}` : ''}
            </AppText>
            <Divider />
          </Card>
        ))}
      </View>
    </Screen>
  );
}
