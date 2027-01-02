import { FeatureGuard } from '@/features/featureControls';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import {
  cancelWithdrawal,
  fetchWithdrawal,
  fetchWithdrawalEvents,
} from '@/features/earnings/api';
import { formatDateTime, formatUsd, shortId } from '@/features/earnings/format';
import { snapshotDestination, snapshotKindKey } from '@/features/earnings/payoutDisplay';
import type { Withdrawal, WithdrawalEvent, WithdrawalStatus } from '@/features/earnings/types';
import {
  InfoRow,
  WITHDRAWAL_STATUS_KEYS,
  WithdrawalStatusBadge,
} from '@/features/earnings/ui';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

const CANCELLABLE: WithdrawalStatus[] = ['pending', 'under_review', 'approved'];

function eventLabelKey(event: WithdrawalEvent): TranslationKey | null {
  const status =
    event.status ??
    (['pending', 'under_review', 'approved', 'processing', 'completed', 'rejected', 'failed', 'cancelled'].includes(
      event.eventType
    )
      ? (event.eventType as WithdrawalStatus)
      : null);
  return status ? WITHDRAWAL_STATUS_KEYS[status] : null;
}

export default function WithdrawalDetailScreen() {
  return (
    <FeatureGuard feature="wallet.withdrawals_all" fallback="/wallet">
    <FeatureGuard feature="earnings.withdrawal_detail" fallback="/earnings/dashboard">
      <WithdrawalDetailScreenInner />
    </FeatureGuard>
    </FeatureGuard>
  );
}

function WithdrawalDetailScreenInner() {
  const { t, locale } = useI18n();
  const { user, loading: authLoading } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const withdrawalId = typeof id === 'string' ? id : '';

  const [withdrawal, setWithdrawal] = useState<Withdrawal | null>(null);
  const [events, setEvents] = useState<WithdrawalEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<TranslationKey | null>(null);
  const [actionError, setActionError] = useState<TranslationKey | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    if (!withdrawalId) {
      setLoadError('earnings.errors.withdrawalNotFound');
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const [nextWithdrawal, nextEvents] = await Promise.all([
        fetchWithdrawal(withdrawalId),
        fetchWithdrawalEvents(withdrawalId),
      ]);
      setWithdrawal(nextWithdrawal);
      setEvents(nextEvents);
    } catch (err) {
      setLoadError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
    } finally {
      setLoading(false);
    }
  }, [withdrawalId]);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      void load();
    }, [user, load])
  );

  async function handleCancel() {
    if (!withdrawal) return;
    setActionError(null);
    setCancelling(true);
    try {
      await cancelWithdrawal(withdrawal.id);
      setConfirmCancel(false);
      await load();
    } catch (err) {
      setActionError(err instanceof DataError ? err.messageKey : 'errors.saveFailed');
    } finally {
      setCancelling(false);
    }
  }

  if (authLoading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen>
        <BackHeader title={t('earnings.withdrawal.details')} fallbackHref="/wallet" />
        <Notice tone="info" message={t('errors.sessionRequired')} />
      </Screen>
    );
  }

  if (loading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  if (loadError || !withdrawal) {
    return (
      <Screen>
        <BackHeader title={t('earnings.withdrawal.details')} fallbackHref="/wallet" />
        <Notice tone="error" message={t(loadError ?? 'earnings.withdrawal.notFound')} />
        <Button
          label={t('common.retry')}
          variant="secondary"
          onPress={load}
          style={{ marginTop: spacing.md }}
        />
      </Screen>
    );
  }

  const snapshot = withdrawal.payoutSnapshot;
  const canCancel = CANCELLABLE.includes(withdrawal.status);

  return (
    <Screen scroll>
      <BackHeader title={t('earnings.withdrawal.details')} fallbackHref="/wallet" />

      {actionError ? <Notice tone="error" message={t(actionError)} /> : null}

      <Card style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ gap: 2 }}>
            <AppText variant="small" color={colors.muted}>
              #{shortId(withdrawal.id)}
            </AppText>
            <AppText
              variant="display"
              color={withdrawal.status === 'completed' ? colors.success : undefined}
            >
              {formatUsd(withdrawal.amountMinor, locale)}
            </AppText>
          </View>
          <WithdrawalStatusBadge status={withdrawal.status} />
        </View>

        <View style={{ height: 1, backgroundColor: colors.border }} />

        <InfoRow
          label={t('earnings.withdrawal.amount')}
          value={formatUsd(withdrawal.amountMinor, locale)}
        />
        <InfoRow label={t('earnings.withdrawal.requested')} value={formatDateTime(withdrawal.requestedAt, locale)} />
        <InfoRow
          label={t('earnings.withdrawal.resolved')}
          value={withdrawal.resolvedAt ? formatDateTime(withdrawal.resolvedAt, locale) : '—'}
        />
        <InfoRow
          label={t('earnings.withdrawal.provider')}
          value={withdrawal.provider ?? '—'}
        />
        <InfoRow
          label={t('earnings.withdrawal.reference')}
          value={withdrawal.providerReference ?? '—'}
        />
        {withdrawal.failureReason ? (
          <InfoRow
            label={t('earnings.withdrawal.reason')}
            value={withdrawal.failureReason}
            valueColor={colors.danger}
          />
        ) : null}
      </Card>

      {withdrawal.status === 'completed' ? (
        <View style={{ marginTop: spacing.md }}>
          <Notice tone="success" message={t('earnings.withdrawal.bankTiming')} />
        </View>
      ) : null}

      <AppText variant="heading" style={{ marginTop: spacing.xl, marginBottom: spacing.sm }}>
        {t('earnings.withdrawal.method')}
      </AppText>
      <Card style={{ gap: spacing.sm }}>
        <InfoRow
          label={t('earnings.methods.typeLabel')}
          value={t(snapshotKindKey(snapshot))}
        />
        <InfoRow label={t('earnings.withdrawal.holder')} value={snapshot.account_holder} />
        {snapshot.method === 'custom' ? (
          <InfoRow
            label={t('earnings.withdrawal.customDetails')}
            value={snapshot.payout_details ?? '—'}
          />
        ) : (
          <InfoRow
            label={t('earnings.withdrawal.destination')}
            value={snapshotDestination(snapshot)}
          />
        )}
        <InfoRow
          label={t('earnings.withdrawal.bank')}
          value={
            snapshot.bank_name ??
            (snapshot.method === 'custom' ? '—' : snapshot.account_holder)
          }
        />
        <InfoRow label={t('earnings.withdrawal.country')} value={snapshot.bank_country} />
        {snapshot.note ? (
          <InfoRow label={t('earnings.methods.note')} value={snapshot.note} />
        ) : null}
        {snapshot.iban_masked ? (
          <InfoRow label={t('earnings.withdrawal.iban')} value={snapshot.iban_masked} />
        ) : null}
        {snapshot.account_last4 ? (
          <InfoRow
            label={t('earnings.withdrawal.account')}
            value={`•••• ${snapshot.account_last4}`}
          />
        ) : null}
        <AppText variant="small" color={colors.muted}>
          {t('earnings.withdrawal.simulatedNote')}
        </AppText>
      </Card>

      <AppText variant="heading" style={{ marginTop: spacing.xl, marginBottom: spacing.sm }}>
        {t('earnings.withdrawal.timeline')}
      </AppText>
      <Card style={{ gap: spacing.md }}>
        {events.length === 0 ? (
          <AppText variant="caption" color={colors.muted}>
            —
          </AppText>
        ) : (
          events.map((event, index) => {
            const labelKey = eventLabelKey(event);
            return (
              <View key={event.id} style={{ flexDirection: 'row', gap: spacing.md }}>
                <View style={{ alignItems: 'center' }}>
                  <View
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 5,
                      marginTop: 4,
                      backgroundColor: index === events.length - 1 ? colors.accent : colors.borderStrong,
                    }}
                  />
                  {index < events.length - 1 ? (
                    <View style={{ width: 1, flex: 1, backgroundColor: colors.border, marginTop: 2 }} />
                  ) : null}
                </View>
                <View style={{ flex: 1, gap: 2, paddingBottom: index < events.length - 1 ? spacing.md : 0 }}>
                  <AppText variant="caption" style={{ fontWeight: '600' }}>
                    {labelKey ? t(labelKey) : event.eventType}
                  </AppText>
                  <AppText variant="small" color={colors.muted}>
                    {formatDateTime(event.createdAt, locale)}
                  </AppText>
                  {event.reason ? (
                    <AppText variant="small" color={colors.textSecondary}>
                      {event.reason}
                    </AppText>
                  ) : null}
                  {event.providerReference ? (
                    <AppText variant="small" color={colors.muted}>
                      {t('earnings.withdrawal.reference')}: {event.providerReference}
                    </AppText>
                  ) : null}
                </View>
              </View>
            );
          })
        )}
      </Card>

      {canCancel ? (
        confirmCancel ? (
          <Card style={{ marginTop: spacing.lg, gap: spacing.sm }}>
            <AppText variant="heading">{t('earnings.withdrawal.cancelConfirmTitle')}</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('earnings.withdrawal.cancelConfirmBody')}
            </AppText>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <Button
                label={t('common.cancel')}
                variant="secondary"
                onPress={() => setConfirmCancel(false)}
                style={{ flex: 1 }}
              />
              <Button
                label={t('earnings.withdrawal.cancel')}
                variant="danger"
                onPress={handleCancel}
                loading={cancelling}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        ) : (
          <Button
            label={t('earnings.withdrawal.cancel')}
            variant="secondary"
            onPress={() => setConfirmCancel(true)}
            style={{ marginTop: spacing.lg }}
          />
        )
      ) : null}

      <View style={{ height: spacing.xxl }} />
    </Screen>
  );
}
