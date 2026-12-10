import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { fetchKycVerification, submitKycRequest } from '@/features/earnings/api';
import { formatDateTime } from '@/features/earnings/format';
import type { KycVerification, KycStatus } from '@/features/earnings/types';
import { KycStatusBadge } from '@/features/earnings/ui';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

export default function KycScreen() {
  const { t, locale } = useI18n();
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [verification, setVerification] = useState<KycVerification | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<TranslationKey | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setVerification(await fetchKycVerification());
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
    }, [user, load])
  );

  async function handleSubmit() {
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const result = await submitKycRequest();
      setVerification(result);
      setNotice('earnings.kyc.submitted');
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'errors.saveFailed');
    } finally {
      setSubmitting(false);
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
        <BackHeader title={t('earnings.kyc.title')} fallbackHref="/(tabs)/wallet" />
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

  const status: KycStatus = verification?.status ?? 'required';
  const canSubmit = status === 'required' || status === 'rejected' || status === 'resubmission_required';

  const titleKey: TranslationKey =
    status === 'verified'
      ? 'earnings.kyc.verifiedTitle'
      : status === 'pending'
        ? 'earnings.kyc.pendingTitle'
        : status === 'rejected'
          ? 'earnings.kyc.rejectedTitle'
          : status === 'resubmission_required'
            ? 'earnings.kyc.resubmissionTitle'
            : 'earnings.kyc.requiredTitle';

  const bodyKey: TranslationKey =
    status === 'verified'
      ? 'earnings.kyc.verifiedBody'
      : status === 'pending'
        ? 'earnings.kyc.pendingBody'
        : status === 'rejected'
          ? 'earnings.kyc.rejectedBody'
          : status === 'resubmission_required'
            ? 'earnings.kyc.resubmissionBody'
            : 'earnings.kyc.requiredBody';

  const icon =
    status === 'verified'
      ? 'shield-checkmark'
      : status === 'rejected' || status === 'resubmission_required'
        ? 'alert-circle'
        : status === 'pending'
          ? 'time'
          : 'shield-outline';

  return (
    <Screen scroll>
      <BackHeader title={t('earnings.kyc.title')} fallbackHref="/(tabs)/wallet" />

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
      {notice ? <Notice tone="success" message={t(notice)} /> : null}
      {error ? (
        <View style={{ marginTop: spacing.sm }}>
          <Notice tone="error" message={t(error)} />
        </View>
      ) : null}

      <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: spacing.sm }}>
        {t('earnings.kyc.subtitle')}
      </AppText>

      <Card style={{ marginTop: spacing.lg, gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('earnings.kyc.statusLabel')}
          </AppText>
          <KycStatusBadge status={status} />
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor:
                status === 'verified'
                  ? colors.successSoft
                  : status === 'rejected' || status === 'resubmission_required'
                    ? colors.dangerSoft
                    : colors.warningSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons
              name={icon}
              size={20}
              color={
                status === 'verified'
                  ? colors.success
                  : status === 'rejected' || status === 'resubmission_required'
                    ? colors.danger
                    : colors.warning
              }
            />
          </View>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="heading">{t(titleKey)}</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {t(bodyKey)}
            </AppText>
          </View>
        </View>

        {verification?.decisionReason &&
        (status === 'rejected' || status === 'resubmission_required') ? (
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: radius.md,
              padding: spacing.md,
              gap: spacing.xs,
            }}
          >
            <AppText variant="small" color={colors.muted}>
              {t('earnings.kyc.reason')}
            </AppText>
            <AppText variant="caption">{verification.decisionReason}</AppText>
          </View>
        ) : null}

        {verification?.submittedAt ? (
          <AppText variant="small" color={colors.muted}>
            {t('earnings.withdrawal.requested')}:{' '}
            {formatDateTime(verification.submittedAt, locale)}
          </AppText>
        ) : null}

        {canSubmit ? (
          <Button
            label={status === 'required' ? t('earnings.kyc.submit') : t('earnings.kyc.resubmit')}
            onPress={handleSubmit}
            loading={submitting}
          />
        ) : null}

        {status === 'verified' ? (
          <Button
            label={t('earnings.actions.withdraw')}
            variant="secondary"
            onPress={() => router.push('/earnings/withdraw')}
          />
        ) : null}
      </Card>

      <View
        style={{
          flexDirection: 'row',
          gap: spacing.sm,
          backgroundColor: colors.surface,
          borderRadius: radius.md,
          padding: spacing.md,
          marginTop: spacing.lg,
          marginBottom: spacing.xxl,
        }}
      >
        <Ionicons name="information-circle-outline" size={16} color={colors.textSecondary} style={{ marginTop: 1 }} />
        <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>
          {t('earnings.kyc.providerNote')}
        </AppText>
      </View>
    </Screen>
  );
}
