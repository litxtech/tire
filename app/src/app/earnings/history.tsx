import { FeatureGuard } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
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
import { fetchEarningsTransactions } from '@/features/earnings/api';
import { formatDateTime, formatUsd } from '@/features/earnings/format';
import type { EarningsStatus, EarningsTransaction } from '@/features/earnings/types';
import { EARNINGS_STATUS_KEYS, EarningsStatusBadge } from '@/features/earnings/ui';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

type RangeKey = '7' | '30' | '90' | 'all';

const STATUS_FILTERS: (EarningsStatus | 'all')[] = [
  'all',
  'available',
  'pending',
  'pending_configuration',
  'paid',
  'reversed',
];

const RANGE_FILTERS: RangeKey[] = ['7', '30', '90', 'all'];
const DAY_MS = 24 * 60 * 60 * 1000;

export default function EarningsHistoryScreen() {
  return (
    <FeatureGuard feature="earnings.dashboard" fallback="/wallet">
    <FeatureGuard feature="earnings.history" fallback="/earnings/dashboard">
      <EarningsHistoryScreenInner />
    </FeatureGuard>
    </FeatureGuard>
  );
}

function EarningsHistoryScreenInner() {
  const { t, locale, isRTL, formatNumber } = useI18n();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [entries, setEntries] = useState<EarningsTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<TranslationKey | null>(null);
  const [statusFilter, setStatusFilter] = useState<EarningsStatus | 'all'>('all');
  const [rangeFilter, setRangeFilter] = useState<RangeKey>('all');
  const [nowMs, setNowMs] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const rows = await fetchEarningsTransactions(200);
      setEntries(rows);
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
        setEntries([]);
        setLoading(false);
        return;
      }
      void load();
    }, [authLoading, user, load])
  );

  const filtered = useMemo(() => {
    const cutoff = rangeFilter === 'all' ? null : nowMs - Number(rangeFilter) * DAY_MS;
    return entries.filter((entry) => {
      if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
      if (cutoff !== null && new Date(entry.createdAt).getTime() < cutoff) return false;
      return true;
    });
  }, [entries, statusFilter, rangeFilter, nowMs]);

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
        <BackHeader title={t('earnings.history.title')} fallbackHref="/wallet" />
        <Notice tone="info" message={t('errors.sessionRequired')} />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <BackHeader title={t('earnings.history.title')} fallbackHref="/wallet" />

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
        {t('earnings.history.subtitle')}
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
            range === 'all'
              ? t('earnings.history.range.all')
              : t(`earnings.history.range.${range}` as TranslationKey);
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
            status === 'all' ? t('earnings.history.allStatuses') : t(EARNINGS_STATUS_KEYS[status]);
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
          <Ionicons name="analytics-outline" size={26} color={colors.muted} />
          <AppText variant="heading">{t('earnings.history.emptyTitle')}</AppText>
          <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
            {t('earnings.history.emptyBody')}
          </AppText>
        </Card>
      ) : (
        <View style={{ gap: spacing.md, marginTop: spacing.lg }}>
          {filtered.map((entry) => (
            <Pressable
              key={entry.id}
              accessibilityRole="button"
              onPress={() => router.push(`/earnings/earning/${entry.id}`)}
            >
              <Card style={{ gap: spacing.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <AppText variant="heading" color={entry.netMinor === null ? colors.muted : colors.text}>
                    {entry.netMinor === null ? '—' : formatUsd(entry.netMinor, locale)}
                  </AppText>
                  <EarningsStatusBadge status={entry.status} />
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <AppText variant="small" color={colors.textSecondary}>
                    {formatNumber(entry.grossCoins)} {t('wallet.coinUnit')} · {t('earnings.commission')}:{' '}
                    {formatNumber(entry.commissionCoins)} {t('wallet.coinUnit')}
                  </AppText>
                  <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={colors.muted} />
                </View>
                <AppText variant="small" color={colors.muted}>
                  {formatDateTime(entry.createdAt, locale)}
                </AppText>
              </Card>
            </Pressable>
          ))}
        </View>
      )}

      <View style={{ height: spacing.xxl }} />
    </Screen>
  );
}
