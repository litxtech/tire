import { Ionicons } from '@expo/vector-icons';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { fetchWithdrawals } from '@/features/earnings/api';
import { formatDate, formatUsd, shortId } from '@/features/earnings/format';
import type { Withdrawal, WithdrawalStatus } from '@/features/earnings/types';
import { WITHDRAWAL_STATUS_KEYS, WithdrawalStatusBadge } from '@/features/earnings/ui';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

type RangeKey = '7' | '30' | '90' | 'all';

const STATUS_FILTERS: (WithdrawalStatus | 'all')[] = [
  'all',
  'pending',
  'under_review',
  'approved',
  'processing',
  'completed',
  'rejected',
  'failed',
  'cancelled',
];

const RANGE_FILTERS: RangeKey[] = ['7', '30', '90', 'all'];

const DAY_MS = 24 * 60 * 60 * 1000;

export default function WithdrawalsScreen() {
  return (
    <FeatureGuard feature="wallet.withdrawals_all">
      <WithdrawalsScreenInner />
    </FeatureGuard>
  );
}

function WithdrawalsScreenInner() {
  const { t, locale, isRTL } = useI18n();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<TranslationKey | null>(null);
  const [statusFilter, setStatusFilter] = useState<WithdrawalStatus | 'all'>('all');
  const [rangeFilter, setRangeFilter] = useState<RangeKey>('all');
  const [nowMs, setNowMs] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const rows = await fetchWithdrawals(200);
      setWithdrawals(rows);
      setNowMs(Date.now());
    } catch (err) {
      setLoadError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (authLoading) return;
      if (!user) {
        setWithdrawals([]);
        setLoading(false);
        return;
      }
      void load();
    }, [authLoading, user, load])
  );

  const filtered = useMemo(() => {
    const cutoff =
      rangeFilter === 'all' ? null : nowMs - Number(rangeFilter) * DAY_MS;
    return withdrawals.filter((withdrawal) => {
      if (statusFilter !== 'all' && withdrawal.status !== statusFilter) return false;
      if (cutoff !== null && new Date(withdrawal.requestedAt).getTime() < cutoff) return false;
      return true;
    });
  }, [withdrawals, statusFilter, rangeFilter, nowMs]);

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
        <BackHeader title={t('earnings.withdrawals.title')} fallbackHref="/wallet" />
        <Notice tone="info" message={t('errors.sessionRequired')} />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <BackHeader title={t('earnings.withdrawals.title')} fallbackHref="/wallet" />

      {loadError ? (
        <>
          <Notice tone="error" message={t(loadError)} />
          <Button
            label={t('common.retry')}
            variant="secondary"
            onPress={load}
            style={{ marginTop: spacing.md }}
          />
        </>
      ) : null}

      <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: spacing.sm }}>
        {t('earnings.withdrawals.subtitle')}
      </AppText>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginTop: spacing.lg, flexGrow: 0 }}
        contentContainerStyle={{ gap: spacing.sm }}
      >
        {RANGE_FILTERS.map((range) => {
          const active = rangeFilter === range;
          const label =
            range === 'all' ? t('earnings.history.range.all') : t(`earnings.history.range.${range}` as TranslationKey);
          return (
            <Pressable
              key={range}
              accessibilityRole="button"
              onPress={() => setRangeFilter(range)}
              style={{
                paddingHorizontal: spacing.md,
                height: 34,
                borderRadius: radius.full,
                borderWidth: 1,
                borderColor: active ? colors.primary : colors.border,
                backgroundColor: active ? colors.primary : colors.background,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppText variant="caption" color={active ? colors.onPrimary : colors.textSecondary}>
                {label}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginTop: spacing.sm, flexGrow: 0 }}
        contentContainerStyle={{ gap: spacing.sm }}
      >
        {STATUS_FILTERS.map((status) => {
          const active = statusFilter === status;
          const label =
            status === 'all' ? t('earnings.history.allStatuses') : t(WITHDRAWAL_STATUS_KEYS[status]);
          return (
            <Pressable
              key={status}
              accessibilityRole="button"
              onPress={() => setStatusFilter(status)}
              style={{
                paddingHorizontal: spacing.md,
                height: 34,
                borderRadius: radius.full,
                borderWidth: 1,
                borderColor: active ? colors.accent : colors.border,
                backgroundColor: active ? colors.accentSoft : colors.background,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppText variant="caption" color={active ? colors.accent : colors.textSecondary}>
                {label}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>

      {loading ? (
        <View style={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : filtered.length === 0 ? (
        <Card style={{ marginTop: spacing.lg, alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xl }}>
          <Ionicons name="receipt-outline" size={26} color={colors.muted} />
          <AppText variant="heading">{t('earnings.withdrawals.emptyTitle')}</AppText>
          <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
            {t('earnings.withdrawals.emptyBody')}
          </AppText>
          <Button
            label={t('earnings.actions.withdraw')}
            variant="secondary"
            onPress={() => router.push('/earnings/withdraw')}
            style={{ marginTop: spacing.sm }}
          />
        </Card>
      ) : (
        <View style={{ gap: spacing.md, marginTop: spacing.lg }}>
          {filtered.map((withdrawal) => (
            <Pressable
              key={withdrawal.id}
              accessibilityRole="button"
              onPress={() => router.push(`/earnings/withdrawal/${withdrawal.id}`)}
            >
              <Card style={{ gap: spacing.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <AppText variant="heading">{formatUsd(withdrawal.amountMinor, locale)}</AppText>
                  <WithdrawalStatusBadge status={withdrawal.status} />
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <AppText variant="small" color={colors.textSecondary}>
                    {withdrawal.payoutSnapshot.bank_name} ·{' '}
                    {withdrawal.payoutSnapshot.iban_masked ??
                      `•••• ${withdrawal.payoutSnapshot.account_last4 ?? ''}`}
                  </AppText>
                  <AppText variant="small" color={colors.muted}>
                    {formatDate(withdrawal.requestedAt, locale)}
                  </AppText>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <AppText variant="small" color={colors.muted}>
                    #{shortId(withdrawal.id)}
                  </AppText>
                  <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.muted} />
                </View>
              </Card>
            </Pressable>
          ))}
        </View>
      )}

      <View style={{ height: spacing.xxl }} />
    </Screen>
  );
}
