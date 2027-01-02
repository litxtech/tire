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
import { fetchEarningDetail, type EarningDetail } from '@/features/earnings/api';
import { formatClock, formatDateTime, formatUsd, shortId } from '@/features/earnings/format';
import { EarningsStatusBadge, InfoRow } from '@/features/earnings/ui';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

export default function EarningDetailScreen() {
  return (
    <FeatureGuard feature="earnings.dashboard" fallback="/wallet">
    <FeatureGuard feature="earnings.detail" fallback="/earnings/dashboard">
      <EarningDetailScreenInner />
    </FeatureGuard>
    </FeatureGuard>
  );
}

function EarningDetailScreenInner() {
  const { t, locale, formatNumber } = useI18n();
  const { user, loading: authLoading } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const earningId = typeof id === 'string' ? id : '';

  const [detail, setDetail] = useState<EarningDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<TranslationKey | null>(null);

  const load = useCallback(async () => {
    if (!earningId) {
      setLoadError('earnings.detail.notFound');
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      setDetail(await fetchEarningDetail(earningId));
    } catch (err) {
      setLoadError(err instanceof DataError ? err.messageKey : 'errors.loadFailed');
    } finally {
      setLoading(false);
    }
  }, [earningId]);

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      void load();
    }, [user, load])
  );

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
        <BackHeader title={t('earnings.detail.title')} fallbackHref="/wallet" />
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

  if (loadError || !detail) {
    return (
      <Screen>
        <BackHeader title={t('earnings.detail.title')} fallbackHref="/wallet" />
        <Notice tone="error" message={t(loadError ?? 'earnings.detail.notFound')} />
        <Button
          label={t('common.retry')}
          variant="secondary"
          onPress={load}
          style={{ marginTop: spacing.md }}
        />
      </Screen>
    );
  }

  const { earning, charge } = detail;
  const money = (value: number | null) => (value === null ? '—' : formatUsd(value, locale));
  const fxLabel =
    earning.usdPerCoinMicros === null
      ? '—'
      : t('earnings.detail.fxSnapshot', {
          value: (earning.usdPerCoinMicros / 1_000_000).toFixed(6).replace(/0+$/, '').replace(/\.$/, ''),
        });
  const rateLabel =
    earning.commissionRateBps === null
      ? '—'
      : `${(earning.commissionRateBps / 100).toFixed(2).replace(/\.?0+$/, '')}%`;

  return (
    <Screen scroll>
      <BackHeader title={t('earnings.detail.title')} fallbackHref="/wallet" />

      <Card style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="small" color={colors.muted}>
            #{shortId(earning.id)}
          </AppText>
          <EarningsStatusBadge status={earning.status} />
        </View>
        <View style={{ gap: 2 }}>
          <AppText variant="small" color={colors.muted}>
            {t('earnings.detail.net')}
          </AppText>
          <AppText variant="display" color={earning.netMinor === null ? colors.muted : colors.text}>
            {money(earning.netMinor)}
          </AppText>
        </View>

        <View style={{ height: 1, backgroundColor: colors.border }} />

        <InfoRow label={t('earnings.detail.gross')} value={money(earning.grossMinor)} />
        <InfoRow
          label={t('earnings.detail.commission')}
          value={money(earning.commissionMinor)}
          valueColor={colors.textSecondary}
        />
        <InfoRow label={t('earnings.detail.rate')} value={rateLabel} />
        <InfoRow label={t('earnings.detail.fx')} value={fxLabel} />
        <InfoRow label={t('earnings.detail.created')} value={formatDateTime(earning.createdAt, locale)} />
      </Card>

      <Card style={{ gap: spacing.sm, marginTop: spacing.md }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('earnings.detail.gross')} · {formatNumber(earning.grossCoins)} {t('wallet.coinUnit')}
        </AppText>
        <InfoRow
          label={t('earnings.detail.commission')}
          value={`${formatNumber(earning.commissionCoins)} ${t('wallet.coinUnit')}`}
        />
        <InfoRow
          label={t('earnings.detail.net')}
          value={`${formatNumber(earning.netCoins)} ${t('wallet.coinUnit')}`}
        />
      </Card>

      {earning.status === 'pending_configuration' ? (
        <View style={{ marginTop: spacing.md }}>
          <Notice tone="info" message={t('earnings.detail.pendingConfigNote')} />
        </View>
      ) : null}

      {charge ? (
        <>
          <AppText variant="heading" style={{ marginTop: spacing.xl, marginBottom: spacing.sm }}>
            {t('earnings.detail.call')}
          </AppText>
          <Card style={{ gap: spacing.sm }}>
            <InfoRow label={t('earnings.detail.duration')} value={formatClock(charge.billedSeconds)} />
            <InfoRow label={t('earnings.detail.price')} value={`${charge.pricePerMinute} coin/dk`} />
            <InfoRow label={t('earnings.detail.charged')} value={`${charge.chargedCoins} coin`} />
            <InfoRow label={t('earnings.detail.created')} value={formatDateTime(charge.createdAt, locale)} />
          </Card>
        </>
      ) : null}

      <View style={{ height: spacing.xxl }} />
    </Screen>
  );
}
