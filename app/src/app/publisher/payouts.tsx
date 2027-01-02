import { FeatureGuard } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { cryptoNetworkLabel } from '@/features/earnings/crypto';
import {
  acknowledgePublisherPayout,
  disputePublisherPayout,
  fetchPublisherPayouts,
} from '@/features/publisher/api';
import { PAYOUT_STATUS_KEYS, PAYOUT_STATUS_TONES } from '@/features/publisher/labels';
import type { PublisherPayout, PublisherPayoutList } from '@/features/publisher/types';
import { DataError } from '@/services/dataErrors';
import { useI18n, type TranslationKey } from '@/i18n';

function money(minor: number): string {
  return `$${(minor / 100).toFixed(2)}`;
}

export default function PublisherPayoutsScreen() {
  return (
    <FeatureGuard feature="publisher.payouts" fallback="/publisher">
      <PublisherPayoutsScreenInner />
    </FeatureGuard>
  );
}

function PublisherPayoutsScreenInner() {
  const { t, formatDateTime } = useI18n();
  const { user, loading: authLoading } = useAuth();

  const [data, setData] = useState<PublisherPayoutList | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<TranslationKey | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [disputeId, setDisputeId] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setData(await fetchPublisherPayouts());
    } catch (err) {
      setLoadError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      void load();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id, load])
  );

  async function acknowledge(payout: PublisherPayout) {
    setError(null);
    setNotice(null);
    setBusyId(payout.id);
    try {
      await acknowledgePublisherPayout(payout.id);
      setNotice('publisher.payout.confirmed');
      await load();
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'publisher.error.acknowledge');
    } finally {
      setBusyId(null);
    }
  }

  async function dispute(payout: PublisherPayout) {
    if (reason.trim().length < 3) {
      setError('publisher.error.reasonRequired');
      return;
    }
    setError(null);
    setNotice(null);
    setBusyId(payout.id);
    try {
      await disputePublisherPayout(payout.id, reason);
      setNotice('publisher.payout.disputed');
      setDisputeId(null);
      setReason('');
      await load();
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'publisher.error.dispute');
    } finally {
      setBusyId(null);
    }
  }

  if (authLoading || loading) {
    return (
      <Screen scroll>
        <BackHeader title={t('publisher.payoutsTitle')} fallbackHref="/publisher" />
        <View style={{ alignItems: 'center', paddingTop: spacing.xl }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      </Screen>
    );
  }

  if (!data) {
    return (
      <Screen scroll>
        <BackHeader title={t('publisher.payoutsTitle')} fallbackHref="/publisher" />
        <Notice tone="error" message={t(loadError ?? 'errors.loadFailed')} />
        <Button label={t('common.retry')} variant="secondary" onPress={load} style={{ marginTop: spacing.md }} />
      </Screen>
    );
  }

  const payouts = data.payouts;

  return (
    <Screen scroll>
      <BackHeader title={t('publisher.payoutsTitle')} subtitle={t('publisher.payoutsSubtitle')} fallbackHref="/publisher" />

      {loadError ? (
        <>
          <Notice tone="error" message={t(loadError)} />
          <Button label={t('common.retry')} variant="secondary" onPress={load} />
        </>
      ) : null}
      {notice ? <Notice tone="success" message={t(notice)} /> : null}
      {error ? <Notice tone="error" message={t(error)} /> : null}

      <Card style={{ marginTop: spacing.sm, gap: spacing.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs }}>
          <AppText variant="title">{money(data.totalPaidMinor)}</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('publisher.payouts.totalPaid')}
          </AppText>
        </View>
        {data.awaitingConfirm > 0 ? (
          <Notice tone="info" message={t('publisher.payouts.awaiting', { count: data.awaitingConfirm })} />
        ) : (
          <AppText variant="caption" color={colors.muted}>
            {t('publisher.payouts.allConfirmed')}
          </AppText>
        )}
      </Card>

      {payouts.length === 0 ? (
        <Card style={{ marginTop: spacing.md, alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xl }}>
          <Ionicons name="wallet-outline" size={26} color={colors.muted} />
          <AppText variant="heading">{t('publisher.payouts.emptyTitle')}</AppText>
          <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
            {t('publisher.payouts.emptyBody')}
          </AppText>
        </Card>
      ) : (
        <View style={{ marginTop: spacing.md, gap: spacing.md }}>
          {payouts.map((payout) => {
            const open = disputeId === payout.id;
            return (
              <Card key={payout.id} style={{ gap: spacing.xs }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: radius.md,
                      backgroundColor: colors.accentSoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="arrow-up-circle-outline" size={18} color={colors.accent} />
                  </View>
                  <AppText variant="heading" style={{ flex: 1 }}>
                    {money(payout.amountMinor)}
                  </AppText>
                  <Badge label={t(PAYOUT_STATUS_KEYS[payout.status])} tone={PAYOUT_STATUS_TONES[payout.status]} />
                </View>

                <AppText variant="caption" color={colors.textSecondary}>
                  {payout.sentAt ? formatDateTime(payout.sentAt) : '—'}
                  {payout.network ? ` · ${cryptoNetworkLabel(payout.network)}` : ''}
                  {payout.addressMasked ? ` · ${payout.addressMasked}` : ''}
                </AppText>
                {payout.reference ? (
                  <AppText variant="caption" color={colors.muted}>
                    {t('publisher.payouts.reference', { reference: payout.reference })}
                  </AppText>
                ) : null}
                {payout.note ? (
                  <AppText variant="caption" color={colors.textSecondary}>
                    {payout.note}
                  </AppText>
                ) : null}
                {payout.disputeReason ? (
                  <View style={{ gap: 2 }}>
                    <AppText variant="caption" color={colors.danger}>
                      {t('publisher.payouts.disputeLabel')}
                    </AppText>
                    <AppText variant="body">{payout.disputeReason}</AppText>
                  </View>
                ) : null}
                {payout.resolutionNote ? (
                  <View style={{ gap: 2 }}>
                    <AppText variant="caption" color={colors.muted}>
                      {t('publisher.payouts.resolutionLabel')}
                    </AppText>
                    <AppText variant="body">{payout.resolutionNote}</AppText>
                  </View>
                ) : null}

                {payout.status === 'sent' ? (
                  <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
                    <Button
                      label={t('publisher.payouts.confirm')}
                      onPress={() => acknowledge(payout)}
                      loading={busyId === payout.id}
                      disabled={busyId !== null}
                    />
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setDisputeId(open ? null : payout.id);
                        setReason('');
                        setError(null);
                      }}
                      style={{ minHeight: 40, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <AppText variant="caption" color={colors.danger}>
                        {open ? t('publisher.payouts.cancelDispute') : t('publisher.payouts.dispute')}
                      </AppText>
                    </Pressable>
                  </View>
                ) : null}

                {payout.status === 'disputed' ? (
                  <AppText variant="caption" color={colors.textSecondary}>
                    {payout.resolvedAt
                      ? t('publisher.payouts.resolvedAt', { date: formatDateTime(payout.resolvedAt) })
                      : t('publisher.payouts.disputeWaiting')}
                  </AppText>
                ) : null}

                {payout.status === 'acknowledged' ? (
                  <AppText variant="caption" color={colors.success}>
                    {payout.acknowledgedAt
                      ? t('publisher.payouts.confirmedAt', { date: formatDateTime(payout.acknowledgedAt) })
                      : t('publisher.payouts.confirmed')}
                  </AppText>
                ) : null}

                {open ? (
                  <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
                    <Input
                      label={t('publisher.payouts.disputeReason')}
                      value={reason}
                      onChangeText={setReason}
                      multiline
                      placeholder={t('publisher.payouts.disputePlaceholder')}
                      style={{ height: 92, textAlignVertical: 'top' }}
                    />
                    <Button
                      label={t('publisher.payouts.sendDispute')}
                      variant="danger"
                      onPress={() => dispute(payout)}
                      loading={busyId === payout.id}
                      disabled={busyId !== null}
                    />
                  </View>
                ) : null}
              </Card>
            );
          })}
        </View>
      )}

      <View style={{ marginTop: spacing.lg }}>
        <Notice tone="info" message={t('publisher.payouts.securityNote')} />
      </View>
    </Screen>
  );
}
